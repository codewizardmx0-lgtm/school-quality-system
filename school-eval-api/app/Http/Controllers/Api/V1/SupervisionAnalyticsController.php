<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\V1\Concerns\ResolvesSupervisorScope;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\EvaluationResult;
use App\Models\EvaluationSubmission;
use App\Models\EvidenceLink;
use App\Models\ImprovementPlan;
use App\Models\School;
use App\Models\Standard;
use App\Models\StandardVersion;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Mpdf\Config\ConfigVariables;
use Mpdf\Config\FontVariables;
use Mpdf\Mpdf;

/**
 * متحكم التحليلات المركزية والمقارنات التاريخية وتقارير الإشراف الوزاري (PDF / Excel).
 */
class SupervisionAnalyticsController extends Controller
{
    use ResolvesSupervisorScope;

    /**
     * مساعد مشترك لتوليد ملف PDF عربي متوافق عبر محرك mPDF.
     */
    protected function renderArabicMpdf(string $html, string $title): string
    {
        $defaultConfig = (new ConfigVariables())->getDefaults();
        $fontDirs = $defaultConfig['fontDir'];
        $defaultFontConfig = (new FontVariables())->getDefaults();
        $fontData = $defaultFontConfig['fontdata'];

        $customFontsDir = resource_path('fonts');
        $hasAmiri = file_exists($customFontsDir . '/Amiri-Regular.ttf');

        $tempDir = storage_path('app/temp-mpdf');
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        $mpdfConfig = [
            'mode'             => 'utf-8',
            'format'           => 'A4',
            'orientation'      => 'P',
            'margin_left'      => 10,
            'margin_right'     => 10,
            'margin_top'       => 12,
            'margin_bottom'    => 12,
            'autoScriptToLang' => true,
            'autoArabic'       => true,
            'autoLangToFont'   => true,
            'default_font'     => $hasAmiri ? 'amiri' : 'dejavusans',
            'tempDir'          => $tempDir,
        ];

        if ($hasAmiri) {
            $mpdfConfig['fontDir'] = array_merge($fontDirs, [$customFontsDir]);
            $mpdfConfig['fontdata'] = $fontData + [
                'amiri' => [
                    'R' => 'Amiri-Regular.ttf',
                    'B' => 'Amiri-Bold.ttf',
                ],
            ];
        }

        $mpdf = new Mpdf($mpdfConfig);
        $mpdf->SetDirectionality('rtl');
        $mpdf->SetTitle($title);
        $mpdf->SetAuthor('منصة ارتقاء للتقييم الذاتي والتحسين المدرسي');
        $mpdf->WriteHTML($html);

        return $mpdf->Output('', 'S');
    }

    /**
     * التحقق من صلاحية الوصول للمدارس والنطاق الجغرافي (المحافظة/المديرية) للمشرف الإقليمي (BR-GEN-03).
     */
    protected function checkSelectedSchoolsScope(Request $request, ?string $supervisorGovernorate): ?JsonResponse
    {
        $requestedGov = trim((string) ($request->query('governorate') ?? ''));
        $requestedDir = trim((string) ($request->query('directorate') ?? ''));

        if ($supervisorGovernorate) {
            if ($requestedGov !== '' && $requestedGov !== trim($supervisorGovernorate)) {
                return ApiResponse::forbidden("غير مصرح: المحافظة المطلوبة تقع خارج النطاق الجغرافي المسند إليك ({$supervisorGovernorate}).");
            }

            if ($requestedDir !== '') {
                $inScope = School::where('governorate', $supervisorGovernorate)
                    ->where('educational_district', $requestedDir)
                    ->exists();
                $existsElsewhere = School::where('educational_district', $requestedDir)->exists();
                if ($existsElsewhere && !$inScope) {
                    return ApiResponse::forbidden("غير مصرح: المديرية المحددة تقع خارج النطاق الجغرافي المسند إليك ({$supervisorGovernorate}).");
                }
            }
        }

        $schoolIdsParam = $request->query('school_ids') ?? $request->query('schoolIds');
        if (!empty($schoolIdsParam) && $supervisorGovernorate) {
            $rawIds = is_array($schoolIdsParam) ? $schoolIdsParam : explode(',', (string) $schoolIdsParam);
            $selectedSchoolIds = array_slice(array_map('intval', array_filter($rawIds, 'is_numeric')), 0, 10);
            $unauthorizedCount = School::whereIn('school_id', $selectedSchoolIds)
                ->where('governorate', '!=', $supervisorGovernorate)
                ->count();
            if ($unauthorizedCount > 0) {
                return ApiResponse::forbidden("غير مصرح: توجد مدارس محددة تقع خارج النطاق الجغرافي المسند إليك ({$supervisorGovernorate}).");
            }
        }

        return null;
    }

    /**
     * 7. التقارير المركزية والتحليل الإحصائي للمعايير السبعة الـ 109 ومخرجات المدارس (Zero-Mock)
     * GET /api/v1/supervision/reports/analytics
     */
    public function centralAnalytics(Request $request): JsonResponse
    {
        $user = $request->user();
        $supervisorGovernorate = ($user && $user->hasRole('ministry_supervisor')) ? $user->governorate : null;

        if ($denied = $this->checkSelectedSchoolsScope($request, $supervisorGovernorate)) {
            return $denied;
        }

        $data = $this->buildCentralAnalyticsData($request);

        return ApiResponse::success($data, 'تم تحميل التحليلات الإحصائية المركزية بنجاح.');
    }

    /**
     * بناء مصفوفة التحليلات المركزية الموزونة للمعايير السبعة والمؤشرات الـ 109 ومخرجات المدارس (FR-SUP-12..15)
     */
    private function buildCentralAnalyticsData(Request $request): array
    {
        $supervisorGovernorate = $this->getSupervisorGovernorate($request->user());

        $cycleId = $request->query('cycle_id') ?? $request->query('cycleId');
        $stage = $request->query('stage');
        $governorateFilter = trim((string) ($request->query('governorate') ?? ''));
        $directorateFilter = trim((string) ($request->query('directorate') ?? ''));
        $schoolIdsParam = $request->query('school_ids') ?? $request->query('schoolIds');

        $selectedSchoolIds = [];
        if (!empty($schoolIdsParam)) {
            $rawIds = is_array($schoolIdsParam) ? $schoolIdsParam : explode(',', (string) $schoolIdsParam);
            $selectedSchoolIds = array_slice(array_map('intval', array_filter($rawIds, 'is_numeric')), 0, 10);
        }

        $activeCycle = $cycleId ? EvaluationCycle::find($cycleId) : null;
        if (!$activeCycle) {
            $activeCycle = EvaluationCycle::where('status', 'Active')->latest('cycle_id')->first()
                ?? EvaluationCycle::latest('cycle_id')->first();
        }

        $activeVersion = $activeCycle?->standardVersion
            ?? StandardVersion::where('status', 'Active')->first()
            ?? StandardVersion::where('status', 'Approved')->first()
            ?? StandardVersion::first();

        $isCycle80PercentElapsed = false;
        $cycleDurationDays = 0;
        $cycleDaysElapsed = 0;
        if ($activeCycle && $activeCycle->start_date && $activeCycle->end_date) {
            $cStart = Carbon::parse($activeCycle->start_date)->startOfDay();
            $cEnd = Carbon::parse($activeCycle->end_date)->endOfDay();
            $cycleDurationDays = max(1, $cStart->diffInDays($cEnd));
            $cycleDaysElapsed = max(0, $cStart->diffInDays(now(), false));
            if (now()->gte($cStart) && $cycleDurationDays > 0 && ($cycleDaysElapsed / $cycleDurationDays) >= 0.8) {
                $isCycle80PercentElapsed = true;
            }
        }

        $schoolsQuery = School::query();
        if ($supervisorGovernorate) {
            $schoolsQuery->where('governorate', $supervisorGovernorate);
        } elseif ($governorateFilter !== '') {
            $schoolsQuery->where('governorate', $governorateFilter);
        }
        if ($directorateFilter !== '') {
            $schoolsQuery->where('educational_district', $directorateFilter);
        }
        if ($stage && in_array($stage, ['أساسي (1-9)', 'ثانوي (10-12)', 'أساسي وثانوي (1-12)'], true)) {
            $schoolsQuery->where('educational_stage', $stage);
        }
        if (!empty($selectedSchoolIds)) {
            $schoolsQuery->whereIn('school_id', $selectedSchoolIds);
        }

        $schools = $schoolsQuery->with([
            'evaluations' => function ($q) use ($activeCycle) {
                if ($activeCycle) {
                    $q->where('cycle_id', $activeCycle->cycle_id);
                }
                $q->latest('evaluation_id');
            },
            'evaluations.results',
            'evaluations.reports.submissions.completionRequests',
        ])->orderBy('school_name')->get();

        $totalSchools = $schools->count();

        $scopeSchoolsRaw = School::query()
            ->when($supervisorGovernorate, fn ($q) => $q->where('governorate', $supervisorGovernorate))
            ->orderBy('school_name')
            ->get();

        $allSupervisorSchools = $scopeSchoolsRaw
            ->map(fn ($s) => [
                'schoolId'    => $s->school_id,
                'schoolCode'  => $s->school_code ?? "SCH-{$s->school_id}",
                'schoolName'  => $s->school_name ?? $s->name,
                'stage'       => $s->educational_stage,
                'governorate' => $s->governorate,
                'directorate' => $s->directorate ?? $s->educational_district,
            ])->toArray();

        $availableGovernorates = $scopeSchoolsRaw
            ->pluck('governorate')
            ->filter()
            ->unique()
            ->sort()
            ->values()
            ->toArray();

        $availableDirectorates = $scopeSchoolsRaw
            ->filter(fn ($s) => !empty($s->educational_district ?? $s->directorate))
            ->map(fn ($s) => [
                'directorate' => $s->educational_district ?? $s->directorate,
                'governorate' => $s->governorate,
            ])
            ->unique(fn ($d) => ($d['governorate'] ?? '') . '|' . $d['directorate'])
            ->sortBy('directorate')
            ->values()
            ->toArray();

        $centralSchoolsReport = [];
        $overdueSchoolsCount = 0;
        $evaluatedSchoolsCount = 0;
        $completedReviewCount = 0;
        $activeRequestsCount = 0;
        $evaluatedEvalIds = [];

        foreach ($schools as $school) {
            $eval = $school->evaluations->first();
            $submission = $eval?->reports?->flatMap->submissions?->sortByDesc('attempt_no')->first();
            $schoolRequests = $submission ? $submission->completionRequests : collect();
            $pendingRequests = $schoolRequests->whereIn('status', ['Open', 'Submitted'])->count();
            $activeRequestsCount += $pendingRequests;

            $completedResultsCount = $eval ? $eval->results->whereNotNull('score')->count() : 0;
            $evalAvg = ($eval && $completedResultsCount > 0) ? $eval->results->whereNotNull('score')->avg('score') : null;

            $status = 'Draft';
            $statusLabel = 'مسودة / قيد التقييم الذاتي';
            $isDelayed = false;

            if ($eval) {
                if ($eval->status === 'Completed' || $submission?->status === 'Completed') {
                    $status = 'Completed';
                    $statusLabel = 'مكتملة المراجعة والإقرار';
                    $completedReviewCount++;
                    $evaluatedSchoolsCount++;
                    $evaluatedEvalIds[] = $eval->evaluation_id;
                } elseif ($pendingRequests > 0 || $eval->status === 'NeedsCompletion' || $submission?->status === 'NeedsCompletion') {
                    $status = 'NeedsCompletion';
                    $statusLabel = 'تحتاج استكمال نواقص';
                    $evaluatedSchoolsCount++;
                    $evaluatedEvalIds[] = $eval->evaluation_id;
                } elseif ($eval->status === 'UnderReview' || $submission?->status === 'UnderReview') {
                    $status = 'UnderReview';
                    $statusLabel = 'قيد المراجعة الإشرافية';
                    $evaluatedSchoolsCount++;
                    $evaluatedEvalIds[] = $eval->evaluation_id;
                } elseif ($eval->status === 'Submitted' || $submission?->status === 'Submitted') {
                    $status = 'Submitted';
                    $statusLabel = 'تم الإرسال (بانتظار المراجعة)';
                    $evaluatedSchoolsCount++;
                    $evaluatedEvalIds[] = $eval->evaluation_id;
                } else {
                    if ($isCycle80PercentElapsed) {
                        $status = 'Overdue';
                        $statusLabel = 'متأخرة عن التسليم 🔴';
                        $isDelayed = true;
                        $overdueSchoolsCount++;
                    } else {
                        $status = 'Draft';
                        $statusLabel = 'مسودة / قيد التقييم الذاتي';
                    }
                    if ($completedResultsCount > 0) {
                        $evaluatedEvalIds[] = $eval->evaluation_id;
                    }
                }
            } else {
                if ($isCycle80PercentElapsed) {
                    $status = 'Overdue';
                    $statusLabel = 'متأخرة عن التسليم 🔴';
                    $isDelayed = true;
                    $overdueSchoolsCount++;
                } else {
                    $status = 'NotStarted';
                    $statusLabel = 'لم تبدأ بعد';
                }
            }

            $centralSchoolsReport[] = [
                'schoolId'                 => $school->school_id,
                'schoolCode'               => $school->school_code ?? "SCH-{$school->school_id}",
                'schoolName'               => $school->school_name ?? $school->name,
                'stage'                    => $school->educational_stage ?? 'غير محدد',
                'directorate'              => $school->directorate ?? '—',
                'governorate'              => $school->governorate ?? '—',
                'status'                   => $status,
                'statusLabel'              => $statusLabel,
                'isDelayed'                => $isDelayed,
                'evaluatedIndicatorsCount' => $completedResultsCount,
                'totalIndicatorsCount'     => 109,
                'completionPercentage'     => min(100, round(($completedResultsCount / 109) * 100, 1)),
                'averageScore'             => $evalAvg !== null ? round((float) $evalAvg, 2) : null,
                'completionRequestsCount'  => $schoolRequests->count(),
                'pendingRequestsCount'     => $pendingRequests,
                'latestSubmissionId'       => $submission?->submission_id,
            ];
        }

        $standards = Standard::with(['subStandards.indicators'])
            ->where('version_id', $activeVersion?->version_id ?? 1)
            ->orderBy('standard_id')
            ->get();

        $indicatorStats = collect();
        if (!empty($evaluatedEvalIds)) {
            $indicatorStats = EvaluationResult::whereIn('evaluation_id', $evaluatedEvalIds)
                ->whereNotNull('score')
                ->groupBy('indicator_id')
                ->selectRaw('indicator_id, AVG(score) as avg_score, COUNT(*) as eval_count')
                ->get()
                ->keyBy('indicator_id');
        }

        $standardsMeans = [];
        $allIndicatorsMeans = [];
        $totalWeightedScore = 0.0;
        $totalWeightSum = 0.0;
        $highestStandard = null;
        $highestScore = -1.0;
        $lowestStandard = null;
        $lowestScore = 999.0;

        foreach ($standards as $std) {
            $weight = (float) $std->weight;
            $stdIndicatorScores = [];
            $stdIndicatorsList = [];

            foreach ($std->subStandards as $subStd) {
                foreach ($subStd->indicators as $ind) {
                    $stat = $indicatorStats->get($ind->indicator_id);
                    $hasEval = $stat !== null && $stat->eval_count > 0;
                    $mean = $hasEval ? round((float) $stat->avg_score, 2) : 0.0;
                    $pct = $hasEval ? round(($mean / 3.0) * 100, 1) : 0.0;

                    $benchmark = match (true) {
                        $pct >= 80 => 'متميز',
                        $pct >= 60 => 'متوسط',
                        default    => 'بحاجة لدعم',
                    };

                    $statusStyle = match (true) {
                        $pct >= 80 => 'advanced',
                        $pct >= 60 => 'proficient',
                        default    => 'needs_support',
                    };

                    $indItem = [
                        'indicatorId'          => $ind->indicator_id,
                        'code'                 => $ind->code ?? "IND-{$ind->indicator_id}",
                        'name'                 => $ind->name,
                        'standardId'           => $std->standard_id,
                        'standardName'         => $std->name,
                        'subStandardName'      => $subStd->name,
                        'meanScore'            => $mean,
                        'maxScore'             => 3.0,
                        'percentageAttainment' => $pct,
                        'benchmarkLevel'       => $benchmark,
                        'status'               => $statusStyle,
                        'evaluatedCount'       => (int) ($stat?->eval_count ?? 0),
                    ];

                    $stdIndicatorsList[] = $indItem;
                    $allIndicatorsMeans[] = $indItem;

                    if ($hasEval) {
                        $stdIndicatorScores[] = $mean;
                    }
                }
            }

            $stdMeanScore = !empty($stdIndicatorScores)
                ? round(array_sum($stdIndicatorScores) / count($stdIndicatorScores), 2)
                : 0.0;
            $stdPercentageAttainment = round(($stdMeanScore / 3.0) * 100, 1);

            $totalWeightSum += $weight;
            $totalWeightedScore += ($stdPercentageAttainment * $weight);

            if ($stdMeanScore > $highestScore) {
                $highestScore = $stdMeanScore;
                $highestStandard = $std;
            }
            if ($stdMeanScore < $lowestScore) {
                $lowestScore = $stdMeanScore;
                $lowestStandard = $std;
            }

            $stdBenchmark = match (true) {
                $stdPercentageAttainment >= 80 => 'متميز',
                $stdPercentageAttainment >= 60 => 'متوسط',
                default                        => 'بحاجة لدعم',
            };

            $stdStatusStyle = match (true) {
                $stdPercentageAttainment >= 80 => 'advanced',
                $stdPercentageAttainment >= 60 => 'proficient',
                default                        => 'needs_support',
            };

            $standardsMeans[] = [
                'standardId'           => $std->standard_id,
                'code'                 => $std->code ?? "STD-{$std->standard_id}",
                'name'                 => $std->name,
                'weight'               => $weight,
                'meanScore'            => $stdMeanScore,
                'maxScore'             => 3.0,
                'percentageAttainment' => $stdPercentageAttainment,
                'benchmarkLevel'       => $stdBenchmark,
                'status'               => $stdStatusStyle,
                'indicatorsCount'      => count($stdIndicatorsList),
                'indicators'           => $stdIndicatorsList,
            ];
        }

        $overallCompliance = $totalWeightSum > 0 ? round(($totalWeightedScore / $totalWeightSum), 1) : 0.0;
        $averageScore = round(($overallCompliance / 100) * 3.0, 2);

        $evaluatedIndicators = array_filter($allIndicatorsMeans, fn ($i) => $i['evaluatedCount'] > 0);
        $poolForRanking = !empty($evaluatedIndicators) ? $evaluatedIndicators : $allIndicatorsMeans;

        usort($poolForRanking, fn ($a, $b) => $b['percentageAttainment'] <=> $a['percentageAttainment']);
        $topStrengths = array_slice($poolForRanking, 0, 10);

        usort($poolForRanking, fn ($a, $b) => $a['percentageAttainment'] <=> $b['percentageAttainment']);
        $bottomGaps = array_slice($poolForRanking, 0, 10);

        $advancedCount = 0;
        $proficientCount = 0;
        $needsSupportCount = 0;

        foreach ($centralSchoolsReport as $schItem) {
            $sc = $schItem['averageScore'] ?? 0.0;
            $pct = ($sc / 3.0) * 100;
            if ($pct >= 80) {
                $advancedCount++;
            } elseif ($pct >= 60) {
                $proficientCount++;
            } else {
                $needsSupportCount++;
            }
        }

        $distTotal = max(1, count($centralSchoolsReport));
        $distribution = [
            'advancedPercentage'     => (int) round(($advancedCount / $distTotal) * 100),
            'proficientPercentage'   => (int) round(($proficientCount / $distTotal) * 100),
            'needsSupportPercentage' => (int) round(($needsSupportCount / $distTotal) * 100),
            'advancedCount'          => $advancedCount,
            'proficientCount'        => $proficientCount,
            'needsSupportCount'      => $needsSupportCount,
        ];

        $stages = ['أساسي (1-9)', 'ثانوي (10-12)', 'أساسي وثانوي (1-12)'];
        $stageBreakdown = [];
        foreach ($stages as $stg) {
            $stgSchools = array_filter($centralSchoolsReport, fn ($s) => $s['stage'] === $stg);
            $stgCount = count($stgSchools);
            $stgScores = array_filter(array_column($stgSchools, 'averageScore'), fn ($v) => $v !== null);
            $stgAvg = !empty($stgScores) ? round(array_sum($stgScores) / count($stgScores), 2) : 0.0;

            $stageBreakdown[] = [
                'stage'        => $stg,
                'averageScore' => $stgAvg,
                'schoolsCount' => $stgCount,
            ];
        }

        $governorateLabel = $supervisorGovernorate ?: 'كافة المحافظات (إشراف مركزي عام)';
        $top3StrNames = implode('، ', array_map(fn ($s) => "{$s['code']} ({$s['percentageAttainment']}%)", array_slice($topStrengths, 0, 3)));
        $top3GapNames = implode('، ', array_map(fn ($g) => "{$g['code']} ({$g['percentageAttainment']}%)", array_slice($bottomGaps, 0, 3)));

        $highestName = $highestStandard ? "{$highestStandard->name} ({$highestScore})" : '—';
        $lowestName = $lowestStandard ? "{$lowestStandard->name} ({$lowestScore})" : '—';

        $policySynthesisNote = "تشير التحليلات المركزية لنطاق {$governorateLabel} إلى تميز في مؤشرات: [{$top3StrNames}]، بينما تتركز أولويات التدخل والدعم الإشرافي في مؤشرات: [{$top3GapNames}].";

        $scopeSummary = [
            'governorate'             => $governorateLabel,
            'totalSchools'            => $totalSchools,
            'evaluatedSchools'        => $evaluatedSchoolsCount,
            'completedReviewCount'    => $completedReviewCount,
            'overdueSchoolsCount'     => $overdueSchoolsCount,
            'activeRequestsCount'     => $activeRequestsCount,
            'averageScore'            => $averageScore,
            'maxScore'                => 3.0,
            'overallPercentage'       => $overallCompliance,
            'highestStandard'         => $highestName,
            'lowestStandard'          => $lowestName,
            'policySynthesisNote'     => $policySynthesisNote,
            'cycleDurationDays'       => $cycleDurationDays,
            'cycleDaysElapsed'        => $cycleDaysElapsed,
            'isCycle80PercentElapsed' => $isCycle80PercentElapsed,
        ];

        $availableCycles = EvaluationCycle::orderByDesc('cycle_id')->get()->map(fn ($c) => [
            'cycleId'      => $c->cycle_id,
            'name'         => $c->name,
            'academicYear' => $c->academic_year,
            'status'       => $c->status,
            'startDate'    => $c->start_date ? Carbon::parse($c->start_date)->toDateString() : null,
            'endDate'      => $c->end_date ? Carbon::parse($c->end_date)->toDateString() : null,
        ])->values()->toArray();

        return [
            'scopeSummary'           => $scopeSummary,
            'distribution'           => $distribution,
            'standardsMeans'         => $standardsMeans,
            'allIndicatorsMeans'     => $allIndicatorsMeans,
            'stageBreakdown'         => $stageBreakdown,
            'centralSchoolsReport'   => $centralSchoolsReport,
            'topStrengths'           => $topStrengths,
            'bottomGaps'             => $bottomGaps,
            'policySynthesisSummary' => [
                'topStrengths' => array_slice($topStrengths, 0, 3),
                'topGaps'      => array_slice($bottomGaps, 0, 3),
                'policyNote'   => $policySynthesisNote,
            ],
            'availableCycles'       => $availableCycles,
            'availableSchools'      => $allSupervisorSchools,
            'availableGovernorates' => $availableGovernorates,
            'availableDirectorates' => $availableDirectorates,
            'activeCycleId'      => $activeCycle?->cycle_id,
            'academicYear'       => $activeCycle?->academic_year ?? '2026/2027',
            'activeVersionTitle' => $activeVersion?->title ?? 'المعايير الوطنية لجودة التعليم المدرسي',
            'summaryStats'       => [
                'totalEvaluatedSchools'       => $totalSchools,
                'completedReviewCount'        => $completedReviewCount,
                'overallCompliancePercentage' => $overallCompliance,
                'nationalMeanScore'           => $averageScore,
            ],
            'governanceNotice' => 'التحليلات مبنية على المتوسط الموزون للأوزان النسبية الرسمية للمعايير السبعة (100%) ومستبعدة تماماً من أي ترتيب تنافسي بين المدارس.',
        ];
    }

    /**
     * التحقق الموحد من صلاحية الوصول للمقارنة التاريخية وتصديرها:
     * - مستخدم المدرسة (مقيّم / مدير): يصل لمدرسته فقط (Decision 9: 404 لمدرسة أخرى).
     * - المشرف الوزاري / الإقليمي: يخضع لصلاحيات الإشراف والنطاق الجغرافي.
     * - بقية الأدوار (مثل مسؤول النظام ومدير المعايير): 403 محظور (BR-GEN-06).
     */
    private function authorizeHistoricalSchoolAccess(?User $user, School $school): ?JsonResponse
    {
        if (!$user) {
            return ApiResponse::unauthorized();
        }

        if ($user->user_type === 'school') {
            if ((int) $user->school_id !== (int) $school->school_id) {
                return ApiResponse::notFound('المدرسة غير موجودة أو غير مصرح بالوصول إليها.');
            }

            if (!$user->hasPermission('reports.view') && !$user->hasPermission('evaluations.view')) {
                return ApiResponse::forbidden('غير مصرح بالوصول إلى المقارنة التاريخية للمدرسة.');
            }

            return null;
        }

        if (!$user->hasPermission('supervision.review') && !$user->hasPermission('analytics.view')) {
            return ApiResponse::forbidden('غير مصرح بالوصول إلى المقارنة التاريخية للمدرسة.');
        }

        return $this->ensureSchoolInSupervisorScope($user, $school);
    }

    /**
     * 8. مقارنة وتتبع اتجاه أداء المدرسة عبر الدورات (FR-SUP-18 / UC-SUP-07)
     * GET /api/v1/schools/{id}/historical-comparison
     */
    public function historicalComparison(int $id, Request $request): JsonResponse
    {
        $school = School::findOrFail($id);

        if ($denied = $this->authorizeHistoricalSchoolAccess($request->user(), $school)) {
            return $denied;
        }

        $baseCycleParam = $request->query('base_cycle') ?? $request->query('baseCycle');
        $compareCycleParam = $request->query('compare_cycle') ?? $request->query('compareCycle');

        if ($this->isSameCycleComparison($school, $baseCycleParam, $compareCycleParam)) {
            return ApiResponse::unprocessable('لا يمكن إجراء مقارنة تاريخية بين نفس الدورة التقييمية؛ يرجى اختيار دورتين مختلفتين');
        }

        $data = $this->buildHistoricalComparisonData($school, $baseCycleParam, $compareCycleParam);

        return ApiResponse::success($data, 'تم تحميل مصفوفة المقارنة التراكمية بنجاح.');
    }

    /**
     * بناء مصفوفة المقارنة التاريخية التراكمية للمعايير السبعة والمجالات الـ 14 والمؤشرات الـ 109 (FR-SUP-18 & UC-SUP-07)
     */
    private function buildHistoricalComparisonData(School $school, ?string $baseCycleParam = null, ?string $compareCycleParam = null): array
    {
        $schoolEvals = Evaluation::where('school_id', $school->school_id)
            ->with([
                'cycle.version',
                'results.indicator.subStandard.standard',
                'results.scoreDescriptor.scoreLevel',
                'results.notes',
                'results.verificationTools',
            ])
            ->orderByDesc('evaluation_id')
            ->get();

        $availableCycles = $schoolEvals->map(fn ($ev) => [
            'cycleId'          => $ev->cycle?->cycle_id,
            'name'             => $ev->cycle?->name ?? "دورة {$ev->cycle?->academic_year}",
            'academicYear'     => $ev->cycle?->academic_year,
            'status'           => $ev->cycle?->status,
            'evaluationStatus' => $ev->status,
            'versionNo'        => $ev->cycle?->version?->version_no ?? '2026.1',
            'versionName'      => $ev->cycle?->version?->source_description ?? $ev->cycle?->version?->version_no ?? 'الإصدار الوطني الأول',
        ])->filter(fn ($c) => !empty($c['cycleId']))->values()->toArray();

        $schoolSummary = [
            'schoolId'         => $school->school_id,
            'schoolCode'       => $school->identification_data ?? $school->school_code ?? "SCH-{$school->school_id}",
            'schoolName'       => $school->name ?? $school->school_name,
            'governorate'      => $school->governorate,
            'directorate'      => $school->educational_district,
            'educationalStage' => $school->educational_stage,
        ];

        if ($schoolEvals->isEmpty()) {
            return [
                'school'            => $schoolSummary,
                'hasPreviousCycle'  => false,
                'alternateFlow'     => true,
                'isSingleCycleOnly' => true,
                'notice'            => 'التقييم التأسيسي الأول للمدرسة؛ لا تتوفر أي تقييمات مسجلة لهذه المدرسة حتى الآن.',
                'baseCycle'         => ['name' => 'لا توجد دورة', 'academicYear' => '—', 'versionNo' => '—', 'versionName' => '—'],
                'comparedCycle'     => ['name' => 'لا توجد دورة', 'academicYear' => '—', 'versionNo' => '—', 'versionName' => '—'],
                'trajectory'        => [
                    'currentTotalScore'   => 0.0,
                    'previousTotalScore'  => 0.0,
                    'netDelta'            => 0.0,
                    'growthPercentage'    => 0.0,
                    'growthDirection'     => 'neutral',
                    'growthPillText'      => 'التقييم التأسيسي الأول',
                    'improvedCount'       => 0,
                    'regressedCount'      => 0,
                    'maintainedCount'     => 0,
                    'newlyEvaluatedCount' => 0,
                ],
                'standardsDeltas'      => [],
                'allIndicatorsDeltas'  => [],
                'deprecatedIndicators' => [],
                'cyclesTimeline'       => [],
                'availableCycles'      => [],
                'impactMetrics'        => [
                    'planGapsClosedPercentage'             => 0.0,
                    'evidenceQualityGrowthPercentage'      => 0.0,
                    'completionRequestsReductionPercentage'=> 0.0,
                ],
                'recommendations' => [
                    'التقييم التأسيسي الأول للمدرسة؛ لا تتوفر نتائج لدورات سابقة.',
                ],
            ];
        }

        $baseEval = $this->findMatchingEvaluation($schoolEvals, $baseCycleParam) ?? $schoolEvals->first();
        $compEval = $compareCycleParam
            ? $this->findMatchingEvaluation($schoolEvals, $compareCycleParam, $baseEval->evaluation_id)
            : $schoolEvals->first(fn ($ev) => $ev->evaluation_id !== $baseEval->evaluation_id);

        $hasPrev = ($compEval !== null);

        $baseVersion = $baseEval->cycle?->version ?? StandardVersion::where('status', 'Active')->first() ?? StandardVersion::first();
        $compVersion = $compEval?->cycle?->version ?? $baseVersion;
        $isVersionMismatch = $hasPrev && ($baseVersion?->version_id !== $compVersion?->version_id);
        $versionNotice = $isVersionMismatch
            ? "تنبيه وفق (BR-GEN-05): ترتبط الدورة الحالية بإصدار المعايير ({$baseVersion?->version_no}) بينما الدورة السابقة بإصدار ({$compVersion?->version_no}). تمت المقارنة بالمطابقة الثنائية لرموز المؤشرات المشتركة."
            : null;

        $standardRelations = [
            'subStandards.indicators.verificationTools',
            'subStandards.indicators.scoreDescriptors.scoreLevel',
            'subStandards.indicators.evidenceRequirements',
        ];

        $standards = Standard::with($standardRelations)
            ->where('version_id', $baseVersion?->version_id ?? 1)
            ->orderBy('standard_id')
            ->get();

        $compStandards = $isVersionMismatch && $compVersion
            ? Standard::with($standardRelations)
                ->where('version_id', $compVersion->version_id)
                ->orderBy('standard_id')
                ->get()
            : $standards;

        $prevStandardsByCode = $compStandards->keyBy('code');
        $prevSubStandardsByCode = $compStandards->flatMap->subStandards->keyBy('code');
        $prevIndicatorsByCode = $compStandards->flatMap(fn ($s) => $s->subStandards->flatMap->indicators)->keyBy('code');

        $baseResultsByCode = $baseEval->results
            ->whereNotNull('score')
            ->keyBy(fn ($r) => $r->indicator?->code ?? (string) $r->indicator_id);

        $compResultsByCode = $hasPrev
            ? $compEval->results
                ->whereNotNull('score')
                ->keyBy(fn ($r) => $r->indicator?->code ?? (string) $r->indicator_id)
            : collect();

        $selectedEvalIds = array_values(array_filter([$baseEval->evaluation_id, $compEval?->evaluation_id]));
        $evidenceGroupedByEval = EvidenceLink::whereIn('evaluation_id', $selectedEvalIds)
            ->with(['documentVersion.document', 'indicator'])
            ->get()
            ->groupBy('evaluation_id');

        $baseEvidenceByCode = $this->groupEvidenceByIndicatorCode($evidenceGroupedByEval->get($baseEval->evaluation_id, collect()));
        $compEvidenceByCode = $hasPrev
            ? $this->groupEvidenceByIndicatorCode($evidenceGroupedByEval->get($compEval->evaluation_id, collect()))
            : [];

        $schoolPlans = ImprovementPlan::where('school_id', $school->school_id)
            ->with(['areas.indicator', 'areas.result.indicator', 'actions'])
            ->get();

        $basePlanCoverage = $this->buildPlanCoverageByIndicatorCode(
            $schoolPlans->where('cycle_id', $baseEval->cycle_id)
        );

        $allIndicatorsDeltas = [];
        $indicatorStats = ['improved' => 0, 'regressed' => 0, 'maintained' => 0, 'new' => 0];
        $baseIndicatorCodesSeen = [];

        foreach ($standards as $std) {
            foreach ($std->subStandards as $sub) {
                foreach ($sub->indicators as $ind) {
                    $code = (string) $ind->code;
                    $baseIndicatorCodesSeen[$code] = true;

                    $currRes = $baseResultsByCode->get($code);
                    $prevRes = $compResultsByCode->get($code);

                    if (!$currRes && !$prevRes) {
                        continue;
                    }

                    $entry = $this->buildIndicatorDeltaItem(
                        $std,
                        $sub,
                        $ind,
                        $prevIndicatorsByCode->get($code),
                        $currRes,
                        $prevRes,
                        $baseEvidenceByCode[$code] ?? [],
                        $compEvidenceByCode[$code] ?? [],
                        $basePlanCoverage[$code] ?? null,
                        $hasPrev,
                        $isVersionMismatch
                    );

                    if (isset($indicatorStats[$entry['trend']])) {
                        $indicatorStats[$entry['trend']]++;
                    }

                    $allIndicatorsDeltas[] = $entry;
                }
            }
        }

        // مؤشرات ملغاة/مستبعدة في الإصدار الأحدث وفق (BR-SCH-07) للشفافية دون خصم وهمي
        $deprecatedIndicators = [];
        if ($hasPrev) {
            foreach ($compResultsByCode as $code => $prevRes) {
                if (isset($baseIndicatorCodesSeen[(string) $code])) {
                    continue;
                }
                $prevInd = $prevRes->indicator ?? $prevIndicatorsByCode->get((string) $code);
                $prevScore = (int) $prevRes->score;
                $deprecatedIndicators[] = [
                    'indicatorId'           => $prevRes->indicator_id,
                    'code'                  => (string) $code,
                    'name'                  => $prevInd?->name ?? "مؤشر ({$code})",
                    'standardId'            => $prevInd?->subStandard?->standard?->standard_id ?? 0,
                    'standardName'          => $prevInd?->subStandard?->standard?->name ?? 'معيار سابق',
                    'subStandardId'         => $prevInd?->subStandard?->sub_standard_id ?? 0,
                    'subStandardName'       => $prevInd?->subStandard?->name ?? 'معيار فرعي سابق',
                    'weight'                => (float) ($prevInd?->weight ?? 0),
                    'previousScore'         => $prevScore,
                    'currentScore'          => 0,
                    'delta'                 => 0,
                    'trend'                 => 'deprecated',
                    'previousScoreLabel'    => $this->resolveScoreLabel($prevRes, $prevScore),
                    'previousDescriptor'    => $this->resolveDescriptorText($prevRes, $prevInd, $prevScore),
                    'previousJustification' => $this->extractJustification($prevRes, $compEvidenceByCode[(string) $code] ?? []),
                    'previousEvidenceCount' => count($compEvidenceByCode[(string) $code] ?? []),
                ];
            }
        }

        $indicatorsByStandardId = collect($allIndicatorsDeltas)->groupBy('standardId');
        $standardsDeltas = [];
        $baseTotalScores = [];
        $compTotalScores = [];

        foreach ($standards as $std) {
            $stdDelta = $this->buildStandardAndSubStandardDelta(
                $std,
                $prevStandardsByCode->get($std->code),
                $prevSubStandardsByCode,
                $baseResultsByCode,
                $compResultsByCode,
                $indicatorsByStandardId->get($std->standard_id, collect()),
                $hasPrev
            );

            if ($stdDelta['_hasBaseScores']) {
                $baseTotalScores[] = $stdDelta['currentScore'];
            }
            if ($stdDelta['_hasCompScores']) {
                $compTotalScores[] = $stdDelta['previousScore'];
            }
            unset($stdDelta['_hasBaseScores'], $stdDelta['_hasCompScores']);
            $standardsDeltas[] = $stdDelta;
        }

        $currentTotalScore = !empty($baseTotalScores) ? round(array_sum($baseTotalScores) / count($baseTotalScores), 2) : 0.0;
        $previousTotalScore = ($hasPrev && !empty($compTotalScores)) ? round(array_sum($compTotalScores) / count($compTotalScores), 2) : 0.0;
        $netDelta = $hasPrev ? round($currentTotalScore - $previousTotalScore, 2) : 0.0;
        $growthPercentage = ($hasPrev && $previousTotalScore > 0) ? round(($netDelta / $previousTotalScore) * 100, 1) : 0.0;

        $growthDirection = $netDelta > 0 ? 'positive' : ($netDelta < 0 ? 'negative' : 'neutral');
        $growthPillText = match ($growthDirection) {
            'positive' => "اتجاه نمو إيجابي +{$growthPercentage}%",
            'negative' => "تراجع في الأداء {$growthPercentage}%",
            default    => $hasPrev ? 'أداء مستقر 0%' : 'التقييم التأسيسي الأول',
        };

        $cyclesTimeline = $this->buildCyclesTimeline($schoolEvals, $schoolPlans);
        $evidenceAndPlanStats = $this->buildEvidenceAndPlanStats(
            $baseEval,
            $compEval,
            $evidenceGroupedByEval,
            $schoolPlans,
            $allIndicatorsDeltas,
            $hasPrev
        );

        $improvedCount = $indicatorStats['improved'];
        $regressedCount = $indicatorStats['regressed'];
        $maintainedCount = $indicatorStats['maintained'];
        $newlyEvaluatedCount = $indicatorStats['new'];
        $totalInds = max(1, count($allIndicatorsDeltas));

        $planGapsClosed = $evidenceAndPlanStats['planActionsTotal'] > 0
            ? round($evidenceAndPlanStats['planProgressPercentage'], 1)
            : round(($improvedCount / $totalInds) * 100, 1);

        $evidenceGrowth = 0.0;
        if ($hasPrev) {
            if ($evidenceAndPlanStats['previousEvidenceTotal'] > 0) {
                $diffEv = $evidenceAndPlanStats['currentEvidenceTotal'] - $evidenceAndPlanStats['previousEvidenceTotal'];
                $evidenceGrowth = round(($diffEv / $evidenceAndPlanStats['previousEvidenceTotal']) * 100, 1);
            } else {
                $evidenceGrowth = round(max(0, $netDelta), 1);
            }
        }

        $completionReduction = 0.0;
        if ($hasPrev) {
            $prevReq = $evidenceAndPlanStats['previousCompletionRequests'];
            $currReq = $evidenceAndPlanStats['currentCompletionRequests'];
            if ($prevReq > 0) {
                $completionReduction = round((($prevReq - $currReq) / $prevReq) * 100, 1);
            } elseif ($improvedCount > $regressedCount) {
                $completionReduction = round((($improvedCount - $regressedCount) / $totalInds) * 100, 1);
            }
        }

        $baseVerLabel = $baseVersion?->source_description ?? ($baseVersion?->version_no ? "إصدار {$baseVersion->version_no}" : 'الإصدار الوطني الأول');
        $compVerLabel = $compVersion?->source_description ?? ($compVersion?->version_no ? "إصدار {$compVersion->version_no}" : 'الإصدار الوطني الأول');

        return [
            'school'            => $schoolSummary,
            'hasPreviousCycle'  => $hasPrev,
            'alternateFlow'     => !$hasPrev,
            'isSingleCycleOnly' => !$hasPrev,
            'notice'            => !$hasPrev
                ? 'التقييم التأسيسي الأول للمدرسة؛ لا تتوفر نتائج لدورات سابقة كافية لإجراء المقارنة التراكمية وفق (UC-SUP-07).'
                : null,
            'baseCycle' => [
                'cycleId'          => $baseEval->cycle?->cycle_id,
                'name'             => $baseEval->cycle?->name ?? "دورة {$baseEval->cycle?->academic_year}",
                'academicYear'     => $baseEval->cycle?->academic_year ?? '2025/2026',
                'status'           => $baseEval->cycle?->status,
                'evaluationStatus' => $baseEval->status,
                'versionNo'        => $baseVersion?->version_no ?? '2026.1',
                'versionName'      => $baseVerLabel,
            ],
            'comparedCycle' => [
                'cycleId'          => $compEval?->cycle?->cycle_id,
                'name'             => $compEval?->cycle?->name ?? ($hasPrev ? "دورة {$compEval?->cycle?->academic_year}" : 'لا تتوفر دورة سابقة'),
                'academicYear'     => $compEval?->cycle?->academic_year ?? ($hasPrev ? '2024/2025' : '—'),
                'status'           => $compEval?->cycle?->status,
                'evaluationStatus' => $compEval?->status,
                'versionNo'        => $compVersion?->version_no ?? '2026.1',
                'versionName'      => $compVerLabel,
            ],
            'isVersionMismatch' => $isVersionMismatch,
            'versionNotice'     => $versionNotice,
            'versionDiffSummary'=> $isVersionMismatch ? [
                'baseVersionNo'      => $baseVersion?->version_no,
                'comparedVersionNo'  => $compVersion?->version_no,
                'sharedCount'        => count($allIndicatorsDeltas) - $newlyEvaluatedCount,
                'newInBaseCount'     => $newlyEvaluatedCount,
                'deprecatedCount'    => count($deprecatedIndicators),
                'rewordedCount'      => collect($allIndicatorsDeltas)->where('isIndicatorTextChanged', true)->count(),
                'reweightedStandards'=> collect($standardsDeltas)->filter(fn ($s) => abs($s['weightDelta'] ?? 0) > 0.001)->count(),
            ] : null,
            'trajectory' => [
                'currentTotalScore'    => $currentTotalScore,
                'previousTotalScore'   => $previousTotalScore,
                'currentPercentage'    => round(($currentTotalScore / 3.0) * 100, 1),
                'previousPercentage'   => round(($previousTotalScore / 3.0) * 100, 1),
                'netDelta'             => $netDelta,
                'growthPercentage'     => abs($growthPercentage),
                'growthDirection'      => $growthDirection,
                'growthPillText'       => $growthPillText,
                'improvedCount'        => $improvedCount,
                'regressedCount'       => $regressedCount,
                'maintainedCount'      => $maintainedCount,
                'newlyEvaluatedCount'  => $newlyEvaluatedCount,
                'deprecatedCount'      => count($deprecatedIndicators),
            ],
            'standardsDeltas'      => $standardsDeltas,
            'allIndicatorsDeltas'  => $allIndicatorsDeltas,
            'deprecatedIndicators' => $deprecatedIndicators,
            'cyclesTimeline'       => $cyclesTimeline,
            'availableCycles'      => $availableCycles,
            'evidenceAndPlanStats' => $evidenceAndPlanStats,
            'impactMetrics'        => [
                'planGapsClosedPercentage'              => $planGapsClosed,
                'evidenceQualityGrowthPercentage'       => $evidenceGrowth,
                'completionRequestsReductionPercentage' => $completionReduction,
            ],
            'recommendations'   => $this->buildHistoricalRecommendations($standardsDeltas, $allIndicatorsDeltas, $evidenceAndPlanStats, $hasPrev),
            'schoolId'          => $school->school_id,
            'schoolCode'        => $school->identification_data ?? $school->school_code ?? "SCH-{$school->school_id}",
            'schoolName'        => $school->name ?? $school->school_name,
            'currentCycle'      => $baseEval->cycle?->academic_year ?? '2025/2026',
            'comparedCycleYear' => $compEval?->cycle?->academic_year ?? ($hasPrev ? '2024/2025' : 'لا تتوفر دورة سابقة'),
            'currentScore'      => $currentTotalScore,
            'previousScore'     => $previousTotalScore,
            'scoreDelta'        => $netDelta,
            'overallTrend'      => $growthDirection === 'positive' ? 'up' : ($growthDirection === 'negative' ? 'down' : 'stable'),
        ];
    }

    private function findMatchingEvaluation($schoolEvals, ?string $param, ?int $excludeEvaluationId = null): ?Evaluation
    {
        if (empty($param)) {
            return null;
        }

        // الأولوية 1: المطابقة الدقيقة برقم الدورة الفعلي (cycle_id) لتفادي تداخل دورتين في نفس العام الدراسي
        $exactById = $schoolEvals->first(function ($ev) use ($param, $excludeEvaluationId) {
            if ($excludeEvaluationId !== null && (int) $ev->evaluation_id === $excludeEvaluationId) {
                return false;
            }
            return (string) $ev->cycle?->cycle_id === (string) $param;
        });
        if ($exactById) {
            return $exactById;
        }

        // الأولوية 2: المطابقة بالعام الدراسي أو مسمى الدورة
        return $schoolEvals->first(function ($ev) use ($param, $excludeEvaluationId) {
            if ($excludeEvaluationId !== null && (int) $ev->evaluation_id === $excludeEvaluationId) {
                return false;
            }
            return (string) $ev->cycle?->academic_year === (string) $param
                || (string) $ev->cycle?->name === (string) $param;
        });
    }

    private function groupEvidenceByIndicatorCode($links): array
    {
        $grouped = [];
        foreach ($links as $link) {
            $code = $link->indicator?->code;
            if (!$code) {
                continue;
            }
            $grouped[$code][] = [
                'title'         => $link->documentVersion?->document?->title ?? $link->documentVersion?->file_name ?? 'مستند شاهد',
                'documentType'  => $link->documentVersion?->document?->document_type,
                'fileName'      => $link->documentVersion?->file_name,
                'justification' => $link->justification,
                'status'        => $link->status,
            ];
        }
        return $grouped;
    }

    private function buildPlanCoverageByIndicatorCode($plans): array
    {
        $coverage = [];
        foreach ($plans as $plan) {
            $actionsByArea = $plan->actions->groupBy('area_id');
            foreach ($plan->areas as $area) {
                $code = $area->indicator?->code ?? $area->result?->indicator?->code;
                if (!$code) {
                    continue;
                }
                $areaActions = $actionsByArea->get($area->area_id, collect());
                $prevEntry = $coverage[$code] ?? [
                    'planId'                => $plan->plan_id,
                    'planTitle'             => $plan->title,
                    'planStatus'            => $plan->status,
                    'actionsCount'          => 0,
                    'completedActionsCount' => 0,
                ];
                $prevEntry['actionsCount'] += $areaActions->count();
                $prevEntry['completedActionsCount'] += $areaActions->where('status', 'Done')->count();
                $coverage[$code] = $prevEntry;
            }
        }
        return $coverage;
    }

    private function resolveScoreLabel(?EvaluationResult $res, ?int $score): ?string
    {
        if ($score === null) {
            return null;
        }
        $fromModel = $res?->scoreDescriptor?->scoreLevel?->label ?? $res?->scoreDescriptor?->label;
        if (!empty($fromModel)) {
            return $fromModel;
        }
        return match ($score) {
            3       => 'متميز (3/3)',
            2       => 'متحقق / متقن (2/3)',
            1       => 'متحقق جزئياً (1/3)',
            default => 'غير متحقق (0/3)',
        };
    }

    private function resolveDescriptorText(?EvaluationResult $res, $indicator, ?int $score): ?string
    {
        if ($score === null) {
            return null;
        }
        if (!empty($res?->scoreDescriptor?->description)) {
            return $res->scoreDescriptor->description;
        }
        if ($indicator && $indicator->relationLoaded('scoreDescriptors')) {
            $matched = $indicator->scoreDescriptors->first(function ($d) use ($score) {
                if ($d->relationLoaded('scoreLevel') && $d->scoreLevel) {
                    return (int) $d->scoreLevel->score_value === $score;
                }
                return ((int) $d->display_order - 1) === $score;
            });
            if ($matched) {
                return $matched->description;
            }
        }
        return null;
    }

    private function extractJustification(?EvaluationResult $res, array $evidenceItems): ?string
    {
        if (!empty($res?->textual_result)) {
            return trim((string) $res->textual_result);
        }
        $noteText = $res?->notes?->first()?->text;
        if (!empty($noteText)) {
            return trim((string) $noteText);
        }
        foreach ($evidenceItems as $ev) {
            if (!empty($ev['justification'])) {
                return trim((string) $ev['justification']);
            }
        }
        return null;
    }

    private function buildIndicatorDeltaItem(
        $std,
        $sub,
        $ind,
        $prevInd,
        ?EvaluationResult $currRes,
        ?EvaluationResult $prevRes,
        array $currEvDocs,
        array $prevEvDocs,
        ?array $planInfo,
        bool $hasPrev,
        bool $isVersionMismatch
    ): array {
        $currScore = $currRes ? (int) $currRes->score : null;
        $prevScore = $prevRes ? (int) $prevRes->score : null;

        if ($hasPrev && $prevScore !== null && $currScore !== null) {
            $delta = $currScore - $prevScore;
            $trend = $delta > 0 ? 'improved' : ($delta < 0 ? 'regressed' : 'maintained');
        } elseif ($currScore !== null && ($prevScore === null || !$hasPrev)) {
            $delta = 0;
            $trend = 'new';
        } else {
            $delta = 0;
            $trend = 'deprecated';
        }

        $verificationTools = $ind->verificationTools->pluck('name')->filter()->unique()->values()->toArray();
        if (empty($verificationTools) && $currRes && $currRes->relationLoaded('verificationTools')) {
            $verificationTools = $currRes->verificationTools->pluck('name')->filter()->unique()->values()->toArray();
        }

        $reqCount = $ind->evidenceRequirements->where('required', true)->count();

        return [
            'indicatorId'            => $ind->indicator_id,
            'code'                   => $ind->code,
            'name'                   => $ind->name,
            'standardId'             => $std->standard_id,
            'standardName'           => $std->name,
            'subStandardId'          => $sub->sub_standard_id,
            'subStandardName'        => $sub->name,
            'weight'                 => (float) $ind->weight,
            'previousWeight'         => (float) ($prevInd?->weight ?? $ind->weight),
            'previousScore'          => $prevScore ?? 0,
            'currentScore'           => $currScore ?? 0,
            'delta'                  => $delta,
            'trend'                  => $trend,
            'previousPercentage'     => $prevScore !== null ? round(($prevScore / 3.0) * 100, 1) : 0.0,
            'currentPercentage'      => $currScore !== null ? round(($currScore / 3.0) * 100, 1) : 0.0,
            'percentageDelta'        => ($hasPrev && $prevScore !== null && $currScore !== null) ? round(($delta / 3.0) * 100, 1) : 0.0,
            'previousScoreLabel'     => $this->resolveScoreLabel($prevRes, $prevScore),
            'currentScoreLabel'      => $this->resolveScoreLabel($currRes, $currScore),
            'previousDescriptor'     => $this->resolveDescriptorText($prevRes, $prevInd ?? $ind, $prevScore),
            'currentDescriptor'      => $this->resolveDescriptorText($currRes, $ind, $currScore),
            'previousJustification'  => $this->extractJustification($prevRes, $prevEvDocs),
            'currentJustification'   => $this->extractJustification($currRes, $currEvDocs),
            'previousEvidenceCount'  => count($prevEvDocs),
            'currentEvidenceCount'   => count($currEvDocs),
            'requiredEvidenceCount'  => $reqCount,
            'previousEvidenceDocs'   => array_slice($prevEvDocs, 0, 5),
            'currentEvidenceDocs'    => array_slice($currEvDocs, 0, 5),
            'verificationTools'      => $verificationTools,
            'isIndicatorTextChanged' => $hasPrev && $isVersionMismatch && $prevInd && trim((string) $prevInd->name) !== trim((string) $ind->name),
            'previousIndicatorName'  => $prevInd?->name,
            'hasImprovementAction'   => $planInfo !== null,
            'improvementPlanInfo'    => $planInfo,
        ];
    }

    private function buildStandardAndSubStandardDelta(
        $std,
        $prevStd,
        $prevSubStandardsByCode,
        $baseResultsByCode,
        $compResultsByCode,
        $stdIndicatorDeltas,
        bool $hasPrev
    ): array {
        $stdIndCodes = $std->subStandards->flatMap->indicators->pluck('code')->toArray();

        $stdBaseScores = [];
        $stdCompScores = [];
        foreach ($stdIndCodes as $c) {
            if ($baseResultsByCode->has($c)) {
                $stdBaseScores[] = (int) $baseResultsByCode->get($c)->score;
            }
            if ($compResultsByCode->has($c)) {
                $stdCompScores[] = (int) $compResultsByCode->get($c)->score;
            }
        }

        $baseAvg = !empty($stdBaseScores) ? round(array_sum($stdBaseScores) / count($stdBaseScores), 2) : 0.0;
        $compAvg = ($hasPrev && !empty($stdCompScores)) ? round(array_sum($stdCompScores) / count($stdCompScores), 2) : 0.0;
        $delta = $hasPrev ? round($baseAvg - $compAvg, 2) : 0.0;
        $trend = $delta > 0 ? 'up' : ($delta < 0 ? 'down' : 'same');

        $subStandardsDeltas = [];
        $indsBySub = $stdIndicatorDeltas->groupBy('subStandardId');
        foreach ($std->subStandards as $sub) {
            $subCodes = $sub->indicators->pluck('code')->toArray();
            $subBase = [];
            $subComp = [];
            foreach ($subCodes as $sc) {
                if ($baseResultsByCode->has($sc)) {
                    $subBase[] = (int) $baseResultsByCode->get($sc)->score;
                }
                if ($compResultsByCode->has($sc)) {
                    $subComp[] = (int) $compResultsByCode->get($sc)->score;
                }
            }
            $sBaseAvg = !empty($subBase) ? round(array_sum($subBase) / count($subBase), 2) : 0.0;
            $sCompAvg = ($hasPrev && !empty($subComp)) ? round(array_sum($subComp) / count($subComp), 2) : 0.0;
            $sDelta = $hasPrev ? round($sBaseAvg - $sCompAvg, 2) : 0.0;
            $sInds = $indsBySub->get($sub->sub_standard_id, collect());
            $prevSub = $prevSubStandardsByCode->get($sub->code);

            $subStandardsDeltas[] = [
                'subStandardId'      => $sub->sub_standard_id,
                'code'               => $sub->code,
                'name'               => $sub->name,
                'weight'             => (float) $sub->weight,
                'previousWeight'     => (float) ($prevSub?->weight ?? $sub->weight),
                'indicatorsCount'    => $sub->indicators->count(),
                'previousScore'      => $sCompAvg,
                'currentScore'       => $sBaseAvg,
                'delta'              => $sDelta,
                'previousPercentage' => round(($sCompAvg / 3.0) * 100, 1),
                'currentPercentage'  => round(($sBaseAvg / 3.0) * 100, 1),
                'percentageDelta'    => $hasPrev ? round((($sBaseAvg - $sCompAvg) / 3.0) * 100, 1) : 0.0,
                'improvedCount'      => $sInds->where('trend', 'improved')->count(),
                'regressedCount'     => $sInds->where('trend', 'regressed')->count(),
                'maintainedCount'    => $sInds->where('trend', 'maintained')->count(),
                'trend'              => $sDelta > 0 ? 'up' : ($sDelta < 0 ? 'down' : 'same'),
            ];
        }

        $prevWeight = (float) ($prevStd?->weight ?? $std->weight);

        return [
            'standardId'         => $std->standard_id,
            'code'               => $std->code ?? "STD-{$std->standard_id}",
            'name'               => $std->name,
            'weight'             => (float) $std->weight,
            'previousWeight'     => $prevWeight,
            'weightDelta'        => round((float) $std->weight - $prevWeight, 2),
            'indicatorsCount'    => count($stdIndCodes),
            'previousScore'      => $compAvg,
            'currentScore'       => $baseAvg,
            'delta'              => $delta,
            'previousPercentage' => round(($compAvg / 3.0) * 100, 1),
            'currentPercentage'  => round(($baseAvg / 3.0) * 100, 1),
            'percentageDelta'    => $hasPrev ? round((($baseAvg - $compAvg) / 3.0) * 100, 1) : 0.0,
            'improvedCount'      => $stdIndicatorDeltas->where('trend', 'improved')->count(),
            'regressedCount'     => $stdIndicatorDeltas->where('trend', 'regressed')->count(),
            'maintainedCount'    => $stdIndicatorDeltas->where('trend', 'maintained')->count(),
            'newCount'           => $stdIndicatorDeltas->where('trend', 'new')->count(),
            'trend'              => $trend,
            'subStandards'       => $subStandardsDeltas,
            '_hasBaseScores'     => !empty($stdBaseScores),
            '_hasCompScores'     => !empty($stdCompScores),
        ];
    }

    private function buildCyclesTimeline($schoolEvals, $schoolPlans): array
    {
        $evalIds = $schoolEvals->pluck('evaluation_id')->all();
        $evidenceCounts = EvidenceLink::whereIn('evaluation_id', $evalIds)
            ->selectRaw('evaluation_id, COUNT(*) as cnt')
            ->groupBy('evaluation_id')
            ->pluck('cnt', 'evaluation_id');

        $subsByEval = EvaluationSubmission::whereHas('report', fn ($q) => $q->whereIn('evaluation_id', $evalIds))
            ->with(['report:report_id,evaluation_id', 'completionRequests'])
            ->get()
            ->groupBy(fn ($s) => $s->report?->evaluation_id);

        return $schoolEvals->sortBy('evaluation_id')->values()->map(function ($ev) use ($evidenceCounts, $subsByEval, $schoolPlans) {
            $scored = $ev->results->whereNotNull('score');
            $avgScore = $scored->isNotEmpty() ? round((float) $scored->avg('score'), 2) : 0.0;
            $evSubs = $subsByEval->get($ev->evaluation_id, collect());
            $reqCount = $evSubs->sum(fn ($s) => $s->completionRequests->count());
            $cyclePlans = $schoolPlans->where('cycle_id', $ev->cycle_id);
            $actionsCount = $cyclePlans->sum(fn ($p) => $p->actions->count());

            return [
                'evaluationId'            => $ev->evaluation_id,
                'cycleId'                 => $ev->cycle?->cycle_id,
                'name'                    => $ev->cycle?->name ?? "دورة {$ev->cycle?->academic_year}",
                'academicYear'            => $ev->cycle?->academic_year ?? '—',
                'status'                  => $ev->cycle?->status,
                'evaluationStatus'        => $ev->status,
                'versionNo'               => $ev->cycle?->version?->version_no ?? '2026.1',
                'overallScore'            => $avgScore,
                'overallPercentage'       => round(($avgScore / 3.0) * 100, 1),
                'evaluatedIndicatorsCount'=> $scored->count(),
                'evidenceLinksCount'      => (int) ($evidenceCounts[$ev->evaluation_id] ?? 0),
                'completionRequestsCount' => (int) $reqCount,
                'improvementActionsCount' => (int) $actionsCount,
            ];
        })->toArray();
    }

    private function buildEvidenceAndPlanStats($baseEval, $compEval, $evidenceGroupedByEval, $schoolPlans, array $allIndicatorsDeltas, bool $hasPrev): array
    {
        $evalIds = array_values(array_filter([$baseEval->evaluation_id, $compEval?->evaluation_id]));
        $reqByEval = EvaluationSubmission::whereHas('report', fn ($q) => $q->whereIn('evaluation_id', $evalIds))
            ->with(['report:report_id,evaluation_id', 'completionRequests'])
            ->get()
            ->groupBy(fn ($s) => $s->report?->evaluation_id)
            ->map(fn ($grp) => $grp->sum(fn ($s) => $s->completionRequests->count()));

        $baseCyclePlans = $schoolPlans->where('cycle_id', $baseEval->cycle_id);
        $actionsTotal = $baseCyclePlans->sum(fn ($p) => $p->actions->count());
        $actionsDone = $baseCyclePlans->sum(fn ($p) => $p->actions->where('status', 'Done')->count());
        $avgActionProgress = $actionsTotal > 0
            ? round((float) $baseCyclePlans->flatMap->actions->avg('completion_percentage'), 1)
            : 0.0;

        $baseEvLinks = $evidenceGroupedByEval->get($baseEval->evaluation_id, collect());
        $compEvLinks = $hasPrev ? $evidenceGroupedByEval->get($compEval->evaluation_id, collect()) : collect();

        return [
            'previousEvidenceTotal'           => $compEvLinks->count(),
            'currentEvidenceTotal'            => $baseEvLinks->count(),
            'previousIndicatorsWithEvidence'  => collect($allIndicatorsDeltas)->where('previousEvidenceCount', '>', 0)->count(),
            'currentIndicatorsWithEvidence'   => collect($allIndicatorsDeltas)->where('currentEvidenceCount', '>', 0)->count(),
            'previousCompletionRequests'      => $hasPrev ? (int) ($reqByEval[$compEval->evaluation_id] ?? 0) : 0,
            'currentCompletionRequests'       => (int) ($reqByEval[$baseEval->evaluation_id] ?? 0),
            'planActionsTotal'                => (int) $actionsTotal,
            'planActionsDone'                 => (int) $actionsDone,
            'planProgressPercentage'          => $avgActionProgress,
            'indicatorsCoveredByPlans'        => collect($allIndicatorsDeltas)->where('hasImprovementAction', true)->count(),
        ];
    }

    private function buildHistoricalRecommendations(array $standardsDeltas, array $allIndicatorsDeltas, array $stats, bool $hasPrev): array
    {
        if (!$hasPrev) {
            return [
                'اعتماد نتائج هذه الدورة كخط أساس مرجعي لقياس مسار التحسن في الدورات التقييمية القادمة.',
                'التركيز في خطط التحسين على المؤشرات ذات التقدير المنخفض وتوثيق شواهدها بالكامل.',
            ];
        }

        $recommendations = [];
        $lowestRegressed = collect($standardsDeltas)->sortBy('delta')->first();
        if ($lowestRegressed && ($lowestRegressed['delta'] ?? 0) < 0) {
            $recommendations[] = "إعطاء أولوية عاجلة لمعيار «{$lowestRegressed['name']}» الذي شهد أكبر تراجع بمقدار ({$lowestRegressed['delta']}) وإدراج مؤشراته ضمن خطة التحسين.";
        }

        $highestGrowth = collect($standardsDeltas)->sortByDesc('delta')->first();
        if ($highestGrowth && ($highestGrowth['delta'] ?? 0) > 0) {
            $recommendations[] = "توثيق وتعميم الممارسات الناجحة في معيار «{$highestGrowth['name']}» بعد تحقيقه أعلى نمو (+{$highestGrowth['delta']}).";
        }

        $uncoveredWeak = collect($allIndicatorsDeltas)
            ->filter(fn ($i) => ($i['currentScore'] ?? 0) <= 1 && empty($i['hasImprovementAction']))
            ->count();
        if ($uncoveredWeak > 0) {
            $recommendations[] = "يوجد ({$uncoveredWeak}) مؤشرات ضعيفة (درجة 0 أو 1) غير مغطاة بعد بإجراءات تحسين في الدورة الحالية؛ يُوصى بربطها فوراً بالخطة.";
        }

        if (($stats['currentEvidenceTotal'] ?? 0) > ($stats['previousEvidenceTotal'] ?? 0)) {
            $recommendations[] = "تحسّن التوثيق والأدلة المرتبطة من ({$stats['previousEvidenceTotal']}) إلى ({$stats['currentEvidenceTotal']}) شاهداً؛ استمروا في تعزيز الأدلة الإلزامية.";
        } else {
            $recommendations[] = 'رفع جودة وتغطية الشواهد الإثباتية المرتبطة بالمؤشرات لتقليص طلبات الاستكمال في الدورات اللاحقة.';
        }

        return $recommendations;
    }

    /**
     * 9. تصدير تقرير التحليلات المركزية PDF الرسمي عبر محرك mPDF
     * GET /api/v1/supervision/reports/analytics/pdf
     */
    public function exportAnalyticsPdf(Request $request)
    {
        $user = $request->user();
        $supervisorGovernorate = ($user && $user->hasRole('ministry_supervisor')) ? $user->governorate : null;

        if ($denied = $this->checkSelectedSchoolsScope($request, $supervisorGovernorate)) {
            return $denied;
        }

        $data = $this->buildCentralAnalyticsData($request);
        $html = View::make('reports.central_analytics_report', $data)->render();
        $pdfContent = $this->renderArabicMpdf($html, 'التقرير التحليلي المركزي - منصة ارتقاء');

        $govSlug = $supervisorGovernorate ? preg_replace('/[\\\\\\/:*?"<>|\\s]/', '_', $supervisorGovernorate) : 'all_governorates';
        $filename = "central_analytics_{$govSlug}_" . date('Ymd_His') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
            'Pragma'              => 'public',
        ]);
    }

    /**
     * 10. تصدير سجل متابعة المدرسة PDF
     * GET /api/v1/schools/{id}/tracking-log/pdf
     */
    public function exportTrackingLogPdf(Request $request, int $id)
    {
        $school = School::findOrFail($id);
        if ($denied = $this->ensureSchoolInSupervisorScope($request->user(), $school)) {
            return $denied;
        }

        $schoolName = $school->school_name ?? $school->name ?? 'مدرسة التقييم';
        $schoolCode = $school->identification_data ?? "SCH-{$id}";
        $notes = \App\Models\SupervisorNote::with('supervisor')
            ->where('school_id', $id)
            ->orderByDesc('created_at')
            ->get();

        $rowsHtml = '';
        foreach ($notes as $idx => $n) {
            $num = $idx + 1;
            $author = htmlspecialchars($n->supervisor?->full_name ?? 'مشرف وزاري', ENT_QUOTES, 'UTF-8');
            $type = htmlspecialchars((string) ($n->note_type ?? 'ملاحظة إشرافية'), ENT_QUOTES, 'UTF-8');
            $content = htmlspecialchars((string) ($n->note_text ?? $n->content ?? ''), ENT_QUOTES, 'UTF-8');
            $date = $n->created_at?->format('Y-m-d H:i') ?? '';
            $rowsHtml .= "<tr><td>{$num}</td><td>{$date}</td><td>{$type}</td><td>{$author}</td><td>{$content}</td></tr>";
        }
        if ($rowsHtml === '') {
            $rowsHtml = '<tr><td colspan="5" style="text-align:center;">لا توجد ملاحظات أو مذكرات إشرافية مسجلة حتى الآن.</td></tr>';
        }

        $html = <<<HTML
<div style="direction:rtl; font-family: amiri, dejavusans, sans-serif;">
  <h2 style="text-align:center; color:#1E293B; margin-bottom:4px;">الجمهورية اليمنية — وزارة التربية والتعليم والبحث العلمي</h2>
  <h3 style="text-align:center; color:#059669; margin-top:0;">سجل إجراءات المتابعة والمذكرات الإشرافية</h3>
  <p><strong>المدرسة:</strong> {$schoolName} ({$schoolCode}) &nbsp;|&nbsp; <strong>تاريخ التصدير:</strong> {$this->nowDateStr()}</p>
  <table border="1" cellpadding="6" cellspacing="0" width="100%" style="border-collapse:collapse; font-size:11pt;">
    <thead>
      <tr style="background-color:#F1F5F9;">
        <th>#</th><th>التاريخ</th><th>النوع</th><th>المشرف</th><th>النص / الإجراء</th>
      </tr>
    </thead>
    <tbody>{$rowsHtml}</tbody>
  </table>
</div>
HTML;

        $pdfContent = $this->renderArabicMpdf($html, "سجل المتابعة الإشرافية - {$schoolName}");
        $safeName = preg_replace('/[\\\\\\/:*?"<>|]/', '_', $schoolName);
        $filename = "tracking_log_{$safeName}_" . date('Ymd_His') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
        ]);
    }

    private function nowDateStr(): string
    {
        return date('Y-m-d H:i');
    }

    /**
     * 10.b تصدير سجل متابعة المدرسة Excel (.xlsx)
     * GET /api/v1/schools/{id}/tracking-log/excel
     */
    public function exportTrackingLogExcel(Request $request, int $id)
    {
        $school = School::findOrFail($id);
        if ($denied = $this->ensureSchoolInSupervisorScope($request->user(), $school)) {
            return $denied;
        }

        $schoolName = $school->school_name ?? $school->name ?? 'مدرسة التقييم';
        $notes = \App\Models\SupervisorNote::with('supervisor')
            ->where('school_id', $id)
            ->orderByDesc('created_at')
            ->get();

        $rows = $notes->map(fn ($n, $idx) => [
            $idx + 1,
            $n->created_at?->format('Y-m-d H:i') ?? '',
            $n->note_type ?? 'ملاحظة إشرافية',
            $n->supervisor?->full_name ?? 'مشرف وزاري',
            $n->note_text ?? $n->content ?? '',
        ]);

        $export = new class($rows) implements \Maatwebsite\Excel\Concerns\FromCollection, \Maatwebsite\Excel\Concerns\WithHeadings {
            public function __construct(private \Illuminate\Support\Collection $rows) {}
            public function collection(): \Illuminate\Support\Collection { return $this->rows; }
            public function headings(): array { return ['#', 'التاريخ', 'النوع', 'المشرف', 'النص / الإجراء']; }
        };

        $safeName = preg_replace('/[\\\\\\/:*?"<>|]/', '_', $schoolName);
        return \Maatwebsite\Excel\Facades\Excel::download($export, "tracking_log_{$safeName}_" . date('Ymd_His') . '.xlsx');
    }

    /**
     * 11. تصدير المقارنة التاريخية PDF
     * GET /api/v1/schools/{id}/historical-comparison/pdf
     */
    public function exportHistoricalComparisonPdf(Request $request, int $id)
    {
        $school = School::findOrFail($id);
        if ($denied = $this->authorizeHistoricalSchoolAccess($request->user(), $school)) {
            return $denied;
        }

        $baseCycle = $request->query('base_cycle') ?? $request->query('baseCycle');
        $compareCycle = $request->query('compare_cycle') ?? $request->query('compareCycle');

        if ($this->isSameCycleComparison($school, $baseCycle, $compareCycle)) {
            return ApiResponse::unprocessable('لا يمكن إجراء مقارنة تاريخية بين نفس الدورة التقييمية؛ يرجى اختيار دورتين مختلفتين');
        }

        $data = $this->buildHistoricalComparisonData($school, $baseCycle, $compareCycle);
        $data['scopeLabel'] = $request->user()?->user_type === 'school'
            ? 'المستوى المدرسي الداخلي'
            : 'المستوى الإشرافي';
        $html = View::make('reports.historical_comparison_report', $data)->render();
        $pdfContent = $this->renderArabicMpdf($html, 'تقرير المقارنة التاريخية التراكمية - منصة ارتقاء');

        $safeName = preg_replace('/[\\\\\\/:*?"<>|]/', '_', $data['school']['schoolName'] ?? "school_{$id}");
        $filename = "historical_comparison_{$safeName}_" . date('Ymd_His') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
            'Pragma'              => 'public',
        ]);
    }

    /**
     * التحقق مما إذا كان الطلب يستهدف مقارنة الدورة التقييمية بنفسها
     */
    private function isSameCycleComparison(School $school, ?string $baseCycleParam, ?string $compareCycleParam): bool
    {
        if (empty($compareCycleParam)) {
            return false;
        }

        if (!empty($baseCycleParam) && trim((string) $baseCycleParam) === trim((string) $compareCycleParam)) {
            return true;
        }

        $schoolEvals = Evaluation::where('school_id', $school->school_id)
            ->with('cycle')
            ->orderByDesc('evaluation_id')
            ->get();

        if ($schoolEvals->isEmpty()) {
            return false;
        }

        $baseEval = !empty($baseCycleParam)
            ? $this->findMatchingEvaluation($schoolEvals, $baseCycleParam)
            : $schoolEvals->first();
        if (!$baseEval) {
            $baseEval = $schoolEvals->first();
        }

        $compEval = $this->findMatchingEvaluation($schoolEvals, $compareCycleParam);

        if ($baseEval && $compEval && $baseEval->cycle_id && $compEval->cycle_id && $baseEval->cycle_id === $compEval->cycle_id) {
            return true;
        }

        return false;
    }
}

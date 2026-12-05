<?php

namespace App\Services\Evaluation;

use App\Models\AiAnalysis;
use App\Models\AiEvidenceInspection;
use App\Models\AiRecommendation;
use App\Models\Evaluation;
use App\Models\EvaluationResult;
use App\Models\EvidenceLink;
use App\Models\IndicatorEvidenceRequirement;
use App\Models\IndicatorScoreDescriptor;
use App\Services\AI\AiGatewayService;
use App\Services\AI\PiiSanitizer;

class GapAnalysisService
{
    public function __construct(
        private readonly ?AiGatewayService $gateway = null,
        private readonly ?PiiSanitizer $sanitizer = null
    ) {
    }

    /**
     * تشغيل المرحلة الثانية: التحليل النوعي واقتراح مبادرات التحسين
     * مع دمج نتائج المرحلة الأولى (فحوصات الشواهد المحفوظة) وواصفات المستوى 3.
     *
     * @return array<string, mixed>
     */
    public function runForEvaluation(Evaluation $evaluation, int $requestedByUserId): array
    {
        $evaluation->loadMissing(['school']);
        $schoolName = $evaluation->school?->school_name ?? 'المدرسة';

        $results = EvaluationResult::with(['indicator.subStandard.standard'])
            ->where('evaluation_id', $evaluation->evaluation_id)
            ->whereNotNull('score')
            ->where('completion_status', '!=', 'Pending')
            ->get();

        $totalScored = $results->count();
        $overallAvg = $totalScored > 0 ? round($results->avg('score'), 2) : 0.0;
        $strengthResults = $results->filter(fn ($r) => (int) $r->score >= 2)->sortByDesc('score')->values();
        $gapResults = $results->filter(fn ($r) => (int) $r->score < 2)->sortBy('score')->values();

        $evidenceLinks = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)->get();
        $evidencesCount = $evidenceLinks->count();
        $requirementsTarget = IndicatorEvidenceRequirement::count() ?: 278;

        // جلب آخر نتائج المرحلة الأولى (فحص الشواهد بالذكاء الاصطناعي) للشواهد المرتبطة بهذه المدرسة
        $versionIds = $evidenceLinks->pluck('document_version_id')->filter()->unique()->values()->all();
        $latestInspections = !empty($versionIds)
            ? AiEvidenceInspection::with('indicator')
                ->where('school_id', $evaluation->school_id)
                ->whereIn('document_version_id', $versionIds)
                ->orderByDesc('inspection_id')
                ->get()
                ->unique('document_version_id')
                ->values()
            : collect();

        $stage1Discrepancies = $this->detectStage1Discrepancies($results, $evidenceLinks, $latestInspections);

        $aiProvider = 'deterministic-fallback';
        if ($totalScored === 0) {
            $summary = "تحليل بيانات التقييم الذاتي لـ ({$schoolName}): لا توجد مؤشرات مرصودة حتى الآن. يرجى البدء برصد التقديرات وإيداع الشواهد لاستخلاص نقاط القوة وفرص التحسين الفعلية.";
        } else {
            $strengthsCount = $strengthResults->count();
            $gapsCount = $gapResults->count();
            $summary = "تحليل بيانات التقييم الذاتي لـ ({$schoolName}): تم فحص {$totalScored} مؤشراً مرصوداً بمتوسط أداء عام {$overallAvg} من 3.00 نقاط. أظهرت النتائج توفر {$strengthsCount} نقطة قوة (المستوى 2 و 3)، مقابل {$gapsCount} فرصة تحسين وفجوة ميدانية (المستوى 0 و 1) تستلزم المعالجة في خطة التحسين المدرسي.";

            if ($stage1Discrepancies->isNotEmpty()) {
                $summary .= ' كما رصد الفحص المسبق للشواهد (المرحلة 1) عدد (' . $stage1Discrepancies->count() . ') حالة تباين بين التقدير المرصود وجودة الشاهد المرفق.';
            }

            // محاولة الإثراء بالذكاء الاصطناعي التوليدي (خالي من PII) عند توفر مفتاح نشط
            $liveEnhancement = $this->tryLiveQualitativeEnhancement(
                $evaluation,
                $overallAvg,
                $strengthResults->count(),
                $gapResults,
                $latestInspections
            );
            if ($liveEnhancement !== null) {
                $aiProvider = $liveEnhancement['provider'];
                if (!empty($liveEnhancement['qualitative_note'])) {
                    $summary .= ' — خلاصة استشارية: ' . $liveEnhancement['qualitative_note'];
                }
            }
        }

        $analysis = AiAnalysis::create([
            'evaluation_id'        => $evaluation->evaluation_id,
            'requested_by_user_id' => $requestedByUserId,
            'analysis_date'        => now(),
            'input_scope'          => 'results_and_notes',
            'ai_provider'          => $aiProvider,
            'summary'              => $summary,
            'status'               => 'Completed',
        ]);

        $recommendations = [];

        $strengthsByStd = $strengthResults->groupBy(fn ($r) => $r->indicator?->subStandard?->standard?->standard_id ?? 0);
        $topStandards = $strengthsByStd->sortByDesc(fn ($group) => $group->count())->take(3);

        foreach ($topStandards as $group) {
            $first = $group->first();
            $std = $first->indicator?->subStandard?->standard;
            $stdName = $std?->name ?? 'المعيار الوطني';
            $stdAvg = round($group->avg('score'), 2);
            $count = $group->count();

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'strength',
                'title'       => "تفوق الأداء في مجال: {$stdName}",
                'description' => "حقق المجال {$count} مؤشراً بمستويات متقدمة (2 و 3) وبمتوسط جودة بلغ {$stdAvg} من 3.00 نقاط وفق المرصود الفعلي في {$schoolName}.",
                'priority'    => $stdAvg >= 2.5 ? 'High' : 'Medium',
                'status'      => 'Accepted',
            ];
        }

        // تضمين توصيات التعارض المستخلصة من فحوصات المرحلة الأولى أولاً
        foreach ($stage1Discrepancies as $conflict) {
            $missingText = !empty($conflict['missing']) ? implode('، ', array_slice($conflict['missing'], 0, 2)) : 'استكمال عناصر القالب الرسمي';
            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'improvement',
                'title'       => "فجوة شاهد ({$conflict['indicatorCode']}): تباين الدرجة ({$conflict['score']}/3) مع فحص الشاهد ({$conflict['complianceScore']}%)",
                'description' => "صُنّف الشاهد المربوط بالمؤشر ({$conflict['indicatorName']}) في المرحلة الأولى بحالة ({$conflict['complianceStatus']})؛ العناصر الناقصة: {$missingText}.",
                'priority'    => 'High',
                'status'      => 'PendingReview',
            ];

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'draft',
                'title'       => "مبادرة استيفاء شواهد المؤشر ({$conflict['indicatorCode']}): استكمال {$conflict['indicatorName']}",
                'description' => "استيفاء عناصر القالب الرسمي الناقصة ({$missingText}) وإعادة رفع الشاهد المحدّث لتحقيق واصف المستوى 3.",
                'priority'    => 'High',
                'status'      => 'PendingReview',
            ];
        }

        // جلب واصفات المستوى 3 للمؤشرات المتدنية المختارة
        $gapIndicatorIds = $gapResults->take(5)->pluck('indicator_id')->all();
        $level3Descriptors = !empty($gapIndicatorIds)
            ? IndicatorScoreDescriptor::whereIn('indicator_id', $gapIndicatorIds)
                ->whereHas('scoreLevel', fn ($q) => $q->where('score_value', 3))
                ->pluck('description', 'indicator_id')
            : collect();

        foreach ($gapResults->take(5) as $gapRes) {
            $ind = $gapRes->indicator;
            $indCode = $ind?->code ?? ('IND-' . $gapRes->indicator_id);
            $indName = $ind?->name ?? 'مؤشر أداء مدرسي';
            $scoreVal = (int) $gapRes->score;
            $levelLabel = $scoreVal === 0 ? 'المستوى 0: غير متوفر' : 'المستوى 1: متحقق بدرجة ضعيفة';
            $targetDesc = $level3Descriptors->get($gapRes->indicator_id);
            $targetText = $targetDesc ? " للوصول إلى المعيار المستهدف (المستوى 3: {$targetDesc})" : ' إلى مستوى متحقق بالكامل';

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'improvement',
                'title'       => "فرصة تحسين ({$indCode}): {$indName}",
                'description' => "تم رصد المؤشر بتقدير ({$levelLabel}) في ملف المدرسة الفعلي، مما يتطلب استيفاء الممارسات والشواهد الداعمة{$targetText}.",
                'priority'    => $scoreVal === 0 ? 'High' : 'Medium',
                'status'      => 'PendingReview',
            ];

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'draft',
                'title'       => "مبادرة تطويرية للمؤشر ({$indCode}): تعزيز وتحسين {$indName}",
                'description' => "برنامج عمل تنفيذي لمعالجة الفجوة المرصودة في ({$indName}) والانتقال من ({$levelLabel}){$targetText} مع توثيق الشواهد الداعمة.",
                'priority'    => $scoreVal === 0 ? 'High' : 'Medium',
                'status'      => 'PendingReview',
            ];
        }

        foreach ($recommendations as $rec) {
            AiRecommendation::create($rec);
        }

        $initiativesCount = collect($recommendations)->whereIn('type', ['recommendation', 'draft'])->count();

        return [
            'analysisId'                => $analysis->analysis_id,
            'aiProvider'                => $aiProvider,
            'summary'                   => $analysis->summary,
            'averageScore'              => $overallAvg,
            'evaluatedEvidences'        => $evidencesCount,
            'totalEvidences'            => $requirementsTarget,
            'stage1InspectionsCount'    => $latestInspections->count(),
            'stage1DiscrepanciesCount'  => $stage1Discrepancies->count(),
            'suggestedInitiativesCount' => $initiativesCount,
            'createdAt'                 => $analysis->created_at?->toIso8601String(),
        ];
    }

    private function detectStage1Discrepancies($results, $evidenceLinks, $latestInspections)
    {
        if ($latestInspections->isEmpty()) {
            return collect();
        }

        $inspByVer = $latestInspections->keyBy('document_version_id');
        $resByInd = $results->keyBy('indicator_id');
        $conflicts = collect();

        foreach ($evidenceLinks as $link) {
            $insp = $inspByVer->get($link->document_version_id);
            $res = $resByInd->get($link->indicator_id);
            if (!$insp || !$res) {
                continue;
            }
            $score = (int) $res->score;
            $isWeakEvidence = in_array($insp->compliance_status, [
                AiEvidenceInspection::STATUS_NON_COMPLIANT,
                AiEvidenceInspection::STATUS_PARTIAL,
            ], true) && (int) $insp->compliance_score < 60;

            if ($score >= 2 && $isWeakEvidence) {
                $conflicts->push([
                    'indicatorId'      => $res->indicator_id,
                    'indicatorCode'    => $res->indicator?->code ?? $insp->indicator?->code ?? '',
                    'indicatorName'    => $res->indicator?->name ?? $insp->indicator?->name ?? 'مؤشر تقييمي',
                    'score'            => $score,
                    'complianceStatus' => $insp->compliance_status,
                    'complianceScore'  => (int) $insp->compliance_score,
                    'missing'          => $insp->missing_elements ?? [],
                ]);
            }
        }

        return $conflicts->unique('indicatorId')->values();
    }

    /**
     * @return array{provider: string, qualitative_note: string}|null
     */
    private function tryLiveQualitativeEnhancement(
        Evaluation $evaluation,
        float $overallAvg,
        int $strengthsCount,
        $gapResults,
        $latestInspections
    ): ?array {
        $gateway = $this->gateway ?? app(AiGatewayService::class);
        $status = $gateway->getStatusSummary();
        if (empty($status['hasLiveKey']) || $latestInspections->isEmpty()) {
            return null;
        }

        $sanitizer = $this->sanitizer ?? app(PiiSanitizer::class);
        $school = $evaluation->school;
        $inspSummaries = $latestInspections
            ->map(fn ($i) => ($i->indicator?->code ?? 'IND') . ": {$i->compliance_status} ({$i->compliance_score}%) - " . $sanitizer->sanitize((string) $i->extracted_summary, $school))
            ->implode("\n");

        $gapsSummary = $gapResults->take(5)
            ->map(fn ($g) => ($g->indicator?->code ?? '') . ' (' . $g->score . '/3): ' . ($g->indicator?->name ?? ''))
            ->implode("\n");

        $prompt = <<<PROMPT
أنت مستشار جودة تعليمية. قدّم خلاصة نوعية موجزة (جملتين فقط) بالعربية بالاستناد لملخصات فحص الشواهد ونتائج الفجوات الخالية من الهوية.
أعد JSON فقط: {"qualitative_note": "..."}
المتوسط العام: {$overallAvg}/3 | نقاط القوة: {$strengthsCount}
فحوصات الشواهد (المرحلة 1):
{$inspSummaries}
أهم الفجوات:
{$gapsSummary}
PROMPT;

        $res = $gateway->generateStructuredJson($prompt);
        if ($res === null || empty($res['data']['qualitative_note'])) {
            return null;
        }

        return [
            'provider'         => $res['provider'],
            'qualitative_note' => trim((string) $res['data']['qualitative_note']),
        ];
    }
}

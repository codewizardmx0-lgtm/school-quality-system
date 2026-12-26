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
use Illuminate\Support\Facades\Cache;

class GapAnalysisService
{
    public function __construct(
        private readonly ?AiGatewayService $gateway = null,
        private readonly ?PiiSanitizer $sanitizer = null
    ) {
    }

    /**
     * تشغيل المرحلة الثانية: التحليل النوعي التربوي واقتراح مبادرات التحسين
     * مع دمج مبررات المقيّم، واصفات المستوى 3، فحوصات المرحلة الأولى، وبصمة التخزين المؤقت.
     *
     * @return array<string, mixed>
     */
    public function runForEvaluation(Evaluation $evaluation, int $requestedByUserId, bool $force = false): array
    {
        $startedAt = microtime(true);
        $evaluation->loadMissing(['school']);
        $schoolName = $evaluation->school?->school_name ?? 'المدرسة';

        $results = EvaluationResult::with(['indicator.subStandard.standard', 'notes'])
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
        $standardVersionId = $evaluation->cycle?->version_id;
        $requirementsTarget = IndicatorEvidenceRequirement::query()
            ->when($standardVersionId, fn ($q) => $q->where('standard_version_id', $standardVersionId))
            ->count() ?: 278;

        // جلب آخر نتائج المرحلة الأولى (فحص الشواهد بالذكاء الاصطناعي) للشواهد المرتبطة بهذه المدرسة
        $versionIds = $evidenceLinks->pluck('document_version_id')->filter()->unique()->values()->all();
        $latestInspections = !empty($versionIds)
            ? AiEvidenceInspection::with(['indicator', 'documentVersion.document'])
                ->where('school_id', $evaluation->school_id)
                ->whereIn('document_version_id', $versionIds)
                ->orderByDesc('inspection_id')
                ->get()
                ->unique('document_version_id')
                ->values()
            : collect();

        $gateway = $this->gateway ?? app(AiGatewayService::class);
        $gatewayStatus = $gateway->getStatusSummary();
        $stateHash = $this->computeAnalysisStateHash($evaluation->evaluation_id, $results, $latestInspections, $gatewayStatus);
        $cacheKey = "ai_gap_analysis_state:{$evaluation->evaluation_id}";

        if (!$force) {
            $cachedEntry = Cache::get($cacheKey);
            if (
                is_array($cachedEntry)
                && ($cachedEntry['stateHash'] ?? null) === $stateHash
                && empty($cachedEntry['payload']['fallbackReason'])
                && !empty($cachedEntry['payload']['analysisId'])
                && AiAnalysis::where('analysis_id', (int) $cachedEntry['payload']['analysisId'])->exists()
            ) {
                $cachedPayload = $cachedEntry['payload'];
                $cachedPayload['cached'] = true;
                $cachedPayload['latencyMs'] = 0;

                return $cachedPayload;
            }
        }

        $stage1Discrepancies = $this->detectStage1Discrepancies($results, $evidenceLinks, $latestInspections);

        // جلب واصفات المستوى 3 للمؤشرات المتدنية المختارة
        $topGapResults = $gapResults->take(5)->values();
        $gapIndicatorIds = $topGapResults->pluck('indicator_id')->all();
        $level3Descriptors = !empty($gapIndicatorIds)
            ? IndicatorScoreDescriptor::whereIn('indicator_id', $gapIndicatorIds)
                ->whereHas('scoreLevel', fn ($q) => $q->where('score_value', 3))
                ->pluck('description', 'indicator_id')
            : collect();

        $aiProvider = 'deterministic-fallback';
        $fallbackReason = null;
        $liveCallDiagnostics = null;
        $liveInitiativesByCode = [];

        if ($totalScored === 0) {
            $summary = "تحليل بيانات التقييم الذاتي لـ ({$schoolName}): لا توجد مؤشرات مرصودة حتى الآن. يرجى البدء برصد التقديرات وإيداع الشواهد لاستخلاص نقاط القوة وفرص التحسين الفعلية.";
        } else {
            $strengthsCount = $strengthResults->count();
            $gapsCount = $gapResults->count();
            $summary = "تحليل بيانات التقييم الذاتي لـ ({$schoolName}): تم فحص {$totalScored} مؤشراً مرصوداً بمتوسط أداء عام {$overallAvg} من 3.00 نقاط. أظهرت النتائج توفر {$strengthsCount} نقطة قوة (المستوى 2 و 3)، مقابل {$gapsCount} فرصة تحسين وفجوة ميدانية (المستوى 0 و 1) تستلزم المعالجة في خطة التحسين المدرسي.";

            if ($stage1Discrepancies->isNotEmpty()) {
                $summary .= ' كما رصد الفحص المسبق للشواهد (المرحلة 1) عدد (' . $stage1Discrepancies->count() . ') حالة تباين بين التقدير المرصود وجودة الشاهد المرفق.';
            }

            // محاولة الاستشارة التربوية الحية عبر Gemini (سواء وُجدت فحوصات مرحلة 1 أم لا)
            $liveResult = $this->tryLiveGapAnalysis(
                $evaluation,
                $overallAvg,
                $strengthsCount,
                $topGapResults,
                $level3Descriptors,
                $latestInspections,
                $stage1Discrepancies,
                $gateway
            );
            $liveCallDiagnostics = $gateway->getLastCallDiagnostics();

            if ($liveResult !== null) {
                $aiProvider = $liveResult['provider'];
                if (!empty($liveResult['qualitative_summary'])) {
                    $summary .= ' — خلاصة استشارية: ' . $liveResult['qualitative_summary'];
                }
                $liveInitiativesByCode = $liveResult['initiativesByCode'] ?? [];
            } else {
                $fallbackReason = $liveCallDiagnostics['fallback_reason'] ?? null;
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
            $level3Codes = $group
                ->filter(fn ($r) => (int) $r->score === 3)
                ->map(fn ($r) => $r->indicator?->code)
                ->filter()
                ->unique()
                ->take(4)
                ->values()
                ->all();
            $codesSuffix = !empty($level3Codes)
                ? ' | أبرز المؤشرات المتميزة: ' . implode('، ', $level3Codes)
                : '';

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'strength',
                'title'       => "تفوق الأداء في مجال: {$stdName}",
                'description' => "حقق المجال {$count} مؤشراً بمستويات متقدمة (2 و 3) وبمتوسط جودة بلغ {$stdAvg} من 3.00 نقاط وفق المرصود الفعلي في {$schoolName}.{$codesSuffix}",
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
                'description' => "استيفاء عناصر القالب الرسمي الناقصة ({$missingText}) وإعادة رفع الشاهد المحدّث لتحقيق واصف المستوى 3 | مؤشر قياس الأثر: رفع توافق الشاهد إلى ≥ 75% واكتمال عناصر التحقق.",
                'priority'    => 'High',
                'status'      => 'PendingReview',
            ];
        }

        foreach ($topGapResults as $gapRes) {
            $ind = $gapRes->indicator;
            $indCode = $ind?->code ?? ('IND-' . $gapRes->indicator_id);
            $indName = $ind?->name ?? 'مؤشر أداء مدرسي';
            $scoreVal = (int) $gapRes->score;
            $levelLabel = $scoreVal === 0 ? 'المستوى 0: غير متوفر' : 'المستوى 1: متحقق بدرجة ضعيفة';
            $targetDesc = $level3Descriptors->get($gapRes->indicator_id);
            $targetText = $targetDesc ? " للوصول إلى المعيار المستهدف (المستوى 3: {$targetDesc})" : ' إلى مستوى متحقق بالكامل';

            $liveItem = $liveInitiativesByCode[$indCode] ?? null;
            $priority = ($liveItem && in_array($liveItem['priority'] ?? '', ['High', 'Medium'], true))
                ? $liveItem['priority']
                : ($scoreVal === 0 ? 'High' : 'Medium');

            $impactSuffix = !empty($liveItem['impact_metric'])
                ? ' | مؤشر قياس الأثر: ' . $liveItem['impact_metric']
                : ' | مؤشر قياس الأثر: الارتقاء بتقدير المؤشر إلى المستوى (3) وتوثيق شاهده الرسمي.';

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'improvement',
                'title'       => !empty($liveItem['improvement_title'])
                    ? $liveItem['improvement_title']
                    : "فرصة تحسين ({$indCode}): {$indName}",
                'description' => !empty($liveItem['improvement_description'])
                    ? $liveItem['improvement_description']
                    : "تم رصد المؤشر بتقدير ({$levelLabel}) في ملف المدرسة الفعلي، مما يتطلب استيفاء الممارسات والشواهد الداعمة{$targetText}.",
                'priority'    => $priority,
                'status'      => 'PendingReview',
            ];

            $draftDescBase = !empty($liveItem['draft_description'])
                ? $liveItem['draft_description']
                : "برنامج عمل تنفيذي لمعالجة الفجوة المرصودة في ({$indName}) والانتقال من ({$levelLabel}){$targetText} مع توثيق الشواهد الداعمة.";

            $recommendations[] = [
                'analysis_id' => $analysis->analysis_id,
                'type'        => 'draft',
                'title'       => !empty($liveItem['draft_title'])
                    ? $liveItem['draft_title']
                    : "مبادرة تطويرية للمؤشر ({$indCode}): تعزيز وتحسين {$indName}",
                'description' => $draftDescBase . $impactSuffix,
                'priority'    => $priority,
                'status'      => 'PendingReview',
            ];
        }

        foreach ($recommendations as $rec) {
            AiRecommendation::create($rec);
        }

        $initiativesCount = collect($recommendations)->whereIn('type', ['recommendation', 'draft'])->count();
        $totalLatencyMs = $liveCallDiagnostics['latency_ms'] ?? (int) round((microtime(true) - $startedAt) * 1000);
        $stage1Summary = $this->formatStage1Summary($latestInspections, $stage1Discrepancies);

        $payload = [
            'analysisId'                => $analysis->analysis_id,
            'aiProvider'                => $aiProvider,
            'summary'                   => $analysis->summary,
            'averageScore'              => $overallAvg,
            'evaluatedEvidences'        => $evidencesCount,
            'totalEvidences'            => $requirementsTarget,
            'stage1InspectionsCount'    => $latestInspections->count(),
            'stage1DiscrepanciesCount'  => $stage1Discrepancies->count(),
            'stage1Summary'             => $stage1Summary,
            'suggestedInitiativesCount' => $initiativesCount,
            'latencyMs'                 => $totalLatencyMs,
            'fallbackReason'            => $fallbackReason,
            'cached'                    => false,
            'createdAt'                 => $analysis->created_at?->toIso8601String(),
        ];

        if ($totalScored > 0 && !in_array($fallbackReason, ['quota_429', 'network_or_timeout', 'invalid_json'], true)) {
            Cache::put($cacheKey, [
                'stateHash' => $stateHash,
                'payload'   => $payload,
            ], now()->addHours(12));
        }

        return $payload;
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
     * استشارة تربوية حية عبر Gemini لتوليد خلاصة نوعية وتوصيات قابلة للقياس.
     *
     * @return array{provider: string, qualitative_summary: string, initiativesByCode: array<string, array<string, string>>}|null
     */
    private function tryLiveGapAnalysis(
        Evaluation $evaluation,
        float $overallAvg,
        int $strengthsCount,
        $topGapResults,
        $level3Descriptors,
        $latestInspections,
        $stage1Discrepancies,
        AiGatewayService $gateway
    ): ?array {
        $status = $gateway->getStatusSummary();
        if (empty($status['hasLiveKey'])) {
            return null;
        }

        if ($topGapResults->isEmpty() && $latestInspections->isEmpty() && $stage1Discrepancies->isEmpty()) {
            return null;
        }

        $sanitizer = $this->sanitizer ?? app(PiiSanitizer::class);
        $school = $evaluation->school;

        $gapsLines = $topGapResults->map(function ($g) use ($level3Descriptors, $sanitizer, $school) {
            $code = $g->indicator?->code ?? ('IND-' . $g->indicator_id);
            $name = $g->indicator?->name ?? 'مؤشر أداء مدرسي';
            $notesList = [];
            if (!empty($g->textual_result)) {
                $notesList[] = (string) $g->textual_result;
            }
            if ($g->relationLoaded('notes') && $g->notes->isNotEmpty()) {
                foreach ($g->notes->take(2) as $note) {
                    if (!empty($note->text)) {
                        $notesList[] = (string) $note->text;
                    }
                }
            }
            $rawJustification = trim(implode(' | ', $notesList));
            $cleanJustification = $rawJustification !== ''
                ? $sanitizer->sanitize($rawJustification, $school)
                : 'لا يوجد تبرير نصي مسجل';
            $targetDesc = trim((string) ($level3Descriptors->get($g->indicator_id) ?? ''));
            $targetLine = $targetDesc !== '' ? $targetDesc : 'تحقق الممارسات والشواهد المرتبطة بالمؤشر بالكامل';

            return "- [{$code}] {$name} (الدرجة: {$g->score}/3)\n  مبرر المقيّم: {$cleanJustification}\n  واصف المستوى المستهدف (3): {$targetLine}";
        })->implode("\n");

        $inspSummaries = $latestInspections->isNotEmpty()
            ? $latestInspections
                ->map(fn ($i) => '- [' . ($i->indicator?->code ?? 'IND') . "] {$i->compliance_status} ({$i->compliance_score}%): " . $sanitizer->sanitize((string) $i->extracted_summary, $school))
                ->implode("\n")
            : 'لا توجد فحوصات شواهد مرحلة أولى مسبقة.';

        $prompt = <<<PROMPT
أنت مستشار جودة تعليمية وتربوية في نظام التقييم الذاتي المدرسي. قدّم تحليلاً تربوياً عميقاً وتوصيات عملية قابلة للقياس بالعربية الفصحى بالاستناد إلى المؤشرات الضعيفة ومبررات المقيّم وواصفات المستوى المستهدف (3) ونتائج فحص الشواهد.
التزم بإرجاع كائن JSON صالح فقط دون أي نص خارجه وفق المخطط التالي:
{
  "qualitative_summary": "خلاصة استشارية موجزة من جملتين إلى ثلاث جمل تربط الفجوات بمستوى الأداء والشواهد",
  "initiatives": [
    {
      "indicator_code": "رمز المؤشر الدقيق مثل 1-1-1",
      "improvement_title": "عنوان فرصة التحسين",
      "improvement_description": "وصف دقيق للفجوة استناداً لتبرير المقيّم والمستوى المستهدف (3)",
      "draft_title": "عنوان المبادرة التطويرية العملية",
      "draft_description": "وصف إجرائي تنفيذي قابل للتطبيق داخل المدرسة",
      "impact_metric": "معيار قياس أثر كمي أو نوعي واضح مرتبط بالوصول للمستوى 3",
      "priority": "High أو Medium"
    }
  ]
}
المتوسط العام: {$overallAvg}/3 | عدد نقاط القوة: {$strengthsCount}
المؤشرات ذات الدرجات الضعيفة (0 و 1):
{$gapsLines}
فحوصات الشواهد (المرحلة 1):
{$inspSummaries}
PROMPT;

        $res = $gateway->generateStructuredJson($prompt);
        if ($res === null || !is_array($res['data'] ?? null)) {
            return null;
        }

        $data = $res['data'];
        $qualSummary = trim((string) ($data['qualitative_summary'] ?? $data['qualitative_note'] ?? ''));

        $initiativesByCode = [];
        foreach (($data['initiatives'] ?? []) as $item) {
            if (!is_array($item) || empty($item['indicator_code'])) {
                continue;
            }
            $code = trim((string) $item['indicator_code']);
            $initiativesByCode[$code] = [
                'improvement_title'       => trim((string) ($item['improvement_title'] ?? '')),
                'improvement_description' => trim((string) ($item['improvement_description'] ?? '')),
                'draft_title'             => trim((string) ($item['draft_title'] ?? '')),
                'draft_description'       => trim((string) ($item['draft_description'] ?? '')),
                'impact_metric'           => trim((string) ($item['impact_metric'] ?? '')),
                'priority'                => trim((string) ($item['priority'] ?? '')),
            ];
        }

        return [
            'provider'            => $res['provider'],
            'qualitative_summary' => $qualSummary,
            'initiativesByCode'   => $initiativesByCode,
        ];
    }

    /**
     * @param  array<string, mixed> $gatewayStatus
     */
    private function computeAnalysisStateHash(
        int $evaluationId,
        $results,
        $latestInspections,
        array $gatewayStatus
    ): string {
        $resultDigest = $results
            ->sortBy('indicator_id')
            ->map(fn ($r) => [
                'id'   => (int) $r->indicator_id,
                's'    => (int) $r->score,
                'st'   => (string) $r->completion_status,
                'txt'  => sha1((string) $r->textual_result),
                'n'    => $r->relationLoaded('notes') ? $r->notes->pluck('text')->implode('|') : '',
            ])
            ->values()
            ->all();

        $inspectionDigest = $latestInspections
            ->sortBy('inspection_id')
            ->map(fn ($i) => [
                'id' => (int) $i->inspection_id,
                'cs' => (string) $i->compliance_status,
                'sc' => (int) $i->compliance_score,
            ])
            ->values()
            ->all();

        return hash('sha256', (string) json_encode([
            'evaluationId'     => $evaluationId,
            'results'          => $resultDigest,
            'inspections'      => $inspectionDigest,
            'configuredDriver' => $gatewayStatus['configuredDriver'] ?? 'gemini',
            'activeModel'      => $gatewayStatus['activeModel'] ?? 'deterministic-fallback',
            'hasLiveKey'       => (bool) ($gatewayStatus['hasLiveKey'] ?? false),
        ]));
    }

    /**
     * بناء خلاصة المرحلة الأولى (فحص الشواهد) لعرضها في التبويب 3 عند التحميل أو التشغيل.
     *
     * @return array<string, mixed>
     */
    public function buildStage1SummaryForEvaluation(Evaluation $evaluation): array
    {
        $results = EvaluationResult::where('evaluation_id', $evaluation->evaluation_id)
            ->whereNotNull('score')
            ->where('completion_status', '!=', 'Pending')
            ->get();

        $evidenceLinks = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)->get();
        $versionIds = $evidenceLinks->pluck('document_version_id')->filter()->unique()->values()->all();

        $latestInspections = !empty($versionIds)
            ? AiEvidenceInspection::with(['indicator', 'documentVersion.document'])
                ->where('school_id', $evaluation->school_id)
                ->whereIn('document_version_id', $versionIds)
                ->orderByDesc('inspection_id')
                ->get()
                ->unique('document_version_id')
                ->values()
            : collect();

        $discrepancies = $this->detectStage1Discrepancies($results, $evidenceLinks, $latestInspections);

        return $this->formatStage1Summary($latestInspections, $discrepancies);
    }

    /**
     * تنسيق مصفوفة المرحلة الأولى وتحديد الشواهد ذات التناقض المنطقي (case_6).
     *
     * @return array<string, mixed>
     */
    private function formatStage1Summary($latestInspections, $discrepancies): array
    {
        $discrepancyIndicatorIds = $discrepancies->pluck('indicatorId')->filter()->unique()->flip();

        $items = $latestInspections->map(function ($insp) use ($discrepancyIndicatorIds) {
            $ver = $insp->documentVersion;
            $doc = $ver?->document;
            $hasDiscrepancy = $insp->indicator_id ? $discrepancyIndicatorIds->has($insp->indicator_id) : false;

            return [
                'inspectionId'      => (int) $insp->inspection_id,
                'documentVersionId' => (int) $insp->document_version_id,
                'documentTitle'     => $doc?->title ?? $ver?->file_name ?? ('شاهد #' . $insp->document_version_id),
                'indicatorId'       => $insp->indicator_id ? (int) $insp->indicator_id : null,
                'indicatorCode'     => $insp->indicator?->code ?? '',
                'templateId'        => $insp->template_id,
                'complianceStatus'  => $insp->compliance_status,
                'complianceScore'   => (int) $insp->compliance_score,
                'aiProvider'        => $insp->ai_provider ?? 'deterministic-fallback',
                'hasDiscrepancy'    => $hasDiscrepancy,
            ];
        })->values()->all();

        return [
            'inspectedCount'     => $latestInspections->count(),
            'compliantCount'     => $latestInspections->where('compliance_status', AiEvidenceInspection::STATUS_COMPLIANT)->count(),
            'partialCount'       => $latestInspections->where('compliance_status', AiEvidenceInspection::STATUS_PARTIAL)->count(),
            'nonCompliantCount'  => $latestInspections->where('compliance_status', AiEvidenceInspection::STATUS_NON_COMPLIANT)->count(),
            'discrepanciesCount' => $discrepancies->count(),
            'items'              => $items,
        ];
    }
}

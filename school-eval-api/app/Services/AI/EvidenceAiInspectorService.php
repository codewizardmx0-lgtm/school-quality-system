<?php

namespace App\Services\AI;

use App\Models\AiEvidenceInspection;
use App\Models\DocumentVersion;
use App\Models\Indicator;
use App\Models\School;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * خدمة المرحلة الأولى: فحص الشواهد بالذكاء الاصطناعي الاستشاري (EvidenceAiInspectorService).
 *
 * تقرأ الملف، تعقّم الهوية (PII)، تفحصه مقابل القالب الرسمي ومتطلبات المؤشر عبر Gemini/OpenAI
 * أو عبر خط البديل الحتمي المحلي (deterministic-fallback)، وتحفظ النتيجة معزولة تماماً (BR-AI-01).
 */
class EvidenceAiInspectorService
{
    public function __construct(
        private readonly PiiSanitizer $sanitizer,
        private readonly EvidenceTemplateResolver $templateResolver,
        private readonly AiTextExtractor $textExtractor,
        private readonly AiGatewayService $gateway
    ) {
    }

    /**
     * تنفيذ فحص استشاري لنسخة مستند مدرسي واحدة.
     *
     * @throws ValidationException إذا كان المؤشر أو القالب خارج النطاق التدريجي الحالي (Phase 1 MVP).
     */
    public function inspectVersion(
        DocumentVersion $version,
        User $actor,
        ?Indicator $indicator = null,
        ?string $requestedTemplateId = null
    ): AiEvidenceInspection {
        $version->loadMissing(['document.creator', 'school', 'evidenceLinks.indicator']);

        // إذا لم يُحدد مؤشر صريح، نحاول استنتاجه من المؤشر التجريبي المرتبط (2-1-1)، أو من القالب STD-01-1
        if (!$indicator) {
            $linkedPilot = $version->evidenceLinks
                ->first(fn ($l) => $l->indicator && $this->templateResolver->isWithinCurrentPilot($l->indicator));
            if ($linkedPilot?->indicator) {
                $indicator = $linkedPilot->indicator;
            } elseif (strtoupper((string) $requestedTemplateId) === EvidenceTemplateResolver::PILOT_TEMPLATE_ID) {
                $indicator = Indicator::where('code', EvidenceTemplateResolver::PILOT_INDICATOR_CODE)->first();
            } else {
                $indicator = $version->evidenceLinks->first()?->indicator
                    ?? Indicator::where('code', EvidenceTemplateResolver::PILOT_INDICATOR_CODE)->first();
            }
        }

        if (!$this->templateResolver->isWithinCurrentPilot($indicator, $requestedTemplateId)) {
            throw ValidationException::withMessages([
                'indicatorId' => [
                    'النظام يعمل حالياً ضمن المرحلة 1 (MVP) المحصورة على القالب STD-01-1 والمؤشر 2-1-1. سيتم توسيع بقية القوالب في المرحلة 2.',
                ],
            ]);
        }

        $context = $this->templateResolver->resolveContext($indicator, $requestedTemplateId);
        $school = $version->school ?? School::find($version->school_id);
        $knownNames = array_filter([
            $actor->full_name ?? null,
            $version->document?->creator?->full_name ?? null,
        ]);

        $extracted = $this->textExtractor->extract($version);
        $sanitizedText = $this->sanitizer->sanitize($extracted['text'], $school, $knownNames);
        $sanitizedTitle = $this->sanitizer->sanitize((string) ($version->document?->title ?? $version->file_name), $school, $knownNames);
        $sanitizedDesc = $this->sanitizer->sanitize((string) ($version->document?->description ?? ''), $school, $knownNames);
        $sanitizedJustifications = $version->evidenceLinks
            ->pluck('justification')
            ->filter()
            ->map(fn ($j) => $this->sanitizer->sanitize((string) $j, $school, $knownNames))
            ->implode(' | ');

        $aiResult = null;
        if ($extracted['readable']) {
            $prompt = $this->buildInspectionPrompt(
                $context,
                $sanitizedTitle,
                $sanitizedDesc,
                $sanitizedJustifications,
                $sanitizedText,
                $extracted['mode']
            );
            $aiResult = $this->gateway->generateStructuredJson($prompt, $extracted['inlineData']);
        }

        if ($aiResult !== null) {
            $normalized = $this->normalizeAiPayload($aiResult['data']);
            $provider = $aiResult['provider'];
            $meta = array_merge($aiResult['meta'], [
                'mode'       => $extracted['mode'],
                'templateId' => $context['templateId'],
                'pilotPhase' => 1,
            ]);
        } else {
            $normalized = $this->buildDeterministicFallback(
                $context,
                $sanitizedTitle,
                $sanitizedDesc,
                $sanitizedJustifications,
                $sanitizedText,
                $extracted
            );
            $provider = 'deterministic-fallback';
            $meta = [
                'mode'       => $extracted['mode'],
                'note'       => $extracted['note'],
                'templateId' => $context['templateId'],
                'pilotPhase' => 1,
            ];
        }

        return AiEvidenceInspection::create([
            'school_id'            => (int) $version->school_id,
            'document_version_id'  => (int) $version->id,
            'indicator_id'         => $context['indicatorId'],
            'requested_by_user_id' => (int) $actor->user_id,
            'template_id'          => $context['templateId'],
            'ai_provider'          => $provider,
            'extracted_summary'    => $normalized['extracted_summary'],
            'compliance_status'    => $normalized['compliance_status'],
            'compliance_score'     => $normalized['compliance_score'],
            'matched_elements'     => $normalized['matched_elements'],
            'missing_elements'     => $normalized['missing_elements'],
            'raw_response_meta'    => $meta,
            'inspected_at'         => now(),
        ]);
    }

    /**
     * تنسيق نموذج الفحص للإرجاع عبر الـ API.
     *
     * @return array<string, mixed>
     */
    public function formatInspectionResponse(AiEvidenceInspection $inspection): array
    {
        $inspection->loadMissing(['indicator', 'documentVersion.document']);

        $statusLabel = match ($inspection->compliance_status) {
            AiEvidenceInspection::STATUS_COMPLIANT     => 'مطابق للقالب والمتطلبات',
            AiEvidenceInspection::STATUS_PARTIAL       => 'مطابق جزئياً — يحتاج استكمال',
            AiEvidenceInspection::STATUS_NON_COMPLIANT => 'غير مطابق للمتطلبات الأساسية',
            default                                    => 'تعذرت القراءة الآلية المباشرة',
        };

        return [
            'inspectionId'          => (int) $inspection->inspection_id,
            'documentVersionId'     => (int) $inspection->document_version_id,
            'documentTitle'         => $inspection->documentVersion?->document?->title ?? $inspection->documentVersion?->file_name,
            'indicatorId'           => $inspection->indicator_id,
            'indicatorCode'         => $inspection->indicator?->code ?? EvidenceTemplateResolver::PILOT_INDICATOR_CODE,
            'indicatorName'         => $inspection->indicator?->name,
            'templateId'            => $inspection->template_id,
            'aiProvider'            => $inspection->ai_provider,
            'aiProviderLabel'       => $inspection->ai_provider === 'deterministic-fallback'
                ? 'الوضع المحلي الاحتياطي (بدون API خارجي)'
                : $inspection->ai_provider,
            'complianceStatus'      => $inspection->compliance_status,
            'complianceStatusLabel' => $statusLabel,
            'complianceScore'       => (int) $inspection->compliance_score,
            'extractedSummary'      => $inspection->extracted_summary,
            'matchedElements'       => $inspection->matched_elements ?? [],
            'missingElements'       => $inspection->missing_elements ?? [],
            'inspectedAt'           => $inspection->inspected_at?->toIso8601String(),
            'governanceNotice'      => 'فحص استشاري تمكيني (BR-AI-01) لا يغيّر درجة التقييم الرسمية أو قرار المقيّم.',
        ];
    }

    private function buildInspectionPrompt(
        array $context,
        string $title,
        string $description,
        string $justifications,
        string $extractedText,
        string $mode
    ): string {
        $reqLines = collect($context['requirements'])
            ->map(fn ($r) => '- ' . $r['title'] . ($r['required'] ? ' (إلزامي)' : ' (اختياري)'))
            ->implode("\n");

        $templateSnippet = mb_substr((string) $context['templateMarkdown'], 0, 2500);
        $contentSection = $extractedText !== ''
            ? "النص المستخرج والمنقى من الشاهد:\n{$extractedText}"
            : "الوثيقة مرفقة بصرياً/ثنائياً ({$mode}) لفحص محتواها مباشرة.";

        return <<<PROMPT
أنت مراجع جودة تعليمية استشاري. افحص الشاهد المدرسي التالي مقابل القالب الرسمي ومتطلبات المؤشر المعياري بدقة وموضوعية.
أعد كائن JSON فقط بالحقول التالية:
{
  "extracted_summary": "ملخص موضوعي عربي في جملتين عن محتوى الشاهد الفعلي",
  "compliance_status": "compliant | partial | non_compliant | unreadable",
  "compliance_score": 0..100,
  "matched_elements": ["العناصر المتوفرة فعلاً في الشاهد"],
  "missing_elements": ["النواقص والعناصر المطلوبة مقارنة بالقالب ومتطلبات المؤشر"]
}

المؤشر: ({$context['indicatorCode']}) {$context['indicatorName']}
واصف المستوى المستهدف (3): {$context['level3Descriptor']}
متطلبات الشاهد في المعايير:
{$reqLines}

القالب المرجعي ({$context['templateId']}):
{$templateSnippet}

بيانات الشاهد المنقّاة:
- عنوان الوثيقة: {$title}
- وصف الوثيقة: {$description}
- مبرر الربط من المقيّم: {$justifications}

{$contentSection}
PROMPT;
    }

    /**
     * @param  array<string, mixed> $raw
     * @return array<string, mixed>
     */
    private function normalizeAiPayload(array $raw): array
    {
        $score = max(0, min(100, (int) ($raw['compliance_score'] ?? 0)));
        $status = (string) ($raw['compliance_status'] ?? '');
        $allowed = [
            AiEvidenceInspection::STATUS_COMPLIANT,
            AiEvidenceInspection::STATUS_PARTIAL,
            AiEvidenceInspection::STATUS_NON_COMPLIANT,
            AiEvidenceInspection::STATUS_UNREADABLE,
        ];

        if (!in_array($status, $allowed, true)) {
            $status = $score >= 75
                ? AiEvidenceInspection::STATUS_COMPLIANT
                : ($score >= 40 ? AiEvidenceInspection::STATUS_PARTIAL : AiEvidenceInspection::STATUS_NON_COMPLIANT);
        }

        return [
            'extracted_summary' => mb_substr(trim((string) ($raw['extracted_summary'] ?? 'تم فحص الشاهد بنجاح.')), 0, 1200),
            'compliance_status' => $status,
            'compliance_score'  => $score,
            'matched_elements'  => array_values(array_map('strval', (array) ($raw['matched_elements'] ?? []))),
            'missing_elements'  => array_values(array_map('strval', (array) ($raw['missing_elements'] ?? []))),
        ];
    }

    /**
     * المحلل الحتمي المحلي عند غياب Gemini API أو انقطاع الاتصال (Smart Deterministic Fallback).
     *
     * @return array<string, mixed>
     */
    private function buildDeterministicFallback(
        array $context,
        string $title,
        string $description,
        string $justifications,
        string $extractedText,
        array $extracted
    ): array {
        $corpus = trim("{$title}\n{$description}\n{$justifications}\n{$extractedText}");

        if ($corpus === '' && !$extracted['readable']) {
            return [
                'extracted_summary' => 'تعذر استخلاص نص أو بيانات كافية من الملف لفحصه في الوضع المحلي الاحتياطي.',
                'compliance_status' => AiEvidenceInspection::STATUS_UNREADABLE,
                'compliance_score'  => 0,
                'matched_elements'  => [],
                'missing_elements'  => array_column($context['expectedElements'], 'label'),
            ];
        }

        $matched = [];
        $missing = [];
        $expected = $context['expectedElements'];

        foreach ($expected as $element) {
            $hitCount = 0;
            foreach ($element['keywords'] as $kw) {
                if (mb_stripos($corpus, $kw) !== false) {
                    $hitCount++;
                }
            }

            // يكفي وجود مؤشر دلالي واضح واحد على الأقل عند فحص البيانات الوصفية أو كلمتين للنص الكامل
            $threshold = $extractedText !== '' ? 2 : 1;
            if ($hitCount >= $threshold) {
                $matched[] = $element['label'];
            } else {
                $missing[] = $element['label'];
            }
        }

        $total = max(1, count($expected));
        $score = (int) round((count($matched) / $total) * 100);
        if (!$extracted['readable'] && $score > 65) {
            // إذا كان الفحص مبنياً على الوصف فقط دون ملف قابل للقراءة نضع سقفاً تحفظياً
            $score = 65;
        }

        $status = $score >= 75
            ? AiEvidenceInspection::STATUS_COMPLIANT
            : ($score >= 40 ? AiEvidenceInspection::STATUS_PARTIAL : AiEvidenceInspection::STATUS_NON_COMPLIANT);

        $modeNote = $extractedText !== ''
            ? 'استناداً إلى تحليل النص المستخلص من الملف ومقارنته بعناصر القالب STD-01-1.'
            : 'استناداً إلى البيانات الوصفية ومبررات الربط في الوضع المحلي الاحتياطي (يتعذر فحص الصور/PDF بصرياً دون تفعيل Gemini API).';

        $summary = "نتيجة الفحص المحلي الاسترشادي للشاهد «{$title}»: تم التحقق من استيفاء "
            . count($matched) . " من أصل {$total} عناصر رئيسية في قالب ({$context['templateId']}) بنسبة ({$score}%). {$modeNote}";

        return [
            'extracted_summary' => $summary,
            'compliance_status' => $status,
            'compliance_score'  => $score,
            'matched_elements'  => $matched,
            'missing_elements'  => $missing,
        ];
    }
}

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
 * تقرأ ملفات Word (.docx) والنصوص حصراً، تفصل الشرح والأمثلة والترويسة الآلية لكشف القالب الفارغ،
 * تعقّم الهوية (PII)، تفحص المحتوى الفعلي مقابل القالب ومؤشره، وتحفظ النتيجة معزولة (BR-AI-01).
 */
class EvidenceAiInspectorService
{
    public function __construct(
        private readonly PiiSanitizer $sanitizer,
        private readonly EvidenceTemplateResolver $templateResolver,
        private readonly AiTextExtractor $textExtractor,
        private readonly AiGatewayService $gateway,
        private readonly ?TemplateBoilerplateCleaner $boilerplateCleaner = null
    ) {
    }

    /**
     * تنفيذ فحص استشاري لنسخة مستند مدرسي واحدة.
     *
     * @throws ValidationException إذا كان المؤشر/القالب خارج النطاق المعتمد أو الملف غير (.docx).
     */
    public function inspectVersion(
        DocumentVersion $version,
        User $actor,
        ?Indicator $indicator = null,
        ?string $requestedTemplateId = null,
        bool $force = false
    ): AiEvidenceInspection {
        $version->loadMissing(['document.creator', 'school', 'evidenceLinks.indicator']);

        $requestedTemplate = $requestedTemplateId !== null && trim($requestedTemplateId) !== ''
            ? strtoupper(trim($requestedTemplateId))
            : null;

        if ($requestedTemplate !== null && !$this->templateResolver->isSupportedTemplateCode($requestedTemplate)) {
            throw ValidationException::withMessages([
                'templateId' => [$this->outOfScopeMessage()],
            ]);
        }

        if ($indicator !== null) {
            if (!$this->templateResolver->isWithinCurrentPilot($indicator, $requestedTemplate)) {
                throw ValidationException::withMessages([
                    'indicatorId' => [$this->outOfScopeMessage()],
                ]);
            }
        } else {
            $indicator = $this->resolveIndicatorFromContext($version, $requestedTemplate);
        }

        // التحقق المسبق من صيغة الملف قبل أي استدعاء سحابي أو حفظ في قاعدة البيانات
        $extracted = $this->textExtractor->extract($version);
        if (empty($extracted['supportedFormat'])) {
            throw ValidationException::withMessages([
                'file' => [$extracted['note'] ?: AiTextExtractor::UNSUPPORTED_FORMAT_MESSAGE],
            ]);
        }

        $context = $this->templateResolver->resolveContext($indicator, $requestedTemplate);
        $gatewayStatus = $this->gateway->getStatusSummary();
        $stateHash = $this->computeInspectionStateHash($version, $context, $gatewayStatus, $extracted['text'] ?? '');

        if (!$force) {
            $cached = $this->findCachedInspection($version, $context, $stateHash);
            if ($cached !== null) {
                return $cached;
            }
        }

        $school = $version->school ?? School::find($version->school_id);

        // توسيع قائمة الأسماء المحجوبة لتشمل جميع منسوبي المدرسة (المقيّم + مدير المدرسة + منشئ الوثيقة)
        $schoolUserNames = User::where('school_id', (int) $version->school_id)
            ->pluck('full_name')
            ->all();
        $knownNames = array_values(array_unique(array_filter(array_merge(
            $schoolUserNames,
            [
                $actor->full_name ?? null,
                $version->document?->creator?->full_name ?? null,
            ]
        ))));

        $cleaner = $this->boilerplateCleaner ?? app(TemplateBoilerplateCleaner::class);
        $cleaned = $cleaner->clean((string) $extracted['text']);

        // حارس القالب الفارغ: منع احتساب الترويسة المعبأة آلياً أو الإرشادات أو صفوف [مثال] كإنجاز
        if ($extracted['readable'] && $cleaned['isEmptyTemplate']) {
            $emptyDetails = array_map(fn ($el) => [
                'location' => $el['location'] ?? $el['label'],
                'issue'    => 'القالب المرفوع لم يُعبّأ في هذا القسم بعد',
                'action'   => $el['action'] ?? ('استيفاء ' . $el['label']),
            ], $context['expectedElements']);
            $emptyMissing = array_map(
                fn ($d) => "📍 {$d['location']} | النقص: {$d['issue']} ← المطلوب: {$d['action']}",
                $emptyDetails
            );

            return AiEvidenceInspection::create([
                'school_id'            => (int) $version->school_id,
                'document_version_id'  => (int) $version->id,
                'indicator_id'         => $context['indicatorId'],
                'requested_by_user_id' => (int) $actor->user_id,
                'template_id'          => $context['templateId'],
                'ai_provider'          => 'deterministic-fallback',
                'extracted_summary'    => 'القالب المرفوع ما يزال فارغاً أو يحتوي فقط على الترويسة التعريفية وصفوف [مثال] والإرشادات المبدئية دون تعبئة بيانات ميدانية من المدرسة.',
                'compliance_status'    => AiEvidenceInspection::STATUS_NON_COMPLIANT,
                'compliance_score'     => 5,
                'matched_elements'     => [],
                'missing_elements'     => $emptyMissing,
                'raw_response_meta'    => [
                    'mode'                => $extracted['mode'],
                    'templateId'          => $context['templateId'],
                    'emptyTemplateGuard'  => true,
                    'meaningfulCharCount' => $cleaned['meaningfulCharCount'],
                    'missing_details'     => $emptyDetails,
                    'stateHash'           => $stateHash,
                    'latency_ms'          => 0,
                    'fallback_reason'     => 'empty_template_guard',
                ],
                'inspected_at'         => now(),
            ]);
        }

        $sanitizedText = $this->sanitizer->sanitize($cleaned['analysisText'], $school, $knownNames);
        $sanitizedUserText = $this->sanitizer->sanitize($cleaned['meaningfulUserText'], $school, $knownNames);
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
                $sanitizedUserText
            );
            $aiResult = $this->gateway->generateStructuredJson($prompt);
        }

        $diagnostics = $this->gateway->getLastCallDiagnostics();

        if ($aiResult !== null) {
            $normalized = $this->normalizeAiPayload($aiResult['data']);
            $provider = $aiResult['provider'];
            $meta = array_merge($aiResult['meta'], [
                'mode'                => $extracted['mode'],
                'templateId'          => $context['templateId'],
                'scope'               => 'five-templates-docx',
                'meaningfulCharCount' => $cleaned['meaningfulCharCount'],
                'missing_details'     => $normalized['missing_details'] ?? [],
                'stateHash'           => $stateHash,
                'latency_ms'          => $diagnostics['latency_ms'] ?? ($aiResult['meta']['latency_ms'] ?? 0),
                'fallback_reason'     => null,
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
                'mode'                => $extracted['mode'],
                'note'                => $extracted['note'],
                'templateId'          => $context['templateId'],
                'scope'               => 'five-templates-docx',
                'meaningfulCharCount' => $cleaned['meaningfulCharCount'],
                'missing_details'     => $normalized['missing_details'] ?? [],
                'stateHash'           => $stateHash,
                'latency_ms'          => $diagnostics['latency_ms'] ?? 0,
                'fallback_reason'     => $diagnostics['fallback_reason'] ?? 'deterministic_fallback',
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
        $inspection->loadMissing([
            'indicator.evidenceRequirements' => fn ($q) => $q->orderBy('display_order'),
            'documentVersion.document',
        ]);

        $statusLabel = match ($inspection->compliance_status) {
            AiEvidenceInspection::STATUS_COMPLIANT     => 'مطابق للقالب والمتطلبات',
            AiEvidenceInspection::STATUS_PARTIAL       => 'مطابق جزئياً — يحتاج استكمال',
            AiEvidenceInspection::STATUS_NON_COMPLIANT => 'غير مطابق للمتطلبات الأساسية',
            default                                    => 'تعذرت القراءة الآلية المباشرة',
        };

        $resolvedTemplate = $inspection->template_id
            ?? $this->templateResolver->resolveTemplateIdForIndicator($inspection->indicator)
            ?? EvidenceTemplateResolver::PILOT_TEMPLATE_ID;

        $isEmptyTemplateGuard = !empty($inspection->raw_response_meta['emptyTemplateGuard']);
        $aiProviderLabel = match (true) {
            $isEmptyTemplateGuard => 'حارس القالب الفارغ (لم يُرسل لـ Gemini — أضف بيانات فعلية)',
            $inspection->ai_provider === 'deterministic-fallback' => 'الوضع المحلي الاحتياطي (بدون API خارجي)',
            default => $inspection->ai_provider,
        };

        $requirements = $inspection->indicator
            ? $inspection->indicator->evidenceRequirements->map(fn ($r) => [
                'requirementId' => (int) $r->requirement_id,
                'title'         => $r->title,
                'required'      => (bool) $r->required,
            ])->values()->all()
            : [];

        $diagnosticsMeta = $inspection->raw_response_meta ?? [];

        return [
            'inspectionId'          => (int) $inspection->inspection_id,
            'documentVersionId'     => (int) $inspection->document_version_id,
            'documentTitle'         => $inspection->documentVersion?->document?->title ?? $inspection->documentVersion?->file_name,
            'indicatorId'           => $inspection->indicator_id,
            'indicatorCode'         => $inspection->indicator?->code ?? EvidenceTemplateResolver::PILOT_INDICATOR_CODE,
            'indicatorName'         => $inspection->indicator?->name,
            'templateId'            => $resolvedTemplate,
            'requirements'          => $requirements,
            'isEmptyTemplateGuard'  => $isEmptyTemplateGuard,
            'aiProvider'            => $inspection->ai_provider,
            'aiProviderLabel'       => $aiProviderLabel,
            'complianceStatus'      => $inspection->compliance_status,
            'complianceStatusLabel' => $statusLabel,
            'complianceScore'       => (int) $inspection->compliance_score,
            'extractedSummary'      => $inspection->extracted_summary,
            'matchedElements'       => $inspection->matched_elements ?? [],
            'missingElements'       => $inspection->missing_elements ?? [],
            'missingDetails'        => $diagnosticsMeta['missing_details'] ?? [],
            'inspectedAt'           => $inspection->inspected_at?->toIso8601String(),
            'latencyMs'             => isset($diagnosticsMeta['latency_ms']) ? (int) $diagnosticsMeta['latency_ms'] : null,
            'fallbackReason'        => $diagnosticsMeta['fallback_reason'] ?? null,
            'cached'                => !empty($diagnosticsMeta['cacheHit']),
            'governanceNotice'      => 'فحص استشاري تمكيني (BR-AI-01) لا يغيّر درجة التقييم الرسمية أو قرار المقيّم.',
        ];
    }

    /**
     * @param  array<string, mixed> $context
     * @param  array<string, mixed> $gatewayStatus
     */
    private function computeInspectionStateHash(
        DocumentVersion $version,
        array $context,
        array $gatewayStatus,
        string $rawText
    ): string {
        return hash('sha256', (string) json_encode([
            'documentVersionId' => (int) $version->id,
            'fileSignature'     => (string) ($version->file_hash ?? ($version->storage_uri . '|' . $version->file_size)),
            'textHash'          => sha1($rawText),
            'indicatorId'       => $context['indicatorId'],
            'templateId'        => $context['templateId'],
            'configuredDriver'  => $gatewayStatus['configuredDriver'] ?? 'gemini',
            'activeModel'       => $gatewayStatus['activeModel'] ?? 'deterministic-fallback',
            'hasLiveKey'        => (bool) ($gatewayStatus['hasLiveKey'] ?? false),
        ]));
    }

    /**
     * استرجاع نتيجة فحص مخزنة مسبقاً تطابق بصمة الحالة الحالية (عدا أخطاء الشبكة/الحصة المؤقتة).
     *
     * @param  array<string, mixed> $context
     */
    private function findCachedInspection(
        DocumentVersion $version,
        array $context,
        string $stateHash
    ): ?AiEvidenceInspection {
        $latest = AiEvidenceInspection::query()
            ->where('school_id', (int) $version->school_id)
            ->where('document_version_id', (int) $version->id)
            ->where('template_id', $context['templateId'])
            ->when($context['indicatorId'] !== null, fn ($q) => $q->where('indicator_id', $context['indicatorId']))
            ->orderByDesc('inspection_id')
            ->first();

        if (!$latest) {
            return null;
        }

        $meta = $latest->raw_response_meta ?? [];
        if (($meta['stateHash'] ?? null) !== $stateHash) {
            return null;
        }

        $reason = $meta['fallback_reason'] ?? null;
        if (in_array($reason, ['quota_429', 'network_or_timeout', 'invalid_json'], true)) {
            return null;
        }

        $meta['cacheHit'] = true;
        $latest->raw_response_meta = $meta;

        return $latest;
    }

    private function resolveIndicatorFromContext(DocumentVersion $version, ?string $requestedTemplate): ?Indicator
    {
        if ($requestedTemplate !== null) {
            $matchingLink = $version->evidenceLinks->first(
                fn ($l) => $l->indicator
                    && $this->templateResolver->resolveTemplateIdForIndicator($l->indicator) === $requestedTemplate
            );

            if ($matchingLink?->indicator) {
                return $matchingLink->indicator;
            }

            return null;
        }

        $linkedEligible = $version->evidenceLinks->first(
            fn ($l) => $l->indicator && $this->templateResolver->isWithinCurrentPilot($l->indicator)
        );

        if ($linkedEligible?->indicator) {
            return $linkedEligible->indicator;
        }

        throw ValidationException::withMessages([
            'indicatorId' => [$this->outOfScopeMessage()],
        ]);
    }

    private function outOfScopeMessage(): string
    {
        return 'الفحص الذكي مضبوط حالياً على القوالب الخمسة المعتمدة ومؤشراتها: '
            . 'STD-01-1 (2-1-1)، STD-02-2 (3-1-2)، STD-07-2 (1-2-7)، STD-05-3 (4-2-5)، STD-06-1 (1-6). '
            . 'يرجى اختيار القالب المناسب أو ربط الشاهد بأحد هذه المؤشرات.';
    }

    /**
     * فحص جاهزية نسخة الشاهد قبل التشغيل الفعلي (بدون استدعاء Gemini وبدون إنشاء سجل فحص):
     * يوضّح للمستخدم إن كان الشاهد سيُرسل إلى Gemini أم سيُعالج عبر حارس القالب الفارغ أم خارج النطاق.
     *
     * @return array<string, mixed>
     */
    public function assessReadiness(DocumentVersion $version, ?string $requestedTemplateId = null): array
    {
        $version->loadMissing(['document', 'evidenceLinks.indicator']);
        $minRequired = TemplateBoilerplateCleaner::MIN_MEANINGFUL_CHARS;
        $gatewayStatus = $this->gateway->getStatusSummary();
        $activeModel = (string) ($gatewayStatus['activeModel'] ?? 'gemini-2.5-flash');

        $extracted = $this->textExtractor->extract($version);
        if (empty($extracted['supportedFormat'])) {
            return [
                'documentVersionId'    => (int) $version->id,
                'status'               => 'unsupported_format',
                'willCallGemini'       => false,
                'label'                => 'صيغة غير مدعومة (.docx فقط)',
                'reason'               => $extracted['note'] ?: AiTextExtractor::UNSUPPORTED_FORMAT_MESSAGE,
                'meaningfulCharCount'  => 0,
                'minRequiredChars'     => $minRequired,
                'matchedTemplateId'    => null,
                'matchedIndicatorCode' => null,
                'configuredModel'      => $activeModel,
            ];
        }

        if (empty($extracted['readable'])) {
            return [
                'documentVersionId'    => (int) $version->id,
                'status'               => 'unreadable',
                'willCallGemini'       => false,
                'label'                => 'ملف غير قابل للاستخلاص',
                'reason'               => $extracted['note'] ?: 'تعذرت قراءة النص من ملف Word؛ تأكد من سلامة الملف.',
                'meaningfulCharCount'  => 0,
                'minRequiredChars'     => $minRequired,
                'matchedTemplateId'    => null,
                'matchedIndicatorCode' => null,
                'configuredModel'      => $activeModel,
            ];
        }

        $cleaner = $this->boilerplateCleaner ?? app(TemplateBoilerplateCleaner::class);
        $cleaned = $cleaner->clean((string) ($extracted['text'] ?? ''));

        // تحديد القالب/المؤشر المتوافق من السياق أو اختيار المستخدم
        $requestedTemplate = $requestedTemplateId !== null && trim($requestedTemplateId) !== ''
            ? strtoupper(trim($requestedTemplateId))
            : null;
        $matchedIndicator = null;
        $matchedTemplate = null;

        if ($requestedTemplate !== null && $this->templateResolver->isSupportedTemplateCode($requestedTemplate)) {
            $matchedTemplate = $requestedTemplate;
            $matchedLink = $version->evidenceLinks->first(
                fn ($l) => $l->indicator && $this->templateResolver->resolveTemplateIdForIndicator($l->indicator) === $requestedTemplate
            );
            $matchedIndicator = $matchedLink?->indicator;
        } else {
            $linkedEligible = $version->evidenceLinks->first(
                fn ($l) => $l->indicator && $this->templateResolver->isWithinCurrentPilot($l->indicator)
            );
            if ($linkedEligible?->indicator) {
                $matchedIndicator = $linkedEligible->indicator;
                $matchedTemplate = $this->templateResolver->resolveTemplateIdForIndicator($matchedIndicator);
            }
        }

        // إذا كان غير مربوط ولم يُحدَّد قالب، نسمح بالاستنتاج التلقائي من اسم الملف إن احتوى رمز القالب
        if ($matchedTemplate === null && $version->evidenceLinks->isEmpty()) {
            $hay = (string) (($version->file_name ?? '') . ' ' . ($version->document?->title ?? ''));
            if (preg_match('/\b(STD-(?:01-1|02-2|07-2|05-3|06-1))\b/i', $hay, $m)) {
                $matchedTemplate = strtoupper($m[1]);
            }
        }

        if ($cleaned['isEmptyTemplate']) {
            return [
                'documentVersionId'    => (int) $version->id,
                'status'               => 'empty_template',
                'willCallGemini'       => false,
                'label'                => 'قالب فارغ — سيعمل حارس القالب المحلي',
                'reason'               => "المحتوى الفعلي المرصود ({$cleaned['meaningfulCharCount']} من {$minRequired} حرفاً مطلوباً) بعد تجريد الإرشادات وصفوف [مثال]؛ لن يُرسل لـ Gemini لتجنب الهدر.",
                'meaningfulCharCount'  => (int) $cleaned['meaningfulCharCount'],
                'minRequiredChars'     => $minRequired,
                'matchedTemplateId'    => $matchedTemplate,
                'matchedIndicatorCode' => $matchedIndicator?->code,
                'configuredModel'      => $activeModel,
            ];
        }

        if ($matchedTemplate === null) {
            return [
                'documentVersionId'    => (int) $version->id,
                'status'               => $version->evidenceLinks->isEmpty() ? 'needs_template' : 'out_of_scope',
                'willCallGemini'       => false,
                'label'                => $version->evidenceLinks->isEmpty()
                    ? 'اختر قالباً من القائمة للمطابقة'
                    : 'خارج نطاق القوالب الخمسة المعتمدة',
                'reason'               => $version->evidenceLinks->isEmpty()
                    ? "تم رصد {$cleaned['meaningfulCharCount']} حرفاً فعلياً، والشاهد غير مربوط بمؤشر بعد؛ اختر القالب المناسب لتحديد معايير الفحص."
                    : 'هذا الشاهد مربوط بمؤشر خارج القوالب الخمسة المدعومة حالياً (2-1-1، 3-1-2، 1-2-7، 4-2-5، 1-6).',
                'meaningfulCharCount'  => (int) $cleaned['meaningfulCharCount'],
                'minRequiredChars'     => $minRequired,
                'matchedTemplateId'    => null,
                'matchedIndicatorCode' => $version->evidenceLinks->first()?->indicator?->code,
                'configuredModel'      => $activeModel,
            ];
        }

        $context = $this->templateResolver->resolveContext($matchedIndicator, $matchedTemplate);
        $hasLiveKey = !empty($gatewayStatus['hasLiveKey']) && ($gatewayStatus['configuredDriver'] ?? 'gemini') !== 'fallback';

        return [
            'documentVersionId'    => (int) $version->id,
            'status'               => $hasLiveKey ? 'ready_gemini' : 'ready_fallback',
            'willCallGemini'       => $hasLiveKey,
            'label'                => $hasLiveKey
                ? "جاهز للفحص عبر Gemini ({$activeModel})"
                : 'جاهز (الوضع المحلي الاحتياطي)',
            'reason'               => $hasLiveKey
                ? "ملف صالح بمحتوى فعلي ({$cleaned['meaningfulCharCount']} حرفاً) ومطابق للقالب {$context['templateId']} (مؤشر {$context['indicatorCode']})؛ سيُرسل للفحص عبر Gemini."
                : "المحتوى الفعلي كافٍ ({$cleaned['meaningfulCharCount']} حرفاً) لكن مزود Gemini السحابي غير مفعّل في البيئة الحالية.",
            'meaningfulCharCount'  => (int) $cleaned['meaningfulCharCount'],
            'minRequiredChars'     => $minRequired,
            'matchedTemplateId'    => $context['templateId'],
            'matchedIndicatorCode' => $context['indicatorCode'],
            'configuredModel'      => $activeModel,
        ];
    }

    private function buildInspectionPrompt(
        array $context,
        string $title,
        string $description,
        string $justifications,
        string $extractedText,
        string $meaningfulUserText
    ): string {
        $reqLines = collect($context['requirements'])
            ->map(fn ($r) => '- ' . $r['title'] . ($r['required'] ? ' (إلزامي)' : ' (اختياري)'))
            ->implode("\n");

        $templateRaw = (string) $context['templateMarkdown'];
        $templateLines = preg_split("/\r\n|\n|\r/", $templateRaw) ?: [];
        $cleanedTemplateLines = array_values(array_filter($templateLines, function (string $line): bool {
            $trimmed = trim($line);
            if (str_starts_with($trimmed, '>')) {
                return false;
            }
            if (str_contains($trimmed, '[مثال]')) {
                return false;
            }

            return true;
        }));
        $templateSnippet = mb_substr(implode("\n", $cleanedTemplateLines), 0, 4500);

        return <<<PROMPT
أنت مراجع جودة تعليمية استشاري. افحص الشاهد المدرسي التالي مقابل القالب الرسمي ومتطلبات المؤشر المعياري بدقة وموضوعية.
قواعد تقييم صارمة:
1. القالب الرسمي المحدّد (`{$context['templateId']}`) هو النموذج التوثيقي المعتمد لتمثيل متطلبات هذا المؤشر في هذا الشاهد؛ قيّم اكتمال أقسام القالب وحقوله وجداوله (`أولاً`..`خامساً`) فقط، ولا تطلب وثائق خارجية منفصلة خارج بنية القالب (مثل طلب دراسة احتياجات أو خطة سنوية مستقلة إذا كانت بنية القالب نفسه مكتملة).
2. تمت إزالة إرشادات التعبئة وصفوف [مثال]؛ قيّم ما عبّأته المدرسة فعلياً فقط، وإذا بقيت جداول أو حقول فارغة (مثل `[ .................... ]` أو خلايا فارغة أو `[ ]` غير موقّع) فاخفض درجة المطابقة ولا تحتسب أي عناوين فارغة كإنجاز.
3. في ملفات Word الرقمية (`.docx`)، تُعدّ عبارات التوثيق النصية مثل «موقّع» أو «حضر ووقّع» أو «معتمد» أو «[مختوم]» مقبولة كإثبات توقيع رقمي (لا تطلب توقيعاً بخط اليد)، كما أن عدد الصفوف الفارغة في القالب المرجعي يُعدّ سعةً استيعابية لا حداً أدنى إلزامياً ما دام الجدول معبّأً بصفوف فعلية مكتملة البيانات.
4. التزم بذكر أسماء الأقسام والجداول والحقول الموجودة فعلاً في القالب المرجعي أدناه فقط، وتحقّق من القسم «أولاً: بطاقة التعريف» انطلاقاً من «السياق النصي الكامل المنقّى»، وتحقّق صراحةً من القسم «خامساً: التوثيق والمصادقة الرسمية» (التوقيعات والتاريخ والختم).
5. لكل نقص مرصود، حدّد بدقة: (location) اسم القسم والجدول/العمود أو الحقل الفارغ، (issue) وصف النقص، و(action) ما يلزم إضافته عملياً لاستكماله.

أعد كائن JSON فقط بالحقول التالية:
{
  "extracted_summary": "ملخص موضوعي عربي في جملتين عن محتوى الشاهد الفعلي",
  "compliance_status": "compliant | partial | non_compliant | unreadable",
  "compliance_score": 0..100,
  "matched_elements": ["العناصر المتوفرة فعلاً في الشاهد"],
  "missing_details": [
    {
      "location": "اسم القسم والجدول أو الحقل داخل القالب",
      "issue": "وصف النقص المرصود بدقة",
      "action": "ما يلزم إضافته أو استكماله في هذا الموضع"
    }
  ],
  "missing_elements": ["📍 القسم والجدول/الحقل | النقص: ... ← المطلوب: ..."]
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

المحتوى الفعلي المعبّأ من المدرسة (بعد إزالة الترويسة الثابتة والإرشادات وصفوف [مثال]):
{$meaningfulUserText}

السياق النصي الكامل المنقى لملف Word (.docx):
{$extractedText}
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

        $missingDetails = [];
        foreach ((array) ($raw['missing_details'] ?? []) as $item) {
            if (!is_array($item)) {
                continue;
            }
            $location = trim((string) ($item['location'] ?? ''));
            $issue = trim((string) ($item['issue'] ?? ''));
            $action = trim((string) ($item['action'] ?? ''));
            if ($location === '' && $issue === '' && $action === '') {
                continue;
            }
            $missingDetails[] = [
                'location' => $location !== '' ? $location : 'موضع غير محدد في القالب',
                'issue'    => $issue !== '' ? $issue : 'عنصر مطلوب غير مكتمل',
                'action'   => $action !== '' ? $action : 'استكمال البيانات المطلوبة في هذا القسم.',
            ];
        }

        $missingElements = [];
        if (!empty($missingDetails)) {
            foreach ($missingDetails as $detail) {
                $missingElements[] = "📍 {$detail['location']} | النقص: {$detail['issue']} ← المطلوب: {$detail['action']}";
            }
        } else {
            foreach ((array) ($raw['missing_elements'] ?? []) as $el) {
                if (is_array($el)) {
                    $loc = trim((string) ($el['location'] ?? ''));
                    $iss = trim((string) ($el['issue'] ?? $el['label'] ?? ''));
                    $act = trim((string) ($el['action'] ?? ''));
                    $missingDetails[] = [
                        'location' => $loc !== '' ? $loc : 'موضع في القالب',
                        'issue'    => $iss !== '' ? $iss : 'عنصر غير مكتمل',
                        'action'   => $act !== '' ? $act : 'استكمال هذا البند وفق القالب الرسمي.',
                    ];
                    $missingElements[] = $loc !== ''
                        ? "📍 {$loc} | النقص: {$iss} ← المطلوب: " . ($act !== '' ? $act : 'استكمال البند')
                        : ($iss !== '' ? $iss : 'عنصر ناقص');
                } else {
                    $str = trim((string) $el);
                    if ($str !== '') {
                        $missingElements[] = $str;
                    }
                }
            }
        }

        return [
            'extracted_summary' => mb_substr(trim((string) ($raw['extracted_summary'] ?? 'تم فحص الشاهد بنجاح.')), 0, 1200),
            'compliance_status' => $status,
            'compliance_score'  => $score,
            'matched_elements'  => array_values(array_map('strval', (array) ($raw['matched_elements'] ?? []))),
            'missing_elements'  => array_values($missingElements),
            'missing_details'   => $missingDetails,
        ];
    }

    /**
     * المحلل الحتمي المحلي عند غياب مفتاح API أو انقطاع الاتصال (Smart Deterministic Fallback).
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
            $unreadableDetails = array_map(fn ($el) => [
                'location' => $el['location'] ?? $el['label'],
                'issue'    => 'تعذرت قراءة هذا القسم تلقائياً من الملف المرفوع',
                'action'   => $el['action'] ?? ('إرفاق نسخة .docx مكتملة لـ ' . $el['label']),
            ], $context['expectedElements']);

            return [
                'extracted_summary' => 'تعذر استخلاص نص أو بيانات كافية من الملف لفحصه في الوضع المحلي الاحتياطي.',
                'compliance_status' => AiEvidenceInspection::STATUS_UNREADABLE,
                'compliance_score'  => 0,
                'matched_elements'  => [],
                'missing_elements'  => array_map(
                    fn ($d) => "📍 {$d['location']} | النقص: {$d['issue']} ← المطلوب: {$d['action']}",
                    $unreadableDetails
                ),
                'missing_details'   => $unreadableDetails,
            ];
        }

        $matched = [];
        $missing = [];
        $missingDetails = [];
        $expected = $context['expectedElements'];

        foreach ($expected as $element) {
            $hitCount = 0;
            foreach ($element['keywords'] as $kw) {
                if (mb_stripos($corpus, $kw) !== false) {
                    $hitCount++;
                }
            }

            $threshold = $extractedText !== '' ? 2 : 1;
            if ($hitCount >= $threshold) {
                $matched[] = $element['label'];
            } else {
                $loc = $element['location'] ?? $element['label'];
                $act = $element['action'] ?? ('استكمال ' . $element['label']);
                $iss = "لم يُستدل على ({$element['label']}) ضمن النص الفعلي المعبأ";
                $missingDetails[] = [
                    'location' => $loc,
                    'issue'    => $iss,
                    'action'   => $act,
                ];
                $missing[] = "📍 {$loc} | النقص: {$iss} ← المطلوب: {$act}";
            }
        }

        $total = max(1, count($expected));
        $score = (int) round((count($matched) / $total) * 100);
        if (!$extracted['readable'] && $score > 65) {
            $score = 65;
        }

        $status = $score >= 75
            ? AiEvidenceInspection::STATUS_COMPLIANT
            : ($score >= 40 ? AiEvidenceInspection::STATUS_PARTIAL : AiEvidenceInspection::STATUS_NON_COMPLIANT);

        $modeNote = $extractedText !== ''
            ? "استناداً إلى تحليل النص المستخلص من الملف ومقارنته بعناصر القالب ({$context['templateId']})."
            : "استناداً إلى البيانات الوصفية ومبررات الربط في الوضع المحلي الاحتياطي ({$context['templateId']}).";

        $summary = "نتيجة الفحص المحلي الاسترشادي للشاهد «{$title}»: تم التحقق من استيفاء "
            . count($matched) . " من أصل {$total} عناصر رئيسية في قالب ({$context['templateId']}) بنسبة ({$score}%). {$modeNote}";

        return [
            'extracted_summary' => $summary,
            'compliance_status' => $status,
            'compliance_score'  => $score,
            'matched_elements'  => $matched,
            'missing_elements'  => $missing,
            'missing_details'   => $missingDetails,
        ];
    }
}

<?php

namespace App\Services\AI;

use App\Models\Indicator;
use App\Models\IndicatorEvidenceRequirement;
use App\Models\IndicatorScoreDescriptor;

/**
 * محدد ومستخرج قوالب الشواهد الرسمية ومتطلبات المؤشرات (EvidenceTemplateResolver).
 *
 * المرحلة 1 (MVP): مضبوطة على القالب الرسمي (STD-01-1) والمؤشر (2-1-1) مع معالجة
 * اختلاف ترتيب الرموز بين قاعدة البيانات (indicator-sub-std مثل 2-1-1) وملفات القوالب.
 */
class EvidenceTemplateResolver
{
    public const PILOT_TEMPLATE_ID = 'STD-01-1';
    public const PILOT_INDICATOR_CODE = '2-1-1';

    /**
     * خريطة ربط المؤشرات بالقوالب في المرحلة الأولى (قابلة للتوسع التدريجي في المراحل 2 و3).
     * تشمل الصيغتين: الترتيب القاعدي (2-1-1) والترتيب المعكوس في القوالب (1-1-2).
     *
     * @var array<string, array{templateId: string, indicatorCode: string, expectedElements: array<int, array{label: string, keywords: array<int, string>}>}>
     */
    private const PILOT_REGISTRY = [
        'STD-01-1' => [
            'templateId'       => 'STD-01-1',
            'indicatorCode'    => '2-1-1',
            'expectedElements' => [
                [
                    'label'    => 'بطاقة تعريف الشاهد والربط بالمعيار (STD-01 / الخطة العامة)',
                    'keywords' => ['الخطة', 'العامة', 'السنوية', 'الاستراتيجية', 'التنفيذية', 'رؤية', 'رسالة', 'STD-01', '2-1-1'],
                ],
                [
                    'label'    => 'مجالات الخطة ومكوناتها الإدارية والتربوية',
                    'keywords' => ['المجالات', 'التعليمية', 'المعلمين', 'الطلاب', 'الجودة', 'الإدارة', 'التجهيزات', 'الأنشطة'],
                ],
                [
                    'label'    => 'كشف ومشاركة الأطراف المعنية (محضر المشاركة المجتمعية والتوقيعات)',
                    'keywords' => ['مشاركة', 'المجتمعية', 'أولياء', 'توقيع', 'محضر', 'فريق', 'العضو', 'مجلس'],
                ],
                [
                    'label'    => 'مصفوفة الأهداف الإجرائية والأنشطة والمسؤوليات والزمن والتقويم',
                    'keywords' => ['هدف', 'أهداف', 'نشاط', 'أنشطة', 'المسؤول', 'الفترة', 'الزمنية', 'مؤشر', 'متابعة', 'اعتماد', 'مدير'],
                ],
            ],
        ],
    ];

    /**
     * التحقق من وقوع المؤشر أو القالب ضمن النطاق التدريجي المفعل حالياً (Phase 1 MVP).
     */
    public function isWithinCurrentPilot(?Indicator $indicator, ?string $requestedTemplateId = null): bool
    {
        if ($requestedTemplateId !== null && $requestedTemplateId !== '') {
            if (strtoupper(trim($requestedTemplateId)) !== self::PILOT_TEMPLATE_ID) {
                return false;
            }
        }

        if ($indicator === null) {
            return true;
        }

        $normalized = $this->normalizeCode((string) $indicator->code);

        return in_array($normalized, ['2-1-1', '1-1-2'], true);
    }

    /**
     * إرجاع وصف النطاق المفعل حالياً للواجهة والتنبيهات.
     *
     * @return array<string, mixed>
     */
    public function getCurrentScopeMetadata(): array
    {
        return [
            'phase'              => 1,
            'phaseLabel'         => 'المرحلة 1 — الإكمال المبدئي (MVP)',
            'supportedTemplates' => [self::PILOT_TEMPLATE_ID],
            'supportedIndicators'=> [self::PILOT_INDICATOR_CODE],
            'nextPhasePreview'   => 'المرحلة 2: التوسع إلى أهم 5 قوالب + الفحص الدفعي (Max 5)',
        ];
    }

    /**
     * استخلاص السياق الكامل للقالب والمؤشر المطلوب فحص الشاهد مقابله.
     *
     * @return array<string, mixed>
     */
    public function resolveContext(?Indicator $indicator = null, ?string $requestedTemplateId = null): array
    {
        $templateId = self::PILOT_TEMPLATE_ID;
        $registry = self::PILOT_REGISTRY[$templateId];

        if (!$indicator) {
            $indicator = Indicator::where('code', $registry['indicatorCode'])->first();
        }

        $templateContent = $this->loadTemplateMarkdown('STD-01', $templateId);

        $requirements = [];
        $level3Descriptor = null;
        if ($indicator) {
            $requirements = IndicatorEvidenceRequirement::where('indicator_id', $indicator->indicator_id)
                ->orderBy('display_order')
                ->get()
                ->map(fn ($r) => [
                    'title'    => $r->title,
                    'required' => (bool) $r->required,
                ])
                ->all();

            $level3Descriptor = IndicatorScoreDescriptor::where('indicator_id', $indicator->indicator_id)
                ->whereHas('scoreLevel', fn ($q) => $q->where('score_value', 3))
                ->value('description');
        }

        return [
            'templateId'       => $templateId,
            'templateTitle'    => 'قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية',
            'templateMarkdown' => $templateContent,
            'indicatorId'      => $indicator?->indicator_id,
            'indicatorCode'    => $indicator?->code ?? self::PILOT_INDICATOR_CODE,
            'indicatorName'    => $indicator?->name ?? 'ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية',
            'indicatorText'    => $indicator?->description ?? '',
            'level3Descriptor' => $level3Descriptor ?? 'تتوفر لدى المدرسة خطة استراتيجية وتنفيذية مفعلة كلياً',
            'requirements'     => $requirements,
            'expectedElements' => $registry['expectedElements'],
        ];
    }

    /**
     * توحيد صيغة رمز المؤشر (نقاط ← شرطات وإزالة الفراغات).
     */
    public function normalizeCode(string $code): string
    {
        return trim(str_replace('.', '-', $code));
    }

    /**
     * قراءة محتوى ملف TEMPLATE.md بأمان من docs/evidence_templates.
     */
    private function loadTemplateMarkdown(string $standardFolder, string $templateId): string
    {
        $baseDir = realpath(base_path('../docs/evidence_templates'));
        if (!$baseDir) {
            return '';
        }

        $file = $baseDir . DIRECTORY_SEPARATOR . $standardFolder . DIRECTORY_SEPARATOR . $templateId . DIRECTORY_SEPARATOR . 'TEMPLATE.md';
        $realFile = realpath($file);

        if (!$realFile || !str_starts_with($realFile, $baseDir) || !is_file($realFile)) {
            return '';
        }

        return (string) file_get_contents($realFile);
    }
}

<?php

namespace App\Services\AI;

use App\Models\Indicator;
use App\Models\IndicatorEvidenceRequirement;
use App\Models\IndicatorScoreDescriptor;

/**
 * محدد ومستخرج قوالب الشواهد الرسمية الخمسة ومتطلبات مؤشراتها (EvidenceTemplateResolver).
 *
 * النطاق المعتمد:
 * - STD-01-1 <-> 2-1-1 (الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية)
 * - STD-02-2 <-> 3-1-2 (تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة)
 * - STD-07-2 <-> 1-2-7 (تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير)
 * - STD-05-3 <-> 4-2-5 (خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء)
 * - STD-06-1 <-> 1-6   (محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور)
 */
class EvidenceTemplateResolver
{
    public const PILOT_TEMPLATE_ID = 'STD-01-1';
    public const PILOT_INDICATOR_CODE = '2-1-1';

    /**
     * السجل المعتمد للقوالب الخمسة ومؤشراتها في قاعدة البيانات (standards_data.php).
     *
     * @var array<string, array{
     *     templateId: string,
     *     standardFolder: string,
     *     standardCode: string,
     *     title: string,
     *     indicatorCode: string,
     *     aliases: array<int, string>,
     *     expectedElements: array<int, array{label: string, keywords: array<int, string>}>
     * }>
     */
    private const SUPPORTED_TEMPLATES = [
        'STD-01-1' => [
            'templateId'     => 'STD-01-1',
            'standardFolder' => 'STD-01',
            'standardCode'   => 'STD-01',
            'title'          => 'قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية',
            'indicatorCode'  => '2-1-1',
            'aliases'        => ['2-1-1'],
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
        'STD-02-2' => [
            'templateId'     => 'STD-02-2',
            'standardFolder' => 'STD-02',
            'standardCode'   => 'STD-02',
            'title'          => 'قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة',
            'indicatorCode'  => '3-1-2',
            'aliases'        => ['3-1-2'],
            'expectedElements' => [
                [
                    'label'    => 'بطاقة تعريف الشاهد والربط بالمعيار (STD-02 / التطوير المهني)',
                    'keywords' => ['ورشة', 'تدريبية', 'تطوير', 'مهني', 'تدريب', 'STD-02', '3-1-2', 'STD-02-2'],
                ],
                [
                    'label'    => 'بيانات الورشة التدريبية والأهداف والمحاور المطروحة',
                    'keywords' => ['عنوان', 'الورشة', 'المدرب', 'الأهداف', 'المحاور', 'الفئة', 'المدة', 'التاريخ'],
                ],
                [
                    'label'    => 'مخرجات الورشة وتوصيات المتابعة الميدانية',
                    'keywords' => ['مخرجات', 'مهارات', 'الاستفادة', 'توصيات', 'متابعة', 'الغرف', 'حقيبة'],
                ],
                [
                    'label'    => 'كشف حضور وتوقيع المشاركين واعتماد إدارة المدرسة',
                    'keywords' => ['حضور', 'توقيع', 'المشاركين', 'المعلم', 'التخصص', 'الصف', 'اعتماد', 'مدير'],
                ],
            ],
        ],
        'STD-07-2' => [
            'templateId'     => 'STD-07-2',
            'standardFolder' => 'STD-07',
            'standardCode'   => 'STD-07',
            'title'          => 'قالب تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير',
            'indicatorCode'  => '1-2-7',
            'aliases'        => ['1-2-7'],
            'expectedElements' => [
                [
                    'label'    => 'بطاقة تعريف الشاهد والربط بالمراقبة الدورية لأداء المدرسة (STD-07 / 1-2-7)',
                    'keywords' => ['المراقبة', 'الدورية', 'أداء', 'المدرسة', 'التحسين', 'التطوير', 'STD-07', '1-2-7', 'STD-07-2'],
                ],
                [
                    'label'    => 'آلية المراقبة الدورية وأدوات قياس الأداء المدرسي',
                    'keywords' => ['آلية', 'أدوات', 'بطاقة', 'الزيارة', 'تقارير', 'المراجعة', 'الدورية'],
                ],
                [
                    'label'    => 'نتائج المراقبة الدورية وتقارير الأداء والفجوات المرصودة',
                    'keywords' => ['نتائج', 'النتيجة', 'تقارير', 'الأداء', 'الفجوة', 'التحدي', 'التقييم'],
                ],
                [
                    'label'    => 'خطة التحسين والتطوير والإجراءات التصحيحية واعتماد الإدارة',
                    'keywords' => ['خطة', 'التحسين', 'التطوير', 'التصحيحية', 'المسؤول', 'الزمني', 'اعتماد', 'مدير'],
                ],
            ],
        ],
        'STD-05-3' => [
            'templateId'     => 'STD-05-3',
            'standardFolder' => 'STD-05',
            'standardCode'   => 'STD-05',
            'title'          => 'قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء',
            'indicatorCode'  => '4-2-5',
            'aliases'        => ['4-2-5'],
            'expectedElements' => [
                [
                    'label'    => 'بطاقة تعريف الشاهد والربط بالأمن والسلامة والطوارئ',
                    'keywords' => ['الدفاع', 'المدني', 'الأمن', 'السلامة', 'الطوارئ', 'الإخلاء', '4-2-5', 'STD-05-3'],
                ],
                [
                    'label'    => 'تشكيل لجنة الأمن والسلامة وتوزيع مهام الطوارئ',
                    'keywords' => ['لجنة', 'رئيس', 'مسؤول', 'المهمة', 'الإنذار', 'الطفايات', 'الإسعاف'],
                ],
                [
                    'label'    => 'خطوات وإجراءات الإخلاء المنظم ونقطة التجمع',
                    'keywords' => ['إخلاء', 'جرس', 'هروب', 'التجمع', 'الساحة', 'المصاعد', 'تقرير'],
                ],
                [
                    'label'    => 'أرقام هواتف الطوارئ المعتمدة واعتماد إدارة المدرسة',
                    'keywords' => ['هواتف', 'طوارئ', '998', '997', '999', '191', 'اعتماد', 'مدير'],
                ],
            ],
        ],
        'STD-06-1' => [
            'templateId'     => 'STD-06-1',
            'standardFolder' => 'STD-06',
            'standardCode'   => 'STD-06',
            'title'          => 'قالب محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور',
            'indicatorCode'  => '1-6',
            'aliases'        => ['1-6'],
            'expectedElements' => [
                [
                    'label'    => 'بطاقة تعريف الشاهد والربط بمجلس الآباء والشراكة المجتمعية',
                    'keywords' => ['مجلس', 'الآباء', 'الأمهات', 'أولياء', 'الشراكة', 'STD-06', '1-6', 'STD-06-1'],
                ],
                [
                    'label'    => 'محضر اجتماع الجمعية العمومية وجدول الأعمال ونسبة الحضور',
                    'keywords' => ['محضر', 'اجتماع', 'الجمعية', 'الحاضرين', 'نسبة', 'جدول', 'الأعمال'],
                ],
                [
                    'label'    => 'أسماء الهيئة الإدارية ولجان مجلس الآباء والأمهات المنتخبة',
                    'keywords' => ['رئيس', 'المجلس', 'أمين', 'السر', 'لجنة', 'الأسرة', 'العلاقات'],
                ],
                [
                    'label'    => 'سجل زيارات أولياء الأمور والإجراءات التربوية واعتماد الإدارة',
                    'keywords' => ['زيارات', 'الزيارة', 'الطالب', 'الإجراء', 'توقيع', 'الأخصائي', 'اعتماد', 'مدير'],
                ],
            ],
        ],
    ];

    /**
     * التحقق من وقوع المؤشر أو القالب ضمن القوالب الخمسة المعتمدة.
     */
    public function isWithinCurrentPilot(?Indicator $indicator, ?string $requestedTemplateId = null): bool
    {
        $normalizedTpl = null;
        if ($requestedTemplateId !== null && trim($requestedTemplateId) !== '') {
            $normalizedTpl = strtoupper(trim($requestedTemplateId));
            if (!isset(self::SUPPORTED_TEMPLATES[$normalizedTpl])) {
                return false;
            }
        }

        if ($indicator !== null) {
            $resolved = $this->resolveTemplateIdForIndicator($indicator);
            if ($resolved === null) {
                return false;
            }

            if ($normalizedTpl !== null && $resolved !== $normalizedTpl) {
                return false;
            }

            return true;
        }

        return $normalizedTpl !== null;
    }

    /**
     * تحديد رمز القالب المناسب لمؤشر قاعدة البيانات (أو null إذا كان خارج القوالب الـ 5).
     */
    public function resolveTemplateIdForIndicator(?Indicator $indicator): ?string
    {
        if (!$indicator) {
            return null;
        }

        return $this->resolveTemplateIdByCode((string) $indicator->code);
    }

    /**
     * مطابقة رمز المؤشر في قاعدة البيانات مع أحد القوالب الخمسة المعتمدة.
     */
    public function resolveTemplateIdByCode(string $indicatorCode): ?string
    {
        $normalized = $this->normalizeCode($indicatorCode);
        if ($normalized === '') {
            return null;
        }

        foreach (self::SUPPORTED_TEMPLATES as $templateId => $cfg) {
            if ($cfg['indicatorCode'] === $normalized) {
                return $templateId;
            }
        }

        foreach (self::SUPPORTED_TEMPLATES as $templateId => $cfg) {
            if (in_array($normalized, $cfg['aliases'], true)) {
                return $templateId;
            }
        }

        return null;
    }

    /**
     * قائمة القوالب الخمسة المعتمدة وبياناتها الوصفية للواجهة والتحميل.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getSupportedTemplates(): array
    {
        $indicatorsByCode = Indicator::with([
            'subStandard.standard',
            'evidenceRequirements' => fn ($q) => $q->orderBy('display_order'),
        ])
            ->whereIn('code', array_column(self::SUPPORTED_TEMPLATES, 'indicatorCode'))
            ->get()
            ->keyBy('code');

        $list = [];
        foreach (self::SUPPORTED_TEMPLATES as $templateId => $cfg) {
            $ind = $indicatorsByCode->get($cfg['indicatorCode']);
            $requirements = $ind
                ? $ind->evidenceRequirements->map(fn ($r) => [
                    'requirementId' => (int) $r->requirement_id,
                    'title'         => $r->title,
                    'required'      => (bool) $r->required,
                ])->values()->all()
                : [];

            $list[] = [
                'templateId'          => $templateId,
                'title'               => $cfg['title'],
                'standardCode'        => $cfg['standardCode'],
                'standardName'        => $ind?->subStandard?->standard?->name ?? $cfg['standardCode'],
                'indicatorCode'       => $cfg['indicatorCode'],
                'indicatorId'         => $ind?->indicator_id,
                'indicatorName'       => $ind?->name ?? $cfg['title'],
                'requirements'        => $requirements,
                'requirementsSummary' => implode(' + ', array_map(fn ($r) => $r['title'], $requirements)),
                'downloadFileName'    => "{$templateId}_قالب.docx",
            ];
        }

        return $list;
    }

    /**
     * هل رمز القالب ضمن القوالب الخمسة المعتمدة لتوليد .docx؟
     */
    public function isSupportedTemplateCode(string $templateCode): bool
    {
        return isset(self::SUPPORTED_TEMPLATES[strtoupper(trim($templateCode))]);
    }

    /**
     * إرجاع وصف النطاق المعتمد للواجهة والتنبيهات.
     *
     * @return array<string, mixed>
     */
    public function getCurrentScopeMetadata(): array
    {
        return [
            'phase'               => 2,
            'phaseLabel'          => 'الفحص الاستشاري لقوالب Word المعتمدة (.docx)',
            'supportedTemplates'  => array_keys(self::SUPPORTED_TEMPLATES),
            'supportedIndicators' => array_values(array_column(self::SUPPORTED_TEMPLATES, 'indicatorCode')),
            'templates'           => $this->getSupportedTemplates(),
            'allowedFormats'      => ['docx'],
            'nextPhasePreview'    => 'نطاق العرض المعتمد: 5 قوالب .docx رسمية بمؤشر محوري لكل قالب',
        ];
    }

    /**
     * استخلاص السياق الكامل للقالب والمؤشر المطلوب فحص الشاهد مقابله.
     *
     * @return array<string, mixed>
     */
    public function resolveContext(?Indicator $indicator = null, ?string $requestedTemplateId = null): array
    {
        $templateId = null;

        if ($requestedTemplateId !== null && trim($requestedTemplateId) !== '') {
            $candidate = strtoupper(trim($requestedTemplateId));
            if (isset(self::SUPPORTED_TEMPLATES[$candidate])) {
                $templateId = $candidate;
            }
        }

        if ($templateId === null && $indicator !== null) {
            $templateId = $this->resolveTemplateIdForIndicator($indicator);
        }

        $templateId ??= self::PILOT_TEMPLATE_ID;
        $registry = self::SUPPORTED_TEMPLATES[$templateId];

        if (!$indicator) {
            $indicator = Indicator::where('code', $registry['indicatorCode'])->first();
        }

        $templateContent = $this->loadTemplateMarkdown($registry['standardFolder'], $templateId);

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
            'templateTitle'    => $registry['title'],
            'templateMarkdown' => $templateContent,
            'indicatorId'      => $indicator?->indicator_id,
            'indicatorCode'    => $indicator?->code ?? $registry['indicatorCode'],
            'indicatorName'    => $indicator?->name ?? $registry['title'],
            'indicatorText'    => $indicator?->description ?? '',
            'level3Descriptor' => $level3Descriptor ?? 'متحقق بالكامل وموثق بالشواهد الرسمية',
            'requirements'     => $requirements,
            'expectedElements' => $registry['expectedElements'],
        ];
    }

    /**
     * توحيد صيغة رمز المؤشر (نقاط -> شرطات وإزالة الفراغات).
     */
    public function normalizeCode(string $code): string
    {
        return trim(str_replace('.', '-', $code));
    }

    /**
     * قراءة محتوى ملف TEMPLATE.md بأمان من docs/evidence_templates.
     */
    public function loadTemplateMarkdown(string $standardFolder, string $templateId): string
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

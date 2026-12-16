<?php

namespace App\Services\AI;

/**
 * منقّي قوالب الشواهد من النصوص الإرشادية والأمثلة والترويسة الآلية (TemplateBoilerplateCleaner).
 *
 * يفصل بين:
 * - meaningfulUserText: المحتوى الفعلي الذي أضافته المدرسة في الجداول والحقول (لكشف القالب الفارغ).
 * - analysisText: السياق النظيف الممرر لـ Gemini وFallback (بدون الإرشادات وصفوف [مثال] والتذييل).
 */
class TemplateBoilerplateCleaner
{
    public const MIN_MEANINGFUL_CHARS = 35;

    /**
     * عبارات ثابتة في القوالب الـ 5 لا تُعدّ محتوىً ميدانياً أضافته المدرسة.
     *
     * @var array<int, string>
     */
    private const STATIC_PHRASES = [
        'دليل وإرشادات تعبئة القالب',
        'يتجاهله نظام الفحص الذكي تلقائياً',
        'بطاقة التعريف والبيانات المؤسسية',
        'المتطلب المرتبط بالقالب:',
        'مستوى الأداء المستهدف:',
        'المستوى (3) - متحقق',
        'منصة ارتقاء للتقييم الذاتي والتحسين المدرسي',
        'قالب شاهد رسمي معتمد',
        'ضع علامة [✓] أمام المجالات',
        'التوثيق والمصادقة الرسمية للوثيقة',
        'التوقيع والختم الرسمي:',
        'أرقام الطوارئ المعتمدة والمعلنة في لوحات المدرسة',
        'الدفاع المدني: 191 | الإسعاف: 195 | الشرطة: 199',
        'خطوات الإخلاء المعتمدة وأرقام الطوارئ الوطنية',
        'إطلاق جرس الإنذار وإيقاف الأنشطة الصفية فوراً',
        'الخروج المنظم عبر مسارات الهروب ومخارج الطوارئ',
        'التوجه إلى نقطة التجمع الآمنة في الساحة',
        'تقديم الإسعافات الأولية ورفع تقرير سريع',
        'معد الخطة / منسق الجودة:',
        'مسؤول / منسق التدريب:',
        'رئيس لجنة الجودة والتحليل:',
        'مسؤول الأمن والسلامة المدرسية:',
        'أمين سر المجلس / الأخصائي الاجتماعي:',
    ];

    /**
     * @return array{
     *     isEmptyTemplate: bool,
     *     meaningfulCharCount: int,
     *     meaningfulUserText: string,
     *     analysisText: string
     * }
     */
    public function clean(string $rawText): array
    {
        if (trim($rawText) === '') {
            return [
                'isEmptyTemplate'     => true,
                'meaningfulCharCount' => 0,
                'meaningfulUserText'  => '',
                'analysisText'        => '',
            ];
        }

        $lines = preg_split("/\r\n|\n|\r/", $rawText) ?: [];
        $analysisLines = [];
        $meaningfulLines = [];
        $inInstructionsBlock = false;
        $inHeaderBlock = false;

        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if ($line === '') {
                continue;
            }

            // 1. تجاهل تذييل الصفحة المولّد آلياً
            if (str_contains($line, 'منصة ارتقاء للتقييم الذاتي والتحسين المدرسي') && str_contains($line, 'قالب شاهد رسمي معتمد')) {
                continue;
            }

            // 2. تجاهل صفوف [مثال] أو [مثال إرشادي] بالكامل
            if (preg_match('/\[مثال(?:\s+إرشادي)?\]/u', $line)) {
                continue;
            }

            // 3. رصد صندوق الإرشادات وتجاهل جميع بنوده
            if (str_contains($line, 'دليل وإرشادات تعبئة القالب')) {
                $inInstructionsBlock = true;
                continue;
            }
            if ($inInstructionsBlock) {
                if (preg_match('/^(?:أولاً|ثانياً|ثالثاً|رابعاً|خامساً)\s*:/u', $line)) {
                    $inInstructionsBlock = false;
                } else {
                    continue;
                }
            }

            // 4. تتبع كتلة بطاقة التعريف والترويسة المعبأة تلقائياً
            if (str_contains($line, 'أولاً: بطاقة التعريف والبيانات المؤسسية')) {
                $inHeaderBlock = true;
                $analysisLines[] = $line;
                continue;
            }
            if ($inHeaderBlock) {
                if (preg_match('/^(?:ثانياً|ثالثاً|رابعاً|خامساً)\s*:/u', $line) || str_starts_with($line, 'ضع علامة')) {
                    $inHeaderBlock = false;
                } else {
                    // تبقى البطاقة مختصرة في analysisText دون احتسابها في meaningfulUserText
                    if (str_contains($line, 'المعيار الرئيسي:') || str_contains($line, 'المؤشر المستهدف:')) {
                        $analysisLines[] = $line;
                    }
                    continue;
                }
            }

            $analysisLines[] = $line;

            // 5. استخراج ما عبّأه المقيّم فعلياً في meaningfulUserText
            $stripped = $this->stripBoilerplateFromLine($line);
            if ($stripped !== '') {
                $meaningfulLines[] = $stripped;
            }
        }

        $meaningfulUserText = trim(implode("\n", $meaningfulLines));
        $meaningfulCharCount = mb_strlen((string) preg_replace('/\s+/u', '', $meaningfulUserText));

        return [
            'isEmptyTemplate'     => $meaningfulCharCount < self::MIN_MEANINGFUL_CHARS,
            'meaningfulCharCount' => $meaningfulCharCount,
            'meaningfulUserText'  => $meaningfulUserText,
            'analysisText'        => trim(implode("\n", $analysisLines)),
        ];
    }

    private function stripBoilerplateFromLine(string $line): string
    {
        // تجاهل أسطر العناوين الرئيسية القصيرة للقالب
        if (mb_strlen($line) < 95 && preg_match('/^(?:قالب\s+|(?:أولاً|ثانياً|ثالثاً|رابعاً|خامساً)\s*:)/u', $line)) {
            return '';
        }

        // تجاهل خيارات القوائم الفارغة غير المؤشرة [ ]
        if (str_starts_with($line, '[ ]') || str_starts_with($line, '• [ ]')) {
            return '';
        }

        foreach (self::STATIC_PHRASES as $phrase) {
            if (str_contains($line, $phrase)) {
                return '';
            }
        }

        // تفكيك أعمدة الجداول وإزالة العناوين الثابتة والنقاط والأقواس الفارغة
        $cells = array_map('trim', explode('|', $line));
        $kept = [];

        foreach ($cells as $cell) {
            $clean = (string) preg_replace('/\[\s*(?:\.{2,}|%|\s)*\s*\]/u', '', $cell);
            $clean = (string) preg_replace('/\.{3,}|…+/u', '', $clean);
            $clean = (string) preg_replace('/\/\s*\/\s*202\s*م/u', '', $clean);
            $clean = trim($clean, " \t\n\r\0\x0B:-—•");

            if ($clean === '' || preg_match('/^\d{1,2}$/', $clean)) {
                continue;
            }
            if ($this->isStaticLabelOrColumnHeader($clean)) {
                continue;
            }

            $kept[] = $clean;
        }

        return implode(' ', $kept);
    }

    private function isStaticLabelOrColumnHeader(string $token): bool
    {
        $staticTokens = [
            'م', 'المجال', 'المجال / الفئة', 'اسم العضو المشارك أو الصفة التمثيلية', 'الدور في إعداد الخطة', 'التوقيع',
            'الهدف الإجرائي', 'الأنشطة والفعاليات التنفيذية', 'المسؤول عن التنفيذ', 'الفترة الزمنية', 'مؤشر التحقق وأداة المتابعة', 'حالة التنفيذ',
            'البيان', 'التفاصيل المسجلة', 'عنوان الورشة التدريبية', 'اليوم والتاريخ والمدة الزمنية', 'مكان التنفيذ والفئة المستهدفة', 'المدرب / الجهة المنفذة',
            'العنصر', 'التفاصيل الفعلية المنفذة', '1. الأهداف العامة للورشة', '2. المحاور والموضوعات المطروحة', '3. مخرجات الورشة والمهارات المكتسبة', '4. التوصيات وخطوات المتابعة الميدانية',
            'اسم المشارك / الصفة', 'التخصص', 'الصفوف المسندة',
            'تاريخ الاجتماع / / 202م', 'الفترة / الاختبار', 'الحضور المشارك',
            'الصف / المادة', 'عدد المختبرين', 'المتفوقون (90%+)', 'المتوسطون (65%–89%)', 'المتعثرون (<65%)', 'نسبة النجاح العامة',
            'المادة / الصف المستهدف', 'التشخيص الجذري لأسباب الضعف', 'الإجراء العلاجي التنفيذي (حصص تقوية / متابعة)', 'الجدول الزمني ومؤشر التحسن',
            'تاريخ المراجعة الدورية / / 202م', 'الفترة المشمولة', 'أدوات وآلية المراقبة المعتمدة',
            'مجال المراقبة الدورية', 'الأداة / التقرير المستخدم', 'النتيجة الفعلية المرصودة', 'الفجوة أو التحدي المرصود', 'التقييم العام',
            'الأولوية / المجال المستهدف', 'السبب الجذري للفجوة', 'الإجراء التحسيني والتطويري التنفيذي', 'الجدول الزمني ومؤشر التحقق',
            'الصفة في اللجنة', 'المسمى الوظيفي / المكلف', 'المهمة الموكلة أثناء الطوارئ', 'التوقيع بالعلم',
            'تاريخ التجربة', 'نوع السيناريو (حريق / طوارئ)', 'زمن الإخلاء المستغرق', 'عدد الطلبة والكوادر المشاركين', 'الملاحظات والإجراءات التصحيحية',
            'عدد المدعوين', 'الحاضرون', 'نسبة الحضور', 'أهم القرارات والتوصيات المعتمدة في الاجتماع',
            'الصفة في المجلس / اللجنة', 'الممثل (ولي أمر / كادر)', 'المهام والمسؤوليات المتفق عليها',
            'الصف الدراسي', 'صلة القرابة', 'تاريخ الزيارة', 'سبب الزيارة أو المقترح المقدم', 'الإجراء المتخذ وتوصية المدرسة',
            'معد الخطة / منسق الجودة', 'التاريخ / / 202م', 'مصادقة مدير المدرسة', 'مسؤول / منسق التدريب',
            'رئيس لجنة الجودة والتحليل', 'مسؤول الأمن والسلامة المدرسية', 'أمين سر المجلس / الأخصائي الاجتماعي',
        ];

        $normalized = trim((string) preg_replace('/\s+/u', ' ', str_replace([':', '،'], '', $token)));
        foreach ($staticTokens as $static) {
            if ($normalized === $static) {
                return true;
            }
        }

        return false;
    }
}

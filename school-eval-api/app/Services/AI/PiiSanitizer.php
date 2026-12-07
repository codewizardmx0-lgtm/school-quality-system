<?php

namespace App\Services\AI;

use App\Models\School;

/**
 * خدمة تنقية البيانات الشخصية والمؤسسية (PII Anonymization — BR-AI-02).
 *
 * تجرّد النصوص ومخرجات الشواهد من اسم المدرسة الحقيقي وأسماء الموظفين
 * وعناوين البريد الإلكتروني وأرقام الهواتف والأرقام التعريفية قبل أي إرسال خارجي.
 */
class PiiSanitizer
{
    /**
     * تنقية نص واحد وإخفاء الهوية المؤسسية والشخصية فيه.
     *
     * @param  string       $text
     * @param  School|null  $school
     * @param  array<int, string> $knownNames
     * @return string
     */
    public function sanitize(string $text, ?School $school = null, array $knownNames = []): string
    {
        if (trim($text) === '') {
            return '';
        }

        $clean = $text;

        // 1. إخفاء اسم المدرسة ورمزها التعريفي
        if ($school) {
            $schoolAlias = "المدرسة المرجعية #{$school->school_id}";
            $schoolVariants = array_filter([
                $school->school_name ?? null,
                $school->name ?? null,
                $school->identification_data ?? null,
            ], fn ($v) => is_string($v) && mb_strlen(trim($v)) >= 4);

            foreach ($schoolVariants as $variant) {
                $trimmed = trim($variant);
                $clean = str_ireplace($trimmed, $schoolAlias, $clean);

                // إزالة الاسم بدون بادئة "مدرسة / مدارس" إن كان طويلاً بما يكفي لتجنب التطابق العشوائي
                $withoutPrefix = trim((string) preg_replace('/^(?:مدرسة|مدارس)\s+/u', '', $trimmed));
                if (mb_strlen($withoutPrefix) >= 8 && $withoutPrefix !== $trimmed) {
                    $clean = str_ireplace($withoutPrefix, $schoolAlias, $clean);
                }
            }

            // إخفاء المحافظة والمديرية التعليمية لتعزيز الخصوصية المؤسسية (BR-AI-02)
            $geoVariants = array_filter([
                $school->governorate ?? null,
                $school->educational_district ?? null,
            ], fn ($v) => is_string($v) && mb_strlen(trim($v)) >= 4);

            foreach ($geoVariants as $geo) {
                $clean = str_ireplace(trim($geo), '[نطاق-جغرافي]', $clean);
            }
        }

        // 2. إخفاء الأسماء الشخصية المعروفة (مثل أسماء المقيمين أو المديرين)
        foreach ($knownNames as $name) {
            $trimmed = trim((string) $name);
            if (mb_strlen($trimmed) >= 5) {
                $clean = str_ireplace($trimmed, '[عضو-كادر]', $clean);
            }
        }

        // 3. إخفاء عناوين البريد الإلكتروني
        $clean = (string) preg_replace(
            '/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/u',
            '[بريد-محمي]',
            $clean
        );

        // 4. إخفاء أرقام الهواتف والأرقام الطويلة (مثل +967... أو 77xxxxxxx أو بطاقات >= 8 أرقام)
        $clean = (string) preg_replace(
            '/(?:\+|00)\d{1,3}[\s\-]?\d{6,12}/u',
            '[هاتف-محمي]',
            $clean
        );
        $clean = (string) preg_replace(
            '/(?<!\d)(?:0?7[01378]\d{7}|\d{8,})(?!\d)/u',
            '[رقم-محمي]',
            $clean
        );

        return trim($clean);
    }
}

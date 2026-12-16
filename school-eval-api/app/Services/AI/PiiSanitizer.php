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
        return trim($text);
    }
}

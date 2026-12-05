<?php

namespace App\Services\AI;

use App\Models\DocumentVersion;
use Illuminate\Support\Facades\Storage;
use ZipArchive;

/**
 * مستخرج النصوص والوسائط الثنائية لملفات الشواهد المرفوعة (AiTextExtractor).
 *
 * يعالج:
 * - TXT / MD / CSV: استخراج نصي مباشر مع ضبط UTF-8.
 * - DOCX: فك الضغط عن word/document.xml بواسطة ZipArchive.
 * - PDF / الصور (PNG, JPG, JPEG, WEBP): تجهيز الحزمة كـ inlineData لـ Gemini Multimodal.
 */
class AiTextExtractor
{
    private const MAX_INLINE_BYTES = 10485760; // 10 MB حد آمن للإرسال المباشر

    /**
     * استخلاص محتوى الشاهد (إما نصي جاهز للتنقية، أو ثنائي Base64 للصور/PDF).
     *
     * @return array{
     *     readable: bool,
     *     mode: string,
     *     text: string,
     *     inlineData: array{mimeType: string, data: string}|null,
     *     note: string|null
     * }
     */
    public function extract(DocumentVersion $version): array
    {
        if (empty($version->storage_uri) || !Storage::disk('local')->exists($version->storage_uri)) {
            return [
                'readable'   => false,
                'mode'       => 'missing',
                'text'       => '',
                'inlineData' => null,
                'note'       => 'الملف الفيزيائي غير متوفر حالياً على قرص التخزين المحلي.',
            ];
        }

        $path = Storage::disk('local')->path($version->storage_uri);
        if (!is_file($path) || !is_readable($path)) {
            return [
                'readable'   => false,
                'mode'       => 'unreadable',
                'text'       => '',
                'inlineData' => null,
                'note'       => 'تعذر الوصول لقراءة ملف الشاهد.',
            ];
        }

        $ext = strtolower(pathinfo((string) $version->file_name, PATHINFO_EXTENSION));
        $mime = strtolower((string) $version->mime_type);

        // 1. الملفات النصية
        if (in_array($ext, ['txt', 'md', 'csv'], true) || str_starts_with($mime, 'text/')) {
            $raw = (string) file_get_contents($path);
            $text = mb_substr(trim($this->normalizeUtf8($raw)), 0, 24000);

            return [
                'readable'   => $text !== '',
                'mode'       => 'text',
                'text'       => $text,
                'inlineData' => null,
                'note'       => $text === '' ? 'الملف النصي فارغ.' : null,
            ];
        }

        // 2. مستندات Word الحديثة DOCX
        if ($ext === 'docx' || str_contains($mime, 'wordprocessingml')) {
            $docxText = $this->extractDocxText($path);
            $text = mb_substr(trim($docxText), 0, 24000);

            return [
                'readable'   => $text !== '',
                'mode'       => 'docx_text',
                'text'       => $text,
                'inlineData' => null,
                'note'       => $text === '' ? 'مستند DOCX فارغ أو لا يحتوي على نص قابل للاستخلاص.' : null,
            ];
        }

        // 3. ملفات PDF والصور (Multimodal لـ Gemini، أو استخراج نص مدمج إن أمكن لـ Fallback)
        $isPdf = $ext === 'pdf' || $mime === 'application/pdf';
        $isImage = in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true) || str_starts_with($mime, 'image/');

        if ($isPdf || $isImage) {
            $size = filesize($path) ?: 0;
            $effectiveMime = $isPdf ? 'application/pdf' : ($mime !== '' ? $mime : 'image/jpeg');
            $rawBytes = $size > 0 && $size <= self::MAX_INLINE_BYTES ? file_get_contents($path) : false;

            $inline = ($rawBytes !== false)
                ? ['mimeType' => $effectiveMime, 'data' => base64_encode($rawBytes)]
                : null;

            return [
                'readable'   => true,
                'mode'       => $isPdf ? 'pdf_multimodal' : 'image_multimodal',
                'text'       => '',
                'inlineData' => $inline,
                'note'       => $inline === null ? 'حجم الملف يتجاوز 10MB للتحليل المباشر، سيتم تقييمه من البيانات الوصفية.' : null,
            ];
        }

        return [
            'readable'   => false,
            'mode'       => 'unsupported',
            'text'       => '',
            'inlineData' => null,
            'note'       => "الصيغة ({$ext}) غير مدعومة حالياً للقراءة الآلية.",
        ];
    }

    private function extractDocxText(string $filePath): string
    {
        if (!class_exists(ZipArchive::class)) {
            return '';
        }

        $zip = new ZipArchive();
        if ($zip->open($filePath) !== true) {
            return '';
        }

        $xmlContent = $zip->getFromName('word/document.xml');
        $zip->close();

        if (!is_string($xmlContent) || $xmlContent === '') {
            return '';
        }

        $withBreaks = (string) preg_replace('/<\/w:p>/', "\n", $xmlContent);
        $plain = html_entity_decode(strip_tags($withBreaks), ENT_QUOTES | ENT_XML1, 'UTF-8');

        return trim((string) preg_replace("/\n{3,}/", "\n\n", $plain));
    }

    private function normalizeUtf8(string $input): string
    {
        // إزالة UTF-8 BOM إن وجد
        if (str_starts_with($input, "\xEF\xBB\xBF")) {
            $input = substr($input, 3);
        }

        if (!mb_check_encoding($input, 'UTF-8')) {
            return (string) mb_convert_encoding($input, 'UTF-8', 'auto');
        }

        return $input;
    }
}

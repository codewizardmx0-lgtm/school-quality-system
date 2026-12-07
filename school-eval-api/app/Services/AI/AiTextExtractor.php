<?php

namespace App\Services\AI;

use App\Models\DocumentVersion;
use Illuminate\Support\Facades\Storage;
use ZipArchive;

/**
 * مستخرج النصوص لملفات الشواهد المعتمدة (AiTextExtractor).
 *
 * يعالج في النطاق الحالي المعتمد:
 * - DOCX: فك الضغط عن word/document.xml بواسطة ZipArchive (المدعوم رئيسياً).
 * - TXT / MD / CSV: استخراج نصي مباشر مع ضبط UTF-8.
 * - PDF / الصور / XLSX: مؤجلة في هذه المرحلة مع إرجاع رسالة تنبيه واضحة (supportedFormat=false).
 */
class AiTextExtractor
{
    public const UNSUPPORTED_FORMAT_MESSAGE = 'الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط.';

    /**
     * استخلاص محتوى الشاهد النصي وإبلاغ الخدمة بصلاحية الصيغة للفحص الذكي.
     *
     * @return array{
     *     readable: bool,
     *     supportedFormat: bool,
     *     mode: string,
     *     text: string,
     *     inlineData: null,
     *     note: string|null
     * }
     */
    public function extract(DocumentVersion $version): array
    {
        $ext = strtolower(pathinfo((string) $version->file_name, PATHINFO_EXTENSION));
        $mime = strtolower((string) $version->mime_type);

        $isDocx = $ext === 'docx' || str_contains($mime, 'wordprocessingml');
        $isPlainText = in_array($ext, ['txt', 'md', 'csv'], true) || str_starts_with($mime, 'text/');

        if (!$isDocx && !$isPlainText) {
            $isPdf = $ext === 'pdf' || $mime === 'application/pdf';
            $isImage = in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true) || str_starts_with($mime, 'image/');

            return [
                'readable'        => false,
                'supportedFormat' => false,
                'mode'            => $isPdf ? 'pdf_deferred' : ($isImage ? 'image_deferred' : 'unsupported'),
                'text'            => '',
                'inlineData'      => null,
                'note'            => self::UNSUPPORTED_FORMAT_MESSAGE,
            ];
        }

        if (empty($version->storage_uri) || !Storage::disk('local')->exists($version->storage_uri)) {
            return [
                'readable'        => false,
                'supportedFormat' => true,
                'mode'            => 'missing',
                'text'            => '',
                'inlineData'      => null,
                'note'            => 'الملف الفيزيائي غير متوفر حالياً على قرص التخزين المحلي.',
            ];
        }

        $path = Storage::disk('local')->path($version->storage_uri);
        if (!is_file($path) || !is_readable($path)) {
            return [
                'readable'        => false,
                'supportedFormat' => true,
                'mode'            => 'unreadable',
                'text'            => '',
                'inlineData'      => null,
                'note'            => 'تعذر الوصول لقراءة ملف الشاهد.',
            ];
        }

        if ($isPlainText) {
            $raw = (string) file_get_contents($path);
            $text = mb_substr(trim($this->normalizeUtf8($raw)), 0, 24000);

            return [
                'readable'        => $text !== '',
                'supportedFormat' => true,
                'mode'            => 'text',
                'text'            => $text,
                'inlineData'      => null,
                'note'            => $text === '' ? 'الملف النصي فارغ.' : null,
            ];
        }

        $docxText = $this->extractDocxText($path);
        $text = mb_substr(trim($docxText), 0, 24000);

        return [
            'readable'        => $text !== '',
            'supportedFormat' => true,
            'mode'            => 'docx_text',
            'text'            => $text,
            'inlineData'      => null,
            'note'            => $text === '' ? 'مستند Word (.docx) فارغ أو لا يحتوي على نص قابل للاستخلاص.' : null,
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

        // الحفاظ على صفوف الجداول كسطر واحد مفصول بـ | مع إبقاء فاصل الأسطر بين الصفوف (</w:tr>)
        $withRows = (string) preg_replace('/<\/w:tr>/', "\n", $xmlContent);
        $withCells = (string) preg_replace('/<\/w:tc>/', ' | ', $withRows);
        $withBreaks = (string) preg_replace('/<\/w:p>/', "\n", $withCells);
        $plain = html_entity_decode(strip_tags($withBreaks), ENT_QUOTES | ENT_XML1, 'UTF-8');
        $plain = (string) preg_replace('/\n+[ \t]*\|[ \t]*/', ' | ', $plain);
        $plain = (string) preg_replace('/[ \t]*\|[ \t]*\n/', "\n", $plain);

        return trim((string) preg_replace("/\n{3,}/", "\n\n", $plain));
    }

    private function normalizeUtf8(string $input): string
    {
        if (str_starts_with($input, "\xEF\xBB\xBF")) {
            $input = substr($input, 3);
        }

        if (!mb_check_encoding($input, 'UTF-8')) {
            return (string) mb_convert_encoding($input, 'UTF-8', 'auto');
        }

        return $input;
    }
}

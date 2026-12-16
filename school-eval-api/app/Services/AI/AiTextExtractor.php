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

    /**
     * استخلاص محتوى الشاهد بصيغة مهيكلة (عناوين/فقرات/جداول) للمعاينة السريعة داخل المتصفح.
     *
     * @return array<string, mixed>
     */
    public function extractStructuredDocx(DocumentVersion $version): array
    {
        $ext = strtolower(pathinfo((string) $version->file_name, PATHINFO_EXTENSION));
        $mime = strtolower((string) $version->mime_type);

        $isDocx = $ext === 'docx' || str_contains($mime, 'wordprocessingml');
        $isPlainText = in_array($ext, ['txt', 'md', 'csv'], true) || str_starts_with($mime, 'text/');

        if (!$isDocx && !$isPlainText) {
            return [
                'readable'  => true,
                'fileName'  => (string) $version->file_name,
                'mimeType'  => (string) $version->mime_type,
                'mode'      => 'binary',
                'blocks'    => [],
                'plainText' => '',
                'note'      => null,
            ];
        }

        if (empty($version->storage_uri) || !Storage::disk('local')->exists($version->storage_uri)) {
            return [
                'readable'  => false,
                'fileName'  => (string) $version->file_name,
                'mimeType'  => (string) $version->mime_type,
                'mode'      => $isDocx ? 'docx' : 'text',
                'blocks'    => [],
                'plainText' => '',
                'note'      => 'الملف الفيزيائي غير متوفر حالياً على قرص التخزين المحلي.',
            ];
        }

        $path = Storage::disk('local')->path($version->storage_uri);

        if ($isPlainText) {
            $raw = trim($this->normalizeUtf8((string) file_get_contents($path)));
            $lines = preg_split("/\r\n|\n|\r/", $raw) ?: [];
            $blocks = [];
            foreach ($lines as $line) {
                $t = trim($line);
                if ($t === '') {
                    continue;
                }
                $blocks[] = [
                    'type' => str_starts_with($t, '#') ? 'heading' : 'paragraph',
                    'text' => ltrim($t, "# \t"),
                ];
            }

            return [
                'readable'  => !empty($blocks),
                'fileName'  => (string) $version->file_name,
                'mimeType'  => (string) $version->mime_type,
                'mode'      => 'text',
                'blocks'    => $blocks,
                'plainText' => mb_substr($raw, 0, 24000),
                'note'      => empty($blocks) ? 'الملف النصي فارغ.' : null,
            ];
        }

        $blocks = $this->parseDocxStructuredBlocks($path);
        $plainText = $this->extractDocxText($path);

        if (empty($blocks) && trim($plainText) !== '') {
            foreach (preg_split("/\r\n|\n|\r/", trim($plainText)) ?: [] as $line) {
                $t = trim($line);
                if ($t !== '') {
                    $blocks[] = ['type' => 'paragraph', 'text' => $t];
                }
            }
        }

        return [
            'readable'  => !empty($blocks) || trim($plainText) !== '',
            'fileName'  => (string) $version->file_name,
            'mimeType'  => (string) $version->mime_type,
            'mode'      => 'docx',
            'blocks'    => $blocks,
            'plainText' => mb_substr(trim($plainText), 0, 24000),
            'note'      => (empty($blocks) && trim($plainText) === '')
                ? 'مستند Word (.docx) فارغ أو لا يحتوي على نص قابل للعرض.'
                : null,
        ];
    }

    /**
     * تفكيك فقرات وجداول ملف Word (.docx) بالترتيب لعرضها في نافذة المعاينة.
     *
     * @return array<int, array<string, mixed>>
     */
    private function parseDocxStructuredBlocks(string $filePath): array
    {
        if (!class_exists(ZipArchive::class)) {
            return [];
        }

        $zip = new ZipArchive();
        if ($zip->open($filePath) !== true) {
            return [];
        }

        $xmlContent = $zip->getFromName('word/document.xml');
        $zip->close();

        if (!is_string($xmlContent) || $xmlContent === '') {
            return [];
        }

        $prevUseErrors = libxml_use_internal_errors(true);
        $dom = new \DOMDocument();
        $loaded = $dom->loadXML($xmlContent);
        libxml_clear_errors();
        libxml_use_internal_errors($prevUseErrors);

        if (!$loaded) {
            return [];
        }

        $xpath = new \DOMXPath($dom);
        $bodyNodes = $xpath->query("/*[local-name()='document']/*[local-name()='body']/*");
        if (!$bodyNodes || $bodyNodes->length === 0) {
            return [];
        }

        $blocks = [];
        foreach ($bodyNodes as $node) {
            if ($node->localName === 'p') {
                $textParts = [];
                $tNodes = $xpath->query(".//*[local-name()='t']", $node);
                if ($tNodes) {
                    foreach ($tNodes as $tNode) {
                        $textParts[] = $tNode->textContent;
                    }
                }
                $text = trim(preg_replace('/\s+/u', ' ', implode('', $textParts)) ?? '');
                if ($text === '') {
                    continue;
                }
                $pStyleNode = $xpath->query("./*[local-name()='pPr']/*[local-name()='pStyle']/@*[local-name()='val']", $node)?->item(0);
                $styleVal = strtolower((string) ($pStyleNode?->nodeValue ?? ''));
                $isHeading = str_contains($styleVal, 'heading') || str_contains($styleVal, 'title')
                    || (bool) preg_match('/^(أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً)\s*:/u', $text);
                $blocks[] = [
                    'type' => $isHeading ? 'heading' : 'paragraph',
                    'text' => $text,
                ];
            } elseif ($node->localName === 'tbl') {
                $rows = [];
                $trNodes = $xpath->query("./*[local-name()='tr']", $node);
                if ($trNodes) {
                    foreach ($trNodes as $tr) {
                        $cells = [];
                        $tcNodes = $xpath->query("./*[local-name()='tc']", $tr);
                        if ($tcNodes) {
                            foreach ($tcNodes as $tc) {
                                $pTexts = [];
                                $pNodes = $xpath->query(".//*[local-name()='p']", $tc);
                                if ($pNodes) {
                                    foreach ($pNodes as $p) {
                                        $tParts = [];
                                        $ts = $xpath->query(".//*[local-name()='t']", $p);
                                        if ($ts) {
                                            foreach ($ts as $t) {
                                                $tParts[] = $t->textContent;
                                            }
                                        }
                                        $pt = trim(implode('', $tParts));
                                        if ($pt !== '') {
                                            $pTexts[] = $pt;
                                        }
                                    }
                                }
                                $cells[] = implode(' — ', $pTexts);
                            }
                        }
                        if (!empty($cells)) {
                            $rows[] = $cells;
                        }
                    }
                }
                if (!empty($rows)) {
                    $blocks[] = [
                        'type' => 'table',
                        'rows' => $rows,
                    ];
                }
            }
        }

        return $blocks;
    }
}

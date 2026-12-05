<?php

namespace App\Services\AI;

use ZipArchive;

/**
 * مولد قوالب Word الرسمية (.docx) باتجاه عربي كامل (RTL) عبر ZipArchive.
 *
 * يحوّل ملفات القوالب الرسمية (TEMPLATE.md) إلى مستندات Word أصلية تحتوي
 * فقرات وجداول منسقة بالاتجاه من اليمين إلى اليسار (w:bidi / w:rtl / w:bidiVisual)
 * دون الحاجة إلى أي حزم composer خارجية.
 */
class DocxTemplateService
{
    public function __construct(
        private readonly EvidenceTemplateResolver $templateResolver
    ) {
    }

    /**
     * توليد ملف .docx مؤقت لقالب معتمد وإرجاع مساره الكامل.
     */
    public function generateDocxFromMarkdown(string $templateCode, string $markdown): string
    {
        $tempPath = storage_path('app/template_' . preg_replace('/[^A-Za-z0-9\-_]/', '', $templateCode) . '_' . uniqid('', true) . '.docx');
        $dir = dirname($tempPath);
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $zip = new ZipArchive();
        if ($zip->open($tempPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException("تعذر إنشاء أرشيف ملف Word للقالب {$templateCode}.");
        }

        $zip->addFromString('[Content_Types].xml', $this->buildContentTypesXml());
        $zip->addFromString('_rels/.rels', $this->buildRootRelsXml());
        $zip->addFromString('word/_rels/document.xml.rels', $this->buildDocumentRelsXml());
        $zip->addFromString('word/styles.xml', $this->buildStylesXml());
        $zip->addFromString('word/document.xml', $this->buildDocumentXml($markdown));
        $zip->close();

        return $tempPath;
    }

    /**
     * هل يقع رمز القالب ضمن القوالب الخمسة المولدة بصيغة .docx؟
     */
    public function supportsDocxTemplate(string $templateCode): bool
    {
        return $this->templateResolver->isSupportedTemplateCode($templateCode);
    }

    /**
     * تحويل نص Markdown (عناوين، قوائم، اقتباسات، جداول) إلى word/document.xml بالاتجاه العربي RTL.
     */
    private function buildDocumentXml(string $markdown): string
    {
        $lines = preg_split("/\r\n|\n|\r/", $markdown) ?: [];
        $bodyXml = '';
        $count = count($lines);
        $i = 0;

        while ($i < $count) {
            $trimmed = trim($lines[$i]);

            if ($trimmed === '') {
                $i++;
                continue;
            }

            // 1. فاصل أفقي Markdown (---)
            if (preg_match('/^-{3,}$/', $trimmed)) {
                $bodyXml .= $this->buildDividerParagraph();
                $i++;
                continue;
            }

            // 2. كتل الشيفرة/المخططات النصية (``` ... ```)
            if (str_starts_with($trimmed, '```')) {
                $i++;
                $codeLines = [];
                while ($i < $count && !str_starts_with(trim($lines[$i]), '```')) {
                    $codeLines[] = $lines[$i];
                    $i++;
                }
                if ($i < $count) {
                    $i++; // تخطي سطر الإغلاق ```
                }
                if (!empty($codeLines)) {
                    $bodyXml .= $this->buildCalloutBlock($codeLines, 'F8FAFC');
                }
                continue;
            }

            // 3. جداول Markdown (| ... |)
            if (str_starts_with($trimmed, '|') && str_contains($trimmed, '|')) {
                $tableRows = [];
                while ($i < $count && str_starts_with(trim($lines[$i]), '|')) {
                    $rowLine = trim($lines[$i]);
                    $cells = $this->parseMarkdownTableRow($rowLine);
                    // تجاهل صف المحاذاة (| :--- | :---: |)
                    if (!$this->isMarkdownSeparatorRow($cells)) {
                        $tableRows[] = $cells;
                    }
                    $i++;
                }
                if (!empty($tableRows)) {
                    $bodyXml .= $this->buildWordTable($tableRows);
                }
                continue;
            }

            // 4. العناوين (# و ## و ###)
            if (str_starts_with($trimmed, '### ')) {
                $bodyXml .= $this->buildHeadingParagraph(mb_substr($trimmed, 4), 3);
                $i++;
                continue;
            }
            if (str_starts_with($trimmed, '## ')) {
                $bodyXml .= $this->buildHeadingParagraph(mb_substr($trimmed, 3), 2);
                $i++;
                continue;
            }
            if (str_starts_with($trimmed, '# ')) {
                $bodyXml .= $this->buildHeadingParagraph(mb_substr($trimmed, 2), 1);
                $i++;
                continue;
            }

            // 5. تنبيه / اقتباس (> ...)
            if (str_starts_with($trimmed, '>')) {
                $quoteText = trim(ltrim($trimmed, '> '));
                $bodyXml .= $this->buildCalloutBlock([$quoteText], 'ECFDF5');
                $i++;
                continue;
            }

            // 6. القوائم النقطية أو الرقمية أو الفقرات العادية
            $cleanLine = (string) preg_replace('/^\*\s+/u', '• ', $trimmed);
            $bodyXml .= $this->buildRtlParagraph($cleanLine, 80, 80);
            $i++;
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            . '<w:body>'
            . $bodyXml
            . '<w:sectPr>'
            . '<w:pgSz w:w="11906" w:h="16838"/>'
            . '<w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/>'
            . '<w:bidi/>'
            . '</w:sectPr>'
            . '</w:body>'
            . '</w:document>';
    }

    /**
     * بناء فقرة عنوان منسقة RTL.
     */
    private function buildHeadingParagraph(string $text, int $level): string
    {
        $styleId = "Heading{$level}";
        $sizeHalfPt = match ($level) {
            1 => 32,       // 16pt
            2 => 26,       // 13pt
            default => 23, // 11.5pt
        };
        $color = $level === 1 ? '047857' : ($level === 2 ? '065F46' : '0F172A');
        $border = $level === 1
            ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="047857"/></w:pBdr>'
            : '';

        $escaped = $this->xmlEscape(str_replace('**', '', $text));

        return '<w:p>'
            . '<w:pPr>'
            . "<w:pStyle w:val=\"{$styleId}\"/>"
            . '<w:bidi/>'
            . '<w:jc w:val="right"/>'
            . '<w:spacing w:before="180" w:after="100"/>'
            . $border
            . '</w:pPr>'
            . '<w:r>'
            . '<w:rPr>'
            . '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'
            . '<w:b/><w:bCs/><w:rtl/>'
            . "<w:color w:val=\"{$color}\"/>"
            . "<w:sz w:val=\"{$sizeHalfPt}\"/><w:szCs w:val=\"{$sizeHalfPt}\"/>"
            . '</w:rPr>'
            . "<w:t xml:space=\"preserve\">{$escaped}</w:t>"
            . '</w:r>'
            . '</w:p>';
    }

    /**
     * بناء فقرة نصية عادية مع تحويل علامات التغميق **نص** إلى w:b.
     */
    private function buildRtlParagraph(string $text, int $before = 60, int $after = 80): string
    {
        return '<w:p>'
            . '<w:pPr>'
            . '<w:bidi/>'
            . '<w:jc w:val="right"/>'
            . "<w:spacing w:before=\"{$before}\" w:after=\"{$after}\" w:line=\"300\" w:lineRule=\"auto\"/>"
            . '</w:pPr>'
            . $this->buildInlineRuns($text, 22, '1E293B')
            . '</w:p>';
    }

    /**
     * بناء فقرة تنبيه أو كتلة منظمة بخلفية فاتحة.
     *
     * @param  array<int, string> $lines
     */
    private function buildCalloutBlock(array $lines, string $fillHex): string
    {
        $out = '';
        foreach ($lines as $line) {
            $out .= '<w:p>'
                . '<w:pPr>'
                . '<w:bidi/>'
                . '<w:jc w:val="right"/>'
                . "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"{$fillHex}\"/>"
                . '<w:pBdr><w:right w:val="single" w:sz="18" w:space="6" w:color="047857"/></w:pBdr>'
                . '<w:spacing w:before="40" w:after="40"/>'
                . '</w:pPr>'
                . $this->buildInlineRuns(trim($line), 21, '065F46')
                . '</w:p>';
        }

        return $out;
    }

    private function buildDividerParagraph(): string
    {
        return '<w:p><w:pPr><w:bidi/>'
            . '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr>'
            . '<w:spacing w:before="80" w:after="100"/>'
            . '</w:pPr></w:p>';
    }

    /**
     * بناء جدول Word أصلي RTL (w:bidiVisual) مع تظليل صف العناوين.
     *
     * @param  array<int, array<int, string>> $rows
     */
    private function buildWordTable(array $rows): string
    {
        $maxCols = max(1, max(array_map('count', $rows)));
        $colWidth = (int) floor(9600 / $maxCols);

        $gridXml = '<w:tblGrid>';
        for ($c = 0; $c < $maxCols; $c++) {
            $gridXml .= "<w:gridCol w:w=\"{$colWidth}\"/>";
        }
        $gridXml .= '</w:tblGrid>';

        $rowsXml = '';
        foreach ($rows as $rowIdx => $row) {
            $isHeader = ($rowIdx === 0);
            $fill = $isHeader ? 'ECFDF5' : ($rowIdx % 2 === 0 ? 'F8FAFC' : 'FFFFFF');
            $cellsXml = '';

            for ($c = 0; $c < $maxCols; $c++) {
                $cellText = $row[$c] ?? '';
                $pXml = '<w:p><w:pPr><w:bidi/><w:jc w:val="right"/><w:spacing w:before="40" w:after="40"/></w:pPr>'
                    . $this->buildInlineRuns($cellText, 20, $isHeader ? '065F46' : '1E293B', $isHeader)
                    . '</w:p>';

                $cellsXml .= '<w:tc>'
                    . '<w:tcPr>'
                    . "<w:tcW w:w=\"{$colWidth}\" w:type=\"dxa\"/>"
                    . "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"{$fill}\"/>"
                    . '<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar>'
                    . '</w:tcPr>'
                    . $pXml
                    . '</w:tc>';
            }

            $rowsXml .= '<w:tr>' . ($isHeader ? '<w:trPr><w:tblHeader/></w:trPr>' : '') . $cellsXml . '</w:tr>';
        }

        return '<w:tbl>'
            . '<w:tblPr>'
            . '<w:tblW w:w="9600" w:type="dxa"/>'
            . '<w:bidiVisual/>'
            . '<w:tblBorders>'
            . '<w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
            . '<w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
            . '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
            . '<w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>'
            . '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
            . '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>'
            . '</w:tblBorders>'
            . '</w:tblPr>'
            . $gridXml
            . $rowsXml
            . '</w:tbl>'
            . '<w:p><w:pPr><w:bidi/><w:spacing w:before="40" w:after="60"/></w:pPr></w:p>';
    }

    /**
     * @return array<int, string>
     */
    private function parseMarkdownTableRow(string $line): array
    {
        $trimmed = trim($line, " \t|");
        $parts = explode('|', $trimmed);

        return array_map(fn ($cell) => trim($cell), $parts);
    }

    /**
     * @param  array<int, string> $cells
     */
    private function isMarkdownSeparatorRow(array $cells): bool
    {
        if (empty($cells)) {
            return false;
        }

        foreach ($cells as $cell) {
            if (!preg_match('/^:?-{2,}:?$/', $cell)) {
                return false;
            }
        }

        return true;
    }

    private function buildInlineRuns(string $text, int $sizeHalfPt, string $color, bool $forceBold = false): string
    {
        $segments = preg_split('/(\*\*.*?\*\*)/u', $text, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [];
        if (empty($segments)) {
            $segments = [''];
        }

        $runsXml = '';
        foreach ($segments as $seg) {
            $isBold = $forceBold;
            $content = $seg;

            if (str_starts_with($seg, '**') && str_ends_with($seg, '**') && mb_strlen($seg) > 4) {
                $isBold = true;
                $content = mb_substr($seg, 2, -2);
            }

            $boldXml = $isBold ? '<w:b/><w:bCs/>' : '';
            $escaped = $this->xmlEscape($content);

            $runsXml .= '<w:r>'
                . '<w:rPr>'
                . '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'
                . $boldXml
                . '<w:rtl/>'
                . "<w:color w:val=\"{$color}\"/>"
                . "<w:sz w:val=\"{$sizeHalfPt}\"/><w:szCs w:val=\"{$sizeHalfPt}\"/>"
                . '</w:rPr>'
                . "<w:t xml:space=\"preserve\">{$escaped}</w:t>"
                . '</w:r>';
        }

        return $runsXml;
    }

    private function xmlEscape(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    private function buildContentTypesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            . '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            . '</Types>';
    }

    private function buildRootRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            . '</Relationships>';
    }

    private function buildDocumentRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            . '</Relationships>';
    }

    private function buildStylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            . '<w:docDefaults>'
            . '<w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>'
            . '<w:pPrDefault><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:pPrDefault>'
            . '</w:docDefaults>'
            . '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '</w:styles>';
    }
}

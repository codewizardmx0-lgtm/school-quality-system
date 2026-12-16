<?php

namespace App\Services\AI;

use ZipArchive;

/**
 * مولد قوالب Word الرسمية (.docx) باتجاه عربي كامل (RTL) عبر ZipArchive.
 *
 * المزايا:
 * - تعبئة تلقائية لبيانات المدرسة والدورة والمقيّم والمدير في بطاقة التعريف.
 * - صندوق إرشادات مظلّل للمقيّم، وصفوف [مثال] مميزة بالرمادي المائل (#64748B)، وصفوف تعبئة مريحة الارتفاع.
 * - تذييل صفحة رسمي (word/footer1.xml) مسجّل بالكامل في علاقات OOXML.
 */
class DocxTemplateService
{
    private const PLACEHOLDER = '[ .................... ]';

    public function __construct(
        private readonly EvidenceTemplateResolver $templateResolver
    ) {
    }

    /**
     * توليد ملف .docx مؤقت لقالب معتمد وإرجاع مساره الكامل.
     *
     * @param  array{
     *     schoolName?: string|null,
     *     schoolCode?: string|null,
     *     location?: string|null,
     *     cycleLabel?: string|null,
     *     standardVersion?: string|null,
     *     evaluatorName?: string|null,
     *     principalName?: string|null,
     *     requirementsLabel?: string|null
     * } $headerMeta
     */
    public function generateDocxFromMarkdown(string $templateCode, string $markdown, array $headerMeta = []): string
    {
        $populatedMarkdown = $this->applyMetadataToMarkdown($markdown, $headerMeta);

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
        $zip->addFromString('word/footer1.xml', $this->buildFooterXml($templateCode));
        $zip->addFromString('word/document.xml', $this->buildDocumentXml($populatedMarkdown));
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
     * حقن بيانات المدرسة والدورة والإصدار والمقيّم والمدير في بطاقة التعريف.
     *
     * @param  array<string, string|null> $meta
     */
    private function applyMetadataToMarkdown(string $markdown, array $meta): string
    {
        $schoolName = $this->valueOrPlaceholder($meta['schoolName'] ?? null);
        $schoolCode = $this->valueOrPlaceholder($meta['schoolCode'] ?? null);
        $location = $this->valueOrPlaceholder($meta['location'] ?? null);
        $cycleLabel = $this->valueOrPlaceholder($meta['cycleLabel'] ?? null);
        $standardVersion = $this->valueOrPlaceholder($meta['standardVersion'] ?? null);
        $evaluatorName = $this->valueOrPlaceholder($meta['evaluatorName'] ?? null);
        $principalName = $this->valueOrPlaceholder($meta['principalName'] ?? null);
        $requirementsLabel = $this->valueOrPlaceholder($meta['requirementsLabel'] ?? null);

        $lines = preg_split("/\r\n|\n|\r/", $markdown) ?: [];
        foreach ($lines as &$line) {
            $trimmed = trim($line);
            if (str_starts_with($trimmed, '* **اسم المدرسة:**')) {
                $line = "* **اسم المدرسة:** {$schoolName} | **الرمز الوزاري:** {$schoolCode}";
            } elseif (str_starts_with($trimmed, '* **المحافظة / المديرية:**')) {
                $line = "* **المحافظة / المديرية:** {$location}";
            } elseif (str_starts_with($trimmed, '* **الدورة التقييمية والعام الدراسي:**')) {
                $line = "* **الدورة التقييمية والعام الدراسي:** {$cycleLabel} — **إصدار المعايير:** {$standardVersion}";
            } elseif (str_starts_with($trimmed, '* **المتطلب المرتبط بالقالب:**')) {
                if (trim((string) ($meta['requirementsLabel'] ?? '')) !== '' || str_contains($trimmed, self::PLACEHOLDER)) {
                    $line = "* **المتطلب المرتبط بالقالب:** {$requirementsLabel}";
                }
            } elseif (str_starts_with($trimmed, '* **مقيّم المدرسة:**')) {
                $line = "* **مقيّم المدرسة:** {$evaluatorName} | **مدير المدرسة:** {$principalName}";
            }
        }
        unset($line);

        return implode("\n", $lines);
    }

    private function valueOrPlaceholder(?string $value): string
    {
        $trimmed = trim((string) $value);
        return $trimmed !== '' ? $trimmed : self::PLACEHOLDER;
    }

    /**
     * تحويل نص Markdown (عناوين، قوائم، صندوق إرشادات، جداول أمثلة وفراغات) إلى word/document.xml.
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

            if (preg_match('/^-{3,}$/', $trimmed)) {
                $bodyXml .= $this->buildDividerParagraph();
                $i++;
                continue;
            }

            if (str_starts_with($trimmed, '```')) {
                $i++;
                $codeLines = [];
                while ($i < $count && !str_starts_with(trim($lines[$i]), '```')) {
                    $codeLines[] = $lines[$i];
                    $i++;
                }
                if ($i < $count) {
                    $i++;
                }
                if (!empty($codeLines)) {
                    $bodyXml .= $this->buildCalloutBlock($codeLines, 'F8FAFC', '1E293B', '64748B');
                }
                continue;
            }

            if (str_starts_with($trimmed, '|') && str_contains($trimmed, '|')) {
                $tableRows = [];
                while ($i < $count && str_starts_with(trim($lines[$i]), '|')) {
                    $cells = $this->parseMarkdownTableRow(trim($lines[$i]));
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

            // تجميع أسطر صندوق الإرشادات المتتالية (> ...) في كتلة مظللة متصلة
            if (str_starts_with($trimmed, '>')) {
                $quoteLines = [];
                while ($i < $count && str_starts_with(trim($lines[$i]), '>')) {
                    $quoteText = trim((string) preg_replace('/^>\s*/u', '', trim($lines[$i])));
                    if ($quoteText !== '') {
                        $quoteLines[] = $quoteText;
                    }
                    $i++;
                }
                if (!empty($quoteLines)) {
                    $bodyXml .= $this->buildCalloutBlock($quoteLines, 'EFF6FF', '1E3A8A', '2563EB');
                }
                continue;
            }

            $cleanLine = (string) preg_replace('/^\*\s+/u', '• ', $trimmed);
            $bodyXml .= $this->buildRtlParagraph($cleanLine, 60, 80);
            $i++;
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
            . ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<w:body>'
            . $bodyXml
            . '<w:sectPr>'
            . '<w:footerReference w:type="default" r:id="rId2"/>'
            . '<w:pgSz w:w="11906" w:h="16838"/>'
            . '<w:pgMar w:top="1000" w:right="1000" w:bottom="1100" w:left="1000" w:header="720" w:footer="540" w:gutter="0"/>'
            . '<w:bidi/>'
            . '</w:sectPr>'
            . '</w:body>'
            . '</w:document>';
    }

    private function buildHeadingParagraph(string $text, int $level): string
    {
        $styleId = "Heading{$level}";
        $sizeHalfPt = match ($level) {
            1 => 32,
            2 => 26,
            default => 23,
        };
        $color = $level === 1 ? '047857' : ($level === 2 ? '065F46' : '0F172A');
        $border = $level === 1
            ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="047857"/></w:pBdr>'
            : '';

        $clean = str_replace(['**', '`'], '', $text);
        $escaped = $this->xmlEscape($clean);

        return '<w:p>'
            . '<w:pPr>'
            . "<w:pStyle w:val=\"{$styleId}\"/>"
            . '<w:bidi/>'
            . '<w:jc w:val="right"/>'
            . '<w:spacing w:before="160" w:after="90"/>'
            . $border
            . '</w:pPr>'
            . '<w:r>'
            . '<w:rPr>'
            . '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'
            . '<w:b/><w:bCs/><w:rtl/>'
            . '<w:lang w:val="ar-SA" w:bidi="ar-SA"/>'
            . "<w:color w:val=\"{$color}\"/>"
            . "<w:sz w:val=\"{$sizeHalfPt}\"/><w:szCs w:val=\"{$sizeHalfPt}\"/>"
            . '</w:rPr>'
            . "<w:t xml:space=\"preserve\">{$escaped}</w:t>"
            . '</w:r>'
            . '</w:p>';
    }

    private function buildRtlParagraph(string $text, int $before = 60, int $after = 80): string
    {
        return '<w:p>'
            . '<w:pPr>'
            . '<w:bidi/>'
            . '<w:jc w:val="right"/>'
            . "<w:spacing w:before=\"{$before}\" w:after=\"{$after}\" w:line=\"280\" w:lineRule=\"auto\"/>"
            . '</w:pPr>'
            . $this->buildInlineRuns($text, 22, '1E293B')
            . '</w:p>';
    }

    /**
     * بناء صندوق إرشادات أو اقتباس مظلّل بحد يميني بارز.
     *
     * @param  array<int, string> $lines
     */
    private function buildCalloutBlock(array $lines, string $fillHex, string $textHex, string $borderHex): string
    {
        $out = '';
        foreach ($lines as $line) {
            $out .= '<w:p>'
                . '<w:pPr>'
                . '<w:bidi/>'
                . '<w:jc w:val="right"/>'
                . "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"{$fillHex}\"/>"
                . "<w:pBdr><w:right w:val=\"single\" w:sz=\"18\" w:space=\"8\" w:color=\"{$borderHex}\"/></w:pBdr>"
                . '<w:ind w:right="120" w:left="120"/>'
                . '<w:spacing w:before="50" w:after="50"/>'
                . '</w:pPr>'
                . $this->buildInlineRuns(trim($line), 20, $textHex)
                . '</w:p>';
        }

        return $out;
    }

    private function buildDividerParagraph(): string
    {
        return '<w:p><w:pPr><w:bidi/>'
            . '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr>'
            . '<w:spacing w:before="60" w:after="80"/>'
            . '</w:pPr></w:p>';
    }

    /**
     * بناء جدول Word RTL مع تمييز صف [مثال] باللون الرمادي المائل (#64748B) وصفوف تعبئة مريحة الارتفاع.
     *
     * @param  array<int, array<int, string>> $rows
     */
    private function buildWordTable(array $rows): string
    {
        $maxCols = max(1, max(array_map('count', $rows)));
        $colWidth = (int) floor(9800 / $maxCols);

        $gridXml = '<w:tblGrid>';
        for ($c = 0; $c < $maxCols; $c++) {
            $gridXml .= "<w:gridCol w:w=\"{$colWidth}\"/>";
        }
        $gridXml .= '</w:tblGrid>';

        $rowsXml = '';
        foreach ($rows as $rowIdx => $row) {
            $isHeader = ($rowIdx === 0);
            $firstCell = str_replace('`', '', trim((string) ($row[0] ?? '')));
            $isExampleRow = !$isHeader && (str_starts_with($firstCell, '[مثال]') || str_starts_with($firstCell, '[مثال إرشادي'));
            $isEmptyRow = !$isHeader && !$isExampleRow && $this->isRowEmptyForFilling($row);

            $fill = $isHeader ? 'ECFDF5' : ($isExampleRow ? 'F1F5F9' : 'FFFFFF');
            $textColor = $isHeader ? '065F46' : ($isExampleRow ? '64748B' : '0F172A');

            $cellsXml = '';
            for ($c = 0; $c < $maxCols; $c++) {
                $cellText = $row[$c] ?? '';
                $pXml = '<w:p><w:pPr><w:bidi/><w:jc w:val="right"/><w:spacing w:before="40" w:after="40"/></w:pPr>'
                    . $this->buildInlineRuns($cellText, 20, $textColor, $isHeader, $isExampleRow)
                    . '</w:p>';

                $cellsXml .= '<w:tc>'
                    . '<w:tcPr>'
                    . "<w:tcW w:w=\"{$colWidth}\" w:type=\"dxa\"/>"
                    . "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"{$fill}\"/>"
                    . '<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar>'
                    . '</w:tcPr>'
                    . $pXml
                    . '</w:tc>';
            }

            $trPr = '';
            if ($isHeader) {
                $trPr = '<w:trPr><w:tblHeader/></w:trPr>';
            } elseif ($isEmptyRow) {
                // ارتفاع مريح للصفوف الفارغة المخصصة لكتابة المقيّم
                $trPr = '<w:trPr><w:trHeight w:val="440" w:hRule="atLeast"/></w:trPr>';
            }

            $rowsXml .= "<w:tr>{$trPr}{$cellsXml}</w:tr>";
        }

        return '<w:tbl>'
            . '<w:tblPr>'
            . '<w:tblW w:w="9800" w:type="dxa"/>'
            . '<w:jc w:val="right"/>'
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
     * @param  array<int, string> $row
     */
    private function isRowEmptyForFilling(array $row): bool
    {
        foreach ($row as $idx => $cell) {
            $clean = trim($cell);
            if ($idx === 0 && preg_match('/^\d+$/', $clean)) {
                continue;
            }
            if ($clean !== '') {
                return false;
            }
        }

        return true;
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

    private function buildInlineRuns(
        string $text,
        int $sizeHalfPt,
        string $color,
        bool $forceBold = false,
        bool $forceItalic = false
    ): string {
        $normalized = str_replace('`', '', $text);
        $segments = preg_split('/(\*\*.*?\*\*)/u', $normalized, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [];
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
            $italicXml = $forceItalic ? '<w:i/><w:iCs/>' : '';
            $escaped = $this->xmlEscape($content);

            $runsXml .= '<w:r>'
                . '<w:rPr>'
                . '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'
                . $boldXml
                . $italicXml
                . '<w:rtl/>'
                . '<w:lang w:val="ar-SA" w:bidi="ar-SA"/>'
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

    private function buildFooterXml(string $templateCode): string
    {
        $escapedCode = $this->xmlEscape($templateCode);

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            . '<w:p>'
            . '<w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>'
            . '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:color w:val="64748B"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>'
            . "<w:t xml:space=\"preserve\">منصة ارتقاء للتقييم الذاتي والتحسين المدرسي — قالب شاهد رسمي معتمد ({$escapedCode})</w:t>"
            . '</w:r>'
            . '</w:p>'
            . '</w:ftr>';
    }

    private function buildContentTypesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            . '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            . '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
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
            . '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
            . '</Relationships>';
    }

    private function buildStylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            . '<w:docDefaults>'
            . '<w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>'
            . '<w:pPrDefault><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:pPrDefault>'
            . '</w:docDefaults>'
            . '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr><w:rPr><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/></w:rPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:style>'
            . '</w:styles>';
    }
}

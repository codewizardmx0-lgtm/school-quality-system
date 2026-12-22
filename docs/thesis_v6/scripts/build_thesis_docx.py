#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Build ERTEQA_Thesis_Ch4_to_Ch7_Final.docx from cleaned Thesis v6 Markdown files.

Implements university RTL/A4 print specifications directly at the OOXML level:
- A4 paper (21.0 x 29.7 cm), margins: 2.5 cm top/bottom/left, 3.0 cm right (binding)
- w:bidi RTL paragraphs, Arial for Arabic (w:cs) and Times New Roman for Latin (w:ascii/w:hAnsi)
- Body 12pt, 1.5 line spacing, 6pt before/after
- Built-in Heading 1 (16 Bold), Heading 2 (14 Bold), Heading 3 (12 Bold)
- Standalone Chapter cover pages: "Chapter X" Times New Roman 36pt Bold Italic + Arabic title 36pt Bold
- Tables: w:bidiVisual, shaded w:tblHeader, w:cantSplit, Caption ABOVE with SEQ جدول + keep_with_next
- Images: centered max 15.5cm wide (20.5cm tall), keep_with_next, Caption BELOW with SEQ شكل
- Code blocks: LTR shaded boxes, Consolas 8.5pt, cantSplit
- Callout boxes: Arabic styled alert boxes for [!NOTE]/[!IMPORTANT]/[!TIP]/[!WARNING]
- IEEE References: LTR for English refs, RTL for Arabic refs
- w:updateFields = true in word/settings.xml for automatic TOC / LOT / LOF updates
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path
from typing import List, Optional, Tuple

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image


# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = Path(__file__).resolve().parent
THESIS_DIR = SCRIPT_DIR.parent
CHAPTERS_DIR = THESIS_DIR / "chapters"
OUTPUT_DOCX = THESIS_DIR / "ERTEQA_Thesis_Ch4_to_Ch7_Final.docx"
OUTPUT_CH4_7_MERGE = THESIS_DIR / "Ch4_to_Ch7_for_merge.docx"
OUTPUT_APPENDICES_DOCX = THESIS_DIR / "ERTEQA_Thesis_Appendices_Final.docx"
OUTPUT_APPENDICES_MERGE = THESIS_DIR / "Appendices_for_merge.docx"

USABLE_WIDTH_CM = 15.5  # 21.0 - 3.0 (right binding) - 2.5 (left)
MAX_IMG_HEIGHT_CM = 20.0

# Neutral academic grayscale palette (Plain Table 1 — zero green/blue)
COLOR_PRIMARY = "333333"
COLOR_PRIMARY_DARK = "000000"
COLOR_HEADER_BG = "F2F2F2"
COLOR_ZEBRA_BG = "F9F9F9"
COLOR_CODE_BG = "F5F5F5"
COLOR_BORDER = "787878"
COLOR_BORDER_LIGHT = "A6A6A6"
COLOR_PLACEHOLDER_BG = "F5F5F5"

CALLOUT_STYLES = {
    "NOTE":      ("ملاحظة",      "4D4D4D", "F5F5F5"),
    "IMPORTANT": ("تنبيه مهم",   "262626", "F2F2F2"),
    "TIP":       ("إرشاد",       "4D4D4D", "F5F5F5"),
    "WARNING":   ("تحذير",       "333333", "F2F2F2"),
    "CAUTION":   ("تحذير هام",   "1A1A1A", "EEEEEE"),
}

LRE = "\u202A"
PDF_CHAR = "\u202C"

# Per-document stats & per-section SEQ counters (cached display values; Word recalculates on F9)
seq_counters = {"جدول": 0, "شكل": 0}
current_section_prefix = ""
section_caption_log = {}  # prefix -> {"جدول": [...], "شكل": [...]}
stats = {
    "tables": 0,
    "images_embedded": 0,
    "images_missing": [],
    "captions_table": 0,
    "captions_figure": 0,
    "callouts": 0,
    "code_blocks": 0,
}


def reset_doc_state() -> None:
    global current_section_prefix, section_caption_log, stats
    seq_counters["جدول"] = 0
    seq_counters["شكل"] = 0
    current_section_prefix = ""
    section_caption_log = {}
    stats = {
        "tables": 0,
        "images_embedded": 0,
        "images_missing": [],
        "captions_table": 0,
        "captions_figure": 0,
        "callouts": 0,
        "code_blocks": 0,
    }


def set_section_prefix(prefix: str) -> None:
    global current_section_prefix
    current_section_prefix = prefix
    seq_counters["جدول"] = 0
    seq_counters["شكل"] = 0
    section_caption_log.setdefault(prefix, {"جدول": [], "شكل": []})

# Precompiled regexes
RE_ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
RE_LATIN_OR_TECH = re.compile(r"[A-Za-z_][A-Za-z0-9_./:\-+#@=<>()\[\] ]*")
RE_INLINE_TOKEN = re.compile(
    r"(\*\*[^*\n]+\*\*"              # bold
    r"|`[^`\n]+`"                    # inline code
    r"|\$[^$\n]+\$"                  # inline latex math
    r"|\[[^\]\n]+\]\([^)\n]+\)"      # markdown link
    r"|\*(?!\s)[^*\n]+?(?<!\s)\*)"   # italic
)
RE_IMAGE = re.compile(r"^!\[(.*)\]\(([^)]+)\)\s*$")
RE_MD_TABLE_SEP = re.compile(r"^\|[\s:\-\|]+\|\s*$")
RE_TABLE_CAPTION = re.compile(r"^\*\*(جدول\s+[^\s:]+):\s*(.+?)\*\*\s*$")
RE_FIGURE_CAPTION = re.compile(r"^\*\*(شكل\s+[^\s:]+):\s*(.+?)\*\*\s*$")


# ---------------------------------------------------------------------------
# XML Helpers
# ---------------------------------------------------------------------------
def normalize_theme_fonts(doc: Document) -> None:
    """Replace default Calibri/Cambria in word/theme/theme1.xml with Times New Roman (latin) and Arial (cs)."""
    for rel in list(doc.part.rels.values()) + list(doc.part.package.rels.values()):
        if "theme" in rel.reltype:
            theme_part = rel.target_part
            xml_str = theme_part.blob.decode("utf-8")
            # Replace major/minor latin fonts (Calibri, Cambria) -> Times New Roman
            xml_str = re.sub(
                r'(<a:latin\s+typeface=")[^"]*(")',
                r'\1Times New Roman\2',
                xml_str,
            )
            # Replace Arabic script font tags to Arial
            xml_str = re.sub(
                r'(<a:font\s+script="Arab"\s+typeface=")[^"]*(")',
                r'\1Arial\2',
                xml_str,
            )
            xml_str = re.sub(
                r'(<a:cs\s+typeface=")[^"]*(")',
                r'\1Arial\2',
                xml_str,
            )
            theme_part._blob = xml_str.encode("utf-8")

    # Also ensure linked Heading*Char & Macro styles don't leak Calibri/Cambria
    for st in doc.styles:
        try:
            rPr = st.element.find(qn("w:rPr"))
            if rPr is not None:
                rf = rPr.find(qn("w:rFonts"))
                if rf is not None:
                    if st.name.lower() in ("macro text", "macro text char"):
                        continue
                    for attr in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
                        if rf.get(qn(f"w:{attr}")) is not None:
                            del rf.attrib[qn(f"w:{attr}")]
                    rf.set(qn("w:ascii"), "Times New Roman")
                    rf.set(qn("w:hAnsi"), "Times New Roman")
                    rf.set(qn("w:cs"), "Arial")
                    rf.set(qn("w:eastAsia"), "Arial")
        except Exception:
            pass


def set_update_fields(doc: Document) -> None:
    normalize_theme_fonts(doc)
    settings = doc.settings.element
    for existing in settings.findall(qn("w:updateFields")):
        settings.remove(existing)
    uf = OxmlElement("w:updateFields")
    uf.set(qn("w:val"), "true")
    settings.append(uf)


def configure_a4_section(section, *, first_page_different: bool = False) -> None:
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(2.5)
    section.right_margin = Cm(3.0)  # Binding margin on the right (Arabic RTL)
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)
    section.different_first_page_header_footer = first_page_different

    sectPr = section._sectPr
    for tag in ("w:bidi",):
        for el in sectPr.findall(qn(tag)):
            sectPr.remove(el)
    sectPr.append(OxmlElement("w:bidi"))

    # Subtle page number in footer
    section.footer.is_linked_to_previous = False
    section.first_page_footer.is_linked_to_previous = False
    fp = section.footer.paragraphs[0]
    fp.text = ""
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(fp, bidi=False)
    add_field_run(fp, "PAGE", cached="1", font_latin="Times New Roman", size_pt=10, color="64748B")

    if first_page_different:
        ffp = section.first_page_footer.paragraphs[0]
        ffp.text = ""


def set_para_bidi(para, bidi: bool = True) -> None:
    pPr = para._p.get_or_add_pPr()
    for el in pPr.findall(qn("w:bidi")):
        pPr.remove(el)
    b = OxmlElement("w:bidi")
    b.set(qn("w:val"), "1" if bidi else "0")
    pPr.append(b)


def set_para_spacing(
    para,
    *,
    before_pt: float = 6,
    after_pt: float = 6,
    line_spacing: float = 1.5,
    keep_with_next: bool = False,
    keep_together: bool = False,
) -> None:
    pf = para.paragraph_format
    pf.space_before = Pt(before_pt)
    pf.space_after = Pt(after_pt)
    pf.line_spacing = line_spacing
    pf.keep_with_next = keep_with_next
    pf.keep_together = keep_together


def set_run_fonts(
    run,
    *,
    arabic_font: str = "Arial",
    latin_font: str = "Times New Roman",
    size_pt: float = 12,
    bold: bool = False,
    italic: bool = False,
    color_hex: Optional[str] = None,
    rtl: bool = True,
) -> None:
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size_pt)
    run.font.name = latin_font
    if color_hex:
        run.font.color.rgb = RGBColor.from_string(color_hex)

    rPr = run._r.get_or_add_rPr()

    # Fonts
    for el in rPr.findall(qn("w:rFonts")):
        rPr.remove(el)
    rFonts = OxmlElement("w:rFonts")
    rFonts.set(qn("w:ascii"), latin_font)
    rFonts.set(qn("w:hAnsi"), latin_font)
    rFonts.set(qn("w:cs"), arabic_font)
    rFonts.set(qn("w:eastAsia"), arabic_font)
    rPr.insert(0, rFonts)

    # Complex script size, bold, italic
    half_pts = str(int(round(size_pt * 2)))
    for tag in ("w:sz", "w:szCs"):
        for el in rPr.findall(qn(tag)):
            rPr.remove(el)
        el = OxmlElement(tag)
        el.set(qn("w:val"), half_pts)
        rPr.append(el)

    for tag, flag in (("w:bCs", bold), ("w:iCs", italic)):
        for el in rPr.findall(qn(tag)):
            rPr.remove(el)
        if flag:
            rPr.append(OxmlElement(tag))

    # RTL flag on run
    for el in rPr.findall(qn("w:rtl")):
        rPr.remove(el)
    if rtl:
        r_el = OxmlElement("w:rtl")
        r_el.set(qn("w:val"), "1")
        rPr.append(r_el)
    else:
        r_el = OxmlElement("w:rtl")
        r_el.set(qn("w:val"), "0")
        rPr.append(r_el)

    # Language hint
    for el in rPr.findall(qn("w:lang")):
        rPr.remove(el)
    lang = OxmlElement("w:lang")
    lang.set(qn("w:val"), "en-US")
    lang.set(qn("w:bidi"), "ar-YE")
    rPr.append(lang)


def set_cell_shading(cell, fill_hex: str) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    for el in tcPr.findall(qn("w:shd")):
        tcPr.remove(el)
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=80, bottom=80, left=100, right=100) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    for el in tcPr.findall(qn("w:tcMar")):
        tcPr.remove(el)
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'  <w:top w:w="{top}" w:type="dxa"/>'
        f'  <w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'  <w:left w:w="{left}" w:type="dxa"/>'
        f'  <w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)


def set_cell_borders(
    cell,
    *,
    top=None,
    bottom=None,
    left=None,
    right=None,
) -> None:
    """Each side: None or tuple (val, sz_eighths_pt, color_hex)."""
    tcPr = cell._tc.get_or_add_tcPr()
    for el in tcPr.findall(qn("w:tcBorders")):
        tcPr.remove(el)
    parts = []
    for side, spec in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        if spec is None:
            continue
        val, sz, color = spec
        parts.append(f'<w:{side} w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>')
    tcPr.append(parse_xml(f'<w:tcBorders {nsdecls("w")}>{"".join(parts)}</w:tcBorders>'))


def set_table_borders(table, color: str = COLOR_BORDER, sz: int = 4) -> None:
    tblPr = table._tbl.tblPr
    for el in tblPr.findall(qn("w:tblBorders")):
        tblPr.remove(el)
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'  <w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{COLOR_BORDER_LIGHT}"/>'
        f'  <w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{COLOR_BORDER_LIGHT}"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def set_table_rtl(table, rtl: bool = True) -> None:
    tblPr = table._tbl.tblPr
    for el in tblPr.findall(qn("w:bidiVisual")):
        tblPr.remove(el)
    if rtl:
        tblPr.append(OxmlElement("w:bidiVisual"))


def set_table_fixed_width(table, total_cm: float, col_widths_cm: List[float]) -> None:
    tblPr = table._tbl.tblPr
    for tag in ("w:tblW", "w:tblLayout"):
        for el in tblPr.findall(qn(tag)):
            tblPr.remove(el)
    tblW = OxmlElement("w:tblW")
    tblW.set(qn("w:w"), str(int(round(total_cm * 566.929))))
    tblW.set(qn("w:type"), "dxa")
    tblPr.append(tblW)

    tblLayout = OxmlElement("w:tblLayout")
    tblLayout.set(qn("w:type"), "fixed")
    tblPr.append(tblLayout)

    # Set tblGrid
    old_grid = table._tbl.find(qn("w:tblGrid"))
    if old_grid is not None:
        table._tbl.remove(old_grid)
    grid = OxmlElement("w:tblGrid")
    for w_cm in col_widths_cm:
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(int(round(w_cm * 566.929))))
        grid.append(gc)
    tblPr.addnext(grid)

    for row in table.rows:
        for i, w_cm in enumerate(col_widths_cm):
            if i < len(row.cells):
                tcPr = row.cells[i]._tc.get_or_add_tcPr()
                for el in tcPr.findall(qn("w:tcW")):
                    tcPr.remove(el)
                tcW = OxmlElement("w:tcW")
                tcW.set(qn("w:w"), str(int(round(w_cm * 566.929))))
                tcW.set(qn("w:type"), "dxa")
                tcPr.append(tcW)


def set_row_header(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    for el in trPr.findall(qn("w:tblHeader")):
        trPr.remove(el)
    trPr.append(OxmlElement("w:tblHeader"))


def set_row_cant_split(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    for el in trPr.findall(qn("w:cantSplit")):
        trPr.remove(el)
    trPr.append(OxmlElement("w:cantSplit"))


def add_field_run(
    para,
    instr_text: str,
    *,
    cached: str = "",
    font_arabic: str = "Arial",
    font_latin: str = "Times New Roman",
    size_pt: float = 10,
    bold: bool = False,
    color: Optional[str] = None,
    rtl: bool = False,
) -> None:
    r_begin = para.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    r_begin._r.append(fld_begin)
    set_run_fonts(r_begin, arabic_font=font_arabic, latin_font=font_latin, size_pt=size_pt, bold=bold, color_hex=color, rtl=rtl)

    r_instr = para.add_run()
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {instr_text} "
    r_instr._r.append(instr)
    set_run_fonts(r_instr, arabic_font=font_arabic, latin_font=font_latin, size_pt=size_pt, bold=bold, color_hex=color, rtl=False)

    r_sep = para.add_run()
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    r_sep._r.append(fld_sep)
    set_run_fonts(r_sep, arabic_font=font_arabic, latin_font=font_latin, size_pt=size_pt, bold=bold, color_hex=color, rtl=rtl)

    if cached:
        r_val = para.add_run(cached)
        set_run_fonts(r_val, arabic_font=font_arabic, latin_font=font_latin, size_pt=size_pt, bold=bold, color_hex=color, rtl=False)

    r_end = para.add_run()
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    r_end._r.append(fld_end)
    set_run_fonts(r_end, arabic_font=font_arabic, latin_font=font_latin, size_pt=size_pt, bold=bold, color_hex=color, rtl=rtl)


# ---------------------------------------------------------------------------
# Style Setup
# ---------------------------------------------------------------------------
def configure_base_styles(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    rPr = normal.element.get_or_add_rPr()
    for el in rPr.findall(qn("w:rFonts")):
        rPr.remove(el)
    rFonts = OxmlElement("w:rFonts")
    rFonts.set(qn("w:ascii"), "Times New Roman")
    rFonts.set(qn("w:hAnsi"), "Times New Roman")
    rFonts.set(qn("w:cs"), "Arial")
    rFonts.set(qn("w:eastAsia"), "Arial")
    rPr.insert(0, rFonts)

    heading_specs = [
        ("Heading 1", 16, True,  12, 8, COLOR_PRIMARY_DARK, 0),
        ("Heading 2", 14, True,  12, 6, COLOR_PRIMARY,      1),
        ("Heading 3", 12, True,  10, 4, "1E293B",           2),
        ("Heading 4", 12, True,   8, 4, "334155",           3),
    ]
    for name, sz, bold, sb, sa, col, outline_lvl in heading_specs:
        st = doc.styles[name]
        st.font.name = "Times New Roman"
        st.font.size = Pt(sz)
        st.font.bold = bold
        st.font.color.rgb = RGBColor.from_string(col)
        st.paragraph_format.space_before = Pt(sb)
        st.paragraph_format.space_after = Pt(sa)
        st.paragraph_format.line_spacing = 1.3
        st.paragraph_format.keep_with_next = True

        st_rPr = st.element.get_or_add_rPr()
        for el in st_rPr.findall(qn("w:rFonts")):
            st_rPr.remove(el)
        rf = OxmlElement("w:rFonts")
        rf.set(qn("w:ascii"), "Times New Roman")
        rf.set(qn("w:hAnsi"), "Times New Roman")
        rf.set(qn("w:cs"), "Arial")
        rf.set(qn("w:eastAsia"), "Arial")
        st_rPr.insert(0, rf)

        hp = str(sz * 2)
        for tag in ("w:sz", "w:szCs"):
            for el in st_rPr.findall(qn(tag)):
                st_rPr.remove(el)
            e = OxmlElement(tag)
            e.set(qn("w:val"), hp)
            st_rPr.append(e)
        if bold and st_rPr.find(qn("w:bCs")) is None:
            st_rPr.append(OxmlElement("w:bCs"))

        pPr = st.element.get_or_add_pPr()
        for el in pPr.findall(qn("w:outlineLvl")):
            pPr.remove(el)
        ol = OxmlElement("w:outlineLvl")
        ol.set(qn("w:val"), str(outline_lvl))
        pPr.append(ol)
        for el in pPr.findall(qn("w:bidi")):
            pPr.remove(el)
        bd = OxmlElement("w:bidi")
        bd.set(qn("w:val"), "1")
        pPr.append(bd)

    if "Caption" in doc.styles:
        cap = doc.styles["Caption"]
        cap.font.name = "Times New Roman"
        cap.font.size = Pt(10)
        cap.font.bold = True
        cap.font.italic = False
        cap.font.color.rgb = RGBColor.from_string("1E293B")


# ---------------------------------------------------------------------------
# Math & Inline Text Rendering
# ---------------------------------------------------------------------------
def latex_to_unicode(expr: str) -> str:
    s = expr.strip().strip("$").strip()
    replacements = [
        (r"\text{TotalWeightedScore}", "TotalWeightedScore"),
        (r"\text{StandardScore}_s", "StandardScoreₛ"),
        (r"\text{StandardWeight}_s", "StandardWeightₛ"),
        (r"\text{score}_i", "scoreᵢ"),
        (r"\text{weight}_i", "weightᵢ"),
        (r"\text{Raw}_{\text{std}}", "Raw_std"),
        (r"\text{Pct}_{\text{std}}", "Pct_std"),
        (r"\text{std\_weight}", "std_weight"),
        (r"\text{Score}_{\text{total}}", "Score_total"),
        (r"\sum_{\text{std}=1}^{7}", "Σ(std=1→7)"),
        (r"\sum_{s=1}^{7}", "Σ(s=1→7)"),
        (r"\sum_{i \in s}", "Σ(i∈s)"),
        (r"\sum", "Σ"),
        (r"\times", "×"),
        (r"\div", "÷"),
        (r"\in", "∈"),
        (r"\left(", "("),
        (r"\right)", ")"),
        (r"\{", "{"),
        (r"\}", "}"),
        (r"\_", "_"),
    ]
    for old, new in replacements:
        s = s.replace(old, new)
    # Convert simple \frac{a}{b} -> (a) / (b)
    for _ in range(4):
        m = re.search(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", s)
        if not m:
            break
        s = s[:m.start()] + f"({m.group(1)}) / ({m.group(2)})" + s[m.end():]
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = s.replace("w_i", "wᵢ")
    return re.sub(r"\s+", " ", s).strip()


def split_bidi_segments(text: str) -> List[Tuple[str, bool]]:
    """Split a plain string into (segment, is_rtl) chunks so ASCII/snake_case tokens stay LTR."""
    if not RE_ARABIC.search(text):
        return [(text, False)]

    parts: List[Tuple[str, bool]] = []
    pos = 0
    for m in re.finditer(r"[A-Za-z][A-Za-z0-9_./:\-+#@=<>]*(?:\s+[A-Za-z0-9_./:\-+#@=<>]+)*", text):
        if m.start() > pos:
            parts.append((text[pos:m.start()], True))
        seg = m.group(0)
        parts.append((seg, False))
        pos = m.end()
    if pos < len(text):
        parts.append((text[pos:], True))
    return parts


def emit_text_with_bidi(
    para,
    text: str,
    *,
    size_pt: float,
    bold: bool = False,
    italic: bool = False,
    color_hex: Optional[str] = None,
    latin_font: str = "Times New Roman",
    force_ltr: bool = False,
) -> None:
    if not text:
        return
    if force_ltr:
        r = para.add_run(text)
        set_run_fonts(
            r,
            arabic_font="Arial",
            latin_font=latin_font,
            size_pt=size_pt,
            bold=bold,
            italic=italic,
            color_hex=color_hex,
            rtl=False,
        )
        return
    for seg, is_rtl in split_bidi_segments(text):
        # Isolate Latin/identifier segments inside mixed RTL paragraphs so Word/PDF never flip order
        out_seg = (f"{LRE}{seg}{PDF_CHAR}" if (not is_rtl and re.search(r"[\-/_.0-9:]", seg) and len(seg.strip()) > 1) else seg)
        r = para.add_run(out_seg)
        set_run_fonts(
            r,
            arabic_font="Arial",
            latin_font=latin_font,
            size_pt=size_pt,
            bold=bold,
            italic=italic,
            color_hex=color_hex,
            rtl=is_rtl,
        )


def add_inline_markdown(
    para,
    text: str,
    *,
    size_pt: float = 12,
    base_bold: bool = False,
    base_italic: bool = False,
    color_hex: Optional[str] = None,
    code_size_pt: Optional[float] = None,
    force_ltr: bool = False,
) -> None:
    csize = code_size_pt if code_size_pt is not None else max(8.0, size_pt - 1.5)
    pos = 0
    for m in RE_INLINE_TOKEN.finditer(text):
        if m.start() > pos:
            emit_text_with_bidi(
                para,
                text[pos:m.start()],
                size_pt=size_pt,
                bold=base_bold,
                italic=base_italic,
                color_hex=color_hex,
                force_ltr=force_ltr,
            )
        tok = m.group(0)
        if tok.startswith("**") and tok.endswith("**"):
            inner = tok[2:-2]
            add_inline_markdown(
                para,
                inner,
                size_pt=size_pt,
                base_bold=True,
                base_italic=base_italic,
                color_hex=color_hex,
                code_size_pt=csize,
                force_ltr=force_ltr,
            )
        elif tok.startswith("`") and tok.endswith("`"):
            inner = tok[1:-1]
            # Keep Arabic inline code as Arial, technical identifiers as Times New Roman LTR (Consolas strictly for multi-line code blocks)
            is_ar = bool(RE_ARABIC.search(inner)) and not re.search(r"[A-Za-z_]", inner)
            display_inner = inner if (is_ar or force_ltr) else f"{LRE}{inner}{PDF_CHAR}"
            r = para.add_run(display_inner)
            set_run_fonts(
                r,
                arabic_font="Arial",
                latin_font="Times New Roman",
                size_pt=size_pt,
                bold=base_bold,
                italic=False,
                color_hex=color_hex or "000000",
                rtl=is_ar and not force_ltr,
            )
        elif tok.startswith("$") and tok.endswith("$"):
            math_text = latex_to_unicode(tok)
            r = para.add_run(math_text)
            set_run_fonts(
                r,
                arabic_font="Arial",
                latin_font="Times New Roman",
                size_pt=size_pt,
                bold=base_bold,
                italic=True,
                color_hex=color_hex,
                rtl=False,
            )
        elif tok.startswith("["):
            lm = re.match(r"^\[([^\]]+)\]\(([^)]+)\)$", tok)
            if lm:
                label = lm.group(1)
                add_inline_markdown(
                    para,
                    label,
                    size_pt=size_pt,
                    base_bold=base_bold,
                    base_italic=base_italic,
                    color_hex=color_hex or COLOR_PRIMARY,
                    code_size_pt=csize,
                    force_ltr=force_ltr,
                )
        elif tok.startswith("*") and tok.endswith("*"):
            inner = tok[1:-1]
            add_inline_markdown(
                para,
                inner,
                size_pt=size_pt,
                base_bold=base_bold,
                base_italic=True,
                color_hex=color_hex,
                code_size_pt=csize,
                force_ltr=force_ltr,
            )
        pos = m.end()
    if pos < len(text):
        emit_text_with_bidi(
            para,
            text[pos:],
            size_pt=size_pt,
            bold=base_bold,
            italic=base_italic,
            color_hex=color_hex,
            force_ltr=force_ltr,
        )


def strip_md_inline(s: str) -> str:
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    return s.strip()


# ---------------------------------------------------------------------------
# Component Builders
# ---------------------------------------------------------------------------
def add_chapter_cover_page(
    doc: Document,
    chapter_en: str,
    title_ar: str,
    subtitle_en: str = "",
    *,
    reuse_current_section: bool = False,
) -> None:
    if reuse_current_section:
        sec = doc.sections[0]
        configure_a4_section(sec, first_page_different=True)
    else:
        sec = doc.add_section(WD_SECTION.NEW_PAGE)
        configure_a4_section(sec, first_page_different=True)

    # Vertical centering spacer (clean academic cover — no decorative ━━━ lines)
    sp = doc.add_paragraph()
    set_para_spacing(sp, before_pt=200, after_pt=0, line_spacing=1.0)
    set_para_bidi(sp, False)

    # "Chapter X" Times New Roman 36pt Bold Italic
    p_en = doc.add_paragraph()
    p_en.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(p_en, bidi=False)
    set_para_spacing(p_en, before_pt=0, after_pt=18, line_spacing=1.15)
    r_en = p_en.add_run(chapter_en)
    set_run_fonts(
        r_en,
        arabic_font="Arial",
        latin_font="Times New Roman",
        size_pt=36,
        bold=True,
        italic=True,
        color_hex=COLOR_PRIMARY_DARK,
        rtl=False,
    )

    # Arabic Chapter Title (Heading 1 for TOC, 36pt Bold)
    p_ar = doc.add_paragraph(style="Heading 1")
    p_ar.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(p_ar, bidi=True)
    set_para_spacing(p_ar, before_pt=6, after_pt=16, line_spacing=1.25, keep_with_next=False)
    r_ar = p_ar.add_run(title_ar)
    set_run_fonts(
        r_ar,
        arabic_font="Arial",
        latin_font="Times New Roman",
        size_pt=36,
        bold=True,
        italic=False,
        color_hex=COLOR_PRIMARY_DARK,
        rtl=True,
    )

    if subtitle_en:
        p_sub = doc.add_paragraph()
        p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_sub, bidi=False)
        set_para_spacing(p_sub, before_pt=6, after_pt=0, line_spacing=1.2)
        r_sub = p_sub.add_run(subtitle_en)
        set_run_fonts(
            r_sub,
            arabic_font="Arial",
            latin_font="Times New Roman",
            size_pt=16,
            bold=False,
            italic=True,
            color_hex="475569",
            rtl=False,
        )

    doc.add_page_break()


def add_caption_paragraph(doc: Document, kind: str, title_text: str, *, keep_with_next: bool) -> None:
    """kind is 'جدول' or 'شكل'. Uses per-section prefix (LTR for numeric like '4-') and SEQ reset (\r 1)."""
    seq_counters[kind] += 1
    num = seq_counters[kind]
    is_first = num == 1
    prefix = current_section_prefix
    if prefix:
        section_caption_log.setdefault(prefix, {"جدول": [], "شكل": []})[kind].append(f"{prefix}-{num}")

    if kind == "جدول":
        stats["captions_table"] += 1
    else:
        stats["captions_figure"] += 1

    clean_title = strip_md_inline(title_text).strip()
    p = doc.add_paragraph(style="Caption")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(p, bidi=True)
    set_para_spacing(
        p,
        before_pt=8 if kind == "جدول" else 4,
        after_pt=4 if kind == "جدول" else 10,
        line_spacing=1.2,
        keep_with_next=keep_with_next,
    )

    r_lbl = p.add_run(f"{kind} ")
    set_run_fonts(r_lbl, size_pt=10, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=True)

    if prefix:
        is_arabic_prefix = bool(RE_ARABIC.search(prefix))
        if not is_arabic_prefix:
            r_lre = p.add_run(LRE)
            set_run_fonts(r_lre, size_pt=10, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=False)
        r_pref = p.add_run(f"{prefix}-")
        set_run_fonts(
            r_pref,
            arabic_font="Arial",
            latin_font="Times New Roman",
            size_pt=10,
            bold=True,
            color_hex=COLOR_PRIMARY_DARK,
            rtl=is_arabic_prefix,
        )

    seq_instr = f"SEQ {kind} \\* ARABIC \\r 1" if is_first else f"SEQ {kind} \\* ARABIC"
    add_field_run(
        p,
        seq_instr,
        cached=str(num),
        size_pt=10,
        bold=True,
        color=COLOR_PRIMARY_DARK,
        rtl=False,
    )
    if prefix and not bool(RE_ARABIC.search(prefix)):
        r_pdf = p.add_run(PDF_CHAR)
        set_run_fonts(r_pdf, size_pt=10, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=False)

    r_sep = p.add_run(": ")
    set_run_fonts(r_sep, size_pt=10, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=True)

    add_inline_markdown(p, clean_title, size_pt=10, base_bold=True, color_hex="1E293B")


def add_heading_para(doc: Document, level: int, raw_text: str) -> None:
    style_name = {1: "Heading 1", 2: "Heading 2", 3: "Heading 3", 4: "Heading 4"}.get(level, "Heading 3")
    size_pt = {1: 16, 2: 14, 3: 12, 4: 12}.get(level, 12)
    color = {1: COLOR_PRIMARY_DARK, 2: COLOR_PRIMARY, 3: "1E293B", 4: "334155"}.get(level, "1E293B")

    is_english_only = not RE_ARABIC.search(strip_md_inline(raw_text))
    p = doc.add_paragraph(style=style_name)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT if is_english_only else WD_ALIGN_PARAGRAPH.RIGHT
    set_para_bidi(p, bidi=not is_english_only)
    set_para_spacing(
        p,
        before_pt=12 if level <= 2 else 9,
        after_pt=6 if level <= 2 else 4,
        line_spacing=1.3,
        keep_with_next=True,
    )
    add_inline_markdown(
        p,
        raw_text.strip(),
        size_pt=size_pt,
        base_bold=True,
        color_hex=color,
        code_size_pt=max(9.5, size_pt - 2),
        force_ltr=is_english_only,
    )


def add_body_para(doc: Document, raw_text: str, *, force_ltr: bool = False, hanging_indent_cm: float = 0.0) -> None:
    p = doc.add_paragraph()
    is_ltr = force_ltr or (not RE_ARABIC.search(strip_md_inline(raw_text)) and len(raw_text) > 25)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    set_para_bidi(p, bidi=not is_ltr)
    set_para_spacing(p, before_pt=6, after_pt=6, line_spacing=1.5)
    if hanging_indent_cm > 0:
        p.paragraph_format.left_indent = Cm(hanging_indent_cm)
        p.paragraph_format.first_line_indent = Cm(-hanging_indent_cm)
    add_inline_markdown(p, raw_text.strip(), size_pt=12, force_ltr=is_ltr)


def add_list_item(doc: Document, text: str, *, bullet: bool = True, marker: str = "•", indent_level: int = 0) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    set_para_bidi(p, bidi=True)
    set_para_spacing(p, before_pt=2, after_pt=4, line_spacing=1.45)

    pPr = p._p.get_or_add_pPr()
    ind = OxmlElement("w:ind")
    start_dxa = int((0.7 + indent_level * 0.6) * 566.929)
    ind.set(qn("w:start"), str(start_dxa))
    ind.set(qn("w:hanging"), str(int(0.45 * 566.929)))
    pPr.append(ind)

    r_mk = p.add_run(f"{marker} " if bullet else f"{marker} ")
    set_run_fonts(r_mk, size_pt=11.5, bold=not bullet, color_hex=COLOR_PRIMARY, rtl=True)
    add_inline_markdown(p, text.strip(), size_pt=12)


def add_callout_box(doc: Document, kind: str, lines: List[str]) -> None:
    stats["callouts"] += 1
    label, accent, bg = CALLOUT_STYLES.get(kind.upper(), CALLOUT_STYLES["NOTE"])
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_rtl(table, True)
    set_table_fixed_width(table, USABLE_WIDTH_CM, [USABLE_WIDTH_CM])

    row = table.rows[0]
    set_row_cant_split(row)
    cell = row.cells[0]
    set_cell_shading(cell, bg)
    set_cell_margins(cell, top=110, bottom=110, left=160, right=180)
    set_cell_borders(
        cell,
        top=("single", 4, COLOR_BORDER_LIGHT),
        bottom=("single", 4, COLOR_BORDER_LIGHT),
        left=("single", 4, COLOR_BORDER_LIGHT),
        right=("single", 24, accent),
    )

    clean_lines = [l.strip() for l in lines if l.strip()]
    p0 = cell.paragraphs[0]
    p0.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    set_para_bidi(p0, bidi=True)
    set_para_spacing(p0, before_pt=0, after_pt=3, line_spacing=1.35)
    r_lbl = p0.add_run(f"{label}:")
    set_run_fonts(r_lbl, size_pt=11, bold=True, color_hex=accent, rtl=True)

    for ln in clean_lines:
        p = cell.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        set_para_bidi(p, bidi=True)
        set_para_spacing(p, before_pt=1.5, after_pt=2.5, line_spacing=1.4)
        if ln.startswith("- ") or ln.startswith("* "):
            r_bul = p.add_run("• ")
            set_run_fonts(r_bul, size_pt=10.5, bold=True, color_hex=accent, rtl=True)
            add_inline_markdown(p, ln[2:].strip(), size_pt=10.5, color_hex="1E293B")
        else:
            add_inline_markdown(p, ln, size_pt=10.5, color_hex="1E293B")

    sp = doc.add_paragraph()
    set_para_spacing(sp, before_pt=0, after_pt=4, line_spacing=1.0)


def add_code_block(doc: Document, code_lines: List[str], lang: str = "") -> None:
    stats["code_blocks"] += 1
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_rtl(table, False)
    set_table_fixed_width(table, USABLE_WIDTH_CM, [USABLE_WIDTH_CM])

    row = table.rows[0]
    if len(code_lines) <= 40:
        set_row_cant_split(row)
    cell = row.cells[0]
    set_cell_shading(cell, COLOR_CODE_BG)
    set_cell_margins(cell, top=100, bottom=100, left=150, right=150)
    set_cell_borders(
        cell,
        top=("single", 6, COLOR_BORDER_LIGHT),
        bottom=("single", 6, COLOR_BORDER_LIGHT),
        left=("single", 18, COLOR_PRIMARY),
        right=("single", 6, COLOR_BORDER_LIGHT),
    )

    if lang:
        p_lang = cell.paragraphs[0]
        p_lang.alignment = WD_ALIGN_PARAGRAPH.LEFT
        set_para_bidi(p_lang, bidi=False)
        set_para_spacing(p_lang, before_pt=0, after_pt=3, line_spacing=1.0)
        rl = p_lang.add_run(lang.upper())
        set_run_fonts(rl, latin_font="Consolas", arabic_font="Arial", size_pt=7.5, bold=True, color_hex="64748B", rtl=False)
        first_p = cell.add_paragraph()
    else:
        first_p = cell.paragraphs[0]

    for idx, line in enumerate(code_lines):
        p = first_p if idx == 0 else cell.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        set_para_bidi(p, bidi=False)
        set_para_spacing(p, before_pt=0, after_pt=0, line_spacing=1.15)
        r = p.add_run(line if line != "" else " ")
        set_run_fonts(r, latin_font="Consolas", arabic_font="Arial", size_pt=8.5, color_hex="0F172A", rtl=False)

    sp = doc.add_paragraph()
    set_para_spacing(sp, before_pt=0, after_pt=4, line_spacing=1.0)


def add_equation_box(doc: Document, raw_latex: str) -> None:
    expr = latex_to_unicode(raw_latex)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(p, bidi=False)
    set_para_spacing(p, before_pt=8, after_pt=8, line_spacing=1.3)
    pPr = p._p.get_or_add_pPr()
    pPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="F5F5F5"/>'))
    pPr.append(
        parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            f'  <w:top w:val="single" w:sz="4" w:space="6" w:color="A6A6A6"/>'
            f'  <w:bottom w:val="single" w:sz="4" w:space="6" w:color="A6A6A6"/>'
            f'</w:pBdr>'
        )
    )
    r = p.add_run(expr)
    set_run_fonts(r, latin_font="Times New Roman", arabic_font="Arial", size_pt=11.5, bold=True, italic=True, color_hex=COLOR_PRIMARY_DARK, rtl=False)


def parse_md_table_row(line: str) -> List[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def compute_col_widths(rows: List[List[str]], total_cm: float) -> List[float]:
    ncols = len(rows[0])
    weights = [1.0] * ncols
    for c in range(ncols):
        header_len = len(strip_md_inline(rows[0][c]))
        sample_lens = [len(strip_md_inline(r[c])) for r in rows[1:25] if c < len(r)]
        avg_len = (sum(sample_lens) / len(sample_lens)) if sample_lens else header_len
        max_len = max([header_len] + sample_lens) if sample_lens else header_len
        # Very compact single-token columns (like # or status badge)
        if max_len <= 4 and header_len <= 5:
            weights[c] = 0.75
        else:
            effective = min(58.0, max(6.0, 0.55 * avg_len + 0.45 * max_len))
            weights[c] = effective ** 0.72
    total_w = sum(weights) or 1.0
    widths = [round((w / total_w) * total_cm, 2) for w in weights]
    # Enforce minimum readable column width (1.0cm for narrow #, 1.4cm otherwise)
    for i in range(ncols):
        min_w = 0.9 if (len(strip_md_inline(rows[0][i])) <= 3) else 1.4
        if widths[i] < min_w:
            widths[i] = min_w
    scale = total_cm / sum(widths)
    widths = [round(w * scale, 2) for w in widths]
    widths[-1] = round(total_cm - sum(widths[:-1]), 2)
    return widths


def is_pure_technical_cell(text: str) -> bool:
    plain = strip_md_inline(text).strip()
    if not plain:
        return False
    return not RE_ARABIC.search(plain)


def add_styled_table(
    doc: Document,
    rows: List[List[str]],
    *,
    caption_title: Optional[str] = None,
    compact_appendix: bool = False,
) -> None:
    if not rows:
        return
    stats["tables"] += 1
    ncols = len(rows[0])
    normalized = [r + [""] * (ncols - len(r)) if len(r) < ncols else r[:ncols] for r in rows]

    if caption_title:
        add_caption_paragraph(doc, "جدول", caption_title, keep_with_next=True)

    table = doc.add_table(rows=len(normalized), cols=ncols)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_rtl(table, True)
    set_table_borders(table, COLOR_BORDER, sz=4)
    col_widths = compute_col_widths(normalized, USABLE_WIDTH_CM)
    set_table_fixed_width(table, USABLE_WIDTH_CM, col_widths)

    if compact_appendix:
        hdr_sz, body_sz, pad_v, pad_h = 8.5, 8.5, 55, 70
    elif ncols >= 6:
        hdr_sz, body_sz, pad_v, pad_h = 8.5, 8.5, 55, 65
    elif ncols == 5:
        hdr_sz, body_sz, pad_v, pad_h = 9.0, 9.0, 65, 75
    else:
        hdr_sz, body_sz, pad_v, pad_h = 9.5, 9.5, 70, 90

    for r_idx, r_data in enumerate(normalized):
        row = table.rows[r_idx]
        set_row_cant_split(row)
        is_hdr = r_idx == 0
        if is_hdr:
            set_row_header(row)

        for c_idx, cell_text in enumerate(r_data):
            cell = row.cells[c_idx]
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell, top=pad_v, bottom=pad_v, left=pad_h, right=pad_h)
            if is_hdr:
                set_cell_shading(cell, COLOR_HEADER_BG)
            elif r_idx % 2 == 0:
                set_cell_shading(cell, COLOR_ZEBRA_BG)

            p = cell.paragraphs[0]
            tech_only = is_pure_technical_cell(cell_text) and not is_hdr
            if is_hdr:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                set_para_bidi(p, bidi=True)
            elif tech_only:
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                set_para_bidi(p, bidi=False)
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                set_para_bidi(p, bidi=True)

            set_para_spacing(p, before_pt=1.5, after_pt=1.5, line_spacing=1.18, keep_with_next=is_hdr)
            add_inline_markdown(
                p,
                cell_text,
                size_pt=hdr_sz if is_hdr else body_sz,
                base_bold=is_hdr,
                color_hex=COLOR_PRIMARY_DARK if is_hdr else "0F172A",
                code_size_pt=max(7.5, (hdr_sz if is_hdr else body_sz) - 0.5),
                force_ltr=tech_only,
            )

    sp = doc.add_paragraph()
    set_para_spacing(sp, before_pt=0, after_pt=4, line_spacing=1.0)


def add_figure_block(doc: Document, img_path: Path, caption_title: str) -> None:
    if img_path.is_file():
        stats["images_embedded"] += 1
        with Image.open(img_path) as im:
            w_px, h_px = im.size
        ratio = h_px / float(w_px) if w_px else 0.625
        target_w_cm = USABLE_WIDTH_CM
        target_h_cm = target_w_cm * ratio
        if target_h_cm > MAX_IMG_HEIGHT_CM:
            target_h_cm = MAX_IMG_HEIGHT_CM
            target_w_cm = target_h_cm / ratio

        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_img, bidi=False)
        set_para_spacing(p_img, before_pt=8, after_pt=3, line_spacing=1.0, keep_with_next=True)
        run = p_img.add_run()
        run.add_picture(str(img_path), width=Cm(target_w_cm))
        # Subtle border around screenshots for clean white-page framing
        add_caption_paragraph(doc, "شكل", caption_title, keep_with_next=False)
    else:
        stats["images_missing"].append(str(img_path))
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_rtl(table, True)
        set_table_fixed_width(table, USABLE_WIDTH_CM, [USABLE_WIDTH_CM])
        set_row_cant_split(table.rows[0])
        cell = table.rows[0].cells[0]
        set_cell_shading(cell, COLOR_PLACEHOLDER_BG)
        set_cell_margins(cell, top=220, bottom=220, left=160, right=160)
        set_cell_borders(
            cell,
            top=("dashed", 8, COLOR_BORDER),
            bottom=("dashed", 8, COLOR_BORDER),
            left=("dashed", 8, COLOR_BORDER),
            right=("dashed", 8, COLOR_BORDER),
        )
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p, bidi=True)
        set_para_spacing(p, before_pt=0, after_pt=0, line_spacing=1.3, keep_with_next=True)
        r = p.add_run(f"[موضع صورة / مخطط غير متوفر حالياً: {img_path.name}]")
        set_run_fonts(r, size_pt=10.5, bold=True, color_hex="64748B", rtl=True)
        add_caption_paragraph(doc, "شكل", caption_title, keep_with_next=False)


# ---------------------------------------------------------------------------
# Markdown Stream Renderer
# ---------------------------------------------------------------------------
def clean_caption_label(raw_label_and_title: str) -> str:
    """Strip 'شكل 5-1: ' or 'جدول 4-2: ' prefix because SEQ caption prepends 'شكل N:'."""
    s = raw_label_and_title.strip()
    s = re.sub(r"^(شكل|جدول)\s+[\u0621-\u064A0-9\-]+\s*:\s*", "", s)
    return s.strip()


def render_markdown_lines(
    doc: Document,
    lines: List[str],
    base_dir: Path,
    *,
    skip_first_h1: bool = False,
    compact_appendix: bool = False,
    force_ltr_section: bool = False,
    references_mode: bool = False,
) -> None:
    i = 0
    n = len(lines)
    pending_table_caption: Optional[str] = None
    first_h1_skipped = False

    while i < n:
        raw = lines[i].rstrip("\r\n")
        s = raw.strip()

        # Skip empty lines and horizontal rules
        if not s or s == "---" or s == "***":
            i += 1
            continue

        # Skip residual screenshot placeholder blockquotes just in case
        if s.startswith("> **[موضع لقطة الشاشة"):
            i += 1
            continue

        # Code block
        if s.startswith("```"):
            lang = s[3:].strip()
            code_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i].rstrip("\r\n"))
                i += 1
            i += 1  # consume closing ```
            add_code_block(doc, code_lines, lang)
            continue

        # Display math $$ ... $$
        if s.startswith("$$"):
            if s.endswith("$$") and len(s) > 4:
                add_equation_box(doc, s)
                i += 1
                continue
            eq_lines = [s]
            i += 1
            while i < n:
                eq_lines.append(lines[i].strip())
                if lines[i].strip().endswith("$$"):
                    i += 1
                    break
                i += 1
            add_equation_box(doc, " ".join(eq_lines))
            continue

        # Alert/Callout blockquote > [!NOTE] ... or regular blockquote
        if s.startswith(">"):
            bq_lines = []
            while i < n and lines[i].strip().startswith(">"):
                bq_lines.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            first_bq = bq_lines[0].strip() if bq_lines else ""
            cm = re.match(r"^\[!(NOTE|IMPORTANT|TIP|WARNING|CAUTION)\]\s*(.*)$", first_bq, re.IGNORECASE)
            if cm:
                kind = cm.group(1).upper()
                rest = [cm.group(2)] + bq_lines[1:] if cm.group(2) else bq_lines[1:]
                add_callout_box(doc, kind, rest)
            else:
                add_callout_box(doc, "NOTE", bq_lines)
            continue

        # Table caption line immediately before table
        mtc = RE_TABLE_CAPTION.match(s)
        if mtc:
            pending_table_caption = mtc.group(2).strip()
            i += 1
            continue

        # Image line ![alt](relpath)
        mim = RE_IMAGE.match(s)
        if mim:
            alt_text = mim.group(1).strip()
            rel_path = mim.group(2).strip()
            # Resolve relative path
            if rel_path.startswith("file:///"):
                img_path = Path(rel_path.replace("file:///", ""))
            else:
                img_path = (base_dir / rel_path).resolve()

            caption_text = clean_caption_label(alt_text) or img_path.stem
            # If the next non-empty line is a standalone **شكل ...:** caption, prefer it & skip duplicate
            j = i + 1
            while j < n and not lines[j].strip():
                j += 1
            if j < n:
                mfc = RE_FIGURE_CAPTION.match(lines[j].strip())
                if mfc:
                    caption_text = mfc.group(2).strip()
                    i = j  # skip duplicate caption line after image
            add_figure_block(doc, img_path, caption_text)
            i += 1
            continue

        # Standalone figure caption without image
        mfc_only = RE_FIGURE_CAPTION.match(s)
        if mfc_only:
            add_caption_paragraph(doc, "شكل", mfc_only.group(2).strip(), keep_with_next=False)
            i += 1
            continue

        # Markdown Table
        if s.startswith("|") and i + 1 < n and RE_MD_TABLE_SEP.match(lines[i + 1].strip()):
            header_row = parse_md_table_row(s)
            table_rows = [header_row]
            i += 2  # skip header + separator
            while i < n and lines[i].strip().startswith("|"):
                if not RE_MD_TABLE_SEP.match(lines[i].strip()):
                    table_rows.append(parse_md_table_row(lines[i].strip()))
                i += 1
            add_styled_table(
                doc,
                table_rows,
                caption_title=pending_table_caption,
                compact_appendix=compact_appendix,
            )
            pending_table_caption = None
            continue

        # Headings
        hm = re.match(r"^(#{1,4})\s+(.+)$", s)
        if hm:
            lvl = len(hm.group(1))
            htext = hm.group(2).strip()
            if lvl == 1 and skip_first_h1 and not first_h1_skipped:
                first_h1_skipped = True
                i += 1
                continue
            add_heading_para(doc, lvl, htext)
            i += 1
            continue

        # Unordered list
        ul = re.match(r"^(\s*)[*\-•]\s+(.+)$", raw)
        if ul:
            indent_lvl = len(ul.group(1)) // 2
            add_list_item(doc, ul.group(2), bullet=True, marker="•", indent_level=indent_lvl)
            i += 1
            continue

        # Ordered list
        ol = re.match(r"^(\s*)(\d+)\.\s+(.+)$", raw)
        if ol:
            indent_lvl = len(ol.group(1)) // 2
            add_list_item(doc, ol.group(3), bullet=False, marker=f"{ol.group(2)}.", indent_level=indent_lvl)
            i += 1
            continue

        # IEEE Reference entry: [1] ...
        if references_mode and re.match(r"^\[\d+\]\s+", s):
            is_ar_ref = bool(RE_ARABIC.search(s))
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar_ref else WD_ALIGN_PARAGRAPH.LEFT
            set_para_bidi(p, bidi=is_ar_ref)
            set_para_spacing(p, before_pt=2, after_pt=4, line_spacing=1.35)
            pPr = p._p.get_or_add_pPr()
            ind = OxmlElement("w:ind")
            ind.set(qn("w:start"), str(int(0.85 * 566.929)))
            ind.set(qn("w:hanging"), str(int(0.85 * 566.929)))
            pPr.append(ind)
            add_inline_markdown(p, s, size_pt=10.5, force_ltr=not is_ar_ref)
            i += 1
            continue

        # Regular paragraph
        if pending_table_caption:
            add_caption_paragraph(doc, "جدول", pending_table_caption, keep_with_next=False)
            pending_table_caption = None
        add_body_para(doc, s, force_ltr=force_ltr_section)
        i += 1


# ---------------------------------------------------------------------------
# TOC / LOT / LOF Placeholder Pages
# ---------------------------------------------------------------------------
def add_toc_page(doc: Document, title_ar: str, field_instr: str, hint_text: str) -> None:
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_para_bidi(p_title, bidi=True)
    set_para_spacing(p_title, before_pt=6, after_pt=14, line_spacing=1.3, keep_with_next=True)
    rt = p_title.add_run(title_ar)
    set_run_fonts(rt, size_pt=16, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=True)

    p_field = doc.add_paragraph()
    p_field.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    set_para_bidi(p_field, bidi=True)
    set_para_spacing(p_field, before_pt=4, after_pt=6, line_spacing=1.4)
    add_field_run(
        p_field,
        field_instr,
        cached=hint_text,
        size_pt=11,
        bold=False,
        color="475569",
        rtl=False,
    )
    doc.add_page_break()


# ---------------------------------------------------------------------------
# Splitting 07_front_and_back_matter.md cleanly
# ---------------------------------------------------------------------------
def split_front_and_back_matter(md_text: str) -> Tuple[List[str], List[str], List[str], List[str]]:
    """
    Returns:
      - front_lines (Arabic Summary, English Summary, Abbreviations & Notations)
      - ref_lines (IEEE References [1]..[22])
      - app_a_lines (Appendix A)
      - app_c_lines (Appendix C)
    """
    lines = md_text.splitlines()
    idx_ref = next(i for i, l in enumerate(lines) if l.strip().startswith("## 4."))
    idx_app = next(i for i, l in enumerate(lines) if l.strip().startswith("## 5."))
    idx_app_b = next(i for i, l in enumerate(lines) if "الملحق (ب):" in l)
    idx_app_c = next(i for i, l in enumerate(lines) if "الملحق (ج):" in l)

    front_lines = lines[:idx_ref]
    ref_lines = lines[idx_ref:idx_app]
    app_a_lines = lines[idx_app + 1:idx_app_b]
    app_c_lines = lines[idx_app_c:]
    return front_lines, ref_lines, app_a_lines, app_c_lines


# ---------------------------------------------------------------------------
# Main Build
# ---------------------------------------------------------------------------
def build_main_docx(front_lines: List[str], ref_lines: List[str], *, for_merge: bool = False) -> None:
    reset_doc_state()
    doc = Document()
    configure_base_styles(doc)
    set_update_fields(doc)

    # First section
    sec0 = doc.sections[0]
    configure_a4_section(sec0, first_page_different=True)

    if not for_merge:
        # Standalone Volume Title Page
        p_top = doc.add_paragraph()
        p_top.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_top, True)
        set_para_spacing(p_top, before_pt=110, after_pt=14, line_spacing=1.35)
        r_univ = p_top.add_run("جامعة العلوم والتكنولوجيا\nكلية الحاسبات وتكنولوجيا المعلومات\nقسم علوم الحاسوب (هندسة البرمجيات)")
        set_run_fonts(r_univ, size_pt=14, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=True)

        p_proj = doc.add_paragraph()
        p_proj.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_proj, True)
        set_para_spacing(p_proj, before_pt=45, after_pt=16, line_spacing=1.35)
        r_proj = p_proj.add_run("منصة ارتقاء للتقييم الذاتي والتحسين المدرسي")
        set_run_fonts(r_proj, size_pt=24, bold=True, color_hex=COLOR_PRIMARY_DARK, rtl=True)

        p_proj_en = doc.add_paragraph()
        p_proj_en.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_proj_en, False)
        set_para_spacing(p_proj_en, before_pt=0, after_pt=34, line_spacing=1.2)
        r_pe = p_proj_en.add_run("ERTEQA — School Self-Evaluation & Quality Improvement Platform")
        set_run_fonts(r_pe, latin_font="Times New Roman", size_pt=15, bold=True, italic=True, color_hex="333333", rtl=False)

        p_vol = doc.add_paragraph()
        p_vol.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_para_bidi(p_vol, True)
        set_para_spacing(p_vol, before_pt=24, after_pt=8, line_spacing=1.4)
        r_vol = p_vol.add_run("النسخة المجمّعة النهائية: الصفحات التمهيدية، الفصول (4–7)، والمراجع\nالإصدار النهائي المستقر: v1.0.0 — العام الجامعي 2026 / 2027م")
        set_run_fonts(r_vol, size_pt=12, color_hex="4D4D4D", rtl=True)
        doc.add_page_break()

        # Render Front Matter (split English Abstract to force LTR)
        idx_en = next(i for i, l in enumerate(front_lines) if "English Summary" in l)
        idx_abbr = next(i for i, l in enumerate(front_lines) if "قائمة المختصرات والرموز" in l)

        set_section_prefix("م")
        render_markdown_lines(doc, front_lines[:idx_en], CHAPTERS_DIR, skip_first_h1=True)
        doc.add_page_break()
        render_markdown_lines(doc, front_lines[idx_en:idx_abbr], CHAPTERS_DIR, force_ltr_section=True)
        doc.add_page_break()
        render_markdown_lines(doc, front_lines[idx_abbr:], CHAPTERS_DIR)
        doc.add_page_break()

        # Dynamic TOC / List of Tables / List of Figures
        add_toc_page(
            doc,
            "فهرس المحتويات (Table of Contents)",
            r'TOC \o "1-4" \h \z \u',
            "عند فتح الملف في Microsoft Word اضغط «نعم» (أو Ctrl+A ثم F9) لتحديث فهرس المحتويات تلقائياً.",
        )
        add_toc_page(
            doc,
            "قائمة الجداول (List of Tables)",
            r'TOC \h \z \c "جدول"',
            "عند فتح الملف في Microsoft Word اضغط «نعم» (أو Ctrl+A ثم F9) لتحديث قائمة الجداول تلقائياً.",
        )
        add_toc_page(
            doc,
            "قائمة الأشكال (List of Figures)",
            r'TOC \h \z \c "شكل"',
            "عند فتح الملف في Microsoft Word اضغط «نعم» (أو Ctrl+A ثم F9) لتحديث قائمة الأشكال تلقائياً.",
        )

    # Chapters 4 to 7 (each restarts SEQ جدول and SEQ شكل at 1 with prefix X-)
    chapters = [
        ("4", "Chapter 4", "تصميم المشروع", "Project Design", "03_chapter4_system_design.md"),
        ("5", "Chapter 5", "التنفيذ والاختبار", "Implementation and Test", "04_chapter5_implementation_and_testing.md"),
        ("6", "Chapter 6", "النتائج والمناقشة", "Results and Discussions", "05_chapter6_results_and_discussion.md"),
        ("7", "Chapter 7", "الاستنتاجات والتوصيات", "Conclusions and Recommendations", "06_chapter7_conclusions_and_recommendations.md"),
    ]
    for ch_idx, (prefix, ch_en, ch_ar, sub_en, filename) in enumerate(chapters):
        add_chapter_cover_page(
            doc,
            ch_en,
            ch_ar,
            sub_en,
            reuse_current_section=(for_merge and ch_idx == 0),
        )
        set_section_prefix(prefix)
        ch_path = CHAPTERS_DIR / filename
        render_markdown_lines(
            doc,
            ch_path.read_text(encoding="utf-8").splitlines(),
            CHAPTERS_DIR,
            skip_first_h1=True,
        )

    # References [1]–[22]
    add_chapter_cover_page(doc, "References", "المراجع", "IEEE Reference Style [1]–[22]")
    render_markdown_lines(doc, ref_lines, CHAPTERS_DIR, references_mode=True)

    if not for_merge:
        # Closing note ONLY in standalone Final volume (omitted from for_merge slice)
        doc.add_page_break()
        add_callout_box(
            doc,
            "NOTE",
            [
                "تُحفظ الملاحق التفصيلية الأربعة — الملحق (أ): المرجع الرياضي وقواعد الحوكمة وحالات التدقيق المنطقي والمسرد، والملحق (ب): قاموس البيانات الفيزيائي الكامل للـ `49` جدولاً تصميمياً (`433` حقلاً)، والملحق (ج): المواصفات الهيكلية للقوالب الخمسة وأدوات التحقق الست، والملحق (د): مصفوفة الاختبار اليدوي الكاملة (`36/36`) ودليل حسابات المحاكاة — في الملف المرفق المستقل: `ERTEQA_Thesis_Appendices_Final.docx`."
            ],
        )

    out_path = OUTPUT_CH4_7_MERGE if for_merge else OUTPUT_DOCX
    doc.save(str(out_path))
    size_bytes = out_path.stat().st_size
    tag = "CH4-7 FOR MERGE" if for_merge else "MAIN FINAL DOCX"
    print(f"=== {tag} ===")
    print(f"SAVED: {out_path}")
    print(f"SIZE:  {size_bytes:,} bytes ({size_bytes / (1024 * 1024):.2f} MB)")
    print(f"STATS: {stats}")
    print(f"SECTIONS: { {k: {'tables': (v['جدول'][0] + '..' + v['جدول'][-1] if v['جدول'] else '-'), 'table_count': len(v['جدول']), 'figs': (v['شكل'][0] + '..' + v['شكل'][-1] if v['شكل'] else '-'), 'fig_count': len(v['شكل'])} for k, v in section_caption_log.items()} }")


def build_appendices_docx(*, for_merge: bool = False) -> None:
    reset_doc_state()
    doc = Document()
    configure_base_styles(doc)
    set_update_fields(doc)

    # Clean Appendices Cover Page (no decorative ━━━ lines)
    add_chapter_cover_page(
        doc,
        "Appendices",
        "الملاحق",
        "Math Reference, Data Dictionary (49 Tables), Templates & Full QA Matrix (36/36)",
        reuse_current_section=True,
    )

    if not for_merge:
        # Independent TOC & List of Tables ONLY in standalone Appendices volume
        add_toc_page(
            doc,
            "فهرس محتويات الملاحق (Table of Contents)",
            r'TOC \o "1-4" \h \z \u',
            "عند فتح الملف في Microsoft Word اضغط «نعم» (أو Ctrl+A ثم F9) لتحديث فهرس الملاحق تلقائياً.",
        )
        add_toc_page(
            doc,
            "قائمة جداول الملاحق (List of Tables)",
            r'TOC \h \z \c "جدول"',
            "عند فتح الملف في Microsoft Word اضغط «نعم» (أو Ctrl+A ثم F9) لتحديث قائمة جداول الملاحق تلقائياً.",
        )

    # Appendix A (prefix أ — Math Reference, Governance Rules, 6 Audit Cases & Full 28-Term Glossary)
    set_section_prefix("أ")
    app_a_md = (CHAPTERS_DIR / "08_appendix_a_governance_math_audit.md").read_text(encoding="utf-8").splitlines()
    render_markdown_lines(doc, app_a_md, CHAPTERS_DIR)

    # Appendix B (prefix ب — full 49-table physical data dictionary + 1 index table = 50 tables)
    doc.add_page_break()
    set_section_prefix("ب")
    app_b_lines = (CHAPTERS_DIR / "03b_appendix_b_data_dictionary.md").read_text(encoding="utf-8").splitlines()
    render_markdown_lines(doc, app_b_lines, CHAPTERS_DIR, compact_appendix=True)

    # Appendix C (prefix ج — Structural Breakdown of 5 .docx Templates & 6 Verification Tools)
    doc.add_page_break()
    set_section_prefix("ج")
    app_c_md = (CHAPTERS_DIR / "09_appendix_c_templates_and_tools.md").read_text(encoding="utf-8").splitlines()
    render_markdown_lines(doc, app_c_md, CHAPTERS_DIR)

    # Appendix D (prefix د — Full 36/36 Manual QA Matrix, Defect Summary & Simulation Accounts)
    doc.add_page_break()
    set_section_prefix("د")
    app_d_md = (CHAPTERS_DIR / "10_appendix_d_manual_qa_and_accounts.md").read_text(encoding="utf-8").splitlines()
    render_markdown_lines(doc, app_d_md, CHAPTERS_DIR, compact_appendix=True)

    out_path = OUTPUT_APPENDICES_MERGE if for_merge else OUTPUT_APPENDICES_DOCX
    doc.save(str(out_path))
    size_bytes = out_path.stat().st_size
    tag = "APPENDICES FOR MERGE" if for_merge else "APPENDICES FINAL DOCX"
    print(f"=== {tag} ===")
    print(f"SAVED: {out_path}")
    print(f"SIZE:  {size_bytes:,} bytes ({size_bytes / (1024 * 1024):.2f} MB)")
    print(f"STATS: {stats}")
    print(f"SECTIONS: { {k: {'tables': (v['جدول'][0] + '..' + v['جدول'][-1] if v['جدول'] else '-'), 'table_count': len(v['جدول']), 'figs': (v['شكل'][0] + '..' + v['شكل'][-1] if v['شكل'] else '-'), 'fig_count': len(v['شكل'])} for k, v in section_caption_log.items()} }")


def build_docx() -> None:
    fb_text = (CHAPTERS_DIR / "07_front_and_back_matter.md").read_text(encoding="utf-8")
    front_lines, ref_lines, _, _ = split_front_and_back_matter(fb_text)
    build_main_docx(front_lines, ref_lines, for_merge=False)
    build_main_docx(front_lines, ref_lines, for_merge=True)
    build_appendices_docx(for_merge=False)
    build_appendices_docx(for_merge=True)


if __name__ == "__main__":
    build_docx()

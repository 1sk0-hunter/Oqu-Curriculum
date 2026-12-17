from __future__ import annotations

import io
from docx import Document
from docx.shared import Pt, RGBColor

from app.schemas import MethodologistPackResponse


def build_memo_docx(pack: MethodologistPackResponse) -> bytes:
    """Build a clean, editable Word (.docx) document from MethodologistPackResponse."""
    is_kz = pack.lang == "kz"
    doc = Document()

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11)

    # Normative header
    p_norm = doc.add_paragraph()
    run_norm = p_norm.add_run(pack.normative_header)
    run_norm.font.size = Pt(9)
    run_norm.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    # Title
    h1 = doc.add_heading(pack.memo_title, level=1)
    for run in h1.runs:
        run.font.color.rgb = RGBColor(0x0F, 0x76, 0x6E)

    # Data source honesty line
    is_demo = bool(pack.verified_numbers.get("is_synthetic_demo", False))
    source_note = (
        (
            "Ескерту: есептеу демо-кесте (синтетикалық модельдік деректер) негізінде жасалды."
            if is_demo
            else "Дереккөз: жүктелген мектеп журналының деректері."
        )
        if is_kz
        else (
            "Примечание: расчёт выполнен по демонстрационной таблице (модельные данные)."
            if is_demo
            else "Источник: загруженный файл журнала школы."
        )
    )
    p_src = doc.add_paragraph()
    r_src = p_src.add_run(source_note)
    r_src.italic = True
    r_src.font.size = Pt(9.5)
    r_src.font.color.rgb = RGBColor(0x92, 0x40, 0x0E) if is_demo else RGBColor(0x06, 0x5F, 0x46)

    # Executive Summary
    doc.add_paragraph(pack.memo_summary)

    # Key Findings
    doc.add_heading(
        "Негізгі қорытындылар" if is_kz else "Ключевые выводы",
        level=2,
    )
    for item in pack.key_findings:
        doc.add_paragraph(item, style="List Bullet")

    # Edition comparison & KTP decision
    doc.add_heading(
        "Оқулықтарды салыстыру" if is_kz else "Сравнение учебников",
        level=2,
    )
    doc.add_paragraph(pack.fairmatch_verdict)

    doc.add_heading(
        "КТЖ сағаттары бойынша сценарий" if is_kz else "Сценарий по часам КТП",
        level=2,
    )
    doc.add_paragraph(pack.ktp_decision)

    # 45-minute Lesson Plan Table
    doc.add_heading(
        f"{'45 минуттық сабақ жоспары' if is_kz else 'План урока (45 минут)'}: {pack.lesson_title}",
        level=2,
    )
    p_goal = doc.add_paragraph()
    p_goal.add_run("Мақсаты: " if is_kz else "Цель урока: ").bold = True
    p_goal.add_run(pack.lesson_goal)

    table = doc.add_table(rows=1, cols=4)
    table.style = "Table Grid"
    headers = (
        ["Уақыт", "Кезең", "Деңгей", "Сабақ барысы"]
        if is_kz
        else ["Время", "Этап", "Уровень", "Ход урока"]
    )
    hdr_cells = table.rows[0].cells
    for idx, text in enumerate(headers):
        hdr_cells[idx].text = text
        for p in hdr_cells[idx].paragraphs:
            for r in p.runs:
                r.bold = True

    for stage in pack.lesson_stages:
        row_cells = table.add_row().cells
        row_cells[0].text = stage.time_range
        row_cells[1].text = stage.title
        row_cells[2].text = stage.modo_level
        row_cells[3].text = stage.activity

    # Approval signature block
    doc.add_paragraph("")
    sig = doc.add_paragraph()
    sig.add_run(
        "Әдіскердің келісімі: ________________________    Күні: _______________"
        if is_kz
        else "Согласовано методистом: ________________________    Дата: _______________"
    )

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()

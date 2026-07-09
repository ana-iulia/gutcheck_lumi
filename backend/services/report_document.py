from collections import Counter
from datetime import datetime, timezone
from dataclasses import dataclass, field

from fpdf import FPDF
from fpdf.enums import XPos, YPos


@dataclass
class ReportContent:
    """Everything needed to render the report as a PDF or an email — the two
    surfaces always show the same information."""
    patient_line: str
    period_label: str
    narrative: str
    questions: list[str]
    symptom_breakdown: list[tuple[str, int]] = field(default_factory=list)
    bristol_note: str | None = None
    generated_at: str = ""


def build_symptom_breakdown(history: list) -> list[tuple[str, int]]:
    """Counts each symptom's occurrences across the given logs, most frequent first."""
    counts = Counter(s for log in history for s in log.symptoms)
    return counts.most_common()


def build_bristol_note(history: list) -> str | None:
    types = [log.bristol_type for log in history if log.bristol_type]
    if not types:
        return None
    counts = Counter(types)
    most_common_type, _ = counts.most_common(1)[0]
    return f"Stool type was most often recorded as Bristol Type {most_common_type}."


def build_report_content(
    patient_name: str,
    gender: str,
    age: int,
    smoker: bool,
    ethnicity: str,
    family_history: bool,
    period_label: str,
    narrative: str,
    questions: list[str],
    history: list,
) -> ReportContent:
    patient_line = (
        f"{patient_name or 'Patient'}, {gender or 'not specified'}, age {age}. "
        f"{'Smoker.' if smoker else 'Non-smoker.'} "
        f"{(ethnicity + ' background.') if ethnicity else ''} "
        f"{'Family history of colon cancer.' if family_history else 'No known family history of colon cancer.'}"
    ).strip()

    return ReportContent(
        patient_line=patient_line,
        period_label=period_label,
        narrative=narrative,
        questions=questions or [],
        symptom_breakdown=build_symptom_breakdown(history),
        bristol_note=build_bristol_note(history),
        generated_at=datetime.now(timezone.utc).strftime("%d %B %Y"),
    )


def _line(pdf: FPDF, text: str, size: int = 11, bold: bool = False, height: int = 7):
    """A single full-width line that always ends with the cursor reset to the
    left margin on the next row — avoids fpdf2's ln=True cursor-drift bug."""
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B" if bold else "", size)
    pdf.cell(0, height, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def _wrapped(pdf: FPDF, text: str, size: int = 11, bold: bool = False, height: int = 6):
    pdf.set_x(pdf.l_margin)
    pdf.set_font("Helvetica", "B" if bold else "", size)
    pdf.multi_cell(0, height, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def render_pdf(content: ReportContent) -> bytes:
    """Renders the comprehensive GP report: summary, symptom breakdown, GP questions."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    pdf.set_text_color(15, 107, 92)
    _line(pdf, "GutCheck", size=20, bold=True, height=12)

    pdf.set_text_color(90, 90, 90)
    _line(pdf, f"GP report, covering {content.period_label}")
    _line(pdf, f"Generated {content.generated_at}")
    pdf.ln(4)

    pdf.set_text_color(20, 20, 20)
    _line(pdf, "Patient", bold=True, height=8)
    _wrapped(pdf, content.patient_line)
    pdf.ln(3)

    _line(pdf, "Summary", bold=True, height=8)
    _wrapped(pdf, content.narrative)
    pdf.ln(3)

    if content.symptom_breakdown:
        _line(pdf, "Symptoms logged this period", bold=True, height=8)
        for label, count in content.symptom_breakdown:
            _line(pdf, f"- {label.replace('_', ' ').title()}: {count} day(s)")
        if content.bristol_note:
            pdf.ln(1)
            _wrapped(pdf, content.bristol_note)
        pdf.ln(3)

    if content.questions:
        _line(pdf, "Questions worth discussing at this appointment", bold=True, height=8)
        for q in content.questions:
            _wrapped(pdf, f"- {q}")
        pdf.ln(3)

    pdf.set_text_color(120, 120, 120)
    _wrapped(
        pdf,
        "This report is generated from self-reported symptom logs and does not "
        "constitute a diagnosis. It is intended to support, not replace, a "
        "conversation with a qualified clinician.",
        size=9,
    )

    return bytes(pdf.output())


def render_email_body(content: ReportContent) -> tuple[str, str]:
    """Returns (plain_text, html) email bodies with the same content as the PDF."""
    lines = [
        f"GutCheck GP report — covering {content.period_label}",
        "",
        f"Patient: {content.patient_line}",
        "",
        "Summary:",
        content.narrative,
        "",
    ]
    if content.symptom_breakdown:
        lines.append("Symptoms logged this period:")
        for label, count in content.symptom_breakdown:
            lines.append(f"- {label.replace('_', ' ').title()}: {count} day(s)")
        if content.bristol_note:
            lines.append(content.bristol_note)
        lines.append("")
    if content.questions:
        lines.append("Questions worth discussing at this appointment:")
        for q in content.questions:
            lines.append(f"- {q}")
        lines.append("")
    lines.append(
        "This report is generated from self-reported symptom logs and does not "
        "constitute a diagnosis. The full report is attached as a PDF."
    )
    plain = "\n".join(lines)

    symptom_html = "".join(
        f"<li>{label.replace('_', ' ').title()}: {count} day(s)</li>"
        for label, count in content.symptom_breakdown
    )
    questions_html = "".join(f"<li>{q}</li>" for q in content.questions)
    html = f"""
    <div style="font-family:Arial,sans-serif;color:#222;max-width:600px">
      <h2 style="color:#0F6B5C;margin-bottom:0">GutCheck</h2>
      <p style="color:#666;margin-top:4px">GP report, covering {content.period_label}</p>
      <h3>Patient</h3>
      <p>{content.patient_line}</p>
      <h3>Summary</h3>
      <p>{content.narrative}</p>
      {"<h3>Symptoms logged this period</h3><ul>" + symptom_html + "</ul>" if symptom_html else ""}
      {"<p>" + content.bristol_note + "</p>" if content.bristol_note else ""}
      {"<h3>Questions worth discussing at this appointment</h3><ul>" + questions_html + "</ul>" if questions_html else ""}
      <p style="color:#888;font-size:12px">This report is generated from self-reported symptom logs and
      does not constitute a diagnosis. The full report is attached as a PDF.</p>
    </div>
    """
    return plain, html

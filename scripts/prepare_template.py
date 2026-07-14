"""
Convert the raw template.docx (with placeholder values like "00/00/2026" and A/B/C)
into a docxtemplater-friendly template stored at templates/weekly-report.docx.

Placeholders used (docxtemplater syntax):
  {date}             -> generation date, e.g. 14/07/2026
  {startDate}        -> reporting period start
  {endDate}          -> reporting period end
  {fullName}         -> Slack user's display name / real name
  {jobTitle}         -> user's title / role
  Loops (paragraphLoop=true):
    {#achievements}{.}{/achievements}
    {#priorities}{.}{/priorities}
"""

from copy import deepcopy
from docx import Document

SRC = "template.docx"
DST = "templates/weekly-report.docx"


def replace_run_text(paragraph, mapping):
    """Replace text inside runs, preserving formatting.

    Falls back to writing the joined text into the first run and clearing
    the rest if the placeholder spans multiple runs.
    """
    full_text = paragraph.text
    changed = False
    new_text = full_text
    for src, dst in mapping.items():
        if src in new_text:
            new_text = new_text.replace(src, dst)
            changed = True
    if not changed:
        return
    if paragraph.runs:
        paragraph.runs[0].text = new_text
        for r in paragraph.runs[1:]:
            r.text = ""


def set_paragraph_text_preserving_first_run_style(paragraph, text):
    """Overwrite paragraph text but keep the first run's formatting."""
    if paragraph.runs:
        paragraph.runs[0].text = text
        for r in paragraph.runs[1:]:
            r.text = ""
    else:
        paragraph.add_run(text)


def main():
    d = Document(SRC)

    # Rewrite the date-like heading lines using their runs.
    for p in d.paragraphs:
        text = p.text
        if text.startswith("Date:"):
            replace_run_text(p, {"00/00/2026": "{date}"})
        elif text.startswith("Reporting Period:"):
            # Original: "Reporting Period: 00/00/2026 – 00/00/2026"
            # Normalize the dash character to a plain hyphen for readability.
            replace_run_text(
                p,
                {"00/00/2026 \u2013 00/00/2026": "{startDate} \u2013 {endDate}"},
            )
        elif text.startswith("Prepared by:"):
            replace_run_text(
                p,
                {"Full Name, Job Title": "{fullName}, {jobTitle}"},
            )

    # Now replace the A/B/C bullet paragraphs with a single loop paragraph each.
    # We do this by walking the paragraph list and mutating in-place.
    paragraphs = list(d.paragraphs)

    def find_indices(header_startswith):
        for i, p in enumerate(paragraphs):
            if p.text.strip().startswith(header_startswith):
                return i
        return -1

    ach_header_idx = find_indices("This Week")
    pri_header_idx = find_indices("Next Week")

    def is_bullet_item(p):
        # Style="Normal" but part of a bulleted list via numPr; we simply treat any
        # non-Heading paragraph following the header as a bullet slot.
        return p.style.name == "Normal"

    def rewrite_bullets(header_idx, loop_name):
        # Collect the contiguous bullet paragraphs right after the header.
        bullets = []
        i = header_idx + 1
        while i < len(paragraphs) and is_bullet_item(paragraphs[i]):
            # Stop if we hit another Heading (paranoia).
            if paragraphs[i].style.name.startswith("Heading"):
                break
            bullets.append(paragraphs[i])
            i += 1
        if len(bullets) < 3:
            # Ensure we have at least 3 bullet paragraphs to work with.
            raise RuntimeError(
                f"Expected \u22653 bullet paragraphs after header index {header_idx}, "
                f"found {len(bullets)}."
            )
        # docxtemplater's paragraphLoop needs the open/close tags to occupy
        # their own paragraphs; the middle paragraph is what gets repeated
        # (once per array item) and keeps its bullet styling.
        set_paragraph_text_preserving_first_run_style(
            bullets[0], "{#" + loop_name + "}"
        )
        set_paragraph_text_preserving_first_run_style(bullets[1], "{.}")
        set_paragraph_text_preserving_first_run_style(
            bullets[2], "{/" + loop_name + "}"
        )
        # Delete any extra bullet paragraphs beyond the 3 we need.
        for extra in bullets[3:]:
            el = extra._element
            el.getparent().remove(el)

    if ach_header_idx != -1:
        rewrite_bullets(ach_header_idx, "achievements")
    if pri_header_idx != -1:
        rewrite_bullets(pri_header_idx, "priorities")

    d.save(DST)
    print(f"Wrote {DST}")


if __name__ == "__main__":
    main()

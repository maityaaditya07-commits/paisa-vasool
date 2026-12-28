"""Build the report and the one-page day 7 results.   .venv/bin/python tools/report.py"""
from pathlib import Path
import typst
from pypdf import PdfReader
R = Path(__file__).resolve().parent.parent
for source, name, most in (("report.typ", "Paisa-vasool-report.pdf", 6), ("day7.typ", "Day-7-practice-results.pdf", 1)):
    out = R / "submission" / name
    typst.compile(str(R / "report" / source), output=str(out), root=str(R), font_paths=[str(R / "report" / "fonts")])
    n = len(PdfReader(str(out)).pages)
    print(out.name, n, "pages" if n > 1 else "page")
    if n > most:
        raise SystemExit(f"{name} may have {most} at most")

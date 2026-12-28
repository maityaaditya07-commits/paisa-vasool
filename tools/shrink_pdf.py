"""Store the slide pictures in a PDF as JPEG, keeping the text as text.   python tools/shrink_pdf.py file.pdf"""
import sys

from pypdf import PdfReader, PdfWriter

path = sys.argv[1]
w = PdfWriter(clone_from=PdfReader(path))
for page in w.pages:
    for im in page.images:
        im.replace(im.image.convert("RGB"), quality=80, optimize=True)
w.compress_identical_objects()
w.write(path)
print(path, len(w.pages), "pages")

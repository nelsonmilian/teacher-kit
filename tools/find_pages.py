"""Record, for every standard and benchmark in reference/best-math.json, its page in the official PDF.

    python3 tools/find_pages.py PATH/TO/mathbeststandardsfinal.txt

The text is `pdftotext -layout` output of the Florida Department of Education's "Florida's B.E.S.T.
Standards for Mathematics", as Florida's math page links it (the July 2025 edition, at the PDF below), whose pages
are separated by form feeds. A standard's page is where its
heading starts a line; a benchmark's is its first line-start appearance on or after that page, so
the course lists earlier in the high school section are skipped.
"""
import json
import re
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference" / "best-math.json"
PDF = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf"


def main(text_path):
    pages = Path(text_path).read_text(encoding="utf-8").split("\f")

    def hits(code):
        pattern = re.compile(r"^\s*" + re.escape(code) + r"(\s|$)", re.M)
        return [number for number, page in enumerate(pages, 1) if pattern.search(page)]

    data = json.loads(REFERENCE.read_text(encoding="utf-8"))
    pages_of = {}
    for standard in data["standards"]:
        found = hits(standard)
        if not found:
            sys.exit(f"No page found for {standard}.")
        pages_of[standard] = found[0]
    for benchmark in data["benchmarks"]:
        start = pages_of[benchmark["standard"]]
        found = [page for page in hits(benchmark["code"]) if page >= start]
        if not found:
            sys.exit(f"No page found for {benchmark['code']}.")
        benchmark["page"] = found[0]
    data["source"]["pdf"] = PDF
    data["source"]["pages"] = "Page numbers are the PDF's own pages, counted from its first page, as a browser opens them with #page=."
    data["standard_pages"] = pages_of
    REFERENCE.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    print(f"Pages recorded for {len(pages_of)} standards and {len(data['benchmarks'])} benchmarks.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

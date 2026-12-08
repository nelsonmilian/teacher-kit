"""Record the Access Points of Florida's B.E.S.T. math benchmarks, and where the thinking and reasoning practices are.

    python3 tools/find_access_points.py PATH/TO/StandardsMathematics.txt PATH/TO/AccessPoints.txt

Each text is `pdftotext -layout` output of a Florida Department of Education PDF: "Florida's B.E.S.T. Standards for
Mathematics", as Florida's math page links it (the July 2025 edition, the PDF in reference/best-math.json), whose pages hold the Mathematical Thinking and Reasoning Standards (MA.K12.MTR), and "B.E.S.T.
Mathematics Access Points - Alternate Academic Achievement Standards (AP-AAAS), Kindergarten-12" (Rule 6A-1.09401,
F.A.C.). The result is reference/best-access.json: each access point's code, the benchmark it is the access point of,
and its page in the PDF, and the page of each practice. The Department's wording is not copied: read it on the page.
"""
import json
import re
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
STANDARDS_PDF = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf"
ACCESS_PDF = "https://cdn.fldoe.org/core/fileparse.php/20573/urlt/5-5.pdf"
BENCHMARK = re.compile(r"^\s*(MA\.(?:K|\d{1,3})\.[A-Z]{1,4}\.\d+\.\d+)(?:\s|$)")
ACCESS = re.compile(r"^\s*(MA\.(K|\d{1,3})\.([A-Z]{1,4})\.(\d+)\.AP\.\d+[a-z]?(?:\.[a-z])?)(?:\s|$)")
PRACTICE = re.compile(r"^\s*(MA\.K12\.MTR\.\d\.1)\s")


def pages_of(text):
    """The text's pages: pdftotext ends each with a form feed, so the last piece is empty."""
    pages = text.split("\f")
    if pages[-1].strip():
        sys.exit("The text does not end with a form feed: give pdftotext's output as it wrote it.")
    return pages[:-1]


def practices(pages):
    """The page each practice starts on."""
    found = {}
    for number, page in enumerate(pages, 1):
        for line in page.split("\n"):
            match = PRACTICE.match(line)
            if match and match.group(1) not in found:
                found[match.group(1)] = number
    if sorted(found) != [f"MA.K12.MTR.{n}.1" for n in range(1, 8)]:
        sys.exit(f"Found the practices {sorted(found)}: there are seven.")
    return found


def access_points(pages):
    """Each access point: the benchmark above it in the text, which it is the access point of, and its page."""
    found, benchmark = {}, None
    for number, page in enumerate(pages, 1):
        for line in page.split("\n"):
            match = ACCESS.match(line)
            if match:
                code, grade, strand, standard = match.groups()
                if code in found:
                    sys.exit(f"{code} is in the text twice.")
                if not benchmark or not benchmark.startswith(f"MA.{grade}.{strand}.{standard}."):
                    sys.exit(f"{code} follows {benchmark}, which is not a benchmark of its standard.")
                found[code] = {"benchmark": benchmark, "page": number}
                continue
            match = BENCHMARK.match(line)
            if match:
                benchmark = match.group(1)
    every = set(re.findall(r"MA\.(?:K|\d{1,3})\.[A-Z]{1,4}\.\d+\.AP\.\d+[a-z]?(?:\.[a-z])?", "\n".join(pages)))
    if every - set(found):
        sys.exit(f"Access points in the text that start no line: {', '.join(sorted(every - set(found)))}.")
    return dict(sorted(found.items()))


def main(standards_path, access_path):
    data = {
        "source": {
            "access_points": ACCESS_PDF,
            "practices": STANDARDS_PDF,
            "note": "Florida Department of Education: B.E.S.T. Mathematics Access Points - Alternate Academic Achievement "
                    "Standards (AP-AAAS), Kindergarten-12, Rule 6A-1.09401, F.A.C., and the Mathematical Thinking and "
                    "Reasoning Standards of Florida's B.E.S.T. Standards for Mathematics. Codes and pages only, read by "
                    "tools/find_access_points.py from pdftotext -layout output; pages are the PDF's own, from its first.",
        },
    }
    standards = pages_of(Path(standards_path).read_text(encoding="utf-8"))
    access = pages_of(Path(access_path).read_text(encoding="utf-8"))
    data["practice_pages"] = practices(standards)
    data["access_points"] = access_points(access)
    (REFERENCE / "best-access.json").write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    data["_pages"] = f"{len(standards)} and {len(access)}"
    print(f"{len(data['access_points'])} access points and the pages of {len(data['practice_pages'])} practices recorded. "
          f"The texts have {data.pop('_pages')} pages: the PDFs must have as many, or the pages recorded are wrong.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])

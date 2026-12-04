"""Record Florida's own links between benchmarks: the "Vertical Alignment" lists in its B.E.S.T. Instructional Guides.

    python3 tools/find_alignment.py GUIDE [GUIDE ...]

Each GUIDE is one of the Florida Department of Education's B.E.S.T. Instructional Guides for Mathematics (B1G-M), as
the .docx it publishes or as plain text (.txt, for the guides published only as PDF: `pdftotext -layout`). For every
benchmark, a guide lists "Previous Benchmarks" and "Next Benchmarks" that connect to it across grades and courses.
Florida says the lists are not comprehensive.

Writes reference/best-alignment.json: for each benchmark in reference/best-math.json, the previous and next
benchmarks the guides name, keeping only codes that are in the reference (so a code a guide mistypes drops out).
"""
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = ROOT / "reference"
GUIDES = "https://www.fldoe.org/academics/standards/subject-areas/math-science/mathematics/bestmath.stml"
CODE = r"MA\.(?:K|\d+)\.[A-Z]+\.\d+\.\d+"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def text_of(path):
    """A guide as text, one paragraph per line."""
    if path.suffix == ".docx":
        with zipfile.ZipFile(path) as archive:
            root = ElementTree.fromstring(archive.read("word/document.xml"))
        lines = []
        for paragraph in root.iter(W + "p"):
            parts = []
            for node in paragraph.iter():
                if node.tag == W + "t" and node.text:
                    parts.append(node.text)
                elif node.tag == W + "tab":
                    parts.append("\t")
            lines.append("".join(parts))
        return "\n".join(lines)
    return path.read_text(encoding="utf-8", errors="replace")


def alignment(text):
    """{benchmark: (previous, next)} from one guide. Each benchmark's entry starts with its own line, then the
    "Connecting Benchmarks/Horizontal Alignment" heading; its vertical lists come before the next entry's heading."""
    found = {}
    heads = [m.start() for m in re.finditer(r"Connecting Benchmarks\s*/\s*Horizontal Alignment", text)]
    # The benchmark's own line comes after the previous entry's lists end, and either carries its text or stands alone.
    starts = [0] + [text.find("Purpose and Instructional", h) for h in heads[:-1]]
    for i, head in enumerate(heads):
        window = text[max(starts[i], 0, head - 8000):head]
        focus = re.findall(r"(?m)^\s*(?:Benchmark\s+)?(" + CODE + r")(?:[ \t\xa0]+\S|[ \t\xa0]*$)", window)
        part = text[head:heads[i + 1] if i + 1 < len(heads) else len(text)]
        lists = re.search(r"Previous Benchmarks(.*?)Next Benchmarks(.*?)(?:Purpose and Instructional|$)", part, re.S)
        if focus and lists:
            previous, after = found.setdefault(focus[-1], (set(), set()))
            previous.update(re.findall(CODE, lists.group(1)))
            after.update(re.findall(CODE, lists.group(2)))
    return found


def main(paths):
    known = {b["code"] for b in json.loads((REFERENCE / "best-math.json").read_text(encoding="utf-8"))["benchmarks"]}
    merged, guides = {}, []
    for path in map(Path, paths):
        found = alignment(text_of(path))
        if not found:
            sys.exit(f"No vertical alignment found in {path.name}.")
        guides.append(path.stem)
        for code, (previous, after) in found.items():
            entry = merged.setdefault(code, (set(), set()))
            entry[0].update(previous)
            entry[1].update(after)
    benchmarks = {code: {"previous": sorted(p & known), "next": sorted(n & known)}
                  for code, (p, n) in sorted(merged.items()) if code in known}
    out = {
        "source": {
            "name": "Florida Department of Education, B.E.S.T. Instructional Guides for Mathematics (B1G-M), Vertical Alignment",
            "url": GUIDES,
            "guides": sorted(guides),
            "note": "Previous and next benchmarks as each guide lists them. Florida says the lists are not comprehensive.",
        },
        "benchmarks": benchmarks,
    }
    (REFERENCE / "best-alignment.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print(f"Alignment recorded for {len(benchmarks)} of {len(known)} benchmarks, from {len(guides)} guides.")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])

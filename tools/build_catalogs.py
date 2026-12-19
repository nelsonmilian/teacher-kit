"""Build Florida's two standards catalogs from the Florida reference files.

    python3 tools/build_catalogs.py           write them
    python3 tools/build_catalogs.py --check   change nothing; exit 1 if a catalog differs from what its sources give

reference/standards/us-fl.best-math-2025.json is the B.E.S.T. benchmarks (reference/best-math.json), their Access
Points (reference/best-access.json) and the seven thinking and reasoning practices (lookup.PRACTICES, in this
project's own words, with the page of each in Florida's document). reference/standards/us-fl.early-learning-math-2017.json
is the standards for four-year-olds (reference/early-learning-math.json). Those files stay the source: the standards
map and the audit read them, and the test suite runs --check, so a catalog never drifts from them. The California,
Massachusetts and Texas catalogs were prepared by hand from their states' documents and are not built here.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REFERENCE = ROOT / "reference"
STANDARDS = REFERENCE / "standards"
sys.path.insert(0, str(ROOT / "src"))
from lookup import PRACTICES  # noqa: E402  the practices' wording, in this project's own words

LICENSE = ("The codes are the Florida Department of Education's. Each entry's text was written for this project in "
           "its own words and is under the repository's MIT licence; see reference/NOTICE.md.")


def levels(grade):
    """A Florida grade as a catalog's levels: kindergarten is K, and high school (912) is grades 9 to 12."""
    return ["K"] if grade == 0 else ["9", "10", "11", "12"] if grade == 912 else [str(grade)]


def best_math():
    best = json.loads((REFERENCE / "best-math.json").read_text(encoding="utf-8"))
    access = json.loads((REFERENCE / "best-access.json").read_text(encoding="utf-8"))
    source = best["source"]
    points = {}
    for code, point in access["access_points"].items():
        points.setdefault(point["benchmark"], []).append((code, point))
    entries = []
    for benchmark in best["benchmarks"]:
        entries.append({"code": benchmark["code"], "kind": "standard", "text": benchmark["summary"],
                        "levels": levels(benchmark["grade"]), "domain": best["strands"][benchmark["strand"]],
                        "cluster": best["standards"][benchmark["standard"]], "url": f"{source['pdf']}#page={benchmark['page']}"})
        # Each access point follows the benchmark it is the access point of, with that benchmark's grade.
        for code, point in points.pop(benchmark["code"], []):
            entries.append({"code": code, "kind": "access_point",
                            "text": f"An access point of {benchmark['code']}, for students taught on Florida's alternate "
                                    f"standards. {benchmark['code']} is: {benchmark['summary']} The access point's own "
                                    f"wording is on page {point['page']} of Florida's Access Points.",
                            "levels": levels(benchmark["grade"]), "parent": benchmark["code"],
                            "url": f"{access['source']['access_points']}#page={point['page']}"})
    if points:
        raise SystemExit(f"best-access.json has access points of benchmarks best-math.json does not list: {', '.join(sorted(points))}")
    for code, (english, spanish) in PRACTICES.items():
        page = access["practice_pages"][code]
        entries.append({"code": code, "kind": "practice", "text": english, "translations": {"es": spanish},
                        "url": f"{access['source']['practices']}#page={page}"})
    return {
        "schema_version": 1,
        "id": "us-fl.best-math-2025",
        "name": "Florida's B.E.S.T. Standards for Mathematics",
        "short_name": "Florida B.E.S.T.",
        "jurisdiction": "US-FL",
        "edition": "2025",
        "headings": {"standards": {"en": "Florida B.E.S.T. benchmarks", "es": "Puntos de referencia B.E.S.T. de Florida"},
                     "practices": {"en": "Florida thinking and reasoning practices",
                                   "es": "Prácticas de pensamiento y razonamiento de Florida"}},
        "source": {"document": "Florida's B.E.S.T. Standards for Mathematics (July 2025), and B.E.S.T. Mathematics Access "
                               "Points - Alternate Academic Achievement Standards (AP-AAAS), Kindergarten-12",
                   "url": source["url"], "pdf": source["pdf"], "retrieved": source["read_on"],
                   "note": "Built by tools/build_catalogs.py from reference/best-math.json and reference/best-access.json. "
                           "Kindergarten is K and high school (MA.912) is levels 9 to 12. An access point has its "
                           "benchmark's levels and names it as parent. An entry's url is its page in Florida's document.",
                   "license": LICENSE},
        "text_on_pages": True,
        "entries": entries,
    }


def early_learning():
    early = json.loads((REFERENCE / "early-learning-math.json").read_text(encoding="utf-8"))
    source = early["source"]
    return {
        "schema_version": 1,
        "id": "us-fl.early-learning-math-2017",
        "name": "Florida Early Learning and Developmental Standards, 4 Years Old to Kindergarten: Mathematical Thinking",
        "short_name": "Florida Early Learning",
        "jurisdiction": "US-FL",
        "edition": "2017",
        "headings": {"standards": {"en": "Florida early learning standards",
                                   "es": "Estándares de aprendizaje temprano de Florida"}},
        "source": {"document": f"{source['document']}, {source['publisher']}", "url": source["url"],
                   "retrieved": source["read_on"],
                   "note": "Built by tools/build_catalogs.py from reference/early-learning-math.json: the Mathematical "
                           "Thinking domain (V) for the age band 4 years to kindergarten. The same code in a younger "
                           "age band is a different standard.",
                   "license": LICENSE.replace("Florida Department of Education's", "Division of Early Learning's")},
        "text_on_pages": True,
        "entries": [{"code": standard["code"], "kind": "standard", "text": standard["summary"], "levels": ["PK"],
                     "domain": "Mathematical Thinking", "cluster": standard["component"]} for standard in early["standards"]],
    }


def catalogs():
    return {"us-fl.best-math-2025.json": best_math(), "us-fl.early-learning-math-2017.json": early_learning()}


def text(catalog):
    return json.dumps(catalog, indent=2, ensure_ascii=False) + "\n"


def main(check):
    stale = []
    for name, catalog in catalogs().items():
        path = STANDARDS / name
        if check:
            if not path.is_file() or path.read_text(encoding="utf-8") != text(catalog):
                stale.append(name)
        else:
            path.write_text(text(catalog), encoding="utf-8")
            print(f"{path.relative_to(ROOT)}  ({len(catalog['entries'])} entries)")
    for name in stale:
        print(f"differs from its sources or is missing: reference/standards/{name}")
    return 1 if stale else 0


if __name__ == "__main__":
    sys.exit(main("--check" in sys.argv[1:]))

"""Build the standards map: every Florida B.E.S.T. math benchmark from grade 3 through high school, by strand and grade,
with the mistakes students commonly make on each as lesson ideas a teacher can turn into a request.

    python3 build_map.py [--out standards-map.html] [--fragment]

The page needs nothing installed and loads nothing but fonts. With --fragment it is written as an
artifact for claude.ai or Claude Code. It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE / "web" if (HERE / "web").exists() else HERE.parent / "web"
REFERENCE = HERE.parent / "reference"
STRAND_ORDER = ("NSO", "FR", "AR", "F", "M", "GR", "T", "DP", "FL", "LT", "C")
MISTAKES_PER_TOPIC = 4
FONTS = "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&display=swap"


class MapError(Exception):
    """The reference data cannot be put together into a map."""


def _topics():
    found = {}
    for path in sorted((REFERENCE / "topics").glob("*.json")):
        for topic in json.loads(path.read_text(encoding="utf-8")):
            found[topic["id"]] = topic
    return found


def mapping_on_disk():
    """The reviewed benchmark-to-topic mapping, if the reference folder has one."""
    path = REFERENCE / "best-topics.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def _rank(standard):
    """Where a standard sits in Florida's order: its grade, with high school (MA.912) after grade 8."""
    grade = int(standard.split(".")[1])
    return 9 if grade == 912 else grade


def links(benchmarks):
    """Links between standards: A leads to B when a topic of A is a prerequisite of a topic of B in the topic graph.

    Florida does not publish prerequisites, so this is the only source. Only links that go forward through the
    grades are kept: a topic matched to standards in two grades would otherwise make links run backwards.
    "required" (a hard prerequisite somewhere between them) wins over "helps" (only soft ones).
    """
    graph = json.loads((REFERENCE / "graph.json").read_text(encoding="utf-8"))["topics"]
    standards_of = {}
    for benchmark in benchmarks:
        for topic in benchmark["topics"]:
            standards_of.setdefault(topic, set()).add(benchmark["standard"])
    found = {}
    for topic, info in graph.items():
        for needed, strength in info["needs"]:
            for before in standards_of.get(needed, ()):
                for after in standards_of.get(topic, ()):
                    if _rank(before) < _rank(after):
                        kind = "required" if strength == "hard" else "helps"
                        if found.get((before, after)) != "required":
                            found[(before, after)] = kind
    return [[before, after, kind] for (before, after), kind in sorted(found.items())]


def data(mapping):
    reference = json.loads((REFERENCE / "best-math.json").read_text(encoding="utf-8"))
    topics = _topics()
    used = {}
    benchmarks = []
    for benchmark in reference["benchmarks"]:
        ids = list(mapping.get(benchmark["code"], []))
        for topic_id in ids:
            if topic_id not in topics:
                raise MapError(f"{benchmark['code']} is mapped to {topic_id}, which is not a topic in the reference.")
            topic = topics[topic_id]
            used[topic_id] = {
                "name": topic["name"], "ages": topic["ages"],
                "mistakes": [{"pattern": m["pattern"], "shows_as": m.get("shows_as"), "next_move": m.get("next_move")}
                             for m in topic["mistakes"][:MISTAKES_PER_TOPIC]],
            }
        benchmarks.append({**benchmark, "topics": ids})
    strands = {code: reference["strands"][code] for code in STRAND_ORDER if code in reference["strands"]}
    descriptions = reference.get("standard_descriptions", {})
    pages = reference.get("standard_pages", {})
    details = {code: {"description": descriptions.get(code, ""), "page": pages.get(code)} for code in reference["standards"]}
    return {
        "grades": sorted({b["grade"] for b in benchmarks}),
        "strands": strands,
        "standards": reference["standards"],
        "benchmarks": benchmarks,
        "topics": used,
        "details": details,
        "links": links(benchmarks),
        "source": reference["source"],
    }


def _safe_json(value):
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\u0021--")


BODY = """<div class="map-wrap">
  <header class="map-head">
    <p class="eyebrow">Florida B.E.S.T. Mathematics · grade 3 to high school</p>
    <h1>Standards Map</h1>
    <p class="lede">Choose what to teach. Cards shows each standard with a link to its page in Florida's official document;
    Connections shows how the standards build on one another from grade 3 to high school. Open a standard to see its benchmarks
    and the mistakes students commonly make with them. Each mistake can become a lesson pack: copy the request and give it to
    the Math Challenge Kit.</p>
  </header>
  <div class="map-tools">
    <div class="seg views" role="group" aria-label="View">
      <button type="button" data-view="cards" aria-pressed="true">Cards</button>
      <button type="button" data-view="connections" aria-pressed="false">Connections</button>
    </div>
    <label class="search"><span>Find</span><input id="map-search" type="search" placeholder="ratio, fractions, area, MA.6.AR.3" autocomplete="off"></label>
    <div class="chips" role="group" aria-label="Grades" id="map-grades"></div>
    <div class="chips" role="group" aria-label="Strands" id="map-strands"></div>
  </div>
  <div id="map-cards"></div>
  <section id="map-graph" aria-label="How the standards connect across the grades" hidden></section>
  <footer class="map-foot" id="map-foot"></footer>
</div>
<div id="map-backdrop" hidden></div>
<aside class="panel" id="map-panel" role="dialog" aria-modal="true" aria-labelledby="map-panel-title" hidden>
  <div class="panel-bar"><button type="button" id="map-close">Close</button></div>
  <div id="map-detail"></div>
</aside>"""


def build(mapping=None, fragment=False):
    """Return the map page as text."""
    payload = data(mapping if mapping is not None else mapping_on_disk())
    css = (WEB / "map.css").read_text(encoding="utf-8")
    script = (WEB / "map.js").read_text(encoding="utf-8").replace("</script", "<\\/script")
    head = "\n".join([
        "<title>Standards Map</title>",
        '<meta name="claude:viewport-fit-sides" content="cover">',
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        f'<link rel="stylesheet" href="{FONTS}">',
        f"<style>{css}</style>",
    ])
    body = "\n".join([BODY, f'<script type="application/json" id="map-data">{_safe_json(payload)}</script>', f"<script>{script}</script>"])
    if fragment:
        return head + "\n" + body + "\n"
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            f"{head}\n</head>\n<body>\n{body}\n</body>\n</html>\n")


def main(arguments):
    parser = argparse.ArgumentParser(description="Build the standards map.")
    parser.add_argument("--out", default="standards-map.html")
    parser.add_argument("--fragment", action="store_true", help="write the page as an artifact: no <html>, <head> or <body>")
    options = parser.parse_args(arguments)
    try:
        page = build(fragment=options.fragment)
    except (MapError, OSError, KeyError) as error:
        print(f"MAP NOT BUILT. {error}")
        return 1
    Path(options.out).write_text(page, encoding="utf-8")
    print(f"{options.out}  ({len(page.encode('utf-8')) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

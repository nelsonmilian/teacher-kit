"""Build the standards map: every standard of every framework the kit has, by level and domain, with links to its
source. Florida's B.E.S.T. adds how its standards connect, from Florida's guides, and the mistakes students commonly
make on each benchmark, as lesson ideas a teacher can turn into a request.

    python3 build_map.py [--out standards-map.html] [--fragment] [--framework ID]

--framework builds the map of one framework, by its id (lookup.py frameworks lists them); left out, the map has every
framework the kit has, in the order the kit lists them, and the page switches between them. The page needs nothing
installed and loads nothing but fonts. With --fragment it is written as an artifact for claude.ai or Claude Code. It uses
only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import kit_data  # noqa: E402
import lookup
from shared import code_safe, json_safe

WEB = HERE / "web" if (HERE / "web").exists() else HERE.parent / "web"
REFERENCE = HERE.parent / "reference"
MISTAKES_PER_TOPIC = 4
FONTS = "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&display=swap"
# What the kit holds beside a framework's catalog, keyed by its codes: the links between its benchmarks that its
# guides list (Florida's B1G-M), and the topics whose common mistakes are lesson ideas for each benchmark.
SIDECARS = {lookup.FLORIDA: {"alignment": "best-alignment.json", "topics": "best-topics.json"}}


class MapError(Exception):
    """The reference data cannot be put together into a map."""


def _topics():
    found = {}
    pack = kit_data.scan_profile().get("topics")
    if pack:
        tdir = pack["pack_dir"] / "topics"
    elif kit_data.repo_fallback_enabled():
        tdir = REFERENCE / "topics"
    else:
        return found
    if not tdir.is_dir():
        return found
    for path in sorted(tdir.glob("*.json")):
        for topic in json.loads(path.read_text(encoding="utf-8")):
            found[topic["id"]] = topic
    return found


def _sidecar(framework, kind, empty):
    scan = kit_data.scan_profile()
    if kind == "alignment":
        pack = scan["alignment"].get(framework)
        if pack:
            return json.loads(pack["data_path"].read_text(encoding="utf-8"))
    elif kind == "topics":
        pack = scan["topics_map"].get(framework)
        if pack:
            return json.loads(pack["data_path"].read_text(encoding="utf-8"))
    if not kit_data.repo_fallback_enabled():
        return empty
    name = SIDECARS.get(framework, {}).get(kind)
    path = REFERENCE / name if name else None
    return json.loads(path.read_text(encoding="utf-8")) if path and path.exists() else empty


def mapping_on_disk(framework=lookup.FLORIDA):
    """The reviewed benchmark-to-topic mapping of a framework, if the reference folder has one."""
    return _sidecar(framework, "topics", {})


def _cycle(edges):
    """One cycle in a set of links, as a list of standards, or None."""
    after = {}
    for a, b in sorted(edges):
        after.setdefault(a, []).append(b)
    state, path = {}, []

    def visit(node):
        state[node] = "open"
        path.append(node)
        for nxt in after.get(node, ()):
            if state.get(nxt) == "open":
                return path[path.index(nxt):] + [nxt]
            if nxt not in state:
                found = visit(nxt)
                if found:
                    return found
        state[node] = "done"
        path.pop()
        return None

    for node in sorted(after):
        if node not in state:
            found = visit(node)
            if found:
                return found
    return None


def links(benchmarks, alignment, rank, banded):
    """Links between standards from a framework's vertical alignment, and the column each standard sits in.

    Benchmark A leads to benchmark B when a guide lists A among B's previous benchmarks or B among A's next ones;
    their standards are then linked. rank gives each standard's level, in order; a level of one grade takes a column,
    so links within it, or backward, are dropped. A band of several grades or courses (banded), as Florida's high
    school is, has its standards put in order by the links themselves: where two standards point both ways, the
    direction more benchmark links support wins (a tie drops both), any cycle loses its weakest link, and each
    standard's column is the longest chain of links before it. Returns (links, order, dropped).
    """
    standard = {b["code"]: b["standard"] for b in benchmarks}
    support = {}
    for focus, lists in alignment.items():
        for before in lists["previous"]:
            pair = (standard[before], standard[focus])
            support[pair] = support.get(pair, 0) + 1
        for after in lists["next"]:
            pair = (standard[focus], standard[after])
            support[pair] = support.get(pair, 0) + 1
    kept, dropped = {}, 0
    for (a, b), n in support.items():
        if a == b:
            continue
        if rank(a) < rank(b) or (rank(a) == rank(b) and banded(a) and n > support.get((b, a), 0)):
            kept[(a, b)] = n
        else:
            dropped += 1
    while True:
        cycle = _cycle(kept)
        if not cycle:
            break
        weakest = min(zip(cycle, cycle[1:]), key=lambda pair: (kept[pair], pair))
        del kept[weakest]
        dropped += 1
    level = {}

    def depth(code):
        if code not in level:
            level[code] = max((depth(a) + 1 for (a, b) in kept if b == code and rank(a) == rank(code)), default=0)
        return level[code]

    order = {}
    for code in sorted({b["standard"] for b in benchmarks}):
        order[code] = rank(code) + (depth(code) if banded(code) else 0)
    return [[a, b] for a, b in sorted(kept)], order, dropped


def _each_alone(clusters, rows, names):
    """The outline with each standard a card of its own, under its component: the links this project wrote are between
    single standards, and a card of several would hide most of them. Returns (domains, clusters, rows)."""
    domains = {code: one["name"] for code, one in clusters.items()}
    alone = {row["code"]: {"name": names[row["code"]], "band": row["band"], "domain": row["cluster"], "text": "", "url": ""}
             for row in rows}
    return domains, alone, [{**row, "domain": row["cluster"], "cluster": row["code"]} for row in rows]


def _ideas(benchmarks, mapping):
    """Each benchmark's topics from the mapping, and the topics used, with their first few mistakes."""
    topics, used = _topics(), {}
    for benchmark in benchmarks:
        benchmark["topics"] = list(mapping.get(benchmark["code"], []))
        for topic_id in benchmark["topics"]:
            if topic_id not in topics:
                raise MapError(f"{benchmark['code']} is mapped to {topic_id}, which is not a topic in the reference.")
            topic = topics[topic_id]
            used[topic_id] = {
                "name": topic["name"], "ages": topic["ages"],
                "mistakes": [{"pattern": m["pattern"], "shows_as": m.get("shows_as"), "next_move": m.get("next_move")}
                             for m in topic["mistakes"][:MISTAKES_PER_TOPIC]],
            }
    return used


class _Links:
    """Links kept short: one to a page of a document the framework links many times is [document, page], the document
    named once in docs; any other link is itself."""

    def __init__(self):
        self.docs = []

    def __call__(self, url):
        base, page = url.rsplit("#page=", 1) if "#page=" in url else (url, "")
        if not page.isdigit():
            return url
        if base not in self.docs:
            self.docs.append(base)
        return [self.docs.index(base), int(page)]


def _prefix(codes):
    """The start every code of a framework shares, up to a separator (MA. for Florida's), which a card leaves out."""
    common = codes[0] if codes else ""
    for code in codes[1:]:
        while not code.startswith(common):
            common = common[:-1]
    cut = max(common.rfind(mark) for mark in ".-(") + 1
    return common[:cut]


def framework(book, mapping=None):
    """One framework's map: its levels, domains, clusters (the cards) and standards, each standard's access points and
    the framework's practices, and what the kit holds beside its catalog. A framework whose terms keep its wording off a
    page (text_on_pages) has its codes and links on the map and not its words."""
    bands, domains, clusters, rows = lookup.outline(book)
    prerequisites = lookup.load_prerequisites(book.id, REFERENCE)
    if prerequisites:
        domains, clusters, rows = _each_alone(clusters, rows, prerequisites["names"])
    text, link = book.text_on_pages, _Links()
    benchmarks = [{"code": row["code"], "grade": row["band"], "strand": row["domain"], "standard": row["cluster"],
                   "summary": row["text"] if text else "", "link": link(row["url"])} for row in rows]
    used = _ideas(benchmarks, mapping_on_disk(book.id) if mapping is None else mapping)
    access = {}
    for entry in book.entries:
        if entry["kind"] == "access_point" and entry.get("parent"):
            access.setdefault(entry["parent"], []).append([entry["code"], link(book.link(entry))])
    source = book.data["source"]
    members = {}
    for row in rows:
        members.setdefault(row["cluster"], []).append(row["code"])
    # A cluster is shown by its own code where the catalog lists its clusters, else by its first and last standards'.
    shown = {code: code if code in book.clusters_by_code else " – ".join(dict.fromkeys((codes[0], codes[-1]))) for code, codes in members.items()}
    heading = book.heading("standards", "en") or ""
    out = {
        "id": book.id, "name": book.name, "short": book.data["short_name"], "text": text,
        # What the framework calls one of its standards, as its heading words them: Florida's are benchmarks.
        "noun": "benchmark" if heading.endswith("benchmarks") else "standard",
        "prefix": _prefix([row["code"] for row in rows]),
        "source": {"document": source["document"], "url": source["url"], "pdf": source.get("pdf", "")},
        "grades": list(bands), "gradeNames": bands, "strands": domains,
        # A card's title is its cluster's name, or its domain's where the framework's wording stays off the page.
        "standards": {code: (one["name"] if text else domains.get(one["domain"], "") or bands[one["band"]]) or shown[code]
                      for code, one in clusters.items()},
        "details": {code: {"grade": one["band"], "strand": one["domain"], "code": shown[code],
                           "key": code if code in book.clusters_by_code else min(members[code]),
                           "authored": code in book.clusters_by_code,
                           "description": one["text"] if text else "",
                           **({"link": link(one["url"])} if one["url"] else {})} for code, one in clusters.items()},
        "benchmarks": benchmarks, "topics": used, "access": access,
        # Every practice, each once: one the catalog gives a level or a course belongs to that level's map (grade).
        "practices": [{"code": entry["code"], "words": book.summary(entry, "en"), "link": link(book.link(entry)),
                       **({"grade": lookup.band(entry)} if lookup.band(entry) else {})}
                      for entry in book.entries if entry["kind"] == "practice"],
    }
    out["docs"] = link.docs
    alignment = _sidecar(book.id, "alignment", None)
    if alignment:
        place = {code: list(bands).index(one["band"]) for code, one in clusters.items()}
        linked, order, dropped = links(benchmarks, alignment["benchmarks"], place.get, lambda code: "-" in clusters[code]["band"])
        out.update(links=linked, order=order, spread=[key for key in bands if "-" in key],
                   alignment={**alignment["source"], "dropped": dropped})
    if prerequisites:
        # One band, so its standards are put in order by the links themselves, as Florida's high school is.
        listed = {code: {"previous": [], "next": []} for code in clusters}
        for one in prerequisites["links"]:
            listed[one["to"]]["previous"].append(one["from"])
        linked, order, dropped = links(benchmarks, listed, lambda code: 0, lambda code: True)
        if dropped:
            raise MapError(f"{dropped} of the prerequisite links of {book.id} contradict another.")
        said = {(one["from"], one["to"]): one for one in prerequisites["links"]}
        out.update(links=[[a, b, said[a, b]["strength"], said[a, b]["why"], said[a, b]["basis"]] for a, b in linked], order=order,
                   spread=list(bands), alignment={**prerequisites["source"], "dropped": 0})
    return out


def data(mapping=None, frameworks=None, standards_dir=None):
    """The map's data: each framework's map, in the order the kit lists them. mapping: Florida's benchmark-to-topic
    mapping in place of the one on disk."""
    books = [lookup.catalog(one, standards_dir) for one in (frameworks or lookup.installed(standards_dir))]
    return {"frameworks": [framework(book, mapping if book.id == lookup.FLORIDA else None) for book in books]}


def _safe_json(value):
    return json_safe(json.dumps(value, ensure_ascii=False))


BODY = """<div class="map-wrap">
  <header class="map-head">
    <p class="eyebrow" id="map-eyebrow"></p>
    <h1>Standards Map</h1>
    <p class="lede">Choose what to teach. Cards shows each group of standards with a link to its source; where the kit
    has a framework's links between its standards, Connections shows how they build on one another across the grades.
    Open a card to see its standards and the mistakes students commonly make with them, where the kit has them. Each
    can become a lesson pack: copy the request and give it to the Teacher Kit.</p>
  </header>
  <div class="map-tools">
    <label class="search" id="map-frameworks" hidden><span>Framework</span><select id="map-framework"></select></label>
    <div class="seg views" role="group" aria-label="View">
      <button type="button" data-view="cards" aria-pressed="true">Cards</button>
      <button type="button" data-view="connections" aria-pressed="false">Connections</button>
    </div>
    <label class="search"><span>Find</span><input id="map-search" type="search" placeholder="ratio, fractions, area, a code" autocomplete="off"></label>
    <div class="chips" role="group" aria-label="Grades" id="map-grades"></div>
    <div class="chips" role="group" aria-label="Domains" id="map-strands"></div>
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


def build(mapping=None, fragment=False, frameworks=None, standards_dir=None):
    """Return the map page as text."""
    payload = data(mapping, frameworks, standards_dir=standards_dir)
    css = (WEB / "map.css").read_text(encoding="utf-8")
    script = code_safe((WEB / "map.js").read_text(encoding="utf-8"))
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
    parser.add_argument("--framework", action="append", help="the framework to map, by its id (lookup.py frameworks lists "
                                                             "them); give it more than once for several.")
    parser.add_argument("--all", action="store_true", help="map every installed framework")
    parser.add_argument("--profile", help="data profile directory (default: KIT_PROFILE or ~/.teacher-kit)")
    options = parser.parse_args(arguments)
    if options.profile:
        os.environ["KIT_PROFILE"] = options.profile
    selected = options.framework
    if not selected and not options.all:
        known = lookup.installed()
        if not known:
            print("MAP NOT BUILT. No standards packs are installed. Run `python3 scripts/kit_data.py install --framework ID`.")
            return 1
        if len(known) == 1:
            selected = known
        else:
            active = kit_data.active_framework()
            if active and active in known:
                selected = [active]
            else:
                print(f"MAP NOT BUILT. Specify --framework ID (or --all). Installed: {', '.join(known)}.")
                return 1
    try:
        page = build(fragment=options.fragment, frameworks=selected)
    except (MapError, OSError, KeyError, lookup.CatalogError) as error:
        print(f"MAP NOT BUILT. {error}")
        return 1
    Path(options.out).write_text(page, encoding="utf-8")
    print(f"{options.out}  ({len(page.encode('utf-8')) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

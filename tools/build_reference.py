"""Build reference/topics and reference/graph.json from a copy of Marble's os-taxonomy.

    python3 tools/build_reference.py /path/to/marble-os-taxonomy

It keeps the mathematics topics that reach age 5 or older: what each one is, what shows a child
has it, what it builds on, and the mistakes children commonly make. Marble's wording is copied
unchanged. Only the selection and the field names are ours. See reference/NOTICE.md.
"""
import json
import re
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
YOUNGEST = 5  # kindergarten starts at about age 5


def main(source):
    data = Path(source) / "data"
    topics = [topic for topic in json.loads((data / "topics.json").read_text(encoding="utf-8"))["topics"]
              if topic["subject"] == "Mathematics" and topic["ageRangeEnd"] >= YOUNGEST]
    kept = {topic["id"]: topic for topic in topics}
    research = {record["topicId"]: record
                for record in json.loads((data / "teaching-research.json").read_text(encoding="utf-8"))["records"]}
    links = json.loads((data / "dependencies.json").read_text(encoding="utf-8"))
    links = links if isinstance(links, list) else links["dependencies"]
    needs = {}
    for link in links:
        if link["topicId"] in kept and link["prerequisiteId"] in kept:
            needs.setdefault(link["topicId"], []).append((link["prerequisiteId"], link["strength"]))

    by_domain = {}
    for topic in sorted(topics, key=lambda topic: (topic["ageRangeStart"], topic["ageRangeEnd"], topic["name"])):
        mistakes = (research.get(topic["id"], {}).get("assess") or {}).get("errorPatterns") or []
        by_domain.setdefault(topic["domain"], []).append({
            "id": topic["id"],
            "name": topic["name"],
            "domain": topic["domain"],
            "ages": [topic["ageRangeStart"], topic["ageRangeEnd"]],
            "description": topic["description"],
            "evidence": topic["evidence"],
            "needs": [{"id": needed, "name": kept[needed]["name"], "strength": strength}
                      for needed, strength in needs.get(topic["id"], [])],
            "mistakes": [{"kind": mistake["kind"], "pattern": mistake["pattern"],
                          "shows_as": mistake.get("revealedBy"), "next_move": mistake.get("nextMove")}
                         for mistake in mistakes if mistake.get("pattern")],
        })

    (REFERENCE / "topics").mkdir(parents=True, exist_ok=True)
    for old in (REFERENCE / "topics").glob("*.json"):
        old.unlink()
    for domain, entries in by_domain.items():
        name = re.sub(r"[^a-z0-9]+", "-", domain.lower()).strip("-")
        (REFERENCE / "topics" / f"{name}.json").write_text(json.dumps(entries, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    graph = {
        "source": "Marble os-taxonomy, ODbL 1.0. See NOTICE.md.",
        "topics": {topic["id"]: {"name": topic["name"], "domain": topic["domain"],
                                 "ages": [topic["ageRangeStart"], topic["ageRangeEnd"]],
                                 "needs": [list(pair) for pair in needs.get(topic["id"], [])]}
                   for topic in sorted(topics, key=lambda topic: (topic["ageRangeStart"], topic["ageRangeEnd"], topic["name"]))},
    }
    (REFERENCE / "graph.json").write_text(json.dumps(graph, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    mistakes = sum(len(entry["mistakes"]) for entries in by_domain.values() for entry in entries)
    print(f"{len(topics)} topics in {len(by_domain)} files, {mistakes} common mistakes, {sum(map(len, needs.values()))} links")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

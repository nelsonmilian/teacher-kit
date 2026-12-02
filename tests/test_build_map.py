"""The standards map: every Florida benchmark for grades 3 to 8, laid out by strand and grade, with lesson ideas."""
import json
import re
import subprocess
import sys
from pathlib import Path

import build_map

ROOT = Path(__file__).parent.parent
SCRIPT = Path(build_map.__file__)
REFERENCE = json.loads((ROOT / "reference" / "best-math.json").read_text(encoding="utf-8"))


def data(html):
    raw = re.search(r'<script type="application/json" id="map-data">(.*?)</script>', html, re.S).group(1)
    return json.loads(raw.replace("<\\/", "</"))


def test_the_map_holds_every_benchmark_and_standard():
    found = data(build_map.build({}))
    assert len(found["benchmarks"]) == len(REFERENCE["benchmarks"]) == 565
    assert set(found["standards"]) == set(REFERENCE["standards"])
    assert found["grades"] == [3, 4, 5, 6, 7, 8, 912]


def test_the_map_reaches_high_school_with_its_own_strands():
    found = data(build_map.build({}))
    assert {"T", "FL", "LT", "C"} <= set(found["strands"])
    assert sum(1 for b in found["benchmarks"] if b["grade"] == 912) == 342


def test_a_benchmark_carries_the_mistakes_of_the_topics_it_is_mapped_to():
    topics = {t["id"]: t for path in (ROOT / "reference" / "topics").glob("*.json") for t in json.loads(path.read_text(encoding="utf-8"))}
    ratio = next(t for t in topics.values() if t["name"] == "Ratio Problems")
    found = data(build_map.build({"MA.6.AR.3.3": [ratio["id"]]}))
    entry = next(b for b in found["benchmarks"] if b["code"] == "MA.6.AR.3.3")
    assert entry["topics"] == [ratio["id"]]
    idea = found["topics"][ratio["id"]]
    assert idea["name"] == "Ratio Problems" and idea["mistakes"] and all(m["pattern"] for m in idea["mistakes"])


def test_only_topics_that_are_used_are_carried():
    found = data(build_map.build({}))
    assert found["topics"] == {}


def test_an_unknown_topic_in_the_mapping_is_refused():
    try:
        build_map.build({"MA.6.AR.3.3": ["mt_does_not_exist"]})
    except build_map.MapError as error:
        assert "mt_does_not_exist" in str(error)
    else:
        raise AssertionError("an unknown topic was accepted")


def test_a_full_page_and_an_artifact_page():
    full = build_map.build({})
    part = build_map.build({}, fragment=True)
    assert full.startswith("<!doctype html>")
    assert not re.search(r"<!doctype|<html[\s>]|<head[\s>]|<body[\s>]", part, re.I)
    assert part.startswith("<title>")


def test_the_page_says_where_the_ideas_come_from():
    page = build_map.build({})
    assert "Marble" in page and "CC BY-SA" in page and "fldoe.org" in page


def test_command_line_uses_the_mapping_in_the_reference_folder(tmp_path):
    out = tmp_path / "map.html"
    done = subprocess.run([sys.executable, str(SCRIPT), "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert 'id="map-data"' in out.read_text(encoding="utf-8")


def test_every_benchmark_and_standard_cites_its_page_in_the_official_document():
    found = data(build_map.build({}))
    assert found["source"]["pdf"].startswith("https://") and found["source"]["pdf"].endswith(".pdf")
    assert all(isinstance(b["page"], int) and 1 <= b["page"] <= 216 for b in found["benchmarks"])
    assert all(isinstance(d["page"], int) for d in found["details"].values())
    assert next(b for b in found["benchmarks"] if b["code"] == "MA.6.AR.3.1")["page"] == 78


def test_every_standard_has_a_one_sentence_description():
    found = data(build_map.build({}))
    assert set(found["details"]) == set(found["standards"])
    assert all(d["description"].startswith("Students") for d in found["details"].values())


def links():
    return data(build_map.build())["links"]


def rank(standard):
    grade = int(standard.split(".")[1])
    return 9 if grade == 912 else grade


def test_links_between_standards_come_from_the_topic_prerequisites():
    found = {(a, b): kind for a, b, kind in links()}
    assert found.get(("MA.3.FR.1", "MA.4.FR.2")) == "required"
    assert ("MA.4.FR.2", "MA.5.FR.2") in found


def test_every_link_goes_forward_through_the_grades():
    assert all(rank(a) < rank(b) for a, b, _ in links())


def test_a_link_is_listed_once_and_required_wins_over_helps():
    pairs = [(a, b) for a, b, _ in links()]
    assert len(pairs) == len(set(pairs))
    assert {kind for _, _, kind in links()} <= {"required", "helps"}

"""The standards map: every Florida benchmark from kindergarten to high school, laid out by strand and grade, with lesson ideas."""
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
    assert len(found["benchmarks"]) == len(REFERENCE["benchmarks"]) == 635
    assert set(found["standards"]) == set(REFERENCE["standards"])
    assert found["grades"] == [0, 1, 2, 3, 4, 5, 6, 7, 8, 912]      # kindergarten is grade 0, so it sorts first


def test_the_map_reaches_high_school_with_its_own_strands():
    found = data(build_map.build({}))
    assert {"T", "FL", "LT", "C"} <= set(found["strands"])
    assert sum(1 for b in found["benchmarks"] if b["grade"] == 912) == 337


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


def order():
    return data(build_map.build())["order"]


def test_links_between_standards_come_from_floridas_vertical_alignment():
    # The Grade 6 guide lists MA.5.NSO.1.4 as a previous benchmark of MA.6.NSO.1.1; Algebra 2 leads into calculus.
    found = {tuple(link) for link in links()}
    assert ("MA.5.NSO.1", "MA.6.NSO.1") in found
    assert ("MA.912.AR.5", "MA.912.C.2") in found


def test_every_calculus_standard_is_connected():
    linked = {code for link in links() for code in link}
    assert {"MA.912.C.1", "MA.912.C.2", "MA.912.C.3", "MA.912.C.4", "MA.912.C.5"} <= linked


def test_every_link_goes_forward_through_the_columns():
    place = order()
    assert all(place[a] < place[b] for a, b in links())


def test_kindergarten_to_grade_8_take_one_column_each_and_high_school_follows():
    place = order()
    assert place["MA.K.NSO.1"] == 0 and place["MA.1.FR.1"] == 1 and place["MA.3.FR.1"] == 3 and place["MA.8.AR.2"] == 8
    assert min(v for k, v in place.items() if ".912." in k) == 9


def test_links_reach_back_to_kindergarten():
    # The grade 1 guide lists counting to 100 (MA.K.NSO.2.1) before counting to 120 (MA.1.NSO.1.1).
    found = {tuple(link) for link in links()}
    assert ("MA.K.NSO.2", "MA.1.NSO.1") in found and ("MA.2.NSO.1", "MA.3.NSO.1") in found


def test_the_page_says_it_starts_at_kindergarten():
    page = build_map.build({})
    assert "kindergarten to high school" in page and "grade 3 to high school" not in page


def test_a_link_is_listed_once_and_never_both_ways():
    pairs = [tuple(link) for link in links()]
    assert len(pairs) == len(set(pairs))
    assert not any((b, a) in set(pairs) for a, b in pairs)


def test_a_benchmark_lists_its_access_points_and_the_page_names_the_practices():
    found = build_map.data({})
    assert found["access"]["MA.5.NSO.2.1"] == [["MA.5.NSO.2.AP.1", 38]]
    assert found["accessPdf"].endswith("5-5.pdf")
    assert [practice["code"] for practice in found["practices"]] == [f"MA.K12.MTR.{n}.1" for n in range(1, 8)]
    assert all(practice["page"] and practice["words"] for practice in found["practices"])
    script = (ROOT / "web" / "map.js").read_text(encoding="utf-8")
    assert "Access points: " in script and "thinking and reasoning practices" in script


def test_every_script_a_page_carries_parses():
    """A slip in one script stops the whole page it is in, and only a browser would see it: Node reads each first."""
    for script in sorted((ROOT / "web").glob("*.js")):
        done = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True)
        assert done.returncode == 0, f"{script.name}: {done.stderr.strip()}"

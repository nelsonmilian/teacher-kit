"""The standards map: every standard of every installed framework, laid out by domain and grade, with links and
lesson ideas when those optional data packs are installed."""
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

import build_map
import kit_data
import lookup

ROOT = Path(__file__).parent.parent
SCRIPT = Path(build_map.__file__)


def fl():
    return lookup.catalog(lookup.FLORIDA)


def every(html):
    raw = re.search(r'<script type="application/json" id="map-data">(.*?)</script>', html, re.S).group(1)
    return json.loads(raw.replace("<\\/", "</"))["frameworks"]


def data(html):
    """Florida's map, which comes first."""
    return every(html)[0]


def href(found, link):
    return link if isinstance(link, str) else f"{found['docs'][link[0]]}#page={link[1]}"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_map_holds_every_benchmark_and_standard():
    book = fl()
    found = data(build_map.build({}))
    assert len(found["benchmarks"]) == sum(entry["kind"] == "standard" for entry in book.entries) == 635
    assert set(found["standards"]) == {cluster["code"] for cluster in book.data["clusters"]} and len(found["standards"]) == 144
    assert found["grades"] == ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9-12"]


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "standards:us-ca.ccssm-2013",
    "standards:us-ma.frameworks-math-2017",
    "standards:us-tx.teks-math-2025",
)
def test_the_map_has_every_framework_the_kit_has_and_each_alone_on_asking():
    frameworks = every(build_map.build({}))
    assert [one["id"] for one in frameworks] == lookup.installed()
    for one in frameworks:
        book = lookup.catalog(one["id"])
        assert len(one["benchmarks"]) == sum(entry["kind"] == "standard" for entry in book.entries), one["id"]
        assert {b["standard"] for b in one["benchmarks"]} == set(one["standards"]) == set(one["details"])
        assert {b["grade"] for b in one["benchmarks"]} == set(one["grades"])
        assert all(b["strand"] in one["strands"] for b in one["benchmarks"] if b["strand"])
        assert all(bool(b["summary"]) == book.text_on_pages for b in one["benchmarks"]), one["id"]
    alone = every(build_map.build({}, frameworks=["us-ca.ccssm-2013"]))
    assert [one["id"] for one in alone] == ["us-ca.ccssm-2013"] and "links" not in alone[0]
    texas = next(one for one in frameworks if one["id"] == "us-tx.teks-math-2025")
    assert texas["grades"][:9] == ["K", "1", "2", "3", "4", "5", "6", "7", "8"] and "Algebra I" in texas["grades"]
    early_fw = next(one for one in frameworks if one["id"] == lookup.EARLY)
    assert early_fw["grades"] == ["PK"] and early_fw["gradeNames"] == {"PK": "pre-K"} and len(early_fw["benchmarks"]) == 23
    massachusetts = next(one for one in frameworks if one["id"] == "us-ma.frameworks-math-2017")
    assert massachusetts["grades"][0] == "PK" and not any(b["summary"] for b in massachusetts["benchmarks"])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_map_reaches_high_school_with_its_own_strands():
    found = data(build_map.build({}))
    assert {"T", "FL", "LT", "C"} <= set(found["strands"])
    assert list(found["strands"])[:3] == ["NSO", "FR", "AR"]
    assert sum(1 for b in found["benchmarks"] if b["grade"] == "9-12") == 337


@pytest.mark.data("standards:us-fl.best-math-2025", "topics")
def test_a_benchmark_carries_the_mistakes_of_the_topics_it_is_mapped_to():
    tdir = kit_data.scan_profile()["topics"]["pack_dir"] / "topics"
    topics = {t["id"]: t for path in tdir.glob("*.json") for t in json.loads(path.read_text(encoding="utf-8"))}
    ratio = next(t for t in topics.values() if t["name"] == "Ratio Problems")
    found = data(build_map.build({"MA.6.AR.3.3": [ratio["id"]]}))
    entry = next(b for b in found["benchmarks"] if b["code"] == "MA.6.AR.3.3")
    assert entry["topics"] == [ratio["id"]]
    idea = found["topics"][ratio["id"]]
    assert idea["name"] == "Ratio Problems" and idea["mistakes"] and all(m["pattern"] for m in idea["mistakes"])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_only_topics_that_are_used_are_carried():
    found = data(build_map.build({}))
    assert found["topics"] == {}


@pytest.mark.data("standards:us-fl.best-math-2025", "topics")
def test_an_unknown_topic_in_the_mapping_is_refused():
    with pytest.raises(build_map.MapError, match="mt_does_not_exist"):
        build_map.build({"MA.6.AR.3.3": ["mt_does_not_exist"]})


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_full_page_and_an_artifact_page():
    full = build_map.build({})
    part = build_map.build({}, fragment=True)
    assert full.startswith("<!doctype html>")
    assert not re.search(r"<!doctype|<html[\s>]|<head[\s>]|<body[\s>]", part, re.I)
    assert part.startswith("<title>")


@pytest.mark.data("standards:us-fl.best-math-2025", "topics", "topics-map:us-fl.best-math-2025")
def test_the_page_says_where_the_ideas_come_from():
    page = build_map.build()
    assert "Marble" in page and "CC BY-SA" in page and "fldoe.org" in page


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_command_line_uses_the_mapping_in_the_reference_folder(tmp_path):
    out = tmp_path / "map.html"
    done = subprocess.run([sys.executable, str(SCRIPT), "--framework", lookup.FLORIDA, "--out", str(out)], capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr
    assert 'id="map-data"' in out.read_text(encoding="utf-8")


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_every_benchmark_and_standard_cites_its_page_in_the_official_document():
    found = data(build_map.build({}))
    pdf = found["source"]["pdf"]
    assert pdf.startswith("https://") and pdf.endswith(".pdf") and found["docs"][0] == pdf
    assert all(b["link"][0] == 0 and 1 <= b["link"][1] <= 216 for b in found["benchmarks"])
    assert all(d["link"][0] == 0 for d in found["details"].values())
    assert href(found, next(b for b in found["benchmarks"] if b["code"] == "MA.6.AR.3.1")["link"]) == f"{pdf}#page=78"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_every_standard_has_a_one_sentence_description():
    found = data(build_map.build({}))
    assert set(found["details"]) == set(found["standards"])
    assert all(d["description"].startswith("Students") for d in found["details"].values())


def links():
    return data(build_map.build())["links"]


def order():
    return data(build_map.build())["order"]


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "alignment:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "prerequisites:us-fl.early-learning-math-2017",
)
def test_only_a_framework_with_links_between_its_standards_has_them():
    assert [one["id"] for one in every(build_map.build()) if "links" in one] == [lookup.FLORIDA, lookup.EARLY]


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_links_between_standards_come_from_floridas_vertical_alignment():
    found = {tuple(link) for link in links()}
    assert ("MA.5.NSO.1", "MA.6.NSO.1") in found
    assert ("MA.912.AR.5", "MA.912.C.2") in found


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_every_calculus_standard_is_connected():
    linked = {code for link in links() for code in link}
    assert {"MA.912.C.1", "MA.912.C.2", "MA.912.C.3", "MA.912.C.4", "MA.912.C.5"} <= linked


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_every_link_goes_forward_through_the_columns():
    place = order()
    assert all(place[a] < place[b] for a, b in links())


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_kindergarten_to_grade_8_take_one_column_each_and_high_school_follows():
    place = order()
    assert place["MA.K.NSO.1"] == 0 and place["MA.1.FR.1"] == 1 and place["MA.3.FR.1"] == 3 and place["MA.8.AR.2"] == 8
    assert min(v for k, v in place.items() if ".912." in k) == 9


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_links_reach_back_to_kindergarten():
    found = {tuple(link) for link in links()}
    assert ("MA.K.NSO.2", "MA.1.NSO.1") in found and ("MA.2.NSO.1", "MA.3.NSO.1") in found


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_page_says_it_starts_at_kindergarten():
    found = data(build_map.build({}))
    assert found["gradeNames"][found["grades"][0]] == "kindergarten" and found["gradeNames"][found["grades"][-1]] == "high school"
    assert "contentName(D.grades[0])" in (ROOT / "web" / "map.js").read_text(encoding="utf-8")


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_a_link_is_listed_once_and_never_both_ways():
    pairs = [tuple(link) for link in links()]
    assert len(pairs) == len(set(pairs))
    assert not any((b, a) in set(pairs) for a, b in pairs)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_benchmark_lists_its_access_points_and_the_page_names_the_practices():
    found = build_map.data({})["frameworks"][0]
    [[code, link]] = found["access"]["MA.5.NSO.2.1"]
    assert code == "MA.5.NSO.2.AP.1" and href(found, link).endswith("5-5.pdf#page=38")
    assert [practice["code"] for practice in found["practices"]] == [f"MA.K12.MTR.{n}.1" for n in range(1, 8)]
    assert all(practice["link"] and practice["words"] for practice in found["practices"])
    script = (ROOT / "web" / "map.js").read_text(encoding="utf-8")
    assert "Access points: " in script and "Its practices" in script


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "standards:us-ca.ccssm-2013",
    "standards:us-ma.frameworks-math-2017",
    "standards:us-tx.teks-math-2025",
)
def test_every_entry_of_every_framework_is_on_the_map_once_and_each_practice_at_its_level():
    placed = []
    for found in every(build_map.build({})):
        placed += [(found["id"], one["code"], "standard") for one in found["benchmarks"]]
        placed += [(found["id"], code, "access_point") for points in found["access"].values() for code, _ in points]
        placed += [(found["id"], one["code"], "practice") for one in found["practices"]]
        assert all(one.get("grade", found["grades"][0]) in found["grades"] for one in found["practices"]), found["id"]
    assert len(placed) == len(set(placed))
    expected = [(framework, entry["code"], entry["kind"]) for framework in lookup.installed()
                for entry in lookup.catalog(framework).entries]
    assert sorted(placed) == sorted(expected)
    kinds = [kind for _, _, kind in placed]
    assert (kinds.count("standard"), kinds.count("access_point"), kinds.count("practice")) == (2920, 484, 171)
    texas = every(build_map.build({}))[lookup.installed().index("us-tx.teks-math-2025")]
    assert sum(1 for one in texas["practices"] if one.get("grade")) == 147
    assert sum(1 for one in texas["practices"] if one["grade"].rsplit(": ", 1)[-1] in ["K"] + [str(n) for n in range(1, 9)]) == 84


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_framework_whose_wording_stays_off_a_page_carries_none_of_it_in_the_data_either():
    book = fl()
    book.text_on_pages = False
    try:
        found = build_map.framework(book, {})
    finally:
        book.text_on_pages = True
    worded = {entry["text"] for entry in book.entries} | {one["text"] for one in book.data["clusters"]} | {one["name"] for one in book.data["clusters"]}
    shown = json.dumps(found, ensure_ascii=False)
    assert not [words for words in worded if len(words) > 30 and words in shown]
    assert not any(one["description"] for one in found["details"].values())
    assert not any(one["summary"] for one in found["benchmarks"]) and not any(one["words"] for one in found["practices"])


def test_every_script_a_page_carries_parses():
    for script in sorted((ROOT / "web").glob("*.js")):
        done = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True)
        assert done.returncode == 0, f"{script.name}: {done.stderr.strip()}"


def test_outline_reserves_authored_codes_keeps_hyphenated_courses_and_handles_minimal_entries():
    assert lookup.band_name("Pre-Calculus") == "Pre-Calculus"
    assert lookup.band_name("Pre-Calculus: 11-12") == "Pre-Calculus, grades 11 to 12"
    assert lookup.band_name("9-12") == "high school"
    assert lookup.band_name("K-2") == "grades K to 2"

    partial = {
        "schema_version": 1, "id": "test.partial-2026", "name": "Partial", "short_name": "Part",
        "jurisdiction": "US-XX", "edition": "2026", "headings": {"standards": {"en": "Standards"}},
        "source": {"document": "Doc", "url": "https://example.org/doc", "retrieved": "2026-12-19"},
        "domains": [{"code": "D2", "name": "Geometry"}],
        "clusters": [{"code": "C1", "name": "Lines", "domain": "Geometry", "levels": ["3"]}],
        "entries": [
            {"kind": "standard", "code": "A.1", "levels": ["3"], "domain": "Algebra", "text": "Solve equations."},
            {"kind": "standard", "code": "G.1", "levels": ["3"], "domain": "Geometry", "cluster": "Lines", "text": "Name lines."},
        ],
    }
    assert not lookup.catalog_problems(partial)
    _, domains, clusters, rows = lookup.outline(lookup.Catalog(partial))
    assert domains["D2"] == "Geometry" and "Algebra" in domains.values() and len(domains) == 2
    assert clusters["C1"]["name"] == "Lines" and len(clusters) == 2
    by_code = {r["code"]: r for r in rows}
    assert by_code["G.1"]["domain"] == "D2" and by_code["G.1"]["cluster"] == "C1"
    assert by_code["A.1"]["domain"] != "D2" and by_code["A.1"]["cluster"] != "C1"

    minimal = {
        "schema_version": 1, "id": "test.minimal-2026", "name": "Minimal", "short_name": "Min",
        "jurisdiction": "US-XX", "edition": "2026", "headings": {"standards": {"en": "Standards"}},
        "source": {"document": "Doc", "url": "https://example.org/doc", "retrieved": "2026-12-19"},
        "entries": [{"kind": "standard", "code": "M-1/2%a", "text": "Minimal standard."}],
    }
    assert not lookup.catalog_problems(minimal)
    for allow_text in (True, False):
        minimal["text_on_pages"] = allow_text
        found = build_map.framework(lookup.Catalog(minimal), {})
        cid = found["benchmarks"][0]["standard"]
        assert found["standards"][cid], (allow_text, found["standards"])
        assert found["details"][cid]["key"] == "M-1/2%a"


@pytest.mark.data("standards:us-ca.ccssm-2013")
def test_card_keys_stay_stable_when_catalog_order_changes():
    ca_path = kit_data.scan_profile()["standards"]["us-ca.ccssm-2013"]["data_path"]
    ca_data = json.loads(ca_path.read_text(encoding="utf-8"))
    normal = build_map.framework(lookup.Catalog(ca_data), {})
    reversed_data = {**ca_data, "entries": list(reversed(ca_data["entries"]))}
    reordered = build_map.framework(lookup.Catalog(reversed_data), {})
    key_for = lambda fw, code: fw["details"][next(b["standard"] for b in fw["benchmarks"] if b["code"] == code)]["key"]
    for code in ("K.CC.1", "A-APR.1", "4.NF.3.a"):
        assert key_for(normal, code) == key_for(reordered, code), code


def early():
    return next(one for one in every(build_map.build()) if one["id"] == lookup.EARLY)


def prerequisites():
    return json.loads(kit_data.scan_profile()["prerequisites"][lookup.EARLY]["data_path"].read_text(encoding="utf-8"))


@pytest.mark.data("standards:us-fl.early-learning-math-2017", "prerequisites:us-fl.early-learning-math-2017")
def test_each_early_learning_standard_is_a_card_of_its_own_under_its_component():
    found, codes = early(), [entry["code"] for entry in lookup.catalog(lookup.EARLY).entries]
    assert list(found["standards"]) == codes and [b["standard"] for b in found["benchmarks"]] == codes
    assert list(found["strands"].values()) == ["Number Sense", "Number and Operations", "Patterns", "Geometry",
                                               "Spatial Relations", "Measurement and Data"]
    assert all(found["details"][code]["key"] == code for code in codes)


@pytest.mark.data("standards:us-fl.early-learning-math-2017", "prerequisites:us-fl.early-learning-math-2017")
def test_every_early_learning_link_is_drawn_with_its_strength_and_reason_and_goes_forward():
    found, source = early(), prerequisites()
    assert found["links"] == sorted([one["from"], one["to"], one["strength"], one["why"], one["basis"]] for one in source["links"])
    assert all(found["order"][a] < found["order"][b] for a, b, *_ in found["links"])
    assert found["alignment"]["dropped"] == 0 and found["spread"] == ["PK"]
    assert "not an official Florida alignment" in found["alignment"]["name"]
    assert {code for link in found["links"] for code in link[:2]} == set(found["standards"])


@pytest.mark.data("prerequisites:us-fl.early-learning-math-2017")
def test_no_early_learning_link_repeats_what_needed_links_already_say():
    needed = {(one["from"], one["to"]) for one in prerequisites()["links"] if one["strength"] == "hard"}

    def reaches(a, b, without):
        return any(y == b or reaches(y, b, without) for x, y in needed - {without} if x == a)

    for one in prerequisites()["links"]:
        pair = (one["from"], one["to"])
        assert not reaches(*pair, pair), pair


@pytest.mark.data("standards:us-fl.early-learning-math-2017", "prerequisites:us-fl.early-learning-math-2017")
def test_a_slip_in_the_prerequisite_links_is_refused():
    book, good = lookup.catalog(lookup.EARLY), prerequisites()
    assert lookup.prerequisite_problems(good, book) == []
    first = good["links"][0]
    for change, said in (({"to": "V.A.9"}, "not a standard"), ({"to": first["from"]}, "to itself"), ({"strength": "firm"}, "strength"),
                         ({"why": ""}, "no why"), ({"basis": " "}, "no basis")):
        bad = {**good, "links": [{**first, **change}, *good["links"][1:]]}
        assert any(said in line for line in lookup.prerequisite_problems(bad, book)), change
    assert any("listed twice" in line for line in lookup.prerequisite_problems({**good, "links": good["links"] + [first]}, book))
    back = {**first, "from": "V.F.5", "to": "V.A.2"}
    assert any("in a circle" in line for line in lookup.prerequisite_problems({**good, "links": good["links"] + [back]}, book))
    assert lookup.prerequisite_problems({**good, "framework": lookup.FLORIDA}, book)
    assert lookup.prerequisite_problems({key: value for key, value in good.items() if key != "links"}, book)
    unsaid = {key: value for key, value in good["source"].items() if key != "project"}
    assert lookup.prerequisite_problems({**good, "source": unsaid}, book)
    assert lookup.prerequisite_problems({**good, "names": {"V.A.1": "See"}}, book)


@pytest.mark.data("standards:us-fl.early-learning-math-2017", "prerequisites:us-fl.early-learning-math-2017")
def test_lookup_says_what_an_early_learning_standard_builds_on_and_whose_links_they_are(capsys):
    assert lookup.main(["links", "V.A.4"]) == 0
    out = capsys.readouterr().out
    assert "Needed first" in out and "Helps" in out and "V.A.3" in out and "V.A.5" in out
    assert "not an official Florida alignment" in out and "B1G-M" not in out

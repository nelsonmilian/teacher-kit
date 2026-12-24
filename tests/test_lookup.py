"""Find a topic or a benchmark by a few words, so nobody has to read the whole reference."""
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

import kit_data
import lookup

SCRIPT = Path(lookup.__file__)

TOPICS = [
    {"id": "t1", "name": "Ratio Problems", "description": "Scale a recipe up or down with a table", "domain": "Ratio & Proportion",
     "ages": [10, 13], "evidence": [], "needs": [], "mistakes": [{"kind": "misconception", "pattern": "Adds the same amount to both parts"}]},
    {"id": "t2", "name": "Adding Fractions", "description": "Add fractions; compare with a ratio", "domain": "Fractions",
     "ages": [8, 11], "evidence": [], "needs": [], "mistakes": []},
    {"id": "t3", "name": "Area", "description": "Count unit squares", "domain": "Measurement",
     "ages": [8, 10], "evidence": [], "needs": [], "mistakes": []},
]
FL = lookup.FLORIDA
EARLY = lookup.EARLY
ALIGNMENT = {"MA.6.AR.3.2": {"previous": ["MA.6.AR.3.1"], "next": ["MA.7.AR.4.1", "MA.9.XX.1.1"]}}


def fl():
    return lookup.catalog(lookup.FLORIDA)


def codes(entries):
    return [entry["code"] for entry in entries]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_stated_grade_is_the_grade_of_one_of_the_benchmarks_cited():
    said = lookup.grade_and_citations(3, {FL: ["MA.6.AR.3.1", "MA.7.AR.4.1"]}, "the pack")
    assert said == ("grade = 3 is the grade of the content, and none of the pack's standards is a grade 3 standard: MA.6.AR.3.1 is grade 6, "
                    "MA.7.AR.4.1 is grade 7. Cite the standards the content meets, or state the grade they are from.")
    assert "is a kindergarten standard: MA.912.AR.1.2 is high school" in lookup.grade_and_citations("K", {FL: ["MA.912.AR.1.2"]}, "the plan")
    for grade, cited in ((6, ["MA.6.AR.3.1"]), (7, ["MA.6.AR.3.2", "MA.7.AR.4.1"]), ("K", ["MA.K.NSO.1.1"]), ("k", ["MA.K.NSO.1.1"]),
                         (0, ["MA.K.NSO.1.1"]), (912, ["MA.912.AR.1.2"]), (None, ["MA.6.AR.3.1"]), (3, ["MA.K12.MTR.6.1"])):
        assert lookup.grade_and_citations(grade, {FL: cited}, "the pack") is None, (grade, cited)
    assert [lookup.band_name(key) for key in ("PK", "K", "4", "9-12", "7-12")] == ["pre-K", "kindergarten", "grade 4", "high school", "grades 7 to 12"]


def test_topic_whose_name_matches_comes_before_one_that_only_mentions_the_word():
    assert [topic["id"] for topic in lookup.find_topics("ratio", TOPICS)] == ["t1", "t2"]


def test_every_word_must_match_when_some_topic_has_them_all():
    assert [topic["id"] for topic in lookup.find_topics("ratio recipe", TOPICS)] == ["t1"]


def test_search_ignores_capitals():
    assert [topic["id"] for topic in lookup.find_topics("AREA", TOPICS)] == ["t3"]


def test_search_with_no_match_finds_nothing():
    assert lookup.find_topics("calculus", TOPICS) == []


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_benchmarks_can_be_narrowed_to_one_grade():
    found = lookup.find_in_catalog("unit rate", fl(), grade=6)
    assert found and all(entry["levels"] == ["6"] for entry in found) and "MA.6.AR.3.2" in codes(found)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_kindergarten_is_asked_for_by_its_letter():
    assert lookup.grade_of("K") == lookup.grade_of("k") == 0 and lookup.grade_of("6") == 6 and lookup.grade_of("912") == 912
    assert codes(lookup.find_in_catalog("count up to 20 objects", fl(), grade=lookup.grade_of("K")))[0] == "MA.K.NSO.1.1"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_command_line_narrows_benchmarks_to_kindergarten():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "K"], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    found_codes = [line.split()[0] for line in done.stdout.splitlines() if line.startswith("MA.")]
    assert found_codes and all(code.startswith("MA.K.") for code in found_codes)


def test_a_grade_that_is_not_one_is_refused_in_plain_words():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "first"], capture_output=True, text=True)
    assert done.returncode != 0 and "K, 1 to 8, or 912" in done.stderr


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_start_of_a_code_finds_everything_under_it():
    found = codes(lookup.find_in_catalog("MA.6.AR.3", fl()))
    assert found[:2] == ["MA.6.AR.3.1", "MA.6.AR.3.AP.1"] and all(code.startswith("MA.6.AR.3.") for code in found)


@pytest.mark.data("topics")
def test_command_line_prints_a_topic_with_its_common_mistakes():
    done = subprocess.run([sys.executable, str(SCRIPT), "topic", "ratio problems"], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    assert "Ratio Problems" in done.stdout and "Common mistakes" in done.stdout


def test_a_word_inside_another_word_is_not_a_match():
    topics = TOPICS + [{"id": "t4", "name": "Choosing operations", "description": "Pick the operation for each step",
                        "domain": "Multiplication & Division", "ages": [8, 12], "evidence": [], "needs": [], "mistakes": []}]
    assert [topic["id"] for topic in lookup.find_topics("ratio", topics)] == ["t1", "t2"]


def test_a_word_matches_its_plural():
    assert [topic["id"] for topic in lookup.find_topics("fraction", TOPICS)] == ["t2"]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_word_itself_comes_before_a_longer_word_that_starts_with_it():
    found = lookup.find_in_catalog("ratio", fl(), grade=6, limit=40)
    words = [lookup._strength(lookup._words(entry["text"]), "ratio") for entry in found]
    assert 2 in words and 1 in words and words == sorted(words, reverse=True), "ratio and ratios before rational"


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_links_name_what_a_benchmark_builds_on_and_leads_to_from_floridas_guides():
    book = fl()
    before, after = lookup.links("MA.6.AR.3.2", ALIGNMENT, book)
    assert codes(before) == ["MA.6.AR.3.1"] and before[0]["text"] == book.by_code["MA.6.AR.3.1"]["text"]
    assert codes(after) == ["MA.7.AR.4.1", "MA.9.XX.1.1"] and after[1]["text"] == ""


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_benchmark_florida_lists_no_links_for_has_none():
    book = fl()
    assert lookup.links("MA.7.AR.4.1", ALIGNMENT, book) == ([book.by_code["MA.6.AR.3.2"]], [])
    assert lookup.links("MA.6.AR.3.1", ALIGNMENT, book) == ([], [book.by_code["MA.6.AR.3.2"]])
    assert lookup.links("MA.8.AR.1.1", ALIGNMENT, book) == ([], [])


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_florida_links_match_both_directions_of_best_alignment():
    book = fl()
    alignment = lookup.load_alignment()
    standards = [entry["code"] for entry in book.entries if entry["kind"] == "standard"]
    for code in standards:
        before, after = lookup.links(code, alignment, book)
        before_codes, after_codes = codes(before), codes(after)
        assert len(before_codes) == len(set(before_codes)), code
        assert len(after_codes) == len(set(after_codes)), code
        expected_before = {
            other for other in (
                set(alignment.get(code, {}).get("previous", []))
                | {other for other, lists in alignment.items() if code in lists["next"]}
            )
            if not lookup._runs_backward(other, code, book)
        }
        expected_after = {
            other for other in (
                set(alignment.get(code, {}).get("next", []))
                | {other for other, lists in alignment.items() if code in lists["previous"]}
            )
            if not lookup._runs_backward(code, other, book)
        }
        assert set(before_codes) == expected_before, code
        assert set(after_codes) == expected_after, code
    assert "MA.7.AR.2.2" in alignment["MA.912.GR.2.5"]["next"]
    assert "MA.912.GR.2.5" not in codes(lookup.links("MA.7.AR.2.2", alignment, book)[0])
    assert "MA.7.AR.2.2" not in codes(lookup.links("MA.912.GR.2.5", alignment, book)[1])
    g7_text = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.7.AR.2.2"], capture_output=True, text=True, check=True).stdout
    assert "MA.912.GR.2.5" not in g7_text
    g7_json = json.loads(subprocess.run([sys.executable, str(SCRIPT), "links", "MA.7.AR.2.2", "--json"],
                                        capture_output=True, text=True, check=True).stdout)
    assert "MA.912.GR.2.5" not in [item["code"] for item in g7_json["before"]]
    hs_text = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.912.GR.2.5"], capture_output=True, text=True, check=True).stdout
    assert "MA.7.AR.2.2" not in hs_text
    hs_json = json.loads(subprocess.run([sys.executable, str(SCRIPT), "links", "MA.912.GR.2.5", "--json"],
                                        capture_output=True, text=True, check=True).stdout)
    assert "MA.7.AR.2.2" not in [item["code"] for item in hs_json["after"]]
    before, after = lookup.links("MA.6.NSO.3.5", alignment, book)
    assert codes(before) == ["MA.4.FR.1.2"]
    assert codes(after) == ["MA.7.DP.2.2", "MA.7.DP.2.3", "MA.7.DP.2.4", "MA.7.NSO.1.2"]
    out = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.6.NSO.3.5"], capture_output=True, text=True, check=True).stdout
    assert "list no benchmarks" not in out
    assert "Listed only in the other benchmark's guide:" in out
    assert "MA.4.FR.1.2" in out and "MA.7.NSO.1.2" in out
    mixed = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.6.AR.3.2"], capture_output=True, text=True, check=True).stdout
    leads = mixed[mixed.index("Leads to:"):]
    marker = leads.index("Listed only in the other benchmark's guide:")
    assert leads.index("MA.7.AR.4.2") < marker
    for other in ("MA.7.AR.3.1", "MA.7.AR.4.4", "MA.912.FL.2.4"):
        assert leads.index(other) > marker


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "alignment:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "prerequisites:us-fl.early-learning-math-2017",
    "standards:us-ca.ccssm-2013",
    "standards:us-ma.frameworks-math-2017",
)
def test_links_for_frameworks_without_links_unknown_codes_casing_and_early_learning():
    ca = subprocess.run([sys.executable, str(SCRIPT), "links", "K.CC.1"], capture_output=True, text=True)
    assert ca.returncode == 0 and "us-ca.ccssm-2013" in ca.stdout and "California" in ca.stdout
    assert "Florida's guides" not in ca.stdout

    lower = subprocess.run([sys.executable, str(SCRIPT), "links", "4.NF.3.a"], capture_output=True, text=True)
    assert lower.returncode == 0 and "us-ca.ccssm-2013" in lower.stdout

    shared = subprocess.run([sys.executable, str(SCRIPT), "links", "MP.1"], capture_output=True, text=True)
    assert shared.returncode == 0 and "us-ca.ccssm-2013" in shared.stdout and "us-ma.frameworks-math-2017" in shared.stdout

    scoped = subprocess.run([sys.executable, str(SCRIPT), "links", "MP.1", "--framework", "us-ca.ccssm-2013"],
                            capture_output=True, text=True)
    assert scoped.returncode == 0 and "us-ca.ccssm-2013" in scoped.stdout and "us-ma.frameworks-math-2017" not in scoped.stdout

    empty_fl = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.K.M.1.3"], capture_output=True, text=True)
    assert empty_fl.returncode == 0 and "Florida's guides list no benchmarks before or after MA.K.M.1.3." in empty_fl.stdout

    ap = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.5.FR.2.AP.1a"], capture_output=True, text=True)
    assert ap.returncode == 0 and "MA.5.FR.2.AP.1a" in ap.stdout and "MA.5.FR.2.1" in ap.stdout

    unknown = subprocess.run([sys.executable, str(SCRIPT), "links", "NOT.A.CODE"], capture_output=True, text=True)
    assert unknown.returncode == 1 and "not a code in any framework" in unknown.stdout

    unknown_ca = subprocess.run([sys.executable, str(SCRIPT), "links", "NOT.A.CODE", "--framework", "us-ca.ccssm-2013"],
                                capture_output=True, text=True)
    assert unknown_ca.returncode == 1 and "is not a code of us-ca.ccssm-2013" in unknown_ca.stdout

    early = subprocess.run([sys.executable, str(SCRIPT), "links", "V.A.4"], capture_output=True, text=True)
    assert early.returncode == 0
    for expected in ("Builds on:", "Leads to:", "Needed first", "Helps", "V.A.3", "V.A.5", "not an official Florida alignment"):
        assert expected in early.stdout
    assert "B1G-M" not in early.stdout


@pytest.mark.data(
    "standards:us-fl.best-math-2025",
    "alignment:us-fl.best-math-2025",
    "standards:us-fl.early-learning-math-2017",
    "prerequisites:us-fl.early-learning-math-2017",
    "standards:us-ca.ccssm-2013",
    "topics",
)
def test_json_output_for_all_commands_and_error_cases():
    def run_json(*args):
        done = subprocess.run([sys.executable, str(SCRIPT), *args, "--json"], capture_output=True, text=True)
        assert done.returncode == 0, done.stdout + done.stderr
        assert done.stderr == ""
        data = json.loads(done.stdout)
        assert data["json_version"] == lookup.JSON_VERSION == 1
        return data

    fw = run_json("frameworks")
    assert fw["command"] == "frameworks" and fw["pack_format_version"] == lookup.FORMAT_VERSION
    assert "format_version" not in fw
    assert [row["id"] for row in fw["frameworks"]] == lookup.installed()
    for row in fw["frameworks"]:
        assert {"id", "name", "short_name", "jurisdiction", "edition", "text_on_pages", "counts", "has_links", "source"} <= set(row)
        assert row["has_links"] is (row["id"] in (lookup.FLORIDA, lookup.EARLY))

    bm = run_json("benchmark", "ratio", "--grade", "6")
    assert bm["command"] == "benchmark" and bm["pack_format_version"] == lookup.FORMAT_VERSION
    assert "format_version" not in bm
    assert bm["framework"] == lookup.FLORIDA and bm["framework_name"] and bm["grade"] == "6"
    assert bm["text_on_pages"] is True and bm["matches"] and "MA.6.AR.3.2" in [m["code"] for m in bm["matches"]]
    assert {"code", "kind", "text", "link", "where", "access_points"} <= set(bm["matches"][0])

    bm_ap = run_json("benchmark", "MA.5.NSO.2.AP.1")
    ap_match = bm_ap["matches"][0]
    assert ap_match["code"] == "MA.5.NSO.2.AP.1" and ap_match["parent"] == "MA.5.NSO.2.1" and ap_match["parent_text"]

    bm_ca = run_json("benchmark", "ratio", "--grade", "6", "--framework", "us-ca.ccssm-2013")
    assert bm_ca["framework"] == "us-ca.ccssm-2013" and bm_ca["text_on_pages"] is False and bm_ca["matches"]

    bm_none = run_json("benchmark", "zzznomatch")
    assert bm_none["matches"] == [] and bm_none["practices"] == []

    tp = run_json("topic", "ratio", "problems")
    assert tp["command"] == "topic" and tp["topics"]
    topics_meta = kit_data.scan_profile()["topics"]["meta"]
    assert tp["source"]["name"] == topics_meta["licence"]["credit"]
    assert tp["source"]["url"] == topics_meta["official_url"]
    assert tp["source"]["edition"] == topics_meta["edition"] and tp["source"]["note"]
    assert tp["licence"] == topics_meta["licence"] and tp["licence"]["share_alike"] is True
    assert {"https://opendatacommons.org/licenses/odbl/1-0/", "https://creativecommons.org/licenses/by-sa/4.0/"} <= set(tp["licence"]["urls"])
    assert {"id", "name", "domain", "ages", "description", "evidence", "needs", "mistakes"} <= set(tp["topics"][0])

    data_md = (lookup.REFERENCE / "DATA.md").read_text(encoding="utf-8")
    for token in ("--json", "json_version", "`frameworks`", "`benchmark`", "`topic`", "`links`"):
        assert token in data_md, token

    fl_mixed = run_json("links", "MA.6.AR.3.2")
    assert fl_mixed["command"] == "links" and fl_mixed["has_links"] is True and fl_mixed["framework"] == lookup.FLORIDA
    assert [b["listed_by"] for b in fl_mixed["after"] if b["code"] == "MA.7.AR.4.2"] == ["own"]
    assert [b["listed_by"] for b in fl_mixed["after"] if b["code"] == "MA.7.AR.3.1"] == ["other"]

    fl_other = run_json("links", "MA.6.NSO.3.5")
    assert [b["code"] for b in fl_other["before"]] == ["MA.4.FR.1.2"]
    assert all(b["listed_by"] == "other" for b in fl_other["before"] + fl_other["after"])

    el = run_json("links", "V.A.4")
    assert el["framework"] == lookup.EARLY and el["has_links"] is True and el["source"]["project"] is True
    assert el["before"] and el["after"]
    assert {"code", "text", "link", "strength", "why", "basis"} <= set(el["before"][0])

    ca = run_json("links", "K.CC.1")
    assert ca["framework"] == "us-ca.ccssm-2013" and ca["has_links"] is False
    assert ca["before"] == [] and ca["after"] == [] and "California" in ca["message"]

    for args, snippet in (
        (("benchmark", "ratio", "--framework", "us-ny.math-2017", "--json"), "not a framework"),
        (("links", "NOT.A.CODE", "--json"), "not a code"),
    ):
        bad = subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True)
        assert bad.returncode == 1 and bad.stdout == "" and snippet in bad.stderr

    for args in (
        ("benchmark", "count", "--grade", "first", "--json"),
        ("benchmark", "--json"),
        ("links", "--json"),
    ):
        bad = subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True)
        assert bad.returncode == 2 and bad.stderr


@pytest.mark.data("standards:us-fl.best-math-2025", "alignment:us-fl.best-math-2025")
def test_the_links_command_prints_both_directions_for_a_real_benchmark():
    out = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.912.T.1.1"], capture_output=True, text=True, check=True).stdout
    assert "Builds on:" in out and "MA.8.GR.1.1" in out
    assert "Leads to:" in out and "MA.912.T.1.5" in out
    assert "not complete" in out


@pytest.mark.data("standards:us-fl.early-learning-math-2017")
def test_pre_k_standards_are_floridas_for_four_year_olds_and_come_with_how_to_cite_them(capsys):
    early = lookup.catalog(lookup.EARLY)
    assert len(early.entries) == 23 and early.entries[0]["code"] == "V.A.1"
    assert all(entry["levels"] == ["PK"] for entry in early.entries)
    assert sorted(codes(lookup.find_in_catalog("pattern", early))) == ["V.C.1", "V.C.2", "V.C.3"]
    assert lookup.main(["benchmark", "count", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert "V.A.5" in out and "MA.K" not in out
    assert f'cite = {{ "{lookup.EARLY}" = ["V.A.' in out and early.data["source"]["document"] in out


@pytest.mark.data("standards:us-fl.early-learning-math-2017")
def test_a_pre_k_code_finds_its_standard(capsys):
    assert lookup.main(["benchmark", "V.D", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert all(code in out for code in ("V.D.1", "V.D.2", "V.D.3", "V.D.4")) and "V.A.1" not in out


@pytest.mark.data("standards:us-fl.best-math-2025", "standards:us-ca.ccssm-2013")
def test_a_search_finds_floridas_thinking_and_reasoning_practices():
    found = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "reasonableness"], capture_output=True, text=True, check=True).stdout
    assert "MA.K12.MTR.6.1  Check whether a solution is reasonable." in found and "Nothing found" not in found
    assert "which a file cites beside a standard, never alone" in found and "mathbeststandardsfinal.pdf#page=16" in found
    every = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MTR"], capture_output=True, text=True, check=True).stdout
    assert all(f"MA.K12.MTR.{n}.1" in every for n in range(1, 8))
    assert lookup.find_practices("add fractions with unlike denominators", fl()) == []
    assert codes(lookup.find_practices("real world", fl())) == ["MA.K12.MTR.7.1"]
    california = lookup.catalog("us-ca.ccssm-2013")
    assert codes(lookup.find_practices("practices", california))[:3] == ["MP.1", "MP.2", "MP.3"]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_benchmark_comes_with_its_access_points_and_an_access_point_is_found_by_its_code():
    found = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MA.5.NSO.2.1"], capture_output=True, text=True, check=True).stdout
    assert "  Access points: MA.5.NSO.2.AP.1 (page 38)" in found
    point = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MA.5.NSO.2.AP.1"], capture_output=True, text=True, check=True).stdout
    assert point.startswith("MA.5.NSO.2.AP.1  an access point of MA.5.NSO.2.1, which is: Multiply whole numbers") and "5-5.pdf#page=38" in point


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_every_access_point_belongs_to_a_benchmark_of_its_own_standard_and_takes_its_grade():
    book = fl()
    points = [entry for entry in book.entries if entry["kind"] == "access_point"]
    assert len(points) == 484 and sum(entry["kind"] == "practice" for entry in book.entries) == 7
    for point in points:
        benchmark = book.by_code[point["parent"]]
        assert point["code"].startswith(benchmark["code"].rsplit(".", 1)[0] + ".AP."), point["code"]
        assert point["levels"] == benchmark["levels"] and re.search(r"5-5\.pdf#page=\d+$", point["url"])
        assert point["text"].startswith(f"An access point of {benchmark['code']}, ")
    assert {"MA.5.FR.2.AP.1a", "MA.5.FR.2.AP.1b", "MA.1.M.1.AP.1.a", "MA.1.M.1.AP.1.b"} <= {point["code"] for point in points}

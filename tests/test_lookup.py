"""Find a topic or a benchmark by a few words, so nobody has to read the whole reference."""
import re
import subprocess
import sys
from pathlib import Path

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
FLORIDA = lookup.catalog(lookup.FLORIDA)
FL = lookup.FLORIDA


def codes(entries):
    return [entry["code"] for entry in entries]


def test_a_stated_grade_is_the_grade_of_one_of_the_benchmarks_cited():
    said = lookup.grade_and_citations(3, {FL: ["MA.6.AR.3.1", "MA.7.AR.4.1"]}, "the pack")
    assert said == ("grade = 3 is the grade of the content, and none of the pack's standards is a grade 3 standard: MA.6.AR.3.1 is grade 6, "
                    "MA.7.AR.4.1 is grade 7. Cite the standards the content meets, or state the grade they are from.")
    assert "is a kindergarten standard: MA.912.AR.1.2 is high school" in lookup.grade_and_citations("K", {FL: ["MA.912.AR.1.2"]}, "the plan")
    # One standard of the grade is enough, kindergarten is K or 0, and nothing is said of no grade or of a practice.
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


def test_benchmarks_can_be_narrowed_to_one_grade():
    found = lookup.find_in_catalog("unit rate", FLORIDA, grade=6)
    assert found and all(entry["levels"] == ["6"] for entry in found) and "MA.6.AR.3.2" in codes(found)


def test_kindergarten_is_asked_for_by_its_letter():
    assert lookup.grade_of("K") == lookup.grade_of("k") == 0 and lookup.grade_of("6") == 6 and lookup.grade_of("912") == 912
    assert codes(lookup.find_in_catalog("count up to 20 objects", FLORIDA, grade=lookup.grade_of("K")))[0] == "MA.K.NSO.1.1"


def test_the_command_line_narrows_benchmarks_to_kindergarten():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "K"], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    codes = [line.split()[0] for line in done.stdout.splitlines() if line.startswith("MA.")]
    assert codes and all(code.startswith("MA.K.") for code in codes)


def test_a_grade_that_is_not_one_is_refused_in_plain_words():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "first"], capture_output=True, text=True)
    assert done.returncode != 0 and "K, 1 to 8, or 912" in done.stderr


def test_the_start_of_a_code_finds_everything_under_it():
    found = codes(lookup.find_in_catalog("MA.6.AR.3", FLORIDA))
    assert found[:2] == ["MA.6.AR.3.1", "MA.6.AR.3.AP.1"] and all(code.startswith("MA.6.AR.3.") for code in found)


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


def test_the_word_itself_comes_before_a_longer_word_that_starts_with_it():
    found = lookup.find_in_catalog("ratio", FLORIDA, grade=6, limit=40)
    words = [lookup._strength(lookup._words(entry["text"]), "ratio") for entry in found]
    assert 2 in words and 1 in words and words == sorted(words, reverse=True), "ratio and ratios before rational"


ALIGNMENT = {"MA.6.AR.3.2": {"previous": ["MA.6.AR.3.1"], "next": ["MA.7.AR.4.1", "MA.9.XX.1.1"]}}


def test_links_name_what_a_benchmark_builds_on_and_leads_to_from_floridas_guides():
    before, after = lookup.links("MA.6.AR.3.2", ALIGNMENT, FLORIDA)
    assert codes(before) == ["MA.6.AR.3.1"] and before[0]["text"] == FLORIDA.by_code["MA.6.AR.3.1"]["text"]
    # A code the catalog does not know is kept, with no text, rather than dropped silently.
    assert codes(after) == ["MA.7.AR.4.1", "MA.9.XX.1.1"] and after[1]["text"] == ""


def test_a_benchmark_florida_lists_no_links_for_has_none():
    assert lookup.links("MA.7.AR.4.1", ALIGNMENT, FLORIDA) == ([], [])


def test_the_links_command_prints_both_directions_for_a_real_benchmark():
    out = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.912.T.1.1"], capture_output=True, text=True, check=True).stdout
    assert "Builds on:" in out and "MA.8.GR.1.1" in out
    assert "Leads to:" in out and "MA.912.T.1.5" in out
    assert "not complete" in out


def test_pre_k_standards_are_floridas_for_four_year_olds_and_come_with_how_to_cite_them(capsys):
    early = lookup.catalog(lookup.EARLY)
    assert len(early.entries) == 23 and early.entries[0]["code"] == "V.A.1"
    assert all(entry["levels"] == ["PK"] for entry in early.entries)
    assert sorted(codes(lookup.find_in_catalog("pattern", early))) == ["V.C.1", "V.C.2", "V.C.3"]
    assert lookup.main(["benchmark", "count", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert "V.A.5" in out and "MA.K" not in out
    assert f'cite = {{ "{lookup.EARLY}" = ["V.A.' in out and early.data["source"]["document"] in out, "it says how a pack cites one"


def test_a_pre_k_code_finds_its_standard(capsys):
    assert lookup.main(["benchmark", "V.D", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert all(code in out for code in ("V.D.1", "V.D.2", "V.D.3", "V.D.4")) and "V.A.1" not in out


def test_a_search_finds_floridas_thinking_and_reasoning_practices():
    found = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "reasonableness"], capture_output=True, text=True, check=True).stdout
    assert "MA.K12.MTR.6.1  Check whether a solution is reasonable." in found and "Nothing found" not in found
    assert "which a file cites beside a standard, never alone" in found and "mathbeststandardsfinal.pdf#page=16" in found
    every = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MTR"], capture_output=True, text=True, check=True).stdout
    assert all(f"MA.K12.MTR.{n}.1" in every for n in range(1, 8))
    # A word the practices share with everything, such as "with", finds none of them.
    assert lookup.find_practices("add fractions with unlike denominators", FLORIDA) == []
    assert codes(lookup.find_practices("real world", FLORIDA)) == ["MA.K12.MTR.7.1"]
    # Every framework's practices are found by the same words, and by practices.
    california = lookup.catalog("us-ca.ccssm-2013")
    assert codes(lookup.find_practices("practices", california))[:3] == ["MP.1", "MP.2", "MP.3"]


def test_a_benchmark_comes_with_its_access_points_and_an_access_point_is_found_by_its_code():
    found = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MA.5.NSO.2.1"], capture_output=True, text=True, check=True).stdout
    assert "  Access points: MA.5.NSO.2.AP.1 (page 38)" in found
    point = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "MA.5.NSO.2.AP.1"], capture_output=True, text=True, check=True).stdout
    assert point.startswith("MA.5.NSO.2.AP.1  an access point of MA.5.NSO.2.1, which is: Multiply whole numbers") and "5-5.pdf#page=38" in point


def test_every_access_point_belongs_to_a_benchmark_of_its_own_standard_and_takes_its_grade():
    points = [entry for entry in FLORIDA.entries if entry["kind"] == "access_point"]
    assert len(points) == 484 and sum(entry["kind"] == "practice" for entry in FLORIDA.entries) == 7
    for point in points:
        benchmark = FLORIDA.by_code[point["parent"]]
        assert point["code"].startswith(benchmark["code"].rsplit(".", 1)[0] + ".AP."), point["code"]
        assert point["levels"] == benchmark["levels"] and re.search(r"5-5\.pdf#page=\d+$", point["url"])
        assert point["text"].startswith(f"An access point of {benchmark['code']}, ")
    # A benchmark may have two, lettered, and a measurement one has its own letters after its number.
    assert {"MA.5.FR.2.AP.1a", "MA.5.FR.2.AP.1b", "MA.1.M.1.AP.1.a", "MA.1.M.1.AP.1.b"} <= {point["code"] for point in points}

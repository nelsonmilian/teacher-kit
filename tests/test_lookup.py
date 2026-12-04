"""Find a topic or a benchmark by a few words, so nobody has to read the whole reference."""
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
BENCHMARKS = [
    {"code": "MA.6.AR.3.1", "grade": 6, "strand": "AR", "standard": "MA.6.AR.3", "summary": "Write a ratio for a real situation."},
    {"code": "MA.6.AR.3.2", "grade": 6, "strand": "AR", "standard": "MA.6.AR.3", "summary": "Find a unit rate."},
    {"code": "MA.7.AR.4.1", "grade": 7, "strand": "AR", "standard": "MA.7.AR.4", "summary": "Decide whether a ratio table is proportional."},
]


def test_topic_whose_name_matches_comes_before_one_that_only_mentions_the_word():
    assert [topic["id"] for topic in lookup.find_topics("ratio", TOPICS)] == ["t1", "t2"]


def test_every_word_must_match_when_some_topic_has_them_all():
    assert [topic["id"] for topic in lookup.find_topics("ratio recipe", TOPICS)] == ["t1"]


def test_search_ignores_capitals():
    assert [topic["id"] for topic in lookup.find_topics("AREA", TOPICS)] == ["t3"]


def test_search_with_no_match_finds_nothing():
    assert lookup.find_topics("calculus", TOPICS) == []


def test_benchmarks_can_be_narrowed_to_one_grade():
    found = lookup.find_benchmarks("ratio", BENCHMARKS, grade=6)
    assert [benchmark["code"] for benchmark in found] == ["MA.6.AR.3.1"]


def test_kindergarten_is_asked_for_by_its_letter():
    assert lookup.grade_of("K") == lookup.grade_of("k") == 0 and lookup.grade_of("6") == 6 and lookup.grade_of("912") == 912
    benchmarks = BENCHMARKS + [{"code": "MA.K.NSO.1.1", "grade": 0, "strand": "NSO", "standard": "MA.K.NSO.1", "summary": "Count up to 20 objects."}]
    assert [b["code"] for b in lookup.find_benchmarks("count", benchmarks, grade=lookup.grade_of("K"))] == ["MA.K.NSO.1.1"]


def test_the_command_line_narrows_benchmarks_to_kindergarten():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "K"], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    codes = [line.split()[0] for line in done.stdout.splitlines() if line.startswith("MA.")]
    assert codes and all(code.startswith("MA.K.") for code in codes)


def test_a_grade_that_is_not_one_is_refused_in_plain_words():
    done = subprocess.run([sys.executable, str(SCRIPT), "benchmark", "count", "--grade", "first"], capture_output=True, text=True)
    assert done.returncode != 0 and "K, 1 to 8, or 912" in done.stderr


def test_the_start_of_a_code_finds_everything_under_it():
    found = lookup.find_benchmarks("MA.6.AR.3", BENCHMARKS)
    assert [benchmark["code"] for benchmark in found] == ["MA.6.AR.3.1", "MA.6.AR.3.2"]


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
    benchmarks = [
        {"code": "MA.6.NSO.1.1", "grade": 6, "strand": "NSO", "standard": "MA.6.NSO.1", "summary": "Plot rational numbers on a number line."},
        {"code": "MA.6.AR.3.1", "grade": 6, "strand": "AR", "standard": "MA.6.AR.3", "summary": "Write ratios for a real situation."},
    ]
    assert [benchmark["code"] for benchmark in lookup.find_benchmarks("ratio", benchmarks)] == ["MA.6.AR.3.1", "MA.6.NSO.1.1"]


ALIGNMENT = {"MA.6.AR.3.2": {"previous": ["MA.6.AR.3.1"], "next": ["MA.7.AR.4.1", "MA.9.XX.1.1"]}}


def test_links_name_what_a_benchmark_builds_on_and_leads_to_from_floridas_guides():
    before, after = lookup.links("MA.6.AR.3.2", ALIGNMENT, BENCHMARKS)
    assert [b["code"] for b in before] == ["MA.6.AR.3.1"]
    # A code the benchmark list does not know is kept, with no summary, rather than dropped silently.
    assert [b["code"] for b in after] == ["MA.7.AR.4.1", "MA.9.XX.1.1"] and after[1]["summary"] == ""


def test_a_benchmark_florida_lists_no_links_for_has_none():
    assert lookup.links("MA.7.AR.4.1", ALIGNMENT, BENCHMARKS) == ([], [])


def test_the_links_command_prints_both_directions_for_a_real_benchmark():
    out = subprocess.run([sys.executable, str(SCRIPT), "links", "MA.912.T.1.1"], capture_output=True, text=True, check=True).stdout
    assert "Builds on:" in out and "MA.8.GR.1.1" in out
    assert "Leads to:" in out and "MA.912.T.1.5" in out
    assert "not complete" in out


def test_pre_k_standards_are_floridas_for_four_year_olds_and_come_with_how_to_cite_them(capsys):
    early = lookup.load_early()
    assert len(early["standards"]) == 23 and early["standards"][0]["code"] == "V.A.1"
    assert all(set(standard) == {"code", "component", "summary"} for standard in early["standards"])
    found = lookup.find_early("pattern", early["standards"])
    assert sorted(standard["code"] for standard in found) == ["V.C.1", "V.C.2", "V.C.3"]
    assert lookup.main(["benchmark", "count", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert "V.A.5" in out and "MA.K" not in out
    assert "[[standard]]" in out and early["source"]["document"] in out, "it says how a pack cites one"


def test_a_pre_k_code_finds_its_standard(capsys):
    assert lookup.main(["benchmark", "V.D", "--grade", "PK"]) == 0
    out = capsys.readouterr().out
    assert all(code in out for code in ("V.D.1", "V.D.2", "V.D.3", "V.D.4")) and "V.A.1" not in out

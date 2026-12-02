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

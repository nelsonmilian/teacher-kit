"""Exercise the author-facing TOML path with the shipped checker."""
import json
import subprocess
from pathlib import Path

import pytest
import pack_file

SAMPLE = Path(__file__).parent / "fixtures/ma7_linear.toml"
ROOT = SAMPLE.parents[2]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_linear_pack_builds_from_a_statement():
    pack = pack_file.load(SAMPLE)
    assert [p["answer"] for p in pack["problem"]] == [
        "x = 1", "x ≤ -5/4", "y > 1", "x = 6", "t = 6", "z = -4", "t = 2", "u = -3/2",
        "x ≤ -5/4", "x > 1", "x = 2",
    ]
    assert pack["problem"][1]["key_figure"]["shade"] == [["-5/4", "left", "closed"]]
    for p in pack["problem"]:
        assert all("{}" in p["solution"][lang][-1] for lang in pack["langs"])
        assert p["check"].startswith("isolate(")
    result = subprocess.run(["node", "src/check_answers.mjs", str(SAMPLE)], cwd=ROOT, text=True, capture_output=True)
    assert result.returncode == 0, result.stdout + result.stderr
    checked = json.loads(subprocess.check_output(["node", "src/math_engine.mjs", "pack-json"], input=json.dumps(pack), cwd=ROOT, text=True))
    assert len([r for r in checked if r.get("derivation")]) == 11
    assert [r["linear_reader"] for r in checked] == [
        "canonical", "general", "general", "canonical", "general", "general", "general", "general",
        "canonical", "canonical", "canonical",
    ]


def test_short_item_and_typed_moves():
    item = {"math": {"operation": "isolate", "statement": "3x+2=5", "steps": [
        {"rule": "divide", "operand": "3", "after": ["x+2/3", "=", "5/3"]},
        {"rule": "subtract", "operand": "2/3", "after": ["x", "=", "1"]},
    ]}}
    result = pack_file.check_items({"checker": "dsl", "item": [item]})["problem"][0]
    assert result["id"] == "item1"
    assert result["answer"] == "x = 1"
    assert "Divide" in result["solution"]["en"][0]
    assert "answer" not in item


@pytest.mark.parametrize("change", [
    {"text": {"en": "Solve 3x-2=5."}}, {"check": 'isolate("3x-2=5")'}, {"answer": "x = 7/3"},
    {"math": {"operation": "isolate", "statement": "3x+2=5", "steps": []}},
    {"math": {"operation": "isolate", "statement": "x=2"}},
])
def test_reject_changes_in_author_input(change):
    item = {"math": {"operation": "isolate", "statement": "3x+2=5"}, **change}
    with pytest.raises(pack_file.PackError, match="isolate"):
        pack_file.check_items({"checker": "dsl", "item": [item]})


@pytest.mark.parametrize("statement, answer", [("x + 2 = 5", "x = 3"), ("3x=6", "x = 2"), ("12 = x/4", "x = 48")])
def test_a_one_step_equation_is_a_lesson_with_no_citation(statement, answer):
    # Admission depends on the math the engine can show, never on the standard a lesson is for.
    result = pack_file.check_items({"item": [{"math": {"operation": "isolate", "statement": statement}}]})["problem"][0]
    assert result["answer"] == answer
    assert "Check by substitution" in result["solution"]["en"][-1]


def test_a_two_step_inequality_without_a_graph_still_computes():
    def lesson(graph):
        item = {"math": {"operation": "isolate", "statement": "1/2>=-2/3*(x-1)", "graph": graph}}
        return pack_file.check_items({"item": [item]})["problem"][0]
    plain, drawn = lesson(False), lesson(True)
    assert plain["answer"] == drawn["answer"] == "x ≥ 1/4"
    assert "key_figure" not in plain and "number line" not in plain["text"]["en"]
    assert drawn["key_figure"]["shade"] == [["1/4", "right", "closed"]] and "number line" in drawn["text"]["en"]


def test_a_generated_lesson_needs_no_checker_line_and_javascript_is_refused():
    item = {"math": {"operation": "isolate", "statement": "3x+2=5"}}
    assert pack_file.check_items({"item": [dict(item)]})["problem"][0]["answer"] == "x = 1"
    with pytest.raises(pack_file.PackError, match="JavaScript checks are no longer run"):
        pack_file.check_items({"checker": "js", "item": [item]})

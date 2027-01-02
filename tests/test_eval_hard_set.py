"""The hard eval set, its grader and the recorded runs are reproducible. No network and no model is called."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "evals"))
import hard_set  # noqa: E402
import pilot_ab  # noqa: E402

RECORDED = sorted((ROOT / "tools" / "evals" / "results").glob("*.json"))


def items():
    return json.loads(hard_set.FIXTURE.read_text(encoding="utf-8"))["items"]


def engine_value(expr):
    line = pilot_ab.run_engine(expr).splitlines()[0]
    assert line.startswith("rational: "), line
    return Fraction(line.removeprefix("rational: ").split("   (LaTeX")[0])


def test_the_fixture_is_what_the_seeded_generator_writes():
    assert hard_set.FIXTURE.read_text(encoding="utf-8") == hard_set.rendered(hard_set.build())


def test_the_engine_comes_to_every_answer_python_worked_out():
    rows = items()
    with ThreadPoolExecutor(8) as ex:
        values = list(ex.map(lambda row: engine_value(row["engine"]), rows))
    assert [r["id"] for r, v in zip(rows, values) if v != Fraction(r["answer"])] == []


def test_every_example_the_tool_description_teaches_runs():
    for example in pilot_ab.EXAMPLES:
        out = pilot_ab.run_engine(example)
        assert not out.startswith(("refused:", "tool error:", "usage:")), (example, out)


def test_tool_description_covers_model_frontend_contract():
    assert 6 <= len(pilot_ab.EXAMPLES) <= 8
    desc = pilot_ab.TOOL["function"]["description"]
    assert 0 <= desc.index(pilot_ab.EXAMPLES[0]) < 120
    assert "of any size" not in desc.lower()
    for term in (
        "exact rationals",
        "round(",
        "degrees",
        "radians",
        "degrees(",
        "8,192",
        "1,024",
        "32",
        "50,000",
        "500",
        "10,000",
        "interpreted",
        "repair hint",
    ):
        assert term in desc, f"missing {term!r} in TOOL description"


@pytest.mark.parametrize("line, value", [
    ("42", Fraction(42)),
    ("$1,234.50.", Fraction(2469, 2)),
    ("**-7/12**", Fraction(-7, 12)),
    ("\\(\\dfrac{-5}{8}\\)", Fraction(-5, 8)),
    ("\\boxed{680{,}634}", Fraction(680634)),
    ("x + y + z = 3/4", Fraction(3, 4)),
    ("<answer>756/5</answer>", Fraction(756, 5)),
    ("$m + n = 186 + 13 = \\boxed{199}$", Fraction(199)),
    ("about 42", None),
    ("3, 4", None),
    ("2^10", None),
    ("1/0", None),
    ("", None),
    ("9" * 90_000, None),
])
def test_grader_reads_one_exact_number_or_nothing(line, value):
    assert pilot_ab.exact_value(line) == value


def test_final_line_takes_the_last_stated_answer():
    assert pilot_ab.final_line("FINAL: 1\nno, wait\n**FINAL:** 2") == "2"
    assert pilot_ab.final_line("so the sum is \\boxed{\\frac{1}{2}}") == "\\frac{1}{2}"
    assert pilot_ab.final_line("I think it is 5") == ""
    assert pilot_ab.final_line("FINAL: FINAL: 441") == "441"


@pytest.mark.parametrize("use_tool", [False, True])
def test_a_reply_with_no_answer_is_asked_once_more_in_either_arm(monkeypatch, use_tool):
    replies = iter(["math_engine(expr=\"1 + 1\")", "FINAL: 2"])
    bodies = []

    def chat(body, key):
        bodies.append(body)
        return {"choices": [{"message": {"content": next(replies)}, "finish_reason": "stop"}]}

    monkeypatch.setattr(pilot_ab, "chat", chat)
    opts = SimpleNamespace(max_tokens=10, reasoning="on")
    got = pilot_ab.ask(opts, "1 + 1?", use_tool, "no-key")
    assert got["followup"] and got["text"] == "FINAL: 2" and len(bodies) == 2
    assert bodies[-1].get("tool_choice") == ("none" if use_tool else None)
    assert all(b["model"] == pilot_ab.MODEL for b in bodies)
    assert all(b["provider"] == {"only": ["primeintellect/flex"], "allow_fallbacks": False} for b in bodies)
    assert all(b["reasoning"] == {"enabled": True} for b in bodies)


def test_reasoning_details_survive_a_followup_turn(monkeypatch):
    details = [{"type": "reasoning.text", "text": "working"}]
    replies = iter([
        {"role": "assistant", "content": "no answer", "reasoning_details": details},
        {"role": "assistant", "content": "FINAL: 2", "reasoning_details": details},
    ])
    bodies = []

    def chat(body, key):
        bodies.append(body)
        return {"choices": [{"message": next(replies), "finish_reason": "stop"}]}

    monkeypatch.setattr(pilot_ab, "chat", chat)
    opts = SimpleNamespace(max_tokens=10, reasoning="on")
    pilot_ab.ask(opts, "1 + 1?", False, "no-key")
    assistant = [m for m in bodies[-1]["messages"] if m["role"] == "assistant"]
    assert assistant[-1]["reasoning_details"] == details


def test_paired_statistics():
    assert pilot_ab.mcnemar(0, 0) == 1.0
    assert pilot_ab.mcnemar(0, 10) == pytest.approx(2 / 1024, abs=1e-6)
    assert pilot_ab.wilson(64, 64)[1] == 1.0


@pytest.mark.parametrize("path", RECORDED, ids=lambda p: p.stem)
def test_recorded_run_still_grades_to_its_summary(path):
    text = path.read_text(encoding="utf-8")
    assert "sk-or-" not in text and '"question"' not in text
    recorded = json.loads(text)
    summary, results = recorded["summary"], recorded["results"]
    answers = {i["id"]: i["answer"] for i in items()}
    for r in results:
        value = pilot_ab.exact_value(r["final"])
        assert r["correct"] == (value is not None and value == Fraction(r["answer"])), (r["id"], r["arm"])
        if summary["set"] == "exact":
            assert r["answer"] == answers[r["id"]]
    again = pilot_ab.summarize(results)
    assert {k: summary[k] for k in again} == again


def test_both_sets_are_recorded_for_each_condition():
    names = {p.stem for p in RECORDED}
    tags = {name.split("_", 1)[1] for name in names}
    assert tags and names == {f"{s}_{tag}" for s in ("exact", "aime") for tag in tags}


def test_run_engine_marks_truncated_output(monkeypatch):
    long_out = "x" * 2500
    monkeypatch.setattr(
        pilot_ab.subprocess,
        "run",
        lambda *args, **kwargs: SimpleNamespace(stdout=long_out, stderr=""),
    )
    got = pilot_ab.run_engine("1 + 1")
    assert "[truncated: 2500 chars total" in got
    assert len(got) < len(long_out)

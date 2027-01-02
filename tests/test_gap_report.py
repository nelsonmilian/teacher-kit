"""Tests for tools/evals/gap_report.py."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "evals"))
import gap_report  # noqa: E402


@pytest.mark.parametrize(
    "out, status, kind, unknown_fn, unknown_id",
    [
        ("rational: 42", "value", "rational", None, None),
        ("poly: x^2 - 1   (LaTeX: x^{2} - 1)", "value", "poly", None, None),
        ("point: (1, 2)", "value", "point", None, None),
        ("set: 2, 3", "value", "set", None, None),
        ("region: (-2, 2)", "value", "region", None, None),
        ("radical: 2√3   (LaTeX: 2\\sqrt{3})", "value", "radical", None, None),
        ("pi: 2π   (LaTeX: 2\\pi)", "value", "pi", None, None),
        ("rational: 7\nkeeps a = 3, b = 4", "value", "rational", None, None),
        ("refused: syntax error: expected RParen, found Eq", "refusal", "syntax", None, None),
        (
            "refused: static check error: unknown function 'factor'",
            "refusal",
            "static",
            "factor",
            None,
        ),
        (
            "refused: static check error: unknown function '.foo'",
            "refusal",
            "static",
            ".foo",
            None,
        ),
        (
            "refused: static check error: unknown identifier 'x'",
            "refusal",
            "static",
            None,
            "x",
        ),
        (
            "refused: runtime error: expected exact number, got radical",
            "refusal",
            "runtime",
            None,
            None,
        ),
        (
            "refused: step limit exceeded (50000 steps): expression must terminate",
            "refusal",
            "step limit",
            None,
            None,
        ),
        (
            "refused: overflow: choose n exceeds 500",
            "refusal",
            "overflow",
            None,
            None,
        ),
        (
            "refused: domain error: atan(4/13) is not a supported exact angle",
            "refusal",
            "domain",
            None,
            None,
        ),
        ("refused: division by zero", "refusal", "domain", None, None),
        (
            "refused: non-terminating decimal: 1/3",
            "refusal",
            "domain",
            None,
            None,
        ),
        (
            "refused: parse error: Use a polynomial or a rational expression.",
            "refusal",
            "parse",
            None,
            None,
        ),
        (
            "refused: type error: cannot compare polynomial and rational",
            "refusal",
            "type",
            None,
            None,
        ),
        (
            "refused: cannot add incompatible units 'm' and 's'",
            "refusal",
            "type",
            None,
            None,
        ),
        (
            "refused: restatement refused: check restates the answer",
            "refusal",
            "restatement",
            None,
            None,
        ),
        (
            "refused: format error: bad format",
            "refusal",
            "format",
            None,
            None,
        ),
        ("refused: unexpected failure mode", "refusal", "other refusal", None, None),
        ("tool error: timed out", "other", "tool error", None, None),
        ("usage: node src/math_engine.mjs ...", "other", "usage", None, None),
        ("", "other", "empty", None, None),
        ("something else entirely", "other", "non-value", None, None),
    ],
)
def test_classify_output(out, status, kind, unknown_fn, unknown_id):
    got = gap_report.classify_output(out)
    assert got["status"] == status
    assert got["kind"] == kind
    assert got["unknown_function"] == unknown_fn
    assert got["unknown_identifier"] == unknown_id


def test_fixture_aggregation_and_markdown_structure(tmp_path):
    results_dir = tmp_path / "results"
    results_dir.mkdir()

    (results_dir / "exact_demo.json").write_text(
        json.dumps({
            "summary": {"set": "exact", "model": "demo/model-a", "reasoning": "off"},
            "results": [
                {
                    "id": "e1",
                    "group": "products",
                    "tool_calls": [
                        {"expr": "6 * 7", "out": "rational: 42"},
                        {
                            "expr": "factor(42)",
                            "out": "refused: static check error: unknown function 'factor'",
                        },
                        {
                            "expr": "solve(x = 1)",
                            "out": "refused: syntax error: expected RParen, found Eq",
                        },
                    ],
                },
                {
                    "id": "e2",
                    "group": "systems",
                    "tool_calls": [
                        {"expr": "Point(1, 2)", "out": "point: (1, 2)"},
                        {
                            "expr": "choose(3, 5)",
                            "out": "refused: runtime error: choose(3, 5): invalid",
                        },
                        {"expr": "bad", "out": "tool error: timeout"},
                    ],
                },
            ],
        }),
        encoding="utf-8",
    )

    (tmp_path / "pilot_results_demo.json").write_text(
        json.dumps({
            "summary": {"model": "demo/model-b"},
            "results": [
                {
                    "question_id": "p1",
                    "answer_type": "integer",
                    "tool_calls": [
                        {"expr": "factor(12)", "out": "refused: static check error: unknown function 'factor'"},
                        {"expr": "2 * PI", "out": "pi: 2π"},
                        {"expr": "sqrt(12)", "out": "radical: 2√3"},
                    ],
                }
            ],
        }),
        encoding="utf-8",
    )

    files = gap_report.discover_result_files(tmp_path)
    assert [p.name for p in files] == ["exact_demo.json", "pilot_results_demo.json"]

    calls = gap_report.load_recorded_calls(files)
    assert len(calls) == 9

    agg = gap_report.aggregate_calls(calls, top_n=5, max_examples=5)
    assert agg["total_calls"] == 9
    assert agg["value_calls"] == 4
    assert agg["refusal_calls"] == 4
    assert agg["other_calls"] == 1
    assert agg["value_kinds"] == {"pi": 1, "point": 1, "radical": 1, "rational": 1}
    assert agg["refusal_categories"] == {"static": 2, "runtime": 1, "syntax": 1}
    assert agg["other_kinds"] == {"tool error": 1}
    assert agg["top_unknown_functions"][0]["name"] == "factor"
    assert agg["top_unknown_functions"][0]["count"] == 2
    assert agg["top_syntax_messages"] == [{"message": "expected RParen, found Eq", "count": 1}]
    assert agg["top_runtime_messages"] == [{"message": "choose(3, 5): invalid", "count": 1}]
    assert {(r["dataset"], r["model"]) for r in agg["by_dataset_model"]} == {
        ("exact", "demo/model-a"),
        ("taleem-pilot-demo", "demo/model-b"),
    }
    assert len(agg["examples"]) == 3

    md = gap_report.render_markdown(agg, files=files)
    for heading in (
        "# Math Engine LLM Tool Gap Report",
        "## Headline Summary",
        "## Recorded Runs Summary",
        "### By Dataset and Model",
        "### By Dataset",
        "### By Model",
        "### Successful Value Kinds",
        "### Refusal Categories",
        "### Top Refusal Messages",
        "### Top Syntax Messages",
        "### Top Runtime Messages",
        "### Top Unknown Functions",
        "### Top Unknown Identifiers",
        "### Concrete Examples",
    ):
        assert heading in md
    assert "demo/model-a" in md
    assert "demo/model-b" in md
    assert "taleem-pilot-demo" in md
    assert "`factor`" in md
    assert "**Total**" in md


def test_probes_cover_required_categories_and_run_cleanly():
    categories = {p["category"] for p in gap_report.PROBES}
    assert categories == {
        "natural notation",
        "function calls",
        "systems",
        "inequalities",
        "calculus",
        "combinatorics",
        "multi-line programs",
        "unknown functions",
    }

    probes = gap_report.run_probes(gap_report.PROBES, root=ROOT, workers=8)
    assert probes["total"] == len(gap_report.PROBES)
    assert probes["values"] > 0
    assert probes["refusals"] > 0
    assert probes["other"] == 0
    # `factor` is now the model-facing alias in `try`; `float` and deferred names stay unknown.
    assert "factor" not in probes["unknown_functions"]
    assert "float" in probes["unknown_functions"]

    empty_recorded = gap_report.aggregate_calls([])
    md = gap_report.render_markdown(empty_recorded, probes=probes)
    assert "## Live Engine Probes" in md
    assert "### Probe Summary by Category" in md
    assert "### Probe Value Kinds and Refusal Categories" in md
    assert "### Probe Unknown Functions" in md
    assert "### Probe Results" in md


def test_cli_no_probes_smoke():
    done = subprocess.run(
        [sys.executable, "tools/evals/gap_report.py", "--no-probes"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    assert "# Math Engine LLM Tool Gap Report" in done.stdout
    assert "## Headline Summary" in done.stdout
    assert "### By Dataset and Model" in done.stdout
    assert "### Top Unknown Functions" in done.stdout
    assert "## Live Engine Probes" not in done.stdout

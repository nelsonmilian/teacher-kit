"""Reproducible gap report for Teacher Kit's math engine as an LLM math tool.

Scans recorded evaluation tool calls in `tools/evals/results/*.json` and
`tools/evals/pilot_results*.json`, classifies every call into successful value
kinds vs. categorized refusals vs. other non-values, runs a fixed probe list of
LLM-style inputs through `node src/math_engine.mjs try`, and prints a markdown
report (or JSON with `--json`).

Usage:
    python3 tools/evals/gap_report.py
    python3 tools/evals/gap_report.py --no-probes
    python3 tools/evals/gap_report.py --json
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Iterable

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_EVALS_DIR = Path(__file__).resolve().parent

VALUE_KINDS = frozenset({
    "rational",
    "quantity",
    "radical",
    "complex",
    "pi",
    "exact",
    "poly",
    "multi",
    "fraction",
    "algebraic",
    "comparison",
    "factored",
    "matrix",
    "interval",
    "region",
    "structured",
    "function",
    "point",
    "coordinates",
    "vector",
    "bool",
    "text",
    "verdict",
    "written",
    "formula",
    "record",
    "model",
    "list",
    "set",
    "tuple",
})

REFUSAL_CATEGORIES = (
    "syntax",
    "static",
    "runtime",
    "step limit",
    "overflow",
    "domain",
    "parse",
    "type",
    "restatement",
    "format",
    "other refusal",
)

PROBES: tuple[dict[str, str], ...] = (
    # natural notation
    {"category": "natural notation", "expr": "2x + 3 = 11"},
    {"category": "natural notation", "expr": "(x + 8)(x - 8)"},
    {"category": "natural notation", "expr": "2*pi"},
    {"category": "natural notation", "expr": "2 * PI"},
    {"category": "natural notation", "expr": "10 % 3"},
    {"category": "natural notation", "expr": "2**10"},
    # function calls
    {"category": "function calls", "expr": "gcd(84, 126, 210)"},
    {"category": "function calls", "expr": "mod(7^100, 1000)"},
    {"category": "function calls", "expr": "sqrt(12)"},
    {"category": "function calls", "expr": "sqrt(72) + root(54, 3)"},
    {"category": "function calls", "expr": "Point(3, 4)"},
    {"category": "function calls", "expr": 'solve(P("x^2 - 5x + 6"))'},
    {"category": "function calls", "expr": "atan(4/13)"},
    {"category": "function calls", "expr": "1 / 0"},
    {"category": "function calls", "expr": 'P("x + sqrt(2)")'},
    # systems
    {"category": "systems", "expr": "solve([3*x - 3*y = 0, -x - 5*y = -48])"},
    {"category": "systems", "expr": "solve(x + y = 5, x - y = 1)"},
    {"category": "systems", "expr": "solve({2*x - 2*y = 12, 4*x + 5*y = 24})"},
    {"category": "systems", "expr": "let (x, y) = solve_linear(Matrix([[3, 1], [1, -1]]), [5, 1])\nPoint(x, y)"},
    {"category": "systems", "expr": "solve_linear(Matrix([[1, 1], [1, -1]]), [24, 12*sqrt(3)])"},
    # inequalities
    {"category": "inequalities", "expr": "solve(-6*y - 8 >= 16)"},
    {"category": "inequalities", "expr": 'solve(P("x^2 - 4") < 0)'},
    {"category": "inequalities", "expr": 'solve(Inequality("2x + 1", "<", "9"))'},
    {"category": "inequalities", "expr": 'isolate("2x + 1 < 9")'},
    {"category": "inequalities", "expr": 'solve_ineq(P("x^2 - 4"), 0, "<")'},
    # calculus
    {"category": "calculus", "expr": "derivative(x^2 + 8*x + 3, x)"},
    {"category": "calculus", "expr": "d/dx(4*x^4 - x)"},
    {"category": "calculus", "expr": "integrate(3*x^2 + 1, x, 0, 2)"},
    {"category": "calculus", "expr": 'P("4x^4 - x").derivative()'},
    {"category": "calculus", "expr": 'P("3x^2 + 1").integral(1/3, 5/2)'},
    {"category": "calculus", "expr": 'limit(P("x^2 - 1") / P("x - 1"), 1)'},
    # combinatorics
    {"category": "combinatorics", "expr": "choose(52, 5)"},
    {"category": "combinatorics", "expr": "factorial(12)"},
    {"category": "combinatorics", "expr": "arrange(10, 3)"},
    {"category": "combinatorics", "expr": "choose(1000, 500)"},
    {"category": "combinatorics", "expr": "choose(3, 5)"},
    {"category": "combinatorics", "expr": "nCr(10, 3)"},
    # multi-line programs
    {"category": "multi-line programs", "expr": "let a = 12\nlet b = 18\ngcd(a, b) + lcm(a, b)"},
    {
        "category": "multi-line programs",
        "expr": 'let xs = range(1, 11)\nsum(map(xs, "n", if mod(n, 2) == 0 { n } else { 0 }))',
    },
    {"category": "multi-line programs", "expr": "let a = 12\nlet b = a + 5"},
    {"category": "multi-line programs", "expr": "let sum = 1 + 2\nsum"},
    {
        "category": "multi-line programs",
        "expr": 'let xs = range(1, 11)\nsum(map(xs, "n", if(mod(n, 2) == 0, n, 0)))',
    },
    {"category": "multi-line programs", "expr": "for i in range(1, 10): i"},
    {
        "category": "multi-line programs",
        "expr": 'sum(map(range(1, 300), "a", sum(map(range(1, 300), "b", a + b))))',
    },
    # unknown functions
    {"category": "unknown functions", "expr": "factor(948109639680)"},
    {"category": "unknown functions", "expr": "expand((x + 8)*(x - 8))"},
    {"category": "unknown functions", "expr": "simplify(2/4 + 1/6)"},
    {"category": "unknown functions", "expr": "float(1/3)"},
    {"category": "unknown functions", "expr": "print(42)"},
    {"category": "unknown functions", "expr": "prime_factors(360)"},
)

_UNKNOWN_FN_RE = re.compile(r"unknown function '([^']+)'")
_UNKNOWN_ID_RE = re.compile(r"unknown identifier '([^']+)'")
_INCOMPAT_UNITS_RE = re.compile(r"^cannot .+ incompatible units\b")
_VALUE_PREFIX_RE = re.compile(r"^([a-z][a-z0-9_]*):\s*(.*)$")


def _sort_counter(counter: Counter[str]) -> dict[str, int]:
    return dict(sorted(counter.items(), key=lambda item: (-item[1], item[0])))


def _rate(part: int, total: int) -> float:
    return round(part / total, 4) if total else 0.0


def _pct(part: int, total: int) -> str:
    return f"{(100.0 * part / total):.1f}%" if total else "0.0%"


def _truncate(text: str, limit: int = 110) -> str:
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 3)] + "..."


def _md_escape(text: str) -> str:
    return text.replace("|", "\\|").replace("\r\n", "\n").replace("\n", "\\n")


def _md_code(text: str, limit: int = 100) -> str:
    clipped = _truncate(text.replace("\r\n", "\n"), limit)
    escaped = _md_escape(clipped).replace("`", "\\`")
    return f"`{escaped}`"


def classify_output(out: str) -> dict[str, str | None]:
    """Classify one `math_engine.mjs try` output string."""
    raw = (out or "").strip()
    if not raw:
        return {
            "status": "other",
            "kind": "empty",
            "message": "",
            "raw_error": "",
            "unknown_function": None,
            "unknown_identifier": None,
        }

    first_line = raw.splitlines()[0].strip()

    if raw.startswith("refused:"):
        body = " ".join(raw.removeprefix("refused:").strip().split())
        if body.startswith("syntax error:"):
            category, message = "syntax", body.removeprefix("syntax error:").strip()
        elif body.startswith("static check error:"):
            category, message = "static", body.removeprefix("static check error:").strip()
        elif body.startswith("runtime error:"):
            category, message = "runtime", body.removeprefix("runtime error:").strip()
        elif body.startswith("step limit exceeded"):
            category, message = "step limit", body
        elif body.startswith("overflow:"):
            category, message = "overflow", body.removeprefix("overflow:").strip()
        elif body.startswith("domain error:"):
            category, message = "domain", body.removeprefix("domain error:").strip()
        elif body.startswith("division by zero"):
            category, message = "domain", body
        elif body.startswith("non-terminating decimal:"):
            category, message = "domain", body
        elif body.startswith("parse error:"):
            category, message = "parse", body.removeprefix("parse error:").strip()
        elif body.startswith("type error:"):
            category, message = "type", body.removeprefix("type error:").strip()
        elif _INCOMPAT_UNITS_RE.match(body):
            category, message = "type", body
        elif body.startswith("restatement refused:"):
            category, message = "restatement", body.removeprefix("restatement refused:").strip()
        elif body.startswith("format error:"):
            category, message = "format", body.removeprefix("format error:").strip()
        else:
            category, message = "other refusal", body

        fn_match = _UNKNOWN_FN_RE.search(message)
        id_match = _UNKNOWN_ID_RE.search(message)
        return {
            "status": "refusal",
            "kind": category,
            "message": message,
            "raw_error": body,
            "unknown_function": fn_match.group(1) if fn_match else None,
            "unknown_identifier": id_match.group(1) if id_match else None,
        }

    value_match = _VALUE_PREFIX_RE.match(first_line)
    if value_match and value_match.group(1) in VALUE_KINDS:
        return {
            "status": "value",
            "kind": value_match.group(1),
            "message": value_match.group(2).strip(),
            "raw_error": "",
            "unknown_function": None,
            "unknown_identifier": None,
        }

    if raw.startswith("tool error:"):
        kind, message = "tool error", raw.removeprefix("tool error:").strip()
    elif raw.startswith("usage:"):
        kind, message = "usage", first_line
    else:
        kind, message = "non-value", first_line

    return {
        "status": "other",
        "kind": kind,
        "message": message,
        "raw_error": "",
        "unknown_function": None,
        "unknown_identifier": None,
    }


def discover_result_files(evals_dir: Path = DEFAULT_EVALS_DIR) -> list[Path]:
    """Return sorted result JSON files from `results/*.json` and `pilot_results*.json`."""
    found: list[Path] = []
    seen: set[Path] = set()
    results_dir = evals_dir / "results"
    candidates: list[Path] = []
    if results_dir.is_dir():
        candidates.extend(sorted(results_dir.glob("*.json")))
    candidates.extend(sorted(evals_dir.glob("pilot_results*.json")))
    for path in candidates:
        resolved = path.resolve()
        if resolved not in seen:
            seen.add(resolved)
            found.append(path)
    return found


def infer_run_metadata(path: Path, data: dict) -> tuple[str, str, str]:
    """Infer `(dataset, model, reasoning)` from a result JSON file."""
    summary = data.get("summary") or {}
    model = str(summary.get("model") or path.stem)
    reasoning = str(summary.get("reasoning") or "")
    if summary.get("set"):
        dataset = str(summary["set"])
    elif path.stem == "pilot_results":
        dataset = "taleem-pilot"
    elif path.stem.startswith("pilot_results_"):
        dataset = f"taleem-pilot-{path.stem.removeprefix('pilot_results_')}"
    else:
        dataset = path.stem
    return dataset, model, reasoning


def load_recorded_calls(paths: Iterable[Path]) -> list[dict]:
    """Load and classify all recorded tool calls across the supplied JSON files."""
    calls: list[dict] = []
    for path in paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        dataset, model, reasoning = infer_run_metadata(path, data)
        for row in data.get("results") or []:
            problem_id = row.get("id") or row.get("question_id") or ""
            group = row.get("group") or row.get("answer_type") or ""
            for call in row.get("tool_calls") or []:
                expr = str(call.get("expr") or "")
                out = str(call.get("out") or "")
                calls.append({
                    "file": path.name,
                    "dataset": dataset,
                    "model": model,
                    "reasoning": reasoning,
                    "problem_id": str(problem_id),
                    "group": str(group),
                    "expr": expr,
                    "out": out,
                    "classified": classify_output(out),
                })
    return calls


def _build_group_row(calls: list[dict], **labels: object) -> dict:
    total = len(calls)
    values = 0
    refusals = 0
    other = 0
    value_kinds: Counter[str] = Counter()
    refusal_categories: Counter[str] = Counter()
    files: set[str] = set()
    for call in calls:
        files.add(call["file"])
        cls = call["classified"]
        status = cls["status"]
        kind = str(cls["kind"])
        if status == "value":
            values += 1
            value_kinds[kind] += 1
        elif status == "refusal":
            refusals += 1
            refusal_categories[kind] += 1
        else:
            other += 1
    return {
        **labels,
        "files": sorted(files),
        "total": total,
        "values": values,
        "refusals": refusals,
        "other": other,
        "refusal_rate": _rate(refusals, total),
        "value_kinds": _sort_counter(value_kinds),
        "refusal_categories": _sort_counter(refusal_categories),
    }


def _select_examples(
    calls: list[dict],
    refusal_categories: dict[str, int],
    pair_counts: Counter[tuple[str, str]],
    max_examples: int,
) -> list[dict]:
    if max_examples <= 0:
        return []

    first_by_pair: dict[tuple[str, str], dict] = {}
    for call in calls:
        cls = call["classified"]
        if cls["status"] != "refusal":
            continue
        pair = (str(cls["kind"]), str(cls["message"]))
        first_by_pair.setdefault(pair, call)

    ordered_pairs = sorted(
        pair_counts.items(),
        key=lambda item: (-item[1], item[0][0], item[0][1]),
    )
    selected: list[dict] = []
    chosen_pairs: set[tuple[str, str]] = set()

    # Pass 1: one top refusal per category present.
    ordered_cats = sorted(refusal_categories.items(), key=lambda item: (-item[1], item[0]))
    for category, _ in ordered_cats:
        if len(selected) >= max_examples:
            break
        for (cat, msg), count in ordered_pairs:
            if cat == category:
                pair = (cat, msg)
                sample = first_by_pair[pair]
                chosen_pairs.add(pair)
                selected.append({
                    "category": cat,
                    "count": count,
                    "dataset": sample["dataset"],
                    "model": sample["model"],
                    "problem_id": sample["problem_id"],
                    "expr": sample["expr"],
                    "message": msg,
                })
                break

    # Pass 2: fill remaining slots with next most frequent pairs overall.
    for pair, count in ordered_pairs:
        if len(selected) >= max_examples:
            break
        if pair in chosen_pairs:
            continue
        cat, msg = pair
        sample = first_by_pair[pair]
        chosen_pairs.add(pair)
        selected.append({
            "category": cat,
            "count": count,
            "dataset": sample["dataset"],
            "model": sample["model"],
            "problem_id": sample["problem_id"],
            "expr": sample["expr"],
            "message": msg,
        })

    return selected


def aggregate_calls(calls: list[dict], top_n: int = 15, max_examples: int = 10) -> dict:
    """Aggregate classified tool calls across datasets, models, kinds, and messages."""
    value_kinds: Counter[str] = Counter()
    refusal_categories: Counter[str] = Counter()
    other_kinds: Counter[str] = Counter()
    pair_counts: Counter[tuple[str, str]] = Counter()
    syntax_counts: Counter[str] = Counter()
    runtime_counts: Counter[str] = Counter()
    unknown_fns: Counter[str] = Counter()
    unknown_fn_sample: dict[str, str] = {}
    unknown_ids: Counter[str] = Counter()
    unknown_id_sample: dict[str, str] = {}

    grouped_dm: dict[tuple[str, str], list[dict]] = defaultdict(list)
    grouped_d: dict[str, list[dict]] = defaultdict(list)
    grouped_m: dict[str, list[dict]] = defaultdict(list)

    value_calls = 0
    refusal_calls = 0
    other_calls = 0

    for call in calls:
        grouped_dm[(call["dataset"], call["model"])].append(call)
        grouped_d[call["dataset"]].append(call)
        grouped_m[call["model"]].append(call)

        cls = call["classified"]
        status = cls["status"]
        kind = str(cls["kind"])
        msg = str(cls["message"])
        if status == "value":
            value_calls += 1
            value_kinds[kind] += 1
        elif status == "refusal":
            refusal_calls += 1
            refusal_categories[kind] += 1
            pair_counts[(kind, msg)] += 1
            if kind == "syntax":
                syntax_counts[msg] += 1
            elif kind == "runtime":
                runtime_counts[msg] += 1
            if cls["unknown_function"]:
                fn_name = str(cls["unknown_function"])
                unknown_fns[fn_name] += 1
                unknown_fn_sample.setdefault(fn_name, call["expr"])
            if cls["unknown_identifier"]:
                id_name = str(cls["unknown_identifier"])
                unknown_ids[id_name] += 1
                unknown_id_sample.setdefault(id_name, call["expr"])
        else:
            other_calls += 1
            other_kinds[kind] += 1

    by_dataset_model = []
    for (dataset, model), items in sorted(grouped_dm.items()):
        reasonings = sorted({c["reasoning"] for c in items if c["reasoning"]})
        by_dataset_model.append(
            _build_group_row(
                items,
                dataset=dataset,
                model=model,
                reasoning=", ".join(reasonings),
            )
        )

    by_dataset = [
        _build_group_row(items, dataset=dataset)
        for dataset, items in sorted(grouped_d.items())
    ]
    by_model = [
        _build_group_row(items, model=model)
        for model, items in sorted(grouped_m.items())
    ]

    top_refusal_messages = [
        {"category": cat, "message": msg, "count": count}
        for (cat, msg), count in sorted(
            pair_counts.items(),
            key=lambda item: (-item[1], item[0][0], item[0][1]),
        )[:top_n]
    ]
    top_syntax_messages = [
        {"message": msg, "count": count}
        for msg, count in sorted(syntax_counts.items(), key=lambda item: (-item[1], item[0]))[:top_n]
    ]
    top_runtime_messages = [
        {"message": msg, "count": count}
        for msg, count in sorted(runtime_counts.items(), key=lambda item: (-item[1], item[0]))[:top_n]
    ]
    top_unknown_functions = [
        {"name": name, "count": count, "sample_expr": unknown_fn_sample[name]}
        for name, count in sorted(unknown_fns.items(), key=lambda item: (-item[1], item[0]))[:top_n]
    ]
    top_unknown_identifiers = [
        {"name": name, "count": count, "sample_expr": unknown_id_sample[name]}
        for name, count in sorted(unknown_ids.items(), key=lambda item: (-item[1], item[0]))[:top_n]
    ]

    total = len(calls)
    return {
        "total_calls": total,
        "value_calls": value_calls,
        "refusal_calls": refusal_calls,
        "other_calls": other_calls,
        "refusal_rate": _rate(refusal_calls, total),
        "value_kinds": _sort_counter(value_kinds),
        "refusal_categories": _sort_counter(refusal_categories),
        "other_kinds": _sort_counter(other_kinds),
        "by_dataset_model": by_dataset_model,
        "by_dataset": by_dataset,
        "by_model": by_model,
        "top_refusal_messages": top_refusal_messages,
        "top_syntax_messages": top_syntax_messages,
        "top_runtime_messages": top_runtime_messages,
        "top_unknown_functions": top_unknown_functions,
        "top_unknown_identifiers": top_unknown_identifiers,
        "examples": _select_examples(calls, dict(refusal_categories), pair_counts, max_examples),
    }


def run_engine_try(expr: str, root: Path = ROOT, timeout: float = 30.0) -> str:
    """Run one expression through `node src/math_engine.mjs try`."""
    try:
        done = subprocess.run(
            ["node", "src/math_engine.mjs", "try", expr],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return (done.stdout or done.stderr).strip()
    except Exception as exc:
        return f"tool error: {exc}"


def run_probes(
    probes: Iterable[dict[str, str]] = PROBES,
    root: Path = ROOT,
    workers: int = 8,
) -> dict:
    """Run the fixed probe list through the live engine and classify every output."""
    probe_list = list(probes)
    with ThreadPoolExecutor(max_workers=max(1, workers)) as executor:
        outputs = list(executor.map(lambda p: run_engine_try(p["expr"], root=root), probe_list))

    results = []
    value_kinds: Counter[str] = Counter()
    refusal_categories: Counter[str] = Counter()
    other_kinds: Counter[str] = Counter()
    unknown_fns: Counter[str] = Counter()
    by_cat_buckets: dict[str, dict[str, object]] = {}

    values = 0
    refusals = 0
    other = 0

    for probe, out in zip(probe_list, outputs):
        category = probe["category"]
        expr = probe["expr"]
        cls = classify_output(out)
        results.append({
            "category": category,
            "expr": expr,
            "out": out,
            "status": cls["status"],
            "kind": cls["kind"],
            "message": cls["message"],
            "unknown_function": cls["unknown_function"],
            "unknown_identifier": cls["unknown_identifier"],
        })

        bucket = by_cat_buckets.setdefault(
            category,
            {
                "category": category,
                "total": 0,
                "values": 0,
                "refusals": 0,
                "other": 0,
                "value_kinds": Counter(),
                "refusal_categories": Counter(),
            },
        )
        bucket["total"] = int(bucket["total"]) + 1

        if cls["status"] == "value":
            values += 1
            value_kinds[str(cls["kind"])] += 1
            bucket["values"] = int(bucket["values"]) + 1
            bucket["value_kinds"][str(cls["kind"])] += 1  # type: ignore[index]
        elif cls["status"] == "refusal":
            refusals += 1
            refusal_categories[str(cls["kind"])] += 1
            bucket["refusals"] = int(bucket["refusals"]) + 1
            bucket["refusal_categories"][str(cls["kind"])] += 1  # type: ignore[index]
            if cls["unknown_function"]:
                unknown_fns[str(cls["unknown_function"])] += 1
        else:
            other += 1
            other_kinds[str(cls["kind"])] += 1
            bucket["other"] = int(bucket["other"]) + 1

    by_category = []
    for cat in dict.fromkeys(p["category"] for p in probe_list):
        b = by_cat_buckets[cat]
        total_b = int(b["total"])
        refusals_b = int(b["refusals"])
        by_category.append({
            "category": cat,
            "total": total_b,
            "values": int(b["values"]),
            "refusals": refusals_b,
            "other": int(b["other"]),
            "refusal_rate": _rate(refusals_b, total_b),
            "value_kinds": _sort_counter(b["value_kinds"]),  # type: ignore[arg-type]
            "refusal_categories": _sort_counter(b["refusal_categories"]),  # type: ignore[arg-type]
        })

    total = len(results)
    return {
        "total": total,
        "values": values,
        "refusals": refusals,
        "other": other,
        "refusal_rate": _rate(refusals, total),
        "value_kinds": _sort_counter(value_kinds),
        "refusal_categories": _sort_counter(refusal_categories),
        "other_kinds": _sort_counter(other_kinds),
        "unknown_functions": _sort_counter(unknown_fns),
        "by_category": by_category,
        "results": results,
    }


def _ordered_categories(counts: dict[str, int]) -> list[str]:
    known = [cat for cat in REFUSAL_CATEGORIES if counts.get(cat, 0) > 0]
    extra = sorted(cat for cat, n in counts.items() if n > 0 and cat not in REFUSAL_CATEGORIES)
    return known + extra


def render_markdown(
    recorded: dict,
    probes: dict | None = None,
    files: list[Path] | None = None,
) -> str:
    """Render the gap report as markdown."""
    lines: list[str] = ["# Math Engine LLM Tool Gap Report", ""]

    if files:
        file_names = ", ".join(f"`{p.name}`" for p in files)
        lines.append(f"Scanned {len(files)} result files: {file_names}.")
        lines.append("")

    # Headline summary
    lines.append("## Headline Summary")
    lines.append("")
    lines.append("| Source | Calls | Values | Refusals | Other | Refusal Rate |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    lines.append(
        f"| Recorded runs | {recorded['total_calls']} | {recorded['value_calls']} | "
        f"{recorded['refusal_calls']} | {recorded['other_calls']} | "
        f"{_pct(recorded['refusal_calls'], recorded['total_calls'])} |"
    )
    if probes is not None:
        lines.append(
            f"| Live probes | {probes['total']} | {probes['values']} | "
            f"{probes['refusals']} | {probes['other']} | "
            f"{_pct(probes['refusals'], probes['total'])} |"
        )
    lines.append("")

    # Recorded runs
    lines.append("## Recorded Runs Summary")
    lines.append("")

    cats = _ordered_categories(recorded["refusal_categories"])
    lines.append("### By Dataset and Model")
    lines.append("")
    header = ["Dataset", "Model", "Reasoning", "Calls", "Values", "Refusals", "Other", "Refusal %", *cats]
    align = ["---", "---", "---", "---:", "---:", "---:", "---:", "---:", *(["---:"] * len(cats))]
    lines.append("| " + " | ".join(header) + " |")
    lines.append("| " + " | ".join(align) + " |")
    for row in recorded["by_dataset_model"]:
        cat_cells = [str(row["refusal_categories"].get(cat, 0)) for cat in cats]
        lines.append(
            "| "
            + " | ".join([
                _md_escape(row["dataset"]),
                _md_code(row["model"], 60),
                _md_escape(row["reasoning"] or "-"),
                str(row["total"]),
                str(row["values"]),
                str(row["refusals"]),
                str(row["other"]),
                _pct(row["refusals"], row["total"]),
                *cat_cells,
            ])
            + " |"
        )
    total_cat_cells = [str(recorded["refusal_categories"].get(cat, 0)) for cat in cats]
    lines.append(
        "| "
        + " | ".join([
            "**Total**",
            "",
            "",
            f"**{recorded['total_calls']}**",
            f"**{recorded['value_calls']}**",
            f"**{recorded['refusal_calls']}**",
            f"**{recorded['other_calls']}**",
            f"**{_pct(recorded['refusal_calls'], recorded['total_calls'])}**",
            *[f"**{c}**" for c in total_cat_cells],
        ])
        + " |"
    )
    lines.append("")

    lines.append("### By Dataset")
    lines.append("")
    lines.append("| Dataset | Calls | Values | Refusals | Other | Refusal % |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    for row in recorded["by_dataset"]:
        lines.append(
            f"| {_md_escape(row['dataset'])} | {row['total']} | {row['values']} | "
            f"{row['refusals']} | {row['other']} | {_pct(row['refusals'], row['total'])} |"
        )
    lines.append("")

    lines.append("### By Model")
    lines.append("")
    lines.append("| Model | Calls | Values | Refusals | Other | Refusal % |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    for row in recorded["by_model"]:
        lines.append(
            f"| {_md_code(row['model'], 60)} | {row['total']} | {row['values']} | "
            f"{row['refusals']} | {row['other']} | {_pct(row['refusals'], row['total'])} |"
        )
    lines.append("")

    lines.append("### Successful Value Kinds")
    lines.append("")
    lines.append("| Kind | Count | Share of Values |")
    lines.append("| --- | ---: | ---: |")
    for kind, count in recorded["value_kinds"].items():
        lines.append(f"| `{kind}` | {count} | {_pct(count, recorded['value_calls'])} |")
    if not recorded["value_kinds"]:
        lines.append("| (none) | 0 | 0.0% |")
    lines.append("")

    lines.append("### Refusal Categories")
    lines.append("")
    lines.append("| Category | Count | Share of Refusals |")
    lines.append("| --- | ---: | ---: |")
    for cat in cats:
        count = recorded["refusal_categories"][cat]
        lines.append(f"| `{cat}` | {count} | {_pct(count, recorded['refusal_calls'])} |")
    if recorded["other_kinds"]:
        for kind, count in recorded["other_kinds"].items():
            lines.append(f"| `{kind}` (other) | {count} | - |")
    if not cats and not recorded["other_kinds"]:
        lines.append("| (none) | 0 | 0.0% |")
    lines.append("")

    lines.append("### Top Refusal Messages")
    lines.append("")
    lines.append("| Count | Category | Message |")
    lines.append("| ---: | --- | --- |")
    for item in recorded["top_refusal_messages"]:
        lines.append(
            f"| {item['count']} | `{item['category']}` | {_md_escape(_truncate(item['message'], 140))} |"
        )
    if not recorded["top_refusal_messages"]:
        lines.append("| 0 | - | (none) |")
    lines.append("")

    lines.append("### Top Syntax Messages")
    lines.append("")
    lines.append("| Count | Message |")
    lines.append("| ---: | --- |")
    for item in recorded["top_syntax_messages"]:
        lines.append(f"| {item['count']} | {_md_escape(_truncate(item['message'], 140))} |")
    if not recorded["top_syntax_messages"]:
        lines.append("| 0 | (none) |")
    lines.append("")

    lines.append("### Top Runtime Messages")
    lines.append("")
    lines.append("| Count | Message |")
    lines.append("| ---: | --- |")
    for item in recorded["top_runtime_messages"]:
        lines.append(f"| {item['count']} | {_md_escape(_truncate(item['message'], 140))} |")
    if not recorded["top_runtime_messages"]:
        lines.append("| 0 | (none) |")
    lines.append("")

    lines.append("### Top Unknown Functions")
    lines.append("")
    lines.append("| Count | Function | Sample Input |")
    lines.append("| ---: | --- | --- |")
    for item in recorded["top_unknown_functions"]:
        lines.append(
            f"| {item['count']} | `{_md_escape(item['name'])}` | {_md_code(item['sample_expr'], 80)} |"
        )
    if not recorded["top_unknown_functions"]:
        lines.append("| 0 | - | (none) |")
    lines.append("")

    lines.append("### Top Unknown Identifiers")
    lines.append("")
    lines.append("| Count | Identifier | Sample Input |")
    lines.append("| ---: | --- | --- |")
    for item in recorded["top_unknown_identifiers"]:
        lines.append(
            f"| {item['count']} | `{_md_escape(item['name'])}` | {_md_code(item['sample_expr'], 80)} |"
        )
    if not recorded["top_unknown_identifiers"]:
        lines.append("| 0 | - | (none) |")
    lines.append("")

    lines.append("### Concrete Examples")
    lines.append("")
    if recorded["examples"]:
        for ex in recorded["examples"]:
            pid = f", `{ex['problem_id']}`" if ex["problem_id"] else ""
            lines.append(
                f"- **{ex['category']}** (x{ex['count']}, {ex['dataset']} / `{ex['model']}`{pid}): "
                f"{_md_code(ex['expr'], 100)} -> {_md_escape(_truncate(ex['message'], 140))}"
            )
    else:
        lines.append("- (none)")
    lines.append("")

    # Live probes
    if probes is not None:
        lines.append("## Live Engine Probes")
        lines.append("")
        lines.append("Run against current `main` engine via `node src/math_engine.mjs try`.")
        lines.append("")

        lines.append("### Probe Summary by Category")
        lines.append("")
        lines.append("| Category | Probes | Values | Refusals | Other | Refusal % |")
        lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
        for row in probes["by_category"]:
            lines.append(
                f"| {_md_escape(row['category'])} | {row['total']} | {row['values']} | "
                f"{row['refusals']} | {row['other']} | {_pct(row['refusals'], row['total'])} |"
            )
        lines.append("")

        lines.append("### Probe Value Kinds and Refusal Categories")
        lines.append("")
        lines.append("| Status | Kind / Category | Count |")
        lines.append("| --- | --- | ---: |")
        for kind, count in probes["value_kinds"].items():
            lines.append(f"| value | `{kind}` | {count} |")
        for cat in _ordered_categories(probes["refusal_categories"]):
            lines.append(f"| refusal | `{cat}` | {probes['refusal_categories'][cat]} |")
        for kind, count in probes["other_kinds"].items():
            lines.append(f"| other | `{kind}` | {count} |")
        lines.append("")

        lines.append("### Probe Unknown Functions")
        lines.append("")
        lines.append("| Function | Count |")
        lines.append("| --- | ---: |")
        for name, count in probes["unknown_functions"].items():
            lines.append(f"| `{_md_escape(name)}` | {count} |")
        if not probes["unknown_functions"]:
            lines.append("| (none) | 0 |")
        lines.append("")

        lines.append("### Probe Results")
        lines.append("")
        lines.append("| Category | Input | Status | Kind | Detail |")
        lines.append("| --- | --- | --- | --- | --- |")
        for row in probes["results"]:
            lines.append(
                f"| {_md_escape(row['category'])} | {_md_code(row['expr'], 70)} | "
                f"{row['status']} | `{row['kind']}` | "
                f"{_md_escape(_truncate(row['message'], 90))} |"
            )
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument(
        "--evals-dir",
        type=Path,
        default=DEFAULT_EVALS_DIR,
        help="directory containing results/*.json and pilot_results*.json",
    )
    parser.add_argument("--no-probes", action="store_true", help="skip live node probe runs")
    parser.add_argument("--workers", type=int, default=8, help="parallel workers for live probes")
    parser.add_argument("--top", type=int, default=15, help="number of top messages/functions to list")
    parser.add_argument("--json", action="store_true", help="emit structured JSON instead of markdown")
    args = parser.parse_args(argv)

    files = discover_result_files(args.evals_dir)
    calls = load_recorded_calls(files)
    recorded = aggregate_calls(calls, top_n=args.top)
    probes = None if args.no_probes else run_probes(PROBES, root=ROOT, workers=args.workers)

    if args.json:
        payload = {
            "files": [p.name for p in files],
            "recorded": recorded,
            "probes": probes,
        }
        print(json.dumps(payload, indent=2))
    else:
        sys.stdout.write(render_markdown(recorded, probes=probes, files=files))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

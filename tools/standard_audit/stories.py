"""Check first-attempt written models against fixed, independently authored assignments."""
from __future__ import annotations

import argparse
from collections import Counter
from fractions import Fraction
import json
from pathlib import Path
import re
import subprocess

import lessons
from audit import Case, HERE, ROOT, WASM, digest, write_json
from replay import verify
from structure import parse_side

PROMPT = ROOT / "docs/math-delegation/G-blind-stories.md"
KEYS = HERE / "story_keys.json"


def split(statement):
    if not isinstance(statement, str) or len(statement) > 512 or not statement.isascii():
        raise ValueError("Expected a short ASCII statement")
    lhs, op, rhs = re.split(r"(<=|>=|[<>=])", statement)
    return [lhs.strip(), op, rhs.strip()]


def tree(parts):
    lhs, op, rhs = parts
    return lessons.expression(lhs, "x"), op, lessons.expression(rhs, "x")


def operations(parts):
    lhs, op, rhs = parts
    return parse_side(lhs, "x"), op, parse_side(rhs, "x")


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate field in model response")
    return obj


def records(text, keys):
    found = {}
    for line in text.splitlines():
        obj = json.loads(line, object_pairs_hook=unique_fields)
        key = obj.get("id") if isinstance(obj, dict) else None
        if not isinstance(key, str) or key not in keys or key in found:
            raise ValueError(f"Unexpected or duplicate ID {key!r}")
        found[key] = obj
    return found


def evaluate(answers):
    keys = json.loads(KEYS.read_text())
    if list(keys) != re.findall(r"^\d+\. (S\d+)\.", PROMPT.read_text(), re.M):
        raise ValueError("Review the written prompts and answer key together")
    rows = records(answers, keys)
    results, requests, diagnostics = {}, {}, {}
    for key, expected in keys.items():
        row = rows.get(key)
        if row is None:
            results[key] = "missing"
        elif row.get("review") is True and set(row) == {"id", "review"}:
            results[key] = "review" if expected is None else "unneeded review"
        elif expected is None:
            results[key] = "should review"
        elif set(row) != {"id", "statement", "prompt", "graph"}:
            results[key] = "format"
        else:
            kind, source, sign, bound = expected
            if row["prompt"] != kind or row["graph"] is not (sign != "="):
                results[key] = "context or graph"
                continue
            original = split(source)
            try:
                parts = split(row["statement"])
                if tree(parts) != tree(original):
                    # A different syntax tree never scores an exact match. Diagnose
                    # commuted operations separately without changing the answer key.
                    results[key] = "different tree"
                    same_operations = operations(parts) == operations(original)
                    diagnostics[key] = dict(same_operations=same_operations)
                    if not same_operations:
                        continue
            except (ValueError, SyntaxError, RecursionError, ZeroDivisionError):
                results[key] = "invalid statement"
                continue
            # Run the candidate spelling. The required result and drawing come from the key.
            requests[key] = lessons.request(Case(key, *parts, sign, Fraction(bound)), kind)

    if requests:
        data = subprocess.check_output(["node", str(HERE / "lessons.mjs")],
                                       input=json.dumps(list(requests.values())), text=True, timeout=60)
        for (key, req), res in zip(requests.items(), json.loads(data), strict=True):
            d = res.get("derivation")
            checked = (d and res["tests"].get("author") and all(res["tests"].values())
                       and verify(req["original"], d["steps"], d["answer"], d["shade"]))
            if key in diagnostics:
                diagnostics[key]["checked_lesson"] = bool(checked)
            else:
                results[key] = "lesson" if checked else "failed lesson"
    counts = Counter(results.values())
    return dict(wasm=digest(WASM), prompt=digest(PROMPT), key=digest(KEYS),
                total=len(keys), passed=counts["lesson"] + counts["review"],
                counts=dict(counts), results={key: results[key] for key in keys}, diagnostics=diagnostics)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("attempt", type=Path, help="JSON Lines response to G-blind-stories.md")
    parser.add_argument("--out", type=Path, help="optional score file, separate from the first attempt")
    args = parser.parse_args()
    if args.out and args.attempt.resolve() == args.out.resolve():
        parser.error("Use a different output file")
    score = evaluate(args.attempt.read_text())
    score["attempt"] = digest(args.attempt)
    if args.out:
        write_json(args.out, score)
    print(f"{score['passed']}/{score['total']} written assignments", score["counts"])
    for key, result in score["results"].items():
        if result not in ("lesson", "review"):
            print(key, result)
    raise SystemExit(int(score["passed"] != score["total"]))

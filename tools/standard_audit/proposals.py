"""Score blind H proposals. Never accept assignments or answer keys from the model."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import subprocess

from audit import ROOT, WASM, digest, write_json
import prove

PROMPT = ROOT/"docs/math-delegation/H-proposed-steps.md"


def assignments():
    items = re.findall(r"^\| (H\d+) \| `([^`]+)` \| (\w+) \|$", PROMPT.read_text(), re.M)
    if [key for key, *_ in items] != [f"H{i:02}" for i in range(1, 9)]:
        raise ValueError("Review the assignment table")
    return items


def trial(assignment, row):
    key, statement, first = assignment
    if not isinstance(row, dict) or set(row) != {"id", "steps"} or row["id"] != key:
        return "record", None
    steps = row["steps"]
    if not isinstance(steps, list) or not 1 <= len(steps) <= 16:
        return "format", None
    for step in steps:
        if (not isinstance(step, dict) or set(step) != {"rule", "operand", "after"}
                or not isinstance(step["rule"], str)
                or not (step["operand"] is None or isinstance(step["operand"], str))
                or not isinstance(step["after"], list) or len(step["after"]) != 3
                or not all(isinstance(x, str) for x in step["after"])):
            return "format", None
    if steps[0]["rule"] != first:
        return "method", None
    math = dict(operation="isolate", statement=statement, steps=steps, graph=bool(re.search("[<>]", statement)))
    problem = dict(id=key, level="practice", form="direct", math=math)
    pack = dict(checker="dsl", langs=["en", "es"], problem=[problem])
    response = subprocess.run(["node", ROOT/"src/kit_check.mjs", "pack-json"], text=True,
                              input=json.dumps(pack), capture_output=True, timeout=30)
    if response.returncode not in (0, 1):
        raise ValueError(response.stderr[:300])
    result, = json.loads(response.stdout)
    if response.returncode or not result.get("ok"):
        return "rejected", None
    d = result["derivation"]
    if result["id"] != key or d["steps"] != steps:
        raise ValueError("Proposed steps changed during verification")
    _, trace = prove.single(statement, json.dumps(d))
    return "accepted", trace


def score(path):
    rows = path.read_text(encoding="utf8").splitlines()
    tasks = assignments()
    if len(rows) != len(tasks):
        raise ValueError("Expected exactly eight JSON records")
    states, traces = {}, []
    for assignment, raw in zip(tasks, rows, strict=True):
        status, trace = trial(assignment, json.loads(raw))
        states[assignment[0]] = status
        if trace is not None:
            traces.append(trace)
    version = None
    if traces:
        env, version = prove.toolchain()
        prove.check(env, traces)
    return dict(submission=digest(path), wasm=digest(WASM), lean=version,
                mathlib=prove.MATHLIB if traces else None, accepted=len(traces),
                total=len(tasks), states=states, traces=traces)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    result = score(args.path)
    if args.out:
        write_json(args.out, result)
    print(json.dumps(result["states"]))
    raise SystemExit(int(result["accepted"] != result["total"]))

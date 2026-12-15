"""Can a single DSL program handle a whole family even when the numbers change?

Run without flags for the reference programs and negative controls. --score reads
one JSON Lines record per family with 'id' and 'dsl'. Missing families stay visible.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

from audit import OUT, WASM, cases, digest, engine, write_json

EXPRESSIONS = {
    "px+q": 'given.p * P("x") + given.q', "px-q": 'given.p * P("x") - given.q',
    "p(x+q)": 'given.p * (P("x") + given.q)', "p(x-q)": 'given.p * (P("x") - given.q)',
    "px": 'given.p * P("x")', "x/p": 'P("x") / given.p',
    "x+p": 'P("x") + given.p', "x-p": 'P("x") - given.p',
    "p+x": 'given.p + P("x")', "p-x": 'given.p - P("x")',
}


def family(case, dsl=False):
    expr = EXPRESSIONS[case.family] if dsl else case.family
    number = "r" if case.op == "=" else "q"
    target = "given." + number if dsl else number
    a, b = (expr, target) if "x" in case.left else (target, expr)
    if not dsl:
        return f"{a} {case.op} {b}"
    relation = f"Equation({a}, {b})" if case.op == "=" else f'Inequality({a}, "{case.op}", {b})'
    return relation + '.solvedFor("x")'


def evaluate(group, code):
    if code is None:
        return dict(size=len(group), counts=dict(missing=len(group)), passed=False)
    if not isinstance(code, str) or not code.strip() or len(code) > 2048:
        raise ValueError("Expected one short DSL program")
    inputs = [dict(dsl=code, given=dict(zip("pqr", row.parameters))) for row in group]
    actual = engine(inputs)
    first, counts = None, Counter()
    for row, values, got in zip(group, inputs, actual, strict=True):
        targets = [answer for _, answer in row.checks()]
        state = "match" if got in targets else "refused" if "error" in got else "wrong"
        counts[state] += 1
        if state != "match" and first is None:
            first = dict(given=values["given"], input=[row.left, row.op, row.right], expected=targets, got=got)
    return dict(size=len(group), dsl=code, counts=counts, passed=first is None, first_failure=first)


def run(path=None):
    groups = defaultdict(list)
    for case in cases():
        groups[family(case)].append(case)
    OUT.mkdir(parents=True, exist_ok=True)
    codes = {}
    controls = {}
    if path:
        for line in path.read_text(encoding="utf8").splitlines():
            obj = json.loads(line)
            name = obj["id"]
            if name not in groups or name in codes:
                raise ValueError(f"Unexpected or duplicate family {name}")
            codes[name] = obj["dsl"]
    else:
        codes = {name: family(group[0], dsl=True) for name, group in groups.items()}
        with (OUT / "family-prompts.jsonl").open("w", encoding="utf8") as stream:
            for name in groups:
                task = f"Solve {name} for x. Use the given rational numbers given.p, given.q"
                task += " and given.r" if groups[name][0].op == "=" else ""
                task += ". Here p is nonzero. Return one DSL program that works for every substitution."
                stream.write(json.dumps(dict(id=name, prompt=task)) + "\n")
        for label, name, wrong in [
            ("memorized", "px+q = r", 'Equation(P("x"),0).solvedFor("x")'),
            ("lost_grouping", "p(x+q) = r", codes["px+q = r"]),
            ("kept_direction", "px < q", 'Inequality(P("x"), "<", given.q / given.p).solvedFor("x")'),
        ]:
            result = evaluate(groups[name], wrong)
            if result["passed"] or not result["counts"]["match"] or "refused" in result["counts"]:
                raise ValueError(f"Ineffective control {label}")
            controls[label] = result
    results = {name: evaluate(group, codes.get(name)) for name, group in groups.items()}
    counts = sum((Counter(row["counts"]) for row in results.values()), Counter())
    passed = sum(row["passed"] for row in results.values())
    summary = dict(wasm=digest(WASM), passed=passed, total=len(results), counts=counts, controls=controls, results=results)
    write_json(OUT / ("family-score.json" if path else "families.json"), summary)
    print(f"{passed}/{len(results)} complete families", dict(counts))
    for name, row in controls.items():
        print(name, dict(row["counts"]))
    return int(passed != len(results))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--score", type=Path)
    raise SystemExit(run(parser.parse_args().score))

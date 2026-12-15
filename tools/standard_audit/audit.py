"""Run exact math checks for Florida MA.7.AR.2 against the shipped WASM.

Run from the repository root with python3 tools/standard_audit/audit.py.
This is a finite sample of coefficients, independent of the standards matrix.
"""
from __future__ import annotations

import hashlib
import itertools
import json
import subprocess
from collections import Counter
from dataclasses import dataclass
from fractions import Fraction as Q
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "dist" / "standard-audit"
WASM = ROOT / "web/wasm/kit_check.wasm"
NUMBERS = ("-5", "-1", "-2/3", "-0.25", "0", "0.4", "1", "4/3", "7")
REVERSE = {"=": "=", "<": ">", ">": "<", "<=": ">=", ">=": "<="}
GLYPH = {"<=": "≤", ">=": "≥"}


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf8")


def engine(codes):
    """Raise on any missing response. A DSL refusal is a result, never a skipped test."""
    done = subprocess.run(["node", str(HERE / "engine.mjs")], input=json.dumps(codes),
                          capture_output=True, text=True, check=True, timeout=120)
    results = json.loads(done.stdout)
    if len(results) != len(codes):
        raise ValueError("Incomplete engine batch")
    return results


def rational(q):
    return {"kind": "rational", "value": str(q)}


def comparison(var, sign, value):
    return {"kind": "comparison", "value": {
        "left": {var: "1"}, "op": GLYPH.get(sign, sign), "right": {"": str(value)} if value else {},
    }}


def region(sign, bound, variable="x"):
    lower = sign.startswith(">")
    return {"kind": "region", "value": {"letter": variable, "pieces": [{
        "low": rational(bound) if lower else None, "low_in": lower and "=" in sign,
        "high": None if lower else rational(bound), "high_in": not lower and "=" in sign,
    }]}}


@dataclass(frozen=True)
class Case:
    family: str
    left: str
    op: str
    right: str
    solution_op: str
    bound: Q
    variable: str = "x"
    parameters: tuple[str, ...] = ()

    def checks(self):
        lhs, rhs = [f'P({json.dumps(s)})' for s in (self.left, self.right)]
        if self.op == "=":
            relation = f"Equation({lhs},{rhs})"
            whole = f"solve({lhs}-{rhs})"
            expected = {"kind": "set", "value": [rational(self.bound)]}
        else:
            relation = f'Inequality({lhs},"{self.op}",{rhs})'
            whole = f'solve_ineq({lhs}-{rhs},0,"{self.op}")'
            expected = region(self.solution_op, self.bound, self.variable)
        return [(relation + f'.solvedFor("{self.variable}")', comparison(self.variable, self.solution_op, self.bound)),
                (whole, expected)]


def cases():
    """Use the inverse operations of each surface form, independently of Rust's polynomial reduction."""
    for p, q in itertools.product(NUMBERS, repeat=2):
        a, b = Q(p), Q(q)
        if not a:
            # Zero slopes and undefined division are separate controls, never single-bound answers.
            continue
        for r in NUMBERS:
            c = Q(r)
            for name, expr, value in [
                ("px+q", f"({p})*x+({q})", (c-b)/a),
                ("px-q", f"({p})*x-({q})", (c+b)/a),
                ("p(x+q)", f"({p})*(x+({q}))", c/a-b),
                ("p(x-q)", f"({p})*(x-({q}))", c/a+b),
            ]:
                yield Case(name, expr, "=", r, "=", value, parameters=(p, q, r))
                yield Case(name, r, "=", expr, "=", value, parameters=(p, q, r))
        for name, expr, decreasing, value in [
            ("px", f"({p})*x", a < 0, b/a), ("x/p", f"x/({p})", a < 0, b*a),
            ("x+p", f"x+({p})", False, b-a), ("x-p", f"x-({p})", False, b+a),
            ("p+x", f"({p})+x", False, b-a), ("p-x", f"({p})-x", True, a-b),
        ]:
            for op in ("<", ">", "<=", ">="):
                result = REVERSE[op] if decreasing else op
                yield Case(name, expr, op, q, result, value, parameters=(p, q))
                yield Case(name, q, op, expr, REVERSE[result], value, parameters=(p, q))


def run():
    OUT.mkdir(parents=True, exist_ok=True)
    teaching = json.loads(subprocess.check_output(["node", str(HERE / "engine.mjs"), "--teaching"], text=True))
    write_json(OUT / "teaching.json", teaching)
    rows = list(cases())
    counts, passed, failures = Counter(), Counter(), []
    with (OUT / "algebra.jsonl").open("w", encoding="utf8") as log:
        for start in range(0, len(rows), 256):
            batch = rows[start:start+256]
            checks = [case.checks() for case in batch]
            results = engine([code for pair in checks for code, _ in pair])
            for i, (case, pair) in enumerate(zip(batch, checks, strict=True)):
                tests = [{"dsl": code, "expected": expected, "actual": actual, "pass": expected == actual}
                         for (code, expected), actual in zip(pair, results[2*i:2*i+2], strict=True)]
                counts[case.family] += 1
                passed[case.family] += int(all(t["pass"] for t in tests))
                record = {"family": case.family, "input": [case.left, case.op, case.right], "tests": tests}
                log.write(json.dumps(record, ensure_ascii=False) + "\n")
                if not all(t["pass"] for t in tests):
                    failures.append(record)
    summary = {
        "wasm_sha256": digest(WASM), "numbers": NUMBERS, "total": sum(counts.values()),
        "passed": sum(passed.values()), "cases": counts, "both_paths_passed": passed,
        "first_failures": failures[:3],
    }
    write_json(OUT / "algebra-summary.json", summary)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    print("See teaching.json for separate diagnostics. These are outside the solve count.")
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(run())

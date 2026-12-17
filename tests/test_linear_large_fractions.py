"""Check the shipped solver near the proved 127-bit parameter boundary."""
import json
import subprocess
from collections import Counter
from fractions import Fraction
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REVERSE = {"=": "=", "<": ">", ">": "<", "<=": ">=", ">=": "<="}
RUN = """
import {readFileSync} from "node:fs";
import {loadMathEngineWasm} from "./src/math_engine.mjs";
const kit = await loadMathEngineWasm();
const rows = JSON.parse(readFileSync(0, "utf8")).map(statement => {
  const result = kit.solveLinear(statement);
  if (!result.ok) return result;
  const d = result.derivation;
  return {input:d.input, outcome:d.outcome, answer:d.answer, shade:d.shade,
          replay:kit.verifyLinear(statement, d).ok};
});
console.log(JSON.stringify(rows));
"""


def cases():
    m = 2**127 - 1
    q, r = Fraction(m - 2, m - 1), Fraction(-m, m - 2)
    for p in (Fraction(m - 1, m), Fraction(1 - m, m)):
        for form, expr, bound in [
            ("px+q", f"({p})*x+({q})", (r-q)/p),
            ("px-q", f"({p})*x-({q})", (r+q)/p),
            ("p(x+q)", f"({p})*(x+({q}))", r/p-q),
            ("p(x-q)", f"({p})*(x-({q}))", r/p+q),
        ]:
            yield [expr, "=", f"({r})"], "=", bound, form, p < 0
            yield [f"({r})", "=", expr], "=", bound, form, p < 0
        for form, expr, bound, decreasing in [
            ("px", f"({p})*x", q/p, p < 0), ("x/p", f"x/({p})", q*p, p < 0),
            ("x+p", f"x+({p})", q-p, False), ("x-p", f"x-({p})", q+p, False),
            ("p+x", f"({p})+x", q-p, False), ("p-x", f"({p})-x", p-q, True),
        ]:
            for op in ("<", "<=", ">", ">="):
                sign = REVERSE[op] if decreasing else op
                yield [expr, op, f"({q})"], sign, bound, form, p < 0
                yield [f"({q})", op, expr], REVERSE[sign], bound, form, p < 0


def test_large_rational_forms_and_replay():
    rows = list(cases())
    statements = ["".join(line) for line, *_ in rows]
    assert len(set(statements)) == len(rows) == 112
    shapes = Counter((form, line[1], "x" in line[0]) for line, _, _, form, _ in rows)
    assert len(shapes) == 56 and set(shapes.values()) == {2}
    assert sum(sign == "=" for _, sign, *_ in rows) == 16
    assert len({(form, line[1], "x" in line[0], neg) for line, _, _, form, neg in rows}) == 112
    output = subprocess.run(
        ["node", "--input-type=module", "-e", RUN], input=json.dumps(statements),
        cwd=ROOT, capture_output=True, check=True, text=True, timeout=45,
    )
    for (line, sign, bound, *_), got in zip(rows, json.loads(output.stdout), strict=True):
        value = {"left": {"x": "1"}, "op": {"<=": "≤", ">=": "≥"}.get(sign, sign),
                 "right": {"": str(bound)} if bound else {}}
        ray = None if sign == "=" else [
            str(bound), "left" if sign.startswith("<") else "right",
            "closed" if sign.endswith("=") else "open",
        ]
        assert got == {
            "input": line, "outcome": "isolated", "replay": True,
            "answer": {"kind": "comparison", "value": value}, "shade": ray,
        }, "".join(line)

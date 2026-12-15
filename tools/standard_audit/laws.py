"""Developer-only symbolic audit of the math specification, independent of the Rust implementation.

uv run --no-project --isolated --with z3-solver python tools/standard_audit/laws.py
"""
import itertools
import operator
from pathlib import Path

import z3

from audit import OUT, digest, write_json

OPS = {"=": operator.eq, "<": operator.lt, ">": operator.gt, "<=": operator.le, ">=": operator.ge}
FLIP = {"=": "=", "<": ">", "<=": ">=", ">": "<", ">=": "<="}


def run():
    x, p, q, r = z3.Reals("x p q r")
    results = []

    def check(name, guard, before, after, mutant=False):
        # A single differing x would disprove the full solution-set equivalence.
        solver = z3.SolverFor("QF_NRA")
        solver.set(timeout=5000)
        solver.add(guard)
        if solver.check() != z3.sat:
            raise ValueError(f"Inconsistent or undecided guard for {name}")
        solver.add(z3.Xor(before, after))
        outcome = solver.check()
        expected = z3.sat if mutant else z3.unsat
        row = dict(name=name, guard=str(guard), before=str(before), after=str(after),
                   mutation=mutant, result=str(outcome))
        if outcome == z3.sat:
            row["witness"] = {str(v): str(solver.model().eval(v, model_completion=True)) for v in [x, p, q, r]}
        if outcome != expected:
            raise ValueError(row)
        results.append(row)

    # Both signs of the coefficient and both placements of the variable.
    # Rational numbers are included because the statements hold for all such real inputs.
    for neg, swap in itertools.product([False, True], repeat=2):
        guard = p < 0 if neg else p > 0
        tag = ("negative" if neg else "positive") + (" right" if swap else " left")
        for expr, ans in [(p*x+q, (r-q)/p), (p*x-q, (r+q)/p), (p*(x+q), r/p-q), (p*(x-q), r/p+q)]:
            check(f"{expr} {tag}", guard, (r == expr) if swap else (expr == r), x == ans)
        for expr, bound, falls in [
            (p*x, q/p, neg), (x/p, p*q, neg), (x+p, q-p, False),
            (x-p, q+p, False), (p+x, q-p, False), (p-x, p-q, True),
        ]:
            for op in ("<", "<=", ">", ">="):
                original = OPS[op](q, expr) if swap else OPS[op](expr, q)
                solved = OPS[FLIP[op] if falls != swap else op](x, bound)
                check(f"{expr} {op} {tag}", guard, original, solved)
    # Zero shift is legal, zero scale makes the relation independent of x.
    # x/0 is excluded from the real language rather than assigned a truth value.
    for op, rel in OPS.items():
        check(f"zero slope {op}", p == 0, rel(p*x+q, r), rel(q, r))
        check(f"zero outer factor {op}", p == 0, rel(p*(x+q), r), rel(0, r))
        check(f"same shift {op}", True, rel(x, q), rel(x+p, q+p))
        check(f"swap {op}", True, rel(x, q), OPS[FLIP[op]](q, x))
        check(f"positive scale {op}", p > 0, rel(x, q), rel(x*p, q*p))
        check(f"negative scale {op}", p < 0, rel(x, q), OPS[FLIP[op]](x*p, q*p))
        check(f"negative divisor {op}", p < 0, rel(x, q), OPS[FLIP[op]](x/p, q/p))
        check(f"positive divisor {op}", p > 0, rel(x, q), rel(x/p, q/p))
    check("forgot to reverse", p < 0, p*x > q, x > q/p, True)
    check("open instead of closed", p > 0, p*x >= q, x > q/p, True)
    check("lost grouping", p > 0, p*(x+q) == r, x == (r-q)/p, True)
    check("changed sign", True, 3*x+2 == 5, x == z3.RealVal("7/3"), True)
    check("zero multiplier", p == 0, x == q, p*x == p*q, True)
    check("only principal root", True, x*x == 4, x == 2, True)
    check("changed subtrahend on one side", True, 3*x+2 == 5, 3*x == 5-99, True)
    proved = sum(not row["mutation"] for row in results)
    OUT.mkdir(parents=True, exist_ok=True)
    write_json(OUT / "laws.json", dict(z3=z3.get_version_string(), script_sha256=digest(Path(__file__)),
                                       unsat=proved, sat_controls=len(results)-proved, obligations=results))
    print(f"{proved} symbolic equivalences, {len(results)-proved} counterexamples to incorrect rules")


if __name__ == "__main__":
    run()

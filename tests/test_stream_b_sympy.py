"""Differential verification of Stream B1 + B2 against SymPy via one batched Node/WASM call."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import sympy as sp

ROOT = Path(__file__).resolve().parent.parent


def batch_eval(cases: list[tuple[str, str]]) -> list[dict]:
    script = r"""
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const cases = JSON.parse(process.argv[1]);
const kit = await loadMathEngineWasm();
const out = cases.map(([mode, expr]) => mode === "dsl" ? kit.evalDsl(expr) : kit.tryMath(expr));
console.log(JSON.stringify(out));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script, json.dumps(cases)],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def test_stream_b_matches_sympy():
    cases = [
        # B1: equation & inequality solution sets
        ("dsl", 'solve(Equation(P("x^2"), 4))'),
        ("dsl", 'solve(Equation(P("x^4"), 16))'),
        ("dsl", 'solve(Equation(P("x^2"), 0))'),
        ("dsl", 'solve(Equation(P("x^2"), -4))'),
        ("dsl", 'solve(Inequality(abs(P("x")), "<", 3))'),
        ("dsl", 'solve(Inequality(1 / P("x"), ">", 0))'),
        # B1: singular systems (2x2 and 3x3 dependent + inconsistent)
        ("dsl", "solve([[1,1,2],[2,2,4]])"),
        ("dsl", "solve([[1,1,2],[2,2,5]])"),
        ("dsl", "solve([[1,1,1,3],[2,2,2,6],[3,3,3,9]])"),
        ("dsl", "solve([[1,1,1,3],[2,2,2,6],[3,3,3,10]])"),
        # B2: smooth zeros and corners
        ("dsl", 'derivative(sqrt(P("x")^4), 0)'),
        ("dsl", 'sqrt(P("x")^4).derivative().at(-3)'),
        ("dsl", 'derivative(abs(P("x")^3), 0)'),
        ("dsl", 'abs(P("x")^3).derivative().at(-2)'),
        ("dsl", 'derivative(sqrt(P("x")^4 + P("x")^6), 0)'),
        ("dsl", 'derivative(sqrt(sin(P("x"))^4), 0)'),
        ("dsl", 'derivative(abs((-3) * P("x")^2), 0)'),
        ("dsl", 'derivative(abs(P("x")), 0)'),
        ("dsl", 'derivative(sqrt(P("x")^2), 0)'),
        ("dsl", 'derivative(sqrt(P("x")^2 + P("x")^4), 0)'),
        # B2: angle conventions
        ("dsl", "round(sin(1), 4)"),
        ("dsl", 'round(sin(P("x")).at(1), 4)'),
    ]
    res = batch_eval(cases)
    x, y, z, t, s = sp.symbols("x y z t s", real=True)

    # Equations
    assert sp.solveset(sp.Eq(x**2, 4), x, sp.S.Reals) == sp.FiniteSet(-2, 2)
    assert res[0]["formatted"] == "-2, 2"
    assert sp.solveset(sp.Eq(x**4, 16), x, sp.S.Reals) == sp.FiniteSet(-2, 2)
    assert res[1]["formatted"] == "-2, 2"
    assert sp.solveset(sp.Eq(x**2, 0), x, sp.S.Reals) == sp.FiniteSet(0)
    assert res[2]["formatted"] == "0"
    assert sp.solveset(sp.Eq(x**2, -4), x, sp.S.Reals) is sp.S.EmptySet
    assert res[3]["formatted"] == "∅"

    # Inequalities
    assert sp.solveset(sp.Abs(x) < 3, x, sp.S.Reals) == sp.Interval.open(-3, 3)
    assert res[4]["formatted"] == "(-3, 3)"
    assert sp.solveset(1 / x > 0, x, sp.S.Reals) == sp.Interval.open(0, sp.oo)
    assert res[5]["formatted"] == "(0, ∞)"

    # Singular systems: affine subspace & nullspace dimension match SymPy linsolve
    dep2 = sp.linsolve((sp.Matrix([[1, 1], [2, 2]]), sp.Matrix([2, 4])), x, y)
    assert len(dep2) == 1
    pt2 = next(iter(dep2))
    assert sp.simplify(pt2[0] + pt2[1] - 2) == 0
    assert res[6]["ok"] is True and res[6]["formatted"] == "(t, -t + 2)"
    assert len(sp.Matrix([[1, 1], [2, 2]]).nullspace()) == 1

    assert sp.linsolve((sp.Matrix([[1, 1], [2, 2]]), sp.Matrix([2, 5])), x, y) is sp.S.EmptySet
    assert res[7]["ok"] is True and res[7]["formatted"] == "∅"

    a3 = sp.Matrix([[1, 1, 1], [2, 2, 2], [3, 3, 3]])
    assert len(a3.nullspace()) == 2
    assert res[8]["ok"] is True and res[8]["formatted"] == "(-s - t + 3, t, s)"
    assert sp.linsolve((a3, sp.Matrix([3, 6, 10])), x, y, z) is sp.S.EmptySet
    assert res[9]["ok"] is True and res[9]["formatted"] == "∅"

    # Derivatives: compare against SymPy two-sided difference-quotient limits
    h = sp.Symbol("h", positive=True)
    for idx, f_expr, x0, expected_slope in [
        (10, sp.sqrt(x**4), 0, 0),
        (11, sp.sqrt(x**4), -3, -6),
        (12, sp.Abs(x**3), 0, 0),
        (13, sp.Abs(x**3), -2, -12),
        (14, sp.sqrt(x**4 + x**6), 0, 0),
        (15, sp.sqrt(sp.sin(x) ** 4), 0, 0),
        (16, sp.Abs(-3 * x**2), 0, 0),
    ]:
        left = sp.limit((f_expr.subs(x, x0 - h) - f_expr.subs(x, x0)) / (-h), h, 0)
        right = sp.limit((f_expr.subs(x, x0 + h) - f_expr.subs(x, x0)) / h, h, 0)
        assert left == right == expected_slope
        assert res[idx]["ok"] is True and res[idx]["formatted"] == str(expected_slope)

    for idx, f_expr, x0 in [
        (17, sp.Abs(x), 0),
        (18, sp.sqrt(x**2), 0),
        (19, sp.sqrt(x**2 + x**4), 0),
    ]:
        left = sp.limit((f_expr.subs(x, x0 - h) - f_expr.subs(x, x0)) / (-h), h, 0)
        right = sp.limit((f_expr.subs(x, x0 + h) - f_expr.subs(x, x0)) / h, h, 0)
        assert left != right
        assert res[idx]["ok"] is False

    # Trig angle conventions
    assert sp.Rational(str(sp.N(sp.sin(sp.pi / 180), 8).round(4))) == sp.Rational(175, 10000)
    assert sp.Rational(res[20]["formatted"]) == sp.Rational(175, 10000)
    assert "degrees" in res[20]["angles"]
    assert sp.Rational(str(sp.N(sp.sin(1), 8).round(4))) == sp.Rational(8415, 10000)
    assert sp.Rational(res[21]["formatted"]) == sp.Rational(8415, 10000)
    assert "radians" in res[21]["angles"]

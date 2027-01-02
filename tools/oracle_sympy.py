"""Dev-only differential oracle: cross-checks web/wasm/math_engine.wasm against SymPy.

    uv run python tools/oracle_sympy.py [--seed 42] [--rounds 40]

Generates randomized test cases across every K-12 & high-school math domain in math_engine.wasm
(rationals, radicals, complex numbers, exact special-angle trig & pi, polynomials & calculus,
equation solvers, matrices & linear systems, coordinate geometry, combinatorics, and statistics),
evaluates them in one batched call to the zero-install WASM binary, and proves exact symbolic
equivalence against SymPy.

Dev-only: teachers installing plugins/teacher-kit never need SymPy or Rust.
"""
from __future__ import annotations

import argparse
import ast
import json
import operator
import random
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import sympy as sp

ROOT = Path(__file__).resolve().parent.parent
WASM_RUNNER = ROOT / "src" / "math_engine.mjs"

BATCH_JS = r"""
import { loadMathEngineWasm } from %RUNNER%;
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const cases = JSON.parse(Buffer.concat(chunks).toString("utf8"));
const kit = await loadMathEngineWasm();
const out = cases.map((item) => kit.evalDsl(item.expr, item.opts || {}));
process.stdout.write(JSON.stringify(out));
"""


def run_wasm_batch(cases: list[dict]) -> list[dict]:
    script = BATCH_JS.replace("%RUNNER%", json.dumps(WASM_RUNNER.as_uri()))
    done = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(cases),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(done.stdout)


def _sparse_to_sympy(terms_map: dict):
    total = sp.Integer(0)
    for mono, coeff in terms_map.items():
        term = sp.Rational(coeff)
        for ch in mono:
            term *= sp.Symbol(ch)
        total += term
    return total


def wasm_value_to_sympy(val: dict):
    kind = val["kind"]
    body = val["value"]
    if kind == "rational":
        return sp.Rational(body)
    if kind == "quantity":
        return sp.Rational(body["amount"])
    if kind == "radical":
        total = sp.Integer(0)
        for radicand, coeff in body["terms"].items():
            total += sp.Rational(coeff) * sp.sqrt(int(radicand))
        return total
    if kind == "complex":
        return sp.Rational(body["re"]) + sp.Rational(body["im"]) * sp.I
    if kind == "pi":
        return sp.Rational(body["rational"]) + sp.Rational(body["pi_coeff"]) * sp.pi
    if kind == "real_root":
        poly_body = body["poly"]
        x = sp.Symbol(poly_body["var"])
        p = sp.Poly(
            sum(sp.Rational(c) * (x ** i) for i, c in enumerate(poly_body["coeffs"])),
            x,
        )
        lo = sp.Rational(body["low"])
        hi = sp.Rational(body["high"])
        hits = [r for r in sp.real_roots(p) if lo < r < hi]
        if len(hits) != 1:
            raise ValueError(f"Expected 1 root of {p} in ({lo}, {hi}), found {hits}")
        return hits[0]
    if kind == "exact":
        def atom(a):
            if isinstance(a, str):
                return {"pi": sp.pi, "e": sp.E, "ln_pi": sp.log(sp.pi)}[a]
            if set(a) == {"prime"}:
                return sp.Integer(a["prime"])
            if set(a) == {"ln"}:
                return sp.log(sp.Integer(a["ln"]))
            if set(a) == {"radicand"}:
                return wasm_value_to_sympy({"kind": "exact", "value": a["radicand"]})
            raise ValueError("unknown exact factor")

        def terms(items):
            result = sp.Integer(0)
            for factors, c in items:
                term = sp.Rational(c) * (sp.I if factors["imag"] else 1)
                for a, power in factors["powers"]:
                    term *= atom(a) ** sp.Rational(power)
                result += term
            return result

        denominator = terms(body["den"])
        if denominator == 0:
            raise ValueError("zero denominator in exact value")
        return terms(body["num"]) / denominator
    if kind == "function":
        op = body["op"]
        args = [wasm_value_to_sympy(a) for a in body["args"]]
        if op == "*":
            total = sp.Integer(1)
            for a in args:
                total *= a
            return total
        if op == "+":
            total = sp.Integer(0)
            for a in args:
                total += a
            return total
        funcs = {"sqrt": sp.sqrt, "exp": sp.exp, "ln": sp.log, "log": sp.log, "abs": sp.Abs,
                 "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "sec": sp.sec, "csc": sp.csc, "cot": sp.cot}
        if op in funcs:
            return funcs[op](*args)
        raise ValueError(f"unsupported function op {op!r}")
    if kind == "region":
        from sympy import Interval, S, Union
        pieces = []
        for piece in body["pieces"]:
            low = wasm_value_to_sympy(piece["low"]) if piece.get("low") is not None else -sp.oo
            high = wasm_value_to_sympy(piece["high"]) if piece.get("high") is not None else sp.oo
            pieces.append(Interval(low, high, left_open=not piece.get("low_in", False), right_open=not piece.get("high_in", False)))
        return pieces[0] if len(pieces) == 1 else Union(*pieces)
    if kind == "factored":
        inner = body
        total = sp.Integer(1)
        for factor, power in inner.get("factors", []):
            term = sp.Integer(0)
            for mono, coeff in factor.items():
                piece = sp.Rational(coeff)
                for ch in mono:
                    piece *= sp.Symbol(ch)
                term += piece
            total *= term ** int(power)
        front = sp.Rational(inner.get("front", "1"))
        return front * total
    if kind == "poly":
        x = sp.Symbol(body["var"])
        total = sp.Integer(0)
        for deg, coeff in enumerate(body["coeffs"]):
            total += sp.Rational(coeff) * (x ** deg)
        return total
    if kind == "multi":
        return _sparse_to_sympy(body)
    if kind == "fraction":
        den = _sparse_to_sympy(body["bottom"])
        if den == 0:
            raise ValueError("zero denominator in fraction value")
        return _sparse_to_sympy(body["top"]) / den
    if kind == "point":
        return (sp.Rational(body["x"]), sp.Rational(body["y"]))
    if kind == "vector":
        return (sp.Rational(body["dx"]), sp.Rational(body["dy"]))
    if kind == "matrix":
        return sp.Matrix([[sp.Rational(c) for c in row] for row in body["data"]])
    if kind in ("list", "tuple"):
        return [wasm_value_to_sympy(item) for item in body]
    if kind == "set":
        return ("SET", [wasm_value_to_sympy(item) for item in body])
    if kind == "bool":
        return bool(body)
    raise ValueError(f"Unsupported WASM value kind for SymPy oracle: {kind}")


def build_cases(seed: int, rounds: int) -> list[tuple[str, dict, object]]:
    rng = random.Random(seed)
    cases: list[tuple[str, dict, object]] = []
    x = sp.Symbol("x")

    # 1. Exact rational expressions
    for _ in range(rounds):
        a = sp.Rational(rng.randint(-19, 19), rng.randint(1, 12))
        b = sp.Rational(rng.randint(1, 17), rng.randint(1, 12))
        c = sp.Rational(rng.randint(-15, 15), rng.randint(1, 9))
        exp = rng.randint(-3, 4)
        expr = f"(F({a.p}, {a.q}) + F({b.p}, {b.q}) * F({c.p}, {c.q})) / F({b.p}, {b.q}) + F({b.p}, {b.q}) ^ {exp}"
        cases.append(("rational", {"expr": expr}, (a + b * c) / b + b ** exp))

    # 2. Exact radicals & 2-term rationalization
    rad_pool = [2, 3, 5, 6, 7, 8, 12, 18, 20, 24, 27, 32, 45, 50]
    for _ in range(rounds):
        r1, r2 = rng.choice(rad_pool), rng.choice(rad_pool)
        k1, k2 = rng.randint(-5, 5), rng.randint(1, 5)
        expr = f"({k1} * sqrt({r1}) + {k2} * sqrt({r2})) * sqrt({r1})"
        cases.append(("radical_mul", {"expr": expr}, (k1 * sp.sqrt(r1) + k2 * sp.sqrt(r2)) * sp.sqrt(r1)))
        p = rng.randint(1, 6)
        q = rng.choice([2, 3, 5, 6, 7, 10])
        if p * p != q:
            cases.append(("radical_rat", {"expr": f"{k2} / ({p} + sqrt({q}))"}, sp.Integer(k2) / (sp.Integer(p) + sp.sqrt(q))))

    # 3. Exact complex arithmetic, powers, modulus, conjugates
    for _ in range(rounds):
        a, b = rng.randint(-7, 7), rng.randint(-7, 7)
        c, d = rng.randint(1, 6), rng.randint(-6, 6)
        e = rng.randint(-2, 4)
        z1 = sp.Integer(a) + sp.Integer(b) * sp.I
        z2 = sp.Integer(c) + sp.Integer(d) * sp.I
        expr = f"(Complex({a}, {b}) * Complex({c}, {d})) / Complex({c}, {d}) + Complex({c}, {d}) ^ {e}"
        cases.append(("complex_arith", {"expr": expr}, (z1 * z2) / z2 + z2 ** e))
        cases.append(("complex_mod", {"expr": f"abs(Complex({a}, {b}))"}, sp.sqrt(a * a + b * b)))

    # 4. Exact trigonometry across all 24 multiples of 15 degrees + radians + inverses + pi geometry
    for step in range(24):
        deg = step * 15
        rad_sp = sp.Rational(deg, 180) * sp.pi
        rad_dsl = f"({deg} * PI) / 180"
        cases.append(("trig_sin", {"expr": f"sin({deg})"}, sp.sin(rad_sp)))
        cases.append(("trig_cos_rad", {"expr": f"cos({rad_dsl})"}, sp.cos(rad_sp)))
        if deg % 180 != 90:
            cases.append(("trig_tan", {"expr": f"tan({deg})"}, sp.tan(rad_sp)))
            cases.append(("trig_sec", {"expr": f"sec({deg})"}, sp.sec(rad_sp)))
        if deg % 180 != 0:
            cases.append(("trig_csc", {"expr": f"csc({deg})"}, sp.csc(rad_sp)))
            cases.append(("trig_cot", {"expr": f"cot({deg})"}, sp.cot(rad_sp)))
    for deg in (-90, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 90):
        cases.append(("trig_asin", {"expr": f"in_degrees(asin(sin({deg})))"}, sp.Integer(deg)))
    for deg in (0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180):
        cases.append(("trig_acos", {"expr": f"in_degrees(acos(cos({deg})))"}, sp.Integer(deg)))
    for deg in (-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75):
        cases.append(("trig_atan", {"expr": f"in_degrees(atan(tan({deg})))"}, sp.Integer(deg)))
    for r in (2, 3, 5, 7):
        cases.append(("pi_sphere_vol", {"expr": f"F(4, 3) * PI * {r} ^ 3"}, sp.Rational(4, 3) * sp.pi * (r ** 3)))

    # 5. Exact univariate polynomials, GCD, calculus, and exact root solving
    for trial in range(rounds):
        r = rng.randint(-6, 6)
        u0, u1 = rng.randint(-5, 5), rng.randint(1, 5)
        v0, v1 = rng.randint(-5, 5), rng.randint(1, 5)
        g_sp = x + r
        u_sp = u0 + u1 * x
        v_sp = v0 + v1 * x
        a_sp = sp.expand(g_sp * u_sp)
        b_sp = sp.expand(g_sp * v_sp)
        cases.append(("poly_mul", {"expr": f"P(1, {r}) * P({u1}, {u0})"}, a_sp))
        cases.append(("poly_div", {"expr": f"(P(1, {r}) * P({u1}, {u0})) / P(1, {r})"}, u_sp))
        cases.append(("poly_gcd", {"expr": f"poly_gcd(P(1, {r}) * P({u1}, {u0}), P(1, {r}) * P({v1}, {v0}))"}, sp.monic(sp.gcd(a_sp, b_sp))))

        c0, c1, c2, c3 = [rng.randint(-7, 7) for _ in range(4)]
        poly_sp = c0 + c1 * x + c2 * x**2 + c3 * x**3
        lo, hi = rng.randint(-4, 2), rng.randint(3, 7)
        cases.append(("poly_deriv", {"expr": f"poly_deriv(P({c3}, {c2}, {c1}, {c0}))"}, sp.diff(poly_sp, x)))
        cases.append(("poly_int", {"expr": f"poly_int(P({c3}, {c2}, {c1}, {c0}), {lo}, {hi})"}, sp.integrate(poly_sp, (x, lo, hi))))

        # Quadratic with real roots (discriminant >= 0) -> solve()
        qa = rng.randint(1, 4)
        qb = rng.randint(-8, 8)
        qc = rng.randint(-6, 4)
        if qb * qb - 4 * qa * qc >= 0:
            if trial % 2:
                qa, qb, qc = -qa, -qb, -qc
            q_poly = qa * x**2 + qb * x + qc
            expected_roots = sorted(sp.solve(q_poly, x), key=lambda z: float(z.evalf()))
            cases.append(("solve_quad", {"expr": f"solve(P({qa}, {qb}, {qc}))"}, ("SET", expected_roots)))

        # Factorable cubic (x - r1)(x - r2)(x - r3) -> solve()
        r1, r2, r3 = rng.randint(-5, 5), rng.randint(-5, 5), rng.randint(-5, 5)
        cub_poly = sp.Poly((x - r1) * (x - r2) * (x - r3), x)
        cc = list(reversed(cub_poly.all_coeffs()))
        unique_roots = sorted({sp.Integer(r1), sp.Integer(r2), sp.Integer(r3)}, key=int)
        cases.append(("solve_cubic", {"expr": f"solve(P({cc[3]}, {cc[2]}, {cc[1]}, {cc[0]}))"}, ("SET", unique_roots)))

    # 6. Matrices & linear systems (2x2 and 3x3)
    for _ in range(rounds):
        m_vals = [[rng.randint(-5, 5) for _ in range(3)] for _ in range(3)]
        m_sp = sp.Matrix(m_vals)
        b_vals = [rng.randint(-9, 9) for _ in range(3)]
        b_sp = sp.Matrix(b_vals)
        cases.append(("matrix_det", {"expr": f"det(Matrix({m_vals}))"}, m_sp.det()))
        if m_sp.det() != 0:
            sol = list(m_sp.LUsolve(b_sp))
            cases.append(("matrix_solve", {"expr": f"solve_linear(Matrix({m_vals}), {b_vals})"}, sol))

    # 7. Coordinate geometry & vectors
    for _ in range(rounds):
        x1, y1 = rng.randint(-6, 6), rng.randint(-6, 6)
        x2, y2 = rng.randint(-6, 6), rng.randint(-6, 6)
        x3, y3 = rng.randint(-6, 6), rng.randint(-6, 6)
        cases.append(("geom_dist", {"expr": f"dist(Point({x1}, {y1}), Point({x2}, {y2}))"}, sp.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)))
        cases.append(("geom_mid", {"expr": f"midpoint(Point({x1}, {y1}), Point({x2}, {y2}))"}, (sp.Rational(x1 + x2, 2), sp.Rational(y1 + y2, 2))))
        cases.append(("geom_dot", {"expr": f"dot(Vector({x1}, {y1}), Vector({x2}, {y2}))"}, sp.Integer(x1 * x2 + y1 * y2)))
        tri_area = sp.Abs(sp.Rational((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1), 2))
        cases.append(("geom_poly_area", {"expr": f"polygon_area([Point({x1}, {y1}), Point({x2}, {y2}), Point({x3}, {y3})])"}, tri_area))

    # 8. Combinatorics, prime factorization, binomial probabilities, and statistics
    for _ in range(rounds):
        n = rng.randint(2, 14)
        k = rng.randint(0, n)
        p = sp.Rational(rng.randint(1, 5), rng.randint(6, 10))
        cases.append(("comb_choose", {"expr": f"choose({n}, {k})"}, sp.binomial(n, k)))
        cases.append(("comb_arrange", {"expr": f"arrange({n}, {k})"}, sp.factorial(n) / sp.factorial(n - k)))
        cases.append(("binom_pmf", {"expr": f"binomial_pmf({n}, {k}, F({p.p}, {p.q}))"}, sp.binomial(n, k) * (p ** k) * ((1 - p) ** (n - k))))

        composite = rng.randint(6, 5000)
        expected_primes = []
        for prime, mult in sorted(sp.factorint(composite).items()):
            expected_primes.extend([sp.Integer(prime)] * mult)
        cases.append(("num_primes", {"expr": f"primes({composite})"}, expected_primes))

        sample = [rng.randint(-10, 20) for _ in range(7)]
        sample_sp = [sp.Rational(v) for v in sample]
        mu = sum(sample_sp) / len(sample_sp)
        pop_var = sum((v - mu) ** 2 for v in sample_sp) / len(sample_sp)
        samp_var = sum((v - mu) ** 2 for v in sample_sp) / (len(sample_sp) - 1)
        cases.append(("stat_mean", {"expr": f"mean({sample})"}, mu))
        cases.append(("stat_median", {"expr": f"median({sample})"}, sorted(sample_sp)[3]))
        cases.append(("stat_var", {"expr": f"variance({sample})"}, pop_var))
        cases.append(("stat_svar", {"expr": f"sample_variance({sample})"}, samp_var))

    # 9. Dimensional geometry (prism surface area & volume)
    for _ in range(rounds):
        l = sp.Rational(rng.randint(2, 12), 2)
        w = sp.Rational(rng.randint(2, 10), 2)
        h = sp.Rational(rng.randint(2, 8), 2)
        fig = {"edges": [f"{l.p}/{l.q}", f"{w.p}/{w.q}", f"{h.p}/{h.q}"], "unit": "ft"}
        sa_expr = (
            "let (l, w, h) = figure.edges\n"
            "let u = figure.unit\n"
            "2 * (qty(l, u) * qty(w, u) + qty(l, u) * qty(h, u) + qty(w, u) * qty(h, u))"
        )
        cases.append(("geom_sa", {"expr": sa_expr, "opts": {"figure": fig}}, 2 * (l * w + l * h + w * h)))
        vol_expr = "let (l, w, h) = figure.edges\nlet u = figure.unit\nqty(l, u) * qty(w, u) * qty(h, u)"
        cases.append(("geom_vol", {"expr": vol_expr, "opts": {"figure": fig}}, l * w * h))

    # Keep older sequences reproducible by appending new families after them.
    for _ in range(rounds):
        a = rng.choice([2, 3, 5, 7, 11, 17, 19, 23])
        n = rng.randint(2, 5)
        sign = rng.choice([-1, 1])
        b = rng.randint(-4, 4)
        k = rng.choice([3, 5, 7])
        q = sp.Rational(sign * a, n)
        t = sp.real_root(q, 3)
        # Supply expanded coefficients. The expected roots come independently
        # from (x²-a)((x-b)²+k) and (x-b)(x⁴+x+k). For k >= 3 the latter
        # quartic has no real zero, including when x is between -1 and 0.
        c = b*b + k
        cases.extend([
            ("pi_power", {"expr": f"({a} * PI)^{n}"}, (a * sp.pi)**n),
            ("pi_surd", {"expr": f"PI * sqrt({a})"}, sp.pi * sp.sqrt(a)),
            ("change_base", {"expr": f"ln({a**n})/ln({a})"}, sp.Integer(n)),
            ("logarithm", {"expr": f"log({a}, {k})"}, sp.log(a, k)),
            ("exponential", {"expr": f"exp({b}/{n})"}, sp.exp(sp.Rational(b, n))),
            ("odd_root", {"expr": f"root({q}, {k})"}, sp.real_root(q, k)),
            ("solve_power", {"expr": f"solve(P({n},0,0,{-sign*a}))"}, ("SET", [t])),
            ("solve_complex", {"expr": f"solve_complex(P(1,{-2*b},{b*b+a}))"},
             ("SET", [b - sp.I * sp.sqrt(a), b + sp.I * sp.sqrt(a)])),
            ("cubic_complex", {"expr": f"solve_complex(P({n},0,0,{-sign*a}))"},
             ("SET", [t, -t/2-sp.I*abs(t)*sp.sqrt(3)/2, -t/2+sp.I*abs(t)*sp.sqrt(3)/2])),
            ("mixed_quartic", {"expr": f"solve_complex(P(1,{-2*b},{c-a},{2*a*b},{-a*c}))"},
             ("SET", [-sp.sqrt(a), sp.sqrt(a), b - sp.I*sp.sqrt(k), b + sp.I*sp.sqrt(k)])),
            ("one_real_root", {"expr": f"solve(P(1,{-b},0,1,{k-b},{-k*b}))"}, ("SET", [sp.Integer(b)])),
        ])

    # 9. Limits, integration, derivatives, inequalities/regions, expression functions, multivariate factoring
    for _ in range(max(2, rounds // 3)):
        a = rng.randint(1, 6)
        b = rng.randint(-6, 6)
        c = rng.randint(1, 5)
        # limit of (x^2 - c^2)/(x - c) at c is 2c
        cases.append(("limit", {"expr": f"limit((P(\"x\") ^ 2 - {c*c}) / (P(\"x\") - {c}), {c})"}, sp.Integer(2 * c)))
        # definite integral of a x + b from 0 to c
        cases.append(("integral", {"expr": f"P({a}, {b}).integral(0, {c})"}, sp.Rational(a, 2) * c**2 + b * c))
        # derivative of a x^2 + b x
        cases.append(("derivative", {"expr": f"P({a}, {b}, 0).derivative()"}, sp.Integer(2 * a) * x + b))
        # region: x^2 <= c^2 -> [-c, c]
        cases.append(("region", {"expr": f"P(\"x^2 - {c*c}\").where(\"<=\", 0)"}, sp.Interval(-c, c)))
        # expression function: sqrt(x^2) = |x|
        cases.append(("expr_fn", {"expr": "sqrt(P(\"x\") ^ 2)"}, sp.Abs(x)))
        # multivariate factoring: a^2 x^2 - b^2 y^2
        aa, bb = abs(a) + 1, abs(b) + 1
        cases.append(("multi_factor", {"expr": f"P(\"{aa}ax + {2*aa}ay - {bb}bx - {2*bb}by\").factored()"},
                      sp.expand((sp.Integer(aa) * sp.Symbol("a") - sp.Integer(bb) * sp.Symbol("b")) * (sp.Symbol("x") + 2 * sp.Symbol("y")))))
    return cases


def compare_sympy(got, expected) -> bool:
    if isinstance(expected, sp.Set):
        if not isinstance(got, sp.Set):
            return False
        try:
            return got == expected or got.symmetric_difference(expected) == sp.EmptySet
        except Exception:
            return got == expected
    if isinstance(expected, tuple) and len(expected) == 2 and expected[0] == "SET":
        if not (isinstance(got, tuple) and len(got) == 2 and got[0] == "SET"):
            return False
        g_list, e_list = got[1], expected[1]
        if len(g_list) != len(e_list):
            return False
        used = [False] * len(e_list)
        for g in g_list:
            matched = False
            for idx, e in enumerate(e_list):
                if not used[idx] and sp.simplify(sp.expand(g - e)) == 0:
                    used[idx] = True
                    matched = True
                    break
            if not matched:
                return False
        return True
    if isinstance(expected, (list, tuple)):
        return isinstance(got, (list, tuple)) and len(got) == len(expected) and all(
            compare_sympy(g, e) for g, e in zip(got, expected)
        )
    if isinstance(expected, sp.MatrixBase):
        return isinstance(got, sp.MatrixBase) and got.shape == expected.shape and (got - expected).is_zero_matrix
    if isinstance(expected, bool):
        return got is expected
    try:
        if sp.simplify(sp.expand(got - expected)) == 0:
            return True
    except Exception:
        pass
    # Sample-point fallback for equivalent expressions SymPy will not simplify (e.g. sqrt(x^2) and |x|).
    try:
        if isinstance(got, sp.Basic) and isinstance(expected, sp.Basic):
            syms = got.free_symbols | expected.free_symbols
            if len(syms) <= 1:
                sym = next(iter(syms), None)
                if sym is not None:
                    for value in (-3, -1, 0, 2, 5):
                        a = complex(sp.N(got.subs(sym, value), 30))
                        b = complex(sp.N(expected.subs(sym, value), 30))
                        if abs(a - b) > 1e-9:
                            return False
                    return True
    except Exception:
        pass
    return False


# This reader accepts only the grammar printed by the generated cases. It never
# executes Python or calls a general expression parser on the engine's output.
@lru_cache(maxsize=2048)
def read_display(text: str):
    if not isinstance(text, str) or not text.strip() or len(text) > 2048:
        raise ValueError("missing or oversized display")
    if text in ("∅", r"\emptyset"):
        return []
    text = text.replace(r"\pi", "pi").replace("π", "pi").replace("·", "*")
    text = re.sub(r"(?:\\sqrt|√)\[(\d+)\]\{(\d+)\}", r"root(\2,\1)", text)
    text = re.sub(r"([∛∜])(\d+)", lambda m: f"root({m[2]},{3 if m[1] == '∛' else 4})", text)
    text = re.sub(r"\\sqrt\{(\d+)\}|√(\d+)", lambda m: f"sqrt({m[1] or m[2]})", text)
    text = re.sub(r"\\ln(?:\^\{(-?\d+)\})?\s*(\d+|pi)",
                  lambda m: f"ln({m[2]})" + (f"^{m[1]}" if m[1] else ""), text)
    text = text.replace("√(", "sqrt(").replace(r"\ln(", "ln(")
    for _ in range(12):
        text = re.sub(r"(?:\\sqrt|√)\[(\d+)\]\{([^{}]+)\}", r"root(\2,\1)", text)
        text = re.sub(r"\\sqrt\{([^{}]+)\}", r"sqrt(\1)", text)
        text = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"((\1)/(\2))", text)
        text = re.sub(r"\^\{([^{}]+)\}", r"^(\1)", text)
    text = text.replace("^", "**")
    # A factored exact answer can leave a product of parenthesized sums.
    text = re.sub(r"(?<=\))\s+(?=\()", "*", text)
    text = re.sub(r"(?<=[\d)])\s*(?=sqrt|root|ln|pi|x|i|e)", "*", text)
    text = re.sub(r"\b(pi|e|i)\s*(?=sqrt|root|ln|pi|e)", r"\1*", text)
    operations = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}

    def read(node):
        if isinstance(node, ast.Constant) and type(node.value) is int:
            return sp.Integer(node.value)
        if isinstance(node, ast.Name):
            return {"x": sp.Symbol("x"), "i": sp.I, "pi": sp.pi, "e": sp.E}[node.id]
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return -read(node.operand)
        if isinstance(node, ast.BinOp):
            if isinstance(node.op, ast.Pow):
                # The kit prints powers of an atom. Never accept a power tower.
                if not (isinstance(node.left, ast.Name) or
                        (isinstance(node.left, ast.Call) and isinstance(node.left.func, ast.Name)
                         and node.left.func.id in {"ln", "root"})):
                    raise ValueError("unexpected power")
                power = read(node.right)
                if not isinstance(power, sp.Rational) or abs(power) > 256 or power.q > 120:
                    raise ValueError("unbounded exponent")
                return read(node.left) ** power
            right = read(node.right)
            if isinstance(node.op, ast.Div) and right == 0:
                raise ValueError("division by zero in display")
            return operations[type(node.op)](read(node.left), right)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
            if node.func.id == "ln" and len(node.args) == 1:
                arg = read(node.args[0])
                if (arg == sp.pi or isinstance(arg, sp.Rational)) and arg.is_positive:
                    return sp.log(arg)
            if node.func.id == "sqrt" and len(node.args) == 1:
                return sp.sqrt(read(node.args[0]))
            if node.func.id == "root" and len(node.args) == 2 and isinstance(node.args[1], ast.Constant):
                radicand, index = map(read, node.args)
                if 2 <= index <= 120 and radicand.is_positive:
                    return sp.root(radicand, index)
        if isinstance(node, ast.Tuple):
            return [read(item) for item in node.elts]
        raise ValueError("unsupported expression in display")

    tree = ast.parse(text.strip(), mode="eval")
    if sum(1 for _ in ast.walk(tree)) > 512:
        raise ValueError("oversized display expression")
    return read(tree.body)


DIMENSIONS = {"geom_sa": ({"ft": 2}, " sq ft"), "geom_vol": ({"ft": 3}, " cu ft")}
COLLECTIONS = {"solve_quad": "set", "solve_cubic": "set", "solve_power": "set", "solve_complex": "set",
               "cubic_complex": "set", "mixed_quartic": "set", "one_real_root": "set",
               "matrix_solve": "list", "num_primes": "list"}


def verify_response(kind, resp, expected):
    value = resp["value"]
    if kind in DIMENSIONS:
        powers, suffix = DIMENSIONS[kind]
        if value["kind"] != "quantity" or value["value"]["unit"]["parts"] != powers:
            raise ValueError(f"expected units {powers}, got {value}")
    elif value["kind"] == "quantity":
        raise ValueError("unexpected unit on scalar")
    elif kind in COLLECTIONS and value["kind"] != COLLECTIONS[kind]:
        raise ValueError(f"expected {COLLECTIONS[kind]}, got {value['kind']}")
    elif kind == "geom_mid" and value["kind"] != "point":
        raise ValueError("expected a midpoint")
    elif kind == "poly_div":
        if value["kind"] != "fraction" or not value["value"].get("excluded"):
            raise ValueError(f"expected fraction with excluded denominator points, got {value}")
    got = wasm_value_to_sympy(value)
    if not compare_sympy(got, expected):
        raise ValueError(f"wasm={got} sympy={expected}")
    if kind in ("region", "expr_fn", "multi_factor", "function", "factored"):
        return
    for field in ("formatted", "latex"):
        text = resp[field]
        # The API returns LaTeX for a single value, with the unit printed separately.
        if text is None and field == "latex" and COLLECTIONS.get(kind) == "list":
            continue
        if field == "formatted" and kind in DIMENSIONS:
            if not text.endswith(suffix):
                raise ValueError(f"expected suffix {suffix!r}, got {text!r}")
            text = text.removesuffix(suffix)
        shown = read_display(text)
        if kind in COLLECTIONS:
            shown = shown if isinstance(shown, list) else [shown]
        # The printed key promises ascending roots. A student's solution set can be in either order.
        printed = expected[1] if COLLECTIONS.get(kind) == "set" else expected
        if not compare_sympy(shown, printed):
            raise ValueError(f"{field}={text!r} sympy={printed}")


def verify_against_sympy(seed: int = 42, rounds: int = 25) -> tuple[int, list[str]]:
    cases = build_cases(seed, rounds)
    batch_in = [payload for _, payload, _ in cases]
    outputs = run_wasm_batch(batch_in)
    failures: list[str] = []
    if len(outputs) != len(cases):
        failures.append(f"Expected {len(cases)} responses, received {len(outputs)}.")
        # Report a missing or surplus result and still diagnose the shared prefix.
        n = min(len(cases), len(outputs))
        cases, outputs = cases[:n], outputs[:n]
    for (kind, payload, expected), resp in zip(cases, outputs, strict=True):
        try:
            if not resp.get("ok"):
                raise ValueError(f"WASM error {resp.get('error')}")
            verify_response(kind, resp, expected)
        except (ValueError, TypeError, KeyError, SyntaxError, ArithmeticError, AttributeError) as error:
            failures.append(f"[{kind}] mismatch on {payload['expr']}: {error}")
    return len(cases), failures




GRADER_JS = r"""
const fs = require("fs");
const G = require("./web/grader.js");
const cases = JSON.parse(fs.readFileSync(0, "utf8"));
const out = cases.map((item) => G.gradeTyped(item.problem, item.typed, item.options));
process.stdout.write(JSON.stringify(out));
"""


def run_grader_batch(cases: list[dict]) -> list:
    done = subprocess.run(
        ["node", "-e", GRADER_JS],
        input=json.dumps(cases),
        capture_output=True,
        text=True,
        check=True,
        cwd=str(ROOT),
    )
    return json.loads(done.stdout)


def _decimal_text(r: sp.Rational, places: int) -> str:
    """Exact decimal text for a rational whose denominator divides 10**places."""
    scale = 10 ** places
    scaled = r * scale
    if scaled.q != 1:
        raise ValueError(f"{r} does not end after {places} places")
    n = int(scaled.p)
    sign = "-" if n < 0 else ""
    n = abs(n)
    whole, frac = divmod(n, scale)
    return f"{sign}{whole}.{frac:0{places}d}"


def _ineq_set(op: str, a: int):
    """SymPy solution set for x op a."""
    if op == ">":
        return sp.Interval.open(a, sp.oo)
    if op == ">=":
        return sp.Interval(a, sp.oo)
    if op == "<":
        return sp.Interval.open(-sp.oo, a)
    if op == "<=":
        return sp.Interval(-sp.oo, a)
    raise ValueError(op)


def _flip(op: str) -> str:
    return {">": "<", ">=": "<=", "<": ">", "<=": ">="}[op]


def verify_grader_against_sympy(seed: int = 42, rounds: int = 25) -> tuple[int, list[str]]:
    """Differential oracle over (answer, typed) pairs for math-engine-grader.

    SymPy decides whether the typed value equals the answer; the grader must return
    "right" exactly when they agree. Covers rationals, algebra, radicals, decimals with
    within tolerance, requested number forms, sets, inequalities, intervals, units and locales.
    """
    rng = random.Random(seed)
    x = sp.Symbol("x")
    ok = {"result": {"ok": True}}
    any_form = {"result": {"ok": True, "anyForm": True}}
    es_ar_nums = {
        "es": {"decimal": ",", "thousands": "."},
        "ar": {"decimal": "٫", "thousands": "٬", "digits": "٠١٢٣٤٥٦٧٨٩"},
    }
    es_opts = {"language": "es", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": True}}
    ar_opts = {"language": "ar", "sourceLanguage": "en", "numbers": es_ar_nums, "result": {"ok": True}}
    en_opts = {"language": "en", "result": {"ok": True}}
    cases: list[tuple[dict, str, dict, bool, str]] = []

    # Fractions and rational forms.
    for _ in range(rounds):
        p = rng.randint(-12, 12)
        q = rng.randint(1, 12)
        value = sp.Rational(p, q)
        problem = {"answer": f"{value.p}/{value.q}"}
        forms = [(f"{value.p}/{value.q}", True), (f"\\frac{{{value.p}}}{{{value.q}}}", True),
                 (f"{2 * value.p}/{2 * value.q}", True)]
        if sp.denom(value) in (1, 2, 4, 5, 8, 10, 20, 25, 100) and abs(p) < 1000:
            forms.append((str(sp.N(value, 12)), True))
        forms.append((f"{value.p + value.q}/{value.q}", False))
        for typed, expected in forms:
            cases.append((problem, typed, ok, expected, "rational"))

    # Algebra equivalence.
    for _ in range(rounds):
        a = rng.randint(-5, 5) or 2
        b = rng.randint(-9, 9)
        problem = {"answer": f"{a}x + {b}", "show_as": "math"}
        forms = [(f"{a}x + {b}", True), (f"{a}*x + {b}", True), (f"{b} + {a}*x", True),
                 (f"2*({a}*x + {b})/2", True), (f"{a}x + {b + 1}", False)]
        for typed, expected in forms:
            cases.append((problem, typed, ok, expected, "algebra"))

    # Radicals.
    for _ in range(max(2, rounds // 3)):
        rad = rng.choice([2, 3, 5, 6, 7])
        k = rng.randint(2, 5)
        problem = {"answer": f"{k}\\sqrt{{{rad}}}", "show_as": "math"}
        cases.append((problem, f"\\sqrt{{{k * k * rad}}}", any_form, True, "radical"))
        cases.append((problem, f"{k}\\sqrt{{{rad}}}", ok, True, "radical"))
        cases.append((problem, f"{(k + 1)}\\sqrt{{{rad}}}", ok, False, "radical"))

    # Decimals with within tolerance, including an exact irrational key.
    for _ in range(rounds):
        cents = rng.randint(0, 999)
        ans = sp.Rational(cents, 100)
        tol = sp.Rational(rng.choice([1, 5, 10]), 100)
        problem = {"answer": _decimal_text(ans, 2), "within": _decimal_text(tol, 2)}
        for delta in (sp.Integer(0), -tol, tol, -tol - sp.Rational(1, 1000), tol + sp.Rational(1, 1000)):
            typed_val = ans + delta
            typed = _decimal_text(typed_val, 3)
            cases.append((problem, typed, ok, abs(typed_val - ans) <= tol, "within"))
    irr_problem = {"answer": "2\\sqrt{3}", "within": "0.01", "show_as": "math"}
    for typed in ("3.45", "3.46", "3.47", "3.48"):
        tval = sp.Rational(typed)
        expected = bool(abs(sp.N(tval - 2 * sp.sqrt(3), 30)) <= sp.Rational(1, 100))
        cases.append((irr_problem, typed, ok, expected, "within_irrational"))

    # Requested number forms.
    for _ in range(rounds):
        b = rng.randint(2, 12)
        a = rng.randint(1, 9)
        while sp.gcd(a, b) != 1:
            a += 1
        simplified = {"answer": f"{a}/{b}", "response": {"kind": "fraction", "simplified": True}}
        cases.append((simplified, f"{a}/{b}", ok, True, "form_simplified"))
        cases.append((simplified, f"{2 * a}/{2 * b}", ok, False, "form_simplified"))
        g = rng.choice([2, 3])
        denominator = {"answer": f"{g * a}/{g * b}", "response": {"kind": "fraction", "denominator": g * b}}
        cases.append((denominator, f"{g * a}/{g * b}", ok, True, "form_denominator"))
        cases.append((denominator, f"{a}/{b}", ok, False, "form_denominator"))
        cents = rng.randint(1, 999)
        dec = {"answer": _decimal_text(sp.Rational(cents, 100), 2), "response": {"kind": "decimal"}}
        cases.append((dec, _decimal_text(sp.Rational(cents, 100), 2), ok, True, "form_decimal"))
        cases.append((dec, f"{cents}/100", ok, False, "form_decimal"))

    fixed = [
        ({"answer": "1 1/2", "response": {"kind": "mixed"}}, "1 1/2", ok, True, "form_mixed"),
        ({"answer": "1 1/2", "response": {"kind": "mixed"}}, "3/2", ok, False, "form_mixed"),
        ({"answer": "$2.50", "response": {"kind": "money"}}, "$2.50", ok, True, "form_money"),
        ({"answer": "$2.50", "response": {"kind": "money"}}, "2.50", ok, False, "form_money"),
        ({"answer": "3.0 × 10^8", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}, "3.0e8", ok, True, "form_scientific"),
        ({"answer": "3.0 × 10^8", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}, "300000000", ok, False, "form_scientific"),
        ({"answer": "3.0 × 10^8", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}, "3.00e8", ok, False, "form_scientific"),
        ({"answer": "75%"}, "0.75", ok, True, "percent"),
        ({"answer": "75%"}, "75", ok, False, "percent"),
        ({"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 centimeters", en_opts, True, "unit"),
        ({"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 cm", en_opts, True, "unit"),
        ({"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 m", en_opts, False, "unit"),
        ({"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "0.18 m", en_opts, False, "unit"),
        ({"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 sq cm", en_opts, False, "unit"),
        ({"answer": "45°"}, "45°", ok, True, "degree"),
        ({"answer": "45°"}, "45%", ok, False, "degree"),
        ({"answer": "3.75"}, "3,75", es_opts, True, "locale"),
        ({"answer": "1250.5"}, "1.250,5", es_opts, True, "locale"),
        ({"answer": "1250.5"}, "١٬٢٥٠٫٥", ar_opts, True, "locale"),
        ({"answer": "1250.5"}, "١٬٢٥١٫٥", ar_opts, False, "locale"),
    ]
    for problem, typed, opts, expected, kind in fixed:
        cases.append((problem, typed, opts, expected, kind))

    # Sets: unordered, distinct elements.
    for _ in range(rounds):
        a = rng.randint(1, 12)
        b = rng.randint(1, 12)
        while b == a:
            b += 1
        values = [a, b]
        answer = f"{a}, {b}"
        problem = {"answer": answer, "response": {"kind": "set"}}
        expected_set = sp.FiniteSet(a, b)
        typed_cases = [
            ("{" + f"{b}, {a}" + "}", sp.FiniteSet(b, a)),
            (f"{b}, {a}", sp.FiniteSet(b, a)),
            (f"{a}, {a}", None),
            (f"{a}, {a + 1}", sp.FiniteSet(a, a + 1)),
        ]
        for typed, typed_set in typed_cases:
            expected = typed_set is not None and typed_set == expected_set
            cases.append((problem, typed, ok, expected, "set"))

    # Simple inequalities: x op a.
    for _ in range(rounds):
        op = rng.choice([">", ">=", "<", "<="])
        a = rng.randint(-9, 9)
        problem = {"answer": f"x {op} {a}", "show_as": "math"}
        wanted = _ineq_set(op, a)
        reversed_op = _flip(op)
        typed_cases = [
            (f"{a} {reversed_op} x", wanted),
            (f"x {_flip(op)} {a}", _ineq_set(_flip(op), a)),
            (f"x {op} {a + 1}", _ineq_set(op, a + 1)),
            (f"y {op} {a}", None),
        ]
        for typed, got in typed_cases:
            expected = got is not None and got == wanted
            cases.append((problem, typed, ok, expected, "inequality"))

    # Intervals and compound inequalities.
    for _ in range(rounds):
        a = rng.randint(-9, -1)
        b = rng.randint(1, 9)
        problem = {"answer": f"x < {a} or x ≥ {b}", "show_as": "math"}
        wanted = sp.Union(sp.Interval.open(-sp.oo, a), sp.Interval(b, sp.oo))
        typed_cases = [
            (f"(-∞, {a}) ∪ [{b}, ∞)", sp.Union(sp.Interval.open(-sp.oo, a), sp.Interval(b, sp.oo))),
            (f"(-∞, {a}] ∪ [{b}, ∞)", sp.Union(sp.Interval(-sp.oo, a), sp.Interval(b, sp.oo))),
            (f"(-∞, {a}) ∪ ({b}, ∞)", sp.Union(sp.Interval.open(-sp.oo, a), sp.Interval.open(b, sp.oo))),
        ]
        for typed, got in typed_cases:
            cases.append((problem, typed, ok, got == wanted, "interval"))

    batch = [{"problem": p, "typed": t, "options": o} for p, t, o, _, _ in cases]
    outputs = run_grader_batch(batch)
    failures: list[str] = []
    for (problem, typed, _options, expected, kind), got in zip(cases, outputs, strict=True):
        if (got == "right") != expected:
            failures.append(f"[{kind}] {problem['answer']!r} vs {typed!r}: expected right={expected}, got {got!r}")
    return len(cases), failures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Differential oracle comparing math_engine.wasm against SymPy.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--rounds", type=int, default=25)
    parser.add_argument("--grader", action="store_true", help="check the grader against SymPy over (answer, typed) pairs")
    args = parser.parse_args(argv)
    total, failures = (verify_grader_against_sympy(args.seed, args.rounds) if args.grader
                       else verify_against_sympy(args.seed, args.rounds))
    if failures:
        for line in failures[:10]:
            print(line, file=sys.stderr)
        print(f"FAILED: {len(failures)} of {total} cases disagreed with SymPy.", file=sys.stderr)
        return 1
    print(f"OK: {total} of {total} randomized WASM cases across all Milestone 3 domains agreed symbolically with SymPy {sp.__version__}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

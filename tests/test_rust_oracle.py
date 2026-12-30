"""Dev-only verification of the Rust/WASM checker stamp, SymPy differential oracle, and zero-install plugin wiring."""
import random
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "src"))

import build_page
import build_wasm
import lesson_plan
import oracle_sympy
import pack_file


def test_prebuilt_math_engine_wasm_matches_sha256_stamp():
    assert build_wasm.check_wasm() == 0


def test_freshness_compares_the_isolated_build_in_the_active_cargo_target(tmp_path, monkeypatch):
    rel = tmp_path / "target/wasm32-unknown-unknown/release"
    rel.mkdir(parents=True)
    engine = rel / "math_engine_wasm.wasm"
    grader = rel / "math_engine_grader_wasm.wasm"
    engine.write_bytes(b"different from the shipped checker")
    grader.write_bytes(build_wasm.GRADER_WASM.read_bytes())
    monkeypatch.setenv("CARGO_TARGET_DIR", str(tmp_path/"target"))
    monkeypatch.setattr(build_wasm.shutil, "which", lambda name: name if name == "cargo" else None)
    monkeypatch.setattr(build_wasm, "_rustc", lambda: build_wasm.OUT_SHA.read_text().splitlines()[1])
    monkeypatch.setattr(build_wasm, "_wasm_opt", lambda: build_wasm._stamp_optimizer(build_wasm.OUT_SHA))
    monkeypatch.setattr(build_wasm, "_write_artifact", lambda built, out, optimizer: out.write_bytes(built.read_bytes()))
    monkeypatch.setattr(build_wasm.subprocess, "run", lambda *a, **kw: subprocess.CompletedProcess([], 0))
    assert build_wasm.check_fresh() == 1
    engine.write_bytes(build_wasm.OUT_WASM.read_bytes())
    assert build_wasm.check_fresh() == 0
    grader.write_bytes(b"different from the shipped grader")
    assert build_wasm.check_fresh() == 1
    grader.write_bytes(build_wasm.GRADER_WASM.read_bytes())
    assert build_wasm.check_fresh() == 0
    # A different wasm-opt version skips the byte comparison instead of reporting a false drift.
    monkeypatch.setattr(build_wasm, "_wasm_opt", lambda: "0")
    assert build_wasm.check_fresh() == 0


def test_math_engine_wasm_agrees_symbolically_with_sympy_oracle():
    total, failures = oracle_sympy.verify_against_sympy(seed=42, rounds=25)
    assert total >= 700
    assert failures == [], "\n".join(failures[:10])


def test_grader_agrees_with_sympy_oracle():
    total, failures = oracle_sympy.verify_grader_against_sympy(seed=42, rounds=10)
    assert total >= 100
    assert failures == [], "\n".join(failures[:10])


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_packaged_plugin_skills_verify_dsl_pack_and_plan_zero_install():
    pack_script = plan_script = ROOT / "plugins" / "teacher-kit" / "scripts" / "check_answers.mjs"
    sample = ROOT / "samples" / "aquarium-surface-and-volume"

    pack_run = subprocess.run(
        ["node", str(pack_script), str(sample / "pack.toml")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert pack_run.returncode == 0, pack_run.stdout + pack_run.stderr
    assert "8 of 8 answers confirmed." in pack_run.stdout

    plan_run = subprocess.run(
        ["node", str(plan_script), "--plan", str(sample / "plan.toml")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert plan_run.returncode == 0, plan_run.stdout + plan_run.stderr
    assert "1 of 1 answers confirmed." in plan_run.stdout


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_dsl_pack_and_plan_build_embed_wasm_and_reject_dimensional_mismatch(tmp_path):
    sample = ROOT / "samples" / "aquarium-surface-and-volume"
    pack = pack_file.load(sample / "pack.toml")
    assert pack.get("checker") == "dsl"

    # The Rust engine checks the pack and its plan when their pages are built: neither page carries it.
    page_html = build_page.build(sample / "pack.toml")
    assert 'id="math-engine-wasm"' not in page_html and 'id="kit-interpreter"' not in page_html
    assert '"status": "ok"' in page_html

    plan_html = lesson_plan.build(sample / "plan.toml")
    assert 'id="math-engine-wasm"' not in plan_html and 'id="kit-interpreter"' not in plan_html

    bad_pack = pack_file.load(sample / "pack.toml")
    bad_pack["problem"][0]["check"] = (
        "let (l, w, h) = figure.edges\n"
        "let u = figure.unit\n"
        "qty(l, u) * qty(w, u) * qty(h, u)"
    )
    bad_pack["problem"][0]["answer"] = "30"
    found = build_page.drawn(bad_pack)
    assert not found["ok"] and "cu ft and sq ft measure different things" in " ".join(found["said"]), found["said"]
    assert found["page"]["status"] == "failed"


@pytest.mark.parametrize("fault", [
    "seconds", "volume", "no_unit", "missing", "surplus", "bad_text", "bad_tex", "wrong_suffix", "missing_tex",
])
def test_oracle_detects_corrupted_or_incomplete_responses(monkeypatch, fault):
    cases = [("geom_sa", {"expr": "qty(6, 'sq ft')"}, oracle_sympy.sp.Integer(6))]
    result = {"ok": True, "formatted": "6 sq ft", "latex": "6",
              "value": {"kind": "quantity", "value": {"unit": {"parts": {"ft": 2}}, "amount": "6"}}}
    batch = [result]
    monkeypatch.setattr(oracle_sympy, "build_cases", lambda *_: cases)
    monkeypatch.setattr(oracle_sympy, "run_wasm_batch", lambda _: batch)
    assert oracle_sympy.verify_against_sympy() == (1, [])
    if fault == "missing":
        batch.clear()
    elif fault == "surplus":
        batch.append(result)
    elif fault == "no_unit":
        result["value"] = {"kind": "rational", "value": "6"}
    elif fault in ("seconds", "volume"):
        result["value"]["value"]["unit"]["parts"] = {"s": 1} if fault == "seconds" else {"ft": 3}
    elif fault == "bad_text":
        result["formatted"] = "9 sq ft"
    elif fault == "wrong_suffix":
        result["formatted"] = "6 cu ft"
    else:
        result["latex"] = None if fault == "missing_tex" else "7"
    compared, failures = oracle_sympy.verify_against_sympy()
    assert failures, fault
    assert compared == min(len(cases), len(batch))


def test_oracle_checks_displayed_value_even_when_typed_value_is_correct(monkeypatch):
    cases = [("rational", {"expr": "1 / 3 + 1 / 6"}, oracle_sympy.sp.Rational(1, 2))]
    out = {"ok": True, "formatted": "1/2", "latex": r"\frac{1}{2}", "value": {"kind": "rational", "value": "1/2"}}
    monkeypatch.setattr(oracle_sympy, "build_cases", lambda *_: cases)
    monkeypatch.setattr(oracle_sympy, "run_wasm_batch", lambda _: [out])
    assert oracle_sympy.verify_against_sympy() == (1, [])
    for bad in ["1/3", "unknown(0)", "1/0", "1000000^99999999"]:
        out["formatted"] = bad
        assert oracle_sympy.verify_against_sympy()[1]


def test_oracle_requires_ascending_real_roots_in_the_key_without_restricting_student_order():
    expected = ("SET", [oracle_sympy.sp.Integer(-2), oracle_sympy.sp.Integer(2)])
    roots = [{"kind": "rational", "value": str(n)} for n in (-2, 2)]
    response = {"ok": True, "value": {"kind": "set", "value": roots}, "formatted": "-2, 2", "latex": "-2, 2"}
    oracle_sympy.verify_response("solve_quad", response, expected)
    with pytest.raises(ValueError, match="formatted"):
        oracle_sympy.verify_response("solve_quad", {**response, "formatted": "2, -2"}, expected)
    assert oracle_sympy.compare_sympy(("SET", list(reversed(expected[1]))), expected)


@pytest.mark.parametrize("expr, want", [
    ("PI^2", oracle_sympy.sp.pi**2), ("exp(1/2)", oracle_sympy.sp.sqrt(oracle_sympy.sp.E)),
    ("root(-3/2, 3)", -oracle_sympy.sp.root(oracle_sympy.sp.Rational(3, 2), 3)),
    ("ln(12)", oracle_sympy.sp.log(12)), ("ln(PI)", oracle_sympy.sp.log(oracle_sympy.sp.pi)),
    ("ln(2/3)", oracle_sympy.sp.log(oracle_sympy.sp.Rational(2, 3))),
    ("sqrt(2*PI)", oracle_sympy.sp.sqrt(2 * oracle_sympy.sp.pi)),
    ("root(PI,3)", oracle_sympy.sp.root(oracle_sympy.sp.pi, 3)),
    ("PI^(3/4)", oracle_sympy.sp.pi**oracle_sympy.sp.Rational(3, 4)),
    ("sqrt(3-2*sqrt(2))", oracle_sympy.sp.sqrt(2) - 1),
    ("log(3,2)*PI", oracle_sympy.sp.log(3, 2) * oracle_sympy.sp.pi),
    ("1/sqrt(18446744073709551557)", 1 / oracle_sympy.sp.sqrt(18446744073709551557)),
    ("root(18446744073709551557,3)", oracle_sympy.sp.root(18446744073709551557, 3)),
    ("root(1+sqrt(2),3)", oracle_sympy.sp.root(1 + oracle_sympy.sp.sqrt(2), 3)),
    ("root(1+sqrt(2),3)^2", oracle_sympy.sp.root(1 + oracle_sympy.sp.sqrt(2), 3)**2),
    ("root(1-sqrt(2),3)", -oracle_sympy.sp.root(oracle_sympy.sp.sqrt(2) - 1, 3)),
    ("log(5,3)", oracle_sympy.sp.log(5, 3)), ("(E+PI)^2", (oracle_sympy.sp.E + oracle_sympy.sp.pi)**2),
    ("I*sqrt(2)", oracle_sympy.sp.I * oracle_sympy.sp.sqrt(2)),
])
def test_oracle_reconstructs_exact_values_and_catches_corrupted_printing(expr, want):
    result, = oracle_sympy.run_wasm_batch([{"expr": expr}])
    assert result["ok"], result
    oracle_sympy.verify_response("exact", result, want)
    for field in ("formatted", "latex"):
        with pytest.raises(ValueError):
            oracle_sympy.verify_response("exact", {**result, field: "0"}, want)
    wrong = {"kind": "rational", "value": "0"}
    with pytest.raises(ValueError):
        oracle_sympy.verify_response("exact", {**result, "value": wrong}, want)


def test_oracle_checks_every_complex_root_in_both_key_formats():
    s = oracle_sympy.sp
    want = ("SET", [-s.I * s.sqrt(2), s.I * s.sqrt(2)])
    result, = oracle_sympy.run_wasm_batch([{"expr": "solve_complex(P(1,0,2))"}])
    assert result["ok"] and result["latex"]
    oracle_sympy.verify_response("solve_complex", result, want)
    for field in ("formatted", "latex"):
        with pytest.raises(ValueError):
            oracle_sympy.verify_response("solve_complex", {**result, field: result[field].split(",")[0]}, want)


@pytest.mark.parametrize("text", ["x^9999", "e^9999", "ln(0)", "1/0", "root(7,0)", "root(2,9999)",
                                  "ln(2,3)", "ln(2)**(20**20)", "a.b()", "pi*__import__('os')"])
def test_display_reader_only_accepts_bounded_exact_math(text):
    with pytest.raises((KeyError, ValueError, SyntaxError)):
        oracle_sympy.read_display(text)


@pytest.mark.parametrize("expr, angle, function", [
    ("cos(36)", 36, "cos"), ("sin(18)", 18, "sin"), ("tan(18)", 18, "tan"),
    ("tan(22.5)", "45/2", "tan"), ("cos(7.5)", "15/2", "cos"), ("sin(3)", 3, "sin"),
])
def test_oracle_checks_nested_radicals_in_exact_trig(expr, angle, function):
    s = oracle_sympy.sp
    target = getattr(s, function)(s.pi * s.Rational(angle) / 180)
    result, = oracle_sympy.run_wasm_batch([{"expr": expr}])
    oracle_sympy.verify_response("trig_exact", result, target)


def test_oracle_checks_the_four_nonreal_roots_of_a_quadratic_in_x_squared():
    s = oracle_sympy.sp
    # These are the sixth roots of unity other than 1 and -1.
    roots = [(a + b * s.I * s.sqrt(3)) / 2 for a in (-1, 1) for b in (-1, 1)]
    result, = oracle_sympy.run_wasm_batch([{"expr": "solve_complex(P(1,0,1,0,1))"}])
    oracle_sympy.verify_response("solve_complex", result, ("SET", roots))


def test_oracle_requires_a_visible_empty_set_on_the_key():
    result, = oracle_sympy.run_wasm_batch([{"expr": "solve(P(1,0,0,0,1,0,1))"}])
    assert result["ok"]
    oracle_sympy.verify_response("solve_power", result, ("SET", []))
    for field in ("formatted", "latex"):
        with pytest.raises(ValueError):
            oracle_sympy.verify_response("solve_power", {**result, field: ""}, ("SET", []))


def test_shared_roots_of_separate_factors_appear_once_in_both_key_formats():
    s = oracle_sympy.sp
    a, b = (1 - s.sqrt(3))/2, (1 + s.sqrt(3))/2
    real, nonreal = oracle_sympy.run_wasm_batch([
        {"expr": "solve(P(1,-2,-1)*P(1,0,0,-14,0,0,-1))"},
        {"expr": "solve_complex(P(1,2,2)*P(1,0,0,-4,0,0,8))"},
    ])
    oracle_sympy.verify_response("solve_power", real, ("SET", [1 - s.sqrt(2), 1 + s.sqrt(2)]))
    pairs = [-1-s.I, -1+s.I, a-b*s.I, a+b*s.I, b+a*s.I, b-a*s.I]
    oracle_sympy.verify_response("solve_complex", nonreal, ("SET", pairs))


def test_polynomial_solver_proves_empty_sets_and_never_drops_a_real_root():
    """Use SymPy's real root count even when a formula for every root is unavailable."""
    s = oracle_sympy.sp
    rng = random.Random(20261213)
    x = s.Symbol("x")
    polynomials = []
    for _ in range(60):
        coeffs = [rng.choice([-2, -1, 1, 2])] + [rng.randint(-6, 6) for _ in range(3)]
        p = s.Poly.from_list(coeffs, x)
        # Odd and even powers, repeated factors, and a rational root in front
        # of a factor the solver might be unable to finish.
        for candidate in (p, p.compose(s.Poly(x**2, x)), p**2, p * s.Poly(x - 1, x)):
            polynomials.append(candidate)
    queries = [{"expr": f"solve(P({','.join(map(str, p.all_coeffs()))}))"} for p in polynomials]
    for p, reply in zip(polynomials, oracle_sympy.run_wasm_batch(queries), strict=True):
        count = int(p.sqf_part().count_roots(-s.oo, s.oo))
        if not reply["ok"]:
            # A hard cubic can be refused, but emptiness is decidable here.
            assert count > 0 and "Cannot find these roots exactly" in reply["error"], (p, reply)
            continue
        kind, values = oracle_sympy.wasm_value_to_sympy(reply["value"])
        assert kind == "SET" and len(values) == count, (p, values)
        assert all(s.simplify(p.eval(v)) == 0 for v in values), (p, values)
        assert all(a < b for a, b in zip(values, values[1:])), (p, values)


@pytest.mark.parametrize("angle, function", [("0.75", "tan"), ("179.25", "sec"), ("270.75", "cot")])
def test_long_trig_keys_print_the_value_independently_to_seventy_places(angle, function):
    s = oracle_sympy.sp
    target = getattr(s, function)(s.pi * s.Rational(angle) / 180).evalf(85)
    result, = oracle_sympy.run_wasm_batch([{"expr": f"{function}({angle})"}])
    assert result["ok"]
    values = [oracle_sympy.wasm_value_to_sympy(result["value"])]
    for field in ("formatted", "latex"):
        assert len(result[field]) < 1024
        values.append(oracle_sympy.read_display(result[field]))
    for value in values:
        assert abs(value.evalf(85) - target) < s.Rational(1, 10**70)

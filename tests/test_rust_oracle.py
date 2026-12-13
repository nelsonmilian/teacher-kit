"""Dev-only verification of the Rust/WASM checker stamp, SymPy differential oracle, and zero-install plugin wiring."""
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


def test_prebuilt_kit_check_wasm_matches_sha256_stamp():
    assert build_wasm.check_wasm() == 0


def test_kit_check_wasm_agrees_symbolically_with_sympy_oracle():
    total, failures = oracle_sympy.verify_against_sympy(seed=42, rounds=25)
    assert total >= 700
    assert failures == [], "\n".join(failures[:10])


def test_packaged_plugin_skills_verify_dsl_pack_and_plan_zero_install():
    pack_script = ROOT / "plugins" / "teacher-kit" / "skills" / "lesson-pack" / "scripts" / "check_answers.mjs"
    plan_script = ROOT / "plugins" / "teacher-kit" / "skills" / "lesson-plan" / "scripts" / "check_answers.mjs"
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


def test_dsl_pack_and_plan_build_embed_wasm_and_reject_dimensional_mismatch(tmp_path):
    sample = ROOT / "samples" / "aquarium-surface-and-volume"
    pack = pack_file.load(sample / "pack.toml")
    assert pack.get("checker") == "dsl"

    page_html = build_page.build(sample / "pack.toml")
    assert 'id="kit-wasm"' in page_html
    assert 'id="kit-interpreter"' not in page_html
    assert '"dsl_verified"' in page_html

    plan_html = lesson_plan.build(sample / "plan.toml")
    assert 'id="kit-wasm"' in plan_html
    assert 'id="kit-interpreter"' not in plan_html

    bad_pack = pack_file.load(sample / "pack.toml")
    bad_pack["problem"][0]["check"] = (
        "let (l, w, h) = figure.edges\n"
        "let u = figure.unit\n"
        "qty(l, u) * qty(w, u) * qty(h, u)"
    )
    bad_pack["problem"][0]["answer"] = "30"
    with pytest.raises(pack_file.PackError, match="cu ft and sq ft measure different things"):
        build_page._verify_dsl_pack(bad_pack)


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
    response = {"ok": True, "value": {"kind": "set", "value": roots}, "formatted": "-2, 2", "latex": None}
    oracle_sympy.verify_response("solve_quad", response, expected)
    with pytest.raises(ValueError, match="formatted"):
        oracle_sympy.verify_response("solve_quad", {**response, "formatted": "2, -2"}, expected)
    assert oracle_sympy.compare_sympy(("SET", list(reversed(expected[1]))), expected)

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

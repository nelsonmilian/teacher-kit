"""End-to-end acceptance tests for Phase 2: typed DSL like-fraction addition pilot.

Tests every row of docs/typed-math-implementation.md Section 2 across:
- Native Rust CLI (`math-engine pack`)
- Shipped WASM (`loadMathEngineWasm().fractionLesson` / `checkPackJson`)
- Independent SymPy oracle for exact sums, reduced forms, and mixed decompositions
- Bilingual (`en` + `es`) TOML pack built from both `src/build_page.py` and synced
  `plugins/teacher-kit/scripts/build_page.py` (Tier 1, engine-free HTML).
"""
from __future__ import annotations

import json
import subprocess
from fractions import Fraction
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PLUGIN_SCRIPTS = ROOT / "plugins" / "teacher-kit" / "scripts"


def _frac_pack(given: dict, math_obj: dict, langs: list[str] | None = None, extra_prob: dict | None = None) -> dict:
    prob = {"id": "f1", "level": "practice", "form": "direct", "given": given, "math": math_obj}
    if extra_prob:
        prob.update(extra_prob)
    return {"checker": "dsl", "langs": langs or ["en"], "problem": [prob]}


def _cli_pack(engine_cli: Path, pack: dict, tmp_path: Path, tag: str) -> dict:
    p = tmp_path / f"{tag}.json"
    p.write_text(json.dumps(pack), encoding="utf-8")
    proc = subprocess.run([str(engine_cli), "pack", str(p)], capture_output=True, text=True)
    return json.loads(proc.stdout)


def _wasm_batch(cases: list[tuple[str, dict]]) -> dict[str, dict]:
    script = (
        'import {readFileSync} from "node:fs"; import {loadMathEngineWasm} from "./src/math_engine.mjs";\n'
        'const wasm = await loadMathEngineWasm(); const out = {};\n'
        'for (const [name, item] of JSON.parse(readFileSync(0, "utf8"))) {\n'
        '  out[name] = item.mode === "fractionLesson"\n'
        '    ? wasm.fractionLesson(item.task, item.given, item.proposal, item.options)\n'
        '    : item.mode === "verifyLinear"\n'
        '      ? wasm.verifyLinear(item.statement, item.derivation)\n'
        '      : wasm.checkPackJson(item.pack);\n'
        '}\nprocess.stdout.write(JSON.stringify(out));'
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(cases), cwd=str(ROOT), capture_output=True, text=True, check=True,
    )
    return json.loads(proc.stdout)


def _task(left: list[str], right: list[str], form: str, **kw) -> dict:
    return {"left": left, "right": right, "form": form, **kw}


def test_typed_fractions_acceptance_table_native_and_wasm(engine_cli, tmp_path):
    sympy = pytest.importorskip("sympy")

    g_sixths = {"a": 2, "b": 1, "d": 6}
    g_fifths = {"a": 3, "b": 4, "d": 5}
    g_unrelated = {"a": 3, "b": 4, "d": 5, "fake_a": 3, "two": 2, "five": 5}
    g_zero = {"a": 0, "b": 0, "d": 5}
    g_whole = {"a": 2, "b": 3, "d": 5}
    g_proper = {"a": 1, "b": 2, "d": 5}
    g_unlike = {"a": 1, "d1": 3, "b": 1, "d2": 4}
    g_zero_den = {"a": 1, "b": 2, "d": 0}

    p_reduce = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.simplest()"
    )
    p_reduce_renamed = (
        "let first_part = Fraction(given.a, given.d)\n"
        "let second_part = Fraction(given.b, given.d)\n"
        "let combined = first_part + second_part\n"
        "combined.simplest()"
    )
    p_mixed = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.mixed()"
    )
    p_mixed_commuted = (
        "let y = Fraction(given.b, given.d)\n"
        "let x = Fraction(given.a, given.d)\n"
        "let s = y + x\n"
        "s.mixed()"
    )
    p_dead = (
        "let unrelated = 2 + 5\n"
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.mixed()"
    )
    p_fake_given = (
        "let x = Fraction(given.fake_a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.mixed()"
    )
    p_rescaled = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.over(10)"
    )
    p_keep = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = keep(\"sum\", x + y)\n"
        "s.simplest()"
    )
    p_numeric_add = (
        "let n = given.two + given.five\n"
        "Fraction(n, given.d).mixed()"
    )
    p_skip_reduce = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "x + y"
    )
    p_identity_detour = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.over(10).simplest()"
    )
    p_over_12 = (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.over(12)"
    )
    p_unbounded = "".join(f"let n{i} = 1\n" for i in range(135)) + (
        "let x = Fraction(given.a, given.d)\n"
        "let y = Fraction(given.b, given.d)\n"
        "let s = x + y\n"
        "s.simplest()"
    )
    g_overflow_den = {"a": 1, "b": 2, "d": 1 << 54}

    accept_cases = [
        ("reduce_2_6_1_6", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_reduce, ["3/6", "1/2"], "1/2", Fraction(1, 2)),
        ("reduce_renamed", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_reduce_renamed, ["3/6", "1/2"], "1/2", Fraction(1, 2)),
        ("mixed_3_5_4_5", g_fifths, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_mixed, ["7/5", "1 2/5"], "1 2/5", Fraction(7, 5)),
        ("mixed_commuted", g_fifths, _task(["a", "d"], ["b", "d"], "mixed", commute=True, strict=True), p_mixed_commuted, ["7/5", "1 2/5"], "1 2/5", Fraction(7, 5)),
        ("auto_unstrict", g_sixths, _task(["a", "d"], ["b", "d"], "reduced"), None, ["3/6", "1/2"], "1/2", Fraction(1, 2)),
        ("zero_reduced", g_zero, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_reduce, ["0/5", "0/1"], "0", Fraction(0, 1)),
        ("whole_sum", g_whole, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_reduce, ["5/5", "1/1"], "1", Fraction(1, 1)),
        ("denominator_12", g_sixths, _task(["a", "d"], ["b", "d"], "denominator", denominator=12, strict=True), p_over_12, ["3/6", "6/12"], "6/12", Fraction(1, 2)),
        ("denominator_6_preserved", g_sixths, _task(["a", "d"], ["b", "d"], "denominator", denominator=6, strict=True), p_skip_reduce, ["3/6"], "3/6", Fraction(1, 2)),
    ]

    reject_cases = [
        ("mixed_disallowed_commute", g_fifths, _task(["a", "d"], ["b", "d"], "mixed", commute=False, strict=True), p_mixed_commuted),
        ("dead_2_plus_5", g_unrelated, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_dead),
        ("equal_valued_fake_given", g_unrelated, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_fake_given),
        ("rescaled_14_10_for_mixed", g_fifths, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_rescaled),
        ("numeric_2_plus_5", g_unrelated, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_numeric_add),
        ("keep_spoof", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_keep),
        ("skip_reduce", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_skip_reduce),
        ("identity_detour", g_fifths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_identity_detour),
        ("missing_proposal_strict", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), None),
        ("null_proposal_strict", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), None),
        ("empty_proposal", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), "   "),
        ("mixed_on_zero", g_zero, _task(["a", "d"], ["b", "d"], "mixed"), None),
        ("mixed_on_integer", g_whole, _task(["a", "d"], ["b", "d"], "mixed"), None),
        ("mixed_on_proper", g_proper, _task(["a", "d"], ["b", "d"], "mixed"), None),
        ("zero_denominator", g_zero_den, _task(["a", "d"], ["b", "d"], "reduced"), None),
        ("unlike_denominators", g_unlike, _task(["a", "d1"], ["b", "d2"], "reduced"), None),
        ("overflow_denominator", g_overflow_den, _task(["a", "d"], ["b", "d"], "unreduced"), None),
        ("overflow_target_denominator", g_sixths, _task(["a", "d"], ["b", "d"], "denominator", denominator=1 << 54), None),
        ("unbounded_work", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_unbounded),
        ("tampered_solution_4_6", g_sixths, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_reduce),
        ("tampered_solution_8_5", g_fifths, _task(["a", "d"], ["b", "d"], "mixed", strict=True), p_mixed),
    ]

    wasm_req = []
    for name, given, task, prop, *_ in accept_cases:
        wasm_req.append((name, {"mode": "fractionLesson", "task": task, "given": given,
                                **({"proposal": prop} if prop is not None else {}), "options": {"langs": ["en", "es"]}}))
    for name, given, task, prop in reject_cases:
        if name.startswith("tampered_solution_"):
            bad_sol = [r"Add. \(\frac{2}{6} + \frac{1}{6} = \frac{4}{6}\).", r"Reduce. \(\frac{4}{6} = {}\)."] if "4_6" in name else \
                      [r"Add. \(\frac{3}{5} + \frac{4}{5} = \frac{8}{5}\).", r"Mixed. \(\frac{8}{5} = {}\)."]
            pack = _frac_pack(given, {**task, "operation": "add_like_fractions", "proposal": prop}, ["en"], {"solution": {"en": bad_sol}})
            wasm_req.append((name, {"mode": "pack", "pack": pack}))
        elif name == "null_proposal_strict":
            pack = _frac_pack(given, {**task, "operation": "add_like_fractions", "proposal": None}, ["en"])
            wasm_req.append((name, {"mode": "pack", "pack": pack}))
        else:
            wasm_req.append((name, {"mode": "fractionLesson", "task": task, "given": given,
                                    **({"proposal": prop} if prop is not None else {}), "options": {"langs": ["en"]}}))
    wasm_req.append(("verify_linear_null", {"mode": "verifyLinear", "statement": "3x+2=5", "derivation": None}))
    wasm_out = _wasm_batch(wasm_req)

    # Check accepted rows across CLI, WASM, and independent SymPy oracle.
    for name, given, task, prop, expect_results, expect_ans, expect_frac in accept_cases:
        sym_sum = sympy.Rational(given[task["left"][0]], given[task["left"][1]]) + \
                  sympy.Rational(given[task["right"][0]], given[task["right"][1]])
        assert Fraction(int(sym_sum.p), int(sym_sum.q)) == expect_frac
        math_obj = {**task, "operation": "add_like_fractions", **({"proposal": prop} if prop is not None else {})}
        cli = _cli_pack(engine_cli, _frac_pack(given, math_obj, ["en", "es"]), tmp_path, name)
        w = wasm_out[name]
        assert cli["ok"] and w["ok"], (name, cli, w)
        assert w["formatted"] == expect_ans
        steps = [s["result"] for s in w["derivation"]["steps"]]
        assert steps == expect_results, (name, steps)
        assert cli["results"][0]["derivation"]["steps"] == w["derivation"]["steps"]

    # Check rejected rows across both CLI and WASM.
    for name, given, task, prop in reject_cases:
        math_obj = {**task, "operation": "add_like_fractions", **({"proposal": prop} if prop is not None or name == "null_proposal_strict" else {})}
        extra = None
        if name == "tampered_solution_4_6":
            extra = {"solution": {"en": [r"Add. \(\frac{2}{6} + \frac{1}{6} = \frac{4}{6}\).", r"Reduce. \(\frac{4}{6} = {}\)."]}}
        elif name == "tampered_solution_8_5":
            extra = {"solution": {"en": [r"Add. \(\frac{3}{5} + \frac{4}{5} = \frac{8}{5}\).", r"Mixed. \(\frac{8}{5} = {}\)."]}}
        cli = _cli_pack(engine_cli, _frac_pack(given, math_obj, ["en"], extra), tmp_path, name)
        assert not cli["ok"], (name, cli)
        assert not wasm_out[name]["ok"], (name, wasm_out[name])

    # Strict linear proposal mode rejects missing/null/empty steps while automatic generation stays valid.
    lin_auto = _cli_pack(engine_cli, {"checker": "dsl", "langs": ["en"], "problem": [
        {"id": "l1", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5"}}
    ]}, tmp_path, "lin_auto")
    lin_strict_missing = _cli_pack(engine_cli, {"checker": "dsl", "langs": ["en"], "problem": [
        {"id": "l2", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5", "require_steps": True}}
    ]}, tmp_path, "lin_strict_missing")
    lin_strict_null = _cli_pack(engine_cli, {"checker": "dsl", "langs": ["en"], "problem": [
        {"id": "l2n", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5", "require_steps": True, "steps": None}}
    ]}, tmp_path, "lin_strict_null")
    lin_empty_steps = _cli_pack(engine_cli, {"checker": "dsl", "langs": ["en"], "problem": [
        {"id": "l3", "level": "practice", "form": "direct", "math": {"operation": "isolate", "statement": "3x+2=5", "steps": []}}
    ]}, tmp_path, "lin_empty_steps")
    assert lin_auto["ok"], lin_auto
    assert not lin_strict_missing["ok"], lin_strict_missing
    assert not lin_strict_null["ok"], lin_strict_null
    assert not lin_empty_steps["ok"], lin_empty_steps
    assert not wasm_out["verify_linear_null"].get("ok", True), wasm_out["verify_linear_null"]


def test_bilingual_fractions_pack_source_and_bundled_parity(tmp_path):
    """Build a bilingual EN/ES pack from both src/ and plugins/teacher-kit/scripts/ (Tier 1, engine-free)."""
    pack_toml = tmp_path / "pack.toml"
    pack_toml.write_text(
        r'''format_version = 2
checker = "dsl"
grade = 4
langs = ["en", "es"]
title = { en = "Like-Fraction Addition", es = "Suma de fracciones homogéneas" }
example = false

[[standard]]
code = "4.NF.B.3.a"
from = "Synthetic Fraction Fixture"
text = "Add fractions with like denominators."

[[problem]]
id = "f_reduce"
level = "practice"
form = "direct"
given = { a = 2, b = 1, d = 6 }

[problem.math]
operation = "add_like_fractions"
left = ["a", "d"]
right = ["b", "d"]
form = "reduced"
strict = true
proposal = """
let first = Fraction(given.a, given.d)
let second = Fraction(given.b, given.d)
let total = first + second
total.simplest()
"""

[[problem]]
id = "f_mixed"
level = "practice"
form = "direct"
given = { a = 3, b = 4, d = 5 }

[problem.math]
operation = "add_like_fractions"
left = ["a", "d"]
right = ["b", "d"]
form = "mixed"
strict = true
proposal = """
let first = Fraction(given.a, given.d)
let second = Fraction(given.b, given.d)
let total = first + second
total.mixed()
"""

[[problem]]
id = "f_missing"
level = "stretch"
form = "missing"
answer = "1"
check = "extra(given.d)\ngiven.sum_top - given.a"
given = { a = 2, sum_top = 3, d = 6 }
text = { en = 'Find the missing numerator: \(\frac{{given.a}}{{given.d}} + \frac{?}{{given.d}} = \frac{{given.sum_top}}{{given.d}}\).', es = 'Halla el numerador que falta: \(\frac{{given.a}}{{given.d}} + \frac{?}{{given.d}} = \frac{{given.sum_top}}{{given.d}}\).' }
work = { en = "Solve for the missing numerator.", es = "Resuelve para hallar el numerador que falta." }
hints = { en = ["Keep the denominator.", "Subtract the known numerator from the sum.", "Check by adding."], es = ["Conserva el denominador.", "Resta el numerador conocido de la suma.", "Comprueba sumando."] }
solution = { en = ["Subtract {given.a} from {given.sum_top} to get {}."], es = ["Resta {given.a} de {given.sum_top} para obtener {}."] }

[[problem]]
id = "f_mistake"
level = "stretch"
form = "mistake"
answer = "1/2"
show_as = "fraction"
check = "(Fraction(given.a, given.d) + Fraction(given.b, given.d)).simplest()"
given = { a = 2, b = 1, d = 6 }
text = { en = 'Sam wrote "\(\frac{{given.a}}{{given.d}} + \frac{{given.b}}{{given.d}} = \frac{3}{12}\)". What is the correct sum in lowest terms?', es = 'Sam escribió "\(\frac{{given.a}}{{given.d}} + \frac{{given.b}}{{given.d}} = \frac{3}{12}\)". ¿Cuál es la suma correcta en su forma más simple?' }
work = { en = "Fix the mistake and simplify.", es = "Corrige el error y simplifica." }
hints = { en = ["Do not add the denominators.", "Add only the numerators.", "Simplify the fraction."], es = ["No sumes los denominadores.", "Suma solo los numeradores.", "Simplifica la fracción."] }
solution = { en = ['Keep the denominator {given.d}: \(\frac{2}{6} + \frac{1}{6} = \frac{3}{6}\).', 'Simplify to {}.'], es = ['Conserva el denominador {given.d}: \(\frac{2}{6} + \frac{1}{6} = \frac{3}{6}\).', 'Simplifica a {}.'] }
''',
        encoding="utf-8",
    )
    out_src = tmp_path / "src.html"
    out_bun = tmp_path / "bundled.html"
    for scripts_dir, out_html in ((ROOT / "src", out_src), (PLUGIN_SCRIPTS, out_bun)):
        proc = subprocess.run(
            ["python3", str(scripts_dir / "build_page.py"), str(pack_toml), "--out", str(out_html)],
            capture_output=True, text=True,
        )
        assert proc.returncode == 0, f"{scripts_dir}: {proc.stdout}\n{proc.stderr}"

    src_html = out_src.read_text(encoding="utf-8")
    bun_html = out_bun.read_text(encoding="utf-8")
    assert src_html == bun_html, "source and bundled bilingual fraction pages diverged"
    # Tier 1 invariant: zero WASM/grader/core runtime embedded.
    for forbidden in ("math_engine.wasm", "math_grader.wasm", "kit-grader-wasm", "answerTyped"):
        assert forbidden not in src_html, forbidden
    # Confirm the build passed all checks (no hidden worksheet/key due to errors or doubts).
    assert 'class=\\"bad\\"' not in src_html and 'class=\\"kit-doubt\\"' not in src_html
    # Shows checked intermediate steps and final forms in both languages (rendered into HTML/JSON).
    for needle in (r"\\frac{3}{6}", r"\\frac{7}{5}", "1\\frac{2}{5}".replace("\\", "\\\\"), "Suma los numeradores", "Add the numerators"):
        assert needle in src_html, f"missing {needle!r} in bilingual rendered HTML"


def test_strict_noops_whole_form_and_over_guidance(engine_cli, tmp_path):
    """Codex item (1): reject strict no-ops, forbid .mixed() on whole form, and fix EN/ES .over(k) wording."""
    p_direct = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\nx + y"
    p_simp = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).simplest()"
    p_mixed = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).mixed()"
    p_over = lambda k: f"let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).over({k})"

    reject_cases = [
        ("reduced_noop_simplest", {"a": 1, "b": 2, "d": 5}, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_simp),
        ("whole_noop_simplest", {"a": 1, "b": 2, "d": 1}, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_simp),
        ("whole_mixed_den1", {"a": 1, "b": 2, "d": 1}, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_mixed),
        ("whole_mixed_2_over_2", {"a": 1, "b": 1, "d": 2}, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_mixed),
    ]
    accept_cases = [
        ("reduced_direct", {"a": 1, "b": 2, "d": 5}, _task(["a", "d"], ["b", "d"], "reduced", strict=True), p_direct, ["3/5"], "3/5"),
        ("whole_direct", {"a": 1, "b": 2, "d": 1}, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_direct, ["3/1"], "3"),
        ("whole_2_over_2_simp", {"a": 1, "b": 1, "d": 2}, _task(["a", "d"], ["b", "d"], "whole", strict=True), p_simp, ["2/2", "1/1"], "1"),
        ("over_scale_up_12", {"a": 2, "b": 1, "d": 6}, _task(["a", "d"], ["b", "d"], "denominator", denominator=12, strict=True), p_over(12), ["3/6", "6/12"], "6/12"),
        ("over_reduce_2", {"a": 2, "b": 1, "d": 6}, _task(["a", "d"], ["b", "d"], "denominator", denominator=2, strict=True), p_over(2), ["3/6", "1/2"], "1/2"),
        ("over_nonint_4", {"a": 2, "b": 1, "d": 6}, _task(["a", "d"], ["b", "d"], "denominator", denominator=4, strict=True), p_over(4), ["3/6", "2/4"], "2/4"),
        ("over_unchanged_6", {"a": 2, "b": 1, "d": 6}, _task(["a", "d"], ["b", "d"], "denominator", denominator=6, strict=True), p_direct, ["3/6"], "3/6"),
    ]

    wasm_req = [
        (name, {"mode": "fractionLesson", "task": task, "given": given, "proposal": prop, "options": {"langs": ["en", "es"]}})
        for name, given, task, prop in reject_cases
    ] + [
        (name, {"mode": "fractionLesson", "task": task, "given": given, "proposal": prop, "options": {"langs": ["en", "es"]}})
        for name, given, task, prop, *_ in accept_cases
    ]
    wasm_out = _wasm_batch(wasm_req)

    for name, given, task, prop in reject_cases:
        cli = _cli_pack(engine_cli, _frac_pack(given, {**task, "operation": "add_like_fractions", "proposal": prop}, ["en", "es"]), tmp_path, name)
        assert not cli["ok"], (name, cli)
        assert not wasm_out[name]["ok"], (name, wasm_out[name])

    lessons = {}
    for name, given, task, prop, expect_steps, expect_ans in accept_cases:
        cli = _cli_pack(engine_cli, _frac_pack(given, {**task, "operation": "add_like_fractions", "proposal": prop}, ["en", "es"]), tmp_path, name)
        w = wasm_out[name]
        assert cli["ok"] and w["ok"], (name, cli, w)
        assert w["formatted"] == expect_ans
        assert [s["result"] for s in w["derivation"]["steps"]] == expect_steps, (name, w["derivation"])
        assert cli["results"][0]["lesson"] == w["lesson"], name
        lessons[name] = w["lesson"]

    # Whole 2/2 -> 1 must never mention mixed / mixto.
    w22 = lessons["whole_2_over_2_simp"]
    for lang, bad_word in (("en", "mixed"), ("es", "mixto")):
        joined = " ".join(w22["solution"][lang] + w22["hints"][lang] + [w22["text"][lang]]).lower()
        assert bad_word not in joined, (lang, joined)

    # Check EN/ES .over(k) instructions & hints across all 4 scaling regimes.
    up = lessons["over_scale_up_12"]
    assert "Multiply" in up["solution"]["en"][1] and "Multiplica" in up["solution"]["es"][1]
    assert "Multiply" in up["hints"]["en"][2] and "Multiplica" in up["hints"]["es"][2]

    down = lessons["over_reduce_2"]
    assert "Divide" in down["solution"]["en"][1] and "Divide" in down["solution"]["es"][1]
    assert "Multiply" not in down["solution"]["en"][1] and "Multiplica" not in down["solution"]["es"][1]
    assert "Divide" in down["hints"]["en"][2] and "Divide" in down["hints"]["es"][2]
    assert "Multiply" not in down["hints"]["en"][2] and "Multiplica" not in down["hints"]["es"][2]

    nonint = lessons["over_nonint_4"]
    assert "Simplify" in nonint["solution"]["en"][1] and "Simplifica" in nonint["solution"]["es"][1]
    assert "Simplify" in nonint["hints"]["en"][2] and "Simplifica" in nonint["hints"]["es"][2]

    same = lessons["over_unchanged_6"]
    assert "already has denominator 6" in same["hints"]["en"][2] and "ya tiene denominador 6" in same["hints"]["es"][2]
    assert "Multiply" not in same["hints"]["en"][2] and "Multiplica" not in same["hints"]["es"][2]


def test_lesson_text_and_unsafe_js_numbers(tmp_path):
    """Codex item (2): plain lessonText renders no {given.*} or raw TeX; fractionLesson guards unsafe JS ints while raw JSON stays exact."""
    script = r'''
import { loadMathEngineWasm } from "./src/math_engine.mjs";
import { lessonText } from "./src/math_engine_wasm.mjs";
const wasm = await loadMathEngineWasm();

const cases = [
  {
    name: "reduce_2_6_1_6",
    task: { left: ["a", "d"], right: ["b", "d"], form: "reduced", strict: true },
    given: { a: 2, b: 1, d: 6 },
    proposal: "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).simplest()",
  },
  {
    name: "mixed_3_5_4_5",
    task: { left: ["a", "d"], right: ["b", "d"], form: "mixed", strict: true },
    given: { a: 3, b: 4, d: 5 },
    proposal: "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).mixed()",
  },
  {
    name: "reducible_mixed_4_6_5_6",
    task: { left: ["a", "d"], right: ["b", "d"], form: "mixed", strict: true },
    given: { a: 4, b: 5, d: 6 },
    proposal: "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).mixed().simplest()",
  },
];

const rendered = {};
for (const c of cases) {
  const res = wasm.fractionLesson(c.task, c.given, c.proposal, { langs: ["en", "es"] });
  if (!res.ok) throw new Error(`${c.name} failed: ${res.error}`);
  rendered[c.name] = { en: lessonText(res.lesson, "en"), es: lessonText(res.lesson, "es") };
}

const unsafe = {
  given_unsafe_num: wasm.fractionLesson({ left: ["a", "d"], right: ["b", "d"], form: "reduced" }, { a: 1, b: 2, d: 9007199254740993 }),
  given_float: wasm.fractionLesson({ left: ["a", "d"], right: ["b", "d"], form: "reduced" }, { a: 1.5, b: 2, d: 5 }),
  den_unsafe_num: wasm.fractionLesson({ left: ["a", "d"], right: ["b", "d"], form: "denominator", denominator: 9007199254740993 }, { a: 1, b: 2, d: 5 }),
  given_bigint: wasm.fractionLesson({ left: ["a", "d"], right: ["b", "d"], form: "reduced" }, { a: 1, b: 2, d: 9007199254740993n }),
  den_bigint: wasm.fractionLesson({ left: ["a", "d"], right: ["b", "d"], form: "denominator", denominator: 9007199254740993n }, { a: 1, b: 2, d: 5 }),
};

const rawReduced = wasm.checkPackJson('{"checker":"dsl","langs":["en"],"problem":[{"id":"big","level":"practice","form":"direct","given":{"a":1,"b":2,"d":9007199254740993},"math":{"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"}}]}');
const rawUnreduced = wasm.checkPackJson('{"checker":"dsl","langs":["en"],"problem":[{"id":"big","level":"practice","form":"direct","given":{"a":1,"b":2,"d":9007199254740993},"math":{"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"unreduced"}}]}');

process.stdout.write(JSON.stringify({ rendered, unsafe, rawReduced, rawUnreduced }));
'''
    proc = subprocess.run(["node", "--input-type=module", "-e", script], cwd=str(ROOT), capture_output=True, text=True, check=True)
    out = json.loads(proc.stdout)

    for name, langs in out["rendered"].items():
        for lang, text in langs.items():
            joined = "\n".join([text["prompt"], *text["steps"], *text["hints"]])
            assert "{given." not in joined, (name, lang, joined)
            assert "\\frac" not in joined and "\\(" not in joined and "\\)" not in joined, (name, lang, joined)
    assert "2/6 + 1/6" in out["rendered"]["reduce_2_6_1_6"]["en"]["prompt"]
    assert "3/6 = 1/2" in out["rendered"]["reduce_2_6_1_6"]["en"]["steps"][1]
    assert "7/5 = 1 2/5" in out["rendered"]["mixed_3_5_4_5"]["en"]["steps"][1]
    assert "1 3/6 = 1 1/2" in out["rendered"]["reducible_mixed_4_6_5_6"]["es"]["steps"][2]

    for key, res in out["unsafe"].items():
        assert not res["ok"], (key, res)
        assert "safe" in res["error"].lower() or "integer" in res["error"].lower(), (key, res)

    assert out["rawReduced"]["ok"] is True, out["rawReduced"]
    assert out["rawReduced"]["results"][0]["computed"] == "1/3002399751580331", out["rawReduced"]
    assert out["rawUnreduced"]["ok"] is False, out["rawUnreduced"]


def test_check_answers_preserves_exact_raw_json_in_rendering():
    """check_answers.mjs --page must preserve bare >2^53-1 JSON integers when rendering prompt/solution."""
    raw = json.dumps({
        "checker": "dsl",
        "langs": ["en"],
        "title": {"en": "Exact Big Int"},
        "example": [{
            "answer": "1/3002399751580331",
            "given": {"a": 1, "b": 2, "d": 9007199254740991},
            "check": "(given.a + given.b) / given.d",
            "text": {"en": "Add {given.a}/{given.d} and {given.b}/{given.d}."},
            "steps": {"en": ["Add numerators: 1 + 2 = 3 over {given.d}.", "Simplify 3/{given.d} to {}."]},
        }],
        "problem": [{
            "id": "big",
            "level": "practice",
            "form": "direct",
            "answer": "1/3002399751580331",
            "given": {"a": 1, "b": 2, "d": 9007199254740991},
            "check": "(given.a + given.b) / given.d",
            "text": {"en": "Add {given.a}/{given.d} and {given.b}/{given.d}."},
            "hints": {"en": ["Keep denominator {given.d}.", "Add numerators.", "Simplify."]},
            "solution": {"en": ["3/{given.d} = {}."]},
            "work": {"en": "Add numerators and simplify."},
        }],
    }).replace("9007199254740991", "9007199254740993")
    proc = subprocess.run(
        ["node", "src/check_answers.mjs", "--page"],
        input=raw,
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    out = json.loads(proc.stdout)
    assert out["ok"] is True, out.get("said")
    worksheet = out["page"]["modes"]["en"]["worksheet"]
    key = out["page"]["modes"]["en"]["key"]
    assert "9,007,199,254,740,993" in worksheet and "9,007,199,254,740,992" not in worksheet
    assert "9,007,199,254,740,993" in key and "9,007,199,254,740,992" not in key
    assert "3002399751580331" in key


def test_typed_fractions_version_b_native_and_wasm(engine_cli, tmp_path):
    """Codex item (3): verify version B expansion for add_like_fractions across native CLI and shipped WASM."""
    p_simp = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).simplest()"
    valid_pack = {
        "checker": "dsl",
        "langs": ["en"],
        "problem": [{
            "id": "frac_v",
            "level": "practice",
            "form": "direct",
            "given": {"a": 2, "b": 1, "d": 6},
            "math": {"operation": "add_like_fractions", "left": ["a", "d"], "right": ["b", "d"], "form": "reduced", "strict": True, "proposal": p_simp},
            "version": [{"given": {"a": 2, "b": 4, "d": 8}}],
        }],
    }
    bad_b_pack = {
        **valid_pack,
        "problem": [{
            **valid_pack["problem"][0],
            "version": [{"given": {"a": 1, "b": 2, "d": 5}}],
        }],
    }
    unstrict_pack = {
        "checker": "dsl",
        "langs": ["en"],
        "problem": [{
            "id": "frac_u",
            "level": "practice",
            "form": "direct",
            "given": {"a": 2, "b": 1, "d": 6},
            "math": {"operation": "add_like_fractions", "left": ["a", "d"], "right": ["b", "d"], "form": "reduced"},
            "version": [{"given": {"a": 1, "b": 2, "d": 5}}],
        }],
    }

    wasm_out = _wasm_batch([
        ("valid", {"mode": "pack", "pack": valid_pack}),
        ("bad_b", {"mode": "pack", "pack": bad_b_pack}),
        ("unstrict", {"mode": "pack", "pack": unstrict_pack}),
    ])
    for tag, pack in (("valid", valid_pack), ("bad_b", bad_b_pack), ("unstrict", unstrict_pack)):
        p = tmp_path / f"{tag}.json"
        p.write_text(json.dumps(pack), encoding="utf-8")
        cli = json.loads(subprocess.run([str(engine_cli), "pack", str(p)], capture_output=True, text=True).stdout)
        w = wasm_out[tag]
        if tag == "bad_b":
            assert not cli["ok"] and not w["ok"], (cli, w)
            b_cli = next(r for r in cli["results"] if r["id"] == "frac_v (version B)")
            b_w = next(r for r in w["results"] if r["id"] == "frac_v (version B)")
            assert not b_cli["ok"] and not b_w["ok"], (b_cli, b_w)
        elif tag == "valid":
            assert cli["ok"] and w["ok"], (cli, w)
            b_cli = next(r for r in cli["results"] if r["id"] == "frac_v (version B)")
            b_w = next(r for r in w["results"] if r["id"] == "frac_v (version B)")
            assert b_cli["computed"] == "3/4" and b_w["computed"] == "3/4"
            assert [s["result"] for s in b_cli["derivation"]["steps"]] == ["6/8", "3/4"]
            assert [s["result"] for s in b_w["derivation"]["steps"]] == ["6/8", "3/4"]
        else:
            assert cli["ok"] and w["ok"], (cli, w)
            b_cli = next(r for r in cli["results"] if r["id"] == "frac_u (version B)")
            b_w = next(r for r in w["results"] if r["id"] == "frac_u (version B)")
            assert b_cli["computed"] == "3/5" and b_w["computed"] == "3/5"
            assert [s["result"] for s in b_cli["derivation"]["steps"]] == ["3/5"]
            assert [s["result"] for s in b_w["derivation"]["steps"]] == ["3/5"]


def test_f1_whole_and_integer_reduced_enforce_integer_response(engine_cli, tmp_path):
    """F1: generated whole and integer-valued reduced sums require an integer response across CLI and grader WASM."""
    p_simp = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\n(x + y).simplest()"
    cases = [
        ("whole_9_5_7", {"a": 9, "b": 5, "d": 7}, {"left": ["a", "d"], "right": ["b", "d"], "form": "whole", "strict": True}, p_simp, "2",
         [("2", "right"), ("14/7", "integer"), (r"\frac{14}{7}", "integer"), ("2.0", "integer"), ("200%", "integer"), ("2 0/7", "integer"), ("1 7/7", "integer"), ("3", "notYet")]),
        ("reduced_3_4_7", {"a": 3, "b": 4, "d": 7}, {"left": ["a", "d"], "right": ["b", "d"], "form": "reduced", "strict": True}, p_simp, "1",
         [("1", "right"), ("7/7", "integer"), ("1.0", "integer"), ("100%", "integer"), ("2", "notYet")]),
        ("reduced_0_0_5", {"a": 0, "b": 0, "d": 5}, {"left": ["a", "d"], "right": ["b", "d"], "form": "reduced", "strict": True}, p_simp, "0",
         [("0", "right"), ("0/5", "integer"), ("0.0", "integer"), ("1", "notYet")]),
    ]
    wasm_out = _wasm_batch([
        (name, {"mode": "fractionLesson", "task": task, "given": given, "proposal": prop, "options": {"langs": ["en", "es"]}})
        for name, given, task, prop, *_ in cases
    ])
    for name, given, task, prop, ans, checks in cases:
        res = wasm_out[name]
        assert res["ok"], (name, res)
        assert res["lesson"]["show_as"] == "integer"
        assert res["lesson"].get("response") == {"kind": "integer"}, (name, res["lesson"])
        assert res["formatted"] == ans
        cli_pack = _cli_pack(engine_cli, _frac_pack(given, {**task, "operation": "add_like_fractions", "proposal": prop}, ["en"]), tmp_path, name)
        assert cli_pack["ok"] and cli_pack["results"][0]["lesson"].get("response") == {"kind": "integer"}
        for typed, expected in checks:
            req = {"problem": res["lesson"], "typed": typed, "options": {"result": {"ok": True, "worked": cli_pack["results"][0]["worked"]}}}
            cli_g = json.loads(subprocess.run([str(engine_cli), "grade", "-"], input=json.dumps(req), capture_output=True, text=True, check=True).stdout)
            assert cli_g["grade"] == expected, (name, typed, cli_g)

    # Positive control: ordinary show_as="integer" WITHOUT response keeps existing numeric grading semantics.
    plain_int = {"answer": "2", "show_as": "integer"}
    for typed in ("2", "14/7", "2.0"):
        req = {"problem": plain_int, "typed": typed, "options": {"result": {"ok": True}}}
        cli_g = json.loads(subprocess.run([str(engine_cli), "grade", "-"], input=json.dumps(req), capture_output=True, text=True, check=True).stdout)
        assert cli_g["grade"] == "right", (typed, cli_g)

    # Schema validation controls: integer+integer ok, integer+omitted ok, integer+fraction rejected.
    import sys
    sys.path.insert(0, str(ROOT / "src"))
    try:
        import pack_file
    finally:
        sys.path.pop(0)
    assert "integer" in pack_file.schema()["response"]["kinds"]
    base_prob = {"id": "i1", "level": "practice", "form": "direct", "answer": "2", "check": "1 + 1",
                 "text": {"en": "What is 1 + 1?"}, "response": {"kind": "integer"}}
    ok_pack = {"checker": "dsl", "langs": ["en"], "problem": [{**base_prob, "show_as": "integer"}]}
    ok_omit = {"checker": "dsl", "langs": ["en"], "problem": [base_prob]}
    bad_pack = {"checker": "dsl", "langs": ["en"], "problem": [{**base_prob, "show_as": "fraction"}]}
    assert _cli_pack(engine_cli, ok_pack, tmp_path, "schema_ok")["ok"]
    assert _cli_pack(engine_cli, ok_omit, tmp_path, "schema_omit")["ok"]
    assert not _cli_pack(engine_cli, bad_pack, tmp_path, "schema_bad")["ok"]
    with pytest.raises(pack_file.PackError):
        pack_file._check_response(bad_pack["problem"][0], "i1")


def test_f2_untracked_dead_statements_rejected_and_aliases_preserved(engine_cli, tmp_path):
    """F2: untracked dead statements (filter/map/table/given/bare expr) fail strict checking; valid aliases pass."""
    given = {"a": 1, "b": 2, "d": 5, "rows": [{"n": 4}], "t": {"x": 1}}
    task_unred = _task(["a", "d"], ["b", "d"], "unreduced", strict=True)
    tail = "let x = Fraction(given.a, given.d)\nlet y = Fraction(given.b, given.d)\nx + y"

    reject_proposals = [
        ("unused_alias", tail.replace("x + y", "let unused = x\nx + y")),
        ("unused_root_alias", "let g = given\nlet unused = g\n" + tail.replace("given.", "g.")),
        ("conditional_root", "let g = if true { given } else { given }\n" + tail.replace("given.", "g.")),
        ("dead_filter", f'let z = filter(given.rows, "r", r.n == 4)\n{tail}'),
        ("dead_map", f'let z = map(given.rows, "r", r)\n{tail}'),
        ("dead_nested_table", f"let junk = given.t\n{tail}"),
        ("dead_given_alias", f"let junk = given\n{tail}"),
        ("dead_row_index", f"let junk = given.rows[0]\n{tail}"),
        ("dead_if_table", f"let junk = if true {{ given.t }} else {{ given.t }}\n{tail}"),
        ("bare_filter_stmt", f'filter(given.rows, "r", r.n == 4)\n{tail}'),
        ("bare_given_stmt", f"given\n{tail}"),
        ("bare_table_stmt", f"given.t\n{tail}"),
        ("bare_scalar_stmt", f"given.a\n{tail}"),
    ]
    accept_proposals = [
        ("alias_given", "let g = given\nlet x = Fraction(g.a, g.d)\nlet y = Fraction(g.b, g.d)\nx + y"),
        ("chained_alias_given", "let g1 = given\nlet g2 = g1\nlet x = Fraction(g2.a, g2.d)\nlet y = Fraction(g2.b, g2.d)\nx + y"),
        ("alias_scalar_and_sum", "let na = given.a\nlet nb = given.b\nlet x = Fraction(na, given.d)\nlet y = Fraction(nb, given.d)\nlet s = x + y\nlet ans = s\nans"),
    ]
    wasm_out = _wasm_batch([
        *[(n, {"mode": "fractionLesson", "task": task_unred, "given": given, "proposal": p, "options": {"langs": ["en"]}}) for n, p in reject_proposals],
        *[(n, {"mode": "fractionLesson", "task": task_unred, "given": given, "proposal": p, "options": {"langs": ["en"]}}) for n, p in accept_proposals],
    ])
    for name, prop in reject_proposals:
        cli = _cli_pack(engine_cli, _frac_pack(given, {**task_unred, "operation": "add_like_fractions", "proposal": prop}, ["en"]), tmp_path, name)
        assert not cli["ok"], (name, cli)
        assert not wasm_out[name]["ok"], (name, wasm_out[name])
    for name, prop in accept_proposals:
        cli = _cli_pack(engine_cli, _frac_pack(given, {**task_unred, "operation": "add_like_fractions", "proposal": prop}, ["en"]), tmp_path, name)
        assert cli["ok"] and wasm_out[name]["ok"], (name, cli, wasm_out[name])
        assert wasm_out[name]["formatted"] == "3/5"


def test_item4_raw_check_pack_json_preserves_64bit_given_in_lesson_text():
    """Item (4): raw checkPackJson keeps unsafe integer givens exact in lessonText (EN and ES) and fails closed on rounded JS numbers."""
    script = r'''
import { loadMathEngineWasm } from "./src/math_engine.mjs";
import { lessonText } from "./src/math_engine_wasm.mjs";
const wasm = await loadMathEngineWasm();

const rawBig = wasm.checkPackJson('{"checker":"dsl","langs":["en","es"],"problem":[{"id":"big","level":"practice","form":"direct","given":{"a":1,"b":2,"d":9007199254740993},"math":{"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"}}]}');
const bigLesson = rawBig.results[0].lesson;

const rawSafe = wasm.checkPackJson('{"checker":"dsl","langs":["en"],"problem":[{"id":"ok","level":"practice","form":"direct","given":{"a":1,"b":2,"d":6},"math":{"operation":"add_like_fractions","left":["a","d"],"right":["b","d"],"form":"reduced"}}]}');
const safeLesson = rawSafe.results[0].lesson;

let unsafeThrew = false;
try {
  lessonText({ ...bigLesson, given: { a: 1, b: 2, d: 9007199254740992 } }, "en");
} catch (err) {
  unsafeThrew = true;
}

process.stdout.write(JSON.stringify({
  ok: rawBig.ok,
  answer: bigLesson.answer,
  bigD: bigLesson.given.d,
  bigDType: typeof bigLesson.given.d,
  safeD: safeLesson.given.d,
  safeDType: typeof safeLesson.given.d,
  en: lessonText(bigLesson, "en"),
  es: lessonText(bigLesson, "es"),
  unsafeThrew,
}));
'''
    proc = subprocess.run(["node", "--input-type=module", "-e", script], cwd=str(ROOT), capture_output=True, text=True, check=True)
    out = json.loads(proc.stdout)
    assert out["ok"] is True
    assert out["answer"] == "1/3002399751580331"
    assert out["bigD"] == "9007199254740993" and out["bigDType"] == "string"
    assert out["safeD"] == 6 and out["safeDType"] == "number"
    for lang in ("en", "es"):
        assert "1/9007199254740993 + 2/9007199254740993" in out[lang]["prompt"], (lang, out[lang])
        assert "9007199254740992" not in out[lang]["prompt"], (lang, out[lang])
        assert "1/9007199254740993 + 2/9007199254740993" in out[lang]["steps"][0], (lang, out[lang])
    assert out["unsafeThrew"] is True


def test_f4_bilingual_linear_toml_respects_spanish_decimal_marks(tmp_path):
    """F4: pack_file._prepare_lessons forwards [numbers.es] decimal = ',' through build_page.py into Tier 1 HTML."""
    pack_toml = tmp_path / "linear_es.toml"
    pack_toml.write_text(
        r'''format_version = 2
checker = "dsl"
grade = 7
langs = ["en", "es"]
title = { en = "Linear Equations", es = "Ecuaciones lineales" }
example = false

[numbers.es]
decimal = ","

[[standard]]
code = "7.EE.B.4.a"
from = "Synthetic Linear Fixture"
text = "Solve linear equations in one variable."

[[problem]]
id = "lin_dec"
level = "practice"
form = "direct"

[problem.math]
operation = "isolate"
statement = "0.5x + 1.5 = 4"
''',
        encoding="utf-8",
    )
    out_src = tmp_path / "linear_src.html"
    out_bun = tmp_path / "linear_bun.html"
    for scripts_dir, out_html in ((ROOT / "src", out_src), (PLUGIN_SCRIPTS, out_bun)):
        proc = subprocess.run(
            ["python3", str(scripts_dir / "build_page.py"), str(pack_toml), "--out", str(out_html)],
            capture_output=True, text=True,
        )
        assert proc.returncode == 0, f"{scripts_dir}: {proc.stdout}\n{proc.stderr}"

    src_html = out_src.read_text(encoding="utf-8")
    assert src_html == out_bun.read_text(encoding="utf-8")
    for forbidden in ("math_engine.wasm", "math_grader.wasm", "kit-grader-wasm", "answerTyped"):
        assert forbidden not in src_html, forbidden
    assert 'class=\\"bad\\"' not in src_html and 'class=\\"kit-doubt\\"' not in src_html
    for needle in ("0.5x + 1.5 = 4", "0.5(5) + 1.5 = 4", "0{,}5x + 1{,}5 = 4", "0{,}5(5) + 1{,}5 = 4"):
        assert needle in src_html, f"missing {needle!r} in rendered linear HTML"




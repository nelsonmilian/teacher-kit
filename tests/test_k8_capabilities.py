"""Phase 5 acceptance tests for K-8 capabilities across CA, MA, and TX.

Covers all seven K-8 capability areas:
  1. K8-03 statistics (MAD, exclusive/inclusive quartiles, ties, pack-level setting, proofs)
  2. K8-04 sampling & simulation (explicit seed, bounded draws, native/WASM parity, invalid inputs)
  3. K8-05 curved measures (exact pi, radius/diameter & SA/volume traps, solid SVG labels, proofs)
  4. K8-02 financial math (exact simple/compound interest, register balance, runtime-enforced finance)
  5. K8-06 grade-8 advanced algebra (TX 2025 routes, quadratics/sequences/systems, neutral generated lessons)
  6. K8-08 bivariate data & probability (TwoWay tables, degenerate denominators, scatter plots, compound events)
  7. K8-07 practices, process standards, and Pre-K rubrics (observable criteria, no fabricated auto-grades)
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.data(
    "standards:us-ca.ccssm-2013",
    "standards:us-ma.frameworks-math-2017",
    "standards:us-tx.teks-math-2025",
)

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools" / "standard_audit"))

import build_page
import capabilities
import pack_file
import standards


def _check_wasm(pack: dict) -> dict:
    payload = json.dumps(pack)
    script = """
import { readFileSync } from "node:fs";
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const engine = await loadMathEngineWasm();
const pack = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(engine.checkPackJson(pack)));
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=payload,
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"WASM checkPackJson failed:\n{res.stderr}"
    return json.loads(res.stdout)


def _eval_expr_native(binary: Path, expr: str) -> dict:
    res = subprocess.run(
        [str(binary), "eval", expr],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"Native eval failed:\n{res.stderr}"
    return json.loads(res.stdout)


def _dsl_pack(check: str, answer: str = "0", *, quartiles: str | None = None, given: dict | None = None, show_as: str | None = None) -> dict:
    prob: dict = {
        "id": "p1",
        "level": "practice",
        "form": "direct",
        "answer": answer,
        "check": check,
        "text": {"en": "Compute the exact value."},
        "work": {"en": "Show work."},
        "hints": {"en": ["Step 1", "Step 2", "Step 3"]},
        "solution": {"en": ["Worked step.", "Result is {}."]},
    }
    if given is not None:
        prob["given"] = given
        prob["text"] = {"en": "Given " + ", ".join(f"{k}={{given.{k}}}" for k in given) + ", compute the value."}
    if show_as is not None:
        prob["show_as"] = show_as
    pack: dict = {
        "checker": "dsl",
        "langs": ["en"],
        "problem": [prob],
    }
    if quartiles is not None:
        pack["quartiles"] = quartiles
    return pack


def _eval_expr_wasm(expr: str) -> dict:
    script = """
import { readFileSync } from "node:fs";
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const engine = await loadMathEngineWasm();
const code = readFileSync(0, "utf8");
process.stdout.write(JSON.stringify(engine.evalDsl(code)));
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=expr,
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, f"WASM evalDsl failed:\n{res.stderr}"
    return json.loads(res.stdout)


# ---------------------------------------------------------------------------
# Order 1: K8-03 Statistics (quartiles convention, MAD, ties, proofs)
# ---------------------------------------------------------------------------


def test_k8_03_quartiles_convention_and_mad_certified(tmp_path):
    odd = [2, 4, 6, 8, 10, 12, 14]
    even = [2, 4, 6, 8, 10, 12]
    ties = [4, 4, 4, 8, 10, 10, 12]

    # Exclusive vs inclusive differs on odd sample: Q1/Q3 are (4,12) vs (5,11) => IQR 8 vs 6.
    exc = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="8", quartiles="exclusive", given={"xs": odd}))
    inc = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="6", quartiles="inclusive", given={"xs": odd}))
    assert exc["results"][0]["ok"], exc
    assert inc["results"][0]["ok"], inc
    assert "check_quartiles" in exc["results"][0]["certified"]
    assert "check_quartiles" in inc["results"][0]["certified"]

    # Both conventions agree on even sample: Q1=4, Q3=10 => IQR=6.
    exc_even = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="6", quartiles="exclusive", given={"xs": even}))
    inc_even = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="6", quartiles="inclusive", given={"xs": even}))
    assert exc_even["results"][0]["ok"] and inc_even["results"][0]["ok"]

    # Ties: sorted [4,4,4,8,10,10,12], exclusive Q1=4 Q3=10 IQR=6; mean=52/7, MAD exact.
    ties_iqr = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="6", quartiles="exclusive", given={"xs": ties}))
    ties_mad = _check_wasm(_dsl_pack("mad(given.xs)", answer="144/49", show_as="fraction", given={"xs": ties}))
    assert ties_iqr["results"][0]["ok"], ties_iqr
    assert ties_mad["results"][0]["ok"], ties_mad
    assert "check_mad" in ties_mad["results"][0]["certified"]

    # Invalid quartile convention refused by Python pack_file AND Rust schema.
    bad_toml = tmp_path / "bad_q.toml"
    bad_toml.write_text(
        (ROOT / "tests/fixtures/frameworks/ca/6.SP.5.c.toml")
        .read_text()
        .replace('quartiles = "exclusive"', 'quartiles = "tukey"')
    )
    with pytest.raises((ValueError, pack_file.PackError), match="quartiles"):
        pack_file.load(bad_toml)
    bad_rust = _check_wasm(_dsl_pack("Data(given.xs).iqr()", answer="8", quartiles="tukey", given={"xs": odd}))
    assert not bad_rust["ok"]

    # Built HTML records declared quartiles convention in kit-page JSON, and omits when unset.
    built_with_q = build_page.build(ROOT / "tests/fixtures/frameworks/ca/6.SP.5.c.toml")
    m = re.search(r'<script type="application/json" id="kit-page">(.*?)</script>', built_with_q, re.S)
    assert m, "kit-page JSON missing"
    page_with_q = json.loads(m.group(1))
    assert page_with_q["quartiles"] == "exclusive"

    built_without_q = build_page.build(ROOT / "tests/fixtures/frameworks/ca/7.G.6.toml")
    m2 = re.search(r'<script type="application/json" id="kit-page">(.*?)</script>', built_without_q, re.S)
    assert m2
    assert "quartiles" not in json.loads(m2.group(1))


# ---------------------------------------------------------------------------
# Order 2: K8-04 Sampling & Simulation (native == WASM, seed, bounds, inference)
# ---------------------------------------------------------------------------


def test_k8_04_seeded_sampling_native_wasm_parity_and_bounds(engine_cli):
    cli = engine_cli
    pool = [10, 20, 30, 40, 50, 60, 70, 80]

    # Exact bit-identical draw sequence across native 64-bit binary and wasm32!
    for expr in [
        f'sample({pool}, 12, 42, "with_replacement")',
        f'sample({pool}, 5, 1337, "without_replacement")',
        "simulate([1, 1, 1, 0, 0, 0, 0, 0, 0, 0], 20, 42)",
    ]:
        wasm_out = _eval_expr_wasm(expr)
        native_out = _eval_expr_native(cli, expr)
        assert wasm_out["ok"], wasm_out
        assert wasm_out["value"] == native_out["value"]

    # Distinct seeds produce distinct draw vectors; repeated seed is deterministic.
    s1 = _eval_expr_wasm("simulate([1,2,3,4,5,6], 25, 101)")
    s1_again = _eval_expr_wasm("simulate([1,2,3,4,5,6], 25, 101)")
    s2 = _eval_expr_wasm("simulate([1,2,3,4,5,6], 25, 202)")
    assert s1["ok"] and s1_again["ok"] and s2["ok"]
    assert s1["value"] == s1_again["value"]
    assert s1["value"] != s2["value"]

    # Invalid inputs refused fail-closed.
    for bad_expr in [
        "simulate([], 5, 1)",
        "simulate([1, 2], 0, 1)",
        "simulate([1, 2], 10001, 1)",
        "simulate([1, 2], 5, -1)",
        'sample([1, 2, 3], 4, 1, "without_replacement")',
        'sample([1, 2, 3], 2, 1, "bogus_mode")',
    ]:
        res = _eval_expr_wasm(bad_expr)
        assert not res["ok"], f"Expected failure for {bad_expr}, got {res}"

    # Sample vs population scaling via proved sample_inference.
    inf = _check_wasm(
        _dsl_pack(
            "sample_inference(given.k, given.n, given.pop, given.margin).pop_est",
            answer="180",
            given={"k": 15, "n": 50, "pop": 600, "margin": "0.05"},
        )
    )
    assert inf["results"][0]["ok"], inf
    assert "check_sample_inference" in inf["results"][0]["certified"]


# ---------------------------------------------------------------------------
# Order 3: K8-05 Curved Measures (exact pi, proofs, solid figures & labels)
# ---------------------------------------------------------------------------


def test_k8_05_curved_measures_proved_and_rendered():
    cases = [
        ("circle_circumference(given.r)", "12π", {"r": 6}, "check_circle_measure"),
        ("circle_area(given.d / 2)", "25π", {"d": 10}, "check_circle_measure"),
        ("cylinder_volume(given.r, given.h)", "45π", {"r": 3, "h": 5}, "check_cylinder_measure"),
        ("cylinder_surface_area(given.r, given.h)", "48π", {"r": 3, "h": 5}, "check_cylinder_measure"),
        ("cone_volume(given.r, given.h)", "15π", {"r": 3, "h": 5}, "check_cone_volume_pi"),
        ("sphere_volume(given.r)", "36π", {"r": 3}, "check_sphere_measure"),
        ("sphere_surface_area(given.r)", "36π", {"r": 3}, "check_sphere_measure"),
    ]
    for expr, ans, given, expected_checker in cases:
        out = _check_wasm(_dsl_pack(expr, answer=ans, given=given, show_as="math"))
        assert out["results"][0]["ok"], (expr, out)
        assert expected_checker in out["results"][0]["certified"], (expr, out["results"][0]["certified"])

    # Non-positive dimensions refused.
    for bad in [
        "circle_area(0)",
        "circle_circumference(-3)",
        "cylinder_volume(3, 0)",
        "cone_volume(-1, 5)",
        "sphere_volume(0)",
    ]:
        res = _eval_expr_wasm(bad)
        assert not res["ok"], f"Expected failure for {bad}, got {res}"

    # Rendered HTML includes solid SVG diagrams with labels and no Tier-1 grader/WASM.
    html = build_page.build(ROOT / "tests/fixtures/frameworks/ca/8.G.9.toml")
    assert "<svg" in html
    assert "3 cm" in html and "5 cm" in html
    assert "math_grader.wasm" not in html and "web/core.js" not in html


# ---------------------------------------------------------------------------
# Order 4: K8-02 Financial Math (exact money, rates, finance runtime-enforced)
# ---------------------------------------------------------------------------


def test_k8_02_financial_math_proved_and_runtime_enforced():
    assert "finance" not in capabilities.STANDALONE_LIBRARY
    assert len(capabilities.STANDALONE_LIBRARY) == 0

    si = _check_wasm(
        _dsl_pack(
            "simple_interest(given.p, given.r, given.t).interest",
            answer="$150.00",
            given={"p": 1000, "r": "0.05", "t": 3},
            show_as="money",
        )
    )
    assert si["results"][0]["ok"] and "check_simple_interest" in si["results"][0]["certified"]

    ci_annual = _check_wasm(
        _dsl_pack(
            "compound_interest(given.p, given.r, given.t).amount",
            answer="$1,210.00",
            given={"p": 1000, "r": "0.10", "t": 2},
            show_as="money",
        )
    )
    assert ci_annual["results"][0]["ok"] and "check_compound_interest" in ci_annual["results"][0]["certified"]

    # Quarterly compounding (4-arg form: P, r, compounds_per_year, years) + exact rounding to cents.
    ci_q = _check_wasm(
        _dsl_pack(
            "round(compound_interest(given.p, given.r, given.n, given.t).amount, known(2))",
            answer="$1,040.60",
            given={"p": 1000, "r": "0.04", "n": 4, "t": 1},
            show_as="money",
        )
    )
    assert ci_q["results"][0]["ok"] and "check_compound_interest" in ci_q["results"][0]["certified"]

    # Check register balance with exact cent certification.
    reg = _check_wasm(
        _dsl_pack(
            "money(register_balance(given.start, given.txs))",
            answer="$279.50",
            given={"start": "250.00", "txs": ["-45.00", "100.00", "-25.50"]},
            show_as="money",
        )
    )
    assert reg["results"][0]["ok"] and "check_money_cents" in reg["results"][0]["certified"]


# ---------------------------------------------------------------------------
# Order 5: K8-06 Grade-8 Advanced Algebra & Neutral Generated Lessons
# ---------------------------------------------------------------------------


def test_k8_06_tx_advanced_algebra_and_neutral_generated_lessons(tmp_path):
    # TX 2025 §111.31(d) reviewed packs all pass full standards audit including answer-box grading.
    env_prev = os.environ.get("KIT_ANSWER_BOX")
    os.environ["KIT_ANSWER_BOX"] = "1"
    try:
        tx = standards.checked_index(framework="us-tx.teks-math-2025")
    finally:
        if env_prev is None:
            os.environ.pop("KIT_ANSWER_BOX", None)
        else:
            os.environ["KIT_ANSWER_BOX"] = env_prev

    by_code = {row["code"]: row for row in tx["rows"]}
    # Linear systems and quadratic equations are Lean proof-linked; nth-term formula derivation
    # (§111.31(d)(12)(E)) is engine-checked & graded unproved (bound=[]); scatterplot construction/
    # association (§111.31(d)(4)(A)) is teacher-reviewed rubric-only.
    for code in ("§111.31(d)(5)(C)", "§111.31(d)(8)(A)"):
        row = by_code[code]
        assert row["plan"]["linked"], (code, row["plan"])
        assert row["examples"], (code, row["examples"])
    seq_row = by_code["§111.31(d)(12)(E)"]
    assert seq_row["plan"]["linked"] == [] and seq_row["links"] == []
    assert seq_row["examples"] and seq_row["assignments"]
    scatter_row = by_code["§111.31(d)(4)(A)"]
    assert scatter_row["plan"]["linked"] == [] and scatter_row["examples"] == {} and scatter_row["rubric"]

    # Generated lessons (isolate + power_roots) produce identical math regardless of CA/MA/TX/no citation.
    def _gen_pack(cite_block: str) -> dict:
        toml_text = f"""
format_version = 2
example = false
grade = 8
langs = ["en"]
{cite_block}
[title]
en = "Advanced equation check"

[[problem]]
id = "lin"
level = "practice"
form = "direct"
math = {{ operation = "isolate", statement = "3x + 2 = 5x + 6" }}

[[problem]]
id = "pow"
level = "practice"
form = "cases"
math = {{ operation = "power_roots", statement = "x^2 = 12" }}
"""
        p = tmp_path / f"gen_{abs(hash(cite_block))}.toml"
        p.write_text(toml_text)
        loaded = pack_file.load(p)
        payload = {"checker": "dsl", "langs": loaded["langs"], "problem": loaded["problem"]}
        return _check_wasm(payload)

    plain = _gen_pack("")
    tx_cite = _gen_pack('[cite]\n"us-tx.teks-math-2025" = ["§111.31(d)(8)(A)"]\n')
    ca_cite = _gen_pack('[cite]\n"us-ca.ccssm-2013" = ["8.EE.7.b"]\n')
    ma_cite = _gen_pack('[cite]\n"us-ma.frameworks-math-2017" = ["8.EE.C.7.b"]\n')
    for res in (plain, tx_cite, ca_cite, ma_cite):
        assert res["ok"], res
    for other in (tx_cite, ca_cite, ma_cite):
        assert other["results"] == plain["results"]


# ---------------------------------------------------------------------------
# Order 6: K8-08 Bivariate Data, Two-Way Tables, Scatter Plots & Compound Events
# ---------------------------------------------------------------------------


def test_k8_08_two_way_tables_degenerate_guards_and_scatter_plot():
    # Joint, marginal, row-conditional, and column-conditional frequencies execute proved check_two_way_cell.
    for expr, ans in [
        ("TwoWay([[12, 18], [28, 42]]).joint(0, 0)", "3/25"),
        ("TwoWay([[12, 18], [28, 42]]).rowCond(0, 0)", "2/5"),
        ("TwoWay([[12, 18], [28, 42]]).colCond(0, 0)", "3/10"),
        ("TwoWay([[12, 18], [28, 42]]).rowMarginal(0)", "3/10"),
        ("TwoWay([[12, 18], [28, 42]]).colMarginal(0)", "2/5"),
        ("TwoWay([[12, 18], [28, 42]]).total()", "100"),
    ]:
        out = _check_wasm(_dsl_pack(expr, answer=ans))
        assert out["results"][0]["ok"], (expr, out)
        if any(m in expr for m in (".joint(", ".rowCond(", ".colCond(")):
            assert "check_two_way_cell" in out["results"][0]["certified"]
        elif any(m in expr for m in (".rowMarginal(", ".colMarginal(")):
            assert "check_relative_freq" in out["results"][0]["certified"]

    # Degenerate tables & zero conditioning denominators MUST fail closed.
    for bad in [
        "TwoWay([]).total()",
        "TwoWay([[1, 2], [3]]).total()",
        "TwoWay([[1, -2], [3, 4]]).total()",
        "TwoWay([[0, 0], [0, 0]]).joint(0, 0)",
        "TwoWay([[0, 0], [5, 5]]).rowCond(0, 0)",
        "TwoWay([[0, 5], [0, 5]]).colCond(0, 0)",
        "TwoWay([[1, 2], [3, 4]]).joint(2, 0)",
    ]:
        res = _eval_expr_wasm(bad)
        assert not res["ok"], f"Expected failure for degenerate table {bad}, got {res}"

    # Scatter plot plane figure renders cleanly in TX §111.31(d)(4)(A) HTML.
    html = build_page.build(ROOT / "tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml")
    assert "<svg" in html
    assert "math_grader.wasm" not in html


# ---------------------------------------------------------------------------
# Order 7: K8-07 Practices, Process Standards, Pre-K & Qualitative Rubrics
# ---------------------------------------------------------------------------


def test_k8_07_practices_prek_and_qualitative_rubrics_never_fabricate_grades():
    rubric_packs = [
        (ROOT / "tests/fixtures/frameworks/ca/MP.1.toml", "us-ca.ccssm-2013", "MP.1"),
        (ROOT / "tests/fixtures/frameworks/ma/MP.3.toml", "us-ma.frameworks-math-2017", "MP.3"),
        (ROOT / "tests/fixtures/frameworks/ma/PK.CC.A.1.toml", "us-ma.frameworks-math-2017", "PK.CC.A.1"),
        (ROOT / "tests/fixtures/frameworks/tx/tx_111_26_b_1_A.toml", "us-tx.teks-math-2025", "§111.26(b)(1)(A)"),
        (ROOT / "tests/fixtures/frameworks/tx/tx_111_28_b_12_E.toml", "us-tx.teks-math-2025", "§111.28(b)(12)(E)"),
    ]
    for path, fw, code in rubric_packs:
        pack = pack_file.load(path)
        assert all(p.get("open") for p in pack["problem"]), f"{path} must contain open rubric problems only"
        assert all(p.get("look_for") for p in pack["problem"]), f"{path} must state observable look_for criteria"
        html = build_page.build(path)
        assert "math_grader.wasm" not in html
        assert "web/core.js" not in html

        idx = standards.checked_index(framework=fw)
        row = next(r for r in idx["rows"] if r["code"] == code)
        assert row["plan"]["routed"] is True
        assert row["plan"]["linked"] == []
        assert row["plan"]["review"]
        assert row["examples"] == {}

"""Independent, data-driven regression tests for standards alignment and generalization.

Design principles (framework-neutral, non-tautological):
  1. Frameworks are discovered dynamically from installed catalogs and manifests via
     `discovery.discover_frameworks()` — zero hardcoded framework tables.
  2. All checks reuse the real production validators (`dsl_ast`, `actions`, `validators`,
     `contract`, `standards`, `verification_matrix`) — zero state-specific validator
     functions, zero student-name lists, zero DSL substring allowlists.
  3. Phase 5 generalization tests verify positive and negative controls across Spanish
     translations, renamed actors, paraphrases, unfamiliar synthetic codes (`ZZ.9.X.1`),
     different numbers, all 9 problem forms, unit dimensionality, quartile conventions,
     two-way table consistency, and held-out sequence derivations.
"""

from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "tools" / "standard_audit"))

import actions as action_mod
import build_page
import contract
import discovery
import dsl_ast
import lookup
import pack_file
import standards as audit_standards
from signoffs import signed
import validators
import verification_matrix as vm

# Explicitly deferred per owner scope — quarantined honestly with zero coverage credit.
QUARANTINED_PACKS = frozenset({("us-ca.ccssm-2013", "7.SP.2")})


def _make_task(
    *,
    code: str = "ZZ.9.X.1",
    framework: str = "xx-zz.synthetic-2026",
    edition: str = "2026",
    task_id: str = "t1",
    form: str = "direct",
    prompt: str = "",
    lang: str = "en",
    open_item: bool = False,
    check: str = "",
    cross_check: str | None = None,
    trap: str | None = None,
    given: dict | None = None,
    figure: dict | None = None,
    key_figure: dict | None = None,
    unit: str | None = None,
    quartiles: str | None = None,
    answer: str | None = None,
    reject: str | None = None,
    also: tuple[str, ...] = (),
    avoid: tuple[str, ...] = (),
    look_for: list[str] | None = None,
    review_note: str = "",
) -> contract.AuthoredTask:
    return contract.AuthoredTask(
        canonical_id=discovery.canonical_id(framework, edition, code, task_id),
        framework=framework,
        edition=edition,
        code=code,
        task_id=task_id,
        subpart_id=None,
        source_kind="pack",
        source_ref=f"{code}.toml",
        form=form,
        open=open_item,
        langs=(lang,),
        prompts={lang: prompt},
        work={lang: ["Show your mathematical reasoning clearly."]},
        hints={lang: ["Check each step against the given information."]},
        look_for={lang: look_for or ["Justifies the answer completely with accurate evidence."]},
        solution={},
        given=dict(given or {}),
        figure=figure,
        key_figure=key_figure,
        unit=unit,
        show_as=None,
        response=None,
        quartiles=quartiles,
        choices=None,
        check=check,
        cross_check=cross_check,
        trap=trap,
        answer=answer,
        reject=reject,
        also=also,
        avoid=avoid,
        review_note=review_note,
        representation=("text",),
        input_origins={},
        assessment_method="rubric" if open_item else "auto_checked",
    )


def _eval_pack_wasm(pack: dict) -> dict:
    script = """
import { readFileSync } from "node:fs";
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const engine = await loadMathEngineWasm();
const pack = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(engine.checkPackJson(pack)));
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        input=json.dumps(pack),
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout)


def _copy_framework_root(tmp_path: Path, fw: str) -> Path:
    """Create an isolated data root for any discovered framework without monkeypatching."""
    lay = discovery.resolve(fw)
    root = tmp_path / f"root_{fw.replace('.', '_')}"
    shutil.copytree(ROOT / "reference/standards", root / "reference/standards")
    fw_dir = root / "tools/standard_audit/frameworks"
    fw_dir.mkdir(parents=True, exist_ok=True)
    for src in (lay.manifest_path, lay.routes_path, lay.review_path, lay.attestations_path):
        if src and src.is_file():
            rel = src.relative_to(ROOT)
            dst = root / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
    if lay.packs_dir.is_dir():
        dst_packs = root / lay.packs_dir.relative_to(ROOT)
        shutil.copytree(lay.packs_dir, dst_packs)
    if lay.verification_dir.is_dir():
        dst_ver = root / lay.verification_dir.relative_to(ROOT)
        shutil.copytree(lay.verification_dir, dst_ver)
    if lay.applicability_dir.is_dir():
        dst_na = root / lay.applicability_dir.relative_to(ROOT)
        shutil.copytree(lay.applicability_dir, dst_na)
    return root


# ---------------------------------------------------------------------------
# 1. Data-Driven Discovery & Shared Production Validator Regression Checks
# ---------------------------------------------------------------------------


def test_no_header_codes_or_unearned_credit_across_all_discovered_frameworks():
    layouts = discovery.discover_frameworks()
    assert len(layouts) >= 5, [lay.framework for lay in layouts]

    # FL Early Learning carries 23 landed rubric-only packs with zero automated/proof/human credit.
    fl_el = audit_standards.checked_index(framework="us-fl.early-learning-math-2017")
    s_el = audit_standards.status_summary(fl_el)
    assert s_el["routed"] == 23 and s_el["supported"] == 20 and s_el["planned"] == 0
    assert s_el["reviewed"] == 23 and s_el["demonstrated"] == 23 and s_el["rubric_only"] == 23
    assert s_el["executed"] == 0 and s_el["graded"] == 0 and s_el["proof_linked"] == 0
    assert s_el["quarantined"] == 0 and s_el["automated_reviewed"] == 0
    assert s_el["human_reviewed"] == len(signed(fl_el)) and s_el["pending_human_review"] == 23 - len(signed(fl_el))
    assert s_el["problem_form_verified"] == 23

    for lay in layouts:
        book = lookup.catalog(lay.framework, lay.standards_dir)
        entries = book.by_code
        idx = audit_standards.build(lay.framework)
        for row in idx["rows"]:
            code = row["code"]
            assert code in entries, f"{lay.framework}: unknown code {code}"
            plan = row["plan"]
            if plan.get("targets") or plan.get("routed") or row.get("reviewed"):
                assert not validators.is_header_code(entries, code), (
                    f"{lay.framework}: {code} is a non-leaf header ({entries[code]['text']!r})"
                )
            if entries[code]["kind"] == "practice":
                assert not plan.get("targets"), f"{lay.framework} practice {code} must not claim automated targets"
        if lay.verification_dir.is_dir() and lay.verification_files():
            for vrow in vm.load_cases(lay.verification_dir, set(entries)):
                assert not validators.is_header_code(entries, vrow["code"]), (
                    f"{lay.framework}: matrix code {vrow['code']} is a non-leaf header"
                )


def test_all_discovered_framework_matrix_rows_pass_shared_validators():
    failures: list[str] = []
    for lay in discovery.discover_frameworks():
        if not lay.verification_files():
            continue
        book = lookup.catalog(lay.framework, lay.standards_dir)
        built = audit_standards.build(lay.framework)
        rows_by_code = {r["code"]: r for r in built["rows"]}
        review_map = contract.load_framework_review(lay, book.by_code)
        cases = vm.load_cases(lay.verification_dir, set(book.by_code))
        for case in cases:
            code = case["code"]
            task = contract.task_from_matrix_case(framework=lay.framework, edition=lay.edition, case=case)
            _, diags = validators.validate_matrix_case(
                task,
                catalog_entries=book.by_code,
                caps_registry=built["capabilities"],
                route_row=rows_by_code[code]["plan"],
                review_rec=review_map.get(code),
            )
            for d in diags:
                failures.append(f"{lay.framework} {case['source']} ({code}) [{d.code}]: {d.message}")
    assert not failures, "\n".join(failures)


def test_all_discovered_framework_packs_pass_checked_index_and_quarantine_contract():
    summaries: dict[str, dict] = {}
    for lay in discovery.discover_frameworks():
        idx = audit_standards.checked_index(framework=lay.framework)
        summaries[lay.framework] = audit_standards.status_summary(idx)
        for row in idx["rows"]:
            if (lay.framework, row["code"]) in QUARANTINED_PACKS:
                assert row["evidence_kind"] == "quarantined"
                assert not row.get("demonstrated") and not row.get("assignments") and not row.get("exercised_proofs")
            elif row.get("demonstrated") and row.get("evidence_kind") != "lesson":
                assert row.get("problem_form_verified") is True, f"{lay.framework} {row['code']} failed problem-form verification"
                assert row["attestation"]["stale"] == 0, f"{lay.framework} {row['code']} has stale attestation"

    # Strong fixture regression assertions on installed frameworks.
    ca = summaries["us-ca.ccssm-2013"]
    assert ca["quarantined"] == 1 and ca["demonstrated"] == 13, ca
    ma = summaries["us-ma.frameworks-math-2017"]
    assert ma["demonstrated"] == 10 and ma["quarantined"] == 0, ma
    tx = summaries["us-tx.teks-math-2025"]
    assert tx["demonstrated"] == 18 and tx["checked_unproved"] == 2 and tx["rubric_only"] == 3, tx
    fl = summaries[lookup.FLORIDA]
    assert fl["entries"] == 635 and fl["reviewed"] == 454 and fl["unreviewed"] == 181, fl
    assert fl["demonstrated"] == 454 and fl["planned"] == 181, fl
    assert fl["executed"] == 394 and fl["proof_linked"] == 394 and fl["checked_unproved"] == 0 and fl["rubric_only"] == 60, fl
    assert fl["text_on_pages"] is True


def test_evidence_dimensions_separated_in_both_answer_box_modes(monkeypatch):
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    tx0 = audit_standards.checked_index(framework="us-tx.teks-math-2025")
    s0 = audit_standards.status_summary(tx0)
    assert s0["graded"] == 0 and s0["executed"] == 15
    assert s0["proof_linked"] == 13 and s0["checked_unproved"] == 2 and s0["rubric_only"] == 3
    assert s0["supported"] < s0["routed"] and s0["partial"] >= 15 and s0["rubric_defined"] >= 17

    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    tx1 = audit_standards.checked_index(framework="us-tx.teks-math-2025")
    s1 = audit_standards.status_summary(tx1)
    assert s1["graded"] == 15 and s1["executed"] == 15
    assert s1["proof_linked"] == 13 and s1["checked_unproved"] == 2 and s1["rubric_only"] == 3

    seq_row = next(r for r in tx1["rows"] if r["code"] == "§111.31(d)(12)(E)")
    assert seq_row["links"] == [] and seq_row["plan"]["linked"] == []
    assert set(seq_row["assignments"]) == {"arith-formula", "geom-formula", "geom-mistake"}
    assert seq_row["per_action_evidence"]

    scatter_row = next(r for r in tx1["rows"] if r["code"] == "§111.31(d)(4)(A)")
    assert scatter_row["links"] == [] and scatter_row["examples"] == {} and "assignments" not in scatter_row
    assert set(scatter_row["criteria"]) == {"construct-scatter", "linear-vs-none", "nonlinear-mistake", "no-assoc-cases"}

    fl1 = audit_standards.checked_index(framework=lookup.FLORIDA)
    fls = audit_standards.status_summary(fl1)
    # All 394 packs (277 K-8 + 117 HS) have actual recorded positive & negative grader checks.
    assert fls["graded"] == 394 and fls["executed"] == 394 and fls["proof_linked"] == 394 and fls["human_reviewed"] == len(signed(fl1))


# ---------------------------------------------------------------------------
# 2. Phase 5 Generalization: Multilingual, Renamed Actors, Unfamiliar Codes,
#    All 9 Problem Forms, Units, Conventions, Two-Way Tables, and Sequences
# ---------------------------------------------------------------------------


def test_phase5_spanish_mistake_and_scatterplot_construction_generalize():
    # Spanish mistake: positive control passes; neutral recording verb fails.
    es_mistake_ok = _make_task(
        code="ZZ.7.E.1",
        form="mistake",
        lang="es",
        prompt="Un estudiante olvidó ordenar 12, 5, 19, 8, 4, 14 y obtuvo 13.5. Halla la mediana correcta.",
        reject="13.5",
        check="median([12,5,19,8,4,14])",
    )
    assert validators.validate_problem_form(es_mistake_ok, dsl_ast.analyze(es_mistake_ok.check)) == []

    es_mistake_bad = _make_task(
        code="ZZ.7.E.1",
        form="mistake",
        lang="es",
        prompt="Un estudiante registró 12, 5, 19, 8, 4, 14. Halla la mediana.",
        check="median([12,5,19,8,4,14])",
    )
    es_m_diags = validators.validate_problem_form(es_mistake_bad, dsl_ast.analyze(es_mistake_bad.check))
    assert any(d.code == "mistake_missing_concrete_error" for d in es_m_diags), es_m_diags

    # Spanish scatterplot construction: positive control passes; reading-only count question fails.
    raw_table = [["Horas", 1, 2, 3, 4], ["Puntaje", 55, 63, 72, 81]]
    key_fig = {"plane": [[0, 5], [40, 90]], "points": [[1, 55], [2, 63], [3, 72], [4, 81]]}
    es_scatter_ok = _make_task(
        code="ZZ.8.S.1",
        form="direct",
        lang="es",
        open_item=True,
        prompt="Construye un diagrama de dispersión con los datos de la tabla y describe la asociación observada.",
        figure={"table": raw_table, "headers": "left"},
        key_figure=key_fig,
    )
    assert validators.validate_construction(es_scatter_ok, "bivariate.construct_scatterplot") == []

    es_scatter_bad = _make_task(
        code="ZZ.8.S.1",
        form="direct",
        lang="es",
        open_item=True,
        prompt="Lee la tabla. ¿Cuántos pares ordenados aparecen en el diagrama?",
        figure={"table": raw_table, "headers": "left"},
        key_figure=key_fig,
    )
    es_s_diags = validators.validate_construction(es_scatter_bad, "bivariate.construct_scatterplot")
    assert any(d.code == "construction_missing_deliverable" for d in es_s_diags), es_s_diags


def test_phase5_all_nine_forms_with_renamed_actors_new_numbers_and_unfamiliar_code():
    positives = [
        ("direct", "Calculate the exact circumference of a circular ring with radius 9 cm.", "circle_circumference(9)", None, None),
        ("missing", "A tank has base area 32 sq m and volume 288 cu m. Find the unknown height.", "288 / 32", None, None),
        ("backwards", "After multiplying by 4 and subtracting 7, Dr. Alvarez ends at 29. Find the starting number.", "(29 + 7) / 4", None, None),
        ("compare", "Compare two savings plans on $2,500 at 6% for 3 years: how much more does compounding earn than simple interest?", "compound_interest(2500,F(6,100),3).interest - simple_interest(2500,F(6,100),3).interest", None, None),
        ("mistake", "Dr. Alvarez forgot to divide by 2 and wrote 40 as the area of a triangle with base 8 and height 5.", "triangle_area(8, 5)", "40", None),
        ("always", "A classmate insists the sum of two odd integers is always odd. Test the claim.", 'always("odd + odd is odd")', None, None),
        ("cases", "A classmate lists all outcomes of flipping a fair coin and spinning a 4-sector spinner. How many outcomes are in the sample space?", "len(SetOf(1,2,3,4,5,6,7,8))", None, None),
        ("most", "Find the maximum value among 14, 29, and 23.", "max([14, 29, 23])", None, None),
        ("pattern", "Write an explicit nth-term rule for the arithmetic sequence 7, 11, 15, 19.", "nthTerm([7, 11, 15, 19])", None, None),
    ]
    for form, prompt, dsl, reject, given in positives:
        task = _make_task(code="ZZ.9.X.1", form=form, prompt=prompt, check=dsl, reject=reject, given=given)
        diags = validators.validate_problem_form(task, dsl_ast.analyze(dsl))
        assert not diags, f"False rejection for {form}: {diags}"

    # Negative controls with VALID arithmetic — every one must fail with its exact diagnostic code.
    negatives = [
        ("missing", "Find the volume of a right prism with base area 32 and height 9.", "prism_volume(32, 9)", "missing_not_inverse"),
        ("backwards", "Find the circumference of a circle with radius 9.", "circle_circumference(9)", "backwards_not_inverse"),
        ("compare", "Compute the ending balance of $2,500 at 6% compounded annually for 3 years. Check your work.", "compound_interest(2500,F(6,100),3).amount", "compare_missing_two_operands"),
        ("mistake", "Dr. Alvarez recorded 14, 7, 19, 11, 5, 16. Compute the median.", "median([14,7,19,11,5,16])", "mistake_missing_concrete_error"),
        ("always", "Evaluate 3 + 5.", "3 + 5", "always_missing_universal_claim"),
        ("cases", "Compute the exact circumference of a circle of radius 9.", "circle_circumference(9)", "cases_missing_multiple_cases"),
        ("most", "Compute the mean of 14, 29, and 23.", "mean([14, 29, 23])", "most_missing_extremum"),
        ("pattern", "Compute the exact area of a circle of radius 9.", "circle_area(9)", "pattern_missing_sequence"),
    ]
    for form, prompt, dsl, want_code in negatives:
        task = _make_task(code="ZZ.9.X.1", form=form, prompt=prompt, check=dsl)
        diags = validators.validate_problem_form(task, dsl_ast.analyze(dsl))
        assert any(d.code == want_code for d in diags), f"Expected {want_code} for {form}, got {diags}"


def test_phase5_unit_dimensionality_stats_conventions_and_twoway_consistency():
    # Unit dimensionality (positive + negative controls).
    unit_cases = [
        ("circle.circumference", "circle_circumference(9)", "cm", "sq cm"),
        ("circle.area", "circle_area(9)", "sq m", "m"),
        ("solid.sphere_volume", "sphere_volume(4)", "cu in", "sq in"),
    ]
    for action_id, dsl, good_unit, bad_unit in unit_cases:
        t_ok = _make_task(code="ZZ.9.U.1", form="direct", prompt="Compute the measure.", check=dsl, unit=good_unit)
        assert validators.validate_units(t_ok, {action_id}, {"action": [action_id]}) == []
        t_bad = _make_task(code="ZZ.9.U.1", form="direct", prompt="Compute the measure.", check=dsl, unit=bad_unit)
        diags = validators.validate_units(t_bad, {action_id}, {"action": [action_id]})
        assert any(d.code == "unit_dimension_mismatch" for d in diags), (action_id, bad_unit, diags)

    # Statistics quartile conventions on odd datasets.
    iqr_dsl = "Data(given.v).iqr()"
    iqr_given = {"v": [3, 5, 7, 9, 11, 13, 15]}
    t_iqr_ok_field = _make_task(
        code="ZZ.6.S.1", form="direct", prompt="Find the IQR of {given.v}.",
        check=iqr_dsl, given=iqr_given, quartiles="exclusive",
    )
    assert validators.validate_stats_convention(t_iqr_ok_field, dsl_ast.analyze(iqr_dsl)) == []
    t_iqr_ok_arg = _make_task(
        code="ZZ.6.S.1", form="direct", prompt="Find the IQR of {given.v}.",
        check='Data(given.v).iqr("exclusive")', given=iqr_given,
    )
    assert validators.validate_stats_convention(t_iqr_ok_arg, dsl_ast.analyze('Data(given.v).iqr("exclusive")')) == []
    t_iqr_bad = _make_task(
        code="ZZ.6.S.1", form="direct", prompt="Find the IQR of {given.v}.",
        check=iqr_dsl, given=iqr_given,
    )
    iqr_diags = validators.validate_stats_convention(t_iqr_bad, dsl_ast.analyze(iqr_dsl))
    assert any(d.code == "ambiguous_quartile_convention" for d in iqr_diags), iqr_diags

    # Two-way table consistency (positive + negative controls).
    tw_dsl = "TwoWay([[14, 6], [10, 20]]).joint(0, 0)"
    t_tw_ok = _make_task(
        code="ZZ.8.T.1", form="direct", prompt="Find the joint relative frequency.",
        check=tw_dsl,
        figure={"table": [["", "Yes", "No"], ["Group A", 14, 6], ["Group B", 10, 20]], "headers": "both"},
    )
    assert validators.validate_twoway_consistency(t_tw_ok, dsl_ast.analyze(tw_dsl)) == []

    t_tw_bad = _make_task(
        code="ZZ.8.T.1", form="direct", prompt="Find the joint relative frequency.",
        check=tw_dsl,
        figure={"table": [["", "Yes", "No"], ["Group A", 15, 5], ["Group B", 10, 20]], "headers": "both"},
    )
    tw_diags = validators.validate_twoway_consistency(t_tw_bad, dsl_ast.analyze(tw_dsl))
    assert any(d.code == "twoway_table_mismatch" for d in tw_diags), tw_diags


def test_phase5_held_out_sequence_derivations_and_negative_controls():
    # Held-out arithmetic & geometric sequences validated through the real Rust WASM engine.
    held_out = {
        "format_version": 2,
        "checker": "dsl",
        "grade": 9,
        "langs": ["en"],
        "cite": {"us-tx.teks-math-2025": ["§111.31(d)(12)(E)"]},
        "title": {"en": "Held-out sequence derivations"},
        "problem": [
            {
                "id": "arith-held-out",
                "level": "practice",
                "form": "pattern",
                "answer": "4n + 3",
                "show_as": "math",
                "given": {"terms": [7, 11, 15, 19]},
                "check": "nthTerm(given.terms)",
                "cross_check": 'let d = given.terms[1] - given.terms[0]; given.terms[0] + d * (P("n") - 1)',
                "trap": 'let d = given.terms[1] - given.terms[0]; given.terms[0] + d * P("n")',
                "text": {"en": "Write an explicit nth-term formula for the arithmetic sequence {given.terms}."},
                "work": {"en": "Find d and simplify a1 + d(n - 1)."},
                "hints": {"en": ["d = 4", "Use a1 + d(n - 1).", "7 + 4(n - 1) = 4n + 3"]},
                "solution": {"en": ["4n + 3", "{}"]},
            },
            {
                "id": "geom-held-out",
                "level": "practice",
                "form": "pattern",
                "answer": "2 * 5^(n - 1)",
                "show_as": "math",
                "given": {"terms": [2, 10, 50, 250]},
                "check": "nthTerm(given.terms)",
                "cross_check": 'let r = given.terms[1] / given.terms[0]; given.terms[0] * pow(r, P("n") - 1)',
                "trap": 'let r = given.terms[1] / given.terms[0]; given.terms[0] * pow(r, P("n"))',
                "text": {"en": "Write an explicit nth-term formula for the geometric sequence {given.terms}."},
                "work": {"en": "Find r and write a1 * r^(n - 1)."},
                "hints": {"en": ["r = 5", "Use a1 * r^(n - 1).", "2 * 5^(n - 1)"]},
                "solution": {"en": ["2 * 5^(n - 1)", "{}"]},
            },
        ],
    }
    report = _eval_pack_wasm(pack_file.for_engine(held_out))
    assert report["ok"] is True, report
    by_id = {r["id"]: r for r in report["results"]}

    t_arith = _make_task(
        code="ZZ.9.S.1", form="pattern", prompt="Write an explicit nth-term formula for {given.terms}.",
        check="nthTerm(given.terms)", given={"terms": [7, 11, 15, 19]},
        also=("3 + 4(n - 1)",), avoid=("4n + 7",),
    )
    assert validators.validate_sequence_derivation(
        t_arith, dsl_ast.analyze(t_arith.check),
        report_prob=by_id["arith-held-out"],
        expected_action="sequence.derive_nth_term_arithmetic",
        answer_box=True,
    ) == []
    assert "sequence.derive_nth_term_arithmetic" in action_mod.derive_task_actions(
        dsl_ast.analyze(t_arith.check), worked=by_id["arith-held-out"]["worked"], given=t_arith.given
    )

    t_geom = _make_task(
        code="ZZ.9.S.1", form="pattern", prompt="Write an explicit nth-term formula for {given.terms}.",
        check="nthTerm(given.terms)", given={"terms": [2, 10, 50, 250]},
        also=("2 * 5^n / 5",), avoid=("2 * 5^n",),
    )
    assert validators.validate_sequence_derivation(
        t_geom, dsl_ast.analyze(t_geom.check),
        report_prob=by_id["geom-held-out"],
        expected_action="sequence.derive_nth_term_geometric",
        answer_box=True,
    ) == []
    assert "sequence.derive_nth_term_geometric" in action_mod.derive_task_actions(
        dsl_ast.analyze(t_geom.check), worked=by_id["geom-held-out"]["worked"], given=t_geom.given
    )

    # Negative controls: parameter-based term eval, missing alternate formula, missing off-by-one control, wrong type.
    t_param = _make_task(
        code="ZZ.9.S.1", form="direct", prompt="Find term a_6 for a0=7, d=4.",
        check="arith_seq(7, 4, 6).term",
    )
    p_diags = validators.validate_sequence_derivation(
        t_param, dsl_ast.analyze(t_param.check),
        expected_action="sequence.derive_nth_term_arithmetic",
    )
    assert any(d.code == "sequence_parameter_eval_not_derivation" for d in p_diags), p_diags

    t_no_also = _make_task(
        code="ZZ.9.S.1", form="pattern", prompt="Write an explicit nth-term formula for {given.terms}.",
        check="nthTerm(given.terms)", given={"terms": [7, 11, 15, 19]}, avoid=("4n + 7",),
    )
    assert any(
        d.code == "sequence_missing_alternate_formula"
        for d in validators.validate_sequence_derivation(
            t_no_also, dsl_ast.analyze(t_no_also.check),
            report_prob=by_id["arith-held-out"],
            expected_action="sequence.derive_nth_term_arithmetic",
            answer_box=True,
        )
    )

    t_no_neg = _make_task(
        code="ZZ.9.S.1", form="pattern", prompt="Write an explicit nth-term formula for {given.terms}.",
        check="nthTerm(given.terms)", given={"terms": [7, 11, 15, 19]}, also=("3 + 4(n - 1)",),
    )
    assert any(
        d.code == "sequence_missing_index_negative_control"
        for d in validators.validate_sequence_derivation(
            t_no_neg, dsl_ast.analyze(t_no_neg.check),
            report_prob={"worked": by_id["arith-held-out"]["worked"]},
            expected_action="sequence.derive_nth_term_arithmetic",
            answer_box=True,
        )
    )

    wrong_type = validators.validate_sequence_derivation(
        t_arith, dsl_ast.analyze(t_arith.check),
        report_prob=by_id["arith-held-out"],
        expected_action="sequence.derive_nth_term_geometric",
    )
    assert any(d.code == "sequence_not_geometric" for d in wrong_type), wrong_type


# ---------------------------------------------------------------------------
# 3. Isolated Mutation Suite (Zero Monkeypatching)
# ---------------------------------------------------------------------------


def test_isolated_mutations_catch_swapped_pack_code_sequence_eval_scatter_and_rubric(tmp_path):
    # 1. Swapped citation code inside a TX pack (isolated data root, no monkeypatch).
    tx_root = _copy_framework_root(tmp_path, "us-tx.teks-math-2025")
    quad_path = tx_root / "tests/fixtures/frameworks/tx/tx_111_31_d_8_A.toml"
    quad_path.write_text(
        quad_path.read_text(encoding="utf-8").replace("§111.31(d)(8)(A)", "§111.31(d)(5)(C)"),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="It has to cite this benchmark of us-tx.teks-math-2025 alone"):
        audit_standards.checked_index(framework="us-tx.teks-math-2025", root=tx_root)

    # Header vs leaf code via shared production validator.
    ma_entries = lookup.catalog("us-ma.frameworks-math-2017").by_code
    assert validators.is_header_code(ma_entries, "7.G.B.4")
    assert not validators.is_header_code(ma_entries, "7.G.B.4.d")

    # 2. Replacing nthTerm with arith_seq on TX §111.31(d)(12)(E) (both pack and matrix row).
    seq_root = _copy_framework_root(tmp_path / "seq", "us-tx.teks-math-2025")
    seq_pack = seq_root / "tests/fixtures/frameworks/tx/tx_111_31_d_12_E.toml"
    seq_pack.write_text(
        seq_pack.read_text(encoding="utf-8")
        .replace('answer = "3n + 2"', 'answer = "23"', 1)
        .replace("given = { terms = [5, 8, 11, 14] }", "given = { a0 = 5, d = 3, n = 6 }", 1)
        .replace("check = 'nthTerm(given.terms)'", "check = 'arith_seq(given.a0, given.d, given.n).term'", 1)
        .replace(
            'cross_check = \'let d = given.terms[1] - given.terms[0]; given.terms[0] + d * (P("n") - 1)\'',
            "cross_check = 'given.a0 + given.n * given.d'",
            1,
        )
        .replace(
            'trap = \'let d = given.terms[1] - given.terms[0]; given.terms[0] + d * P("n")\'',
            "trap = 'given.a0 + (given.n - 1) * given.d'",
            1,
        )
        .replace(
            'The first four terms of an arithmetic sequence (for n = 1, 2, 3, 4) are {given.terms}. Write an explicit formula for the nth term.',
            'An arithmetic sequence starts at a0 = {given.a0} with common difference d = {given.d}. Find term a_{given.n}.',
            1,
        ),
        encoding="utf-8",
    )
    seq_resp = seq_root / "tests/fixtures/frameworks/tx/responses.tsv"
    seq_resp_lines = []
    for line in seq_resp.read_text(encoding="utf-8").splitlines():
        if line.startswith("§111.31(d)(12)(E)\tarith-formula\t"):
            seq_resp_lines.append("§111.31(d)(12)(E)\tarith-formula\t23.0\t20¦17")
        else:
            seq_resp_lines.append(line)
    seq_resp.write_text("\n".join(seq_resp_lines) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="sequence_parameter_eval_not_derivation"):
        audit_standards.checked_index(framework="us-tx.teks-math-2025", root=seq_root)

    tx_lay = discovery.resolve("us-tx.teks-math-2025")
    tx_book = lookup.catalog("us-tx.teks-math-2025")
    tx_built = audit_standards.build("us-tx.teks-math-2025")
    tx_review = contract.load_framework_review(tx_lay, tx_book.by_code)
    tx_rows_by_code = {r["code"]: r for r in tx_built["rows"]}
    bad_seq_case = {
        "code": "§111.31(d)(12)(E)", "form": "pattern", "family": "seq",
        "prompt": "Find term a_6 of 5, 8, 11, 14.", "dsl": "arith_seq(5,3,6).term",
        "answer": "23", "reject": "20", "source": "tx:mut_seq",
    }
    _, m_diags = validators.validate_matrix_case(
        contract.task_from_matrix_case(framework="us-tx.teks-math-2025", edition=tx_lay.edition, case=bad_seq_case),
        catalog_entries=tx_book.by_code,
        caps_registry=tx_built["capabilities"],
        route_row=tx_rows_by_code["§111.31(d)(12)(E)"]["plan"],
        review_rec=tx_review["§111.31(d)(12)(E)"],
    )
    assert any(d.code == "sequence_derivation_required" for d in m_diags), m_diags

    # 3. Pre-plotted scatterplot construction and linearized curve rejected by shared validators.
    sc_root = _copy_framework_root(tmp_path / "scatter", "us-tx.teks-math-2025")
    sc_pack = sc_root / "tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml"
    sc_txt = sc_pack.read_text(encoding="utf-8")
    sc_pack.write_text(
        sc_txt.replace(
            'figure = { table = [["Hours studied", 1, 2, 3, 4, 5, 6], ["Quiz score", 52, 61, 68, 74, 83, 91]], headers = "left" }',
            'figure = { plane = [[0, 7], [40, 100]], step = [1, 10], points = [[1, 52], [2, 61], [3, 68], [4, 74]] }',
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="construction_supplied_answer"):
        audit_standards.checked_index(framework="us-tx.teks-math-2025", root=sc_root)

    nl_root = _copy_framework_root(tmp_path / "linearized", "us-tx.teks-math-2025")
    nl_pack = nl_root / "tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml"
    nl_pack.write_text(
        nl_pack.read_text(encoding="utf-8").replace(
            "points = [[1, 1], [2, 4], [3, 9], [4, 16], [5, 25]]",
            "points = [[1, 2], [2, 4], [3, 6], [4, 8], [5, 10]]",
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="bivariate_linear_mismatch"):
        audit_standards.checked_index(framework="us-tx.teks-math-2025", root=nl_root)

    # 4. Rubric-only standard misattributed as auto-graded matrix row.
    bad_rubric_case = {
        "code": "§111.31(d)(4)(A)", "form": "direct", "family": "corr",
        "prompt": "Find correlation r.", "dsl": "Data([2,4,6,8]).r([4,7,10,13])",
        "answer": "1", "reject": "0", "source": "tx:mut_rubric",
    }
    _, r_diags = validators.validate_matrix_case(
        contract.task_from_matrix_case(framework="us-tx.teks-math-2025", edition=tx_lay.edition, case=bad_rubric_case),
        catalog_entries=tx_book.by_code,
        caps_registry=tx_built["capabilities"],
        route_row=tx_rows_by_code["§111.31(d)(4)(A)"]["plan"],
        review_rec=tx_review["§111.31(d)(4)(A)"],
    )
    assert any(d.code == "rubric_only_auto_graded" for d in r_diags), r_diags


# ---------------------------------------------------------------------------
# 4. Rendered Examples, Source/Bundle Parity, and text_on_pages Licensing
# ---------------------------------------------------------------------------


def test_rendered_framework_examples_match_bundled_builder_and_respect_licensing(tmp_path):
    bundled_builder = ROOT / "plugins/teacher-kit/scripts/build_page.py"
    assert bundled_builder.is_file()

    packs = [
        ("us-tx.teks-math-2025", ROOT / "tests/fixtures/frameworks/tx/tx_111_31_d_12_E.toml"),
        ("us-tx.teks-math-2025", ROOT / "tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml"),
        ("us-ca.ccssm-2013", ROOT / "tests/fixtures/frameworks/ca/7.G.4.toml"),
        ("us-ca.ccssm-2013", ROOT / "tests/fixtures/frameworks/ca/8.SP.4.toml"),
        ("us-ma.frameworks-math-2017", ROOT / "tests/fixtures/frameworks/ma/6.SP.B.5.c.toml"),
    ]
    for fw, path in packs:
        src_html = build_page.build(path)
        out_bundled = tmp_path / f"{path.stem}.html"
        res = subprocess.run(
            [sys.executable, str(bundled_builder), str(path), "--out", str(out_bundled)],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
        assert res.returncode == 0, f"Bundled build_page failed on {path.name}:\n{res.stderr}"
        assert out_bundled.read_text(encoding="utf-8") == src_html, f"Source vs bundled HTML mismatch for {path.name}"
        assert "math_grader.wasm" not in src_html and "kit-grader-wasm" not in src_html and "web/core.js" not in src_html

        book = lookup.catalog(fw)
        if not book.text_on_pages:
            cited_codes = [c for codes in tomllib.loads(path.read_text())["cite"].values() for c in codes]
            for code in cited_codes:
                verbatim = book.by_code[code]["text"]
                if len(verbatim) > 40:
                    assert verbatim[:40] not in src_html, f"Licensed text leaked into {path.name} HTML for {fw} {code}"

    scatter_html = build_page.build(ROOT / "tests/fixtures/frameworks/tx/tx_111_31_d_4_A.toml")
    assert "<svg" in scatter_html and "<table" in scatter_html


def test_s2_and_s3_fl_pack_regressions_in_both_modes(monkeypatch):
    """S2 (MA.8.GR.1.3) and S3 (MA.8.AR.4.2): general triangle inequality + genuine system classification."""
    import os
    from tools.standard_audit import examples as audit_examples

    gr_pack_path = ROOT / "tests/fixtures/k8/MA.8.GR.1.3.toml"
    gr_pack = tomllib.loads(gr_pack_path.read_text(encoding="utf-8"))
    valid_prob = next(p for p in gr_pack["problem"] if p["id"] == "valid-triangle")
    iso_prob = next(p for p in gr_pack["problem"] if p["id"] == "isosceles-triangle")
    assert iso_prob["given"] == {"a": 5, "b": 5, "c": 8} and iso_prob["answer"] == "yes"
    imp_prob = next(p for p in gr_pack["problem"] if p["id"] == "impossible-triangle")
    assert imp_prob["given"] == {"a": 3, "b": 4, "c": 8} and imp_prob["answer"] == "no"

    # Evaluate valid-triangle's check and cross_check on scalene, isosceles, equilateral, degenerate, impossible.
    tri_cases = [
        ((5, 8, 11), "yes"),
        ((5, 5, 8), "yes"),
        ((6, 6, 6), "yes"),
        ((4, 5, 9), "no"),
        ((1, 2, 10), "no"),
    ]
    eval_js = (
        'import {loadMathEngineWasm} from "./src/math_engine.mjs";\n'
        'const wasm = await loadMathEngineWasm();\n'
        'const { check, cross, cases } = JSON.parse(process.argv[1]);\n'
        'const out = cases.map(([a, b, c]) => ({ '
        '  chk: wasm.evalDsl(check, { given: { a, b, c } }), '
        '  cross: wasm.evalDsl(cross, { given: { a, b, c } }) '
        '}));\n'
        'process.stdout.write(JSON.stringify(out));'
    )
    tri_out = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", eval_js, json.dumps({"check": valid_prob["check"], "cross": valid_prob["cross_check"], "cases": [c[0] for c in tri_cases]})],
            cwd=ROOT,
            text=True,
        )
    )
    for (sides, want), got in zip(tri_cases, tri_out, strict=True):
        assert got["chk"]["ok"] is True and got["chk"]["value"]["value"] == want, (sides, got["chk"])
        assert got["cross"]["ok"] is True and got["cross"]["value"]["value"] == want, (sides, got["cross"])

    # S3: MA.8.AR.4.2 has genuine classify-one, classify-none, classify-many prompts with no giveaway words.
    ar_pack = tomllib.loads((ROOT / "tests/fixtures/k8/MA.8.AR.4.2.toml").read_text(encoding="utf-8"))
    by_id = {p["id"]: p for p in ar_pack["problem"]}
    giveaways = ("exactly one", "different slopes", "same slope", "parallel", "same line", "coincide", "never meet")
    for pid, ans in (("classify-one", "one solution"), ("classify-none", "no solution"), ("classify-many", "infinitely many solutions")):
        prob = by_id[pid]
        assert prob["answer"] == ans
        assert prob["choices"] == ["one solution", "no solution", "infinitely many solutions"]
        text_l = prob["text"]["en"].lower()
        for phrase in giveaways:
            assert phrase not in text_l, (pid, phrase)

    # Verify both packs through inspect_pack in KIT_ANSWER_BOX=0 and KIT_ANSWER_BOX=1.
    fl_built = audit_standards.build("us-fl.best-math-2025")
    fl_rows = {r["code"]: r for r in fl_built["rows"]}
    for box_mode in ("0", "1"):
        monkeypatch.setenv("KIT_ANSWER_BOX", box_mode)
        audit_examples._reports.clear()
        for code, expected_caps in (
            ("MA.8.GR.1.3", {"check_sum", "check_relation_subst", "check_pythagoras"}),
            ("MA.8.AR.4.2", {"check_dot_eq", "check_system_2x2"}),
            ("MA.6.NSO.1.2", {"check_difference", "check_sum", "check_ordering"}),
        ):
            row = fl_rows[code]
            rev = audit_standards._load_framework_review(lookup.FLORIDA)[code]
            res = audit_examples.reports([code], framework="us-fl.best-math-2025")[code]
            assert res["report"]["ok"] is True, (code, box_mode, res["report"])
            all_cert = {c for p in res["report"]["problems"].values() for c in p.get("certified", [])}
            assert expected_caps <= all_cert, (code, box_mode, all_cert)
            if box_mode == "1":
                assert all(res["report"]["problems"][pid]["grades"]["answer"] == "right" for pid in res["report"]["problems"] if not by_id.get(pid, {}).get("open", False)) if code == "MA.8.AR.4.2" else True
                if code == "MA.8.GR.1.3":
                    assert res["report"]["problems"]["isosceles-triangle"]["grades"]["answer"] == "right"
                    assert list(res["report"]["problems"]["isosceles-triangle"]["grades"]["also"].values()) == ["right"]
                    assert all(g != "right" for g in res["report"]["problems"]["isosceles-triangle"]["grades"]["avoid"].values())
                    assert res["report"]["problems"]["impossible-triangle"]["grades"]["answer"] == "right"
                elif code == "MA.6.NSO.1.2":
                    dive = res["report"]["problems"]["dive"]["grades"]
                    assert dive["answer"] == "right"
                    assert list(dive["also"].values()) == ["right", "right"]
                    assert all(g != "right" for g in dive["avoid"].values())
                    dive_low = res["report"]["problems"]["dive-lower"]["grades"]
                    assert dive_low["answer"] == "right"
                    assert all(g != "right" for g in dive_low["avoid"].values())
                else:
                    for pid in ("classify-one", "classify-none", "classify-many"):
                        grades = res["report"]["problems"][pid]["grades"]
                        assert grades["answer"] == "right"
                        assert list(grades["also"].values()) == ["right"]
                        assert all(g != "right" for g in grades["avoid"].values())
            insp = audit_examples.inspect_pack(
                row,
                rev["bound"],
                res,
                framework="us-fl.best-math-2025",
            )
            assert insp["key_verified"] is True and insp["problem_form_verified"] is True, (code, box_mode, insp)
            if box_mode == "1":
                assert insp["graded"] is True, (code, insp)
            else:
                assert insp["graded"] is False, (code, insp)
        audit_examples._reports.clear()


def test_floridas_manifest_names_each_pack_on_disk_and_the_old_naming_switch_is_refused(tmp_path):
    """A pack left out of pack_files would not be found, and one named there with no file would be a dead entry."""
    lay = discovery.resolve(lookup.FLORIDA)
    assert lay.pack_files == {path.stem: path.name for path in lay.packs_dir.glob("*.toml")}
    assert all(lay.pack_path(code).is_file() for code in lay.pack_files)
    frameworks = tmp_path / "tools/standard_audit/frameworks"
    frameworks.mkdir(parents=True)
    raw = json.loads(lay.manifest_path.read_text(encoding="utf-8"))
    raw["legacy_direct_pack_names"] = True
    (frameworks / lay.manifest_path.name).write_text(json.dumps(raw), encoding="utf-8")
    with pytest.raises(ValueError, match="legacy_direct_pack_names"):
        discovery.resolve(lookup.FLORIDA, root=tmp_path, standards_dir=lookup.STANDARDS)


def test_fl_review_json_3a_plumbing_decisions_and_bug_fixes(tmp_path):
    """Patch 3a plumbing checks: Decisions A, C, D and both latent FL non-legacy bugs."""
    import verification_matrix as vm

    # Latent bug 1: catalog_entries(FL) populates entry_id, levels, course while preserving integer grades.
    fl_cat = audit_standards.catalog_entries(lookup.FLORIDA)
    assert len(fl_cat["benchmarks"]) == 635
    for b in fl_cat["benchmarks"]:
        assert b["entry_id"].startswith("us-fl.best-math-2025/2025/")
        assert isinstance(b["levels"], list) and b["levels"]
        assert "course" in b and isinstance(b["grade"], int)

    # Helper to write an isolated FL JSON root with manifest + review JSON + attestations skeleton.
    def _make_fl_json_root(name: str, review_obj: dict, *, manifest_extra: dict | None = None) -> Path:
        root = tmp_path / name
        fw_dir = root / "tools/standard_audit/frameworks"
        fw_dir.mkdir(parents=True)
        shutil.copytree(ROOT / "reference/standards", root / "reference/standards")
        shutil.copyfile(ROOT / "tools/standard_audit/capability_routes.tsv", root / "tools/standard_audit/capability_routes.tsv")
        shutil.copytree(ROOT / "tests/applicability", root / "tests/applicability")
        (root / "tests/verification").mkdir(parents=True)
        shutil.copytree(ROOT / "tests/fixtures/k8", root / "tests/fixtures/k8")
        manifest = {
            "schema_version": 1,
            "framework": lookup.FLORIDA,
            "edition": "2025",
            "routes": "tools/standard_audit/capability_routes.tsv",
            "review": "tools/standard_audit/frameworks/us-fl.best-math-2025.review.json",
            "attestations": "tools/standard_audit/frameworks/us-fl.best-math-2025.attestations.json",
            "packs_dir": "tests/fixtures/k8",
            "responses": "tests/fixtures/k8/responses.tsv",
            "verification_dir": "tests/verification",
            "applicability_dir": "tests/applicability",
            "pack_files": discovery.resolve(lookup.FLORIDA).pack_files,
            "require_all_routes": True,
        }
        if manifest_extra:
            manifest.update(manifest_extra)
        (fw_dir / "us-fl.best-math-2025.manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
        (fw_dir / "us-fl.best-math-2025.review.json").write_text(json.dumps(review_obj), encoding="utf-8")
        (fw_dir / "us-fl.best-math-2025.attestations.json").write_text(json.dumps({
            "schema_version": 2, "framework": lookup.FLORIDA, "edition": "2025", "decisions": {},
        }), encoding="utf-8")
        return root

    fl_book = lookup.catalog(lookup.FLORIDA)
    # Build a representative FL JSON review with proof_linked (no action_specs), rubric_only+partial, and linear pack.
    rev_src = audit_standards._load_framework_review(lookup.FLORIDA)
    sample_review = {
        "MA.K.NSO.1.1": {
            "evidence_kind": "proof_linked",
            "requires": ["|".join(g) for g in rev_src["MA.K.NSO.1.1"]["requires"]],
            "scope": rev_src["MA.K.NSO.1.1"]["scope"],
            "remaining": rev_src["MA.K.NSO.1.1"]["remaining"],
            "bound": list(rev_src["MA.K.NSO.1.1"]["bound"]),
            "examples": dict(rev_src["MA.K.NSO.1.1"]["examples"]),
            "rubric": dict(rev_src["MA.K.NSO.1.1"]["rubric"]),
        },
        "MA.912.GR.1.1": {
            "evidence_kind": "rubric_only",
            "coverage": "partial",
            "requires": ["|".join(g) for g in rev_src["MA.912.GR.1.1"]["requires"]],
            "scope": rev_src["MA.912.GR.1.1"]["scope"],
            "remaining": rev_src["MA.912.GR.1.1"]["remaining"],
            "bound": [],
            "examples": {},
            "rubric": dict(rev_src["MA.912.GR.1.1"]["rubric"]),
        },
        "MA.7.AR.2.1": {
            "evidence_kind": "proof_linked",
            "requires": ["|".join(g) for g in rev_src["MA.7.AR.2.1"]["requires"]],
            "scope": rev_src["MA.7.AR.2.1"]["scope"],
            "remaining": rev_src["MA.7.AR.2.1"]["remaining"],
            "bound": list(rev_src["MA.7.AR.2.1"]["bound"]),
            "examples": dict(rev_src["MA.7.AR.2.1"]["examples"]),
            "rubric": dict(rev_src["MA.7.AR.2.1"]["rubric"]),
        },
        "MA.912.AR.2.1": {
            "evidence_kind": "planning",
            "coverage": "planning",
            "requires": ["|".join(g) for g in rev_src["MA.912.AR.2.1"]["requires"]],
            "scope": rev_src["MA.912.AR.2.1"]["scope"],
            "remaining": rev_src["MA.912.AR.2.1"]["remaining"],
            "bound": [],
            "candidate": list(rev_src["MA.912.AR.2.1"]["candidate"]),
            "examples": {},
            "rubric": {},
        },
    }
    fl_root = _make_fl_json_root("fl_ok", sample_review)
    fl_lay = discovery.resolve(lookup.FLORIDA, root=fl_root, standards_dir=lookup.STANDARDS)
    loaded = contract.load_framework_review(fl_lay, fl_book.by_code)
    assert loaded["MA.912.GR.1.1"]["coverage"] == "partial"
    assert loaded["MA.7.AR.2.1"]["evidence_kind"] == "proof_linked"
    assert "extra" not in loaded["MA.7.AR.2.1"]

    # Latent bug 1 + proof_linked linear pack end-to-end: FL JSON builds, checks packs, and passes matrix cleanly!
    idx = audit_standards.checked_index(framework=lookup.FLORIDA, root=fl_root, standards_dir=lookup.STANDARDS)
    by_code = {r["code"]: r for r in idx["rows"]}
    assert by_code["MA.K.NSO.1.1"]["reviewed"] is True and by_code["MA.K.NSO.1.1"]["demonstrated"] is True
    assert by_code["MA.912.GR.1.1"]["reviewed"] is True and by_code["MA.912.GR.1.1"]["coverage"] == "partial"
    assert by_code["MA.7.AR.2.1"]["reviewed"] is True and by_code["MA.7.AR.2.1"]["evidence_kind"] == "proof_linked"
    assert by_code["MA.7.AR.2.1"]["exercised_proofs"]
    assert by_code["MA.912.AR.2.1"]["reviewed"] is False and by_code["MA.912.AR.2.1"]["demonstrated"] is False
    # Latent bug 2: verification_matrix.build succeeds with FL JSON review against 635-row routes (not 1,126).
    m = vm.build(lookup.FLORIDA, root=fl_root, standards_dir=lookup.STANDARDS)
    assert len(m["rows"]) == 635 and m["notApplicable"] == []
    assert not list(vm.mismatches(m)) and not list(vm.case_failures(m["cases"], m["controls"], answer_box=m["answerBox"]))

    # Decision C negative controls: rubric_only refuses "full", "planning", and "quarantined".
    for bad_cov in ("full", "planning", "quarantined"):
        bad_c = {**sample_review, "MA.912.GR.1.1": {**sample_review["MA.912.GR.1.1"], "coverage": bad_cov}}
        bad_root = _make_fl_json_root(f"fl_cov_{bad_cov}", bad_c)
        bad_lay = discovery.resolve(lookup.FLORIDA, root=bad_root, standards_dir=lookup.STANDARDS)
        with pytest.raises(ValueError, match="conflicts with coverage"):
            contract.load_framework_review(bad_lay, fl_book.by_code)

    # Decision A negative controls: invalid action_specs on FL is still refused; missing action_specs on CA is still refused.
    bad_spec = {**sample_review, "MA.K.NSO.1.1": {**sample_review["MA.K.NSO.1.1"], "action_specs": {"count the objects": {"action": "not.a.real.action"}}}}
    bad_spec_root = _make_fl_json_root("fl_bad_spec", bad_spec)
    with pytest.raises(ValueError, match="unknown canonical action"):
        contract.load_framework_review(discovery.resolve(lookup.FLORIDA, root=bad_spec_root, standards_dir=lookup.STANDARDS), fl_book.by_code)

    ca_root = _copy_framework_root(tmp_path / "ca_missing_spec", "us-ca.ccssm-2013")
    ca_rev_path = ca_root / "tools/standard_audit/frameworks/us-ca.ccssm-2013.review.json"
    ca_rev = json.loads(ca_rev_path.read_text(encoding="utf-8"))
    ca_rev["7.G.4"]["action_specs"].pop("find circumference")
    ca_rev_path.write_text(json.dumps(ca_rev), encoding="utf-8")
    ca_lay = discovery.resolve("us-ca.ccssm-2013", root=ca_root, standards_dir=lookup.STANDARDS)
    with pytest.raises(ValueError, match="missing canonical action_specs"):
        contract.load_framework_review(ca_lay, lookup.catalog("us-ca.ccssm-2013").by_code)

    # Legacy lesson path is fully removed: evidence_kind='lesson', 'lesson' field, 'extra' field, and
    # manifest 'legacy_lesson_fixtures' are all refused cleanly.
    bad_kind = {**sample_review, "MA.7.AR.2.1": {**sample_review["MA.7.AR.2.1"], "evidence_kind": "lesson"}}
    bad_kind_root = _make_fl_json_root("fl_bad_kind", bad_kind)
    with pytest.raises(ValueError, match=r"unsupported evidence_kind 'lesson'"):
        contract.load_framework_review(discovery.resolve(lookup.FLORIDA, root=bad_kind_root, standards_dir=lookup.STANDARDS), fl_book.by_code)

    bad_lesson_field = {**sample_review, "MA.7.AR.2.1": {**sample_review["MA.7.AR.2.1"], "lesson": {"relation": "inequality"}}}
    bad_lesson_field_root = _make_fl_json_root("fl_bad_lesson_field", bad_lesson_field)
    with pytest.raises(ValueError, match=r"unknown review fields.*lesson"):
        contract.load_framework_review(discovery.resolve(lookup.FLORIDA, root=bad_lesson_field_root, standards_dir=lookup.STANDARDS), fl_book.by_code)

    bad_extra = {**sample_review, "MA.K.NSO.1.1": {**sample_review["MA.K.NSO.1.1"], "extra": ["checked sum"]}}
    bad_extra_root = _make_fl_json_root("fl_bad_extra", bad_extra)
    with pytest.raises(ValueError, match=r"unknown review fields.*extra"):
        contract.load_framework_review(discovery.resolve(lookup.FLORIDA, root=bad_extra_root, standards_dir=lookup.STANDARDS), fl_book.by_code)

    bad_manifest_root = _make_fl_json_root(
        "fl_bad_manifest",
        sample_review,
        manifest_extra={"legacy_lesson_fixtures": {"MA.7.AR.2": "tests/fixtures/ma7_linear.toml"}},
    )
    with pytest.raises(ValueError, match=r"unknown.*legacy_lesson_fixtures|legacy_lesson_fixtures"):
        discovery.resolve(lookup.FLORIDA, root=bad_manifest_root, standards_dir=lookup.STANDARDS)

    bad_list = {**sample_review, "MA.K.NSO.1.1": {**sample_review["MA.K.NSO.1.1"], "examples": ["scattered"]}}
    bad_list_root = _make_fl_json_root("fl_bad_list", bad_list)
    with pytest.raises(ValueError, match="examples must be a JSON object"):
        contract.load_framework_review(discovery.resolve(lookup.FLORIDA, root=bad_list_root, standards_dir=lookup.STANDARDS), fl_book.by_code)

    ca_lesson_root = _copy_framework_root(tmp_path / "ca_lesson", "us-ca.ccssm-2013")
    ca_rev_path2 = ca_lesson_root / "tools/standard_audit/frameworks/us-ca.ccssm-2013.review.json"
    ca_rev2 = json.loads(ca_rev_path2.read_text(encoding="utf-8"))
    ca_rev2["7.G.4"]["evidence_kind"] = "lesson"
    ca_rev_path2.write_text(json.dumps(ca_rev2), encoding="utf-8")
    with pytest.raises(ValueError, match="lesson"):
        contract.load_framework_review(discovery.resolve("us-ca.ccssm-2013", root=ca_lesson_root, standards_dir=lookup.STANDARDS), lookup.catalog("us-ca.ccssm-2013").by_code)

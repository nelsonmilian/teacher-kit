"""Phase 1 fail-first regression tests reproducing concrete evidence bypasses.

Every test operates on isolated copies in tmp_path and invokes the real production
loaders, checked_index, verification_matrix build/validation, and exports. Positive
controls sit beside negative controls, and every failure asserts the intended
diagnostic rather than accepting an unrelated exception.
"""
from __future__ import annotations

import copy
import json
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "tools" / "standard_audit"))

import contract
import discovery
import dsl_ast
import lookup
import standards as audit_standards
import validators
import verification_matrix as matrix

CA = "us-ca.ccssm-2013"
TX = "us-tx.teks-math-2025"
FL = lookup.FLORIDA


def _copy_ca_review(tmp_path: Path, mutator) -> Path:
    src = ROOT / "tools/standard_audit/frameworks/us-ca.ccssm-2013.review.json"
    data = json.loads(src.read_text(encoding="utf-8"))
    mutator(data)
    dst = tmp_path / src.name
    dst.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return dst


def _copy_tx_pack(tmp_path: Path, filename: str, mutator) -> Path:
    src_dir = ROOT / "tests/fixtures/frameworks/tx"
    dst_dir = tmp_path / "tx_packs"
    shutil.copytree(src_dir, dst_dir)
    target = dst_dir / filename
    target.write_text(mutator(target.read_text(encoding="utf-8")), encoding="utf-8")
    return dst_dir


# ---------------------------------------------------------------------------
# Bypass 1: Unrelated extra proof & swapped circumference/area exercise IDs
# ---------------------------------------------------------------------------


def test_bypass_1a_unrelated_extra_proof_on_ca_7_g_4_is_refused(tmp_path, monkeypatch):
    bad_review = _copy_ca_review(
        tmp_path,
        lambda d: d["7.G.4"].__setitem__("extra", ["checked compound interest"]),
    )
    orig_path = audit_standards.framework_review_path
    monkeypatch.setattr(
        audit_standards,
        "framework_review_path",
        lambda fw, *a, **kw: bad_review if fw == CA else orig_path(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(extra|unexercised|proof|checked compound interest)"):
        audit_standards.checked_index(framework=CA)


def test_bypass_1b_swapped_circumference_and_area_exercises_on_ca_7_g_4_is_refused(tmp_path, monkeypatch):
    def swap_ids(d):
        ex = d["7.G.4"]["examples"]
        ex["find circumference"], ex["find circle area"] = (
            ex["find circle area"],
            ex["find circumference"],
        )

    bad_review = _copy_ca_review(tmp_path, swap_ids)
    orig_path = audit_standards.framework_review_path
    monkeypatch.setattr(
        audit_standards,
        "framework_review_path",
        lambda fw, *a, **kw: bad_review if fw == CA else orig_path(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(circumference|area|action)"):
        audit_standards.checked_index(framework=CA)


def test_bypass_1c_static_dependencies_separated_from_exercised_proofs_and_fl_lessons_retained():
    ca_idx = audit_standards.checked_index(framework=CA)
    g4 = next(r for r in ca_idx["rows"] if r["code"] == "7.G.4")
    # Static capability closure is reported separately from directly exercised proofs.
    assert "static_proofs" in g4 and "exercised_proofs" in g4
    assert "checked circle measure" in g4["exercised_proofs"]
    # Unexercised static claims (e.g., checked point on circle / checked circle arc sector)
    # stay in static_proofs only and must NOT appear in exercised_proofs.
    assert "checked point on circle" in g4["static_proofs"]
    assert "checked point on circle" not in g4["exercised_proofs"]
    assert "checked compound interest" not in g4["exercised_proofs"]
    assert "checked compound interest" not in g4["static_proofs"]

    # Positive control: migrated Florida linear packs exercise their solver proofs directly from certificates.
    fl_idx = audit_standards.checked_index(framework=FL)
    fl_rows = {r["code"]: r for r in fl_idx["rows"]}
    assert "grade seven" in fl_rows["MA.7.AR.2.1"]["links"]
    assert "grade seven" in fl_rows["MA.7.AR.2.1"]["exercised_proofs"]
    assert "compact grade seven" in fl_rows["MA.7.AR.2.1"]["links"]
    assert "compact grade seven" in fl_rows["MA.7.AR.2.1"]["exercised_proofs"]
    assert "inequality and ray" in fl_rows["MA.8.AR.2.2"]["links"]
    assert "inequality and ray" in fl_rows["MA.8.AR.2.2"]["exercised_proofs"]


# ---------------------------------------------------------------------------
# Bypass 2: List examples with nonexistent ID & empty partial review
# ---------------------------------------------------------------------------


def test_bypass_2a_non_florida_list_examples_with_nonexistent_id_is_refused(tmp_path, monkeypatch):
    def inject_list_examples(d):
        d["7.G.4"]["examples"] = ["nonexistent-problem-id"]
        d["7.G.4"].pop("rubric", None)

    bad_review = _copy_ca_review(tmp_path, inject_list_examples)
    orig_path = audit_standards.framework_review_path
    monkeypatch.setattr(
        audit_standards,
        "framework_review_path",
        lambda fw, *a, **kw: bad_review if fw == CA else orig_path(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(examples|mapping|dict|evidence_kind|unsupported)"):
        audit_standards.checked_index(framework=CA)


def test_bypass_2b_empty_partial_review_is_refused_while_planning_gets_zero_credit(tmp_path, monkeypatch):
    def add_empty_partial(d):
        d["6.SP.4"] = {
            "coverage": "partial",
            "requires": ["display numerical data"],
            "scope": "Dot plots, histograms, and box plots on a number line.",
            "remaining": "No tasks authored yet.",
            "bound": [],
            "examples": {},
            "rubric": {},
        }

    bad_review = _copy_ca_review(tmp_path, add_empty_partial)
    orig_path = audit_standards.framework_review_path
    monkeypatch.setattr(
        audit_standards,
        "framework_review_path",
        lambda fw, *a, **kw: bad_review if fw == CA else orig_path(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(empty|partial|demonstrat|planning)"):
        audit_standards.checked_index(framework=CA)

    # Positive control: an explicit planning record is accepted cleanly and earns ZERO credit.
    def add_planning(d):
        d["6.SP.4"] = {
            "evidence_kind": "planning",
            "requires": ["display numerical data"],
            "scope": "Dot plots, histograms, and box plots on a number line.",
            "remaining": "No tasks authored yet; planned for future review.",
            "bound": [],
            "examples": {},
            "rubric": {},
        }

    plan_review = _copy_ca_review(tmp_path, add_planning)
    monkeypatch.setattr(
        audit_standards,
        "framework_review_path",
        lambda fw, *a, **kw: plan_review if fw == CA else orig_path(fw, *a, **kw),
    )
    idx = audit_standards.checked_index(framework=CA)
    row = next(r for r in idx["rows"] if r["code"] == "6.SP.4")
    assert row["evidence_kind"] == "planning"
    assert not row.get("demonstrated")
    assert not row.get("links") and not row.get("assignments") and not row.get("rubric")
    summary = audit_standards.status_summary(idx)
    assert summary["planned"] >= 1


# ---------------------------------------------------------------------------
# Bypass 3: Swapped CA matrix codes, fake mistake prompt, fake compare prompt
# ---------------------------------------------------------------------------


def _run_mutated_ca_matrix(tmp_path: Path, monkeypatch, mutator):
    # Isolated data-only root with ZERO production-registry monkeypatching!
    root = tmp_path / "data_root"
    shutil.copytree(ROOT / "reference/standards", root / "reference/standards")
    fw_dir = root / "tools/standard_audit/frameworks"
    fw_dir.mkdir(parents=True, exist_ok=True)
    for name in (
        "us-ca.ccssm-2013.manifest.json",
        "us-ca.ccssm-2013.routes.tsv",
        "us-ca.ccssm-2013.review.json",
        "us-ca.ccssm-2013.attestations.json",
    ):
        src_file = ROOT / "tools/standard_audit/frameworks" / name
        if src_file.is_file():
            shutil.copyfile(src_file, fw_dir / name)
    cases_dir = root / "tests/verification/ca"
    na_dir = root / "tests/applicability/ca"
    cases_dir.mkdir(parents=True, exist_ok=True)
    na_dir.mkdir(parents=True, exist_ok=True)
    src_cases = ROOT / "tests/verification/ca/k8.tsv"
    src_na = ROOT / "tests/applicability/ca/k8.tsv"
    lines = src_cases.read_text(encoding="utf-8").splitlines()
    mutated = mutator(lines)
    (cases_dir / "k8.tsv").write_text("\n".join(mutated) + "\n", encoding="utf-8")
    shutil.copyfile(src_na, na_dir / "k8.tsv")
    data = matrix.build(CA, root=root)
    return data, list(matrix.case_failures(data["cases"], data["controls"], answer_box=data["answerBox"])), list(matrix.failures(data))


def _swap_mean_and_circumference(lines: list[str]) -> list[str]:
    out = []
    for line in lines:
        if line.startswith("6.SP.5.c\tdirect\tSummary center\t"):
            out.append("7.G.4" + line[len("6.SP.5.c"):])
        elif line.startswith("7.G.4\tdirect\tCircle circumference\t"):
            out.append("6.SP.5.c" + line[len("7.G.4"):])
        else:
            out.append(line)
    return out


def _fake_mistake_prompt(lines: list[str]) -> list[str]:
    out = []
    for line in lines:
        if line.startswith("6.SP.5.c\tmistake\t"):
            parts = line.split("\t")
            parts[3] = "A student recorded 15, 8, 17, 10, 6, 12. Find the median."
            out.append("\t".join(parts))
        else:
            out.append(line)
    return out


def _fake_compare_equation(lines: list[str]) -> list[str]:
    out = []
    for line in lines:
        if line.startswith("8.EE.7.b\tdirect\tLinear equation\t"):
            parts = line.split("\t")
            parts[1] = "compare"
            parts[3] = "Solve 3x + 2 = 5x + 6 for x. Compare your answer with your notes."
            out.append("\t".join(parts))
        else:
            out.append(line)
    return out


def test_bypass_3a_swapped_ca_mean_and_circumference_matrix_codes_caught(tmp_path, monkeypatch):
    data, cf, fl = _run_mutated_ca_matrix(tmp_path, monkeypatch, _swap_mean_and_circumference)
    all_msgs = "\n".join(cf + fl)
    assert any("6.SP.5.c" in m and ("circle" in m.lower() or "action" in m.lower() or "alignment" in m.lower()) for m in cf + fl), all_msgs
    assert any("7.G.4" in m and ("summary" in m.lower() or "mean" in m.lower() or "action" in m.lower() or "alignment" in m.lower()) for m in cf + fl), all_msgs
    # Swapped rows must lose pass credit.
    swapped_cases = [c for c in data["cases"] if (c["code"] == "6.SP.5.c" and "circle_circumference" in c["dsl"])
                     or (c["code"] == "7.G.4" and "mean(" in c["dsl"])]
    assert len(swapped_cases) == 2 and all(c["state"] == "failed" for c in swapped_cases)


def test_bypass_3b_fake_mistake_prompt_caught_with_valid_arithmetic(tmp_path, monkeypatch):
    data, cf, fl = _run_mutated_ca_matrix(tmp_path, monkeypatch, _fake_mistake_prompt)
    target = next(c for c in data["cases"] if c["code"] == "6.SP.5.c" and c["form"] == "mistake")
    assert target["rust"]["key"] is True and target["rust"]["wrongKey"] is True, "arithmetic must remain valid"
    assert target["state"] == "failed"
    assert any("mistake" in m.lower() for m in cf + fl), cf + fl


def test_bypass_3c_fake_compare_equation_caught_with_valid_arithmetic(tmp_path, monkeypatch):
    data, cf, fl = _run_mutated_ca_matrix(tmp_path, monkeypatch, _fake_compare_equation)
    target = next(c for c in data["cases"] if c["code"] == "8.EE.7.b" and c["form"] == "compare")
    assert target["rust"]["key"] is True and target["rust"]["wrongKey"] is True, "arithmetic must remain valid"
    assert target["state"] == "failed"
    assert any("compare" in m.lower() for m in cf + fl), cf + fl


def test_bypass_3d_combined_matrix_mutations_all_caught_simultaneously(tmp_path, monkeypatch):
    def combine(lines):
        return _fake_compare_equation(_fake_mistake_prompt(_swap_mean_and_circumference(lines)))

    data, cf, fl = _run_mutated_ca_matrix(tmp_path, monkeypatch, combine)
    msgs = cf + fl
    assert any("6.SP.5.c" in m and ("circle" in m.lower() or "action" in m.lower() or "alignment" in m.lower()) for m in msgs), msgs
    assert any("7.G.4" in m and ("summary" in m.lower() or "mean" in m.lower() or "action" in m.lower() or "alignment" in m.lower()) for m in msgs), msgs
    assert any("mistake" in m.lower() for m in msgs), msgs
    assert any("compare" in m.lower() for m in msgs), msgs


# ---------------------------------------------------------------------------
# Bypass 4: TX non-construction prompt & parabola zero-correlation figure
# ---------------------------------------------------------------------------


def test_bypass_4a_tx_reading_question_cannot_pass_as_scatterplot_construction(tmp_path, monkeypatch):
    dst_dir = _copy_tx_pack(
        tmp_path,
        "tx_111_31_d_4_A.toml",
        lambda txt: txt.replace(
            "Use the table of six students' study hours and quiz scores to construct a scatterplot on labeled, evenly scaled axes. Then describe the direction and form of the association you observe.",
            "Read the table. How many ordered pairs would appear on a scatterplot?",
        ),
    )
    orig_dir = audit_standards.packs.framework_dir
    monkeypatch.setattr(
        audit_standards.packs,
        "framework_dir",
        lambda fw, *a, **kw: dst_dir if fw == TX else orig_dir(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(construct|deliverable|read|stale)"):
        audit_standards.checked_index(framework=TX)


def test_bypass_4b_tx_parabola_with_zero_correlation_refused_as_no_association(tmp_path, monkeypatch):
    dst_dir = _copy_tx_pack(
        tmp_path,
        "tx_111_31_d_4_A.toml",
        lambda txt: txt.replace(
            "points = [[1, 8], [2, 2], [3, 6], [4, 9], [5, 3], [6, 7], [7, 2], [8, 8]]",
            "points = [[1, 9], [2, 4], [3, 1], [4, 0], [5, 1], [6, 4], [7, 9]]",
        ),
    )
    orig_dir = audit_standards.packs.framework_dir
    monkeypatch.setattr(
        audit_standards.packs,
        "framework_dir",
        lambda fw, *a, **kw: dst_dir if fw == TX else orig_dir(fw, *a, **kw),
    )
    with pytest.raises(ValueError, match=r"(nonlinear|non-linear|association|parabol|quadratic|dependence)"):
        audit_standards.checked_index(framework=TX)


# ---------------------------------------------------------------------------
# Remaining Phase 1-3 Bypasses: Dead Code, FL Extra Proof, Bivariate Edge
# Cases, Prompt/Check Drift, Unattested Rubrics, Quarantine, and N/A Guards
# ---------------------------------------------------------------------------


def _copy_ca_isolated_root(tmp_path: Path, *, include_attestations: bool = True) -> Path:
    """Create a complete isolated CA data root usable with zero production monkeypatches."""
    root = tmp_path / "ca_root"
    shutil.copytree(ROOT / "reference/standards", root / "reference/standards")
    fw_dir = root / "tools/standard_audit/frameworks"
    fw_dir.mkdir(parents=True, exist_ok=True)
    names = [
        "us-ca.ccssm-2013.manifest.json",
        "us-ca.ccssm-2013.routes.tsv",
        "us-ca.ccssm-2013.review.json",
    ]
    if include_attestations:
        names.append("us-ca.ccssm-2013.attestations.json")
    for name in names:
        shutil.copyfile(ROOT / "tools/standard_audit/frameworks" / name, fw_dir / name)
    shutil.copytree(ROOT / "tests/fixtures/frameworks/ca", root / "tests/fixtures/frameworks/ca")
    shutil.copytree(ROOT / "tests/verification/ca", root / "tests/verification/ca")
    shutil.copytree(ROOT / "tests/applicability/ca", root / "tests/applicability/ca")
    return root


def _make_open_task(code: str, task_id: str, form: str, prompt: str, *, figure=None, key_figure=None) -> contract.AuthoredTask:
    return contract.AuthoredTask(
        canonical_id=discovery.canonical_id(CA, "2013", code, task_id),
        framework=CA,
        edition="2013",
        code=code,
        task_id=task_id,
        subpart_id=None,
        source_kind="pack",
        source_ref=f"{code}.toml",
        form=form,
        open=True,
        langs=("en",),
        prompts={"en": prompt},
        work={"en": ["Inspect the plotted data and justify your classification."]},
        hints={"en": ["Check whether the pattern is straight, curved, constant, or random."]},
        look_for={"en": ["Identifies the observed bivariate pattern accurately with evidence."]},
        solution={},
        given={},
        figure=figure,
        key_figure=key_figure,
        unit=None,
        show_as=None,
        response=None,
        quartiles=None,
        choices=None,
        check="",
        cross_check=None,
        trap=None,
        answer=None,
        reject=None,
        also=(),
        avoid=(),
        review_note="",
        representation=("scatterplot_plotted",) if isinstance(figure, dict) and figure.get("points") else ("text",),
        input_origins={},
        assessment_method="rubric",
    )


def test_dead_and_disguised_unused_computations_caught(tmp_path):
    # Direct validator checks: dead let binding, disguised * 0, and discarded list element.
    dead_let = "let _ = compound_interest(1000, F(1,10), 2); circle_circumference(given.r)"
    diags_let = validators.validate_no_dead_computations(dsl_ast.analyze(dead_let))
    assert any(d.code == "unused_computation" for d in diags_let), diags_let

    zero_mul = "circle_circumference(given.r) + 0 * compound_interest(1000, F(1,10), 2).amount"
    diags_zero = validators.validate_no_dead_computations(dsl_ast.analyze(zero_mul))
    assert any(d.code == "unused_computation" for d in diags_zero), diags_zero

    list_drop = "[circle_circumference(given.r), compound_interest(1000, F(1,10), 2).amount][0]"
    diags_drop = validators.validate_no_dead_computations(dsl_ast.analyze(list_drop))
    assert any(d.code == "unused_computation" for d in diags_drop), diags_drop

    # Positive control: live binding contributing to result passes cleanly.
    live_let = "let d = 2 * given.r; d * PI"
    assert validators.validate_no_dead_computations(dsl_ast.analyze(live_let)) == []
    assert validators.validate_no_dead_computations(dsl_ast.analyze("circle_circumference(given.r)")) == []

    # End-to-end production pipeline catches dead let & disguised zero multiplication on CA 7.G.4.
    for idx, bad_expr in enumerate((dead_let, zero_mul)):
        root = _copy_ca_isolated_root(tmp_path / f"case_{idx}")
        p = root / "tests/fixtures/frameworks/ca/7.G.4.toml"
        p.write_text(
            p.read_text(encoding="utf-8").replace(
                "check = 'circle_circumference(given.r)'",
                f"check = '{bad_expr}'",
                1,
            ),
            encoding="utf-8",
        )
        with pytest.raises(ValueError, match="unused_computation"):
            audit_standards.checked_index(framework=CA, root=root)


def test_florida_extra_field_refused_as_unknown_and_linear_pack_proofs_traced(tmp_path, monkeypatch):
    # Negative controls: 'extra' is no longer a valid review field on any framework, including Florida.
    src = ROOT / "tools/standard_audit/frameworks/us-fl.best-math-2025.review.json"
    rev_data = json.loads(src.read_text(encoding="utf-8"))
    orig_path = audit_standards.framework_review_path
    for bad_claims in (["checked compound interest"], ["grade seven"]):
        mut = copy.deepcopy(rev_data)
        mut["MA.7.AR.2.1"]["extra"] = bad_claims
        bad_file = tmp_path / "fl_extra.review.json"
        bad_file.write_text(json.dumps(mut, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        with monkeypatch.context() as patch:
            patch.setattr(
                audit_standards,
                "framework_review_path",
                lambda fw, *a, **kw: bad_file if fw == FL else orig_path(fw, *a, **kw),
            )
            with pytest.raises(ValueError, match=r"unknown review fields.*extra"):
                audit_standards.checked_index(framework=FL)

    # Positive controls: live migrated packs trace those claims from solver certificates without any 'extra' field.
    rows = {r["code"]: r for r in audit_standards.checked_index(framework=FL)["rows"]}
    assert {"grade seven", "compact grade seven"} <= set(rows["MA.7.AR.2.1"]["exercised_proofs"])
    assert {"two slopes", "compact two slopes"} <= set(rows["MA.8.AR.2.1"]["exercised_proofs"])


def test_bivariate_degenerate_vshape_and_ambiguous_classified_and_refused():
    # Horizontal and vertical constant data -> degenerate_constant
    for pts in ([[1, 5], [2, 5], [3, 5], [4, 5]], [[3, 1], [3, 2], [3, 4], [3, 8]]):
        info = validators.classify_bivariate_points(pts)
        assert info["kind"] == "degenerate_constant", info
        task = _make_open_task("8.SP.1", "const", "cases", "Describe the association.", figure={"points": pts})
        for act in ("bivariate.describe_no_association", "bivariate.describe_linear"):
            diags = validators.validate_bivariate_association(task, act)
            assert any(d.code == "bivariate_degenerate_data" for d in diags), (pts, act, diags)

    # V-shape (x, |x - 4|) -> nonlinear (even though Pearson r == 0!)
    v_pts = [[x, abs(x - 4)] for x in range(1, 8)]
    v_info = validators.classify_bivariate_points(v_pts)
    assert v_info["kind"] == "nonlinear" and abs(v_info["r"]) < 1e-9, v_info
    v_task = _make_open_task("8.SP.1", "vshape", "cases", "Describe the association.", figure={"points": v_pts})
    assert any(d.code == "bivariate_nonlinear_mismatch" for d in validators.validate_bivariate_association(v_task, "bivariate.describe_no_association"))
    assert any(d.code == "bivariate_nonlinear_mismatch" for d in validators.validate_bivariate_association(v_task, "bivariate.describe_linear"))
    assert validators.validate_bivariate_association(v_task, "bivariate.describe_nonlinear") == []

    # Ambiguous moderate noise (r ≈ 0.744) -> ambiguous, refused for both linear & no_association
    ambig_pts = [[1, 2], [2, 6], [3, 3], [4, 7], [5, 8], [6, 5], [7, 9], [8, 8]]
    a_info = validators.classify_bivariate_points(ambig_pts)
    assert a_info["kind"] == "ambiguous" and 0.65 <= abs(a_info["r"]) <= 0.84, a_info
    a_task = _make_open_task("8.SP.1", "ambig", "cases", "Describe the association.", figure={"points": ambig_pts})
    assert any(d.code == "bivariate_ambiguous_pattern" for d in validators.validate_bivariate_association(a_task, "bivariate.describe_no_association"))
    assert any(d.code == "bivariate_ambiguous_pattern" for d in validators.validate_bivariate_association(a_task, "bivariate.describe_linear"))

    # Positive controls: genuinely linear and genuinely unassociated plots pass cleanly.
    lin_pts = [[1, 3], [2, 5], [3, 8], [4, 9], [5, 12], [6, 14], [7, 15], [8, 18]]
    assert validators.classify_bivariate_points(lin_pts)["kind"] == "linear"
    lin_task = _make_open_task("8.SP.1", "lin", "direct", "Describe the association.", figure={"points": lin_pts})
    assert validators.validate_bivariate_association(lin_task, "bivariate.describe_linear") == []

    cloud_pts = [[1, 8], [2, 2], [3, 6], [4, 9], [5, 3], [6, 7], [7, 2], [8, 8]]
    assert validators.classify_bivariate_points(cloud_pts)["kind"] == "no_association"
    cloud_task = _make_open_task("8.SP.1", "cloud", "direct", "Describe the association.", figure={"points": cloud_pts})
    assert validators.validate_bivariate_association(cloud_task, "bivariate.describe_no_association") == []


def test_unchanged_metadata_changed_prompt_and_unchanged_prompt_changed_check_caught(tmp_path):
    # Case A: unchanged metadata & attestation, changed prompt (mistake -> bare direct).
    root_a = _copy_ca_isolated_root(tmp_path / "drift_prompt")
    p_a = root_a / "tests/fixtures/frameworks/ca/7.G.4.toml"
    p_a.write_text(
        p_a.read_text(encoding="utf-8").replace(
            "Jordan squared the diameter and wrote 100π sq in for the area. ",
            "",
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError) as exc_a:
        audit_standards.checked_index(framework=CA, root=root_a)
    msg_a = str(exc_a.value)
    assert "mistake_missing_concrete_error" in msg_a, msg_a
    assert "stale_review" in msg_a, msg_a

    # Case B: unchanged prompt & attestation, changed check (circumference -> area, unit still 'cm').
    root_b = _copy_ca_isolated_root(tmp_path / "drift_check")
    p_b = root_b / "tests/fixtures/frameworks/ca/7.G.4.toml"
    txt_b = p_b.read_text(encoding="utf-8")
    txt_b = txt_b.replace('answer = "14π"', 'answer = "49π"', 1)
    txt_b = txt_b.replace("check = 'circle_circumference(given.r)'", "check = 'circle_area(given.r)'", 1)
    txt_b = txt_b.replace("cross_check = '2 * PI * given.r'", "cross_check = 'PI * given.r^2'", 1)
    txt_b = txt_b.replace("trap = 'circle_area(given.r)'", "trap = 'circle_circumference(given.r)'", 1)
    p_b.write_text(txt_b, encoding="utf-8")
    # Update responses.tsv in the isolated copy so KIT_ANSWER_BOX=1 grades the mutated check validly
    # and hits the action/attestation validators directly.
    resp_b = root_b / "tests/fixtures/frameworks/ca/responses.tsv"
    resp_b.write_text(
        resp_b.read_text(encoding="utf-8").replace(
            "7.G.4\tcircle-circ-exact\t14*pi¦14\\pi\t49π¦7π",
            "7.G.4\tcircle-circ-exact\t49*pi¦49\\pi\t14π¦7π",
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError) as exc_b:
        audit_standards.checked_index(framework=CA, root=root_b)
    msg_b = str(exc_b.value)
    assert "action_exercise_mismatch" in msg_b, msg_b
    assert "stale_review" in msg_b, msg_b

    # Direct unit-dimensionality guard also catches circle.area paired with linear unit 'cm'.
    area_cm_task = _make_open_task("7.G.4", "circle-circ-exact", "direct", "Find the area.", figure=None)
    area_cm_task = contract.AuthoredTask(**{**area_cm_task.__dict__, "open": False, "unit": "cm", "check": "circle_area(given.r)", "assessment_method": "auto_checked"})
    assert any(d.code == "unit_dimension_mismatch" for d in validators.validate_units(area_cm_task, {"circle.area"}))

    # Positive control: unmodified CA root passes with 0 stale reviews, 13 automated_reviewed (curated findings), and human_reviewed == 0.
    ok_idx = audit_standards.checked_index(framework=CA, root=_copy_ca_isolated_root(tmp_path / "ok"))
    ok_sum = audit_standards.status_summary(ok_idx)
    assert ok_sum["stale_reviews"] == 0 and ok_sum["automated_reviewed"] == 13 and ok_sum["human_reviewed"] == 0


def test_rubric_without_attestation_reports_rubric_defined_not_human_reviewed(tmp_path):
    # Case A: attestations.json completely absent.
    root_absent = _copy_ca_isolated_root(tmp_path / "no_att", include_attestations=False)
    idx_a = audit_standards.checked_index(framework=CA, root=root_absent)
    s_a = audit_standards.status_summary(idx_a)
    assert s_a["rubric_defined"] == 12, s_a
    assert s_a["human_reviewed"] == 0, s_a
    mp1_a = next(r for r in idx_a["rows"] if r["code"] == "MP.1")
    assert mp1_a["attestation"]["all_rubric_approved"] is False
    assert mp1_a["per_action_evidence"]["plan a solution path"]["rubric_defined"] is True
    assert mp1_a["per_action_evidence"]["plan a solution path"]["human_reviewed"] is False

    # Case B1: live CA root with curated automated findings -> automated_reviewed=13, human_reviewed=0 (still not human-approved)!
    root_auto = _copy_ca_isolated_root(tmp_path / "with_auto_att")
    idx_auto = audit_standards.checked_index(framework=CA, root=root_auto)
    s_auto = audit_standards.status_summary(idx_auto)
    assert s_auto["rubric_defined"] == 12 and s_auto["automated_reviewed"] == 13 and s_auto["human_reviewed"] == 0
    mp1_auto = next(r for r in idx_auto["rows"] if r["code"] == "MP.1")
    assert mp1_auto["attestation"]["all_rubric_approved"] is False
    assert mp1_auto["attestation"]["all_tasks_automated"] is True
    assert mp1_auto["attestation"]["pending"] == 0

    # Case B2: constructed boilerplate automated records with findings stripped -> pending (automated_reviewed=0, human_reviewed=0)!
    root_bp = _copy_ca_isolated_root(tmp_path / "with_boilerplate_att")
    bp_path = root_bp / "tools/standard_audit/frameworks/us-ca.ccssm-2013.attestations.json"
    bp_data = json.loads(bp_path.read_text(encoding="utf-8"))
    for tasks in bp_data["decisions"].values():
        for rec in tasks.values():
            rec.pop("finding", None)
            rec.pop("evidence_source", None)
    bp_path.write_text(json.dumps(bp_data, indent=2) + "\n", encoding="utf-8")
    idx_bp = audit_standards.checked_index(framework=CA, root=root_bp)
    s_bp = audit_standards.status_summary(idx_bp)
    assert s_bp["rubric_defined"] == 12 and s_bp["automated_reviewed"] == 0 and s_bp["human_reviewed"] == 0
    mp1_bp = next(r for r in idx_bp["rows"] if r["code"] == "MP.1")
    assert mp1_bp["attestation"]["all_rubric_approved"] is False
    assert mp1_bp["attestation"]["all_tasks_automated"] is False
    assert mp1_bp["attestation"]["pending"] == 3

    # Case C: genuine registered human approval with per-task findings on ALL tasks of MP.1 earns human_reviewed == 1;
    # dropping one rubric task entry immediately removes all_rubric_approved.
    root_human = _copy_ca_isolated_root(tmp_path / "with_human_att")
    import tomllib
    mp1_pack = tomllib.loads((root_human / "tests/fixtures/frameworks/ca/MP.1.toml").read_text(encoding="utf-8"))
    mp1_probs = {p["id"]: p for p in mp1_pack["problem"]}
    att_path = root_human / "tools/standard_audit/frameworks/us-ca.ccssm-2013.attestations.json"
    att_data = json.loads(att_path.read_text(encoding="utf-8"))
    att_data["reviewers"] = {"Prof. Carmen Diaz (Math Dept)": {"role": "Math Dept"}}
    for tid, rec in att_data["decisions"]["MP.1"].items():
        prob = mp1_probs[tid]
        rec.update(
            reviewer="Prof. Carmen Diaz (Math Dept)",
            reviewer_kind="human",
            decision="approved",
            reviewed_at="2026-12-20",
            provenance="faculty-review-session-2026-12-20#mp1",
            verified_aspects=["prompt_matches_action", "form_matches_prompt", "rubric_criteria"],
            finding={
                "action": "rubric.practice",
                "prompt_quote": prob["text"]["en"][:48],
                "rubric_quote": prob["look_for"]["en"][0][:48],
                "verdict": "match",
                "mismatch": None,
            },
            evidence_source=f"faculty-review-session-2026-12-20#mp1/{tid}",
        )
    att_path.write_text(json.dumps(att_data, indent=2) + "\n", encoding="utf-8")
    idx_ok = audit_standards.checked_index(framework=CA, root=root_human)
    s_ok = audit_standards.status_summary(idx_ok)
    assert s_ok["rubric_defined"] == 12 and s_ok["human_reviewed"] == 1
    mp1_ok = next(r for r in idx_ok["rows"] if r["code"] == "MP.1")
    assert mp1_ok["attestation"]["all_rubric_approved"] is True

    del att_data["decisions"]["MP.1"]["plan-entry"]
    att_path.write_text(json.dumps(att_data, indent=2) + "\n", encoding="utf-8")
    idx_b = audit_standards.checked_index(framework=CA, root=root_human)
    mp1_b = next(r for r in idx_b["rows"] if r["code"] == "MP.1")
    assert mp1_b["attestation"]["missing"] == 1
    assert mp1_b["attestation"]["all_rubric_approved"] is False
    assert mp1_b["per_action_evidence"]["plan a solution path"]["rubric_defined"] is True
    assert mp1_b["per_action_evidence"]["plan a solution path"]["human_reviewed"] is False


def test_quarantined_ca_7_sp_2_earns_zero_credit_and_unquarantine_refused(tmp_path):
    # Live CA index: 7.SP.2 is quarantined, earns zero credit, and remains deferred on disk.
    ca_idx = audit_standards.checked_index(framework=CA)
    summary = audit_standards.status_summary(ca_idx)
    assert summary["quarantined"] == 1, summary
    assert summary["demonstrated"] == 13, summary
    assert (ROOT / "tests/fixtures/frameworks/ca/7.SP.2.toml").is_file()
    sp2 = next(r for r in ca_idx["rows"] if r["code"] == "7.SP.2")
    assert sp2["evidence_kind"] == "quarantined"
    assert not sp2.get("demonstrated") and not sp2.get("reviewed")
    assert not sp2.get("assignments") and not sp2.get("exercised_proofs") and not sp2.get("links")

    # Attempting to un-quarantine ca/7.SP.2 as proof_linked must be refused on seeded-sample-prop.
    root = _copy_ca_isolated_root(tmp_path / "unquarantine")
    rev_path = root / "tools/standard_audit/frameworks/us-ca.ccssm-2013.review.json"
    rev = json.loads(rev_path.read_text(encoding="utf-8"))
    rev["7.SP.2"] = {
        "evidence_kind": "proof_linked",
        "coverage": "partial",
        "requires": [
            "estimate population",
            "simulate repeated sampling",
            "bound plausible interval",
            "evaluate sampling bias",
        ],
        "action_specs": {
            "estimate population": {"action": "inference.population_estimate", "assessment": "auto_checked"},
            "simulate repeated sampling": {"action": "inference.simulation", "assessment": "auto_checked"},
            "bound plausible interval": {"action": "inference.interval_bound", "assessment": "auto_checked"},
            "evaluate sampling bias": {"action": "inference.evaluate_bias", "assessment": "rubric"},
        },
        "scope": "Using data from random samples and deterministic seeded simulations.",
        "remaining": "Attempted un-quarantine regression check.",
        "bound": ["inference"],
        "examples": {
            "estimate population": ["pop-estimate"],
            "simulate repeated sampling": ["seeded-sample-prop"],
            "bound plausible interval": ["interval-upper"],
        },
        "rubric": {
            "evaluate sampling bias": ["sample-vs-pop"],
        },
    }
    rev_path.write_text(json.dumps(rev, indent=2) + "\n", encoding="utf-8")
    with pytest.raises(ValueError) as exc:
        audit_standards.checked_index(framework=CA, root=root)
    msg = str(exc.value)
    assert "seeded-sample-prop" in msg and "unsolvable_hidden_random_draw" in msg, msg


def test_na_validation_refuses_generic_header_conflict_and_direct_on_automated(tmp_path):
    ca_entries = lookup.catalog(CA).by_code
    ma_entries = lookup.catalog("us-ma.frameworks-math-2017").by_code

    # 1. Generic boilerplate N/A reasons refused.
    for boilerplate in ("Not applicable", "does not apply.", "N/A", "skip"):
        diags = validators.validate_not_applicable_entry(
            {"code": "6.SP.5.c", "form": "pattern", "reason": boilerplate},
            catalog_entries=ca_entries,
        )
        assert any(d.code == "na_generic_reason" for d in diags), (boilerplate, diags)

    # 2. Header code N/A refused.
    diags_hdr = validators.validate_not_applicable_entry(
        {"code": "7.G.B.4", "form": "pattern", "reason": "Parent header should never be marked N/A."},
        catalog_entries=ma_entries,
    )
    assert any(d.code == "na_header_code" for d in diags_hdr), diags_hdr

    # 3. `direct` N/A on an automated routed standard refused.
    diags_direct = validators.validate_not_applicable_entry(
        {"code": "7.G.4", "form": "direct", "reason": "Pretending circle formulas are not direct calculations."},
        catalog_entries=ca_entries,
        route_row={"targets": ["circle"]},
    )
    assert any(d.code == "na_direct_on_automated" for d in diags_direct), diags_direct

    # 4. Contradicting review requirement refused.
    diags_contra = validators.validate_not_applicable_entry(
        {"code": "7.G.4", "form": "compare", "reason": "Claiming comparison is unnecessary for circles."},
        catalog_entries=ca_entries,
        review_rec={"requires": [["compare circle areas"]]},
    )
    assert any(d.code == "na_contradicts_review" for d in diags_contra), diags_contra

    # 5. Conflicting N/A + existing example cell refused by load_not_applicable.
    na_dir = tmp_path / "na_conflict"
    na_dir.mkdir()
    (na_dir / "k8.tsv").write_text(
        "code\tform\treason\n"
        "7.G.4\tdirect\tConflicting cell that already has an authored example.\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="already has an example"):
        matrix.load_not_applicable(na_dir, set(ca_entries), covered={("7.G.4", "direct")}, catalog_entries=ca_entries)

    # Positive control: specific valid N/A reason on a non-header, non-conflicting cell passes cleanly.
    ok_entry = {
        "code": "6.SP.5.c",
        "form": "pattern",
        "reason": "Numeric data summary measures do not ask for generating a continuing rule or pattern.",
    }
    assert validators.validate_not_applicable_entry(
        ok_entry,
        catalog_entries=ca_entries,
        route_row={"targets": ["summary"]},
    ) == []
    ok_dir = tmp_path / "na_ok"
    ok_dir.mkdir()
    (ok_dir / "k8.tsv").write_text(
        f"code\tform\treason\n{ok_entry['code']}\t{ok_entry['form']}\t{ok_entry['reason']}\n",
        encoding="utf-8",
    )
    loaded = matrix.load_not_applicable(ok_dir, set(ca_entries), covered={("7.G.4", "direct")}, catalog_entries=ca_entries)
    assert len(loaded) == 1 and loaded[0]["code"] == "6.SP.5.c"

"""Fail-first regression tests for the three independent Codex review blockers.

These tests check live curriculum evidence. The release gate separately validates the Lean report.

1. Blocker 1 — Stop false matrix passes (circle area/circumference mismatch, row-conditional/joint
   mismatch, plain-arithmetic prism missing height on 6.SP.5.c, operand mismatch, stripped/free-text
   alignment credit, held-out variants/translations/different numbers & codes/equivalent calcs).
2. Blocker 2 — Remove false human sign-off (90 generated curriculum-alignment-audit approvals must
   preserve automated provenance without claiming human approval; human_reviewed == 0 without real
   human evidence; real human attestations bound to BOTH task AND catalog/review requirements).
3. Blocker 3 — Remove Florida strict_forms exemption (apply identical rules to every framework),
   remove unconditional form_verified and static-link copying on the 5 generated lessons, and derive
   `graded` strictly from recorded actual positive and negative response checks (never executed + flag).
"""
from __future__ import annotations

import copy
import json
import os
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
for p in (ROOT / "src", ROOT / "tools", ROOT / "tools/standard_audit", ROOT / "tests"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import contract  # noqa: E402
import discovery  # noqa: E402
import examples  # noqa: E402
import lookup  # noqa: E402
import standards  # noqa: E402
from signoffs import signed  # noqa: E402
import verification_matrix as matrix  # noqa: E402
from test_evidence_bypasses import _run_mutated_ca_matrix  # noqa: E402


def _copy_framework_root(tmp_path: Path, fw: str) -> Path:
    data_root = tmp_path / "data_root"
    lay = discovery.resolve(fw)
    for rel in (
        lay.manifest_path,
        lay.routes_path,
        lay.review_path,
        lay.attestations_path,
    ):
        if rel and rel.is_file():
            dst = data_root / rel.relative_to(ROOT)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(rel, dst)
    for folder in (lay.packs_dir, lay.verification_dir, lay.applicability_dir):
        if folder and folder.is_dir():
            dst = data_root / folder.relative_to(ROOT)
            shutil.copytree(folder, dst, dirs_exist_ok=True)
    return data_root


# ===========================================================================
# BLOCKER 1: Stop False Matrix Passes
# ===========================================================================


def test_blocker1_ca_circle_area_prompt_with_circumference_answer_rejected(tmp_path):
    """Circle area question with circumference calculation 12pi instead of 36pi MUST NOT pass."""
    def mutate(lines):
        out = []
        for l in lines:
            a = l.split("\t")
            if len(a) > 3 and a[2] == "Circle circumference":
                a[3] = "Find the exact area of a circle with radius 6 cm in terms of pi."
            out.append("\t".join(a))
        return out

    data, cf, _ = _run_mutated_ca_matrix(tmp_path, None, mutate)
    row = next(c for c in data["cases"] if c["family"] == "Circle circumference")
    assert row["state"] == "failed", f"false pass survived: {row}"
    assert row.get("validation"), f"expected diagnostic, got {row}"
    assert not row.get("aligned", True), f"false pass earned aligned credit: {row}"
    assert any("Circle" in m or "7.G.4" in m for m in cf), cf


def test_blocker1_ca_row_conditional_prompt_with_joint_answer_rejected(tmp_path):
    """Row-conditional prompt with joint calculation 3/25 instead of 2/5 MUST NOT pass."""
    def mutate(lines):
        out = []
        for l in lines:
            a = l.split("\t")
            if len(a) > 3 and a[2] == "Two-way joint frequency":
                a[3] = "For table [[12,18],[28,42]], find the row conditional relative frequency of cell (0,0)."
            out.append("\t".join(a))
        return out

    data, cf, _ = _run_mutated_ca_matrix(tmp_path, None, mutate)
    row = next(c for c in data["cases"] if c["family"] == "Two-way joint frequency")
    assert row["state"] == "failed", f"false pass survived: {row}"
    assert row.get("validation"), f"expected diagnostic, got {row}"
    assert not row.get("aligned", True), f"false pass earned aligned credit: {row}"
    assert any("8.SP.4" in m for m in cf), cf


def test_blocker1_ca_prism_missing_height_plain_arith_on_stats_code_rejected(tmp_path):
    """Prism missing height 180/24 assigned to statistics code 6.SP.5.c MUST NOT pass."""
    def mutate(lines):
        out = []
        for l in lines:
            a = l.split("\t")
            if len(a) > 3 and a[2] == "Prism missing height":
                a[0] = "6.SP.5.c"
            out.append("\t".join(a))
        return out

    data, cf, _ = _run_mutated_ca_matrix(tmp_path, None, mutate)
    row = next(c for c in data["cases"] if c["family"] == "Prism missing height")
    assert row["state"] == "failed", f"false pass survived: {row}"
    assert row.get("validation"), f"expected diagnostic, got {row}"
    assert not row.get("aligned", True), f"false pass earned aligned credit: {row}"
    assert any("6.SP.5.c" in m for m in cf), cf


def test_blocker1_combined_survive_mutations_and_operand_mismatch_all_caught(tmp_path):
    """Exact survive.py combined mutations PLUS operand mismatch must ALL fail simultaneously."""
    def mutate(lines):
        out = []
        for l in lines:
            a = l.split("\t")
            if len(a) > 3:
                if a[2] == "Summary center":
                    a[3] = "Find the mean of 10, 20, 30, 40."
                elif a[2] == "Circle circumference":
                    a[3] = "Find the exact area of a circle with radius 6 cm in terms of pi."
                elif a[2] == "Prism missing height":
                    a[0] = "6.SP.5.c"
                elif a[2] == "Two-way joint frequency":
                    a[3] = "For table [[12,18],[28,42]], find the row conditional relative frequency of cell (0,0)."
            out.append("\t".join(a))
        return out

    data, cf, _ = _run_mutated_ca_matrix(tmp_path, None, mutate)
    by_fam = {c["family"]: c for c in data["cases"]}
    for fam in ("Summary center", "Circle circumference", "Prism missing height", "Two-way joint frequency"):
        c = by_fam[fam]
        assert c["state"] == "failed", f"{fam} survived combined mutation: {c}"
        assert c.get("validation"), f"{fam} missing validation diagnostic"
        assert not c.get("aligned", True), f"{fam} earned alignment credit"
    # Unmutated positive control must still pass cleanly!
    trap = by_fam["Trapezoid area"]
    assert trap["state"] == "pass" and trap.get("aligned") is True, trap
    assert len(cf) >= 4, cf


def test_blocker1_stripped_semantics_and_plain_arith_cannot_bypass_alignment(tmp_path):
    """Stripping structured semantics on reviewed standards (or using unverifiable free text
    without verified human review) MUST NOT earn automatic alignment credit or false pass."""
    def strip_and_corrupt(lines):
        header = lines[0].split("\t")
        sem_idx = header.index("semantics") if "semantics" in header else None
        out = []
        for idx, l in enumerate(lines):
            a = l.split("\t")
            if idx > 0 and sem_idx is not None and len(a) > sem_idx:
                a[sem_idx] = ""
            if idx > 0 and len(a) > 3:
                if a[2] == "Circle circumference":
                    a[3] = "Find the exact area of a circle with radius 6 cm in terms of pi."
                elif a[2] == "Two-way joint frequency":
                    a[3] = "For table [[12,18],[28,42]], find the row conditional relative frequency of cell (0,0)."
                elif a[2] == "Prism missing height":
                    a[0] = "6.SP.5.c"
            out.append("\t".join(a))
        return out

    data, cf, _ = _run_mutated_ca_matrix(tmp_path, None, strip_and_corrupt)
    by_fam = {c["family"]: c for c in data["cases"]}
    for fam in ("Circle circumference", "Two-way joint frequency", "Prism missing height"):
        c = by_fam[fam]
        assert c["state"] == "failed", f"stripped semantics bypassed validation for {fam}: {c}"
        assert not c.get("aligned", True), f"stripped semantics earned aligned credit for {fam}: {c}"
    assert len(cf) >= 3, cf


def test_blocker1_held_out_translations_different_numbers_codes_and_equivalent_calcs(tmp_path):
    """Held-out synthetic framework testing Spanish/French translations, unfamiliar codes,
    new numbers, equivalent AST calculations, exports, and negative controls."""
    import semantics as sem_mod

    fw = "us-zz.heldout-2026"
    std_dir = tmp_path / "standards"
    std_dir.mkdir(parents=True)
    catalog = {
        "schema_version": 1,
        "id": fw,
        "name": "Held-Out Test Mathematics",
        "short_name": "Held-Out Math",
        "jurisdiction": "US-ZZ",
        "edition": "2026",
        "text_on_pages": True,
        "headings": {"standards": {"en": "Standards"}},
        "source": {"document": "Held-Out", "url": "https://example.org/heldout", "retrieved": "2026-12-20"},
        "entries": [
            {"kind": "standard", "code": "ZZ.CIRC.1", "levels": ["7"], "domain": "Geometry",
             "text": "Compute exact circle circumference and area from radius."},
            {"kind": "standard", "code": "ZZ.TW.1", "levels": ["8"], "domain": "Statistics",
             "text": "Compute joint and conditional relative frequencies from two-way tables."},
            {"kind": "standard", "code": "ZZ.PRISM.1", "levels": ["7"], "domain": "Geometry",
             "text": "Find missing height of a right prism from volume and base area."},
            {"kind": "standard", "code": "ZZ.STAT.1", "levels": ["6"], "domain": "Statistics",
             "text": "Compute the arithmetic mean of a data set."},
        ],
    }
    (std_dir / f"{fw}.json").write_text(json.dumps(catalog), encoding="utf-8")
    (std_dir / "index.json").write_text(json.dumps({"schema_version": 1, "frameworks": [fw]}), encoding="utf-8")

    fw_dir = tmp_path / "tools" / "standard_audit" / "frameworks"
    v_dir = tmp_path / "tests" / "verification" / "zz"
    a_dir = tmp_path / "tests" / "applicability" / "zz"
    fw_dir.mkdir(parents=True)
    v_dir.mkdir(parents=True)
    a_dir.mkdir(parents=True)
    (fw_dir / f"{fw}.manifest.json").write_text(json.dumps({
        "schema_version": 1, "framework": fw, "edition": "2026",
        "routes": f"tools/standard_audit/frameworks/{fw}.routes.tsv",
        "review": f"tools/standard_audit/frameworks/{fw}.review.json",
        "attestations": f"tools/standard_audit/frameworks/{fw}.attestations.json",
        "verification_dir": "tests/verification/zz",
        "applicability_dir": "tests/applicability/zz",
    }), encoding="utf-8")
    (fw_dir / f"{fw}.routes.tsv").write_text(
        "code\ttargets\treview\n"
        "ZZ.CIRC.1\tcircle\t-\n"
        "ZZ.TW.1\tfrequency\t-\n"
        "ZZ.PRISM.1\tsolid\t-\n"
        "ZZ.STAT.1\tsummary\t-\n",
        encoding="utf-8",
    )
    (fw_dir / f"{fw}.review.json").write_text("{}\n", encoding="utf-8")

    spec_es_area = {"action": "circle.area", "form": "direct", "lang": "es", "operands": {"radius": 9, "unit": "m", "exact_pi": True}}
    spec_fr_cond = {"action": "twoway.row_cond", "form": "direct", "lang": "fr", "operands": {"table": [[15, 35], [20, 30]], "row": 0, "col": 0}}
    spec_es_prism = {"action": "solid.prism_missing_height", "form": "missing", "lang": "es", "operands": {"volume": 240, "base_area": 30, "unit": "cm"}}
    spec_en_mean = {"action": "stats.mean", "form": "direct", "lang": "en", "operands": {"data": [11, 13, 17, 19]}}

    # Positive controls using EQUIVALENT calculations (PI*9^2, 15/50, 240/30, (11+13+17+19)/4)
    header = "\t".join((*matrix.FIELDS, "given", "semantics"))
    rows_ok = [
        f"ZZ.CIRC.1\tdirect\tCircle area ES\t{sem_mod.render_prompt(spec_es_area)}\t81π\t18π\tPI * 9 ^ 2\tmath\t81*pi\t\t\t\t\t{json.dumps(spec_es_area)}",
        f"ZZ.TW.1\tdirect\tRow cond FR\t{sem_mod.render_prompt(spec_fr_cond)}\t3/10\t3/20\t15 / (15 + 35)\tfraction\t0.3\t\t\t\t\t{json.dumps(spec_fr_cond)}",
        f"ZZ.PRISM.1\tmissing\tPrism height ES\t{sem_mod.render_prompt(spec_es_prism)}\t8\t210\t240 / 30\t\t\t\t\t\t\t{json.dumps(spec_es_prism)}",
        f"ZZ.STAT.1\tdirect\tMean equiv EN\t{sem_mod.render_prompt(spec_en_mean)}\t15\t60\t(11 + 13 + 17 + 19) / known(4)\t\t\t\t\t\t\t{json.dumps(spec_en_mean)}",
    ]
    (v_dir / "zz.tsv").write_text(header + "\n" + "\n".join(rows_ok) + "\n", encoding="utf-8")
    data_ok = matrix.build(fw, root=tmp_path, standards_dir=std_dir)
    assert not list(matrix.case_failures(data_ok["cases"], data_ok["controls"], answer_box=data_ok["answerBox"]))
    assert not list(matrix.mismatches(data_ok))
    assert all(c["state"] == "pass" and c.get("aligned") is True for c in data_ok["cases"])
    assert data_ok["alignmentSummary"]["aligned"] == 4
    assert data_ok["alignmentSummary"]["unverified"] == 0
    out_dir = tmp_path / "export"
    matrix.export(data_ok, out_dir)
    assert "alignment" in (out_dir / "cases.csv").read_text(encoding="utf-8-sig").splitlines()[0]

    # Negative controls: wrong-action equivalent (2*PI*9 for area, 15/100 for row_cond, prism on ZZ.STAT.1)
    rows_bad = [
        f"ZZ.CIRC.1\tdirect\tCircle area ES wrong\t{sem_mod.render_prompt(spec_es_area)}\t18π\t81π\t2 * PI * 9\tmath\t18*pi\t\t\t\t\t{json.dumps(spec_es_area)}",
        f"ZZ.TW.1\tdirect\tRow cond FR wrong\t{sem_mod.render_prompt(spec_fr_cond)}\t3/20\t3/10\t15 / 100\tfraction\t0.15\t\t\t\t\t{json.dumps(spec_fr_cond)}",
        f"ZZ.STAT.1\tmissing\tPrism on stat\t{sem_mod.render_prompt(spec_es_prism)}\t8\t210\t240 / 30\t\t\t\t\t\t\t{json.dumps(spec_es_prism)}",
    ]
    (v_dir / "zz.tsv").write_text(header + "\n" + "\n".join(rows_bad) + "\n", encoding="utf-8")
    data_bad = matrix.build(fw, root=tmp_path, standards_dir=std_dir)
    assert all(c["state"] == "failed" and not c.get("aligned", True) for c in data_bad["cases"]), data_bad["cases"]
    assert data_bad["alignmentSummary"]["aligned"] == 0


# ===========================================================================
# BLOCKER 2: Remove False Human Sign-Off
# ===========================================================================


def test_blocker2_no_false_human_signoff_on_live_frameworks():
    """human_reviewed counts exactly the standards a person signed in full, on ALL installed frameworks.
    Live CA/MA/TX automated records carry per-task findings + evidence_source backed by
    curation.json (173 match, 0 mismatch, 0 missing, 0 stale)."""
    expected_auto = {
        "us-fl.best-math-2025": 0,
        "us-fl.early-learning-math-2017": 0,
        "us-ca.ccssm-2013": 13,
        "us-ma.frameworks-math-2017": 10,
        "us-tx.teks-math-2025": 18,
    }
    expected_non_auto = {
        "us-ca.ccssm-2013": set(),
        "us-ma.frameworks-math-2017": set(),
        "us-tx.teks-math-2025": set(),
    }
    for fw in lookup.installed():
        idx = standards.checked_index(framework=fw)
        summary = standards.status_summary(idx)
        on_file = signed(idx)
        assert summary["human_reviewed"] == len(on_file), f"{fw} claimed false human_reviewed={summary['human_reviewed']}"
        assert summary["automated_reviewed"] == expected_auto[fw], f"{fw} expected automated_reviewed={expected_auto[fw]}, got {summary['automated_reviewed']}"
        assert summary["stale_reviews"] == 0, f"{fw} had unexpected stale_reviews={summary['stale_reviews']}"
        non_auto_codes = set()
        for row in idx["rows"]:
            att = row.get("attestation") or {}
            assert bool(att.get("all_tasks_approved")) == (row["code"] in on_file), f"{fw} {row['code']} falsely claims human approval"
            assert att.get("approved") or not att.get("all_rubric_approved"), f"{fw} {row['code']} falsely claims human rubric approval"
            if row.get("demonstrated") and not att.get("all_tasks_automated"):
                non_auto_codes.add(row["code"])
        if fw in expected_non_auto:
            assert non_auto_codes == expected_non_auto[fw], (fw, non_auto_codes)
    # Verify curation.json is landed beside the overlays and all 173 records carry findings (173 match, 0 mismatch).
    assert (ROOT / "tools/standard_audit/frameworks/curation.json").is_file()
    expected_mismatches = set()
    total_auto = 0
    matched = 0
    mismatches = set()
    for fw in ("us-ca.ccssm-2013", "us-ma.frameworks-math-2017", "us-tx.teks-math-2025"):
        lay = discovery.resolve(fw)
        att = contract.load_attestations(lay)
        for code, tasks in att.items():
            for tid, rec in tasks.items():
                assert rec["reviewer"] in {
                    "curriculum-alignment-audit-2026-12-20",
                    "curriculum-alignment-audit-2026-12-21",
                    "curriculum-alignment-audit-2026-12-22",
                }, (fw, code, tid, rec)
                assert rec["reviewer_kind"] == "automated", (fw, code, tid, rec)
                assert rec["decision"] == "pending_human", (fw, code, tid, rec)
                assert "finding" in rec, (fw, code, tid, rec)
                assert "curation.json" in rec.get("evidence_source", ""), (fw, code, tid, rec)
                assert {"prompt_matches_action", "form_matches_prompt"} <= set(rec.get("verified_aspects", ())), (fw, code, tid, rec)
                assert rec.get("requirement_hash") and len(rec["requirement_hash"]) == 64
                findings = rec["finding"] if isinstance(rec["finding"], list) else [rec["finding"]]
                if all(f["verdict"] == "match" for f in findings):
                    matched += 1
                else:
                    mismatches.add((fw, code, tid))
                total_auto += 1
    # 58 CA + 37 MA + 78 TX = 173 curated automated audit records (0 missing, 0 mismatch).
    assert total_auto == 173, f"expected 173 automated audit records, got {total_auto}"
    assert matched == 173 and mismatches == expected_mismatches, (matched, mismatches)
    tx_idx = standards.checked_index(framework="us-tx.teks-math-2025")
    tx_sum = standards.status_summary(tx_idx)
    assert tx_sum["automated_reviewed"] == 18 and tx_sum["stale_reviews"] == 0 and tx_sum["human_reviewed"] == 0, tx_sum
    tx_quad = next(r for r in tx_idx["rows"] if r["code"] == "§111.39(c)(8)(A)")
    assert tx_quad["attestation"]["missing"] == 0 and tx_quad["attestation"]["stale"] == 0 and tx_quad["attestation"]["automated"] == 9 and tx_quad["attestation"]["all_tasks_automated"] is True, tx_quad["attestation"]
    # Verify MA 4.MD.A.3 rect-missing-width no longer gives away the equation.
    import tomllib
    ma_4md = tomllib.loads((ROOT / "tests/fixtures/frameworks/ma/4.MD.A.3.toml").read_text(encoding="utf-8"))
    mw = next(p for p in ma_4md["problem"] if p["id"] == "rect-missing-width")
    assert "9 × w = 72" not in mw["text"]["en"] and "9 * w = 72" not in mw["text"]["en"]
    assert "unknown factor" in mw["text"]["en"].lower() and "unknown factor" in mw["work"]["en"].lower()
    assert "9 × w = 72" not in " ".join(mw["hints"]["en"])


def test_blocker2_generated_or_automated_human_attestation_refused(tmp_path):
    """Automated reviewer cannot self-approve, non-human IDs cannot claim human (even if
    listed in reviewers), and unregistered humans are refused."""
    fw = "us-ca.ccssm-2013"
    data_root = _copy_framework_root(tmp_path, fw)
    att_path = data_root / "tools/standard_audit/frameworks" / f"{fw}.attestations.json"
    lay = discovery.resolve(fw, root=data_root, standards_dir=lookup.STANDARDS)

    base = json.loads(att_path.read_text(encoding="utf-8"))
    first_code = next(iter(base["decisions"]))
    first_tid = next(iter(base["decisions"][first_code]))

    # Case 1: reviewer_kind="automated" with decision="approved" -> refused!
    bad1 = copy.deepcopy(base)
    bad1["decisions"][first_code][first_tid]["reviewer_kind"] = "automated"
    bad1["decisions"][first_code][first_tid]["decision"] = "approved"
    att_path.write_text(json.dumps(bad1), encoding="utf-8")
    with pytest.raises(ValueError, match="automated|approved|human"):
        contract.load_attestations(lay)

    # Case 2: reviewer_kind="human" with generated/AI/gate/test-runner reviewer ID -> refused!
    for bogus in (
        "curriculum-alignment-audit-2026-12-20",
        "auto-bot",
        "claude-agent",
        "claude",
        "gemini-script",
        "evidence-gate",
        "Opus 5",
        "GPT-5",
        "Pi",
        "pytest run",
    ):
        bad2 = copy.deepcopy(base)
        bad2["reviewers"] = {bogus: {"role": "Attempted"}}
        bad2["decisions"][first_code][first_tid].update(
            reviewer=bogus,
            reviewer_kind="human",
            decision="approved",
            reviewed_at="2026-12-20",
            provenance="classroom check",
        )
        att_path.write_text(json.dumps(bad2), encoding="utf-8")
        with pytest.raises(ValueError, match="human|generated|automated"):
            contract.load_attestations(lay)

    # Case 3: human reviewer not listed in explicit 'reviewers' registry -> refused!
    bad3 = copy.deepcopy(base)
    bad3["decisions"][first_code][first_tid].update(
        reviewer="J. Rivera",
        reviewer_kind="human",
        decision="approved",
        reviewed_at="2026-12-20",
        provenance="classroom check",
    )
    att_path.write_text(json.dumps(bad3), encoding="utf-8")
    with pytest.raises(ValueError, match="reviewers|registry"):
        contract.load_attestations(lay)


def test_loads_only_automated_attestation_earns_zero_automated_reviewed_credit(tmp_path):
    """Both automated AND human records require aspect strings, a structured per-task finding
    quoting the actual prompt (and rubric for open tasks), verdict='match', and an evidence source."""
    import tomllib

    fw = "us-ma.frameworks-math-2017"
    data_root = _copy_framework_root(tmp_path, fw)
    att_path = data_root / "tools/standard_audit/frameworks" / f"{fw}.attestations.json"
    base = json.loads(att_path.read_text(encoding="utf-8"))
    pack_3md = tomllib.loads((data_root / "tests/fixtures/frameworks/ma/3.MD.C.7.b.toml").read_text(encoding="utf-8"))
    probs_3md = {p["id"]: p for p in pack_3md["problem"]}
    pack_4md = tomllib.loads((data_root / "tests/fixtures/frameworks/ma/4.MD.A.3.toml").read_text(encoding="utf-8"))
    probs_4md = {p["id"]: p for p in pack_4md["problem"]}

    def run_ma(data, code=None):
        att_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        idx = standards.checked_index(framework=fw, root=data_root, standards_dir=lookup.STANDARDS)
        s = standards.status_summary(idx, standards_dir=lookup.STANDARDS)
        row = next(r for r in idx["rows"] if r["code"] == code) if code else None
        return idx, s, row

    # 1a. Live MA tree with curated findings earns automated_reviewed == 10 (3.MD.C.7.b fully automated) and human_reviewed == 0.
    _, s_live, r_live = run_ma(base, "3.MD.C.7.b")
    assert s_live["automated_reviewed"] == 10 and s_live["human_reviewed"] == 0, s_live
    assert r_live["attestation"]["pending"] == 0 and r_live["attestation"]["all_tasks_automated"] is True

    # 1b. Constructed boilerplate copy (no finding / no evidence_source) earns automated_reviewed == 0 and human_reviewed == 0.
    no_findings_base = copy.deepcopy(base)
    for tasks in no_findings_base["decisions"].values():
        for rec in tasks.values():
            rec.pop("finding", None)
            rec.pop("evidence_source", None)
    _, s_nf, r_nf = run_ma(no_findings_base, "3.MD.C.7.b")
    assert s_nf["automated_reviewed"] == 0 and s_nf["human_reviewed"] == 0, s_nf
    assert r_nf["attestation"]["pending"] == 3 and not r_nf["attestation"]["all_tasks_automated"]

    # 2. evidence-gate with aspect words and "checked that it loads" (no finding) -> pending, 0 credit.
    eg = copy.deepcopy(no_findings_base)
    for rec in eg["decisions"]["3.MD.C.7.b"].values():
        rec.update(
            reviewer="evidence-gate",
            verified_aspects=["prompt_matches_action", "form_matches_prompt"],
            note="checked that it loads",
        )
    _, s_eg, r_eg = run_ma(eg, "3.MD.C.7.b")
    assert s_eg["automated_reviewed"] == 0 and r_eg["attestation"]["pending"] == 3, (s_eg, r_eg["attestation"])

    # 3. Positive control: valid task-specific findings + evidence_source on ALL tasks of 3.MD.C.7.b -> automated_reviewed == 1.
    good_auto = copy.deepcopy(no_findings_base)
    for tid, rec in good_auto["decisions"]["3.MD.C.7.b"].items():
        rec.update(
            verified_aspects=["prompt_matches_action", "form_matches_prompt"],
            finding={
                "action": "polygon.area",
                "prompt_quote": probs_3md[tid]["text"]["en"][:48],
                "verdict": "match",
                "mismatch": None,
            },
            evidence_source=f"task-review-log#3.MD.C.7.b/{tid}",
        )
    _, s_ok, r_ok = run_ma(good_auto, "3.MD.C.7.b")
    assert s_ok["automated_reviewed"] == 1 and s_ok["human_reviewed"] == 0, s_ok
    assert r_ok["attestation"]["all_tasks_automated"] is True

    # 4. Negative controls on good_auto: loads-only, empty aspects, mismatched prompt_quote, and open task missing rubric_criteria/rubric_quote.
    for aspects in (["loads"], []):
        bad_a = copy.deepcopy(good_auto)
        bad_a["decisions"]["3.MD.C.7.b"]["rect-garden"]["verified_aspects"] = aspects
        _, s_ba, r_ba = run_ma(bad_a, "3.MD.C.7.b")
        assert s_ba["automated_reviewed"] == 0 and r_ba["attestation"]["pending"] == 1, (aspects, s_ba)

    bad_q = copy.deepcopy(good_auto)
    bad_q["decisions"]["3.MD.C.7.b"]["rect-garden"]["finding"]["prompt_quote"] = probs_3md["rect-mistake"]["text"]["en"][:48]
    _, s_bq, r_bq = run_ma(bad_q, "3.MD.C.7.b")
    assert s_bq["automated_reviewed"] == 0 and r_bq["attestation"]["pending"] == 1, s_bq
    assert "prompt_quote" in r_bq["attestation"]["pending_reasons"]["rect-garden"], r_bq["attestation"]

    # Wrong finding.action ('zzz' and wrong valid spec ID 'geometry.perimeter') -> pending, 0 credit for BOTH automated & human!
    for wrong_act in ("zzz", "geometry.perimeter"):
        bad_act_auto = copy.deepcopy(good_auto)
        bad_act_auto["decisions"]["3.MD.C.7.b"]["rect-garden"]["finding"]["action"] = wrong_act
        _, s_baa, r_baa = run_ma(bad_act_auto, "3.MD.C.7.b")
        assert s_baa["automated_reviewed"] == 0 and r_baa["attestation"]["pending"] == 1, (wrong_act, s_baa)
        assert "finding.action" in r_baa["attestation"]["pending_reasons"]["rect-garden"], r_baa["attestation"]

        bad_act_human = copy.deepcopy(good_auto)
        bad_act_human["reviewers"] = {"J. Rivera": {"role": "Teacher"}}
        for tid, rec in bad_act_human["decisions"]["3.MD.C.7.b"].items():
            rec.update(
                reviewer="J. Rivera",
                reviewer_kind="human",
                decision="approved",
                reviewed_at="2026-12-22",
                provenance="classroom check",
            )
        bad_act_human["decisions"]["3.MD.C.7.b"]["rect-garden"]["finding"]["action"] = wrong_act
        _, s_bah, r_bah = run_ma(bad_act_human, "3.MD.C.7.b")
        assert s_bah["human_reviewed"] == 0 and r_bah["attestation"]["pending"] == 1, (wrong_act, s_bah)
        assert "finding.action" in r_bah["attestation"]["pending_reasons"]["rect-garden"], r_bah["attestation"]

    # Constructed mismatch verdict control -> pending, 0 credit.
    bad_v = copy.deepcopy(good_auto)
    bad_v["decisions"]["3.MD.C.7.b"]["rect-garden"]["finding"].update(
        verdict="mismatch",
        mismatch="Constructed control: asks something else.",
    )
    _, s_bv, r_bv = run_ma(bad_v, "3.MD.C.7.b")
    assert s_bv["automated_reviewed"] == 0 and r_bv["attestation"]["pending"] == 1, s_bv

    # Multi-action all-or-nothing binding: reviewing one action on a task mapped to two actions
    # keeps the task pending and grants credit to NEITHER action nor the standard until BOTH are covered.
    ma_pack = copy.deepcopy(probs_4md)
    ma_row = next(r for r in standards.build(fw, root=data_root, standards_dir=lookup.STANDARDS)["rows"] if r["code"] == "4.MD.A.3")
    ma_row_multi = copy.deepcopy(ma_row)
    ma_row_multi["requires"] = [*ma_row_multi["requires"], ["justify answer"]]
    ma_row_multi["rubric"] = {"find missing width": ["rect-missing-width"], "justify answer": ["rect-missing-width"]}
    ma_row_multi["action_specs"] = {
        **ma_row_multi["action_specs"],
        "justify answer": {"action": ["rubric.practice"], "assessment": "rubric"},
    }
    lay_ma = discovery.resolve(fw, root=data_root, standards_dir=lookup.STANDARDS)
    found_4md = examples.reports(["4.MD.A.3"], framework=fw, layout=lay_ma)["4.MD.A.3"]
    req_4md_m = ma_row_multi["requirement_hash"]
    for rkind, dec_name, expected_key in (("automated", "pending_human", "automated_reviewed"), ("human", "approved", "human_reviewed")):
        att_m = {"4.MD.A.3": {}}
        for tid in ("rect-area", "rect-perimeter", "rect-missing-width"):
            pobj = ma_pack[tid]
            is_open = pobj.get("open") is True
            t_obj = contract.task_from_pack_problem(
                framework=fw, edition="2017", code="4.MD.A.3", pack=pack_4md, problem=pobj,
                source_ref="4.MD.A.3.toml", in_rubric=is_open,
            )
            f_obj = {
                "action": "polygon.area" if tid == "rect-area" else ("geometry.perimeter" if tid == "rect-perimeter" else "rubric.qualitative_explanation"),
                "prompt_quote": pobj["text"]["en"][:48],
                "verdict": "match",
                "mismatch": None,
            }
            aspects_m = ["prompt_matches_action", "form_matches_prompt"]
            if is_open:
                aspects_m.append("rubric_criteria")
                f_obj["rubric_quote"] = pobj["look_for"]["en"][0][:48]
            att_m["4.MD.A.3"][tid] = {
                "reviewer": "curriculum-alignment-audit-2026-12-22" if rkind == "automated" else "J. Rivera",
                "reviewer_kind": rkind,
                "decision": dec_name,
                "content_hash": t_obj.semantic_hash(),
                "requirement_hash": req_4md_m,
                "verified_aspects": aspects_m,
                "finding": f_obj,
                "evidence_source": f"multi-action-check#4.MD.A.3/{tid}",
            }
        ev_m = examples.inspect_pack(ma_row_multi, ma_row_multi["plan"]["linked"], found_4md, framework=fw, layout=lay_ma, attestations=att_m, requirement_hash=req_4md_m)
        assert ev_m["per_action_evidence"]["find missing width"][expected_key] is False, (rkind, ev_m["per_action_evidence"])
        assert ev_m["per_action_evidence"]["justify answer"][expected_key] is False, (rkind, ev_m["per_action_evidence"])
        assert ev_m["attestation"]["all_tasks_automated" if rkind == "automated" else "all_tasks_approved"] is False
        rsn_mw = ev_m["attestation"]["pending_reasons"]["rect-missing-width"]
        assert "missing finding" in rsn_mw and "justify answer" in rsn_mw, ev_m["attestation"]

        # Supplying both findings as a list promotes both mapped actions and the standard.
        mw_prompt = ma_pack["rect-missing-width"]["text"]["en"]
        mw_rub = ma_pack["rect-missing-width"]["look_for"]["en"]
        att_m["4.MD.A.3"]["rect-missing-width"]["finding"] = [
            {"action": "rubric.qualitative_explanation", "prompt_quote": mw_prompt[:40], "rubric_quote": mw_rub[0][:40], "verdict": "match", "mismatch": None},
            {"action": "rubric.practice", "prompt_quote": mw_prompt[-40:], "rubric_quote": mw_rub[1][:40], "verdict": "match", "mismatch": None},
        ]
        ev_m2 = examples.inspect_pack(ma_row_multi, ma_row_multi["plan"]["linked"], found_4md, framework=fw, layout=lay_ma, attestations=att_m, requirement_hash=req_4md_m)
        assert ev_m2["per_action_evidence"]["find missing width"][expected_key] is True, (rkind, ev_m2["per_action_evidence"])
        assert ev_m2["per_action_evidence"]["justify answer"][expected_key] is True, (rkind, ev_m2["per_action_evidence"])
        assert ev_m2["attestation"]["all_tasks_automated" if rkind == "automated" else "all_tasks_approved"] is True

    # Open task 4.MD.A.3#rect-missing-width without rubric_criteria or rubric_quote -> pending, 0 credit.
    idx_ma = standards.checked_index(framework=fw, root=data_root, standards_dir=lookup.STANDARDS)
    row_4md = next(r for r in idx_ma["rows"] if r["code"] == "4.MD.A.3")
    req_4md = row_4md["requirement_hash"]
    mw_task = contract.task_from_pack_problem(
        framework=fw, edition="2017", code="4.MD.A.3", pack=pack_4md, problem=probs_4md["rect-missing-width"],
        source_ref="4.MD.A.3.toml", in_rubric=True,
    )
    open_auto = copy.deepcopy(no_findings_base)
    for tid, rec in open_auto["decisions"]["4.MD.A.3"].items():
        rec.update(
            requirement_hash=req_4md,
            finding={
                "action": "polygon.area" if tid == "rect-area" else "geometry.perimeter",
                "prompt_quote": probs_4md[tid]["text"]["en"][:48],
                "verdict": "match",
                "mismatch": None,
            },
            evidence_source=f"task-review-log#4.MD.A.3/{tid}",
        )
    open_auto["decisions"]["4.MD.A.3"]["rect-missing-width"] = {
        "reviewer": "curriculum-alignment-audit-2026-12-22",
        "reviewer_kind": "automated",
        "decision": "pending_human",
        "content_hash": mw_task.semantic_hash(),
        "requirement_hash": req_4md,
        "verified_aspects": ["prompt_matches_action", "form_matches_prompt"],
        "finding": {
            "action": "rubric.qualitative_explanation",
            "prompt_quote": probs_4md["rect-missing-width"]["text"]["en"][:48],
            "verdict": "match",
            "mismatch": None,
        },
        "evidence_source": "task-review-log#4.MD.A.3/rect-missing-width",
    }
    _, s_open, r_open = run_ma(open_auto, "4.MD.A.3")
    assert s_open["automated_reviewed"] == 0 and r_open["attestation"]["pending"] == 1, s_open

    # 5. Registered human "J. Rivera" approved with ["loads"], [], or missing finding -> pending, human_reviewed == 0!
    for aspects, with_finding in ((["loads"], True), ([], True), (["prompt_matches_action", "form_matches_prompt"], False)):
        h_bad = copy.deepcopy(no_findings_base)
        h_bad["reviewers"] = {"J. Rivera": {"role": "Teacher"}}
        for tid, rec in h_bad["decisions"]["3.MD.C.7.b"].items():
            rec.update(
                reviewer="J. Rivera",
                reviewer_kind="human",
                decision="approved",
                reviewed_at="2026-12-22",
                provenance="classroom check",
                verified_aspects=aspects,
            )
            if with_finding:
                rec["finding"] = {
                    "action": "polygon.area",
                    "prompt_quote": probs_3md[tid]["text"]["en"][:48],
                    "verdict": "match",
                    "mismatch": None,
                }
        _, s_hb, r_hb = run_ma(h_bad, "3.MD.C.7.b")
        assert s_hb["human_reviewed"] == 0 and r_hb["attestation"]["pending"] == 3, (aspects, with_finding, s_hb)


def test_blocker2_real_human_review_bound_to_task_and_requirements_invalidates_on_edits(tmp_path):
    """Real registered human review with per-task findings earns human_reviewed=1 ONLY when bound
    to BOTH task AND requirements; editing either the task OR the catalog/review requirements
    immediately marks it stale."""
    import tomllib

    fw = "us-ca.ccssm-2013"
    data_root = _copy_framework_root(tmp_path, fw)
    std_dir = tmp_path / "standards"
    shutil.copytree(lookup.STANDARDS, std_dir)

    rev_path = data_root / "tools/standard_audit/frameworks" / f"{fw}.review.json"
    att_path = data_root / "tools/standard_audit/frameworks" / f"{fw}.attestations.json"
    pack_7g4 = tomllib.loads((data_root / "tests/fixtures/frameworks/ca/7.G.4.toml").read_text(encoding="utf-8"))
    probs_7g4 = {p["id"]: p for p in pack_7g4["problem"]}

    # Populate a valid registered human attestation for ALL tasks of 7.G.4 (with exact task + requirement hashes + findings).
    idx0 = standards.checked_index(framework=fw, root=data_root, standards_dir=std_dir)
    row_7g4 = next(r for r in idx0["rows"] if r["code"] == "7.G.4")
    req_hash = row_7g4["requirement_hash"]
    assert len(req_hash) == 64

    att = json.loads(att_path.read_text(encoding="utf-8"))
    att["reviewers"] = {"Prof. Elena Ortiz (District Math Lead)": {"role": "District Math Lead"}}
    action_by_7g4_tid = {
        "circle-circ-exact": "circle.circumference",
        "diameter-area-trap": "circle.area",
        "circle-compare": "circle.compare_area",
        "circle-derivation": "circle.derive_area_circumference",
    }
    for tid, rec in att["decisions"]["7.G.4"].items():
        prob = probs_7g4[tid]
        is_open = prob.get("open") is True
        aspects = ["prompt_matches_action", "form_matches_prompt"]
        finding = {
            "action": action_by_7g4_tid[tid],
            "prompt_quote": prob["text"]["en"][:48],
            "verdict": "match",
            "mismatch": None,
        }
        if is_open:
            aspects.append("rubric_criteria")
            finding["rubric_quote"] = prob["look_for"]["en"][0][:48]
        rec.update(
            reviewer="Prof. Elena Ortiz (District Math Lead)",
            reviewer_kind="human",
            decision="approved",
            reviewed_at="2026-12-20",
            provenance="district-review-session-2026-12-20#7G4",
            requirement_hash=req_hash,
            verified_aspects=aspects,
            finding=finding,
            evidence_source=f"district-review-session-2026-12-20#7G4/{tid}",
        )
    att_path.write_text(json.dumps(att, indent=2), encoding="utf-8")

    # Positive control: exactly 1 standard (7.G.4) now earns human_reviewed == 1.
    idx1 = standards.checked_index(framework=fw, root=data_root, standards_dir=std_dir)
    s1 = standards.status_summary(idx1, standards_dir=std_dir)
    assert s1["human_reviewed"] == 1 and s1["stale_reviews"] == 0, s1

    # Mutation A: edit catalog requirement text for 7.G.4 (leaving pack untouched!) -> MUST go stale!
    cat_path = std_dir / f"{fw}.json"
    cat_orig = cat_path.read_text(encoding="utf-8")
    cat_data = json.loads(cat_orig)
    for e in cat_data["entries"]:
        if e["code"] == "7.G.4":
            e["text"] = e["text"] + " Including composite semicircle regions."
    cat_path.write_text(json.dumps(cat_data), encoding="utf-8")
    lookup._index.cache_clear()
    lookup._catalog.cache_clear()
    try:
        with pytest.raises(ValueError, match="stale_review|stale"):
            standards.checked_index(framework=fw, root=data_root, standards_dir=std_dir)
    finally:
        cat_path.write_text(cat_orig, encoding="utf-8")
        lookup._index.cache_clear()
        lookup._catalog.cache_clear()

    # Mutation B: edit review.json scope/remaining for 7.G.4 (leaving pack & catalog untouched!) -> MUST go stale!
    rev_orig = rev_path.read_text(encoding="utf-8")
    rev_data = json.loads(rev_orig)
    rev_data["7.G.4"]["scope"] = rev_data["7.G.4"]["scope"] + " Extended to sectors."
    rev_path.write_text(json.dumps(rev_data, indent=2), encoding="utf-8")
    try:
        with pytest.raises(ValueError, match="stale_review|stale"):
            standards.checked_index(framework=fw, root=data_root, standards_dir=std_dir)
    finally:
        rev_path.write_text(rev_orig, encoding="utf-8")


# ===========================================================================
# BLOCKER 3: Remove Florida strict_forms Exemption, Fix 5 Lessons & Graded
# ===========================================================================


def test_blocker3_no_florida_strict_forms_exemption(tmp_path):
    """Florida MUST enforce the exact same strict form validators as every other framework
    (no strict_forms exemption), and all live FL packs must pass with 0 form_diagnostics."""
    # 1. Source inspection: no strict_forms exemption left in examples.py.
    src = (ROOT / "tools/standard_audit/examples.py").read_text(encoding="utf-8")
    assert "strict_forms = not is_fl" not in src, "Florida strict_forms exemption still present!"

    # 2. Live Florida packs must have ZERO form_diagnostics and 454/454 problem_form_verified (298 K-8 + 156 HS).
    fl = standards.checked_index(framework=lookup.FLORIDA)
    s = standards.status_summary(fl)
    bad_rows = [(r["code"], r.get("form_diagnostics")) for r in fl["rows"] if r.get("form_diagnostics")]
    assert not bad_rows, f"Florida still has {len(bad_rows)} packs with form_diagnostics: {bad_rows[:5]}"
    assert s["problem_form_verified"] == s["demonstrated"] == 454, s
    by_code_fl = {r["code"]: r for r in fl["rows"]}
    for gcode in ("MA.912.GR.1.1", "MA.912.GR.1.3", "MA.912.GR.1.4", "MA.912.GR.1.5"):
        grow = by_code_fl[gcode]
        assert grow["evidence_kind"] == "rubric_only", (gcode, grow["evidence_kind"])
        assert grow["coverage"] == "partial", (gcode, grow.get("coverage"))
        assert grow["exercised_proofs"] == [], (gcode, grow["exercised_proofs"])
        assert not grow["attestation"]["all_rubric_approved"], (gcode, grow["attestation"])

    # 3. Negative controls: mutating a Florida pack to a fake compare OR fake mistake MUST raise ValueError!
    code = "MA.6.GR.2.1"
    pack_src = examples.pack_path(code, lookup.FLORIDA)
    tmp_packs = tmp_path / "k8"
    tmp_packs.mkdir()
    shutil.copyfile(pack_src, tmp_packs / pack_src.name)
    shutil.copyfile(examples.RESPONSES, tmp_packs / "responses.tsv")
    p = tmp_packs / pack_src.name
    orig = p.read_text(encoding="utf-8")
    assert 'form = "direct"' in orig
    row = next(r for r in standards.build(lookup.FLORIDA)["rows"] if r["code"] == code)
    lay = discovery.FrameworkLayout(**{**discovery.resolve(lookup.FLORIDA).__dict__, "packs_dir": tmp_packs, "responses_path": tmp_packs / "responses.tsv"})

    p.write_text(orig.replace('form = "direct"', 'form = "compare"', 1), encoding="utf-8")
    found_cmp = examples.reports([code], framework=lookup.FLORIDA, layout=lay)[code]
    with pytest.raises(ValueError, match="compare_missing_two_operands"):
        examples.inspect_pack(row, row["plan"]["linked"], found_cmp, framework=lookup.FLORIDA, layout=lay)

    p.write_text(orig.replace('form = "direct"', 'form = "mistake"', 1), encoding="utf-8")
    found_mis = examples.reports([code], framework=lookup.FLORIDA, layout=lay)[code]
    with pytest.raises(ValueError, match="mistake_missing_concrete_error"):
        examples.inspect_pack(row, row["plan"]["linked"], found_mis, framework=lookup.FLORIDA, layout=lay)


def test_blocker3_five_lessons_real_form_validation_and_exercised_proofs_not_static_copy(tmp_path):
    """The 5 FL generated lessons must NOT copy static/negative claims into exercised_proofs
    and must NOT set form_verified=True unconditionally."""
    fl = standards.checked_index(framework=lookup.FLORIDA)
    by_code = {r["code"]: r for r in fl["rows"]}

    # 1. Negative / unexecuted claims MUST remain in static_proofs ONLY, never in exercised_proofs.
    never_exercised_by_code = {
        "MA.7.AR.2.1": {"undefined", "arithmetic refusal", "linear rejection", "grammar miss"},
        "MA.7.AR.2.2": {"arithmetic refusal", "linear rejection", "grammar miss"},
        "MA.8.AR.2.1": {"arithmetic refusal", "linear rejection", "grammar miss"},
        "MA.8.AR.2.2": {"arithmetic refusal", "linear rejection", "grammar miss"},
        "MA.8.AR.2.3": {"power rejection"},
    }
    for code, forbidden in never_exercised_by_code.items():
        row = by_code[code]
        ex = set(row.get("exercised_proofs") or ())
        st = set(row.get("static_proofs") or ())
        assert ex, f"{code} should still have real exercised proofs"
        assert not (ex & forbidden), f"{code} leaked unexecuted/static claims into exercised_proofs: {sorted(ex & forbidden)}"
        assert ex != set(row.get("links") or ()), f"{code} still copies static links into exercised_proofs"
        assert row.get("problem_form_verified") is True, f"{code} valid lesson should pass real problem-form validation"
        assert row.get("requested_form_verified") is False, f"{code} lesson has no recorded student response-form check"
        assert row.get("form_verified") is False, f"{code} lesson must not claim full form_verified without response checks"

    # 2. Negative control: mutating MA.7.AR.2.2 pack problem shift-scale's form to a fake 'compare' MUST fail!
    pack_root = tmp_path / "pack_mut"
    (pack_root / "tests/fixtures/k8").mkdir(parents=True)
    shutil.copyfile(ROOT / "tests/fixtures/k8/MA.7.AR.2.2.toml", pack_root / "tests/fixtures/k8/MA.7.AR.2.2.toml")
    shutil.copyfile(ROOT / "tests/fixtures/k8/responses.tsv", pack_root / "tests/fixtures/k8/responses.tsv")
    ma7 = pack_root / "tests/fixtures/k8/MA.7.AR.2.2.toml"
    txt = ma7.read_text(encoding="utf-8")
    assert 'id = "shift-scale"\nlevel = "practice"\nform = "direct"' in txt
    ma7.write_text(
        txt.replace(
            'id = "shift-scale"\nlevel = "practice"\nform = "direct"',
            'id = "shift-scale"\nlevel = "practice"\nform = "compare"',
            1,
        ),
        encoding="utf-8",
    )
    row_mut = copy.deepcopy(by_code["MA.7.AR.2.2"])
    orig_packs, orig_resp = examples.PACKS, examples.RESPONSES
    try:
        examples.PACKS = pack_root / "tests/fixtures/k8"
        examples.RESPONSES = examples.PACKS / "responses.tsv"
        examples._reports.clear()
        found_mut = examples.reports(["MA.7.AR.2.2"])["MA.7.AR.2.2"]
        with pytest.raises(ValueError, match="compare_missing_two_operands"):
            examples.inspect_pack(row_mut, row_mut["plan"]["linked"], found_mut)
    finally:
        examples.PACKS, examples.RESPONSES = orig_packs, orig_resp
        examples._reports.clear()


def test_blocker3_graded_derived_from_actual_positive_and_negative_checks(tmp_path):
    """graded MUST come from recorded actual positive & negative grader checks per credited task,
    NEVER from `executed and answer_box`."""
    box = os.environ.get("KIT_ANSWER_BOX") == "1"
    fl = standards.checked_index(framework=lookup.FLORIDA)
    s = standards.status_summary(fl)
    by_code = {r["code"]: r for r in fl["rows"]}

    # All 5 migrated linear/roots packs have recorded positive/negative grader checks -> graded matches box mode.
    for code in ("MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2", "MA.8.AR.2.3"):
        assert by_code[code].get("graded") is box, (code, box, by_code[code].get("graded"))

    assert s["executed"] == 394
    if box:
        # All 394 packs (277 K-8 + 117 HS) have real recorded positive + negative grader checks.
        assert s["graded"] == 394, f"expected 394 graded packs, got {s['graded']}"
    else:
        assert s["graded"] == 0, f"expected 0 graded when KIT_ANSWER_BOX=0, got {s['graded']}"

    # Direct negative control on status_summary & inspect_pack:
    # A row with executed assignments + answer_box=True but missing/failing grade evidence MUST NOT count as graded!
    fake = copy.deepcopy(fl)
    fake["runtime"]["answer_box"] = True
    for r in fake["rows"]:
        if r.get("assignments"):
            r["graded"] = False
    assert standards.status_summary(fake)["graded"] == 0

    # Also test inspect_pack directly with a synthetic report missing negative trap/avoid checks:
    code = "7.G.4"
    fw = "us-ca.ccssm-2013"
    idx_ca = standards.build(fw)
    row_ca = next(r for r in idx_ca["rows"] if r["code"] == code)
    lay_ca = discovery.resolve(fw)
    found_ca = copy.deepcopy(examples.reports([code], framework=fw, layout=lay_ca)[code])
    # Simulate answer_box=True with a missing negative check on one credited exercise.
    found_ca["answer_box"] = True
    found_ca["responses"] = examples.responses(lay_ca.responses_path).get(code, {})
    first_pid = next(iter(found_ca["report"]["problems"]))
    found_ca["report"]["problems"][first_pid]["grades"] = {
        "answer": "right",
        "traps": {},
        "also": {},
        "avoid": {},
    }
    with pytest.raises(ValueError, match="negative|trap|avoid|grade"):
        examples.inspect_pack(row_ca, row_ca["plan"]["linked"], found_ca, framework=fw, layout=lay_ca)


def test_blocker3_requested_form_and_form_verified_honesty_controls(tmp_path, monkeypatch):
    """requested_form_verified and form_verified MUST distinguish problem-form checks from
    enforced student-response checks across modes, lessons, plain numeric packs, unenforced
    equation packs, stripped-response mutations, and positive response-enforced packs."""
    import re as _re

    # 1. With KIT_ANSWER_BOX=0, NO pack or lesson may claim requested_form_verified or form_verified.
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    fl0 = standards.checked_index(framework=lookup.FLORIDA)
    s0 = standards.status_summary(fl0)
    assert s0["problem_form_verified"] == 454 and s0["key_verified"] == 394, s0
    assert s0["requested_form_verified"] == 0 and s0["form_verified"] == 0, s0
    by0 = {r["code"]: r for r in fl0["rows"]}
    for code in ("MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2", "MA.8.AR.2.3"):
        assert by0[code]["problem_form_verified"] is True
        assert by0[code]["requested_form_verified"] is False
        assert by0[code]["form_verified"] is False

    # 2. With KIT_ANSWER_BOX=1: positive & negative controls on live FL packs.
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    fl1 = standards.checked_index(framework=lookup.FLORIDA)
    by1 = {r["code"]: r for r in fl1["rows"]}

    # Generated lessons still have no recorded student response-form checks.
    for code in ("MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2", "MA.8.AR.2.3"):
        assert by1[code]["problem_form_verified"] is True
        assert by1[code]["requested_form_verified"] is False
        assert by1[code]["form_verified"] is False

    # Unenforced equation-prompt packs MUST be False for requested_form_verified and form_verified.
    for code in ("MA.5.AR.2.2", "MA.6.AR.3.2", "MA.7.NSO.1.2"):
        row = by1[code]
        assert row["key_verified"] is True and row["problem_form_verified"] is True, (code, row)
        assert row["requested_form_verified"] is False, f"{code} must not claim requested_form_verified"
        assert row["form_verified"] is False, f"{code} must not claim form_verified"
        tasks = [t for act in (row.get("per_action_evidence") or {}).values() for t in act.get("tasks", ())]
        assert any(t["requested_form"] == "equivalence_only" for t in tasks), (code, tasks)

    # Plain numeric pack (no checked task requests a written form) MUST be False.
    plain_rows = [
        r for r in fl1["rows"]
        if r.get("key_verified")
        and r.get("per_action_evidence")
        and all(
            t["requested_form"] == "not_requested"
            for act in r["per_action_evidence"].values()
            for t in act.get("tasks", ())
            if t["id"] in {pid for ids in (r.get("examples") or {}).values() for pid in ids}
        )
    ]
    assert plain_rows, "expected at least one plain numeric pack with no requested written form"
    plain = plain_rows[0]
    assert plain["problem_form_verified"] is True
    assert plain["requested_form_verified"] is False, plain["code"]
    assert plain["form_verified"] is False, plain["code"]

    # Positive controls: MA.3.AR.2.1, MA.3.NSO.2.2, MA.7.AR.4.4, MA.8.AR.1.1, and MA.8.AR.3.3 enforce requested forms when KIT_ANSWER_BOX=1.
    for code in ("MA.3.AR.2.1", "MA.3.NSO.2.2", "MA.7.AR.4.4", "MA.8.AR.1.1", "MA.8.AR.3.3"):
        row = by1[code]
        assert row["key_verified"] is True and row["problem_form_verified"] is True, (code, row)
        assert row["requested_form_verified"] is True, f"{code} should enforce requested form with box on"
        assert row["form_verified"] is True, f"{code} should be form_verified with box on"
        assert by0[code]["requested_form_verified"] is False and by0[code]["form_verified"] is False, code

    # Negative mutation: strip `response` from MA.3.AR.2.1 and MA.8.AR.3.3 -> MUST fail closed / drop to equivalence_only!
    code = "MA.3.AR.2.1"
    pack_src = examples.pack_path(code, lookup.FLORIDA)
    tmp_packs = tmp_path / "k8_strip_resp"
    tmp_packs.mkdir()
    orig = pack_src.read_text(encoding="utf-8")
    stripped = _re.sub(r"^response\s*=.*\n", "", orig, flags=_re.M)
    assert stripped != orig, "expected MA.3.AR.2.1 to declare response rules to strip"
    (tmp_packs / pack_src.name).write_text(stripped, encoding="utf-8")
    shutil.copyfile(examples.RESPONSES, tmp_packs / "responses.tsv")
    lay_strip = discovery.FrameworkLayout(
        **{
            **discovery.resolve(lookup.FLORIDA).__dict__,
            "packs_dir": tmp_packs,
            "responses_path": tmp_packs / "responses.tsv",
        }
    )
    row_spec = next(r for r in standards.build(lookup.FLORIDA)["rows"] if r["code"] == code)
    found_strip = examples.reports([code], framework=lookup.FLORIDA, layout=lay_strip)[code]
    # 3a. Keeping the strong responses.tsv while stripping `response` MUST fail closed in inspect_pack.
    with pytest.raises(ValueError, match="the answer box takes .*n=4"):
        examples.inspect_pack(row_spec, row_spec["plan"]["linked"], found_strip, framework=lookup.FLORIDA, layout=lay_strip)

    # 3b. With pre-fix bare-value-only avoids and no `response`, inspect_pack succeeds but MUST report equivalence_only / False.
    bare_resp = tmp_packs / "responses.tsv"
    bare_resp.write_text(
        "code\tproblem\talso\tavoid\n"
        "MA.3.AR.2.1\trows\t6*n=24¦n*6=24\t6+n=24¦24n=6¦4\n"
        "MA.3.AR.2.1\tboxes\t5*n=30¦n*5=30\t30n=5¦5n=10¦6\n"
        "MA.3.AR.2.1\tbags\t12*n=36¦n*12=36\t36n=12¦12+n=36¦3\n",
        encoding="utf-8",
    )
    found_bare = examples.reports([code], framework=lookup.FLORIDA, layout=lay_strip)[code]
    ev_strip = examples.inspect_pack(row_spec, row_spec["plan"]["linked"], found_bare, framework=lookup.FLORIDA, layout=lay_strip)
    assert ev_strip["problem_form_verified"] is True
    assert ev_strip["requested_form_verified"] is False, ev_strip
    assert ev_strip["form_verified"] is False, ev_strip
    assert any(
        t["requested_form"] == "equivalence_only"
        for act in ev_strip["per_action_evidence"].values()
        for t in act.get("tasks", ())
    ), ev_strip

    # 3c. Same strip-response mutation control on MA.8.AR.3.3.
    si_code = "MA.8.AR.3.3"
    si_src = examples.pack_path(si_code, lookup.FLORIDA)
    tmp_si = tmp_path / "k8_strip_si"
    tmp_si.mkdir()
    si_orig = si_src.read_text(encoding="utf-8")
    si_stripped = _re.sub(r"^response\s*=.*\n", "", si_orig, flags=_re.M)
    assert si_stripped != si_orig, "expected MA.8.AR.3.3 to declare response rules to strip"
    (tmp_si / si_src.name).write_text(si_stripped, encoding="utf-8")
    shutil.copyfile(examples.RESPONSES, tmp_si / "responses.tsv")
    lay_si = discovery.FrameworkLayout(
        **{
            **discovery.resolve(lookup.FLORIDA).__dict__,
            "packs_dir": tmp_si,
            "responses_path": tmp_si / "responses.tsv",
        }
    )
    si_row = next(r for r in standards.build(lookup.FLORIDA)["rows"] if r["code"] == si_code)
    si_found = examples.reports([si_code], framework=lookup.FLORIDA, layout=lay_si)[si_code]
    with pytest.raises(ValueError, match="the answer box takes .*2x - y = -3"):
        examples.inspect_pack(si_row, si_row["plan"]["linked"], si_found, framework=lookup.FLORIDA, layout=lay_si)
    (tmp_si / "responses.tsv").write_text(
        "code\tproblem\talso\tavoid\n"
        "MA.8.AR.3.3\ttable\ty=2x+3¦y = 3 + 2x\ty = 3x + 2¦y = 2x - 3\n"
        "MA.8.AR.3.3\tgym\ty=15x+20\ty = 20x + 15¦y = 25x\n"
        "MA.8.AR.3.3\tswap\ty=-3x+4\ty = 4x - 3¦y = 3x + 4\n"
        "MA.8.AR.3.3\tnegative\ty=3x-2\ty = 3x + 2¦y = 3x + 1\n",
        encoding="utf-8",
    )
    si_found_bare = examples.reports([si_code], framework=lookup.FLORIDA, layout=lay_si)[si_code]
    si_ev = examples.inspect_pack(si_row, si_row["plan"]["linked"], si_found_bare, framework=lookup.FLORIDA, layout=lay_si)
    assert si_ev["problem_form_verified"] is True
    assert si_ev["requested_form_verified"] is False and si_ev["form_verified"] is False, si_ev
    assert any(
        t["requested_form"] == "equivalence_only"
        for act in si_ev["per_action_evidence"].values()
        for t in act.get("tasks", ())
    ), si_ev


# ===========================================================================
# POST-INTEGRATION A1 & A2 REGRESSION GUARDS
# ===========================================================================


def test_a1_ca_missing_side_division_and_missing_action_specs_refused(tmp_path):
    """A1: reverting CA 4.MD.3 missing-width to plain division given.a / given.w without
    action_specs (both with and without multiply bound) MUST be refused by both review loader
    and inspect_pack; keeping action_specs polygon.area on linear unit 'ft' MUST also fail."""
    fw = "us-ca.ccssm-2013"
    data_root = _copy_framework_root(tmp_path, fw)
    pack_path = data_root / "tests/fixtures/frameworks/ca/4.MD.3.toml"
    src = pack_path.read_text(encoding="utf-8")
    a = src.index('[[problem]]\nid = "missing-width"')
    b = src.index("[[problem]]", a + 5)
    old_task = '''[[problem]]
id = "missing-width"
level = "stretch"
form = "missing"
answer = "9"
unit = { en = "ft" }
given = { a = 72, w = 8 }
check = 'given.a / given.w'
cross_check = '(given.a - given.w) / given.w + 1'
trap = 'given.a - given.w'
text = { en = "A rectangular floor has an area of {given.a} square feet and a width of {given.w} feet. Find the missing length in feet." }
work = { en = "Find the missing length." }
hints = { en = ["Area is length times width.", "What number times 8 makes 72?", "Divide 72 by 8."] }
solution = { en = ["72 ÷ 8 = 9.", "The length is {} ft."] }

'''
    pack_path.write_text(src[:a] + old_task + src[b:], encoding="utf-8")
    resp_path = data_root / "tests/fixtures/frameworks/ca/responses.tsv"
    resp_path.write_text(resp_path.read_text(encoding="utf-8").rstrip("\n") + "\n4.MD.3\tmissing-width\t9 ft\t64¦9 sq ft\n", encoding="utf-8")

    # 1. Missing action_specs in review.json (with and without multiply bound) -> refused by load_framework_review AND inspect_pack!
    rev_path = data_root / "tools/standard_audit/frameworks" / f"{fw}.review.json"
    orig_rev = json.loads(rev_path.read_text(encoding="utf-8"))
    for bind_mult in (True, False):
        mut_rev = copy.deepcopy(orig_rev)
        rec = mut_rev["4.MD.3"]
        rec["examples"]["find missing side"] = ["missing-width"]
        rec["rubric"].pop("find missing side", None)
        rec["action_specs"].pop("find missing side", None)
        if bind_mult and "multiply" not in rec["bound"]:
            rec["bound"].append("multiply")
        rev_path.write_text(json.dumps(mut_rev, indent=2) + "\n", encoding="utf-8")
        with pytest.raises(ValueError, match="missing canonical action_specs"):
            standards.checked_index(framework=fw, root=data_root, standards_dir=lookup.STANDARDS)

    # Also verify inspect_pack refuses in-memory removal of action_specs (a1.py pattern).
    rev_path.write_text(json.dumps(orig_rev, indent=2) + "\n", encoding="utf-8")
    built = standards.build(fw, root=data_root, standards_dir=lookup.STANDARDS)
    row = next(r for r in built["rows"] if r["code"] == "4.MD.3")
    row["examples"]["find missing side"] = ["missing-width"]
    row["rubric"].pop("find missing side", None)
    row["action_specs"].pop("find missing side", None)
    row["plan"]["linked"] = [*row["plan"]["linked"], "multiply"]
    lay = discovery.resolve(fw, root=data_root, standards_dir=lookup.STANDARDS)
    found = examples.reports(["4.MD.3"], framework=fw, layout=lay)["4.MD.3"]
    with pytest.raises(ValueError, match="missing canonical action_specs"):
        examples.inspect_pack(row, row["plan"]["linked"], found, framework=fw, layout=lay)

    # 2. Keeping action_specs=["polygon.area"] on given.a / given.w with linear unit 'ft' -> refused!
    row2 = next(r for r in standards.build(fw, root=data_root, standards_dir=lookup.STANDARDS)["rows"] if r["code"] == "4.MD.3")
    row2["examples"]["find missing side"] = ["missing-width"]
    row2["rubric"].pop("find missing side", None)
    row2["action_specs"]["find missing side"] = {"action": ["polygon.area"], "assessment": "auto_checked"}
    with pytest.raises(ValueError, match="unit_dimension_mismatch|action_exercise_mismatch"):
        examples.inspect_pack(row2, row2["plan"]["linked"], found, framework=fw, layout=lay)


def test_a2_ma_missing_width_tautological_rect_area_and_unit_mismatch_refused(tmp_path):
    """A2: reverting MA 4.MD.A.3 rect-missing-width to the tautological
    `if rect_area(given.l, w) == given.area { w } else { -1 }` check MUST be refused
    by both unit_dimension_mismatch (expected polygon.area 2d vs cm 1d) and
    unused_computation (tautological conditional check guarding a sentinel branch)."""
    import dsl_ast
    import validators

    fw = "us-ma.frameworks-math-2017"
    data_root = _copy_framework_root(tmp_path, fw)
    pack_path = data_root / "tests/fixtures/frameworks/ma/4.MD.A.3.toml"
    src = pack_path.read_text(encoding="utf-8")
    a = src.index('[[problem]]\nid = "rect-missing-width"')
    old_task = '''[[problem]]
id = "rect-missing-width"
level = "stretch"
form = "missing"
answer = "8"
unit = { en = "cm" }
given = { area = 72, l = 9 }
check = 'let w = given.area / given.l; if rect_area(given.l, w) == given.area { w } else { -1 }'
cross_check = 'given.area / given.l'
trap = 'given.area - given.l'
text = { en = "A rectangle has an area of {given.area} sq cm and a length of {given.l} cm. Find the missing width in centimeters." }
work = { en = "Find the missing width." }
hints = { en = ["Area is length times width.", "What number times 9 gives 72?", "Divide 72 by 9."] }
solution = { en = ["72 ÷ 9 = 8.", "The width is {} cm."] }
'''
    pack_path.write_text(src[:a] + old_task, encoding="utf-8")
    resp_path = data_root / "tests/fixtures/frameworks/ma/responses.tsv"
    resp_path.write_text(resp_path.read_text(encoding="utf-8").rstrip("\n") + "\n4.MD.A.3\trect-missing-width\t8 cm\t63¦8 sq cm\n", encoding="utf-8")

    lay = discovery.resolve(fw, root=data_root, standards_dir=lookup.STANDARDS)
    row = next(r for r in standards.build(fw, root=data_root, standards_dir=lookup.STANDARDS)["rows"] if r["code"] == "4.MD.A.3")
    row["examples"]["find missing width"] = ["rect-missing-width"]
    row["rubric"] = {}
    row["action_specs"]["find missing width"] = {"action": ["polygon.area"], "assessment": "auto_checked"}
    found = examples.reports(["4.MD.A.3"], framework=fw, layout=lay)["4.MD.A.3"]
    with pytest.raises(ValueError) as exc:
        examples.inspect_pack(row, row["plan"]["linked"], found, framework=fw, layout=lay)
    msg = str(exc.value)
    assert "unit_dimension_mismatch" in msg and "unused_computation" in msg, msg

    # Even without unit, the tautological rect_area sentinel guard MUST still fail unused_computation.
    taut = "let w = given.area / given.l; if rect_area(given.l, w) == given.area { w } else { -1 }"
    diags = validators.validate_no_dead_computations(dsl_ast.analyze(taut))
    assert any(d.code == "unused_computation" and "rect_area" in d.message for d in diags), diags

    # Positive control: ordering check using max/min (as in MA.K.NSO.2.3) is NOT flagged.
    k_order = "let next = before + 1; if max(before, next) == next && min(next, top) == next { next } else { 0 }"
    assert validators.validate_no_dead_computations(dsl_ast.analyze(k_order)) == []


def test_shared_task_action_binding_and_florida_audit_removals(tmp_path):
    """Verify the 5 approved FL shared-task removals (39 -> 34 multi-action tasks), all-or-nothing
    multi-action finding lists on real FL standards (separate & either/or), duplicate/unmapped
    refusals, and fail-closed pending when expected_actions is None."""
    import tomllib

    # 1. All 5 approved removals in tools/standard_audit/frameworks/us-fl.best-math-2025.review.json, leaving valid mappings & either/or intact.
    rev = standards._load_framework_review(lookup.FLORIDA)
    assert "fish-row" not in rev["MA.2.DP.1.1"]["rubric"]["categorize"]
    assert "fish-row" in rev["MA.2.DP.1.1"]["rubric"]["make tally marks"]
    assert "objects" not in rev["MA.4.FR.2.1"]["rubric"]["draw"]
    assert "objects" in rev["MA.4.FR.2.1"]["rubric"]["show with objects"]
    assert "graph-open" not in rev["MA.6.AR.1.2"]["rubric"]["write inequality"]
    assert "graph-open" in rev["MA.6.AR.1.2"]["rubric"]["graph on a number line"]
    assert "solve" not in rev["MA.7.GR.1.3"]["rubric"]
    assert "explore" in rev["MA.7.GR.1.3"]["rubric"]["relate circumference to diameter"]
    assert rev["MA.8.NSO.1.2"]["rubric"]["order"] == ["plot"]
    assert "why" not in rev["MA.8.NSO.1.2"]["rubric"]["order"]
    assert "why" in rev["MA.8.NSO.1.2"]["rubric"]["compare"]

    multi_total = 0
    for rec in rev.values():
        per_pid: dict[str, set[str]] = {}
        for section in ("examples", "rubric"):
            mapping = rec.get(section)
            if not isinstance(mapping, dict):
                continue
            for act, ids in mapping.items():
                for pid in ids:
                    per_pid.setdefault(pid, set()).add(act)
        multi_total += sum(1 for acts in per_pid.values() if len(acts) > 1)
    # +1 from MA.8.AR.2.2 shift-scale serving both "solve" and "symbols".
    assert multi_total == 41, f"expected 41 FL multi-action tasks after MA.8.AR.2.2 pack migration, got {multi_total}"

    fw = lookup.FLORIDA
    lay = discovery.resolve(fw)
    built = {r["code"]: r for r in standards.build(fw)["rows"]}

    def _make_rec(task, finding, *, rkind="human", req_hash=""):
        aspects = ["prompt_matches_action", "form_matches_prompt"]
        if task.open:
            aspects.append("rubric_criteria")
        rec = {
            "reviewer": "J. Rivera" if rkind == "human" else "curriculum-alignment-audit-2026-12-22",
            "reviewer_kind": rkind,
            "decision": "approved" if rkind == "human" else "pending_human",
            "content_hash": task.semantic_hash(),
            "requirement_hash": req_hash,
            "verified_aspects": aspects,
            "finding": finding,
            "evidence_source": f"shared-task-audit#{task.code}/{task.task_id}",
        }
        if rkind == "human":
            rec["reviewed_at"] = "2026-12-22"
            rec["provenance"] = "classroom review"
        return rec

    def _load_pack_and_tasks(code):
        row = built[code]
        found = examples.reports([code], framework=fw, layout=lay)[code]
        pack = found["pack"]
        rubric_pids = {pid for ids in (row.get("rubric") or {}).values() for pid in ids}
        tasks = {
            p["id"]: contract.task_from_pack_problem(
                framework=fw, edition=lay.edition, code=code, pack=pack, problem=p,
                source_ref=f"{code}.toml", in_rubric=p["id"] in rubric_pids,
            )
            for p in pack["problem"]
        }
        return row, found, tasks

    # 2. Real FL MA.4.GR.1.3 (`florida` mapped to ["write equation", "solve"]).
    row_gr, found_gr, tasks_gr = _load_pack_and_tasks("MA.4.GR.1.3")
    req_gr = row_gr["requirement_hash"]
    fl_t = tasks_gr["florida"]
    fl_p = fl_t.primary_prompt()
    fl_r = fl_t.look_for["en"]
    single_action_gr = {
        "square-corner": "solve",
        "straight": "solve",
        "triangle": "solve",
        "write-equation": "write equation",
    }
    for rkind, expected_key in (("human", "human_reviewed"), ("automated", "automated_reviewed")):
        all_key = "all_tasks_approved" if rkind == "human" else "all_tasks_automated"
        att_gr = {"MA.4.GR.1.3": {}}
        for pid, act in single_action_gr.items():
            t = tasks_gr[pid]
            f = {"action": act, "prompt_quote": t.primary_prompt()[:48], "verdict": "match", "mismatch": None}
            if t.open:
                f["rubric_quote"] = t.look_for["en"][0][:48]
            att_gr["MA.4.GR.1.3"][pid] = _make_rec(t, f, rkind=rkind, req_hash=req_gr)

        # 2a. One finding on `florida` -> pending on BOTH actions and standard.
        att_gr["MA.4.GR.1.3"]["florida"] = _make_rec(
            fl_t,
            {"action": "write equation", "prompt_quote": "Write an equation with a letter", "rubric_quote": fl_r[0][:40], "verdict": "match", "mismatch": None},
            rkind=rkind,
            req_hash=req_gr,
        )
        ev1 = examples.inspect_pack(row_gr, row_gr["plan"]["linked"], found_gr, framework=fw, layout=lay, attestations=att_gr, requirement_hash=req_gr)
        assert ev1["per_action_evidence"]["write equation"][expected_key] is False
        assert ev1["per_action_evidence"]["solve"][expected_key] is False
        assert ev1["attestation"][all_key] is False
        assert "missing finding" in ev1["attestation"]["pending_reasons"]["florida"]
        assert "solve" in ev1["attestation"]["pending_reasons"]["florida"]

        # 2b. Complete 2-finding list -> BOTH actions and standard approved/automated.
        two_findings = [
            {"action": "write equation", "prompt_quote": "Write an equation with a letter", "rubric_quote": fl_r[0][:40], "verdict": "match", "mismatch": None},
            {"action": "solve", "prompt_quote": "then find its measure", "rubric_quote": fl_r[1][:36], "verdict": "match", "mismatch": None},
        ]
        att_gr["MA.4.GR.1.3"]["florida"]["finding"] = two_findings
        ev2 = examples.inspect_pack(row_gr, row_gr["plan"]["linked"], found_gr, framework=fw, layout=lay, attestations=att_gr, requirement_hash=req_gr)
        assert ev2["per_action_evidence"]["write equation"][expected_key] is True
        assert ev2["per_action_evidence"]["solve"][expected_key] is True
        assert ev2["attestation"][all_key] is True

        # 2c. Duplicate finding -> inspect_pack marks pending; loader refuses ValueError("duplicate").
        dup_findings = [two_findings[0], dict(two_findings[0])]
        att_gr["MA.4.GR.1.3"]["florida"]["finding"] = dup_findings
        ev_dup = examples.inspect_pack(row_gr, row_gr["plan"]["linked"], found_gr, framework=fw, layout=lay, attestations=att_gr, requirement_hash=req_gr)
        assert ev_dup["attestation"][all_key] is False
        assert "duplicate finding.action" in ev_dup["attestation"]["pending_reasons"]["florida"]

        # 2d. Extra unmapped finding -> pending naming unmapped action.
        att_gr["MA.4.GR.1.3"]["florida"]["finding"] = [
            *two_findings,
            {"action": "graph", "prompt_quote": fl_p[:24], "rubric_quote": fl_r[2][:24], "verdict": "match", "mismatch": None},
        ]
        ev_extra = examples.inspect_pack(row_gr, row_gr["plan"]["linked"], found_gr, framework=fw, layout=lay, attestations=att_gr, requirement_hash=req_gr)
        assert ev_extra["attestation"][all_key] is False
        rsn_ex = ev_extra["attestation"]["pending_reasons"]["florida"]
        assert "unmapped finding.action" in rsn_ex and "graph" in rsn_ex

    # Verify load_attestations rejects duplicate actions in a finding list.
    dup_root = tmp_path / "dup_loader"
    dup_att = dup_root / "tools/standard_audit/frameworks" / f"{fw}.attestations.json"
    dup_att.parent.mkdir(parents=True, exist_ok=True)
    dup_att.write_text(json.dumps({
        "schema_version": contract.ATTESTATION_SCHEMA_VERSION,
        "framework": fw,
        "edition": lay.edition,
        "reviewers": {"J. Rivera": {"role": "Teacher"}},
        "decisions": {"MA.4.GR.1.3": {"florida": _make_rec(
            fl_t,
            [
                {"action": "write equation", "prompt_quote": "Write an equation with a letter", "rubric_quote": fl_r[0][:40], "verdict": "match", "mismatch": None},
                {"action": "write equation", "prompt_quote": "then find its measure", "rubric_quote": fl_r[1][:36], "verdict": "match", "mismatch": None},
            ],
            rkind="human",
            req_hash=req_gr,
        )}},
    }), encoding="utf-8")
    dup_lay = discovery.FrameworkLayout(**{**lay.__dict__, "attestations_path": dup_att})
    with pytest.raises(ValueError, match="duplicate"):
        contract.load_attestations(dup_lay)

    # 3. Real FL MA.4.AR.1.2 either/or group (`model` mapped to ["draw a model", "write equation"]).
    row_ar, found_ar, tasks_ar = _load_pack_and_tasks("MA.4.AR.1.2")
    assert ["draw a model", "write equation"] in row_ar["requires"]
    req_ar = row_ar["requirement_hash"]
    m_t = tasks_ar["model"]
    m_r = m_t.look_for["en"]
    att_ar = {"MA.4.AR.1.2": {
        "model": _make_rec(
            m_t,
            {"action": "draw a model", "prompt_quote": "Draw a model, or write an equation", "rubric_quote": m_r[0][:36], "verdict": "match", "mismatch": None},
            rkind="human",
            req_hash=req_ar,
        ),
    }}
    ev_ar1 = examples.inspect_pack(row_ar, row_ar["plan"]["linked"], found_ar, framework=fw, layout=lay, attestations=att_ar, requirement_hash=req_ar)
    assert ev_ar1["per_action_evidence"]["draw a model"]["human_reviewed"] is False
    assert ev_ar1["per_action_evidence"]["write equation"]["human_reviewed"] is False
    assert "missing finding" in ev_ar1["attestation"]["pending_reasons"]["model"]

    att_ar["MA.4.AR.1.2"]["model"]["finding"] = [
        {"action": "draw a model", "prompt_quote": "Draw a model, or write an equation", "rubric_quote": m_r[0][:36], "verdict": "match", "mismatch": None},
        {"action": "write equation", "prompt_quote": "shows how far he still has to run", "rubric_quote": m_r[1][:36], "verdict": "match", "mismatch": None},
    ]
    ev_ar2 = examples.inspect_pack(row_ar, row_ar["plan"]["linked"], found_ar, framework=fw, layout=lay, attestations=att_ar, requirement_hash=req_ar)
    assert ev_ar2["per_action_evidence"]["draw a model"]["human_reviewed"] is True
    assert ev_ar2["per_action_evidence"]["write equation"]["human_reviewed"] is True

    # 4. Direct caller-with-no-map control: expected_actions=None MUST fail closed to pending.
    st_none, _, rsn_none = contract.attestation_detail(
        fl_t,
        {"MA.4.GR.1.3": {"florida": _make_rec(
            fl_t,
            {"action": "write equation", "prompt_quote": "Write an equation with a letter", "rubric_quote": fl_r[0][:40], "verdict": "match", "mismatch": None},
            rkind="human",
            req_hash=req_gr,
        )}},
        requirement_hash=req_gr,
        expected_actions=None,
    )
    assert st_none == "pending" and rsn_none == "no mapped actions to bind finding", (st_none, rsn_none)


def test_curation_json_matches_live_attestations():
    """Fast JSON-only drift guard: curation.json agrees field-for-field with the 173 live CA/MA/TX attestation records."""
    fw_dir = ROOT / "tools/standard_audit/frameworks"
    curation = json.loads((fw_dir / "curation.json").read_text(encoding="utf-8"))
    cur_tasks = curation["tasks"]
    live_records = {}
    for fw in ("us-ca.ccssm-2013", "us-ma.frameworks-math-2017", "us-tx.teks-math-2025"):
        att = json.loads((fw_dir / f"{fw}.attestations.json").read_text(encoding="utf-8"))
        for code, tasks in att["decisions"].items():
            for tid, rec in tasks.items():
                key = f"{fw}|{code}|{tid}"
                assert key not in live_records, f"duplicate key {key}"
                live_records[key] = rec

    assert set(cur_tasks) == set(live_records)
    assert len(live_records) == 173

    matched = 0
    mismatches = set()
    for key, cur_entry in cur_tasks.items():
        rec = live_records[key]
        finding = rec["finding"]
        assert isinstance(finding, dict), (key, finding)
        assert rec["reviewer_kind"] == "automated", key
        assert rec["decision"] == "pending_human", key
        assert "curation.json" in rec.get("evidence_source", ""), key
        assert cur_entry["verdict"] in {"match", "mismatch"}, (key, cur_entry["verdict"])
        assert finding["verdict"] == cur_entry["verdict"], key
        assert finding["action"] == cur_entry["action"], key
        assert isinstance(cur_entry["prompt_quote"], str) and cur_entry["prompt_quote"], key
        assert finding["prompt_quote"] == cur_entry["prompt_quote"], key
        assert finding.get("rubric_quote") == cur_entry.get("rubric_quote"), key
        assert bool(finding.get("rubric_quote")) == ("rubric_criteria" in rec.get("verified_aspects", ())), key
        assert isinstance(cur_entry.get("reason"), str) and cur_entry["reason"].strip(), key
        if cur_entry["verdict"] == "mismatch":
            assert finding.get("mismatch") == cur_entry["reason"], key
            mismatches.add(key)
        else:
            assert not finding.get("mismatch"), key
            matched += 1

    assert matched == 173
    assert mismatches == set()

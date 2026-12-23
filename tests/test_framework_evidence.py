"""Phase 4 (K8-09): Framework-neutral standards evidence across FL, Early Learning, CA, MA, and TX.

Verifies:
- Florida baseline preserved (635 benchmarks: 454 reviewed/demonstrated, 181 planning unreviewed; K-8 298 / 277 proof-linked / 21 rubric-only).
- Real CA, MA, and TX routes, reviewed requirements, checked packs, rubric-only practices/Pre-K, and matrix cases.
- Strict separation of citable, routed, unrouted, reviewed, unreviewed, executed, graded, proof-linked, and rubric-only.
- text_on_pages licensing boundary (CA and MA wording never written into exported maps/JSON/CSV/HTML).
- Duplicate codes across frameworks never cross-credit; practices cannot fabricate automatic proof links.
- Reordered catalogs preserve stable lossless map keys and bookmarks; rendered pages remain Tier 1 clean.
"""
from __future__ import annotations

import copy
import json
import re
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "tools" / "standard_audit"))

import build_map
import build_page
import examples as audit_examples
import lookup
import standards as audit_standards
import verification_matrix as matrix

FL, EARLY, CA, MA, TX = (
    "us-fl.best-math-2025",
    "us-fl.early-learning-math-2017",
    "us-ca.ccssm-2013",
    "us-ma.frameworks-math-2017",
    "us-tx.teks-math-2025",
)


def test_florida_baseline_counts_remain_exact():
    data = audit_standards.checked_index(framework=FL)
    assert (data["parents"], data["benchmarks"], data["reviewed"], data["unreviewed"]) == (144, 635, 454, 181)
    k8 = [r for r in data["rows"] if r["grade"] != 912]
    assert len(k8) == 298
    assert sum(bool(r.get("links")) for r in k8) == 277
    assert sum(bool(r.get("rubric") and not r.get("examples")) for r in k8) == 21


@pytest.mark.parametrize("framework,min_routed,min_reviewed,min_linked,min_rubric", [
    (CA, 15, 3, 2, 1),
    (MA, 15, 4, 2, 2),
    (TX, 18, 4, 3, 1),
    (EARLY, 23, 23, 0, 23),
])
def test_each_non_florida_framework_separates_routed_reviewed_executed_graded_and_rubric(
    framework, min_routed, min_reviewed, min_linked, min_rubric, monkeypatch, tmp_path
):
    book = lookup.catalog(framework)
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    idx0 = audit_standards.checked_index(framework=framework)
    s0 = audit_standards.status_summary(idx0)
    assert s0["framework"] == framework and s0["edition"] == book.data["edition"]
    assert s0["text_on_pages"] is book.text_on_pages
    assert s0["citable"] == len(book.entries)
    assert s0["routed"] >= min_routed and s0["routed"] + s0["unrouted"] == s0["entries"]
    assert s0["reviewed"] >= min_reviewed and s0["reviewed"] + s0["unreviewed"] == s0["entries"]
    assert s0["proof_linked"] >= min_linked and s0["rubric_only"] >= min_rubric
    assert s0["executed"] == s0["proof_linked"] + s0["checked_unproved"]
    assert s0["supported"] <= s0["routed"]
    assert s0["rubric_defined"] >= s0["rubric_only"]
    assert "teacher_reviewed" not in s0
    assert s0["demonstrated"] == s0["reviewed"]
    assert s0["graded"] == 0, "answer box is off so graded count must remain 0"
    for key in (
        "planned", "quarantined", "rubric_defined", "human_reviewed", "stale_reviews",
        "key_verified", "problem_form_verified", "requested_form_verified", "form_verified",
    ):
        assert key in s0 and isinstance(s0[key], int)
    if framework == CA:
        assert (s0["quarantined"], s0["reviewed"], s0["demonstrated"], s0["executed"], s0["proof_linked"]) == (1, 13, 13, 12, 12)
        sp2 = next(r for r in idx0["rows"] if r["code"] == "7.SP.2")
        assert sp2["evidence_kind"] == "quarantined"
        assert not sp2["reviewed"] and not sp2["demonstrated"]
        assert not sp2.get("assignments") and not sp2.get("links")
        assert sp2["static_proofs"] == [] and sp2["exercised_proofs"] == []

    # Unreviewed routed standards must NEVER be labeled reviewed or carry proof links.
    routed_unreviewed = [r for r in idx0["rows"] if r["plan"].get("routed") and not r["reviewed"]]
    if min_routed > min_reviewed:
        assert routed_unreviewed
        assert all(not r.get("links") and not r.get("assignments") for r in routed_unreviewed)

    # Turning answer-box mode on grades every checked pack against responses.tsv and records answer_box=True.
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    idx1 = audit_standards.checked_index(framework=framework)
    s1 = audit_standards.status_summary(idx1)
    assert idx1["runtime"]["answer_box"] is True
    assert s1["graded"] == s1["executed"]

    # Licensing enforcement: text_on_pages=False frameworks keep catalog wording out of every exported file.
    out = tmp_path / framework
    audit_standards.export_map(out, framework=framework)
    if not book.text_on_pages:
        assert all(r["summary"] == "" for r in idx1["rows"])
        exported_html = (out / "capabilities.html").read_text(encoding="utf-8")
        exported_csv = (out / "benchmark-plan.csv").read_text(encoding="utf-8")
        sample_prose = next(e["text"][:45] for e in book.entries if len(e["text"]) > 50 and e["kind"] == "standard")
        assert sample_prose not in exported_html and sample_prose not in exported_csv


def test_practices_and_duplicate_codes_cannot_cross_credit_or_fabricate_auto_grades(monkeypatch):
    # Practices are strictly rubric-only: attaching a bound capability or checked example must be refused.
    ca_review = audit_standards._load_framework_review(CA)
    bad_review = copy.deepcopy(ca_review)
    bad_review["MP.1"]["bound"] = ["add"]
    bad_review["MP.1"]["examples"] = {"plan a solution path": ["plan-entry"]}
    with monkeypatch.context() as patch:
        patch.setattr(audit_standards, "_load_framework_review", lambda fw, **_kw: bad_review if fw == CA else {})
        with pytest.raises(ValueError, match="rubric-only"):
            audit_standards.build(CA)

    # Duplicate code across CA and MA (`MP.1`): MA pack citing CA's MP.1 must be refused when checked for MA.
    ca_idx = audit_standards.checked_index(framework=CA)
    ca_mp1 = next(r for r in ca_idx["rows"] if r["code"] == "MP.1")
    ca_found = audit_examples.reports(["MP.1"], framework=CA)["MP.1"]
    with pytest.raises(ValueError, match=re.escape(MA)):
        audit_examples.check(ca_mp1, [], ca_found, framework=MA)


def test_reordered_catalogs_preserve_stable_map_keys_and_bookmarks():
    order_a = build_map.data(frameworks=[FL, CA, MA, TX, EARLY])["frameworks"]
    order_b = build_map.data(frameworks=[TX, MA, EARLY, CA, FL])["frameworks"]
    by_a = {fw["id"]: fw for fw in order_a}
    by_b = {fw["id"]: fw for fw in order_b}
    assert set(by_a) == set(by_b)
    for fw_id in by_a:
        assert by_a[fw_id]["details"] == by_b[fw_id]["details"], fw_id
        assert by_a[fw_id]["grades"] == by_b[fw_id]["grades"], fw_id
        assert by_a[fw_id]["standards"] == by_b[fw_id]["standards"], fw_id
        # Every detail key is unique within its framework so `#<fw>/<key>` bookmarks are lossless.
        keys = [d["key"] for d in by_a[fw_id]["details"].values()]
        assert len(keys) == len(set(keys)), fw_id


def test_ca_ma_and_tx_reviewed_packs_render_clean_tier1_pages_without_florida_or_wasm():
    sample_packs = [
        (CA, ROOT / "tests/fixtures/frameworks/ca/7.G.6.toml", "California Common Core standards"),
        (CA, ROOT / "tests/fixtures/frameworks/ca/MP.1.toml", "California Standards for Mathematical Practice"),
        (MA, ROOT / "tests/fixtures/frameworks/ma/PK.CC.A.1.toml", "Massachusetts Mathematics Framework standards"),
        (TX, ROOT / "tests/fixtures/frameworks/tx/tx_111_31_d_5_C.toml", "Texas Essential Knowledge and Skills"),
        (TX, ROOT / "tests/fixtures/frameworks/tx/tx_111_26_b_1_A.toml", "Texas mathematical process standards"),
    ]
    for fw, path, expected_heading in sample_packs:
        html = build_page.build(str(path))
        assert expected_heading in html, (fw, path.name)
        assert "Florida" not in html and "B.E.S.T." not in html, (fw, path.name)
        assert "kit-grader-wasm" not in html and "kit-core" not in html, "ordinary Tier 1 page must carry zero runtime WASM/grader"


def test_ca_ma_tx_matrices_pass_all_cases_and_keep_uncovered_standards_untested(monkeypatch):
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    for fw in (CA, MA, TX):
        data = matrix.build(fw)
        assert data["cases"] and data["notApplicable"], fw
        assert not list(matrix.case_failures(data["cases"], data["controls"], answer_box=True)), fw
        assert not list(matrix.mismatches(data)), fw
        assert not list(matrix.stale_reasons(data, fw, answer_box=True)), fw
        # Uncovered standards remain honestly reported as untested by failures().
        assert any("has no examples" in msg for msg in matrix.failures(data)), fw

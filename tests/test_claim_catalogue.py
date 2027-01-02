"""Validate the product-neutral claim catalogue and mutation control sites."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOGUE = ROOT / "tools/standard_audit/claim_catalogue.json"
ALLOWED_AXIOMS = ["propext", "Quot.sound", "Classical.choice"]


def test_claim_catalogue_structure_and_honest_review_states():
    data = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    assert data["schema_version"] == 1
    assert data["allowed_axioms"] == ALLOWED_AXIOMS
    assert data["reader_judgment_scope"] == "nonmathematical_content_only"
    assert set(data["publication_blocks"]) >= {"pending_approval", "stale_proof", "unknown_verdict"}
    assert (ROOT / data["comparator_config"]).is_file()

    families = data["families"]
    assert len(families) == 9
    assert [f["order"] for f in families] == list(range(1, 10))
    assert len({f["id"] for f in families}) == 9

    for fam in families:
        review = fam["review_state"]
        assert set(review) == {"statement_review", "theorem_replay", "instance_checks", "prose_review"}
        # No family may claim theorem_replay == "proved" without a recorded Lean declaration.
        if review["theorem_replay"] == "proved":
            assert fam["lean_declaration"]
        else:
            assert fam["lean_declaration"] is None

    by_id = {f["id"]: f for f in families}
    assert by_id["step_chains.linear.v1"]["order"] == 1
    assert by_id["step_chains.linear.v1"]["status"] == "certificate_checked"
    assert by_id["step_chains.linear.v1"]["review_state"]["statement_review"] == "approved_astra"
    assert by_id["step_chains.linear.v1"]["review_state"]["theorem_replay"] == "pending_owner_approval"
    assert len(by_id["step_chains.linear.v1"]["claims"]) == 10
    for claim in by_id["step_chains.linear.v1"]["claims"]:
        assert claim["statement_approval"] == "approved_astra", claim["id"]

    assert by_id["algebraic_roots.sturm.v1"]["order"] == 2
    assert by_id["algebraic_roots.sturm.v1"]["status"] == "certificate_checked"
    assert by_id["algebraic_roots.sturm.v1"]["review_state"]["statement_review"] == "approved_astra"
    assert by_id["algebraic_roots.sturm.v1"]["review_state"]["theorem_replay"] == "pending_owner_approval"
    assert len(by_id["algebraic_roots.sturm.v1"]["claims"]) == 4
    sturm_claims = {c["id"]: c for c in by_id["algebraic_roots.sturm.v1"]["claims"]}
    for claim in by_id["algebraic_roots.sturm.v1"]["claims"]:
        assert claim["statement_approval"] == "approved_astra", claim["id"]
    iu = sturm_claims["algebraic_roots.sturm.v1.interval_uniqueness"]
    assert "every open gap and tail has zero roots" in iu["hypotheses"]
    assert "0 Sturm variation drop" not in iu["hypotheses"]

    assert by_id["periodic_trig.radians.v1"]["status"] == "untrusted_search"
    assert by_id["exponential_inequalities.real.v1"]["status"] == "untrusted_search"

    for fam_id in ("step_chains.linear.v1", "algebraic_roots.sturm.v1"):
        for claim in by_id[fam_id]["claims"]:
            assert {
                "id",
                "version",
                "hypotheses",
                "conclusion",
                "completeness",
                "theorem",
                "checker",
                "statement_approval",
            } <= set(claim)


def test_mutation_controls_match_live_rust_and_catalogue():
    sys.path.insert(0, str(ROOT / "tools"))
    try:
        import step_chain_mutations
        import sturm_mutations
    finally:
        sys.path.pop(0)

    data = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    by_id = {f["id"]: f for f in data["families"]}

    assert len(sturm_mutations.CONTROLS) == 10
    assert sturm_mutations.validate_sites() == []
    expected_sturm = [f"tools/sturm_mutations.py:{c[0]}" for c in sturm_mutations.CONTROLS]
    assert by_id["algebraic_roots.sturm.v1"]["mutation_controls"] == expected_sturm

    assert len(step_chain_mutations.CONTROLS) == 12
    assert step_chain_mutations.validate_sites() == []
    expected_step = [f"tools/step_chain_mutations.py:{c[0]}" for c in step_chain_mutations.CONTROLS]
    assert by_id["step_chains.linear.v1"]["mutation_controls"] == expected_step

"""Verify the M0/M1 Florida B.E.S.T. frozen-five workbook pilot artifacts against source TOMLs, catalogue, and SymPy."""
import json
import re
import subprocess
import tomllib
from pathlib import Path

import sympy as sp

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DOC = ROOT / "docs/proved-item-schema.md"
SLICE_PATH = ROOT / "samples/workbook-pilot/slice.json"
KEY_JSON_PATH = ROOT / "samples/workbook-pilot/answer-key.json"
KEY_MD_PATH = ROOT / "samples/workbook-pilot/answer-key.md"
CATALOGUE_PATH = ROOT / "tools/standard_audit/claim_catalogue.json"

FROZEN_ORDER = [
    ("shift-scale", "MA.7.AR.2.2", "direct", "1", 0),
    ("negative-scale", "MA.7.AR.2.1", "direct", "x <= -5/4", 2),
    ("rational", "MA.8.AR.2.1", "backwards", "3", 0),
    ("every", "MA.8.AR.2.1", "always", "all", 0),
    ("none", "MA.8.AR.2.1", "cases", "none", 0),
]


def _parse_relation_sympy(stmt: str, var_name: str):
    x = sp.Symbol(var_name, real=True)
    stmt = re.sub(r"(\d+/\d+)([a-zA-Z])", r"(\1)*\2", stmt)
    for op, builder in (
        ("<=", sp.Le),
        (">=", sp.Ge),
        ("<", sp.Lt),
        (">", sp.Gt),
        ("=", sp.Eq),
    ):
        if op in stmt:
            lhs_s, rhs_s = stmt.split(op, 1)
            transformations = (
                sp.parsing.sympy_parser.standard_transformations
                + (sp.parsing.sympy_parser.implicit_multiplication_application,)
            )
            lhs = sp.parsing.sympy_parser.parse_expr(
                lhs_s.strip(), local_dict={var_name: x}, transformations=transformations
            )
            rhs = sp.parsing.sympy_parser.parse_expr(
                rhs_s.strip(), local_dict={var_name: x}, transformations=transformations
            )
            return x, builder(lhs, rhs)
    raise AssertionError(f"Unrecognized relation in {stmt!r}")


def _toml_items(rel_path: str) -> dict[str, dict]:
    data = tomllib.loads((ROOT / rel_path).read_text(encoding="utf-8"))
    out = {}
    for q in data.get("problem", []):
        if "id" in q:
            out[q["id"]] = q
    return out


def test_frozen_five_slice_matches_source_tomls_exactly():
    slice_data = json.loads(SLICE_PATH.read_text(encoding="utf-8"))
    assert slice_data["product_kind"] == "workbook"
    assert slice_data["benchmark_framework"] == "us-fl.best-math-2025"
    assert slice_data["planned_count"] == len(slice_data["items"]) == 5
    assert slice_data["reader_judgment_scope"] == "nonmathematical_content_only"

    for item, (eid, ebench, eform, ebox, erev) in zip(slice_data["items"], FROZEN_ORDER, strict=True):
        assert item["item_id"] == eid
        assert item["benchmark"] == ebench
        assert item["layout"] == eform
        assert item["expected_answer_box"] == ebox
        assert item["expected_reversals"] == erev
        src = _toml_items(item["source_fixture"])[eid]
        assert item["prompt"] == src["text"]["en"], eid
        assert item["work"] == src["work"]["en"], eid
        assert item["expected_answer_box"] == src["answer"], eid
        assert item["layout"] == src["form"], eid

    assert slice_data["items"][0]["task"]["require_substitution_check"] is True


def test_workbook_pilot_artifacts_and_cli_verifier():
    for path in (SCHEMA_DOC, SLICE_PATH, KEY_JSON_PATH, KEY_MD_PATH, CATALOGUE_PATH):
        assert path.is_file(), f"missing {path}"

    catalogue = json.loads(CATALOGUE_PATH.read_text(encoding="utf-8"))
    key_data = json.loads(KEY_JSON_PATH.read_text(encoding="utf-8"))

    family = next(f for f in catalogue["families"] if f["id"] == "step_chains.linear.v1")
    known_claims = {c["id"] for c in family["claims"]}
    assert key_data["publication_gate"]["publication_ready"] is False
    assert len(key_data["items"]) == 5
    for item in key_data["items"]:
        assert item["status"] == "certificate-checked"
        assert item["completeness_claim_id"] in known_claims
        for step in item["steps"]:
            assert step["claim_id"] == f"step_chains.linear.v1.{step['rule']}"
            assert step["claim_id"] in known_claims
        if item["item_id"] == "shift-scale":
            assert item["substitution_check"] is not None
            assert item["substitution_claim_id"] == "step_chains.linear.v1.substitution_check"
        if item["item_id"] == "negative-scale":
            assert item["sign_reversals"] == 2

    done = subprocess.run(
        ["node", "tools/workbook_key_pilot.mjs", "--verify"],
        cwd=ROOT,
        text=True,
        capture_output=True,
        check=False,
    )
    assert done.returncode == 0, f"{done.stdout}\n{done.stderr}"
    assert "Verified 5 of 5 certified pilot items" in done.stdout


def test_workbook_pilot_answers_match_sympy_oracle():
    key_data = json.loads(KEY_JSON_PATH.read_text(encoding="utf-8"))
    assert len(key_data["items"]) == 5

    for item in key_data["items"]:
        var_name = item["variable"]
        x, rel = _parse_relation_sympy(item["resolved_statement"], var_name)
        sympy_set = sp.solveset(rel, x, domain=sp.S.Reals)

        if item["outcome"] == "all":
            assert sympy_set == sp.S.Reals, (item["item_id"], sympy_set)
            assert item["formatted"] == "(-∞, ∞)"
            assert item["answer_box"] == "all"
        elif item["outcome"] == "empty":
            assert sympy_set == sp.S.EmptySet, (item["item_id"], sympy_set)
            assert item["formatted"] == "∅"
            assert item["answer_box"] == "none"
        else:
            assert item["outcome"] == "isolated"
            fmt = item["formatted"].replace("≤", "<=").replace("≥", ">=")
            _, claimed_rel = _parse_relation_sympy(fmt, var_name)
            claimed_set = sp.solveset(claimed_rel, x, domain=sp.S.Reals)
            assert claimed_set == sympy_set, (item["item_id"], claimed_set, sympy_set)

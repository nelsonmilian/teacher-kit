"""A review earns credit only for the action it names, both on worksheet packs (standards.check_examples)
and on the verification matrix (verification_matrix.build).
Where nothing says which action a task shows, a review stays pending and says why."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
for p in (ROOT / "src", ROOT / "tools", ROOT / "tools/standard_audit"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import contract  # noqa: E402
import discovery  # noqa: E402
import examples  # noqa: E402
import lookup  # noqa: E402
import standards  # noqa: E402
import verification_matrix as matrix  # noqa: E402

FL, CA = lookup.FLORIDA, "us-ca.ccssm-2013"


def _approval(task, action, requirement_hash):
    """A registered human's approval, complete in every part, so that only the action it names can be wrong."""
    finding = {"action": action, "prompt_quote": task.primary_prompt()[:48], "verdict": "match", "mismatch": None}
    aspects = ["prompt_matches_action", "form_matches_prompt"]
    if task.open:
        finding["rubric_quote"] = task.look_for["en"][0][:48]
        aspects.append("rubric_criteria")
    record = dict(reviewer="J. Rivera", reviewer_kind="human", decision="approved", reviewed_at="2026-12-22",
                  provenance="classroom review", content_hash=task.semantic_hash(), requirement_hash=requirement_hash,
                  verified_aspects=aspects, finding=finding)
    assert contract.attestation_evidence_reason(task, record, expected_actions=[action]) is None
    return record


def _save(layout, decisions):
    layout.attestations_path.write_text(json.dumps(dict(
        schema_version=2, framework=layout.framework, edition=layout.edition,
        reviewers=["J. Rivera"], decisions=decisions)), encoding="utf-8")


@pytest.mark.parametrize("code, action_map, approved", [
    ("MA.8.AR.2.3", {"square": "find every real solution", "cube": "find every real solution", "zero": "find every real solution", "exact": "find every real solution"}, True),
    ("MA.8.AR.2.3", {"square": "graph", "cube": "graph", "zero": "graph", "exact": "graph"}, False),
    ("MA.7.AR.2.2", {"shift-scale": "solve", "tickets": "solve", "grouped": "solve", "write-story": "write equation"}, True),
    ("MA.7.AR.2.2", {"shift-scale": "solve", "tickets": "solve", "grouped": "solve", "write-story": "solve"}, False),
    ("MA.7.AR.2.2", {"shift-scale": "graph", "tickets": "graph", "grouped": "graph", "write-story": "graph"}, False),
])
def test_migrated_pack_review_is_bound_to_its_mapped_action(tmp_path, code, action_map, approved):
    index = standards.build(FL)
    index["rows"] = [row for row in index["rows"] if row["code"] == code]
    [row] = index["rows"]
    live = discovery.resolve(FL)
    for path in (live.manifest_path, live.routes_path, live.review_path, live.responses_path, live.root / row["fixture"]):
        (tmp_path / path.relative_to(live.root)).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, tmp_path / path.relative_to(live.root))
    layout = discovery.resolve(FL, root=tmp_path, standards_dir=lookup.STANDARDS)
    found = examples.reports([code], framework=FL, layout=layout)[code]
    pack = found["pack"]
    rubric_ids = {pid for ids in (row.get("rubric") or {}).values() for pid in ids}
    _save(layout, {
        code: {
            p["id"]: _approval(
                contract.task_from_pack_problem(
                    framework=FL, edition=layout.edition, code=code, pack=pack, problem=p,
                    source_ref=row["fixture"], typed_responses=found["responses"].get(p["id"]),
                    in_rubric=p["id"] in rubric_ids, answer_box=found["answer_box"],
                ),
                action_map[p["id"]],
                row["requirement_hash"],
            )
            for p in pack["problem"]
        }
    })

    standards.check_examples(index, root=tmp_path, standards_dir=lookup.STANDARDS)

    got = row["attestation"]
    assert got["all_tasks_approved"] is approved, got
    if not approved:
        assert got["pending"] >= 1, got
        assert got.get("pending_reasons"), got


def test_matrix_review_without_a_mapped_action_stays_pending(tmp_path):
    """No open matrix row records its action: neither a made-up one, nor another action of its standard,
    nor the one its prompt seems to ask for can earn credit."""
    live = discovery.resolve(CA)
    for path in (live.manifest_path, live.routes_path, live.review_path):
        (tmp_path / path.relative_to(live.root)).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, tmp_path / path.relative_to(live.root))
    for folder in (live.verification_dir, live.applicability_dir):
        shutil.copytree(folder, tmp_path / folder.relative_to(live.root))
    layout = discovery.resolve(CA, root=tmp_path, standards_dir=lookup.STANDARDS)
    named = {
        ("4.MD.3", "A rectangle is 11 ft long"): "zzz",
        ("5.MD.5.b", "A right rectangular prism has edges 7"): "explain base area volume relationship",
        ("G-GMD.3", "A square pyramid has base area 54"): "find pyramid volume",
    }
    requirement = {row["code"]: row.get("requirement_hash") for row in standards.build(CA)["rows"]}
    decisions, reviewed = {}, set()
    for case in matrix.load_cases(layout.verification_dir, set(requirement)):
        action = next((a for (code, start), a in named.items() if case["code"] == code and case["prompt"].startswith(start)), None)
        if action:
            task = contract.task_from_matrix_case(framework=CA, edition=layout.edition, case=case)
            assert task.open, task.task_id
            decisions.setdefault(task.code, {})[task.task_id] = _approval(task, action, requirement[task.code])
            reviewed.add((task.code, task.primary_prompt()))
    assert len(reviewed) == len(named)
    _save(layout, decisions)

    data = matrix.build(CA, root=tmp_path, standards_dir=lookup.STANDARDS)

    got = [case["alignment"] for case in data["cases"] if (case["code"], case["prompt"]) in reviewed]
    assert len(got) == len(named)
    assert [(a["status"], a["credit"]) for a in got] == [("rubric", False)] * len(named), got
    assert all(any("reason" in key and why for key, why in a.items()) for a in got), got


def test_matrix_review_with_semantics_action_binds_authoritatively(tmp_path):
    """A matrix row with structured semantics binds finding.action authoritatively to semantics.action."""
    live = discovery.resolve(CA)
    layout = live
    requirement = {row["code"]: row.get("requirement_hash") for row in standards.build(CA)["rows"]}
    rect_case = next(
        case for case in matrix.load_cases(layout.verification_dir, set(requirement))
        if case["code"] == "4.MD.3" and case["prompt"].startswith("Find the area of a rectangle with width 9")
    )
    task = contract.task_from_matrix_case(framework=CA, edition=layout.edition, case=rect_case)
    assert (task.semantics or {}).get("action") == "polygon.area"
    sem_act = task.semantics["action"]
    for wrong_act in ("zzz", "geometry.perimeter"):
        att = {task.code: {task.task_id: _approval(task, wrong_act, requirement[task.code])}}
        st, _, reason = contract.attestation_detail(
            task, att, requirement_hash=requirement[task.code], expected_actions=[(sem_act, {sem_act})]
        )
        assert st == "pending" and reason and "finding.action" in reason, (wrong_act, st, reason)
    ok_att = {task.code: {task.task_id: _approval(task, sem_act, requirement[task.code])}}
    st_ok, _, reason_ok = contract.attestation_detail(
        task, ok_att, requirement_hash=requirement[task.code], expected_actions=[(sem_act, {sem_act})]
    )
    assert st_ok == "approved" and reason_ok is None, (st_ok, reason_ok)

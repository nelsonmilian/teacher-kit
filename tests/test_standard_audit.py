"""The standards map: what each benchmark requires and which proofs of the Rust engine it rests on."""
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import files
import standards
sys.path.pop(0)


def test_repository_proof_check_is_explicit_and_propagates_failure(monkeypatch):
    import importlib.util
    spec = importlib.util.spec_from_file_location("repository_checks", HERE.parent / "check.py")
    checks = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checks)
    commands = []
    # One step: Lean proves the translated Rust, with the tools a kept installation holds.
    proof = [sys.executable, "tools/standard_audit/rust_proof/reproduce_macos.py", "--keep"]
    failures = {}

    def run(command):
        commands.append(command)
        return failures.get(command[1], 0)

    monkeypatch.setattr(checks, "run", run)
    assert checks.main([]) == 0
    assert not any("standard_audit" in part for command in commands for part in command)
    failures[proof[1]] = 9
    assert checks.main(["--proof"]) == 9
    assert commands[-1] == proof
    failures.clear()
    assert checks.main(["--proof"]) == 0
    assert [c for c in commands if any("standard_audit" in part for part in c)] == [proof, proof]
    with pytest.raises(SystemExit):
        checks.main(["--prooof"])


def test_standards_keep_action_requirements_and_untested_work_separate(monkeypatch):
    index = standards.build()
    assert (index["parents"], index["benchmarks"], index["reviewed"], index["unreviewed"]) == (144,635,635,0)
    rows = {r["code"]:r for r in index["rows"]}
    assert ["symbols","graph"] in rows["MA.7.AR.2.1"]["requires"]
    assert ["symbols","graph"] in rows["MA.912.AR.2.6"]["requires"]
    eight = rows["MA.8.AR.2.2"]["requires"]
    assert ["symbols"] in eight and ["graph"] in eight
    assert rows["MA.6.AR.2.4"]["candidate"] and not rows["MA.6.AR.2.4"]["links"]
    assert len([r for r in rows.values() if r.get("links")]) == 5
    # Every benchmark says what the student hands in, within what limits, and what a check must still establish.
    for code, r in rows.items():
        actions = [a for group in r["requires"] for a in group]
        assert r["reviewed"] and actions and len(actions) == len(set(actions)), code
        assert all(a == a.strip() and a and not a.endswith(".") and len(a.split()) <= 7 for a in actions), code
        assert all(len(r[k]) > 11 and r[k].endswith(".") and r[k] == r[k].strip() for k in ("scope", "remaining")), code
        assert "DRAFT" not in r["scope"]+r["remaining"], code
    assert rows["MA.K.NSO.2.2"]["requires"] == [["show with objects"], ["draw"], ["write expression", "write equation"]]
    assert rows["MA.4.FR.2.2"]["requires"] == [["add"], ["subtract"]]
    standards.check_examples(index)
    rows["MA.8.AR.2.2"]["examples"] = ["square"]
    with pytest.raises(ValueError, match="misclassified"):
        standards.check_examples(index)
    monkeypatch.setitem(standards.PROOFS, "one unknown", ("VerifiedInput", "not_a_theorem"))
    with pytest.raises(ValueError, match="Missing audited theorem"):
        standards.build()


def test_action_index_separates_checked_assignments_from_proof_records(tmp_path):
    index = standards.checked_index()
    assert index["implementation"] is None
    assert index["runtime"]["wasm"] == files.digest(files.WASM)
    rows = {r["code"]: r for r in index["rows"]}
    assert rows["MA.8.AR.2.3"]["assignments"]["square"] == "x^2=225"
    assert "assignments" not in rows["MA.6.AR.2.4"]
    report = tmp_path/"partial.json"
    report.write_text('{"inputs":{}}')
    with pytest.raises(RuntimeError, match="Stale sources"):
        standards.checked_index(report)

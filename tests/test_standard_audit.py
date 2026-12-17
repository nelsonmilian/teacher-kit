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
    failures, boxes = {}, set()

    def run(command, env=None):
        commands.append(command)
        boxes.add(env["KIT_ANSWER_BOX"])
        return failures.get(command[1], 0)

    monkeypatch.setattr(checks, "run", run)
    # The answer box is off unless asked for, whatever runs: --answer-box (or KIT_ANSWER_BOX=1) turns it on.
    monkeypatch.delenv("KIT_ANSWER_BOX", raising=False)
    assert checks.main([]) == 0 and boxes == {"0"}
    assert checks.main(["--release"]) == 0 and boxes == {"0"}
    assert checks.main(["--answer-box"]) == 0 and boxes == {"0", "1"}
    boxes.clear()
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    assert checks.main([]) == 0 and boxes == {"1"}
    monkeypatch.delenv("KIT_ANSWER_BOX")
    commands.clear()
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
    # The browser gate is a smoke test; the sweep, every other page and pack, runs on demand and before a release.
    browser = [["-m", "browser and not sweep"], ["-m", "browser and sweep"]]
    for flags, ran in (([], []), (["--browser"], browser[:1]), (["--sweep"], browser[1:]), (["--browser", "--sweep"], browser)):
        commands.clear()
        assert checks.main(flags) == 0
        assert [c[-2:] for c in commands if "-m" in c and "browser" in c[-1] and c[-1] != "not browser"] == ran, flags
    # The release gate ends with the browser gate, the sweep, a proof record that is fresh, and the maps built from it.
    commands.clear()
    assert checks.main(["--release"]) == 0
    record = "dist/standard-audit/rust-proof.json"
    assert [commands[-4][-2:], commands[-3][-2:]] == browser
    assert commands[-2] == [*proof, "--workers", "4", "--report", record, "--if-stale"]
    assert commands[-1] == [sys.executable, "tools/standard_audit/standards.py", "--export", "dist/standard-audit",
                            "--rust-report", record]
    # A proof that fails stops the gate before any map is built.
    failures[proof[1]] = 9
    assert checks.main(["--release"]) == 9 and commands[-1][1] == proof[1]


def test_standards_keep_action_requirements_and_untested_work_separate(monkeypatch):
    index = standards.build()
    assert (index["parents"], index["benchmarks"], index["reviewed"], index["unreviewed"]) == (144,635,635,0)
    rows = {r["code"]:r for r in index["rows"]}
    assert ["symbols","graph"] in rows["MA.7.AR.2.1"]["requires"]
    assert ["symbols","graph"] in rows["MA.912.AR.2.6"]["requires"]
    eight = rows["MA.8.AR.2.2"]["requires"]
    assert ["symbols"] in eight and ["graph"] in eight
    assert rows["MA.912.AR.2.1"]["candidate"] and not rows["MA.912.AR.2.1"]["links"]
    assert rows["MA.6.AR.2.3"]["plan"]["linked"] == ["multiply"]
    assert not rows["MA.6.AR.2.3"]["candidate"] and "linear.solve" not in rows["MA.6.AR.2.3"]["plan"]["linked"]
    assert rows["MA.6.AR.2.4"]["plan"]["linked"] == ["missing", "add", "multiply"]
    assert not rows["MA.6.AR.2.4"]["candidate"] and "linear.solve" not in rows["MA.6.AR.2.4"]["plan"]["linked"]
    # Five benchmarks are linked through lessons the engine generates. The rest each have their own pack.
    assert len([r for r in rows.values() if r.get("links")]) == 278
    assert len([r for r in rows.values() if isinstance(r.get("examples"), dict) and r["examples"]]) == 273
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
    # Preserve the original candidate-only negative control on MA.6.AR.2.4, and refuse mixing candidate with bound.
    bound_entry = standards.REVIEW["MA.6.AR.2.4"]
    original = standards.entry(
        77, ["find missing positive rational"],
        "Any missing position, all four operations, fractions and decimals.",
        "Handle a variable divisor separately with a domain guard. Check positivity and requested notation.",
        candidate=["linear.solve"],
    )
    with monkeypatch.context() as patch:
        review = dict(standards.REVIEW)
        review["MA.6.AR.2.4"] = original
        patch.setattr(standards, "REVIEW", review)
        cand_rows = {r["code"]: r for r in standards.build()["rows"]}
        assert cand_rows["MA.6.AR.2.4"]["candidate"] == ["linear.solve"] and not cand_rows["MA.6.AR.2.4"]["links"]
        review["MA.6.AR.2.4"] = dict(bound_entry, candidate=["linear.solve"])
        with pytest.raises(ValueError, match="Review the evidence for MA.6.AR.2.4"):
            standards.build()
    monkeypatch.setitem(standards.PROOFS, "one unknown", ("VerifiedInput", "not_a_theorem"))
    with pytest.raises(ValueError, match="Missing audited theorem"):
        standards.build()


def test_action_index_separates_checked_assignments_from_proof_records(tmp_path):
    index = standards.checked_index()
    assert index["implementation"] is None
    assert index["runtime"]["wasm"] == files.digest(files.WASM)
    rows = {r["code"]: r for r in index["rows"]}
    assert rows["MA.8.AR.2.3"]["assignments"]["square"] == "x^2=225"
    assert "assignments" not in rows["MA.912.AR.2.1"]
    assert set(rows["MA.6.AR.2.3"]["assignments"]) == {"negative-factor", "variable-right", "dive", "sign-mistake"}
    assert set(rows["MA.6.AR.2.4"]["assignments"]) == {
        "minuend-fraction", "addend-decimal", "subtrahend-decimal",
        "factor-fraction", "dividend-decimal", "divisor-fraction",
    }
    report = tmp_path/"partial.json"
    report.write_text('{"inputs":{}}')
    with pytest.raises(RuntimeError, match="Stale sources"):
        standards.checked_index(report)


def test_the_map_cites_the_claims_that_the_judge_accepts():
    from tools.standard_audit.rust_proof import verify

    assert standards.PROOFS == {name.replace("_", " "): pair for name, pair in verify.CLAIMS.items()}
    proofs = standards.build()["proofs"]
    assert len(proofs) == 145
    for name, proof in proofs.items():
        assert proof["claim"] == "Kit." + name.replace(" ", "_")
        assert proof["stated"] == "tools/standard_audit/rust_proof/Claims.lean"
        assert f"def _root_.Claims.{proof['claim'][4:]} : Prop :=" in (files.ROOT / proof["stated"]).read_text()
    # The page names a claim of the statement list, never a theorem buried in a proof file.
    page = (files.HERE / "capability_map.html").read_text()
    assert ".theorem" not in page and page.count("].claim)") == 3


def test_each_linked_linear_benchmark_exercises_the_canonical_reader():
    rows = {r["code"]: r for r in standards.checked_index()["rows"]}
    for row in rows.values():
        if "linear grammar" in row.get("links", []):
            assert row["readers"].keys() == row["assignments"].keys()
            assert "canonical" in row["readers"].values()
        else:
            assert "readers" not in row
    for code, general in [("MA.7.AR.2.1", "reverse"), ("MA.7.AR.2.1", "difference"),
                          ("MA.7.AR.2.2", "noon"), ("MA.8.AR.2.2", "ray")]:
        assert rows[code]["readers"][general] == "general"
        assert rows[code]["readers"][general + "-compact"] == "canonical"


def test_general_reader_alone_cannot_support_a_linear_grammar_link():
    index = standards.build()
    row = next(r for r in index["rows"] if r["code"] == "MA.8.AR.2.2")
    row["examples"] = ["ray"]
    with pytest.raises(ValueError, match="canonical"):
        standards.check_examples(index)


@pytest.mark.parametrize("label", [None, "unknown"])
def test_a_missing_or_unrecognized_reader_invalidates_the_evidence(monkeypatch, label):
    import json
    import subprocess

    run = subprocess.check_output

    def corrupt_one_report(command, **kwargs):
        text = run(command, **kwargs)
        if command[-1] == "pack-json":
            results = json.loads(text)
            for result in results:
                if result["id"] == "difference":
                    if label is None:
                        del result["linear_reader"]
                    else:
                        result["linear_reader"] = label
            return json.dumps(results)
        return text

    monkeypatch.setattr(subprocess, "check_output", corrupt_one_report)
    with pytest.raises(ValueError, match="linear reader in difference"):
        standards.checked_index()

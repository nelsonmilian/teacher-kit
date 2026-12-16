"""The inexpensive proof-runner checks work without a Rust or Lean toolchain."""
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
try:
    from tools.standard_audit.rust_proof import reproduce_macos, verify
finally:
    sys.path.pop(0)


def test_rust_translation_uses_the_entire_certificate_module_and_each_mutation_is_unique(tmp_path):
    verify.copy_sources(tmp_path)
    assert (tmp_path / "Linear.lean").read_bytes() == verify.LINEAR.read_bytes()
    assert "namespace Decode" in (tmp_path / "Linear.lean").read_text()
    assert sorted(p.stem for p in tmp_path.glob("*.lean")) == sorted(verify.THEOREMS)
    for file, before, after, module, _ in verify.CONTROLS:
        assert verify.SOURCES[file].read_bytes().count(before) == 1
        assert before != after and module in verify.THEOREMS


def test_isolated_setup_fetches_imports_for_the_selected_checks(tmp_path):
    backend = tmp_path / "Aeneas"
    backend.mkdir()
    (backend / "Test.lean").write_text("public import Batteries.Data.List.Basic\n")
    modules = reproduce_macos.imports
    classroom = modules(tmp_path, "certificates")
    assert {"Mathlib.Data.Rat.Cast.Order", "Mathlib.Data.Rat.Lemmas",
            "Mathlib.Topology.Instances.NNReal.Lemmas"} <= classroom
    assert "Batteries.Data.List.Basic" not in classroom
    translated = modules(tmp_path, "rust")
    assert {"Mathlib.Data.Rat.Lemmas", "Batteries.Data.List.Basic"} <= translated
    assert modules(tmp_path, "all") == classroom | translated
    assert "Mathlib.Data.Nat.Choose.Basic" not in classroom
    assert "Mathlib.Data.Nat.Choose.Basic" in modules(tmp_path, "certificates", calculations=True)


def test_missing_and_unproved_implementation_claims_fail():
    good = "".join(f"'TeacherKit.Elimination.{name}' depends on axioms: [propext]\n"
                   for name in verify.THEOREMS["Elimination"][1])
    verify.validate(good, "Elimination")
    with pytest.raises(verify.VerificationError, match="exact_real"):
        verify.validate("\n".join(good.splitlines()[:-1]), "Elimination")
    with pytest.raises(verify.VerificationError, match="sorryAx"):
        verify.validate(good.replace("propext", "sorryAx"), "Elimination")


def test_control_requires_proof_failure_in_the_intended_case(tmp_path):
    def check(status, message):
        return verify.run([sys.executable, "-c", f"print({message!r}); raise SystemExit({status})"],
                          tmp_path, None, expect_case="Le")

    proof_failure = "error: unsolved goals\ncase Le"
    assert check(1, proof_failure).strip() == proof_failure
    for status, message in [(0, proof_failure), (1, "error: missing input"),
                            (1, "error: unsolved goals\ncase Lt"), (2, proof_failure)]:
        with pytest.raises(verify.VerificationError):
            check(status, message)


def test_all_proof_modules_and_translated_submodules_are_audited():
    assert {p.stem for p in verify.HERE.glob("*.lean")} == set(verify.BRIDGES)
    assert {verify.RUST, *verify.RUST.with_suffix("").glob("*.rs")} == set(verify.SOURCES.values())
    for module in verify.BRIDGES:
        prereqs = verify.prerequisites(module)
        assert set(prereqs) <= set(verify.BRIDGES[:verify.BRIDGES.index(module)])
        namespace, names = verify.THEOREMS[module]
        text = (verify.HERE / f"{module}.lean").read_text()
        assert f"namespace {namespace}" in text
        assert sorted(names) == sorted(line.split()[-1] for line in text.splitlines()
                                       if line.startswith("#print axioms "))
    deps = verify.prerequisites("GradeSevenInput")
    assert {"Bytes", "Prepare", "Elimination", "Instruction", "Tutorial", "Compact", "CheckedSteps"} <= set(deps)
    assert {"TwoSides", "VerifiedInput", "CheckedSteps"} <= set(verify.prerequisites("Dispatch"))
    assert {"Board", "GradeEight", "Classroom", "Dispatch"} <= set(verify.prerequisites("Taught"))
    assert "Dispatch" in verify.prerequisites("Example")
    assert verify.prerequisites("PowerReal") == ("PowerFloor", "PowerChoice")
    assert {"Decimal", "PowerReal", "PowerText"} <= set(verify.prerequisites("PowerInput"))
    assert {file for file, *_ in verify.CONTROLS} == set(verify.SOURCES)


def test_saved_rust_evidence_must_match_sources_inventory_and_every_control():
    import copy

    record = dict(
        inputs=verify.fingerprints(), rejected=verify.controls(), charon=verify.CHARON,
        lean="Lean (version 4.36.0, test)", mathlib="fc4f59e577feb1a4956671bc04ac18aaaf8cd842",
        aeneas="a"*64, backend_manifest="b"*64, translation="c"*64,
        axioms={m: {f"{ns}.{name}": "propext, Quot.sound" for name in names}
                for m, (ns, names) in verify.THEOREMS.items()},
    )
    verify.validate_record(record)
    for edit in [
        lambda r: r["inputs"].pop(str(verify.RUST.relative_to(verify.ROOT))),
        lambda r: r["inputs"].update({"extra": "abc"}),
        lambda r: r["rejected"].pop(),
        lambda r: r["rejected"][0].update(case="lost"),
        lambda r: r["axioms"].pop("Classroom"),
        lambda r: r["axioms"].pop("Dispatch"),
        lambda r: r["axioms"]["Taught"].pop("TeacherKit.Dispatch.classroom_equations"),
        lambda r: r["axioms"]["CheckedSteps"].pop("TeacherKit.Check.checks"),
        lambda r: r["axioms"]["CheckedSteps"].update({"TeacherKit.Check.checks": "sorryAx"}),
        lambda r: r.update(translation=""),
        lambda r: r.update(charon="unverified"),
        lambda r: r.update(mathlib="unverified"),
    ]:
        changed = copy.deepcopy(record)
        edit(changed)
        with pytest.raises(verify.VerificationError):
            verify.validate_record(changed)

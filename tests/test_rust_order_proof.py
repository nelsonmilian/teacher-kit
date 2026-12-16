"""The inexpensive proof-runner checks work without a Rust or Lean toolchain."""
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
try:
    from tools.standard_audit.rust_proof import reproduce_macos, verify
finally:
    sys.path.pop(0)


def test_every_lean_file_is_part_of_the_one_proof_of_the_rust_engine():
    audit = verify.HERE.parent
    assert set(audit.rglob("*.lean")) == {verify.HERE / f"{module}.lean" for module in verify.THEOREMS}
    assert [p.name for p in audit.rglob("lean_checks.py")] == ["lean_checks.py"]
    assert (verify.HERE / "lean_checks.py").is_file()


def test_rust_translation_uses_the_entire_specification_and_each_mutation_is_unique(tmp_path):
    verify.copy_sources(tmp_path)
    assert (tmp_path / "Linear.lean").read_bytes() == (verify.HERE / "Linear.lean").read_bytes()
    assert "namespace Decode" in (tmp_path / "Linear.lean").read_text()
    assert sorted(p.stem for p in tmp_path.glob("*.lean")) == sorted(verify.THEOREMS)
    for file, before, after, module, _ in verify.CONTROLS:
        assert verify.SOURCES[file].read_bytes().count(before) == 1
        assert before != after and module in verify.THEOREMS


def test_isolated_setup_fetches_the_imports_of_the_proofs_and_the_translation_library(tmp_path):
    backend = tmp_path / "Aeneas"
    backend.mkdir()
    (backend / "Test.lean").write_text("public import Batteries.Data.List.Basic\n")
    modules = reproduce_macos.imports(tmp_path)
    assert {"Mathlib.Data.Rat.Cast.Order", "Mathlib.Data.Rat.Lemmas", "Batteries.Data.List.Basic"} <= modules
    assert all(name.startswith(("Mathlib.", "Batteries.")) for name in modules)


def test_a_kept_installation_is_reused_and_a_partial_or_older_one_is_refused(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(reproduce_macos.subprocess, "run", lambda args, **options: calls.append([str(a) for a in args]))
    monkeypatch.setattr(reproduce_macos, "archive", lambda *args: pytest.fail("a kept installation downloads nothing"))
    assert not reproduce_macos.kept(tmp_path/"absent")
    (tmp_path/"empty").mkdir()
    assert not reproduce_macos.kept(tmp_path/"empty")

    work = tmp_path/"tools"
    (work/"tools/backends/lean").mkdir(parents=True)
    for stamp in (None, dict(reproduce_macos.PINS, lean="another release")):
        if stamp:
            (work/"kept.json").write_text(reproduce_macos.json.dumps(stamp))
        with pytest.raises(SystemExit, match="not a finished installation"):
            reproduce_macos.reproduce(work, None)
    assert not calls

    (work/"kept.json").write_text(reproduce_macos.json.dumps(reproduce_macos.PINS))
    reproduce_macos.reproduce(work, None)
    assert [" ".join(c[:3]) for c in calls[:2]] == ["rustup toolchain install", "lake exe cache"]
    assert [Path(c[1]).name for c in calls[2:]] == ["verify.py"] and calls[2][-1] == "--control"
    assert not any(c[0] in ("git", "tar", "curl") for c in calls)


def test_without_fetch_a_kept_installation_proves_and_nothing_is_downloaded(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(reproduce_macos.subprocess, "run", lambda args, **options: calls.append([str(a) for a in args]))
    monkeypatch.setattr(reproduce_macos, "archive", lambda *args: pytest.fail("nothing is downloaded without --fetch"))
    with pytest.raises(SystemExit, match="--fetch"):
        reproduce_macos.reproduce(tmp_path/"absent", None, fetch=False)
    assert not calls and not (tmp_path/"absent").exists()

    work = tmp_path/"tools"
    (work/"tools/backends/lean").mkdir(parents=True)
    (work/"kept.json").write_text(reproduce_macos.json.dumps(reproduce_macos.PINS))
    reproduce_macos.reproduce(work, None, tmp_path/"record.json", fetch=False)
    assert len(calls) == 1 and Path(calls[0][1]).name == "verify.py"
    assert calls[0][2:] == ["--aeneas", str(work/"tools"), "--control", "--report",
                            str((tmp_path/"record.json").resolve())]


def test_keep_alone_names_the_default_folder_and_a_temporary_folder_needs_fetch(monkeypatch):
    monkeypatch.delenv("KIT_PROOF_TOOLS", raising=False)
    assert reproduce_macos.default() == Path.home()/".local/share/teacher-kit/proof-tools"
    monkeypatch.setenv("KIT_PROOF_TOOLS", "/elsewhere/tools")
    assert reproduce_macos.parse(["--keep"]).keep == Path("/elsewhere/tools")
    options = reproduce_macos.parse(["--keep", "/chosen", "--fetch"])
    assert options.keep == Path("/chosen") and options.fetch
    assert reproduce_macos.parse(["--fetch"]).keep is None
    with pytest.raises(SystemExit):
        reproduce_macos.parse([])
    with pytest.raises(SystemExit):
        reproduce_macos.parse(["--keep", "--checks", "all"])


def test_prepared_mathlib_is_pinned_and_isolated(tmp_path, monkeypatch):
    import os

    backend = tmp_path / "backend"
    checkout = backend / ".lake/packages/mathlib"
    modules = checkout / ".lake/build/lib/lean"
    modules.mkdir(parents=True)
    (checkout / "Mathlib.lean").touch()
    work = tmp_path / "work"
    work.mkdir()
    version = "Lean (version 4.36.0, test)"
    revision = "fc4f59e577feb1a4956671bc04ac18aaaf8cd842"
    dirty = ""
    paths = str(modules)
    monkeypatch.setenv("KIT_MATHLIB", str(backend))
    monkeypatch.setenv("LEAN_PATH", str(tmp_path / "untrusted"))
    monkeypatch.delenv("LEAN", raising=False)

    def output(args, *, cwd, env, **kwargs):
        assert "LEAN_PATH" not in env
        if args[0] == "lean":
            return version
        if args[0] == "git":
            assert cwd == checkout
            return revision if args[1] == "rev-parse" else dirty
        assert args == ["lake", "env", "printenv", "LEAN_PATH"] and cwd in (backend, checkout)
        return paths

    monkeypatch.setattr(verify.subprocess, "check_output", output)
    env, selected = verify.prepare(work=work)
    assert selected == version
    assert env["LEAN_PATH"].split(os.pathsep) == [str(work), str(modules)]
    assert os.environ["LEAN_PATH"] == str(tmp_path / "untrusted")
    assert verify.prepare(checkout, work=work)[1] == version
    paths = str(tmp_path / "wrong-mathlib")
    with pytest.raises(verify.VerificationError, match="LEAN_PATH"):
        verify.prepare()
    paths = str(modules)
    dirty = " M Mathlib.lean"
    with pytest.raises(verify.VerificationError, match="Mathlib"):
        verify.prepare()
    dirty = ""
    revision = "a"*40
    with pytest.raises(verify.VerificationError, match="Mathlib"):
        verify.prepare()
    version = "Lean (version 4.26.0, test)"
    with pytest.raises(verify.VerificationError, match="4.36.0"):
        verify.prepare()


def test_missing_and_unproved_implementation_claims_fail():
    good = "".join(f"'TeacherKit.Elimination.{name}' depends on axioms: [propext]\n"
                   for name in verify.THEOREMS["Elimination"][1])
    verify.validate(good, "Elimination")
    with pytest.raises(verify.VerificationError, match="exact_real"):
        verify.validate("\n".join(good.splitlines()[:-1]), "Elimination")
    with pytest.raises(verify.VerificationError, match="sorryAx"):
        verify.validate(good.replace("propext", "sorryAx"), "Elimination")
    with pytest.raises(verify.VerificationError, match="Unexpected axiom"):
        verify.validate(good.replace("[propext]", "[propext, Zorn]", 1), "Elimination")
    with pytest.raises(verify.VerificationError, match="duplicate"):
        verify.validate(good + good.splitlines()[0] + "\n", "Elimination")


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
    assert {p.stem for p in verify.HERE.glob("*.lean")} == set(verify.BASE) | set(verify.BRIDGES)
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

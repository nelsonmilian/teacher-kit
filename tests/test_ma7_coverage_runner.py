import importlib.util
import os
from pathlib import Path
from types import SimpleNamespace

import pytest

RUNNER = (
    Path(__file__).resolve().parents[1]
    / "tools/standard_audit/coverage/verify.py"
)
SPEC = importlib.util.spec_from_file_location("ma7_coverage_verify", RUNNER)
assert SPEC is not None and SPEC.loader is not None
verify = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verify)


def test_prepared_mathlib_is_pinned_and_isolated(tmp_path, monkeypatch):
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


def test_missing_theorem_fails():
    names = sorted(verify.EXPECTED_THEOREMS)[:-1]
    report = "".join(
        f"'{name}' depends on axioms: [propext]\n"
        for name in names
    )
    found = verify.parse_axiom_report(report)
    with pytest.raises(verify.VerificationError, match="missing"):
        verify.validate_theorem_inventory(found)


def test_extra_axiom_fails():
    extra_name = sorted(verify.EXPECTED_THEOREMS)[0]
    lines = []
    for name in sorted(verify.EXPECTED_THEOREMS):
        dependencies = "propext, Classical.choice, Quot.sound"
        if name == extra_name:
            dependencies += ", Zorn"
        lines.append(f"'{name}' depends on axioms: [{dependencies}]\n")

    found = verify.parse_axiom_report("".join(lines))
    verify.validate_theorem_inventory(found)
    with pytest.raises(verify.VerificationError, match="Unexpected axiom"):
        verify.validate_axioms(found)


def test_incomplete_replay_fails():
    verify.validate_certificate_replay(verify.CERTIFICATE_REPLAY)
    verify.validate_replay("\n".join(verify.REPLAY_LINES))

    with pytest.raises(
        verify.VerificationError,
        match="Incomplete replay of Rust certificates",
    ):
        verify.validate_certificate_replay("Certificates 9647, rejected 1")

    with pytest.raises(
        verify.VerificationError,
        match="Incomplete check against original problems",
    ):
        verify.validate_replay("\n".join(verify.REPLAY_LINES[:-1]))


def test_nonzero_subprocess_exit_fails(tmp_path):
    def fake_run(args, **kwargs):
        assert args == ["lean", "--version"]
        return SimpleNamespace(
            returncode=2,
            stdout="synthetic stdout",
            stderr="",
        )

    with pytest.raises(verify.VerificationError, match="failed"):
        verify.run_checked(
            ["lean", "--version"],
            cwd=tmp_path,
            env={},
            runner=fake_run,
        )


def test_default_includes_comparison_and_all_proofs():
    assert not verify.parse_args([])
    assert verify.parse_args(["--proofs-only"])
    with pytest.raises(verify.VerificationError):
        verify.parse_args(["--proof"])
    assert len(verify.EXPECTED_THEOREMS) == 19
    assert "Linear.rational_constant_trace_sound" in verify.EXPECTED_THEOREMS
    assert "GradeSeven.verified_all" in verify.EXPECTED_THEOREMS
    assert "TeacherKit.Size.counterexample_128" in verify.EXPECTED_THEOREMS
    good = [(name, "propext, Classical.choice, Quot.sound") for name in verify.EXPECTED_THEOREMS]
    with pytest.raises(verify.VerificationError, match="duplicate"):
        verify.validate_theorem_inventory(good + good[:1])
    with pytest.raises(verify.VerificationError, match="sorryAx"):
        verify.validate_axioms([("GradeSeven.verified_all", "sorryAx")])

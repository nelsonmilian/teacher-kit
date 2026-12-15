"""The inexpensive proof-runner checks work without a Rust or Lean toolchain."""
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
try:
    from tools.standard_audit.rust_proof import verify
finally:
    sys.path.pop(0)


def test_math_module_is_an_unchanged_prefix_and_each_mutation_is_unique():
    source = verify.LINEAR.read_text()
    math = verify.core_source(source)
    assert source.startswith(math)
    assert "namespace Decode" not in math
    assert "#print axioms rational_certificate_sound" in math
    with pytest.raises(verify.VerificationError):
        verify.core_source(math)
    for before, after, module, _ in verify.CONTROLS:
        assert verify.RUST.read_bytes().count(before) == 1
        assert before != after and module in verify.THEOREMS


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

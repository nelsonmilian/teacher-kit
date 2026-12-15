"""Check Rust affine elimination and order operations against the linear certificate semantics."""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RUST = ROOT / "rust/crates/kit-math/src/linear/order.rs"
LINEAR = HERE.parent / "Linear.lean"
COVERAGE = HERE.parent / "coverage"

sys.path.insert(0, str(ROOT))
try:
    from tools.standard_audit.coverage.verify import (
        NEEDED, VerificationError, parse_axiom_report, validate_axioms, validate_theorem_inventory,
    )
finally:
    sys.path.pop(0)

CHARON = "f981ec142c425fd41aa6b1087112af0cb55c9409"
THEOREMS = {
    "Linear": ("Linear", NEEDED["Linear"]),
    "Bounds": ("TeacherKit.Size", NEEDED["TeacherKit.Size"]),
    "Families": ("GradeSeven", ("all_forms", "zero_division")),
    "Reflected": ("TeacherKit.Reflected", ("run_left", "run_right", "complete", "bounded", "exact_real")),
    "Elimination": ("TeacherKit.Elimination", ("isolated", "constant", "matches_reference",
                                               "all_forms", "exact_real")),
    "Guard": ("TeacherKit.Elimination", ("bounded", "too_large_128")),
}

# One changed source line per control. Require failure in the intended proof case.
CONTROLS = (
    (b"Self::Le => Self::Ge,", b"Self::Le => Self::Gt,", "Reflected", "Le"),
    (b"let delta = right.b - left.b;", b"let delta = left.b - right.b;", "Elimination", "pos.eq"),
    (b"Self::Le => !matches!(cmp, Ordering::Less),",
     b"Self::Le => matches!(cmp, Ordering::Greater),", "Elimination", "inr.inl.le"),
)


def run(args, cwd, env, *, expect_case=None):
    result = subprocess.run(args, cwd=cwd, env=env, text=True, capture_output=True, timeout=240)
    log = result.stdout + result.stderr
    if expect_case:
        # A syntax error or missing dependency is not evidence of a working control.
        if (result.returncode != 1 or "error: unsolved goals" not in log
                or f"case {expect_case}" not in log.splitlines()):
            raise VerificationError(f"Expected a proof failure in case {expect_case}\n{log[-1500:]}")
    elif result.returncode:
        raise VerificationError(f"{args[0]} failed\n{log[-2000:]}")
    return log


def core_source(text: str) -> str:
    # The standalone string decoder and stdin driver use the older 4.26 API.
    # Copy the entire mathematical module byte for byte, including its axiom queries.
    end = "\nend Linear\n"
    if text.count(end) != 1:
        raise VerificationError("Expected one Linear module")
    head, _, tail = text.partition(end)
    if "namespace Decode" not in tail or "def main" not in tail:
        raise VerificationError("Review the boundary of the Linear module")
    return head + end


def validate(log, module):
    namespace, names = THEOREMS[module]
    report = parse_axiom_report(log)
    validate_theorem_inventory(report, frozenset(f"{namespace}.{n}" for n in names))
    validate_axioms(report)


def check(home: Path, work: Path, control: bool):
    charon, aeneas = home / "charon", home / "aeneas"
    backend = home / "backends/lean"
    env = dict(os.environ)
    env.pop("LEAN_PATH", None)
    version = run(["lean", "--version"], work, env)
    if "version 4.36.0," not in version:
        raise VerificationError("Put Lean 4.36.0 and its Lake on PATH for the Rust translation")
    if CHARON not in run([charon, "version"], work, env):
        raise VerificationError("Use the Charon version pinned by the Aeneas release")
    # Keep temporary modules first and do not accept an ambient Order.olean.
    paths = run(["lake", "env", "printenv", "LEAN_PATH"], backend, env).strip().splitlines()
    if len(paths) != 1 or not paths[0]:
        raise VerificationError("Prepare the Aeneas Lean backend first")
    env["LEAN_PATH"] = os.pathsep.join((str(work), paths[0]))
    (work / "Linear.lean").write_text(core_source(LINEAR.read_text()))
    for module in ("Bounds", "Families"):
        shutil.copyfile(COVERAGE / f"{module}.lean", work / f"{module}.lean")
    for module in ("Reflected", "Elimination", "Guard"):
        shutil.copyfile(HERE / f"{module}.lean", work / f"{module}.lean")

    def compile_module(name, *, expect_case=None):
        log = run(["lean", "-o", name + ".olean", name + ".lean"], work, env,
                  expect_case=expect_case)
        if name in THEOREMS and not expect_case:
            validate(log, name)
        return log

    for module in ("Linear", "Bounds", "Families"):
        compile_module(module)

    def translate(source):
        (work / "order.rs").write_bytes(source)
        run([charon, "rustc", "--preset=aeneas", "--sysroot", "default", "--dest-file",
             "order.llbc", "--", "--edition=2021", "--crate-type", "lib", "order.rs"], work, env)
        run([aeneas, "-backend", "lean", "-use-lean-modules", "false", "-dest", ".", "order.llbc"],
            work, env)
        generated = (work / "Order.lean").read_text()
        if re.search(r"(?m)^\s*(?:axiom|opaque|sorry|admit)\b", generated):
            raise VerificationError("Review an opaque declaration in the Rust translation")
        compile_module("Order")
        return hashlib.sha256(generated.encode()).hexdigest()

    source = RUST.read_bytes()
    translated = translate(source)
    proofs = "".join(compile_module(m) for m in ("Reflected", "Elimination", "Guard"))
    print(version.strip())
    print("Production order.rs SHA-256", hashlib.sha256(source).hexdigest())
    print("Translated Order.lean SHA-256", translated)
    print(proofs.strip())
    if not control:
        return
    for before, after, module, case in CONTROLS:
        if source.count(before) != 1:
            raise VerificationError(f"Review mutation site {before!r}")
        for name in ("order.llbc", "Order.lean", "Order.olean", "Reflected.olean",
                     "Elimination.olean", "Guard.olean"):
            (work / name).unlink(missing_ok=True)
        if translate(source.replace(before, after)) == translated:
            raise VerificationError("The Rust mutation was not translated")
        if module == "Elimination":
            compile_module("Reflected")
        compile_module(module, expect_case=case)
        print(f"Lean rejected the retranslated Rust mutation {after.decode()} in {module}, case {case}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aeneas", type=Path, default=os.environ.get("AENEAS_HOME"),
                        help="directory containing charon, aeneas and backends/lean")
    parser.add_argument("--control", action="store_true",
                        help="retranslate three incorrect copies and require the expected proof failures")
    args = parser.parse_args()
    if not args.aeneas:
        parser.error("Pass --aeneas or set AENEAS_HOME. See rust_proof/README.md.")
    try:
        with tempfile.TemporaryDirectory(prefix="kit-order-proof-") as tmp:
            check(args.aeneas.resolve(), Path(tmp), args.control)
    except (VerificationError, OSError, subprocess.TimeoutExpired) as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()

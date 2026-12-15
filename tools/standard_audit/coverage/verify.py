"""Rebuild the MA7 coverage proof and check it against the checkout."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
TOOLS = HERE.parent
ROOT = TOOLS.parents[1]
LINEAR = TOOLS / "Linear.lean"
BUILD_FILES = ("Linear", "Families", "Verified", "Bounds")
PROOF_FILES = (*BUILD_FILES, "Grid", "Compare", "Replay")

NEEDED = {
    "Linear": [
        "rational_certificate_sound",
        "rational_constant_sound",
        "normalize_sound",
        "certificate_sound",
        "accepts_sound",
        "solve_iff",
        "constant_iff",
        "left_complete",
        "right_complete",
    ],
    "GradeSeven": [
        "all_forms",
        "zero_division",
        "validated_exact",
        "verified_all",
        "verified_zero_division",
    ],
    "TeacherKit.Size": ["counterexample_128", "difference", "one_step", "two_step"],
}
EXPECTED_THEOREMS = frozenset(
    f"{namespace}.{name}"
    for namespace, names in NEEDED.items()
    for name in names
)
AXIOMS = frozenset({"propext", "Classical.choice", "Quot.sound"})
AXIOM_LINE = re.compile(r"'([\w.]+)' depends on axioms: \[(.*?)\]")

CERTIFICATE_REPLAY = "Certificates 9648, rejected 0"
REPLAY_LINES = (
    "Controls accepted 3 valid proposals and rejected 10 bad or unrelated ones",
    "Lean verified 9648 Rust transcripts against the original typed inputs without fallback",
    "All 10 rejected proposals produced checked fallback answers",
    "Lean refused 72 undefined inputs",
)


class VerificationError(RuntimeError):
    """A required verification condition failed."""


def parse_axiom_report(log: str) -> list[tuple[str, str]]:
    return AXIOM_LINE.findall(log)


def validate_theorem_inventory(
    found: list[tuple[str, str]],
    expected: frozenset[str] = EXPECTED_THEOREMS,
) -> None:
    names = [name for name, _ in found]
    if len(names) == len(expected) and set(names) == expected:
        return

    missing = sorted(expected - set(names))
    extra = sorted(set(names) - expected)
    details = []
    if missing:
        details.append("missing=" + ", ".join(missing))
    if extra:
        details.append("extra=" + ", ".join(extra))
    if len(names) != len(set(names)):
        details.append("duplicate theorem report")
    suffix = ": " + "; ".join(details) if details else ""
    raise VerificationError("Unexpected theorem inventory" + suffix)


def validate_axioms(
    found: list[tuple[str, str]],
    allowed: frozenset[str] = AXIOMS,
) -> None:
    for name, dependencies in found:
        used = {item.strip() for item in dependencies.split(",") if item.strip()}
        unexpected = sorted(used - allowed)
        if unexpected:
            raise VerificationError(
                f"Unexpected axiom for {name}: {', '.join(unexpected)}"
            )


def validate_certificate_replay(output: str) -> None:
    if CERTIFICATE_REPLAY not in output.splitlines():
        raise VerificationError("Incomplete replay of Rust certificates")


def validate_replay(output: str) -> None:
    lines = set(output.splitlines())
    missing = [line for line in REPLAY_LINES if line not in lines]
    if missing:
        raise VerificationError(
            "Incomplete check against original problems: missing "
            + "; ".join(missing)
        )


def run_checked(
    args,
    *,
    cwd: Path,
    env: dict[str, str],
    input_text: str = "",
    runner=subprocess.run,
) -> str:
    try:
        process = runner(
            args,
            cwd=cwd,
            env=env,
            text=True,
            input=input_text,
            capture_output=True,
            timeout=180,
        )
    except FileNotFoundError as exc:
        raise VerificationError(f"Missing executable: {args[0]}") from exc
    except subprocess.TimeoutExpired as exc:
        raise VerificationError(f"{args[0]} timed out") from exc

    log = process.stdout + process.stderr
    if (
        process.returncode
        or "warning:" in log
        or "error:" in log
        or process.stderr
    ):
        raise VerificationError(f"{args[0]} failed\n{log[-2000:]}")
    return process.stdout


def check_inputs() -> None:
    paths = [
        LINEAR,
        *(HERE / f"{name}.lean" for name in PROOF_FILES[1:]),
        HERE / "compare.mjs",
        TOOLS / "lessons.py",
    ]
    missing = [str(path) for path in paths if not path.is_file()]
    if missing:
        raise VerificationError("Missing required input: " + ", ".join(missing))


def copy_sources(work: Path) -> None:
    shutil.copyfile(LINEAR, work / "Linear.lean")
    for name in PROOF_FILES[1:]:
        shutil.copyfile(HERE / f"{name}.lean", work / f"{name}.lean")


def find_lean() -> str:
    lean = shutil.which(os.environ.get("LEAN", "lean"))
    if not lean:
        raise VerificationError("Set LEAN to the path of Lean 4.26.0.")
    return lean


def verify(work: Path, *, proofs_only: bool = False) -> None:
    check_inputs()
    lean = find_lean()
    env = {**os.environ, "LEAN_PATH": str(work)}

    def run(*args, data: str = "") -> str:
        return run_checked(args, cwd=work, env=env, input_text=data)

    version = run(lean, "--version")
    if "version 4.26.0," not in version:
        raise VerificationError("Use Lean 4.26.0 for this snapshot.")
    print(version.strip())

    copy_sources(work)
    log = ""
    for name in BUILD_FILES:
        log += run(lean, "-o", f"{name}.olean", f"{name}.lean")

    found = parse_axiom_report(log)
    validate_theorem_inventory(found)
    validate_axioms(found)
    print(log, end="")

    if proofs_only:
        print("Proofs only. Omit --proofs-only to exercise the Rust/Wasm build.")
        return

    sys.path.insert(0, str(TOOLS))
    try:
        import lessons
    finally:
        sys.path.pop(0)

    run(lean, "-o", "Grid.olean", "Grid.lean")
    grid = run(lean, "Compare.lean")
    print("Grid SHA-256", hashlib.sha256(grid.encode()).hexdigest())

    traces = work / "results.jsonl"
    comparison = run(
        "node",
        HERE / "compare.mjs",
        ROOT,
        traces,
        data=grid,
    )
    print(comparison, end="")

    with traces.open() as rows, (work / "certs.txt").open("w") as out:
        for row in rows:
            print(lessons.encode(json.loads(row)), file=out)

    certs = (work / "certs.txt").read_text()
    print("Rust transcript SHA-256", hashlib.sha256(certs.encode()).hexdigest())

    replay = run(lean, "--run", "Linear.lean", data=certs)
    validate_certificate_replay(replay)
    print(replay.splitlines()[-1])

    replay = run(lean, "Replay.lean")
    validate_replay(replay)
    print(replay, end="")


def parse_args(argv: list[str]) -> bool:
    if not argv:
        return False
    if argv == ["--proofs-only"]:
        return True
    raise VerificationError(
        "Usage: python3 tools/standard_audit/coverage/verify.py [--proofs-only]"
    )


def main(argv: list[str] | None = None) -> None:
    argv = sys.argv[1:] if argv is None else argv
    try:
        proofs_only = parse_args(argv)
        with tempfile.TemporaryDirectory(prefix="ma7-check-") as tmp:
            verify(Path(tmp), proofs_only=proofs_only)
    except VerificationError as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()

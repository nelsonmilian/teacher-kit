"""Shared Lean and Mathlib checks for certificates, DSL results and translated Rust."""
from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import subprocess

LEAN_VERSION = "4.36.0"
MATHLIB = "fc4f59e577feb1a4956671bc04ac18aaaf8cd842"
LINEAR_THEOREMS = frozenset({
    "rational_certificate_sound", "rational_constant_sound", "rational_constant_trace_sound",
    "normalize_sound", "certificate_sound", "accepts_sound", "solve_iff", "constant_iff",
    "left_complete", "right_complete",
})
SIZE_THEOREMS = ("counterexample_128", "difference", "one_step", "two_step")
FAMILY_THEOREMS = ("all_forms", "zero_division")
AXIOMS = frozenset({"propext", "Classical.choice", "Quot.sound"})


class VerificationError(RuntimeError):
    """A required verification condition failed."""


def matches_version(version):
    return isinstance(version, str) and version.startswith(f"Lean (version {LEAN_VERSION},")


def matches_toolchain(record):
    return record.get("mathlib") == MATHLIB and matches_version(record.get("lean"))


def prepare(backend=None, *, work=None):
    """Use one prepared Lake environment. Never trust an ambient LEAN_PATH."""
    env = dict(os.environ)
    env.pop("LEAN_PATH", None)
    if not backend:
        backend = env.get("KIT_MATHLIB")
    if not backend and env.get("AENEAS_HOME"):
        backend = Path(env["AENEAS_HOME"]) / "backends/lean"
    if not backend:
        raise VerificationError("Set KIT_MATHLIB to the prepared Mathlib checkout or Lake project. "
                                "See tools/standard_audit/README.md.")
    backend = Path(backend).resolve()
    checkout = backend if (backend/"Mathlib.lean").is_file() else backend/".lake/packages/mathlib"
    if not (checkout/"Mathlib.lean").is_file():
        raise VerificationError(f"Missing prepared Mathlib checkout at {checkout}")
    if env.get("LEAN"):
        binary = shutil.which(env["LEAN"])
        if not binary or Path(binary).name != "lean":
            raise VerificationError("Set LEAN to the path of bin/lean or put Lean and Lake on PATH")
        env["PATH"] = os.pathsep.join((str(Path(binary).absolute().parent), env["PATH"]))

    def output(command, cwd):
        try:
            return subprocess.check_output(command, cwd=cwd, env=env, text=True, timeout=60).strip()
        except (OSError, subprocess.SubprocessError) as error:
            raise VerificationError(f"Failed to run {' '.join(command)} in {cwd}: {error}") from error

    version = output(["lean", "--version"], work or Path.cwd())
    if not matches_version(version):
        raise VerificationError(f"Use Lean {LEAN_VERSION} with the pinned Mathlib release")
    revision = output(["git", "rev-parse", "HEAD"], checkout)
    if revision != MATHLIB or output(["git", "status", "--porcelain", "--untracked-files=no"], checkout):
        raise VerificationError(f"Use a clean Mathlib checkout at {MATHLIB}")
    paths = output(["lake", "env", "printenv", "LEAN_PATH"], backend)
    modules = (checkout/".lake/build/lib/lean").resolve()
    entries = [str((backend/p).resolve()) for p in paths.split(os.pathsep) if p]
    if "\n" in paths or str(modules) not in entries or not modules.is_dir():
        raise VerificationError("The Lake LEAN_PATH must include the prepared Mathlib build")
    if work:
        entries.insert(0, str(work))
    env["LEAN_PATH"] = os.pathsep.join(entries)
    return env, version


def parse_axiom_report(log):
    # A prime can be part of a Lean name, e.g. mul_left_inj'.
    return re.findall(r"^'([\w.']+)' (?:depends on axioms: \[(.*?)\]|does not depend on any axioms)$",
                      log, re.MULTILINE)


def validate_theorem_inventory(found, expected):
    names = [name for name, _ in found]
    if len(names) == len(expected) and set(names) == expected:
        return
    missing = sorted(set(expected) - set(names))
    extra = sorted(set(names) - set(expected))
    details = []
    if missing:
        details.append("missing=" + ", ".join(missing))
    if extra:
        details.append("extra=" + ", ".join(extra))
    if len(names) != len(set(names)):
        details.append("duplicate theorem report")
    raise VerificationError("Unexpected theorem inventory: " + ", ".join(details))


def validate_axioms(found):
    for name, dependencies in found:
        if not isinstance(dependencies, str):
            raise VerificationError(f"Missing axiom list for {name}")
        used = {item.strip() for item in dependencies.split(",")} if dependencies else set()
        unexpected = sorted(used - AXIOMS)
        if unexpected:
            raise VerificationError(f"Unexpected axiom for {name}: {', '.join(unexpected)}")


def matches_inventory(found, expected):
    """Validate a saved theorem record with the same rules as the live compiler output."""
    if not isinstance(found, dict):
        return False
    try:
        validate_theorem_inventory(found.items(), expected)
        validate_axioms(found.items())
    except VerificationError:
        return False
    return True


def check_log(log, expected):
    found = parse_axiom_report(log)
    validate_theorem_inventory(found, expected)
    validate_axioms(found)
    return dict(found)

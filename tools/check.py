"""Run all repository checks: skill sync, vendored hashes, Rust/WASM checks, parallel Python tests, Node tests, and optionally browser tests.

    python3 tools/check.py             sync + vendored/WASM hashes + cargo test + parallel Python + Node tests
    python3 tools/check.py --browser   also run headless Chrome browser tests
    python3 tools/check.py --proof     also have Lean prove the Rust engine, with the tools a kept installation holds
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(command):
    print(f"$ {' '.join(command)}", flush=True)
    return subprocess.run(command, cwd=ROOT).returncode


def main(arguments):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--browser", action="store_true", help="include headless Chrome tests")
    parser.add_argument("--proof", action="store_true", help="have Lean prove the translated Rust engine. Install the pinned tools once: see tools/standard_audit/rust_proof/README.md")
    options = parser.parse_args(arguments)
    steps = [
        [sys.executable, "tools/sync_skills.py", "--check"],
        [sys.executable, "tools/get_algebra.py", "--check"],
        [sys.executable, "tools/get_interpreter.py", "--check"],
        [sys.executable, "tools/build_wasm.py", "--check"],
    ]
    if shutil.which("cargo"):
        steps.append(["cargo", "test", "--manifest-path", "rust/Cargo.toml", "-q"])
    steps += [
        ["uv", "run", "python", "-m", "pytest", "-m", "not browser", "-n", "auto", "--dist", "worksteal"],
        ["node", "--test", *[str(path.relative_to(ROOT)) for path in sorted((ROOT / "web" / "test").glob("*.test.mjs"))]],
    ]
    if options.browser:
        steps.append(["uv", "run", "python", "-m", "pytest", "-m", "browser"])
    if options.proof:
        steps.append([sys.executable, "tools/standard_audit/rust_proof/reproduce_macos.py", "--keep"])
    for step in steps:
        code = run(step)
        if code != 0:
            return code
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

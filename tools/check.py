"""Run all repository checks: skill sync, the WASM hash, Rust/WASM checks, parallel Python tests, Node tests, and optionally browser tests.

    python3 tools/check.py             sync + WASM hash + cargo test + parallel Python + Node tests
    python3 tools/check.py --browser   also run the browser gate: a smoke test of built pages in headless Chrome
    python3 tools/check.py --sweep     also run the full browser sweep, pack by pack and page by page
    python3 tools/check.py --proof     also have Lean prove the Rust engine, with the tools a kept installation holds
    python3 tools/check.py --release   the gate before a release: every check above with the browser gate and the
                                       sweep, the full proof and its 48 controls where the record is stale, and the
                                       maps rebuilt from the fresh record
    python3 tools/check.py --answer-box   with any of the above: also hold the answer box, kept as it is and off by
                                       default (docs/architecture-tiers.md), to its tests and to the evidence it
                                       grades (KIT_ANSWER_BOX=1)
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORD = "dist/standard-audit/rust-proof.json"


def run(command, env=None):
    print(f"$ {' '.join(command)}", flush=True)
    return subprocess.run(command, cwd=ROOT, env=env).returncode


def main(arguments):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--browser", action="store_true", help="include the browser gate, a smoke test in headless Chrome")
    parser.add_argument("--sweep", action="store_true", help="include the full browser sweep, pack by pack and page by page")
    parser.add_argument("--proof", action="store_true", help="have Lean prove the translated Rust engine. Install the pinned tools once: see tools/standard_audit/rust_proof/README.md")
    parser.add_argument("--release", action="store_true", help="the gate before a release: every check, the browser gate and sweep, a fresh proof record and the maps built from it")
    parser.add_argument("--answer-box", action="store_true", help="also test the answer box, off by default, and hold the evidence to what it grades")
    options = parser.parse_args(arguments)
    # Never download automatically. Check whether hosted Florida data packs are installed in the active profile.
    sys.path.insert(0, str(ROOT / "src"))
    import kit_data
    required_packs = [p["id"] for p in kit_data.load_sources() if p.get("download_url")]
    scanned = kit_data.scan_profile()
    missing_packs = [pid for pid in required_packs if pid not in scanned["packs"]]
    if missing_packs:
        if options.release:
            print(
                f"RELEASE CHECK REFUSED: required data pack(s) missing in {scanned['profile_dir']}: "
                f"{', '.join(missing_packs)}\n"
                "Run: python3 src/kit_data.py install --all",
                file=sys.stderr,
            )
            return 1
        print(
            f"NOTE: data pack(s) not installed in {scanned['profile_dir']} "
            f"({', '.join(missing_packs)}) — data tests NOT run (skipped).\n"
            "To run them: python3 src/kit_data.py install --all",
            flush=True,
        )
    # The answer box is off unless asked for: its tests are skipped, and the evidence asks it for no grade.
    on = options.answer_box or os.environ.get("KIT_ANSWER_BOX") == "1"
    env = dict(os.environ, KIT_ANSWER_BOX="1" if on else "0")
    steps = [
        [sys.executable, "tools/sync_skills.py", "--check"],
        [sys.executable, "tools/build_wasm.py", "--check"],
    ]
    if shutil.which("cargo"):
        steps.append(["cargo", "test", "--manifest-path", "rust/Cargo.toml", "-q"])
        steps.append([sys.executable, "tools/grader_mutations.py"])
        steps.append([sys.executable, "tools/sturm_mutations.py"])
        steps.append([sys.executable, "tools/step_chain_mutations.py"])
    steps += [
        ["uv", "run", "python", "-m", "pytest", "-m", "not browser", "-n", "auto", "--dist", "worksteal"],
        ["node", "--test", *[str(path.relative_to(ROOT)) for path in sorted((ROOT / "web" / "test").glob("*.test.mjs"))]],
    ]
    # The browser gate is a smoke test: a page of each kind, the tier boundary, a page with no network and the layout
    # checks. The sweep is every other page and pack, one test each.
    if options.browser or options.release:
        steps.append(["uv", "run", "python", "-m", "pytest", "-m", "browser and not sweep"])
    if options.sweep or options.release:
        steps.append(["uv", "run", "python", "-m", "pytest", "-m", "browser and sweep"])
    if options.proof:
        steps.append([sys.executable, "tools/standard_audit/rust_proof/reproduce_macos.py", "--keep"])
    if options.release:
        # The record names every file it was proved from, so one that is still fresh is not proved again. The maps
        # are then built from it, which refuses a record that does not match this checkout.
        steps += [
            [sys.executable, "tools/standard_audit/rust_proof/reproduce_macos.py", "--keep", "--workers", "4",
             "--report", RECORD, "--if-stale"],
            [sys.executable, "tools/standard_audit/standards.py", "--export", "dist/standard-audit",
             "--rust-report", RECORD],
        ]
    for step in steps:
        code = run(step, env)
        if code != 0:
            return code
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

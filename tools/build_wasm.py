"""Build or verify the portable Rust/WASM binaries (web/wasm/math_engine.wasm and web/wasm/math_grader.wasm).

    python3 tools/build_wasm.py           compile math-engine-wasm and math-engine-grader-wasm
    python3 tools/build_wasm.py --check   verify both WASM binaries match their SHA-256 stamps and, where
                                          cargo and the wasm32 target are installed, match what rust/ builds now

Developers run this when editing rust/; teachers and plugin users never need Rust or Cargo because
they execute the prebuilt web/wasm/*.wasm binaries directly via Node or the browser.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "rust" / "Cargo.toml"
OUT_DIR = ROOT / "web" / "wasm"
OUT_WASM = OUT_DIR / "math_engine.wasm"
OUT_SHA = OUT_DIR / "math_engine.wasm.sha256"
GRADER_WASM = OUT_DIR / "math_grader.wasm"
GRADER_SHA = OUT_DIR / "math_grader.wasm.sha256"

ARTIFACTS: tuple[tuple[str, str, Path, Path], ...] = (
    ("math-engine-wasm", "math_engine_wasm.wasm", OUT_WASM, OUT_SHA),
    ("math-engine-grader-wasm", "math_engine_grader_wasm.wasm", GRADER_WASM, GRADER_SHA),
)


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def built_wasm(artifact_name: str = "math_engine_wasm.wasm") -> Path:
    target = Path(os.environ.get("CARGO_TARGET_DIR") or ROOT / "rust" / "target")
    return target / "wasm32-unknown-unknown" / "release" / artifact_name


def build_wasm() -> Path:
    packages = [arg for pkg, _, _, _ in ARTIFACTS for arg in ("-p", pkg)]
    subprocess.run(
        [
            "cargo",
            "build",
            "--manifest-path",
            str(MANIFEST),
            *packages,
            "--target",
            "wasm32-unknown-unknown",
            "--release",
        ],
        check=True,
    )
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rustc = _rustc() or "rustc unknown"
    for _, artifact_name, out_wasm, out_sha in ARTIFACTS:
        built = built_wasm(artifact_name)
        if not built.is_file():
            raise FileNotFoundError(f"Expected compiled WASM at {built}")
        shutil.copyfile(built, out_wasm)
        digest = sha256_of(out_wasm)
        out_sha.write_text(f"{digest}  {out_wasm.name}\n{rustc}\n", encoding="utf-8")
        size_kb = out_wasm.stat().st_size / 1024
        print(f"Wrote {out_wasm.relative_to(ROOT)} ({size_kb:.1f} KB, sha256={digest[:12]}...)")
    return OUT_WASM


def check_wasm() -> int:
    for _, _, out_wasm, out_sha in ARTIFACTS:
        if not out_wasm.exists() or not out_sha.exists():
            print(f"Missing {out_wasm.relative_to(ROOT)} or stamp. Run: python3 tools/build_wasm.py")
            return 1
        want = out_sha.read_text(encoding="utf-8").split()[0]
        got = sha256_of(out_wasm)
        if got != want:
            print(f"{out_wasm.name} hash mismatch: expected {want}, got {got}. Run: python3 tools/build_wasm.py")
            return 1
    return 0


def _rustc() -> str:
    try:
        return subprocess.run(["rustc", "--version"], capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def check_fresh() -> int:
    """The shipped binaries have to be what the Rust source builds now: a change to rust/ that was never rebuilt would
    leave the tests of rust/ passing while plugin users run the old checker or grader. Built with another rustc, the
    bytes differ for no fault of the source, so the comparison is made only with the rustc the stamp names."""
    if not shutil.which("cargo"):
        return 0
    installed = subprocess.run(["rustup", "target", "list", "--installed"], capture_output=True, text=True) if shutil.which("rustup") else None
    if installed is not None and "wasm32-unknown-unknown" not in installed.stdout:
        print("Skipped the fresh-build comparison of WASM binaries: the wasm32-unknown-unknown target is not installed.")
        return 0
    mine = _rustc()
    to_check: list[tuple[str, str, Path, Path]] = []
    for entry in ARTIFACTS:
        _, _, out_wasm, out_sha = entry
        stamp = out_sha.read_text(encoding="utf-8").splitlines()
        stamped_with = stamp[1].strip() if len(stamp) > 1 else ""
        if stamped_with and stamped_with != mine:
            print(f"Skipped the fresh-build comparison of {out_wasm.name}: it was built with {stamped_with}, and this machine has {mine or 'no rustc'}.")
            continue
        to_check.append(entry)
    if not to_check:
        return 0
    packages = [arg for pkg, _, _, _ in to_check for arg in ("-p", pkg)]
    done = subprocess.run(
        ["cargo", "build", "--manifest-path", str(MANIFEST), *packages, "--target", "wasm32-unknown-unknown", "--release", "-q"],
        capture_output=True,
        text=True,
    )
    if done.returncode != 0:
        print(f"Could not build rust/ to compare with WASM binaries:\n{done.stderr.strip()}")
        return 1
    for _, artifact_name, out_wasm, _ in to_check:
        built = built_wasm(artifact_name)
        if not built.is_file():
            print(f"Expected compiled WASM at {built}")
            return 1
        if sha256_of(built) != sha256_of(out_wasm):
            print(f"{out_wasm.relative_to(ROOT)} is not what rust/ builds now: the source changed and the binary was not rebuilt. "
                  "Run: python3 tools/build_wasm.py && python3 tools/sync_skills.py")
            return 1
    return 0


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if "--check" in args:
        return check_wasm() or check_fresh()
    build_wasm()
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Build or verify the portable Rust/WASM checker binary (web/wasm/math_engine.wasm).

    python3 tools/build_wasm.py           compile rust/crates/math-engine-wasm to web/wasm/math_engine.wasm
    python3 tools/build_wasm.py --check   verify web/wasm/math_engine.wasm exists and matches its SHA-256 stamp, and, where
                                          cargo and the wasm32 target are installed, that it is what rust/ builds now

Developers run this when editing rust/; teachers and plugin users never need Rust or Cargo because
they execute the prebuilt web/wasm/math_engine.wasm directly via Node or the browser.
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


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def built_wasm() -> Path:
    target = Path(os.environ.get("CARGO_TARGET_DIR") or ROOT / "rust" / "target")
    return target / "wasm32-unknown-unknown" / "release" / "math_engine_wasm.wasm"


def build_wasm() -> Path:
    subprocess.run(
        [
            "cargo",
            "build",
            "--manifest-path",
            str(MANIFEST),
            "-p",
            "math-engine-wasm",
            "--target",
            "wasm32-unknown-unknown",
            "--release",
        ],
        check=True,
    )
    built = built_wasm()
    if not built.is_file():
        raise FileNotFoundError(f"Expected compiled WASM at {built}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(built, OUT_WASM)
    digest = sha256_of(OUT_WASM)
    OUT_SHA.write_text(f"{digest}  math_engine.wasm\n{_rustc() or 'rustc unknown'}\n", encoding="utf-8")
    size_kb = OUT_WASM.stat().st_size / 1024
    print(f"Wrote {OUT_WASM.relative_to(ROOT)} ({size_kb:.1f} KB, sha256={digest[:12]}...)")
    return OUT_WASM


def check_wasm() -> int:
    if not OUT_WASM.exists() or not OUT_SHA.exists():
        print("Missing web/wasm/math_engine.wasm or stamp. Run: python3 tools/build_wasm.py")
        return 1
    want = OUT_SHA.read_text(encoding="utf-8").split()[0]
    got = sha256_of(OUT_WASM)
    if got != want:
        print(f"math_engine.wasm hash mismatch: expected {want}, got {got}. Run: python3 tools/build_wasm.py")
        return 1
    return 0


def _rustc() -> str:
    try:
        return subprocess.run(["rustc", "--version"], capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def check_fresh() -> int:
    """The shipped binary has to be what the Rust source builds now: a change to rust/ that was never rebuilt would
    leave the tests of rust/ passing while plugin users run the old checker. Built with another rustc, the bytes
    differ for no fault of the source, so the comparison is made only with the rustc the stamp names."""
    if not shutil.which("cargo"):
        return 0
    installed = subprocess.run(["rustup", "target", "list", "--installed"], capture_output=True, text=True) if shutil.which("rustup") else None
    if installed is not None and "wasm32-unknown-unknown" not in installed.stdout:
        print("Skipped the fresh-build comparison of math_engine.wasm: the wasm32-unknown-unknown target is not installed.")
        return 0
    stamp = OUT_SHA.read_text(encoding="utf-8").splitlines()
    stamped_with = stamp[1].strip() if len(stamp) > 1 else ""
    mine = _rustc()
    if stamped_with and stamped_with != mine:
        print(f"Skipped the fresh-build comparison of math_engine.wasm: it was built with {stamped_with}, and this machine has {mine or 'no rustc'}.")
        return 0
    done = subprocess.run(["cargo", "build", "--manifest-path", str(MANIFEST), "-p", "math-engine-wasm", "--target", "wasm32-unknown-unknown",
                           "--release", "-q"], capture_output=True, text=True)
    if done.returncode != 0:
        print(f"Could not build rust/ to compare with math_engine.wasm:\n{done.stderr.strip()}")
        return 1
    built = built_wasm()
    if not built.is_file():
        print(f"Expected compiled WASM at {built}")
        return 1
    if sha256_of(built) != sha256_of(OUT_WASM):
        print("web/wasm/math_engine.wasm is not what rust/ builds now: the source changed and the binary was not rebuilt. "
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

"""One-off, isolated reproduction on Apple silicon. Downloads require --fetch."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
LEAN = "https://github.com/leanprover/lean4/releases/download/v4.36.0/lean-4.36.0-darwin_aarch64.tar.zst"
AENEAS = ("https://github.com/AeneasVerif/aeneas/releases/download/"
          "nightly-2026.12.15-b89ab1e/aeneas-macos-aarch64.tar.gz")
NIGHTLY = "nightly-2026-11-25"


def archive(folder, url, digest, local):
    name = url.rsplit("/", 1)[-1]
    if local:
        path = local / name
    else:
        path = folder / name
        subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", path], check=True)
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise SystemExit(f"SHA-256 mismatch for {name}")
    return path


def reproduce(work, archives):
    tools, lean = work / "tools", work / "lean"
    tools.mkdir()
    lean.mkdir()
    backend = tools / "backends/lean"
    env = {**os.environ, "CARGO_HOME": str(work / "cargo"), "RUSTUP_HOME": str(work / "rustup"),
           "RUSTUP_TOOLCHAIN": NIGHTLY, "MATHLIB_CACHE_DIR": str(work / "cache"),
           "XDG_CACHE_HOME": str(work / "cachehome"), "LAKE_HOME": str(work / "lake"),
           "MATHLIB_NO_CACHE_ON_UPDATE": "1", "DYLD_LIBRARY_PATH": str(tools / "libs"),
           "PATH": os.pathsep.join((str(lean / "bin"), str(tools), os.environ["PATH"]))}
    env.pop("LEAN_PATH", None)

    def run(*args, cwd=work):
        subprocess.run(args, cwd=cwd, env=env, check=True)

    print("Checking release archives and preparing the isolated toolchains", flush=True)
    package = archive(work, AENEAS, "6dca5f08278f72cf49bf8fe6802ae0399e9acc5c85e0bc25c5c1b5f348f896c6", archives)
    run("tar", "-xzf", package, "-C", tools)
    package = archive(work, LEAN, "49acada8749ad1343eff1224a3d2510ac61ed53363d37b5e738e8c587e7deabd", archives)
    with subprocess.Popen(["zstd", "-dc", package], stdout=subprocess.PIPE) as unpack:
        subprocess.run(["tar", "-xf", "-", "-C", lean, "--strip-components=1"], stdin=unpack.stdout,
                       check=True)
        if unpack.wait():
            raise SystemExit("Failed to decompress Lean")
    run("rustup", "toolchain", "install", NIGHTLY, "--no-self-update", "--profile", "minimal",
        "--component", "rustc-dev", "--component", "rust-src")

    # A normal Lake update can clone histories for the entire dependency tree.
    # Keep only the exact commits in the checksummed release manifest.
    manifest = json.loads((backend / "lake-manifest.json").read_text())
    for pkg in manifest["packages"]:
        checkout = backend / ".lake/packages" / pkg["name"]
        checkout.mkdir(parents=True)
        run("git", "init", "--quiet", cwd=checkout)
        run("git", "remote", "add", "origin", pkg["url"], cwd=checkout)
        run("git", "fetch", "--quiet", "--depth=1", "origin", pkg["rev"], cwd=checkout)
        run("git", "checkout", "--quiet", "--detach", pkg["rev"], cwd=checkout)

    # Fetch just the Mathlib/Batteries modules imported by Aeneas and this proof.
    modules = set()
    sources = list(HERE.glob("*.lean"))
    for name in ("Aeneas", "AeneasMeta"):
        sources.extend((backend / name).rglob("*.lean"))
    for path in sources:
        modules.update(re.findall(r"(?m)^(?:(?:public|private|meta) )*import ((?:Mathlib|Batteries)\.[\w.]+)",
                                  path.read_text()))
    run("lake", "exe", "cache", "get", *sorted(modules), cwd=backend)
    run(sys.executable, HERE / "verify.py", "--aeneas", tools, "--control")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", required=True, help="download tools in a temporary directory")
    parser.add_argument("--archives", type=Path, help="reuse local Lean/Aeneas release archives by filename")
    options = parser.parse_args()
    if (platform.system(), platform.machine()) != ("Darwin", "arm64"):
        parser.error("These release checksums are for Apple silicon macOS")
    for name in ("curl", "git", "tar", "zstd", "rustup"):
        if not shutil.which(name):
            parser.error(f"Missing {name}")
    with tempfile.TemporaryDirectory(prefix="kit-order-tools-") as tmp:
        reproduce(Path(tmp), options.archives)

"""Have Lean prove the Rust engine on Apple silicon, with pinned tools. Downloads require --fetch.

With --keep the tools stay in a folder, about 8 GiB. A later run with --keep and no --fetch
downloads nothing. Without --keep they go to a temporary folder that is removed at the end.
"""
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
PINS = dict(lean=LEAN, aeneas=AENEAS, rust=NIGHTLY)


def kept(work):
    """Whether work holds a finished installation of the pinned tools. Anything else in it is refused."""
    if not work.exists() or not any(work.iterdir()):
        return False
    stamp = work / "kept.json"
    if not stamp.is_file() or json.loads(stamp.read_text()) != PINS:
        raise SystemExit(f"{work} is not a finished installation of the pinned tools. "
                         "Remove it or choose another folder.")
    return True


def default():
    """Where a kept installation lives unless KIT_PROOF_TOOLS names another folder."""
    return Path(os.environ.get("KIT_PROOF_TOOLS") or Path.home() / ".local/share/teacher-kit/proof-tools")


def archive(folder, url, digest, local):
    name = url.rsplit("/", 1)[-1]
    if local:
        path = local.resolve() / name
    else:
        path = folder / name
        subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", path], check=True)
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise SystemExit(f"SHA-256 mismatch for {name}")
    return path


def imports(backend):
    """Cache just the modules imported by the proofs and by the library the translation uses."""
    sources = [*HERE.glob("*.lean")]
    for name in ("Aeneas", "AeneasMeta"):
        sources.extend((backend / name).rglob("*.lean"))
    pattern = re.compile(r"(?m)^(?:(?:public|private|meta) )*import ((?:Mathlib|Batteries)\.[\w.]+)")
    return {module for path in sources for module in pattern.findall(path.read_text())}


def reproduce(
    work,
    archives,
    report=None,
    *,
    fetch=True,
    controls=None,
    modules=None,
    changed_since=None,
    workers=None,
    if_stale=None,
):
    if if_stale is not None:
        sys.path.insert(0, str(HERE))
        try:
            import verify as _verify
        finally:
            sys.path.pop(0)
        stale_target = _verify.resolve_stale_target(if_stale, report)
        if stale_target is not None and _verify.is_record_fresh(stale_target):
            print(f"Proof record {stale_target} is up to date; skipping rerun.", flush=True)
            return
    tools, lean = work / "tools", work / "lean"
    ready = kept(work)
    if not ready and not fetch:
        raise SystemExit(f"{work} holds no installation. Run once with --fetch to download the pinned tools.")
    backend = tools / "backends/lean"
    env = {**os.environ, "CARGO_HOME": str(work / "cargo"), "RUSTUP_HOME": str(work / "rustup"),
           "RUSTUP_TOOLCHAIN": NIGHTLY, "MATHLIB_CACHE_DIR": str(work / "cache"),
           "XDG_CACHE_HOME": str(work / "cachehome"), "LAKE_HOME": str(work / "lake"),
           "MATHLIB_NO_CACHE_ON_UPDATE": "1", "DYLD_LIBRARY_PATH": str(tools / "libs"),
           "KIT_MATHLIB": str(backend), "LEAN": str(lean / "bin/lean"),
           "PATH": os.pathsep.join((str(lean / "bin"), str(tools), os.environ["PATH"]))}
    env.pop("LEAN_PATH", None)

    def run(*args, cwd=work):
        subprocess.run(args, cwd=cwd, env=env, check=True)

    if not ready:
        work.mkdir(parents=True, exist_ok=True)
        tools.mkdir()
        lean.mkdir()
        install(work, tools, lean, backend, archives, run)
        (work / "kept.json").write_text(json.dumps(PINS))
    if fetch:
        run("rustup", "toolchain", "install", NIGHTLY, "--no-self-update", "--profile", "minimal",
            "--component", "rustc-dev", "--component", "rust-src")
        run("lake", "exe", "cache", "get", *sorted(imports(backend)), cwd=backend)
    options = []
    if controls is not None:
        options.extend(["--controls", controls])
    for mod in (modules or ()):
        options.extend(["--module", mod])
    if changed_since is not None:
        options.extend(["--changed-since", changed_since.resolve()])
    if workers is not None:
        options.extend(["--workers", str(workers)])
    if report:
        options.extend(["--report", report.resolve()])
    run(sys.executable, HERE / "verify.py", "--aeneas", tools, "--control", *options)


def install(work, tools, lean, backend, archives, run):
    print("Checking release archives and preparing the isolated toolchains", flush=True)
    package = archive(work, AENEAS, "6dca5f08278f72cf49bf8fe6802ae0399e9acc5c85e0bc25c5c1b5f348f896c6", archives)
    run("tar", "-xzf", package, "-C", tools)
    if not archives:
        package.unlink()
    package = archive(work, LEAN, "49acada8749ad1343eff1224a3d2510ac61ed53363d37b5e738e8c587e7deabd", archives)
    with subprocess.Popen(["zstd", "-dc", package], stdout=subprocess.PIPE) as unpack:
        subprocess.run(["tar", "-xf", "-", "-C", lean, "--strip-components=1"], stdin=unpack.stdout,
                       check=True)
        if unpack.wait():
            raise SystemExit("Failed to decompress Lean")
    if not archives:
        package.unlink()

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


def parse(arguments=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="download the pinned tools that are missing")
    parser.add_argument("--keep", type=Path, metavar="DIR", nargs="?", const=default(),
                        help="keep the tools in DIR and reuse them. Without DIR: the folder KIT_PROOF_TOOLS "
                             "names, or ~/.local/share/teacher-kit/proof-tools")
    parser.add_argument("--archives", type=Path, help="reuse local Lean/Aeneas release archives by filename")
    parser.add_argument("--report", type=Path, help="save the validated source and theorem inventory")
    parser.add_argument("--controls", metavar="SPEC",
                        help="local subset of 0-based control indices/ranges (e.g. '0-5' or '32-41'); forbids --report")
    parser.add_argument("--module", action="append", metavar="NAME",
                        help="local subset of controls by Lean module or Rust file (repeatable/comma-separated); forbids --report")
    parser.add_argument("--changed-since", type=Path, metavar="RECORD",
                        help="local subset: run only controls whose dependencies changed since RECORD; forbids --report")
    parser.add_argument("--if-stale", nargs="?", const="", metavar="RECORD",
                        help="validate RECORD first (defaults to --report or dist/standard-audit/rust-proof.json) and skip if up to date")
    parser.add_argument("--workers", type=int,
                        help="parallel worker count for mutation controls (default: 4 on <=16 GiB RAM, scales on larger machines)")
    options = parser.parse_args(arguments)
    filtered = options.controls is not None or bool(options.module) or options.changed_since is not None
    if options.workers is not None and options.workers < 1:
        parser.error("--workers must be at least 1")
    if options.report and filtered:
        parser.error("--report requires all controls (do not combine --report with --controls, --module, or --changed-since)")
    if not options.fetch and not options.keep:
        parser.error("A temporary folder starts empty: pass --fetch. Or pass --keep to use a kept installation.")
    return options


if __name__ == "__main__":
    options = parse()
    if (platform.system(), platform.machine()) != ("Darwin", "arm64"):
        raise SystemExit("These release checksums are for Apple silicon macOS")
    for name in ("git", "rustup", *(("curl", "tar", "zstd") if options.fetch else ())):
        if not shutil.which(name):
            raise SystemExit(f"Missing {name}")
    extra = dict(
        controls=options.controls,
        modules=options.module,
        changed_since=options.changed_since,
        workers=options.workers,
        if_stale=options.if_stale,
    )
    if options.keep:
        home = options.keep.expanduser().resolve()
        reproduce(home, options.archives, options.report, fetch=options.fetch, **extra)
        print(f"The tools stay in {home}. To prove again without downloading:\n"
              f"  python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep {home}")
    else:
        with tempfile.TemporaryDirectory(prefix="kit-order-tools-") as tmp:
            reproduce(Path(tmp), options.archives, options.report, **extra)

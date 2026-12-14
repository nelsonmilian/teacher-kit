"""Make the copy of the algebra library that the kit carries: web/vendor/compute-engine-VERSION.tgz.

    python3 tools/get_algebra.py           download the pinned release from npm, check it, and write the copy
    python3 tools/get_algebra.py --check   change nothing; exit 1 if the copy in web/vendor is not that release

For development only: a teacher using the plugin never runs this. The library is the Compute Engine
(https://github.com/cortex-js/compute-engine, MIT). It is a second opinion in tests only: it works answers out
another way, and the tests compare them with what the kit's own engines give. No answer check calls it, no page
loads it and the skills do not carry it (decided 2026-12-14; docs/roadmap.md, "Next step"). The kit carries its
files so that the tests run with no network: the library's main module and the modules that one loads,
compressed. web/algebra.mjs loads the copy.

To move to a newer release: change VERSION, then INTEGRITY to what `npm view @cortex-js/compute-engine@VERSION
dist.integrity` prints, run this, and put the hash it prints in CONTENTS. Change VERSION in web/algebra.mjs and
the file name in web/vendor/README.md to the same release, and run the tests.
"""
from __future__ import annotations

import base64
import gzip
import hashlib
import io
import posixpath
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

VERSION = "0.212.0"
# What npm publishes for this release: the SHA-512 of its tarball.
INTEGRITY = "sha512-RmadgtiPAeaE5M+VOjgrHLEGyDcc7feLfYu6UaShIj+0YYEHX6mX8v9/IydOp6GoxQDeVVC+QUmiixiQKNoE9w=="
# The SHA-256 of the files the copy holds, each name and then its bytes, in order of name.
CONTENTS = "756eb4674d957feaa3e1f6a0c77cabd5214b78f790c8627e7530e5adf023c4fe"
TARBALL = f"https://registry.npmjs.org/@cortex-js/compute-engine/-/compute-engine-{VERSION}.tgz"
ENTRY = "compute-engine.js"          # under package/dist/esm-min/ in the release
ROOT = Path(__file__).resolve().parent.parent
COPY = ROOT / "web" / "vendor" / f"compute-engine-{VERSION}.tgz"
# import{a as b}from"./x.js"; import"./x.js"; and export{a}from"./x.js"; as the release writes them, each a whole
# statement: not the same words inside a string such as "read-only-import".
IMPORT = re.compile(r'(?<![\w$."\'`-])(?:import|export)\s*'
                    r'(?:(?:[\w$]+\s*,\s*)?(?:\{[^{}"]*\}|\*(?:\s*as\s+[\w$]+)?|[\w$]+)\s*from\s*)?"([^"\n]+)"\s*(?:;|$)')
ON_DEMAND = re.compile(r'(?<![\w$."\'`-])import\s*\(')


def release():
    """The release's tarball, checked against what npm publishes for it."""
    with urllib.request.urlopen(urllib.request.Request(TARBALL, headers={"User-Agent": "get_algebra.py"}), timeout=120) as response:
        data = response.read()
    kind, _, want = INTEGRITY.partition("-")
    got = base64.b64encode(hashlib.new(kind, data).digest()).decode()
    if got != want:
        raise SystemExit(f"The download is not release {VERSION}: its {kind} is {got}, and npm publishes {want}.")
    return data


def wanted(data):
    """{name: bytes} for the entry module and every module it loads, straight or through another, and the licence."""
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        held = {member.name: tar.extractfile(member).read() for member in tar.getmembers() if member.isfile()}
    base, files, todo = "package/dist/esm-min/", {}, [ENTRY]
    while todo:
        name = todo.pop()
        if name in files:
            continue
        files[name] = held[base + name]
        text = files[name].decode("utf-8")
        named = IMPORT.findall(text)
        todo += [posixpath.normpath(posixpath.join(posixpath.dirname(name), found)) for found in named if found.startswith(".")]
        # A module that names another package, or loads a file only when asked, would not be whole in the copy.
        outside = [found for found in named if not found.startswith(".")] + ON_DEMAND.findall(text)
        if outside:
            raise SystemExit(f"{name} loads something this copy would not hold: {sorted(set(outside))[:5]}")
    files["LICENSE"] = held["package/LICENSE"]
    # Node reads a .js file as a module only where a package.json beside it says so.
    files["package.json"] = b'{ "type": "module" }\n'
    return files


def contents(files):
    digest = hashlib.sha256()
    for name in sorted(files):
        digest.update(name.encode("utf-8") + b"\0" + files[name])
    return digest.hexdigest()


def packed(files):
    """The files as one .tgz. Names in order and no dates or owners, so the same files always pack the same way."""
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name in sorted(files):
            info = tarfile.TarInfo(name)
            info.size, info.mode, info.mtime = len(files[name]), 0o644, 0
            tar.addfile(info, io.BytesIO(files[name]))
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", compresslevel=9, mtime=0) as zipped:
        zipped.write(raw.getvalue())
    return out.getvalue()


def unpacked(path):
    with tarfile.open(path, mode="r:gz") as tar:
        return {member.name: tar.extractfile(member).read() for member in tar.getmembers() if member.isfile()}


def main(arguments):
    if "--check" in arguments:
        if not COPY.exists():
            print(f"missing: {COPY.relative_to(ROOT)}. Make it with: python3 tools/get_algebra.py")
            return 1
        got = contents(unpacked(COPY))
        if got != CONTENTS:
            print(f"{COPY.relative_to(ROOT)} holds {got}, and release {VERSION} is {CONTENTS}.")
            return 1
        return 0
    files = wanted(release())
    COPY.parent.mkdir(parents=True, exist_ok=True)
    for old in COPY.parent.glob("compute-engine-*.tgz"):
        old.unlink()
    COPY.write_bytes(packed(files))
    size = sum(len(data) for data in files.values())
    print(f"{COPY.relative_to(ROOT)}: {len(files)} files, {size:,} bytes, packed to {COPY.stat().st_size:,}")
    print(f'CONTENTS = "{contents(files)}"' + ("" if contents(files) == CONTENTS else "   <- put this in tools/get_algebra.py"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

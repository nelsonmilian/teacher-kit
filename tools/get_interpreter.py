"""Make the copy of the interpreter that the kit carries: web/sval.min.js and web/sval.LICENSE.

    python3 tools/get_interpreter.py              download the pinned release from npm, check it, and write the copy
    python3 tools/get_interpreter.py --from DIR   the same, from tarballs already in DIR, checked the same way
    python3 tools/get_interpreter.py --check      change nothing; exit 1 if the copy in web/ is not that release

For development only: a teacher using the plugin never runs this. The interpreter is sval
(https://github.com/Siubaak/sval, MIT), JavaScript written in JavaScript. Some viewers forbid a page to run code
(no eval), and there it is what runs the answer checks, a step at a time. The command line runs every check through
it as well, so that a check which would fail or give another answer in such a page is refused before a page is
built. The kit carries the file so that neither needs a network: the page holds it, and the skills hold it.

The file is the release's dist/sval.min.js, unchanged. It includes acorn, the parser sval reads code with, so
web/sval.LICENSE holds both licences.

To move to a newer release: change VERSION and INTEGRITY to what `npm view sval@VERSION dist.integrity` prints,
ACORN and ACORN_INTEGRITY to the acorn that release includes (its version is written in the file) and what npm
prints for it, run this, and put the hash it prints in CONTENTS. Then run the tests: web/test/everywhere.test.mjs
holds what the kit expects of the interpreter.
"""
from __future__ import annotations

import base64
import hashlib
import io
import sys
import tarfile
import urllib.request
from pathlib import Path

VERSION = "0.6.12"
# What npm publishes for each release: the SHA-512 of its tarball.
INTEGRITY = "sha512-WtV5ENDCklPd7Gqqzo3SD50ykaXNv3FcsMjidnh0FpLzCAOqP3ac1sAGFUitF8yS53QyAgss0+JuWtNPvVl4fA=="
ACORN = "8.14.1"
ACORN_INTEGRITY = "sha512-OvQ/2pUDKmgfCg++xsTX1wGxfTaszcHVcTctW4UJB4hibJx2HXxxO5UmVgyjMa+ZDsiaf5wWLXYpRWMmBI0QHg=="
# The SHA-256 of the two files the copy holds, each name and then its bytes, in order of name.
CONTENTS = "ab3529bd7f9872906734050421df9a31764c89897649406ceb6d145154a195ed"
ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
BETWEEN = ("\n\n----------------------------------------------------------------------\n\n"
           f"sval's built file includes acorn {ACORN} (https://github.com/acornjs/acorn), under this licence:\n\n")


def release(name, version, integrity, folder=None):
    """A release's tarball, checked against what npm publishes for it."""
    if folder:
        data = (Path(folder) / f"{name}-{version}.tgz").read_bytes()
    else:
        url = f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "get_interpreter.py"}), timeout=120) as response:
            data = response.read()
    kind, _, want = integrity.partition("-")
    got = base64.b64encode(hashlib.new(kind, data).digest()).decode()
    if got != want:
        raise SystemExit(f"This is not {name} {version}: its {kind} is {got}, and npm publishes {want}.")
    return data


def member(data, name):
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        return tar.extractfile(name).read()


def wanted(folder=None):
    """{name: bytes} for the two files the copy holds."""
    sval = release("sval", VERSION, INTEGRITY, folder)
    acorn = release("acorn", ACORN, ACORN_INTEGRITY, folder)
    built = member(sval, "package/dist/sval.min.js")
    if f'"{ACORN}"'.encode() not in built:
        raise SystemExit(f"sval {VERSION} does not include acorn {ACORN}: change ACORN to the version written in dist/sval.min.js.")
    licence = member(sval, "package/LICENSE").rstrip() + BETWEEN.encode() + member(acorn, "package/LICENSE").rstrip() + b"\n"
    return {"sval.min.js": built, "sval.LICENSE": licence}


def contents(files):
    digest = hashlib.sha256()
    for name in sorted(files):
        digest.update(name.encode("utf-8") + b"\0" + files[name])
    return digest.hexdigest()


def main(arguments):
    if "--check" in arguments:
        missing = [name for name in ("sval.min.js", "sval.LICENSE") if not (WEB / name).exists()]
        if missing:
            print(f"missing: web/{missing[0]}. Make it with: python3 tools/get_interpreter.py")
            return 1
        got = contents({name: (WEB / name).read_bytes() for name in ("sval.min.js", "sval.LICENSE")})
        if got != CONTENTS:
            print(f"web/sval.min.js and web/sval.LICENSE hold {got}, and release {VERSION} is {CONTENTS}.")
            return 1
        return 0
    folder = arguments[arguments.index("--from") + 1] if "--from" in arguments else None
    files = wanted(folder)
    for name, data in files.items():
        (WEB / name).write_bytes(data)
        print(f"web/{name}: {len(data):,} bytes")
    print(f'CONTENTS = "{contents(files)}"' + ("" if contents(files) == CONTENTS else "   <- put this in tools/get_interpreter.py"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""Bundle the production Rust checker and lesson controls in a single local HTML file."""
import base64
from pathlib import Path

from audit import HERE, OUT, ROOT, WASM, digest


def render():
    page = (HERE/"playground.html").read_text(encoding="utf8")
    module = (ROOT/"src/kit_wasm.mjs").read_text(encoding="utf8")
    if "</script" in module.lower() or "node:" in module:
        raise ValueError("The shared WASM interface must run in a standalone browser module")
    binary = base64.b64encode(WASM.read_bytes()).decode("ascii")
    return page.replace("/*MODULE*/", module).replace("/*WASM*/", binary).replace("@DIGEST@", digest(WASM)[:12])


def build(path: Path = OUT/"solve.html"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(render(), encoding="utf8")
    print(path)


if __name__ == "__main__":
    build()

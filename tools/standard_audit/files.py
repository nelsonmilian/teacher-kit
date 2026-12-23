"""Where the map keeps its files, and how it fingerprints and writes them."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "dist" / "standard-audit"
WASM = ROOT / "web/wasm/math_engine.wasm"
GRADER = ROOT / "web/grader.js"
GRADER_WASM = ROOT / "web/wasm/math_grader.wasm"


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf8")

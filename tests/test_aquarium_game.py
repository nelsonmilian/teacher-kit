"""Verify samples/aquarium-surface-and-volume/game.html stays valid and matches pack.toml verified math."""
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025")

ROOT = Path(__file__).resolve().parent.parent
SAMPLE = ROOT / "samples" / "aquarium-surface-and-volume"
GAME = SAMPLE / "game.html"
PACK = SAMPLE / "pack.toml"


def _extract_missions_via_node():
    html = GAME.read_text(encoding="utf-8")
    match = re.search(r"const MISSIONS = (\[.*?\n\]);", html, flags=re.S)
    assert match, "Could not locate MISSIONS array in game.html"
    code = f"const MISSIONS = {match.group(1)}; console.log(JSON.stringify(MISSIONS));"
    done = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def test_game_html_uses_pinned_jsdelivr_threejs_and_allowed_urls():
    html = GAME.read_text(encoding="utf-8")
    assert html.count("<script") == html.count("</script>")
    assert "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js" in html
    assert "OrbitControls.js" in html

    urls = set(re.findall(r"https://[^\s\"'`)<>]+", html))
    allowed = (
        "https://cdn.jsdelivr.net/npm/three@0.170.0/",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com",
        "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/",
        "http://www.w3.org/2000/svg",
    )
    assert all(url.startswith(allowed) for url in urls), sorted(u for u in urls if not u.startswith(allowed))


def test_game_missions_match_rust_wasm_verified_pack_answers_units_and_traps():
    pack = tomllib.loads(PACK.read_text(encoding="utf-8"))
    # The sample is written in format version 2: pack_file.py reads it and hands the engine its math, as a page's build does.
    math = subprocess.run([sys.executable, str(ROOT / "src" / "pack_file.py"), "--json", str(PACK)],
                          capture_output=True, text=True, check=True).stdout
    engine = (ROOT / "src" / "math_engine.mjs").as_uri()
    script = (f"import {{ loadMathEngineWasm }} from {json.dumps(engine)}; const kit = await loadMathEngineWasm(); "
              "let raw = ''; for await (const chunk of process.stdin) raw += chunk; "
              "process.stdout.write(JSON.stringify(kit.checkPackJson(raw)));")
    wasm = subprocess.run(["node", "--input-type=module", "-e", script], input=math, capture_output=True, text=True, check=True)
    report = json.loads(wasm.stdout)
    assert report["ok"]
    by_id = {row["id"]: row for row in report["results"]}
    pack_probs = {p["id"]: p for p in pack["problem"]}

    missions = _extract_missions_via_node()
    assert [m["id"] for m in missions] == [p["id"] for p in pack["problem"]]

    for mission in missions:
        pid = mission["id"]
        prob = pack_probs[pid]
        verified = by_id[pid]
        assert verified["ok"]
        assert mission["answer"] == str(prob["answer"])
        assert mission["unit"] == prob["unit"]["en"]
        assert mission["unit"] in mission["unitOptions"]
        assert [t["value"] for t in mission["traps"]] == verified["traps"]

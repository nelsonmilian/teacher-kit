"""Replay the function test programs against the two production checkers."""
from collections import Counter
import csv
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_functions_are_executable_and_disagreements_have_evidence(tmp_path):
    result = subprocess.run(
        ["node", "tools/function_parity.mjs", "--out", str(tmp_path)], cwd=ROOT,
        capture_output=True, text=True,
    )
    assert result.returncode == 0, (result.stdout + result.stderr)[-2200:]
    data = json.loads((tmp_path / "functions.json").read_text())
    with (tmp_path / "functions.csv").open(encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == len(data["cases"]) >= 348
    assert len({r["js"] for r in rows}) == len(rows)
    assert Counter(r["disposition"] for r in rows) == data["counts"]
    assert data["counts"]["shared key"] >= 334 and data["counts"].get("different domains", 0) <= 13
    assert data["counts"]["negative control"] == 1
    assert all(r["js"] and r["code"] and r["line"].isdigit() for r in rows)
    for row in rows:
        assert row["disposition"] in {"shared key", "negative control", "different domains"}
        if row["disposition"] == "shared key":
            assert row["matchingKey"] and row["rustMath"]
        elif row["disposition"] == "different domains":
            assert row["witness"] and row["reason"]
    assert any("tan(x).div(x)" in r["js"] and r["matchingKey"] == "1" for r in rows)
    assert any("maximum(x.mul" in r["js"] and r["disposition"] == "shared key" for r in rows)
    assert any("given.rate" in r["js"] and r["disposition"] == "shared key" for r in rows)
    # A letter may be below zero: the root of x squared is |x| and ln(x^2 y) is 2 ln|x| + ln y in both checkers.
    shared = {r["js"]: r["matchingKey"] for r in rows if r["disposition"] == "shared key"}
    assert shared.get("return root(x.pow(2));") == "|x|"
    assert shared.get("return ln(x.pow(2).mul(y));") in {"2\\ln|x| + \\ln y", "2 ln|x| + ln y"}, shared.get("return ln(x.pow(2).mul(y));")
    assert shared.get("return root(x.pow(2)).integral(-1, 1);") == "1"
    # An area takes the antiderivative with its bars, and a quarter circle is worked in decimals, in both.
    assert shared.get("return P(1).div(x).integral(-3, -1);") == "-\\ln 3"
    assert shared.get("return tan(x).integral(2, 3);") == "\\ln|\\cos 2| - \\ln|\\cos 3|"
    assert shared.get("return rounded(tan(x).integral(2, 3), 0.001);") == "-867/1000"
    assert shared.get("return rounded(integral(root(P(1).sub(x.pow(2))), 0, 1), 0.001);") == "157/200"


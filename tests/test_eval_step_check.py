"""The step-check evaluation harness is reproducible and gated on a seeded fixture."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tools" / "evals" / "fixtures" / "k12_step_sample.json"
EXPECTED = ROOT / "tools" / "evals" / "fixtures" / "k12_step_sample.summary.json"


def test_step_check_matches_the_seeded_fixture_summary():
    done = subprocess.run(
        ["node", "tools/evals/step_check.mjs", str(FIXTURE)],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    got = json.loads(done.stdout)
    assert got == json.loads(EXPECTED.read_text(encoding="utf-8"))


def test_step_check_percent_and_trailing_check_equation():
    script = (
        "import { classifyPart, extractFinalValue } from './tools/evals/step_check.mjs';"
        "console.log(JSON.stringify({"
        "badPct: classifyPart('50% = 50').status,"
        "goodPct: classifyPart('50% = 0.5').status,"
        "finalVal: extractFinalValue(['2x = 8', 'x = 8 ÷ 2 = 4', '2 × 4 + 5 = 13']),"
        "decVal: extractFinalValue(['x = 0.5', '4 × 0.5 + 3 = 5']),"
        "revAssign: extractFinalValue(['8 = 2x', '4 = x', '2 × 4 + 5 = 13']),"
        "revCheck: extractFinalValue(['2x = 8', 'x = 4', '13 = 2 × 4 + 5'])"
        "}));"
    )
    done = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    got = json.loads(done.stdout)
    assert got == {
        "badPct": "false",
        "goodPct": "true",
        "finalVal": "4",
        "decVal": "0.5",
        "revAssign": "4",
        "revCheck": "4",
    }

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

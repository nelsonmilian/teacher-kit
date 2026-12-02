"""The environment check runs anywhere Python does and prints a block a teacher can copy."""
import json
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).parent.parent / "src" / "env_check.py"


def test_look_only_run_reports_the_facts_as_json():
    done = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True)
    block = done.stdout.split("RESULT-START")[1].split("RESULT-END")[0]
    report = json.loads(block)
    assert report["facts"]["python_ok"] is True
    assert report["animation"] is None
    assert done.returncode == 0

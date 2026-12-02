"""The kit check says what can run here, in words a teacher can read, and as a block to copy."""
import json
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).parent.parent / "src" / "env_check.py"


def run():
    done = subprocess.run([sys.executable, str(SCRIPT)], capture_output=True, text=True)
    block = done.stdout.split("RESULT-START")[1].split("RESULT-END")[0]
    return done, json.loads(block)


def test_it_reports_python_node_and_the_web_as_json():
    done, report = run()
    assert report["python_ok"] is True
    assert set(report) >= {"python", "python_ok", "node", "jsdelivr"}
    assert done.returncode == 0


def test_it_installs_nothing_and_says_so():
    done, _ = run()
    assert "installs nothing" in done.stdout
    assert "--animation" not in SCRIPT.read_text(encoding="utf-8")

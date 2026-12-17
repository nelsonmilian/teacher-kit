"""Report whether this computer, or this claude.ai conversation, can build Teacher Kit pages.

    python3 env_check.py

The kit installs nothing. Pages are built with Python's standard library and Node: Node runs every answer check and
draws the page before it is built. The animation and the typesetting of the math run in the browser that opens it.
"""
from __future__ import annotations

import json
import platform
import shutil
import subprocess
import sys
import urllib.request

MIN_PYTHON = (3, 11)
MANIM_WEB = "https://cdn.jsdelivr.net/npm/manim-web@0.42.0/dist/manim-web.browser.js"


def reach(url):
    try:
        request = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(request, timeout=10) as reply:
            return {"ok": reply.status < 400, "note": f"HTTP {reply.status}"}
    except Exception as error:  # any failure means "not reachable"; the note says why
        return {"ok": False, "note": f"{type(error).__name__}: {error}"[:200]}


def node_version():
    node = shutil.which("node")
    if not node:
        return None
    try:
        return subprocess.run([node, "--version"], capture_output=True, text=True, timeout=20).stdout.strip() or None
    except (OSError, subprocess.TimeoutExpired):
        return None


def look():
    return {
        "system": f"{platform.system()} {platform.machine()}",
        "python": platform.python_version(),
        "python_ok": sys.version_info >= MIN_PYTHON,
        "node": node_version(),
        "jsdelivr": reach(MANIM_WEB),
    }


def describe(facts):
    def yes(value):
        return "yes" if value else "no"
    return "\n".join([
        "Teacher Kit: environment check. The kit installs nothing.",
        f"  System            {facts['system']}, Python {facts['python']}",
        f"  Build pages       {'ready' if facts['python_ok'] and facts['node'] else 'NOT ready: ' + ' and '.join(need for need, ok in (('Python 3.11 or newer', facts['python_ok']), ('Node, which checks every answer and draws the page', facts['node'])) if not ok)}",
        f"  Check answers     {'with Node ' + facts['node'] if facts['node'] else 'NOT here: Node is not installed'}",
        f"  Reach jsdelivr    {yes(facts['jsdelivr']['ok'])} ({facts['jsdelivr']['note']}). The page loads its animation engine from there when it opens.",
    ])


def main():
    facts = look()
    print(describe(facts))
    print("\nRESULT-START")
    print(json.dumps(facts, indent=1))
    print("RESULT-END")
    return 0 if facts["python_ok"] and facts["node"] else 1


if __name__ == "__main__":
    sys.exit(main())

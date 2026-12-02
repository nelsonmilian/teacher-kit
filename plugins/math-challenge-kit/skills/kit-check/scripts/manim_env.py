"""Find or install the Manim animation engine, in the kit's own folder.

Used by the kit check and by the animation renderer. It uses only what ships with Python.

On a teacher's own computer the kit never touches the system: Manim goes into
~/.math-challenge-kit/venv. Inside a throwaway sandbox, such as a claude.ai conversation,
sandbox=True also lets it add the system build files that Manim's drawing libraries need on Linux.
"""
from __future__ import annotations

import importlib.util
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

MIN_PYTHON = (3, 11)
VENV_PYTHON = "3.13"  # the version uv is asked for when it builds the kit's own environment
KIT_HOME = Path(os.environ.get("MATH_KIT_HOME", Path.home() / ".math-challenge-kit"))
# What pycairo and manimpango need in order to be built on Debian or Ubuntu. Neither publishes ready-built Linux files.
BUILD_FILES = ["build-essential", "pkg-config", "python3-dev", "libcairo2-dev", "libpango1.0-dev"]
HAS_MANIM = "import importlib.util, sys; sys.exit(0 if importlib.util.find_spec('manim') else 1)"


def run(cmd, timeout, cwd=None, env=None):
    """Run a command. Return (worked, seconds it took, last lines it printed)."""
    start = time.monotonic()
    try:
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=cwd, env=env)
        lines = (done.stdout + "\n" + done.stderr).strip().splitlines()
        return done.returncode == 0, round(time.monotonic() - start, 1), lines[-25:]
    except subprocess.TimeoutExpired:
        return False, round(time.monotonic() - start, 1), [f"stopped after {timeout} seconds"]
    except OSError as error:
        return False, round(time.monotonic() - start, 1), [str(error)]


def venv_python(home=None):
    inside = "Scripts/python.exe" if os.name == "nt" else "bin/python"
    return Path(home or KIT_HOME) / "venv" / inside


def _report(ok, step, seconds=0, output=()):
    return {"ok": ok, "step": step, "seconds": seconds, "output": [] if ok else list(output)}


def _add_build_files():
    """Sandbox only: add the system packages Manim's drawing libraries are built from."""
    is_root = hasattr(os, "geteuid") and os.geteuid() == 0
    if not (shutil.which("apt-get") and is_root):
        return False, ["Build files can only be added automatically as root on Debian or Ubuntu."]
    run(["apt-get", "update"], 300)
    ok, _, output = run(["apt-get", "install", "-y", "--no-install-recommends", *BUILD_FILES], 900)
    return ok, output


def has_fonts():
    """Linux only: is there any font to draw text with? A bare container can have none, and text then comes out blank."""
    if not sys.platform.startswith("linux"):
        return True
    if not shutil.which("fc-list"):
        return False
    try:
        return bool(subprocess.run(["fc-list"], capture_output=True, text=True, timeout=60).stdout.strip())
    except (OSError, subprocess.TimeoutExpired):
        return False


def ensure_manim(sandbox=False):
    """Return (the Python that can run Manim, or None) and a report of what was done."""
    if importlib.util.find_spec("manim"):
        return Path(sys.executable), _report(True, "Manim was already here")
    if venv_python().exists() and run([str(venv_python()), "-c", HAS_MANIM], 60)[0]:
        return venv_python(), _report(True, "Manim was already in the kit's own folder")

    uv = shutil.which("uv")
    if not uv and sys.version_info < MIN_PYTHON:
        return None, _report(False, "find a new enough Python", output=[f"Python {sys.version.split()[0]} is too old and uv is not installed."])

    KIT_HOME.mkdir(parents=True, exist_ok=True)
    python = venv_python()
    if not python.exists():
        venv = str(KIT_HOME / "venv")
        make = [uv, "venv", "--python", VENV_PYTHON, venv] if uv else [sys.executable, "-m", "venv", venv]
        ok, seconds, output = run(make, 300)
        if not ok and not sandbox:
            return None, _report(False, "make the kit's own Python environment", seconds, output)
        if not ok:
            python = Path(sys.executable)  # a sandbox is thrown away afterwards, so its own Python may be used

    def install():
        if uv and python == venv_python():
            return run([uv, "pip", "install", "--python", str(python), "manim"], 1200)
        cmd = [str(python), "-m", "pip", "install", "manim"]
        ok, seconds, output = run(cmd, 1200)
        if not ok and sandbox and any("externally-managed" in line for line in output):
            ok, seconds, output = run([*cmd, "--break-system-packages"], 1200)
        return ok, seconds, output

    if sandbox and not has_fonts() and shutil.which("apt-get"):
        run(["apt-get", "update"], 300)
        run(["apt-get", "install", "-y", "--no-install-recommends", "fontconfig", "fonts-dejavu-core"], 600)
    ok, seconds, output = install()
    if not ok and sandbox:
        added, notes = _add_build_files()
        if added:
            ok, more, output = install()
            seconds += more
        else:
            output = [*output, *notes]
    return (python if ok else None), _report(ok, "install Manim", seconds, output)

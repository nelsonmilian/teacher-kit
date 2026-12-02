#!/usr/bin/env python3
"""Report whether this computer, or this claude.ai conversation, can run the Math Challenge Kit.

It uses only what ships with Python, so it can run before anything else is installed.

    python3 env_check.py               look only, change nothing
    python3 env_check.py --animation   also install the Manim animation engine into the
                                       kit's own folder and render a one-second test clip
    python3 env_check.py --animation --sandbox
                                       the same, inside a throwaway sandbox such as a claude.ai
                                       conversation, where system packages may be added
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import platform
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

import manim_env
from manim_env import MIN_PYTHON, run

SKILL_DIR = Path(__file__).resolve().parent.parent

TOOLS = ("uv", "pip", "pkg-config", "cc", "gcc", "ffmpeg", "latex", "apt-get")
MODULES = ("sympy", "manim", "cairo", "manimpango", "numpy", "av")

# Text and shapes only. The kit never uses LaTeX, so a teacher does not have to install it.
TEST_SCENE = """\
from manim import DOWN, RIGHT, Circle, Create, Scene, Square, Text, VGroup, Write


class KitCheck(Scene):
    def construct(self):
        shapes = VGroup(Square(), Circle()).arrange(RIGHT)
        label = Text("3/5 + 4/5", font_size=48).next_to(shapes, DOWN)
        self.play(Create(shapes), Write(label), run_time=1)
"""


def reach(url):
    """Can this machine open a web address? Manim comes from pypi.org."""
    try:
        request = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(request, timeout=10) as reply:
            return {"ok": reply.status < 400, "note": f"HTTP {reply.status}"}
    except Exception as error:  # any failure here means "not reachable", and the note says why
        return {"ok": False, "note": f"{type(error).__name__}: {error}"[:200]}


def pkg_config_has(library):
    """Are the build files for a system library present? Needed to build Manim's drawing parts on Linux."""
    if not shutil.which("pkg-config"):
        return False
    return run(["pkg-config", "--exists", library], 20)[0]


def memory_gb():
    try:
        return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1e9, 1)
    except (ValueError, OSError, AttributeError):
        return None


def disk_free_gb():
    try:
        return round(shutil.disk_usage(Path.home()).free / 1e9, 1)
    except OSError:
        return None


def look():
    """Gather the facts without changing anything."""
    return {
        "system": platform.system(),
        "release": platform.release(),
        "machine": platform.machine(),
        "libc": " ".join(platform.libc_ver()).strip(),
        "python": platform.python_version(),
        "python_ok": sys.version_info >= MIN_PYTHON,
        "cpus": os.cpu_count(),
        "memory_gb": memory_gb(),
        "disk_free_gb": disk_free_gb(),
        "skill_dir": str(SKILL_DIR),
        "skills_beside_this_one": sorted(p.name for p in SKILL_DIR.parent.iterdir() if p.is_dir()),
        "tools": {name: bool(shutil.which(name)) for name in TOOLS},
        "modules": {name: importlib.util.find_spec(name) is not None for name in MODULES},
        "build_files": {name: pkg_config_has(name) for name in ("cairo", "pangocairo")},
        "fonts": manim_env.has_fonts(),
        "pypi": reach("https://pypi.org/simple/manim/"),
    }


def render_test(python):
    """Render a one-second clip and check that a video file really came out."""
    with tempfile.TemporaryDirectory() as folder:
        scene = Path(folder) / "kit_check_scene.py"
        scene.write_text(TEST_SCENE, encoding="utf-8")
        cmd = [str(python), "-m", "manim", "render", "-ql", "--disable_caching",
               "--media_dir", str(Path(folder) / "media"), str(scene), "KitCheck"]
        ok, seconds, output = run(cmd, 600, cwd=folder)
        clips = list(Path(folder).rglob("KitCheck.mp4"))
        size = clips[0].stat().st_size if clips else 0
        worked = ok and size > 0
        return {"ok": worked, "seconds": seconds, "clip_bytes": size, "output": [] if worked else output}


def yes_no(value):
    return "yes" if value else "no"


def describe(facts, animation):
    """The same facts in words a teacher can read."""
    tools, build = facts["tools"], facts["build_files"]
    lines = [
        "Math Challenge Kit: environment check",
        f"  System           {facts['system']} {facts['machine']}, Python {facts['python']}",
        f"  Answer checker   {'ready, nothing to install' if facts['python_ok'] else 'NOT ready: needs Python 3.11 or newer'}",
        f"  Can reach PyPI   {yes_no(facts['pypi']['ok'])} ({facts['pypi']['note']})",
        f"  Manim here now   {yes_no(facts['modules']['manim'])}",
        f"  Fonts for text   {yes_no(facts['fonts'])}",
        f"  To build Manim   pkg-config {yes_no(tools['pkg-config'])}, C compiler {yes_no(tools['cc'] or tools['gcc'])}, "
        f"cairo files {yes_no(build['cairo'])}, pango files {yes_no(build['pangocairo'])}",
    ]
    if animation is None:
        lines.append("  Animation        not tried. Run again with --animation to install Manim and render a test clip.")
    else:
        install, render = animation["install"], animation.get("render")
        if not install["ok"]:
            lines.append(f"  Animation        NOT ready: could not {install['step']} ({install['seconds']} s)")
        elif not render["ok"]:
            lines.append(f"  Animation        NOT ready: Manim installed but the test clip did not render ({render['seconds']} s)")
        else:
            lines.append(f"  Animation        ready: test clip rendered in {render['seconds']} s "
                         f"({render['clip_bytes']} bytes); install step took {install['seconds']} s")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--animation", action="store_true",
                        help="install Manim into the kit's own folder and render a one-second test clip")
    parser.add_argument("--sandbox", action="store_true",
                        help="only in a throwaway sandbox such as claude.ai: allow system packages to be added")
    args = parser.parse_args()

    facts = look()
    animation = None
    if args.animation:
        python, install = manim_env.ensure_manim(sandbox=args.sandbox)
        animation = {"install": install}
        if python:
            animation["render"] = render_test(python)

    print(describe(facts, animation))
    print("\nRESULT-START")
    print(json.dumps({"facts": facts, "animation": animation}, indent=1))
    print("RESULT-END")

    animation_ok = animation is None or (animation["install"]["ok"] and animation["render"]["ok"])
    return 0 if facts["python_ok"] and animation_ok else 1


if __name__ == "__main__":
    sys.exit(main())

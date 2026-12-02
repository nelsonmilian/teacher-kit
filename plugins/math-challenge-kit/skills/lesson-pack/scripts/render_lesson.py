"""Render a teaching animation and report on it.

    python3 render_lesson.py LESSON.py --out FOLDER --lang en|es|both --quality l|m|h

It writes the video, one still picture for each caption so the result can be looked at, and it
prints what the scene's own layout check found. It exits with 1 if the layout check found a
problem, so the scene can be fixed and rendered again before anyone is shown it.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import manim_env

HERE = Path(__file__).resolve().parent
_SCENE = re.compile(r"^class\s+(\w+)\s*\(\s*(?:kit_scene\.)?KitScene\s*\)", re.MULTILINE)

# Runs in the Python that has Manim, which brings the video library (av) with it.
# For each moment a caption finished, it saves the picture that was on screen just before.
STILLS = """
import json, sys
import av
video, prefix, moments = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
with av.open(video) as container:
    length = float(container.duration or 0) / av.time_base
    if not moments:
        moments = [length * step / 4 for step in (1, 2, 3, 4)]
    if len(moments) > 12:
        moments = [moments[round(index * (len(moments) - 1) / 11)] for index in range(12)]
    saved, last = [], None
    for frame in container.decode(video=0):
        last = frame
        while len(saved) < len(moments) and frame.time is not None and frame.time >= moments[len(saved)] - 0.3:
            path = f"{prefix}-{len(saved) + 1:02d}.png"
            frame.to_image().save(path)
            saved.append(path)
    if last is not None and len(saved) < len(moments):
        path = f"{prefix}-{len(saved) + 1:02d}.png"
        last.to_image().save(path)
        saved.append(path)
print(json.dumps(saved))
"""


class RenderError(Exception):
    """The animation could not be rendered."""


def scene_names(source):
    """The classes in a lesson file that are built on KitScene."""
    return _SCENE.findall(source)


def render(scene_file, out_folder, lang="both", quality="m", python=None, sandbox=False):
    """Render the lesson. Return the video, the still pictures, and what the layout check found."""
    scene_file = Path(scene_file).resolve()
    names = scene_names(scene_file.read_text(encoding="utf-8"))
    if not names:
        raise RenderError(f"{scene_file.name} has no class built on KitScene. Every lesson must start from "
                          "KitScene so that its layout and its statements are checked.")
    if python is None:
        python, report = manim_env.ensure_manim(sandbox=sandbox)
        if python is None:
            raise RenderError(f"Manim is not available here. Could not {report['step']}.\n" + "\n".join(report["output"]))
    out_folder = Path(out_folder)
    with tempfile.TemporaryDirectory() as work:
        report_file = Path(work) / "report.json"
        paths = [str(HERE), os.environ.get("PYTHONPATH", "")]
        env = dict(os.environ, KIT_LANG=lang, KIT_LAYOUT_REPORT=str(report_file),
                   PYTHONPATH=os.pathsep.join(path for path in paths if path))
        cmd = [str(python), "-m", "manim", "render", f"-q{quality}", "--disable_caching",
               "--media_dir", str(Path(work) / "media"), "-o", "lesson", str(scene_file), names[0]]
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=1800, cwd=work, env=env)
        clips = [path for path in Path(work).rglob("lesson.mp4") if "partial_movie_files" not in path.parts]
        if done.returncode != 0 or not clips:
            tail = (done.stdout + "\n" + done.stderr).strip().splitlines()[-30:]
            raise RenderError("The animation did not render.\n" + "\n".join(tail))
        found = json.loads(report_file.read_text(encoding="utf-8"))
        out_folder.mkdir(parents=True, exist_ok=True)
        video = out_folder / f"{scene_file.stem}-{lang}.mp4"
        shutil.move(str(clips[0]), video)
    (out_folder / "frames").mkdir(exist_ok=True)
    prefix = out_folder / "frames" / f"{scene_file.stem}-{lang}"
    stills = subprocess.run([str(python), "-c", STILLS, str(video), str(prefix), json.dumps(found["moments"])],
                            capture_output=True, text=True, timeout=600)
    frames = [Path(path) for path in json.loads(stills.stdout)] if stills.returncode == 0 else []
    return {"video": video, "frames": frames, "problems": found["problems"], "confirmed": found["confirmed"]}


def main(arguments):
    parser = argparse.ArgumentParser(description="Render a teaching animation and report on it.")
    parser.add_argument("scene")
    parser.add_argument("--out", default="out")
    parser.add_argument("--lang", choices=("en", "es", "both"), default="both")
    parser.add_argument("--quality", choices=("l", "m", "h"), default="m", help="l is quick and rough, h is slow and sharp")
    parser.add_argument("--sandbox", action="store_true",
                        help="only in a throwaway sandbox such as claude.ai: allow system packages to be added")
    options = parser.parse_args(arguments)
    try:
        result = render(options.scene, options.out, options.lang, options.quality, sandbox=options.sandbox)
    except (RenderError, OSError, subprocess.TimeoutExpired) as error:
        print(error)
        return 1
    print(f"Video: {result['video']}")
    print("Still pictures, one per caption. Look at each before handing the video over:")
    for frame in result["frames"]:
        print(f"  {frame}")
    print("Confirmed by code before it was shown: " + ("; ".join(result["confirmed"]) or "nothing. Use confirm() for every equation on screen."))
    if not result["problems"]:
        print("Layout check: nothing found.")
        return 0
    print("Layout check found problems. Fix the scene and render again:")
    for problem in result["problems"]:
        print(f"  {problem['kind']} at {problem['time']} s: {' | '.join(problem['what'])}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

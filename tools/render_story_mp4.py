"""Render any Teacher Kit story lesson to a smooth H.264 MP4 video using headless Chrome and ffmpeg.

    python3 tools/render_story_mp4.py aquarium-surface-and-volume
    python3 tools/render_story_mp4.py pack.toml --story story.js --out story.mp4 --fps 30 --width 1280

Checks the pack and story math first (refusing untrue math), builds the self-contained page.html
in a temporary directory, films the live stage and caption bar frame-by-frame on a deterministic
clock at --fps, and pipes directly to ffmpeg (H.264 yuv420p, +faststart, zero audio track).
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples"


def resolve_inputs(target, story_arg, out_arg):
    """Resolve a sample folder name or explicit pack.toml path into (pack_path, story_path, out_path)."""
    candidate = Path(target)
    if candidate.is_dir():
        pack_path = candidate / "pack.toml"
        story_path = Path(story_arg) if story_arg else candidate / "story.js"
        out_path = Path(out_arg) if out_arg else candidate / "story.mp4"
    elif (SAMPLES / target / "pack.toml").exists():
        sample = SAMPLES / target
        pack_path = sample / "pack.toml"
        story_path = Path(story_arg) if story_arg else sample / "story.js"
        out_path = Path(out_arg) if out_arg else sample / "story.mp4"
    else:
        pack_path = candidate
        story_path = Path(story_arg) if story_arg else pack_path.parent / "story.js"
        out_path = Path(out_arg) if out_arg else story_path.with_suffix(".mp4")
    if not pack_path.exists():
        raise FileNotFoundError(f"No pack.toml found at {pack_path}")
    if not story_path.exists():
        raise FileNotFoundError(f"No story.js found at {story_path}")
    return pack_path.resolve(), story_path.resolve(), out_path.resolve()


def parse_args(argv):
    parser = argparse.ArgumentParser(description="Render a Teacher Kit story.js to an H.264 MP4.")
    parser.add_argument("target", help="Sample name under samples/, sample folder, or path to pack.toml")
    parser.add_argument("--story", help="Path to story.js (defaults to sibling story.js)")
    parser.add_argument("--out", help="Output MP4 path (defaults to sibling story.mp4)")
    parser.add_argument("--fps", type=int, default=30, help="Frames per second (1-60, default 30)")
    parser.add_argument("--width", type=int, default=1280, help="Output pixel width (320-1920, default 1280)")
    parser.add_argument("--hold", type=float, default=2.5, help="Live ambient hold seconds after final beat (default 2.5)")
    parser.add_argument("--crf", type=int, default=18, help="H.264 CRF quality (10-32, default 18)")
    parser.add_argument("--lang", help="Optional language code to open in (e.g. en, es, both)")
    return parser.parse_args(argv)


def render_story(pack_path, story_path, out_path, *, fps=30, width=1280, hold=2.5, crf=18, lang=None):
    """Validate, build, and render a story.js lesson to out_path as H.264 MP4."""
    sys.path.insert(0, str(ROOT / "src"))
    sys.path.insert(0, str(ROOT / "tools"))
    import build_page
    import get_chrome

    chrome = get_chrome.find()
    if chrome is None:
        raise RuntimeError(get_chrome.MISSING)
    for tool in ("node", "ffmpeg"):
        if not shutil.which(tool):
            raise RuntimeError(f"Rendering an MP4 requires {tool}, which is not installed here.")

    # Verify all pack and story math before launching Chrome.
    subprocess.run(
        ["node", str(ROOT / "src" / "check_answers.mjs"), str(pack_path), "--story", str(story_path)],
        check=True,
    )

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        work = Path(tmp)
        html = build_page.build(pack_path, story_path=story_path, lang=lang)
        page_file = work / "page.html"
        page_file.write_text(html, encoding="utf-8")
        job_file = work / "job.json"
        job_file.write_text(
            json.dumps({
                "page": str(page_file),
                "out": str(out_path),
                "profile": str(work / "profile"),
                "fps": fps,
                "width": width,
                "hold": hold,
                "crf": crf,
                "hash": "lesson",
            }),
            encoding="utf-8",
        )
        done = subprocess.run(
            ["node", str(ROOT / "tools" / "render_story_video.mjs"), str(job_file), str(chrome)],
            capture_output=True,
            text=True,
        )
        if done.returncode != 0:
            raise RuntimeError((done.stderr or done.stdout or "Video render failed.").strip())
        if not out_path.exists() or out_path.stat().st_size == 0:
            raise RuntimeError(f"Expected non-empty MP4 at {out_path}")
        return json.loads(done.stdout.strip().splitlines()[-1])


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        pack_path, story_path, out_path = resolve_inputs(args.target, args.story, args.out)
        info = render_story(
            pack_path,
            story_path,
            out_path,
            fps=args.fps,
            width=args.width,
            hold=args.hold,
            crf=args.crf,
            lang=args.lang,
        )
    except Exception as error:
        sys.exit(f"MP4 render failed: {error}")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Wrote {out_path} ({info['frames']} frames @ {info['fps']} fps, {info['seconds']}s, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()

"""Draw each sample's pictures into its own folder: its worksheet, its lesson or story, and its lesson plan.

    python3 tools/build_sample_pictures.py [sample ...]

With no names, every folder in samples/ with a pack.toml. Each gets worksheet.png, the first sheet of its worksheet
as the page shows it (for a book, four of its pages side by side: the cover, the first page, one from the middle and
the first page of answers); lesson.gif or story.gif, its lesson or story played from the first step to the last, each step
held for as long as the page holds it (a story a step at a time, as each step settles: its painted stage never stands
still, and a GIF of every moment of it runs to megabytes); plan.png, the top of its lesson plan, if it has a plan.toml;
and for a book, book-<lang>.pdf in each of its languages, the book as it prints. A picture the sample already has
under one of these names is replaced. Pictures under any other name are left alone.

The page is built from the sample as build_page.py builds it and filmed in Chrome by tools/sample_shots.mjs, which
waits for every answer to be confirmed and the math typeset, and refuses a page whose checks fail or a lesson that
stops. It needs the pinned Chrome (python3 tools/get_chrome.py), Node 22 or newer, ffmpeg for the clips, and the
internet, because the page loads manim-web and its fonts.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples"
SHEET = {"hash": "worksheet", "selector": "#kit-worksheet .sheet", "pad": {"x": 88, "y": 30}, "width": 992, "file": "worksheet.png"}
PLAN = {"hash": "", "selector": ".kit-wrap.plan", "pad": {"x": 0, "y": 0}, "width": 992, "file": "plan.png"}
LESSON_WIDTH = 896  # pixels across a lesson's clip, as in the README's first one
LAST_HOLD = 3.0     # seconds the last frame of a lesson stays before the clip starts again
PLAN_HEIGHT = 1400  # pixels of a plan kept, from its top: the plan's opening, not all of it
BOOK_PAGE = 850     # pixels across one page of a book as it is filmed
BOOK_SHOWN = 496    # and as it is shown, four side by side


def clip(folder, to):
    """A GIF from a lesson's frames, each shown for as long as it was on the stage."""
    frames = json.loads((folder / "frames.json").read_text(encoding="utf-8"))
    end = frames.pop()["end"]
    times = [frame["at"] for frame in frames] + [end]
    shown = [max(0.02, (after - at) / 1000) for at, after in zip(times, times[1:])]
    shown[-1] += LAST_HOLD
    listing = "".join(f"file '{frame['file']}'\nduration {seconds:.3f}\n" for frame, seconds in zip(frames, shown))
    # ffmpeg honours the last duration only when the last file is named once more.
    (folder / "frames.txt").write_text(listing + f"file '{frames[-1]['file']}'\n", encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "frames.txt", "-filter_complex",
                    "[0:v]split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
                    "-fps_mode", "vfr", "-loop", "0", str(to)], cwd=folder, check=True)


def flatten(picture, to, height=None):
    """A sheet's picture in 256 colours, which looks the same and takes half the room; cut to height from the top."""
    cut = f"crop=iw:min(ih\\,{height}):0:0," if height else ""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(picture), "-filter_complex",
                    f"[0:v]{cut}split[a][b];[a]palettegen=max_colors=256:reserve_transparent=0[p];[b][p]paletteuse=dither=none",
                    "-pred", "mixed", str(to)], check=True)


def book_pages(pack):
    """The pages of a book that stand for it: the cover, its first page, one from the middle and the first answers."""
    page = ".kit-sheet.book .sheet > section.page"
    middle = len(pack["problem"]) // 2 + 1
    # The cover and the page for the adult come before the first activity, so activity n is the page n + 2.
    wanted = [f"{page}:nth-of-type(1)", f"{page}:nth-of-type(3)", f"{page}:nth-of-type({middle + 2})", f"{page}.answers"]
    return [{"hash": "worksheet", "selector": selector, "pad": {"x": 0, "y": 0}, "width": BOOK_PAGE, "file": f"book{n}.png"}
            for n, selector in enumerate(wanted, 1)]


def side_by_side(work, files, to):
    """Pages of a book in a row, each the same size and set in a grey margin, so that each reads as a page."""
    inputs = [arg for name in files for arg in ("-i", str(work / name))]
    framed = "".join(f"[{n}:v]scale={BOOK_SHOWN}:-2,pad=iw+16:ih+16:8:8:color=0xE2DFE6[p{n}];" for n in range(len(files)))
    row = "".join(f"[p{n}]" for n in range(len(files))) + f"hstack=inputs={len(files)}"
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", framed + row, "-frames:v", "1", str(to)],
                   check=True)


def film(job, work, chrome):
    (work / "job.json").write_text(json.dumps(job), encoding="utf-8")
    subprocess.run(["node", str(ROOT / "tools" / "sample_shots.mjs"), str(work / "job.json"), str(chrome)], check=True)


def pictures(sample, work, chrome, build_page, lesson_plan, pack_file):
    """Film one sample into work, and put its pictures in its folder."""
    lesson, story = sample / "lesson.js", sample / "story.js"
    page = build_page.build(sample / "pack.toml", lesson if lesson.exists() else None,
                            story_path=story if story.exists() else None)
    (work / "page.html").write_text(page, encoding="utf-8")
    moving = "lesson" if lesson.exists() else "story" if story.exists() else None
    pack = pack_file.load(sample / "pack.toml")
    stills = book_pages(pack) if pack_file.is_book(pack) else [SHEET]
    film({"page": str(work / "page.html"), "folder": str(work), "stills": stills,
          "lesson": {"hash": "lesson", "prefix": "frame", "width": LESSON_WIDTH, "steps": moving == "story",
                     "every": 250 if moving == "story" else 100} if moving else None}, work, chrome)
    made = ["worksheet.png"]
    if pack_file.is_book(pack):
        side_by_side(work, [still["file"] for still in stills], work / "worksheet.png")
    flatten(work / "worksheet.png", sample / "worksheet.png")
    if pack_file.is_book(pack):
        # One book in each language, as a parent prints it from the Book tab.
        for lang in pack["langs"]:
            (work / f"book-{lang}.html").write_text(build_page.build(sample / "pack.toml", lang=lang), encoding="utf-8")
            film({"page": str(work / f"book-{lang}.html"), "folder": str(work), "stills": [],
                  "prints": [{"hash": "worksheet", "file": f"book-{lang}.pdf"}], "lesson": None}, work, chrome)
            shutil.copyfile(work / f"book-{lang}.pdf", sample / f"book-{lang}.pdf")
            made.append(f"book-{lang}.pdf")
    if moving:
        clip(work, sample / f"{moving}.gif")
        made.append(f"{moving}.gif")
    if (sample / "plan.toml").exists():
        (work / "plan.html").write_text(lesson_plan.build(sample / "plan.toml"), encoding="utf-8")
        film({"page": str(work / "plan.html"), "folder": str(work), "stills": [PLAN],
              "prints": [{"hash": "", "file": "plan.pdf"}], "lesson": None}, work, chrome)
        flatten(work / "plan.png", sample / "plan.png", PLAN_HEIGHT)
        shutil.copyfile(work / "plan.pdf", sample / "plan.pdf")
        made.extend(["plan.png", "plan.pdf"])
    return made


def main(names):
    sys.path.insert(0, str(ROOT / "src"))
    sys.path.insert(0, str(ROOT / "tools"))
    import build_page
    import get_chrome
    import lesson_plan
    import pack_file
    chrome = get_chrome.find()
    if chrome is None:
        sys.exit(get_chrome.MISSING)
    for tool in ("node", "ffmpeg"):
        if not shutil.which(tool):
            sys.exit(f"The samples' pictures are made with {tool}, which is not installed here.")
    folders = [SAMPLES / name for name in names] if names else sorted(path.parent for path in SAMPLES.glob("*/pack.toml"))
    missing = [folder.name for folder in folders if not (folder / "pack.toml").exists()]
    if missing:
        sys.exit("No sample with a pack.toml: " + ", ".join(missing))
    for sample in folders:
        # Chrome may still be closing its profile when the folder goes.
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
            made = pictures(sample, Path(work), chrome, build_page, lesson_plan, pack_file)
        print(f"{sample.relative_to(ROOT)}: " + ", ".join(made))


if __name__ == "__main__":
    main(sys.argv[1:])

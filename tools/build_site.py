"""Build the website from the samples.

    python3 tools/build_site.py --out _site             pages only
    python3 tools/build_site.py --out _site --render    also render each sample's animation (needs Manim)

Every page is made by the same code a teacher's pages are made with, so the site shows exactly
what the kit produces. A sample whose answers are not all confirmed stops the build.
"""
import argparse
import html
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

import check_pack  # noqa: E402
import make_worksheet  # noqa: E402

LANGUAGES = {"en": "English", "es": "Español", "both": "English + Español"}

STYLE = """
body { font: 17px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; color: #16202a; background: #f6f4ef; margin: 0; }
main { max-width: 56rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
h1 { font-size: 2rem; line-height: 1.15; margin: 0 0 .5rem; text-wrap: balance; }
.lede { font-size: 1.1rem; max-width: 42rem; color: #33414f; }
article { background: #fff; border: 1px solid #ddd6c8; border-radius: 10px; padding: 1.4rem 1.5rem; margin-top: 1.5rem; }
h2 { font-size: 1.3rem; margin: 0; }
.meta { color: #5a6673; font-size: .92rem; margin: .2rem 0 .8rem; }
.gap { margin: 0 0 1rem; }
video { width: 100%; border-radius: 8px; background: #000; margin: .3rem 0 1rem; }
table { border-collapse: collapse; }
th, td { text-align: left; padding: .25rem 1.2rem .25rem 0; }
th { font-weight: 600; }
a { color: #0b5cad; }
footer { margin-top: 2rem; color: #5a6673; font-size: .92rem; max-width: 42rem; }
"""


def samples_in(folder):
    return sorted(path.parent for path in Path(folder).glob("*/pack.toml"))


def render_videos(samples, out, languages=("en", "es", "both"), quality="m"):
    """Render every sample's lesson into out/SAMPLE/lesson-LANGUAGE.mp4. A layout problem stops the build."""
    import render_lesson
    for sample in samples_in(samples):
        if not (sample / "lesson.py").exists():
            continue
        for language in languages:
            result = render_lesson.render(sample / "lesson.py", Path(out) / sample.name, lang=language,
                                          quality=quality, python=sys.executable)
            if result["problems"]:
                raise SystemExit(f"{sample.name} ({language}) has layout problems: {result['problems']}")


def _card(sample, pack, clips):
    title = html.escape(pack["title"]["en"])
    spanish = html.escape(pack["title"]["es"])
    counts = {level: sum(problem["level"] == level for problem in pack["problem"]) for level in check_pack.LEVELS}
    mix = ", ".join(f"{count} {level}" for level, count in counts.items() if count)
    rows = "".join(
        f'<tr><th>{name}</th><td><a href="{sample.name}/{code}/worksheet.html">Worksheet</a></td>'
        f'<td><a href="{sample.name}/{code}/answer-key.html">Answer key</a></td>'
        + (f'<td><a href="{sample.name}/lesson-{code}.mp4">Animation</a></td>' if f"lesson-{code}.mp4" in clips else "")
        + "</tr>" for code, name in LANGUAGES.items())
    poster = f' poster="{sample.name}/poster.png"' if "poster.png" in clips else ""
    video = (f'<video controls preload="metadata"{poster} src="{sample.name}/lesson-both.mp4"></video>'
             if "lesson-both.mp4" in clips else "")
    return (f'<article>\n<h2>{title}</h2>\n<p class="meta"><span lang="es">{spanish}</span> · '
            f'Grade {pack["grade"]} content · {html.escape(", ".join(pack["benchmarks"]))} · {mix}</p>\n'
            f'<p class="gap"><strong>The gap it works on:</strong> {html.escape(pack["focus"]["en"])}</p>\n'
            f"{video}\n<table>{rows}</table>\n</article>")


def build(samples, out, videos=None, repo=None):
    """Write the whole site into out. Return how many answers were confirmed."""
    out = Path(out)
    cards, answers = [], 0
    for sample in samples_in(samples):
        pack = check_pack.load_pack(sample / "pack.toml")
        for language in LANGUAGES:
            make_worksheet.build(sample / "pack.toml", out / sample.name / language, lang=language)
        clips = []
        for clip in sorted((Path(videos) / sample.name).glob("*.mp4")) if videos else []:
            shutil.copyfile(clip, out / sample.name / clip.name)
            clips.append(clip.name)
        # Before it is played, the video shows a still from the middle of the lesson instead of a black box.
        stills = sorted((Path(videos) / sample.name / "frames").glob("lesson-both-*.png")) if videos else []
        if stills:
            shutil.copyfile(stills[len(stills) // 2], out / sample.name / "poster.png")
            clips.append("poster.png")
        answers += len(pack["problem"])
        cards.append(_card(sample, pack, clips))
    source = f' The code is at <a href="{html.escape(repo)}">{html.escape(repo)}</a>.' if repo else ""
    page = (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>Math Challenge Kit: sample packs</title>\n<style>{STYLE}</style>\n</head>\n<body>\n<main>\n"
        "<h1>Math Challenge Kit: sample packs</h1>\n"
        '<p class="lede">A plugin for Claude that helps a teacher find the gap in a student\'s math, then makes a short '
        "animation, a worksheet and an answer key for it, in English and Spanish. These are samples of what it makes, "
        "for content from grade 3 to grade 8.</p>\n"
        + "\n".join(cards) +
        f"\n<footer><p>{answers} answers across {len(cards)} packs. A program worked out every one and matched it to the key "
        "when this page was built; a pack with one wrong answer stops the build. The wording of the problems is "
        f"checked by people, not by a program.{source}</p></footer>\n</main>\n</body>\n</html>\n")
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(page, encoding="utf-8")
    return answers


def main(arguments):
    parser = argparse.ArgumentParser(description="Build the website from the samples.")
    parser.add_argument("--out", default="_site")
    parser.add_argument("--render", action="store_true", help="also render each sample's animation (needs Manim)")
    parser.add_argument("--repo", help="address of the code, linked from the front page")
    options = parser.parse_args(arguments)
    with tempfile.TemporaryDirectory() as videos:
        if options.render:
            render_videos(ROOT / "samples", videos)
        answers = build(ROOT / "samples", options.out, videos=videos if options.render else None, repo=options.repo)
    print(f"Site written to {options.out}: {answers} answers confirmed.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

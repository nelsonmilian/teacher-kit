"""Build the sample site: one page per sample, built exactly as a teacher's page is, and a front page.

    python3 tools/build_site.py --out _site [--repo URL]
"""
import argparse
import html
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

import build_map  # noqa: E402
import build_page  # noqa: E402
import pack_file  # noqa: E402

STYLE = """
:root { --bg: #F2F4F3; --surface: #FFFFFF; --fg: #17201B; --muted: #56635B; --line: #D5DDD8; --link: #1F5FA0; }
@media (prefers-color-scheme: dark) { :root { --bg: #0E1311; --surface: #161D19; --fg: #E4EBE6; --muted: #9DAAA2; --line: #2A352F; --link: #8CB8F0; color-scheme: dark; } }
body { margin: 0; background: var(--bg); color: var(--fg); font: 17px/1.55 "Lexend", system-ui, sans-serif; }
main { max-width: 52rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; display: flex; flex-direction: column; gap: 1.2rem; }
h1 { margin: 0; font-size: 2rem; line-height: 1.15; text-wrap: balance; }
.lede { margin: 0; color: var(--muted); max-width: 42rem; }
article { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 1.2rem 1.4rem; display: flex; flex-direction: column; gap: .4rem; }
h2 { margin: 0; font-size: 1.25rem; }
.meta { margin: 0; color: var(--muted); font-size: .92rem; }
.links { display: flex; flex-wrap: wrap; gap: .4rem 1.1rem; margin: .3rem 0 0; }
a { color: var(--link); }
footer { color: var(--muted); font-size: .92rem; max-width: 42rem; }
"""


def level_name(grade):
    """The level of a sample's content, in words: HS or Florida's 912 is high school, K is kindergarten, PK is pre-K and
    a grade from 1 to 12 is that grade."""
    if pack_file.is_pre_k(grade):
        return "Pre-K content"
    if pack_file.is_kindergarten(grade):
        return "Kindergarten content"
    if pack_file.is_high_school(grade):
        return "High school content"
    return f"Grade {grade} content" if str(grade).strip() else ""


def build(samples, out, repo=None):
    """Write the site into out. Return how many answers the samples hold."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "standards-map.html").write_text(build_map.build(), encoding="utf-8")
    cards, answers = [], 0
    for sample in sorted(path.parent for path in Path(samples).glob("*/pack.toml")):
        lesson, story = sample / "lesson.js", sample / "story.js"
        (out / f"{sample.name}.html").write_text(
            build_page.build(sample / "pack.toml", lesson if lesson.exists() else None, story_path=story if story.exists() else None),
            encoding="utf-8")
        pack, citations = pack_file.load_cited(sample / "pack.toml")
        answers += sum(1 for problem in pack.get("problem", []) if not problem.get("open"))   # an open problem states no answer
        first = pack["langs"][0]
        # The standards it cites, as the catalogs resolved them in any framework, then the code of
        # each standard from anywhere else that has one.
        codes = [entry["code"] for group in citations["groups"] for entry in group.get("standards", {}).get("codes", [])]
        codes += [one["code"] for one in pack.get("standard") or [] if one.get("code")]
        meta = " · ".join(part for part in (level_name(pack.get("grade", "")), ", ".join(codes)) if part)
        about = pack.get("focus") or pack.get("for_adult") or {}    # a young sheet says what it practises in its line for the adult
        # The same tabs the page shows: only the things this pack has (web/pages.js, tabsOf).
        shown = lesson.exists() or story.exists()
        tabs = ((["lesson"] if shown else []) + (["activity"] if pack.get("activity") else []) + (["materials"] if pack.get("material") else []) +
                (["worksheet", "key"] if pack.get("problem") else []) + (["checks"] if pack.get("problem") or shown else []))
        names = {"lesson": "Story lesson" if story.exists() else "Animated lesson", "activity": "Activity card", "materials": "To print",
                 "worksheet": "Book" if pack_file.is_book(pack) else "Worksheet", "key": "Answer key", "checks": "Checks"}
        links = "".join(f'<a href="{sample.name}.html#{tab}">{names[tab]}</a>' for tab in tabs)
        cards.append(
            f'<article><h2>{html.escape(pack["title"][first])}</h2>'
            f'<p class="meta">{html.escape(meta)}</p>'
            + (f'<p>{html.escape(about[first])}</p>' if about.get(first) else "") + f'<p class="links">{links}</p></article>')
    source = f' The code is at <a href="{html.escape(repo)}">{html.escape(repo)}</a>.' if repo else ""
    page = (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        "<title>Teacher Kit math samples</title>\n"
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;600&display=swap">\n'
        f"<style>{STYLE}</style>\n</head>\n<body>\n<main>\n<h1>Teacher Kit math samples</h1>\n"
        '<p class="lede">A toolkit for math teachers, as a plugin for Codex and Claude. It reads a student\'s work, plans a lesson with '
        "you, and makes a worksheet and an answer key for the gap, in the language your students read, themed on what the "
        "student loves, with an animated or story lesson if you want one. Each sample below is such a page.</p>\n"
        '<p class="lede"><a href="standards-map.html">Open the Standards Map</a> to choose what to teach: every standard '
        "of every framework the kit has, and for Florida's, how its benchmarks build on one another and the mistakes "
        "students commonly make on each.</p>\n" + "\n".join(cards) +
        f"\n<footer><p>{answers} answers across {len(cards)} samples. Every answer was worked out by code and matched to "
        "its key when its page was built. The wording is checked by people, not by a program."
        f"{source}</p></footer>\n</main>\n</body>\n</html>\n")
    (out / "index.html").write_text(page, encoding="utf-8")
    return answers


def main(arguments):
    parser = argparse.ArgumentParser(description="Build the sample site.")
    parser.add_argument("--out", default="_site")
    parser.add_argument("--repo", help="address of the code, linked from the front page")
    options = parser.parse_args(arguments)
    answers = build(ROOT / "samples", options.out, options.repo)
    print(f"Site written to {options.out}: {answers} answers across the samples.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

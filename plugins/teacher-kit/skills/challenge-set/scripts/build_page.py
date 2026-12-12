"""Build one page from a pack and its lesson: the animation, the worksheet, the answer key and the checks.

    python3 build_page.py PACK.toml [--lesson LESSON.js | --story STORY.js] [--out PAGE.html] [--fragment] [--lang CODE|both]
                          [--paper letter|a4]

The page needs nothing installed. Everything the kit does is inside it; it loads manim-web and fonts
from the web when it opens. It works as a file opened in any browser (which can print it), and,
with --fragment, as an artifact in claude.ai or Claude Code.
This script only puts the page together. It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import re
import subprocess
import sys
from pathlib import Path

import lookup
import pack_file
from pack_file import PackError

HERE = Path(__file__).resolve().parent
# Inside the plugin the web files sit next to this script; in the repository they are in web/.
WEB = HERE / "web" if (HERE / "web").exists() else HERE.parent / "web"
PARTS = ("core.js", "themes.js", "figures.js", "pages.js", "typeset.js", "checks.js", "lesson.js", "stage.js")
FONTS = "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&display=swap"
_LESSON = re.compile(r"^\s*export\s+default\s+async\s+function\s+lesson\s*\(\s*k\s*,\s*M\s*\)", re.M)
_STORY = re.compile(r"^\s*export\s+default\s+function\s+story\s*\(\s*S\s*\)", re.M)
# manim-web classes/helpers verified broken or unsupported in the kit's player.
BANNED_MANIM = (
    "Circumscribe", "Flash", "FocusOn", "ShowPassingFlash", "Broadcast",
    "DoubleArrow", "CurvedArrow", "ArcBetweenPoints", "BulletedList",
    "setColorByGradient", "Histogram", "BoxPlot", "ScatterPlot", "BarChart",
    "PieChart", "ValueTracker", "alwaysRedraw", "addUpdater", "TracedPath",
    "makeDraggable", "makeSlider", "makeClickable", "BraceLabel", "LabeledLine",
)
_BANNED_MANIM_RE = re.compile(r"\b(" + "|".join(BANNED_MANIM) + r")\b")
_DIRECT_TEXT_RE = re.compile(r"\bM\.(Text|MathTex)\b")
_TEX_CALL_RE = re.compile(r"\bk\.tex\(\s*([\"'])((?:\\.|(?!\1).)*)\1")
STORY_LOOKS = ("flat", "sketch", "paper", "chalk")
STORY_EASES = ("sineInOut", "smooth", "expoOut", "backOut", "longTail", "linear")
_STORY_LOOK_RE = re.compile(r"\blook\s*:\s*[\"']([^\"']+)[\"']")
_CAMERA_EASE_RE = re.compile(r"\[\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*[\"']([^\"']+)[\"']\s*\]")

BODY = """<div class="kit-wrap">
  <header class="kit-head"><div><h1 id="kit-title"></h1><p class="sub" id="kit-subtitle"></p><p class="meta" id="kit-meta"></p></div><div id="kit-emblem"></div></header>
  <section class="kit-guide" id="kit-guide" aria-label="How to use these materials"></section>
  <div class="kit-bar">
    <div class="kit-seg" role="tablist" id="kit-tabs"></div>
    <div class="kit-seg" role="group" aria-label="Language" id="kit-langs" hidden></div>
  </div>
  <section class="kit-panel" id="kit-panel-lesson" hidden>
    <div id="kit-stage"></div>
    <div id="kit-caption" aria-live="polite"></div>
    <div class="kit-controls"><button type="button" id="kit-play">Play</button><button type="button" id="kit-back">Back</button><button type="button" id="kit-next">Next</button><span id="kit-step"></span></div>
    <p id="kit-lesson-status"></p>
  </section>
  <section class="kit-panel" id="kit-panel-activity" hidden><div id="kit-activity"></div></section>
  <section class="kit-panel" id="kit-panel-materials" hidden><div id="kit-materials"></div></section>
  <section class="kit-panel" id="kit-panel-worksheet" hidden><div id="kit-worksheet"></div></section>
  <section class="kit-panel" id="kit-panel-key" hidden><div id="kit-key"></div></section>
  <section class="kit-panel" id="kit-panel-checks" hidden><div id="kit-checks"></div></section>
</div>"""


def _json_safe(text):
    """JSON inside a <script> element: escape every "</" (a valid JSON escape), so nothing can close the element."""
    return text.replace("</", "<\\/").replace("<!--", "<\\u0021--")


def _interpreter():
    """The interpreter that runs the answer checks where a viewer forbids a page to run code (sval, MIT), under its
    licence. It is text to the page, which hands it to the worker that runs the checks: so they need no network."""
    licence = (WEB / "sval.LICENSE").read_text(encoding="utf-8")
    return f'<script type="text/plain" id="kit-interpreter">/*\n{licence}*/\n{_code_safe((WEB / "sval.min.js").read_text(encoding="utf-8"))}</script>'


def _wasm_tag():
    """Inline the prebuilt zero-install Rust/WASM checker as base64 text for checker = 'dsl' pages."""
    wasm_path = WEB / "wasm" / "kit_check.wasm"
    if not wasm_path.exists():
        return ""
    encoded = base64.b64encode(wasm_path.read_bytes()).decode("ascii")
    return f'<script type="text/plain" id="kit-wasm">{encoded}</script>'


def _verify_dsl_pack(pack):
    """Run the zero-install Rust/WASM checker on a JSON pack and return KitChecks-shaped results."""
    runner = HERE / "kit_check.mjs"
    done = subprocess.run(
        ["node", str(runner), "pack-json"],
        input=json.dumps(pack, ensure_ascii=False),
        capture_output=True,
        text=True,
        timeout=60,
    )
    if done.returncode != 0:
        raise PackError(f"Rust/WASM DSL check failed: {(done.stderr or done.stdout).strip()}")
    return json.loads(done.stdout)


def _code_safe(text):
    """JavaScript inside a <script> element: only the sequences that would close or comment it are escaped.
    A blanket "</" escape would change regular expressions such as /</g."""
    return re.sub(r"</(script)", r"<\\/\1", text, flags=re.I).replace("<!--", "<\\!--")


def _strip_js_comments(source):
    return re.sub(r"//[^\n]*|/\*.*?\*/", "", source, flags=re.S)


_SAY_SINGLE_RE = re.compile(r"\bk\.say\(\s*([\"'])(?:\\.|(?!\1).)*\1\s*\)")


def check_lesson_source(source, lang_count=1):
    """Static checks for lesson.js enforcing rules previously held only in animation-guide.md."""
    if not _LESSON.search(source):
        raise PackError("A lesson file must define one function: export default async function lesson(k, M) { ... }")
    code = _strip_js_comments(source)
    banned = sorted(set(_BANNED_MANIM_RE.findall(code)))
    if banned:
        raise PackError(f"lesson.js uses manim-web APIs unsupported in the kit's player: {', '.join(banned)}.")
    direct = sorted(set(_DIRECT_TEXT_RE.findall(code)))
    if direct:
        raise PackError(f"lesson.js calls M.{', M.'.join(direct)} directly. Use k.label and k.tex so language, font and layout checks work.")
    if "scene.camera" in code and "// Made by tools/build_menu.py" not in source:
        raise PackError("lesson.js touches k.scene.camera directly. Use k.zoom instead.")
    for match in _TEX_CALL_RE.finditer(code):
        latex = match.group(2)
        cleaned = re.sub(r"\\\\text\{[^}]*\}", "", latex)
        cleaned = re.sub(r"\\\\[a-zA-Z]+", "", cleaned)
        if re.search(r"(?<![a-zA-Z])p(?![a-zA-Z])", cleaned):
            raise PackError("lesson.js uses variable p in k.tex(). manim-web 0.42.0 renders italic p wrongly; use another letter.")
    if lang_count > 1 and _SAY_SINGLE_RE.search(code):
        raise PackError(f"lesson.js calls k.say() with one string literal, but this pack has {lang_count} languages.")


def check_story_source(source):
    """Static checks for story.js enforcing rules previously held only in story-guide.md."""
    if not _STORY.search(source):
        raise PackError("A story file must define one function: export default function story(S) { ... }")
    code = _strip_js_comments(source)
    for key in ("beats", "camera", "draw"):
        if not re.search(rf"\b{key}\b", code):
            raise PackError(f"story.js must return {key} in its story object.")
    for match in _STORY_LOOK_RE.finditer(code):
        if match.group(1) not in STORY_LOOKS:
            raise PackError(f"story.js uses unknown look {match.group(1)!r}. Built-in looks: {', '.join(STORY_LOOKS)}.")
    for match in _CAMERA_EASE_RE.finditer(code):
        if match.group(1) not in STORY_EASES:
            raise PackError(f"story.js uses unknown camera ease {match.group(1)!r}. Use one of: {', '.join(STORY_EASES)}.")


def _lesson_script(path, lang_count=1):
    source = Path(path).read_text(encoding="utf-8")
    check_lesson_source(source, lang_count=lang_count)
    return _LESSON.sub("window.KIT_LESSON = async function lesson(k, M)", source, count=1)


_STORY_IMAGES_BLOCK = re.compile(r"(\bimages\s*:\s*\{)([^{}]*)(\})", re.S)
_STORY_IMAGE_ENTRY = re.compile(r"""(['"]?)([A-Za-z_$][\w$-]*)\1\s*:\s*(['"])([^'"]+)\3""")


def _inline_story_images(source, story_path):
    """Inline local relative PNG/JPEG/WebP paths in a story's images: { ... } map as validated data URIs."""
    base_dir = Path(story_path).resolve().parent

    def replace_block(block_match):
        head, body, tail = block_match.group(1), block_match.group(2), block_match.group(3)

        def replace_entry(entry_match):
            q, key, _, value = entry_match.group(1), entry_match.group(2), entry_match.group(3), entry_match.group(4)
            uri = pack_file._resolve_image(value, base_dir, f"story.js image {key!r}", pack_file.IMAGE_BANNER_MAX_BYTES)
            return f"{q}{key}{q}: {json.dumps(uri)}"

        return head + _STORY_IMAGE_ENTRY.sub(replace_entry, body) + tail

    return _STORY_IMAGES_BLOCK.sub(replace_block, source, count=1)


def _story_script(path):
    source = Path(path).read_text(encoding="utf-8")
    check_story_source(source)
    source = _inline_story_images(source, path)
    return _STORY.sub("window.KIT_STORY = function story(S)", source, count=1)


def _layout_script(path):
    source = Path(path).read_text(encoding="utf-8")
    pack_file.check_layout_script(source, Path(path).name)
    return pack_file._LAYOUT_EXPORT.sub(
        lambda m: f"window.KIT_LAYOUT = function layout({m.group(1)}" + (f", {m.group(2)}" if m.group(2) else "") + ")", source, count=1
    )


# What a page for students keeps of its pack besides the drawn worksheet: what its header, its theme, its language
# buttons and its lesson need, and none of its problems.
FOR_STUDENTS = ("checker", "langs", "written_in", "default_lang", "grade", "benchmarks", "practices", "benchmark_links", "standard", "title", "theme",
                "words", "numbers", "sheet", "paper", "layout", "in_colour", "version", "versions")


def _benchmark_links(pack):
    """Map each cited Florida B.E.S.T. benchmark, access point, and MTR practice to its official PDF page URL."""
    links = {}
    benchmarks = pack.get("benchmarks") or []
    practices = pack.get("practices") or []
    if not benchmarks and not practices:
        return links
    ref_path = pack_file.REFERENCE / "best-math.json"
    pdf = ""
    if ref_path.exists():
        pdf = json.loads(ref_path.read_text(encoding="utf-8")).get("source", {}).get("pdf", "")
    codes = lookup.florida_codes(pack_file.REFERENCE) or {}
    for code in benchmarks:
        record = codes.get(code)
        if record and record.get("page"):
            url = record.get("pdf") or pdf
            if url:
                links[code] = f'{url}#page={record["page"]}'
    access = lookup.load_access(pack_file.REFERENCE) or {}
    practice_pdf = access.get("source", {}).get("practices") or pdf
    practice_pages = access.get("practice_pages") or {}
    for code in practices:
        page = practice_pages.get(code)
        if page and practice_pdf:
            links[code] = f"{practice_pdf}#page={page}"
    return links


def _for_students(pack, on_screen, layout_script=None):
    """The pack as a page for students has it. Its checks run first, as check_answers.mjs runs them, and every answer
    must be confirmed with nothing to look at again. Then its worksheet is drawn in each language the page shows, and
    the page carries the drawn sheet and none of the answers; or, on screen, the whole pack, to answer each problem."""
    if not pack.get("problem"):
        raise PackError("A page for students is its worksheet, and this pack has no problems.")
    if on_screen and pack_file.is_young(pack):
        raise PackError("A young sheet is answered on paper, with an adult who reads it aloud: build its page for students "
                        "without --on-screen.")
    cmd = ["node", str(Path(__file__).with_name("check_answers.mjs")), "--sheets"]
    if layout_script:
        cmd += ["--layout", str(layout_script)]
    try:
        done = subprocess.run(cmd, input=json.dumps(pack, ensure_ascii=False),
                              capture_output=True, text=True, timeout=600)
        found = json.loads(done.stdout)
    except (OSError, subprocess.TimeoutExpired, ValueError) as error:
        raise PackError(f"A page for students is built from a pack whose answers are checked here first, and they could not be: {error}") from None
    if not found.get("ok"):
        raise PackError("A page for students is built from a pack whose every answer is confirmed, with nothing to look at "
                        "again. Run check_answers.mjs and put these right: " + " ".join(found.get("said", [])))
    if on_screen:
        return {**pack, "for": "students", "on_screen": True}
    return {**{key: pack[key] for key in FOR_STUDENTS if key in pack}, "for": "students", "sheets": found["sheets"]}


def build(pack_path, lesson_path=None, fragment=False, lang=None, story_path=None, paper=None, langs=None, version=None,
          students=False, on_screen=False, orientation=None, css_path=None, layout_path=None):
    """Return the page as text. Raise PackError if the pack, the lesson or the story is not usable.

    A page plays either a lesson (manim-web, lesson.js) or a story (the story stage, story.js), not both.
    langs: the one or two of the pack's languages the page shows, where the pack has more (default: its first two).
    version: which version of the sheet the page is, for a pack with [[problem.version]] tables (default: A).
    students: a page for students, its lesson and worksheet only: the worksheet drawn here, from a pack whose every
    answer check_answers.mjs confirms, and none of the pack's answers on the page. on_screen: the whole pack instead,
    with a box to answer each problem on screen; its answers are then in the page."""
    if lesson_path and story_path:
        raise PackError("A page plays a lesson or a story: give one or the other.")
    if on_screen and not students:
        raise PackError("--on-screen is for a page for students: give --students too.")
    pack = pack_file.load(pack_path, version)
    links = _benchmark_links(pack)
    if links:
        pack["benchmark_links"] = links
    written = list(pack["langs"])
    if langs is not None and (not 1 <= len(langs) <= 2 or len(set(langs)) != len(langs) or any(code not in written for code in langs)):
        raise PackError(f"--langs {','.join(langs)}: a page shows one or two of the pack's languages, which are {', '.join(written)}.")
    shown = list(langs) if langs is not None else written[:2]
    if shown != written:
        # The page is in these. A lesson still gives a text in each of the pack's languages, in the pack's order.
        pack["langs"], pack["written_in"] = shown, written
    if lang:
        if lang not in pack["langs"] + (["both"] if len(pack["langs"]) == 2 else []):
            raise PackError(f"--lang {lang}: the page is in {' and '.join(pack['langs'])}.")
        pack["default_lang"] = lang
    if paper:
        if paper not in pack_file.PAPERS:
            raise PackError(f"--paper {paper}: the sheets print on letter or a4.")
        pack["paper"] = paper
    if orientation:
        if orientation not in pack_file.ORIENTATIONS:
            raise PackError(f"--orientation {orientation}: orientation is portrait or landscape.")
        pack.setdefault("layout", {})["orientation"] = orientation
    if css_path:
        css_file = Path(css_path)
        if not css_file.is_file():
            raise PackError(f"--css {css_path}: file was not found.")
        pack.setdefault("layout", {})["css_text"] = pack_file.check_css(css_file.read_text(encoding="utf-8"), css_file.name)
    pack_script = (pack.get("layout") or {}).get("script")
    chosen_layout = Path(layout_path) if layout_path else (Path(pack_path).resolve().parent / pack_script if pack_script else None)
    if chosen_layout is not None:
        if not pack_file.is_book(pack):
            raise PackError('--layout is for a book for young children (sheet = "book").')
        if not chosen_layout.is_file():
            raise PackError(f"--layout {chosen_layout}: file was not found.")
        # Validate before running --students or emitting script.
        compiled_layout = _layout_script(chosen_layout)
    else:
        compiled_layout = None
    if students:
        pack = _for_students(pack, on_screen, chosen_layout)
    elif pack.get("checker") == "dsl":
        pack["dsl_verified"] = _verify_dsl_pack(pack)
    # The tab's title, and a PDF printed from the page, are in the language the page opens in.
    opens = pack.get("default_lang") if pack.get("default_lang") in pack["langs"] else pack["langs"][0]
    titles = pack.get("title") or {}
    title = titles.get(opens) or titles.get("en") or Path(pack_path).parent.name.replace("-", " ").capitalize()
    scripts = [f'<script id="kit-core">{_code_safe((WEB / "core.js").read_text(encoding="utf-8"))}</script>']
    if pack.get("checker") == "dsl":
        tag = _wasm_tag()
        if tag:
            scripts.append(tag)
    else:
        scripts.append(_interpreter())
    scripts += [f"<script>{_code_safe((WEB / name).read_text(encoding='utf-8'))}</script>" for name in PARTS[1:]]
    if lesson_path:
        scripts.append(f"<script>{_code_safe(_lesson_script(lesson_path, len(written)))}</script>")
    if story_path:
        scripts.append(f"<script>{_code_safe(_story_script(story_path))}</script>")
    if compiled_layout and not (students and not on_screen):
        scripts.append(f"<script>{_code_safe(compiled_layout)}</script>")
    scripts.append(f"<script>{_code_safe((WEB / 'app.js').read_text(encoding='utf-8'))}</script>")
    head = "\n".join([
        f"<title>{html.escape(title)}</title>",
        '<meta name="claude:viewport-fit-sides" content="cover">',
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        f'<link rel="stylesheet" href="{FONTS}">',
        f"<style>{(WEB / 'app.css').read_text(encoding='utf-8')}</style>",
        '<style id="kit-sheet-css"></style>',
    ])
    data = f'<script type="application/json" id="kit-pack">{_json_safe(json.dumps(pack, ensure_ascii=False))}</script>'
    body = "\n".join([BODY, data, *scripts])
    if fragment:
        return head + "\n" + body + "\n"
    return ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            f"{head}\n</head>\n<body>\n{body}\n</body>\n</html>\n")


def main(arguments):
    parser = argparse.ArgumentParser(description="Build one page from a pack and its lesson.")
    parser.add_argument("pack")
    parser.add_argument("--lesson", help="the lesson file, lesson.js")
    parser.add_argument("--story", help="a story lesson instead, story.js")
    parser.add_argument("--out", help="where to write the page (default: next to the pack, as page.html)")
    parser.add_argument("--fragment", action="store_true", help="write the page as an artifact: no <html>, <head> or <body>")
    parser.add_argument("--lang", help="the language the page opens in: one of the page's languages, or both for its two side by side")
    parser.add_argument("--langs", help="for a pack in more than two languages, the one or two the page shows, such as en,ht (default: its first two)")
    parser.add_argument("--paper", help="letter or a4: the paper the sheets print on, in place of the pack's (default: the printer's own)")
    parser.add_argument("--orientation", help="portrait or landscape: the page orientation, in place of the pack's [layout].orientation")
    parser.add_argument("--css", help="a custom CSS file to layer over the sheet's styles, in place of [layout].css")
    parser.add_argument("--layout", help="a custom book layout module (layout.js), in place of [layout].script")
    parser.add_argument("--version", help="for a pack with [[problem.version]] tables, the version the page is: A, B, C or D (default: A)")
    parser.add_argument("--students", action="store_true", help="a page to hand to students: the lesson and the worksheet, with no answers on the page")
    parser.add_argument("--on-screen", action="store_true", help="with --students: a box to answer each problem on screen; the page then carries the answers")
    options = parser.parse_args(arguments)
    try:
        page = build(options.pack, options.lesson, options.fragment, options.lang, options.story, options.paper,
                     options.langs.split(",") if options.langs else None, options.version, options.students, options.on_screen,
                     options.orientation, options.css, options.layout)
    except (PackError, OSError) as error:
        print(f"PAGE NOT BUILT. {error}")
        return 1
    out = Path(options.out) if options.out else Path(options.pack).with_name("page.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    print(f"{out}  ({len(page.encode('utf-8')) // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

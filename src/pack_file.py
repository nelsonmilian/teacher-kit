"""Load a pack file and check its structure, before any page is built.

    python3 pack_file.py PACK.toml          check it
    python3 pack_file.py --json PACK.toml   check it and print it as JSON (used by check_answers.mjs)

This checks that everything a page needs is there and well formed. It does not run the answer
checks: those are JavaScript, and the page runs them every time it opens (and so does CI).
It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import json
import re
import sys
import tomllib
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
LEVELS = ("practice", "stretch", "challenge")
# The forms a problem can take, so a set asks the same idea in different ways. reference/pack-format.md says what each is.
FORMS = ("direct", "missing", "backwards", "compare", "mistake", "always", "cases", "most", "pattern")
# The built-in themes. web/themes.js defines them; a test keeps the two lists the same.
THEMES = ("classic", "football", "soccer")
THEME_SETTINGS = ("base", "name", "accent", "accent2", "tint", "font", "emblem", "strip", "levels")
STRIPS = ("ruler", "field", "pitch", "band")
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
_FONT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$")
# What a picture of a box can show inside it. web/pages.js draws them.
FILLS = ("empty", "layer", "full")
# A theme's picture may only use simple shapes with plain attributes. The page checks it again.
_SHAPES = {"svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon"}
_PICTURE_ATTRIBUTES = {"xmlns", "viewbox", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "width", "height", "x1", "y1", "x2", "y2",
                       "points", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "fill-rule", "opacity",
                       "fill-opacity", "stroke-opacity", "transform", "aria-hidden"}


def _check_picture(svg):
    def refuse(why):
        raise PackError(f"The theme's picture {why} It may only use svg, g, path, circle, ellipse, rect, line, polyline and polygon.")
    if not isinstance(svg, str) or not re.match(r"^\s*<svg[\s>]", svg) or not re.search(r"</svg>\s*$", svg):
        refuse("must be one <svg> drawing.")
    tags = re.findall(r"<\s*/?\s*([a-zA-Z][\w:-]*)([^>]*)>", svg)
    if re.sub(r"<[^>]*>", "", svg).strip():
        refuse("has text or markup outside its shapes.")
    for name, attrs in tags:
        if name.lower() not in _SHAPES:
            refuse(f"uses <{name}>.")
        for attr, value in re.findall(r'([a-zA-Z][\w:-]*)\s*=\s*"([^"]*)"', attrs):
            if attr.lower() not in _PICTURE_ATTRIBUTES:
                refuse(f"uses the attribute {attr}.")
            if re.search(r"url\(|javascript:|[<>&]", value, re.I):
                refuse("has a value that points elsewhere.")


def _check_figure(figure, who):
    """A picture of a box: its measurements and which unit cubes show. The page draws it, so no one hand-draws it."""
    if figure is None:
        return
    if not isinstance(figure, dict) or set(figure) - {"box", "fill"}:
        raise PackError(f"{who}: a figure is a table with box and fill only, such as figure = {{ box = [4, 3, 2] }}.")
    box = figure.get("box")

    def edge(n):
        return type(n) is int and 1 <= n <= 20
    if not (isinstance(box, list) and len(box) == 3 and edge(box[0]) and edge(box[1]) and (box[2] == "?" or edge(box[2]))):
        raise PackError(f'{who}: box is three whole numbers from 1 to 20, [length, width, height]. Only the height may be "?".')
    fill = figure.get("fill", "empty")
    if fill not in FILLS:
        raise PackError(f"{who}: fill is empty, layer or full.")
    if box[2] == "?" and fill == "full":
        raise PackError(f"{who}: a box of unknown height cannot be drawn full, which would show the answer.")


def _check_theme(theme):
    if theme is None or isinstance(theme, str):
        base = theme or "classic"
    elif isinstance(theme, dict):
        unknown = sorted(set(theme) - set(THEME_SETTINGS))
        if unknown:
            raise PackError(f"The theme has settings the kit does not know: {', '.join(unknown)}. It can set: {', '.join(THEME_SETTINGS)}.")
        base = theme.get("base", "classic")
        for key in ("accent", "accent2", "tint"):
            if key in theme and not (isinstance(theme[key], str) and _HEX.match(theme[key])):
                raise PackError(f"The theme's {key} must be a colour written like #2C64A8.")
        if "font" in theme and not (isinstance(theme["font"], str) and _FONT.match(theme["font"])):
            raise PackError("The theme's font must be the plain name of a Google font, such as Baloo 2.")
        if "strip" in theme and theme["strip"] not in STRIPS:
            raise PackError(f"The theme's strip must be one of: {', '.join(STRIPS)}.")
        if "emblem" in theme:
            _check_picture(theme["emblem"])
        if "name" in theme:
            name = theme["name"]
            if not isinstance(name, dict) or not name or not all(_CODE.match(l) and isinstance(t, str) and t.strip() for l, t in name.items()):
                raise PackError("The theme's name is a table of language codes and names, such as en = \"Baking\".")
    else:
        raise PackError('theme must be a name such as "classic", or a [theme] table.')
    if str(base).strip().lower() not in THEMES:
        raise PackError(f"There is no theme {base!r} to start from. Choose one of: {', '.join(THEMES)}.")
# The languages the kit ships the sheet's own words in. A pack may be in any other language: it then gives
# those words itself, in a [words.<code>] table (Claude writes them).
BUILT_IN = ("en", "es")
# Every word a sheet prints that does not come from the pack's own text. web/pages.js has them for en and es;
# a test keeps the two lists the same.
WORDS = ("worksheet", "key", "name", "date", "answer", "hint", "gap", "grade", "highSchool", "benchmarks", "solution",
         "glance", "example", "showWork", "directions", "confirmed", "language", "practice", "stretch", "challenge",
         "score", "theme", "trap")
_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would silently become
# a form feed followed by "rac". Any of these in a pack's text means LaTeX was written in the wrong kind of string.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class PackError(Exception):
    """Something in the pack file itself is wrong."""


def _known_benchmarks():
    map_file = REFERENCE / "best-math.json"
    if not map_file.exists():
        return None
    return {benchmark["code"] for benchmark in json.loads(map_file.read_text(encoding="utf-8"))["benchmarks"]}


def _strings(value, where):
    """Every string in a value, with where it is, so a bad one can be named."""
    if isinstance(value, str):
        yield where, value
    elif isinstance(value, dict):
        for key, inner in value.items():
            yield from _strings(inner, f"{where}.{key}")
    elif isinstance(value, list):
        for index, inner in enumerate(value):
            yield from _strings(inner, f"{where}[{index}]")


def _check_langs(pack):
    """The pack's languages: one, or two shown side by side. English when the pack does not say."""
    langs = pack.setdefault("langs", ["en"])
    if not isinstance(langs, list) or not 1 <= len(langs) <= 2:
        raise PackError('langs lists the one or two languages the pages are in, such as langs = ["en"] or langs = ["en", "ht"].')
    for code in langs:
        if not isinstance(code, str) or not _CODE.match(code):
            raise PackError(f"{code!r} is not a language code. Use a short code such as en, es, ht, pt or vi.")
    if len(set(langs)) != len(langs):
        raise PackError("langs names the same language twice.")
    words = pack.get("words", {})
    if not isinstance(words, dict):
        raise PackError("words is a table per language: [words.ht] and so on.")
    for code in langs:
        given = words.get(code, {})
        unknown = sorted(set(given) - set(WORDS))
        if unknown:
            raise PackError(f"[words.{code}] has words the kit does not use: {', '.join(unknown)}.")
        if code in BUILT_IN:
            continue
        if not given:
            raise PackError(f"The kit does not ship its own words in {code}. Give them in a [words.{code}] table: {', '.join(WORDS)}.")
        missing = [key for key in WORDS if not (isinstance(given.get(key), str) and given[key].strip())]
        if missing:
            raise PackError(f"[words.{code}] is missing: {', '.join(missing)}.")
        if "{}" not in given["grade"]:
            raise PackError(f"[words.{code}] grade needs {{}} where the grade number goes, such as \"Grade {{}} content\".")
    return langs


def _check_mix(pack, problems):
    """Enough different forms in any set; and in a pack aimed at a gap, every level and two problems that catch it."""
    forms = sorted({problem["form"] for problem in problems})
    needed = min(3, len(problems))
    if len(forms) < needed:
        raise PackError(f"The problems use only {len(forms)} form{'s' if len(forms) != 1 else ''}: {', '.join(forms)}. "
                        f"Use at least {needed} different forms, so the idea is met in different ways.")
    if not pack.get("focus"):
        return
    for level in LEVELS:
        if not any(problem["level"] == level for problem in problems):
            raise PackError(f"The pack names a gap in focus but has no {level} problem. A pack aimed at a gap rises "
                            f"through practice, stretch and challenge.")
    if sum(1 for problem in problems if "trap" in problem) < 2:
        raise PackError("The pack names a gap in focus, so at least two problems need a trap: code that works out the "
                        "answer a student with the gap would give. The page checks that it differs from the right answer.")


def check(pack, name="pack"):
    """Raise PackError with a reason when the pack is not usable. Return the pack, with answers as text."""
    langs = _check_langs(pack)
    problems = pack.get("problem")
    if not problems:
        raise PackError(f"{name} has no problems in it.")
    for where, text in _strings(pack, name):
        if _CONTROL.search(text):
            raise PackError(f"{where} contains a control character. LaTeX such as \\frac must be written in single quotes "
                            f"('...') or triple single quotes ('''...'''), where a backslash stays a backslash.")
    seen = set()
    for number, problem in enumerate(problems, 1):
        for key in ("id", "level", "answer", "check"):
            if key not in problem:
                raise PackError(f"Problem {number} has no {key}.")
        pid = problem["id"]
        if problem["level"] not in LEVELS:
            raise PackError(f"Problem {pid} has level {problem['level']!r}. Use one of: {', '.join(LEVELS)}.")
        if pid in seen:
            raise PackError(f"Two problems share the id {pid}.")
        seen.add(pid)
        if isinstance(problem["answer"], float):
            raise PackError(f"Problem {pid}: write the answer in quotes, \"{problem['answer']}\", so it is read exactly.")
        problem["answer"] = str(problem["answer"])
        if "form" not in problem:
            raise PackError(f"Problem {pid} has no form. Give one of: {', '.join(FORMS)}.")
        if problem["form"] not in FORMS:
            raise PackError(f"Problem {pid} has form {problem['form']!r}. Use one of: {', '.join(FORMS)}.")
        if "trap" in problem and not (isinstance(problem["trap"], str) and problem["trap"].strip()):
            raise PackError(f"Problem {pid}: trap is code that works out the answer the gap gives, such as 'return F(3 + 4, 5 + 5);'.")
        for language in langs:
            if not problem.get("text", {}).get(language):
                raise PackError(f"Problem {pid} has no text in {language}.")
            if len(problem.get("hints", {}).get(language, [])) != 3:
                raise PackError(f"Problem {pid} needs three hints in {language}.")
        _check_figure(problem.get("figure"), f"Problem {pid}")
        work = problem.get("work", {})
        for language in langs:
            if not isinstance(work.get(language), str) or not work[language].strip():
                raise PackError(f"Problem {pid} needs a work line in {language}: what work to show, such as \"Make a ratio table.\"")
    _check_mix(pack, problems)
    example = pack.get("example")
    if not isinstance(example, dict) or not example.get("text") or not example.get("steps"):
        raise PackError("The pack needs a worked example: an [example] table with answer, check, text and steps, "
                        "so the worksheet shows what is wanted.")
    for key in ("answer", "check"):
        if key not in example:
            raise PackError(f"The worked example has no {key}.")
    if isinstance(example["answer"], float):
        raise PackError(f"The worked example: write the answer in quotes, \"{example['answer']}\", so it is read exactly.")
    example["answer"] = str(example["answer"])
    _check_figure(example.get("figure"), "The worked example")
    for language in langs:
        if not example["text"].get(language):
            raise PackError(f"The worked example has no text in {language}.")
        if not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"The worked example needs two to five steps in {language}.")
    known = _known_benchmarks()
    unknown = [code for code in pack.get("benchmarks", []) if known is not None and code not in known]
    if unknown:
        raise PackError(f"Not a Florida B.E.S.T. math benchmark from grade 3 to high school: {', '.join(unknown)}.")
    _check_theme(pack.get("theme"))
    theme = pack.get("theme")
    if isinstance(theme, dict):
        named = {"name": theme.get("name")} if "name" in theme else {}
        named.update({level: words for level, words in (theme.get("levels") or {}).items()})
        for what, words in named.items():
            missing = [code for code in langs if not (isinstance(words, dict) and isinstance(words.get(code), str) and words[code].strip())]
            if missing:
                raise PackError(f"The theme's {what} needs a name in each of the pack's languages; missing: {', '.join(missing)}.")
    return pack


def load(path):
    """Read a pack file and check it."""
    try:
        with open(path, "rb") as file:
            pack = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    return check(pack, Path(path).name)


def main(arguments):
    as_json = arguments[:1] == ["--json"]
    arguments = arguments[1:] if as_json else arguments
    if len(arguments) != 1:
        print("usage: python3 pack_file.py [--json] PACK.toml")
        return 2
    try:
        pack = load(arguments[0])
    except (PackError, OSError) as error:
        print(f"PACK NOT READY. {error}")
        return 1
    if as_json:
        print(json.dumps(pack, ensure_ascii=False))
        return 0
    print(f"The pack is well formed: {len(pack['problem'])} problems. The page checks every answer when it opens.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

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
# The built-in themes. web/themes.js defines them; a test keeps the two lists the same.
THEMES = ("classic", "football", "soccer")
THEME_SETTINGS = ("base", "name", "accent", "accent2", "tint", "font", "emblem", "strip", "levels")
STRIPS = ("ruler", "field", "pitch", "band")
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
_FONT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$")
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
            if not isinstance(name, dict) or not all(isinstance(name.get(l), str) and name[l].strip() for l in LANGUAGES):
                raise PackError("The theme's name needs en and es.")
    else:
        raise PackError('theme must be a name such as "classic", or a [theme] table.')
    if str(base).strip().lower() not in THEMES:
        raise PackError(f"There is no theme {base!r} to start from. Choose one of: {', '.join(THEMES)}.")
LANGUAGES = ("en", "es")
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


def check(pack, name="pack"):
    """Raise PackError with a reason when the pack is not usable. Return the pack, with answers as text."""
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
        for language in LANGUAGES:
            if not problem.get("text", {}).get(language):
                raise PackError(f"Problem {pid} has no text in {language}.")
            if len(problem.get("hints", {}).get(language, [])) != 3:
                raise PackError(f"Problem {pid} needs three hints in {language}.")
        work = problem.get("work", {})
        for language in LANGUAGES:
            if not isinstance(work.get(language), str) or not work[language].strip():
                raise PackError(f"Problem {pid} needs a work line in {language}: what work to show, such as \"Make a ratio table.\"")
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
    for language in LANGUAGES:
        if not example["text"].get(language):
            raise PackError(f"The worked example has no text in {language}.")
        if not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"The worked example needs two to five steps in {language}.")
    known = _known_benchmarks()
    unknown = [code for code in pack.get("benchmarks", []) if known is not None and code not in known]
    if unknown:
        raise PackError(f"Not a Florida B.E.S.T. math benchmark from grade 3 to high school: {', '.join(unknown)}.")
    _check_theme(pack.get("theme"))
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

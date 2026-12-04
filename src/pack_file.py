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
from fractions import Fraction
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
# The pictures a problem can carry, and the settings each one takes besides its own. A pack gives the numbers and
# the page draws the picture (web/pages.js draws the box, web/figures.js the rest), so no one draws it by hand.
PICTURES = {"box": ("fill",), "shape": ("grid", "sides", "dashed"), "line": ("step", "labels", "points", "hops"),
            "strip": (), "shaded": ("as",), "table": ("headers",)}
# What a picture of a box can show inside it.
FILLS = ("empty", "layer", "full")
_NUMBER = re.compile(r"^-?(\d+|\d+/\d+|\d+ \d+/\d+|\d+\.\d+)$")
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


def _listed(names):
    return " and ".join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else names[0]


def _number(value, who, what):
    """A number in a picture, read exactly: 3, "3/4", "1 1/2" or "0.25"."""
    if isinstance(value, float):
        raise PackError(f'{who}: write {what} {value} in quotes, "{value}", so it is read exactly.')
    text = str(value).strip() if type(value) in (int, str) else ""
    if not _NUMBER.match(text) or re.search(r"/0+$", text):
        raise PackError(f'{who}: {what} is a number such as 3, "3/4", "1 1/2" or "0.25", not {value!r}.')
    whole, _, rest = text.lstrip("-").rpartition(" ")
    number = Fraction(rest) + (int(whole) if whole else 0)
    return -number if text.startswith("-") else number


def _label(value, who, what, langs, longest=12):
    """A few characters written on a picture: a length, a name, or "?" for what the problem asks. Words can be
    given in each of the pack's languages instead, as { en = "cups", es = "tazas" }."""
    if type(value) in (int, float):
        value = str(value)
    if isinstance(value, dict):
        missing = [code for code in langs if not isinstance(value.get(code), str)]
        if missing or set(value) - set(langs):
            raise PackError(f"{who}: {what} is given in each of the pack's languages and no other, such as "
                            f'{{ en = "cups", es = "tazas" }}; missing: {", ".join(missing) or "none"}.')
    if any(not isinstance(words, str) or len(words) > longest for words in (value.values() if isinstance(value, dict) else [value])):
        raise PackError(f'{who}: {what} is a label of at most {longest} characters, such as "6 cm" or "?".')
    return value


def _check_box(figure, who, langs):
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


def _check_place(values, who):
    for value in values:
        if type(value) not in (int, float) or not 0 <= value <= 24:
            raise PackError(f"{who}: a place in a shape is [across, up], each from 0 to 24.")
        if value * 2 != int(value * 2):
            raise PackError(f"{who}: places in a shape are whole numbers or halves, such as 4 or 4.5.")


def _check_shape(figure, who, langs):
    corners = figure["shape"]
    if not (isinstance(corners, list) and 3 <= len(corners) <= 12 and all(isinstance(c, list) and len(c) == 2 for c in corners)):
        raise PackError(f"{who}: shape is 3 to 12 corners, each [across, up], such as shape = [[0, 0], [6, 0], [0, 4]].")
    for corner in corners:
        _check_place(corner, who)
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(corners, corners[1:] + corners[:1])) == 0:
        raise PackError(f"{who}: the shape encloses nothing: its corners lie on one line.")
    if not isinstance(figure.get("grid", False), bool):
        raise PackError(f"{who}: grid is true or false: whether the shape sits on a grid of unit squares.")
    if "sides" in figure:
        sides = figure["sides"]
        if not isinstance(sides, list) or len(sides) != len(corners):
            raise PackError(f'{who}: sides gives one label for each side of the shape, in order from the first corner; '
                            f'"" leaves a side bare. This shape has {len(corners)} sides.')
        figure["sides"] = [_label(side, who, "a side of the shape", langs) for side in sides]
    dashed = figure.get("dashed", [])
    if not (isinstance(dashed, list) and len(dashed) <= 4 and all(isinstance(d, list) and len(d) in (4, 5) for d in dashed)):
        raise PackError(f'{who}: dashed is up to 4 lines, each [across, up, across, up] with a label if wanted, '
                        f'such as dashed = [[3, 0, 3, 4, "4 cm"]].')
    for line in dashed:
        _check_place(line[:4], who)
        if len(line) == 5:
            line[4] = _label(line[4], who, "the label of a dashed line", langs)


def _check_line(figure, who, langs):
    ends = figure["line"]
    if not (isinstance(ends, list) and len(ends) == 2):
        raise PackError(f"{who}: line is where the number line starts and ends, such as line = [0, 2].")
    start, end = (_number(value, who, "an end of the line") for value in ends)
    if start >= end:
        raise PackError(f"{who}: line gives the smaller number first, such as line = [0, 2].")
    step = _number(figure.get("step", 1), who, "step")
    ticks = (end - start) / step if step > 0 else Fraction(1, 2)
    if ticks.denominator != 1 or ticks > 40:
        raise PackError(f"{who}: step must cut the line into whole steps, at most 40 of them. "
                        f"From {ends[0]} to {ends[1]} in steps of {figure.get('step', 1)} does not.")

    def on_line(value, what):
        number = _number(value, who, what)
        if not start <= number <= end:
            raise PackError(f"{who}: {what} {value} is not between {ends[0]} and {ends[1]}.")
        return number
    labels = figure.get("labels", [])
    if labels != "all":
        if not isinstance(labels, list):
            raise PackError(f'{who}: labels lists the numbers to print under the line, such as labels = [0, 1, 2], or is "all".')
        for value in labels:
            if ((on_line(value, "the label") - start) / step).denominator != 1:
                raise PackError(f"{who}: the label {value} is not on a tick of the line.")
    points = figure.get("points", [])
    if not isinstance(points, list) or len(points) > 6:
        raise PackError(f'{who}: points is up to 6 dots on the line, each a number or [number, name], such as points = ["3/4", [1, "A"]].')
    for index, point in enumerate(points):
        if isinstance(point, list):
            if len(point) != 2:
                raise PackError(f'{who}: a named point is [number, name], such as ["3/4", "A"].')
            points[index] = [point[0], _label(point[1], who, "the name of a point", langs)]
            point = point[0]
        on_line(point, "the point")
    hops = figure.get("hops", [])
    wrong = f'{who}: a hop is [from, to] with a label if wanted, between two different numbers on the line, such as hops = [[0, "1/4"]]. Up to 12.'
    if not (isinstance(hops, list) and len(hops) <= 12 and all(isinstance(hop, list) and len(hop) in (2, 3) for hop in hops)):
        raise PackError(wrong)
    for hop in hops:
        if on_line(hop[0], "the start of a hop") == on_line(hop[1], "the end of a hop"):
            raise PackError(wrong)
        if len(hop) == 3:
            hop[2] = _label(hop[2], who, "the label of a hop", langs)


def _check_strip(figure, who, langs):
    rows = figure["strip"]
    if not (isinstance(rows, list) and 1 <= len(rows) <= 3 and all(isinstance(row, dict) for row in rows)):
        raise PackError(f'{who}: strip is one to three rows, each a table such as {{ parts = [[2, "2"], [3, "?"]], total = "5" }}.')
    for row in rows:
        if set(row) - {"parts", "name", "total"}:
            raise PackError(f"{who}: a row of a strip takes parts, name and total only.")
        parts = row.get("parts")
        if not (isinstance(parts, list) and 1 <= len(parts) <= 12 and all(isinstance(part, list) and len(part) == 2 for part in parts)):
            raise PackError(f'{who}: a row of a strip has 1 to 12 parts, each [size, label], such as parts = [[2, "2"], [3, "?"]].')
        for part in parts:
            if type(part[0]) not in (int, float) or part[0] <= 0:
                raise PackError(f"{who}: the size of a part of a strip is a number more than 0. It sets how long the part is drawn.")
            part[1] = _label(part[1], who, "a part of a strip", langs)
        for key in ("name", "total"):
            if key in row:
                row[key] = _label(row[key], who, f"the {key} of a row", langs, 16)


def _check_shaded(figure, who, langs):
    values = figure["shaded"] if isinstance(figure["shaded"], list) else [figure["shaded"]]
    wrong = f'{who}: shaded is a fraction of equal parts, such as shaded = "3/5", with at most 24 parts in a whole; or a list of up to four.'
    if not 1 <= len(values) <= 4:
        raise PackError(wrong)
    for value in values:
        parts = re.fullmatch(r"(\d+)/(\d+)", value) if isinstance(value, str) else None
        if not parts or not 1 <= int(parts[2]) <= 24:
            raise PackError(wrong)
        if int(parts[1]) > 4 * int(parts[2]):
            raise PackError(f"{who}: shaded shows at most 4 wholes.")
    if figure.get("as", "bar") not in ("bar", "circle"):
        raise PackError(f"{who}: as is bar or circle.")


def _check_table(figure, who, langs):
    rows = figure["table"]
    if not (isinstance(rows, list) and 2 <= len(rows) <= 6 and all(isinstance(row, list) and 2 <= len(row) <= 10 for row in rows)):
        raise PackError(f'{who}: table is 2 to 6 rows of 2 to 10 cells, such as table = [["cups", 2, 4], ["eggs", 3, "?"]].')
    if len({len(row) for row in rows}) != 1:
        raise PackError(f"{who}: every row of the table needs the same number of cells.")
    figure["table"] = [[_label(cell, who, "a cell of the table", langs, 30) for cell in row] for row in rows]
    if figure.get("headers", "left") not in ("left", "top"):
        raise PackError(f"{who}: headers is left or top: where the table's names are.")


def _marked(figure):
    """Whether a picture has {} in it: the place where the key prints the checked answer."""
    return any("{}" in text for _, text in _strings(figure, ""))


def _check_not_marked(figure, who):
    if _marked(figure):
        raise PackError(f"{who}: {{}} is where the key prints the checked answer, so it belongs in key_figure, "
                        f"the picture on the key, and not in the picture on the worksheet.")


_PICTURE_CHECKS = {"box": _check_box, "shape": _check_shape, "line": _check_line, "strip": _check_strip,
                   "shaded": _check_shaded, "table": _check_table}


def _check_figure(figure, who, langs):
    """A picture for a problem: one kind, with its numbers. The page draws it."""
    if figure is None:
        return
    kinds = [kind for kind in PICTURES if kind in figure] if isinstance(figure, dict) else []
    if len(kinds) != 1:
        raise PackError(f"{who}: a figure names one picture to draw: {', '.join(PICTURES)}. For example, figure = {{ box = [4, 3, 2] }}.")
    allowed = (kinds[0],) + PICTURES[kinds[0]]
    if set(figure) - set(allowed):
        raise PackError(f"{who}: a {kinds[0]} picture takes {_listed(allowed)} only.")
    _PICTURE_CHECKS[kinds[0]](figure, who, langs)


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
# Two more that only a sheet with an open problem prints, so a pack without one need not give them.
WORDS_OPEN = ("lookFor", "notChecked")
# And one that only a kindergarten sheet prints: kindergarten has a name where the other grades have a number.
WORDS_KINDERGARTEN = ("kindergarten",)
_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would silently become
# a form feed followed by "rac". Any of these in a pack's text means LaTeX was written in the wrong kind of string.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class PackError(Exception):
    """Something in the pack file itself is wrong."""


def is_kindergarten(grade):
    """Whether a pack's grade is kindergarten: written "K", as in Florida's codes (MA.K), or 0, as the reference numbers it."""
    return str(grade).strip().upper() in ("K", "0")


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
    problems = pack.get("problem") if isinstance(pack.get("problem"), list) else []
    needed = WORDS + (WORDS_OPEN if any(isinstance(problem, dict) and problem.get("open") for problem in problems) else ())
    needed += WORDS_KINDERGARTEN if is_kindergarten(pack.get("grade")) else ()
    for code in langs:
        given = words.get(code, {})
        unknown = sorted(set(given) - set(WORDS + WORDS_OPEN + WORDS_KINDERGARTEN))
        if unknown:
            raise PackError(f"[words.{code}] has words the kit does not use: {', '.join(unknown)}.")
        if code in BUILT_IN:
            continue
        if not given:
            raise PackError(f"The kit does not ship its own words in {code}. Give them in a [words.{code}] table: {', '.join(needed)}.")
        missing = [key for key in needed if not (isinstance(given.get(key), str) and given[key].strip())]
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


_COUNTS = {4: "four", 8: "eight"}


def _check_lines(lines, langs, who, name, most, what):
    """A few lines of text in each of the pack's languages, such as what to look for in a response."""
    for language in langs:
        mine = lines.get(language) if isinstance(lines, dict) else None
        if not (isinstance(mine, list) and 1 <= len(mine) <= most and all(isinstance(line, str) and line.strip() for line in mine)):
            raise PackError(f"{who}: {name} needs one to {_COUNTS[most]} lines in {language}: {what}.")


def _check_solution(solution, langs, who):
    """One way to solve a problem, step by step, for the key. Its last step states the answer as {}: the key prints
    the checked answer there, so the solution cannot end on a different one."""
    if solution is None:
        raise PackError(f"{who} needs a solution: one way to solve it, step by step, for the key. Give it "
                        f"[problem.solution] with one to eight steps in each language, and {{}} in the last step "
                        f"where the answer goes.")
    _check_lines(solution, langs, who, "solution", 8, "one way to solve it, step by step, for the key")
    for language in langs:
        if "{}" not in solution[language][-1]:
            raise PackError(f"{who}: the last step of the solution in {language} states the answer. Write {{}} where "
                            f"the answer goes, and the key prints the checked answer there.")


def _check_example(example, langs):
    """The worked example at the top of the worksheet. A sheet for trying a problem before being shown how has none,
    and its pack says so with example = false, so that leaving it out is a choice and not an oversight."""
    if example is False:
        return
    if not isinstance(example, dict) or not example.get("text") or not example.get("steps"):
        raise PackError("The pack needs a worked example: an [example] table with answer, check, text and steps, "
                        "so the worksheet shows what is wanted. A sheet for trying a problem before being shown how "
                        "says example = false instead.")
    for key in ("answer", "check"):
        if key not in example:
            raise PackError(f"The worked example has no {key}.")
    if isinstance(example["answer"], float):
        raise PackError(f"The worked example: write the answer in quotes, \"{example['answer']}\", so it is read exactly.")
    example["answer"] = str(example["answer"])
    _check_figure(example.get("figure"), "The worked example", langs)
    _check_not_marked(example.get("figure"), "The worked example")
    for language in langs:
        if not example["text"].get(language):
            raise PackError(f"The worked example has no text in {language}.")
        if not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"The worked example needs two to five steps in {language}.")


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
        # An open problem asks for an explanation, a drawing or an example. No program can work its answer out,
        # so it states none: the key prints what to look for, and the teacher reads the response.
        is_open = problem.get("open", False)
        if not isinstance(is_open, bool):
            raise PackError(f"Problem {number}: open is true or false.")
        for key in ("id", "level") if is_open else ("id", "level", "answer", "check"):
            if key not in problem:
                raise PackError(f"Problem {number} has no {key}.")
        pid = problem["id"]
        if is_open:
            extra = [key for key in ("answer", "check", "cross_check", "trap", "show_as", "unit") if key in problem]
            if extra:
                raise PackError(f"Problem {pid} is open, so it has no answer for a program to work out: take out "
                                f"{', '.join(extra)}. The key prints its look_for lines instead.")
            _check_lines(problem.get("look_for"), langs, f"Problem {pid}", "look_for", 4, "what a strong response shows")
            if "solution" in problem:
                raise PackError(f"Problem {pid} is open, so the key prints what to look for (look_for) in place of "
                                f"a solution that ends on a checked answer: take out solution.")
        else:
            if "look_for" in problem:
                raise PackError(f"Problem {pid}: look_for is for an open problem (open = true). This one has an answer and a check.")
            if isinstance(problem["answer"], float):
                raise PackError(f"Problem {pid}: write the answer in quotes, \"{problem['answer']}\", so it is read exactly.")
            problem["answer"] = str(problem["answer"])
            _check_solution(problem.get("solution"), langs, f"Problem {pid}")
        if "steps" in problem:
            _check_lines(problem["steps"], langs, f"Problem {pid}", "steps", 8, "the solution the sheet shows, to study, finish or correct")
        if "key_steps" in problem:
            # The same solution as the key prints it: every blank filled in, or the mistake put right.
            if "steps" not in problem:
                raise PackError(f"Problem {pid}: key_steps is the problem's steps finished, for the key, and this problem has no steps.")
            _check_lines(problem["key_steps"], langs, f"Problem {pid}", "key_steps", 8, "the shown solution finished, for the key")
            if any(re.search(r"_{3,}", line) for lines in problem["key_steps"].values() for line in lines):
                raise PackError(f"Problem {pid}: key_steps is the solution finished, so it has no blank left in it. "
                                f"Write what goes in each blank.")
        if problem["level"] not in LEVELS:
            raise PackError(f"Problem {pid} has level {problem['level']!r}. Use one of: {', '.join(LEVELS)}.")
        if pid in seen:
            raise PackError(f"Two problems share the id {pid}.")
        seen.add(pid)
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
        _check_figure(problem.get("figure"), f"Problem {pid}", langs)
        _check_not_marked(problem.get("figure"), f"Problem {pid}")
        # The picture on the key: how the finished work looks. {} in one of its labels is the checked answer.
        _check_figure(problem.get("key_figure"), f"Problem {pid}, key_figure", langs)
        if is_open and _marked(problem.get("key_figure")):
            raise PackError(f"Problem {pid} is open, so it has no checked answer for the key to print at {{}}. "
                            f"Write the labels of its key_figure out.")
        work = problem.get("work", {})
        for language in langs:
            if not isinstance(work.get(language), str) or not work[language].strip():
                raise PackError(f"Problem {pid} needs a work line in {language}: what work to show, such as \"Make a ratio table.\"")
    _check_mix(pack, problems)
    _check_example(pack.get("example"), langs)
    known = _known_benchmarks()
    unknown = [code for code in pack.get("benchmarks", []) if known is not None and code not in known]
    if unknown:
        raise PackError(f"Not a Florida B.E.S.T. math benchmark from kindergarten to high school: {', '.join(unknown)}.")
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

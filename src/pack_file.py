"""Load a pack file and check its structure, before any page is built.

    python3 pack_file.py PACK.toml          check it
    python3 pack_file.py --json PACK.toml   check it and print it as JSON (used by check_answers.mjs)

This checks that everything a page needs is there and well formed. It does not run the answer
checks: those are JavaScript, and the page runs them every time it opens (and so does CI).
It uses only what ships with Python 3.11 or newer.
"""
from __future__ import annotations

import base64
import copy
import json
import re
import sys
import tomllib
from fractions import Fraction
from pathlib import Path

from lookup import OTHER_STANDARDS, check_standards, unknown_fields
import privacy_scan

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
LEVELS = ("practice", "stretch", "challenge")
# The forms a problem can take, so a set asks the same idea in different ways. reference/pack-format.md says what each is.
FORMS = ("direct", "missing", "backwards", "compare", "mistake", "always", "cases", "most", "pattern")
# How an answer can be shown, and what a check can use by name. web/core.js defines both; a test keeps the lists the same.
SHOW_AS = ("integer", "fraction", "mixed", "decimal", "money", "percent", "scientific", "repeating", "text", "math")
CHECK_NAMES = ("F", "range", "sum", "P", "root", "PI", "I", "Complex", "log", "rounded",
               # angles
               "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "degrees", "inDegrees", "Every",
               # answers with a structure
               "Point", "Vector", "SetOf", "Interval", "Equation", "Line", "Ordered", "Sum", "Product", "Difference", "Quotient",
               "Power", "primes", "expanded", "Time", "Amount", "divide", "Ratio", "Groups", "Matrix", "Logic",
               # standard methods
               "Data", "factorial", "choose", "arrange", "binomial", "normal", "tDist", "chiSquare", "fDist", "floor", "ceil",
               "mod", "Math", "solve", "corners", "area", "greatest", "least", "zero", "zeros", "integral", "minimum", "maximum",
               "derivative", "limit", "asymptotes", "holes", "nthTerm", "sigma",
               # functions of a letter, and numbers with a log or e in them
               "ln", "exp", "E", "abs", "pow", "Integral", "Sigma",
               "Network", "Schedule", "packed", "apportion", "Election", "power",
               "words", "ordinal", "number", "roman", "scientific", "show", "tex",
               # facts the kit owns, and rounding by figures
               "sides", "polygon", "solid", "coin", "significant",
               "figure", "given", "keep", "known")
# Every field a pack, a problem and the worked example can have. Any other name is refused: see unknown_fields.
PACK_FIELDS = ("langs", "default_lang", "grade", "benchmarks", "standard", "title", "focus", "theme", "things", "words",
               "number_words", "sheet", "for_adult", "example", "problem", "activity", "material")
PROBLEM_FIELDS = ("id", "level", "form", "open", "answer", "show_as", "unit", "check", "cross_check", "trap", "given", "text",
                  "hints", "solution", "work", "steps", "key_steps", "look_for", "figure", "key_figure", "choices")
EXAMPLE_FIELDS = ("answer", "show_as", "unit", "check", "cross_check", "given", "text", "steps", "figure")
# The largest whole number the page holds exactly. A larger one written bare in a pack would lose its last digits
# on the way there, without a word.
EXACT_MOST = 2 ** 53 - 1
# The built-in themes. web/themes.js defines them; a test keeps the two lists the same.
THEMES = ("classic", "football", "soccer")
THEME_SETTINGS = ("base", "name", "accent", "accent2", "tint", "font", "emblem", "strip", "banner", "levels")
THING_SETTINGS = ("main", "parts", "image", "outline", "tall", "long")
STRIPS = ("ruler", "field", "pitch", "band")
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
_FONT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$")
IMAGE_BANNER_MAX_BYTES = 1_500_000
IMAGE_STAMP_MAX_BYTES = 350_000
_DATA_IMAGE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$")
# The pictures a problem can carry, and the settings each one takes besides its own. A pack gives the numbers and
# the page draws the picture (web/pages.js draws the box, web/figures.js the rest), so no one draws it by hand.
PICTURES = {"box": ("fill",), "shape": ("grid", "sides", "dashed"), "line": ("step", "labels", "points", "hops", "shade"),
            "strip": (), "shaded": ("as",), "table": ("headers",),
            "objects": ("as", "row", "scatter", "crossed", "mark", "any"), "ten_frame": ("frames", "crossed"), "blocks": (), "bond": (),
            "tally": ("title",), "pictograph": ("each", "as", "title"), "clock": (), "money": (),
            "ruler": ("unit", "marks", "measure"),
            "five_frame": (), "card": (), "path": ("missing",), "pick": ("mark", "any", "tall", "long"), "match": (), "pattern": (),
            "scene": ("room", "grid", "mark"), "spinner": (),
            "bar_graph": ("step", "top", "title", "axes", "joined", "flat", "legend"), "line_plot": ("scale", "step", "title"),
            "plane": ("step", "points", "segments", "lines", "curves", "axes"), "number_chart": ("across", "missing", "shade"),
            "circle_graph": ("numbers", "title"), "box_plot": ("scale", "step", "title"),
            "protractor": ("from",), "solid": ("radius", "diameter", "height", "slant", "base", "length", "unit")}
# The solids drawn from their measurements, and the measurements each takes. A box is its own picture.
SOLIDS = {"cylinder": ("radius", "diameter", "height"), "cone": ("radius", "diameter", "height", "slant"),
          "sphere": ("radius", "diameter"), "pyramid": ("base", "height", "slant"), "prism": ("base", "height", "length")}
# What a scene can hold besides a small picture, and the settings each takes besides its own: a thing, a label, a
# line, and geometry drawn where the pack says.
SCENE_PARTS = {"thing": ("at", "size", "turn", "tall", "long"), "label": ("at",), "line": ("as",),
               "polygon": ("fill", "as"), "circle": ("at", "fill", "as"), "arc": ("at", "size", "rays", "as"), "dot": ("at",)}
PARTS = tuple(SCENE_PARTS)
# The pictures that can stand inside another, as one of the things to pick from or to match. All but the last can be
# set down in a scene too.
INSIDE = ("objects", "ten_frame", "five_frame", "card", "blocks", "tally", "clock", "money", "shaded", "shape", "scene")
IN_SCENE = INSIDE[:-1]
# The pictures that can be a piece on a page to print: all but the box, which the sheet itself draws, and the three
# a child answers on.
PIECES = tuple(kind for kind in PICTURES if kind not in ("box", "pick", "match", "pattern"))
# What a picture of a box can show inside it.
FILLS = ("empty", "layer", "full")
# What a picture can count with: flat shapes, solids and small pictures of real things, in a colour and a size if the
# pack names them; and the coins and bills a picture can show. web/figures.js draws them; a test keeps the lists the same.
THINGS = ("circle", "square", "rectangle", "oval", "heart", "triangle", "diamond", "trapezoid", "pentagon", "hexagon",
          "octagon", "star", "sphere", "cube", "cone", "cylinder", "apple", "banana", "ball", "balloon", "fish", "cat",
          "dog", "bear", "frog", "duck", "bug", "butterfly", "car", "boat", "house", "tree", "flower", "leaf", "sun",
          "moon", "cup", "cookie")
COLOURS = ("red", "orange", "yellow", "green", "blue", "purple", "pink", "brown", "gray", "black", "white")
SIZES = ("small", "big")
# A pack can draw a thing of its own. How a part of one is filled, besides a colour by name; and how a child marks
# the things that fit on a picture, besides colouring them a colour by name.
PAINTS = ("main", "light", "dark", "white", "ink", "line", "dashed")
PART_STYLES = ("soft", "thin")
WAYS = ("circle", "cross", "box", "color", "number")
_THING_NAME = re.compile(r"^[a-z]{2,16}$")
_N = r"-?\d+(?:\.\d+)?"
_PATH = re.compile(rf"^M {_N} {_N}(?: (?:[ML] {_N} {_N}|Q(?: {_N}){{4}}|C(?: {_N}){{6}}|Z))*$")
# The things the pack being checked draws itself, by name; and any image-only ones that have no outline to colour in.
_own = ()
_no_outline = set()
COINS = ("penny", "nickel", "dime", "quarter")
BILLS = (1, 5, 10, 20, 50, 100)
# How finely a ruler can be marked.
MARKS = ("1/2", "1/4", "1/8", "1/10")
_TIME = re.compile(r"^(1[0-2]|[1-9]):[0-5]\d$")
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


def _image_mime(raw):
    """Identify a raster image from its bytes: PNG, JPEG or WebP only."""
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None


def _resolve_image(value, base_dir, who, max_bytes):
    """Turn a local PNG, JPEG or WebP file next to the pack into a checked data URI, or verify one already embedded."""
    limit = f"{max_bytes // 1000} KB" if max_bytes < 1_000_000 else f"{max_bytes / 1_000_000:g} MB"
    if not isinstance(value, str) or not value.strip():
        raise PackError(f'{who} must be a local PNG, JPEG or WebP file path next to the pack, such as "assets/elf.png".')
    if value.startswith("data:"):
        match = _DATA_IMAGE.match(value)
        if not match:
            raise PackError(f"{who} must be a PNG, JPEG or WebP image (not SVG, HTML or a remote URL).")
        try:
            raw = base64.b64decode(value.split(",", 1)[1], validate=True)
        except Exception:
            raise PackError(f"{who} is not valid base64 image data.") from None
        if len(raw) > max_bytes:
            raise PackError(f"{who} is {len(raw):,} bytes, over the {limit} limit. Resize or compress it first.")
        mime = _image_mime(raw)
        if mime != f"image/{match.group(1)}":
            raise PackError(f"{who} does not match its declared image/{match.group(1)} format.")
        return value
    if "://" in value or "\x00" in value or value.startswith("~"):
        raise PackError(f'{who}: {value!r} must be a local relative path inside the pack\'s folder, not a URL or home path.')
    rel = Path(value)
    if rel.is_absolute() or ".." in rel.parts or (rel.parts and ":" in rel.parts[0]):
        raise PackError(f'{who}: {value!r} must be a relative path inside the pack\'s folder, such as "assets/elf.png".')
    if base_dir is None:
        raise PackError(f"{who}: load the pack from disk to inline local image {value!r}, or embed a data:image URI.")
    root = Path(base_dir).resolve()
    target = (root / rel).resolve()
    if target != root and root not in target.parents:
        raise PackError(f"{who}: {value!r} points outside the pack's folder.")
    if not target.is_file():
        raise PackError(f"{who}: image file {value!r} was not found next to the pack.")
    raw = target.read_bytes()
    if len(raw) > max_bytes:
        raise PackError(f"{who}: {value!r} is {len(raw):,} bytes, over the {limit} limit. Resize or compress it first.")
    mime = _image_mime(raw)
    if not mime:
        raise PackError(f"{who}: {value!r} is not a PNG, JPEG or WebP image.")
    return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"


def _listed(names, last="and"):
    return f" {last} ".join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else names[0]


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
    # A value a check kept, written {kept.name} in a label of the key's picture, is measured as a number of four
    # digits: what it comes to is not known until the checks have run.
    if any(not isinstance(words, str) or len(_PLACE.sub("0000", words)) > longest for words in (value.values() if isinstance(value, dict) else [value])):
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
    shade = figure.get("shade", [])
    wrong = (f'{who}: shade is up to 3 parts of the line drawn heavy, as for an inequality. A ray is [number, "left"] or '
             f'[number, "right"], and a stretch is [from, to] with the smaller number first. An end is a filled dot, '
             f'or a hollow one when the part says "open": [3, "right", "open"] is every number above 3, and '
             f'[-1, 3, "open", "closed"] is every number above -1 up to 3.')
    if not (isinstance(shade, list) and len(shade) <= 3 and all(isinstance(part, list) and len(part) >= 2 for part in shade)):
        raise PackError(wrong)
    for part in shade:
        ray = part[1] in ("left", "right")
        values, dots = (part[:1], part[2:]) if ray else (part[:2], part[2:])   # dots: how each end is drawn
        if len(dots) not in ((0, 1) if ray else (0, 2)) or any(dot not in ("open", "closed") for dot in dots):
            raise PackError(wrong)
        if any(type(value) not in (int, float, str) or (isinstance(value, str) and not _NUMBER.match(value.strip())) for value in values):
            raise PackError(wrong)
        numbers = [on_line(value, "the end of a shaded part") for value in values]
        if not ray and numbers[0] >= numbers[1]:
            raise PackError(wrong)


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


def _whole(value, low, high):
    """Whether a value is a whole number from low to high. True and False are not numbers here."""
    return type(value) is int and low <= value <= high


def _check_crossed(figure, who, count, what):
    if "crossed" in figure and not _whole(figure["crossed"], 1, count):
        raise PackError(f"{who}: crossed is how many of the {count} {what} are crossed out, counted from the last one: "
                        f"a whole number from 1 to {count}." if count else
                        f"{who}: crossed crosses {what} out, and this picture has none.")


def _span(value, low, high):
    """Whether a value is a number from low to high, whole or not. True and False are not numbers here."""
    return type(value) in (int, float) and low <= value <= high


def _check_thing(value, who, sized=True):
    """as names one thing to draw: the thing, with a colour before it if the pack wants one, and big or small before that."""
    said = (f'{who}: as is what to draw: a thing, with a colour before it if you want one, and big or small before '
            f'that, such as "star", "red apple" or "big blue fish".')
    if not isinstance(value, str) or not value.strip():
        raise PackError(said)
    *before, name = value.split(" ")
    if name not in THINGS + _own:
        mine = f", and this pack's own: {', '.join(_own)}" if _own else ""
        raise PackError(f"{said} {name!r} is not a thing the kit draws. The things: {', '.join(THINGS)}{mine}. "
                        f'A pack can draw a thing the kit lacks: see "A thing of your own" in pack-format.md.')
    size = before[0] if before and before[0] in SIZES else None
    colour = before[1:] if size else before
    if len(colour) > 1 or (colour and colour[0] not in COLOURS):
        raise PackError(f"{said} The colours: {', '.join(COLOURS)}.")
    if size and not sized:
        raise PackError(f"{who}: every picture in a chart is one size, so as takes no big or small here.")


def _check_part(part, who):
    """One part of a thing a pack draws: what it is filled with, and a path, a circle or an oval."""
    shape = (f'{who} is a fill and a shape: a path, as ["main", "M -3 -3 L 3 -3 L 3 11 L -3 11 Z"]; a circle, as '
             f'["ink", x, y, radius]; or an oval, as ["ink", x, y, across, up].')
    if not (isinstance(part, list) and len(part) in (2, 4, 5) and isinstance(part[0], str)):
        raise PackError(shape)
    tokens = part[0].split(" ")
    style = tokens[0] if len(tokens) > 1 and tokens[0] in PART_STYLES else None
    rest = " ".join(tokens[1:] if style else tokens)
    if style == "soft" and rest in ("line", "dashed"):
        raise PackError(f"{who} is filled with {part[0]!r}. soft removes the outline, so it cannot be used with line or dashed.")
    *shade, colour = rest.split(" ")
    is_hex = bool(_HEX.match(rest))
    is_named = rest in PAINTS or (colour in COLOURS and (not shade or shade in (["light"], ["dark"])))
    if not (is_hex or is_named):
        raise PackError(f"{who} is filled with {part[0]!r}. A part is filled with {', '.join(PAINTS)}, a colour by "
                        f'name (with optional light or dark), or a #RRGGBB hex colour, optionally preceded by soft or thin.')
    if len(part) == 2:
        if not (isinstance(part[1], str) and len(part[1]) <= 600 and _PATH.match(part[1])):
            raise PackError(f"{who}: a path is M, L, C, Q and Z in capitals, each followed by its numbers (two for M and L, "
                            f'four for Q, six for C), with one space between, starting with M, such as "M 0 -11 C 4 -8 3 -5 0 -5 Z".')
        reach = [float(n) for n in re.findall(_N, part[1])]
    else:
        if not all(type(n) in (int, float) for n in part[1:]) or min(part[3:]) <= 0:
            raise PackError(shape)
        x, y, across, up = part[1], part[2], part[3], part[-1]
        reach = [x - across, x + across, y - up, y + up]
    if min(reach) < -11 or max(reach) > 11:
        raise PackError(f"{who} reaches outside the square a thing is drawn in: from -11 to 11 across, and from -11 at "
                        f"the top to 11 at the foot.")


def _check_things(pack, base_dir=None):
    """The things a pack draws itself, [things.NAME], from flat shapes and/or a local image stamp.
    Returns (names, no_outline_names)."""
    things = pack.get("things")
    if things is None:
        return (), set()
    if not isinstance(things, dict) or not all(isinstance(thing, dict) for thing in things.values()):
        raise PackError('things holds the things this pack draws itself, each as [things.NAME] with parts or image. '
                        'See "A thing of your own" in pack-format.md.')
    if len(things) > 12:
        raise PackError("A pack draws at most 12 things of its own.")
    no_outline = set()
    for name, thing in things.items():
        who = f"things.{name}"
        if name in THINGS:
            raise PackError(f"{who}: {name} is already a thing the kit draws. Give yours another name.")
        if name in COLOURS + SIZES + PAINTS + PART_STYLES:
            raise PackError(f"{who}: {name} already means something where a thing is named. Give yours another name.")
        if not _THING_NAME.match(name):
            raise PackError(f"{who}: a thing's name is one word of 2 to 16 small letters, such as candle.")
        if set(thing) - set(THING_SETTINGS):
            raise PackError(f"{who} takes {_listed(THING_SETTINGS)} only.")
        has_parts = "parts" in thing
        has_image = "image" in thing
        if not has_parts and not has_image:
            raise PackError(f'{who}: give parts (1 to 48 shapes) or image (a local PNG, JPEG or WebP file, such as image = "assets/elf.png").')
        if has_parts or "main" in thing:
            if thing.get("main") not in COLOURS:
                raise PackError(f"{who}: main is the colour it has when a picture names none, one of: {', '.join(COLOURS)}.")
        if has_parts:
            parts = thing.get("parts")
            if not (isinstance(parts, list) and 1 <= len(parts) <= 48):
                raise PackError(f'{who}: parts is 1 to 48 parts, from the back to the front, such as '
                                f'parts = [["main", "M -3 -3 L 3 -3 L 3 11 L -3 11 Z"], ["ink", 0, 4, 1]].')
            for number, part in enumerate(parts, 1):
                _check_part(part, f"{who}: part {number}")
        if has_image:
            thing["image"] = _resolve_image(thing["image"], base_dir, f"{who}: image", IMAGE_STAMP_MAX_BYTES)
        if "outline" in thing:
            if not has_image:
                raise PackError(f"{who}: outline is the black-and-white version of image for colouring sheets, so it goes with image.")
            thing["outline"] = _resolve_image(thing["outline"], base_dir, f"{who}: outline", IMAGE_STAMP_MAX_BYTES)
        if has_image and not has_parts and "outline" not in thing:
            no_outline.add(name)
        for way, longer, axis in (("tall", "taller", "y"), ("long", "longer", "x")):
            grows = thing.get(way, [-11, 11])
            if not (isinstance(grows, list) and len(grows) == 2 and all(type(n) in (int, float) for n in grows)
                    and -11 <= grows[0] < grows[1] <= 11):
                raise PackError(f"{who}: {way} is the part of it that grows when a picture draws it {longer}: from one {axis} "
                                f"to a greater one, inside -11 to 11, such as {way} = [-3, 11]. The rest keeps its shape.")
    return tuple(things), no_outline


def _check_objects(figure, who, langs):
    groups = figure["objects"]
    wrong = (f"{who}: objects is a whole number from 1 to 20, such as objects = 7, or a list of two to five of them, "
             f"one for each group, such as objects = [4, 3].")
    several = isinstance(groups, list)
    if not (2 <= len(groups) <= 5 and all(_whole(n, 1, 20) for n in groups) if several else _whole(groups, 1, 20)):
        raise PackError(wrong)
    kinds = figure.get("as", "circle")
    if isinstance(kinds, list) and len(kinds) != (len(groups) if several else 1):
        raise PackError(f"{who}: a list for as gives one for each group, and this picture has {len(groups) if several else 1} "
                        f"group{'s' if several else ''}.")
    for kind in kinds if isinstance(kinds, list) else [kinds]:
        _check_thing(kind, who)
    scatter = figure.get("scatter", False)
    if not isinstance(scatter, bool):
        raise PackError(f"{who}: scatter is true or false: whether the objects are spread about instead of standing in rows.")
    if scatter and sum(groups if several else [groups]) > 20:
        raise PackError(f"{who}: scatter spreads at most 20 objects.")
    if "row" in figure:
        if several:
            raise PackError(f"{who}: row is for one group of objects. Each group in a list gets a row of its own.")
        if scatter:
            raise PackError(f"{who}: row puts the objects in rows and scatter spreads them about. Use one or the other.")
        if not _whole(figure["row"], 2, 10):
            raise PackError(f"{who}: row is how many objects go in a row, a whole number from 2 to 10.")
    if "crossed" in figure and several:
        raise PackError(f"{who}: crossed is for one group of objects, such as objects = 7, crossed = 2.")
    _check_crossed(figure, who, groups, "objects")
    if "any" in figure and "mark" not in figure:
        raise PackError(f'{who}: any goes with mark: say how the child marks the objects, such as mark = "circle".')
    if "mark" in figure:
        _check_mark(figure, who, True, numbers=False, items=kinds if isinstance(kinds, list) else [kinds])


def _check_ten_frame(figure, who, langs):
    value = figure["ten_frame"]
    groups = value if isinstance(value, list) else [value]
    if not (len(groups) in ((2,) if isinstance(value, list) else (1,)) and all(_whole(n, 0, 20) for n in groups) and sum(groups) <= 20):
        raise PackError(f"{who}: ten_frame is how many counters, a whole number from 0 to 20, "
                        f"or two numbers that make at most 20, such as ten_frame = [8, 5].")
    frames = figure.get("frames", 2 if sum(groups) > 10 else 1)
    if frames not in (1, 2) or type(frames) is not int:
        raise PackError(f"{who}: frames is 1 or 2: how many ten frames to draw.")
    if sum(groups) > 10 and frames == 1:
        raise PackError(f"{who}: {sum(groups)} counters need two frames.")
    _check_crossed(figure, who, sum(groups), "counters")


def _check_blocks(figure, who, langs):
    value = figure["blocks"]
    if isinstance(value, list):
        if not (len(value) == 3 and _whole(value[0], 0, 9) and _whole(value[1], 0, 20) and _whole(value[2], 0, 20) and sum(value) > 0):
            raise PackError(f"{who}: blocks as a list is [hundreds, tens, ones], such as blocks = [0, 13, 4]: "
                            f"up to 9 hundreds, 20 tens and 20 ones, and at least one block.")
    elif not _whole(value, 1, 999):
        raise PackError(f"{who}: blocks is a whole number from 1 to 999, such as blocks = 134, or [hundreds, tens, ones].")


def _check_bond(figure, who, langs):
    bond = figure["bond"]
    if not (isinstance(bond, list) and len(bond) in (3, 4)):
        raise PackError(f'{who}: bond is the whole and its two or three parts, such as bond = [8, 5, 3]. '
                        f'"?" marks the number asked for, and "" leaves a circle empty.')
    figure["bond"] = [_label(number, who, "a number in a bond", langs, 4) for number in bond]


def _check_rows(figure, who, langs, kind, example, most=6, numbers=1):
    """The named rows of a chart: [[name, number], ...], or with so many numbers to a name."""
    rows = figure[kind]
    if not (isinstance(rows, list) and 2 <= len(rows) <= most and all(isinstance(row, list) and len(row) == numbers + 1 for row in rows)):
        raise PackError(f"{who}: {example}")
    for row in rows:
        row[0] = _label(row[0], who, "the name of a row", langs, 16)
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)
    return rows


def _check_tally(figure, who, langs):
    value = figure["tally"]
    wrong = (f'{who}: tally is a whole number from 1 to 30, such as tally = 7, or a chart of 2 to 6 rows, each [name, count], '
             f'such as tally = [["dogs", 7], ["cats", 4]].')
    if not isinstance(value, list):
        if not _whole(value, 1, 30):
            raise PackError(wrong)
        if "title" in figure:
            raise PackError(f"{who}: title is for a chart of named rows, not for tally marks on their own.")
        return
    for name, count in _check_rows(figure, who, langs, "tally", wrong.split(": ", 1)[1]):
        if not _whole(count, 0, 30):
            raise PackError(f"{who}: a count in a tally chart is a whole number from 0 to 30. 0 leaves the row for the student to fill.")


def _check_pictograph(figure, who, langs):
    each = figure.get("each", 1)
    if not _whole(each, 1, 100):
        raise PackError(f"{who}: each is how many one picture stands for, a whole number from 1 to 100.")
    _check_thing(figure.get("as", "circle"), who, sized=False)
    rows = _check_rows(figure, who, langs, "pictograph", 'pictograph is 2 to 6 rows, each [name, number], '
                                                         'such as pictograph = [["dogs", 4], ["cats", 3]].')
    for name, number in rows:
        if not _whole(number, 0, 10 ** 6) or number % each:
            raise PackError(f"{who}: {number} is not a whole number of pictures at {each} each. The page draws no part of a picture.")
        if number // each > 12:
            raise PackError(f"{who}: a pictograph has at most 12 pictures in a row. {number} at {each} each is {number // each}.")


def _check_clock(figure, who, langs):
    time = figure["clock"]
    if not (isinstance(time, str) and (time == "" or _TIME.match(time))):
        raise PackError(f'{who}: clock is a time on a 12-hour clock, in quotes, such as clock = "3:30", '
                        f'or "" for a face with no hands.')


def _check_money(figure, who, langs):
    money = figure["money"]
    if not (isinstance(money, list) and 1 <= len(money) <= 12):
        raise PackError(f'{who}: money is 1 to 12 coins and bills, such as money = ["quarter", "dime", 5, 1].')
    for item in money:
        if not (item in COINS if isinstance(item, str) else type(item) is int and item in BILLS):
            raise PackError(f"{who}: a coin is {_listed(COINS, 'or')}, in quotes, and a bill is "
                            f"{_listed([str(bill) for bill in BILLS], 'or')}, a number of dollars. Not {item!r}.")


def _check_ruler(figure, who, langs):
    length = figure["ruler"]
    if not _whole(length, 1, 20):
        raise PackError(f"{who}: ruler is how many units long it is, a whole number from 1 to 20.")
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit of a ruler", langs, 8)
    marks = figure.get("marks")
    if marks is not None:
        if marks not in MARKS:
            raise PackError(f'{who}: marks cuts each unit of the ruler into parts: {_listed([chr(34) + m + chr(34) for m in MARKS], "or")}.')
        cuts = length * int(marks.split("/")[1])
        if cuts > 160:
            raise PackError(f"{who}: a ruler has at most 160 marks, and {length} units marked in parts of {marks} has {cuts}.")
    bars = figure.get("measure")
    if bars is None:
        return
    if isinstance(bars, list) and bars and not isinstance(bars[0], list):
        bars = [bars]
    if not (isinstance(bars, list) and 1 <= len(bars) <= 2 and all(isinstance(bar, list) and len(bar) == 2 for bar in bars)):
        raise PackError(f"{who}: measure is one or two things to measure, each [from, to], such as measure = [0, 4] "
                        f'or measure = [[0, 5], [0, "3 1/2"]].')
    for bar in bars:
        start, end = (_number(value, who, "an end of a thing to measure") for value in bar)
        if not 0 <= start < end <= length:
            raise PackError(f"{who}: a thing to measure is [from, to] with the smaller number first, both on the ruler, from 0 to {length}.")


def _check_five_frame(figure, who, langs):
    if not _whole(figure["five_frame"], 0, 5):
        raise PackError(f"{who}: five_frame is how many counters are in the frame, a whole number from 0 to 5. 0 leaves it empty.")


def _check_card(figure, who, langs):
    if not _whole(figure["card"], 0, 10):
        raise PackError(f"{who}: card is the number on a number card, a whole number from 0 to 10.")


def _check_path(figure, who, langs):
    length = figure["path"]
    if not _whole(length, 3, 20):
        raise PackError(f"{who}: path is how many boxes a number path has, a whole number from 3 to 20.")
    if "missing" in figure:
        missing = figure["missing"]
        if not (isinstance(missing, list) and missing and all(_whole(n, 1, length) for n in missing) and len(set(missing)) == len(missing)):
            raise PackError(f"{who}: missing lists the numbers to leave out of the path for the child to write, each "
                            f"from 1 to {length} and each once, such as missing = [4, 7].")


def _check_item(item, who, langs):
    """One of the things to pick from or to match: a thing by name, a numeral, or a small picture of its own."""
    said = (f'{who}: a thing to pick or to match is a thing by name, such as "blue fish"; a whole number from 0 to 100, '
            f'printed as a numeral; or a small picture of its own, one of: {", ".join(INSIDE)}, such as '
            f'{{ objects = 3, as = "frog" }}.')
    if isinstance(item, str):
        return _check_thing(item, who)
    if isinstance(item, dict):
        if not any(kind in item for kind in INSIDE) or any(kind in item for kind in PICTURES if kind not in INSIDE):
            raise PackError(said)
        if "mark" in item or "any" in item:
            raise PackError(f"{who}: a picture inside another is not marked: the child marks the picture that holds it. "
                            f"Take mark and any out of it.")
        return _check_figure(item, who, langs)
    if not _whole(item, 0, 100):
        raise PackError(said)


def _ways(figure):
    """The ways a picture asks a child to mark its things, in turn: a circle when it does not say."""
    mark = figure.get("mark", "circle")
    return list(mark) if isinstance(mark, list) else [mark]


def _check_mark(figure, who, named, numbers=True, items=()):
    """mark and any: how a child marks the things that fit on a picture. named: whether every thing in it is a thing
    by name, which is what can be coloured in. numbers: whether the picture has room for a number by each thing."""
    mark, ways = figure.get("mark", "circle"), _ways(figure)
    said = (f'{who}: mark is how the child marks the ones that fit: {", ".join(WAYS[:-1])}, a colour by name, or '
            f'{WAYS[-1]}. It can be a list of two or three of them, such as mark = ["circle", "cross"]. Left out, it is circle.')
    if not all(isinstance(way, str) and way in WAYS + COLOURS for way in ways) or len(ways) != (len(mark) if isinstance(mark, list) else 1):
        raise PackError(said)
    if isinstance(mark, list):
        if not 2 <= len(ways) <= 3:
            raise PackError(said)
        if len(set(ways)) != len(ways):
            raise PackError(f"{who}: a list for mark names each way once.")
        if "number" in ways:
            raise PackError(f'{who}: number stands alone: a number to write by each thing goes with no other mark.')
    if any(way == "color" or way in COLOURS for way in ways):
        if not named:
            raise PackError(f'{who}: only a thing by name can be coloured in, so with a mark that colours, every thing is '
                            f'one, such as "candle".')
        for item in items:
            kind = item.split(" ")[-1]
            if kind in _no_outline:
                raise PackError(f"{who}: {kind!r} is a colour image with no outline, so a child cannot colour it in. "
                                f'Add outline = "..." (or parts) to [things.{kind}], or mark it with circle, cross or box.')
    if "number" in ways and not numbers:
        raise PackError(f"{who}: a number to write goes with things to pick from (pick), which have room for a box by each.")
    if "any" in figure:
        if "number" in ways:
            raise PackError(f"{who}: any goes with marks, how many to circle or colour, and not with numbers to write.")
        if len(_any(figure)) != len(ways) or not all(_whole(count, 1, 100) for count in _any(figure)):
            raise PackError(_ANY.format(who=who))


_ANY = ('{who}: any is how many of the things to mark, when any so many will do, as in "Color 3 apples": a whole '
        'number from 1 up, such as any = 3, or with a list of marks one number for each way, such as any = [3, 2].')


def _any(figure):
    """How many things a picture asks a child to mark, for each way of marking in turn."""
    return figure["any"] if isinstance(figure["any"], list) else [figure["any"]]


def _check_pick(figure, who, langs):
    items = figure["pick"]
    if not (isinstance(items, list) and 2 <= len(items) <= 6):
        raise PackError(f'{who}: pick is two to six things to pick from, such as pick = ["blue fish", "red apple", "blue car"].')
    for item in items:
        _check_item(item, who, langs)
    named = all(isinstance(item, str) for item in items)
    _check_mark(figure, who, named, items=[item for item in items if isinstance(item, str)])
    sized = [way for way in ("tall", "long") if way in figure]
    if len(sized) > 1:
        raise PackError(f"{who}: things are compared by height or by length: give tall or long, not both.")
    for way in sized:
        sizes, measure = figure[way], "height" if way == "tall" else "length"
        if not (isinstance(sizes, list) and len(sizes) == len(items)):
            raise PackError(f"{who}: {way} gives one number for each thing to pick from, {len(items)} here: how many times "
                            f"its own {measure} to draw it, such as {way} = [1, 2, 1.5].")
        if not all(type(n) in (int, float) and 1 <= n <= 3 for n in sizes):
            raise PackError(f"{who}: each number in {way} is from 1 to 3: 1 draws the thing at its own {measure}, and 2 at twice that.")
        if not named:
            raise PackError(f"{who}: only a thing by name can be drawn taller or longer, so with {way} every thing to "
                            f"pick from is one.")


def _check_match(figure, who, langs):
    rows = figure["match"]
    if not (isinstance(rows, list) and len(rows) == 2 and all(isinstance(row, list) for row in rows)):
        raise PackError(f'{who}: match is two rows of things, the row above and the row below, such as '
                        f'match = [["apple", "fish"], ["fish", "apple"]].')
    if not all(2 <= len(row) <= 5 for row in rows):
        raise PackError(f"{who}: each of the two rows to match has two to five things.")
    for row in rows:
        for item in row:
            _check_item(item, who, langs)


def _check_pattern(figure, who, langs):
    names = figure["pattern"]
    if not (isinstance(names, list) and 3 <= len(names) <= 10 and all(isinstance(name, str) for name in names)):
        raise PackError(f'{who}: pattern is three to ten things in a row, with "?" where the child draws what goes '
                        f'there, such as pattern = ["red circle", "blue square", "red circle", "?"].')
    blanks = names.count("?")
    if not 1 <= blanks <= 3:
        raise PackError(f'{who}: a pattern needs a "?" where the child draws what goes there: one, two or three of them.')
    if len(names) - blanks < 2:
        raise PackError(f"{who}: a pattern shows at least two things before it asks for one.")
    for name in names:
        if name != "?":
            _check_thing(name, who)


def _check_paint(item, where):
    """How a shape drawn in a scene is filled and outlined."""
    if "fill" in item and item["fill"] not in COLOURS:
        raise PackError(f'{where}: fill is a colour by name ({", ".join(COLOURS)}). Left out, the shape is only its outline.')
    if "as" in item and item["as"] != "dashed":
        raise PackError(f'{where}: as is "dashed", for an outline of dashes. Left out, the outline is plain.')


def _check_scene(figure, who, langs):
    """Things set down where the pack says: the picture for whatever no other picture draws."""
    items = figure["scene"]
    if not (isinstance(items, list) and 1 <= len(items) <= 40 and all(isinstance(item, dict) for item in items)):
        raise PackError(f'{who}: scene is 1 to 40 things set down where you say, each a table that says what it is and '
                        f'where, such as scene = [{{ thing = "house", at = [3, 2], size = 3 }}, {{ thing = "ball", at = [3, 0.5] }}].')
    room = figure.get("room")
    if room is not None and not (isinstance(room, list) and len(room) == 2 and _span(room[0], 1, 14) and _span(room[1], 1, 10)):
        raise PackError(f"{who}: room is [wide, high], the space the scene keeps whatever is in it: from 1 to 14 units "
                        f"wide and from 1 to 10 high. A unit is the width of a thing at size 1.")
    if "grid" in figure:
        if not isinstance(figure["grid"], bool):
            raise PackError(f"{who}: grid is true or false: whether the scene's room is ruled in squares, one to a unit.")
        if figure["grid"] and room is None:
            raise PackError(f"{who}: grid rules the room in squares, so it goes with room, such as room = [8, 4].")
    wide, high = room or (14, 10)

    def on_it(point):
        return isinstance(point, list) and len(point) == 2 and _span(point[0], 0, wide) and _span(point[1], 0, high)
    for place, item in enumerate(items, 1):
        where = f"{who}, place {place} in the scene"
        kinds = [kind for kind in PARTS + IN_SCENE if kind in item]
        if len(kinds) != 1 or any(kind in item for kind in PICTURES if kind not in IN_SCENE + ("line",)):
            raise PackError(f'{where} says what it is with one of: {", ".join(PARTS)}, or a small picture of its own '
                            f'({", ".join(IN_SCENE)}). For example, {{ thing = "ball", at = [3, 0.5] }}.')
        kind = kinds[0]
        if kind in SCENE_PARTS and set(item) - {kind} - set(SCENE_PARTS[kind]):
            raise PackError(f"{where}: {'an' if kind[0] in 'aeiou' else 'a'} {kind} takes {_listed((kind,) + SCENE_PARTS[kind])} only.")
        if kind == "line":
            line = item["line"]
            if not (isinstance(line, list) and len(line) == 4 and on_it(line[:2]) and on_it(line[2:])):
                raise PackError(f"{where}: line is [x1, y1, x2, y2], from one point of the scene to another, each from 0 "
                                f"to {wide:g} across and from 0 to {high:g} up.")
            if item.get("as", "dashed") not in ("dashed", "arrow"):
                raise PackError(f'{where}: as is "dashed" or "arrow". Left out, the line is plain.')
            continue
        if kind == "polygon":
            corners = item["polygon"]
            if not (isinstance(corners, list) and 3 <= len(corners) <= 12 and all(on_it(corner) for corner in corners)):
                raise PackError(f"{where}: polygon is 3 to 12 corners in turn, each [across, up] from 0 to {wide:g} across "
                                f"and from 0 to {high:g} up, such as polygon = [[1, 1], [5, 1], [2, 4]].")
            _check_paint(item, where)
            continue
        if kind == "circle":
            if not _span(item["circle"], 0.1, 7):
                raise PackError(f"{where}: circle is its radius in units, a number from 0.1 to 7, such as circle = 2.")
            _check_paint(item, where)
        elif kind == "arc":
            arc = item["arc"]
            if not (isinstance(arc, list) and len(arc) == 2 and _span(arc[0], -360, 360) and _span(arc[1], -360, 360) and 0 < arc[1] - arc[0] <= 360):
                raise PackError(f"{where}: arc is [from, to], the two directions it runs between, in degrees: 0 points "
                                f"right, 90 up and 180 left, and it turns anticlockwise from the first to the second, "
                                f"which is the larger, such as arc = [0, 40].")
            if not _span(item.get("size", 0.6), 0.2, 7):
                raise PackError(f"{where}: size is how far from the point the arc is drawn, a number of units from 0.2 "
                                f"to 7. Left out, it is 0.6.")
            if "rays" in item and not _span(item["rays"], 0.5, 14):
                raise PackError(f"{where}: rays is how long its two sides are drawn from the point, a number of units "
                                f"from 0.5 to 14. Left out, only the arc is drawn.")
            if "as" in item and (item["as"] != "square" or arc[1] - arc[0] != 90):
                raise PackError(f'{where}: as = "square" is the mark of a right angle, so it goes with an arc of exactly '
                                f'90 degrees, such as arc = [0, 90].')
        elif kind == "dot":
            if not isinstance(item["dot"], (str, dict)):
                raise PackError(f'{where}: dot is the point\'s name, in quotes, such as dot = "A", or "" for a dot with no name.')
            item["dot"] = _label(item["dot"], where, "the name of a point", langs)
        if not on_it(item.get("at")):
            raise PackError(f"{where}: at is where its middle goes, [across, up] from the bottom left of the scene, from 0 "
                            f"to {wide:g} across and from 0 to {high:g} up, such as at = [3, 1.5].")
        if kind in ("circle", "arc", "dot"):
            continue
        if kind == "label":
            item["label"] = _label(item["label"], where, "a label", langs)
        elif kind == "thing":
            _check_thing(item["thing"], where)
            if not _span(item.get("size", 1), 0.25, 8):
                raise PackError(f"{where}: size is how many units across the thing's square is, a number from 0.25 to 8. "
                                f"Left out, it is 1.")
            if not _span(item.get("turn", 0), -360, 360):
                raise PackError(f"{where}: turn is so many degrees clockwise, a number from -360 to 360.")
            for way, measure in (("tall", "height"), ("long", "length")):
                if not _span(item.get(way, 1), 1, 8):
                    raise PackError(f"{where}: {way} is how many times its own {measure} the thing is drawn, a number from 1 to 8.")
        else:
            if "mark" in item or "any" in item:
                raise PackError(f"{where}: a picture inside another is not marked: the child marks the picture that holds "
                                f"it. Take mark and any out of it.")
            inner = {key: value for key, value in item.items() if key != "at"}
            _check_figure(inner, where, langs)
            item.update(inner)
    if "mark" in figure:
        marked = [item for item in items if not any(kind in item for kind in ("label", "line", "dot"))]
        _check_mark(figure, who, all("thing" in item for item in marked), numbers=False,
                    items=[item["thing"] for item in marked if "thing" in item])


def _answered_on(figure):
    """Whether a child answers on this picture, so that the key marks the checked answer on it."""
    figure = figure or {}
    return any(kind in figure for kind in ("pick", "match", "pattern")) or (
        any(kind in figure for kind in ("objects", "scene")) and "mark" in figure)


def _check_marked(figure, answer, count, who):
    """The answer of a picture whose things a child marks: which of its count things, or how many, or a number for each."""
    ways, row = _ways(figure), "pick" in figure
    groups = [[int(n) for n in group.split(", ")] for group in answer.split("; ")] if re.fullmatch(r"\d+(, \d+)*(; \d+(, \d+)*)*", answer) else []
    if ways == ["number"]:
        if not (len(groups) == 1 and len(groups[0]) == count and all(n <= 100 for n in groups[0])):
            raise PackError(f'{who}: its picture asks for a number by each thing, so its answer gives one number for each '
                            f'of its {count} things in turn, each from 0 to 100, such as answer = "2, 1, 3". The key writes them in.')
        return
    if "any" in figure:
        # Any so many will do, so the answer is the numbers the picture itself asks for: a check reads them from it.
        if sum(_any(figure)) > count:
            raise PackError(f"{_ANY.format(who=who)} This picture has {count} things, so at most {count} in all.")
        expected = "; ".join(str(number) for number in _any(figure))
        if answer != expected:
            raise PackError(f'{who}: its picture says any = {figure["any"]}, so its answer is how many to mark: '
                            f'answer = "{expected}". Its check reads that from the picture: return figure.any;')
        return
    marked = [n for group in groups for n in group]
    fine = (len(groups) == len(ways) and all(group == sorted(set(group)) and group[0] >= 1 and group[-1] <= count for group in groups)
            and len(set(marked)) == len(marked))
    if fine:
        return
    if len(ways) > 1:
        raise PackError(f'{who}: its picture asks for {len(ways)} marks ({", ".join(ways)}), so its answer gives the places '
                        f'for each in turn, counted from 1 and in order, with "; " between, such as answer = "1, 3; 2". '
                        f'This picture has {count} things. No thing takes two marks.')
    if row:
        raise PackError(f'{who}: its picture is things to pick from, so its answer says which ones to circle: their '
                        f'places in the row, counted from 1 and in order, such as answer = "1, 3". This row has '
                        f'{count} things. The key circles them.')
    raise PackError(f'{who}: its picture has things to mark, so its answer says which ones to mark: their places as they '
                    f'are drawn, counted from 1 and in order, such as answer = "1, 3". This picture has {count} things. '
                    f'The key marks them.')


def _check_marks(problem, who):
    """The key finishes a picture the child answers on from the checked answer: it circles, joins or draws what the
    answer says. So the answer of a problem with such a picture on its key has to say what to mark."""
    figure = problem.get("key_figure") or problem.get("figure") or {}
    answer = problem["answer"]
    numbers = [int(n) for n in answer.split(", ")] if re.fullmatch(r"\d+(, \d+)*", answer) else []
    if "pick" in figure:
        _check_marked(figure, answer, len(figure["pick"]), who)
    if "objects" in figure and "mark" in figure:
        _check_marked(figure, answer, sum(figure["objects"]) if isinstance(figure["objects"], list) else figure["objects"], who)
    if "scene" in figure and "mark" in figure:
        items = figure["scene"]
        _check_marked(figure, answer, len(items), who)
        for n in (int(n) for n in re.findall(r"\d+", answer)):
            if "label" in items[n - 1] or "line" in items[n - 1]:
                raise PackError(f"{who}: place {n} in the scene is a label or a line, which is not a thing to mark.")
    if "match" in figure:
        above, below = figure["match"]
        if not (len(numbers) == len(above) and all(1 <= n <= len(below) for n in numbers)):
            raise PackError(f'{who}: its picture is two rows to match, so its answer gives one number for each thing above: '
                            f'the place of its partner below, counted from 1, such as answer = "2, 3, 1". This picture '
                            f'has {len(above)} above and {len(below)} below. The key draws the lines.')
    if "pattern" in figure:
        names, blanks = answer.split(", "), figure["pattern"].count("?")
        try:
            for name in names:
                _check_thing(name, who)
        except PackError:
            names = []
        if len(names) != blanks:
            raise PackError(f'{who}: its picture is a pattern with {blanks} "?", so its answer names the thing that goes at '
                            f'each one, written as in the pattern, such as answer = "red circle" or answer = "heart, star". '
                            f'The key draws it there.')


def _marked(figure):
    """Whether a picture has {} in it: the place where the key prints the checked answer."""
    return any("{}" in text for _, text in _strings(figure, ""))


def _check_not_marked(figure, who):
    if _marked(figure):
        raise PackError(f"{who}: {{}} is where the key prints the checked answer, so it belongs in key_figure, "
                        f"the picture on the key, and not in the picture on the worksheet.")


def _check_spinner(figure, who, langs):
    parts = figure["spinner"]
    if not (isinstance(parts, list) and 2 <= len(parts) <= 8 and all(isinstance(part, str) or _whole(part, 0, 100) for part in parts)):
        raise PackError(f'{who}: spinner lists its 2 to 8 equal parts, from the top and clockwise. Each is a whole number '
                        f'from 0 to 100, a colour by name, or a thing by name, such as spinner = [1, 2] or '
                        f'spinner = ["red", "blue", "red", "green"].')
    for part in parts:
        if isinstance(part, str) and part not in COLOURS:
            _check_thing(part, who)


def _check_axes(figure, who, langs, what, longest):
    if "axes" in figure:
        axes = figure["axes"]
        if not (isinstance(axes, list) and len(axes) == 2):
            raise PackError(f"{who}: {what}")
        figure["axes"] = [_label(axis, who, "the name of an axis", langs, longest) for axis in axes]


def _check_bar_graph(figure, who, langs):
    """A bar graph drawn from its data: one bar to a name, or two or three side by side. A bar of 0 is left for the
    student to draw."""
    first = figure["bar_graph"][0] if isinstance(figure["bar_graph"], list) and figure["bar_graph"] else None
    many = len(first) - 1 if isinstance(first, list) and 3 <= len(first) <= 4 else 1
    rows = _check_rows(figure, who, langs, "bar_graph", 'bar_graph is 2 to 8 bars, each [name, number], such as '
                       'bar_graph = [["dogs", 7], ["cats", 4]]. For two or three bars to a name, give every name that '
                       'many numbers, such as ["Mon", 20, 15], and a legend.', most=8, numbers=many)
    counts = [number for row in rows for number in row[1:]]
    if not all(_whole(number, 0, 10000) for number in counts):
        raise PackError(f"{who}: a bar stands for a whole number from 0 to 10000. 0 leaves the bar for the student to draw.")
    if many == 1 and "legend" in figure:
        raise PackError(f'{who}: legend goes with two or three numbers to a name, such as ["Mon", 20, 15]. With one bar '
                        f'to a name, axes says what the bars are.')
    if many > 1:
        legend = figure.get("legend")
        if not (isinstance(legend, list) and len(legend) == many):
            raise PackError(f'{who}: legend names what each bar of a name stands for, in turn: {many} of them here, such '
                            f'as legend = ["Grade 3", "Grade 4"].')
        figure["legend"] = [_label(name, who, "a name in the legend", langs, 16) for name in legend]
        if len(counts) > 12:
            raise PackError(f"{who}: a bar graph with {many} bars to a name has at most 12 bars in all, and {len(rows)} "
                            f"names make {len(counts)}.")
        if figure.get("joined"):
            raise PackError(f"{who}: joined is for one bar to a name, as in a histogram.")
    step = figure.get("step", 1)
    if not _whole(step, 1, 1000):
        raise PackError(f"{who}: step is what each line of the scale counts, a whole number from 1 to 1000. Left out, it is 1.")
    tallest = max(counts)
    if tallest == 0 and "top" not in figure:
        raise PackError(f"{who}: Every bar is 0, so say where the scale ends, such as top = 10.")
    top = figure.get("top", -(-tallest // step) * step)
    if not (_whole(top, 1, 12000) and top % step == 0 and top >= tallest):
        raise PackError(f"{who}: top is the number the scale ends on: a whole number of steps of {step}, and at least "
                        f"the tallest bar, {tallest}. Left out, it is the first line at or above the tallest bar.")
    if top // step > 12:
        raise PackError(f"{who}: a scale from 0 to {top} in steps of {step} would have {top // step} lines, and a bar "
                        f"graph has at most 12. Use a larger step, such as step = {-(-top // 10)}.")
    _check_axes(figure, who, langs, 'axes names the two sides of the graph, [what the bars are, what the scale counts], '
                                    'such as axes = ["Pet", "Children"].', 24)
    if not isinstance(figure.get("joined", False), bool):
        raise PackError(f"{who}: joined is true or false: whether the bars touch, as in a histogram.")
    if not isinstance(figure.get("flat", False), bool):
        raise PackError(f"{who}: flat is true or false: whether the bars lie on their side, running from one line at "
                        f"the left. Left out, they stand.")


def _check_protractor(figure, who, langs):
    """A protractor with its two scales, and on it the angle to read."""
    angle = figure["protractor"]
    readings = angle if isinstance(angle, list) else [0, angle]
    if angle != "" and not (len(readings) == 2 and all(_whole(reading, 0, 180) for reading in readings) and readings[0] < readings[1]):
        raise PackError(f'{who}: protractor is the angle to read, a whole number of degrees from 1 to 180, such as '
                        f'protractor = 40; or the two readings where its sides cross the scale, the smaller first, such '
                        f'as protractor = [30, 100], for an angle that does not start at 0; or "" for a protractor '
                        f'with no angle on it.')
    if figure.get("from", "right") not in ("left", "right"):
        raise PackError(f'{who}: from is "left" or "right": the end of the baseline the angle opens from. Left out, it is right.')


def _check_solid(figure, who, langs):
    """A solid drawn in proportion, with its measurements written on it."""
    kind = figure["solid"]
    if not (isinstance(kind, str) and kind in SOLIDS):
        raise PackError(f'{who}: solid is one of: {", ".join(SOLIDS)}, in quotes, such as solid = "cylinder". A box, a '
                        f'rectangular prism, is its own picture: box = [5, 2, 3].')
    takes, across = SOLIDS[kind], "radius" in SOLIDS[kind]
    if any(key in figure and key not in takes + ("unit",) for key in PICTURES["solid"]):
        raise PackError(f"{who}: a {kind} takes {_listed(takes + ('unit',))} only.")
    if "radius" in figure and "diameter" in figure:
        raise PackError(f"{who}: give radius or diameter, not both. The picture draws the one you give.")
    needs = [key for key in takes if key not in ("radius", "diameter", "slant")]
    if any(key not in figure for key in needs) or (across and "radius" not in figure and "diameter" not in figure):
        said = "radius or diameter" + (f", and {_listed(needs)}" if needs else "") if across else _listed(needs)
        raise PackError(f"{who}: a {kind} needs {said}.")
    sizes, asked = {}, 0
    for key in takes:
        if key not in figure:
            continue
        value = figure[key]
        if key == "base" and kind == "prism" and isinstance(value, list):
            raise PackError(f"{who}: base is the base of its triangle, one number, such as base = 6. length is how far the prism runs back.")
        if key == "base" and isinstance(value, list) and len(value) != 2:
            raise PackError(f"{who}: base is the side of a square base, or [length, width] for one that is not square, "
                            f"such as base = 6 or base = [6, 4].")
        sizes[key] = []
        for side in value if isinstance(value, list) else [value]:
            if side == "?":
                asked += 1
                sizes[key].append(None)
                continue
            number = _number(side, who, key)
            if not 0 < number <= 10000:
                raise PackError(f'{who}: {key} is a number above 0, up to 10000, or "?" for the one the problem asks for.')
            sizes[key].append(float(number))
    if asked > 1:
        raise PackError(f'{who}: only one measurement can be "?", the one the problem asks for.')
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit", langs, 8)
    # A slant height is written on the picture, so it has to be the one the other measurements make.
    half = sizes.get("radius", [None])[0] or (sizes.get("diameter", [None])[0] or 0) / 2 or (sizes.get("base", [None])[-1] or 0) / 2
    slant, tall = sizes.get("slant", [None])[0], sizes.get("height", [None])[0]
    if slant and tall and half:
        true = (tall ** 2 + half ** 2) ** 0.5
        if abs(slant - true) > max(0.1, true / 200):
            raise PackError(f"{who}: slant is how far it is from the tip straight down a side to the edge of the base"
                            f"{', at the middle of the front edge' if kind == 'pyramid' else ''}. With these it is "
                            f"{true:.3g}, not {figure['slant']}. Round it to a tenth, or leave it out.")


def _check_scale(figure, who):
    """The number line under a line plot or a box plot. Gives where it starts, its step, and a way to read a value on it."""
    ends = figure.get("scale")
    if not (isinstance(ends, list) and len(ends) == 2):
        raise PackError(f"{who}: scale is where its number line starts and ends, such as scale = [0, 6].")
    start, end = (_number(value, who, "an end of the scale") for value in ends)
    if start >= end:
        raise PackError(f"{who}: scale gives the smaller number first, such as scale = [0, 6].")
    step = _number(figure.get("step", 1), who, "step")
    ticks = (end - start) / step if step > 0 else Fraction(1, 2)
    if ticks.denominator != 1 or ticks > 24:
        raise PackError(f"{who}: step must cut the scale into whole steps, at most 24 of them. "
                        f"From {ends[0]} to {ends[1]} in steps of {figure.get('step', 1)} does not.")

    def on_scale(value):
        number = _number(value, who, "a value")
        if not start <= number <= end:
            raise PackError(f"{who}: the value {value} is not between {ends[0]} and {ends[1]}.")
        return number
    return start, step, on_scale


def _check_circle_graph(figure, who, langs):
    """A circle graph drawn from its data: each part as large as its share of the total."""
    rows = _check_rows(figure, who, langs, "circle_graph", 'circle_graph is 2 to 8 parts, each [name, number], such as '
                                                           'circle_graph = [["dogs", 6], ["cats", 4]].', most=8)
    if not all(_whole(number, 1, 10000) for name, number in rows):
        raise PackError(f"{who}: a part of a circle graph stands for a whole number from 1 to 10000, and is as large as "
                        f"its share of the total.")
    if not isinstance(figure.get("numbers", True), bool):
        raise PackError(f"{who}: numbers is true or false: whether each part's number is printed beside its name. Left out, it is.")


def _check_box_plot(figure, who, langs):
    """A box plot over a number line, from its five numbers."""
    values = figure["box_plot"]
    wrong = (f"{who}: box_plot is its five numbers in order, [least, first quarter, median, third quarter, greatest], "
             f"such as box_plot = [2, 5, 7, 9, 12].")
    if not (isinstance(values, list) and len(values) == 5):
        raise PackError(wrong)
    start, step, on_scale = _check_scale(figure, who)
    numbers = [on_scale(value) for value in values]
    if numbers != sorted(numbers):
        raise PackError(wrong)
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _check_line_plot(figure, who, langs):
    """A line plot: a mark over a number line for every value in the data. An empty list leaves the marks to draw."""
    values = figure["line_plot"]
    if not (isinstance(values, list) and len(values) <= 40):
        raise PackError(f"{who}: line_plot lists its data, up to 40 numbers, each marked over its place on a number "
                        f"line, such as line_plot = [1, 2, 2, 3]. An empty list leaves the marks for the student to draw.")
    start, step, on_scale = _check_scale(figure, who)
    marks = {}
    for value in values:
        number = on_scale(value)
        if ((number - start) / step).denominator != 1:
            raise PackError(f"{who}: the value {value} is not on a tick of the scale. Every value sits on a step of {figure.get('step', 1)}.")
        marks[number] = marks.get(number, 0) + 1
    if marks and max(marks.values()) > 10:
        raise PackError(f"{who}: a line plot has at most 10 marks over one number.")
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _check_plane(figure, who, langs):
    """A plane with two axes, and on it points, segments, lines drawn to its edges, and curves."""
    spans = figure["plane"]
    if not (isinstance(spans, list) and len(spans) == 2 and all(
            isinstance(span, list) and len(span) == 2 and _whole(span[0], -1000, 1000) and _whole(span[1], -1000, 1000)
            and span[0] < span[1] for span in spans)):
        raise PackError(f"{who}: plane is [[x from, x to], [y from, y to]], whole numbers from -1000 to 1000 with the "
                        f"smaller first, such as plane = [[0, 10], [0, 10]] or plane = [[-5, 5], [-5, 5]].")
    steps = figure.get("step", [1, 1])
    if not (isinstance(steps, list) and len(steps) == 2 and all(_whole(step, 1, 1000) for step in steps)):
        raise PackError(f"{who}: step is [x step, y step], what each line of the grid counts along each axis, whole "
                        f"numbers from 1 up, such as step = [1, 5]. Left out, it is [1, 1].")
    for (low, high), step, axis in zip(spans, steps, "xy"):
        if (high - low) % step or (high - low) // step > 20:
            raise PackError(f"{who}: step must cut the plane into whole steps, at most 20 of them along each axis. "
                            f"From {low} to {high} in steps of {step} along {axis} does not.")

    def on_plane(x, y):
        point = _number(x, who, "x"), _number(y, who, "y")
        if not (spans[0][0] <= point[0] <= spans[0][1] and spans[1][0] <= point[1] <= spans[1][1]):
            raise PackError(f"{who}: the point ({x}, {y}) is not on the plane, which runs from {spans[0][0]} to "
                            f"{spans[0][1]} across and from {spans[1][0]} to {spans[1][1]} up.")
        return point
    points = figure.get("points", [])
    if not (isinstance(points, list) and len(points) <= 12 and all(isinstance(point, list) and len(point) in (2, 3) for point in points)):
        raise PackError(f'{who}: points is up to 12 points, and a point is [x, y] or [x, y, name], such as '
                        f'points = [[2, 3, "A"], [-1, 4]].')
    for point in points:
        on_plane(point[0], point[1])
        if len(point) == 3:
            point[2] = _label(point[2], who, "the name of a point", langs)
    for name, most, one in (("segments", 12, "a segment is [x1, y1, x2, y2], between two different points of the plane"),
                            ("lines", 4, "a line is [x1, y1, x2, y2], two different points it passes through, and is "
                                         "drawn on to the edges of the plane")):
        rows = figure.get(name, [])
        wrong = f"{who}: {name} is up to {most}, and {one}, such as {name} = [[0, 0, 4, 3]]."
        if not (isinstance(rows, list) and len(rows) <= most and all(isinstance(row, list) and len(row) == 4 for row in rows)):
            raise PackError(wrong)
        for row in rows:
            if on_plane(row[0], row[1]) == on_plane(row[2], row[3]):
                raise PackError(wrong)
    curves = figure.get("curves", [])
    if not (isinstance(curves, list) and len(curves) <= 3 and all(isinstance(curve, dict) for curve in curves)):
        raise PackError(f"{who}: curves is up to 3 curves, each {{ poly = [...] }} or {{ through = [...] }}.")
    for curve in curves:
        if set(curve) not in ({"poly"}, {"through"}):
            raise PackError(f"{who}: a curve is {{ poly = [...] }} or {{ through = [...] }}: the numbers of a "
                            f"polynomial, or the points it passes through.")
        if "poly" in curve:
            if not (isinstance(curve["poly"], list) and 2 <= len(curve["poly"]) <= 5):
                raise PackError(f"{who}: poly lists 2 to 5 numbers, the constant first: poly = [-4, 0, 1] is "
                                f"y = -4 + 0x + 1x², and poly = [1, 2] is y = 1 + 2x.")
            for value in curve["poly"]:
                _number(value, who, "a number of a polynomial")
        else:
            through = curve["through"]
            if not (isinstance(through, list) and 2 <= len(through) <= 60 and all(isinstance(point, list) and len(point) == 2 for point in through)):
                raise PackError(f"{who}: through lists 2 to 60 points, [x, y] each, joined in turn by straight pieces, "
                                f"such as through = [[-4, 4], [0, 0], [4, 4]].")
            for point in through:
                on_plane(point[0], point[1])
    _check_axes(figure, who, langs, 'axes names the two axes, [across, up], such as axes = ["Hours", "Miles"]. '
                                    'Left out, they are x and y.', 16)


def _check_number_chart(figure, who, langs):
    """A chart of the whole numbers from one to another, in rows: a hundred chart."""
    ends = figure["number_chart"]
    if not (isinstance(ends, list) and len(ends) == 2 and _whole(ends[0], 0, 1000) and _whole(ends[1], 0, 1000) and ends[0] < ends[1]):
        raise PackError(f"{who}: number_chart is [from, to], the first and the last whole number on it, from 0 to "
                        f"1000, such as number_chart = [1, 100].")
    if ends[1] - ends[0] + 1 > 120:
        raise PackError(f"{who}: a chart of numbers holds at most 120 numbers. From {ends[0]} to {ends[1]} is {ends[1] - ends[0] + 1}.")
    if not _whole(figure.get("across", 10), 2, 12):
        raise PackError(f"{who}: across is how many numbers go in a row, a whole number from 2 to 12. Left out, it is 10.")
    for name, what in (("missing", "left out for the student to write"), ("shade", "shaded")):
        listed = figure.get(name, [])
        if not (isinstance(listed, list) and all(_whole(number, ends[0], ends[1]) for number in listed) and len(set(listed)) == len(listed)):
            raise PackError(f"{who}: {name} lists numbers of the chart, each once, to be {what}, such as {name} = [34, 57].")


_PICTURE_CHECKS = {"box": _check_box, "shape": _check_shape, "line": _check_line, "strip": _check_strip,
                   "shaded": _check_shaded, "table": _check_table, "objects": _check_objects, "ten_frame": _check_ten_frame,
                   "blocks": _check_blocks, "bond": _check_bond, "tally": _check_tally, "pictograph": _check_pictograph,
                   "clock": _check_clock, "money": _check_money, "ruler": _check_ruler, "five_frame": _check_five_frame,
                   "card": _check_card, "path": _check_path, "pick": _check_pick, "match": _check_match, "pattern": _check_pattern,
                   "scene": _check_scene, "spinner": _check_spinner, "bar_graph": _check_bar_graph,
                   "line_plot": _check_line_plot, "plane": _check_plane, "number_chart": _check_number_chart,
                   "circle_graph": _check_circle_graph, "box_plot": _check_box_plot,
                   "protractor": _check_protractor, "solid": _check_solid}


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


def _check_theme(theme, base_dir=None):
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
        if "banner" in theme:
            theme["banner"] = _resolve_image(theme["banner"], base_dir, "The theme's banner", IMAGE_BANNER_MAX_BYTES)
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
# One that only a pre-K sheet prints, and one that only a young sheet with a line for the adult prints.
WORDS_PRE_K = ("preK",)
WORDS_YOUNG = ("forAdult",)
# And one that only a pack citing a standard from outside Florida's benchmarks prints, above those standards on the key.
WORDS_STANDARD = ("standards",)
# The headings of an activity card, for a pack that has one, and of a page to print, for a pack that has one.
WORDS_ACTIVITY = ("activity", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes")
WORDS_MATERIAL = ("materials", "cutOut")
# How long a direction on a young sheet can be. An adult reads it aloud once, to a child who is looking at the picture.
SAY = 80
_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would silently become
# a form feed followed by "rac". Any of these in a pack's text means LaTeX was written in the wrong kind of string.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class PackError(Exception):
    """Something in the pack file itself is wrong."""


def is_young(pack):
    """Whether a pack asks for the sheet for young children, who do not read yet: sheet = "young"."""
    return pack.get("sheet") == "young"


def is_pre_k(grade):
    """Whether a pack's grade is pre-K, content for four-year-olds: written "PK"."""
    return str(grade).strip().upper() == "PK"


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
        if not _DATA_IMAGE.match(value):
            yield where, value
    elif isinstance(value, dict):
        for key, inner in value.items():
            yield from _strings(inner, f"{where}.{key}")
    elif isinstance(value, list):
        for index, inner in enumerate(value):
            yield from _strings(inner, f"{where}[{index}]")


def _large_numbers(value, where):
    """Every whole number in a value that is too large to reach the page exactly, with where it is."""
    if isinstance(value, bool):
        return
    if isinstance(value, int):
        if abs(value) > EXACT_MOST:
            yield where, value
    elif isinstance(value, dict):
        for key, inner in value.items():
            yield from _large_numbers(inner, f"{where}.{key}")
    elif isinstance(value, list):
        for index, inner in enumerate(value):
            yield from _large_numbers(inner, f"{where}[{index}]")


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
    needed += WORDS_PRE_K if is_pre_k(pack.get("grade")) else ()
    needed += WORDS_YOUNG if is_young(pack) and pack.get("for_adult") else ()
    needed += WORDS_STANDARD if pack.get("standard") else ()
    needed += WORDS_ACTIVITY if pack.get("activity") else ()
    needed += WORDS_MATERIAL if pack.get("material") else ()
    for code in langs:
        given = words.get(code, {})
        unknown = sorted(set(given) - set(WORDS + WORDS_OPEN + WORDS_KINDERGARTEN + WORDS_PRE_K + WORDS_YOUNG + WORDS_STANDARD + WORDS_ACTIVITY + WORDS_MATERIAL))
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
        if pack.get("activity") and "{}" not in given["minutes"]:
            raise PackError(f"[words.{code}] minutes needs {{}} where the number goes, such as \"About {{}} minutes\".")
    _check_number_words(pack.get("number_words"), langs)
    return langs


def _check_number_words(tables, langs):
    """The words for numbers in a language the kit does not read numbers in: [number_words.pt] with "três" = 3. The
    answer checks read them in a problem's text, so a number written as a word counts as stated."""
    if tables is None:
        return
    if not isinstance(tables, dict) or not tables:
        raise PackError('number_words is a table per language of the words for numbers: [number_words.pt] with "três" = 3.')
    for code, table in tables.items():
        if code not in langs:
            raise PackError(f"[number_words.{code}] is for a language this pack is not in. langs is {', '.join(langs)}.")
        if code in BUILT_IN:
            raise PackError(f"The kit reads number words in {code} itself. [number_words] is for another language.")
        if not isinstance(table, dict) or not table:
            raise PackError(f'[number_words.{code}] lists a word in quotes and its number on each line, such as "três" = 3.')
        for word, value in table.items():
            if not re.fullmatch(r"[^\W\d_]+(?:[ -][^\W\d_]+)*", word):
                raise PackError(f"[number_words.{code}] has {word!r}, which is not a word. Write the word for a number, "
                                f'or the several words of one: "vinte e cinco" = 25.')
            if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= EXACT_MOST:
                raise PackError(f'[number_words.{code}] {word} needs a whole number, such as "três" = 3.')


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


# The numbers a problem gives, by name, and the values its check keeps for the steps of its solution.
GIVEN_MOST = 12
GIVEN_LIST_MOST = 60   # how many values one given can list, as a set of data does
_NAME = re.compile(r"^[a-z][a-z0-9_]{0,23}$")
_PLACE = re.compile(r"\{(given|kept)\.([a-z][a-z0-9_]*)\}")
_KEEPS = re.compile(r"""\bkeep\(\s*["']([a-z][a-z0-9_]*)["']""")
# The parts of a problem that are text for the page: each can print a given. A value a check kept can be printed where
# a solution is worked, and a problem states its givens in its text or in a solution it shows on the sheet.
WRITTEN = ("text", "work", "hints", "solution", "steps", "key_steps", "look_for")
KEPT_IN = ("hints", "solution", "steps", "key_steps")
STATED_IN = ("text", "steps")


def _lines_of(table):
    """Every line in a table of text by language, {en: "..."} or {en: ["...", "..."]}, with its language."""
    for language, lines in (table.items() if isinstance(table, dict) else ()):
        for line in (lines if isinstance(lines, list) else [lines]):
            if isinstance(line, str):
                yield language, line


def _given_text(value):
    """A given as the page writes it among words: a list with commas between its values."""
    return ", ".join(str(one) for one in value) if isinstance(value, list) else str(value)


def _filled(text, given):
    """A line with each given written in, as the page prints it, for measuring how long it is."""
    return _PLACE.sub(lambda place: _given_text(given.get(place[2], place[0])) if place[1] == "given" else place[0], text)


def _check_given(problem, who, langs, written=WRITTEN, kept_in=KEPT_IN, stated_in=STATED_IN):
    """The numbers a problem gives, by name. Its text prints each one at {given.name} and its check reads given.name,
    so the words and the code cannot give different numbers. And every {given.name} and {kept.name} it writes names
    something: a given, or a value its check keeps with keep("name", value)."""
    given = problem.get("given", {})
    said = (f'{who}: given is the numbers the problem gives, by name, at most {GIVEN_MOST}: [problem.given] with lines '
            f'such as eggs = 9 and flour = "2 1/2". A name is small letters, digits and _, starting with a letter. '
            f'A value is a whole number, or in quotes a fraction, a mixed number, a decimal or a word, or a list of up '
            f'to {GIVEN_LIST_MOST} of these, as a set of data is: times = [9, 72, 105].')
    if not isinstance(given, dict) or len(given) > GIVEN_MOST or ("given" in problem and not given):
        raise PackError(said)
    for name, value in given.items():
        if not _NAME.match(name):
            raise PackError(said)
        if isinstance(value, list) and not 1 <= len(value) <= GIVEN_LIST_MOST:
            raise PackError(said)
        for one in (value if isinstance(value, list) else [value]):
            if isinstance(one, bool) or not isinstance(one, (int, float, str)):
                raise PackError(said)
            if isinstance(one, float) and isinstance(value, list):
                raise PackError(f'{who}: write {one} in the given {name} in quotes, "{one}", so it is read exactly.')
            if isinstance(one, float):
                raise PackError(f'{who}: write the given {name} in quotes, {name} = "{one}", so it is read exactly.')
            if isinstance(one, str) and not (one.strip() and len(one) <= 40 and not re.search(r"[{}\\]", one)):
                raise PackError(said)
    check = problem.get("check")
    kept = set(_KEEPS.findall(check)) if isinstance(check, str) else set()
    for field in written:
        for language, line in _lines_of(problem.get(field)):
            if re.search(r"\{\s*(given|kept)\b", _PLACE.sub("", line)):
                raise PackError(f"{who}: its {field} has a place that is not written as one. Write {{given.name}} for a "
                                f"number the problem gives and {{kept.name}} for a value its check kept, with nothing "
                                f"else between the braces.")
            for kind, name in _PLACE.findall(line):
                if kind == "given" and name not in given:
                    raise PackError(f"{who}: its {field} writes {{given.{name}}}, and its given has no {name}.")
                if kind == "kept" and field not in kept_in:
                    raise PackError(f"{who}: its {field} writes {{kept.{name}}}. A value a check kept is printed in the "
                                    f"steps of a solution or in a hint, and not in what the student is asked.")
                if kind == "kept" and name not in kept:
                    raise PackError(f'{who}: its {field} writes {{kept.{name}}}, and its check keeps no value by that '
                                    f'name. In check, write keep("{name}", value).')
    for where in ("figure", "key_figure"):
        for _, text in _strings(problem.get(where), ""):
            if re.search(r"\{\s*(given|kept)\b", _PLACE.sub("", text)):
                raise PackError(f"{who}: its {where} has a place that is not written as one. Write {{given.name}} for a "
                                f"number the problem gives and {{kept.name}} for a value its check kept, with nothing "
                                f"else between the braces.")
    pictured = [text for _, text in _strings(problem.get("figure"), "")]
    for name in given:
        for language in langs:
            stated = [line for field in stated_in for code, line in _lines_of(problem.get(field)) if code == language]
            if not any(f"{{given.{name}}}" in line for line in stated + pictured):
                raise PackError(f"{who}: its given {name} is not printed in its text in {language}, nor in its picture. "
                                f"A given is a number the problem states: write {{given.{name}}} where the number goes, "
                                f"so the text and the check read the same one. A fact the problem does not state stays "
                                f"out of given, and the check writes it as known(60).")
    return given


def _given_as_label(value):
    """A given as a picture's label prints it: a whole number has its commas from ten thousand, as it has in the text."""
    if isinstance(value, list):
        return ", ".join(_given_as_label(one) for one in value)
    return f"{value:,}" if isinstance(value, int) and abs(value) >= 10000 else str(value)


def _given_in(value, given, who, kept=None):
    """A copy of a picture with the problem's given numbers written in, so the picture, the text and the check all
    read the same ones. A setting that is "{given.name}" alone becomes that number itself, and the picture is drawn
    from it: a bar that tall, a point there. Inside a label the number is written among the words: "{given.long} cm".
    kept: the names the check keeps, for a key's picture, where {kept.name} stays for the page to fill in once the
    checks have run; None for a worksheet's picture, where no kept value belongs."""
    if isinstance(value, dict):
        return {key: _given_in(inner, given, who, kept) for key, inner in value.items()}
    if isinstance(value, list):
        return [_given_in(inner, given, who, kept) for inner in value]
    if not isinstance(value, str) or "{" not in value or _DATA_IMAGE.match(value):
        return value
    where = "figure" if kept is None else "key_figure"
    for kind, name in _PLACE.findall(value):
        if kind == "given" and name not in given:
            raise PackError(f"{who}: its {where} writes {{given.{name}}}, and its given has no {name}.")
        if kind == "kept" and kept is None:
            raise PackError(f"{who}: its figure writes {{kept.{name}}}. A value a check kept is printed on the key: "
                            f"write it in key_figure.")
        if kind == "kept" and name not in kept:
            raise PackError(f'{who}: its key_figure writes {{kept.{name}}}, and its check keeps no value by that name. '
                            f'In check, write keep("{name}", value).')
    alone = re.fullmatch(r"\{given\.([a-z][a-z0-9_]*)\}", value)
    if alone:
        return given[alone[1]]
    return _PLACE.sub(lambda place: _given_as_label(given[place[2]]) if place[1] == "given" else place[0], value)


def _write_given(problem, given, who):
    """Write a problem's given numbers into its two pictures, before either is checked or drawn."""
    check = problem.get("check")
    kept = set(_KEEPS.findall(check)) if isinstance(check, str) else set()
    for name in ("figure", "key_figure"):
        if name in problem:
            problem[name] = _given_in(problem[name], given, who, kept if name == "key_figure" else None)


def _answer_in(figure, answer):
    """A copy of a picture with the answer wherever the picture has "{}" alone: a whole number as a number, anything
    else as the pack wrote it."""
    if figure == "{}":
        whole = re.fullmatch(r"-?(\d{1,3}(,\d{3})+|\d+)", answer.strip())   # 12 and 34,206
        return int(answer.replace(",", "")) if whole else answer
    if isinstance(figure, dict):
        # A clock's hands show a time whichever half of the day it is in: 1:10 p.m. is drawn as 1:10.
        half = re.fullmatch(r"(\d{1,2}:\d{2})\s*[AaPp]\.?\s?[Mm]\.?", answer.strip())
        if figure.get("clock") == "{}" and half:
            return {**figure, "clock": half[1]}
        return {key: _answer_in(value, answer) for key, value in figure.items()}
    if isinstance(figure, list):
        return [_answer_in(value, answer) for value in figure]
    return figure


def _check_key_figure(problem, who, langs):
    """The picture on the key: how the finished work looks. "{}" in it is the checked answer. Where the picture takes a
    label the page writes the answer there, marked. Where it takes a number, such as how tall a bar is or how many
    counters there are, the answer is that number: it is written in here, and the page, which shows nothing until
    the answer has checked, draws the picture from it. So the key's picture cannot disagree with the key's answer."""
    key = problem.get("key_figure")
    if key is None or problem.get("open") or not any(text == "{}" for _, text in _strings(key, "")):
        try:
            _check_figure(key, who, langs)
        except PackError as error:
            if not any(_PLACE.fullmatch(text) for _, text in _strings(key, "")):
                raise
            raise PackError(f'{error} A value a check kept can be written in a label of the key\'s picture. Where the '
                            f'picture takes a number, write the number, or "{{}}" for the answer.') from None
        return
    try:
        _check_figure(copy.deepcopy(key), who, langs)
    except PackError:
        filled = _answer_in(key, problem["answer"])
        try:
            _check_figure(filled, who, langs)
        except PackError as error:
            raise PackError(f'{error} That is with the answer, {problem["answer"]}, drawn where it has "{{}}".') from None
        problem["key_figure"] = filled
        return
    _check_figure(key, who, langs)


def _check_drawn_by_hand(figure, problem, who):
    """A key's picture that differs from the worksheet's in one place, or has one thing more, where the answer has
    been typed in by hand, is asked to say "{}" there instead: then the page draws the answer the checks confirmed,
    and no other."""
    changed = []

    def compare(sheet, key):
        if isinstance(sheet, dict) and isinstance(key, dict) and set(sheet) == set(key):
            for name in sheet:
                compare(sheet[name], key[name])
        elif isinstance(sheet, list) and isinstance(key, list) and len(sheet) == len(key):
            for one, other in zip(sheet, key):
                compare(one, other)
        elif isinstance(sheet, list) and isinstance(key, list) and len(key) == len(sheet) + 1:
            at = next((i for i, one in enumerate(sheet) if one != key[i]), len(sheet))
            changed.extend([(None, key[at])] if sheet[at:] == key[at + 1:] else [(None, None)] * 2)
        elif sheet != key:
            changed.append((sheet, key))

    if not (isinstance(figure, dict) and isinstance(problem.get("key_figure"), dict)):
        return
    compare(figure, problem["key_figure"])
    if len(changed) != 1 or type(changed[0][1]) not in (int, str) or str(changed[0][1]).strip() != problem["answer"].strip():
        return
    there = f"where the picture on the worksheet has {changed[0][0]!r}" if changed[0][0] is not None else "added to the picture on the worksheet"
    raise PackError(f'{who}: its key_figure has {changed[0][1]!r} {there}, and that is the answer, typed in by hand. '
                    f'Write "{{}}" there, and the key draws the answer the checks confirmed, so the picture cannot '
                    f'disagree with it.')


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
    for line in unknown_fields(example, EXAMPLE_FIELDS, "The worked example"):
        raise PackError(line)
    for key in ("answer", "check"):
        if key not in example:
            raise PackError(f"The worked example has no {key}.")
    if isinstance(example["answer"], float):
        raise PackError(f"The worked example: write the answer in quotes, \"{example['answer']}\", so it is read exactly.")
    example["answer"] = str(example["answer"])
    if "show_as" in example and example["show_as"] not in SHOW_AS:
        raise PackError(f"The worked example has show_as {example['show_as']!r}. Use one of: {', '.join(SHOW_AS)}.")
    # Its steps are its solution, so a value its check kept can be printed in them; its text states its givens.
    given = _check_given(example, "The worked example", langs, written=("text", "steps"), kept_in=("steps",), stated_in=("text",))
    _write_given(example, given, "The worked example")
    _check_figure(example.get("figure"), "The worked example", langs)
    _check_not_marked(example.get("figure"), "The worked example")
    for language in langs:
        if not example["text"].get(language):
            raise PackError(f"The worked example has no text in {language}.")
        if not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"The worked example needs two to five steps in {language}.")


def _check_choices(problem, who):
    """The choices under an activity on a young sheet: the child circles one, and the key circles the checked answer."""
    choices = problem["choices"]
    if problem.get("open"):
        raise PackError(f"{who} is open, so it has no answer to choose: take out choices.")
    if problem.get("key_figure") or _answered_on(problem.get("figure")):
        raise PackError(f"{who} is answered on its picture, so it takes no choices.")
    if not (isinstance(choices, list) and 2 <= len(choices) <= 4):
        raise PackError(f"{who}: choices is two to four things to choose from, such as choices = [3, 4, 5]. The child circles one.")
    for choice in choices:
        if isinstance(choice, str):
            _check_thing(choice, who)
        elif not _whole(choice, 0, 100):
            raise PackError(f'{who}: a choice is a whole number from 0 to 100 or a thing by name, such as "red circle".')
    if [str(choice) for choice in choices].count(problem["answer"]) != 1:
        raise PackError(f"{who}: one of its choices is its answer, {problem['answer']}, and only one. The key circles it.")


def _check_young(pack, langs):
    """What only a young sheet has, and what it leaves out: no worked example, and a line for the adult at its foot."""
    if pack.get("example") not in (None, False):
        raise PackError("A young sheet has no worked example: take out [example]. An adult shows the child what to do.")
    if "for_adult" in pack:
        lines = pack["for_adult"]
        for language in langs:
            if not (isinstance(lines, dict) and isinstance(lines.get(language), str) and lines[language].strip()):
                raise PackError(f"for_adult needs its line in {language}: what the sheet practises and how to use it, "
                                f"for the adult who reads the directions aloud.")


def _texts(table, name, who, langs, what):
    """One line of text in each of the pack's languages."""
    for language in langs:
        if not (isinstance(table, dict) and isinstance(table.get(language), str) and table[language].strip()):
            raise PackError(f"{who} needs {name} in {language}: {what}.")


MATERIAL = ("pieces", "across", "copies", "cut", "title", "note")
ACTIVITY = ("title", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes")


def _check_materials(pack, langs):
    """Pages to print and use with the hands: cards to cut out, or a board or a mat to use whole. Each is a set of
    pieces, drawn with the same pictures a problem uses."""
    materials = pack.get("material")
    if materials is None:
        return
    if not (isinstance(materials, list) and 1 <= len(materials) <= 6 and all(isinstance(material, dict) for material in materials)):
        raise PackError("material is a page to print, given as a [[material]] table with pieces and a title; a pack has at most 6.")
    for number, material in enumerate(materials, 1):
        who = f"Material {number}"
        if set(material) - set(MATERIAL):
            raise PackError(f"{who} takes {_listed(MATERIAL)} only.")
        pieces = material.get("pieces")
        said = (f'{who}: a piece is a thing by name, such as "blue fish"; a whole number from 0 to 100, printed as a '
                f'numeral; a word, as {{ label = "three" }}; or a picture, one of: {", ".join(PIECES)}, such as {{ card = 3 }}.')
        if not (isinstance(pieces, list) and 1 <= len(pieces) <= 48):
            raise PackError(f"{who}: pieces lists 1 to 48 things to print, in rows. {said.split(': ', 1)[1]}")
        for place, piece in enumerate(pieces, 1):
            where = f"{who}, piece {place}"
            if isinstance(piece, str):
                _check_thing(piece, where)
            elif isinstance(piece, dict) and set(piece) == {"label"}:
                piece["label"] = _label(piece["label"], where, "label", langs, 24)
            elif isinstance(piece, dict) and any(kind in piece for kind in PIECES) and not any(kind in piece for kind in PICTURES if kind not in PIECES):
                if "mark" in piece or "any" in piece:
                    raise PackError(f"{where}: a piece is not marked: nobody answers on it. Take mark and any out of it.")
                _check_figure(piece, where, langs)
            elif not _whole(piece, 0, 100):
                raise PackError(said)
        if not _whole(material.get("across", 3), 1, 6):
            raise PackError(f"{who}: across is how many pieces go in a row, a whole number from 1 to 6. Left out, it is 3.")
        if not _whole(material.get("copies", 1), 1, 6):
            raise PackError(f"{who}: copies is how many times to print the set, a whole number from 1 to 6. Left out, it is 1.")
        if len(pieces) * material.get("copies", 1) > 96:
            raise PackError(f"{who} prints {len(pieces) * material['copies']} pieces, which is more than 96 pieces. Print fewer copies, or split it in two.")
        if not isinstance(material.get("cut", True), bool):
            raise PackError(f"{who}: cut is true or false: whether the pieces are cut apart along dashed lines. "
                            f"Left out, it is true. A board or a mat to use whole says cut = false.")
        _texts(material.get("title"), "a title", who, langs, "what these pieces are, such as \"Number cards\"")
        if "note" in material:
            _texts(material["note"], "its note", who, langs, "one line for the adult, such as how to print or what to add")


def _check_activities(pack, langs):
    """Things to do with the hands that an adult leads, each on a card for that adult: what it practises, what to
    gather, what to do, and what to watch for. No program checks one."""
    activities = pack.get("activity")
    if activities is None:
        return
    if not (isinstance(activities, list) and 1 <= len(activities) <= 6 and all(isinstance(activity, dict) for activity in activities)):
        raise PackError("activity is a card for the adult who leads it, given as an [[activity]] table with title, goal, "
                        "need and how; a pack has at most 6.")
    for number, activity in enumerate(activities, 1):
        who = f"Activity {number}"
        if set(activity) - set(ACTIVITY):
            raise PackError(f"{who} takes {_listed(ACTIVITY)} only.")
        _texts(activity.get("title"), "a title", who, langs, "a short name for the activity")
        _texts(activity.get("goal"), "a goal", who, langs, "one sentence saying what the children practise")
        for name, needed, what in (("need", True, "what to gather"), ("how", True, "what to do, step by step"),
                                   ("ask", False, "questions to ask, word for word")):
            if not needed and name not in activity:
                continue
            for language in langs:
                lines = activity.get(name, {}).get(language) if isinstance(activity.get(name), dict) else None
                if not (isinstance(lines, list) and 1 <= len(lines) <= 8 and all(isinstance(line, str) and line.strip() for line in lines)):
                    raise PackError(f"{who} needs {name} in {language}: {what}, as a list of at most 8 lines.")
        for name, what in (("watch", "what to look and listen for"), ("easier", "how to make it easier"), ("harder", "how to make it harder")):
            if name in activity:
                _texts(activity[name], name, who, langs, what)
        if not _whole(activity.get("minutes", 10), 1, 60):
            raise PackError(f"{who}: minutes is about how long it takes, a whole number from 1 to 60.")


def check(pack, name="pack", base_dir=None):
    """Raise PackError with a reason when the pack is not usable. Return the pack, with answers as text."""
    for line in unknown_fields(pack, PACK_FIELDS, name):
        raise PackError(line)
    for where, number in _large_numbers(pack, name):
        raise PackError(f'{where} is {number}, a whole number too large to reach the page exactly: past '
                        f'{EXACT_MOST:,} a bare number loses its last digits on the way. Write it in quotes, '
                        f'"{number}". A check reads a number in quotes exactly with F, as in F(given.name).')
    langs = _check_langs(pack)
    global _own, _no_outline
    _own, _no_outline = _check_things(pack, base_dir)
    if pack.get("sheet", "young") != "young":
        raise PackError('sheet is "young", for children who do not read yet, or it is left out for the sheet with a '
                        'grid to work in.')
    young = is_young(pack)
    if "for_adult" in pack and not young:
        raise PackError('for_adult is the line at the foot of a young sheet (sheet = "young"). This pack\'s focus is '
                        'what its key tells the teacher.')
    problems = pack.get("problem")
    # A pack is a worksheet, things to do with the hands, pages to print and cut out, or any of them together.
    if not problems and not pack.get("activity") and not pack.get("material"):
        raise PackError(f"{name} has nothing in it: no problems, no activity and no material.")
    if not problems and "problem" in pack:
        raise PackError("problem is given as [[problem]] tables. Leave it out of a pack that has no worksheet.")
    problems = problems or []
    _check_activities(pack, langs)
    _check_materials(pack, langs)
    for where, text in _strings(pack, name):
        if _CONTROL.search(text):
            raise PackError(f"{where} contains a control character. LaTeX such as \\frac must be written in single quotes "
                            f"('...') or triple single quotes ('''...'''), where a backslash stays a backslash.")
    stops = sorted({finding.kind for finding in privacy_scan.scan("\n".join(text for _, text in _strings(pack, name))) if finding.stop})
    if stops:
        raise PackError(f"{name} has something that could identify a student or family ({', '.join(stops)}). Take it out.")
    seen = set()
    for number, problem in enumerate(problems, 1):
        # An open problem asks for an explanation, a drawing or an example. No program can work its answer out,
        # so it states none: the key prints what to look for, and the teacher reads the response.
        for line in unknown_fields(problem, PROBLEM_FIELDS, f"Problem {problem.get('id', number)}"):
            raise PackError(line)
        is_open = problem.get("open", False)
        if not isinstance(is_open, bool):
            raise PackError(f"Problem {number}: open is true or false.")
        for key in ("id", "level") if is_open else ("id", "level", "answer", "check"):
            if key not in problem and not (key == "level" and young):
                raise PackError(f"Problem {number} has no {key}.")
        pid = problem["id"]
        if "choices" in problem and not young:
            raise PackError(f'Problem {pid}: choices is for a young sheet (sheet = "young"), where the child circles one.')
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
            # A young sheet's key shows the page finished, so a solution in steps is there only if the pack wants one.
            if not young or "solution" in problem:
                _check_solution(problem.get("solution"), langs, f"Problem {pid}")
        if young:
            for key, why in (("work", "prints no work line"), ("steps", "shows no solution to study"), ("key_steps", "shows no solution to study")):
                if key in problem:
                    raise PackError(f"Problem {pid}: a young sheet {why}: take out {key}.")
            if not is_open and not problem.get("figure"):
                raise PackError(f"Problem {pid} needs a picture: a young sheet shows what it asks about.")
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
        if "level" in problem and problem["level"] not in LEVELS:
            raise PackError(f"Problem {pid} has level {problem['level']!r}. Use one of: {', '.join(LEVELS)}.")
        if pid in seen:
            raise PackError(f"Two problems share the id {pid}.")
        seen.add(pid)
        # A young sheet prints no level and its activities are not sorted into forms, so a pack for one may leave both out.
        if "form" not in problem and not young:
            raise PackError(f"Problem {pid} has no form. Give one of: {', '.join(FORMS)}.")
        if "form" in problem and problem["form"] not in FORMS:
            raise PackError(f"Problem {pid} has form {problem['form']!r}. Use one of: {', '.join(FORMS)}.")
        if "show_as" in problem and problem["show_as"] not in SHOW_AS:
            raise PackError(f"Problem {pid} has show_as {problem['show_as']!r}. Use one of: {', '.join(SHOW_AS)}.")
        given = _check_given(problem, f"Problem {pid}", langs)
        _write_given(problem, given, f"Problem {pid}")
        if "trap" in problem and not (isinstance(problem["trap"], str) and problem["trap"].strip()):
            raise PackError(f"Problem {pid}: trap is code that works out the answer the gap gives, such as 'return F(3 + 4, 5 + 5);'.")
        for language in langs:
            if not problem.get("text", {}).get(language):
                raise PackError(f"Problem {pid} has no text in {language}.")
            if young:
                if len(_filled(problem["text"][language], given)) > SAY:
                    raise PackError(f"Problem {pid}: a direction on a young sheet is read aloud once, so it is short: "
                                    f"at most {SAY} characters in {language}.")
                if "hints" in problem and not 1 <= len(problem["hints"].get(language, [])) <= 3:
                    raise PackError(f"Problem {pid} takes at most three hints in {language}: things to say if the child is stuck.")
            elif len(problem.get("hints", {}).get(language, [])) != 3:
                raise PackError(f"Problem {pid} needs three hints in {language}.")
        as_written = copy.deepcopy(problem.get("figure"))   # checking a picture can tidy its labels
        _check_figure(problem.get("figure"), f"Problem {pid}", langs)
        _check_not_marked(problem.get("figure"), f"Problem {pid}")
        # The picture on the key: how the finished work looks. {} in it is the checked answer.
        if not is_open:
            _check_drawn_by_hand(as_written, problem, f"Problem {pid}")   # before the answer is drawn in
        _check_key_figure(problem, f"Problem {pid}, key_figure", langs)
        if is_open and _marked(problem.get("key_figure")):
            raise PackError(f"Problem {pid} is open, so it has no checked answer for the key to print at {{}}. "
                            f"Write the labels of its key_figure out.")
        if not is_open:
            _check_marks(problem, f"Problem {pid}")
        if "choices" in problem:
            _check_choices(problem, f"Problem {pid}")
        work = problem.get("work", {})
        for language in () if young else langs:
            if not isinstance(work.get(language), str) or not work[language].strip():
                raise PackError(f"Problem {pid} needs a work line in {language}: what work to show, such as \"Make a ratio table.\"")
    if young:
        _check_young(pack, langs)
    elif problems:
        _check_mix(pack, problems)
        _check_example(pack.get("example"), langs)
        example = pack.get("example")
        if isinstance(example, dict):
            # The two are compared as the page prints them: each with its own givens written in. An example worded
            # like a problem is what a worked example is for, so long as its numbers or its picture are its own.
            shown = example.get("given") if isinstance(example.get("given"), dict) else {}
            for problem in problems:
                given = problem.get("given") if isinstance(problem.get("given"), dict) else {}
                if "figure" in example and "figure" in problem and \
                        _given_in(example["figure"], shown, "The worked example") != _given_in(problem["figure"], given, f"Problem {problem['id']}"):
                    continue
                for language in langs:
                    if _filled(problem["text"][language], given).strip() == _filled(example["text"][language], shown).strip():
                        raise PackError(f"Problem {problem['id']} has the same text as the worked example in {language}. "
                                        f"Give the worked example its own numbers.")
    elif "example" in pack:
        raise PackError("A worked example goes with a worksheet, and this pack has no problems: take out [example].")
    known = _known_benchmarks()
    unknown = [code for code in pack.get("benchmarks", []) if known is not None and code not in known]
    if unknown:
        raise PackError(f"Not a Florida B.E.S.T. math benchmark from kindergarten to high school: {', '.join(unknown)}. "
                        f"{OTHER_STANDARDS}")
    for line in check_standards(pack.get("standard")):
        raise PackError(line)
    _check_theme(pack.get("theme"), base_dir)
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
    return check(pack, Path(path).name, base_dir=Path(path).resolve().parent)


def schema():
    """Return the live pack schema derived directly from the validator's constants."""
    return {
        "levels": list(LEVELS),
        "forms": list(FORMS),
        "show_as": list(SHOW_AS),
        "check_names": list(CHECK_NAMES),
        "pack_fields": list(PACK_FIELDS),
        "problem_fields": list(PROBLEM_FIELDS),
        "example_fields": list(EXAMPLE_FIELDS),
        "places": {"{}": "the checked answer: in the last step of a solution, and in key_figure as a label or as a number",
                   "{given.NAME}": "a number from [problem.given], in " + ", ".join(WRITTEN) + ", and in figure and key_figure",
                   "{kept.NAME}": 'a value the check kept with keep("NAME", value), in ' + ", ".join(KEPT_IN) + ", and in a label of key_figure"},
        "given_most": GIVEN_MOST,
        "themes": list(THEMES),
        "theme_settings": list(THEME_SETTINGS),
        "thing_fields": list(THING_SETTINGS),
        "strips": list(STRIPS),
        "pictures": {kind: list(settings) for kind, settings in PICTURES.items()},
        "solids": {kind: list(settings) for kind, settings in SOLIDS.items()},
        "scene_parts": {kind: list(settings) for kind, settings in SCENE_PARTS.items()},
        "inside_pick_or_match": list(INSIDE),
        "inside_scene": list(IN_SCENE),
        "material_pieces": list(PIECES),
        "box_fills": list(FILLS),
        "things": list(THINGS),
        "colours": list(COLOURS),
        "sizes": list(SIZES),
        "paints": list(PAINTS),
        "part_styles": list(PART_STYLES),
        "marks": list(WAYS),
        "coins": list(COINS),
        "bills": list(BILLS),
        "ruler_marks": list(MARKS),
        "material_fields": list(MATERIAL),
        "activity_fields": list(ACTIVITY),
        "young_max_text_chars": SAY,
        "built_in_langs": list(BUILT_IN),
        "words": {
            "required": list(WORDS),
            "open": list(WORDS_OPEN),
            "kindergarten": list(WORDS_KINDERGARTEN),
            "pre_k": list(WORDS_PRE_K),
            "young_for_adult": list(WORDS_YOUNG),
            "standard": list(WORDS_STANDARD),
            "activity": list(WORDS_ACTIVITY),
            "material": list(WORDS_MATERIAL),
        },
    }


def main(arguments):
    if arguments == ["--schema"]:
        print(json.dumps(schema(), indent=2, ensure_ascii=False))
        return 0
    as_json = arguments[:1] == ["--json"]
    arguments = arguments[1:] if as_json else arguments
    if len(arguments) != 1:
        print("usage: python3 pack_file.py [--json|--schema] PACK.toml")
        return 2
    try:
        pack = load(arguments[0])
    except (PackError, OSError) as error:
        print(f"PACK NOT READY. {error}")
        return 1
    if as_json:
        print(json.dumps(pack, ensure_ascii=False))
        return 0
    counted = [(len(pack.get("problem", [])), "problem", "problems"), (len(pack.get("activity", [])), "activity card", "activity cards"),
               (len(pack.get("material", [])), "page to print", "pages to print")]
    holds = ", ".join(f"{count} {one if count == 1 else many}" for count, one, many in counted if count)
    print(f"The pack is well formed: {holds}."
          + (" The page checks every answer when it opens." if pack.get("problem") else "")
          + (" No program checks an activity card or a page to print: build the page and look at them."
             if pack.get("activity") or pack.get("material") else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

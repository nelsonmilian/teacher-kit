"""Shared figure constants, helpers, and single-registry dispatch.

One-way dependency: depends only on `shared` (never on `pack_file`).
"""
from __future__ import annotations

import math
import re
import typing
from fractions import Fraction

from shared import ANSWER_PLACE as _ANSWER_PLACE, HEX_COLOR as _HEX, PACK_RULES, PLACE as _PLACE, PackError, listed, strings as _strings, whole


_listed = listed
_whole = whole


# The pictures a problem can carry, and the settings each one takes besides its own. A pack gives the numbers and
# the page draws the picture (web/pages.js draws the box, web/figures.js the rest), so no one draws it by hand.
PICTURES = {"box": ("fill", "unit", "cube", "diagonal", "floor_diagonal", "water", "join"), "shape": ("grid", "sides", "dashed", "open", "curved", "symmetry"), "line": ("step", "labels", "points", "hops", "shade", "unit", "upright", "double", "double_labels", "double_unit", "names", "blank", "double_blank"),
            "strip": (), "shaded": ("as", "across", "unequal"), "table": ("headers",),
            "objects": ("as", "row", "scatter", "crossed", "mark", "any"), "ten_frame": ("frames", "crossed"), "blocks": (), "bond": (),
            "tally": ("title",), "pictograph": ("each", "as", "title"), "clock": ("as",), "money": ("values", "currency"),
            "ruler": ("unit", "marks", "measure", "as", "life_size"),
            "five_frame": (), "card": (), "path": ("missing", "from", "step"), "pick": ("mark", "any", "tall", "long"), "match": ("as",), "pattern": ("ring", "ask"),
            "scene": ("room", "grid", "mark"), "spinner": ("sizes",),
            "bar_graph": ("step", "top", "from", "title", "axes", "joined", "flat", "legend", "unit", "stacked", "share"), "line_plot": ("scale", "step", "title", "names"),
            "plane": ("step", "scale", "points", "segments", "rays", "lines", "curves", "shade", "rectangles", "slope_field", "axes", "cells", "revolve", "slice", "shell"), "number_chart": ("across", "missing", "shade"),
            "circle_graph": ("numbers", "title", "unit"), "box_plot": ("scale", "step", "title", "names", "outliers"),
            "protractor": ("from",),
            "solid": ("radius", "diameter", "height", "slant", "base", "length", "unit", "top", "sides", "triangle", "trapezoid", "flip",
                      "oblique", "water", "cut", "stack", "row", "between", "from", "to", "slice"),
            "line_graph": ("step", "top", "from", "title", "axes", "legend"), "polar": ("step", "spokes", "angles", "points", "curves"),
            "unit_circle": ("coordinates", "triangle", "name"), "normal_curve": ("shade", "labels", "title"),
            "sign_chart": ("at", "name", "from", "to", "signs", "arrows"), "space": ("step", "points", "segments"),
            "geometry": ("to_scale",), "cubes": ("view",),
            "net": ("edges", "edge", "radius", "height", "around", "slant", "base", "sides", "triangle", "length", "unit", "labels"),
            "tiles": ("show", "loose"),
            "histogram": ("edges", "density", "step", "top", "title", "axes"), "stem_leaf": ("leaf", "names", "title"),
            "gantt": ("step", "unit", "critical", "title"),
            "network": ("places", "arrows", "weights", "highlight", "shortest", "as", "critical"), "venn": ("inside", "shade"),
            "chips": ("pairs",), "algebra_tiles": ("as", "inside"), "tree": ("ends",), "factor_tree": ("split", "blank"),
            "mapping": ("names", "arrows"), "machine": ("in", "out", "names"), "circuit": ("inputs", "out", "names"),
            "number_pyramid": ("solved",), "pascal": ("blank", "highlight"),
            "span": ("of", "with"), "fraction_wall": ("shade", "labels"), "area_model": ("as", "products"), "thermometer": ("scale", "step", "marks", "unit"),
            "beaker": ("scale", "step", "marks", "unit"), "dial": ("scale", "step", "marks", "unit", "as"), "balance": ("tilt",), "calendar": ("marked", "start", "title"),
            "dice": (), "domino": (), "fingers": ("hands",), "beads": (),
            "cube_train": ("upright",), "trace": ("times",), "growing": ("align", "labels")}


# The steps of a diagram built from its points, and the settings each takes besides its own. web/core.js reads them.
GEOMETRY_STEPS = {"point": ("at", "from", "far", "turn", "toward", "along", "square", "mid", "part", "foot", "meet", "which", "on", "tangent"),
                  "triangle": ("sides", "side", "angles", "angle", "at", "turn", "flip", "fill", "less", "as"),
                  "regular": ("side", "radius", "at", "turn", "fill", "less", "as"), "polygon": ("at", "fill", "less", "as"),
                  "segment": ("label", "as", "ticks", "arrows"), "ray": ("label", "as"), "line": ("label", "as"),
                  "circle": ("radius", "through", "at", "name", "fill", "less", "as"), "arc": ("through", "wide", "reflex", "as"),
                  "sector": ("reflex", "fill", "less", "as"), "angle": ("label", "arcs", "reflex", "name"), "right": (), "dot": (), "text": ("at",)}


# The solids drawn from their measurements, and the measurements each takes. A box is its own picture.
SOLIDS = {"cylinder": ("radius", "diameter", "height"), "cone": ("radius", "diameter", "height", "slant"),
          "sphere": ("radius", "diameter"), "pyramid": ("base", "height", "slant", "sides"),
          "prism": ("base", "height", "length", "triangle", "trapezoid", "sides"),
          "hemisphere": ("radius", "diameter"), "frustum": ("radius", "diameter", "top", "height", "slant"), "stack": ("stack",), "row": ("row",), "slices": ("between", "from", "to", "slice")}


# What can be added to a solid, and the solids each goes with: turned over, leaning, holding water, cut by a flat sheet.
SOLID_EXTRAS = {"flip": ("cone", "frustum", "hemisphere"), "oblique": ("cylinder", "cone", "pyramid", "prism"),
                "water": ("cylinder", "cone", "frustum", "hemisphere"),
                "cut": ("cylinder", "cone", "sphere", "pyramid", "prism", "hemisphere", "frustum")}


# The solids a slanted cut leaves one shape on, wherever it runs clear of the ends.
SLANTED = ("cylinder", "cone", "frustum", "sphere")


# What a scene can hold besides a small picture, and the settings each takes besides its own: a thing, a label, a
# line, and geometry drawn where the pack says.
SCENE_PARTS = {"thing": ("at", "size", "turn", "tall", "long"), "label": ("at",), "line": ("as",),
               "polygon": ("fill", "as"), "circle": ("at", "fill", "as"), "arc": ("at", "size", "rays", "as"), "dot": ("at",)}


PARTS = tuple(SCENE_PARTS)


# The small pictures that can be set down in a scene.
IN_SCENE = ("objects", "ten_frame", "five_frame", "card", "blocks", "tally", "clock", "money", "shaded", "shape")


# The pictures that can stand inside another, as one of the things to pick from or to match: those, a scene, and
# every graph, chart and diagram, drawn smaller where it would not fit beside another. Not the box, which the sheet
# itself draws, nor the three that are answered on with the answer of the problem.
INSIDE = IN_SCENE + ("scene",) + tuple(kind for kind in PICTURES if kind not in IN_SCENE + ("scene", "pick", "match", "pattern"))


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
          "moon", "cup", "cookie", "crayon", "paperclip")


# Geometric shapes and 3-D solids stay exact mathematical drawings; illustrated real-world things may be given
# custom image stamps (e.g., [things.duck] image = "assets/duck.png") so every character in a book shares one art style.
GEOMETRIC_THINGS = ("circle", "square", "rectangle", "oval", "heart", "triangle", "diamond", "trapezoid", "pentagon",
                    "hexagon", "octagon", "sphere", "cube", "cone", "cylinder")


THINGS_MOST = 24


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


# Per-call custom things defined by a pack's [things.*] tables: names, and image-only ones with no outline to colour in.
class FigureThings(typing.NamedTuple):
    own: tuple[str, ...] = ()
    no_outline: frozenset[str] = frozenset()


_NO_THINGS = FigureThings()


COINS = ("penny", "nickel", "dime", "quarter", "half dollar", "dollar coin")


BILLS = (1, 5, 10, 20, 50, 100)


# The coins and the notes of each money a picture can show. COINS and BILLS are the dollar's.
MONEY = {"dollar": COINS, "euro": ("1c", "2c", "5c", "10c", "20c", "50c", "€1", "€2"), "pound": ("1p", "2p", "5p", "10p", "20p", "50p", "£1", "£2")}


NOTES = {"dollar": BILLS, "euro": (5, 10, 20, 50, 100), "pound": (5, 10, 20, 50)}


# How finely a ruler can be marked, and the units a ruler can be printed at its true size in, with the longest of
# each that fits across a sheet.
MARKS = ("1/2", "1/4", "1/8", "1/16", "1/10")


LIFE_SIZE = {"in": 6, "cm": 15}


# A time a clock shows: 3:30 on a face, 15:30 on a 24-hour clock, or 3:30 with a.m. or p.m.
_TIME = re.compile(r"^(\d{1,2}):([0-5]\d)(?: ?(a\.m\.|p\.m\.))?$")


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


def _drawn(words):
    """A label as a picture draws it, near enough to count its characters: math typed in LaTeX is drawn with its
    signs, so x^{2} is two characters and \\sqrt{3}/2 is four."""
    text = re.sub(r"\\[()]", "", words)
    # From the inside out, so a root inside a fraction is counted as it is drawn: \\frac{\\sqrt{3}}{2} is √3/2.
    before = None
    while before != text:
        before = text
        text = re.sub(r"\\sqrt\{([^{}]*)\}", r"√\1", text)
        text = re.sub(r"\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}", r"\1/\2", text)
    text = re.sub(r"\\[A-Za-z]+ ?", "π", text)
    text = re.sub(r"[\^_]\{([^{}]*)\}", r"\1", text)
    return re.sub(r"[\^_{}]", "", text)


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
    if any(not isinstance(words, str) or len(_drawn(_PLACE.sub("0000", words))) > longest for words in (value.values() if isinstance(value, dict) else [value])):
        raise PackError(f'{who}: {what} is a label of at most {longest} characters, such as "6 cm" or "?".')
    return value


def _labelled(table, name, who, what, langs, longest=12):
    """A setting that is a label written on the picture, where it is given."""
    if name in table:
        table[name] = _label(table[name], who, what, langs, longest)


def _measure(value, who, what):
    """A measure written on a solid: a number above 0, read exactly; or None for "?" and for a letter or a short
    expression in letters, such as "r" or "2x", which is written as it is and drawn at a middling size."""
    if isinstance(value, str) and (value.strip() == "?" or (re.search(r"[A-Za-z]", value) and len(value.strip()) <= 8)):
        return None
    number = _number(value, who, what)
    if not 0 < number <= 10000:
        raise PackError(f'{who}: {what} is a number above 0, up to 10000, "?" for the one the problem asks for, or a letter '
                        f'such as "r".')
    return number


def _asked(values):
    return sum(1 for value in values if isinstance(value, str) and value.strip() == "?")


REGULAR_SHAPES = {"triangle": 3, "equilateral triangle": 3, "square": 4, "pentagon": 5, "hexagon": 6, "heptagon": 7, "octagon": 8, "nonagon": 9,
                  "decagon": 10, "hendecagon": 11, "dodecagon": 12}


# How a whole can be cut into parts to shade: strips, slices, rows and columns, or a shape of equal sides cut from
# its middle, which has that many sides.
SHADED_AS = ("bar", "strips", "circle", "grid", "triangle", "square", "pentagon", "hexagon", "octagon")


_CUT_SIDES = {"triangle": 3, "square": 4, "pentagon": 5, "hexagon": 6, "octagon": 8}


# The steps a scale takes when the pack gives none: the smallest that puts at most ten numbers on it.
STEPS = (1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000)


WEEKDAYS = ("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")


_GAUGES = {"thermometer": ("thermometer", '23, scale = [-10, 40], unit = "°C"'), "beaker": ("measuring jug", '350, scale = [0, 500], unit = "mL"'),
           "dial": ("dial", '"3.5", scale = [0, 10], unit = "kg"')}


def _counts(figure, kind, who, low, high, most, said):
    """One whole number or a list of them, as a list."""
    value = figure[kind]
    groups = value if isinstance(value, list) else [value]
    if not (1 <= len(groups) <= most and all(_whole(n, low, high) for n in groups)):
        raise PackError(f"{who}: {said}")
    return groups


def _check_crossed(figure, who, count, what):
    if "crossed" in figure and not _whole(figure["crossed"], 1, count):
        raise PackError(f"{who}: crossed is how many of the {count} {what} are crossed out, counted from the last one: "
                        f"a whole number from 1 to {count}." if count else
                        f"{who}: crossed crosses {what} out, and this picture has none.")


def _span(value, low, high):
    """Whether a value is a number from low to high, whole or not. True and False are not numbers here."""
    return type(value) in (int, float) and low <= value <= high


def _check_thing(value, who, sized=True, things=_NO_THINGS):
    """as names one thing to draw: the thing, with a colour before it if the pack wants one, and big or small before that."""
    said = (f'{who}: as is what to draw: a thing, with a colour before it if you want one, and big or small before '
            f'that, such as "star", "red apple" or "big blue fish".')
    if not isinstance(value, str) or not value.strip():
        raise PackError(said)
    *before, name = value.split(" ")
    if name not in THINGS + things.own:
        mine = f", and this pack's own: {', '.join(things.own)}" if things.own else ""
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


def _check_rows(figure, who, langs, kind, example, most=6, numbers=1):
    """The named rows of a chart: [[name, number], ...], or with so many numbers to a name."""
    rows = figure[kind]
    if not (isinstance(rows, list) and 2 <= len(rows) <= most and all(isinstance(row, list) and len(row) == numbers + 1 for row in rows)):
        raise PackError(f"{who}: {example}")
    for row in rows:
        row[0] = _label(row[0], who, "the name of a row", langs, 16)
    _labelled(figure, "title", who, "the title", langs, 30)
    return rows


def _check_item(item, who, langs, things=_NO_THINGS):
    """One of the things to pick from or to match: a thing by name, a numeral, or a small picture of its own."""
    said = (f'{who}: a thing to pick or to match is a thing by name, such as "blue fish"; a whole number from 0 to 100, '
            f'printed as a numeral; or a small picture of its own, one of: {", ".join(INSIDE)}, such as '
            f'{{ objects = 3, as = "frog" }}; or something written, {{ label = "three" }}.')
    if isinstance(item, str):
        return _check_thing(item, who, things=things)
    if isinstance(item, dict) and set(item) == {"label"}:
        # A word, a time or anything else written: three, 3:00 or 1/2.
        item["label"] = _label(item["label"], who, "something written to pick or to match", langs, 16)
        if item["label"] == "":
            raise PackError(f'{who}: a thing to pick or to match that is written says something, such as {{ label = "three" }}.')
        return None
    if isinstance(item, dict):
        if not any(kind in item for kind in INSIDE) or any(kind in item for kind in PICTURES if kind not in INSIDE):
            raise PackError(said)
        if "mark" in item or "any" in item:
            raise PackError(f"{who}: a picture inside another is not marked: the child marks the picture that holds it. "
                            f"Take mark and any out of it.")
        from . import check_figure
        return check_figure(item, who, langs, things=things)
    if not _whole(item, 0, 100):
        raise PackError(said)


def _ways(figure):
    """The ways a picture asks a child to mark its things, in turn: a circle when it does not say."""
    mark = figure.get("mark", "circle")
    return list(mark) if isinstance(mark, list) else [mark]


def _check_mark(figure, who, named, numbers=True, items=(), things=_NO_THINGS):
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
            if kind in things.no_outline:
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


def _check_paint(item, where):
    """How a shape drawn in a scene is filled and outlined."""
    if "fill" in item and item["fill"] not in COLOURS:
        raise PackError(f'{where}: fill is a colour by name ({", ".join(COLOURS)}). Left out, the shape is only its outline.')
    if "as" in item and item["as"] != "dashed":
        raise PackError(f'{where}: as is "dashed", for an outline of dashes. Left out, the outline is plain.')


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


def _check_marks(problem, who, things=_NO_THINGS):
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
            first, second = ("on the left", "on the right") if figure.get("as") == "text" else ("above", "below")
            raise PackError(f'{who}: its picture is two {"columns" if figure.get("as") == "text" else "rows"} to match, so its answer gives one number for each thing {first}: '
                            f'the place of its partner {second}, counted from 1, such as answer = "2, 3, 1". This picture '
                            f'has {len(above)} {first} and {len(below)} {second}. The key draws the lines.')
    if "pattern" in figure and figure.get("ask") == "mistake":
        if not (re.fullmatch(r"\d+", answer) and 1 <= int(answer) <= len(figure["pattern"])):
            raise PackError(f'{who}: its picture is a pattern that asks for the thing that breaks it, so its answer is the place of '
                            f'that thing, counted from 1 on the left, such as answer = "5". The key rings it.')
        return
    if "pattern" in figure and figure.get("ask") == "unit":
        names = answer.split(", ")
        if not (2 <= len(names) <= len(figure["pattern"]) // 2 and [str(name) for name in figure["pattern"][:len(names)]] == names):
            raise PackError(f'{who}: its picture is a pattern that asks for the part that repeats, so its answer names the things of '
                            f'that part, as the pattern starts, such as answer = "star, heart, heart". It shows at least twice. The key rings it.')
        return
    if "pattern" in figure:
        names, blanks = answer.split(", "), figure["pattern"].count("?")
        numerals = any(not isinstance(name, str) for name in figure["pattern"])
        try:
            for name in names:
                if numerals and not re.fullmatch(r"\d+", name):
                    raise PackError("a number")
                if not numerals:
                    _check_thing(name, who, things=things)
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


def _two_labels(figure, name, who, langs, said, what, longest):
    """A setting that is two labels, one for each of two things: the axes of a graph, two scales, two ovals."""
    if name in figure:
        two = figure[name]
        if not (isinstance(two, list) and len(two) == 2):
            raise PackError(f"{who}: {said}")
        figure[name] = [_label(one, who, what, langs, longest) for one in two]


def _check_axes(figure, who, langs, said, longest):
    _two_labels(figure, "axes", who, langs, said, "the name of an axis", longest)


def _plain(number):
    """A number of a picture as a pack writes it: 7, 2.5, or 3/8 where no decimal ends."""
    number = Fraction(number)
    if number.denominator == 1:
        return str(number.numerator)
    scaled = number.denominator
    while scaled % 2 == 0:
        scaled //= 2
    while scaled % 5 == 0:
        scaled //= 5
    return str(float(number)) if scaled == 1 else str(number)


def _legend(figure, who, langs, many, what, example):
    """What each of the two or three bars or lines of a name stands for, in turn."""
    legend = figure.get("legend")
    if not (isinstance(legend, list) and len(legend) == many):
        raise PackError(f"{who}: legend names what {what} stands for, in turn: {many} of them here, such as legend = {example}.")
    figure["legend"] = [_label(name, who, "a name in the legend", langs, 16) for name in legend]


def _round_step(least):
    """The first step at or above a number that a scale reads well in: 1, 2, 5 or 10 times a power of ten."""
    least, power = Fraction(least), Fraction(1)
    while power > least:
        power /= 10
    while power * 10 <= least:
        power *= 10
    return next(power * times for times in (1, 2, 5, 10) if power * times >= least)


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
    if ticks.denominator != 1 or ticks > 60:
        raise PackError(f"{who}: step must cut the scale into whole steps, at most 60 of them. "
                        f"From {ends[0]} to {ends[1]} in steps of {figure.get('step', 1)} does not.")

    def on_scale(value):
        number = _number(value, who, "a value")
        if not start <= number <= end:
            raise PackError(f"{who}: the value {value} is not between {ends[0]} and {ends[1]}.")
        return number
    return start, step, on_scale


def _check_names(figure, who, langs, count, what, order="from the top"):
    """The names of several plots on one scale, one for each in turn."""
    names = figure.get("names")
    if count == 1:
        if names is not None:
            raise PackError(f"{who}: names goes with two or more {what} on one scale, one name for each. A single one takes a title.")
        return
    if not (isinstance(names, list) and len(names) == count):
        raise PackError(f'{who}: names says which of the {what} is which, in turn {order}: {count} of them here, such as '
                        f'names = ["Class A", "Class B"].')
    figure["names"] = [_label(name, who, "a name", langs, 16) for name in names]


def _quoted(number):
    """A number as a pack writes it in a setting: 5, or "0.5" in quotes."""
    text = _plain(number)
    return text if Fraction(number).denominator == 1 else f'"{text}"'


def _unit_text(unit):
    """A unit written with every number of a scale: "$" before it, or "%" or another of up to 4 characters after it."""
    return isinstance(unit, str) and 1 <= len(unit) <= 4 and not re.search(r"[\d<>&\s]", unit)


def _switch(figure, name, who, what=None):
    """A setting that is true or false, and what it says, if more than that."""
    if name in figure and not isinstance(figure[name], bool):
        raise PackError(f"{who}: {name} is true or false" + (f": {what}." if what else "."))


def _one_of(figure, name, choices, who, said):
    """A setting that is one of a few words. Left out, it is the first of them or another the picture says."""
    if name in figure and figure[name] not in choices:
        raise PackError(f"{who}: {said}")


def _short(value, who, what, longest):
    """A number or a few characters written in a diagram, in one language: what a place, a branch or an oval holds."""
    if type(value) in (int, float):
        value = str(value)
    if not isinstance(value, str) or len(_drawn(_PLACE.sub("0000", value))) > longest:
        raise PackError(f'{who}: {what} is a number or a label of at most {longest} characters, such as 12 or "3/4".')
    return value


# The words a picture's expression may be written with besides numbers, letters and signs. The page reads the
# expression itself (web/core.js), and check_answers.mjs says where it cannot: here only its shape is looked at.
_EXPRESSION = re.compile(r"^[0-9A-Za-zπθ√∛^_+\-−*·×/÷().,|=<>≤≥{}\\\[\]' ]{1,120}$")


_PI_NUMBER = re.compile(r"^(-?)\s*(\d+/\d+|\d+\.\d+|\d+)?\s*(?:π|pi|\\pi)\s*(?:/\s*(\d+))?$")


_ROOT_NUMBER = re.compile(r"^(-?)\s*(\d+/\d+|\d+)?\s*(?:√|sqrt|\\sqrt)\s*[({]?(\d+)[)}]?\s*(?:/\s*(\d+))?$")


def _plot_number(value, who, what):
    """A number of a graph, as (how many, of what, as a decimal): 3, "3/4", "1 1/2" and "0.25" are so many ones;
    "π/2", "-2π" and "3π/4" are so many πs; and "√3/2" is so many of the root of 3. The first two kinds are exact:
    a grid is counted out in them."""
    if isinstance(value, str):
        text = value.strip().replace("−", "-")
        turn, root = _PI_NUMBER.match(text), _ROOT_NUMBER.match(text)
        if turn and not (turn[3] and int(turn[3]) == 0):
            many = Fraction(turn[2] or 1) / int(turn[3] or 1) * (-1 if turn[1] else 1)
            return many, "π", float(many) * math.pi
        if root and not (root[4] and int(root[4]) == 0) and not re.search(r"/0+$", root[2] or ""):
            many = Fraction(root[2] or 1) / int(root[4] or 1) * (-1 if root[1] else 1)
            return many, "√" + root[3], float(many) * math.sqrt(int(root[3]))
        if not _NUMBER.match(text):
            raise PackError(f'{who}: {what} is a number such as 3, "3/4", "1 1/2" or "0.25", a number of π such as "π/2" or '
                            f'"-2π", or one with a root such as "√3/2", not {value!r}.')
    number = _number(value, who, what)
    return number, "", float(number)


def _expression(value, who, what, example, numbers=False):
    """An expression a picture draws from, such as fn = "2 sin(x)". The page reads it; here it has to be a line of
    math and no more. numbers: a number alone is allowed, as the function that is always that number."""
    if numbers and type(value) is int:
        return value
    if isinstance(value, str) and ("{}" in value or _ANSWER_PLACE.search(value)):
        raise PackError(f'{who}: {what}, holds "{{}}", the checked answer. That goes on the key, and alone: write "{{}}" '
                        f'for the whole expression in key_figure, and the key draws the answer itself.')
    if not (isinstance(value, str) and value.strip() and _EXPRESSION.match(value)):
        raise PackError(f"{who}: {what} is written as math in quotes, such as {example}, in at most 120 characters.")
    return value


def _alt(value, who, langs):
    """What a picture shows, in words: a screen reader says it in place of the picture. Given in each of the pack's
    languages, or as plain text in a pack of one."""
    texts = value if isinstance(value, dict) else {langs[0]: value} if len(langs) == 1 else None
    if (texts is None or set(texts) != set(langs) or
            not all(isinstance(text, str) and text.strip() and len(text) <= 300 for text in texts.values())):
        shown = ", ".join(f'{code} = "..."' for code in langs)
        raise PackError(f"{who}: alt says in words what the picture shows, for a student who hears the sheet read aloud, "
                        f"in at most 300 characters in each of the pack's languages: alt = {{ {shown} }}.")
    return value


_PICTURE_USES_THINGS = frozenset({"balance", "objects", "pictograph", "ruler", "span", "pick", "match", "pattern", "scene", "spinner"})


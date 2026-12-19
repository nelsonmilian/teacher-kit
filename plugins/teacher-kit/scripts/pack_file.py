"""Load a pack file and check its structure, before any page is built.

    python3 pack_file.py PACK.toml          check it
    python3 pack_file.py --json PACK.toml   check it and print it as JSON, as the math engine is handed it (used by check_answers.mjs)

This checks that everything a page needs is there and well formed. The optional math.isolate
and math.power_roots shorthands use the bundled Rust engine through Node to generate checked classroom fields.
Other structural checks require only Python 3.11 or newer. check_answers.mjs verifies full packs.
"""
from __future__ import annotations

import base64
import contextlib
import copy
import json
import math
import re
import subprocess
import unicodedata
import sys
import tomllib
import typing
from fractions import Fraction
from pathlib import Path

import lookup
from lookup import FLORIDA, check_standards, format_version, unknown_fields
import privacy_scan
import shared
from shared import is_high_school, is_kindergarten, is_pre_k, strings as _strings

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
LEVELS = ("practice", "stretch", "challenge")
# The forms a problem can take, so a set asks the same idea in different ways. reference/pack-format.md says what each is.
FORMS = ("direct", "missing", "backwards", "compare", "mistake", "always", "cases", "most", "pattern")
# How an answer can be shown, which web/core.js defines too, and what a check can use by name, which the math engine
# reads: a test keeps each list the same as its other.
SHOW_AS = ("integer", "fraction", "mixed", "decimal", "money", "percent", "scientific", "repeating", "text", "math")
CHECK_NAMES = ("F", "range", "sum", "P", "root", "PI", "I", "Complex", "log", "rounded",
               # angles
               "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "degrees", "inDegrees", "Every",
               # answers with a structure
               "Point", "Vector", "SetOf", "Interval", "Equation", "Line", "Inequality", "Piecewise", "Ordered", "AnyOrder", "Sum", "Product", "Difference", "Quotient",
               "Power", "primes", "expanded", "Time", "Amount", "divide", "Ratio", "Groups", "Matrix", "Logic",
               # standard methods
               "Data", "factorial", "choose", "arrange", "binomial", "normal", "tDist", "chiSquare", "fDist", "floor", "ceil",
               "mod", "solve", "corners", "area", "greatest", "least", "zero", "zeros", "integral", "minimum", "maximum",
               "derivative", "limit", "asymptotes", "holes", "nthTerm", "sigma",
               # functions of a letter, and numbers with a log or e in them
               "ln", "exp", "E", "abs", "pow", "Integral", "Sigma",
               "Network", "Schedule", "packed", "apportion", "Election", "power", "extra",
               "words", "ordinal", "number", "roman", "scientific",
               # facts the math engine owns, and rounding by figures
               "sides", "polygon", "solid", "cut", "coin", "weekday", "significant", "building", "folds", "nearest", "voronoi", "Fraction", "Mixed",
               # what a diagram of structure shows, worked out
               "Tree", "Relation", "Machine", "bricks", "pairing",
               # answers that are a word or a judgment: kinds of shape, claims, patterns, moves, arguments, studies
               "Shape", "always", "claim", "divides", "Pattern", "image", "inference", "follows", "study", "sampling",
               "figure", "given", "keep", "known")
# Every field a pack, a problem and the worked example can have. Any other name is refused: see unknown_fields.
PAPERS = ("letter", "a4")
CHECKERS = ("dsl",)
# A check is written in the math engine's language, which the line checker = "dsl" may say or leave out.
CHECKER_SAID = ('checker is "dsl" or left out: a check is written in the math engine\'s language (reference/math-engine.md), '
                'and JavaScript checks are no longer run')
# What a letter in a check may be said to stand for: letters = { x = "positive" }. A letter left out is any real number.
LETTER_KINDS = ("positive",)
ORIENTATIONS = ("portrait", "landscape")
WORK_SPACES = ("grid", "blank", "lined", "none")
BOOK_STYLES = ("classic", "storybook", "playful", "minimal")
BOOK_FRAMES = ("none", "line", "double", "rounded", "dashed")
ART_POSITIONS = ("auto", "top", "bottom", "left", "right")
ANSWERS_PER_PAGE = (4, 6, 9)
LAYOUT_FIELDS = ("orientation", "css", "one_per_page", "work_space", "style", "frame", "art_position", "chapter_pages", "answers_per_page", "script")
BOOK_LAYOUT_FIELDS = ("style", "frame", "art_position", "chapter_pages", "answers_per_page", "script")
CSS_MAX_BYTES = 64_000
LAYOUT_JS_MAX_BYTES = 64_000
PACK_FIELDS = ("format_version", "checker", "letters", "langs", "default_lang", "grade", "cite", "benchmarks", "practices", "standard", "title", "focus", "theme", "things", "words",
               "number_words", "numbers", "sheet", "minutes", "in_colour", "paper", "layout", "for_adult", "example", "problem", "activity",
               "material", "cover", "chapter")
RESPONSE_KINDS = ("isolated", "decimal", "money", "fraction", "mixed", "scientific", "list", "set", "expanded", "factored")
PROBLEM_FIELDS = ("id", "level", "form", "open", "answer", "show_as", "unit", "check", "cross_check", "trap", "given", "text",
                  "hints", "solution", "work", "steps", "key_steps", "look_for", "figure", "key_figure", "choices",
                  "varies", "wrong", "within", "response", "math", "letters", "part", "prove", "proof", "proof_show", "version", "chapter", "story", "for_adult", "art")
# What only a book has: a cover and chapters, and on each page a line of its story, an optional illustration and a line for the adult.
BOOK_FIELDS = ("cover", "chapter")
PAGE_FIELDS = ("chapter", "story", "for_adult", "art")
COVER_FIELDS = ("figure", "image", "outline", "alt", "subtitle")
ART_FIELDS = ("image", "outline", "alt")
CHAPTER_FIELDS = ("id", "title", "cite", "benchmarks", "art")
EXAMPLE_FIELDS = ("answer", "show_as", "unit", "check", "cross_check", "given", "text", "steps", "figure", "method", "letters")
# One part of a problem with parts, [[problem.part]]: its own words, answer and check. The parts share the problem's
# text, picture, given numbers, hints and solution. One known mistake of several, [[problem.trap]]. And one of the two
# methods a worked example shows side by side, [[example.method]].
PART_FIELDS = ("text", "open", "answer", "show_as", "unit", "check", "cross_check", "trap", "look_for", "choices",
               "varies", "wrong", "within", "response", "math", "letters")
TRAP_FIELDS = ("gives", "mistake")
METHOD_FIELDS = ("name", "steps")
PART_LETTERS = "abcdefgh"
TRAPS_MOST = 4
CHOICES_MOST = 6
# The largest whole number the page holds exactly. A larger one written bare in a pack would lose its last digits
# on the way there, without a word.
EXACT_MOST = 2 ** 53 - 1
# The built-in themes. web/themes.js defines them; a test keeps the two lists the same.
THEMES = ("classic", "football", "soccer")
THEME_SETTINGS = ("base", "name", "accent", "accent2", "tint", "font", "emblem", "strip", "banner", "levels")
THING_SETTINGS = ("main", "parts", "image", "outline", "tall", "long")
STRIPS = ("ruler", "field", "pitch", "band", "none")
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
_FONT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$")
IMAGE_BANNER_MAX_BYTES = 1_500_000
IMAGE_STAMP_MAX_BYTES = 350_000
_DATA_IMAGE = shared.DATA_IMAGE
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
# The things the pack being checked draws itself, by name; and any image-only ones that have no outline to colour in.
_own = ()
_no_outline = set()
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


_CSS_FORBIDDEN = re.compile(r"</\s*style|@import\b|javascript:|expression\s*\(|-moz-binding|behavior\s*:", re.I)
_CSS_URL = re.compile(r"url\(\s*(?:(['\"])(.*?)\1|([^)\s]+))\s*\)", re.I | re.S)
_LAYOUT_EXPORT = re.compile(r"^\s*export\s+default\s+function\s+layout\s*\(\s*([A-Za-z_$][\w$]*)(?:\s*,\s*([A-Za-z_$][\w$]*))?\s*\)", re.M)
_LAYOUT_FORBIDDEN = re.compile(r"\b(?:fetch|XMLHttpRequest|WebSocket|eval)\s*\(|\bnew\s+Function\b|\bimport\s*\(|\bdocument\.cookie\b|</\s*script", re.I)


def _resolve_local_file(value, base_dir, who, suffix, max_bytes):
    """Read a local UTF-8 file next to the pack (CSS or JS), enforcing containment and size limits."""
    limit = f"{max_bytes // 1000} KB"
    if not isinstance(value, str) or not value.strip():
        raise PackError(f'{who} must be a local {suffix} file path next to the pack, such as "layout{suffix}".')
    if "://" in value or "\x00" in value or value.startswith("~"):
        raise PackError(f"{who}: {value!r} must be a local relative path inside the pack's folder, not a URL or home path.")
    rel = Path(value)
    if rel.is_absolute() or ".." in rel.parts or (rel.parts and ":" in rel.parts[0]):
        raise PackError(f'{who}: {value!r} must be a relative path inside the pack\'s folder, such as "layout{suffix}".')
    if rel.suffix.lower() != suffix:
        raise PackError(f"{who}: {value!r} must end with {suffix}.")
    if base_dir is None:
        raise PackError(f"{who}: load the pack from disk to read local file {value!r}.")
    root = Path(base_dir).resolve()
    target = (root / rel).resolve()
    if target != root and root not in target.parents:
        raise PackError(f"{who}: {value!r} points outside the pack's folder.")
    if not target.is_file():
        raise PackError(f"{who}: file {value!r} was not found next to the pack.")
    raw = target.read_bytes()
    if len(raw) > max_bytes:
        raise PackError(f"{who}: {value!r} is {len(raw):,} bytes, over the {limit} limit.")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        raise PackError(f"{who}: {value!r} must be UTF-8 text.") from None


def check_css(css_text, who="Custom CSS"):
    """Validate custom layout CSS so it stays self-contained, offline-safe, and cannot break out of <style>."""
    if not isinstance(css_text, str):
        raise PackError(f"{who} must be text.")
    if len(css_text.encode("utf-8")) > CSS_MAX_BYTES:
        raise PackError(f"{who} is over the {CSS_MAX_BYTES // 1000} KB limit.")
    if _CSS_FORBIDDEN.search(css_text):
        raise PackError(f"{who} contains a disallowed directive (@import, javascript:, expression(), or </style>).")
    for match in _CSS_URL.finditer(css_text):
        target = (match.group(2) if match.group(2) is not None else match.group(3) or "").strip()
        if not target.startswith("#") and not _DATA_IMAGE.match(target):
            raise PackError(f"{who} uses url({target!r}), which points outside the page. Only inline data:image PNG/JPEG/WebP URIs are allowed.")
    return css_text


def check_layout_script(source, who="layout.js"):
    """Validate a custom book layout script (export default function layout(book, kit) { ... })."""
    if not isinstance(source, str) or not source.strip():
        raise PackError(f"{who} is empty.")
    if len(source.encode("utf-8")) > LAYOUT_JS_MAX_BYTES:
        raise PackError(f"{who} is over the {LAYOUT_JS_MAX_BYTES // 1000} KB limit.")
    if not _LAYOUT_EXPORT.search(source):
        raise PackError(f"{who} must define one default export: export default function layout(book, kit) {{ ... }}")
    stripped = re.sub(r"//[^\n]*|/\*.*?\*/", "", source, flags=re.S)
    if _LAYOUT_FORBIDDEN.search(stripped):
        raise PackError(f"{who} uses a forbidden API (network call, eval, dynamic import, document.cookie, or </script>).")
    return source


def _check_art(art, who, langs, base_dir):
    if not isinstance(art, dict):
        raise PackError(f"{who}: art is a table with image (and optional outline and alt).")
    _refuse_unknown(art, ART_FIELDS, f"{who}, art")
    if "image" not in art:
        raise PackError(f'{who}, art: give image (a local PNG, JPEG or WebP file, such as image = "assets/scene.png").')
    art["image"] = _resolve_image(art["image"], base_dir, f"{who}, art image", IMAGE_BANNER_MAX_BYTES)
    if "outline" in art:
        art["outline"] = _resolve_image(art["outline"], base_dir, f"{who}, art outline", IMAGE_BANNER_MAX_BYTES)
    if "alt" in art:
        art["alt"] = _alt(art["alt"], f"{who}, art", langs)


def _check_layout(pack, base_dir=None):
    """Validate optional [layout] settings: orientation, css, one_per_page and work_space on any sheet, plus book-specific styles and scripts."""
    layout = pack.get("layout")
    if layout is None:
        return
    if not isinstance(layout, dict):
        raise PackError('[layout] is a table: orientation ("portrait" or "landscape"), css, one_per_page, work_space, and on a book: style, frame, '
                        'art_position, chapter_pages, answers_per_page and script.')
    allowed = LAYOUT_FIELDS if is_book(pack) else ("orientation", "css", "one_per_page", "work_space")
    if not is_book(pack):
        for field in BOOK_LAYOUT_FIELDS:
            if field in layout:
                raise PackError(f'[layout].{field} belongs to a book for young children (sheet = "book"). Take it out, or make the pack a book.')
    _refuse_unknown({k: v for k, v in layout.items() if k != "css_text"}, allowed, "[layout]")
    if "orientation" in layout and layout["orientation"] not in ORIENTATIONS:
        raise PackError(f'[layout]: orientation is "portrait" or "landscape", not {layout["orientation"]!r}.')
    if "one_per_page" in layout and not isinstance(layout["one_per_page"], bool):
        raise PackError("[layout]: one_per_page is true or false.")
    if "work_space" in layout and layout["work_space"] not in WORK_SPACES:
        raise PackError(f"[layout]: work_space is one of {', '.join(WORK_SPACES)}, not {layout['work_space']!r}.")
    if "style" in layout and layout["style"] not in BOOK_STYLES:
        raise PackError(f"[layout]: style is one of {', '.join(BOOK_STYLES)}, not {layout['style']!r}.")
    if "frame" in layout and layout["frame"] not in BOOK_FRAMES:
        raise PackError(f"[layout]: frame is one of {', '.join(BOOK_FRAMES)}, not {layout['frame']!r}.")
    if "art_position" in layout and layout["art_position"] not in ART_POSITIONS:
        raise PackError(f"[layout]: art_position is one of {', '.join(ART_POSITIONS)}, not {layout['art_position']!r}.")
    if "chapter_pages" in layout and not isinstance(layout["chapter_pages"], bool):
        raise PackError("[layout]: chapter_pages is true or false.")
    if "answers_per_page" in layout and (type(layout["answers_per_page"]) is not int or layout["answers_per_page"] not in ANSWERS_PER_PAGE):
        raise PackError(f"[layout]: answers_per_page is {', '.join(str(n) for n in ANSWERS_PER_PAGE)}.")
    if "css" in layout:
        css_text = _resolve_local_file(layout["css"], base_dir, "[layout].css", ".css", CSS_MAX_BYTES)
        layout["css_text"] = check_css(css_text, "[layout].css")
    elif "css_text" in layout:
        layout["css_text"] = check_css(layout["css_text"], "[layout].css")
    if "script" in layout:
        script_text = _resolve_local_file(layout["script"], base_dir, "[layout].script", ".js", LAYOUT_JS_MAX_BYTES)
        check_layout_script(script_text, "[layout].script")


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


# The counts a language tells apart in its words, as its plural rules name them, and a fraction below one.
UNIT_COUNTS = ("zero", "one", "two", "few", "many", "other", "fraction")


def _check_unit(problem, who, langs=()):
    """A unit is one word in each language, or a word for each count the language tells apart."""
    if "unit" not in problem:
        return
    unit = problem["unit"]
    how = (f'{who}: unit gives the unit in each language, as en = "miles", or with a word for one and a word for any '
           f'other count, as en = {{ one = "hour", other = "hours" }}.')
    if not isinstance(unit, dict):
        raise PackError(how)
    # A unit in one language only would print beside the answer in that one and be missing in the other.
    missing = [code for code in langs if code not in unit]
    if missing and any(code in unit for code in langs):
        raise PackError(f"{who}: its unit is given in {_listed([code for code in langs if code in unit])} and not in "
                        f"{_listed(missing)}, so the answer would print with its unit in one language and without it in "
                        f"the other. Give the unit in each of the pack's languages.")
    for language, words in unit.items():
        if isinstance(words, str):
            if not words.strip():
                raise PackError(how)
            continue
        if not isinstance(words, dict) or not words:
            raise PackError(how)
        unknown = [key for key in words if key not in UNIT_COUNTS]
        if unknown:
            raise PackError(f"{who}: the unit in {language} has {_listed(unknown)}. A unit's words go by {_listed(list(UNIT_COUNTS), 'or')}.")
        if any(not isinstance(word, str) or not word.strip() for word in words.values()):
            raise PackError(how)
        if "other" not in words:
            raise PackError(f'{who}: the unit in {language} needs other, the word for a count none of its other words is for: '
                            f'{{ one = "hour", other = "hours" }}.')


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


def _check_box(figure, who, langs):
    box = figure.get("box")

    def edge(n):
        return type(n) is int and 1 <= n <= 20
    three = (f'{who}: box is three edges, [length, width, height], each a number above 0 such as 4, "2 1/2" or "0.5", a '
             f'letter, or "?" for the one the problem asks for. Two or three boxes joined are a list of them, such as '
             f'box = [[4, 3, 5], [6, 3, 2]].')
    joined = isinstance(box, list) and bool(box) and all(isinstance(one, list) for one in box)
    boxes = box if joined else [box]
    if not (isinstance(box, list) and 1 <= len(boxes) <= 3 and all(isinstance(one, list) and len(one) == 3 for one in boxes)) or (joined and len(boxes) < 2):
        raise PackError(three)
    sizes = [[_measure(value, who, "an edge of the box") for value in one] for one in boxes]
    if _asked(value for one in boxes for value in one) > 1:
        raise PackError(f'{who}: only one edge can be "?", the one the problem asks for.')
    plain = not joined and all(edge(n) for n in box[:2]) and (edge(box[2]) or box[2] == "?")
    more = [name for name in ("unit", "cube", "diagonal", "floor_diagonal", "water", "join") if name in figure]
    if "fill" in figure:
        if figure["fill"] not in FILLS:
            raise PackError(f"{who}: fill is empty, layer or full.")
        if not plain or more:
            raise PackError(f"{who}: fill shows the unit cubes of a box whose edges are whole numbers from 1 to 20, with only "
                            f'the height "?" if any, and takes no other setting beside it. For cubes smaller than a unit, give '
                            f'their edge: cube = "1/2".')
        if box[2] == "?" and figure["fill"] == "full":
            raise PackError(f"{who}: a box of unknown height cannot be drawn full, which would show the answer.")
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit", langs, 8)
    if "join" in figure and (not joined or figure["join"] not in ("side", "top")):
        raise PackError(f'{who}: join says how two or three boxes are joined: "side" for side by side, their backs in line, '
                        f'or "top" for one on another. It goes with a list of boxes, such as box = [[4, 3, 5], [6, 3, 2]].')
    if joined and any(name in figure for name in ("cube", "diagonal", "floor_diagonal", "water")):
        raise PackError(f"{who}: boxes that are joined take unit and join only.")
    known = sizes[0]
    if "cube" in figure:
        small = _number(figure["cube"], who, "cube")
        if small <= 0 or any(size is None or (size / small).denominator != 1 or size / small > 40 for size in known):
            raise PackError(f'{who}: cube is the edge of the small cubes the box is packed with, such as cube = "1/2". Each '
                            f"edge of the box is a whole number of them, at most 40.")
    for name, across in (("diagonal", known), ("floor_diagonal", known[:2])):
        if name not in figure:
            continue
        figure[name] = _label(figure[name], who, f"the label of the {name.replace('_', ' ')}", langs)
        said = figure[name] if isinstance(figure[name], str) and _NUMBER.match(figure[name].strip()) else None
        if said is not None and all(size is not None for size in across):
            true = float(sum(size * size for size in across)) ** 0.5
            if abs(float(_number(said, who, name)) - true) > max(0.1, true / 200):
                raise PackError(f"{who}: {name} is the line from one corner of the "
                                f"{'floor to the corner across it' if name == 'floor_diagonal' else 'box to the corner furthest from it'}. "
                                f'With these edges it is {true:.3g}, not {said}. Round it to a tenth, or write "?".')
    if "water" in figure:
        depth = _measure(figure["water"], who, "water")
        if depth is not None and known[2] is not None and depth > known[2]:
            raise PackError(f"{who}: water is how deep the water stands in the box, which is no deeper than the box is high.")


def _check_place(values, who):
    for value in values:
        if type(value) not in (int, float) or not 0 <= value <= 24:
            raise PackError(f"{who}: a place in a shape is [across, up], each from 0 to 24.")
        if value * 2 != int(value * 2):
            raise PackError(f"{who}: places in a shape are whole numbers or halves, such as 4 or 4.5.")


REGULAR_SHAPES = {"triangle": 3, "equilateral triangle": 3, "square": 4, "pentagon": 5, "hexagon": 6, "heptagon": 7, "octagon": 8, "nonagon": 9,
                  "decagon": 10, "hendecagon": 11, "dodecagon": 12}


def _check_shape(figure, who, langs):
    corners = figure["shape"]
    _switch(figure, "symmetry", who, "whether its lines of symmetry are drawn, worked out by the math engine")
    if isinstance(corners, str):
        # A regular polygon by name: drawn standing on a side, its corners where no grid has them.
        name = corners.strip().lower().removeprefix("regular ")
        if name not in REGULAR_SHAPES:
            raise PackError(f'{who}: shape is the corners of a shape, or a regular polygon by name: {", ".join(REGULAR_SHAPES)}, such as shape = "hexagon".')
        for setting in ("grid", "dashed", "open", "curved"):
            if setting in figure:
                raise PackError(f"{who}: a regular {name} by name takes sides and symmetry, and no {setting}. Give its corners for that.")
        corners = [[0, 0]] * REGULAR_SHAPES[name]
    elif not (isinstance(corners, list) and 3 <= len(corners) <= 12 and all(isinstance(c, list) and len(c) == 2 for c in corners)):
        raise PackError(f'{who}: shape is 3 to 12 corners, each [across, up], such as shape = [[0, 0], [6, 0], [0, 4]], or a regular polygon by name, shape = "hexagon".')
    else:
        for corner in corners:
            _check_place(corner, who)
    if figure.get("symmetry") and (figure.get("open") or figure.get("curved")):
        raise PackError(f"{who}: lines of symmetry are drawn on a shape of straight sides that is closed.")
    if isinstance(figure["shape"], str):
        if "sides" in figure:
            sides = figure["sides"]
            if not isinstance(sides, list) or len(sides) != len(corners):
                raise PackError(f"{who}: sides gives one label for each side of the shape, in order from the bottom one; a {figure['shape']} has {len(corners)} sides.")
            figure["sides"] = [_label(side, who, "a side of the shape", langs) for side in sides]
        return
    _switch(figure, "open", who, "whether the figure is left open: its last corner is not joined back to its first")
    _switch(figure, "curved", who, "whether its sides are curves through its corners instead of straight lines")
    if figure.get("curved") and ("sides" in figure or figure.get("grid")):
        raise PackError(f"{who}: a curved figure is one to look at and to sort. It takes no sides and no grid.")
    # An open figure encloses nothing by nature: it is a line with bends in it.
    if not figure.get("open") and sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(corners, corners[1:] + corners[:1])) == 0:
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


_LINE_TIME = re.compile(r"^(\d{1,2}):([0-5]\d)$")


def _check_line(figure, who, langs):
    ends = figure["line"]
    if not (isinstance(ends, list) and len(ends) == 2):
        raise PackError(f"{who}: line is where the number line starts and ends, such as line = [0, 2].")
    # A line from one time of day to another counts in minutes and prints each tick as a time.
    timed = all(isinstance(value, str) and _LINE_TIME.match(value.strip()) and int(_LINE_TIME.match(value.strip())[1]) <= 23 for value in ends)
    whole_day = timed and any(int(_LINE_TIME.match(value.strip())[1]) in (0,) + tuple(range(13, 24)) or value.strip()[0] == "0" for value in ends)
    first = None

    def read(value, what):
        nonlocal first
        if not timed:
            return _number(value, who, what)
        found = _LINE_TIME.match(value.strip()) if isinstance(value, str) else None
        if not found or int(found[1]) > (23 if whole_day else 12) or (not whole_day and int(found[1]) == 0):
            raise PackError(f'{who}: this line runs from one time to another, so {what} is a time on it, such as "{ends[0]}", not {value!r}.')
        minutes = (int(found[1]) if whole_day else int(found[1]) % 12) * 60 + int(found[2])
        if first is None:
            first = minutes
        # On a 12-hour clock, a time written as earlier than the start is after it, past noon.
        while not whole_day and minutes < first:
            minutes += 720
        return Fraction(minutes)
    start, end = (read(value, "an end of the line") for value in ends)
    if start >= end:
        raise PackError(f"{who}: line gives the smaller number first, such as line = [0, 2].")
    if timed and end - start > 720 and not whole_day:
        raise PackError(f'{who}: a line of times on a 12-hour clock covers at most 12 hours. Write the times on a 24-hour clock, such as line = ["8:00", "22:00"].')
    step = _number(figure.get("step", 5 if timed else 1), who, "step")
    ticks = (end - start) / step if step > 0 else Fraction(1, 2)
    if ticks.denominator != 1 or ticks > 40:
        raise PackError(f"{who}: step must cut the line into whole steps, at most 40 of them. "
                        f"From {ends[0]} to {ends[1]} in steps of {figure.get('step', 5 if timed else 1)}{' minutes' if timed else ''} does not.")

    def on_line(value, what):
        number = read(value, what)
        if not start <= number <= end:
            raise PackError(f"{who}: {what} {value} is not between {ends[0]} and {ends[1]}.")
        return number
    if "unit" in figure:
        unit = figure["unit"]
        if timed:
            raise PackError(f"{who}: a line of times takes no unit: each tick is written as a time.")
        if not (isinstance(unit, str) and 1 <= len(unit) <= 4 and not re.search(r"[\d<>&\s]", unit)):
            raise PackError(f'{who}: unit is written with every number of the line: "$" before it, and "%" or another '
                            f'unit of up to 4 characters after it, such as unit = "$".')
    _switch(figure, "upright", who, "whether the line stands on end, its numbers going up the page, as a thermometer does")

    def boxes(name, on, cut):
        """Numbers left as a box to write in: each on a tick of its scale, each once."""
        listed = figure.get(name, [])
        if not (isinstance(listed, list) and 1 <= len(listed) <= 6):
            raise PackError(f"{who}: {name} lists up to 6 numbers of the scale to leave as a box for the student to write in, "
                            f"such as {name} = [{ends[1] if name == 'blank' else figure['double'][1]!r}]. The key writes each in.")
        values = [on(value, f"the number left out by {name}") for value in listed]
        if len(set(values)) != len(values) or any(cut(value).denominator != 1 for value in values):
            raise PackError(f"{who}: each number in {name} is on a tick of its scale, and is listed once.")
    if "blank" in figure:
        boxes("blank", on_line, lambda value: (value - start) / step)
    double = "double" in figure
    for name in ("double_labels", "double_unit", "double_blank", "names"):
        if name in figure and not double:
            raise PackError(f"{who}: {name} goes with double, the two ends of a second scale along the same ticks, such as double = [0, 5].")
    if double:
        both = figure["double"]
        if not (isinstance(both, list) and len(both) == 2):
            raise PackError(f"{who}: double is the two ends of a second scale that counts along the same ticks, such as "
                            f"line = [0, 20], step = 4, double = [0, 5]: 20 on the first scale stands over 5 on the second.")
        low, high = (_number(value, who, "an end of the second scale") for value in both)
        if low == high:
            raise PackError(f"{who}: the two ends of the second scale are different numbers.")
        for name in ("points", "hops", "shade", "upright"):
            if figure.get(name):
                raise PackError(f"{who}: a double number line is two scales and their numbers. It takes no {name}.")
        if timed:
            raise PackError(f"{who}: a line of times takes no second scale.")
        by = (high - low) / ticks

        def on_second(value, what):
            number = _number(value, who, what)
            if not min(low, high) <= number <= max(low, high):
                raise PackError(f"{who}: {what} {value} is not between {both[0]} and {both[1]}.")
            return number
        second = figure.get("double_labels", [])
        if second != "all":
            if not isinstance(second, list):
                raise PackError(f'{who}: double_labels lists the numbers to print on the second scale, such as double_labels = [0, 5], or is "all".')
            for value in second:
                if ((on_second(value, "the label") - low) / by).denominator != 1:
                    raise PackError(f"{who}: the label {value} is not on a tick of the second scale, which counts in steps of {_plain(abs(by))}.")
        if "double_unit" in figure:
            unit = figure["double_unit"]
            if not (isinstance(unit, str) and 1 <= len(unit) <= 4 and not re.search(r"[\d<>&\s]", unit)):
                raise PackError(f'{who}: double_unit is written with every number of the second scale: "$" before it, and "%" '
                                f'or another unit of up to 4 characters after it.')
        if "double_blank" in figure:
            boxes("double_blank", on_second, lambda value: (value - low) / by)
        if "names" in figure:
            names = figure["names"]
            if not (isinstance(names, list) and len(names) == 2):
                raise PackError(f'{who}: names says what each of the two scales counts, the first and then the second, such as names = ["eggs", "cups"].')
            figure["names"] = [_label(name, who, "the name of a scale", langs, 12) for name in names]
    labels = figure.get("labels", [])
    if labels != "all":
        if not isinstance(labels, list):
            raise PackError(f'{who}: labels lists the numbers to print under the line, such as labels = [0, 1, 2], or is "all".')
        for value in labels:
            if ((on_line(value, "the label") - start) / step).denominator != 1:
                raise PackError(f"{who}: the label {value} is not on a tick of the line.")
    points = figure.get("points", [])
    if not isinstance(points, list) or len(points) > 12:
        raise PackError(f'{who}: points is up to 12 dots on the line, each a number or [number, name], such as points = ["3/4", [1, "A"]].')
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
             f'[-1, 3, "open", "closed"] is every number above -1 up to 3. shade = [["all"]] is every number: the whole line.')
    # Every number is the whole line, and nothing else is shaded beside it.
    whole = isinstance(shade, list) and ["all"] in shade
    if whole and shade != [["all"]]:
        raise PackError(wrong)
    if not (isinstance(shade, list) and len(shade) <= 3 and all(isinstance(part, list) and (whole or len(part) >= 2) for part in shade)):
        raise PackError(wrong)
    for part in ([] if whole else shade):
        ray = part[1] in ("left", "right")
        values, dots = (part[:1], part[2:]) if ray else (part[:2], part[2:])   # dots: how each end is drawn
        if len(dots) not in ((0, 1) if ray else (0, 2)) or any(dot not in ("open", "closed") for dot in dots):
            raise PackError(wrong)
        if any(type(value) not in (int, float, str) or (isinstance(value, str) and not (_LINE_TIME if timed else _NUMBER).match(value.strip())) for value in values):
            raise PackError(wrong)
        numbers = [on_line(value, "the end of a shaded part") for value in values]
        if not ray and numbers[0] >= numbers[1]:
            raise PackError(wrong)


def _check_strip(figure, who, langs):
    rows = figure["strip"]
    if not (isinstance(rows, list) and 1 <= len(rows) <= 6 and all(isinstance(row, dict) for row in rows)):
        raise PackError(f'{who}: strip is one to six rows, each a table such as {{ parts = [[2, "2"], [3, "?"]], total = "5" }}.')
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


# How a whole can be cut into parts to shade: strips, slices, rows and columns, or a shape of equal sides cut from
# its middle, which has that many sides.
SHADED_AS = ("bar", "circle", "grid", "triangle", "square", "pentagon", "hexagon", "octagon")
_CUT_SIDES = {"triangle": 3, "square": 4, "pentagon": 5, "hexagon": 6, "octagon": 8}


def _shaded_amount(value):
    """How many parts are shaded and how many make a whole: of a fraction, a decimal of tenths or hundredths, or a percent."""
    if not isinstance(value, str):
        return None
    found = re.fullmatch(r"(\d+)/(\d+)", value)
    if found:
        return int(found[1]), int(found[2])
    found = re.fullmatch(r"(\d+)%", value)
    if found:
        return int(found[1]), 100
    found = re.fullmatch(r"(\d*)\.(\d{1,2})", value)
    if found:
        parts = 10 if len(found[2]) == 1 else 100
        return int(found[1] or 0) * parts + int(found[2]), parts
    return None


def _check_shaded(figure, who, langs):
    values = figure["shaded"] if isinstance(figure["shaded"], list) else [figure["shaded"]]
    wrong = (f'{who}: shaded is a fraction of equal parts, such as shaded = "3/5", a decimal of tenths or hundredths, "0.37", or a percent, "37%"; '
             f'or a list of up to four. A whole has at most 24 parts, or 100 on a grid.')
    if not 1 <= len(values) <= 4:
        raise PackError(wrong)
    amounts = [_shaded_amount(value) for value in values]
    if any(amount is None or amount[1] < 1 for amount in amounts):
        raise PackError(wrong)
    kind = figure.get("as", "grid" if all(parts == 100 for _, parts in amounts) else "bar")
    if kind not in SHADED_AS:
        raise PackError(f'{who}: as is how the whole is cut: {_listed(SHADED_AS, "or")}. A bar is cut into strips, a circle into slices, '
                        f'a grid into rows and columns, and a shape of equal sides from its middle.')
    for on, parts in amounts:
        if parts > (100 if kind == "grid" else 24):
            raise PackError(wrong)
        if on > 4 * parts:
            raise PackError(f"{who}: shaded shows at most 4 wholes.")
        if kind in _CUT_SIDES and (2 * _CUT_SIDES[kind]) % parts:
            fits = [str(n) for n in range(1, 2 * _CUT_SIDES[kind] + 1) if (2 * _CUT_SIDES[kind]) % n == 0]
            raise PackError(f"{who}: a {kind} is cut from its middle to its corners and to the middles of its sides, into {_listed(fits, 'or')} equal parts. Not {parts}.")
    if "across" in figure:
        across = figure["across"]
        if kind != "grid":
            raise PackError(f'{who}: across is how many columns a grid has, so it goes with as = "grid".')
        if not (_whole(across, 1, 100) and all(parts % across == 0 for _, parts in amounts)):
            raise PackError(f"{who}: across is how many columns the grid has, a whole number that the parts fill in whole rows: 12 parts are 4 across and 3 down.")
    _switch(figure, "unequal", who, "whether the whole is cut into parts that are not equal, to tell from ones that are")


def _counts(figure, kind, who, low, high, most, said):
    """One whole number or a list of them, as a list."""
    value = figure[kind]
    groups = value if isinstance(value, list) else [value]
    if not (1 <= len(groups) <= most and all(_whole(n, low, high) for n in groups)):
        raise PackError(f"{who}: {said}")
    return groups


def _check_dice(figure, who, langs):
    _counts(figure, "dice", who, 1, 6, 6, "dice is the dots on a die, 1 to 6, such as dice = 5, or a list of up to six dice, such as dice = [3, 4].")


def _check_domino(figure, who, langs):
    tiles = figure["domino"]
    tiles = tiles if isinstance(tiles, list) and tiles and isinstance(tiles[0], list) else [tiles]
    if not (1 <= len(tiles) <= 4 and all(isinstance(tile, list) and len(tile) == 2 and all(_whole(n, 0, 9) for n in tile) for tile in tiles)):
        raise PackError(f"{who}: domino is the dots on its two halves, each 0 to 9, such as domino = [3, 5], or a list of up to four dominoes, "
                        f"such as domino = [[3, 5], [0, 2]].")


def _check_fingers(figure, who, langs):
    if not _whole(figure["fingers"], 0, 10):
        raise PackError(f"{who}: fingers is how many fingers are held up, a whole number from 0 to 10, such as fingers = 7.")
    if "hands" in figure and not (figure["hands"] in (1, 2) and type(figure["hands"]) is int and figure["fingers"] <= 5 * figure["hands"]):
        raise PackError(f"{who}: hands is how many hands are drawn, 1 or 2. One hand holds up at most 5 fingers. Left out, two are drawn for more than 5.")


def _check_beads(figure, who, langs):
    groups = _counts(figure, "beads", who, 1, 20, 4, "beads is how many beads are on the string, such as beads = 12, or its groups with a gap between them, "
                     "such as beads = [7, 5]: up to four groups and 20 beads in all.")
    if sum(groups) > 20:
        raise PackError(f"{who}: a string holds at most 20 beads, and this one has {sum(groups)}.")


def _check_cube_train(figure, who, langs):
    groups = _counts(figure, "cube_train", who, 1, 20, 4, "cube_train is how many cubes are snapped together, such as cube_train = 7, or its groups, each in a colour "
                     "of its own, such as cube_train = [4, 3]: up to four groups and 20 cubes in all.")
    if sum(groups) > 20:
        raise PackError(f"{who}: a train holds at most 20 cubes, and this one has {sum(groups)}.")
    _switch(figure, "upright", who, "whether the cubes stand one on another, as a tower")


def _check_trace(figure, who, langs):
    text = figure["trace"]
    if not ((type(text) is int and 0 <= text <= 999999) or (isinstance(text, str) and 1 <= len(text) <= 6 and text.strip() == text and " " not in text)):
        raise PackError(f'{who}: trace is what the child goes over with a pencil: a number, such as trace = 3, or up to 6 characters in quotes, such as trace = "A".')
    times = figure.get("times", 1)
    if not _whole(times, 1, 8) or times * len(str(text)) > 12:
        raise PackError(f"{who}: times is how many times it is printed along the line to go over, a whole number from 1 to 8, with at most 12 characters in all.")


def _check_growing(figure, who, langs):
    """A pattern that grows: each figure is its columns of tiles."""
    figures = figure["growing"]
    said = (f'{who}: growing is 2 to 6 figures of a pattern that grows, each the tiles in its columns, such as growing = [[1], [1, 2], [1, 2, 3]], '
            f'with "?" for a figure to draw. A figure has up to 10 columns of 0 to 10 tiles.')
    if not (isinstance(figures, list) and 2 <= len(figures) <= 6):
        raise PackError(said)
    for one in figures:
        if one == "?":
            continue
        if not (isinstance(one, list) and 1 <= len(one) <= 10 and all(_whole(n, 0, 10) for n in one) and sum(one) > 0):
            raise PackError(said)
    if sum(1 for one in figures if one != "?") < 2:
        raise PackError(f"{who}: a pattern that grows shows at least two figures before it asks for one.")
    if figure.get("align", "bottom") not in ("bottom", "middle"):
        raise PackError(f'{who}: align is where each column of tiles stands: "bottom", on one line, or "middle", about the middle of the figure.')
    _switch(figure, "labels", who, "whether each figure has its number under it")


# The steps a scale takes when the pack gives none: the smallest that puts at most ten numbers on it.
STEPS = (1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000)
WEEKDAYS = ("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")
_GAUGES = {"thermometer": ("thermometer", '23, scale = [-10, 40], unit = "°C"'), "beaker": ("measuring jug", '350, scale = [0, 500], unit = "mL"'),
           "dial": ("dial", '"3.5", scale = [0, 10], unit = "kg"')}


def _check_gauge(figure, kind, who, langs):
    """A tool that is read: its reading, and the scale the reading is on."""
    what, example = _GAUGES[kind]
    scale = figure.get("scale")
    if not (isinstance(scale, list) and len(scale) == 2):
        raise PackError(f"{who}: a {what} has a scale: scale = [low, high], the numbers at its two ends, such as {kind} = {example}.")
    low, high = (_number(value, who, "an end of the scale") for value in scale)
    if not low < high:
        raise PackError(f"{who}: scale is [low, high], the smaller number first.")
    if "step" in figure:
        step = _number(figure["step"], who, "step")
    else:
        step = next((Fraction(one) for one in STEPS if (high - low) / one <= 10 and ((high - low) / one).denominator == 1), high - low)
    count = (high - low) / step if step > 0 else Fraction(1, 2)
    if count.denominator != 1 or count > 20:
        raise PackError(f"{who}: step is how far apart the numbers of the scale are. It cuts the scale into whole steps, at most 20, "
                        f"and from {scale[0]} to {scale[1]} in steps of {figure.get('step', step)} does not.")
    marks = figure.get("marks", 1)
    if not _whole(marks, 1, 10) or count * marks > 100:
        raise PackError(f"{who}: marks is how many parts smaller marks cut each step into, a whole number from 1 to 10, with at most 100 small parts along the scale.")
    reading = figure[kind]
    if reading != "":
        value = _number(reading, who, f"the reading of a {what}")
        if not low <= value <= high:
            raise PackError(f'{who}: the reading {reading} is not on the scale, which runs from {scale[0]} to {scale[1]}. "" is a {what} with no reading, to draw one on.')
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, f"the unit of a {what}", langs, 6)
    if "as" in figure and figure["as"] != "scale":
        raise PackError(f'{who}: as = "scale" draws the dial as a weighing scale, with a pan on top. Left out, it is a dial alone.')


def _check_balance(figure, who, langs):
    """What lies in the two pans of a balance, and which side goes down."""
    sides = figure["balance"]
    if not (isinstance(sides, list) and len(sides) == 2 and all(isinstance(side, list) and len(side) <= 6 for side in sides) and any(sides)):
        raise PackError(f'{who}: balance is what lies in its two pans, [left, right], each a list of up to 6. A thing by name is drawn, and anything else '
                        f'is a weight with that written on it, such as balance = [["apple"], ["cube", "cube", "cube"]] or [["x", "x", "1"], ["7"]].')
    for side in sides:
        for n, item in enumerate(side):
            if isinstance(item, str) and item.split(" ")[-1] in THINGS + _own:
                _check_thing(item, who, sized=False)
            else:
                side[n] = _label(item, who, "a weight on a balance", langs, 6)
    if figure.get("tilt", "level") not in ("left", "right", "level"):
        raise PackError(f'{who}: tilt is the side of the balance that goes down, "left" or "right". Left out, or "level", the two pans are level.')


def _check_calendar(figure, who, langs):
    """A month: of a year, which the math engine sets out, or of so many days from a day of the week."""
    given = figure["calendar"]
    month = re.fullmatch(r"(\d{4})-(\d{1,2})", given) if isinstance(given, str) else None
    if month and 1 <= int(month[2]) <= 12 and 1600 <= int(month[1]) <= 2999:
        year, number = int(month[1]), int(month[2])
        leap = year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)
        days = (31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[number - 1]
    elif isinstance(given, list) and len(given) == 2 and _whole(given[0], 28, 31) and isinstance(given[1], str) and given[1].lower() in WEEKDAYS:
        days = given[0]
    else:
        raise PackError(f'{who}: calendar is a month of a year, calendar = "2027-03", which the math engine sets out from the day of the week its first day falls on; '
                        f'or how many days the month has and the day of the week of its first, calendar = [31, "tuesday"].')
    if "marked" in figure:
        marked = figure["marked"] if isinstance(figure["marked"], list) else [figure["marked"]]
        if not (1 <= len(marked) <= 10 and all(_whole(day, 1, days) for day in marked) and len(set(marked)) == len(marked)):
            raise PackError(f"{who}: marked is up to 10 days of the month to ring, each from 1 to {days} and once, such as marked = [12, 25].")
    if figure.get("start", "sunday") not in ("sunday", "monday"):
        raise PackError(f'{who}: start is the day each week of the calendar begins on, "sunday" or "monday". Left out, it is Sunday.')
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title of a calendar", langs, 24)


def _check_fraction_wall(figure, who, langs):
    """The rows of a fraction wall: one whole in each, cut into so many equal parts."""
    rows = figure["fraction_wall"]
    if not (isinstance(rows, list) and 2 <= len(rows) <= 12 and all(_whole(n, 1, 16) for n in rows) and len(set(rows)) == len(rows)):
        raise PackError(f"{who}: fraction_wall is the rows of a fraction wall, each how many equal parts its whole is cut into, from 1 to 16, "
                        f"such as fraction_wall = [1, 2, 4, 8]. It has 2 to 12 rows, each once.")
    if "shade" in figure:
        shade = figure["shade"] if isinstance(figure["shade"], list) else [figure["shade"]]
        found = [re.fullmatch(r"(\d+)/(\d+)", item) if isinstance(item, str) else None for item in shade]
        if not shade or any(not m or int(m[2]) not in rows or not 1 <= int(m[1]) <= int(m[2]) for m in found) or len({m[2] for m in found}) != len(found):
            raise PackError(f'{who}: shade is the parts of the wall to shade, such as shade = ["1/6", "3/8"]: that many parts of the row cut into that many. '
                            f"Each is a row of this wall, named once.")
    labels = figure.get("labels", True)
    if not (isinstance(labels, bool) or labels == "first"):
        raise PackError(f'{who}: labels is true, false or "first": whether each part has its name in it, such as 1/6. "first" names only the first part of each row.')


def _check_area_model(figure, who, langs):
    """The two things an area model multiplies. The math engine takes each apart and works out the cells."""
    sides = figure["area_model"]

    def part(value):
        if isinstance(value, bool):
            return False
        if isinstance(value, (int, float)):
            return 0 <= value <= 9999
        return isinstance(value, str) and 0 < len(value.strip()) <= 24

    def side(value):
        return 1 <= len(value) <= 4 and all(part(item) for item in value) if isinstance(value, list) else part(value)

    if not (isinstance(sides, list) and len(sides) == 2 and all(side(value) for value in sides)):
        raise PackError(f'{who}: area_model is the two things multiplied, [across, down], such as area_model = [23, 14], ["x + 3", "x + 2"] or ["2/3", "1/4"]. '
                        f"Each is a number or an expression, which the math engine takes apart by its places or its terms, or a list of 1 to 4 parts, such as [10, 10, 3].")
    if "as" in figure:
        if figure["as"] != "lattice":
            raise PackError(f'{who}: as = "lattice" draws the lattice of digits of two whole numbers. Left out, the model is a box of partial products.')
        if not all(re.fullmatch(r"\d{1,4}", str(value)) and not isinstance(value, (list, bool, float)) for value in sides):
            raise PackError(f'{who}: a lattice multiplies two whole numbers of up to 4 digits, digit by digit, such as area_model = [23, 14], as = "lattice".')
    _switch(figure, "products", who, "whether the worksheet shows the product in each cell. The key always does, worked out by the math engine")


def _check_table(figure, who, langs):
    rows = figure["table"]
    if not (isinstance(rows, list) and 2 <= len(rows) <= 13 and all(isinstance(row, list) and 2 <= len(row) <= 13 for row in rows)):
        raise PackError(f'{who}: table is 2 to 13 rows of 2 to 13 cells, such as table = [["cups", 2, 4], ["eggs", 3, "?"]].')
    if len({len(row) for row in rows}) != 1:
        raise PackError(f"{who}: every row of the table needs the same number of cells.")
    # A table of many cells is drawn with smaller ones, so what a cell holds is shorter.
    longest = 30 if len(rows[0]) <= 10 else 8
    figure["table"] = [[_label(cell, who, "a cell of the table" if longest == 30 else "a cell of a table more than 10 cells wide", langs, longest)
                        for cell in row] for row in rows]
    if figure.get("headers", "left") not in ("left", "top", "both"):
        raise PackError(f"{who}: headers is left, top or both: where the table's names are.")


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
    if len(things) > THINGS_MOST:
        raise PackError(f"A pack draws at most {THINGS_MOST} things of its own.")
    no_outline = set()
    for name, thing in things.items():
        who = f"things.{name}"
        has_parts = "parts" in thing
        has_image = "image" in thing
        if name in THINGS:
            if name in GEOMETRIC_THINGS:
                raise PackError(f"{who}: {name} is a geometric shape the kit draws and cannot be replaced. Give yours another name.")
            if not has_image:
                raise PackError(f"{who}: {name} is already a thing the kit draws. Give yours another name, or give an image stamp to theme it.")
        if name in COLOURS + SIZES + PAINTS + PART_STYLES:
            raise PackError(f"{who}: {name} already means something where a thing is named. Give yours another name.")
        if not _THING_NAME.match(name):
            raise PackError(f"{who}: a thing's name is one word of 2 to 16 small letters, such as candle.")
        if set(thing) - set(THING_SETTINGS):
            raise PackError(f"{who} takes {_listed(THING_SETTINGS)} only.")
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
    wrong = (f"{who}: objects is a whole number from 0 to 20, such as objects = 7, or a list of two to five of them, "
             f"one for each group, such as objects = [4, 3]. A group of 0 is an empty plate, and then every group lies on a plate.")
    several = isinstance(groups, list)
    if not (2 <= len(groups) <= 5 and all(_whole(n, 0, 20) for n in groups) if several else _whole(groups, 0, 20)):
        raise PackError(wrong)
    if 0 in (groups if several else [groups]) and (figure.get("scatter") or "row" in figure):
        raise PackError(f"{who}: an empty group is an empty plate, and the groups lie on plates one under another. Take scatter and row out.")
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
    wrong = (f'{who}: tally is a whole number from 1 to 60, such as tally = 7, or a chart of 2 to 6 rows, each [name, count], '
             f'such as tally = [["dogs", 7], ["cats", 4]].')
    if not isinstance(value, list):
        if not _whole(value, 1, 60):
            raise PackError(wrong)
        if "title" in figure:
            raise PackError(f"{who}: title is for a chart of named rows, not for tally marks on their own.")
        return
    for name, count in _check_rows(figure, who, langs, "tally", wrong.split(": ", 1)[1]):
        if not _whole(count, 0, 60):
            raise PackError(f"{who}: a count in a tally chart is a whole number from 0 to 60. 0 leaves the row for the student to fill.")


def _check_pictograph(figure, who, langs):
    each = figure.get("each", 1)
    if not _whole(each, 1, 100):
        raise PackError(f"{who}: each is how many one picture stands for, a whole number from 1 to 100.")
    _check_thing(figure.get("as", "circle"), who, sized=False)
    rows = _check_rows(figure, who, langs, "pictograph", 'pictograph is 2 to 6 rows, each [name, number], '
                                                         'such as pictograph = [["dogs", 4], ["cats", 3]].')
    for name, number in rows:
        if not _whole(number, 0, 10 ** 6) or 4 * number % each:
            raise PackError(f"{who}: {number} is not a number of pictures at {each} each that the page can draw. It draws whole "
                            f"pictures, and a quarter, a half or three quarters of one.")
        if -(-number // each) > 12:
            raise PackError(f"{who}: a pictograph has at most 12 pictures in a row. {number} at {each} each is {_plain(Fraction(number, each))}.")


def _check_clock(figure, who, langs):
    time = figure["clock"]
    found = _TIME.match(time) if isinstance(time, str) else None
    # With a.m. or p.m. the hour is 1 to 12. Without, it is 1 to 12 on a face, or 0 to 23 on a 24-hour clock.
    if not (time == "" or (found and (1 <= int(found[1]) <= 12 if found[3] else int(found[1]) <= 23))):
        raise PackError(f'{who}: clock is a time, in quotes: clock = "3:30" on a face, "3:30 p.m." with a.m. or p.m., '
                        f'or "15:30" on a 24-hour clock. "" is a clock with no time on it, to draw or to write.')
    if "as" in figure and figure["as"] != "digital":
        raise PackError(f'{who}: as = "digital" shows the time on a display, as it is written. Left out, the clock is a face with hands.')


def _check_money(figure, who, langs):
    money = figure["money"]
    currency = figure.get("currency", "dollar")
    if currency not in MONEY:
        raise PackError(f'{who}: currency is whose money it is: {_listed(tuple(MONEY), "or")}. Left out, it is the dollar.')
    if not (isinstance(money, list) and 1 <= len(money) <= 12):
        raise PackError(f'{who}: money is 1 to 12 coins and bills, such as money = ["quarter", "dime", 5, 1].')
    coins, notes = MONEY[currency], NOTES[currency]
    for item in money:
        if not (item in coins if isinstance(item, str) else type(item) is int and item in notes):
            raise PackError(f"{who}: a coin is {_listed(coins, 'or')}, in quotes, and a {'bill' if currency == 'dollar' else 'note'} is "
                            f"{_listed([str(note) for note in notes], 'or')}, a number of {currency}s. Not {item!r}.")
    _switch(figure, "values", who, "whether each coin has its value written on it. With values = false a coin is told by its size, its colour and its edge")


def _check_ruler(figure, who, langs):
    length = figure["ruler"]
    if not _whole(length, 1, 30):
        raise PackError(f"{who}: ruler is how many units long it is, a whole number from 1 to 30.")
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit of a ruler", langs, 8)
    marks = figure.get("marks")
    if marks is not None:
        if marks not in MARKS:
            raise PackError(f'{who}: marks cuts each unit of the ruler into parts: {_listed([chr(34) + m + chr(34) for m in MARKS], "or")}.')
        cuts = length * int(marks.split("/")[1])
        if cuts > 320:
            raise PackError(f"{who}: a ruler has at most 320 marks, and {length} units marked in parts of {marks} has {cuts}.")
    if "life_size" in figure:
        real = figure["life_size"]
        if real not in LIFE_SIZE:
            raise PackError(f'{who}: life_size prints the ruler at its true size: life_size = "in" for inches or "cm" for centimetres. '
                            f'Left out, the ruler is a picture, and an inch on it is not an inch on the paper.')
        if length > LIFE_SIZE[real]:
            raise PackError(f"{who}: a ruler at its true size is at most {LIFE_SIZE[real]} {real} long, which is what fits across the sheet. This one is {length}.")
    bars = figure.get("measure")
    if "as" in figure:
        things = figure["as"] if isinstance(figure["as"], list) else [figure["as"]]
        if bars is None:
            raise PackError(f'{who}: as says what thing is laid along the ruler, so it goes with measure, such as measure = [0, 5], as = "crayon".')
        for thing in things:
            _check_thing(thing, who, sized=False)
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


def _check_span(figure, who, langs):
    """Units laid end to end under a thing: the one number draws the thing and the units."""
    if not _whole(figure["span"], 1, 12):
        raise PackError(f"{who}: span is how many units long the thing is, a whole number from 1 to 12, such as "
                        f'span = 5, of = "crayon", with = "cube". The kit draws the thing that long and lays that many units under it, end to end.')
    for name, what in (("of", "the thing that is measured"), ("with", "the unit it is measured with")):
        if name in figure:
            if not isinstance(figure[name], str):
                raise PackError(f'{who}: {name} is {what}, a thing by name, such as {name} = "{"crayon" if name == "of" else "cube"}".')
            try:
                _check_thing(figure[name], who, sized=False)
            except PackError as error:
                raise PackError(str(error).replace(": as is what to draw", f": {name} is {what}", 1)) from None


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
    start, step = figure.get("from", 1), figure.get("step", 1)
    if not _whole(start, 0, 1000):
        raise PackError(f"{who}: from is the number in the first box of the path, a whole number from 0 to 1000. Left out, it is 1.")
    if not (_whole(step, -100, 100) and step != 0):
        raise PackError(f"{who}: step is how far each box is from the one before: 1 counts on, 5 counts in fives and -1 counts back. A whole number, not 0.")
    numbers = [start + n * step for n in range(length)]
    if numbers[-1] < 0:
        raise PackError(f"{who}: this path counts back past 0, to {numbers[-1]}. Start it higher or make it shorter.")
    if "missing" in figure:
        missing = figure["missing"]
        if not (isinstance(missing, list) and missing and all(type(n) is int and n in numbers for n in missing) and len(set(missing)) == len(missing)):
            raise PackError(f"{who}: missing lists the numbers to leave out of the path for the child to write, each a number "
                            f"of the path ({numbers[0]} to {numbers[-1]}) and each once, such as missing = [{numbers[1]}, {numbers[-1]}].")


def _check_item(item, who, langs):
    """One of the things to pick from or to match: a thing by name, a numeral, or a small picture of its own."""
    said = (f'{who}: a thing to pick or to match is a thing by name, such as "blue fish"; a whole number from 0 to 100, '
            f'printed as a numeral; or a small picture of its own, one of: {", ".join(INSIDE)}, such as '
            f'{{ objects = 3, as = "frog" }}; or something written, {{ label = "three" }}.')
    if isinstance(item, str):
        return _check_thing(item, who)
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
    if "as" in figure:
        # Two columns of written things: expressions, numbers or words, with room between them to draw the lines.
        if figure["as"] != "text":
            raise PackError(f'{who}: as = "text" makes match two columns of written things, such as '
                            f'match = [["2(x + 3)", "x + x"], ["2x", "2x + 6"]], as = "text". Left out, the rows are things the kit draws.')
        if not (isinstance(rows, list) and len(rows) == 2 and all(isinstance(row, list) and 2 <= len(row) <= 8 for row in rows)):
            raise PackError(f'{who}: match with as = "text" is two columns of 2 to 8 written things each, the one on the left '
                            f'and the one on the right, such as match = [["3/4", "1/2"], ["0.5", "0.75"]].')
        for row in rows:
            for item in row:
                if _label(item, who, "a thing to match", langs, 30) == "":
                    raise PackError(f"{who}: each thing to match is written out: none is empty.")
        return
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
    if not (isinstance(names, list) and 3 <= len(names) <= 12 and all(isinstance(name, str) or _whole(name, 0, 9999) for name in names)):
        raise PackError(f'{who}: pattern is three to twelve things in a row, with "?" where the child draws what goes '
                        f'there, such as pattern = ["red circle", "blue square", "red circle", "?"]. A pattern of numbers is whole numbers: pattern = [2, 4, 6, "?"].')
    ring = figure.get("ring")
    if ring is not None and ring not in ("unit", "mistake"):
        raise PackError(f'{who}: ring is "unit", to ring the part of the pattern that repeats, or "mistake", to ring the thing that breaks it. The math engine finds either.')
    if any(not isinstance(name, str) for name in names) and any(isinstance(name, str) and name != "?" for name in names):
        raise PackError(f'{who}: a pattern is things or it is numbers, not both in one row.')
    blanks = names.count("?")
    if "ask" in figure and figure["ask"] not in ("unit", "mistake"):
        raise PackError(f'{who}: ask is "unit" or "mistake": what the child rings in a pattern that shows every thing. The key rings the checked answer.')
    if "ask" in figure and (blanks or ring):
        raise PackError(f'{who}: a pattern that asks for its {figure["ask"]} shows every thing, with no "?", and no ring: the key rings the checked answer.')
    # A pattern to find the unit of, or the mistake in, shows every thing, and so may one ringed to show its unit; any
    # other asks for one to three things.
    if not (1 <= blanks <= 3 or (blanks == 0 and ("ask" in figure or ring))):
        raise PackError(f'{who}: a pattern needs a "?" where the child draws what goes there: one, two or three of them. '
                        f'One that shows every thing asks the child to ring the part that repeats, ask = "unit", or the thing '
                        f'that breaks it, ask = "mistake".')
    if len(names) - blanks < 2:
        raise PackError(f"{who}: a pattern shows at least two things before it asks for one.")
    for name in names:
        if name != "?" and isinstance(name, str):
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
    if not (isinstance(items, list) and 1 <= len(items) <= 80 and all(isinstance(item, dict) for item in items)):
        raise PackError(f'{who}: scene is 1 to 80 things set down where you say, each a table that says what it is and '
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
            # A label of a scene stands on its own, where the scene leaves it room: a coordinate pair, a set's name.
            item["label"] = _label(item["label"], where, "a label", langs, 24)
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
    if not (isinstance(parts, list) and 2 <= len(parts) <= 12 and all(isinstance(part, str) or _whole(part, 0, 100) for part in parts)):
        raise PackError(f'{who}: spinner lists its 2 to 12 parts, from the top and clockwise. Each is a whole number '
                        f'from 0 to 100, a colour by name, or a thing by name, such as spinner = [1, 2] or '
                        f'spinner = ["red", "blue", "red", "green"]. The parts are equal unless sizes says how large each is.')
    for part in parts:
        if isinstance(part, str) and part not in COLOURS:
            _check_thing(part, who)
    if "sizes" in figure:
        sizes = figure["sizes"]
        if not (isinstance(sizes, list) and len(sizes) == len(parts) and all(_whole(size, 1, 100) for size in sizes)):
            raise PackError(f"{who}: sizes says how large each part of the spinner is, a whole number from 1 to 100 for each "
                            f"of its {len(parts)} parts in turn, such as sizes = [3, 2, 1]: a part is its share of their sum.")
        if min(sizes) * 40 < sum(sizes):
            raise PackError(f"{who}: the smallest part of the spinner is less than a fortieth of it, too thin to see. "
                            f"Give sizes that are nearer one another.")


def _check_axes(figure, who, langs, what, longest):
    if "axes" in figure:
        axes = figure["axes"]
        if not (isinstance(axes, list) and len(axes) == 2):
            raise PackError(f"{who}: {what}")
        figure["axes"] = [_label(axis, who, "the name of an axis", langs, longest) for axis in axes]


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


def _check_bar_graph(figure, who, langs):
    """A bar graph drawn from its data: one bar to a name, two or three side by side, or up to four stacked into one.
    A bar of 0 is left for the student to draw."""
    first = figure["bar_graph"][0] if isinstance(figure["bar_graph"], list) and figure["bar_graph"] else None
    for name in ("stacked", "share", "joined", "flat"):
        if not isinstance(figure.get(name, False), bool):
            raise PackError(f"{who}: {name} is true or false: " + {
                "stacked": "whether the numbers of a name are stacked into one bar.",
                "share": "whether every stacked bar is drawn as 100%, each part its share.",
                "joined": "whether the bars touch, as in a histogram.",
                "flat": "whether the bars lie on their side, running from one line at the left. Left out, they stand."}[name])
    stacked, share = figure.get("stacked", False), figure.get("share", False)
    many = len(first) - 1 if isinstance(first, list) and 3 <= len(first) <= (5 if stacked else 4) else 1
    rows = _check_rows(figure, who, langs, "bar_graph", 'bar_graph is 2 to 8 bars, each [name, number], such as '
                       'bar_graph = [["dogs", 7], ["cats", 4]]. For two or three bars to a name, give every name that '
                       'many numbers, such as ["Mon", 20, 15], and a legend. With stacked = true a name takes two to four '
                       'numbers, stacked into one bar.', most=8, numbers=many)
    counts = [_number(number, who, "the height of a bar") for row in rows for number in row[1:]]
    if not all(abs(number) <= 1_000_000_000 for number in counts):
        raise PackError(f"{who}: a bar stands for a number up to a billion, above 0 or below it. 0 leaves the bar for the student to draw.")
    if many == 1 and "legend" in figure:
        raise PackError(f'{who}: legend goes with two or three numbers to a name, such as ["Mon", 20, 15]. With one bar '
                        f'to a name, axes says what the bars are.')
    if stacked and many == 1:
        raise PackError(f'{who}: stacked = true stacks the numbers of a name into one bar, so every name takes two to four '
                        f'numbers, such as ["Grade 6", 12, 18], and a legend says what each part is.')
    if share and not stacked:
        raise PackError(f"{who}: share = true draws every stacked bar as 100%, so it goes with stacked = true.")
    if many > 1:
        legend = figure.get("legend")
        if not (isinstance(legend, list) and len(legend) == many):
            raise PackError(f'{who}: legend names what each bar of a name stands for, in turn: {many} of them here, such '
                            f'as legend = ["Grade 3", "Grade 4"].')
        figure["legend"] = [_label(name, who, "a name in the legend", langs, 16) for name in legend]
        if not stacked and len(counts) > 12:
            raise PackError(f"{who}: a bar graph with {many} bars to a name has at most 12 bars in all, and {len(rows)} "
                            f"names make {len(counts)}.")
        if figure.get("joined"):
            raise PackError(f"{who}: joined is for one bar to a name, as in a histogram.")
    if stacked and any(number < 0 for number in counts):
        raise PackError(f"{who}: a part of a stacked bar stands for a number that is 0 or more.")
    if "unit" in figure:
        unit = figure["unit"]
        if share:
            raise PackError(f"{who}: with share = true the scale is in percent already, so it takes no unit.")
        if not (isinstance(unit, str) and 1 <= len(unit) <= 4 and not re.search(r"[\d<>&\s]", unit)):
            raise PackError(f'{who}: unit is written with every number of the scale: "$" before it, and "%" or another '
                            f'unit of up to 4 characters after it, such as unit = "$".')
    step = _number(figure.get("step", 20 if share else 1), who, "step")
    if not 0 < step <= 1_000_000_000:
        raise PackError(f'{who}: step is what each line of the scale counts, a number above 0, such as step = 5 or step = "0.5". Left out, it is 1.')
    # Stacked, a name has one bar, as tall as its numbers together. As a share, every bar is 100.
    heights = [sum(_number(number, who, "the height of a bar") for number in row[1:]) for row in rows] if stacked else counts
    if share:
        if any(height == 0 for height in heights):
            raise PackError(f"{who}: with share = true every bar is drawn as 100%, so the numbers of each name add up to more than 0.")
        if "top" in figure or "from" in figure or (100 / step).denominator != 1 or 100 / step > 12:
            raise PackError(f"{who}: with share = true the scale runs from 0% to 100%, so there is no top and no from, and step "
                            f"cuts 100 into at most 12 whole steps, such as step = 10, 20 or 25. Left out, it is 20.")
        _check_axes(figure, who, langs, 'axes names the two sides of the graph, [what the bars are, what the scale counts], '
                                        'such as axes = ["Grade", "Share of students"].', 24)
        return
    tallest, least = max(heights), min(heights)
    if least < 0 and "from" in figure:
        raise PackError(f"{who}: from is where the scale starts when no bar is below it. With a bar below 0 the scale starts "
                        f"at the first line at or below the lowest bar.")
    start = _number(figure.get("from", 0), who, "from")
    if not 0 <= start <= 1_000_000_000 or any(0 < number < start for number in heights):
        raise PackError(f"{who}: from is where the scale starts when that is not 0, a number no bar is below, such as "
                        f"from = 500 for bars of 520 and 540. The break in the scale is marked. Left out, it is 0.")
    if least < 0:
        start = step * (least // step)
    if tallest <= start and "top" not in figure:
        raise PackError(f"{who}: Every bar is 0, so say where the scale ends, such as top = 10.")
    top = _number(figure["top"], who, "top") if "top" in figure else max(start + step, start - (-(tallest - start) // step) * step)
    if not (top <= 1_200_000_000 and top > start and ((top - start) / step).denominator == 1 and top >= tallest):
        raise PackError(f"{who}: top is the number the scale ends on: a whole number of steps of {_plain(step)}"
                        f"{f' above {_plain(start)}' if start else ''}, and at least the tallest bar, {_plain(tallest)}. Left out, it is the "
                        f"first line at or above the tallest bar.")
    if (top - start) / step > 12:
        raise PackError(f"{who}: a scale from {_plain(start)} to {_plain(top)} in steps of {_plain(step)} would have {_plain((top - start) / step)} lines, and a bar "
                        f"graph has at most 12. Use a larger step, such as step = {_quoted(_round_step((top - start) / 10))}.")
    _check_axes(figure, who, langs, 'axes names the two sides of the graph, [what the bars are, what the scale counts], '
                                    'such as axes = ["Pet", "Children"].', 24)


def _round_step(least):
    """The first step at or above a number that a scale reads well in: 1, 2, 5 or 10 times a power of ten."""
    least, power = Fraction(least), Fraction(1)
    while power > least:
        power /= 10
    while power * 10 <= least:
        power *= 10
    return next(power * times for times in (1, 2, 5, 10) if power * times >= least)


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


def _check_solid(figure, who, langs, part=False):
    """A solid drawn in proportion, with its measurements written on it."""
    kind = figure.get("solid")
    names = tuple(name for name in SOLIDS if not (part and name in ("stack", "row", "slices")) and not (part == "stack" and name == "sphere"))
    if not (isinstance(kind, str) and kind in names):
        raise PackError(f'{who}: solid is one of: {", ".join(names)}, in quotes, such as solid = "cylinder". A box, a '
                        f'rectangular prism, is its own picture: box = [5, 2, 3].')
    if kind in ("stack", "row"):
        return _check_stack(figure, who, langs, kind)
    if kind == "slices":
        return _check_slices(figure, who, langs)
    takes, across = SOLIDS[kind], "radius" in SOLIDS[kind]
    extras = () if part else ("unit",) + tuple(name for name in ("water", "cut") if kind in SOLID_EXTRAS[name])
    extras += tuple(name for name in ("flip", "oblique") if kind in SOLID_EXTRAS[name])
    if any(key in figure and key not in takes + extras for key in PICTURES["solid"]) or (part and set(figure) - set(PICTURES["solid"]) - {"solid"}):
        raise PackError(f"{who}: a {kind} takes {_listed(takes + extras)} only.")
    if "radius" in figure and "diameter" in figure:
        raise PackError(f"{who}: give radius or diameter, not both. The picture draws the one you give.")
    # How a prism or a pyramid is given: the old way by base and height, or by the shape it stands on.
    ways = [name for name in ("triangle", "trapezoid", "sides") if name in figure]
    if len(ways) > 1:
        raise PackError(f"{who}: a {kind} is given one way: by {_listed(ways, 'or')}, not by several.")
    way = ways[0] if ways else ""
    needs = [key for key in takes if key not in ("radius", "diameter", "slant", "top", "triangle", "trapezoid", "sides")]
    if kind == "prism" and way in ("triangle", "trapezoid"):
        needs = [way, "length"]
    elif kind == "prism" and way == "sides":
        needs = ["sides", "base", "height"]
    elif kind == "frustum":
        needs = ["top", "height"]
    if any(key not in figure for key in needs) or (across and "radius" not in figure and "diameter" not in figure):
        said = "radius or diameter" + (f", and {_listed(needs)}" if needs else "") if across else _listed(needs)
        raise PackError(f"{who}: a {kind} needs {said}." + (' A prism on another shape gives it instead: triangle = [3, 4, 5], '
                                                           'trapezoid = [8, 4, 3] or sides = 6.' if kind == "prism" and not way else ""))
    if kind == "prism" and way in ("triangle", "trapezoid") and "base" in figure:
        raise PackError(f"{who}: a prism on a {way} is given by {way} and length, and takes no base.")
    if kind == "prism" and way == "sides" and "length" in figure:
        raise PackError(f"{who}: a prism that stands on a regular base is given by sides, base and height, and takes no length.")
    if "sides" in figure and figure["sides"] not in ((3, 5, 6, 8) if kind == "pyramid" else (3, 5, 6, 8)):
        raise PackError(f"{who}: sides is how many sides the regular base has: 3, 5, 6 or 8. Left out, a pyramid stands on a "
                        f"square or a rectangle, and a prism lies on a triangle.")
    sizes, written = {}, []
    for key in takes:
        if key not in figure or key == "sides":
            continue
        value = figure[key]
        if key in ("triangle", "trapezoid"):
            if not (isinstance(value, list) and len(value) == 3):
                raise PackError(f"{who}: {key} is three numbers: " + ("the sides of the triangle the prism lies on, the one along "
                                "the floor first, such as triangle = [4, 5, 3]." if key == "triangle" else
                                "the bottom, the top and the height of the trapezoid, such as trapezoid = [8, 4, 3]."))
        elif key == "base" and kind == "prism" and isinstance(value, list):
            raise PackError(f"{who}: base is the base of its triangle, one number, such as base = 6. length is how far the prism runs back.")
        elif key == "base" and isinstance(value, list) and (len(value) != 2 or way == "sides"):
            raise PackError(f"{who}: base is the side of a square base, or [length, width] for one that is not square, "
                            f"such as base = 6 or base = [6, 4].")
        elif key == "slant" and isinstance(value, list) and not (kind == "pyramid" and isinstance(figure.get("base"), list) and len(value) == 2):
            raise PackError(f"{who}: slant is one number. A pyramid on a base that is not square has two, [front, side], "
                            f'such as slant = [5, "5.66"] with base = [8, 6].')
        elif key not in ("base", "slant") and isinstance(value, list):
            raise PackError(f"{who}: {key} is one number.")
        sizes[key] = []
        for side in value if isinstance(value, list) else [value]:
            written.append(side)
            if isinstance(side, str) and side.strip() == "?":
                sizes[key].append(None)
                continue
            if type(side) not in (int, float, str):
                raise PackError(f'{who}: {key} is a number above 0, up to 10000, or "?" for the one the problem asks for.')
            if isinstance(side, str) and re.search(r"[A-Za-z]", side) and len(side.strip()) <= 8:
                sizes[key].append(None)
                continue
            number = _number(side, who, key)
            if not 0 < number <= 10000:
                raise PackError(f'{who}: {key} is a number above 0, up to 10000, or "?" for the one the problem asks for.')
            sizes[key].append(float(number))
    if _asked(written) > 1:
        raise PackError(f'{who}: only one measurement can be "?", the one the problem asks for.')
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit", langs, 8)
    for name in ("flip", "oblique"):
        if name in figure and not isinstance(figure[name], bool):
            raise PackError(f"{who}: {name} is true or false.")
    if figure.get("oblique") and (way in ("triangle", "trapezoid") or (kind == "prism" and not way)):
        raise PackError(f"{who}: oblique leans a solid that stands on its base: a cylinder, a cone, a pyramid, or a prism given by sides.")
    tri = sizes.get("triangle")
    if tri and all(tri):
        a, b, c = tri
        if a + b <= c or a + c <= b or b + c <= a:
            raise PackError(f"{who}: no triangle has the sides {_listed([f'{side:g}' for side in tri])}: the two shorter together "
                            f"are no longer than the longest.")
        tall = sizes.get("height", [None])[0]
        if tall:
            s = (a + b + c) / 2
            true = 2 * (s * (s - a) * (s - b) * (s - c)) ** 0.5 / a
            if abs(tall - true) > max(0.1, true / 200):
                raise PackError(f"{who}: height is how high the triangle stands on its first side. With these sides it is "
                                f"{true:.3g}, not {figure['height']}. Round it to a tenth, or leave it out.")
    # A slant height is written on the picture, so it has to be the one the other measurements make.
    radius = sizes.get("radius", [None])[0] or (sizes.get("diameter", [None])[0] or 0) / 2
    tall, slants, base = sizes.get("height", [None])[0], sizes.get("slant", []), sizes.get("base", [None])
    halves = []
    if kind == "frustum":
        over = sizes.get("top", [None])[0]
        halves = [abs(radius - over)] if radius and over else []
    elif across:
        halves = [radius] if radius else []
    elif kind == "pyramid" and way == "sides":
        halves = [base[0] / (2 * math.tan(math.pi / figure["sides"]))] if base[0] else []
    elif kind == "pyramid":
        # From the tip down the front face, the foot is half the width away, and down the side face half the length.
        halves = [(base[-1] or 0) / 2, (base[0] or 0) / 2]
    for which, slant in enumerate(slants):
        half = halves[which] if which < len(halves) else None
        if slant and tall and half:
            true = (tall ** 2 + half ** 2) ** 0.5
            if abs(slant - true) > max(0.1, true / 200):
                given = figure["slant"][which] if isinstance(figure["slant"], list) else figure["slant"]
                raise PackError(f"{who}: slant is how far it is from the tip straight down a side to the edge of the base"
                                f"{', at the middle of the front edge' if kind == 'pyramid' and which == 0 else ', at the middle of the side edge' if kind == 'pyramid' else ''}. "
                                f"With these it is {true:.3g}, not {given}. Round it to a tenth, or leave it out.")
    if "water" in figure:
        water = figure["water"]
        depth = water if not isinstance(water, list) else water[0] if len(water) == 2 else None
        if isinstance(water, list) and len(water) != 2:
            raise PackError(f'{who}: water is how deep the water stands, such as water = 12, or [depth, label of the radius of '
                            f'its surface], such as water = ["h", "r"].')
        deep = _measure(depth, who, "water")
        if isinstance(water, list):
            water[1] = _label(water[1], who, "the label of the water's radius", langs)
        if kind == "hemisphere" and not figure.get("flip"):
            raise PackError(f"{who}: water stands in a hemisphere that is a bowl: flip = true.")
        limit = tall if kind != "hemisphere" else radius
        if deep is not None and limit and deep > limit:
            raise PackError(f"{who}: water is how deep the water stands, which is no deeper than the solid is high.")
    if "cut" in figure:
        flat = kind not in SLANTED
        if figure["cut"] not in (("parallel", "perpendicular") if flat else ("parallel", "perpendicular", "slanted")):
            raise PackError(f'{who}: cut is how a flat sheet cuts the {kind}: "parallel" to its base, "perpendicular" to its base '
                            f'through its middle' + ('' if flat else ', or "slanted"') + '. The check names the shape the cut '
                            f'leaves with cut(figure).' + (f' The shape a slanted cut leaves on a {kind} depends on where it '
                                                           f'runs, so the kit draws none.' if flat else ''))
        if "water" in figure or figure.get("oblique"):
            raise PackError(f"{who}: a solid is drawn with a cut or with {'water' if 'water' in figure else 'a lean'}, not both.")


def _check_stack(figure, who, langs, name):
    """Two or three solids at one scale: one on another, a stack, or side by side, a row."""
    if set(figure) - {"solid", name, "unit"}:
        raise PackError(f"{who}: a {name} takes solid, {name} and unit only. Each solid of it has its own measurements.")
    parts = figure.get(name)
    how = (f'{who}: stack lists two or three solids from the bottom up, each a table such as '
           f'{{ solid = "cylinder", radius = 3, height = 8 }} or {{ box = [6, 6, 4] }}: '
           f'stack = [{{ solid = "cone", radius = 3, height = 8, flip = true }}, {{ solid = "hemisphere", radius = 3 }}].'
           if name == "stack" else
           f'{who}: row lists two or three solids from left to right, drawn at one scale, each a table such as '
           f'{{ solid = "cylinder", radius = 3, height = 8 }} or {{ box = [6, 6, 4] }}: '
           f'row = [{{ solid = "cylinder", radius = 2, height = 4 }}, {{ solid = "cylinder", radius = 4, height = 8 }}].')
    if not (isinstance(parts, list) and 2 <= len(parts) <= 3 and all(isinstance(part, dict) for part in parts)):
        raise PackError(how)
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit", langs, 8)
    for place, part in enumerate(parts, 1):
        where = f"{who}, solid {place} of the {name}"
        if "box" in part:
            if set(part) != {"box"} or not (isinstance(part["box"], list) and len(part["box"]) == 3):
                raise PackError(f"{where}: a box in a {name} is its three edges and nothing else, such as {{ box = [6, 6, 4] }}.")
            for value in part["box"]:
                _measure(value, where, "an edge of the box")
            continue
        if "solid" not in part:
            raise PackError(how)
        if name == "stack" and part.get("solid") == "prism" and "sides" not in part:
            raise PackError(f"{where}: a prism in a stack stands on a regular base: sides, base and height.")
        _check_solid(part, where, langs, part=name)


def _check_geometry(figure, who, langs):
    """A diagram built from its points: triangles from their measures, circles, angles and their marks. The math engine works
    out where everything goes, and web/core.js reads the steps: a step that cannot be built is refused by the answer
    check. Here each step is checked for what it is and for the settings it takes."""
    steps = figure["geometry"]
    if not (isinstance(steps, list) and 1 <= len(steps) <= 60 and all(isinstance(step, dict) for step in steps)):
        raise PackError(f'{who}: geometry is 1 to 60 steps, each a table that makes points or draws with them, such as '
                        f'geometry = [{{ triangle = "ABC", sides = [3, 4, 5] }}, {{ right = "BAC" }}, {{ segment = "BC", label = "?" }}].')
    if not isinstance(figure.get("to_scale", True), bool):
        raise PackError(f"{who}: to_scale is true or false. false says the diagram is a sketch: its labels are to be "
                        f"believed and its lengths are not, so the math engine does not hold the labels to what is drawn.")

    def measure(value):
        return (type(value) in (int, float) or (isinstance(value, str) and value.strip() != "")) and value is not True and value is not False

    def spot(value):
        return (isinstance(value, str) and value.strip() != "") or (isinstance(value, list) and len(value) == 2 and all(measure(v) for v in value))
    for place, step in enumerate(steps, 1):
        where = f"{who}, step {place} of the diagram"
        # A triangle given by two sides takes the angle between them: a setting of it, and no step of its own.
        kinds = [kind for kind in GEOMETRY_STEPS if kind in step and not (kind == "angle" and "triangle" in step)]
        if len(kinds) != 1:
            raise PackError(f'{where} says what it is with one of: {", ".join(GEOMETRY_STEPS)}. For example, '
                            f'{{ segment = "AB", label = "5 cm" }}.')
        kind = kinds[0]
        if set(step) - {kind} - set(GEOMETRY_STEPS[kind]):
            raise PackError(f"{where}: {'an' if kind[0] in 'aeiou' else 'a'} {kind} takes {_listed((kind,) + GEOMETRY_STEPS[kind])} only.")
        if kind == "text":
            step["text"] = _label(step["text"], where, "the text", langs, 16)
        elif not (isinstance(step[kind], str) and step[kind].strip()):
            raise PackError(f'{where}: {kind} names its points, in quotes: a letter for each, such as {kind} = '
                            f'"{"A" if kind in ("point", "dot", "circle") else "AB" if kind in ("segment", "ray", "line") else "ABC"}".')
        if "label" in step:
            step["label"] = _label(step["label"], where, "a label", langs, 16)
        if "name" in step and kind == "angle":
            # An angle known by a number or a letter, as angle 1 is in a proof: written in the angle, and not its size.
            if "label" in step or not (isinstance(step["name"], (str, int)) and not isinstance(step["name"], bool) and 1 <= len(str(step["name"]).strip()) <= 3):
                raise PackError(f'{where}: name is what the angle is known by, a number or a letter of up to three characters, such as '
                                f'name = "1", written in the angle in place of a size. An angle has a name or a label, not both.')
        if "fill" in step and step["fill"] is not True and step["fill"] not in COLOURS:
            raise PackError(f'{where}: fill is true, for a light tint, or a colour by name ({", ".join(COLOURS)}). Left out, '
                            f'the shape is only its outline.')
        if "as" in step and step["as"] != "dashed" and not (kind == "circle" and step["as"] == "hidden"):
            raise PackError(f'{where}: as is "dashed", for a line of dashes' + (', or "hidden", for a circle to build with that is not drawn' if kind == "circle" else '')
                            + '. Left out, the line is plain.')
        for name in ("flip", "reflex"):
            if name in step and not isinstance(step[name], bool):
                raise PackError(f"{where}: {name} is true or false.")
        for name in ("far", "turn", "side", "radius", "angle", "wide"):
            if name in step and not measure(step[name]):
                raise PackError(f'{where}: {name} is a number, such as {name} = 5 or {name} = "2 1/2".')
        for name, counts in (("sides", (2, 3)), ("angles", (2,))):
            if name in step and not (isinstance(step[name], list) and len(step[name]) in counts and all(measure(v) for v in step[name])):
                raise PackError(f'{where}: {name} is a list of {" or ".join(str(count) for count in counts)} numbers, such as '
                                f'{name} = {"[3, 4, 5]" if name == "sides" else "[40, 75]"}.')
        for name in ("ticks", "arrows", "arcs", "which"):
            if name in step and (type(step[name]) is not int or not 1 <= step[name] <= (2 if name == "which" else 3)):
                raise PackError(f"{where}: {name} is a whole number from 1 to {2 if name == 'which' else 3}.")
        for name in ("from", "toward", "along", "square", "mid", "on", "through", "name"):
            if name in step and not (isinstance(step[name], str) and step[name].strip()):
                raise PackError(f'{where}: {name} names points, in quotes, such as {name} = "{"A" if name in ("from", "toward", "through") else "O" if name in ("on", "name") else "AB"}".')
        for name in ("part", "foot", "meet", "tangent"):
            if name in step and not (isinstance(step[name], list) and len(step[name]) == 2 and all(measure(v) for v in step[name])):
                raise PackError(f'{where}: {name} is a list of two, such as '
                                + {"part": 'part = ["AB", "1/3"]', "foot": 'foot = ["C", "AB"]', "meet": 'meet = ["AB", "CD"]', "tangent": 'tangent = ["P", "O"]'}[name] + ".")
        if "less" in step and not (isinstance(step["less"], list) and 1 <= len(step["less"]) <= 6 and all(isinstance(v, str) and v.strip() for v in step["less"])):
            raise PackError(f'{where}: less lists what is cut out of the shape, each by its points or as a circle, such as '
                            f'less = ["circle O"] or less = ["PQR"].')
        if "at" in step:
            places = step["at"]
            many = kind == "polygon"
            if not ((many and isinstance(places, list) and 3 <= len(places) <= 12 and all(isinstance(p, list) and spot(p) for p in places))
                    or (not many and spot(places))):
                raise PackError(f'{where}: at is ' + ('a place for each corner in turn, such as at = [[0, 0], [6, 0], [6, 4], [0, 4]].' if many
                                                      else 'a place, [across, up], such as at = [0, 0], or a point by its name, such as at = "M".'))


def _check_cubes(figure, who, langs):
    """A solid of unit cubes by its layout, or one view of it."""
    layout = figure.get("cubes")
    if not (isinstance(layout, list) and 1 <= len(layout) <= 6 and all(
            isinstance(row, list) and 1 <= len(row) <= 6 and len(row) == len(layout[0]) and all(_whole(n, 0, 6) for n in row) for row in layout)
            and any(n for row in layout for n in row)):
        raise PackError(f"{who}: cubes is the layout of a solid of unit cubes: one to six rows from the back to the front, each "
                        f"as long as the others, with how many cubes stand at each spot from left to right, 0 to 6, such as "
                        f"cubes = [[2, 1, 1], [1, 0, 0]]. The check counts them with building(figure.cubes).cubes.")
    if "view" in figure and figure["view"] not in ("front", "side", "top"):
        raise PackError(f'{who}: view draws the squares seen from one side in place of the solid: "front", "side", which is the '
                        f'right side, or "top".')


NETS = {"box": ("edges",), "cube": ("edge",), "cylinder": ("radius", "height", "around"), "cone": ("radius", "slant"),
        "pyramid": ("base", "slant", "sides"), "prism": ("triangle", "length")}


def _check_net(figure, who, langs):
    """A net: the faces of a solid laid flat from its own measures, or squares joined edge to edge."""
    kind = figure.get("net")
    if isinstance(kind, list):
        if not (1 <= len(kind) <= 6 and all(isinstance(row, list) and 1 <= len(row) <= 6 and len(row) == len(kind[0])
                                              and all(n in (0, 1) and type(n) is int for n in row) for row in kind)
                and 2 <= sum(n for row in kind for n in row) <= 12):
            raise PackError(f"{who}: a net of squares is one to six rows from the top, each as long as the others, with 1 where "
                            f"a square is and 0 where none is, such as net = [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]]. "
                            f"The check asks whether it folds into a cube with folds(figure.net).")
        if set(figure) - {"net"}:
            raise PackError(f"{who}: a net of squares takes no other setting.")
        return
    if not (isinstance(kind, str) and kind in NETS):
        raise PackError(f'{who}: net is the solid whose faces are laid flat, one of: {", ".join(NETS)}, such as '
                        f'net = "box" with edges = [2, 3, 4]; or squares, such as net = [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]].')
    takes = NETS[kind]
    if any(key in figure and key not in takes + ("unit", "labels") for key in PICTURES["net"]):
        raise PackError(f"{who}: the net of a {kind} takes {_listed(takes + ('unit', 'labels'))} only.")
    needs = [key for key in takes if key not in ("around", "sides")]
    if any(key not in figure for key in needs):
        raise PackError(f"{who}: the net of a {kind} needs {_listed(needs)}.")
    written, sizes = [], {}
    for key in needs:
        value, lists = figure[key], {"edges": 3, "triangle": 3}
        if key in lists and not (isinstance(value, list) and len(value) == lists[key]):
            raise PackError(f"{who}: {key} is three numbers, such as {key} = [3, 4, 5].")
        if key == "base" and isinstance(value, list) and (len(value) != 2 or "sides" in figure):
            raise PackError(f"{who}: base is the side of the base, or [length, width] for one that is not square.")
        if key == "slant" and isinstance(value, list) and not (isinstance(figure.get("base"), list) and len(value) == 2):
            raise PackError(f'{who}: slant is one number. A pyramid on a base that is not square has two, [front, side].')
        if key not in lists and key not in ("base", "slant") and isinstance(value, list):
            raise PackError(f"{who}: {key} is one number.")
        sizes[key] = [_measure(one, who, key) for one in (value if isinstance(value, list) else [value])]
        written += value if isinstance(value, list) else [value]
    if _asked(written) > 1:
        raise PackError(f'{who}: only one measurement can be "?", the one the problem asks for.')
    if "sides" in figure and figure["sides"] not in (3, 5, 6):
        raise PackError(f"{who}: sides is how many sides the regular base of the pyramid has: 3, 5 or 6. Left out, it stands on a square or a rectangle.")
    if "around" in figure:
        figure["around"] = _label(figure["around"], who, "around, what is written on the long side of the rectangle", langs)
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit", langs, 8)
    if "labels" in figure and not isinstance(figure["labels"], bool):
        raise PackError(f"{who}: labels is true or false: false draws the net with nothing written on it.")
    known = {key: [float(n) if n is not None else None for n in value] for key, value in sizes.items()}
    if kind == "cone" and all(known["radius"] + known["slant"]) and known["radius"][0] >= known["slant"][0]:
        raise PackError(f"{who}: the slant height of a cone is longer than its radius.")
    if kind == "prism" and all(known["triangle"]):
        a, b, c = known["triangle"]
        if a + b <= c or a + c <= b or b + c <= a:
            raise PackError(f"{who}: no triangle has the sides {_listed([f'{side:g}' for side in known['triangle']])}.")
    if kind == "pyramid":
        base, slants = known["base"], known["slant"]
        count = figure.get("sides", 4)
        # A face reaches the middle of the base only where its slant height is more than the way there.
        ways = [base[-1] and base[-1] / 2, base[0] and base[0] / 2] if count == 4 else [base[0] and base[0] / (2 * math.tan(math.pi / count))]
        for which, slant in enumerate(slants):
            if slant and ways[which] and slant <= ways[which]:
                raise PackError(f"{who}: with a slant height of {slant:g} the faces would not meet over the base: it is "
                                f"{ways[which]:g} from that side of the base to its middle, and the slant height is more.")


TILES_SHOW = ("tiles", "lines", "outline")


def _check_tiles(figure, who, langs):
    """Tiles set side by side. The page sets each one, and says where they overlap or leave a gap."""
    tiles = figure.get("tiles")
    how = (f'{who}: tiles lists one to forty tiles, each a table that names it, such as {{ tile = "hexagon" }}. The first '
           f'lies at the start, and each one after is set against a side of one before it, as '
           f'{{ tile = "triangle", join = [1, 2] }} is against side 2 of the first, or where its first corner goes, as '
           f'{{ tile = "triangle", at = [1, 0], turn = 60 }}.')
    if not (isinstance(tiles, list) and 1 <= len(tiles) <= 40 and all(isinstance(one, dict) and isinstance(one.get("tile"), str) for one in tiles)):
        raise PackError(how)
    for place, one in enumerate(tiles, 1):
        mine = f"{who}, tile {place}"
        extra = set(one) - {"tile", "at", "turn", "join", "slide", "flip", "colour", "size"}
        if extra:
            raise PackError(f"{mine}: a tile takes tile, at, turn, join, slide, flip, colour and size, and not {_listed(sorted(extra))}.")
        if "join" in one and ("at" in one or "turn" in one):
            raise PackError(f"{mine}: a tile is set against another with join, or by at and turn, not both.")
        if "join" in one and not (isinstance(one["join"], list) and len(one["join"]) in (2, 3) and all(_whole(n, 1, 40) for n in one["join"])):
            raise PackError(f"{mine}: join is [tile, its side] or [tile, its side, this tile's side], whole numbers counted from 1, "
                            f"such as join = [1, 2]. Sides are counted anticlockwise from a tile's first corner.")
        if "at" in one and not (isinstance(one["at"], list) and len(one["at"]) == 2 and all(type(n) in (int, str) for n in one["at"])):
            raise PackError(f'{mine}: at is where its first corner goes, [across, up], such as at = [1, 0] or at = ["1/2", "√3/2"].')
        for name in ("turn", "slide"):
            if name in one and type(one[name]) not in (int, str):
                raise PackError(f'{mine}: {name} is a number, such as {name} = {"60" if name == "turn" else "1"}. Write one with a point in quotes.')
        if "flip" in one and not isinstance(one["flip"], bool):
            raise PackError(f"{mine}: flip is true or false.")
        if "colour" in one and one["colour"] not in COLOURS:
            raise PackError(f"{mine}: colour is one of: {', '.join(COLOURS)}.")
        if "size" in one and not (isinstance(one["size"], list) and len(one["size"]) == 2 and all(type(n) in (int, str) for n in one["size"])):
            raise PackError(f"{mine}: size is [across, up], for a rectangle or a right triangle, such as size = [2, 1].")
    if "show" in figure and figure["show"] not in TILES_SHOW:
        raise PackError(f'{who}: show is "tiles", each in its colour, "lines", the tiles with no colour, or "outline", only the '
                        f'outline of the shape they make.')
    if "loose" in figure and not isinstance(figure["loose"], bool):
        raise PackError(f"{who}: loose is true or false: true says the tiles lie apart and make no one shape.")


SLICES = ("square", "semicircle", "triangle", "right triangle")


def _check_slices(figure, who, langs):
    """A solid on a region of the floor whose every slice across is one shape."""
    if set(figure) - {"solid", "between", "from", "to", "slice"}:
        raise PackError(f"{who}: a solid of slices takes between, from, to and slice only.")
    between = figure.get("between")
    if not (isinstance(between, list) and len(between) == 2 and "from" in figure and "to" in figure):
        raise PackError(f'{who}: a solid of slices stands on the region between two graphs: between = ["sqrt(x)", 0], '
                        f'from = 0, to = 4, and slice, the shape of every slice across it.')
    figure["between"] = [_expression(one, who, "between, two functions of x", 'between = ["sqrt(x)", 0]', numbers=True) for one in between]
    low, high = (_plot_number(figure[name], who, name)[2] for name in ("from", "to"))
    if not low < high:
        raise PackError(f"{who}: from is less than to.")
    if figure.get("slice", "square") not in SLICES:
        raise PackError(f'{who}: slice is the shape of every slice, standing on the region: {_listed([repr(name)[1:-1] for name in SLICES], "or")}. '
                        f'A triangle has three equal sides, and a right triangle stands as high as it is wide.')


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


def _check_circle_graph(figure, who, langs):
    """A circle graph drawn from its data: each part as large as its share of the total."""
    rows = _check_rows(figure, who, langs, "circle_graph", 'circle_graph is 2 to 8 parts, each [name, number], such as '
                                                           'circle_graph = [["dogs", 6], ["cats", 4]].', most=8)
    sizes = [_number(number, who, "the size of a part") for name, number in rows]
    if not all(0 < size <= 1_000_000_000 for size in sizes):
        raise PackError(f"{who}: a part of a circle graph stands for a number above 0, up to a billion, and is as large as "
                        f'its share of the total. A decimal is written in quotes, as "62.5" is.')
    if min(sizes) * 200 < sum(sizes):
        raise PackError(f"{who}: the smallest part of the circle graph is less than half a percent of it, too thin to see.")
    if not isinstance(figure.get("numbers", True), bool):
        raise PackError(f"{who}: numbers is true or false: whether each part's number is printed beside its name. Left out, it is.")
    if "unit" in figure:
        unit = figure["unit"]
        if not (isinstance(unit, str) and 1 <= len(unit) <= 4 and not re.search(r"[\d<>&\s]", unit)) or figure.get("numbers") is False:
            raise PackError(f'{who}: unit is written with each part\'s number: "$" before it, and "%" or another unit of up '
                            f'to 4 characters after it, such as unit = "%". It goes with the numbers, so not with numbers = false.')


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


def _check_box_plot(figure, who, langs):
    """A box plot over a number line, from its five numbers, or two to four of them on one scale. The values that
    lie far outside are marked apart with outliers."""
    values = figure["box_plot"]
    wrong = (f"{who}: box_plot is its five numbers in order, [least, first quarter, median, third quarter, greatest], "
             f"such as box_plot = [2, 5, 7, 9, 12]. Two to four of them on one scale are a list of such lists, with names.")
    several = isinstance(values, list) and bool(values) and all(isinstance(one, list) for one in values)
    plots = values if several else [values]
    if not (isinstance(values, list) and (2 <= len(plots) <= 4 if several else True) and all(isinstance(one, list) and len(one) == 5 for one in plots)):
        raise PackError(wrong)
    start, step, on_scale = _check_scale(figure, who)
    fives = [[on_scale(value) for value in one] for one in plots]
    if any(five != sorted(five) for five in fives):
        raise PackError(wrong)
    _check_names(figure, who, langs, len(plots), "box plots")
    if "outliers" in figure:
        marked = figure["outliers"]
        how = (f"{who}: outliers lists the values that lie far outside, each marked with a dot beyond the whiskers, such as "
               f"outliers = [1, 30]. With several box plots it is a list for each in turn, [] for one with none, such as "
               f"outliers = [[1], []].")
        lists = marked if several else [marked]
        if not (isinstance(marked, list) and len(lists) == len(plots) and all(isinstance(one, list) and len(one) <= 6 for one in lists)
                and any(lists)):
            raise PackError(how)
        for five, mine in zip(fives, lists):
            spread = five[3] - five[1]
            low, high = five[1] - Fraction(3, 2) * spread, five[3] + Fraction(3, 2) * spread
            for value in mine:
                number = on_scale(value)
                if low <= number <= high:
                    raise PackError(f"{who}: {value} is marked as an outlier, and it is not one. With quartiles of {_plain(five[1])} and "
                                    f"{_plain(five[3])}, an outlier is below {_plain(low)} or above {_plain(high)}: more than 1.5 times the "
                                    f"box's width beyond the box.")
            if mine and not (low <= five[0] and five[4] <= high):
                raise PackError(f"{who}: with outliers marked, a whisker ends at the last value that is not an outlier. With "
                                f"quartiles of {_plain(five[1])} and {_plain(five[3])} that is between {_plain(low)} and {_plain(high)}, and the "
                                f"whiskers here end at {_plain(five[0])} and {_plain(five[4])}.")
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _check_line_plot(figure, who, langs):
    """A line plot: a mark over a number line for every value in the data. An empty list leaves the marks to draw.
    Two or three lists are that many plots on one scale."""
    values = figure["line_plot"]
    several = isinstance(values, list) and bool(values) and all(isinstance(one, list) for one in values)
    sets = values if several else [values]
    if not (isinstance(values, list) and (2 <= len(sets) <= 3 if several else True)
            and all(isinstance(one, list) and len(one) <= 300 for one in sets)):
        raise PackError(f"{who}: line_plot lists its data, up to 300 numbers, each marked over its place on a number "
                        f"line, such as line_plot = [1, 2, 2, 3]. An empty list leaves the marks for the student to draw. "
                        f"Two or three plots on one scale are a list of such lists, with names.")
    start, step, on_scale = _check_scale(figure, who)
    for one in sets:
        marks = {}
        for value in one:
            number = on_scale(value)
            if ((number - start) / step).denominator != 1:
                raise PackError(f"{who}: the value {value} is not on a tick of the scale. Every value sits on a step of {figure.get('step', 1)}.")
            marks[number] = marks.get(number, 0) + 1
        if marks and max(marks.values()) > 40:
            raise PackError(f"{who}: a line plot has at most 40 marks over one number.")
    _check_names(figure, who, langs, len(sets), "line plots")
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _check_histogram(figure, who, langs):
    """A histogram: a bar over each class, as wide as the class. With density, a bar is as tall as its count for each
    unit of its width, so its area is its count."""
    counts, edges = figure["histogram"], figure.get("edges")
    how = (f'{who}: histogram is how many fall in each class, 2 to 20 numbers of 0 or more, with edges for where the '
           f'classes begin and end, such as histogram = [3, 7, 12, 9, 4] with edges = [140, 145, 150, 155, 160, 165]. '
           f'A share of the whole is written in quotes, as "0.25" is, and "" leaves a bar for the student to draw.')
    if not (isinstance(counts, list) and 2 <= len(counts) <= 20):
        raise PackError(how)
    sizes = [None if count == "" else _number(count, who, "the count of a class") for count in counts]
    if any(size is not None and not 0 <= size <= 1_000_000 for size in sizes):
        raise PackError(how)
    if not (isinstance(edges, list) and len(edges) == len(counts) + 1):
        raise PackError(f"{who}: edges is where the classes begin and end, in order: one more number than there are classes, "
                        f"{len(counts) + 1} here, such as edges = [0, 10, 20, 30].")
    ends = [_number(edge, who, "an edge of a class") for edge in edges]
    if any(low >= high for low, high in zip(ends, ends[1:])) or not all(abs(edge) <= 1_000_000_000 for edge in ends):
        raise PackError(f"{who}: edges go up from each one to the next, each a number up to a billion.")
    widths = [high - low for low, high in zip(ends, ends[1:])]
    if min(widths) * 40 < ends[-1] - ends[0]:
        raise PackError(f"{who}: the narrowest class is less than a fortieth of the whole scale, too thin to see.")
    dense = figure.get("density", False)
    if not isinstance(dense, bool):
        raise PackError(f"{who}: density is true or false: whether a bar is as tall as its count for each unit of its width, "
                        f"which is how classes of unequal widths are drawn. Left out, a bar is as tall as its count.")
    if len(set(widths)) > 1 and not dense:
        raise PackError(f"{who}: the classes are not all as wide as one another, so a bar as tall as its count would mislead. "
                        f"Say density = true: each bar is then as tall as its count for each unit of its width.")
    heights = [size / width if dense else size for size, width in zip(sizes, widths) if size is not None]
    step = _number(figure.get("step", 1), who, "step")
    if not 0 < step <= 1_000_000:
        raise PackError(f'{who}: step is what each line of the scale counts, a number above 0, such as step = 5 or step = "0.5". Left out, it is 1.')
    tallest = max(heights, default=Fraction(0))
    if tallest == 0 and "top" not in figure:
        raise PackError(f"{who}: no bar is drawn, so say where the scale ends, such as top = 10.")
    top = _number(figure["top"], who, "top") if "top" in figure else max(step, -(-tallest // step) * step)
    if not (top > 0 and (top / step).denominator == 1 and top >= tallest):
        raise PackError(f"{who}: top is the number the scale ends on: a whole number of steps of {_plain(step)}, and at least "
                        f"the tallest bar, {_plain(tallest)}. Left out, it is the first line at or above the tallest bar.")
    if top / step > 12:
        raise PackError(f"{who}: a scale from 0 to {_plain(top)} in steps of {_plain(step)} would have {_plain(top / step)} lines, and a "
                        f"histogram has at most 12. Use a larger step, such as step = {_quoted(_round_step(top / 10))}.")
    _check_axes(figure, who, langs, 'axes names the two sides of the histogram, [what is measured, what the bars count], '
                                    'such as axes = ["Height (cm)", "Students"].', 24)
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _quoted(number):
    """A number as a pack writes it in a setting: 5, or "0.5" in quotes."""
    text = _plain(number)
    return text if Fraction(number).denominator == 1 else f'"{text}"'


LEAVES = {"1": Fraction(1), "10": Fraction(10), "100": Fraction(100), "0.1": Fraction(1, 10), "0.01": Fraction(1, 100)}


def _check_stem_leaf(figure, who, langs):
    """A stem-and-leaf plot, built from the data: the last digit of each value is its leaf, and what is before it its stem."""
    values = figure["stem_leaf"]
    several = isinstance(values, list) and bool(values) and all(isinstance(one, list) for one in values)
    sets = values if several else [values]
    if not (isinstance(values, list) and (len(sets) == 2 if several else True) and all(isinstance(one, list) and 1 <= len(one) <= 80 for one in sets)):
        raise PackError(f"{who}: stem_leaf lists its data, 1 to 80 numbers, such as stem_leaf = [34, 41, 45, 52, 58]. The page "
                        f"sorts them and sets each leaf beside its stem. Two lists, with names, are a back-to-back plot.")
    leaf = str(figure.get("leaf", 1))
    if leaf not in LEAVES or isinstance(figure.get("leaf", 1), (bool, float)):
        raise PackError(f'{who}: leaf is what the last digit of a value counts: 1, 10, 100, "0.1" or "0.01". Left out, it is 1, '
                        f'so 34 has the stem 3 and the leaf 4. With leaf = "0.1", 3.4 does.')
    unit, stems = LEAVES[leaf], {}
    for number, one in enumerate(sets):
        for value in one:
            count = _number(value, who, "a value") / unit
            if count.denominator != 1 or not 0 <= count <= 99_999:
                raise PackError(f"{who}: the value {value} is not a whole number of leaves of {leaf}, from 0 up. Every value "
                                f"ends in the digit that is its leaf.")
            stems.setdefault((number, int(count) // 10), []).append(int(count) % 10)
    rows = [stem for side, stem in stems]
    if max(rows) - min(rows) + 1 > 15:
        raise PackError(f"{who}: the data runs over {max(rows) - min(rows) + 1} stems, from {min(rows)} to {max(rows)}, and a "
                        f"stem-and-leaf plot has at most 15.")
    if max(len(leaves) for leaves in stems.values()) > 20:
        raise PackError(f"{who}: a stem has at most 20 leaves on one side.")
    _check_names(figure, who, langs, len(sets), "sides of the plot", "from the left")
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


_JOB = re.compile(r"^\s*[^\s,]{1,12}\s+\d+(?:\.\d+)?(?:\s+[^\s,]{1,12})*\s*$")


def _check_gantt(figure, who, langs):
    """A chart of jobs against time: a bar for each job, from when it starts to when it ends."""
    jobs = figure["gantt"]
    how = (f'{who}: gantt is 2 to 12 jobs. Each is [name, start, end], such as gantt = [["A", 0, 3], ["B", 3, 5]], or its '
           f'name, how long it takes and the jobs done before it, such as gantt = ["A 3", "B 2 A", "C 4 A B"]: the page '
           f'then starts each job as soon as it can, as Schedule does in a check.')
    if not (isinstance(jobs, list) and 2 <= len(jobs) <= 12):
        raise PackError(how)
    planned = all(isinstance(job, str) for job in jobs)
    if planned:
        if not all(_JOB.match(job) for job in jobs):
            raise PackError(how)
    else:
        if not all(isinstance(job, list) and len(job) == 3 for job in jobs):
            raise PackError(how)
        for job in jobs:
            job[0] = _label(job[0], who, "the name of a job", langs, 16)
            start, end = _number(job[1], who, "the start of a job"), _number(job[2], who, "the end of a job")
            if not 0 <= start < end <= 10_000:
                raise PackError(f"{who}: a job starts at 0 or later and ends after it starts, by 10000 at the latest. Not {job[1]} to {job[2]}.")
    if "step" in figure:
        step = _number(figure["step"], who, "step")
        if not 0 < step <= 10_000:
            raise PackError(f"{who}: step is what each line of the scale counts, a number above 0. Left out, the page picks one.")
    if "unit" in figure:
        figure["unit"] = _label(figure["unit"], who, "the unit of time", langs, 16)
    if not isinstance(figure.get("critical", False), bool) or (figure.get("critical") and not planned):
        raise PackError(f'{who}: critical is true or false: whether the jobs that set the least time for them all are drawn in '
                        f'a darker tone. The page finds them, so it goes with jobs given as "B 2 A".')
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _switch(figure, name, who, what):
    """A setting that is true or false."""
    if name in figure and not isinstance(figure[name], bool):
        raise PackError(f"{who}: {name} is true or false: {what}.")


def _short(value, who, what, longest):
    """A number or a few characters written in a diagram, in one language: what a place, a branch or an oval holds."""
    if type(value) in (int, float):
        value = str(value)
    if not isinstance(value, str) or len(_drawn(_PLACE.sub("0000", value))) > longest:
        raise PackError(f'{who}: {what} is a number or a label of at most {longest} characters, such as 12 or "3/4".')
    return value


def _check_network(figure, who, langs):
    """A network: places joined by roads, each road with its length, as a check gives them to Network. Or a project:
    a box for each job and an arrow from each job it waits on, as a check gives them to Schedule."""
    roads = figure["network"]
    jobs = figure.get("as") == "jobs"
    if "as" in figure and not jobs:
        raise PackError(f'{who}: as = "jobs" makes network a project, with jobs written as Schedule takes them, such as '
                        f'network = ["A 3", "B 2 A", "C 4 A B"], as = "jobs". Left out, the network is places joined by roads.')
    if jobs:
        if not (isinstance(roads, list) and 2 <= len(roads) <= 12 and all(isinstance(job, str) and _JOB.match(job) for job in roads)):
            raise PackError(f'{who}: a network of jobs is 2 to 12 jobs, each its name, how long it takes and the jobs done before '
                            f'it, such as network = ["A 3", "B 2 A", "C 4 A B"], as = "jobs".')
        if set(figure) - {"network", "as", "critical"}:
            raise PackError(f"{who}: a network of jobs takes network, as and critical only.")
        _switch(figure, "critical", who, "whether the jobs that set the least time for them all are drawn heavy")
        return
    said = (f'{who}: network is 1 to 24 roads, each its two ends and then its length, as a check gives them to Network: '
            f'network = ["AB 4", "BC 2", "AC 5"]. The ends are written "AB", "A-B" or as two words, and a road with no '
            f'number has no length written on it.')
    if not (isinstance(roads, list) and 1 <= len(roads) <= 24):
        raise PackError(said)
    for road in roads:
        if isinstance(road, list):
            if not (2 <= len(road) <= 3 and all(type(part) in (int, str) and str(part).strip() for part in road)):
                raise PackError(said)
        elif not (isinstance(road, str) and 2 <= len(road.strip()) <= 40):
            raise PackError(said)
    if "critical" in figure:
        raise PackError(f'{who}: critical goes with a network of jobs, as = "jobs".')
    if "places" in figure:
        places = figure["places"]
        if not (isinstance(places, dict) and places and all(
                isinstance(at, list) and len(at) == 2 and all(type(n) in (int, float) and -1000 <= n <= 1000 for n in at) for at in places.values())):
            raise PackError(f"{who}: places says where each place of the network stands, across and then up, such as "
                            f"places = {{ A = [0, 0], B = [4, 0], C = [2, 3] }}. Left out, the places stand round a circle in the "
                            f"order the roads name them.")
    _switch(figure, "arrows", who, "whether each road is an arrow from its first end to its second")
    _switch(figure, "weights", who, "whether each road has its length written on it")
    if "highlight" in figure:
        marked = figure["highlight"]
        if marked != "tree" and not (isinstance(marked, list) and 1 <= len(marked) <= 24 and all(isinstance(road, str) and 2 <= len(road.strip()) <= 40 for road in marked)):
            raise PackError(f'{who}: highlight draws roads heavy: the ones it names by their two ends, highlight = ["AB", "BC"], '
                            f'or highlight = "tree" for the shortest tree, which the page finds.')
    if "shortest" in figure:
        ends = figure["shortest"]
        if not (isinstance(ends, list) and len(ends) == 2 and all(isinstance(end, str) and end.strip() for end in ends)):
            raise PackError(f'{who}: shortest draws the shortest way between two places heavy, such as shortest = ["A", "E"]. '
                            f'The page finds the way.')


# The parts of a Venn diagram of two sets and of three, by the sets each is in. web/core.js has the same.
VENN_PARTS = {2: ("A", "B", "AB", "none"), 3: ("A", "B", "C", "AB", "AC", "BC", "ABC", "none")}


def _check_venn(figure, who, langs):
    """A Venn diagram of two or three sets: what each part holds, and the parts that are shaded."""
    sets = figure["venn"]
    if not (isinstance(sets, list) and len(sets) in (2, 3)):
        raise PackError(f'{who}: venn names its two or three sets, such as venn = ["Soccer", "Basketball"]. A check calls '
                        f'them A, B and C in that order.')
    figure["venn"] = [_label(name, who, "the name of a set", langs, 16) for name in sets]
    parts = VENN_PARTS[len(sets)]
    how = (f'{who}: inside says what each part of the diagram holds, such as inside = {{ A = 15, AB = 7, B = 11, none = 7 }}. '
           f'The parts of this one are {", ".join(parts)}: {"AB is in both sets" if len(sets) == 2 else "AB is in the first two sets only, ABC in all three"}, '
           f'and none is outside them all. A part holds a number, a label of up to 8 characters, "?" or a list of up to 8 '
           f'things that belong there.')
    if "inside" in figure:
        inside = figure["inside"]
        if not (isinstance(inside, dict) and inside and set(inside) <= set(parts)):
            raise PackError(how)
        for key, held in inside.items():
            if isinstance(held, list):
                if len(held) > 8:
                    raise PackError(how)
                for one in held:
                    _label(one, who, "a thing in a part of the diagram", langs, 8)
            else:
                _label(held, who, "what a part of the diagram holds", langs, 8)
    if "shade" in figure:
        shade = figure["shade"]
        if isinstance(shade, list):
            if not (shade and set(shade) <= set(parts) and all(isinstance(part, str) for part in shade)):
                raise PackError(f'{who}: shade lists the parts to shade, from {", ".join(parts)}, such as shade = ["A", "AB"], or '
                                f'is a statement about the sets, such as shade = "A and not B".')
        elif not (isinstance(shade, str) and 1 <= len(shade.strip()) <= 60):
            raise PackError(f'{who}: shade is a statement about the sets, written with A, B, C and the words and, or and not, '
                            f'such as shade = "A and not B", or the parts to shade, such as shade = ["A", "AB"].')


def _check_chips(figure, who, langs):
    """Positive and negative chips, and the zero pairs among them."""
    chips = figure["chips"]
    if not (isinstance(chips, list) and len(chips) == 2 and all(_whole(count, 0, 20) for count in chips) and sum(chips) > 0):
        raise PackError(f"{who}: chips is how many positive chips and how many negative ones, each from 0 to 20, such as "
                        f"chips = [4, 2].")
    if "pairs" in figure and not _whole(figure["pairs"], 1, min(chips)):
        raise PackError(f"{who}: pairs is how many zero pairs are ringed, a positive chip with a negative one: a whole "
                        f"number from 1 to {min(chips)} here, the fewer of the two kinds." if min(chips) else
                        f"{who}: pairs rings zero pairs, a positive chip with a negative one, and these chips are all of one kind.")


def _check_algebra_tiles(figure, who, langs):
    """Algebra tiles drawn from an expression: its squares, its strips and its units, in the colour of their sign."""
    tiles, how = figure["algebra_tiles"], figure.get("as")
    several = isinstance(tiles, list)
    listed = tiles if several else [tiles]
    said = (f'{who}: algebra_tiles is an expression in one letter, such as algebra_tiles = "x^2 - 3x + 4", or a list of up '
            f'to 4 of them, each set out in a row of its own. The page draws its tiles.')
    if not (1 <= len(listed) <= 4 and all(isinstance(one, str) and one.strip() and _EXPRESSION.match(one) and len(one) <= 40 for one in listed)):
        raise PackError(said)
    if "as" in figure:
        if how not in ("equation", "product") or not (several and len(listed) == 2):
            raise PackError(f'{who}: as = "equation" sets two expressions on the two sides of a mat, and as = "product" sets '
                            f'two along the edges of a rectangle with the tiles of their product inside, such as '
                            f'algebra_tiles = ["x + 2", "x + 3"], as = "product". Each takes a list of two expressions.')
    if "inside" in figure and (how != "product" or not isinstance(figure["inside"], bool)):
        raise PackError(f'{who}: inside is true or false: whether a product of tiles shows the tiles inside its rectangle. '
                        f'It goes with as = "product".')


def _check_branches(branches, who, langs, depth):
    """The branches of a tree from one point, and how many ends they lead to."""
    said = (f'{who}: tree is its branches, each with where it leads, its chance and the branches after it, such as '
            f'tree = [{{ to = "R", p = "3/5", then = [{{ to = "R", p = "2/4" }}, {{ to = "B", p = "2/4" }}] }}, {{ to = "B", p = "2/5" }}]. '
            f'A point has 2 to 6 branches, a tree at most 4 stages and 16 ends, and a tree to count ways with leaves p out.')
    if not (isinstance(branches, list) and (2 if depth == 1 else 1) <= len(branches) <= 6 and depth <= 4):
        raise PackError(said)
    ends = 0
    for branch in branches:
        if not (isinstance(branch, dict) and "to" in branch and set(branch) <= {"to", "p", "then"}):
            raise PackError(said)
        _label(branch["to"], who, "where a branch leads", langs, 14)
        if "p" in branch:
            _short(branch["p"], who, "the chance on a branch", 8)
        ends += _check_branches(branch["then"], who, langs, depth + 1) if "then" in branch else 1
    return ends


def _check_tree(figure, who, langs):
    """A tree of what can happen, stage after stage, with the chance on each branch."""
    if _check_branches(figure["tree"], who, langs, 1) > 16:
        raise PackError(f"{who}: a tree is drawn with at most 16 ends.")
    _switch(figure, "ends", who, "whether the chance of each whole way through is written at its end, which the page multiplies out")


def _check_factor_tree(figure, who, langs):
    """A factor tree: a whole number split in two again and again, down to its prime factors."""
    if not _whole(figure["factor_tree"], 4, 100_000):
        raise PackError(f"{who}: factor_tree is the whole number at the top of the tree, from 4 to 100000, such as "
                        f"factor_tree = 60. The page splits it down to its prime factors.")
    if "split" in figure and not (isinstance(figure["split"], list) and len(figure["split"]) == 2 and all(_whole(part, 2, 50_000) for part in figure["split"])):
        raise PackError(f"{who}: split says how the number at the top is split first, two whole numbers above 1 whose product "
                        f"it is, such as split = [6, 10]. Left out, each split takes out the smallest prime.")
    if "blank" in figure and figure["blank"] not in ("ends", "all"):
        raise PackError(f'{who}: blank leaves numbers of the tree out, to write in: blank = "ends" its prime factors, or '
                        f'blank = "all" everything under the top.')


def _check_mapping(figure, who, langs):
    """A mapping diagram: the inputs in one oval, the outputs in another, and an arrow for each pair."""
    pairs = figure["mapping"]
    if not (isinstance(pairs, list) and 1 <= len(pairs) <= 12 and all(isinstance(pair, list) and len(pair) == 2 for pair in pairs)):
        raise PackError(f"{who}: mapping is 1 to 12 pairs, each an input and its output, such as "
                        f"mapping = [[1, 4], [2, 5], [1, 6]]. The page writes each input and each output once and draws "
                        f"an arrow for each pair.")
    written = [[_short(side, who, "an input or an output", 10) for side in pair] for pair in pairs]
    if any(side.strip() == "" for pair in written for side in pair):
        raise PackError(f"{who}: each input and each output of a mapping is written out: none is empty.")
    for n in (0, 1):
        seen = []
        for pair in written:
            if pair[n] not in seen:
                seen.append(pair[n])
        if len(seen) > 8:
            raise PackError(f"{who}: a mapping diagram has at most 8 different {'outputs' if n else 'inputs'}.")
    if "names" in figure:
        names = figure["names"]
        if not (isinstance(names, list) and len(names) == 2):
            raise PackError(f'{who}: names is what is written over the two ovals, such as names = ["Input", "Output"].')
        figure["names"] = [_label(name, who, "the name of an oval", langs, 16) for name in names]
    _switch(figure, "arrows", who, "whether the arrows are drawn. With arrows = false the student draws them")


def _check_machine(figure, who, langs):
    """A function machine: what goes in, a box for each rule in turn, and what comes out."""
    rules = figure["machine"]
    if not (isinstance(rules, list) and 1 <= len(rules) <= 4 and all(isinstance(rule, str) and 1 <= len(rule.strip()) <= 10 for rule in rules)):
        raise PackError(f'{who}: machine is 1 to 4 rules in turn, each a sign and a number, such as machine = ["× 3", "+ 2"]. '
                        f'The signs are + - × ÷ and ^, and "?" is a rule to find.')
    listed = [isinstance(figure.get(side), list) for side in ("in", "out") if side in figure]
    for side in ("in", "out"):
        if side not in figure:
            continue
        values = figure[side]
        if isinstance(values, list):
            if not 1 <= len(values) <= 6:
                raise PackError(f"{who}: {side} is one number, or a list of up to 6, one under another.")
            for value in values:
                _short(value, who, "what goes in" if side == "in" else "what comes out", 10)
        else:
            _short(values, who, "what goes in" if side == "in" else "what comes out", 10)
    if len(set(listed)) > 1 or (listed == [True, True] and len(figure["in"]) != len(figure["out"])):
        raise PackError(f'{who}: in and out are one number each, or two lists of the same length, the number that comes '
                        f'out beside the one that went in, such as in = [1, 2, 3], out = [5, 8, "?"].')
    if "names" in figure:
        names = figure["names"]
        if not (isinstance(names, list) and len(names) == 2):
            raise PackError(f'{who}: names is what is written over what goes in and over what comes out, such as names = ["in", "out"].')
        figure["names"] = [_label(name, who, "a name", langs, 12) for name in names]


def _check_circuit(figure, who, langs):
    """A logic circuit drawn from a statement: a gate for each sign, wired as the statement is put together."""
    statement = figure["circuit"]
    if not (isinstance(statement, str) and 3 <= len(statement.strip()) <= 80):
        raise PackError(f'{who}: circuit is a statement of logic, as a check gives it to Logic, such as '
                        f'circuit = "(p and q) or not r". The page draws a gate for each not, and, or, xor, nand and nor.')
    if "inputs" in figure:
        inputs = figure["inputs"]
        if not (isinstance(inputs, dict) and inputs and all(re.fullmatch(r"[A-Za-z]", name) and value in (0, 1) for name, value in inputs.items())):
            raise PackError(f"{who}: inputs gives inputs of the circuit their values, 0 or 1, such as inputs = {{ p = 1, q = 0 }}.")
    if "out" in figure:
        figure["out"] = _label(figure["out"], who, "what is written where the circuit ends", langs, 8)
    _switch(figure, "names", who, "whether each gate has its name written in it")


def _check_number_pyramid(figure, who, langs):
    """A number pyramid: rows of bricks from the top down, each brick the sum of the two under it."""
    rows = figure["number_pyramid"]
    said = (f'{who}: number_pyramid is its rows of bricks from the top down, 2 to 6 rows with one brick more in each, and '
            f'"" for an empty brick, such as number_pyramid = [[""], [8, ""], [3, 5, 4]]. Each brick is the sum of the '
            f'two under it.')
    if not (isinstance(rows, list) and 2 <= len(rows) <= 6 and all(isinstance(row, list) and len(row) == n + 1 for n, row in enumerate(rows))):
        raise PackError(said)
    written = 0
    for row in rows:
        for brick in row:
            if brick in ("", "?"):
                continue
            number = _number(brick, who, "a brick")
            if abs(number) > 1_000_000:
                raise PackError(f"{who}: a brick holds a number up to a million.")
            written += 1
    if not written:
        raise PackError(f"{who}: a number pyramid gives some of its bricks. This one gives none.")
    _switch(figure, "solved", who, "whether the page writes in every empty brick, as on a key")


def _check_pascal(figure, who, langs):
    """Pascal's triangle, so many rows from the 1 at the top."""
    count = figure["pascal"]
    if not _whole(count, 2, 13):
        raise PackError(f"{who}: pascal is how many rows of Pascal's triangle to draw, from 2 to 13, such as pascal = 6. "
                        f"The 1 at the top is row 0.")
    for name, what in (("blank", "leaves numbers out, to write in"), ("highlight", "tints numbers")):
        if name not in figure:
            continue
        places = figure[name]
        if not (isinstance(places, list) and 1 <= len(places) <= 12 and all(
                isinstance(at, list) and len(at) == 2 and _whole(at[0], 0, count - 1) and _whole(at[1], 0, at[0]) for at in places)):
            raise PackError(f"{who}: {name} {what}, up to 12 of them, each by its row and its place in the row, both counted "
                            f"from 0: {name} = [[4, 2]] is the 6 in the middle of row 4. This triangle has rows 0 to {count - 1}.")


# The words that say how a point, a segment, a ray or a line of a plane is drawn. Anything else written after its
# numbers is its name.
PLANE_WORDS = ("open", "closed", "dashed", "arrow")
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


def _drawn_how(row, count, allowed, who, said, langs, what, most_ends):
    """What follows the numbers of a point, a segment, a ray or a line: how it is drawn, in the words it takes, and
    its name. Returns the words."""
    words, named = [], False
    for at in range(count, len(row)):
        item = row[at]
        if isinstance(item, str) and item in PLANE_WORDS:
            if item not in allowed or item in words and item in ("dashed", "arrow"):
                raise PackError(said)
            words.append(item)
        elif named:
            raise PackError(said)
        else:
            row[at] = _label(item, who, f"the name of {what}", langs, 24 if what != "a point" else 16)
            named = True
    if sum(word in ("open", "closed") for word in words) > most_ends:
        raise PackError(said)
    return words


def _check_plane(figure, who, langs):
    """A plane with two axes, and on it points, segments, rays, lines drawn to its edges, curves, shaded regions,
    rectangles under a graph and a field of slopes."""
    spans, scale = figure["plane"], figure.get("scale", ["linear", "linear"])
    if not (isinstance(scale, list) and len(scale) == 2 and all(kind in ("linear", "log") for kind in scale)):
        raise PackError(f'{who}: scale says how each axis counts, [across, up], each "linear" or "log": '
                        f'scale = ["linear", "log"] is a graph whose y axis counts in powers of ten.')
    if not (isinstance(spans, list) and len(spans) == 2 and all(isinstance(span, list) and len(span) == 2 for span in spans)):
        raise PackError(f"{who}: plane is [[x from, x to], [y from, y to]] with the smaller first, such as "
                        f"plane = [[0, 10], [0, 10]] or plane = [[-5, 5], [-5, 5]].")
    steps = figure.get("step", [1, 1])
    if not (isinstance(steps, list) and len(steps) == 2):
        raise PackError(f'{who}: step is [x step, y step], what each line of the grid counts along each axis, such as '
                        f'step = [1, 5], step = ["1/2", "1/2"] or step = ["π/2", 1]. Left out, it is [1, 1].')
    ends = []
    for span, step, axis, kind in zip(spans, steps, "xy", scale):
        if kind == "log":
            powers = [_number(end, who, f"an end of the {axis} axis") for end in span]
            tens = [next((n for n in range(-9, 13) if Fraction(10) ** n == power), None) for power in powers]
            if None in tens or tens[0] >= tens[1] or tens[1] - tens[0] > 12 or step != 1:
                raise PackError(f'{who}: an axis that counts in powers of ten runs from one power of ten to a larger one, '
                                f'such as [1, 1000] or ["0.01", 100], at most 12 powers apart, and has a line at each: its '
                                f'step is 1, or step is left out.')
            ends.append((float(powers[0]), float(powers[1])))
            continue
        low, high, by = (_plot_number(value, who, what) for value, what in
                         ((span[0], f"an end of the {axis} axis"), (span[1], f"an end of the {axis} axis"), (step, f"the {axis} step")))
        # An axis is counted in ones or in πs, ends and step alike: 0 is the same in both.
        units = {unit for many, unit, _ in (low, high, by) if many != 0}
        if len(units) > 1 or units - {"", "π"}:
            raise PackError(f'{who}: an axis counts in ones or in πs, its ends and its step alike: plane = [[-4, 4], [-2, 2]], '
                            f'or plane = [["-2π", "2π"], [-2, 2]] with step = ["π/2", 1]. The {axis} axis mixes the two.')
        if not (low[2] < high[2]) or max(abs(low[2]), abs(high[2])) > 1_000_000_000:
            raise PackError(f"{who}: plane is [[x from, x to], [y from, y to]] with the smaller first, such as "
                            f"plane = [[0, 10], [0, 10]] or plane = [[-5, 5], [-5, 5]], and no end past a billion.")
        if by[0] <= 0:
            raise PackError(f'{who}: step is [x step, y step], what each line of the grid counts along each axis, such as '
                            f'step = [1, 5], step = ["1/2", "1/2"] or step = ["π/2", 1]. Left out, it is [1, 1].')
        count = (high[0] - low[0]) / by[0]
        if count.denominator != 1 or count > 20:
            raise PackError(f"{who}: step must cut the plane into whole steps, at most 20 of them along each axis. "
                            f"From {span[0]} to {span[1]} in steps of {step} along {axis} does not.")
        ends.append((low[2], high[2]))
    logs = [kind == "log" for kind in scale]

    def on_plane(x, y):
        point = _plot_number(x, who, "x")[2], _plot_number(y, who, "y")[2]
        if not all(low - 1e-9 <= value <= high + 1e-9 for value, (low, high) in zip(point, ends)):
            raise PackError(f"{who}: the point ({x}, {y}) is not on the plane, which runs from {spans[0][0]} to "
                            f"{spans[0][1]} across and from {spans[1][0]} to {spans[1][1]} up.")
        return point

    def along_x(value, what):
        """An end of a stretch along x: a number the math engine reads here, or math the page reads."""
        if isinstance(value, str) and not (_NUMBER.match(value.strip()) or _PI_NUMBER.match(value.strip()) or _ROOT_NUMBER.match(value.strip())):
            return _expression(value, who, what, '"(1 + √5)/2"') and None
        return _plot_number(value, who, what)[2]

    def stretch(table, what):
        """from and to of a curve, a shaded region or a row of rectangles: each may be left out, and from comes first."""
        low, high = (along_x(table[name], f"{name} of {what}") if name in table else None for name in ("from", "to"))
        if low is not None and high is not None and not low < high:
            raise PackError(f"{who}: {what} runs from its from to its to, the smaller first.")

    points = figure.get("points", [])
    said = (f'{who}: points is up to 60 points, and a point is [x, y] or [x, y, name], such as points = [[2, 3, "A"], [-1, 4]]. '
            f'"open" after those makes it a hollow dot: [2, 3, "open"].')
    if not (isinstance(points, list) and len(points) <= 60 and all(isinstance(point, list) and len(point) >= 2 for point in points)):
        raise PackError(said)
    for point in points:
        on_plane(point[0], point[1])
        _drawn_how(point, 2, ("open", "closed"), who, said, langs, "a point", 1)
    rows_of = (("segments", 40, "a segment is [x1, y1, x2, y2], between two different points of the plane",
                '"dashed" or "arrow" after those draws it that way, "open" and "closed" put a dot at its ends, and anything else is its name: '
                '[0, 0, 3, 4, "arrow", "u"]', ("open", "closed", "dashed", "arrow"), 2, "a segment"),
               ("rays", 12, "a ray is [x1, y1, x2, y2], from its first point through the second and on to the edge of the plane",
                '"open" or "closed" after those puts a dot where it starts, "dashed" draws it dashed, and anything else is its name: '
                '[2, 5, 6, 5, "closed"]', ("open", "closed", "dashed"), 1, "a ray"),
               ("lines", 8, "a line is [x1, y1, x2, y2], two different points it passes through, and is drawn on to the edges of the plane",
                '"dashed" after those draws it dashed, and anything else is its name: [2, 0, 2, 1, "dashed", "x = 2"]', ("dashed",), 0, "a line"))
    for name, most, one, more, allowed, most_ends, what in rows_of:
        rows = figure.get(name, [])
        wrong = f"{who}: {name} is up to {most}, and {one}, such as {name} = [[0, 0, 4, 3]]. {more}."
        if not (isinstance(rows, list) and len(rows) <= most and all(isinstance(row, list) and len(row) >= 4 for row in rows)):
            raise PackError(wrong)
        for row in rows:
            if on_plane(row[0], row[1]) == on_plane(row[2], row[3]):
                raise PackError(wrong)
            _drawn_how(row, 4, allowed, who, wrong, langs, what, most_ends)
    curves = figure.get("curves", [])
    kinds = ("poly", "through", "fn", "relation", "r", "x")
    said = (f'{who}: a curve is one of {{ poly = [...] }}, the numbers of a polynomial; {{ through = [...] }}, the points it '
            f'passes through; {{ fn = "2 sin(x)" }}, a function of x; {{ relation = "x^2 + y^2 = 9" }}, an equation in x and y; '
            f'{{ x = "t + 1", y = "t^2 - 3", t = [-2, 2] }}, a path traced as t goes on; or {{ r = "2 + 2 cos(θ)" }}, a polar '
            f'curve. Beside that it can take name, dashed, ends and arrows, and a polynomial or a function from and to.')
    if not (isinstance(curves, list) and len(curves) <= 8 and all(isinstance(curve, dict) for curve in curves)):
        raise PackError(f"{who}: curves is up to 8 curves. {said.split(': ', 1)[1]}")
    for curve in curves:
        kind = [name for name in kinds if name in curve]
        takes = {"poly": ("from", "to"), "fn": ("from", "to"), "x": ("y", "t"), "r": ("theta",), "through": (), "relation": ()}
        if len(kind) != 1 or set(curve) - {kind[0], "name", "dashed", "ends", "arrows"} - set(takes[kind[0]]):
            raise PackError(said)
        kind = kind[0]
        if kind == "poly":
            if not (isinstance(curve["poly"], list) and 2 <= len(curve["poly"]) <= 12):
                raise PackError(f"{who}: poly lists 2 to 12 numbers, the constant first: poly = [-4, 0, 1] is "
                                f"y = -4 + 0x + 1x², and poly = [1, 2] is y = 1 + 2x.")
            for value in curve["poly"]:
                _number(value, who, "a number of a polynomial")
        elif kind == "through":
            through = curve["through"]
            if not (isinstance(through, list) and 2 <= len(through) <= 200 and all(isinstance(point, list) and len(point) == 2 for point in through)):
                raise PackError(f"{who}: through lists 2 to 200 points, [x, y] each, joined in turn by straight pieces, "
                                f"such as through = [[-4, 4], [0, 0], [4, 4]].")
            for point in through:
                on_plane(point[0], point[1])
        elif kind == "fn":
            curve["fn"] = _expression(curve["fn"], who, "fn, a function of x", 'fn = "2 sin(x)" or fn = "1/(x - 2) + 1"', numbers=True)
        elif kind == "relation":
            _expression(curve["relation"], who, "relation, an equation in x and y", 'relation = "x^2 + y^2 = 9"')
            if "=" not in curve["relation"] or curve.get("ends") or curve.get("arrows"):
                raise PackError(f'{who}: relation is an equation in x and y, such as relation = "x^2 + y^2 = 9", and the curve it '
                                f'draws has no ends to mark and no way it is traced.')
        elif kind == "x":
            spell = (f'{who}: a path traced as t goes on gives x and y as functions of t, and t as [from, to]: '
                     f'{{ x = "t + 1", y = "t^2 - 3", t = [-2, 2] }}.')
            if "y" not in curve or not (isinstance(curve.get("t"), list) and len(curve["t"]) == 2):
                raise PackError(spell)
            for name in ("x", "y"):
                _expression(curve[name], who, f"{name}, a function of t", '"t + 1"', numbers=True)
            if not _plot_number(curve["t"][0], who, "where t starts")[2] < _plot_number(curve["t"][1], who, "where t ends")[2]:
                raise PackError(spell)
        else:
            _expression(curve["r"], who, "r, a function of θ", 'r = "2 + 2 cos(θ)"', numbers=True)
            turn = curve.get("theta", [0, "2π"])
            if not (isinstance(turn, list) and len(turn) == 2 and
                    _plot_number(turn[0], who, "where θ starts")[2] < _plot_number(turn[1], who, "where θ ends")[2]):
                raise PackError(f'{who}: theta is [from, to], how far θ turns, the smaller first, such as theta = [0, "π"]. '
                                f'Left out, it is one whole turn, [0, "2π"].')
        if kind in ("poly", "fn"):
            stretch(curve, "a curve")
        _check_curve_look(curve, who, langs)
    shade = figure.get("shade", [])
    said = (f'{who}: shade is up to 4 regions, each {{ where = ["y <= 2x + 1", "y > -x"] }}, the part of the plane where '
            f'every one of up to 6 inequalities holds, or {{ between = ["x + 1", "x^2"], from = 0, to = 2 }}, what lies between '
            f'two graphs from one x to another. An edge of a region with < or > is drawn dashed; edges = false draws none.')
    if not (isinstance(shade, list) and len(shade) <= 4 and all(isinstance(region, dict) for region in shade)):
        raise PackError(said)
    for region in shade:
        if set(region) <= {"where", "edges"} and "where" in region:
            where = region["where"]
            if not (isinstance(where, list) and 1 <= len(where) <= 6 and type(region.get("edges", True)) is bool):
                raise PackError(said)
            for one in where:
                _expression(one, who, "an inequality of where", '"y <= 2x + 1"')
                if not re.search(r"[<>≤≥]|\\(?:le|ge|leq|geq|lt|gt)\b", one):
                    raise PackError(f'{who}: where lists inequalities, such as "y <= 2x + 1" or "x^2 + y^2 < 9", and {one!r} has '
                                    f'no <, >, ≤ or ≥. For a curve alone, give it in curves.')
        elif set(region) <= {"between", "from", "to"} and "between" in region:
            between = region["between"]
            if not (isinstance(between, list) and len(between) == 2):
                raise PackError(said)
            region["between"] = [_expression(one, who, "a graph of between, a function of x", '"x^2"', numbers=True) for one in between]
            stretch(region, "a shaded region")
        else:
            raise PackError(said)
    if "rectangles" in figure:
        slabs = figure["rectangles"]
        said = (f'{who}: rectangles is the rectangles under a graph, as {{ fn = "x^2 + 1", from = 0, to = 6, count = 6, '
                f'at = "right" }}: so many of one width from one x to another, each as tall as the function is at its '
                f'"left" side, its "right" side or its "middle", or "trapezoid" for trapezoids. count is from 1 to 50.')
        if not (isinstance(slabs, dict) and set(slabs) <= {"fn", "from", "to", "count", "at"} and {"fn", "from", "to", "count"} <= set(slabs)
                and _whole(slabs["count"], 1, 50) and slabs.get("at", "left") in ("left", "right", "middle", "trapezoid")):
            raise PackError(said)
        slabs["fn"] = _expression(slabs["fn"], who, "fn, a function of x", 'fn = "x^2 + 1"', numbers=True)
        low, high = (_plot_number(slabs[name], who, f"{name} of the rectangles")[2] for name in ("from", "to"))
        if not ends[0][0] - 1e-9 <= low < high <= ends[0][1] + 1e-9:
            raise PackError(said)
    if "slope_field" in figure:
        _expression(figure["slope_field"], who, "slope_field, the slope at (x, y)", 'slope_field = "x - y"', numbers=True)
    if any(logs) and ("rectangles" in figure or "slope_field" in figure):
        raise PackError(f"{who}: rectangles and a slope field are drawn on a plane whose axes count evenly, not in powers of ten.")
    if "cells" in figure:
        if figure["cells"] is not True or not 2 <= len(figure.get("points") or []) <= 12 or any(logs):
            raise PackError(f"{who}: cells = true draws the cell about each of the plane's points, every place nearer that "
                            f"point than any other. It goes with two to twelve points, on a plane whose axes count evenly.")
    if "revolve" in figure:
        about = figure["revolve"]
        line = re.fullmatch(r"\s*(?:[xy]-axis|[xy]\s*=\s*(.+?))\s*", about) if isinstance(about, str) else None
        if not line or not figure.get("shade") or any(logs):
            raise PackError(f'{who}: revolve is the line what is shaded turns about: "x-axis", "y-axis", or a line such as '
                            f'"y = -1" or "x = 2". It goes with shade, on a plane whose axes count evenly.')
        if line.group(1) is not None:
            _plot_number(line.group(1), who, "the line of revolve")
    for name in ("slice", "shell"):
        if name in figure:
            if "revolve" not in figure:
                raise PackError(f"{who}: {name} goes with revolve: it is where a {'slice across' if name == 'slice' else 'strip along'} "
                                f"the line stands.")
            _plot_number(figure[name], who, name)
    _check_axes(figure, who, langs, 'axes names the two axes, [across, up], such as axes = ["Hours", "Miles"]. '
                                    'Left out, they are x and y.', 30)


CURVE_ENDS = ("open", "closed", "arrow", "none")


def _check_curve_look(curve, who, langs):
    """How a curve is drawn: its name, dashed or not, what is at its two ends, and arrowheads along it."""
    if "name" in curve:
        curve["name"] = _label(curve["name"], who, "the name of a curve", langs, 24)
    for name in ("dashed", "arrows"):
        if type(curve.get(name, False)) is not bool:
            raise PackError(f"{who}: {name} is true or false.")
    if "ends" in curve:
        ends = curve["ends"]
        if not (ends in CURVE_ENDS or isinstance(ends, list) and len(ends) == 2 and all(end in CURVE_ENDS for end in ends)):
            raise PackError(f'{who}: ends says what is at the two ends of a curve, [first, last], each "open" for a hollow dot, '
                            f'"closed" for a filled one, "arrow" or "none": ends = ["arrow", "open"]. One word alone is both ends.')
        curve["ends"] = ["" if end == "none" else end for end in ([ends, ends] if isinstance(ends, str) else ends)]


def _angle(value, who, what="an angle"):
    """An angle of a picture, in degrees: "150°" as it is written, or radians as a number of π, "5π/6". 0 is 0 in both."""
    said = (f'{who}: {what} is written with its degree sign, such as "150°", or in radians as a number of π, such as '
            f'"5π/6" or "-π/4", not {value!r}.')
    if isinstance(value, str) and value.strip().endswith("°"):
        return float(_number(value.strip()[:-1].strip(), who, what))
    if type(value) is int and value == 0:
        return 0.0
    if not isinstance(value, str) or not _PI_NUMBER.match(value.strip().replace("−", "-")):
        raise PackError(said)
    return float(_plot_number(value, who, what)[0]) * 180


def _check_polar(figure, who, langs):
    """A polar grid: rings and spokes, with points by their distance and angle, and polar curves."""
    said = (f"{who}: polar is how far out the grid reaches, a number above 0 such as polar = 5, with a ring for every "
            f"step, at most 12 of them. Left out, step is 1.")
    far, by = _plot_number(figure["polar"], who, "polar"), _plot_number(figure.get("step", 1), who, "step")
    if far[1] or by[1] or far[0] <= 0 or by[0] <= 0 or (far[0] / by[0]).denominator != 1 or far[0] / by[0] > 12:
        raise PackError(said)
    if figure.get("spokes", 12) not in (4, 6, 8, 12, 16, 24) or type(figure.get("spokes", 12)) is not int:
        raise PackError(f"{who}: spokes is how many spokes the grid has, 4, 6, 8, 12, 16 or 24: 12 is one every 30°, or π/6. Left out, it is 12.")
    if figure.get("angles", "radians") not in ("radians", "degrees", "none"):
        raise PackError(f'{who}: angles says how the angle at the end of each spoke is written: "radians", "degrees" or "none". Left out, it is "radians".')
    points = figure.get("points", [])
    said = (f'{who}: points is up to 24 points, and a point is [r, angle] or [r, angle, name], such as '
            f'points = [[3, "2π/3", "A"], [2, "45°"]]. "open" after those makes it a hollow dot.')
    if not (isinstance(points, list) and len(points) <= 24 and all(isinstance(point, list) and len(point) >= 2 for point in points)):
        raise PackError(said)
    for point in points:
        if abs(_plot_number(point[0], who, "r")[2]) > float(far[0]) + 1e-9:
            raise PackError(f"{who}: the point ({point[0]}, {point[1]}) is {point[0]} from the middle, and the grid reaches {figure['polar']}.")
        _angle(point[1], who, "the angle of a point")
        _drawn_how(point, 2, ("open", "closed"), who, said, langs, "a point", 1)
    curves = figure.get("curves", [])
    said = (f'{who}: curves is up to 4 polar curves, each {{ r = "2 + 2 cos(θ)" }}, r as a function of θ. Beside that it '
            f'can take theta = [from, to], how far θ turns, and name, dashed, ends and arrows.')
    if not (isinstance(curves, list) and len(curves) <= 4 and all(isinstance(curve, dict) and "r" in curve and
                                                                   not set(curve) - {"r", "theta", "name", "dashed", "ends", "arrows"} for curve in curves)):
        raise PackError(said)
    for curve in curves:
        curve["r"] = _expression(curve["r"], who, "r, a function of θ", 'r = "2 + 2 cos(θ)"', numbers=True)
        turn = curve.get("theta", [0, "2π"])
        if not (isinstance(turn, list) and len(turn) == 2 and
                _plot_number(turn[0], who, "where θ starts")[2] < _plot_number(turn[1], who, "where θ ends")[2]):
            raise PackError(f'{who}: theta is [from, to], how far θ turns, the smaller first, such as theta = [0, "π"]. '
                            f'Left out, it is one whole turn, [0, "2π"].')
        _check_curve_look(curve, who, langs)


def _check_unit_circle(figure, who, langs):
    """A unit circle with one angle in standard position, or with several."""
    angles = figure["unit_circle"]
    listed = angles if isinstance(angles, list) else [angles]
    if not 1 <= len(listed) <= 16:
        raise PackError(f'{who}: unit_circle is an angle, such as unit_circle = "150°" or unit_circle = "5π/6", or a list of '
                        f'up to 16 of them.')
    turns = [_angle(angle, who, "an angle of the unit circle") for angle in listed]
    if any(abs(turn) > 720 for turn in turns) or len(set(turn % 360 for turn in turns)) < len(turns):
        raise PackError(f"{who}: the angles of a unit circle are within two whole turns of 0, and no two of them end at the same point.")
    for name, what in (("coordinates", "whether each point's two numbers are written, worked out exactly"),
                       ("triangle", "whether the line from the point straight to the x axis is drawn")):
        if type(figure.get(name, False)) is not bool:
            raise PackError(f"{who}: {name} is true or false: {what}.")
    if len(listed) > 1 and (figure.get("triangle") or "name" in figure):
        raise PackError(f"{who}: triangle and name go with one angle. With several, each point is named by its angle.")
    if "name" in figure:
        figure["name"] = _label(figure["name"], who, "the name of the point", langs, 12)


def _check_normal_curve(figure, who, langs):
    """A normal curve from its mean and standard deviation, with regions shaded under it."""
    pair = figure["normal_curve"]
    said = (f"{who}: normal_curve is [mean, standard deviation], such as normal_curve = [70, 4], with the standard "
            f"deviation above 0.")
    if not (isinstance(pair, list) and len(pair) == 2):
        raise PackError(said)
    mean, spread = _number(pair[0], who, "the mean"), _number(pair[1], who, "the standard deviation")
    if spread <= 0:
        raise PackError(said)
    shade = figure.get("shade", [])
    said = (f'{who}: shade is a region under the curve, [from, to], such as shade = [74, 78], or up to 4 of them, such as '
            f'shade = [[62, 66], [74, 78]]. "-inf" and "inf" are the two tails, and a third thing in a region is its label: '
            f'[74, 78, "13.5%"].')
    if isinstance(shade, list) and shade and not isinstance(shade[0], list):
        shade = [shade]
    if not (isinstance(shade, list) and len(shade) <= 4 and all(isinstance(region, list) and len(region) in (2, 3) for region in shade)):
        raise PackError(said)
    for region in shade:
        for at in (0, 1):
            end = region[at]
            if isinstance(end, float) and math.isinf(end) or end in ("-inf", "inf", "-∞", "∞", "+inf", "-infinity", "infinity"):
                region[at] = "-inf" if str(end).startswith("-") else "inf"
            else:
                _number(end, who, "an end of a shaded region")
        low, high = (-math.inf if end == "-inf" else math.inf if end == "inf" else float(_number(end, who, "an end")) for end in region[:2])
        if not low < high:
            raise PackError(said)
        if len(region) == 3:
            region[2] = _label(region[2], who, "the label of a shaded region", langs, 12)
    if shade or "shade" in figure:
        figure["shade"] = shade
    if figure.get("labels", "values") not in ("values", "z"):
        raise PackError(f'{who}: labels says what is written along the line: "values", the numbers the mean and each standard '
                        f'deviation come to, or "z", from -3 to 3. Left out, it is "values".')
    if "title" in figure:
        figure["title"] = _label(figure["title"], who, "the title", langs, 30)


def _check_sign_chart(figure, who, langs):
    """A sign chart: a number line cut at the numbers given, with the sign of an expression over each stretch. The
    page works the signs out."""
    figure["sign_chart"] = _expression(figure["sign_chart"], who, "sign_chart, the expression whose sign is charted",
                                       'sign_chart = "3x^2 - 6x - 9"', numbers=True)
    at = figure.get("at", [])
    # The checked answer, written in as the key's picture has it: "-1, 3", or "x = -1, x = 3", or one number.
    if isinstance(at, str):
        at = [re.sub(r"^\s*[A-Za-z]\s*=\s*", "", one).strip() for one in re.split(r",|\band\b|\bor\b", at) if one.strip()]
        at = [int(one) if re.fullmatch(r"-?\d+", one) else one for one in at]
    elif type(at) is int:
        at = [at]
    said = (f"{who}: at lists the numbers the line is cut at, where the expression is zero or has no value, such as "
            f'at = [-1, 3] or at = ["π/2", "3π/2"]: up to 8 of them, no two the same.')
    if not (isinstance(at, list) and len(at) <= 8):
        raise PackError(said)
    places = [_plot_number(one, who, "a number of at")[2] for one in at]
    if len({round(place, 9) for place in places}) < len(places):
        raise PackError(said)
    figure["at"] = at
    ends = [(_plot_number(figure[name], who, name)[2] if name in figure else None) for name in ("from", "to")]
    low, high = (-math.inf if ends[0] is None else ends[0]), (math.inf if ends[1] is None else ends[1])
    if not low < high or any(not low < place < high for place in places):
        raise PackError(f"{who}: from and to are the ends of the line where the chart is of a stretch of it, the smaller "
                        f"first, with every number of at between them: from = 0, to = \"2π\".")
    if "name" in figure:
        figure["name"] = _label(figure["name"], who, "the name of what is charted", langs, 12)
    for name, what in (("signs", "whether the signs are written: false leaves them for the student"),
                       ("arrows", "whether each stretch has an arrow that rises where the sign is + and falls where it is −")):
        if type(figure.get(name, name == "signs")) is not bool:
            raise PackError(f"{who}: {name} is true or false: {what}.")


def _check_line_graph(figure, who, langs):
    """A line graph drawn from its data: a dot over each name and a line from each to the next, or two or three
    lines. A value of "" is one the student plots, and the line breaks there."""
    first = figure["line_graph"][0] if isinstance(figure["line_graph"], list) and figure["line_graph"] else None
    many = len(first) - 1 if isinstance(first, list) and 3 <= len(first) <= 4 else 1
    rows = _check_rows(figure, who, langs, "line_graph", 'line_graph is 2 to 12 points, each [name, number], such as '
                       'line_graph = [["Jan", 12], ["Feb", 15], ["Mar", 9]]. For two or three lines, give every name that '
                       'many numbers, such as ["Jan", 12, 8], and a legend.', most=12, numbers=many)
    values = [_number(value, who, "a value of the line graph") for row in rows for value in row[1:] if value != ""]
    if many == 1 and "legend" in figure:
        raise PackError(f'{who}: legend goes with two or three numbers to a name, such as ["Jan", 12, 8]. With one line, '
                        f'axes says what it shows.')
    if many > 1:
        legend = figure.get("legend")
        if not (isinstance(legend, list) and len(legend) == many):
            raise PackError(f'{who}: legend names what each line stands for, in turn: {many} of them here, such as '
                            f'legend = ["North", "South"].')
        figure["legend"] = [_label(name, who, "a name in the legend", langs, 16) for name in legend]
    step, start = _number(figure.get("step", 1), who, "step"), _number(figure.get("from", 0), who, "from")
    if step <= 0:
        raise PackError(f"{who}: step is what each line of the scale counts, a number above 0. Left out, it is 1.")
    highest = max(values + [start])
    if highest == start and "top" not in figure:
        raise PackError(f"{who}: Nothing is above where the scale starts, so say where it ends, such as top = 10.")
    lines = -((start - highest) // step)
    top = _number(figure["top"], who, "top") if "top" in figure else start + lines * step
    count = (top - start) / step
    if count.denominator != 1 or count < 1 or top < highest or any(value < start for value in values):
        raise PackError(f"{who}: the scale runs from {figure.get('from', 0)} to top in whole steps of {figure.get('step', 1)}, and every "
                        f"value is on it. Left out, from is 0 and top is the first line at or above the highest value, "
                        f"{highest}.")
    if count > 12:
        raise PackError(f"{who}: a scale from {figure.get('from', 0)} to {top} in steps of {figure.get('step', 1)} would have "
                        f"{count} lines, and a line graph has at most 12. Use a larger step, or start the scale higher with from.")
    _check_axes(figure, who, langs, 'axes names the two sides of the graph, [what the names are, what the scale counts], '
                                    'such as axes = ["Month", "Dollars"].', 24)


def _check_space(figure, who, langs):
    """Three axes in space, with points and segments by their three numbers."""
    reach, step = figure["space"], figure.get("step", 1)
    if not (isinstance(reach, list) and len(reach) == 3 and all(_whole(far, 1, 1000) for far in reach) and _whole(step, 1, 1000)
            and all(far % step == 0 and far // step <= 12 for far in reach)):
        raise PackError(f"{who}: space is how far the x, y and z axes reach, [x, y, z], whole numbers such as "
                        f"space = [4, 5, 4], each a whole number of steps and at most 12 of them. Left out, step is 1.")

    def in_space(point):
        numbers = [_number(value, who, "a number of a point in space") for value in point]
        if any(abs(number) > far for number, far in zip(numbers, reach)):
            raise PackError(f"{who}: the point ({', '.join(str(value) for value in point)}) is past the end of an axis: "
                            f"they reach {reach[0]}, {reach[1]} and {reach[2]}.")
        return numbers
    points = figure.get("points", [])
    said = (f'{who}: points is up to 12 points, and a point is [x, y, z] or [x, y, z, name], such as '
            f'points = [[2, 3, 4, "P"]]. "open" after those makes it a hollow dot.')
    if not (isinstance(points, list) and len(points) <= 12 and all(isinstance(point, list) and len(point) >= 3 for point in points)):
        raise PackError(said)
    for point in points:
        in_space(point[:3])
        _drawn_how(point, 3, ("open", "closed"), who, said, langs, "a point", 1)
    segments = figure.get("segments", [])
    said = (f'{who}: segments is up to 12, and a segment is [x1, y1, z1, x2, y2, z2], between two different points, such as '
            f'segments = [[0, 0, 0, 3, 4, 2, "arrow", "v"]]. "arrow" after those makes it a vector, "dashed" draws it dashed, '
            f'and anything else is its name.')
    if not (isinstance(segments, list) and len(segments) <= 12 and all(isinstance(row, list) and len(row) >= 6 for row in segments)):
        raise PackError(said)
    for row in segments:
        if in_space(row[:3]) == in_space(row[3:6]):
            raise PackError(said)
        _drawn_how(row, 6, ("dashed", "arrow"), who, said, langs, "a segment", 0)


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
                   "clock": _check_clock, "money": _check_money, "ruler": _check_ruler, "span": _check_span, "fraction_wall": _check_fraction_wall, "area_model": _check_area_model,
                   "thermometer": lambda figure, who, langs: _check_gauge(figure, "thermometer", who, langs),
                   "beaker": lambda figure, who, langs: _check_gauge(figure, "beaker", who, langs),
                   "dial": lambda figure, who, langs: _check_gauge(figure, "dial", who, langs),
                   "balance": _check_balance, "calendar": _check_calendar, "dice": _check_dice, "domino": _check_domino, "fingers": _check_fingers,
                   "beads": _check_beads, "cube_train": _check_cube_train, "trace": _check_trace, "growing": _check_growing, "five_frame": _check_five_frame,
                   "card": _check_card, "path": _check_path, "pick": _check_pick, "match": _check_match, "pattern": _check_pattern,
                   "scene": _check_scene, "spinner": _check_spinner, "bar_graph": _check_bar_graph,
                   "line_plot": _check_line_plot, "plane": _check_plane, "number_chart": _check_number_chart,
                   "circle_graph": _check_circle_graph, "box_plot": _check_box_plot,
                   "protractor": _check_protractor, "solid": _check_solid,
                   "line_graph": _check_line_graph, "polar": _check_polar, "unit_circle": _check_unit_circle,
                   "normal_curve": _check_normal_curve, "sign_chart": _check_sign_chart, "space": _check_space,
                   "geometry": _check_geometry, "cubes": _check_cubes, "net": _check_net, "tiles": _check_tiles,
                   "histogram": _check_histogram, "stem_leaf": _check_stem_leaf, "gantt": _check_gantt,
                   "network": _check_network, "venn": _check_venn, "chips": _check_chips, "algebra_tiles": _check_algebra_tiles,
                   "tree": _check_tree, "factor_tree": _check_factor_tree, "mapping": _check_mapping, "machine": _check_machine,
                   "circuit": _check_circuit, "number_pyramid": _check_number_pyramid, "pascal": _check_pascal}


def _check_drill(pack, problems):
    """A drill sheet: up to DRILL_MOST facts, a time to do them in if it gives one, and no worked example, as it practises
    what is already learned."""
    if not problems:
        raise PackError('A drill sheet (sheet = "drill") is its facts: give them as [[problem]] tables.')
    if len(problems) > DRILL_MOST:
        raise PackError(f"A drill sheet has at most {DRILL_MOST} facts, and this one has {len(problems)}. Make two sheets.")
    if "example" in pack:
        raise PackError("A drill sheet practises facts the student already knows how to work out, so it has no worked "
                        "example: take out [example].")
    minutes = pack.get("minutes")
    if minutes is not None and (type(minutes) is not int or not 1 <= minutes <= 20):
        raise PackError("minutes is the time the drill sheet gives, a whole number of minutes from 1 to 20.")


def _check_figure(figure, who, langs):
    """A picture for a problem: one kind, with its numbers. The page draws it."""
    if figure is None:
        return
    kinds = [kind for kind in PICTURES if kind in figure] if isinstance(figure, dict) else []
    if len(kinds) != 1:
        raise PackError(f"{who}: a figure names one picture to draw: {', '.join(PICTURES)}. For example, figure = {{ box = [4, 3, 2] }}.")
    # alt is what the picture shows, in words, for a student who hears the sheet read aloud. A table is read as it is.
    allowed = (kinds[0],) + PICTURES[kinds[0]] + (() if kinds[0] == "table" else ("alt",))
    if set(figure) - set(allowed):
        raise PackError(f"{who}: a {kinds[0]} picture takes {_listed(allowed)} only.")
    alt = figure.pop("alt", None)
    _PICTURE_CHECKS[kinds[0]](figure, who, langs)
    if alt is not None:
        figure["alt"] = _alt(alt, who, langs)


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
# The most languages one pack is written in. A page shows one or two of them.
MOST_LANGUAGES = 4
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
# What only a checked problem that also says what to look for prints, what only one whose answers vary prints, and
# what only one whose answer is about right prints.
WORDS_EXPLAIN = ("lookFor", "explanation")
WORDS_VARIES = ("varies", "forExample")
# The heads of a proof's two columns, and the line under a proof on the key, which only a sheet with a proof prints.
WORDS_PROOF = ("statement", "reason", "proofChecked")
WORDS_ABOUT = ("about", "accept")
# And one that only a kindergarten sheet prints: kindergarten has a name where the other grades have a number.
WORDS_KINDERGARTEN = ("kindergarten",)
# One that only a pre-K sheet prints, and one that only a young sheet with a line for the adult prints.
WORDS_PRE_K = ("preK",)
WORDS_YOUNG = ("forAdult",)
# The words only a book prints: the line on its cover for the child's name, the heading of its list of chapters, and
# the heading of the answers at its back.
WORDS_BOOK = ("belongsTo", "contents", "answers")
# And one that only a pack with a [[standard]] table, a standard written out in full, prints above those standards on the key.
WORDS_STANDARD = ("standards",)
# And one that only a pack citing practices prints, before them on the key, in a language their catalog has no heading in.
WORDS_PRACTICES = ("practices",)
# The words of a drill sheet: the time it gives, and the chart its scores are kept on.
WORDS_DRILL = ("time", "tries")
# The word that names a version of a sheet on its masthead, Version B: only a pack with versions prints it.
WORDS_VERSION = ("version",)
# A version of a sheet is the same problems with other numbers, for a retake or a form B. A problem's
# [[problem.version]] tables each give its other givens and the answer they lead to, and the pictures and choices that
# change with them; a part of a problem changes its answer and choices in part = [{ answer = "..." }, ...]. A problem
# with none is the same in every version. Version A is the pack as written, B its first version, and so on.
VERSION_FIELDS = ("given", "answer", "figure", "key_figure", "choices", "part")
VERSION_PART_FIELDS = ("answer", "choices")
VERSION_LETTERS = "ABCD"
# The headings of an activity card, for a pack that has one, and of a page to print, for a pack that has one.
WORDS_ACTIVITY = ("activity", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes")
WORDS_MATERIAL = ("materials", "cutOut")
# How long a direction on a young sheet can be. An adult reads it aloud once, to a child who is looking at the picture.
SAY = 80
# And on a page of a book, how long the line of the story the adult reads before the direction can be, the line for
# the adult at the foot of the page, and the title of a chapter.
STORY = 200
PAGE_NOTE = 240
CHAPTER_TITLE = 60
_CODE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$")
# TOML turns \f, \b and \t in a double-quoted string into control characters, so "\frac" would silently become
# a form feed followed by "rac". Any of these in a pack's text means LaTeX was written in the wrong kind of string.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class PackError(Exception):
    """Something in the pack file itself is wrong. at: where, as the path of the field in the file, such as
    problem[p1].hints.en, said first; none where it is the pack as a whole, or the place is not known."""

    def __init__(self, message, at=None):
        super().__init__(f"{at}: {message}" if at else message)
        self.at = at


@contextlib.contextmanager
def _at(path):
    """What is found wrong inside, with no place of its own, is said at path."""
    try:
        yield
    except PackError as error:
        if error.at is None:
            raise PackError(str(error), at=path) from None
        raise


def _field(path, *names):
    """A field's path under path, such as problem[p1].hints.en: none where path is none."""
    return ".".join([path, *names]) if path else None


def is_young(pack):
    """Whether a pack is for young children, who do not read yet: sheet = "young", or a book of such pages."""
    return pack.get("sheet") in ("young", "book")


def is_book(pack):
    """Whether a pack asks for a book for young children: sheet = "book". It keeps every rule of the young sheet and
    prints one activity to a page, after a cover, with the answers at the back."""
    return pack.get("sheet") == "book"


def is_drill(pack):
    """Whether a pack asks for a drill sheet, short facts done against the clock: sheet = "drill"."""
    return pack.get("sheet") == "drill"


# The kinds of sheet a pack may ask for. Left out, it is the sheet with a grid to work in.
SHEETS = ("young", "drill", "book")
# What a fact on a drill sheet leaves out: it is a short question, its answer and its check.
DRILL_LEAVES_OUT = ("open", "part", "prove", "proof", "hints", "solution", "work", "steps", "key_steps", "figure", "key_figure",
                    "choices", "look_for")
# The most characters a fact on a drill sheet has in one language, and the most facts on one sheet.
DRILL_TEXT, DRILL_MOST = 40, 100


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


def _answered(problems):
    """Every problem, and every part of a problem with parts: each is something with an answer of its own, or open."""
    for problem in problems if isinstance(problems, list) else ():
        if not isinstance(problem, dict):
            continue
        yield problem
        for part in problem.get("part") if isinstance(problem.get("part"), list) else ():
            if isinstance(part, dict):
                yield part


def _stated_things(answer):
    """What a stated answer states, thing by thing: it is cut at its commas, leaving alone the commas inside brackets
    and the comma at the thousands of a number. So "4, 4" is two things and "(2, 3)" is one."""
    out, deep, start = [], 0, 0
    for at, char in enumerate(answer):
        if char in "([{⟨⦃":
            deep += 1
        elif char in ")]}⟩⦄":
            deep -= 1
        elif char == "," and deep == 0:
            if re.search(r"\d$", answer[:at]) and re.match(r"\d{3}(?!\d)", answer[at + 1:]):
                continue
            out.append(answer[start:at].strip())
            start = at + 1
    return out + [answer[start:].strip()]


def _checks_of(problem):
    """The code of every check a problem has: its own, or one for each of its parts."""
    parts = problem.get("part") if isinstance(problem.get("part"), list) else []
    return [item["check"] for item in [problem] + [part for part in parts if isinstance(part, dict)] if isinstance(item.get("check"), str)]


def _check_langs(pack, practices=False):
    """The pack's languages, up to four: each text is in each, with the same givens and checks. A page shows one of
    them, or two side by side. English when the pack does not say."""
    langs = pack.setdefault("langs", ["en"])
    if not isinstance(langs, list) or not 1 <= len(langs) <= MOST_LANGUAGES:
        raise PackError(f'langs lists the languages the pack is written in, one to {MOST_LANGUAGES}, such as langs = ["en"], '
                        f'langs = ["en", "ht"] or langs = ["en", "es", "ht"]. A page shows one or two of them: build_page.py '
                        f'--langs picks which.')
    for code in langs:
        if not isinstance(code, str) or not _CODE.match(code):
            raise PackError(f"{code!r} is not a language code. Use a short code such as en, es, ht, pt or vi.")
    if len(set(langs)) != len(langs):
        raise PackError("langs names the same language twice.")
    words = pack.get("words", {})
    if not isinstance(words, dict):
        raise PackError("words is a table per language: [words.ht] and so on.")
    problems = pack.get("problem") if isinstance(pack.get("problem"), list) else []
    asked = list(_answered(problems))
    needed = WORDS + (WORDS_OPEN if any(item.get("open") for item in asked) else ())
    # What to look for under a checked answer, and the line that says no program read the explanation. Where answers
    # vary the lines say what every right answer has, and that line is not printed.
    needed += ("lookFor",) if "lookFor" not in needed and any("look_for" in item and not item.get("open") for item in asked) else ()
    needed += ("explanation",) if any("look_for" in item and not item.get("open") and not item.get("varies") and "proof" not in item for item in asked) else ()
    needed += WORDS_PROOF if any("proof" in item for item in asked) else ()
    needed += WORDS_VARIES if any(item.get("varies") for item in asked) else ()
    needed += WORDS_ABOUT if any("within" in item for item in asked) else ()
    needed += WORDS_KINDERGARTEN if is_kindergarten(pack.get("grade")) else ()
    needed += WORDS_PRE_K if is_pre_k(pack.get("grade")) else ()
    needed += WORDS_YOUNG if is_young(pack) and (pack.get("for_adult") or any("for_adult" in problem for problem in problems)) else ()
    needed += WORDS_BOOK if is_book(pack) else ()
    needed += WORDS_STANDARD if pack.get("standard") else ()
    needed += WORDS_PRACTICES if practices or pack.get("practices") else ()
    needed += WORDS_DRILL if is_drill(pack) else ()
    needed += WORDS_ACTIVITY if pack.get("activity") else ()
    needed += WORDS_MATERIAL if pack.get("material") else ()
    for code in langs:
        given = words.get(code, {})
        unknown = sorted(set(given) - set(WORDS + WORDS_OPEN + WORDS_EXPLAIN + WORDS_VARIES + WORDS_ABOUT + WORDS_KINDERGARTEN + WORDS_PRE_K + WORDS_YOUNG + WORDS_BOOK +
                                          WORDS_STANDARD + WORDS_PRACTICES + WORDS_DRILL + WORDS_VERSION + WORDS_ACTIVITY +
                                          WORDS_MATERIAL) - {"direction"})
        if unknown:
            raise PackError(f"[words.{code}] has words the kit does not use: {', '.join(unknown)}.")
        # Which way the language is written. The kit knows it for Arabic, Hebrew, Persian, Urdu and their like.
        if "direction" in given and given["direction"] not in ("rtl", "ltr"):
            raise PackError(f'[words.{code}] direction is "rtl" for a language written from right to left, or "ltr".')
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
        if "about" in needed and "{}" not in given["about"]:
            raise PackError(f"[words.{code}] about needs {{}} where the answer goes, such as \"about {{}}\".")
        if "accept" in needed and not ("{low}" in given["accept"] and "{high}" in given["accept"]):
            raise PackError(f"[words.{code}] accept needs {{low}} and {{high}} where the least and the greatest answer taken go, "
                            f"such as \"accept {{low}} to {{high}}\".")
    _check_number_words(pack.get("number_words"), langs)
    _check_numbers(pack.get("numbers"), langs)
    return langs


def _check_number_words(tables, langs):
    """The words for numbers in a language the math engine does not read numbers in: [number_words.pt] with "três" = 3. The
    answer checks read them in a problem's text, so a number written as a word counts as stated."""
    if tables is None:
        return
    if not isinstance(tables, dict) or not tables:
        raise PackError('number_words is a table per language of the words for numbers: [number_words.pt] with "três" = 3.')
    for code, table in tables.items():
        if code not in langs:
            raise PackError(f"[number_words.{code}] is for a language this pack is not in. langs is {', '.join(langs)}.")
        if code in BUILT_IN:
            raise PackError(f"The math engine reads number words in {code} itself. [number_words] is for another language.")
        if not isinstance(table, dict) or not table:
            raise PackError(f'[number_words.{code}] lists a word in quotes and its number on each line, such as "três" = 3.')
        for word, value in table.items():
            if not re.fullmatch(r"[^\W\d_]+(?:[ -][^\W\d_]+)*", word):
                raise PackError(f"[number_words.{code}] has {word!r}, which is not a word. Write the word for a number, "
                                f'or the several words of one: "vinte e cinco" = 25.')
            if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= EXACT_MOST:
                raise PackError(f'[number_words.{code}] {word} needs a whole number, such as "três" = 3.')


THOUSANDS = (",", ".", " ", "'", "’", "٬", "")


def _check_numbers(tables, langs):
    """How a language writes its numbers, where that is not 1,234.5: [numbers.es] with decimal = ",". The math engine reads
    the language's text that way and prints its numbers that way."""
    if tables is None:
        return
    how = ('numbers is a table per language of how it writes a number, where that is not 1,234.5: [numbers.es] with '
           'decimal = ",".')
    if not isinstance(tables, dict) or not tables:
        raise PackError(how)
    for code, table in tables.items():
        if code not in langs:
            raise PackError(f"[numbers.{code}] is for a language this pack is not in. langs is {', '.join(langs)}.")
        if not isinstance(table, dict) or not table:
            raise PackError(f'[numbers.{code}] says how the language writes a number: decimal = ",", thousands = "." and, '
                            f'where its digits are not 0 to 9, digits = "٠١٢٣٤٥٦٧٨٩".')
        unknown = sorted(set(table) - {"decimal", "thousands", "digits"})
        if unknown:
            raise PackError(f"[numbers.{code}] has {_listed(unknown)}. It takes decimal, thousands and digits.")
        decimal = table.get("decimal", ".")
        if decimal not in (".", ",", "٫"):
            raise PackError(f'[numbers.{code}] decimal is the mark before the decimal places: ".", "," or "٫".')
        thousands = table.get("thousands", "." if decimal == "," else ",")
        if thousands not in THOUSANDS:
            raise PackError(f'[numbers.{code}] thousands is the mark at the thousands: ",", ".", " ", "\'" or "٬", or "" for none.')
        if thousands == decimal:
            raise PackError(f"[numbers.{code}] uses {decimal!r} for the decimal mark and for the thousands. Give thousands "
                            f'another mark, or "" for none.')
        if "digits" in table:
            digits = table["digits"]
            right = isinstance(digits, str) and len(digits) == 10
            for value, digit in enumerate(digits if right else ""):
                try:
                    right = right and unicodedata.decimal(digit) == value
                except ValueError:
                    right = False
            if not right:
                raise PackError(f'[numbers.{code}] digits is the language\'s ten digits in order, from zero to nine: '
                                f'digits = "٠١٢٣٤٥٦٧٨٩".')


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
    if sum(1 for problem in problems if "trap" in problem or any("trap" in part for part in problem.get("part", []) if isinstance(part, dict))) < 2:
        raise PackError("The pack names a gap in focus, so at least two problems need a trap: code that works out the "
                        "answer a student with the gap would give. The page checks that it differs from the right answer.")


_COUNTS = {4: "four", 6: "six", 8: "eight"}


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
    """A given as the page writes it among words: a list with commas between its values. A word given in each
    language is measured by the longest of them."""
    if isinstance(value, dict):
        return max((str(word) for word in value.values()), key=len, default="")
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
            f'to {GIVEN_LIST_MOST} of these, as a set of data is: times = [9, 72, 105]. A word that differs by language is '
            f'given in each: start = {{ en = "Monday", es = "lunes" }}.')
    if not isinstance(given, dict) or len(given) > GIVEN_MOST or ("given" in problem and not given):
        raise PackError(said)
    for name, value in given.items():
        if not _NAME.match(name):
            raise PackError(said)
        if isinstance(value, list) and not 1 <= len(value) <= GIVEN_LIST_MOST:
            raise PackError(said)
        if isinstance(value, dict):
            # A word in each language: the text of each prints its own, and a check reads the one being checked.
            if set(value) != set(langs) or not all(isinstance(word, str) for word in value.values()):
                raise PackError(f'{who}: a given that differs by language is a word in each of the pack\'s languages and no '
                                f'other, as {name} = {{ en = "Monday", es = "lunes" }}. A number is given once: '
                                f'[numbers.<code>] says how a language writes it.')
            if any(_number_like(word) for word in value.values()):
                raise PackError(f'{who}: its given {name} is a number in each language. A number is given once: '
                                f'[numbers.<code>] says how a language writes it. A given in each language is for words.')
        for one in (list(value.values()) if isinstance(value, dict) else value if isinstance(value, list) else [value]):
            if isinstance(one, bool) or not isinstance(one, (int, float, str)):
                raise PackError(said)
            if isinstance(one, float) and isinstance(value, list):
                raise PackError(f'{who}: write {one} in the given {name} in quotes, "{one}", so it is read exactly.')
            if isinstance(one, float):
                raise PackError(f'{who}: write the given {name} in quotes, {name} = "{one}", so it is read exactly.')
            if isinstance(one, str) and not (one.strip() and len(one) <= 40 and not re.search(r"[{}\\]", one)):
                raise PackError(said)
    kept = {name for check in _checks_of(problem) for name in _KEEPS.findall(check)}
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
        if kind == "given" and isinstance(given[name], dict):
            raise PackError(f"{who}: its {where} writes {{given.{name}}}, a word given in each language. A picture is the "
                            f"same in every language: write the word in the text, and give the picture a label in each "
                            f"language where it takes one.")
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
    kept = {name for check in _checks_of(problem) for name in _KEEPS.findall(check)}
    for name in ("figure", "key_figure"):
        if name in problem:
            if name == "figure" and any(kind == "given" for _, text in _strings(problem[name], "")
                                        for kind, _ in _PLACE.findall(text)):
                # The checker needs to know which given each picture field came from.
                # Keep the original alongside the filled, validated picture used for drawing.
                problem["_figure_template"] = problem[name]
            problem[name] = _given_in(problem[name], given, who, kept if name == "key_figure" else None)


_ANSWER_PLACE = re.compile(r"\{answer\.([a-h]|[1-9][0-9]*)\}")


def _answers_for(problem):
    """The answers a key can print one at a time, by the name each is written with: {answer.1} and {answer.2} are the
    first and the second thing a list answer states, and {answer.a} is the answer of part (a)."""
    parts = problem.get("part")
    if isinstance(parts, list):
        return {PART_LETTERS[at]: part["answer"] for at, part in enumerate(parts[:len(PART_LETTERS)])
                if isinstance(part, dict) and not part.get("open") and isinstance(part.get("answer"), str)}
    answer = problem.get("answer")
    things = _stated_things(answer) if isinstance(answer, str) else []
    return {str(at): thing for at, thing in enumerate(things, 1)} if len(things) > 1 else {}


def _answer_in(figure, answer, answers=None):
    """A copy of a picture with the answer wherever the picture has "{}" alone: a whole number as a number, anything
    else as the pack wrote it. "{answer.2}" alone is the second thing a list answer states, and "{answer.b}" the
    answer of part (b)."""
    def value(text):
        whole = re.fullmatch(r"-?(\d{1,3}(,\d{3})+|\d+)", text.strip())   # 12 and 34,206
        return int(text.replace(",", "")) if whole else text

    if isinstance(figure, str):
        place = _ANSWER_PLACE.fullmatch(figure)
        if figure == "{}" and answer is not None:
            return value(answer)
        if place and answers and place[1] in answers:
            return value(answers[place[1]])
        return figure
    if isinstance(figure, dict):
        # A clock's hands show a time whichever half of the day it is in: 1:10 p.m. is drawn as 1:10.
        half = re.fullmatch(r"(\d{1,2}:\d{2})\s*[AaPp]\.?\s?[Mm]\.?", answer.strip()) if answer is not None else None
        # A display shows which half too.
        if figure.get("clock") == "{}" and half:
            said = " " + answer.strip()[len(half[1]):].strip().lower().replace(".", "").replace(" ", "")[0] + ".m." if figure.get("as") == "digital" else ""
            return {**figure, "clock": half[1] + said}
        return {key: _answer_in(inner, answer, answers) for key, inner in figure.items()}
    if isinstance(figure, list):
        return [_answer_in(inner, answer, answers) for inner in figure]
    return figure


def _check_key_figure(problem, who, langs):
    """The picture on the key: how the finished work looks. "{}" in it is the checked answer. Where the picture takes a
    label the page writes the answer there, marked. Where it takes a number, such as how tall a bar is or how many
    counters there are, the answer is that number: it is written in here, and the page, which shows nothing until
    the answer has checked, draws the picture from it. So the key's picture cannot disagree with the key's answer."""
    key = problem.get("key_figure")
    answer = problem["answer"] if isinstance(problem.get("answer"), str) else None
    answers = _answers_for(problem)
    marked = any(text == "{}" or _ANSWER_PLACE.fullmatch(text) for _, text in _strings(key, ""))
    if key is not None and not problem.get("open") and isinstance(problem.get("part"), list) and any("{}" in text for _, text in _strings(key, "")):
        raise PackError(f'{who}: {{}} is the one answer of a problem, and this one has an answer for each part. Write '
                        f'{{answer.a}} where the answer of part (a) goes, {{answer.b}} for part (b), and so on.')
    if key is None or problem.get("open") or not marked:
        try:
            _check_figure(key, who, langs)
        except PackError as error:
            if not any(_PLACE.fullmatch(text) for _, text in _strings(key, "")):
                raise
            raise PackError(f'{error} A value a check kept can be written in a label of the key\'s picture. Where the '
                            f'picture takes a number, write the number, or "{{}}" for the answer: a number written there is held to '
                            f'the answer and to the values the check kept.') from None
        return
    try:
        _check_figure(copy.deepcopy(key), who, langs)
    except PackError as unfilled:
        if answer is None and not answers:
            # An answer in each language is words: it goes where the picture takes a label.
            raise PackError(f'{unfilled} An answer given in each language is written where the picture takes a label.') from None
        filled = _answer_in(key, answer, answers)
        try:
            _check_figure(filled, who, langs)
        except PackError as error:
            if answer is not None and not any(_ANSWER_PLACE.fullmatch(text) for _, text in _strings(key, "")):
                raise PackError(f'{error} That is with the answer, {answer}, drawn where it has "{{}}".') from None
            said = ", ".join(f"{{answer.{name}}} = {text}" for name, text in answers.items())
            raise PackError(f'{error} That is with the answers drawn where the picture has them: {said}.') from None
        problem["key_figure"] = filled
        return
    _check_figure(key, who, langs)


def _check_drawn_by_hand(figure, problem, who):
    """A key's picture that differs from the worksheet's, or has more than it, in a place where the answer has been
    typed in by hand, alone or with its sign or its unit, is asked to say "{}" there instead: then the page draws the
    answer the checks confirmed, and no other. A key that already has a place for the answer is left alone, since a
    number equal to the answer may then be another of the picture's numbers."""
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

    key = problem.get("key_figure")
    if not (isinstance(figure, dict) and isinstance(key, dict)):
        return
    if any("{}" in text or _ANSWER_PLACE.search(text) for _, text in _strings(key, "")):
        return
    compare(figure, key)
    answer = problem["answer"].strip()
    # The answer with its sign or its unit: 72° for 72, 13 cm for 13, $4 for 4.
    numeric = re.fullmatch(r"-?\d[\d,]*(\.\d+)?|-?\d+/\d+|-?\d+ \d+/\d+", answer)
    dressed = re.compile(r"(\$?)" + re.escape(answer) + r"(\s?(?:°[CF]?|%|[^\W\d_]+[²³]?(?:/[^\W\d_]+)?))?") if numeric else None
    for was, now in changed:
        if type(now) not in (int, str):
            continue
        text = str(now).strip()
        sign = dressed.fullmatch(text) if dressed and text != answer else None
        if text != answer and not (sign and (sign[1] or sign[2])):
            continue
        there = f"where the picture on the worksheet has {was!r}" if was is not None else "added to the picture on the worksheet"
        place = '"{}"' if text == answer else f'"{sign[1]}{{}}{sign[2] or ""}"'
        raise PackError(f'{who}: its key_figure has {now!r} {there}, and that is the answer, typed in by hand. '
                        f'Write {place} there, and the key draws the answer the checks confirmed, so the picture cannot '
                        f'disagree with it.')


def _check_lines(lines, langs, who, name, most, what, path=None):
    """A few lines of text in each of the pack's languages, such as what to look for in a response. path: where the
    table that has them is, for the message."""
    for language in langs:
        mine = lines.get(language) if isinstance(lines, dict) else None
        if not (isinstance(mine, list) and 1 <= len(mine) <= most and all(isinstance(line, str) and line.strip() for line in mine)):
            raise PackError(f"{who}: {name} needs one to {_COUNTS[most]} lines in {language}: {what}.", at=_field(path, name, language))


def _check_solution(solution, langs, who, parts=None, answer=None, path=None):
    """One way to solve a problem, step by step, for the key. Its last step states the answer as {}: the key prints
    the checked answer there, so the solution cannot end on a different one. parts: for a problem with parts, the
    letters of the parts that have an answer: the solution states each at {answer.a}, {answer.b} and so on.
    answer: the stated answer. Where it states several things, the solution may state each in its place instead, at
    {answer.1}, {answer.2} and so on."""
    if solution is None and parts is not None:
        raise PackError(f"{who} needs a solution: one way to solve it, step by step, for the key. Give it "
                        f"[problem.solution] with one to eight steps in each language, and {{answer.a}} where the "
                        f"answer of part (a) goes, {{answer.b}} for part (b), and so on.", at=_field(path, "solution"))
    if solution is None:
        raise PackError(f"{who} needs a solution: one way to solve it, step by step, for the key. Give it "
                        f"[problem.solution] with one to eight steps in each language, and {{}} in the last step "
                        f"where the answer goes.", at=_field(path, "solution"))
    _check_lines(solution, langs, who, "solution", 8, "one way to solve it, step by step, for the key", path)
    for language in langs:
        if parts is not None:
            said = " ".join(solution[language])
            missing = [letter for letter in parts if f"{{answer.{letter}}}" not in said]
            if missing:
                raise PackError(f"{who}: the solution in {language} states the answer of each part, and it does not state "
                                f"that of {_listed([f'({letter})' for letter in missing])}. Write "
                                f"{{answer.{missing[0]}}} where the answer of part ({missing[0]}) goes, and the key "
                                f"prints the checked answer there.", at=_field(path, "solution", language))
            if re.search(r"\{\}", said):
                raise PackError(f"{who}: its solution in {language} has {{}}, the one answer of a problem, and this one "
                                f"has an answer for each part. Write {{answer.a}} for part (a), and so on.",
                                at=_field(path, "solution", language))
        elif "{}" not in solution[language][-1]:
            things = min((len(_stated_things(text)) for text in (answer.values() if isinstance(answer, dict) else [answer]) if isinstance(text, str)), default=0)
            said = " ".join(solution[language])
            if things > 1 and all(f"{{answer.{at}}}" in said for at in range(1, things + 1)):
                continue
            raise PackError(f"{who}: the last step of the solution in {language} states the answer. Write {{}} where "
                            f"the answer goes, and the key prints the checked answer there."
                            + (f" Or state each of its {things} things in its place: {{answer.1}}, {{answer.2}} and so on." if things > 1 else ""),
                            at=_field(path, "solution", language))


def _number_like(text):
    return bool(re.fullmatch(r"[-+−]?[$€£]?\d[\d.,\s/]*%?", text.strip()))


def _check_traps(item, who, langs):
    """The mistakes a problem knows. trap as code is one. [[problem.trap]] tables are several: each gives the code for
    what its mistake leads to and the words for the mistake, so the key can say which mistake gives which answer."""
    if "trap" not in item:
        return
    trap = item["trap"]
    if isinstance(trap, str):
        if not trap.strip():
            raise PackError(f"{who}: trap is code that works out the answer the gap gives, such as 'return F(3 + 4, 5 + 5);'.")
        return
    how = (f"{who}: trap is code that works out the answer the gap gives, such as 'return F(3 + 4, 5 + 5);'. For several "
           f"known mistakes it is one to {_COUNTS[TRAPS_MOST]} [[problem.trap]] tables, each with gives, the code for what "
           f"that mistake leads to, and mistake, the words for it in each language.")
    if not (isinstance(trap, list) and 1 <= len(trap) <= TRAPS_MOST and all(isinstance(one, dict) for one in trap)):
        raise PackError(how)
    for number, one in enumerate(trap, 1):
        mine = f"{who}, trap {number}" if len(trap) > 1 else f"{who}, trap"
        _refuse_unknown(one, TRAP_FIELDS, mine)
        if not (isinstance(one.get("gives"), str) and one["gives"].strip()):
            raise PackError(f"{mine} has no gives: the code that works out what this mistake leads to, such as "
                            f"gives = 'return F(3 + 4, 5 + 5);'.")
        mistake = one.get("mistake")
        for language in langs:
            if not (isinstance(mistake, dict) and isinstance(mistake.get(language), str) and mistake[language].strip()):
                raise PackError(f"{mine} needs mistake in {language}: a few words that say what the mistake is, such as "
                                f"\"adds the tops and adds the bottoms\". The key prints them beside the answer it gives.")
            if len(mistake[language]) > 120:
                raise PackError(f"{mine}: mistake in {language} is a few words, at most 120 characters.")


def _check_grid_choices(item, who, langs, figure=None):
    """Choices on a sheet with a grid: two to six answers to choose from, lettered A, B, C. The checks find which one is
    the answer, by its value, and refuse a set where none is or two are. The key prints the letter."""
    choices = item["choices"]
    how = (f'{who}: choices is two to {_COUNTS[CHOICES_MOST]} answers to choose from, each in quotes or a whole number, such '
           f'as choices = ["5/8", "3/4", "1/2", "2/3"]. The sheet letters them A, B, C, and the key prints the letter of '
           f'the one that is the answer. Words are given in each language: '
           f'choices = {{ en = ["even", "odd"], es = ["par", "impar"] }}.')
    if item.get("open"):
        raise PackError(f"{who} is open, so it has no answer to choose: take out choices.")
    if item.get("varies") or "within" in item:
        raise PackError(f"{who}: choices are answers of which one is right, so they do not go with varies or within.")
    if _answered_on(figure):
        raise PackError(f"{who} is answered on its picture, so it takes no choices.")
    tables = choices if isinstance(choices, dict) else {None: choices}
    if isinstance(choices, dict):
        if set(choices) != set(langs) or not isinstance(item.get("answer"), dict):
            raise PackError(f"{how} Choices in each language go with an answer in each language, "
                            f'as answer = {{ en = "even", es = "par" }}, and there is a list for each of the pack\'s languages.')
    sizes = set()
    for language, listed in tables.items():
        if not (isinstance(listed, list) and 2 <= len(listed) <= CHOICES_MOST):
            raise PackError(how)
        for at, choice in enumerate(listed):
            if isinstance(choice, float):
                raise PackError(f'{who}: write the choice {choice} in quotes, "{choice}", so it is read exactly.')
            if isinstance(choice, bool) or not isinstance(choice, (int, str)) or (isinstance(choice, str) and not (choice.strip() and len(choice) <= 60)):
                raise PackError(how)
            listed[at] = str(choice)
        if len(set(listed)) != len(listed):
            raise PackError(f"{who}: two of its choices are the same. Each choice is a different answer.")
        sizes.add(len(listed))
    if len(sizes) > 1:
        raise PackError(f"{who}: its choices are the same number of answers in each language, in the same order, so that "
                        f"one letter is the answer in both.")


# Deliberately small MathJSON-style subset shared by the JS and Rust checkers.
MATH_OPS = ("Add", "Subtract", "Multiply", "Divide", "Rational", "Power", "Given")
MATH_NODES = 96
MATH_DEPTH = 16


def _generated_lesson(item):
    math = item.get("math") if isinstance(item, dict) else None
    return isinstance(math, dict) and math.get("operation") in ("isolate", "power_roots")


def _prepare_lessons(entries, owner, langs):
    """Ask Rust for all generated fields in one pass. It checks any fields already present."""
    selected = [entry for entry in entries if _generated_lesson(entry)]
    if not selected:
        return
    for entry in selected:
        code = entry["math"].get("benchmark", "MA")
        if not (isinstance(code, str) and code.strip()):
            raise PackError(f"{entry.get('id', 'A lesson')}: math.benchmark is a code in quotes, as format version 1 writes it, "
                            f"or left out: what a lesson is for goes in [cite].")
    kind = " or ".join(sorted({"math."+entry["math"]["operation"] for entry in selected}))
    # The engine is handed the math alone: what the pack cites, and a lesson's math.benchmark, never change it.
    request = {k: owner[k] for k in ("letters", "sheet") if k in owner}
    request.update(checker="dsl", langs=langs, problem=[
        {**entry, "math": {k: v for k, v in entry["math"].items() if k != "benchmark"}} for entry in selected])
    try:
        process = subprocess.run(["node", str(Path(__file__).with_name("math_engine.mjs")), "lesson-pack"],
                                 input=json.dumps(request, allow_nan=False), capture_output=True, text=True, timeout=30)
        if process.returncode not in (0, 1) or not process.stdout:
            raise PackError(f"{kind} could not run the bundled checker. {process.stderr.strip()[:320]}")
        fields = json.loads(process.stdout)
    except (OSError, subprocess.TimeoutExpired, ValueError, TypeError) as error:
        raise PackError(f"{kind} needs a valid assignment, Node and the bundled checker. {error}") from None
    if process.returncode:
        raise PackError(f"{kind} failed. " + " ".join(fields))
    if len(fields) != len(selected) or not all(isinstance(f, dict) for f in fields):
        raise PackError(f"{kind} did not return a checked lesson for each assignment.")
    for entry, generated in zip(selected, fields):
        entry.update(generated)


def _check_math(item, who):
    """Validate the original tree and typeset it without evaluating or cancelling anything."""
    math = item["math"]
    if not isinstance(math, dict) or math.get("operation") not in ("evaluate", "solve"):
        raise PackError(f"{who}: math.operation is evaluate or solve.")
    solve = math["operation"] == "solve"
    fields = ("operation", "statement", "variable", "domain", "requires") if solve else ("operation", "statement")
    _refuse_unknown(math, fields, f"{who} math")
    if "within" in item or item.get("varies") or item.get("choices") or isinstance(item["answer"], dict) or item.get("show_as") == "text":
        raise PackError(f"{who}: math checks a fixed, exact answer.")
    kind = item.get("response", {}).get("kind")
    if kind and ((solve and kind != "set") or (not solve and kind in ("list", "set"))):
        raise PackError(f"{who}: math.solve takes a set of solutions and math.evaluate takes one number.")
    variable = math.get("variable")
    if solve and (math.get("domain") != "real" or not isinstance(variable, str) or not re.fullmatch("[a-zA-Z]", variable)):
        raise PackError(f"{who}: math.solve needs one variable such as x and domain = \"real\".")
    budget = MATH_NODES

    def render(node, level=0, parent=0):
        nonlocal budget
        budget -= 1
        if budget < 0 or level > MATH_DEPTH:
            raise PackError(f"{who}: math supports {MATH_NODES} expressions nested at most {MATH_DEPTH} levels.")
        if type(node) is int and abs(node) <= 1_000_000:
            return f"({node})" if node < 0 and parent else str(node)
        if solve and node == variable:
            return node
        if isinstance(node, list) and len(node) == 2 and node[0] == "Given" and isinstance(node[1], str) and re.fullmatch("[a-z][a-z0-9_]*", node[1]):
            name = "{given." + node[1] + "}"
            return f"({name})" if parent else name
        if not isinstance(node, list) or len(node) != 3 or node[0] not in MATH_OPS[:-1]:
            raise PackError(f"{who}: invalid math expression. Use integers up to 1000000, the variable, or {', '.join(MATH_OPS)}.")
        op, a, b = node
        if op == "Power":
            if type(b) is not int or not 1 <= b <= 8:
                raise PackError(f"{who}: math powers take a whole exponent from 1 to 8.")
            power = render(a, level + 1, 4) + "^{" + str(b) + "}"
            return f"({power})" if parent >= 4 else power
        if op in ("Divide", "Rational"):
            if b == 0:
                raise PackError(f"{who}: math division needs a nonzero denominator.")
            if op == "Rational" and not all(type(n) is int or (isinstance(n, list) and n[:1] == ["Given"]) for n in (a, b)):
                raise PackError(f"{who}: math Rational takes two integers. Use Divide for expressions.")
            return r"\frac{" + render(a, level + 1) + "}{" + render(b, level + 1) + "}"
        precedence = 2 if op == "Multiply" else 1
        sign = {"Add": " + ", "Subtract": " - ", "Multiply": r" \times "}[op]
        line = render(a, level + 1, precedence) + sign + render(b, level + 1, precedence + (op == "Subtract"))
        return "(" + line + ")" if precedence < parent else line

    def relation(node, head, sign):
        if not isinstance(node, list) or len(node) != 3 or node[0] != head:
            raise PackError(f'{who}: math needs ["{head}", left, right].')
        return render(node[1]) + sign + render(node[2])

    formula = math.get("statement")
    shown = relation(formula, "Equal", " = ") if solve else render(formula)
    requires = math.get("requires", [])
    if not isinstance(requires, list) or len(requires) > 8:
        raise PackError(f"{who}: math.requires takes up to eight NotEqual conditions.")
    for guard in requires:
        shown += r",\quad " + relation(guard, "NotEqual", r" \ne ")
    for lang, text in item["text"].items():
        if isinstance(text, str) and "{math}" in text:
            item["text"][lang] = text.replace("{math}", r"\(" + shown + r"\)")


def _check_response(item, who):
    rule = item["response"]
    if not isinstance(rule, dict) or rule.get("kind") not in RESPONSE_KINDS:
        raise PackError(f'{who}: response needs a kind from {", ".join(RESPONSE_KINDS)}.')
    kind = rule["kind"]
    options = {"isolated": ("variable",), "fraction": ("denominator", "simplified"), "scientific": ("figures",)}
    _refuse_unknown(rule, ("kind", *options.get(kind, ())), f"{who} response")
    if "figures" in rule and (type(rule["figures"]) is not int or not 1 <= rule["figures"] <= 20):
        raise PackError(f"{who}: response.figures must be an integer from 1 to 20.")
    if "denominator" in rule:
        n = rule["denominator"]
        if type(n) is not int or not 1 <= n <= EXACT_MOST or rule.get("simplified"):
            raise PackError(f"{who}: response can require a positive whole denominator or simplified = true.")
    if not isinstance(rule.get("simplified", False), bool):
        raise PackError(f"{who}: response.simplified is true or false.")
    if item.get("varies") or "choices" in item or isinstance(item["answer"], dict) or item.get("show_as") == "text":
        raise PackError(f"{who}: response goes with a fixed written answer.")
    if kind == "isolated" and not (isinstance(rule.get("variable"), str) and re.fullmatch("[A-Za-z]", rule["variable"])):
        raise PackError(f"{who}: response.variable names the single letter to isolate.")
    if kind in ("expanded", "factored", "isolated") and (item.get("show_as") != "math" or "within" in item):
        raise PackError(f'{who}: use show_as = "math" without within for a {kind} response.')
    if kind == "set" and "within" in item:
        raise PackError(f"{who}: within gives a tolerance for each number in order. Use it with a list or a number.")
    if kind in ("fraction", "decimal", "money", "mixed", "scientific") and item.get("show_as", kind) != kind:
        raise PackError(f"{who}: show_as and the requested response form must agree.")


def _check_letters(item, who):
    """letters says which letters stand for numbers above zero, as a problem that says "assume the letters are
    positive" does. A check then takes the square root of x squared as x, and ln(x^2 y) as 2 ln x + ln y. A letter
    left out stands for any real number: the square root of x squared is |x|."""
    letters = item["letters"]
    if not (isinstance(letters, dict) and letters):
        raise PackError(f'{who}: letters says which letters stand for numbers above zero, as a problem that says '
                        f'"assume the letters are positive" does: letters = {{ x = "positive", y = "positive" }}. A letter '
                        f'left out stands for any real number.')
    for name, kind in letters.items():
        if not (isinstance(name, str) and len(name) == 1 and name.isalpha() and name not in "eiπ"):
            raise PackError(f"{who}: {name!r} in letters is not a letter a check works with. Name one letter, such as x, "
                            f"A or θ, and not e, i or π, which are numbers.")
        if kind not in LETTER_KINDS:
            raise PackError(f'{who}: a letter in letters is "positive", a number above zero: letters = {{ {name} = '
                            f'"positive" }}, not {kind!r}. A letter left out stands for any real number.')


def _check_answered(item, who, langs, young=False, figure=None, *, generated=False):
    """What a problem, or one part of a problem, states as its answer, and what goes with an answer: what to look for
    in the explanation, the known mistakes, choices, answers that vary and an answer that is about right."""
    answer = item["answer"]
    if isinstance(answer, float):
        raise PackError(f"{who}: write the answer in quotes, \"{answer}\", so it is read exactly.")
    if isinstance(answer, dict):
        # A word answer in each language: Friday and viernes. Its check is run for each, and is handed language.
        if set(answer) != set(langs) or not all(isinstance(text, (str, int)) and not isinstance(text, bool) and str(text).strip() for text in answer.values()):
            raise PackError(f'{who}: an answer given in each language has one for each of the pack\'s languages, as '
                            f'answer = {{ en = "Friday", es = "viernes" }}. Its check is handed language, the one being '
                            f'checked, and returns the answer in that one.')
        if all(_number_like(str(text)) for text in answer.values()):
            raise PackError(f"{who}: its answer is a number in each language. A number is stated once, and "
                            f"[numbers.<code>] says how a language writes its numbers. An answer in each language is for words.")
        if item.get("show_as") not in (None, "text"):
            raise PackError(f'{who}: an answer given in each language is words, so it is shown as text: take out show_as, '
                            f'or say show_as = "text".')
        if "within" in item:
            raise PackError(f"{who}: within goes with an answer that is a number, and an answer in each language is words.")
        item["answer"] = {language: str(text) for language, text in answer.items()}
    elif isinstance(answer, bool) or not isinstance(answer, (str, int)):
        raise PackError(f'{who}: answer is what the key prints, in quotes or a whole number: answer = "3/4". Words can be '
                        f'given in each language: answer = {{ en = "Friday", es = "viernes" }}.')
    else:
        item["answer"] = str(answer)
    if not (isinstance(item.get("check"), str) and item["check"].strip()):
        raise PackError(f"{who}: check is code that works the answer out and returns it, such as 'return F(3, 4).add(F(1, 8));'.")
    if "cross_check" in item and not (isinstance(item["cross_check"], str) and item["cross_check"].strip()):
        raise PackError(f"{who}: cross_check is code that works the answer out a second, different way.")
    if "look_for" in item:
        # A problem that is solved and explained: the key prints the checked answer, and what to look for in the words.
        _check_lines(item["look_for"], langs, who, "look_for", 4, "what a strong explanation shows")
    _check_traps(item, who, langs)
    if "letters" in item:
        _check_letters(item, who)
    if "response" in item:
        _check_response(item, who)
    if "math" in item:
        if not generated:
            _check_math(item, who)
    elif any("{math}" in text for text in item.get("text", {}).values()):
        raise PackError(f"{who}: {{math}} needs a math statement.")
    varies = item.get("varies", False)
    if not isinstance(varies, bool):
        raise PackError(f"{who}: varies is true where the problem has many right answers, and is left out otherwise.")
    if varies:
        wrong = item.get("wrong")
        if not (isinstance(wrong, list) and 1 <= len(wrong) <= 6 and all(isinstance(one, (str, int)) and not isinstance(one, bool) and str(one).strip() for one in wrong)):
            raise PackError(f'{who}: where answers vary (varies = true), answer is one right answer, for example, and wrong '
                            f'lists one to six answers that are not right, each in quotes or a whole number: '
                            f'wrong = ["1/2", "1/4"]. check tests the answer it is handed and returns true or false, and has '
                            f'to take the first and refuse the others.')
        if isinstance(item["answer"], dict):
            raise PackError(f"{who}: where answers vary, the answer is one example, stated once and not in each language.")
        if "within" in item:
            raise PackError(f"{who}: within is for one answer that is about right, and varies for many right answers. Use one.")
        item["wrong"] = [str(one) for one in wrong]
    elif "wrong" in item:
        raise PackError(f"{who}: wrong lists answers that are not right for a problem whose answers vary (varies = true).")
    if "within" in item:
        near = item["within"] if isinstance(item["within"], list) else [item["within"]]
        how = (f'{who}: within is how far from the stated answer an answer may be and still be taken, a number above 0 in '
               f'quotes: within = "0.5". For a list answer it can be one for each number: within = ["0.5", "5"].')
        if not near or any(isinstance(one, (bool, float)) or not isinstance(one, (str, int)) for one in near):
            raise PackError(how)
        for one in near:
            try:
                size = Fraction(str(one).strip())
            except (ValueError, ZeroDivisionError):
                raise PackError(how) from None
            if size <= 0:
                raise PackError(how)
        if item.get("show_as") in ("text", "math"):
            raise PackError(f"{who}: within goes with an answer that is a number, and this one is shown as {item['show_as']}.")
        things = len(_stated_things(item["answer"]))
        if len(near) not in (1, things):
            raise PackError(f"{who}: within has {len(near)} numbers and the answer states {things}. Give one for all, or one for each.")
    if "choices" in item and not young:
        _check_grid_choices(item, who, langs, figure)


# LaTeX between \( and \) or \[ and \]: a brace there is LaTeX's, as in \frac{1}{2}, and no place.
_LATEX = re.compile(r"\\\((?:.|\n)*?\\\)|\\\[(?:.|\n)*?\\\]")
_MATH_LIKE = re.compile(r"\{\s*math\s*\}")


def _check_places(item, who, fields, path=None):
    """{} and {math} are places the kit fills in, and nothing else is: {} with the checked answer where the key prints it
    (fields: where this one may write it), and {math} with the math statement in the text of a problem with math, filled
    in as it is checked (_check_math). One anywhere else would print as it is written."""
    for field in WRITTEN + ("key_figure", "proof"):
        texts = [text for _, text in (_strings(item.get(field), "") if field in ("key_figure", "proof") else _lines_of(item.get(field)))]
        for text in texts:
            prose = _LATEX.sub("", text)
            if re.search(r"\{\s+\}", prose):
                raise PackError(f"{who}: its {field} has {{ }}. Write {{}} with nothing between the braces where the key "
                                f"prints the checked answer, in the last step of a solution or in key_figure.", at=_field(path, field))
            if "{}" in prose and field not in fields:
                raise PackError(f"{who}: its {field} has {{}}, the place where the key prints the checked answer, and the "
                                + (f"answer is printed in {_listed(fields)} only. " if fields else "answer is not printed here. ")
                                + "Take it out, or write the words themselves.", at=_field(path, field))
            for found in _MATH_LIKE.findall(prose):
                if found != "{math}":
                    raise PackError(f"{who}: its {field} has {found}. Write {{math}} with nothing else between the braces.",
                                    at=_field(path, field))
                raise PackError(f"{who}: its {field} has {{math}}, which prints the math statement of a problem with math "
                                f"(operation evaluate or solve) in its text, and nothing fills it in here. Take it out, or "
                                f"write the math in \\( \\).", at=_field(path, field))


def _check_answer_places(item, who, fields, parts=None, path=None):
    """{answer.1} and {answer.2} are the first and the second thing a list answer states, and {answer.a} the answer of
    part (a). The key prints them: in the steps of a solution and in key_figure. fields: where this one may write them,
    and {} too (_check_places). path: where the item is, for the message."""
    _check_places(item, who, fields, path)
    answer = item.get("answer")
    stated = [len(_stated_things(text)) for text in (answer.values() if isinstance(answer, dict) else [answer]) if isinstance(text, str)]
    count = min(stated) if stated else 0
    for field in WRITTEN + ("figure", "key_figure"):
        texts = [text for _, text in (_strings(item.get(field), "") if field in ("figure", "key_figure") else _lines_of(item.get(field)))]
        for text in texts:
            if re.search(r"\{\s*answer\b", _ANSWER_PLACE.sub("", text)):
                raise PackError(f"{who}: its {field} has a place for an answer that is not written as one. Write {{answer.1}} "
                                f"for the first thing a list answer states, or {{answer.a}} for the answer of part (a), "
                                f"with nothing else between the braces.", at=_field(path, field))
            for key in _ANSWER_PLACE.findall(text):
                if field not in fields:
                    raise PackError(f"{who}: its {field} writes {{answer.{key}}}. An answer is printed on the key only: in "
                                    f"the steps of the solution and in key_figure.", at=_field(path, field))
                if key.isdigit() and parts is not None:
                    raise PackError(f"{who}: its {field} writes {{answer.{key}}}, and this problem has an answer for each "
                                    f"part: write {{answer.a}} for part (a), and so on.", at=_field(path, field))
                if key.isdigit() and (count < 2 or int(key) > count):
                    raise PackError(f"{who}: its {field} writes {{answer.{key}}}, the thing numbered {key} of a list answer, "
                                    f"and the answer states {count if count else 'none'}. {{}} is the whole answer.",
                                    at=_field(path, field))
                if not key.isdigit() and (parts is None or key not in parts):
                    raise PackError(f"{who}: its {field} writes {{answer.{key}}}, the answer of part ({key}), and "
                                    + ("this problem has no parts." if parts is None else f"it has no part ({key}) with an answer."),
                                    at=_field(path, field))


PROOF_SHOW = ("none", "statements", "reasons")
PROOF_LINES = 24


def _proof_words(value, who, what, langs, longest):
    """A statement of a proof, what it proves, or a reason: words or math in quotes, the same in every language, or
    given in each of the pack's languages, as { en = "Given", es = "Dado" }."""
    said = (f'{who}: {what} is words or math in quotes, of at most {longest} characters, such as "m∠1 + m∠2 = 180" or '
            f'"Linear pair", or given in each of the pack\'s languages, as {{ en = "Given", es = "Dado" }}.')
    if isinstance(value, dict):
        if set(value) != set(langs) or not all(isinstance(words, str) for words in value.values()):
            raise PackError(said)
        texts = list(value.values())
    elif isinstance(value, str):
        texts = [value]
    else:
        raise PackError(said)
    if any(not words.strip() or len(words) > longest for words in texts):
        raise PackError(said)
    return value


def _check_proof(problem, who, langs, young):
    """A proof in two columns: prove, what it proves, and proof, each line a statement and the reason for it. The math engine
    reads each line: a statement that follows from the lines before it by its reason, or one the reason gives."""
    if young:
        raise PackError(f"{who}: a young sheet asks one thing at a time, and a proof is many: take out proof.")
    if "part" in problem or problem.get("open"):
        raise PackError(f"{who} is a proof, which the math engine checks line by line: it is a problem of its own, not open and with no parts.")
    extra = [key for key in ("answer", "check", "cross_check", "trap", "show_as", "unit", "choices", "varies", "wrong", "within", "response", "math",
                             "solution", "steps", "key_steps", "given") if key in problem]
    if extra:
        raise PackError(f"{who} is a proof: the proof is its answer, printed on the key in two columns, and the math engine checks each "
                        f"line of it. Take out {', '.join(extra)}.")
    _proof_words(problem["prove"], who, "prove, what the proof shows,", langs, 120)
    lines = problem["proof"]
    if not (isinstance(lines, list) and 2 <= len(lines) <= PROOF_LINES and all(isinstance(line, list) and len(line) == 2 for line in lines)):
        raise PackError(f'{who}: proof is two to {PROOF_LINES} lines, each a statement and its reason, such as '
                        f'proof = [["m∠1 + m∠2 = 180", "Linear pair"], ["m∠2 + m∠3 = 180", "Linear pair"], ...]. The last statement is what it proves.')
    for at, (statement, reason) in enumerate(lines, 1):
        _proof_words(statement, who, f"the statement on line {at} of the proof", langs, 120)
        _proof_words(reason, who, f"the reason on line {at} of the proof", langs, 80)
    show = problem.get("proof_show", "none")
    if show not in PROOF_SHOW:
        raise PackError(f'{who}: proof_show is what the worksheet prints of the proof for the student to finish: "statements" '
                        f'(the student gives the reasons), "reasons" (the student gives the statements) or "none" (an empty '
                        f'table with a row for each line). Left out, it is none.')
    if "look_for" in problem:
        _check_lines(problem["look_for"], langs, who, "look_for", 4, "what a strong proof shows")


def _check_parts(problem, who, langs, young):
    """Parts (a), (b), (c) of one problem: they share its words, its picture and its given numbers, and each has words,
    an answer and a check of its own, or is open. Returns the letters of the parts that have an answer."""
    parts = problem["part"]
    if young:
        raise PackError(f"{who}: a young sheet asks one thing at a time. Give each part as an activity of its own.")
    if problem.get("open"):
        raise PackError(f"{who} is open and has parts. Leave open out of the problem, and say open = true in each part "
                        f"that has no answer for a program to work out.")
    own = [key for key in ("answer", "check", "cross_check", "trap", "show_as", "unit", "choices", "varies", "wrong", "within", "response", "math", "look_for") if key in problem]
    if own:
        raise PackError(f"{who} has parts, and each part has an answer and a check of its own: move {', '.join(own)} into "
                        f"the parts, as [[problem.part]] tables.")
    if not (isinstance(parts, list) and 2 <= len(parts) <= len(PART_LETTERS) and all(isinstance(part, dict) for part in parts)):
        raise PackError(f"{who}: part is two to {_COUNTS[len(PART_LETTERS)]} [[problem.part]] tables, lettered (a), (b), (c) in "
                        f"the order they are given. Each has text, and an answer and a check, or open = true and look_for.")
    if _answered_on(problem.get("figure")):
        raise PackError(f"{who} is answered on its picture, which shows one answer, so it takes no parts.")
    checked = []
    for at, part in enumerate(parts):
        letter = PART_LETTERS[at]
        mine = f"{who}, part ({letter})"
        _refuse_unknown(part, PART_FIELDS, mine)
        for language in langs:
            if not (isinstance(part.get("text"), dict) and isinstance(part["text"].get(language), str) and part["text"][language].strip()):
                raise PackError(f"{mine} has no text in {language}: what this part asks.")
        is_open = part.get("open", False)
        if not isinstance(is_open, bool):
            raise PackError(f"{mine}: open is true or false.")
        if is_open:
            extra = [key for key in PART_FIELDS if key in part and key not in ("text", "open", "look_for", "check")]
            if extra:
                raise PackError(f"{mine} is open, so it has no answer for a program to work out: take out {', '.join(extra)}. "
                                f"The key prints its look_for lines instead.")
            if "check" in part and not (isinstance(part["check"], str) and re.search(r"\bkeep\s*\(", part["check"])):
                raise PackError(f'{mine}: the check of an open part is code that works out the numbers its key shows and keeps '
                                f'each, such as \'keep("dots", given.a + given.b);\'.')
            _check_lines(part.get("look_for"), langs, mine, "look_for", 4, "what a strong response shows")
        else:
            for key in ("answer", "check"):
                if key not in part:
                    raise PackError(f"{mine} has no {key}. A part with no answer for a program to work out says open = true.")
            if "show_as" in part and part["show_as"] not in SHOW_AS:
                raise PackError(f"{mine} has show_as {part['show_as']!r}. Use one of: {', '.join(SHOW_AS)}.")
            _check_answered(part, mine, langs, figure=problem.get("figure"))
            _check_unit(part, mine, langs)
            checked.append(letter)
        _check_answer_places(part, mine, ())
    return checked


def _examples(pack):
    """The worked examples of a pack: one [example] table, or [[example]] given once or twice."""
    example = pack.get("example")
    return [one for one in (example if isinstance(example, list) else [example]) if isinstance(one, dict)]


def _forget_figure_templates(pack):
    """Discard checker-only figure sources before embedding page data."""
    for item in _examples(pack) + pack.get("problem", []):
        item.pop("_figure_template", None)


def _check_examples(example, langs):
    """One worked example, or two: a second one shows the same kind of problem again, with its own numbers."""
    if isinstance(example, list):
        if not (1 <= len(example) <= 2 and all(isinstance(one, dict) for one in example)):
            raise PackError("A worksheet shows one worked example, or two: [example], or [[example]] given twice. "
                            "A sheet for trying a problem before being shown how says example = false instead.")
        for at, one in enumerate(example):
            # Where it is, for what is said of it: example, or example[1] and example[2] of two.
            with _at("example" if len(example) == 1 else f"example[{at + 1}]"):
                _check_example(one, langs, "The worked example" if len(example) == 1 else f"The {('first', 'second')[at]} worked example")
        for language in langs:
            if len(example) == 2 and _filled(example[0]["text"][language], example[0].get("given", {})).strip() == \
                    _filled(example[1]["text"][language], example[1].get("given", {})).strip():
                raise PackError(f"The two worked examples have the same text in {language}. Give the second its own "
                                f"numbers. To solve one problem two ways, give one example two methods: [[example.method]].")
        return
    with _at("example"):
        _check_example(example, langs)


def _check_example(example, langs, who="The worked example"):
    """The worked example at the top of the worksheet. A sheet for trying a problem before being shown how has none,
    and its pack says so with example = false, so that leaving it out is a choice and not an oversight."""
    if example is False:
        return
    if not isinstance(example, dict) or not example.get("text") or not (example.get("steps") or example.get("method")):
        raise PackError("The pack needs a worked example: an [example] table with answer, check, text and steps, "
                        "so the worksheet shows what is wanted. A sheet for trying a problem before being shown how "
                        "says example = false instead.")
    _refuse_unknown(example, EXAMPLE_FIELDS, who)
    for key in ("answer", "check"):
        if key not in example:
            raise PackError(f"{who} has no {key}.")
    if isinstance(example["answer"], float):
        raise PackError(f"{who}: write the answer in quotes, \"{example['answer']}\", so it is read exactly.")
    if isinstance(example["answer"], dict):
        _check_answered(example, who, langs)
    else:
        example["answer"] = str(example["answer"])
    if "show_as" in example and example["show_as"] not in SHOW_AS:
        raise PackError(f"{who} has show_as {example['show_as']!r}. Use one of: {', '.join(SHOW_AS)}.")
    _check_unit(example, who, langs)
    # Two methods side by side: the same problem solved two ways, each with a name and its own steps.
    shown = example
    if "method" in example:
        methods = example["method"]
        if "steps" in example:
            raise PackError(f"{who} has steps and methods. With two methods side by side, each method has its own steps: "
                            f"take out the example's steps.")
        if not (isinstance(methods, list) and len(methods) == 2 and all(isinstance(method, dict) for method in methods)):
            raise PackError(f"{who}: method is two [[example.method]] tables, the same problem solved two ways, each with a "
                            f"name and two to five steps in each language. The sheet prints them side by side.")
        for number, method in enumerate(methods, 1):
            _refuse_unknown(method, METHOD_FIELDS, f"{who}, method {number}")
            for language in langs:
                name = method.get("name")
                if not (isinstance(name, dict) and isinstance(name.get(language), str) and name[language].strip() and len(name[language]) <= 40):
                    raise PackError(f"{who}, method {number} needs a name in {language}, at most 40 characters, such as "
                                    f"\"Partial products\".")
                steps = method.get("steps")
                if not (isinstance(steps, dict) and isinstance(steps.get(language), list) and 2 <= len(steps[language]) <= 5
                        and all(isinstance(step, str) and step.strip() for step in steps[language])):
                    raise PackError(f"{who}, method {number} needs two to five steps in {language}.")
        # What the two methods write of the example's values is checked as its steps are.
        shown = {**example, "steps": {language: [step for method in methods for step in method["steps"][language]] for language in langs}}
    # Its steps are its solution, so a value its check kept can be printed in them; its text states its givens.
    given = _check_given(shown, who, langs, written=("text", "steps"), kept_in=("steps",), stated_in=("text",))
    _write_given(example, given, who)
    _check_answer_places(shown, who, ("steps",))
    _check_figure(example.get("figure"), who, langs)
    _check_not_marked(example.get("figure"), who)
    for language in langs:
        if not example["text"].get(language):
            raise PackError(f"{who} has no text in {language}.")
        if "method" not in example and not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"{who} needs two to five steps in {language}.")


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


def _short_texts(table, name, who, langs, what, most):
    """One line of text in each language, at most so many characters long."""
    _texts(table, name, who, langs, what)
    for language in langs:
        if len(table[language]) > most:
            raise PackError(f"{who}: {name} is at most {most} characters in {language}: {what}.")


def _check_book(pack, langs, problems, base_dir=None, cited=None):
    """What only a book has: a cover, chapters that group its pages in order, and on each page a line of the story and
    a line for the adult. Every other rule of a young sheet holds on each page."""
    cover = pack.get("cover")
    if cover is not None:
        if not isinstance(cover, dict):
            raise PackError("[cover] is a table: the picture on the book's cover (figure or image) and a line under its title (subtitle).")
        _refuse_unknown(cover, COVER_FIELDS, "[cover]")
        has_figure, has_image = "figure" in cover, "image" in cover
        if has_figure and has_image:
            raise PackError("[cover]: give figure or image for the cover's picture, not both.")
        if has_image:
            cover["image"] = _resolve_image(cover["image"], base_dir, "The cover's image", IMAGE_BANNER_MAX_BYTES)
            if "outline" in cover:
                cover["outline"] = _resolve_image(cover["outline"], base_dir, "The cover's outline", IMAGE_BANNER_MAX_BYTES)
            if "alt" in cover:
                cover["alt"] = _alt(cover["alt"], "The cover", langs)
        else:
            if "outline" in cover:
                raise PackError("[cover]: outline is the black-and-white version of image, so it goes with image.")
            if "alt" in cover:
                raise PackError("[cover]: alt goes with image; put alt inside figure instead.")
            _check_figure(cover.get("figure"), "The cover", langs)
        if "subtitle" in cover:
            _short_texts(cover["subtitle"], "subtitle", "[cover]", langs, "a line under the book's title", PAGE_NOTE)
    chapters, ids = pack.get("chapter"), []
    if chapters is not None:
        if not isinstance(chapters, list) or not chapters or not all(isinstance(chapter, dict) for chapter in chapters):
            raise PackError("chapter is given as [[chapter]] tables, one for each part of the book: its id, its title and "
                            "what its pages work to, in [chapter.cite].")
        # A chapter cites what its pages work to, and a code is a framework's: the two are compared together.
        pairs = [(framework, code) for framework, codes in (cited.cite if cited else {}).items() for code in codes]
        version, worked = cited.version if cited else 1, {}
        for number, chapter in enumerate(chapters, 1):
            _refuse_unknown(chapter, CHAPTER_FIELDS, f"Chapter {number}")
            cid = chapter.get("id")
            if not isinstance(cid, str) or not cid.strip() or "." in cid or cid in ids:
                raise PackError(f'Chapter {number} needs an id of its own, a short name in quotes such as "count", which '
                                f'the problems on its pages give as their chapter.')
            ids.append(cid)
            _short_texts(chapter.get("title"), "title", f"Chapter {cid}", langs, "its name, printed on its first page", CHAPTER_TITLE)
            chapter_cite, wrong = _chapter_cite(chapter, version)
            for line in wrong:
                raise PackError(line)
            worked[cid] = [(framework, code) for framework, codes in chapter_cite.items() for code in codes]
            unlisted = [code for framework, code in worked[cid] if (framework, code) not in pairs]
            if unlisted:
                raise PackError(f"Chapter {cid} works to {', '.join(unlisted)}, which the pack's benchmarks do not list. Add it there."
                                if version < 2 else f"Chapter {cid} works to {', '.join(unlisted)}, which the pack does not cite. "
                                f"Add it to the pack's [cite].")
            if "art" in chapter:
                _check_art(chapter["art"], f"Chapter {cid}", langs, base_dir)
        # Where every chapter says what it works to, even as an empty list, the pack cites no standard that no chapter
        # works to. A practice is how the work is done, and no chapter has to name one.
        if all("cite" in chapter or "benchmarks" in chapter for chapter in chapters):
            practices = {(book.id, entry["code"]) for book, entries in lookup.resolve(cited.cite) for entry in entries
                         if entry["kind"] == "practice"} if cited else set()
            unworked = [pair[1] for pair in pairs if pair not in practices and not any(pair in mine for mine in worked.values())]
            if unworked:
                raise PackError(("The pack's benchmarks list" if version < 2 else "The pack cites") + f" {', '.join(unworked)}, "
                                f"and no chapter works to it. Add it to the chapter whose pages work to it, or take it out.")
    order = []
    for problem in problems:
        pid, named = problem.get("id"), problem.get("chapter")
        if not ids and named is not None:
            raise PackError(f"Problem {pid} names chapter {named!r}, and the book has no [[chapter]] tables to name.")
        if ids:
            if named not in ids:
                raise PackError(f"Problem {pid} needs chapter, the id of the chapter its page is in: {', '.join(ids)}.")
            if not order or order[-1] != named:
                if named in order or ids.index(named) < ids.index(order[-1] if order else ids[0]):
                    raise PackError(f"Problem {pid} is in chapter {named}, out of turn: a chapter's pages come together, "
                                    f"and the chapters come in the order of the [[chapter]] tables.")
                order.append(named)
        if "story" in problem:
            _short_texts(problem["story"], "story", f"Problem {pid}", langs,
                         "a sentence or two of the story, which the adult reads before the direction", STORY)
        if "for_adult" in problem:
            _short_texts(problem["for_adult"], "for_adult", f"Problem {pid}", langs,
                         "the line for the adult at the foot of its page: what it practises, or what to say", PAGE_NOTE)
        if "art" in problem:
            _check_art(problem["art"], f"Problem {pid}", langs, base_dir)
    empty = [cid for cid in ids if cid not in order]
    if empty:
        raise PackError(f"Chapter {empty[0]} has no pages: give a problem chapter = {empty[0]!r}, or take the chapter out.")


def _texts(table, name, who, langs, what):
    """One line of text in each of the pack's languages."""
    for language in langs:
        if not (isinstance(table, dict) and isinstance(table.get(language), str) and table[language].strip()):
            raise PackError(f"{who} needs {name} in {language}: {what}.")


MATERIAL = ("pieces", "across", "copies", "cut", "title", "note", "match", "fair")
MATCH_MOST = 4
# Numbers written as words on a piece, in the two languages the kit ships: "three" and "tres" are 3.
_WORD_NUMBERS = {
    "en": dict(zip("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
                   "seventeen eighteen nineteen twenty".split(), range(21))) | {"thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
                                                                               "seventy": 70, "eighty": 80, "ninety": 90, "hundred": 100, "one hundred": 100},
    "es": dict(zip("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis "
                   "diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis "
                   "veintisiete veintiocho veintinueve".split(), range(30))) | {"un": 1, "una": 1, "treinta": 30, "cuarenta": 40, "cincuenta": 50,
                                                                              "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90, "cien": 100},
}
# What a coin or a note of each money is worth, in its cents.
_COIN_CENTS = {"penny": 1, "nickel": 5, "dime": 10, "quarter": 25, "half dollar": 50, "dollar coin": 100,
               "1c": 1, "2c": 2, "5c": 5, "10c": 10, "20c": 20, "50c": 50, "€1": 100, "€2": 200,
               "1p": 1, "2p": 2, "5p": 5, "10p": 10, "20p": 20, "50p": 50, "£1": 100, "£2": 200}


def _written_value(text, language, number_words=None):
    """The one number or time some written words on a piece say: 7, 3/4, 1 1/2, 0.5, 50%, $1.25, 35¢, 3:30, seven, siete
    or twenty-one. Money is in its cents, and a time is ("time", "3:30"). None where it says no one number. In a
    language the kit has no number words for, the pack's own [number_words.<code>] say them, each word whole."""
    words = " ".join(str(text).strip().lower().split())
    found = _TIME.match(words)
    if found:
        return ("time", f"{int(found[1])}:{found[2]}{' ' + found[3] if found[3] else ''}")
    found = re.fullmatch(r"[$€£](\d+)(?:\.(\d\d))?", words)
    if found:
        return ("money", int(found[1]) * 100 + int(found[2] or 0))
    found = re.fullmatch(r"(\d+) ?(?:¢|c|p|cents?|centavos?)", words)
    if found:
        return ("money", int(found[1]))
    found = re.fullmatch(r"(\d+(?:\.\d+)?) ?%", words)
    if found:
        return Fraction(found[1]) / 100
    if _NUMBER.match(words):
        whole, _, rest = words.partition(" ")
        return Fraction(whole) + Fraction(rest) if rest else Fraction(words)
    table = _WORD_NUMBERS.get(language)
    if table is None:
        own = {" ".join(str(word).lower().split()): number for word, number in ((number_words or {}).get(language) or {}).items()}
        return Fraction(own[words]) if words in own else None
    if words in table:
        return Fraction(table[words])
    tens, _, ones = words.replace("-", " ").partition(" y " if language == "es" else " ")
    if tens in table and ones in table and table[tens] % 10 == 0 and 20 <= table[tens] <= 90 and 1 <= table[ones] <= 9:
        return Fraction(table[tens] + table[ones])
    return None


def _piece_value(piece, langs, number_words=None):
    """The one number, amount of money or time a piece of a page to print shows: a numeral; written words that say
    one; or what a picture counts. None where it shows no one number. A label in each language says it in each, and
    each has to say the same."""
    if type(piece) is int:
        return Fraction(piece)
    if not isinstance(piece, dict):
        return None
    if set(piece) == {"label"}:
        label = piece["label"]
        said = {code: _written_value(label[code] if isinstance(label, dict) else label, code, number_words) for code in langs}
        values = set(said.values())
        if len(values) > 1:
            return ("differ", said)
        return values.pop()
    for kind in ("ten_frame", "five_frame", "card", "objects"):
        if kind in piece:
            value = piece[kind]
            return Fraction(sum(value) if isinstance(value, list) else value)
    if "tally" in piece and not isinstance(piece["tally"], list):
        return Fraction(piece["tally"])
    if "blocks" in piece:
        value = piece["blocks"]
        return Fraction(100 * value[0] + 10 * value[1] + value[2] if isinstance(value, list) else value)
    if "money" in piece:
        return ("money", sum(_COIN_CENTS[item] if isinstance(item, str) else 100 * item for item in piece["money"]))
    if "shaded" in piece and not isinstance(piece["shaded"], list):
        parts, whole = _shaded_amount(piece["shaded"])
        return Fraction(parts, whole)
    if "clock" in piece and piece["clock"]:
        return _written_value(piece["clock"], langs[0])
    return None


def _shown_value(value):
    """A value a piece shows, as a person writes it: 7, 3/4, 35¢ or 3:30."""
    if isinstance(value, tuple):
        return f"{value[1]}¢" if value[0] == "money" else str(value[1])
    return str(value)


def _check_matched(material, who, langs, number_words=None):
    """Pieces that are to be matched, match at a time and in the order given: each set shows one number, one amount
    of money or one time, worked out from what each piece shows."""
    size, pieces = material["match"], material["pieces"]
    if not _whole(size, 2, MATCH_MOST) or isinstance(size, bool):
        raise PackError(f"{who}: match is how many pieces show the same thing, {2} to {MATCH_MOST}: match = 2 for pairs, given one "
                        f"after the other, such as a numeral and then its ten frame. Left out, the pieces are not matched.")
    if len(pieces) % size:
        raise PackError(f"{who}: match = {size} takes the pieces {size} at a time, and it has {len(pieces)} of them. "
                        f"Give a whole number of sets.")
    for start in range(0, len(pieces), size):
        values = []
        for place in range(start, start + size):
            value = _piece_value(pieces[place], langs, number_words)
            if isinstance(value, tuple) and value[0] == "differ":
                raise PackError(f"{who}, piece {place + 1}: its label says " + _listed([f"{_shown_value(one) if one is not None else 'no number'} in {code}" for code, one in value[1].items()])
                                + ". Each language says the same thing.")
            if value is None:
                raise PackError(f"{who}, piece {place + 1}: the math engine reads no one number, amount of money or time on it, so it "
                                f"cannot say what it matches. A piece to match is a numeral, written words that say a number, "
                                f'a fraction, an amount or a time ({{ label = "3/4" }}, {{ label = "seven" }}), or a picture '
                                f"that counts one: ten_frame, five_frame, card, objects, tally, blocks, money, shaded or clock.")
            values.append(value)
        # Money and a bare number are both read in cents.
        plain = [value[1] if isinstance(value, tuple) and value[0] == "money" else value for value in values]
        if any(one != plain[0] for one in plain):
            raise PackError(f"{who}: pieces {start + 1} to {start + size} are a set to match, and they show "
                            f"{_listed([_shown_value(value) for value in values])}. Each set shows one thing: change the piece that "
                            f"is off, or put the pieces in sets of {size}, one set after another.")


def _check_fair(material, who):
    """A page to print that says fair = true: each spinner on it gives each of its outcomes the same chance."""
    if material["fair"] is not True:
        raise PackError(f"{who}: fair = true says that each spinner on the page gives each of its outcomes the same chance. "
                        f"Left out, the page says nothing about chances.")
    spinners = [(place, piece) for place, piece in enumerate(material["pieces"], 1) if isinstance(piece, dict) and "spinner" in piece]
    if not spinners:
        raise PackError(f"{who}: fair = true is about the spinners on the page, and it has none.")
    for place, piece in spinners:
        parts = piece["spinner"]
        sizes = piece.get("sizes", [1] * len(parts))
        shares = {}
        for part, share in zip(parts, sizes):
            shares[str(part)] = shares.get(str(part), 0) + share
        if len(set(shares.values())) > 1:
            total = sum(sizes)
            raise PackError(f"{who}, piece {place}: the spinner gives " + _listed([f"{name} {Fraction(share, total)}" for name, share in shares.items()])
                            + " of the turns, so it is not fair. Give each outcome the same share: one part each, or sizes "
                            "that add up the same for each.")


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
        if "match" in material:
            _check_matched(material, who, langs, pack.get("number_words"))
        if "fair" in material:
            _check_fair(material, who)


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


def _versions(pack):
    """The letters of a pack's versions: A alone, or A and one more for each [[problem.version]] its problems give."""
    counts = set()
    for number, problem in enumerate(pack.get("problem") or [], 1):
        if not isinstance(problem, dict) or "version" not in problem:
            continue
        who, versions = f"Problem {problem.get('id', number)}", problem["version"]
        if not isinstance(versions, list) or not 1 <= len(versions) <= len(VERSION_LETTERS) - 1 or not all(isinstance(one, dict) for one in versions):
            raise PackError(f"{who}: its versions are [[problem.version]] tables, one to {len(VERSION_LETTERS) - 1}, each with the "
                            f"givens and the answer of that version.")
        for at, one in enumerate(versions):
            where = f"{who}, version {VERSION_LETTERS[at + 1]}"
            unknown = sorted(set(one) - set(VERSION_FIELDS))
            if unknown:
                raise PackError(f"{where}: a version changes {_listed(list(VERSION_FIELDS), 'or')}, and not {', '.join(unknown)}. "
                                f"Its words, hints and steps are the problem's, written with {{given.NAME}} so they follow.")
            if "given" in problem and (not isinstance(one.get("given"), dict) or set(one["given"]) != set(problem["given"])):
                raise PackError(f"{where}: give its own value of each of the problem's givens, {', '.join(problem['given'])}, "
                                f"in given = {{ ... }}.")
            if "given" not in problem and "given" in one:
                raise PackError(f"{where}: the problem has no givens for a version to change. Write its numbers as "
                                f"[problem.given] first, and {{given.NAME}} where they go.")
            if "answer" in problem and "answer" not in one:
                raise PackError(f"{where}: state the answer its own numbers lead to, answer = \"...\". check_answers.mjs "
                                f"works it out too, and the two must agree.")
            parts = problem.get("part") if isinstance(problem.get("part"), list) else []
            if "part" in one:
                if not parts or not isinstance(one["part"], list) or len(one["part"]) != len(parts) or not all(
                        isinstance(item, dict) and set(item) <= set(VERSION_PART_FIELDS) for item in one["part"]):
                    raise PackError(f"{where}: part lists each of the problem's {len(parts)} parts in order, each with its own "
                                    f"answer (and choices, if they change): part = [{{ answer = \"...\" }}, ...].")
            if any(isinstance(item, dict) and "answer" in item for item in parts) and "part" not in one:
                raise PackError(f"{where}: state the answer of each of its parts, part = [{{ answer = \"...\" }}, ...].")
            if not set(one) & {"given", "figure", "key_figure", "choices"}:
                raise PackError(f"{where}: a version has other numbers: give its givens, or the picture or choices that change.")
        counts.add(len(versions))
    if len(counts) > 1:
        raise PackError("Every problem with versions gives the same number of them, so each version of the sheet is whole. "
                        "A problem with none is the same in every version.")
    return list(VERSION_LETTERS[:1 + (counts.pop() if counts else 0)])


def with_version(pack, letter):
    """The pack as one of its versions: each problem with versions takes that version's givens, answer, pictures and
    choices. The [[problem.version]] tables are gone from it."""
    at = VERSION_LETTERS.index(letter)
    out = copy.deepcopy(pack)
    for problem in out.get("problem") or []:
        versions = problem.pop("version", None) if isinstance(problem, dict) else None
        if not versions or at == 0:
            continue
        for key, value in versions[at - 1].items():
            if key == "part":
                for part, changed in zip(problem["part"], value):
                    part.update(changed)
            else:
                problem[key] = value
    return out


class Cited(typing.NamedTuple):
    """What a pack cites from the standards catalogs, read once before the rest of it: its format version, each
    framework's codes, what is wrong with them, and whether any is a practice."""
    version: int
    cite: dict
    wrong: list
    practices: bool


def _chapter_cite(chapter, version):
    """What one chapter of a book cites: [cite] in format version 2, and Florida's codes in benchmarks. Returns
    ({framework: [code, ...]}, what is wrong)."""
    who = f"Chapter {chapter.get('id')}"
    cite, wrong = {}, []
    if "cite" in chapter:
        if version < 2:
            return {}, [f"{who}: [cite] is format version 2: put format_version = 2 at the top of the file to cite from the catalogs."]
        # An empty one says the chapter's pages work to none of what the pack cites, as benchmarks = [] does.
        cite, wrong = lookup.read_cite(chapter["cite"], who) if chapter["cite"] != {} else ({}, [])
    codes = chapter.get("benchmarks", [])
    if not isinstance(codes, list) or not all(isinstance(code, str) for code in codes):
        return cite, wrong + [f'{who}: benchmarks is a list of the codes its pages work to, such as ["MA.K.NSO.1.1"].']
    if codes:
        cite[FLORIDA] = list(dict.fromkeys(cite.get(FLORIDA, []) + codes))
    return cite, wrong


MATH_BENCHMARK_WARNING = ("math.benchmark is the format version 1 way to name the Florida benchmark of a generated "
                          "lesson. What a lesson is for never changes its math, so the engine does not read it, and "
                          "format version 3 takes it out: cite the benchmark in [cite].")


def _cites_a_lesson(entries):
    """Whether a problem, a part or an item names a benchmark in its math, as format version 1 does."""
    maths = [item.get("math") for entry in entries if isinstance(entry, dict)
             for item in [entry] + [part for part in entry.get("part") or [] if isinstance(part, dict)]]
    return any(isinstance(math, dict) and "benchmark" in math for math in maths)


def _read_cited(pack, name, warnings):
    """What a pack cites, read first: its format version, which nothing else is read before, then [cite] and the
    Florida codes format version 1 lists in benchmarks and practices. None of it goes to the math engine
    (for_engine)."""
    version, said = format_version(pack, name)
    if said:
        raise PackError(said)
    cite, wrong = lookup.citations(pack, version, "pack", warnings=warnings)
    if version >= 2 and warnings is not None:
        chapters = pack.get("chapter") if isinstance(pack.get("chapter"), list) else []
        if any(isinstance(chapter, dict) and chapter.get("benchmarks") for chapter in chapters):
            warnings.append(lookup.legacy_warning("benchmarks", "A [[chapter]]'s"))
        if _cites_a_lesson(pack.get("problem") or []):
            warnings.append(MATH_BENCHMARK_WARNING)
    try:
        practices = not wrong and lookup.cites_practices(cite)
    except lookup.CatalogError as error:
        wrong, practices = wrong + [str(error)], False
    return Cited(version, cite, wrong, practices)


# What a pack cites, in each format version: it says what the work is for, and never how its math is worked.
CITATIONS = ("citations", "format_version", "cite", "benchmarks", "practices", "standard")


def for_engine(pack):
    """The pack as the math engine is handed it: its math, with none of what it cites, in any format version. --json
    prints it, and generated lessons are asked for with none of it (_prepare_lessons)."""
    out = {key: value for key, value in pack.items() if key not in CITATIONS}

    def bare(table, fields):
        return {key: value for key, value in table.items() if key not in fields} if isinstance(table, dict) else table

    def lesson(item):
        if not isinstance(item, dict):
            return item
        item = dict(item, math=bare(item["math"], ("benchmark",))) if isinstance(item.get("math"), dict) else item
        return dict(item, part=[lesson(part) for part in item["part"]]) if isinstance(item.get("part"), list) else item

    if isinstance(out.get("chapter"), list):
        out["chapter"] = [bare(chapter, ("cite", "benchmarks")) for chapter in out["chapter"]]
    for field in ("example", "problem"):
        if isinstance(out.get(field), list):
            out[field] = [lesson(item) for item in out[field]]
        elif isinstance(out.get(field), dict):
            out[field] = lesson(out[field])
    return out


def check(pack, name="pack", base_dir=None, version=None, warnings=None):
    """Raise PackError with a reason when the pack is not usable. Return the pack, with answers as text.

    A pack with versions is checked in each of them; version: the one to return, A when not given. The pack returned
    says which it is, in version, and what they all are, in versions. It keeps the fields it was written with but
    format_version and [cite], which check_cited reads, and for_engine gives what the math engine is handed of it.
    warnings: a list to put each warning on, a field format version 2 still reads and version 3 takes out."""
    return check_cited(pack, name, base_dir, version, warnings)[0]


def check_cited(pack, name="pack", base_dir=None, version=None, warnings=None):
    """check, and what the pack cites, resolved for its page: (pack, citations), as lookup.snapshot gives them."""
    cited = _read_cited(pack, name, warnings)
    letters = _versions(pack)
    if version is not None and version not in letters:
        raise PackError(f"--version {version}: this pack has versions {', '.join(letters)}." if len(letters) > 1 else
                        f"--version {version}: this pack has one version. Give its problems [[problem.version]] tables for another.")
    chosen = version or "A"
    done = _check_pack(with_version(pack, chosen), name, base_dir, cited)
    for letter in letters:
        if letter != chosen:
            try:
                _check_pack(with_version(pack, letter), name, base_dir, cited)
            except PackError as error:
                raise PackError(f"Version {letter}: {error}") from None
    if len(letters) > 1:
        for code in done["langs"]:
            if code not in BUILT_IN and not str((done.get("words") or {}).get(code, {}).get("version", "")).strip():
                raise PackError(f'[words.{code}] needs version, the word that names a version on the masthead, with {{}} for '
                                f'its letter, such as version = "Version {{}}".')
        done["version"], done["versions"] = chosen, letters
    chapters = {}
    for chapter in done.get("chapter") or []:
        chapter_cite, _ = _chapter_cite(chapter, cited.version)
        if chapter_cite:
            chapters[chapter["id"]] = chapter_cite
        chapter.pop("cite", None)
    done.pop("format_version", None)
    done.pop("cite", None)
    return done, lookup.snapshot(cited.cite, cited.version, done["langs"], done.get("words"), chapters)


def _refuse_unknown(table, known, whose):
    """Refuse a table with a name that is not one of its fields, naming every such name at once."""
    lines = unknown_fields(table, known, whose)
    if lines:
        raise PackError(" ".join(lines))


def _check_pack(pack, name="pack", base_dir=None, cited=None):
    """Raise PackError with a reason when the pack, one version of it, is not usable. Return it, with answers as text.
    cited: what it cites, as check read it."""
    cited = cited or Cited(1, {}, [], False)
    _refuse_unknown(pack, PACK_FIELDS, name)
    large = [f'{where} is {number}, a whole number too large to reach the page exactly: past {EXACT_MOST:,} a bare '
             f'number loses its last digits on the way. Write it in quotes, "{number}".' for where, number in _large_numbers(pack, name)]
    if large:
        raise PackError(" ".join(large) + " A check reads a number in quotes exactly with F, as in F(given.name).")
    langs = _check_langs(pack, cited.practices)
    global _own, _no_outline
    _own, _no_outline = _check_things(pack, base_dir)
    if pack.get("sheet", "young") not in SHEETS:
        raise PackError('sheet is "young", for children who do not read yet, "book", for a book of such pages, one activity '
                        'to a page, "drill", for a page of short facts done against the clock, or it is left out for the '
                        'sheet with a grid to work in.')
    if not is_book(pack):
        for field in BOOK_FIELDS:
            if field in pack:
                raise PackError(f'[{field}] belongs to a book for young children (sheet = "book"). Take it out, or make the pack a book.')
    if not isinstance(pack.get("in_colour", False), bool):
        raise PackError("in_colour is true or false: true when the sheet is copied in colour, so the colours of its "
                        "pictures need no texture to tell them apart.")
    if pack.get("paper", "letter") not in PAPERS:
        raise PackError(f'paper is "letter" or "a4", the paper the sheets print on. Left out, they print on the printer\'s '
                        f'own paper and fit it.')
    young, drill = is_young(pack), is_drill(pack)
    if "minutes" in pack and not drill:
        raise PackError('minutes is the time a drill sheet (sheet = "drill") gives for its facts.')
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
    _prepare_lessons(problems, pack, langs)
    _check_activities(pack, langs)
    _check_materials(pack, langs)
    for where, text in _strings(pack, name):
        if _CONTROL.search(text):
            raise PackError(f"{where} contains a control character. LaTeX such as \\frac must be written in single quotes "
                            f"('...') or triple single quotes ('''...'''), where a backslash stays a backslash.")
    stops = sorted({finding.kind for finding in privacy_scan.scan("\n".join(text for _, text in _strings(pack, name))) if finding.stop})
    if stops:
        raise PackError(f"{name} has something that could identify a student or family ({', '.join(stops)}). Take it out.")
    seen, said = set(), []
    for number, problem in enumerate(problems, 1):
        # Each problem is checked on its own, so what is wrong with each one is said together.
        try:
            # An open problem asks for an explanation, a drawing or an example. No program can work its answer out,
            # so it states none: the key prints what to look for, and the teacher reads the response.
            _refuse_unknown(problem, PROBLEM_FIELDS, f"Problem {problem.get('id', number)}")
            is_open = problem.get("open", False)
            if not isinstance(is_open, bool):
                raise PackError(f"Problem {number}: open is true or false.", at=f"problem[{problem.get('id', number)}].open")
            has_parts = "part" in problem
            if "letters" in problem:
                _check_letters(problem, f"Problem {problem.get('id', number)}")
            # A proof is answered by the proof itself, which the math engine reads line by line.
            is_proof = "proof" in problem or "prove" in problem
            for key in ("id", "level", "prove", "proof") if is_proof else ("id", "level") if is_open or has_parts else ("id", "level", "answer", "check"):
                if key not in problem and not (key == "level" and (young or drill)):
                    raise PackError(f"Problem {number} has no {key}.", at=f"problem[{problem.get('id', number)}].{key}")
            pid = problem["id"]
            if not isinstance(pid, str) or "." in pid:
                raise PackError(f"Problem {number}: id is a short name in quotes with no point in it, such as \"p{number}\". "
                                f"A point sets off the letter of a part: p{number}.a.", at=f"problem[{number}].id")
            at = f"problem[{pid}]"   # where each field of this problem is, for what is said of it
            checked = None   # for a problem with parts, the letters of the parts that have an answer
            left = [key for key in DRILL_LEAVES_OUT if key in problem] if drill else []
            if left:
                raise PackError(f"Problem {pid}: a drill sheet is a page of short facts the student already knows how to work "
                                f"out, each with its answer and its check, so it takes no {_listed(left)}.")
            if is_proof:
                _check_proof(problem, f"Problem {pid}", langs, young)
            elif has_parts:
                checked = _check_parts(problem, f"Problem {pid}", langs, young)
                if checked:
                    _check_solution(problem.get("solution"), langs, f"Problem {pid}", checked, path=at)
                elif "solution" in problem:
                    raise PackError(f"Problem {pid}: every one of its parts is open, so the key prints what to look for in "
                                    f"each in place of a solution: take out solution.")
            elif is_open:
                extra = [key for key in ("answer", "cross_check", "trap", "show_as", "unit", "varies", "wrong", "within", "response", "math") if key in problem]
                if extra:
                    raise PackError(f"Problem {pid} is open, so it has no answer for a program to work out: take out "
                                    f"{', '.join(extra)}. The key prints its look_for lines instead. A check it has works out "
                                    f'the numbers its key shows and keeps each, keep("name", value), for {{kept.name}}.')
                if "check" in problem and not (isinstance(problem["check"], str) and re.search(r"\bkeep\s*\(", problem["check"])):
                    raise PackError(f'Problem {pid}: the check of an open problem is code that works out the numbers its key shows '
                                    f'and keeps each, such as \'keep("dots", given.a + given.b);\'.', at=f"{at}.check")
                if "choices" in problem and not young:
                    raise PackError(f"Problem {pid} is open, so it has no answer to choose: take out choices.", at=f"{at}.choices")
                _check_lines(problem.get("look_for"), langs, f"Problem {pid}", "look_for", 4, "what a strong response shows", at)
                if "solution" in problem:
                    raise PackError(f"Problem {pid} is open, so the key prints what to look for (look_for) in place of "
                                    f"a solution that ends on a checked answer: take out solution.", at=f"{at}.solution")
            else:
                _check_answered(problem, f"Problem {pid}", langs, young, problem.get("figure"), generated=_generated_lesson(problem))
                if young and isinstance(problem["answer"], dict) and ("choices" in problem or _answered_on(problem.get("figure")) or problem.get("key_figure")):
                    raise PackError(f"Problem {pid}: on a young sheet an answer in each language is words to say or to write. "
                                    f"What a child circles or marks on a picture is the same in every language: state that answer once.")
                # A young sheet's key shows the page finished, so a solution in steps is there only if the pack wants one.
                if not (young or drill) or "solution" in problem:
                    _check_solution(problem.get("solution"), langs, f"Problem {pid}", answer=problem["answer"], path=at)
            if not is_book(pack):
                for key in PAGE_FIELDS:
                    if key in problem:
                        raise PackError(f'Problem {pid}: {key} belongs to a page of a book for young children (sheet = "book"). Take it out.',
                                        at=f"{at}.{key}")
            if young:
                for key, why in (("work", "prints no work line"), ("steps", "shows no solution to study"), ("key_steps", "shows no solution to study")):
                    if key in problem:
                        raise PackError(f"Problem {pid}: a young sheet {why}: take out {key}.", at=f"{at}.{key}")
                if not is_open and not problem.get("figure"):
                    raise PackError(f"Problem {pid} needs a picture: a young sheet shows what it asks about.", at=f"{at}.figure")
            if "steps" in problem:
                _check_lines(problem["steps"], langs, f"Problem {pid}", "steps", 8, "the solution the sheet shows, to study, finish or correct", at)
            if "key_steps" in problem:
                # The same solution as the key prints it: every blank filled in, or the mistake put right.
                if "steps" not in problem:
                    raise PackError(f"Problem {pid}: key_steps is the problem's steps finished, for the key, and this problem has no steps.",
                                    at=f"{at}.key_steps")
                _check_lines(problem["key_steps"], langs, f"Problem {pid}", "key_steps", 8, "the shown solution finished, for the key", at)
                if any(re.search(r"_{3,}", line) for lines in problem["key_steps"].values() for line in lines):
                    raise PackError(f"Problem {pid}: key_steps is the solution finished, so it has no blank left in it. "
                                    f"Write what goes in each blank.", at=f"{at}.key_steps")
            if "level" in problem and problem["level"] not in LEVELS:
                raise PackError(f"Problem {pid} has level {problem['level']!r}. Use one of: {', '.join(LEVELS)}.", at=f"{at}.level")
            if pid in seen:
                raise PackError(f"Two problems share the id {pid}.", at=f"{at}.id")
            seen.add(pid)
            # A young sheet prints no level and its activities are not sorted into forms, so a pack for one may leave both out.
            if "form" not in problem and not (young or drill):
                raise PackError(f"Problem {pid} has no form. Give one of: {', '.join(FORMS)}.", at=f"{at}.form")
            if "form" in problem and problem["form"] not in FORMS:
                raise PackError(f"Problem {pid} has form {problem['form']!r}. Use one of: {', '.join(FORMS)}.", at=f"{at}.form")
            if "show_as" in problem and problem["show_as"] not in SHOW_AS:
                raise PackError(f"Problem {pid} has show_as {problem['show_as']!r}. Use one of: {', '.join(SHOW_AS)}.", at=f"{at}.show_as")
            _check_unit(problem, f"Problem {pid}", langs)
            # What the parts ask is part of what the problem writes: a given stated in a part is stated.
            whole = problem
            if has_parts:
                whole = {**problem, "text": {language: [problem.get("text", {}).get(language, "")] + [part["text"][language] for part in problem["part"]] for language in langs},
                         "look_for": {language: [line for part in problem["part"] for line in (part.get("look_for") or {}).get(language, [])] for language in langs}}
            # An open problem with a check prints what its check kept in what to look for, as a solution's steps do.
            opened = is_open or any(isinstance(part, dict) and part.get("open") for part in (problem.get("part") or []))
            given = _check_given(whole, f"Problem {pid}", langs, kept_in=KEPT_IN + (("look_for",) if opened else ()))
            _write_given(problem, given, f"Problem {pid}")
            _check_answer_places(problem, f"Problem {pid}", ("solution", "key_figure"), checked, path=at)
            for language in langs:
                if not problem.get("text", {}).get(language):
                    raise PackError(f"Problem {pid} has no text in {language}.", at=f"{at}.text.{language}")
                if young:
                    if len(_filled(problem["text"][language], given)) > SAY:
                        raise PackError(f"Problem {pid}: a direction on a young sheet is read aloud once, so it is short: "
                                        f"at most {SAY} characters in {language}.", at=f"{at}.text.{language}")
                    if "hints" in problem and not 1 <= len(problem["hints"].get(language, [])) <= 3:
                        raise PackError(f"Problem {pid} takes at most three hints in {language}: things to say if the child is stuck.",
                                        at=f"{at}.hints.{language}")
                elif drill:
                    if len(_filled(problem["text"][language], given)) > DRILL_TEXT:
                        raise PackError(f"Problem {pid}: a fact on a drill sheet is short, such as \"7 × 9 =\": at most "
                                        f"{DRILL_TEXT} characters in {language}. A longer problem goes on the sheet with a grid.",
                                        at=f"{at}.text.{language}")
                elif len(problem.get("hints", {}).get(language, [])) != 3:
                    raise PackError(f"Problem {pid} needs three hints in {language}.", at=f"{at}.hints.{language}")
            as_written = copy.deepcopy(problem.get("figure"))   # checking a picture can tidy its labels
            _check_figure(problem.get("figure"), f"Problem {pid}", langs)
            _check_not_marked(problem.get("figure"), f"Problem {pid}")
            # The picture on the key: how the finished work looks. {} in it is the checked answer.
            one_answer = not is_open and isinstance(problem.get("answer"), str)
            if one_answer:
                _check_drawn_by_hand(as_written, problem, f"Problem {pid}")   # before the answer is drawn in
            _check_key_figure(problem, f"Problem {pid}, key_figure", langs)
            if is_open and _marked(problem.get("key_figure")):
                raise PackError(f"Problem {pid} is open, so it has no checked answer for the key to print at {{}}. "
                                f"Write the labels of its key_figure out.")
            if one_answer:
                _check_marks(problem, f"Problem {pid}")
            if "choices" in problem and young:
                _check_choices(problem, f"Problem {pid}")
            work = problem.get("work", {})
            for language in () if young or drill else langs:
                if not isinstance(work.get(language), str) or not work[language].strip():
                    raise PackError(f"Problem {pid} needs a work line in {language}: what work to show, such as \"Make a ratio table.\"",
                                    at=f"{at}.work.{language}")
        except PackError as error:
            # What has no field of its own is said at the problem.
            said.append(error if error.at else PackError(str(error), at=f"problem[{problem.get('id', number)}]"))
    if len(said) == 1:
        raise said[0]
    if said:
        raise PackError(" ".join(str(error) for error in said))
    _check_layout(pack, base_dir)
    if young:
        _check_young(pack, langs)
        if is_book(pack):
            _check_book(pack, langs, problems, base_dir, cited)
    elif drill:
        _check_drill(pack, problems)
    elif problems:
        _check_mix(pack, problems)
        _check_examples(pack.get("example"), langs)
        for example in _examples(pack):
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
    if "checker" in pack and pack["checker"] not in CHECKERS:
        raise PackError(f'{CHECKER_SAID}, not {pack["checker"]!r}.')
    pack["checker"] = "dsl"
    if "letters" in pack:
        _check_letters(pack, "The pack")
    # What the pack cites, read before the rest by check: the first thing wrong with it is said here, where the
    # benchmarks always were.
    wrong = cited.wrong + check_standards(pack.get("standard"))
    if wrong:
        raise PackError(" ".join(wrong))
    mismatch = lookup.grade_and_citations(pack.get("grade"), cited.cite, cited.version, "the pack")
    if mismatch:
        raise PackError(mismatch)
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


# A few items checked without a page, ITEMS.toml: [[item]] tables, each read as a problem is, and lines of any other
# words whose math is read.
ITEMS_FIELDS = ("format_version", "checker", "letters", "langs", "item", "lines")
ITEM_FIELDS = ("id", "text", "answer", "check", "cross_check", "show_as", "unit", "given", "figure", "look_for", "trap",
               "choices", "varies", "wrong", "within", "response", "math", "letters")
ITEMS_MOST = 12
# What an item writes for the student: it has no solution, hints or steps, so a value its check kept is printed nowhere.
ITEM_WRITTEN = ("text", "look_for")


def check_items(items, name="items", warnings=None):
    """The items an assistant writes in a chat and not on a page: a worked item, a guided turn, a retry or a transfer
    check (create-lesson, create-enrichment), or the right answers a report gives (spot-the-thinking). Each [[item]]
    has text, answer and check, read as a problem is; lines are any other words, whose equations are worked out and
    whose LaTeX is read. Return them as the answer checks read a pack: the items are its problems."""
    version, said = format_version(items, name)
    if said:
        raise PackError(said)
    _refuse_unknown(items, ITEMS_FIELDS, name)
    entries = items.get("item")
    if version >= 2 and warnings is not None and _cites_a_lesson(entries if isinstance(entries, list) else []):
        warnings.append(MATH_BENCHMARK_WARNING)
    if "checker" in items and items["checker"] not in CHECKERS:
        raise PackError(f'{CHECKER_SAID}, not {items["checker"]!r}.')
    if "letters" in items:
        _check_letters(items, name)
    langs = _check_langs(items)
    entries, lines = items.get("item", []), items.get("lines", [])
    said = (f"An items file has up to {ITEMS_MOST} [[item]] tables, each with text, answer and check, as a problem has: "
            f"text = \"Find 2/3 + 1/6.\", answer = \"5/6\", check = 'return F(2, 3).add(F(1, 6));'. lines lists any other "
            f"words whose math is to be read.")
    if not (isinstance(entries, list) and len(entries) <= ITEMS_MOST and all(isinstance(entry, dict) for entry in entries)):
        raise PackError(said)
    if not (isinstance(lines, list) and all(isinstance(line, (str, dict)) for line in lines)) or not (entries or lines):
        raise PackError(said)
    entries = copy.deepcopy(entries)
    for number, entry in enumerate(entries, 1):
        pid = entry.setdefault("id", f"item{number}")
        _refuse_unknown(entry, ITEM_FIELDS, f"Item {pid}")
    _prepare_lessons(entries, items, langs)
    problems, seen = [], set()
    for entry in entries:
        pid = entry["id"]
        who, at = f"Item {pid}", f"item[{pid}]"
        if not isinstance(pid, str) or "." in pid or pid in seen:
            raise PackError(f'{who}: id is a short name in quotes, with no point in it, and each item has its own: id = "retry".',
                            at=f"{at}.id")
        seen.add(pid)
        text = entry.get("text")
        if isinstance(text, str) and len(langs) == 1:
            text = {langs[0]: text}
        if not (isinstance(text, dict) and set(text) == set(langs) and all(isinstance(words, str) and words.strip() for words in text.values())):
            raise PackError(f'{who}: text is what the item asks, text = "Find 2/3 + 1/6.", or in each language, '
                            f'text = {{ en = "...", es = "..." }}.', at=f"{at}.text")
        for key in ("answer", "check"):
            if key not in entry:
                # Said with no path: "ITEMS NOT READY. Item retry has no check." is what the checker prints.
                raise PackError(f"{who} has no {key}. An item states its answer, and its check works the answer out.")
        problem = {**{key: value for key, value in entry.items() if key != "text"}, "id": pid, "level": "practice", "text": text}
        _check_answered(problem, who, langs, False, problem.get("figure"), generated=_generated_lesson(problem))
        _check_unit(problem, who, langs)
        given = _check_given(problem, who, langs, written=ITEM_WRITTEN, kept_in=(), stated_in=("text",))
        _write_given(problem, given, who)
        # An item states no solution; a generated lesson's, written by the engine, prints its answer at {}.
        _check_answer_places(problem, who, ("solution", "key_figure"), path=at)
        if "figure" in problem:
            _check_figure(problem["figure"], who, langs)
        problems.append(problem)
    written = []
    for number, line in enumerate(lines, 1):
        text = {code: line for code in langs} if isinstance(line, str) else line
        if not (set(text) <= set(langs) and text and all(isinstance(words, str) for words in text.values())):
            raise PackError(f"Line {number} of lines is words, \"...\", or words in each language, {{ en = \"...\", es = \"...\" }}.")
        written.append({"where": f"Line {number}", "text": text})
    out = {"langs": langs, "problem": problems, "lines": written}
    out["checker"] = "dsl"
    if items.get("letters"):
        out["letters"] = items["letters"]
    return out


def load_items(path, warnings=None):
    """Read an items file and check it. warnings: a list for what is accepted and will not be in a later version."""
    try:
        with open(path, "rb") as file:
            items = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    return check_items(items, Path(path).name, warnings)


def load(path, version=None, warnings=None):
    """Read a pack file and check it. version: which of its versions to return, where it has more than one.
    warnings: a list for what is said without stopping the pack, as check says."""
    return load_cited(path, version, warnings)[0]


def load_cited(path, version=None, warnings=None):
    """load, and what the pack cites, resolved for its page: (pack, citations)."""
    try:
        with open(path, "rb") as file:
            pack = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    return check_cited(pack, Path(path).name, base_dir=Path(path).resolve().parent, version=version, warnings=warnings)


def say_warnings(warnings, out=None):
    """Print each warning once, on standard error, where it does not mix with a page or JSON on standard output."""
    for line in dict.fromkeys(warnings or []):
        print(f"Warning: {line}", file=out or sys.stderr)


def _installed():
    """The frameworks the kit has, or none where its catalogs are missing: the schema says so rather than failing."""
    try:
        return lookup.installed()
    except lookup.CatalogError:
        return []


def _main_cite(citations):
    """What a pack cites, as its resolved citations give it: {framework: [code, ...]}."""
    cite = {}
    for group in (citations or {}).get("groups", []):
        cite[group["framework"]] = [code["code"] for part in ("standards", "practices") for code in (group.get(part) or {}).get("codes", [])]
    return cite


def schema():
    """Return the live pack schema derived directly from the validator's constants."""
    return {
        "format_versions": list(lookup.FORMAT_VERSIONS),
        "cite": {"frameworks": _installed(), "kinds": list(lookup.KINDS), "content_kinds": list(lookup.CONTENT),
                 "example": {FLORIDA: ["MA.6.AR.1.1", "MA.K12.MTR.6.1"]},
                 "legacy_fields": ["benchmarks", "practices", "chapter.benchmarks", "math.benchmark"],
                 "catalog": {"fields": list(lookup.CATALOG_FIELDS), "entry_fields": list(lookup.ENTRY_FIELDS),
                             "schema_version": lookup.CATALOG_VERSION}},
        "levels": list(LEVELS),
        "checkers": list(CHECKERS),
        "forms": list(FORMS),
        "show_as": list(SHOW_AS),
        "math": {"operations": ["evaluate", "solve", "isolate", "power_roots"],
                 # A generated lesson is admitted for its math. math.benchmark is read by no one, so a lesson is the
                 # same whatever it is for; cite what it is for in [cite].
                 "power_roots": {"checker": "dsl", "required": ["statement"],
                                 "optional": ["variable", "domain"], "legacy": ["benchmark"], "langs": ["en", "es"],
                                 "forms": ["x^2=p", "x^3=q"], "max_magnitude": 4294967295},
                 "isolate": {"checker": "dsl", "required": ["statement"], "prompt": ["symbols", "words", "tickets", "temperature"],
                             "optional": ["variable", "domain", "prompt", "graph", "steps"], "legacy": ["benchmark"],
                             "solves": ["one operation on the unknown", "two operations on the unknown",
                                        "the unknown on both sides or repeated, with the symbols prompt"],
                             "graph": "an inequality's ray, drawn when graph = true", "langs": ["en", "es"]},
                 "expressions": list(MATH_OPS), "relation": "Equal",
                 "domain": "real", "requires": "NotEqual", "nodes": MATH_NODES, "depth": MATH_DEPTH},
        "response": {"kinds": list(RESPONSE_KINDS), "isolated": ["variable"], "fraction": ["denominator", "simplified"], "scientific": ["figures"]},
        "letters": {"kinds": list(LETTER_KINDS), "where": ["pack", "problem", "part", "example", "items", "item"],
                    "example": {"x": "positive"}},
        "check_names": list(CHECK_NAMES),
        "pack_fields": list(PACK_FIELDS),
        "problem_fields": list(PROBLEM_FIELDS),
        "example_fields": list(EXAMPLE_FIELDS),
        "part_fields": list(PART_FIELDS),
        "version_fields": list(VERSION_FIELDS),
        "version_part_fields": list(VERSION_PART_FIELDS),
        "trap_fields": list(TRAP_FIELDS),
        "method_fields": list(METHOD_FIELDS),
        "check_names_when": {"language": "the answer is given in each language: the one being checked",
                             "answer": "varies = true: the answer the check is to test",
                             "fits": "varies = true: fits(value) is whether the answer being tested is that value"},
        "places": {"{math}": "the original math statement and its conditions in problem or part text",
                   "{}": "the checked answer: in the last step of a solution, and in key_figure as a label or as a number",
                   "{answer.N}": "the Nth thing a list answer states, from 1: in the steps of a solution and in key_figure",
                   "{answer.a}": "the answer of part (a) of a problem with parts: in the steps of its solution and in key_figure",
                   "{given.NAME}": "a number from [problem.given], in " + ", ".join(WRITTEN) + ", and in figure and key_figure",
                   "{kept.NAME}": 'a value the check kept with keep("NAME", value), in ' + ", ".join(KEPT_IN) + ", and in a label of key_figure"},
        "given_most": GIVEN_MOST,
        "themes": list(THEMES),
        "theme_settings": list(THEME_SETTINGS),
        "thing_fields": list(THING_SETTINGS),
        "strips": list(STRIPS),
        "pictures": {kind: list(settings) for kind, settings in PICTURES.items()},
        "every_picture_but_a_table": ["alt"],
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
        "book": {"pack_fields": list(BOOK_FIELDS), "page_fields": list(PAGE_FIELDS), "cover_fields": list(COVER_FIELDS),
                 "art_fields": list(ART_FIELDS), "chapter_fields": list(CHAPTER_FIELDS), "story_max_chars": STORY,
                 "page_note_max_chars": PAGE_NOTE, "chapter_title_max_chars": CHAPTER_TITLE},
        "layout": {"fields": list(LAYOUT_FIELDS), "book_only_fields": list(BOOK_LAYOUT_FIELDS),
                   "orientations": list(ORIENTATIONS), "work_spaces": list(WORK_SPACES),
                   "book_styles": list(BOOK_STYLES),
                   "book_frames": list(BOOK_FRAMES), "art_positions": list(ART_POSITIONS),
                   "answers_per_page": list(ANSWERS_PER_PAGE)},
        "built_in_langs": list(BUILT_IN),
        "words": {
            "required": list(WORDS),
            "open": list(WORDS_OPEN),
            "look_for_on_a_checked_problem": list(WORDS_EXPLAIN),
            "varies": list(WORDS_VARIES),
            "within": list(WORDS_ABOUT),
            "proof": list(WORDS_PROOF),
            "kindergarten": list(WORDS_KINDERGARTEN),
            "pre_k": list(WORDS_PRE_K),
            "young_for_adult": list(WORDS_YOUNG),
            "book": list(WORDS_BOOK),
            "standard": list(WORDS_STANDARD),
            "practices": list(WORDS_PRACTICES),
            "drill": list(WORDS_DRILL),
            "versions": list(WORDS_VERSION),
            "activity": list(WORDS_ACTIVITY),
            "material": list(WORDS_MATERIAL),
        },
    }


def main(arguments):
    if arguments == ["--schema"]:
        print(json.dumps(schema(), indent=2, ensure_ascii=False))
        return 0
    if arguments[:1] == ["--items"]:
        # The items an assistant checks without a page, as JSON for check_answers.mjs --items.
        if len(arguments) != 2:
            print("usage: python3 pack_file.py --items ITEMS.toml")
            return 2
        warnings = []
        try:
            print(json.dumps(load_items(arguments[1], warnings), ensure_ascii=False))
        except (PackError, OSError) as error:
            print(f"ITEMS NOT READY. {error}")
            return 1
        finally:
            say_warnings(warnings)
        return 0
    version = None
    if "--version" in arguments:
        at = arguments.index("--version")
        version = arguments[at + 1] if at + 1 < len(arguments) else ""
        arguments = arguments[:at] + arguments[at + 2:]
    as_json = arguments[:1] == ["--json"]
    arguments = arguments[1:] if as_json else arguments
    if len(arguments) != 1:
        print("usage: python3 pack_file.py [--json|--schema|--items] [--version B] PACK.toml")
        return 2
    warnings = []
    try:
        pack, citations = load_cited(arguments[0], version, warnings)
    except (PackError, OSError, lookup.CatalogError) as error:
        print(f"PACK NOT READY. {error}")
        return 1
    finally:
        say_warnings(warnings)
    if as_json:
        print(json.dumps(for_engine(pack), ensure_ascii=False))
        return 0
    counted = [(len(pack.get("problem", [])), "problem", "problems"), (len(pack.get("activity", [])), "activity card", "activity cards"),
               (len(pack.get("material", [])), "page to print", "pages to print")]
    holds = ", ".join(f"{count} {one if count == 1 else many}" for count, one, many in counted if count)
    if len(pack.get("versions", [])) > 1:
        holds += f", in {len(pack['versions'])} versions ({', '.join(pack['versions'])}), each checked"
    print(f"The pack is well formed: {holds}."
          + (" check_answers.mjs checks every answer, and build_page.py checks them again as it builds the page." if pack.get("problem") else "")
          + (" check_answers.mjs reads the math in the words of the activity cards and the pages to print, and a page that"
             " says match or fair was checked here; no program reads the rest of what they ask: build the page and look at them."
             if pack.get("activity") or pack.get("material") else ""))
    # No program can say whether a problem is the work a standard asks for, so each one cited is printed as its
    # catalog words it, to be read against the problems: Florida's in short, framework by framework.
    groups = lookup.resolve(_main_cite(citations))
    for kinds, heading in ((lookup.CONTENT, "Its standards, in short. Read each against the problems: no program can say "
                                            "whether they are the work it asks for."),
                           (("practice",), "Its practices. Read the problems for each: no program can say whether they call for it.")):
        cited = [(book, entry) for book, entries in groups for entry in entries if entry["kind"] in kinds]
        if cited:
            print(heading)
        for book, entry in cited:
            said = [lookup.level_name(entry["levels"])] if entry.get("levels") else []
            said += [book.id] if book.id != FLORIDA else []
            print(f"  {entry['code']}{' (' + ', '.join(said) + ')' if said else ''}: {entry['text']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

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
import functools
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
import pack_figures
from shared import (
    ANSWER_PLACE as _ANSWER_PLACE,
    HEX_COLOR as _HEX,
    PACK_RULES,
    PLACE as _PLACE,
    PackError,
    is_high_school,
    is_kindergarten,
    is_pre_k,
    listed as _listed,
    strings as _strings,
    whole as _whole,
)

# Public figure vocabulary re-exports (no private re-exports from pack_figures).
PICTURES = pack_figures.PICTURES
THINGS = pack_figures.THINGS
COLOURS = pack_figures.COLOURS
PAINTS = pack_figures.PAINTS
SIZES = pack_figures.SIZES
COINS = pack_figures.COINS
WAYS = pack_figures.WAYS
SCENE_PARTS = pack_figures.SCENE_PARTS
check_figure = pack_figures.check_figure

REFERENCE = Path(__file__).resolve().parent.parent / "reference"
LEVELS = tuple(PACK_RULES["levels"])
# The forms a problem can take, so a set asks the same idea in different ways. reference/pack-format.md says what each is.
FORMS = tuple(PACK_RULES["forms"])
# How an answer can be shown (shared via pack_rules.json with web/core.js and Rust), and what a check can use by name:
SHOW_AS = tuple(PACK_RULES["show_as"])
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
# Complete classification of every additional builtin registered in rust/crates/math-engine-dsl/src/builtins.rs
# outside CHECK_NAMES (the 125 core/context helpers). Kept explicit so support, lexical mentions, and
# execution evidence stay distinct; bidirectional tests hold this partition to builtins.rs.
DSL_UTILITY_HELPERS = (
    "contains", "endsWith", "filter", "fits", "flat", "join", "lastWord", "len", "map",
    "money", "positionOf", "positionOfLargest", "positionOfSmallest", "prod", "qty",
    "record", "round", "select", "set", "slice", "sort", "split", "startsWith", "unit",
)
DSL_SCHOOL_HELPERS = (
    "TwoWay", "affine_model", "angle_pair", "arc_sector", "arith_seq", "avg_rate", "binomial_cdf", "binomial_pmf",
    "box_surface_area", "circle_area", "circle_circumference", "claim_divisors", "compound_interest", "cond_prob",
    "cone_volume", "count_groups", "cylinder_surface_area", "cylinder_volume", "divisors", "equal_share", "gcd",
    "geom_seq", "histogram", "hypotenuse", "is_independent", "is_prime", "isolate", "lcm", "line_relation",
    "line_through", "linreg", "mad", "max", "mean", "median", "min", "mode", "point_on_circle", "poly_anti",
    "poly_deriv", "poly_eval", "poly_gcd", "poly_int", "polygon_angle_sum", "polygon_area",
    "polygon_perimeter", "power_roots", "primePowers", "prism_volume", "proportion", "pyramid_volume",
    "quartiles", "rational", "rect_area", "register_balance", "relative_freq", "sample", "sample_inference",
    "sample_variance", "section_point", "similar_sss", "simple_interest", "simulate", "solve_complex", "solve_ineq",
    "solve_linear", "sphere_surface_area", "sphere_volume", "trapezoid_area", "triangle_area", "triangle_class",
    "unit_rate", "variance",
)
DSL_ALIASES = {
    "conj": "Complex.conj", "cross": "Vector.cross", "deg": "degrees", "det": "Matrix.det",
    "dist": "Point.distance", "dot": "Vector.dot", "im": "Complex.im", "in_degrees": "inDegrees",
    "intersect": "SetOf.intersect", "inv": "Matrix.inverse", "midpoint": "Point.midpoint",
    "re": "Complex.re", "slope": "Point.slope", "sqrt": "root", "transpose": "Matrix.transpose",
}
DSL_STATIC_METHODS = ("asin.all", "acos.all", "atan.all", "Complex.polar", "Complex.root")
DSL_METHODS = (
    "above", "abs", "add", "always", "and", "antiderivative", "anyForm", "arg", "as", "at",
    "atLeast", "atMost", "below", "between", "beyond", "borda", "bottom", "ceil", "chance", "cmp",
    "coef", "colors", "complexRoots", "condorcet", "conj", "connected", "constant", "contrapositive", "converse", "critical",
    "cross", "cutoff", "degree", "derivative", "det", "distance", "div", "dividedBy", "domain", "dot",
    "entry", "eq", "equivalent", "exactly", "except", "factored", "finish", "first", "five", "floor",
    "frequency", "function", "ge", "gt", "has", "iff", "im", "implies", "improper", "in",
    "inDegrees", "inflections", "inputs", "integral", "intersect", "inverse", "iqr", "isWhole", "job", "late",
    "le", "leading", "length", "letter", "letters", "line", "list", "lt", "mad", "majority",
    "max", "maxima", "mean", "median", "meets", "midpoint", "min", "minima", "minus", "mixed",
    "mod", "mode", "mul", "multiplicity", "name", "named", "nand", "neg", "nor", "not",
    "odd", "of", "oneToOne", "or", "out", "outliers", "outputs", "outside", "over", "pairwise",
    "paths", "placed", "places", "plurality", "points", "pow", "prefer", "q1", "q3", "quotient",
    "r", "range", "rank", "re", "remainder", "repeated", "roots", "runoff", "sd", "share",
    "shortest", "sign", "simplest", "slack", "slope", "solutionType", "solvedFor", "sorted", "standard", "start",
    "sub", "subsets", "sum", "table", "termCount", "times", "to", "top", "total", "transpose",
    "tree", "turningPoints", "union", "until", "value", "variance", "vertex", "vertexForm", "vertices", "where",
    "whiskers", "within", "xor",
)
# Method spellings registered in builtins.rs outside the primary method list (supported and kept explicit).
DSL_EXTRA_METHODS = {
    "colCond": "TwoWay", "colMarginal": "TwoWay", "colTotals": "TwoWay",
    "count": "Data", "decimal": "Fraction", "equation": "Regression", "is": "Shape",
    "joint": "TwoWay", "matches": "Logic", "relativeFrequency": "Data",
    "rowCond": "TwoWay", "rowMarginal": "TwoWay", "rowTotals": "TwoWay",
    "tex": "Logic", "words": "Fraction",
}
# Every field a pack, a problem and the worked example can have. Any other name is refused: see unknown_fields.
PAPERS = tuple(PACK_RULES["papers"])
CHECKERS = tuple(PACK_RULES["checkers"])
# A check is written in the math engine's language, which the line checker = "dsl" may say or leave out.
CHECKER_SAID = ('checker is "dsl" or left out: a check is written in the math engine\'s language (reference/math-engine.md), '
                'and JavaScript checks are no longer run')
# What a letter in a check may be said to stand for: letters = { x = "positive" }. A letter left out is any real number.
LETTER_KINDS = tuple(PACK_RULES["letter_kinds"])
QUARTILE_METHODS = tuple(PACK_RULES["quartiles"])
ORIENTATIONS = tuple(PACK_RULES["layout"]["orientations"])
WORK_SPACES = tuple(PACK_RULES["layout"]["work_spaces"])
BOOK_STYLES = tuple(PACK_RULES["layout"]["book_styles"])
BOOK_FRAMES = tuple(PACK_RULES["layout"]["book_frames"])
ART_POSITIONS = tuple(PACK_RULES["layout"]["art_positions"])
ANSWERS_PER_PAGE = tuple(PACK_RULES["layout"]["answers_per_page"])
BOOK_LAYOUT_FIELDS = tuple(PACK_RULES["layout"]["book_only_fields"])
LAYOUT_FIELDS = ("orientation", "css", "one_per_page", "work_space", *BOOK_LAYOUT_FIELDS)
CSS_MAX_BYTES = 64_000
LAYOUT_JS_MAX_BYTES = 64_000
PACK_FIELDS = ("format_version", "checker", "letters", "quartiles", "langs", "default_lang", "grade", "cite", "standard", "title", "focus", "theme", "things", "words",
               "number_words", "numbers", "sheet", "minutes", "in_colour", "paper", "layout", "for_adult", "example", "problem", "activity",
               "material", "cover", "chapter")
RESPONSE_KINDS = tuple(PACK_RULES["response_kinds"])
EQUATION_FORMS = ("product", "slope_intercept", "proportional", "point_slope", "center_radius")
PROBLEM_FIELDS = ("id", "level", "form", "open", "answer", "show_as", "unit", "check", "cross_check", "trap", "given", "text",
                  "hints", "solution", "work", "work_rows", "steps", "key_steps", "look_for", "figure", "key_figure", "choices",
                  "varies", "wrong", "within", "response", "math", "letters", "part", "prove", "proof", "proof_show", "version", "chapter", "story", "for_adult", "art")
# What only a book has: a cover and chapters, and on each page a line of its story, an optional illustration and a line for the adult.
BOOK_FIELDS = ("cover", "chapter")
PAGE_FIELDS = ("chapter", "story", "for_adult", "art")
COVER_FIELDS = ("figure", "image", "outline", "alt", "subtitle")
ART_FIELDS = ("image", "outline", "alt")
CHAPTER_FIELDS = ("id", "title", "cite", "art")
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
THEME_SETTINGS = tuple(PACK_RULES["theme_settings"])
THING_SETTINGS = ("main", "parts", "image", "outline", "tall", "long")
STRIPS = tuple(PACK_RULES["strips"])
_FONT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ]{1,39}$")
IMAGE_BANNER_MAX_BYTES = 1_500_000
IMAGE_STAMP_MAX_BYTES = 350_000
_DATA_IMAGE = shared.DATA_IMAGE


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
        art["alt"] = pack_figures.check_alt(art["alt"], f"{who}, art", langs)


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


def _check_things(pack, base_dir=None):
    """The things a pack draws itself, [things.NAME], from flat shapes and/or a local image stamp.
    Returns FigureThings(own, no_outline)."""
    things = pack.get("things")
    if things is None:
        return pack_figures.NO_THINGS
    if not isinstance(things, dict) or not all(isinstance(thing, dict) for thing in things.values()):
        raise PackError('things holds the things this pack draws itself, each as [things.NAME] with parts or image. '
                        'See "A thing of your own" in pack-format.md.')
    if len(things) > pack_figures.THINGS_MOST:
        raise PackError(f"A pack draws at most {pack_figures.THINGS_MOST} things of its own.")
    no_outline = set()
    for name, thing in things.items():
        who = f"things.{name}"
        has_parts = "parts" in thing
        has_image = "image" in thing
        if name in THINGS:
            if name in pack_figures.GEOMETRIC_THINGS:
                raise PackError(f"{who}: {name} is a geometric shape the kit draws and cannot be replaced. Give yours another name.")
            if not has_image:
                raise PackError(f"{who}: {name} is already a thing the kit draws. Give yours another name, or give an image stamp to theme it.")
        if name in COLOURS + SIZES + PAINTS + pack_figures.PART_STYLES:
            raise PackError(f"{who}: {name} already means something where a thing is named. Give yours another name.")
        if not pack_figures.THING_NAME.match(name):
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
                pack_figures.check_part(part, f"{who}: part {number}")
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
    return pack_figures.FigureThings(tuple(things), frozenset(no_outline))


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
            pack_figures.check_picture(theme["emblem"])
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
# Every word a sheet prints that does not come from the pack's own text: the ones every sheet prints, and then by what
# has a sheet print the others, so a pack without that need not give them. web/pages.js has them for en and es; a test
# keeps the two lists the same.
WORDS = ("worksheet", "key", "name", "date", "answer", "hint", "gap", "grade", "highSchool", "benchmarks", "solution",
         "glance", "example", "showWork", "directions", "confirmed", "language", "practice", "stretch", "challenge",
         "score", "theme", "trap")
WORDS_BY_FEATURE = {
    "required": WORDS,
    # A sheet with an open problem.
    "open": ("lookFor", "notChecked"),
    # Optional wording/steps reminder printed on mixed keys (checked + open) and skipped-answer note; never required on custom-language packs.
    "mixed": ("confirmedMixed", "seePage"),
    # A checked problem that also says what to look for, one whose answers vary, and one whose answer is about right.
    "look_for_on_a_checked_problem": ("lookFor", "explanation"),
    "varies": ("varies", "forExample"),
    "within": ("about", "accept"),
    # The heads of a proof's two columns, and the line under a proof on the key.
    "proof": ("statement", "reason", "proofChecked"),
    # A kindergarten sheet, as kindergarten has a name where the other grades have a number; a pre-K sheet; and a young
    # sheet with a line for the adult.
    "kindergarten": ("kindergarten",),
    "pre_k": ("preK",),
    "young_for_adult": ("forAdult",),
    # A book: the line on its cover for the child's name, the heading of its list of chapters, and the heading of the
    # answers at its back.
    "book": ("belongsTo", "contents", "answers"),
    # A pack with a [[standard]] table, a standard written out in full, above those standards on the key; and a pack
    # citing practices, before them on the key, in a language their catalog has no heading in.
    "standard": ("standards",),
    "practices": ("practices",),
    # A drill sheet: the time it gives, and the chart its scores are kept on.
    "drill": ("time", "tries"),
    # A pack with versions: the word that names a version of a sheet on its masthead, Version B.
    "versions": ("version",),
    # The headings of an activity card, and of a page to print.
    "activity": ("activity", "goal", "need", "how", "ask", "watch", "easier", "harder", "minutes"),
    "material": ("materials", "cutOut"),
}
# A version of a sheet is the same problems with other numbers, for a retake or a form B. A problem's
# [[problem.version]] tables each give its other givens and the answer they lead to, and the pictures and choices that
# change with them; a part of a problem changes its answer and choices in part = [{ answer = "..." }, ...]. A problem
# with none is the same in every version. Version A is the pack as written, B its first version, and so on.
VERSION_FIELDS = tuple(PACK_RULES["version_fields"])
VERSION_PART_FIELDS = tuple(PACK_RULES["version_part_fields"])
VERSION_LETTERS = "ABCD"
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
    words_of = WORDS_BY_FEATURE
    needed = WORDS + (words_of["open"] if any(item.get("open") for item in asked) else ())
    # What to look for under a checked answer, and the line that says no program read the explanation. Where answers
    # vary the lines say what every right answer has, and that line is not printed.
    needed += ("lookFor",) if "lookFor" not in needed and any("look_for" in item and not item.get("open") for item in asked) else ()
    needed += ("explanation",) if any("look_for" in item and not item.get("open") and not item.get("varies") and "proof" not in item for item in asked) else ()
    needed += words_of["proof"] if any("proof" in item for item in asked) else ()
    needed += words_of["varies"] if any(item.get("varies") for item in asked) else ()
    needed += words_of["within"] if any("within" in item for item in asked) else ()
    needed += words_of["kindergarten"] if is_kindergarten(pack.get("grade")) else ()
    needed += words_of["pre_k"] if is_pre_k(pack.get("grade")) else ()
    needed += words_of["young_for_adult"] if is_young(pack) and (pack.get("for_adult") or any("for_adult" in problem for problem in problems)) else ()
    needed += words_of["book"] if is_book(pack) else ()
    needed += words_of["standard"] if pack.get("standard") else ()
    needed += words_of["practices"] if practices else ()
    needed += words_of["drill"] if is_drill(pack) else ()
    needed += words_of["activity"] if pack.get("activity") else ()
    needed += words_of["material"] if pack.get("material") else ()
    known = {word for group in words_of.values() for word in group} | {"direction"}
    for code in langs:
        given = words.get(code, {})
        unknown = sorted(set(given) - known)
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


def _check_key_figure(problem, who, langs, things=pack_figures.NO_THINGS):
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
            check_figure(key, who, langs, things=things)
        except PackError as error:
            if not any(_PLACE.fullmatch(text) for _, text in _strings(key, "")):
                raise
            raise PackError(f'{error} A value a check kept can be written in a label of the key\'s picture. Where the '
                            f'picture takes a number, write the number, or "{{}}" for the answer: a number written there is held to '
                            f'the answer and to the values the check kept.') from None
        return
    try:
        check_figure(copy.deepcopy(key), who, langs, things=things)
    except PackError as unfilled:
        if answer is None and not answers:
            # An answer in each language is words: it goes where the picture takes a label.
            raise PackError(f'{unfilled} An answer given in each language is written where the picture takes a label.') from None
        filled = _answer_in(key, answer, answers)
        try:
            check_figure(filled, who, langs, things=things)
        except PackError as error:
            if answer is not None and not any(_ANSWER_PLACE.fullmatch(text) for _, text in _strings(key, "")):
                raise PackError(f'{error} That is with the answer, {answer}, drawn where it has "{{}}".') from None
            said = ", ".join(f"{{answer.{name}}} = {text}" for name, text in answers.items())
            raise PackError(f'{error} That is with the answers drawn where the picture has them: {said}.') from None
        problem["key_figure"] = filled
        return
    check_figure(key, who, langs, things=things)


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
    if pack_figures.answered_on(figure):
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


def _generated_lesson(item):
    math = item.get("math") if isinstance(item, dict) else None
    return isinstance(math, dict) and math.get("operation") in ("isolate", "power_roots", "add_like_fractions")


def _prepare_lessons(entries, owner, langs):
    """Ask Rust for all generated fields in one pass. It checks any fields already present."""
    selected = [entry for entry in entries if _generated_lesson(entry)]
    if not selected:
        return
    kind = " or ".join(sorted({"math."+entry["math"]["operation"] for entry in selected}))
    # The engine is handed the math alone: what the pack cites never changes it.
    request = {k: owner[k] for k in ("letters", "sheet", "numbers") if k in owner}
    request.update(checker="dsl", langs=langs, problem=selected)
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


def _check_response(item, who):
    rule = item["response"]
    if not isinstance(rule, dict) or rule.get("kind") not in RESPONSE_KINDS:
        raise PackError(f'{who}: response needs a kind from {", ".join(RESPONSE_KINDS)}.')
    kind = rule["kind"]
    options = {"isolated": ("variable",), "fraction": ("denominator", "simplified"), "scientific": ("figures",), "equation": ("form", "variable", "side")}
    _refuse_unknown(rule, ("kind", *options.get(kind, ())), f"{who} response")
    if "figures" in rule and (type(rule["figures"]) is not int or not 1 <= rule["figures"] <= 20):
        raise PackError(f"{who}: response.figures must be an integer from 1 to 20.")
    if "denominator" in rule:
        n = rule["denominator"]
        if type(n) is not int or not 1 <= n <= EXACT_MOST or rule.get("simplified"):
            raise PackError(f"{who}: response can require a positive whole denominator or simplified = true.")
    if not isinstance(rule.get("simplified", False), bool):
        raise PackError(f"{who}: response.simplified is true or false.")
    if "form" in rule and rule["form"] not in EQUATION_FORMS:
        listed = ", ".join(f'"{f}"' for f in EQUATION_FORMS)
        raise PackError(f"{who}: response.form must be one of {listed}.")
    if "variable" in rule and not (isinstance(rule["variable"], str) and re.fullmatch("[A-Za-z]", rule["variable"])):
        raise PackError(f"{who}: response.variable must be a single letter.")
    if "side" in rule and rule["side"] not in ("left", "right"):
        raise PackError(f'{who}: response.side must be "left" or "right".')
    if item.get("varies") or "choices" in item or isinstance(item["answer"], dict) or item.get("show_as") == "text":
        raise PackError(f"{who}: response goes with a fixed written answer.")
    if kind == "isolated" and not (isinstance(rule.get("variable"), str) and re.fullmatch("[A-Za-z]", rule["variable"])):
        raise PackError(f"{who}: response.variable names the single letter to isolate.")
    if kind in ("expanded", "factored", "isolated", "equation") and (item.get("show_as") != "math" or "within" in item):
        raise PackError(f'{who}: use show_as = "math" without within for a {kind} response.')
    if kind == "set" and "within" in item:
        raise PackError(f"{who}: within gives a tolerance for each number in order. Use it with a list or a number.")
    if kind in ("integer", "fraction", "decimal", "money", "mixed", "scientific") and item.get("show_as", kind) != kind:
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
    if "math" in item and not generated:
        operation = item["math"].get("operation") if isinstance(item["math"], dict) else None
        raise PackError(f'{who}: math is the statement of a lesson the kit generates, math.operation "isolate", '
                        f'"power_roots" or "add_like_fractions".' + (f' math.operation "{operation}" is not read: write the '
                        f'{"equation" if operation == "solve" else "expression"} in the text, in \\( \\), and work its '
                        f'answer out in check. solve("ratio", top, bottom, 0) and holes(top, bottom) keep every value the '
                        f'original denominator excludes.' if operation in ("evaluate", "solve") else ""))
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
_LATEX_MATH_LIKE = re.compile(r"(\\[A-Za-z]+\s*)?(\{\s*math\s*\})")


def _find_math_placeholder(text):
    """Return a stray {math} or { math } placeholder in prose or LaTeX (ignoring macros like \\text{math}), else None."""
    found = _MATH_LIKE.search(_LATEX.sub("", text))
    if found:
        return found.group(0)
    for span in _LATEX.finditer(text):
        for match in _LATEX_MATH_LIKE.finditer(span.group(0)):
            if not match.group(1):
                return match.group(2)
    return None


def _check_places(item, who, fields, path=None):
    """{} is a place the kit fills in with the checked answer where the key prints it (fields: where this one may write
    it). One anywhere else would print as it is written, and so would {math}, which the kit does not fill in."""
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
            found = _find_math_placeholder(text)
            if found:
                raise PackError(f"{who}: its {field} has {found}, which nothing fills in, so it would print as it is "
                                f"written. Write the math itself, in \\( \\).", at=_field(path, field))
    for field in ("figure", "choices", "trap", "method", "prove", "story", "for_adult", "unit"):
        if field not in item:
            continue
        for where, text in _strings(item.get(field), field):
            if where.endswith(".check") or where.endswith(".cross_check"):
                continue
            found = _find_math_placeholder(text)
            if found:
                raise PackError(f"{who}: its {where} has {found}, which nothing fills in, so it would print as it is "
                                f"written. Write the math itself, in \\( \\).", at=_field(path, where))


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
    if pack_figures.answered_on(problem.get("figure")):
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


def _example_result_ids(pack):
    return ["example" if idx == 0 else f"example{idx + 1}" for idx in range(len(_examples(pack)))]


def _forget_figure_templates(pack):
    """Discard checker-only figure sources before embedding page data."""
    for item in _examples(pack) + pack.get("problem", []):
        item.pop("_figure_template", None)


def _check_examples(example, langs, things=pack_figures.NO_THINGS):
    """One worked example, or two: a second one shows the same kind of problem again, with its own numbers."""
    if isinstance(example, list):
        if not (1 <= len(example) <= 2 and all(isinstance(one, dict) for one in example)):
            raise PackError("A worksheet shows one worked example, or two: [example], or [[example]] given twice. "
                            "A sheet for trying a problem before being shown how says example = false instead.")
        for at, one in enumerate(example):
            # Where it is, for what is said of it: example, or example[1] and example[2] of two.
            with _at("example" if len(example) == 1 else f"example[{at + 1}]"):
                _check_example(one, langs, "The worked example" if len(example) == 1 else f"The {('first', 'second')[at]} worked example", things=things)
        for language in langs:
            if len(example) == 2 and _filled(example[0]["text"][language], example[0].get("given", {})).strip() == \
                    _filled(example[1]["text"][language], example[1].get("given", {})).strip():
                raise PackError(f"The two worked examples have the same text in {language}. Give the second its own "
                                f"numbers. To solve one problem two ways, give one example two methods: [[example.method]].")
        return
    with _at("example"):
        _check_example(example, langs, things=things)


def _check_example(example, langs, who="The worked example", things=pack_figures.NO_THINGS):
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
    check_figure(example.get("figure"), who, langs, things=things)
    pack_figures.check_not_marked(example.get("figure"), who)
    for language in langs:
        if not example["text"].get(language):
            raise PackError(f"{who} has no text in {language}.")
        if "method" not in example and not 2 <= len(example["steps"].get(language, [])) <= 5:
            raise PackError(f"{who} needs two to five steps in {language}.")


def _check_choices(problem, who, things=pack_figures.NO_THINGS):
    """The choices under an activity on a young sheet: the child circles one, and the key circles the checked answer."""
    choices = problem["choices"]
    if problem.get("open"):
        raise PackError(f"{who} is open, so it has no answer to choose: take out choices.")
    if problem.get("key_figure") or pack_figures.answered_on(problem.get("figure")):
        raise PackError(f"{who} is answered on its picture, so it takes no choices.")
    if not (isinstance(choices, list) and 2 <= len(choices) <= 4):
        raise PackError(f"{who}: choices is two to four things to choose from, such as choices = [3, 4, 5]. The child circles one.")
    for choice in choices:
        if isinstance(choice, str):
            pack_figures.check_thing(choice, who, things=things)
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


def _check_book(pack, langs, problems, base_dir=None, cited=None, things=pack_figures.NO_THINGS):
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
                cover["alt"] = pack_figures.check_alt(cover["alt"], "The cover", langs)
        else:
            if "outline" in cover:
                raise PackError("[cover]: outline is the black-and-white version of image, so it goes with image.")
            if "alt" in cover:
                raise PackError("[cover]: alt goes with image; put alt inside figure instead.")
            check_figure(cover.get("figure"), "The cover", langs, things=things)
        if "subtitle" in cover:
            _short_texts(cover["subtitle"], "subtitle", "[cover]", langs, "a line under the book's title", PAGE_NOTE)
    chapters, ids = pack.get("chapter"), []
    if chapters is not None:
        if not isinstance(chapters, list) or not chapters or not all(isinstance(chapter, dict) for chapter in chapters):
            raise PackError("chapter is given as [[chapter]] tables, one for each part of the book: its id, its title and "
                            "what its pages work to, in [chapter.cite].")
        # A chapter cites what its pages work to, and a code is a framework's: the two are compared together.
        pairs = [(framework, code) for framework, codes in (cited.cite if cited else {}).items() for code in codes]
        worked = {}
        for number, chapter in enumerate(chapters, 1):
            _refuse_unknown(chapter, CHAPTER_FIELDS, f"Chapter {number}")
            cid = chapter.get("id")
            if not isinstance(cid, str) or not cid.strip() or "." in cid or cid in ids:
                raise PackError(f'Chapter {number} needs an id of its own, a short name in quotes such as "count", which '
                                f'the problems on its pages give as their chapter.')
            ids.append(cid)
            _short_texts(chapter.get("title"), "title", f"Chapter {cid}", langs, "its name, printed on its first page", CHAPTER_TITLE)
            chapter_cite, wrong = _chapter_cite(chapter)
            for line in wrong:
                raise PackError(line)
            worked[cid] = [(framework, code) for framework, codes in chapter_cite.items() for code in codes]
            unlisted = [code for framework, code in worked[cid] if (framework, code) not in pairs]
            if unlisted:
                raise PackError(f"Chapter {cid} works to {', '.join(unlisted)}, which the pack does not cite. "
                                f"Add it to the pack's [cite].")
            if "art" in chapter:
                _check_art(chapter["art"], f"Chapter {cid}", langs, base_dir)
        # Where every chapter says what it works to, even as an empty list, the pack cites no standard that no chapter
        # works to. A practice is how the work is done, and no chapter has to name one.
        if all("cite" in chapter for chapter in chapters):
            practices = {(book.id, entry["code"]) for book, entries in lookup.resolve(cited.cite) for entry in entries
                         if entry["kind"] == "practice"} if cited else set()
            unworked = [pair[1] for pair in pairs if pair not in practices and not any(pair in mine for mine in worked.values())]
            if unworked:
                raise PackError(f"The pack cites {', '.join(unworked)}, and no chapter works to it. Add it to the chapter whose pages work to it, or take it out.")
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
    found = pack_figures.TIME.match(words)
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
    if pack_figures.NUMBER.match(words):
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
        parts, whole = pack_figures.shaded_amount(piece["shaded"])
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


def _check_materials(pack, langs, things=pack_figures.NO_THINGS):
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
                f'numeral; a word, as {{ label = "three" }}; or a picture, one of: {", ".join(pack_figures.PIECES)}, such as {{ card = 3 }}.')
        if not (isinstance(pieces, list) and 1 <= len(pieces) <= 48):
            raise PackError(f"{who}: pieces lists 1 to 48 things to print, in rows. {said.split(': ', 1)[1]}")
        for place, piece in enumerate(pieces, 1):
            where = f"{who}, piece {place}"
            if isinstance(piece, str):
                pack_figures.check_thing(piece, where, things=things)
            elif isinstance(piece, dict) and set(piece) == {"label"}:
                piece["label"] = pack_figures.label(piece["label"], where, "label", langs, 24)
            elif isinstance(piece, dict) and any(kind in piece for kind in pack_figures.PIECES) and not any(kind in piece for kind in PICTURES if kind not in pack_figures.PIECES):
                if "mark" in piece or "any" in piece:
                    raise PackError(f"{where}: a piece is not marked: nobody answers on it. Take mark and any out of it.")
                check_figure(piece, where, langs, things=things)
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
    """What a pack cites from the standards catalogs, read once before the rest of it: each framework's codes, what is
    wrong with them, and whether any is a practice."""
    cite: dict
    wrong: list
    practices: bool


def _chapter_cite(chapter):
    """What one chapter of a book cites, in its [cite]. Returns ({framework: [code, ...]}, what is wrong). An empty one
    says the chapter's pages work to none of what the pack cites."""
    if not chapter.get("cite"):
        return {}, []
    return lookup.read_cite(chapter["cite"], f"Chapter {chapter.get('id')}")


def _legacy(table):
    """What is said of each field format version 1 cited Florida's codes in, in a pack, a plan's or an items file's
    tables: benchmarks and practices, a chapter's benchmarks and a lesson's math.benchmark. Each is refused by name."""
    wrong = [lookup.legacy_field(field) for field in lookup.LEGACY_FIELDS if field in table]
    chapters = table.get("chapter") if isinstance(table.get("chapter"), list) else []
    wrong += [lookup.legacy_field("benchmarks", f"Chapter {chapter.get('id', number)}'s") for number, chapter in enumerate(chapters, 1)
              if isinstance(chapter, dict) and "benchmarks" in chapter]
    for field in ("example", "problem", "item"):
        entries = table.get(field) if isinstance(table.get(field), list) else [table.get(field)]
        for entry in entries:
            items = [entry] + (entry.get("part") if isinstance(entry, dict) and isinstance(entry.get("part"), list) else [])
            wrong += [f"{(entry or {}).get('id', 'A lesson')}: math.benchmark is how format version 1 named the Florida "
                      f"benchmark of a lesson, and this kit no longer reads it: cite what the lesson works to in [cite]."
                      for item in items if isinstance(item, dict) and isinstance(item.get("math"), dict) and "benchmark" in item["math"]]
    return wrong


def _read_cited(pack, name):
    """What a pack cites, read first: its format version, which nothing else is read before, then [cite]. None of it
    goes to the math engine (for_engine)."""
    version, said = format_version(pack, name)
    if said:
        raise PackError(said)
    legacy = _legacy(pack)
    if legacy:
        raise PackError(" ".join(legacy))
    cite, wrong = lookup.citations(pack)
    try:
        practices = not wrong and lookup.cites_practices(cite)
    except lookup.CatalogError as error:
        wrong, practices = wrong + [str(error)], False
    return Cited(cite, wrong, practices)


# What a pack cites: it says what the work is for, and never how its math is worked.
CITATIONS = ("citations", "format_version", "cite", "standard")


def for_engine(pack):
    """The pack as the math engine is handed it: its math, with none of what it cites. --json prints it."""
    out = {key: value for key, value in pack.items() if key not in CITATIONS}
    if isinstance(out.get("chapter"), list):
        out["chapter"] = [{key: value for key, value in chapter.items() if key != "cite"} if isinstance(chapter, dict) else chapter
                          for chapter in out["chapter"]]
    return out


def check(pack, name="pack", base_dir=None, version=None):
    """Raise PackError with a reason when the pack is not usable. Return the pack, with answers as text.

    A pack with versions is checked in each of them; version: the one to return, A when not given. The pack returned
    says which it is, in version, and what they all are, in versions. It keeps the fields it was written with but
    format_version and [cite], which check_cited reads, and for_engine gives what the math engine is handed of it."""
    return check_cited(pack, name, base_dir, version)[0]


def check_cited(pack, name="pack", base_dir=None, version=None):
    """check, and what the pack cites, resolved for its page: (pack, citations), as lookup.snapshot gives them."""
    cited = _read_cited(pack, name)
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
        chapter_cite, _ = _chapter_cite(chapter)
        if chapter_cite:
            chapters[chapter["id"]] = chapter_cite
        chapter.pop("cite", None)
    done.pop("format_version", None)
    done.pop("cite", None)
    return done, lookup.snapshot(cited.cite, done["langs"], done.get("words"), chapters)


def _refuse_unknown(table, known, whose):
    """Refuse a table with a name that is not one of its fields, naming every such name at once."""
    lines = unknown_fields(table, known, whose)
    if lines:
        raise PackError(" ".join(lines))


def _check_pack(pack, name="pack", base_dir=None, cited=None):
    """Raise PackError with a reason when the pack, one version of it, is not usable. Return it, with answers as text.
    cited: what it cites, as check read it."""
    cited = cited or Cited({}, [], False)
    _refuse_unknown(pack, PACK_FIELDS, name)
    large = [f'{where} is {number}, a whole number too large to reach the page exactly: past {EXACT_MOST:,} a bare '
             f'number loses its last digits on the way. Write it in quotes, "{number}".' for where, number in _large_numbers(pack, name)]
    if large:
        raise PackError(" ".join(large) + " A check reads a number in quotes exactly with F, as in F(given.name).")
    langs = _check_langs(pack, cited.practices)
    things = _check_things(pack, base_dir)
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
    _check_materials(pack, langs, things=things)
    for where, text in _strings(pack, name):
        if _CONTROL.search(text):
            raise PackError(f"{where} contains a control character. LaTeX such as \\frac must be written in single quotes "
                            f"('...') or triple single quotes ('''...'''), where a backslash stays a backslash.")
    for where, text in _strings({k: v for k, v in pack.items() if k not in ("problem", "example")}, ""):
        found = _find_math_placeholder(text)
        if found:
            field = where.lstrip(".")
            raise PackError(f"{field} has {found}, which nothing fills in, so it would print as it is written. "
                            f"Write the math itself, in \\( \\).", at=field)
    stops = sorted({finding.kind for finding in privacy_scan.scan("\n".join(text for _, text in _strings(pack, name))) if finding.stop})
    if stops:
        raise PackError(f"{name} has something that could identify a student or family ({', '.join(stops)}). Take it out.")
    seen, example_ids, said = set(), set(_example_result_ids(pack)), []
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
                if young and isinstance(problem["answer"], dict) and ("choices" in problem or pack_figures.answered_on(problem.get("figure")) or problem.get("key_figure")):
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
            if "work_rows" in problem:
                if young or drill:
                    raise PackError(f"Problem {pid}: a {'young' if young else 'drill'} sheet prints no work grid: take out work_rows.", at=f"{at}.work_rows")
                rows = problem["work_rows"]
                if type(rows) is not int or not (4 <= rows <= 24):
                    raise PackError(f"Problem {pid}: work_rows is a whole number of grid rows from 4 to 24.", at=f"{at}.work_rows")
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
            if pid in example_ids:
                slot = "the worked example" if pid == "example" else f"worked example {pid[len('example'):]}"
                raise PackError(f"Problem {pid}: the id {pid!r} collides with {slot}. Use another id such as \"p{number}\".", at=f"{at}.id")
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
            check_figure(problem.get("figure"), f"Problem {pid}", langs, things=things)
            pack_figures.check_not_marked(problem.get("figure"), f"Problem {pid}")
            # The picture on the key: how the finished work looks. {} in it is the checked answer.
            one_answer = not is_open and isinstance(problem.get("answer"), str)
            if one_answer:
                _check_drawn_by_hand(as_written, problem, f"Problem {pid}")   # before the answer is drawn in
            _check_key_figure(problem, f"Problem {pid}, key_figure", langs, things=things)
            if is_open and pack_figures.marked(problem.get("key_figure")):
                raise PackError(f"Problem {pid} is open, so it has no checked answer for the key to print at {{}}. "
                                f"Write the labels of its key_figure out.")
            if one_answer:
                pack_figures.check_marks(problem, f"Problem {pid}", things=things)
            if "choices" in problem and young:
                _check_choices(problem, f"Problem {pid}", things=things)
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
            _check_book(pack, langs, problems, base_dir, cited, things=things)
    elif drill:
        _check_drill(pack, problems)
    elif problems:
        _check_mix(pack, problems)
        _check_examples(pack.get("example"), langs, things=things)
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
    if "quartiles" in pack:
        if not isinstance(pack["quartiles"], str) or pack["quartiles"] not in QUARTILE_METHODS:
            raise PackError('quartiles must be "exclusive" (median omitted from halves on odd counts) or '
                            '"inclusive" (median included in both halves on odd counts).')
    # What the pack cites, read before the rest by check: the first thing wrong with it is said here.
    wrong = cited.wrong + check_standards(pack.get("standard"))
    if wrong:
        raise PackError(" ".join(wrong))
    mismatch = lookup.grade_and_citations(pack.get("grade"), cited.cite, "the pack")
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


def check_items(items, name="items"):
    """The items an assistant writes in a chat and not on a page: a worked item, a guided turn, a retry or a transfer
    check (create-lesson, create-enrichment), or the right answers a report gives (spot-the-thinking). Each [[item]]
    has text, answer and check, read as a problem is; lines are any other words, whose equations are worked out and
    whose LaTeX is read. Return them as the answer checks read a pack: the items are its problems."""
    _, said = format_version(items, name, required=False)
    if said:
        raise PackError(said)
    legacy = _legacy(items) if isinstance(items, dict) else []
    if legacy:
        raise PackError(" ".join(legacy))
    _refuse_unknown(items, ITEMS_FIELDS, name)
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
            check_figure(problem["figure"], who, langs)
        problems.append(problem)
    written = []
    for number, line in enumerate(lines, 1):
        text = {code: line for code in langs} if isinstance(line, str) else line
        if not (set(text) <= set(langs) and text and all(isinstance(words, str) for words in text.values())):
            raise PackError(f"Line {number} of lines is words, \"...\", or words in each language, {{ en = \"...\", es = \"...\" }}.")
        for code, words in text.items():
            found = _find_math_placeholder(words)
            if found:
                raise PackError(f"Line {number} ({code}) has {found}, which nothing fills in, so it would print as it is "
                                f"written. Write the math itself, in \\( \\).", at=f"lines[{number - 1}]")
        written.append({"where": f"Line {number}", "text": text})
    out = {"langs": langs, "problem": problems, "lines": written}
    out["checker"] = "dsl"
    if items.get("letters"):
        out["letters"] = items["letters"]
    return out


def load_items(path):
    """Read an items file and check it."""
    try:
        with open(path, "rb") as file:
            items = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    return check_items(items, Path(path).name)


def load(path, version=None):
    """Read a pack file and check it. version: which of its versions to return, where it has more than one."""
    return load_cited(path, version)[0]


def load_cited(path, version=None):
    """load, and what the pack cites, resolved for its page: (pack, citations)."""
    try:
        with open(path, "rb") as file:
            pack = tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML. {error}") from None
    return check_cited(pack, Path(path).name, base_dir=Path(path).resolve().parent, version=version)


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
                 "catalog": {"fields": list(lookup.CATALOG_FIELDS), "entry_fields": list(lookup.ENTRY_FIELDS),
                             "schema_version": lookup.CATALOG_VERSION}},
        "levels": list(LEVELS),
        "checkers": list(CHECKERS),
        "forms": list(FORMS),
        "show_as": list(SHOW_AS),
        "math": {"operations": ["isolate", "power_roots", "add_like_fractions"],
                 # A generated lesson is admitted for its math, and is the same whatever it is for: cite that in [cite].
                 "add_like_fractions": {"checker": "dsl", "required": ["left", "right", "form"],
                                        "forms": ["unreduced", "reduced", "mixed", "whole", "denominator"],
                                        "optional": ["denominator", "commute", "strict", "proposal"],
                                        "langs": ["en", "es"]},
                 "power_roots": {"checker": "dsl", "required": ["statement"],
                                 "optional": ["variable", "domain"], "langs": ["en", "es"],
                                 "forms": ["x^2=p", "x^3=q"], "max_magnitude": 4294967295},
                 "isolate": {"checker": "dsl", "required": ["statement"], "prompt": ["symbols", "words", "tickets", "temperature"],
                             "optional": ["variable", "domain", "prompt", "graph", "require_steps", "steps"],
                             "solves": ["one operation on the unknown", "two operations on the unknown",
                                        "the unknown on both sides or repeated, with the symbols prompt"],
                             "graph": "an inequality's ray, drawn when graph = true", "langs": ["en", "es"]}},
        "response": {"kinds": list(RESPONSE_KINDS), "isolated": ["variable"], "fraction": ["denominator", "simplified"], "scientific": ["figures"], "equation": ["form", "variable", "side"], "equation_forms": list(EQUATION_FORMS)},
        "letters": {"kinds": list(LETTER_KINDS), "where": ["pack", "problem", "part", "example", "items", "item"],
                    "example": {"x": "positive"}},
        "quartiles": {"methods": list(QUARTILE_METHODS), "default": "exclusive"},
        "check_names": list(CHECK_NAMES),
        "dsl_registry": {
            "constants": ["E", "I", "PI"],
            "context": ["extra", "figure", "given", "keep", "known"],
            "core_verified": [n for n in CHECK_NAMES if n not in ("E", "I", "PI", "extra", "figure", "given", "keep", "known")],
            "public_utilities": list(DSL_UTILITY_HELPERS),
            "public_school_helpers": list(DSL_SCHOOL_HELPERS),
            "aliases": dict(DSL_ALIASES),
            "static_methods": list(DSL_STATIC_METHODS),
            "methods": list(DSL_METHODS),
            "unindexed_methods": dict(DSL_EXTRA_METHODS),
        },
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
        "places": {"{}": "the checked answer: in the last step of a solution, and in key_figure as a label or as a number",
                   "{answer.N}": "the Nth thing a list answer states, from 1: in the steps of a solution and in key_figure",
                   "{answer.a}": "the answer of part (a) of a problem with parts: in the steps of its solution and in key_figure",
                   "{given.NAME}": "a number from [problem.given], in " + ", ".join(WRITTEN) + ", and in figure and key_figure",
                   "{kept.NAME}": 'a value the check kept with keep("NAME", value), in ' + ", ".join(KEPT_IN) + ", and in a label of key_figure"},
        "given_most": GIVEN_MOST,
        "themes": list(THEMES),
        "theme_settings": list(THEME_SETTINGS),
        "thing_fields": list(THING_SETTINGS),
        "strips": list(STRIPS),
        **pack_figures.schema_fields(),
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
        "words": {feature: list(words) for feature, words in WORDS_BY_FEATURE.items()},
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
        try:
            print(json.dumps(load_items(arguments[1]), ensure_ascii=False))
        except (PackError, OSError) as error:
            print(f"ITEMS NOT READY. {error}")
            return 1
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
    try:
        pack, citations = load_cited(arguments[0], version)
    except (PackError, OSError, lookup.CatalogError) as error:
        print(f"PACK NOT READY. {error}")
        return 1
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



# Narrow public API used by lesson_plan.py and build_page.py (zero private cross-module calls).
resolve_image = _resolve_image
check_letters = _check_letters
check_unit = _check_unit
check_given = _check_given
check_answer_places = _check_answer_places
write_given = _write_given
find_math_placeholder = _find_math_placeholder
forget_figure_templates = _forget_figure_templates
installed_frameworks = _installed


def strip_latex(text):
    """Remove LaTeX math spans before scanning prose for unfilled placeholders."""
    return _LATEX.sub("", text)


def wrap_layout_export(script_text, replacement):
    """Rewrite a custom book layout module's default export for embedding or execution."""
    return _LAYOUT_EXPORT.sub(replacement, script_text, count=1)

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

"""Single-registry figure validation package, grouped by figure family.

One-way dependency: pack_file -> pack_figures -> shared -> pack_rules.json.
"""
from __future__ import annotations

import functools
import types

from shared import PackError, listed, whole

from . import common, counting, data, geometry, measure

# Public figure constants and types
PICTURES = common.PICTURES
FigureThings = common.FigureThings
NO_THINGS = common._NO_THINGS
THINGS = common.THINGS
THINGS_MOST = common.THINGS_MOST
GEOMETRIC_THINGS = common.GEOMETRIC_THINGS
COLOURS = common.COLOURS
PAINTS = common.PAINTS
PART_STYLES = common.PART_STYLES
SIZES = common.SIZES
COINS = common.COINS
WAYS = common.WAYS
SCENE_PARTS = common.SCENE_PARTS
PIECES = common.PIECES
NUMBER = common._NUMBER
TIME = common._TIME
THING_NAME = common._THING_NAME
label = common._label

# Public figure helpers
check_alt = common._alt
check_picture = common._check_picture
check_thing = common._check_thing
check_part = common._check_part
check_marks = common._check_marks
check_not_marked = common._check_not_marked
answered_on = common._answered_on
marked = common._marked
shaded_amount = counting._shaded_amount

_WHOLE_MESSAGES = {
    "five_frame": "five_frame is how many counters are in the frame, a whole number from {low} to {high}. 0 leaves it empty.",
    "card": "card is the number on a number card, a whole number from {low} to {high}.",
    "fingers": "fingers is how many fingers are held up, a whole number from {low} to {high}, such as fingers = 7.",
    "ruler": "ruler is how many units long it is, a whole number from {low} to {high}.",
    "span": 'span is how many units long the thing is, a whole number from {low} to {high}, such as span = 5, of = "crayon", with = "cube". The kit draws the thing that long and lays that many units under it, end to end.',
    "path": "path is how many boxes a number path has, a whole number from {low} to {high}.",
    "factor_tree": "factor_tree is the whole number at the top of the tree, from {low} to {high}, such as factor_tree = 60. The page splits it down to its prime factors.",
    "pascal": "pascal is how many rows of Pascal's triangle to draw, from {low} to {high}, such as pascal = 6. The 1 at the top is row 0.",
}

WHOLE = types.MappingProxyType({
    kind: (low, high, _WHOLE_MESSAGES[kind].format(low=low, high=high))
    for kind, (low, high) in common.PACK_RULES["figures"]["whole_bounds"].items()
})
WHOLE_ONLY = frozenset({"five_frame", "card"})

_FAMILY_MODULES = (counting, measure, geometry, data)


def _picture_validator(kind):
    if kind in WHOLE_ONLY:
        if kind not in WHOLE:
            raise AssertionError(f"Picture kind {kind!r} marked WHOLE_ONLY has no WHOLE rule.")
        return None
    if kind in common._GAUGES:
        return functools.partial(measure._check_gauge, kind=kind)
    for mod in _FAMILY_MODULES:
        fn = getattr(mod, f"_check_{kind}", None)
        if callable(fn):
            return fn
    raise AssertionError(f"Picture kind {kind!r} has no _check_{kind} validator.")


PICTURE_CHECKS = types.MappingProxyType({kind: _picture_validator(kind) for kind in PICTURES})


def check_figure(figure, who, langs, things=None):
    """Validate one picture table against the single figure registry."""
    if things is None:
        things = NO_THINGS
    if figure is None:
        return
    kinds = [kind for kind in PICTURES if kind in figure] if isinstance(figure, dict) else []
    if len(kinds) != 1:
        raise PackError(f"{who}: a figure names one picture to draw: {', '.join(PICTURES)}. For example, figure = {{ box = [4, 3, 2] }}.")
    # alt is what the picture shows, in words, for a student who hears the sheet read aloud. A table is read as it is.
    allowed = (kinds[0],) + PICTURES[kinds[0]] + (() if kinds[0] == "table" else ("alt",))
    if set(figure) - set(allowed):
        raise PackError(f"{who}: a {kinds[0]} picture takes {listed(allowed)} only.")
    alt = figure.pop("alt", None)
    if kinds[0] in WHOLE and not whole(figure[kinds[0]], *WHOLE[kinds[0]][:2]):
        raise PackError(f"{who}: {WHOLE[kinds[0]][2]}")
    validator = PICTURE_CHECKS[kinds[0]]
    if validator:
        if kinds[0] in common._PICTURE_USES_THINGS:
            validator(figure, who, langs, things)
        else:
            validator(figure, who, langs)
    if alt is not None:
        figure["alt"] = check_alt(alt, who, langs)


def schema_fields():
    """Return the 17 figure-vocabulary fields for pack_file.schema() in canonical key order."""
    return {
        "pictures": {kind: list(settings) for kind, settings in PICTURES.items()},
        "every_picture_but_a_table": ["alt"],
        "solids": {kind: list(settings) for kind, settings in common.SOLIDS.items()},
        "scene_parts": {kind: list(settings) for kind, settings in common.SCENE_PARTS.items()},
        "inside_pick_or_match": list(common.INSIDE),
        "inside_scene": list(common.IN_SCENE),
        "material_pieces": list(PIECES),
        "box_fills": list(common.FILLS),
        "things": list(THINGS),
        "colours": list(COLOURS),
        "sizes": list(SIZES),
        "paints": list(PAINTS),
        "part_styles": list(PART_STYLES),
        "marks": list(WAYS),
        "coins": list(COINS),
        "bills": list(common.BILLS),
        "ruler_marks": list(common.MARKS),
    }


__all__ = (
    "PICTURES", "WHOLE", "WHOLE_ONLY", "PICTURE_CHECKS", "FigureThings", "NO_THINGS", "THINGS", "THINGS_MOST",
    "GEOMETRIC_THINGS", "COLOURS", "PAINTS", "PART_STYLES", "SIZES", "COINS", "WAYS", "SCENE_PARTS", "PIECES",
    "NUMBER", "TIME", "THING_NAME", "label", "check_figure", "check_alt", "check_picture", "check_thing",
    "check_part", "check_marks", "check_not_marked", "answered_on", "marked", "shaded_amount", "schema_fields",
)

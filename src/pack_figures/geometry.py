"""Figure validators for the 2D/3D geometry, solids, and coordinate plots family."""
from __future__ import annotations

import math
import re
from fractions import Fraction

from .common import (
    COLOURS, FILLS, Fraction, GEOMETRY_STEPS, PICTURES, PackError, REGULAR_SHAPES, SLANTED, SOLIDS, SOLID_EXTRAS, _NUMBER, _PI_NUMBER, _ROOT_NUMBER, _asked, _check_axes, _expression, _label, _labelled, _listed, _measure, _number, _one_of, _plot_number, _switch, _whole,
)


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
    _labelled(figure, "unit", who, "the unit", langs, 8)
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
    _switch(figure, "grid", who, "whether the shape sits on a grid of unit squares")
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
    _one_of(figure, "sides", (3, 5, 6, 8), who, "sides is how many sides the regular base has: 3, 5, 6 or 8. Left out, a pyramid "
                                                 "stands on a square or a rectangle, and a prism lies on a triangle.")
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
    _labelled(figure, "unit", who, "the unit", langs, 8)
    _switch(figure, "flip", who)
    _switch(figure, "oblique", who)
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
    _labelled(figure, "unit", who, "the unit", langs, 8)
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
        _switch(step, "flip", where)
        _switch(step, "reflex", where)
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
    _one_of(figure, "view", ("front", "side", "top"), who, 'view draws the squares seen from one side in place of the solid: '
                                                            '"front", "side", which is the right side, or "top".')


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
    _one_of(figure, "sides", (3, 5, 6), who, "sides is how many sides the regular base of the pyramid has: 3, 5 or 6. Left out, it "
                                              "stands on a square or a rectangle.")
    _labelled(figure, "around", who, "around, what is written on the long side of the rectangle", langs)
    _labelled(figure, "unit", who, "the unit", langs, 8)
    _switch(figure, "labels", who, "false draws the net with nothing written on it")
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
        _switch(one, "flip", mine)
        if "colour" in one and one["colour"] not in COLOURS:
            raise PackError(f"{mine}: colour is one of: {', '.join(COLOURS)}.")
        if "size" in one and not (isinstance(one["size"], list) and len(one["size"]) == 2 and all(type(n) in (int, str) for n in one["size"])):
            raise PackError(f"{mine}: size is [across, up], for a rectangle or a right triangle, such as size = [2, 1].")
    _one_of(figure, "show", TILES_SHOW, who, 'show is "tiles", each in its colour, "lines", the tiles with no colour, or '
                                              '"outline", only the outline of the shape they make.')
    _switch(figure, "loose", who, "true says the tiles lie apart and make no one shape")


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
    _one_of(figure, "slice", SLICES, who, f'slice is the shape of every slice, standing on the region: '
                                          f'{_listed([repr(name)[1:-1] for name in SLICES], "or")}. A triangle has three equal sides, '
                                          f'and a right triangle stands as high as it is wide.')


# The words that say how a point, a segment, a ray or a line of a plane is drawn. Anything else written after its
# numbers is its name.
PLANE_WORDS = ("open", "closed", "dashed", "arrow")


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
            _check_polar_curve(curve, who)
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
    _labelled(curve, "name", who, "the name of a curve", langs, 24)
    _switch(curve, "dashed", who)
    _switch(curve, "arrows", who)
    if "ends" in curve:
        ends = curve["ends"]
        if not (ends in CURVE_ENDS or isinstance(ends, list) and len(ends) == 2 and all(end in CURVE_ENDS for end in ends)):
            raise PackError(f'{who}: ends says what is at the two ends of a curve, [first, last], each "open" for a hollow dot, '
                            f'"closed" for a filled one, "arrow" or "none": ends = ["arrow", "open"]. One word alone is both ends.')
        curve["ends"] = ["" if end == "none" else end for end in ([ends, ends] if isinstance(ends, str) else ends)]


def _check_polar_curve(curve, who):
    """r as a function of θ, and how far θ turns."""
    _expression(curve["r"], who, "r, a function of θ", 'r = "2 + 2 cos(θ)"', numbers=True)
    turn = curve.get("theta", [0, "2π"])
    if not (isinstance(turn, list) and len(turn) == 2 and
            _plot_number(turn[0], who, "where θ starts")[2] < _plot_number(turn[1], who, "where θ ends")[2]):
        raise PackError(f'{who}: theta is [from, to], how far θ turns, the smaller first, such as theta = [0, "π"]. '
                        f'Left out, it is one whole turn, [0, "2π"].')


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
    _one_of(figure, "angles", ("radians", "degrees", "none"), who, 'angles says how the angle at the end of each spoke is written: '
                                                                    '"radians", "degrees" or "none". Left out, it is "radians".')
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
        _check_polar_curve(curve, who)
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
    _switch(figure, "coordinates", who, "whether each point's two numbers are written, worked out exactly")
    _switch(figure, "triangle", who, "whether the line from the point straight to the x axis is drawn")
    if len(listed) > 1 and (figure.get("triangle") or "name" in figure):
        raise PackError(f"{who}: triangle and name go with one angle. With several, each point is named by its angle.")
    _labelled(figure, "name", who, "the name of the point", langs, 12)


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


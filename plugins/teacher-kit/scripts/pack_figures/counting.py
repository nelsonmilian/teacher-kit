"""Figure validators for the counting, manipulatives, grids, and scenes family."""
from __future__ import annotations

import math
import re
from fractions import Fraction

from .common import (
    COLOURS, Fraction, IN_SCENE, PACK_RULES, PARTS, PICTURES, PackError, SCENE_PARTS, SHADED_AS, _CUT_SIDES, _EXPRESSION, _NO_THINGS, _check_crossed, _check_item, _check_mark, _check_paint, _check_rows, _check_thing, _counts, _label, _listed, _number, _one_of, _plain, _span, _switch, _whole,
)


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


_COUNT_WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}


def _count_word(n):
    return _COUNT_WORDS.get(n, str(n))


def _check_dice(figure, who, langs):
    rule = PACK_RULES["figures"]["dice"]
    _counts(figure, "dice", who, rule["min"], rule["max"], rule["max_count"],
            f"dice is the dots on a die, {rule['min']} to {rule['max']}, such as dice = 5, or a list of up to {_count_word(rule['max_count'])} dice, such as dice = [3, 4].")


def _check_domino(figure, who, langs):
    rule = PACK_RULES["figures"]["domino"]
    tiles = figure["domino"]
    tiles = tiles if isinstance(tiles, list) and tiles and isinstance(tiles[0], list) else [tiles]
    if not (1 <= len(tiles) <= rule["max_count"] and all(isinstance(tile, list) and len(tile) == 2 and all(_whole(n, rule["min"], rule["max"]) for n in tile) for tile in tiles)):
        raise PackError(f"{who}: domino is the dots on its two halves, each {rule['min']} to {rule['max']}, such as domino = [3, 5], or a list of up to {_count_word(rule['max_count'])} dominoes, "
                        f"such as domino = [[3, 5], [0, 2]].")


def _check_fingers(figure, who, langs):
    if "hands" in figure and not (figure["hands"] in (1, 2) and type(figure["hands"]) is int and figure["fingers"] <= 5 * figure["hands"]):
        raise PackError(f"{who}: hands is how many hands are drawn, 1 or 2. One hand holds up at most 5 fingers. Left out, two are drawn for more than 5.")


def _check_beads(figure, who, langs):
    rule = PACK_RULES["figures"]["beads"]
    groups = _counts(figure, "beads", who, rule["min"], rule["max"], rule["max_count"],
                     f"beads is how many beads are on the string, such as beads = 12, or its groups with a gap between them, "
                     f"such as beads = [7, 5]: up to {_count_word(rule['max_count'])} groups and {rule['max_total']} beads in all.")
    if sum(groups) > rule["max_total"]:
        raise PackError(f"{who}: a string holds at most {rule['max_total']} beads, and this one has {sum(groups)}.")


def _check_cube_train(figure, who, langs):
    rule = PACK_RULES["figures"]["cube_train"]
    groups = _counts(figure, "cube_train", who, rule["min"], rule["max"], rule["max_count"],
                     f"cube_train is how many cubes are snapped together, such as cube_train = 7, or its groups, each in a colour "
                     f"of its own, such as cube_train = [4, 3]: up to {_count_word(rule['max_count'])} groups and {rule['max_total']} cubes in all.")
    if sum(groups) > rule["max_total"]:
        raise PackError(f"{who}: a train holds at most {rule['max_total']} cubes, and this one has {sum(groups)}.")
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
    _one_of(figure, "align", ("bottom", "middle"), who, 'align is where each column of tiles stands: "bottom", on one line, or '
                                                         '"middle", about the middle of the figure.')
    _switch(figure, "labels", who, "whether each figure has its number under it")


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
    _one_of(figure, "headers", ("left", "top", "both"), who, "headers is left, top or both: where the table's names are.")


def _check_objects(figure, who, langs, things=_NO_THINGS):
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
        _check_thing(kind, who, things=things)
    _switch(figure, "scatter", who, "whether the objects are spread about instead of standing in rows")
    scatter = figure.get("scatter", False)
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
        _check_mark(figure, who, True, numbers=False, items=kinds if isinstance(kinds, list) else [kinds], things=things)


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


def _check_pictograph(figure, who, langs, things=_NO_THINGS):
    each = figure.get("each", 1)
    if not _whole(each, 1, 100):
        raise PackError(f"{who}: each is how many one picture stands for, a whole number from 1 to 100.")
    _check_thing(figure.get("as", "circle"), who, sized=False, things=things)
    rows = _check_rows(figure, who, langs, "pictograph", 'pictograph is 2 to 6 rows, each [name, number], '
                                                         'such as pictograph = [["dogs", 4], ["cats", 3]].')
    for name, number in rows:
        if not _whole(number, 0, 10 ** 6) or 4 * number % each:
            raise PackError(f"{who}: {number} is not a number of pictures at {each} each that the page can draw. It draws whole "
                            f"pictures, and a quarter, a half or three quarters of one.")
        if -(-number // each) > 12:
            raise PackError(f"{who}: a pictograph has at most 12 pictures in a row. {number} at {each} each is {_plain(Fraction(number, each))}.")


def _check_path(figure, who, langs):
    length = figure["path"]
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


def _check_pick(figure, who, langs, things=_NO_THINGS):
    items = figure["pick"]
    if not (isinstance(items, list) and 2 <= len(items) <= 6):
        raise PackError(f'{who}: pick is two to six things to pick from, such as pick = ["blue fish", "red apple", "blue car"].')
    for item in items:
        _check_item(item, who, langs, things=things)
    named = all(isinstance(item, str) for item in items)
    _check_mark(figure, who, named, items=[item for item in items if isinstance(item, str)], things=things)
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


def _check_match(figure, who, langs, things=_NO_THINGS):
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
            _check_item(item, who, langs, things=things)


def _check_pattern(figure, who, langs, things=_NO_THINGS):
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
    _one_of(figure, "ask", ("unit", "mistake"), who, 'ask is "unit" or "mistake": what the child rings in a pattern that shows '
                                                      'every thing. The key rings the checked answer.')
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
            _check_thing(name, who, things=things)


def _check_scene(figure, who, langs, things=_NO_THINGS):
    """Things set down where the pack says: the picture for whatever no other picture draws."""
    items = figure["scene"]
    if not (isinstance(items, list) and 1 <= len(items) <= 80 and all(isinstance(item, dict) for item in items)):
        raise PackError(f'{who}: scene is 1 to 80 things set down where you say, each a table that says what it is and '
                        f'where, such as scene = [{{ thing = "house", at = [3, 2], size = 3 }}, {{ thing = "ball", at = [3, 0.5] }}].')
    room = figure.get("room")
    if room is not None and not (isinstance(room, list) and len(room) == 2 and _span(room[0], 1, 14) and _span(room[1], 1, 10)):
        raise PackError(f"{who}: room is [wide, high], the space the scene keeps whatever is in it: from 1 to 14 units "
                        f"wide and from 1 to 10 high. A unit is the width of a thing at size 1.")
    _switch(figure, "grid", who, "whether the scene's room is ruled in squares, one to a unit")
    if figure.get("grid") and room is None:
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
            _check_thing(item["thing"], where, things=things)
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
            from . import check_figure
            check_figure(inner, where, langs, things=things)
            item.update(inner)
    if "mark" in figure:
        marked = [item for item in items if not any(kind in item for kind in ("label", "line", "dot"))]
        _check_mark(figure, who, all("thing" in item for item in marked), numbers=False,
                    items=[item["thing"] for item in marked if "thing" in item], things=things)


def _check_spinner(figure, who, langs, things=_NO_THINGS):
    parts = figure["spinner"]
    if not (isinstance(parts, list) and 2 <= len(parts) <= 12 and all(isinstance(part, str) or _whole(part, 0, 100) for part in parts)):
        raise PackError(f'{who}: spinner lists its 2 to 12 parts, from the top and clockwise. Each is a whole number '
                        f'from 0 to 100, a colour by name, or a thing by name, such as spinner = [1, 2] or '
                        f'spinner = ["red", "blue", "red", "green"]. The parts are equal unless sizes says how large each is.')
    for part in parts:
        if isinstance(part, str) and part not in COLOURS:
            _check_thing(part, who, things=things)
    if "sizes" in figure:
        sizes = figure["sizes"]
        if not (isinstance(sizes, list) and len(sizes) == len(parts) and all(_whole(size, 1, 100) for size in sizes)):
            raise PackError(f"{who}: sizes says how large each part of the spinner is, a whole number from 1 to 100 for each "
                            f"of its {len(parts)} parts in turn, such as sizes = [3, 2, 1]: a part is its share of their sum.")
        if min(sizes) * 40 < sum(sizes):
            raise PackError(f"{who}: the smallest part of the spinner is less than a fortieth of it, too thin to see. "
                            f"Give sizes that are nearer one another.")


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
    for name, what in (("blank", "leaves numbers out, to write in"), ("highlight", "tints numbers")):
        if name not in figure:
            continue
        places = figure[name]
        if not (isinstance(places, list) and 1 <= len(places) <= 12 and all(
                isinstance(at, list) and len(at) == 2 and _whole(at[0], 0, count - 1) and _whole(at[1], 0, at[0]) for at in places)):
            raise PackError(f"{who}: {name} {what}, up to 12 of them, each by its row and its place in the row, both counted "
                            f"from 0: {name} = [[4, 2]] is the 6 in the middle of row 4. This triangle has rows 0 to {count - 1}.")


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


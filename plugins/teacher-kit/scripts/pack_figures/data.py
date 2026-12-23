"""Figure validators for the charts, distributions, graphs, and diagrams family."""
from __future__ import annotations

import math
import re
from fractions import Fraction

from .common import (
    Fraction, PackError, _check_axes, _check_names, _check_rows, _check_scale, _expression, _label, _labelled, _legend, _number, _one_of, _plain, _plot_number, _quoted, _round_step, _short, _switch, _two_labels, _unit_text, _whole,
)


def _check_bar_graph(figure, who, langs):
    """A bar graph drawn from its data: one bar to a name, two or three side by side, or up to four stacked into one.
    A bar of 0 is left for the student to draw."""
    first = figure["bar_graph"][0] if isinstance(figure["bar_graph"], list) and figure["bar_graph"] else None
    _switch(figure, "stacked", who, "whether the numbers of a name are stacked into one bar")
    _switch(figure, "share", who, "whether every stacked bar is drawn as 100%, each part its share")
    _switch(figure, "joined", who, "whether the bars touch, as in a histogram")
    _switch(figure, "flat", who, "whether the bars lie on their side, running from one line at the left. Left out, they stand")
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
        _legend(figure, who, langs, many, "each bar of a name", '["Grade 3", "Grade 4"]')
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
        if not _unit_text(unit):
            raise PackError(f'{who}: unit is written with every number of the scale: "$" before it, and "%" or another '
                            f'unit of up to 4 characters after it, such as unit = "$".')
    step = _bar_step(figure, who, 20 if share else 1, 1_000_000_000)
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
    _bar_top(figure, who, step, start, tallest, "bar graph", 1_200_000_000)
    _check_axes(figure, who, langs, 'axes names the two sides of the graph, [what the bars are, what the scale counts], '
                                    'such as axes = ["Pet", "Children"].', 24)


def _bar_step(figure, who, default, most):
    """What each line of the scale of a chart of bars counts."""
    step = _number(figure.get("step", default), who, "step")
    if not 0 < step <= most:
        raise PackError(f'{who}: step is what each line of the scale counts, a number above 0, such as step = 5 or step = "0.5". Left out, it is 1.')
    return step


def _bar_top(figure, who, step, start, tallest, chart, most=None):
    """Where the scale of a chart of bars ends: top, or the first line at or above the tallest bar, at most 12 lines up."""
    top = _number(figure["top"], who, "top") if "top" in figure else max(start + step, start - (-(tallest - start) // step) * step)
    if not ((most is None or top <= most) and top > start and ((top - start) / step).denominator == 1 and top >= tallest):
        raise PackError(f"{who}: top is the number the scale ends on: a whole number of steps of {_plain(step)}"
                        f"{f' above {_plain(start)}' if start else ''}, and at least the tallest bar, {_plain(tallest)}. Left out, it is the "
                        f"first line at or above the tallest bar.")
    if (top - start) / step > 12:
        raise PackError(f"{who}: a scale from {_plain(start)} to {_plain(top)} in steps of {_plain(step)} would have {_plain((top - start) / step)} "
                        f"lines, and a {chart} has at most 12. Use a larger step, such as step = {_quoted(_round_step((top - start) / 10))}.")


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
    _switch(figure, "numbers", who, "whether each part's number is printed beside its name. Left out, it is")
    if "unit" in figure:
        unit = figure["unit"]
        if not _unit_text(unit) or figure.get("numbers") is False:
            raise PackError(f'{who}: unit is written with each part\'s number: "$" before it, and "%" or another unit of up '
                            f'to 4 characters after it, such as unit = "%". It goes with the numbers, so not with numbers = false.')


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
    _labelled(figure, "title", who, "the title", langs, 30)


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
    _labelled(figure, "title", who, "the title", langs, 30)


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
    _switch(figure, "density", who, "whether a bar is as tall as its count for each unit of its width, which is how "
                                    "classes of unequal widths are drawn. Left out, a bar is as tall as its count")
    dense = figure.get("density", False)
    if len(set(widths)) > 1 and not dense:
        raise PackError(f"{who}: the classes are not all as wide as one another, so a bar as tall as its count would mislead. "
                        f"Say density = true: each bar is then as tall as its count for each unit of its width.")
    heights = [size / width if dense else size for size, width in zip(sizes, widths) if size is not None]
    step = _bar_step(figure, who, 1, 1_000_000)
    tallest = max(heights, default=Fraction(0))
    if tallest == 0 and "top" not in figure:
        raise PackError(f"{who}: no bar is drawn, so say where the scale ends, such as top = 10.")
    _bar_top(figure, who, step, 0, tallest, "histogram")
    _check_axes(figure, who, langs, 'axes names the two sides of the histogram, [what is measured, what the bars count], '
                                    'such as axes = ["Height (cm)", "Students"].', 24)
    _labelled(figure, "title", who, "the title", langs, 30)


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
    _labelled(figure, "title", who, "the title", langs, 30)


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
    _labelled(figure, "unit", who, "the unit of time", langs, 16)
    if not isinstance(figure.get("critical", False), bool) or (figure.get("critical") and not planned):
        raise PackError(f'{who}: critical is true or false: whether the jobs that set the least time for them all are drawn in '
                        f'a darker tone. The page finds them, so it goes with jobs given as "B 2 A".')
    _labelled(figure, "title", who, "the title", langs, 30)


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
    if "split" in figure and not (isinstance(figure["split"], list) and len(figure["split"]) == 2 and all(_whole(part, 2, 50_000) for part in figure["split"])):
        raise PackError(f"{who}: split says how the number at the top is split first, two whole numbers above 1 whose product "
                        f"it is, such as split = [6, 10]. Left out, each split takes out the smallest prime.")
    _one_of(figure, "blank", ("ends", "all"), who, 'blank leaves numbers of the tree out, to write in: blank = "ends" its prime '
                                                    'factors, or blank = "all" everything under the top.')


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
    _two_labels(figure, "names", who, langs, 'names is what is written over the two ovals, such as names = ["Input", "Output"].',
                "the name of an oval", 16)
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
    _two_labels(figure, "names", who, langs, 'names is what is written over what goes in and over what comes out, such as '
                                             'names = ["in", "out"].', "a name", 12)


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
    _labelled(figure, "out", who, "what is written where the circuit ends", langs, 8)
    _switch(figure, "names", who, "whether each gate has its name written in it")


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
    _one_of(figure, "labels", ("values", "z"), who, 'labels says what is written along the line: "values", the numbers the mean and '
                                                     'each standard deviation come to, or "z", from -3 to 3. Left out, it is "values".')
    _labelled(figure, "title", who, "the title", langs, 30)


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
    _labelled(figure, "name", who, "the name of what is charted", langs, 12)
    _switch(figure, "signs", who, "whether the signs are written: false leaves them for the student")
    _switch(figure, "arrows", who, "whether each stretch has an arrow that rises where the sign is + and falls where it is −")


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
        _legend(figure, who, langs, many, "each line", '["North", "South"]')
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


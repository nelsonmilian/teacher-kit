"""Figure validators for the measurement, time, money, and number lines family."""
from __future__ import annotations

import math
import re
from fractions import Fraction

from .common import (
    Fraction, LIFE_SIZE, MARKS, MONEY, NOTES, PackError, STEPS, THINGS, WEEKDAYS, _GAUGES, _NO_THINGS, _NUMBER, _TIME, _check_thing, _label, _labelled, _listed, _number, _one_of, _plain, _switch, _two_labels, _unit_text, _whole,
)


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
        if not _unit_text(unit):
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
            if not _unit_text(unit):
                raise PackError(f'{who}: double_unit is written with every number of the second scale: "$" before it, and "%" '
                                f'or another unit of up to 4 characters after it.')
        if "double_blank" in figure:
            boxes("double_blank", on_second, lambda value: (value - low) / by)
        _two_labels(figure, "names", who, langs, 'names says what each of the two scales counts, the first and then the second, '
                                                 'such as names = ["eggs", "cups"].', "the name of a scale", 12)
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


def _check_gauge(figure, who, langs, kind):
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
    _labelled(figure, "unit", who, f"the unit of a {what}", langs, 6)
    _one_of(figure, "as", ("scale",), who, 'as = "scale" draws the dial as a weighing scale, with a pan on top. Left out, it is a dial alone.')


def _check_balance(figure, who, langs, things=_NO_THINGS):
    """What lies in the two pans of a balance, and which side goes down."""
    sides = figure["balance"]
    if not (isinstance(sides, list) and len(sides) == 2 and all(isinstance(side, list) and len(side) <= 6 for side in sides) and any(sides)):
        raise PackError(f'{who}: balance is what lies in its two pans, [left, right], each a list of up to 6. A thing by name is drawn, and anything else '
                        f'is a weight with that written on it, such as balance = [["apple"], ["cube", "cube", "cube"]] or [["x", "x", "1"], ["7"]].')
    for side in sides:
        for n, item in enumerate(side):
            if isinstance(item, str) and item.split(" ")[-1] in THINGS + things.own:
                _check_thing(item, who, sized=False, things=things)
            else:
                side[n] = _label(item, who, "a weight on a balance", langs, 6)
    _one_of(figure, "tilt", ("left", "right", "level"), who, 'tilt is the side of the balance that goes down, "left" or "right". '
                                                              'Left out, or "level", the two pans are level.')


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
    _one_of(figure, "start", ("sunday", "monday"), who, 'start is the day each week of the calendar begins on, "sunday" or '
                                                         '"monday". Left out, it is Sunday.')
    _labelled(figure, "title", who, "the title of a calendar", langs, 24)


def _check_clock(figure, who, langs):
    time = figure["clock"]
    found = _TIME.match(time) if isinstance(time, str) else None
    # With a.m. or p.m. the hour is 1 to 12. Without, it is 1 to 12 on a face, or 0 to 23 on a 24-hour clock.
    if not (time == "" or (found and (1 <= int(found[1]) <= 12 if found[3] else int(found[1]) <= 23))):
        raise PackError(f'{who}: clock is a time, in quotes: clock = "3:30" on a face, "3:30 p.m." with a.m. or p.m., '
                        f'or "15:30" on a 24-hour clock. "" is a clock with no time on it, to draw or to write.')
    _one_of(figure, "as", ("digital",), who, 'as = "digital" shows the time on a display, as it is written. Left out, the clock is '
                                             'a face with hands.')


def _check_money(figure, who, langs):
    money = figure["money"]
    currency = figure.get("currency", "dollar")
    if not isinstance(currency, str) or currency not in MONEY:
        raise PackError(f'{who}: currency is whose money it is: {_listed(tuple(MONEY), "or")}. Left out, it is the dollar.')
    if not (isinstance(money, list) and 1 <= len(money) <= 12):
        raise PackError(f'{who}: money is 1 to 12 coins and bills, such as money = ["quarter", "dime", 5, 1].')
    coins, notes = MONEY[currency], NOTES[currency]
    for item in money:
        if not (item in coins if isinstance(item, str) else type(item) is int and item in notes):
            raise PackError(f"{who}: a coin is {_listed(coins, 'or')}, in quotes, and a {'bill' if currency == 'dollar' else 'note'} is "
                            f"{_listed([str(note) for note in notes], 'or')}, a number of {currency}s. Not {item!r}.")
    _switch(figure, "values", who, "whether each coin has its value written on it. With values = false a coin is told by its size, its colour and its edge")


def _check_ruler(figure, who, langs, things=_NO_THINGS):
    length = figure["ruler"]
    _labelled(figure, "unit", who, "the unit of a ruler", langs, 8)
    marks = figure.get("marks")
    if marks is not None:
        if marks not in MARKS:
            raise PackError(f'{who}: marks cuts each unit of the ruler into parts: {_listed([chr(34) + m + chr(34) for m in MARKS], "or")}.')
        cuts = length * int(marks.split("/")[1])
        if cuts > 320:
            raise PackError(f"{who}: a ruler has at most 320 marks, and {length} units marked in parts of {marks} has {cuts}.")
    if "life_size" in figure:
        real = figure["life_size"]
        if not isinstance(real, str) or real not in LIFE_SIZE:
            raise PackError(f'{who}: life_size prints the ruler at its true size: life_size = "in" for inches or "cm" for centimetres. '
                            f'Left out, the ruler is a picture, and an inch on it is not an inch on the paper.')
        if length > LIFE_SIZE[real]:
            raise PackError(f"{who}: a ruler at its true size is at most {LIFE_SIZE[real]} {real} long, which is what fits across the sheet. This one is {length}.")
    bars = figure.get("measure")
    if "as" in figure:
        as_things = figure["as"] if isinstance(figure["as"], list) else [figure["as"]]
        if bars is None:
            raise PackError(f'{who}: as says what thing is laid along the ruler, so it goes with measure, such as measure = [0, 5], as = "crayon".')
        for thing in as_things:
            _check_thing(thing, who, sized=False, things=things)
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


def _check_span(figure, who, langs, things=_NO_THINGS):
    """Units laid end to end under a thing: the one number draws the thing and the units."""
    for name, what in (("of", "the thing that is measured"), ("with", "the unit it is measured with")):
        if name in figure:
            if not isinstance(figure[name], str):
                raise PackError(f'{who}: {name} is {what}, a thing by name, such as {name} = "{"crayon" if name == "of" else "cube"}".')
            try:
                _check_thing(figure[name], who, sized=False, things=things)
            except PackError as error:
                raise PackError(str(error).replace(": as is what to draw", f": {name} is {what}", 1)) from None


def _check_protractor(figure, who, langs):
    """A protractor with its two scales, and on it the angle to read."""
    angle = figure["protractor"]
    readings = angle if isinstance(angle, list) else [0, angle]
    if angle != "" and not (len(readings) == 2 and all(_whole(reading, 0, 180) for reading in readings) and readings[0] < readings[1]):
        raise PackError(f'{who}: protractor is the angle to read, a whole number of degrees from 1 to 180, such as '
                        f'protractor = 40; or the two readings where its sides cross the scale, the smaller first, such '
                        f'as protractor = [30, 100], for an angle that does not start at 0; or "" for a protractor '
                        f'with no angle on it.')
    _one_of(figure, "from", ("left", "right"), who, 'from is "left" or "right": the end of the baseline the angle opens from. Left '
                                                     'out, it is right.')


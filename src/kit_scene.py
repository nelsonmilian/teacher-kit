"""The base every teaching animation is built on. Needs Manim.

    class Lesson(KitScene):
        def construct(self):
            total = Fraction(3, 5) + Fraction(4, 5)
            self.confirm(total == Fraction(7, 5), "3/5 + 4/5 = 7/5")
            self.play(FadeIn(value(total, "mixed")))
            self.say("Seven fifths is one whole and two fifths.", "Siete quintos es un entero y dos quintos.")

What KitScene adds to a plain Manim scene:

- say() puts a caption at the bottom in English, Spanish or both, and holds long enough to read it.
- confirm() stops the render if the animation is about to show something untrue.
- After every step it looks at its own layout and records text that sits on other text, runs off
  the screen, or is too small to read. Published studies of models writing Manim code find these
  are the usual faults, so the kit checks for them every time.

No LaTeX is used anywhere. Fractions are drawn from plain text and a line.
"""
from __future__ import annotations

import json
import os
import re
import textwrap
from fractions import Fraction
from pathlib import Path

from manim import DOWN, RIGHT, WHITE, FadeIn, FadeOut, Line, Rectangle, Scene, Text, VGroup, config

import check_pack

# "Sans" is the name every system understands for its plain sans-serif font, which reads best from a distance.
Text.set_default(font="Sans")

SPANISH_TINT = "#FFD479"   # the Spanish line of a two-language caption
EDGE = 0.1                 # how close to the edge of the screen text may come
SMALLEST_FONT = 18         # below this, text cannot be read from the back of a room
TOUCHING = 0.05            # boxes that overlap by less than this are only touching
CAPTION_WRAP = 64          # letters on one line of a caption


class ClaimError(Exception):
    """The animation was about to show a statement that is not true."""


def texts_in(mobject):
    """Every piece of text inside a drawing, in the order it was put together."""
    return [part.original_text for part in mobject.get_family() if isinstance(part, Text)]


def frac(top, bottom, font_size=48, color=WHITE):
    """A fraction drawn the way school writes it: one number over another."""
    over = Text(str(top), font_size=font_size, color=color)
    under = Text(str(bottom), font_size=font_size, color=color)
    bar = Line(color=color).set_length(max(over.width, under.width) + 0.2)
    return VGroup(over, bar, under).arrange(DOWN, buff=0.12)


def value(number, form=None, font_size=48, color=WHITE):
    """Draw a number that code worked out, in the form asked for: "mixed", "decimal", "money", "percent"."""
    shown = check_pack.show(number if isinstance(number, str) else Fraction(number), form)
    fraction = re.fullmatch(r"(-?)(?:(\d+) )?(\d+)/(\d+)", shown)
    if not fraction:
        return Text(shown, font_size=font_size, color=color)
    sign, whole, top, bottom = fraction.groups()
    parts = [Text(sign + (whole or ""), font_size=font_size, color=color)] if sign or whole else []
    parts.append(frac(top, bottom, font_size=font_size * 0.8, color=color))
    return VGroup(*parts).arrange(RIGHT, buff=0.12)


def table(rows, font_size=36, color=WHITE):
    """A grid of boxes, such as a ratio table. Numbers are drawn by value(), so a fraction stays a fraction.

    table(...).cells[row][column] is the entry in one box, for pointing at or highlighting.
    """
    entries = [[entry if hasattr(entry, "get_center") else
                Text(entry, font_size=font_size, color=color) if isinstance(entry, str) else
                value(entry, font_size=font_size, color=color) for entry in row] for row in rows]
    widths = [max(row[column].width for row in entries) + 0.6 for column in range(len(entries[0]))]
    height = max(entry.height for row in entries for entry in row) + 0.5
    grid = VGroup()
    for row_number, row in enumerate(entries):
        across = 0
        for column, entry in enumerate(row):
            box = Rectangle(width=widths[column], height=height, color=color, stroke_width=2)
            box.move_to([across + widths[column] / 2, -row_number * height, 0])
            entry.move_to(box)
            grid.add(VGroup(box, entry))
            across += widths[column]
    grid.center()
    grid.cells = entries
    return grid


def _box(mobject):
    return mobject.get_left()[0], mobject.get_right()[0], mobject.get_bottom()[1], mobject.get_top()[1]


def _overlap(first, second):
    left, right, bottom, top = _box(first)
    other_left, other_right, other_bottom, other_top = _box(second)
    return (min(right, other_right) - max(left, other_left) > TOUCHING
            and min(top, other_top) - max(bottom, other_bottom) > TOUCHING)


def _can_be_seen(text):
    return any(part.get_fill_opacity() > 0.05 for part in text.family_members_with_points())


class KitScene(Scene):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.layout_problems = []   # what the layout check found
        self.confirmed = []         # statements that code confirmed before they were shown
        self.moments = []           # the time each caption finished, for taking still pictures
        self.caption = None
        self._already_reported = set()

    def confirm(self, statement, label):
        """Pass a comparison worked out by code, and the words for it. An untrue one stops the render."""
        if statement is not True:
            raise ClaimError(f"The animation was about to show something untrue: {label}")
        self.confirmed.append(label)

    def label(self, english, spanish, font_size=30, color=WHITE):
        """A word inside the picture, in the language of this render. Use it for every word that is not a caption."""
        language = os.environ.get("KIT_LANG", "both")
        words = {"en": english, "es": spanish, "both": f"{english} / {spanish}"}[language]
        return Text(words, font_size=font_size, color=color)

    def say(self, english, spanish, hold=None):
        """Show a caption, replacing the one before it, and wait long enough for it to be read."""
        language = os.environ.get("KIT_LANG", "both")
        lines = {"en": [(english, WHITE)], "es": [(spanish, WHITE)],
                 "both": [(english, WHITE), (spanish, SPANISH_TINT)]}[language]
        new = VGroup(*[Text(line, font_size=30, color=color)
                       for text, color in lines for line in textwrap.wrap(text.strip(), CAPTION_WRAP)])
        new.arrange(DOWN, buff=0.18)
        if new.width > config.frame_width - 1:
            new.scale_to_fit_width(config.frame_width - 1)
        new.to_edge(DOWN, buff=0.35)
        if self.caption is None:
            self.play(FadeIn(new), run_time=0.4)
        else:
            self.play(FadeOut(self.caption), FadeIn(new), run_time=0.4)
        self.caption = new
        words = max(len(english.split()), len(spanish.split()))
        self.wait(hold if hold is not None else max(2.0, words * 0.45))
        self.moments.append(round(float(self.time), 2))

    def play(self, *args, **kwargs):
        super().play(*args, **kwargs)
        self._check_layout()

    def tear_down(self):
        super().tear_down()
        self._check_layout()
        report = os.environ.get("KIT_LAYOUT_REPORT")
        if report:
            found = {"problems": self.layout_problems, "confirmed": self.confirmed, "moments": self.moments}
            Path(report).write_text(json.dumps(found, indent=1), encoding="utf-8")

    def _problem(self, kind, what):
        if (kind, tuple(what)) not in self._already_reported:
            self._already_reported.add((kind, tuple(what)))
            self.layout_problems.append({"kind": kind, "what": what, "time": round(float(self.time), 2)})

    def _check_layout(self):
        shown = []
        for top in self.mobjects:
            for part in top.get_family():
                if isinstance(part, Text) and part.family_members_with_points() and _can_be_seen(part) and part not in shown:
                    shown.append(part)
        across, up = config.frame_x_radius - EDGE, config.frame_y_radius - EDGE
        for text in shown:
            left, right, bottom, top = _box(text)
            if left < -across or right > across or bottom < -up or top > up:
                self._problem("off screen", [text.original_text])
            elif text.font_size < SMALLEST_FONT:
                self._problem("too small", [text.original_text])
        for index, first in enumerate(shown):
            for second in shown[index + 1:]:
                if _overlap(first, second):
                    self._problem("overlap", sorted([first.original_text, second.original_text]))

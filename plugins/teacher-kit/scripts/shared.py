"""What the kit's scripts share: what a grade is, every string in a table with where it is, and text made safe inside a
page's <script> element. One copy, so a pack, a plan, a page and the standards map read each of them the same way."""
from __future__ import annotations

import json
from pathlib import Path
import re

# A picture carried in a file as its bytes: data, never text to read.
DATA_IMAGE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$")
HEX_COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")
PLACE = re.compile(r"\{(given|kept)\.([a-z][a-z0-9_]*)\}")
ANSWER_PLACE = re.compile(r"\{answer\.([a-h]|[1-9][0-9]*)\}")
PACK_RULES = json.loads((Path(__file__).resolve().parent / "pack_rules.json").read_text(encoding="utf-8"))


class PackError(Exception):
    """Something in the pack file itself is wrong. at: where, as the path of the field in the file, such as
    problem[p1].hints.en, said first; none where it is the pack as a whole, or the place is not known."""

    def __init__(self, message, at=None):
        super().__init__(f"{at}: {message}" if at else message)
        self.at = at


def is_pre_k(grade):
    """Whether a grade is pre-K, content for four-year-olds: written "PK"."""
    return str(grade).strip().upper() == "PK"


def is_kindergarten(grade):
    """Whether a grade is kindergarten: written "K", as in Florida's codes (MA.K), or 0, as the reference numbers it."""
    return str(grade).strip().upper() in ("K", "0")


def is_high_school(grade):
    """Whether a grade is high school as one band: written "HS", or 912, as Florida's codes write it (MA.912). A grade
    from 9 to 12 is that grade."""
    return str(grade).strip().upper() in ("HS", "912")


def strings(value, where=""):
    """Every string in a value, with where it is, so a bad one can be named. A picture's bytes are not text."""
    if isinstance(value, str):
        if not DATA_IMAGE.match(value):
            yield where, value
    elif isinstance(value, dict):
        for key, inner in value.items():
            yield from strings(inner, f"{where}.{key}")
    elif isinstance(value, list):
        for index, inner in enumerate(value):
            yield from strings(inner, f"{where}[{index}]")


def json_safe(text):
    """JSON inside a <script> element: escape every "</" (a valid JSON escape), so nothing can close the element."""
    return text.replace("</", "<\\/").replace("<!--", "<\\u0021--")


def listed(names, last="and"):
    return f" {last} ".join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else names[0]


def whole(value, low, high):
    """Whether a value is a whole number from low to high. True and False are not numbers here."""
    return type(value) is int and low <= value <= high


def code_safe(text):
    """JavaScript inside a <script> element: only the sequences that would close or comment it are escaped.
    A blanket "</" escape would change regular expressions such as /</g."""
    return re.sub(r"</(script)", r"<\\/\1", text, flags=re.I).replace("<!--", "<\\!--")

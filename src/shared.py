"""What the kit's scripts share: what a grade is, every string in a table with where it is, and text made safe inside a
page's <script> element. One copy, so a pack, a plan, a page and the standards map read each of them the same way."""
from __future__ import annotations

import re

# A picture carried in a file as its bytes: data, never text to read.
DATA_IMAGE = re.compile(r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$")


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


def code_safe(text):
    """JavaScript inside a <script> element: only the sequences that would close or comment it are escaped.
    A blanket "</" escape would change regular expressions such as /</g."""
    return re.sub(r"</(script)", r"<\\/\1", text, flags=re.I).replace("<!--", "<\\!--")

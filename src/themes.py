"""How a worksheet looks: colours, type, the picture at the top, the strip under it, and what the levels are called.

A pack picks a theme with one line, such as  theme = "football" , or with a [theme] table that starts
from a built-in theme and changes its colours or level names:

    [theme]
    base = "classic"
    accent = "#6A3FB5"
    [theme.levels.challenge]
    en = "Boss level"
    es = "Nivel jefe"

The theme only dresses the page. The problems carry the theme's world: they are written about it.
"""
from __future__ import annotations

import math
import re
from copy import deepcopy

from check_pack import LEVELS, PackError

BODY_FONT = '"Lexend", "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif'
_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
CHANGEABLE = ("base", "accent", "accent2", "tint", "levels")


def _football_picture():
    return (
        '<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        '<g transform="rotate(-22 60 40)">'
        '<ellipse cx="60" cy="40" rx="54" ry="30" fill="#8A4119" stroke="#5B2A0E" stroke-width="2.5"/>'
        '<path d="M24 17 Q17 40 24 63 M96 17 Q103 40 96 63" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>'
        '<path d="M42 40 H78 M47 35 V45 M53.5 35 V45 M60 35 V45 M66.5 35 V45 M73 35 V45" fill="none" '
        'stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>'
        "</g></svg>"
    )


def _soccer_picture():
    """A ball: a black pentagon in the middle, lines out to the edge, and part-pentagons at the rim."""
    centre, radius = 40, 34

    def pentagon(x, y, size, turn):
        points = []
        for corner in range(5):
            angle = math.radians(turn + 72 * corner)
            points.append(f"{x + size * math.cos(angle):.1f},{y + size * math.sin(angle):.1f}")
        return " ".join(points)

    parts = [f'<circle cx="{centre}" cy="{centre}" r="{radius}" fill="#FFFFFF"/>',
             f'<polygon points="{pentagon(centre, centre, 12, -90)}" fill="#1A2328"/>']
    for corner in range(5):
        angle = math.radians(-90 + 72 * corner)
        x1, y1 = centre + 12 * math.cos(angle), centre + 12 * math.sin(angle)
        x2, y2 = centre + radius * math.cos(angle), centre + radius * math.sin(angle)
        parts.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#1A2328" stroke-width="2.2"/>')
        rim = math.radians(-90 + 72 * corner + 36)
        x, y = centre + 33 * math.cos(rim), centre + 33 * math.sin(rim)
        parts.append(f'<polygon points="{pentagon(x, y, 10, -90 + 72 * corner + 36)}" fill="#1A2328" clip-path="url(#ball)"/>')
    parts.append(f'<circle cx="{centre}" cy="{centre}" r="{radius}" fill="none" stroke="#1A2328" stroke-width="3"/>')
    return ('<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
            f'<defs><clipPath id="ball"><circle cx="{centre}" cy="{centre}" r="{radius}"/></clipPath></defs>'
            + "".join(parts) + "</svg>")


def _pencil_picture():
    return (
        '<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        '<g transform="rotate(-28 60 40)">'
        '<rect x="4" y="31" width="10" height="18" rx="3" fill="#E58C9C"/>'
        '<rect x="13" y="31" width="10" height="18" fill="#B9C3CE"/>'
        '<rect x="22" y="31" width="62" height="18" fill="#F2B93B"/>'
        '<rect x="22" y="31" width="62" height="6" fill="#F7CD6A"/>'
        '<path d="M84 31 L106 40 L84 49 Z" fill="#EBCB9C"/>'
        '<path d="M98 36.7 L106 40 L98 43.3 Z" fill="#2B3440"/>'
        "</g></svg>"
    )


def _yard_lines():
    """The middle of a football field: an end zone, the yard lines from 10 to 50 and back, an end zone."""
    marks = "".join(f"<span>{yards}</span>" for yards in (10, 20, 30, 40, 50, 40, 30, 20, 10))
    return f'<div class="strip strip-field" aria-hidden="true"><span class="end"></span>{marks}<span class="end"></span></div>'


def _pitch():
    return '<div class="strip strip-pitch" aria-hidden="true"><span class="half"></span><span class="half"></span></div>'


def _ruler():
    marks = "".join(f"<span>{number}</span>" for number in range(16))
    return f'<div class="strip strip-ruler" aria-hidden="true">{marks}</div>'


FIELD_CSS = """
.strip-field { display: grid; grid-template-columns: 1.2fr repeat(9, 1fr) 1.2fr; background: var(--field); }
.strip-field span { display: grid; place-items: center; border-left: 2px solid rgba(255,255,255,.92); color: #FFFFFF;
  font: 400 8.5pt/1 var(--display); letter-spacing: .04em;
  background-image: repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 1.5px, transparent 1.5px 20%),
                    repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 1.5px, transparent 1.5px 20%);
  background-size: 100% 4px, 100% 4px; background-position: 0 0, 0 100%; background-repeat: no-repeat; }
.strip-field .end { background: var(--accent); border-left: 0; }
.strip-field .end:last-child { border-left: 2px solid rgba(255,255,255,.92); }
.theme-football .score { background: var(--accent); color: #FFFFFF; }
.theme-football .score .box { border-color: #FFFFFF; }
"""

PITCH_CSS = """
.strip-pitch { position: relative; display: grid; grid-template-columns: 1fr 1fr; border: 2px solid #FFFFFF;
  background: repeating-linear-gradient(90deg, var(--field) 0 .45in, var(--field-alt) .45in .9in); }
.strip-pitch .half { position: relative; }
.strip-pitch .half + .half { border-left: 2px solid #FFFFFF; }
.strip-pitch .half::before { content: ""; position: absolute; top: 18%; bottom: 18%; width: .5in; border: 2px solid #FFFFFF; }
.strip-pitch .half:first-child::before { left: -2px; }
.strip-pitch .half:last-child::before { right: -2px; }
.strip-pitch::after { content: ""; position: absolute; left: 50%; top: 50%; width: .62in; height: .62in;
  border: 2px solid #FFFFFF; border-radius: 50%; transform: translate(-50%, -50%); }
"""

RULER_CSS = """
.strip-ruler { display: grid; grid-template-columns: repeat(16, 1fr); background: var(--tint); border: 1.5px solid var(--grid-strong); }
.strip-ruler span { border-left: 1.5px solid var(--grid-strong); padding: 1px 0 0 3px; font: 600 7.5pt/1 var(--body); color: var(--accent);
  background-image: repeating-linear-gradient(90deg, var(--grid-strong) 0 1px, transparent 1px 10%),
                    linear-gradient(90deg, transparent calc(50% - .75px), var(--grid-strong) calc(50% - .75px) calc(50% + .75px), transparent calc(50% + .75px));
  background-size: 100% 28%, 100% 55%; background-position: 0 100%, 0 100%; background-repeat: no-repeat; }
.strip-ruler span:first-child { border-left: 0; }
"""

THEMES = {
    "classic": {
        "name": "classic",
        "label": {"en": "Classic", "es": "Clásico"},
        "display": '"Fredoka", "Trebuchet MS", system-ui, sans-serif',
        "display_weight": 600,
        "display_tracking": "0",
        "font_query": "Fredoka:wght@500;600",
        "badge_radius": "10px",
        "palette": {"ink": "#1C2733", "muted": "#566372", "accent": "#2C64A8", "accent2": "#A4471B", "tint": "#EEF3FA",
                    "grid": "#DDE6F1", "grid-strong": "#B7C9DE", "desk": "#E3E9F0", "field": "#2C64A8", "field-alt": "#2C64A8"},
        "levels": {"practice": {"en": "Practice", "es": "Práctica"},
                   "stretch": {"en": "Stretch", "es": "Un paso más"},
                   "challenge": {"en": "Challenge", "es": "Reto"}},
        "score": {"en": "Score", "es": "Puntos"},
        "emblem": _pencil_picture(),
        "strip": _ruler(),
        "css": RULER_CSS,
    },
    "football": {
        "name": "football",
        "label": {"en": "American football", "es": "Fútbol americano"},
        "display": '"Graduate", "Rockwell", "Georgia", serif',
        "display_weight": 400,
        "display_tracking": ".01em",
        "font_query": "Graduate",
        "badge_radius": "7px",
        "palette": {"ink": "#1E2A20", "muted": "#58675A", "accent": "#2F6B33", "accent2": "#8A4119", "tint": "#EDF5EB",
                    "grid": "#DCE9D8", "grid-strong": "#AFCAA9", "desk": "#E2EBE0", "field": "#3E8E45", "field-alt": "#3E8E45"},
        "levels": {"practice": {"en": "Warm-up", "es": "Calentamiento"},
                   "stretch": {"en": "Game time", "es": "Hora del partido"},
                   "challenge": {"en": "Overtime", "es": "Tiempo extra"}},
        "score": {"en": "Score", "es": "Marcador"},
        "emblem": _football_picture(),
        "strip": _yard_lines(),
        "css": FIELD_CSS,
    },
    "soccer": {
        "name": "soccer",
        "label": {"en": "Soccer", "es": "Fútbol"},
        "display": '"Saira Condensed", "Arial Narrow", "Helvetica Neue", sans-serif',
        "display_weight": 700,
        "display_tracking": ".01em",
        "font_query": "Saira+Condensed:wght@600;700",
        "badge_radius": "50%",
        "palette": {"ink": "#1A2328", "muted": "#55636A", "accent": "#0F6E5C", "accent2": "#A03A16", "tint": "#E9F5F1",
                    "grid": "#D6EAE3", "grid-strong": "#A7D0C3", "desk": "#E0ECE8", "field": "#3F9A57", "field-alt": "#4FAA66"},
        "levels": {"practice": {"en": "Warm-up", "es": "Calentamiento"},
                   "stretch": {"en": "Second half", "es": "Segundo tiempo"},
                   "challenge": {"en": "Penalty kicks", "es": "Penales"}},
        "score": {"en": "Score", "es": "Marcador"},
        "emblem": _soccer_picture(),
        "strip": _pitch(),
        "css": PITCH_CSS,
    },
}


def resolve(spec=None):
    """Turn what a pack says about its theme into a full theme. Raise PackError for anything the kit cannot use."""
    if spec is None:
        spec = {"base": "classic"}
    elif isinstance(spec, str):
        spec = {"base": spec}
    if not isinstance(spec, dict):
        raise PackError('theme must be a name such as "football", or a [theme] table.')
    unknown = sorted(set(spec) - set(CHANGEABLE))
    if unknown:
        raise PackError(f"The theme has settings the kit does not know: {', '.join(unknown)}. It can change: {', '.join(CHANGEABLE)}.")
    base = str(spec.get("base", "classic")).strip().lower()
    if base not in THEMES:
        raise PackError(f"There is no theme {base!r}. Choose one of: {', '.join(THEMES)}.")
    theme = deepcopy(THEMES[base])
    for key in ("accent", "accent2", "tint"):
        if key in spec:
            if not isinstance(spec[key], str) or not _HEX.match(spec[key]):
                raise PackError(f"The theme's {key} must be a colour written like #2C64A8.")
            theme["palette"][key] = spec[key]
    for level, names in (spec.get("levels") or {}).items():
        if level not in LEVELS:
            raise PackError(f"The theme names a level {level!r}. The levels are: {', '.join(LEVELS)}.")
        for language, words in names.items():
            if language not in ("en", "es") or not isinstance(words, str) or not 0 < len(words) <= 30:
                raise PackError(f"Each level name needs en and es, each up to 30 letters ({level}).")
            theme["levels"][level][language] = words
    return theme


def css_variables(theme):
    """The theme as CSS custom properties, for the page's :root."""
    palette = "".join(f"--{name}: {value}; " for name, value in theme["palette"].items())
    return (f":root {{ {palette}--display: {theme['display']}; --display-weight: {theme['display_weight']}; "
            f"--display-tracking: {theme['display_tracking']}; --badge-radius: {theme['badge_radius']}; --body: {BODY_FONT}; }}")


def font_link(theme):
    return f"https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&family={theme['font_query']}&display=swap"

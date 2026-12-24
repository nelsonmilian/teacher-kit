"""Cross-client mathematical correctness table across native Rust CLI, Node WASM, and offline Chrome.

Every case carries an independently derived mathematical expectation (right, plausible wrong,
equivalent-but-wrong-form, domain-excluded, localized, structured, or malformed) and is run
through the real serialized JSON boundary across every client.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import build_page  # noqa: E402

ES_AR_NUMBERS = {
    "es": {"decimal": ",", "thousands": "."},
    "ar": {"decimal": "٫", "thousands": "٬", "digits": "٠١٢٣٤٥٦٧٨٩"},
}

LIN_DERIV = {
    "ok": True,
    "derivation": {
        "variable": "x",
        "input": ["3x + 5", "≥", "17"],
        "steps": [{"after": ["x", "≥", "4"]}],
        "shade": ["4", "right", "closed"],
    },
}

LIN_PROBLEM = {
    "answer": "x ≥ 4",
    "show_as": "math",
    "response": {"kind": "isolated", "variable": "x"},
    "math": {"operation": "isolate", "statement": "3x + 5 ≥ 17", "prompt": "tickets", "graph": True},
}

OK = {"result": {"ok": True}}

# Each tuple: (family, label, problem, typed, options, expected_grade)
TABLE = [
    # Fractions & requested forms
    ("fractions", "reduced eq unreduced", {"answer": "3/4"}, "6/8", OK, "right"),
    ("fractions", "wrong sign", {"answer": "-3/4"}, "3/4", OK, "notYet"),
    ("fractions", "zero denominator", {"answer": "0"}, "0/0", OK, "notYet"),
    ("fractions", "denominator requirement", {"answer": "9/12", "response": {"kind": "fraction", "denominator": 12}}, "3/4", OK, "denominator"),
    ("fractions", "simplify requirement", {"answer": "3/4", "response": {"kind": "fraction", "simplified": True}}, "6/8", OK, "simplify"),
    ("fractions", "mixed requirement", {"answer": "2 1/3", "response": {"kind": "mixed"}}, "7/3", OK, "mixed"),
    # F1: integer response form vs ordinary integer display
    ("fractions", "integer response accepts integer", {"answer": "2", "show_as": "integer", "response": {"kind": "integer"}}, "2", OK, "right"),
    ("fractions", "integer response rejects fraction", {"answer": "2", "show_as": "integer", "response": {"kind": "integer"}}, "14/7", OK, "integer"),
    ("fractions", "integer response rejects decimal", {"answer": "2", "show_as": "integer", "response": {"kind": "integer"}}, "2.0", OK, "integer"),
    ("fractions", "integer response rejects percent", {"answer": "2", "show_as": "integer", "response": {"kind": "integer"}}, "200%", OK, "integer"),
    ("fractions", "integer response rejects zero fraction", {"answer": "0", "show_as": "integer", "response": {"kind": "integer"}}, "0/5", OK, "integer"),
    ("fractions", "integer response rejects wrong value", {"answer": "2", "show_as": "integer", "response": {"kind": "integer"}}, "3", OK, "notYet"),
    ("fractions", "plain integer display keeps fraction equiv", {"answer": "2", "show_as": "integer"}, "14/7", OK, "right"),
    # F3: linear equation identity/contradiction EN/ES vs non-linear/inequality negative controls
    ("linear", "identity infinitely many EN", {"answer": "(-∞, ∞)", "show_as": "math", "math": {"operation": "isolate", "statement": "2(x+1)=2x+2"}}, "infinitely many", {"result": {"ok": True, "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+2"], "outcome": "all", "steps": [{"after": ["2", "=", "2"]}]}}}, "right"),
    ("linear", "identity infinitas ES", {"answer": "(-∞, ∞)", "show_as": "math", "math": {"operation": "isolate", "statement": "2(x+1)=2x+2"}}, "infinitas", {"result": {"ok": True, "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+2"], "outcome": "all", "steps": [{"after": ["2", "=", "2"]}]}}}, "right"),
    ("linear", "identity todo numero real ES", {"answer": "(-∞, ∞)", "show_as": "math", "math": {"operation": "isolate", "statement": "2(x+1)=2x+2"}}, "todo número real", {"result": {"ok": True, "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+2"], "outcome": "all", "steps": [{"after": ["2", "=", "2"]}]}}}, "right"),
    ("linear", "contradiction ninguna ES", {"answer": "∅", "show_as": "math", "math": {"operation": "isolate", "statement": "2(x+1)=2x+3"}}, "ninguna", {"result": {"ok": True, "derivation": {"variable": "x", "input": ["2(x+1)", "=", "2x+3"], "outcome": "empty", "steps": [{"after": ["2", "=", "3"]}]}}}, "right"),
    ("linear", "quadratic all reals rejects infinitely many", {"answer": "all real numbers", "show_as": "math"}, "infinitely many", {"result": {"ok": True, "worked": {"kind": "region", "value": {"letter": "x", "pieces": [{"low": None, "high": None, "low_in": False, "high_in": False}]}}}}, "notYet"),
    ("linear", "general interval rejects infinitas", {"answer": "(-∞, ∞)", "show_as": "math"}, "infinitas", OK, "notYet"),
    ("linear", "linear inequality rejects infinitely many", {"answer": "(-∞, ∞)", "show_as": "math", "math": {"operation": "isolate", "statement": "2x+1<2x+3"}}, "infinitely many", {"result": {"ok": True, "derivation": {"variable": "x", "input": ["2x+1", "<", "2x+3"], "outcome": "all", "steps": [{"after": ["1", "<", "3"]}]}}}, "notYet"),
    # Signs & radicals
    ("radicals", "sqrt(x^2) unrestricted", {"answer": "|x|", "show_as": "math"}, "sqrt(x^2)", OK, "right"),
    ("radicals", "sqrt(x^2) fails negative x", {"answer": "x", "show_as": "math"}, "sqrt(x^2)", OK, "notYet"),
    ("radicals", "sqrt(x^2) positive x", {"answer": "x", "show_as": "math", "letters": {"x": "positive"}}, "sqrt(x^2)", OK, "right"),
    ("radicals", "strict unsimplified rejected", {"answer": "3√2", "show_as": "math"}, "√18", OK, "notYet"),
    ("radicals", "anyForm unsimplified accepted", {"answer": "3√2", "show_as": "math"}, "√18", {"result": {"ok": True, "anyForm": True}}, "right"),
    ("radicals", "decimal approx rejected", {"answer": "3√2", "show_as": "math"}, "4.24264", {"result": {"ok": True, "anyForm": True}}, "notYet"),
    # Units, decimals, rounding boundaries
    ("units", "es centimeters", {"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 centímetros", {"language": "es", "result": {"ok": True}}, "right"),
    ("units", "wrong dimension sq cm", {"answer": "18", "unit": {"en": "cm", "es": "cm"}}, "18 sq cm", {"language": "en", "result": {"ok": True}}, "notYet"),
    ("units", "money requires dollar sign", {"answer": "$12.50", "response": {"kind": "money"}}, "12.50", OK, "money"),
    ("units", "debt accepts dollars", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 dollars", OK, "right"),
    ("units", "debt accepts USD", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 USD", OK, "right"),
    ("units", "debt accepts dollar sign", {"answer": "-50", "unit": {"en": "dollars"}}, "-$50", OK, "right"),
    ("units", "debt rejects doubled sign and word", {"answer": "-50", "unit": {"en": "dollars"}}, "-$50 dollars", OK, "notYet"),
    ("units", "debt rejects doubled word", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 dollars dollars", OK, "notYet"),
    ("units", "debt rejects cents", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 cents", OK, "notYet"),
    ("units", "debt rejects euros", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 euros", OK, "notYet"),
    ("units", "debt rejects ft", {"answer": "-50", "unit": {"en": "dollars"}}, "-50 ft", OK, "notYet"),
    ("units", "warmer accepts spaced celsius", {"answer": "-4", "unit": {"en": "°C"}}, "-4 °C", OK, "right"),
    ("units", "warmer accepts compact celsius", {"answer": "-4", "unit": {"en": "°C"}}, "-4°C", OK, "right"),
    ("units", "warmer accepts bare C", {"answer": "-4", "unit": {"en": "°C"}}, "-4 C", OK, "right"),
    ("units", "warmer accepts degrees", {"answer": "-4", "unit": {"en": "°C"}}, "-4 degrees", OK, "right"),
    ("units", "warmer rejects fahrenheit symbol", {"answer": "-4", "unit": {"en": "°C"}}, "-4 °F", OK, "notYet"),
    ("units", "warmer rejects fahrenheit letter", {"answer": "-4", "unit": {"en": "°C"}}, "-4 F", OK, "notYet"),
    ("units", "warmer rejects kelvin", {"answer": "-4", "unit": {"en": "°C"}}, "-4 K", OK, "notYet"),
    ("units", "warmer rejects doubled degree celsius", {"answer": "-4", "unit": {"en": "°C"}}, "-4° °C", OK, "notYet"),
    ("units", "warmer rejects repeated celsius", {"answer": "-4", "unit": {"en": "°C"}}, "-4 °C °C", OK, "notYet"),
    ("units", "warmer rejects doubled degree word", {"answer": "-4", "unit": {"en": "°C"}}, "-4° degrees", OK, "notYet"),
    ("units", "angle accepts degrees", {"answer": "90", "unit": {"en": "degrees"}}, "90 degrees", OK, "right"),
    ("units", "angle accepts degree symbol", {"answer": "90", "unit": {"en": "degrees"}}, "90°", OK, "right"),
    ("units", "angle rejects celsius", {"answer": "90", "unit": {"en": "degrees"}}, "90 °C", OK, "notYet"),
    ("units", "angle rejects doubled degree word", {"answer": "90", "unit": {"en": "degrees"}}, "90° degrees", OK, "notYet"),
    ("units", "cups keeps c", {"answer": "3", "unit": {"en": "cups"}}, "3 c", OK, "right"),
    ("units", "cups rejects celsius", {"answer": "3", "unit": {"en": "cups"}}, "3 °C", OK, "notYet"),
    ("units", "money with unit accepts signed", {"answer": "$12.50", "unit": {"en": "dollars"}, "response": {"kind": "money"}}, "$12.50", OK, "right"),
    ("units", "money with unit demands sign", {"answer": "$12.50", "unit": {"en": "dollars"}, "response": {"kind": "money"}}, "12.50 dollars", OK, "money"),
    ("units", "money with unit rejects doubled", {"answer": "$12.50", "unit": {"en": "dollars"}, "response": {"kind": "money"}}, "$12.50 dollars", OK, "notYet"),
    ("units", "no unit does not strip dollars", {"answer": "-50"}, "-50 dollars", OK, "notYet"),
    ("units", "es decimal with declared unit", {"answer": "-50.5", "unit": {"es": "dólares"}}, "-50,5 dólares", {"language": "es", "sourceLanguage": "en", "numbers": ES_AR_NUMBERS, "result": {"ok": True}}, "right"),
    # Additional B2 evidence: exact declared suffix, acre, pi measure, generic units, SI case sensitivity, unchanged list/ratio
    ("units", "count noun exact suffix", {"answer": "15", "unit": {"en": "apples"}}, "15 apples", OK, "right"),
    ("units", "count noun rejects wrong noun", {"answer": "15", "unit": {"en": "apples"}}, "15 pencils", OK, "notYet"),
    ("units", "count noun rejects doubled", {"answer": "15", "unit": {"en": "apples"}}, "15 apples apples", OK, "notYet"),
    ("units", "count noun rejects currency", {"answer": "15", "unit": {"en": "apples"}}, "$15 apples", OK, "notYet"),
    ("units", "rate exact suffix", {"answer": "9", "unit": {"en": "dollars per hour"}}, "9 dollars per hour", OK, "right"),
    ("units", "rate rejects currency prefix", {"answer": "9", "unit": {"en": "dollars per hour"}}, "$9 dollars per hour", OK, "notYet"),
    ("units", "rate rejects partial suffix", {"answer": "9", "unit": {"en": "dollars per hour"}}, "9 dollars", OK, "notYet"),
    ("units", "scale exact suffix", {"answer": "145", "unit": {"en": "thousand dollars"}}, "145 thousand dollars", OK, "right"),
    ("units", "scale rejects bare dollars", {"answer": "145", "unit": {"en": "thousand dollars"}}, "145 dollars", OK, "notYet"),
    ("units", "scale rejects currency prefix", {"answer": "145", "unit": {"en": "thousand dollars"}}, "$145 thousand dollars", OK, "notYet"),
    ("units", "price keeps explicit currency", {"answer": "$1.50", "show_as": "money", "response": {"kind": "money"}, "unit": {"en": "per pound"}}, "$1.50 per pound", OK, "right"),
    ("units", "price without sign asks money", {"answer": "$1.50", "show_as": "money", "response": {"kind": "money"}, "unit": {"en": "per pound"}}, "1.50 per pound", OK, "money"),
    ("units", "price rejects euro", {"answer": "$1.50", "show_as": "money", "response": {"kind": "money"}, "unit": {"en": "per pound"}}, "€1.50 per pound", OK, "notYet"),
    ("units", "price rejects double dollar", {"answer": "$1.50", "show_as": "money", "response": {"kind": "money"}, "unit": {"en": "per pound"}}, "$$1.50 per pound", OK, "notYet"),
    ("units", "acre accepts exact", {"answer": "1/6", "unit": {"en": "acre"}}, "1/6 acre", OK, "right"),
    ("units", "acre accepts plural", {"answer": "1/6", "unit": {"en": "acre"}}, "1/6 acres", OK, "right"),
    ("units", "acre accepts abbrev", {"answer": "1/6", "unit": {"en": "acre"}}, "1/6 ac", OK, "right"),
    ("units", "acre rejects sq m", {"answer": "1/6", "unit": {"en": "acre"}}, "1/6 sq m", OK, "notYet"),
    ("units", "pi measure accepts latex pi", {"answer": r"12\pi", "show_as": "math", "unit": {"en": "sq in"}}, r"12\pi sq in", OK, "right"),
    ("units", "pi measure rejects wrong unit", {"answer": r"12\pi", "show_as": "math", "unit": {"en": "sq in"}}, r"12\pi sq cm", OK, "notYet"),
    ("units", "generic sq units alias", {"answer": "15", "unit": {"en": "square units"}}, "15 sq units", OK, "right"),
    ("units", "generic units superscript", {"answer": "15", "unit": {"en": "square units"}}, "15 units²", OK, "right"),
    ("units", "generic sq units rejects linear", {"answer": "15", "unit": {"en": "square units"}}, "15 units", OK, "notYet"),
    ("units", "case mL accepts mL", {"answer": "425", "unit": {"en": "mL"}}, "425 mL", OK, "right"),
    ("units", "case mL accepts ml", {"answer": "425", "unit": {"en": "mL"}}, "425 ml", OK, "right"),
    ("units", "case mL rejects ML", {"answer": "425", "unit": {"en": "mL"}}, "425 ML", OK, "notYet"),
    ("units", "case L accepts L and l", {"answer": "45.42", "unit": {"en": "L"}}, "45.42 l", OK, "right"),
    ("units", "case m accepts m", {"answer": "46", "unit": {"en": "m"}}, "46 m", OK, "right"),
    ("units", "case m rejects M", {"answer": "46", "unit": {"en": "m"}}, "46 M", OK, "notYet"),
    ("units", "case m rejects mm", {"answer": "46", "unit": {"en": "m"}}, "46 mm", OK, "notYet"),
    ("units", "case g accepts Grams", {"answer": "3250", "unit": {"en": "g"}}, "3250 Grams", OK, "right"),
    ("units", "case g rejects G", {"answer": "3250", "unit": {"en": "g"}}, "3250 G", OK, "notYet"),
    ("units", "case h accepts Hours", {"answer": "4 5/12", "unit": {"en": "h"}}, "4 5/12 Hours", OK, "right"),
    ("units", "case h rejects H", {"answer": "4 5/12", "unit": {"en": "h"}}, "4 5/12 H", OK, "notYet"),
    ("units", "case d rejects D", {"answer": "5", "unit": {"en": "d"}}, "5 D", OK, "notYet"),
    ("units", "repeated ft rejected", {"answer": "92", "unit": {"en": "ft"}}, "92 ft ft", OK, "notYet"),
    ("units", "case C rejects lowercase °c", {"answer": "-4", "unit": {"en": "°C"}}, "-4 °c", OK, "notYet"),
    ("units", "case C rejects lowercase c", {"answer": "-4", "unit": {"en": "°C"}}, "-4 c", OK, "notYet"),
    ("units", "case cups rejects uppercase C", {"answer": "3", "unit": {"en": "cups"}}, "3 C", OK, "notYet"),
    ("units", "case K rejects lowercase k", {"answer": "300", "unit": {"en": "K"}}, "300 k", OK, "notYet"),
    ("units", "list keeps bare contract", {"answer": "5, 8, 11", "unit": {"en": "cubes"}}, "5, 8, 11 cubes", OK, "notYet"),
    ("units", "ratio keeps bare contract", {"answer": "3:2", "show_as": "text", "unit": {"en": "miles to hours"}}, "3:2 miles to hours", OK, "notYet"),
    ("decimals", "within lower endpoint", {"answer": "3.14", "within": "0.01"}, "3.13", OK, "right"),
    ("decimals", "within upper endpoint", {"answer": "3.14", "within": "0.01"}, "3.15", OK, "right"),
    ("decimals", "within outside upper", {"answer": "3.14", "within": "0.01"}, "3.1501", OK, "notYet"),
    ("decimals", "scientific wrong form", {"answer": "4.5 × 10^-3", "show_as": "math", "response": {"kind": "scientific", "figures": 2}}, "0.0045", OK, "scientific"),
    # Inequalities, sets, intervals
    ("inequalities", "flipped equivalent", {"answer": "1/x > 2", "show_as": "math"}, "-1/x < -2", OK, "right"),
    ("inequalities", "clearing variable denom rejected", {"answer": "1/x > 2", "show_as": "math"}, "1 > 2x", OK, "notYet"),
    ("inequalities", "extra hole rejected", {"answer": "1/x > 2", "show_as": "math"}, "1/x > 2 + 0/(x - 1)", OK, "notYet"),
    ("sets", "plus-minus shorthand", {"answer": "-5, 5", "response": {"kind": "set"}}, "±5", OK, "right"),
    ("sets", "duplicate element rejected", {"answer": "-5, 5", "response": {"kind": "set"}}, "5, 5", OK, "notYet"),
    ("intervals", "interval equals union ineq", {"answer": "x < -2 or x ≥ 3", "show_as": "math"}, "(-∞, -2) ∪ [3, ∞)", OK, "right"),
    ("intervals", "endpoint openness mismatch", {"answer": "x < -2 or x ≥ 3", "show_as": "math"}, "(-∞, -2] ∪ [3, ∞)", OK, "notYet"),
    ("intervals", "variable mismatch rejected", {"answer": "x > 3", "show_as": "math"}, "y > 3", {"result": {"ok": True, "region": True}}, "notYet"),
    # Algebra, holes, requested forms, complex factors
    ("algebra", "x+x+2 equals 2(x+1)", {"answer": "2(x + 1)", "show_as": "math"}, "x + x + 2", OK, "right"),
    ("algebra", "hole at x=0 rejected", {"answer": "2x + 2", "show_as": "math"}, "(2x^2 + 2x)/x", OK, "notYet"),
    ("algebra", "hole at x=1 rejected", {"answer": "x + 1", "show_as": "math"}, "(x^2 - 1)/(x - 1)", OK, "notYet"),
    ("algebra", "expanded rejects factored", {"answer": "x^2 + 2x + 1", "show_as": "math", "response": {"kind": "expanded"}}, "(x + 1)^2", OK, "expanded"),
    ("algebra", "factored rejects expanded", {"answer": "(x + 1)(x - 3)", "show_as": "math", "response": {"kind": "factored"}}, "x^2 - 2x - 3", OK, "factored"),
    ("algebra", "complex irrational factors ok", {"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}, "(x-i√2)(x+i√2)", OK, "right"),
    ("algebra", "complex irrational expanded form", {"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}, "x^2+2", OK, "factored"),
    ("algebra", "complex irrational wrong square", {"answer": "(x+i√2)(x-i√2)", "show_as": "math", "response": {"kind": "factored"}}, "(x+i√2)^2", OK, "notYet"),
    # Isolated linear subchecks
    ("isolated", "unisolated feedback", LIN_PROBLEM, "3x + 5 ≥ 17", {"result": LIN_DERIV}, "isolated"),
    ("isolated", "model feedback", LIN_PROBLEM, "x ≥ 4", {"result": LIN_DERIV, "model": "x ≥ 4"}, "model"),
    ("isolated", "meaning feedback", LIN_PROBLEM, "x ≥ 4", {"result": LIN_DERIV, "model": "3x + 5 ≥ 17", "meaning": "wrong"}, "meaning"),
    ("isolated", "graph feedback", LIN_PROBLEM, "x ≥ 4", {"result": LIN_DERIV, "model": "3x + 5 ≥ 17", "meaning": "price", "shade": ["4", "right", "open"]}, "graph"),
    ("isolated", "all subchecks right", LIN_PROBLEM, "4 ≤ x", {"result": LIN_DERIV, "model": "17 ≤ 5 + 3x", "meaning": "price", "shade": ["4", "right", "closed"]}, "right"),
    # Localization
    ("locale", "es decimal comma", {"answer": "1250.5"}, "1.250,5", {"language": "es", "sourceLanguage": "en", "numbers": ES_AR_NUMBERS, "result": {"ok": True}}, "right"),
    ("locale", "ar eastern digits", {"answer": "1250.5"}, "١٬٢٥٠٫٥", {"language": "ar", "sourceLanguage": "en", "numbers": ES_AR_NUMBERS, "result": {"ok": True}}, "right"),
    # Structured & malformed
    ("structured", "vertex accepts shifted", {"answer": "2(x - 3)^2 + 1", "show_as": "math"}, "1 + 2(x - 3)^2", {"result": {"ok": True, "structure": "vertex"}}, "right"),
    ("structured", "vertex rejects expanded", {"answer": "2(x - 3)^2 + 1", "show_as": "math"}, "2x^2 - 12x + 19", {"result": {"ok": True, "structure": "vertex"}}, "notYet"),
    ("structured", "standard rejects wrong order", {"answer": "x^2 + 3x - 2", "show_as": "math"}, "3x + x^2 - 2", {"result": {"ok": True, "structure": "standard"}}, "notYet"),
    ("structured", "inverse label ok", {"answer": "f^{-1}(x) = (x - 3)/2", "show_as": "math"}, "f⁻¹(x) = x/2 - 3/2", OK, "right"),
    ("malformed", "open returns null", {"answer": "4", "open": True}, "4", OK, None),
    ("malformed", "oversized returns notYet", {"answer": "1"}, "1" * 5000, OK, "notYet"),
    ("malformed", "unbalanced parens notYet", {"answer": "2x+2", "show_as": "math"}, "2((x+1)", OK, "notYet"),
    # Equation form (opt-in response.kind = "equation") vs ordinary equation equivalence
    ("equation", "product rows accepts 6n=24", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "6n=24", OK, "right"),
    ("equation", "product rows accepts n*6=24", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "n*6=24", OK, "right"),
    ("equation", "product rows accepts 6 × n = 24", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "6 × n = 24", OK, "right"),
    ("equation", "product rows accepts 24=6n", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "24=6n", OK, "right"),
    ("equation", "product rows rejects n=4", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "n=4", OK, "equation"),
    ("equation", "product rows rejects n=24/6", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "n=24/6", OK, "equation"),
    ("equation", "product rows rejects 12n=48", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "12n=48", OK, "equation"),
    ("equation", "product rows rejects 6n-24=0", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "6n-24=0", OK, "equation"),
    ("equation", "product rows rejects bare 4", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "4", OK, "notYet"),
    ("equation", "product rows rejects 24n=6", {"answer": "6n = 24", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "24n=6", OK, "notYet"),
    ("equation", "product boxes left accepts 5n=30", {"answer": "5n = 30", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n", "side": "left"}}, "5n=30", OK, "right"),
    ("equation", "product boxes left rejects 30=5n", {"answer": "5n = 30", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n", "side": "left"}}, "30=5n", OK, "equation"),
    ("equation", "product bags accepts 36=12n", {"answer": "12n = 36", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "36=12n", OK, "right"),
    ("equation", "product bags rejects n=3", {"answer": "12n = 36", "show_as": "math", "response": {"kind": "equation", "form": "product", "variable": "n"}}, "n=3", OK, "equation"),
    ("equation", "ordinary eq keeps n=4 right", {"answer": "6n = 24", "show_as": "math"}, "n=4", OK, "right"),
    ("equation", "ordinary eq keeps 12n=48 right", {"answer": "6n = 24", "show_as": "math"}, "12n=48", OK, "right"),
    # S5: opt-in slope_intercept and proportional forms (MA.8.AR.3.3 & MA.7.AR.4.4)
    ("equation", "si table accepts y=2x+3", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = 2x + 3", OK, "right"),
    ("equation", "si table accepts y=3+2x", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = 3 + 2x", OK, "right"),
    ("equation", "si table rejects 2x-y=-3", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "2x - y = -3", OK, "equation"),
    ("equation", "si table rejects y=2(x+1.5)", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = 2(x + 1.5)", OK, "equation"),
    ("equation", "si table rejects y=2x+6/2", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = 2x + 6/2", OK, "equation"),
    ("equation", "si gym rejects 15x-y=-20", {"answer": "y = 15x + 20", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "15x - y = -20", OK, "equation"),
    ("equation", "si swap rejects 3x+y=4", {"answer": "y = -3x + 4", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "3x + y = 4", OK, "equation"),
    ("equation", "si negative left rejects 3x-y=2", {"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}}, "3x - y = 2", OK, "equation"),
    ("equation", "si negative left rejects 3x-2=y", {"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}}, "3x - 2 = y", OK, "equation"),
    ("equation", "prop table-eq accepts y=7x", {"answer": "y = 7x", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "y"}}, "y = 7x", OK, "right"),
    ("equation", "prop table-eq rejects x=y/7", {"answer": "y = 7x", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "y"}}, "x = y/7", OK, "equation"),
    ("equation", "prop table-eq rejects y=7x+0", {"answer": "y = 7x", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "y"}}, "y = 7x + 0", OK, "equation"),
    ("equation", "prop swap accepts h=e/8", {"answer": r"h = \frac{1}{8}e", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "h"}}, "h = e/8", OK, "right"),
    ("equation", "prop swap accepts h=0.125e", {"answer": r"h = \frac{1}{8}e", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "h"}}, "h = 0.125e", OK, "right"),
    ("equation", "prop swap rejects e=8h", {"answer": r"h = \frac{1}{8}e", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "h"}}, "e = 8h", OK, "equation"),
    ("equation", "prop swap rejects h=(2/16)e", {"answer": r"h = \frac{1}{8}e", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "h"}}, "h = (2/16)e", OK, "equation"),
    ("equation", "prop printer rejects m=p/12", {"answer": "p = 12m", "show_as": "math", "response": {"kind": "equation", "form": "proportional", "variable": "p"}}, "m = p/12", OK, "equation"),
    ("equation", "ordinary si keeps 2x-y=-3 right", {"answer": "y = 2x + 3", "show_as": "math"}, "2x - y = -3", OK, "right"),
    ("equation", "ordinary prop keeps x=y/7 right", {"answer": "y = 7x", "show_as": "math"}, "x = y/7", OK, "right"),
    # S5 F1: undistributed group negation rejected regardless of ordering
    ("equation", "si table rejects -(-3-2x)", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = -(-3 - 2x)", OK, "equation"),
    ("equation", "si table rejects -(-2x-3)", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = -(-2x - 3)", OK, "equation"),
    ("equation", "si swap rejects -(3x-4)", {"answer": "y = -3x + 4", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = -(3x - 4)", OK, "equation"),
    ("equation", "si negative rejects -(2-3x)", {"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y", "side": "left"}}, "y = -(2 - 3x)", OK, "equation"),
    ("equation", "si keeps harmless parens", {"answer": "y = 2x + 3", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = (2x + 3)", OK, "right"),
    ("equation", "si keeps signed constant", {"answer": "y = 3x - 2", "show_as": "math", "response": {"kind": "equation", "form": "slope_intercept", "variable": "y"}}, "y = 3x + (-2)", OK, "right"),
    ("equation", "ordinary si keeps -(3x-4) right", {"answer": "y = -3x + 4", "show_as": "math"}, "y = -(3x - 4)", OK, "right"),
    # S4: MA.8.AR.1.1 expanded monomial & structured-blank controls; MA.6.NSO.1.2 dive no-units control
    ("algebra", "ar11 power-product right", {"answer": "27x^6", "show_as": "math", "response": {"kind": "expanded"}}, "27x^6", OK, "right"),
    ("algebra", "ar11 power-product copy rejected", {"answer": "27x^6", "show_as": "math", "response": {"kind": "expanded"}}, "(3x^2)^3", OK, "expanded"),
    ("algebra", "ar11 power-product unexpanded rejected", {"answer": "27x^6", "show_as": "math", "response": {"kind": "expanded"}}, "3^3 x^6", OK, "expanded"),
    ("algebra", "ar11 power-product wrong", {"answer": "27x^6", "show_as": "math", "response": {"kind": "expanded"}}, "27x^5", OK, "notYet"),
    ("algebra", "ar11 multivar blank right", {"answer": "27, 9, -6"}, "27, 9, -6", OK, "right"),
    ("algebra", "ar11 multivar copy rejected", {"answer": "27, 9, -6"}, "(3x^3y^{-2})^3", OK, "notYet"),
    ("algebra", "ar11 multivar wrong sign", {"answer": "27, 9, -6"}, "27, 9, 6", OK, "notYet"),
    ("decimals", "dive no-units right", {"answer": "10, -8"}, "10, -8", OK, "right"),
    ("decimals", "dive unit-bearing rejected", {"answer": "10, -8"}, "10 ft, -8 ft", OK, "notYet"),
    # Blocker B: plain fraction equivalence preserved, division operator refused, explicit simplified rule enforced
    ("fractions", "plain whole 5/5 for 1", {"answer": "1"}, "5/5", OK, "right"),
    ("fractions", "plain whole 24/4 for 6", {"answer": "6"}, "24/4", OK, "right"),
    ("fractions", "plain whole 36/3 for 12", {"answer": "12"}, "36/3", OK, "right"),
    ("fractions", "plain whole -2/1 for -2", {"answer": "-2"}, "-2/1", OK, "right"),
    ("fractions", "plain whole 2/1 for 2", {"answer": "2"}, "2/1", OK, "right"),
    ("fractions", "plain whole 96/2 for 48", {"answer": "48"}, "96/2", OK, "right"),
    ("fractions", "plain whole 96/2 cm for 48 cm", {"answer": "48", "unit": {"en": "cm"}}, "96/2 cm", OK, "right"),
    ("fractions", "plain whole 0/5 for 0", {"answer": "0"}, "0/5", OK, "right"),
    ("fractions", "plain whole x = 96/2", {"answer": "48", "text": {"en": "What is x?"}}, "x = 96/2", OK, "right"),
    ("fractions", "labelled x=4 accepts 8/2", {"answer": "x = 4", "show_as": "math"}, "8/2", {"result": {"ok": True, "worked": {"kind": "comparison", "value": {"left": {"x": "1"}, "op": "=", "right": {"": "4"}}}}}, "right"),
    ("fractions", "labelled x=4 accepts latex 8/2", {"answer": "x = 4", "show_as": "math"}, r"\frac{8}{2}", {"result": {"ok": True, "worked": {"kind": "comparison", "value": {"left": {"x": "1"}, "op": "=", "right": {"": "4"}}}}}, "right"),
    ("fractions", "labelled x=4 rejects 8 div 2", {"answer": "x = 4", "show_as": "math"}, "8 ÷ 2", {"result": {"ok": True, "worked": {"kind": "comparison", "value": {"left": {"x": "1"}, "op": "=", "right": {"": "4"}}}}}, "notYet"),
    ("fractions", "div operator 96÷2 refused", {"answer": "48"}, "96÷2", OK, "notYet"),
    ("fractions", "latex div 96\\div 2 refused", {"answer": "48"}, r"96 \div 2", OK, "notYet"),
    ("fractions", "div operator 10÷8 refused", {"answer": "5/4"}, "10÷8", OK, "notYet"),
    ("fractions", "div operator x = 96 ÷ 2 refused", {"answer": "48", "text": {"en": "What is x?"}}, "x = 96 ÷ 2", OK, "notYet"),
    ("fractions", "need not be lowest accepts 10/8", {"answer": "5/4", "text": {"en": "Write a fraction equal to 5/4 (need not be in lowest terms)."}}, "10/8", OK, "right"),
    ("fractions", "MA.6.AR.3.4 simplified accepts 8/77", {"answer": "8/77", "show_as": "fraction", "response": {"kind": "fraction", "simplified": True}}, "8/77", OK, "right"),
    ("fractions", "MA.6.AR.3.4 simplified accepts latex 8/77", {"answer": "8/77", "show_as": "fraction", "response": {"kind": "fraction", "simplified": True}}, r"\frac{8}{77}", OK, "right"),
    ("fractions", "MA.6.AR.3.4 simplified rejects 32/308", {"answer": "8/77", "show_as": "fraction", "response": {"kind": "fraction", "simplified": True}}, "32/308", OK, "simplify"),
    # G6: opt-in point_slope and center_radius equation forms vs default mathematical equivalence
    ("equation", "point_slope exact match", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "y - 2 = 3(x - 1)", OK, "right"),
    ("equation", "point_slope side reversal", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "3(x - 1) = y - 2", OK, "right"),
    ("equation", "point_slope compact spacing", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "y-2=3(x-1)", OK, "right"),
    ("equation", "point_slope wrong point misses form", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "y - 5 = 3(x - 2)", OK, "equation"),
    ("equation", "point_slope slope_intercept misses form", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "y = 3x - 1", OK, "equation"),
    ("equation", "point_slope standard misses form", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "3x - y = 1", OK, "equation"),
    ("equation", "point_slope wrong line notYet", {"answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}}, "y - 1 = 3(x - 2)", OK, "notYet"),
    ("equation", "point_slope default keeps other point", {"answer": "y - 2 = 3(x - 1)", "show_as": "math"}, "y - 5 = 3(x - 2)", OK, "right"),
    ("equation", "point_slope default keeps slope_intercept", {"answer": "y - 2 = 3(x - 1)", "show_as": "math"}, "y = 3x - 1", OK, "right"),
    ("equation", "center_radius exact match", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "(x - 2)^2 + (y + 3)^2 = 25", OK, "right"),
    ("equation", "center_radius commuted terms", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "(y + 3)^2 + (x - 2)^2 = 25", OK, "right"),
    ("equation", "center_radius side reversal", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "25 = (x - 2)^2 + (y + 3)^2", OK, "right"),
    ("equation", "center_radius 5^2 rhs", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "(x - 2)^2 + (y + 3)^2 = 5^2", OK, "right"),
    ("equation", "center_radius general misses form", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "x^2 + y^2 - 4x + 6y - 12 = 0", OK, "equation"),
    ("equation", "center_radius scaled misses form", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "2(x - 2)^2 + 2(y + 3)^2 = 50", OK, "equation"),
    ("equation", "center_radius wrong center notYet", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "(x + 2)^2 + (y - 3)^2 = 25", OK, "notYet"),
    ("equation", "center_radius wrong radius notYet", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}}, "(x - 2)^2 + (y + 3)^2 = 5", OK, "notYet"),
    ("equation", "center_radius default keeps general form", {"answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math"}, "x^2 + y^2 - 4x + 6y - 12 = 0", OK, "right"),
]


def _grade_via_node_wasm(payloads: list[dict]) -> list[str | None]:
    script = r"""
const fs = require("node:fs");
const Grader = require("./web/grader.js");
const items = JSON.parse(fs.readFileSync(0, "utf8"));
const out = items.map(item => Grader.gradeTyped(item.problem, item.typed, item.options));
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(["node", "-e", script], input=json.dumps(payloads), cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_per_family_correctness_table_matches_across_native_cli_and_node_wasm(engine_cli):
    binary = engine_cli
    payloads = [{"problem": p, "typed": t, "options": o} for _, _, p, t, o, _ in TABLE]
    wasm_grades = _grade_via_node_wasm(payloads)
    assert len(wasm_grades) == len(TABLE)
    for idx, (family, label, problem, typed, options, expected) in enumerate(TABLE):
        done = subprocess.run(
            [str(binary), "grade", "-"],
            input=json.dumps({"problem": problem, "typed": typed, "options": options}),
            cwd=ROOT,
            text=True,
            capture_output=True,
        )
        assert done.returncode == 0, f"[{family}:{label}] CLI error: {done.stderr}"
        cli_grade = json.loads(done.stdout)["grade"]
        assert cli_grade == expected, f"[{family}:{label}] CLI got {cli_grade!r}, expected {expected!r}"
        assert wasm_grades[idx] == expected, f"[{family}:{label}] WASM got {wasm_grades[idx]!r}, expected {expected!r}"
        assert cli_grade == wasm_grades[idx], f"[{family}:{label}] CLI vs WASM divergence"


def test_real_dsl_serialized_reports_grade_structured_families_consistently():
    """Run real DSL expressions through math_engine.wasm -> reportToKitResults -> web/grader.js."""
    cases = [
        ("divided", "P(1, 0, -1, -1).dividedBy(P(1, -2))", r"x^2 + 2x + 3 + \frac{5}{x - 2}",
         "x^2 + 2x + 3 R 5", "x^2 + 2x + 4 R 5"),
        ("sigma", 'Sigma(P("k^2"), "k", 1, 5)', r"\sum_{k=1}^{5} k^2",
         r"\sum_{j=1}^{5} j^2", r"\sum_{k=1}^{4} k^2"),
        ("integral", 'Integral(P("x^2"), "x", 0, 1)', r"\int_{0}^{1} x^2 dx",
         r"\int_{0}^{1} t^2 dt", r"\int_{0}^{2} x^2 dx"),
        ("primitive", 'P("2x").integral()', "x^2 + C",
         "x^2 + K", "x^2"),
        ("matrix", "Matrix([[1, 2], [3, 4]]).transpose()", r"\begin{bmatrix} 1 & 3 \\ 2 & 4 \end{bmatrix}",
         "[[1, 3], [2, 4]]", "[[1, 2], [3, 4]]"),
        ("clock", 'Time("11:35 a.m.").add(95)', "1:10 p.m.", "1:10 PM", "1:10 a.m."),
        ("ratio", "Ratio(12, 20).simplest()", "3:5", "3 to 5", "6:10"),
        ("periodic", "asin.all(F(1, 2))", r"\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k",
         "pi/6 + 2*pi*n, 5*pi/6 + 2*pi*n", "pi/6 + pi*k"),
    ]
    script = r"""
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "./src/math_engine.mjs";
const Grader = createRequire(import.meta.url)("./web/grader.js");
const wasm = await loadMathEngineWasm();
const cases = JSON.parse(readFileSync(0, "utf8"));
const out = cases.map(([name, dsl, answer, rightAlt, wrong]) => {
  const item = {id: name, form: "direct", text: {en: "Compute"}, answer, check: dsl, show_as: name === "clock" || name === "ratio" ? "text" : "math"};
  const report = wasm.checkPackJson({checker: "dsl", langs: ["en"], problem: [item]});
  const result = JSON.parse(JSON.stringify(reportToKitResults(report)[0]));
  return {
    name,
    ok: result.ok,
    keyGrade: Grader.gradeTyped(item, answer, {language: "en", sourceLanguage: "en", result}),
    altGrade: Grader.gradeTyped(item, rightAlt, {language: "en", sourceLanguage: "en", result}),
    wrongGrade: Grader.gradeTyped(item, wrong, {language: "en", sourceLanguage: "en", result}),
  };
});
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(cases), cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0, done.stderr
    for row in json.loads(done.stdout):
        assert row["ok"] is True, row
        assert row["keyGrade"] == "right", row
        assert row["altGrade"] == "right", row
        assert row["wrongGrade"] == "notYet", row


def test_real_dsl_contract_check_and_domain_control_reports():
    """Real engine reports (math_engine.wasm -> reportToKitResults -> web/grader.js) preserve
    mathematical equivalence without `response`, enforce explicit `response`, and preserve `/` holes."""
    cases = [
        {
            "name": "line_ordinary",
            "item": {"id": "line", "form": "direct", "text": {"en": "A line has slope 3 and goes through (1, 2). Write its equation."}, "answer": "y = 3x - 1", "show_as": "math", "check": "Line(Point(1,2), 3)"},
            "expect": [("y=3x-1", "right"), ("3x-y=1", "right"), ("2y=6x-2", "right"), ("y-2=3(x-1)", "right"), ("y=3x+1", "notYet")],
        },
        {
            "name": "standard_form_words_only",
            "item": {"id": "stdw", "form": "direct", "text": {"en": "Write its equation in standard form."}, "answer": "3x - y = 1", "show_as": "math", "check": "Line(Point(1,2), 3).standard()"},
            "expect": [("3x-y=1", "right"), ("y=3x-1", "right"), ("6x-2y=2", "right"), ("3x+y=1", "notYet")],
        },
        {
            "name": "literal_ordinary",
            "item": {"id": "lit", "form": "direct", "text": {"en": "Solve 3x + 2y = 7 for y."}, "answer": "y = 7/2 - 3x/2", "show_as": "math", "check": 'Equation(P("3x+2y"), 7).solvedFor("y")'},
            "expect": [("y=(7-3x)/2", "right"), ("2y=7-3x", "right"), ("3x+2y=7", "right"), ("y=7-3x", "notYet")],
        },
        {
            "name": "inequality_ordinary",
            "item": {"id": "ineq", "form": "direct", "text": {"en": "Write an inequality for w."}, "answer": "4w + 5 >= 33", "show_as": "math", "check": 'Inequality(4*P("w") + 5, ">=", 33)'},
            "expect": [("33<=4w+5", "right"), ("4w>=28", "right"), ("w>=7", "right"), ("w>7", "notYet"), ("w<=7", "notYet")],
        },
        {
            "name": "tolerance_inequality_ordinary",
            "item": {"id": "tol", "form": "direct", "text": {"en": "Write an absolute value inequality for its length L."}, "answer": "|L - 50| <= 0.5", "show_as": "math", "check": 'Inequality(abs(P("L") - 50), "<=", 0.5)'},
            "expect": [("|50-L|<=1/2", "right"), ("|2L-100|<=1", "right"), ("49.5<=L<=50.5", "right"), ("|L-50|<0.5", "notYet"), ("L<=50.5", "notYet")],
        },
        {
            "name": "vertex_form_in_equation",
            "item": {"id": "vtx", "form": "direct", "text": {"en": "Write y = 3x^2 + 12x + 7 in vertex form."}, "answer": "y = 3(x + 2)^2 - 5", "show_as": "math", "check": 'Equation(P("y"), P("3x^2+12x+7").vertexForm())'},
            "expect": [("y=3(x+2)^2-5", "right"), ("y=3x^2+12x+7", "notYet")],
        },
        {
            "name": "labelled_key_ordinary",
            "item": {"id": "lbl", "form": "direct", "text": {"en": "Solve x + 3 = 7."}, "answer": "x = 4", "show_as": "math", "check": 'isolate("x+3=7")'},
            "expect": [("4", "right"), ("8/2", "right"), ("x=8/2", "right"), ("x+3=7", "right"), ("x=5", "notYet"), ("8÷2", "notYet")],
        },
        {
            "name": "point_slope_opt_in",
            "item": {"id": "ps", "form": "direct", "text": {"en": "Write in point-slope form using (1, 2)."}, "answer": "y - 2 = 3(x - 1)", "show_as": "math", "response": {"kind": "equation", "form": "point_slope", "variable": "y"}, "check": "Line(Point(1,2), 3)"},
            "expect": [("y - 2 = 3(x - 1)", "right"), ("3(x - 1) = y - 2", "right"), ("y - 5 = 3(x - 2)", "equation"), ("y = 3x - 1", "equation"), ("y - 1 = 3(x - 2)", "notYet")],
        },
        {
            "name": "center_radius_opt_in",
            "item": {"id": "cr", "form": "direct", "text": {"en": "Write the circle equation in center-radius form."}, "answer": "(x - 2)^2 + (y + 3)^2 = 25", "show_as": "math", "response": {"kind": "equation", "form": "center_radius"}, "check": 'Equation(P("x-2")^2 + P("y+3")^2, 5^2)'},
            "expect": [("(x - 2)^2 + (y + 3)^2 = 25", "right"), ("(y + 3)^2 + (x - 2)^2 = 25", "right"), ("(x - 2)^2 + (y + 3)^2 = 5^2", "right"), ("x^2 + y^2 - 4x + 6y - 12 = 0", "equation"), ("(x - 2)^2 + (y + 3)^2 = 5", "notYet")],
        },
        {
            "name": "rational_ineq_slash_hole",
            "item": {"id": "hole", "form": "direct", "text": {"en": "Solve (x^2 - 3x - 4)/(x - 4) >= 0."}, "answer": "[-1, 4) ∪ (4, ∞)", "show_as": "math", "check": 'solve_ineq(P("x^2-3x-4")/P("x-4"), 0, ">=")'},
            "expect": [("[-1,4)∪(4,∞)", "right"), ("[-1,∞)", "notYet")],
        },
    ]
    script = r"""
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "./src/math_engine.mjs";
const Grader = createRequire(import.meta.url)("./web/grader.js");
const wasm = await loadMathEngineWasm();
const cases = JSON.parse(readFileSync(0, "utf8"));
const out = cases.map(c => {
  const report = wasm.checkPackJson({checker: "dsl", langs: ["en"], problem: [c.item]});
  const result = JSON.parse(JSON.stringify(reportToKitResults(report)[0]));
  const grades = c.expect.map(([typed, want]) => ({
    typed,
    want,
    got: Grader.gradeTyped(c.item, typed, {language: "en", sourceLanguage: "en", result}),
  }));
  return {name: c.name, ok: result.ok, doubts: result.doubts, notes: result.notes, grades};
});
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(cases), cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0, done.stderr
    for row in json.loads(done.stdout):
        assert row["ok"] is True, row
        for g in row["grades"]:
            assert g["got"] == g["want"], (row["name"], g)


def test_quotient_let_alias_domain_preserved_in_cli_and_wasm(engine_cli):
    """End-to-end paired controls across solve_ineq, .where, solve, Equation, and standalone
    division when a cancelling polynomial quotient is stored in `let` or aliased."""
    ineq_t = "Solve (x^2 - 3x - 4)/(x - 4) >= 0."
    eq_t = "Solve (x^2 - 16)/(x - 4) = 8."
    eq_ok_t = "Solve (x^2 - 16)/(x - 4) = 10."
    n_p, d_p, y_p = 'P("x^2-3x-4")', 'P("x-4")', 'P("x^2-16")'
    cases = [
        {
            "name": "m1_let_solve_ineq_wrong_key",
            "want_ok": False,
            "item": {"id": "m1", "form": "direct", "text": {"en": ineq_t}, "answer": "[-1, ∞)", "show_as": "math", "check": f"let q = {n_p}/{d_p}\nsolve_ineq(q, 0, \">=\")"},
            "expect": [],
        },
        {
            "name": "m13_let_solve_ineq_right_key",
            "want_ok": True,
            "item": {"id": "m13", "form": "direct", "text": {"en": ineq_t}, "answer": "[-1, 4) ∪ (4, ∞)", "show_as": "math", "check": f"let q = {n_p}/{d_p}\nlet r = q\nsolve_ineq(r, 0, \">=\")"},
            "expect": [("[-1, 4) ∪ (4, ∞)", "right"), ("[-1, ∞)", "notYet")],
        },
        {
            "name": "m5_let_where_wrong_key",
            "want_ok": False,
            "item": {"id": "m5", "form": "direct", "text": {"en": ineq_t}, "answer": "[-1, ∞)", "show_as": "math", "check": f"let q = {n_p}/{d_p}\nq.where(\">=\", 0)"},
            "expect": [],
        },
        {
            "name": "n7_let_where_right_key",
            "want_ok": True,
            "item": {"id": "n7", "form": "direct", "text": {"en": ineq_t}, "answer": "[-1, 4) ∪ (4, ∞)", "show_as": "math", "check": f"let q = {n_p}/{d_p}\nlet r = q\nr.where(\">=\", 0)"},
            "expect": [("[-1, 4) ∪ (4, ∞)", "right"), ("[-1, ∞)", "notYet")],
        },
        {
            "name": "n1_let_solve_wrong_key",
            "want_ok": False,
            "item": {"id": "n1", "form": "direct", "text": {"en": eq_t}, "answer": "4", "show_as": "math", "check": f"let q = {y_p}/{d_p}\nsolve(q - 8)"},
            "expect": [],
        },
        {
            "name": "n2_let_solve_empty_right_key",
            "want_ok": True,
            "item": {"id": "n2", "form": "direct", "text": {"en": eq_t}, "answer": "∅", "show_as": "math", "check": f"let q = {y_p}/{d_p}\nsolve(q - 8)"},
            "expect": [("∅", "right"), ("4", "notYet")],
        },
        {
            "name": "let_solve_valid_root",
            "want_ok": True,
            "item": {"id": "s_ok", "form": "direct", "text": {"en": eq_ok_t}, "answer": "6", "show_as": "math", "check": f"let q = {y_p}/{d_p}\nsolve(q - 10)"},
            "expect": [("6", "right"), ("4", "notYet")],
        },
        {
            "name": "m8_let_equation_excluded",
            "want_ok": False,
            "err_contains": "makes an original denominator zero",
            "item": {"id": "m8", "form": "direct", "text": {"en": eq_t}, "answer": "x = 4", "show_as": "math", "check": f"let q = {y_p}/{d_p}\nEquation(q, 8).solvedFor(\"x\")"},
            "expect": [],
        },
        {
            "name": "let_equation_valid_root",
            "want_ok": True,
            "item": {"id": "eq_ok", "form": "direct", "text": {"en": eq_ok_t}, "answer": "x = 6", "show_as": "math", "check": f"let q = {y_p}/{d_p}\nEquation(q, 10).solvedFor(\"x\")"},
            "expect": [("x = 6", "right"), ("x = 4", "notYet")],
        },
        {
            "name": "m11_long_division_still",
            "want_ok": True,
            "item": {"id": "m11", "form": "direct", "text": {"en": "Divide x^2 - 3x - 4 by x - 4."}, "answer": "x + 1", "show_as": "math", "check": f"{n_p}/{d_p}"},
            "expect": [("1+x", "right"), ("x-1", "notYet")],
        },
    ]
    script = r"""
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "./src/math_engine.mjs";
const Grader = createRequire(import.meta.url)("./web/grader.js");
const wasm = await loadMathEngineWasm();
const cases = JSON.parse(readFileSync(0, "utf8"));
const out = cases.map(c => {
  const report = wasm.checkPackJson({checker: "dsl", langs: ["en"], problem: [c.item]});
  const result = JSON.parse(JSON.stringify(reportToKitResults(report)[0]));
  const grades = c.expect.map(([typed, want]) => ({
    typed,
    want,
    got: Grader.gradeTyped(c.item, typed, {language: "en", sourceLanguage: "en", result}),
  }));
  return {name: c.name, ok: result.ok, error: (result.notes || []).join(" "), result, grades};
});
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(cases), cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0, done.stderr
    rows = json.loads(done.stdout)
    for case, row in zip(cases, rows):
        assert row["ok"] is case["want_ok"], (case["name"], row)
        if "err_contains" in case:
            assert case["err_contains"] in row["error"], (case["name"], row)
        for g in row["grades"]:
            assert g["got"] == g["want"], (case["name"], g)
            cli_done = subprocess.run(
                [str(engine_cli), "grade", "-"],
                input=json.dumps({"problem": case["item"], "typed": g["typed"], "options": {"language": "en", "sourceLanguage": "en", "result": row["result"]}}),
                cwd=ROOT, text=True, capture_output=True,
            )
            assert cli_done.returncode == 0, (case["name"], g, cli_done.stderr)
            cli_grade = json.loads(cli_done.stdout)["grade"]
            assert cli_grade == g["want"], (case["name"], g, cli_grade)


def test_division_contract_f1_f2_controls_in_wasm():
    """Verify P0 division-contract rules 1-4 (F1 refusal, F2 rows, nonzero domain, multivariate)
    through the real math_engine.wasm -> reportToKitResults -> web/grader.js path."""
    cases = [
        {
            "name": "f1_slash_eq_refused",
            "want_ok": False,
            "err_parts": [".quotient", ".eq"],
            "item": {"id": "f1", "form": "direct", "text": {"en": "Is (x^2 + 5x + 6)/(x + 2) equal to x + 3?"}, "answer": "no", "check": 'let a = P("x^2+5x+6")/P("x+2")\nif a == P("x+3") { "yes" } else { "no" }'},
            "expect": [],
        },
        {
            "name": "f1_multiply_back_refused",
            "want_ok": False,
            "err_parts": [".quotient", ".eq"],
            "item": {"id": "f1b", "form": "direct", "text": {"en": "Does a(x+2) equal x^2+5x+6?"}, "answer": "no", "check": 'let a = P("x^2+5x+6")/P("x+2")\nif a * P("x+2") == P("x^2+5x+6") { "yes" } else { "no" }'},
            "expect": [],
        },
        {
            "name": "f1_quotient_yes",
            "want_ok": True,
            "item": {"id": "f1q", "form": "direct", "text": {"en": "Is x^2 + 5x + 6 divided by x + 2 equal to x + 3?"}, "answer": "yes", "check": 'let a = P("x^2+5x+6").quotient(P("x+2"))\nif a == P("x+3") { "yes" } else { "no" }'},
            "expect": [("yes", "right"), ("no", "notYet")],
        },
        {
            "name": "f1_dot_eq_false",
            "want_ok": True,
            "item": {"id": "f1e", "form": "direct", "text": {"en": "Same function?"}, "answer": "no", "check": 'if (P("x^2+5x+6")/P("x+2")).eq(P("x+3")) { "yes" } else { "no" }'},
            "expect": [("no", "right"), ("yes", "notYet")],
        },
        {
            "name": "nonzero_remainder_refused",
            "want_ok": False,
            "err_parts": [".div", ".dividedBy"],
            "item": {"id": "rem", "form": "direct", "text": {"en": "Divide x+4 by x+3."}, "answer": "1", "show_as": "math", "check": '(P("x")+4)/(P("x")+3)'},
            "expect": [],
        },
        {
            "name": "f2_hs_ar_forms_3",
            "want_ok": True,
            "item": {"id": "ar3", "form": "always", "text": {"en": "Always, sometimes, or never?"}, "answer": "sometimes", "check": 'claim(P(3/2,-3,0,0)/P(3/2,0),"=",P("x^2-2"),"positive")'},
            "expect": [("sometimes", "right"), ("always", "notYet")],
        },
        {
            "name": "f2_hs_cf_forms_3_real_refused",
            "want_ok": False,
            "err_parts": ["excluded point", ".quotient"],
            "item": {"id": "cf3r", "form": "always", "text": {"en": "Always, sometimes, or never?"}, "answer": "always", "check": 'let f=P("5x-9"); claim((f.at(record("x",P("x+h")))-f)/P("h"),"=",P(5),"real")'},
            "expect": [],
        },
        {
            "name": "f2_hs_cf_forms_3_nonzero_ok",
            "want_ok": True,
            "item": {"id": "cf3n", "form": "always", "text": {"en": "For nonzero real h, always, sometimes, or never?"}, "answer": "always", "check": 'let f=P("5x-9"); claim((f.at(record("x",P("x+h")))-f)/P("h"),"=",P(5),"nonzero")'},
            "expect": [("always", "right"), ("sometimes", "notYet")],
        },
        {
            "name": "f2_hs_cf_forms_23_vertex_ok",
            "want_ok": True,
            "item": {"id": "cf23", "form": "most", "text": {"en": "Greatest average value?"}, "answer": "18", "check": '(P("24x-6x^2").antiderivative()/P("x")).vertex().y'},
            "expect": [("18", "right"), ("24", "notYet")],
        },
        {
            "name": "f2_vertex_at_hole_refused",
            "want_ok": False,
            "err_parts": ["excluded point", ".quotient"],
            "item": {"id": "vh", "form": "most", "text": {"en": "Vertex of x^3/x?"}, "answer": "(0, 0)", "show_as": "math", "check": '(P("x^3")/P("x")).vertex()'},
            "expect": [],
        },
        {
            "name": "poly_inspector_coef",
            "want_ok": True,
            "item": {"id": "coef", "form": "direct", "text": {"en": "Constant term?"}, "answer": "3", "check": '(P("x^2+5x+6")/P("x+2")).coef(0)'},
            "expect": [("3", "right"), ("2", "notYet")],
        },
        {
            "name": "multivariate_exact_div",
            "want_ok": True,
            "item": {"id": "mv", "form": "direct", "text": {"en": "Simplify (x^2-y^2)/(x-y)."}, "answer": "x + y", "show_as": "math", "check": '(P("x^2-y^2")/P("x-y")).factored()'},
            "expect": [("y+x", "right"), ("x-y", "notYet")],
        },
        {
            "name": "nonzero_mixed_var_sometimes_refused",
            "want_ok": False,
            "err_parts": ["one domain", "every letter"],
            "item": {"id": "nmvs", "form": "always", "text": {"en": "For real x and nonzero real h, is (f(x+h)-f(x))/h equal to h?"}, "answer": "sometimes", "check": 'let f=P("x^2")\nlet q=(f.at(record("x",P("x+h")))-f)/P("h")\nclaim(q,"=",P("h"),"nonzero")'},
            "expect": [],
        },
        {
            "name": "nonzero_mixed_var_never_refused",
            "want_ok": False,
            "err_parts": ["one domain", "every letter"],
            "item": {"id": "nmvn", "form": "always", "text": {"en": "For real x and nonzero real h, is (f(x+h)-f(x))/h equal to h?"}, "answer": "never", "check": 'let f=P("x^2")\nlet q=(f.at(record("x",P("x+h")))-f)/P("h")\nclaim(q,"=",P("h"),"nonzero")'},
            "expect": [],
        },
        {
            "name": "nonzero_excluded_var_only_never_ok",
            "want_ok": True,
            "item": {"id": "nevn", "form": "always", "text": {"en": "For real x and nonzero real h, is (f(x+h)-f(x))/h equal to 2x?"}, "answer": "never", "check": 'let f=P("x^2")\nlet q=(f.at(record("x",P("x+h")))-f)/P("h")\nclaim(q,"=",P("2x"),"nonzero")'},
            "expect": [("never", "right"), ("sometimes", "notYet")],
        },
    ]
    script = r"""
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadMathEngineWasm, reportToKitResults} from "./src/math_engine.mjs";
const Grader = createRequire(import.meta.url)("./web/grader.js");
const wasm = await loadMathEngineWasm();
const cases = JSON.parse(readFileSync(0, "utf8"));
const out = cases.map(c => {
  const report = wasm.checkPackJson({checker: "dsl", langs: ["en"], problem: [c.item]});
  const result = JSON.parse(JSON.stringify(reportToKitResults(report)[0]));
  const grades = c.expect.map(([typed, want]) => ({
    typed,
    want,
    got: Grader.gradeTyped(c.item, typed, {language: "en", sourceLanguage: "en", result}),
  }));
  return {name: c.name, ok: result.ok, error: (result.notes || []).join(" "), grades};
});
process.stdout.write(JSON.stringify(out));
"""
    done = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(cases), cwd=ROOT, text=True, capture_output=True)
    assert done.returncode == 0, done.stderr
    for case, row in zip(cases, json.loads(done.stdout)):
        assert row["ok"] is case["want_ok"], (case["name"], row)
        for part in case.get("err_parts", ()):
            assert part in row["error"], (case["name"], part, row["error"])
        for g in row["grades"]:
            assert g["got"] == g["want"], (case["name"], g)


@pytest.mark.data("standards:us-fl.best-math-2025")
@pytest.mark.browser
def test_per_family_correctness_table_in_offline_chrome(tmp_path):
    from test_pages_in_browser import open_page

    html = build_page.build(ROOT / "tests" / "fixtures" / "versions_pack.toml", students=True, on_screen=True)
    payloads = [
        {"family": f, "label": lbl, "problem": p, "typed": t, "options": o, "expected": exp}
        for f, lbl, p, t, o, exp in TABLE
    ]
    probe = f"""
    <script>
    (async () => {{
      await window.KitGrader.readyPromise;
      const items = {json.dumps(payloads).replace("</", "<\\/")};
      const diffs = [];
      for (const item of items) {{
        const got = window.KitGrader.gradeTyped(item.problem, item.typed, item.options);
        if (got !== item.expected) {{
          diffs.push({{ family: item.family, label: item.label, expected: item.expected, got }});
        }}
      }}
      document.documentElement.dataset.kitTable = JSON.stringify({{ total: items.length, diffs }});
    }})();
    </script>
    """
    page = tmp_path / "table_browser.html"
    page.write_text(html.replace("</html>", probe + "</html>"), encoding="utf-8")
    data, errors, _ = open_page(page.as_uri())
    assert not errors, errors
    result = json.loads(data["table"].replace("&quot;", '"'))
    assert result["total"] == len(TABLE)
    assert result["diffs"] == [], result["diffs"]


def test_grader_mutation_control_sites_are_unique():
    sys.path.insert(0, str(ROOT / "tools"))
    try:
        import grader_mutations
    finally:
        sys.path.pop(0)
    assert len(grader_mutations.CONTROLS) >= 7
    assert grader_mutations.validate_sites() == []


def test_grader_js_fails_closed_on_unsafe_numbers():
    script = r"""
const Grader = require("./web/grader.js");
const cases = {
  unsafeTyped: Grader.gradeTyped({ answer: "9007199254740993" }, 9007199254740992, { result: { ok: true } }),
  unsafeNested: Grader.gradeTyped({ answer: "2", within: 9007199254740992 }, "2", { result: { ok: true } }),
  unsafeEndpoint: Grader.readEndpoint(9007199254740992),
  nanEndpoint: Grader.readEndpoint(Number.NaN),
  bigIntEndpoint: Grader.readEndpoint(9007199254740993n),
  safeEndpoint: Grader.readEndpoint("9007199254740993"),
  safeGrade: Grader.gradeTyped({ answer: "9007199254740993" }, "9007199254740993", { result: { ok: true } }),
};
process.stdout.write(JSON.stringify(cases));
"""
    done = subprocess.run(["node", "-e", script], cwd=ROOT, text=True, capture_output=True, check=True)
    out = json.loads(done.stdout)
    assert out["unsafeTyped"] is None, out
    assert out["unsafeNested"] is None, out
    assert out["unsafeEndpoint"] is None, out
    assert out["nanEndpoint"] is None, out
    assert out["bigIntEndpoint"] is None, out
    assert out["safeGrade"] == "right", out


def test_linear_locale_numeric_tokens_match_across_cli_and_wasm(engine_cli):
    """CLI and shipped WASM agree on localized decimal-comma solutions, models, and endpoints."""
    es_numbers = {"es": {"decimal": ",", "thousands": "."}}
    dec_prob = {
        "answer": "x ≤ -5/4",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "2x <= -2.5", "graph": True},
    }
    dec_res = {
        "ok": True,
        "derivation": {"variable": "x", "input": ["2x", "≤", "-2.5"], "steps": [{"after": ["x", "≤", "-5/4"]}], "shade": ["-5/4", "left", "closed"]},
    }
    whole_prob = {
        "answer": "x ≤ -3",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "2x <= -6", "graph": True},
    }
    whole_res = {
        "ok": True,
        "derivation": {"variable": "x", "input": ["2x", "≤", "-6"], "steps": [{"after": ["x", "≤", "-3"]}], "shade": ["-3", "left", "closed"]},
    }
    thou_prob = {
        "answer": "x ≤ -1250",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "x <= -1250", "graph": True},
    }
    thou_res = {
        "ok": True,
        "derivation": {"variable": "x", "input": ["x", "≤", "-1250"], "steps": [{"after": ["x", "≤", "-1250"]}], "shade": ["-1250", "left", "closed"]},
    }
    model_prob = {
        "answer": "x = 2",
        "show_as": "math",
        "response": {"kind": "isolated", "variable": "x"},
        "math": {"operation": "isolate", "statement": "1.5x+2=5", "prompt": "words"},
    }
    model_res = {
        "ok": True,
        "derivation": {"variable": "x", "input": ["1.5x + 2", "=", "5"], "steps": [{"after": ["x", "=", "2"]}]},
    }
    es = lambda res, shade=None, model=None: {
        "language": "es", "sourceLanguage": "en", "numbers": es_numbers, "result": res,
        **({"shade": shade} if shade is not None else {}),
        **({"model": model} if model is not None else {}),
    }
    en = lambda res, shade=None, model=None: {
        "language": "en", "sourceLanguage": "en", "numbers": es_numbers, "result": res,
        **({"shade": shade} if shade is not None else {}),
        **({"model": model} if model is not None else {}),
    }
    no_table = lambda res, shade=None, model=None: {
        "language": "es", "sourceLanguage": "es", "result": res,
        **({"shade": shade} if shade is not None else {}),
        **({"model": model} if model is not None else {}),
    }
    cases = [
        ("es sol comma", dec_prob, "x<=-1,25", es(dec_res, ["-1,25", "left", "closed"]), "right"),
        ("es sol leq", dec_prob, "x≤-1,25", es(dec_res, ["-1,25", "left", "closed"]), "right"),
        ("es sol flipped", dec_prob, "-1,25>=x", es(dec_res, ["-1,25", "left", "closed"]), "right"),
        ("es sol trailing zero", dec_prob, "x<=-1,250", es(dec_res, ["-1,250", "left", "closed"]), "right"),
        ("es sol grouping dot rejected for -5/4", dec_prob, "x<=-1.250", es(dec_res, ["-1,25", "left", "closed"]), "notYet"),
        ("es sol grouping dot ok for -1250", thou_prob, "x<=-1.250", es(thou_res, ["-1.250", "left", "closed"]), "right"),
        ("es sol wrong value", dec_prob, "x<=-1,5", es(dec_res, ["-1,25", "left", "closed"]), "notYet"),
        ("es sol mixed dots rejected", dec_prob, "x<=-1.250.25", es(dec_res, ["-1,25", "left", "closed"]), "notYet"),
        ("es sol unisolated comma", dec_prob, "2x<=-2,5", es(dec_res, ["-1,25", "left", "closed"]), "isolated"),
        ("es sol unisolated grouping", dec_prob, "2x<=-2.500", es(dec_res, ["-1,25", "left", "closed"]), "notYet"),
        ("es ep grouping dot rejected for -5/4", dec_prob, "x<=-1,25", es(dec_res, ["-1.250", "left", "closed"]), "graph"),
        ("es whole comma", whole_prob, "x<=-3,0", es(whole_res, ["-3,0", "left", "closed"]), "right"),
        ("es model comma", model_prob, "x=2,0", es(model_res, model="1,5x+2=5"), "right"),
        ("es model braces", model_prob, "x=2", es(model_res, model="1{,}5x+2=5"), "right"),
        ("es model frac", model_prob, "x=2", es(model_res, model="3/2x+2=5"), "right"),
        ("es model dot grouping rejected", model_prob, "x=2", es(model_res, model="1.500x+2=5"), "model"),
        ("es model wrong", model_prob, "x=2", es(model_res, model="1,25x+2=5"), "model"),
        ("en sol comma rejected", dec_prob, "x<=-1,25", en(dec_res, ["-5/4", "left", "closed"]), "notYet"),
        ("en sol comma grouping rejected for -5/4", dec_prob, "x<=-1,250", en(dec_res, ["-5/4", "left", "closed"]), "notYet"),
        ("en sol comma grouping ok for -1250", thou_prob, "x<=-1,250", en(thou_res, ["-1,250", "left", "closed"]), "right"),
        ("en sol dot", dec_prob, "x<=-1.25", en(dec_res, ["-1.250", "left", "closed"]), "right"),
        ("en model comma rejected", model_prob, "x=2", en(model_res, model="1,5x+2=5"), "model"),
        ("no-table es sol comma rejected", dec_prob, "x<=-1,25", no_table(dec_res, ["-5/4", "left", "closed"]), "notYet"),
        ("no-table es model comma rejected", model_prob, "x=2", no_table(model_res, model="1,5x+2=5"), "model"),
    ]
    wasm_grades = _grade_via_node_wasm([{"problem": p, "typed": t, "options": o} for _, p, t, o, _ in cases])
    for idx, (label, prob, typed, opts, expected) in enumerate(cases):
        done = subprocess.run(
            [str(engine_cli), "grade", "-"],
            input=json.dumps({"problem": prob, "typed": typed, "options": opts}),
            cwd=ROOT, text=True, capture_output=True,
        )
        assert done.returncode == 0, f"[{label}] CLI error: {done.stderr}"
        cli_grade = json.loads(done.stdout)["grade"]
        assert cli_grade == expected, f"[{label}] CLI got {cli_grade!r}, expected {expected!r}"
        assert wasm_grades[idx] == expected, f"[{label}] WASM got {wasm_grades[idx]!r}, expected {expected!r}"

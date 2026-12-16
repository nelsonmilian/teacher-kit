"""Export the actual signed integer/radical terms without recomputing the answer."""

import re
from pathlib import Path

PROOF = Path(__file__).with_name("Powers.lean")
THEOREMS = {"real_value", "real_exact_set", "unique", "integer", "square_pair", "cube_term",
            "zero", "exact_set", "distinct"}
MAX = 2**32 - 1


def integer(raw):
    if (not isinstance(raw, str) or not re.fullmatch(r"0|-?[1-9][0-9]{0,9}", raw)
            or abs(int(raw)) > MAX):
        raise ValueError("Expected a bounded integer term")
    return int(raw)


def term(root, exponent):
    """Convert a single exact value to c * root(r). Integers use r = 1."""
    if not isinstance(root, dict) or root.keys() != {"kind", "value"}:
        raise ValueError("Missing or additional fields in a root")
    value = root["value"]
    if root["kind"] == "rational":
        return integer(value), 1
    if not isinstance(value, dict):
        raise ValueError("Invalid radical")
    if exponent == 2 and root["kind"] == "radical" and value.keys() == {"terms"}:
        terms = value["terms"]
        if isinstance(terms, dict) and len(terms) == 1:
            [(radicand, coefficient)] = terms.items()
            r = integer(radicand)
            if r > 1:
                return integer(coefficient), r
    if exponent == 3 and root["kind"] == "exact" and value.keys() == {"num", "den"}:
        # A single real monomial over 1. No sums, imaginary units or hidden
        # denominator. Exponents 1/3 and 2/3 contribute p and p² to r.
        match value:
            case {"num": [[{"imag": False, "powers": [*powers]} as num, c]],
                  "den": [[{"imag": False, "powers": []} as den, "1"]]} if len(num) == len(den) == 2 and powers:
                r = 1
                for item in powers:
                    match item:
                        case [{"prime": prime} as base, "1/3" | "2/3" as power] if len(base) == 1:
                            p = integer(prime)
                            r *= p if power == "1/3" else p*p
                            if p < 2 or r > MAX:
                                raise ValueError("Invalid cube radicand")
                        case _:
                            raise ValueError("Invalid factor of a real cube root")
                return integer(c), r
    raise ValueError("Unrecognized exact power result")


def encode(statement, variable, exponent, target, roots):
    """Read the assigned bytes independently and retain side, letter and sign."""
    raw = statement.translate(str.maketrans({"²": "^2", "³": "^3", "−": "-"}))
    sides = [s.strip() for s in raw.split("=")]
    if len(sides) != 2 or len(statement.encode()) > 128:
        raise ValueError("Expected a single power equation")
    for at in (0, 1):
        power = re.fullmatch(r"([a-zA-Z])\s*\^\s*([23])", sides[at])
        number = re.fullmatch(r"([+-]?)\s*([0-9]+)", sides[1-at])
        if power and number:
            n = int(number[1] + number[2])
            if (power[1] != variable or type(exponent) is not int or int(power[2]) != exponent
                    or type(target) is not int or n != target or abs(n) > MAX or (n < 0 and exponent == 2)):
                raise ValueError("Power certificate differs from the assignment")
            if not isinstance(roots, list) or len(roots) not in (1, 2):
                raise ValueError("Expected a nonempty list of at most two roots")
            sides[at], sides[1-at] = f"{variable} ^ {exponent}", str(n)
            parts = [" = ".join(sides)]
            for root in roots:
                coefficient, radicand = term(root, exponent)
                parts.append(f"{coefficient} {radicand}")
            return " | ".join(parts)
    raise ValueError("Not an assigned square or cube equation")


def single(statement, d):
    if (d["input"] != statement or d["benchmark"] != "MA.8.AR.2.3"
            or d["answer"].keys() != {"kind", "value"} or d["answer"]["kind"] != "set"):
        raise ValueError("Power result does not identify the assignment or complete set")
    return encode(statement, d["variable"], d["exponent"], d["target"], d["answer"]["value"])


def traces(rows):
    return [encode(r["statement"], r["variable"], r["exponent"], r["target"], r["roots"]) for r in rows]


def controls():
    good = [
        "x ^ 2 = 0 | 0 1", "0 = x ^ 3 | 0 1", "x ^ 2 = 225 | -15 1 | 15 1",
        "x ^ 2 = 12 | -2 3 | 2 3", "-16 = t ^ 3 | -2 2", "z ^ 3 = 36 | 1 36",
        "4294967295 = A ^ 2 | -1 4294967295 | 1 4294967295",
        "X ^ 3 = -4294967295 | -1 4294967295",
    ]
    bad = {
        "lost sign": "x ^ 2 = 12 | 2 3",
        "two positive": "x ^ 2 = 12 | 2 3 | 2 3",
        "unequal magnitudes": "x ^ 2 = 12 | -2 4 | 2 3",
        "wrong radicand": "x ^ 2 = 12 | -2 2 | 2 2",
        "duplicated zero": "x ^ 2 = 0 | 0 1 | 0 1",
        "negative square": "x ^ 2 = -4 | -2 1 | 2 1",
        "wrong root order": "x ^ 4 = 16 | -2 1 | 2 1",
        "cube sign": "-16 = t ^ 3 | 2 2",
        "two cube roots": "x ^ 3 = 8 | -2 1 | 2 1",
        "cube factor": "x ^ 3 = 16 | 4 2",
        "zero radicand": "x ^ 3 = 0 | 7 0",
        "zero with extra factor": "x ^ 3 = 0 | 0 8",
        "missing set": "x ^ 3 = 0",
        "rounded": "x ^ 3 = 2 | 1.26 1",
        "bad variable": "xy ^ 2 = 9 | -3 1 | 3 1",
        "outside bound": "x ^ 2 = 4294967296 | -65536 1 | 65536 1",
    }
    return good, bad

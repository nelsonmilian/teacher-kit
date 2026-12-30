"""The seeded hard exact-answer set: school computation whose size, not whose idea, makes it hard.

    python3 tools/evals/hard_set.py            write tools/evals/fixtures/hard_exact.json
    python3 tools/evals/hard_set.py --check    fail if the fixture differs from the generator

Every answer is worked out here with Python integers and Fractions, apart from the math engine. Each item also
carries `engine`, one engine expression for the same problem, so the gate can hold the two to each other. A model
is shown `question` alone.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from fractions import Fraction
from math import comb, gcd, lcm
from pathlib import Path

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "hard_exact.json"
SEED = 20261230
PER_FAMILY = 8


def signed(rng: random.Random, low: int, high: int) -> int:
    return rng.choice((-1, 1)) * rng.randint(low, high)


def poly_text(coefficients: list[int]) -> str:
    """Coefficients from the highest power down, as '7x^4 - 3x^2 + 2'."""
    degree, out = len(coefficients) - 1, ""
    for i, c in enumerate(coefficients):
        if not c:
            continue
        power = degree - i
        term = ("" if abs(c) == 1 and power else str(abs(c))) + ("x" if power else "") + (f"^{power}" if power > 1 else "")
        out += (f" {'-' if c < 0 else '+'} " if out else "-" if c < 0 else "") + term
    return out


def big_product(rng):
    a, b, c = (rng.randint(100_000, 999_999) for _ in range(3))
    d, e = (rng.randint(1_000_000, 9_999_999) for _ in range(2))
    return (f"Compute exactly: {a} × {b} × {c} − {d} × {e}.", a * b * c - d * e, f"{a} * {b} * {c} - {d} * {e}")


def fraction_sum(rng):
    parts = [Fraction(signed(rng, 100, 999), rng.randint(1000, 9999)) for _ in range(4)]
    raw = [(p.numerator, p.denominator) for p in parts]
    text = "".join(f"{'' if i == 0 and n > 0 else '−' if n < 0 else '+'} {abs(n)}/{d} " for i, (n, d) in enumerate(raw))
    return (f"Compute exactly, as a fraction in lowest terms: {text.strip()}.", sum(parts),
            " + ".join(f"({n}) / {d}" for n, d in raw))


def power_difference(rng):
    a, b = rng.randint(13, 39), rng.randint(13, 39)
    m, n = rng.randint(11, 16), rng.randint(9, 14)
    return (f"Compute exactly: {a}^{m} − {b}^{n}.", a ** m - b ** n, f"{a} ^ {m} - {b} ^ {n}")


def solve(matrix, right):
    rows = [[Fraction(v) for v in row] + [Fraction(r)] for row, r in zip(matrix, right)]
    for i in range(len(rows)):
        pivot = next((r for r in range(i, len(rows)) if rows[r][i]), None)
        if pivot is None:
            return None
        rows[i], rows[pivot] = rows[pivot], rows[i]
        rows[i] = [v / rows[i][i] for v in rows[i]]
        for r in range(len(rows)):
            if r != i:
                rows[r] = [x - rows[r][i] * y for x, y in zip(rows[r], rows[i])]
    return [row[-1] for row in rows]


def linear_system(rng):
    while True:
        matrix = [[signed(rng, 11, 99) for _ in range(3)] for _ in range(3)]
        right = [signed(rng, 100, 999) for _ in range(3)]
        found = solve(matrix, right)
        if found:
            break
    lines = "; ".join(f"{poly_row(row)} = {r}" for row, r in zip(matrix, right))
    return (f"Solve the system {lines}. Give x + y + z as a fraction in lowest terms.", sum(found),
            f"let (x, y, z) = solve_linear(Matrix({matrix}), {right})\nx + y + z")


def poly_row(row):
    out = ""
    for c, letter in zip(row, "xyz"):
        out += (f" {'-' if c < 0 else '+'} " if out else "-" if c < 0 else "") + f"{abs(c)}{letter}"
    return out


def compound_interest(rng):
    principal = rng.randint(1_200, 98_000)
    rate = Fraction(rng.randint(211, 989), 10_000)
    years = rng.randint(14, 30)
    value = principal * (1 + rate) ** years
    cents = Fraction((200 * value.numerator + value.denominator) // (2 * value.denominator), 100)
    return (f"${principal} is invested at {float(rate * 100):.2f}% interest, compounded once a year, for {years} years. "
            "What is the balance in dollars, to the nearest cent?", cents,
            f"round({principal} * (1 + {rate.numerator} / {rate.denominator}) ^ {years}, 2)")


def definite_integral(rng):
    coefficients = [signed(rng, 3, 29), signed(rng, 3, 29), 0, signed(rng, 3, 29), signed(rng, 3, 29)]
    while True:
        low, high = Fraction(rng.randint(-9, -1), rng.randint(2, 7)), Fraction(rng.randint(8, 19), rng.randint(3, 9))
        if low.denominator > 1 and high.denominator > 1:
            break
    degree = len(coefficients) - 1
    value = sum(Fraction(c, degree - i + 1) * (high ** (degree - i + 1) - low ** (degree - i + 1))
                for i, c in enumerate(coefficients))
    f = poly_text(coefficients)
    return (f"Find the exact value of the integral of {f} dx from {low} to {high}, as a fraction in lowest terms.",
            value, f'P("{f}").integral({low}, {high})')


def binomial_sum(rng):
    n, k = rng.randint(48, 70), rng.randint(17, 28)
    m, j = rng.randint(38, 47), rng.randint(9, 18)
    return (f"Compute exactly: C({n}, {k}) − C({m}, {j}), where C(n, k) is the binomial coefficient.",
            comb(n, k) - comb(m, j), f"choose({n}, {k}) - choose({m}, {j})")


def gcd_lcm(rng):
    shared = rng.randint(1_000, 9_999)
    while True:
        p, q = rng.randint(100_000, 999_999), rng.randint(100_000, 999_999)
        if gcd(p, q) == 1:
            break
    a, b = shared * p, shared * q
    assert gcd(a, b) == shared
    return (f"Let g be the greatest common divisor of {a} and {b}, and L their least common multiple. "
            "Compute L ÷ g exactly.", lcm(a, b) // gcd(a, b), f"lcm({a}, {b}) / gcd({a}, {b})")


FAMILIES = (big_product, fraction_sum, power_difference, linear_system, compound_interest, definite_integral,
            binomial_sum, gcd_lcm)


def build(seed: int = SEED, per_family: int = PER_FAMILY) -> list[dict]:
    items = []
    for family in FAMILIES:
        rng = random.Random(f"{seed}:{family.__name__}")
        for i in range(per_family):
            question, answer, engine = family(rng)
            items.append({"id": f"{family.__name__}-{i + 1}", "family": family.__name__, "question": question,
                          "answer": str(Fraction(answer)), "engine": engine})
    return items


def rendered(items: list[dict]) -> str:
    return json.dumps({"seed": SEED, "per_family": PER_FAMILY, "items": items}, indent=1, ensure_ascii=False) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    text = rendered(build())
    if args.check:
        if FIXTURE.read_text(encoding="utf-8") != text:
            print("hard_exact.json differs from the generator", file=sys.stderr)
            return 1
        return 0
    FIXTURE.write_text(text, encoding="utf-8")
    print(f"wrote {FIXTURE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

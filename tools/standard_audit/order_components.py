"""Find supplementary one-step mathematical components without consulting the solver.

This is a development set, including parts of other tasks and answer choices.
It measures calculation and representation, never original task alignment.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import replace

from audit import Case, OUT, REVERSE, write_json
from corpus import INEQ, source
from structure import inspect_relation

INLINE = re.compile(r"\\\(([^\n]*?)\\\)")
FRACTION = re.compile(r"\\(?:d|t)?frac(?:\{(-?\d+|[a-zA-Z])\}|([\da-zA-Z]))(?:\{(-?\d+)\}|(\d))")


def extract(tex):
    """Read a whole inline relation with one letter and one operation on it."""
    text = tex.replace(r"\text-", "-").replace("−", "-").replace("≤", "<=").replace("≥", ">=")
    text = re.sub(r"\\(?:leq|le)\b", "<=", text)
    text = re.sub(r"\\(?:geq|ge)\b", ">=", text)
    text = re.sub(r"\\(?:cdot|times)\b", "*", text)
    text = FRACTION.sub(lambda m: f"({m[1] or m[2]}/({m[3] or m[4]}))", text).strip()
    variables = re.findall("[a-zA-Z]", text)
    match = re.fullmatch(r"([^<>=]+)([<>]=?)([^<>=]+)", text)
    if len(variables) != 1 or not match or len(text) > 100:
        return None
    var, = variables
    left, sign, right = [x.strip() for x in match.groups()]
    try:
        label, ops, q, swap = inspect_relation(left, sign, right, var)
    except (SyntaxError, ValueError, ZeroDivisionError):
        return None
    if label != INEQ:
        return None
    (rule, p), = ops
    if swap:
        sign = REVERSE[sign]
    # Inverse formulas operate on the extracted quantities, independently of
    # the Rust engine, the curriculum tag and any printed answer.
    if rule == "multiply":
        bound = q / p
    elif rule == "divide":
        bound = q * p
    elif rule == "add":
        bound = q - p
    elif rule == "subtract":
        bound = q + p
    elif rule == "reverse_subtract":
        bound = p - q
    else:
        return None
    reverse = rule == "reverse_subtract" or (rule in ("multiply", "divide") and p < 0)
    case = Case("mathfish-order", left, match[2], right, REVERSE[sign] if reverse else sign, bound, var)
    return case, (rule, p, sign, q)


def select(batches, skipped, seen=()):
    seen, rows, counts = set(seen), [], Counter()
    for split, data in batches:
        for record in data:
            key, body = record["id"], record["text"]
            if key in skipped or not key.startswith(("im_lesson_", "im_practice_")):
                continue
            if key.startswith("im_lesson_"):
                if "Student Facing\n" not in body:
                    continue
                body = body.split("Student Facing\n", 1)[1]
            body = re.split(r"\n(?:Student Response|Student Facing|Solution|Teacher Notes)\b", body)[0]
            for i, line in enumerate(body.splitlines()):
                for index, tex in enumerate(INLINE.findall(line)):
                    if not re.search(r"[<>≥≤]|\\(?:le|ge)", tex):
                        continue
                    counts["inline_candidates"] += 1
                    result = extract(tex)
                    if result is None:
                        counts["outside_filter"] += 1
                        continue
                    case, signature = result
                    if signature in seen:
                        counts["duplicate"] += 1
                        continue
                    seen.add(signature)
                    counts[split] += 1
                    rows.append(replace(case, parameters=(f"{split}:{key}:{i}:{index}",)))
    return rows, counts


def build(previous, fetch=False):
    def records(tag):
        with source(tag, fetch).open(encoding="utf8") as stream:
            for line in stream:
                yield json.loads(line)

    skipped = {r["group"] for f in ("external.json", "fresh.json")
               for r in json.loads((OUT/f).read_text())["rows"] if r["source"].startswith("mathfish-")}
    seen = [extract(f"{r.left}{r.op}{r.right}")[1] for r in previous if r.op != "="]
    samples, counts = select([("test", records("mathfish")), ("dev", records("mathfish-dev")),
                              ("train", records("mathfish-train"))], skipped, seen)
    write_json(OUT/"order-components.json", dict(counts=counts, source_groups_skipped=sorted(skipped),
               rows=[dict(id=c.parameters[0], input=[c.left, c.op, c.right],
                          expected=[c.variable, c.solution_op, str(c.bound)]) for c in samples]))
    if not samples:
        raise ValueError("Missing supplementary order components")
    return samples

"""Abstaining, prompt-only baseline. Match the operations as written, before polynomial normalization."""
from __future__ import annotations

import ast
import collections
import re
from fractions import Fraction as Q

from audit import OUT, write_json
from corpus import EQ, INEQ, OTHER, examples

REVIEW = "review"
SIGNS = re.compile(r"<=|>=|<|>|=")
TYPES = {ast.Add: "add", ast.Sub: "subtract", ast.Mult: "multiply", ast.Div: "divide"}


def classroom_source(text):
    """Make implicit multiplication explicit and preserve the digits after a decimal point."""
    text = re.sub(r"(?<=[0-9)]) *(?=[a-zA-Z(])|(?<=[a-zA-Z]) *(?=\()", "*", text.strip())
    # Python rejects 03. A leading zero in a classroom integer has no effect on its value.
    return re.sub(r"(?<![0-9.])0+(?=[0-9])", "", text)


def parse_side(text, var):
    """Return a rational or the ordered operations enclosing a single occurrence of var."""
    text = classroom_source(text)
    if len(text) > 120 or not re.fullmatch(r"[0-9a-zA-Z.()+*/ -]+", text):
        raise ValueError(text)

    def read(node):
        if isinstance(node, ast.Constant):
            token = ast.get_source_segment(text, node)
            if not re.fullmatch(r"(?:\d+(?:\.\d+)?|\.\d+)", token):
                raise ValueError(text)
            return Q(token)
        if isinstance(node, ast.Name) and node.id == var:
            return []
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.UAdd):
            return read(node.operand)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            a = read(node.operand)
            return -a if isinstance(a, Q) else [*a, ("multiply", Q(-1))]
        if not isinstance(node, ast.BinOp) or type(node.op) not in TYPES:
            raise ValueError(text)
        op = TYPES[type(node.op)]
        a, b = read(node.left), read(node.right)
        if isinstance(a, Q) and isinstance(b, Q):
            if op == "divide":
                return a/b
            return {"add": a+b, "subtract": a-b, "multiply": a*b}[op]
        if isinstance(b, Q):
            if op in {"multiply", "divide"} and not b:
                raise ValueError("Zero scale")
            return [*a, (op, b)]
        if not isinstance(a, Q) or op == "divide" or (op == "multiply" and not a):
            raise ValueError("Unsupported operation")
        return [*b, ("reverse_subtract" if op == "subtract" else op, a)]

    return read(ast.parse(text, mode="eval").body)


def inspect_relation(left, sign, right, var, *, scalar=False):
    # The linear DSL declares a scalar. Public prompts may instead use
    # function notation, as in f(3) > 0. The spelling alone cannot decide.
    if not scalar and any(re.search(r"[a-zA-Z]\s*\(", side) for side in (left, right)):
        raise ValueError("Possible function application")
    a, b = parse_side(left, var), parse_side(right, var)
    swap = isinstance(a, Q)
    ops, target = (b, a) if swap else (a, b)
    if not isinstance(ops, list) or not isinstance(target, Q):
        raise ValueError("Expected a variable on just one side")
    if sign != "=":
        label = INEQ if len(ops) == 1 else OTHER
    else:
        kinds = ["scale" if op in ("multiply", "divide") else "shift" for op, _ in ops]
        label = EQ if sorted(kinds) == ["scale", "shift"] else OTHER
    return label, ops, target, swap


def route(prompt):
    """Only direct solve commands with a recognizable equation. No source ID, grade or answer."""
    text = " ".join(prompt.split()).replace("≤", "<=").replace("≥", ">=").replace("−", "-")
    text = text.replace(r"\leq", "<=").replace(r"\geq", ">=")
    if len(text) > 600:
        return REVIEW
    if len(SIGNS.findall(text)) == 2 and re.search(r"\b(system|simultaneous|pair of equations)\b", text, re.I):
        return OTHER
    if len(SIGNS.findall(text)) != 1 or not re.match(r"^(?:mentally )?(solve|find|determine)\b", text, re.I):
        return REVIEW
    # An equation shown in math delimiters or introduced by a colon. Do not infer a story model.
    text = re.sub(r" for [a-z]\.$", "", text)
    if r"\(" in text:
        spans = [s for s in re.findall(r"\\\((.*?)\\\)", text) if SIGNS.search(s)]
        if len(spans) != 1:
            return REVIEW
        body = spans[0].replace(r"\left", "").replace(r"\right", "").replace(r"\text-", "-")
        body = re.sub(r"\\frac\{(\d+)\}\{(\d+)\}|\\frac(\d)(\d)",
                      lambda m: f"({m[1] or m[3]}/{m[2] or m[4]})", body)
    else:
        body = re.split(r":|\bif\b|^Solve for [a-z]\. |^Solve ", text)[-1].strip().rstrip("?.")
    if not re.fullmatch(r"[0-9a-z.()+*/ <>=-]+", body):
        return REVIEW
    var_names = re.findall(r"[a-z]", body)
    if not var_names or re.search(r"[a-z]{2}", body):
        return REVIEW
    if len(SIGNS.findall(body)) != 1:
        return REVIEW
    left, right = SIGNS.split(body)
    if len(set(var_names)) > 1 or (var_names[0] in left and var_names[0] in right):
        return OTHER
    try:
        return inspect_relation(left, SIGNS.search(body)[0], right, var_names[0])[0]
    except (ValueError, SyntaxError, ZeroDivisionError):
        return REVIEW


def run():
    from holdout import holdout
    from rank import controls

    results = []
    for stage, rows in [("pilot", examples()), ("fresh", holdout()), ("controls", list(controls()))]:
        counts = collections.Counter()
        for row in rows:
            choice = route(row.prompt)
            state = "review" if choice == REVIEW else "correct" if choice == row.target else "incorrect"
            counts[state] += 1
            results.append(dict(id=row.id, stage=stage, target=row.target, choice=choice, state=state))
        print(stage, dict(counts))
    write_json(OUT / "structural.json", results)


if __name__ == "__main__":
    run()

"""Translate a small polynomial DSL fragment to terms for Mathlib's ring tactic.

Leave the operations as written. Only Rust produces coefficients. The output
array is low degree first, whereas the input constructor takes high degree first.
"""
from __future__ import annotations

import ast
from dataclasses import dataclass
import re

from structure import classroom_source

POLY = re.compile(r'(?:[0-9 .+*/^(),\-]|"[0-9a-zA-Z .+*^()\-]+"|P|F|mul|add|sub|at|pow)+')
LITERAL = re.compile(r"(?:0|[1-9][0-9]{0,60})(?:\.[0-9]{1,60})?")
OPS = {ast.Add: ("+", "add"), ast.Sub: ("-", "add"), ast.Mult: ("*", "multiply"),
       ast.Div: ("/", "multiply")}


@dataclass(frozen=True)
class Term:
    text: str
    var: str | None = None


def coefficients(terms):
    """Denote ascending coefficients in Lean. No symbolic simplification here."""
    return "(" + (" + ".join(f"({v}) * x ^ {i}" for i,v in enumerate(terms)) or "0") + ")"


def polynomial(dsl):
    if not POLY.fullmatch(dsl) or len(dsl) > 512 or "**" in dsl or "//" in dsl:
        raise ValueError("Outside the polynomial expression grammar")
    guards, actions = [], {"polynomial"}

    def binary(op, left, right):
        if left.var and right.var and left.var != right.var:
            raise ValueError("Different variables")
        if op == "/":
            if right.var:
                raise ValueError("Variable denominator needs its own domain proof")
            if right.text == "0":
                raise ValueError("Division by zero")
            guards.append(f"({right.text} : ℝ) ≠ 0")
        return Term(f"({left.text} {op} {right.text})", left.var or right.var)

    def power(base, exp):
        if not isinstance(exp, ast.Constant) or type(exp.value) is not int or not 1 <= exp.value <= 12:
            raise ValueError("Require a small positive integer exponent")
        return Term(f"({base.text} ^ {exp.value})", base.var)

    def parse(text, quoted=False):
        text = text.strip().replace("^","**")
        try:
            tree = ast.parse(text, mode="eval")
        except (ValueError, SyntaxError) as exc:
            raise ValueError("Unsupported polynomial syntax") from exc

        def read(n):
            if isinstance(n, ast.Constant):
                token = ast.get_source_segment(text, n)
                if token and LITERAL.fullmatch(token):
                    return Term(token)
            if quoted and isinstance(n, ast.Name) and re.fullmatch("[a-zA-Z]",n.id):
                return Term("x", n.id)
            if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
                term = read(n.operand)
                return Term(f"(-{term.text})", term.var)
            if isinstance(n, ast.BinOp):
                if isinstance(n.op, ast.Pow):
                    return power(read(n.left), n.right)
                if type(n.op) in OPS:
                    return binary(OPS[type(n.op)][0], read(n.left), read(n.right))
            if quoted or not isinstance(n, ast.Call) or n.keywords:
                raise ValueError("Unsupported polynomial operation")
            fn, args = n.func, n.args
            if isinstance(fn, ast.Name) and fn.id == "P" and 1 <= len(args) <= 13:
                if len(args)==1 and isinstance(args[0], ast.Constant) and isinstance(args[0].value, str):
                    raw = args[0].value.replace("**", "^")
                    term = parse(classroom_source(raw), True)
                    return Term(term.text, term.var or "x")
                terms = [read(arg) for arg in args]
                if any(t.var for t in terms):
                    raise ValueError("Coefficients must be constants")
                return Term(coefficients(t.text for t in reversed(terms)), "x")
            if isinstance(fn, ast.Name) and fn.id=="F" and len(args)==2:
                return binary("/", read(args[0]), read(args[1]))
            if isinstance(fn, ast.Attribute) and len(args)==1:
                left = read(fn.value)
                if fn.attr == "pow":
                    return power(left,args[0])
                if fn.attr in ("mul","add","sub"):
                    return binary({"mul":"*", "add":"+", "sub":"-"}[fn.attr], left, read(args[0]))
                if fn.attr=="at" and left.var:
                    arg = read(args[0])
                    actions.add("compose" if arg.var else "expr")
                    return Term(f"((fun x : ℝ => {left.text}) ({arg.text}))", arg.var)
            raise ValueError("Unsupported polynomial function")

        return read(tree.body)

    term = parse(dsl)
    return term, actions, list(dict.fromkeys(guards))

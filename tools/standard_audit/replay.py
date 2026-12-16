"""Cross-check the shipped Rust steps and an independent Python route for each generated problem.

    python3 tools/standard_audit/replay.py '3x+2=5'
    python3 tools/standard_audit/replay.py '7/2=(-3/4)*(x-2/3)'
    python3 tools/standard_audit/replay.py --audit
"""
from __future__ import annotations

import argparse
import ast
import operator
import copy
import json
import re
import subprocess
from fractions import Fraction as Q

from audit import HERE, OUT, REVERSE, WASM, cases, comparison, digest, write_json
from structure import classroom_source, inspect_relation


def linear(ops):
    """An expression is a pair (coefficient of x, constant)."""
    if isinstance(ops, Q):
        return (Q(0), ops)
    a, b = Q(1), Q(0)
    for op, n in ops:
        if op == "add":
            b += n
        elif op == "subtract":
            b -= n
        elif op == "reverse_subtract":
            a, b = -a, n-b
        elif op == "divide":
            a, b = a/n, b/n
        elif op == "multiply":
            a, b = a*n, b*n
        else:
            raise ValueError(op)
    return a, b


def show(pair):
    a, b = pair
    if not a:
        return str(b)
    term = {Q(1): "x", Q(-1): "-x"}.get(a, f"({a})*x" if a.denominator != 1 else f"{a}x")
    return term if not b else f"{term} {'+' if b > 0 else '-'} {abs(b)}"


def propose(statement):
    left, sign, right = statement
    _, ops, bound, swap = inspect_relation(left, sign, right, "x", scalar=True)
    steps = []
    if swap:
        sign = REVERSE[sign]
        steps.append(dict(rule="swap", operand=None, after=[right, sign, left]))
    # Undo the outer operation first. Grouping determines which move to teach.
    for i in reversed(range(len(ops))):
        op, n = ops[i]
        if op in ("add", "subtract"):
            change = -n if op == "add" else n
            rule = "subtract" if change < 0 else "add"
            n = abs(change)
            bound += change
        elif op == "reverse_subtract":
            rule, bound, sign = "subtract_from", n-bound, REVERSE[sign]
        else:
            rule = "divide" if op == "multiply" else "multiply"
            bound = bound/n if op == "multiply" else bound*n
            if n < 0:
                sign = REVERSE[sign]
        steps.append(dict(rule=rule, operand=str(n), after=[show(linear(ops[:i])), sign, str(bound)]))
    return steps


def graph(sign, bound):
    if sign == "=":
        return None
    return [str(bound), "left" if sign.startswith("<") else "right", "closed" if "=" in sign else "open"]


def constant_answer(variable, outcome):
    if outcome not in ("all", "empty"):
        raise ValueError("Unknown constant comparison result")
    pieces = [dict(low=None, high=None, low_in=False, high_in=False)] if outcome == "all" else []
    return dict(kind="region", value=dict(letter=variable, pieces=pieces))


def expression(text, variable):
    """Read an independent syntax tree. Keep every arithmetic operation and explicit divisor."""
    source = classroom_source(text)
    if len(source) > 1024 or not re.fullmatch(r"[0-9a-zA-Z.()+*/ -]+", source):
        raise ValueError("Unsupported syntax")

    def visit(node):
        if isinstance(node, ast.Name) and node.id == variable:
            return "X"
        if isinstance(node, ast.Constant):
            literal = ast.get_source_segment(source, node)
            if re.fullmatch(r"(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)",literal):
                return str(Q(literal))
        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op,ast.UAdd):
                return visit(node.operand)
            if isinstance(node.op,ast.USub):
                return visit(node.operand) + " neg"
        if isinstance(node,ast.BinOp):
            op = {ast.Add:"+",ast.Sub:"-",ast.Mult:"*",ast.Div:"/"}.get(type(node.op))
            if op:
                return f"{visit(node.left)} {visit(node.right)} {op}"
        raise ValueError("Unexpected operator or variable")

    return visit(ast.parse(source,mode="eval").body)


def affine(text, variable):
    """Exact arithmetic on the original syntax, including repeated variable terms."""
    stack = []
    for token in expression(text, variable).split():
        if token == "X":
            stack.append((Q(1), Q(0), True))
        elif token == "neg":
            a, b, x = stack.pop()
            stack.append((-a, -b, x))
        elif token in ("+", "-", "*", "/"):
            c, d, y = stack.pop()
            a, b, x = stack.pop()
            if token == "+":
                pair = a+c, b+d
            elif token == "-":
                pair = a-c, b-d
            elif token == "*" and not (x and y):
                pair = a*d+b*c, b*d
            elif token == "/" and not y:
                pair = a/d, b/d
            else:
                # A canceled variable is still a syntactic variable. Do not
                # widen the domain by reducing it before checking products.
                raise ValueError("Nonlinear operation or variable divisor")
            stack.append((*pair, x or y))
        else:
            stack.append((Q(0), Q(token), False))
    (value,) = stack
    return value[:2]


def number(arg):
    if (not isinstance(arg, str) or len(arg) > 235 or
            not re.fullmatch(r"-?(?:[0-9]+(?:/[0-9]+)?|[0-9]*\.[0-9]+)", arg)):
        raise ValueError("Expected a single rational operand")
    return Q(arg)


def read(line, var="x"):
    if not isinstance(line, list) or len(line) != 3 or not all(isinstance(s, str) for s in line):
        raise ValueError("Expected two expressions and a relation")
    l, op, r = line
    if op not in REVERSE:
        raise ValueError(op)
    return affine(l, var), op, affine(r, var)


def verify(original, steps, rust, ray, variable="x"):
    """Check a proposed path from the caller's statement, never from a model-supplied 'Given'."""
    try:
        return replay(original, steps, rust, ray, variable)
    except (ValueError, TypeError, SyntaxError, KeyError, ZeroDivisionError, IndexError, RecursionError):
        return False


def replay(original, steps, rust, ray, variable="x"):
    left, op, right = read(original, variable)
    if (not isinstance(steps, list) or len(steps) > 16 or
            not re.fullmatch(r"[a-zA-Z]", variable) or variable not in original[0]+original[2]):
        return False
    if not isinstance(rust, dict):
        return False
    for step in steps:
        if not isinstance(step, dict) or set(step) != {"rule", "operand", "after"}:
            return False
        rule, arg = step["rule"], step["operand"]
        if rule == "swap" and arg is None:
            expected = right, REVERSE[op], left
        elif rule == "simplify" and arg is None:
            expected = left, op, right
        elif rule == "subtract_term":
            factor = number(arg)
            if not factor:
                return False
            expected = (left[0]-factor, left[1]), op, (right[0]-factor, right[1])
        else:
            n = number(arg)
            # These rules apply the same invertible affine map on both sides.
            maps = {"add": (1, n), "subtract": (1, -n), "subtract_from": (-1, n),
                    "multiply": (n, 0), "divide": (1/n if n else 0, 0)}
            slope, offset = maps.get(rule, (0, 0))
            if not slope:
                return False

            def apply(pair):
                return slope * pair[0], slope * pair[1] + offset

            expected = apply(left), REVERSE[op] if slope < 0 else op, apply(right)
        left, op, right = read(step["after"], variable)
        if (left, op, right) != expected:
            return False
    last = steps[-1]["after"] if steps else original
    if rust.get("kind") == "region":
        if ray is not None or left[0] != right[0]:
            return False
        if steps and (left[0] or op != "=" or number(last[0]) != left[1] or number(last[2]) != right[1]):
            return False
        test = {"=": operator.eq, "<": operator.lt, ">": operator.gt, "<=": operator.le, ">=": operator.ge}
        verdict = "all" if test[op](left[1], right[1]) else "empty"
        return rust == constant_answer(variable, verdict)
    # An isolated source may have its original bound grouped in parentheses.
    bound = last[2]
    if (not steps or len(steps) == 1 and steps[0]["rule"] == "swap") and bound in original[::2]:
        if bound.startswith("(") and bound.endswith(")"):
            bound = bound[1:-1]
    if last[0] != variable or number(bound) != right[1] or right[0]:
        return False
    return rust == comparison(variable, op, right[1]) and ray == graph(op, right[1])


def rust_steps(batch):
    proc = subprocess.run(["node", str(HERE / "engine.mjs"), "--linear"], input=json.dumps(batch),
                          capture_output=True, text=True, timeout=120, check=True)
    for req, res in zip(batch, json.loads(proc.stdout), strict=True):
        if not res["ok"]:
            raise ValueError(f"{req['statement']} failed replay in Rust. {res['error']}")
        d = res["derivation"]
        if (d["outcome"] not in ("isolated", "all", "empty") or
                (d["outcome"] != "isolated" and d["answer"] != constant_answer(d["variable"], d["outcome"])) or
                (d["outcome"] == "isolated") != (d["answer"]["kind"] == "comparison") or
                not verify(d["input"], d["steps"], d["answer"], d["shade"], d["variable"])):
            raise ValueError(f"No independently verified derivation for {req['statement']}")
        yield d


def demonstrate(raw):
    d, = rust_steps([dict(statement=raw)])
    return dict(**d, dsl=f'isolate({json.dumps(raw, ensure_ascii=False)})')


def audit():
    summary = json.loads((OUT / "algebra-summary.json").read_text())
    if summary["wasm_sha256"] != digest(WASM):
        raise ValueError("Re-run audit.py with the current WASM")
    rows = list(cases())
    checked = 0
    with (OUT / "algebra.jsonl").open(encoding="utf8") as log:
        for start in range(0, len(rows), 256):
            batch = []
            for case in rows[start:start + 256]:
                row = json.loads(next(log))
                original = [case.left, case.op, case.right]
                if row["input"] != original or row["tests"][0]["dsl"] != case.checks()[0][0]:
                    raise ValueError("Mismatched evidence")
                candidate = propose(original)
                if not verify(original, candidate, row["tests"][0]["actual"], graph(case.solution_op, case.bound)):
                    raise ValueError(f"Replay failed for {original}")
                batch.append(dict(statement=" ".join(original), steps=candidate))
            for case, d in zip(rows[start:start + 256], rust_steps(batch), strict=True):
                if (d["input"] != [case.left, case.op, case.right] or d["answer"] != case.checks()[0][1]
                        or d["shade"] != graph(case.solution_op, case.bound)):
                    raise ValueError(f"Generated route disagrees with the source case {case}")
                checked += 1
        if log.read():
            raise ValueError("Unexpected trailing rows")
    demos = [demonstrate(s) for s in ("3x+2=5", "7/2=(-3/4)*(x-2/3)", "-2/3*x>=5/6", "14>15-x")]
    easy, grouped, inequality, _ = demos
    mutants = {}
    for name, example in [("operand", easy), ("line", easy), ("unfinished", easy), ("first", easy),
                          ("zero", easy), ("answer", grouped), ("sign", inequality), ("dot", inequality),
                          ("ray", inequality), ("unknown", easy)]:
        item = copy.deepcopy(example)
        steps = item["steps"]
        if name == "operand":
            steps[0]["operand"] = "99"
        elif name == "line":
            steps[0]["after"][2] = "7"
        elif name == "unfinished":
            steps.pop()
        elif name == "first":
            item["input"][0] = "3x-2"
        elif name == "zero":
            steps[-1]["operand"] = "0"
        elif name == "answer":
            item["answer"] = comparison("x", "=", Q(4))
        elif name == "sign":
            steps[-1]["after"][1] = ">="
        elif name == "dot":
            item["shade"][2] = "open"
        elif name == "ray":
            item["shade"][1] = "right"
        else:
            steps[0]["rule"] = "assume"
        mutants[name] = not verify(item["input"], steps, item["answer"], item["shade"])
    if not all(mutants.values()):
        raise ValueError(mutants)
    write_json(OUT / "replay.json", dict(wasm=digest(WASM), checked=checked, proposed=checked, rejected=mutants, examples=demos))
    print(f"Replayed {checked} paths. Rejected {sum(mutants.values())} corruptions.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--audit", action="store_true")
    mode.add_argument("relation", nargs="?")
    args = parser.parse_args()
    if args.audit:
        audit()
    else:
        try:
            print(json.dumps(demonstrate(args.relation), indent=2, ensure_ascii=False))
        except (ValueError, SyntaxError, ZeroDivisionError) as exc:
            parser.error(f"Unsupported relation. Try 3x+2=5. {exc}")

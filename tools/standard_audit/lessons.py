"""Verify the production path and export the exact traces for the Lean checker."""
from __future__ import annotations

import argparse
import ast
import json
import operator
import re
import subprocess
from collections import Counter
from fractions import Fraction as Q

from audit import Case, HERE, OUT, ROOT, WASM, NUMBERS, REVERSE, cases, digest, write_json
from replay import graph, verify
from structure import classroom_source


def request(c, prompt):
    original = [c.left, c.op, c.right]
    s, v, n = c.solution_op, c.variable, c.bound
    code = "MA.7.AR.2." + ("2" if s == "=" else "1")
    return dict(original=original, variable=v, code=code, correct=f"{v} {s} {n}", wrong=f"{v} {s} {n+1}",
                alternate=f"{2*n.numerator}/{2*n.denominator} {REVERSE[s]} {v}",
                model=f"{c.right} {REVERSE[c.op]} {c.left}", prompt=prompt,
                expected=c.checks()[0][1], shade=graph(s,n))


def check_batch(rows, prompt="words"):
    requests = [request(c, prompt) for c in rows]
    result = subprocess.run(["node", str(HERE / "lessons.mjs")], input=json.dumps(requests),
                            text=True, capture_output=True, check=True, timeout=120)
    for req, res, case in zip(requests, json.loads(result.stdout), rows, strict=True):
        d = res.get("derivation")
        res["tests"]["independent"] = bool(d and d["variable"] == req["variable"] and
            verify(req["original"], d["steps"], d["answer"], d["shade"], req["variable"]))
        record = dict(original=req["original"], family=case.family, kind=prompt, **res)
        if prompt == "symbols" and len(case.parameters) == 1:
            record["source_id"] = case.parameters[0]
        yield record


def constants():
    """The listed families with zero scale, outside the point and ray tasks."""
    for q in NUMBERS:
        for r in NUMBERS:
            for expression, value in [(f"0*x+({q})", Q(q)), (f"0*x-({q})", -Q(q)),
                                      (f"0*(x+({q}))", 0), (f"0*(x-({q}))", 0)]:
                verdict = "all" if value == Q(r) else "empty"
                yield [expression, "=", r], verdict
                yield [r, "=", expression], verdict
        for op, test in [("<", operator.lt), (">", operator.gt), ("<=", operator.le), (">=", operator.ge)]:
            yield ["0*x", op, q], "all" if test(0, Q(q)) else "empty"
            yield [q, op, "0*x"], "all" if test(Q(q), 0) else "empty"


def undefined():
    for q in NUMBERS:
        for sign in ("<", ">", "<=", ">="):
            yield ["x/0", sign, q], "invalid"
            yield [q, sign, "x/0"], "invalid"


def check_edges(cases):
    requests = [dict(original=line, expected=goal) for line, goal in cases]
    result = subprocess.run(["node", str(HERE / "lessons.mjs"), "--edges"], input=json.dumps(requests),
                            text=True, capture_output=True, check=True, timeout=120)
    for request, res in zip(requests, json.loads(result.stdout), strict=True):
        d = res.get("derivation")
        if d:
            res["tests"]["region"] = d["answer"] == constant_answer("x", request["expected"])
        yield dict(**request, **res)


def constant_answer(variable, outcome):
    if outcome not in ("all", "empty"):
        raise ValueError("Unknown constant comparison result")
    pieces = [dict(low=None, high=None, low_in=False, high_in=False)] if outcome == "all" else []
    return dict(kind="region", value=dict(letter=variable, pieces=pieces))


def edges(out_dir):
    data = list(check_edges([*constants(), *undefined()]))
    groups, passed = Counter(), Counter()
    with (out_dir/"edges.jsonl").open("w", encoding="utf8") as out, (out_dir/"constant-traces.txt").open("w") as traces:
        for row in data:
            kind = row["expected"]
            groups[kind] += 1
            out.write(json.dumps(row, ensure_ascii=False)+"\n")
            if all(row["tests"].values()):
                passed[kind] += 1
                if kind != "invalid":
                    traces.write(encode(row)+"\n")
    write_json(out_dir/"edges.json", dict(wasm=digest(WASM), groups=groups, passed=passed,
                                         evidence=digest(out_dir/"edges.jsonl"), traces=digest(out_dir/"constant-traces.txt")))
    print("Degenerate and undefined inputs", dict(passed))
    return groups != passed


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


def encode(row):
    """Normalize the actual lines, operands, answer and graph separately for Linear.lean.

    Never generate an after-line from a move here. A wrong line, operand,
    endpoint, dot, direction or final answer must reach the checker unchanged.
    """
    d = row["derivation"]
    var = d["variable"]
    if row["original"] != d["input"]:
        raise ValueError("Assignment differs from the supplied certificate")

    def relation(line):
        left, op, right = line
        if op not in REVERSE:
            raise ValueError("Unexpected order sign")
        return f"{op} {expression(left,var)} ; {expression(right,var)}"

    parts = [relation(row["original"])]
    if d["outcome"] != "isolated":
        if (d["outcome"] != row.get("expected") or d["shade"] is not None or d["steps"] or
                d["answer"] != constant_answer(var, d["outcome"])):
            raise ValueError("Unexpected constant solution")
        return parts[0] + " | " + d["outcome"]
    for move in d["steps"]:
        operand = move["operand"]
        parts.append(f"{move['rule']} {Q(operand) if operand is not None else '_'} " + relation(move["after"]))
    last = d["steps"][-1]["after"] if d["steps"] else d["input"]
    value = d["answer"]["value"]
    if (d["answer"]["kind"] != "comparison" or value["left"] != {var: "1"}
            or set(value["right"]) - {""} or last[0] != var):
        raise ValueError("Malformed isolated answer")
    op = {"≤": "<=", "≥": ">="}.get(value["op"], value["op"])
    endpoint = Q(value["right"].get("", "0"))
    shade = " ".join(d["shade"]) if d["shade"] else "none"
    parts.append(f"{op} {endpoint} {shade}")
    return " | ".join(parts)


def zero_offsets():
    for q in NUMBERS:
        for expr in ("x+0","x-0","0+x","0-x"):
            for sign in ("<", "<=", ">", ">="):
                neg = expr == "0-x"
                op = REVERSE[sign] if neg else sign
                b = -Q(q) if neg else Q(q)
                yield Case("zero offset",expr,sign,q,op,b)
                yield Case("zero offset",q,sign,expr,REVERSE[op],b)


def tickets():
    for p in (2,3,5,8):
        for cents in (25,100,245):
            for price in (350,600,1250):
                for sign in (1,-1):
                    for each in (False,True):
                        change = ("+" if sign == 1 else "-") + str(Q(cents,100))
                        total = str(Q(price*p + sign*cents*(p if each else 1),100))
                        expr = f"{p}*(x{change})" if each else f"{p}*x{change}"
                        for a,b in [(expr,total),(total,expr)]:
                            yield Case("per ticket" if each else "per order",a,"=",b,"=",Q(price,100))


def temperatures():
    """A signed time relative to noon and a rate with or without an offset."""
    for time in ("-3/2","-1","0.25","4/3"):
        for delta in ("-7/3","-1/2","1/4","4"):
            for target in NUMBERS:
                for grouped in (False, True):
                    p, q, r = map(Q, (time, delta, target))
                    change = ("+" if q > 0 else "-") + str(abs(q))
                    expr = f"({p})*(x{change})" if grouped else f"({p})*x{change}"
                    yield Case("forecast" if grouped else "noon",expr,"=",target,"=",r/p-q if grouped else (r-q)/p)


def external():
    """Every previously labeled positive. Selection does not depend on this solver succeeding."""
    for file in ["external.json","fresh.json"]:
        data = json.loads((OUT / file).read_text())
        if data["wasm"] != digest(WASM):
            raise ValueError("Run corpus.py and holdout.py with the current build first")
        for row in data["rows"]:
            if row["target"] not in ("MA.7.AR.2.1","MA.7.AR.2.2"):
                continue
            item = row["tests"][0]
            eq = re.fullmatch(r'Equation\(P\("([^"]+)"\),P\("([^"]+)"\)\)\.solvedFor\("([a-z])"\)', item["dsl"])
            order = re.fullmatch(r'Inequality\(P\("([^"]+)"\),"([<>]=?)",P\("([^"]+)"\)\)\.solvedFor\("([a-z])"\)', item["dsl"])
            if eq and row["target"].endswith(".2"):
                a,b,x = eq.groups()
                op = "="
            elif order and row["target"].endswith(".1"):
                a,op,b,x = order.groups()
            else:
                raise ValueError(f"Check the transcription for {row['id']}")
            expected = item["expected"]["value"]
            solved = {"≤":"<=", "≥":">="}.get(expected["op"], expected["op"])
            yield Case(row["source"], a.strip(),op,b.strip(),solved,Q(expected["right"].get("","0")),x,
                       parameters=(row["id"],))


def run(with_external=False, components=False, fetch=False, *, out=OUT):
    out.mkdir(parents=True,exist_ok=True)
    tests, passed, first, groups, good = Counter(), Counter(), {}, Counter(), Counter()
    sets = [("grid", list(cases()), "words"), ("zero", list(zero_offsets()), "words"),
            ("tickets", list(tickets()), "tickets"), ("temperature",list(temperatures()),"temperature")]
    if with_external or components:
        sets.append(("external", list(external()), "symbols"))
        if len(sets[-1][1]) != 991:
            raise ValueError("Unexpected external split")
    if components:
        import order_components
        extras = order_components.build(sets[-1][1], fetch)
        sets.append(("order", extras, "symbols"))
    with (out/"lessons.jsonl").open("w",encoding="utf8") as stream, (out/"traces.txt").open("w") as traces:
        for name, samples, prompt in sets:
            for start in range(0,len(samples),256):
                for row in check_batch(samples[start:start+256],prompt):
                    groups[name] += 1
                    for key, ok in row["tests"].items():
                        tests[key] += 1
                        passed[key] += int(ok)
                        if not ok:
                            first.setdefault(key, row["original"])
                    good[name] += int(all(row["tests"].values()))
                    stream.write(json.dumps({"group":name, **row},ensure_ascii=False)+"\n")
                    if row["tests"]["independent"]:
                        traces.write(encode(row)+"\n")
            print(name, good[name], "/", groups[name],flush=True)
    result = dict(wasm=digest(WASM), grader=digest(ROOT/"web/core.js"), traces=digest(out/"traces.txt"),
                  evidence=digest(out/"lessons.jsonl"), groups=groups, passed=good,
                  tests=tests, passed_tests=passed, first_failures=first)
    if components:
        result["order"] = digest(OUT/"order-components.json")
    write_json(out/"lessons.json", result)
    print("First failures",first)
    return int(edges(out) or bool(first))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--external", action="store_true", help="Include previously labeled linear-test tasks from corpus.py and holdout.py")
    parser.add_argument("--components", action="store_true", help="Add one-step MathFish components alongside the external set")
    parser.add_argument("--fetch", action="store_true", help="Fetch missing pinned MathFish files for --components")
    args = parser.parse_args()
    raise SystemExit(run(args.external, args.components, args.fetch))

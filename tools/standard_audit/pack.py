"""Check generated items, wrong keys and typed responses through the serialized Rust report.

The equation tree comes from the input. The DSL and proposed answer are separate.
The inequality branch uses the existing region check, which has no accompanying math tree.
"""
from __future__ import annotations

import argparse
import ast
import json
import subprocess
import sys
from collections import Counter, defaultdict
from fractions import Fraction as Q

from audit import HERE, OUT, REVERSE, ROOT, WASM, cases, digest, write_json


def tree(text):
    """Translate the generator's small explicit syntax, keeping the operation order and exact decimals."""
    def read(node):
        if isinstance(node, ast.Name) and node.id == "x":
            return "x"
        if isinstance(node, ast.Constant):
            number = Q(ast.get_source_segment(text, node))
            if number.denominator == 1:
                return number.numerator
            return ["Rational", number.numerator, number.denominator]
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return ["Subtract", 0, read(node.operand)]
        if isinstance(node, ast.BinOp):
            op = {ast.Add: "Add", ast.Sub: "Subtract", ast.Mult: "Multiply", ast.Div: "Divide"}
            return [op[type(node.op)], read(node.left), read(node.right)]
        raise ValueError(text)
    return read(ast.parse(text, mode="eval").body)


def bind(node, given):
    """Write all integer leaves as givens so the pack can track their origin."""
    if node == "x":
        return node, 'P("x")'
    if type(node) is int:
        key = "n" + str(len(given))
        given[key] = node
        return ["Given", key], "given." + key
    op, left, right = node
    a, lhs = bind(left, given)
    b, rhs = bind(right, given)
    symbol = {"Add": "+", "Subtract": "-", "Multiply": "*", "Divide": "/", "Rational": "/"}[op]
    return [op, a, b], f"({lhs} {symbol} {rhs})"


def probe(case, literals=False):
    original = f"{case.left} {case.op} {case.right}"
    bound, op = case.bound, case.solution_op
    check = case.checks()[1][0]
    if op == "=":
        spec = {"operation": "solve", "domain": "real", "variable": "x",
                "statement": ["Equal", tree(case.left), tree(case.right)]}
        answer, wrong, equivalent = str(bound), str(bound + 1), f"{bound.numerator * 2}/{bound.denominator * 2}"
        item = dict(text={"en": "Solve {math}. Give the value of x."}, math=spec)
        if not literals:
            given = {}
            left, lhs = bind(spec["statement"][1], given)
            right, rhs = bind(spec["statement"][2], given)
            spec["statement"] = ["Equal", left, right]
            item["given"] = given
            check = f"solve({lhs} - {rhs})"
    else:
        answer, wrong, equivalent = f"x {op} {bound}", f"x {REVERSE[op]} {bound}", f"{bound} {REVERSE[op]} x"
        item = dict(text={"en": f"Solve \\({original}\\). Give x alone."}, show_as="math")
    item.update(check=check, answer=answer)
    return (dict(problem=item, responses=[answer, wrong, equivalent, original]),
            dict(problem={**item, "answer": wrong}))


def engine_items(requests):
    process = subprocess.run(["node", str(HERE / "engine.mjs"), "--items"], check=True,
                             input=json.dumps(requests), capture_output=True, text=True, timeout=120)
    items = json.loads(process.stdout)
    if len(items) != len(requests):
        raise ValueError("Missing pack results")
    return items


def graphs():
    """Exercise actual answer drawings separately from the typed student answers."""
    sys.path.insert(0, str(ROOT / "src"))
    import pack_file
    sys.path.pop(0)
    OUT.mkdir(parents=True, exist_ok=True)
    rows = [case for case in cases() if case.op != "="]
    stats, failures = defaultdict(Counter), {}
    for start in range(0, len(rows), 128):
        variants = []
        for row in rows[start:start+128]:
            item = probe(row)[0]["problem"]
            bound, op = row.bound, row.solution_op
            side, reverse = ("left", "right") if op.startswith("<") else ("right", "left")
            dot, flip = ("closed", "open") if "=" in op else ("open", "closed")
            line = [int(bound)-4, int(bound)+4]
            for kind, point, ray, edge in [("correct", bound, side, dot), ("ray", bound, reverse, dot),
                                           ("endpoint", bound, side, flip), ("position", bound+1, side, dot)]:
                key = dict(line=line, shade=[[str(point), ray, edge]])
                pack_file._check_line(key, "audit", ["en"])
                variants.append((kind, dict(problem={**item, "figure": dict(line=line), "key_figure": key})))
        answers = engine_items([req for _, req in variants])
        for (kind, req), res in zip(variants, answers, strict=True):
            result = stats[kind]
            result["total"] += 1
            result["wasm_ok"] += int(res["rust"])
            flagged = any(r["notes"] for r in res["drawing"])
            result["drawing_flagged"] += int(flagged)
            combined = res["rust"] and not res["drawing"]
            result["combined_clean"] += int(combined)
            # Once Rust rejects an item there need not be a drawable JS
            # result. Require a specific key error in the WASM report itself.
            rejected = not res["rust"] and any("number-line answer" in e for e in res["errors"])
            result["rust_rejected"] += int(rejected)
            if not (combined if kind == "correct" else rejected):
                failures.setdefault(kind, dict(request=req, result=res))
    result = dict(wasm=digest(WASM), counts=stats, first_failures=failures)
    write_json(OUT / "graphs.json", result)
    print(json.dumps(result, indent=2))
    return int(bool(failures))


def run(literals=False):
    name = "pack-literals" if literals else "pack"
    OUT.mkdir(parents=True, exist_ok=True)
    rows = list(cases())
    counters, unexpected = defaultdict(Counter), {}
    with (OUT / (name + ".jsonl")).open("w", encoding="utf8") as log:
        for start in range(0, len(rows), 128):
            batch = rows[start:start+128]
            requests = [request for row in batch for request in probe(row, literals)]
            items = engine_items(requests)
            for i, case in enumerate(batch):
                answer, wrong, equivalent, original = requests[2*i]["responses"]
                right, bad = items[2*i:2*i+2]
                grades = right["grades"]
                tests = dict(key=right["rust"], wrong_key=not bad["rust"] and bool(bad["errors"]),
                             accepts=grades[answer] == "right", rejects=grades[wrong] == "notYet",
                             equivalent=grades[equivalent] == "right")
                kind = "equation" if case.op == "=" else "inequality"
                counts = counters[kind]
                counts["total"] += 1
                counts.update({k: int(v) for k, v in tests.items()})
                counts["original_credited"] += int(grades[original] == "right")
                record = dict(input=original, key=answer, wrong=wrong, equivalent=equivalent,
                              tests=tests, grades=grades, errors=right["errors"], doubts=right["doubts"])
                log.write(json.dumps(record, ensure_ascii=False) + "\n")
                for key, ok in tests.items():
                    if not ok:
                        unexpected.setdefault(kind + "_" + key, record)
    result = dict(wasm=digest(WASM), counts=counters, first_failures=unexpected)
    write_json(OUT / (name + "-summary.json"), result)
    print(json.dumps(result, indent=2))
    return int(bool(unexpected))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--graphs", action="store_true", help="Test correct and corrupted number line answers")
    group.add_argument("--literals", action="store_true", help="Probe literal authoring and report any doubts")
    args = parser.parse_args()
    raise SystemExit(graphs() if args.graphs else run(args.literals))

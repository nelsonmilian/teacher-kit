"""Fresh production evidence for the three benchmarks of Florida MA.8.AR.2.

Run python3 tools/standard_audit/grade_eight.py with KIT_MATHLIB set to the prepared Lake project.
No previous report, model or dataset is used.
"""
from __future__ import annotations

import argparse
import itertools
import json
import subprocess
import tempfile
from collections import Counter
from fractions import Fraction as Q
from pathlib import Path

import lessons
import power_certificates as certificates
import prove
from lean_checks import MATHLIB, matches_inventory, matches_toolchain
from audit import HERE, OUT, REVERSE, ROOT, WASM, comparison, digest, write_json
from replay import constant_answer, graph

EQUATIONS = "MA.8.AR.2.1"
INEQUALITIES = "MA.8.AR.2.2"
SPELLINGS = ("spaced", "grouped", "compact")
GROUPS = {"both": 675, "classroom": 8, "boundary": 3, "px+q": 432, "px-q": 432,
          "p(x+q)": 432, "p(x-q)": 432}


def literal(q):
    return f"({q.numerator}/{q.denominator})"


def request(group, original, spelling, sign, result, *, prompt="symbols"):
    """Expected answers come from the generating parameters, never from a solver."""
    l, op, r = original
    if isinstance(result, Q):
        outcome = "isolated"
        expected = comparison("x", sign, result)
        shade = graph(sign, result)
        correct = f"x {sign} {result}"
        alternate = f"{2*result.numerator}/{2*result.denominator} {REVERSE[sign]} x"
        wrong = f"x {sign} {result+1}"
    else:
        outcome = result
        expected = constant_answer("x", result)
        shade = None
        correct, wrong = ("(-∞, ∞)", "∅") if result == "all" else ("∅", "(-∞, ∞)")
        alternate = "todos los números reales" if result == "all" else "sin solución"
    return dict(group=group, original=original, spelling=spelling, compact=spelling != "spaced",
                variable="x", outcome=outcome,
                expected=expected, code=EQUATIONS if op == "=" else INEQUALITIES,
                shade=shade, prompt=prompt, model=f"{r} {REVERSE[op]} {l}",
                correct=correct, alternate=alternate, wrong=wrong)


def equations():
    slopes = (Q(-3, 2), Q(-1), Q(0), Q(2, 3), Q(2))
    offsets = (Q(-1, 2), Q(0), Q(5))
    for a, b, c, d in itertools.product(slopes, offsets, slopes, offsets):
        yield from both(a, b, c, d, "both")
    top = 2**95 - 1
    yield from both(Q(top, top-1), Q(2-top, top-3), Q(4-top, top-5), Q(top-6, top-7), "boundary")
    for l, r, answer in [
        ("3(x+1)+5", "2(x-2)", Q(-12)), ("(2x+3)/4", "x/3-5", Q(-69, 2)),
        ("x+x+3", "9", Q(3)), ("2x+1", "3(x+x)-7", Q(2)),
        ("2(x+1)", "2x+2", "all"), ("2(x+1)", "2x+3", "empty"),
        ("3x-2x+5", "x+5", "all"), ("x-x", "1", "empty"),
    ]:
        yield request("classroom", [l, "=", r], "spaced", "=", answer)


def both(a, b, c, d, group):
    result = (d-b)/(a-c) if a != c else ("all" if b == d else "empty")
    for spelling in SPELLINGS:
        def side(slope, offset):
            if spelling == "grouped":
                return f"(({literal(slope)}*x)+{literal(offset)})"
            if spelling == "compact":
                return f"{slope}x+{offset}"
            return f"({slope})*x+({offset})"
        yield request(group, [side(a, b), "=", side(c, d)], spelling, "=", result)


def inequalities():
    grid = itertools.product(("px+q", "px-q", "p(x+q)", "p(x-q)"),
                             (Q(-3, 2), Q(2, 3)), (Q(-5, 4), Q(0), Q(3)),
                             (Q(-1, 2), Q(0), Q(5)), ("<", "<=", ">", ">="),
                             (False, True), SPELLINGS)
    for group, p, q, r, op, right, spelling in grid:
        symbol = "+" if "+" in group else "-"
        change = q if symbol == "+" else -q
        if spelling == "grouped":
            P, Q_, R = map(literal, (p, q, r))
        elif spelling == "compact":
            P, Q_, R = map(str, (p, q, r))
        else:
            P, Q_, R = f"({p})", f"({q})", str(r)
        if "(" in group:
            expr = f"({P}*(x{symbol}{Q_}))" if spelling == "grouped" else f"{P}(x{symbol}{Q_})"
            bound = r/p-change
        else:
            expr = f"{P}x{symbol}{Q_}" if spelling == "compact" else f"{P}*x{symbol}{Q_}"
            if spelling == "grouped":
                expr = f"(({P}*x){symbol}{Q_})"
            bound = (r-change)/p
        sign = REVERSE[op] if right != (p < 0) else op
        original = [R, op, expr] if right else [expr, op, R]
        yield request(group, original, spelling, sign, bound, prompt="words" if spelling == "spaced" else "symbols")


def cases():
    return [*equations(), *inequalities()]


COMMON = {"author", "expanded", "origin", "scope", "replay", "exact", "trace", "ray", "drawing",
          "lesson", "graphKey", "changedKey", "changedPrompt", "changedInput", "changedMove",
          "unfinished", "truncated", "key", "alternate", "wrong", "copied", "independent"}
GRAPH = {"noGraph", "flippedOrder", "endpoint", "side", "dot", "endpointKey", "sideKey", "dotKey"}


def review(req, result):
    tests = result["tests"]
    needed = set(COMMON)
    if req["shade"]:
        needed.update(GRAPH)
    if req["prompt"] == "words":
        needed.update(("noModel", "wrongModel", "solvedModel"))
    if req["outcome"] != "isolated":
        needed.update(("words", "wrongVariable", "point"))
    failed = sorted(k for k in needed | tests.keys() if tests.get(k) is not True)
    if failed:
        raise ValueError(f"{req['original']} failed {failed}: {str(result.get('errors', ''))[:250]}")
    d = result["derivation"]
    if (not d["steps"] or d["outcome"] != req["outcome"] or d["answer"] != req["expected"]
            or d["shade"] != req["shade"] or d["benchmark"] != req["code"]):
        raise ValueError(f"Incorrect result for {req['original']}")
    return lessons.encode(dict(original=req["original"], expected=req["outcome"], derivation=d))


def root_set(exponent, target):
    """Small independent oracle using integer divisibility and exact prime exponents."""
    if target == 0:
        return [{"kind":"rational", "value":"0"}]
    n = abs(target)
    factor = max(i for i in range(1, 16) if n % i**exponent == 0)
    n //= factor**exponent
    signs = [-1, 1] if exponent == 2 else [-1 if target < 0 else 1]
    if n == 1:
        return [{"kind":"rational", "value":str(sign*factor)} for sign in signs]
    if exponent == 2:
        return [{"kind":"radical", "value":{"terms":{str(n):str(sign*factor)}}} for sign in signs]
    powers = []
    for prime in range(2, n+1):
        count = 0
        while n % prime == 0:
            n //= prime
            count += 1
        if count:
            powers.append([{"prime":str(prime)}, str(Q(count, 3))])
    numerator = [[{"imag":False, "powers":powers}, str(signs[0]*factor)]]
    denominator = [[{"imag":False, "powers":[]}, "1"]]
    return [{"kind":"exact", "value":{"num":numerator, "den":denominator}}]


def validate_roots(rows):
    counts = Counter()
    expected = [(e, n, v) for e in (2, 3) for n in range(0 if e == 2 else -125, 226 if e == 2 else 126)
                for v in ("x", "t")]
    for row, (e, n, v) in zip(rows, expected, strict=True):
        text = f"x^{e}={n}" if v == "x" else f"{n} = t^{e}"
        roots = root_set(e, n)
        integer = roots[0]["kind"] == "rational"
        if ((row["exponent"],row["target"],row["variable"],row["statement"]) != (e,n,v,text)
                or row["integer"] is not integer or row["roots"] != roots or not row["answer"]):
            raise ValueError(f"Incorrect root set for {text}")
        counts["squares" if e == 2 else "cubes"] += 1
        counts["integer" if integer else "radical"] += 1
    return dict(counts)


def fingerprints():
    sources = [WASM, ROOT/"web/core.js", ROOT/"src/kit_check.mjs", ROOT/"src/kit_wasm.mjs", prove.PROOF,
               certificates.PROOF, HERE/"power_certificates.py",
               *(HERE/name for name in ("grade_eight.py", "lean_checks.py", "lessons.mjs", "lessons.py", "prove.py",
                                         "roots.mjs", "replay.py", "structure.py", "audit.py"))]
    return {str(p.relative_to(ROOT)): digest(p) for p in sources}


def totals(requests):
    groups = Counter(r["group"] for r in requests)
    if groups != GROUPS or len({tuple(r["original"]) for r in requests}) != len(requests):
        raise ValueError("Incomplete or duplicated Grade 8 grid")
    counts = Counter((r["code"], r["outcome"]) for r in requests)
    return {code: {outcome: n for (key, outcome), n in counts.items() if code == key}
            for code in (EQUATIONS, INEQUALITIES)}


def validate(out):
    """Check identifiers, trace contents and hashes before combining independent runs."""
    summary = json.loads((out/"proof.json").read_text())
    requests = cases()
    roots = json.loads((out/"roots.json").read_text())
    rad = summary.get("root_proof", {})
    good, bad = certificates.controls()
    if (rad.get("accepted") != len(roots) or rad.get("valid_controls") != len(good)
            or rad.get("rejected") != list(bad)
            or not matches_inventory(rad.get("axioms"), certificates.THEOREMS)
            or rad.get("traces") != digest(out/"root-traces.txt")
            or (out/"root-traces.txt").read_text().splitlines() != certificates.traces(roots)):
        raise ValueError("Missing or stale Grade 8 root certificates")
    if (summary["sources"] != fingerprints() or summary["groups"] != GROUPS
            or summary["accepted"] != len(requests) or summary["results"] != totals(requests)
            or summary["traces"] != digest(out/"traces.txt") or summary["evidence"] != digest(out/"lessons.jsonl")
            or summary["roots"] != digest(out/"roots.json")
            or summary["powers"] != validate_roots(roots)
            or not matches_toolchain(summary) or not matches_inventory(summary.get("axioms"), prove.THEOREMS)):
        raise ValueError("Missing or stale Grade 8 evidence")
    with (out/"lessons.jsonl").open() as records, (out/"traces.txt").open() as traces:
        for req, raw, trace in zip(requests, records, traces, strict=True):
            result = json.loads(raw)
            if result["request"] != req or review(req, result) != trace.rstrip():
                raise ValueError(f"Grade 8 records differ for {req['original']}")
    return summary


def run(out):
    env, version = prove.toolchain()
    requests = cases()
    results = totals(requests)
    out.mkdir(exist_ok=True, parents=True)
    sources = fingerprints()
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        tmp = Path(tmp)
        lines = []
        with (tmp/"lessons.jsonl").open("w", encoding="utf8") as log:
            for start in range(0, len(requests), 192):
                chunk = requests[start:start+192]
                for req, res in zip(chunk, lessons.run_requests(chunk), strict=True):
                    lines.append(review(req, res))
                    log.write(json.dumps(dict(request=req, **res), ensure_ascii=False)+"\n")
        (tmp/"traces.txt").write_text("\n".join(lines)+"\n", encoding="utf8")
        axioms = prove.check(env, lines)
        roots = json.loads(subprocess.check_output(["node", HERE/"roots.mjs"], timeout=120))
        powers = validate_roots(roots)
        write_json(tmp/"roots.json", roots)
        traces = certificates.traces(roots)
        (tmp/"root-traces.txt").write_text("\n".join(traces)+"\n", encoding="utf8")
        good, bad = certificates.controls()
        theorems = prove.check(env, traces + good, power=True)
        prove.check(env, list(bad.values()), len(bad), power=True)
        root_proof = dict(axioms=theorems, accepted=len(traces), valid_controls=len(good),
                          rejected=list(bad), traces=digest(tmp/"root-traces.txt"))
        write_json(tmp/"proof.json", dict(sources=sources, lean=version, mathlib=MATHLIB, axioms=axioms, groups=GROUPS,
                   accepted=len(lines), results=results, traces=digest(tmp/"traces.txt"),
                   evidence=digest(tmp/"lessons.jsonl"), powers=powers, roots=digest(tmp/"roots.json"),
                   root_proof=root_proof))
        validate(tmp)
        for name in ("lessons.jsonl", "traces.txt", "roots.json", "root-traces.txt", "proof.json"):
            (tmp/name).replace(out/name)
    print(f"Lean checked {len(lines):,} Grade 8 linear lessons. {results}")
    print(f"Lean checked {len(traces):,} root sets and rejected {len(bad)} corruptions. {powers}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fresh", action="store_true", help="Run in an empty temporary directory and leave no files")
    args = parser.parse_args()
    if args.fresh:
        with tempfile.TemporaryDirectory(prefix="teacher-kit-ma8-") as directory:
            run(Path(directory))
    else:
        run(OUT/"grade-eight")

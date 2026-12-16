"""Compile the Lean proof, check every recorded transcript and test deliberate errors.

KIT_MATHLIB=/path/to/prepared/project python3 tools/standard_audit/prove.py
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import lessons
import power_certificates as powers
from audit import HERE, OUT, ROOT, WASM, digest, write_json
from lean_checks import (LINEAR_THEOREMS as THEOREMS, MATHLIB, VerificationError,
                         check_log, prepare as toolchain)

PROOF = HERE / "Linear.lean"


def fingerprints():
    return {name: digest(HERE/name) for name in ("prove.py", "lean_checks.py")}


def controls():
    plus = "= 3 X * 2 + ; 5 | subtract 2 = 3 X * ; 3 | divide 3 = X ; 1 | = 1 none"
    order = "<= 3 neg X * ; 12 | divide -3 >= X ; 4 neg | >= -4 -4 right closed"
    collect = "= 2 X 1 + * ; 2 X * 2 + | simplify _ = 2 X * 2 + ; 2 X * 2 + | subtract_term 2 = 2 ; 2 | all"
    both = "= 3 X * 2 + ; 5 X * 6 + | subtract_term 5 = 2 neg X * 2 + ; 6 | subtract 2 = 2 neg X * ; 4 | divide -2 = X ; 2 neg | = -2 none"
    good = [
        collect, both,
        plus, order, "= 0 X * ; 0 | all", "< 3 ; 0 X * | empty",
        "= 3 X * 2 + ; 5 | divide 3 = X 2 3 / + ; 5 3 / | subtract 2/3 = X ; 1 | = 1 none",
        "> 14 ; 15 X - | swap _ < 15 X - ; 14 | subtract_from 15 > X ; 1 | > 1 1 right open",
    ]
    bad = {
        "incorrect distribution": collect.replace("X 1 +", "X 2 +"),
        "uncancelled variable": collect.replace("subtract_term 2 = 2 ; 2", "subtract_term 1 = X 2 + ; X 2 +"),
        "changed variable coefficient": both.replace("subtract_term 5", "subtract_term 3"),
        "lost numerical equality": collect.replace("= 2 ; 2 | all", "= 2 ; 3 | empty"),
        "changed sign": plus.replace("2 +","2 -"),
        "changed grouping": plus.replace("3 X * 2 +","3 X 2 + *"),
        "wrong operand": plus.replace("subtract 2","subtract 99"),
        "wrong intermediate": plus.replace("; 3 |","; 7 |"),
        "missing move": plus.replace("subtract 2 = 3 X * ; 3 | ",""),
        "unfinished": plus.replace("divide 3 = X ; 1 | ",""),
        "wrong answer": plus[:-6] + "2 none",
        "multiply by zero": "= X ; 1 | multiply 0 = 0 ; 0 | = 1 none",
        "divide by zero": plus.replace("divide 3","divide 0"),
        "lost order reversal": order.replace(">=", "<=").replace("right","left"),
        "moved endpoint": order.replace("-4 -4", "-4 -5"),
        "ray direction": order.replace("right","left"),
        "open instead of closed": order.replace("closed","open"),
        "missing graph": order.replace("-4 right closed","none"),
        "false identity": "= 0 X * ; 1 | all",
        "missing solutions": "<= 0 X * ; 1 | empty",
        "nonconstant": "= X ; 1 | all",
        "extra move": "= 0 X * ; 0 | divide 0 = X ; 2 | all",
        "unknown rule": plus.replace("subtract","assume"),
        "malformed": plus.replace("3 X *","3 X",1),
        "zero denominator": plus.replace("3 X *", "3 X * 0 /",1),
        "variable divisor": plus.replace("3 X *", "3 X * X * X /",1),
    }
    return good, bad


def is_power(statement):
    return any(mark in statement for mark in "^²³")


def single(statement, certificate=None):
    """Bind one certificate to the caller's assignment before independent export."""
    mode = "roots" if is_power(statement) else "linear"
    if certificate is not None:
        mode = "verify-" + mode
    cli = ["node", str(ROOT/"src/kit_check.mjs"), mode, statement]
    result = subprocess.run(cli, input=certificate, capture_output=True, text=True, timeout=30)
    response = json.loads(result.stdout)
    if result.returncode or not response.get("ok"):
        raise ValueError(response.get("error", "Rust rejected the certificate"))
    d = response["derivation"]
    if is_power(statement):
        return response, powers.single(statement, d)
    raw = statement.translate(str.maketrans({"≤": "<=", "≥": ">=", "−": "-", "·": "*", "×": "*", "÷": "/"}))
    original = [s.strip() for s in re.split(r"(<=|>=|[=<>])", raw)]
    if len(original) != 3 or set(re.findall("[a-zA-Z]", raw)) != {d["variable"]}:
        raise ValueError("Unexpected variable or ambiguous statement")
    return response, lessons.encode(dict(original=original, derivation=d, expected=d["outcome"]))


def check(env, cases, errors=0, *, power=False):
    proof, namespace, names = ((powers.PROOF, "Powers", powers.THEOREMS) if power
                               else (PROOF, "Linear", THEOREMS))
    result = subprocess.run(["lean", "--run", str(proof)], env=env, input="\n".join(cases)+"\n",
                            text=True, capture_output=True, timeout=120)
    out = result.stdout + result.stderr
    if ("warning:" in out or "error:" in result.stdout
            or f"Certificates {len(cases)}, rejected {errors}" not in out.splitlines()
            or bool(result.returncode) != bool(errors)):
        raise ValueError(out[-1500:])
    found = check_log(out, {f"{namespace}.{name}" for name in names})
    return {key.removeprefix(namespace + "."): value for key, value in found.items()}


def records(summary, data, traces, *, edges=False, out=OUT):
    """Reject reports with missing rows or stale evidence, even when totals still match."""
    for filename, key in [(WASM, "wasm"), (out/traces, "traces"), (out/data, "evidence")]:
        if summary[key] != digest(filename):
            raise ValueError(f"Evidence out of date for {key}")
    if summary.get("first_failures") or summary["passed"] != summary["groups"]:
        raise ValueError("Unresolved production failures")
    lines = (out/traces).read_text().splitlines()
    counts = {}
    with (out/data).open() as rows:
        at = 0
        for raw in rows:
            row = json.loads(raw)
            group = row["expected" if edges else "group"]
            counts[group] = counts.get(group, 0) + 1
            if not row["tests"] or not all(v is True for v in row["tests"].values()):
                raise ValueError("Unverified row")
            if edges and group == "invalid":
                if row.get("derivation") or not row["tests"].get("invalid"):
                    raise ValueError("Invalid input treated as solved")
                continue
            if at >= len(lines) or lessons.encode(row) != lines[at]:
                raise ValueError("Traces differ from produced lessons")
            at += 1
    if counts != summary["groups"] or at != len(lines):
        raise ValueError("Incomplete evidence")
    return lines


def run(statement=None, certificate=None, *, regenerate=False):
    env, version = toolchain()
    if regenerate:
        return fresh(env, version)
    if statement is not None:
        result, transcript = single(statement, certificate)
        power = is_power(statement)
        check(env, [transcript], power=power)
        proof = powers.PROOF if power else PROOF
        print(json.dumps({**result, "lean": version, "mathlib": MATHLIB, "proof": digest(proof), "trace": transcript},
                         indent=2, ensure_ascii=False))
        return
    batch(env, version, OUT)


def fresh(env, version):
    """Run from the shipped build without consulting or replacing an existing audit."""
    with tempfile.TemporaryDirectory(prefix="teacher-kit-ma7-") as directory:
        out = Path(directory)
        if lessons.run(out=out):
            raise ValueError("Generated lessons failed production checks")
        batch(env, version, out, local_only=True)


def batch(env, version, out, *, local_only=False):
    summary = json.loads((out/"lessons.json").read_text())
    edges = json.loads((out/"edges.json").read_text())
    base = {"grid": 8640, "zero": 288, "tickets": 288, "temperature": 288}
    allowed = [base]
    if not local_only:
        allowed.extend([dict(base, external=991), dict(base, external=991, order=38)])
    if summary["groups"] not in allowed or edges["groups"] != {"all": 96, "empty": 624, "invalid": 72}:
        raise ValueError("Incomplete or unexpected MA.7.AR.2 grid")
    if summary["grader"] != digest(ROOT/"web/core.js"):
        raise ValueError("Re-run lessons.py after changing the grader")
    lines = records(summary, "lessons.jsonl", "traces.txt", out=out)
    constants = records(edges, "edges.jsonl", "constant-traces.txt", edges=True, out=out)
    good, bad = controls()
    proofs = check(env, lines + constants + good)
    check(env, list(bad.values()), len(bad))
    evidence = dict(lean=version, mathlib=MATHLIB, runner=fingerprints(), proof=digest(PROOF),
                    wasm=summary["wasm"], grader=summary["grader"],
                    traces=summary["traces"], constant_traces=edges["traces"], export=digest(HERE/"lessons.py"),
                    replay=digest(HERE/"replay.py"), axioms=proofs, accepted=len(lines), constants=len(constants),
                    valid_controls=len(good), rejected=list(bad))
    write_json(out/"proof.json", evidence)
    print(f"Lean checked {len(proofs)} theorems, {len(lines):,} lessons and {len(constants)} constant comparisons. "
          f"Accepted {len(good)} controls, rejected {len(bad)} corruptions.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--statement", help="Check a single input without the saved audit dataset")
    mode.add_argument("--fresh", action="store_true", help="Generate and prove the complete offline grid in a temporary directory")
    parser.add_argument("--stdin", action="store_true", help="Verify a proposed certificate for --statement from stdin")
    args = parser.parse_args()
    if args.stdin and args.statement is None:
        parser.error("--stdin requires --statement")
    try:
        run(args.statement, sys.stdin.read() if args.stdin else None, regenerate=args.fresh)
    except (VerificationError, ValueError, OSError, SyntaxError) as exc:
        parser.error(str(exc))

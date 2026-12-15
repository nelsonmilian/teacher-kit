"""External algebra pilot. Keep upstream material local. Store IDs, annotations and results separately."""
from __future__ import annotations

import argparse
import ast
import collections
import dataclasses
import json
import re
import subprocess
from fractions import Fraction as Q

from audit import Case, OUT, WASM, comparison, digest, engine, rational, write_json

EQ, INEQ, OTHER = "MA.7.AR.2.2", "MA.7.AR.2.1", "other"
SOURCES = {
    "mathcamps": ("mathcamps/mathcamps", "e6c276f660896fbf255f9f467c3d5a3fd5f94f42",
                  "mathcamps.json", "2031791bad2dae10501633fc8e0f5770f2062b8ea6e95c20a8860e3922f740d8"),
    "mathfish": ("allenai/mathfish", "7d475ecf785a33823475bce5b5093f0a2e8b2411",
                 "test.jsonl", "5776cd9575a470509849693c1244ba91d4e79b22dda9ad3d41b8ccfd4af0f9a0"),
    "mathfish-dev": ("allenai/mathfish", "7d475ecf785a33823475bce5b5093f0a2e8b2411",
                     "dev.jsonl", "f51a6302ab1b86de17b4fab5a14d0a80e8a336f87818629edafcd616ef74b3f3"),
    "mathfish-train": ("allenai/mathfish", "7d475ecf785a33823475bce5b5093f0a2e8b2411",
                       "train.jsonl", "f88e38f05063d00dd92c99c8e3792b882b6a4656829c3b2cda1f247e024a452d"),
    "linear": ("marcov/math_dataset_algebra__linear_1d_promptsource", "e316fedf94f413f9b98a41f5bdc4bec8bcfb8f8b",
               "data/test-00000-of-00001.parquet", "ced6d3270a7b498b5c26042d85bfebc0caa75389d1966aeb3fa10e374226e10e"),
}


def source(name, fetch):
    repo, rev, filename, expected = SOURCES[name]
    path = OUT / {"mathfish": "mathfish-test.jsonl", "mathfish-dev": "mathfish-dev.jsonl",
                  "mathfish-train": "mathfish-train.jsonl", "linear": "linear-test.parquet"}.get(name, filename)
    if fetch and not path.exists():
        url = f"https://huggingface.co/datasets/{repo}/resolve/{rev}/{filename}"
        temp = path.with_suffix(".part")
        subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", str(temp)], check=True, timeout=180)
        if digest(temp) != expected:
            raise ValueError(f"Unrecognized download from {repo}")
        temp.replace(path)
    if not path.exists() or digest(path) != expected:
        raise ValueError(f"Need the pinned {repo} at {path}. Use --fetch for missing files.")
    return path


@dataclasses.dataclass
class Example:
    dataset: str
    id: str
    prompt: str
    target: str
    rationale: str
    checks: list = dataclasses.field(default_factory=list)
    source_label: object = None
    group: str = ""


def affine(text, var):
    """Independent check of MathCAMPS text. No eval, arbitrary calls or implicit multiplication."""
    if len(text) > 128 or not re.fullmatch(r"[0-9a-z()+* \-]+", text):
        raise ValueError(text)

    def read(node):
        if isinstance(node, ast.Constant) and type(node.value) is int:
            return 0, node.value
        if isinstance(node, ast.Name) and node.id == var:
            return 1, 0
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            a, b = read(node.operand)
            return -a, -b
        if isinstance(node, ast.BinOp):
            a, b = read(node.left)
            c, d = read(node.right)
            if isinstance(node.op, ast.Add):
                return a+c, b+d
            if isinstance(node.op, ast.Sub):
                return a-c, b-d
            if isinstance(node.op, ast.Mult) and not (a and c):
                return a*d + b*c, b*d
        raise ValueError(text)

    return read(ast.parse(text, mode="eval").body)


def camps(path):
    """All original 8.EE.C.7 tasks plus the neighboring systems as negative controls."""
    for row in json.loads(path.read_text()):
        tag = row["standard"]
        if row["type"] != "original-problem" or tag not in ("8.EE.C.7", "8.EE.C.8"):
            continue
        prompt, key = row["statement"], row["id"]
        if tag == "8.EE.C.8":
            if len(re.findall(r"=|\bequals\b|\bis equal to\b|\bresults in\b|\bis (?=\d)", prompt.lower())) < 2:
                raise ValueError(f"Review system {key}")
            yield Example("mathcamps-systems", key, prompt, OTHER, "System of equations", source_label=tag)
            continue
        # These prompts end with the stated equation. Never work backwards from the reference answer.
        match = re.search(r"\b(\d+)\s*=\s*([0-9a-z()+* \-]+)[.?\s]*$", " ".join(prompt.split()))
        if not match or prompt.count("=") != 1:
            raise ValueError(f"Review equation {key}")
        left, right = match[1], match[2].strip()
        var, = re.findall("[a-z]", right)
        a, b = affine(right, var)
        target = EQ if abs(a) != 1 and b else OTHER
        reason = "Two inverse operations" if target == EQ else "One-step equation"
        value = Q(int(left) - b, a)
        if value != Q(row["answer"]):
            raise ValueError(f"Disputed source answer {key}")
        checks = [(f'Equation(P("{left}"),P("{right}")).solvedFor("{var}")', comparison(var, "=", value)),
                  (f'solve(P("{left}")-P("{right}"))', {"kind": "set", "value": [rational(value)]})]
        yield Example("mathcamps-equations", key, prompt, target, reason, checks, tag)


def fish(path, fresh=False):
    """Provisional labels on student-facing subquestions, decided before scoring.

    References are zero-based line numbers within the first Student Facing block
    or the practice item. One task may supply several related subquestions.
    No teacher commentary, upstream solutions, metadata or source codes enter the classifier.
    """
    records = {}
    with path.open(encoding="utf8") as stream:
        for line in stream:
            r = json.loads(line)
            if r["id"].startswith(("im_lesson_", "im_practice_")):
                records[r["id"]] = r

    def part(ident, lines, target, reason, relation=None, variable="x"):
        group = "im_" + ident
        row = records[group]
        body = row["text"]
        if group.startswith("im_lesson_"):
            body = body.split("Student Facing\n", 1)[1].split("\nStudent Response", 1)[0]
        text = " ".join(body.splitlines()[i] for i in lines)
        if "###" in text or not text.strip():
            raise ValueError(group)
        checks = Case("curated", *relation[:-1], Q(relation[-1]), variable).checks() if relation else []
        key = group + ":" + ",".join(map(str, lines))
        dataset = "mathfish-dev" if fresh else "mathfish-test"
        return Example(dataset, key, text, target, reason, checks, row["standards"], group)

    if fresh:
        for line, var, left, right, value in [
            (2, "a", "a/7+3/4", "9/8", "21/8"), (3, "b", "2/3+b/5", "5/6", "5/6"),
            (4, "c", "3/2", "(4/3)*c+2/3", "5/8"), (5, "d", "0.3*d+7.9", "9.1", "4"),
            (6, "e", "11.03", "8.78+0.02*e", "225/2"),
        ]:
            yield part("practice_004687", [1, line], EQ, "Rational coefficients",
                       (left, "=", right, "=", value), var)
        yield part("practice_004286", range(1, 8), EQ, "Identify ways to solve", ("6*(x+4)", "=", "20", "=", "-2/3"))
        yield part("practice_002176", [1, 2], INEQ, "Justify direction", ("12-x", ">", "5", "<", "7"))
        yield part("lesson_009377", [0, 1, 2, 3], INEQ, "Solve mentally", ("5*x", "<", "10", "<", "2"))
        for lesson, lines in [("009377", (4, 6)), ("005266", (3, 4))]:
            for line in lines:
                yield part("lesson_" + lesson, [0, 1, 2, line], OTHER, "Two-step inequality")
        for task, end in [("000235", 7), ("001119", 4), ("005728", 5)]:
            for line in range(2, end):
                why = "Variables on both sides" if task == "005728" else "One-step equation"
                yield part("practice_" + task, [1, line], OTHER, why)
        return

    # Independent transcriptions into the DSL. x consistently denotes the requested unknown.
    for lesson, line, left, right, value in [
        ("003675", 2, "2*(x-1)", "10", "6"), ("003675", 3, "3*(x-1)", "15", "6"),
        ("003675", 4, "500", "100*(x-1)", "6"), ("008931", 1, "3*x+5", "14", "3"),
        ("004868", 3, "2*(x-1)", "-200", "-99"), ("004868", 4, "2*x-3", "-23", "-10"),
        ("000169", 1, "2000*(x-0.03)", "6000", "303/100"),
        ("000169", 2, "2*(x+1.25)", "3.5", "1/2"), ("000169", 3, "(4+x)/4", "4/3", "4/3"),
        ("000169", 4, "-10*(x-1.7)", "-3", "2"), ("000169", 5, "5.4", "0.3*(x+8)", "10"),
    ]:
        yield part("lesson_" + lesson, [0, line], EQ, "Two-step linear equation", (left, "=", right, "=", value))
    for lines, expr, rhs, value in [
        ([0, 1, 2], "(x-7)/9", "4", "43"), ([6, 7, 8], "6+(5/7)*x", "31", "35"),
        ([9], "-80+9*x", "-44", "4"), ([10], "128-50*x", "-472", "12"),
    ]:
        yield part("lesson_001003", lines, EQ, "Model and solve in context", (expr, "=", rhs, "=", value))
    yield part("lesson_006062", range(19, 30), EQ, "Budget with fixed cost", ("5*x+19.95", "=", "35", "=", "301/100"))
    yield part("practice_000728", [1, 2], EQ, "Grouped expression", ("3*(x-5)", "=", "6", "=", "7"))
    yield part("practice_000728", [1, 3], EQ, "Grouped fraction", ("2*(x-2/3)", "=", "0", "=", "2/3"))
    yield part("practice_002730", [1, 2], INEQ, "Choose direction and justify", ("15-x", "<", "14", ">", "1"))
    yield part("practice_005861", range(1, 8), INEQ, "Compare solution sets", ("-4*x", "<", "20", ">", "-5"))
    for lesson, line in [("003675", 1), ("004868", 1), ("004868", 2), ("006458", 1), ("006458", 2)]:
        yield part("lesson_" + lesson, [0, line], OTHER, "One-step equation")
    for line in (2, 3, 4):
        yield part("lesson_008931", [0, line], OTHER, "Requires additional simplification as written")
    yield part("practice_000728", [1, 4], OTHER, "Both sides contain the variable")
    yield part("practice_000737", [1], OTHER, "Two-step inequality")
    yield part("practice_001040", range(1, 4), OTHER, "Two-step inequality in context")
    yield part("lesson_007231", range(6), OTHER, "Two-step inequality and integer interpretation")
    yield part("practice_001157", range(1, 6), OTHER, "Evaluate at a given value")
    yield part("practice_003834", range(1, 6), OTHER, "Two-variable inequality")
    yield part("practice_001573", range(1, 10), OTHER, "Test candidates without giving the solution set")
    yield part("practice_001944", range(1, 9), OTHER, "Plot an already isolated bound")


def examples(fetch=False):
    items = [*camps(source("mathcamps", fetch)), *fish(source("mathfish", fetch))]
    if len({r.id for r in items}) != len(items):
        raise ValueError("Duplicate external ID")
    return items


def evaluate(items, name="external"):
    results = iter(engine([code for row in items for code, _ in row.checks]))
    out, counts, failures = [], collections.defaultdict(collections.Counter), 0
    for row in items:
        tests = []
        for code, expected in row.checks:
            actual = next(results)
            tests.append(dict(dsl=code, expected=expected, actual=actual, passed=expected == actual))
        state = "classification_only" if not tests else "pass" if all(t["passed"] for t in tests) else "fail"
        counts[row.dataset][state] += 1
        failures += int(state == "fail")
        out.append(dict(id=row.id, group=row.group or row.id, source=row.dataset, upstream=row.source_label,
                        target=row.target, basis=row.rationale, state=state, tests=tests))
    report = dict(wasm=digest(WASM), sources=SOURCES, counts=counts, rows=out)
    write_json(OUT / (name + ".json"), report)
    print(json.dumps(counts, indent=2))
    print("Provisional labels", collections.Counter(row.target for row in items))
    return int(bool(failures))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Fetch only missing, pinned datasets")
    OUT.mkdir(parents=True, exist_ok=True)
    raise SystemExit(evaluate(examples(parser.parse_args().fetch)))

"""One rendering per linear equation plus disjoint MathFish questions for the second look."""
import argparse
import hashlib
import re
from fractions import Fraction as Q

from audit import OUT, comparison, rational
from corpus import EQ, OTHER, Example, affine, evaluate, examples, fish, source


def field(text):
    # The upstream Parquet stores Python bytes literals as strings.
    match = re.fullmatch(r"b'([^'\\]+)\\n'", text)
    if not match:
        raise ValueError("Unexpected upstream encoding")
    return match[1].strip()


def linear(path):
    import pyarrow.parquet as pq
    data = pq.read_table(path, columns=["question", "answer"], filters=[("template_name", "=", "no_question")])
    seen = set()
    for r in data.to_pylist():
        text, answer = field(r["question"]), field(r["answer"])
        if text in seen:
            raise ValueError("Duplicate question in no_question subset")
        seen.add(text)
        key = hashlib.sha256(text.encode()).hexdigest()
        match = re.fullmatch(r"Solve ([-0-9a-z+* ()]+) = ([-0-9a-z+* ()]+) for ([a-z])\.", text)
        if not match:
            raise ValueError(f"Review unparsed row {key}")
        left, right, var = match.groups()
        a, b = affine(left, var)
        c, d = affine(right, var)
        if a == c or Q(d-b, a-c) != Q(answer):
            raise ValueError(f"Disputed source answer {key}")
        value = Q(answer)
        code = f'Equation(P("{left}"),P("{right}")).solvedFor("{var}")'
        checks = [(code, comparison(var, "=", value)),
                  (f'solve(P("{left}")-P("{right}"))', {"kind": "set", "value": [rational(value)]})]
        # Label only clear cases. The remaining items are evaluated for algebra but excluded from routing.
        target, why = "unlabeled", "Algebra only"
        if var in left and var in right:
            target, why = OTHER, "Variables on both sides"
        elif (left+right).count(var) == 1 and abs(a-c) > 1:
            term, number = (left, right) if var in left else (right, left)
            if re.fullmatch(r"-?\d+", number) and re.fullmatch(
                r"(?:-?\d+\*[a-z][+-][1-9]\d*|-?[1-9]\d*[+-]\d+\*[a-z])", term.replace(" ", "")
            ):
                target, why = EQ, "Explicit two-step equation"
        yield Example("linear-test", key, text, target, why, checks)


def holdout(fetch=False, full=False):
    data = list(linear(source("linear", fetch)))
    if len(data) != 10000:
        raise ValueError("Unexpected linear test count")
    if not full:
        # Predefined contrast: equal slots, ordered by prompt hash without looking at any predictions.
        ordered = sorted(data, key=lambda r: r.id)
        data = [r for tag in (EQ, OTHER) for r in [d for d in ordered if d.target == tag][:64]]
        if len(data) != 128:
            raise ValueError("Incomplete contrast")
    data += list(fish(source("mathfish-dev", fetch), fresh=True))
    # Exact content and group exclusion. Repeated mathematical templates can remain.
    old = examples(fetch)
    keys = {r.group or r.id for r in old}
    prompts = {" ".join(r.prompt.lower().split()) for r in old}
    for r in data:
        prompt = " ".join(r.prompt.lower().split())
        if (r.group or r.id) in keys or prompt in prompts:
            raise ValueError(f"Overlap: {r.id}")
        prompts.add(prompt)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="Fetch missing pinned datasets")
    OUT.mkdir(parents=True, exist_ok=True)
    raise SystemExit(evaluate(holdout(parser.parse_args().fetch, full=True), "fresh"))

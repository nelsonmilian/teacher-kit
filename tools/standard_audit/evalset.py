"""Export blind prompts or score predictions without showing the model the source, label, DSL or answer.

Run with --export, then --score predictions.jsonl. --labels allows separately adjudicated alignments.
A correct DSL value establishes an answer match only. It cannot establish that a model read a story correctly.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

from audit import OUT, WASM, digest, engine, write_json
from corpus import EQ, INEQ, OTHER, examples
from holdout import holdout
from structure import REVIEW

LABELS = (EQ, INEQ, OTHER, REVIEW)


def key(prompt):
    return hashlib.sha256(" ".join(prompt.casefold().split()).encode()).hexdigest()[:20]


def load():
    rows = [(stage, r) for stage, batch in [("pilot", examples()), ("fresh", holdout())] for r in batch]
    data = {key(row.prompt): (stage, row) for stage, row in rows}
    if len(data) != len(rows):
        raise ValueError("Repeated prompt or ID")
    return dict(sorted(data.items()))


def export(data):
    folder = OUT / "blind"
    folder.mkdir(exist_ok=True)
    keys = {}
    with (folder / "classify.jsonl").open("w", encoding="utf8") as route, \
            (folder / "calculate.jsonl").open("w", encoding="utf8") as math:
        for code, (stage, r) in data.items():
            line = json.dumps(dict(id=code, prompt=r.prompt), ensure_ascii=False) + "\n"
            route.write(line)
            if r.checks:
                math.write(line)
            keys[code] = dict(stage=stage, source=r.dataset, ref=r.id, group=r.group or r.id,
                              provisional=r.target, basis=r.rationale, checks=r.checks)
    write_json(OUT / "evaluation-key.json", keys)
    print(f"{len(data)} alignment prompts, {sum(bool(v['checks']) for v in keys.values())} calculations")


def predictions(path, data):
    outputs = {}
    with path.open(encoding="utf8") as stream:
        for line in stream:
            row = json.loads(line)
            code = row["id"]
            if code not in data or code in outputs:
                raise ValueError(f"Unknown or repeated ID {code}")
            if "label" in row and row["label"] not in LABELS:
                raise ValueError(f"Invalid label for {code}")
            if "dsl" in row and (not isinstance(row["dsl"], str) or len(row["dsl"]) > 2048):
                raise ValueError(f"Invalid DSL field for {code}")
            outputs[code] = row
    return outputs


def score(data, outputs, labels=None):
    requests = {k: outputs[k]["dsl"] for k, (_, r) in data.items()
                if r.checks and outputs.get(k, {}).get("dsl")}
    actual = dict(zip(requests, engine(list(requests.values())), strict=True)) if requests else {}
    counts, details = {}, []
    for k, (stage, r) in data.items():
        if stage not in counts:
            counts[stage] = dict(classify=Counter(), calculate=Counter(), by_label={c: Counter() for c in LABELS})
        group = counts[stage]
        target = r.target if labels is None else labels.get(k, {}).get("label")
        chosen = outputs.get(k, {}).get("label")
        if not target or target == REVIEW:
            label_state = "no_reference"
        elif not chosen:
            label_state = "missing"
        elif chosen == REVIEW:
            label_state = "review"
        else:
            label_state = "match" if chosen == target else "different"
        group["classify"][label_state] += 1
        if target:
            group["by_label"][target][chosen or "missing"] += 1
        if not r.checks:
            math_state = "not_scored"
        elif k not in actual:
            math_state = "missing"
        elif "error" in actual[k]:
            math_state = "refused"
        elif any(actual[k] == expected for _, expected in r.checks):
            math_state = "value_match"
        else:
            math_state = "different_value"
        group["calculate"][math_state] += 1
        details.append(dict(id=k, stage=stage, target=target, choice=chosen, alignment=label_state,
                            calculation=math_state, result=actual.get(k)))
    return dict(references="provisional" if labels is None else "provided", wasm=digest(WASM),
                counts=counts, details=details)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--export", action="store_true")
    mode.add_argument("--score", type=Path)
    parser.add_argument("--labels", type=Path, help="An independently reviewed file of id and label pairs")
    parser.add_argument("--output", type=Path, default=OUT / "score.json")
    args = parser.parse_args()
    items = load()
    if args.export:
        export(items)
    else:
        result = score(items, predictions(args.score, items), predictions(args.labels, items) if args.labels else None)
        write_json(args.output, result)
        print(json.dumps(result["counts"], indent=2))

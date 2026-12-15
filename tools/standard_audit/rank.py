"""Run a local Decision Index candidate against a three-way curriculum routing task.

Only problem text is sent to the local model. All target labels are provisional.
No fine-tuning, access to reference solutions or inference service is needed.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import itertools
import json
import math
import os
import subprocess
from pathlib import Path

from audit import OUT, digest, write_json
from corpus import EQ, INEQ, OTHER, Example, examples

MODEL = "tasksource/tasksource-decider-nano"
REV = "2c7c01ffe5aba74dd15968cf38b0fdc83d1f3810"
FILES = {
    "decider.py": "64cf43f0ff1d8c9c3f3a55a0837125daf63579a0cb117e26905cb0c685e1631c",
    "config.json": "ad4aea7de52c29bd84ebc764d89e3c9df22f96faeff0fb166b19952d680d17a1",
    "decider_config.json": "90197af5fe26fa786c1c8de17af79db8b3d73ba321b0bb34a292897a48e2d531",
    "model.safetensors": "ef09f0a1f2490512e69e56af9870fecfbfe321bccf18fb46427e511193ec1c1b",
    "tokenizer.json": "28c5e078e4c52aa37cf0e6de1a212878f3dbd58dd1c70466298efe0b6b86db35",
    "tokenizer_config.json": "a137ba535c8e4b1666cc6208745d354a39282568eab113ce9c653686f616c898",
}
TASK = "Which skill does the student need to demonstrate? Choose the closest match to the original task."
OPTIONS = {
    EQ: "Write or solve a two-step linear equation in one variable, like ax + b = c or a(x + b) = c.",
    INEQ: "Write, solve or represent the solution of a one-step inequality, like ax < b or a - x >= b.",
    OTHER: "A different skill, such as one-step equations, equations with variables on both sides, systems, "
           "two-step inequalities, or testing individual values. Also choose this if the task is unclear.",
}
NEIGHBORS = {
    EQ: "Solve a two-step equation with one unknown. Examples: 3x + 2 = 5, 4(x - 1) = 16.",
    INEQ: "Solve a one-step inequality and identify its solution set. Examples: -3x < 6, 8 - x >= 2.",
    "one": "Solve a one-step equation. Examples: x - 2 = 5, 4x = 20.",
    "multi": "Solve a multi-step linear equation requiring combining terms, or variables on both sides.",
    "system": "Solve a system of two simultaneous equations for two unknowns.",
    "bound": "Solve a two-step inequality such as 3x + 2 < 5, or model an inequality in a story.",
    "test": "Check given values in an equation or inequality, or graph an already isolated bound.",
    OTHER: "Another task, or not enough information.",
}


def controls():
    """Balanced, independently labeled structural contrasts. Never included in external scores."""
    for i, (expr, op, swap) in enumerate(itertools.product(
        ["-3x", "x/(-3)", "x+3", "x-3", "3+x", "3-x"], ["<", "<=", ">", ">="], [False, True]
    )):
        s = f"5 {op} {expr}" if swap else f"{expr} {op} 5"
        yield Example("controls", f"ineq-{i}", f"Solve for x. {s}", INEQ, "One-step inequality")
    for i, (p, form, swap) in enumerate(itertools.product(
        ["-3", "2", "0.5", "(-2/3)", "9", "-0.4"], ["x+3", "x-3", "(x+3)", "(x-3)"], [False, True]
    )):
        s = f"5 = {p}{form}" if swap else f"{p}{form} = 5"
        yield Example("controls", f"eq-{i}", f"Solve for x. {s}", EQ, "Two-step equation")
    for i, (p, rhs) in enumerate(itertools.product(["-3", "2", "0.5", "(-2/3)"], ["5", "0", "-7"])):
        for j, text in enumerate([f"Solve for x. {p}x = {rhs}", f"Solve for x. {p}x + 3 = {rhs} - x",
                                  f"Solve for x. {p}(x-3) <= {rhs}", f"Does x = {rhs} satisfy {p}x < 3?"]):
            yield Example("controls", f"other-{i}-{j}", text, OTHER, "Nearby skill")


def load_model(path, fetch):
    # The upstream scoring adapter is executable code. Only use the specific inspected file.
    path.mkdir(parents=True, exist_ok=True)
    for name, sha in FILES.items():
        dst = path / name
        if fetch and not dst.exists():
            tmp = dst.with_suffix(".part")
            url = f"https://huggingface.co/{MODEL}/resolve/{REV}/{name}"
            subprocess.run(["curl", "-fsSL", "--retry", "2", url, "-o", str(tmp)], check=True, timeout=600)
            if digest(tmp) != sha:
                raise ValueError(f"Unrecognized download for {name}")
            tmp.replace(dst)
        if not dst.is_file() or digest(dst) != sha:
            raise ValueError(f"Need pinned {dst}, use --fetch-model for missing files")
    os.environ["HF_HUB_OFFLINE"] = "1"
    spec = importlib.util.spec_from_file_location("decider", path / "decider.py")
    adapter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(adapter)
    import torch
    torch.set_num_threads(4)
    return adapter.Decider(path, device="cpu", token_budget=1536)


def metrics(rows):
    confusion = {k: {v: 0 for v in OPTIONS} for k in OPTIONS}
    for r in rows:
        confusion[r["target"]][r["choice"]] += 1
    hits = sum(x["target"] == x["choice"] for x in rows)
    chosen = [r for r in rows if r["confidence"] >= 0.90]
    counts = {k: dict(correct=confusion[k][k], proposed=sum(d[k] for d in confusion.values()),
                      reference=sum(confusion[k].values())) for k in OPTIONS}
    return dict(total=len(rows), correct=hits, at_90=len(chosen),
                correct_at_90=sum(x["target"] == x["choice"] for x in chosen),
                per_label=counts, confusion=confusion)


def run(path, fetch, neighbors, fresh):
    if fresh:
        from holdout import holdout
        items = holdout()
    else:
        items = [*examples(), *controls()]
    options = NEIGHBORS if neighbors else OPTIONS
    model = load_model(path, fetch)
    rows = []
    for i in range(0, len(items), 12):
        batch = items[i:i+12]
        scores = model.score_many([(r.prompt, TASK, list(options.values())) for r in batch])
        for item, scores_row in zip(batch, scores, strict=True):
            weights = [math.exp(float(v) - max(scores_row)) for v in scores_row]
            probs = dict(zip(options, [w / sum(weights) for w in weights], strict=True))
            if not all(math.isfinite(x) for x in probs.values()):
                raise ValueError("Non-finite score")
            skill = max(probs, key=probs.get)
            choice = skill if skill in (EQ, INEQ) else OTHER
            rows.append(dict(id=item.id, source=item.dataset, group=item.group or item.id,
                             prompt_sha256=hashlib.sha256(item.prompt.encode()).hexdigest(),
                             target=item.target, choice=choice, skill=skill, confidence=probs[skill], scores=probs))
    groups = {k: metrics([r for r in rows if r["source"] == k]) for k in sorted({r["source"] for r in rows})}
    groups["external"] = metrics([r for r in rows if r["source"] != "controls"])
    name = "routing" + ("-fresh" if fresh else "") + ("-neighbors" if neighbors else "")
    write_json(OUT / (name + ".json"), dict(model=MODEL, revision=REV, task=TASK, options=options,
                                           metrics=groups, decisions=rows))
    print(json.dumps(groups, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, default=OUT / "nano")
    parser.add_argument("--fetch-model", action="store_true", help="Fetch pinned local model and scoring adapter")
    parser.add_argument("--neighbors", action="store_true", help="Give adjacent skills their own choices")
    parser.add_argument("--fresh", action="store_true", help="Use held-out sources instead of the pilot")
    args = parser.parse_args()
    run(args.model_dir.resolve(), args.fetch_model, args.neighbors, args.fresh)

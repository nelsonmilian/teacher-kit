"""Hold a worksheet pack to the evidence a benchmark's proof link needs.

A reviewed benchmark may bind a proved capability through a pack of its own in tests/fixtures/k8. The pack is
evidence only when the shipped checker confirms every answer two ways with no doubt left and each checked problem has
a trap, each action Florida requires has a problem, and each bound capability is carried by a proved checker that a
problem's check passed as it ran.

The answer box, the page students answer on screen, is kept as it is and off by default (docs/architecture-tiers.md).
With it on, KIT_ANSWER_BOX=1 (tools/check.py --answer-box), a pack is evidence only when the box also grades each
response as the review expects: the stated answer right, each trap not yet, and each answer in responses.tsv as that
file says. With it off, no grade is asked and responses.tsv is not read.

What a check passed is where a binding starts and never where it ends. A helper passes the checks of the sums it
works with inside, so a passed check shows the proved code ran and a reviewer still says what the problem is about.
"""
from __future__ import annotations

import csv
import json
import os
import subprocess
import sys
import tomllib

import capabilities
from files import HERE, ROOT, WASM, digest

sys.path.insert(0, str(ROOT/"src"))
import lookup  # noqa: E402  the kit's catalogs, which say what a pack cites
from rust_proof.verify import CLAIMS

PACKS = ROOT/"tests/fixtures/k8"
RESPONSES = PACKS/"responses.tsv"
REPORTER = HERE/"example_report.mjs"
COLUMNS = ["code", "problem", "also", "avoid"]

# check_same passes wherever a value leaves the proved code, whatever was worked out, so it shows nothing.
EVERYWHERE = frozenset({"check_same"})
# A proved evaluator works a whole expression and names each operation it carried. A capability named for an
# operation is carried only by that operation. Any expression carries the others.
OPERATIONS = {"add": {"add", "sub"}, "multiply": {"mul", "div"}}
# What the answer box says when the value is right and the form asked for is not.
FORMS = {"fraction", "mixed", "decimal", "money", "scientific", "simplify", "denominator", "expanded", "factored", "isolated"}

_reports = {}


def pack_path(code):
    return PACKS/f"{code}.toml"


def cited(path):
    """The standards a pack cites, as the catalogs resolve them from its [cite]: each (framework, code), since two
    frameworks may share a code. A practice is not a standard the pack is for. None where it cites none."""
    table = tomllib.loads(path.read_text(encoding="utf-8"))
    _, said = lookup.format_version(table, path.name)
    cite, wrong = lookup.citations(table) if not said else ({}, [])
    if said or wrong:
        raise ValueError(f"{path.name}: {said or ' '.join(wrong)}")
    codes = [(book.id, one["code"]) for book, entries in lookup.resolve(cite) for one in entries if one["kind"] in lookup.CONTENT]
    return codes or None


def carriers(capability):
    """The proved Rust functions that carry a capability: the checker each theorem claimed for it is about."""
    names = set()
    for label in capabilities.IMPLEMENTATION.get(capability, ()):
        theorem = CLAIMS[label.replace(" ", "_")][1]
        if theorem.endswith("_ok"):
            names.add(theorem.removesuffix("_ok"))
    return names - EVERYWHERE


def exercised(capability, passed):
    """The names among those a check passed that show the capability's own proved code ran."""
    own, wanted = carriers(capability), OPERATIONS.get(capability)
    found = []
    for name in passed:
        base, _, operation = name.partition(":")
        if base not in own:
            continue
        if base.startswith("eval_") and (operation not in wanted if wanted else operation):
            continue
        found.append(name)
    return found


def answer_box():
    """Whether the answer box is on: then the evidence holds each pack to what the box grades too."""
    return os.environ.get("KIT_ANSWER_BOX") == "1"


def responses():
    """What a student might type for each problem: other right ways to write the answer, and answers to refuse."""
    table = {}
    with RESPONSES.open(encoding="utf8") as f:
        rows = csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        if rows.fieldnames != COLUMNS:
            raise ValueError(f"Expected {COLUMNS} in {RESPONSES.name}")
        for row in rows:
            if None in row.values() or not all(row.values()):
                raise ValueError(f"Missing or extra field at {RESPONSES.name} line {rows.line_num}")
            problems = table.setdefault(row["code"], {})
            if row["problem"] in problems:
                raise ValueError(f"Duplicate responses for {row['code']} {row['problem']}")
            problems[row["problem"]] = {k: [] if row[k] == "-" else row[k].split("¦") for k in ("also", "avoid")}
    return table


def reports(codes):
    """Load each benchmark's pack and ask the shipped checker about it, and the answer box too when it is on."""
    codes = sorted(codes)
    for code in codes:
        if not pack_path(code).is_file():
            raise ValueError(f"No pack at {PACKS.name}/{pack_path(code).name} for {code}")
    box = answer_box()
    sources = [WASM, ROOT/"web/core.js", ROOT/"src/math_engine.mjs", ROOT/"src/math_engine_wasm.mjs", ROOT/"src/pack_file.py",
               REPORTER, *([RESPONSES] if box else []), *map(pack_path, codes)]
    key = (box, *(digest(path) for path in sources))
    if key not in _reports:
        typed, request = responses() if box else {}, {}
        for code in codes:
            loaded = subprocess.run([sys.executable, ROOT/"src/pack_file.py", "--json", pack_path(code)],
                                    text=True, capture_output=True)
            if loaded.returncode:
                raise ValueError(f"The pack for {code} is not ready. {loaded.stdout.strip() or loaded.stderr.strip()}")
            request[code] = dict(pack=json.loads(loaded.stdout), responses=typed.get(code, {}))
        said = json.loads(subprocess.check_output(["node", REPORTER], input=json.dumps(request), text=True))
        _reports.clear()
        # What the pack cites never goes to the math engine, so it is read from the file the review holds.
        cites = {code: cited(pack_path(code)) for code in codes}
        _reports[key] = {code: dict(request[code], report=said[code], answer_box=box, cites=cites[code]) for code in codes}
    return _reports[key]


def _texts(value, language):
    """The plain text a pack field gives in one language, as a list."""
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        value = value.get(language, [])
    if isinstance(value, str):
        return [value]
    if isinstance(value, list):
        return [line for line in value if isinstance(line, str)]
    return []


def _rubric_lines(problem, language):
    """Refuse why a problem does not have the reader criteria a rubric link needs, if it does not."""
    work = [line.strip() for line in _texts(problem.get("work"), language) if line.strip()]
    hints = [line.strip() for line in _texts(problem.get("hints"), language) if line.strip()]
    look = [line.strip() for line in _texts(problem.get("look_for"), language) if line.strip()]
    if not work:
        return "needs a work line in the pack's first language"
    if not hints:
        return "needs hints in the pack's first language"
    if not look or any(len(line) < 15 or line[-1] not in ".?!" for line in look):
        return "needs substantive look_for criteria in the pack's first language"
    return None


def criteria(row, found):
    """What a reader looks for in each problem a rubric names, in the pack's first language."""
    pack = found["pack"]
    language = (pack.get("langs") or ["en"])[0]
    problems = {p["id"]: p for p in pack.get("problem", [])}
    named = {pid for ids in (row.get("rubric") or {}).values() for pid in ids}
    return {pid: [line.strip() for line in _texts(problems[pid].get("look_for"), language) if line.strip()]
            for pid in sorted(named) if pid in problems}


def check(row, bound, found):
    """Refuse the binding unless the pack is the evidence it needs. Return what the map shows of it."""
    code, examples = row["code"], row["examples"]
    rubric = row.get("rubric") or {}
    pack, typed, report, box = found["pack"], found["responses"], found["report"], found["answer_box"]
    language = (pack.get("langs") or ["en"])[0]

    def refuse(why):
        raise ValueError(f"{code}: {why}")

    # Each action Florida requires has a problem, and each problem is there for an action Florida requires.
    actions = {action for group in row["requires"] for action in group}
    if not isinstance(rubric, dict):
        refuse("rubric needs a table of actions and problem ids")
    if stray := (set(examples) | set(rubric)) - actions:
        refuse(f"examples name {sorted(stray)}, which the review does not require")
    for group in row["requires"]:
        if not any(examples.get(action) or rubric.get(action) for action in group):
            refuse(f"no example for the required action {' or '.join(group)}")
    if ["graph"] in row["requires"] and "graph" in examples:
        refuse("a required graph needs a derivation, which a pack of free checks does not give")
    if bool(bound) != bool(examples):
        refuse("bound capabilities need checked examples")
    if (row.get("plan") or {}).get("review") and not rubric:
        refuse("a review-tagged benchmark needs rubric evidence")
    checked_named = {problem for ids in examples.values() for problem in ids}
    rubric_named = {problem for ids in rubric.values() for problem in ids}
    named = checked_named | rubric_named
    for capability in bound:
        if not carriers(capability):
            refuse(f"{capability} has no proved checker a check could pass, so a pack cannot bind it")

    # The pack is this benchmark's own, and the review has read every problem in it.
    if pack.get("checker") != "dsl":
        refuse('the pack needs checker = "dsl", so the proved engine works its answers out')
    # The review is of Florida's benchmarks: a pack citing the same code of another framework is not one of them.
    if found["cites"] != [(lookup.FLORIDA, code)]:
        said = ", ".join(f"{one} of {framework}" for framework, one in found["cites"] or ())
        refuse(f"the pack cites {said or 'no standard'}. It has to cite this benchmark of {lookup.FLORIDA} alone")
    problems = {p["id"]: p for p in pack.get("problem", [])}
    if any(p.get("part") for p in problems.values()):
        refuse("a problem in parts has no single checked answer to bind")
    if len(problems) < 3:
        refuse("a pack needs at least three problems")
    if len({p.get("form") for p in problems.values()}) < 3:
        refuse("a pack needs at least three different forms")
    if named != set(problems):
        refuse(f"the review names {sorted(named)} and the pack holds {sorted(problems)}")
    # A reader judges an open problem and code checks every other one: each is named where its evidence comes from.
    open_ids = {pid for pid, p in problems.items() if p.get("open") is True}
    if open_ids & checked_named:
        refuse(f"open problems {sorted(open_ids & checked_named)} belong in rubric, not examples")
    if missing_open := open_ids - rubric_named:
        refuse(f"open problems {sorted(missing_open)} need rubric evidence")
    if unchecked := set(problems) - open_ids - checked_named:
        refuse(f"checked problems {sorted(unchecked)} belong in examples, where their checks are held to the contract")
    for pid, item in problems.items():
        if pid in rubric_named and (why := _rubric_lines(item, language)):
            refuse(f"{pid} {why}")
        if box and pid in open_ids and pid in typed:
            refuse(f"open problem {pid} has no answer to type, so it takes no line in {RESPONSES.name}")

    # The shipped checker confirms the whole pack and leaves no doubt.
    if report["schema"] or set(report["problems"]) != set(problems):
        refuse(f"the shipped checker refuses the pack. {' '.join(report['schema'])}".strip())
    for problem, said in report["problems"].items():
        if not said["ok"] or said["errors"] or said["doubts"]:
            refuse(f"{problem} is not confirmed. {' '.join(said['errors'] + said['doubts'])}".strip())
    if not report["ok"]:
        refuse("the shipped checker refuses the pack")

    assignments, shown = {}, {capability: set() for capability in bound}
    for problem in problems:
        if problem not in checked_named:
            continue
        item, why = problems[problem], None
        if item.get("cross_check") is None:
            why = f"{problem} needs a cross_check, a second way to the answer"
        elif not report["problems"][problem]["traps"]:
            why = f"{problem} needs a trap, a wrong answer a known mistake leads to"
        elif box and problem not in typed:
            why = f"{problem} has no line in {RESPONSES.name}"
        if why:
            refuse(why)
        said, grades = report["problems"][problem], report["problems"][problem]["grades"]
        # With the answer box on, it takes the answer and each other right way to write it, and refuses the rest.
        if box:
            if grades["answer"] != "right":
                refuse(f"the answer box does not take the stated answer of {problem}")
            if wrong := [text for text, grade in grades["traps"].items() if grade != "notYet"]:
                refuse(f"the answer box does not refuse what the trap of {problem} gives: {wrong}")
            if wrong := [text for text, grade in grades["also"].items() if grade != "right"]:
                refuse(f"the answer box does not take {wrong} for {problem}")
            if wrong := [text for text, grade in grades["avoid"].items() if grade == "right"]:
                refuse(f"the answer box takes {wrong} for {problem}")
            if said["response"] and not FORMS.intersection(grades["avoid"].values()):
                refuse(f"{problem} asks for a form, so it needs a right value in another form among its answers to avoid")
        # The check ran on the proved code of a capability the benchmark binds.
        carried = {capability: exercised(capability, said["certified"]) for capability in bound}
        if not any(carried.values()):
            refuse(f"the check of {problem} passes no proved checker of {' or '.join(bound)}. "
                   f"It passed {said['certified'] or 'none'}")
        for capability, names in carried.items():
            shown[capability].update(names)
        given = ", ".join(f"{k} = {json.dumps(v, ensure_ascii=False)}" for k, v in (item.get("given") or {}).items())
        source = " ; ".join(line.strip() for line in item["check"].strip().splitlines() if line.strip())
        assignments[problem] = f"{source}{' with ' + given if given else ''} gives {said['answer']}"
    for capability, names in shown.items():
        if not names:
            refuse(f"no example exercises {capability}. Never bind a capability the examples do not run")
    return assignments, {capability: sorted(names) for capability, names in shown.items()}

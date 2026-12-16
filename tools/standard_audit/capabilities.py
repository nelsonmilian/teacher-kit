"""Map the curriculum to shared mathematical work without assigning coverage scores."""
from __future__ import annotations

import csv
import re
from collections import defaultdict

from audit import HERE, digest
import mathlib_audit

REGISTRY = HERE/"capabilities.tsv"
ROUTES = HERE/"capability_routes.tsv"

TAGS = {
    "construct": "Construct a representation or object", "data": "Collect data or conduct an experiment",
    "explain": "Explain or justify", "graph": "Read or draw a graph or diagram",
    "method": "Use the specified method", "model": "Interpret or model the situation",
    "notation": "Use the requested notation", "units": "Check units and measurement",
}

# Only these bindings connect capabilities to the audited translation.
# An import or a DSL example alone can never add a binding.
IMPLEMENTATION = {
    "linear.read": ["linear grammar", "linear rejection", "unique interpretation"],
    "linear.row": ["affine row"],
    "linear.step": ["each step"],
    "linear.solve": ["linear dispatch", "grammar miss", "arithmetic refusal", "exact lesson", "one unknown"],
    "linear.balance": ["both sides"],
    "linear.ray": ["exact ray"],
    "roots.read": ["power grammar", "power rejection"],
    "roots.solve": ["power dispatch", "integer extraction", "power solutions", "compact powers"],
}


def records(path, fields):
    data = {}
    with path.open(encoding="utf8") as f:
        rows = csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        if rows.fieldnames != fields:
            raise ValueError(f"Expected {fields} in {path}")
        for row in rows:
            key = row.pop(fields[0])
            if key in data:
                raise ValueError(f"Duplicate {key} in {path}")
            if not key or None in row or not all(row.values()):
                raise ValueError(f"Missing or extra field at {path.name} line {rows.line_num}")
            data[key] = row
    return data


def names(value, allowed, key):
    items = [] if value == "-" else value.split()
    if unknown := set(items).difference(allowed):
        raise ValueError(f"Unknown names for {key} {sorted(unknown)}")
    if len(set(items)) != len(items):
        raise ValueError(f"Duplicate name for {key}")
    return items


def closure(caps, keys):
    """Put dependencies before dependents and visit each capability once."""
    ordered, active = {}, set()

    def visit(key):
        if key in active:
            raise ValueError(f"Cycle in capability graph at {key}")
        if key not in caps:
            raise ValueError(f"Unknown capability {key}")
        if key in ordered:
            return
        active.add(key)
        for dep in caps[key]["dependencies"]:
            visit(dep)
        active.remove(key)
        ordered[key] = None

    for key in keys:
        visit(key)
    return list(ordered)


def load(codes, proofs):
    caps = records(REGISTRY, ["id","name","scope","dependencies"])
    routes = records(ROUTES, ["code","targets","review"])
    if set(routes) != set(codes):
        raise ValueError(f"Review benchmark catalog changes {set(codes) ^ set(routes)}")
    facts = mathlib_audit.bindings()
    if (set(facts) | set(IMPLEMENTATION)) - caps.keys():
        raise ValueError("Unknown capability in the proof index")
    for key, cap in caps.items():
        if not re.fullmatch(r"[a-z]+(?:\.[a-z]+)*", key):
            raise ValueError(f"Unknown ID format {key}")
        cap.update(dependencies=names(cap["dependencies"], caps, key), proofs=IMPLEMENTATION.get(key, []),
                   imports=facts.get(key, []), targets=[], uses=[], linked=[])
        if set(cap["proofs"]) - proofs.keys():
            raise ValueError(f"Unknown proof for {key}")
    closure(caps, caps)
    for code, row in routes.items():
        row["targets"] = names(row["targets"], caps, code)
        row["review"] = names(row["review"], TAGS, code)
        if not row["targets"]:
            raise ValueError(f"Missing candidate targets for {code}")
        row["needs"] = closure(caps, row["targets"])
        row["linked"] = []
        for key in row["targets"]:
            caps[key]["targets"].append(code)
        for key in row["needs"]:
            caps[key]["uses"].append(code)
    return caps, routes


def link(caps, row, bound, extra):
    """Expand a reviewed binding, keeping grade restrictions in the action index."""
    plan, code = row["plan"], row["code"]
    if (set(bound) - set(plan["targets"]) or bool(bound) != bool(row["examples"])
            or (extra and not bound) or (bound and row["candidate"])):
        raise ValueError(f"Review the evidence for {code}")
    plan["linked"] = list(bound)
    proofs = {}
    for key in closure(caps, bound):
        cap = caps[key]
        if not cap["proofs"]:
            raise ValueError(f"Missing implementation proof for {key}")
        cap["linked"].append(code)
        proofs.update(dict.fromkeys(cap["proofs"]))
    row["links"] = list(dict.fromkeys([*proofs,*extra]))


def attach_mathlib(data, report):
    """Re-evaluate the shipped DSL and bind each checked result to its actual source rows."""
    tasks, omitted = mathlib_audit.select()
    mathlib_audit.validate_record(report, tasks, omitted)
    rows = {row["code"]:row for row in data["rows"]}
    for row in rows.values():
        row.pop("calculations", None)
        row.pop("omissions", None)
    for skipped in omitted:
        rows[skipped["code"]].setdefault("omissions", []).append(skipped)
    refs, owners = {}, defaultdict(set)
    for task in tasks:
        name = task["name"]
        refs[name] = {k:task[k] for k in ("dsl","result","actions","claim")}
        for use in task["uses"]:
            code = use["code"]
            rows[code].setdefault("calculations", []).append(dict(use, name=name))
            for k in task["actions"]:
                owners[k].add(code)
    matched = [r for r in rows.values() if r.get("calculations")]
    examples = sum(len(r["calculations"]) for r in matched)
    data["mathlib"] = dict(revision=mathlib_audit.MATHLIB, declarations=len(report["facts"]),
                           statements=report["statements"],
                           examples=examples, fixtures=examples+len(omitted),
                           identities=sum(t["result"]["kind"]=="poly" for t in tasks),
                           calculations=len(tasks), benchmarks=len(matched),
                           standards=len({r["standard"] for r in matched}), tasks=refs,
                           controls=len(report["controls"]), omitted=len(omitted), source=report["file"])
    for key, cap in data["capabilities"].items():
        cap["calculations"] = sorted(owners[key])


def work_plan(data, selectors):
    """A union of work, with proposed dependencies distinct from reviewed proof links."""
    rows = data["rows"]
    if selectors:
        known = {r[k] for r in rows for k in ("code","standard")}
        if bad := set(selectors) - known:
            raise ValueError(f"Unknown benchmark or standard {sorted(bad)}")
        rows = [r for r in rows if r["code"] in selectors or r["standard"] in selectors]
    caps = data["capabilities"]
    needs = closure(caps, (k for r in rows for k in r["plan"]["targets"]))
    references = [p for row in rows for p in row.get("links", ())]
    imports = list(dict.fromkeys(n for k in needs for n in caps[k]["imports"]))
    calculations = [t["name"] for row in rows for t in row.get("calculations", ())]
    codes = {r["code"] for r in rows}
    bound = {k: [code for code in caps[k]["linked"] if code in codes] for k in needs}
    return dict(benchmarks=[row["code"] for row in rows], capabilities=needs, imports=imports,
                proofs=list(dict.fromkeys(references)), references=len(references),
                bound={key:v for key,v in bound.items() if v},
                unproved=[k for k in needs if not caps[k]["proofs"]],
                obligations={r["code"]:{k:r[k] for k in ("requires","scope","remaining")} for r in rows
                             if r["reviewed"]},
                calculations=list(dict.fromkeys(calculations)), examples=len(calculations),
                needs_review=[r["code"] for r in rows if not r["reviewed"]],
                rust_record=bool(data.get("implementation")), mathlib_record=bool(data.get("mathlib")))


def priorities(data):
    # Demand is a planning signal. Sort direct requests separately from indirect use.
    items = []
    for key, cap in data["capabilities"].items():
        targets = cap["targets"]
        if targets and not cap["proofs"]:
            items.append(dict(id=key, targets=len(targets), standards=len({c.rsplit(".",1)[0] for c in targets}),
                              uses=len(cap["uses"]), imports=len(cap["imports"])))
    return sorted(items, key=lambda x: (-x["targets"],-x["standards"],x["id"]))


def fingerprints():
    return {p.name:digest(p) for p in (REGISTRY, ROUTES, HERE/"standards.py", HERE/"capabilities.py",
                                       mathlib_audit.LIBRARY)}


def export(data, folder):
    """Write a self-contained offline view and both directions of the mapping."""
    import json

    folder.mkdir(parents=True, exist_ok=True)
    write_csv(folder/"capabilities.csv", [
        dict(id=key, name=c["name"], direct=len(c["targets"]), including_dependencies=len(c["uses"]),
             lesson_links=len(c["linked"]), dependencies=" ".join(c["dependencies"]),
             calculated_benchmarks=len(c["calculations"]) if "calculations" in c else "",
             library=" ".join(c["imports"]), rust_proofs=" ".join(data["proofs"][k]["theorem"] for k in c["proofs"]),
             scope=c["scope"])
        for key,c in data["capabilities"].items()
    ])
    write_csv(folder/"benchmark-plan.csv", [
        dict(code=r["code"], standard=r["standard"], reviewed=r["reviewed"], targets=" ".join(r["plan"]["targets"]),
             needs=" ".join(r["plan"]["needs"]), review_flags=" ".join(r["plan"]["review"]),
             links=" ".join(r["plan"]["linked"]), calculations=" ".join(t["name"] for t in r.get("calculations", [])),
             unchecked_fixtures=len(r.get("omissions", [])) if data.get("mathlib") else "",
             required=" + ".join(" or ".join(options) for options in r.get("requires", [])),
             remaining=r.get("remaining","Review the benchmark and its clarifications."), source=r["source"])
        for r in data["rows"]
    ])
    template = (HERE/"capability_map.html").read_text()
    records = ""
    if data.get("implementation"):
        records += '<a href="rust-proof.json">Rust proof record</a>'
    if data.get("mathlib"):
        records += '<a href="mathlib.lean">Lean calculations</a><a href="mathlib.json">Mathlib record</a>'
    content = json.dumps(data, ensure_ascii=False, separators=(",",":")).replace("<", r"\u003c")
    (folder/"capabilities.html").write_text(template.replace("<!--RECORDS-->", records).replace("/*INDEX*/", content))


def write_csv(file, rows):
    with file.open("w", newline="", encoding="utf8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

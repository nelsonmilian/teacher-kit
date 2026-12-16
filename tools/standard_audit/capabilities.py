"""Map the curriculum to shared mathematical work without assigning coverage scores."""
from __future__ import annotations

import csv
import re

from files import HERE, digest

REGISTRY = HERE/"capabilities.tsv"
ROUTES = HERE/"capability_routes.tsv"

TAGS = {
    "construct": "Construct a representation or object", "data": "Collect data or conduct an experiment",
    "explain": "Explain or justify", "graph": "Read or draw a graph or diagram",
    "method": "Use the specified method", "model": "Interpret or model the situation",
    "notation": "Use the requested notation", "units": "Check units and measurement",
}

# Only these bindings connect a capability to proofs of the translated Rust.
IMPLEMENTATION = {
    "add": ["own fractions exact", "checked sum", "checked difference", "checked same",
            "arith grammar", "arith eval", "arith eval fractions", "arith digit add"],
    "multiply": ["own fractions exact", "checked product", "checked quotient", "checked zero divisor",
                 "checked same", "arith grammar", "arith eval", "arith eval fractions"],
    "order": ["own fractions exact", "checked ordering", "checked order"],
    "equivalence": ["own fractions exact", "checked equiv", "checked same"],
    "absolute": ["own fractions exact", "checked abs"],
    "divide.remainder": ["checked div rem", "checked divides"],
    "factors": ["checked divides", "checked gcd", "checked lcm", "checked factor product", "checked parity"],
    "ratio": ["own fractions exact", "checked proportion", "checked unit rate"],
    "percent": ["own fractions exact", "checked percent"],
    "round": ["own fractions exact", "checked round half away"],
    "place": ["checked place value"],
    "represent": ["own fractions exact", "checked mixed number", "checked decimal rep"],
    "count": ["checked count sum"],
    "partition": ["own fractions exact", "checked partition"],
    "expr": ["own fractions exact", "arith grammar", "arith eval", "arith eval fractions", "subst eval"],
    "truth": ["own fractions exact", "checked relation subst", "checked order"],
    "missing": ["own fractions exact", "checked missing"],
    "units": ["own fractions exact", "checked unit convert", "checked dim op"],
    "time": ["checked clock hm", "checked elapsed minutes"],
    "money": ["own fractions exact", "checked money cents"],
    "complex": ["own fractions exact", "checked complex add", "checked complex sub", "checked complex mul",
                "checked complex div", "checked complex conj", "checked complex norm sq"],
    "vector": ["own fractions exact", "checked vec2 op", "checked vec2 scale", "checked vec2 dot",
               "checked vec2 cross"],
    "matrix": ["own fractions exact", "checked mat2 det", "checked mat2 inv", "checked dot eq"],
    "system": ["own fractions exact", "checked system 2x2", "checked dot eq"],
    "polynomial": ["own fractions exact", "checked poly eval", "checked poly eq", "checked poly div rem at"],
    "quadratic": ["own fractions exact", "checked quadratic disc", "checked quadratic root",
                  "checked quadratic vieta"],
    "rational.expr": ["own fractions exact", "checked rational expr at", "checked domain excluded"],
    "rewrite": ["own fractions exact", "checked poly eq"],
    "line": ["own fractions exact", "checked slope", "checked point on line", "checked line rel"],
    "halfplane": ["own fractions exact", "checked halfplane"],
    "plane": ["own fractions exact", "checked midpoint", "checked dist sq", "checked section point"],
    "angle": ["own fractions exact", "checked angle pair", "checked polygon angle sum"],
    "perimeter": ["own fractions exact", "checked perimeter"],
    "area": ["own fractions exact", "checked rect area", "checked triangle area", "checked trapezoid area",
             "checked shoelace area"],
    "solid": ["own fractions exact", "checked prism volume", "checked box surface area",
              "checked pyramid volume"],
    "shape": ["own fractions exact", "checked triangle class", "checked quad class"],
    "circle": ["own fractions exact", "checked point on circle", "checked circle arc sector"],
    "transform": ["own fractions exact", "checked rigid transform", "checked translate", "checked dilation"],
    "similar": ["own fractions exact", "checked similar sss"],
    "power": ["own fractions exact", "checked int pow"],
    "radical": ["own fractions exact", "checked radical product", "checked sqrt bracket"],
    "scientific": ["own fractions exact", "checked scientific"],
    "pythagoras": ["own fractions exact", "checked pythagoras"],
    "real.order": ["own fractions exact", "checked sqrt bracket", "checked sqrt order"],
    "frequency": ["own fractions exact", "checked relative freq"],
    "summary": ["own fractions exact", "checked mean", "checked variance", "checked sorted median"],
    "probability": ["own fractions exact", "checked prob event", "checked cond prob"],
    "enumerate": ["checked factorial", "checked perm comb"],
    "association": ["own fractions exact", "checked residual", "checked lsrl"],
    "inference": ["own fractions exact", "checked sample inference"],
    "plot.data": ["own fractions exact", "checked plot axis", "checked bin counts"],
    "compound": ["own fractions exact", "checked interval mem", "checked compound op"],
    "sequence": ["own fractions exact", "checked arith seq", "checked geom seq"],
    "finance": ["own fractions exact", "checked simple interest", "checked compound interest"],
    "function": ["own fractions exact", "checked function table", "checked avg rate"],
    "express": ["own fractions exact", "checked affine model"],
    "linear.read": ["linear grammar", "linear rejection", "unique interpretation"],
    "linear.row": ["affine row"],
    "linear.step": ["each step", "each step any number", "each step own fractions", "own fractions exact"],
    "linear.solve": ["linear dispatch", "grammar miss", "arithmetic refusal", "exact lesson", "one unknown",
                     "answer any number", "answer own fractions", "own fractions exact", "lesson own fractions"],
    "linear.balance": ["both sides"],
    "linear.ray": ["exact ray"],
    "roots.read": ["power grammar", "power rejection"],
    "roots.solve": ["power dispatch", "integer extraction", "power solutions", "compact powers"],
}

# Capabilities whose distinctive proved checkers live in `kit_math::school::*` as standalone
# library checkers (not yet invoked by a dedicated runtime caller; user DSL scripts using those
# concepts still get runtime certification from the proved Rational arithmetic/order checkers).
STANDALONE_LIBRARY = frozenset({
    "ratio", "place", "count", "partition", "missing",
    "angle", "perimeter", "solid", "shape", "circle", "similar",
    "pythagoras", "real.order", "frequency", "inference", "plot.data",
    "sequence", "finance", "function", "express",
})
RUNTIME_ENFORCED = frozenset(IMPLEMENTATION) - STANDALONE_LIBRARY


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
    if set(IMPLEMENTATION) - caps.keys():
        raise ValueError("Unknown capability in the proof index")
    if STANDALONE_LIBRARY - IMPLEMENTATION.keys():
        raise ValueError("Unknown capability in STANDALONE_LIBRARY")
    for key, cap in caps.items():
        if not re.fullmatch(r"[a-z]+(?:\.[a-z]+)*", key):
            raise ValueError(f"Unknown ID format {key}")
        enforcement = (
            "enforced" if key in RUNTIME_ENFORCED
            else "library" if key in STANDALONE_LIBRARY
            else "unproved"
        )
        cap.update(dependencies=names(cap["dependencies"], caps, key), proofs=IMPLEMENTATION.get(key, []),
                   enforcement=enforcement, targets=[], uses=[], linked=[])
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
    codes = {r["code"] for r in rows}
    bound = {k: [code for code in caps[k]["linked"] if code in codes] for k in needs}
    return dict(benchmarks=[row["code"] for row in rows], capabilities=needs,
                proofs=list(dict.fromkeys(references)), references=len(references),
                bound={key:v for key,v in bound.items() if v},
                unproved=[k for k in needs if not caps[k]["proofs"]],
                obligations={r["code"]:{k:r[k] for k in ("requires","scope","remaining")} for r in rows
                             if r["reviewed"]},
                needs_review=[r["code"] for r in rows if not r["reviewed"]],
                rust_record=bool(data.get("implementation")))


def priorities(data):
    # Demand is a planning signal. Sort direct requests separately from indirect use.
    items = []
    for key, cap in data["capabilities"].items():
        targets = cap["targets"]
        if targets and not cap["proofs"]:
            items.append(dict(id=key, targets=len(targets), standards=len({c.rsplit(".",1)[0] for c in targets}),
                              uses=len(cap["uses"])))
    return sorted(items, key=lambda x: (-x["targets"],-x["standards"],x["id"]))


def order(data):
    """Rank the unproved capabilities by how many benchmarks each next proof would complete.
    A benchmark is complete here when every capability it needs has a Rust proof. This plans
    proof work from the proposed routes. It reviews no benchmark."""
    caps = data["capabilities"]
    needs = [set(row["plan"]["needs"]) for row in data["rows"]]
    have = {key for key, cap in caps.items() if cap["proofs"]}
    complete = lambda keys: sum(need <= keys for need in needs)
    result = dict(proved=len(have), complete=complete(have), steps=[])
    left, done = sorted(set(caps)-have), complete(have)
    while left:
        best = max(left, key=lambda key: (complete(have|{key}), sum(key in need for need in needs)))
        left.remove(best)
        have.add(best)
        result["steps"].append(dict(id=best, name=caps[best]["name"], complete=complete(have),
                                    added=complete(have)-done))
        done = complete(have)
    return result


def fingerprints():
    return {p.name:digest(p) for p in (REGISTRY, ROUTES, HERE/"standards.py", HERE/"capabilities.py")}


def export(data, folder):
    """Write a self-contained offline view and both directions of the mapping."""
    import json

    folder.mkdir(parents=True, exist_ok=True)
    write_csv(folder/"capabilities.csv", [
        dict(id=key, name=c["name"], direct=len(c["targets"]), including_dependencies=len(c["uses"]),
             lesson_links=len(c["linked"]), enforcement=c["enforcement"],
             dependencies=" ".join(c["dependencies"]),
             rust_proofs=" ".join(data["proofs"][k]["claim"] for k in c["proofs"]),
             scope=c["scope"])
        for key,c in data["capabilities"].items()
    ])
    write_csv(folder/"benchmark-plan.csv", [
        dict(code=r["code"], standard=r["standard"], reviewed=r["reviewed"], targets=" ".join(r["plan"]["targets"]),
             needs=" ".join(r["plan"]["needs"]), review_flags=" ".join(r["plan"]["review"]),
             links=" ".join(r["plan"]["linked"]),
             required=" + ".join(" or ".join(options) for options in r.get("requires", [])),
             remaining=r.get("remaining","Review the benchmark and its clarifications."), source=r["source"])
        for r in data["rows"]
    ])
    template = (HERE/"capability_map.html").read_text()
    records = ""
    if data.get("implementation"):
        records += '<a href="rust-proof.json">Rust proof record</a>'
    content = json.dumps(data, ensure_ascii=False, separators=(",",":")).replace("<", r"\u003c")
    (folder/"capabilities.html").write_text(template.replace("<!--RECORDS-->", records).replace("/*INDEX*/", content))


def write_csv(file, rows):
    with file.open("w", newline="", encoding="utf8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

"""Index reviewed learner actions, proof dependencies and remaining work.

Each inner list under 'requires' is a choice. Every outer entry is required.
A link identifies a dependency. It never asserts coverage of a benchmark.
"""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

import capabilities
from capabilities import work_plan
from audit import HERE, OUT, ROOT, WASM, digest, write_json
from rust_proof.verify import THEOREMS, BRIDGES, validate_record

SOURCE = ROOT/"reference/best-math.json"
PDF = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf"
PARENTS = {"MA.6.AR.2", "MA.7.AR.2", "MA.8.AR.2", "MA.912.AR.2"}

# These names are checked against the runner's required axiom inventory.
PROOFS = {
    "linear grammar": ("SpellAssignment", "parse_iff"),
    "linear rejection": ("SpellAssignment", "reject_iff"),
    "unique interpretation": ("SpellAssignment", "unique"),
    "linear dispatch": ("AllAssigned", "solve_total"),
    "grammar miss": ("AllAssigned", "fallback_iff"),
    "arithmetic refusal": ("AllAssigned", "refused_iff"),
    "exact lesson": ("AllAssigned", "taught"),
    "exact ray": ("GradeEight", "ray_exact"),
    "power grammar": ("AllRead", "parse_iff"),
    "power rejection": ("AllRead", "reject_iff"),
    "power dispatch": ("AllRead", "solve_total"),
    "one unknown": ("Taught", "grouped"),
    "both sides": ("Taught", "grouped_pair"),
    "each step": ("CheckedSteps", "checks"),
    "affine row": ("Rows", "all_rows"),
    "grade seven": ("GradeSevenInput", "grade_seven"),
    "compact grade seven": ("Taught", "classroom_seven"),
    "undefined": ("Taught", "divide_zero"),
    "two slopes": ("RowBounds", "grade_eight_equations"),
    "compact two slopes": ("Taught", "classroom_equations"),
    "inequality and ray": ("GradeEight", "grade_eight"),
    "compact inequality and ray": ("Taught", "classroom_inequalities"),
    "integer extraction": ("PowerChoice", "choose_exact"),
    "power solutions": ("PowerReal", "real_solutions"),
    "compact powers": ("PowerInput", "grade_eight_roots"),
}

# Required products are separate from instruction notes and examples.
# "candidate" deliberately cannot carry a test or proof credit for this grade.
def entry(page, requires, scope, remaining, *, bound=(), extra=(), candidate=(), examples=()):
    return dict(page=page, requires=[x.split("|") for x in requires], scope=scope, remaining=remaining,
                bound=list(bound), extra=list(extra), candidate=list(candidate), examples=list(examples))


REVIEW = {
    "MA.6.AR.2.1": entry(76, ["classify each supplied integer"],
        "Truth of an equation or inequality with repeated terms and the variable on either side.",
        "Bind the whole candidate set and check every true and false label. A solved interval alone is incomplete.",
        candidate=["linear.row"]),
    "MA.6.AR.2.2": entry(77, ["write equation", "solve"],
        "One addition or subtraction. All terms and answers integral. Either side, math or real context.",
        "Check the model, integer constraints and instruction with drawings, objects, number lines and inverse operations.",
        candidate=["linear.solve"]),
    "MA.6.AR.2.3": entry(77, ["write equation", "solve"],
        "One multiplication or division. Integer terms and result, variable on either side.",
        "Check the model, nonzero divisor, divisibility and visual or manipulative explanations.",
        candidate=["linear.solve"]),
    "MA.6.AR.2.4": entry(77, ["find missing positive rational"],
        "Any missing position, all four operations, fractions and decimals.",
        "Handle a variable divisor separately with a domain guard. Check positivity and requested notation.",
        candidate=["linear.solve"]),
    "MA.7.AR.2.1": entry(85, ["write inequality", "solve", "symbols|graph"],
        "One operation, rational parameters, all four signs and both placements.",
        "Free text needs a faithful model. Check graph display bounds independently.",
        bound=["linear.solve","linear.ray"], extra=["grade seven","compact grade seven","undefined"],
        examples=["reverse","difference"]),
    "MA.7.AR.2.2": entry(85, ["write equation", "solve"],
        "Two operations with rational terms, either placement, grouped or distributed, math or real context.",
        "Only fixed templates check the model and its interpretation. Review independent story translations.",
        bound=["linear.solve"], extra=["grade seven","compact grade seven"], examples=["balance","total","noon"]),
    "MA.8.AR.2.1": entry(94, ["solve", "distinguish one, all or none"],
        "Rational linear equations including terms on both sides. Grouped and compact ax+b=cx+d allow 95 bits per component.",
        "Longer expressions and repeated variables still need a connection from their source syntax to the affine row.",
        bound=["linear.solve","linear.balance"], extra=["two slopes","compact two slopes"],
        examples=["balance","every","none"]),
    "MA.8.AR.2.2": entry(94, ["solve", "symbols", "graph"],
        "Rational scale and shift, grouped or distributed, both placements and four signs.",
        "The ray proof addresses membership. Display limits and scoring the rendered graph need separate checks.",
        bound=["linear.solve","linear.ray"], extra=["inequality and ray","compact inequality and ray"],
        examples=["ray"]),
    "MA.8.AR.2.3": entry(95, ["find every real solution"],
        "Square of an unknown with a whole target or cube with an integer target. Include zero and both signs where applicable.",
        "Target magnitude is limited to 32 bits. Wider spellings and the radical library still need verification.",
        bound=["roots.solve"], examples=["square","cube","zero","root"]),
    "MA.912.AR.2.1": entry(130, ["write equation", "solve"],
        "Represent a real situation with a multistep linear equation in one variable.",
        "Validate the contextual model, choices of variable, units and admissible solutions.", candidate=["linear.row"]),
    "MA.912.AR.2.2": entry(130, ["write equation in two variables"],
        "Start from a graph, description or table in math or a real context.",
        "Represent a line and convert among standard, slope-intercept and point-slope forms."),
    "MA.912.AR.2.3": entry(130, ["write parallel or perpendicular line through point"],
        "Given a line by points or equation, including horizontal and vertical cases.",
        "Check incidence and direction without dividing by a possibly zero slope."),
    "MA.912.AR.2.4": entry(130, ["graph function", "determine features", "interpret features"],
        "Read a table, equation or words. Address domain, range, intercepts and rate of change.",
        "Verify the graph, interpretations, degenerate coefficients and course-specific domain notation."),
    "MA.912.AR.2.5": entry(131, ["solve", "graph function", "interpret features", "determine constraints"],
        "Model a linear function in math or a real situation.",
        "Bind features and constraints to the context and enforce course-specific representations."),
    "MA.912.AR.2.6": entry(131, ["write inequality", "solve", "symbols|graph"],
        "One-variable linear inequalities including compound ones in mathematical and real settings.",
        "Check the model, intersection and union, endpoints, and the requested representation.", candidate=["linear.row"]),
    "MA.912.AR.2.7": entry(131, ["write inequality in two variables"],
        "Use a graph or description, allowing all inequality signs and zero coefficients.",
        "Check the boundary, included side, and equivalence in each applicable line form."),
    "MA.912.AR.2.8": entry(131, ["graph half-plane"],
        "Two-variable inequality including horizontal and vertical boundaries in math or a real setting.",
        "Verify the line, strictness and shading as a set of points in the plane."),
}

FIXTURES = {"MA.7.AR.2": "ma7_linear.toml", "MA.8.AR.2": "ma8_ar2.toml"}


def build():
    source = json.loads(SOURCE.read_text())
    codes = {b["code"]: b for b in source["benchmarks"]}
    selected = {key for key, b in codes.items() if b["standard"] in PARENTS}
    if len(codes) != len(source["benchmarks"]) or selected != REVIEW.keys():
        raise ValueError("Review curriculum changes before updating the action index")
    proofs = {}
    for name, (module, theorem) in PROOFS.items():
        namespace, names = THEOREMS[module]
        path = HERE/"rust_proof"/(module+".lean")
        if theorem not in names or f"#print axioms {theorem}" not in path.read_text().splitlines():
            raise ValueError(f"Missing audited theorem {name}")
        proofs[name] = dict(theorem=f"{namespace}.{theorem}", file=str(path.relative_to(ROOT)), source=digest(path))
    caps, routes = capabilities.load(codes, proofs)
    rows = []
    for code, b in codes.items():
        row = dict(code=code, standard=b["standard"], grade=b["grade"], strand=b["strand"],
                   summary=b["summary"], plan=routes[code], reviewed=code in REVIEW,
                   source=f"{PDF}#page={b['page']}")
        if code in REVIEW:
            record = REVIEW[code].copy()
            bound, extra = record.pop("bound"), record.pop("extra")
            if (b["page"] != record["page"] or not record["requires"] or not record["remaining"]
                    or set(extra) - proofs.keys() or set(record["candidate"]) - caps.keys()):
                raise ValueError(f"Review required for {code}")
            row.update(record, printed_page=b["page"]-5)
            capabilities.link(caps, row, bound, extra)
            if record["examples"]:
                row["fixture"] = "tests/fixtures/"+FIXTURES[b["standard"]]
        rows.append(row)
    return dict(catalog=digest(SOURCE), capabilities=caps, mapping=capabilities.fingerprints(),
                tags=capabilities.TAGS, benchmarks=len(rows), parents=len({b["standard"] for b in rows}),
                reviewed=len(REVIEW), unreviewed=len(rows)-len(REVIEW), proofs=proofs, rows=rows)


def check_examples(index):
    """Require a live assignment in the correct benchmark for each named example."""
    import subprocess
    import sys

    examples = {}
    for parent, name in FIXTURES.items():
        path = ROOT/"tests/fixtures"/name
        pack = subprocess.check_output([sys.executable, ROOT/"src/pack_file.py", "--json", path], text=True)
        results = json.loads(subprocess.check_output(["node", ROOT/"src/kit_check.mjs","pack-json"],
                                                      input=pack, text=True))
        for r in results:
            if r.get("ok") and r.get("derivation"):
                examples[parent,r["id"]] = r["derivation"]
    for row in index["rows"]:
        for problem in row.get("examples", []):
            d = examples.get((row["standard"], problem))
            if not d or d["benchmark"] != row["code"]:
                raise ValueError(f"Missing or misclassified example {problem} for {row['code']}")
            if ["graph"] in row["requires"] and not d.get("shade"):
                raise ValueError(f"Missing required graph in {problem}")
    return examples


def checked_index(rust_report=None, mathlib_report=None):
    data = build()
    examples = check_examples(data)
    data["runtime"] = dict(wasm=digest(WASM), fixtures={
        name: digest(ROOT/"tests/fixtures"/name) for name in FIXTURES.values()})
    for row in data["rows"]:
        if row.get("examples"):
            row["assignments"] = {key: examples[row["standard"],key]["input"] for key in row["examples"]}
    data["implementation"] = None
    if rust_report:
        record = json.loads(rust_report.read_text())
        validate_record(record)
        data["implementation"] = dict(
            report=digest(rust_report), translation=record["translation"],
            theorems=sum(len(record["axioms"][m]) for m in BRIDGES),
            mutations=len(record["rejected"]))
    data["mathlib"] = None
    if mathlib_report:
        capabilities.attach_mathlib(data, json.loads(mathlib_report.read_text()))
        data["mathlib"]["report"] = digest(mathlib_report)
    data["priorities"] = capabilities.priorities(data)
    return data


def export_map(folder, rust_report=None, mathlib_report=None):
    """Make an offline map without the external datasets or classifier."""
    data = checked_index(rust_report, mathlib_report)
    records = {}
    if rust_report:
        records["rust-proof.json"] = rust_report
    if mathlib_report:
        lean = mathlib_report.with_suffix(".lean")
        if not lean.is_file() or digest(lean) != data["mathlib"]["source"]:
            raise ValueError("Mathlib source does not match the checked record")
        records.update({"mathlib.json":mathlib_report, "mathlib.lean":lean})
    folder.mkdir(exist_ok=True, parents=True)
    for name, src in records.items():
        if src.resolve() != (folder/name).resolve():
            shutil.copyfile(src, folder/name)
    write_json(folder/"standards.json", data)
    capabilities.export(data, folder)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT/"standards.json")
    parser.add_argument("--rust-report", type=Path, help="check local translation evidence against this checkout")
    parser.add_argument("--mathlib-report", type=Path, help="recheck current DSL outputs against saved Mathlib evidence")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--plan", nargs="+", help="union of the work for one or more benchmark or standard codes")
    mode.add_argument("--impact", metavar="ID", help="list downstream uses of a capability")
    mode.add_argument("--priorities", action="store_true", help="rank proposed mathematical work by direct demand")
    mode.add_argument("--export", type=Path, metavar="DIR", help="write a standalone HTML, CSV and JSON map")
    args = parser.parse_args()
    if args.export:
        export_map(args.export, args.rust_report, args.mathlib_report)
        print(args.export/"capabilities.html")
        raise SystemExit(0)
    data = checked_index(args.rust_report, args.mathlib_report)
    if args.plan or args.impact or args.priorities:
        if args.impact and args.impact not in data["capabilities"]:
            parser.error(f"Unknown capability {args.impact}")
        result = (work_plan(data, args.plan) if args.plan else data["capabilities"][args.impact]
                  if args.impact else data["priorities"])
        if args.impact and data["mathlib"]:
            result = dict(result, statements={n:data["mathlib"]["statements"][n] for n in result["imports"]})
        print(json.dumps(result, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    args.out.parent.mkdir(exist_ok=True, parents=True)
    write_json(args.out, data)
    print(f"Reviewed {data['reviewed']} of {data['benchmarks']} benchmarks. "
          f"{data['unreviewed']} have no action review in this index.")

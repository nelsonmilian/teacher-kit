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
from files import HERE, OUT, ROOT, WASM, digest, write_json
from reviewed import DRAFT, REVIEW, entry
from rust_proof.verify import THEOREMS, BRIDGES, validate_record

SOURCE = ROOT/"reference/best-math.json"
PDF = "https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf"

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

FIXTURES = {"MA.7.AR.2": "ma7_linear.toml", "MA.8.AR.2": "ma8_ar2.toml"}


def build():
    source = json.loads(SOURCE.read_text())
    codes = {b["code"]: b for b in source["benchmarks"]}
    parents = {code.rpartition(".")[0] for code in REVIEW}
    selected = {key for key, b in codes.items() if b["standard"] in parents}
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
                    or record["remaining"].startswith(DRAFT)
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


def checked_index(rust_report=None):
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
    data["priorities"] = capabilities.priorities(data)
    return data


def export_map(folder, rust_report=None):
    """Make an offline map that opens without the repository."""
    data = checked_index(rust_report)
    folder.mkdir(exist_ok=True, parents=True)
    if rust_report and rust_report.resolve() != (folder/"rust-proof.json").resolve():
        shutil.copyfile(rust_report, folder/"rust-proof.json")
    write_json(folder/"standards.json", data)
    capabilities.export(data, folder)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT/"standards.json")
    parser.add_argument("--rust-report", type=Path, help="check local translation evidence against this checkout")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--plan", nargs="+", help="union of the work for one or more benchmark or standard codes")
    mode.add_argument("--impact", metavar="ID", help="list downstream uses of a capability")
    mode.add_argument("--priorities", action="store_true", help="rank proposed mathematical work by direct demand")
    mode.add_argument("--order", action="store_true",
                      help="rank the next proofs by how many benchmarks each would complete")
    mode.add_argument("--export", type=Path, metavar="DIR", help="write a standalone HTML, CSV and JSON map")
    args = parser.parse_args()
    if args.export:
        export_map(args.export, args.rust_report)
        print(args.export/"capabilities.html")
        raise SystemExit(0)
    data = checked_index(args.rust_report)
    if args.order:
        print(json.dumps(capabilities.order(data), ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if args.plan or args.impact or args.priorities:
        if args.impact and args.impact not in data["capabilities"]:
            parser.error(f"Unknown capability {args.impact}")
        result = (work_plan(data, args.plan) if args.plan else data["capabilities"][args.impact]
                  if args.impact else data["priorities"])
        print(json.dumps(result, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    args.out.parent.mkdir(exist_ok=True, parents=True)
    write_json(args.out, data)
    print(f"Reviewed {data['reviewed']} of {data['benchmarks']} benchmarks. "
          f"{data['unreviewed']} have no action review in this index.")

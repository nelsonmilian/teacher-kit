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
import examples as packs
import lookup  # the kit's catalogs: examples puts src on the path
from capabilities import work_plan
from files import HERE, OUT, ROOT, WASM, digest, write_json
from reviewed import DRAFT, REVIEW, entry
from rust_proof.verify import BRIDGES, CLAIMS, THEOREMS, validate_record

SOURCE = lookup.STANDARDS/f"{lookup.FLORIDA}.json"
STATED = HERE/"rust_proof/Claims.lean"
PDF = json.loads(SOURCE.read_text())["source"]["pdf"]

# The claims of the statement list, as the map names them. The runner has Lean's comparator judge each one.
PROOFS = {name.replace("_", " "): pair for name, pair in CLAIMS.items()}

# A lesson the engine generates is checked in its standard's pack. The engine names no standard: the review's lesson
# rule says which of its lessons are a benchmark's, from what its certificate shows (LESSON).
# A benchmark bound through a worksheet pack names its problems by required action, and has a pack of its own.
FIXTURES = {"MA.7.AR.2": "ma7_linear.toml", "MA.8.AR.2": "ma8_ar2.toml"}

# The steps of a linear lesson that undo an operation on the unknown, and those that collect like terms first.
UNDO = {"add", "subtract", "multiply", "divide", "subtract_from"}
COLLECT = {"simplify", "subtract_term"}


def lesson_facts(problem, derivation):
    """What a generated lesson's certificate shows of it: its operation; for a linear lesson its relation, how many
    operations on the unknown it undoes, and whether it collects like terms, as an unknown that cancels does."""
    if problem["math"]["operation"] != "isolate":
        return dict(operation=problem["math"]["operation"])
    rules = [step["rule"] for step in derivation["steps"]]
    return dict(operation="isolate", relation="equation" if derivation["input"][1] == "=" else "inequality",
                operations=sum(rule in UNDO for rule in rules),
                collects=any(rule in COLLECT for rule in rules) or derivation["outcome"] != "isolated")


def lesson_fits(rule, facts):
    """Whether a lesson with these facts is an example of the benchmark whose review gives this rule. A linear lesson
    that collects like terms fits only a rule that asks for it."""
    rule = {"operation": "isolate", "collects": False} | rule if rule.get("operation", "isolate") == "isolate" else rule
    return all(facts.get(key) == value for key, value in rule.items())


def generic(row):
    return isinstance(row.get("examples"), dict)


def florida():
    """Florida's benchmarks as the review reads them, from the kit's catalog: each with its grade (K is 0, high school
    912), strand, standard, wording and page in the edition; each standard's title; and the page each standard begins on."""
    _, _, clusters, rows = lookup.outline(lookup.catalog(lookup.FLORIDA))
    grade = lambda band: {"K": 0, "9-12": 912}[band] if band in ("K", "9-12") else int(band)
    return dict(benchmarks=[dict(code=row["code"], grade=grade(row["band"]), strand=row["domain"], standard=row["cluster"],
                                 summary=row["text"], page=row["page"]) for row in rows],
                standards={code: one["name"] for code, one in clusters.items()},
                standard_pages={code: int(one["url"].rsplit("#page=", 1)[1]) for code, one in clusters.items()})


def build():
    source = florida()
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
        proofs[name] = dict(claim="Kit." + name.replace(" ", "_"), stated=str(STATED.relative_to(ROOT)),
                            theorem=f"{namespace}.{theorem}", file=str(path.relative_to(ROOT)), source=digest(path))
    caps, routes = capabilities.load(codes, proofs)
    rows = []
    for code, b in codes.items():
        row = dict(code=code, standard=b["standard"], grade=b["grade"], strand=b["strand"],
                   summary=b["summary"], plan=routes[code], reviewed=code in REVIEW,
                   source=f"{PDF}#page={b['page']}")
        if code in REVIEW:
            record = REVIEW[code].copy()
            bound, extra = record.pop("bound"), record.pop("extra")
            rubric = record.pop("rubric", {})
            if (b["page"] != record["page"] or not record["requires"] or not record["remaining"]
                    or record["remaining"].startswith(DRAFT)
                    or set(extra) - proofs.keys() or set(record["candidate"]) - caps.keys()
                    or not isinstance(rubric, dict)):
                raise ValueError(f"Review required for {code}")
            row.update(record, printed_page=b["page"]-5, rubric=rubric)
            capabilities.link(caps, row, bound, extra)
            if generic(row) and (record["examples"] or rubric):
                row["fixture"] = str(packs.pack_path(code).relative_to(ROOT))
            elif record["examples"]:
                row["fixture"] = "tests/fixtures/"+FIXTURES[b["standard"]]
        rows.append(row)
    return dict(catalog=digest(SOURCE), capabilities=caps, mapping=capabilities.fingerprints(),
                tags=capabilities.TAGS, benchmarks=len(rows), parents=len({b["standard"] for b in rows}),
                reviewed=len(REVIEW), unreviewed=len(rows)-len(REVIEW), proofs=proofs, rows=rows)


def check_examples(index):
    """Attach checked inputs to each benchmark and record the reader selected by the shipped checker."""
    import subprocess
    import sys

    examples, problems = {}, {}
    for parent, name in FIXTURES.items():
        path = ROOT/"tests/fixtures"/name
        pack = subprocess.check_output([sys.executable, ROOT/"src/pack_file.py", "--json", path], text=True)
        results = json.loads(subprocess.check_output(["node", ROOT/"src/math_engine.mjs","pack-json"],
                                                      input=pack, text=True))
        problems.update(((parent, p["id"]), p) for p in json.loads(pack).get("problem", []))
        for r in results:
            if r.get("ok") and r.get("derivation"):
                examples[parent, r["id"]] = r
    bound = [row for row in index["rows"] if generic(row) and (row["examples"] or row.get("rubric"))]
    found = packs.reports(row["code"] for row in bound) if bound else {}
    for row in bound:
        assignments, exercised = packs.check(row, row["plan"]["linked"], found[row["code"]])
        if assignments:
            row["assignments"] = assignments
        if exercised:
            row["exercised"] = exercised
        if row.get("rubric"):
            row["criteria"] = packs.criteria(row, found[row["code"]])
    for row in index["rows"]:
        if generic(row):
            continue
        linear = "linear grammar" in row.get("links", [])
        assignments, readers = {}, {}
        if row.get("examples") and not row.get("lesson"):
            raise ValueError(f"Review required for {row['code']}: its generated examples need a lesson rule")
        for problem in row.get("examples", []):
            result, lesson = examples.get((row["standard"], problem)), problems.get((row["standard"], problem))
            if not result or not lesson or not lesson_fits(row["lesson"], lesson_facts(lesson, result["derivation"])):
                raise ValueError(f"Missing or misclassified example {problem} for {row['code']}")
            d = result["derivation"]
            # A graph the benchmark requires is the review's to ask for: the lesson draws its ray in the key.
            if ["graph"] in row["requires"] and not (lesson.get("key_figure") or {}).get("shade"):
                raise ValueError(f"Missing required graph in {problem}")
            assignments[problem] = d["input"]
            if linear:
                reader = result.get("linear_reader")
                if reader not in ("canonical", "general"):
                    raise ValueError(f"Missing or unknown linear reader in {problem} for {row['code']}")
                readers[problem] = reader
        if linear and "canonical" not in readers.values():
            raise ValueError(f"No canonical reader example for {row['code']}")
        if assignments:
            row["assignments"] = assignments
        if readers:
            row["readers"] = readers


def checked_index(rust_report=None):
    data = build()
    check_examples(data)
    fixtures = {name: digest(ROOT/"tests/fixtures"/name) for name in FIXTURES.values()}
    for row in data["rows"]:
        if generic(row) and (row["examples"] or row.get("rubric")):
            fixtures[row["fixture"].removeprefix("tests/fixtures/")] = digest(ROOT/row["fixture"])
    if len(fixtures) > len(FIXTURES):
        fixtures[str(packs.RESPONSES.relative_to(ROOT/"tests/fixtures"))] = digest(packs.RESPONSES)
    data["runtime"] = dict(wasm=digest(WASM), fixtures=fixtures)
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

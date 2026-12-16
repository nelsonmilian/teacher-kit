"""Render an offline summary. Refuse to combine incomplete runs and unrelated builds."""
import argparse
import json
import re
import shutil
import subprocess
import sys
import zipfile
from collections import Counter

from audit import HERE, OUT, ROOT, WASM, digest
import grade_eight
import prove
from lean_checks import matches_inventory, matches_toolchain
from replay import verify
import standards


def read(path):
    return json.loads((OUT / path).read_text(encoding="utf8"))


def validate_proof(proof, lessons, edges):
    good, bad = prove.controls()
    if (any(proof[k] != lessons[k] for k in ("wasm", "traces", "grader"))
            or proof["constant_traces"] != edges["traces"]
            or proof.get("runner") != prove.fingerprints()
            or proof["proof"] != digest(prove.PROOF) or proof["export"] != digest(HERE/"lessons.py")
            or proof["replay"] != digest(HERE/"replay.py")
            or proof["accepted"] != sum(lessons["groups"].values())
            or proof["constants"] != edges["groups"]["all"] + edges["groups"]["empty"]
            or lessons["tests"] != lessons["passed_tests"]
            or proof["valid_controls"] != len(good) or proof["rejected"] != list(bad)
            or not matches_toolchain(proof) or not matches_inventory(proof.get("axioms"), prove.THEOREMS)):
        raise ValueError("Missing or stale Lean evidence")


def production(matrix):
    lessons, proof, edges = map(read, ("lessons.json", "proof.json", "edges.json"))
    validate_proof(proof, lessons, edges)
    prove.records(lessons, "lessons.jsonl", "traces.txt")
    prove.records(edges, "edges.jsonl", "constant-traces.txt", edges=True)
    if (lessons["grader"] != digest(ROOT/"web/core.js")
            or lessons.get("order") != digest(OUT/"order-components.json")
            or lessons["groups"]["order"] != len(read("order-components.json")["rows"])
            or lessons["groups"]["external"] != 991):
        raise ValueError("Re-run lessons.py --external --components against the current grader")
    focus = {(row["code"], form) for row in matrix["rows"] if row["standard"] == "MA.7.AR.2"
             for form, state in row["cells"].items() if state != "na"}
    examples = [row for row in matrix["cases"] if row["source"].startswith("g7-linear.tsv#")]
    passed = {(row["code"], row["form"]) for row in examples
              if row["state"] == "both" and not row["review"] and row["jsCheck"]["pass"] and row["rust"]["pass"]}
    if passed != focus or len(focus) != 13:
        raise ValueError("Missing paired MA.7.AR.2 cases")
    return dict(lessons=lessons["groups"], tests=lessons["tests"], total=proof["accepted"],
                constants=proof["constants"], invalid=edges["groups"]["invalid"], paired=len(passed),
                theorems=len(proof["axioms"]), mutants=len(proof["rejected"]))


def collect():
    sys.path.insert(0, str(ROOT / "tools"))
    import verification_matrix
    sys.path.pop(0)
    matrix, grid, replay = map(read, ("matrix/evidence.json", "algebra-summary.json", "replay.json"))
    external, fresh, packs, laws = map(read, ("external.json", "fresh.json", "pack-summary.json", "laws.json"))
    families, graphs = read("families.json"), read("graphs.json")
    if matrix["fingerprints"] != verification_matrix.fingerprints() or laws["script_sha256"] != digest(HERE/"laws.py"):
        raise ValueError("Re-run the matrix and algebraic checks")
    wasm = digest(WASM)
    if {wasm, graphs["wasm"], families["wasm"], grid["wasm_sha256"], matrix["fingerprints"]["wasm"], external["wasm"],
            fresh["wasm"], packs["wasm"], replay["wasm"]} != {wasm}:
        raise ValueError("Evidence does not match the current build")
    if (families["passed"] != families["total"] or families["counts"].get("match") != grid["total"]
            or grid["passed"] != grid["total"] or packs["first_failures"] or graphs["first_failures"]):
        raise ValueError("Review the failed cases before publishing this report")
    data = production(matrix)
    counts = graphs["counts"]
    if (counts["correct"]["combined_clean"] != counts["correct"]["total"]
            or any(counts[k]["rust_rejected"] != counts["correct"]["total"] for k in ("ray","endpoint","position"))
            or replay["proposed"] != grid["total"]):
        raise ValueError("Incomplete graph or alternate-route evidence")
    demos = replay["examples"]
    if len(demos) != 4 or not all(verify(r["input"], r["steps"], r["answer"], r["shade"]) for r in demos):
        raise ValueError("Unexpected teaching paths")
    if replay["checked"] != grid["total"] or not all(replay["rejected"].values()):
        raise ValueError("Missing replay evidence")
    corpora = [*external["rows"], *fresh["rows"]]
    verified = Counter(r["source"] for r in corpora if r["state"] == "pass")
    if any(r["state"] == "fail" for r in corpora):
        raise ValueError("Resolve the external calculation failures before publishing this report")
    routing = []
    for stage, tag in [("pilot", ""), ("fresh", "-fresh")]:
        decisions = [r for r in read("structural.json") if r["stage"] == stage]
        comparison = {}
        identifiers = {r["id"]: r["target"] for r in decisions}
        for name, suffix in [("three", ""), ("eight", "-neighbors")]:
            result = read("routing" + tag + suffix + ".json")
            targets = {r["id"]: r["target"] for r in result["decisions"] if r["source"] != "controls"}
            if targets != identifiers:
                raise ValueError("Mismatched classifier inputs")
            comparison[name] = result["metrics"]["external"]["correct"]
        routing.append(dict(total=len(decisions), other=list(identifiers.values()).count("other"),
                            **comparison, **Counter(r["state"] for r in decisions)))
    states = Counter(v for row in matrix["rows"] for v in row["cells"].values())
    return dict(production=data, demos=demos, grid=grid, families=families["total"],
                grouping=families["controls"]["lost_grouping"]["counts"],
                graphs=sum(n["rust_rejected"] for n in graphs["counts"].values()), replayed=replay["checked"], rejected=sum(replay["rejected"].values()),
                source=verified["linear-test"]+verified["mathcamps-equations"],
                curated=verified["mathfish-test"]+verified["mathfish-dev"],
                packs=packs["counts"], laws=laws["unsat"], counterexamples=laws["sat_controls"],
                routing=routing, matrix=states, benchmarks=len(matrix["rows"]), standards=len(matrix["standards"]))


# A fixed public file list keeps raw datasets, private notes and unrelated
# workspace material out of the portable inspection copy.
PACKAGE = (
    "index.html", "solve.html", "teacher.html", "practice.html", "worksheet.html", "lesson.toml",
    "README.md", "LICENSE", "standards-map.html", "Linear.lean", "proof.json", "lessons.json",
    "lessons.jsonl", "traces.txt", "edges.json", "edges.jsonl", "constant-traces.txt",
    "order-components.json", "algebra-summary.json", "families.json", "family-prompts.jsonl",
    "graphs.json", "laws.json", "pack-summary.json", "replay.json", "teaching.json",
    "matrix/index.html", "matrix/cases.csv", "matrix/controls.csv", "matrix/evidence.json",
    "matrix/forms.csv", "matrix/grades.csv", "matrix/matrix.csv", "matrix/methods.csv",
    "matrix/not_applicable.csv", "matrix/operations.csv", "matrix/standards.csv",
    "standards.json", "grade-eight/lesson.toml", "grade-eight/practice.html",
    "grade-eight/worksheet.html", "grade-eight/teacher.html", "grade-eight/proof.json",
    "grade-eight/roots.json", "grade-eight/traces.txt", "grade-eight/lessons.jsonl",
    "Powers.lean", "grade-eight/root-traces.txt", "capabilities.html", "benchmark-plan.csv", "capabilities.csv",
)


def package(include_rust=False, include_mathlib=False):
    files = PACKAGE + (("rust-proof.json",) if include_rust else ())
    if include_mathlib:
        files += ("mathlib.lean", "mathlib.json")
    for name in files:
        path = OUT/name
        if not path.is_file() or path.is_symlink() or path.resolve() != OUT.resolve()/name:
            raise ValueError(f"Missing or unexpected artifact {name}")
    for name in ("index.html", "capabilities.html"):
        page = (OUT/name).read_text(encoding="utf8")
        for link in re.findall(r'href="([^"]+)"', page):
            local = link.split("#", 1)[0]
            if local and not local.startswith("https://") and local not in files:
                raise ValueError(f"Unpackaged link {local}")
    manifest = "".join(f"{digest(OUT/name)}  {name}\n" for name in files)
    archive = OUT/"teacher-kit-audit.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=7) as bundle:
        for name in files:
            bundle.write(OUT/name, name)
        bundle.writestr("SHA256SUMS", manifest)
    with zipfile.ZipFile(archive) as bundle:
        if bundle.testzip() or set(bundle.namelist()) != set(files) | {"SHA256SUMS"}:
            raise ValueError("Incomplete archive")
    return archive


def pages(folder, fixture):
    shutil.copyfile(ROOT/"tests/fixtures"/fixture, folder/"lesson.toml")
    for name, options in [("teacher", []), ("practice", ["--students","--on-screen"]), ("worksheet", ["--students"])]:
        subprocess.run([sys.executable, str(ROOT/"src/build_page.py"), str(folder/"lesson.toml"),
                        *options, "--out", str(folder/(name+".html"))], check=True, cwd=ROOT)


def build(include_rust=False, include_mathlib=False):
    from playground import build as solver
    data = collect()
    eight = grade_eight.validate(OUT/"grade-eight")
    index = standards.export_map(OUT, OUT/"rust-proof.json" if include_rust else None,
                                 OUT/"mathlib.json" if include_mathlib else None)
    plan = standards.work_plan(index, [])
    library = index.get("mathlib")
    data.update(eight=eight["results"], powers=eight["powers"], implementation=index["implementation"],
                reviewed=index["reviewed"], unreviewed=index["unreviewed"],
                capabilities=len(index["capabilities"]), references=plan["references"],
                distinct=len(plan["proofs"]), linked=sum(bool(r.get("links")) for r in index["rows"]),
                library={k: library[k] for k in ("declarations","calculations","examples","benchmarks",
                                                  "standards","fixtures","identities","omitted")}
                if library else None)
    content = json.dumps(data, ensure_ascii=False).replace("<", r"\u003c")
    template = (HERE/"report.html").read_text(encoding="utf8")
    link = '<a href="rust-proof.json">Inspect the Rust proof record</a>' if include_rust else ""
    math_links = ('<a href="mathlib.lean" download>Lean calculations</a> &nbsp; · &nbsp; '
                  '<a href="mathlib.json">Mathlib record</a>') if include_mathlib else ""
    solver(OUT/"solve.html")
    shutil.copyfile(prove.PROOF, OUT/"Linear.lean")
    shutil.copyfile(prove.powers.PROOF, OUT/"Powers.lean")
    shutil.copyfile(ROOT/"LICENSE", OUT/"LICENSE")
    shutil.copyfile(HERE/"bundle.md", OUT/"README.md")
    pages(OUT, standards.FIXTURES["MA.7.AR.2"])
    pages(OUT/"grade-eight", standards.FIXTURES["MA.8.AR.2"])
    subprocess.run([sys.executable, str(ROOT/"src/build_map.py"), "--out", str(OUT/"standards-map.html")],
                   check=True, cwd=ROOT)
    template = template.replace("<!--RUST-->", link).replace("<!--MATHLIB-->", math_links)
    (OUT/"index.html").write_text(template.replace("/*AUDIT*/", content), encoding="utf8")
    print(OUT/"index.html")
    print(package(include_rust, include_mathlib))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-proof", action="store_true", help="require and package the Rust translation record")
    parser.add_argument("--mathlib-proof", action="store_true", help="bind the Mathlib record to the current DSL results")
    args = parser.parse_args()
    build(args.rust_proof, args.mathlib_proof)

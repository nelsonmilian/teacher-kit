"""Render a small offline summary. Refuse to combine incomplete runs and unrelated builds."""
import json
import re
import shutil
import subprocess
import sys
import zipfile
from collections import Counter

from audit import HERE, OUT, ROOT, WASM, digest
import prove
from replay import verify


def read(path):
    return json.loads((OUT / path).read_text(encoding="utf8"))


def validate_proof(proof, lessons, edges):
    good, bad = prove.controls()
    if (any(proof[k] != lessons[k] for k in ("wasm", "traces", "grader"))
            or proof["constant_traces"] != edges["traces"]
            or proof["proof"] != digest(prove.PROOF) or proof["export"] != digest(HERE/"lessons.py")
            or proof["accepted"] != sum(lessons["groups"].values())
            or proof["constants"] != edges["groups"]["all"] + edges["groups"]["empty"]
            or lessons["tests"] != lessons["passed_tests"]
            or proof["valid_controls"] != len(good) or proof["rejected"] != list(bad)
            or set(proof["axioms"]) != prove.THEOREMS
            or any(set(value.split(", ")) - {"propext", "Classical.choice", "Quot.sound"}
                   for value in proof["axioms"].values())):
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
)


def package():
    page = (OUT/"index.html").read_text(encoding="utf8")
    for link in re.findall(r'href="([^"]+)"', page):
        local = link.split("#", 1)[0]
        if local and not local.startswith("https://") and local not in PACKAGE:
            raise ValueError(f"Unpackaged link {local}")
    for name in PACKAGE:
        path = OUT/name
        if not path.is_file() or path.is_symlink() or path.resolve() != OUT.resolve()/name:
            raise ValueError(f"Missing or unexpected artifact {name}")
    manifest = "".join(f"{digest(OUT/name)}  {name}\n" for name in PACKAGE)
    archive = OUT/"teacher-kit-audit.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=7) as bundle:
        for name in PACKAGE:
            bundle.write(OUT/name, name)
        bundle.writestr("SHA256SUMS", manifest)
    with zipfile.ZipFile(archive) as bundle:
        if bundle.testzip() or set(bundle.namelist()) != set(PACKAGE) | {"SHA256SUMS"}:
            raise ValueError("Incomplete archive")
    return archive


def build():
    from playground import build as solver
    content = json.dumps(collect(), ensure_ascii=False).replace("<", r"\u003c")
    template = (HERE/"report.html").read_text(encoding="utf8")
    solver(OUT/"solve.html")
    shutil.copyfile(ROOT/"tests/fixtures/ma7_linear.toml", OUT/"lesson.toml")
    shutil.copyfile(prove.PROOF, OUT/"Linear.lean")
    shutil.copyfile(ROOT/"LICENSE", OUT/"LICENSE")
    shutil.copyfile(HERE/"bundle.md", OUT/"README.md")
    for name, options in [("teacher", []), ("practice", ["--students","--on-screen"]), ("worksheet", ["--students"])]:
        subprocess.run([sys.executable, str(ROOT/"src/build_page.py"), str(OUT/"lesson.toml"),
                        *options, "--out", str(OUT/(name+".html"))], check=True, cwd=ROOT)
    subprocess.run([sys.executable, str(ROOT/"src/build_map.py"), "--out", str(OUT/"standards-map.html")],
                   check=True, cwd=ROOT)
    (OUT/"index.html").write_text(template.replace("/*AUDIT*/", content), encoding="utf8")
    print(OUT/"index.html")
    print(package())


if __name__ == "__main__":
    build()

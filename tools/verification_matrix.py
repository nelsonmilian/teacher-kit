"""Run the standard-by-problem-form matrix against the math engine (Rust, run as WASM).

    python3 tools/verification_matrix.py
    python3 tools/verification_matrix.py --out dist/verification
    python3 tools/verification_matrix.py --framework us-ca.ccssm-2013

The rows are a framework's standards, from its catalog: Florida's B.E.S.T. unless --framework names another
(lookup.py frameworks lists them). The cases name the standard each is an example of.

A row asserts one named example. The catalog, topic links and worksheet metadata
are never counted as evidence of correct computation or grading.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import lookup  # noqa: E402
from pack_file import CHECK_NAMES, FORMS, RESPONSE_KINDS, SHOW_AS  # noqa: E402

# The links from a framework's standards to the topics of the reference, where the kit has them: Florida's.
TOPICS = {lookup.FLORIDA: ROOT / "reference/best-topics.json"}

FIXTURES = ROOT / "tests/verification"
CONTROLS = ROOT / "tests/operations"
APPLICABILITY = ROOT / "tests/applicability"
# Each framework's cases and not-applicable cells, where the kit has them: Florida's.
EVIDENCE = {lookup.FLORIDA: (FIXTURES, APPLICABILITY)}
FIELDS = ("code", "form", "family", "prompt", "answer", "reject", "dsl", "show", "also", "rule", "avoid", "review")
NA_FIELDS = ("code", "form", "reason")
LABELS = {
    "pass": "Passes", "failed": "Failed",
    "review": "Teacher review", "untested": "Untested", "na": "Not applicable",
}


# Only the named calculation surface belongs in the arithmetic count. The
# remaining names supply context.
OTHER = dict.fromkeys(("extra","known","given","figure","keep"), "context")
# The fixtures use the math engine's language. Look for global calls and
# constants in the source of a verified case, never in prose, strings or comments.
SKIP = re.compile(r"""(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*|//[^\n]*|/\*[\s\S]*?\*/)""")
WORD = re.compile(r"(?<![\w$.])([A-Za-z_$][\w$]*)\s*(\(|\.|\b)")
CONSTANTS = {"I","PI","E"}
OBJECTS = {"given","figure"}


def names_in(expression):
    code = re.sub(r"\s*\.\s*(?=[A-Za-z_$])", ".", SKIP.sub(" ",expression))
    return {name for name, token in WORD.findall(code)
            if name in CHECK_NAMES and (name in CONSTANTS or name in OBJECTS or token == "("
                                         or (name in {"asin","acos","atan"} and token == "."))}


# The check programs are deliberately short. Record a method only on
# its explicit receiver. E.g. .add on a point does not exercise matrices.
# Different constructors for the same type share methods. The index uses
# one representative constructor for each calculation, with separate
# programs for a polynomial and a quotient of polynomials.
METHOD_GROUPS = {
    "F": "abs add ceil cmp div eq floor ge gt isWhole le lt mod mul neg pow sub",
    "root": "add anyForm cmp div eq ge gt le lt mul neg pow sign sub",
    "Complex": "abs add arg conj div eq im mul neg pow re sub",
    "P": ("add antiderivative as at bottom coef complexRoots constant degree derivative div dividedBy "
          "eq factored inflections integral leading letters maxima minima mul multiplicity name neg pow "
          "quotient remainder roots standard sub termCount top turningPoints vertex vertexForm where"),
    "P.div": "add as at bottom derivative div eq integral letters mul neg pow sub top",
    "factorial": "div",
    "Point": "add distance midpoint slope sub",
    "Vector": "add cross dot length sub times",
    "SetOf": "has intersect list minus subsets union",
    "Interval": "and except has of or",
    "Equation": "meets solvedFor standard",
    "Inequality": "has",
    "Piecewise": "at",
    "primes": "list repeated",
    "expanded": "places",
    "Sum": "value",
    "Amount": "add as cmp sub times to total",
    "Time": "add as sub until",
    "Fraction": "mixed over simplest value",
    "Mixed": "improper",
    "Ratio": "list share simplest times total",
    "Matrix": "add det entry inverse mul rank solutionType sub transpose",
    "Logic": "always and contrapositive converse equivalent iff implies inverse letters nand nor not or table value xor",
    "Every": "add and div inDegrees letter mul sub within",
    "Data": ("five frequency iqr line list mad max mean median min mode outliers q1 q3 r range sd sorted "
             "sum variance whiskers"),
    "normal": "above below between beyond cutoff outside",
    "binomial": "atLeast atMost exactly",
    "Network": "colors connected degree odd placed shortest total tree vertices",
    "Schedule": "critical finish job late length slack start",
    "Tree": "chance paths",
    "Relation": "domain function inputs oneToOne outputs range",
    "Machine": "in out",
    "Election": "borda condorcet first majority named pairwise plurality points prefer runoff total",
    "Pattern": "at",
    "sin": "add at bottom derivative div eq integral letters mul neg pow sub top",
    "Integral": "value",
    "Sigma": "value",
}
STATIC = ("asin.all", "acos.all", "atan.all", "Complex.root", "Complex.polar")
METHODS = tuple(f"{kind}.{m}" for kind, methods in METHOD_GROUPS.items() for m in methods.split()) + STATIC
MEMBER = re.compile(r"\s*\.\s*([A-Za-z_$]\w*)\s*\(")


def methods_in(expression):
    code = SKIP.sub(" ", expression)
    # Pair delimiters once, including nested calls within the arguments.
    ends, pending = {}, []
    for pos, ch in enumerate(code):
        if ch == "(":
            pending.append(pos)
        elif ch == ")" and pending:
            ends[pending.pop()] = pos + 1
    seen = set()
    for match in WORD.finditer(code):
        name, token = match.groups()
        pos = match.end() - 1
        if token == ".":
            method = MEMBER.match(code, pos)
            if method and (path := f"{name}.{method[1]}") in STATIC:
                seen.add(path)
        while token == "(" and name in METHOD_GROUPS and pos in ends:
            method = MEMBER.match(code, ends[pos])
            if not method:
                break
            path = f"{name}.{method[1]}"
            if path in METHODS:
                seen.add(path)
            pos, name = method.end() - 1, path
    return seen


def operations(cases, controls, *, methods=False):
    inventory = METHODS if methods else CHECK_NAMES
    found = defaultdict(list)
    for case in (*controls, *cases):
        if not case["dsl"]:
            continue
        names = (methods_in if methods else names_in)(case["dsl"])
        if case["code"] in inventory and case["code"] not in names:
            raise ValueError(f'{case["source"]} does not reference its named helper')
        for name in names:
            found[name].append(case)
    rows = []
    for name in inventory:
        seen = found[name]
        passed = [c for c in seen if c["state"] == "pass"]
        # Prefer a short, direct call to the helper over an incidental use.
        example = min(passed or seen, key=lambda c: (c["code"]!=name, not c["dsl"].startswith(name), len(c["dsl"])),
                      default={})
        sample = {k:example.get(k,"") for k in ("source","code","form","family","prompt","answer","reject","given","dsl")}
        group = "method" if methods else OTHER.get(name, "math")
        rows.append(dict(helper=name, group=group, examples=len(seen), passed=len(passed), **sample))
    return rows


def load_cases(folder, codes):
    """The cases in the folder, each for one of the standards whose codes are given; any other is refused."""
    cases = []
    seen = set()
    for file in sorted(folder.glob("*.tsv")):
        with file.open(encoding="utf-8") as stream:
            reader = csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE, restval="")
            if tuple(reader.fieldnames or []) not in (FIELDS, (*FIELDS, "given")):
                raise ValueError(f"{file.name} needs the header {' '.join(FIELDS)}")
            for row in reader:
                ref = f"{file.name}#{reader.line_num}"
                if None in row:
                    raise ValueError(f"{ref} has too many fields")
                case = {k: row.get(k, "").strip() for k in FIELDS}
                if case["code"] not in codes or case["form"] not in FORMS or not case["family"] or not case["prompt"]:
                    raise ValueError(f"{ref} needs a known benchmark, form, family and prompt")
                if case["show"] and case["show"] not in SHOW_AS:
                    raise ValueError(f"{ref} unknown display format")
                if case["rule"] and not (
                    (case["rule"] in RESPONSE_KINDS and case["rule"] != "isolated")
                    or case["rule"] in ("simplified", *(f"scientific:{n}" for n in range(1, 21)))
                    or re.fullmatch(r"isolated:[a-zA-Z]", case["rule"])
                ):
                    raise ValueError(f"{ref} unknown response rule")
                case["given"] = row.get("given", "").strip()
                if case["given"]:
                    values = json.loads(case["given"])
                    if not isinstance(values, dict) or not case["dsl"]:
                        raise ValueError(f"{ref} needs a map of inputs and a computation")
                if not case["dsl"] and case["review"]:
                    if any(case[k] for k in FIELDS[4:-1]):
                        raise ValueError(f"{ref} cannot mix an unscored rubric with partial checks")
                elif not all(case[k] for k in ("answer", "reject", "dsl")) or case["answer"] == case["reject"]:
                    raise ValueError(f"{ref} needs a computation and distinct right and wrong answers")
                if case["dsl"]:
                    responses = [case["answer"], case["reject"]]
                    for key in ("also", "avoid"):
                        if case[key]:
                            responses.extend(s.strip() for s in case[key].split("¦"))
                    if "" in responses or len(set(responses)) < len(responses):
                        raise ValueError(f"{ref} empty or repeated test response")
                key = (case["code"], case["form"], case["prompt"])
                if key in seen:
                    raise ValueError(f"{ref} repeats a case")
                seen.add(key)
                cases.append(dict(case, source=ref))
    if not cases:
        raise ValueError(f"No cases in {folder}")
    return cases


def load_not_applicable(folder, codes, covered=()):
    if not folder.exists():
        return []
    entries = []
    seen = set()
    covered_cells = set(covered)
    for file in sorted(folder.glob("*.tsv")):
        with file.open(encoding="utf-8") as stream:
            reader = csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_NONE, restval="")
            if tuple(reader.fieldnames or []) != NA_FIELDS:
                raise ValueError(f"{file.name} needs the header {' '.join(NA_FIELDS)}")
            for row in reader:
                ref = f"{file.name}#{reader.line_num}"
                if None in row:
                    raise ValueError(f"{ref} has too many fields")
                entry = {k: row.get(k, "").strip() for k in NA_FIELDS}
                if entry["code"] not in codes or entry["form"] not in FORMS:
                    raise ValueError(f"{ref} needs a known benchmark and form")
                if len(entry["reason"]) < 12:
                    raise ValueError(f"{ref} needs a specific reason for marking not applicable")
                key = (entry["code"], entry["form"])
                if key in seen:
                    raise ValueError(f"{ref} repeats a not-applicable cell")
                if key in covered_cells:
                    raise ValueError(f"{ref} marks a cell not applicable that already has an example")
                seen.add(key)
                entries.append(dict(entry, source=ref))
    return entries


def execute(cases):
    reports = subprocess.run(
        ["node", str(ROOT / "tools/verify_cases.mjs")], input=json.dumps(cases), text=True, capture_output=True, cwd=ROOT
    )
    if reports.returncode:
        raise RuntimeError(reports.stderr[-3500:])
    return [dict(c, **result) for c, result in zip(cases, json.loads(reports.stdout), strict=True)]


def cell(cases, na_reason=None):
    if not cases:
        return "na" if na_reason else "untested"
    states = {case["state"] for case in cases} - {"review"}
    if not states:
        return "review"
    if states == {"pass"}:
        return "pass"
    return "failed"


def fingerprints(framework=lookup.FLORIDA):
    files = {
        "wasm": ROOT / "web/wasm/math_engine.wasm",
        "core": ROOT / "web/core.js",
        "bridge": ROOT / "src/math_engine.mjs",
        "loader": ROOT / "src/math_engine_wasm.mjs",
        "runner": ROOT / "tools/verify_cases.mjs",
        "matrix": Path(__file__),
        "template": Path(__file__).with_suffix(".html"),
        "schema": ROOT / "src/pack_file.py",
        "oracle": ROOT / "tools/oracle_classroom.py",
        "catalog": lookup.STANDARDS / f"{framework}.json",
        **({"topics": TOPICS[framework]} if framework in TOPICS else {}),
    }
    hashes = {name: hashlib.sha256(file.read_bytes()).hexdigest() for name, file in files.items()}
    fixtures = hashlib.sha256()
    for file in sorted([*FIXTURES.glob("*.tsv"), *CONTROLS.glob("*.tsv")]):
        fixtures.update(str(file.relative_to(ROOT)).encode() + b"\0" + file.read_bytes() + b"\0")
    applicability = hashlib.sha256()
    if APPLICABILITY.exists():
        for file in sorted(APPLICABILITY.glob("*.tsv")):
            applicability.update(str(file.relative_to(ROOT)).encode() + b"\0" + file.read_bytes() + b"\0")
    return dict(hashes, fixtures=fixtures.hexdigest(), applicability=applicability.hexdigest())


def summaries(rows, cases, field, titles=None):
    """Count each benchmark once per form, keeping manual work visible."""
    grouped = defaultdict(list)
    for row in rows:
        grouped[row[field]].append(row)
    if titles is not None and set(grouped) != set(titles):
        raise ValueError("The standards and benchmark parents do not match")
    for code in titles if titles is not None else grouped:
        members = grouped[code]
        group = {field: code}
        if titles is not None:
            group.update(grade=members[0]["grade"], strand=members[0]["strand"], summary=titles[code])
        na_count = sum(row["cells"][form] == "na" for row in members for form in FORMS)
        yield dict(
            **group, benchmarks=len(members),
            passed=sum("pass" in row["cells"].values() for row in members),
            reviewOnly=sum(bool(row["examples"]) and all(cases[i]["state"] == "review" for i in row["examples"])
                           for row in members),
            withReview=sum(bool(row["reviewForms"]) for row in members),
            na=na_count,
            applicable=len(members) * len(FORMS) - na_count,
            **{form: sum(row["cells"][form] == "pass" for row in members) for form in FORMS},
        )


def catalog(framework=lookup.FLORIDA):
    """A framework's standards as the matrix lays them out, from its catalog: each with its grade (a band of grades
    written 9–12), its domain, its group (a cluster) and its page in its document; the groups' titles; the domains;
    and where the catalog came from. A framework whose terms keep its wording off a page has none of it here."""
    book = lookup.catalog(framework)
    bands, domains, clusters, rows = lookup.outline(book)
    text = book.text_on_pages
    grade = lambda key: re.sub(r"^(\w+)-(\w+)$", r"\1–\2", key)
    source = book.data["source"]
    return dict(
        benchmarks=[dict(code=row["code"], grade=grade(row["band"]), strand=row["domain"], standard=row["cluster"],
                         summary=row["text"] if text else "", page=row["page"], link=row["url"]) for row in rows],
        standards={code: one["name"] if text else domains.get(one["domain"]) or bands[one["band"]] for code, one in clusters.items()},
        strands=domains,
        source=dict(name=book.name, short=book.data["short_name"], document=source["document"], url=source["url"],
                    pdf=source.get("pdf", ""), read_on=source["retrieved"]))


def build(framework=lookup.FLORIDA):
    best = catalog(framework)
    links = json.loads(TOPICS[framework].read_text()) if framework in TOPICS else {}
    codes = {b["code"] for b in best["benchmarks"]}
    # The cases and the not-applicable cells are Florida's, each named by a code of its catalog: another framework's
    # standards have none yet, whatever their codes, and a code another catalog shares never borrows Florida's.
    folders = EVIDENCE.get(framework)
    items = load_cases(folders[0], codes) if folders else []
    na_entries = load_not_applicable(folders[1], codes, covered={(c["code"], c["form"]) for c in items}) if folders else []
    na_by_cell = {(e["code"], e["form"]): e["reason"] for e in na_entries}
    results = execute(items + load_cases(CONTROLS, (*CHECK_NAMES, *METHODS)))
    cases, controls = results[:len(items)], results[len(items):]
    by_code = defaultdict(list)
    for index, case in enumerate(cases):
        by_code[case["code"]].append(index)
    rows = []
    for b in best["benchmarks"]:
        indices = by_code[b["code"]]
        na_reasons = {f: na_by_cell[(b["code"], f)] for f in FORMS if (b["code"], f) in na_by_cell}
        cells = {form: cell([cases[i] for i in indices if cases[i]["form"] == form], na_reasons.get(form))
                 for form in FORMS}
        rows.append(dict(b, topicCount=len(links.get(b["code"], [])), examples=indices, cells=cells,
                         naReasons=na_reasons,
                         reviewForms=[f for f in FORMS if any(cases[i]["form"] == f and cases[i]["review"]
                                                              for i in indices)]))
    totals = []
    for form in FORMS:
        counts = Counter(row["cells"][form] for row in rows)
        totals.append(dict(form=form, cases=sum(c["form"] == form for c in cases),
                           applicable=len(rows) - counts["na"],
                           **{key: counts[key] for key in LABELS}))
    return dict(source=best["source"], strands=best["strands"], forms=list(FORMS), labels=LABELS,
                fingerprints=fingerprints(framework), totals=totals, rows=rows, cases=cases,
                # Whether the answer box graded each case too: it is off unless KIT_ANSWER_BOX=1.
                answerBox=os.environ.get("KIT_ANSWER_BOX") == "1",
                notApplicable=na_entries,
                standards=list(summaries(rows, cases, "standard", best["standards"])),
                grades=list(summaries(rows, cases, "grade")),
                controls=controls, operations=operations(cases, controls),
                methods=operations(cases, controls, methods=True))


def failures(data):
    cases = data.get("cases", [])
    for row in data.get("rows", []):
        if not row.get("examples"):
            yield f'{row["code"]} has no examples'
        elif "pass" not in row["cells"].values():
            yield f'{row["code"]} has no passing example'
        na_forms = set(row.get("naReasons", {}))
        for idx in row.get("examples", []):
            if cases[idx]["form"] in na_forms:
                yield f'{row["code"]} {cases[idx]["form"]} has both an example and a not-applicable classification'
    for group in data.get("grades", []):
        for form in FORMS:
            if not group[form]:
                yield f'Grade {group["grade"]} has no passing example for {form}'
    for entry in (*data.get("operations", []), *data.get("methods", [])):
        if entry["group"] in ("math","method") and not entry["passed"]:
            yield f'{entry["helper"]} has no passing calculation'
    for c in (*cases, *data.get("controls", [])):
        if c["state"] == "review":
            continue
        if "rust" not in c:
            yield f'{c["source"]} {c["code"]} missing rust result'
        elif not c["rust"]["pass"]:
            yield f'{c["source"]} {c["code"]} rust {" ".join(c["rust"]["notes"])[:320]}'


def write_csv(file, fields, rows):
    with file.open("w", encoding="utf-8-sig", newline="") as stream:
        out = csv.DictWriter(stream, fields)
        out.writeheader()
        out.writerows(rows)


def export(data, out):
    out.mkdir(parents=True, exist_ok=True)
    fields = ["code", "grade", "strand", "standard", "summary", "page", "topicCount"]
    write_csv(out / "matrix.csv", [*fields, *data["forms"], "reviewForms"], (
        {**{key: r[key] for key in fields}, **r["cells"], "reviewForms": ", ".join(r["reviewForms"])} for r in data["rows"]
    ))
    for name in ("grades", "standards", "operations", "methods", "totals"):
        dest = "forms" if name == "totals" else name
        write_csv(out / f"{dest}.csv", list(data[name][0]), data[name])
    write_csv(out / "not_applicable.csv", ("source", *NA_FIELDS), data.get("notApplicable", []))
    def details(c):
        row = {key: c[key] for key in ("source", *FIELDS, "given", "state")}
        for name in ("key", "clean", "wrongKey", "accepted", "rejected", "equivalent", "exclusions", "notes"):
            val = c.get("rust", {}).get(name, "")
            row[f"rust.{name}"] = " ".join(val) if isinstance(val, list) else val
        return row

    for name in ("cases", "controls"):
        if data[name]:
            write_csv(out / f"{name}.csv", list(details(data[name][0])), map(details, data[name]))
    report = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (out / "evidence.json").write_text(report + "\n", encoding="utf-8")
    template = Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
    (out / "index.html").write_text(template.replace("<!-- DATA -->", report.replace("<", "\\u003c")), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "dist/math-verification-matrix")
    parser.add_argument("--check", action="store_true", help="Check all cases without writing the report")
    parser.add_argument("--framework", default=lookup.FLORIDA, help="the framework whose standards are the rows, by its id "
                                                                    "(lookup.py frameworks lists them): Florida's B.E.S.T. if left out")
    args = parser.parse_args()
    data = build(args.framework)
    if not args.check:
        export(data, args.out)
    failed = list(failures(data))
    cell_counts = Counter(s for r in data["rows"] for s in r["cells"].values())
    applicable = len(data["rows"]) * len(data["forms"]) - cell_counts["na"]
    print(f"{len(data['rows'])} benchmarks × {len(data['forms'])} problem forms")
    print("Standards with a passing example", sum(bool(g["passed"]) for g in data["standards"]), "of", len(data["standards"]))
    print("Cases", dict(Counter(c["state"] for c in data["cases"])))
    math = [e for e in data["operations"] if e["group"] == "math"]
    print("Computational helpers with passing examples", sum(bool(e["passed"]) for e in math), "of", len(math))
    print("Methods with passing examples", sum(bool(m["passed"]) for m in data["methods"]), "of", len(METHODS))
    print("Additional checks outside the catalog", dict(Counter(c["state"] for c in data["controls"])))
    print("Cells", dict(cell_counts))
    print(f"Applicable cells {cell_counts['pass']} passing / {applicable} applicable ({100 * cell_counts['pass'] / applicable:.1f}%), {cell_counts['na']} not applicable")
    print("Benchmarks with at least one passing example", sum("pass" in r["cells"].values() for r in data["rows"]))
    if not args.check:
        print(args.out / "index.html")
    for line in failed:
        print(line, file=sys.stderr)
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())

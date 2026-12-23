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
sys.path.insert(0, str(ROOT / "tools/standard_audit"))
import lookup  # noqa: E402
from pack_file import CHECK_NAMES, FORMS, RESPONSE_KINDS, SHOW_AS  # noqa: E402
import capabilities as audit_caps  # noqa: E402
import contract as audit_contract  # noqa: E402
import discovery as audit_discovery  # noqa: E402
import semantics as audit_semantics  # noqa: E402
import standards as audit_standards  # noqa: E402
import validators as audit_validators  # noqa: E402

FIXTURES = ROOT / "tests/verification"
CONTROLS = ROOT / "tests/operations"
APPLICABILITY = ROOT / "tests/applicability"
WASM = ROOT / "web/wasm/math_engine.wasm"
GRADER = ROOT / "web/grader.js"
GRADER_WASM = ROOT / "web/wasm/math_grader.wasm"
FIELDS = ("code", "form", "family", "prompt", "answer", "reject", "dsl", "show", "also", "rule", "avoid", "review")
NA_FIELDS = ("code", "form", "reason")
LABELS = {
    "pass": "Key confirmed", "failed": "Failed",
    "review": "Teacher review", "untested": "Untested", "na": "Not applicable",
}
# The columns of each download: written whether or not it has rows, so a file never says less than its page.
ROW_FIELDS = ("code", "grade", "strand", "standard", "summary", "page", "topicCount")
SAMPLE = ("source", "code", "form", "family", "prompt", "answer", "reject", "given", "dsl")
RUST = ("key", "clean", "wrongKey", "accepted", "rejected", "equivalent", "exclusions", "notes")
COUNTS = ("benchmarks", "passed", "reviewOnly", "withReview", "na", "applicable")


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
        sample = {k: example.get(k, "") for k in SAMPLE}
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
            if tuple(reader.fieldnames or []) not in (FIELDS, (*FIELDS, "given"), (*FIELDS, "given", "semantics")):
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
                raw_sem = row.get("semantics", "").strip()
                if raw_sem:
                    if not case["dsl"]:
                        raise ValueError(f"{ref} cannot attach calculation semantics to a review-only case")
                    # Strict parse validates schema, action, form, lang, operands, and duplicate keys.
                    case["semantics"] = audit_semantics.parse_semantics(raw_sem, where=ref)
                else:
                    case["semantics"] = None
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


def load_not_applicable(folder, codes, covered=(), *, catalog_entries=None, routes=None, reviews=None):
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
                if catalog_entries is not None:
                    diags = audit_validators.validate_not_applicable_entry(
                        entry,
                        catalog_entries=catalog_entries,
                        route_row=(routes or {}).get(entry["code"]),
                        review_rec=(reviews or {}).get(entry["code"]),
                    )
                    if diags:
                        raise ValueError(f"{ref}: {'; '.join(d.message for d in diags)}")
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


def digest(files):
    """One hash of the files, each named by its place in the checkout (or its folder, outside it) and its bytes."""
    found = hashlib.sha256()
    for file in sorted(files):
        try:
            name = str(file.relative_to(ROOT))
        except ValueError:
            name = f"{file.parent.name}/{file.name}"
        found.update(name.encode() + b"\0" + file.read_bytes() + b"\0")
    return found.hexdigest()


_ACTION_FILES = (
    ROOT / "tools/standard_audit/discovery.py",
    ROOT / "tools/standard_audit/contract.py",
    ROOT / "tools/standard_audit/dsl_ast.py",
    ROOT / "tools/standard_audit/actions.py",
    ROOT / "tools/standard_audit/semantics.py",
    ROOT / "tools/standard_audit/validators.py",
    ROOT / "tools/standard_audit/capabilities.py",
    ROOT / "tools/standard_audit/capabilities.tsv",
)


def _optional_file_digest(path: Path | None) -> str:
    return digest([path]) if path is not None and path.is_file() else digest([])


def fingerprints(framework=lookup.FLORIDA, *, root=None, standards_dir=None):
    layout = audit_discovery.resolve(framework, root=root, standards_dir=standards_dir)
    files = {
        "wasm": WASM,
        "grader": GRADER,
        "grader_wasm": GRADER_WASM,
        "core": ROOT / "web/core.js",
        "bridge": ROOT / "src/math_engine.mjs",
        "loader": ROOT / "src/math_engine_wasm.mjs",
        "runner": ROOT / "tools/verify_cases.mjs",
        "matrix": Path(__file__),
        "template": Path(__file__).with_suffix(".html"),
        "pack_rules": ROOT / "src/pack_rules.json",
        "oracle": ROOT / "tools/oracle_classroom.py",
        "catalog": layout.catalog_path,
        **({"topics": layout.topics_path} if layout.topics_path and layout.topics_path.is_file() else {}),
    }
    hashes = {name: hashlib.sha256(file.read_bytes()).hexdigest() for name, file in files.items()}
    tsv = lambda folder: sorted(folder.glob("*.tsv")) if folder and folder.exists() else []
    return dict(
        hashes,
        schema=digest([ROOT / "src/pack_file.py", ROOT / "src/shared.py", *sorted((ROOT / "src/pack_figures").glob("*.py"))]),
        actions=digest(_ACTION_FILES),
        manifest=_optional_file_digest(layout.manifest_path),
        routes=_optional_file_digest(layout.routes_path),
        review=_optional_file_digest(layout.review_path),
        attestations=_optional_file_digest(layout.attestations_path),
        fixtures=digest([*layout.verification_files(), *tsv(CONTROLS)]),
        applicability=digest(layout.applicability_files()),
    )


def stale_reasons(data, framework=lookup.FLORIDA, *, answer_box=None, root=None, standards_dir=None):
    """Explain every way a stored report's provenance differs from the live checkout and answer-box mode."""
    expected_box = (os.environ.get("KIT_ANSWER_BOX") == "1") if answer_box is None else bool(answer_box)
    if not isinstance(data, dict):
        yield "the report is not a mapping"
        return
    if data.get("answerBox") is not expected_box:
        yield f"answerBox mode is {data.get('answerBox')!r}, expected {expected_box!r}"
    live = fingerprints(framework, root=root, standards_dir=standards_dir)
    recorded = data.get("fingerprints")
    if not isinstance(recorded, dict):
        yield "the report is missing fingerprints"
        return
    for key in sorted(set(live) | set(recorded)):
        if recorded.get(key) != live.get(key):
            yield f"stale fingerprint for {key}"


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


def catalog(framework=lookup.FLORIDA, *, standards_dir=None):
    """A framework's standards as the matrix lays them out, from its catalog: each with its grade (formatted via shared
    lookup.band_label), its domain, its group (a cluster) and its page in its document; the groups' titles; the domains;
    and where the catalog came from. A framework whose terms keep its wording off a page has none of it here."""
    book = lookup.catalog(framework, standards_dir)
    bands, domains, clusters, rows = lookup.outline(book)
    text = book.text_on_pages
    source = book.data["source"]
    return dict(
        benchmarks=[dict(code=row["code"], grade=lookup.band_label(row["band"]), strand=row["domain"], standard=row["cluster"],
                         summary=row["text"] if text else "", page=row["page"], link=row["url"]) for row in rows],
        standards={code: one["name"] if text else domains.get(one["domain"]) or bands[one["band"]] for code, one in clusters.items()},
        strands=domains,
        source=dict(name=book.name, short=book.data["short_name"], document=source["document"], url=source["url"],
                    pdf=source.get("pdf", ""), read_on=source["retrieved"],
                    framework=book.id, edition=str(book.data["edition"])))


def _audit_context_for_matrix(layout, book):
    """Load capabilities, routes, and catalog reviews for matrix-level production validation."""
    proofs = {name: {} for name in audit_standards.PROOFS}
    entries = book.by_code
    kinds = {c: e["kind"] for c, e in entries.items()}
    is_fl_fw = layout.framework == lookup.FLORIDA
    route_codes = {c: e for c, e in entries.items() if e["kind"] == "standard"} if is_fl_fw else entries
    caps, routes = audit_caps.load(
        route_codes,
        proofs,
        routes_path=layout.routes_path,
        require_all_codes=layout.require_all_routes,
        kinds=kinds,
    )
    reviews = audit_contract.load_framework_review(layout, entries)
    return caps, routes, reviews


def build(framework=lookup.FLORIDA, *, root=None, standards_dir=None):
    layout = audit_discovery.resolve(framework, root=root, standards_dir=standards_dir)
    book = lookup.catalog(framework, layout.standards_dir)
    best = catalog(framework, standards_dir=layout.standards_dir)
    links = json.loads(layout.topics_path.read_text(encoding="utf-8")) if layout.topics_path and layout.topics_path.is_file() else {}
    codes = {b["code"] for b in best["benchmarks"]}
    caps_reg, routes, reviews = _audit_context_for_matrix(layout, book)
    # Each framework reads strictly its own discovered verification & applicability directories.
    items = load_cases(layout.verification_dir, codes) if layout.verification_files() else []
    na_entries = (
        load_not_applicable(
            layout.applicability_dir,
            codes,
            covered={(c["code"], c["form"]) for c in items},
            catalog_entries=book.by_code,
            routes=routes,
            reviews=reviews,
        )
        if layout.applicability_files()
        else []
    )
    na_by_cell = {(e["code"], e["form"]): e["reason"] for e in na_entries}
    box = os.environ.get("KIT_ANSWER_BOX") == "1"
    results = execute(items + load_cases(CONTROLS, (*CHECK_NAMES, *METHODS)))
    cases, controls = results[:len(items)], results[len(items):]
    attestations = audit_contract.load_attestations(layout)

    # Run reusable production validators on every matrix case BEFORE issuing pass or alignment credit.
    for case in cases:
        task = audit_contract.task_from_matrix_case(
            framework=framework,
            edition=layout.edition,
            case=case,
            answer_box=box,
        )
        req_hash = audit_contract.requirement_hash(
            book.by_code.get(task.code),
            reviews.get(task.code),
            routes.get(task.code),
            framework=framework,
            edition=layout.edition,
            code=task.code,
        )
        _, alignment, diags = audit_validators.validate_matrix_case_with_alignment(
            task,
            catalog_entries=book.by_code,
            caps_registry=caps_reg,
            route_row=routes.get(task.code),
            review_rec=reviews.get(task.code),
            rust_report=case.get("rust"),
            answer_box=box,
            attestations=attestations,
            requirement_hash=req_hash,
        )
        # If Rust execution failed, alignment cannot claim verified credit.
        if case.get("state") == "failed" and alignment.get("credit"):
            alignment["status"] = "failed"
            alignment["credit"] = False
        case["alignment"] = alignment
        case["aligned"] = bool(alignment.get("credit"))
        if diags:
            case["state"] = "failed"
            case["validation"] = [{"code": d.code, "message": d.message} for d in diags]
            msgs = [f"[{d.code}] {d.message}" for d in diags]
            if isinstance(case.get("rust"), dict):
                case["rust"]["pass"] = False
                case["rust"]["notes"] = [*msgs, *(case["rust"].get("notes") or ())]

    align_counts = Counter((c.get("alignment") or {}).get("status", "unverified") for c in cases)
    alignment_summary = {
        "aligned": sum(bool(c.get("aligned")) for c in cases),
        "structured": align_counts["structured"],
        "human_reviewed": align_counts["human_reviewed"],
        "rubric": align_counts["rubric"],
        "unverified": align_counts["unverified"],
        "failed": align_counts["failed"],
    }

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
                fingerprints=fingerprints(framework, root=root, standards_dir=standards_dir),
                alignmentSummary=alignment_summary,
                totals=totals, rows=rows, cases=cases,
                answerBox=box,
                notApplicable=na_entries,
                standards=list(summaries(rows, cases, "standard", best["standards"])),
                grades=list(summaries(rows, cases, "grade")),
                controls=controls, operations=operations(cases, controls),
                methods=operations(cases, controls, methods=True))


REQUIRED_REPORT_FIELDS = (
    "forms", "rows", "cases", "controls", "notApplicable",
    "totals", "grades", "standards", "operations", "methods",
)
REQUIRED_FINGERPRINTS = (
    "wasm", "grader", "grader_wasm", "core", "bridge", "loader", "runner",
    "matrix", "template", "schema", "pack_rules", "oracle", "catalog",
    "actions", "manifest", "routes", "review", "attestations",
    "fixtures", "applicability",
)


def case_failures(cases, controls=(), *, answer_box=None):
    """Check scored cases, validation diagnostics, and operation controls without fabricating a full matrix report."""
    for c in (*cases, *controls):
        label = f'{c.get("source", "")} {c.get("code", "")}'.strip()
        if c.get("validation"):
            for err in c["validation"]:
                yield f'{label} validation [{err.get("code", "error")}] {err.get("message", "")}'
            continue
        if c.get("state") == "review":
            if c.get("dsl") or not c.get("review"):
                yield f"{label} claims teacher review without a review-only record"
            continue
        if "rust" not in c or not isinstance(c["rust"], dict):
            yield f"{label} missing rust result"
            continue
        rust = c["rust"]
        required = ["key", "clean", "wrongKey"]
        if answer_box:
            required.extend(["accepted", "rejected"])
            if c.get("also"):
                required.append("equivalent")
            if c.get("avoid"):
                required.append("exclusions")
        if not rust.get("pass"):
            yield f'{label} rust {" ".join(rust.get("notes", []))[:320]}'
        elif any(rust.get(key) is not True for key in required):
            missing = [key for key in required if rust.get(key) is not True]
            yield f'{label} passed without required rust checks: {", ".join(missing)}'
        elif c.get("state") != "pass":
            yield f'{label} has state {c.get("state")!r} despite passing rust checks'


def mismatches(data):
    """Each place a full report differs from what its own evidence gives: every required section, provenance field,
    cell, not-applicable record, review, form total, grade/standard summary, operation and method count is worked out
    again from the cases, controls and not-applicable records, and every case is one row's."""
    if not isinstance(data, dict):
        yield "the report is not a mapping"
        return
    if not isinstance(data.get("answerBox"), bool):
        yield "the report does not record answerBox mode"
    fps = data.get("fingerprints")
    if not isinstance(fps, dict):
        yield "the report is missing fingerprints"
    else:
        bad_fps = [k for k in REQUIRED_FINGERPRINTS
                   if not isinstance(fps.get(k), str) or not re.fullmatch(r"[0-9a-f]{64}", fps[k])]
        if bad_fps:
            yield f"the report has missing or invalid fingerprints: {', '.join(bad_fps)}"
    missing = [key for key in REQUIRED_REPORT_FIELDS if key not in data or not isinstance(data[key], list)]
    if missing:
        yield f"the report is missing required sections: {', '.join(missing)}"
        return
    cases, controls, rows, forms = data["cases"], data["controls"], data["rows"], data["forms"]
    if list(forms) != list(FORMS):
        yield f"the forms are {forms}, not {list(FORMS)}"
        return
    reasons = {}
    for entry in data["notApplicable"]:
        key = (entry["code"], entry["form"])
        if key in reasons:
            yield f"{entry['code']} {entry['form']} is listed as not applicable more than once"
        reasons[key] = entry["reason"]
    codes = [row["code"] for row in rows]
    if len(set(codes)) != len(codes):
        yield "a standard is a row more than once"
    for code, form in sorted(set(reasons) - {(c, f) for c in codes for f in FORMS}):
        yield f"{code} {form} is not applicable, and is no cell of the report"
    attached = sorted(i for row in rows for i in row.get("examples", []))
    if attached != list(range(len(cases))):
        yield "the cases are not each shown once, under one standard"
    for row in rows:
        code, indices = row["code"], [i for i in row.get("examples", []) if 0 <= i < len(cases)]
        if any(cases[i]["code"] != code for i in indices):
            yield f"{code} shows a case of another standard"
        own = [i for i, case in enumerate(cases) if case["code"] == code]
        if sorted(row.get("examples", [])) != own:
            yield f"{code} does not show exactly its own cases"
        expect = {f: reasons[code, f] for f in FORMS if (code, f) in reasons}
        if row.get("naReasons", {}) != expect:
            yield f"{code} has not-applicable reasons its records do not give"
        if set(row.get("cells", {})) != set(FORMS):
            yield f"{code} does not have one cell for each form"
            continue
        for form in FORMS:
            linked = [cases[i] for i in own if cases[i]["form"] == form]
            state = cell(linked, expect.get(form))
            if row["cells"][form] != state:
                yield f"{code} {form} says {row['cells'][form]}, and its evidence gives {state}"
        review = [f for f in FORMS if any(cases[i]["form"] == f and cases[i]["review"] for i in own)]
        if row.get("reviewForms", []) != review:
            yield f"{code} names {row.get('reviewForms', [])} for teacher review, and its cases {review}"
    expected_totals = []
    for form in FORMS:
        counts = Counter(row["cells"].get(form) for row in rows)
        expected_totals.append(dict(
            form=form,
            cases=sum(c["form"] == form for c in cases),
            applicable=len(rows) - counts["na"],
            **{key: counts[key] for key in LABELS},
        ))
    if [t.get("form") for t in data["totals"]] != list(FORMS):
        yield f"the totals cover {[t.get('form') for t in data['totals']]}, not {list(FORMS)}"
    else:
        for got, expect in zip(data["totals"], expected_totals, strict=True):
            if got != expect:
                yield f"the totals for {expect['form']} are not its cells' and cases'"
    if data["grades"] != list(summaries(rows, cases, "grade")):
        yield "the grades' counts are not their standards'"
    standard_codes = [one.get("standard") for one in data["standards"]]
    if len(set(standard_codes)) != len(standard_codes):
        yield "a standard summary is listed more than once"
    else:
        titles = {one["standard"]: one["summary"] for one in data["standards"]}
        try:
            again = list(summaries(rows, cases, "standard", titles))
        except ValueError:
            again = None
        if data["standards"] != again:
            yield "the standards' counts are not their benchmarks'"
    if "alignmentSummary" in data:
        ac = Counter((c.get("alignment") or {}).get("status", "unverified") for c in cases)
        expect_align = {
            "aligned": sum(bool(c.get("aligned")) for c in cases),
            "structured": ac["structured"],
            "human_reviewed": ac["human_reviewed"],
            "rubric": ac["rubric"],
            "unverified": ac["unverified"],
            "failed": ac["failed"],
        }
        if data["alignmentSummary"] != expect_align:
            yield f"alignmentSummary {data['alignmentSummary']} does not match cases {expect_align}"
    for key, is_method in (("operations", False), ("methods", True)):
        try:
            expected_index = operations(cases, controls, methods=is_method)
        except ValueError as err:
            yield str(err)
            continue
        if data[key] != expected_index:
            got_by_helper = {entry.get("helper"): entry for entry in data[key] if isinstance(entry, dict)}
            bad = [entry["helper"] for entry in expected_index if got_by_helper.get(entry["helper"]) != entry]
            if not bad:
                yield f"the {key} index does not match the evidence"
            else:
                yield f"the {key} index differs from the evidence for {', '.join(bad[:10])}"


def faults(data):
    """What is wrong with a report's evidence, and not what it has no example for yet."""
    yield from mismatches(data)
    if not isinstance(data, dict):
        return
    cases = data.get("cases", [])
    for row in data.get("rows", []):
        na_forms = set(row.get("naReasons", {}))
        for idx in row.get("examples", []):
            if 0 <= idx < len(cases) and cases[idx]["form"] in na_forms:
                yield f'{row["code"]} {cases[idx]["form"]} has both an example and a not-applicable classification'
    yield from case_failures(cases, data.get("controls", []), answer_box=data.get("answerBox"))


def failures(data):
    """Each fault, and each standard, form and operation with no passing example."""
    yield from faults(data)
    if not isinstance(data, dict):
        return
    for row in data.get("rows", []):
        if not row.get("examples"):
            yield f'{row["code"]} has no examples'
        elif "pass" not in row["cells"].values():
            yield f'{row["code"]} has no passing example'
    for group in data.get("grades", []):
        for form in FORMS:
            if not group.get(form):
                yield f'Grade {group["grade"]} has no passing example for {form}'
    for entry in (*data.get("operations", []), *data.get("methods", [])):
        if entry.get("group") in ("math", "method") and not entry.get("passed"):
            yield f'{entry["helper"]} has no passing calculation'


def write_csv(file, fields, rows):
    with file.open("w", encoding="utf-8-sig", newline="") as stream:
        out = csv.DictWriter(stream, fields)
        out.writeheader()
        out.writerows(rows)


def export(data, out):
    """Write the report and every file its page offers, each from this report alone: a file with no rows is written
    with its columns, so a folder used before never offers what another framework's report left in it."""
    out.mkdir(parents=True, exist_ok=True)
    write_csv(out / "matrix.csv", [*ROW_FIELDS, *data["forms"], "reviewForms"], (
        {**{key: r[key] for key in ROW_FIELDS}, **r["cells"], "reviewForms": ", ".join(r["reviewForms"])} for r in data["rows"]
    ))
    columns = {
        "grades": ("grade", *COUNTS, *data["forms"]),
        "standards": ("standard", "grade", "strand", "summary", *COUNTS, *data["forms"]),
        "operations": ("helper", "group", "examples", "passed", *SAMPLE),
        "methods": ("helper", "group", "examples", "passed", *SAMPLE),
        "totals": ("form", "cases", "applicable", *LABELS),
    }
    for name, fields in columns.items():
        write_csv(out / f"{'forms' if name == 'totals' else name}.csv", fields, data[name])
    write_csv(out / "not_applicable.csv", ("source", *NA_FIELDS), data.get("notApplicable", []))
    def details(c):
        row = {key: c[key] for key in ("source", *FIELDS, "given", "state")}
        align = c.get("alignment") or {}
        row["alignment"] = align.get("status", "control" if "alignment" not in c else "unverified")
        row["aligned"] = bool(c.get("aligned", False))
        for name in RUST:
            val = c.get("rust", {}).get(name, "")
            row[f"rust.{name}"] = " ".join(val) if isinstance(val, list) else val
        return row

    for name in ("cases", "controls"):
        write_csv(out / f"{name}.csv", ("source", *FIELDS, "given", "state", "alignment", "aligned", *(f"rust.{n}" for n in RUST)),
                  map(details, data[name]))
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
    failed = list(faults(data))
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
    print(f"Key-confirmed applicable cells {cell_counts['pass']} / {applicable} applicable ({100 * cell_counts['pass'] / applicable:.1f}%), {cell_counts['na']} not applicable")
    print("Benchmarks with at least one key-confirmed example", sum("pass" in r["cells"].values() for r in data["rows"]))
    if align := data.get("alignmentSummary"):
        print(
            f"Alignment evidence: {align['aligned']} aligned "
            f"({align['structured']} structured, {align['human_reviewed']} human-reviewed), "
            f"{align['unverified']} unverified free-text"
        )
    print("Standards, forms and operations with no passing example", len(list(failures(data))) - len(failed))
    if not args.check:
        print(args.out / "index.html")
    for line in failed:
        print(line, file=sys.stderr)
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())

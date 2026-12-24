"""Index reviewed learner actions, proof dependencies, exercised proofs, and remaining work.

Each inner list under 'requires' is a choice. Every outer entry is required.
Static capability dependencies, exercised Rust->Lean proof links, automatic grading,
rubric definitions, and bound human reviewer attestations are tracked separately.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

import actions as action_mod
import capabilities
import contract
import discovery
import examples as packs
import lookup  # the kit's catalogs: examples puts src on the path
import validators
from capabilities import work_plan
from files import GRADER, GRADER_WASM, HERE, OUT, ROOT, WASM, digest, write_json
from rust_proof.verify import BRIDGES, CLAIMS, THEOREMS, validate_record

SOURCE = lookup.STANDARDS / f"{lookup.FLORIDA}.json"
STATED = HERE / "rust_proof/Claims.lean"
PDF = json.loads(SOURCE.read_text())["source"]["pdf"] if SOURCE.is_file() else ""

# The claims of the statement list, as the map names them. The runner has Lean's comparator judge each one.
PROOFS = {name.replace("_", " "): pair for name, pair in CLAIMS.items()}

def generic(row):
    return isinstance(row.get("examples"), dict)


def florida(standards_dir=None):
    """Florida's benchmarks as the review reads them, from the kit's catalog: each with its grade (K is 0, high school
    912), strand, standard, wording and page in the edition; each standard's title; and the page each standard begins on."""
    _, _, clusters, rows = lookup.outline(lookup.catalog(lookup.FLORIDA, standards_dir))
    grade = lambda band: {"K": 0, "9-12": 912}[band] if band in ("K", "9-12") else int(band)
    return dict(benchmarks=[dict(code=row["code"], grade=grade(row["band"]), strand=row["domain"], standard=row["cluster"],
                                 summary=row["text"], page=row["page"]) for row in rows],
                standards={code: one["name"] for code, one in clusters.items()},
                standard_pages={code: int(one["url"].rsplit("#page=", 1)[1]) for code, one in clusters.items()})


def framework_routes_path(framework, *, root=None, standards_dir=None, layout=None):
    lay = layout or discovery.resolve(framework, root=root, standards_dir=standards_dir)
    return lay.routes_path


def framework_review_path(framework, *, root=None, standards_dir=None, layout=None):
    lay = layout or discovery.resolve(framework, root=root, standards_dir=standards_dir)
    return lay.review_path or (capabilities.FRAMEWORKS / f"{framework}.review.json")


def _load_framework_review(framework, *, layout=None, catalog_entries_map=None):
    lay = layout or discovery.resolve(framework)
    # Respect monkeypatched framework_review_path in tests as well as manifest/data-root layout.
    review_path = framework_review_path(framework, layout=lay)
    effective_layout = lay
    if review_path != lay.review_path:
        effective_layout = discovery.FrameworkLayout(
            **{**lay.__dict__, "review_path": review_path}
        )
    entries = catalog_entries_map if catalog_entries_map is not None else lookup.catalog(framework, lay.standards_dir).by_code
    return contract.load_framework_review(effective_layout, entries)


def catalog_entries(framework=lookup.FLORIDA, *, standards_dir=None):
    """Any installed framework's entries, honoring text_on_pages licensing and lossless (framework, edition, code) identity."""
    book = lookup.catalog(framework, standards_dir)
    edition = str(book.data["edition"])
    if framework == lookup.FLORIDA:
        fl = florida(standards_dir)
        pdf = book.data["source"].get("pdf", PDF)
        return dict(
            book=book,
            benchmarks=[
                dict(
                    b,
                    entry_id=discovery.canonical_id(framework, edition, b["code"]),
                    framework=framework,
                    edition=edition,
                    kind="standard",
                    levels=list(book.by_code[b["code"]].get("levels") or ()),
                    course=book.by_code[b["code"]].get("course"),
                    source=f"{pdf}#page={b['page']}",
                )
                for b in fl["benchmarks"]
            ],
            standards=fl["standards"],
            practices_count=sum(e["kind"] == "practice" for e in book.entries),
        )
    bands, domains, clusters, rows = lookup.outline(book)
    text = book.text_on_pages
    benchmarks = []
    for row in rows:
        entry_obj = book.by_code[row["code"]]
        benchmarks.append(dict(
            code=row["code"],
            entry_id=discovery.canonical_id(framework, edition, row["code"]),
            framework=framework,
            edition=edition,
            kind=entry_obj["kind"],
            grade=lookup.band_label(row["band"]) if row["band"] else "Standards",
            levels=list(entry_obj.get("levels") or ()),
            course=entry_obj.get("course"),
            strand=row["domain"],
            standard=row["cluster"],
            summary=row["text"] if text else "",
            page=row["page"],
            source=row["url"],
        ))
    practices = []
    for item in book.entries:
        if item["kind"] != "practice":
            continue
        raw_band = lookup.band(item)
        practices.append(dict(
            code=item["code"],
            entry_id=discovery.canonical_id(framework, edition, item["code"]),
            framework=framework,
            edition=edition,
            kind="practice",
            grade=lookup.band_label(raw_band) if raw_band else "All",
            levels=list(item.get("levels") or ()),
            course=item.get("course"),
            strand=item.get("domain") or "Practice",
            standard=f"{framework}:practice",
            summary=item["text"] if text else "",
            page=0,
            source=book.link(item),
        ))
    return dict(
        book=book,
        benchmarks=benchmarks + practices,
        standards={code: one["name"] if text else (domains.get(one["domain"]) or bands[one["band"]])
                   for code, one in clusters.items()},
        practices_count=len(practices),
    )


def build(framework=lookup.FLORIDA, *, root=None, standards_dir=None):
    layout = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    source = catalog_entries(framework, standards_dir=layout.standards_dir)
    book = lookup.catalog(framework, layout.standards_dir)
    codes = {b["code"]: b for b in source["benchmarks"]}
    review_map = _load_framework_review(framework, layout=layout, catalog_entries_map=book.by_code)
    if stray := set(review_map) - set(codes):
        raise ValueError(f"Unknown reviewed codes for {framework}: {sorted(stray)}")
    proofs = {}
    for name, (module, theorem) in PROOFS.items():
        namespace, names = THEOREMS[module]
        path = HERE / "rust_proof" / (module + ".lean")
        if theorem not in names or f"#print axioms {theorem}" not in path.read_text().splitlines():
            raise ValueError(f"Missing audited theorem {name}")
        proofs[name] = dict(
            claim="Kit." + name.replace(" ", "_"),
            stated=str(STATED.relative_to(ROOT)),
            theorem=f"{namespace}.{theorem}",
            file=str(path.relative_to(ROOT)),
            source=digest(path),
        )
    routes_path = framework_routes_path(framework, layout=layout)
    kinds = {code: b.get("kind", "standard") for code, b in codes.items()}
    # Respect tests that monkeypatch capabilities.ROUTES on Florida when root is default.
    effective_routes = None if (framework == lookup.FLORIDA and root is None and standards_dir is None) else routes_path
    caps, routes = capabilities.load(
        codes,
        proofs,
        routes_path=effective_routes,
        require_all_codes=layout.require_all_routes,
        kinds=kinds,
    )
    # Refuse non-leaf catalog header codes in routes.
    for code, rrow in routes.items():
        if (rrow.get("targets") or rrow.get("review") or rrow.get("routed")) and validators.is_header_code(book.by_code, code):
            raise ValueError(f"{framework}: routed code {code} is a non-leaf header, not a leaf standard")

    rows = []
    demonstrated_review_count = 0
    for code, b in codes.items():
        in_review = code in review_map
        row = dict(
            code=code, standard=b["standard"], grade=b["grade"], strand=b["strand"],
            summary=b["summary"], plan=routes[code], reviewed=False,
            source=b["source"],
            framework=framework,
            edition=layout.edition,
            entry_id=b["entry_id"],
            kind=b["kind"],
            levels=b["levels"],
            course=b["course"],
        )
        if in_review:
            record = review_map[code].copy()
            bound = record.pop("bound")
            rubric = record.pop("rubric", {})
            pack_name = record.pop("pack", None)
            ev_kind = record.pop("evidence_kind")
            coverage = record.pop("coverage", None)
            if (not record["requires"] or not record["scope"] or not record["remaining"]
                    or record["remaining"].startswith(contract.DRAFT_PREFIX)
                    or set(record["candidate"]) - caps.keys()
                    or not isinstance(rubric, dict)):
                raise ValueError(f"Review required for {framework} {code}")
            if b["kind"] == "practice" and (bound or record["examples"]):
                raise ValueError(f"Practice {framework} {code} must be rubric-only with no bound capabilities")
            if validators.is_header_code(book.by_code, code):
                raise ValueError(f"{framework}: reviewed code {code} is a non-leaf header, not a leaf standard")
            is_demo = ev_kind in ("proof_linked", "checked_unproved", "rubric_only")
            # Honest planning & quarantined records earn ZERO demonstrated or reviewed coverage credit.
            row.update(record, rubric=rubric, evidence_kind=ev_kind, reviewed=is_demo, demonstrated=is_demo)
            if coverage:
                row["coverage"] = coverage
            if pack_name:
                row["pack"] = pack_name
            if is_demo:
                demonstrated_review_count += 1
            if row["evidence_kind"] not in ("planning", "quarantined"):
                capabilities.link(caps, row, bound)
            else:
                row["static_proofs"] = []
                row["exercised_proofs"] = []
                row["links"] = []
            row["requirement_hash"] = contract.requirement_hash(
                book.by_code.get(code),
                review_map.get(code),
                routes.get(code),
                framework=framework,
                edition=layout.edition,
                code=code,
            )
            if row["evidence_kind"] in ("proof_linked", "checked_unproved", "rubric_only") and generic(row) and (record["examples"] or rubric):
                pack_file_path = packs.pack_path(code, framework, pack_name, root=root, standards_dir=layout.standards_dir, layout=layout)
                row["fixture"] = str(pack_file_path.relative_to(ROOT) if pack_file_path.is_relative_to(ROOT) else pack_file_path)
        rows.append(row)

    result = dict(
        catalog=digest(layout.catalog_path),
        capabilities=caps,
        mapping=capabilities.fingerprints(effective_routes, layout=layout),
        tags=capabilities.TAGS,
        benchmarks=len(rows),
        parents=len({b["standard"] for b in rows}),
        reviewed=demonstrated_review_count,
        unreviewed=len(rows) - demonstrated_review_count,
        proofs=proofs,
        rows=rows,
        framework=framework,
        edition=layout.edition,
        text_on_pages=book.text_on_pages,
        standards_count=sum(r["kind"] in lookup.CONTENT for r in rows),
        practices_count=sum(r["kind"] == "practice" for r in rows),
        routed=sum(bool(r["plan"].get("routed")) for r in rows),
        unrouted=sum(not r["plan"].get("routed") for r in rows),
    )
    return result


def check_examples(index, *, root=None, standards_dir=None):
    """Validate every demonstrated pack task and attach exercised proofs."""
    import subprocess
    import sys

    framework = index.get("framework", lookup.FLORIDA)
    layout = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    attestations = contract.load_attestations(layout)

    # Fail-closed guard: no reviewed row may slip through with list examples or unvalidated tasks.
    for row in index["rows"]:
        ev_kind = row.get("evidence_kind")
        if ev_kind in ("planning", "quarantined", None):
            continue
        if not isinstance(row.get("examples"), dict):
            raise ValueError(f"{row['code']}: non-lesson record must use dict examples, got {type(row.get('examples')).__name__}")

    pack_rows = [
        row for row in index["rows"]
        if row.get("evidence_kind") in ("proof_linked", "checked_unproved", "rubric_only")
        and generic(row) and (row.get("examples") or row.get("rubric"))
    ]
    pack_names = {row["code"]: row.get("pack") for row in pack_rows if row.get("pack")}
    found = (
        packs.reports(
            (row["code"] for row in pack_rows),
            framework=framework,
            pack_names=pack_names,
            root=root,
            standards_dir=layout.standards_dir,
            layout=layout,
        )
        if pack_rows
        else {}
    )
    for row in pack_rows:
        ev = packs.inspect_pack(
            row,
            row["plan"]["linked"],
            found[row["code"]],
            framework=framework,
            layout=layout,
            attestations=attestations,
            requirement_hash=row.get("requirement_hash"),
        )
        if ev["assignments"]:
            row["assignments"] = ev["assignments"]
        if ev["exercised"]:
            row["exercised"] = ev["exercised"]
        row["exercised_proofs"] = ev["exercised_proofs"]
        row["graded"] = ev["graded"]
        row["per_action_evidence"] = ev["per_action_evidence"]
        row["attestation"] = ev["attestation"]
        row["key_verified"] = ev["key_verified"]
        row["problem_form_verified"] = ev["problem_form_verified"]
        row["requested_form_verified"] = ev["requested_form_verified"]
        row["form_verified"] = ev["form_verified"]
        if ev["form_diagnostics"]:
            row["form_diagnostics"] = ev["form_diagnostics"]
        if row.get("rubric"):
            row["criteria"] = packs.criteria(row, found[row["code"]])


def checked_index(rust_report=None, framework=lookup.FLORIDA, *, root=None, standards_dir=None):
    layout = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    data = build(framework, root=root, standards_dir=standards_dir)
    check_examples(data, root=root, standards_dir=standards_dir)
    fixtures = {}
    for row in data["rows"]:
        if row.get("evidence_kind") in ("proof_linked", "checked_unproved", "rubric_only") and generic(row) and (row.get("examples") or row.get("rubric")):
            fpath = Path(row["fixture"])
            full = fpath if fpath.is_absolute() else (ROOT / fpath)
            if not full.is_file():
                full = layout.root / fpath
            fixtures[row["fixture"].removeprefix("tests/fixtures/")] = digest(full)
    resp = packs.responses_path(framework, root=root, standards_dir=layout.standards_dir, layout=layout)
    if resp.is_file():
        resp_key = str(resp.relative_to(ROOT / "tests/fixtures")) if resp.is_relative_to(ROOT / "tests/fixtures") else str(resp)
        fixtures[resp_key] = digest(resp)
    rev_path = framework_review_path(framework, layout=layout)
    if rev_path.is_file():
        rev_key = str(rev_path.relative_to(ROOT)) if rev_path.is_relative_to(ROOT) else str(rev_path)
        fixtures[rev_key] = digest(rev_path)
    if layout.manifest_path and layout.manifest_path.is_file():
        m_key = str(layout.manifest_path.relative_to(ROOT)) if layout.manifest_path.is_relative_to(ROOT) else str(layout.manifest_path)
        fixtures[m_key] = digest(layout.manifest_path)
    if layout.attestations_path and layout.attestations_path.is_file():
        a_key = str(layout.attestations_path.relative_to(ROOT)) if layout.attestations_path.is_relative_to(ROOT) else str(layout.attestations_path)
        fixtures[a_key] = digest(layout.attestations_path)
    data["runtime"] = dict(
        wasm=digest(WASM),
        grader=digest(GRADER),
        grader_wasm=digest(GRADER_WASM),
        answer_box=packs.answer_box(),
        validators={
            p.name: digest(p)
            for p in (
                HERE / "discovery.py",
                HERE / "contract.py",
                HERE / "dsl_ast.py",
                HERE / "actions.py",
                HERE / "semantics.py",
                HERE / "validators.py",
                HERE / "examples.py",
                HERE / "standards.py",
                HERE / "capabilities.py",
            )
        },
        fixtures=fixtures,
    )
    data["implementation"] = None
    if rust_report:
        record = json.loads(rust_report.read_text())
        validate_record(record)
        data["implementation"] = dict(
            report=digest(rust_report), translation=record["translation"],
            theorems=sum(len(record["axioms"][m]) for m in BRIDGES),
            mutations=len(record["rejected"]),
        )
    data["priorities"] = capabilities.priorities(data)
    return data


def status_summary(data, *, standards_dir=None):
    """Explicit separation of citable, routed, supported, planned, quarantined, reviewed,
    demonstrated, partial, executed, graded, proof-linked, checked-unproved, rubric-only,
    rubric-defined, automated-reviewed, pending-human-review, human-reviewed, stale-review,
    and form-verified counts."""
    framework = data.get("framework", lookup.FLORIDA)
    book = lookup.catalog(framework, standards_dir)
    rows = data["rows"]
    executed = sum(bool(r.get("assignments")) for r in rows)
    graded = sum(bool(r.get("graded")) for r in rows)
    proof_linked = sum(bool(r.get("exercised_proofs")) for r in rows)
    checked_unproved = sum(bool(r.get("assignments")) and not bool(r.get("exercised_proofs")) for r in rows)
    rubric_only = sum(bool(r.get("evidence_kind") == "rubric_only" and r.get("demonstrated")) for r in rows)
    rubric_defined = sum(bool(r.get("demonstrated") and r.get("rubric")) for r in rows)
    planned = sum(r.get("evidence_kind") == "planning" for r in rows)
    quarantined = sum(r.get("evidence_kind") == "quarantined" for r in rows)
    demonstrated = sum(bool(r.get("demonstrated")) for r in rows)
    human_reviewed = sum(
        bool(r.get("demonstrated"))
        and bool((r.get("attestation") or {}).get("all_tasks_approved"))
        for r in rows
    )
    automated_reviewed = sum(
        bool(r.get("demonstrated"))
        and bool((r.get("attestation") or {}).get("all_tasks_automated"))
        for r in rows
    )
    pending_human_review = sum(
        bool(r.get("demonstrated"))
        and not bool((r.get("attestation") or {}).get("all_tasks_approved"))
        for r in rows
    )
    stale_reviews = sum(int((r.get("attestation") or {}).get("stale", 0)) for r in rows)
    key_verified = sum(bool(r.get("demonstrated")) and bool(r.get("key_verified")) for r in rows)
    problem_form_verified = sum(bool(r.get("demonstrated")) and bool(r.get("problem_form_verified")) for r in rows)
    requested_form_verified = sum(bool(r.get("demonstrated")) and bool(r.get("requested_form_verified")) for r in rows)
    form_verified = sum(bool(r.get("demonstrated")) and bool(r.get("form_verified")) for r in rows)
    partial = sum(
        bool(r.get("demonstrated"))
        and (
            r.get("coverage") == "partial"
            or (bool(r.get("assignments")) and (bool(r.get("rubric")) or not bool(r.get("exercised_proofs"))))
        )
        for r in rows
    )
    routed = sum(bool(r["plan"].get("targets") or r["plan"].get("routed")) for r in rows)
    supported = sum(bool(r["plan"].get("targets")) for r in rows)
    return dict(
        framework=framework,
        edition=book.data["edition"],
        text_on_pages=book.text_on_pages,
        citable=len(book.entries),
        entries=len(rows),
        standards=sum(r.get("kind", "standard") in lookup.CONTENT for r in rows),
        practices=sum(r.get("kind") == "practice" for r in rows),
        routed=routed,
        unrouted=len(rows) - routed,
        supported=supported,
        planned=planned,
        quarantined=quarantined,
        reviewed=data["reviewed"],
        unreviewed=data["unreviewed"],
        demonstrated=demonstrated,
        partial=partial,
        rubric_defined=rubric_defined,
        automated_reviewed=automated_reviewed,
        pending_human_review=pending_human_review,
        human_reviewed=human_reviewed,
        stale_reviews=stale_reviews,
        key_verified=key_verified,
        problem_form_verified=problem_form_verified,
        requested_form_verified=requested_form_verified,
        form_verified=form_verified,
        executed=executed,
        graded=graded,
        proof_linked=proof_linked,
        checked_unproved=checked_unproved,
        rubric_only=rubric_only,
    )


def frameworks_summary(rust_report=None, frameworks=None, *, root=None, standards_dir=None):
    """Compute honest per-framework evidence summaries across audited frameworks without cross-crediting."""
    explicit = standards_dir is not None or root is not None
    if frameworks is not None:
        names = list(frameworks)
        std_dir = discovery.standards_folder(root, standards_dir) if explicit else None
    elif explicit:
        std_dir = discovery.standards_folder(root, standards_dir)
        names = list(lookup.installed(std_dir))
    else:
        names = [lay.framework for lay in discovery.discover_frameworks(root=root)]
        std_dir = None
    return [
        status_summary(checked_index(rust_report, framework=fw, root=root, standards_dir=std_dir), standards_dir=std_dir)
        for fw in names
    ]


def export_map(folder, rust_report=None, framework=lookup.FLORIDA, *, root=None, standards_dir=None):
    """Make an offline map that opens without the repository."""
    data = checked_index(rust_report, framework=framework, root=root, standards_dir=standards_dir)
    folder.mkdir(exist_ok=True, parents=True)
    if rust_report and rust_report.resolve() != (folder / "rust-proof.json").resolve():
        shutil.copyfile(rust_report, folder / "rust-proof.json")
    write_json(folder / "standards.json", data)
    capabilities.export(data, folder)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT / "standards.json")
    parser.add_argument("--framework", default=lookup.FLORIDA,
                        help="installed standards framework id (default: Florida B.E.S.T.)")
    parser.add_argument("--rust-report", type=Path, help="check local translation evidence against this checkout")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--plan", nargs="+", help="union of the work for one or more benchmark or standard codes")
    mode.add_argument("--impact", metavar="ID", help="list downstream uses of a capability")
    mode.add_argument("--priorities", action="store_true", help="rank proposed mathematical work by direct demand")
    mode.add_argument("--order", action="store_true",
                      help="rank the next proofs by how many benchmarks each would complete")
    mode.add_argument("--summary", action="store_true",
                      help="print separated evidence-dimension summary")
    mode.add_argument("--all-frameworks", action="store_true",
                      help="print separated evidence summaries for every installed framework")
    mode.add_argument("--export", type=Path, metavar="DIR", help="write a standalone HTML, CSV and JSON map")
    args = parser.parse_args()
    try:
        if args.all_frameworks:
            print(json.dumps(frameworks_summary(args.rust_report), ensure_ascii=False, indent=2))
            raise SystemExit(0)
        if args.export:
            export_map(args.export, args.rust_report, framework=args.framework)
            print(args.export / "capabilities.html")
            raise SystemExit(0)
        data = checked_index(args.rust_report, framework=args.framework)
    except lookup.CatalogError as error:
        print(f"AUDIT NOT RUN: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    if args.summary:
        print(json.dumps(status_summary(data), ensure_ascii=False, indent=2))
        raise SystemExit(0)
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

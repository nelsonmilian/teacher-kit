"""Hold a worksheet pack to the evidence a benchmark's proof link needs.

A reviewed standard may demonstrate evidence through a worksheet pack discovered from its
installed catalog and optional data manifest. The pack is evidence only when:
  - the shipped Rust checker confirms every answer two ways with no doubt left and each
    checked problem has a trap;
  - every required action has a validated problem whose independently derived action,
    representation, units, inputs, and form match the catalog requirement;
  - no dead/unused computations or hidden unsolvable PRNG draws appear;
  - every bound capability and every claimed exercised theorem traces explicitly from the
    executed Rust checkers (`certified`) of the action's exercises;
  - with KIT_ANSWER_BOX=1, the Rust grader takes every stated and `also` answer, refuses
    every trap and `avoid` answer, and tests wrong-form controls where requested;
  - free-text / rubric attestations are checked against exact semantic content hashes so
    semantic edits invalidate stale reviews.
"""
from __future__ import annotations

import csv
import json
import os
import re
import subprocess
import sys
import tomllib
from pathlib import Path

import actions as action_mod
import capabilities
import contract
import discovery
import dsl_ast
import validators
from files import GRADER, GRADER_WASM, HERE, ROOT, WASM, digest

sys.path.insert(0, str(ROOT / "src"))
import lookup  # noqa: E402  the kit's catalogs, which say what a pack cites

_DEFAULT_PACKS = ROOT / "tests/fixtures/k8"
PACKS = _DEFAULT_PACKS
RESPONSES = _DEFAULT_PACKS / "responses.tsv"
REPORTER = HERE / "example_report.mjs"
COLUMNS = ["code", "problem", "also", "avoid"]

# Re-exported for compatibility with existing callers/tests.
EVERYWHERE = action_mod.EVERYWHERE_CHECKERS
OPERATIONS = action_mod.EVAL_OPERATIONS
# What the answer box says when the value is right and the form asked for is not.
FORMS = {"fraction", "mixed", "decimal", "money", "scientific", "simplify", "denominator", "expanded", "factored", "isolated", "equation"}

_WRITTEN_STRUCTURED_FORMS = frozenset({
    "expression", "vertex", "standard", "divided", "sigma", "integral",
    "formula", "periodic", "primitive", "pieces", "groups",
})
_REQUESTED_FORM_RE = re.compile(
    r"missing-factor equation|"
    r"slope-intercept form|"
    r"standard form|"
    r"point-slope form|"
    r"vertex form|"
    r"of the form\s+\\\(|"
    r"product on the (?:left|right)|"
    r"expanded form|"
    r"factored form|"
    r"scientific notation|"
    r"mixed number|"
    r"in lowest terms|"
    r"simplest form|"
    r"leave the factors visible|"
    r"write\b[^.?!\n]{0,60}\bas a fraction",
    re.I,
)

_HARD_DIAG_CODES = frozenset({
    "unused_computation",
    "unsolvable_hidden_random_draw",
    "unit_dimension_mismatch",
    "twoway_table_mismatch",
    "disallowed_action",
    "action_exercise_mismatch",
    "assessment_mismatch",
    "convention_mismatch",
    "sequence_missing_check",
    "sequence_parameter_eval_not_derivation",
    "sequence_missing_nth_term",
    "sequence_missing_observed_terms",
    "sequence_not_arithmetic",
    "sequence_not_geometric",
    "sequence_wrong_worked_kind",
    "sequence_missing_alternate_formula",
    "sequence_missing_index_negative_control",
    "construction_not_open",
    "construction_supplied_answer",
    "construction_missing_raw_data",
    "construction_missing_key",
    "construction_key_mismatch",
    "construction_key_out_of_bounds",
    "construction_missing_deliverable",
    "bivariate_missing_plot",
    "bivariate_degenerate_data",
    "bivariate_ambiguous_pattern",
    "bivariate_linear_mismatch",
    "bivariate_nonlinear_mismatch",
    "bivariate_no_association_mismatch",
    "stale_review",
    "rejected_review",
})
_FORM_DIAG_CODES = frozenset({
    "compare_missing_two_operands",
    "mistake_missing_concrete_error",
    "missing_not_inverse",
    "backwards_not_inverse",
    "cases_missing_multiple_cases",
    "always_missing_universal_claim",
    "most_missing_extremum",
    "pattern_missing_sequence",
    "ambiguous_quartile_convention",
    "hidden_student_input",
})

_reports = {}


def _layout(framework=lookup.FLORIDA, *, root=None, standards_dir=None, layout=None):
    if layout is not None:
        return layout
    return discovery.resolve(framework, root=root, standards_dir=standards_dir)


def framework_dir(framework=lookup.FLORIDA, *, root=None, standards_dir=None, layout=None):
    if framework == lookup.FLORIDA and root is None and standards_dir is None and PACKS != _DEFAULT_PACKS:
        return PACKS
    return _layout(framework, root=root, standards_dir=standards_dir, layout=layout).packs_dir


def pack_path(code, framework=lookup.FLORIDA, pack_name=None, *, root=None, standards_dir=None, layout=None):
    if framework == lookup.FLORIDA and root is None and standards_dir is None and PACKS != _DEFAULT_PACKS:
        name = pack_name or f"{code}.toml"
        if not name.endswith(".toml"):
            name += ".toml"
        return discovery.safe_rel_path(PACKS, name, label=f"pack({code})")
    lay = _layout(framework, root=root, standards_dir=standards_dir, layout=layout)
    base = framework_dir(framework, root=root, standards_dir=standards_dir, layout=lay)
    if base != lay.packs_dir:
        rel = pack_name if pack_name else lay.pack_files.get(code) or discovery.safe_code_filename(code, ".toml")
        if not rel.endswith(".toml"):
            rel += ".toml"
        return discovery.safe_rel_path(base, rel, label=f"pack({code})")
    return lay.pack_path(code, pack_name)


def responses_path(framework=lookup.FLORIDA, *, root=None, standards_dir=None, layout=None):
    if framework == lookup.FLORIDA and root is None and standards_dir is None and RESPONSES != (_DEFAULT_PACKS / "responses.tsv"):
        return RESPONSES
    lay = _layout(framework, root=root, standards_dir=standards_dir, layout=layout)
    base = framework_dir(framework, root=root, standards_dir=standards_dir, layout=lay)
    if base != lay.packs_dir:
        return base / "responses.tsv"
    return lay.responses_path


def cited(path, *, include_practices=False, standards_dir=None):
    """The standards a pack cites, as the catalogs resolve them from its [cite]: each (framework, code), since two
    frameworks may share a code. Practices are excluded unless include_practices=True. None where it cites none."""
    table = tomllib.loads(path.read_text(encoding="utf-8"))
    _, said = lookup.format_version(table, path.name)
    cite, wrong = lookup.citations(table, standards_dir) if not said else ({}, [])
    if said or wrong:
        raise ValueError(f"{path.name}: {said or ' '.join(wrong)}")
    allowed = lookup.KINDS if include_practices else lookup.CONTENT
    codes = [
        (book.id, one["code"])
        for book, entries in lookup.resolve(cite, standards_dir)
        for one in entries
        if one["kind"] in allowed
    ]
    return codes or None


def carriers(capability):
    """The proved Rust functions that carry a capability: the checker each theorem claimed for it is about."""
    return action_mod.capability_carriers(capability)


def exercised(capability, passed):
    """The names among those a check passed that show the capability's own proved code ran."""
    return action_mod.exercised_checkers(capability, passed)


def answer_box():
    """Whether the answer box is on: then the evidence holds each pack to what the box grades too."""
    return os.environ.get("KIT_ANSWER_BOX") == "1"


def responses(path=RESPONSES):
    """What a student might type for each problem: other right ways to write the answer, and answers to refuse."""
    table = {}
    if path != RESPONSES and not path.is_file():
        return table
    with path.open(encoding="utf8") as f:
        rows = csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        if rows.fieldnames != COLUMNS:
            raise ValueError(f"Expected {COLUMNS} in {path.name}")
        for row in rows:
            if None in row.values() or not all(row.values()):
                raise ValueError(f"Missing or extra field at {path.name} line {rows.line_num}")
            problems = table.setdefault(row["code"], {})
            if row["problem"] in problems:
                raise ValueError(f"Duplicate responses for {row['code']} {row['problem']}")
            problems[row["problem"]] = {k: [] if row[k] == "-" else row[k].split("¦") for k in ("also", "avoid")}
    return table


def cache_key(codes, *, framework=lookup.FLORIDA, pack_names=None, root=None, standards_dir=None, layout=None):
    """Fingerprint every file and mode that affects example reports for these standard codes."""
    codes = sorted(codes)
    box = answer_box()
    names = pack_names or {}
    lay = _layout(framework, root=root, standards_dir=standards_dir, layout=layout)
    resp = responses_path(framework, root=root, standards_dir=standards_dir, layout=lay)
    pack_paths = [pack_path(code, framework, names.get(code), root=root, standards_dir=standards_dir, layout=lay) for code in codes]
    sources = [
        WASM, GRADER, GRADER_WASM,
        ROOT / "web/core.js", ROOT / "src/math_engine.mjs", ROOT / "src/math_engine_wasm.mjs",
        ROOT / "src/pack_file.py", ROOT / "src/shared.py", ROOT / "src/pack_rules.json", ROOT / "src/lookup.py",
        *sorted((ROOT / "src/pack_figures").glob("*.py")),
        HERE / "discovery.py", HERE / "contract.py", HERE / "dsl_ast.py", HERE / "actions.py", HERE / "semantics.py", HERE / "validators.py",
        lay.catalog_path, REPORTER,
        *([lay.manifest_path] if lay.manifest_path and lay.manifest_path.is_file() else []),
        *([lay.attestations_path] if lay.attestations_path and lay.attestations_path.is_file() else []),
        *([resp] if box and resp.is_file() else []),
        *pack_paths,
    ]
    return (framework, lay.edition, box, *(digest(path) for path in sources))


def reports(codes, *, framework=lookup.FLORIDA, pack_names=None, root=None, standards_dir=None, layout=None):
    """Load each standard's pack and ask the shipped checker about it, and the answer box too when it is on."""
    codes = sorted(codes)
    names = pack_names or {}
    lay = _layout(framework, root=root, standards_dir=standards_dir, layout=layout)
    paths = {code: pack_path(code, framework, names.get(code), root=root, standards_dir=standards_dir, layout=lay) for code in codes}
    for code, path in paths.items():
        if not path.is_file():
            shown = path.relative_to(ROOT) if path.is_relative_to(ROOT) else path
            raise ValueError(f"No pack at {shown} for {framework} {code}")
    box = answer_box()
    key = cache_key(codes, framework=framework, pack_names=names, root=root, standards_dir=standards_dir, layout=lay)
    if key not in _reports:
        resp = responses_path(framework, root=root, standards_dir=standards_dir, layout=lay)
        typed, request = responses(resp) if box else {}, {}
        env = dict(os.environ)
        if lay.standards_dir is not None and lay.standards_dir != lookup.STANDARDS:
            env["KIT_STANDARDS_DIR"] = str(lay.standards_dir)
        for code in codes:
            path = paths[code]
            loaded = subprocess.run(
                [sys.executable, ROOT / "src/pack_file.py", "--json", path],
                text=True, capture_output=True, env=env,
            )
            if loaded.returncode:
                raise ValueError(f"The pack for {code} is not ready. {loaded.stdout.strip() or loaded.stderr.strip()}")
            request[code] = dict(pack=json.loads(loaded.stdout), responses=typed.get(code, {}))
        said = json.loads(subprocess.check_output(["node", REPORTER], input=json.dumps(request), text=True))
        _reports.clear()
        cites = {code: cited(paths[code], standards_dir=lay.standards_dir) for code in codes}
        cites_all = {code: cited(paths[code], include_practices=True, standards_dir=lay.standards_dir) for code in codes}
        _reports[key] = {
            code: dict(
                request[code],
                report=said[code],
                answer_box=box,
                cites=cites[code],
                cites_all=cites_all[code],
                source_path=str(paths[code]),
            )
            for code in codes
        }
    return _reports[key]


def _texts(value, language):
    """The plain text a pack field gives in one language, as a list."""
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        value = value.get(language, [])
    if isinstance(value, str):
        return [value]
    if isinstance(value, list):
        return [line for line in value if isinstance(line, str)]
    return []


def _rubric_lines(problem, language):
    """Refuse why a problem does not have the reader criteria a rubric link needs, if it does not."""
    work = [line.strip() for line in _texts(problem.get("work"), language) if line.strip()]
    hints = [line.strip() for line in _texts(problem.get("hints"), language) if line.strip()]
    look = [line.strip() for line in _texts(problem.get("look_for"), language) if line.strip()]
    if not work:
        return "needs a work line in the pack's first language"
    if not hints:
        return "needs hints in the pack's first language"
    if not look or any(len(line) < 15 or line[-1] not in ".?!" for line in look):
        return "needs substantive look_for criteria in the pack's first language"
    return None


def criteria(row, found):
    """What a reader looks for in each problem a rubric names, in the pack's first language."""
    pack = found["pack"]
    language = (pack.get("langs") or ["en"])[0]
    problems = {p["id"]: p for p in pack.get("problem", [])}
    named = {pid for ids in (row.get("rubric") or {}).values() for pid in ids}
    return {pid: [line.strip() for line in _texts(problems[pid].get("look_for"), language) if line.strip()]
            for pid in sorted(named) if pid in problems}


def _task_is_graded(said: dict, box: bool) -> bool:
    """Derive task grading strictly from recorded actual positive AND negative grader outcomes."""
    if not box or not isinstance(said, dict):
        return False
    grades = said.get("grades")
    if not isinstance(grades, dict):
        return False
    if grades.get("answer") != "right":
        return False
    also = grades.get("also") or {}
    if not isinstance(also, dict) or any(v != "right" for v in also.values()):
        return False
    traps = grades.get("traps") or {}
    avoid = grades.get("avoid") or {}
    if not isinstance(traps, dict) or not isinstance(avoid, dict):
        return False
    # Require at least one actual recorded negative check (trap or avoid), and all negative checks must refuse.
    if not traps and not avoid:
        return False
    if any(v == "right" for v in traps.values()):
        return False
    if any(v == "right" for v in avoid.values()):
        return False
    if said.get("response") and not FORMS.intersection(avoid.values()):
        return False
    return True


def _task_requested_form_status(task: contract.AuthoredTask, said: dict, box: bool) -> tuple[bool, bool, bool, str]:
    """Classify whether a checked task asks for a written/equation form and whether student-form grading enforces it.

    Returns (requests_written_form, enforces_written_form, student_form_graded, status_label).
    """
    worked = said.get("worked") if isinstance(said.get("worked"), dict) else {}
    worked_kind = worked.get("kind")
    worked_form = worked.get("value", {}).get("form") if isinstance(worked.get("value"), dict) else None
    has_response = bool(said.get("response"))
    structured_written = worked_kind == "structured" and worked_form in _WRITTEN_STRUCTURED_FORMS
    enforces_written_form = bool(
        has_response
        or worked_kind in ("written", "factored", "ratio")
        or structured_written
    )
    requests_written_form = bool(
        enforces_written_form
        or worked_kind == "comparison"
        or _REQUESTED_FORM_RE.search(task.primary_prompt())
    )
    grades = said.get("grades") if isinstance(said.get("grades"), dict) else {}
    avoid = grades.get("avoid") if isinstance(grades.get("avoid"), dict) else {}
    has_form_control = bool(FORMS.intersection(avoid.values())) if has_response else bool(avoid)
    student_form_graded = bool(
        box
        and _task_is_graded(said, box)
        and enforces_written_form
        and has_form_control
    )
    if requests_written_form and student_form_graded:
        status_label = "verified"
    elif requests_written_form and enforces_written_form:
        status_label = "key_only"
    elif requests_written_form:
        status_label = "equivalence_only"
    else:
        status_label = "not_requested"
    return requests_written_form, enforces_written_form, student_form_graded, status_label


def inspect_pack(
    row,
    bound,
    found,
    *,
    framework=lookup.FLORIDA,
    layout=None,
    attestations=None,
    requirement_hash=None,
):
    """Validate a worksheet pack against the full structured task contract and return detailed evidence."""
    code, examples = row["code"], row["examples"]
    rubric = row.get("rubric") or {}
    is_fl = framework == lookup.FLORIDA
    is_practice = row.get("kind") == "practice"
    pack, typed, report, box = found["pack"], found["responses"], found["report"], found["answer_box"]
    language = (pack.get("langs") or ["en"])[0]
    resp_name = responses_path(framework, layout=layout).name if layout else (
        RESPONSES.name if is_fl else "responses.tsv"
    )
    edition = str(row.get("edition") or (layout.edition if layout else ""))
    source_ref = found.get("source_path") or f"{code}.toml"
    action_specs = row.get("action_specs") or {}
    disallow_actions = row.get("disallow_actions") or ()
    att_map = attestations or {}

    def refuse(why):
        raise ValueError(f"{code}: {why}")

    if is_practice and (bound or examples):
        refuse("a practice or process standard is teacher-reviewed rubric evidence only and cannot carry automatic proof links")
    if not isinstance(examples, dict):
        refuse(f"examples must be a mapping of required actions to problem IDs, not {type(examples).__name__}")
    if not isinstance(rubric, dict):
        refuse("rubric needs a table of actions and problem ids")

    actions_required = {action for group in row["requires"] for action in group}
    if stray := (set(examples) | set(rubric)) - actions_required:
        refuse(f"examples name {sorted(stray)}, which the review does not require")
    for group in row["requires"]:
        if not any(examples.get(action) or rubric.get(action) for action in group):
            refuse(f"no example for the required action {' or '.join(group)}")
    if not is_fl:
        missing_specs = [
            act for act in sorted(set(examples) | set(rubric))
            if not (action_specs.get(act) or {}).get("action")
        ]
        if missing_specs:
            refuse(f"missing canonical action_specs for demonstrated action(s) {missing_specs}")
    if ["graph"] in row["requires"] and "graph" in examples:
        refuse("a required graph needs a derivation, which a pack of free checks does not give")
    if bound and not examples:
        refuse("bound capabilities need checked examples")
    if examples and not bound and is_fl:
        refuse("bound capabilities need checked examples")
    if (row.get("plan") or {}).get("review") and not rubric:
        refuse("a review-tagged benchmark needs rubric evidence")

    checked_named = {problem for ids in examples.values() for problem in ids}
    rubric_named = {problem for ids in rubric.values() for problem in ids}
    named = checked_named | rubric_named
    for capability in bound:
        if not carriers(capability):
            refuse(f"{capability} has no proved checker a check could pass, so a pack cannot bind it")

    if pack.get("checker") != "dsl":
        refuse('the pack needs checker = "dsl", so the proved engine works its answers out')
    if is_practice:
        cites_all = found.get("cites_all") or []
        if (framework, code) not in cites_all:
            said = ", ".join(f"{one} of {fw}" for fw, one in cites_all)
            refuse(f"the pack cites {said or 'no standard'}. It has to cite practice {code} of {framework}")
    elif found["cites"] != [(framework, code)]:
        said = ", ".join(f"{one} of {fw}" for fw, one in found["cites"] or ())
        refuse(f"the pack cites {said or 'no standard'}. It has to cite this benchmark of {framework} alone")

    problems = {p["id"]: p for p in pack.get("problem", [])}
    if any(p.get("part") for p in problems.values()):
        refuse("a problem in parts has no single checked answer to bind")
    if len(problems) < 3:
        refuse("a pack needs at least three problems")
    if len({p.get("form") for p in problems.values()}) < 3:
        refuse("a pack needs at least three different forms")
    if named != set(problems):
        refuse(f"the review names {sorted(named)} and the pack holds {sorted(problems)}")

    open_ids = {pid for pid, p in problems.items() if p.get("open") is True}
    if open_ids & checked_named:
        refuse(f"open problems {sorted(open_ids & checked_named)} belong in rubric, not examples")
    if missing_open := open_ids - rubric_named:
        refuse(f"open problems {sorted(missing_open)} need rubric evidence")
    if unchecked := set(problems) - open_ids - checked_named:
        refuse(f"checked problems {sorted(unchecked)} belong in examples, where their checks are held to the contract")
    for pid, item in problems.items():
        if pid in rubric_named and (why := _rubric_lines(item, language)):
            refuse(f"{pid} {why}")
        if box and pid in open_ids and pid in typed:
            refuse(f"open problem {pid} has no answer to type, so it takes no line in {resp_name}")

    # The shipped checker confirms the whole pack and leaves no doubt.
    if report["schema"] or set(report["problems"]) != set(problems):
        refuse(f"the shipped checker refuses the pack. {' '.join(report['schema'])}".strip())
    for problem, said in report["problems"].items():
        if not said["ok"] or said["errors"] or said["doubts"]:
            refuse(f"{problem} is not confirmed. {' '.join(said['errors'] + said['doubts'])}".strip())
    if not report["ok"]:
        refuse("the shipped checker refuses the pack")

    # Map problem id -> assigned required action labels.
    problem_actions: dict[str, list[str]] = {pid: [] for pid in problems}
    for act, ids in examples.items():
        for pid in ids:
            problem_actions[pid].append(act)
    for act, ids in rubric.items():
        for pid in ids:
            if act not in problem_actions[pid]:
                problem_actions[pid].append(act)

    assignments: dict[str, str] = {}
    shown: dict[str, set[str]] = {capability: set() for capability in bound}
    exercised_proofs_set: list[str] = []
    seen_proofs: set[str] = set()
    per_action: dict[str, dict] = {}
    form_diagnostics: list[dict] = []
    att_counts = {"approved": 0, "automated": 0, "stale": 0, "missing": 0, "pending": 0, "rejected": 0}

    # Validate every checked & rubric problem through the reusable task contract (identical rules for all frameworks).
    task_evidence_by_id: dict[str, dict] = {}
    pending_reasons: dict[str, str] = {}

    def _allowed_for_action(act_label: str) -> set[str]:
        allowed = {act_label} if act_label else set()
        spec = action_specs.get(act_label) or {}
        for cid in (spec.get("action") or ()):
            allowed.add(cid)
        return allowed

    for pid, item in problems.items():
        said = report["problems"][pid]
        grades = said["grades"]
        is_checked = pid in checked_named
        is_rubric = pid in rubric_named
        if is_checked:
            why = None
            if item.get("cross_check") is None:
                why = f"{pid} needs a cross_check, a second way to the answer"
            elif not said["traps"]:
                why = f"{pid} needs a trap, a wrong answer a known mistake leads to"
            elif box and pid not in typed:
                why = f"{pid} has no line in {resp_name}"
            if why:
                refuse(why)
            if box:
                if grades["answer"] != "right":
                    refuse(f"the answer box does not take the stated answer of {pid}")
                if not grades["traps"] and not grades["avoid"]:
                    refuse(f"{pid} has no recorded negative response checks (traps or avoid) for answer-box grading")
                if wrong := [text for text, grade in grades["traps"].items() if grade != "notYet"]:
                    refuse(f"the answer box does not refuse what the trap of {pid} gives: {wrong}")
                if wrong := [text for text, grade in grades["also"].items() if grade != "right"]:
                    refuse(f"the answer box does not take {wrong} for {pid}")
                if wrong := [text for text, grade in grades["avoid"].items() if grade == "right"]:
                    refuse(f"the answer box takes {wrong} for {pid}")
                if said["response"] and not FORMS.intersection(grades["avoid"].values()):
                    refuse(f"{pid} asks for a form, so it needs a right value in another form among its answers to avoid")

        task = contract.task_from_pack_problem(
            framework=framework,
            edition=edition,
            code=code,
            pack=pack,
            problem=item,
            source_ref=source_ref,
            typed_responses=typed.get(pid),
            in_rubric=is_rubric,
            answer_box=box,
        )
        analysis = dsl_ast.analyze(task.check, referenced_kept=task.referenced_kept(), open_item=task.open) if task.check else None
        # A solver path counts only for a call the answer rests on, never for one in a comment.
        if not (analysis and analysis.live_call_names & {"isolate", "power_roots"}):
            said = {**said, "certified": [name for name in said["certified"] if name not in action_mod.SOLVER_PATHS]}
        mapped_actions = problem_actions[pid]
        if len(mapped_actions) == 1:
            act0 = mapped_actions[0]
            mapped_slots = [(act0, _allowed_for_action(act0))]
        elif len(mapped_actions) > 1:
            spec_counts: dict[str, int] = {}
            for act in mapped_actions:
                for cid in (action_specs.get(act) or {}).get("action") or ():
                    spec_counts[cid] = spec_counts.get(cid, 0) + 1
            mapped_slots = [
                (
                    act,
                    {act} | {
                        cid
                        for cid in ((action_specs.get(act) or {}).get("action") or ())
                        if spec_counts.get(cid) == 1
                    },
                )
                for act in mapped_actions
            ]
        else:
            mapped_slots = None
        att_state, _, att_reason = contract.attestation_detail(
            task, att_map, requirement_hash=requirement_hash, expected_actions=mapped_slots
        )
        if att_state == "pending" and att_reason:
            pending_reasons[pid] = att_reason
        att_counts[att_state] = att_counts.get(att_state, 0) + 1

        derived_all: set[str] = set()
        task_diags: list[validators.Diagnostic] = []
        for act_label in problem_actions[pid] or [""]:
            derived, diags = validators.validate_task_against_action_spec(
                task,
                analysis,
                action_label=act_label,
                action_spec=action_specs.get(act_label),
                disallow_actions=disallow_actions,
                report_prob=said,
                answer_box=box,
                attestation=att_state,
            )
            derived_all.update(derived)
            task_diags.extend(diags)

        # Deduplicate diagnostics for this task.
        seen_d: set[tuple[str, str]] = set()
        unique_diags: list[validators.Diagnostic] = []
        for d in task_diags:
            key = (d.code, d.message)
            if key not in seen_d:
                seen_d.add(key)
                unique_diags.append(d)

        # Identical fail-closed validation across ALL frameworks (no strict_forms exemption!).
        hard_errors = [d for d in unique_diags if d.code in _HARD_DIAG_CODES or d.code in _FORM_DIAG_CODES]
        if hard_errors:
            refuse("; ".join(f"{pid} [{d.code}]: {d.message}" for d in hard_errors))

        soft_form = [d for d in unique_diags if d.code in _FORM_DIAG_CODES]
        for d in soft_form:
            form_diagnostics.append({"problem": pid, "form": task.form, "code": d.code, "message": d.message})

        # Trace exercised checkers -> exact Lean claims for this exercise.
        task_ex_by_cap: dict[str, list[str]] = {}
        task_ex_claims: list[str] = []
        if is_checked:
            if bound:
                task_ex_by_cap, task_ex_claims = action_mod.claims_for_exercised_checkers(bound, said["certified"])
                if not task_ex_by_cap:
                    refuse(
                        f"the check of {pid} passes no proved checker of {' or '.join(bound)}. "
                        f"It passed {said['certified'] or 'none'}"
                    )
                for capability, names in task_ex_by_cap.items():
                    shown[capability].update(names)
                for claim_lbl in task_ex_claims:
                    if claim_lbl not in seen_proofs:
                        seen_proofs.add(claim_lbl)
                        exercised_proofs_set.append(claim_lbl)
            given_s = ", ".join(f"{k} = {json.dumps(v, ensure_ascii=False)}" for k, v in (item.get("given") or {}).items())
            source = " ; ".join(line.strip() for line in item["check"].strip().splitlines() if line.strip())
            assignments[pid] = f"{source}{' with ' + given_s if given_s else ''} gives {said['answer']}"

        task_graded = bool(is_checked and _task_is_graded(said, box))
        if is_checked:
            req_form, _enf_form, stu_form_graded, req_form_status = _task_requested_form_status(task, said, box)
        else:
            req_form, stu_form_graded, req_form_status = False, False, "not_requested"
        problem_form_ok = len(soft_form) == 0
        req_form_ok = bool(req_form and stu_form_graded)
        task_evidence_by_id[pid] = {
            "id": pid,
            "canonical_id": task.canonical_id,
            "form": task.form,
            "assessment": task.assessment_method,
            "derived_actions": sorted(derived_all),
            "exercised_checkers": {k: list(v) for k, v in task_ex_by_cap.items()},
            "exercised_proofs": list(task_ex_claims),
            "graded": task_graded,
            "rubric_defined": bool(is_rubric),
            "human_reviewed": att_state == "approved",
            "automated_reviewed": att_state == "automated",
            "attestation": att_state,
            **({"attestation_reason": att_reason} if att_reason else {}),
            "content_hash": task.semantic_hash(),
            "requirement_hash": requirement_hash,
            "key_verified": bool(is_checked),
            "problem_form_verified": problem_form_ok,
            "requested_form": req_form_status,
            "requested_form_verified": req_form_ok,
            "form_verified": bool(problem_form_ok and req_form_ok),
        }

    for capability, names in shown.items():
        if not names:
            refuse(f"no example exercises {capability}. Never bind a capability the examples do not run")

    for group in row["requires"]:
        for act in group:
            ids = list(dict.fromkeys([*(examples.get(act) or ()), *(rubric.get(act) or ())]))
            if not ids:
                continue
            tasks_ev = [task_evidence_by_id[pid] for pid in ids]
            checked_in_act = [t for t in tasks_ev if t["id"] in checked_named]
            per_action[act] = {
                "executed": bool(checked_in_act),
                "graded": bool(checked_in_act) and all(t["graded"] for t in checked_in_act),
                "proof_linked": any(bool(t["exercised_proofs"]) for t in tasks_ev),
                "rubric_defined": any(t["rubric_defined"] for t in tasks_ev),
                "human_reviewed": (
                    all(t["human_reviewed"] for t in tasks_ev if t["rubric_defined"])
                    if any(t["rubric_defined"] for t in tasks_ev)
                    else all(t["human_reviewed"] for t in tasks_ev)
                ),
                "automated_reviewed": all(t["automated_reviewed"] for t in tasks_ev),
                "exercised_proofs": list(dict.fromkeys(c for t in tasks_ev for c in t["exercised_proofs"])),
                "tasks": tasks_ev,
            }

    row_graded = bool(checked_named) and all(task_evidence_by_id[pid]["graded"] for pid in checked_named)
    form_tasks = [
        task_evidence_by_id[pid]
        for pid in checked_named
        if task_evidence_by_id[pid]["requested_form"] != "not_requested"
    ]
    problem_form_verified = len(form_diagnostics) == 0
    requested_form_verified = bool(form_tasks and all(t["requested_form_verified"] for t in form_tasks))
    return {
        "assignments": assignments,
        "exercised": {capability: sorted(names) for capability, names in shown.items()},
        "exercised_proofs": exercised_proofs_set,
        "graded": row_graded,
        "per_action_evidence": per_action,
        "attestation": {
            **att_counts,
            **({"pending_reasons": pending_reasons} if pending_reasons else {}),
            "all_rubric_approved": (
                all(task_evidence_by_id[pid]["human_reviewed"] for pid in rubric_named)
                if rubric_named
                else False
            ),
            "all_tasks_approved": bool(problems) and all(t["human_reviewed"] for t in task_evidence_by_id.values()),
            "all_tasks_automated": bool(problems) and all(t["automated_reviewed"] for t in task_evidence_by_id.values()),
            "pending_human": any(t["attestation"] in ("automated", "pending", "missing") for t in task_evidence_by_id.values()),
        },
        "form_diagnostics": form_diagnostics,
        "key_verified": bool(checked_named),
        "problem_form_verified": problem_form_verified,
        "requested_form_verified": requested_form_verified,
        "form_verified": bool(problem_form_verified and requested_form_verified),
    }


def check(row, bound, found, *, framework=lookup.FLORIDA, layout=None, attestations=None):
    """Refuse the binding unless the pack is the evidence it needs. Return (assignments, exercised)."""
    ev = inspect_pack(row, bound, found, framework=framework, layout=layout, attestations=attestations)
    return ev["assignments"], ev["exercised"]

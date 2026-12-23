"""Versioned structured task contract separating catalog requirements, authored tasks,
independent validation evidence, and bound reviewer attestations.

Three strictly separated sources of information:
  1. Catalog review data (CatalogRequirement): required actions (all-of of any-of groups),
     permissible alternatives, expected action specs, disallowed actions, scope, remaining.
  2. Authored tasks (AuthoredTask): actual inputs, figures, prompts across all languages,
     DSL checks, responses, rubrics, and stable canonical identities.
  3. Independent evidence (TaskEvidence / StandardEvidence): derived from loaded tasks,
     executed Rust engine reports, Rust grader outcomes, mechanical validators, and fresh
     reviewer attestations bound to exact semantic content hashes.

A declaration copied between layers never proves itself, and a rubric alone is never
evidence of completed human review.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

import actions as action_mod
import discovery

CONTRACT_VERSION = 2
ATTESTATION_SCHEMA_VERSION = 2

EVIDENCE_KINDS = frozenset({
    "planning",
    "rubric_only",
    "checked_unproved",
    "proof_linked",
    "quarantined",
})
COVERAGE_VALUES = frozenset({"full", "partial", "rubric_only", "planning", "quarantined"})

REVIEW_RECORD_FIELDS = frozenset({
    "evidence_kind",
    "coverage",
    "requires",
    "action_specs",
    "disallow_actions",
    "scope",
    "remaining",
    "bound",
    "candidate",
    "examples",
    "rubric",
    "pack",
    "quarantine_reason",
    "page",
})
ACTION_SPEC_FIELDS = frozenset({
    "action",
    "disallow",
    "assessment",
    "representation",
    "unit_dim",
    "convention",
    "require_context",
})
ATTESTATION_TOP_FIELDS = frozenset({"schema_version", "framework", "edition", "reviewers", "decisions"})
ATTESTATION_ENTRY_FIELDS = frozenset({
    "reviewer",
    "reviewer_kind",
    "decision",
    "content_hash",
    "requirement_hash",
    "verified_aspects",
    "note",
    "reviewed_at",
    "provenance",
    "finding",
    "evidence_source",
})
ATTESTATION_FINDING_FIELDS = frozenset({
    "action",
    "prompt_quote",
    "verdict",
    "mismatch",
    "rubric_quote",
})
ATTESTATION_REVIEWER_KINDS = frozenset({"automated", "human"})
ATTESTATION_DECISIONS = frozenset({"automated_pass", "pending_human", "approved", "rejected"})
REQUIRED_VERIFIED_ASPECTS = frozenset({"prompt_matches_action", "form_matches_prompt"})
REQUIRED_AUTOMATED_ASPECTS = REQUIRED_VERIFIED_ASPECTS
_GENERATED_REVIEWER_RE = re.compile(
    r"(?:curriculum-alignment-audit|evidence-gate|\baudit\b|\bauto(?:mated)?\b|\bbot\b|\bscript\b|\bgenerated\b|"
    r"\bagent\b|\bclaude\b|\bcodex\b|\bgemini\b|\bopus\b|\bsonnet\b|\bhaiku\b|\bgpt\b|\bopenai\b|"
    r"\banthropic\b|\bdeepseek\b|\bllama\b|\bqwen\b|\bmistral\b|\bpi\b|\bpytest\b|\brunner\b|"
    r"\bgate\b|\bharness\b|\bpipeline\b|\bverifier\b|\bchecker\b|"
    r"\bllm\b|\bmachine\b|\bci\b|\bsystem\b|\bself\b)",
    re.I,
)
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DRAFT_PREFIX = "DRAFT "


def _canonical_json_bytes(obj: object) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def _normalize_lang_map(value: object, langs: list[str]) -> dict[str, list[str]]:
    if value is None:
        return {}
    if isinstance(value, str):
        return {langs[0] if langs else "en": [value]}
    if isinstance(value, list):
        return {langs[0] if langs else "en": [str(x) for x in value]}
    if isinstance(value, dict):
        out: dict[str, list[str]] = {}
        for lang, v in sorted(value.items()):
            if isinstance(v, str):
                out[str(lang)] = [v]
            elif isinstance(v, list):
                out[str(lang)] = [str(x) for x in v]
        return out
    return {}


def _extract_unit_text(unit: object, lang: str = "en") -> str | None:
    if isinstance(unit, str):
        return unit.strip() or None
    if isinstance(unit, dict):
        val = unit.get(lang) or next(iter(unit.values()), None)
        return val.strip() if isinstance(val, str) and val.strip() else None
    return None


def _detect_representation(
    *,
    figure: dict | None,
    key_figure: dict | None,
    show_as: str | None,
    response: dict | None,
    open_item: bool,
) -> list[str]:
    reps: list[str] = []
    if isinstance(figure, dict):
        if "table" in figure:
            reps.append("table")
        if "plane" in figure:
            reps.append("scatterplot_plotted" if figure.get("points") else "coordinate_plane_blank")
        if "solid" in figure:
            reps.append(f"solid:{figure['solid']}")
        if "box_plot" in figure or "boxplot" in figure:
            reps.append("box_plot")
        if "line" in figure:
            reps.append("number_line")
        if "shape" in figure:
            reps.append("shape")
        if not reps and figure:
            reps.append("figure")
    if isinstance(key_figure, dict):
        if "plane" in key_figure and key_figure.get("points"):
            reps.append("key:scatterplot_plotted")
        elif "line" in key_figure and key_figure.get("shade"):
            reps.append("key:number_line_ray")
    if show_as:
        reps.append(f"show:{show_as}")
    if isinstance(response, dict) and response.get("kind"):
        reps.append(f"response:{response['kind']}")
    if open_item:
        reps.append("open_response")
    return reps or ["text"]


def _detect_input_origins(given: dict | None, figure: dict | None, prompt_text: str) -> dict[str, str]:
    origins: dict[str, str] = {}
    if isinstance(given, dict):
        for k in sorted(given):
            origins[f"given.{k}"] = "given"
    if isinstance(figure, dict):
        for k in sorted(figure):
            if k not in ("alt", "headers", "step"):
                origins[f"figure.{k}"] = "figure"
    if not origins and prompt_text:
        origins["prompt"] = "prompt_text"
    return origins


@dataclass(frozen=True)
class AuthoredTask:
    """Layer 2: Canonical structured representation of an authored pack problem, subpart, or matrix case."""

    canonical_id: str
    framework: str
    edition: str
    code: str
    task_id: str
    subpart_id: str | None
    source_kind: str  # "pack" | "matrix"
    source_ref: str
    form: str
    open: bool
    langs: tuple[str, ...]
    prompts: dict[str, str]
    work: dict[str, list[str]]
    hints: dict[str, list[str]]
    look_for: dict[str, list[str]]
    solution: dict[str, list[str]]
    given: dict
    figure: dict | None
    key_figure: dict | None
    unit: str | None
    show_as: str | None
    response: dict | None
    quartiles: str | None
    choices: object
    check: str
    cross_check: str | None
    trap: object
    answer: str | None
    reject: str | None
    also: tuple[str, ...]
    avoid: tuple[str, ...]
    review_note: str
    representation: tuple[str, ...]
    input_origins: dict[str, str]
    assessment_method: str  # "auto_checked" | "auto_graded" | "rubric" | "hybrid"
    semantics: dict | None = None

    def primary_prompt(self) -> str:
        lang = self.langs[0] if self.langs else "en"
        txt = self.prompts.get(lang) or next(iter(self.prompts.values()), "")
        out = str(txt)
        for k, v in (self.given or {}).items():
            out = out.replace(f"{{given.{k}}}", str(v))
        return out

    def referenced_kept(self) -> set[str]:
        """Names referenced via {kept.<name>} across all visible text/rubric/solution fields."""
        blobs: list[str] = list(self.prompts.values())
        for bucket in (self.work, self.hints, self.look_for, self.solution):
            for lines in bucket.values():
                blobs.extend(lines)
        return set(re.findall(r"\{kept\.([A-Za-z_][A-Za-z0-9_]*)\}", "\n".join(blobs)))

    def semantic_payload(self) -> dict:
        """Exact semantic content hashed for reviewer attestation binding (covers every translation & check;
        mode-invariant across KIT_ANSWER_BOX=0/1 so pack attestations depend strictly on authored pack content)."""
        payload = {
            "contract_version": CONTRACT_VERSION,
            "framework": self.framework,
            "edition": self.edition,
            "code": self.code,
            "task_id": self.task_id,
            "subpart_id": self.subpart_id,
            "source_kind": self.source_kind,
            "form": self.form,
            "open": self.open,
            "langs": list(self.langs),
            "prompts": self.prompts,
            "work": self.work,
            "hints": self.hints,
            "look_for": self.look_for,
            "solution": self.solution,
            "given": self.given,
            "figure": self.figure,
            "key_figure": self.key_figure,
            "unit": self.unit,
            "show_as": self.show_as,
            "response": self.response,
            "quartiles": self.quartiles,
            "choices": self.choices,
            "check": self.check,
            "cross_check": self.cross_check,
            "trap": self.trap,
            "answer": self.answer,
        }
        if self.source_kind == "matrix":
            payload.update(
                reject=self.reject,
                also=list(self.also),
                avoid=list(self.avoid),
                review_note=self.review_note,
            )
        if self.semantics is not None:
            payload["semantics"] = self.semantics
        return payload

    def semantic_hash(self) -> str:
        return hashlib.sha256(_canonical_json_bytes(self.semantic_payload())).hexdigest()


def task_from_pack_problem(
    *,
    framework: str,
    edition: str,
    code: str,
    pack: dict,
    problem: dict,
    source_ref: str,
    typed_responses: dict | None = None,
    in_rubric: bool = False,
    answer_box: bool = False,
) -> AuthoredTask:
    langs = list(pack.get("langs") or ["en"])
    pid = str(problem["id"])
    raw_text = problem.get("text")
    if isinstance(raw_text, str):
        prompts = {langs[0]: raw_text}
    elif isinstance(raw_text, dict):
        prompts = {str(k): str(v) for k, v in sorted(raw_text.items())}
    else:
        prompts = {}
    is_open = problem.get("open") is True
    has_check = bool((problem.get("check") or "").strip())
    if is_open:
        assessment = "rubric"
    elif in_rubric:
        assessment = "hybrid"
    elif answer_box:
        assessment = "auto_graded"
    else:
        assessment = "auto_checked"
    given = dict(problem.get("given") or {})
    fig = problem.get("figure") if isinstance(problem.get("figure"), dict) else None
    kfig = problem.get("key_figure") if isinstance(problem.get("key_figure"), dict) else None
    unit = _extract_unit_text(problem.get("unit"), langs[0])
    resp = problem.get("response") if isinstance(problem.get("response"), dict) else None
    show_as = problem.get("show_as") if isinstance(problem.get("show_as"), str) else None
    typed = typed_responses or {}
    ans_raw = problem.get("answer")
    if isinstance(ans_raw, dict):
        ans_str = str(ans_raw.get(langs[0]) or next(iter(ans_raw.values()), ""))
    elif ans_raw is not None:
        ans_str = str(ans_raw)
    else:
        ans_str = None
    return AuthoredTask(
        canonical_id=discovery.canonical_id(framework, edition, code, pid),
        framework=framework,
        edition=edition,
        code=code,
        task_id=pid,
        subpart_id=None,
        source_kind="pack",
        source_ref=source_ref,
        form=str(problem.get("form") or ""),
        open=is_open,
        langs=tuple(langs),
        prompts=prompts,
        work=_normalize_lang_map(problem.get("work"), langs),
        hints=_normalize_lang_map(problem.get("hints"), langs),
        look_for=_normalize_lang_map(problem.get("look_for"), langs),
        solution=_normalize_lang_map(problem.get("solution"), langs),
        given=given,
        figure=fig,
        key_figure=kfig,
        unit=unit,
        show_as=show_as,
        response=resp,
        quartiles=pack.get("quartiles"),
        choices=problem.get("choices"),
        check=str(problem.get("check") or ""),
        cross_check=str(problem["cross_check"]) if problem.get("cross_check") is not None else None,
        trap=problem.get("trap"),
        answer=ans_str,
        reject=None,
        also=tuple(typed.get("also") or ()),
        avoid=tuple(typed.get("avoid") or ()),
        review_note="",
        representation=tuple(_detect_representation(figure=fig, key_figure=kfig, show_as=show_as, response=resp, open_item=is_open)),
        input_origins=_detect_input_origins(given, fig, prompts.get(langs[0], "")),
        assessment_method=assessment if (has_check or is_open) else "rubric",
    )


def task_from_matrix_case(
    *,
    framework: str,
    edition: str,
    case: dict,
    answer_box: bool = False,
) -> AuthoredTask:
    code = str(case["code"])
    source_ref = str(case.get("source") or f"{code}:{case.get('form')}")
    dsl = (case.get("dsl") or "").strip()
    review_note = (case.get("review") or "").strip()
    is_open = bool(review_note and not dsl)
    given_raw = (case.get("given") or "").strip()
    given = json.loads(given_raw) if given_raw else {}
    rule = (case.get("rule") or "").strip()
    resp: dict | None = None
    if rule:
        parts = rule.split(":")
        kind = parts[0]
        extra = parts[1] if len(parts) > 1 else ""
        if kind == "simplified":
            resp = {"kind": "fraction", "simplified": True}
        elif kind == "isolated":
            resp = {"kind": "isolated", "variable": extra}
        elif kind == "equation":
            resp = {"kind": "equation"}
            if len(parts) > 1 and parts[1]:
                resp["form"] = parts[1]
            if len(parts) > 2 and parts[2]:
                resp["variable"] = parts[2]
            if len(parts) > 3 and parts[3]:
                resp["side"] = parts[3]
        elif extra and extra.isdigit():
            resp = {"kind": kind, "figures": int(extra)}
        else:
            resp = {"kind": kind}
    show_as = (case.get("show") or "").strip() or None
    also = tuple(s.strip() for s in case.get("also", "").split("¦") if s.strip()) if case.get("also") else ()
    avoid = tuple(s.strip() for s in case.get("avoid", "").split("¦") if s.strip()) if case.get("avoid") else ()
    if is_open:
        assessment = "rubric"
    elif review_note:
        assessment = "hybrid"
    elif answer_box:
        assessment = "auto_graded"
    else:
        assessment = "auto_checked"
    prompt = str(case.get("prompt") or "")
    raw_sem = case.get("semantics")
    sem_dict = raw_sem if isinstance(raw_sem, dict) else (json.loads(raw_sem) if isinstance(raw_sem, str) and raw_sem.strip() else None)
    return AuthoredTask(
        canonical_id=discovery.canonical_id(framework, edition, code, source_ref),
        framework=framework,
        edition=edition,
        code=code,
        task_id=source_ref,
        subpart_id=None,
        source_kind="matrix",
        source_ref=source_ref,
        form=str(case.get("form") or ""),
        open=is_open,
        langs=("en",),
        prompts={"en": prompt},
        work={},
        hints={},
        look_for={"en": [review_note]} if review_note else {},
        solution={},
        given=given,
        figure=None,
        key_figure=None,
        unit=None,
        show_as=show_as,
        response=resp,
        quartiles=None,
        choices=None,
        check=dsl,
        cross_check=None,
        trap=None,
        answer=(case.get("answer") or "").strip() or None,
        reject=(case.get("reject") or "").strip() or None,
        also=also,
        avoid=avoid,
        review_note=review_note,
        representation=tuple(_detect_representation(figure=None, key_figure=None, show_as=show_as, response=resp, open_item=is_open)),
        input_origins=_detect_input_origins(given, None, prompt),
        assessment_method=assessment,
        semantics=sem_dict,
    )


def requirement_hash(
    catalog_entry: dict | None,
    review_record: dict | None,
    route_row: dict | None,
    *,
    framework: str,
    edition: str,
    code: str,
) -> str:
    """Deterministic SHA-256 hash of catalog requirement + route + review spec for attestation binding."""
    entry = catalog_entry or {}
    rev = review_record or {}
    route = route_row or {}
    payload = {
        "contract_version": CONTRACT_VERSION,
        "framework": framework,
        "edition": str(edition),
        "code": code,
        "catalog": {
            "kind": entry.get("kind"),
            "text": entry.get("text"),
            "levels": list(entry.get("levels") or ()),
            "domain": entry.get("domain"),
            "course": entry.get("course"),
        },
        "route": {
            "targets": list(route.get("targets") or ()),
            "review": list(route.get("review") or ()),
        },
        "review": {
            "evidence_kind": rev.get("evidence_kind"),
            "coverage": rev.get("coverage"),
            "requires": rev.get("requires"),
            "action_specs": rev.get("action_specs") or {},
            "disallow_actions": list(rev.get("disallow_actions") or ()),
            "scope": rev.get("scope"),
            "remaining": rev.get("remaining"),
            "bound": list(rev.get("bound") or ()),
            "examples": rev.get("examples"),
            "rubric": rev.get("rubric") or {},
        },
    }
    return hashlib.sha256(_canonical_json_bytes(payload)).hexdigest()


# ---------------------------------------------------------------------------
# Strict Review Record Validation (Layer 1)
# ---------------------------------------------------------------------------


def _validate_id_map(value: object, field_name: str, where: str) -> dict[str, list[str]]:
    if not isinstance(value, dict):
        raise ValueError(
            f"{where}: {field_name} must be a JSON object mapping required action -> list of problem IDs, "
            f"not {type(value).__name__}"
        )
    cleaned: dict[str, list[str]] = {}
    for action, ids in value.items():
        if not isinstance(action, str) or not action.strip():
            raise ValueError(f"{where}: {field_name} action key must be a non-empty string")
        if not isinstance(ids, list) or not ids or not all(isinstance(i, str) and i.strip() for i in ids):
            raise ValueError(f"{where}: {field_name}[{action!r}] must be a non-empty list of problem IDs")
        if len(set(ids)) != len(ids):
            raise ValueError(f"{where}: {field_name}[{action!r}] contains duplicate problem IDs")
        cleaned[action] = list(ids)
    return cleaned


def _validate_action_specs(raw_specs: object, actions: set[str], where: str) -> dict[str, dict]:
    if raw_specs is None:
        return {}
    if not isinstance(raw_specs, dict):
        raise ValueError(f"{where}: action_specs must be a JSON object keyed by required action")
    if stray := set(raw_specs) - actions:
        raise ValueError(f"{where}: action_specs names unknown actions {sorted(stray)}")
    out: dict[str, dict] = {}
    for act_name, spec in raw_specs.items():
        if not isinstance(spec, dict):
            raise ValueError(f"{where}: action_specs[{act_name!r}] must be an object")
        if unknown := set(spec) - ACTION_SPEC_FIELDS:
            raise ValueError(f"{where}: action_specs[{act_name!r}] has unknown fields {sorted(unknown)}")
        cleaned = dict(spec)
        if "action" in spec:
            val = spec["action"]
            acts = [val] if isinstance(val, str) else list(val) if isinstance(val, list) else None
            if not acts or not all(isinstance(a, str) and a in action_mod.ACTION_SPECS for a in acts):
                raise ValueError(f"{where}: action_specs[{act_name!r}].action contains unknown canonical action {val!r}")
            cleaned["action"] = acts
        if "disallow" in spec:
            dis = spec["disallow"]
            if not isinstance(dis, list) or not all(isinstance(a, str) and a in action_mod.ACTION_SPECS for a in dis):
                raise ValueError(f"{where}: action_specs[{act_name!r}].disallow contains unknown action {dis!r}")
        if "assessment" in spec and spec["assessment"] not in ("auto_checked", "auto_graded", "rubric", "hybrid"):
            raise ValueError(f"{where}: action_specs[{act_name!r}].assessment invalid: {spec['assessment']!r}")
        if "unit_dim" in spec and spec["unit_dim"] not in ("1d", "2d", "3d", "money", "0d", None):
            raise ValueError(f"{where}: action_specs[{act_name!r}].unit_dim invalid: {spec['unit_dim']!r}")
        out[act_name] = cleaned
    return out


def load_framework_review(layout: discovery.FrameworkLayout, catalog_entries: dict[str, dict]) -> dict[str, dict]:
    """Load and strictly validate a non-legacy framework's review JSON exactly once."""
    path = layout.review_path
    if path is None or not path.is_file():
        return {}
    raw = discovery.load_json_strict(path, check_top_code_collisions=True)
    out: dict[str, dict] = {}
    for code, rec in raw.items():
        where = f"{path.name}: {code}"
        if code not in catalog_entries:
            raise ValueError(f"{where}: unknown code for {layout.framework}")
        if not isinstance(rec, dict):
            raise ValueError(f"{where}: review record must be a JSON object")
        if unknown := set(rec) - REVIEW_RECORD_FIELDS:
            raise ValueError(f"{where}: unknown review fields {sorted(unknown)}")
        if "page" in rec:
            raise ValueError(f"{where}: legacy Florida 'page' field is unsupported in JSON review records")

        req = rec.get("requires")
        if not isinstance(req, list) or not req:
            raise ValueError(f"{where}: needs non-empty requires list")
        requires: list[list[str]] = []
        seen_actions: set[str] = set()
        for item in req:
            group = item.split("|") if isinstance(item, str) else list(item) if isinstance(item, list) else []
            if not group or not all(isinstance(a, str) and a.strip() for a in group):
                raise ValueError(f"{where}: invalid requires group {item!r}")
            for a in group:
                if a in seen_actions:
                    raise ValueError(f"{where}: duplicate required action {a!r}")
                seen_actions.add(a)
            requires.append(group)

        scope = rec.get("scope", "")
        remaining = rec.get("remaining", "")
        if not isinstance(scope, str) or not scope.strip():
            raise ValueError(f"{where}: needs non-empty scope")
        if not isinstance(remaining, str) or not remaining.strip() or remaining.startswith(DRAFT_PREFIX):
            raise ValueError(f"{where}: needs completed non-draft remaining note")

        bound = rec.get("bound", [])
        candidate = rec.get("candidate", [])
        for fname, val in (("bound", bound), ("candidate", candidate)):
            if not isinstance(val, list) or not all(isinstance(x, str) and x.strip() for x in val):
                raise ValueError(f"{where}: {fname} must be a list of non-empty strings")
            if len(set(val)) != len(val):
                raise ValueError(f"{where}: {fname} contains duplicates")

        raw_kind = rec.get("evidence_kind")
        coverage = rec.get("coverage")

        # Strictly require dict for examples and rubric (kills list-bypass 2a!).
        raw_examples = rec.get("examples", {})
        raw_rubric = rec.get("rubric", {})
        examples = _validate_id_map(raw_examples, "examples", where)
        rubric = _validate_id_map(raw_rubric, "rubric", where)

        # Explicit evidence_kind with fail-closed validation against coverage and demonstrated content.
        if raw_kind is not None:
            if raw_kind not in EVIDENCE_KINDS:
                raise ValueError(f"{where}: unsupported evidence_kind {raw_kind!r}")
            evidence_kind = raw_kind
        else:
            # Infer ONLY when unambiguous and non-empty; refuse empty partial/full/rubric_only claims!
            if coverage == "planning":
                evidence_kind = "planning"
            elif coverage == "quarantined":
                evidence_kind = "quarantined"
            elif bound and examples:
                evidence_kind = "proof_linked"
            elif examples and not bound:
                evidence_kind = "checked_unproved"
            elif rubric and not examples and not bound:
                evidence_kind = "rubric_only"
            else:
                raise ValueError(
                    f"{where}: empty demonstrated claim (examples, rubric, and bound are all empty). "
                    "Use evidence_kind='planning' for an honest planning record with no demonstration credit"
                )

        if coverage is not None and coverage not in COVERAGE_VALUES:
            raise ValueError(f"{where}: unsupported coverage {coverage!r}")

        # Cross-validate evidence_kind invariants (kills Bypass 2b!).
        if evidence_kind == "planning":
            if bound or examples or rubric or rec.get("pack"):
                raise ValueError(f"{where}: evidence_kind='planning' cannot carry bound, examples, rubric, or pack")
            if coverage not in (None, "planning"):
                raise ValueError(f"{where}: evidence_kind='planning' cannot claim coverage={coverage!r}")
        elif evidence_kind == "quarantined":
            q_reason = rec.get("quarantine_reason", "")
            if not isinstance(q_reason, str) or len(q_reason.strip()) < 12:
                raise ValueError(f"{where}: evidence_kind='quarantined' requires a specific quarantine_reason")
            if bound:
                raise ValueError(f"{where}: quarantined record cannot bind proof capabilities")
            if coverage not in (None, "quarantined"):
                raise ValueError(f"{where}: evidence_kind='quarantined' cannot claim coverage={coverage!r}")
        elif evidence_kind == "rubric_only":
            if bound or examples:
                raise ValueError(f"{where}: evidence_kind='rubric_only' cannot carry bound or checked examples")
            if not rubric:
                raise ValueError(f"{where}: evidence_kind='rubric_only' requires non-empty rubric tasks")
            if coverage not in (None, "rubric_only", "partial"):
                raise ValueError(f"{where}: evidence_kind='rubric_only' conflicts with coverage={coverage!r}")
        elif evidence_kind == "checked_unproved":
            if bound:
                raise ValueError(f"{where}: evidence_kind='checked_unproved' cannot carry bound proof links")
            if not examples:
                raise ValueError(f"{where}: evidence_kind='checked_unproved' requires non-empty checked examples")
            if coverage == "full":
                raise ValueError(f"{where}: unproved record cannot claim coverage='full'")
        elif evidence_kind == "proof_linked":
            if not bound or not examples:
                raise ValueError(f"{where}: evidence_kind='proof_linked' requires non-empty bound and examples")
            if coverage == "rubric_only":
                raise ValueError(f"{where}: evidence_kind='proof_linked' conflicts with coverage='rubric_only'")
            if coverage == "full" and rubric:
                raise ValueError(f"{where}: coverage='full' cannot have open rubric gaps")

        if "quarantine_reason" in rec and evidence_kind != "quarantined":
            raise ValueError(f"{where}: quarantine_reason is only valid when evidence_kind='quarantined'")

        # Check pack filename consistency with manifest pack_files (reject conflicting mappings).
        pack_name = rec.get("pack")
        if pack_name is not None:
            if not isinstance(pack_name, str) or not pack_name.strip():
                raise ValueError(f"{where}: pack must be a non-empty filename")
            rel = pack_name if pack_name.endswith(".toml") else f"{pack_name}.toml"
            discovery.safe_rel_path(layout.packs_dir, rel, label=f"{where}.pack")
            if code in layout.pack_files and layout.pack_files[code] != rel:
                raise ValueError(
                    f"{where}: review pack {rel!r} conflicts with manifest pack_files[{code!r}]={layout.pack_files[code]!r}"
                )

        disallow = rec.get("disallow_actions", [])
        if not isinstance(disallow, list) or not all(isinstance(a, str) and a in action_mod.ACTION_SPECS for a in disallow):
            raise ValueError(f"{where}: disallow_actions contains unknown canonical action {disallow!r}")
        action_specs = _validate_action_specs(rec.get("action_specs"), seen_actions, where)
        if layout.framework != discovery.lookup.FLORIDA and evidence_kind in ("proof_linked", "checked_unproved", "rubric_only"):
            missing_specs = [
                act for act in sorted(set(examples) | set(rubric))
                if not (action_specs.get(act) or {}).get("action")
            ]
            if missing_specs:
                raise ValueError(
                    f"{where}: missing canonical action_specs for demonstrated action(s) {missing_specs}"
                )

        entry_rec = {
            "evidence_kind": evidence_kind,
            "requires": requires,
            "action_specs": action_specs,
            "disallow_actions": list(disallow),
            "scope": scope,
            "remaining": remaining,
            "bound": list(bound),
            "candidate": list(candidate),
            "examples": examples,
            "rubric": rubric,
        }
        if pack_name:
            entry_rec["pack"] = pack_name
        if coverage:
            entry_rec["coverage"] = coverage
        if evidence_kind == "quarantined":
            entry_rec["quarantine_reason"] = rec["quarantine_reason"].strip()
        out[code] = entry_rec
    return out


# ---------------------------------------------------------------------------
# Explicit Reviewer Attestations (Bound to Exact Task AND Requirement Hashes)
# ---------------------------------------------------------------------------


def load_attestations(layout: discovery.FrameworkLayout) -> dict[str, dict[str, dict]]:
    """Load explicit reviewer attestations for a framework, preserving provenance and
    strictly separating automated machine records from verified human review decisions.

    Refuses:
      - automated reviewers claiming decision='approved' (no self-approval)
      - reviewer_kind='human' with generated/automated/bot/agent/script reviewer IDs or provenance
      - missing requirement_hash or content_hash on any attestation record
      - missing reviewed_at / provenance on human attestations
    """
    path = layout.attestations_path
    if not path.is_file():
        return {}
    raw = discovery.load_json_strict(path)
    if unknown := set(raw) - ATTESTATION_TOP_FIELDS:
        raise ValueError(f"{path.name}: unknown attestation fields {sorted(unknown)}")
    sv = raw.get("schema_version")
    decisions = raw.get("decisions")
    if sv not in (1, ATTESTATION_SCHEMA_VERSION):
        raise ValueError(f"{path.name}: schema_version must be {ATTESTATION_SCHEMA_VERSION}")
    if sv == 1 and decisions:
        raise ValueError(
            f"{path.name}: schema_version=1 attestations with non-empty decisions are deprecated; "
            f"upgrade to schema_version={ATTESTATION_SCHEMA_VERSION} with explicit reviewer_kind and requirement_hash"
        )
    if raw.get("framework") != layout.framework:
        raise ValueError(f"{path.name}: attestation framework {raw.get('framework')!r} != {layout.framework!r}")
    if str(raw.get("edition", "")) != layout.edition:
        raise ValueError(f"{path.name}: attestation edition {raw.get('edition')!r} != {layout.edition!r}")
    if not isinstance(decisions, dict):
        raise ValueError(f"{path.name}: decisions must be an object keyed by standard code")
    raw_reviewers = raw.get("reviewers")
    registered_humans: set[str] = set()
    if raw_reviewers is not None:
        if isinstance(raw_reviewers, dict):
            names = list(raw_reviewers.keys())
            for rname, meta in raw_reviewers.items():
                if not isinstance(meta, dict):
                    raise ValueError(f"{path.name}: reviewers[{rname!r}] must be an object")
        elif isinstance(raw_reviewers, list):
            names = raw_reviewers
        else:
            raise ValueError(f"{path.name}: reviewers must be an object or list of registered human reviewers")
        for rname in names:
            if not isinstance(rname, str) or len(rname.strip()) < 3:
                raise ValueError(f"{path.name}: invalid human reviewer entry {rname!r}")
            if _GENERATED_REVIEWER_RE.search(rname):
                raise ValueError(
                    f"{path.name}: reviewer {rname!r} looks generated/automated and cannot be registered as human"
                )
            registered_humans.add(rname)
    cleaned: dict[str, dict[str, dict]] = {}
    for code, tasks in decisions.items():
        if not isinstance(tasks, dict):
            raise ValueError(f"{path.name}: decisions[{code!r}] must be an object keyed by task id")
        cleaned[code] = {}
        for tid, rec in tasks.items():
            where = f"{path.name}: decisions[{code!r}][{tid!r}]"
            if not isinstance(rec, dict):
                raise ValueError(f"{where} must be an object")
            if unk := set(rec) - ATTESTATION_ENTRY_FIELDS:
                raise ValueError(f"{where} unknown fields {sorted(unk)}")
            reviewer = rec.get("reviewer")
            if not isinstance(reviewer, str) or not reviewer.strip():
                raise ValueError(f"{where} needs reviewer")
            rkind = rec.get("reviewer_kind")
            if rkind not in ATTESTATION_REVIEWER_KINDS:
                raise ValueError(f"{where} needs reviewer_kind in {sorted(ATTESTATION_REVIEWER_KINDS)}, got {rkind!r}")
            decision = rec.get("decision")
            if decision not in ATTESTATION_DECISIONS:
                raise ValueError(f"{where} invalid decision {decision!r}")
            if rkind == "automated":
                if decision == "approved":
                    raise ValueError(
                        f"{where}: automated reviewer {reviewer!r} cannot self-approve (decision='approved'); "
                        "use 'automated_pass' or 'pending_human'"
                    )
            else:
                if decision == "automated_pass":
                    raise ValueError(f"{where}: human reviewer cannot use decision='automated_pass'")
                if _GENERATED_REVIEWER_RE.search(reviewer):
                    raise ValueError(
                        f"{where}: reviewer {reviewer!r} looks generated/automated and cannot claim reviewer_kind='human'"
                    )
                if reviewer not in registered_humans:
                    raise ValueError(
                        f"{where}: human reviewer {reviewer!r} is not listed in the explicit 'reviewers' registry"
                    )
                reviewed_at = rec.get("reviewed_at")
                provenance = rec.get("provenance")
                if not isinstance(reviewed_at, str) or not _ISO_DATE_RE.fullmatch(reviewed_at.strip()):
                    raise ValueError(f"{where}: human attestation requires ISO date reviewed_at (YYYY-MM-DD)")
                if not isinstance(provenance, str) or len(provenance.strip()) < 6 or _GENERATED_REVIEWER_RE.search(provenance):
                    raise ValueError(f"{where}: human attestation requires non-generated provenance record")
            if "finding" in rec:
                raw_finding = rec["finding"]
                if isinstance(raw_finding, dict):
                    _validate_finding_obj(raw_finding, where)
                elif isinstance(raw_finding, list) and raw_finding:
                    seen_f_actions: set[str] = set()
                    for idx_f, item_f in enumerate(raw_finding):
                        f_act = _validate_finding_obj(item_f, f"{where}: finding[{idx_f}]")
                        if f_act in seen_f_actions:
                            raise ValueError(f"{where}: duplicate finding.action {f_act!r}")
                        seen_f_actions.add(f_act)
                else:
                    raise ValueError(f"{where}: finding must be an object or non-empty list of objects")
            if "evidence_source" in rec:
                ev_src = rec["evidence_source"]
                if not isinstance(ev_src, str) or len(ev_src.strip()) < 6:
                    raise ValueError(f"{where}: evidence_source must be at least 6 characters")
            ch = rec.get("content_hash", "")
            if not isinstance(ch, str) or not re.fullmatch(r"[0-9a-f]{64}", ch):
                raise ValueError(f"{where} needs 64-hex SHA-256 content_hash")
            rh = rec.get("requirement_hash", "")
            if not isinstance(rh, str) or not re.fullmatch(r"[0-9a-f]{64}", rh):
                raise ValueError(f"{where} needs 64-hex SHA-256 requirement_hash")
            aspects = rec.get("verified_aspects", [])
            if not isinstance(aspects, list) or not all(isinstance(a, str) and a.strip() for a in aspects):
                raise ValueError(f"{where} invalid verified_aspects")
            cleaned[code][tid] = dict(rec)
    return cleaned


def _validate_finding_obj(finding: object, where: str) -> str:
    """Validate one structured per-task finding object and return its stripped action."""
    if not isinstance(finding, dict):
        raise ValueError(f"{where}: finding must be an object")
    if unk_f := set(finding) - ATTESTATION_FINDING_FIELDS:
        raise ValueError(f"{where}: finding has unknown fields {sorted(unk_f)}")
    f_action = finding.get("action")
    if not isinstance(f_action, str) or len(f_action.strip()) < 3:
        raise ValueError(f"{where}: finding.action must be a non-empty string")
    f_quote = finding.get("prompt_quote")
    if not isinstance(f_quote, str) or len(f_quote.strip()) < 12:
        raise ValueError(f"{where}: finding.prompt_quote must be at least 12 characters")
    f_verdict = finding.get("verdict")
    if f_verdict not in ("match", "mismatch"):
        raise ValueError(f"{where}: finding.verdict must be 'match' or 'mismatch', got {f_verdict!r}")
    f_mismatch = finding.get("mismatch")
    if f_mismatch is not None and not isinstance(f_mismatch, str):
        raise ValueError(f"{where}: finding.mismatch must be a string or null")
    if f_verdict == "mismatch" and not (isinstance(f_mismatch, str) and f_mismatch.strip()):
        raise ValueError(f"{where}: finding.mismatch is required when verdict='mismatch'")
    if "rubric_quote" in finding and finding["rubric_quote"] is not None:
        r_quote = finding["rubric_quote"]
        if not isinstance(r_quote, str) or len(r_quote.strip()) < 12:
            raise ValueError(f"{where}: finding.rubric_quote must be at least 12 characters")
    return f_action.strip()


def _normalize_quote_text(s: str) -> str:
    return " ".join(s.split()).lower()


def _substitute_given(text: str, given: dict | None) -> str:
    out = str(text)
    for k, v in (given or {}).items():
        out = out.replace(f"{{given.{k}}}", str(v))
    return out


def _normalize_expected_slots(
    expected_actions: Iterable[object] | None,
) -> list[tuple[str, set[str]]]:
    """Normalize expected_actions into ordered (slot_label, allowed_action_names) pairs.

    Accepts either:
      - an iterable of (label, allowed_names) 2-tuples for single- or multi-action tasks, or
      - a flat iterable of action name strings representing one single-action slot.
    Returns [] when None or empty so callers fail closed to pending.
    """
    if expected_actions is None:
        return []
    items = list(expected_actions)
    if not items:
        return []
    first = items[0]
    if isinstance(first, tuple) and len(first) == 2 and isinstance(first[0], str) and not isinstance(first[1], (str, bytes)):
        slots: list[tuple[str, set[str]]] = []
        for item in items:
            if not (isinstance(item, tuple) and len(item) == 2 and isinstance(item[0], str) and not isinstance(item[1], (str, bytes))):
                raise TypeError(f"Mixed or invalid expected_actions entry: {item!r}")
            label = item[0].strip()
            allowed = {str(a).strip() for a in item[1] if isinstance(a, str) and a.strip()}
            if label and allowed:
                slots.append((label, allowed))
        return slots
    if all(isinstance(a, str) for a in items):
        allowed = {a.strip() for a in items if a.strip()}
        return [(sorted(allowed)[0], allowed)] if allowed else []
    raise TypeError(f"Invalid expected_actions: {expected_actions!r}")


def attestation_evidence_reason(
    task: AuthoredTask,
    rec: dict,
    *,
    expected_actions: Iterable[object] | None = None,
) -> str | None:
    """Return None when aspect claims, exact 1-to-1 action binding, task-specific finding quotes,
    verdict='match', and source all check out; otherwise return a concise pending reason.

    Single-action tasks accept `finding` as one object or a 1-element list. Multi-action tasks
    require `finding` to be a list with exactly one matching finding per mapped action (all-or-
    nothing: duplicates, missing slots, and unmapped findings stay pending). Missing or empty
    `expected_actions` ALWAYS fails closed to pending ("no mapped actions to bind finding").

    Quote checks match whitespace/case-normalized pack text (with {given.*} substituted) and
    do not prove human judgment or match rendered {kept.*} / typeset Unicode math."""
    aspects = set(rec.get("verified_aspects") or ())
    needed = REQUIRED_VERIFIED_ASPECTS | ({"rubric_criteria"} if task.open else set())
    if missing_aspects := needed - aspects:
        return f"missing verified_aspects {sorted(missing_aspects)}"
    slots = _normalize_expected_slots(expected_actions)
    if not slots:
        return "no mapped actions to bind finding"
    raw_finding = rec.get("finding")
    if isinstance(raw_finding, dict):
        findings = [raw_finding]
    elif isinstance(raw_finding, list) and raw_finding:
        findings = raw_finding
    else:
        return "missing finding"

    prompt_candidates: list[str] = []
    for raw_p in task.prompts.values():
        prompt_candidates.append(_normalize_quote_text(raw_p))
        prompt_candidates.append(_normalize_quote_text(_substitute_given(raw_p, task.given)))
    rubric_candidates: list[str] = []
    if task.open:
        for lines in task.look_for.values():
            joined = " ".join(str(x) for x in lines)
            rubric_candidates.append(_normalize_quote_text(joined))
            rubric_candidates.append(_normalize_quote_text(_substitute_given(joined, task.given)))

    seen_actions: set[str] = set()
    matched_slots: dict[int, str] = {}
    for finding in findings:
        if not isinstance(finding, dict):
            return "missing finding"
        if finding.get("verdict") != "match" or finding.get("mismatch"):
            return "finding verdict is not 'match'"
        f_action = finding.get("action")
        if not isinstance(f_action, str) or len(f_action.strip()) < 3:
            return "missing finding.action"
        f_action = f_action.strip()
        if f_action in seen_actions:
            return f"duplicate finding.action {f_action!r}"
        seen_actions.add(f_action)
        hits = [idx for idx, (_, allowed) in enumerate(slots) if f_action in allowed]
        if not hits:
            if len(slots) == 1:
                return f"finding.action {f_action!r} does not match expected action(s) {sorted(slots[0][1])}"
            return f"unmapped finding.action {f_action!r} for mapped actions {[lbl for lbl, _ in slots]}"
        target_idx = next((idx for idx in hits if idx not in matched_slots), None)
        if target_idx is None:
            return f"duplicate finding for mapped action {slots[hits[0]][0]!r}"
        matched_slots[target_idx] = f_action

        pquote = finding.get("prompt_quote")
        if not isinstance(pquote, str) or len(pquote.strip()) < 12:
            return "missing finding.prompt_quote"
        if not any(_normalize_quote_text(pquote) in cand for cand in prompt_candidates):
            return "prompt_quote not found in task prompt"
        if task.open:
            rquote = finding.get("rubric_quote")
            if not isinstance(rquote, str) or len(rquote.strip()) < 12:
                return "missing finding.rubric_quote"
            if not any(_normalize_quote_text(rquote) in cand for cand in rubric_candidates):
                return "rubric_quote not found in task look_for"

    missing_slots = [lbl for idx, (lbl, _) in enumerate(slots) if idx not in matched_slots]
    if missing_slots:
        return f"missing finding for mapped action(s) {missing_slots}"
    source = str(rec.get("evidence_source") or rec.get("provenance") or "").strip()
    if len(source) < 6:
        return "missing evidence_source or provenance"
    return None


def _has_verified_task_evidence(
    task: AuthoredTask,
    rec: dict,
    *,
    expected_actions: Iterable[object] | None = None,
) -> bool:
    return attestation_evidence_reason(task, rec, expected_actions=expected_actions) is None


def attestation_detail(
    task: AuthoredTask,
    attestations: dict[str, dict[str, dict]],
    *,
    requirement_hash: str | None = None,
    expected_actions: Iterable[object] | None = None,
) -> tuple[str, dict | None, str | None]:
    """Return (status, record_or_none, pending_reason_or_none).

    ONLY a fresh reviewer_kind=='human' record with decision=='approved', registered human
    reviewer, required aspects, finding(s) bound 1-to-1 to every mapped action in
    expected_actions quoting the task, and matching BOTH task.semantic_hash() and
    requirement_hash returns 'approved'. Missing or empty expected_actions fails closed
    to ('pending', rec, 'no mapped actions to bind finding').
    """
    rec = (attestations.get(task.code) or {}).get(task.task_id)
    if rec is None:
        return "missing", None, None
    if rec["decision"] == "rejected":
        return "rejected", rec, None
    live_hash = task.semantic_hash()
    if rec["content_hash"] != live_hash:
        return "stale", rec, None
    if requirement_hash is not None and rec.get("requirement_hash") != requirement_hash:
        return "stale", rec, None
    if rec.get("reviewer_kind") == "automated":
        why = attestation_evidence_reason(task, rec, expected_actions=expected_actions)
        return ("automated", rec, None) if why is None else ("pending", rec, why)
    if rec["decision"] == "pending_human":
        return "pending", rec, "decision is pending_human"
    why = attestation_evidence_reason(task, rec, expected_actions=expected_actions)
    return ("approved", rec, None) if why is None else ("pending", rec, why)


def attestation_status(
    task: AuthoredTask,
    attestations: dict[str, dict[str, dict]],
    *,
    requirement_hash: str | None = None,
    expected_actions: Iterable[object] | None = None,
) -> tuple[str, dict | None]:
    """Return ('approved' | 'automated' | 'pending' | 'stale' | 'rejected' | 'missing', record_or_none)."""
    state, rec, _ = attestation_detail(
        task, attestations, requirement_hash=requirement_hash, expected_actions=expected_actions
    )
    return state, rec

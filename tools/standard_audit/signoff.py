#!/usr/bin/env python3
"""Offline human sign-off tool for Teacher Kit standards reviews.

    python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --page
    python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --check answers.json
    python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --apply answers.json
    python3 tools/standard_audit/signoff.py --framework us-fl.early-learning-math-2017 --withdraw-stale

Never adds a reviewer name automatically, never writes a 'rejected' or 'needs_fix' record
into the live attestations JSON (which would stop the audit), and validates every incoming
approval through contract.load_attestations + contract.attestation_detail before replacing
the live attestations file atomically.
"""
from __future__ import annotations

import argparse
import copy
import datetime
import json
import os
import re
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
for _p in (ROOT / "src", ROOT / "tools", HERE):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import contract  # noqa: E402
import discovery  # noqa: E402
import examples  # noqa: E402
import lookup  # noqa: E402
import standards  # noqa: E402

DEFAULT_FRAMEWORK = "us-fl.early-learning-math-2017"
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

FORM_EXPLANATIONS = {
    "direct": "direct: the learner carries out the task straight away",
    "missing": "missing: the learner finds a missing part or quantity",
    "backwards": "backwards: the learner works backward from the result to the start",
    "compare": "compare: the learner compares two items, amounts, or claims",
    "mistake": "mistake: the learner finds what went wrong and fixes or explains it",
    "always": "always: the learner tests whether a general claim always holds",
    "cases": "cases: the learner handles more than one case or exception",
    "most": "most: the learner finds the greatest, least, or best choice",
    "pattern": "pattern: the learner notices, copies, or extends a pattern",
}


def blocked_word_hint(field: str, value: str) -> str | None:
    """Explain when a reviewer name or provenance trips the automated-reviewer word guard."""
    match = contract._GENERATED_REVIEWER_RE.search(value)
    if not match:
        return None
    word = match.group(0)
    return (
        f"{field} {value!r} contains blocked word {word!r} (the automated-reviewer guard blocks tool and "
        f"generic words such as system, audit, self, Claude, Pi, Bot). Choose a different wording for {field}."
    )


def _mapped_slots_for_actions(actions: list[str], action_specs: dict[str, dict]) -> list[tuple[str, set[str]]]:
    """Match examples.py slot binding so single- and multi-action checks agree identically."""
    if not actions:
        return []
    if len(actions) == 1:
        act0 = actions[0]
        allowed = {act0} | {
            cid for cid in ((action_specs.get(act0) or {}).get("action") or ())
            if isinstance(cid, str) and cid.strip()
        }
        return [(act0, allowed)]
    spec_counts: dict[str, int] = {}
    for act in actions:
        for cid in (action_specs.get(act) or {}).get("action") or ():
            spec_counts[cid] = spec_counts.get(cid, 0) + 1
    return [
        (
            act,
            {act} | {
                cid for cid in ((action_specs.get(act) or {}).get("action") or ())
                if spec_counts.get(cid) == 1
            },
        )
        for act in actions
    ]


def live_tasks(
    framework: str,
    codes: set[str] | None = None,
    *,
    root: Path | None = None,
    standards_dir: Path | None = None,
) -> dict[str, dict[str, dict]]:
    """Return {code: {pid: dict(task, actions, mapped_slots, requirement_hash, row, problem)}} from live packs."""
    lay = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    idx = standards.build(framework, root=root, standards_dir=standards_dir)
    rows = [
        r for r in idx["rows"]
        if r.get("fixture") and r.get("demonstrated") and (not codes or r["code"] in codes)
    ]
    if not rows:
        return {}
    found = examples.reports(
        [r["code"] for r in rows],
        framework=framework,
        root=root,
        standards_dir=standards_dir,
        layout=lay,
    )
    out: dict[str, dict[str, dict]] = {}
    for row in rows:
        code = row["code"]
        rep = found[code]
        acts_by_pid: dict[str, list[str]] = {}
        for section in ("examples", "rubric"):
            for act, pids in (row.get(section) or {}).items():
                for pid in pids:
                    bucket = acts_by_pid.setdefault(pid, [])
                    if act not in bucket:
                        bucket.append(act)
        rubric_pids = {pid for pids in (row.get("rubric") or {}).values() for pid in pids}
        action_specs = row.get("action_specs") or {}
        out[code] = {}
        for prob in rep["pack"]["problem"]:
            pid = prob["id"]
            actions = acts_by_pid.get(pid, [])
            task = contract.task_from_pack_problem(
                framework=framework,
                edition=lay.edition,
                code=code,
                pack=rep["pack"],
                problem=prob,
                source_ref=row["fixture"],
                typed_responses=rep["responses"].get(pid),
                in_rubric=pid in rubric_pids,
                answer_box=rep["answer_box"],
            )
            out[code][pid] = {
                "task": task,
                "actions": actions,
                "mapped_slots": _mapped_slots_for_actions(actions, action_specs),
                "requirement_hash": row["requirement_hash"],
                "row": row,
                "problem": prob,
                "pack": rep["pack"],
                "report": rep["report"]["problems"].get(pid),
            }
    return out


def load_answers(path: Path) -> dict:
    """Read an answers JSON file strictly and normalize top-level shape."""
    raw = discovery.load_json_strict(path)
    if not isinstance(raw, dict):
        raise ValueError(f"{path.name}: answers file must be a JSON object")
    if "decisions" not in raw or not isinstance(raw["decisions"], dict):
        raise ValueError(f"{path.name}: answers file must contain a 'decisions' object keyed by standard code")
    return raw


def _summary_counts(framework: str, *, root: Path | None = None, standards_dir: Path | None = None) -> dict[str, int]:
    examples._reports.clear()
    idx = standards.checked_index(framework=framework, root=root, standards_dir=standards_dir)
    s = standards.status_summary(idx)
    return {
        "demonstrated": s["demonstrated"],
        "human_reviewed": s["human_reviewed"],
        "pending_human_review": s["pending_human_review"],
        "stale_reviews": s["stale_reviews"],
    }


def _registered_reviewers(raw_att: dict) -> set[str]:
    rev = raw_att.get("reviewers")
    if isinstance(rev, dict):
        return {k for k in rev if isinstance(k, str)}
    if isinstance(rev, list):
        return {k for k in rev if isinstance(k, str)}
    return set()


def _format_to_fix_md(items: list[dict], framework: str) -> str:
    lines = [
        f"# Sign-off items needing a fix ({framework})",
        "",
        "These problems were marked **needs a fix** during human sign-off. They were NOT written as",
        "`rejected` into the live attestations file (a rejected record stops the audit).",
        "Any prior approval for a listed problem was removed so the standard stays pending.",
        "",
    ]
    for item in items:
        who = item.get("reviewer") or "unspecified"
        when = item.get("reviewed_at") or "unspecified"
        lines.append(f"- **{item['code']} / `{item['problem']}`** ({who}, {when}): {item['reason']}")
    return "\n".join(lines) + "\n"


def _write_fix_log(fix_log: Path, items: list[dict], framework: str) -> None:
    fix_log.parent.mkdir(parents=True, exist_ok=True)
    # Append new entries to any existing log or create cleanly.
    if fix_log.is_file():
        existing = fix_log.read_text(encoding="utf-8").rstrip() + "\n"
        added = []
        for item in items:
            who = item.get("reviewer") or "unspecified"
            when = item.get("reviewed_at") or "unspecified"
            added.append(f"- **{item['code']} / `{item['problem']}`** ({who}, {when}): {item['reason']}")
        fix_log.write_text(existing + "\n".join(added) + "\n", encoding="utf-8")
    else:
        fix_log.write_text(_format_to_fix_md(items, framework), encoding="utf-8")


def _build_incoming_record(rec: dict, defaults: dict) -> dict:
    """Merge optional top-level signer defaults into an incoming approved record without filling ticks or quotes."""
    out = dict(rec)
    for key in ("reviewer", "reviewed_at", "provenance"):
        if not out.get(key) and defaults.get(key):
            out[key] = defaults[key]
    return out


def validate_and_apply(
    framework: str,
    payload: dict,
    *,
    write: bool = False,
    root: Path | None = None,
    standards_dir: Path | None = None,
    fix_log: Path | None = None,
) -> dict:
    """Validate every record in an answers payload; if write=True and zero errors, replace attestations atomically.

    Returns dict(errors, approved, needs_fix, removed_prior, before, after, fix_log).
    """
    lay = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    path = lay.attestations_path
    if not path.is_file():
        return {
            "errors": [f"{path.name} does not exist yet; create the empty schema_version=2 file and register a reviewer first"],
            "approved": 0,
            "needs_fix": [],
            "removed_prior": [],
            "before": None,
            "after": None,
            "fix_log": None,
        }

    errors: list[str] = []
    if payload.get("framework") and payload["framework"] != lay.framework:
        errors.append(f"answers framework {payload['framework']!r} != {lay.framework!r}")
    if payload.get("edition") is not None and str(payload["edition"]) != str(lay.edition):
        errors.append(f"answers edition {payload['edition']!r} != {lay.edition!r}")

    decisions_in = payload.get("decisions")
    if not isinstance(decisions_in, dict) or not decisions_in:
        return {
            "errors": errors or ["answers 'decisions' must be a non-empty object keyed by standard code"],
            "approved": 0,
            "needs_fix": [],
            "removed_prior": [],
            "before": None,
            "after": None,
            "fix_log": None,
        }

    defaults = {k: payload[k] for k in ("reviewer", "reviewed_at", "provenance") if payload.get(k) is not None}
    old = discovery.load_json_strict(path)
    registered = _registered_reviewers(old)
    new = copy.deepcopy(old)
    if not isinstance(new.get("decisions"), dict):
        return {
            "errors": [f"{path.name}: decisions must be an object"],
            "approved": 0,
            "needs_fix": [],
            "removed_prior": [],
            "before": None,
            "after": None,
            "fix_log": None,
        }

    wanted_codes = {code for code in decisions_in if isinstance(code, str)}
    now = live_tasks(framework, wanted_codes, root=root, standards_dir=standards_dir)

    approved_targets: list[tuple[str, str]] = []
    needs_fix_items: list[dict] = []
    removed_prior: list[tuple[str, str]] = []

    for code, recs in decisions_in.items():
        if not isinstance(recs, dict):
            errors.append(f"{code}: decisions[{code!r}] must be an object keyed by problem id")
            continue
        for pid, raw_rec in recs.items():
            where = f"{code}/{pid}"
            if not isinstance(raw_rec, dict):
                errors.append(f"{where}: record must be a JSON object")
                continue
            info = now.get(code, {}).get(pid)
            if info is None:
                errors.append(f"{where}: no such demonstrated pack problem in {framework}")
                continue
            decision = raw_rec.get("decision")
            if decision == "rejected":
                errors.append(
                    f"{where}: decision='rejected' is refused because a rejected record stops the audit; "
                    "use decision='needs_fix' with a reason instead (it writes to dist/signoff/to-fix.md)"
                )
                continue
            if decision == "needs_fix":
                reason = str(raw_rec.get("reason") or raw_rec.get("note") or "").strip()
                if len(reason) < 6:
                    errors.append(f"{where}: needs_fix requires a reason of at least 6 characters")
                    continue
                who = str(raw_rec.get("reviewer") or defaults.get("reviewer") or "").strip()
                when = str(raw_rec.get("reviewed_at") or defaults.get("reviewed_at") or "").strip()
                needs_fix_items.append({
                    "code": code,
                    "problem": pid,
                    "reviewer": who,
                    "reviewed_at": when,
                    "reason": reason,
                })
                existing_code = new["decisions"].get(code)
                if isinstance(existing_code, dict) and pid in existing_code:
                    del existing_code[pid]
                    removed_prior.append((code, pid))
                    if not existing_code:
                        del new["decisions"][code]
                continue
            if decision != "approved":
                errors.append(f"{where}: unsupported decision {decision!r}; use 'approved' or 'needs_fix'")
                continue

            rec = _build_incoming_record(raw_rec, defaults)
            if rec.get("reviewer_kind") != "human":
                errors.append(f"{where}: only reviewer_kind='human' records can be applied")
                continue
            reviewer = str(rec.get("reviewer") or "").strip()
            if not reviewer:
                errors.append(f"{where}: missing reviewer name")
                continue
            if hint := blocked_word_hint("reviewer", reviewer):
                errors.append(f"{where}: {hint}")
                continue
            if reviewer not in registered:
                errors.append(
                    f"{where}: reviewer {reviewer!r} is not listed in {path.name} 'reviewers'; "
                    "the owner must add each real person manually before applying"
                )
                continue
            reviewed_at = str(rec.get("reviewed_at") or "").strip()
            if not _ISO_DATE_RE.fullmatch(reviewed_at):
                errors.append(f"{where}: reviewed_at must be an ISO date (YYYY-MM-DD), got {reviewed_at!r}")
                continue
            try:
                future = datetime.date.fromisoformat(reviewed_at) > datetime.date.today()
            except ValueError:
                errors.append(f"{where}: reviewed_at {reviewed_at!r} is not a real date")
                continue
            if future:
                errors.append(f"{where}: reviewed_at {reviewed_at!r} is in the future")
                continue
            provenance = str(rec.get("provenance") or "").strip()
            if len(provenance) < 6:
                errors.append(f"{where}: provenance must be at least 6 characters")
                continue
            if hint := blocked_word_hint("provenance", provenance):
                errors.append(f"{where}: {hint}")
                continue

            task = info["task"]
            live_ch = task.semantic_hash()
            live_rh = info["requirement_hash"]
            if rec.get("content_hash") != live_ch:
                errors.append(f"{where}: content_hash is stale (problem changed since the page was built); rebuild with --page")
                continue
            if rec.get("requirement_hash") != live_rh:
                errors.append(f"{where}: requirement_hash is stale (requirement changed since the page was built); rebuild with --page")
                continue

            new["decisions"].setdefault(code, {})[pid] = rec
            approved_targets.append((code, pid))

    if errors:
        return {
            "errors": errors,
            "approved": 0,
            "needs_fix": [],
            "removed_prior": [],
            "before": None,
            "after": None,
            "fix_log": None,
        }

    try:
        before = _summary_counts(framework, root=root, standards_dir=standards_dir) if write else None
    except ValueError as exc:
        return {
            "errors": [f"the audit does not pass before these answers ({exc}). For a stale signature, run --withdraw-stale first"],
            "approved": 0,
            "needs_fix": [],
            "removed_prior": [],
            "before": None,
            "after": None,
            "fix_log": None,
        }
    written_fix_log: Path | None = None

    with tempfile.TemporaryDirectory(dir=path.parent) as tmp_dir:
        trial = Path(tmp_dir) / path.name
        trial.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        trial_lay = discovery.FrameworkLayout(**{**lay.__dict__, "attestations_path": trial})
        try:
            loaded = contract.load_attestations(trial_lay)
        except ValueError as exc:
            return {
                "errors": [str(exc)],
                "approved": 0,
                "needs_fix": [],
                "removed_prior": [],
                "before": before,
                "after": None,
                "fix_log": None,
            }
        for code, pid in approved_targets:
            info = now[code][pid]
            state, _, why = contract.attestation_detail(
                info["task"],
                loaded,
                requirement_hash=info["requirement_hash"],
                expected_actions=info["mapped_slots"],
            )
            if state != "approved":
                errors.append(f"{code}/{pid}: expected 'approved', got {state!r}" + (f" ({why})" if why else ""))
        if errors:
            return {
                "errors": errors,
                "approved": 0,
                "needs_fix": [],
                "removed_prior": [],
                "before": before,
                "after": None,
                "fix_log": None,
            }
        if write:
            os.replace(trial, path)

    if write and needs_fix_items:
        target_log = fix_log or (lay.root / "dist/signoff/to-fix.md")
        _write_fix_log(target_log, needs_fix_items, framework)
        written_fix_log = target_log

    after = _summary_counts(framework, root=root, standards_dir=standards_dir) if write else None
    return {
        "errors": [],
        "approved": len(approved_targets),
        "needs_fix": needs_fix_items,
        "removed_prior": removed_prior,
        "before": before,
        "after": after,
        "fix_log": str(written_fix_log) if written_fix_log else None,
    }


def withdraw_stale(
    framework: str,
    *,
    root: Path | None = None,
    standards_dir: Path | None = None,
) -> dict:
    """Remove stale or orphaned human signatures so the audit can run green again until re-signed."""
    lay = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    path = lay.attestations_path
    if not path.is_file():
        return {"withdrawn": [], "errors": [f"{path.name} does not exist"], "after": None}

    old = discovery.load_json_strict(path)
    decisions = old.get("decisions") or {}
    now = live_tasks(framework, root=root, standards_dir=standards_dir)
    new = copy.deepcopy(old)
    withdrawn: list[dict] = []

    for code, recs in list(decisions.items()):
        if not isinstance(recs, dict):
            continue
        for pid, rec in list(recs.items()):
            if not isinstance(rec, dict) or rec.get("reviewer_kind") != "human":
                continue
            info = now.get(code, {}).get(pid)
            reason: str | None = None
            if info is None:
                reason = "problem no longer exists in live demonstrated packs"
            elif rec.get("content_hash") != info["task"].semantic_hash():
                reason = "content_hash mismatch (problem was edited)"
            elif rec.get("requirement_hash") != info["requirement_hash"]:
                reason = "requirement_hash mismatch (requirement or review changed)"
            if reason:
                withdrawn.append({"code": code, "problem": pid, "reviewer": rec.get("reviewer"), "reason": reason})
                del new["decisions"][code][pid]
                if not new["decisions"][code]:
                    del new["decisions"][code]

    if not withdrawn:
        return {"withdrawn": [], "errors": [], "after": _summary_counts(framework, root=root, standards_dir=standards_dir)}

    with tempfile.TemporaryDirectory(dir=path.parent) as tmp_dir:
        trial = Path(tmp_dir) / path.name
        trial.write_text(json.dumps(new, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        trial_lay = discovery.FrameworkLayout(**{**lay.__dict__, "attestations_path": trial})
        try:
            contract.load_attestations(trial_lay)
        except ValueError as exc:
            return {"withdrawn": [], "errors": [str(exc)], "after": None}
        os.replace(trial, path)

    return {"withdrawn": withdrawn, "errors": [], "after": _summary_counts(framework, root=root, standards_dir=standards_dir)}


def write_page(
    framework: str,
    out_path: Path | None = None,
    codes: set[str] | None = None,
    *,
    root: Path | None = None,
    standards_dir: Path | None = None,
) -> Path:
    """Build the offline HTML sign-off page at dist/signoff/<framework>.html."""
    import build_page  # noqa: E402

    lay = discovery.resolve(framework, root=root, standards_dir=standards_dir)
    book = lookup.catalog(framework, standards_dir)
    all_tasks = live_tasks(framework, codes, root=root, standards_dir=standards_dir)
    existing = contract.load_attestations(lay)
    standards_out = []
    for code in sorted(all_tasks):
        items = all_tasks[code]
        if not items:
            continue
        first = next(iter(items.values()))
        row = first["row"]
        entry = book.by_code.get(code) or {}
        pack_path = lay.root / row["fixture"]
        worksheet_html = build_page.build(pack_path, students=True)
        key_html = build_page.build(pack_path, students=False)
        problems_out = []
        for pid, info in items.items():
            task = info["task"]
            prob = info["problem"]
            att_state, att_rec, _ = contract.attestation_detail(
                task,
                existing,
                requirement_hash=info["requirement_hash"],
                expected_actions=info["mapped_slots"],
            )
            lang = task.langs[0] if task.langs else "en"
            look_for_raw = task.look_for.get(lang) or next(iter(task.look_for.values()), [])
            hints_raw = task.hints.get(lang) or next(iter(task.hints.values()), [])
            work_raw = task.work.get(lang) or next(iter(task.work.values()), [])
            sol_raw = task.solution.get(lang) or next(iter(task.solution.values()), [])
            sub = lambda s: contract._substitute_given(s, task.given)
            problems_out.append({
                "id": pid,
                "form": task.form,
                "form_help": FORM_EXPLANATIONS.get(task.form, task.form),
                "open": bool(task.open),
                "prompt": sub(task.primary_prompt()),
                "work": [sub(x) for x in work_raw],
                "hints": [sub(x) for x in hints_raw],
                "look_for": [sub(x) for x in look_for_raw],
                "solution": [sub(x) for x in sol_raw],
                "check": task.check or "",
                "cross_check": task.cross_check or "",
                "answer": task.answer or "",
                "given": task.given or {},
                "actions": info["actions"],
                "content_hash": task.semantic_hash(),
                "requirement_hash": info["requirement_hash"],
                "status": att_state,
                "existing_reviewer": (att_rec or {}).get("reviewer") if att_state == "approved" else None,
            })
        official_text = entry.get("text", "") if book.text_on_pages else "(Standard text omitted per license; check the official link.)"
        standards_out.append({
            "code": code,
            "official_text": official_text,
            "source": row.get("source", ""),
            "requires": row.get("requires", []),
            "scope": row.get("scope", ""),
            "remaining": row.get("remaining", ""),
            "fixture": row.get("fixture", ""),
            "worksheet_html": worksheet_html,
            "key_html": key_html,
            "problems": problems_out,
        })
    template_path = HERE / "signoff_page.html"
    if not template_path.is_file():
        raise FileNotFoundError(f"Missing sign-off page template at {template_path}")
    blocked_words = sorted({
        "audit", "auto", "automated", "bot", "script", "generated", "agent",
        "claude", "codex", "gemini", "opus", "sonnet", "haiku", "gpt", "openai",
        "anthropic", "deepseek", "llama", "qwen", "mistral", "pi", "pytest",
        "runner", "gate", "harness", "pipeline", "verifier", "checker",
        "llm", "machine", "ci", "system", "self",
    })
    data = {
        "framework": framework,
        "edition": lay.edition,
        "standards": standards_out,
        "blocked_words": blocked_words,
    }
    encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    target = out_path or (lay.root / "dist" / "signoff" / f"{framework}.html")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(template_path.read_text(encoding="utf-8").replace("/*DATA*/", encoded), encoding="utf-8")
    return target


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--framework", default=DEFAULT_FRAMEWORK, help="framework ID (default: Florida Early Learning)")
    parser.add_argument("--root", type=Path, default=None, help="override repository root (for dry runs / tests)")
    parser.add_argument("--codes", nargs="+", default=None, metavar="CODE", help="limit --page to these standard codes")
    parser.add_argument("--out", type=Path, default=None, help="output HTML path for --page")
    parser.add_argument("--fix-log", type=Path, default=None, help="output path for needs_fix items (default: dist/signoff/to-fix.md)")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--page", action="store_true", help="build the offline HTML sign-off page")
    mode.add_argument("--check", type=Path, metavar="ANSWERS", help="validate answers.json without modifying files")
    mode.add_argument("--apply", type=Path, metavar="ANSWERS", help="validate and atomically apply answers.json")
    mode.add_argument("--withdraw-stale", action="store_true", help="withdraw stale human signatures from the live file")
    args = parser.parse_args(arguments)

    if args.page:
        out = write_page(
            args.framework,
            args.out,
            set(args.codes) if args.codes else None,
            root=args.root,
        )
        print(out)
        return 0

    if args.check or args.apply:
        answers_path = args.check or args.apply
        try:
            payload = load_answers(answers_path)
        except (OSError, ValueError) as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 1
        res = validate_and_apply(
            args.framework,
            payload,
            write=bool(args.apply),
            root=args.root,
            fix_log=args.fix_log,
        )
        if res["errors"]:
            for err in res["errors"]:
                print(f"REFUSED: {err}", file=sys.stderr)
            return 1
        action = "Applied" if args.apply else "Checked (no changes written)"
        print(f"{action}: {res['approved']} approved, {len(res['needs_fix'])} needs_fix, {len(res['removed_prior'])} prior removed")
        if res["fix_log"]:
            print(f"Needs-fix log: {res['fix_log']}")
        if res["before"] and res["after"]:
            print(f"Before: {res['before']}")
            print(f"After:  {res['after']}")
        return 0

    if args.withdraw_stale:
        res = withdraw_stale(args.framework, root=args.root)
        if res["errors"]:
            for err in res["errors"]:
                print(f"ERROR: {err}", file=sys.stderr)
            return 1
        if not res["withdrawn"]:
            print("No stale human signatures found.")
        else:
            print(f"Withdrew {len(res['withdrawn'])} stale human signature(s):")
            for item in res["withdrawn"]:
                print(f"  - {item['code']}/{item['problem']} ({item['reviewer']}): {item['reason']}")
        if res["after"]:
            print(f"After: {res['after']}")
        return 0

    return 2


if __name__ == "__main__":
    sys.exit(main())

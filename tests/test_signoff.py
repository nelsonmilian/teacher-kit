"""Tests for the offline human sign-off tool (tools/standard_audit/signoff.py)."""
from __future__ import annotations

import copy
import json
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
for _p in (ROOT / "src", ROOT / "tools", ROOT / "tools/standard_audit"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import discovery  # noqa: E402
import examples  # noqa: E402
import lookup  # noqa: E402
import signoff  # noqa: E402
import standards  # noqa: E402

EL = "us-fl.early-learning-math-2017"
WHO = "TEST ONLY not a person"


def _make_el_copy(tmp_path: Path, *, register: bool = True) -> tuple[Path, Path]:
    """Copy Florida Early Learning framework files into an isolated tmp_path root."""
    root = tmp_path / "repo"
    (root / "reference/standards").mkdir(parents=True)
    shutil.copytree(ROOT / "reference/standards", root / "reference/standards", dirs_exist_ok=True)
    fw_dir = root / "tools/standard_audit/frameworks"
    fw_dir.mkdir(parents=True)
    for suffix in ("manifest.json", "routes.tsv", "review.json", "attestations.json"):
        shutil.copyfile(
            ROOT / f"tools/standard_audit/frameworks/{EL}.{suffix}",
            fw_dir / f"{EL}.{suffix}",
        )
    shutil.copytree(
        ROOT / "tests/fixtures/frameworks/fl-early-learning",
        root / "tests/fixtures/frameworks/fl-early-learning",
    )
    att_path = fw_dir / f"{EL}.attestations.json"
    if register:
        data = json.loads(att_path.read_text(encoding="utf-8"))
        data["reviewers"] = [WHO]
        att_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return root, att_path


def _approval_for(info: dict, **overrides) -> dict:
    task = info["task"]
    prompt_q = task.primary_prompt()[:48]
    rubric_q = " ".join(next(iter(task.look_for.values())))[:48]
    rec = {
        "reviewer": WHO,
        "reviewer_kind": "human",
        "decision": "approved",
        "reviewed_at": "2026-12-23",
        "provenance": "Scratch unit test review, not a real signer",
        "content_hash": task.semantic_hash(),
        "requirement_hash": info["requirement_hash"],
        "verified_aspects": ["prompt_matches_action", "form_matches_prompt", "rubric_criteria"],
        "finding": [
            {"action": act, "verdict": "match", "prompt_quote": prompt_q, "rubric_quote": rubric_q}
            for act in info["actions"]
        ],
    }
    rec.update(overrides)
    return rec


def test_signoff_refuses_every_invalid_record_without_touching_file(tmp_path):
    root, att_path = _make_el_copy(tmp_path, register=True)
    tasks = signoff.live_tasks(EL, {"V.A.1", "V.A.5"}, root=root)
    one_pid, one_info = next(iter(tasks["V.A.1"].items()))
    va5_pid = next(pid for pid, info in tasks["V.A.5"].items() if len(info["actions"]) == 2)
    va5_info = tasks["V.A.5"][va5_pid]

    def expect_refused(label: str, code: str, pid: str, rec: dict, match: str):
        before = att_path.read_bytes()
        res = signoff.validate_and_apply(EL, {"framework": EL, "edition": "2017", "decisions": {code: {pid: rec}}}, write=True, root=root)
        assert res["errors"], f"{label} should have been refused"
        assert any(match.lower() in err.lower() for err in res["errors"]), (label, res["errors"])
        assert att_path.read_bytes() == before, f"{label} modified attestations file!"

    # Tool-like reviewer names
    for tool_name in ("Claude", "Pi", "Bot"):
        expect_refused(f"tool name {tool_name}", "V.A.1", one_pid, _approval_for(one_info, reviewer=tool_name), "blocked word")
    # Tool-like provenance word with guidance
    expect_refused("system provenance", "V.A.1", one_pid, _approval_for(one_info, provenance="school system office"), "system")
    # Automated kind
    expect_refused("automated kind", "V.A.1", one_pid, _approval_for(one_info, reviewer_kind="automated"), "human")
    # Missing / invalid date
    bad_date = _approval_for(one_info)
    bad_date.pop("reviewed_at")
    expect_refused("missing date", "V.A.1", one_pid, bad_date, "reviewed_at")
    # Wrong content & requirement hashes
    expect_refused("bad content_hash", "V.A.1", one_pid, _approval_for(one_info, content_hash="0" * 64), "content_hash")
    expect_refused("bad requirement_hash", "V.A.1", one_pid, _approval_for(one_info, requirement_hash="0" * 64), "requirement_hash")
    # Short / absent prompt quote
    short_q = _approval_for(one_info)
    short_q["finding"][0]["prompt_quote"] = "Too short"
    expect_refused("short prompt_quote", "V.A.1", one_pid, short_q, "12 characters")
    absent_q = _approval_for(one_info)
    absent_q["finding"][0]["prompt_quote"] = "these words do not appear in the prompt"
    expect_refused("absent prompt_quote", "V.A.1", one_pid, absent_q, "prompt_quote not found")
    # Missing / short rubric quote
    no_rq = _approval_for(one_info)
    no_rq["finding"][0].pop("rubric_quote")
    expect_refused("missing rubric_quote", "V.A.1", one_pid, no_rq, "rubric_quote")
    short_rq = _approval_for(one_info)
    short_rq["finding"][0]["rubric_quote"] = "short"
    expect_refused("short rubric_quote", "V.A.1", one_pid, short_rq, "12 characters")
    # Missing rubric tick
    no_tick = _approval_for(one_info)
    no_tick["verified_aspects"].remove("rubric_criteria")
    expect_refused("missing rubric_criteria", "V.A.1", one_pid, no_tick, "rubric_criteria")
    # Wrong action
    wrong_act = _approval_for(one_info)
    wrong_act["finding"][0]["action"] = "wrong action"
    expect_refused("wrong action", "V.A.1", one_pid, wrong_act, "does not match")
    # Missing second action on multi-action V.A.5 problem
    one_of_two = _approval_for(va5_info)
    one_of_two["finding"] = one_of_two["finding"][:1]
    expect_refused("multi-action incomplete", "V.A.5", va5_pid, one_of_two, "missing finding")
    # decision='rejected' must never be written to live file
    expect_refused("rejected refused", "V.A.1", one_pid, _approval_for(one_info, decision="rejected"), "needs_fix")

    # Unregistered reviewer (never auto-registered)
    root2, att2 = _make_el_copy(tmp_path / "unreg", register=False)
    tasks2 = signoff.live_tasks(EL, {"V.A.1"}, root=root2)
    pid2, info2 = next(iter(tasks2["V.A.1"].items()))
    before2 = att2.read_bytes()
    res2 = signoff.validate_and_apply(EL, {"decisions": {"V.A.1": {pid2: _approval_for(info2)}}}, write=True, root=root2)
    assert res2["errors"] and "not listed" in res2["errors"][0]
    assert att2.read_bytes() == before2


def test_signoff_all_or_nothing_check_apply_needs_fix_and_withdraw_stale(tmp_path):
    root, att_path = _make_el_copy(tmp_path, register=True)
    tasks = signoff.live_tasks(EL, {"V.A.1"}, root=root)
    va1 = {pid: _approval_for(info) for pid, info in tasks["V.A.1"].items()}
    before_bytes = att_path.read_bytes()

    # All-or-nothing: 3 valid + 1 invalid leaves file untouched and writes no dist/signoff/to-fix.md
    mixed = copy.deepcopy(va1)
    bad_pid = next(iter(mixed))
    mixed[bad_pid]["finding"][0]["prompt_quote"] = "not in the prompt anywhere at all"
    res_bad = signoff.validate_and_apply(
        EL,
        {"decisions": {"V.A.1": mixed, "V.A.2": {"say-one-to-ten": {"decision": "needs_fix", "reason": "Check the cue wording"}}}},
        write=True,
        root=root,
    )
    assert res_bad["errors"] and att_path.read_bytes() == before_bytes
    assert not (root / "dist/signoff/to-fix.md").exists()

    # --check validates without modifying file
    res_check = signoff.validate_and_apply(EL, {"decisions": {"V.A.1": va1}}, write=False, root=root)
    assert not res_check["errors"] and res_check["approved"] == len(va1)
    assert att_path.read_bytes() == before_bytes

    # --apply signs V.A.1: human_reviewed 0 -> 1, pending_human_review 23 -> 22
    res_apply = signoff.validate_and_apply(EL, {"decisions": {"V.A.1": va1}}, write=True, root=root)
    assert not res_apply["errors"]
    assert res_apply["before"]["human_reviewed"] == 0 and res_apply["before"]["pending_human_review"] == 23
    assert res_apply["after"]["human_reviewed"] == 1 and res_apply["after"]["pending_human_review"] == 22

    # needs_fix removes prior approval, writes to dist/signoff/to-fix.md, never writes rejected, keeps audit green
    fix_pid = next(iter(va1))
    res_fix = signoff.validate_and_apply(
        EL,
        {"decisions": {"V.A.1": {fix_pid: {"decision": "needs_fix", "reviewer": WHO, "reviewed_at": "2026-12-23", "reason": "Picture needs clearer spacing"}}}},
        write=True,
        root=root,
    )
    assert not res_fix["errors"] and len(res_fix["needs_fix"]) == 1 and res_fix["removed_prior"] == [("V.A.1", fix_pid)]
    assert res_fix["after"]["human_reviewed"] == 0 and res_fix["after"]["pending_human_review"] == 23
    fix_log = root / "dist/signoff/to-fix.md"
    assert fix_log.is_file() and fix_pid in fix_log.read_text(encoding="utf-8")
    stored = json.loads(att_path.read_text(encoding="utf-8"))
    assert "rejected" not in json.dumps(stored) and "needs_fix" not in json.dumps(stored)

    # Re-apply V.A.1, then edit one hint -> audit stops with stale_review -> --withdraw-stale restores green
    assert not signoff.validate_and_apply(EL, {"decisions": {"V.A.1": va1}}, write=True, root=root)["errors"]
    pack_path = root / "tests/fixtures/frameworks/fl-early-learning/V.A.1.toml"
    pack_src = pack_path.read_text(encoding="utf-8")
    mutated = pack_src.replace("Look at the whole group at once.", "Look at the whole group.", 1)
    assert mutated != pack_src
    pack_path.write_text(mutated, encoding="utf-8")
    examples._reports.clear()
    with pytest.raises(ValueError, match="stale_review"):
        standards.checked_index(framework=EL, root=root)

    w = signoff.withdraw_stale(EL, root=root)
    assert not w["errors"] and len(w["withdrawn"]) == 1 and w["withdrawn"][0]["problem"] == "glance-dots"
    assert w["after"]["human_reviewed"] == 0 and w["after"]["stale_reviews"] == 0
    assert set(json.loads(att_path.read_text(encoding="utf-8"))["decisions"]["V.A.1"]) == set(va1) - {"glance-dots"}
    assert standards.checked_index(framework=EL, root=root)


@pytest.mark.browser
def test_signoff_page_renders_requires_ticks_and_quotes_and_exports_answers(tmp_path):
    from test_pages_in_browser import open_page

    root, att_path = _make_el_copy(tmp_path, register=True)
    page_path = signoff.write_page(EL, tmp_path / "signoff.html", {"V.A.1", "V.A.5"}, root=root)
    # Probe verifies: no pre-ticked boxes, no pre-filled quotes, no "approve all", iframe rendered,
    # premature Approve blocked, filling V.A.1 + marking one V.A.5 needs_fix exports valid answers.json.
    tasks = signoff.live_tasks(EL, {"V.A.1", "V.A.5"}, root=root)
    va1_quotes = {
        pid: {
            "prompt": info["task"].primary_prompt()[:32],
            "rubric": " ".join(next(iter(info["task"].look_for.values())))[:32],
        }
        for pid, info in tasks["V.A.1"].items()
    }
    va5_pid = next(iter(tasks["V.A.5"]))
    probe = f"""<script>
    (() => {{
      const setRes = (k, v) => document.documentElement.setAttribute("data-kit-" + k, v ? "yes" : "no");
      const allBtns = [...document.querySelectorAll("button")].map(b => b.textContent.toLowerCase());
      setRes("no_approve_all", !allBtns.some(t => t.includes("approve all")));
      setRes("unticked", [...document.querySelectorAll("input[type=checkbox]")].every(c => !c.checked));
      setRes("unquoted", [...document.querySelectorAll("input[data-quote]")].every(i => !i.value));
      setRes("iframe_srcdoc", !!document.querySelector("iframe.sheet-frame")?.srcdoc?.includes("<svg") || !!document.querySelector("iframe.sheet-frame")?.srcdoc?.includes("kit-sheet"));
      // Premature approve must be blocked
      const firstCard = document.querySelector("article.problem");
      firstCard.querySelector("button[data-role=approve]").click();
      setRes("premature_blocked", firstCard.querySelector("[data-role=feedback]")?.textContent?.includes("Enter your registered reviewer name"));
      // Fill signer details
      const setVal = (id, v) => {{ const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input")); }};
      setVal("signerName", {json.dumps(WHO)});
      setVal("signerDate", "2026-12-23");
      setVal("signerProv", "Browser test reading session, not a real signer");
      // Approve all V.A.1 problems
      const quotes = {json.dumps(va1_quotes)};
      for (const [pid, q] of Object.entries(quotes)) {{
        const card = document.querySelector(`article.problem[data-problem="${{pid}}"]`);
        for (const cb of card.querySelectorAll("input[type=checkbox]")) {{ cb.checked = true; cb.dispatchEvent(new Event("change")); }}
        for (const pq of card.querySelectorAll("input[data-quote=prompt]")) {{ pq.value = q.prompt; pq.dispatchEvent(new Event("input")); }}
        for (const rq of card.querySelectorAll("input[data-quote=rubric]")) {{ rq.value = q.rubric; rq.dispatchEvent(new Event("input")); }}
        card.querySelector("button[data-role=approve]").click();
      }}
      // Switch to V.A.5 and mark one problem needs_fix
      document.querySelector("#stdList button[data-code='V.A.5']").click();
      const va5Card = document.querySelector('article.problem[data-problem=' + JSON.stringify({json.dumps(va5_pid)}) + ']');
      const fr = va5Card.querySelector("textarea[data-role=fix-reason]");
      fr.value = "Clarify the adult prompt for ten frame"; fr.dispatchEvent(new Event("input"));
      va5Card.querySelector("button[data-role=needs-fix]").click();
      const exported = window.__kitSignoffExport();
      setRes("exported_ok", Object.keys(exported.decisions["V.A.1"] || {{}}).length === {len(va1_quotes)} && exported.decisions["V.A.5"]?.[{json.dumps(va5_pid)}]?.decision === "needs_fix");
      const holder = document.createElement("script");
      holder.type = "application/json"; holder.id = "kit-exported-json";
      holder.textContent = JSON.stringify(exported);
      document.body.append(holder);
    }})();
    </script>"""
    page_path.write_text(page_path.read_text(encoding="utf-8") + probe, encoding="utf-8")
    attrs, errors, dom = open_page(page_path.as_uri())
    assert not errors, errors
    expected = dict.fromkeys(("no_approve_all", "unticked", "unquoted", "iframe_srcdoc", "premature_blocked", "exported_ok"), "yes")
    assert attrs == expected, attrs

    import re, html
    m = re.search(r'<script type="application/json" id="kit-exported-json">(.*?)</script>', dom, re.S)
    assert m, "missing exported payload"
    payload = json.loads(html.unescape(m.group(1)))
    res = signoff.validate_and_apply(EL, payload, write=True, root=root)
    assert not res["errors"], res["errors"]
    assert res["after"]["human_reviewed"] == 1 and res["after"]["pending_human_review"] == 22
    assert (root / "dist/signoff/to-fix.md").is_file()
    assert va5_pid in (root / "dist/signoff/to-fix.md").read_text(encoding="utf-8")

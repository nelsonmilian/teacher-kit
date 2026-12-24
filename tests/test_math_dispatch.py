"""The isolated worker can propose drafts. Its output has no authority over the audit."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025")

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import contract
import dispatch
import standards
sys.path.pop(0)

PARENT = "MA.8.AR.2"
ONE, TWO = PARENT+".1", PARENT+".2"
CATALOG = dict(standard_pages={PARENT: 1}, benchmarks=[
    dict(code=ONE, standard=PARENT, page=1), dict(code=TWO, standard=PARENT, page=2)])
TEXT = f"""{PARENT} Title
{ONE}
Choose one of two representations.
Benchmark Clarifications:
Clarification 1: Include fractions.
\f{TWO} Give both representations.
\f"""
DRAFT = dict(code=ONE, requires=[["symbols", "graph"]], scope="Rational values.",
             clarifications=["Include fractions."], gap="Check how the sign is displayed.")
ANSWER = json.dumps(DRAFT)+"\n"+json.dumps(dict(DRAFT, code=TWO, requires=[["symbols"],["graph"]],
                                               clarifications=[]))


def assignment():
    return dispatch.action_jobs(dispatch.excerpts(TEXT, CATALOG))[0]


@pytest.fixture(autouse=True)
def four_reviewed_standards(tmp_path_factory, monkeypatch):
    """These tests need standards that wait. Keep the four reviewed first, whatever the index holds now."""
    first = ("MA.6.AR.2.", "MA.7.AR.2.", "MA.8.AR.2.", "MA.912.AR.2.")
    fl_fw = standards.lookup.FLORIDA
    full = json.loads(standards.framework_review_path(fl_fw).read_text(encoding="utf-8"))
    subset = {c: e for c, e in full.items() if c.startswith(first)}
    rev_file = tmp_path_factory.mktemp("fl_review") / "fl.review.json"
    rev_file.write_text(json.dumps(subset), encoding="utf-8")
    orig_path = standards.framework_review_path
    monkeypatch.setattr(
        standards,
        "framework_review_path",
        lambda fw, *a, **kw: rev_file if fw == fl_fw else orig_path(fw, *a, **kw),
    )


def test_official_sections_require_exact_codes_pages_and_clarification_numbers(tmp_path):
    parts = dispatch.excerpts(TEXT, CATALOG)
    assert list(parts) == [ONE, TWO]
    assert parts[ONE]["count"] == 1 and parts[TWO]["page"] == 2
    assert "both representations" not in parts[ONE]["source"]
    for bad in (TEXT.replace(TWO, ONE), TEXT.replace("1:", "2:"), TEXT.replace("\f", "", 1),
                TEXT.replace("Clarification 1:", ""), TEXT.replace(ONE, ONE+" extra\n"+ONE)):
        with pytest.raises(ValueError):
            dispatch.excerpts(bad, CATALOG)
    fake = tmp_path/"standards.pdf"
    fake.write_bytes(b"another edition")
    with pytest.raises(ValueError, match="SHA-256"):
        dispatch.read_source(fake)


def test_worker_cannot_drop_a_clarification_add_a_status_or_supply_our_own_answer():
    job = assignment()
    out = job.parse(ANSWER)
    assert out[0]["requires"] == [["symbols", "graph"]]
    assert out[1]["requires"] == [["symbols"], ["graph"]]
    assert out[0]["gap"] not in job.prompt
    for edit in (dict(clarifications=[]), dict(reviewed=True), dict(links=["exact ray"]),
                 dict(code=TWO), dict(requires=["symbols"]), dict(requires=[[]]),
                 dict(requires=[["", "graph"]]), dict(requires=[["symbols|graph"]]), dict(gap=3),
                 dict(scope=" ")):
        with pytest.raises(ValueError):
            job.parse(json.dumps(dict(DRAFT, **edit))+"\n"+ANSWER.splitlines()[1])
    for invalid in ("", "[]", "null", ANSWER.splitlines()[0], ANSWER+"\n"+ANSWER,
                    ANSWER.replace('"code":', '"code":"imposter","code":',1), "Comment\n"+ANSWER):
        with pytest.raises(ValueError):
            job.parse(invalid)


def test_pi_is_opt_in_and_keeps_only_the_visible_reply(tmp_path, monkeypatch):
    job = assignment()
    event = dict(type="message_end", message={"role":"assistant", "stopReason":"stop",
        "content":[{"type":"thinking","thinking":"discard"}, {"type":"text","text":ANSWER}],
        "model":"test", "usage":{"input":41,"output":19,"cost":{"total":0.002}}})
    called = []

    def run(cmd, **kw):
        assert {"--no-mcp","--no-tools","--no-session","--no-extensions","--no-context-files",
                "--no-skills","--offline","--no-approve","--no-prompt-templates"} <= set(cmd)
        assert Path(kw["cwd"]) != HERE and not list(Path(kw["cwd"]).iterdir())
        assert kw["timeout"] > 0 and cmd[-1] == job.prompt
        assert kw["stdin"] == subprocess.DEVNULL, "Pi waits on an inherited pipe that never closes"
        called.append(True)
        return dispatch.subprocess.CompletedProcess(cmd,0,stdout=json.dumps(event),stderr="")

    monkeypatch.setattr(dispatch.subprocess,"run",run)
    result = dispatch.invoke(job)
    assert called and result["text"] == ANSWER and result["model"] == "test"
    assert "discard" not in json.dumps(result)
    event["message"]["stopReason"] = "length"
    with pytest.raises(ValueError):
        dispatch.invoke(job)


def test_preserve_misses_retry_only_explicitly_and_recheck_current_jobs(tmp_path):
    job = assignment()
    responses = iter(["bad format",ANSWER])
    calls = []

    def worker(j):
        calls.append(j.key)
        return {"text":next(responses),"model":"test"}

    assert not dispatch.select([job], tmp_path, limit=0)
    assert not calls
    dispatch.execute([job], tmp_path, worker=worker)
    first = list(tmp_path.rglob("*.json"))
    assert len(first) == 1
    saved = first[0].read_bytes()
    assert not dispatch.select([job], tmp_path, limit=1)
    assert dispatch.history(job,tmp_path)[-1]["error"]
    dispatch.execute(dispatch.select([job], tmp_path, limit=1, retry=True), tmp_path, worker=worker)
    assert len(calls)==2 and not dispatch.select([job], tmp_path, limit=1, retry=True)
    assert first[0].read_bytes() == saved
    attempts = dispatch.history(job,tmp_path)
    assert len(attempts)==2 and attempts[-1]["rows"] == job.parse(ANSWER)
    revised = dispatch.action_jobs(dispatch.excerpts(TEXT.replace("fractions", "whole numbers"), CATALOG))[0]
    assert revised.fingerprint != job.fingerprint
    assert dispatch.select([revised],tmp_path,limit=1) == [revised]
    path = next(p for p in tmp_path.rglob("*.json") if p!=first[0])
    raw = json.loads(path.read_text())
    raw.update(text='{}', rows=job.parse(ANSWER))
    path.write_text(json.dumps(raw))
    assert dispatch.history(job,tmp_path)[-1]["error"]


def test_queue_owns_whole_parents_and_never_auto_reviews(tmp_path):
    data = standards.build()
    before = json.dumps(data)
    parts = {row["code"]:dict(code=row["code"],page=1,count=0,source=row["summary"])
             for row in data["rows"]}
    jobs = dispatch.action_jobs(parts)
    assert len(jobs) == data["parents"] == 144
    assert sum(len(j.items) for j in jobs) == data["benchmarks"] == 635
    pending = dispatch.pending(data, jobs)
    assert sum(len(j.items) for j in pending) == sum(not r.get("requires") for r in data["rows"])
    assert len({j.key for j in pending}) == len(pending)
    assert dispatch.pending(data,jobs,parents=[PARENT]) == []
    assert [j.key for j in dispatch.pending(data,jobs,parents=[PARENT],include_reviewed=True)] == [PARENT]
    for kw in [dict(parents=["MA.unknown"]),dict(capability="not.a.capability")]:
        with pytest.raises(ValueError):
            dispatch.pending(data,jobs,**kw)
    targets=dispatch.pending(data,jobs,capability="multiply")
    assert {j.key for j in targets} == {r["standard"] for r in data["rows"]
        if not r.get("requires") and "multiply" in r["plan"]["needs"]}
    assert json.dumps(data) == before


def reply(job, **extra):
    """A well-formed reply for any job, as the worker returns it."""
    lines = [json.dumps(dict(code=i["code"], requires=[["act"]], scope="Scope.",
                             clarifications=["Note."]*i["count"], gap="Check.")) for i in job.items]
    return dict(text="\n".join(lines), model="test", **extra)


def test_a_lock_left_by_a_runner_that_died_is_taken_over_and_a_live_one_is_kept(tmp_path):
    job = assignment()
    lock = dispatch.folder(job, tmp_path)/"running"
    lock.parent.mkdir(parents=True)
    lock.write_text(json.dumps(dict(pid=os.getpid())))
    assert dispatch.execute([job], tmp_path, worker=reply) == {PARENT: "busy"}
    assert lock.exists() and not dispatch.history(job, tmp_path)
    gone = subprocess.Popen([sys.executable, "-c", "pass"])
    gone.wait()
    lock.write_text(json.dumps(dict(pid=gone.pid)))
    assert dispatch.execute([job], tmp_path, worker=reply) == {PARENT: "draft"}
    assert not lock.exists()
    for owner in (10**30, [1], "7"):
        revised = dispatch.action_jobs(dispatch.excerpts(TEXT.replace("fractions", f"case {owner}"), CATALOG))[0]
        lock = dispatch.folder(revised, tmp_path)/"running"
        lock.parent.mkdir(parents=True)
        lock.write_text(json.dumps(dict(pid=owner) if owner != [1] else owner))
        old = time.time()-dispatch.STALE-1
        os.utime(lock, (old, old))
        assert dispatch.execute([revised], tmp_path, worker=reply) == {PARENT: "draft"}
    lock.write_text(json.dumps(dict(pid=10**30)))
    assert dispatch.execute([revised], tmp_path, worker=reply, ) == {PARENT: "already checked"}


def test_a_lock_with_no_owner_blocks_only_while_a_call_could_still_be_running(tmp_path):
    job = assignment()
    lock = dispatch.folder(job, tmp_path)/"running"
    lock.parent.mkdir(parents=True)
    lock.touch()
    assert dispatch.execute([job], tmp_path, worker=reply) == {PARENT: "busy"}
    old = time.time()-dispatch.STALE-1
    os.utime(lock, (old, old))
    assert dispatch.execute([job], tmp_path, worker=reply) == {PARENT: "draft"}
    assert not lock.exists()
    seen = []

    def watch(j):
        seen.append(json.loads(lock.read_text())["pid"])
        return reply(j)

    revised = dispatch.action_jobs(dispatch.excerpts(TEXT.replace("fractions", "decimals"), CATALOG))[0]
    lock = dispatch.folder(revised, tmp_path)/"running"
    dispatch.execute([revised], tmp_path, worker=watch)
    assert seen == [os.getpid()]


def queue():
    """Every standard in the catalog, with the summaries standing in for Florida's text."""
    data = standards.build()
    pages = {b["code"]:b["page"] for b in standards.florida()["benchmarks"]}
    parts = {row["code"]:dict(code=row["code"],page=pages[row["code"]],count=0,source=row["summary"])
             for row in data["rows"]}
    return data, parts, dispatch.pending(data, dispatch.action_jobs(parts))


def test_a_run_stops_at_its_spending_limit_and_when_pi_stops_answering(tmp_path):
    jobs = queue()[2]
    paid = lambda j: reply(j, cost=0.01)
    out = dispatch.run(jobs[:10], tmp_path, limit=10, parallel=2, max_cost=0.03, worker=paid)
    assert out["stopped"] == "cost" and len(out["results"]) == 4 and round(out["spent"], 2) == 0.04

    def down(j):
        raise ValueError("Pi exited with status 1.")

    out = dispatch.run(jobs[10:20], tmp_path, limit=10, parallel=2, max_cost=1, worker=down)
    assert out["stopped"] == "no reply" and len(out["results"]) == 2
    garbled = lambda j: dict(text="not the format", model="test", cost=0.01)
    out = dispatch.run(jobs[20:26], tmp_path, limit=6, parallel=2, max_cost=1, worker=garbled)
    assert out["stopped"] is None and len(out["results"]) == 6
    out = dispatch.run(jobs[:10], tmp_path, limit=10, parallel=2, max_cost=1, worker=paid)
    assert out["stopped"] is None and len(out["results"]) == 6
    assert dispatch.run(jobs[:10], tmp_path, limit=10, parallel=2, max_cost=1, worker=paid)["results"] == {}


def test_the_count_is_made_from_the_saved_replies_and_a_control_compares_reviewed_standards(tmp_path, monkeypatch):
    data, parts, waiting = queue()
    jobs = dispatch.action_jobs(parts)
    assert dispatch.summary(data, jobs, tmp_path) == dict(
        standards=144, benchmarks=635, waiting=140, drafted=0, failed=0, unsent=144, earlier=0, twice=0,
        replies=0, cost=0, same=0, control=0)
    dispatch.execute(waiting[:3], tmp_path, worker=lambda j: reply(j, cost=0.002))
    dispatch.execute(waiting[3:4], tmp_path, worker=lambda j: dict(text="", model="test", cost=0.001))
    reviewed = dispatch.pending(data, jobs, parents=[PARENT], include_reviewed=True)
    dispatch.execute(reviewed, tmp_path, worker=reply)
    count = dispatch.summary(data, jobs, tmp_path)
    assert (count["drafted"], count["failed"], count["unsent"], count["replies"]) == (4, 1, 139, 5)
    assert round(count["cost"], 3) == 0.007
    # The reply names one action for each benchmark. Only MA.8.AR.2.3 was reviewed as one action.
    assert (count["same"], count["control"]) == (1, 3)
    # A new wording of the assignment starts its own count. The earlier replies are kept and named.
    monkeypatch.setattr(dispatch, "ACTIONS", dispatch.ACTIONS+"\nName each product once.")
    count = dispatch.summary(data, dispatch.action_jobs(parts), tmp_path)
    assert (count["drafted"], count["failed"], count["unsent"], count["earlier"], count["replies"]) == (0, 0, 144, 4, 0)


def test_the_command_reports_without_sending_and_sends_only_on_request(tmp_path, monkeypatch, capsys):
    data, parts, waiting = queue()
    sent = []

    def pi(job, model=None):
        sent.append((job.key, model))
        return reply(job, cost=0.002)

    monkeypatch.setattr(dispatch, "read_source", lambda pdf: parts)
    monkeypatch.setattr(dispatch, "invoke", pi)
    root = ["--root", str(tmp_path)]
    assert dispatch.main(root) == 0
    assert not sent and "Not sent 144" in capsys.readouterr().out
    assert dispatch.main([*root, "--run", "--limit", "3", "--parallel", "1", "--model", "small"]) == 0
    assert sent == [(j.key, "small") for j in waiting[:3]]
    assert "Drafted 3" in capsys.readouterr().out
    assert dispatch.main([*root, "--run", "--parents", PARENT]) == 0 and len(sent) == 3
    assert dispatch.main([*root, "--run", "--parents", PARENT, "--include-reviewed"]) == 0
    assert sent[-1] == (PARENT, None) and len(sent) == 4
    assert "1 of 3" in capsys.readouterr().out
    for bad in (["--limit", "0"], ["--parallel", "0"], ["--max-cost", "-1"], ["--retry"], ["--parents", "MA.none"]):
        with pytest.raises(SystemExit):
            dispatch.main([*root, "--run", *bad] if bad != ["--retry"] else [*root, *bad])
    assert len(sent) == 4


def test_a_missing_or_different_edition_is_refused_before_anything_is_sent(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(dispatch, "invoke", lambda *a, **k: pytest.fail("Nothing may be sent"))
    root = ["--root", str(tmp_path)]
    assert dispatch.main([*root, "--run"]) == 2
    assert "--fetch" in capsys.readouterr().err
    body = b"another edition"
    monkeypatch.setattr(dispatch, "download", lambda url: body)
    assert dispatch.main([*root, "--fetch"]) == 2
    assert "SHA-256" in capsys.readouterr().err and not list(tmp_path.iterdir())
    monkeypatch.setattr(dispatch, "PDF_HASH", hashlib.sha256(body).hexdigest())
    monkeypatch.setattr(dispatch, "read_source", lambda pdf: queue()[1])
    assert dispatch.main([*root, "--fetch"]) == 0
    assert (tmp_path/"standards.pdf").read_bytes() == body
    monkeypatch.setattr(dispatch, "download", lambda url: pytest.fail("The pinned copy is already here"))
    assert dispatch.main([*root, "--fetch"]) == 0
    monkeypatch.undo()
    monkeypatch.setattr(dispatch, "PDF_HASH", hashlib.sha256(body).hexdigest())
    monkeypatch.setattr(dispatch.shutil, "which", lambda name: None)
    with pytest.raises(ValueError, match="Poppler"):
        dispatch.read_source(tmp_path/"standards.pdf")


def test_a_pasted_draft_is_refused_until_a_reviewer_rewrites_what_remains(tmp_path, monkeypatch):
    job = queue()[2][0]
    scope = 'Uses "quotes", a \\ backslash and x² ≤ 9.'

    def worker(j):
        rows = [dict(json.loads(line), requires=[["symbols", "graph"], ["solve"]], scope=scope)
                for line in reply(j)["text"].splitlines()]
        return dict(text="\n".join(json.dumps(r) for r in rows), model="test")

    dispatch.execute([job], tmp_path, worker=worker)
    text = dispatch.entries(job, dispatch.history(job, tmp_path)[-1]["rows"])
    pasted = json.loads(text)
    assert pasted.keys() == {item["code"] for item in job.items}
    for item in job.items:
        one = pasted[item["code"]]
        assert one["evidence_kind"] == "planning"
        assert one["requires"] == ["symbols|graph", "solve"]
        assert one["scope"] == scope and one["remaining"] == contract.DRAFT_PREFIX+"Check."
        assert one["bound"] == [] and one["examples"] == {} and one["rubric"] == {}
    fl_fw = standards.lookup.FLORIDA
    rev_file = standards.framework_review_path(fl_fw)
    base = json.loads(rev_file.read_text(encoding="utf-8"))
    rev_file.write_text(json.dumps({**base, **pasted}), encoding="utf-8")
    with pytest.raises(ValueError, match="non-draft remaining"):
        standards.build()
    assert len(pasted) > 1
    rev_file.write_text(json.dumps({**base, "MA.0.BAD.99": next(iter(pasted.values()))}), encoding="utf-8")
    with pytest.raises(ValueError, match="unknown code"):
        standards.build()
    checked = {code: dict(one, remaining="Check the model and its units.") for code, one in pasted.items()}
    rev_file.write_text(json.dumps({**base, **checked}), encoding="utf-8")
    built = standards.build()
    assert sum(bool(r.get("requires")) for r in built["rows"]) == 17+len(job.items)
    assert built["reviewed"] == 14


def test_the_review_sets_each_draft_beside_floridas_text_and_marks_readings_that_differ(tmp_path, monkeypatch, capsys):
    data = standards.build()
    hostile = TEXT.replace("Choose one of two representations.", "Choose one </script><b>of two.")
    job = dispatch.action_jobs(dispatch.excerpts(hostile, CATALOG))[0]
    assert dispatch.review(data, [job], tmp_path)[0]["draft"] is None
    dispatch.execute([job], tmp_path, worker=lambda j: dict(text=ANSWER, model="test"))
    first, second = dispatch.review(data, [job], tmp_path)
    assert (first["code"], second["code"], first["standard"]) == (ONE, TWO, PARENT)
    assert first["text"].startswith("Choose one </script><b>of two.") and first["count"] == 1
    assert first["draft"]["requires"] == [["symbols", "graph"]]
    assert first["reviewed"] == [["solve"], ["distinguish one, all or none"]]
    assert first["other"] is None and not first["differs"] and first["source"].endswith("#page=1")

    # A second reading is one more reply to the same wording, asked for by name.
    again = ANSWER.replace('[["symbols", "graph"]]', '[["symbols"], ["graph"]]', 1)
    replies = iter(["", again])
    ask = lambda j: dict(text=next(replies), model="test")
    assert not dispatch.select([job], tmp_path, limit=1) and not dispatch.select([job], tmp_path, limit=1, retry=True)
    assert dispatch.select([job], tmp_path, limit=1, second=True) == [job]
    out = dispatch.run([job], tmp_path, limit=1, max_cost=1, second=True, worker=ask)
    assert out["results"][PARENT].startswith("Missing")
    # An empty second reply leaves the first draft in place and the standard still waits for a second.
    assert dispatch.review(data, [job], tmp_path)[0]["draft"]["requires"] == [["symbols", "graph"]]
    assert dispatch.summary(data, [job], tmp_path)["drafted"] == 1
    assert dispatch.run([job], tmp_path, limit=1, max_cost=1, second=True, worker=ask)["results"] == {PARENT: "draft"}
    assert not dispatch.select([job], tmp_path, limit=1, second=True)
    first, second = dispatch.review(data, [job], tmp_path)
    assert first["draft"]["requires"] == [["symbols"], ["graph"]]
    assert first["other"]["requires"] == [["symbols", "graph"]] and first["differs"]
    assert second["other"] and not second["differs"]
    assert dispatch.summary(data, [job], tmp_path)["twice"] == 1
    with monkeypatch.context() as patch:
        patch.setattr(dispatch, "ACTIONS", dispatch.ACTIONS+"\nName each product once.")
        revised = dispatch.action_jobs(dispatch.excerpts(hostile, CATALOG))[0]
        assert revised.fingerprint != job.fingerprint
        assert dispatch.review(data, [revised], tmp_path)[0] | dict(draft=None, other=None) == \
            dispatch.review(data, [revised], tmp_path)[0]

    monkeypatch.setattr(dispatch, "read_source", lambda pdf: dispatch.excerpts(hostile, CATALOG))
    root = ["--root", str(tmp_path)]
    assert dispatch.main([*root, "--review"]) == 0
    assert ONE not in (tmp_path/"review.html").read_text()
    assert dispatch.main([*root, "--review", "--include-reviewed"]) == 0
    page = (tmp_path/"review.html").read_text()
    assert "review.html" in capsys.readouterr().out
    assert ONE in page and "of two." in page and "Check how the sign is displayed." in page
    assert contract.DRAFT_PREFIX in page and "</script><b>" not in page
    assert "<script src" not in page and "<link" not in page

    # The same review as plain text, for a reviewer that reads text better than a page.
    capsys.readouterr()
    assert dispatch.main([*root, "--sheet", "--include-reviewed"]) == 0
    one, two = capsys.readouterr().out.strip().split("\n\n")
    assert one.splitlines()[0] == f"{ONE}  PDF page 1" and two.splitlines()[0] == f"{TWO}  PDF page 2"
    assert "Florida: Choose one </script><b>of two. Benchmark Clarifications: Clarification 1: Include fractions." in one
    assert "Draft: symbols ; graph" in one and "Another reading: symbols | graph" in one
    assert "Within: Rational values." in one and "Risk: Check how the sign is displayed." in one
    assert "In the index: solve ; distinguish one, all or none" in one
    assert "Draft: symbols ; graph" in two and "Another reading" not in two
    assert dispatch.main([*root, "--sheet"]) == 0 and not capsys.readouterr().out.strip()

    assert dispatch.main([*root, "--entries", PARENT]) == 0
    printed = json.loads(capsys.readouterr().out)
    assert printed.keys() == {ONE, TWO} and printed[ONE]["requires"] == ["symbols", "graph"]
    assert dispatch.main([*root, "--entries", "MA.7.AR.2"]) == 2
    assert "no draft" in capsys.readouterr().err
    for bad in (["--second"], ["--run", "--second", "--retry"]):
        with pytest.raises(SystemExit):
            dispatch.main([*root, *bad])


@pytest.mark.browser
def test_the_review_page_opens_searches_and_filters_in_a_browser(tmp_path, monkeypatch):
    from test_pages_in_browser import open_page

    data = standards.build()
    job = assignment()
    dispatch.execute([job], tmp_path, worker=lambda j: dict(text=ANSWER, model="test"))
    again = ANSWER.replace('[["symbols", "graph"]]', '[["symbols"], ["graph"]]', 1)
    dispatch.run([job], tmp_path, limit=1, max_cost=1, second=True, worker=lambda j: dict(text=again, model="test"))
    page = dispatch.write_review(data, [job], [job], tmp_path)
    test = """<script>
    (() => {
      const get = id => document.getElementById(id);
      const text = id => get(id).textContent;
      const check = (what, ok) => document.documentElement.setAttribute("data-kit-"+what, ok ? "yes" : "no");
      const set = (id, value, event="input") => {get(id).value=value; get(id).dispatchEvent(new Event(event))};
      check("counts", text("nParents")==="1" && text("nDraft")==="2" && text("nDiffer")==="1" &&
        text("nControl")==="1 of 2" && text("nTwice").startsWith("Of 2 read twice"));
      check("closed", !document.querySelector(".bench"));
      document.querySelector("summary").click();
      setTimeout(()=>{
        const shown = text("list");
        check("opened", document.querySelectorAll(".bench").length===2 &&
          shown.includes("Choose one of two representations.") && shown.includes("Include fractions.") &&
          shown.includes("Another reading") && shown.includes("Reviewed requirement"));
        check("entries", document.querySelector("pre").textContent.includes('"symbols"') && document.querySelector("pre").textContent.includes('"graph"') && document.querySelector("pre").textContent.includes('"evidence_kind": "planning"'));
        check("link", document.querySelector(".bench a").href.endsWith("#page=1"));
        set("query", "no such words");
        check("empty", text("nParents")==="0" && shown !== text("list") && text("list").includes("No standard matches"));
        set("query", "fractions");
        check("search", text("nParents")==="1" && document.querySelectorAll(".bench").length===2);
        set("query", ""); set("show", "none", "change");
        check("none", text("nParents")==="0");
        set("show", "differs", "change");
        check("differs", text("nParents")==="1" && !document.querySelector(".bench"));
        get("open").click();
        check("all", document.querySelectorAll(".bench").length===2 && text("open")==="Close all");
        check("width", document.documentElement.scrollWidth<=innerWidth);
      },50);
    })();
    </script>"""
    page.write_text(page.read_text()+test)
    results, errors, _ = open_page(page.as_uri())
    assert not errors, errors
    assert results == dict.fromkeys(
        "counts closed opened entries link empty search none differs all width".split(), "yes")

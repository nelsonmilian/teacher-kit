"""The isolated worker can propose drafts. Its output has no authority over the audit."""
import json
from pathlib import Path
import sys

import pytest

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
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
                 dict(requires=[["", "graph"]]), dict(gap=3), dict(scope=" ")):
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
    assert sum(len(j.items) for j in pending) == data["unreviewed"]
    assert len({j.key for j in pending}) == len(pending)
    assert dispatch.pending(data,jobs,parents=[PARENT]) == []
    assert [j.key for j in dispatch.pending(data,jobs,parents=[PARENT],include_reviewed=True)] == [PARENT]
    for kw in [dict(parents=["MA.unknown"]),dict(capability="not.a.capability")]:
        with pytest.raises(ValueError):
            dispatch.pending(data,jobs,**kw)
    targets=dispatch.pending(data,jobs,capability="multiply")
    assert {j.key for j in targets} == {r["standard"] for r in data["rows"]
        if not r["reviewed"] and "multiply" in r["plan"]["needs"]}
    assert json.dumps(data) == before

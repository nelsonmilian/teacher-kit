"""Offline checks for the standard audit. No downloads, model or previous report required."""
import json
import subprocess
import sys
from fractions import Fraction as Q
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import audit
import corpus
import order_components
import evalset
from families import evaluate, family
import lessons
import pack
import prove
import replay
import report as summary
import stories
import structure
sys.path.pop(0)


def test_written_prompts_have_checked_lessons_and_review_controls():
    keys = json.loads(stories.KEYS.read_text())
    rows = [
        {"id": key, "review": True} if spec is None else
        {"id": key, "prompt": spec[0], "statement": spec[1], "graph": spec[2] != "="}
        for key, spec in keys.items()
    ]
    score = stories.evaluate("\n".join(map(json.dumps, rows)))
    assert score["counts"] == {"lesson": 16, "review": 4}
    assert score["passed"] == score["total"] == 20
    assert not score["diagnostics"]


def test_written_prompt_score_keeps_fees_and_grouping_even_with_equal_answers():
    score = stories.evaluate("\n".join(map(json.dumps, [
        {"id": "S01", "statement": "4*(x+0.75)=35", "prompt": "tickets", "graph": False},
        {"id": "S09", "statement": "(-3)*x<=12", "prompt": "words", "graph": False},
        {"id": "S15", "statement": "(x-3)*4=20", "prompt": "words", "graph": False},
        {"id": "S17", "statement": "3*x+2=30", "prompt": "tickets", "graph": False},
    ])))
    assert score["passed"] == 0
    assert score["counts"] == {"different tree": 2, "context or graph": 1, "should review": 1, "missing": 16}
    assert score["diagnostics"] == {
        "S01": {"same_operations": False},
        "S15": {"same_operations": True, "checked_lesson": True},
    }
    with pytest.raises(ValueError, match="duplicate ID"):
        stories.evaluate('{"id":"S01"}\n{"id":"S01"}')
    with pytest.raises(ValueError, match="Duplicate field"):
        stories.evaluate('{"id":"S01","id":"S02"}')


def test_grid_has_both_placements_and_all_comparators():
    rows = list(audit.cases())
    assert len(rows) == 8640
    for name in ("px", "x/p", "x+p", "x-p", "p+x", "p-x"):
        assert {(r.op, "x" in r.left) for r in rows if r.family == name} == {
            (op, on_left) for op in ("<", "<=", ">", ">=") for on_left in [True, False]
        }
    assert sum(r.op == "=" for r in rows) == 5184


@pytest.mark.parametrize("text,finish,ray", [
    ("3x+2=5", ["x", "=", "1"], None),
    ("7/2=(-3/4)*(x-2/3)", ["x", "=", "-4"], None),
    ("-2/3*x≥5/6", ["x", "<=", "-5/4"], ["-5/4", "left", "closed"]),
    ("14>15-x", ["x", ">", "1"], ["1", "right", "open"]),
    ("x/(-3)<0", ["x", ">", "0"], ["0", "right", "open"]),
])
def test_rust_results_match_checked_steps(text, finish, ray):
    demo = replay.demonstrate(text)
    assert demo["dsl"] == f'isolate({json.dumps(text, ensure_ascii=False)})'
    assert demo["variable"] == "x" and demo["outcome"] == "isolated"
    assert demo["steps"][-1]["after"] == finish
    assert demo["shade"] == ray


def test_replay_checks_the_operand_goal_and_supplied_problem():
    original = ["3x+2", "=", "5"]
    steps = replay.propose(original)
    result = audit.comparison("x", "=", Q(1))
    assert replay.verify(original, steps, result, None)
    assert not replay.verify(original, steps[:-1], result, None)
    assert not replay.verify(["3x-2", "=", "5"], steps, result, None)
    for change in [{"operand": "99"}, {"operand": "1/0"}, {"operand": "2e999999999"},
                   {"after": ["x", "=", 1]}, {"rule": "assume"}, {"extra": True}]:
        assert not replay.verify(original, [{**steps[0], **change}, steps[1]], result, None)


def test_generated_packs_through_serialized_grader():
    probes = [pack.probe(c) for c in (
        audit.Case("grouped", "3.5", "=", "(-3/4)*(x-2/3)", "=", Q(-4)),
        audit.Case("compare", "14", ">", "15-x", ">", Q(1)),
    )]
    requests = [item for pair in probes for item in pair]
    result = json.loads(subprocess.check_output(["node", str(HERE / "engine.mjs"), "--items"],
                                                input=json.dumps(requests), text=True))
    for i in (0, 2):
        key, wrong, alternate, _ = requests[i]["responses"]
        assert result[i]["rust"] and not result[i+1]["rust"]
        assert result[i]["grades"][key] == result[i]["grades"][alternate] == "right"
        assert result[i]["grades"][wrong] == "notYet"


def test_shape_depends_on_task_and_grouping():
    assert structure.route("Solve 7 = 4(x-1) for x.") == corpus.EQ
    assert structure.route(r"Solve \(3-x\leq 7\)") == corpus.INEQ
    assert structure.route("Solve 4x - 3 = x + 2 for x.") == corpus.OTHER
    assert structure.route("Does 1 solve 3x+2=5?") == structure.REVIEW
    assert structure.route("Solve x / 0 = 1 for x.") == structure.REVIEW
    assert structure.route("Solve x*x = 4 for x.") == structure.REVIEW


def test_blind_ids_and_partial_submissions(tmp_path, monkeypatch):
    row = corpus.Example("hidden-source", "source-1", "Solve 3x+2=5 for x.", corpus.EQ, "hidden",
                         audit.Case("simple", "3x+2", "=", "5", "=", Q(1)).checks())
    other = corpus.Example("other", "source-2", "Draw a square.", corpus.OTHER, "hidden")
    k, j = evalset.key(row.prompt), evalset.key(other.prompt)
    items = {k: ("pilot", row), j: ("fresh", other)}
    monkeypatch.setattr(evalset, "OUT", tmp_path)
    evalset.export(items)
    assert json.loads((tmp_path / "blind/calculate.jsonl").read_text()) == {"id": k, "prompt": row.prompt}
    predictions = {k: dict(label=corpus.EQ, dsl='solve(P("3x+2") - 5)')}
    report = evalset.score(items, predictions)
    assert report["counts"]["pilot"]["calculate"] == {"value_match": 1}
    assert report["counts"]["fresh"]["classify"] == {"missing": 1}
    assert report["counts"]["fresh"]["calculate"] == {"not_scored": 1}
    adverse = evalset.score(items, {k: dict(dsl="bad_token")}, labels={})
    assert adverse["counts"]["pilot"]["calculate"] == {"refused": 1}
    assert adverse["counts"]["pilot"]["classify"] == {"no_reference": 1}
    file = tmp_path / "repeated.jsonl"
    file.write_text((json.dumps(dict(id=k, label=corpus.INEQ)) + "\n") * 2)
    with pytest.raises(ValueError, match="repeated ID"):
        evalset.predictions(file, items)


def test_variable_identity_and_family_controls():
    problem = audit.Case("fraction", "a/7+3/4", "=", "9/8", "=", Q(21, 8), variable="a")
    dsl, expected = problem.checks()[0]
    assert expected == audit.comparison("a", "=", Q(21, 8))
    assert audit.engine([dsl]) == [expected]
    groups = {}
    for case in audit.cases():
        groups.setdefault(family(case), []).append(case)
    assert len(groups) == 56
    sample = groups["px < q"]
    assert evaluate(sample, family(sample[0], dsl=True))["passed"]
    bad = evaluate(sample, 'Inequality(P("x"), "<", given.q / given.p).solvedFor("x")')
    assert not bad["passed"] and bad["counts"] == {"match": 36, "wrong": 36}
    assert evaluate(sample, None)["counts"] == {"missing": len(sample)}


def test_zero_addends_are_valid_even_though_zero_divisors_are_not():
    # The parameterized reference grid deliberately uses nonzero p. Check zero shifts separately.
    cases = []
    for q in audit.NUMBERS:
        for expr in ("x+0", "x-0", "0+x", "0-x"):
            for sign in ("<", "<=", ">", ">="):
                op, bound = (audit.REVERSE[sign], -Q(q)) if expr == "0-x" else (sign, Q(q))
                cases.append(audit.Case(expr, expr, sign, q, op, bound))
                cases.append(audit.Case(expr, q, sign, expr, audit.REVERSE[op], bound))
    programs = [pair for c in cases for pair in c.checks()]
    assert len(cases) == 288
    assert audit.engine([dsl for dsl, _ in programs]) == [value for _, value in programs]
    invalid, = audit.engine(['Inequality(P("x/0"),">",1).solvedFor("x")'])
    assert "error" in invalid


def test_shipped_lessons_replay_against_the_input_and_mutants():
    cases = [
        audit.Case("px+q", "3x+2", "=", "5", "=", Q(1)),
        audit.Case("p(x-q)", "7/2", "=", "(-3/4)*(y-2/3)", "=", Q(-4), "y"),
        audit.Case("px", "5/6", "<=", "-2/3*x", "<=", Q("-5/4")),
        audit.Case("p-x", "14", ">", "15-x", ">", Q(1)),
    ]
    for c, row in zip(cases, lessons.check_batch(cases), strict=True):
        assert all(row["tests"].values()), row
        assert row["derivation"]["answer"] == c.checks()[0][1]
        assert lessons.encode(row).startswith(("= ", "<= ", "> "))
        altered = {**row, "original": ["3x-2", "=", "5"]}
        with pytest.raises(ValueError):
            lessons.encode(altered)


def test_context_models_cover_fixed_fees_and_signed_rates():
    rates = list(lessons.temperatures())
    assert len(rates) == 288
    examples = rates[::47]
    for row in lessons.check_batch(examples, "temperature"):
        assert all(row["tests"].values()), row
        assert "°C" in row["prompt"]["en"]
    assert len(list(lessons.tickets())) == 288


def test_the_transcript_retains_grouping_and_denominator_guards():
    assert lessons.expression("3(x+2)", "x") == "3 X 2 + *"
    assert lessons.expression("3x+2", "x") == "3 X * 2 +"
    assert lessons.expression("-y/5", "y") == "X neg 5 /"
    assert lessons.expression("1.25*(Y-2/3)", "Y") == "5/4 X 2 3 / - *"
    with pytest.raises(ValueError):
        lessons.expression("2y + 1", "x")


def test_all_empty_and_division_by_zero_are_separate_from_isolation_lessons():
    import itertools
    generated = list(lessons.constants())
    assert len(generated) == 720
    assert {goal for _, goal in generated} == {"all", "empty"}
    assert {tuple([op, "x" in a]) for (a, op, _), _ in generated} == set(itertools.product(audit.REVERSE, [True, False]))
    undefined = list(lessons.undefined())
    assert len(undefined) == 72
    assert all(scope == "invalid" for _, scope in undefined)
    rows = list(lessons.check_edges(generated + undefined))
    assert len(rows) == len(generated) + len(undefined)
    assert all(all(row["tests"].values()) for row in rows)
    for r in rows:
        if r["expected"] not in ("all", "empty"):
            assert not r.get("derivation")
            continue
        assert r["derivation"]["benchmark"] is None
        assert lessons.encode(r).endswith(" | " + r["expected"])
        with pytest.raises(ValueError):
            lessons.encode({**r, "derivation": {**r["derivation"], "outcome": "wrong"}})

def test_export_a_single_checked_certificate_requires_the_original_input():
    source = "3x+2=5"
    record, text = prove.single(source)
    assert text == "= 3 X * 2 + ; 5 | subtract 2 = 3 X * ; 3 | divide 3 = X ; 1 | = 1 none"
    assert record["formatted"] == "x = 1"
    for submitted in [record, record["derivation"]]:
        assert prove.single(source, json.dumps(submitted)) == (record, text)
        with pytest.raises(ValueError):
            prove.single("3x-2=5", json.dumps(submitted))
    with pytest.raises(ValueError):
        prove.single("x/0<2")
    assert prove.single("x=1")[1] == "= X ; 1 | = 1 none"
    assert prove.single("0x≤0")[1] == "<= 0 X * ; 0 | all"
    assert prove.single("0x>0")[1] == "> 0 X * ; 0 | empty"
    assert prove.single("−3×y ≤ 12")[1].endswith(" | >= -4 -4 right closed")


@pytest.mark.parametrize("source,expected", [
    ("03x+02=05", "= 3 X * 2 + ; 5"),
    ("x(3)+2=5", "= X 3 * 2 + ; 5"),
    ("y (1/004) >= 03", ">= X 1 4 / * ; 3"),
    ("02.050X+0.0001=04.2", "= 41/20 X * 1/10000 + ; 21/5"),
])
def test_proof_and_independent_replay_keep_classroom_numeric_syntax(source, expected):
    response, text = prove.single(source)
    assert text.split(" | ")[0] == expected
    assert replay.demonstrate(source)["answer"] == response["derivation"]["answer"]


@pytest.mark.parametrize("source", ["f(3)>0", "f (3)>5", "x(2) <= 4", "0<g(-1)", "f(3)+2=8"])
def test_public_problem_routing_defers_possible_function_calls(source):
    assert order_components.extract(source) is None
    assert structure.route(f"Solve: {source}") == structure.REVIEW


def test_supplemental_order_components_exclude_solutions_near_misses_and_duplicates():
    lesson = dict(id="im_lesson_000001", text=r"""Teacher note \(5t>2\)
Student Facing
Review \(\text-3x \geq 12\), \(12 \leq -3v\) and \(\frac{x}{-2}<3\).
Which way does \(4+2y>12\) go?
Student Response
\(5x<45\)""")
    practice = dict(id="im_practice_000002", text=r"Compare \(11>15-a\), \(x>0\) and \(a+3<6\).")
    data = [lesson, practice, dict(lesson, id="other_123")]
    rows, tally = order_components.select([("train", data)], skipped=set())
    assert [(c.solution_op, c.bound) for c in rows] == [("<=", -4), (">", -6), (">", 4), ("<", 3)]
    assert tally["duplicate"] == 1
    takes, _ = order_components.select([("test",data)], skipped={lesson["id"]})
    assert len(takes) == 2
    for bad in ["a+z>2", "2x-1>5", "y<0", "5/x>2", "x/0>1", "0*x<3", "x>2>1", "x>3x"]:
        assert order_components.extract(bad) is None


def test_proof_report_binds_the_actual_cases_and_lean_source():
    cases = {"groups": {"grid": 1, "external": 1, "order": 1}, "traces": "lesson",
             "wasm": "wasm", "grader": "grader", "passed_tests": {"copied": 3}, "tests": {"copied": 3}}
    edges = {"groups": {"empty": 1, "all": 1, "invalid": 1}, "traces": "constant"}
    info = {"accepted": 3, "constants": 2, "valid_controls": len(prove.controls()[0]),
            "rejected": list(prove.controls()[1]), "axioms": {k:"propext" for k in prove.THEOREMS},
            "proof": audit.digest(prove.PROOF), "export": audit.digest(HERE / "lessons.py"),
            "wasm": "wasm", "grader": "grader", "traces": "lesson", "constant_traces": "constant"}
    summary.validate_proof(info, cases, edges)
    for change in [{"traces":"different"}, {"constant_traces":"changed"}, {"accepted":1}, {"constants":3},
                   {"proof":"stale"}, {"export":"stale"}, {"grader":"different"}, {"rejected":[]},
                   {"axioms":{**info["axioms"], "certificate_sound":"sorryAx"}}]:
        with pytest.raises(ValueError):
            summary.validate_proof({**info, **change}, cases, edges)


def test_repository_proof_check_is_explicit_and_propagates_failure(monkeypatch):
    import importlib.util
    spec = importlib.util.spec_from_file_location("repository_checks", HERE.parent / "check.py")
    checks = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checks)
    commands = []
    failures = {"tools/standard_audit/prove.py": 9, "tools/standard_audit/coverage/verify.py": 7}

    def run(command):
        commands.append(command)
        return failures.get(command[1], 0)

    monkeypatch.setattr(checks, "run", run)
    assert checks.main([]) == 0
    assert checks.main(["--proof"]) == 9
    assert commands[-1] == [sys.executable, "tools/standard_audit/prove.py", "--fresh"]
    del failures["tools/standard_audit/prove.py"]
    assert checks.main(["--proof"]) == 7
    assert commands[-2:] == [[sys.executable, "tools/standard_audit/prove.py", "--fresh"],
                             [sys.executable, "tools/standard_audit/coverage/verify.py"]]
    with pytest.raises(SystemExit):
        checks.main(["--prooof"])


def test_fresh_proof_cannot_use_saved_evidence_or_pass_a_partial_grid(monkeypatch, tmp_path):
    seen = []

    def generate(*, out):
        assert out.is_dir() and not list(out.iterdir())
        seen.append(out)
        audit.write_json(out / "lessons.json", {"groups": {"grid": 1}})
        audit.write_json(out / "edges.json", {"groups": {}})
        return 0

    monkeypatch.setattr(prove, "OUT", tmp_path)
    monkeypatch.setattr(lessons, "run", generate)
    with pytest.raises(ValueError, match="Incomplete.*grid"):
        prove.fresh("unused", "Lean version from the executable")
    assert len(seen) == 1 and not seen[0].exists()
    assert list(tmp_path.iterdir()) == []


def test_local_proof_records_the_version_and_requires_all_controls(tmp_path, monkeypatch):
    audit.write_json(tmp_path / "lessons.json", {
        "groups": {"grid": 8640, "zero": 288, "tickets": 288, "temperature": 288},
        "grader": audit.digest(audit.ROOT / "web/core.js"), "wasm": "build", "traces": "record",
    })
    audit.write_json(tmp_path / "edges.json", {
        "groups": {"all": 96, "empty": 624, "invalid": 72}, "traces": "constant",
    })
    calls = []
    monkeypatch.setattr(prove, "records", lambda *args, **kwargs: ["constant" if kwargs.get("edges") else "lesson"])

    def check(binary, lines, errors=0):
        calls.append((binary, lines, errors))
        return {}

    monkeypatch.setattr(prove, "check", check)
    prove.batch("test-lean", "checked version", tmp_path, local_only=True)
    good, bad = prove.controls()
    assert calls == [("test-lean", ["lesson", "constant", *good], 0), ("test-lean", list(bad.values()), len(bad))]
    assert json.loads((tmp_path / "proof.json").read_text())["lean"] == "checked version"


@pytest.mark.browser
def test_offline_solver_and_proposed_route_use_the_shipped_checker(tmp_path):
    from test_pages_in_browser import open_page
    sys.path.insert(0, str(HERE))
    import playground
    sys.path.pop(0)
    page = playground.render()
    assert "src=\"http" not in page and audit.digest(audit.WASM)[:12] in page
    test = """<script>
    document.addEventListener("lesson-ready", () => {
      const $ = id => document.getElementById(id);
      const assert = (what, ok) => document.documentElement.setAttribute("data-kit-"+what, ok ? "yes" : "no");
      const solve = text => { $("source").value=text; $("solve").click(); };
      assert("loaded", $("answer").textContent === "x = 1" && $("problem").textContent.includes("3x+2"));
      $("show-all").click();
      assert("method", $("steps").textContent.includes("3x = 3") && $("steps").textContent.includes("3(1)+2"));
      const moves=JSON.parse($("moves").value);
      moves[0].operand="99";
      $("moves").value=JSON.stringify(moves);
      $("verify").click();
      assert("reject",$("feedback").dataset.valid === "no");
      $("moves").value=JSON.stringify([{rule:"divide",operand:"3",after:["x+2/3","=","5/3"]},
        {rule:"subtract",operand:"2/3",after:["x","=","1"]}]);
      $("verify").click();
      assert("accept",$("feedback").dataset.valid === "yes" && $("steps").textContent.includes("x+2/3"));
      solve("5/6<=-2/3*x");
      $("show-all").click();
      assert("order",$("answer").textContent === "x ≤ -5/4" && $("steps").textContent.includes("negative")
        && $("ray").querySelector("svg") && $("ray").textContent.includes("-5/4"));
      $("es").click();
      assert("language",$("problem").textContent.includes("Resuelve") && $("steps").textContent.includes("invierte"));
      $("en").click();
      $("prompt").value="tickets"; solve("24=3(t+2)");
      assert("story",$("answer").textContent==="t = 6" && $("problem").textContent.includes("each ticket"));
      $("prompt").value="symbols";
      solve("x/0<1");
      assert("invalid", !$("error").hidden && $("result").hidden);
      solve("0x<1");
      assert("constant", !$("error").hidden && $("error").textContent.includes("real") && $("result").hidden);
      solve("3x+2=5");
      assert("recover", $("error").hidden && !$("result").hidden && $("dsl").textContent==='isolate("3x+2=5")');
      assert("width", document.documentElement.scrollWidth <= innerWidth);
    });
    </script>"""
    file = tmp_path / "solve.html"
    file.write_text(page.replace("</body>",test + "</body>"),encoding="utf8")
    results, errors, _ = open_page(file.as_uri())
    assert not errors, errors
    assert results == dict.fromkeys("loaded method reject accept order language story invalid constant recover width".split(), "yes")


def test_offline_bundle_excludes_raw_sources_and_checks_all_links(tmp_path, monkeypatch):
    import zipfile

    monkeypatch.setattr(summary,"OUT",tmp_path)
    for name in summary.PACKAGE:
        p = tmp_path / name
        p.parent.mkdir(exist_ok=True, parents=True)
        p.write_text(name)
    (tmp_path/"mathfish-train.jsonl").write_text("private corpus")
    (tmp_path/"other-notes.html").write_text("unrelated")
    (tmp_path/"index.html").write_text('<a href="solve.html">Try it</a>')
    archive = summary.package()
    with zipfile.ZipFile(archive) as z:
        assert set(z.namelist()) == set(summary.PACKAGE) | {"SHA256SUMS"}
        assert "solve.html" in z.read("SHA256SUMS").decode()
    (tmp_path/"index.html").write_text('<a href="other-notes.html">unlisted</a>')
    with pytest.raises(ValueError):
        summary.package()

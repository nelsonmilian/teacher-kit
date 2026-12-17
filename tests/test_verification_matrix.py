"""The matrix is a reproducible index of actual positive and negative checks."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import verification_matrix as matrix


def test_matrix_is_complete_and_only_attributes_tests_to_their_actual_cell(tmp_path):
    data = matrix.build()
    codes = json.loads((ROOT / "reference/best-math.json").read_text())["benchmarks"]
    assert len(codes) == 635
    assert [row["code"] for row in data["rows"]] == [item["code"] for item in codes]
    assert len(data["forms"]) == 9
    assert len(data["rows"]) * len(data["forms"]) == 5715
    assert {case["form"] for case in data["cases"] if case["state"] == "both"} == set(data["forms"])
    assert {str(row["grade"]) for row in data["rows"] if "both" in row["cells"].values()} == {
        "K", *map(str, range(1, 9)), "9–12"
    }
    failures = list(matrix.failures(data))
    assert not failures, "\n".join(failures[:20])
    assert all(row["examples"] and "both" in row["cells"].values() for row in data["rows"])
    assert sum(g["benchmarks"] for g in data["grades"]) == len(data["rows"])
    assert all(g["paired"] == g["benchmarks"] for g in data["grades"])
    for g in data["grades"]:
        rows = [r for r in data["rows"] if r["grade"] == g["grade"]]
        assert all(g[f] == sum(r["cells"][f] == "both" for r in rows) > 0 for f in data["forms"])
        assert g["withReview"] == sum(bool(r["reviewForms"]) for r in rows)
    assert all(case["review"] or case["state"] == "both" for case in data["cases"])
    assert len(data["fingerprints"]["wasm"]) == 64
    assert "MA.4.AR.1.3" in {c["code"] for c in data["cases"] if c["state"] == "both"}
    matrix.export(data, tmp_path)
    assert json.loads((tmp_path / "evidence.json").read_text()) == data
    import csv
    with (tmp_path / "matrix.csv").open(encoding="utf-8-sig") as fp:
        rows = list(csv.DictReader(fp))
    assert len(rows) == 635
    assert all(row["code"] == rec["code"] and all(row[f] == rec["cells"][f] for f in data["forms"])
               for row, rec in zip(rows,data["rows"], strict=True))
    with (tmp_path / "cases.csv").open(encoding="utf-8-sig") as fp:
        assert len(list(csv.DictReader(fp))) == len(data["cases"])
    html = (tmp_path / "index.html").read_text()
    assert "<!-- DATA -->" not in html and "MA.4.AR.1.3" in html
    one = data["rows"][0]
    examples = one.pop("examples")
    assert any(one["code"] in failure for failure in matrix.failures(data))
    one["examples"] = examples
    original = one["cells"]
    one["cells"] = dict.fromkeys(data["forms"], "review")
    assert any(one["code"] in failure for failure in matrix.failures(data))
    one["cells"] = original
    sample = data["grades"][0]
    was = sample["direct"]
    sample["direct"] = 0
    assert any("direct" in f and sample["grade"] in f for f in matrix.failures(data))
    sample["direct"] = was
    with (tmp_path / "grades.csv").open(encoding="utf-8-sig") as fp:
        assert [r["grade"] for r in csv.DictReader(fp)] == [g["grade"] for g in data["grades"]]
    for row in data["rows"]:
        for form, state in row["cells"].items():
            linked = [data["cases"][i] for i in row["examples"] if data["cases"][i]["form"] == form]
            assert all(c["code"] == row["code"] for c in linked)
            assert state == matrix.cell(linked, row.get("naReasons", {}).get(form))
    assert matrix.cell([]) == "untested"
    assert matrix.cell([], "Not naturally applicable to this benchmark.") == "na"
    assert matrix.cell([{"state": "both"}], "Ignored when evidence exists.") == "both"
    assert matrix.cell([{"state": "review"}]) == "review"
    assert matrix.cell([{"state": "both"}, {"state": "failed"}]) == "failed"
    assert matrix.cell([{"state": "js"}, {"state": "rust"}]) != "both"
    with (tmp_path / "not_applicable.csv").open(encoding="utf-8-sig") as fp:
        assert len(list(csv.DictReader(fp))) == len(data["notApplicable"])


def test_bad_key_or_false_positive_is_exposed():
    item = dict(code="MA.6.AR.1.4", form="direct", family="expressions",
                prompt="Find an expression for x + x + 2.", answer="2x+2", reject="2x+3",
                js='P("x").add(P("x")).add(2)', dsl='P("x")+P("x")+2', show="math", also="2(x+1)")
    # A wrong key, a right answer given as the wrong one, and a check that gives another answer are each exposed
    # by the two engines alone.
    cases = [item, dict(item, dsl='P("x")+P("x")+3'), dict(item, reject="2+2x"), dict(item, js='P("x").add(3)')]
    rows = matrix.execute(cases)
    assert [c["state"] for c in rows] == ["both", "js", "failed", "rust"]
    assert rows[2]["rust"]["wrongKey"] is False
    assert rows[1]["rust"]["key"] is False
    assert rows[1]["rust"]["wrongKey"] is False


@pytest.mark.answer_box
def test_with_the_answer_box_on_a_false_positive_it_grades_is_exposed():
    item = dict(code="MA.6.AR.1.4", form="direct", family="expressions",
                prompt="Find an expression for x + x + 2.", answer="2x+2", reject="2x+3",
                js='P("x").add(P("x")).add(2)', dsl='P("x")+P("x")+2', show="math", also="2(x+1)")
    rows = matrix.execute([item, dict(item, reject="2+2x"), dict(item, also="x-2")])
    assert [c["state"] for c in rows] == ["both", "failed", "failed"]
    assert rows[1]["rust"]["rejected"] is False and rows[2]["rust"]["equivalent"] is False


def test_invalid_evidence_is_rejected(tmp_path):
    file = tmp_path / "cases.tsv"
    file.write_text("code\tform\tfamily\tprompt\tanswer\treject\tjs\tdsl\n"
                    "MA.9.BAD.99\tinvented\tx\tWhat?\t2\t0\t1+1\t1+1\n")
    with pytest.raises(ValueError, match="cases.tsv"):
        matrix.load_cases(tmp_path, {"MA.6.AR.1.4"})


def test_invalid_not_applicable_classifications_are_rejected(tmp_path):
    bad = tmp_path / "bad.tsv"
    bad.write_text("code\tform\treason\nMA.6.AR.1.4\tdirect\tAlready has a passing example here.\n")
    with pytest.raises(ValueError, match="already has an example"):
        matrix.load_not_applicable(tmp_path, {"MA.6.AR.1.4"}, covered={("MA.6.AR.1.4", "direct")})
    bad.write_text("code\tform\treason\nMA.6.AR.1.4\tpattern\ttoo short\n")
    with pytest.raises(ValueError, match="specific reason"):
        matrix.load_not_applicable(tmp_path, {"MA.6.AR.1.4"})
    bad.write_text("code\tform\treason\nMA.9.BAD.99\tpattern\tUnknown benchmark code in catalog.\n")
    with pytest.raises(ValueError, match="known benchmark"):
        matrix.load_not_applicable(tmp_path, {"MA.6.AR.1.4"})
    bad.write_text("code\tform\treason\nMA.6.AR.1.4\tpattern\tValid reason for first entry.\n"
                   "MA.6.AR.1.4\tpattern\tDuplicate cell classification.\n")
    with pytest.raises(ValueError, match="repeats a not-applicable cell"):
        matrix.load_not_applicable(tmp_path, {"MA.6.AR.1.4"})


@pytest.mark.browser
def test_matrix_filters_and_offline_evidence_in_chrome(tmp_path):
    from test_pages_in_browser import open_page

    data = matrix.build()
    matrix.export(data, tmp_path)
    page = tmp_path / "index.html"
    script = """
    <script>
    (() => {
      const root = document.documentElement;
      const check = (ok, name) => { if (ok) root.setAttribute("data-kit-" + name, "yes"); };
      const find = (id, value) => {
        document.getElementById(id).value = value;
        document.getElementById(id).dispatchEvent(new Event("input", {bubbles:true}));
      };
      const table = document.querySelector("tbody");
      check(table.querySelectorAll("button").length === 5715, "all");
      check(document.querySelector("dialog[open]") &&
        document.querySelector("#detail").textContent.includes("Rust / WASM · Pass") &&
        document.querySelector("#detail").textContent.includes("2(x+1)"), "example");
      document.querySelector("button.close").click();
      check(document.querySelectorAll("#standard option").length === 145, "standards");
      find("standard", "MA.6.AR.1");
      check(table.rows.length > 1 && Array.from(table.rows).every(r => r.innerText.includes("MA.6.AR.1.")), "parent");
      find("standard", "");
      find("helper", "weekday");
      check(document.querySelector("#example").textContent.includes("2000-02-29") &&
        document.querySelector("#example").textContent.includes("Tuesday"), "helper");
      find("helper", "Matrix.transpose");
      check(document.querySelector("#helper").selectedOptions[0].parentNode.label === "Methods" &&
        document.querySelector("#example").textContent.includes("[[1,4],[2,5],[3,6]]"), "method");
      find("status", "mixed");
      check(table.rows.length > 0 && table.querySelector("button.both.mixed:not(.dim)"), "partial");
      find("status", "rubric");
      check(table.rows.length === Number(document.getElementById("rubric").innerText.trim()) &&
        table.querySelector("button.review:not(.dim)") && table.querySelector("button.both.mixed:not(.dim)"), "rubric");
      find("status", "");
      find("grade", "6");
      find("search", "MA.6.AR.1.4");
      find("form", "direct");
      find("status", "both");
      check(table.rows.length === 1 && table.querySelector("button").matches(".both:not(.dim)"), "filter");
      const start = table.querySelector("button");
      start.focus();
      start.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowRight", bubbles:true}));
      check(document.activeElement === table.rows[0].cells[2].firstChild, "keyboard");
      find("status", "review");
      check(table.rows.length === 0 && !document.querySelector("#empty").hidden, "empty");
      document.querySelector(".reset").click();
      setTimeout(() => {
        check(table.rows.length === 635, "reset");
        if (data.notApplicable && data.notApplicable.length) {
          find("status", "na");
          const naBtn = table.querySelector("button.na:not(.dim)");
          check(table.rows.length > 0 && !!naBtn, "nafilter");
          naBtn.click();
          setTimeout(() => {
            check(!!document.querySelector("dialog[open] .na-note"), "nadetail");
            document.querySelector("button.close").click();
            document.querySelector(".reset").click();
            setTimeout(() => {
              table.querySelector("button.review").click();
              setTimeout(() => check(document.querySelector("dialog[open] .rubric"), "review"), 100);
            }, 100);
          }, 100);
        } else {
          check(true, "nafilter");
          check(true, "nadetail");
          table.querySelector("button.review").click();
          setTimeout(() => check(document.querySelector("dialog[open] .rubric"), "review"), 100);
        }
      }, 100);
    })();
    </script>
    """
    page.write_text(page.read_text().replace("</html>", script + "</html>"))
    results, errors, _ = open_page(page.as_uri() + "#MA.6.AR.1.4/direct")
    assert not errors
    assert results == dict.fromkeys(("all", "example", "standards", "parent", "helper", "method", "partial", "rubric", "keyboard", "filter", "empty", "reset", "nafilter", "nadetail", "review"), "yes")


def test_math_helper_index_counts_only_matched_executable_examples(tmp_path):
    from pack_file import CHECK_NAMES
    import csv

    data = matrix.build()
    assert [entry["helper"] for entry in data["operations"]] == list(CHECK_NAMES)
    assert not list(matrix.failures(data))
    math = [e for e in data["operations"] if e["group"] == "math"]
    assert len(math) == 120
    assert all(e["paired"] > 0 and e["paired"] == e["examples"] for e in math)
    assert all(e["js"] and e["dsl"] and e["source"] for e in math)
    assert {e["helper"] for e in data["operations"] if e["group"] != "math"} == {
        "Math","random","Date","given","figure","keep","known","extra","tex","show"
    }
    # A bare global, a method or a word inside a string isn't a tested call.
    assert matrix.js_names('P("zero").sum(1).exp().add(I).mul(PI)') == {"P","I","PI"}
    assert matrix.js_names('F(2).add(given.a) + Math.sin(PI)') == {"F","given","Math","PI"}
    assert matrix.js_names('0 /* fDist(5) */ + "abs(42)" + sum') == set()
    assert data["controls"] and all(c["state"]=="both" for c in data["controls"])
    assert all(c["code"].startswith("MA.") for c in data["cases"])
    assert all(c["code"] in (*CHECK_NAMES, *matrix.METHODS) for c in data["controls"])
    matrix.export(data,tmp_path)
    with (tmp_path/"operations.csv").open(encoding="utf-8-sig") as fp:
        assert [r["helper"] for r in csv.DictReader(fp)]==list(CHECK_NAMES)
    data["controls"][0]["rust"]["pass"]=False
    assert any(data["controls"][0]["source"] in f for f in matrix.failures(data))
    math[0]["paired"]=0
    assert any(math[0]["helper"] in f for f in matrix.failures(data))


def test_parent_summary_counts_benchmarks_once_and_keeps_review_visible(tmp_path):
    import csv
    data = matrix.build()
    standards = json.loads((ROOT / "reference/best-math.json").read_text())["standards"]
    summaries = data["standards"]
    assert len(standards) == 144
    assert [r["standard"] for r in summaries] == list(standards)
    assert sum(r["benchmarks"] for r in summaries) == len(data["rows"])
    for row in data["rows"]:
        assert row["reviewForms"] == [form for form in data["forms"]
            if any(data["cases"][i]["form"] == form and data["cases"][i]["review"] for i in row["examples"])]
    for group in summaries:
        rows = [b for b in data["rows"] if b["standard"] == group["standard"]]
        assert group["summary"] == standards[group["standard"]]
        assert group["benchmarks"] == len(rows)
        assert group["paired"] == sum("both" in r["cells"].values() for r in rows)
        assert group["reviewOnly"] == sum(all(data["cases"][i]["state"] == "review" for i in r["examples"]) for r in rows)
        assert group["withReview"] == sum(any(data["cases"][i]["review"] for i in r["examples"]) for r in rows)
        for form in data["forms"]:
            assert group[form] == sum(r["cells"][form] == "both" for r in rows)
    assert any(r["withReview"] > r["reviewOnly"] for r in summaries)
    matrix.export(data, tmp_path)
    with (tmp_path / "standards.csv").open(encoding="utf-8-sig") as fp:
        assert [r["standard"] for r in csv.DictReader(fp)] == list(standards)


def test_method_pairs_are_attributed_to_the_receiver_and_not_an_argument(tmp_path):
    import csv

    # Look only at actual receiver calls in checked programs. A shared
    # method name alone cannot transfer a pass between mathematical types.
    assert matrix.js_methods('Point(1,2).add(Vector(2,3)).length()') == {"Point.add"}
    assert matrix.js_methods('P("Data([1]).median()").div(P("x-1")).top()') == {"P.div", "P.div.top"}
    assert matrix.js_methods('/* Matrix([[1]]).rank() */ Data([F(1).add(2)]).mean()') == {"Data.mean","F.add"}
    assert matrix.js_methods('asin.all(0).within(0,PI)') == {"asin.all"}
    assert matrix.js_methods('Data([1,2]).mean + 1') == set()
    data = matrix.build()
    methods = {r["helper"]:r for r in data["methods"]}
    assert set(methods) == set(matrix.METHODS)
    assert len(methods) >= 150
    assert all(r["paired"] == r["examples"] > 0 for r in methods.values())
    for name, row in methods.items():
        assert name in matrix.js_methods(row["js"])
        assert row["dsl"] and row["answer"] != row["reject"]
    matrix.export(data, tmp_path)
    with (tmp_path / "methods.csv").open(encoding="utf-8-sig") as fp:
        assert [r["helper"] for r in csv.DictReader(fp)] == list(methods)
    with (tmp_path / "controls.csv").open(encoding="utf-8-sig") as fp:
        assert [r["code"] for r in csv.DictReader(fp)] == [c["code"] for c in data["controls"]]
    methods["Matrix.transpose"]["paired"] = 0
    assert any("Matrix.transpose" in f for f in matrix.failures(data))


def test_ma7_ar2_pairs_use_both_solvers_and_require_a_finished_answer():
    entries = matrix.load_cases(matrix.FIXTURES, {b["code"] for b in json.loads((ROOT / "reference/best-math.json").read_text())["benchmarks"]})
    new = [r for r in entries if r["source"].startswith("g7-linear.tsv#")]
    assert {r["form"] for r in new if r["code"] == "MA.7.AR.2.1"} == {"direct", "missing", "backwards", "compare", "mistake", "most", "always", "cases"}
    assert {r["form"] for r in new if r["code"] == "MA.7.AR.2.2"} == {"direct", "missing", "backwards", "compare", "mistake"}
    assert all("isolate(" in r["dsl"] or "solve_ineq(" in r["dsl"] for r in new)
    results = matrix.execute(new)
    assert all(r["state"] == "both" for r in results), results
    solved = [r for r in results if r["rule"].startswith("isolated:")]
    assert len(solved) >= 8
    assert not any(r["review"] for r in new)


@pytest.mark.answer_box
def test_with_the_answer_box_on_ma7_ar2_refuses_an_unfinished_answer():
    entries = matrix.load_cases(matrix.FIXTURES, {b["code"] for b in json.loads((ROOT / "reference/best-math.json").read_text())["benchmarks"]})
    solved = [r for r in entries if r["source"].startswith("g7-linear.tsv#") and r["rule"].startswith("isolated:")]
    results = matrix.execute(solved)
    assert len(results) >= 8 and all(r["rust"]["exclusions"] and r["jsCheck"]["exclusions"] for r in results), results

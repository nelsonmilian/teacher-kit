"""The matrix is a reproducible index of actual positive and negative checks."""
import json
import sys
from pathlib import Path
from urllib.parse import quote

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import verification_matrix as matrix


G7_LINEAR_TSV = """\
code\tform\tfamily\tprompt\tanswer\treject\tdsl\tshow\talso\trule\tavoid\treview\tgiven
MA.7.AR.2.1\tmissing\tMissing number in a difference\tWhich numbers can fill the blank in 7/2 − □ ≤ −1/2? Call the missing number x and write the solution with x alone.\tx >= 4\tx <= 4\tisolate("7/2-x<=-1/2")\tmath\t4≤x¦x≥8/2\tisolated:x\t7/2-x<=-1/2¦x>4¦x>=3
MA.7.AR.2.1\tbackwards\tRecover a dividend\tA number x was divided by −3. The quotient exceeded 5/6. Work backwards and give all possible starting numbers with x alone.\tx < -5/2\tx > -5/2\tisolate("5/6<x/(-3)")\tmath\t-2.5>x¦x < -10/4\tisolated:x\tx/(-3)>5/6¦x<=-5/2¦x<5/2
MA.7.AR.2.1\tcompare\tCompare solution rays\tCompare the solutions of x + 3 < 7 and 5 − x ≤ 4. Which values from 0, 1, 2, 3 and 4 belong to both? Give the set.\t1, 2, 3\t0, 1, 2, 3\tselect(given.pool,solve_ineq(P("x+3"),7,"<").and(solve_ineq(P("5-x"),4,"<=")))\t\t3, 2, 1\tset\t1, 2, 3, 4¦1, 2¦2, 3\t\t{"pool":[0,1,2,3,4]}
MA.7.AR.2.1\tmistake\tRepair a reversed ray\tAfter dividing −3x ≤ 12 by −3, a student writes x ≤ −4. Correct the inequality with x alone.\tx >= -4\tx <= -4\tisolate("-3x<=12")\tmath\t-4 <= x¦x ≥ -8/2\tisolated:x\t-3x<=12¦x>-4¦x>=4
MA.7.AR.2.1\tmost\tGreatest admissible integer\tWhich is the greatest number from 1, 2, 3, 4 and 5 that satisfies −2x > −7?\t3\t4\tgreatest(select(given.pool,solve_ineq(P("-2x"),-7,">")))\t\t3.0\t\t5¦2¦3.5\t\t{"pool":[1,2,3,4,5]}
MA.7.AR.2.2\tdirect\tGrouped rational equation\tSolve 7/2 = (−3/4)(t − 2/3). Write the equation with t alone.\tt = -4\tt = 4\tisolate("7/2=(-3/4)*(t-2/3)")\tmath\t-4=t¦t=-8/2\tisolated:t\t7/2=(-3/4)*(t-2/3)¦2t=-8¦t=-16/3
MA.7.AR.2.2\tcompare\tDistance between solutions\tHow far apart on the number line are the solutions of 3x + 2 = 5 and 2(x − 1) = 10?\t5\t7\tabs(isolate("3x+2=5").right-isolate("2(x-1)=10").right)\t\t10/2\t\t-5¦6¦1
MA.7.AR.2.2\tbackwards\tSolve a ticket bill\tA group paid $24 for 3 tickets. The price of each ticket included a $2 fee. Working backwards, find the price t in dollars of one ticket before the fee. Write t alone in an equation.\tt = 6\tt = 10\tisolate("24=3(t+2)")\tmath\t6=t¦t=6.00\tisolated:t\t24=3(t+2)¦3t=18¦t=22/3
MA.7.AR.2.1\tdirect\tSolve a fractional inequality\tSolve 5/6 ≤ (−2/3)x. Show the answer with x alone.\tx <= -5/4\tx >= -5/4\tisolate("5/6<=-2/3*x")\tmath\t-1.25≥x¦x≤-10/8\tisolated:x\t5/6<=-2/3*x¦x<-5/4¦x<=5/4
MA.7.AR.2.1\tcases\tChoose every solution in a list\tWhich numbers in −4, −2, 0, 2 and 4 solve 2 ≤ 4 − x? Give the full set from this list.\t-4, -2, 0, 2\t-4, -2, 0\tselect(given.pool,solve_ineq(P("4-x"),2,">="))\t\t2, 0, -2, -4\tset\t2, 4¦-4, -2, 0, 2, 4¦0, 2\t\t{"pool":[-4,-2,0,2,4]}
MA.7.AR.2.1\talways\tDoes one inequality imply the other\tIf x + 1 > −1, is −3x < 6 always, sometimes or never true? Give only the classification.\talways\tnever\tclaim(P("-3x"),"<",P(6),Interval(isolate("x+1>-1").right,"inf","()"))\ttext\t\t\tsometimes
MA.7.AR.2.2\tmissing\tFind the missing dividend\tA missing number t is divided by 4 and 3 is added. The result is 9. Find the missing number and write the equation with t alone.\tt = 24\tt = 3/2\tisolate("t/4+3=9")\tmath\t24=t¦t=48/2\tisolated:t\tt/4+3=9¦t/4=6¦t=6
MA.7.AR.2.2\tmistake\tCorrect a fee calculation\tSam added the fee to the total when solving 2.40y + 4.50 = 12.90 and got y = 7.25. Correct the answer with y alone.\ty = 7/2\ty = 7.25\tisolate("2.40y+4.50=12.90")\tmath\t3.5=y¦y=3.50\tisolated:y\t2.4y+4.5=12.9¦2.4y=8.4¦y=8.4
"""


def test_matrix_is_complete_and_only_attributes_tests_to_their_actual_cell(tmp_path, monkeypatch):
    import csv
    import shutil
    import lookup

    data = matrix.build()
    codes = matrix.catalog()["benchmarks"]
    assert len(codes) == 635
    assert [row["code"] for row in data["rows"]] == [item["code"] for item in codes]
    assert len(data["forms"]) == 9
    assert len(data["rows"]) * len(data["forms"]) == 5715
    assert data["cases"] == []
    assert len(data["controls"]) == 199
    assert data["notApplicable"] == []
    assert all(v == 0 for v in data["alignmentSummary"].values())
    assert not list(matrix.mismatches(data))
    assert not list(matrix.case_failures(data["cases"], data["controls"], answer_box=data["answerBox"]))
    assert all(not row["examples"] for row in data["rows"])
    assert sum(g["benchmarks"] for g in data["grades"]) == len(data["rows"])
    assert all(g["passed"] == 0 for g in data["grades"])
    assert len(data["fingerprints"]["wasm"]) == 64
    for row in data["rows"]:
        for form, state in row["cells"].items():
            assert state == "untested" and not row["naReasons"], (row["code"], form)
    fl_dir = tmp_path / "fl"
    matrix.export(data, fl_dir)
    assert json.loads((fl_dir / "evidence.json").read_text()) == data
    with (fl_dir / "matrix.csv").open(encoding="utf-8-sig") as fp:
        rows = list(csv.DictReader(fp))
    assert len(rows) == 635
    assert all(row["code"] == rec["code"] and all(row[f] == rec["cells"][f] for f in data["forms"])
               for row, rec in zip(rows, data["rows"], strict=True))
    with (fl_dir / "cases.csv").open(encoding="utf-8-sig") as fp:
        assert list(csv.DictReader(fp)) == []
    with (fl_dir / "grades.csv").open(encoding="utf-8-sig") as fp:
        assert [r["grade"] for r in csv.DictReader(fp)] == [g["grade"] for g in data["grades"]]
    with (fl_dir / "not_applicable.csv").open(encoding="utf-8-sig") as fp:
        reader = csv.DictReader(fp)
        assert reader.fieldnames == ["source", *matrix.NA_FIELDS] and not list(reader)
    html = (fl_dir / "index.html").read_text()
    assert "<!-- DATA -->" not in html

    # Synthetic 2-standard / 2-grade framework covering all 9 forms (pass, mixed, review-only, N/A).
    syn_id = "us-xx.synthetic-matrix-2026"
    std_dir = tmp_path / "standards"
    shutil.copytree(lookup.STANDARDS, std_dir)
    (std_dir / f"{syn_id}.json").write_text(json.dumps({
        "schema_version": 1, "id": syn_id, "name": "Synthetic Matrix", "short_name": "Synthetic",
        "jurisdiction": "US-XX", "edition": "2026", "text_on_pages": True,
        "headings": {"standards": {"en": "Standards"}},
        "source": {"document": "Synthetic", "url": "https://example.test", "retrieved": "2026-12-23", "license": "MIT"},
        "entries": [
            {"code": "S.1", "kind": "standard", "text": "Compute sums.", "levels": ["3"], "domain": "Ops", "cluster": "Add"},
            {"code": "S.2", "kind": "standard", "text": "Compare numbers.", "levels": ["4"], "domain": "Ops", "cluster": "Cmp"},
        ],
    }), encoding="utf-8")
    idx = json.loads((std_dir / "index.json").read_text(encoding="utf-8"))
    (std_dir / "index.json").write_text(json.dumps(dict(idx, frameworks=idx["frameworks"] + [syn_id])), encoding="utf-8")
    data_root = tmp_path / "data"
    fw_dir = data_root / "tools" / "standard_audit" / "frameworks"
    v_dir = data_root / "tests" / "verification" / "syn"
    na_dir = data_root / "tests" / "applicability" / "syn"
    fw_dir.mkdir(parents=True)
    v_dir.mkdir(parents=True)
    na_dir.mkdir(parents=True)
    (fw_dir / f"{syn_id}.manifest.json").write_text(json.dumps({
        "schema_version": 1, "framework": syn_id, "edition": "2026",
        "routes": f"tools/standard_audit/frameworks/{syn_id}.routes.tsv",
        "review": f"tools/standard_audit/frameworks/{syn_id}.review.json",
        "attestations": f"tools/standard_audit/frameworks/{syn_id}.attestations.json",
        "verification_dir": "tests/verification/syn",
        "applicability_dir": "tests/applicability/syn",
    }), encoding="utf-8")
    (fw_dir / f"{syn_id}.routes.tsv").write_text("code\ttargets\treview\n", encoding="utf-8")
    (fw_dir / f"{syn_id}.review.json").write_text("{}\n", encoding="utf-8")
    (fw_dir / f"{syn_id}.attestations.json").write_text(json.dumps({
        "schema_version": 1, "framework": syn_id, "edition": "2026", "decisions": {},
    }), encoding="utf-8")
    g7_lines = G7_LINEAR_TSV.strip().splitlines()
    syn_cases = [
        g7_lines[0],
        *[line.replace("MA.7.AR.2.1\t", "S.1\t", 1) for line in g7_lines[1:] if line.startswith("MA.7.AR.2.1\t")],
        "S.1\tdirect\treview\tExplain why 2 + 3 = 5.\t\t\t\t\t\t\t\tExplain addition.\t",
        "S.2\tdirect\treview\tDraw a model for 2 + 3.\t\t\t\t\t\t\t\tDraw a model.\t",
        "S.2\tpattern\tArithmetic nth-term formula\tWrite an explicit formula for the nth term (n >= 1) of the arithmetic sequence 5, 8, 11, 14.\t3n + 2\t5 + 3n\tnthTerm([5,8,11,14])\tmath\t5 + 3(n - 1)¦2 + 3n\t\t3n + 5¦3n - 2\t\t",
    ]
    (v_dir / "syn.tsv").write_text("\n".join(syn_cases) + "\n", encoding="utf-8")
    (na_dir / "syn.tsv").write_text("code\tform\treason\nS.1\tpattern\tNo pattern task applies to S.1.\n", encoding="utf-8")
    lookup._index.cache_clear()
    try:
        syn = matrix.build(syn_id, root=data_root, standards_dir=std_dir)
    finally:
        lookup._index.cache_clear()
    assert not list(matrix.mismatches(syn))
    assert not list(matrix.case_failures(syn["cases"], syn["controls"], answer_box=syn["answerBox"]))
    assert {c["form"] for c in syn["cases"] if c["state"] == "pass"} == set(syn["forms"])
    s1, s2 = syn["rows"]
    assert s1["cells"]["direct"] == "pass" and "direct" in s1["reviewForms"]
    assert s1["cells"]["pattern"] == "na"
    assert s2["cells"]["direct"] == "review" and s2["cells"]["pattern"] == "pass"
    assert sum(g["benchmarks"] for g in syn["grades"]) == 2
    for row in syn["rows"]:
        for form, state in row["cells"].items():
            linked = [syn["cases"][i] for i in row["examples"] if syn["cases"][i]["form"] == form]
            assert all(c["code"] == row["code"] for c in linked)
            assert state == matrix.cell(linked, row.get("naReasons", {}).get(form))
    one = syn["rows"][0]
    examples = one.pop("examples")
    assert any(one["code"] in failure for failure in matrix.failures(syn))
    one["examples"] = examples
    original = one["cells"]
    one["cells"] = dict.fromkeys(syn["forms"], "review")
    assert any(one["code"] in failure for failure in matrix.failures(syn))
    one["cells"] = original
    sample = syn["grades"][0]
    was = sample["direct"]
    sample["direct"] = 0
    assert any("direct" in f and sample["grade"] in f for f in matrix.failures(syn))
    sample["direct"] = was

    # Live California matrix carries 47 verified structured cases with zero mismatches.
    ca = matrix.build("us-ca.ccssm-2013")
    assert len(ca["cases"]) == 47
    assert not list(matrix.mismatches(ca))
    assert not list(matrix.case_failures(ca["cases"], ca["controls"], answer_box=ca["answerBox"]))
    ca_dir = tmp_path / "ca"
    matrix.export(ca, ca_dir)
    with (ca_dir / "cases.csv").open(encoding="utf-8-sig") as fp:
        assert len(list(csv.DictReader(fp))) == 47
    assert matrix.cell([]) == "untested"
    assert matrix.cell([], "Not naturally applicable to this benchmark.") == "na"
    assert matrix.cell([{"state": "pass"}], "Ignored when evidence exists.") == "pass"
    assert matrix.cell([{"state": "review"}]) == "review"
    assert matrix.cell([{"state": "pass"}, {"state": "failed"}]) == "failed"
    assert matrix.cell([{"state": "failed"}, {"state": "review"}]) == "failed"


def test_bad_key_or_false_positive_is_exposed():
    item = dict(code="MA.6.AR.1.4", form="direct", family="expressions",
                prompt="Find an expression for x + x + 2.", answer="2x+2", reject="2x+3",
                dsl='P("x")+P("x")+2', show="math", also="2(x+1)")
    # A check that gives another answer and a right answer given as the wrong one are each exposed by the engine
    # alone.
    cases = [item, dict(item, dsl='P("x")+P("x")+3'), dict(item, reject="2+2x")]
    rows = matrix.execute(cases)
    assert [c["state"] for c in rows] == ["pass", "failed", "failed"]
    assert rows[2]["rust"]["wrongKey"] is False
    assert rows[1]["rust"]["key"] is False
    assert rows[1]["rust"]["wrongKey"] is False


@pytest.mark.answer_box
def test_with_the_answer_box_on_a_false_positive_it_grades_is_exposed():
    item = dict(code="MA.6.AR.1.4", form="direct", family="expressions",
                prompt="Find an expression for x + x + 2.", answer="2x+2", reject="2x+3",
                dsl='P("x")+P("x")+2', show="math", also="2(x+1)")
    rows = matrix.execute([item, dict(item, reject="2+2x"), dict(item, also="x-2")])
    assert [c["state"] for c in rows] == ["pass", "failed", "failed"]
    assert rows[1]["rust"]["rejected"] is False and rows[2]["rust"]["equivalent"] is False


def test_invalid_evidence_is_rejected(tmp_path):
    file = tmp_path / "cases.tsv"
    file.write_text("code\tform\tfamily\tprompt\tanswer\treject\tdsl\n"
                    "MA.9.BAD.99\tinvented\tx\tWhat?\t2\t0\t1+1\n")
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

    # Zero-case Florida matrix renders all 635 rows and the shared controls cleanly.
    fl_data = matrix.build()
    fl_dir = tmp_path / "fl"
    matrix.export(fl_data, fl_dir)
    fl_page = fl_dir / "index.html"
    fl_script = """
    <script>
    (() => {
      const root = document.documentElement;
      const check = (ok, name) => { root.setAttribute("data-kit-" + name, ok ? "yes" : "no"); };
      const waitFor = (cond, cb, timeout = 3000) => {
        const start = Date.now();
        let elapsed = 0;
        const timer = setInterval(() => {
          elapsed += 16;
          if (cond()) {
            clearInterval(timer);
            cb(true);
          } else if (Date.now() - start >= timeout || elapsed >= timeout) {
            clearInterval(timer);
            cb(false);
          }
        }, 16);
      };
      const find = (id, value) => {
        document.getElementById(id).value = value;
        document.getElementById(id).dispatchEvent(new Event("input", {bubbles:true}));
      };
      const table = document.querySelector("tbody");
      check(table.querySelectorAll("button").length === 5715, "all");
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
      document.querySelector(".reset").click();
      waitFor(() => table.rows.length === 635, ok => {
        check(ok, "reset");
        if (!ok) return;
        find("grade", "6");
        find("search", "MA.6.AR.1.4");
        find("form", "direct");
        const start = table.querySelector("button");
        start.focus();
        start.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowRight", bubbles:true}));
        check(table.rows.length === 1 && document.activeElement === table.rows[0].cells[2].firstChild, "keyboard");
        find("status", "review");
        check(table.rows.length === 0 && !document.querySelector("#empty").hidden, "empty");
        document.querySelector(".reset").click();
        waitFor(() => table.rows.length === 635 && document.querySelector("#empty").hidden, resetOk => {
          find("status", "na");
          check(resetOk && table.rows.length === 0 && !document.querySelector("#empty").hidden, "nona");
        });
      });
    })();
    </script>
    """
    fl_page.write_text(fl_page.read_text().replace("</html>", fl_script + "</html>"))
    fl_results, fl_errors, _ = open_page(fl_page.as_uri())
    assert not fl_errors
    assert fl_results == dict.fromkeys(("all", "standards", "parent", "helper", "method", "reset", "keyboard", "empty", "nona"), "yes")

    # California structured matrix exercises detail, mixed, rubric, not-applicable, filter, empty, and review dialogs.
    ca_data = matrix.build("us-ca.ccssm-2013")
    ca_dir = tmp_path / "ca"
    matrix.export(ca_data, ca_dir)
    ca_page = ca_dir / "index.html"
    ca_script = """
    <script>
    (() => {
      const root = document.documentElement;
      const check = (ok, name) => { root.setAttribute("data-kit-" + name, ok ? "yes" : "no"); };
      const waitFor = (cond, cb, timeout = 3000) => {
        const start = Date.now();
        let elapsed = 0;
        const timer = setInterval(() => {
          elapsed += 16;
          if (cond()) {
            clearInterval(timer);
            cb(true);
          } else if (Date.now() - start >= timeout || elapsed >= timeout) {
            clearInterval(timer);
            cb(false);
          }
        }, 16);
      };
      const find = (id, value) => {
        document.getElementById(id).value = value;
        document.getElementById(id).dispatchEvent(new Event("input", {bubbles:true}));
      };
      const table = document.querySelector("tbody");
      check(document.querySelector("dialog[open]") &&
        document.querySelector("#detail").textContent.includes("Rust / WASM · Pass") &&
        document.querySelector("#detail").textContent.includes("13/2"), "example");
      document.querySelector("button.close").click();
      waitFor(() => !document.querySelector("dialog[open]") && !location.hash, closed1 => {
        if (!closed1) { check(false, "partial"); return; }
        find("status", "mixed");
        check(table.rows.length > 0 && table.querySelector("button.pass.mixed:not(.dim)"), "partial");
        find("status", "rubric");
        check(table.rows.length === Number(document.getElementById("rubric").innerText.trim()) &&
          table.querySelector("button.review:not(.dim)") && table.querySelector("button.pass.mixed:not(.dim)"), "rubric");
        find("status", "");
        find("grade", "6");
        find("search", "6.SP.5.c");
        find("form", "direct");
        find("status", "pass");
        check(table.rows.length === 1 && table.querySelector("button").matches(".pass:not(.dim)"), "filter");
        find("status", "review");
        check(table.rows.length === 0 && !document.querySelector("#empty").hidden, "empty");
        document.querySelector(".reset").click();
        waitFor(() => table.rows.length > 0 && !!table.querySelector("button.review"), ready => {
          if (!ready) { check(false, "review"); return; }
          table.querySelector("button.review").click();
          waitFor(() => !!document.querySelector("dialog[open] .rubric"), revOk => {
            check(revOk, "review");
            if (!revOk) return;
            document.querySelector("button.close").click();
            waitFor(() => !document.querySelector("dialog[open]") && !location.hash, closed2 => {
              if (!closed2) {
                check(false, "nafilter");
                check(false, "nadetail");
                return;
              }
              find("status", "na");
              const naBtn = table.querySelector("button.na:not(.dim)");
              check(table.rows.length === NA_ROWS && !!naBtn, "nafilter");
              if (!naBtn) { check(false, "nadetail"); return; }
              naBtn.click();
              waitFor(() => !!document.querySelector("dialog[open] .na-note"), naOk => {
                check(naOk, "nadetail");
              });
            });
          });
        });
      });
    })();
    </script>
    """.replace("NA_ROWS", str(len({entry["code"] for entry in ca_data["notApplicable"]})))
    ca_page.write_text(ca_page.read_text().replace("</html>", ca_script + "</html>"))
    ca_results, ca_errors, _ = open_page(ca_page.as_uri() + "#6.SP.5.c/direct")
    assert not ca_errors
    assert ca_results == dict.fromkeys(("example", "partial", "rubric", "filter", "empty", "review", "nafilter", "nadetail"), "yes")


def test_math_helper_index_counts_only_matched_executable_examples(tmp_path):
    from pack_file import CHECK_NAMES
    import csv

    data = matrix.build()
    assert [entry["helper"] for entry in data["operations"]] == list(CHECK_NAMES)
    assert not list(matrix.mismatches(data))
    math = [e for e in data["operations"] if e["group"] == "math"]
    assert len(math) == 120
    covered = [e for e in math if e["passed"] > 0]
    assert len(covered) >= 50
    assert all(e["passed"] == e["examples"] > 0 and e["dsl"] and e["source"] for e in covered)
    assert {e["helper"] for e in data["operations"] if e["group"] != "math"} == {
        "given","figure","keep","known","extra"
    }
    # A bare global, a method or a word inside a string or a comment isn't a tested call.
    assert matrix.names_in('P("zero").sum(1).exp().add(I).mul(PI)') == {"P","I","PI"}
    assert matrix.names_in('F(2).add(given.a) + sin(PI)') == {"F","given","sin","PI"}
    assert matrix.names_in('0 /* fDist(5) */ + "abs(42)" + sum') == set()
    assert matrix.names_in('0 # fDist(5)\n+ "abs(42)" + sum') == set()
    assert len(data["controls"]) == 199 and all(c["state"]=="pass" for c in data["controls"])
    assert data["cases"] == []
    assert all(c["code"] in (*CHECK_NAMES, *matrix.METHODS) for c in data["controls"])
    ca = matrix.build("us-ca.ccssm-2013")
    assert not list(matrix.case_failures(ca["cases"], ca["controls"], answer_box=ca["answerBox"]))
    assert not list(matrix.mismatches(ca))
    fl_ops = {e["helper"]: e["examples"] for e in data["operations"]}
    assert all(e["examples"] >= fl_ops[e["helper"]] for e in ca["operations"])
    matrix.export(data,tmp_path)
    with (tmp_path/"operations.csv").open(encoding="utf-8-sig") as fp:
        assert [r["helper"] for r in csv.DictReader(fp)]==list(CHECK_NAMES)
    with (tmp_path/"controls.csv").open(encoding="utf-8-sig") as fp:
        assert len(list(csv.DictReader(fp))) == 199
    data["controls"][0]["rust"]["pass"]=False
    assert any(data["controls"][0]["source"] in f for f in matrix.failures(data))
    covered[0]["passed"]=0
    assert any(covered[0]["helper"] in f for f in matrix.failures(data))


def test_parent_summary_counts_benchmarks_once_and_keeps_review_visible(tmp_path):
    import csv
    import lookup

    data = matrix.build()
    standards = matrix.catalog()["standards"]
    summaries = data["standards"]
    assert len(standards) == 144
    assert [r["standard"] for r in summaries] == list(standards)
    assert sum(r["benchmarks"] for r in summaries) == len(data["rows"])
    for group in summaries:
        rows = [b for b in data["rows"] if b["standard"] == group["standard"]]
        assert group["summary"] == standards[group["standard"]]
        assert group["benchmarks"] == len(rows)
        assert group["passed"] == 0 and group["reviewOnly"] == 0 and group["withReview"] == 0
        assert group["na"] == 0 and group["applicable"] == len(rows) * len(data["forms"])
        for form in data["forms"]:
            assert group[form] == 0
    fl_dir = tmp_path / "fl"
    matrix.export(data, fl_dir)
    with (fl_dir / "standards.csv").open(encoding="utf-8-sig") as fp:
        assert [r["standard"] for r in csv.DictReader(fp)] == list(standards)

    # Live California exercises populated parent summaries, mixed pass+review, and reviewOnly counts.
    ca = matrix.build("us-ca.ccssm-2013")
    ca_standards = matrix.catalog("us-ca.ccssm-2013")["standards"]
    ca_summaries = ca["standards"]
    assert [r["standard"] for r in ca_summaries] == list(ca_standards)
    assert sum(r["benchmarks"] for r in ca_summaries) == len(ca["rows"])
    for row in ca["rows"]:
        assert row["reviewForms"] == [form for form in ca["forms"]
            if any(ca["cases"][i]["form"] == form and ca["cases"][i]["review"] for i in row["examples"])]
    for group in ca_summaries:
        rows = [b for b in ca["rows"] if b["standard"] == group["standard"]]
        assert group["benchmarks"] == len(rows)
        assert group["passed"] == sum("pass" in r["cells"].values() for r in rows)
        assert group["reviewOnly"] == sum(bool(r["examples"]) and all(ca["cases"][i]["state"] == "review" for i in r["examples"]) for r in rows)
        assert group["withReview"] == sum(any(ca["cases"][i]["review"] for i in r["examples"]) for r in rows)
        assert group["na"] == sum(len(r["naReasons"]) for r in rows)
        assert group["applicable"] == len(rows) * len(ca["forms"]) - group["na"]
        for form in ca["forms"]:
            assert group[form] == sum(r["cells"][form] == "pass" for r in rows)
    assert sum(r["na"] for r in ca_summaries) == len(ca["notApplicable"]) > 0
    assert any(r["withReview"] > r["reviewOnly"] for r in ca_summaries)
    assert any(r["passed"] > 0 for r in ca_summaries)
    ca_dir = tmp_path / "ca"
    matrix.export(ca, ca_dir)
    with (ca_dir / "standards.csv").open(encoding="utf-8-sig") as fp:
        assert [r["standard"] for r in csv.DictReader(fp)] == list(ca_standards)


def test_method_pairs_are_attributed_to_the_receiver_and_not_an_argument(tmp_path):
    import csv

    # Look only at actual receiver calls in checked programs. A shared
    # method name alone cannot transfer a pass between mathematical types.
    assert matrix.methods_in('Point(1,2).add(Vector(2,3)).length()') == {"Point.add"}
    assert matrix.methods_in('P("Data([1]).median()").div(P("x-1")).top()') == {"P.div", "P.div.top"}
    assert matrix.methods_in('/* Matrix([[1]]).rank() */ Data([F(1).add(2)]).mean()') == {"Data.mean","F.add"}
    assert matrix.methods_in('asin.all(0).within(0,PI)') == {"asin.all"}
    assert matrix.methods_in('Data([1,2]).mean + 1') == set()
    data = matrix.build()
    methods = {r["helper"]:r for r in data["methods"]}
    assert set(methods) == set(matrix.METHODS)
    assert len(methods) >= 150
    covered = {name: r for name, r in methods.items() if r["passed"] > 0}
    assert len(covered) >= 188
    assert all(r["passed"] == r["examples"] > 0 for r in covered.values())
    for name, row in covered.items():
        assert name in matrix.methods_in(row["dsl"])
        assert row["dsl"] and row["answer"] != row["reject"]
    matrix.export(data, tmp_path)
    with (tmp_path / "methods.csv").open(encoding="utf-8-sig") as fp:
        assert [r["helper"] for r in csv.DictReader(fp)] == list(methods)
    with (tmp_path / "controls.csv").open(encoding="utf-8-sig") as fp:
        assert [r["code"] for r in csv.DictReader(fp)] == [c["code"] for c in data["controls"]]
    methods["Matrix.transpose"]["passed"] = 0
    assert any("Matrix.transpose" in f for f in matrix.failures(data))


def test_ma7_ar2_pairs_use_both_solvers_and_require_a_finished_answer(tmp_path):
    (tmp_path / "g7-linear.tsv").write_text(G7_LINEAR_TSV, encoding="utf-8")
    new = matrix.load_cases(tmp_path, {"MA.7.AR.2.1", "MA.7.AR.2.2"})
    assert {r["form"] for r in new if r["code"] == "MA.7.AR.2.1"} == {"direct", "missing", "backwards", "compare", "mistake", "most", "always", "cases"}
    assert {r["form"] for r in new if r["code"] == "MA.7.AR.2.2"} == {"direct", "missing", "backwards", "compare", "mistake"}
    assert all("isolate(" in r["dsl"] or "solve_ineq(" in r["dsl"] for r in new)
    results = matrix.execute(new)
    assert all(r["state"] == "pass" for r in results), results
    solved = [r for r in results if r["rule"].startswith("isolated:")]
    assert len(solved) >= 8
    assert not any(r["review"] for r in new)


@pytest.mark.answer_box
def test_with_the_answer_box_on_ma7_ar2_refuses_an_unfinished_answer(tmp_path):
    (tmp_path / "g7-linear.tsv").write_text(G7_LINEAR_TSV, encoding="utf-8")
    entries = matrix.load_cases(tmp_path, {"MA.7.AR.2.1", "MA.7.AR.2.2"})
    solved = [r for r in entries if r["rule"].startswith("isolated:")]
    results = matrix.execute(solved)
    assert len(results) >= 8 and all(r["rust"]["exclusions"] for r in results), results


def test_another_frameworks_standards_are_the_rows_and_its_wording_stays_off_the_page_where_its_terms_say(tmp_path):
    import lookup
    california = lookup.catalog("us-ca.ccssm-2013")
    data = matrix.build("us-ca.ccssm-2013")
    assert [row["code"] for row in data["rows"]] == [entry["code"] for entry in california.entries if entry["kind"] == "standard"]
    assert data["cases"] and data["notApplicable"]
    assert not list(matrix.case_failures(data["cases"], data["controls"], answer_box=data["answerBox"]))
    assert not list(matrix.mismatches(data))
    # Uncovered California standards stay honestly untested (no fabricated credit).
    uncovered = [row for row in data["rows"] if not row["examples"] and not row["naReasons"]]
    assert uncovered and all(list(row["cells"].values()) == ["untested"] * len(matrix.FORMS) for row in uncovered)
    assert not any(row["summary"] for row in data["rows"]) and data["source"]["name"] == california.name
    assert data["fingerprints"]["catalog"] == matrix.hashlib.sha256((lookup.STANDARDS / "us-ca.ccssm-2013.json").read_bytes()).hexdigest()
    matrix.export(data, tmp_path)
    page = (tmp_path / "index.html").read_text(encoding="utf-8")
    assert "Florida" not in page.split("const data =")[0] and california.name in page


def test_each_row_links_to_its_standard_where_its_catalog_does():
    import lookup
    for framework in lookup.installed():
        book = lookup.catalog(framework)
        linked = {entry["code"]: book.link(entry) for entry in book.entries}
        rows = matrix.catalog(framework)["benchmarks"]
        assert rows and all(row["link"] == linked[row["code"]] for row in rows), framework
    first = matrix.catalog()["benchmarks"][0]
    assert first["code"] == "MA.K.NSO.1.1" and first["page"] == 18 and first["link"].endswith(".pdf#page=18")


def test_a_framework_sharing_floridas_codes_borrows_none_of_its_cases_or_not_applicable_cells(tmp_path, monkeypatch):
    """A framework's cases and not-applicable cells are its own: the same code in another framework is another standard."""
    import shutil
    import lookup
    folder = tmp_path / "standards"
    shutil.copytree(lookup.STANDARDS, folder)
    same = "us-xx.same-codes-2026"
    florida = json.loads((folder / f"{lookup.FLORIDA}.json").read_text(encoding="utf-8"))
    (folder / f"{same}.json").write_text(json.dumps(dict(florida, id=same, name="Same Codes Mathematics", short_name="Same codes")),
                                         encoding="utf-8")
    index = json.loads((folder / "index.json").read_text(encoding="utf-8"))
    (folder / "index.json").write_text(json.dumps(dict(index, frameworks=index["frameworks"] + [same])), encoding="utf-8")
    monkeypatch.setattr(lookup, "STANDARDS", folder)
    lookup._index.cache_clear()
    try:
        assert {entry["code"] for entry in lookup.catalog(same).entries} == {entry["code"] for entry in lookup.catalog(lookup.FLORIDA).entries}
        data = matrix.build(same)
    finally:
        lookup._index.cache_clear()
    assert len(data["rows"]) == 635 and not data["cases"] and not data["notApplicable"]
    assert all(list(row["cells"].values()) == ["untested"] * len(matrix.FORMS) for row in data["rows"])
    # Even when Florida has a case and a not-applicable cell, the same-code framework borrows neither cases nor N/A.
    fl_root = tmp_path / "fl_data"
    fw_dir = fl_root / "tools" / "standard_audit" / "frameworks"
    v_dir = fl_root / "tests" / "verification"
    na_dir = fl_root / "tests" / "applicability"
    fw_dir.mkdir(parents=True)
    shutil.copy2(matrix.ROOT / "tools" / "standard_audit" / "frameworks" / f"{lookup.FLORIDA}.manifest.json", fw_dir)
    shutil.copy2(matrix.ROOT / "tools" / "standard_audit" / "capability_routes.tsv", fl_root / "tools" / "standard_audit")
    v_dir.mkdir(parents=True)
    na_dir.mkdir(parents=True)
    (na_dir / "temp.tsv").write_text("code\tform\treason\nMA.K.NSO.1.1\tpattern\tCounting a set names no continuing pattern.\n", encoding="utf-8")
    (v_dir / "temp.tsv").write_text("\t".join(matrix.FIELDS) + "\nMA.K.NSO.1.1\tdirect\tcount\tWhat is 1 + 1?\t2\t3\t1+1\n", encoding="utf-8")
    monkeypatch.setattr(lookup, "STANDARDS", folder)
    lookup._index.cache_clear()
    try:
        fl_with_case = matrix.build(lookup.FLORIDA, root=fl_root, standards_dir=folder)
        same_with_fl = matrix.build(same, root=fl_root, standards_dir=folder)
    finally:
        lookup._index.cache_clear()
    assert len(fl_with_case["cases"]) == len(fl_with_case["notApplicable"]) == 1
    assert fl_with_case["rows"][0]["cells"]["direct"] == "pass" and fl_with_case["rows"][0]["cells"]["pattern"] == "na"
    assert not same_with_fl["cases"] and not same_with_fl["notApplicable"]


@pytest.mark.browser
def test_a_cell_whose_code_has_a_section_sign_opens_from_its_address_and_from_a_click(tmp_path):
    from test_pages_in_browser import open_page
    data = matrix.build("us-tx.teks-math-2025")
    first = data["rows"][0]
    matrix.export(data, tmp_path)
    page = tmp_path / "index.html"
    script = """
    <script>
    (() => {
      const root = document.documentElement;
      const check = (ok, name) => { if (ok) root.setAttribute("data-kit-" + name, "yes"); };
      const code = CODE, link = LINK;
      const open = () => document.querySelector("dialog[open]") && document.getElementById("identifier").textContent === code + " · Direct";
      check(open() && document.querySelector("#detail a[href='" + link + "']"), "address");
      document.querySelector("button.close").click();
      // A code with a slash and a percent sign in it is read back whole.
      const odd = route("7/2%(a)", "missing").split("/");
      check(odd.length === 2 && decodeURIComponent(odd[0]) === "7/2%(a)" && odd[1] === "missing", "odd");
      location.hash = "";
      setTimeout(() => {
        document.querySelector("tbody button").click();
        setTimeout(() => {
          check(open() && decodeURIComponent(location.hash.slice(1).split("/")[0]) === code, "click");
          location.hash = "#%E0%A4%A/direct";
          setTimeout(() => check(true, "malformed"), 100);
        }, 100);
      }, 100);
    })();
    </script>
    """.replace("CODE", json.dumps(first["code"])).replace("LINK", json.dumps(first["link"]))
    page.write_text(page.read_text().replace("</html>", script + "</html>"))
    # The address as the page writes it, with encodeURIComponent: § and the rest escaped, the brackets kept.
    address = "/".join(quote(part, safe="!~*'()") for part in (first["code"], "direct"))
    assert "%C2%A7" in address
    results, errors, _ = open_page(page.as_uri() + "#" + address)
    assert not errors, errors
    assert results == dict.fromkeys(("address", "odd", "click", "malformed"), "yes"), (first["code"], results)


@pytest.fixture(scope="module")
def built():
    """Florida's matrix and California's, built once: each test changes only its own copy."""
    return {lookup_id: matrix.build(lookup_id) for lookup_id in (matrix.lookup.FLORIDA, "us-ca.ccssm-2013")}


def downloads(out):
    """Every file the exported page offers for download, read back: each CSV's header and rows."""
    import csv
    import re
    page = (out / "index.html").read_text(encoding="utf-8")
    found = {}
    for name in sorted(set(re.findall(r'<a download href="([^"]+)"', page))):
        assert (out / name).is_file(), f"the page links {name}, which the export did not write"
        if name.endswith(".csv"):
            with (out / name).open(encoding="utf-8-sig", newline="") as fp:
                reader = csv.DictReader(fp)
                found[name] = (reader.fieldnames, list(reader))
    return found


def held_to_its_evidence(out, data):
    """Each download is the evidence.json beside it, row for row, and none is another framework's."""
    files = downloads(out)
    assert json.loads((out / "evidence.json").read_text(encoding="utf-8")) == data
    lists = {"matrix.csv": data["rows"], "grades.csv": data["grades"], "standards.csv": data["standards"],
             "forms.csv": data["totals"], "operations.csv": data["operations"], "methods.csv": data["methods"],
             "cases.csv": data["cases"], "controls.csv": data["controls"], "not_applicable.csv": data["notApplicable"]}
    assert set(files) == set(lists), sorted(files)
    for name, records in lists.items():
        header, rows = files[name]
        assert header, f"{name} has no header"
        assert len(rows) == len(records), (name, len(rows), len(records))
    assert [r["code"] for r in files["matrix.csv"][1]] == [r["code"] for r in data["rows"]]
    assert [r["source"] for r in files["cases.csv"][1]] == [c["source"] for c in data["cases"]]
    assert [r["source"] for r in files["controls.csv"][1]] == [c["source"] for c in data["controls"]]
    assert [(r["code"], r["form"], r["reason"]) for r in files["not_applicable.csv"][1]] == [
        (e["code"], e["form"], e["reason"]) for e in data["notApplicable"]]
    return {name: header for name, (header, _) in files.items()}


def test_each_export_offers_only_its_own_frameworks_files_in_a_fresh_or_a_reused_folder(tmp_path, built):
    import copy
    import lookup
    florida = copy.deepcopy(built[lookup.FLORIDA])
    california = copy.deepcopy(built["us-ca.ccssm-2013"])
    early = matrix.build(lookup.EARLY)
    assert not florida["cases"] and not florida["notApplicable"] and not early["cases"] and not early["notApplicable"]
    assert california["cases"] and california["notApplicable"]
    headers = {}
    for order, (first, second) in enumerate([(california, florida), (florida, california), (california, early), (early, california)]):
        alone = tmp_path / f"fresh-{order}"
        matrix.export(second, alone)
        headers[order] = held_to_its_evidence(alone, second)
        shared = tmp_path / f"shared-{order}"
        matrix.export(first, shared)
        matrix.export(second, shared)
        assert held_to_its_evidence(shared, second) == headers[order]
    # A file with no rows still says what its columns are: the same columns whichever framework wrote it.
    assert headers[0] == headers[1] == headers[2] == headers[3]
    # What the export leaves untested stays reported: Early Learning and uncovered CA standards have no examples.
    assert any("has no examples" in line for line in matrix.failures(early))
    assert any("has no examples" in line for line in matrix.failures(california))


def test_the_fingerprints_follow_the_evidence_each_framework_reads_and_the_shared_controls(tmp_path, monkeypatch):
    import shutil
    import lookup
    other = "us-ca.ccssm-2013"
    edition = str(lookup.catalog(other).data["edition"])
    code = next(e["code"] for e in lookup.catalog(other).entries if e["kind"] == "standard")
    data_root = tmp_path / "data"
    fw_dir = data_root / "tools" / "standard_audit" / "frameworks"
    cases = data_root / "tests" / "verification" / "ca"
    rules = data_root / "tests" / "applicability" / "ca"
    fw_dir.mkdir(parents=True)
    cases.mkdir(parents=True)
    rules.mkdir(parents=True)
    manifest = fw_dir / f"{other}.manifest.json"
    routes = fw_dir / f"{other}.routes.tsv"
    review = fw_dir / f"{other}.review.json"
    attestations = fw_dir / f"{other}.attestations.json"
    manifest.write_text(json.dumps({
        "schema_version": 1,
        "framework": other,
        "edition": edition,
        "routes": f"tools/standard_audit/frameworks/{other}.routes.tsv",
        "review": f"tools/standard_audit/frameworks/{other}.review.json",
        "attestations": f"tools/standard_audit/frameworks/{other}.attestations.json",
        "verification_dir": "tests/verification/ca",
        "applicability_dir": "tests/applicability/ca",
    }), encoding="utf-8")
    routes.write_text("code\ttargets\treview\n", encoding="utf-8")
    review.write_text("{}\n", encoding="utf-8")
    attestations.write_text(json.dumps({
        "schema_version": 1, "framework": other, "edition": edition, "decisions": {},
    }), encoding="utf-8")
    (cases / "ca.tsv").write_text("\t".join(matrix.FIELDS) + f"\n{code}\tdirect\tcount\tHow many?\t4\t3\t2+2\n", encoding="utf-8")
    (rules / "ca.tsv").write_text(f"code\tform\treason\n{code}\tcases\tNo case split in this example.\n", encoding="utf-8")
    controls = tmp_path / "operations"
    shutil.copytree(matrix.CONTROLS, controls)
    monkeypatch.setattr(matrix, "CONTROLS", controls)
    nothing = lookup.EARLY
    prints = lambda: {
        lookup.FLORIDA: matrix.fingerprints(lookup.FLORIDA),
        other: matrix.fingerprints(other, root=data_root, standards_dir=lookup.STANDARDS),
        nothing: matrix.fingerprints(nothing, root=data_root, standards_dir=lookup.STANDARDS),
    }
    start = prints()
    assert start == prints(), "the same files give the same fingerprints"
    assert start[other]["fixtures"] != start[lookup.FLORIDA]["fixtures"]
    assert start[lookup.FLORIDA]["fixtures"] == start[nothing]["fixtures"]
    assert start[lookup.FLORIDA]["applicability"] == start[nothing]["applicability"] != start[other]["applicability"]
    for fw_fps in start.values():
        assert all(k in fw_fps and len(fw_fps[k]) == 64 for k in matrix.REQUIRED_FINGERPRINTS)
    built_ca = matrix.build(other, root=data_root, standards_dir=lookup.STANDARDS)
    assert built_ca["rows"][0]["cells"]["direct"] == "pass" and built_ca["rows"][0]["cells"]["cases"] == "na"
    assert built_ca["fingerprints"] == start[other]

    def changed(edit):
        before = prints()
        edit()
        after = prints()
        return {f: sorted(k for k in after[f] if after[f][k] != before[f][k]) for f in after}

    edit = lambda path, old, new: path.write_text(path.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")
    assert changed(lambda: edit(cases / "ca.tsv", "2+2", "1+3")) == {lookup.FLORIDA: [], other: ["fixtures"], nothing: []}
    assert changed(lambda: edit(rules / "ca.tsv", "this example", "this standard")) == {
        lookup.FLORIDA: [], other: ["applicability"], nothing: []}
    assert changed(lambda: manifest.write_text(manifest.read_text(encoding="utf-8") + "\n", encoding="utf-8")) == {
        lookup.FLORIDA: [], other: ["manifest"], nothing: []}
    assert changed(lambda: routes.write_text(routes.read_text(encoding="utf-8") + "\n", encoding="utf-8")) == {
        lookup.FLORIDA: [], other: ["routes"], nothing: []}
    assert changed(lambda: review.write_text("{ }\n", encoding="utf-8")) == {
        lookup.FLORIDA: [], other: ["review"], nothing: []}
    assert changed(lambda: attestations.write_text(attestations.read_text(encoding="utf-8") + "\n", encoding="utf-8")) == {
        lookup.FLORIDA: [], other: ["attestations"], nothing: []}
    shared = sorted(controls.glob("*.tsv"))[0]
    assert changed(lambda: shared.write_text(shared.read_text(encoding="utf-8") + "\n", encoding="utf-8")) == {
        lookup.FLORIDA: ["fixtures"], other: ["fixtures"], nothing: ["fixtures"]}


def test_failures_rebuilds_every_cell_from_the_evidence_and_names_each_that_differs(built):
    import copy
    california = copy.deepcopy(built["us-ca.ccssm-2013"])
    honest = list(matrix.failures(california))
    assert honest and all("has no examples" in line or "has no passing example" in line or "no passing" in line
                          for line in honest), [line for line in honest if "no examples" not in line][:5]
    row = next(r for r in california["rows"] if r["examples"] and any(s == "untested" for s in r["cells"].values()))
    untested = next(f for f, state in row["cells"].items() if state == "untested")
    na = next(r for r in california["rows"] if r["naReasons"])
    na_form = next(iter(na["naReasons"]))
    mixed = next(r for r in california["rows"] if r["reviewForms"])
    other_row = next(r for r in california["rows"] if r["examples"] and r["code"] != row["code"])
    edits = {
        "a false pass": lambda d: d["rows"][d["rows"].index(row)]["cells"].__setitem__(untested, "pass"),
        "a not-applicable cell shown untested": lambda d: d["rows"][d["rows"].index(na)]["cells"].__setitem__(na_form, "untested"),
        "a changed reason": lambda d: d["rows"][d["rows"].index(na)]["naReasons"].__setitem__(na_form, "Another reason."),
        "a dropped review": lambda d: d["rows"][d["rows"].index(mixed)].__setitem__("reviewForms", []),
        "a case shown under another standard": lambda d: (d["rows"][0]["examples"].append(other_row["examples"][0])),
        "a case left out": lambda d: d["rows"][d["rows"].index(row)]["examples"].pop(),
        "a changed code": lambda d: d["rows"][d["rows"].index(row)].__setitem__("code", "CA.BAD.99"),
        "a dropped form total": lambda d: d["totals"].pop(),
        "empty totals": lambda d: d.__setitem__("totals", []),
        "a duplicate not-applicable record": lambda d: d["notApplicable"].insert(
            0, dict(d["notApplicable"][0], reason="A conflicting duplicate reason.")),
        "a fabricated operation count": lambda d: d["operations"][0].__setitem__("passed", 999999),
        "a fabricated method count": lambda d: d["methods"][0].__setitem__("examples", 999999),
        "a dropped operations list": lambda d: d.pop("operations"),
        "a dropped totals list": lambda d: d.pop("totals"),
        "a dropped grades list": lambda d: d.pop("grades"),
        "a dropped standards list": lambda d: d.pop("standards"),
        "a dropped notApplicable list": lambda d: d.pop("notApplicable"),
        "a false passing case state": lambda d: d["cases"][0]["rust"].__setitem__("key", False),
    }
    for what, edit in edits.items():
        data = copy.deepcopy(california)
        edit(data)
        found = list(matrix.failures(data))
        assert set(found) - set(honest), f"{what} was not caught"
    # Dropping everything down to cases alone cannot evade full report validation.
    assert list(matrix.failures({"cases": california["cases"]}))
    # Case-only callers check individual cases and controls without fabricating a full report.
    assert not list(matrix.case_failures(california["cases"], california["controls"], answer_box=california["answerBox"]))
    bad_case = copy.deepcopy(california["cases"][0])
    bad_case["rust"]["pass"] = False
    assert list(matrix.case_failures([bad_case]))
    fake_pass = copy.deepcopy(california["cases"][0])
    fake_pass["rust"]["wrongKey"] = False
    assert list(matrix.case_failures([fake_pass]))
    # Live zero-case Florida has zero mismatches/case_failures and still catches a made-up N/A cell.
    florida = copy.deepcopy(built[matrix.lookup.FLORIDA])
    assert not list(matrix.mismatches(florida))
    assert not list(matrix.case_failures(florida["cases"], florida["controls"], answer_box=florida["answerBox"]))
    fl_code, fl_form, fl_reason = florida["rows"][0]["code"], "pattern", "A made-up reason for this cell."
    fl_cell = copy.deepcopy(florida)
    fl_cell["rows"][0]["cells"][fl_form] = "na"
    assert list(matrix.mismatches(fl_cell)), "a cell said to be not applicable with no record"
    fl_row = copy.deepcopy(florida)
    fl_row["rows"][0]["naReasons"][fl_form] = fl_reason
    assert list(matrix.mismatches(fl_row)), "a reason no record gives"
    fl_record = copy.deepcopy(florida)
    fl_record["notApplicable"].append(dict(source="none.tsv#2", code=fl_code, form=fl_form, reason=fl_reason))
    assert list(matrix.mismatches(fl_record)), "a record no cell shows"
    fl_drop = copy.deepcopy(florida)
    fl_drop.pop("notApplicable")
    assert list(matrix.mismatches(fl_drop))


def test_every_installed_catalog_exports_clean_headers_in_fresh_and_reused_folders(tmp_path, built):
    import copy
    import lookup
    florida = copy.deepcopy(built[lookup.FLORIDA])
    fl_dir = tmp_path / "fl"
    matrix.export(florida, fl_dir)
    fl_headers = held_to_its_evidence(fl_dir, florida)
    for fw in lookup.installed():
        if fw == lookup.FLORIDA:
            continue
        other = copy.deepcopy(built[fw]) if fw in built else matrix.build(fw)
        fresh = tmp_path / f"fresh-{fw}"
        matrix.export(other, fresh)
        assert held_to_its_evidence(fresh, other) == fl_headers
        reused = tmp_path / f"reused-{fw}"
        matrix.export(florida, reused)
        matrix.export(other, reused)
        assert held_to_its_evidence(reused, other) == fl_headers


def test_dsl_registry_is_reconciled_bidirectionally_and_keeps_support_distinct_from_evidence():
    import re
    import pack_file

    builtins_rs = (matrix.ROOT / "rust" / "crates" / "math-engine-dsl" / "src" / "builtins.rs").read_text(encoding="utf-8")
    arity_block = builtins_rs.split("const ARITY")[1].split("const FLAGS")[0]
    all_names = sorted(set(re.findall(r'"([^"]+)"', arity_block)))
    rust_plain = {n for n in all_names if "." not in n}
    rust_static = {n for n in all_names if "." in n and not n.startswith(".")}
    rust_methods = {n[1:] for n in all_names if n.startswith(".")}

    reg = pack_file.schema()["dsl_registry"]
    constants = set(reg["constants"])
    context_objs = {"figure", "given"}
    context_fns = set(reg["context"]) - context_objs
    core = set(reg["core_verified"])
    utilities = set(reg["public_utilities"])
    school = set(reg["public_school_helpers"])
    aliases = set(reg["aliases"])
    # Disjoint partition of every plain builtin in Rust with zero omissions and zero stale names.
    buckets = [core, context_fns, utilities, school, aliases]
    for i, a in enumerate(buckets):
        for b in buckets[i + 1:]:
            assert not (a & b), f"duplicate registry classification: {a & b}"
    assert core | context_fns | utilities | school | aliases == rust_plain
    assert core | constants | context_objs | context_fns == set(pack_file.CHECK_NAMES)

    # Static methods and receiver method spellings match Rust builtins bidirectionally.
    assert set(reg["static_methods"]) == set(matrix.STATIC) == rust_static
    matrix_methods = {m.rsplit(".", 1)[1] for m in matrix.METHODS if m not in matrix.STATIC}
    unindexed = set(reg["unindexed_methods"])
    assert not (matrix_methods & unindexed)
    assert matrix_methods | unindexed == rust_methods

    # Support/mentions are strictly distinct from verified matrix evidence:
    # quoted strings, comments, bare non-calls, wrong receivers, and unindexed helpers are never credited.
    assert matrix.names_in('/* mean([1, 2]) */ # sum([1, 2])\n"sin(0)" + sin + mean([1, 2])') == set()
    assert matrix.methods_in('Point(1, 2).transpose() + Data([1, 2]).count() + "Matrix([[1]]).det()"') == set()
    assert not (set(matrix.METHODS) & {f"{recv}.{m}" for m, recv in reg["unindexed_methods"].items()})


def test_provenance_covers_active_grader_wasm_answer_box_mode_and_refuses_stale_reports(tmp_path, monkeypatch, built):
    import copy
    import shutil
    import lookup

    # Copy active grader and engine artifacts to temporary fixtures so each input can be mutated independently.
    engine_wasm = tmp_path / "math_engine.wasm"
    grader_js = tmp_path / "grader.js"
    grader_wasm = tmp_path / "math_grader.wasm"
    shutil.copyfile(matrix.ROOT / "web/wasm/math_engine.wasm", engine_wasm)
    shutil.copyfile(matrix.ROOT / "web/grader.js", grader_js)
    shutil.copyfile(matrix.ROOT / "web/wasm/math_grader.wasm", grader_wasm)

    other = "us-ca.ccssm-2013"
    edition = str(lookup.catalog(other).data["edition"])
    code = next(e["code"] for e in lookup.catalog(other).entries if e["kind"] == "standard")
    data_root = tmp_path / "data"
    fw_dir = data_root / "tools" / "standard_audit" / "frameworks"
    cases_dir = data_root / "tests" / "verification" / "ca"
    na_dir = data_root / "tests" / "applicability" / "ca"
    controls_dir = tmp_path / "controls"
    fw_dir.mkdir(parents=True)
    cases_dir.mkdir(parents=True)
    na_dir.mkdir(parents=True)
    manifest = fw_dir / f"{other}.manifest.json"
    routes = fw_dir / f"{other}.routes.tsv"
    review = fw_dir / f"{other}.review.json"
    attestations = fw_dir / f"{other}.attestations.json"
    manifest.write_text(json.dumps({
        "schema_version": 1,
        "framework": other,
        "edition": edition,
        "routes": f"tools/standard_audit/frameworks/{other}.routes.tsv",
        "review": f"tools/standard_audit/frameworks/{other}.review.json",
        "attestations": f"tools/standard_audit/frameworks/{other}.attestations.json",
        "verification_dir": "tests/verification/ca",
        "applicability_dir": "tests/applicability/ca",
    }), encoding="utf-8")
    routes.write_text("code\ttargets\treview\n", encoding="utf-8")
    review.write_text("{}\n", encoding="utf-8")
    attestations.write_text(json.dumps({
        "schema_version": 1, "framework": other, "edition": edition, "decisions": {},
    }), encoding="utf-8")
    (cases_dir / "ca.tsv").write_text("\t".join(matrix.FIELDS) + f"\n{code}\tdirect\tcount\tHow many?\t4\t3\t2+2\n", encoding="utf-8")
    (na_dir / "ca.tsv").write_text(f"code\tform\treason\n{code}\tcases\tNo case split in this example.\n", encoding="utf-8")
    shutil.copytree(matrix.CONTROLS, controls_dir)

    monkeypatch.setattr(matrix, "WASM", engine_wasm)
    monkeypatch.setattr(matrix, "GRADER", grader_js)
    monkeypatch.setattr(matrix, "GRADER_WASM", grader_wasm)
    monkeypatch.setattr(matrix, "CONTROLS", controls_dir)

    # Build fresh provenance snapshot for Florida (answer_box=False) and California (answer_box=True).
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    fl_report = copy.deepcopy(built[lookup.FLORIDA])
    fl_report["fingerprints"] = matrix.fingerprints(lookup.FLORIDA)
    fl_report["answerBox"] = False
    assert all(k in fl_report["fingerprints"] and len(fl_report["fingerprints"][k]) == 64 for k in matrix.REQUIRED_FINGERPRINTS)
    assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA))

    # Toggling answer-box mode invalidates a report built under the other mode.
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    reasons = list(matrix.stale_reasons(fl_report, lookup.FLORIDA))
    assert any("answerBox" in r for r in reasons), reasons
    assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    # Mutating each runtime artifact independently makes the stored report stale.
    for key, target in (("wasm", engine_wasm), ("grader", grader_js), ("grader_wasm", grader_wasm)):
        before_bytes = target.read_bytes()
        try:
            target.write_bytes(before_bytes + b"\n// mutated")
            stale = list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))
            assert any(key in r for r in stale), (key, stale)
        finally:
            target.write_bytes(before_bytes)
        assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    # Framework-specific data mutations invalidate only the affected framework; shared controls invalidate both.
    ca_report = dict(
        copy.deepcopy(built[other]),
        fingerprints=matrix.fingerprints(other, root=data_root, standards_dir=lookup.STANDARDS),
        answerBox=True,
    )
    assert not list(matrix.stale_reasons(ca_report, other, answer_box=True, root=data_root, standards_dir=lookup.STANDARDS))
    (cases_dir / "ca.tsv").write_text("\t".join(matrix.FIELDS) + f"\n{code}\tdirect\tcount\tHow many?\t4\t3\t1+3\n", encoding="utf-8")
    assert any("fixtures" in r for r in matrix.stale_reasons(ca_report, other, answer_box=True, root=data_root, standards_dir=lookup.STANDARDS))
    assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    ca_report["fingerprints"] = matrix.fingerprints(other, root=data_root, standards_dir=lookup.STANDARDS)
    (na_dir / "ca.tsv").write_text(f"code\tform\treason\n{code}\tcases\tChanged applicability reason.\n", encoding="utf-8")
    assert any("applicability" in r for r in matrix.stale_reasons(ca_report, other, answer_box=True, root=data_root, standards_dir=lookup.STANDARDS))
    assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    for key, target, updated in (
        ("manifest", manifest, manifest.read_text(encoding="utf-8") + "\n"),
        ("routes", routes, routes.read_text(encoding="utf-8") + "\n"),
        ("review", review, "{ }\n"),
        ("attestations", attestations, attestations.read_text(encoding="utf-8") + "\n"),
    ):
        ca_report["fingerprints"] = matrix.fingerprints(other, root=data_root, standards_dir=lookup.STANDARDS)
        target.write_text(updated, encoding="utf-8")
        stale = list(matrix.stale_reasons(ca_report, other, answer_box=True, root=data_root, standards_dir=lookup.STANDARDS))
        assert any(key in r for r in stale), (key, stale)
        assert not list(matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    ca_report["fingerprints"] = matrix.fingerprints(other, root=data_root, standards_dir=lookup.STANDARDS)
    shared = sorted(controls_dir.glob("*.tsv"))[0]
    shared.write_text(shared.read_text(encoding="utf-8") + "\n", encoding="utf-8")
    assert any("fixtures" in r for r in matrix.stale_reasons(ca_report, other, answer_box=True, root=data_root, standards_dir=lookup.STANDARDS))
    assert any("fixtures" in r for r in matrix.stale_reasons(fl_report, lookup.FLORIDA, answer_box=False))

    # Under answerBox=True, dropping equivalent or exclusions on a case with also/avoid must be caught.
    with_also = copy.deepcopy(next(c for c in built[other]["cases"] if c.get("also")))
    with_also["rust"] = {**with_also["rust"], "pass": True, "key": True, "clean": True, "wrongKey": True,
                         "accepted": True, "rejected": True, "equivalent": False, "exclusions": True}
    assert list(matrix.case_failures([with_also], answer_box=True))
    with_avoid = copy.deepcopy(next(c for c in built[other]["cases"] if c.get("avoid")))
    with_avoid["rust"] = {**with_avoid["rust"], "pass": True, "key": True, "clean": True, "wrongKey": True,
                          "accepted": True, "rejected": True, "equivalent": True, "exclusions": False}
    assert list(matrix.case_failures([with_avoid], answer_box=True))

    # Dropping fingerprints or answerBox from a full report must fail mismatches().
    no_fp = copy.deepcopy(fl_report)
    no_fp.pop("fingerprints")
    assert list(matrix.mismatches(no_fp))
    no_box = copy.deepcopy(fl_report)
    no_box.pop("answerBox")
    assert list(matrix.mismatches(no_box))


def test_the_command_fails_on_a_fault_and_not_on_a_missing_example(monkeypatch, capsys, built):
    import copy

    florida = copy.deepcopy(built[matrix.lookup.FLORIDA])
    assert list(matrix.failures(florida)) and not list(matrix.faults(florida))
    monkeypatch.setattr(matrix, "build", lambda framework: florida)
    monkeypatch.setattr("sys.argv", ["verification_matrix.py", "--check"])
    assert matrix.main() == 0
    assert capsys.readouterr().err == ""
    florida["controls"][0]["rust"]["pass"] = False
    assert matrix.main() == 1
    assert florida["controls"][0]["source"] in capsys.readouterr().err

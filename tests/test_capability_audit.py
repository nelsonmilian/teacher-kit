"""Keep proposed routes, reviewed requirements and proofs of the Rust engine apart."""
import json
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.data("standards:us-fl.best-math-2025")

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import standards
sys.path.pop(0)


def test_proof_dependencies_are_shared_between_grades_without_promoting_proposals():
    data = standards.build()
    assert "capabilities" in data
    rows = {r["code"]:r for r in data["rows"]}
    plans = [r["plan"] for r in rows.values()]
    assert len(plans) == 635 and all(p["targets"] for p in plans)
    assert all(set(p["targets"]) <= data["capabilities"].keys() for p in plans)
    for code in ("MA.7.AR.2.1","MA.7.AR.2.2","MA.8.AR.2.1","MA.8.AR.2.2"):
        assert "linear.solve" in rows[code]["plan"]["linked"]
    assert "linear.ray" in rows["MA.8.AR.2.2"]["plan"]["linked"]
    assert "linear.ray" not in rows["MA.7.AR.2.2"]["plan"]["linked"]
    assert rows["MA.8.AR.2.3"]["plan"]["linked"] == ["roots.solve"]
    assert not rows["MA.912.AR.2.1"]["plan"]["linked"]
    # A pack links MA.6.AR.2.3 through multiply; linear.solve stays a target it does not link.
    assert rows["MA.6.AR.2.3"]["plan"]["linked"] == ["multiply"]
    assert rows["MA.6.AR.2.4"]["plan"]["linked"] == ["missing", "add", "multiply"]
    assert "linear.solve" not in rows["MA.6.AR.2.4"]["plan"]["linked"]
    from test_example_contract import LESSONS, PACKS
    assert {c for c, r in rows.items() if r["plan"]["linked"]} == LESSONS | set(PACKS)
    # A list of library facts that no proof uses is not evidence, so the map carries none.
    assert "imports" not in data["capabilities"]["trig"]
    assert not data["capabilities"]["trig"]["proofs"]


def test_planner_unions_proof_work_instead_of_counting_each_benchmark():
    data = standards.build()
    p = standards.work_plan(data, ["MA.7.AR.2","MA.8.AR.2","MA.7.AR.2.1"])
    assert len(p["benchmarks"]) == 5
    assert len(p["capabilities"]) == len(set(p["capabilities"]))
    assert p["capabilities"].index("linear.read") < p["capabilities"].index("linear.solve")
    assert len(p["proofs"]) < p["references"]
    assert p["proofs"].count("linear dispatch") == 1
    assert p["rust_record"] is False
    assert "linear dispatch" not in standards.work_plan(data, ["MA.912.AR.2.1"])["proofs"]
    assert "linear.solve" in standards.work_plan(data, ["MA.912.AR.2.1"])["capabilities"]
    assert "MA.7.AR.2.1" in data["capabilities"]["linear.step"]["linked"]
    with pytest.raises(ValueError, match="Unknown"):
        standards.work_plan(data, ["MA.7.AR.22"])


def test_plan_rejects_cycles_and_stale_or_missing_curriculum_rows(tmp_path, monkeypatch):
    cap = standards.capabilities
    for key, changes, match in [
        ("ROUTES", lambda rows: rows[:-1], "catalog"),
        ("ROUTES", lambda rows: rows+[rows[-1]], "Duplicate"),
        ("ROUTES", lambda rows: [s.replace("linear.solve", "unknown-proof") for s in rows], "Unknown"),
        ("ROUTES", lambda rows: [s.replace("graph", "certified") for s in rows], "Unknown"),
        ("REGISTRY", lambda rows: [s.replace("linear.read linear.row", "linear.solve linear.row") for s in rows], "Cycle"),
    ]:
        src = getattr(cap, key)
        broken = tmp_path/src.name
        broken.write_text("\n".join(changes(src.read_text().splitlines()))+"\n")
        with monkeypatch.context() as patch:
            patch.setattr(cap, key, broken)
            with pytest.raises(ValueError, match=match):
                standards.build()


def test_both_real_readers_have_a_whole_grammar_and_trailing_byte_control():
    from rust_proof import verify
    assert {"ReadBack","ReadAssignment","SpellAssignment","Dispatch","CheckedSteps","Recover"} <= set(
        verify.prerequisites("AllAssigned"))
    assert {"ReadBack","ReadRoot","PowerInput","PowerReal"} <= set(verify.prerequisites("AllRead"))
    assert {"AllRead","ReadAssignment"} <= {v["module"] for v in verify.controls()}


def test_offline_planner_expands_coverage_without_conferring_credit(tmp_path):
    import csv
    cap = standards.capabilities
    data = standards.checked_index()
    data["rows"][0]["summary"] = "</script><script>invalid()</script>"
    cap.export(data, tmp_path)
    html = (tmp_path/"capabilities.html").read_text()
    assert "/*INDEX*/" not in html and "<script>invalid()" not in html
    assert 'src="http' not in html
    assert "athlib" not in html and 'href="rust-proof.json"' not in html
    with (tmp_path/"benchmark-plan.csv").open() as f:
        rows = {r["code"]:r for r in csv.DictReader(f)}
    assert len(rows) == data["benchmarks"]
    from test_example_contract import LESSONS, PACKS
    assert {r["code"] for r in rows.values() if r["links"]} == set(standards._load_framework_review(standards.lookup.FLORIDA)).intersection(LESSONS | set(PACKS))
    # Packs link MA.6.AR.2.2 through add and MA.6.AR.2.3 through multiply; linear.solve stays unlinked
    # for both. A benchmark with only a candidate, such as MA.912.AR.2.1, has no links at all.
    for code in ("MA.6.AR.2.2", "MA.6.AR.2.3"):
        assert "linear.solve" in rows[code]["targets"].split() and rows[code]["links"]
        assert "linear.solve" not in rows[code]["links"].split()
    assert "linear.solve" in rows["MA.912.AR.2.1"]["targets"].split() and not rows["MA.912.AR.2.1"]["links"]
    assert "calculations" not in rows["MA.6.AR.2.2"]
    with (tmp_path/"capabilities.csv").open() as f:
        caps = {r["id"]:r for r in csv.DictReader(f)}
    assert len(caps) == len(data["capabilities"])
    assert int(caps["linear.solve"]["lesson_links"]) == 4
    assert int(caps["linear.solve"]["direct"]) > 4
    assert caps["add"]["rust_proofs"].split() == [
        "Kit.own_fractions_exact", "Kit.checked_sum", "Kit.checked_difference", "Kit.checked_same",
        "Kit.arith_grammar", "Kit.arith_eval", "Kit.arith_eval_fractions", "Kit.arith_digit_add", "Kit.subst_eval"]
    assert caps["multiply"]["rust_proofs"].split() == [
        "Kit.own_fractions_exact", "Kit.checked_product", "Kit.checked_quotient", "Kit.checked_zero_divisor",
        "Kit.checked_same", "Kit.arith_grammar", "Kit.arith_eval", "Kit.arith_eval_fractions", "Kit.subst_eval"]
    assert not caps["trig"]["rust_proofs"] and "library" not in caps["trig"]
    assert caps["linear.solve"]["rust_proofs"].split()[-7:] == [
        "Kit.answer_any_number", "Kit.answer_own_fractions", "Kit.own_fractions_exact", "Kit.lesson_own_fractions",
        "Kit.grade_seven", "Kit.compact_grade_seven", "Kit.undefined"]
    assert caps["linear.step"]["rust_proofs"].split() == [
        "Kit.each_step", "Kit.each_step_any_number", "Kit.each_step_own_fractions", "Kit.own_fractions_exact"]


@pytest.mark.browser
def test_offline_proof_map_collapses_duplicates_and_separates_unreviewed_work(tmp_path):
    from test_pages_in_browser import open_page

    index = standards.checked_index()
    standards.capabilities.export(index, tmp_path)
    file = tmp_path/"capabilities.html"
    test = """<script>
    (() => {
      const get = id => document.getElementById(id);
      const text = id => get(id).textContent;
      const click = id => get(id).click();
      const check = (what, ok) => document.documentElement.setAttribute("data-kit-"+what, ok ? "yes" : "no");
      const set = (name, value) => {get(name).value=value; get(name).dispatchEvent(new Event("input"))};
      check("initial",text("nBench")==="635" && !get("nCalc") &&
        [...get("evidence").options].map(o=>o.value).join()===",linked,review,open");
      get("rows").querySelector(".more").click();
      check("more",get("rows").querySelectorAll("details").length===80);
      click("allAR");
      check("all",text("nBench")==="17");
      click("algebra");
      check("shared",text("nBench")==="5" && text("nProof")==="31" && text("nRefs").startsWith("91 "));
      get("caps").querySelector("[data-cap='linear.solve']").click();
      check("uses",text("nBench")==="4" && text("focus").includes("4 proof links"));
      click("showAll");
      set("grade","8");
      check("grade",text("nBench")==="3");
      click("reset"); set("evidence","review");
      check("review",text("nBench")==="0" && text("nProof")==="0");
      set("query","MA.7.AR.2.1");
      check("empty",text("nBench")==="0" && text("rows").includes("No benchmarks"));
      click("reset"); set("query","MA.8.AR.2.3");
      get("rows").querySelector("summary").click();
      setTimeout(()=>{
        check("details",text("rows").includes("Still to check") && text("rows").includes("x^2=") &&
          get("rows").querySelector("a").href.endsWith("#page=95"));
        set("query","MA.7.AR.2.1");
        get("rows").querySelector("summary").click();
        setTimeout(()=>{
          const labels=[...get("rows").querySelectorAll(".inner")].map(e=>e.textContent).join(" ");
          check("checkers",labels.includes("Proved checkers its checks passed") && labels.includes("linear_solution_compact") &&
            labels.includes("5/6<=-2/3x") && labels.includes("Reader-reviewed criteria"));
          check("width",document.documentElement.scrollWidth<=innerWidth);
          set("query","MA.1.AR.2.2");
          const head=get("rows").querySelector("summary");
          head.click();
          setTimeout(()=>{
            const inner=get("rows").querySelector(".inner").textContent;
            check("rubric",head.textContent.includes("Reader rubric") && head.textContent.includes("Proof link") &&
              inner.includes("Reader-reviewed criteria") && inner.includes("explain · why: Shows that 6 and 4") &&
              inner.includes("link no proved claim"));
          },50);
        },50);
      },50);
    })();
    </script>"""
    file.write_text(file.read_text()+test)
    results, errors, _ = open_page(file.as_uri())
    assert not errors, errors
    assert results == dict.fromkeys("initial more all shared uses grade review empty details checkers width rubric".split(), "yes")


def test_every_florida_benchmark_keeps_its_review_record_and_planning_rows_keep_their_requirements():
    codes = {b["code"] for b in standards.catalog_entries()["benchmarks"]}
    assert set(standards._load_framework_review(standards.lookup.FLORIDA)) == codes
    plan = standards.capabilities.work_plan(standards.build(), ["MA.912.AR.2.1"])
    assert not plan["needs_review"] and plan["obligations"]["MA.912.AR.2.1"]["requires"]


def test_plan_shows_outstanding_obligations_without_duplicating_implementation_work():
    data = standards.build()
    plan = standards.work_plan(data, ["MA.7.AR.2", "MA.8.AR.2", "MA.6.AR.2.1"])
    assert plan["obligations"]["MA.7.AR.2.1"]["requires"][-1] == ["symbols","graph"]
    assert plan["obligations"]["MA.8.AR.2.2"]["requires"][-2:] == [["symbols"],["graph"]]
    assert "candidate" in plan["obligations"]["MA.6.AR.2.1"]["remaining"]
    assert "MA.6.AR.2.1" not in plan["bound"]["linear.row"]
    assert len(plan["bound"]["linear.solve"]) == 4
    assert "truth" not in plan["unproved"]
    assert "linear.solve" in plan["capabilities"]


def test_map_stands_alone_without_a_full_external_data_audit(tmp_path):
    files = {"standards.json", "capabilities.html", "capabilities.csv", "benchmark-plan.csv"}
    data = standards.export_map(tmp_path)
    assert {p.name for p in tmp_path.iterdir()} == files
    assert "mathlib" not in data and data["implementation"] is None
    assert json.loads((tmp_path/"standards.json").read_text()) == data


def test_the_order_of_proof_work_counts_benchmarks_whose_every_capability_is_proved():
    data = standards.build()
    caps = data["capabilities"]
    proved = {key for key, cap in caps.items() if cap["proofs"]}
    needs = [set(row["plan"]["needs"]) for row in data["rows"]]
    order = standards.capabilities.order(data)
    assert (order["proved"], order["complete"]) == (len(proved), sum(need <= proved for need in needs)) == (64, 471)
    steps = order["steps"]
    assert len(steps) == len(caps)-64 and proved.isdisjoint(step["id"] for step in steps)
    assert steps[-1]["complete"] == 635 and sum(step["added"] for step in steps) == 635-471
    have = set(proved)
    for step in steps[:6]:
        best = max(sum(need <= have | {key} for need in needs) for key in caps if key not in have)
        have.add(step["id"])
        assert step["complete"] == best == sum(need <= have for need in needs)
    assert [(step["id"], step["complete"]) for step in steps[:2]] == [("logic", 488), ("trig", 505)]


def _strip_rust_comments_and_tests(text: str) -> str:
    """Strip Rust // and /* */ comments and #[cfg(test)] items from production source text."""
    import re

    out = []
    i, n = 0, len(text)
    in_str = False
    while i < n:
        ch = text[i]
        if in_str:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            out.append(ch)
            i += 1
            continue
        if text.startswith("//", i):
            nl = text.find("\n", i)
            i = n if nl == -1 else nl
            continue
        if text.startswith("/*", i):
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        out.append(ch)
        i += 1
    no_comments = "".join(out)

    # Remove each #[cfg(test)] item (balanced {...} block or ;-terminated mod ...;).
    res = []
    pos = 0
    for m in re.finditer(r"#\[cfg\(test\)\]", no_comments):
        if m.start() < pos:
            continue
        res.append(no_comments[pos:m.start()])
        j = m.end()
        # Skip attribute whitespace and additional attributes.
        while j < len(no_comments):
            if no_comments[j] == ";":
                j += 1
                break
            if no_comments[j] == "{":
                depth = 1
                j += 1
                while j < len(no_comments) and depth > 0:
                    if no_comments[j] == "{":
                        depth += 1
                    elif no_comments[j] == "}":
                        depth -= 1
                    j += 1
                break
            j += 1
        pos = j
    res.append(no_comments[pos:])
    return "".join(res)


def test_runtime_enforced_capabilities_have_live_callers_and_no_dead_wrappers():
    import re
    from rust_proof import verify

    cap_mod = standards.capabilities
    root = Path(__file__).resolve().parents[1]
    crates = root / "rust/crates"
    non_school_prod = {}
    for p in sorted(crates.rglob("*.rs")):
        rel = str(p.relative_to(root))
        parts = p.parts
        if ("/school/" in rel or p.name == "school.rs"
                or "tests" in parts or p.name.endswith("_tests.rs") or p.name == "tests.rs"):
            continue
        non_school_prod[rel] = _strip_rust_comments_and_tests(p.read_text(encoding="utf8"))

    all_runtime = "\n".join(non_school_prod.values())
    rat_key = "rust/crates/math-engine-core/src/rational.rs"
    rat_src = non_school_prod[rat_key]
    other_runtime = "\n".join(v for k, v in non_school_prod.items() if k != rat_key)

    # 1. No dead pub fn wrappers in rational.rs that call crate::school::* without a production caller.
    dead = []
    for m in re.finditer(r"pub fn (\w+)\s*\([^{]*\{(.*?)\n    \}", rat_src, re.S):
        fn, body = m.group(1), m.group(2)
        if "crate::school::" in body:
            if not re.search(rf"\b{fn}\b", other_runtime) and len(re.findall(rf"\b{fn}\b", rat_src)) <= 1:
                dead.append(fn)
    assert dead == [], f"Dead school wrapper(s) in rational.rs: {dead}"

    # 2. Every production file calling school::* must be fingerprinted in verify.RUNTIME.
    runtime_set = set(verify.RUNTIME)
    unfingerprinted = [
        rel for rel, src in non_school_prod.items()
        if re.search(r"\bschool::", src) and rel not in runtime_set
    ]
    assert unfingerprinted == [], f"Runtime files calling school::* missing from verify.RUNTIME: {unfingerprinted}"

    # 3. STRICT GATE: EVERY distinctive checker bound in IMPLEMENTATION for a RUNTIME_ENFORCED
    #    capability must have a live call site `check_<name>(` in production Rust code.
    claims_map = standards.CLAIMS
    missing_by_cap = {}
    for cid in sorted(cap_mod.RUNTIME_ENFORCED):
        if cid.startswith(("linear.", "roots.")):
            continue
        distinctive = [c for c in cap_mod.IMPLEMENTATION[cid] if c != "own fractions exact"]
        missing = []
        for lbl in distinctive:
            mod, thm = claims_map[lbl.replace(" ", "_")]
            rfn = thm.removesuffix("_ok")
            if mod == "ArithEval":
                if not re.search(r"\beval_fractions\s*\(", all_runtime):
                    missing.append("eval_fractions")
                continue
            if mod == "SubstEval" and rfn == "eval_subst":
                if not re.search(r"\beval_subst\s*\(", all_runtime):
                    missing.append("eval_subst")
                continue
            if not re.search(rf"\b{re.escape(rfn)}\s*\(", all_runtime):
                missing.append(rfn)
        if missing:
            missing_by_cap[cid] = missing
    assert missing_by_cap == {}, f"RUNTIME_ENFORCED capabilities missing production callers: {missing_by_cap}"

    # 4. Partition sanity: enforced + library == proved.
    assert cap_mod.RUNTIME_ENFORCED | cap_mod.STANDALONE_LIBRARY == set(cap_mod.IMPLEMENTATION)
    assert cap_mod.RUNTIME_ENFORCED.isdisjoint(cap_mod.STANDALONE_LIBRARY)
    assert len(cap_mod.RUNTIME_ENFORCED) == 64 and len(cap_mod.STANDALONE_LIBRARY) == 0

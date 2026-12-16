"""Check the separation between imported mathematics, results and benchmark claims."""
import copy
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import standards
import mathlib_audit as audit
sys.path.pop(0)


def stub_record(tasks, omitted, facts, checked, new):
    return audit.record(tasks, omitted, facts, checked, new, {n:n+" : True" for n in facts})


def test_library_map_includes_the_facts_used_for_signed_casts_rays_and_roots():
    library = audit.bindings()
    assert {"Rat.cast_sub", "Rat.cast_neg", "Rat.cast_inv", "Rat.cast_eq_zero"} <= set(library["expr"])
    assert {"Rat.cast_lt_zero", "Rat.cast_pos", "Rat.cast_nonpos", "Rat.cast_nonneg",
            "mul_lt_mul_right_of_neg", "mul_le_mul_right_of_neg"} <= set(library["linear.ray"])
    assert {"Odd.pow_inj", "sq_eq_sq₀", "NNReal.powOrderIso"} <= set(library["roots.solve"])


def test_one_library_query_can_serve_multiple_capabilities(tmp_path, monkeypatch):
    path = tmp_path/"Library.lean"
    monkeypatch.setattr(audit, "LIBRARY", path)
    query = "#library_fact Rat.cast_eq_zero\n"
    path.write_text("-- Used by expr order\n" + query)
    assert audit.bindings() == {"expr":["Rat.cast_eq_zero"], "order":["Rat.cast_eq_zero"]}
    path.write_text("-- Used by expr\n" + query + "-- Used by order\n" + query)
    with pytest.raises(audit.VerificationError, match="Duplicate"):
        audit.bindings()
    path.write_text(query)
    with pytest.raises(audit.VerificationError, match="Missing capability"):
        audit.bindings()
    for extra in ("-- Used by expr expr\n", "axiom unchecked : False\n", "#library_fact Rat.cast_pos extra\n"):
        path.write_text("-- Used by expr\n" + query + extra)
        with pytest.raises(audit.VerificationError):
            audit.bindings()


def test_mathlib_cancellation_keeps_the_prime_in_lean_names():
    log = """mul_left_inj'.{u_1} (hc : c ≠ 0) : a * c = b * c ↔ a = b
'mul_left_inj'' does not depend on any axioms
Rat.cast_add.{u_1} : True
'Rat.cast_add' depends on axioms: [propext]"""
    names = {"mul_left_inj'", "Rat.cast_add"}
    assert audit.check_log(log, names) == {"mul_left_inj'":"", "Rat.cast_add":"propext"}
    assert "c ≠ 0" in audit.statements(log, names)["mul_left_inj'"]
    assert "mul_left_inj'" in audit.bindings()["linear.step"]
    with pytest.raises(audit.VerificationError, match="sorryAx"):
        audit.check_log(log.replace("does not depend on any axioms", "depends on axioms: [sorryAx]"), names)


def test_mathlib_statements_keep_hypotheses_and_reject_missing_or_mismatched_types():
    example = """Nat.mod_lt (x : ℕ) {y : ℕ} (hy : 0 < y) :
  x % y < y
'Nat.mod_lt' does not depend on any axioms
sq_nonneg.{u} {R : Type u} (a : R) : 0 ≤ a ^ 2
'sq_nonneg' depends on axioms: [propext]
"""
    found = audit.statements(example, {"Nat.mod_lt","sq_nonneg"})
    assert "hy : 0 < y" in found["Nat.mod_lt"] and "x % y < y" in found["Nat.mod_lt"]
    with pytest.raises(RuntimeError):
        audit.statements(example, {"Nat.mod_lt","missing"})
    with pytest.raises(RuntimeError):
        audit.statements(example.replace("sq_nonneg.{u}", "different.{u}"), {"Nat.mod_lt","sq_nonneg"})


def test_mathlib_bridge_preserves_expression_and_checks_divisor_domains():
    problem = audit.expression("(-3/4 + 0.1) / (2-3)")
    assert problem.actions == {"add","multiply"}
    assert "0.1" in problem.text and "ℚ" in problem.text
    assert len(problem.guards) == 2
    assertion = problem.claim({"kind":"rational", "value":"13/20"})
    assert "13 / 20" in assertion and assertion.count("≠ 0") == 2
    assert "≠ 0" in audit.expression("1/(5-5)").claim({"kind":"rational","value":"0"})
    assert "≠ 0" in audit.expression("0^(-3)").claim({"kind":"rational","value":"0"})
    assert audit.expression("2^4").actions == {"power"}


def test_mathlib_bridge_declines_unknown_syntax_and_unsafe_values():
    for text in ["27^(2/0)","(-27)^(2/3)", "1/0; sorry", "x+1", "1//2", "2**8", "1 -- 3\n#check", "7",
                 "2^999999", "1e8+1", "3.14159(2)", "f(5)", "1<2<3"]:
        with pytest.raises(ValueError):
            audit.expression(text)
    prop = audit.expression("1+2")
    for val in [None, {"kind":"bool","value":True}, {"kind":"rational","value":"1/0"},
                {"kind":"rational","value":"2 := by sorry"}, {"kind":"rational","value":3}]:
        with pytest.raises(ValueError):
            prop.claim(val)


def test_mathlib_selection_replays_actual_wasm_and_deduplicates_repeated_calculations():
    tasks, omissions = audit.select()
    assert len(tasks) >= 749
    assert any("Variable denominator" in r["reason"] for r in omissions)
    assert any("given" in r["reason"] for r in omissions)
    sources = [u["source"] for t in tasks for u in t["uses"]] + [r["source"] for r in omissions]
    codes = {r["code"] for r in standards.build()["rows"]}
    cases = audit.matrix.load_cases(audit.matrix.FIXTURES,codes)
    assert sorted(sources) == sorted(c["source"] for c in cases)
    assert sum("∀ x : ℝ" in t["claim"] for t in tasks) >= 36
    assert "NNReal.powOrderIso" in next(t for t in tasks if t["dsl"] == "27^(2/3)")["claim"]
    assert any(len(t["uses"]) > 1 for t in tasks)
    assert len({t["dsl"] for t in tasks}) == len(tasks)
    assert all(t["uses"] and t["claim"] and t["result"]["kind"] in ("rational","list","poly") for t in tasks)
    controls = audit.evaluate(["(-3/4+0.1)/(2-3)", "1/0", "5^(-1)"])
    assert controls[0] == {"kind":"rational","value":"13/20"}
    assert controls[1] is None
    assert controls[2] == {"kind":"rational","value":"1/5"}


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
    assert not rows["MA.6.AR.2.4"]["plan"]["linked"]
    assert all(not r["plan"]["linked"] for r in rows.values() if not r["reviewed"])
    assert "imports" in data["capabilities"]["order"]
    assert "div_le_div_iff₀" in data["capabilities"]["order"]["imports"]
    assert not data["capabilities"]["order"]["proofs"]


def test_mathlib_reuses_only_exact_claims_and_validates_full_inventory():
    tasks, _ = audit.select()
    original = {t["name"]: t["claim"] for t in tasks}
    assert audit.missing(tasks, original) == []
    changed = copy.deepcopy(tasks)
    changed[0]["uses"] = [{"code":"another grade"}]
    changed[-1]["claim"] += " ∧ 0 = 1"
    assert audit.missing(changed, original) == [changed[-1]]
    assert audit.missing(tasks, {}) == tasks
    with pytest.raises(RuntimeError, match="inventory"):
        audit.check_log("'good' does not depend on any axioms", {"good","missing"})
    with pytest.raises(RuntimeError, match="sorryAx"):
        audit.check_log("'bad' depends on axioms: [sorryAx]", {"bad"})
    assert audit.check_log("'yes' does not depend on any axioms", {"yes"}) == {"yes":""}


def test_mathlib_record_cannot_count_stale_results_or_inflate_support():
    tasks, omissions = audit.select()
    lib = audit.imports()
    record = stub_record(tasks, omissions, {n:"" for n in lib},
                          {t["name"]:"propext" for t in tasks}, len(tasks))
    audit.validate_record(record, tasks, omissions)
    for edit in [
        lambda r: r["tasks"][0].update(claim="1 = 2"),
        lambda r: r["tasks"][0]["uses"].pop(),
        lambda r: r["tasks"].pop(),
        lambda r: r["omitted"].append({"dsl":"3*2"}),
        lambda r: r["facts"].pop(next(iter(lib))),
        lambda r: r["statements"].pop(next(iter(lib))),
        lambda r: r["statements"].update({next(iter(lib)):"bad : fake"}),
        lambda r: r["checked"].update(extra=""),
        lambda r: r["checked"].update({tasks[0]["name"]:"sorryAx"}),
        lambda r: r.update(wasm="unrelated"),
        lambda r: r["controls"].pop(),
        lambda r: r.update(checked_now=len(tasks)+1),
        lambda r: r.update(facts_checked_now=len(lib)+1),
    ]:
        copy_r = copy.deepcopy(record)
        edit(copy_r)
        with pytest.raises(RuntimeError):
            audit.validate_record(copy_r, tasks, omissions)


def test_rational_exponent_reuses_positive_root_uniqueness():
    exact = audit.expression("16^(3/4)")
    assert exact.actions == {"power"}
    assert "NNReal.powOrderIso 4" in exact.claim({"kind":"rational","value":"8"})
    with pytest.raises(ValueError):
        exact.claim({"kind":"rational","value":"-8"})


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


def test_no_legacy_lesson_credit_for_a_calculation_alone():
    tasks, omissions = audit.select()
    data = standards.build()
    facts = {n:"" for n in audit.imports()}
    checked = {t["name"]:"propext" for t in tasks}
    report = stub_record(tasks, omissions, facts, checked, len(tasks))
    standards.capabilities.attach_mathlib(data, report)
    covered = [r for r in data["rows"] if r.get("calculations")]
    assert len(covered) >= 280 and any(not r["reviewed"] for r in covered)
    assert all(not r.get("links") for r in covered if not r["reviewed"])
    assert data["mathlib"]["examples"] > data["mathlib"]["calculations"]
    assert data["mathlib"]["benchmarks"] == len(covered)
    assert data["mathlib"]["identities"] >= 36
    assert data["mathlib"]["examples"] + data["mathlib"]["omitted"] == data["mathlib"]["fixtures"]
    assert sum(len(row.get("omissions", ())) for row in data["rows"]) == len(omissions)
    assert data["mathlib"]["standards"] == len({r["standard"] for r in covered})
    expected = copy.deepcopy(data)
    standards.capabilities.attach_mathlib(data, report)
    assert data == expected
    report["tasks"][0]["uses"][0].update(code="MA.7.AR.2.2")
    with pytest.raises(RuntimeError):
        standards.capabilities.attach_mathlib(standards.build(), report)


def test_both_real_readers_have_a_whole_grammar_and_trailing_byte_control():
    from rust_proof import verify
    assert {"ReadBack","ReadAssignment","SpellAssignment","Dispatch","CheckedSteps","Recover"} <= set(
        verify.prerequisites("AllAssigned"))
    assert {"ReadBack","ReadRoot","PowerInput","PowerReal"} <= set(verify.prerequisites("AllRead"))
    assert {"AllRead","ReadAssignment"} <= {v["module"] for v in verify.controls()}


@pytest.mark.parametrize("text,action,uses", [
    ("greatest([5/8,64/100,0.615])","order",".max"),
    ("least([-2,0,4])","order",".min"),
    ("Data([2,3,4]).mean()","summary",".sum"),
    ("Data([3,2,1]).range()","summary",".min"),
    ("abs(-4/5)","absolute","|"),
    ("floor(-3.2)","round","⌊"),
    ("choose(9,2)","enumerate","Nat.choose"),
    ("gcd(18,24)","factors","Nat.gcd"),
    ("lcm(12,18)","factors","Nat.lcm"),
    ("mod(795,360)","divide.remainder","%"),
    ("pow(81,F(3,4))","power","NNReal.powOrderIso"),
])
def test_upstream_functions_are_applied_to_concrete_dsl_results(text, action, uses):
    expr = audit.expression(text)
    assert action in expr.actions
    assert uses in expr.claim(audit.evaluate([text])[0])


def test_partial_or_ambiguous_operations_never_map_to_total_lean_defaults():
    for text in ["least([])", "Data([]).mean()", "abs(3,4)", "Data([1]).sort()", "greatest([x])",
                 "mod(4,0)", "lcm(2,1/2)", "choose(10000,5000)", "pow(-8,F(1,3))", "0^(1/0)"]:
        with pytest.raises(ValueError):
            audit.expression(text)


@pytest.mark.parametrize("text", [
    "[1/2+1/3,3-7]", "range(1,(9-1)/2+1)", "range(10-4,floor((70-9*4)/4)+1)",
    "sum([1/4,1/4,1/2])", "min(3,5)", "mean([1,3,2])",
])
def test_ordered_outputs_and_aggregates_are_real_dsl_values(text):
    expr = audit.expression(text)
    result = audit.evaluate([text])[0]
    claim = expr.claim(result)
    if text.startswith(("[","range(")):
        assert "List" in claim and result["kind"] == "list"
        assert expr.claim(dict(result, value=list(reversed(result["value"])))) != claim
        with pytest.raises(ValueError):
            expr.claim({"kind":"rational","value":"0"})
    else:
        assert "ℚ" in claim and result["kind"] == "rational"


def test_offline_planner_expands_coverage_without_conferring_credit(tmp_path):
    import csv
    cap = standards.capabilities
    data = standards.checked_index()
    data["rows"][0]["summary"] = "</script><script>invalid()</script>"
    cap.export(data, tmp_path)
    html = (tmp_path/"capabilities.html").read_text()
    assert "/*INDEX*/" not in html and "<script>invalid()" not in html
    assert 'src="http' not in html
    assert 'href="mathlib.lean"' not in html and 'href="rust-proof.json"' not in html
    with (tmp_path/"benchmark-plan.csv").open() as f:
        rows = {r["code"]:r for r in csv.DictReader(f)}
    assert len(rows) == data["benchmarks"]
    assert {r["code"] for r in rows.values() if r["links"]} == set(standards.REVIEW).intersection(
        {"MA.7.AR.2.1","MA.7.AR.2.2","MA.8.AR.2.1","MA.8.AR.2.2","MA.8.AR.2.3"})
    assert "linear.solve" in rows["MA.6.AR.2.2"]["targets"] and not rows["MA.6.AR.2.2"]["links"]
    assert all(r["calculations"]=="" for r in rows.values())
    with (tmp_path/"capabilities.csv").open() as f:
        caps = {r["id"]:r for r in csv.DictReader(f)}
    assert len(caps) == len(data["capabilities"])
    assert int(caps["linear.solve"]["lesson_links"]) == 4
    assert int(caps["linear.solve"]["direct"]) > 4
    assert not caps["add"]["rust_proofs"] and "div_add_div" in caps["add"]["library"]


def test_existing_declarations_follow_the_calculation_across_reassignments(tmp_path, monkeypatch):
    tasks, _ = audit.select()
    first, new = tasks[:2]
    path = tmp_path/"proof.json"
    original = stub_record([copy.deepcopy(first)], [], {n:"" for n in audit.imports()}, {first["name"]:""}, 1)
    path.write_text(json.dumps(original))
    first["uses"] = [dict(first["uses"][0], code="MA.6.AR.2.3")]
    monkeypatch.setattr(audit, "select", lambda: ([first,new], []))
    with pytest.raises(RuntimeError, match="1 new"):
        audit.build(path, reuse=True)
    assert json.loads(path.read_text()) == original
    seen = []

    def verify(part, backend, declarations):
        assert not declarations
        seen.extend(part)
        return {}, {t["name"]:"" for t in part}, {}

    monkeypatch.setattr(audit, "verify", verify)
    proof = audit.build(path, tmp_path, reuse=True)
    assert seen == [new]
    assert proof["checked_now"] == 1
    assert proof["tasks"][0]["uses"] == first["uses"]
    assert audit.build(path, reuse=True)["checked_now"] == 0
    assert path.with_suffix(".lean").read_text() == audit.source([first,new])


def test_library_edits_only_require_missing_queries_and_keep_the_cache_bound_to_its_source(tmp_path, monkeypatch):
    catalog = tmp_path/"Library.lean"
    cache = tmp_path/"record.json"
    task = audit.calculate({"132/12":[]})[0]
    monkeypatch.setattr(audit, "LIBRARY", catalog)
    monkeypatch.setattr(audit, "select", lambda: ([task], []))
    header = "import Mathlib.Data.Rat.Cast.Order\n"
    declaration = "#library_fact Rat.cast_eq_zero\n"
    catalog.write_text(header + "-- Used by expr\n" + declaration)
    old = stub_record([task], [], {"Rat.cast_eq_zero":"propext"}, {task["name"]:"propext"}, 1)
    cache.write_text(json.dumps(old))

    # Changing just who uses a declaration runs no Lean process.
    catalog.write_text(header + "-- Used by order expr\n" + declaration)
    mapped = audit.build(cache, reuse=True)
    assert mapped["facts_checked_now"] == mapped["checked_now"] == 0
    assert mapped["file"] == old["file"]

    # The old record cannot serve as a current report until the new fact is checked.
    catalog.write_text(catalog.read_text() + "#library_fact Rat.cast_pos\n")
    with pytest.raises(audit.VerificationError):
        audit.validate_saved(mapped)
    with pytest.raises(audit.VerificationError, match="1 new declaration"):
        audit.build(cache, reuse=True)
    assert json.loads(cache.read_text()) == mapped
    calls = []

    def verify(part, backend, declarations):
        calls.append((part, declarations))
        return {"Rat.cast_pos":"propext"}, {}, {"Rat.cast_pos":"Rat.cast_pos : True"}

    monkeypatch.setattr(audit, "verify", verify)
    enlarged = audit.build(cache, tmp_path, reuse=True)
    assert calls == [([], {"Rat.cast_pos"})]
    assert enlarged["checked"] == old["checked"] and enlarged["checked_now"] == 0
    assert enlarged["facts_checked_now"] == 1
    audit.validate_saved(enlarged)
    catalog.write_text(header + "-- Used by expr\n" + declaration)
    assert audit.build(cache, reuse=True)["facts"] == old["facts"]

    # Tampering with a prior inventory or changing imports requires fresh verification.
    damaged = copy.deepcopy(enlarged)
    damaged["facts"].pop("Rat.cast_pos")
    damaged["statements"].pop("Rat.cast_pos")
    cache.write_text(json.dumps(damaged))
    with pytest.raises(audit.VerificationError, match="Stale"):
        audit.build(cache, tmp_path, reuse=True)
    cache.write_text(json.dumps(enlarged))
    catalog.write_text("import Mathlib.Tactic.Ring\n" + catalog.read_text())
    with pytest.raises(audit.VerificationError, match="Stale"):
        audit.build(cache, tmp_path, reuse=True)
    assert len(calls) == 1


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
      check("initial",text("nBench")==="635" && text("nCalc")==="—" &&
        get("evidence").querySelector("option[value=sample]").disabled);
      get("rows").querySelector(".more").click();
      check("more",get("rows").querySelectorAll("details").length===80);
      click("allAR");
      check("all",text("nBench")==="17");
      click("algebra");
      check("shared",text("nBench")==="5" && text("nProof")==="25" && text("nRefs").startsWith("58 "));
      get("caps").querySelector("[data-cap='linear.solve']").click();
      check("uses",text("nBench")==="4" && text("focus").includes("4 lesson links"));
      click("showAll");
      set("grade","8");
      check("grade",text("nBench")==="3");
      click("reset"); set("evidence","review");
      check("review",text("nBench")==="618" && text("nProof")==="0");
      set("query","MA.7.AR.2.1");
      check("empty",text("nBench")==="0" && text("rows").includes("No benchmarks"));
      click("reset"); set("query","MA.8.AR.2.3");
      get("rows").querySelector("summary").click();
      setTimeout(()=>{
        check("details",text("rows").includes("Still to check") && text("rows").includes("x^2=") &&
          get("rows").querySelector("a").href.endsWith("#page=95"));
        check("width",document.documentElement.scrollWidth<=innerWidth);
      },50);
    })();
    </script>"""
    file.write_text(file.read_text()+test)
    results, errors, _ = open_page(file.as_uri())
    assert not errors, errors
    assert results == dict.fromkeys("initial more all shared uses grade review empty details width".split(), "yes")


@pytest.mark.parametrize("dsl", [
    'P("x+3").mul(P("x-2"))', '3*P("x+4")+P("2x")', 'P(3/2,2,-1)-P(1,-1/2,3)',
    'P("4x^2-4x+6").at((P("x")+1)/2)', 'P("x-2")^5', 'P("C")*F(3,4)',
    'P("k+1")*P("2k+3")-P("k")*P("2k+1")',
])
def test_mathlib_ring_checks_the_rust_coefficients_for_every_real_input(dsl):
    expr = audit.expression(dsl)
    actual = audit.evaluate([dsl])[0]
    assert actual["kind"] == "poly"
    claim = expr.claim(actual)
    assert "∀ x : ℝ" in claim and "polynomial" in expr.actions
    task = dict(dsl=dsl, result=actual, name="poly", claim=claim)
    assert "ring" in audit.source([task]).split("theorem poly :")[1]
    changed = copy.deepcopy(actual)
    changed["value"]["coeffs"][0] = "9989"
    assert expr.claim(changed) != claim
    changed["value"]["var"] = "z"
    with pytest.raises(ValueError):
        expr.claim(changed)


def test_mathlib_polynomial_division_and_raw_syntax_have_strict_boundaries():
    for dsl in ['P("x")/P("x")', 'P("x+1")/(P("x")-2)', 'P("x^2-1").quotient(P("x-1"))',
                'P("x/x")','P("x").at(P("t"))+P("x")','P("x+y")', 'P("x^(-3)")', 'P("x")^0',
                'P("x^1000000")', 'P("x")^(-1)', 'P("x")**2', 'P("x"); sorry', 'P("x").foo(1)',
                'P("x").at(record("x",1))', 'P("x")+sqrt(4)', 'P("a")+P("b")', 'P("x^2")/0']:
        with pytest.raises(ValueError):
            audit.expression(dsl)
    dsl = 'P("x-1")/(3-3)'
    assert "≠ 0" in audit.expression(dsl).claim({"kind":"poly","value":{"var":"x","coeffs":["0"]}})
    for dsl in ["0^0","0^(2-2)"]:
        assert "≠ 0" in audit.expression(dsl).claim({"kind":"rational","value":"1"})


def test_mathlib_substitution_has_no_free_variable_and_preserves_original_order():
    dsl = '(P("3x+5").at(4)-P("x^2-7").at(4))/4'
    expr = audit.expression(dsl)
    value = audit.evaluate([dsl])[0]
    claim = expr.claim(value)
    assert value["kind"] == "rational"
    assert "∀" not in claim and "ℝ" in claim and "≠ 0" in claim
    with pytest.raises(ValueError):
        expr.claim({"kind":"poly","value":{"var":"x","coeffs":[value["value"]]}})


def test_direct_mathlib_query_never_overwrites_or_borrows_unrelated_benchmark_results(tmp_path):
    tasks, _ = audit.select()
    example = next(t for t in tasks if t["result"]["kind"]=="poly")
    previous = stub_record([example], [], {n:"" for n in audit.imports()}, {example["name"]:""}, 1)
    saved = tmp_path/"previous.json"
    saved.write_text(json.dumps(previous))
    data = audit.query([example["dsl"]], cache=saved)
    assert data["checked_now"] == 0
    assert data["tasks"][0]["claim"] == example["claim"]
    assert data["tasks"][0]["uses"] == []
    with pytest.raises(RuntimeError,match="1 new"):
        audit.query([example["dsl"],"137+2387"],cache=saved)
    with pytest.raises(ValueError):
        audit.query(['P("x")/P("x")'],cache=saved)
    with pytest.raises(RuntimeError):
        audit.query(["0^0"],cache=saved)
    assert json.loads(saved.read_text()) == previous


def test_plan_shows_outstanding_obligations_without_duplicating_implementation_work():
    data = standards.build()
    plan = standards.work_plan(data, ["MA.7.AR.2", "MA.8.AR.2", "MA.6.AR.2.1"])
    assert plan["obligations"]["MA.7.AR.2.1"]["requires"][-1] == ["symbols","graph"]
    assert plan["obligations"]["MA.8.AR.2.2"]["requires"][-2:] == [["symbols"],["graph"]]
    assert "candidate" in plan["obligations"]["MA.6.AR.2.1"]["remaining"]
    assert "MA.6.AR.2.1" not in plan["bound"]["linear.row"]
    assert len(plan["bound"]["linear.solve"]) == 4
    assert "truth" in plan["unproved"]


def test_map_stands_alone_without_a_full_external_data_audit(tmp_path):
    files = {"standards.json", "capabilities.html", "capabilities.csv", "benchmark-plan.csv"}
    data = standards.export_map(tmp_path)
    assert {p.name for p in tmp_path.iterdir()} == files
    assert data["mathlib"] is None and data["implementation"] is None
    assert json.loads((tmp_path/"standards.json").read_text()) == data


def test_map_requires_the_lean_source_for_the_exact_saved_record(tmp_path):
    path = tmp_path/"mathlib.json"
    tasks, omissions = audit.select()
    record = stub_record(tasks, omissions, {n:"" for n in audit.imports()},
                          {t["name"]:"propext" for t in tasks}, len(tasks))
    path.write_text(json.dumps(record))
    lean = path.with_suffix(".lean")
    lean.write_text("wrong source")
    with pytest.raises(ValueError, match="Mathlib source"):
        standards.export_map(tmp_path/"map",mathlib_report=path)
    lean.write_text(audit.source(tasks))
    out = tmp_path/"map"
    data = standards.export_map(out,mathlib_report=path)
    assert data["mathlib"]["fixtures"] > data["mathlib"]["examples"]
    assert (out/"mathlib.lean").read_text() == lean.read_text()
    assert (out/"mathlib.json").read_text() == path.read_text()
    assert 'href="mathlib.lean"' in (out/"capabilities.html").read_text()

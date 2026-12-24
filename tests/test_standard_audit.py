"""The standards map: what each benchmark requires and which proofs of the Rust engine it rests on."""
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / "tools/standard_audit"
sys.path.insert(0, str(HERE))
import files
import standards
sys.path.pop(0)


def test_repository_proof_check_is_explicit_and_propagates_failure(monkeypatch):
    import importlib.util
    spec = importlib.util.spec_from_file_location("repository_checks", HERE.parent / "check.py")
    checks = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checks)
    commands = []
    # One step: Lean proves the translated Rust, with the tools a kept installation holds.
    proof = [sys.executable, "tools/standard_audit/rust_proof/reproduce_macos.py", "--keep"]
    failures, boxes = {}, set()

    def run(command, env=None):
        commands.append(command)
        boxes.add(env["KIT_ANSWER_BOX"])
        return failures.get(command[1], 0)

    monkeypatch.setattr(checks, "run", run)
    import kit_data
    hosted = [p["id"] for p in kit_data.load_sources() if p.get("download_url")]
    monkeypatch.setattr(kit_data, "scan_profile", lambda *_a, **_kw: {"profile_dir": Path("/tmp"), "packs": {pid: {} for pid in hosted}})
    # The answer box is off unless asked for, whatever runs: --answer-box (or KIT_ANSWER_BOX=1) turns it on.
    monkeypatch.delenv("KIT_ANSWER_BOX", raising=False)
    assert checks.main([]) == 0 and boxes == {"0"}
    assert checks.main(["--release"]) == 0 and boxes == {"0"}
    assert checks.main(["--answer-box"]) == 0 and boxes == {"0", "1"}
    boxes.clear()
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    assert checks.main([]) == 0 and boxes == {"1"}
    monkeypatch.delenv("KIT_ANSWER_BOX")
    commands.clear()
    assert checks.main([]) == 0
    assert not any("standard_audit" in part for command in commands for part in command)
    failures[proof[1]] = 9
    assert checks.main(["--proof"]) == 9
    assert commands[-1] == proof
    failures.clear()
    assert checks.main(["--proof"]) == 0
    assert [c for c in commands if any("standard_audit" in part for part in c)] == [proof, proof]
    with pytest.raises(SystemExit):
        checks.main(["--prooof"])
    # The browser gate is a smoke test; the sweep, every other page and pack, runs on demand and before a release.
    browser = [["-m", "browser and not sweep"], ["-m", "browser and sweep"]]
    for flags, ran in (([], []), (["--browser"], browser[:1]), (["--sweep"], browser[1:]), (["--browser", "--sweep"], browser)):
        commands.clear()
        assert checks.main(flags) == 0
        assert [c[-2:] for c in commands if "-m" in c and "browser" in c[-1] and c[-1] != "not browser"] == ran, flags
    # The release gate ends with the browser gate, the sweep, a proof record that is fresh, and the maps built from it.
    commands.clear()
    assert checks.main(["--release"]) == 0
    record = "dist/standard-audit/rust-proof.json"
    assert [commands[-4][-2:], commands[-3][-2:]] == browser
    assert commands[-2] == [*proof, "--workers", "4", "--report", record, "--if-stale"]
    assert commands[-1] == [sys.executable, "tools/standard_audit/standards.py", "--export", "dist/standard-audit",
                            "--rust-report", record]
    # A proof that fails stops the gate before any map is built.
    failures[proof[1]] = 9
    assert checks.main(["--release"]) == 9 and commands[-1][1] == proof[1]


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_standards_keep_action_requirements_and_untested_work_separate(tmp_path, monkeypatch):
    index = standards.build()
    assert (index["parents"], index["benchmarks"], index["reviewed"], index["unreviewed"]) == (144,635,454,181)
    rows = {r["code"]:r for r in index["rows"]}
    assert ["symbols","graph"] in rows["MA.7.AR.2.1"]["requires"]
    assert ["symbols","graph"] in rows["MA.912.AR.2.6"]["requires"]
    eight = rows["MA.8.AR.2.2"]["requires"]
    assert ["symbols"] in eight and ["graph"] in eight
    assert rows["MA.912.AR.2.1"]["candidate"] and not rows["MA.912.AR.2.1"]["links"]
    assert rows["MA.6.AR.2.3"]["plan"]["linked"] == ["multiply"]
    assert not rows["MA.6.AR.2.3"]["candidate"] and "linear.solve" not in rows["MA.6.AR.2.3"]["plan"]["linked"]
    assert rows["MA.6.AR.2.4"]["plan"]["linked"] == ["missing", "add", "multiply"]
    assert not rows["MA.6.AR.2.4"]["candidate"] and "linear.solve" not in rows["MA.6.AR.2.4"]["plan"]["linked"]
    # All 394 proof-linked benchmarks (277 K-8 + 117 HS) each have their own pack.
    assert len([r for r in rows.values() if r.get("links")]) == 394
    assert len([r for r in rows.values() if isinstance(r.get("examples"), dict) and r["examples"]]) == 394
    # Every benchmark says what the student hands in, within what limits, and what a check must still establish.
    for code, r in rows.items():
        actions = [a for group in r["requires"] for a in group]
        assert r["reviewed"] == (r["evidence_kind"] != "planning") and actions and len(actions) == len(set(actions)), code
        assert all(a == a.strip() and a and not a.endswith(".") and len(a.split()) <= 7 for a in actions), code
        assert all(len(r[k]) > 11 and r[k].endswith(".") and r[k] == r[k].strip() for k in ("scope", "remaining")), code
        assert "DRAFT" not in r["scope"]+r["remaining"], code
    assert rows["MA.K.NSO.2.2"]["requires"] == [["show with objects"], ["draw"], ["write expression", "write equation"]]
    assert rows["MA.4.FR.2.2"]["requires"] == [["add"], ["subtract"]]
    standards.check_examples(index)
    rows["MA.8.AR.2.2"]["examples"] = ["square"]
    with pytest.raises(ValueError, match="must use dict examples"):
        standards.check_examples(index)
    # Preserve the original candidate-only negative control on MA.6.AR.2.4, and refuse mixing candidate with bound.
    import json
    fl_fw = standards.lookup.FLORIDA
    rev_src = standards.framework_review_path(fl_fw)
    rev_data = json.loads(rev_src.read_text(encoding="utf-8"))
    bound_entry = rev_data["MA.6.AR.2.4"]
    original = {
        "evidence_kind": "planning",
        "coverage": "planning",
        "requires": ["find missing positive rational"],
        "scope": "Any missing position, all four operations, fractions and decimals.",
        "remaining": "Handle a variable divisor separately with a domain guard. Check positivity and requested notation.",
        "bound": [],
        "candidate": ["linear.solve"],
        "examples": {},
        "rubric": {},
    }
    tmp_rev = tmp_path / "fl.review.json"
    orig_rev_path = standards.framework_review_path
    with monkeypatch.context() as patch:
        patch.setattr(standards, "framework_review_path", lambda fw, *a, **kw: tmp_rev if fw == fl_fw else orig_rev_path(fw, *a, **kw))
        tmp_rev.write_text(json.dumps({**rev_data, "MA.6.AR.2.4": original}), encoding="utf-8")
        cand_rows = {r["code"]: r for r in standards.build()["rows"]}
        assert cand_rows["MA.6.AR.2.4"]["candidate"] == ["linear.solve"] and not cand_rows["MA.6.AR.2.4"]["links"]
        tmp_rev.write_text(json.dumps({**rev_data, "MA.6.AR.2.4": {**bound_entry, "candidate": ["linear.solve"]}}), encoding="utf-8")
        with pytest.raises(ValueError, match="Review the evidence for MA.6.AR.2.4"):
            standards.build()
    monkeypatch.setitem(standards.PROOFS, "one unknown", ("VerifiedInput", "not_a_theorem"))
    with pytest.raises(ValueError, match="Missing audited theorem"):
        standards.build()


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_action_index_separates_checked_assignments_from_proof_records(tmp_path):
    index = standards.checked_index()
    assert index["implementation"] is None
    assert index["runtime"]["wasm"] == files.digest(files.WASM)
    rows = {r["code"]: r for r in index["rows"]}
    assert rows["MA.8.AR.2.3"]["assignments"]["square"] == 'power_roots("x^2=225") gives -15, 15'
    assert "assignments" not in rows["MA.912.AR.2.1"]
    assert set(rows["MA.6.AR.2.3"]["assignments"]) == {"negative-factor", "variable-right", "dive", "sign-mistake"}
    assert set(rows["MA.6.AR.2.4"]["assignments"]) == {
        "minuend-fraction", "addend-decimal", "subtrahend-decimal",
        "factor-fraction", "dividend-decimal", "divisor-fraction",
    }
    report = tmp_path/"partial.json"
    report.write_text('{"inputs":{}}')
    with pytest.raises(RuntimeError, match="Stale sources"):
        standards.checked_index(report)


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_the_map_cites_the_claims_that_the_judge_accepts():
    from tools.standard_audit.rust_proof import verify

    assert standards.PROOFS == {name.replace("_", " "): pair for name, pair in verify.CLAIMS.items()}
    proofs = standards.build()["proofs"]
    assert len(proofs) == 152
    for name, proof in proofs.items():
        assert proof["claim"] == "Kit." + name.replace(" ", "_")
        assert proof["stated"] == "tools/standard_audit/rust_proof/Claims.lean"
        assert f"def _root_.Claims.{proof['claim'][4:]} : Prop :=" in (files.ROOT / proof["stated"]).read_text()
    # The page names a claim of the statement list, never a theorem buried in a proof file.
    page = (files.HERE / "capability_map.html").read_text()
    assert ".theorem" not in page and page.count("].claim)") == 3


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_each_linked_linear_benchmark_exercises_the_canonical_reader():
    sys.path.insert(0, str(HERE))
    try:
        import examples
    finally:
        sys.path.pop(0)
    rows = {r["code"]: r for r in standards.checked_index()["rows"]}
    linear_codes = {code for code, row in rows.items() if "linear grammar" in row.get("links", [])}
    assert linear_codes == {"MA.7.AR.2.1", "MA.7.AR.2.2", "MA.8.AR.2.1", "MA.8.AR.2.2"}
    reports = examples.reports(sorted(linear_codes))
    for code in sorted(linear_codes):
        row = rows[code]
        assert "linear grammar" in row["exercised_proofs"], code
        assert "unique interpretation" in row["exercised_proofs"], code
        assert any(name.endswith("_compact") for name in row["exercised"]["linear.solve"]), (code, row["exercised"])
        probs = reports[code]["report"]["problems"]
        assert any("linear_solution_compact" in p["certified"] for p in probs.values()), (code, probs)


def test_ma8_ar2_1_keeps_one_all_and_none_solution_cases():
    import json
    import re
    import subprocess
    import tomllib

    pack = tomllib.loads((files.ROOT / "tests/fixtures/k8/MA.8.AR.2.1.toml").read_text(encoding="utf-8"))
    stmts = [
        m.group(1)
        for p in pack["problem"]
        for m in re.finditer(r'isolate\("([^"]+)"\)', p.get("check", ""))
    ]
    payload = json.dumps({
        "checker": "dsl",
        "langs": ["en"],
        "problem": [{"id": f"s{i}", "math": {"operation": "isolate", "statement": s}} for i, s in enumerate(stmts)],
    })
    results = json.loads(subprocess.check_output(["node", files.ROOT / "src/math_engine.mjs", "pack-json"], input=payload, text=True))
    assert results and all(r.get("ok") for r in results), results
    assert {r["derivation"]["outcome"] for r in results} == {"isolated", "all", "empty"}, results


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_a_required_graph_cannot_be_closed_in_pack(tmp_path, monkeypatch):
    # The graph problem made a complete checked problem, so only the audit's own rule can refuse it.
    import shutil
    sys.path.insert(0, str(HERE))
    try:
        import examples
    finally:
        sys.path.pop(0)
    rows = {r["code"]: r for r in standards.build()["rows"]}
    row = rows["MA.8.AR.2.2"]
    assert ["symbols", "graph"] in rows["MA.7.AR.2.1"]["requires"]
    assert ["symbols"] in row["requires"] and ["graph"] in row["requires"]
    assert row["rubric"]["graph"] == ["graph-ray"]
    row["rubric"].pop("graph")
    row["examples"]["graph"] = ["graph-ray"]

    text = (files.ROOT / "tests/fixtures/k8/MA.8.AR.2.2.toml").read_text(encoding="utf-8")
    start = text.index('id = "graph-ray"')
    end = text.find("\n[[problem]]", start)
    end = len(text) if end < 0 else end
    lines = [line for line in text[start:end].splitlines() if not line.startswith(("open =", "check =", "look_for ="))]
    lines += ['answer = "x \\\\ge -3"', 'check = \'isolate("-2x+1<=7")\'', 'cross_check = \'isolate("-2x+1<=7")\'',
              'trap = \'isolate("2x+1<=7")\'', "[problem.solution]", 'en = ["Subtract 1, then divide by -2 and turn the sign around: {}"]']
    (tmp_path / "MA.8.AR.2.2.toml").write_text(text[:start] + "\n".join(lines) + "\n" + text[end:], encoding="utf-8")
    shutil.copyfile(files.ROOT / "tests/fixtures/k8/responses.tsv", tmp_path / "responses.tsv")
    monkeypatch.setattr(examples, "PACKS", tmp_path)
    monkeypatch.setattr(examples, "RESPONSES", tmp_path / "responses.tsv")
    examples._reports.clear()
    try:
        found = examples.reports(["MA.8.AR.2.2"])["MA.8.AR.2.2"]
        with pytest.raises(ValueError, match="a required graph needs a derivation"):
            examples.inspect_pack(row, row["plan"]["linked"], found)
    finally:
        examples._reports.clear()


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_solver_certificate_hook_refuses_bypass_and_mismatch_controls(tmp_path, monkeypatch):
    import shutil
    sys.path.insert(0, str(HERE))
    try:
        import examples
    finally:
        sys.path.pop(0)
    code = "MA.7.AR.2.2"
    row = next(r for r in standards.build()["rows"] if r["code"] == code)
    src_path = files.ROOT / f"tests/fixtures/k8/{code}.toml"
    orig = src_path.read_text(encoding="utf-8")
    dst_path = tmp_path / f"{code}.toml"
    shutil.copyfile(files.ROOT / "tests/fixtures/k8/responses.tsv", tmp_path / "responses.tsv")
    monkeypatch.setattr(examples, "PACKS", tmp_path)
    monkeypatch.setattr(examples, "RESPONSES", tmp_path / "responses.tsv")

    check_line = 'check = \'isolate("3x+2=5").right\''
    cross_line = "cross_check = '(5 - 2) / 3'"

    def run_variant(text):
        dst_path.write_text(text, encoding="utf-8")
        examples._reports.clear()
        found = examples.reports([code])[code]
        return examples.inspect_pack(row, row["plan"]["linked"], found)

    try:
        # Honest control: changing cross_check while keeping live isolate() stays accepted.
        ev = run_variant(orig.replace(cross_line, "cross_check = '5/3 - 2/3'", 1))
        assert "linear_solution_compact" in ev["exercised"]["linear.solve"]

        # Misuse controls must all be refused.
        for label, mutated, match in [
            ("printed mismatch", orig.replace("3x+2 = 5", "2x+3 = 5", 1), "passes no proved checker"),
            ("arithmetic only", orig.replace(f"{check_line}\n{cross_line}", "check = '(5 - 2) / 3'\ncross_check = '5/3 - 2/3'", 1), "passes no proved checker"),
            ("thrown away", orig.replace(check_line, 'check = \'\'\'\nlet s = isolate("3x+2=5")\n(5 - 2) / 3\n\'\'\'', 1), r"(unused_computation|passes no proved checker)"),
            ("comment only", orig.replace(f"{check_line}\n{cross_line}", 'check = \'\'\'\n# isolate("3x+2=5")\n(5 - 2) / 3\n\'\'\'\ncross_check = \'5/3 - 2/3\'', 1), "passes no proved checker"),
            ("multiplied by zero", orig.replace(check_line, 'check = \'0 * isolate("3x+2=5").right + (5 - 2) / 3\'', 1), r"(unused_computation|passes no proved checker)"),
        ]:
            assert mutated != orig, label
            with pytest.raises(ValueError, match=match):
                run_variant(mutated)
    finally:
        examples._reports.clear()


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_general_reader_alone_cannot_exercise_linear_grammar():
    sys.path.insert(0, str(HERE))
    try:
        import actions
        import examples
    finally:
        sys.path.pop(0)
    probs = examples.reports(["MA.8.AR.2.2"])["MA.8.AR.2.2"]["report"]["problems"]
    general_cert = probs["sign-mistake"]["certified"]
    assert not any(name.endswith("_compact") for name in general_cert), general_cert
    _, general_claims = actions.claims_for_exercised_checkers(["linear.solve", "linear.ray"], general_cert)
    assert "linear grammar" not in general_claims, general_claims

    shift_cert = probs["shift-scale"]["certified"]
    assert "linear_solution_compact" in shift_cert, shift_cert
    _, shift_claims = actions.claims_for_exercised_checkers(["linear.solve", "linear.ray"], shift_cert)
    assert "linear grammar" in shift_claims, shift_claims


@pytest.mark.data("standards:us-fl.best-math-2025")
def test_audit_runtime_and_example_cache_track_active_grader_and_answer_box(tmp_path, monkeypatch):
    import shutil
    sys.path.insert(0, str(HERE))
    try:
        import examples
    finally:
        sys.path.pop(0)

    # Checked index runtime metadata records engine WASM, grader JS, grader WASM, and answer_box mode.
    monkeypatch.setenv("KIT_ANSWER_BOX", "0")
    idx0 = standards.checked_index()
    assert idx0["runtime"]["wasm"] == files.digest(files.WASM)
    assert idx0["runtime"]["grader"] == files.digest(files.GRADER)
    assert idx0["runtime"]["grader_wasm"] == files.digest(files.GRADER_WASM)
    assert idx0["runtime"]["answer_box"] is False

    # Mutating grader.js or math_grader.wasm in temp copies changes examples.cache_key().
    grader_js = tmp_path / "grader.js"
    grader_wasm = tmp_path / "math_grader.wasm"
    shutil.copyfile(files.GRADER, grader_js)
    shutil.copyfile(files.GRADER_WASM, grader_wasm)
    monkeypatch.setattr(examples, "GRADER", grader_js)
    monkeypatch.setattr(examples, "GRADER_WASM", grader_wasm)
    codes = ["MA.K.NSO.1.1"]
    k0 = examples.cache_key(codes)
    monkeypatch.setenv("KIT_ANSWER_BOX", "1")
    k1 = examples.cache_key(codes)
    assert k1 != k0
    grader_js.write_bytes(grader_js.read_bytes() + b"\n// bump")
    k2 = examples.cache_key(codes)
    assert k2 != k1
    grader_wasm.write_bytes(grader_wasm.read_bytes() + b"\x00")
    k3 = examples.cache_key(codes)
    assert k3 != k2

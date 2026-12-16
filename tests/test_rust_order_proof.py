"""The inexpensive proof-runner checks work without a Rust or Lean toolchain."""
import json
import os
from pathlib import Path
import re
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
try:
    from tools.standard_audit.rust_proof import reproduce_macos, verify
finally:
    sys.path.pop(0)


def test_every_lean_file_is_part_of_the_one_proof_of_the_rust_engine():
    audit = verify.HERE.parent
    assert set(audit.rglob("*.lean")) == {verify.HERE / f"{module}.lean"
                                          for module in (*verify.THEOREMS, *verify.CLAIM_MODULES)}
    assert [p.name for p in audit.rglob("lean_checks.py")] == ["lean_checks.py"]
    assert (verify.HERE / "lean_checks.py").is_file()


def test_rust_translation_uses_the_entire_specification_and_each_mutation_is_unique(tmp_path):
    verify.copy_sources(tmp_path)
    assert (tmp_path / "Linear.lean").read_bytes() == (verify.HERE / "Linear.lean").read_bytes()
    assert "namespace Decode" in (tmp_path / "Linear.lean").read_text()
    assert sorted(p.stem for p in tmp_path.glob("*.lean")) == sorted((*verify.THEOREMS, *verify.CLAIM_MODULES))
    for file, before, after, module, _ in verify.CONTROLS:
        assert verify.SOURCES[file].read_bytes().count(before) == 1
        assert before != after and module in verify.THEOREMS


def test_isolated_setup_fetches_the_imports_of_the_proofs_and_the_translation_library(tmp_path):
    backend = tmp_path / "Aeneas"
    backend.mkdir()
    (backend / "Test.lean").write_text("public import Batteries.Data.List.Basic\n")
    modules = reproduce_macos.imports(tmp_path)
    assert {"Mathlib.Data.Rat.Cast.Order", "Mathlib.Data.Rat.Lemmas", "Batteries.Data.List.Basic"} <= modules
    assert all(name.startswith(("Mathlib.", "Batteries.")) for name in modules)


def test_a_kept_installation_is_reused_and_a_partial_or_older_one_is_refused(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(reproduce_macos.subprocess, "run", lambda args, **options: calls.append([str(a) for a in args]))
    monkeypatch.setattr(reproduce_macos, "archive", lambda *args: pytest.fail("a kept installation downloads nothing"))
    assert not reproduce_macos.kept(tmp_path/"absent")
    (tmp_path/"empty").mkdir()
    assert not reproduce_macos.kept(tmp_path/"empty")

    work = tmp_path/"tools"
    (work/"tools/backends/lean").mkdir(parents=True)
    for stamp in (None, dict(reproduce_macos.PINS, lean="another release")):
        if stamp:
            (work/"kept.json").write_text(reproduce_macos.json.dumps(stamp))
        with pytest.raises(SystemExit, match="not a finished installation"):
            reproduce_macos.reproduce(work, None)
    assert not calls

    (work/"kept.json").write_text(reproduce_macos.json.dumps(reproduce_macos.PINS))
    reproduce_macos.reproduce(work, None)
    assert [" ".join(c[:3]) for c in calls[:2]] == ["rustup toolchain install", "lake exe cache"]
    assert [Path(c[1]).name for c in calls[2:]] == ["verify.py"] and calls[2][-1] == "--control"
    assert not any(c[0] in ("git", "tar", "curl") for c in calls)


def test_without_fetch_a_kept_installation_proves_and_nothing_is_downloaded(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(reproduce_macos.subprocess, "run", lambda args, **options: calls.append([str(a) for a in args]))
    monkeypatch.setattr(reproduce_macos, "archive", lambda *args: pytest.fail("nothing is downloaded without --fetch"))
    with pytest.raises(SystemExit, match="--fetch"):
        reproduce_macos.reproduce(tmp_path/"absent", None, fetch=False)
    assert not calls and not (tmp_path/"absent").exists()

    work = tmp_path/"tools"
    (work/"tools/backends/lean").mkdir(parents=True)
    (work/"kept.json").write_text(reproduce_macos.json.dumps(reproduce_macos.PINS))
    reproduce_macos.reproduce(work, None, tmp_path/"record.json", fetch=False)
    assert len(calls) == 1 and Path(calls[0][1]).name == "verify.py"
    assert calls[0][2:] == ["--aeneas", str(work/"tools"), "--control", "--report",
                            str((tmp_path/"record.json").resolve())]


def test_keep_alone_names_the_default_folder_and_a_temporary_folder_needs_fetch(monkeypatch):
    monkeypatch.delenv("KIT_PROOF_TOOLS", raising=False)
    assert reproduce_macos.default() == Path.home()/".local/share/teacher-kit/proof-tools"
    monkeypatch.setenv("KIT_PROOF_TOOLS", "/elsewhere/tools")
    assert reproduce_macos.parse(["--keep"]).keep == Path("/elsewhere/tools")
    options = reproduce_macos.parse(["--keep", "/chosen", "--fetch"])
    assert options.keep == Path("/chosen") and options.fetch
    assert reproduce_macos.parse(["--fetch"]).keep is None
    with pytest.raises(SystemExit):
        reproduce_macos.parse([])
    with pytest.raises(SystemExit):
        reproduce_macos.parse(["--keep", "--checks", "all"])


def test_prepared_mathlib_is_pinned_and_isolated(tmp_path, monkeypatch):
    import os

    backend = tmp_path / "backend"
    checkout = backend / ".lake/packages/mathlib"
    modules = checkout / ".lake/build/lib/lean"
    modules.mkdir(parents=True)
    (checkout / "Mathlib.lean").touch()
    work = tmp_path / "work"
    work.mkdir()
    version = "Lean (version 4.36.0, test)"
    revision = "fc4f59e577feb1a4956671bc04ac18aaaf8cd842"
    dirty = ""
    paths = str(modules)
    monkeypatch.setenv("KIT_MATHLIB", str(backend))
    monkeypatch.setenv("LEAN_PATH", str(tmp_path / "untrusted"))
    monkeypatch.delenv("LEAN", raising=False)

    def output(args, *, cwd, env, **kwargs):
        assert "LEAN_PATH" not in env
        if args[0] == "lean":
            return version
        if args[0] == "git":
            assert cwd == checkout
            return revision if args[1] == "rev-parse" else dirty
        assert args == ["lake", "env", "printenv", "LEAN_PATH"] and cwd in (backend, checkout)
        return paths

    monkeypatch.setattr(verify.subprocess, "check_output", output)
    env, selected = verify.prepare(work=work)
    assert selected == version
    assert env["LEAN_PATH"].split(os.pathsep) == [str(work), str(modules)]
    assert os.environ["LEAN_PATH"] == str(tmp_path / "untrusted")
    assert verify.prepare(checkout, work=work)[1] == version
    paths = str(tmp_path / "wrong-mathlib")
    with pytest.raises(verify.VerificationError, match="LEAN_PATH"):
        verify.prepare()
    paths = str(modules)
    dirty = " M Mathlib.lean"
    with pytest.raises(verify.VerificationError, match="Mathlib"):
        verify.prepare()
    dirty = ""
    revision = "a"*40
    with pytest.raises(verify.VerificationError, match="Mathlib"):
        verify.prepare()
    version = "Lean (version 4.26.0, test)"
    with pytest.raises(verify.VerificationError, match="4.36.0"):
        verify.prepare()


def test_missing_and_unproved_implementation_claims_fail():
    good = "".join(f"'TeacherKit.Elimination.{name}' depends on axioms: [propext]\n"
                   for name in verify.THEOREMS["Elimination"][1])
    verify.validate(good, "Elimination")
    with pytest.raises(verify.VerificationError, match="exact_real"):
        verify.validate("\n".join(good.splitlines()[:-1]), "Elimination")
    with pytest.raises(verify.VerificationError, match="sorryAx"):
        verify.validate(good.replace("propext", "sorryAx"), "Elimination")
    with pytest.raises(verify.VerificationError, match="Unexpected axiom"):
        verify.validate(good.replace("[propext]", "[propext, Zorn]", 1), "Elimination")
    with pytest.raises(verify.VerificationError, match="duplicate"):
        verify.validate(good + good.splitlines()[0] + "\n", "Elimination")


def test_control_requires_proof_failure_in_the_intended_case(tmp_path):
    def check(status, message):
        return verify.run([sys.executable, "-c", f"print({message!r}); raise SystemExit({status})"],
                          tmp_path, None, expect_case="Le")

    proof_failure = "error: unsolved goals\ncase Le"
    assert check(1, proof_failure).strip() == proof_failure
    for status, message in [(0, proof_failure), (1, "error: missing input"),
                            (1, "error: unsolved goals\ncase Lt"), (2, proof_failure)]:
        with pytest.raises(verify.VerificationError):
            check(status, message)


def test_all_proof_modules_and_translated_submodules_are_audited():
    assert ({p.stem for p in verify.HERE.glob("*.lean")}
            == set(verify.BASE) | set(verify.BRIDGES) | set(verify.CLAIM_MODULES))
    assert {verify.RUST, *verify.RUST.with_suffix("").glob("*.rs")} == set(verify.SOURCES.values())
    for module in verify.BRIDGES:
        prereqs = verify.prerequisites(module)
        assert set(prereqs) <= set(verify.BRIDGES[:verify.BRIDGES.index(module)])
        namespace, names = verify.THEOREMS[module]
        text = (verify.HERE / f"{module}.lean").read_text()
        assert f"namespace {namespace}" in text
        assert sorted(names) == sorted(line.split()[-1] for line in text.splitlines()
                                       if line.startswith("#print axioms "))
    deps = verify.prerequisites("GradeSevenInput")
    assert {"Bytes", "Prepare", "Elimination", "Instruction", "Tutorial", "Compact", "CheckedSteps"} <= set(deps)
    assert {"TwoSides", "VerifiedInput", "CheckedSteps"} <= set(verify.prerequisites("Dispatch"))
    assert {"Board", "GradeEight", "Classroom", "Dispatch"} <= set(verify.prerequisites("Taught"))
    assert "Dispatch" in verify.prerequisites("Example")
    assert verify.prerequisites("PowerReal") == ("PowerFloor", "PowerChoice")
    assert {"Decimal", "PowerReal", "PowerText"} <= set(verify.prerequisites("PowerInput"))
    assert {file for file, *_ in verify.CONTROLS} == set(verify.SOURCES)


def test_saved_rust_evidence_must_match_sources_inventory_and_every_control():
    import copy

    record = dict(
        inputs=verify.fingerprints(), runtime=verify.runtime_fingerprints(),
        rejected=verify.controls(), charon=verify.CHARON,
        lean="Lean (version 4.36.0, test)", mathlib="fc4f59e577feb1a4956671bc04ac18aaaf8cd842",
        aeneas="a"*64, backend_manifest="b"*64, translation="c"*64,
        axioms={m: {f"{ns}.{name}": "propext, Quot.sound" for name in names}
                for m, (ns, names) in verify.THEOREMS.items()},
        claims=dict(theorems=verify.config()["theorem_names"], accepted=list(verify.CHECKERS), sandbox=False,
                    rests_on={"translated Rust": 131, "specification": 64, "proof files": 162}),
    )
    verify.validate_record(record)
    assert record["inputs"].keys().isdisjoint(record["runtime"])
    assert {"rust/crates/kit-math/src/linear.rs", "rust/crates/kit-math/src/linear/numbers.rs",
            "rust/crates/kit-schema/src/linear.rs", "web/wasm/kit_check.wasm"} <= record["runtime"].keys()
    for edit in [
        lambda r: r.pop("runtime"),
        lambda r: r["runtime"].update({"web/wasm/kit_check.wasm": "d"*64}),
        lambda r: r["runtime"].pop("rust/crates/kit-math/src/linear.rs"),
        lambda r: r["inputs"].pop(str(verify.RUST.relative_to(verify.ROOT))),
        lambda r: r["inputs"].update({"extra": "abc"}),
        lambda r: r["rejected"].pop(),
        lambda r: r["rejected"][0].update(case="lost"),
        lambda r: r["axioms"].pop("Classroom"),
        lambda r: r["axioms"].pop("Dispatch"),
        lambda r: r["axioms"]["Taught"].pop("TeacherKit.Dispatch.classroom_equations"),
        lambda r: r["axioms"]["CheckedSteps"].pop("TeacherKit.Check.checks"),
        lambda r: r["axioms"]["CheckedSteps"].update({"TeacherKit.Check.checks": "sorryAx"}),
        lambda r: r.update(translation=""),
        lambda r: r.update(charon="unverified"),
        lambda r: r.update(mathlib="unverified"),
        lambda r: r.pop("claims"),
        lambda r: r["claims"]["theorems"].pop(),
        lambda r: r["claims"]["accepted"].remove("nanoda"),
        lambda r: r["claims"].update(sandbox=True),
        lambda r: r["claims"].pop("rests_on"),
        lambda r: r["claims"]["rests_on"].update({"proof files": 0}),
        lambda r: r["claims"]["rests_on"].update({"elsewhere": 3}),
    ]:
        changed = copy.deepcopy(record)
        edit(changed)
        with pytest.raises(verify.VerificationError):
            verify.validate_record(changed)


def test_each_claim_is_stated_once_left_unproved_in_the_challenge_and_proved_from_its_theorem():
    here = verify.HERE
    claims, challenge, proved = ((here / f"{m}.lean").read_text() for m in verify.CLAIM_MODULES)
    assert verify.CLAIM_MODULES == ("Claims", "Challenge", "Proved")
    assert len(verify.CLAIMS) == 143
    # These claims hold for every exact implementation of numbers.
    assert verify.CLAIMS["each_step_any_number"] == ("AnyNumber", "checks_any")
    assert verify.CLAIMS["answer_any_number"] == ("AnyNumber", "eliminate_any")
    # The proof translates the kit's own fractions alongside the solver.
    assert verify.CLAIMS["own_fractions_exact"] == ("Fractions", "sound")
    assert verify.CLAIMS["answer_own_fractions"] == ("Fractions", "answer")
    assert verify.CLAIMS["each_step_own_fractions"] == ("Fractions", "step")
    assert "Claims.own_fractions_exact : Prop :=\n  Sound number same valid val" in claims
    assert verify.SOURCES["fraction.rs"].name == "fraction.rs"
    assert {(module, case) for file, _, _, module, case in verify.CONTROLS if file == "fraction.rs"} == {
        ("Digits", "isTrue.refine_2"), ("Fractions", "⊢ False"), ("Arithmetic", "false.false.false.true")}
    assert "(_ : Sound I same valid val)" in claims
    # A claim is a statement with its meaning in plain words above it, and nothing else.
    stated = re.findall(r"(?m)^/-- [^\n]*(?:\n[^\n]+)*? -/\ndef _root_\.Claims\.(\w+) : Prop :=$", claims)
    assert stated == list(verify.CLAIMS)
    assert not re.search(r"(?m)^\s*(theorem|lemma|axiom|opaque|instance|example)\b|\bsorry\b", claims)
    assert len(re.findall(r"(?m)^def ", claims)) == len(verify.CLAIMS)
    # The challenge reads the claims alone, and nothing reads the challenge.
    assert re.findall(r"(?m)^import (\w+)$", challenge) == ["Claims"]
    assert re.findall(r"(?m)^theorem .*$", challenge) == [
        f"theorem Kit.{name} : Claims.{name} := by sorry" for name in verify.CLAIMS]
    for path in here.glob("*.lean"):
        assert "import Challenge" not in path.read_text(), path.name
    # Each proof is the theorem the claim restates, with no step of its own.
    assert re.findall(r"(?m)^theorem .*$", proved) == [
        f"theorem Kit.{name} : Claims.{name} := @{verify.THEOREMS[module][0]}.{theorem}"
        for name, (module, theorem) in verify.CLAIMS.items()]
    assert "sorry" not in proved and not re.search(r"(?m)^\s*(axiom|opaque)\b", proved)
    for module, theorem in verify.CLAIMS.values():
        assert theorem in verify.THEOREMS[module][1]
        assert f"import {module}\n" in claims


def test_the_judge_is_told_the_claims_and_the_three_standard_axioms_and_nothing_else():
    config = verify.config()
    assert json.loads(verify.CONFIG.read_text()) == config
    assert config == dict(challenge_module="Challenge", solution_module="Proved",
                          theorem_names=[f"Kit.{name}" for name in verify.CLAIMS], definition_names=[],
                          permitted_axioms=["propext", "Quot.sound", "Classical.choice"])
    assert set(config["permitted_axioms"]) == verify.AXIOMS
    inputs = verify.fingerprints()
    for name in ("Claims.lean", "Challenge.lean", "Proved.lean", "comparator.json", "claims.py"):
        assert f"tools/standard_audit/rust_proof/{name}" in inputs


def fake_tools(folder, verdict, status=0):
    """Stand-ins for Lean's export tool and its judge that record how they were called."""
    tools = folder / "bin"
    tools.mkdir()
    (tools / "leanexport").write_text(
        f"#!{sys.executable}\nimport json, sys\n"
        f"open({str(folder / 'exports.jsonl')!r}, 'a').write(json.dumps(sys.argv[1:]) + '\\n')\n"
        "print('{\"exported\": \"' + sys.argv[1] + '\"}')\n")
    (tools / "lake").write_text(
        f"#!{sys.executable}\nimport json, sys\n"
        f"open({str(folder / 'judge.json')!r}, 'w').write(json.dumps(sys.argv[1:]))\n"
        f"print({verdict!r})\nraise SystemExit({status})\n")
    for tool in tools.iterdir():
        tool.chmod(0o755)
    return {**os.environ, "PATH": os.pathsep.join((str(tools), os.environ["PATH"]))}


ACCEPTED = "\n".join(["WARNING: Sandbox disabled, this run is not trustworthy.",
                      *(f"Running {c} kernel on solution\n{c} kernel accepts the solution"
                        for c in ("Lean paranoid", "lean4lean", "nanoda", "con-leche", "con-ron", "Lean default")),
                      "Your solution is okay!"])


def test_the_judge_compares_exports_of_the_challenge_and_the_proofs_with_every_checker(tmp_path):
    env = fake_tools(tmp_path, ACCEPTED)
    verdict = verify.judge(tmp_path, env)
    names = verify.config()["theorem_names"]
    assert verdict == dict(theorems=names, sandbox=False,
                           accepted=["Lean paranoid", "lean4lean", "nanoda", "con-leche", "con-ron", "Lean default"])
    assert verify.judged({"translated Rust": 1, "specification": 2, "proof files": 3}) == {
        **verdict, "rests_on": {"translated Rust": 1, "specification": 2, "proof files": 3}}
    assert verify.CHECKERS == tuple(verdict["accepted"])
    exports = [json.loads(line) for line in (tmp_path / "exports.jsonl").read_text().splitlines()]
    assert [e[0] for e in exports] == ["Challenge", "Proved"]
    for module, mark, *constants in exports:
        # The judge looks up each claim, the permitted axioms and what the kernel treats specially.
        assert mark == "--" and constants[:len(names)] == names
        assert {"propext", "Quot.sound", "Classical.choice", "Quot", "Nat", "String", "eagerReduce"} <= set(constants)
        assert json.loads((tmp_path / f"{module}.ndjson").read_text()) == {"exported": module}
    assert json.loads((tmp_path / "judge.json").read_text()) == [
        "comparator", "--config", "comparator.json", "--challenge-from-export", "Challenge.ndjson",
        "--solution-from-export", "Proved.ndjson", "--inadvisably-no-sandbox", "--paranoid"]
    assert json.loads((tmp_path / "comparator.json").read_text()) == verify.config()


@pytest.mark.parametrize("verdict, status, message", [
    ("error: Challenge and solution theorem statement do not match: 'Kit.each_step'", 1, "do not match"),
    ("error: Illegal axiom detected: 'cheat'", 1, "Illegal axiom"),
    (ACCEPTED, 1, "judge"),
    (ACCEPTED.replace("Your solution is okay!", ""), 0, "verdict"),
    (ACCEPTED.replace("nanoda kernel accepts the solution", ""), 0, "nanoda"),
])
def test_a_refusal_a_missing_verdict_or_a_checker_that_did_not_run_fails_the_proof(tmp_path, verdict, status,
                                                                                    message):
    with pytest.raises(verify.VerificationError, match=message):
        verify.judge(tmp_path, fake_tools(tmp_path, verdict, status))


def fake_lean(folder, listing, status=0):
    tools = folder / "bin"
    tools.mkdir()
    (tools / "lean").write_text(
        f"#!{sys.executable}\nimport sys\n"
        f"open({str(folder / 'asked.txt')!r}, 'w').write(' '.join(sys.argv[1:]))\n"
        f"print({listing!r}, end='')\nraise SystemExit({status})\n")
    (tools / "lean").chmod(0o755)
    return {**os.environ, "PATH": os.pathsep.join((str(tools), os.environ["PATH"]))}


def test_the_definitions_the_claims_rest_on_are_listed_and_counted_by_where_a_reader_finds_them(tmp_path):
    listing = ("School\tdefinition\tschool.replay.Line.checks\nSchool\tstructure\tschool.replay.Line\n"
               "Linear\tdefinition\tLinear.applyMove\nBounds\tdefinition\tTeacherKit.Size.Small\n"
               "Families\tinductive\tGradeSeven.Form\nLineCheck\tdefinition\tTeacherKit.Check.line\n")
    found = verify.rests_on(tmp_path, fake_lean(tmp_path, listing))
    assert found == [line.split("\t") for line in listing.splitlines()]
    assert verify.grouped(found) == {"translated Rust": 2, "specification": 3, "proof files": 1}
    # The script reads the claims and is told which files are ours.
    assert (tmp_path / "asked.txt").read_text() == "RestsOn.lean"
    assert "import Claims\n" in (tmp_path / "RestsOn.lean").read_text()
    assert (tmp_path / "ours.txt").read_text().split() == ["School", *verify.THEOREMS, *verify.CLAIM_MODULES]
    for bad in ("", "Mathlib\tdefinition\tNat.add\n", "School\tdefinition\n"):
        other = tmp_path / str(len(bad))
        other.mkdir()
        with pytest.raises(verify.VerificationError, match="rest on"):
            verify.rests_on(other, fake_lean(other, bad))
    failed = tmp_path / "failed"
    failed.mkdir()
    with pytest.raises(verify.VerificationError):
        verify.rests_on(failed, fake_lean(failed, listing, 1))


def test_the_fraction_lesson_starts_at_the_public_rust_reader_and_reaches_teaching():
    assert verify.CLAIMS.get("lesson_own_fractions") == ("FractionLesson", "lesson_exact")
    assert {"AllAssigned", "Fractions", "SolveNumber", "TeachNumber"} <= set(
        verify.prerequisites("FractionLesson"))
    statement = (verify.HERE / "Claims.lean").read_text().split(
        "def _root_.Claims.lesson_own_fractions : Prop :=\n")[1].split("\n\n")[0]
    assert "assignment.solve_fractions" in statement and "Work.teach number" in statement
    assert "realSolutions" in statement and "passed" in statement
    assert "rational" not in statement
    assert any(source == "assignment.rs" and module == "FractionEntry"
               for source, _, _, module, _ in verify.CONTROLS)


def test_arithmetic_checkers_and_byte_level_evaluator_are_claimed_and_controlled():
    for claim, target in [
        ("checked_same", ("Arithmetic", "check_same_ok")),
        ("checked_sum", ("Arithmetic", "check_sum_ok")),
        ("checked_difference", ("Arithmetic", "check_difference_ok")),
        ("checked_product", ("Arithmetic", "check_product_ok")),
        ("checked_quotient", ("Arithmetic", "check_quotient_ok")),
        ("checked_zero_divisor", ("Arithmetic", "check_zero_divisor_ok")),
        ("arith_grammar", ("ArithEval", "parse_ok")),
        ("arith_eval", ("ArithEval", "eval_ok")),
        ("arith_eval_fractions", ("ArithEval", "eval_fractions_ok")),
        ("arith_digit_add", ("ArithEval", "parse_digit_add")),
    ]:
        assert verify.CLAIMS.get(claim) == target
    assert {"Fractions"} <= set(verify.prerequisites("Arithmetic"))
    assert {"Arithmetic", "ReadBack"} <= set(verify.prerequisites("ArithEval"))
    assert verify.SOURCES["arith.rs"].name == "arith.rs"
    assert "rust/crates/kit-dsl/src/lib.rs" in verify.runtime_fingerprints()
    assert {(module, case) for file, _, _, module, case in verify.CONTROLS if file == "arith.rs"} == {
        ("ArithEval", "neg"), ("ArithEval", "⊢ False")}


def test_tier1_checkers_and_subst_evaluator_are_claimed_and_controlled():
    tier1_modules = {
        "order.rs": "Order",
        "divisibility.rs": "Divisibility",
        "proportion.rs": "Proportion",
        "numeration.rs": "Numeration",
        "subst.rs": "SubstEval",
        "measure.rs": "Measure",
    }
    for src, mod in tier1_modules.items():
        assert verify.SOURCES[src].name == src
        assert mod in verify.THEOREMS
        assert any(file == src and m == mod for file, _, _, m, _ in verify.CONTROLS)
    assert {"rust/crates/kit-math/src/approx.rs", "rust/crates/kit-math/src/clock.rs",
            "rust/crates/kit-math/src/unit.rs", "rust/crates/kit-dsl/src/eval.rs"} <= set(
        verify.runtime_fingerprints())
    assert len(verify.CONTROLS) == 42


def test_tier2_k8_checkers_are_claimed_and_controlled():
    tier2_modules = {
        "complex.rs": "Complex",
        "linalg.rs": "LinAlg",
        "poly.rs": "Poly",
        "geometry.rs": "Geometry",
        "mensuration.rs": "Mensuration",
        "shapes.rs": "Shapes",
        "exponents.rs": "Exponents",
        "stats.rs": "Stats",
        "data.rs": "Data",
        "series.rs": "Series",
    }
    for src, mod in tier2_modules.items():
        assert verify.SOURCES[src].name == src
        assert mod in verify.THEOREMS
        assert any(file == src and m == mod for file, _, _, m, _ in verify.CONTROLS)
    assert {"rust/crates/kit-math/src/complex.rs", "rust/crates/kit-math/src/coordinates.rs",
            "rust/crates/kit-math/src/geom.rs", "rust/crates/kit-math/src/matrix.rs",
            "rust/crates/kit-math/src/poly.rs", "rust/crates/kit-math/src/radical.rs",
            "rust/crates/kit-math/src/solver.rs", "rust/crates/kit-math/src/stats.rs"} <= set(
        verify.runtime_fingerprints())

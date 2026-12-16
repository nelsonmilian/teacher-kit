"""Verify the Rust grouped and compact parsers, affine lessons and square and cube root solver."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RUST = ROOT / "rust/crates/kit-math/src/school.rs"
MODULES = ("assignment.rs", "canonical.rs", "decimal.rs", "inverse.rs", "lesson.rs", "replay.rs")
SOURCES = {RUST.name: RUST, **{name: RUST.with_suffix("") / name for name in MODULES}}
BASE = ("Linear", "Bounds", "Families")
LINEAR = HERE.parent / "Linear.lean"
COVERAGE = HERE.parent / "coverage"

sys.path.insert(0, str(HERE.parent))
try:
    from lean_checks import (FAMILY_THEOREMS, LINEAR_THEOREMS, MATHLIB, SIZE_THEOREMS,
                             VerificationError, check_log, matches_toolchain, prepare,
                             validate_axioms, validate_theorem_inventory)
finally:
    sys.path.pop(0)

CHARON = "f981ec142c425fd41aa6b1087112af0cb55c9409"
THEOREMS = {
    "Linear": ("Linear", LINEAR_THEOREMS),
    "Bounds": ("TeacherKit.Size", SIZE_THEOREMS),
    "Families": ("GradeSeven", FAMILY_THEOREMS),
    "Reflected": ("TeacherKit.Reflected", ("run_left", "run_right", "complete", "bounded", "exact_real")),
    "Elimination": ("TeacherKit.Elimination", ("isolated", "constant", "matches_reference",
                                               "all_forms", "exact_real")),
    "Guard": ("TeacherKit.Elimination", ("bounded", "too_large_128")),
    "Invariant": ("TeacherKit.Elimination", ("map_solve", "move_solve", "prepend")),
    "Bytes": ("TeacherKit.Wire", ("first", "rest", "eaten", "mul_ten", "add_digit")),
    "Decimal": ("TeacherKit.Wire", ("digits_ok", "decimal_exact")),
    "Literal": ("TeacherKit.Wire", ("unsigned_ok", "literal_ok", "number_length")),
    "Syntax": ("TeacherKit.Wire", ("read_x", "read_number", "read_wrap")),
    "Chain": ("TeacherKit.Wire", ("read_apply", "read_script", "Script.length")),
    "Surface": ("TeacherKit.Wire", ("grouped_number", "grouped_script")),
    "Statement": ("TeacherKit.Wire", ("comparison", "Statement.length", "parse_complete")),
    "Lower": ("TeacherKit.Wire", ("value_exact", "map_exact", "normalize_stage", "apply_exact")),
    "Prepare": ("TeacherKit.Wire", ("expand_exact", "Statement.norm", "prepare_exact", "solves_row")),
    "Instruction": ("TeacherKit.Wire", ("slope_inside", "perform_exact")),
    "Tutorial": ("TeacherKit.Wire", ("teach_body", "teach_exact", "short")),
    "Compact": ("TeacherKit.Wire", ("compact_exact", "compact_body")),
    "Balance": ("TeacherKit.Balance", ("remove_exact", "balance_exact", "remaining")),
    "LineCheck": ("TeacherKit.Check", ("sign_eq", "affine_eq", "line_eq")),
    "Transform": ("TeacherKit.Check", ("flip", "transform")),
    "CheckedSteps": ("TeacherKit.Check", ("checks", "approved_sound", "checked_trace", "checked_constant",
                                          "checked_real", "checked_all_none")),
    "VerifiedInput": ("TeacherKit.Wire", ("exact_of_lesson", "row_exact", "checked_lesson", "verified_input")),
    "Resources": ("TeacherKit.Wire", ("script_bound", "coefficient_bound", "back_size", "two_lines",
                                      "output_bound", "verified_bounded")),
    "GradeSevenInput": ("TeacherKit.Wire", ("encode_source", "grade_seven", "zero_divisor")),
    "GradeEight": ("TeacherKit.Wire", ("ray_exact", "grade_eight")),
    "Rows": ("TeacherKit.Balance", ("clear_exact", "traced", "all_rows")),
    "TwoSides": ("TeacherKit.Balance", ("Pair.length", "parsed", "two_sides")),
    "RowBounds": ("TeacherKit.Balance", ("row_limits", "grade_eight_equations")),
    "Numeral": ("TeacherKit.Wire", ("numeral_length", "scalar_ok")),
    "Ordinary": ("TeacherKit.Wire", ("alone", "prefixed", "shift_ok")),
    "SimpleForms": ("TeacherKit.Wire", ("x_shift", "shift_x", "scalar_x", "x_over")),
    "DoubleForms": ("TeacherKit.Wire", ("px_shift", "outside")),
    "Classroom": ("TeacherKit.Wire", ("form_operand", "text_limit", "same_parse",
                                      "grade_seven_classroom", "grade_eight_classroom")),
    "Board": ("TeacherKit.Balance", ("board_read", "classroom_pair", "board_equation")),
    "Dispatch": ("TeacherKit.Dispatch", ("new_exact", "solve_single", "single", "refused", "fallback",
                                         "multiple", "both")),
    "Taught": ("TeacherKit.Dispatch", ("grouped", "grouped_pair", "classroom_seven", "divide_zero",
                                       "classroom_equations", "classroom_inequalities")),
    "Example": ("TeacherKit.Wire", ("three_x_plus_two",)),
    "PowerFloor": ("TeacherKit.Powers", ("power", "floor_exact")),
    "PowerChoice": ("TeacherKit.Powers", ("result", "zero", "invalid", "choose_exact")),
    "PowerReal": ("TeacherKit.Powers", ("magnitude", "real_solutions")),
    "PowerText": ("TeacherKit.Powers", ("letter_true", "power_ok", "integer_ok")),
    "PowerInput": ("TeacherKit.Powers", ("text_length", "parse_complete", "grade_eight_roots", "negative_square")),
    "ReadBack": ("TeacherKit.Wire", ("consume", "optional_sign", "read_unsigned", "digit_or",
                                     "read_digits", "append_digits")),
    "ReadRoot": ("TeacherKit.Powers", ("not_letter", "read_power", "read_integer")),
    "AllRead": ("TeacherKit.Powers", ("roots_total", "solve_total", "parse_total", "parse_iff",
                                      "reject_iff")),
    "ReadNumbers": ("TeacherKit.Accept", ("split_byte", "read_literal", "read_scalar")),
    "ReadGrouped": ("TeacherKit.Accept", ("fuel_pred", "read_side", "read_join")),
    "ReadShift": ("TeacherKit.Accept", ("read_shift", "read_leading")),
    "ReadOperand": ("TeacherKit.Accept", ("read_coefficient", "read_operand")),
    "ReadAssignment": ("TeacherKit.Accept", ("read_comparison", "parse_total", "accepted")),
    "Recover": ("TeacherKit.Accept", ("Appends.safe", "Joined.safe", "Grouped.safe", "Shifted.safe",
                                      "Written.safe", "Assigned.safe", "nonzero", "small", "value_read")),
    "ExpandRead": ("TeacherKit.Accept", ("change_read", "expand_read", "prepare_read", "invalid_stage",
                                         "invalid_expand", "invalid_expr")),
    "SpellNumber": ("TeacherKit.Accept", ("Valid.length", "Bare.length", "Bare.lead", "read_part",
                                          "Valid.literal_ok", "Bare.scalar_ok")),
    "SpellGrouped": ("TeacherKit.Accept", ("Joined.properties", "Grouped.length", "Grouped.read",
                                           "Grouped.operand")),
    "SpellShift": ("TeacherKit.Accept", ("Shifted.length", "Written.length", "Shifted.read",
                                         "Bare.prefixed", "from_x")),
    "SpellOperand": ("TeacherKit.Accept", ("Shifted.no_slash", "Written.operand")),
    "SpellAssignment": ("TeacherKit.Accept", ("Assigned.length", "parse_iff", "reject_iff", "unique")),
    "AllAssigned": ("TeacherKit.Accept", ("fallback_iff", "refused_iff", "taught", "single_read",
                                          "pair_read", "parsed_solved", "solve_total")),
}
BRIDGES = tuple(m for m in THEOREMS if m not in BASE)

# One changed source line per control. Require failure in the intended proof case.
CONTROLS = (
    ("school.rs", b"Self::Le => Self::Ge,", b"Self::Le => Self::Gt,", "Reflected", "Le"),
    ("school.rs", b"let delta = right.b - left.b;", b"let delta = left.b - right.b;", "Elimination", "pos.eq"),
    ("school.rs", b"Self::Le => !matches!(cmp, Ordering::Less),",
     b"Self::Le => matches!(cmp, Ordering::Greater),", "Elimination", "inr.inl.le"),
    ("decimal.rs", b"acc.checked_mul(10)", b"acc.checked_mul(9)", "Decimal", "cons"),
    ("canonical.rs", b"Ok((Sign::Le, tail(s)))", b"Ok((Sign::Lt, tail(s)))", "Statement", "h_2"),
    ("lesson.rs", b"(Undo::SubtractFrom, -one, n.clone())",
     b"(Undo::SubtractFrom, one, n.clone())", "Lower", "SubLeft"),
    ("lesson.rs", b"(if negative { sign.flip() } else { sign }, bound * n)",
     b"(sign, bound * n)", "Instruction", "inl.Div"),
    ("lesson.rs", b"Instructions::Two(first, last)", b"Instructions::Two(last, first)", "Tutorial", "two.refine_1"),
    ("lesson.rs", b"let term = rhs.a.clone();", b"let term = self.a.clone();", "Balance", "pos"),
    ("canonical.rs", b"Ok(Parsed::Both(a, sign, b))", b"Ok(Parsed::Both(b, sign, a))",
     "TwoSides", "⊢ p.right.chain = p.left.chain ∧ p.left.chain = p.right.chain"),
    ("canonical.rs", b"let (n, s) = scalar(tail(s), true)?;", b"let (n, s) = scalar(tail(s), false)?;",
     "Ordinary", "h_1"),
    ("replay.rs", b"Ordering::Less => self.sign.flip(),", b"Ordering::Less => self.sign,",
     "Transform", "multiply.inl"),
    ("replay.rs", b"Ok(expected == *after)", b"Ok(expected.left == after.left && expected.sign == after.sign)",
     "CheckedSteps", "some"),
    ("assignment.rs", b"swap: p.swap,", b"swap: false,", "Dispatch", "⊢ p.swap = false"),
    ("assignment.rs", b"history.teach(self.sign, *swap, l, r)?", b"history.teach(self.sign, *swap, r, l)?",
     "Dispatch", "Isolated"),
    ("inverse.rs", b"if self.power(odd) <= n", b"if self.power(odd) < n", "PowerFloor", "pos.refine_1"),
    ("inverse.rs", b"Self::Square => Roots::Pair(answer)", b"Self::Square => Roots::One(false, answer)",
     "PowerChoice", "Square.false.isTrue"),
    ("inverse.rs", b"Ok(((negative, n as u32), s))", b"Ok(((false, n as u32), s))",
     "PowerText", "⊢ neg = false"),
    # A trailing byte never occurs in the generated forward examples.
    # Check both reverse implications on the actual Rust readers.
    ("inverse.rs", b"if !rest.is_empty() {", b"if rest.len() > 1 {",
     "AllRead", "⊢ 1 < (↑c).length"),
    ("canonical.rs", b"if !s.is_empty() {", b"if s.len() > 1 {",
     "ReadAssignment", "⊢ (↑v).length ≤ 1 →"),
)


def prerequisites(module: str) -> tuple[str, ...]:
    """Recompile all local imports that depend on the Rust translation after a mutation."""
    required = set()

    def visit(name):
        for dep in re.findall(r"(?m)^import (\w+)$", (HERE / f"{name}.lean").read_text()):
            if dep in BRIDGES and dep not in required:
                required.add(dep)
                visit(dep)

    visit(module)
    return tuple(m for m in BRIDGES if m in required)


def run(args, cwd, env, *, expect_case=None):
    result = subprocess.run(args, cwd=cwd, env=env, text=True, capture_output=True, timeout=240)
    log = result.stdout + result.stderr
    if expect_case:
        # A syntax error or missing dependency is not evidence of a working control.
        diagnostic = expect_case if expect_case.startswith("⊢ ") else f"case {expect_case}"
        if (result.returncode != 1 or "error: unsolved goals" not in log
                or diagnostic not in log.splitlines()):
            raise VerificationError(f"Expected a proof failure in case {expect_case}\n{log[-1500:]}")
    elif result.returncode:
        raise VerificationError(f"{args[0]} failed\n{log[-2000:]}")
    return log


def copy_sources(work):
    # Both the certificate runner and the Rust translation use the complete module.
    shutil.copyfile(LINEAR, work / "Linear.lean")
    for module in ("Bounds", "Families"):
        shutil.copyfile(COVERAGE / f"{module}.lean", work / f"{module}.lean")
    for module in BRIDGES:
        shutil.copyfile(HERE / f"{module}.lean", work / f"{module}.lean")


def validate(log, module):
    namespace, names = THEOREMS[module]
    return check_log(log, {f"{namespace}.{n}" for n in names})


def sha(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def fingerprints():
    paths = [*SOURCES.values(), LINEAR, HERE/"verify.py", HERE.parent/"lean_checks.py",
             COVERAGE/"Bounds.lean", COVERAGE/"Families.lean", *(HERE/f"{m}.lean" for m in BRIDGES)]
    return {str(p.relative_to(ROOT)): sha(p) for p in paths}


def controls():
    return [dict(source=name, original=before.decode(), changed=after.decode(), module=module, case=case)
            for name, before, after, module, case in CONTROLS]


def validate_record(record):
    """Detect stale or incomplete local evidence. The proof itself is rerun by check()."""
    if record.get("inputs") != fingerprints() or record.get("rejected") != controls():
        raise VerificationError("Stale sources or missing Rust mutations")
    if (not matches_toolchain(record) or record.get("charon") != CHARON
            or not all(re.fullmatch("[0-9a-f]{64}", record.get(k, ""))
                       for k in ("aeneas", "backend_manifest", "translation"))):
        raise VerificationError("Incomplete toolchain or translation record")
    modules = record.get("axioms", {})
    if set(modules) != set(THEOREMS):
        raise VerificationError("Incomplete proof inventory")
    for module, (namespace, names) in THEOREMS.items():
        found = list(modules[module].items())
        validate_theorem_inventory(found, frozenset(f"{namespace}.{name}" for name in names))
        validate_axioms(found)


def check(home: Path, work: Path, control: bool):
    inputs = fingerprints()
    charon, aeneas = home / "charon", home / "aeneas"
    backend = home / "backends/lean"
    env, version = prepare(backend, work=work)
    if CHARON not in run([charon, "version"], work, env):
        raise VerificationError("Use the Charon version pinned by the Aeneas release")
    copy_sources(work)

    inventory = {}

    def compile_module(name, *, expect_case=None):
        log = run(["lean", "-o", name + ".olean", name + ".lean"], work, env,
                  expect_case=expect_case)
        if name in THEOREMS and not expect_case:
            inventory.setdefault(name, validate(log, name))
        return log

    for module in BASE:
        compile_module(module)

    def translate(sources):
        # Compile the actual module as a crate, with its children alongside it.
        # No source rewrites, stubs or pre-generated Lean.
        for name, data in sources.items():
            (work / name).write_bytes(data)
        for module in ("School", *BRIDGES):
            (work / f"{module}.olean").unlink(missing_ok=True)
        for name in ("school.llbc", "School.lean"):
            (work / name).unlink(missing_ok=True)
        run([charon, "rustc", "--preset=aeneas", "--sysroot", "default", "--dest-file",
             "school.llbc", "--", "--edition=2021", "--crate-type", "lib", RUST.name], work, env)
        run([aeneas, "-backend", "lean", "-use-lean-modules", "false", "-dest", ".", "school.llbc"],
            work, env)
        generated = (work / "School.lean").read_text()
        if re.search(r"(?m)^\s*(?:axiom|opaque|sorry|admit)\b", generated):
            raise VerificationError("Review an opaque declaration in the Rust translation")
        compile_module("School")
        return hashlib.sha256(generated.encode()).hexdigest()

    sources = {name: path.read_bytes() for name, path in SOURCES.items()}
    translated = translate(sources)
    proofs = "".join(compile_module(m) for m in BRIDGES)
    print(version)
    for name, data in sources.items():
        print(f"Production {name} SHA-256", hashlib.sha256(data).hexdigest())
    print("Translated School.lean SHA-256", translated)
    print(proofs.strip(), flush=True)
    for file, before, after, module, case in CONTROLS if control else ():
        source = sources[file]
        if source.count(before) != 1:
            raise VerificationError(f"Review mutation site {file} {before!r}")
        if translate({**sources, file: source.replace(before, after)}) == translated:
            raise VerificationError("The Rust mutation was not translated")
        for dep in prerequisites(module):
            compile_module(dep)
        compile_module(module, expect_case=case)
        print(f"Lean rejected the retranslated Rust mutation {after.decode()} in {module}, case {case}.",
              flush=True)
    if inputs != fingerprints():
        raise VerificationError("Inputs changed during verification")
    if control:
        record = dict(inputs=inputs, axioms=inventory, rejected=controls(), lean=version, mathlib=MATHLIB,
                      charon=CHARON, aeneas=sha(aeneas), backend_manifest=sha(backend/"lake-manifest.json"),
                      translation=translated)
        validate_record(record)
        return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aeneas", type=Path, default=os.environ.get("AENEAS_HOME"),
                        help="directory containing charon, aeneas and backends/lean")
    parser.add_argument("--control", action="store_true",
                        help="retranslate incorrect copies and require the expected proof failures")
    parser.add_argument("--report", type=Path, help="write the source hashes and verified inventory after all controls")
    args = parser.parse_args()
    if not args.aeneas:
        parser.error("Pass --aeneas or set AENEAS_HOME. See rust_proof/README.md.")
    if args.report and not args.control:
        parser.error("--report requires --control")
    try:
        with tempfile.TemporaryDirectory(prefix="kit-order-proof-") as tmp:
            record = check(args.aeneas.resolve(), Path(tmp), args.control)
        if args.report:
            args.report.parent.mkdir(exist_ok=True, parents=True)
            args.report.write_text(json.dumps(record, indent=2, ensure_ascii=False)+"\n", encoding="utf8")
    except (VerificationError, OSError, subprocess.TimeoutExpired) as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()

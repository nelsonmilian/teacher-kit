"""Run targeted grader mutation controls in an isolated temporary copy of rust/.

Each control mutates one guard in math-engine-grader or math-engine-core (domain restrictions,
inequality direction, rounding endpoints, requested forms, sign/variable checks) and requires
the grader test suites (`correctness_table` and the seeded `generative` properties) to reject
the mutant.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# (id, relative_path_under_rust, original, mutated, expected_failure_marker)
CONTROLS = (
    (
        "dropped_domain_hole",
        "crates/math-engine-core/src/expression/functions.rs",
        "excluded: d.holes.clone(),",
        "excluded: Vec::new(),",
        "extra hole rejected",
    ),
    (
        "wrong_inequality_direction",
        "crates/math-engine-grader/src/lib.rs",
        "if submitted.sign != required.sign || submitted.value != required.value {",
        "if submitted.value != required.value {",
        "family=isolated",
    ),
    (
        "wrong_within_upper_endpoint",
        "crates/math-engine-grader/src/lib.rs",
        "let inside = val >= low && val <= high;",
        "let inside = val >= low;",
        "family=decimals",
    ),
    (
        "bypassed_algebra_form_check",
        "crates/math-engine-grader/src/lib.rs",
        "return Some(form_grade);",
        'let _ = form_grade; return Some("right");',
        "family=algebra",
    ),
    (
        "bypassed_number_form_check",
        "crates/math-engine-grader/src/lib.rs",
        "return Some(required_form(rule, written_number(&text).as_ref()));",
        'let _ = rule; return Some("right");',
        "family=fractions",
    ),
    (
        "false_accept_wrong_variable",
        "crates/math-engine-grader/src/structured.rs",
        "if lhs != variable && rhs != variable {",
        "if lhs.len() != 1 && rhs.len() != 1 {",
        "wrong variable",
    ),
    (
        "false_accept_wrong_sign",
        "crates/math-engine-grader/src/lib.rs",
        "let same = a == b;",
        "let same = a.abs() == b.abs();",
        "family=fractions",
    ),
    (
        "wrong_within_lower_endpoint",
        "crates/math-engine-grader/src/lib.rs",
        "let inside = val >= low && val <= high;",
        "let inside = val <= high;",
        "case=within strictly below lower bound",
    ),
    (
        "bypassed_simplified_fraction_form",
        "crates/math-engine-grader/src/numbers.rs",
        "if rule.simplified == Some(true) && bottom != r.value.denom() {",
        "if rule.simplified == Some(true) && false {",
        "case=requested simplified unreduced",
    ),
    (
        "bypassed_money_form",
        "crates/math-engine-grader/src/numbers.rs",
        '        "money" => match read {\n            Some(r) if r.form == NumForm::Money => "right",\n            _ => "money",\n        },',
        '        "money" => match read {\n            Some(_r) => "right",\n            _ => "money",\n        },',
        "case=currency bare fails money rule",
    ),
    (
        "bypassed_scientific_figures",
        "crates/math-engine-grader/src/numbers.rs",
        "&& rule.figures.is_none_or(|f| r.sig_figs == Some(f)) =>",
        "&& rule.figures.is_none_or(|_| true) =>",
        "case=scientific notation wrong figures",
    ),
    (
        "bypassed_percent_scale",
        "crates/math-engine-grader/src/numbers.rs",
        "    if is_percent {\n        val = val.checked_div(&Rational::from_i64(100)).ok()?;\n    }\n    let form = if is_percent {",
        "    if false {\n        val = val.checked_div(&Rational::from_i64(100)).ok()?;\n    }\n    let form = if is_percent {",
        "case=percent matches decimal when open",
    ),
)


def validate_sites(rust_root: Path = ROOT / "rust") -> list[str]:
    """Ensure every mutation site appears exactly once in the live Rust sources."""
    problems = []
    for name, rel, before, after, _ in CONTROLS:
        path = rust_root / rel
        if not path.is_file():
            problems.append(f"{name}: missing file {rel}")
            continue
        text = path.read_text(encoding="utf-8")
        count = text.count(before)
        if count != 1:
            problems.append(f"{name}: expected 1 match for {before!r} in {rel}, found {count}")
        if before == after:
            problems.append(f"{name}: mutation is a no-op")
    return problems


def run_controls() -> tuple[list[dict], list[dict]]:
    problems = validate_sites()
    if problems:
        raise RuntimeError("Invalid mutation controls:\n" + "\n".join(problems))
    killed, survived = [], []
    with tempfile.TemporaryDirectory(prefix="kit-grader-mut-") as td:
        work = Path(td) / "rust"
        work.mkdir()
        shutil.copyfile(ROOT / "rust/Cargo.toml", work / "Cargo.toml")
        shutil.copyfile(ROOT / "rust/Cargo.lock", work / "Cargo.lock")
        shutil.copytree(ROOT / "rust/crates", work / "crates")
        env = {**os.environ, "CARGO_INCREMENTAL": "0", "CARGO_TARGET_DIR": str(Path(td) / "target")}
        cmd = ["cargo", "test", "--manifest-path", str(work / "Cargo.toml"),
               "-p", "math-engine-grader", "--test", "correctness_table", "--test", "generative", "--offline", "-q"]
        base = subprocess.run(cmd, cwd=work, env=env, text=True, capture_output=True)
        if base.returncode != 0:
            raise RuntimeError(f"Unmutated baseline failed:\n{base.stdout}\n{base.stderr}")
        for name, rel, before, after, marker in CONTROLS:
            target = work / rel
            original = target.read_text(encoding="utf-8")
            assert original.count(before) == 1, name
            try:
                target.write_text(original.replace(before, after, 1), encoding="utf-8")
                res = subprocess.run(cmd, cwd=work, env=env, text=True, capture_output=True)
                out = res.stdout + res.stderr
                if res.returncode != 0 and marker in out:
                    hit = next((line.strip() for line in out.splitlines() if marker in line), marker)
                    killed.append({"name": name, "file": rel, "marker": marker, "diagnostic": hit})
                    print(f"KILLED   {name}: {hit}", flush=True)
                else:
                    survived.append({"name": name, "file": rel, "returncode": res.returncode, "output": out[-400:]})
                    print(f"SURVIVED {name}: rc={res.returncode}", flush=True)
            finally:
                target.write_text(original, encoding="utf-8")
    return killed, survived


def main() -> int:
    killed, survived = run_controls()
    print(f"Summary: {len(killed)} killed, {len(survived)} survived (of {len(CONTROLS)})")
    return 0 if not survived else 1


if __name__ == "__main__":
    sys.exit(main())

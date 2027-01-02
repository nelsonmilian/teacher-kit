"""Run targeted step-chain certificate mutation controls in an isolated temporary copy of rust/.

Each control mutates one obligation in `math-engine-core/src/step_cert.rs` and requires
`cargo test -p math-engine-core --test step_cert_adversarial` to kill the mutant with its
expected failure marker.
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
        "first_step_prev_none",
        "crates/math-engine-core/src/step_cert.rs",
        '        if i == 0 {\n            if step.prev_step_id.is_some() {\n                return Err(fail("first step must have no prev_step_id"));\n            }',
        '        if i == 0 {\n            if false && step.prev_step_id.is_some() {\n                return Err(fail("first step must have no prev_step_id"));\n            }',
        "rejects_first_step_with_prev_id",
    ),
    (
        "prev_step_id_link",
        "crates/math-engine-core/src/step_cert.rs",
        '        } else if step.prev_step_id.as_deref() != Some(w.steps[i - 1].step_id.as_str()) {\n            return Err(fail("step prev_step_id does not match preceding step_id"));\n        }',
        '        } else if false {\n            return Err(fail("step prev_step_id does not match preceding step_id"));\n        }',
        "rejects_swapped_or_broken_step_id_link",
    ),
    (
        "duplicate_step_id",
        "crates/math-engine-core/src/step_cert.rs",
        '        if !seen_ids.insert(step.step_id.as_str()) {\n            return Err(fail("duplicate step_id in step chain"));\n        }',
        '        if false && !seen_ids.insert(step.step_id.as_str()) {\n            return Err(fail("duplicate step_id in step chain"));\n        }',
        "rejects_duplicate_step_id",
    ),
    (
        "displayed_after_sign_check",
        "crates/math-engine-core/src/step_cert.rs",
        '        if normalize_rendered_display(&step.displayed_after)\n            != canonical_rendered_line(&step.after, &after_sign)\n        {\n            return Err(fail(\n                "displayed step line does not match canonical rendered step after-state",\n            ));\n        }',
        '        if false {\n            return Err(fail(\n                "displayed step line does not match canonical rendered step after-state",\n            ));\n        }',
        "rejects_altered_rendered_sign_in_line",
    ),
    (
        "displayed_op_check",
        "crates/math-engine-core/src/step_cert.rs",
        '        if step.displayed_op.trim() != expected_op {\n            return Err(fail(\n                "displayed operation does not match stated rule, operand, and sign transition",\n            ));\n        }',
        '        if false {\n            return Err(fail(\n                "displayed operation does not match stated rule, operand, and sign transition",\n            ));\n        }',
        "rejects_altered_displayed_operation",
    ),
    (
        "variable_binding",
        "crates/math-engine-core/src/step_cert.rs",
        '    if derived.derivation.variable != w.variable {\n        return Err(fail("witness variable does not match task variable"));\n    }',
        '    if false {\n        return Err(fail("witness variable does not match task variable"));\n    }',
        "rejects_wrong_variable_in_witness",
    ),
    (
        "claimed_answer_check",
        "crates/math-engine-core/src/step_cert.rs",
        '    if !exact_match {\n        return Err(fail(\n            "claimed answer does not match independently derived complete solution and requested form",\n        ));\n    }',
        '    if false && !exact_match {\n        return Err(fail(\n            "claimed answer does not match independently derived complete solution and requested form",\n        ));\n    }',
        "rejects_tampered_claimed_answer",
    ),
    (
        "task_binding",
        "crates/math-engine-core/src/step_cert.rs",
        '        if self.task.task_id != expected.task_id\n            || self.task.statement != expected.statement\n            || self.task.givens != expected.givens\n            || self.task.assumptions != expected.assumptions\n            || self.task.requested_form != expected.requested_form\n            || self.task.require_substitution_check != expected.require_substitution_check\n        {',
        '        if false\n        {',
        "rejects_substituted_task_or_givens",
    ),
    (
        "unsupported_assumption_check",
        "crates/math-engine-core/src/step_cert.rs",
        '        if !allowed.iter().any(|a| a.to_lowercase() == norm) {\n            return Err(fail(\n                "unsupported domain assumption: step_chains.linear.v1 certifies solutions over all real numbers only",\n            ));\n        }',
        '        if false {\n            return Err(fail(\n                "unsupported domain assumption: step_chains.linear.v1 certifies solutions over all real numbers only",\n            ));\n        }',
        "rejects_unsupported_domain_assumption",
    ),
    (
        "incompatible_form_check",
        "crates/math-engine-core/src/step_cert.rs",
        '        _ => Err(fail(\n            "requested_form is incompatible with task relation and derived outcome",\n        )),',
        '        _ => Ok(formatted_answer.to_string()),',
        "rejects_incompatible_requested_form",
    ),
    (
        "substitution_check_enforcement",
        "crates/math-engine-core/src/step_cert.rs",
        '    if w.task.require_substitution_check && w.substitution_check.is_none() {\n        return Err(fail("missing required substitution check witness"));\n    }',
        '    if false && w.task.require_substitution_check && w.substitution_check.is_none() {\n        return Err(fail("missing required substitution check witness"));\n    }',
        "rejects_missing_or_wrong_substitution_check",
    ),
    (
        "interval_form_rendering",
        "crates/math-engine-core/src/step_cert.rs",
        '        ("interval", Outcome::Isolated) if start_sign != "=" => {\n            let (goal, bound) = isolated_goal_and_bound(formatted_answer)?;\n            format_interval_box(&goal, &bound)\n        }',
        '        ("interval", Outcome::Isolated) if start_sign != "=" => Ok(formatted_answer.to_string()),',
        "rejects_inequality_for_interval_form",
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
        raise RuntimeError("Invalid step-chain mutation controls:\n" + "\n".join(problems))
    killed, survived = [], []
    with tempfile.TemporaryDirectory(prefix="kit-step-chain-mut-") as td:
        work = Path(td) / "rust"
        work.mkdir()
        shutil.copyfile(ROOT / "rust/Cargo.toml", work / "Cargo.toml")
        shutil.copyfile(ROOT / "rust/Cargo.lock", work / "Cargo.lock")
        shutil.copytree(ROOT / "rust/crates", work / "crates")
        env = {**os.environ, "CARGO_INCREMENTAL": "0", "CARGO_TARGET_DIR": str(Path(td) / "target")}
        cmd = [
            "cargo", "test", "--manifest-path", str(work / "Cargo.toml"),
            "-p", "math-engine-core", "--test", "step_cert_adversarial", "--offline", "-q",
        ]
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

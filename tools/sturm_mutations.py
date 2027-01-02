"""Run targeted Sturm certificate mutation controls in an isolated temporary copy of rust/.

Each control mutates one obligation in `math-engine-core/src/sturm_cert.rs` and requires
`cargo test -p math-engine-core --test sturm_cert_adversarial` to kill the mutant with its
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
        "sf1_product_identity",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if !Poly::check_poly_equal(&gs, &w.poly) {\n        return Err(fail("square-free product identity P = G * S failed"));\n    }',
        '    if false && !Poly::check_poly_equal(&gs, &w.poly) {\n        return Err(fail("square-free product identity P = G * S failed"));\n    }',
        "rejects_altered_poly_sf1",
    ),
    (
        "sf2_derivative_divisibility",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if !Poly::check_poly_equal(&gqp, &w.poly.derivative()) {\n        return Err(fail("square-free derivative divisibility P\' = G * Q\' failed"));\n    }',
        '    if false && !Poly::check_poly_equal(&gqp, &w.poly.derivative()) {\n        return Err(fail("square-free derivative divisibility P\' = G * Q\' failed"));\n    }',
        "rejects_bad_derivative_quotient_sf2",
    ),
    (
        "sf3_bezout_square_free",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if !Poly::check_poly_equal(&bezout_sum, &one_poly) {\n        return Err(fail("square-free Bezout identity U*S + V*S\' = 1 failed"));\n    }',
        '    if false && !Poly::check_poly_equal(&bezout_sum, &one_poly) {\n        return Err(fail("square-free Bezout identity U*S + V*S\' = 1 failed"));\n    }',
        "rejects_non_square_free_bezout_sf3",
    ),
    (
        "st2_positive_scale",
        "crates/math-engine-core/src/sturm_cert.rs",
        '        if !is_pos(&step.scale) {\n            return Err(fail("Sturm step scale must be strictly positive"));\n        }',
        '        if false && !is_pos(&step.scale) {\n            return Err(fail("Sturm step scale must be strictly positive"));\n        }',
        "rejects_non_positive_sturm_scale_st2",
    ),
    (
        "st2_signed_remainder_recurrence",
        "crates/math-engine-core/src/sturm_cert.rs",
        '        if !Poly::check_poly_equal(&reconstructed, p_prev) {\n            return Err(fail("Sturm signed remainder recurrence failed"));\n        }',
        '        if false && !Poly::check_poly_equal(&reconstructed, p_prev) {\n            return Err(fail("Sturm signed remainder recurrence failed"));\n        }',
        "rejects_wrong_sturm_remainder_sign_st2",
    ),
    (
        "st2_strict_degree_drop",
        "crates/math-engine-core/src/sturm_cert.rs",
        '        if p_next.is_zero() || p_next.degree() >= p_curr.degree() {\n            return Err(fail("Sturm chain degree must strictly decrease"));\n        }',
        '        if p_next.is_zero() {\n            return Err(fail("Sturm chain degree must strictly decrease"));\n        }',
        "rejects_non_decreasing_sturm_degree_st2",
    ),
    (
        "global_bound_infinity_variations",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if sturm_variations(&w.sturm_chain, &neg_b) != v_neg_inf\n        || sturm_variations(&w.sturm_chain, &w.bound) != v_pos_inf\n    {\n        return Err(fail("global bound does not match infinity Sturm variations"));\n    }',
        '    if false {\n        return Err(fail("global bound does not match infinity Sturm variations"));\n    }',
        "rejects_truncated_global_bound",
    ),
    (
        "open_interval_sturm_uniqueness",
        "crates/math-engine-core/src/sturm_cert.rs",
        '                if sturm_open_count(&w.sturm_chain, low, high) != Some(1) {\n                    return Err(fail("open isolating interval does not contain strictly one root"));\n                }',
        '                if false {\n                    return Err(fail("open isolating interval does not contain strictly one root"));\n                }',
        "rejects_opposite_signs_multi_root_interval",
    ),
    (
        "interval_count_coverage",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if w.intervals.len() != total {\n        return Err(fail("interval count does not match Sturm root count"));\n    }',
        '    if false {\n        return Err(fail("interval count does not match Sturm root count"));\n    }',
        "rejects_missing_interval",
    ),
    (
        "st3_constant_termination",
        "crates/math-engine-core/src/sturm_cert.rs",
        '    if last.degree() != Some(0) || last.leading().is_none_or(Rational::is_zero) {\n        return Err(fail("Sturm chain must terminate at a nonzero constant"));\n    }',
        '    if false {\n        return Err(fail("Sturm chain must terminate at a nonzero constant"));\n    }',
        "rejects_non_constant_sturm_end_st3",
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
        raise RuntimeError("Invalid Sturm mutation controls:\n" + "\n".join(problems))
    killed, survived = [], []
    with tempfile.TemporaryDirectory(prefix="kit-sturm-mut-") as td:
        work = Path(td) / "rust"
        work.mkdir()
        shutil.copyfile(ROOT / "rust/Cargo.toml", work / "Cargo.toml")
        shutil.copyfile(ROOT / "rust/Cargo.lock", work / "Cargo.lock")
        shutil.copytree(ROOT / "rust/crates", work / "crates")
        env = {**os.environ, "CARGO_INCREMENTAL": "0", "CARGO_TARGET_DIR": str(Path(td) / "target")}
        cmd = [
            "cargo", "test", "--manifest-path", str(work / "Cargo.toml"),
            "-p", "math-engine-core", "--test", "sturm_cert_adversarial", "--offline", "-q",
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

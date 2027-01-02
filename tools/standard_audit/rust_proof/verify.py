"""Verify the Rust grouped and compact parsers, affine lessons and square and cube root solver.

Lean checks every proof about the translated Rust. Lean's comparator then judges the claims of Claims.lean:
each is proved, as stated there, from the three standard axioms."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import threading

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RUST = ROOT / "rust/crates/math-engine-core/src/school.rs"
MODULES = (
    "arith.rs", "assignment.rs", "canonical.rs", "complex.rs", "data.rs", "decimal.rs",
    "divisibility.rs", "exponents.rs", "fraction.rs", "geometry.rs", "inverse.rs", "lesson.rs",
    "linalg.rs", "measure.rs", "mensuration.rs", "numeration.rs", "order.rs", "poly.rs",
    "proportion.rs", "replay.rs", "series.rs", "shapes.rs", "stats.rs", "subst.rs",
)
SOURCES = {RUST.name: RUST, **{name: RUST.with_suffix("") / name for name in MODULES}}
# Capture the surrounding runtime separately. These files are not translated to Lean.
RUNTIME = (
    "rust/crates/math-engine-core/src/algebra.rs", "rust/crates/math-engine-core/src/approx.rs",
    "rust/crates/math-engine-core/src/certificate.rs", "rust/crates/math-engine-core/src/certify.rs",
    "rust/crates/math-engine-core/src/clock.rs",
    "rust/crates/math-engine-core/src/complex.rs", "rust/crates/math-engine-core/src/coordinates.rs",
    "rust/crates/math-engine-core/src/exact.rs", "rust/crates/math-engine-core/src/expression.rs",
    "rust/crates/math-engine-core/src/expression/plot.rs",
    "rust/crates/math-engine-core/src/geom.rs", "rust/crates/math-engine-core/src/linear.rs",
    "rust/crates/math-engine-core/src/linear/numbers.rs", "rust/crates/math-engine-core/src/matrix.rs",
    "rust/crates/math-engine-core/src/poly.rs", "rust/crates/math-engine-core/src/power.rs",
    "rust/crates/math-engine-core/src/proof.rs", "rust/crates/math-engine-core/src/quotient.rs",
    "rust/crates/math-engine-core/src/radical.rs", "rust/crates/math-engine-core/src/rational.rs",
    "rust/crates/math-engine-core/src/real_root.rs", "rust/crates/math-engine-core/src/region.rs",
    "rust/crates/math-engine-core/src/roots.rs", "rust/crates/math-engine-core/src/solver/factors.rs",
    "rust/crates/math-engine-core/src/solver.rs", "rust/crates/math-engine-core/src/step_cert.rs",
    "rust/crates/math-engine-core/src/sturm_cert.rs",
    "rust/crates/math-engine-core/src/stats.rs", "rust/crates/math-engine-core/src/trig.rs",
    "rust/crates/math-engine-core/src/unit.rs",
    "rust/crates/math-engine-core/src/value.rs", "rust/crates/math-engine-core/src/writing.rs",
    "rust/crates/math-engine-dsl/src/classroom.rs", "rust/crates/math-engine-dsl/src/data.rs",
    "rust/crates/math-engine-dsl/src/eval.rs", "rust/crates/math-engine-dsl/src/fractions.rs",
    "rust/crates/math-engine-dsl/src/lib.rs",
    "rust/crates/math-engine-dsl/src/models.rs", "rust/crates/math-engine-dsl/src/notation.rs",
    "rust/crates/math-engine-dsl/src/polynomial.rs", "rust/crates/math-engine-dsl/src/pyramid.rs",
    "rust/crates/math-engine-dsl/src/shapes.rs", "rust/crates/math-engine-dsl/src/spatial.rs",
    "rust/crates/math-engine-dsl/src/steps.rs", "rust/crates/math-engine-dsl/src/structure.rs",
    "rust/crates/math-engine-dsl/src/work.rs",
    "rust/crates/math-engine-schema/src/box_plot.rs", "rust/crates/math-engine-schema/src/fractions.rs",
    "rust/crates/math-engine-schema/src/generated.rs", "rust/crates/math-engine-schema/src/lib.rs",
    "rust/crates/math-engine-schema/src/linear.rs", "rust/crates/math-engine-schema/src/number_line.rs",
    "rust/crates/math-engine-schema/src/power.rs", "rust/crates/math-engine-schema/src/proof.rs",
    "rust/crates/math-engine-schema/src/stated.rs", "rust/crates/math-engine-schema/src/statement.rs",
    "rust/crates/math-engine-schema/src/types.rs", "rust/crates/math-engine-schema/src/verify.rs",
    "rust/crates/math-engine-schema/src/words.rs",
    "src/pack_rules.json",
    "rust/crates/math-engine-grader/src/lib.rs", "rust/crates/math-engine-grader/src/types.rs",
    "rust/crates/math-engine-grader/src/units.rs", "rust/crates/math-engine-grader/src/numbers.rs",
    "rust/crates/math-engine-grader/src/algebra.rs", "rust/crates/math-engine-grader/src/structured.rs",
    "rust/crates/math-engine-grader-wasm/src/lib.rs",
    "rust/crates/math-engine-cli/src/main.rs",
    "rust/crates/math-engine-wasm/src/lib.rs", "src/check_answers.mjs",
    "src/math_engine_wasm.mjs", "src/math_engine.mjs", "src/pack_file.py", "web/core.js",
    "web/grader.js", "web/wasm/math_engine.wasm", "web/wasm/math_grader.wasm",
)
BASE = ("Linear", "Bounds", "Families")

sys.path.insert(0, str(HERE))
try:
    from lean_checks import (AXIOMS, FAMILY_THEOREMS, LINEAR_THEOREMS, MATHLIB, SIZE_THEOREMS,
                             VerificationError, check_log, matches_toolchain, prepare,
                             validate_axioms, validate_theorem_inventory)
    from claims import CHECKERS, CLAIM_MODULES, CLAIMS, CONFIG, GROUPS, config, grouped, judge, judged
    import claims as _claims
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
    "AnyNumber": ("TeacherKit.AnyNumber", ("model", "checks_sim", "checks_any", "checks_no_error",
                                         "eliminate_sim", "eliminate_any", "eliminate_no_error")),
    "Digits": ("TeacherKit.Digits", ("sum_ok", "difference_ok", "product_ok", "is_zero_ok", "whole_ok",
                                     "signed_sum_ok")),
    "Fractions": ("TeacherKit.Fractions", ("sound", "answer", "step")),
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
    "FractionEntry": ("TeacherKit.Fractions", ("entry",)),
    "PrepareNumber": ("TeacherKit.AnyNumber", ("literal_sim", "op_sim", "change_sim", "expand_sim",
                                                "prepare_sim")),
    "SolveNumber": ("TeacherKit.AnyNumber", ("multistep_sim", "compact_sim", "clone_affine_sim",
                                              "new_sim", "solve_sim")),
    "TeachNumber": ("TeacherKit.AnyNumber", ("zero_sim", "balance_sim", "orient_sim", "subtract_from_sim",
                                              "perform_sim", "history_teach_sim", "teach_sim")),
    "FractionLesson": ("TeacherKit.Fractions", ("approves_of_move", "follows_of_checked", "passed_of_checked",
                                                "from_delivered", "lesson_exact")),
    "Arithmetic": ("TeacherKit.Arithmetic", ("from_u128_pair_ok", "check_same_ok", "check_sum_ok",
                                             "check_difference_ok", "check_product_ok", "check_quotient_ok",
                                             "check_zero_divisor_ok")),
    "ArithEval": ("TeacherKit.Arith", ("parse_ok", "eval_ok", "eval_fractions_ok", "parse_digit_add")),
    "Order": ("TeacherKit.Order", ("check_ordering_ok", "check_order_ok", "check_equiv_ok", "check_abs_ok")),
    "Divisibility": ("TeacherKit.Divisibility", ("check_div_rem_ok", "check_divides_ok", "check_gcd_ok",
                                                 "check_lcm_ok", "check_factor_product_ok", "check_parity_ok")),
    "Proportion": ("TeacherKit.Proportion", ("check_proportion_ok", "check_unit_rate_ok", "check_percent_ok",
                                             "check_round_half_away_ok")),
    "Numeration": ("TeacherKit.Numeration", ("check_place_value_ok", "check_mixed_number_ok",
                                             "check_decimal_rep_ok", "check_count_sum_ok", "check_partition_ok",
                                             "check_fraction_words_ok")),
    "SubstEval": ("TeacherKit.SubstEval", ("eval_subst_ok", "check_relation_subst_ok", "check_missing_ok")),
    "Measure": ("TeacherKit.Measure", ("check_unit_convert_ok", "check_dim_op_ok", "check_clock_hm_ok",
                                       "check_elapsed_minutes_ok", "check_money_cents_ok")),
    "Complex": ("TeacherKit.Complex", ("check_complex_add_ok", "check_complex_sub_ok", "check_complex_mul_ok",
                                       "check_complex_div_ok", "check_complex_conj_ok", "check_complex_norm_sq_ok")),
    "LinAlg": ("TeacherKit.LinAlg", ("check_vec2_op_ok", "check_vec2_scale_ok", "check_vec2_dot_ok",
                                     "check_vec2_cross_ok", "check_mat2_det_ok", "check_mat2_inv_ok",
                                     "check_dot_eq_ok", "check_system_2x2_ok")),
    "Poly": ("TeacherKit.Poly", ("check_poly_eval_ok", "check_poly_eq_ok", "check_poly_div_rem_at_ok",
                                 "check_quadratic_disc_ok", "check_quadratic_root_ok", "check_quadratic_vieta_ok",
                                 "check_rational_expr_at_ok", "check_domain_excluded_ok")),
    "Geometry": ("TeacherKit.Geometry", ("check_slope_ok", "check_point_on_line_ok", "check_line_rel_ok",
                                         "check_halfplane_ok", "check_midpoint_ok", "check_dist_sq_ok",
                                         "check_section_point_ok", "check_angle_pair_ok",
                                         "check_polygon_angle_sum_ok")),
    "Mensuration": ("TeacherKit.Mensuration", ("check_perimeter_ok", "check_rect_area_ok", "check_triangle_area_ok",
                                               "check_trapezoid_area_ok", "check_shoelace_area_ok",
                                               "check_prism_volume_ok", "check_box_surface_area_ok",
                                               "check_pyramid_volume_ok", "check_circle_measure_ok",
                                               "check_cylinder_measure_ok", "check_cone_volume_pi_ok",
                                               "check_sphere_measure_ok")),
    "Shapes": ("TeacherKit.Shapes", ("check_triangle_class_ok", "check_quad_class_ok", "check_point_on_circle_ok",
                                     "check_circle_arc_sector_ok", "check_rigid_transform_ok", "check_translate_ok",
                                     "check_dilation_ok", "check_similar_sss_ok")),
    "Exponents": ("TeacherKit.Exponents", ("check_int_pow_ok", "check_radical_product_ok", "check_sqrt_bracket_ok",
                                           "check_sqrt_order_ok", "check_scientific_ok", "check_pythagoras_ok")),
    "Stats": ("TeacherKit.Stats", ("check_relative_freq_ok", "check_mean_ok", "check_variance_ok",
                                   "check_sorted_median_ok", "check_prob_event_ok", "check_cond_prob_ok",
                                   "check_factorial_ok", "check_perm_comb_ok", "check_mad_ok",
                                   "check_quartiles_ok", "check_two_way_cell_ok")),
    "Data": ("TeacherKit.Data", ("check_residual_ok", "check_lsrl_ok", "check_sample_inference_ok",
                                 "check_plot_axis_ok", "check_bin_counts_ok", "check_histogram_ok")),
    "Series": ("TeacherKit.Series", ("check_interval_mem_ok", "check_compound_op_ok", "check_arith_seq_ok",
                                     "check_geom_seq_ok", "check_simple_interest_ok",
                                     "check_compound_interest_ok", "check_function_table_ok",
                                     "check_avg_rate_ok", "check_affine_model_ok")),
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
    ("fraction.rs", b"scaled(a, b[j], j)", b"scaled(a, b[j], 0)", "Digits", "isTrue.refine_2"),
    ("fraction.rs", b"one.push(1);", b"one.push(2);", "Fractions", "⊢ False"),
    # Silently falling back on every input would bypass the concrete solver.
    ("assignment.rs", b"solve::<Ratio>(input)", b"Ok(None)", "FractionEntry",
     "⊢ Result.ok (core.result.Result.Ok none) = assignment.solve fraction.Ratio.Insts.SchoolLessonNumberZeroDivisor s"),
    # A trailing byte never occurs in the generated forward examples.
    # Check both reverse implications on the actual Rust readers.
    ("inverse.rs", b"if !rest.is_empty() {", b"if rest.len() > 1 {",
     "AllRead", "⊢ 1 < (↑c).length"),
    ("canonical.rs", b"if !s.is_empty() {", b"if s.len() > 1 {",
     "ReadAssignment", "⊢ (↑v).length ≤ 1 →"),
    # Accepting a zero denominator or zero divisor in check_quotient breaks the quotient checker proof.
    ("fraction.rs",
     b"if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) || is_zero(&b.top) {\n        return false;",
     b"if is_zero(&a.bottom) || is_zero(&b.bottom) || is_zero(&out.bottom) || is_zero(&b.top) {\n        return true;",
     "Arithmetic", "false.false.false.true"),
    # Trailing byte and silent-rejection controls for the proved arithmetic reader.
    ("arith.rs", b"if !rest.is_empty() {", b"if rest.len() > 1 {",
     "ArithEval", "neg"),
    ("arith.rs", b"const MAX_LEN: usize = 256;", b"const MAX_LEN: usize = 2;",
     "ArithEval", "⊢ False"),
    # One mutation control per Tier 1 checker module.
    ("order.rs", b"CmpOp::Le => matches!(ord, Ordering::Less | Ordering::Equal),",
     b"CmpOp::Le => matches!(ord, Ordering::Less),", "Order", "false.false.inr.inl.Le"),
    ("divisibility.rs", b"if b == 0 || r >= b {", b"if b == 0 || r > b {",
     "Divisibility", "⊢ 0 < ↑b ∧ ↑r < ↑b ∧ ↑a = ↑b * ↑q + ↑r ∧ ↑q = ↑a / ↑b ∧ ↑r = ↑a % ↑b"),
    ("proportion.rs", b"let hundred = from_u128_pair(100, 1);", b"let hundred = from_u128_pair(10, 1);",
     "Proportion", "⊢ False"),
    ("numeration.rs", b"if d > 9 {", b"if d > 10 {",
     "Numeration", "⊢ (∀ d_1 ∈ d :: ds, ↑d_1 ≤ 9) ∧ ↑n = ↑acc + ↑place * base10Val (d :: ds)"),
    ("numeration.rs", b"        Some(end) => end.is_empty(),", b"        Some(_end) => true,",
     "Numeration", "some.some.some.some.some"),
    ("subst.rs", b"(RelOp::Le, Ordering::Equal) => true,", b"(RelOp::Le, Ordering::Equal) => false,",
     "SubstEval", "Ok.Ok.inr.inl.Le"),
    ("measure.rs", b"if minute >= 60 {\n        return false;\n    }",
     b"if minute >= 60 {\n        return true;\n    }", "Measure", "pos"),
    # One mutation control per Tier 2 (K-8 Complete) checker module.
    ("complex.rs", b"if is_zero(&b_re.top) && is_zero(&b_im.top) {\n        return false;\n    }",
     b"if is_zero(&b_re.top) && is_zero(&b_im.top) {\n        return true;\n    }", "Complex", "⊢ False"),
    ("linalg.rs", b"let one = from_u128_pair(1, 1);",
     b"let one = from_u128_pair(2, 1);", "LinAlg", "⊢ False"),
    ("poly.rs", b"let rhs = b.clone() * b.clone() - nat(4) * a.clone() * c.clone();",
     b"let rhs = b.clone() * b.clone() - nat(2) * a.clone() * c.clone();", "Poly", "⊢ val a = 0 ∨ val c = 0"),
    ("geometry.rs", b"AnglePairKind::Complementary => sum == from_u128_pair(90, 1),",
     b"AnglePairKind::Complementary => sum == from_u128_pair(100, 1),", "Geometry", "⊢ False"),
    ("mensuration.rs", b"if is_zero(&x.bottom) {\n        return false;\n    }",
     b"if is_zero(&x.bottom) {\n        return true;\n    }", "Mensuration", "⊢ False"),
    ("shapes.rs", b"let full = from_u128_pair(360, 1);",
     b"let full = from_u128_pair(180, 1);", "Shapes", "⊢ False"),
    ("exponents.rs", b"let ten = from_u128_pair(10, 1);",
     b"let ten = from_u128_pair(100, 1);", "Exponents", "⊢ False"),
    ("stats.rs", b"if total == 0 || count > total || is_zero(&rel_freq.bottom) {\n        return false;\n    }",
     b"if total == 0 || count > total || is_zero(&rel_freq.bottom) {\n        return true;\n    }", "Stats", "pos"),
    ("data.rs", b"if ticks == 0 {\n        return false;\n    }",
     b"if ticks == 0 {\n        return true;\n    }", "Data", "pos"),
    ("data.rs", b"    } else {\n        check_order(v, &hi, CmpOp::Lt)\n    }",
     b"    } else {\n        check_order(v, &hi, CmpOp::Le)\n    }", "Data", "⊢ val v < val hi"),
    ("series.rs", b"SetOp::Diff => in_a && !in_b,",
     b"SetOp::Diff => in_a && in_b,", "Series", "⊢ False"),
    # Mutation controls for the additive K-8 statistics and curved-measure certificates.
    ("stats.rs", b"if is_zero(&mad.bottom) || !check_mean(data, mean) {\n        return false;\n    }",
     b"if is_zero(&mad.bottom) || !check_mean(data, mean) {\n        return true;\n    }", "Stats", "true"),
    ("stats.rs", b"if n < 2 || is_zero(&iqr.bottom) {\n        return false;\n    }",
     b"if n < 2 || is_zero(&iqr.bottom) {\n        return true;\n    }", "Stats", "pos"),
    ("stats.rs", b"if row_total > grand_total || col_total > grand_total {\n        return false;\n    }",
     b"if row_total > grand_total || col_total > grand_total {\n        return true;\n    }", "Stats", "pos"),
    ("mensuration.rs", b"if is_zero(&radius.bottom) || is_zero(&circ_pi.bottom) || is_zero(&area_pi.bottom) {\n        return false;\n    }",
     b"if is_zero(&radius.bottom) || is_zero(&circ_pi.bottom) || is_zero(&area_pi.bottom) {\n        return true;\n    }", "Mensuration", "true"),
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


def physical_memory_bytes() -> int | None:
    """Best-effort physical RAM size in bytes, used to keep parallel Lean workers out of swap."""
    if sys.platform == "darwin":
        try:
            out = subprocess.check_output(["sysctl", "-n", "hw.memsize"], text=True, timeout=5)
            return int(out.strip())
        except (OSError, ValueError, subprocess.SubprocessError):
            return None
    if hasattr(os, "sysconf"):
        try:
            pages = os.sysconf("SC_PHYS_PAGES")
            size = os.sysconf("SC_PAGE_SIZE")
            if pages > 0 and size > 0:
                return int(pages * size)
        except (OSError, ValueError):
            return None
    return None


def default_workers(memory_bytes: int | None = None, cpus: int | None = None) -> int:
    """Choose a RAM-safe control worker count: up to 4 on 16 GiB machines, scaling on larger runners."""
    env_override = os.environ.get("KIT_PROOF_WORKERS")
    if env_override is not None:
        try:
            value = int(env_override)
        except ValueError as exc:
            raise VerificationError(f"Invalid KIT_PROOF_WORKERS={env_override!r}") from exc
        if value < 1:
            raise VerificationError("KIT_PROOF_WORKERS must be at least 1")
        return value
    cpu_count = max(1, cpus if cpus is not None else (os.cpu_count() or 1))
    mem = physical_memory_bytes() if memory_bytes is None else memory_bytes
    if mem is None:
        return min(4, cpu_count)
    mem_gib = mem // (1024 ** 3)
    # Each parallel Lean compile of ~10k-line School.lean uses ~2.3 GiB RAM.
    # Cap at 4 on 16 GiB laptops; scale to ~mem_gib // 3 (e.g. 8-12+) on larger 32-64 GiB runners.
    cap = 4 if mem_gib < 24 else max(4, mem_gib // 3)
    return max(1, min(cap, cpu_count))


def parse_control_indices(spec: str, total: int = len(CONTROLS)) -> list[int]:
    """Parse 0-based control indices and inclusive ranges such as '0-5' or '0,3,32-41'."""
    selected: set[int] = set()
    tokens = [part.strip() for part in spec.split(",") if part.strip()]
    if not tokens:
        raise VerificationError("Empty --controls selection")
    for token in tokens:
        if "-" in token:
            parts = token.split("-")
            if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
                raise VerificationError(f"Invalid control range {token!r}")
            start, end = int(parts[0]), int(parts[1])
            if start > end or end >= total:
                raise VerificationError(f"Control range {token!r} out of bounds (0..{total - 1})")
            selected.update(range(start, end + 1))
        else:
            if not token.isdigit():
                raise VerificationError(f"Invalid control index {token!r}")
            idx = int(token)
            if idx >= total:
                raise VerificationError(f"Control index {idx} out of bounds (0..{total - 1})")
            selected.add(idx)
    return sorted(selected)


def _extract_super_modules(text: str) -> set[str]:
    """Extract sibling module names referenced via `use super::mod...` or grouped `use super::{...}`."""
    mods: set[str] = set()
    for m in re.finditer(r"\buse\s+super::", text):
        pos = m.end()
        if pos < len(text) and text[pos] == "{":
            # Scan balanced braces for top-level entries inside `use super::{...}`.
            depth = 1
            pos += 1
            buf = []
            while pos < len(text) and depth > 0:
                ch = text[pos]
                if ch == "{":
                    depth += 1
                    buf.append(" ")
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        break
                    buf.append(" ")
                elif depth == 1:
                    buf.append(ch)
                pos += 1
            for entry in "".join(buf).split(","):
                head = entry.strip().split("::", 1)[0].split()[0] if entry.strip() else ""
                if re.fullmatch(r"[a-z_][a-z0-9_]*", head) and head != "self":
                    mods.add(head)
        else:
            name_m = re.match(r"([a-z_][a-z0-9_]*)", text[pos:])
            if name_m and name_m.group(1) != "self":
                mods.add(name_m.group(1))
    return mods


def _rust_dependencies(filename: str) -> set[str]:
    """Return `filename` plus transitive `super::*` sibling Rust sources inside `school/`."""
    seen: set[str] = set()

    def visit(name: str):
        if name in seen or name not in SOURCES:
            return
        seen.add(name)
        text = SOURCES[name].read_text(encoding="utf8")
        for mod in _extract_super_modules(text):
            sibling = f"{mod}.rs"
            if sibling in SOURCES:
                visit(sibling)

    visit(filename)
    return seen


def control_dependencies(spec) -> set[str]:
    """Repo-relative fingerprinted files that can affect one mutation control."""
    file, _, _, module, _ = spec
    # Always include crate root `school.rs` because every control translates `school.rs`.
    deps = {str(SOURCES["school.rs"].relative_to(ROOT))}
    deps.update(str(SOURCES[src].relative_to(ROOT)) for src in _rust_dependencies(file))
    deps.add(str((HERE / f"{module}.lean").relative_to(ROOT)))
    for mod in (*BASE, *prerequisites(module)):
        deps.add(str((HERE / f"{mod}.lean").relative_to(ROOT)))
    return deps


def _control_key(entry: dict) -> tuple[str, str, str, str, str]:
    return (
        entry.get("source", ""),
        entry.get("original", ""),
        entry.get("changed", ""),
        entry.get("module", ""),
        entry.get("case", ""),
    )


def changed_control_indices(record_path: Path, current_inputs: dict[str, str] | None = None) -> list[int]:
    """Select controls whose Rust/Lean dependencies changed or whose control definition changed since `record_path`."""
    try:
        record = json.loads(record_path.read_text(encoding="utf8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise VerificationError(f"Could not read previous proof record {record_path}: {exc}") from exc
    prev_inputs = record.get("inputs")
    if not isinstance(prev_inputs, dict):
        raise VerificationError(f"Previous proof record {record_path} has no 'inputs' map")
    now_inputs = fingerprints() if current_inputs is None else current_inputs
    changed = {k for k, v in now_inputs.items() if prev_inputs.get(k) != v}
    changed.update(k for k in prev_inputs if k not in now_inputs)
    prev_rejected = record.get("rejected")
    prev_controls = (
        {_control_key(c) for c in prev_rejected if isinstance(c, dict)}
        if isinstance(prev_rejected, list)
        else None
    )
    live_controls = controls()
    selected = []
    for i, spec in enumerate(CONTROLS):
        dep_changed = bool(changed and (control_dependencies(spec) & changed))
        ctrl_changed = prev_controls is not None and _control_key(live_controls[i]) not in prev_controls
        if dep_changed or ctrl_changed:
            selected.append(i)
    return selected


def select_controls(
    *,
    controls_spec: str | None = None,
    modules: list[str] | None = None,
    changed_since: Path | None = None,
    current_inputs: dict[str, str] | None = None,
) -> tuple[tuple, bool]:
    """Resolve optional subset filters to `(selected_controls, is_full_set)`."""
    if controls_spec is None and not modules and changed_since is None:
        return CONTROLS, True
    indices: set[int] = set()
    if controls_spec is not None:
        indices.update(parse_control_indices(controls_spec))
    if modules:
        tokens = [part.strip() for item in modules for part in item.split(",") if part.strip()]
        if not tokens:
            raise VerificationError("Empty --module selection")
        for token in tokens:
            matched = [
                i for i, (file, _, _, module, _) in enumerate(CONTROLS)
                if token == module or token == file or token == file.removesuffix(".rs")
            ]
            if not matched:
                raise VerificationError(f"No mutation control matches module or source {token!r}")
            indices.update(matched)
    if changed_since is not None:
        indices.update(changed_control_indices(changed_since, current_inputs=current_inputs))
    selected = tuple(CONTROLS[i] for i in sorted(indices))
    return selected, False


def is_record_fresh(record_path: Path) -> bool:
    """Return True iff `record_path` exists and passes full `validate_record()` against live hashes."""
    if not record_path.is_file():
        return False
    try:
        record = json.loads(record_path.read_text(encoding="utf8"))
        validate_record(record)
        return True
    except (VerificationError, OSError, json.JSONDecodeError, KeyError, TypeError, AttributeError):
        return False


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
    # The specification and every proof about the translated Rust compile in one folder.
    for module in (*THEOREMS, *CLAIM_MODULES):
        shutil.copyfile(HERE / f"{module}.lean", work / f"{module}.lean")


def validate(log, module):
    namespace, names = THEOREMS[module]
    return check_log(log, {f"{namespace}.{n}" for n in names})


def sha(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def fingerprints():
    paths = [*SOURCES.values(), HERE/"verify.py", HERE/"lean_checks.py", HERE/"claims.py", CONFIG,
             *(HERE/f"{m}.lean" for m in (*THEOREMS, *CLAIM_MODULES))]
    return {str(p.relative_to(ROOT)): sha(p) for p in paths}


def runtime_fingerprints():
    """Identify the adapter and shipped binary beside the proof, without extending its scope."""
    return {path: sha(ROOT / path) for path in RUNTIME}


def controls():
    return [dict(source=name, original=before.decode(), changed=after.decode(), module=module, case=case)
            for name, before, after, module, case in CONTROLS]


def validate_record(record):
    """Detect stale or incomplete local evidence. The proof itself is rerun by check()."""
    if record.get("inputs") != fingerprints() or record.get("rejected") != controls():
        raise VerificationError("Stale sources or missing Rust mutations")
    if record.get("runtime") != runtime_fingerprints():
        raise VerificationError("The lesson adapter or shipped checker has changed since verification")
    if (not matches_toolchain(record) or record.get("charon") != CHARON
            or not all(re.fullmatch("[0-9a-f]{64}", record.get(k, ""))
                       for k in ("aeneas", "backend_manifest", "translation"))):
        raise VerificationError("Incomplete toolchain or translation record")
    claims = record.get("claims") or {}
    counts = claims.get("rests_on")
    if (not isinstance(counts, dict) or tuple(counts) != GROUPS
            or not all(isinstance(n, int) and n > 0 for n in counts.values()) or claims != judged(counts)):
        raise VerificationError("Missing verdict of the judge on the claims")
    modules = record.get("axioms", {})
    if set(modules) != set(THEOREMS):
        raise VerificationError("Incomplete proof inventory")
    for module, (namespace, names) in THEOREMS.items():
        found = list(modules[module].items())
        validate_theorem_inventory(found, frozenset(f"{namespace}.{name}" for name in names))
        validate_axioms(found)


def rests_on(work, env):
    """List the declarations of ours that a reader has to look up to know what the claims say."""
    return _claims.rests_on(work, env, ("School", *THEOREMS, *CLAIM_MODULES))


def check(
    home: Path,
    work: Path,
    control: bool,
    definitions: Path | None = None,
    *,
    selected_controls: tuple | None = None,
    workers: int | None = None,
):
    inputs = fingerprints()
    runtime = runtime_fingerprints()
    active_controls = CONTROLS if selected_controls is None else tuple(selected_controls)
    full_controls = control and (selected_controls is None)
    if workers is not None and workers < 1:
        raise VerificationError("--workers must be at least 1")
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
    # Judge the claims before any control changes the Rust the proofs are about.
    for module in CLAIM_MODULES:
        compile_module(module)
    listed = rests_on(work, env)
    claims = {**judge(work, env), "rests_on": grouped(listed)}
    if definitions:
        definitions.parent.mkdir(exist_ok=True, parents=True)
        definitions.write_text("".join("\t".join(row) + "\n" for row in listed), encoding="utf8")
    print(version)
    for name, data in sources.items():
        print(f"Production {name} SHA-256", hashlib.sha256(data).hexdigest())
    print("Translated School.lean SHA-256", translated)
    print(proofs.strip(), flush=True)
    print(f"Lean's comparator accepted {len(claims['theorems'])} claims with {len(claims['accepted'])} checkers.")
    print("To know what the claims say, a reader looks up "
          + ", ".join(f"{n} declarations in the {group}" for group, n in claims["rests_on"].items()) + ".",
          flush=True)
    if control:
        lean_tail = env["LEAN_PATH"].split(os.pathsep)[1:]
        aeneas_lock = threading.Lock()

        def check_control(spec):
            file, before, after, module, case = spec
            source = sources[file]
            if source.count(before) != 1:
                raise VerificationError(f"Review mutation site {file} {before!r}")
            with tempfile.TemporaryDirectory(prefix="kit-ctrl-", dir=work) as sub:
                subwork = Path(sub)
                subenv = {**env, "LEAN_PATH": os.pathsep.join((str(subwork), *lean_tail))}
                copy_sources(subwork)
                for base in BASE:
                    shutil.copyfile(work / f"{base}.olean", subwork / f"{base}.olean")
                mutated = {**sources, file: source.replace(before, after)}
                for name, data in mutated.items():
                    (subwork / name).write_bytes(data)
                run([charon, "rustc", "--preset=aeneas", "--sysroot", "default", "--dest-file",
                     "school.llbc", "--", "--edition=2021", "--crate-type", "lib", RUST.name], subwork, subenv)
                with aeneas_lock:
                    run([aeneas, "-backend", "lean", "-use-lean-modules", "false", "-dest", ".", "school.llbc"],
                        subwork, subenv)
                generated = (subwork / "School.lean").read_text()
                if re.search(r"(?m)^\s*(?:axiom|opaque|sorry|admit)\b", generated):
                    raise VerificationError("Review an opaque declaration in the Rust translation")
                if hashlib.sha256(generated.encode()).hexdigest() == translated:
                    raise VerificationError("The Rust mutation was not translated")
                run(["lean", "-o", "School.olean", "School.lean"], subwork, subenv)
                for dep in prerequisites(module):
                    run(["lean", "-o", f"{dep}.olean", f"{dep}.lean"], subwork, subenv)
                run(["lean", "-o", f"{module}.olean", f"{module}.lean"], subwork, subenv, expect_case=case)
            return f"Lean rejected the retranslated Rust mutation {after.decode()} in {module}, case {case}."

        if active_controls:
            worker_count = workers if workers is not None else default_workers()
            worker_count = max(1, min(worker_count, len(active_controls)))
            with ThreadPoolExecutor(max_workers=worker_count) as pool:
                for message in pool.map(check_control, active_controls):
                    print(message, flush=True)
        else:
            print("No mutation controls matched the active filter.", flush=True)
    if inputs != fingerprints() or runtime != runtime_fingerprints():
        raise VerificationError("Inputs changed during verification")
    if full_controls:
        record = dict(inputs=inputs, runtime=runtime, axioms=inventory, claims=claims, rejected=controls(), lean=version,
                      mathlib=MATHLIB,
                      charon=CHARON, aeneas=sha(aeneas), backend_manifest=sha(backend/"lake-manifest.json"),
                      translation=translated)
        validate_record(record)
        return record


DEFAULT_REPORT = ROOT / "dist/standard-audit/rust-proof.json"


def parse_args(arguments=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aeneas", type=Path, default=os.environ.get("AENEAS_HOME"),
                        help="directory containing charon, aeneas and backends/lean")
    parser.add_argument("--control", action="store_true",
                        help="retranslate incorrect copies and require the expected proof failures")
    parser.add_argument("--controls", metavar="SPEC",
                        help="local subset of 0-based control indices/ranges (e.g. '0-5' or '32-41'); implies --control, forbids --report")
    parser.add_argument("--module", action="append", metavar="NAME",
                        help="local subset of controls by Lean module or Rust file (repeatable/comma-separated, e.g. 'Order,Poly'); implies --control, forbids --report")
    parser.add_argument("--changed-since", type=Path, metavar="RECORD",
                        help="local subset: run only controls whose Rust or Lean dependencies changed since RECORD; implies --control, forbids --report")
    parser.add_argument("--if-stale", nargs="?", const="", metavar="RECORD",
                        help="validate RECORD first (defaults to --report or dist/standard-audit/rust-proof.json) and skip the rerun if all inputs and runtime hashes match")
    parser.add_argument("--workers", type=int,
                        help="parallel worker count for mutation controls (default: 4 on <=16 GiB RAM, scales on larger machines)")
    parser.add_argument("--report", type=Path, help="write the source hashes and verified inventory after all controls")
    parser.add_argument("--definitions", type=Path,
                        help="write the declarations the claims rest on, one to a line: file, kind and name")
    args = parser.parse_args(arguments)
    filtered = args.controls is not None or bool(args.module) or args.changed_since is not None
    if filtered:
        args.control = True
    if args.workers is not None and args.workers < 1:
        parser.error("--workers must be at least 1")
    if args.report and not args.control:
        parser.error("--report requires --control")
    if args.report and filtered:
        parser.error("--report requires all controls (do not combine --report with --controls, --module, or --changed-since)")
    return args


def resolve_stale_target(if_stale: str | Path | None, report: Path | None) -> Path | None:
    if if_stale is None:
        return None
    if if_stale == "":
        return report if report is not None else DEFAULT_REPORT
    return Path(if_stale)


def main(arguments=None):
    args = parse_args(arguments)
    stale_target = resolve_stale_target(args.if_stale, args.report)
    if stale_target is not None and is_record_fresh(stale_target):
        print(f"Proof record {stale_target} is up to date; skipping rerun.")
        return
    if not args.aeneas:
        raise SystemExit("Pass --aeneas or set AENEAS_HOME. See rust_proof/README.md.")
    try:
        selected, is_full = select_controls(
            controls_spec=args.controls,
            modules=args.module,
            changed_since=args.changed_since,
        )
        with tempfile.TemporaryDirectory(prefix="kit-order-proof-") as tmp:
            record = check(
                args.aeneas.resolve(),
                Path(tmp),
                args.control,
                args.definitions,
                selected_controls=None if is_full else selected,
                workers=args.workers,
            )
        if args.report and record is not None:
            args.report.parent.mkdir(exist_ok=True, parents=True)
            args.report.write_text(json.dumps(record, indent=2, ensure_ascii=False)+"\n", encoding="utf8")
    except (VerificationError, OSError, subprocess.TimeoutExpired) as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()

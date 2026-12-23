"""The claims about the Rust code, the judge that accepts them and what a reader needs to read them.

Claims.lean states each claim. Challenge.lean repeats them with no proofs and Proved.lean proves each from its
theorem. Lean's comparator compares the two, holds every proof to the permitted axioms and replays it.
"""
from __future__ import annotations

import json
from pathlib import Path
import shutil
import subprocess

from lean_checks import AXIOMS, VerificationError

HERE = Path(__file__).resolve().parent

# What is claimed about the Rust code: each claim of Claims.lean and the theorem that proves it.
CLAIMS = {
    "linear_grammar": ("SpellAssignment", "parse_iff"),
    "linear_rejection": ("SpellAssignment", "reject_iff"),
    "unique_interpretation": ("SpellAssignment", "unique"),
    "linear_dispatch": ("AllAssigned", "solve_total"),
    "grammar_miss": ("AllAssigned", "fallback_iff"),
    "arithmetic_refusal": ("AllAssigned", "refused_iff"),
    "exact_lesson": ("AllAssigned", "taught"),
    "exact_ray": ("GradeEight", "ray_exact"),
    "power_grammar": ("AllRead", "parse_iff"),
    "power_rejection": ("AllRead", "reject_iff"),
    "power_dispatch": ("AllRead", "solve_total"),
    "one_unknown": ("Taught", "grouped"),
    "both_sides": ("Taught", "grouped_pair"),
    "each_step": ("CheckedSteps", "checks"),
    "affine_row": ("Rows", "all_rows"),
    "grade_seven": ("GradeSevenInput", "grade_seven"),
    "compact_grade_seven": ("Taught", "classroom_seven"),
    "undefined": ("Taught", "divide_zero"),
    "two_slopes": ("RowBounds", "grade_eight_equations"),
    "compact_two_slopes": ("Taught", "classroom_equations"),
    "inequality_and_ray": ("GradeEight", "grade_eight"),
    "compact_inequality_and_ray": ("Taught", "classroom_inequalities"),
    "integer_extraction": ("PowerChoice", "choose_exact"),
    "power_solutions": ("PowerReal", "real_solutions"),
    "compact_powers": ("PowerInput", "grade_eight_roots"),
    "each_step_any_number": ("AnyNumber", "checks_any"),
    "answer_any_number": ("AnyNumber", "eliminate_any"),
    "own_fractions_exact": ("Fractions", "sound"),
    "answer_own_fractions": ("Fractions", "answer"),
    "each_step_own_fractions": ("Fractions", "step"),
    "lesson_own_fractions": ("FractionLesson", "lesson_exact"),
    "checked_same": ("Arithmetic", "check_same_ok"),
    "checked_sum": ("Arithmetic", "check_sum_ok"),
    "checked_difference": ("Arithmetic", "check_difference_ok"),
    "checked_product": ("Arithmetic", "check_product_ok"),
    "checked_quotient": ("Arithmetic", "check_quotient_ok"),
    "checked_zero_divisor": ("Arithmetic", "check_zero_divisor_ok"),
    "arith_grammar": ("ArithEval", "parse_ok"),
    "arith_eval": ("ArithEval", "eval_ok"),
    "arith_eval_fractions": ("ArithEval", "eval_fractions_ok"),
    "arith_digit_add": ("ArithEval", "parse_digit_add"),
    "checked_ordering": ("Order", "check_ordering_ok"),
    "checked_order": ("Order", "check_order_ok"),
    "checked_equiv": ("Order", "check_equiv_ok"),
    "checked_abs": ("Order", "check_abs_ok"),
    "checked_div_rem": ("Divisibility", "check_div_rem_ok"),
    "checked_divides": ("Divisibility", "check_divides_ok"),
    "checked_gcd": ("Divisibility", "check_gcd_ok"),
    "checked_lcm": ("Divisibility", "check_lcm_ok"),
    "checked_factor_product": ("Divisibility", "check_factor_product_ok"),
    "checked_parity": ("Divisibility", "check_parity_ok"),
    "checked_proportion": ("Proportion", "check_proportion_ok"),
    "checked_unit_rate": ("Proportion", "check_unit_rate_ok"),
    "checked_percent": ("Proportion", "check_percent_ok"),
    "checked_round_half_away": ("Proportion", "check_round_half_away_ok"),
    "checked_place_value": ("Numeration", "check_place_value_ok"),
    "checked_mixed_number": ("Numeration", "check_mixed_number_ok"),
    "checked_decimal_rep": ("Numeration", "check_decimal_rep_ok"),
    "checked_count_sum": ("Numeration", "check_count_sum_ok"),
    "checked_partition": ("Numeration", "check_partition_ok"),
    "checked_fraction_words": ("Numeration", "check_fraction_words_ok"),
    "subst_eval": ("SubstEval", "eval_subst_ok"),
    "checked_relation_subst": ("SubstEval", "check_relation_subst_ok"),
    "checked_missing": ("SubstEval", "check_missing_ok"),
    "checked_unit_convert": ("Measure", "check_unit_convert_ok"),
    "checked_dim_op": ("Measure", "check_dim_op_ok"),
    "checked_clock_hm": ("Measure", "check_clock_hm_ok"),
    "checked_elapsed_minutes": ("Measure", "check_elapsed_minutes_ok"),
    "checked_money_cents": ("Measure", "check_money_cents_ok"),
    "checked_complex_add": ("Complex", "check_complex_add_ok"),
    "checked_complex_sub": ("Complex", "check_complex_sub_ok"),
    "checked_complex_mul": ("Complex", "check_complex_mul_ok"),
    "checked_complex_div": ("Complex", "check_complex_div_ok"),
    "checked_complex_conj": ("Complex", "check_complex_conj_ok"),
    "checked_complex_norm_sq": ("Complex", "check_complex_norm_sq_ok"),
    "checked_vec2_op": ("LinAlg", "check_vec2_op_ok"),
    "checked_vec2_scale": ("LinAlg", "check_vec2_scale_ok"),
    "checked_vec2_dot": ("LinAlg", "check_vec2_dot_ok"),
    "checked_vec2_cross": ("LinAlg", "check_vec2_cross_ok"),
    "checked_mat2_det": ("LinAlg", "check_mat2_det_ok"),
    "checked_mat2_inv": ("LinAlg", "check_mat2_inv_ok"),
    "checked_dot_eq": ("LinAlg", "check_dot_eq_ok"),
    "checked_system_2x2": ("LinAlg", "check_system_2x2_ok"),
    "checked_poly_eval": ("Poly", "check_poly_eval_ok"),
    "checked_poly_eq": ("Poly", "check_poly_eq_ok"),
    "checked_poly_div_rem_at": ("Poly", "check_poly_div_rem_at_ok"),
    "checked_quadratic_disc": ("Poly", "check_quadratic_disc_ok"),
    "checked_quadratic_root": ("Poly", "check_quadratic_root_ok"),
    "checked_quadratic_vieta": ("Poly", "check_quadratic_vieta_ok"),
    "checked_rational_expr_at": ("Poly", "check_rational_expr_at_ok"),
    "checked_domain_excluded": ("Poly", "check_domain_excluded_ok"),
    "checked_slope": ("Geometry", "check_slope_ok"),
    "checked_point_on_line": ("Geometry", "check_point_on_line_ok"),
    "checked_line_rel": ("Geometry", "check_line_rel_ok"),
    "checked_halfplane": ("Geometry", "check_halfplane_ok"),
    "checked_midpoint": ("Geometry", "check_midpoint_ok"),
    "checked_dist_sq": ("Geometry", "check_dist_sq_ok"),
    "checked_section_point": ("Geometry", "check_section_point_ok"),
    "checked_angle_pair": ("Geometry", "check_angle_pair_ok"),
    "checked_polygon_angle_sum": ("Geometry", "check_polygon_angle_sum_ok"),
    "checked_perimeter": ("Mensuration", "check_perimeter_ok"),
    "checked_rect_area": ("Mensuration", "check_rect_area_ok"),
    "checked_triangle_area": ("Mensuration", "check_triangle_area_ok"),
    "checked_trapezoid_area": ("Mensuration", "check_trapezoid_area_ok"),
    "checked_shoelace_area": ("Mensuration", "check_shoelace_area_ok"),
    "checked_prism_volume": ("Mensuration", "check_prism_volume_ok"),
    "checked_box_surface_area": ("Mensuration", "check_box_surface_area_ok"),
    "checked_pyramid_volume": ("Mensuration", "check_pyramid_volume_ok"),
    "checked_circle_measure": ("Mensuration", "check_circle_measure_ok"),
    "checked_cylinder_measure": ("Mensuration", "check_cylinder_measure_ok"),
    "checked_cone_volume_pi": ("Mensuration", "check_cone_volume_pi_ok"),
    "checked_sphere_measure": ("Mensuration", "check_sphere_measure_ok"),
    "checked_triangle_class": ("Shapes", "check_triangle_class_ok"),
    "checked_quad_class": ("Shapes", "check_quad_class_ok"),
    "checked_point_on_circle": ("Shapes", "check_point_on_circle_ok"),
    "checked_circle_arc_sector": ("Shapes", "check_circle_arc_sector_ok"),
    "checked_rigid_transform": ("Shapes", "check_rigid_transform_ok"),
    "checked_translate": ("Shapes", "check_translate_ok"),
    "checked_dilation": ("Shapes", "check_dilation_ok"),
    "checked_similar_sss": ("Shapes", "check_similar_sss_ok"),
    "checked_int_pow": ("Exponents", "check_int_pow_ok"),
    "checked_radical_product": ("Exponents", "check_radical_product_ok"),
    "checked_sqrt_bracket": ("Exponents", "check_sqrt_bracket_ok"),
    "checked_sqrt_order": ("Exponents", "check_sqrt_order_ok"),
    "checked_scientific": ("Exponents", "check_scientific_ok"),
    "checked_pythagoras": ("Exponents", "check_pythagoras_ok"),
    "checked_relative_freq": ("Stats", "check_relative_freq_ok"),
    "checked_mean": ("Stats", "check_mean_ok"),
    "checked_variance": ("Stats", "check_variance_ok"),
    "checked_sorted_median": ("Stats", "check_sorted_median_ok"),
    "checked_prob_event": ("Stats", "check_prob_event_ok"),
    "checked_cond_prob": ("Stats", "check_cond_prob_ok"),
    "checked_factorial": ("Stats", "check_factorial_ok"),
    "checked_perm_comb": ("Stats", "check_perm_comb_ok"),
    "checked_mad": ("Stats", "check_mad_ok"),
    "checked_quartiles": ("Stats", "check_quartiles_ok"),
    "checked_two_way_cell": ("Stats", "check_two_way_cell_ok"),
    "checked_residual": ("Data", "check_residual_ok"),
    "checked_lsrl": ("Data", "check_lsrl_ok"),
    "checked_sample_inference": ("Data", "check_sample_inference_ok"),
    "checked_plot_axis": ("Data", "check_plot_axis_ok"),
    "checked_bin_counts": ("Data", "check_bin_counts_ok"),
    "checked_histogram": ("Data", "check_histogram_ok"),
    "checked_interval_mem": ("Series", "check_interval_mem_ok"),
    "checked_compound_op": ("Series", "check_compound_op_ok"),
    "checked_arith_seq": ("Series", "check_arith_seq_ok"),
    "checked_geom_seq": ("Series", "check_geom_seq_ok"),
    "checked_simple_interest": ("Series", "check_simple_interest_ok"),
    "checked_compound_interest": ("Series", "check_compound_interest_ok"),
    "checked_function_table": ("Series", "check_function_table_ok"),
    "checked_avg_rate": ("Series", "check_avg_rate_ok"),
    "checked_affine_model": ("Series", "check_affine_model_ok"),
}
# The claims, the same with no proofs for the judge, and each claim proved by its theorem.
CLAIM_MODULES = ("Claims", "Challenge", "Proved")
CONFIG = HERE / "comparator.json"
# Every checker bundled with Lean 4.36 must replay the proofs: its own kernel twice and four written independently.
CHECKERS = ("Lean paranoid", "lean4lean", "nanoda", "con-leche", "con-ron", "Lean default")
# What the judge looks up in an export besides the claims and the axioms: the constants the kernel treats specially.
KERNEL = ("Quot", "Quot.mk", "Quot.lift", "Quot.ind", "Nat.add", "Nat.sub", "Nat.mul", "Nat.pow", "Nat.gcd",
          "Nat.div", "Nat.mod", "Nat.beq", "Nat.ble", "Nat.land", "Nat.lor", "Nat.xor", "Nat.shiftLeft",
          "Nat.shiftRight", "String.ofList", "Char.ofNat", "List", "eagerReduce", "Nat", "String", "String.mk",
          "Char", "optParam", "autoParam", "semiOutParam", "outParam")
# Where a reader finds a declaration that a claim mentions.
GROUPS = ("translated Rust", "specification", "proof files")
SPECIFICATION = ("Linear", "Bounds", "Families")

# For each claim, follow what its statement mentions. A definition is read with its body, a theorem by its
# statement alone. Print every declaration found in the files named in ours.txt: file, kind and name.
RESTS_ON = """import Claims
open Lean

def mentioned (info : ConstantInfo) : Array Name :=
  let own := info.type.getUsedConstants
  match info with
  | .defnInfo d => own ++ d.value.getUsedConstants
  | .inductInfo i => own ++ i.ctors.toArray
  | .ctorInfo c => own.push c.induct
  | _ => own

def kind (env : Environment) (n : Name) : ConstantInfo → String
  | .defnInfo _ => "definition"
  | .thmInfo _ => "theorem"
  | .inductInfo _ => if isStructure env n then "structure" else "inductive"
  | .axiomInfo _ => "axiom"
  | .opaqueInfo _ => "opaque"
  | _ => "other"

run_cmd do
  let env ← getEnv
  let ours : NameSet := (← IO.FS.lines "ours.txt").foldl (fun s l => s.insert l.toName) {}
  let home (n : Name) : Option Name := do
    let i ← env.getModuleIdxFor? n
    let m := env.header.moduleNames[i.toNat]!
    if ours.contains m then some m else none
  let mut seen : NameSet := {}
  let mut todo : Array Name := #[]
  for (n, _) in env.constants.toList do
    if n.getPrefix == `Claims then todo := todo.push n
  let roots := todo
  let mut found : Array (Name × Name × String) := #[]
  while h : todo.size > 0 do
    let n := todo[todo.size - 1]
    todo := todo.pop
    if seen.contains n then continue
    seen := seen.insert n
    let some info := env.find? n | continue
    let some m := home n | continue
    if !roots.contains n then
      -- A constructor, a projection or a generated helper is read with the declaration it belongs to.
      let shown := !n.isInternal && !isAuxRecursor env n && !isNoConfusion env n && !(info matches .ctorInfo _)
        && !(info matches .recInfo _) && !(env.isProjectionFn n) && !n.isImplementationDetail
      if shown then found := found.push (m, n, kind env n info)
    for c in mentioned info do
      if !seen.contains c then todo := todo.push c
  for (m, n, k) in found.qsort (fun a b => s!"{a.1} {a.2.1}" < s!"{b.1} {b.2.1}") do
    IO.println s!"{m}\\t{k}\\t{n}"
"""


def config():
    """What the judge is asked: which statements, proved where, from which axioms."""
    return dict(challenge_module="Challenge", solution_module="Proved",
                theorem_names=[f"Kit.{name}" for name in CLAIMS], definition_names=[],
                permitted_axioms=[a for a in ("propext", "Quot.sound", "Classical.choice") if a in AXIOMS])


def judged(counts=None):
    """The verdict a record must carry. The sandbox needs Linux, and the proofs judged here are our own."""
    verdict = dict(theorems=config()["theorem_names"], accepted=list(CHECKERS), sandbox=False)
    return {**verdict, "rests_on": counts} if counts else verdict


def judge(work, env):
    """Have Lean's comparator compare each proof with its claim, hold it to the permitted axioms and replay it."""
    settings = config()
    if json.loads(CONFIG.read_text()) != settings:
        raise VerificationError(f"{CONFIG.name} does not list the claims of this runner")
    shutil.copyfile(CONFIG, work / CONFIG.name)
    exports = []
    for module in (settings["challenge_module"], settings["solution_module"]):
        exports.append(f"{module}.ndjson")
        with (work / exports[-1]).open("wb") as out:
            done = subprocess.run(["leanexport", module, "--", *settings["theorem_names"],
                                   *settings["permitted_axioms"], *KERNEL],
                                  cwd=work, env=env, stdout=out, stderr=subprocess.PIPE, timeout=1800)
        # The export tool can panic on a name it cannot find and still exit with 0.
        if done.returncode or b"PANIC" in done.stderr:
            raise VerificationError(f"Failed to export {module}\n{done.stderr.decode(errors='replace')[-1500:]}")
    done = subprocess.run(["lake", "comparator", "--config", CONFIG.name, "--challenge-from-export", exports[0],
                           "--solution-from-export", exports[1], "--inadvisably-no-sandbox", "--paranoid"],
                          cwd=work, env=env, text=True, capture_output=True, timeout=7200)
    lines = [line for line in (done.stdout + done.stderr).splitlines() if not line.startswith("Exporting ")]
    if done.returncode:
        raise VerificationError("The judge refused the proofs\n" + "\n".join(lines)[-2000:])
    if "Your solution is okay!" not in lines:
        raise VerificationError("The judge gave no verdict\n" + "\n".join(lines)[-2000:])
    silent = [c for c in CHECKERS if f"{c} kernel accepts the solution" not in lines]
    if silent:
        raise VerificationError("No acceptance from " + ", ".join(silent))
    return judged()


def rests_on(work, env, ours):
    """List the declarations in the files `ours` that the claims mention, directly or through a definition."""
    (work / "ours.txt").write_text("\n".join(ours) + "\n")
    (work / "RestsOn.lean").write_text(RESTS_ON)
    done = subprocess.run(["lean", "RestsOn.lean"], cwd=work, env=env, text=True, capture_output=True, timeout=600)
    found = [line.split("\t") for line in done.stdout.splitlines()]
    if done.returncode or not found or any(len(row) != 3 or row[0] not in ours for row in found):
        raise VerificationError("Failed to list what the claims rest on\n" + (done.stdout + done.stderr)[-1500:])
    return found


def grouped(found):
    """Count the listed declarations by where a reader finds them."""
    counts = dict.fromkeys(GROUPS, 0)
    for module, _, _ in found:
        counts[GROUPS[0] if module == "School" else GROUPS[1] if module in SPECIFICATION else GROUPS[2]] += 1
    return counts

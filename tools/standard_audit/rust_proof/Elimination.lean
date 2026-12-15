import Families
import Reflected

namespace TeacherKit.Elimination
open Linear GradeSeven
open Aeneas.Std (Result)
open order (Sign Solution)

/-- Numeric contract for the Rust trait. Division by zero returns an error. -/
def exact : order.Scalar ℚ Unit where
  coreopsarithSubInst := Reflected.exactSub
  cmp_zero q := .ok (if q < 0 then .lt else if q = 0 then .eq else .gt)
  quotient n d := .ok (if d = 0 then .Err () else .Ok (n / d))

def sign : Rel → Sign
  | .eq => .Eq
  | .lt => .Lt
  | .le => .Le
  | .gt => .Gt
  | .ge => .Ge

def compute (s : Row ℚ) :=
  (sign s.op).eliminate exact ⟨s.lhs.a,s.lhs.b⟩ ⟨s.rhs.a,s.rhs.b⟩

theorem isolated (s : Row ℚ) (nz : s.slope ≠ 0) :
    compute s = .ok (.Ok (.Isolated (sign s.solve.op) s.solve.bound)) := by
  by_cases neg : s.slope < 0
  · cases h : s.op <;>
      simp [compute, Sign.eliminate, exact, Reflected.exactSub, ← Row.slope.eq_def s, ← Row.delta.eq_def s,
        neg, nz, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch, Row.solve, h, sign,
        Sign.flip, Rel.rev]
  · simp [compute, Sign.eliminate, exact, Reflected.exactSub, ← Row.slope.eq_def s, ← Row.delta.eq_def s,
      neg, nz, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch, Row.solve]

theorem constant (s : Row ℚ) (z : s.slope = 0) :
    compute s = .ok (.Ok (.Constant (constantTruth s))) := by
  rcases lt_trichotomy s.delta 0 with neg | zero | pos
  · cases h : s.op <;>
      simp [compute, Sign.eliminate, exact, Reflected.exactSub, ← Row.slope.eq_def s, ← Row.delta.eq_def s,
        z, sign, h, constantTruth, neg, ne_of_lt neg, not_lt_of_ge neg.le, not_le_of_gt neg, neg.le]
  · cases h : s.op <;>
      simp [compute, Sign.eliminate, exact, Reflected.exactSub, ← Row.slope.eq_def s, ← Row.delta.eq_def s,
        z, sign, h, constantTruth, zero]
  · cases h : s.op <;>
      simp [compute, Sign.eliminate, exact, Reflected.exactSub, ← Row.slope.eq_def s, ← Row.delta.eq_def s,
        z, sign, h, constantTruth, pos, ne_of_gt pos, not_lt_of_ge pos.le, not_le_of_gt pos, pos.le]

/-- The reference construction can swap the row before isolation. Rust
    eliminates directly on the two sides in their original order. -/
theorem swap_solve (s : Row ℚ) (nz : s.slope ≠ 0) : s.swap.solve = s.solve := by
  have a : s.swap.slope = -s.slope := by simp [Row.swap, Row.slope, neg_sub]
  have b : s.swap.delta = -s.delta := by simp [Row.swap, Row.delta, neg_sub]
  have op : (if s.swap.slope < 0 then s.swap.op.rev else s.swap.op) =
      (if s.slope < 0 then s.op.rev else s.op) := by
    simp only [a, neg_lt_zero]
    rcases lt_or_gt_of_ne nz with h | h
    · simp [Row.swap, h, not_lt_of_ge h.le]
    · cases e : s.op <;> simp [Row.swap, e, h, not_lt_of_ge h.le, Rel.rev]
  simp only [Row.solve, op]
  simp only [a, b, neg_div_neg_eq]

/-- Compare the two actual Rust outputs (solution and optional ray) with
    the corresponding fields of an independently checked certificate. -/
def agrees : Solution ℚ → Certificate → Prop
  | .Constant all, .constant truth => all = truth
  | .Isolated op bound, .pointOrRay goal _ =>
      Reflected.rel op = goal.op ∧ bound = goal.bound ∧
      ∃ ray, op.ray = .ok ray ∧ Reflected.shade bound ray = goal.shade
  | _, _ => False

theorem diagram (s : Row ℚ) (steps : List (Step ℚ)) :
    agrees (.Isolated (sign s.solve.op) s.solve.bound) (.pointOrRay s.solve steps) := by
  unfold Row.solve
  generalize (if s.slope < 0 then s.op.rev else s.op) = op
  cases op <;> simp [agrees, sign, Reflected.rel, Sign.ray, Reflected.shade, Rel.diagram]

theorem matches_reference (s : Row ℚ) :
    ∃ out, compute s = .ok (.Ok out) ∧ agrees out (construct s) := by
  by_cases z : s.slope = 0
  · refine ⟨_, constant s z, ?_⟩
    simp [construct, z, agrees]
  · refine ⟨_, isolated s z, ?_⟩
    unfold construct
    rw [ite_eq_right z]
    split
    · exact diagram s _
    · rw [swap_solve s z]
      exact diagram s _

/-- Every valid member of each family, on either side, normalizes in Lean.
    On that row the translated Rust calculation succeeds. Its result,
    including the ray, agrees with a checked, semantically exact answer.
    There is no assumption about the success of the calculation or checker. -/
theorem all_forms (f : Form) (r : ℚ) (right : Bool) (ok : f.valid) :
    ∃ (s : Row ℚ) (out : Solution ℚ) (c : Certificate),
      (problem f r right).row = some s ∧ compute s = .ok (.Ok out) ∧
      agrees out c ∧ c.checked s = true ∧ Exact (problem f r right) c := by
  obtain ⟨s, hr, side⟩ := reads f r right ok
  obtain ⟨out, h, agree⟩ := matches_reference s
  have hc := checked s side
  exact ⟨s, out, construct s, hr, h, agree, hc, exact_result hr hc⟩

/-- State the guarantee on the translated Rust result directly, including
    every real test value and the returned boundary type and direction. -/
def realSolutions (p : Source ℚ) : Solution ℚ → Prop
  | .Constant all => ∀ x : ℝ, p.over.holds x ↔ all = true
  | .Isolated op b => ∃ ray, op.ray = .ok ray ∧
      ∀ x : ℝ, (p.over.holds x ↔ (Reflected.rel op).test x (b : ℝ)) ∧
        (p.over.holds x ↔ (Answer.mk (Reflected.rel op) b (Reflected.shade b ray)).over.contains x)

theorem exact_real (f : Form) (r : ℚ) (right : Bool) (ok : f.valid) :
    ∃ (s : Row ℚ) (out : Solution ℚ),
      (problem f r right).row = some s ∧ compute s = .ok (.Ok out) ∧
      realSolutions (problem f r right) out := by
  obtain ⟨s, out, c, hr, h, agree, _, semantic⟩ := all_forms f r right ok
  refine ⟨s, out, hr, h, ?_⟩
  cases out with
  | Constant all =>
    cases c with
    | pointOrRay _ _ => exact False.elim agree
    | constant truth =>
      change all = truth at agree
      subst truth
      exact fun x => semantic ℝ x
  | Isolated op b =>
    cases c with
    | constant _ => exact False.elim agree
    | pointOrRay g steps =>
      obtain ⟨hs, hb, ray, hray, hd⟩ := agree
      refine ⟨ray, hray, fun x => ?_⟩
      rw [hs, hd, hb, ← Reflected.as_real g.bound]
      exact semantic ℝ x

#print axioms isolated
#print axioms constant
#print axioms matches_reference
#print axioms all_forms
#print axioms exact_real
end TeacherKit.Elimination

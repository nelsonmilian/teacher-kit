import Elimination

namespace TeacherKit.Elimination
open Linear GradeSeven Size
open school (Solution)

set_option exponentiation.threshold 512

def smallParameters : Form → Prop
  | .px _ p | .xOver _ p | .xPlus _ p | .xMinus _ p | .plusX _ p | .minusX _ p =>
      Small limit p
  | .pxPlus p q | .pxMinus p q | .groupedPlus p q | .groupedMinus p q =>
      Small limit p ∧ Small limit q

private theorem endpoint {f : Form} {a : Aff ℚ} {r : ℚ} (ok : f.valid)
    (h : f.expression.normalize = some a) (nz : a.a ≠ 0)
    (small : smallParameters f) (hr : Small limit r) :
    Fits ((r - a.b) / a.a) := by
  cases f <;> simp [Form.valid] at ok <;>
    simp [Form.expression, Expr.normalize, Binary.normalize, ok] at h <;>
    subst a <;> simp [smallParameters] at small <;> simp at nz ⊢
  · exact ((one_step small hr).2.2.2 nz).2
  · exact ((one_step small hr).2.2.2 ok).1
  · exact (one_step small hr).1
  · exact (one_step small hr).2.1
  · exact (one_step small hr).1
  · rw [div_neg, div_one, neg_sub]
    exact (one_step small hr).2.2.1
  · exact (two_step small.1 small.2 hr nz).2.2.2.2.1
  · exact (two_step small.1 small.2 hr nz).2.2.2.2.2.1
  · rw [sub_div, mul_div_cancel_right₀ _ nz]
    exact (two_step small.1 small.2 hr nz).2.2.2.2.2.2.1
  · rw [add_div, mul_div_cancel_right₀ _ nz]
    exact (two_step small.1 small.2 hr nz).2.2.2.2.2.2.2

private theorem fits_solve {f : Form} {s : Row ℚ} {r : ℚ} {right : Bool}
    (ok : f.valid) (small : smallParameters f) (hr : Small limit r)
    (row : (problem f r right).row = some s) (nz : s.slope ≠ 0) : Fits s.solve.bound := by
  obtain ⟨a, ha⟩ := normalizes f ok
  cases right <;> simp [problem, Source.row, ha, Expr.normalize] at row <;> subst s
  · simp [Row.slope] at nz
    simpa [Row.solve, Row.slope, Row.delta] using endpoint ok ha nz small hr
  · simp [Row.slope] at nz
    simpa only [Row.solve, Row.slope, Row.delta, zero_sub, div_neg, ← neg_div, neg_sub] using endpoint ok ha nz small hr

def fitsResult : Solution ℚ → Prop
  | .Constant _ => True
  | .Isolated _ b => Fits b

/-- The bound is on the result of the translated production calculation, with
    the same numeric contract as exact_real. Constants carry no endpoint. -/
theorem bounded (f : Form) (r : ℚ) (right : Bool) (ok : f.valid)
    (small : smallParameters f) (hr : Small limit r) :
    ∃ (s : Row ℚ) (out : Solution ℚ),
      (problem f r right).row = some s ∧ compute s = .ok (.Ok out) ∧
      realSolutions (problem f r right) out ∧ fitsResult out := by
  obtain ⟨s, out, row, result, solutions⟩ := exact_real f r right ok
  refine ⟨s, out, row, result, solutions, ?_⟩
  by_cases z : s.slope = 0
  · rw [constant s z] at result
    have h := Aeneas.Std.Result.ok_injective result
    cases h
    trivial
  · rw [isolated s z] at result
    have h := Aeneas.Std.Result.ok_injective result
    cases h
    exact fits_solve ok small hr row z

/-- Increasing the uniform box by one bit admits an input whose exact
    isolated answer already exceeds the component guard. -/
theorem too_large_128 :
    ∃ (p q r : ℚ) (s : Row ℚ), Small (2^128 - 1) p ∧ Small (2^128 - 1) q ∧
      Small (2^128 - 1) r ∧ p ≠ 0 ∧
      (problem (.pxMinus p q) r false).row = some s ∧
      compute s = .ok (.Ok (.Isolated .Eq ((r + q) / p))) ∧
      2^384 ≤ ((r + q) / p).num.natAbs := by
  obtain ⟨p,q,r,hp,hq,hr,nz,big⟩ := counterexample_128
  let s : Row ℚ := ⟨⟨p,-q⟩,.eq,⟨0,r⟩⟩
  refine ⟨p,q,r,s,hp,hq,hr,nz,?_,?_,big⟩
  · simp [s, problem, Source.row, Form.relation, Form.expression, Expr.normalize, Binary.normalize]
  · have h := isolated s (by simpa [s, Row.slope] using nz)
    simpa [s, Row.solve, Row.slope, Row.delta, Rel.rev, sign] using h

#print axioms bounded
#print axioms too_large_128
end TeacherKit.Elimination

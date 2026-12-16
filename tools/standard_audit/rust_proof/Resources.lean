import VerifiedInput

namespace TeacherKit.Wire
open Linear school school.canonical school.lesson school.decimal

set_option exponentiation.threshold 512

def Modest (m : Nat) (a : Aff ℚ) : Prop :=
  Size.Small m a.a ∧ Size.Small m a.b

def grow (m : Nat) := m * Size.limit + Size.limit * m

theorem grow_ge (m : Nat) : m ≤ grow m := by
  have h : m * 1 ≤ m * Size.limit := Nat.mul_le_mul_left _ (by decide +kernel)
  unfold grow
  omega

theorem small_mono {x : ℚ} {m n : Nat} (h : Size.Small m x) (e : m ≤ n) :
    Size.Small n x := ⟨h.1.trans e,h.2.trans e⟩

theorem modest_stage (a : Stage) (ok : a.valid) {m : Nat} {x : Aff ℚ} (h : Modest m x) :
    Modest (grow m) (a.outside x) := by
  obtain ⟨op,q,hq⟩ := a
  have up : m * Size.limit ≤ grow m := Nat.le_add_right _ _
  have same := small_mono h.1 (grow_ge m)
  cases op
  case Add | AddLeft => exact ⟨same, h.2.add hq⟩
  case Sub => exact ⟨same, h.2.sub hq⟩
  case SubLeft =>
    refine ⟨?_, ?_⟩
    · change Size.Small (grow m) (-x.a)
      simpa [Size.Small] using same
    · change Size.Small (grow m) (q-x.b)
      simpa only [grow, Nat.add_comm] using hq.sub h.2
  case Mul | MulLeft => exact ⟨small_mono (h.1.mul hq) up,small_mono (h.2.mul hq) up⟩
  case Div => exact ⟨small_mono (h.1.div hq ok) up,small_mono (h.2.div hq ok) up⟩

theorem script_bound (p : Script) (ok : p.valid) :
    Modest (grow (grow 1)) p.affine := by
  have base : Modest 1 variableX := by simp [Modest, Size.Small, variableX]
  have one (a : Stage) (h : a.valid) := modest_stage a h base
  cases p with
  | x => exact ⟨small_mono base.1 (by decide +kernel),small_mono base.2 (by decide +kernel)⟩
  | one a => exact ⟨small_mono (one a ok).1 (grow_ge _),small_mono (one a ok).2 (grow_ge _)⟩
  | two a b => exact modest_stage b ok.2 (one a ok.1)

/-- An actual coefficient or intercept handed to elimination, well within
    the engine's 384-bit guard even for two successive operations. -/
theorem coefficient_bound (p : Statement) (ok : p.script.valid) :
    Modest (2^256 - 1) (readRow p.prepared).lhs ∧
    Modest (2^256 - 1) (readRow p.prepared).rhs := by
  rw [row_exact]
  have h := script_bound p.script ok
  have up : grow (grow 1) ≤ 2^256-1 := by decide +kernel
  have expr : Modest (2^256-1) p.script.affine := ⟨small_mono h.1 up,small_mono h.2 up⟩
  have lit : Modest (2^256-1) ⟨0,p.r⟩ :=
    ⟨by change Size.Small (2^256-1) (0:ℚ); unfold Size.Small; decide +kernel,small_mono p.small (by decide +kernel)⟩
  unfold Statement.row
  split
  · exact ⟨lit,expr⟩
  · exact ⟨expr,lit⟩

/-- The value on the right after one inverse operation. In a two-operation
    script this covers the intermediate teaching line before isolation. -/
theorem back_size (a : Stage) (x : Aff ℚ) (nz : (a.outside x).a ≠ 0)
    {m : Nat} {r : ℚ} (h : Size.Small m r) : Size.Small (grow m) (a.back r) := by
  obtain ⟨op,q,hq⟩ := a
  have up : m * Size.limit ≤ grow m := Nat.le_add_right _ _
  cases op
  case Add | AddLeft => exact h.sub hq
  case Sub => exact h.add hq
  case SubLeft =>
    change Size.Small (grow m) (q-r)
    simpa only [grow, Nat.add_comm] using hq.sub h
  case Mul | MulLeft =>
    have ne : q ≠ 0 := by intro z; simp [Stage.outside,z] at nz
    exact small_mono (h.div hq ne) up
  case Div => exact small_mono (h.mul hq) up

def isolate (x : Aff ℚ) (r : ℚ) := (r-x.b)/x.a

theorem back_preserves (a : Stage) (ok : a.valid) (x : Aff ℚ) (nz : (a.outside x).a ≠ 0)
    (r : ℚ) : isolate (a.outside x) r = isolate x (a.back r) := by
  obtain ⟨i,_,li,ri,mi⟩ := perform_exact a ok x nz .Eq r
  have h := Elimination.move_solve (by simp [Row.slope, facing, nz]) mi
  rw [step_row i li, ri] at h
  simpa [Row.solve, Row.slope, Row.delta, facing, isolate] using congrArg Answer.bound h.symm

theorem two_lines (a b : Stage) (ok : a.valid ∧ b.valid)
    (nz : (b.outside (a.outside variableX)).a ≠ 0) (r : ℚ) (hr : Small r) :
    Size.Small (2^255-1) (b.back r) ∧ Size.Small (2^383-1) (a.back (b.back r)) ∧
    isolate (b.outside (a.outside variableX)) r = a.back (b.back r) := by
  have inner := slope_inside b (a.outside variableX) nz
  have h := back_size b _ nz hr
  refine ⟨small_mono h (by decide +kernel),small_mono (back_size a _ inner h) (by decide +kernel),?_⟩
  rw [back_preserves b ok.2 _ nz, back_preserves a ok.1 _ inner]
  simp [isolate, variableX]

theorem bound_size (p : Script) (ok : p.valid) (nz : p.affine.a ≠ 0) (r : ℚ) (hr : Small r) :
    Size.Small (2^383-1) (isolate p.affine r) := by
  cases p with
  | x =>
    simpa [Script.affine, isolate, variableX] using
      small_mono hr (show Size.limit ≤ 2^383-1 by decide +kernel)
  | one a =>
    change Size.Small _ (isolate (a.outside variableX) r)
    rw [back_preserves a ok _ nz]
    simpa [isolate, variableX] using
      small_mono (back_size a variableX nz hr) (show grow Size.limit ≤ 2^383-1 by decide +kernel)
  | two a b =>
    obtain ⟨_,h,exactBound⟩ := two_lines a b ok nz r hr
    exact exactBound.symm ▸ h

def Fits (out : Solution ℚ) : Prop :=
  match out with
  | .Constant _ => True
  | .Isolated _ q => Size.Small (2^383-1) q ∧ Size.Small (10^116-1) q

theorem output_bound (p : Statement) (ok : p.script.valid) {out : Solution ℚ}
    (result : solve p.prepared = .ok (.Ok out)) : Fits out := by
  rw [solves_row] at result
  by_cases z : p.row.slope = 0
  · rw [Elimination.constant p.row z] at result
    cases Aeneas.Std.Result.ok_injective result
    trivial
  rw [Elimination.isolated p.row z] at result
  cases Aeneas.Std.Result.ok_injective result
  have var : p.script.affine.a ≠ 0 := by
    cases e : p.right <;> simpa [Statement.row, e, Row.slope] using z
  have eq : p.row.solve.bound = isolate p.script.affine p.r := by
    cases e : p.right <;> simp [Statement.row, Row.solve, Row.slope, Row.delta, isolate, e, div_neg, ← neg_div, neg_sub]
  rw [eq]
  have h := bound_size p.script ok var p.r p.small
  exact ⟨h,small_mono h (by decide +kernel)⟩

theorem verified_bounded (p : Statement) (ok : p.script.valid) :
    ∃ out, Verified p.input p.source out ∧ Fits out := by
  obtain ⟨history,h,correct⟩ := compact_body p.script ok
  obtain ⟨out,result,checked⟩ := checked_lesson p correct
  exact ⟨out,⟨p.expected,p.prepared,p.row,parse_complete p _ p.value,
    prepare_exact p ok,p.norm ok,row_exact p,result,exact_of_lesson (p.norm ok) checked,
    history,h,checked⟩,output_bound p ok result⟩

#print axioms script_bound
#print axioms coefficient_bound
#print axioms back_size
#print axioms two_lines
#print axioms output_bound
#print axioms verified_bounded
end TeacherKit.Wire

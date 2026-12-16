import Compact

namespace TeacherKit.Balance
open Linear Aeneas.Std school school.lesson TeacherKit.Wire
open TeacherKit.Elimination (sign prepend)
open TeacherKit.Reflected (rel)

def residual (s : Row ℚ) : Aff ℚ := ⟨s.slope,s.lhs.b⟩
def scalar (a : ℚ) : Aff ℚ := ⟨a,0⟩
def scaling (a : ℚ) : Inverse ℚ := ⟨.Divide,a,coeff variableX⟩
def shifting (a b : ℚ) : Inverse ℚ := ⟨.Subtract,b,coeff (scalar a)⟩

def history (a b : ℚ) : History ℚ :=
  if a = 0 then .X else
  if a = 1 then if b = 0 then .X else .One (shifting a b)
  else if b = 0 then .One (scaling a) else .Two (scaling a) (shifting a b)

def expected (s : Row ℚ) : lesson.Balance ℚ :=
  ⟨s.rhs.a, coeff (residual s), ⟨0,s.rhs.b⟩, history s.slope s.lhs.b⟩

theorem remove_exact (x : Aff ℚ) (n : ℚ) :
    lesson.Affine.remove_term rational (coeff x) n = .ok ⟨x.a-n, x.b⟩ := by
  simp [lesson.Affine.remove_term, rational, BuiltinClone, Elimination.exact, Reflected.exactSub, coeff]

theorem zero_test (q : ℚ) : lesson.is_zero rational.ScalarInst q = .ok (decide (q = 0)) := by
  by_cases h : q < 0
  · simp [lesson.is_zero, rational, Elimination.exact, h,ne_of_lt h]
  · by_cases z : q = 0 <;> simp [lesson.is_zero, rational, Elimination.exact, h,z]

theorem subtract (x y : ℚ) :
    rational.ScalarInst.coreopsarithSubInst.sub x y = .ok (x-y) := rfl

theorem balance_exact (s : Row ℚ) :
    lesson.Affine.balance rational (coeff s.lhs) (coeff s.rhs) = .ok (expected s) := by
  simp [lesson.Affine.balance, lesson.Affine.remove_term, coeff, zero_test, subtract, sub_eq_zero,
    expected, history, shifting, scaling, variableX, scalar, residual, Row.slope]
  split_ifs <;> simp_all

theorem reverse_shift (a b : ℚ) (op : Sign) (r : ℚ) :
    ∃ i : Instruction ℚ, Inverse.perform rational (shifting a b) op r = .ok (.Ok i) ∧
      i.left = coeff (scalar a) ∧
      applyMove (facing ⟨a,b⟩ op r) (step i).move = some (step i).after := by
  rcases lt_trichotomy b 0 with neg | z | pos
  · simp [Inverse.perform, shifting, rational, Elimination.exact, BuiltinClone, neg,
      scalar, coeff, step, move, facing, applyMove, Row.map, Aff.map]
  · subst b
    simp [Inverse.perform, shifting, rational, Elimination.exact, BuiltinClone, Reflected.exactSub,
      scalar, coeff, step, move, facing, applyMove, Row.map, Aff.map]
  · simp [Inverse.perform, shifting, rational, Elimination.exact, BuiltinClone, Reflected.exactSub,
      not_lt_of_ge pos.le, ne_of_gt pos, scalar, coeff, step, move, facing, applyMove,
      Row.map, Aff.map, sub_eq_add_neg]

theorem divide_end (a : ℚ) (nz : a ≠ 0) (op : Sign) (r : ℚ) :
    ∃ i : Instruction ℚ, Inverse.perform rational (scaling a) op r = .ok (.Ok i) ∧
      let s := facing (scalar a) op r
      accepts s.solve s [step i] = true := by
  obtain ⟨i,h,left,m⟩ := reverse_scale (scalar a) rfl nz op r
  have slope : (facing (scalar a) op r).slope ≠ 0 := by simp [Row.slope, scalar, facing, nz]
  refine ⟨i,h,prepend (st := step i) slope m ?_⟩
  rw [step_row i left]
  exact finished _ _

/-- A zero intercept or unit slope needs no corresponding undo operation. -/
theorem remaining (a b : ℚ) (nz : a ≠ 0) (op : Sign) (r : ℚ) :
    ∃ steps, History.teach rational (history a b) op false b r = .ok (.Ok ⟨false,op,steps⟩) ∧
      let s := facing ⟨a,b⟩ op r
      accepts s.solve s (checkSteps steps) = true := by
  have slope : (facing ⟨a,b⟩ op r).slope ≠ 0 := by simp [Row.slope,facing,nz]
  by_cases centered : b = 0
  · subst b
    by_cases unit : a = 1
    · subst a
      refine ⟨.Done,?_,finished op r⟩
      simp [History.teach, history, Sign.orient]
    · obtain ⟨i,h,checked⟩ := divide_end a nz op r
      refine ⟨.One i, ?_, checked⟩
      simp [History.teach, history, Sign.orient, h, unit, nz, core.result.Result.Insts.CoreOpsTry.branch]
  · obtain ⟨i,h,left,m⟩ := reverse_shift a b op r
    by_cases unit : a = 1
    · subst a
      refine ⟨.One i, ?_, prepend (st := step i) slope m ?_⟩
      · simp [History.teach, history, Sign.orient, h, centered, core.result.Result.Insts.CoreOpsTry.branch]
      · rw [step_row i left]; exact finished _ _
    · obtain ⟨j,hj,checked⟩ := divide_end a nz i.sign i.right
      refine ⟨.Two i j, ?_, prepend (st := step i) slope m ?_⟩
      · simp [History.teach, history, Sign.orient, h, hj, centered, unit, nz,
          core.result.Result.Insts.CoreOpsTry.branch]
      · rw [step_row i left]; exact checked

#print axioms remove_exact
#print axioms balance_exact
#print axioms remaining
end TeacherKit.Balance

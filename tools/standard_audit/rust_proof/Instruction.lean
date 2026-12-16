import Prepare

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.canonical school.lesson school.decimal
open TeacherKit.Reflected (rel)
open TeacherKit.Elimination (sign)

def facing (a : Aff ℚ) (op : Sign) (r : ℚ) : Row ℚ := ⟨a, rel op, ⟨0,r⟩⟩

def move (u : Undo) (n : ℚ) : Move ℚ :=
  match u with
  | .Add => .add n
  | .Subtract => .subtract n
  | .Multiply => .multiply n
  | .Divide => .divide n
  | .SubtractFrom => .subtractFrom n

def step (i : Instruction ℚ) : Step ℚ :=
  ⟨move i.rule i.operand, facing ⟨i.left.a,i.left.b⟩ i.sign i.right⟩

theorem flip (op : Sign) : op.flip = .ok (sign (rel op).rev) := by cases op <;> rfl

theorem slope_inside (a : Stage) (x : Aff ℚ) (nz : (a.outside x).a ≠ 0) : x.a ≠ 0 := by
  intro z
  apply nz
  unfold Stage.outside
  split <;> simp [z]

/-- The new right-hand value after undoing one operation. -/
def Stage.back (a : Stage) (r : ℚ) : ℚ :=
  match a.op with
  | .Add | .AddLeft => r - a.q
  | .Sub => r + a.q
  | .SubLeft => a.q - r
  | .Mul | .MulLeft => r / a.q
  | .Div => r * a.q

theorem perform_exact (a : Stage) (ok : a.valid) (x : Aff ℚ) (nz : (a.outside x).a ≠ 0)
    (op : Sign) (r : ℚ) :
    ∃ i : Instruction ℚ,
      Inverse.perform rational (a.inverse x) op r = .ok (.Ok i) ∧
      i.left = coeff x ∧ i.right = a.back r ∧
      applyMove (facing (a.outside x) op r) (step i).move = some (step i).after := by
  obtain ⟨action,q,hq⟩ := a
  rcases lt_trichotomy q 0 with neg | z | pos
  · have neq := ne_of_lt neg
    cases action <;>
      simp [Inverse.perform, Stage.back, Stage.inverse, Stage.undo, rational, Elimination.exact, Reflected.exactSub,
        BuiltinClone, Sign.subtract_from, flip, neg, neq, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch,
        step, move, facing, Stage.outside, applyMove, Row.map, Aff.map, coeff, sub_eq_add_neg, div_eq_mul_inv, add_comm]
  · subst q
    cases action <;>
      simp [Stage.valid, Stage.outside] at ok nz <;>
      simp [Inverse.perform, Stage.back, Stage.inverse, Stage.undo, rational, Elimination.exact, Reflected.exactSub,
        BuiltinClone, Sign.subtract_from, flip, step, move, facing, Stage.outside, applyMove,
        Row.map, Aff.map, coeff]
  · have neq := ne_of_gt pos
    have nn := not_lt_of_ge pos.le
    cases action <;>
      simp [Inverse.perform, Stage.back, Stage.inverse, Stage.undo, rational, Elimination.exact, Reflected.exactSub,
        BuiltinClone, Sign.subtract_from, flip, nn, neq, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch,
        step, move, facing, Stage.outside, applyMove, Row.map, Aff.map, coeff, sub_eq_add_neg, div_eq_mul_inv, add_comm]

#print axioms slope_inside
#print axioms perform_exact
end TeacherKit.Wire

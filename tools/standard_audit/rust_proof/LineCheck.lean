import Lower

namespace TeacherKit.Check
open Linear Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign)

def numberEq : core.cmp.PartialEq ℚ ℚ where
  eq x y := .ok (decide (x = y))

def line (s : Row ℚ) : replay.Line ℚ := ⟨coeff s.lhs,sign s.op,coeff s.rhs⟩

def action : Move ℚ → replay.Action ℚ
  | .swap => .Swap
  | .simplify => .Simplify
  | .subtractTerm n => .SubtractTerm n
  | .add n => .Both .Add n
  | .subtract n => .Both .Subtract n
  | .subtractFrom n => .Both .SubtractFrom n
  | .multiply n => .Both .Multiply n
  | .divide n => .Both .Divide n

theorem sign_eq (p q : Rel) :
    Sign.Insts.CoreCmpPartialEqSign.eq (sign p) (sign q) = .ok (decide (p = q)) := by
  cases p <;> cases q <;> simp [Sign.Insts.CoreCmpPartialEqSign.eq, sign, Sign.read_discriminant]

theorem affine_eq (l r : Aff ℚ) :
    Affine.Insts.CoreCmpPartialEqAffine.eq numberEq (coeff l) (coeff r) = .ok (decide (l = r)) := by
  rcases l with ⟨a,b⟩
  rcases r with ⟨c,d⟩
  by_cases h : a = c <;>
    simp [Affine.Insts.CoreCmpPartialEqAffine.eq,numberEq,coeff,h]

theorem line_eq (s t : Row ℚ) :
    replay.Line.Insts.CoreCmpPartialEqLine.eq numberEq (line s) (line t) = .ok (decide (s = t)) := by
  rcases s with ⟨a,p,b⟩
  rcases t with ⟨c,q,d⟩
  by_cases l : a = c <;> by_cases e : p = q <;>
    simp [replay.Line.Insts.CoreCmpPartialEqLine.eq,line,affine_eq,sign_eq,l,e]

#print axioms sign_eq
#print axioms affine_eq
#print axioms line_eq
end TeacherKit.Check

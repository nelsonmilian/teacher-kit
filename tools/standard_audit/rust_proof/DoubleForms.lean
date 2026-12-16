import SimpleForms

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

def distributed (p q : ℚ) (sub : Bool) : Bytes :=
  numeral p ++ 120#u8 :: plusMinus sub :: numeral q

def factored (p q : ℚ) (sub : Bool) : Bytes :=
  numeral p ++ 40#u8 :: 120#u8 :: plusMinus sub :: (numeral q ++ [41#u8])

theorem px_shift {p q : ℚ} (hp : Small p) (hq : Small q) (sub : Bool) :
    Operand (distributed p q sub) (.Variable (.Two (scale hp) (offset hq sub))) := by
  unfold distributed
  apply prefixed hp
  · intro t; simp [delimiter,front]
  intro t s b inp
  have v : s.val = 120#u8 :: plusMinus sub :: (numeral q ++ t) := inp
  have mul : school.canonical.join (.Number (fields p hp)) 42#u8 (.Variable .X) =
      .ok (.Ok (.Variable (.One (scale hp)))) := by rfl
  obtain ⟨r,hr,vr⟩ := shift_ok hq sub (.Variable (.One (scale hp)))
    (.Variable (.Two (scale hp) (offset hq sub))) (by cases sub <;> rfl)
    b.stop.1 b.stop.2 (dropped v)
  refine ⟨r,?_,vr⟩
  simp [coefficient, first v, rest v, mul, hr, core.result.Result.Insts.CoreOpsTry.branch]
  rfl

theorem outside {p q : ℚ} (hp : Small p) (hq : Small q) (sub : Bool) :
    Operand (factored p q sub) (.Variable (.Two (offset hq sub) (scale hp))) := by
  unfold factored
  apply prefixed hp
  · intro t; simp [delimiter,front]
  intro t s _ inp
  have v : s.val = 40#u8 :: 120#u8 :: plusMinus sub :: (numeral q ++ 41#u8 :: t) := by
    simpa using inp
  have mul : school.canonical.join (.Number (fields p hp)) 42#u8 (.Variable (.One (offset hq sub))) =
      .ok (.Ok (.Variable (.Two (offset hq sub) (scale hp)))) := by rfl
  obtain ⟨r,hr,vr⟩ := shift_ok hq sub (.Variable .X) (.Variable (.One (offset hq sub)))
    (by cases sub <;> rfl) (Or.inl (by change 41 < 48;decide))
    (by change 41#u8 ≠ 47#u8;decide) (dropped (dropped v))
  refine ⟨_,?_,dropped vr⟩
  simp [coefficient, first v, rest v, eaten (dropped v),hr,mul,eaten vr,
    core.result.Result.Insts.CoreOpsTry.branch]
  rfl

#print axioms px_shift
#print axioms outside
end TeacherKit.Wire

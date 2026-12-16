import Ordinary

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

def offset {q : ℚ} (h : Small q) (sub : Bool) : Change :=
  ⟨if sub then .Sub else .Add,fields q h⟩

def scale {p : ℚ} (h : Small p) : Change := ⟨.MulLeft,fields p h⟩

theorem x_shift {q : ℚ} (h : Small q) (sub : Bool) :
    Operand (120#u8 :: plusMinus sub :: numeral q) (.Variable (.One (offset h sub))) := by
  refine ⟨⟨120#u8,_,rfl,by decide⟩,?_⟩
  intro t s b inp
  have input : s.val = 120#u8 :: plusMinus sub :: (numeral q ++ t) := inp
  obtain ⟨r,hr,vr⟩ := shift_ok h sub (.Variable .X) (.Variable (.One (offset h sub)))
    (by cases sub <;> rfl) b.stop.1 b.stop.2 (dropped input)
  refine ⟨r,?_,vr⟩
  have notSlash : (plusMinus sub).val ≠ 47 := by cases sub <;> decide
  simp [operand,first input]
  split <;> first | contradiction | simp [rest input, leading_x,first (dropped input),notSlash,hr]

theorem shift_x {p : ℚ} (h : Small p) (sub : Bool) :
    Operand (numeral p ++ [plusMinus sub,120#u8])
      (.Variable (.One ⟨if sub then .SubLeft else .AddLeft,fields p h⟩)) := by
  apply prefixed h
  · intro t
    cases sub <;> simp [delimiter, front, plusMinus]
  intro t s _ inp
  have v : s.val = plusMinus sub :: 120#u8 :: t := inp
  refine ⟨_,?_,dropped (dropped v)⟩
  cases sub <;> simp [plusMinus] at v <;>
    simp [coefficient, first v, rest v, eaten (dropped v)] <;>
    split <;> (first | contradiction | simp [school.canonical.join,core.result.Result.Insts.CoreOpsTry.branch]) <;>
    split <;> (first | contradiction | simp)

theorem scalar_x {p : ℚ} (h : Small p) :
    Operand (numeral p ++ [120#u8]) (.Variable (.One (scale h))) := by
  apply prefixed h
  · intro t; simp [delimiter,front]
  intro t s b inp
  have v : s.val = 120#u8 :: t := inp
  refine ⟨_,?_,dropped v⟩
  have mul : school.canonical.join (.Number (fields p h)) 42#u8 (.Variable .X) =
      .ok (.Ok (.Variable (.One (scale h)))) := by rfl
  simp [coefficient, first v, rest v, mul, end_shift _ b (dropped v),core.result.Result.Insts.CoreOpsTry.branch]
  rfl

def divisor (p : ℚ) := if p.den = 1 then numeral p else number p

theorem denominator {p : ℚ} (h : Small p) {t : Bytes} {s : Buffer} (b : Boundary t)
    (inp : s.val = 47#u8 :: (divisor p ++ t)) :
    ∃ r : Buffer, leading_x s = .ok (.Ok (.Variable (.One ⟨.Div,fields p h⟩),r)) ∧ r.val = t := by
  have div : school.canonical.join (.Variable .X) 47#u8 (.Number (fields p h)) =
      .ok (.Ok (.Variable (.One ⟨.Div,fields p h⟩))) := by rfl
  by_cases one : p.den = 1
  · rw [divisor,ite_eq_left one] at inp
    obtain ⟨c,cs,eq,lo,_⟩ := lead p
    have v : (s.drop 1#usize).val = c :: (cs ++ t) := by rw [dropped inp,eq]; rfl
    have ne : c ≠ 40#u8 := by intro e; subst c; change 45 ≤ 40 at lo; omega
    obtain ⟨r,hr,vr⟩ := scalar_ok h false (by simp [one]) b.stop.1 b.stop.2 (dropped inp)
    exact ⟨r, by simp [leading_x,first inp,rest inp,first v,ne,hr,div,
      core.result.Result.Insts.CoreOpsTry.branch], vr⟩
  · rw [divisor,ite_eq_right one] at inp
    have v : (s.drop 1#usize).val = 40#u8 :: (body p ++ t) := dropped inp
    obtain ⟨r,hr,vr⟩ := literal_ok h (dropped v)
    exact ⟨r,by simp [leading_x,first inp,rest inp,first v,rest v,hr,div,
      core.result.Result.Insts.CoreOpsTry.branch],vr⟩

theorem x_over {p : ℚ} (h : Small p) :
    Operand (120#u8 :: 47#u8 :: divisor p) (.Variable (.One ⟨.Div,fields p h⟩)) := by
  refine ⟨⟨120#u8,_,rfl,by decide⟩,?_⟩
  intro t s b inp
  have v : s.val = 120#u8 :: 47#u8 :: (divisor p ++ t) := inp
  obtain ⟨r,hr,vr⟩ := denominator h b (dropped v)
  refine ⟨r,?_,vr⟩
  simp [operand,first v]
  split <;> (first | contradiction | simp [rest v, hr])

#print axioms x_shift
#print axioms shift_x
#print axioms scalar_x
#print axioms x_over
end TeacherKit.Wire

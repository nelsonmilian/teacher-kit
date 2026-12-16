import ReadAssignment
import Prepare

namespace TeacherKit.Accept
open Linear Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.lesson

def ChainOK : Chain → Prop
  | .X => True
  | .One c => Valid c.n
  | .Two c d => Valid c.n ∧ Valid d.n

def SideOK : Side → Prop
  | .Number n => Valid n
  | .Variable c => ChainOK c

def ParsedOK : Parsed → Prop
  | .Single p => ChainOK p.chain ∧ Valid p.constant
  | .Both l _ r => ChainOK l ∧ ChainOK r

theorem Appends.safe (h : Appends c a d) (base : ChainOK c) (arg : Valid a.n) : ChainOK d := by
  cases h
  · exact arg
  · exact ⟨base,arg⟩

theorem Joined.safe (h : Joined l op r z) (hl : SideOK l) (hr : SideOK r) : SideOK z := by
  cases h <;> rename_i app <;> first | exact app.safe hl hr | exact app.safe hr hl

theorem Grouped.safe (h : Grouped z b) : SideOK z := by
  induction h with
  | x => exact True.intro
  | number v => exact v
  | binary _ _ joined l r => exact joined.safe l r

theorem Shifted.safe (h : Shifted v z b) (arg : SideOK v) : SideOK z := by
  cases h with
  | same => exact arg
  | shift _ n joined => exact joined.safe arg n.1

theorem Written.safe (h : Written z b) : SideOK z := by
  cases h with
  | grouped g => exact g.safe
  | number n | divide n | addLeft n | subLeft n => exact n.1
  | x s => exact s.safe True.intro
  | divideByFraction n => exact n
  | scale n s => exact s.safe n.1
  | group n s j => exact j.safe n.1 (s.safe True.intro)

theorem Assigned.safe (h : Assigned p b) : ParsedOK p := by
  cases h with
  | left l r | both l r => exact ⟨l.safe,r.safe⟩
  | right l r => exact ⟨r.safe,l.safe⟩

/-- The input may use unreduced fractions, or even -0. Reducing a
    fraction preserves the component bounds used by the forward proofs. -/
def signed (n : Literal) : ℤ :=
  if n.negative then -(n.numerator.val : ℤ) else n.numerator.val

def quantity (n : Literal) : ℚ := mkRat (signed n) n.denominator.val

theorem nonzero {n : Literal} (h : Valid n) : n.denominator.val ≠ 0 :=
  fun e => h.2.2 (UScalar.eq_of_val_eq e)

theorem small {n : Literal} (h : Valid n) : Small (quantity n) := by
  have num : (signed n).natAbs = n.numerator.val := by
    cases e : n.negative <;> simp [signed,e]
  simp only [Wire.Small, Size.Small, quantity, Rat.num_mkRat, Rat.den_mkRat, ite_eq_right (nonzero h)]
  exact ⟨(Int.natAbs_ediv_le_natAbs _ _).trans (by rw [num]; exact h.1), (Nat.div_le_self _ _).trans h.2.1⟩

theorem value_read {n : Literal} (h : Valid n) :
    lesson.Literal.value rational n = .ok (.Ok (quantity n)) := by
  have hd : (n.denominator.val : ℚ) ≠ 0 := Nat.cast_ne_zero.mpr (nonzero h)
  cases e : n.negative <;>
    simp [lesson.Literal.value,rational,Elimination.exact,hd,e,quantity,Rat.mkRat_eq_div,signed]

def stage (c : Change) (h : Valid c.n) : Stage := ⟨c.op,quantity c.n,small h⟩

def script : (c : Chain) → ChainOK c → Script
  | .X,_ => .x
  | .One a,h => .one (stage a h)
  | .Two a b,h => .two (stage a h.1) (stage b h.2)

#print axioms Appends.safe
#print axioms Joined.safe
#print axioms Grouped.safe
#print axioms Shifted.safe
#print axioms Written.safe
#print axioms Assigned.safe
#print axioms nonzero
#print axioms small
#print axioms value_read
end TeacherKit.Accept

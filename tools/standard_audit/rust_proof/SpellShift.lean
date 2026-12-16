import SpellGrouped
import ReadShift

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

theorem Shifted.length (h : Shifted v z b) : b.length ≤ 81 := by
  cases h with
  | same => decide
  | shift _ n _ => exact Nat.succ_le_succ n.length

theorem Written.length (h : Written z b) : b.length ≤ 171 := by
  cases h with
  | grouped g =>
    apply g.length.trans
    cases z with
    | Number _ => exact Nat.le_of_ble_eq_true rfl
    | Variable c => cases c <;> exact Nat.le_of_ble_eq_true rfl
  | number n => exact n.length.trans (by decide)
  | x s => have := s.length; simp; omega
  | divide n | addLeft n | subLeft n => have := n.length; simp; omega
  | divideByFraction n => have := n.length.2; simp; omega
  | scale n s | group n s _ => have hn := n.length; have hs := s.length; simp; omega

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch

/-- A shift may be immediately followed by a parenthesis as in 3(x+2).
    Other terminators are the comparison or end of the assignment. -/
theorem Shifted.read (h : Shifted v z b) {t : Bytes} {s : Buffer}
    (stop : Boundary t ∨ front t = 41#u8) (input : s.val = b ++ t) :
    ∃ r, canonical.shift v s = .ok (.Ok (z,r)) ∧ r.val = t := by
  cases h with
  | same =>
    change s.val = t at input
    refine ⟨s,?_,input⟩
    rcases stop with endAt|closePar
    · exact end_shift v endAt input
    · simp [canonical.shift,peek input,closePar]; split <;> first | contradiction | simp
  | @shift c n b _ _ pm bare j =>
    have last : delimiter t ∧ front t ≠ 47#u8 := by
      rcases stop with endAt|closePar
      · exact endAt.stop
      · unfold delimiter; rw [closePar]; decide
    have ss : s.val = c :: (b ++ t) := input
    obtain ⟨r,ok,vr⟩ := bare.scalar_ok last.1 last.2 (dropped ss)
    refine ⟨r,?_,vr⟩
    have prod := j.properties.1
    rcases pm with rfl|rfl <;> simp [canonical.shift,first ss,rest ss,ok,prod] <;>
      split <;> first | contradiction | simp

theorem Bare.prefixed (h : Bare true n b) {more : Bytes} {v : Side}
    (stop : ∀ t : Bytes, Boundary t → delimiter (more ++ t) ∧ front (more ++ t) ≠ 47#u8)
    (read : ∀ {t : Bytes} {s : Buffer}, Boundary t → s.val = more ++ t →
      ∃ r, coefficient n s = .ok (.Ok (v,r)) ∧ r.val = t) :
    Operand (b ++ more) v := by
  obtain ⟨c,cs,eq,lo,hi⟩ := h.lead
  refine ⟨⟨c,cs ++ more,by rw [eq]; rfl,?_⟩,?_⟩
  · intro e; subst c; change 61 ≤ 57 at hi; omega
  intro t s endAt input
  rw [List.append_assoc] at input
  obtain ⟨u,ok,vu⟩ := h.scalar_ok (stop t endAt).1 (stop t endAt).2 input
  have ss : s.val = c :: (cs ++ (more ++ t)) := by rw [input,eq]; rfl
  obtain ⟨r,hc,vr⟩ := read endAt vu
  refine ⟨r,?_,vr⟩
  simp [operand,first ss,ok,hc]
  split
  · change 45 ≤ 40 at lo; omega
  · change 120 ≤ 57 at hi; omega
  · rfl

theorem from_x {b : Bytes} {z : Side}
    (read : ∀ {t : Bytes} {s : Buffer}, Boundary t → s.val = b ++ t →
      ∃ r, leading_x s = .ok (.Ok (z,r)) ∧ r.val = t) :
    Operand (120#u8 :: b) z := by
  refine ⟨⟨_,_,rfl,by decide⟩,?_⟩
  intro t s endAt input
  have ss : s.val = 120#u8 :: (b ++ t) := input
  obtain ⟨r,hr,vr⟩ := read endAt (dropped ss)
  refine ⟨r,?_,vr⟩
  simp [operand,first ss]; split <;> first | contradiction | simp [rest ss,hr]

#print axioms Shifted.length
#print axioms Written.length
#print axioms Shifted.read
#print axioms Bare.prefixed
#print axioms from_x
end TeacherKit.Accept

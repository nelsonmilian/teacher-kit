import Numeral

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

theorem numeral_operand {q : Rat} (hq : Small q) {t final : Bytes} {s : Buffer} {v : Side}
    (last : delimiter t) (ns : front t ≠ 47#u8) (input : s.val = numeral q ++ t)
    (read : ∀ u : Buffer, u.val = t →
      ∃ r : Buffer, coefficient (fields q hq) u = .ok (.Ok (v,r)) ∧ r.val = final) :
    ∃ r : Buffer, operand s = .ok (.Ok (v,r)) ∧ r.val = final := by
  obtain ⟨u,ok,vu⟩ := scalar_ok hq true (fun _ => rfl) last ns input
  obtain ⟨c,cs,eq,lo,hi⟩ := lead q
  have h : s.val = c :: (cs ++ t) := by rw [input,eq]; rfl
  obtain ⟨r,hc,vr⟩ := read u vu
  refine ⟨r,?_,vr⟩
  simp [operand,first h,ok,hc,core.result.Result.Insts.CoreOpsTry.branch]
  split
  · change 45 ≤ 40 at lo; omega
  · change 120 ≤ 57 at hi; omega
  · rfl

theorem numeral_begins (q : ℚ) (more : Bytes) : Begins (numeral q ++ more) := by
  obtain ⟨c,cs,eq,_,hi⟩ := lead q
  refine ⟨c,cs ++ more, by rw [eq];rfl,?_⟩
  intro h; subst c; change 61 ≤ 57 at hi; omega

theorem alone {q : ℚ} (hq : Small q) : Operand (numeral q) (.Number (fields q hq)) := by
  refine ⟨by simpa using numeral_begins q [],?_⟩
  intro t s b h
  apply numeral_operand hq b.stop.1 b.stop.2 h
  intro u vu
  refine ⟨u,?_,vu⟩
  rcases b with b|b|b|b <;> simp [coefficient,peek vu,b] <;> rfl

theorem prefixed {q : ℚ} (hq : Small q) {more : Bytes} {v : Side}
    (stop : ∀ t : Bytes, delimiter (more ++ t) ∧ front (more ++ t) ≠ 47#u8)
    (read : ∀ {t : Bytes} {s : Buffer}, Boundary t → s.val = more ++ t →
      ∃ r : Buffer, coefficient (fields q hq) s = .ok (.Ok (v,r)) ∧ r.val = t) :
    Operand (numeral q ++ more) v := by
  refine ⟨numeral_begins _ _,?_⟩
  intro t s b h
  rw [List.append_assoc] at h
  exact numeral_operand hq (stop t).1 (stop t).2 h (fun _ v => read b v)

def plusMinus (sub : Bool) : U8 := if sub then 45#u8 else 43#u8

theorem shift_ok {q : ℚ} (hq : Small q) (sub : Bool) (v w : Side)
    (set : school.canonical.join v (plusMinus sub) (.Number (fields q hq)) = .ok (.Ok w))
    {t : Bytes} {s : Buffer} (last : delimiter t) (ns : front t ≠ 47#u8)
    (input : s.val = plusMinus sub :: (numeral q ++ t)) :
    ∃ r : Buffer, shift v s = .ok (.Ok (w,r)) ∧ r.val = t := by
  obtain ⟨r,parse,vr⟩ := scalar_ok hq true (fun _ => rfl) last ns (dropped input)
  refine ⟨r,?_,vr⟩
  cases sub <;> simp [plusMinus] at input set <;>
    simp [shift,first input,rest input,parse,set,core.result.Result.Insts.CoreOpsTry.branch] <;>
      split <;> first | contradiction | simp

#print axioms alone
#print axioms prefixed
#print axioms shift_ok
end TeacherKit.Wire

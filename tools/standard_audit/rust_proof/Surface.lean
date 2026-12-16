import Chain

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school school.canonical school.decimal

def Boundary (t : Bytes) : Prop :=
  front t = 0#u8 ∨ front t = 60#u8 ∨ front t = 61#u8 ∨ front t = 62#u8

theorem Boundary.stop {t : Bytes} (b : Boundary t) : delimiter t ∧ front t ≠ 47#u8 := by
  rcases b with h|h|h|h <;> unfold delimiter <;> rw [h] <;> decide

def Begins (t : Bytes) : Prop := ∃ c cs, t = c :: cs ∧ c ≠ 61#u8

/-- A top-level operand ends just before a comparison or the end of input.
    Nested operands use the separate suffix-preserving Reads predicate. -/
structure Operand (text : Bytes) (out : Side) : Prop where
  start : Begins text
  read : ∀ {t : Bytes} {s : Buffer}, Boundary t → s.val = text ++ t →
    ∃ rem : Buffer, operand s = .ok (.Ok (out,rem)) ∧ rem.val = t

theorem grouped {text : Bytes} {v : Side} (h : Reads 2#u8 text v)
    (start : ∃ cs, text = 40#u8 :: cs) : Operand text v := by
  obtain ⟨cs,hcs⟩ := start
  refine ⟨⟨_,_,hcs,by decide⟩,?_⟩
  intro t s _ inp
  obtain ⟨rem,r,vr⟩ := h _ _ inp
  have begin : s.val = 40#u8 :: (cs ++ t) := by rw [inp,hcs]; rfl
  exact ⟨rem,by simp [operand, first begin, r]; rfl,vr⟩

theorem grouped_number {q : ℚ} (h : Small q) : Operand (number q) (.Number (fields q h)) :=
  grouped (read_number h _) ⟨_,rfl⟩

theorem group_open (a : Stage) (x : Bytes) : ∃ cs, a.spell x = 40#u8 :: cs := by
  unfold Stage.spell
  split <;> exact ⟨_,rfl⟩

theorem end_shift {s : Buffer} {t : Bytes} (v : Side) (b : Boundary t) (h : s.val = t) :
    shift v s = .ok (.Ok (v,s)) := by
  rcases b with u|u|u|u <;> simp [shift,peek h,u] <;> split <;> (first | contradiction | simp)

theorem grouped_script (p : Script) : Operand p.text (.Variable p.chain) := by
  cases p with
  | one a => exact grouped (read_script _) (group_open _ _)
  | two a b => exact grouped (read_script _) (group_open _ _)
  | x =>
    refine ⟨⟨120#u8,[],rfl,by decide⟩,?_⟩
    intro t s b h
    have v : s.val = 120#u8 :: t := h
    refine ⟨_,?_, dropped v⟩
    have ne : (front t).val ≠ 47 := fun h => b.stop.2 (UScalar.eq_of_val_eq h)
    simp [operand,first v]
    split <;> (first | contradiction | simp [rest v, leading_x, peek (dropped v), end_shift _ b (dropped v), Script.chain, ne])

#print axioms grouped_number
#print axioms grouped_script
end TeacherKit.Wire

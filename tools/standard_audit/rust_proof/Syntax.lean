import Literal

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

/-- Parse one operand. The Rust reader must leave the exact suffix in place. -/
def Reads (fuel : U8) (text : Bytes) (out : Side) : Prop :=
  ∀ (t : Bytes) (s : Buffer), s.val = text ++ t →
    ∃ rem : Buffer, side s fuel = .ok (.Ok (out,rem)) ∧ rem.val = t

def Starts (text : Bytes) : Prop :=
  ∃ c t, text = c :: t ∧ (c = 40#u8 ∨ c = 120#u8)

theorem read_x (fuel : U8) : Reads fuel [120#u8] (.Variable .X) := by
  intro t s h
  have v : s.val = 120#u8 :: t := h
  refine ⟨s.drop 1#usize, ?_, dropped v⟩
  rw [side.eq_def]
  simp [first v, rest v]

theorem read_number {q : Rat} (h : Small q) (fuel : U8) :
    Reads fuel (number q) (.Number (fields q h)) := by
  intro t s input
  have v : s.val = 40#u8 :: (body q ++ t) := input
  obtain ⟨c,_,hc,_,_,_,low,high⟩ := signed q t _ (dropped v)
  obtain ⟨rem,parse,hr⟩ := literal_ok h (dropped v)
  refine ⟨rem, ?_, hr⟩
  rw [side.eq_def]
  simp [first v, eaten v, hc, parse, core.result.Result.Insts.CoreOpsTry.branch]
  split
  · change 45 ≤ 40 at low; omega
  · change 120 ≤ 57 at high; omega
  · simp

def wrap (l : Bytes) (op : U8) (r : Bytes) : Bytes :=
  40#u8 :: (l ++ op :: (r ++ [41#u8]))

theorem read_wrap {fuel sub : U8} (nz : fuel ≠ 0#u8)
    (cut : fuel - 1#u8 = Result.ok sub)
    {l r : Bytes} {op : U8} {lo ro out : Side}
    (start : Starts l) (lhs : Reads sub l lo) (rhs : Reads sub r ro)
    (combine : school.canonical.join lo op ro = .ok (.Ok out)) :
    Reads fuel (wrap l op r) out := by
  intro t s input
  have v : s.val = 40#u8 :: (l ++ op :: (r ++ 41#u8 :: t)) := by
    simpa [wrap] using input
  obtain ⟨mid,hl,vl⟩ := lhs _ _ (dropped v)
  obtain ⟨last,hr,vr⟩ := rhs _ _ (dropped vl)
  obtain ⟨c,cs,eq,hc⟩ := start
  have firstOp : (s.drop 1#usize).val = c :: (cs ++ op :: (r ++ 41#u8 :: t)) := by
    rw [dropped v, eq]; rfl
  refine ⟨last.drop 1#usize, ?_, dropped vr⟩
  rw [side.eq_def]
  rcases hc with rfl|rfl <;>
    simp [first v, eaten v, first firstOp, nz, cut, hl, vl, first vl, rest vl, hr, combine,
      eaten vr, core.result.Result.Insts.CoreOpsTry.branch] <;> split <;> (first | contradiction | simp)

#print axioms read_x
#print axioms read_number
#print axioms read_wrap
end TeacherKit.Wire

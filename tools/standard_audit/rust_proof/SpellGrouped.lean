import SpellNumber
import ReadGrouped
import Surface

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

def depth : Side → Nat
  | .Variable (.One _) => 1
  | .Variable (.Two _ _) => 2
  | _ => 0

def width : Side → Nat
  | .Number _ => 82
  | .Variable c => 1 + 85 * depth (.Variable c)

theorem Joined.properties (h : Joined l op r z) :
    canonical.join l op r = .ok (.Ok z) ∧
    depth z = max (depth l) (depth r) + 1 ∧ width z = width l + width r + 3 := by
  cases h <;> rename_i app <;> cases app <;> exact ⟨rfl,rfl,rfl⟩

theorem Grouped.length (h : Grouped z b) : b.length ≤ width z := by
  induction h with
  | x => exact Nat.le_refl _
  | number n =>
    have v := n.length.2
    simp [width]; omega
  | binary _ _ j l r =>
    rw [j.properties.2.2]
    simp [wrap]; omega

theorem Grouped.start (h : Grouped z b) : Starts b := by
  cases h
  · exact ⟨_,_,rfl,.inr rfl⟩
  all_goals exact ⟨_,_,rfl,.inl rfl⟩

theorem Grouped.read (h : Grouped z b) {fuel : U8} (enough : depth z ≤ fuel.val) :
    Reads fuel b z := by
  induction h generalizing fuel with
  | x => exact read_x fuel
  | @number n valid =>
    intro t s input
    have v : s.val = 40#u8 :: (fraction n ++ 41#u8 :: t) := by simpa using input
    obtain ⟨c,cs,eq,lo,hi⟩ := initial n
    have prefixBytes : (s.drop 1#usize).val =
        c :: (cs ++ 47#u8 :: (decimalText n.denominator.val ++ 41#u8 :: t)) := by
      simp [dropped v,fraction,eq]
    obtain ⟨rem,ok,hr⟩ := valid.literal_ok (dropped v)
    refine ⟨rem,?_,hr⟩
    rw [side.eq_def]
    simp [first v,eaten v,first prefixBytes,ok,core.result.Result.Insts.CoreOpsTry.branch]
    split
    · change 45 ≤ 40 at lo; omega
    · change 120 ≤ 57 at hi; omega
    · simp
  | binary left _ j l r =>
    rw [j.properties.2.1] at enough
    obtain ⟨sub,cut,hsub⟩ := fuel_pred (fuel := fuel) (by omega)
    have nz : fuel ≠ 0#u8 := by intro e; rw [e] at enough; simp at enough
    exact read_wrap nz cut left.start (l (fuel := sub) (by omega)) (r (by omega)) j.properties.1

theorem Grouped.operand (h : Grouped z b) : Operand b z := by
  have read : Reads 2#u8 b z := h.read (by
    cases z with
    | Number _ => exact Nat.zero_le _
    | Variable c => cases c <;> exact Nat.le_of_ble_eq_true rfl)
  cases h
  · exact grouped_script .x
  all_goals exact grouped read ⟨_,rfl⟩

#print axioms Joined.properties
#print axioms Grouped.length
#print axioms Grouped.read
#print axioms Grouped.operand
end TeacherKit.Accept

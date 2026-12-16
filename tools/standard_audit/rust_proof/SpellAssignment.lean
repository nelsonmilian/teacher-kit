import SpellOperand
import ReadAssignment

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical

/-- All spelled statements fit within the Rust length guard. -/
theorem Assigned.length (h : Assigned p b) : b.length ≤ 344 := by
  have len (op : Sign) : (comparator op).length ≤ 2 := by cases op <;> decide
  cases h <;> rename_i op l r <;> simp only [List.length_append] <;>
    exact Nat.add_le_add l.length (Nat.add_le_add (len op) r.length)

theorem parse_iff (s : Buffer) (p : Parsed) :
    canonical.parse s = .ok (.Ok p) ↔ Assigned p s.val := by
  refine ⟨accepted,?_⟩
  intro h
  have size : ¬512 < s.val.length := Nat.not_lt.mpr (h.length.trans (by decide))
  generalize bytes : s.val = b at h
  cases h <;> rename_i l r <;>
    obtain ⟨mid,rest,last,a,op,c,done⟩ := operands l.operand r.operand _ bytes <;>
    simp [canonical.parse,size,a,op,c,done,core.result.Result.Insts.CoreOpsTry.branch]

theorem reject_iff (s : Buffer) :
    canonical.parse s = .ok (.Err ()) ↔ ¬∃ p, Assigned p s.val := by
  constructor
  · rintro miss ⟨p,h⟩
    have ok := (parse_iff s p).mpr h
    rw [miss] at ok
    cases Result.ok_injective ok
  · intro h
    rcases parse_total s with miss | ⟨p,_,src⟩
    · exact miss
    · exact (h ⟨p,src⟩).elim

theorem unique {s : Buffer} {p q : Parsed} (a : Assigned p s.val) (b : Assigned q s.val) :
    p = q := by
  have same := ((parse_iff s p).mpr a).symm.trans ((parse_iff s q).mpr b)
  cases Result.ok_injective same
  rfl

#print axioms Assigned.length
#print axioms parse_iff
#print axioms reject_iff
#print axioms unique
end TeacherKit.Accept

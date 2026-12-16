import PowerText

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

def text (v : U8) (d : Degree) (neg : Bool) (n : U32) (right : Bool) : Bytes :=
  if right then target neg n ++ 61#u8 :: powerText v d
  else powerText v d ++ 61#u8 :: target neg n

theorem text_length (v : U8) (d : Degree) (neg : Bool) (n : U32) (right : Bool) :
    (text v d neg n right).length ≤ 15 := by
  have cap : n.val < 4294967296 := n.hBounds
  have len := decimal_length n.val 10 (by omega) (by decide)
  cases right <;> cases neg <;> simp [text,powerText,target,decimalText] <;> omega

def input (v : U8) (d : Degree) (neg : Bool) (n : U32) (right : Bool) : Buffer :=
  Slice.from (text v d neg n right) (Nat.le_trans (text_length v d neg n right) (by scalar_tac))

theorem parse_complete {v : U8} (hv : Letter v) (d : Degree) (neg : Bool) (n : U32) (right : Bool)
    {s : Buffer} (h : s.val = text v d neg n right) :
    inverse.parse s = .ok (.Ok ⟨v,d,neg,n,right⟩) := by
  have lim : s.val.length ≤ 128 := by rw [h]; exact Nat.le_trans (text_length ..) (by decide)
  cases right with
  | false =>
    have h1 : s.val = powerText v d ++ (61#u8 :: target neg n) := h
    have firstv : head s = .ok v := by
      unfold powerText at h1
      rw [List.cons_append] at h1
      exact first h1
    obtain ⟨mid,hp,vm⟩ := power_ok hv d h1
    have hr : (mid.drop 1#usize).val = target neg n ++ [] := by simpa using dropped vm
    obtain ⟨last,hn,vl⟩ := integer_ok neg n (by decide) hr
    simp [inverse.parse, Nat.not_lt.mpr lim, firstv, letter_true hv, hp, eaten vm, hn, vl,
      core.result.Result.Insts.CoreOpsTry.branch]
  | true =>
    have h1 : s.val = target neg n ++ (61#u8 :: powerText v d) := h
    obtain ⟨c,_,hc,lc,_⟩ := integer_start neg n h1
    have eq : delimiter (61#u8 :: powerText v d) := Or.inr (by change 57 < 61; decide)
    obtain ⟨mid,hn,vm⟩ := integer_ok neg n eq h1
    have hr : (mid.drop 1#usize).val = powerText v d ++ [] := by simpa using dropped vm
    obtain ⟨last,hp,vl⟩ := power_ok hv d hr
    simp [inverse.parse, Nat.not_lt.mpr lim, hc, lc, hn, eaten vm, hp, vl,
      core.result.Result.Insts.CoreOpsTry.branch]

/-- MA.8.AR.2.3, from the bytes of either written order to every real
    solution, preserving the variable, power, sign, target and placement. -/
theorem grade_eight_roots {v : U8} (hv : Letter v) (d : Degree) (neg : Bool) (n : U32)
    (right : Bool) (valid : d = .Square → neg = false) :
    ∃ (p : Equation) (set : Roots),
      inverse.parse (input v d neg n right) = .ok (.Ok p) ∧ p = ⟨v,d,neg,n,right⟩ ∧
      inverse.solve (input v d neg n right) = .ok (.Ok (p,some set)) ∧
      appropriate d neg n.val set ∧
      ∀ x : ℝ, (if right then signed neg n.val = x ^ degree d else x ^ degree d = signed neg n.val)
        ↔ contains x set := by
  obtain ⟨set,ok,form,solutions⟩ := real_solutions d neg n valid
  have hp := parse_complete hv d neg n right (s := input v d neg n right) (by simp [input])
  refine ⟨_,set,hp,rfl,?_,form,?_⟩
  · simp [inverse.solve,hp, Equation.roots,ok,core.result.Result.Insts.CoreOpsTry.branch]
  intro x
  cases right
  · exact solutions x
  · exact eq_comm.trans (solutions x)

theorem negative_square {v : U8} (hv : Letter v) (n : U32) (pos : 0 < n.val) (right : Bool) :
    inverse.solve (input v .Square true n right) =
      .ok (.Ok (⟨v,.Square,true,n,right⟩,none)) := by
  have hp := parse_complete hv .Square true n right (s := input v .Square true n right) (by simp [input])
  simp [inverse.solve,hp,Equation.roots,invalid n pos,core.result.Result.Insts.CoreOpsTry.branch]

#print axioms text_length
#print axioms parse_complete
#print axioms grade_eight_roots
#print axioms negative_square
end TeacherKit.Powers

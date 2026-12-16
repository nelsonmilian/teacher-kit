import ReadRoot
import PowerInput

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

/-- The original bytes contain exactly the recovered letter, exponent,
    signed target, and order of the two sides. -/
def Written (s : Buffer) (p : Equation) : Prop :=
  Letter p.variable ∧ s.val = text p.variable p.degree p.negative p.magnitude p.variable_on_right

/-- Arbitrary input, including empty, malformed, overflow and trailing data.
    An ordinary error excludes a panic or a divergent partial fixpoint. -/
theorem parse_total (s : Buffer) :
    inverse.parse s = .ok (.Err ()) ∨
    ∃ p, inverse.parse s = .ok (.Ok p) ∧ Written s p := by
  by_cases large : 128 < s.val.length
  · left; simp [inverse.parse,large]
  have peekHead := peek (s := s) rfl
  by_cases firstLetter : Letter (front s.val)
  · have ok := letter_true firstLetter
    rcases read_power s with bad | ⟨v,d,a,left,hv,vs⟩
    · left
      simp [inverse.parse,large,peekHead,ok,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    rcases consume a 61#u8 (by decide) with bad | ⟨b,eq,va⟩
    · left
      simp [inverse.parse,large,peekHead,ok,left,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    rcases read_integer b with bad | ⟨neg,n,c,right,vb⟩
    · left
      simp [inverse.parse,large,peekHead,ok,left,eq,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    by_cases done : c.val = []
    · have bytes : s.val = text v d neg n false := by simp [vs,va,vb,done,text]
      exact .inr ⟨_,parse_complete hv d neg n false bytes,hv,bytes⟩
    · left; simp [inverse.parse,large,peekHead,ok,left,eq,right,done,core.result.Result.Insts.CoreOpsTry.branch]
  · have no := not_letter firstLetter
    rcases read_integer s with bad | ⟨neg,n,a,left,vs⟩
    · left
      simp [inverse.parse,large,peekHead,no,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    rcases consume a 61#u8 (by decide) with bad | ⟨b,eq,va⟩
    · left
      simp [inverse.parse,large,peekHead,no,left,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    rcases read_power b with bad | ⟨v,d,c,right,hv,vb⟩
    · left
      simp [inverse.parse,large,peekHead,no,left,eq,bad,core.result.Result.Insts.CoreOpsTry.branch,
        core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
    by_cases done : c.val = []
    · have bytes : s.val = text v d neg n true := by simp [vs,va,vb,done,text]
      exact .inr ⟨_,parse_complete hv d neg n true bytes,hv,bytes⟩
    · left; simp [inverse.parse,large,peekHead,no,left,eq,right,done,core.result.Result.Insts.CoreOpsTry.branch]

theorem parse_iff (s : Buffer) (p : Equation) : inverse.parse s = .ok (.Ok p) ↔ Written s p := by
  constructor
  · intro result
    rcases parse_total s with miss | ⟨v,read,src⟩
    · rw [result] at miss
      cases Result.ok_injective miss
    · rw [result] at read
      cases Result.ok_injective read
      exact src
  · intro src
    exact parse_complete src.1 _ _ _ _ src.2

theorem reject_iff (s : Buffer) :
    inverse.parse s = .ok (.Err ()) ↔ ¬∃ p, Written s p := by
  constructor
  · rintro miss ⟨p,h⟩
    have ok := (parse_iff s p).mpr h
    rw [miss] at ok
    cases Result.ok_injective ok
  · intro h
    rcases parse_total s with miss | ⟨p,_,src⟩
    · exact miss
    · exact (h ⟨p,src⟩).elim

/-- A recognized negative, nonzero square target is outside the lesson.
    The sign on -0 is retained in the syntax and has no effect on the set. -/
def Correct (p : Equation) : Option Roots → Prop
  | none => p.degree = .Square ∧ p.negative = true ∧ 0 < p.magnitude.val
  | some set =>
    appropriate p.degree p.negative p.magnitude.val set ∧
    ∀ x : ℝ, (if p.variable_on_right then signed p.negative p.magnitude.val = x ^ degree p.degree
      else x ^ degree p.degree = signed p.negative p.magnitude.val) ↔ contains x set

theorem roots_total (p : Equation) : ∃ out, p.roots = .ok out ∧ Correct p out := by
  rcases p with ⟨v,d,neg,n,right⟩
  by_cases empty : n.val = 0
  · have hn : n = 0#u32 := UScalar.eq_of_val_eq empty
    subst n
    refine ⟨some .Zero,zero d neg,?_,?_⟩
    · simp [appropriate]
    · intro x
      cases d <;> cases right <;> simp [degree, signed, contains]
      all_goals rw [eq_comm]; simp
  by_cases valid : d = .Square → neg = false
  · obtain ⟨set,output,form,exactResult⟩ := real_solutions d neg n valid
    refine ⟨some set,output,form,fun x => ?_⟩
    cases right
    · exact exactResult x
    · exact eq_comm.trans (exactResult x)
  simp at valid
  obtain ⟨rfl,rfl⟩ := valid
  have pos := Nat.pos_of_ne_zero empty
  exact ⟨none,invalid n pos,rfl,rfl,pos⟩

/-- No well-formedness assumptions. For every slice the translated solver
    finishes with either a genuine grammar miss or the actual equation and
    its domain verdict or complete exact answer. -/
theorem solve_total (s : Buffer) :
    (inverse.solve s = .ok (.Err ()) ∧ ¬∃ p, Written s p) ∨
    ∃ p out, inverse.solve s = .ok (.Ok (p,out)) ∧ Written s p ∧ Correct p out := by
  rcases parse_total s with bad | ⟨p,parse,src⟩
  · refine .inl ⟨?_,(reject_iff s).mp bad⟩
    simp [inverse.solve,bad,core.result.Result.Insts.CoreOpsTry.branch,
      core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
  obtain ⟨out,ok,correct⟩ := roots_total p
  exact .inr ⟨p,out,by simp [inverse.solve,parse,ok,core.result.Result.Insts.CoreOpsTry.branch],src,correct⟩

#print axioms roots_total
#print axioms solve_total
#print axioms parse_total
#print axioms parse_iff
#print axioms reject_iff
end TeacherKit.Powers

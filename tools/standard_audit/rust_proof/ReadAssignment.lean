import ReadOperand
import Statement

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

theorem read_comparison (s : Buffer) :
    canonical.compare s = .ok (.Err ()) ∨
    ∃ op rem, canonical.compare s = .ok (.Ok (op,rem)) ∧ s.val = comparator op ++ rem.val := by
  have top := peek (s := s) rfl
  by_cases eq : front s.val = 61#u8
  · have ss := split_byte eq (by decide)
    refine .inr ⟨.Eq,s.drop 1#usize,?_,ss⟩
    simp [canonical.compare,top,eq]; split <;> first | contradiction | simp [rest ss]
  generalize ht : s.drop 1#usize = t
  have next := peek (s := t) rfl
  by_cases lt : front s.val = 60#u8
  · have ss := split_byte lt (by decide)
    rw [ht] at ss
    by_cases also : front t.val = 61#u8
    · have st := split_byte also (by decide)
      refine .inr ⟨.Le,t.drop 1#usize,?_,by rw [st] at ss; exact ss⟩
      simp [canonical.compare,top,lt]
      split <;> first | contradiction | simp [rest ss,ht,next,also,rest st]
    · refine .inr ⟨.Lt,t,?_,ss⟩
      simp [canonical.compare,top,lt]
      split <;> first | contradiction | simp [rest ss,ht,next,also]
  by_cases gt : front s.val = 62#u8
  · have ss := split_byte gt (by decide)
    rw [ht] at ss
    by_cases also : front t.val = 61#u8
    · have st := split_byte also (by decide)
      refine .inr ⟨.Ge,t.drop 1#usize,?_,by rw [st] at ss; exact ss⟩
      simp [canonical.compare,top,gt]
      split <;> first | contradiction | simp [rest ss,ht,next,also,rest st]
    · refine .inr ⟨.Gt,t,?_,ss⟩
      simp [canonical.compare,top,gt]
      split <;> first | contradiction | simp [rest ss,ht,next,also]
  left; simp [canonical.compare,top]; split <;> first | contradiction | rfl

/-- The assignment records which side contains x. A comparison of two
    constants is deliberately outside this grammar. -/
inductive Assigned : Parsed → Bytes → Prop
  | left : Written (.Variable l) a → Written (.Number c) b →
      Assigned (.Single ⟨l,false,op,c⟩) (a ++ (comparator op ++ b))
  | right : Written (.Number c) a → Written (.Variable r) b →
      Assigned (.Single ⟨r,true,op,c⟩) (a ++ (comparator op ++ b))
  | both : Written (.Variable l) a → Written (.Variable r) b →
      Assigned (.Both l op r) (a ++ (comparator op ++ b))

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

/-- For every slice, the translated parser returns an ordinary miss or
    recovers an assignment whose spelling accounts for every input byte. -/
theorem parse_total (s : Buffer) :
    canonical.parse s = .ok (.Err ()) ∨
    ∃ p, canonical.parse s = .ok (.Ok p) ∧ Assigned p s.val := by
  by_cases large : 512 < s.val.length
  · left; simp [canonical.parse,large]
  rcases read_operand s with bad | ⟨l,t,a,firstOK,left,sa⟩
  · left; simp [canonical.parse,large,bad]
  rcases read_comparison t with bad | ⟨op,u,cmp,st⟩
  · left; simp [canonical.parse,large,firstOK,bad]
  rcases read_operand u with bad | ⟨r,v,b,lastOK,right,sb⟩
  · left; simp [canonical.parse,large,firstOK,cmp,bad]
  by_cases done : v.val = []
  · have bytes : s.val = a ++ (comparator op ++ b) := by simp [sa,st,sb,done]
    cases l <;> cases r <;> simp [canonical.parse,large,firstOK,cmp,lastOK,done] <;>
      rw [bytes] <;> constructor <;> assumption
  · left; simp [canonical.parse,large,firstOK,cmp,lastOK,done]

theorem accepted {s : Buffer} {p : Parsed} (ok : canonical.parse s = .ok (.Ok p)) :
    Assigned p s.val := by
  rcases parse_total s with bad | ⟨q,r,h⟩
  · rw [ok] at bad; cases Result.ok_injective bad
  · rw [ok] at r; cases Result.ok_injective r; exact h

#print axioms read_comparison
#print axioms parse_total
#print axioms accepted
end TeacherKit.Accept

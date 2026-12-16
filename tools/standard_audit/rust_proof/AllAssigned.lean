import ExpandRead
import Dispatch
import SpellAssignment

namespace TeacherKit.Accept
open Linear Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.lesson
open TeacherKit.Balance (Pair all_rows)
open TeacherKit.Dispatch (Delivered)

/-- Read the actual problem back as a mathematical expression. The ordered
    operations, literal values and comparison come from the recovered bytes. -/
def pair (l : Chain) (op : Sign) (r : Chain) (h : ParsedOK (.Both l op r)) : Pair :=
  ⟨script l h.1,op,script r h.2⟩

def source : (p : Parsed) → ParsedOK p → Source ℚ
  | .Single p,h => (statement p h).source
  | .Both l op r,h => (pair l op r h).source

def Resolved (s : Buffer) (src : Source ℚ) : Prop :=
  (src.row = none ∧ school.assignment.solve rational s = .ok (.Err ())) ∨
  ∀ simplify, ∃ out, Delivered s src simplify out

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

theorem single_read {s : Buffer} {raw : Problem} (h : ParsedOK (.Single raw))
    (read : canonical.parse s = .ok (.Ok (.Single raw))) :
    Resolved s (statement raw h).source := by
  let p := statement raw h
  by_cases ok : p.script.valid
  · obtain ⟨history,comp,correct⟩ := compact_body p.script ok
    obtain ⟨out,result,checked⟩ := checked_lesson p correct
    have prep := (prepare_read raw h).trans (prepare_exact p ok)
    have v : Verified s p.source out :=
      ⟨raw,p.prepared,p.row,read,prep,p.norm ok,row_exact p,result,exact_of_lesson (p.norm ok) checked,
        history,comp,checked⟩
    exact .inr (fun simp => ⟨out,Dispatch.single v simp⟩)
  · left
    change p.source.row = none ∧ _
    constructor
    · cases e : p.right <;> simp [Statement.source,e,Source.row,Expr.normalize,invalid_expr p.script ok]
    · apply Dispatch.refused read
      rw [prepare_read raw h]
      change lesson.Problem.prepare rational p.expected = _
      simp [lesson.Problem.prepare,Statement.expected,invalid_expand p.script ok]

theorem pair_read {s : Buffer} {l r : Chain} {op : Sign} (h : ParsedOK (.Both l op r))
    (read : canonical.parse s = .ok (.Ok (.Both l op r))) :
    Resolved s (pair l op r h).source := by
  let p := pair l op r h
  have el : lesson.Chain.expand rational l = lesson.Chain.expand rational p.left.chain :=
    expand_read l h.1
  have er : lesson.Chain.expand rational r = lesson.Chain.expand rational p.right.chain :=
    expand_read r h.2
  by_cases hl : p.left.valid
  · have le := el.trans (expand_exact p.left hl)
    by_cases hr : p.right.valid
    · have re := er.trans (expand_exact p.right hr)
      have norm : p.source.row = some p.row := by
        simp [Pair.source,Pair.row,Source.row,p.left.norm hl,p.right.norm hr]
      obtain ⟨il,cl,_⟩ := compact_body p.left hl
      obtain ⟨ir,cr,_⟩ := compact_body p.right hr
      right; intro simplify
      obtain ⟨c,out,hc,step,result,trace,exactResult⟩ := all_rows norm simplify
      refine ⟨out,Dispatch.both ?_⟩
      refine ⟨_,_,_,_,_,_,_,_,_,_,_,read,le,re,cl,cr,norm,rfl,rfl,rfl,hc,step,?_,trace,exactResult⟩
      simpa [Elimination.compute,Pair.row,coeff,p,pair] using result
    · left
      change p.source.row = none ∧ _
      exact ⟨by simp [Pair.source,Source.row,p.left.norm hl,invalid_expr p.right hr],
        by simp [school.assignment.solve,read,le,er.trans (invalid_expand p.right hr)]⟩
  · left
    change p.source.row = none ∧ _
    exact ⟨by simp [Pair.source,Source.row,invalid_expr p.left hl],
      by simp [school.assignment.solve,read,el.trans (invalid_expand p.left hl)]⟩

theorem parsed_solved {s : Buffer} {p : Parsed} (read : canonical.parse s = .ok (.Ok p)) :
    Resolved s (source p (accepted read).safe) := by
  cases p with
  | Single raw => exact single_read _ read
  | Both l op r => exact pair_read _ read

/-- Arbitrary slices, including malformed inputs. A grammar miss delegates
    to the caller. Recognized problems either fail as undefined or receive
    an exact answer and a checked teaching route for their written source. -/
theorem solve_total (s : Buffer) :
    ((¬∃ p, Assigned p s.val) ∧ school.assignment.solve rational s = .ok (.Ok none)) ∨
    ∃ p, canonical.parse s = .ok (.Ok p) ∧
      ∃ h : Assigned p s.val, Resolved s (source p h.safe) := by
  rcases parse_total s with bad | ⟨p,ok,h⟩
  · exact .inl ⟨(reject_iff s).mp bad,Dispatch.fallback bad⟩
  · exact .inr ⟨p,ok,h,parsed_solved ok⟩

/-- A caller may try another reader exactly when the original bytes lie
    outside the grammar. Failure of a recognized computation is distinct. -/
theorem fallback_iff (s : Buffer) :
    school.assignment.solve rational s = .ok (.Ok none) ↔ ¬∃ p, Assigned p s.val := by
  refine ⟨?_,fun miss => Dispatch.fallback ((reject_iff s).mpr miss)⟩
  rintro miss ⟨p,h⟩
  rcases parsed_solved ((parse_iff s p).mpr h) with ⟨_,bad⟩ | good
  · rw [miss] at bad; cases Result.ok_injective bad
  · obtain ⟨_,_,_,ok,_⟩ := good false
    rw [miss] at ok; cases Result.ok_injective ok

theorem refused_iff {s : Buffer} {p : Parsed} (h : Assigned p s.val) :
    school.assignment.solve rational s = .ok (.Err ()) ↔ (source p h.safe).row = none := by
  rcases parsed_solved ((parse_iff s p).mpr h) with ⟨empty,bad⟩ | good
  · exact ⟨fun _ => empty,fun _ => bad⟩
  obtain ⟨out,w,_,ok,_,norm,_⟩ := good false
  constructor
  · intro fail
    rw [fail] at ok
    cases Result.ok_injective ok
  · intro empty
    rw [empty] at norm
    contradiction

theorem taught {s : Buffer} {p : Parsed} (h : Assigned p s.val)
    (valid : (source p h.safe).row ≠ none) (simplify : Bool) :
    ∃ out, Delivered s (source p h.safe) simplify out := by
  rcases parsed_solved ((parse_iff s p).mpr h) with ⟨empty,_⟩ | good
  · exact (valid empty).elim
  · exact good simplify

#print axioms fallback_iff
#print axioms refused_iff
#print axioms taught
#print axioms single_read
#print axioms pair_read
#print axioms parsed_solved
#print axioms solve_total
end TeacherKit.Accept

import Rows
import Resources

namespace TeacherKit.Balance
open Linear Aeneas Aeneas.Std school school.canonical school.lesson TeacherKit.Wire school.decimal
open TeacherKit.Reflected (rel)

structure Pair where
  left : Script
  op : Sign
  right : Script

def Pair.text (p : Pair) := p.left.text ++ (comparator p.op ++ p.right.text)

theorem Pair.length (p : Pair) : p.text.length ≤ 344 := by
  have hl := p.left.length
  have hr := p.right.length
  have hc : (comparator p.op).length ≤ 2 := by cases p.op <;> decide
  simp only [text,List.length_append]; omega

def Pair.input (p : Pair) : Buffer :=
  Slice.from p.text (Nat.le_trans p.length (by scalar_tac))

theorem parsed (p : Pair) :
    canonical.parse p.input = .ok (.Ok (.Both p.left.chain p.op p.right.chain)) := by
  have input : p.input.val = p.left.text ++ (comparator p.op ++ p.right.text) := by
    simp [Pair.input,Pair.text]
  have len : p.input.val.length ≤ 512 := by
    have h : p.input.val = p.text := by simp [Pair.input]
    rw [h]; exact Nat.le_trans p.length (by decide)
  obtain ⟨mid,rhs,last,h₁,h₂,h₃,v₃⟩ :=
    operands (grouped_script p.left) (grouped_script p.right) p.op input
  simp [canonical.parse, Nat.not_lt.mpr len, h₁, h₂, h₃, v₃, core.result.Result.Insts.CoreOpsTry.branch]

def Pair.source (p : Pair) : Source ℚ := ⟨p.left.expr,rel p.op,p.right.expr⟩
def Pair.row (p : Pair) : Row ℚ := ⟨p.left.affine,rel p.op,p.right.affine⟩

/-- Both operands in one original byte string, the translated operations
    on those operands, the independently checked moves and the exact answer.
    Any optional initial simplification must preserve the normalized row. -/
def VerifiedPair (input : Buffer) (source : Source ℚ) (simplify : Bool) (out : Solution ℚ) : Prop :=
  ∃ l op r la ra lh rh il ir s c,
    canonical.parse input = .ok (.Ok (.Both l op r)) ∧
    lesson.Chain.expand rational l = .ok (.Ok (la,lh)) ∧
    lesson.Chain.expand rational r = .ok (.Ok (ra,rh)) ∧
    History.compact rational lh = .ok (.Ok il) ∧ History.compact rational rh = .ok (.Ok ir) ∧
    source.row = some s ∧ la = coeff s.lhs ∧ ra = coeff s.rhs ∧ rel op = s.op ∧
    lesson.Affine.balance rational la ra = .ok c ∧
    applyMove s (.subtractTerm c.term) = some (cleared s c) ∧
    op.eliminate Elimination.exact la ra = .ok (.Ok out) ∧
    Trace s c simplify out ∧ Elimination.realSolutions source out

theorem two_sides (p : Pair) (hl : p.left.valid) (hr : p.right.valid) (simplify : Bool) :
    ∃ out, VerifiedPair p.input p.source simplify out ∧ Elimination.compute p.row = .ok (.Ok out) := by
  have norm : p.source.row = some p.row := by
    simp [Pair.source, Pair.row, Source.row, p.left.norm hl, p.right.norm hr]
  obtain ⟨c,out,hc,step,result,trace,exactResult⟩ := all_rows norm simplify
  obtain ⟨il,cl,_⟩ := compact_body p.left hl
  obtain ⟨ir,cr,_⟩ := compact_body p.right hr
  refine ⟨out,⟨_,_,_,_,_,_,_,_,_,_,_, parsed p, expand_exact p.left hl, expand_exact p.right hr,
    cl,cr,norm,rfl,rfl,rfl,hc,step,?_,trace,exactResult⟩,result⟩
  simpa [Elimination.compute, Pair.row, coeff] using result

#print axioms Pair.length
#print axioms parsed
#print axioms two_sides
end TeacherKit.Balance

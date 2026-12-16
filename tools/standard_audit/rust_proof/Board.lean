import Classroom
import RowBounds

namespace TeacherKit.Balance
open GradeSeven Aeneas Aeneas.Std school school.canonical TeacherKit.Wire school.decimal
open TeacherKit.Elimination (smallParameters)

def equation (l r : Form) (op : Sign) := notationOf l ++ (comparator op ++ notationOf r)

theorem length_limit (l r : Form) (op : Sign) (hl : smallParameters l) (hr : smallParameters r) :
    (equation l r op).length ≤ 330 := by
  have n := form_length l hl
  have m := form_length r hr
  have c : (comparator op).length ≤ 2 := by cases op <;> decide
  simp only [equation,List.length_append]; omega

def board (l r : Form) (op : Sign) (hl : smallParameters l) (hr : smallParameters r) : Buffer :=
  Slice.from (equation l r op) (Nat.le_trans (length_limit _ _ _ hl hr) (by scalar_tac))

theorem board_read (l r : Form) (op : Sign) (hl : smallParameters l) (hr : smallParameters r) :
    canonical.parse (board l r op hl hr) =
      canonical.parse (Pair.mk (encodeForm l hl) op (encodeForm r hr)).input := by
  rw [parsed]
  let s := board l r op hl hr
  have v : s.val = notationOf l ++ (comparator op ++ notationOf r) := by simp [s,board,equation]
  have cap : s.val.length ≤ 512 := by rw [v]; exact Nat.le_trans (length_limit _ _ _ hl hr) (by decide)
  obtain ⟨mid,rhs,last,h₁,h₂,h₃,v₃⟩ := operands (form_operand l hl) (form_operand r hr) op v
  simp [canonical.parse, Nat.not_lt.mpr cap, h₁,h₂,h₃,v₃, s,core.result.Result.Insts.CoreOpsTry.branch]

/-- Both compact sides can have either layout, independent signs and independent
    rational coefficients. The resource bound below is a further restriction. -/
theorem classroom_pair (l r : Form) (op : Sign) (hl : smallParameters l) (hr : smallParameters r)
    (vl : l.valid) (vr : r.valid) (simplify : Bool) :
    let p := Pair.mk (encodeForm l hl) op (encodeForm r hr)
    ∃ out, VerifiedPair (board l r op hl hr) p.source simplify out ∧
      Elimination.compute p.row = .ok (.Ok out) := by
  intro p
  unfold VerifiedPair
  rw [board_read]
  exact two_sides p (encode_valid l vl hl) (encode_valid r vr hr) simplify

theorem board_equation {a b c d : ℚ} (ha : modest a) (hb : modest b)
    (hc : modest c) (hd : modest d) (simplify : Bool) :
    let hl : smallParameters (.pxPlus a b) :=
      ⟨small_mono ha (by decide +kernel),small_mono hb (by decide +kernel)⟩
    let hr : smallParameters (.pxPlus c d) :=
      ⟨small_mono hc (by decide +kernel),small_mono hd (by decide +kernel)⟩
    ∃ out, VerifiedPair (board _ _ .Eq hl hr) ⟨affineExpr a b,.eq,affineExpr c d⟩ simplify out ∧
      Size.Small (2^191-1) (a-c) ∧ Size.Small (2^191-1) (d-b) ∧ Elimination.fitsResult out := by
  intro hl hr
  unfold VerifiedPair
  rw [board_read]
  exact grade_eight_equations ha hb hc hd simplify

#print axioms board_read
#print axioms classroom_pair
#print axioms board_equation
end TeacherKit.Balance

import Board
import Dispatch

namespace TeacherKit.Dispatch
open Linear GradeSeven Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign smallParameters fitsResult)
open TeacherKit.Balance (Pair two_sides board board_equation modest affineExpr)

/-- Both grouped languages use the same dispatch and produce a checked
    lesson. The second allows independent scripts on the two sides. -/
theorem grouped (p : Statement) (valid : p.script.valid) :
    ∃ out, Delivered p.input p.source false out := by
  obtain ⟨out,v⟩ := verified_input p valid
  exact ⟨out,Dispatch.single v false⟩

theorem grouped_pair (p : Pair) (hl : p.left.valid) (hr : p.right.valid) (simplify : Bool) :
    ∃ out, Delivered p.input p.source simplify out := by
  obtain ⟨out,v,_⟩ := two_sides p hl hr simplify
  exact ⟨out,both v⟩

/-- All ten compact forms on either side. -/
theorem classroom_seven (f : Form) (r : ℚ) (right : Bool) (ok : f.valid)
    (h : smallParameters f) (hr : Small r) :
    ∃ out, Delivered (classroom f (sign f.relation) r right h hr) (problem f r right) false out ∧
      fitsResult out := by
  obtain ⟨out,v,size⟩ := grade_seven_classroom f r right ok h hr
  exact ⟨out,Dispatch.single v false,size⟩

/-- Even in the compact spelling x/0 is a recognized error. No fallback. -/
theorem divide_zero (op : OrderSign) (r : ℚ) (right : Bool)
    (h : smallParameters (.xOver op 0)) (hr : Small r) :
    school.assignment.solve rational
      (classroom (.xOver op 0) (sign op.relation) r right h hr) = .ok (.Err ()) := by
  obtain ⟨v,parse,bad⟩ := zero_divisor op r right h hr
  exact refused ((same_parse _ _ _ _ h hr).trans parse) bad

/-- MA.8.AR.2.1, including equal slopes and both constant outcomes. -/
theorem classroom_equations {a b c d : ℚ} (ha : modest a) (hb : modest b)
    (hc : modest c) (hd : modest d) (simplify : Bool) :
    let hl : smallParameters (.pxPlus a b) :=
      ⟨small_mono ha (by decide +kernel),small_mono hb (by decide +kernel)⟩
    let hr : smallParameters (.pxPlus c d) :=
      ⟨small_mono hc (by decide +kernel),small_mono hd (by decide +kernel)⟩
    ∃ out, Delivered (board _ _ .Eq hl hr) ⟨affineExpr a b,.eq,affineExpr c d⟩ simplify out ∧
      fitsResult out := by
  intro hl hr
  obtain ⟨out,v,_,_,size⟩ := board_equation ha hb hc hd simplify
  exact ⟨out,both v,size⟩

/-- MA.8.AR.2.2. The actual isolated bound determines the complete ray. -/
theorem classroom_inequalities (l : Layout) (op : OrderSign) {p q r : ℚ}
    (hp : Small p) (hq : Small q) (hr : Small r) (right : Bool) (nz : p ≠ 0) :
    ∃ (answer : Sign) (b : ℚ) (ray : Ray),
      Delivered (classroom (l.form p q) (sign op.relation) r right
          (by cases l <;> exact ⟨hp,hq⟩) hr)
        (Wire.assignment l op p q r right) false (.Isolated answer b) ∧ Fits (.Isolated answer b) ∧
      answer.ray = .ok (some ray) ∧
      ∀ x : ℝ, ((Wire.assignment l op p q r right).over.holds x ↔ onRay ray b x) := by
  obtain ⟨answer,b,ray,v,bound,shown,meaning⟩ := grade_eight_classroom l op hp hq hr right nz
  exact ⟨answer,b,ray,Dispatch.single v false,bound,shown,meaning⟩

#print axioms grouped
#print axioms grouped_pair
#print axioms classroom_seven
#print axioms divide_zero
#print axioms classroom_equations
#print axioms classroom_inequalities
end TeacherKit.Dispatch

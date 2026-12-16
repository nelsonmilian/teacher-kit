import GradeSevenInput
import Resources

namespace TeacherKit.Wire
open Linear GradeSeven school
open TeacherKit.Elimination (sign)
open TeacherKit.Reflected (rel)

inductive Layout where
  | pxPlus | pxMinus | groupedPlus | groupedMinus

def Layout.form (l : Layout) (p q : ℚ) : Form :=
  match l with
  | .pxPlus => .pxPlus p q
  | .pxMinus => .pxMinus p q
  | .groupedPlus => .groupedPlus p q
  | .groupedMinus => .groupedMinus p q

/-- The four two-step equation layouts also serve as inequalities.
    The comparator is always the one in the written order. -/
def inequality (l : Layout) (op : OrderSign) {p q r : ℚ} (hp : Small p) (hq : Small q)
    (hr : Small r) (right : Bool) : Statement :=
  let f := l.form p q
  let small : Elimination.smallParameters f := by cases l <;> exact ⟨hp,hq⟩
  { encode f r right small hr with sign := sign op.relation }

def assignment (l : Layout) (op : OrderSign) (p q r : ℚ) (right : Bool) : Source ℚ :=
  let e := (l.form p q).expression
  if right then ⟨.lit r,op.relation,e⟩ else ⟨e,op.relation,.lit r⟩

def onRay (ray : Ray) (bound x : ℝ) : Prop :=
  if ray.left then (if ray.closed then x ≤ bound else x < bound)
  else (if ray.closed then bound ≤ x else bound < x)

theorem ray_exact {p : Statement} (ok : p.script.valid) (nz : p.script.affine.a ≠ 0)
    (ineq : rel p.sign ≠ .eq) :
    ∃ (op : Sign) (b : ℚ) (ray : Ray),
      Verified p.input p.source (.Isolated op b) ∧ Fits (.Isolated op b) ∧
      op.ray = .ok (some ray) ∧ ∀ x : ℝ, (p.source.over.holds x ↔ onRay ray b x) := by
  obtain ⟨out,v,h⟩ := verified_bounded p ok
  have slope : p.row.slope ≠ 0 := by
    cases e : p.right <;> simp [Statement.row, Row.slope, e, nz]
  have written : p.row.op = rel p.sign := by unfold Statement.row; split <;> rfl
  have notEq : p.row.solve.op ≠ .eq := by
    simp only [Row.solve, written]
    cases e : rel p.sign <;> simp [e] at ineq <;> split <;> decide
  have solution : out = .Isolated (sign p.row.solve.op) p.row.solve.bound := by
    obtain ⟨raw,w,s,_,_,row,hw,solved,_⟩ := v
    have rows := (p.norm ok).symm.trans row
    have q := Option.some.inj rows
    have same : Elimination.compute (readRow w) = solve w := by
      simp [Elimination.compute, readRow, solve]
    rw [← same, hw, ← q, Elimination.isolated p.row slope] at solved
    cases Aeneas.Std.Result.ok_injective solved
    rfl
  subst out
  have semantics : Elimination.realSolutions p.source
      (.Isolated (sign p.row.solve.op) p.row.solve.bound) := by
    obtain ⟨_,_,_,_,_,_,_,_,sem,_⟩ := v
    exact sem
  obtain ⟨opt,rayEq,members⟩ := semantics
  cases opt with
  | none =>
    cases e : p.row.solve.op <;> simp [e, sign, Sign.ray] at rayEq notEq
  | some ray =>
    refine ⟨_,_,ray,v,h,rayEq,?_⟩
    intro x
    have graph := (members x).2
    cases ray with
    | mk left closed =>
      cases left <;> cases closed <;>
        simpa [onRay, Reflected.shade, Answer.over, Shade.over, Answer.contains] using graph

/-- MA.8.AR.2.2. Four forms, four comparator choices, either side.
    Nonzero scale ensures a genuine ray. This concerns its exact semantics;
    presentation of the graph is still a separate runtime obligation. -/
theorem grade_eight (l : Layout) (op : OrderSign) {p q r : ℚ} (hp : Small p) (hq : Small q)
    (hr : Small r) (right : Bool) (nz : p ≠ 0) :
    ∃ (answer : Sign) (b : ℚ) (ray : Ray),
      Verified (inequality l op hp hq hr right).input (assignment l op p q r right)
        (.Isolated answer b) ∧ Fits (.Isolated answer b) ∧
      answer.ray = .ok (some ray) ∧
      ∀ x : ℝ, ((assignment l op p q r right).over.holds x ↔ onRay ray b x) := by
  let s := inequality l op hp hq hr right
  have agrees : s.source = assignment l op p q r right := by
    cases l <;> simp [s, inequality, encode, Statement.source, assignment, Layout.form] <;> rfl
  have ok : s.script.valid := by
    cases l <;> exact ⟨trivial,trivial⟩
  have nonzero : s.script.affine.a ≠ 0 := by
    cases l <;> simp [s, inequality, encode, Layout.form, encodeForm, Script.affine,
      Stage.outside, variableX,nz]
  have ineq : rel s.sign ≠ .eq := by
    change rel (sign op.relation) ≠ .eq
    rw [rel_sign]; cases op <;> decide
  rw [← agrees]
  exact ray_exact ok nonzero ineq

#print axioms ray_exact
#print axioms grade_eight
end TeacherKit.Wire

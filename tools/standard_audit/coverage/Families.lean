/-
An isolated completeness exercise for the canonical MA.7.AR.2 algebra families.
The input is typed mathematical syntax. The program proved here is a Lean
reference solver. Rust code, natural-language translation, numerical resource
bounds, rendering and educational judgements are outside these theorems.
-/
import Linear

namespace GradeSeven
open Linear

inductive OrderSign where
  | lt | le | gt | ge

def OrderSign.relation : OrderSign → Rel
  | .lt => .lt
  | .le => .le
  | .gt => .gt
  | .ge => .ge

/-- Six one-step inequality forms and four two-step equation forms. -/
inductive Form where
  | px (op : OrderSign) (p : Rat)
  | xOver (op : OrderSign) (p : Rat)
  | xPlus (op : OrderSign) (p : Rat)
  | xMinus (op : OrderSign) (p : Rat)
  | plusX (op : OrderSign) (p : Rat)
  | minusX (op : OrderSign) (p : Rat)
  | pxPlus (p q : Rat)
  | pxMinus (p q : Rat)
  | groupedPlus (p q : Rat)
  | groupedMinus (p q : Rat)

def Form.valid : Form → Prop
  | .xOver _ p => p ≠ 0
  | _ => True

def Form.expression : Form → Expr Rat
  | .px _ p => .binary .mul (.lit p) .x
  | .xOver _ p => .binary .div .x (.lit p)
  | .xPlus _ p => .binary .add .x (.lit p)
  | .xMinus _ p => .binary .sub .x (.lit p)
  | .plusX _ p => .binary .add (.lit p) .x
  | .minusX _ p => .binary .sub (.lit p) .x
  | .pxPlus p q => .binary .add (.binary .mul (.lit p) .x) (.lit q)
  | .pxMinus p q => .binary .sub (.binary .mul (.lit p) .x) (.lit q)
  | .groupedPlus p q => .binary .mul (.lit p) (.binary .add .x (.lit q))
  | .groupedMinus p q => .binary .mul (.lit p) (.binary .sub .x (.lit q))

def Form.relation : Form → Rel
  | .px op _ | .xOver op _ | .xPlus op _ | .xMinus op _
  | .plusX op _ | .minusX op _ => op.relation
  | _ => .eq

/-- The sign is read in the order written. The variable may occur on either side. -/
def problem (f : Form) (r : Rat) (onRight : Bool) : Source Rat :=
  if onRight then ⟨.lit r, f.relation, f.expression⟩
  else ⟨f.expression, f.relation, .lit r⟩

theorem normalizes (f : Form) (ok : f.valid) :
    ∃ a, f.expression.normalize = some a := by
  cases f <;> simp [Form.valid] at ok <;>
    simp [Form.expression, Expr.normalize, Binary.normalize, ok]

theorem reads (f : Form) (r : Rat) (onRight : Bool) (ok : f.valid) :
    ∃ s, (problem f r onRight).row = some s ∧ (s.lhs.a = 0 ∨ s.rhs.a = 0) := by
  obtain ⟨a, ha⟩ := normalizes f ok
  cases onRight <;> simp [problem, Source.row, ha, Expr.normalize]

inductive Certificate where
  | pointOrRay (answer : Answer Rat) (steps : List (Step Rat))
  | constant (all : Bool)

def Certificate.checked (s : Row Rat) : Certificate → Bool
  | .pointOrRay g steps => accepts g s steps
  | .constant all => constantAccepts s all

def constantTruth (s : Row Rat) : Bool :=
  match s.op with
  | .eq => decide (s.delta = 0)
  | .lt => decide (0 < s.delta)
  | .le => decide (0 ≤ s.delta)
  | .gt => decide (s.delta < 0)
  | .ge => decide (s.delta ≤ 0)

/-- A constructive reference implementation, with a separate constant case. -/
def construct (s : Row Rat) : Certificate :=
  if s.slope = 0 then .constant (constantTruth s)
  else if s.rhs.a = 0 then .pointOrRay s.solve (leftRoute s)
  else .pointOrRay s.swap.solve (⟨.swap, s.swap⟩ :: leftRoute s.swap)

def solve (p : Source Rat) : Option Certificate := p.row.map construct

theorem checked (s : Row Rat) (oneSide : s.lhs.a = 0 ∨ s.rhs.a = 0) :
    Certificate.checked s (construct s) = true := by
  unfold construct
  split
  · next h =>
    simp only [Certificate.checked, constantAccepts, Bool.and_eq_true, decide_eq_true_eq]
    exact ⟨h,rfl⟩
  · next nz =>
    split
    · next r =>
      have l : s.lhs.a ≠ 0 := by
        intro z
        exact nz (by rw [Row.slope, z, r]; decide +kernel)
      exact left_complete s l r
    · next r => exact right_complete s r (oneSide.resolve_right r)

theorem zero_division (op : OrderSign) (r : Rat) (onRight : Bool) :
    solve (problem (.xOver op 0) r onRight) = none := by
  cases onRight <;> simp [solve, problem, Form.expression, Source.row, Expr.normalize, Binary.normalize]

open Lean.Grind

/-- The result has exactly the required members, including all boundary points.
    Only the coefficients are rational. The unknown ranges over a whole ordered field. -/
def Exact (p : Source Rat) (c : Certificate) : Prop :=
  ∀ (R : Type) [Field R] [LE R] [LT R] [Std.IsLinearOrder R]
    [Std.LawfulOrderLT R] [OrderedRing R] [DecidableLT R] [DecidableEq R] (x : R),
    match c with
    | .constant all => (p.over.holds x ↔ all = true)
    | .pointOrRay g _ => (p.over.holds x ↔ g.op.test x (embed g.bound)) ∧
                         (p.over.holds x ↔ g.over.contains x)

theorem exact_result {p : Source Rat} {s : Row Rat} {c : Certificate}
    (hr : p.row = some s) (accept : Certificate.checked s c = true) :
    Exact p c := by
  unfold Exact
  intro R _ _ _ _ _ _ _ _ x
  cases c with
  | constant all => exact rational_constant_sound hr accept x
  | pointOrRay g steps => exact rational_certificate_sound hr accept x

/-- The input is already typed. Normalization and acceptance are conclusions.
    For every well-defined typed input in our ten forms, the reference
    program returns a certificate, the checker accepts it, and it is exact. -/
theorem all_forms (f : Form) (r : Rat) (onRight : Bool) (ok : f.valid) :
    ∃ (s : Row Rat) (c : Certificate),
      (problem f r onRight).row = some s ∧
      solve (problem f r onRight) = some c ∧
      Certificate.checked s c = true ∧ Exact (problem f r onRight) c := by
  obtain ⟨s, hr, hside⟩ := reads f r onRight ok
  have hc := checked s hside
  exact ⟨s, construct s, hr, by rw [solve, hr]; rfl, hc, exact_result hr hc⟩

#print axioms all_forms
#print axioms zero_division
end GradeSeven

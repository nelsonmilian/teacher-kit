import Linear
import Order
import Bounds
import Mathlib.Basic.Real.Basic
import Mathlib.Data.Rat.Cast.Order

/- The Rust generic Sub operation is instantiated with exact rational subtraction.
   The theorem concerns the extracted functions on already typed inputs. -/
namespace TeacherKit.Reflected
open Linear
open Aeneas.Std (Result)
open order (Sign)

def rel : Sign → Rel
  | .Eq => .eq
  | .Lt => .lt
  | .Le => .le
  | .Gt => .gt
  | .Ge => .ge

def shade (b : ℚ) : Option order.Ray → Shade ℚ
  | none => .none
  | some ray => .ray b ray.left ray.closed

def exactSub : order.core.ops.arith.Sub ℚ ℚ ℚ :=
  ⟨fun p r => .ok (p - r)⟩

/-- Typed problem p − x ⋈ r or r ⋈ p − x, with the comparator in written order. -/
def problem (op : Sign) (right : Bool) (p r : ℚ) : Source ℚ :=
  let expr := Expr.binary .sub (.lit p) .x
  if right then ⟨.lit r, rel op, expr⟩ else ⟨expr, rel op, .lit r⟩

/-- Compose the extracted functions on the two intercepts. The expression with
    x has intercept p, the other side has value r. Record every move. -/
def run (op : Sign) (right : Bool) (p r : ℚ) :
    Result (Answer ℚ × List (Step ℚ)) := do
  let (facing, bound) ← op.orient right (if right then r else p) (if right then p else r)
  let (final, b) ← order.Sign.subtract_from exactSub facing p bound
  let ray ← final.ray
  let afterSwap : Row ℚ := ⟨⟨-1,p⟩, rel facing, ⟨0,bound⟩⟩
  let goal : Answer ℚ := ⟨rel final,b,shade b ray⟩
  let last : Step ℚ := ⟨.subtractFrom p,goal.row⟩
  Result.ok (goal, if right then [⟨.swap,afterSwap⟩,last] else [last])

def oriented (sign : Rel) (p r : ℚ) : Row ℚ := ⟨⟨-1,p⟩,sign,⟨0,r⟩⟩

def expected (sign : Rel) (p r : ℚ) : Answer ℚ :=
  ⟨sign.rev,p-r,sign.rev.diagram (p-r)⟩

def finalStep (sign : Rel) (p r : ℚ) : Step ℚ :=
  ⟨.subtractFrom p,(expected sign p r).row⟩

theorem run_left (op : Sign) (p r : ℚ) :
    run op false p r = .ok (expected (rel op) p r, [finalStep (rel op) p r]) := by
  cases op <;>
    simp [run, Sign.orient, Sign.flip, Sign.subtract_from, Sign.ray, exactSub, rel, shade,
      expected, finalStep, Rel.rev, Rel.diagram]

theorem run_right (op : Sign) (p r : ℚ) :
    run op true p r = .ok (expected (rel op).rev p r,
      [⟨.swap,oriented (rel op).rev p r⟩, finalStep (rel op).rev p r]) := by
  cases op <;>
    simp [run, Sign.orient, Sign.flip, Sign.subtract_from, Sign.ray, exactSub, rel, shade,
      expected, finalStep, Rel.rev, Rel.diagram, oriented]

theorem last_checked (s : Rel) (p r : ℚ) :
    accepts (expected s p r) (oriented s p r) [finalStep s p r] = true := by
  simp [accepts, expected, oriented, finalStep, applyMove, Row.map, Aff.map, Answer.row, sub_eq_add_neg]
  ring

theorem complete (op : Sign) (right : Bool) (p r : ℚ) :
    ∃ (s : Row ℚ) (a : Answer ℚ) (steps : List (Step ℚ)),
      (problem op right p r).row = some s ∧ run op right p r = .ok (a,steps) ∧
      accepts a s steps = true ∧ a.bound = p - r ∧ steps.length ≤ 2 := by
  cases right
  · refine ⟨oriented (rel op) p r, _, _, ?_, run_left op p r, last_checked _ p r, rfl, by simp⟩
    simp [problem, Source.row, Expr.normalize, Binary.normalize, oriented]
  · refine ⟨⟨⟨0,r⟩,rel op,⟨-1,p⟩⟩, _, _, ?_, run_right op p r, ?_, rfl, by simp⟩
    · simp [problem, Source.row, Expr.normalize, Binary.normalize]
    · simp only [accepts, applyMove, Row.swap, oriented, decide_true, Bool.true_and]
      exact last_checked (rel op).rev p r

/-- Direct statement over the reals for the written comparison. -/
def original (op : Sign) (right : Bool) (p r : ℚ) (x : ℝ) : Prop :=
  if right then (rel op).test (r : ℝ) ((p : ℝ) - x)
  else (rel op).test ((p : ℝ) - x) (r : ℝ)

theorem as_real (q : ℚ) : (embed q : ℝ) = (q : ℝ) :=
  (Rat.cast_def q).symm

theorem reads_real (op : Sign) (right : Bool) (p r : ℚ) (x : ℝ) :
    original op right p r x ↔ (problem op right p r).over.holds x := by
  cases right <;> simp [original, problem, Source.over, Source.holds, Expr.over, Expr.eval,
    Binary.eval, as_real]

/-- The measured 127-bit input box also gives a component-size guarantee
    for this specific Rust route, including its single optional swap. -/
theorem bounded (op : Sign) (right : Bool) {p r : ℚ}
    (hp : Size.Small Size.limit p) (hr : Size.Small Size.limit r) :
    ∃ (s : Row ℚ) (g : Answer ℚ) (moves : List (Step ℚ)),
      (problem op right p r).row = some s ∧ run op right p r = .ok (g,moves) ∧
      accepts g s moves = true ∧ moves.length ≤ 2 ∧ Size.Fits g.bound := by
  obtain ⟨s, g, moves, hs, he, hc, hb, hlen⟩ := complete op right p r
  exact ⟨s, g, moves, hs, he, hc, hlen, by rw [hb]; exact Size.difference hp hr⟩

/-- On either placement, the extracted operations with exact subtraction
    succeed and yield a checked transcript. Both the isolated comparison
    and the ray have precisely the original real solutions. -/
theorem exact_real (op : Sign) (right : Bool) (p r : ℚ) :
    ∃ (s : Row ℚ) (g : Answer ℚ) (moves : List (Step ℚ)),
      (problem op right p r).row = some s ∧ run op right p r = .ok (g,moves) ∧
      accepts g s moves = true ∧ g.bound = p - r ∧
      ∀ x : ℝ, (original op right p r x ↔ g.op.test x (g.bound : ℝ)) ∧
        (original op right p r x ↔ g.over.contains x) := by
  obtain ⟨s, g, moves, hr, hrun, hcheck, hb, _⟩ := complete op right p r
  refine ⟨s, g, moves, hr, hrun, hcheck, hb, fun x => ?_⟩
  have h := rational_certificate_sound hr hcheck x
  rw [reads_real, ← as_real g.bound]
  exact h

#print axioms run_left
#print axioms run_right
#print axioms complete
#print axioms bounded
#print axioms exact_real
end TeacherKit.Reflected

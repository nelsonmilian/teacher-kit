import SpellAssignment
import AllAssigned
import GradeEight
import AllRead
import Taught
import CheckedSteps
import Rows
import GradeSevenInput
import RowBounds
import PowerChoice
import PowerReal
import PowerInput
import AnyNumber
import Fractions
import FractionLesson
import Arithmetic
import ArithEval
import Order
import Divisibility
import Proportion
import Numeration
import SubstEval
import Measure
import Complex
import LinAlg
import Poly
import Geometry
import Mensuration
import Shapes
import Exponents
import Stats
import Data
import Series

/-!
# What is claimed about the Rust engine

Each claim below is one statement with its meaning in plain words above it. Proved.lean proves every one of
them from the theorem of the same content in the file named in its comment, and Lean's comparator checks
that each proof is a proof of exactly the statement written here.

A claim is stated in the namespace of the file it comes from. Names under `school` refer to the
Rust functions as Aeneas translated them. The earlier linear proofs use `rational`, the mathematical
model. Claims 26 through 31 cover the interface for exact numbers and Rust's own fractions, with the
31st starting at the public Rust reader and describing the answer and typed teaching route on return.
The final ten claims cover the standalone fraction arithmetic checkers (`check_same`, `check_sum`,
`check_difference`, `check_product`, `check_quotient`, `check_zero_divisor`) and the byte-level
arithmetic reader and evaluator (`school/arith.rs`). The general DSL reader, `Rational`↔`Ratio`
boundary conversion, display formatting and termination stay outside these statements.
-/

namespace TeacherKit.Accept
open Linear Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.lesson
open TeacherKit.Balance (Pair all_rows)
open TeacherKit.Dispatch (Delivered)

/-- For every sequence of bytes and every meaning, the Rust reader of a linear statement returns that
meaning exactly when the grammar gives the bytes that meaning. From SpellAssignment.lean. -/
def _root_.Claims.linear_grammar : Prop :=
  ∀ (s : Buffer) (p : Parsed), canonical.parse s = .ok (.Ok p) ↔ Assigned p s.val

/-- For every sequence of bytes, the reader refuses it exactly when the grammar gives it no meaning.
From SpellAssignment.lean. -/
def _root_.Claims.linear_rejection : Prop :=
  ∀ (s : Buffer), canonical.parse s = .ok (.Err ()) ↔ ¬∃ p, Assigned p s.val

/-- The grammar gives a sequence of bytes at most one meaning. From SpellAssignment.lean. -/
def _root_.Claims.unique_interpretation : Prop :=
  ∀ {s : Buffer} {p q : Parsed} (_ : Assigned p s.val) (_ : Assigned q s.val), p = q

/-- For every sequence of bytes the solver does one of two things. It reports a miss when the grammar
gives the bytes no meaning. Otherwise the reader returns the meaning, and the solver either refuses a
statement with no value (a division by zero) or, for either choice of the first simplification, delivers
an answer: every step passes the step checker, and the answer is the complete set of real solutions of
the statement that was read. From AllAssigned.lean. -/
def _root_.Claims.linear_dispatch : Prop :=
  ∀ (s : Buffer),
    ((¬∃ p, Assigned p s.val) ∧ school.assignment.solve rational s = .ok (.Ok none)) ∨
    ∃ p, canonical.parse s = .ok (.Ok p) ∧
      ∃ h : Assigned p s.val, Resolved s (source p h.safe)

/-- The solver reports a miss exactly when the grammar gives the bytes no meaning. From AllAssigned.lean. -/
def _root_.Claims.grammar_miss : Prop :=
  ∀ (s : Buffer), school.assignment.solve rational s = .ok (.Ok none) ↔ ¬∃ p, Assigned p s.val

/-- On bytes the grammar gives a meaning, the solver refuses exactly when the statement has no value.
From AllAssigned.lean. -/
def _root_.Claims.arithmetic_refusal : Prop :=
  ∀ {s : Buffer} {p : Parsed} (h : Assigned p s.val),
    school.assignment.solve rational s = .ok (.Err ()) ↔ (source p h.safe).row = none

/-- On bytes the grammar gives a meaning with a value, the solver delivers an answer for either choice
of the first simplification: every step passes the step checker, and the answer is the complete set of
real solutions. From AllAssigned.lean. -/
def _root_.Claims.exact_lesson : Prop :=
  ∀ {s : Buffer} {p : Parsed} (h : Assigned p s.val) (_ : (source p h.safe).row ≠ none) (simplify : Bool),
    ∃ out, Delivered s (source p h.safe) simplify out

end TeacherKit.Accept

namespace TeacherKit.Wire
open Linear GradeSeven school
open TeacherKit.Elimination (sign)
open TeacherKit.Reflected (rel)

/-- For every valid grouped inequality whose variable has a coefficient other than zero, the solver
returns an endpoint and a ray, within the size limits, and a real number solves the inequality exactly
when it lies on that ray. From GradeEight.lean. -/
def _root_.Claims.exact_ray : Prop :=
  ∀ {p : Statement} (_ : p.script.valid) (_ : p.script.affine.a ≠ 0) (_ : rel p.sign ≠ .eq),
    ∃ (op : Sign) (b : ℚ) (ray : Ray),
      Verified p.input p.source (.Isolated op b) ∧ Fits (.Isolated op b) ∧
      op.ray = .ok (some ray) ∧ ∀ x : ℝ, (p.source.over.holds x ↔ onRay ray b x)

end TeacherKit.Wire

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

/-- For every sequence of bytes and every equation, the Rust reader of `v^2=n` and `v^3=n` returns that
equation exactly when the bytes spell it. From AllRead.lean. -/
def _root_.Claims.power_grammar : Prop :=
  ∀ (s : Buffer) (p : Equation), inverse.parse s = .ok (.Ok p) ↔ Written s p

/-- For every sequence of bytes, that reader refuses it exactly when it spells no such equation.
From AllRead.lean. -/
def _root_.Claims.power_rejection : Prop :=
  ∀ (s : Buffer), inverse.parse s = .ok (.Err ()) ↔ ¬∃ p, Written s p

/-- For every sequence of bytes, the root solver either refuses bytes that spell no equation, or returns
the equation the bytes spell with a correct result: exactly the real roots, or no root for a square set
equal to a negative number. From AllRead.lean. -/
def _root_.Claims.power_dispatch : Prop :=
  ∀ (s : Buffer),
    (inverse.solve s = .ok (.Err ()) ∧ ¬∃ p, Written s p) ∨
    ∃ p out, inverse.solve s = .ok (.Ok (p,out)) ∧ Written s p ∧ Correct p out

end TeacherKit.Powers

namespace TeacherKit.Dispatch
open Linear GradeSeven Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign smallParameters fitsResult)
open TeacherKit.Balance (Pair two_sides board board_equation modest affineExpr)

/-- For every valid grouped statement with the variable on one side, the solver delivers an answer:
every step passes the step checker, and the answer is the complete set of real solutions.
From Taught.lean. -/
def _root_.Claims.one_unknown : Prop :=
  ∀ (p : Statement) (_ : p.script.valid), ∃ out, Delivered p.input p.source false out

/-- The same for every pair of valid grouped sides with the variable on both, for either choice of the
first simplification. From Taught.lean. -/
def _root_.Claims.both_sides : Prop :=
  ∀ (p : Pair) (_ : p.left.valid) (_ : p.right.valid) (simplify : Bool),
    ∃ out, Delivered p.input p.source simplify out

end TeacherKit.Dispatch

namespace TeacherKit.Check
open Linear Aeneas.Std school TeacherKit.Wire

/-- For every two lines and every one of the eight kinds of step, the Rust step checker approves the
step exactly when carrying it out on the first line gives the second. From CheckedSteps.lean. -/
def _root_.Claims.each_step : Prop :=
  ∀ (s : Row ℚ) (m : Move ℚ) (t : Row ℚ),
    replay.Line.checks rational numberEq (line s) (action m) (line t) =
      .ok (.Ok (decide (applyMove s m = some t)))

end TeacherKit.Check

namespace TeacherKit.Balance
open Linear GradeSeven Aeneas.Std school school.lesson TeacherKit.Wire
open TeacherKit.Elimination (sign prepend realSolutions)
open TeacherKit.Reflected (rel shade)

/-- For every statement already brought to the form `ax + b ? cx + d`, equal slopes included, the Rust
code subtracts the variable term of the right side, solves what remains, and gives steps that pass the
step checker and an answer that is the complete set of real solutions. From Rows.lean. -/
def _root_.Claims.affine_row : Prop :=
  ∀ {p : Source ℚ} {s : Row ℚ} (_ : p.row = some s) (simplify : Bool),
    ∃ c out, lesson.Affine.balance rational (coeff s.lhs) (coeff s.rhs) = .ok c ∧
      applyMove s (.subtractTerm c.term) = some (cleared s c) ∧
      Elimination.compute s = .ok (.Ok out) ∧ Trace s c simplify out ∧ realSolutions p out

end TeacherKit.Balance

namespace TeacherKit.Wire
open Linear GradeSeven Aeneas.Std school school.canonical school.lesson school.decimal
open TeacherKit.Elimination (sign smallParameters fitsResult)

/-- For every Grade 7 form (six one-step inequalities, four two-step equations), on either side, with
numbers within the size limit, the grouped spelling is read, solved and checked, and the answer fits the
size limits. From GradeSevenInput.lean. -/
def _root_.Claims.grade_seven : Prop :=
  ∀ (f : Form) (r : ℚ) (right : Bool) (_ : f.valid) (h : smallParameters f) (hr : Small r),
    ∃ out, Verified (encode f r right h hr).input (problem f r right) out ∧ fitsResult out

end TeacherKit.Wire

namespace TeacherKit.Dispatch
open Linear GradeSeven Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign smallParameters fitsResult)
open TeacherKit.Balance (Pair two_sides board board_equation modest affineExpr)

/-- The same Grade 7 forms in the compact spelling a class writes, such as `3x+2=5`: the solver
delivers a checked answer that fits the size limits. From Taught.lean. -/
def _root_.Claims.compact_grade_seven : Prop :=
  ∀ (f : Form) (r : ℚ) (right : Bool) (_ : f.valid) (h : smallParameters f) (hr : Small r),
    ∃ out, Delivered (classroom f (sign f.relation) r right h hr) (problem f r right) false out ∧
      fitsResult out

/-- A compact statement that divides the variable by zero is refused. From Taught.lean. -/
def _root_.Claims.undefined : Prop :=
  ∀ (op : OrderSign) (r : ℚ) (right : Bool) (h : smallParameters (.xOver op 0)) (hr : Small r),
    school.assignment.solve rational
      (classroom (.xOver op 0) (sign op.relation) r right h hr) = .ok (.Err ())

end TeacherKit.Dispatch

namespace TeacherKit.Balance
open Linear Aeneas.Std school TeacherKit.Wire

/-- For every equation `ax + b = cx + d` with numbers within the size limit, the grouped spelling is
read, solved and checked for either choice of the first simplification, and the differences and the
answer fit the size limits. From RowBounds.lean. -/
def _root_.Claims.two_slopes : Prop :=
  ∀ {a b c d : ℚ} (ha : modest a) (hb : modest b) (hc : modest c) (hd : modest d) (simplify : Bool),
    let p : Pair := ⟨side ha hb,.Eq,side hc hd⟩
    ∃ out, VerifiedPair p.input ⟨affineExpr a b, .eq, affineExpr c d⟩ simplify out ∧
      Size.Small (2^191-1) (a-c) ∧ Size.Small (2^191-1) (d-b) ∧ Elimination.fitsResult out

end TeacherKit.Balance

namespace TeacherKit.Dispatch
open Linear GradeSeven Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign smallParameters fitsResult)
open TeacherKit.Balance (Pair two_sides board board_equation modest affineExpr)

/-- The same equations `ax + b = cx + d` in the compact spelling: the solver delivers a checked answer
that fits the size limits. From Taught.lean. -/
def _root_.Claims.compact_two_slopes : Prop :=
  ∀ {a b c d : ℚ} (ha : modest a) (hb : modest b) (hc : modest c) (hd : modest d) (simplify : Bool),
    let hl : smallParameters (.pxPlus a b) :=
      ⟨small_mono ha (by decide +kernel),small_mono hb (by decide +kernel)⟩
    let hr : smallParameters (.pxPlus c d) :=
      ⟨small_mono hc (by decide +kernel),small_mono hd (by decide +kernel)⟩
    ∃ out, Delivered (board _ _ .Eq hl hr) ⟨affineExpr a b,.eq,affineExpr c d⟩ simplify out ∧
      fitsResult out

end TeacherKit.Dispatch

namespace TeacherKit.Wire
open Linear GradeSeven school
open TeacherKit.Elimination (sign)
open TeacherKit.Reflected (rel)

/-- For every inequality `px ± q ? r` and `p(x ± q) ? r` with `p` not zero and numbers within the size
limit, on either side, the grouped spelling is read, solved and checked, and a real number solves the
inequality exactly when it lies on the returned ray. From GradeEight.lean. -/
def _root_.Claims.inequality_and_ray : Prop :=
  ∀ (l : Layout) (op : OrderSign) {p q r : ℚ} (hp : Small p) (hq : Small q) (hr : Small r) (right : Bool)
    (_ : p ≠ 0),
    ∃ (answer : Sign) (b : ℚ) (ray : Ray),
      Verified (inequality l op hp hq hr right).input (assignment l op p q r right)
        (.Isolated answer b) ∧ Fits (.Isolated answer b) ∧
      answer.ray = .ok (some ray) ∧
      ∀ x : ℝ, ((assignment l op p q r right).over.holds x ↔ onRay ray b x)

end TeacherKit.Wire

namespace TeacherKit.Dispatch
open Linear GradeSeven Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign smallParameters fitsResult)
open TeacherKit.Balance (Pair two_sides board board_equation modest affineExpr)

/-- The same inequalities in the compact spelling: the solver delivers a checked answer within the size
limits, and a real number solves the inequality exactly when it lies on the returned ray.
From Taught.lean. -/
def _root_.Claims.compact_inequality_and_ray : Prop :=
  ∀ (l : Layout) (op : OrderSign) {p q r : ℚ} (hp : Small p) (hq : Small q) (hr : Small r) (right : Bool)
    (_ : p ≠ 0),
    ∃ (answer : Sign) (b : ℚ) (ray : Ray),
      Delivered (classroom (l.form p q) (sign op.relation) r right
          (by cases l <;> exact ⟨hp,hq⟩) hr)
        (Wire.assignment l op p q r right) false (.Isolated answer b) ∧ Fits (.Isolated answer b) ∧
      answer.ray = .ok (some ray) ∧
      ∀ x : ℝ, ((Wire.assignment l op p q r right).over.holds x ↔ onRay ray b x)

end TeacherKit.Dispatch

namespace TeacherKit.Powers
open Aeneas Aeneas.Std school.inverse

/-- For a square or a cube set equal to a positive whole number below 2^32, the Rust code returns a whole
root when one exists and the radical otherwise, and that choice is exact. From PowerChoice.lean. -/
def _root_.Claims.integer_extraction : Prop :=
  ∀ (d : Degree) (negative : Bool) (m : U32) (_ : 0 < m.val) (_ : d = .Square → negative = false),
    ∃ a, d.solve negative m = .ok (some (roots d negative a)) ∧ Exact d m.val a

/-- For a square set equal to a whole number that is not negative, and for any cube, the Rust code
returns a set of roots, and a real number solves the equation exactly when it is in that set.
From PowerReal.lean. -/
def _root_.Claims.power_solutions : Prop :=
  ∀ (d : Degree) (neg : Bool) (n : U32) (_ : d = .Square → neg = false),
    ∃ set, d.solve neg n = .ok (some set) ∧ appropriate d neg n.val set ∧
      ∀ x : ℝ, x ^ degree d = signed neg n.val ↔ contains x set

end TeacherKit.Powers

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

/-- For every letter, either power, either order and every such number, the compact spelling such as
`x^2=12` is read with all its parts kept, and the solver returns a set of roots that holds exactly the
real numbers solving the equation as written. From PowerInput.lean. -/
def _root_.Claims.compact_powers : Prop :=
  ∀ {v : U8} (_ : Letter v) (d : Degree) (neg : Bool) (n : U32) (right : Bool)
    (_ : d = .Square → neg = false),
    ∃ (p : Equation) (set : Roots),
      inverse.parse (input v d neg n right) = .ok (.Ok p) ∧ p = ⟨v,d,neg,n,right⟩ ∧
      inverse.solve (input v d neg n right) = .ok (.Ok (p,some set)) ∧
      appropriate d neg n.val set ∧
      ∀ x : ℝ, (if right then signed neg n.val = x ^ degree d else x ^ degree d = signed neg n.val)
        ↔ contains x set

end TeacherKit.Powers

namespace TeacherKit.AnyNumber
open Linear Aeneas.Std school TeacherKit.Wire TeacherKit.Check

/-- For every implementation of numbers that is exact, the step checker is right. Exact means: each of
its nine operations, when it returns on valid values, returns a valid value that means the exact result.
For such an implementation, when the Rust step checker returns a decision on valid lines and a valid
step, it approves exactly when carrying the step out on the first line, read as fractions, gives the
second. From AnyNumber.lean. -/
def _root_.Claims.each_step_any_number : Prop :=
  ∀ {N E : Type} {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
    (_ : Sound I same valid val) {l t : replay.Line N} {a : replay.Action N} {approved : Bool}
    (_ : ValidLine valid l) (_ : ValidAction valid a) (_ : ValidLine valid t)
    (_ : replay.Line.checks I same l a t = .ok (.Ok approved)),
    approved = decide (applyMove (rowOf val l) (moveOf val a) = some (rowOf val t))

/-- For every implementation of numbers that is exact, the answer is right. When the Rust function that
finds the answer returns one for two valid sides `a x + b` and `c x + d` and one of the five relations,
a real number satisfies the written relation exactly when the answer says so: an answer of "all" or
"none" for every number or for no number, an answer with a bound for the numbers on its side of the
bound. From AnyNumber.lean. -/
def _root_.Claims.answer_any_number : Prop :=
  ∀ {N E : Type} {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
    (_ : Sound I same valid val) {op : Sign} {l r : Affine N} {answer : Solution N}
    (_ : ValidAffine valid l) (_ : ValidAffine valid r)
    (_ : op.eliminate I.ScalarInst l r = .ok (.Ok answer)) (x : ℝ),
    (sides val op l r).over.holds x ↔ Says val x answer

end TeacherKit.AnyNumber

namespace TeacherKit.Fractions
open Linear Aeneas.Std school TeacherKit.AnyNumber

/-- The kit's own fractions are exact. A fraction is a sign and two whole numbers of any size, kept as
digits in base 2^32, and it is in use when its bottom is not zero. Whatever one of the nine operations of
the Rust code returns on fractions in use is a fraction in use that means the exact result: the sum, the
difference, the product, the negation, the copy, the whole number read, the sign, the quotient or the
refusal to divide by zero, and the test of equality. From Fractions.lean. -/
def _root_.Claims.own_fractions_exact : Prop :=
  Sound number same valid val

/-- With the kit's own fractions the answer is right, with nothing assumed about fractions. When the Rust
function that finds the answer returns one for two sides `a x + b` and `c x + d` in use, a real number
satisfies the written relation exactly when the answer says so. From Fractions.lean. -/
def _root_.Claims.answer_own_fractions : Prop :=
  ∀ {op : Sign} {l r : Affine fraction.Ratio} {found : Solution fraction.Ratio}
    (_ : ValidAffine valid l) (_ : ValidAffine valid r)
    (_ : op.eliminate number.ScalarInst l r = .ok (.Ok found)) (x : ℝ),
    (sides val op l r).over.holds x ↔ Says val x found

/-- With the kit's own fractions the step checker is right, with nothing assumed about fractions. When it
returns a decision on lines and a step in use, it approves exactly when carrying the step out on the
first line, read as fractions, gives the second. From Fractions.lean. -/
def _root_.Claims.each_step_own_fractions : Prop :=
  ∀ {l t : replay.Line fraction.Ratio} {a : replay.Action fraction.Ratio} {approved : Bool}
    (_ : ValidLine valid l) (_ : ValidAction valid a) (_ : ValidLine valid t)
    (_ : replay.Line.checks number same l a t = .ok (.Ok approved)),
    approved = decide (applyMove (rowOf val l) (moveOf val a) = some (rowOf val t))

open school.assignment TeacherKit.Wire
open TeacherKit.Accept (Assigned source)
open TeacherKit.Dispatch (moves)
open TeacherKit.Elimination (realSolutions)

/-- For any bytes, when the Rust solver returns, a miss is outside the grammar, a refusal means
undefined arithmetic, and a solved task has exactly the stated real solutions. If teaching returns,
every typed step preserves that solution set and the Rust checker approves any valid encoding of
the step when it returns. The final line agrees with the answer and ray. From FractionLesson.lean. -/
def _root_.Claims.lesson_own_fractions : Prop :=
  ∀ {s : Buffer} {result} (_ : assignment.solve_fractions s = .ok result),
  match result with
  | .Ok none => ¬∃ p, Assigned p s.val
  | .Err _ => ∃ p, canonical.parse s = .ok (.Ok p) ∧
      ∃ h : Assigned p s.val, (source p h.safe).row = none
  | .Ok (some w) =>
    ValidWork valid w ∧ ∃ p, canonical.parse s = .ok (.Ok p) ∧ ∃ h : Assigned p s.val,
      let src := source p h.safe
      let row := sides val w.sign w.left w.right
      let answer := solutionOf val w.answer
      src.row = some row ∧ realSolutions src answer ∧
      ∀ {t} (_ : Work.teach number w = .ok t),
        ∃ route, t = .Ok route ∧ ValidOption (ValidRoute valid) route ∧
          ∀ simplify, passed row (moves row simplify (route.map (routeOf val))) answer

end TeacherKit.Fractions

namespace TeacherKit.Arithmetic
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- The equality checker approves two fractions exactly when both have nonzero denominators and equal
rational values. From Arithmetic.lean. -/
def _root_.Claims.checked_same : Prop :=
  ∀ {a b : fraction.Ratio} {ok : Bool} (_ : fraction.check_same a b = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ val a = val b

/-- The sum checker approves three fractions `a`, `b`, `c` exactly when all three have nonzero
denominators and `c = a + b`. From Arithmetic.lean. -/
def _root_.Claims.checked_sum : Prop :=
  ∀ {a b c : fraction.Ratio} {ok : Bool} (_ : fraction.check_sum a b c = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a + val b

/-- The difference checker approves three fractions `a`, `b`, `c` exactly when all three have nonzero
denominators and `c = a - b`. From Arithmetic.lean. -/
def _root_.Claims.checked_difference : Prop :=
  ∀ {a b c : fraction.Ratio} {ok : Bool} (_ : fraction.check_difference a b c = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a - val b

/-- The product checker approves three fractions `a`, `b`, `c` exactly when all three have nonzero
denominators and `c = a * b`. From Arithmetic.lean. -/
def _root_.Claims.checked_product : Prop :=
  ∀ {a b c : fraction.Ratio} {ok : Bool} (_ : fraction.check_product a b c = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a * val b

/-- The quotient checker approves three fractions `a`, `b`, `c` exactly when all three have nonzero
denominators, `b` is not zero, and `c = a / b`. From Arithmetic.lean. -/
def _root_.Claims.checked_quotient : Prop :=
  ∀ {a b c : fraction.Ratio} {ok : Bool} (_ : fraction.check_quotient a b c = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val b ≠ 0 ∧ val c = val a / val b

/-- The zero-divisor checker approves a fraction `b` exactly when it has a nonzero denominator and
rational value zero. From Arithmetic.lean. -/
def _root_.Claims.checked_zero_divisor : Prop :=
  ∀ {b : fraction.Ratio} {ok : Bool} (_ : fraction.check_zero_divisor b = .ok ok),
    ok = true ↔ valid b ∧ val b = 0

end TeacherKit.Arithmetic

namespace TeacherKit.Arith
open Aeneas Aeneas.Std school TeacherKit.Fractions TeacherKit.Wire

/-- Every sequence of bytes accepted by the Rust arithmetic reader spells the returned expression in
the precedence grammar, and every literal in that expression has a nonzero denominator.
From ArithEval.lean. -/
def _root_.Claims.arith_grammar : Prop :=
  ∀ {s : Buffer} {e : arith.Expr} (_ : arith.parse s = .ok (.Ok e)),
    Spelled .add e s.val ∧ WellFormed e

/-- Evaluating any well-formed arithmetic expression on the kit's own fractions refuses exactly when a
subexpression divides by zero, and otherwise returns a fraction in use equal to the exact rational
meaning of the expression. From ArithEval.lean. -/
def _root_.Claims.arith_eval : Prop :=
  ∀ (e : arith.Expr), WellFormed e →
    ∀ {r : core.result.Result fraction.Ratio fraction.ZeroDivisor},
      arith.eval e = .ok r →
      match r with
      | .Ok q => valid q ∧ exprVal e = some (val q)
      | .Err _ => exprVal e = none

/-- On arbitrary bytes, when the Rust arithmetic evaluator returns: a miss means the reader rejected
the bytes, a refusal means the parsed expression divides by zero, and a returned fraction is in use
and equals the exact rational value of the parsed expression. From ArithEval.lean. -/
def _root_.Claims.arith_eval_fractions : Prop :=
  ∀ {s : Buffer} {result : core.result.Result (Option fraction.Ratio) fraction.ZeroDivisor}
    (_ : arith.eval_fractions s = .ok result),
    match result with
    | .Ok none => arith.parse s = .ok (.Err ())
    | .Err _ => ∃ e, arith.parse s = .ok (.Ok e) ∧ Spelled .add e s.val ∧ exprVal e = none
    | .Ok (some q) => ∃ e, arith.parse s = .ok (.Ok e) ∧ Spelled .add e s.val ∧
        valid q ∧ exprVal e = some (val q)

/-- The Rust arithmetic reader accepts every single-digit sum `a+b` and parses it as the addition of
those two whole-number literals, ruling out a silently-failing reader. From ArithEval.lean. -/
def _root_.Claims.arith_digit_add : Prop :=
  ∀ (a b : Digit),
    arith.parse (digitAddInput a b) =
      .ok (.Ok (.Add (.Lit (digitU128 a) 1#u128) (.Lit (digitU128 b) 1#u128)))

end TeacherKit.Arith

namespace TeacherKit.Order
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- The ordering checker approves two fractions and an ordering exactly when both have nonzero
denominators and their exact rational values stand in that ordering. From Order.lean. -/
def _root_.Claims.checked_ordering : Prop :=
  ∀ {a b : fraction.Ratio} {expected : Ordering} {ok : Bool}
    (_ : order.check_ordering a b expected = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ ordHolds expected (val a) (val b)

/-- The comparison checker approves two fractions and a comparison operator exactly when both have
nonzero denominators and their exact rational values satisfy the relation. From Order.lean. -/
def _root_.Claims.checked_order : Prop :=
  ∀ {a b : fraction.Ratio} {op : order.CmpOp} {ok : Bool}
    (_ : order.check_order a b op = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ cmpHolds op (val a) (val b)

/-- The equivalence checker approves two fractions exactly when both have nonzero denominators and
equal rational values. From Order.lean. -/
def _root_.Claims.checked_equiv : Prop :=
  ∀ {a b : fraction.Ratio} {ok : Bool} (_ : order.check_equiv a b = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ val a = val b

/-- The absolute-value checker approves `a` and `out` exactly when both have nonzero denominators
and `val out = |val a|`. From Order.lean. -/
def _root_.Claims.checked_abs : Prop :=
  ∀ {a out : fraction.Ratio} {ok : Bool} (_ : order.check_abs a out = .ok ok),
    ok = true ↔ valid a ∧ valid out ∧ val out = |val a|

end TeacherKit.Order

namespace TeacherKit.Divisibility
open Aeneas Aeneas.Std school

/-- Whenever the Euclidean division checker returns true, the divisor is positive, the remainder is
strictly below the divisor, `a = b * q + r`, and `q` and `r` are the exact quotient and remainder.
From Divisibility.lean. -/
def _root_.Claims.checked_div_rem : Prop :=
  ∀ {a b q r : U128} {ok : Bool} (_ : divisibility.check_div_rem a b q r = .ok ok),
    ok = true → 0 < b.val ∧ r.val < b.val ∧ a.val = b.val * q.val + r.val ∧
      q.val = a.val / b.val ∧ r.val = a.val % b.val

/-- Whenever the divisibility checker returns true, `d` divides `a` and `d * k = a`.
From Divisibility.lean. -/
def _root_.Claims.checked_divides : Prop :=
  ∀ {d a k : U128} {ok : Bool} (_ : divisibility.check_divides d a k = .ok ok),
    ok = true → d.val ∣ a.val ∧ d.val * k.val = a.val

/-- Whenever the GCD certificate checker returns true, `g` equals `Nat.gcd a b`.
From Divisibility.lean. -/
def _root_.Claims.checked_gcd : Prop :=
  ∀ {a b g qa qb s t : U128} {sub_ab ok : Bool}
    (_ : divisibility.check_gcd a b g qa qb s t sub_ab = .ok ok),
    ok = true → g.val = Nat.gcd a.val b.val

/-- Whenever the LCM certificate checker returns true, `l` equals `Nat.lcm a b`.
From Divisibility.lean. -/
def _root_.Claims.checked_lcm : Prop :=
  ∀ {a b g l qa qb s t : U128} {sub_ab ok : Bool}
    (_ : divisibility.check_lcm a b g l qa qb s t sub_ab = .ok ok),
    ok = true → l.val = Nat.lcm a.val b.val

/-- Whenever the factor-product checker returns true, every listed factor is at least 2 and `n`
equals their product. From Divisibility.lean. -/
def _root_.Claims.checked_factor_product : Prop :=
  ∀ {n : U128} {factors : Slice U128} {ok : Bool}
    (_ : divisibility.check_factor_product n factors = .ok ok),
    ok = true → (∀ f ∈ factors.val, 2 ≤ f.val) ∧ n.val = listProd factors.val

/-- Whenever the parity checker returns true, `n` is even when `is_even` is true and odd otherwise.
From Divisibility.lean. -/
def _root_.Claims.checked_parity : Prop :=
  ∀ {n half : U128} {is_even ok : Bool}
    (_ : divisibility.check_parity n is_even half = .ok ok),
    ok = true → (if is_even then Even n.val else Odd n.val)

end TeacherKit.Divisibility

namespace TeacherKit.Proportion
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- The proportion checker approves `a, b, c, d` exactly when all four have nonzero denominators,
`b` and `d` are nonzero, and `a / b = c / d`. From Proportion.lean. -/
def _root_.Claims.checked_proportion : Prop :=
  ∀ {a b c d : fraction.Ratio} {ok : Bool} (_ : proportion.check_proportion a b c d = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid d ∧ val b ≠ 0 ∧ val d ≠ 0 ∧
      val a / val b = val c / val d

/-- The unit-rate checker approves `num, den, rate` exactly when all three have nonzero denominators,
`den` is nonzero, and `rate = num / den`. From Proportion.lean. -/
def _root_.Claims.checked_unit_rate : Prop :=
  ∀ {num den rate : fraction.Ratio} {ok : Bool}
    (_ : proportion.check_unit_rate num den rate = .ok ok),
    ok = true ↔ valid num ∧ valid den ∧ valid rate ∧ val den ≠ 0 ∧ val rate = val num / val den

/-- The percent checker approves `part, whole, rate` exactly when all three have nonzero denominators,
`whole` is nonzero, and `part / whole = rate / 100`. From Proportion.lean. -/
def _root_.Claims.checked_percent : Prop :=
  ∀ {part whole rate : fraction.Ratio} {ok : Bool}
    (_ : proportion.check_percent part whole rate = .ok ok),
    ok = true ↔ valid part ∧ valid whole ∧ valid rate ∧ val whole ≠ 0 ∧
      val part / val whole = val rate / 100

/-- The half-away-from-zero rounding checker approves `x, step, k, out` exactly when all three
fractions have nonzero denominators, `step > 0`, `out = k * step`, and `x` lies in the rounding
interval of `out` with halves tied away from zero. From Proportion.lean. -/
def _root_.Claims.checked_round_half_away : Prop :=
  ∀ {x step out : fraction.Ratio} {k_neg : Bool} {k_mag : U128} {ok : Bool}
    (_ : proportion.check_round_half_away x step k_neg k_mag out = .ok ok),
    ok = true ↔ valid x ∧ valid step ∧ valid out ∧ 0 < val step ∧
      val out = (signedU128 k_neg k_mag : ℚ) * val step ∧
      (if val x < 0 then val out - val step / 2 < val x ∧ val x ≤ val out + val step / 2
       else val out - val step / 2 ≤ val x ∧ val x < val out + val step / 2)

end TeacherKit.Proportion

namespace TeacherKit.Numeration
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- Whenever the place-value checker returns true, every digit is at most 9 and `out` equals the
base-10 expansion of the digits. From Numeration.lean. -/
def _root_.Claims.checked_place_value : Prop :=
  ∀ {ds : Slice U8} {out : U128} {ok : Bool}
    (_ : numeration.check_place_value ds out = .ok ok),
    ok = true → (∀ d ∈ ds.val, d.val ≤ 9) ∧ out.val = base10Val ds.val

/-- The mixed-number checker approves `(neg, whole, num, den, out)` exactly when `den ≠ 0`,
`num < den`, `out` has a nonzero denominator, and `val out = ±(whole + num / den)`.
From Numeration.lean. -/
def _root_.Claims.checked_mixed_number : Prop :=
  ∀ {neg : Bool} {whole num den : U128} {out : fraction.Ratio} {ok : Bool}
    (_ : numeration.check_mixed_number neg whole num den out = .ok ok),
    ok = true ↔ den.val ≠ 0 ∧ num.val < den.val ∧ valid out ∧
      val out = (if neg then -((whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ))
        else (whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ))

/-- Whenever the decimal representation checker returns true, `out` has a nonzero denominator and
`val out = ±digits / 10^scale`. From Numeration.lean. -/
def _root_.Claims.checked_decimal_rep : Prop :=
  ∀ {neg : Bool} {digits : U128} {scale : U8} {out : fraction.Ratio} {ok : Bool}
    (_ : numeration.check_decimal_rep neg digits scale out = .ok ok),
    ok = true → valid out ∧
      val out = (if neg then -((digits.val : ℚ) / (10 : ℚ) ^ scale.val)
        else (digits.val : ℚ) / (10 : ℚ) ^ scale.val)

/-- Whenever the count-sum checker returns true, `total` equals the sum of all group counts.
From Numeration.lean. -/
def _root_.Claims.checked_count_sum : Prop :=
  ∀ {groups : Slice U128} {total : U128} {ok : Bool}
    (_ : numeration.check_count_sum groups total = .ok ok),
    ok = true → total.val = listSum groups.val

/-- The equal-partition checker approves `(total, parts, share)` exactly when `parts ≠ 0`, both
fractions have nonzero denominators, and `val share = val total / parts`. From Numeration.lean. -/
def _root_.Claims.checked_partition : Prop :=
  ∀ {total share : fraction.Ratio} {parts : U128} {ok : Bool}
    (_ : numeration.check_partition total parts share = .ok ok),
    ok = true ↔ parts.val ≠ 0 ∧ valid total ∧ valid share ∧
      val share = val total / (parts.val : ℚ)

/-- The fraction word-form checker approves `text` exactly when its bytes are Florida's word form of `top/bottom`,
as `four-thirds`, or with `numeral` its numeral-word form, as `4 thirds`: the count from `countWords`, a hyphen or a
space, and the name of the parts from `partNames`, singular for one part. Tops from 1 to 20 and bottoms from 2 to 12;
it approves no text for any other fraction. From Numeration.lean. -/
def _root_.Claims.checked_fraction_words : Prop :=
  ∀ {top bottom : U128} {numeral : Bool} {text : Slice U8} {ok : Bool}
    (_ : numeration.check_fraction_words top bottom numeral text = .ok ok),
    ok = true ↔ ∃ w, fractionWords top.val bottom.val numeral = some w ∧
      text.val.map (·.val) = w.toList.map Char.toNat

end TeacherKit.Numeration

namespace TeacherKit.SubstEval
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- Evaluating a parameterized rational expression on an environment refuses exactly when a literal,
variable lookup or division is undefined, and otherwise returns a valid fraction equal to its exact
rational value. From SubstEval.lean. -/
def _root_.Claims.subst_eval : Prop :=
  ∀ (e : subst.SubstExpr) (env : Slice fraction.Ratio)
    {r : core.result.Result fraction.Ratio subst.EvalErr}
    (_ : subst.eval_subst e env = .ok r),
    match r with
    | .Ok q => valid q ∧ substVal env.val e = some (val q)
    | .Err _ => substVal env.val e = none

/-- Checking a relation between two parameterized expressions refuses exactly when either side is
undefined, and otherwise returns true iff the relation holds on their exact rational values.
From SubstEval.lean. -/
def _root_.Claims.checked_relation_subst : Prop :=
  ∀ (lhs rhs : subst.SubstExpr) (op : subst.RelOp) (env : Slice fraction.Ratio)
    {r : core.result.Result Bool subst.EvalErr}
    (_ : subst.check_relation_subst lhs op rhs env = .ok r),
    match r with
    | .Ok b => ∃ x y, substVal env.val lhs = some x ∧ substVal env.val rhs = some y ∧
        (b = true ↔ relHolds op x y)
    | .Err _ => substVal env.val lhs = none ∨ substVal env.val rhs = none

/-- The missing-value checker approves `(op, left, right, result)` exactly when all three fractions
have nonzero denominators and satisfy the stated arithmetic operation (with nonzero divisor for
division). From SubstEval.lean. -/
def _root_.Claims.checked_missing : Prop :=
  ∀ {op : subst.ArithOp} {left right result : fraction.Ratio} {ok : Bool}
    (_ : subst.check_missing op left right result = .ok ok),
    ok = true ↔ valid left ∧ valid right ∧ valid result ∧
      arithHolds op (val left) (val right) (val result)

end TeacherKit.SubstEval

namespace TeacherKit.Measure
open Aeneas Aeneas.Std school TeacherKit.Fractions

/-- The unit conversion checker approves `(value, from_f, to_f, out)` exactly when all four have
nonzero denominators, both factors are positive, and `out = value * (from_f / to_f)`.
From Measure.lean. -/
def _root_.Claims.checked_unit_convert : Prop :=
  ∀ {value from_f to_f out : fraction.Ratio} {ok : Bool}
    (_ : measure.check_unit_convert value from_f to_f out = .ok ok),
    ok = true ↔ valid value ∧ valid from_f ∧ valid to_f ∧ valid out ∧
      0 < val from_f ∧ 0 < val to_f ∧ val out = val value * (val from_f / val to_f)

/-- Whenever the dimension-operation checker returns true, all seven integer exponents satisfy the
requested dimensional relation without overflow. From Measure.lean. -/
def _root_.Claims.checked_dim_op : Prop :=
  ∀ {a b out : measure.DimVec} {op : measure.DimOp} {ok : Bool}
    (_ : measure.check_dim_op a b op out = .ok ok),
    ok = true → dimOpHolds a b out op

/-- The clock-reading checker approves `(hour, minute, is_24h, total)` exactly when `minute < 60`,
`hour < 24` (or `12` on a 12-hour face), and `total = hour * 60 + minute`. From Measure.lean. -/
def _root_.Claims.checked_clock_hm : Prop :=
  ∀ {hour minute total : U32} {is_24h ok : Bool}
    (_ : measure.check_clock_hm hour minute is_24h total = .ok ok),
    ok = true ↔ minute.val < 60 ∧ hour.val < (if is_24h then 24 else 12) ∧
      total.val = hour.val * 60 + minute.val

/-- Whenever the elapsed-time checker returns true, `cycle > 0`, all values lie below `cycle`, and
`(start + elapsed) % cycle = end_m`. From Measure.lean. -/
def _root_.Claims.checked_elapsed_minutes : Prop :=
  ∀ {start end_m cycle elapsed : U32} {ok : Bool}
    (_ : measure.check_elapsed_minutes start end_m cycle elapsed = .ok ok),
    ok = true → 0 < cycle.val ∧ start.val < cycle.val ∧ end_m.val < cycle.val ∧
      elapsed.val < cycle.val ∧ (start.val + elapsed.val) % cycle.val = end_m.val

/-- Whenever the money checker returns true, `cents < 100`, `out` has a nonzero denominator, and
`val out = ±(dollars + cents / 100)`. From Measure.lean. -/
def _root_.Claims.checked_money_cents : Prop :=
  ∀ {neg : Bool} {dollars : U128} {cents : U8} {out : fraction.Ratio} {ok : Bool}
    (_ : measure.check_money_cents neg dollars cents out = .ok ok),
    ok = true → cents.val < 100 ∧ valid out ∧
      val out = (if neg then -((dollars.val : ℚ) + (cents.val : ℚ) / 100)
                 else (dollars.val : ℚ) + (cents.val : ℚ) / 100)

end TeacherKit.Measure

namespace TeacherKit.Complex
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Complex addition certificate: all six fractions are valid and `(out_re, out_im) = (a_re + b_re, a_im + b_im)` iff `check_complex_add` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_add : Prop :=
  ∀ {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_add a_re a_im b_re b_im out_re out_im = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
    val out_re = val a_re + val b_re ∧ val out_im = val a_im + val b_im

/-- Complex subtraction certificate: all six fractions are valid and `(out_re, out_im) = (a_re - b_re, a_im - b_im)` iff `check_complex_sub` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_sub : Prop :=
  ∀ {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_sub a_re a_im b_re b_im out_re out_im = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
    val out_re = val a_re - val b_re ∧ val out_im = val a_im - val b_im

/-- Complex multiplication certificate: all six fractions are valid, `out_re = a_re * b_re - a_im * b_im`, and `out_im = a_re * b_im + a_im * b_re` iff `check_complex_mul` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_mul : Prop :=
  ∀ {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_mul a_re a_im b_re b_im out_re out_im = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
    val out_re = val a_re * val b_re - val a_im * val b_im ∧
    val out_im = val a_re * val b_im + val a_im * val b_re

/-- Complex division certificate: all six fractions are valid, `b ≠ 0`, and `out * b = a` iff `check_complex_div` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_div : Prop :=
  ∀ {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_div a_re a_im b_re b_im out_re out_im = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
    (val b_re ≠ 0 ∨ val b_im ≠ 0) ∧
    val out_re * val b_re - val out_im * val b_im = val a_re ∧
    val out_re * val b_im + val out_im * val b_re = val a_im

/-- Complex conjugate certificate: all four fractions are valid and `(out_re, out_im) = (a_re, -a_im)` iff `check_complex_conj` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_conj : Prop :=
  ∀ {a_re a_im out_re out_im : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_conj a_re a_im out_re out_im = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid out_re ∧ valid out_im ∧
    val out_re = val a_re ∧ val out_im = -val a_im

/-- Complex squared-norm certificate: all three fractions are valid and `out = a_re^2 + a_im^2` iff `check_complex_norm_sq` returns true. From Complex.lean. -/
def _root_.Claims.checked_complex_norm_sq : Prop :=
  ∀ {a_re a_im out : fraction.Ratio} {ok : Bool} (_ : complex.check_complex_norm_sq a_re a_im out = .ok ok),
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid out ∧
    val out = val a_re * val a_re + val a_im * val a_im

end TeacherKit.Complex

namespace TeacherKit.LinAlg
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- All six fractions are valid and `(out_x, out_y) = (ax ± bx, ay ± by)` iff `check_vec2_op` returns true. From LinAlg.lean. -/
def _root_.Claims.checked_vec2_op : Prop :=
  ∀ {op : linalg.Vec2Op} {ax ay bx by_ out_x out_y : fraction.Ratio} {ok : Bool} (_ : linalg.check_vec2_op op ax ay bx by_ out_x out_y = .ok ok),
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out_x ∧ valid out_y ∧
    vec2OpHolds op (val ax) (val ay) (val bx) (val by_) (val out_x) (val out_y)

/-- All five fractions are valid and `(out_x, out_y) = (k * ax, k * ay)` iff `check_vec2_scale` returns true. From LinAlg.lean. -/
def _root_.Claims.checked_vec2_scale : Prop :=
  ∀ {k ax ay out_x out_y : fraction.Ratio} {ok : Bool} (_ : linalg.check_vec2_scale k ax ay out_x out_y = .ok ok),
    ok = true ↔ valid k ∧ valid ax ∧ valid ay ∧ valid out_x ∧ valid out_y ∧
    val out_x = val k * val ax ∧ val out_y = val k * val ay

/-- All five fractions are valid and `out = ax * bx + ay * by` iff `check_vec2_dot` returns true. From LinAlg.lean. -/
def _root_.Claims.checked_vec2_dot : Prop :=
  ∀ {ax ay bx by_ out : fraction.Ratio} {ok : Bool} (_ : linalg.check_vec2_dot ax ay bx by_ out = .ok ok),
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out ∧
    val out = val ax * val bx + val ay * val by_

/-- All five fractions are valid and `out = ax * by - ay * bx` iff `check_vec2_cross` returns true. From LinAlg.lean. -/
def _root_.Claims.checked_vec2_cross : Prop :=
  ∀ {ax ay bx by_ out : fraction.Ratio} {ok : Bool} (_ : linalg.check_vec2_cross ax ay bx by_ out = .ok ok),
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out ∧
    val out = val ax * val by_ - val ay * val bx

/-- All five fractions are valid and `out = a * d - b * c` iff `check_mat2_det` returns true. From LinAlg.lean. -/
def _root_.Claims.checked_mat2_det : Prop :=
  ∀ {a b c d out : fraction.Ratio} {ok : Bool} (_ : linalg.check_mat2_det a b c d out = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid d ∧ valid out ∧
    val out = val a * val d - val b * val c

/-- 2x2 matrix inverse certificate: all eight fractions are valid and `M * Inv = I_2`. From LinAlg.lean. -/
def _root_.Claims.checked_mat2_inv : Prop :=
  ∀ {a b c d ia ib ic id_ : fraction.Ratio} {ok : Bool} (_ : linalg.check_mat2_inv a b c d ia ib ic id_ = .ok ok),
    ok = true → valid a ∧ valid b ∧ valid c ∧ valid d ∧
    valid ia ∧ valid ib ∧ valid ic ∧ valid id_ ∧
    val a * val ia + val b * val ic = 1 ∧
    val a * val ib + val b * val id_ = 0 ∧
    val c * val ia + val d * val ic = 0 ∧
    val c * val ib + val d * val id_ = 1

/-- General n-dimensional dot product certificate: equal slice lengths, all entries and `rhs` valid, and `dotVal a.val b.val = val rhs`. From LinAlg.lean. -/
def _root_.Claims.checked_dot_eq : Prop :=
  ∀ {a b : Slice fraction.Ratio} {rhs : fraction.Ratio} {ok : Bool} (_ : linalg.check_dot_eq a b rhs = .ok ok),
    ok = true → a.val.length = b.val.length ∧
    (∀ x ∈ a.val, valid x) ∧ (∀ y ∈ b.val, valid y) ∧ valid rhs ∧
    dotVal a.val b.val = val rhs

/-- 2x2 linear system unique-solution certificate: all eight fractions valid, nonzero determinant, and `(x, y)` satisfies both linear equations. From LinAlg.lean. -/
def _root_.Claims.checked_system_2x2 : Prop :=
  ∀ {a11 a12 b1 a21 a22 b2 x y : fraction.Ratio} {ok : Bool} (_ : linalg.check_system_2x2 a11 a12 b1 a21 a22 b2 x y = .ok ok),
    ok = true → valid a11 ∧ valid a12 ∧ valid b1 ∧ valid a21 ∧ valid a22 ∧ valid b2 ∧
    valid x ∧ valid y ∧
    val a11 * val a22 - val a12 * val a21 ≠ 0 ∧
    val a11 * val x + val a12 * val y = val b1 ∧
    val a21 * val x + val a22 * val y = val b2

end TeacherKit.LinAlg

namespace TeacherKit.Poly
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Polynomial evaluation certificate: `x`, `out`, and all coefficients are valid, and `polyVal coeffs.val (val x) = val out`. From Poly.lean. -/
def _root_.Claims.checked_poly_eval : Prop :=
  ∀ {coeffs : Slice fraction.Ratio} {x out : fraction.Ratio} {ok : Bool} (_ : poly.check_poly_eval coeffs x out = .ok ok),
    ok = true → valid x ∧ valid out ∧ (∀ c ∈ coeffs.val, valid c) ∧
    polyVal coeffs.val (val x) = val out

/-- Polynomial equality / normalized rewrite certificate: all coefficients in `a` and `b` are valid and they define the same polynomial function over `ℚ`. From Poly.lean. -/
def _root_.Claims.checked_poly_eq : Prop :=
  ∀ {a b : Slice fraction.Ratio} {ok : Bool} (_ : poly.check_poly_eq a b = .ok ok),
    ok = true → (∀ c ∈ a.val, valid c) ∧ (∀ c ∈ b.val, valid c) ∧
    ∀ q : ℚ, polyVal a.val q = polyVal b.val q

/-- Pointwise polynomial division certificate: `x` and all coefficients are valid, `d(x) ≠ 0`, and `p(x) = q(x) * d(x) + r(x)`. From Poly.lean. -/
def _root_.Claims.checked_poly_div_rem_at : Prop :=
  ∀ {p d q r : Slice fraction.Ratio} {x : fraction.Ratio} {ok : Bool} (_ : poly.check_poly_div_rem_at p d q r x = .ok ok),
    ok = true → valid x ∧
    (∀ c ∈ p.val, valid c) ∧ (∀ c ∈ d.val, valid c) ∧
    (∀ c ∈ q.val, valid c) ∧ (∀ c ∈ r.val, valid c) ∧
    polyVal d.val (val x) ≠ 0 ∧
    polyVal p.val (val x) = polyVal q.val (val x) * polyVal d.val (val x) + polyVal r.val (val x)

/-- Quadratic discriminant certificate: all four fractions are valid and `disc = b^2 - 4ac` iff `check_quadratic_disc` returns true. From Poly.lean. -/
def _root_.Claims.checked_quadratic_disc : Prop :=
  ∀ {a b c disc : fraction.Ratio} {ok : Bool} (_ : poly.check_quadratic_disc a b c disc = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid disc ∧
    val disc = val b * val b - 4 * val a * val c

/-- Quadratic root certificate: all four fractions are valid, `a ≠ 0`, and `a * root^2 + b * root + c = 0` iff `check_quadratic_root` returns true. From Poly.lean. -/
def _root_.Claims.checked_quadratic_root : Prop :=
  ∀ {a b c root : fraction.Ratio} {ok : Bool} (_ : poly.check_quadratic_root a b c root = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid root ∧
    val a ≠ 0 ∧ val a * val root * val root + val b * val root + val c = 0

/-- Vieta complete-roots certificate: all five fractions are valid, `a ≠ 0`, `a * (r1 + r2) = -b`, and `a * (r1 * r2) = c`. From Poly.lean. -/
def _root_.Claims.checked_quadratic_vieta : Prop :=
  ∀ {a b c r1 r2 : fraction.Ratio} {ok : Bool} (_ : poly.check_quadratic_vieta a b c r1 r2 = .ok ok),
    ok = true → valid a ∧ valid b ∧ valid c ∧ valid r1 ∧ valid r2 ∧
    val a ≠ 0 ∧ val a * (val r1 + val r2) = -val b ∧ val a * (val r1 * val r2) = val c

/-- Rational expression equivalence certificate at point `x`: `x` and all coefficients are valid, both denominators are nonzero at `x`, and `n1(x) / d1(x) = n2(x) / d2(x)`. From Poly.lean. -/
def _root_.Claims.checked_rational_expr_at : Prop :=
  ∀ {n1 d1 n2 d2 : Slice fraction.Ratio} {x : fraction.Ratio} {ok : Bool} (_ : poly.check_rational_expr_at n1 d1 n2 d2 x = .ok ok),
    ok = true → valid x ∧
    (∀ c ∈ n1.val, valid c) ∧ (∀ c ∈ d1.val, valid c) ∧
    (∀ c ∈ n2.val, valid c) ∧ (∀ c ∈ d2.val, valid c) ∧
    polyVal d1.val (val x) ≠ 0 ∧ polyVal d2.val (val x) ≠ 0 ∧
    polyVal n1.val (val x) / polyVal d1.val (val x) =
    polyVal n2.val (val x) / polyVal d2.val (val x)

/-- Excluded domain point certificate: `excl` and all coefficients of `den` are valid, and `den(excl) = 0`. From Poly.lean. -/
def _root_.Claims.checked_domain_excluded : Prop :=
  ∀ {den : Slice fraction.Ratio} {excl : fraction.Ratio} {ok : Bool} (_ : poly.check_domain_excluded den excl = .ok ok),
    ok = true → valid excl ∧ (∀ c ∈ den.val, valid c) ∧ polyVal den.val (val excl) = 0

end TeacherKit.Poly

namespace TeacherKit.Geometry
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Slope certificate: all five fractions are valid, `x1 ≠ x2`, and `y2 - y1 = slope * (x2 - x1)`. From Geometry.lean. -/
def _root_.Claims.checked_slope : Prop :=
  ∀ {x1 y1 x2 y2 slope : fraction.Ratio} {ok : Bool} (_ : geometry.check_slope x1 y1 x2 y2 slope = .ok ok),
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid slope ∧
    val x1 ≠ val x2 ∧ val y2 - val y1 = val slope * (val x2 - val x1)

/-- Line incidence certificate: all five fractions are valid and `a*x + b*y = c` iff `check_point_on_line` returns true. From Geometry.lean. -/
def _root_.Claims.checked_point_on_line : Prop :=
  ∀ {a b c x y : fraction.Ratio} {ok : Bool} (_ : geometry.check_point_on_line a b c x y = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid x ∧ valid y ∧
    val a * val x + val b * val y = val c

/-- Line relation certificate: `m1`, `m2` are valid and either `m1 = m2` (`Parallel`) or `m1 * m2 = -1` (`Perpendicular`) iff `check_line_rel` returns true. From Geometry.lean. -/
def _root_.Claims.checked_line_rel : Prop :=
  ∀ {rel : geometry.LineRel} {m1 m2 : fraction.Ratio} {ok : Bool} (_ : geometry.check_line_rel rel m1 m2 = .ok ok),
    ok = true ↔ valid m1 ∧ valid m2 ∧
    match rel with
    | .Parallel => val m1 = val m2
    | .Perpendicular => val m1 * val m2 = -1

/-- Half-plane certificate: all five fractions are valid and `cmpHolds op (a*x + b*y) c` iff `check_halfplane` returns true. From Geometry.lean. -/
def _root_.Claims.checked_halfplane : Prop :=
  ∀ {a b c : fraction.Ratio} {op : order.CmpOp} {x y : fraction.Ratio} {ok : Bool} (_ : geometry.check_halfplane a b c op x y = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid x ∧ valid y ∧
    cmpHolds op (val a * val x + val b * val y) (val c)

/-- Midpoint certificate: all six fractions are valid, `2*mx = x1 + x2`, and `2*my = y1 + y2`. From Geometry.lean. -/
def _root_.Claims.checked_midpoint : Prop :=
  ∀ {x1 y1 x2 y2 mx my : fraction.Ratio} {ok : Bool} (_ : geometry.check_midpoint x1 y1 x2 y2 mx my = .ok ok),
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid mx ∧ valid my ∧
    2 * val mx = val x1 + val x2 ∧ 2 * val my = val y1 + val y2

/-- Squared Euclidean distance certificate: all five fractions are valid and `dist_sq = (x2 - x1)^2 + (y2 - y1)^2` iff `check_dist_sq` returns true. From Geometry.lean. -/
def _root_.Claims.checked_dist_sq : Prop :=
  ∀ {x1 y1 x2 y2 dist_sq : fraction.Ratio} {ok : Bool} (_ : geometry.check_dist_sq x1 y1 x2 y2 dist_sq = .ok ok),
    ok = true ↔ valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid dist_sq ∧
    val dist_sq = (val x2 - val x1) * (val x2 - val x1) + (val y2 - val y1) * (val y2 - val y1)

/-- Section-point certificate: all eight fractions are valid, `p > 0`, `q > 0`, `(p + q)*px = q*x1 + p*x2`, and `(p + q)*py = q*y1 + p*y2`. From Geometry.lean. -/
def _root_.Claims.checked_section_point : Prop :=
  ∀ {x1 y1 x2 y2 p q px py : fraction.Ratio} {ok : Bool} (_ : geometry.check_section_point x1 y1 x2 y2 p q px py = .ok ok),
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid p ∧ valid q ∧ valid px ∧ valid py ∧
    0 < val p ∧ 0 < val q ∧
    (val p + val q) * val px = val q * val x1 + val p * val x2 ∧
    (val p + val q) * val py = val q * val y1 + val p * val y2

/-- Angle pair certificate: `alpha`, `beta` are valid, `alpha > 0`, `beta > 0`, and `alpha + beta` equals `90` (Complementary) or `180` (Supplementary). From Geometry.lean. -/
def _root_.Claims.checked_angle_pair : Prop :=
  ∀ {kind : geometry.AnglePairKind} {alpha beta : fraction.Ratio} {ok : Bool} (_ : geometry.check_angle_pair kind alpha beta = .ok ok),
    ok = true → valid alpha ∧ valid beta ∧ 0 < val alpha ∧ 0 < val beta ∧
    val alpha + val beta =
    match kind with
    | .Complementary => 90
    | .Supplementary => 180

/-- Polygon interior angle sum certificate: `3 ≤ n` and `total_deg = (n - 2) * 180`. From Geometry.lean. -/
def _root_.Claims.checked_polygon_angle_sum : Prop :=
  ∀ {n : U32} {total_deg : U64} {ok : Bool} (_ : geometry.check_polygon_angle_sum n total_deg = .ok ok),
    ok = true → 3 ≤ n.val ∧ total_deg.val = (n.val - 2) * 180

end TeacherKit.Geometry

namespace TeacherKit.Mensuration
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Perimeter certificate: `sides` is nonempty, `out` is valid, every side is valid and positive, and `val out = ratioSum sides.val`. From Mensuration.lean. -/
def _root_.Claims.checked_perimeter : Prop :=
  ∀ {sides : Slice fraction.Ratio} {out : fraction.Ratio} {ok : Bool} (_ : mensuration.check_perimeter sides out = .ok ok),
    ok = true → sides.val ≠ [] ∧ valid out ∧
    (∀ s ∈ sides.val, valid s ∧ 0 < val s) ∧ val out = ratioSum sides.val

/-- Rectangle area certificate: all three fractions valid, `length > 0`, `width > 0`, and `area = length * width`. From Mensuration.lean. -/
def _root_.Claims.checked_rect_area : Prop :=
  ∀ {length width area : fraction.Ratio} {ok : Bool} (_ : mensuration.check_rect_area length width area = .ok ok),
    ok = true → valid length ∧ valid width ∧ valid area ∧
    0 < val length ∧ 0 < val width ∧ val area = val length * val width

/-- Triangle area certificate: all three fractions valid, `base > 0`, `height > 0`, and `2 * area = base * height`. From Mensuration.lean. -/
def _root_.Claims.checked_triangle_area : Prop :=
  ∀ {base height area : fraction.Ratio} {ok : Bool} (_ : mensuration.check_triangle_area base height area = .ok ok),
    ok = true → valid base ∧ valid height ∧ valid area ∧
    0 < val base ∧ 0 < val height ∧ 2 * val area = val base * val height

/-- Trapezoid area certificate: all four fractions valid, `b1 > 0`, `b2 > 0`, `height > 0`, and `2 * area = (b1 + b2) * height`. From Mensuration.lean. -/
def _root_.Claims.checked_trapezoid_area : Prop :=
  ∀ {b1 b2 height area : fraction.Ratio} {ok : Bool} (_ : mensuration.check_trapezoid_area b1 b2 height area = .ok ok),
    ok = true → valid b1 ∧ valid b2 ∧ valid height ∧ valid area ∧
    0 < val b1 ∧ 0 < val b2 ∧ 0 < val height ∧
    2 * val area = (val b1 + val b2) * val height

/-- Shoelace polygon area certificate: equal lengths `≥ 3`, all coordinates and `area` valid, and `2 * val area = |shoelaceTotal xs.val ys.val|`. From Mensuration.lean. -/
def _root_.Claims.checked_shoelace_area : Prop :=
  ∀ {xs ys : Slice fraction.Ratio} {area : fraction.Ratio} {ok : Bool} (_ : mensuration.check_shoelace_area xs ys area = .ok ok),
    ok = true → xs.val.length = ys.val.length ∧ 3 ≤ xs.val.length ∧ valid area ∧
    (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
    2 * val area = |shoelaceTotal xs.val ys.val|

/-- Prism volume certificate: all three fractions valid, `base_area > 0`, `height > 0`, and `volume = base_area * height`. From Mensuration.lean. -/
def _root_.Claims.checked_prism_volume : Prop :=
  ∀ {base_area height volume : fraction.Ratio} {ok : Bool} (_ : mensuration.check_prism_volume base_area height volume = .ok ok),
    ok = true → valid base_area ∧ valid height ∧ valid volume ∧
    0 < val base_area ∧ 0 < val height ∧ val volume = val base_area * val height

/-- Rectangular box surface area certificate: all four fractions valid, `l > 0`, `w > 0`, `h > 0`, and `sa = 2 * (l * w + l * h + w * h)`. From Mensuration.lean. -/
def _root_.Claims.checked_box_surface_area : Prop :=
  ∀ {l w h sa : fraction.Ratio} {ok : Bool} (_ : mensuration.check_box_surface_area l w h sa = .ok ok),
    ok = true → valid l ∧ valid w ∧ valid h ∧ valid sa ∧
    0 < val l ∧ 0 < val w ∧ 0 < val h ∧
    val sa = 2 * (val l * val w + val l * val h + val w * val h)

/-- Pyramid / cone volume certificate: all three fractions valid, `base_area > 0`, `height > 0`, and `3 * volume = base_area * height`. From Mensuration.lean. -/
def _root_.Claims.checked_pyramid_volume : Prop :=
  ∀ {base_area height volume : fraction.Ratio} {ok : Bool} (_ : mensuration.check_pyramid_volume base_area height volume = .ok ok),
    ok = true → valid base_area ∧ valid height ∧ valid volume ∧
    0 < val base_area ∧ 0 < val height ∧ 3 * val volume = val base_area * val height

/-- Circle π-coefficient certificate: `radius > 0`, all fractions valid, `circ_pi = 2 * radius`, and `area_pi = radius * radius`. From Mensuration.lean. -/
def _root_.Claims.checked_circle_measure : Prop :=
  ∀ {radius circ_pi area_pi : fraction.Ratio} {ok : Bool} (_ : mensuration.check_circle_measure radius circ_pi area_pi = .ok ok),
    ok = true → valid radius ∧ valid circ_pi ∧ valid area_pi ∧ 0 < val radius ∧
    val circ_pi = 2 * val radius ∧ val area_pi = val radius * val radius

/-- Right-cylinder π-coefficient certificate: `radius > 0`, `height > 0`, all fractions valid, `vol_pi = radius^2 * height`, and `sa_pi = 2 * (radius^2 + radius * height)`. From Mensuration.lean. -/
def _root_.Claims.checked_cylinder_measure : Prop :=
  ∀ {radius height vol_pi sa_pi : fraction.Ratio} {ok : Bool} (_ : mensuration.check_cylinder_measure radius height vol_pi sa_pi = .ok ok),
    ok = true → valid radius ∧ valid height ∧ valid vol_pi ∧ valid sa_pi ∧
    0 < val radius ∧ 0 < val height ∧
    val vol_pi = val radius * val radius * val height ∧
    val sa_pi = 2 * (val radius * val radius + val radius * val height)

/-- Right-cone volume π-coefficient certificate: `radius > 0`, `height > 0`, all fractions valid, and `3 * vol_pi = radius^2 * height`. From Mensuration.lean. -/
def _root_.Claims.checked_cone_volume_pi : Prop :=
  ∀ {radius height vol_pi : fraction.Ratio} {ok : Bool} (_ : mensuration.check_cone_volume_pi radius height vol_pi = .ok ok),
    ok = true → valid radius ∧ valid height ∧ valid vol_pi ∧
    0 < val radius ∧ 0 < val height ∧
    3 * val vol_pi = val radius * val radius * val height

/-- Sphere π-coefficient certificate: `radius > 0`, all fractions valid, `3 * vol_pi = 4 * radius^3`, and `sa_pi = 4 * radius^2`. From Mensuration.lean. -/
def _root_.Claims.checked_sphere_measure : Prop :=
  ∀ {radius vol_pi sa_pi : fraction.Ratio} {ok : Bool} (_ : mensuration.check_sphere_measure radius vol_pi sa_pi = .ok ok),
    ok = true → valid radius ∧ valid vol_pi ∧ valid sa_pi ∧ 0 < val radius ∧
    3 * val vol_pi = 4 * val radius * val radius * val radius ∧
    val sa_pi = 4 * val radius * val radius

end TeacherKit.Mensuration

namespace TeacherKit.Shapes
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Triangle classification certificate: all three sides are valid, strictly positive, satisfy the strict triangle inequalities, and match `kind` iff `check_triangle_class` returns true. From Shapes.lean. -/
def _root_.Claims.checked_triangle_class : Prop :=
  ∀ {a b c : fraction.Ratio} {kind : shapes.TriangleKind} {ok : Bool} (_ : shapes.check_triangle_class a b c kind = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧
    0 < val a ∧ 0 < val b ∧ 0 < val c ∧
    val a + val b > val c ∧ val a + val c > val b ∧ val b + val c > val a ∧
    triangleKindHolds (val a) (val b) (val c) kind

/-- Quadrilateral classification certificate: all 8 coordinates are valid, sides `AB` and `AD` are nonzero, `B - A = C - D`, and `kind` holds iff `check_quad_class` returns true. From Shapes.lean. -/
def _root_.Claims.checked_quad_class : Prop :=
  ∀ {x1 y1 x2 y2 x3 y3 x4 y4 : fraction.Ratio} {kind : shapes.QuadKind} {ok : Bool} (_ : shapes.check_quad_class x1 y1 x2 y2 x3 y3 x4 y4 kind = .ok ok),
    ok = true ↔ valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧
    valid x3 ∧ valid y3 ∧ valid x4 ∧ valid y4 ∧
    (val x2 - val x1 ≠ 0 ∨ val y2 - val y1 ≠ 0) ∧
    (val x4 - val x1 ≠ 0 ∨ val y4 - val y1 ≠ 0) ∧
    val x2 - val x1 = val x3 - val x4 ∧
    val y2 - val y1 = val y3 - val y4 ∧
    quadKindHolds (val x1) (val y1) (val x2) (val y2) (val x3) (val y3) (val x4) (val y4) kind

/-- Circle incidence certificate: all 5 values are valid, `r > 0`, and `(x - h)^2 + (y - k)^2 = r^2` iff `check_point_on_circle` returns true. From Shapes.lean. -/
def _root_.Claims.checked_point_on_circle : Prop :=
  ∀ {h_c k r x y : fraction.Ratio} {ok : Bool} (_ : shapes.check_point_on_circle h_c k r x y = .ok ok),
    ok = true ↔ valid h_c ∧ valid k ∧ valid r ∧ valid x ∧ valid y ∧ 0 < val r ∧
    (val x - val h_c) * (val x - val h_c) + (val y - val k) * (val y - val k) =
    val r * val r

/-- Arc/sector proportion certificate: all 3 values are valid, `total > 0`, `0 ≤ angle_deg ≤ 360`, and `360 * part = angle_deg * total` iff `check_circle_arc_sector` returns true. From Shapes.lean. -/
def _root_.Claims.checked_circle_arc_sector : Prop :=
  ∀ {angle_deg total part : fraction.Ratio} {ok : Bool} (_ : shapes.check_circle_arc_sector angle_deg total part = .ok ok),
    ok = true ↔ valid angle_deg ∧ valid total ∧ valid part ∧
    0 < val total ∧ 0 ≤ val angle_deg ∧ val angle_deg ≤ 360 ∧
    360 * val part = val angle_deg * val total

/-- Rigid coordinate transform certificate: all 4 coordinates are valid and `(ox, oy)` equals the origin transform of `(x, y)` for `kind` iff `check_rigid_transform` returns true. From Shapes.lean. -/
def _root_.Claims.checked_rigid_transform : Prop :=
  ∀ {kind : shapes.RigidKind} {x y ox oy : fraction.Ratio} {ok : Bool} (_ : shapes.check_rigid_transform kind x y ox oy = .ok ok),
    ok = true ↔ valid x ∧ valid y ∧ valid ox ∧ valid oy ∧
    rigidKindHolds (val x) (val y) (val ox) (val oy) kind

/-- Translation certificate: all 6 values are valid, `ox = x + dx`, and `oy = y + dy` iff `check_translate` returns true. From Shapes.lean. -/
def _root_.Claims.checked_translate : Prop :=
  ∀ {x y dx dy ox oy : fraction.Ratio} {ok : Bool} (_ : shapes.check_translate x y dx dy ox oy = .ok ok),
    ok = true ↔ valid x ∧ valid y ∧ valid dx ∧ valid dy ∧ valid ox ∧ valid oy ∧
    val ox = val x + val dx ∧ val oy = val y + val dy

/-- Dilation certificate: all 7 values are valid, `k ≠ 0`, `ox = cx + k * (x - cx)`, and `oy = cy + k * (y - cy)` iff `check_dilation` returns true. From Shapes.lean. -/
def _root_.Claims.checked_dilation : Prop :=
  ∀ {cx cy k x y ox oy : fraction.Ratio} {ok : Bool} (_ : shapes.check_dilation cx cy k x y ox oy = .ok ok),
    ok = true ↔ valid cx ∧ valid cy ∧ valid k ∧ valid x ∧ valid y ∧ valid ox ∧ valid oy ∧
    val k ≠ 0 ∧
    val ox = val cx + val k * (val x - val cx) ∧
    val oy = val cy + val k * (val y - val cy)

/-- SSS similarity certificate: all 7 values are valid and strictly positive, and `a2 = k * a1`, `b2 = k * b1`, `c2 = k * c1` iff `check_similar_sss` returns true. From Shapes.lean. -/
def _root_.Claims.checked_similar_sss : Prop :=
  ∀ {a1 b1 c1 a2 b2 c2 k : fraction.Ratio} {ok : Bool} (_ : shapes.check_similar_sss a1 b1 c1 a2 b2 c2 k = .ok ok),
    ok = true ↔ valid a1 ∧ valid b1 ∧ valid c1 ∧ valid a2 ∧ valid b2 ∧ valid c2 ∧ valid k ∧
    0 < val a1 ∧ 0 < val b1 ∧ 0 < val c1 ∧
    0 < val a2 ∧ 0 < val b2 ∧ 0 < val c2 ∧ 0 < val k ∧
    val a2 = val k * val a1 ∧ val b2 = val k * val b1 ∧ val c2 = val k * val c1

end TeacherKit.Shapes

namespace TeacherKit.Exponents
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Integer power certificate: `base` and `out` are valid, `0^0` and `0^-k` are refused, `out = base ^ exp_mag` for non-negative exponents, and `out = (base ^ exp_mag)⁻¹` for negative exponents. From Exponents.lean. -/
def _root_.Claims.checked_int_pow : Prop :=
  ∀ {base out : fraction.Ratio} {exp_neg : Bool} {exp_mag : U32} {ok : Bool} (_ : exponents.check_int_pow base exp_neg exp_mag out = .ok ok),
    ok = true → valid base ∧ valid out ∧
    (exp_neg = false → (exp_mag.val = 0 → val base ≠ 0) ∧ val out = (val base) ^ exp_mag.val) ∧
    (exp_neg = true → val base ≠ 0 ∧ val out = ((val base) ^ exp_mag.val)⁻¹)

/-- Radical product / simplification certificate: all four fractions are valid and non-negative, and `a * b = coeff^2 * rem`. From Exponents.lean. -/
def _root_.Claims.checked_radical_product : Prop :=
  ∀ {a b coeff rem : fraction.Ratio} {ok : Bool} (_ : exponents.check_radical_product a b coeff rem = .ok ok),
    ok = true → valid a ∧ valid b ∧ valid coeff ∧ valid rem ∧
    0 ≤ val a ∧ 0 ≤ val b ∧ 0 ≤ val coeff ∧ 0 ≤ val rem ∧
    val a * val b = (val coeff) ^ 2 * val rem

/-- Principal square root rational bracketing certificate: `radicand`, `lo`, `hi` are valid and non-negative, and `lo * lo ≤ radicand ≤ hi * hi`. From Exponents.lean. -/
def _root_.Claims.checked_sqrt_bracket : Prop :=
  ∀ {radicand lo hi : fraction.Ratio} {ok : Bool} (_ : exponents.check_sqrt_bracket radicand lo hi = .ok ok),
    ok = true → valid radicand ∧ valid lo ∧ valid hi ∧
    0 ≤ val radicand ∧ 0 ≤ val lo ∧ 0 ≤ val hi ∧
    val lo * val lo ≤ val radicand ∧ val radicand ≤ val hi * val hi

/-- Square-root order certificate: `a` and `b` are valid and non-negative, and `a` compares to `b` according to `op`. From Exponents.lean. -/
def _root_.Claims.checked_sqrt_order : Prop :=
  ∀ {a b : fraction.Ratio} {op : order.CmpOp} {ok : Bool} (_ : exponents.check_sqrt_order a op b = .ok ok),
    ok = true → valid a ∧ valid b ∧ 0 ≤ val a ∧ 0 ≤ val b ∧ cmpHolds op (val a) (val b)

/-- Scientific notation certificate: `sig` and `out` are valid, `1 ≤ |val sig| < 10`, and `out = sig * 10^exp_mag` (or `out * 10^exp_mag = sig` when `exp_neg`). From Exponents.lean. -/
def _root_.Claims.checked_scientific : Prop :=
  ∀ {sig out : fraction.Ratio} {exp_neg : Bool} {exp_mag : U32} {ok : Bool} (_ : exponents.check_scientific sig exp_neg exp_mag out = .ok ok),
    ok = true → valid sig ∧ valid out ∧ 1 ≤ |val sig| ∧ |val sig| < 10 ∧
    (if exp_neg then val out * (10 : ℚ) ^ exp_mag.val = val sig
    else val out = val sig * (10 : ℚ) ^ exp_mag.val)

/-- Pythagorean theorem right-triangle certificate: all three sides are valid and positive, and `a^2 + b^2 = c^2` iff `check_pythagoras` returns true. From Exponents.lean. -/
def _root_.Claims.checked_pythagoras : Prop :=
  ∀ {a b c : fraction.Ratio} {ok : Bool} (_ : exponents.check_pythagoras a b c = .ok ok),
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ 0 < val a ∧ 0 < val b ∧ 0 < val c ∧
    val a * val a + val b * val b = val c * val c

end TeacherKit.Exponents

namespace TeacherKit.Stats
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Relative frequency certificate: `0 < total`, `count ≤ total`, `rel_freq` is valid, and `val rel_freq = count / total`. From Stats.lean. -/
def _root_.Claims.checked_relative_freq : Prop :=
  ∀ {count total : U128} {rel_freq : fraction.Ratio} {ok : Bool} (_ : stats.check_relative_freq count total rel_freq = .ok ok),
    ok = true → 0 < total.val ∧ count.val ≤ total.val ∧ valid rel_freq ∧
    val rel_freq = (count.val : ℚ) / (total.val : ℚ)

/-- Arithmetic mean certificate: `data` is nonempty, `mean` and all entries are valid, and `data.length * val mean = ratioSum data`. From Stats.lean. -/
def _root_.Claims.checked_mean : Prop :=
  ∀ {data : Slice fraction.Ratio} {mean : fraction.Ratio} {ok : Bool} (_ : stats.check_mean data mean = .ok ok),
    ok = true → data.val ≠ [] ∧ valid mean ∧ (∀ x ∈ data.val, valid x) ∧
    (data.val.length : ℚ) * val mean = ratioSum data.val

/-- Exact variance certificate: `0 < denom`, `mean`, `var`, and all entries are valid, and `denom * val var = sqDevSum (val mean) data`. From Stats.lean. -/
def _root_.Claims.checked_variance : Prop :=
  ∀ {data : Slice fraction.Ratio} {mean : fraction.Ratio} {denom : U128} {var : fraction.Ratio} {ok : Bool} (_ : stats.check_variance data mean denom var = .ok ok),
    ok = true → 0 < denom.val ∧ valid mean ∧ valid var ∧ (∀ x ∈ data.val, valid x) ∧
    (denom.val : ℚ) * val var = sqDevSum (val mean) data.val

/-- Sorted-slice median certificate: `sorted` is nonempty, `median` and all entries are valid, `sorted` is non-decreasing, and `median` matches the odd middle element or average of the two middle elements. From Stats.lean. -/
def _root_.Claims.checked_sorted_median : Prop :=
  ∀ {sorted : Slice fraction.Ratio} {median : fraction.Ratio} {ok : Bool} (_ : stats.check_sorted_median sorted median = .ok ok),
    ok = true → sorted.val ≠ [] ∧ valid median ∧ (∀ x ∈ sorted.val, valid x) ∧
    isSorted sorted.val ∧
    if sorted.val.length % 2 = 1 then
    ∃ (hmid : sorted.val.length / 2 < sorted.val.length),
    val median = val (sorted.val[sorted.val.length / 2]'hmid)
    else
    ∃ (hmid1 : sorted.val.length / 2 - 1 < sorted.val.length)
    (hmid2 : sorted.val.length / 2 < sorted.val.length),
    2 * val median = val (sorted.val[sorted.val.length / 2 - 1]'hmid1) +
    val (sorted.val[sorted.val.length / 2]'hmid2)

/-- Probability event & complement certificate: `0 < total`, `favorable ≤ total`, `p` and `p_comp` are valid, `0 ≤ val p ≤ 1`, `val p = favorable / total`, and `val p + val p_comp = 1`. From Stats.lean. -/
def _root_.Claims.checked_prob_event : Prop :=
  ∀ {favorable total : U128} {p p_comp : fraction.Ratio} {ok : Bool} (_ : stats.check_prob_event favorable total p p_comp = .ok ok),
    ok = true → 0 < total.val ∧ favorable.val ≤ total.val ∧ valid p ∧ valid p_comp ∧
    0 ≤ val p ∧ val p ≤ 1 ∧ val p = (favorable.val : ℚ) / (total.val : ℚ) ∧
    val p + val p_comp = 1

/-- Conditional probability & independence certificate: all four probabilities valid, `0 < p_b ≤ 1`, `0 ≤ p_a ≤ 1`, `0 ≤ p_ab ≤ p_b`, `p_a_given_b * p_b = p_ab`, and `independent = decide (val p_ab = val p_a * val p_b)`. From Stats.lean. -/
def _root_.Claims.checked_cond_prob : Prop :=
  ∀ {p_a p_b p_ab p_a_given_b : fraction.Ratio} {independent ok : Bool} (_ : stats.check_cond_prob p_a p_b p_ab p_a_given_b independent = .ok ok),
    ok = true → valid p_a ∧ valid p_b ∧ valid p_ab ∧ valid p_a_given_b ∧
    0 < val p_b ∧ val p_b ≤ 1 ∧ 0 ≤ val p_a ∧ val p_a ≤ 1 ∧
    0 ≤ val p_ab ∧ val p_ab ≤ val p_b ∧
    val p_a_given_b * val p_b = val p_ab ∧
    independent = decide (val p_ab = val p_a * val p_b)

/-- Exact factorial certificate: `fact.val = Nat.factorial n.val`. From Stats.lean. -/
def _root_.Claims.checked_factorial : Prop :=
  ∀ {n : U32} {fact : U128} {ok : Bool} (_ : stats.check_factorial n fact = .ok ok),
    ok = true → fact.val = Nat.factorial n.val

/-- Exact permutation & combination certificate: `k ≤ n`, `perm * (n - k)! = n!`, and `comb * k! = perm`. From Stats.lean. -/
def _root_.Claims.checked_perm_comb : Prop :=
  ∀ {n k : U32} {fact_n fact_nk fact_k perm comb : U128} {ok : Bool} (_ : stats.check_perm_comb n k fact_n fact_nk fact_k perm comb = .ok ok),
    ok = true → k.val ≤ n.val ∧
    perm.val * Nat.factorial (n.val - k.val) = Nat.factorial n.val ∧
    comb.val * Nat.factorial k.val = perm.val

/-- Mean absolute deviation certificate: `data` is nonempty, `mean`, `mad`, and all entries are valid, `data.length * val mean = ratioSum data`, and `data.length * val mad = absDevSum (val mean) data`. From Stats.lean. -/
def _root_.Claims.checked_mad : Prop :=
  ∀ {data : Slice fraction.Ratio} {mean mad : fraction.Ratio} {ok : Bool} (_ : stats.check_mad data mean mad = .ok ok),
    ok = true → data.val ≠ [] ∧ valid mean ∧ valid mad ∧ (∀ x ∈ data.val, valid x) ∧
    (data.val.length : ℚ) * val mean = ratioSum data.val ∧
    (data.val.length : ℚ) * val mad = absDevSum (val mean) data.val

/-- Sorted-slice quartiles and IQR certificate (both exclusive and inclusive halves): `sorted.length ≥ 2`, all values valid and sorted, `q2` is the full median, `q1` and `q3` are the lower and upper half medians, and `val iqr = val q3 - val q1`. From Stats.lean. -/
def _root_.Claims.checked_quartiles : Prop :=
  ∀ {sorted : Slice fraction.Ratio} {inclusive : Bool} {q1 q2 q3 iqr : fraction.Ratio} {ok : Bool} (_ : stats.check_quartiles sorted inclusive q1 q2 q3 iqr = .ok ok),
    ok = true → 2 ≤ sorted.val.length ∧ valid q1 ∧ valid q2 ∧ valid q3 ∧ valid iqr ∧
    (∀ x ∈ sorted.val, valid x) ∧ isSorted sorted.val ∧
    isSliceMedian sorted.val 0 sorted.val.length (val q2) ∧
    (let half := if inclusive then sorted.val.length - sorted.val.length / 2
                 else sorted.val.length / 2
     isSliceMedian sorted.val 0 half (val q1) ∧
     isSliceMedian sorted.val (sorted.val.length - half) half (val q3)) ∧
    val iqr = val q3 - val q1

/-- Two-way contingency table cell certificate: positive totals, valid counts bounded by row, column, and grand totals, and exact joint, row-conditional, and column-conditional frequencies. From Stats.lean. -/
def _root_.Claims.checked_two_way_cell : Prop :=
  ∀ {cell row_total col_total grand_total : U128} {joint row_cond col_cond : fraction.Ratio} {ok : Bool} (_ : stats.check_two_way_cell cell row_total col_total grand_total joint row_cond col_cond = .ok ok),
    ok = true → 0 < grand_total.val ∧ 0 < row_total.val ∧ 0 < col_total.val ∧
    cell.val ≤ row_total.val ∧ row_total.val ≤ grand_total.val ∧
    cell.val ≤ col_total.val ∧ col_total.val ≤ grand_total.val ∧
    valid joint ∧ valid row_cond ∧ valid col_cond ∧
    val joint = (cell.val : ℚ) / (grand_total.val : ℚ) ∧
    val row_cond = (cell.val : ℚ) / (row_total.val : ℚ) ∧
    val col_cond = (cell.val : ℚ) / (col_total.val : ℚ)

end TeacherKit.Stats

namespace TeacherKit.Data
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Residual certificate: all five fractions are valid and `residual = y - (slope * x + intercept)` iff `check_residual` returns true. From Data.lean. -/
def _root_.Claims.checked_residual : Prop :=
  ∀ {x y slope intercept residual : fraction.Ratio} {ok : Bool} (_ : data.check_residual x y slope intercept residual = .ok ok),
    ok = true ↔ valid x ∧ valid y ∧ valid slope ∧ valid intercept ∧ valid residual ∧
    val residual = val y - (val slope * val x + val intercept)

/-- LSRL normal-equations certificate: non-empty equal-length slices, all values valid, `n * x_bar = sum xs`, `n * y_bar = sum ys`, `sxx > 0`, `slope * sxx = sxy`, and `y_bar = slope * x_bar + intercept`. From Data.lean. -/
def _root_.Claims.checked_lsrl : Prop :=
  ∀ {xs ys : Slice fraction.Ratio} {x_bar y_bar slope intercept : fraction.Ratio} {ok : Bool} (_ : data.check_lsrl xs ys x_bar y_bar slope intercept = .ok ok),
    ok = true → xs.val ≠ [] ∧ xs.val.length = ys.val.length ∧
    valid x_bar ∧ valid y_bar ∧ valid slope ∧ valid intercept ∧
    (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
    (xs.val.length : ℚ) * val x_bar = sumQ xs.val ∧
    (ys.val.length : ℚ) * val y_bar = sumQ ys.val ∧
    0 < sxxQ (val x_bar) xs.val ∧
    val slope * sxxQ (val x_bar) xs.val = sxyQ (val x_bar) (val y_bar) xs.val ys.val ∧
    val y_bar = val slope * val x_bar + val intercept

/-- Sample-proportion inference & population scaling certificate. From Data.lean. -/
def _root_.Claims.checked_sample_inference : Prop :=
  ∀ {sample_k sample_n pop_size : U128} {p_hat margin lo hi pop_est : fraction.Ratio} {ok : Bool} (_ : data.check_sample_inference sample_k sample_n pop_size p_hat margin lo hi pop_est = .ok ok),
    ok = true → 0 < sample_n.val ∧ sample_k.val ≤ sample_n.val ∧
    valid p_hat ∧ valid margin ∧ valid lo ∧ valid hi ∧ valid pop_est ∧
    val p_hat * (sample_n.val : ℚ) = (sample_k.val : ℚ) ∧
    0 ≤ val margin ∧
    val lo = val p_hat - val margin ∧
    val hi = val p_hat + val margin ∧
    val pop_est * (sample_n.val : ℚ) = (sample_k.val : ℚ) * (pop_size.val : ℚ)

/-- Chart / axis scale and data-range certificate: `ticks > 0`, valid bounds and positive `step`, `min_val + ticks * step = max_val`, and every value in `[min_val, max_val]`. From Data.lean. -/
def _root_.Claims.checked_plot_axis : Prop :=
  ∀ {min_val max_val step : fraction.Ratio} {ticks : U128} {values : Slice fraction.Ratio} {ok : Bool} (_ : data.check_plot_axis min_val max_val step ticks values = .ok ok),
    ok = true → 0 < ticks.val ∧ valid min_val ∧ valid max_val ∧ valid step ∧ 0 < val step ∧
    val min_val + (ticks.val : ℚ) * val step = val max_val ∧
    ∀ v ∈ values.val, valid v ∧ val min_val ≤ val v ∧ val v ≤ val max_val

/-- Histogram / bar-chart bin conservation certificate: `total = binSum bins`. From Data.lean. -/
def _root_.Claims.checked_bin_counts : Prop :=
  ∀ {bins : Slice U128} {total : U128} {ok : Bool} (_ : data.check_bin_counts bins total = .ok ok),
    ok = true → total.val = binSum bins.val

/-- Complete equal-width histogram certificate: positive bin count, valid axis scale `min_val + bins.len * step = max_val` with `step > 0`, every `values[i]` uniquely placed in disjoint bin `bin_of[i]` (`[min + b*step, min + (b+1)*step)` with last bin closed), exact per-bin count `bins[k] = countBin k bin_of`, and `values.len = binSum bins`. From Data.lean. -/
def _root_.Claims.checked_histogram : Prop :=
  ∀ {min_val max_val step : fraction.Ratio} {values : Slice fraction.Ratio} {bin_of bins : Slice U128} {ok : Bool} (_ : data.check_histogram min_val max_val step values bin_of bins = .ok ok),
    ok = true → 0 < bins.val.length ∧ valid min_val ∧ valid max_val ∧ valid step ∧ 0 < val step ∧
    val min_val + (bins.val.length : ℚ) * val step = val max_val ∧
    values.val.length = bin_of.val.length ∧
    (∀ (i : Nat) (hi1 : i < values.val.length) (hi2 : i < bin_of.val.length),
      (bin_of.val[i]'hi2).val < bins.val.length ∧ valid (values.val[i]'hi1) ∧
      val min_val + ((bin_of.val[i]'hi2).val : ℚ) * val step ≤ val (values.val[i]'hi1) ∧
      (if (bin_of.val[i]'hi2).val + 1 = bins.val.length then
        val (values.val[i]'hi1) ≤ val min_val + (((bin_of.val[i]'hi2).val + 1 : Nat) : ℚ) * val step
      else
        val (values.val[i]'hi1) < val min_val + (((bin_of.val[i]'hi2).val + 1 : Nat) : ℚ) * val step)) ∧
    (∀ (k : Nat) (hk : k < bins.val.length),
      (bins.val[k]'hk).val = countBin k bin_of.val) ∧
    values.val.length = binSum bins.val

end TeacherKit.Data

namespace TeacherKit.Series
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

/-- Bounded interval membership certificate: `lo`, `hi`, and `x` are valid, and `b = true` iff `x` lies in the bounded interval with the specified endpoint strictness. From Series.lean. -/
def _root_.Claims.checked_interval_mem : Prop :=
  ∀ {lo hi x : fraction.Ratio} {lo_inc hi_inc b : Bool} (_ : series.check_interval_mem lo lo_inc hi hi_inc x = .ok (.Ok b)),
    valid lo ∧ valid hi ∧ valid x ∧
    (b = true ↔ (if lo_inc then val lo ≤ val x else val lo < val x) ∧
    (if hi_inc then val x ≤ val hi else val x < val hi))

/-- Compound set operation certificate: `result` matches `setOpHolds op in_a in_b`. From Series.lean. -/
def _root_.Claims.checked_compound_op : Prop :=
  ∀ {op : series.SetOp} {in_a in_b result ok : Bool} (_ : series.check_compound_op op in_a in_b result = .ok ok),
    ok = true ↔ result = setOpHolds op in_a in_b

/-- Arithmetic sequence term and sum certificate: all four fractions are valid, `term = a0 + n * d`, and `2 * sum = (n + 1) * (a0 + term)`. From Series.lean. -/
def _root_.Claims.checked_arith_seq : Prop :=
  ∀ {a0 d term sum : fraction.Ratio} {n : U32} {ok : Bool} (_ : series.check_arith_seq a0 d n term sum = .ok ok),
    ok = true → valid a0 ∧ valid d ∧ valid term ∧ valid sum ∧
    val term = val a0 + (n.val : ℚ) * val d ∧
    2 * val sum = ((n.val : ℚ) + 1) * (val a0 + val term)

/-- Geometric sequence term and sum certificate: all four fractions are valid, `term = a0 * r^n`, and `sum` satisfies the `r = 1` or `r ≠ 1` geometric sum identity. From Series.lean. -/
def _root_.Claims.checked_geom_seq : Prop :=
  ∀ {a0 r term sum : fraction.Ratio} {n : U32} {ok : Bool} (_ : series.check_geom_seq a0 r n term sum = .ok ok),
    ok = true → valid a0 ∧ valid r ∧ valid term ∧ valid sum ∧
    val term = val a0 * (val r) ^ n.val ∧
    (if val r = 1 then val sum = ((n.val : ℚ) + 1) * val a0
    else val sum * (1 - val r) = val a0 * (1 - (val r) ^ (n.val + 1)))

/-- Simple interest certificate: all five fractions are valid, `principal`, `rate`, `time` are non-negative, `interest = principal * rate * time`, and `amount = principal + interest`. From Series.lean. -/
def _root_.Claims.checked_simple_interest : Prop :=
  ∀ {principal rate time interest amount : fraction.Ratio} {ok : Bool} (_ : series.check_simple_interest principal rate time interest amount = .ok ok),
    ok = true → valid principal ∧ valid rate ∧ valid time ∧ valid interest ∧ valid amount ∧
    0 ≤ val principal ∧ 0 ≤ val rate ∧ 0 ≤ val time ∧
    val interest = val principal * val rate * val time ∧
    val amount = val principal + val interest

/-- Compound interest certificate: `principal`, `factor`, `amount` are valid, `0 ≤ principal`, `0 < factor`, and `amount = principal * factor^periods`. From Series.lean. -/
def _root_.Claims.checked_compound_interest : Prop :=
  ∀ {principal factor amount : fraction.Ratio} {periods : U32} {ok : Bool} (_ : series.check_compound_interest principal factor periods amount = .ok ok),
    ok = true → valid principal ∧ valid factor ∧ valid amount ∧
    0 ≤ val principal ∧ 0 < val factor ∧
    val amount = val principal * (val factor) ^ periods.val

/-- Function table single-valuedness certificate: `xs` and `ys` have the same length, all entries are valid, and equal `x` entries map to equal `y` entries. From Series.lean. -/
def _root_.Claims.checked_function_table : Prop :=
  ∀ {xs ys : Slice fraction.Ratio} {ok : Bool} (_ : series.check_function_table xs ys = .ok ok),
    ok = true → xs.val.length = ys.val.length ∧
    (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
    ∀ i j (hi : i < xs.val.length) (hj : j < xs.val.length)
    (hi' : i < ys.val.length) (hj' : j < ys.val.length),
    val (xs.val[i]'hi) = val (xs.val[j]'hj) →
    val (ys.val[i]'hi') = val (ys.val[j]'hj')

/-- Average rate of change certificate: all five fractions are valid, `x1 ≠ x2`, and `y2 - y1 = rate * (x2 - x1)`. From Series.lean. -/
def _root_.Claims.checked_avg_rate : Prop :=
  ∀ {x1 y1 x2 y2 rate : fraction.Ratio} {ok : Bool} (_ : series.check_avg_rate x1 y1 x2 y2 rate = .ok ok),
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid rate ∧
    val x1 ≠ val x2 ∧ val y2 - val y1 = val rate * (val x2 - val x1)

/-- Affine model certificate: all four fractions are valid and `total = rate * x + base` iff `check_affine_model` returns true. From Series.lean. -/
def _root_.Claims.checked_affine_model : Prop :=
  ∀ {rate x base total : fraction.Ratio} {ok : Bool} (_ : series.check_affine_model rate x base total = .ok ok),
    ok = true ↔ valid rate ∧ valid x ∧ valid base ∧ valid total ∧
    val total = val rate * val x + val base

end TeacherKit.Series

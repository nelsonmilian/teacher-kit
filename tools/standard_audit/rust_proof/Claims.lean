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

/-!
# What is claimed about the Rust engine

Each claim below is one statement with its meaning in plain words above it. Proved.lean proves every one of
them from the theorem of the same content in the file named in its comment, and Lean's comparator checks
that each proof is a proof of exactly the statement written here.

A claim is stated in the namespace of the file it comes from. Names under `school` refer to the
Rust functions as Aeneas translated them. The earlier linear proofs use `rational`, the mathematical
model. The last six claims cover the interface for exact numbers and Rust's own fractions. The last
one starts at the public Rust reader and describes the answer and typed teaching route on return.
The general reader and the conversion of typed moves into displayed text are outside this statement.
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

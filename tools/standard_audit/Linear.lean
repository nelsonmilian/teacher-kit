/-
A small executable checker, independent of the Rust implementation.
The soundness proof is parametric in a linearly ordered field. The driver
reads a postfix expression tree for each side of each serialized line.
Run with Lean 4.26.0. No Mathlib or native_decide.
-/
import Init

namespace Linear
open Lean.Grind Field.IsOrdered

inductive Rel where
  | eq | lt | le | gt | ge
  deriving DecidableEq, Repr

def Rel.rev : Rel → Rel
  | .eq => .eq
  | .lt => .gt
  | .le => .ge
  | .gt => .lt
  | .ge => .le

structure Aff (R : Type) where
  a : R
  b : R
  deriving DecidableEq, Repr

structure Row (R : Type) where
  lhs : Aff R
  op : Rel
  rhs : Aff R
  deriving DecidableEq, Repr

inductive Move (R : Type) where
  | swap
  | add (n : R)
  | subtract (n : R)
  | subtractFrom (n : R)
  | multiply (n : R)
  | divide (n : R)
  deriving Repr

structure Step (R : Type) where
  move : Move R
  after : Row R
  deriving Repr

inductive Shade (R : Type) where
  | none
  | ray (atPoint : R) (left closed : Bool)
  deriving DecidableEq, Repr

structure Answer (R : Type) where
  op : Rel
  bound : R
  shade : Shade R
  deriving Repr

variable {R : Type} [Field R] [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R]
  [OrderedRing R]

def Rel.test (l r : R) : Rel → Prop
  | .eq => l = r
  | .lt => l < r
  | .le => l ≤ r
  | .gt => r < l
  | .ge => r ≤ l

def Aff.eval (f : Aff R) (x : R) := f.a * x + f.b

def Row.holds (s : Row R) (x : R) := s.op.test (s.lhs.eval x) (s.rhs.eval x)

-- One transformation of both sides. Any negative scale reverses the order.
def Aff.map (k d : R) (f : Aff R) : Aff R := ⟨f.a*k, f.b*k+d⟩

def Row.swap (s : Row R) : Row R := ⟨s.rhs, s.op.rev, s.lhs⟩

variable [DecidableLT R] [DecidableEq R]

def Row.map (s : Row R) (k d : R) : Row R :=
  ⟨s.lhs.map k d, if k < 0 then s.op.rev else s.op, s.rhs.map k d⟩

omit [DecidableEq R] [DecidableLT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem swap_iff (s : Row R) (x : R) : s.swap.holds x ↔ s.holds x := by
  cases s with
  | mk a op b =>
    cases op <;> simp only [Row.holds, Row.swap, Rel.test, Rel.rev]
    exact eq_comm

omit [DecidableEq R] [DecidableLT R] [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem eval_map (f : Aff R) (k d x : R) : (f.map k d).eval x = f.eval x * k + d := by
  simp only [Aff.map, Aff.eval]
  grind

omit [DecidableEq R] [DecidableLT R] in
theorem shift_iff (a b d : R) (op : Rel) :
    op.test (a+d) (b+d) ↔ op.test a b := by
  cases op <;> simp only [Rel.test] <;> grind

omit [DecidableEq R] in
theorem scale_iff (a b k : R) (op : Rel) (nz : k ≠ 0) :
    (if k < 0 then op.rev else op).test (a*k) (b*k) ↔ op.test a b := by
  split
  next neg =>
    cases op <;> simp only [Rel.rev, Rel.test]
    · grind
    · exact mul_lt_mul_iff_of_neg_right neg
    · exact mul_le_mul_iff_of_neg_right neg
    · exact mul_lt_mul_iff_of_neg_right neg
    · exact mul_le_mul_iff_of_neg_right neg
  next nonneg =>
    have pos : 0 < k := by grind
    cases op <;> simp only [Rel.test]
    · grind
    · exact mul_lt_mul_iff_of_pos_right pos
    · exact mul_le_mul_iff_of_pos_right pos
    · exact mul_lt_mul_iff_of_pos_right pos
    · exact mul_le_mul_iff_of_pos_right pos

omit [DecidableEq R] in
theorem map_iff (s : Row R) (k d x : R) (nz : k ≠ 0) :
    (s.map k d).holds x ↔ s.holds x := by
  simp only [Row.holds, Row.map, eval_map, shift_iff, scale_iff _ _ _ _ nz]

def applyMove (s : Row R) : Move R → Option (Row R)
  | .swap => some s.swap
  | .add n => some (s.map 1 n)
  | .subtract n => some (s.map 1 (-n))
  | .subtractFrom n => some (s.map (-1) n)
  | .multiply n => if n = 0 then none else some (s.map n 0)
  | .divide n => if n = 0 then none else some (s.map n⁻¹ 0)

theorem move_sound {s t : Row R} {m : Move R} (h : applyMove s m = some t) (x : R) :
    s.holds x ↔ t.holds x := by
  cases m <;> simp only [applyMove] at h
  · cases h; exact (swap_iff s x).symm
  · cases h; exact (map_iff s _ _ x (by grind)).symm
  · cases h; exact (map_iff s _ _ x (by grind)).symm
  · cases h; exact (map_iff s _ _ x (by grind)).symm
  · split at h
    · contradiction
    · cases h; exact (map_iff s _ _ x (by assumption)).symm
  · split at h
    · contradiction
    · cases h; exact (map_iff s _ _ x (by intro hz; have := Field.inv_eq_zero_iff.mp hz; contradiction)).symm


def Rel.diagram (b : R) : Rel → Shade R
  | .eq => .none
  | .lt => .ray b true false
  | .le => .ray b true true
  | .gt => .ray b false false
  | .ge => .ray b false true

-- A point answer has no ray. Each inequality must specify the whole ray,
-- including whether the endpoint is a solution.
def Answer.contains (goal : Answer R) (x : R) : Prop :=
  match goal.shade with
  | .none => x = goal.bound
  | .ray p true false => x < p
  | .ray p true true => x ≤ p
  | .ray p false false => p < x
  | .ray p false true => p ≤ x

def Answer.row (goal : Answer R) : Row R := ⟨⟨1,0⟩,goal.op,⟨0,goal.bound⟩⟩

def accepts (goal : Answer R) (s : Row R) : List (Step R) → Bool
  | [] => decide (s = goal.row) && decide (goal.shade = goal.op.diagram goal.bound)
  | step :: rest => decide (applyMove s step.move = some step.after) && accepts goal step.after rest

/-- Each accepted transcript proves the entire solution set in both
    directions, for every test value. The diagram denotes that same set. -/
theorem accepts_sound {s : Row R} {goal : Answer R} {steps : List (Step R)}
    (h : accepts goal s steps = true) (x : R) :
    (s.holds x ↔ goal.op.test x goal.bound) ∧ (s.holds x ↔ goal.contains x) := by
  induction steps generalizing s with
  | nil =>
    simp only [accepts, Bool.and_eq_true, decide_eq_true_eq] at h
    rcases h with ⟨rfl,hd⟩
    have ending : goal.row.holds x ↔ goal.op.test x goal.bound := by
      simp only [Answer.row, Row.holds, Aff.eval]
      have hx : (1:R)*x+0 = x := by grind
      have hb : (0:R)*x+goal.bound = goal.bound := by grind
      rw [hx,hb]
    refine ⟨ending, ending.trans ?_⟩
    unfold Answer.contains
    rw [hd]
    cases goal.op <;> rfl
  | cons st rest ih =>
    simp only [accepts, Bool.and_eq_true, decide_eq_true_eq] at h
    have eqv := move_sound h.1 x
    have next := ih h.2
    exact ⟨eqv.trans next.1, eqv.trans next.2⟩

-- Independent elimination: collect the coefficient of the unknown on the
-- left and the constants on the right without guessing a candidate root.
def Row.slope (s : Row R) := s.lhs.a - s.rhs.a
def Row.delta (s : Row R) := s.rhs.b - s.lhs.b

omit [DecidableEq R] [DecidableLT R] in
theorem gap (s : Row R) (x : R) :
    s.holds x ↔ s.op.test (x * s.slope) s.delta := by
  cases s with
  | mk a op b =>
    cases op <;> simp only [Row.holds, Row.slope, Row.delta, Aff.eval, Rel.test] <;> grind

omit [DecidableEq R] [DecidableLT R] in
theorem constant_iff (s : Row R) (h : s.slope = 0) (x : R) :
    s.holds x ↔ s.op.test 0 s.delta := by
  rw [gap, h, show x * 0 = 0 by grind]

def Row.solve (s : Row R) : Answer R :=
  let op := if s.slope < 0 then s.op.rev else s.op
  let b := s.delta / s.slope
  ⟨op,b,op.diagram b⟩

omit [DecidableEq R] in
theorem solve_iff (s : Row R) (nz : s.slope ≠ 0) (x : R) :
    s.holds x ↔ s.solve.op.test x s.solve.bound := by
  have ni : s.slope⁻¹ ≠ 0 := fun h => nz (Field.inv_eq_zero_iff.mp h)
  have simplify : x * s.slope * s.slope⁻¹ = x := by grind
  rw [gap, ← scale_iff _ _ _ _ ni, simplify]
  simp only [Row.solve, Field.div_eq_mul_inv, inv_neg_iff]

-- A normalized two-step construction suffices for any of the classroom
-- forms with a nonzero coefficient and the unknown on only one side.
def leftRoute (s : Row R) : List (Step R) :=
  let moved := s.map 1 (-s.lhs.b)
  [⟨.subtract s.lhs.b, moved⟩, ⟨.divide s.lhs.a, moved.map s.lhs.a⁻¹ 0⟩]

theorem left_complete (s : Row R) (nz : s.lhs.a ≠ 0) (c : s.rhs.a = 0) :
    accepts s.solve s (leftRoute s) = true := by
  have slope : s.slope = s.lhs.a := by simp only [Row.slope, c]; grind
  have one : ¬(1:R) < 0 := by grind
  simp only [accepts, leftRoute, applyMove, if_neg nz, Bool.and_eq_true, decide_eq_true_eq,
    Answer.row, Row.solve, Row.map, Aff.map, if_neg one, inv_neg_iff, slope, Row.delta, c,
    Field.div_eq_mul_inv]
  grind

theorem right_complete (s : Row R) (nz : s.rhs.a ≠ 0) (c : s.lhs.a = 0) :
    accepts s.swap.solve s (⟨.swap, s.swap⟩ :: leftRoute s.swap) = true := by
  simp only [accepts, applyMove, decide_true, Bool.true_and]
  exact left_complete s.swap nz c

-- Normalize syntax without taking the calculated coefficients on trust.
-- A divisor has to be a nonzero constant. A product must have a constant
-- factor. Evaluation is partial, so 0/0 cannot be silently defined.
inductive Binary where
  | add | sub | mul | div

inductive Expr (R : Type) where
  | x
  | lit (n : R)
  | binary (op : Binary) (left right : Expr R)

def Binary.eval (op : Binary) (a b : R) : Option R :=
  match op with
  | .add => some (a + b)
  | .sub => some (a - b)
  | .mul => some (a * b)
  | .div => if b = 0 then none else some (a / b)

def Binary.normalize (op : Binary) (l r : Aff R) : Option (Aff R) :=
  match op with
  | .add => some ⟨l.a+r.a,l.b+r.b⟩
  | .sub => some ⟨l.a-r.a,l.b-r.b⟩
  | .mul =>
    if l.a = 0 then some ⟨r.a*l.b,r.b*l.b⟩
    else if r.a = 0 then some ⟨l.a*r.b,l.b*r.b⟩
    else none
  | .div =>
    if r.a = 0 ∧ r.b ≠ 0 then some ⟨l.a/r.b,l.b/r.b⟩
    else none

def Expr.eval (x : R) : Expr R → Option R
  | .x => some x
  | .lit n => some n
  | .binary op a b => (a.eval x).bind fun l => (b.eval x).bind (op.eval l)

def Expr.normalize : Expr R → Option (Aff R)
  | .x => some ⟨1,0⟩
  | .lit n => some ⟨0,n⟩
  | .binary op a b => a.normalize.bind fun l => b.normalize.bind (op.normalize l)

omit [DecidableLT R] [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem binary_sound {op : Binary} {l r t : Aff R} (h : op.normalize l r = some t) (x : R) :
    op.eval (l.eval x) (r.eval x) = some (t.eval x) := by
  cases op <;> simp only [Binary.normalize] at h
  · cases h; simp only [Binary.eval, Aff.eval, Option.some.injEq]; grind
  · cases h; simp only [Binary.eval, Aff.eval, Option.some.injEq]; grind
  · split at h
    · cases h; simp only [Binary.eval, Aff.eval, Option.some.injEq]; grind
    · split at h
      · cases h; simp only [Binary.eval, Aff.eval, Option.some.injEq]; grind
      · contradiction
  · split at h
    · cases h
      have nonzero : r.a*x + r.b ≠ 0 := by grind
      simp only [Binary.eval, Aff.eval, if_neg nonzero]
      grind
    · contradiction

omit [DecidableLT R] [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem normalize_sound {e : Expr R} {f : Aff R} (h : e.normalize = some f) (x : R) :
    e.eval x = some (f.eval x) := by
  induction e generalizing f with
  | x => simp only [Expr.normalize] at h; cases h; simp only [Expr.eval, Aff.eval, Option.some.injEq]; grind
  | lit n => simp only [Expr.normalize] at h; cases h; simp only [Expr.eval, Aff.eval, Option.some.injEq]; grind
  | binary op a b l r =>
    simp only [Expr.normalize, Option.bind_eq_some_iff] at h
    rcases h with ⟨al,ha,bl,hb,hop⟩
    simp only [Expr.eval,l ha,r hb,Option.bind_some]
    exact binary_sound hop x

structure Source (R : Type) where
  lhs : Expr R
  op : Rel
  rhs : Expr R

def Source.row (s : Source R) : Option (Row R) :=
  s.lhs.normalize.bind fun l => s.rhs.normalize.bind fun r => some ⟨l,s.op,r⟩

def Source.holds (s : Source R) (x : R) : Prop :=
  ∃ a b, s.lhs.eval x = some a ∧ s.rhs.eval x = some b ∧ s.op.test a b

omit [DecidableLT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem source_iff {p : Source R} {s : Row R} (h : p.row = some s) (x : R) :
    p.holds x ↔ s.holds x := by
  simp only [Source.row, Option.bind_eq_some_iff] at h
  rcases h with ⟨l,hl,r,hr,hs⟩
  cases hs
  simp [Source.holds, Row.holds, normalize_sound hl x, normalize_sound hr x]

theorem certificate_sound {p : Source R} {s : Row R} {goal : Answer R}
    {steps : List (Step R)} (read : p.row = some s) (h : accepts goal s steps = true) (x : R) :
    (p.holds x ↔ goal.op.test x goal.bound) ∧ (p.holds x ↔ goal.contains x) := by
  rw [source_iff read]
  exact accepts_sound h x

-- Interpret the rational numbers in the executable trace in an arbitrary
-- ordered field. Only coefficients are rational. The input x is unrestricted.
attribute [local instance] Semiring.natCast Ring.intCast

def embed (q : Rat) : R := (q.num : R) / (q.den : R)

section Cast
omit [DecidableLT R] [DecidableEq R]

theorem den_pos (q : Rat) : (0:R) < (q.den : R) :=
  OrderedRing.pos_natCast_of_pos _ (Nat.pos_of_ne_zero q.den_nz)

theorem embed_mk (n : Int) (d : Nat) (h : d ≠ 0) :
    embed (mkRat n d) = (n:R) / (d:R) := by
  let q := mkRat n d
  have hq : q.num * (d : Int) = n * (q.den : Int) :=
    (Rat.mkRat_eq_iff q.den_nz h).mp (Rat.mkRat_self q)
  have e := congrArg (fun v : Int => (v:R)) hq
  simp only [Ring.intCast_mul, Ring.intCast_natCast] at e
  have hd : (0:R) < (d:R) := OrderedRing.pos_natCast_of_pos _ (Nat.pos_of_ne_zero h)
  have hn := den_pos (R := R) q
  change (q.num : R) / (q.den : R) = _
  simp only [Field.div_eq_mul_inv]
  have equ := congrArg (fun v : R => v * (d:R)⁻¹ * (q.den:R)⁻¹) e
  grind

theorem embed_add (a b : Rat) : embed (a+b) = (embed a : R) + embed b := by
  rw [Rat.add_def', embed_mk _ _ (Nat.mul_ne_zero a.den_nz b.den_nz)]
  simp only [embed, Ring.intCast_add, Ring.intCast_mul, Ring.intCast_natCast,
             Semiring.natCast_mul, Field.div_eq_mul_inv, Field.inv_mul]
  have := den_pos (R := R) a
  have := den_pos (R := R) b
  grind

theorem embed_mul (a b : Rat) : embed (a*b) = (embed a : R) * embed b := by
  rw [Rat.mul_def', embed_mk _ _ (Nat.mul_ne_zero a.den_nz b.den_nz)]
  simp only [embed, Ring.intCast_mul, Semiring.natCast_mul, Field.div_eq_mul_inv, Field.inv_mul]
  grind

omit [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem embed_zero : embed 0 = (0:R) := by
  change ((0:Int):R) / ((1:Nat):R) = 0
  rw [Ring.intCast_zero, Field.div_eq_mul_inv, Semiring.zero_mul]

omit [LE R] [LT R] [Std.IsLinearOrder R] [Std.LawfulOrderLT R] [OrderedRing R] in
theorem embed_one : embed 1 = (1:R) := by
  change ((1:Int):R) / ((1:Nat):R) = 1
  rw [Ring.intCast_one, Semiring.natCast_one, Field.div_eq_mul_inv, Field.inv_one, Semiring.one_mul]

theorem embed_neg (a : Rat) : embed (-a) = -(embed a : R) := by
  have h : (embed (-a) : R) + embed a = 0 := by
    rw [← embed_add, Rat.neg_add_cancel, embed_zero]
  grind

theorem embed_sub (a b : Rat) : embed (a-b) = (embed a : R) - embed b := by
  rw [Rat.sub_eq_add_neg, embed_add, embed_neg, Ring.sub_eq_add_neg]

theorem embed_inv (a : Rat) : embed a⁻¹ = (embed a : R)⁻¹ := by
  by_cases z : a = 0
  · rw [z, Rat.inv_zero, embed_zero, Field.inv_zero]
  apply Field.eq_inv_of_mul_eq_one
  rw [← embed_mul, Rat.mul_comm, Rat.mul_inv_cancel _ z, embed_one]

theorem embed_div (a b : Rat) : embed (a/b) = (embed a : R) / embed b := by
  rw [Rat.div_def, embed_mul, embed_inv, Field.div_eq_mul_inv]

theorem embed_eq_zero (a : Rat) : (embed a : R) = 0 ↔ a = 0 := by
  constructor
  · intro h
    apply Classical.byContradiction
    intro nz
    have hi : (embed a : R) * embed a⁻¹ = 1 := by rw [← embed_mul, Rat.mul_inv_cancel _ nz, embed_one]
    rw [h, Semiring.zero_mul] at hi
    exact Field.zero_ne_one hi
  · intro h; rw [h, embed_zero]

theorem embed_lt_zero (a : Rat) : (embed a : R) < 0 ↔ a < 0 := by
  have ha := den_pos (R := R) a
  rw [← mul_lt_mul_iff_of_pos_right ha, Semiring.zero_mul]
  have cancel : embed a * (a.den : R) = (a.num : R) := by
    simp only [embed, Field.div_eq_mul_inv]; grind
  rw [cancel, Rat.lt_iff]
  change (a.num : R) < 0 ↔ a.num * (1:Int) < (0:Int) * (a.den : Int)
  rw [Int.mul_one,Int.zero_mul]
  exact ⟨fun h => OrderedRing.lt_of_intCast_lt_intCast (R := R) _ _ (by rwa [Ring.intCast_zero]),
         OrderedRing.neg_intCast_of_neg _⟩

end Cast

def Aff.over (f : Aff Rat) : Aff R := ⟨embed f.a, embed f.b⟩
def Row.over (s : Row Rat) : Row R := ⟨s.lhs.over, s.op, s.rhs.over⟩
def Expr.over : Expr Rat → Expr R
  | .x => .x
  | .lit n => .lit (embed n)
  | .binary op a b => .binary op a.over b.over

def Source.over (p : Source Rat) : Source R := ⟨p.lhs.over, p.op, p.rhs.over⟩

def Move.over : Move Rat → Move R
  | .swap => .swap
  | .add n => .add (embed n)
  | .subtract n => .subtract (embed n)
  | .subtractFrom n => .subtractFrom (embed n)
  | .multiply n => .multiply (embed n)
  | .divide n => .divide (embed n)

def Step.over (s : Step Rat) : Step R := ⟨s.move.over, s.after.over⟩

def Shade.over : Shade Rat → Shade R
  | .none => .none
  | .ray n left closed => .ray (embed n) left closed

def Answer.over (g : Answer Rat) : Answer R := ⟨g.op, embed g.bound, g.shade.over⟩

omit [DecidableLT R] in
theorem normalize_over (e : Expr Rat) :
    (e.over : Expr R).normalize = e.normalize.map Aff.over := by
  induction e with
  | x => simp only [Expr.over,Expr.normalize,Aff.over,Option.map_some,embed_one,embed_zero]
  | lit n => simp only [Expr.over,Expr.normalize,Aff.over,Option.map_some,embed_zero]
  | binary op a b left right =>
    simp only [Expr.over, Expr.normalize, left, right]
    cases a.normalize with
    | none => rfl
    | some l =>
      cases b.normalize with
      | none => rfl
      | some r =>
        cases op <;> simp only [Option.map_some,Option.bind_some,Binary.normalize,Aff.over,
          ne_eq,embed_eq_zero,embed_add,embed_sub]
        all_goals split <;> (try split) <;> first | rfl | simp only [Option.map_some,Aff.over,embed_mul,embed_div]

omit [DecidableLT R] in
theorem source_over {p : Source Rat} {s : Row Rat} (h : p.row = some s) :
    (p.over : Source R).row = some s.over := by
  simp only [Source.row,Option.bind_eq_some_iff] at h
  rcases h with ⟨a,ha,b,hb,hs⟩
  cases hs
  simp only [Source.over,Source.row,normalize_over,ha,hb,Option.map_some,Option.bind_some,Row.over]

omit [DecidableEq R] in
theorem map_over (s : Row Rat) (k d : Rat) :
    (s.over : Row R).map (embed k) (embed d) = (s.map k d).over := by
  simp only [Row.over, Aff.over, Row.map, Aff.map, embed_mul, embed_add, embed_lt_zero]

theorem move_over (s : Row Rat) (m : Move Rat) :
    applyMove (s.over : Row R) m.over = (applyMove s m).map Row.over := by
  cases m with
  | swap => rfl
  | add n => simpa only [applyMove,Move.over,Option.map_some,embed_one] using
               congrArg some (map_over (R := R) s 1 n)
  | subtract n => simpa only [applyMove,Move.over,Option.map_some,embed_one,embed_neg] using
                    congrArg some (map_over (R := R) s 1 (-n))
  | subtractFrom n => simpa only [applyMove,Move.over,Option.map_some,embed_one,embed_neg] using
                        congrArg some (map_over (R := R) s (-1) n)
  | multiply n =>
    simp only [Move.over,applyMove,embed_eq_zero]
    split
    · rfl
    · simpa only [Option.map_some,embed_zero] using congrArg some (map_over (R := R) s n 0)
  | divide n =>
    simp only [Move.over,applyMove,embed_eq_zero]
    split
    · rfl
    · simpa only [Option.map_some,embed_zero,embed_inv] using congrArg some (map_over (R := R) s n⁻¹ 0)

theorem accepts_over {s : Row Rat} {g : Answer Rat} {steps : List (Step Rat)}
    (h : accepts g s steps = true) :
    accepts (g.over : Answer R) s.over (steps.map Step.over) = true := by
  induction steps generalizing s with
  | nil =>
    simp only [accepts,Bool.and_eq_true,decide_eq_true_eq] at h
    rcases h with ⟨rfl,diagram⟩
    simp only [List.map_nil,accepts,Bool.and_eq_true,decide_eq_true_eq,
      Row.over,Aff.over,Answer.row,Answer.over,embed_one,embed_zero,diagram,true_and]
    cases g.op <;> rfl
  | cons st rest ih =>
    simp only [accepts,Bool.and_eq_true,decide_eq_true_eq] at h
    simp only [List.map_cons,Step.over,accepts,move_over,h.1,Option.map_some,decide_true,
      Bool.true_and]
    exact ih h.2

/-- Executable acceptance over the rationals implies both directions of
    membership for every value x in any linearly ordered field. The same
    interpretation covers the original expressions and the complete ray. -/
theorem rational_certificate_sound {p : Source Rat} {s : Row Rat} {g : Answer Rat}
    {steps : List (Step Rat)} (read : p.row = some s) (h : accepts g s steps = true) (x : R) :
    (p.over.holds x ↔ g.op.test x (embed g.bound)) ∧ (p.over.holds x ↔ g.over.contains x) :=
  certificate_sound (source_over read) (accepts_over h) x


-- Constant comparisons have no point or ray. A zero slope can give
-- either all real numbers or the empty set.
def constantAccepts (s : Row Rat) (all : Bool) : Bool :=
  decide (s.slope = 0) && decide (all = match s.op with
    | .eq => decide (s.delta = 0)
    | .lt => decide (0 < s.delta)
    | .le => decide (0 ≤ s.delta)
    | .gt => decide (s.delta < 0)
    | .ge => decide (s.delta ≤ 0))

omit [DecidableLT R] [DecidableEq R] in
theorem embed_pos (q : Rat) : 0 < (embed q : R) ↔ 0 < q := by
  have a : 0 < (embed q : R) ↔ -(embed q : R) < 0 := by grind
  have b : 0 < q ↔ -q < 0 := by grind
  rw [a,← embed_neg,embed_lt_zero,← b]

omit [DecidableLT R] in
theorem rational_constant_sound {p : Source Rat} {s : Row Rat} {all : Bool}
    (read : p.row = some s) (h : constantAccepts s all = true) (x : R) :
    p.over.holds x ↔ all = true := by
  simp only [constantAccepts,Bool.and_eq_true,decide_eq_true_eq] at h
  have slope : (s.over : Row R).slope = 0 := by
    simp only [Row.slope,Row.over,Aff.over,← embed_sub,embed_eq_zero]
    exact h.1
  have delta : (s.over : Row R).delta = embed s.delta := by
    simp only [Row.delta,Row.over,Aff.over,embed_sub]
  rw [source_iff (source_over read), constant_iff _ slope, delta, h.2]
  change s.op.test 0 (embed s.delta : R) ↔ _
  cases s.op <;> simp only [Rel.test,decide_eq_true_eq]
  · rw [eq_comm,embed_eq_zero]
  · exact embed_pos _
  · have := embed_lt_zero (R := R) s.delta
    grind
  · exact embed_lt_zero _
  · have := embed_pos (R := R) s.delta
    grind

#print axioms rational_certificate_sound
#print axioms rational_constant_sound
#print axioms normalize_sound
#print axioms certificate_sound

#print axioms accepts_sound
#print axioms solve_iff
#print axioms constant_iff
#print axioms left_complete
#print axioms right_complete
end Linear

-- A flat data protocol, never Lean source. Rows include both expressions, with
-- grouping retained in postfix order. Every after-line and the final answer are checked afresh.
namespace Decode
open Linear

def number (s : String) : Option Rat := do
  match s.splitOn "/" with
  | [num] => return (← num.toInt? : Int)
  | [num, den] =>
    let a ← num.toInt?
    let b ← den.toNat?
    guard (b ≠ 0)
    return (a : Rat) / (b : Rat)
  | _ => none

def sign : String → Option Rel
  | "=" => some .eq
  | "<" => some .lt
  | "<=" => some .le
  | ">" => some .gt
  | ">=" => some .ge
  | _ => none

def push (stack : List (Expr Rat)) (token : String) : Option (List (Expr Rat)) := do
  let applyBin (op : Binary) := do
    let b :: a :: more := stack | none
    some (Expr.binary op a b :: more)
  match token with
  | "X" => return .x :: stack
  | "neg" =>
    let a :: rest := stack | none
    return .binary .sub (.lit 0) a :: rest
  | "+" => applyBin .add
  | "-" => applyBin .sub
  | "*" => applyBin .mul
  | "/" => applyBin .div
  | n => return .lit (← number n) :: stack

def expression (ts : List String) : Option (Expr Rat) := do
  let [e] ← ts.foldlM push [] | none
  return e

def row (ts : List String) : Option (Row Rat) := do
  let op :: rest := ts | none
  let left := rest.takeWhile (· != ";")
  let right := rest.drop (left.length + 1)
  let source : Source Rat := ⟨← expression left, ← sign op, ← expression right⟩
  source.row

def move (action n : String) : Option (Move Rat) := do
  match action with
  | "swap" => guard (n = "_"); return .swap
  | "add" => return .add (← number n)
  | "subtract" => return .subtract (← number n)
  | "subtract_from" => return .subtractFrom (← number n)
  | "multiply" => return .multiply (← number n)
  | "divide" => return .divide (← number n)
  | _ => none

def step (s : String) : Option (Step Rat) := do
  let act :: n :: rest := s.splitOn " " | none
  return ⟨← move act n, ← row rest⟩

def answer : List String → Option (Answer Rat)
  | [op,n,"none"] => do return ⟨← sign op, ← number n, .none⟩
  | [op,n,p,direction,dot] => do
    guard (direction = "left" ∨ direction = "right")
    guard (dot = "open" ∨ dot = "closed")
    return ⟨← sign op, ← number n, .ray (← number p) (direction == "left") (dot == "closed")⟩
  | _ => none

def check (s : String) : Option Bool := do
  let start :: rest := s.splitOn " | " | none
  let last :: moves := rest.reverse | none
  let initial ← row (start.splitOn " ")
  if last = "all" ∨ last = "empty" then
    guard moves.isEmpty
    return constantAccepts initial (last == "all")
  let goal ← answer (last.splitOn " ")
  let steps ← moves.reverse.mapM step
  return accepts goal initial steps

end Decode

def main : IO Unit := do
  let stdin ← IO.getStdin
  let mut count := 0
  let mut rejected := 0
  repeat
    let text ← stdin.getLine
    if text.isEmpty then break
    count := count + 1
    if Decode.check text.trim != some true then
      rejected := rejected + 1
      if rejected ≤ 10 then IO.println s!"Rejected line {count}"
  IO.println s!"Certificates {count}, rejected {rejected}"
  if count == 0 || rejected > 0 then throw (IO.userError "Missing or invalid certificates")

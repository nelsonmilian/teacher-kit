import CheckedSteps

/-! The function that finds the answer and the step checker are right for every implementation of
numbers that is exact, not only for the mathematical fractions the other proofs put in that place. -/

namespace TeacherKit.AnyNumber
open Linear Aeneas.Std school TeacherKit.Wire TeacherKit.Check
open TeacherKit.Elimination (sign)
open GradeSeven (constantTruth)
open TeacherKit.Reflected (rel)

variable {N E : Type}

/-- What an implementation of numbers owes the proofs. `valid` says which values it stands behind and
`val` says which fraction a value means. Whatever an operation returns on valid values is valid and means
the exact result. Nothing is asked of an operation that does not return. -/
structure Sound (I : lesson.Number N E) (same : core.cmp.PartialEq N N) (valid : N → Prop) (val : N → ℚ) :
    Prop where
  sub : ∀ {a b c}, valid a → valid b → I.ScalarInst.coreopsarithSubInst.sub a b = .ok c →
    valid c ∧ val c = val a - val b
  add : ∀ {a b c}, valid a → valid b → I.coreopsarithAddInst.add a b = .ok c →
    valid c ∧ val c = val a + val b
  mul : ∀ {a b c}, valid a → valid b → I.coreopsarithMulInst.mul a b = .ok c →
    valid c ∧ val c = val a * val b
  neg : ∀ {a c}, valid a → I.coreopsarithNegInst.neg a = .ok c → valid c ∧ val c = -val a
  clone : ∀ {a c}, valid a → I.corecloneCloneInst.clone a = .ok c → valid c ∧ val c = val a
  natural : ∀ {n c}, I.natural n = .ok c → valid c ∧ val c = n.val
  cmp_zero : ∀ {a o}, valid a → I.ScalarInst.cmp_zero a = .ok o →
    o = if val a < 0 then .lt else if val a = 0 then .eq else .gt
  quotient : ∀ {a b r}, valid a → valid b → I.ScalarInst.quotient a b = .ok r →
    match r with
    | .Ok c => val b ≠ 0 ∧ valid c ∧ val c = val a / val b
    | .Err _ => val b = 0
  same : ∀ {a b r}, valid a → valid b → same.eq a b = .ok r → r = decide (val a = val b)

/-- The mathematical fractions of the other proofs are such an implementation. -/
theorem model : Sound rational numberEq (fun _ => True) id := by
  refine ⟨?_,?_,?_,?_,?_,?_,?_,?_,?_⟩ <;> intros <;>
    simp_all [rational, numberEq, Elimination.exact, Reflected.exactSub, BuiltinClone]
  rename_i a b r h
  subst h
  by_cases hb : b = 0 <;> simp [hb]

/-- The implementation follows the model: whatever it returns is valid and is what the model returns,
read through `f`. -/
def Sim {α β : Type} (ok : α → Prop) (f : α → β) (r : Result α) (m : Result β) : Prop :=
  ∀ a, r = .ok a → ok a ∧ m = .ok (f a)

theorem Sim.bind {α β γ δ : Type} {okA : α → Prop} {fA : α → β} {okC : γ → Prop} {fC : γ → δ}
    {r : Result α} {m : Result β} {k : α → Result γ} {k' : β → Result δ}
    (h : Sim okA fA r m) (hk : ∀ a, okA a → Sim okC fC (k a) (k' (fA a))) :
    Sim okC fC (r >>= k) (m >>= k') := by
  intro c hc
  cases r with
  | ret a =>
    obtain ⟨oa, hm⟩ := h a rfl
    subst hm
    simpa using hk a oa c (by simpa using hc)
  | vis i k => simp [vis_not_ok] at hc
  | div => simp [div_not_ok] at hc

theorem Sim.pure {α β : Type} {ok : α → Prop} {f : α → β} {a : α} {b : β} (oa : ok a) (e : f a = b) :
    Sim ok f (.ok a) (.ok b) := by
  intro c hc
  rw [Result.ok.injEq] at hc
  subst hc
  exact ⟨oa, by rw [e]⟩

/-- A step that has already returned on both sides is passed over. -/
theorem Sim.bind_ok {α β γ δ : Type} {okC : γ → Prop} {fC : γ → δ} {a : α} {b : β} {k : α → Result γ}
    {k' : β → Result δ} (h : Sim okC fC (k a) (k' b)) : Sim okC fC (Result.ok a >>= k) (Result.ok b >>= k') := by
  simpa using h

theorem Sim.same {α : Type} (r : Result α) : Sim (fun _ => True) id r r := fun _ h => ⟨trivial, h⟩

/-- A value of the implementation read as the fraction it means, part by part. -/
def affine (val : N → ℚ) (l : Affine N) : Affine ℚ := ⟨val l.a, val l.b⟩

def ValidAffine (valid : N → Prop) (l : Affine N) : Prop := valid l.a ∧ valid l.b

def lineOf (val : N → ℚ) (l : replay.Line N) : replay.Line ℚ := ⟨affine val l.left, l.sign, affine val l.right⟩

def ValidLine (valid : N → Prop) (l : replay.Line N) : Prop := ValidAffine valid l.left ∧ ValidAffine valid l.right

def actionOf (val : N → ℚ) : replay.Action N → replay.Action ℚ
  | .Swap => .Swap
  | .Simplify => .Simplify
  | .SubtractTerm n => .SubtractTerm (val n)
  | .Both rule n => .Both rule (val n)

def ValidAction (valid : N → Prop) : replay.Action N → Prop
  | .SubtractTerm n => valid n
  | .Both _ n => valid n
  | _ => True

def resultOf {α β : Type} (f : α → β) : core.result.Result α E → core.result.Result β Unit
  | .Ok a => .Ok (f a)
  | .Err _ => .Err ()

def ValidResult {α : Type} (ok : α → Prop) : core.result.Result α E → Prop
  | .Ok a => ok a
  | .Err _ => True

section
variable {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
variable (S : Sound I same valid val)
include S

theorem Sound.sub_sim {a b : N} (ha : valid a) (hb : valid b) :
    Sim valid val (I.ScalarInst.coreopsarithSubInst.sub a b)
      (rational.ScalarInst.coreopsarithSubInst.sub (val a) (val b)) := by
  intro c hc
  obtain ⟨v, e⟩ := S.sub ha hb hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.add_sim {a b : N} (ha : valid a) (hb : valid b) :
    Sim valid val (I.coreopsarithAddInst.add a b) (rational.coreopsarithAddInst.add (val a) (val b)) := by
  intro c hc
  obtain ⟨v, e⟩ := S.add ha hb hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.mul_sim {a b : N} (ha : valid a) (hb : valid b) :
    Sim valid val (I.coreopsarithMulInst.mul a b) (rational.coreopsarithMulInst.mul (val a) (val b)) := by
  intro c hc
  obtain ⟨v, e⟩ := S.mul ha hb hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.neg_sim {a : N} (ha : valid a) :
    Sim valid val (I.coreopsarithNegInst.neg a) (rational.coreopsarithNegInst.neg (val a)) := by
  intro c hc
  obtain ⟨v, e⟩ := S.neg ha hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.clone_sim {a : N} (ha : valid a) :
    Sim valid val (I.corecloneCloneInst.clone a) (rational.corecloneCloneInst.clone (val a)) := by
  intro c hc
  obtain ⟨v, e⟩ := S.clone ha hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.natural_sim (n : U128) : Sim valid val (I.natural n) (rational.natural n) := by
  intro c hc
  obtain ⟨v, e⟩ := S.natural hc
  exact ⟨v, by rw [e]; rfl⟩

theorem Sound.cmp_sim {a : N} (ha : valid a) :
    Sim (fun _ => True) id (I.ScalarInst.cmp_zero a) (rational.ScalarInst.cmp_zero (val a)) := by
  intro o ho
  exact ⟨trivial, by rw [S.cmp_zero ha ho]; rfl⟩

theorem Sound.quotient_sim {a b : N} (ha : valid a) (hb : valid b) :
    Sim (ValidResult valid) (resultOf val) (I.ScalarInst.quotient a b)
      (rational.ScalarInst.quotient (val a) (val b)) := by
  intro r hr
  have h := S.quotient ha hb hr
  cases r with
  | Ok c => exact ⟨h.2.1, by simp [rational, Elimination.exact, resultOf, h.1, h.2.2]⟩
  | Err e => exact ⟨trivial, by simp [rational, Elimination.exact, resultOf, h]⟩

theorem Sound.same_sim {a b : N} (ha : valid a) (hb : valid b) :
    Sim (fun _ => True) id (same.eq a b) (numberEq.eq (val a) (val b)) := by
  intro r hr
  exact ⟨trivial, by rw [S.same ha hb hr]; rfl⟩

theorem remove_term_sim {l : Affine N} {n : N} (hl : ValidAffine valid l) (hn : valid n) :
    Sim (ValidAffine valid) (affine val) (lesson.Affine.remove_term I l n)
      (lesson.Affine.remove_term rational (affine val l) (val n)) := by
  obtain ⟨la, lb⟩ := l
  obtain ⟨ha, hb⟩ := hl
  unfold lesson.Affine.remove_term
  refine Sim.bind (S.clone_sim ha) fun t ht => ?_
  refine Sim.bind (S.clone_sim hn) fun t1 ht1 => ?_
  refine Sim.bind (S.sub_sim ht ht1) fun t2 ht2 => ?_
  refine Sim.bind (S.clone_sim hb) fun t3 ht3 => ?_
  exact Sim.pure ⟨ht2, ht3⟩ rfl

theorem map_sim {l : Affine N} {k d : N} (hl : ValidAffine valid l) (hk : valid k) (hd : valid d) :
    Sim (ValidAffine valid) (affine val) (lesson.Affine.map I l k d)
      (lesson.Affine.map rational (affine val l) (val k) (val d)) := by
  obtain ⟨la, lb⟩ := l
  obtain ⟨ha, hb⟩ := hl
  unfold lesson.Affine.map
  refine Sim.bind (S.clone_sim ha) fun t ht => ?_
  refine Sim.bind (S.clone_sim hk) fun t1 ht1 => ?_
  refine Sim.bind (S.mul_sim ht ht1) fun t2 ht2 => ?_
  refine Sim.bind (S.clone_sim hb) fun t3 ht3 => ?_
  refine Sim.bind (S.mul_sim ht3 ht1) fun t4 ht4 => ?_
  refine Sim.bind (S.clone_sim hd) fun t5 ht5 => ?_
  refine Sim.bind (S.add_sim ht4 ht5) fun t6 ht6 => ?_
  exact Sim.pure ⟨ht2, ht6⟩ rfl

theorem affine_eq_sim {l r : Affine N} (hl : ValidAffine valid l) (hr : ValidAffine valid r) :
    Sim (fun _ => True) id (Affine.Insts.CoreCmpPartialEqAffine.eq same l r)
      (Affine.Insts.CoreCmpPartialEqAffine.eq numberEq (affine val l) (affine val r)) := by
  unfold Affine.Insts.CoreCmpPartialEqAffine.eq
  refine Sim.bind (S.same_sim hl.1 hr.1) fun b _ => ?_
  cases b
  · exact Sim.same _
  · exact S.same_sim hl.2 hr.2

theorem line_eq_sim {l r : replay.Line N} (hl : ValidLine valid l) (hr : ValidLine valid r) :
    Sim (fun _ => True) id (replay.Line.Insts.CoreCmpPartialEqLine.eq same l r)
      (replay.Line.Insts.CoreCmpPartialEqLine.eq numberEq (lineOf val l) (lineOf val r)) := by
  unfold replay.Line.Insts.CoreCmpPartialEqLine.eq
  refine Sim.bind (affine_eq_sim S hl.1 hr.1) fun b _ => ?_
  cases b
  · exact Sim.same _
  · refine Sim.bind (Sim.same _) fun b1 _ => ?_
    cases b1
    · exact Sim.same _
    · exact affine_eq_sim S hl.2 hr.2

/-- What a transformed line owes: when there is one, its numbers are valid. -/
def ValidNext (valid : N → Prop) (o : Option (replay.Line N)) : Prop := ∀ t, o = some t → ValidLine valid t

/-- The three outcomes of scaling both sides by a number whose sign was compared with zero. -/
macro "scaled" S:term "," hl:term "," hr:term "," hk:term "," hd:term : tactic => `(tactic|
  (rename_i o _
   cases o
   · refine Sim.bind (Sim.same _) fun _ _ => ?_
     refine Sim.bind (map_sim $S $hl $hk $hd) fun _ hx => ?_
     refine Sim.bind (map_sim $S $hr $hk $hd) fun _ hy => ?_
     exact Sim.pure (fun _ e => by cases e; exact ⟨hx, hy⟩) rfl
   · exact Sim.pure (fun _ e => by cases e) rfl
   · refine Sim.bind (map_sim $S $hl $hk $hd) fun _ hx => ?_
     refine Sim.bind (map_sim $S $hr $hk $hd) fun _ hy => ?_
     exact Sim.pure (fun _ e => by cases e; exact ⟨hx, hy⟩) rfl))

theorem transform_sim {l : replay.Line N} {a : replay.Action N} (hl : ValidLine valid l)
    (ha : ValidAction valid a) :
    Sim (ValidResult (ValidNext valid)) (resultOf (Option.map (lineOf val)))
      (replay.Line.transform I l a) (replay.Line.transform rational (lineOf val l) (actionOf val a)) := by
  obtain ⟨left, s, right⟩ := l
  obtain ⟨hleft, hright⟩ := hl
  cases a with
  | Swap =>
    simp only [replay.Line.transform, actionOf, lineOf]
    refine Sim.bind (Sim.same _) fun _ _ => ?_
    exact Sim.pure (fun _ e => by cases e; exact ⟨hright, hleft⟩) rfl
  | Simplify =>
    simp only [replay.Line.transform, actionOf, lineOf]
    exact Sim.pure (fun _ e => by cases e; exact ⟨hleft, hright⟩) rfl
  | SubtractTerm n =>
    simp only [replay.Line.transform, actionOf, lineOf]
    refine Sim.bind (remove_term_sim S hleft ha) fun _ hx => ?_
    refine Sim.bind (remove_term_sim S hright ha) fun _ hy => ?_
    exact Sim.pure (fun _ e => by cases e; exact ⟨hx, hy⟩) rfl
  | Both rule n =>
    have hn : valid n := ha
    cases rule with
    | Add =>
      simp only [replay.Line.transform, actionOf, lineOf]
      refine Sim.bind (S.natural_sim _) fun _ hs => ?_
      refine Sim.bind (S.cmp_sim hs) fun o _ => ?_
      scaled S, hleft, hright, hs, hn
    | Subtract =>
      simp only [replay.Line.transform, actionOf, lineOf]
      refine Sim.bind (S.natural_sim _) fun _ hs => ?_
      refine Sim.bind (S.neg_sim hn) fun _ hd => ?_
      refine Sim.bind (S.cmp_sim hs) fun o _ => ?_
      scaled S, hleft, hright, hs, hd
    | Multiply =>
      simp only [replay.Line.transform, actionOf, lineOf]
      refine Sim.bind (S.natural_sim _) fun _ hd => ?_
      refine Sim.bind (S.cmp_sim hn) fun o _ => ?_
      scaled S, hleft, hright, hn, hd
    | SubtractFrom =>
      simp only [replay.Line.transform, actionOf, lineOf]
      refine Sim.bind (S.natural_sim _) fun _ h1 => ?_
      refine Sim.bind (S.neg_sim h1) fun _ hs => ?_
      refine Sim.bind (S.cmp_sim hs) fun o _ => ?_
      scaled S, hleft, hright, hs, hn
    | Divide =>
      simp only [replay.Line.transform, actionOf, lineOf]
      refine Sim.bind (S.cmp_sim hn) fun o _ => ?_
      cases o
      case eq =>
        refine Sim.bind (Sim.pure (ok := fun b => b = true) (f := id) rfl rfl) fun b hb => ?_
        subst hb
        simp only [id, ↓reduceIte]
        exact Sim.pure (fun _ e => by cases e) rfl
      all_goals
        refine Sim.bind (Sim.pure (ok := fun b => b = false) (f := id) rfl rfl) fun b hb => ?_
        subst hb
        simp only [id, Bool.false_eq_true, ↓reduceIte]
        refine Sim.bind (S.natural_sim _) fun _ h1 => ?_
        refine Sim.bind (S.quotient_sim h1 hn) fun r hr => ?_
        cases r with
        | Err e =>
          refine Sim.bind_ok (Sim.bind_ok ?_)
          exact Sim.pure trivial rfl
        | Ok c =>
          have hc : valid c := hr
          refine Sim.bind_ok ?_
          refine Sim.bind (S.natural_sim _) fun _ hd => ?_
          refine Sim.bind (S.cmp_sim hc) fun o _ => ?_
          scaled S, hleft, hright, hc, hd

theorem checks_sim {l t : replay.Line N} {a : replay.Action N} (hl : ValidLine valid l)
    (ha : ValidAction valid a) (ht : ValidLine valid t) :
    Sim (fun _ => True) (resultOf id) (replay.Line.checks I same l a t)
      (replay.Line.checks rational numberEq (lineOf val l) (actionOf val a) (lineOf val t)) := by
  unfold replay.Line.checks
  refine Sim.bind (transform_sim S hl ha) fun r hr => ?_
  cases r with
  | Err e =>
    refine Sim.bind_ok (Sim.bind_ok ?_)
    exact Sim.pure trivial rfl
  | Ok next =>
    refine Sim.bind_ok ?_
    cases next with
    | none => exact Sim.pure trivial rfl
    | some expected =>
      refine Sim.bind (line_eq_sim S (hr expected rfl) ht) fun _ _ => ?_
      exact Sim.pure trivial rfl

end

/-- A line of the implementation, read as the line of the specification that its numbers mean. -/
def rowOf (val : N → ℚ) (l : replay.Line N) : Row ℚ :=
  ⟨⟨val l.left.a, val l.left.b⟩, rel l.sign, ⟨val l.right.a, val l.right.b⟩⟩

/-- A step of the implementation, read as the step of the specification that its number means. -/
def moveOf (val : N → ℚ) : replay.Action N → Move ℚ
  | .Swap => .swap
  | .Simplify => .simplify
  | .SubtractTerm n => .subtractTerm (val n)
  | .Both .Add n => .add (val n)
  | .Both .Subtract n => .subtract (val n)
  | .Both .SubtractFrom n => .subtractFrom (val n)
  | .Both .Multiply n => .multiply (val n)
  | .Both .Divide n => .divide (val n)

theorem line_row (val : N → ℚ) (l : replay.Line N) : line (rowOf val l) = lineOf val l := by
  obtain ⟨⟨a, b⟩, s, ⟨c, d⟩⟩ := l
  cases s <;> rfl

theorem action_move (val : N → ℚ) (a : replay.Action N) : action (moveOf val a) = actionOf val a := by
  cases a with
  | Both rule n => cases rule <;> rfl
  | _ => rfl

/-- For every exact implementation of numbers: when the Rust step checker returns a decision on valid
lines and a valid step, it approves exactly when carrying the step out on the first line, as the
specification defines it, gives the second. -/
theorem checks_any {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
    (S : Sound I same valid val) {l t : replay.Line N} {a : replay.Action N} {approved : Bool}
    (hl : ValidLine valid l) (ha : ValidAction valid a) (ht : ValidLine valid t)
    (h : replay.Line.checks I same l a t = .ok (.Ok approved)) :
    approved = decide (applyMove (rowOf val l) (moveOf val a) = some (rowOf val t)) := by
  have model := (checks_sim S hl ha ht _ h).2
  rw [← line_row, ← action_move, ← line_row, checks, Result.ok.injEq] at model
  simpa [resultOf] using model.symm

/-- The checker never reports an error of the number implementation as a decision: with an exact
implementation, an error it passes on means the model errs too, and the model never does. -/
theorem checks_no_error {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop}
    {val : N → ℚ} (S : Sound I same valid val) {l t : replay.Line N} {a : replay.Action N} {e : E}
    (hl : ValidLine valid l) (ha : ValidAction valid a) (ht : ValidLine valid t) :
    replay.Line.checks I same l a t ≠ .ok (.Err e) := by
  intro h
  have model := (checks_sim S hl ha ht _ h).2
  rw [← line_row, ← action_move, ← line_row, checks, Result.ok.injEq] at model
  simp [resultOf] at model

/-- An answer of the implementation, read as the answer its number means. -/
def solutionOf (val : N → ℚ) : Solution N → Solution ℚ
  | .Constant b => .Constant b
  | .Isolated s v => .Isolated s (val v)

def ValidSolution (valid : N → Prop) : Solution N → Prop
  | .Constant _ => True
  | .Isolated _ v => valid v

section
variable {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
variable (S : Sound I same valid val)
include S

theorem eliminate_sim (op : Sign) {l r : Affine N} (hl : ValidAffine valid l) (hr : ValidAffine valid r) :
    Sim (ValidResult (ValidSolution valid)) (resultOf (solutionOf val)) (op.eliminate I.ScalarInst l r)
      (op.eliminate rational.ScalarInst (affine val l) (affine val r)) := by
  obtain ⟨la, lb⟩ := l
  obtain ⟨ra, rb⟩ := r
  unfold Sign.eliminate
  refine Sim.bind (S.sub_sim hl.1 hr.1) fun slope hs => ?_
  refine Sim.bind (S.sub_sim hr.2 hl.2) fun delta hd => ?_
  refine Sim.bind (S.cmp_sim hs) fun o _ => ?_
  cases o
  · refine Sim.bind (Sim.same _) fun _ _ => ?_
    refine Sim.bind (S.quotient_sim hd hs) fun q hq => ?_
    cases q with
    | Err e => exact Sim.bind_ok (Sim.bind_ok (Sim.pure trivial rfl))
    | Ok c => exact Sim.bind_ok (Sim.pure hq rfl)
  · refine Sim.bind (S.cmp_sim hd) fun c _ => ?_
    cases op <;> cases c <;> first
      | exact Sim.pure trivial rfl
      | exact Sim.bind_ok (Sim.pure trivial rfl)
  · refine Sim.bind (S.quotient_sim hd hs) fun q hq => ?_
    cases q with
    | Err e => exact Sim.bind_ok (Sim.bind_ok (Sim.pure trivial rfl))
    | Ok c => exact Sim.bind_ok (Sim.pure hq rfl)

end

/-- The two sides of the implementation, read as the row of the specification that their numbers mean. -/
def sides (val : N → ℚ) (op : Sign) (l r : Affine N) : Row ℚ :=
  ⟨⟨val l.a, val l.b⟩, rel op, ⟨val r.a, val r.b⟩⟩

/-- What an answer says about a real test value: a constant answer holds for all values or for none, an
isolated answer holds for the values on its side of the bound. -/
def Says (val : N → ℚ) (x : ℝ) : Solution N → Prop
  | .Constant b => b = true
  | .Isolated s v => (rel s).test x ((val v : ℚ) : ℝ)

theorem sign_rel (r : Rel) : rel (sign r) = r := by cases r <;> rfl

theorem truth_iff (s : Row ℚ) : constantTruth s = true ↔ s.op.test 0 s.delta := by
  cases h : s.op <;> simp [constantTruth, Rel.test, h, eq_comm]

theorem slope_over (s : Row ℚ) : (s.over : Row ℝ).slope = (s.slope : ℝ) := by
  simp [Row.over, Aff.over, Row.slope]

theorem delta_over (s : Row ℚ) : (s.over : Row ℝ).delta = (s.delta : ℝ) := by
  simp [Row.over, Aff.over, Row.delta]

theorem test_over (r : Rel) (a b : ℚ) : r.test (a : ℝ) (b : ℝ) ↔ r.test a b := by
  cases r <;> simp [Rel.test]

/-- For every exact implementation of numbers: when the Rust elimination returns an answer for two valid
sides, a real number satisfies the written relation exactly when the answer says so. -/
theorem eliminate_any {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
    (S : Sound I same valid val) {op : Sign} {l r : Affine N} {answer : Solution N}
    (hl : ValidAffine valid l) (hr : ValidAffine valid r)
    (h : op.eliminate I.ScalarInst l r = .ok (.Ok answer)) (x : ℝ) :
    (sides val op l r).over.holds x ↔ Says val x answer := by
  have model := (eliminate_sim S op hl hr _ h).2
  have row : op.eliminate rational.ScalarInst (affine val l) (affine val r) =
      Elimination.compute (sides val op l r) := by
    cases op <;> rfl
  rw [row] at model
  by_cases z : (sides val op l r).slope = 0
  · rw [Elimination.constant _ z, Result.ok.injEq] at model
    cases answer with
    | Isolated s v => simp [resultOf, solutionOf] at model
    | Constant b =>
      have e : constantTruth (sides val op l r) = b := by simpa [resultOf, solutionOf] using model
      have zero : ((sides val op l r).over : Row ℝ).slope = 0 := by rw [slope_over, z, Rat.cast_zero]
      have rel_same : ((sides val op l r).over : Row ℝ).op = (sides val op l r).op := rfl
      rw [constant_iff _ zero, delta_over, rel_same, ← Rat.cast_zero, test_over, ← truth_iff, e]
      rfl
  · rw [Elimination.isolated _ z, Result.ok.injEq] at model
    cases answer with
    | Constant b => simp [resultOf, solutionOf] at model
    | Isolated s v =>
      have e : sign (sides val op l r).solve.op = s ∧ (sides val op l r).solve.bound = val v := by
        simpa [resultOf, solutionOf] using model
      have nz : ((sides val op l r).over : Row ℝ).slope ≠ 0 := by
        rw [slope_over]
        exact_mod_cast z
      have bound : ((sides val op l r).over : Row ℝ).solve.bound = ((sides val op l r).solve.bound : ℝ) := by
        simp [Row.solve, slope_over, delta_over]
      have rel_same : ((sides val op l r).over : Row ℝ).solve.op = (sides val op l r).solve.op := by
        have c : ((sides val op l r).slope : ℝ) < 0 ↔ (sides val op l r).slope < 0 := by
          exact_mod_cast Iff.rfl
        simp only [Row.solve, slope_over, c]
        rfl
      rw [solve_iff _ nz, bound, rel_same]
      show _ ↔ (rel s).test x ((val v : ℚ) : ℝ)
      rw [← e.2, ← e.1, sign_rel]

/-- With an exact implementation, elimination never passes on an error of the number implementation. -/
theorem eliminate_no_error {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop}
    {val : N → ℚ} (S : Sound I same valid val) {op : Sign} {l r : Affine N} {e : E}
    (hl : ValidAffine valid l) (hr : ValidAffine valid r) :
    op.eliminate I.ScalarInst l r ≠ .ok (.Err e) := by
  intro h
  have model := (eliminate_sim S op hl hr _ h).2
  have row : op.eliminate rational.ScalarInst (affine val l) (affine val r) =
      Elimination.compute (sides val op l r) := by
    cases op <;> rfl
  rw [row] at model
  by_cases z : (sides val op l r).slope = 0
  · rw [Elimination.constant _ z, Result.ok.injEq] at model
    simp [resultOf] at model
  · rw [Elimination.isolated _ z, Result.ok.injEq] at model
    simp [resultOf] at model

#print axioms model
#print axioms checks_sim
#print axioms checks_any
#print axioms checks_no_error
#print axioms eliminate_sim
#print axioms eliminate_any
#print axioms eliminate_no_error
end TeacherKit.AnyNumber

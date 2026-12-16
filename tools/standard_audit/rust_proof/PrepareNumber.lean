import AnyNumber

/-! Read the numbers inside a parsed assignment. Every stored operand and every intermediate
affine expression must be valid, even the ones kept only for teaching the lesson later. -/

namespace TeacherKit.AnyNumber
open Linear Aeneas.Std school school.lesson TeacherKit.Wire

variable {N E : Type}

def inverseOf (val : N → ℚ) (x : Inverse N) : Inverse ℚ :=
  ⟨x.rule, val x.operand, affine val x.inside⟩

def ValidInverse (valid : N → Prop) (x : Inverse N) : Prop :=
  valid x.operand ∧ ValidAffine valid x.inside

def historyOf (val : N → ℚ) : History N → History ℚ
  | .X => .X
  | .One x => .One (inverseOf val x)
  | .Two x y => .Two (inverseOf val x) (inverseOf val y)

def ValidHistory (valid : N → Prop) : History N → Prop
  | .X => True
  | .One x => ValidInverse valid x
  | .Two x y => ValidInverse valid x ∧ ValidInverse valid y

def preparedOf (val : N → ℚ) (p : Prepared N) : Prepared ℚ :=
  ⟨affine val p.left, p.sign, affine val p.right, historyOf val p.history, p.swap⟩

def ValidPrepared (valid : N → Prop) (p : Prepared N) : Prop :=
  ValidAffine valid p.left ∧ ValidAffine valid p.right ∧ ValidHistory valid p.history

/-- Follow a translated Rust question mark on both sides. An error propagates to an error.
On success keep the returned value and the proof of its validity. -/
macro "sim_try " h:term " with " x:ident hx:ident : tactic => `(tactic|
  (refine Sim.bind $h fun r $hx => ?_
   cases r
   case Err => exact Sim.bind_ok (Sim.bind_ok (Sim.pure trivial rfl))
   rename_i $x:ident
   simp only [ValidResult] at $hx:ident
   refine Sim.bind_ok ?_))

section
variable {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
variable (S : Sound I same valid val)
include S

theorem literal_sim (n : canonical.Literal) :
    Sim (ValidResult valid) (resultOf val)
      (lesson.Literal.value I n) (lesson.Literal.value rational n) := by
  unfold lesson.Literal.value
  refine Sim.bind (S.natural_sim _) fun a ha => ?_
  split
  · refine Sim.bind (S.neg_sim ha) fun b hb => ?_
    refine Sim.bind (S.natural_sim _) fun d hd => ?_
    exact S.quotient_sim hb hd
  · refine Sim.bind_ok ?_
    refine Sim.bind (S.natural_sim _) fun d hd => ?_
    exact S.quotient_sim ha hd

theorem op_sim (op : canonical.Op) {l : Affine N} {n : N}
    (hl : ValidAffine valid l) (hn : valid n) :
    Sim (ValidResult fun p => ValidAffine valid p.1 ∧ ValidInverse valid p.2)
      (resultOf (Prod.map (affine val) (inverseOf val)))
      (lesson.Op.apply I op l n) (lesson.Op.apply rational op (affine val l) (val n)) := by
  unfold lesson.Op.apply
  refine Sim.bind (S.natural_sim _) fun one h1 => ?_
  refine Sim.bind (S.natural_sim _) fun zero h0 => ?_
  cases op
  case Add | AddLeft =>
    refine Sim.bind (S.clone_sim hn) fun _ hs => ?_
    refine Sim.bind (map_sim S hl h1 hs) fun _ ha => ?_
    exact Sim.pure ⟨ha, hn, hl⟩ rfl
  case Sub =>
    refine Sim.bind (S.clone_sim hn) fun _ hc => ?_
    refine Sim.bind (S.neg_sim hc) fun _ hs => ?_
    refine Sim.bind (map_sim S hl h1 hs) fun _ ha => ?_
    exact Sim.pure ⟨ha, hn, hl⟩ rfl
  case SubLeft =>
    refine Sim.bind (S.neg_sim h1) fun _ hk => ?_
    refine Sim.bind (S.clone_sim hn) fun _ hs => ?_
    refine Sim.bind (map_sim S hl hk hs) fun _ ha => ?_
    exact Sim.pure ⟨ha, hn, hl⟩ rfl
  case Mul | MulLeft =>
    refine Sim.bind (S.clone_sim hn) fun _ hk => ?_
    refine Sim.bind (map_sim S hl hk h0) fun _ ha => ?_
    exact Sim.pure ⟨ha, hn, hl⟩ rfl
  case Div =>
    refine Sim.bind (S.clone_sim hn) fun _ hc => ?_
    sim_try (S.quotient_sim h1 hc) with k hk
    refine Sim.bind (map_sim S hl hk h0) fun _ ha => ?_
    exact Sim.pure ⟨ha, hn, hl⟩ rfl

theorem change_sim (c : canonical.Change) {l : Affine N} (hl : ValidAffine valid l) :
    Sim (ValidResult fun p => ValidAffine valid p.1 ∧ ValidInverse valid p.2)
      (resultOf (Prod.map (affine val) (inverseOf val)))
      (lesson.Change.apply I c l) (lesson.Change.apply rational c (affine val l)) := by
  unfold lesson.Change.apply
  sim_try (literal_sim S c.n) with n hn
  exact op_sim S c.op hl hn

theorem expand_sim (c : canonical.Chain) :
    Sim (ValidResult fun p => ValidAffine valid p.1 ∧ ValidHistory valid p.2)
      (resultOf (Prod.map (affine val) (historyOf val)))
      (lesson.Chain.expand I c) (lesson.Chain.expand rational c) := by
  unfold lesson.Chain.expand
  refine Sim.bind (S.natural_sim _) fun a ha => ?_
  refine Sim.bind (S.natural_sim _) fun b hb => ?_
  have hx : ValidAffine valid ⟨a,b⟩ := ⟨ha,hb⟩
  cases c with
  | X => exact Sim.pure ⟨hx, trivial⟩ rfl
  | One f =>
    sim_try (change_sim S f hx) with p hp
    exact Sim.pure ⟨hp.1,hp.2⟩ rfl
  | Two f g =>
    sim_try (change_sim S f hx) with p hp
    sim_try (change_sim S g hp.1) with q hq
    exact Sim.pure ⟨hq.1,hp.2,hq.2⟩ rfl

theorem prepare_sim (p : canonical.Problem) :
    Sim (ValidResult (ValidPrepared valid)) (resultOf (preparedOf val))
      (lesson.Problem.prepare I p) (lesson.Problem.prepare rational p) := by
  unfold lesson.Problem.prepare
  sim_try (expand_sim S p.chain) with expr h
  refine Sim.bind (S.natural_sim _) fun z hz => ?_
  sim_try (literal_sim S p.constant) with n hn
  dsimp only [Prod.map]
  split
  · exact Sim.pure ⟨⟨hz,hn⟩, h.1, h.2⟩ rfl
  · exact Sim.pure ⟨h.1, ⟨hz,hn⟩, h.2⟩ rfl

end

#print axioms literal_sim
#print axioms op_sim
#print axioms change_sim
#print axioms expand_sim
#print axioms prepare_sim
end TeacherKit.AnyNumber

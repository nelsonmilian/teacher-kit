import SolveNumber

/-! Compare the lesson produced by Rust with its mathematical interpretation. Preserve the
orientation, every written operation and its operand, the intermediate lines and the endpoint. -/

namespace TeacherKit.AnyNumber
open Linear Aeneas.Std school school.lesson school.assignment TeacherKit.Wire

variable {N E : Type}

def balanceOf (val : N → ℚ) (b : Balance N) : Balance ℚ :=
  ⟨val b.term, affine val b.left, affine val b.right, historyOf val b.history⟩

def ValidBalance (valid : N → Prop) (b : Balance N) : Prop :=
  valid b.term ∧ ValidAffine valid b.left ∧ ValidAffine valid b.right ∧ ValidHistory valid b.history

def instructionOf (val : N → ℚ) (i : Instruction N) : Instruction ℚ :=
  ⟨i.rule, val i.operand, affine val i.left, i.sign, val i.right⟩

def ValidInstruction (valid : N → Prop) (i : Instruction N) : Prop :=
  valid i.operand ∧ ValidAffine valid i.left ∧ valid i.right

def instructionsOf (val : N → ℚ) : Instructions N → Instructions ℚ
  | .Done => .Done
  | .One x => .One (instructionOf val x)
  | .Two x y => .Two (instructionOf val x) (instructionOf val y)

def ValidInstructions (valid : N → Prop) : Instructions N → Prop
  | .Done => True
  | .One x => ValidInstruction valid x
  | .Two x y => ValidInstruction valid x ∧ ValidInstruction valid y

def tutorialOf (val : N → ℚ) (t : Tutorial N) : Tutorial ℚ :=
  ⟨t.swap, t.facing, instructionsOf val t.steps⟩

def routeOf (val : N → ℚ) (r : Route N) : Route ℚ :=
  ⟨r.balance.map (balanceOf val), tutorialOf val r.tutorial⟩

def ValidRoute (valid : N → Prop) (r : Route N) : Prop :=
  ValidOption (ValidBalance valid) r.balance ∧ ValidInstructions valid r.tutorial.steps

section
variable {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
variable (S : Sound I same valid val)
include S

theorem zero_sim {n : N} (hn : valid n) :
    Sim (fun _ => True) id (lesson.is_zero I.ScalarInst n) (lesson.is_zero rational.ScalarInst (val n)) := by
  unfold lesson.is_zero
  refine Sim.bind (S.cmp_sim hn) fun _ _ => ?_
  exact Sim.same _

theorem balance_sim {l r : Affine N} (hl : ValidAffine valid l) (hr : ValidAffine valid r) :
    Sim (ValidBalance valid) (balanceOf val) (lesson.Affine.balance I l r)
      (lesson.Affine.balance rational (affine val l) (affine val r)) := by
  unfold lesson.Affine.balance
  refine Sim.bind (S.clone_sim hr.1) fun _ ht => ?_
  refine Sim.bind (remove_term_sim S hl ht) fun _ hx => ?_
  refine Sim.bind (remove_term_sim S hr ht) fun _ hy => ?_
  refine Sim.bind (zero_sim S hx.1) fun zero _ => ?_
  cases zero
  case true => exact Sim.pure ⟨ht,hx,hy,trivial⟩ rfl
  refine Sim.bind (S.clone_sim hx.1) fun _ ha => ?_
  refine Sim.bind (S.natural_sim _) fun _ h1 => ?_
  refine Sim.bind (S.natural_sim _) fun _ h0 => ?_
  refine Sim.bind (S.clone_sim hx.2) fun _ hb => ?_
  refine Sim.bind (S.sub_sim ha h1) fun _ hd => ?_
  refine Sim.bind (zero_sim S hd) fun unit _ => ?_
  refine Sim.bind (zero_sim S hx.2) fun centered _ => ?_
  cases unit <;> cases centered
  · exact Sim.pure ⟨ht,hx,hy,⟨ha,h1,h0⟩,hb,ha,h0⟩ rfl
  · exact Sim.pure ⟨ht,hx,hy,ha,h1,h0⟩ rfl
  · exact Sim.pure ⟨ht,hx,hy,hb,ha,h0⟩ rfl
  · exact Sim.pure ⟨ht,hx,hy,trivial⟩ rfl

omit S in
theorem orient_sim (s : Sign) (swap : Bool) {l r : N} (hl : valid l) (hr : valid r) :
    Sim (fun p => valid p.2) (Prod.map id val)
      (s.orient swap l r) (s.orient swap (val l) (val r)) := by
  cases swap
  · exact Sim.pure hr rfl
  · unfold Sign.orient
    refine Sim.bind (Sim.same _) fun _ _ => ?_
    exact Sim.pure hl rfl

theorem subtract_from_sim (s : Sign) {n b : N} (hn : valid n) (hb : valid b) :
    Sim (fun p => valid p.2) (Prod.map id val)
      (s.subtract_from I.ScalarInst.coreopsarithSubInst n b)
      (s.subtract_from rational.ScalarInst.coreopsarithSubInst (val n) (val b)) := by
  unfold Sign.subtract_from
  refine Sim.bind (Sim.same _) fun _ _ => ?_
  refine Sim.bind (S.sub_sim hn hb) fun _ h => ?_
  exact Sim.pure h rfl

theorem perform_sim (s : Sign) {x : Inverse N} {b : N} (hx : ValidInverse valid x) (hb : valid b) :
    Sim (ValidResult (ValidInstruction valid)) (resultOf (instructionOf val))
      (Inverse.perform I x s b) (Inverse.perform rational (inverseOf val x) s (val b)) := by
  obtain ⟨rule,n,l⟩ := x
  obtain ⟨hn,ha,hc⟩ := hx
  unfold Inverse.perform
  refine Sim.bind (S.cmp_sim hn) fun _ _ => ?_
  refine Sim.bind (Sim.same _) fun negative _ => ?_
  refine Sim.bind (S.clone_sim hn) fun _ hcopy => ?_
  refine Sim.bind (okA := fun p => valid p.2) (fA := Prod.map id val) ?_ ?_
  · cases rule <;> cases negative <;> try exact Sim.pure hcopy rfl
    all_goals
      refine Sim.bind (S.neg_sim hcopy) fun _ h => ?_
      exact Sim.pure h rfl
  rintro ⟨op,operand⟩ h
  refine Sim.bind (S.clone_sim h) fun _ ho => ?_
  cases op
  case' Add => refine Sim.bind (S.add_sim hb ho) fun _ hr => ?_
  case' Subtract => refine Sim.bind (S.sub_sim hb ho) fun _ hr => ?_
  case' Multiply =>
    refine Sim.bind (Sim.same _) fun _ _ => ?_
    refine Sim.bind (S.mul_sim hb ho) fun _ hr => ?_
  case' Divide =>
    refine Sim.bind (Sim.same _) fun _ _ => ?_
    sim_try (S.quotient_sim hb ho) with bound hr
  case' SubtractFrom =>
    refine Sim.bind (subtract_from_sim S s ho hb) fun _ hr => ?_
  all_goals
    refine Sim.bind (S.clone_sim ha) fun _ h1 => ?_
    refine Sim.bind (S.clone_sim hc) fun _ h2 => ?_
    exact Sim.pure ⟨h,⟨h1,h2⟩,hr⟩ rfl

theorem history_teach_sim (s : Sign) (swap : Bool) {h : History N} {l r : N}
    (hh : ValidHistory valid h) (hl : valid l) (hr : valid r) :
    Sim (ValidResult fun t => ValidInstructions valid t.steps) (resultOf (tutorialOf val))
      (History.teach I h s swap l r)
      (History.teach rational (historyOf val h) s swap (val l) (val r)) := by
  unfold History.teach
  refine Sim.bind (orient_sim (val := val) s swap hl hr) ?_
  rintro ⟨facing,bound⟩ hb
  cases h with
  | X => exact Sim.pure trivial rfl
  | One op =>
    sim_try (perform_sim S facing (x := op) hh hb) with i hi
    exact Sim.pure hi rfl
  | Two inner outer =>
    obtain ⟨hin,hout⟩ := hh
    sim_try (perform_sim S facing hout hb) with first hfirst
    refine Sim.bind (S.clone_sim hfirst.2.2) fun _ ht => ?_
    sim_try (perform_sim S first.sign hin ht) with last hlast
    exact Sim.pure ⟨hfirst,hlast⟩ rfl

theorem teach_sim {w : Work N} (hw : ValidWork valid w) :
    Sim (ValidResult (ValidOption (ValidRoute valid))) (resultOf (Option.map (routeOf val)))
      (Work.teach I w) (Work.teach rational (workOf val w)) := by
  obtain ⟨left,s,right,plan,answer⟩ := w
  obtain ⟨hl,hr,hp,_⟩ := hw
  unfold Work.teach
  refine Sim.bind (S.clone_sim hl.2) fun _ h1 => ?_
  refine Sim.bind (S.clone_sim hr.2) fun _ h2 => ?_
  cases plan with
  | Invert swap history =>
    cases answer
    · exact Sim.bind_ok (Sim.pure trivial rfl)
    · refine Sim.bind_ok ?_
      sim_try (history_teach_sim S s swap (h := history) hp h1 h2) with t ht
      exact Sim.pure ⟨trivial,ht⟩ rfl
  | Balance _ =>
    refine Sim.bind (balance_sim S hl hr) fun _ hb => ?_
    sim_try (history_teach_sim S s false hb.2.2.2 h1 h2) with t ht
    exact Sim.pure ⟨hb,ht⟩ rfl

end

#print axioms zero_sim
#print axioms balance_sim
#print axioms orient_sim
#print axioms subtract_from_sim
#print axioms perform_sim
#print axioms history_teach_sim
#print axioms teach_sim
end TeacherKit.AnyNumber

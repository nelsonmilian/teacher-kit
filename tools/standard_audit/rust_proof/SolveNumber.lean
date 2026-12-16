import PrepareNumber

/-! The interpretation of a parsed assignment commutes with choosing a plan and solving.
The comparison is on the whole work record, including the history that selects the lesson. -/

namespace TeacherKit.AnyNumber
open Linear Aeneas.Std school school.lesson school.assignment TeacherKit.Wire

variable {N E : Type}

def planOf (val : N → ℚ) : Plan N → Plan ℚ
  | .Invert swap h => .Invert swap (historyOf val h)
  | .Balance multi => .Balance multi

def ValidPlan (valid : N → Prop) : Plan N → Prop
  | .Invert _ h => ValidHistory valid h
  | .Balance _ => True

def workOf (val : N → ℚ) (w : Work N) : Work ℚ :=
  ⟨affine val w.left, w.sign, affine val w.right, planOf val w.plan, solutionOf val w.answer⟩

def ValidWork (valid : N → Prop) (w : Work N) : Prop :=
  ValidAffine valid w.left ∧ ValidAffine valid w.right ∧
  ValidPlan valid w.plan ∧ ValidSolution valid w.answer

def ValidOption {α : Type} (ok : α → Prop) : Option α → Prop
  | none => True
  | some a => ok a

theorem multistep_sim (val : N → ℚ) (l r : History N) :
    Sim (fun _ => True) id (assignment.multistep l r)
      (assignment.multistep (historyOf val l) (historyOf val r)) := by
  cases l <;> cases r <;> exact Sim.pure trivial rfl

section
variable {I : lesson.Number N E} {same : core.cmp.PartialEq N N} {valid : N → Prop} {val : N → ℚ}
variable (S : Sound I same valid val)
include S

theorem compact_sim {h : History N} (hh : ValidHistory valid h) :
    Sim (ValidResult (ValidHistory valid)) (resultOf (historyOf val))
      (History.compact I h) (History.compact rational (historyOf val h)) := by
  cases h with
  | X => exact Sim.pure trivial rfl
  | One x => exact Sim.pure hh rfl
  | Two x y =>
    obtain ⟨a,n,l⟩ := x
    obtain ⟨b,m,r⟩ := y
    obtain ⟨⟨hn,hl⟩, hm,hr⟩ := hh
    cases a <;> cases b <;> try exact Sim.pure ⟨⟨hn,hl⟩,hm,hr⟩ rfl
    case Divide.Multiply =>
      sim_try (S.quotient_sim hn hm) with q hq
      exact Sim.pure ⟨hq,hl⟩ rfl
    all_goals
      refine Sim.bind (S.natural_sim _) fun one h1 => ?_
      refine Sim.bind (S.clone_sim hm) fun _ ht => ?_
      refine Sim.bind (S.clone_sim h1) fun _ hc => ?_
      refine Sim.bind (S.add_sim ht hc) fun _ hs => ?_
      refine Sim.bind (S.cmp_sim hs) fun o _ => ?_
      refine Sim.bind (Sim.same _) fun b _ => ?_
      cases b
      · exact Sim.pure ⟨⟨hn,hl⟩,hm,hr⟩ rfl
    · refine Sim.bind (S.neg_sim h1) fun _ ht => ?_
      sim_try (S.quotient_sim ht hn) with q hq
      exact Sim.pure ⟨hq,hl⟩ rfl
    · refine Sim.bind (S.neg_sim hn) fun _ hf => ?_
      exact Sim.pure ⟨hf,hl⟩ rfl

theorem clone_affine_sim {l : Affine N} (hl : ValidAffine valid l) :
    Sim (ValidAffine valid) (affine val)
      (school.Affine.Insts.CoreCloneClone.clone I.corecloneCloneInst l)
      (school.Affine.Insts.CoreCloneClone.clone rational.corecloneCloneInst (affine val l)) := by
  unfold school.Affine.Insts.CoreCloneClone.clone
  refine Sim.bind (S.clone_sim hl.1) fun _ ha => ?_
  refine Sim.bind (S.clone_sim hl.2) fun _ hb => ?_
  exact Sim.pure ⟨ha,hb⟩ rfl

theorem new_sim (op : Sign) {l r : Affine N} {p : Plan N}
    (hl : ValidAffine valid l) (hr : ValidAffine valid r) (hp : ValidPlan valid p) :
    Sim (ValidResult (ValidWork valid)) (resultOf (workOf val))
      (Work.new I l op r p) (Work.new rational (affine val l) op (affine val r) (planOf val p)) := by
  unfold Work.new
  refine Sim.bind (clone_affine_sim S hl) fun _ ha => ?_
  refine Sim.bind (clone_affine_sim S hr) fun _ hb => ?_
  sim_try (eliminate_sim S op ha hb) with answer h
  exact Sim.pure ⟨hl,hr,hp,h⟩ rfl

/-- A miss, a refusal and a solved task remain three distinct outcomes. -/
theorem solve_sim (s : Buffer) :
    Sim (ValidResult (ValidOption (ValidWork valid))) (resultOf (Option.map (workOf val)))
      (assignment.solve I s) (assignment.solve rational s) := by
  unfold assignment.solve
  refine Sim.bind (Sim.same (canonical.parse s)) fun parsed _ => ?_
  cases parsed with
  | Err _ => exact Sim.pure trivial rfl
  | Ok p =>
    cases p with
    | Single problem =>
      sim_try (prepare_sim S problem) with p hp
      sim_try (compact_sim S hp.2.2) with history hh
      have plan : ValidPlan valid (.Invert p.swap history) := hh
      sim_try (new_sim S p.sign hp.1 hp.2.1 plan) with w hw
      exact Sim.pure hw rfl
    | Both l op r =>
      sim_try (expand_sim S l) with left hl
      sim_try (expand_sim S r) with right hr
      sim_try (compact_sim S hl.2) with a ha
      sim_try (compact_sim S hr.2) with b hb
      refine Sim.bind (multistep_sim val a b) fun multi _ => ?_
      have plan : ValidPlan valid (.Balance multi) := trivial
      sim_try (new_sim S op hl.1 hr.1 plan) with w hw
      exact Sim.pure hw rfl

end

#print axioms multistep_sim
#print axioms compact_sim
#print axioms clone_affine_sim
#print axioms new_sim
#print axioms solve_sim
end TeacherKit.AnyNumber

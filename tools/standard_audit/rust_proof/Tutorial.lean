import Instruction
import Invariant

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.lesson
open TeacherKit.Reflected (rel)
open TeacherKit.Elimination (sign prepend)

def checkSteps : Instructions ℚ → List (Step ℚ)
  | .Done => []
  | .One i => [step i]
  | .Two i j => [step i, step j]

theorem finished (op : Sign) (r : ℚ) :
    let s := facing variableX op r
    accepts s.solve s [] = true := by
  simp [accepts, facing, variableX, Row.solve, Answer.row, Row.slope, Row.delta]

@[simp] theorem copy (r : ℚ) : rational.corecloneCloneInst.clone r = .ok r := rfl

theorem step_row (i : Instruction ℚ) {x : Aff ℚ} (h : i.left = coeff x) :
    (step i).after = facing x i.sign i.right := by
  simp [step, h, coeff]

def Body (p : Script) (history : History ℚ) : Prop :=
  ∀ (_ : p.affine.a ≠ 0)
    {op dir : Sign} {swap : Bool} {l r bound : ℚ} (_ : op.orient swap l r = .ok (dir,bound)),
    ∃ steps : Instructions ℚ,
      History.teach rational history op swap l r = .ok (.Ok ⟨swap,dir,steps⟩) ∧
      let s := facing p.affine dir bound
      accepts s.solve s (checkSteps steps) = true

theorem teach_body (p : Script) (ok : p.valid) : Body p p.history := by
  intro nz op dir swap l r bound orient
  have slope : (facing p.affine dir bound).slope ≠ 0 := by simp [Row.slope, facing, nz]
  cases p with
  | x =>
    refine ⟨.Done, ?_, finished _ _⟩
    simp [History.teach, orient, Script.history]
  | one a =>
    obtain ⟨i,hi,li,_,mi⟩ := perform_exact a ok variableX nz dir bound
    refine ⟨.One i, ?_, prepend (st := step i) slope mi ?_⟩
    · simp [History.teach, orient, Script.history, hi, core.result.Result.Insts.CoreOpsTry.branch]
    · rw [step_row i li]; exact finished _ _
  | two a b =>
    have inner := slope_inside b (a.outside variableX) nz
    obtain ⟨i,hi,li,_,mi⟩ := perform_exact b ok.2 (a.outside variableX) nz dir bound
    obtain ⟨j,hj,lj,_,mj⟩ := perform_exact a ok.1 variableX inner i.sign i.right
    refine ⟨.Two i j, ?_, prepend (st := step i) slope mi ?_⟩
    · simp [History.teach, orient, Script.history, hi, hj, core.result.Result.Insts.CoreOpsTry.branch]
    · rw [step_row i li]
      refine prepend (st := step j) (by simp [Row.slope, facing, inner]) mj ?_
      rw [step_row j lj]; exact finished _ _

def teach (p : Prepared ℚ) :=
  History.teach rational p.history p.sign p.swap p.left.b p.right.b

/-- Decode the actual instruction fields. In particular the optional swap
    uses the direction returned in the tutorial, not one recomputed in Lean. -/
def transcript (s : Row ℚ) (t : Tutorial ℚ) : List (Step ℚ) :=
  if t.swap then ⟨.swap, ⟨s.rhs, rel t.facing, s.lhs⟩⟩ :: checkSteps t.steps
  else checkSteps t.steps

theorem short (s : Row ℚ) (t : Tutorial ℚ) : (transcript s t).length ≤ 3 := by
  unfold transcript
  split <;> cases t.steps <;> simp [checkSteps]

theorem teach_exact (p : Statement) {history : History ℚ} (correct : Body p.script history)
    (nz : p.row.slope ≠ 0) :
    ∃ t, teach { p.prepared with history } = .ok (.Ok t) ∧
      accepts p.row.solve p.row (transcript p.row t) = true := by
  have var : p.script.affine.a ≠ 0 := by
    cases e : p.right <;> simpa [Statement.row, e, Row.slope] using nz
  cases e : p.right
  · have h : p.sign.orient p.right p.row.lhs.b p.row.rhs.b = .ok (p.sign,p.r) := by
      simp [Sign.orient, Statement.row, e]
    obtain ⟨steps,hsteps,checked⟩ := correct var h
    refine ⟨_, hsteps, ?_⟩
    simpa only [transcript, Statement.row, e, Bool.false_eq_true, ↓reduceIte, facing] using checked
  · let dir := sign (rel p.sign).rev
    have h : p.sign.orient p.right p.row.lhs.b p.row.rhs.b = .ok (dir,p.r) := by
      simp [Sign.orient, Statement.row, e, flip, dir]
    obtain ⟨steps,hsteps,checked⟩ := correct var h
    refine ⟨_, hsteps, ?_⟩
    have swap : applyMove p.row .swap = some ⟨p.row.rhs, rel dir, p.row.lhs⟩ := by
      simp [applyMove, Row.swap, dir, Statement.row, e]
    simp only [transcript, e, ↓reduceIte]
    apply prepend nz swap
    simpa only [Statement.row, e, ↓reduceIte, facing] using checked

#print axioms teach_body
#print axioms teach_exact
#print axioms short
end TeacherKit.Wire

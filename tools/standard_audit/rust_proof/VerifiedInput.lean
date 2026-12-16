import CheckedSteps

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.lesson
open TeacherKit.Reflected (rel shade)
open TeacherKit.Elimination (sign realSolutions)

/-- Elimination and the emitted route must agree with each other. A constant
    comparison requires a checked truth value instead of division by zero. -/
def Lesson (w : Prepared ℚ) (s : Row ℚ) : Solution ℚ → Prop
  | .Constant all => constantAccepts s all = true
  | .Isolated op b => ∃ t ray, teach w = .ok (.Ok t) ∧ op.ray = .ok ray ∧
      (transcript s t).length ≤ 3 ∧
      Check.Follows (Check.PointOrRay ⟨rel op,b,shade b ray⟩) s (transcript s t)

theorem exact_of_lesson {p : Source ℚ} {w : Prepared ℚ} {s : Row ℚ} {out : Solution ℚ}
    (row : p.row = some s) (pass : Lesson w s out) : realSolutions p out := by
  cases out with
  | Constant all => exact fun x => rational_constant_sound row pass x
  | Isolated op b =>
    obtain ⟨t,ray,_,hray,_,accept⟩ := pass
    refine ⟨ray,hray,fun x => ?_⟩
    exact Check.checked_real (g := ⟨rel op,b,shade b ray⟩) row accept x

theorem checked_lesson (p : Statement) {history : History ℚ} (correct : Body p.script history) :
    ∃ out, solve p.prepared = .ok (.Ok out) ∧ Lesson {p.prepared with history} p.row out := by
  rw [solves_row]
  by_cases z : p.row.slope = 0
  · refine ⟨_, Elimination.constant p.row z, ?_⟩
    simp only [Lesson, constantAccepts, Bool.and_eq_true, decide_eq_true_eq]
    exact ⟨z,rfl⟩
  · obtain ⟨t,ht,hc⟩ := teach_exact p correct z
    obtain ⟨hs,_,ray,hray,hd⟩ := Elimination.diagram p.row (transcript p.row t)
    refine ⟨_, Elimination.isolated p.row z, t, ray, ht, hray, short _ _, ?_⟩
    apply (Check.checked_trace ..).mpr
    rw [hs,hd]
    exact hc

def readRow (w : Prepared ℚ) : Row ℚ :=
  ⟨⟨w.left.a,w.left.b⟩, rel w.sign, ⟨w.right.a,w.right.b⟩⟩

theorem row_exact (p : Statement) : readRow p.prepared = p.row := by
  cases e : p.right <;> simp [readRow, Statement.prepared, Statement.row, coeff, e]

/-- Each argument of a succeeding Rust stage is the result of the preceding
    stage. The independent checker starts from the written expression. -/
def Verified (input : Buffer) (source : Source ℚ) (out : Solution ℚ) : Prop :=
  ∃ problem w s,
    canonical.parse input = .ok (.Ok (.Single problem)) ∧
    lesson.Problem.prepare rational problem = .ok (.Ok w) ∧
    source.row = some s ∧ readRow w = s ∧
    solve w = .ok (.Ok out) ∧ realSolutions source out ∧
    ∃ history, History.compact rational w.history = .ok (.Ok history) ∧
      Lesson {w with history} s out

/-- All zero-, one- and two-operation scripts in the grouped language.
    This is a completeness result for encodings, with no parser-success,
    normalization-success or candidate-certificate hypothesis. -/
theorem verified_input (p : Statement) (ok : p.script.valid) :
    ∃ out, Verified p.input p.source out := by
  obtain ⟨history,h,correct⟩ := compact_body p.script ok
  obtain ⟨out,result,checked⟩ := checked_lesson p correct
  exact ⟨out,p.expected,p.prepared,p.row,parse_complete p p.input p.value,
    prepare_exact p ok,p.norm ok,row_exact p,result,exact_of_lesson (p.norm ok) checked,
    history,h,checked⟩

#print axioms exact_of_lesson
#print axioms row_exact
#print axioms checked_lesson
#print axioms verified_input
end TeacherKit.Wire

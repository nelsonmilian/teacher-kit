import Balance
import VerifiedInput

namespace TeacherKit.Balance
open Linear GradeSeven Aeneas.Std school school.lesson TeacherKit.Wire
open TeacherKit.Elimination (sign prepend realSolutions)
open TeacherKit.Reflected (rel shade)

def cleared (s : Row ℚ) (c : lesson.Balance ℚ) : Row ℚ :=
  ⟨⟨c.left.a,c.left.b⟩,s.op,⟨c.right.a,c.right.b⟩⟩

def clearStep (s : Row ℚ) (c : lesson.Balance ℚ) : Step ℚ :=
  ⟨.subtractTerm c.term,cleared s c⟩

def introSteps (s : Row ℚ) (c : lesson.Balance ℚ) (simplify : Bool) : List (Step ℚ) :=
  (if simplify then [⟨.simplify,s⟩] else []) ++
  (if c.term = 0 then [] else [clearStep s c])

theorem clear_exact (s : Row ℚ) :
    applyMove s (.subtractTerm (expected s).term) = some (cleared s (expected s)) := by
  simp [applyMove, Row.removeTerm, expected, cleared, residual, coeff, Row.slope]

theorem to_original (s : Row ℚ) (nz : s.slope ≠ 0) (simplify : Bool) (steps : List (Step ℚ))
    (tail : let t := cleared s (expected s); accepts t.solve t steps = true) :
    accepts s.solve s (introSteps s (expected s) simplify ++ steps) = true := by
  have h : accepts s.solve s
      ((if (expected s).term = 0 then [] else [clearStep s (expected s)]) ++ steps) = true := by
    split
    · next zero =>
      have eq : cleared s (expected s) = s := by
        have z : s.rhs.a = 0 := zero
        obtain ⟨l,op,⟨a,b⟩⟩ := s
        change a = 0 at z
        subst a
        simp [cleared, expected, residual, coeff, Row.slope]
      simpa only [eq, List.nil_append] using tail
    · exact prepend (st := clearStep s (expected s)) nz (clear_exact s) tail
  cases simplify
  · simpa [introSteps] using h
  · simp [introSteps,accepts,applyMove,h]

def Trace (s : Row ℚ) (c : lesson.Balance ℚ) (simplify : Bool) : Solution ℚ → Prop
  | .Constant all =>
      c.history = .X ∧ (cleared s c).lhs.a = 0 ∧ (cleared s c).rhs.a = 0 ∧
      constantAccepts (cleared s c) all = true ∧
      Check.Follows (fun t => constantAccepts t all = true) s (introSteps s c simplify)
  | .Isolated op b =>
      ∃ steps ray,
        History.teach rational c.history (sign s.op) false s.lhs.b s.rhs.b =
          .ok (.Ok ⟨false,sign s.op,steps⟩) ∧
        op.ray = .ok ray ∧
        Check.Follows (Check.PointOrRay ⟨rel op,b,shade b ray⟩) s
          (introSteps s c simplify ++ checkSteps steps)

theorem traced (s : Row ℚ) (simplify : Bool) :
    ∃ out, Elimination.compute s = .ok (.Ok out) ∧ Trace s (expected s) simplify out := by
  by_cases z : s.slope = 0
  · have pass : constantAccepts s (constantTruth s) = true := by
      simp only [constantAccepts, Bool.and_eq_true, decide_eq_true_eq]
      exact ⟨z,rfl⟩
    have done : constantAccepts (cleared s (expected s)) (constantTruth s) = true := by
      simp [constantAccepts,cleared,expected,residual,coeff,Row.slope,Row.delta] at pass ⊢
      exact ⟨z,pass.2⟩
    refine ⟨_,Elimination.constant s z,?_,?_,rfl,done,?_⟩
    · simp [expected,history,z]
    · exact z
    · have clear := (Check.approved_iff ..).mpr (clear_exact s)
      cases simplify <;> by_cases h : (expected s).term = 0 <;>
        simp [introSteps, clearStep, h, Check.Follows, clear, pass, done, Check.approved_iff,
          applyMove]
  · obtain ⟨steps,ht,hc⟩ := remaining s.slope s.lhs.b z (sign s.op) s.rhs.b
    have tail : let t := cleared s (expected s); accepts t.solve t (checkSteps steps) = true := by
      simpa only [cleared,expected,coeff,residual,facing,rel_sign] using hc
    have passed := to_original s z simplify _ tail
    obtain ⟨hs,_,ray,hray,hd⟩ := Elimination.diagram s (checkSteps steps)
    refine ⟨_,Elimination.isolated s z,steps,ray,ht,hray,?_⟩
    apply (Check.checked_trace ..).mpr
    rw [hs,hd]
    exact passed

/-- Any successfully normalized affine source can use the same elimination
    and checked route, including a variable on each side and equal slopes. -/
theorem all_rows {p : Source ℚ} {s : Row ℚ} (norm : p.row = some s) (simplify : Bool) :
    ∃ c out, lesson.Affine.balance rational (coeff s.lhs) (coeff s.rhs) = .ok c ∧
      applyMove s (.subtractTerm c.term) = some (cleared s c) ∧
      Elimination.compute s = .ok (.Ok out) ∧ Trace s c simplify out ∧ realSolutions p out := by
  obtain ⟨out,result,trace⟩ := traced s simplify
  refine ⟨_,out,balance_exact s,clear_exact s,result,trace,?_⟩
  cases out with
  | Constant all => exact fun x => Check.checked_all_none norm trace.2.2.2.2 x
  | Isolated op b =>
    obtain ⟨steps,ray,_,hray,accept⟩ := trace
    refine ⟨ray,hray,fun x => ?_⟩
    exact Check.checked_real (g := ⟨rel op,b,shade b ray⟩) norm accept x

#print axioms clear_exact
#print axioms traced
#print axioms all_rows
end TeacherKit.Balance

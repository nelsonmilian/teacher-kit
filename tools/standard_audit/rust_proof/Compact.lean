import Tutorial

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.lesson school.canonical school.decimal
open TeacherKit.Reflected (rel)
open TeacherKit.Elimination (sign prepend)

def singleScale (a : Aff ℚ) : History ℚ := .One ⟨.Divide,a.a,coeff variableX⟩

set_option maxHeartbeats 700000 in
theorem compact_exact (p : Script) (ok : p.valid) :
    History.compact rational p.history = .ok (.Ok p.history) ∨
    p.affine.b = 0 ∧ History.compact rational p.history = .ok (.Ok (singleScale p.affine)) := by
  cases p with
  | x | one => exact Or.inl rfl
  | two a b =>
    obtain ⟨f,m,hm⟩ := a
    obtain ⟨g,n,hn⟩ := b
    cases f <;> cases g <;> try exact Or.inl rfl
    all_goals
      simp [Script.valid, Stage.valid] at ok
      by_cases minus : n = -1
      · subst n
        simp [History.compact, Script.history, Stage.inverse, Stage.undo, Script.affine,
          Stage.outside, variableX, singleScale, rational, BuiltinClone, Elimination.exact, ok,
          Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch, neg_div]
      · have ne : n + 1 ≠ 0 := fun e => minus (eq_neg_of_add_eq_zero_left e)
        by_cases neg : n + 1 < 0 <;>
          simp [History.compact, Script.history, Stage.inverse, Stage.undo, Script.affine,
            Stage.outside, variableX, singleScale, rational, BuiltinClone, Elimination.exact, ok, neg, ne,
            Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]

theorem reverse_scale (a : Aff ℚ) (z : a.b = 0) (nz : a.a ≠ 0) (dir : Sign) (bound : ℚ) :
    ∃ i : Instruction ℚ,
      Inverse.perform rational ⟨.Divide,a.a,coeff variableX⟩ dir bound = .ok (.Ok i) ∧
      i.left = coeff variableX ∧
      applyMove (facing a dir bound) (step i).move = some (step i).after := by
    by_cases neg : a.a < 0 <;>
      simp [Inverse.perform, rational, Elimination.exact, BuiltinClone, flip, neg, nz,
        Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch, step, move, facing, applyMove,
        Row.map, Aff.map, coeff, variableX, div_eq_mul_inv, z]

theorem scale_body (p : Script) (z : p.affine.b = 0) : Body p (singleScale p.affine) := by
  intro nz op dir swap l r bound orient
  have slope : (facing p.affine dir bound).slope ≠ 0 := by simp [Row.slope,facing,nz]
  have h := reverse_scale p.affine z nz dir bound
  obtain ⟨i,hi,li,mi⟩ := h
  refine ⟨.One i, ?_, prepend (st := step i) slope mi ?_⟩
  · simp [History.teach, singleScale, orient, hi, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]
  · rw [step_row i li]; exact finished _ _

theorem compact_body (p : Script) (ok : p.valid) :
    ∃ h, History.compact rational p.history = .ok (.Ok h) ∧ Body p h := by
  rcases compact_exact p ok with same | ⟨z,scale⟩
  · exact ⟨_,same,teach_body p ok⟩
  · exact ⟨_,scale,scale_body p z⟩

#print axioms compact_exact
#print axioms compact_body
end TeacherKit.Wire

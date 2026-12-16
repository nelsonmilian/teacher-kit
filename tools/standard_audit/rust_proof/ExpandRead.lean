import Recover

namespace TeacherKit.Accept
open Linear Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.lesson

theorem change_read (c : Change) (h : Valid c.n) (arg : Affine ℚ) :
    lesson.Change.apply rational c arg =
      lesson.Change.apply rational (stage c h).change arg := by
  simp only [lesson.Change.apply,stage,Stage.change,value_read h,value_exact]

theorem expand_read (c : Chain) (h : ChainOK c) :
    lesson.Chain.expand rational c = lesson.Chain.expand rational (script c h).chain := by
  cases c with
  | X => rfl
  | One a => simp only [lesson.Chain.expand,script,Script.chain,change_read a h]
  | Two a b => simp only [lesson.Chain.expand,script,Script.chain,change_read a h.1,change_read b h.2]

def statement (p : Problem) (h : ParsedOK (.Single p)) : Statement :=
  ⟨script p.chain h.1,p.sign,quantity p.constant,small h.2,p.right⟩

theorem prepare_read (p : Problem) (h : ParsedOK (.Single p)) :
    lesson.Problem.prepare rational p =
      lesson.Problem.prepare rational (statement p h).expected := by
  simp only [lesson.Problem.prepare,statement,Statement.expected,expand_read p.chain h.1,
    value_read h.2,value_exact]
  rfl

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

/-- A zero divisor is the only invalid stage. Its argument can be any
    already normalized affine expression. -/
theorem invalid_stage (a : Stage) (bad : ¬a.valid) (x : Aff ℚ) :
    lesson.Change.apply rational a.change (coeff x) = .ok (.Err ()) := by
  obtain ⟨op,q,hq⟩ := a
  cases op <;> simp [Stage.valid] at bad
  subst q
  simp only [lesson.Change.apply,Stage.change,value_exact]
  simp [lesson.Op.apply,rational,Elimination.exact,BuiltinClone]

theorem invalid_expand (p : Script) (bad : ¬p.valid) :
    lesson.Chain.expand rational p.chain = .ok (.Err ()) := by
  have base : (⟨1,0⟩ : Affine ℚ) = coeff variableX := rfl
  cases p with
  | x => exact (bad True.intro).elim
  | one a => simp [Script.chain,lesson.Chain.expand,base,invalid_stage a bad]
  | two a b =>
    by_cases ha : a.valid
    · have hb : ¬b.valid := fun h => bad ⟨ha,h⟩
      simp [Script.chain,lesson.Chain.expand,base,apply_exact a ha,invalid_stage b hb]
    · simp [Script.chain,lesson.Chain.expand,base,invalid_stage a ha]

theorem invalid_expr (p : Script) (bad : ¬p.valid) : p.expr.normalize = none := by
  have zero (a : Stage) (no : ¬a.valid) (e : Expr ℚ) : (a.expression e).normalize = none := by
    obtain ⟨op,q,hq⟩ := a
    cases op <;> simp [Stage.valid] at no
    subst q
    cases h : e.normalize <;> simp [Stage.expression,Expr.normalize,h,Binary.normalize]
  cases p with
  | x => exact (bad True.intro).elim
  | one a => exact zero a bad _
  | two a b =>
    by_cases ha : a.valid
    · exact zero b (fun h => bad ⟨ha,h⟩) _
    · have first := zero a ha .x
      simp only [Script.expr]
      generalize a.expression .x = e at first ⊢
      obtain ⟨op,q,hq⟩ := b
      cases op <;> simp [Stage.expression,Expr.normalize,first]

#print axioms change_read
#print axioms expand_read
#print axioms prepare_read
#print axioms invalid_stage
#print axioms invalid_expand
#print axioms invalid_expr
end TeacherKit.Accept

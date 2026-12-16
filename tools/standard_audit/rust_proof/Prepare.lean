import Lower

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.canonical school.lesson school.decimal
open TeacherKit.Reflected (rel)
open TeacherKit.Elimination (sign)

def variableX : Aff ℚ := ⟨1,0⟩

def Script.valid : Script → Prop
  | .x => True
  | .one a => a.valid
  | .two a b => a.valid ∧ b.valid

def Script.expr : Script → Expr ℚ
  | .x => .x
  | .one a => a.expression .x
  | .two a b => b.expression (a.expression .x)

def Script.affine : Script → Aff ℚ
  | .x => variableX
  | .one a => a.outside variableX
  | .two a b => b.outside (a.outside variableX)

def Script.history : Script → History ℚ
  | .x => .X
  | .one a => .One (a.inverse variableX)
  | .two a b => .Two (a.inverse variableX) (b.inverse (a.outside variableX))

theorem Script.norm (p : Script) (ok : p.valid) : p.expr.normalize = some p.affine := by
  have h : (Expr.x : Expr ℚ).normalize = some variableX := rfl
  cases p with
  | x => exact h
  | one a => exact normalize_stage a ok h
  | two a b => exact normalize_stage b ok.2 (normalize_stage a ok.1 h)

@[simp] theorem one : rational.natural 1#u128 = .ok 1 := by simp [rational]
@[simp] theorem zero : rational.natural 0#u128 = .ok 0 := by simp [rational]

theorem expand_exact (p : Script) (ok : p.valid) :
    lesson.Chain.expand rational p.chain = .ok (.Ok (coeff p.affine,p.history)) := by
  have base : (⟨1,0⟩ : Affine ℚ) = coeff variableX := rfl
  cases p with
  | x => simp [Script.chain, lesson.Chain.expand, Script.history, Script.affine, base]
  | one a =>
    simp [Script.chain, lesson.Chain.expand, Script.history, Script.affine, base,
      apply_exact a ok, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]
  | two a b =>
    simp [Script.chain, lesson.Chain.expand, Script.history, Script.affine, base,
      apply_exact a ok.1, apply_exact b ok.2, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]

def Statement.source (p : Statement) : Source ℚ :=
  if p.right then ⟨.lit p.r, rel p.sign, p.script.expr⟩
  else ⟨p.script.expr, rel p.sign, .lit p.r⟩

def Statement.row (p : Statement) : Row ℚ :=
  if p.right then ⟨⟨0,p.r⟩, rel p.sign, p.script.affine⟩
  else ⟨p.script.affine, rel p.sign, ⟨0,p.r⟩⟩

def Statement.prepared (p : Statement) : Prepared ℚ :=
  ⟨coeff p.row.lhs, p.sign, coeff p.row.rhs, p.script.history, p.right⟩

theorem Statement.norm (p : Statement) (ok : p.script.valid) :
    p.source.row = some p.row := by
  cases e : p.right <;> simp [source, row, e, Source.row, p.script.norm ok, Expr.normalize]

theorem prepare_exact (p : Statement) (ok : p.script.valid) :
    lesson.Problem.prepare rational p.expected = .ok (.Ok p.prepared) := by
  cases e : p.right <;>
    simp [lesson.Problem.prepare, Statement.expected, expand_exact p.script ok, value_exact,
      Statement.prepared, Statement.row, e, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]
  all_goals rfl

@[simp] theorem sign_rel (op : Sign) : sign (rel op) = op := by cases op <;> rfl
@[simp] theorem rel_sign (op : Rel) : rel (sign op) = op := by cases op <;> rfl

def solve (p : Prepared ℚ) := p.sign.eliminate Elimination.exact p.left p.right

theorem solves_row (p : Statement) :
    solve p.prepared = Elimination.compute p.row := by
  have h : p.row.op = rel p.sign := by unfold Statement.row; split <;> rfl
  simp [solve, Statement.prepared, coeff, Elimination.compute, h]

#print axioms expand_exact
#print axioms Statement.norm
#print axioms prepare_exact
#print axioms solves_row
end TeacherKit.Wire

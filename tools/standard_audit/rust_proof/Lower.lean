import Statement
import Guard

namespace TeacherKit.Wire
open Linear Aeneas.Std school school.canonical school.lesson school.decimal

/-- Same exact-number contract as elimination, with unsigned conversion and
    the other elementary operations needed to build the two sides. -/
def rational : Number ℚ Unit where
  ScalarInst := Elimination.exact
  corecloneCloneInst := BuiltinClone _
  coreopsarithAddInst := ⟨fun x y => .ok (x + y)⟩
  coreopsarithMulInst := ⟨fun x y => .ok (x * y)⟩
  coreopsarithNegInst := ⟨fun x => .ok (-x)⟩
  natural n := .ok n.val

theorem value_exact {q : ℚ} (hq : Small q) :
    lesson.Literal.value rational (fields q hq) = .ok (.Ok q) := by
  have hd : (q.den : ℚ) ≠ 0 := Nat.cast_ne_zero.mpr q.den_nz
  have hq' : (q.num : ℚ) / q.den = q := by
    simpa only [Rat.cast_id] using (Rat.cast_def (K := ℚ) q).symm
  by_cases neg : q.num < 0
  · have h : (q.num.natAbs : ℚ) = -(q.num : ℚ) := by
      have e : (q.num.natAbs : ℤ) = -q.num := by omega
      simpa only [Int.cast_natCast, Int.cast_neg] using congrArg (fun i : ℤ => (i : ℚ)) e
    simp [lesson.Literal.value, fields, rational, Elimination.exact, hd, neg, h, hq']
  · have h : (q.num.natAbs : ℚ) = (q.num : ℚ) := by
      have e : (q.num.natAbs : ℤ) = q.num := by omega
      simpa only [Int.cast_natCast, Int.cast_neg] using congrArg (fun i : ℤ => (i : ℚ)) e
    simp [lesson.Literal.value, fields, rational, Elimination.exact, hd, neg, h, hq']

def coeff (a : Aff ℚ) : Affine ℚ := ⟨a.a, a.b⟩

@[simp] theorem map_exact (a : Aff ℚ) (k d : ℚ) :
    lesson.Affine.map rational (coeff a) k d = .ok (coeff (a.map k d)) := by
  simp [lesson.Affine.map, rational, BuiltinClone, coeff, Aff.map]

def Stage.valid (a : Stage) : Prop :=
  match a.op with
  | .Div => a.q ≠ 0
  | _ => True

def Stage.expression (a : Stage) (arg : Expr ℚ) : Expr ℚ :=
  match a.op with
  | .Add => .binary .add arg (.lit a.q)
  | .Sub => .binary .sub arg (.lit a.q)
  | .Mul => .binary .mul arg (.lit a.q)
  | .Div => .binary .div arg (.lit a.q)
  | .AddLeft => .binary .add (.lit a.q) arg
  | .SubLeft => .binary .sub (.lit a.q) arg
  | .MulLeft => .binary .mul (.lit a.q) arg

def Stage.outside (a : Stage) (x : Aff ℚ) : Aff ℚ :=
  match a.op with
  | .Add | .AddLeft => ⟨x.a, x.b+a.q⟩
  | .Sub => ⟨x.a, x.b-a.q⟩
  | .SubLeft => ⟨-x.a, a.q-x.b⟩
  | .Mul | .MulLeft => ⟨x.a*a.q, x.b*a.q⟩
  | .Div => ⟨x.a/a.q, x.b/a.q⟩

def Stage.undo (a : Stage) : Undo :=
  match a.op with
  | .Add | .AddLeft => .Subtract
  | .Sub => .Add
  | .SubLeft => .SubtractFrom
  | .Mul | .MulLeft => .Divide
  | .Div => .Multiply

def Stage.inverse (a : Stage) (x : Aff ℚ) : Inverse ℚ := ⟨a.undo,a.q,coeff x⟩

theorem normalize_stage (a : Stage) (ok : a.valid) {e : Expr ℚ} {x : Aff ℚ}
    (norm : e.normalize = some x) :
    (a.expression e).normalize = some (a.outside x) := by
  obtain ⟨op,q,hq⟩ := a
  cases op <;> simp [Stage.valid] at ok <;>
    simp [Stage.expression, Expr.normalize, norm, Binary.normalize, Stage.outside, ok, add_comm]
  intro z; simp [z, mul_comm]

theorem apply_exact (a : Stage) (ok : a.valid) (x : Aff ℚ) :
    lesson.Change.apply rational a.change (coeff x) =
      .ok (.Ok (coeff (a.outside x), a.inverse x)) := by
  simp [lesson.Change.apply, Stage.change, value_exact, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]
  obtain ⟨op,q,hq⟩ := a
  cases op <;> simp [Stage.valid] at ok <;>
    simp [lesson.Op.apply, lesson.Affine.map, rational, BuiltinClone, Elimination.exact,
      Stage.outside, Stage.inverse, Stage.undo, coeff, ok, div_eq_mul_inv, sub_eq_add_neg,
      add_comm, Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch]

#print axioms value_exact
#print axioms map_exact
#print axioms normalize_stage
#print axioms apply_exact
end TeacherKit.Wire

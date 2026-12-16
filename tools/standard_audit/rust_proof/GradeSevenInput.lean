import VerifiedInput

namespace TeacherKit.Wire
open Linear GradeSeven Aeneas.Std school school.canonical school.lesson school.decimal
open TeacherKit.Elimination (sign smallParameters fitsResult)

def encodeForm : (f : Form) → smallParameters f → Script
  | .px _ p, h => .one ⟨.MulLeft,p,h⟩
  | .xOver _ p, h => .one ⟨.Div,p,h⟩
  | .xPlus _ p, h => .one ⟨.Add,p,h⟩
  | .xMinus _ p, h => .one ⟨.Sub,p,h⟩
  | .plusX _ p, h => .one ⟨.AddLeft,p,h⟩
  | .minusX _ p, h => .one ⟨.SubLeft,p,h⟩
  | .pxPlus p q, h => .two ⟨.MulLeft,p,h.1⟩ ⟨.Add,q,h.2⟩
  | .pxMinus p q, h => .two ⟨.MulLeft,p,h.1⟩ ⟨.Sub,q,h.2⟩
  | .groupedPlus p q, h => .two ⟨.Add,q,h.2⟩ ⟨.MulLeft,p,h.1⟩
  | .groupedMinus p q, h => .two ⟨.Sub,q,h.2⟩ ⟨.MulLeft,p,h.1⟩

def encode (f : Form) (r : ℚ) (right : Bool) (h : smallParameters f) (hr : Small r) : Statement :=
  ⟨encodeForm f h, sign f.relation, r, hr, right⟩

theorem encode_valid (f : Form) (ok : f.valid) (h : smallParameters f) :
    (encodeForm f h).valid := by
  cases f <;> simp [Form.valid] at ok <;> simp [encodeForm, Script.valid, Stage.valid, ok]

theorem encode_source (f : Form) (r : ℚ) (right : Bool) (h : smallParameters f) (hr : Small r) :
    (encode f r right h hr).source = problem f r right := by
  have e : (encodeForm f h).expr = f.expression := by cases f <;> rfl
  simp [encode, Statement.source, problem, e]

theorem verified_fits {input : Buffer} {f : Form} {r : ℚ} {right : Bool} {out : Solution ℚ}
    (ok : f.valid) (h : smallParameters f) (hr : Small r)
    (verified : Verified input (problem f r right) out) : fitsResult out := by
  obtain ⟨problem',w,s,_,_,row,hw,result,_⟩ := verified
  obtain ⟨s',out',row',result',_,fits⟩ := Elimination.bounded f r right ok h hr
  rw [row] at row'
  cases row'
  subst s
  have same : Elimination.compute (readRow w) = solve w := by
    simp [Elimination.compute, readRow, solve]
  rw [same,result] at result'
  have eq := Result.ok_injective result'
  cases eq
  exact fits

/-- The input bytes are constructed without requiring a successful parse.
    Both placements of all ten valid forms give checked typed lessons and
    exact solution sets over the reals, with a bounded answer. -/
theorem grade_seven (f : Form) (r : ℚ) (right : Bool) (ok : f.valid)
    (h : smallParameters f) (hr : Small r) :
    ∃ out, Verified (encode f r right h hr).input (problem f r right) out ∧ fitsResult out := by
  obtain ⟨out,v⟩ := verified_input (encode f r right h hr) (encode_valid f ok h)
  rw [encode_source] at v
  exact ⟨out,v,verified_fits ok h hr v⟩

/-- The only undefined Grade 7 family is parsed, but lowering refuses it. -/
theorem zero_divisor (op : OrderSign) (r : ℚ) (right : Bool)
    (h : smallParameters (.xOver op 0)) (hr : Small r) :
    let p := encode (.xOver op 0) r right h hr
    ∃ v, canonical.parse p.input = .ok (.Ok (.Single v)) ∧
      lesson.Problem.prepare rational v = .ok (.Err ()) := by
  intro p
  refine ⟨_,parse_complete p _ p.value,?_⟩
  simp only [p, encode, encodeForm, Statement.expected, Script.chain, Stage.change,
    lesson.Problem.prepare, lesson.Chain.expand, lesson.Change.apply, value_exact]
  simp [lesson.Op.apply, rational, Elimination.exact, BuiltinClone,
    Aeneas.Std.core.result.Result.Insts.CoreOpsTry.branch,
    Aeneas.Std.core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]

#print axioms encode_source
#print axioms grade_seven
#print axioms zero_divisor
end TeacherKit.Wire

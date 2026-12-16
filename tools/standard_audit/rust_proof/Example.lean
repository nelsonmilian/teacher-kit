import Classroom
import Dispatch

namespace TeacherKit.Wire
open Linear GradeSeven Aeneas.Std school school.lesson

private def exampleForm : Form := .pxPlus 3 2
private theorem sizes : Elimination.smallParameters exampleForm := by
  exact ⟨⟨by decide +kernel,by decide +kernel⟩,⟨by decide +kernel,by decide +kernel⟩⟩
private theorem five : Small 5 := ⟨by decide +kernel,by decide +kernel⟩
private def assignment3 := encode exampleForm 5 false sizes five
private def input3 := classroom exampleForm .Eq 5 false sizes five
private def worked : Tutorial ℚ :=
  ⟨false,.Eq,.Two ⟨.Subtract,2,⟨3,0⟩,.Eq,3⟩ ⟨.Divide,3,⟨1,0⟩,.Eq,1⟩⟩

/-- The bytes, answer, and actual ordered instructions in a concrete example.
    Decimal 51,120,43,50,61,53 are the ASCII characters in the statement. -/
private theorem parts :
    ∃ input : Buffer, input.val.map UScalar.val = "3x+2=5".toList.map Char.toNat ∧
      Verified input (problem (.pxPlus 3 2) 5 false) (.Isolated .Eq 1) ∧
      ∃ raw w hist t, canonical.parse input = .ok (.Ok (.Single raw)) ∧
        lesson.Problem.prepare rational raw = .ok (.Ok w) ∧
        History.compact rational w.history = .ok (.Ok hist) ∧
        teach {w with history := hist} = .ok (.Ok t) ∧
        transcript (readRow w) t = [⟨.subtract 2,⟨⟨3,0⟩,.eq,⟨0,3⟩⟩⟩, ⟨.divide 3,⟨⟨1,0⟩,.eq,⟨0,1⟩⟩⟩] := by
  have valid : exampleForm.valid := trivial
  have ok := encode_valid exampleForm valid sizes
  have parsed : canonical.parse input3 = .ok (.Ok (.Single assignment3.expected)) :=
    (same_parse exampleForm .Eq 5 false sizes five).trans (parse_complete assignment3 _ assignment3.value)
  have prep := prepare_exact assignment3 ok
  refine ⟨input3,?_,?_,assignment3.expected,assignment3.prepared,assignment3.script.history,
    worked,parsed,prep,?_,?_,rfl⟩
  · simp only [input3,classroom,Slice.from]
    decide +kernel
  · obtain ⟨out,v,_⟩ := grade_seven_classroom exampleForm 5 false valid sizes five
    have eq : out = .Isolated .Eq 1 := by
      obtain ⟨raw,w,s,r,h,_,_,result,_⟩ := v
      change canonical.parse input3 = .ok (.Ok (.Single raw)) at r
      rw [parsed] at r
      cases Result.ok_injective r
      rw [prep] at h
      cases Result.ok_injective h
      rw [solves_row,Elimination.isolated assignment3.row (by decide +kernel)] at result
      have unique := Result.ok_injective result
      cases unique
      have row : assignment3.row = ⟨⟨3,2⟩,.eq,⟨0,5⟩⟩ := by
        simp only [assignment3, encode, exampleForm, encodeForm, Statement.row, Form.relation,
          Elimination.sign, Reflected.rel, Script.affine, Stage.outside, variableX, Bool.false_eq_true, ite_false]
        norm_num
      rw [row]
      norm_num [Row.solve, Row.slope, Row.delta, Elimination.sign]
    exact eq ▸ v
  · rfl
  · simp [teach, History.teach,assignment3,encode,exampleForm,encodeForm,Statement.prepared,
      Script.history, Statement.row, Form.relation, Elimination.sign, Stage.outside, Stage.inverse, Stage.undo, variableX, Sign.orient,
      rational, Elimination.exact, Inverse.perform, Reflected.exactSub, BuiltinClone, coeff, worked,
      core.result.Result.Insts.CoreOpsTry.branch]
    norm_num

/-- The actual top-level solver returns the answer and the route that the
    adapter renders. This is a literal input, not an assumed parsed row. -/
theorem three_x_plus_two :
    ∃ input : Buffer, input.val.map UScalar.val = "3x+2=5".toList.map Char.toNat ∧
      ∃ w route, school.assignment.solve rational input = .ok (.Ok (some w)) ∧
        w.answer = .Isolated .Eq 1 ∧ school.assignment.Work.teach rational w = .ok (.Ok route) ∧
        Dispatch.moves (Dispatch.row w) false route =
          [⟨.subtract 2,⟨⟨3,0⟩,.eq,⟨0,3⟩⟩⟩, ⟨.divide 3,⟨⟨1,0⟩,.eq,⟨0,1⟩⟩⟩] ∧
        Elimination.realSolutions (problem (.pxPlus 3 2) 5 false) w.answer := by
  obtain ⟨input,bytes,v,raw,p,hist,t,parse,prep,compact,ht,steps⟩ := parts
  obtain ⟨_,_,_,pa,pr,_,_,result,real,_⟩ := v
  rw [parse] at pa
  cases Result.ok_injective pa
  rw [prep] at pr
  cases Result.ok_injective pr
  have run := Dispatch.solve_single parse prep compact result
  refine ⟨input,bytes,_,some ⟨none,t⟩,run,rfl,?_,steps,real⟩
  change History.teach rational hist p.sign p.swap p.left.b p.right.b = _ at ht
  simp [school.assignment.Work.teach,ht,core.result.Result.Insts.CoreOpsTry.branch]

#print axioms three_x_plus_two
end TeacherKit.Wire

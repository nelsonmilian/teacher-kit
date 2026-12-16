import TwoSides

namespace TeacherKit.Dispatch
open Linear Aeneas.Std school school.lesson school.assignment TeacherKit.Wire
open TeacherKit.Elimination (sign realSolutions)
open TeacherKit.Reflected (rel shade)
open TeacherKit.Balance (VerifiedPair introSteps)

def row (w : Work ℚ) : Row ℚ :=
  ⟨⟨w.left.a,w.left.b⟩,rel w.sign,⟨w.right.a,w.right.b⟩⟩

/-- Read the Rust result, including which side is cleared and which tutorial
    was selected. The renderer may first display the normalized line. -/
def moves (s : Row ℚ) (simplify : Bool) : Option (Route ℚ) → List (Step ℚ)
  | none => []
  | some ⟨none,t⟩ => transcript s t
  | some ⟨some c,t⟩ => introSteps s c simplify ++ transcript (Balance.cleared s c) t

def passed (s : Row ℚ) (steps : List (Step ℚ)) : Solution ℚ → Prop
  | .Constant all => Check.Follows (fun t => constantAccepts t all = true) s steps
  | .Isolated op b =>
    ∃ ray, op.ray = .ok ray ∧
      Check.Follows (Check.PointOrRay ⟨rel op,b,shade b ray⟩) s steps

/-- No fallback, no assumed parse and no existentially chosen route.
    Both values come from calls to the two production entry points. -/
def Delivered (input : Buffer) (source : Source ℚ) (simplify : Bool) (out : Solution ℚ) : Prop :=
  ∃ w route,
    school.assignment.solve rational input = .ok (.Ok (some w)) ∧
    Work.teach rational w = .ok (.Ok route) ∧
    source.row = some (row w) ∧ w.answer = out ∧
    passed (row w) (moves (row w) simplify route) out ∧ realSolutions source out

theorem new_exact {left right : Affine ℚ} {op : Sign} {out : Solution ℚ} (plan : Plan ℚ)
    (h : op.eliminate Elimination.exact left right = .ok (.Ok out)) :
    Work.new rational left op right plan = .ok (.Ok ⟨left,op,right,plan,out⟩) := by
  simp [Work.new, Affine.Insts.CoreCloneClone.clone, rational, BuiltinClone, h,
    core.result.Result.Insts.CoreOpsTry.branch]

theorem solve_single {input : Buffer} {raw : canonical.Problem} {p : Prepared ℚ}
    {hist : History ℚ} {out : Solution ℚ}
    (parse : canonical.parse input = .ok (.Ok (.Single raw)))
    (prep : lesson.Problem.prepare rational raw = .ok (.Ok p))
    (comp : History.compact rational p.history = .ok (.Ok hist))
    (result : Wire.solve p = .ok (.Ok out)) :
    school.assignment.solve rational input =
      .ok (.Ok (some ⟨p.left,p.sign,p.right,.Invert p.swap hist,out⟩)) := by
  simp [school.assignment.solve,parse,prep,comp,new_exact _ result,core.result.Result.Insts.CoreOpsTry.branch]

theorem single {input : Buffer} {source : Source ℚ} {out : Solution ℚ}
    (v : Verified input source out) (simplify : Bool) : Delivered input source simplify out := by
  obtain ⟨raw,p,s,parse,prep,norm,rs,result,real,hist,comp,lesson⟩ := v
  subst s
  have h := solve_single parse prep comp result
  cases out with
  | Constant all =>
    refine ⟨_,none,h,?_,norm,rfl,lesson,real⟩
    simp [Work.teach]
  | Isolated op b =>
    obtain ⟨t,ray,ht,hray,_,steps⟩ := lesson
    refine ⟨_,some ⟨none,t⟩,h,?_,norm,rfl,⟨ray,hray,steps⟩,real⟩
    change History.teach rational hist p.sign p.swap p.left.b p.right.b = _ at ht
    simp [Work.teach,ht,core.result.Result.Insts.CoreOpsTry.branch]

theorem refused {input : Buffer} {raw : canonical.Problem}
    (parse : canonical.parse input = .ok (.Ok (.Single raw)))
    (bad : lesson.Problem.prepare rational raw = .ok (.Err ())) :
    school.assignment.solve rational input = .ok (.Err ()) := by
  simp [school.assignment.solve,parse,bad,core.result.Result.Insts.CoreOpsTry.branch,
    core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]

theorem fallback {input : Buffer} (miss : canonical.parse input = .ok (.Err ())) :
    school.assignment.solve rational input = .ok (.Ok none) := by
  simp [school.assignment.solve,miss]

def count : History ℚ → Nat
  | .X => 0
  | .One _ => 1
  | .Two _ _ => 2

theorem multiple (l r : History ℚ) :
    multistep l r = .ok (decide (2 ≤ count l + count r)) := by
  cases l <;> cases r <;> rfl

theorem both {input : Buffer} {source : Source ℚ} {out : Solution ℚ} {simplify : Bool}
    (v : VerifiedPair input source simplify out) : Delivered input source simplify out := by
  obtain ⟨l,op,r,la,ra,lh,rh,il,ir,s,c,parse,exl,exr,cl,cr,norm,left,right,hs,bal,_,result,trace,real⟩ := v
  have op' : op = sign s.op := by rw [← hs,sign_rel]
  subst op la ra
  let plan : Plan ℚ := .Balance (decide (2 ≤ count il + count ir))
  let w : Work ℚ := ⟨coeff s.lhs,sign s.op,coeff s.rhs,plan,out⟩
  have run : school.assignment.solve rational input = .ok (.Ok (some w)) := by
    simp [school.assignment.solve,parse,exl,exr,cl,cr,multiple,new_exact _ result,
      core.result.Result.Insts.CoreOpsTry.branch,w,plan]
  have rs : row w = s := by simp [row,w,coeff]
  have teach (steps : Instructions ℚ)
      (ht : History.teach rational c.history (sign s.op) false s.lhs.b s.rhs.b =
        .ok (.Ok ⟨false,sign s.op,steps⟩)) :
      Work.teach rational w = .ok (.Ok (some ⟨some c,⟨false,sign s.op,steps⟩⟩)) := by
    simp [Work.teach,w,plan,bal,show ∀ x, (coeff x).b = x.b from fun x => rfl,ht,
      core.result.Result.Insts.CoreOpsTry.branch]
  have final (steps : Instructions ℚ)
      (ht : History.teach rational c.history (sign s.op) false s.lhs.b s.rhs.b =
        .ok (.Ok ⟨false,sign s.op,steps⟩))
      (hc : passed s (introSteps s c simplify ++ checkSteps steps) out) :
      Delivered input source simplify out := by
    refine ⟨w,_,run,teach steps ht,by rw [rs,norm],rfl,?_,real⟩
    rw [rs]
    exact hc
  cases out with
  | Constant all =>
    obtain ⟨zero,_,_,_,pass⟩ := trace
    apply final .Done
    · simp [zero,History.teach, Sign.orient]
    · simpa [passed, checkSteps] using pass
  | Isolated op b =>
    obtain ⟨steps,ray,ht,hray,pass⟩ := trace
    exact final steps ht ⟨ray,hray,pass⟩

#print axioms multiple
#print axioms both

#print axioms new_exact
#print axioms solve_single
#print axioms single
#print axioms refused
#print axioms fallback
end TeacherKit.Dispatch

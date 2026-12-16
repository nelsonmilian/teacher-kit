import SpellShift

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch

theorem Shifted.no_slash (h : Shifted v z b) {t : Bytes} (endAt : Boundary t) :
    (front (b ++ t)).val ≠ 47 := by
  cases h with
  | same => exact fun e => endAt.stop.2 (UScalar.eq_of_val_eq e)
  | shift pm _ _ => rcases pm with rfl|rfl <;> simp [front]

theorem Written.operand (h : Written z b) : Operand b z := by
  have quot (n : Literal) : canonical.join (.Variable .X) 47#u8 (.Number n) =
      .ok (.Ok (.Variable (.One ⟨.Div,n⟩))) := by rfl
  cases h with
  | grouped g => exact g.operand
  | number bare =>
    rw [← List.append_nil b]
    apply bare.prefixed (more := []) (fun _ endAt => endAt.stop)
    intro t s endAt input
    change s.val = t at input
    refine ⟨s,?_,input⟩
    rcases endAt with e|e|e|e <;> simp [coefficient,peek input,e] <;> rfl
  | x sh =>
    apply from_x
    intro t s endAt input
    obtain ⟨r,ok,vr⟩ := sh.read (.inl endAt) input
    exact ⟨r,by simp [leading_x,peek input,sh.no_slash endAt,ok],vr⟩
  | @divide n a bare =>
    apply from_x
    intro t s endAt input
    have ss : s.val = 47#u8 :: (a ++ t) := input
    obtain ⟨c,cs,eq,lo,_⟩ := bare.lead
    have v : (s.drop 1#usize).val = c :: (cs ++ t) := by rw [dropped ss,eq]; rfl
    have ne : c ≠ 40#u8 := by intro e; subst c; change 45 ≤ 40 at lo; omega
    obtain ⟨r,ok,vr⟩ := bare.scalar_ok endAt.stop.1 endAt.stop.2 (dropped ss)
    exact ⟨r,by simp [leading_x,first ss,rest ss,first v,ne,ok,quot],vr⟩
  | @divideByFraction n valid =>
    apply from_x
    intro t s _ input
    have ss : s.val = 47#u8 :: 40#u8 :: (fraction n ++ 41#u8 :: t) := by simpa using input
    have st := dropped ss
    obtain ⟨r,ok,vr⟩ := valid.literal_ok (dropped st)
    exact ⟨r,by simp [leading_x,first ss,rest ss,first st,rest st,ok,quot],vr⟩
  | addLeft bare | subLeft bare =>
    apply bare.prefixed
    · intro t _; simp [delimiter,front]
    intro t s _ input
    simp only [List.cons_append,List.nil_append] at input
    refine ⟨_,?_,dropped (dropped input)⟩
    simp [coefficient,first input,rest input,eaten (dropped input)]
    split <;> first | contradiction | simp [canonical.join]
    split <;> first | contradiction | simp
  | @scale n a _ more bare sh =>
    apply bare.prefixed
    · intro t _; simp [delimiter,front]
    intro t s endAt input
    have ss : s.val = 120#u8 :: (more ++ t) := input
    have prod : canonical.join (.Number n) 42#u8 (.Variable .X) =
        .ok (.Ok (.Variable (.One ⟨.MulLeft,n⟩))) := by rfl
    obtain ⟨r,ok,vr⟩ := sh.read (.inl endAt) (dropped ss)
    refine ⟨r,?_,vr⟩
    simp [coefficient,first ss,rest ss,prod,ok]
    rfl
  | @group n a v more _ bare sh j =>
    apply bare.prefixed
    · intro t _; simp [delimiter,front]
    intro t s _ input
    have ss : s.val = 40#u8 :: 120#u8 :: (more ++ 41#u8 :: t) := by simpa using input
    obtain ⟨r,ok,vr⟩ := sh.read (.inr rfl) (dropped (dropped ss))
    refine ⟨_,?_,dropped vr⟩
    simp [coefficient,first ss,rest ss,eaten (dropped ss),ok,j.properties.1,eaten vr]
    rfl

#print axioms Shifted.no_slash
#print axioms Written.operand
end TeacherKit.Accept

import ReadShift

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

theorem read_coefficient {n : Literal} {a : Bytes} (bare : Bare true n a) (s : Buffer) :
    coefficient n s = .ok (.Err ()) ∨
    ∃ z rem b, coefficient n s = .ok (.Ok (z,rem)) ∧ Written z (a ++ b) ∧ s.val = b ++ rem.val := by
  have top := peek (s := s) rfl
  by_cases x : front s.val = 120#u8
  · have ss := split_byte x (by decide)
    have prod : canonical.join (.Number n) 42#u8 (.Variable .X) =
        .ok (.Ok (.Variable (.One ⟨.MulLeft,n⟩))) := by rfl
    rcases read_shift (.Variable (.One ⟨.MulLeft,n⟩)) (s.drop 1#usize) with fail | ⟨z,t,b,ok,sh,hb⟩
    · left; simp [coefficient,top,x]; split <;> first | contradiction | simp [prod,rest ss,fail]
    refine .inr ⟨z,t,120#u8 :: b,?_,.scale bare sh,?_⟩
    · simp [coefficient,top,x]; split <;> first | contradiction | simp [prod,rest ss,ok]
    · rw [hb] at ss; exact ss
  by_cases pm : front s.val = 43#u8 ∨ front s.val = 45#u8
  · have ss := split_byte (s := s) rfl (by rcases pm with e|e <;> rw [e] <;> decide)
    have plus : canonical.join (.Number n) 43#u8 (.Variable .X) =
        .ok (.Ok (.Variable (.One ⟨.AddLeft,n⟩))) := by rfl
    have minus : canonical.join (.Number n) 45#u8 (.Variable .X) =
        .ok (.Ok (.Variable (.One ⟨.SubLeft,n⟩))) := by rfl
    rcases consume (s.drop 1#usize) 120#u8 (by decide) with fail | ⟨t,ok,hb⟩
    · left
      rcases pm with e|e <;> simp [coefficient,top,e] <;> split <;>
        first | contradiction | simp [plus,minus,rest ss,fail]
    rw [hb] at ss
    rcases pm with e|e
    · refine .inr ⟨_,t,[43#u8,120#u8],?_,.addLeft bare,by rw [e] at ss; exact ss⟩
      simp [coefficient,top,e]; split <;> first | contradiction | simp [plus,rest (split_byte e (by decide)),ok]
    · refine .inr ⟨_,t,[45#u8,120#u8],?_,.subLeft bare,by rw [e] at ss; exact ss⟩
      simp [coefficient,top,e]; split <;> first | contradiction | simp [minus,rest (split_byte e (by decide)),ok]
  by_cases par : front s.val = 40#u8
  · have ss := split_byte par (by decide)
    rcases consume (s.drop 1#usize) 120#u8 (by decide) with fail | ⟨t,op,hb⟩
    · left; simp [coefficient,top,par]; split <;> first | contradiction | simp [rest ss,fail]
    rcases read_shift (.Variable .X) t with fail | ⟨v,u,b,ok,sh,hc⟩
    · left; simp [coefficient,top,par]; split <;> first | contradiction | simp [rest ss,op,fail]
    rcases read_join (.Number n) 42#u8 v with fail | ⟨z,prod,mul⟩
    · left; simp [coefficient,top,par]; split <;> first | contradiction | simp [rest ss,op,ok,fail]
    rcases consume u 41#u8 (by decide) with fail | ⟨r,cl,hd⟩
    · left; simp [coefficient,top,par]; split <;> first | contradiction | simp [rest ss,op,ok,prod,fail]
    refine .inr ⟨z,r,40#u8 :: 120#u8 :: (b ++ [41#u8]),?_,.group bare sh mul,?_⟩
    · simp [coefficient,top,par]; split <;> first | contradiction | simp [rest ss,op,ok,prod,cl]
    · simp [ss,hb,hc,hd]
  refine .inr ⟨.Number n,s,[],?_,by simpa using Written.number bare,rfl⟩
  simp [coefficient,top]
  split <;> grind

/-- Each successful operand consumes a complete expression in the grammar.
    The suffix is kept verbatim for the comparison or end-of-input test. -/
theorem read_operand (s : Buffer) :
    operand s = .ok (.Err ()) ∨
    ∃ z rem b, operand s = .ok (.Ok (z,rem)) ∧ Written z b ∧ s.val = b ++ rem.val := by
  have top := peek (s := s) rfl
  by_cases par : front s.val = 40#u8
  · rcases read_side 2#u8 s with fail | ⟨z,r,b,ok,h,hb⟩
    · left; simp [operand,top,par]; split <;> first | contradiction | exact fail
    refine .inr ⟨z,r,b,?_,.grouped h,hb⟩
    simp [operand,top,par]; split <;> first | contradiction | exact ok
  by_cases x : front s.val = 120#u8
  · have ss := split_byte x (by decide)
    rcases read_leading (s.drop 1#usize) with fail | ⟨z,r,b,ok,h,hb⟩
    · left; simp [operand,top,x]; split <;> first | contradiction | simp [rest ss,fail]
    refine .inr ⟨z,r,_,?_,h,?_⟩
    · simp [operand,top,x]; split <;> first | contradiction | simp [rest ss,ok]
    · rw [hb] at ss; exact ss
  rcases read_scalar s true with fail | ⟨n,t,a,num,bare,ha⟩
  · left; simp [operand,top]; split <;> first | contradiction | simp [fail]
  rcases read_coefficient bare t with fail | ⟨z,r,b,ok,h,hb⟩
  · left; simp [operand,top]; split <;> first | contradiction | simp [num,fail]
  refine .inr ⟨z,r,_,?_,h,by simp [ha,hb]⟩
  simp [operand,top]; split <;> first | contradiction | simp [num,ok]

#print axioms read_coefficient
#print axioms read_operand
end TeacherKit.Accept

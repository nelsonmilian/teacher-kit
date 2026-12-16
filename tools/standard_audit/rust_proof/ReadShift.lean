import ReadGrouped

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

inductive Shifted : Side → Side → Bytes → Prop
  | same : Shifted v v []
  | shift : (c = 43#u8 ∨ c = 45#u8) → Bare true n b → Joined v c (.Number n) out →
      Shifted v out (c :: b)

/-- Independent grammar for compact operands. Multiplication by a number
    applies to the x alone in 3x+2 and to the entire group in 3(x+2). -/
inductive Written : Side → Bytes → Prop
  | grouped : Grouped v b → Written v b
  | number : Bare true n b → Written (.Number n) b
  | x : Shifted (.Variable .X) out b → Written out (120#u8 :: b)
  | divide : Bare false n b → Written (.Variable (.One ⟨.Div,n⟩)) (120#u8 :: 47#u8 :: b)
  | divideByFraction : Valid n → Written (.Variable (.One ⟨.Div,n⟩))
      (120#u8 :: 47#u8 :: 40#u8 :: (fraction n ++ [41#u8]))
  | addLeft : Bare true n b → Written (.Variable (.One ⟨.AddLeft,n⟩)) (b ++ [43#u8,120#u8])
  | subLeft : Bare true n b → Written (.Variable (.One ⟨.SubLeft,n⟩)) (b ++ [45#u8,120#u8])
  | scale : Bare true n a → Shifted (.Variable (.One ⟨.MulLeft,n⟩)) out b →
      Written out (a ++ 120#u8 :: b)
  | group : Bare true n a → Shifted (.Variable .X) v b → Joined (.Number n) 42#u8 v out →
      Written out (a ++ 40#u8 :: 120#u8 :: (b ++ [41#u8]))

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

theorem read_shift (v : Side) (s : Buffer) :
    shift v s = .ok (.Err ()) ∨
    ∃ out rem b, shift v s = .ok (.Ok (out,rem)) ∧ Shifted v out b ∧ s.val = b ++ rem.val := by
  have top := peek (s := s) rfl
  by_cases pm : front s.val = 43#u8 ∨ front s.val = 45#u8
  · have eq := split_byte (s := s) rfl (by rcases pm with e|e <;> rw [e] <;> decide)
    rcases read_scalar (s.drop 1#usize) true with fail | ⟨n,t,b,ok,bare,bytes⟩
    · left; rcases pm with e|e <;> simp [shift,top,rest eq,e,fail] <;>
        split <;> first | contradiction | simp
    rcases read_join v (front s.val) (.Number n) with fail | ⟨z,joined,valid⟩
    · left
      rcases pm with e|e <;> rw [e] at fail <;> simp [shift,top,rest eq,e,ok,fail] <;>
        split <;> first | contradiction | simp
    refine .inr ⟨z,t,_,?_,.shift pm bare valid,?_⟩
    · rcases pm with e|e <;> rw [e] at joined <;> simp [shift,top,rest eq,e,ok,joined] <;>
        split <;> first | contradiction | simp
    · rw [bytes] at eq; exact eq
  · refine .inr ⟨v,s,[],?_,.same,rfl⟩
    simp [shift,top]
    split <;> first | grind | simp

theorem read_leading (s : Buffer) :
    leading_x s = .ok (.Err ()) ∨
    ∃ out rem b, leading_x s = .ok (.Ok (out,rem)) ∧ Written out (120#u8 :: b) ∧ s.val = b ++ rem.val := by
  have top := peek (s := s) rfl
  have quot (n : Literal) : canonical.join (.Variable .X) 47#u8 (.Number n) =
      .ok (.Ok (.Variable (.One ⟨.Div,n⟩))) := by rfl
  by_cases div : front s.val = 47#u8
  · have ss := split_byte div (by decide)
    generalize ht : s.drop 1#usize = t at ss ⊢
    have next := peek (s := t) rfl
    by_cases par : front t.val = 40#u8
    · have st := split_byte par (by decide)
      rcases read_literal (t.drop 1#usize) with fail | ⟨n,u,ok,valid,src⟩
      · left; simp [leading_x,top,div,rest ss,ht,next,par,rest st,fail]
      refine .inr ⟨_,u,_,?_,.divideByFraction valid,?_⟩
      · simp [leading_x,top,div,rest ss,ht,next,par,rest st,ok,quot]
      · simp [ss,st,src]
    · rcases read_scalar t false with fail | ⟨n,u,b,ok,bare,src⟩
      · left; simp [leading_x,top,div,rest ss,ht,next,par,fail]
      refine .inr ⟨_,u,_,?_,.divide bare,?_⟩
      · simp [leading_x,top,div,rest ss,ht,next,par,ok,quot]
      · rw [src] at ss; exact ss
  · have ne : (front s.val).val ≠ 47 := by intro e; exact div (by apply UScalar.eq_of_val_eq; exact e)
    rcases read_shift (.Variable .X) s with fail | ⟨out,t,b,ok,part,src⟩
    · left; simp [leading_x,top,ne,fail]
    exact .inr ⟨out,t,b,by simp [leading_x,top,ne,ok],.x part,src⟩

#print axioms read_shift
#print axioms read_leading
end TeacherKit.Accept

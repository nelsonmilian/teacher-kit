import ReadBack

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

def Valid (n : Literal) : Prop :=
  n.numerator.val ≤ Size.limit ∧ n.denominator.val ≤ Size.limit ∧ n.denominator ≠ 0#u128

def whole (n : Literal) : Bytes :=
  if n.negative then 45#u8 :: decimalText n.numerator.val else decimalText n.numerator.val

def fraction (n : Literal) : Bytes := whole n ++ 47#u8 :: decimalText n.denominator.val

/-- After x/ a bare divisor may only be an integer. A fraction there
    requires parentheses. Other compact numbers permit either spelling. -/
def Bare (allow : Bool) (n : Literal) (b : Bytes) : Prop :=
  Valid n ∧ ((n.denominator = 1#u128 ∧ b = whole n) ∨ (allow = true ∧ b = fraction n))

theorem split_byte {s : Buffer} {c : U8} (eq : front s.val = c) (nz : c ≠ 0#u8) :
    s.val = c :: (s.drop 1#usize).val := by
  cases h : s.val with
  | nil => rw [h] at eq; exact (nz eq.symm).elim
  | cons v t =>
    rw [h] at eq
    rw [dropped h]
    exact congrArg (fun b => b :: t) eq

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

theorem read_literal (s : Buffer) :
    literal s = .ok (.Err ()) ∨
    ∃ n rem, literal s = .ok (.Ok (n,rem)) ∧ Valid n ∧ s.val = fraction n ++ 41#u8 :: rem.val := by
  obtain ⟨c,body,hc,hb,orig⟩ := optional_sign s
  rcases read_unsigned body with bad | ⟨a,t,ra,sa,ba⟩
  · left; simp [literal,hc,hb,bad]
  rcases consume t 47#u8 (by decide) with bad | ⟨u,slash,st⟩
  · left; simp [literal,hc,hb,ra,bad]
  rcases read_unsigned u with bad | ⟨b,v,rb,sb,bb⟩
  · left; simp [literal,hc,hb,ra,slash,bad]
  rcases consume v 41#u8 (by decide) with bad | ⟨rem,par,sv⟩
  · left; simp [literal,hc,hb,ra,slash,rb,bad]
  by_cases z : b = 0#u128
  · left; simp [literal,hc,hb,ra,slash,rb,par,z]
  refine .inr ⟨⟨decide (c = 45#u8),a,b⟩,rem,?_,⟨ba,bb,z⟩,?_⟩
  · simp [literal,hc,hb,ra,slash,rb,par,z]
  · by_cases sign : c = 45#u8 <;> simp [orig,sa,st,sb,sv,whole,fraction,sign]

theorem read_scalar (s : Buffer) (allow : Bool) :
    scalar s allow = .ok (.Err ()) ∨
    ∃ n rem b, scalar s allow = .ok (.Ok (n,rem)) ∧ Bare allow n b ∧ s.val = b ++ rem.val := by
  obtain ⟨c,body,hc,hb,orig⟩ := optional_sign s
  rcases read_unsigned body with bad | ⟨a,t,ra,sa,ba⟩
  · left; simp [scalar,hc,hb,bad]
  have peekT := peek (s := t) rfl
  by_cases take : allow = true ∧ front t.val = 47#u8
  · have st := split_byte take.2 (by decide)
    rcases read_unsigned (t.drop 1#usize) with bad | ⟨b,rem,rb,sb,bb⟩
    · left; simp [scalar,hc,hb,ra,take.1,peekT,take.2,rest st,bad]
    by_cases z : b = 0#u128
    · left; simp [scalar,hc,hb,ra,take.1,peekT,take.2,rest st,rb,z]
    refine .inr ⟨⟨decide (c = 45#u8),a,b⟩,rem,_,?_,⟨⟨ba,bb,z⟩,.inr ⟨take.1,rfl⟩⟩,?_⟩
    · simp [scalar,hc,hb,ra,take.1,peekT,take.2,rest st,rb,z]
    · by_cases sign : c = 45#u8 <;> simp only [orig,sa,st,sb] <;> simp [whole,fraction,sign]
  · refine .inr ⟨⟨decide (c = 45#u8),a,1#u128⟩,t,_,?_,
        ⟨⟨ba,show 1 ≤ Size.limit by decide +kernel,show 1#u128 ≠ 0#u128 by decide⟩,.inl ⟨rfl,rfl⟩⟩,?_⟩
    · cases allow with
      | false => simp [scalar,hc,hb,ra]
      | true =>
        have neq : front t.val ≠ 47#u8 := fun eq => take ⟨rfl,eq⟩
        simp [scalar,hc,hb,ra,peekT,neq]
    · by_cases sign : c = 45#u8 <;> simp [whole,orig,sa,sign]

#print axioms split_byte
#print axioms read_literal
#print axioms read_scalar
end TeacherKit.Accept

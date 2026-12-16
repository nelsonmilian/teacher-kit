import Literal

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.decimal

/-- Every byte is either a delimiter or a decimal digit. -/
theorem digit_or (c : U8) :
    (c.val < 48 ∨ 57 < c.val) ∨ ∃ d : Digit, c = ascii d := by
  by_cases bad : c.val < 48 ∨ 57 < c.val
  · exact .inl bad
  refine .inr ⟨⟨c.val - 48,by omega⟩,?_⟩
  apply UScalar.eq_of_val_eq
  rw [ascii_value]
  change c.val = 48 + (c.val - 48)
  omega

/-- On arbitrary input a digit run always either returns an ordinary
    error or consumes exactly the digits contributing to the result.
    This includes every machine arithmetic overflow branch. -/
theorem read_digits (bytes : Bytes) (s : Buffer) (a : U128) (h : s.val = bytes)
    (small : a.val ≤ 2^127-1) :
    digits s a = .ok (.Err ()) ∨
    ∃ (ds : List Digit) (n : U128) (rem : Buffer),
      digits s a = .ok (.Ok (n,rem)) ∧ bytes = ds.map ascii ++ rem.val ∧
      n.val = value ds a.val ∧ n.val ≤ 2^127-1 ∧ delimiter rem.val := by
  induction bytes generalizing s a with
  | nil =>
    refine .inr ⟨[],a,s,?_,by simp [h],rfl,small,?_⟩
    · rw [digits.eq_def]
      simp [peek h,front]
    · simp [delimiter,h,front]
  | cons c t ih =>
    rcases digit_or c with gap | ⟨d,rfl⟩
    · refine .inr ⟨[],a,s,?_,by simp [h],rfl,small,?_⟩
      · rw [digits.eq_def]
        rcases gap with o|o <;> simp [first h, o]
      · rw [delimiter,h]; exact gap
    let b := U8.ofNat d.val (by change _ ≤ 255; omega)
    have vb : b.val = d.val := by simp [b]
    have diff : ascii d - 48#u8 = Result.ok b := difference d
    have hi : ¬57 < 48 + d.val := by omega
    rw [digits.eq_def]
    cases hm : a.checked_mul 10#u128 with
    | none => left; simp [first h,hi,lift]
    | some m =>
      cases hv : m.checked_add (UScalar.cast .U128 b) with
      | none => left; simp [first h,hi,lift,diff,hv]
      | some v =>
        by_cases huge : 170141183460469231731687303715884105727 < v.val
        · left; simp [first h,hi,lift,diff,hv,limit,huge]
        have vm := U128.checked_mul_bv_spec a 10#u128
        have vv := U128.checked_add_bv_spec m (UScalar.cast .U128 b)
        rw [hm] at vm
        rw [hv] at vv
        have calcVal : v.val = a.val * 10 + d.val := by
          rw [vv.2.1, U8.cast_U128_val_eq, vb, vm.2.1]
          rfl
        rcases ih (s.drop 1#usize) v (dropped h) (by omega) with miss | ⟨ds,n,rem,ok,src,amount,bound,last⟩
        · left; simp [first h,hi,lift,diff,hv,limit,huge,rest h,miss]
        refine .inr ⟨d::ds,n,rem,?_,by simp [src],?_,bound,last⟩
        · simp [first h,hi,lift,diff,hv,limit,huge,rest h,ok]
        · rw [amount,calcVal]; rfl

theorem append_digits (ds : List Digit) (a : Nat) (nz : 0 < a) :
    decimal (value ds a) = decimal a ++ ds := by
  induction ds generalizing a with
  | nil => simp [value]
  | cons d ds ih =>
    have hi : ¬a*10 + d.val < 10 := by omega
    have eq : decimal (a*10+d.val) = decimal a ++ [d] := by
      rw [decimal, dite_eq_right hi]
      have q : (a*10+d.val)/10 = a := by omega
      have m : (⟨(a*10+d.val)%10, Nat.mod_lt _ (by decide)⟩ : Digit) = d :=
        Fin.ext (by change (a*10+d.val)%10 = d.val; omega)
      rw [q,m]
    rw [value,ih _ (by omega),eq,List.append_assoc]
    rfl

/-- The single-zero branch consumes just that zero. Its caller must still
    check for a valid delimiter or the end of input. -/
theorem read_unsigned (s : Buffer) :
    unsigned s = .ok (.Err ()) ∨
    ∃ n rem, unsigned s = .ok (.Ok (n,rem)) ∧ s.val = decimalText n.val ++ rem.val ∧ n.val ≤ Size.limit := by
  cases h : s.val with
  | nil => left; simp [unsigned,peek h,front]; rfl
  | cons c t =>
    by_cases zero : c = 48#u8
    · subst c
      refine .inr ⟨0#u128,s.drop 1#usize,?_,?_,by decide +kernel⟩
      · simp [unsigned,first h,rest h]; rfl
      · rw [dropped h,decimalText,decimal]
        rfl
    by_cases digit : 49 ≤ c.val ∧ c.val ≤ 57
    · have run : unsigned s = digits s 0#u128 := by
        simp [unsigned,first h,digit.1,digit.2]
        split
        · contradiction
        · rfl
      rw [run]
      rcases read_digits _ s 0#u128 h (by decide +kernel) with err | ⟨ds,n,rem,ok,src,amount,bound,stop⟩
      · exact .inl err
      refine .inr ⟨n,rem,ok,?_,bound⟩
      cases ds with
      | nil =>
        change c :: t = rem.val at src
        rw [delimiter, ← src] at stop
        change c.val < 48 ∨ 57 < c.val at stop
        omega
      | cons d ds =>
        change c :: t = ascii d :: (ds.map ascii ++ rem.val) at src
        have head := (List.cons.inj src).1
        have pos : 0 < d.val := by
          rw [head,ascii_value] at digit
          omega
        have amount' : n.val = value ds d.val := by simpa [value] using amount
        have one : decimal d.val = [d] := by rw [decimal, dite_eq_left d.isLt]
        rw [src,decimalText,amount',append_digits ds _ pos,one]
        rfl
    · left
      simp [unsigned,first h]
      split
      · contradiction
      · split_ifs <;> first | rfl | omega

theorem consume (s : Buffer) (c : U8) (nz : c ≠ 0#u8) :
    eat s c = .ok (.Err ()) ∨ ∃ t, eat s c = .ok (.Ok t) ∧ s.val = c :: t.val := by
  cases h : s.val with
  | nil => left; simp [eat,peek h,front,Ne.symm nz]
  | cons v rest =>
    by_cases eq : v = c
    · subst v
      exact .inr ⟨_,eaten h,by rw [dropped h]⟩
    · left; simp [eat,first h,eq]

theorem optional_sign (s : Buffer) :
    ∃ (c : U8) (body : Buffer), head s = .ok c ∧
      (if c = 45#u8 then tail s else Result.ok s) = .ok body ∧
      s.val = if c = 45#u8 then 45#u8 :: body.val else body.val := by
  cases h : s.val with
  | nil => exact ⟨0#u8,s,peek h,by simp,by simp [h]⟩
  | cons v t =>
    by_cases eq : v = 45#u8
    · subst v
      exact ⟨_,s.drop 1#usize,first h,by simp [rest h],by simp [dropped h]⟩
    · exact ⟨v,s,first h,by simp [eq],by simp [eq,h]⟩

#print axioms consume
#print axioms optional_sign
#print axioms read_unsigned
#print axioms digit_or
#print axioms read_digits
#print axioms append_digits
end TeacherKit.Wire

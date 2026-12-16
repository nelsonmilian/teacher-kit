import Arithmetic
import ReadBack

/-! End-to-end proof of the kit's byte-level rational arithmetic reader and evaluator (`school/arith.rs`).
On arbitrary bytes:
- `parse_ok`: any accepted byte slice belongs to the arithmetic expression grammar (`Spelled`) with
  well-formed nonzero literal denominators.
- `eval_ok`: evaluating any well-formed `arith.Expr` on `Ratio` refuses iff a division by zero occurs
  and otherwise returns a valid `Ratio` equal to the exact rational meaning `exprVal`.
- `eval_fractions_ok`: connects raw input bytes through `arith.eval_fractions` to `Spelled` and `exprVal`.
- `parse_digit_add`: proves `arith.parse` actually accepts every single-digit sum `a+b`,
  ruling out a silently-failing parser. -/

namespace TeacherKit.Arith
open Aeneas Aeneas.Std Result ControlFlow school TeacherKit.Digits TeacherKit.Fractions
  TeacherKit.Arithmetic TeacherKit.Wire

/-- Horizontal ASCII whitespace skipped by the arithmetic reader. -/
def IsWs (b : U8) : Prop := b = 32#u8 ∨ b = 9#u8 ∨ b = 13#u8

/-- A valid integer or decimal numeral with at most 38 digits and exact value `num / den`. -/
def Numeral (num den : U128) (bs : Bytes) : Prop :=
  (∃ w : List Digit, w ≠ [] ∧ w.length ≤ 38 ∧ bs = w.map ascii ∧
    num.val = Wire.value w 0 ∧ den.val = 1) ∨
  (∃ w f : List Digit, w ≠ [] ∧ f ≠ [] ∧ w.length + f.length ≤ 38 ∧
    bs = w.map ascii ++ [46#u8] ++ f.map ascii ∧
    num.val = Wire.value (w ++ f) 0 ∧ den.val = 10 ^ f.length)

theorem Numeral.den_ne_zero {num den : U128} {bs : Bytes} (h : Numeral num den bs) : den.val ≠ 0 := by
  rcases h with ⟨_, _, _, _, _, hd⟩ | ⟨_, _, _, _, _, _, _, hd⟩
  · omega
  · rw [hd]; exact pow_ne_zero _ (by decide)

/-- Precedence levels in the arithmetic expression grammar. -/
inductive Level where
  | add
  | mul
  | unary

/-- Pure context-free specification of the arithmetic expression grammar:
unary `-` and parentheses bind tightest, `*` and `/` are left-associative,
and `+` and `-` are left-associative at lowest precedence. -/
inductive Spelled : Level → arith.Expr → Bytes → Prop where
  | wsLeft {lvl e ws bs} : (∀ b ∈ ws, IsWs b) → Spelled lvl e bs → Spelled lvl e (ws ++ bs)
  | wsRight {lvl e bs ws} : (∀ b ∈ ws, IsWs b) → Spelled lvl e bs → Spelled lvl e (bs ++ ws)
  | lit {num den bs} : Numeral num den bs → Spelled .unary (.Lit num den) bs
  | neg {e bs} : Spelled .unary e bs → Spelled .unary (.Neg e) (45#u8 :: bs)
  | paren {e bs} : Spelled .add e bs → Spelled .unary e ([40#u8] ++ bs ++ [41#u8])
  | ofUnary {e bs} : Spelled .unary e bs → Spelled .mul e bs
  | mul {a b ba bb} : Spelled .mul a ba → Spelled .unary b bb →
      Spelled .mul (.Mul a b) (ba ++ [42#u8] ++ bb)
  | div {a b ba bb} : Spelled .mul a ba → Spelled .unary b bb →
      Spelled .mul (.Div a b) (ba ++ [47#u8] ++ bb)
  | ofMul {e bs} : Spelled .mul e bs → Spelled .add e bs
  | add {a b ba bb} : Spelled .add a ba → Spelled .mul b bb →
      Spelled .add (.Add a b) (ba ++ [43#u8] ++ bb)
  | sub {a b ba bb} : Spelled .add a ba → Spelled .mul b bb →
      Spelled .add (.Sub a b) (ba ++ [45#u8] ++ bb)

/-- Every literal inside the expression has a nonzero denominator. -/
def WellFormed : arith.Expr → Prop
  | .Lit _ den => den.val ≠ 0
  | .Neg e => WellFormed e
  | .Add a b => WellFormed a ∧ WellFormed b
  | .Sub a b => WellFormed a ∧ WellFormed b
  | .Mul a b => WellFormed a ∧ WellFormed b
  | .Div a b => WellFormed a ∧ WellFormed b

theorem Spelled.wellFormed {lvl : Level} {e : arith.Expr} {bs : Bytes} (h : Spelled lvl e bs) :
    WellFormed e := by
  induction h with
  | wsLeft _ _ ih => exact ih
  | wsRight _ _ ih => exact ih
  | lit hn => exact hn.den_ne_zero
  | neg _ ih => exact ih
  | paren _ ih => exact ih
  | ofUnary _ ih => exact ih
  | mul _ _ iha ihb => exact ⟨iha, ihb⟩
  | div _ _ iha ihb => exact ⟨iha, ihb⟩
  | ofMul _ ih => exact ih
  | add _ _ iha ihb => exact ⟨iha, ihb⟩
  | sub _ _ iha ihb => exact ⟨iha, ihb⟩

/-- Exact rational meaning of an arithmetic expression; `none` iff a subexpression divides by zero. -/
def exprVal : arith.Expr → Option ℚ
  | .Lit num den => some ((num.val : ℚ) / (den.val : ℚ))
  | .Neg e => (exprVal e).map (fun x => -x)
  | .Add a b => match exprVal a, exprVal b with | some x, some y => some (x + y) | _, _ => none
  | .Sub a b => match exprVal a, exprVal b with | some x, some y => some (x - y) | _, _ => none
  | .Mul a b => match exprVal a, exprVal b with | some x, some y => some (x * y) | _, _ => none
  | .Div a b => match exprVal a, exprVal b with
      | some x, some y => if y = 0 then none else some (x / y)
      | _, _ => none

@[local simp] theorem ok_bind {α β : Type} (a : α) (f : α → Result β) :
    (do let x ← ok a; f x) = f a := by
  simp

@[local simp] theorem try_branch_ok {T E : Type} (v : T) :
    core.result.Result.Insts.CoreOpsTry.branch (E := E) (.Ok v) =
      ok (.Continue v) := rfl

@[local simp] theorem try_branch_err {T E : Type} (e : E) :
    core.result.Result.Insts.CoreOpsTry.branch (T := T) (.Err e) =
      ok (.Break (.Err e)) := rfl

@[local simp] theorem try_from_res_err {T E : Type} (e : E) :
    core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual
      T (core.convert.FromSame E) (.Err e) = ok (.Err e) := by
  simp [core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]

theorem is_digit_ok {c : U8} {b : Bool} (h : arith.is_digit c = .ok b) :
    b = true ↔ ∃ d : Digit, c = ascii d := by
  unfold arith.is_digit at h
  by_cases h1 : c ≥ 48#u8
  · simp only [h1, ite_true, Result.ok.injEq] at h
    subst h
    constructor
    · intro h2
      have hlo : 48 ≤ c.val := by scalar_tac
      have hhi : c.val ≤ 57 := by scalar_tac
      exact ⟨⟨c.val - 48, by omega⟩, UScalar.eq_of_val_eq (by rw [ascii_value]; change c.val = 48 + (c.val - 48); omega)⟩
    · rintro ⟨d, rfl⟩
      show decide ((ascii d).val ≤ (57#u8).val) = true
      rw [decide_eq_true_eq, ascii_value]
      change 48 + d.val ≤ 57
      omega
  · simp only [h1, ite_false, Result.ok.injEq] at h
    subst h
    constructor
    · intro f; cases f
    · rintro ⟨d, rfl⟩
      exfalso
      apply h1
      change (48#u8).val ≤ (ascii d).val
      rw [ascii_value]
      change 48 ≤ 48 + d.val
      omega

theorem is_digit_false_delim {c : U8} (h : arith.is_digit c = .ok false) :
    c.val < 48 ∨ 57 < c.val := by
  rcases digit_or c with bad | ⟨d, rfl⟩
  · exact bad
  · have := (is_digit_ok h).mpr ⟨d, rfl⟩
    cases this

theorem skip_ws_ok {s s' : Buffer} (h : arith.skip_ws s = .ok s') :
    ∃ ws : Bytes, (∀ b ∈ ws, IsWs b) ∧ s.val = ws ++ s'.val := by
  unfold arith.skip_ws arith.skip_ws_loop at h
  refine loop_ok (α := Buffer) (β := Buffer)
    (fun buf => buf.length)
    (fun buf => ∃ ws : Bytes, (∀ b ∈ ws, IsWs b) ∧ s.val = ws ++ buf.val)
    (fun out => ∃ ws : Bytes, (∀ b ∈ ws, IsWs b) ∧ s.val = ws ++ out.val)
    _ ?_ s ⟨[], by simp, by simp⟩ s' h
  rintro buf ⟨ws, hws, hs⟩ r hr
  unfold arith.skip_ws_loop.body at hr
  cases hb : buf.val with
  | nil =>
    have hhead : decimal.head buf = .ok 0#u8 := by simp [decimal.head, hb]
    rw [hhead, ok_bind] at hr
    simp only [show (0#u8 = 32#u8) = False by decide,
      show (0#u8 = 9#u8) = False by decide, show (0#u8 = 13#u8) = False by decide,
      ite_false, Result.ok.injEq] at hr
    subst hr
    exact ⟨ws, hws, hs⟩
  | cons c t =>
    have hhead : decimal.head buf = .ok c := first hb
    have htail : decimal.tail buf = .ok (buf.drop 1#usize) := rest hb
    have hdrop : (buf.drop 1#usize).val = t := dropped hb
    rw [hhead, ok_bind] at hr
    by_cases h32 : c = 32#u8
    · rw [ite_eq_left h32, htail, ok_bind, Result.ok.injEq] at hr
      subst hr
      refine ⟨⟨ws ++ [32#u8], ?_, ?_⟩, ?_⟩
      · intro b hm; simp at hm; rcases hm with hm | rfl; exact hws b hm; exact .inl rfl
      · rw [hs, hb, h32, hdrop, List.append_assoc]; rfl
      · change (buf.drop 1#usize).val.length < buf.val.length; rw [hdrop, hb]; simp
    · rw [ite_eq_right h32] at hr
      by_cases h9 : c = 9#u8
      · rw [ite_eq_left h9, htail, ok_bind, Result.ok.injEq] at hr
        subst hr
        refine ⟨⟨ws ++ [9#u8], ?_, ?_⟩, ?_⟩
        · intro b hm; simp at hm; rcases hm with hm | rfl; exact hws b hm; exact .inr (.inl rfl)
        · rw [hs, hb, h9, hdrop, List.append_assoc]; rfl
        · change (buf.drop 1#usize).val.length < buf.val.length; rw [hdrop, hb]; simp
      · rw [ite_eq_right h9] at hr
        by_cases h13 : c = 13#u8
        · rw [ite_eq_left h13, htail, ok_bind, Result.ok.injEq] at hr
          subst hr
          refine ⟨⟨ws ++ [13#u8], ?_, ?_⟩, ?_⟩
          · intro b hm; simp at hm; rcases hm with hm | rfl; exact hws b hm; exact .inr (.inr rfl)
          · rw [hs, hb, h13, hdrop, List.append_assoc]; rfl
          · change (buf.drop 1#usize).val.length < buf.val.length; rw [hdrop, hb]; simp
        · rw [ite_eq_right h13, Result.ok.injEq] at hr
          subst hr
          exact ⟨ws, hws, hs⟩

theorem whole_digits_ok (bytes : Bytes) (s : Buffer) (acc : U128) (count : U8)
    (hs : s.val = bytes) (hcnt : count.val ≤ 38)
    {n : U128} {cnt : U8} {rem : Buffer}
    (h : arith.whole_digits s acc count = .ok (.Ok ((n, cnt), rem))) :
    ∃ ds : List Digit, bytes = ds.map ascii ++ rem.val ∧
      n.val = Wire.value ds acc.val ∧ cnt.val = count.val + ds.length ∧
      cnt.val ≤ 38 ∧ delimiter rem.val := by
  induction bytes generalizing s acc count with
  | nil =>
    rw [arith.whole_digits.eq_def] at h
    have hhead : decimal.head s = .ok 0#u8 := by simp [decimal.head, hs]
    have hdig : arith.is_digit 0#u8 = .ok false := by simp [arith.is_digit]
    rw [hhead, ok_bind, hdig, ok_bind] at h
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
      core.result.Result.Ok.injEq, Prod.mk.injEq] at h
    obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
    exact ⟨[], by simp [hs], rfl, by simp, hcnt, by simp [delimiter, hs, front]⟩
  | cons c t ih =>
    rw [arith.whole_digits.eq_def] at h
    have hhead : decimal.head s = .ok c := first hs
    rw [hhead, ok_bind] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    cases b with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
        core.result.Result.Ok.injEq, Prod.mk.injEq] at h
      obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
      exact ⟨[], by simp [hs], rfl, by simp, hcnt, by rw [delimiter, hs]; exact is_digit_false_delim hb⟩
    | true =>
      obtain ⟨d, rfl⟩ := (is_digit_ok hb).mp rfl
      simp only [ite_true] at h
      by_cases hge : count ≥ arith.MAX_DIGITS
      · simp [hge] at h
      · simp only [hge, ite_false] at h
        have hlt : count.val < 38 := by
          unfold arith.MAX_DIGITS at hge
          scalar_tac
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        cases hm : U128.checked_mul acc 10#u128 with
        | none => rw [hm] at h; simp at h
        | some tens =>
          rw [hm] at h
          simp only at h
          have hdiff : ascii d - 48#u8 = Result.ok (U8.ofNat d.val (by change _ ≤ 255; omega)) := difference d
          rw [hdiff, ok_bind] at h
          obtain ⟨i1, hi1, h⟩ := bind_ok h
          obtain rfl := lift_ok hi1
          obtain ⟨o1, ho1, h⟩ := bind_ok h
          obtain rfl := lift_ok ho1
          cases ha : U128.checked_add tens (UScalar.cast .U128 (U8.ofNat d.val (by change _ ≤ 255; omega))) with
          | none => rw [ha] at h; simp at h
          | some next =>
            rw [ha] at h
            simp only at h
            have htail : decimal.tail s = .ok (s.drop 1#usize) := rest hs
            rw [htail, ok_bind] at h
            obtain ⟨cnext, hcnext, h⟩ := bind_ok h
            have ec := ok_of_spec (U8.add_spec (by scalar_tac)) hcnext
            have hvm := U128.checked_mul_bv_spec acc 10#u128
            rw [hm] at hvm
            have hva := U128.checked_add_bv_spec tens (UScalar.cast .U128 (U8.ofNat d.val (by change _ ≤ 255; omega)))
            rw [ha] at hva
            have hnext : next.val = acc.val * 10 + d.val := by
              rw [hva.2.1, U8.cast_U128_val_eq, hvm.2.1]
              scalar_tac
            have hcn : cnext.val = count.val + 1 := by scalar_tac
            obtain ⟨ds, hds, hval, hlen, hle, hdel⟩ :=
              ih (s.drop 1#usize) next cnext (dropped hs) (by omega) h
            refine ⟨d :: ds, by simp [hds], ?_, ?_, hle, hdel⟩
            · rw [hval, hnext]; rfl
            · simp [hlen, hcn]; omega

theorem frac_digits_ok (bytes : Bytes) (s : Buffer) (acc den : U128) (count : U8)
    (hs : s.val = bytes) (hcnt : count.val ≤ 38)
    {n d : U128} {rem : Buffer}
    (h : arith.frac_digits s acc den count = .ok (.Ok ((n, d), rem))) :
    ∃ ds : List Digit, bytes = ds.map ascii ++ rem.val ∧
      n.val = Wire.value ds acc.val ∧ d.val = den.val * 10 ^ ds.length ∧
      count.val + ds.length ≤ 38 ∧ delimiter rem.val := by
  induction bytes generalizing s acc den count with
  | nil =>
    rw [arith.frac_digits.eq_def] at h
    have hhead : decimal.head s = .ok 0#u8 := by simp [decimal.head, hs]
    have hdig : arith.is_digit 0#u8 = .ok false := by simp [arith.is_digit]
    rw [hhead, ok_bind, hdig, ok_bind] at h
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
      core.result.Result.Ok.injEq, Prod.mk.injEq] at h
    obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
    exact ⟨[], by simp [hs], rfl, by simp, by simpa using hcnt, by simp [delimiter, hs, front]⟩
  | cons c t ih =>
    rw [arith.frac_digits.eq_def] at h
    have hhead : decimal.head s = .ok c := first hs
    rw [hhead, ok_bind] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    cases b with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
        core.result.Result.Ok.injEq, Prod.mk.injEq] at h
      obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
      exact ⟨[], by simp [hs], rfl, by simp, by simpa using hcnt,
        by rw [delimiter, hs]; exact is_digit_false_delim hb⟩
    | true =>
      obtain ⟨dig, rfl⟩ := (is_digit_ok hb).mp rfl
      simp only [ite_true] at h
      by_cases hge : count ≥ arith.MAX_DIGITS
      · simp [hge] at h
      · simp only [hge, ite_false] at h
        have hlt : count.val < 38 := by
          unfold arith.MAX_DIGITS at hge
          scalar_tac
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        cases hm : U128.checked_mul acc 10#u128 with
        | none => rw [hm] at h; simp at h
        | some tens =>
          rw [hm] at h
          simp only at h
          have hdiff : ascii dig - 48#u8 = Result.ok (U8.ofNat dig.val (by change _ ≤ 255; omega)) := difference dig
          rw [hdiff, ok_bind] at h
          obtain ⟨i1, hi1, h⟩ := bind_ok h
          obtain rfl := lift_ok hi1
          obtain ⟨o1, ho1, h⟩ := bind_ok h
          obtain rfl := lift_ok ho1
          cases ha : U128.checked_add tens (UScalar.cast .U128 (U8.ofNat dig.val (by change _ ≤ 255; omega))) with
          | none => rw [ha] at h; simp at h
          | some next =>
            rw [ha] at h
            simp only at h
            obtain ⟨o2, ho2, h⟩ := bind_ok h
            obtain rfl := lift_ok ho2
            cases hd : U128.checked_mul den 10#u128 with
            | none => rw [hd] at h; simp at h
            | some next_den =>
              rw [hd] at h
              simp only at h
              have htail : decimal.tail s = .ok (s.drop 1#usize) := rest hs
              rw [htail, ok_bind] at h
              obtain ⟨cnext, hcnext, h⟩ := bind_ok h
              have ec := ok_of_spec (U8.add_spec (by scalar_tac)) hcnext
              have hvm := U128.checked_mul_bv_spec acc 10#u128
              rw [hm] at hvm
              have hva := U128.checked_add_bv_spec tens (UScalar.cast .U128 (U8.ofNat dig.val (by change _ ≤ 255; omega)))
              rw [ha] at hva
              have hvd := U128.checked_mul_bv_spec den 10#u128
              rw [hd] at hvd
              have hnext : next.val = acc.val * 10 + dig.val := by
                rw [hva.2.1, U8.cast_U128_val_eq, hvm.2.1]
                scalar_tac
              have hnd : next_den.val = den.val * 10 := hvd.2.1
              have hcn : cnext.val = count.val + 1 := by scalar_tac
              obtain ⟨ds, hds, hval, hden, hle, hdel⟩ :=
                ih (s.drop 1#usize) next next_den cnext (dropped hs) (by omega) h
              refine ⟨dig :: ds, by simp [hds], ?_, ?_, ?_, hdel⟩
              · rw [hval, hnext]; rfl
              · rw [hden, hnd, List.length_cons, pow_succ']; ring
              · simp; omega

theorem not_delim_of_head_digit {s : Buffer} {i : U8} {d : Digit}
    (hi : decimal.head s = .ok i) (hd : i = ascii d) : ¬delimiter s.val := by
  intro hdel
  have hp := peek (s := s) (t := s.val) rfl
  rw [hp, Result.ok.injEq] at hi
  rw [delimiter, hi, hd, ascii_value] at hdel
  omega

theorem read_number_ok {s : Buffer} {num den : U128} {rem : Buffer}
    (h : arith.read_number s = .ok (.Ok ((num, den), rem))) :
    ∃ bs : Bytes, Numeral num den bs ∧ s.val = bs ++ rem.val := by
  unfold arith.read_number at h
  obtain ⟨i, hi, h⟩ := bind_ok h
  obtain ⟨b, hb, h⟩ := bind_ok h
  cases b with
  | false => simp at h
  | true =>
    obtain ⟨d0, hd0⟩ := (is_digit_ok hb).mp rfl
    simp only [ite_true] at h
    obtain ⟨r, hr, h⟩ := bind_ok h
    cases r with
    | Err _ => simp at h
    | Ok p =>
      obtain ⟨⟨acc, count⟩, s1⟩ := p
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨w, hw, hacc, hcnt, hle, hdel1⟩ := whole_digits_ok s.val s 0#u128 0#u8 rfl (by decide) hr
      have hw_ne : w ≠ [] := by
        intro hw0
        have heq : s.val = s1.val := by simpa [hw0] using hw
        exact not_delim_of_head_digit hi hd0 (heq ▸ hdel1)
      have hw_len : w.length ≤ 38 := by
        have : count.val = w.length := by simpa using hcnt
        omega
      obtain ⟨i1, hi1, h⟩ := bind_ok h
      by_cases hdot : i1 = 46#u8
      · rw [ite_eq_left hdot] at h
        obtain ⟨s2, hs2, h⟩ := bind_ok h
        obtain ⟨i2, hi2, h⟩ := bind_ok h
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
            core.result.Result.Ok.injEq, Prod.mk.injEq] at h
          obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
          exact ⟨w.map ascii, .inl ⟨w, hw_ne, hw_len, rfl, hacc, rfl⟩, hw⟩
        | true =>
          obtain ⟨d1, hd1⟩ := (is_digit_ok hb1).mp rfl
          simp only [ite_true] at h
          cases hs1 : s1.val with
          | nil =>
            have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1]
            rw [h0, Result.ok.injEq] at hi1
            rw [← hi1] at hdot; cases hdot
          | cons c1 t1 =>
            have hc1 : decimal.head s1 = .ok c1 := first hs1
            rw [hc1, Result.ok.injEq] at hi1
            subst hi1; subst hdot
            have ht1 : decimal.tail s1 = .ok (s1.drop 1#usize) := rest hs1
            rw [ht1, Result.ok.injEq] at hs2
            subst hs2
            obtain ⟨f, hf, hnum, hden, hfle, hdel2⟩ :=
              frac_digits_ok t1 (s1.drop 1#usize) acc 1#u128 count (dropped hs1) hle h
            have hf_ne : f ≠ [] := by
              intro hf0
              have heq : (s1.drop 1#usize).val = rem.val := by rw [dropped hs1]; simpa [hf0] using hf
              exact not_delim_of_head_digit hi2 hd1 (heq ▸ hdel2)
            refine ⟨w.map ascii ++ [46#u8] ++ f.map ascii, .inr ⟨w, f, hw_ne, hf_ne, ?_, rfl, ?_, ?_⟩, ?_⟩
            · have : count.val = w.length := by simpa using hcnt
              omega
            · rw [hnum, hacc, ← Wire.value_append]; rfl
            · simpa using hden
            · rw [hw, hs1, hf]
              simp [List.append_assoc]
      · rw [ite_eq_right hdot] at h
        rw [Result.ok.injEq, core.result.Result.Ok.injEq, Prod.mk.injEq, Prod.mk.injEq] at h
        obtain ⟨⟨rfl, rfl⟩, rfl⟩ := h
        exact ⟨w.map ascii, .inl ⟨w, hw_ne, hw_len, rfl, hacc, rfl⟩, hw⟩

/-- Specification of `read_expr` indexed by parser mode. -/
def ModePost (mode : arith.Mode) (s : Buffer) (e : arith.Expr) (rem : Buffer) : Prop :=
  match mode with
  | .Add => ∃ bs, Spelled .add e bs ∧ s.val = bs ++ rem.val
  | .AddTail left => ∀ b0, Spelled .add left b0 → ∃ bs, Spelled .add e (b0 ++ bs) ∧ s.val = bs ++ rem.val
  | .Mul => ∃ bs, Spelled .mul e bs ∧ s.val = bs ++ rem.val
  | .MulTail left => ∀ b0, Spelled .mul left b0 → ∃ bs, Spelled .mul e (b0 ++ bs) ∧ s.val = bs ++ rem.val
  | .Unary => ∃ bs, Spelled .unary e bs ∧ s.val = bs ++ rem.val

theorem read_expr_ok (n : Nat) : ∀ (fuel : U16), fuel.val = n →
    ∀ (mode : arith.Mode) (s : Buffer) (e : arith.Expr) (rem : Buffer),
      arith.read_expr mode s fuel = .ok (.Ok (e, rem)) → ModePost mode s e rem := by
  induction n with
  | zero =>
    intro fuel hfuel mode s e rem h
    rw [arith.read_expr.eq_def] at h
    have hz : fuel = 0#u16 := UScalar.eq_of_val_eq hfuel
    simp [hz] at h
  | succ k ih =>
    intro fuel hfuel mode s e rem h
    rw [arith.read_expr.eq_def] at h
    have hnz : fuel ≠ 0#u16 := fun ez => by
      have : fuel.val = 0 := congrArg UScalar.val ez
      omega
    rw [ite_eq_right hnz] at h
    obtain ⟨nf, hnf, h⟩ := bind_ok h
    have enf : nf.val = k := by
      have sp := ok_of_spec (U16.sub_spec (by scalar_tac)) hnf
      scalar_tac
    obtain ⟨s1, hs1, h⟩ := bind_ok h
    obtain ⟨ws, hws, hsws⟩ := skip_ws_ok hs1
    cases mode with
    | Add =>
      simp only at h
      obtain ⟨r, hr, h⟩ := bind_ok h
      cases r with
      | Err _ => simp at h
      | Ok p =>
        obtain ⟨left, s2⟩ := p
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨b1, hb1, hs1eq⟩ := ih nf enf .Mul s1 left s2 hr
        have htail := ih nf enf (.AddTail left) s2 e rem h
        obtain ⟨b2, hb2, hs2eq⟩ := htail b1 (.ofMul hb1)
        refine ⟨ws ++ (b1 ++ b2), .wsLeft hws hb2, ?_⟩
        rw [hsws, hs1eq, hs2eq, List.append_assoc, List.append_assoc]
    | AddTail left =>
      simp only at h
      obtain ⟨c, hc, h⟩ := bind_ok h
      by_cases hplus : c = 43#u8
      · rw [ite_eq_left hplus] at h
        cases hs1v : s1.val with
        | nil =>
          have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
          rw [h0, Result.ok.injEq] at hc; rw [← hc] at hplus; cases hplus
        | cons c0 t0 =>
          have hc0 : decimal.head s1 = .ok c0 := first hs1v
          rw [hc0, Result.ok.injEq] at hc; subst hc; subst hplus
          rw [rest hs1v, ok_bind] at h
          obtain ⟨r, hr, h⟩ := bind_ok h
          cases r with
          | Err _ => simp at h
          | Ok p =>
            obtain ⟨right, s3⟩ := p
            simp only [try_branch_ok, ok_bind] at h
            obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Mul (s1.drop 1#usize) right s3 hr
            have htail := ih nf enf (.AddTail (.Add left right)) s3 e rem h
            intro b0 hb0
            have hleft : Spelled .add (.Add left right) ((b0 ++ ws) ++ [43#u8] ++ b1) :=
              .add (.wsRight hws hb0) hb1
            obtain ⟨b2, hb2, hs3eq⟩ := htail _ hleft
            refine ⟨ws ++ [43#u8] ++ b1 ++ b2, ?_, ?_⟩
            · simpa [List.append_assoc] using hb2
            · rw [hsws, hs1v, ← dropped hs1v, hs2eq, hs3eq]; simp [List.append_assoc]
      · rw [ite_eq_right hplus] at h
        by_cases hminus : c = 45#u8
        · rw [ite_eq_left hminus] at h
          cases hs1v : s1.val with
          | nil =>
            have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
            rw [h0, Result.ok.injEq] at hc; rw [← hc] at hminus; cases hminus
          | cons c0 t0 =>
            have hc0 : decimal.head s1 = .ok c0 := first hs1v
            rw [hc0, Result.ok.injEq] at hc; subst hc; subst hminus
            rw [rest hs1v, ok_bind] at h
            obtain ⟨r, hr, h⟩ := bind_ok h
            cases r with
            | Err _ => simp at h
            | Ok p =>
              obtain ⟨right, s3⟩ := p
              simp only [try_branch_ok, ok_bind] at h
              obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Mul (s1.drop 1#usize) right s3 hr
              have htail := ih nf enf (.AddTail (.Sub left right)) s3 e rem h
              intro b0 hb0
              have hleft : Spelled .add (.Sub left right) ((b0 ++ ws) ++ [45#u8] ++ b1) :=
                .sub (.wsRight hws hb0) hb1
              obtain ⟨b2, hb2, hs3eq⟩ := htail _ hleft
              refine ⟨ws ++ [45#u8] ++ b1 ++ b2, ?_, ?_⟩
              · simpa [List.append_assoc] using hb2
              · rw [hsws, hs1v, ← dropped hs1v, hs2eq, hs3eq]; simp [List.append_assoc]
        · rw [ite_eq_right hminus, Result.ok.injEq, core.result.Result.Ok.injEq, Prod.mk.injEq] at h
          obtain ⟨rfl, rfl⟩ := h
          intro b0 hb0
          exact ⟨ws, .wsRight hws hb0, hsws⟩
    | Mul =>
      simp only at h
      obtain ⟨r, hr, h⟩ := bind_ok h
      cases r with
      | Err _ => simp at h
      | Ok p =>
        obtain ⟨left, s2⟩ := p
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨b1, hb1, hs1eq⟩ := ih nf enf .Unary s1 left s2 hr
        have htail := ih nf enf (.MulTail left) s2 e rem h
        obtain ⟨b2, hb2, hs2eq⟩ := htail b1 (.ofUnary hb1)
        refine ⟨ws ++ (b1 ++ b2), .wsLeft hws hb2, ?_⟩
        rw [hsws, hs1eq, hs2eq, List.append_assoc, List.append_assoc]
    | MulTail left =>
      simp only at h
      obtain ⟨c, hc, h⟩ := bind_ok h
      by_cases hstar : c = 42#u8
      · rw [ite_eq_left hstar] at h
        cases hs1v : s1.val with
        | nil =>
          have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
          rw [h0, Result.ok.injEq] at hc; rw [← hc] at hstar; cases hstar
        | cons c0 t0 =>
          have hc0 : decimal.head s1 = .ok c0 := first hs1v
          rw [hc0, Result.ok.injEq] at hc; subst hc; subst hstar
          rw [rest hs1v, ok_bind] at h
          obtain ⟨r, hr, h⟩ := bind_ok h
          cases r with
          | Err _ => simp at h
          | Ok p =>
            obtain ⟨right, s3⟩ := p
            simp only [try_branch_ok, ok_bind] at h
            obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Unary (s1.drop 1#usize) right s3 hr
            have htail := ih nf enf (.MulTail (.Mul left right)) s3 e rem h
            intro b0 hb0
            have hleft : Spelled .mul (.Mul left right) ((b0 ++ ws) ++ [42#u8] ++ b1) :=
              .mul (.wsRight hws hb0) hb1
            obtain ⟨b2, hb2, hs3eq⟩ := htail _ hleft
            refine ⟨ws ++ [42#u8] ++ b1 ++ b2, ?_, ?_⟩
            · simpa [List.append_assoc] using hb2
            · rw [hsws, hs1v, ← dropped hs1v, hs2eq, hs3eq]; simp [List.append_assoc]
      · rw [ite_eq_right hstar] at h
        by_cases hslash : c = 47#u8
        · rw [ite_eq_left hslash] at h
          cases hs1v : s1.val with
          | nil =>
            have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
            rw [h0, Result.ok.injEq] at hc; rw [← hc] at hslash; cases hslash
          | cons c0 t0 =>
            have hc0 : decimal.head s1 = .ok c0 := first hs1v
            rw [hc0, Result.ok.injEq] at hc; subst hc; subst hslash
            rw [rest hs1v, ok_bind] at h
            obtain ⟨r, hr, h⟩ := bind_ok h
            cases r with
            | Err _ => simp at h
            | Ok p =>
              obtain ⟨right, s3⟩ := p
              simp only [try_branch_ok, ok_bind] at h
              obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Unary (s1.drop 1#usize) right s3 hr
              have htail := ih nf enf (.MulTail (.Div left right)) s3 e rem h
              intro b0 hb0
              have hleft : Spelled .mul (.Div left right) ((b0 ++ ws) ++ [47#u8] ++ b1) :=
                .div (.wsRight hws hb0) hb1
              obtain ⟨b2, hb2, hs3eq⟩ := htail _ hleft
              refine ⟨ws ++ [47#u8] ++ b1 ++ b2, ?_, ?_⟩
              · simpa [List.append_assoc] using hb2
              · rw [hsws, hs1v, ← dropped hs1v, hs2eq, hs3eq]; simp [List.append_assoc]
        · rw [ite_eq_right hslash, Result.ok.injEq, core.result.Result.Ok.injEq, Prod.mk.injEq] at h
          obtain ⟨rfl, rfl⟩ := h
          intro b0 hb0
          exact ⟨ws, .wsRight hws hb0, hsws⟩
    | Unary =>
      simp only at h
      obtain ⟨c, hc, h⟩ := bind_ok h
      by_cases hneg : c = 45#u8
      · rw [ite_eq_left hneg] at h
        cases hs1v : s1.val with
        | nil =>
          have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
          rw [h0, Result.ok.injEq] at hc; rw [← hc] at hneg; cases hneg
        | cons c0 t0 =>
          have hc0 : decimal.head s1 = .ok c0 := first hs1v
          rw [hc0, Result.ok.injEq] at hc; subst hc; subst hneg
          rw [rest hs1v, ok_bind] at h
          obtain ⟨r, hr, h⟩ := bind_ok h
          cases r with
          | Err _ => simp at h
          | Ok p =>
            obtain ⟨inner, s2⟩ := p
            simp only [try_branch_ok, ok_bind] at h
            have h := Result.ok_injective h
            cases h
            obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Unary (s1.drop 1#usize) inner rem hr
            refine ⟨ws ++ (45#u8 :: b1), .wsLeft hws (.neg hb1), ?_⟩
            rw [hsws, hs1v, ← dropped hs1v, hs2eq]
            simp [List.append_assoc]
      · rw [ite_eq_right hneg] at h
        by_cases hlp : c = 40#u8
        · rw [ite_eq_left hlp] at h
          cases hs1v : s1.val with
          | nil =>
            have h0 : decimal.head s1 = .ok 0#u8 := by simp [decimal.head, hs1v]
            rw [h0, Result.ok.injEq] at hc; rw [← hc] at hlp; cases hlp
          | cons c0 t0 =>
            have hc0 : decimal.head s1 = .ok c0 := first hs1v
            rw [hc0, Result.ok.injEq] at hc; subst hc; subst hlp
            rw [rest hs1v, ok_bind] at h
            obtain ⟨r, hr, h⟩ := bind_ok h
            cases r with
            | Err _ => simp at h
            | Ok p =>
              obtain ⟨inner, s2⟩ := p
              simp only [try_branch_ok, ok_bind] at h
              obtain ⟨s3, hs3, h⟩ := bind_ok h
              obtain ⟨ws2, hws2, hs2ws⟩ := skip_ws_ok hs3
              obtain ⟨r2, hr2, h⟩ := bind_ok h
              cases r2 with
              | Err _ => simp at h
              | Ok s4 =>
                simp only [try_branch_ok, ok_bind] at h
                rw [Result.ok.injEq, core.result.Result.Ok.injEq, Prod.mk.injEq] at h
                obtain ⟨rfl, rfl⟩ := h
                obtain ⟨b1, hb1, hs2eq⟩ := ih nf enf .Add (s1.drop 1#usize) inner s2 hr
                rcases consume s3 41#u8 (by decide) with herr | ⟨t4, ht4, hs3eq⟩
                · rw [herr, Result.ok.injEq] at hr2; cases hr2
                · rw [ht4, Result.ok.injEq, core.result.Result.Ok.injEq] at hr2
                  subst hr2
                  refine ⟨ws ++ ([40#u8] ++ (b1 ++ ws2) ++ [41#u8]),
                    .wsLeft hws (.paren (.wsRight hws2 hb1)), ?_⟩
                  rw [hsws, hs1v, ← dropped hs1v, hs2eq, hs2ws, hs3eq]
                  simp [List.append_assoc]
        · rw [ite_eq_right hlp] at h
          obtain ⟨r, hr, h⟩ := bind_ok h
          cases r with
          | Err _ => simp at h
          | Ok p =>
            obtain ⟨⟨num, den⟩, s2⟩ := p
            simp only [try_branch_ok, ok_bind] at h
            have h := Result.ok_injective h
            cases h
            obtain ⟨b1, hb1, hs1eq⟩ := read_number_ok hr
            refine ⟨ws ++ b1, .wsLeft hws (.lit hb1), ?_⟩
            rw [hsws, hs1eq, List.append_assoc]

/-- Any byte slice accepted by `arith.parse` belongs to the arithmetic grammar with well-formed literals. -/
theorem parse_ok {s : Buffer} {e : arith.Expr} (h : arith.parse s = .ok (.Ok e)) :
    Spelled .add e s.val ∧ WellFormed e := by
  unfold arith.parse at h
  simp only at h
  by_cases hlen : Slice.len s > arith.MAX_LEN
  · simp [hlen] at h
  · rw [ite_eq_right hlen] at h
    obtain ⟨r, hr, h⟩ := bind_ok h
    cases r with
    | Err _ => simp at h
    | Ok p =>
      obtain ⟨expr, rest⟩ := p
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨rest1, hrest1, h⟩ := bind_ok h
      obtain ⟨ws, hws, hrestws⟩ := skip_ws_ok hrest1
      by_cases hempty : rest1.val = []
      · simp [hempty] at h
        subst h
        obtain ⟨bs, hbs, hseq⟩ := read_expr_ok arith.MAX_FUEL.val arith.MAX_FUEL rfl .Add s expr rest hr
        have hsp : Spelled .add expr s.val := by
          rw [hseq, hrestws, hempty, List.append_nil]
          exact .wsRight hws hbs
        exact ⟨hsp, hsp.wellFormed⟩
      · simp [hempty] at h

/-- Evaluating any well-formed `arith.Expr` on `Ratio` refuses iff `exprVal e = none` (division by zero),
and otherwise returns a valid `Ratio` equal to `exprVal e`. -/
theorem eval_ok (e : arith.Expr) :
    WellFormed e → ∀ {r : core.result.Result fraction.Ratio fraction.ZeroDivisor},
      arith.eval e = .ok r →
      match r with
      | .Ok q => valid q ∧ exprVal e = some (val q)
      | .Err _ => exprVal e = none := by
  induction e with
  | Lit num den =>
    intro hwf r h
    rw [arith.eval.eq_def] at h
    obtain ⟨q, hq, h⟩ := bind_ok h
    rw [Result.ok.injEq] at h
    subst h
    obtain ⟨vq, eq⟩ := from_u128_pair_ok hwf hq
    exact ⟨vq, by simp [exprVal, eq]⟩
  | Neg inner ih =>
    intro hwf r h
    rw [arith.eval.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ih hwf hr1
      simp [exprVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨q2, hq2, h⟩ := bind_ok h
      rw [Result.ok.injEq] at h
      subst h
      obtain ⟨vq1, eq1⟩ := ih hwf hr1
      obtain ⟨vq2, eq2⟩ := neg_ok vq1 hq2
      exact ⟨vq2, by simp [exprVal, eq1, eq2]⟩
  | Add left right ihl ihr =>
    intro ⟨hwl, hwr⟩ r h
    rw [arith.eval.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hwl hr1
      simp [exprVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hwr hr2
        simp [exprVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hwl hr1
        obtain ⟨vq2, eq2⟩ := ihr hwr hr2
        obtain ⟨vq3, eq3⟩ := add_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [exprVal, eq1, eq2, eq3]⟩
  | Sub left right ihl ihr =>
    intro ⟨hwl, hwr⟩ r h
    rw [arith.eval.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hwl hr1
      simp [exprVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hwr hr2
        simp [exprVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hwl hr1
        obtain ⟨vq2, eq2⟩ := ihr hwr hr2
        obtain ⟨vq3, eq3⟩ := sub_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [exprVal, eq1, eq2, eq3]⟩
  | Mul left right ihl ihr =>
    intro ⟨hwl, hwr⟩ r h
    rw [arith.eval.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hwl hr1
      simp [exprVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hwr hr2
        simp [exprVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hwl hr1
        obtain ⟨vq2, eq2⟩ := ihr hwr hr2
        obtain ⟨vq3, eq3⟩ := mul_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [exprVal, eq1, eq2, eq3]⟩
  | Div left right ihl ihr =>
    intro ⟨hwl, hwr⟩ r h
    rw [arith.eval.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hwl hr1
      simp [exprVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hwr hr2
        simp [exprVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨vq1, eq1⟩ := ihl hwl hr1
        obtain ⟨vq2, eq2⟩ := ihr hwr hr2
        have hq := quotient_ok vq1 vq2 h
        cases r with
        | Err _ =>
          simp [exprVal, eq1, eq2, hq]
        | Ok q3 =>
          obtain ⟨bnz, vq3, eq3⟩ := hq
          exact ⟨vq3, by simp [exprVal, eq1, eq2, bnz, eq3]⟩

/-- End-to-end soundness of `arith.eval_fractions` on arbitrary bytes:
a miss means `parse` rejected the bytes, a refusal means the parsed expression divides by zero,
and a returned fraction is valid and equals the exact rational value of the parsed expression. -/
theorem eval_fractions_ok {s : Buffer}
    {result : core.result.Result (Option fraction.Ratio) fraction.ZeroDivisor}
    (h : arith.eval_fractions s = .ok result) :
    match result with
    | .Ok none => arith.parse s = .ok (.Err ())
    | .Err _ => ∃ e, arith.parse s = .ok (.Ok e) ∧ Spelled .add e s.val ∧ exprVal e = none
    | .Ok (some q) => ∃ e, arith.parse s = .ok (.Ok e) ∧ Spelled .add e s.val ∧
        valid q ∧ exprVal e = some (val q) := by
  have h' := h
  unfold arith.eval_fractions at h'
  obtain ⟨r, hr, h'⟩ := bind_ok h'
  cases r with
  | Err _ =>
    simp only [Result.ok.injEq] at h'
    subst h'
    exact hr
  | Ok e =>
    obtain ⟨hsp, hwf⟩ := parse_ok hr
    obtain ⟨r1, hr1, h'⟩ := bind_ok h'
    have hev := eval_ok e hwf hr1
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h'
      subst h'
      exact ⟨e, hr, hsp, hev⟩
    | Ok q =>
      simp only [try_branch_ok, ok_bind, Result.ok.injEq] at h'
      subst h'
      exact ⟨e, hr, hsp, hev.1, hev.2⟩

/-- Helper: `skip_ws` on a buffer whose leading byte is not horizontal whitespace is the identity. -/
private theorem skip_ws_nowhite {s : Buffer} {c : U8} (hhead : decimal.head s = .ok c)
    (h1 : c ≠ 32#u8) (h2 : c ≠ 9#u8) (h3 : c ≠ 13#u8) : arith.skip_ws s = .ok s := by
  unfold arith.skip_ws arith.skip_ws_loop
  rw [loop]
  unfold arith.skip_ws_loop.body
  rw [hhead, ok_bind, ite_eq_right h1, ite_eq_right h2, ite_eq_right h3, ok_bind]

/-- Lift a decimal digit `0..9` into `U128`. -/
def digitU128 (d : Digit) : U128 := U128.ofNat d.val (by scalar_tac)

/-- Helper: `read_number` on a single ASCII digit followed by a non-digit, non-dot delimiter. -/
private theorem read_number_digit {s : Buffer} {d : Digit} {t : Bytes}
    (hs : s.val = ascii d :: t) (hnd : delimiter t) (hdot : front t ≠ 46#u8) :
    arith.read_number s = .ok (.Ok ((digitU128 d, 1#u128), s.drop 1#usize)) := by
  have hd : arith.is_digit (ascii d) = .ok true := by
    unfold arith.is_digit
    have hlo : ascii d ≥ 48#u8 := by change (48#u8).val ≤ (ascii d).val; rw [ascii_value]; change 48 ≤ 48 + d.val; omega
    have hhi : decide ((ascii d).val ≤ (57#u8).val) = true := by rw [decide_eq_true_eq, ascii_value]; change 48 + d.val ≤ 57; omega
    rw [ite_eq_left hlo]; exact congrArg Result.ok hhi
  have hnext_dig : arith.is_digit (front t) = .ok false := by
    unfold arith.is_digit
    rcases hnd with lo | hi
    · rw [ite_eq_right (by change ¬((48#u8).val ≤ (front t).val); change ¬(48 ≤ (front t).val); omega)]
    · by_cases hlo : front t ≥ 48#u8
      · rw [ite_eq_left hlo]
        exact congrArg Result.ok (decide_eq_false (by change ¬((front t).val ≤ (57#u8).val); change ¬((front t).val ≤ 57); omega))
      · rw [ite_eq_right hlo]
  have hwd : arith.whole_digits s 0#u128 0#u8 =
      .ok (.Ok ((digitU128 d, 1#u8), s.drop 1#usize)) := by
    rw [arith.whole_digits.eq_def, first hs, ok_bind, hd, ok_bind, ite_eq_left rfl]
    have hge : ¬(0#u8 ≥ arith.MAX_DIGITS) := by unfold arith.MAX_DIGITS; decide
    rw [ite_eq_right hge]
    have hmul : U128.checked_mul 0#u128 10#u128 = some 0#u128 := by decide
    rw [lift, ok_bind, hmul]
    simp only
    rw [difference d, ok_bind, lift, ok_bind, lift, ok_bind]
    have hcast : UScalar.cast .U128 (U8.ofNat d.val (by change _ ≤ 255; omega)) = digitU128 d := by
      apply UScalar.eq_of_val_eq
      unfold digitU128
      rw [U8.cast_U128_val_eq]
      scalar_tac
    have hadd : U128.checked_add 0#u128 (UScalar.cast .U128 (U8.ofNat d.val (by change _ ≤ 255; omega))) =
        some (digitU128 d) := by
      rw [hcast]
      have sp := U128.checked_add_bv_spec 0#u128 (digitU128 d)
      cases hc : U128.checked_add 0#u128 (digitU128 d) with
      | none =>
        rw [hc] at sp
        have hv : (digitU128 d).val = d.val := by unfold digitU128; scalar_tac
        simp [U128.max, U128.numBits, hv] at sp; omega
      | some v =>
        rw [hc] at sp
        congr 1; apply UScalar.eq_of_val_eq; simpa using sp.2.1
    rw [hadd]
    simp only [rest hs, ok_bind]
    have h1 : 0#u8 + 1#u8 = Result.ok 1#u8 := by
      have sp := U8.add_spec (x := 0#u8) (y := 1#u8) (by scalar_tac)
      cases heq : (0#u8 + 1#u8) with
      | ret v =>
        have hv : v.val = 1 := by
          have := ok_of_spec sp heq
          scalar_tac
        exact congrArg Result.ok (UScalar.eq_of_val_eq hv)
      | vis _ _ => simp [heq] at sp
      | div => simp [heq] at sp
    rw [h1, ok_bind]
    rw [arith.whole_digits.eq_def, peek (dropped hs), ok_bind, hnext_dig, ok_bind]
    simp only [Bool.false_eq_true, ite_false]
  unfold arith.read_number
  rw [first hs, ok_bind, hd, ok_bind, ite_eq_left rfl, hwd, ok_bind, try_branch_ok, ok_bind]
  simp [peek (dropped hs), hdot]

/-- Byte buffer spelling the single-digit sum `a+b`. -/
def digitAddInput (a b : Digit) : Buffer :=
  Slice.from [ascii a, 43#u8, ascii b] (by scalar_tac)

/-- `arith.parse` accepts every single-digit sum `a+b` (ruling out a silently-failing parser). -/
theorem parse_digit_add (a b : Digit) :
    arith.parse (digitAddInput a b) =
      .ok (.Ok (.Add (.Lit (digitU128 a) 1#u128) (.Lit (digitU128 b) 1#u128))) := by
  let input := digitAddInput a b
  change arith.parse input = _
  have h0 : input.val = [ascii a, 43#u8, ascii b] := rfl
  have h1 : (input.drop 1#usize).val = [43#u8, ascii b] := dropped h0
  have h2 : ((input.drop 1#usize).drop 1#usize).val = [ascii b] := dropped h1
  have h3 : (((input.drop 1#usize).drop 1#usize).drop 1#usize).val = [] := dropped h2
  have ha_ne : ∀ k : U8, k.val < 48 → ascii a ≠ k := fun k hk e => by
    have := congrArg UScalar.val e; rw [ascii_value] at this; omega
  have hb_ne : ∀ k : U8, k.val < 48 → ascii b ≠ k := fun k hk e => by
    have := congrArg UScalar.val e; rw [ascii_value] at this; omega
  have hws0 : arith.skip_ws input = .ok input :=
    skip_ws_nowhite (first h0) (ha_ne _ (by decide)) (ha_ne _ (by decide)) (ha_ne _ (by decide))
  have hws1 : arith.skip_ws (input.drop 1#usize) = .ok (input.drop 1#usize) :=
    skip_ws_nowhite (first h1) (by decide) (by decide) (by decide)
  have hws2 : arith.skip_ws ((input.drop 1#usize).drop 1#usize) = .ok ((input.drop 1#usize).drop 1#usize) :=
    skip_ws_nowhite (first h2) (hb_ne _ (by decide)) (hb_ne _ (by decide)) (hb_ne _ (by decide))
  have hws3 : arith.skip_ws (((input.drop 1#usize).drop 1#usize).drop 1#usize) =
      .ok (((input.drop 1#usize).drop 1#usize).drop 1#usize) :=
    skip_ws_nowhite (c := 0#u8) (by simp [decimal.head, h3]) (by decide) (by decide) (by decide)
  have hrn1 := read_number_digit h0 (by simp [delimiter, front]) (by simp [front])
  have hrn2 := read_number_digit h2 (by simp [delimiter, front]) (by simp [front])
  have hlen : ¬(Slice.len input > arith.MAX_LEN) := by
    simp [arith.MAX_LEN, h0]
  unfold arith.parse
  rw [ite_eq_right hlen]
  have u16_sub : ∀ (x y : U16), y.val ≤ x.val →
      x - y = Result.ok (U16.ofNat (x.val - y.val) (by scalar_tac)) := by
    intro x y hle
    have sp := U16.sub_spec (x := x) (y := y) hle
    cases heq : (x - y) with
    | ret v =>
      have hv : v.val = x.val - y.val := by have := ok_of_spec sp heq; scalar_tac
      exact congrArg Result.ok (UScalar.eq_of_val_eq (by rw [hv]; scalar_tac))
    | vis _ _ => simp [heq] at sp
    | div => simp [heq] at sp
  have f256 : arith.MAX_FUEL = 256#u16 := by unfold arith.MAX_FUEL; rfl
  have s255 : 256#u16 - 1#u16 = Result.ok 255#u16 := by simpa using u16_sub 256#u16 1#u16 (by decide)
  have s254 : 255#u16 - 1#u16 = Result.ok 254#u16 := by simpa using u16_sub 255#u16 1#u16 (by decide)
  have s253 : 254#u16 - 1#u16 = Result.ok 253#u16 := by simpa using u16_sub 254#u16 1#u16 (by decide)
  have s252 : 253#u16 - 1#u16 = Result.ok 252#u16 := by simpa using u16_sub 253#u16 1#u16 (by decide)
  rw [f256]
  have h_u1 : arith.read_expr .Unary input 254#u16 =
      .ok (.Ok (.Lit (digitU128 a) 1#u128, input.drop 1#usize)) := by
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s253, ok_bind, hws0, ok_bind]
    simp only
    rw [first h0, ok_bind, ite_eq_right (ha_ne _ (by decide)), ite_eq_right (ha_ne _ (by decide)),
      hrn1, ok_bind, try_branch_ok, ok_bind]
    rfl
  have h_mt1 : ∀ l, arith.read_expr (.MulTail l) (input.drop 1#usize) 254#u16 = .ok (.Ok (l, input.drop 1#usize)) := by
    intro l
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s253, ok_bind, hws1, ok_bind]
    simp only
    rw [first h1, ok_bind, ite_eq_right (by decide), ite_eq_right (by decide)]
  have h_m1 : arith.read_expr .Mul input 255#u16 =
      .ok (.Ok (.Lit (digitU128 a) 1#u128, input.drop 1#usize)) := by
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s254, ok_bind, hws0, ok_bind]
    simp only
    rw [h_u1, ok_bind, try_branch_ok, ok_bind]
    exact h_mt1 _
  have h_u2 : arith.read_expr .Unary ((input.drop 1#usize).drop 1#usize) 253#u16 =
      .ok (.Ok (.Lit (digitU128 b) 1#u128, ((input.drop 1#usize).drop 1#usize).drop 1#usize)) := by
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s252, ok_bind, hws2, ok_bind]
    simp only
    rw [first h2, ok_bind, ite_eq_right (hb_ne _ (by decide)), ite_eq_right (hb_ne _ (by decide)),
      hrn2, ok_bind, try_branch_ok, ok_bind]
    rfl
  have h_mt2 : ∀ l, arith.read_expr (.MulTail l) (((input.drop 1#usize).drop 1#usize).drop 1#usize) 253#u16 =
      .ok (.Ok (l, (((input.drop 1#usize).drop 1#usize).drop 1#usize))) := by
    intro l
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s252, ok_bind, hws3, ok_bind]
    simp only
    rw [show decimal.head (((input.drop 1#usize).drop 1#usize).drop 1#usize) = .ok 0#u8 by simp [decimal.head, h3],
      ok_bind, ite_eq_right (by decide), ite_eq_right (by decide)]
  have h_m2 : arith.read_expr .Mul ((input.drop 1#usize).drop 1#usize) 254#u16 =
      .ok (.Ok (.Lit (digitU128 b) 1#u128, ((input.drop 1#usize).drop 1#usize).drop 1#usize)) := by
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s253, ok_bind, hws2, ok_bind]
    simp only
    rw [h_u2, ok_bind, try_branch_ok, ok_bind]
    exact h_mt2 _
  have h_at2 : ∀ l, arith.read_expr (.AddTail l) (((input.drop 1#usize).drop 1#usize).drop 1#usize) 254#u16 =
      .ok (.Ok (l, (((input.drop 1#usize).drop 1#usize).drop 1#usize))) := by
    intro l
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s253, ok_bind, hws3, ok_bind]
    simp only
    rw [show decimal.head (((input.drop 1#usize).drop 1#usize).drop 1#usize) = .ok 0#u8 by simp [decimal.head, h3],
      ok_bind, ite_eq_right (by decide), ite_eq_right (by decide)]
  have h_add : arith.read_expr .Add input 256#u16 =
      .ok (.Ok (.Add (.Lit (digitU128 a) 1#u128) (.Lit (digitU128 b) 1#u128),
        ((input.drop 1#usize).drop 1#usize).drop 1#usize)) := by
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s255, ok_bind, hws0, ok_bind]
    simp only
    rw [h_m1, ok_bind, try_branch_ok, ok_bind]
    change arith.read_expr (.AddTail (.Lit (digitU128 a) 1#u128)) (input.drop 1#usize) 255#u16 = _
    rw [arith.read_expr.eq_def, ite_eq_right (by decide), s254, ok_bind, hws1, ok_bind]
    simp only
    rw [first h1, ok_bind, ite_eq_left rfl, rest h1, ok_bind, h_m2, ok_bind, try_branch_ok, ok_bind]
    exact h_at2 _
  rw [h_add, ok_bind, try_branch_ok, ok_bind]
  simp [hws3, h0]

#print axioms parse_ok
#print axioms eval_ok
#print axioms eval_fractions_ok
#print axioms parse_digit_add
end TeacherKit.Arith

import Fractions

/-! Exactness of the kit's standalone rational arithmetic checkers and 128-bit pair constructor.
Every `Rational` sum, difference, product, quotient and reduction in the engine must pass these
checkers before returning a value. -/

namespace TeacherKit.Arithmetic
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions

theorem from_u128_pair_ok {num den : U128} {r : fraction.Ratio} (hden : den.val ≠ 0)
    (h : fraction.from_u128_pair num den = .ok r) :
    valid r ∧ val r = (num.val : ℚ) / (den.val : ℚ) := by
  unfold fraction.from_u128_pair at h
  obtain ⟨v, hv, h⟩ := bind_ok h
  have ev := whole_ok hv
  obtain ⟨v1, hv1, h⟩ := bind_ok h
  have ev1 := whole_ok hv1
  rw [Result.ok.injEq] at h
  subst h
  constructor
  · show value v1.val ≠ 0
    rw [ev1]
    exact hden
  · show sgn false * (value v.val : ℚ) / (value v1.val : ℚ) = (num.val : ℚ) / (den.val : ℚ)
    rw [ev, ev1]
    simp [sgn]

/-- Both fractions have nonzero denominators and equal rational values iff `check_same` returns true. -/
theorem check_same_ok {a b : fraction.Ratio} {ok : Bool}
    (h : fraction.check_same a b = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ val a = val b := by
  unfold fraction.check_same at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      have eq := same_ok ha hb h
      rw [eq]
      simp [ha, hb]

/-- All three fractions have nonzero denominators and `c = a + b` iff `check_sum` returns true. -/
theorem check_sum_ok {a b c : fraction.Ratio} {ok : Bool}
    (h : fraction.check_sum a b c = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a + val b := by
  unfold fraction.check_sum at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zc : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, zc]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun zc => by simpa using ez3.mpr zc
        obtain ⟨ra, hra, h⟩ := bind_ok h
        obtain ⟨va, ea⟩ := clone_ok ha hra
        obtain ⟨rb, hrb, h⟩ := bind_ok h
        obtain ⟨vb, eb⟩ := clone_ok hb hrb
        obtain ⟨s, hs, h⟩ := bind_ok h
        obtain ⟨vs, es⟩ := add_ok va vb hs
        have eq := same_ok vs hc h
        rw [eq, es, ea, eb]
        simp [ha, hb, hc, eq_comm]

/-- All three fractions have nonzero denominators and `c = a - b` iff `check_difference` returns true. -/
theorem check_difference_ok {a b c : fraction.Ratio} {ok : Bool}
    (h : fraction.check_difference a b c = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a - val b := by
  unfold fraction.check_difference at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zc : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, zc]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun zc => by simpa using ez3.mpr zc
        obtain ⟨ra, hra, h⟩ := bind_ok h
        obtain ⟨va, ea⟩ := clone_ok ha hra
        obtain ⟨rb, hrb, h⟩ := bind_ok h
        obtain ⟨vb, eb⟩ := clone_ok hb hrb
        obtain ⟨d, hd, h⟩ := bind_ok h
        obtain ⟨vd, ed⟩ := sub_ok va vb hd
        have eq := same_ok vd hc h
        rw [eq, ed, ea, eb]
        simp [ha, hb, hc, eq_comm]

/-- All three fractions have nonzero denominators and `c = a * b` iff `check_product` returns true. -/
theorem check_product_ok {a b c : fraction.Ratio} {ok : Bool}
    (h : fraction.check_product a b c = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val c = val a * val b := by
  unfold fraction.check_product at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zc : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, zc]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun zc => by simpa using ez3.mpr zc
        obtain ⟨ra, hra, h⟩ := bind_ok h
        obtain ⟨va, ea⟩ := clone_ok ha hra
        obtain ⟨rb, hrb, h⟩ := bind_ok h
        obtain ⟨vb, eb⟩ := clone_ok hb hrb
        obtain ⟨p, hp, h⟩ := bind_ok h
        obtain ⟨vp, ep⟩ := mul_ok va vb hp
        have eq := same_ok vp hc h
        rw [eq, ep, ea, eb]
        simp [ha, hb, hc, eq_comm]

/-- All three fractions have nonzero denominators, `b ≠ 0`, and `c = a / b` iff `check_quotient` returns true. -/
theorem check_quotient_ok {a b c : fraction.Ratio} {ok : Bool}
    (h : fraction.check_quotient a b c = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ val b ≠ 0 ∧ val c = val a / val b := by
  unfold fraction.check_quotient at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zc : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, zc]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun zc => by simpa using ez3.mpr zc
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        obtain ⟨zero_b, neg_b, pos_b⟩ := sign_of hb
        cases z4 with
        | true =>
          simp only [ite_true] at h
          rw [Result.ok.injEq] at h
          subst h
          have zb0 : val b = 0 := zero_b (ez4.mp rfl)
          simp [zb0]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have nz : value b.top.val ≠ 0 := fun e => by simpa using ez4.mpr e
          have bnz : val b ≠ 0 := by
            cases hn : b.negative with
            | true => exact (neg_b nz hn).ne
            | false => exact (pos_b nz hn).ne'
          obtain ⟨rc, hrc, h⟩ := bind_ok h
          obtain ⟨vc, ec⟩ := clone_ok hc hrc
          obtain ⟨rb, hrb, h⟩ := bind_ok h
          obtain ⟨vb, eb⟩ := clone_ok hb hrb
          obtain ⟨p, hp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := mul_ok vc vb hp
          have eq := same_ok vp ha h
          rw [eq, ep, ec, eb]
          simp only [decide_eq_true_eq, ha, hb, hc, true_and]
          exact ⟨fun heq => ⟨bnz, (eq_div_iff bnz).mpr heq⟩, fun ⟨_, hdiv⟩ => (eq_div_iff bnz).mp hdiv⟩

/-- `b` has a nonzero denominator and zero value iff `check_zero_divisor` returns true. -/
theorem check_zero_divisor_ok {b : fraction.Ratio} {ok : Bool}
    (h : fraction.check_zero_divisor b = .ok ok) :
    ok = true ↔ valid b ∧ val b = 0 := by
  unfold fraction.check_zero_divisor at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have zb : value b.bottom.val = 0 := ez1.mp rfl
    exact ⟨(fun f => nomatch f), fun ⟨hb, _⟩ => absurd zb hb⟩
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hb : valid b := fun zb => by simpa using ez1.mpr zb
    have ez2 := is_zero_ok h
    simp only [deref_val] at ez2
    obtain ⟨zero_b, neg_b, pos_b⟩ := sign_of hb
    cases ok with
    | true =>
      have zt := ez2.mp rfl
      exact ⟨fun _ => ⟨hb, zero_b zt⟩, fun _ => rfl⟩
    | false =>
      have nz : value b.top.val ≠ 0 := fun e => by simpa using ez2.mpr e
      have bnz : val b ≠ 0 := by
        cases hn : b.negative with
        | true => exact (neg_b nz hn).ne
        | false => exact (pos_b nz hn).ne'
      exact ⟨(fun f => nomatch f), fun ⟨_, z⟩ => absurd z bnz⟩

#print axioms from_u128_pair_ok
#print axioms check_same_ok
#print axioms check_sum_ok
#print axioms check_difference_ok
#print axioms check_product_ok
#print axioms check_quotient_ok
#print axioms check_zero_divisor_ok
end TeacherKit.Arithmetic

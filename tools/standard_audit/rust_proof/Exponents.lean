import Order

/-! Exactness of the kit's standalone integer power, radical product, square-root bracket,
square-root order, scientific notation, and Pythagorean theorem checkers (`school/exponents.rs`). -/

namespace TeacherKit.Exponents
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic
  TeacherKit.Order

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

private theorem pow_nat_ok (k : Nat) (base : fraction.Ratio) (exp : U32) (r : fraction.Ratio)
    (hbase : valid base) (hk : exp.val = k)
    (h : exponents.pow_nat base exp = .ok r) :
    valid r ∧ val r = (val base) ^ k := by
  induction k generalizing exp r with
  | zero =>
    rw [exponents.pow_nat.eq_def] at h
    have hexp0 : exp = 0#u32 := UScalar.eq_of_val_eq (by simpa using hk)
    simp only [hexp0, ite_true] at h
    obtain ⟨vr, er⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) h
    refine ⟨vr, ?_⟩
    rw [er]
    norm_num
  | succ k ih =>
    rw [exponents.pow_nat.eq_def] at h
    have hexp_ne : exp ≠ 0#u32 := fun heq => by subst heq; simp at hk
    simp only [hexp_ne, ite_false] at h
    obtain ⟨b1, hb1, h⟩ := bind_ok h
    obtain ⟨vb1, eb1⟩ := clone_ok hbase hb1
    obtain ⟨prev_exp, hpexp, h⟩ := bind_ok h
    have hpexp_val : prev_exp.val = k := by
      have sp := ok_of_spec (U32.sub_spec (by scalar_tac)) hpexp
      scalar_tac
    obtain ⟨rec_res, hrec, h⟩ := bind_ok h
    obtain ⟨vrec, erec⟩ := ih prev_exp rec_res hpexp_val hrec
    obtain ⟨vr, er⟩ := mul_ok vb1 vrec h
    refine ⟨vr, ?_⟩
    rw [er, eb1, erec, pow_succ]
    ring

/-- Integer power certificate: `base` and `out` are valid, `0^0` and `0^-k` are refused,
`out = base ^ exp_mag` for non-negative exponents, and `out = (base ^ exp_mag)⁻¹` for negative exponents. -/
theorem check_int_pow_ok {base out : fraction.Ratio} {exp_neg : Bool} {exp_mag : U32} {ok : Bool}
    (h : exponents.check_int_pow base exp_neg exp_mag out = .ok ok) :
    ok = true → valid base ∧ valid out ∧
      (exp_neg = false → (exp_mag.val = 0 → val base ≠ 0) ∧ val out = (val base) ^ exp_mag.val) ∧
      (exp_neg = true → val base ≠ 0 ∧ val out = ((val base) ^ exp_mag.val)⁻¹) := by
  intro hok
  subst hok
  unfold exponents.check_int_pow at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hb : valid base := fun zb => by simpa using ez1.mpr zb
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ho : valid out := fun zo => by simpa using ez2.mpr zo
      cases exp_neg with
      | true =>
        simp only [ite_true] at h
        obtain ⟨z3, hz3, h⟩ := bind_ok h
        have ez3 := is_zero_ok hz3
        simp only [deref_val] at ez3
        cases z3 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hbnz : val base ≠ 0 := nonzero_of_top hb (fun e => by simpa using ez3.mpr e)
          obtain ⟨pwr, hpwr, h⟩ := bind_ok h
          obtain ⟨vpwr, epwr⟩ := pow_nat_ok exp_mag.val base exp_mag pwr hb rfl hpwr
          obtain ⟨ro, hro, h⟩ := bind_ok h
          obtain ⟨vro, ero⟩ := clone_ok ho hro
          obtain ⟨prod, hprod, h⟩ := bind_ok h
          obtain ⟨vprod, eprod⟩ := mul_ok vro vpwr hprod
          obtain ⟨one, hone, h⟩ := bind_ok h
          obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hone
          have eq := same_ok vprod vone h
          have heq : val out * (val base) ^ exp_mag.val = 1 := by
            have := of_decide_eq_true eq.symm
            rw [eprod, ero, epwr, eone] at this
            simpa using this
          have hpnz : (val base) ^ exp_mag.val ≠ 0 := pow_ne_zero _ hbnz
          have hinv : val out = ((val base) ^ exp_mag.val)⁻¹ := by
            rw [← one_div, eq_div_iff hpnz]
            exact heq
          exact ⟨hb, ho, (fun hf => nomatch hf), fun _ => ⟨hbnz, hinv⟩⟩
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hnz0 : exp_mag.val = 0 → val base ≠ 0 := by
          intro h0
          have hm0 : exp_mag = 0#u32 := UScalar.eq_of_val_eq (by simpa using h0)
          simp only [hm0, ite_true] at h
          obtain ⟨z3, hz3, h⟩ := bind_ok h
          have ez3 := is_zero_ok hz3
          simp only [deref_val] at ez3
          cases z3 with
          | true => simp at h
          | false => exact nonzero_of_top hb (fun e => by simpa using ez3.mpr e)
        have hpwr_step : (do
            let power ← exponents.pow_nat base exp_mag
            fraction.Ratio.Insts.CoreCmpPartialEqRatio.eq power out) = .ok true := by
          by_cases hm0 : exp_mag = 0#u32
          · simp only [hm0, ite_true] at h
            obtain ⟨z3, hz3, h⟩ := bind_ok h
            cases z3 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              rw [hm0]
              exact h
          · simp only [hm0, ite_false] at h
            exact h
        obtain ⟨pwr, hpwr, h⟩ := bind_ok hpwr_step
        obtain ⟨vpwr, epwr⟩ := pow_nat_ok exp_mag.val base exp_mag pwr hb rfl hpwr
        have eq := same_ok vpwr ho h
        have heq : val out = (val base) ^ exp_mag.val := by
          have := of_decide_eq_true eq.symm
          rw [epwr] at this
          exact this.symm
        exact ⟨hb, ho, fun _ => ⟨hnz0, heq⟩, fun ht => nomatch ht⟩

/-- Radical product / simplification certificate: all four fractions are valid and non-negative,
and `a * b = coeff^2 * rem`. -/
theorem check_radical_product_ok {a b coeff rem : fraction.Ratio} {ok : Bool}
    (h : exponents.check_radical_product a b coeff rem = .ok ok) :
    ok = true → valid a ∧ valid b ∧ valid coeff ∧ valid rem ∧
      0 ≤ val a ∧ 0 ≤ val b ∧ 0 ≤ val coeff ∧ 0 ≤ val rem ∧
      val a * val b = (val coeff) ^ 2 * val rem := by
  intro hok
  subst hok
  unfold exponents.check_radical_product at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid coeff := fun zc => by simpa using ez3.mpr zc
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hr : valid rem := fun zr => by simpa using ez4.mpr zr
          obtain ⟨zero, hzero, h⟩ := bind_ok h
          obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
          have ezero0 : val zero = 0 := by rw [ezero]; norm_num
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          cases b1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have ha0 : 0 ≤ val a := by
              simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
            obtain ⟨b2, hb2, h⟩ := bind_ok h
            cases b2 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hb0 : 0 ≤ val b := by
                simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
              obtain ⟨b3, hb3, h⟩ := bind_ok h
              cases b3 with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hc0 : 0 ≤ val coeff := by
                  simpa [cmpHolds, ezero0] using ((check_order_ok hb3).mp rfl).2.2
                obtain ⟨b4, hb4, h⟩ := bind_ok h
                cases b4 with
                | false => simp at h
                | true =>
                  simp only [ite_true] at h
                  have hr0 : 0 ≤ val rem := by
                    simpa [cmpHolds, ezero0] using ((check_order_ok hb4).mp rfl).2.2
                  obtain ⟨c1, hc1, h⟩ := bind_ok h
                  obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
                  obtain ⟨csq, hcsq, h⟩ := bind_ok h
                  obtain ⟨vcsq, ecsq⟩ := mul_ok vc1 vc1 hcsq
                  obtain ⟨ra, hra, h⟩ := bind_ok h
                  obtain ⟨vra, era⟩ := clone_ok ha hra
                  obtain ⟨rb, hrb, h⟩ := bind_ok h
                  obtain ⟨vrb, erb⟩ := clone_ok hb hrb
                  obtain ⟨lhs, hlhs, h⟩ := bind_ok h
                  obtain ⟨vlhs, elhs⟩ := mul_ok vra vrb hlhs
                  obtain ⟨rr, hrr, h⟩ := bind_ok h
                  obtain ⟨vrr, err⟩ := clone_ok hr hrr
                  obtain ⟨rhs, hrhs, h⟩ := bind_ok h
                  obtain ⟨vrhs, erhs⟩ := mul_ok vcsq vrr hrhs
                  have eq := same_ok vlhs vrhs h
                  have heq := of_decide_eq_true eq.symm
                  rw [elhs, erhs, ecsq, era, erb, ec1, err] at heq
                  have hsq : val a * val b = (val coeff) ^ 2 * val rem := by
                    rw [heq]; ring
                  exact ⟨ha, hb, hc, hr, ha0, hb0, hc0, hr0, hsq⟩

/-- Principal square root rational bracketing certificate: `radicand`, `lo`, `hi` are valid and
non-negative, and `lo * lo ≤ radicand ≤ hi * hi`. -/
theorem check_sqrt_bracket_ok {radicand lo hi : fraction.Ratio} {ok : Bool}
    (h : exponents.check_sqrt_bracket radicand lo hi = .ok ok) :
    ok = true → valid radicand ∧ valid lo ∧ valid hi ∧
      0 ≤ val radicand ∧ 0 ≤ val lo ∧ 0 ≤ val hi ∧
      val lo * val lo ≤ val radicand ∧ val radicand ≤ val hi * val hi := by
  intro hok
  subst hok
  unfold exponents.check_sqrt_bracket at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrad : valid radicand := fun zr => by simpa using ez1.mpr zr
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hlo : valid lo := fun zl => by simpa using ez2.mpr zl
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hhi : valid hi := fun zh => by simpa using ez3.mpr zh
        obtain ⟨zero, hzero, h⟩ := bind_ok h
        obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
        have ezero0 : val zero = 0 := by rw [ezero]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hrad0 : 0 ≤ val radicand := by
            simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          cases b2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hlo0 : 0 ≤ val lo := by
              simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
            obtain ⟨b3, hb3, h⟩ := bind_ok h
            cases b3 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hhi0 : 0 ≤ val hi := by
                simpa [cmpHolds, ezero0] using ((check_order_ok hb3).mp rfl).2.2
              obtain ⟨l1, hl1, h⟩ := bind_ok h
              obtain ⟨vl1, el1⟩ := clone_ok hlo hl1
              obtain ⟨lo_sq, hlosq, h⟩ := bind_ok h
              obtain ⟨vlosq, elosq⟩ := mul_ok vl1 vl1 hlosq
              obtain ⟨r1, hr1, h⟩ := bind_ok h
              obtain ⟨vr1, er1⟩ := clone_ok hhi hr1
              obtain ⟨hi_sq, hhisq, h⟩ := bind_ok h
              obtain ⟨vhisq, ehisq⟩ := mul_ok vr1 vr1 hhisq
              obtain ⟨bl, hbl, h⟩ := bind_ok h
              cases bl with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hle_lo : val lo * val lo ≤ val radicand := by
                  have := ((check_order_ok hbl).mp rfl).2.2
                  simpa [cmpHolds, elosq, el1] using this
                have hle_hi : val radicand ≤ val hi * val hi := by
                  have := ((check_order_ok h).mp rfl).2.2
                  simpa [cmpHolds, ehisq, er1] using this
                exact ⟨hrad, hlo, hhi, hrad0, hlo0, hhi0, hle_lo, hle_hi⟩

/-- Square-root order certificate: `a` and `b` are valid and non-negative, and `a` compares to `b`
according to `op`. -/
theorem check_sqrt_order_ok {a b : fraction.Ratio} {op : order.CmpOp} {ok : Bool}
    (h : exponents.check_sqrt_order a op b = .ok ok) :
    ok = true → valid a ∧ valid b ∧ 0 ≤ val a ∧ 0 ≤ val b ∧ cmpHolds op (val a) (val b) := by
  intro hok
  subst hok
  unfold exponents.check_sqrt_order at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨zero, hzero, h⟩ := bind_ok h
      obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
      have ezero0 : val zero = 0 := by rw [ezero]; norm_num
      obtain ⟨b1, hb1, h⟩ := bind_ok h
      cases b1 with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have ha0 : 0 ≤ val a := by
          simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
        obtain ⟨b2, hb2, h⟩ := bind_ok h
        cases b2 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hb0 : 0 ≤ val b := by
            simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
          have hop := (check_order_ok h).mp rfl
          exact ⟨ha, hb, ha0, hb0, hop.2.2⟩

/-- Scientific notation certificate: `sig` and `out` are valid, `1 ≤ |val sig| < 10`, and
`out = sig * 10^exp_mag` (or `out * 10^exp_mag = sig` when `exp_neg`). -/
theorem check_scientific_ok {sig out : fraction.Ratio} {exp_neg : Bool} {exp_mag : U32}
    {ok : Bool} (h : exponents.check_scientific sig exp_neg exp_mag out = .ok ok) :
    ok = true → valid sig ∧ valid out ∧ 1 ≤ |val sig| ∧ |val sig| < 10 ∧
      (if exp_neg then val out * (10 : ℚ) ^ exp_mag.val = val sig
       else val out = val sig * (10 : ℚ) ^ exp_mag.val) := by
  intro hok
  subst hok
  unfold exponents.check_scientific at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hsig : valid sig := fun zs => by simpa using ez1.mpr zs
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hout : valid out := fun zo => by simpa using ez2.mpr zo
      obtain ⟨abs_sig, _, h⟩ := bind_ok h
      obtain ⟨babs, hbabs, h⟩ := bind_ok h
      cases babs with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have eabs : val abs_sig = |val sig| := ((check_abs_ok hbabs).mp rfl).2.2
        obtain ⟨one, hone, h⟩ := bind_ok h
        obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hone
        have eone1 : val one = 1 := by rw [eone]; norm_num
        obtain ⟨ten, hten, h⟩ := bind_ok h
        obtain ⟨vten, eten⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hten
        have eten10 : val ten = 10 := by rw [eten]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hge1 : 1 ≤ |val sig| := by
            have := ((check_order_ok hb1).mp rfl).2.2
            simpa [cmpHolds, eone1, eabs] using this
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          cases b2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hlt10 : |val sig| < 10 := by
              have := ((check_order_ok hb2).mp rfl).2.2
              simpa [cmpHolds, eten10, eabs] using this
            obtain ⟨scale, hscale, h⟩ := bind_ok h
            obtain ⟨vscale, escale⟩ := pow_nat_ok exp_mag.val ten exp_mag scale vten rfl hscale
            rw [eten10] at escale
            cases exp_neg with
            | true =>
              simp only [ite_true] at h ⊢
              obtain ⟨ro, hro, h⟩ := bind_ok h
              obtain ⟨vro, ero⟩ := clone_ok hout hro
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := mul_ok vro vscale hlhs
              have eq := same_ok vlhs hsig h
              have heq := of_decide_eq_true eq.symm
              rw [elhs, ero, escale] at heq
              exact ⟨hsig, hout, hge1, hlt10, heq⟩
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h ⊢
              obtain ⟨rs, hrs, h⟩ := bind_ok h
              obtain ⟨vrs, ers⟩ := clone_ok hsig hrs
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := mul_ok vrs vscale hlhs
              have eq := same_ok vlhs hout h
              have heq := of_decide_eq_true eq.symm
              rw [elhs, ers, escale] at heq
              exact ⟨hsig, hout, hge1, hlt10, heq.symm⟩

/-- Pythagorean theorem right-triangle certificate: all three sides are valid and positive, and
`a^2 + b^2 = c^2` iff `check_pythagoras` returns true. -/
theorem check_pythagoras_ok {a b c : fraction.Ratio} {ok : Bool}
    (h : exponents.check_pythagoras a b c = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ 0 < val a ∧ 0 < val b ∧ 0 < val c ∧
      val a * val a + val b * val b = val c * val c := by
  unfold exponents.check_pythagoras at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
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
      simp only [ite_true, Result.ok.injEq] at h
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
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zc : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, zc]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun zc => by simpa using ez3.mpr zc
        obtain ⟨zero, hzero, h⟩ := bind_ok h
        obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
        have ezero0 : val zero = 0 := by rw [ezero]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have nha : ¬ (0 < val a) := fun hgt => by
            have := (check_order_ok hb1).mpr ⟨ha, vzero, by simpa [cmpHolds, ezero0] using hgt⟩
            cases this
          simp [nha]
        | true =>
          simp only [ite_true] at h
          have ha0 : 0 < val a := by
            simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          cases b2 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have nhb : ¬ (0 < val b) := fun hgt => by
              have := (check_order_ok hb2).mpr ⟨hb, vzero, by simpa [cmpHolds, ezero0] using hgt⟩
              cases this
            simp [nhb]
          | true =>
            simp only [ite_true] at h
            have hb0 : 0 < val b := by
              simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
            obtain ⟨b3, hb3, h⟩ := bind_ok h
            cases b3 with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
              subst h
              have nhc : ¬ (0 < val c) := fun hgt => by
                have := (check_order_ok hb3).mpr ⟨hc, vzero, by simpa [cmpHolds, ezero0] using hgt⟩
                cases this
              simp [nhc]
            | true =>
              simp only [ite_true] at h
              have hc0 : 0 < val c := by
                simpa [cmpHolds, ezero0] using ((check_order_ok hb3).mp rfl).2.2
              obtain ⟨a1, ha1, h⟩ := bind_ok h
              obtain ⟨va1, ea1⟩ := clone_ok ha ha1
              obtain ⟨aa, haa, h⟩ := bind_ok h
              obtain ⟨vaa, eaa⟩ := mul_ok va1 va1 haa
              obtain ⟨b1', hb1', h⟩ := bind_ok h
              obtain ⟨vb1', eb1'⟩ := clone_ok hb hb1'
              obtain ⟨bb, hbb, h⟩ := bind_ok h
              obtain ⟨vbb, ebb⟩ := mul_ok vb1' vb1' hbb
              obtain ⟨left, hleft, h⟩ := bind_ok h
              obtain ⟨vleft, eleft⟩ := add_ok vaa vbb hleft
              obtain ⟨c1, hc1, h⟩ := bind_ok h
              obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
              obtain ⟨right, hright, h⟩ := bind_ok h
              obtain ⟨vright, eright⟩ := mul_ok vc1 vc1 hright
              have eq := same_ok vleft vright h
              rw [eq, eleft, eright, eaa, ebb, ea1, eb1', ec1]
              simp [ha, hb, hc, ha0, hb0, hc0]

#print axioms check_int_pow_ok
#print axioms check_radical_product_ok
#print axioms check_sqrt_bracket_ok
#print axioms check_sqrt_order_ok
#print axioms check_scientific_ok
#print axioms check_pythagoras_ok
end TeacherKit.Exponents

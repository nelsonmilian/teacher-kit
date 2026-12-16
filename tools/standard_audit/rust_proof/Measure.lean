import Arithmetic

/-! Exactness of the kit's standalone unit conversion, dimensional analysis, clock reading,
elapsed time, and money amount checkers (`school/measure.rs`). -/

namespace TeacherKit.Measure
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Pure specification of dimensional analysis on the seven integer exponents. -/
def dimOpHolds (a b out : measure.DimVec) : measure.DimOp → Prop
  | .Same =>
      a.length.val = b.length.val ∧ out.length.val = a.length.val ∧
      a.time.val = b.time.val ∧ out.time.val = a.time.val ∧
      a.mass.val = b.mass.val ∧ out.mass.val = a.mass.val ∧
      a.degrees.val = b.degrees.val ∧ out.degrees.val = a.degrees.val ∧
      a.radians.val = b.radians.val ∧ out.radians.val = a.radians.val ∧
      a.currency.val = b.currency.val ∧ out.currency.val = a.currency.val ∧
      a.grid.val = b.grid.val ∧ out.grid.val = a.grid.val
  | .Mul =>
      out.length.val = a.length.val + b.length.val ∧
      out.time.val = a.time.val + b.time.val ∧
      out.mass.val = a.mass.val + b.mass.val ∧
      out.degrees.val = a.degrees.val + b.degrees.val ∧
      out.radians.val = a.radians.val + b.radians.val ∧
      out.currency.val = a.currency.val + b.currency.val ∧
      out.grid.val = a.grid.val + b.grid.val
  | .Div =>
      out.length.val = a.length.val - b.length.val ∧
      out.time.val = a.time.val - b.time.val ∧
      out.mass.val = a.mass.val - b.mass.val ∧
      out.degrees.val = a.degrees.val - b.degrees.val ∧
      out.radians.val = a.radians.val - b.radians.val ∧
      out.currency.val = a.currency.val - b.currency.val ∧
      out.grid.val = a.grid.val - b.grid.val

private theorem check_add_i32_ok {x y out : I32}
    (h : measure.check_add_i32 x y out = .ok true) : out.val = x.val + y.val := by
  unfold measure.check_add_i32 at h
  obtain ⟨o, ho, h⟩ := bind_ok h
  obtain rfl := lift_ok ho
  have spec := I32.checked_add_bv_spec x y
  cases hc : core.num.checked_add_IScalar x y with
  | none =>
    have hc' : I32.checked_add x y = none := hc
    rw [hc'] at h; simp at h
  | some v =>
    have hc' : I32.checked_add x y = some v := hc
    rw [hc'] at h
    rw [hc] at spec
    have hv : v = out := by simpa [Result.ok.injEq] using h
    rw [← hv, spec.2.2.1]

private theorem check_sub_i32_ok {x y out : I32}
    (h : measure.check_sub_i32 x y out = .ok true) : out.val = x.val - y.val := by
  unfold measure.check_sub_i32 at h
  obtain ⟨o, ho, h⟩ := bind_ok h
  obtain rfl := lift_ok ho
  have spec := I32.checked_sub_bv_spec x y
  cases hc : core.num.checked_sub_IScalar x y with
  | none =>
    have hc' : I32.checked_sub x y = none := hc
    rw [hc'] at h; simp at h
  | some v =>
    have hc' : I32.checked_sub x y = some v := hc
    rw [hc'] at h
    rw [hc] at spec
    have hv : v = out := by simpa [Result.ok.injEq] using h
    rw [← hv, spec.2.2.1]

private theorem u32_mul_60 {h : U32} (hb : h.val < 24) :
    ∃ v, U32.checked_mul h 60#u32 = some v ∧ v.val = h.val * 60 := by
  have spec := U32.checked_mul_bv_spec h 60#u32
  cases hc : U32.checked_mul h 60#u32 with
  | none =>
    rw [hc] at spec
    simp [U32.max, U32.numBits] at spec
    omega
  | some v =>
    rw [hc] at spec
    exact ⟨v, rfl, spec.2.1⟩

private theorem u32_add_min {hm m : U32} (hhm : hm.val < 1440) (hm_lt : m.val < 60) :
    ∃ v, U32.checked_add hm m = some v ∧ v.val = hm.val + m.val := by
  have spec := U32.checked_add_bv_spec hm m
  cases hc : U32.checked_add hm m with
  | none =>
    rw [hc] at spec
    simp [U32.max, U32.numBits] at spec
    omega
  | some v =>
    rw [hc] at spec
    exact ⟨v, rfl, spec.2.1⟩

/-- Exact unit conversion: all four fractions are valid, both factors are positive, and
`out = value * (from_f / to_f)`. -/
theorem check_unit_convert_ok {value from_f to_f out : fraction.Ratio} {ok : Bool}
    (h : measure.check_unit_convert value from_f to_f out = .ok ok) :
    ok = true ↔ valid value ∧ valid from_f ∧ valid to_f ∧ valid out ∧
      0 < val from_f ∧ 0 < val to_f ∧ val out = val value * (val from_f / val to_f) := by
  unfold measure.check_unit_convert at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zv : Digits.value value.bottom.val = 0 := ez1.mp rfl
    simp [valid, zv]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hval : valid value := fun zv => by simpa using ez1.mpr zv
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have zf : Digits.value from_f.bottom.val = 0 := ez2.mp rfl
      simp [valid, zf]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hfrom : valid from_f := fun zf => by simpa using ez2.mpr zf
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zt : Digits.value to_f.bottom.val = 0 := ez3.mp rfl
        simp [valid, zt]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hto : valid to_f := fun zt => by simpa using ez3.mpr zt
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zo : Digits.value out.bottom.val = 0 := ez4.mp rfl
          simp [valid, zo]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hout : valid out := fun zo => by simpa using ez4.mpr zo
          obtain ⟨o1, ho1, h⟩ := bind_ok h
          have eo1 := cmp_ok hfrom ho1
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          rcases lt_trichotomy (val from_f) 0 with hfl | hfe | hfg
          · simp only [hfl, ↓reduceIte] at eo1; subst eo1
            rw [Result.ok.injEq] at hb1; subst hb1
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
            have : ¬ (0 < val from_f) := by linarith
            simp [this]
          · simp only [hfe, lt_self_iff_false, ↓reduceIte] at eo1; subst eo1
            rw [Result.ok.injEq] at hb1; subst hb1
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
            have : ¬ (0 < val from_f) := by linarith
            simp [this]
          · have hfnot : ¬ (val from_f < 0) := not_lt.mpr hfg.le
            simp only [hfnot, hfg.ne', ↓reduceIte] at eo1; subst eo1
            rw [Result.ok.injEq] at hb1; subst hb1
            simp only [ite_true] at h
            obtain ⟨o2, ho2, h⟩ := bind_ok h
            have eo2 := cmp_ok hto ho2
            obtain ⟨b2, hb2, h⟩ := bind_ok h
            rcases lt_trichotomy (val to_f) 0 with htl | hte | htg
            · simp only [htl, ↓reduceIte] at eo2; subst eo2
              rw [Result.ok.injEq] at hb2; subst hb2
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
              have : ¬ (0 < val to_f) := by linarith
              simp [this]
            · simp only [hte, lt_self_iff_false, ↓reduceIte] at eo2; subst eo2
              rw [Result.ok.injEq] at hb2; subst hb2
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
              have : ¬ (0 < val to_f) := by linarith
              simp [this]
            · have htnot : ¬ (val to_f < 0) := not_lt.mpr htg.le
              simp only [htnot, htg.ne', ↓reduceIte] at eo2; subst eo2
              rw [Result.ok.injEq] at hb2; subst hb2
              simp only [ite_true] at h
              obtain ⟨c1, hc1, h⟩ := bind_ok h
              obtain ⟨vc1, ec1⟩ := clone_ok hout hc1
              obtain ⟨c2, hc2, h⟩ := bind_ok h
              obtain ⟨vc2, ec2⟩ := clone_ok hto hc2
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := mul_ok vc1 vc2 hlhs
              obtain ⟨c3, hc3, h⟩ := bind_ok h
              obtain ⟨vc3, ec3⟩ := clone_ok hval hc3
              obtain ⟨c4, hc4, h⟩ := bind_ok h
              obtain ⟨vc4, ec4⟩ := clone_ok hfrom hc4
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vc3 vc4 hrhs
              have eq := same_ok vlhs vrhs h
              rw [eq, elhs, erhs, ec1, ec2, ec3, ec4]
              have hto_nz : val to_f ≠ 0 := htg.ne'
              simp only [decide_eq_true_eq, hval, hfrom, hto, hout, hfg, htg, true_and]
              constructor
              · intro heq
                rw [← mul_div_assoc, eq_div_iff hto_nz]
                exact heq
              · intro heq
                rw [heq, ← mul_div_assoc, div_mul_cancel₀ _ hto_nz]

private theorem ite_ok_true {p : Prop} [Decidable p] {m : Result Bool}
    (h : (if p then m else Result.ok false) = Result.ok true) : p ∧ m = Result.ok true := by
  by_cases hp : p
  · simp only [hp, ite_true] at h; exact ⟨hp, h⟩
  · simp only [hp, ite_false, Result.ok.injEq] at h; cases h

private theorem bind_and_true {m1 m2 : Result Bool}
    (h : (do let b ← m1; if b = true then m2 else Result.ok false) = Result.ok true) :
    m1 = Result.ok true ∧ m2 = Result.ok true := by
  obtain ⟨b, hb, h⟩ := bind_ok h
  cases b with
  | false => simp at h
  | true => simp only [ite_true] at h; exact ⟨hb, h⟩

/-- Dimensional analysis algebra check: matching `Same`, `Mul`, or `Div` on all 7 exponents. -/
theorem check_dim_op_ok {a b out : measure.DimVec} {op : measure.DimOp} {ok : Bool}
    (h : measure.check_dim_op a b op out = .ok ok) :
    ok = true → dimOpHolds a b out op := by
  intro hok
  subst hok
  unfold measure.check_dim_op at h
  cases op with
  | Same =>
    dsimp only [dimOpHolds] at h ⊢
    obtain ⟨h1, h⟩ := ite_ok_true h
    obtain ⟨h2, h⟩ := ite_ok_true h
    obtain ⟨h3, h⟩ := ite_ok_true h
    obtain ⟨h4, h⟩ := ite_ok_true h
    obtain ⟨h5, h⟩ := ite_ok_true h
    obtain ⟨h6, h⟩ := ite_ok_true h
    obtain ⟨h7, h⟩ := ite_ok_true h
    obtain ⟨h8, h⟩ := ite_ok_true h
    obtain ⟨h9, h⟩ := ite_ok_true h
    obtain ⟨h10, h⟩ := ite_ok_true h
    obtain ⟨h11, h⟩ := ite_ok_true h
    obtain ⟨h12, h⟩ := ite_ok_true h
    obtain ⟨h13, h⟩ := ite_ok_true h
    have h14 : out.grid = a.grid := by simpa [Result.ok.injEq] using h
    simp [h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12, h13, h14]
  | Mul =>
    obtain ⟨h1, h⟩ := bind_and_true h
    obtain ⟨h2, h⟩ := bind_and_true h
    obtain ⟨h3, h⟩ := bind_and_true h
    obtain ⟨h4, h⟩ := bind_and_true h
    obtain ⟨h5, h⟩ := bind_and_true h
    obtain ⟨h6, h7⟩ := bind_and_true h
    exact ⟨check_add_i32_ok h1, check_add_i32_ok h2, check_add_i32_ok h3,
           check_add_i32_ok h4, check_add_i32_ok h5, check_add_i32_ok h6,
           check_add_i32_ok h7⟩
  | Div =>
    obtain ⟨h1, h⟩ := bind_and_true h
    obtain ⟨h2, h⟩ := bind_and_true h
    obtain ⟨h3, h⟩ := bind_and_true h
    obtain ⟨h4, h⟩ := bind_and_true h
    obtain ⟨h5, h⟩ := bind_and_true h
    obtain ⟨h6, h7⟩ := bind_and_true h
    exact ⟨check_sub_i32_ok h1, check_sub_i32_ok h2, check_sub_i32_ok h3,
           check_sub_i32_ok h4, check_sub_i32_ok h5, check_sub_i32_ok h6,
           check_sub_i32_ok h7⟩

/-- Clock reading validity and total minutes: `minute < 60`, `hour < 24` (or `12`), and
`total = hour * 60 + minute`. -/
theorem check_clock_hm_ok {hour minute total : U32} {is_24h ok : Bool}
    (h : measure.check_clock_hm hour minute is_24h total = .ok ok) :
    ok = true ↔ minute.val < 60 ∧ hour.val < (if is_24h then 24 else 12) ∧
      total.val = hour.val * 60 + minute.val := by
  unfold measure.check_clock_hm at h
  by_cases hmge : minute ≥ 60#u32
  · simp only [hmge, ite_true, Result.ok.injEq] at h
    subst h
    have hm_ge : ¬ (minute.val < 60) := by scalar_tac
    simp [hm_ge]
  · simp only [hmge, ite_false] at h
    have hm_lt : minute.val < 60 := by scalar_tac
    cases is_24h with
    | true =>
      simp only [ite_true] at h ⊢
      by_cases hhge : hour ≥ 24#u32
      · simp only [hhge, ite_true, Result.ok.injEq] at h
        subst h
        have hh_ge : ¬ (hour.val < 24) := by scalar_tac
        simp [hh_ge]
      · simp only [hhge, ite_false] at h
        have hh_lt : hour.val < 24 := by scalar_tac
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        obtain ⟨hm_u32, hmul, vhm⟩ := u32_mul_60 hh_lt
        rw [hmul] at h; simp only at h
        obtain ⟨o1, ho1, h⟩ := bind_ok h
        obtain rfl := lift_ok ho1
        obtain ⟨tot_u32, hadd, vtot⟩ := u32_add_min (hm := hm_u32) (by omega) hm_lt
        rw [hadd] at h
        simp only [Result.ok.injEq] at h
        subst h
        simp only [decide_eq_true_eq, hm_lt, hh_lt, true_and]
        constructor
        · intro heq; subst heq; omega
        · intro heq; apply UScalar.eq_of_val_eq; omega
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h ⊢
      by_cases hhge : hour ≥ 12#u32
      · simp only [hhge, ite_true, Result.ok.injEq] at h
        subst h
        have hh_ge : ¬ (hour.val < 12) := by scalar_tac
        simp [hh_ge]
      · simp only [hhge, ite_false] at h
        have hh_lt : hour.val < 12 := by scalar_tac
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        obtain ⟨hm_u32, hmul, vhm⟩ := u32_mul_60 (h := hour) (by omega)
        rw [hmul] at h; simp only at h
        obtain ⟨o1, ho1, h⟩ := bind_ok h
        obtain rfl := lift_ok ho1
        obtain ⟨tot_u32, hadd, vtot⟩ := u32_add_min (hm := hm_u32) (by omega) hm_lt
        rw [hadd] at h
        simp only [Result.ok.injEq] at h
        subst h
        simp only [decide_eq_true_eq, hm_lt, hh_lt, true_and]
        constructor
        · intro heq; subst heq; omega
        · intro heq; apply UScalar.eq_of_val_eq; omega

/-- Modular clock elapsed duration: all arguments are in `[0, cycle)` with `cycle > 0`, and
`(start + elapsed) % cycle = end_m`. -/
theorem check_elapsed_minutes_ok {start end_m cycle elapsed : U32} {ok : Bool}
    (h : measure.check_elapsed_minutes start end_m cycle elapsed = .ok ok) :
    ok = true → 0 < cycle.val ∧ start.val < cycle.val ∧ end_m.val < cycle.val ∧
      elapsed.val < cycle.val ∧ (start.val + elapsed.val) % cycle.val = end_m.val := by
  intro hok
  subst hok
  unfold measure.check_elapsed_minutes at h
  by_cases hc0 : cycle = 0#u32
  · simp [hc0] at h
  · simp only [hc0, ite_false] at h
    have hcyc : 0 < cycle.val := by
      have : cycle.val ≠ 0 := fun hz => hc0 (UScalar.eq_of_val_eq hz)
      omega
    by_cases hstge : start ≥ cycle
    · simp [hstge] at h
    · simp only [hstge, ite_false] at h
      have hst : start.val < cycle.val := by scalar_tac
      by_cases henge : end_m ≥ cycle
      · simp [henge] at h
      · simp only [henge, ite_false] at h
        have hen : end_m.val < cycle.val := by scalar_tac
        by_cases helge : elapsed ≥ cycle
        · simp [helge] at h
        · simp only [helge, ite_false] at h
          have hel : elapsed.val < cycle.val := by scalar_tac
          by_cases hge : end_m ≥ start
          · simp only [hge, ite_true] at h
            obtain ⟨d, hd, h⟩ := bind_ok h
            have ed := ok_of_spec (U32.sub_spec (by scalar_tac)) hd
            rw [Result.ok.injEq] at h
            have heq : d = elapsed := by simpa using h
            have hsum : start.val + elapsed.val = end_m.val := by
              have hle : start.val ≤ end_m.val := by scalar_tac
              rw [← heq, ed.1]; omega
            refine ⟨hcyc, hst, hen, hel, ?_⟩
            rw [hsum, Nat.mod_eq_of_lt hen]
          · simp only [hge, ite_false] at h
            obtain ⟨rem, hrem, h⟩ := bind_ok h
            have erem := ok_of_spec (U32.sub_spec (by omega)) hrem
            obtain ⟨o, ho, h⟩ := bind_ok h
            obtain rfl := lift_ok ho
            have hadd_spec := U32.checked_add_bv_spec rem end_m
            cases hadd : U32.checked_add rem end_m with
            | none => rw [hadd] at h; simp at h
            | some wrap =>
              rw [hadd, Result.ok.injEq] at h
              rw [hadd] at hadd_spec
              have heq : wrap = elapsed := by simpa using h
              have hsum : start.val + elapsed.val = cycle.val + end_m.val := by
                rw [← heq, hadd_spec.2.1, erem.1]; omega
              refine ⟨hcyc, hst, hen, hel, ?_⟩
              rw [hsum, Nat.add_mod_left, Nat.mod_eq_of_lt hen]

/-- Minor-unit money checker: `cents < 100`, `out` is valid, and `out = ±(dollars + cents / 100)`. -/
theorem check_money_cents_ok {neg : Bool} {dollars : U128} {cents : U8} {out : fraction.Ratio}
    {ok : Bool} (h : measure.check_money_cents neg dollars cents out = .ok ok) :
    ok = true → cents.val < 100 ∧ valid out ∧
      val out = (if neg then -((dollars.val : ℚ) + (cents.val : ℚ) / 100)
                 else (dollars.val : ℚ) + (cents.val : ℚ) / 100) := by
  intro hok
  subst hok
  unfold measure.check_money_cents at h
  by_cases hcge : cents ≥ 100#u8
  · simp [hcge] at h
  · simp only [hcge, ite_false] at h
    have hcents : cents.val < 100 := by scalar_tac
    obtain ⟨z, hz, h⟩ := bind_ok h
    have ez := is_zero_ok hz
    simp only [deref_val] at ez
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hout : valid out := fun zo => by simpa using ez.mpr zo
      obtain ⟨o, ho, h⟩ := bind_ok h
      obtain rfl := lift_ok ho
      have hm_spec := U128.checked_mul_bv_spec dollars 100#u128
      cases hm : U128.checked_mul dollars 100#u128 with
      | none => rw [hm] at h; simp at h
      | some dc =>
        rw [hm] at h hm_spec
        simp only at h
        obtain ⟨i, hi, h⟩ := bind_ok h
        obtain rfl := lift_ok hi
        obtain ⟨o1, ho1, h⟩ := bind_ok h
        obtain rfl := lift_ok ho1
        have ha_spec := U128.checked_add_bv_spec dc (UScalar.cast .U128 cents)
        cases ha : U128.checked_add dc (UScalar.cast .U128 cents) with
        | none => rw [ha] at h; simp at h
        | some total_cents =>
          rw [ha] at h ha_spec
          simp only at h
          have h100 : (100#u128).val = 100 := rfl
          have htot : total_cents.val = dollars.val * 100 + cents.val := by
            rw [ha_spec.2.1, U8.cast_U128_val_eq, hm_spec.2.1, h100]
          obtain ⟨mag, hmag, h⟩ := bind_ok h
          have ⟨vmag, emag⟩ := from_u128_pair_ok (show (100#u128).val ≠ 0 by decide) hmag
          have hmag_val : val mag = (dollars.val : ℚ) + (cents.val : ℚ) / 100 := by
            rw [emag, htot, h100]; push_cast; ring
          obtain ⟨exp, hexp, h⟩ := bind_ok h
          have ⟨vexp, eexp⟩ : valid exp ∧
              val exp = (if neg then -((dollars.val : ℚ) + (cents.val : ℚ) / 100)
                         else (dollars.val : ℚ) + (cents.val : ℚ) / 100) := by
            cases neg with
            | true =>
              simp only [ite_true] at hexp ⊢
              obtain ⟨v1, e1⟩ := neg_ok vmag hexp
              exact ⟨v1, by rw [e1, hmag_val]⟩
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at hexp ⊢
              subst hexp
              exact ⟨vmag, hmag_val⟩
          have eq := same_ok vexp hout h
          have heqv : val exp = val out := of_decide_eq_true eq.symm
          exact ⟨hcents, hout, heqv ▸ eexp⟩

#print axioms check_unit_convert_ok
#print axioms check_dim_op_ok
#print axioms check_clock_hm_ok
#print axioms check_elapsed_minutes_ok
#print axioms check_money_cents_ok
end TeacherKit.Measure

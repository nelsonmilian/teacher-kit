import Arithmetic

/-! Exactness of the kit's standalone ratio, unit-rate, percent, and half-away-from-zero rounding
checkers (`school/proportion.rs`). -/

namespace TeacherKit.Proportion
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Signed integer value of `(neg, mag)`. -/
def signedU128 (neg : Bool) (mag : U128) : ℤ :=
  if neg then -(mag.val : ℤ) else (mag.val : ℤ)

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

/-- All four fractions have nonzero denominators, `b ≠ 0`, `d ≠ 0`, and `a / b = c / d` iff
`check_proportion` returns true. -/
theorem check_proportion_ok {a b c d : fraction.Ratio} {ok : Bool}
    (h : proportion.check_proportion a b c d = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid d ∧ val b ≠ 0 ∧ val d ≠ 0 ∧
      val a / val b = val c / val d := by
  unfold proportion.check_proportion at h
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
        cases z4 with
        | true =>
          simp only [ite_true] at h
          rw [Result.ok.injEq] at h
          subst h
          have zd : value d.bottom.val = 0 := ez4.mp rfl
          simp [valid, zd]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hd : valid d := fun zd => by simpa using ez4.mpr zd
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true] at h
            rw [Result.ok.injEq] at h
            subst h
            have zb0 : val b = 0 := (sign_of hb).1 (ez5.mp rfl)
            simp [zb0]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have bnz : val b ≠ 0 := nonzero_of_top hb (fun e => by simpa using ez5.mpr e)
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true] at h
              rw [Result.ok.injEq] at h
              subst h
              have zd0 : val d = 0 := (sign_of hd).1 (ez6.mp rfl)
              simp [zd0]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have dnz : val d ≠ 0 := nonzero_of_top hd (fun e => by simpa using ez6.mpr e)
              obtain ⟨ra, hra, h⟩ := bind_ok h
              obtain ⟨va, ea⟩ := clone_ok ha hra
              obtain ⟨rd, hrd, h⟩ := bind_ok h
              obtain ⟨vd, ed⟩ := clone_ok hd hrd
              obtain ⟨ad, had, h⟩ := bind_ok h
              obtain ⟨vad, ead⟩ := mul_ok va vd had
              obtain ⟨rc, hrc, h⟩ := bind_ok h
              obtain ⟨vc, ec⟩ := clone_ok hc hrc
              obtain ⟨rb, hrb, h⟩ := bind_ok h
              obtain ⟨vb, eb⟩ := clone_ok hb hrb
              obtain ⟨cb, hcb, h⟩ := bind_ok h
              obtain ⟨vcb, ecb⟩ := mul_ok vc vb hcb
              have eq := same_ok vad vcb h
              rw [eq, ead, ecb, ea, eb, ec, ed]
              simp only [decide_eq_true_eq, ha, hb, hc, hd, bnz, dnz, ne_eq, not_false_eq_true,
                true_and]
              exact (div_eq_div_iff bnz dnz).symm

/-- All three fractions have nonzero denominators, `den ≠ 0`, and `rate = num / den` iff
`check_unit_rate` returns true. -/
theorem check_unit_rate_ok {num den rate : fraction.Ratio} {ok : Bool}
    (h : proportion.check_unit_rate num den rate = .ok ok) :
    ok = true ↔ valid num ∧ valid den ∧ valid rate ∧ val den ≠ 0 ∧ val rate = val num / val den := by
  unfold proportion.check_unit_rate at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have zn : value num.bottom.val = 0 := ez1.mp rfl
    simp [valid, zn]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hn : valid num := fun zn => by simpa using ez1.mpr zn
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zd : value den.bottom.val = 0 := ez2.mp rfl
      simp [valid, zd]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hd : valid den := fun zd => by simpa using ez2.mpr zd
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zr : value rate.bottom.val = 0 := ez3.mp rfl
        simp [valid, zr]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hr : valid rate := fun zr => by simpa using ez3.mpr zr
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true] at h
          rw [Result.ok.injEq] at h
          subst h
          have zd0 : val den = 0 := (sign_of hd).1 (ez4.mp rfl)
          simp [zd0]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have dnz : val den ≠ 0 := nonzero_of_top hd (fun e => by simpa using ez4.mpr e)
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hr hrr
          obtain ⟨rd, hrd, h⟩ := bind_ok h
          obtain ⟨vd, ed⟩ := clone_ok hd hrd
          obtain ⟨p, hp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := mul_ok vr vd hp
          have eq := same_ok vp hn h
          rw [eq, ep, er, ed]
          simp only [decide_eq_true_eq, hn, hd, hr, dnz, ne_eq, not_false_eq_true, true_and]
          exact (eq_div_iff dnz).symm

/-- All three fractions have nonzero denominators, `whole ≠ 0`, and `part / whole = rate / 100`
iff `check_percent` returns true. -/
theorem check_percent_ok {part whole rate : fraction.Ratio} {ok : Bool}
    (h : proportion.check_percent part whole rate = .ok ok) :
    ok = true ↔ valid part ∧ valid whole ∧ valid rate ∧ val whole ≠ 0 ∧
      val part / val whole = val rate / 100 := by
  unfold proportion.check_percent at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have zp : value part.bottom.val = 0 := ez1.mp rfl
    simp [valid, zp]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hp : valid part := fun zp => by simpa using ez1.mpr zp
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zw : value whole.bottom.val = 0 := ez2.mp rfl
      simp [valid, zw]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hw : valid whole := fun zw => by simpa using ez2.mpr zw
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zr : value rate.bottom.val = 0 := ez3.mp rfl
        simp [valid, zr]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hr : valid rate := fun zr => by simpa using ez3.mpr zr
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true] at h
          rw [Result.ok.injEq] at h
          subst h
          have zw0 : val whole = 0 := (sign_of hw).1 (ez4.mp rfl)
          simp [zw0]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have wnz : val whole ≠ 0 := nonzero_of_top hw (fun e => by simpa using ez4.mpr e)
          obtain ⟨hundred, hh, h⟩ := bind_ok h
          obtain ⟨vh, eh⟩ := from_u128_pair_ok (by decide) hh
          have eh100 : val hundred = 100 := by
            rw [eh]
            norm_num
          obtain ⟨rp, hrp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := clone_ok hp hrp
          obtain ⟨lhs, hlhs, h⟩ := bind_ok h
          obtain ⟨vlhs, elhs⟩ := mul_ok vp vh hlhs
          obtain ⟨rw_, hrw, h⟩ := bind_ok h
          obtain ⟨vw, ew⟩ := clone_ok hw hrw
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hr hrr
          obtain ⟨rhs, hrhs, h⟩ := bind_ok h
          obtain ⟨vrhs, erhs⟩ := mul_ok vw vr hrhs
          have eq := same_ok vlhs vrhs h
          rw [eq, elhs, erhs, ep, eh100, ew, er]
          simp only [decide_eq_true_eq, hp, hw, hr, wnz, ne_eq, not_false_eq_true, true_and]
          rw [mul_comm (val whole) (val rate)]
          exact (div_eq_div_iff wnz (by norm_num)).symm

/-- All three fractions have nonzero denominators, `step > 0`, `out = k * step`, and `out` is the
half-away-from-zero rounding of `x` to a multiple of `step` iff `check_round_half_away` returns true. -/
theorem check_round_half_away_ok {x step out : fraction.Ratio} {k_neg : Bool} {k_mag : U128}
    {ok : Bool} (h : proportion.check_round_half_away x step k_neg k_mag out = .ok ok) :
    ok = true ↔ valid x ∧ valid step ∧ valid out ∧ 0 < val step ∧
      val out = (signedU128 k_neg k_mag : ℚ) * val step ∧
      (if val x < 0 then val out - val step / 2 < val x ∧ val x ≤ val out + val step / 2
       else val out - val step / 2 ≤ val x ∧ val x < val out + val step / 2) := by
  unfold proportion.check_round_half_away at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zx : value x.bottom.val = 0 := ez1.mp rfl
    simp [valid, zx]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx : valid x := fun zx => by simpa using ez1.mpr zx
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have zs : value step.bottom.val = 0 := ez2.mp rfl
      simp [valid, zs]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hs : valid step := fun zs => by simpa using ez2.mpr zs
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zo : value out.bottom.val = 0 := ez3.mp rfl
        simp [valid, zo]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ho : valid out := fun zo => by simpa using ez3.mpr zo
        obtain ⟨os, hos, h⟩ := bind_ok h
        have eos := cmp_ok hs hos
        obtain ⟨b3, hb3, h⟩ := bind_ok h
        rcases lt_trichotomy (val step) 0 with hslt | hseq | hsgt
        · simp only [hslt, ↓reduceIte] at eos
          subst eos
          rw [Result.ok.injEq] at hb3; subst hb3
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have hnot : ¬ (0 < val step) := not_lt.mpr hslt.le
          simp [hnot]
        · simp only [hseq, lt_self_iff_false, ↓reduceIte] at eos
          subst eos
          rw [Result.ok.injEq] at hb3; subst hb3
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have hnot : ¬ (0 < val step) := by rw [hseq]; exact lt_irrefl 0
          simp [hnot]
        · have hsnot : ¬ (val step < 0) := not_lt.mpr hsgt.le
          simp only [hsnot, hsgt.ne', ↓reduceIte] at eos
          subst eos
          rw [Result.ok.injEq] at hb3; subst hb3
          simp only [ite_true] at h
          obtain ⟨k0, hk0, h⟩ := bind_ok h
          obtain ⟨vk0, ek0⟩ := from_u128_pair_ok (by decide) hk0
          have ek0' : val k0 = (k_mag.val : ℚ) := by rw [ek0]; norm_num
          obtain ⟨k1, hk1, h⟩ := bind_ok h
          have ⟨vk1, ek1⟩ : valid k1 ∧ val k1 = (signedU128 k_neg k_mag : ℚ) := by
            cases k_neg with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at hk1
              subst hk1
              exact ⟨vk0, by rw [ek0']; simp [signedU128]⟩
            | true =>
              simp only [ite_true] at hk1
              obtain ⟨v1, e1⟩ := neg_ok vk0 hk1
              exact ⟨v1, by rw [e1, ek0']; simp [signedU128]⟩
          obtain ⟨r1, hr1, h⟩ := bind_ok h
          obtain ⟨vr1, er1⟩ := clone_ok hs hr1
          obtain ⟨p, hp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := mul_ok vk1 vr1 hp
          obtain ⟨b4, hb4, h⟩ := bind_ok h
          have eb4 := same_ok vp ho hb4
          rw [ep, ek1, er1] at eb4
          cases b4 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have hne : val out ≠ (signedU128 k_neg k_mag : ℚ) * val step := by
              have : (signedU128 k_neg k_mag : ℚ) * val step ≠ val out := of_decide_eq_false eb4.symm
              exact this.symm
            simp [hne]
          | true =>
            simp only [ite_true] at h
            have hout_eq : val out = (signedU128 k_neg k_mag : ℚ) * val step :=
              (of_decide_eq_true eb4.symm).symm
            obtain ⟨hd, hhd, h⟩ := bind_ok h
            obtain ⟨vhd, ehd⟩ := from_u128_pair_ok (by decide) hhd
            have ehd2 : val hd = 1 / 2 := by rw [ehd]; norm_num
            obtain ⟨half, hhalf, h⟩ := bind_ok h
            obtain ⟨vhalf, ehalf⟩ := mul_ok vr1 vhd hhalf
            have ehalf' : val half = val step / 2 := by rw [ehalf, er1, ehd2]; ring
            obtain ⟨rx, hrx, h⟩ := bind_ok h
            obtain ⟨vrx, erx⟩ := clone_ok hx hrx
            obtain ⟨ro, hro, h⟩ := bind_ok h
            obtain ⟨vro, ero⟩ := clone_ok ho hro
            obtain ⟨diff, hdiff, h⟩ := bind_ok h
            obtain ⟨vdiff, ediff⟩ := sub_ok vrx vro hdiff
            have ediff' : val diff = val x - val out := by rw [ediff, erx, ero]
            obtain ⟨rdiff, hrdiff, h⟩ := bind_ok h
            obtain ⟨vrdiff, erdiff⟩ := clone_ok vdiff hrdiff
            obtain ⟨rhalf, hrhalf, h⟩ := bind_ok h
            obtain ⟨vrhalf, erhalf⟩ := clone_ok vhalf hrhalf
            obtain ⟨lo, hlo, h⟩ := bind_ok h
            obtain ⟨vlo, elo⟩ := add_ok vrdiff vrhalf hlo
            have elo' : val lo = val x - val out + val step / 2 := by
              rw [elo, erdiff, erhalf, ediff', ehalf']
            obtain ⟨hi, hhi, h⟩ := bind_ok h
            obtain ⟨vhi, ehi⟩ := sub_ok vhalf vdiff hhi
            have ehi' : val hi = val out + val step / 2 - val x := by
              rw [ehi, ehalf', ediff']; ring
            obtain ⟨ox, hox, h⟩ := bind_ok h
            have eox := cmp_ok hx hox
            simp only [hx, hs, ho, hsgt, true_and]
            rw [show (val out = (signedU128 k_neg k_mag : ℚ) * val step) ↔ True from iff_true_intro hout_eq, true_and]
            have nonneg_case : ∀ (hge : ¬ val x < 0),
                (do
                  let o2 ← fraction.Ratio.Insts.SchoolScalarZeroDivisor.cmp_zero lo
                  let b5 ← match o2 with | Ordering.lt => Result.ok true | Ordering.eq => Result.ok false | Ordering.gt => Result.ok false
                  if b5 = true then Result.ok false
                  else do
                    let o3 ← fraction.Ratio.Insts.SchoolScalarZeroDivisor.cmp_zero hi
                    match o3 with | Ordering.lt => Result.ok false | Ordering.eq => Result.ok false | Ordering.gt => Result.ok true) =
                Result.ok ok →
                (ok = true ↔ val out - val step / 2 ≤ val x ∧ val x < val out + val step / 2) := by
              intro _ hnn
              obtain ⟨o2, ho2, hnn⟩ := bind_ok hnn
              have eo2 := cmp_ok vlo ho2
              obtain ⟨b5, hb5, hnn⟩ := bind_ok hnn
              rcases lt_trichotomy (val lo) 0 with hlol | hloe | hlog
              · simp only [hlol, ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [ite_true, Result.ok.injEq] at hnn; subst hnn
                have : ¬ (val out - val step / 2 ≤ val x) := by linarith
                simp [this]
              · simp only [hloe, lt_self_iff_false, ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [Bool.false_eq_true, ite_false] at hnn
                obtain ⟨o3, ho3, hnn⟩ := bind_ok hnn
                have eo3 := cmp_ok vhi ho3
                rcases lt_trichotomy (val hi) 0 with hhil | hhie | hhig
                · simp only [hhil, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have : ¬ (val x < val out + val step / 2) := by linarith
                  simp [this]
                · simp only [hhie, lt_self_iff_false, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have : ¬ (val x < val out + val step / 2) := by linarith
                  simp [this]
                · have hnot' : ¬ (val hi < 0) := not_lt.mpr hhig.le
                  simp only [hnot', hhig.ne', ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have h1 : val out - val step / 2 ≤ val x := by linarith
                  have h2 : val x < val out + val step / 2 := by linarith
                  simp [h1, h2]
              · have hnot : ¬ (val lo < 0) := not_lt.mpr hlog.le
                simp only [hnot, hlog.ne', ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [Bool.false_eq_true, ite_false] at hnn
                obtain ⟨o3, ho3, hnn⟩ := bind_ok hnn
                have eo3 := cmp_ok vhi ho3
                rcases lt_trichotomy (val hi) 0 with hhil | hhie | hhig
                · simp only [hhil, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have : ¬ (val x < val out + val step / 2) := by linarith
                  simp [this]
                · simp only [hhie, lt_self_iff_false, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have : ¬ (val x < val out + val step / 2) := by linarith
                  simp [this]
                · have hnot' : ¬ (val hi < 0) := not_lt.mpr hhig.le
                  simp only [hnot', hhig.ne', ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hnn; subst hnn
                  have h1 : val out - val step / 2 ≤ val x := by linarith
                  have h2 : val x < val out + val step / 2 := by linarith
                  simp [h1, h2]
            rcases lt_trichotomy (val x) 0 with hxlt | hxeq | hxgt
            · simp only [hxlt, ↓reduceIte] at eox ⊢
              subst eox
              obtain ⟨o2, ho2, h⟩ := bind_ok h
              have eo2 := cmp_ok vlo ho2
              obtain ⟨b5, hb5, h⟩ := bind_ok h
              rcases lt_trichotomy (val lo) 0 with hlol | hloe | hlog
              · simp only [hlol, ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                have : ¬ (val out - val step / 2 < val x) := by linarith
                simp [this]
              · simp only [hloe, lt_self_iff_false, ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                have : ¬ (val out - val step / 2 < val x) := by linarith
                simp [this]
              · have hnot : ¬ (val lo < 0) := not_lt.mpr hlog.le
                simp only [hnot, hlog.ne', ↓reduceIte] at eo2; subst eo2
                rw [Result.ok.injEq] at hb5; subst hb5
                simp only [ite_true] at h
                obtain ⟨o3, ho3, h⟩ := bind_ok h
                have eo3 := cmp_ok vhi ho3
                obtain ⟨b6, hb6, h⟩ := bind_ok h
                rw [Result.ok.injEq] at h; subst h
                rcases lt_trichotomy (val hi) 0 with hhil | hhie | hhig
                · simp only [hhil, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hb6; subst hb6
                  have : ¬ (val x ≤ val out + val step / 2) := by linarith
                  simp [this]
                · simp only [hhie, lt_self_iff_false, ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hb6; subst hb6
                  have h1 : val out - val step / 2 < val x := by linarith
                  have h2 : val x ≤ val out + val step / 2 := by linarith
                  simp [h1, h2]
                · have hnot' : ¬ (val hi < 0) := not_lt.mpr hhig.le
                  simp only [hnot', hhig.ne', ↓reduceIte] at eo3; subst eo3
                  rw [Result.ok.injEq] at hb6; subst hb6
                  have h1 : val out - val step / 2 < val x := by linarith
                  have h2 : val x ≤ val out + val step / 2 := by linarith
                  simp [h1, h2]
            · simp only [hxeq, lt_self_iff_false, ↓reduceIte] at eox ⊢
              subst eox
              simpa [hxeq] using nonneg_case (by linarith) h
            · have hxnot : ¬ (val x < 0) := not_lt.mpr hxgt.le
              simp only [hxnot, hxgt.ne', ↓reduceIte] at eox
              simp only [hxnot, ↓reduceIte]
              subst eox
              exact nonneg_case hxnot h

#print axioms check_proportion_ok
#print axioms check_unit_rate_ok
#print axioms check_percent_ok
#print axioms check_round_half_away_ok
end TeacherKit.Proportion

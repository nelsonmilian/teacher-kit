import Arithmetic

/-! Exactness of the kit's standalone complex number arithmetic checkers (`school/complex.rs`). -/

namespace TeacherKit.Complex
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

/-- Complex addition certificate: all six fractions are valid and
`(out_re, out_im) = (a_re + b_re, a_im + b_im)` iff `check_complex_add` returns true. -/
theorem check_complex_add_ok {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_add a_re a_im b_re b_im out_re out_im = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
      val out_re = val a_re + val b_re ∧ val out_im = val a_im + val b_im := by
  unfold complex.check_complex_add at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zb : value b_re.bottom.val = 0 := ez3.mp rfl
        simp [valid, zb]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hb_re : valid b_re := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zb : value b_im.bottom.val = 0 := ez4.mp rfl
          simp [valid, zb]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hb_im : valid b_im := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zo : value out_re.bottom.val = 0 := ez5.mp rfl
            simp [valid, zo]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout_re : valid out_re := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h
              subst h
              have zo : value out_im.bottom.val = 0 := ez6.mp rfl
              simp [valid, zo]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hout_im : valid out_im := fun z => by simpa using ez6.mpr z
              obtain ⟨r1, hr1, h⟩ := bind_ok h
              obtain ⟨va_re, ea_re⟩ := clone_ok ha_re hr1
              obtain ⟨r2, hr2, h⟩ := bind_ok h
              obtain ⟨vb_re, eb_re⟩ := clone_ok hb_re hr2
              obtain ⟨s1, hs1, h⟩ := bind_ok h
              obtain ⟨vs1, es1⟩ := add_ok va_re vb_re hs1
              obtain ⟨b1, hb1, h⟩ := bind_ok h
              have eq1 := same_ok vs1 hout_re hb1
              rw [es1, ea_re, eb_re] at eq1
              cases b1 with
              | false =>
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                subst h
                have hne : val out_re ≠ val a_re + val b_re := by
                  have : val a_re + val b_re ≠ val out_re := of_decide_eq_false eq1.symm
                  exact this.symm
                simp [hne]
              | true =>
                simp only [ite_true] at h
                have hre : val out_re = val a_re + val b_re := (of_decide_eq_true eq1.symm).symm
                obtain ⟨r3, hr3, h⟩ := bind_ok h
                obtain ⟨va_im, ea_im⟩ := clone_ok ha_im hr3
                obtain ⟨r4, hr4, h⟩ := bind_ok h
                obtain ⟨vb_im, eb_im⟩ := clone_ok hb_im hr4
                obtain ⟨s2, hs2, h⟩ := bind_ok h
                obtain ⟨vs2, es2⟩ := add_ok va_im vb_im hs2
                have eq2 := same_ok vs2 hout_im h
                rw [eq2, es2, ea_im, eb_im]
                simp only [decide_eq_true_eq, ha_re, ha_im, hb_re, hb_im, hout_re, hout_im,
                  hre, true_and]
                exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

/-- Complex subtraction certificate: all six fractions are valid and
`(out_re, out_im) = (a_re - b_re, a_im - b_im)` iff `check_complex_sub` returns true. -/
theorem check_complex_sub_ok {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_sub a_re a_im b_re b_im out_re out_im = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
      val out_re = val a_re - val b_re ∧ val out_im = val a_im - val b_im := by
  unfold complex.check_complex_sub at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zb : value b_re.bottom.val = 0 := ez3.mp rfl
        simp [valid, zb]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hb_re : valid b_re := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zb : value b_im.bottom.val = 0 := ez4.mp rfl
          simp [valid, zb]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hb_im : valid b_im := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zo : value out_re.bottom.val = 0 := ez5.mp rfl
            simp [valid, zo]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout_re : valid out_re := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h
              subst h
              have zo : value out_im.bottom.val = 0 := ez6.mp rfl
              simp [valid, zo]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hout_im : valid out_im := fun z => by simpa using ez6.mpr z
              obtain ⟨r1, hr1, h⟩ := bind_ok h
              obtain ⟨va_re, ea_re⟩ := clone_ok ha_re hr1
              obtain ⟨r2, hr2, h⟩ := bind_ok h
              obtain ⟨vb_re, eb_re⟩ := clone_ok hb_re hr2
              obtain ⟨d1, hd1, h⟩ := bind_ok h
              obtain ⟨vd1, ed1⟩ := sub_ok va_re vb_re hd1
              obtain ⟨b1, hb1, h⟩ := bind_ok h
              have eq1 := same_ok vd1 hout_re hb1
              rw [ed1, ea_re, eb_re] at eq1
              cases b1 with
              | false =>
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                subst h
                have hne : val out_re ≠ val a_re - val b_re := by
                  have : val a_re - val b_re ≠ val out_re := of_decide_eq_false eq1.symm
                  exact this.symm
                simp [hne]
              | true =>
                simp only [ite_true] at h
                have hre : val out_re = val a_re - val b_re := (of_decide_eq_true eq1.symm).symm
                obtain ⟨r3, hr3, h⟩ := bind_ok h
                obtain ⟨va_im, ea_im⟩ := clone_ok ha_im hr3
                obtain ⟨r4, hr4, h⟩ := bind_ok h
                obtain ⟨vb_im, eb_im⟩ := clone_ok hb_im hr4
                obtain ⟨d2, hd2, h⟩ := bind_ok h
                obtain ⟨vd2, ed2⟩ := sub_ok va_im vb_im hd2
                have eq2 := same_ok vd2 hout_im h
                rw [eq2, ed2, ea_im, eb_im]
                simp only [decide_eq_true_eq, ha_re, ha_im, hb_re, hb_im, hout_re, hout_im,
                  hre, true_and]
                exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

/-- Complex multiplication certificate: all six fractions are valid,
`out_re = a_re * b_re - a_im * b_im`, and `out_im = a_re * b_im + a_im * b_re` iff
`check_complex_mul` returns true. -/
theorem check_complex_mul_ok {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_mul a_re a_im b_re b_im out_re out_im = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
      val out_re = val a_re * val b_re - val a_im * val b_im ∧
      val out_im = val a_re * val b_im + val a_im * val b_re := by
  unfold complex.check_complex_mul at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zb : value b_re.bottom.val = 0 := ez3.mp rfl
        simp [valid, zb]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hb_re : valid b_re := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zb : value b_im.bottom.val = 0 := ez4.mp rfl
          simp [valid, zb]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hb_im : valid b_im := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zo : value out_re.bottom.val = 0 := ez5.mp rfl
            simp [valid, zo]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout_re : valid out_re := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h
              subst h
              have zo : value out_im.bottom.val = 0 := ez6.mp rfl
              simp [valid, zo]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hout_im : valid out_im := fun z => by simpa using ez6.mpr z
              obtain ⟨r1, hr1, h⟩ := bind_ok h
              obtain ⟨va_re1, ea_re1⟩ := clone_ok ha_re hr1
              obtain ⟨r2, hr2, h⟩ := bind_ok h
              obtain ⟨vb_re1, eb_re1⟩ := clone_ok hb_re hr2
              obtain ⟨p1, hp1, h⟩ := bind_ok h
              obtain ⟨vp1, ep1⟩ := mul_ok va_re1 vb_re1 hp1
              obtain ⟨r3, hr3, h⟩ := bind_ok h
              obtain ⟨va_im1, ea_im1⟩ := clone_ok ha_im hr3
              obtain ⟨r4, hr4, h⟩ := bind_ok h
              obtain ⟨vb_im1, eb_im1⟩ := clone_ok hb_im hr4
              obtain ⟨p2, hp2, h⟩ := bind_ok h
              obtain ⟨vp2, ep2⟩ := mul_ok va_im1 vb_im1 hp2
              obtain ⟨d1, hd1, h⟩ := bind_ok h
              obtain ⟨vd1, ed1⟩ := sub_ok vp1 vp2 hd1
              obtain ⟨b1, hb1, h⟩ := bind_ok h
              have eq1 := same_ok vd1 hout_re hb1
              rw [ed1, ep1, ep2, ea_re1, eb_re1, ea_im1, eb_im1] at eq1
              cases b1 with
              | false =>
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                subst h
                have hne : val out_re ≠ val a_re * val b_re - val a_im * val b_im := by
                  have : val a_re * val b_re - val a_im * val b_im ≠ val out_re :=
                    of_decide_eq_false eq1.symm
                  exact this.symm
                simp [hne]
              | true =>
                simp only [ite_true] at h
                have hre : val out_re = val a_re * val b_re - val a_im * val b_im :=
                  (of_decide_eq_true eq1.symm).symm
                obtain ⟨p3, hp3, h⟩ := bind_ok h
                obtain ⟨vp3, ep3⟩ := mul_ok va_re1 vb_im1 hp3
                obtain ⟨p4, hp4, h⟩ := bind_ok h
                obtain ⟨vp4, ep4⟩ := mul_ok va_im1 vb_re1 hp4
                obtain ⟨s2, hs2, h⟩ := bind_ok h
                obtain ⟨vs2, es2⟩ := add_ok vp3 vp4 hs2
                have eq2 := same_ok vs2 hout_im h
                rw [eq2, es2, ep3, ep4, ea_re1, eb_im1, ea_im1, eb_re1]
                simp only [decide_eq_true_eq, ha_re, ha_im, hb_re, hb_im, hout_re, hout_im,
                  hre, true_and]
                exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

/-- Complex division certificate: all six fractions are valid, `b ≠ 0`, and
`out * b = a` iff `check_complex_div` returns true. -/
theorem check_complex_div_ok {a_re a_im b_re b_im out_re out_im : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_div a_re a_im b_re b_im out_re out_im = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid b_re ∧ valid b_im ∧ valid out_re ∧ valid out_im ∧
      (val b_re ≠ 0 ∨ val b_im ≠ 0) ∧
      val out_re * val b_re - val out_im * val b_im = val a_re ∧
      val out_re * val b_im + val out_im * val b_re = val a_im := by
  unfold complex.check_complex_div at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zb : value b_re.bottom.val = 0 := ez3.mp rfl
        simp [valid, zb]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hb_re : valid b_re := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zb : value b_im.bottom.val = 0 := ez4.mp rfl
          simp [valid, zb]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hb_im : valid b_im := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zo : value out_re.bottom.val = 0 := ez5.mp rfl
            simp [valid, zo]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout_re : valid out_re := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h
              subst h
              have zo : value out_im.bottom.val = 0 := ez6.mp rfl
              simp [valid, zo]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hout_im : valid out_im := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true =>
                simp only [ite_true] at h
                have zbre0 : val b_re = 0 := (sign_of hb_re).1 (ez7.mp rfl)
                obtain ⟨z8, hz8, h⟩ := bind_ok h
                have ez8 := is_zero_ok hz8
                simp only [deref_val] at ez8
                cases z8 with
                | true =>
                  simp only [ite_true, Result.ok.injEq] at h
                  subst h
                  have zbim0 : val b_im = 0 := (sign_of hb_im).1 (ez8.mp rfl)
                  simp [zbre0, zbim0]
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hbim_nz : val b_im ≠ 0 :=
                    nonzero_of_top hb_im (fun e => by simpa using ez8.mpr e)
                  have hmul := check_complex_mul_ok h
                  rw [hmul]
                  simp only [ha_re, ha_im, hb_re, hb_im, hout_re, hout_im, hbim_nz, ne_eq,
                    not_false_eq_true, or_true, true_and]
                  exact ⟨fun ⟨h1, h2⟩ => ⟨h1.symm, h2.symm⟩, fun ⟨h1, h2⟩ => ⟨h1.symm, h2.symm⟩⟩
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hbre_nz : val b_re ≠ 0 :=
                  nonzero_of_top hb_re (fun e => by simpa using ez7.mpr e)
                have hmul := check_complex_mul_ok h
                rw [hmul]
                simp only [ha_re, ha_im, hb_re, hb_im, hout_re, hout_im, hbre_nz, ne_eq,
                  not_false_eq_true, true_or, true_and]
                exact ⟨fun ⟨h1, h2⟩ => ⟨h1.symm, h2.symm⟩, fun ⟨h1, h2⟩ => ⟨h1.symm, h2.symm⟩⟩

/-- Complex conjugate certificate: all four fractions are valid and
`(out_re, out_im) = (a_re, -a_im)` iff `check_complex_conj` returns true. -/
theorem check_complex_conj_ok {a_re a_im out_re out_im : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_conj a_re a_im out_re out_im = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid out_re ∧ valid out_im ∧
      val out_re = val a_re ∧ val out_im = -val a_im := by
  unfold complex.check_complex_conj at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zo : value out_re.bottom.val = 0 := ez3.mp rfl
        simp [valid, zo]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hout_re : valid out_re := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zo : value out_im.bottom.val = 0 := ez4.mp rfl
          simp [valid, zo]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hout_im : valid out_im := fun z => by simpa using ez4.mpr z
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          have eq1 := same_ok hout_re ha_re hb1
          cases b1 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have hne : val out_re ≠ val a_re := of_decide_eq_false eq1.symm
            simp [hne]
          | true =>
            simp only [ite_true] at h
            have hre : val out_re = val a_re := of_decide_eq_true eq1.symm
            obtain ⟨r1, hr1, h⟩ := bind_ok h
            obtain ⟨va_im, ea_im⟩ := clone_ok ha_im hr1
            obtain ⟨n1, hn1, h⟩ := bind_ok h
            obtain ⟨vn1, en1⟩ := neg_ok va_im hn1
            have eq2 := same_ok vn1 hout_im h
            rw [eq2, en1, ea_im]
            simp only [decide_eq_true_eq, ha_re, ha_im, hout_re, hout_im, hre, true_and]
            exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

/-- Complex squared-norm certificate: all three fractions are valid and
`out = a_re^2 + a_im^2` iff `check_complex_norm_sq` returns true. -/
theorem check_complex_norm_sq_ok {a_re a_im out : fraction.Ratio} {ok : Bool}
    (h : complex.check_complex_norm_sq a_re a_im out = .ok ok) :
    ok = true ↔ valid a_re ∧ valid a_im ∧ valid out ∧
      val out = val a_re * val a_re + val a_im * val a_im := by
  unfold complex.check_complex_norm_sq at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value a_re.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha_re : valid a_re := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value a_im.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha_im : valid a_im := fun z => by simpa using ez2.mpr z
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
        have hout : valid out := fun z => by simpa using ez3.mpr z
        obtain ⟨r1, hr1, h⟩ := bind_ok h
        obtain ⟨va_re1, ea_re1⟩ := clone_ok ha_re hr1
        obtain ⟨p1, hp1, h⟩ := bind_ok h
        obtain ⟨vp1, ep1⟩ := mul_ok va_re1 va_re1 hp1
        obtain ⟨r3, hr3, h⟩ := bind_ok h
        obtain ⟨va_im1, ea_im1⟩ := clone_ok ha_im hr3
        obtain ⟨p2, hp2, h⟩ := bind_ok h
        obtain ⟨vp2, ep2⟩ := mul_ok va_im1 va_im1 hp2
        obtain ⟨s, hs, h⟩ := bind_ok h
        obtain ⟨vs, es⟩ := add_ok vp1 vp2 hs
        have eq := same_ok vs hout h
        rw [eq, es, ep1, ep2, ea_re1, ea_im1]
        simp only [decide_eq_true_eq, ha_re, ha_im, hout, true_and]
        exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

#print axioms check_complex_add_ok
#print axioms check_complex_sub_ok
#print axioms check_complex_mul_ok
#print axioms check_complex_div_ok
#print axioms check_complex_conj_ok
#print axioms check_complex_norm_sq_ok
end TeacherKit.Complex

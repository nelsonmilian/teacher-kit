import Order

/-! Exactness of the kit's standalone line, half-plane, coordinate-plane, and angle checkers
(`school/geometry.rs`). -/

namespace TeacherKit.Geometry
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic
  TeacherKit.Order

/-- Nonzero-denominator guard helper when the checker returns `true`. -/
private theorem valid_of_is_zero_false {r : fraction.Ratio} {b : Bool}
    (hb : fraction.is_zero r.bottom.deref = .ok b) (hbf : b = false) : valid r := by
  have ez := is_zero_ok hb
  simp only [deref_val] at ez
  subst hbf
  exact fun zr => by simpa using ez.mpr zr

/-- Slope certificate: all five fractions are valid, `x1 ≠ x2`, and `y2 - y1 = slope * (x2 - x1)`. -/
theorem check_slope_ok {x1 y1 x2 y2 slope : fraction.Ratio} {ok : Bool}
    (h : geometry.check_slope x1 y1 x2 y2 slope = .ok ok) :
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid slope ∧
      val x1 ≠ val x2 ∧ val y2 - val y1 = val slope * (val x2 - val x1) := by
  intro hok
  subst hok
  unfold geometry.check_slope at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := valid_of_is_zero_false hz1 rfl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := valid_of_is_zero_false hz2 rfl
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := valid_of_is_zero_false hz3 rfl
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := valid_of_is_zero_false hz4 rfl
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hsl : valid slope := valid_of_is_zero_false hz5 rfl
            obtain ⟨beq, hbeq, h⟩ := bind_ok h
            have eeq := same_ok hx1 hx2 hbeq
            cases beq with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hne : val x1 ≠ val x2 := of_decide_eq_false eeq.symm
              obtain ⟨ry2, hry2, h⟩ := bind_ok h
              obtain ⟨vy2, ey2⟩ := clone_ok hy2 hry2
              obtain ⟨ry1, hry1, h⟩ := bind_ok h
              obtain ⟨vy1, ey1⟩ := clone_ok hy1 hry1
              obtain ⟨dy, hdy, h⟩ := bind_ok h
              obtain ⟨vdy, edy⟩ := sub_ok vy2 vy1 hdy
              obtain ⟨rx2, hrx2, h⟩ := bind_ok h
              obtain ⟨vx2, ex2⟩ := clone_ok hx2 hrx2
              obtain ⟨rx1, hrx1, h⟩ := bind_ok h
              obtain ⟨vx1, ex1⟩ := clone_ok hx1 hrx1
              obtain ⟨dx, hdx, h⟩ := bind_ok h
              obtain ⟨vdx, edx⟩ := sub_ok vx2 vx1 hdx
              obtain ⟨rsl, hrsl, h⟩ := bind_ok h
              obtain ⟨vsl, esl⟩ := clone_ok hsl hrsl
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vsl vdx hrhs
              have eq := same_ok vdy vrhs h
              have heq : val dy = val rhs := of_decide_eq_true eq.symm
              rw [edy, ey2, ey1, erhs, esl, edx, ex2, ex1] at heq
              exact ⟨hx1, hy1, hx2, hy2, hsl, hne, heq⟩

/-- Line incidence certificate: all five fractions are valid and `a*x + b*y = c` iff
`check_point_on_line` returns true. -/
theorem check_point_on_line_ok {a b c x y : fraction.Ratio} {ok : Bool}
    (h : geometry.check_point_on_line a b c x y = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid x ∧ valid y ∧
      val a * val x + val b * val y = val c := by
  unfold geometry.check_point_on_line at h
  simp only at h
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
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zx : value x.bottom.val = 0 := ez4.mp rfl
          simp [valid, zx]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hx : valid x := fun zx => by simpa using ez4.mpr zx
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zy : value y.bottom.val = 0 := ez5.mp rfl
            simp [valid, zy]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hy : valid y := fun zy => by simpa using ez5.mpr zy
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨va, ea⟩ := clone_ok ha hra
            obtain ⟨rx, hrx, h⟩ := bind_ok h
            obtain ⟨vx, ex⟩ := clone_ok hx hrx
            obtain ⟨ax, hax, h⟩ := bind_ok h
            obtain ⟨vax, eax⟩ := mul_ok va vx hax
            obtain ⟨rb, hrb, h⟩ := bind_ok h
            obtain ⟨vb, eb⟩ := clone_ok hb hrb
            obtain ⟨ry, hry, h⟩ := bind_ok h
            obtain ⟨vy, ey⟩ := clone_ok hy hry
            obtain ⟨by_, hby, h⟩ := bind_ok h
            obtain ⟨vby, eby⟩ := mul_ok vb vy hby
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := add_ok vax vby hlhs
            have eq := same_ok vlhs hc h
            rw [eq, elhs, eax, eby, ea, ex, eb, ey]
            simp [ha, hb, hc, hx, hy]

/-- Line relation certificate: `m1`, `m2` are valid and either `m1 = m2` (`Parallel`) or
`m1 * m2 = -1` (`Perpendicular`) iff `check_line_rel` returns true. -/
theorem check_line_rel_ok {rel : geometry.LineRel} {m1 m2 : fraction.Ratio} {ok : Bool}
    (h : geometry.check_line_rel rel m1 m2 = .ok ok) :
    ok = true ↔ valid m1 ∧ valid m2 ∧
      match rel with
      | .Parallel => val m1 = val m2
      | .Perpendicular => val m1 * val m2 = -1 := by
  unfold geometry.check_line_rel at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zm1 : value m1.bottom.val = 0 := ez1.mp rfl
    simp [valid, zm1]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hm1 : valid m1 := fun zm1 => by simpa using ez1.mpr zm1
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have zm2 : value m2.bottom.val = 0 := ez2.mp rfl
      simp [valid, zm2]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hm2 : valid m2 := fun zm2 => by simpa using ez2.mpr zm2
      cases rel with
      | Parallel =>
        dsimp only at h ⊢
        have eq := same_ok hm1 hm2 h
        rw [eq]
        simp [hm1, hm2]
      | Perpendicular =>
        dsimp only at h ⊢
        obtain ⟨rm1, hrm1, h⟩ := bind_ok h
        obtain ⟨vm1, em1⟩ := clone_ok hm1 hrm1
        obtain ⟨rm2, hrm2, h⟩ := bind_ok h
        obtain ⟨vm2, em2⟩ := clone_ok hm2 hrm2
        obtain ⟨prod, hprod, h⟩ := bind_ok h
        obtain ⟨vprod, eprod⟩ := mul_ok vm1 vm2 hprod
        obtain ⟨one, hone, h⟩ := bind_ok h
        obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide) hone
        obtain ⟨mone, hmone, h⟩ := bind_ok h
        obtain ⟨vmone, emone⟩ := neg_ok vone hmone
        have eq := same_ok vprod vmone h
        have emone' : val mone = -1 := by rw [emone, eone]; norm_num
        rw [eq, eprod, em1, em2, emone']
        simp [hm1, hm2]

/-- Half-plane certificate: all five fractions are valid and `cmpHolds op (a*x + b*y) c` iff
`check_halfplane` returns true. -/
theorem check_halfplane_ok {a b c : fraction.Ratio} {op : order.CmpOp} {x y : fraction.Ratio}
    {ok : Bool} (h : geometry.check_halfplane a b c op x y = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid x ∧ valid y ∧
      cmpHolds op (val a * val x + val b * val y) (val c) := by
  unfold geometry.check_halfplane at h
  simp only at h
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
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zx : value x.bottom.val = 0 := ez4.mp rfl
          simp [valid, zx]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hx : valid x := fun zx => by simpa using ez4.mpr zx
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zy : value y.bottom.val = 0 := ez5.mp rfl
            simp [valid, zy]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hy : valid y := fun zy => by simpa using ez5.mpr zy
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨va, ea⟩ := clone_ok ha hra
            obtain ⟨rx, hrx, h⟩ := bind_ok h
            obtain ⟨vx, ex⟩ := clone_ok hx hrx
            obtain ⟨ax, hax, h⟩ := bind_ok h
            obtain ⟨vax, eax⟩ := mul_ok va vx hax
            obtain ⟨rb, hrb, h⟩ := bind_ok h
            obtain ⟨vb, eb⟩ := clone_ok hb hrb
            obtain ⟨ry, hry, h⟩ := bind_ok h
            obtain ⟨vy, ey⟩ := clone_ok hy hry
            obtain ⟨by_, hby, h⟩ := bind_ok h
            obtain ⟨vby, eby⟩ := mul_ok vb vy hby
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := add_ok vax vby hlhs
            have hord := check_order_ok h
            rw [elhs, eax, eby, ea, ex, eb, ey] at hord
            rw [hord]
            simp [ha, hb, hc, hx, hy, vlhs]

/-- Midpoint certificate: all six fractions are valid, `2*mx = x1 + x2`, and `2*my = y1 + y2`. -/
theorem check_midpoint_ok {x1 y1 x2 y2 mx my : fraction.Ratio} {ok : Bool}
    (h : geometry.check_midpoint x1 y1 x2 y2 mx my = .ok ok) :
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid mx ∧ valid my ∧
      2 * val mx = val x1 + val x2 ∧ 2 * val my = val y1 + val y2 := by
  intro hok
  subst hok
  unfold geometry.check_midpoint at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := valid_of_is_zero_false hz1 rfl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := valid_of_is_zero_false hz2 rfl
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := valid_of_is_zero_false hz3 rfl
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := valid_of_is_zero_false hz4 rfl
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hmx : valid mx := valid_of_is_zero_false hz5 rfl
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            cases z6 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hmy : valid my := valid_of_is_zero_false hz6 rfl
              obtain ⟨two, htwo, h⟩ := bind_ok h
              obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
              have etwo2 : val two = 2 := by rw [etwo]; norm_num
              obtain ⟨rtwo, hrtwo, h⟩ := bind_ok h
              obtain ⟨vtwo', etwo'⟩ := clone_ok vtwo hrtwo
              obtain ⟨rmx, hrmx, h⟩ := bind_ok h
              obtain ⟨vmx, emx⟩ := clone_ok hmx hrmx
              obtain ⟨tmx, htmx, h⟩ := bind_ok h
              obtain ⟨vtmx, etmx⟩ := mul_ok vtwo' vmx htmx
              obtain ⟨rmy, hrmy, h⟩ := bind_ok h
              obtain ⟨vmy, emy⟩ := clone_ok hmy hrmy
              obtain ⟨tmy, htmy, h⟩ := bind_ok h
              obtain ⟨vtmy, etmy⟩ := mul_ok vtwo vmy htmy
              obtain ⟨rx1, hrx1, h⟩ := bind_ok h
              obtain ⟨vx1, ex1⟩ := clone_ok hx1 hrx1
              obtain ⟨rx2, hrx2, h⟩ := bind_ok h
              obtain ⟨vx2, ex2⟩ := clone_ok hx2 hrx2
              obtain ⟨sx, hsx, h⟩ := bind_ok h
              obtain ⟨vsx, esx⟩ := add_ok vx1 vx2 hsx
              obtain ⟨ry1, hry1, h⟩ := bind_ok h
              obtain ⟨vy1, ey1⟩ := clone_ok hy1 hry1
              obtain ⟨ry2, hry2, h⟩ := bind_ok h
              obtain ⟨vy2, ey2⟩ := clone_ok hy2 hry2
              obtain ⟨sy, hsy, h⟩ := bind_ok h
              obtain ⟨vsy, esy⟩ := add_ok vy1 vy2 hsy
              obtain ⟨bx, hbx, h⟩ := bind_ok h
              cases bx with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have eqx := same_ok vtmx vsx hbx
                have eqy := same_ok vtmy vsy h
                have hx_eq : val tmx = val sx := of_decide_eq_true eqx.symm
                have hy_eq : val tmy = val sy := of_decide_eq_true eqy.symm
                rw [etmx, etwo', etwo2, emx, esx, ex1, ex2] at hx_eq
                rw [etmy, etwo2, emy, esy, ey1, ey2] at hy_eq
                exact ⟨hx1, hy1, hx2, hy2, hmx, hmy, hx_eq, hy_eq⟩

/-- Squared Euclidean distance certificate: all five fractions are valid and
`dist_sq = (x2 - x1)^2 + (y2 - y1)^2` iff `check_dist_sq` returns true. -/
theorem check_dist_sq_ok {x1 y1 x2 y2 dist_sq : fraction.Ratio} {ok : Bool}
    (h : geometry.check_dist_sq x1 y1 x2 y2 dist_sq = .ok ok) :
    ok = true ↔ valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid dist_sq ∧
      val dist_sq = (val x2 - val x1) * (val x2 - val x1) + (val y2 - val y1) * (val y2 - val y1) := by
  unfold geometry.check_dist_sq at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zx1 : value x1.bottom.val = 0 := ez1.mp rfl
    simp [valid, zx1]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := fun zx1 => by simpa using ez1.mpr zx1
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have zy1 : value y1.bottom.val = 0 := ez2.mp rfl
      simp [valid, zy1]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := fun zy1 => by simpa using ez2.mpr zy1
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zx2 : value x2.bottom.val = 0 := ez3.mp rfl
        simp [valid, zx2]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := fun zx2 => by simpa using ez3.mpr zx2
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zy2 : value y2.bottom.val = 0 := ez4.mp rfl
          simp [valid, zy2]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := fun zy2 => by simpa using ez4.mpr zy2
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zd : value dist_sq.bottom.val = 0 := ez5.mp rfl
            simp [valid, zd]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hdist : valid dist_sq := fun zd => by simpa using ez5.mpr zd
            obtain ⟨rx2, hrx2, h⟩ := bind_ok h
            obtain ⟨vx2, ex2⟩ := clone_ok hx2 hrx2
            obtain ⟨rx1, hrx1, h⟩ := bind_ok h
            obtain ⟨vx1, ex1⟩ := clone_ok hx1 hrx1
            obtain ⟨dx, hdx, h⟩ := bind_ok h
            obtain ⟨vdx, edx⟩ := sub_ok vx2 vx1 hdx
            obtain ⟨ry2, hry2, h⟩ := bind_ok h
            obtain ⟨vy2, ey2⟩ := clone_ok hy2 hry2
            obtain ⟨ry1, hry1, h⟩ := bind_ok h
            obtain ⟨vy1, ey1⟩ := clone_ok hy1 hry1
            obtain ⟨dy, hdy, h⟩ := bind_ok h
            obtain ⟨vdy, edy⟩ := sub_ok vy2 vy1 hdy
            obtain ⟨rdx, hrdx, h⟩ := bind_ok h
            obtain ⟨vdx', edx'⟩ := clone_ok vdx hrdx
            obtain ⟨dx2, hdx2, h⟩ := bind_ok h
            obtain ⟨vdx2, edx2⟩ := mul_ok vdx' vdx hdx2
            obtain ⟨rdy, hrdy, h⟩ := bind_ok h
            obtain ⟨vdy', edy'⟩ := clone_ok vdy hrdy
            obtain ⟨dy2, hdy2, h⟩ := bind_ok h
            obtain ⟨vdy2, edy2⟩ := mul_ok vdy' vdy hdy2
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := add_ok vdx2 vdy2 hlhs
            have eq := same_ok vlhs hdist h
            rw [eq, elhs, edx2, edy2, edx', edy', edx, edy, ex2, ex1, ey2, ey1]
            simp [hx1, hy1, hx2, hy2, hdist, eq_comm]

/-- Section-point certificate: all eight fractions are valid, `p > 0`, `q > 0`,
`(p + q)*px = q*x1 + p*x2`, and `(p + q)*py = q*y1 + p*y2`. -/
theorem check_section_point_ok {x1 y1 x2 y2 p q px py : fraction.Ratio} {ok : Bool}
    (h : geometry.check_section_point x1 y1 x2 y2 p q px py = .ok ok) :
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid p ∧ valid q ∧ valid px ∧ valid py ∧
      0 < val p ∧ 0 < val q ∧
      (val p + val q) * val px = val q * val x1 + val p * val x2 ∧
      (val p + val q) * val py = val q * val y1 + val p * val y2 := by
  intro hok
  subst hok
  unfold geometry.check_section_point at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := valid_of_is_zero_false hz1 rfl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := valid_of_is_zero_false hz2 rfl
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := valid_of_is_zero_false hz3 rfl
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := valid_of_is_zero_false hz4 rfl
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hp : valid p := valid_of_is_zero_false hz5 rfl
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            cases z6 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hq : valid q := valid_of_is_zero_false hz6 rfl
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              cases z7 with
              | true => simp at h
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hpx : valid px := valid_of_is_zero_false hz7 rfl
                obtain ⟨z8, hz8, h⟩ := bind_ok h
                cases z8 with
                | true => simp at h
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hpy : valid py := valid_of_is_zero_false hz8 rfl
                  obtain ⟨op, hop, h⟩ := bind_ok h
                  have eop := cmp_ok hp hop
                  obtain ⟨bp, hbp, h⟩ := bind_ok h
                  rcases lt_trichotomy (val p) 0 with hplt | hpeq | hpgt
                  · simp only [hplt, ↓reduceIte] at eop; subst eop
                    rw [Result.ok.injEq] at hbp; subst hbp
                    simp at h
                  · simp only [hpeq, lt_self_iff_false, ↓reduceIte] at eop; subst eop
                    rw [Result.ok.injEq] at hbp; subst hbp
                    simp at h
                  · have hpnot : ¬ (val p < 0) := not_lt.mpr hpgt.le
                    simp only [hpnot, hpgt.ne', ↓reduceIte] at eop; subst eop
                    rw [Result.ok.injEq] at hbp; subst hbp
                    simp only [ite_true] at h
                    obtain ⟨oq, hoq, h⟩ := bind_ok h
                    have eoq := cmp_ok hq hoq
                    obtain ⟨bq, hbq, h⟩ := bind_ok h
                    rcases lt_trichotomy (val q) 0 with hqlt | hqeq | hqgt
                    · simp only [hqlt, ↓reduceIte] at eoq; subst eoq
                      rw [Result.ok.injEq] at hbq; subst hbq
                      simp at h
                    · simp only [hqeq, lt_self_iff_false, ↓reduceIte] at eoq; subst eoq
                      rw [Result.ok.injEq] at hbq; subst hbq
                      simp at h
                    · have hqnot : ¬ (val q < 0) := not_lt.mpr hqgt.le
                      simp only [hqnot, hqgt.ne', ↓reduceIte] at eoq; subst eoq
                      rw [Result.ok.injEq] at hbq; subst hbq
                      simp only [ite_true] at h
                      obtain ⟨rp, hrp, h⟩ := bind_ok h
                      obtain ⟨vp, ep⟩ := clone_ok hp hrp
                      obtain ⟨rq, hrq, h⟩ := bind_ok h
                      obtain ⟨vq, eq_⟩ := clone_ok hq hrq
                      obtain ⟨sum, hsum, h⟩ := bind_ok h
                      obtain ⟨vsum, esum⟩ := add_ok vp vq hsum
                      obtain ⟨rsum, hrsum, h⟩ := bind_ok h
                      obtain ⟨vsum', esum'⟩ := clone_ok vsum hrsum
                      obtain ⟨rpx, hrpx, h⟩ := bind_ok h
                      obtain ⟨vpx, epx⟩ := clone_ok hpx hrpx
                      obtain ⟨pxl, hpxl, h⟩ := bind_ok h
                      obtain ⟨vpxl, epxl⟩ := mul_ok vsum' vpx hpxl
                      obtain ⟨rx1, hrx1, h⟩ := bind_ok h
                      obtain ⟨vx1, ex1⟩ := clone_ok hx1 hrx1
                      obtain ⟨qx1, hqx1, h⟩ := bind_ok h
                      obtain ⟨vqx1, eqx1⟩ := mul_ok vq vx1 hqx1
                      obtain ⟨rx2, hrx2, h⟩ := bind_ok h
                      obtain ⟨vx2, ex2⟩ := clone_ok hx2 hrx2
                      obtain ⟨px2, hpx2, h⟩ := bind_ok h
                      obtain ⟨vpx2, epx2⟩ := mul_ok vp vx2 hpx2
                      obtain ⟨pxr, hpxr, h⟩ := bind_ok h
                      obtain ⟨vpxr, epxr⟩ := add_ok vqx1 vpx2 hpxr
                      obtain ⟨rpy, hrpy, h⟩ := bind_ok h
                      obtain ⟨vpy, epy⟩ := clone_ok hpy hrpy
                      obtain ⟨pyl, hpyl, h⟩ := bind_ok h
                      obtain ⟨vpyl, epyl⟩ := mul_ok vsum vpy hpyl
                      obtain ⟨ry1, hry1, h⟩ := bind_ok h
                      obtain ⟨vy1, ey1⟩ := clone_ok hy1 hry1
                      obtain ⟨qy1, hqy1, h⟩ := bind_ok h
                      obtain ⟨vqy1, eqy1⟩ := mul_ok vq vy1 hqy1
                      obtain ⟨ry2, hry2, h⟩ := bind_ok h
                      obtain ⟨vy2, ey2⟩ := clone_ok hy2 hry2
                      obtain ⟨py2, hpy2, h⟩ := bind_ok h
                      obtain ⟨vpy2, epy2⟩ := mul_ok vp vy2 hpy2
                      obtain ⟨pyr, hpyr, h⟩ := bind_ok h
                      obtain ⟨vpyr, epyr⟩ := add_ok vqy1 vpy2 hpyr
                      obtain ⟨bx, hbx, h⟩ := bind_ok h
                      cases bx with
                      | false => simp at h
                      | true =>
                        simp only [ite_true] at h
                        have eqx := same_ok vpxl vpxr hbx
                        have eqy := same_ok vpyl vpyr h
                        have hx_eq : val pxl = val pxr := of_decide_eq_true eqx.symm
                        have hy_eq : val pyl = val pyr := of_decide_eq_true eqy.symm
                        rw [epxl, esum', esum, epx, epxr, eqx1, epx2, ep, eq_, ex1, ex2] at hx_eq
                        rw [epyl, esum, epy, epyr, eqy1, epy2, ep, eq_, ey1, ey2] at hy_eq
                        exact ⟨hx1, hy1, hx2, hy2, hp, hq, hpx, hpy, hpgt, hqgt, hx_eq, hy_eq⟩

/-- Angle pair certificate: `alpha`, `beta` are valid, `alpha > 0`, `beta > 0`, and
`alpha + beta` equals `90` (Complementary) or `180` (Supplementary). -/
theorem check_angle_pair_ok {kind : geometry.AnglePairKind} {alpha beta : fraction.Ratio}
    {ok : Bool} (h : geometry.check_angle_pair kind alpha beta = .ok ok) :
    ok = true → valid alpha ∧ valid beta ∧ 0 < val alpha ∧ 0 < val beta ∧
      val alpha + val beta =
        match kind with
        | .Complementary => 90
        | .Supplementary => 180 := by
  intro hok
  subst hok
  unfold geometry.check_angle_pair at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid alpha := valid_of_is_zero_false hz1 rfl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid beta := valid_of_is_zero_false hz2 rfl
      obtain ⟨oa, hoa, h⟩ := bind_ok h
      have eoa := cmp_ok ha hoa
      obtain ⟨ba, hba, h⟩ := bind_ok h
      rcases lt_trichotomy (val alpha) 0 with halt | haeq | hagt
      · simp only [halt, ↓reduceIte] at eoa; subst eoa
        rw [Result.ok.injEq] at hba; subst hba
        simp at h
      · simp only [haeq, lt_self_iff_false, ↓reduceIte] at eoa; subst eoa
        rw [Result.ok.injEq] at hba; subst hba
        simp at h
      · have hanot : ¬ (val alpha < 0) := not_lt.mpr hagt.le
        simp only [hanot, hagt.ne', ↓reduceIte] at eoa; subst eoa
        rw [Result.ok.injEq] at hba; subst hba
        simp only [ite_true] at h
        obtain ⟨ob, hob, h⟩ := bind_ok h
        have eob := cmp_ok hb hob
        obtain ⟨bb, hbb, h⟩ := bind_ok h
        rcases lt_trichotomy (val beta) 0 with hblt | hbeq | hbgt
        · simp only [hblt, ↓reduceIte] at eob; subst eob
          rw [Result.ok.injEq] at hbb; subst hbb
          simp at h
        · simp only [hbeq, lt_self_iff_false, ↓reduceIte] at eob; subst eob
          rw [Result.ok.injEq] at hbb; subst hbb
          simp at h
        · have hbnot : ¬ (val beta < 0) := not_lt.mpr hbgt.le
          simp only [hbnot, hbgt.ne', ↓reduceIte] at eob; subst eob
          rw [Result.ok.injEq] at hbb; subst hbb
          simp only [ite_true] at h
          obtain ⟨ra, hra, h⟩ := bind_ok h
          obtain ⟨va, ea⟩ := clone_ok ha hra
          obtain ⟨rb, hrb, h⟩ := bind_ok h
          obtain ⟨vb, eb⟩ := clone_ok hb hrb
          obtain ⟨sum, hsum, h⟩ := bind_ok h
          obtain ⟨vsum, esum⟩ := add_ok va vb hsum
          cases kind with
          | Complementary =>
            obtain ⟨tgt, htgt, h⟩ := bind_ok h
            obtain ⟨vtgt, etgt⟩ := from_u128_pair_ok (by decide) htgt
            have eq := same_ok vsum vtgt h
            have heq : val sum = val tgt := of_decide_eq_true eq.symm
            have etgt90 : val tgt = 90 := by rw [etgt]; norm_num
            rw [esum, ea, eb, etgt90] at heq
            exact ⟨ha, hb, hagt, hbgt, heq⟩
          | Supplementary =>
            obtain ⟨tgt, htgt, h⟩ := bind_ok h
            obtain ⟨vtgt, etgt⟩ := from_u128_pair_ok (by decide) htgt
            have eq := same_ok vsum vtgt h
            have heq : val sum = val tgt := of_decide_eq_true eq.symm
            have etgt180 : val tgt = 180 := by rw [etgt]; norm_num
            rw [esum, ea, eb, etgt180] at heq
            exact ⟨ha, hb, hagt, hbgt, heq⟩

/-- Polygon interior angle sum certificate: `3 ≤ n` and `total_deg = (n - 2) * 180`. -/
theorem check_polygon_angle_sum_ok {n : U32} {total_deg : U64} {ok : Bool}
    (h : geometry.check_polygon_angle_sum n total_deg = .ok ok) :
    ok = true → 3 ≤ n.val ∧ total_deg.val = (n.val - 2) * 180 := by
  intro hok
  subst hok
  unfold geometry.check_polygon_angle_sum at h
  by_cases hlt : n < 3#u32
  · simp [hlt] at h
  · simp only [hlt, ite_false] at h
    have hn3 : 3 ≤ n.val := by scalar_tac
    obtain ⟨i, hi, h⟩ := bind_ok h
    have ei := ok_of_spec (U32.sub_spec (by scalar_tac)) hi
    have hi_val : i.val = n.val - 2 := by scalar_tac
    obtain ⟨sides, hsides, h⟩ := bind_ok h
    obtain rfl := lift_ok hsides
    have hsides_val : (UScalar.cast .U64 i).val = n.val - 2 := by
      rw [U32.cast_U64_val_eq, hi_val]
    obtain ⟨o, ho, h⟩ := bind_ok h
    obtain rfl := lift_ok ho
    have hmul_spec := U64.checked_mul_bv_spec (UScalar.cast .U64 i) 180#u64
    cases hmul : U64.checked_mul (UScalar.cast .U64 i) 180#u64 with
    | none => rw [hmul] at h; simp at h
    | some total =>
      rw [hmul, Result.ok.injEq] at h
      rw [hmul] at hmul_spec
      have heq : total = total_deg := by simpa using h
      have h180 : (180#u64).val = 180 := rfl
      refine ⟨hn3, ?_⟩
      rw [← heq, hmul_spec.2.1, hsides_val, h180]

#print axioms check_slope_ok
#print axioms check_point_on_line_ok
#print axioms check_line_rel_ok
#print axioms check_halfplane_ok
#print axioms check_midpoint_ok
#print axioms check_dist_sq_ok
#print axioms check_section_point_ok
#print axioms check_angle_pair_ok
#print axioms check_polygon_angle_sum_ok
end TeacherKit.Geometry

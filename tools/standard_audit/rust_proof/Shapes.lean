import Order

/-! Exactness of the kit's standalone polygon classification, circle, rigid-transform,
dilation, and similarity checkers (`school/shapes.rs`). -/

namespace TeacherKit.Shapes
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic TeacherKit.Order

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

private theorem pair_nonzero_ok {x y : fraction.Ratio} {b : Bool}
    (hx : valid x) (hy : valid y)
    (h : shapes.pair_nonzero x y = .ok b) :
    b = true ↔ val x ≠ 0 ∨ val y ≠ 0 := by
  unfold shapes.pair_nonzero at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    have zx : val x = 0 := (sign_of hx).1 (ez1.mp rfl)
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    rw [Result.ok.injEq] at h
    subst h
    cases z2 with
    | true =>
      have zy : val y = 0 := (sign_of hy).1 (ez2.mp rfl)
      simp [zx, zy]
    | false =>
      have hny : val y ≠ 0 := nonzero_of_top hy (fun e => by simpa using ez2.mpr e)
      simp [hny]
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    subst h
    have hnx : val x ≠ 0 := nonzero_of_top hx (fun e => by simpa using ez1.mpr e)
    simp [hnx]

/-- Specification of triangle side classification. -/
def triangleKindHolds (a b c : ℚ) : shapes.TriangleKind → Prop
  | .Equilateral => a = b ∧ b = c
  | .Isosceles => a = b ∨ b = c ∨ a = c
  | .Scalene => a ≠ b ∧ b ≠ c ∧ a ≠ c

/-- Specification of quadrilateral classification. -/
def quadKindHolds (x1 y1 x2 y2 _x3 _y3 x4 y4 : ℚ) : shapes.QuadKind → Prop
  | .Parallelogram => True
  | .Rectangle => (x2 - x1) * (x4 - x1) + (y2 - y1) * (y4 - y1) = 0
  | .Square => (x2 - x1) * (x4 - x1) + (y2 - y1) * (y4 - y1) = 0 ∧
      (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1) =
      (x4 - x1) * (x4 - x1) + (y4 - y1) * (y4 - y1)

/-- Specification of rigid coordinate transformations about the origin. -/
def rigidKindHolds (x y ox oy : ℚ) : shapes.RigidKind → Prop
  | .ReflectX => ox = x ∧ oy = -y
  | .ReflectY => ox = -x ∧ oy = y
  | .ReflectYX => ox = y ∧ oy = x
  | .Rot90 => ox = -y ∧ oy = x
  | .Rot180 => ox = -x ∧ oy = -y
  | .Rot270 => ox = y ∧ oy = -x

/-- Triangle classification certificate: all three sides are valid, strictly positive,
satisfy the strict triangle inequalities, and match `kind` iff `check_triangle_class` returns true. -/
theorem check_triangle_class_ok {a b c : fraction.Ratio} {kind : shapes.TriangleKind} {ok : Bool}
    (h : shapes.check_triangle_class a b c kind = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧
      0 < val a ∧ 0 < val b ∧ 0 < val c ∧
      val a + val b > val c ∧ val a + val c > val b ∧ val b + val c > val a ∧
      triangleKindHolds (val a) (val b) (val c) kind := by
  unfold shapes.check_triangle_class at h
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
    have ha : valid a := fun z => by simpa using ez1.mpr z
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
      have hb : valid b := fun z => by simpa using ez2.mpr z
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
        have hc : valid c := fun z => by simpa using ez3.mpr z
        obtain ⟨zero, hzero, h⟩ := bind_ok h
        obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide) hzero
        have ez0 : val zero = 0 := by rw [ezero]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        have eb1 := check_ordering_ok hb1
        cases b1 with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have hna : ¬ (0 < val a) := fun hpos => by
            have := eb1.mpr ⟨ha, vzero, by simpa [ordHolds, ez0] using hpos⟩
            cases this
          simp [hna]
        | true =>
          simp only [ite_true] at h
          have ha_pos : 0 < val a := by
            have := (eb1.mp rfl).2.2
            simpa [ordHolds, ez0] using this
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          have eb2 := check_ordering_ok hb2
          cases b2 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have hnb : ¬ (0 < val b) := fun hpos => by
              have := eb2.mpr ⟨hb, vzero, by simpa [ordHolds, ez0] using hpos⟩
              cases this
            simp [hnb]
          | true =>
            simp only [ite_true] at h
            have hb_pos : 0 < val b := by
              have := (eb2.mp rfl).2.2
              simpa [ordHolds, ez0] using this
            obtain ⟨b3, hb3, h⟩ := bind_ok h
            have eb3 := check_ordering_ok hb3
            cases b3 with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
              subst h
              have hnc : ¬ (0 < val c) := fun hpos => by
                have := eb3.mpr ⟨hc, vzero, by simpa [ordHolds, ez0] using hpos⟩
                cases this
              simp [hnc]
            | true =>
              simp only [ite_true] at h
              have hc_pos : 0 < val c := by
                have := (eb3.mp rfl).2.2
                simpa [ordHolds, ez0] using this
              obtain ⟨ra1, hra1, h⟩ := bind_ok h
              obtain ⟨va1, ea1⟩ := clone_ok ha hra1
              obtain ⟨rb1, hrb1, h⟩ := bind_ok h
              obtain ⟨vb1, eb1'⟩ := clone_ok hb hrb1
              obtain ⟨ab, hab, h⟩ := bind_ok h
              obtain ⟨vab, eab⟩ := add_ok va1 vb1 hab
              have eab' : val ab = val a + val b := by rw [eab, ea1, eb1']
              obtain ⟨b4, hb4, h⟩ := bind_ok h
              have eb4 := check_ordering_ok hb4
              cases b4 with
              | false =>
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                subst h
                have hnab : ¬ (val a + val b > val c) := fun hgt => by
                  have := eb4.mpr ⟨vab, hc, by simpa [ordHolds, eab'] using hgt⟩
                  cases this
                simp [hnab]
              | true =>
                simp only [ite_true] at h
                have hab_gt : val a + val b > val c := by
                  have := (eb4.mp rfl).2.2
                  simpa [ordHolds, eab'] using this
                obtain ⟨rc1, hrc1, h⟩ := bind_ok h
                obtain ⟨vc1, ec1⟩ := clone_ok hc hrc1
                obtain ⟨ac, hac, h⟩ := bind_ok h
                obtain ⟨vac, eac⟩ := add_ok va1 vc1 hac
                have eac' : val ac = val a + val c := by rw [eac, ea1, ec1]
                obtain ⟨b5, hb5, h⟩ := bind_ok h
                have eb5 := check_ordering_ok hb5
                cases b5 with
                | false =>
                  simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                  subst h
                  have hnac : ¬ (val a + val c > val b) := fun hgt => by
                    have := eb5.mpr ⟨vac, hb, by simpa [ordHolds, eac'] using hgt⟩
                    cases this
                  simp [hnac]
                | true =>
                  simp only [ite_true] at h
                  have hac_gt : val a + val c > val b := by
                    have := (eb5.mp rfl).2.2
                    simpa [ordHolds, eac'] using this
                  obtain ⟨bc, hbc, h⟩ := bind_ok h
                  obtain ⟨vbc, ebc⟩ := add_ok vb1 vc1 hbc
                  have ebc' : val bc = val b + val c := by rw [ebc, eb1', ec1]
                  obtain ⟨b6, hb6, h⟩ := bind_ok h
                  have eb6 := check_ordering_ok hb6
                  cases b6 with
                  | false =>
                    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                    subst h
                    have hnbc : ¬ (val b + val c > val a) := fun hgt => by
                      have := eb6.mpr ⟨vbc, ha, by simpa [ordHolds, ebc'] using hgt⟩
                      cases this
                    simp [hnbc]
                  | true =>
                    simp only [ite_true] at h
                    have hbc_gt : val b + val c > val a := by
                      have := (eb6.mp rfl).2.2
                      simpa [ordHolds, ebc'] using this
                    simp only [ha, hb, hc, ha_pos, hb_pos, hc_pos, hab_gt, hac_gt, hbc_gt, true_and]
                    cases kind with
                    | Equilateral =>
                      simp only [triangleKindHolds]
                      obtain ⟨be1, hbe1, h⟩ := bind_ok h
                      have e1 := same_ok ha hb hbe1
                      cases be1 with
                      | false =>
                        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                        subst h
                        have hne : val a ≠ val b := of_decide_eq_false e1.symm
                        simp [hne]
                      | true =>
                        simp only [ite_true] at h
                        have hab_eq : val a = val b := of_decide_eq_true e1.symm
                        have e2 := same_ok hb hc h
                        rw [e2]
                        simp [hab_eq]
                    | Isosceles =>
                      simp only [triangleKindHolds]
                      obtain ⟨be1, hbe1, h⟩ := bind_ok h
                      have e1 := same_ok ha hb hbe1
                      cases be1 with
                      | true =>
                        simp only [ite_true, Result.ok.injEq] at h
                        subst h
                        have hab_eq : val a = val b := of_decide_eq_true e1.symm
                        simp [hab_eq]
                      | false =>
                        simp only [Bool.false_eq_true, ite_false] at h
                        have hab_ne : val a ≠ val b := of_decide_eq_false e1.symm
                        obtain ⟨be2, hbe2, h⟩ := bind_ok h
                        have e2 := same_ok hb hc hbe2
                        cases be2 with
                        | true =>
                          simp only [ite_true, Result.ok.injEq] at h
                          subst h
                          have hbc_eq : val b = val c := of_decide_eq_true e2.symm
                          simp [hbc_eq]
                        | false =>
                          simp only [Bool.false_eq_true, ite_false] at h
                          have hbc_ne : val b ≠ val c := of_decide_eq_false e2.symm
                          have e3 := same_ok ha hc h
                          rw [e3]
                          simp [hab_ne, hbc_ne]
                    | Scalene =>
                      simp only [triangleKindHolds]
                      obtain ⟨be1, hbe1, h⟩ := bind_ok h
                      have e1 := same_ok ha hb hbe1
                      cases be1 with
                      | true =>
                        simp only [ite_true, Result.ok.injEq] at h
                        subst h
                        have hab_eq : val a = val b := of_decide_eq_true e1.symm
                        simp [hab_eq]
                      | false =>
                        simp only [Bool.false_eq_true, ite_false] at h
                        have hab_ne : val a ≠ val b := of_decide_eq_false e1.symm
                        obtain ⟨be2, hbe2, h⟩ := bind_ok h
                        have e2 := same_ok hb hc hbe2
                        cases be2 with
                        | true =>
                          simp only [ite_true, Result.ok.injEq] at h
                          subst h
                          have hbc_eq : val b = val c := of_decide_eq_true e2.symm
                          simp [hbc_eq]
                        | false =>
                          simp only [Bool.false_eq_true, ite_false] at h
                          have hbc_ne : val b ≠ val c := of_decide_eq_false e2.symm
                          obtain ⟨be3, hbe3, h⟩ := bind_ok h
                          have e3 := same_ok ha hc hbe3
                          rw [Result.ok.injEq] at h
                          subst h
                          rw [e3]
                          simp [hab_ne, hbc_ne]

/-- Quadrilateral classification certificate: all 8 coordinates are valid, sides `AB` and `AD`
are nonzero, `B - A = C - D`, and `kind` holds iff `check_quad_class` returns true. -/
theorem check_quad_class_ok {x1 y1 x2 y2 x3 y3 x4 y4 : fraction.Ratio}
    {kind : shapes.QuadKind} {ok : Bool}
    (h : shapes.check_quad_class x1 y1 x2 y2 x3 y3 x4 y4 kind = .ok ok) :
    ok = true ↔ valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧
      valid x3 ∧ valid y3 ∧ valid x4 ∧ valid y4 ∧
      (val x2 - val x1 ≠ 0 ∨ val y2 - val y1 ≠ 0) ∧
      (val x4 - val x1 ≠ 0 ∨ val y4 - val y1 ≠ 0) ∧
      val x2 - val x1 = val x3 - val x4 ∧
      val y2 - val y1 = val y3 - val y4 ∧
      quadKindHolds (val x1) (val y1) (val x2) (val y2) (val x3) (val y3) (val x4) (val y4) kind := by
  unfold shapes.check_quad_class at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h; subst h
            have z := ez5.mp rfl; simp [valid, z]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hx3 : valid x3 := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h; subst h
              have z := ez6.mp rfl; simp [valid, z]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hy3 : valid y3 := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true =>
                simp only [ite_true, Result.ok.injEq] at h; subst h
                have z := ez7.mp rfl; simp [valid, z]
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hx4 : valid x4 := fun z => by simpa using ez7.mpr z
                obtain ⟨z8, hz8, h⟩ := bind_ok h
                have ez8 := is_zero_ok hz8
                simp only [deref_val] at ez8
                cases z8 with
                | true =>
                  simp only [ite_true, Result.ok.injEq] at h; subst h
                  have z := ez8.mp rfl; simp [valid, z]
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hy4 : valid y4 := fun z => by simpa using ez8.mpr z
                  obtain ⟨rx2, hrx2, h⟩ := bind_ok h
                  obtain ⟨vx2, ex2⟩ := clone_ok hx2 hrx2
                  obtain ⟨rx1a, hrx1a, h⟩ := bind_ok h
                  obtain ⟨vx1a, ex1a⟩ := clone_ok hx1 hrx1a
                  obtain ⟨abx, habx, h⟩ := bind_ok h
                  obtain ⟨vabx, eabx⟩ := sub_ok vx2 vx1a habx
                  have eabx' : val abx = val x2 - val x1 := by rw [eabx, ex2, ex1a]
                  obtain ⟨ry2, hry2, h⟩ := bind_ok h
                  obtain ⟨vy2, ey2⟩ := clone_ok hy2 hry2
                  obtain ⟨ry1a, hry1a, h⟩ := bind_ok h
                  obtain ⟨vy1a, ey1a⟩ := clone_ok hy1 hry1a
                  obtain ⟨aby, haby, h⟩ := bind_ok h
                  obtain ⟨vaby, eaby⟩ := sub_ok vy2 vy1a haby
                  have eaby' : val aby = val y2 - val y1 := by rw [eaby, ey2, ey1a]
                  obtain ⟨rx4a, hrx4a, h⟩ := bind_ok h
                  obtain ⟨vx4a, ex4a⟩ := clone_ok hx4 hrx4a
                  obtain ⟨adx, hadx, h⟩ := bind_ok h
                  obtain ⟨vadx, eadx⟩ := sub_ok vx4a vx1a hadx
                  have eadx' : val adx = val x4 - val x1 := by rw [eadx, ex4a, ex1a]
                  obtain ⟨ry4a, hry4a, h⟩ := bind_ok h
                  obtain ⟨vy4a, ey4a⟩ := clone_ok hy4 hry4a
                  obtain ⟨ady, hady, h⟩ := bind_ok h
                  obtain ⟨vady, eady⟩ := sub_ok vy4a vy1a hady
                  have eady' : val ady = val y4 - val y1 := by rw [eady, ey4a, ey1a]
                  obtain ⟨bnz1, hbnz1, h⟩ := bind_ok h
                  have ebnz1 := pair_nonzero_ok vabx vaby hbnz1
                  rw [eabx', eaby'] at ebnz1
                  cases bnz1 with
                  | false =>
                    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                    subst h
                    have hnab : ¬ (val x2 - val x1 ≠ 0 ∨ val y2 - val y1 ≠ 0) :=
                      fun hne => by cases ebnz1.mpr hne
                    simp [hnab]
                  | true =>
                    simp only [ite_true] at h
                    have hab_nz : val x2 - val x1 ≠ 0 ∨ val y2 - val y1 ≠ 0 := ebnz1.mp rfl
                    obtain ⟨bnz2, hbnz2, h⟩ := bind_ok h
                    have ebnz2 := pair_nonzero_ok vadx vady hbnz2
                    rw [eadx', eady'] at ebnz2
                    cases bnz2 with
                    | false =>
                      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                      subst h
                      have hnad : ¬ (val x4 - val x1 ≠ 0 ∨ val y4 - val y1 ≠ 0) :=
                        fun hne => by cases ebnz2.mpr hne
                      simp [hnad]
                    | true =>
                      simp only [ite_true] at h
                      have had_nz : val x4 - val x1 ≠ 0 ∨ val y4 - val y1 ≠ 0 := ebnz2.mp rfl
                      obtain ⟨rx3, hrx3, h⟩ := bind_ok h
                      obtain ⟨vx3, ex3⟩ := clone_ok hx3 hrx3
                      obtain ⟨dcx, hdcx, h⟩ := bind_ok h
                      obtain ⟨vdcx, edcx⟩ := sub_ok vx3 vx4a hdcx
                      have edcx' : val dcx = val x3 - val x4 := by rw [edcx, ex3, ex4a]
                      obtain ⟨ry3, hry3, h⟩ := bind_ok h
                      obtain ⟨vy3, ey3⟩ := clone_ok hy3 hry3
                      obtain ⟨dcy, hdcy, h⟩ := bind_ok h
                      obtain ⟨vdcy, edcy⟩ := sub_ok vy3 vy4a hdcy
                      have edcy' : val dcy = val y3 - val y4 := by rw [edcy, ey3, ey4a]
                      obtain ⟨beq1, hbeq1, h⟩ := bind_ok h
                      have eeq1 := same_ok vabx vdcx hbeq1
                      rw [eabx', edcx'] at eeq1
                      cases beq1 with
                      | false =>
                        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                        subst h
                        have hne : val x2 - val x1 ≠ val x3 - val x4 := of_decide_eq_false eeq1.symm
                        simp [hne]
                      | true =>
                        simp only [ite_true] at h
                        have hpar_x : val x2 - val x1 = val x3 - val x4 :=
                          of_decide_eq_true eeq1.symm
                        obtain ⟨beq2, hbeq2, h⟩ := bind_ok h
                        have eeq2 := same_ok vaby vdcy hbeq2
                        rw [eaby', edcy'] at eeq2
                        cases beq2 with
                        | false =>
                          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                          subst h
                          have hne : val y2 - val y1 ≠ val y3 - val y4 :=
                            of_decide_eq_false eeq2.symm
                          simp [hne]
                        | true =>
                          simp only [ite_true] at h
                          have hpar_y : val y2 - val y1 = val y3 - val y4 :=
                            of_decide_eq_true eeq2.symm
                          simp only [hx1, hy1, hx2, hy2, hx3, hy3, hx4, hy4,
                            hab_nz, had_nz, eq_true hpar_x, eq_true hpar_y, true_and]
                          cases kind with
                          | Parallelogram =>
                            rw [Result.ok.injEq] at h
                            subst h
                            simp [quadKindHolds]
                          | Rectangle =>
                            simp only [quadKindHolds]
                            obtain ⟨rabx1, hrabx1, h⟩ := bind_ok h
                            obtain ⟨vabx1, eabx1⟩ := clone_ok vabx hrabx1
                            obtain ⟨radx1, hradx1, h⟩ := bind_ok h
                            obtain ⟨vadx1, eadx1⟩ := clone_ok vadx hradx1
                            obtain ⟨px, hpx, h⟩ := bind_ok h
                            obtain ⟨vpx, epx⟩ := mul_ok vabx1 vadx1 hpx
                            obtain ⟨raby1, hraby1, h⟩ := bind_ok h
                            obtain ⟨vaby1, eaby1⟩ := clone_ok vaby hraby1
                            obtain ⟨rady1, hrady1, h⟩ := bind_ok h
                            obtain ⟨vady1, eady1⟩ := clone_ok vady hrady1
                            obtain ⟨py, hpy, h⟩ := bind_ok h
                            obtain ⟨vpy, epy⟩ := mul_ok vaby1 vady1 hpy
                            obtain ⟨dot, hdot, h⟩ := bind_ok h
                            obtain ⟨vdot, edot⟩ := add_ok vpx vpy hdot
                            have edot' : val dot =
                                (val x2 - val x1) * (val x4 - val x1) +
                                (val y2 - val y1) * (val y4 - val y1) := by
                              rw [edot, epx, epy, eabx1, eadx1, eaby1, eady1, eabx', eadx', eaby', eady']
                            have ez := is_zero_ok h
                            simp only [deref_val] at ez
                            cases ok with
                            | true =>
                              have hd0 : val dot = 0 := (sign_of vdot).1 (ez.mp rfl)
                              rw [edot'] at hd0
                              simp [hd0]
                            | false =>
                              have hdnz : val dot ≠ 0 :=
                                nonzero_of_top vdot (fun e => by simpa using ez.mpr e)
                              rw [edot'] at hdnz
                              simp [hdnz]
                          | Square =>
                            simp only [quadKindHolds]
                            obtain ⟨rabx1, hrabx1, h⟩ := bind_ok h
                            obtain ⟨vabx1, eabx1⟩ := clone_ok vabx hrabx1
                            obtain ⟨radx1, hradx1, h⟩ := bind_ok h
                            obtain ⟨vadx1, eadx1⟩ := clone_ok vadx hradx1
                            obtain ⟨px, hpx, h⟩ := bind_ok h
                            obtain ⟨vpx, epx⟩ := mul_ok vabx1 vadx1 hpx
                            obtain ⟨raby1, hraby1, h⟩ := bind_ok h
                            obtain ⟨vaby1, eaby1⟩ := clone_ok vaby hraby1
                            obtain ⟨rady1, hrady1, h⟩ := bind_ok h
                            obtain ⟨vady1, eady1⟩ := clone_ok vady hrady1
                            obtain ⟨py, hpy, h⟩ := bind_ok h
                            obtain ⟨vpy, epy⟩ := mul_ok vaby1 vady1 hpy
                            obtain ⟨dot, hdot, h⟩ := bind_ok h
                            obtain ⟨vdot, edot⟩ := add_ok vpx vpy hdot
                            have edot' : val dot =
                                (val x2 - val x1) * (val x4 - val x1) +
                                (val y2 - val y1) * (val y4 - val y1) := by
                              rw [edot, epx, epy, eabx1, eadx1, eaby1, eady1, eabx', eadx', eaby', eady']
                            obtain ⟨zdot, hzdot, h⟩ := bind_ok h
                            have ez := is_zero_ok hzdot
                            simp only [deref_val] at ez
                            cases zdot with
                            | false =>
                              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                              subst h
                              have hdnz : val dot ≠ 0 :=
                                nonzero_of_top vdot (fun e => by simpa using ez.mpr e)
                              rw [edot'] at hdnz
                              simp [hdnz]
                            | true =>
                              simp only [ite_true] at h
                              have hd0 : val dot = 0 := (sign_of vdot).1 (ez.mp rfl)
                              rw [edot'] at hd0
                              obtain ⟨p1, hp1, h⟩ := bind_ok h
                              obtain ⟨vp1, ep1⟩ := mul_ok vabx1 vabx1 hp1
                              obtain ⟨p2, hp2, h⟩ := bind_ok h
                              obtain ⟨vp2, ep2⟩ := mul_ok vaby1 vaby1 hp2
                              obtain ⟨ab2, hab2, h⟩ := bind_ok h
                              obtain ⟨vab2, eab2⟩ := add_ok vp1 vp2 hab2
                              obtain ⟨p3, hp3, h⟩ := bind_ok h
                              obtain ⟨vp3, ep3⟩ := mul_ok vadx1 vadx1 hp3
                              obtain ⟨p4, hp4, h⟩ := bind_ok h
                              obtain ⟨vp4, ep4⟩ := mul_ok vady1 vady1 hp4
                              obtain ⟨ad2, had2, h⟩ := bind_ok h
                              obtain ⟨vad2, ead2⟩ := add_ok vp3 vp4 had2
                              have eq_norm := same_ok vab2 vad2 h
                              rw [eq_norm, eab2, ead2, ep1, ep2, ep3, ep4,
                                eabx1, eaby1, eadx1, eady1, eabx', eaby', eadx', eady']
                              simp [hd0]

/-- Circle incidence certificate: all 5 values are valid, `r > 0`, and
`(x - h)^2 + (y - k)^2 = r^2` iff `check_point_on_circle` returns true. -/
theorem check_point_on_circle_ok {h_c k r x y : fraction.Ratio} {ok : Bool}
    (h : shapes.check_point_on_circle h_c k r x y = .ok ok) :
    ok = true ↔ valid h_c ∧ valid k ∧ valid r ∧ valid x ∧ valid y ∧ 0 < val r ∧
      (val x - val h_c) * (val x - val h_c) + (val y - val k) * (val y - val k) =
      val r * val r := by
  unfold shapes.check_point_on_circle at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hh : valid h_c := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hk : valid k := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hr : valid r := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hx : valid x := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h; subst h
            have z := ez5.mp rfl; simp [valid, z]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hy : valid y := fun z => by simpa using ez5.mpr z
            obtain ⟨zero, hzero, h⟩ := bind_ok h
            obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide) hzero
            have ez0 : val zero = 0 := by rw [ezero]; norm_num
            obtain ⟨b1, hb1, h⟩ := bind_ok h
            have eb1 := check_ordering_ok hb1
            cases b1 with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
              subst h
              have hnr : ¬ (0 < val r) := fun hpos => by
                have := eb1.mpr ⟨hr, vzero, by simpa [ordHolds, ez0] using hpos⟩
                cases this
              simp [hnr]
            | true =>
              simp only [ite_true] at h
              have hr_pos : 0 < val r := by
                have := (eb1.mp rfl).2.2
                simpa [ordHolds, ez0] using this
              obtain ⟨rx, hrx, h⟩ := bind_ok h
              obtain ⟨vx, ex⟩ := clone_ok hx hrx
              obtain ⟨rh, hrh, h⟩ := bind_ok h
              obtain ⟨vh, eh⟩ := clone_ok hh hrh
              obtain ⟨dx, hdx, h⟩ := bind_ok h
              obtain ⟨vdx, edx⟩ := sub_ok vx vh hdx
              obtain ⟨ry, hry, h⟩ := bind_ok h
              obtain ⟨vy, ey⟩ := clone_ok hy hry
              obtain ⟨rk, hrk, h⟩ := bind_ok h
              obtain ⟨vk, ek⟩ := clone_ok hk hrk
              obtain ⟨dy, hdy, h⟩ := bind_ok h
              obtain ⟨vdy, edy⟩ := sub_ok vy vk hdy
              obtain ⟨rdx1, hrdx1, h⟩ := bind_ok h
              obtain ⟨vdx1, edx1⟩ := clone_ok vdx hrdx1
              obtain ⟨px, hpx, h⟩ := bind_ok h
              obtain ⟨vpx, epx⟩ := mul_ok vdx1 vdx1 hpx
              obtain ⟨rdy1, hrdy1, h⟩ := bind_ok h
              obtain ⟨vdy1, edy1⟩ := clone_ok vdy hrdy1
              obtain ⟨py, hpy, h⟩ := bind_ok h
              obtain ⟨vpy, epy⟩ := mul_ok vdy1 vdy1 hpy
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := add_ok vpx vpy hlhs
              obtain ⟨rr1, hrr1, h⟩ := bind_ok h
              obtain ⟨vr1, er1⟩ := clone_ok hr hrr1
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vr1 vr1 hrhs
              have eq := same_ok vlhs vrhs h
              rw [eq, elhs, erhs, epx, epy, edx1, edy1, edx, edy, ex, eh, ey, ek, er1]
              simp [hh, hk, hr, hx, hy, hr_pos]

/-- Arc/sector proportion certificate: all 3 values are valid, `total > 0`,
`0 ≤ angle_deg ≤ 360`, and `360 * part = angle_deg * total` iff `check_circle_arc_sector` returns true. -/
theorem check_circle_arc_sector_ok {angle_deg total part : fraction.Ratio} {ok : Bool}
    (h : shapes.check_circle_arc_sector angle_deg total part = .ok ok) :
    ok = true ↔ valid angle_deg ∧ valid total ∧ valid part ∧
      0 < val total ∧ 0 ≤ val angle_deg ∧ val angle_deg ≤ 360 ∧
      360 * val part = val angle_deg * val total := by
  unfold shapes.check_circle_arc_sector at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hang : valid angle_deg := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have htot : valid total := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hpart : valid part := fun z => by simpa using ez3.mpr z
        obtain ⟨zero, hzero, h⟩ := bind_ok h
        obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide) hzero
        have ez0 : val zero = 0 := by rw [ezero]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        have eb1 := check_ordering_ok hb1
        cases b1 with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have hntot : ¬ (0 < val total) := fun hpos => by
            have := eb1.mpr ⟨htot, vzero, by simpa [ordHolds, ez0] using hpos⟩
            cases this
          simp [hntot]
        | true =>
          simp only [ite_true] at h
          have htot_pos : 0 < val total := by
            have := (eb1.mp rfl).2.2
            simpa [ordHolds, ez0] using this
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          have eb2 := check_order_ok hb2
          cases b2 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have hnang : ¬ (0 ≤ val angle_deg) := fun hge => by
              have := eb2.mpr ⟨hang, vzero, by simpa [cmpHolds, ez0] using hge⟩
              cases this
            simp [hnang]
          | true =>
            simp only [ite_true] at h
            have hang_ge : 0 ≤ val angle_deg := by
              have := (eb2.mp rfl).2.2
              simpa [cmpHolds, ez0] using this
            obtain ⟨full, hfull, h⟩ := bind_ok h
            obtain ⟨vfull, efull⟩ := from_u128_pair_ok (by decide) hfull
            have ef360 : val full = 360 := by rw [efull]; norm_num
            obtain ⟨b3, hb3, h⟩ := bind_ok h
            have eb3 := check_order_ok hb3
            cases b3 with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
              subst h
              have hnfull : ¬ (val angle_deg ≤ 360) := fun hle => by
                have := eb3.mpr ⟨hang, vfull, by simpa [cmpHolds, ef360] using hle⟩
                cases this
              simp [hnfull]
            | true =>
              simp only [ite_true] at h
              have hang_le : val angle_deg ≤ 360 := by
                have := (eb3.mp rfl).2.2
                simpa [cmpHolds, ef360] using this
              obtain ⟨rp, hrp, h⟩ := bind_ok h
              obtain ⟨vp, ep⟩ := clone_ok hpart hrp
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := mul_ok vfull vp hlhs
              obtain ⟨ra, hra, h⟩ := bind_ok h
              obtain ⟨va, ea⟩ := clone_ok hang hra
              obtain ⟨rt, hrt, h⟩ := bind_ok h
              obtain ⟨vt, et⟩ := clone_ok htot hrt
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok va vt hrhs
              have eq := same_ok vlhs vrhs h
              rw [eq, elhs, erhs, ef360, ep, ea, et]
              simp [hang, htot, hpart, htot_pos, hang_ge, hang_le]

/-- Rigid coordinate transform certificate: all 4 coordinates are valid and `(ox, oy)` equals
the origin transform of `(x, y)` for `kind` iff `check_rigid_transform` returns true. -/
theorem check_rigid_transform_ok {kind : shapes.RigidKind} {x y ox oy : fraction.Ratio} {ok : Bool}
    (h : shapes.check_rigid_transform kind x y ox oy = .ok ok) :
    ok = true ↔ valid x ∧ valid y ∧ valid ox ∧ valid oy ∧
      rigidKindHolds (val x) (val y) (val ox) (val oy) kind := by
  unfold shapes.check_rigid_transform at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx : valid x := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy : valid y := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hox : valid ox := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hoy : valid oy := fun z => by simpa using ez4.mpr z
          obtain ⟨⟨ex, ey⟩, hp, h⟩ := bind_ok h
          have ⟨vex, vey, hk⟩ : valid ex ∧ valid ey ∧
              (val ox = val ex ∧ val oy = val ey ↔
                rigidKindHolds (val x) (val y) (val ox) (val oy) kind) := by
            cases kind with
            | ReflectX =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr1
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr2
              obtain ⟨ny, hny, hp⟩ := bind_ok hp
              obtain ⟨vny, eny⟩ := neg_ok vy1 hny
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vx1, vny, by rw [ex1, eny, ey1]⟩
            | ReflectY =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr1
              obtain ⟨nx, hnx, hp⟩ := bind_ok hp
              obtain ⟨vnx, enx⟩ := neg_ok vx1 hnx
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr2
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vnx, vy1, by rw [enx, ex1, ey1]⟩
            | ReflectYX =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr1
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr2
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vy1, vx1, by rw [ey1, ex1]⟩
            | Rot90 =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr1
              obtain ⟨ny, hny, hp⟩ := bind_ok hp
              obtain ⟨vny, eny⟩ := neg_ok vy1 hny
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr2
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vny, vx1, by rw [eny, ey1, ex1]⟩
            | Rot180 =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr1
              obtain ⟨nx, hnx, hp⟩ := bind_ok hp
              obtain ⟨vnx, enx⟩ := neg_ok vx1 hnx
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr2
              obtain ⟨ny, hny, hp⟩ := bind_ok hp
              obtain ⟨vny, eny⟩ := neg_ok vy1 hny
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vnx, vny, by rw [enx, ex1, eny, ey1]⟩
            | Rot270 =>
              simp only [rigidKindHolds]
              obtain ⟨r1, hr1, hp⟩ := bind_ok hp
              obtain ⟨vy1, ey1⟩ := clone_ok hy hr1
              obtain ⟨r2, hr2, hp⟩ := bind_ok hp
              obtain ⟨vx1, ex1⟩ := clone_ok hx hr2
              obtain ⟨nx, hnx, hp⟩ := bind_ok hp
              obtain ⟨vnx, enx⟩ := neg_ok vx1 hnx
              rw [Result.ok.injEq, Prod.mk.injEq] at hp
              rcases hp with ⟨rfl, rfl⟩
              exact ⟨vy1, vnx, by rw [ey1, enx, ex1]⟩
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          have eq1 := same_ok hox vex hb1
          cases b1 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
            subst h
            have hne : val ox ≠ val ex := of_decide_eq_false eq1.symm
            simp only [Bool.false_eq_true, false_iff, not_and]
            intro _ _ _ _ hrig
            exact hne (hk.mpr hrig).1
          | true =>
            simp only [ite_true] at h
            have heqx : val ox = val ex := of_decide_eq_true eq1.symm
            have eq2 := same_ok hoy vey h
            rw [eq2]
            simp only [decide_eq_true_eq, hx, hy, hox, hoy, true_and]
            rw [← hk]
            exact ⟨fun heqy => ⟨heqx, heqy⟩, fun ⟨_, heqy⟩ => heqy⟩

/-- Translation certificate: all 6 values are valid, `ox = x + dx`, and `oy = y + dy` iff
`check_translate` returns true. -/
theorem check_translate_ok {x y dx dy ox oy : fraction.Ratio} {ok : Bool}
    (h : shapes.check_translate x y dx dy ox oy = .ok ok) :
    ok = true ↔ valid x ∧ valid y ∧ valid dx ∧ valid dy ∧ valid ox ∧ valid oy ∧
      val ox = val x + val dx ∧ val oy = val y + val dy := by
  unfold shapes.check_translate at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx : valid x := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy : valid y := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hdx : valid dx := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hdy : valid dy := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h; subst h
            have z := ez5.mp rfl; simp [valid, z]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hox : valid ox := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h; subst h
              have z := ez6.mp rfl; simp [valid, z]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hoy : valid oy := fun z => by simpa using ez6.mpr z
              obtain ⟨rx, hrx, h⟩ := bind_ok h
              obtain ⟨vx, ex⟩ := clone_ok hx hrx
              obtain ⟨rdx, hrdx, h⟩ := bind_ok h
              obtain ⟨vdx, edx⟩ := clone_ok hdx hrdx
              obtain ⟨sx, hsx, h⟩ := bind_ok h
              obtain ⟨vsx, esx⟩ := add_ok vx vdx hsx
              obtain ⟨b1, hb1, h⟩ := bind_ok h
              have eq1 := same_ok vsx hox hb1
              rw [esx, ex, edx] at eq1
              cases b1 with
              | false =>
                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                subst h
                have hne : val ox ≠ val x + val dx := by
                  have : val x + val dx ≠ val ox := of_decide_eq_false eq1.symm
                  exact this.symm
                simp [hne]
              | true =>
                simp only [ite_true] at h
                have heqx : val ox = val x + val dx := (of_decide_eq_true eq1.symm).symm
                obtain ⟨ry, hry, h⟩ := bind_ok h
                obtain ⟨vy, ey⟩ := clone_ok hy hry
                obtain ⟨rdy, hrdy, h⟩ := bind_ok h
                obtain ⟨vdy, edy⟩ := clone_ok hdy hrdy
                obtain ⟨sy, hsy, h⟩ := bind_ok h
                obtain ⟨vsy, esy⟩ := add_ok vy vdy hsy
                have eq2 := same_ok vsy hoy h
                rw [eq2, esy, ey, edy]
                simp only [decide_eq_true_eq, hx, hy, hdx, hdy, hox, hoy, heqx, true_and]
                exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

/-- Dilation certificate: all 7 values are valid, `k ≠ 0`, `ox = cx + k * (x - cx)`, and
`oy = cy + k * (y - cy)` iff `check_dilation` returns true. -/
theorem check_dilation_ok {cx cy k x y ox oy : fraction.Ratio} {ok : Bool}
    (h : shapes.check_dilation cx cy k x y ox oy = .ok ok) :
    ok = true ↔ valid cx ∧ valid cy ∧ valid k ∧ valid x ∧ valid y ∧ valid ox ∧ valid oy ∧
      val k ≠ 0 ∧
      val ox = val cx + val k * (val x - val cx) ∧
      val oy = val cy + val k * (val y - val cy) := by
  unfold shapes.check_dilation at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hcx : valid cx := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hcy : valid cy := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hk : valid k := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hx : valid x := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h; subst h
            have z := ez5.mp rfl; simp [valid, z]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hy : valid y := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h; subst h
              have z := ez6.mp rfl; simp [valid, z]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hox : valid ox := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true =>
                simp only [ite_true, Result.ok.injEq] at h; subst h
                have z := ez7.mp rfl; simp [valid, z]
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hoy : valid oy := fun z => by simpa using ez7.mpr z
                obtain ⟨zk, hzk, h⟩ := bind_ok h
                have ezk := is_zero_ok hzk
                simp only [deref_val] at ezk
                cases zk with
                | true =>
                  simp only [ite_true, Result.ok.injEq] at h; subst h
                  have zk0 : val k = 0 := (sign_of hk).1 (ezk.mp rfl)
                  simp [zk0]
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hknz : val k ≠ 0 := nonzero_of_top hk (fun e => by simpa using ezk.mpr e)
                  obtain ⟨rcx1, hrcx1, h⟩ := bind_ok h
                  obtain ⟨vcx1, ecx1⟩ := clone_ok hcx hrcx1
                  obtain ⟨rk1, hrk1, h⟩ := bind_ok h
                  obtain ⟨vk1, ek1⟩ := clone_ok hk hrk1
                  obtain ⟨rx1, hrx1, h⟩ := bind_ok h
                  obtain ⟨vx1, ex1⟩ := clone_ok hx hrx1
                  obtain ⟨dx, hdx, h⟩ := bind_ok h
                  obtain ⟨vdx, edx⟩ := sub_ok vx1 vcx1 hdx
                  obtain ⟨kdx, hkdx, h⟩ := bind_ok h
                  obtain ⟨vkdx, ekdx⟩ := mul_ok vk1 vdx hkdx
                  obtain ⟨ex, hex, h⟩ := bind_ok h
                  obtain ⟨vex, eex⟩ := add_ok vcx1 vkdx hex
                  have eex' : val ex = val cx + val k * (val x - val cx) := by
                    rw [eex, ekdx, ek1, edx, ex1, ecx1]
                  obtain ⟨rcy1, hrcy1, h⟩ := bind_ok h
                  obtain ⟨vcy1, ecy1⟩ := clone_ok hcy hrcy1
                  obtain ⟨ry1, hry1, h⟩ := bind_ok h
                  obtain ⟨vy1, ey1⟩ := clone_ok hy hry1
                  obtain ⟨dy, hdy, h⟩ := bind_ok h
                  obtain ⟨vdy, edy⟩ := sub_ok vy1 vcy1 hdy
                  obtain ⟨kdy, hkdy, h⟩ := bind_ok h
                  obtain ⟨vkdy, ekdy⟩ := mul_ok vk1 vdy hkdy
                  obtain ⟨ey, hey, h⟩ := bind_ok h
                  obtain ⟨vey, eey⟩ := add_ok vcy1 vkdy hey
                  have eey' : val ey = val cy + val k * (val y - val cy) := by
                    rw [eey, ekdy, ek1, edy, ey1, ecy1]
                  obtain ⟨b1, hb1, h⟩ := bind_ok h
                  have eq1 := same_ok hox vex hb1
                  rw [eex'] at eq1
                  cases b1 with
                  | false =>
                    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                    subst h
                    have hne : val ox ≠ val cx + val k * (val x - val cx) :=
                      of_decide_eq_false eq1.symm
                    simp [hne]
                  | true =>
                    simp only [ite_true] at h
                    have heqx : val ox = val cx + val k * (val x - val cx) :=
                      of_decide_eq_true eq1.symm
                    have eq2 := same_ok hoy vey h
                    rw [eq2, eey']
                    simp [hcx, hcy, hk, hx, hy, hox, hoy, hknz, heqx]

/-- SSS similarity certificate: all 7 values are valid and strictly positive, and
`a2 = k * a1`, `b2 = k * b1`, `c2 = k * c1` iff `check_similar_sss` returns true. -/
theorem check_similar_sss_ok {a1 b1 c1 a2 b2 c2 k : fraction.Ratio} {ok : Bool}
    (h : shapes.check_similar_sss a1 b1 c1 a2 b2 c2 k = .ok ok) :
    ok = true ↔ valid a1 ∧ valid b1 ∧ valid c1 ∧ valid a2 ∧ valid b2 ∧ valid c2 ∧ valid k ∧
      0 < val a1 ∧ 0 < val b1 ∧ 0 < val c1 ∧
      0 < val a2 ∧ 0 < val b2 ∧ 0 < val c2 ∧ 0 < val k ∧
      val a2 = val k * val a1 ∧ val b2 = val k * val b1 ∧ val c2 = val k * val c1 := by
  unfold shapes.check_similar_sss at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h; subst h
    have z := ez1.mp rfl; simp [valid, z]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha1 : valid a1 := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h; subst h
      have z := ez2.mp rfl; simp [valid, z]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb1 : valid b1 := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h; subst h
        have z := ez3.mp rfl; simp [valid, z]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc1 : valid c1 := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h; subst h
          have z := ez4.mp rfl; simp [valid, z]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have ha2 : valid a2 := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h; subst h
            have z := ez5.mp rfl; simp [valid, z]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hb2 : valid b2 := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h; subst h
              have z := ez6.mp rfl; simp [valid, z]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hc2 : valid c2 := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true =>
                simp only [ite_true, Result.ok.injEq] at h; subst h
                have z := ez7.mp rfl; simp [valid, z]
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hk : valid k := fun z => by simpa using ez7.mpr z
                obtain ⟨zero, hzero, h⟩ := bind_ok h
                obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide) hzero
                have ez0 : val zero = 0 := by rw [ezero]; norm_num
                obtain ⟨p1, hp1, h⟩ := bind_ok h
                have ep1 := check_ordering_ok hp1
                cases p1 with
                | false =>
                  simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                  have hna : ¬ (0 < val a1) := fun hp => by
                    have := ep1.mpr ⟨ha1, vzero, by simpa [ordHolds, ez0] using hp⟩
                    cases this
                  simp [hna]
                | true =>
                  simp only [ite_true] at h
                  have ha1p : 0 < val a1 := by
                    simpa [ordHolds, ez0] using (ep1.mp rfl).2.2
                  obtain ⟨p2, hp2, h⟩ := bind_ok h
                  have ep2 := check_ordering_ok hp2
                  cases p2 with
                  | false =>
                    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                    have hnb : ¬ (0 < val b1) := fun hp => by
                      have := ep2.mpr ⟨hb1, vzero, by simpa [ordHolds, ez0] using hp⟩
                      cases this
                    simp [hnb]
                  | true =>
                    simp only [ite_true] at h
                    have hb1p : 0 < val b1 := by
                      simpa [ordHolds, ez0] using (ep2.mp rfl).2.2
                    obtain ⟨p3, hp3, h⟩ := bind_ok h
                    have ep3 := check_ordering_ok hp3
                    cases p3 with
                    | false =>
                      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                      have hnc : ¬ (0 < val c1) := fun hp => by
                        have := ep3.mpr ⟨hc1, vzero, by simpa [ordHolds, ez0] using hp⟩
                        cases this
                      simp [hnc]
                    | true =>
                      simp only [ite_true] at h
                      have hc1p : 0 < val c1 := by
                        simpa [ordHolds, ez0] using (ep3.mp rfl).2.2
                      obtain ⟨p4, hp4, h⟩ := bind_ok h
                      have ep4 := check_ordering_ok hp4
                      cases p4 with
                      | false =>
                        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                        have hna2 : ¬ (0 < val a2) := fun hp => by
                          have := ep4.mpr ⟨ha2, vzero, by simpa [ordHolds, ez0] using hp⟩
                          cases this
                        simp [hna2]
                      | true =>
                        simp only [ite_true] at h
                        have ha2p : 0 < val a2 := by
                          simpa [ordHolds, ez0] using (ep4.mp rfl).2.2
                        obtain ⟨p5, hp5, h⟩ := bind_ok h
                        have ep5 := check_ordering_ok hp5
                        cases p5 with
                        | false =>
                          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                          have hnb2 : ¬ (0 < val b2) := fun hp => by
                            have := ep5.mpr ⟨hb2, vzero, by simpa [ordHolds, ez0] using hp⟩
                            cases this
                          simp [hnb2]
                        | true =>
                          simp only [ite_true] at h
                          have hb2p : 0 < val b2 := by
                            simpa [ordHolds, ez0] using (ep5.mp rfl).2.2
                          obtain ⟨p6, hp6, h⟩ := bind_ok h
                          have ep6 := check_ordering_ok hp6
                          cases p6 with
                          | false =>
                            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h; subst h
                            have hnc2 : ¬ (0 < val c2) := fun hp => by
                              have := ep6.mpr ⟨hc2, vzero, by simpa [ordHolds, ez0] using hp⟩
                              cases this
                            simp [hnc2]
                          | true =>
                            simp only [ite_true] at h
                            have hc2p : 0 < val c2 := by
                              simpa [ordHolds, ez0] using (ep6.mp rfl).2.2
                            obtain ⟨p7, hp7, h⟩ := bind_ok h
                            have ep7 := check_ordering_ok hp7
                            cases p7 with
                            | false =>
                              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                              subst h
                              have hnk : ¬ (0 < val k) := fun hp => by
                                have := ep7.mpr ⟨hk, vzero, by simpa [ordHolds, ez0] using hp⟩
                                cases this
                              simp [hnk]
                            | true =>
                              simp only [ite_true] at h
                              have hkp : 0 < val k := by
                                simpa [ordHolds, ez0] using (ep7.mp rfl).2.2
                              obtain ⟨rk1, hrk1, h⟩ := bind_ok h
                              obtain ⟨vk1, ek1⟩ := clone_ok hk hrk1
                              obtain ⟨ra1, hra1, h⟩ := bind_ok h
                              obtain ⟨va1, ea1⟩ := clone_ok ha1 hra1
                              obtain ⟨ma, hma, h⟩ := bind_ok h
                              obtain ⟨vma, ema⟩ := mul_ok vk1 va1 hma
                              obtain ⟨be1, hbe1, h⟩ := bind_ok h
                              have eq1 := same_ok vma ha2 hbe1
                              rw [ema, ek1, ea1] at eq1
                              cases be1 with
                              | false =>
                                simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                                subst h
                                have hne : val a2 ≠ val k * val a1 := by
                                  have : val k * val a1 ≠ val a2 := of_decide_eq_false eq1.symm
                                  exact this.symm
                                simp [hne]
                              | true =>
                                simp only [ite_true] at h
                                have heqa : val a2 = val k * val a1 :=
                                  (of_decide_eq_true eq1.symm).symm
                                obtain ⟨rb1, hrb1, h⟩ := bind_ok h
                                obtain ⟨vb1, eb1⟩ := clone_ok hb1 hrb1
                                obtain ⟨mb, hmb, h⟩ := bind_ok h
                                obtain ⟨vmb, emb⟩ := mul_ok vk1 vb1 hmb
                                obtain ⟨be2, hbe2, h⟩ := bind_ok h
                                have eq2 := same_ok vmb hb2 hbe2
                                rw [emb, ek1, eb1] at eq2
                                cases be2 with
                                | false =>
                                  simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                                  subst h
                                  have hne : val b2 ≠ val k * val b1 := by
                                    have : val k * val b1 ≠ val b2 := of_decide_eq_false eq2.symm
                                    exact this.symm
                                  simp [hne]
                                | true =>
                                  simp only [ite_true] at h
                                  have heqb : val b2 = val k * val b1 :=
                                    (of_decide_eq_true eq2.symm).symm
                                  obtain ⟨rc1, hrc1, h⟩ := bind_ok h
                                  obtain ⟨vc1, ec1⟩ := clone_ok hc1 hrc1
                                  obtain ⟨mc, hmc, h⟩ := bind_ok h
                                  obtain ⟨vmc, emc⟩ := mul_ok vk1 vc1 hmc
                                  have eq3 := same_ok vmc hc2 h
                                  rw [eq3, emc, ek1, ec1]
                                  simp only [decide_eq_true_eq, ha1, hb1, hc1, ha2, hb2, hc2, hk,
                                    ha1p, hb1p, hc1p, ha2p, hb2p, hc2p, hkp, eq_true heqa, eq_true heqb, true_and]
                                  exact ⟨fun heq => heq.symm, fun heq => heq.symm⟩

#print axioms check_triangle_class_ok
#print axioms check_quad_class_ok
#print axioms check_point_on_circle_ok
#print axioms check_circle_arc_sector_ok
#print axioms check_rigid_transform_ok
#print axioms check_translate_ok
#print axioms check_dilation_ok
#print axioms check_similar_sss_ok
end TeacherKit.Shapes

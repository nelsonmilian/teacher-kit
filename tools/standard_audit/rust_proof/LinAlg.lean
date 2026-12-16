import Arithmetic

/-! Exactness of the kit's standalone 2D vector, 2x2 matrix, n-dimensional dot product,
and 2x2 linear-system checkers (`school/linalg.rs`). -/

namespace TeacherKit.LinAlg
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Pure specification of 2D vector addition / subtraction. -/
def vec2OpHolds (op : linalg.Vec2Op) (ax ay bx by_ out_x out_y : ℚ) : Prop :=
  match op with
  | .Add => out_x = ax + bx ∧ out_y = ay + by_
  | .Sub => out_x = ax - bx ∧ out_y = ay - by_

/-- Pure rational dot product of two lists of fractions. -/
def dotVal : List fraction.Ratio → List fraction.Ratio → ℚ
  | a :: as_, b :: bs => val a * val b + dotVal as_ bs
  | _, _ => 0

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

/-- All six fractions are valid and `(out_x, out_y) = (ax ± bx, ay ± by)` iff
`check_vec2_op` returns true. -/
theorem check_vec2_op_ok {op : linalg.Vec2Op}
    {ax ay bx by_ out_x out_y : fraction.Ratio} {ok : Bool}
    (h : linalg.check_vec2_op op ax ay bx by_ out_x out_y = .ok ok) :
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out_x ∧ valid out_y ∧
      vec2OpHolds op (val ax) (val ay) (val bx) (val by_) (val out_x) (val out_y) := by
  unfold linalg.check_vec2_op at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value ax.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hax : valid ax := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value ay.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hay : valid ay := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have za : value bx.bottom.val = 0 := ez3.mp rfl
        simp [valid, za]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hbx : valid bx := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have za : value by_.bottom.val = 0 := ez4.mp rfl
          simp [valid, za]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hby : valid by_ := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have za : value out_x.bottom.val = 0 := ez5.mp rfl
            simp [valid, za]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hox : valid out_x := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true =>
              simp only [ite_true, Result.ok.injEq] at h
              subst h
              have za : value out_y.bottom.val = 0 := ez6.mp rfl
              simp [valid, za]
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hoy : valid out_y := fun z => by simpa using ez6.mpr z
              cases op with
              | Add =>
                obtain ⟨rax, hrax, h⟩ := bind_ok h
                obtain ⟨vax, eax⟩ := clone_ok hax hrax
                obtain ⟨rbx, hrbx, h⟩ := bind_ok h
                obtain ⟨vbx, ebx⟩ := clone_ok hbx hrbx
                obtain ⟨sx, hsx, h⟩ := bind_ok h
                obtain ⟨vsx, esx⟩ := add_ok vax vbx hsx
                obtain ⟨b1, hb1, h⟩ := bind_ok h
                have eq1 := same_ok vsx hox hb1
                rw [esx, eax, ebx] at eq1
                cases b1 with
                | false =>
                  simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                  subst h
                  have hne : val out_x ≠ val ax + val bx := fun heq => by
                    simp [heq.symm] at eq1
                  simp [vec2OpHolds, hne]
                | true =>
                  simp only [ite_true] at h
                  have hx : val out_x = val ax + val bx :=
                    (of_decide_eq_true eq1.symm).symm
                  obtain ⟨ray, hray, h⟩ := bind_ok h
                  obtain ⟨vay, eay⟩ := clone_ok hay hray
                  obtain ⟨rby, hrby, h⟩ := bind_ok h
                  obtain ⟨vby, eby⟩ := clone_ok hby hrby
                  obtain ⟨sy, hsy, h⟩ := bind_ok h
                  obtain ⟨vsy, esy⟩ := add_ok vay vby hsy
                  have eq2 := same_ok vsy hoy h
                  rw [eq2, esy, eay, eby]
                  simp only [decide_eq_true_eq, vec2OpHolds, hax, hay, hbx, hby, hox, hoy, hx,
                    true_and]
                  exact eq_comm
              | Sub =>
                obtain ⟨rax, hrax, h⟩ := bind_ok h
                obtain ⟨vax, eax⟩ := clone_ok hax hrax
                obtain ⟨rbx, hrbx, h⟩ := bind_ok h
                obtain ⟨vbx, ebx⟩ := clone_ok hbx hrbx
                obtain ⟨sx, hsx, h⟩ := bind_ok h
                obtain ⟨vsx, esx⟩ := sub_ok vax vbx hsx
                obtain ⟨b1, hb1, h⟩ := bind_ok h
                have eq1 := same_ok vsx hox hb1
                rw [esx, eax, ebx] at eq1
                cases b1 with
                | false =>
                  simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
                  subst h
                  have hne : val out_x ≠ val ax - val bx := fun heq => by
                    simp [heq.symm] at eq1
                  simp [vec2OpHolds, hne]
                | true =>
                  simp only [ite_true] at h
                  have hx : val out_x = val ax - val bx :=
                    (of_decide_eq_true eq1.symm).symm
                  obtain ⟨ray, hray, h⟩ := bind_ok h
                  obtain ⟨vay, eay⟩ := clone_ok hay hray
                  obtain ⟨rby, hrby, h⟩ := bind_ok h
                  obtain ⟨vby, eby⟩ := clone_ok hby hrby
                  obtain ⟨sy, hsy, h⟩ := bind_ok h
                  obtain ⟨vsy, esy⟩ := sub_ok vay vby hsy
                  have eq2 := same_ok vsy hoy h
                  rw [eq2, esy, eay, eby]
                  simp only [decide_eq_true_eq, vec2OpHolds, hax, hay, hbx, hby, hox, hoy, hx,
                    true_and]
                  exact eq_comm

/-- All five fractions are valid and `(out_x, out_y) = (k * ax, k * ay)` iff
`check_vec2_scale` returns true. -/
theorem check_vec2_scale_ok {k ax ay out_x out_y : fraction.Ratio} {ok : Bool}
    (h : linalg.check_vec2_scale k ax ay out_x out_y = .ok ok) :
    ok = true ↔ valid k ∧ valid ax ∧ valid ay ∧ valid out_x ∧ valid out_y ∧
      val out_x = val k * val ax ∧ val out_y = val k * val ay := by
  unfold linalg.check_vec2_scale at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value k.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hk : valid k := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value ax.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hax : valid ax := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have za : value ay.bottom.val = 0 := ez3.mp rfl
        simp [valid, za]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hay : valid ay := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have za : value out_x.bottom.val = 0 := ez4.mp rfl
          simp [valid, za]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hox : valid out_x := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have za : value out_y.bottom.val = 0 := ez5.mp rfl
            simp [valid, za]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hoy : valid out_y := fun z => by simpa using ez5.mpr z
            obtain ⟨rk1, hrk1, h⟩ := bind_ok h
            obtain ⟨vk1, ek1⟩ := clone_ok hk hrk1
            obtain ⟨rax, hrax, h⟩ := bind_ok h
            obtain ⟨vax, eax⟩ := clone_ok hax hrax
            obtain ⟨px, hpx, h⟩ := bind_ok h
            obtain ⟨vpx, epx⟩ := mul_ok vk1 vax hpx
            obtain ⟨b1, hb1, h⟩ := bind_ok h
            have eq1 := same_ok vpx hox hb1
            rw [epx, ek1, eax] at eq1
            cases b1 with
            | false =>
              simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
              subst h
              have hne : val out_x ≠ val k * val ax := fun heq => by
                simp [heq.symm] at eq1
              simp [hne]
            | true =>
              simp only [ite_true] at h
              have hx : val out_x = val k * val ax :=
                (of_decide_eq_true eq1.symm).symm
              obtain ⟨ray, hray, h⟩ := bind_ok h
              obtain ⟨vay, eay⟩ := clone_ok hay hray
              obtain ⟨py, hpy, h⟩ := bind_ok h
              obtain ⟨vpy, epy⟩ := mul_ok vk1 vay hpy
              have eq2 := same_ok vpy hoy h
              rw [eq2, epy, ek1, eay]
              simp only [decide_eq_true_eq, hk, hax, hay, hox, hoy, hx, true_and]
              exact eq_comm

/-- All five fractions are valid and `out = ax * bx + ay * by` iff `check_vec2_dot` returns true. -/
theorem check_vec2_dot_ok {ax ay bx by_ out : fraction.Ratio} {ok : Bool}
    (h : linalg.check_vec2_dot ax ay bx by_ out = .ok ok) :
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out ∧
      val out = val ax * val bx + val ay * val by_ := by
  unfold linalg.check_vec2_dot at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value ax.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hax : valid ax := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value ay.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hay : valid ay := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have za : value bx.bottom.val = 0 := ez3.mp rfl
        simp [valid, za]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hbx : valid bx := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have za : value by_.bottom.val = 0 := ez4.mp rfl
          simp [valid, za]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hby : valid by_ := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have za : value out.bottom.val = 0 := ez5.mp rfl
            simp [valid, za]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout : valid out := fun z => by simpa using ez5.mpr z
            obtain ⟨rax, hrax, h⟩ := bind_ok h
            obtain ⟨vax, eax⟩ := clone_ok hax hrax
            obtain ⟨rbx, hrbx, h⟩ := bind_ok h
            obtain ⟨vbx, ebx⟩ := clone_ok hbx hrbx
            obtain ⟨p1, hp1, h⟩ := bind_ok h
            obtain ⟨vp1, ep1⟩ := mul_ok vax vbx hp1
            obtain ⟨ray, hray, h⟩ := bind_ok h
            obtain ⟨vay, eay⟩ := clone_ok hay hray
            obtain ⟨rby, hrby, h⟩ := bind_ok h
            obtain ⟨vby, eby⟩ := clone_ok hby hrby
            obtain ⟨p2, hp2, h⟩ := bind_ok h
            obtain ⟨vp2, ep2⟩ := mul_ok vay vby hp2
            obtain ⟨s, hs, h⟩ := bind_ok h
            obtain ⟨vs, es⟩ := add_ok vp1 vp2 hs
            have eq := same_ok vs hout h
            rw [eq, es, ep1, ep2, eax, ebx, eay, eby]
            simp only [decide_eq_true_eq, hax, hay, hbx, hby, hout, true_and]
            exact eq_comm

/-- All five fractions are valid and `out = ax * by - ay * bx` iff `check_vec2_cross` returns true. -/
theorem check_vec2_cross_ok {ax ay bx by_ out : fraction.Ratio} {ok : Bool}
    (h : linalg.check_vec2_cross ax ay bx by_ out = .ok ok) :
    ok = true ↔ valid ax ∧ valid ay ∧ valid bx ∧ valid by_ ∧ valid out ∧
      val out = val ax * val by_ - val ay * val bx := by
  unfold linalg.check_vec2_cross at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have za : value ax.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hax : valid ax := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have za : value ay.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hay : valid ay := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have za : value bx.bottom.val = 0 := ez3.mp rfl
        simp [valid, za]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hbx : valid bx := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have za : value by_.bottom.val = 0 := ez4.mp rfl
          simp [valid, za]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hby : valid by_ := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have za : value out.bottom.val = 0 := ez5.mp rfl
            simp [valid, za]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout : valid out := fun z => by simpa using ez5.mpr z
            obtain ⟨rax, hrax, h⟩ := bind_ok h
            obtain ⟨vax, eax⟩ := clone_ok hax hrax
            obtain ⟨rby, hrby, h⟩ := bind_ok h
            obtain ⟨vby, eby⟩ := clone_ok hby hrby
            obtain ⟨p1, hp1, h⟩ := bind_ok h
            obtain ⟨vp1, ep1⟩ := mul_ok vax vby hp1
            obtain ⟨ray, hray, h⟩ := bind_ok h
            obtain ⟨vay, eay⟩ := clone_ok hay hray
            obtain ⟨rbx, hrbx, h⟩ := bind_ok h
            obtain ⟨vbx, ebx⟩ := clone_ok hbx hrbx
            obtain ⟨p2, hp2, h⟩ := bind_ok h
            obtain ⟨vp2, ep2⟩ := mul_ok vay vbx hp2
            obtain ⟨s, hs, h⟩ := bind_ok h
            obtain ⟨vs, es⟩ := sub_ok vp1 vp2 hs
            have eq := same_ok vs hout h
            rw [eq, es, ep1, ep2, eax, eby, eay, ebx]
            simp only [decide_eq_true_eq, hax, hay, hbx, hby, hout, true_and]
            exact eq_comm

/-- All five fractions are valid and `out = a * d - b * c` iff `check_mat2_det` returns true. -/
theorem check_mat2_det_ok {a b c d out : fraction.Ratio} {ok : Bool}
    (h : linalg.check_mat2_det a b c d out = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid d ∧ valid out ∧
      val out = val a * val d - val b * val c := by
  unfold linalg.check_mat2_det at h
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
      have za : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, za]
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
        have za : value c.bottom.val = 0 := ez3.mp rfl
        simp [valid, za]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have za : value d.bottom.val = 0 := ez4.mp rfl
          simp [valid, za]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hd : valid d := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have za : value out.bottom.val = 0 := ez5.mp rfl
            simp [valid, za]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hout : valid out := fun z => by simpa using ez5.mpr z
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨va, ea⟩ := clone_ok ha hra
            obtain ⟨rd, hrd, h⟩ := bind_ok h
            obtain ⟨vd, ed⟩ := clone_ok hd hrd
            obtain ⟨p1, hp1, h⟩ := bind_ok h
            obtain ⟨vp1, ep1⟩ := mul_ok va vd hp1
            obtain ⟨rb, hrb, h⟩ := bind_ok h
            obtain ⟨vb, eb⟩ := clone_ok hb hrb
            obtain ⟨rc, hrc, h⟩ := bind_ok h
            obtain ⟨vc, ec⟩ := clone_ok hc hrc
            obtain ⟨p2, hp2, h⟩ := bind_ok h
            obtain ⟨vp2, ep2⟩ := mul_ok vb vc hp2
            obtain ⟨s, hs, h⟩ := bind_ok h
            obtain ⟨vs, es⟩ := sub_ok vp1 vp2 hs
            have eq := same_ok vs hout h
            rw [eq, es, ep1, ep2, ea, ed, eb, ec]
            simp only [decide_eq_true_eq, ha, hb, hc, hd, hout, true_and]
            exact eq_comm

/-- 2x2 matrix inverse certificate: all eight fractions are valid and `M * Inv = I_2`. -/
theorem check_mat2_inv_ok {a b c d ia ib ic id_ : fraction.Ratio} {ok : Bool}
    (h : linalg.check_mat2_inv a b c d ia ib ic id_ = .ok ok) :
    ok = true → valid a ∧ valid b ∧ valid c ∧ valid d ∧
      valid ia ∧ valid ib ∧ valid ic ∧ valid id_ ∧
      val a * val ia + val b * val ic = 1 ∧
      val a * val ib + val b * val id_ = 0 ∧
      val c * val ia + val d * val ic = 0 ∧
      val c * val ib + val d * val id_ = 1 := by
  intro hok
  subst hok
  unfold linalg.check_mat2_inv at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hc : valid c := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hd : valid d := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hia : valid ia := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hib : valid ib := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true => simp at h
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hic : valid ic := fun z => by simpa using ez7.mpr z
                obtain ⟨z8, hz8, h⟩ := bind_ok h
                have ez8 := is_zero_ok hz8
                simp only [deref_val] at ez8
                cases z8 with
                | true => simp at h
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hid : valid id_ := fun z => by simpa using ez8.mpr z
                  obtain ⟨one, hone, h⟩ := bind_ok h
                  obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide) hone
                  have eone_val : val one = 1 := by rw [eone]; simp
                  obtain ⟨zero, hzero, h⟩ := bind_ok h
                  obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide) hzero
                  have ezero_val : val zero = 0 := by rw [ezero]; simp
                  -- Equation 1: a*ia + b*ic = 1
                  obtain ⟨ra1, hra1, h⟩ := bind_ok h
                  obtain ⟨va1, ea1⟩ := clone_ok ha hra1
                  obtain ⟨ria1, hria1, h⟩ := bind_ok h
                  obtain ⟨via1, eia1⟩ := clone_ok hia hria1
                  obtain ⟨p11, hp11, h⟩ := bind_ok h
                  obtain ⟨vp11, ep11⟩ := mul_ok va1 via1 hp11
                  obtain ⟨rb1, hrb1, h⟩ := bind_ok h
                  obtain ⟨vb1, eb1⟩ := clone_ok hb hrb1
                  obtain ⟨ric1, hric1, h⟩ := bind_ok h
                  obtain ⟨vic1, eic1⟩ := clone_ok hic hric1
                  obtain ⟨p12, hp12, h⟩ := bind_ok h
                  obtain ⟨vp12, ep12⟩ := mul_ok vb1 vic1 hp12
                  obtain ⟨s1, hs1, h⟩ := bind_ok h
                  obtain ⟨vs1, es1⟩ := add_ok vp11 vp12 hs1
                  obtain ⟨b1, hb1, h⟩ := bind_ok h
                  cases b1 with
                  | false => simp at h
                  | true =>
                    simp only [ite_true] at h
                    have eq1 := same_ok vs1 vone hb1
                    have heq1 : val a * val ia + val b * val ic = 1 := by
                      have := of_decide_eq_true eq1.symm
                      rw [es1, ep11, ep12, ea1, eia1, eb1, eic1, eone_val] at this
                      exact this
                    -- Equation 2: a*ib + b*id = 0
                    obtain ⟨rib2, hrib2, h⟩ := bind_ok h
                    obtain ⟨vib2, eib2⟩ := clone_ok hib hrib2
                    obtain ⟨p21, hp21, h⟩ := bind_ok h
                    obtain ⟨vp21, ep21⟩ := mul_ok va1 vib2 hp21
                    obtain ⟨rid2, hrid2, h⟩ := bind_ok h
                    obtain ⟨vid2, eid2⟩ := clone_ok hid hrid2
                    obtain ⟨p22, hp22, h⟩ := bind_ok h
                    obtain ⟨vp22, ep22⟩ := mul_ok vb1 vid2 hp22
                    obtain ⟨s2, hs2, h⟩ := bind_ok h
                    obtain ⟨vs2, es2⟩ := add_ok vp21 vp22 hs2
                    obtain ⟨b2, hb2, h⟩ := bind_ok h
                    cases b2 with
                    | false => simp at h
                    | true =>
                      simp only [ite_true] at h
                      have eq2 := same_ok vs2 vzero hb2
                      have heq2 : val a * val ib + val b * val id_ = 0 := by
                        have := of_decide_eq_true eq2.symm
                        rw [es2, ep21, ep22, ea1, eib2, eb1, eid2, ezero_val] at this
                        exact this
                      -- Equation 3: c*ia + d*ic = 0
                      obtain ⟨rc3, hrc3, h⟩ := bind_ok h
                      obtain ⟨vc3, ec3⟩ := clone_ok hc hrc3
                      obtain ⟨p31, hp31, h⟩ := bind_ok h
                      obtain ⟨vp31, ep31⟩ := mul_ok vc3 via1 hp31
                      obtain ⟨rd3, hrd3, h⟩ := bind_ok h
                      obtain ⟨vd3, ed3⟩ := clone_ok hd hrd3
                      obtain ⟨p32, hp32, h⟩ := bind_ok h
                      obtain ⟨vp32, ep32⟩ := mul_ok vd3 vic1 hp32
                      obtain ⟨s3, hs3, h⟩ := bind_ok h
                      obtain ⟨vs3, es3⟩ := add_ok vp31 vp32 hs3
                      obtain ⟨b3, hb3, h⟩ := bind_ok h
                      cases b3 with
                      | false => simp at h
                      | true =>
                        simp only [ite_true] at h
                        have eq3 := same_ok vs3 vzero hb3
                        have heq3 : val c * val ia + val d * val ic = 0 := by
                          have := of_decide_eq_true eq3.symm
                          rw [es3, ep31, ep32, ec3, eia1, ed3, eic1, ezero_val] at this
                          exact this
                        -- Equation 4: c*ib + d*id = 1
                        obtain ⟨p41, hp41, h⟩ := bind_ok h
                        obtain ⟨vp41, ep41⟩ := mul_ok vc3 vib2 hp41
                        obtain ⟨p42, hp42, h⟩ := bind_ok h
                        obtain ⟨vp42, ep42⟩ := mul_ok vd3 vid2 hp42
                        obtain ⟨s4, hs4, h⟩ := bind_ok h
                        obtain ⟨vs4, es4⟩ := add_ok vp41 vp42 hs4
                        have eq4 := same_ok vs4 vone h
                        have heq4 : val c * val ib + val d * val id_ = 1 := by
                          have := of_decide_eq_true eq4.symm
                          rw [es4, ep41, ep42, ec3, eib2, ed3, eid2, eone_val] at this
                          exact this
                        exact ⟨ha, hb, hc, hd, hia, hib, hic, hid, heq1, heq2, heq3, heq4⟩

private theorem dot_slice_ok (as_ bs : List fraction.Ratio) (a b : Slice fraction.Ratio)
    (acc res : fraction.Ratio)
    (ha : a.val = as_) (hb : b.val = bs) (hacc : valid acc)
    (h : linalg.dot_slice a b acc = .ok (some res)) :
    as_.length = bs.length ∧
    (∀ x ∈ as_, valid x) ∧
    (∀ y ∈ bs, valid y) ∧
    valid res ∧
    val res = val acc + dotVal as_ bs := by
  induction as_ generalizing bs a b acc with
  | nil =>
    rw [linalg.dot_slice.eq_def] at h
    obtain ⟨ea, hea, h⟩ := bind_ok h
    have hea_true : ea = true := by
      have : core.slice.Slice.is_empty a = .ok true := by
        simp [core.slice.Slice.is_empty, ha]
      rw [this, Result.ok.injEq] at hea
      exact hea.symm
    subst hea_true
    simp only [ite_true] at h
    obtain ⟨eb, heb, h⟩ := bind_ok h
    cases bs with
    | nil =>
      have heb_true : eb = true := by
        have : core.slice.Slice.is_empty b = .ok true := by
          simp [core.slice.Slice.is_empty, hb]
        rw [this, Result.ok.injEq] at heb
        exact heb.symm
      subst heb_true
      simp only [ite_true, Result.ok.injEq, Option.some.injEq] at h
      subst h
      simp [dotVal, hacc]
    | cons b0 bs' =>
      have heb_false : eb = false := by
        have : core.slice.Slice.is_empty b = .ok false := by
          simp [core.slice.Slice.is_empty, hb]
        rw [this, Result.ok.injEq] at heb
        exact heb.symm
      subst heb_false
      simp at h
  | cons a0 as' ih =>
    rw [linalg.dot_slice.eq_def] at h
    obtain ⟨ea, hea, h⟩ := bind_ok h
    have hea_false : ea = false := by
      have : core.slice.Slice.is_empty a = .ok false := by
        simp [core.slice.Slice.is_empty, ha]
      rw [this, Result.ok.injEq] at hea
      exact hea.symm
    subst hea_false
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨eb, heb, h⟩ := bind_ok h
    cases bs with
    | nil =>
      have heb_true : eb = true := by
        have : core.slice.Slice.is_empty b = .ok true := by
          simp [core.slice.Slice.is_empty, hb]
        rw [this, Result.ok.injEq] at heb
        exact heb.symm
      subst heb_true
      simp at h
    | cons b0 bs' =>
      have heb_false : eb = false := by
        have : core.slice.Slice.is_empty b = .ok false := by
          simp [core.slice.Slice.is_empty, hb]
        rw [this, Result.ok.injEq] at heb
        exact heb.symm
      subst heb_false
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨av, hav, h⟩ := bind_ok h
      have hav0 : a.index_usize 0#usize = .ok a0 := by simp [Slice.index_usize, ha]
      rw [hav0, Result.ok.injEq] at hav
      subst hav
      obtain ⟨bv, hbv, h⟩ := bind_ok h
      have hbv0 : b.index_usize 0#usize = .ok b0 := by simp [Slice.index_usize, hb]
      rw [hbv0, Result.ok.injEq] at hbv
      subst hbv
      obtain ⟨za, hza, h⟩ := bind_ok h
      have eza := is_zero_ok hza
      simp only [deref_val] at eza
      cases za with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ha0 : valid a0 := fun z => by simpa using eza.mpr z
        obtain ⟨zb, hzb, h⟩ := bind_ok h
        have ezb := is_zero_ok hzb
        simp only [deref_val] at ezb
        cases zb with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hb0 : valid b0 := fun z => by simpa using ezb.mpr z
          obtain ⟨ra, hra, h⟩ := bind_ok h
          obtain ⟨va, ea_val⟩ := clone_ok ha0 hra
          obtain ⟨rb, hrb, h⟩ := bind_ok h
          obtain ⟨vb, eb_val⟩ := clone_ok hb0 hrb
          obtain ⟨prod, hprod, h⟩ := bind_ok h
          obtain ⟨vprod, eprod⟩ := mul_ok va vb hprod
          obtain ⟨next, hnext, h⟩ := bind_ok h
          obtain ⟨vnext, enext⟩ := add_ok hacc vprod hnext
          obtain ⟨a_tail, ha_tail, h⟩ := bind_ok h
          have hadrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              a { start := 1#usize } = .ok (a.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, ha]
          rw [hadrop, Result.ok.injEq] at ha_tail
          subst ha_tail
          obtain ⟨b_tail, hb_tail, h⟩ := bind_ok h
          have hbdrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              b { start := 1#usize } = .ok (b.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hb]
          rw [hbdrop, Result.ok.injEq] at hb_tail
          subst hb_tail
          have has' : (a.drop 1#usize).val = as' := by simp [ha]
          have hbs' : (b.drop 1#usize).val = bs' := by simp [hb]
          obtain ⟨hlen, hva, hvb, hvres, hval⟩ :=
            ih bs' (a.drop 1#usize) (b.drop 1#usize) next has' hbs' vnext h
          refine ⟨by simp [hlen], ?_, ?_, hvres, ?_⟩
          · intro x hx
            rcases List.mem_cons.mp hx with rfl | hx'
            · exact ha0
            · exact hva x hx'
          · intro y hy
            rcases List.mem_cons.mp hy with rfl | hy'
            · exact hb0
            · exact hvb y hy'
          · rw [hval, enext, eprod, ea_val, eb_val]
            simp only [dotVal]
            ring

/-- General n-dimensional dot product certificate: equal slice lengths, all entries and `rhs`
valid, and `dotVal a.val b.val = val rhs`. -/
theorem check_dot_eq_ok {a b : Slice fraction.Ratio} {rhs : fraction.Ratio} {ok : Bool}
    (h : linalg.check_dot_eq a b rhs = .ok ok) :
    ok = true → a.val.length = b.val.length ∧
      (∀ x ∈ a.val, valid x) ∧ (∀ y ∈ b.val, valid y) ∧ valid rhs ∧
      dotVal a.val b.val = val rhs := by
  intro hok
  subst hok
  unfold linalg.check_dot_eq at h
  simp only at h
  obtain ⟨zr, hzr, h⟩ := bind_ok h
  have ezr := is_zero_ok hzr
  simp only [deref_val] at ezr
  cases zr with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrhs : valid rhs := fun z => by simpa using ezr.mpr z
    obtain ⟨z0, hz0, h⟩ := bind_ok h
    obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
    obtain ⟨opt, hopt, h⟩ := bind_ok h
    cases opt with
    | none => simp at h
    | some v =>
      simp only at h
      obtain ⟨hlen, hva, hvb, hvv, hval⟩ :=
        dot_slice_ok a.val b.val a b z0 v rfl rfl vz0 hopt
      have eq := same_ok hvv hrhs h
      have heq : val v = val rhs := of_decide_eq_true eq.symm
      refine ⟨hlen, hva, hvb, hrhs, ?_⟩
      rw [← heq, hval, ez0]
      simp

/-- 2x2 linear system unique-solution certificate: all eight fractions valid, nonzero determinant,
and `(x, y)` satisfies both linear equations. -/
theorem check_system_2x2_ok
    {a11 a12 b1 a21 a22 b2 x y : fraction.Ratio} {ok : Bool}
    (h : linalg.check_system_2x2 a11 a12 b1 a21 a22 b2 x y = .ok ok) :
    ok = true → valid a11 ∧ valid a12 ∧ valid b1 ∧ valid a21 ∧ valid a22 ∧ valid b2 ∧
      valid x ∧ valid y ∧
      val a11 * val a22 - val a12 * val a21 ≠ 0 ∧
      val a11 * val x + val a12 * val y = val b1 ∧
      val a21 * val x + val a22 * val y = val b2 := by
  intro hok
  subst hok
  unfold linalg.check_system_2x2 at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha11 : valid a11 := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha12 : valid a12 := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hb1 : valid b1 := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have ha21 : valid a21 := fun z => by simpa using ez4.mpr z
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have ha22 : valid a22 := fun z => by simpa using ez5.mpr z
            obtain ⟨z6, hz6, h⟩ := bind_ok h
            have ez6 := is_zero_ok hz6
            simp only [deref_val] at ez6
            cases z6 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hb2 : valid b2 := fun z => by simpa using ez6.mpr z
              obtain ⟨z7, hz7, h⟩ := bind_ok h
              have ez7 := is_zero_ok hz7
              simp only [deref_val] at ez7
              cases z7 with
              | true => simp at h
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hx : valid x := fun z => by simpa using ez7.mpr z
                obtain ⟨z8, hz8, h⟩ := bind_ok h
                have ez8 := is_zero_ok hz8
                simp only [deref_val] at ez8
                cases z8 with
                | true => simp at h
                | false =>
                  simp only [Bool.false_eq_true, ite_false] at h
                  have hy : valid y := fun z => by simpa using ez8.mpr z
                  obtain ⟨ra11, hra11, h⟩ := bind_ok h
                  obtain ⟨va11, ea11⟩ := clone_ok ha11 hra11
                  obtain ⟨ra22, hra22, h⟩ := bind_ok h
                  obtain ⟨va22, ea22⟩ := clone_ok ha22 hra22
                  obtain ⟨pd1, hpd1, h⟩ := bind_ok h
                  obtain ⟨vpd1, epd1⟩ := mul_ok va11 va22 hpd1
                  obtain ⟨ra12, hra12, h⟩ := bind_ok h
                  obtain ⟨va12, ea12⟩ := clone_ok ha12 hra12
                  obtain ⟨ra21, hra21, h⟩ := bind_ok h
                  obtain ⟨va21, ea21⟩ := clone_ok ha21 hra21
                  obtain ⟨pd2, hpd2, h⟩ := bind_ok h
                  obtain ⟨vpd2, epd2⟩ := mul_ok va12 va21 hpd2
                  obtain ⟨det, hdet, h⟩ := bind_ok h
                  obtain ⟨vdet, edet⟩ := sub_ok vpd1 vpd2 hdet
                  obtain ⟨zdet, hzdet, h⟩ := bind_ok h
                  have ezdet := is_zero_ok hzdet
                  simp only [deref_val] at ezdet
                  cases zdet with
                  | true => simp at h
                  | false =>
                    simp only [Bool.false_eq_true, ite_false] at h
                    have hdet_nz : val a11 * val a22 - val a12 * val a21 ≠ 0 := by
                      have := nonzero_of_top vdet (fun e => by simpa using ezdet.mpr e)
                      rw [edet, epd1, epd2, ea11, ea22, ea12, ea21] at this
                      exact this
                    -- Equation 1: a11*x + a12*y = b1
                    obtain ⟨rx1, hrx1, h⟩ := bind_ok h
                    obtain ⟨vx1, ex1⟩ := clone_ok hx hrx1
                    obtain ⟨p11, hp11, h⟩ := bind_ok h
                    obtain ⟨vp11, ep11⟩ := mul_ok va11 vx1 hp11
                    obtain ⟨ry1, hry1, h⟩ := bind_ok h
                    obtain ⟨vy1, ey1⟩ := clone_ok hy hry1
                    obtain ⟨p12, hp12, h⟩ := bind_ok h
                    obtain ⟨vp12, ep12⟩ := mul_ok va12 vy1 hp12
                    obtain ⟨s1, hs1, h⟩ := bind_ok h
                    obtain ⟨vs1, es1⟩ := add_ok vp11 vp12 hs1
                    obtain ⟨beq1, hbeq1, h⟩ := bind_ok h
                    cases beq1 with
                    | false => simp at h
                    | true =>
                      simp only [ite_true] at h
                      have eq1 := same_ok vs1 hb1 hbeq1
                      have heq1 : val a11 * val x + val a12 * val y = val b1 := by
                        have := of_decide_eq_true eq1.symm
                        rw [es1, ep11, ep12, ea11, ex1, ea12, ey1] at this
                        exact this
                      -- Equation 2: a21*x + a22*y = b2
                      obtain ⟨p21, hp21, h⟩ := bind_ok h
                      obtain ⟨vp21, ep21⟩ := mul_ok va21 vx1 hp21
                      obtain ⟨p22, hp22, h⟩ := bind_ok h
                      obtain ⟨vp22, ep22⟩ := mul_ok va22 vy1 hp22
                      obtain ⟨s2, hs2, h⟩ := bind_ok h
                      obtain ⟨vs2, es2⟩ := add_ok vp21 vp22 hs2
                      have eq2 := same_ok vs2 hb2 h
                      have heq2 : val a21 * val x + val a22 * val y = val b2 := by
                        have := of_decide_eq_true eq2.symm
                        rw [es2, ep21, ep22, ea21, ex1, ea22, ey1] at this
                        exact this
                      exact ⟨ha11, ha12, hb1, ha21, ha22, hb2, hx, hy, hdet_nz, heq1, heq2⟩

#print axioms check_vec2_op_ok
#print axioms check_vec2_scale_ok
#print axioms check_vec2_dot_ok
#print axioms check_vec2_cross_ok
#print axioms check_mat2_det_ok
#print axioms check_mat2_inv_ok
#print axioms check_dot_eq_ok
#print axioms check_system_2x2_ok
end TeacherKit.LinAlg

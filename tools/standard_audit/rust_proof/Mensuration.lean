import Order

/-! Exactness of the kit's standalone perimeter, area, shoelace polygon area, and solid
mensuration checkers (`school/mensuration.rs`). -/

namespace TeacherKit.Mensuration
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions
  TeacherKit.Arithmetic TeacherKit.Order

/-- Pure rational sum of a list of fractions. -/
def ratioSum : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => val x + ratioSum xs

/-- Pure recursive shoelace sum closing back to `(x0, y0)` on the final vertex. -/
def shoelaceSum (x0 y0 : ℚ) : List fraction.Ratio → List fraction.Ratio → ℚ
  | [x], [y] => val x * y0 - x0 * val y
  | x1 :: x2 :: xs, y1 :: y2 :: ys =>
      (val x1 * val y2 - val x2 * val y1) + shoelaceSum x0 y0 (x2 :: xs) (y2 :: ys)
  | _, _ => 0

/-- Pure total signed shoelace sum starting from the first vertex. -/
def shoelaceTotal : List fraction.Ratio → List fraction.Ratio → ℚ
  | x0 :: xs, y0 :: ys => shoelaceSum (val x0) (val y0) (x0 :: xs) (y0 :: ys)
  | _, _ => 0

private theorem pos_ok {x : fraction.Ratio} {ok : Bool}
    (h : mensuration.pos x = .ok ok) :
    ok = true ↔ valid x ∧ 0 < val x := by
  unfold mensuration.pos at h
  simp only at h
  obtain ⟨z, hz, h⟩ := bind_ok h
  have ez := is_zero_ok hz
  simp only [deref_val] at ez
  cases z with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zx : value x.bottom.val = 0 := ez.mp rfl
    simp [valid, zx]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx : valid x := fun zx => by simpa using ez.mpr zx
    obtain ⟨ord, hord, h⟩ := bind_ok h
    have eord := cmp_ok hx hord
    rcases lt_trichotomy (val x) 0 with hlt | heq | hgt
    · simp only [hlt, ↓reduceIte] at eord
      subst eord
      simp only [Result.ok.injEq] at h
      subst h
      have : ¬ (0 < val x) := by linarith
      simp [this]
    · simp only [heq, lt_self_iff_false, ↓reduceIte] at eord
      subst eord
      simp only [Result.ok.injEq] at h
      subst h
      have : ¬ (0 < val x) := by linarith
      simp [this]
    · have hnot : ¬ (val x < 0) := not_lt.mpr hgt.le
      simp only [hnot, hgt.ne', ↓reduceIte] at eord
      subst eord
      simp only [Result.ok.injEq] at h
      subst h
      simp [hx, hgt]

private theorem sum_pos_sides_ok (ss : List fraction.Ratio) (sides : Slice fraction.Ratio)
    (acc res : fraction.Ratio)
    (hss : sides.val = ss) (hacc : valid acc)
    (h : mensuration.sum_pos_sides sides acc = .ok (some res)) :
    (∀ s ∈ ss, valid s ∧ 0 < val s) ∧ valid res ∧ val res = val acc + ratioSum ss := by
  induction ss generalizing sides acc with
  | nil =>
    rw [mensuration.sum_pos_sides.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_true : b = true := by
      have : core.slice.Slice.is_empty sides = .ok true := by
        simp [core.slice.Slice.is_empty, hss]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_true
    simp only [ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp [ratioSum, hacc]
  | cons s0 ss' ih =>
    rw [mensuration.sum_pos_sides.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty sides = .ok false := by
        simp [core.slice.Slice.is_empty, hss]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨s0', hs0', h⟩ := bind_ok h
    have hfirst : sides.index_usize 0#usize = .ok s0 := by simp [Slice.index_usize, hss]
    rw [hfirst, Result.ok.injEq] at hs0'
    subst hs0'
    obtain ⟨bp, hbp, h⟩ := bind_ok h
    cases bp with
    | false => simp at h
    | true =>
      simp only [ite_true] at h
      have hs0_pos : valid s0 ∧ 0 < val s0 := (pos_ok hbp).mp rfl
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          sides { start := 1#usize } = .ok (sides.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hss]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      obtain ⟨rc, hrc, h⟩ := bind_ok h
      obtain ⟨vs0, es0⟩ := clone_ok hs0_pos.1 hrc
      obtain ⟨next, hnext, h⟩ := bind_ok h
      obtain ⟨vnext, enext⟩ := add_ok hacc vs0 hnext
      have hxs : (sides.drop 1#usize).val = ss' := by simp [hss]
      obtain ⟨hss_pos, hvres, hval⟩ := ih (sides.drop 1#usize) next hxs vnext h
      refine ⟨?_, hvres, ?_⟩
      · intro x hx
        rcases List.mem_cons.mp hx with rfl | hx'
        · exact hs0_pos
        · exact hss_pos x hx'
      · rw [hval, enext, es0]
        simp only [ratioSum]
        ring

/-- Perimeter certificate: `sides` is nonempty, `out` is valid, every side is valid and positive,
and `val out = ratioSum sides.val`. -/
theorem check_perimeter_ok {sides : Slice fraction.Ratio} {out : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_perimeter sides out = .ok ok) :
    ok = true → sides.val ≠ [] ∧ valid out ∧
      (∀ s ∈ sides.val, valid s ∧ 0 < val s) ∧ val out = ratioSum sides.val := by
  intro hok
  subst hok
  unfold mensuration.check_perimeter at h
  simp only at h
  obtain ⟨emp, hemp, h⟩ := bind_ok h
  cases emp with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hne : sides.val ≠ [] := by
      intro hnil
      have : core.slice.Slice.is_empty sides = .ok true := by
        simp [core.slice.Slice.is_empty, hnil]
      rw [this, Result.ok.injEq] at hemp
      cases hemp
    obtain ⟨zout, hzout, h⟩ := bind_ok h
    have ezout := is_zero_ok hzout
    simp only [deref_val] at ezout
    cases zout with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hout : valid out := fun z => by simpa using ezout.mpr z
      obtain ⟨z0, hz0, h⟩ := bind_ok h
      obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
      obtain ⟨opt, hopt, h⟩ := bind_ok h
      cases opt with
      | none => simp at h
      | some total =>
        simp only at h
        obtain ⟨hpos, hvtot, hval⟩ := sum_pos_sides_ok sides.val sides z0 total rfl vz0 hopt
        have eq := same_ok hvtot hout h
        have heq : val total = val out := of_decide_eq_true eq.symm
        refine ⟨hne, hout, hpos, ?_⟩
        rw [← heq, hval, ez0]
        simp

/-- Rectangle area certificate: all three fractions valid, `length > 0`, `width > 0`, and
`area = length * width`. -/
theorem check_rect_area_ok {length width area : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_rect_area length width area = .ok ok) :
    ok = true → valid length ∧ valid width ∧ valid area ∧
      0 < val length ∧ 0 < val width ∧ val area = val length * val width := by
  intro hok
  subst hok
  unfold mensuration.check_rect_area at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hlen : valid length := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hwid : valid width := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have harea : valid area := fun z => by simpa using ez3.mpr z
        obtain ⟨bp1, hbp1, h⟩ := bind_ok h
        cases bp1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hlp : 0 < val length := ((pos_ok hbp1).mp rfl).2
          obtain ⟨bp2, hbp2, h⟩ := bind_ok h
          cases bp2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hwp : 0 < val width := ((pos_ok hbp2).mp rfl).2
            obtain ⟨rl, hrl, h⟩ := bind_ok h
            obtain ⟨vl, el⟩ := clone_ok hlen hrl
            obtain ⟨rw_, hrw, h⟩ := bind_ok h
            obtain ⟨vw, ew⟩ := clone_ok hwid hrw
            obtain ⟨p, hp, h⟩ := bind_ok h
            obtain ⟨vp, ep⟩ := mul_ok vl vw hp
            have eq := same_ok vp harea h
            have heq : val p = val area := of_decide_eq_true eq.symm
            rw [ep, el, ew] at heq
            exact ⟨hlen, hwid, harea, hlp, hwp, heq.symm⟩

/-- Triangle area certificate: all three fractions valid, `base > 0`, `height > 0`, and
`2 * area = base * height`. -/
theorem check_triangle_area_ok {base height area : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_triangle_area base height area = .ok ok) :
    ok = true → valid base ∧ valid height ∧ valid area ∧
      0 < val base ∧ 0 < val height ∧ 2 * val area = val base * val height := by
  intro hok
  subst hok
  unfold mensuration.check_triangle_area at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hbase : valid base := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhei : valid height := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have harea : valid area := fun z => by simpa using ez3.mpr z
        obtain ⟨bp1, hbp1, h⟩ := bind_ok h
        cases bp1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hbp : 0 < val base := ((pos_ok hbp1).mp rfl).2
          obtain ⟨bp2, hbp2, h⟩ := bind_ok h
          cases bp2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hhp : 0 < val height := ((pos_ok hbp2).mp rfl).2
            obtain ⟨two, htwo, h⟩ := bind_ok h
            obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨va, ea⟩ := clone_ok harea hra
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := mul_ok vtwo va hlhs
            obtain ⟨rb, hrb, h⟩ := bind_ok h
            obtain ⟨vb, eb⟩ := clone_ok hbase hrb
            obtain ⟨rh, hrh, h⟩ := bind_ok h
            obtain ⟨vh, eh⟩ := clone_ok hhei hrh
            obtain ⟨rhs, hrhs, h⟩ := bind_ok h
            obtain ⟨vrhs, erhs⟩ := mul_ok vb vh hrhs
            have eq := same_ok vlhs vrhs h
            have heq : val lhs = val rhs := of_decide_eq_true eq.symm
            rw [elhs, erhs, etwo, ea, eb, eh] at heq
            have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
            rw [h2] at heq
            exact ⟨hbase, hhei, harea, hbp, hhp, heq⟩

/-- Trapezoid area certificate: all four fractions valid, `b1 > 0`, `b2 > 0`, `height > 0`, and
`2 * area = (b1 + b2) * height`. -/
theorem check_trapezoid_area_ok {b1 b2 height area : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_trapezoid_area b1 b2 height area = .ok ok) :
    ok = true → valid b1 ∧ valid b2 ∧ valid height ∧ valid area ∧
      0 < val b1 ∧ 0 < val b2 ∧ 0 < val height ∧
      2 * val area = (val b1 + val b2) * val height := by
  intro hok
  subst hok
  unfold mensuration.check_trapezoid_area at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hb1 : valid b1 := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb2 : valid b2 := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hhei : valid height := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have harea : valid area := fun z => by simpa using ez4.mpr z
          obtain ⟨bp1, hbp1, h⟩ := bind_ok h
          cases bp1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hb1p : 0 < val b1 := ((pos_ok hbp1).mp rfl).2
            obtain ⟨bp2, hbp2, h⟩ := bind_ok h
            cases bp2 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hb2p : 0 < val b2 := ((pos_ok hbp2).mp rfl).2
              obtain ⟨bp3, hbp3, h⟩ := bind_ok h
              cases bp3 with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hhp : 0 < val height := ((pos_ok hbp3).mp rfl).2
                obtain ⟨two, htwo, h⟩ := bind_ok h
                obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
                obtain ⟨ra, hra, h⟩ := bind_ok h
                obtain ⟨va, ea⟩ := clone_ok harea hra
                obtain ⟨lhs, hlhs, h⟩ := bind_ok h
                obtain ⟨vlhs, elhs⟩ := mul_ok vtwo va hlhs
                obtain ⟨rb1, hrb1, h⟩ := bind_ok h
                obtain ⟨vb1, eb1⟩ := clone_ok hb1 hrb1
                obtain ⟨rb2, hrb2, h⟩ := bind_ok h
                obtain ⟨vb2, eb2⟩ := clone_ok hb2 hrb2
                obtain ⟨sum_b, hsum_b, h⟩ := bind_ok h
                obtain ⟨vsum_b, esum_b⟩ := add_ok vb1 vb2 hsum_b
                obtain ⟨rh, hrh, h⟩ := bind_ok h
                obtain ⟨vh, eh⟩ := clone_ok hhei hrh
                obtain ⟨rhs, hrhs, h⟩ := bind_ok h
                obtain ⟨vrhs, erhs⟩ := mul_ok vsum_b vh hrhs
                have eq := same_ok vlhs vrhs h
                have heq : val lhs = val rhs := of_decide_eq_true eq.symm
                rw [elhs, erhs, esum_b, etwo, ea, eb1, eb2, eh] at heq
                have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
                rw [h2] at heq
                exact ⟨hb1, hb2, hhei, harea, hb1p, hb2p, hhp, heq⟩

private theorem all_valid_ok (ss : List fraction.Ratio) (s : Slice fraction.Ratio)
    (hss : s.val = ss) (h : mensuration.all_valid s = .ok true) :
    ∀ x ∈ ss, valid x := by
  induction ss generalizing s with
  | nil =>
    intro x hx
    cases hx
  | cons x0 xs ih =>
    rw [mensuration.all_valid.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty s = .ok false := by
        simp [core.slice.Slice.is_empty, hss]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨hd, hhd, h⟩ := bind_ok h
    have hfirst : s.index_usize 0#usize = .ok x0 := by simp [Slice.index_usize, hss]
    rw [hfirst, Result.ok.injEq] at hhd
    subst hhd
    obtain ⟨z, hz, h⟩ := bind_ok h
    have ez := is_zero_ok hz
    simp only [deref_val] at ez
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hx0 : valid x0 := fun zz => by simpa using ez.mpr zz
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          s { start := 1#usize } = .ok (s.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hss]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs : (s.drop 1#usize).val = xs := by simp [hss]
      have hrest := ih (s.drop 1#usize) hxs h
      intro y hy
      rcases List.mem_cons.mp hy with rfl | hy'
      · exact hx0
      · exact hrest y hy'

private theorem shoelace_rec_ok (xs_ ys_ : List fraction.Ratio) (xs ys : Slice fraction.Ratio)
    (x0 y0 acc res : fraction.Ratio)
    (hxs : xs.val = xs_) (hys : ys.val = ys_)
    (hlen : xs_.length = ys_.length) (hne : xs_ ≠ [])
    (hvxs : ∀ x ∈ xs_, valid x) (hvys : ∀ y ∈ ys_, valid y)
    (hx0 : valid x0) (hy0 : valid y0) (hacc : valid acc)
    (h : mensuration.shoelace_rec xs ys x0 y0 acc = .ok res) :
    valid res ∧ val res = val acc + shoelaceSum (val x0) (val y0) xs_ ys_ := by
  induction xs_ generalizing ys_ xs ys acc with
  | nil => contradiction
  | cons x1 xs_rest ih =>
    cases xs_rest with
    | nil =>
      rcases ys_ with _ | ⟨y1, ys_rest⟩
      · simp at hlen
      · rcases ys_rest with _ | ⟨y2, ys_rest2⟩
        · rw [mensuration.shoelace_rec.eq_def] at h
          have hlen_le : Slice.len xs ≤ 1#usize := by
            by_contra hgt
            have h1 : (1#usize).val < (Slice.len xs).val := by scalar_tac
            simp [Slice.len, hxs] at h1
          simp only [hlen_le, ite_true] at h
          obtain ⟨ex, hex, h⟩ := bind_ok h
          have hex_false : ex = false := by
            have : core.slice.Slice.is_empty xs = .ok false := by
              simp [core.slice.Slice.is_empty, hxs]
            rw [this, Result.ok.injEq] at hex
            exact hex.symm
          subst hex_false
          simp only [Bool.false_eq_true, ite_false] at h
          obtain ⟨ey, hey, h⟩ := bind_ok h
          have hey_false : ey = false := by
            have : core.slice.Slice.is_empty ys = .ok false := by
              simp [core.slice.Slice.is_empty, hys]
            rw [this, Result.ok.injEq] at hey
            exact hey.symm
          subst hey_false
          simp only [Bool.false_eq_true, ite_false] at h
          have hx1 : valid x1 := hvxs x1 (by simp)
          have hy1 : valid y1 := hvys y1 (by simp)
          obtain ⟨rx1, hrx1, h⟩ := bind_ok h
          have hfx : xs.index_usize 0#usize = .ok x1 := by simp [Slice.index_usize, hxs]
          rw [hfx, Result.ok.injEq] at hrx1
          subst hrx1
          obtain ⟨cx1, hcx1, h⟩ := bind_ok h
          obtain ⟨vx1, ex1⟩ := clone_ok hx1 hcx1
          obtain ⟨cy0, hcy0, h⟩ := bind_ok h
          obtain ⟨vy0, ey0⟩ := clone_ok hy0 hcy0
          obtain ⟨p1, hp1, h⟩ := bind_ok h
          obtain ⟨vp1, ep1⟩ := mul_ok vx1 vy0 hp1
          obtain ⟨cx0, hcx0, h⟩ := bind_ok h
          obtain ⟨vx0, ex0⟩ := clone_ok hx0 hcx0
          obtain ⟨ry1, hry1, h⟩ := bind_ok h
          have hfy : ys.index_usize 0#usize = .ok y1 := by simp [Slice.index_usize, hys]
          rw [hfy, Result.ok.injEq] at hry1
          subst hry1
          obtain ⟨cy1, hcy1, h⟩ := bind_ok h
          obtain ⟨vy1, ey1⟩ := clone_ok hy1 hcy1
          obtain ⟨p2, hp2, h⟩ := bind_ok h
          obtain ⟨vp2, ep2⟩ := mul_ok vx0 vy1 hp2
          obtain ⟨term, hterm, h⟩ := bind_ok h
          obtain ⟨vterm, eterm⟩ := sub_ok vp1 vp2 hterm
          obtain ⟨vout, eout⟩ := add_ok hacc vterm h
          refine ⟨vout, ?_⟩
          rw [eout, eterm, ep1, ep2, ex1, ey0, ex0, ey1]
          simp [shoelaceSum]
        · simp at hlen
    | cons x2 xs_tail =>
      rcases ys_ with _ | ⟨y1, ys_rest⟩
      · simp at hlen
      · rcases ys_rest with _ | ⟨y2, ys_tail⟩
        · simp at hlen
        · rw [mensuration.shoelace_rec.eq_def] at h
          have hlen_nle : ¬ (Slice.len xs ≤ 1#usize) := by
            intro hle
            have h1 : (Slice.len xs).val ≤ (1#usize).val := by scalar_tac
            simp [Slice.len, hxs] at h1
          simp only [hlen_nle, ite_false] at h
          have hlen_ynle : ¬ (Slice.len ys ≤ 1#usize) := by
            intro hle
            have h1 : (Slice.len ys).val ≤ (1#usize).val := by scalar_tac
            simp [Slice.len, hys] at h1
          simp only [hlen_ynle, ite_false] at h
          have hx1 : valid x1 := hvxs x1 (by simp)
          have hx2 : valid x2 := hvxs x2 (by simp)
          have hy1 : valid y1 := hvys y1 (by simp)
          have hy2 : valid y2 := hvys y2 (by simp)
          obtain ⟨rx1, hrx1, h⟩ := bind_ok h
          have hfx0 : xs.index_usize 0#usize = .ok x1 := by simp [Slice.index_usize, hxs]
          rw [hfx0, Result.ok.injEq] at hrx1
          subst hrx1
          obtain ⟨cx1, hcx1, h⟩ := bind_ok h
          obtain ⟨vx1, ex1⟩ := clone_ok hx1 hcx1
          obtain ⟨ry2, hry2, h⟩ := bind_ok h
          have hy2_b : (1#usize).val < ys.length := by simp [Slice.length, hys]
          have hy2_eq := ok_of_spec (Slice.index_usize_spec ys 1#usize hy2_b) hry2
          have hy2_val : (ys.val[(1#usize).val]'hy2_b) = y2 := by simp [hys]
          rw [hy2_val] at hy2_eq
          subst ry2
          obtain ⟨cy2, hcy2, h⟩ := bind_ok h
          obtain ⟨vy2, ey2⟩ := clone_ok hy2 hcy2
          obtain ⟨p1, hp1, h⟩ := bind_ok h
          obtain ⟨vp1, ep1⟩ := mul_ok vx1 vy2 hp1
          obtain ⟨rx2, hrx2, h⟩ := bind_ok h
          have hx2_b : (1#usize).val < xs.length := by simp [Slice.length, hxs]
          have hx2_eq := ok_of_spec (Slice.index_usize_spec xs 1#usize hx2_b) hrx2
          have hx2_val : (xs.val[(1#usize).val]'hx2_b) = x2 := by simp [hxs]
          rw [hx2_val] at hx2_eq
          subst rx2
          obtain ⟨cx2, hcx2, h⟩ := bind_ok h
          obtain ⟨vx2, ex2⟩ := clone_ok hx2 hcx2
          obtain ⟨ry1, hry1, h⟩ := bind_ok h
          have hfy0 : ys.index_usize 0#usize = .ok y1 := by simp [Slice.index_usize, hys]
          rw [hfy0, Result.ok.injEq] at hry1
          subst hry1
          obtain ⟨cy1, hcy1, h⟩ := bind_ok h
          obtain ⟨vy1, ey1⟩ := clone_ok hy1 hcy1
          obtain ⟨p2, hp2, h⟩ := bind_ok h
          obtain ⟨vp2, ep2⟩ := mul_ok vx2 vy1 hp2
          obtain ⟨term, hterm, h⟩ := bind_ok h
          obtain ⟨vterm, eterm⟩ := sub_ok vp1 vp2 hterm
          obtain ⟨xs_tail_s, hxs_tail, h⟩ := bind_ok h
          have hxdrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
          rw [hxdrop, Result.ok.injEq] at hxs_tail
          subst hxs_tail
          obtain ⟨ys_tail_s, hys_tail, h⟩ := bind_ok h
          have hydrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              ys { start := 1#usize } = .ok (ys.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hys]
          rw [hydrop, Result.ok.injEq] at hys_tail
          subst hys_tail
          obtain ⟨next, hnext, h⟩ := bind_ok h
          obtain ⟨vnext, enext⟩ := add_ok hacc vterm hnext
          have hxs' : (xs.drop 1#usize).val = x2 :: xs_tail := by simp [hxs]
          have hys' : (ys.drop 1#usize).val = y2 :: ys_tail := by simp [hys]
          have hlen' : (x2 :: xs_tail).length = (y2 :: ys_tail).length := by
            simp at hlen; simpa using hlen
          have hvxs' : ∀ x ∈ x2 :: xs_tail, valid x := fun x hx => hvxs x (by simp [hx])
          have hvys' : ∀ y ∈ y2 :: ys_tail, valid y := fun y hy => hvys y (by simp [hy])
          obtain ⟨vres, eres⟩ := ih (y2 :: ys_tail) (xs.drop 1#usize) (ys.drop 1#usize) next
            hxs' hys' hlen' (by simp) hvxs' hvys' vnext h
          refine ⟨vres, ?_⟩
          rw [eres, enext, eterm, ep1, ep2, ex1, ey2, ex2, ey1]
          simp only [shoelaceSum]
          ring

/-- Shoelace polygon area certificate: equal lengths `≥ 3`, all coordinates and `area` valid,
and `2 * val area = |shoelaceTotal xs.val ys.val|`. -/
theorem check_shoelace_area_ok {xs ys : Slice fraction.Ratio} {area : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_shoelace_area xs ys area = .ok ok) :
    ok = true → xs.val.length = ys.val.length ∧ 3 ≤ xs.val.length ∧ valid area ∧
      (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
      2 * val area = |shoelaceTotal xs.val ys.val| := by
  intro hok
  subst hok
  unfold mensuration.check_shoelace_area at h
  simp only at h
  by_cases hne : Slice.len xs ≠ Slice.len ys
  · simp [hne] at h
  · simp only [bne_iff_ne, hne, ite_false] at h
    have hlen : xs.val.length = ys.val.length := by
      have heq : Slice.len xs = Slice.len ys := not_not.mp hne
      have hv := congrArg UScalar.val heq
      simpa [Slice.len] using hv
    by_cases hlt3 : Slice.len xs < 3#usize
    · simp [hlt3] at h
    · simp only [hlt3, ite_false] at h
      have h3 : 3 ≤ xs.val.length := by
        have hv : (3#usize).val ≤ (Slice.len xs).val := by scalar_tac
        simpa [Slice.len] using hv
      obtain ⟨za, hza, h⟩ := bind_ok h
      have eza := is_zero_ok hza
      simp only [deref_val] at eza
      cases za with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have harea : valid area := fun z => by simpa using eza.mpr z
        obtain ⟨avx, havx, h⟩ := bind_ok h
        cases avx with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hvxs : ∀ x ∈ xs.val, valid x := all_valid_ok xs.val xs rfl havx
          obtain ⟨avy, havy, h⟩ := bind_ok h
          cases avy with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hvys : ∀ y ∈ ys.val, valid y := all_valid_ok ys.val ys rfl havy
            have hxs_ne : xs.val ≠ [] := by
              intro hnil
              simp [hnil] at h3
            have hx0_b : (0#usize).val < xs.length := by simp [Slice.length]; omega
            have hy0_b : (0#usize).val < ys.length := by simp [Slice.length]; omega
            obtain ⟨x0, hx0, h⟩ := bind_ok h
            have ex0 := ok_of_spec (Slice.index_usize_spec xs 0#usize hx0_b) hx0
            obtain ⟨y0, hy0, h⟩ := bind_ok h
            have ey0 := ok_of_spec (Slice.index_usize_spec ys 0#usize hy0_b) hy0
            have hx0_val : valid x0 := by
              rw [ex0]
              exact hvxs _ (List.getElem_mem hx0_b)
            have hy0_val : valid y0 := by
              rw [ey0]
              exact hvys _ (List.getElem_mem hy0_b)
            obtain ⟨z0, hz0, h⟩ := bind_ok h
            obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
            obtain ⟨ssum, hssum, h⟩ := bind_ok h
            obtain ⟨vssum, essum⟩ :=
              shoelace_rec_ok xs.val ys.val xs ys x0 y0 z0 ssum rfl rfl hlen hxs_ne
                hvxs hvys hx0_val hy0_val vz0 hssum
            obtain ⟨two, htwo, h⟩ := bind_ok h
            obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨va, ea⟩ := clone_ok harea hra
            obtain ⟨two_area, hta, h⟩ := bind_ok h
            obtain ⟨vta, eta⟩ := mul_ok vtwo va hta
            have habs := (check_abs_ok h).mp rfl
            have h2a : val two_area = 2 * val area := by
              rw [eta, etwo, ea]
              simp
            have htot : val ssum = shoelaceTotal xs.val ys.val := by
              rcases hxs_c : xs.val with _ | ⟨x_hd, xs_tl⟩
              · simp [hxs_c] at hxs_ne
              · rcases hys_c : ys.val with _ | ⟨y_hd, ys_tl⟩
                · simp [hxs_c, hys_c] at hlen
                · have hx_hd : x0 = x_hd := by
                    rw [ex0]
                    simp [hxs_c]
                  have hy_hd : y0 = y_hd := by
                    rw [ey0]
                    simp [hys_c]
                  rw [essum, ez0, hx_hd, hy_hd]
                  simp [shoelaceTotal, hxs_c, hys_c]
            refine ⟨hlen, h3, harea, hvxs, hvys, ?_⟩
            rw [← h2a, ← htot]
            exact habs.2.2

/-- Prism volume certificate: all three fractions valid, `base_area > 0`, `height > 0`, and
`volume = base_area * height`. -/
theorem check_prism_volume_ok {base_area height volume : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_prism_volume base_area height volume = .ok ok) :
    ok = true → valid base_area ∧ valid height ∧ valid volume ∧
      0 < val base_area ∧ 0 < val height ∧ val volume = val base_area * val height := by
  intro hok
  subst hok
  unfold mensuration.check_prism_volume at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hba : valid base_area := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhei : valid height := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hvol : valid volume := fun z => by simpa using ez3.mpr z
        obtain ⟨bp1, hbp1, h⟩ := bind_ok h
        cases bp1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hbap : 0 < val base_area := ((pos_ok hbp1).mp rfl).2
          obtain ⟨bp2, hbp2, h⟩ := bind_ok h
          cases bp2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hhp : 0 < val height := ((pos_ok hbp2).mp rfl).2
            obtain ⟨rba, hrba, h⟩ := bind_ok h
            obtain ⟨vba, eba⟩ := clone_ok hba hrba
            obtain ⟨rh, hrh, h⟩ := bind_ok h
            obtain ⟨vh, eh⟩ := clone_ok hhei hrh
            obtain ⟨p, hp, h⟩ := bind_ok h
            obtain ⟨vp, ep⟩ := mul_ok vba vh hp
            have eq := same_ok vp hvol h
            have heq : val p = val volume := of_decide_eq_true eq.symm
            rw [ep, eba, eh] at heq
            exact ⟨hba, hhei, hvol, hbap, hhp, heq.symm⟩

/-- Rectangular box surface area certificate: all four fractions valid, `l > 0`, `w > 0`, `h > 0`,
and `sa = 2 * (l * w + l * h + w * h)`. -/
theorem check_box_surface_area_ok {l w h sa : fraction.Ratio} {ok : Bool}
    (hk : mensuration.check_box_surface_area l w h sa = .ok ok) :
    ok = true → valid l ∧ valid w ∧ valid h ∧ valid sa ∧
      0 < val l ∧ 0 < val w ∧ 0 < val h ∧
      val sa = 2 * (val l * val w + val l * val h + val w * val h) := by
  intro hok
  subst hok
  unfold mensuration.check_box_surface_area at hk
  simp only at hk
  obtain ⟨z1, hz1, hk⟩ := bind_ok hk
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at hk
  | false =>
    simp only [Bool.false_eq_true, ite_false] at hk
    have hl : valid l := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, hk⟩ := bind_ok hk
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at hk
    | false =>
      simp only [Bool.false_eq_true, ite_false] at hk
      have hw : valid w := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, hk⟩ := bind_ok hk
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at hk
      | false =>
        simp only [Bool.false_eq_true, ite_false] at hk
        have hh : valid h := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, hk⟩ := bind_ok hk
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at hk
        | false =>
          simp only [Bool.false_eq_true, ite_false] at hk
          have hsa : valid sa := fun z => by simpa using ez4.mpr z
          obtain ⟨bp1, hbp1, hk⟩ := bind_ok hk
          cases bp1 with
          | false => simp at hk
          | true =>
            simp only [ite_true] at hk
            have hlp : 0 < val l := ((pos_ok hbp1).mp rfl).2
            obtain ⟨bp2, hbp2, hk⟩ := bind_ok hk
            cases bp2 with
            | false => simp at hk
            | true =>
              simp only [ite_true] at hk
              have hwp : 0 < val w := ((pos_ok hbp2).mp rfl).2
              obtain ⟨bp3, hbp3, hk⟩ := bind_ok hk
              cases bp3 with
              | false => simp at hk
              | true =>
                simp only [ite_true] at hk
                have hhp : 0 < val h := ((pos_ok hbp3).mp rfl).2
                obtain ⟨two, htwo, hk⟩ := bind_ok hk
                obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
                obtain ⟨rl1, hrl1, hk⟩ := bind_ok hk
                obtain ⟨vl1, el1⟩ := clone_ok hl hrl1
                obtain ⟨rw1, hrw1, hk⟩ := bind_ok hk
                obtain ⟨vw1, ew1⟩ := clone_ok hw hrw1
                obtain ⟨plw, hplw, hk⟩ := bind_ok hk
                obtain ⟨vplw, eplw⟩ := mul_ok vl1 vw1 hplw
                obtain ⟨rh1, hrh1, hk⟩ := bind_ok hk
                obtain ⟨vh1, eh1⟩ := clone_ok hh hrh1
                obtain ⟨plh, hplh, hk⟩ := bind_ok hk
                obtain ⟨vplh, eplh⟩ := mul_ok vl1 vh1 hplh
                obtain ⟨s1, hs1, hk⟩ := bind_ok hk
                obtain ⟨vs1, es1⟩ := add_ok vplw vplh hs1
                obtain ⟨pwh, hpwh, hk⟩ := bind_ok hk
                obtain ⟨vpwh, epwh⟩ := mul_ok vw1 vh1 hpwh
                obtain ⟨s2, hs2, hk⟩ := bind_ok hk
                obtain ⟨vs2, es2⟩ := add_ok vs1 vpwh hs2
                obtain ⟨lhs, hlhs, hk⟩ := bind_ok hk
                obtain ⟨vlhs, elhs⟩ := mul_ok vtwo vs2 hlhs
                have eq := same_ok vlhs hsa hk
                have heq : val lhs = val sa := of_decide_eq_true eq.symm
                rw [elhs, etwo, es2, es1, eplw, eplh, epwh, el1, ew1, eh1] at heq
                have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
                rw [h2] at heq
                exact ⟨hl, hw, hh, hsa, hlp, hwp, hhp, heq.symm⟩

/-- Pyramid / cone volume certificate: all three fractions valid, `base_area > 0`, `height > 0`,
and `3 * volume = base_area * height`. -/
theorem check_pyramid_volume_ok {base_area height volume : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_pyramid_volume base_area height volume = .ok ok) :
    ok = true → valid base_area ∧ valid height ∧ valid volume ∧
      0 < val base_area ∧ 0 < val height ∧ 3 * val volume = val base_area * val height := by
  intro hok
  subst hok
  unfold mensuration.check_pyramid_volume at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hba : valid base_area := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhei : valid height := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hvol : valid volume := fun z => by simpa using ez3.mpr z
        obtain ⟨bp1, hbp1, h⟩ := bind_ok h
        cases bp1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hbap : 0 < val base_area := ((pos_ok hbp1).mp rfl).2
          obtain ⟨bp2, hbp2, h⟩ := bind_ok h
          cases bp2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hhp : 0 < val height := ((pos_ok hbp2).mp rfl).2
            obtain ⟨three, hthree, h⟩ := bind_ok h
            obtain ⟨vthree, ethree⟩ := from_u128_pair_ok (by decide) hthree
            obtain ⟨rv, hrv, h⟩ := bind_ok h
            obtain ⟨vv, ev⟩ := clone_ok hvol hrv
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := mul_ok vthree vv hlhs
            obtain ⟨rba, hrba, h⟩ := bind_ok h
            obtain ⟨vba, eba⟩ := clone_ok hba hrba
            obtain ⟨rh, hrh, h⟩ := bind_ok h
            obtain ⟨vh, eh⟩ := clone_ok hhei hrh
            obtain ⟨rhs, hrhs, h⟩ := bind_ok h
            obtain ⟨vrhs, erhs⟩ := mul_ok vba vh hrhs
            have eq := same_ok vlhs vrhs h
            have heq : val lhs = val rhs := of_decide_eq_true eq.symm
            rw [elhs, erhs, ethree, ev, eba, eh] at heq
            have h3 : ((3#u128).val : ℚ) / ((1#u128).val : ℚ) = 3 := by simp
            rw [h3] at heq
            exact ⟨hba, hhei, hvol, hbap, hhp, heq⟩

/-- Circle π-coefficient certificate: `radius > 0`, all fractions valid, `circ_pi = 2 * radius`,
and `area_pi = radius * radius`. -/
theorem check_circle_measure_ok {radius circ_pi area_pi : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_circle_measure radius circ_pi area_pi = .ok ok) :
    ok = true → valid radius ∧ valid circ_pi ∧ valid area_pi ∧ 0 < val radius ∧
      val circ_pi = 2 * val radius ∧ val area_pi = val radius * val radius := by
  intro hok
  subst hok
  unfold mensuration.check_circle_measure at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrad : valid radius := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hcirc : valid circ_pi := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have harea : valid area_pi := fun z => by simpa using ez3.mpr z
        obtain ⟨bp, hbp, h⟩ := bind_ok h
        cases bp with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hpos : 0 < val radius := ((pos_ok hbp).mp rfl).2
          obtain ⟨two, htwo, h⟩ := bind_ok h
          obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hrad hrr
          obtain ⟨p2r, hp2r, h⟩ := bind_ok h
          obtain ⟨vp2r, ep2r⟩ := mul_ok vtwo vr hp2r
          obtain ⟨bc, hbc, h⟩ := bind_ok h
          obtain ⟨pr2, hpr2, h⟩ := bind_ok h
          obtain ⟨vpr2, epr2⟩ := mul_ok vr vr hpr2
          obtain ⟨ba, hba, h⟩ := bind_ok h
          cases bc with
          | false => simp at h
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have ec := same_ok vp2r hcirc hbc
            have ea := same_ok vpr2 harea hba
            have hcirc_eq : val p2r = val circ_pi := of_decide_eq_true ec.symm
            have harea_eq : val pr2 = val area_pi := of_decide_eq_true ea.symm
            rw [ep2r, etwo, er] at hcirc_eq
            rw [epr2, er] at harea_eq
            have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
            rw [h2] at hcirc_eq
            exact ⟨hrad, hcirc, harea, hpos, hcirc_eq.symm, harea_eq.symm⟩

/-- Right-cylinder π-coefficient certificate: `radius > 0`, `height > 0`, all fractions valid,
`vol_pi = radius^2 * height`, and `sa_pi = 2 * (radius^2 + radius * height)`. -/
theorem check_cylinder_measure_ok {radius height vol_pi sa_pi : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_cylinder_measure radius height vol_pi sa_pi = .ok ok) :
    ok = true → valid radius ∧ valid height ∧ valid vol_pi ∧ valid sa_pi ∧
      0 < val radius ∧ 0 < val height ∧
      val vol_pi = val radius * val radius * val height ∧
      val sa_pi = 2 * (val radius * val radius + val radius * val height) := by
  intro hok
  subst hok
  unfold mensuration.check_cylinder_measure at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrad : valid radius := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhei : valid height := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hvol : valid vol_pi := fun z => by simpa using ez3.mpr z
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hsa : valid sa_pi := fun z => by simpa using ez4.mpr z
          obtain ⟨bp1, hbp1, h⟩ := bind_ok h
          cases bp1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hrp : 0 < val radius := ((pos_ok hbp1).mp rfl).2
            obtain ⟨bp2, hbp2, h⟩ := bind_ok h
            cases bp2 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hhp : 0 < val height := ((pos_ok hbp2).mp rfl).2
              obtain ⟨rr, hrr, h⟩ := bind_ok h
              obtain ⟨vr, er⟩ := clone_ok hrad hrr
              obtain ⟨r2, hr2, h⟩ := bind_ok h
              obtain ⟨vr2, er2⟩ := mul_ok vr vr hr2
              obtain ⟨cr2, hcr2, h⟩ := bind_ok h
              obtain ⟨vcr2, ecr2⟩ := clone_ok vr2 hcr2
              obtain ⟨rh, hrh, h⟩ := bind_ok h
              obtain ⟨vh, eh⟩ := clone_ok hhei hrh
              obtain ⟨r2h, hr2h, h⟩ := bind_ok h
              obtain ⟨vr2h, er2h⟩ := mul_ok vcr2 vh hr2h
              obtain ⟨bv, hbv, h⟩ := bind_ok h
              obtain ⟨two, htwo, h⟩ := bind_ok h
              obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
              obtain ⟨prh, hprh, h⟩ := bind_ok h
              obtain ⟨vprh, eprh⟩ := mul_ok vr vh hprh
              obtain ⟨sum_, hsum, h⟩ := bind_ok h
              obtain ⟨vsum, esum⟩ := add_ok vr2 vprh hsum
              obtain ⟨psa, hpsa, h⟩ := bind_ok h
              obtain ⟨vpsa, epsa⟩ := mul_ok vtwo vsum hpsa
              obtain ⟨bs, hbs, h⟩ := bind_ok h
              cases bv with
              | false => simp at h
              | true =>
                simp only [ite_true, Result.ok.injEq] at h
                subst h
                have ev := same_ok vr2h hvol hbv
                have es := same_ok vpsa hsa hbs
                have hvol_eq : val r2h = val vol_pi := of_decide_eq_true ev.symm
                have hsa_eq : val psa = val sa_pi := of_decide_eq_true es.symm
                rw [er2h, ecr2, er2, er, eh] at hvol_eq
                rw [epsa, etwo, esum, er2, eprh, er, eh] at hsa_eq
                have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
                rw [h2] at hsa_eq
                exact ⟨hrad, hhei, hvol, hsa, hrp, hhp, hvol_eq.symm, hsa_eq.symm⟩

/-- Right-cone volume π-coefficient certificate: `radius > 0`, `height > 0`, all fractions valid,
and `3 * vol_pi = radius^2 * height`. -/
theorem check_cone_volume_pi_ok {radius height vol_pi : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_cone_volume_pi radius height vol_pi = .ok ok) :
    ok = true → valid radius ∧ valid height ∧ valid vol_pi ∧
      0 < val radius ∧ 0 < val height ∧
      3 * val vol_pi = val radius * val radius * val height := by
  intro hok
  subst hok
  unfold mensuration.check_cone_volume_pi at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrad : valid radius := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhei : valid height := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hvol : valid vol_pi := fun z => by simpa using ez3.mpr z
        obtain ⟨bp1, hbp1, h⟩ := bind_ok h
        cases bp1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hrp : 0 < val radius := ((pos_ok hbp1).mp rfl).2
          obtain ⟨bp2, hbp2, h⟩ := bind_ok h
          cases bp2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hhp : 0 < val height := ((pos_ok hbp2).mp rfl).2
            obtain ⟨three, hthree, h⟩ := bind_ok h
            obtain ⟨vthree, ethree⟩ := from_u128_pair_ok (by decide) hthree
            obtain ⟨rv, hrv, h⟩ := bind_ok h
            obtain ⟨vv, ev⟩ := clone_ok hvol hrv
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := mul_ok vthree vv hlhs
            obtain ⟨rr, hrr, h⟩ := bind_ok h
            obtain ⟨vr, er⟩ := clone_ok hrad hrr
            obtain ⟨r2, hr2, h⟩ := bind_ok h
            obtain ⟨vr2, er2⟩ := mul_ok vr vr hr2
            obtain ⟨rh, hrh, h⟩ := bind_ok h
            obtain ⟨vh, eh⟩ := clone_ok hhei hrh
            obtain ⟨rhs, hrhs, h⟩ := bind_ok h
            obtain ⟨vrhs, erhs⟩ := mul_ok vr2 vh hrhs
            have eq := same_ok vlhs vrhs h
            have heq : val lhs = val rhs := of_decide_eq_true eq.symm
            rw [elhs, erhs, ethree, ev, er2, er, eh] at heq
            have h3 : ((3#u128).val : ℚ) / ((1#u128).val : ℚ) = 3 := by simp
            rw [h3] at heq
            exact ⟨hrad, hhei, hvol, hrp, hhp, heq⟩

/-- Sphere π-coefficient certificate: `radius > 0`, all fractions valid,
`3 * vol_pi = 4 * radius^3`, and `sa_pi = 4 * radius^2`. -/
theorem check_sphere_measure_ok {radius vol_pi sa_pi : fraction.Ratio} {ok : Bool}
    (h : mensuration.check_sphere_measure radius vol_pi sa_pi = .ok ok) :
    ok = true → valid radius ∧ valid vol_pi ∧ valid sa_pi ∧ 0 < val radius ∧
      3 * val vol_pi = 4 * val radius * val radius * val radius ∧
      val sa_pi = 4 * val radius * val radius := by
  intro hok
  subst hok
  unfold mensuration.check_sphere_measure at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrad : valid radius := fun z => by simpa using ez1.mpr z
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hvol : valid vol_pi := fun z => by simpa using ez2.mpr z
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hsa : valid sa_pi := fun z => by simpa using ez3.mpr z
        obtain ⟨bp, hbp, h⟩ := bind_ok h
        cases bp with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hrp : 0 < val radius := ((pos_ok hbp).mp rfl).2
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hrad hrr
          obtain ⟨r2, hr2, h⟩ := bind_ok h
          obtain ⟨vr2, er2⟩ := mul_ok vr vr hr2
          obtain ⟨cr2, hcr2, h⟩ := bind_ok h
          obtain ⟨vcr2, ecr2⟩ := clone_ok vr2 hcr2
          obtain ⟨r3, hr3, h⟩ := bind_ok h
          obtain ⟨vr3, er3⟩ := mul_ok vcr2 vr hr3
          obtain ⟨three, hthree, h⟩ := bind_ok h
          obtain ⟨vthree, ethree⟩ := from_u128_pair_ok (by decide) hthree
          obtain ⟨rv, hrv, h⟩ := bind_ok h
          obtain ⟨vv, ev⟩ := clone_ok hvol hrv
          obtain ⟨lhs, hlhs, h⟩ := bind_ok h
          obtain ⟨vlhs, elhs⟩ := mul_ok vthree vv hlhs
          obtain ⟨four, hfour, h⟩ := bind_ok h
          obtain ⟨vfour, efour⟩ := from_u128_pair_ok (by decide) hfour
          obtain ⟨rhs, hrhs, h⟩ := bind_ok h
          obtain ⟨vrhs, erhs⟩ := mul_ok vfour vr3 hrhs
          obtain ⟨bv, hbv, h⟩ := bind_ok h
          obtain ⟨psa, hpsa, h⟩ := bind_ok h
          obtain ⟨vpsa, epsa⟩ := mul_ok vfour vr2 hpsa
          obtain ⟨bs, hbs, h⟩ := bind_ok h
          cases bv with
          | false => simp at h
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have ev_ := same_ok vlhs vrhs hbv
            have es_ := same_ok vpsa hsa hbs
            have hvol_eq : val lhs = val rhs := of_decide_eq_true ev_.symm
            have hsa_eq : val psa = val sa_pi := of_decide_eq_true es_.symm
            rw [elhs, erhs, ethree, ev, efour, er3, ecr2, er2, er] at hvol_eq
            rw [epsa, efour, er2, er] at hsa_eq
            have h3 : ((3#u128).val : ℚ) / ((1#u128).val : ℚ) = 3 := by simp
            have h4 : ((4#u128).val : ℚ) / ((1#u128).val : ℚ) = 4 := by simp
            rw [h3, h4] at hvol_eq
            rw [h4] at hsa_eq
            refine ⟨hrad, hvol, hsa, hrp, ?_, ?_⟩
            · linarith
            · linarith

#print axioms check_perimeter_ok
#print axioms check_rect_area_ok
#print axioms check_triangle_area_ok
#print axioms check_trapezoid_area_ok
#print axioms check_shoelace_area_ok
#print axioms check_prism_volume_ok
#print axioms check_box_surface_area_ok
#print axioms check_pyramid_volume_ok
#print axioms check_circle_measure_ok
#print axioms check_cylinder_measure_ok
#print axioms check_cone_volume_pi_ok
#print axioms check_sphere_measure_ok
end TeacherKit.Mensuration

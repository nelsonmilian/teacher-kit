import Order

/-! Exactness of the kit's standalone bounded interval membership, compound set operation,
arithmetic/geometric sequence, simple/compound interest, function-table single-valuedness,
average rate of change, and affine-model checkers (`school/series.rs`). -/

namespace TeacherKit.Series
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic
  TeacherKit.Order

/-- Pure truth-table semantics of `series.SetOp`. -/
def setOpHolds (op : series.SetOp) (in_a in_b : Bool) : Bool :=
  match op with
  | .Union => in_a || in_b
  | .Intersect => in_a && in_b
  | .Diff => in_a && !in_b

private theorem pow_ratio_rec (n : Nat) (r : fraction.Ratio) (k : U32) (p : fraction.Ratio)
    (hr : valid r) (hk : k.val = n) (h : series.pow_ratio r k = .ok p) :
    valid p ∧ val p = (val r) ^ n := by
  induction n generalizing k p with
  | zero =>
    rw [series.pow_ratio.eq_def] at h
    have hk0 : k = 0#u32 := UScalar.eq_of_val_eq (by simpa using hk)
    simp only [hk0, ite_true] at h
    obtain ⟨vp, ep⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) h
    refine ⟨vp, ?_⟩
    rw [ep]
    norm_num
  | succ n ih =>
    rw [series.pow_ratio.eq_def] at h
    have hk_ne : k ≠ 0#u32 := fun heq => by subst heq; simp at hk
    simp only [hk_ne, ite_false] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    obtain ⟨vr1, er1⟩ := clone_ok hr hr1
    obtain ⟨prev_k, hpk, h⟩ := bind_ok h
    have hpk_val : prev_k.val = n := by
      have sp := ok_of_spec (U32.sub_spec (by scalar_tac)) hpk
      scalar_tac
    obtain ⟨rec_p, hrec, h⟩ := bind_ok h
    obtain ⟨vrec, erec⟩ := ih prev_k rec_p hpk_val hrec
    obtain ⟨vp, ep⟩ := mul_ok vr1 vrec h
    refine ⟨vp, ?_⟩
    rw [ep, er1, erec, pow_succ]
    ring

/-- Recursive rational power certificate: `pow_ratio r k` returns a valid fraction equal to
`(val r) ^ k.val`. -/
private theorem pow_ratio_ok {r p : fraction.Ratio} {k : U32} (hr : valid r)
    (h : series.pow_ratio r k = .ok p) : valid p ∧ val p = (val r) ^ k.val :=
  pow_ratio_rec k.val r k p hr rfl h

private theorem all_valid_ok (ls : List fraction.Ratio) (xs : Slice fraction.Ratio)
    (hxs : xs.val = ls) (h : series.all_valid xs = .ok true) :
    ∀ x ∈ ls, valid x := by
  induction ls generalizing xs with
  | nil =>
    intro x hx
    cases hx
  | cons x rest ih =>
    rw [series.all_valid.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty xs = .ok false := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨x', hx', h⟩ := bind_ok h
    have hfirst : xs.index_usize 0#usize = .ok x := by simp [Slice.index_usize, hxs]
    rw [hfirst, Result.ok.injEq] at hx'
    subst hx'
    obtain ⟨z, hz, h⟩ := bind_ok h
    have ez := is_zero_ok hz
    simp only [deref_val] at ez
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hvx : valid x := fun zx => by simpa using ez.mpr zx
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hsub : (xs.drop 1#usize).val = rest := by simp [hxs]
      have ih_res := ih (xs.drop 1#usize) hsub h
      intro y hy
      rcases List.mem_cons.mp hy with rfl | hmem
      · exact hvx
      · exact ih_res y hmem

private theorem pair_consistent_ok (lxs : List fraction.Ratio)
    (x0 y0 : fraction.Ratio) (xs ys : Slice fraction.Ratio) (lys : List fraction.Ratio)
    (hx0 : valid x0) (hy0 : valid y0)
    (hxs : xs.val = lxs) (hys : ys.val = lys) (hlen : lxs.length = lys.length)
    (hvx : ∀ c ∈ lxs, valid c) (hvy : ∀ c ∈ lys, valid c)
    (h : series.pair_consistent x0 y0 xs ys = .ok true) :
    ∀ k (hk : k < lxs.length), val x0 = val (lxs[k]'hk) →
      val y0 = val (lys[k]'(by omega)) := by
  induction lxs generalizing xs ys lys with
  | nil =>
    intro k hk
    cases hk
  | cons x rxs ih =>
    cases lys with
    | nil => simp at hlen
    | cons y rys =>
      simp only [List.length_cons, Nat.succ.injEq] at hlen
      rw [series.pair_consistent.eq_def] at h
      obtain ⟨b, hb, h⟩ := bind_ok h
      have hb0 : b = false := by
        have : core.slice.Slice.is_empty xs = .ok false := by
          simp [core.slice.Slice.is_empty, hxs]
        rw [this, Result.ok.injEq] at hb
        exact hb.symm
      subst hb0
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨x', hx', h⟩ := bind_ok h
      have hfx : xs.index_usize 0#usize = .ok x := by simp [Slice.index_usize, hxs]
      rw [hfx, Result.ok.injEq] at hx'
      subst hx'
      obtain ⟨y', hy', h⟩ := bind_ok h
      have hfy : ys.index_usize 0#usize = .ok y := by simp [Slice.index_usize, hys]
      rw [hfy, Result.ok.injEq] at hy'
      subst hy'
      have hx : valid x := hvx x (by simp)
      have hy : valid y := hvy y (by simp)
      obtain ⟨x0_1, hx0_1, h⟩ := bind_ok h
      obtain ⟨vx0_1, ex0_1⟩ := clone_ok hx0 hx0_1
      obtain ⟨x_1, hx_1, h⟩ := bind_ok h
      obtain ⟨vx_1, ex_1⟩ := clone_ok hx hx_1
      obtain ⟨bx, hbx, h⟩ := bind_ok h
      have ebx := same_ok vx0_1 vx_1 hbx
      rw [ex0_1, ex_1] at ebx
      have hstep :
          (val x0 = val x → val y0 = val y) ∧
          series.pair_consistent x0 y0 (xs.drop 1#usize) (ys.drop 1#usize) = .ok true := by
        cases bx with
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hne : val x0 ≠ val x := of_decide_eq_false ebx.symm
          obtain ⟨tx, htx, h⟩ := bind_ok h
          have hdx : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
          rw [hdx, Result.ok.injEq] at htx
          subst htx
          obtain ⟨ty, hty, h⟩ := bind_ok h
          have hdy : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              ys { start := 1#usize } = .ok (ys.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hys]
          rw [hdy, Result.ok.injEq] at hty
          subst hty
          exact ⟨fun heq => absurd heq hne, h⟩
        | true =>
          simp only [ite_true] at h
          obtain ⟨y0_1, hy0_1, h⟩ := bind_ok h
          obtain ⟨vy0_1, ey0_1⟩ := clone_ok hy0 hy0_1
          obtain ⟨y_1, hy_1, h⟩ := bind_ok h
          obtain ⟨vy_1, ey_1⟩ := clone_ok hy hy_1
          obtain ⟨by_, hby, h⟩ := bind_ok h
          have eby := same_ok vy0_1 vy_1 hby
          rw [ey0_1, ey_1] at eby
          cases by_ with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hy_eq : val y0 = val y := of_decide_eq_true eby.symm
            obtain ⟨tx, htx, h⟩ := bind_ok h
            have hdx : core.slice.index.Slice.index
                (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
                xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
              simp [core.slice.index.Slice.index,
                core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
            rw [hdx, Result.ok.injEq] at htx
            subst htx
            obtain ⟨ty, hty, h⟩ := bind_ok h
            have hdy : core.slice.index.Slice.index
                (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
                ys { start := 1#usize } = .ok (ys.drop 1#usize) := by
              simp [core.slice.index.Slice.index,
                core.slice.index.SliceIndexRangeFromUsizeSlice.index, hys]
            rw [hdy, Result.ok.injEq] at hty
            subst hty
            exact ⟨fun _ => hy_eq, h⟩
      obtain ⟨hhead, hrec⟩ := hstep
      have hxsub : (xs.drop 1#usize).val = rxs := by simp [hxs]
      have hysub : (ys.drop 1#usize).val = rys := by simp [hys]
      have hvx' : ∀ c ∈ rxs, valid c := fun c hc => hvx c (by simp [hc])
      have hvy' : ∀ c ∈ rys, valid c := fun c hc => hvy c (by simp [hc])
      have iht := ih (xs.drop 1#usize) (ys.drop 1#usize) rys hxsub hysub hlen hvx' hvy' hrec
      intro k hk heq
      cases k with
      | zero => exact hhead heq
      | succ k' =>
        simp only [List.getElem_cons_succ] at heq ⊢
        exact iht k' (Nat.lt_of_succ_lt_succ hk) heq

private theorem table_consistent_ok (lxs : List fraction.Ratio)
    (xs ys : Slice fraction.Ratio) (lys : List fraction.Ratio)
    (hxs : xs.val = lxs) (hys : ys.val = lys) (hlen : lxs.length = lys.length)
    (hvx : ∀ c ∈ lxs, valid c) (hvy : ∀ c ∈ lys, valid c)
    (h : series.table_consistent xs ys = .ok true) :
    ∀ i j (hi : i < lxs.length) (hj : j < lxs.length),
      val (lxs[i]'hi) = val (lxs[j]'hj) →
      val (lys[i]'(by omega)) = val (lys[j]'(by omega)) := by
  induction lxs generalizing xs ys lys with
  | nil =>
    intro i j hi
    cases hi
  | cons x rxs ih =>
    cases lys with
    | nil => simp at hlen
    | cons y rys =>
      simp only [List.length_cons, Nat.succ.injEq] at hlen
      rw [series.table_consistent.eq_def] at h
      obtain ⟨b, hb, h⟩ := bind_ok h
      have hb0 : b = false := by
        have : core.slice.Slice.is_empty xs = .ok false := by
          simp [core.slice.Slice.is_empty, hxs]
        rw [this, Result.ok.injEq] at hb
        exact hb.symm
      subst hb0
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨x', hx', h⟩ := bind_ok h
      have hfx : xs.index_usize 0#usize = .ok x := by simp [Slice.index_usize, hxs]
      rw [hfx, Result.ok.injEq] at hx'
      subst hx'
      obtain ⟨y', hy', h⟩ := bind_ok h
      have hfy : ys.index_usize 0#usize = .ok y := by simp [Slice.index_usize, hys]
      rw [hfy, Result.ok.injEq] at hy'
      subst hy'
      have hx : valid x := hvx x (by simp)
      have hy : valid y := hvy y (by simp)
      obtain ⟨tx1, htx1, h⟩ := bind_ok h
      have hdx1 : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
      rw [hdx1, Result.ok.injEq] at htx1
      subst htx1
      obtain ⟨ty1, hty1, h⟩ := bind_ok h
      have hdy1 : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          ys { start := 1#usize } = .ok (ys.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hys]
      rw [hdy1, Result.ok.injEq] at hty1
      subst hty1
      obtain ⟨bp, hbp, h⟩ := bind_ok h
      cases bp with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hxsub : (xs.drop 1#usize).val = rxs := by simp [hxs]
        have hysub : (ys.drop 1#usize).val = rys := by simp [hys]
        have hvx' : ∀ c ∈ rxs, valid c := fun c hc => hvx c (by simp [hc])
        have hvy' : ∀ c ∈ rys, valid c := fun c hc => hvy c (by simp [hc])
        have hpair := pair_consistent_ok rxs x y (xs.drop 1#usize) (ys.drop 1#usize) rys
          hx hy hxsub hysub hlen hvx' hvy' hbp
        have iht := ih (xs.drop 1#usize) (ys.drop 1#usize) rys hxsub hysub hlen hvx' hvy' h
        intro i j hi hj heq
        cases i with
        | zero =>
          cases j with
          | zero => rfl
          | succ j' =>
            simp only [List.getElem_cons_zero, List.getElem_cons_succ] at heq ⊢
            exact hpair j' (Nat.lt_of_succ_lt_succ hj) heq
        | succ i' =>
          cases j with
          | zero =>
            simp only [List.getElem_cons_succ, List.getElem_cons_zero] at heq ⊢
            exact (hpair i' (Nat.lt_of_succ_lt_succ hi) heq.symm).symm
          | succ j' =>
            simp only [List.getElem_cons_succ] at heq ⊢
            exact iht i' j' (Nat.lt_of_succ_lt_succ hi) (Nat.lt_of_succ_lt_succ hj) heq

/-- Bounded interval membership certificate: `lo`, `hi`, and `x` are valid, and `b = true` iff
`x` lies in the bounded interval with the specified endpoint strictness. -/
theorem check_interval_mem_ok {lo hi x : fraction.Ratio} {lo_inc hi_inc b : Bool}
    (h : series.check_interval_mem lo lo_inc hi hi_inc x = .ok (.Ok b)) :
    valid lo ∧ valid hi ∧ valid x ∧
      (b = true ↔ (if lo_inc then val lo ≤ val x else val lo < val x) ∧
                  (if hi_inc then val x ≤ val hi else val x < val hi)) := by
  unfold series.check_interval_mem at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hlo : valid lo := fun zl => by simpa using ez1.mpr zl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hhi : valid hi := fun zh => by simpa using ez2.mpr zh
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx : valid x := fun zx => by simpa using ez3.mpr zx
        obtain ⟨low_ok, hlow, h⟩ := bind_ok h
        have elow : low_ok = true ↔ (if lo_inc then val lo ≤ val x else val lo < val x) := by
          cases lo_inc with
          | true =>
            simp only [ite_true] at hlow ⊢
            have hco := check_order_ok hlow
            simpa [cmpHolds, hlo, hx] using hco
          | false =>
            simp only [Bool.false_eq_true, ite_false] at hlow ⊢
            have hco := check_order_ok hlow
            simpa [cmpHolds, hlo, hx] using hco
        obtain ⟨high_ok, hhigh, h⟩ := bind_ok h
        have ehigh : high_ok = true ↔ (if hi_inc then val x ≤ val hi else val x < val hi) := by
          cases hi_inc with
          | true =>
            simp only [ite_true] at hhigh ⊢
            have hco := check_order_ok hhigh
            simpa [cmpHolds, hx, hhi] using hco
          | false =>
            simp only [Bool.false_eq_true, ite_false] at hhigh ⊢
            have hco := check_order_ok hhigh
            simpa [cmpHolds, hx, hhi] using hco
        refine ⟨hlo, hhi, hx, ?_⟩
        cases low_ok with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq,
            core.result.Result.Ok.injEq] at h
          subst h
          have nlo : ¬ (if lo_inc then val lo ≤ val x else val lo < val x) := fun hl => by
            have := elow.mpr hl; cases this
          simp [nlo]
        | true =>
          simp only [ite_true, Result.ok.injEq, core.result.Result.Ok.injEq] at h
          subst h
          have hlo_t : if lo_inc then val lo ≤ val x else val lo < val x := elow.mp rfl
          simp [hlo_t, ehigh]

/-- Compound set operation certificate: `result` matches `setOpHolds op in_a in_b`. -/
theorem check_compound_op_ok {op : series.SetOp} {in_a in_b result ok : Bool}
    (h : series.check_compound_op op in_a in_b result = .ok ok) :
    ok = true ↔ result = setOpHolds op in_a in_b := by
  unfold series.check_compound_op at h
  cases op <;> cases in_a <;> cases in_b <;> cases result <;>
    simp_all [setOpHolds, Result.ok.injEq]

/-- Arithmetic sequence term and sum certificate: all four fractions are valid,
`term = a0 + n * d`, and `2 * sum = (n + 1) * (a0 + term)`. -/
theorem check_arith_seq_ok {a0 d term sum : fraction.Ratio} {n : U32} {ok : Bool}
    (h : series.check_arith_seq a0 d n term sum = .ok ok) :
    ok = true → valid a0 ∧ valid d ∧ valid term ∧ valid sum ∧
      val term = val a0 + (n.val : ℚ) * val d ∧
      2 * val sum = ((n.val : ℚ) + 1) * (val a0 + val term) := by
  intro hok
  subst hok
  unfold series.check_arith_seq at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha0 : valid a0 := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hd : valid d := fun zd => by simpa using ez2.mpr zd
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ht : valid term := fun zt => by simpa using ez3.mpr zt
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hs : valid sum := fun zs => by simpa using ez4.mpr zs
          obtain ⟨ncast, hncast, h⟩ := bind_ok h
          obtain rfl := lift_ok hncast
          have hcast_val : (UScalar.cast .U128 n).val = n.val := by scalar_tac
          obtain ⟨nr, hnr, h⟩ := bind_ok h
          obtain ⟨vnr, enr⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hnr
          have enr' : val nr = (n.val : ℚ) := by rw [enr, hcast_val]; simp
          obtain ⟨one, hone, h⟩ := bind_ok h
          obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hone
          have eone' : val one = 1 := by rw [eone]; norm_num
          obtain ⟨nr1, hnr1, h⟩ := bind_ok h
          obtain ⟨vnr1, enr1⟩ := clone_ok vnr hnr1
          obtain ⟨npo, hnpo, h⟩ := bind_ok h
          obtain ⟨vnpo, enpo⟩ := add_ok vone vnr1 hnpo
          have enpo' : val npo = (n.val : ℚ) + 1 := by rw [enpo, eone', enr1, enr']; ring
          obtain ⟨ra1, hra1, h⟩ := bind_ok h
          obtain ⟨vra1, era1⟩ := clone_ok ha0 hra1
          obtain ⟨rd1, hrd1, h⟩ := bind_ok h
          obtain ⟨vrd1, erd1⟩ := clone_ok hd hrd1
          obtain ⟨nd, hnd, h⟩ := bind_ok h
          obtain ⟨vnd, end_⟩ := mul_ok vnr vrd1 hnd
          obtain ⟨eterm, heterm, h⟩ := bind_ok h
          obtain ⟨veterm, eeterm⟩ := add_ok vra1 vnd heterm
          have eeterm' : val eterm = val a0 + (n.val : ℚ) * val d := by
            rw [eeterm, era1, end_, enr', erd1]
          obtain ⟨two, htwo, h⟩ := bind_ok h
          obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) htwo
          have etwo' : val two = 2 := by rw [etwo]; norm_num
          obtain ⟨rs1, hrs1, h⟩ := bind_ok h
          obtain ⟨vrs1, ers1⟩ := clone_ok hs hrs1
          obtain ⟨tsum, htsum, h⟩ := bind_ok h
          obtain ⟨vtsum, etsum⟩ := mul_ok vtwo vrs1 htsum
          have etsum' : val tsum = 2 * val sum := by rw [etsum, etwo', ers1]
          obtain ⟨rt1, hrt1, h⟩ := bind_ok h
          obtain ⟨vrt1, ert1⟩ := clone_ok ht hrt1
          obtain ⟨aplus, haplus, h⟩ := bind_ok h
          obtain ⟨vaplus, eaplus⟩ := add_ok vra1 vrt1 haplus
          obtain ⟨endp, hendp, h⟩ := bind_ok h
          obtain ⟨vendp, eendp⟩ := mul_ok vnpo vaplus hendp
          have eendp' : val endp = ((n.val : ℚ) + 1) * (val a0 + val term) := by
            rw [eendp, enpo', eaplus, era1, ert1]
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          have eb1 := same_ok vrt1 veterm hb1
          cases b1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have eq1 : val term = val a0 + (n.val : ℚ) * val d := by
              have := of_decide_eq_true eb1.symm
              rw [ert1, eeterm'] at this
              exact this
            have eq2 := same_ok vtsum vendp h
            have heq2 := of_decide_eq_true eq2.symm
            rw [etsum', eendp'] at heq2
            exact ⟨ha0, hd, ht, hs, eq1, heq2⟩

/-- Geometric sequence term and sum certificate: all four fractions are valid,
`term = a0 * r^n`, and `sum` satisfies the `r = 1` or `r ≠ 1` geometric sum identity. -/
theorem check_geom_seq_ok {a0 r term sum : fraction.Ratio} {n : U32} {ok : Bool}
    (h : series.check_geom_seq a0 r n term sum = .ok ok) :
    ok = true → valid a0 ∧ valid r ∧ valid term ∧ valid sum ∧
      val term = val a0 * (val r) ^ n.val ∧
      (if val r = 1 then val sum = ((n.val : ℚ) + 1) * val a0
       else val sum * (1 - val r) = val a0 * (1 - (val r) ^ (n.val + 1))) := by
  intro hok
  subst hok
  unfold series.check_geom_seq at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha0 : valid a0 := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hr : valid r := fun zr => by simpa using ez2.mpr zr
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ht : valid term := fun zt => by simpa using ez3.mpr zt
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hs : valid sum := fun zs => by simpa using ez4.mpr zs
          obtain ⟨one, hone, h⟩ := bind_ok h
          obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hone
          have eone' : val one = 1 := by rw [eone]; norm_num
          obtain ⟨rn, hrn, h⟩ := bind_ok h
          obtain ⟨vrn, ern⟩ := pow_ratio_ok hr hrn
          obtain ⟨ra1, hra1, h⟩ := bind_ok h
          obtain ⟨vra1, era1⟩ := clone_ok ha0 hra1
          obtain ⟨rn1, hrn1, h⟩ := bind_ok h
          obtain ⟨vrn1, ern1⟩ := clone_ok vrn hrn1
          obtain ⟨eterm, heterm, h⟩ := bind_ok h
          obtain ⟨veterm, eeterm⟩ := mul_ok vra1 vrn1 heterm
          have eeterm' : val eterm = val a0 * (val r) ^ n.val := by
            rw [eeterm, era1, ern1, ern]
          obtain ⟨rt1, hrt1, h⟩ := bind_ok h
          obtain ⟨vrt1, ert1⟩ := clone_ok ht hrt1
          obtain ⟨bt, hbt, h⟩ := bind_ok h
          have ebt := same_ok vrt1 veterm hbt
          cases bt with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hterm_eq : val term = val a0 * (val r) ^ n.val := by
              have := of_decide_eq_true ebt.symm
              rw [ert1, eeterm'] at this
              exact this
            obtain ⟨rr1, hrr1, h⟩ := bind_ok h
            obtain ⟨vrr1, err1⟩ := clone_ok hr hrr1
            obtain ⟨br1, hbr1, h⟩ := bind_ok h
            have ebr1 := same_ok vrr1 vone hbr1
            rw [err1, eone'] at ebr1
            cases br1 with
            | true =>
              simp only [ite_true] at h
              have hr1 : val r = 1 := of_decide_eq_true ebr1.symm
              obtain ⟨ncast, hncast, h⟩ := bind_ok h
              obtain rfl := lift_ok hncast
              have hcast_val : (UScalar.cast .U128 n).val = n.val := by scalar_tac
              obtain ⟨nr, hnr, h⟩ := bind_ok h
              obtain ⟨vnr, enr⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hnr
              have enr' : val nr = (n.val : ℚ) := by rw [enr, hcast_val]; simp
              obtain ⟨npo, hnpo, h⟩ := bind_ok h
              obtain ⟨vnpo, enpo⟩ := add_ok vone vnr hnpo
              obtain ⟨rs1, hrs1, h⟩ := bind_ok h
              obtain ⟨vrs1, ers1⟩ := clone_ok hs hrs1
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vnpo vra1 hrhs
              have eq := same_ok vrs1 vrhs h
              have heq := of_decide_eq_true eq.symm
              rw [ers1, erhs, enpo, eone', enr', era1] at heq
              refine ⟨ha0, hr, ht, hs, hterm_eq, ?_⟩
              simp only [hr1, ite_true]
              rw [heq]; ring
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hrne1 : val r ≠ 1 := of_decide_eq_false ebr1.symm
              obtain ⟨rn_succ, hrns, h⟩ := bind_ok h
              obtain ⟨vrns, erns⟩ := mul_ok vrn vrr1 hrns
              have erns' : val rn_succ = (val r) ^ (n.val + 1) := by
                rw [erns, ern, err1, pow_succ]
              obtain ⟨rs1, hrs1, h⟩ := bind_ok h
              obtain ⟨vrs1, ers1⟩ := clone_ok hs hrs1
              obtain ⟨one2, hone2, h⟩ := bind_ok h
              obtain ⟨vone2, eone2⟩ := clone_ok vone hone2
              obtain ⟨omr, homr, h⟩ := bind_ok h
              obtain ⟨vomr, eomr⟩ := sub_ok vone2 vrr1 homr
              obtain ⟨lhs, hlhs, h⟩ := bind_ok h
              obtain ⟨vlhs, elhs⟩ := mul_ok vrs1 vomr hlhs
              obtain ⟨omrn, homrn, h⟩ := bind_ok h
              obtain ⟨vomrn, eomrn⟩ := sub_ok vone vrns homrn
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vra1 vomrn hrhs
              have eq := same_ok vlhs vrhs h
              have heq := of_decide_eq_true eq.symm
              rw [elhs, erhs, ers1, eomr, eone2, err1, era1, eomrn, eone', erns'] at heq
              refine ⟨ha0, hr, ht, hs, hterm_eq, ?_⟩
              simp only [hrne1, ite_false]
              exact heq

/-- Simple interest certificate: all five fractions are valid, `principal`, `rate`, `time` are
non-negative, `interest = principal * rate * time`, and `amount = principal + interest`. -/
theorem check_simple_interest_ok
    {principal rate time interest amount : fraction.Ratio} {ok : Bool}
    (h : series.check_simple_interest principal rate time interest amount = .ok ok) :
    ok = true → valid principal ∧ valid rate ∧ valid time ∧ valid interest ∧ valid amount ∧
      0 ≤ val principal ∧ 0 ≤ val rate ∧ 0 ≤ val time ∧
      val interest = val principal * val rate * val time ∧
      val amount = val principal + val interest := by
  intro hok
  subst hok
  unfold series.check_simple_interest at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hp : valid principal := fun zp => by simpa using ez1.mpr zp
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hr : valid rate := fun zr => by simpa using ez2.mpr zr
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ht : valid time := fun zt => by simpa using ez3.mpr zt
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hi : valid interest := fun zi => by simpa using ez4.mpr zi
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have ha : valid amount := fun za => by simpa using ez5.mpr za
            obtain ⟨zero, hzero, h⟩ := bind_ok h
            obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
            have ezero0 : val zero = 0 := by rw [ezero]; norm_num
            obtain ⟨b1, hb1, h⟩ := bind_ok h
            cases b1 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hp0 : 0 ≤ val principal := by
                simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
              obtain ⟨b2, hb2, h⟩ := bind_ok h
              cases b2 with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hr0 : 0 ≤ val rate := by
                  simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
                obtain ⟨b3, hb3, h⟩ := bind_ok h
                cases b3 with
                | false => simp at h
                | true =>
                  simp only [ite_true] at h
                  have ht0 : 0 ≤ val time := by
                    simpa [cmpHolds, ezero0] using ((check_order_ok hb3).mp rfl).2.2
                  obtain ⟨rp1, hrp1, h⟩ := bind_ok h
                  obtain ⟨vrp1, erp1⟩ := clone_ok hp hrp1
                  obtain ⟨rr1, hrr1, h⟩ := bind_ok h
                  obtain ⟨vrr1, err1⟩ := clone_ok hr hrr1
                  obtain ⟨pr, hpr, h⟩ := bind_ok h
                  obtain ⟨vpr, epr⟩ := mul_ok vrp1 vrr1 hpr
                  obtain ⟨rt1, hrt1, h⟩ := bind_ok h
                  obtain ⟨vrt1, ert1⟩ := clone_ok ht hrt1
                  obtain ⟨ei, hei, h⟩ := bind_ok h
                  obtain ⟨vei, eei⟩ := mul_ok vpr vrt1 hei
                  have eei' : val ei = val principal * val rate * val time := by
                    rw [eei, epr, erp1, err1, ert1]
                  obtain ⟨ri1, hri1, h⟩ := bind_ok h
                  obtain ⟨vri1, eri1⟩ := clone_ok hi hri1
                  obtain ⟨ea, hea, h⟩ := bind_ok h
                  obtain ⟨vea, eea⟩ := add_ok vrp1 vri1 hea
                  have eea' : val ea = val principal + val interest := by
                    rw [eea, erp1, eri1]
                  obtain ⟨beq1, hbeq1, h⟩ := bind_ok h
                  have ebeq1 := same_ok vri1 vei hbeq1
                  cases beq1 with
                  | false => simp at h
                  | true =>
                    simp only [ite_true] at h
                    have hi_eq : val interest = val principal * val rate * val time := by
                      have := of_decide_eq_true ebeq1.symm
                      rw [eri1, eei'] at this
                      exact this
                    obtain ⟨ra1, hra1, h⟩ := bind_ok h
                    obtain ⟨vra1, era1⟩ := clone_ok ha hra1
                    have eq2 := same_ok vra1 vea h
                    have ha_eq : val amount = val principal + val interest := by
                      have := of_decide_eq_true eq2.symm
                      rw [era1, eea'] at this
                      exact this
                    exact ⟨hp, hr, ht, hi, ha, hp0, hr0, ht0, hi_eq, ha_eq⟩

/-- Compound interest certificate: `principal`, `factor`, `amount` are valid, `0 ≤ principal`,
`0 < factor`, and `amount = principal * factor^periods`. -/
theorem check_compound_interest_ok
    {principal factor amount : fraction.Ratio} {periods : U32} {ok : Bool}
    (h : series.check_compound_interest principal factor periods amount = .ok ok) :
    ok = true → valid principal ∧ valid factor ∧ valid amount ∧
      0 ≤ val principal ∧ 0 < val factor ∧
      val amount = val principal * (val factor) ^ periods.val := by
  intro hok
  subst hok
  unfold series.check_compound_interest at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hp : valid principal := fun zp => by simpa using ez1.mpr zp
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hf : valid factor := fun zf => by simpa using ez2.mpr zf
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have ha : valid amount := fun za => by simpa using ez3.mpr za
        obtain ⟨zero, hzero, h⟩ := bind_ok h
        obtain ⟨vzero, ezero⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) hzero
        have ezero0 : val zero = 0 := by rw [ezero]; norm_num
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hp0 : 0 ≤ val principal := by
            simpa [cmpHolds, ezero0] using ((check_order_ok hb1).mp rfl).2.2
          obtain ⟨b2, hb2, h⟩ := bind_ok h
          cases b2 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hf0 : 0 < val factor := by
              simpa [cmpHolds, ezero0] using ((check_order_ok hb2).mp rfl).2.2
            obtain ⟨rp, hrp, h⟩ := bind_ok h
            obtain ⟨vrp, erp⟩ := clone_ok hp hrp
            obtain ⟨fp, hfp, h⟩ := bind_ok h
            obtain ⟨vfp, efp⟩ := pow_ratio_ok hf hfp
            obtain ⟨ea, hea, h⟩ := bind_ok h
            obtain ⟨vea, eea⟩ := mul_ok vrp vfp hea
            obtain ⟨ra, hra, h⟩ := bind_ok h
            obtain ⟨vra, era⟩ := clone_ok ha hra
            have eq := same_ok vra vea h
            have heq := of_decide_eq_true eq.symm
            rw [era, eea, erp, efp] at heq
            exact ⟨hp, hf, ha, hp0, hf0, heq⟩

/-- Function table single-valuedness certificate: `xs` and `ys` have the same length, all entries
are valid, and equal `x` entries map to equal `y` entries. -/
theorem check_function_table_ok {xs ys : Slice fraction.Ratio} {ok : Bool}
    (h : series.check_function_table xs ys = .ok ok) :
    ok = true → xs.val.length = ys.val.length ∧
      (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
      ∀ i j (hi : i < xs.val.length) (hj : j < xs.val.length)
        (hi' : i < ys.val.length) (hj' : j < ys.val.length),
        val (xs.val[i]'hi) = val (xs.val[j]'hj) →
        val (ys.val[i]'hi') = val (ys.val[j]'hj') := by
  intro hok
  subst hok
  unfold series.check_function_table at h
  by_cases hlen : Slice.len xs = Slice.len ys
  · simp only [hlen, bne_self_eq_false, Bool.false_eq_true, ite_false] at h
    have hlen_eq : xs.val.length = ys.val.length := by
      have := congrArg UScalar.val hlen
      simpa [Slice.len] using this
    obtain ⟨bx, hbx, h⟩ := bind_ok h
    cases bx with
    | false => simp at h
    | true =>
      simp only [ite_true] at h
      have hvx : ∀ x ∈ xs.val, valid x := all_valid_ok xs.val xs rfl hbx
      obtain ⟨by_, hby, h⟩ := bind_ok h
      cases by_ with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hvy : ∀ y ∈ ys.val, valid y := all_valid_ok ys.val ys rfl hby
        have htab := table_consistent_ok xs.val xs ys ys.val rfl rfl hlen_eq hvx hvy h
        exact ⟨hlen_eq, hvx, hvy, fun i j hi hj _ _ heq => htab i j hi hj heq⟩
  · have hbne : (Slice.len xs != Slice.len ys) = true := bne_iff_ne.mpr hlen
    simp [hbne] at h

/-- Average rate of change certificate: all five fractions are valid, `x1 ≠ x2`, and
`y2 - y1 = rate * (x2 - x1)`. -/
theorem check_avg_rate_ok {x1 y1 x2 y2 rate : fraction.Ratio} {ok : Bool}
    (h : series.check_avg_rate x1 y1 x2 y2 rate = .ok ok) :
    ok = true → valid x1 ∧ valid y1 ∧ valid x2 ∧ valid y2 ∧ valid rate ∧
      val x1 ≠ val x2 ∧ val y2 - val y1 = val rate * (val x2 - val x1) := by
  intro hok
  subst hok
  unfold series.check_avg_rate at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hx1 : valid x1 := fun zx => by simpa using ez1.mpr zx
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy1 : valid y1 := fun zy => by simpa using ez2.mpr zy
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hx2 : valid x2 := fun zx => by simpa using ez3.mpr zx
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hy2 : valid y2 := fun zy => by simpa using ez4.mpr zy
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hrate : valid rate := fun zr => by simpa using ez5.mpr zr
            obtain ⟨rx1, hrx1, h⟩ := bind_ok h
            obtain ⟨vrx1, erx1⟩ := clone_ok hx1 hrx1
            obtain ⟨rx2, hrx2, h⟩ := bind_ok h
            obtain ⟨vrx2, erx2⟩ := clone_ok hx2 hrx2
            obtain ⟨bx, hbx, h⟩ := bind_ok h
            have ebx := same_ok vrx1 vrx2 hbx
            rw [erx1, erx2] at ebx
            cases bx with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hne : val x1 ≠ val x2 := of_decide_eq_false ebx.symm
              obtain ⟨ry2, hry2, h⟩ := bind_ok h
              obtain ⟨vry2, ery2⟩ := clone_ok hy2 hry2
              obtain ⟨ry1, hry1, h⟩ := bind_ok h
              obtain ⟨vry1, ery1⟩ := clone_ok hy1 hry1
              obtain ⟨dy, hdy, h⟩ := bind_ok h
              obtain ⟨vdy, edy⟩ := sub_ok vry2 vry1 hdy
              obtain ⟨dx, hdx, h⟩ := bind_ok h
              obtain ⟨vdx, edx⟩ := sub_ok vrx2 vrx1 hdx
              obtain ⟨rr, hrr, h⟩ := bind_ok h
              obtain ⟨vrr, err⟩ := clone_ok hrate hrr
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := mul_ok vrr vdx hrhs
              have eq := same_ok vdy vrhs h
              have heq := of_decide_eq_true eq.symm
              rw [edy, erhs, ery2, ery1, err, edx, erx2, erx1] at heq
              exact ⟨hx1, hy1, hx2, hy2, hrate, hne, heq⟩

/-- Affine model certificate: all four fractions are valid and `total = rate * x + base` iff
`check_affine_model` returns true. -/
theorem check_affine_model_ok {rate x base total : fraction.Ratio} {ok : Bool}
    (h : series.check_affine_model rate x base total = .ok ok) :
    ok = true ↔ valid rate ∧ valid x ∧ valid base ∧ valid total ∧
      val total = val rate * val x + val base := by
  unfold series.check_affine_model at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true, Result.ok.injEq] at h
    subst h
    have zr : value rate.bottom.val = 0 := ez1.mp rfl
    simp [valid, zr]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hrate : valid rate := fun zr => by simpa using ez1.mpr zr
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have zx : value x.bottom.val = 0 := ez2.mp rfl
      simp [valid, zx]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hx : valid x := fun zx => by simpa using ez2.mpr zx
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zb : value base.bottom.val = 0 := ez3.mp rfl
        simp [valid, zb]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hbase : valid base := fun zb => by simpa using ez3.mpr zb
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zt : value total.bottom.val = 0 := ez4.mp rfl
          simp [valid, zt]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have htot : valid total := fun zt => by simpa using ez4.mpr zt
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vrr, err⟩ := clone_ok hrate hrr
          obtain ⟨rx, hrx, h⟩ := bind_ok h
          obtain ⟨vrx, erx⟩ := clone_ok hx hrx
          obtain ⟨p, hp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := mul_ok vrr vrx hp
          obtain ⟨rb, hrb, h⟩ := bind_ok h
          obtain ⟨vrb, erb⟩ := clone_ok hbase hrb
          obtain ⟨exp, hexp, h⟩ := bind_ok h
          obtain ⟨vexp, eexp⟩ := add_ok vp vrb hexp
          obtain ⟨rt, hrt, h⟩ := bind_ok h
          obtain ⟨vrt, ert⟩ := clone_ok htot hrt
          have eq := same_ok vrt vexp h
          rw [eq, ert, eexp, ep, err, erx, erb]
          simp [hrate, hx, hbase, htot]

#print axioms check_interval_mem_ok
#print axioms check_compound_op_ok
#print axioms check_arith_seq_ok
#print axioms check_geom_seq_ok
#print axioms check_simple_interest_ok
#print axioms check_compound_interest_ok
#print axioms check_function_table_ok
#print axioms check_avg_rate_ok
#print axioms check_affine_model_ok
end TeacherKit.Series

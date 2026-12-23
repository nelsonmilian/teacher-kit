import Order

/-! Exactness of the kit's standalone relative frequency, mean, variance, median, probability,
conditional probability, factorial, and permutation/combination checkers (`school/stats.rs`). -/

namespace TeacherKit.Stats
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions
  TeacherKit.Arithmetic TeacherKit.Order

/-- Pure rational sum of a list of fractions. -/
def ratioSum : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => val x + ratioSum xs

/-- Pure sum of squared deviations `(x - m)^2` over a list of fractions. -/
def sqDevSum (m : ℚ) : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => (val x - m) * (val x - m) + sqDevSum m xs

/-- Pure predicate asserting a list of fractions is non-decreasing. -/
def isSorted : List fraction.Ratio → Prop
  | [] => True
  | [_] => True
  | a :: b :: rest => val a ≤ val b ∧ isSorted (b :: rest)

/-- Pure sum of absolute deviations `|x - m|` over a list of fractions. -/
def absDevSum (m : ℚ) : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => |val x - m| + absDevSum m xs

/-- Pure predicate asserting `m` is the median of the subslice `xs[start..start+len]`. -/
def isSliceMedian (xs : List fraction.Ratio) (start len : Nat) (m : ℚ) : Prop :=
  0 < len ∧ start + len ≤ xs.length ∧
  if len % 2 = 1 then
    ∃ (hi : start + len / 2 < xs.length),
      m = val (xs[start + len / 2]'hi)
  else
    ∃ (lo : start + len / 2 - 1 < xs.length) (hi : start + len / 2 < xs.length),
      2 * m = val (xs[start + len / 2 - 1]'lo) + val (xs[start + len / 2]'hi)

private theorem getElem_idx_eq {α : Type} {xs : List α} {i j : Nat}
    (hi : i < xs.length) (hj : j < xs.length) (h : i = j) :
    xs[i]'hi = xs[j]'hj := by
  subst h
  rfl

private theorem all_valid_ok (ds : List fraction.Ratio) (data : Slice fraction.Ratio)
    (hds : data.val = ds) (h : stats.all_valid data = .ok true) :
    ∀ x ∈ ds, valid x := by
  induction ds generalizing data with
  | nil =>
    intro x hx
    cases hx
  | cons x0 xs ih =>
    rw [stats.all_valid.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty data = .ok false := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨hd, hhd, h⟩ := bind_ok h
    have hfirst : data.index_usize 0#usize = .ok x0 := by simp [Slice.index_usize, hds]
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
          data { start := 1#usize } = .ok (data.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hds]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs : (data.drop 1#usize).val = xs := by simp [hds]
      have hrest := ih (data.drop 1#usize) hxs h
      intro y hy
      rcases List.mem_cons.mp hy with rfl | hy'
      · exact hx0
      · exact hrest y hy'

private theorem sum_ratios_ok (ds : List fraction.Ratio) (data : Slice fraction.Ratio)
    (acc res : fraction.Ratio)
    (hds : data.val = ds) (hv : ∀ x ∈ ds, valid x) (hacc : valid acc)
    (h : stats.sum_ratios data acc = .ok (some res)) :
    valid res ∧ val res = val acc + ratioSum ds := by
  induction ds generalizing data acc with
  | nil =>
    rw [stats.sum_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_true : b = true := by
      have : core.slice.Slice.is_empty data = .ok true := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_true
    simp only [ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp [ratioSum, hacc]
  | cons x0 ds' ih =>
    rw [stats.sum_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty data = .ok false := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    have hx0 : valid x0 := hv x0 (by simp)
    obtain ⟨hd, hhd, h⟩ := bind_ok h
    have hfirst : data.index_usize 0#usize = .ok x0 := by simp [Slice.index_usize, hds]
    rw [hfirst, Result.ok.injEq] at hhd
    subst hhd
    obtain ⟨cx0, hcx0, h⟩ := bind_ok h
    obtain ⟨vx0, ex0⟩ := clone_ok hx0 hcx0
    obtain ⟨next, hnext, h⟩ := bind_ok h
    obtain ⟨vnext, enext⟩ := add_ok hacc vx0 hnext
    obtain ⟨tail, htail, h⟩ := bind_ok h
    have hdrop : core.slice.index.Slice.index
        (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
        data { start := 1#usize } = .ok (data.drop 1#usize) := by
      simp [core.slice.index.Slice.index,
        core.slice.index.SliceIndexRangeFromUsizeSlice.index, hds]
    rw [hdrop, Result.ok.injEq] at htail
    subst htail
    have hxs : (data.drop 1#usize).val = ds' := by simp [hds]
    have hv' : ∀ x ∈ ds', valid x := fun x hx => hv x (by simp [hx])
    obtain ⟨hvres, hval⟩ := ih (data.drop 1#usize) next hxs hv' vnext h
    refine ⟨hvres, ?_⟩
    rw [hval, enext, ex0]
    simp only [ratioSum]
    ring

private theorem sum_sq_dev_ok (ds : List fraction.Ratio) (data : Slice fraction.Ratio)
    (mean acc res : fraction.Ratio)
    (hds : data.val = ds) (hv : ∀ x ∈ ds, valid x) (hmean : valid mean) (hacc : valid acc)
    (h : stats.sum_sq_dev data mean acc = .ok (some res)) :
    valid res ∧ val res = val acc + sqDevSum (val mean) ds := by
  induction ds generalizing data acc with
  | nil =>
    rw [stats.sum_sq_dev.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_true : b = true := by
      have : core.slice.Slice.is_empty data = .ok true := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_true
    simp only [ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp [sqDevSum, hacc]
  | cons x0 ds' ih =>
    rw [stats.sum_sq_dev.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty data = .ok false := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    have hx0 : valid x0 := hv x0 (by simp)
    obtain ⟨hd, hhd, h⟩ := bind_ok h
    have hfirst : data.index_usize 0#usize = .ok x0 := by simp [Slice.index_usize, hds]
    rw [hfirst, Result.ok.injEq] at hhd
    subst hhd
    obtain ⟨cx0, hcx0, h⟩ := bind_ok h
    obtain ⟨vx0, ex0⟩ := clone_ok hx0 hcx0
    obtain ⟨cmean, hcmean, h⟩ := bind_ok h
    obtain ⟨vmean, emean⟩ := clone_ok hmean hcmean
    obtain ⟨diff, hdiff, h⟩ := bind_ok h
    obtain ⟨vdiff, ediff⟩ := sub_ok vx0 vmean hdiff
    obtain ⟨cdiff, hcdiff, h⟩ := bind_ok h
    obtain ⟨vcdiff, ecdiff⟩ := clone_ok vdiff hcdiff
    obtain ⟨sq, hsq, h⟩ := bind_ok h
    obtain ⟨vsq, esq⟩ := mul_ok vcdiff vdiff hsq
    obtain ⟨next, hnext, h⟩ := bind_ok h
    obtain ⟨vnext, enext⟩ := add_ok hacc vsq hnext
    obtain ⟨tail, htail, h⟩ := bind_ok h
    have hdrop : core.slice.index.Slice.index
        (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
        data { start := 1#usize } = .ok (data.drop 1#usize) := by
      simp [core.slice.index.Slice.index,
        core.slice.index.SliceIndexRangeFromUsizeSlice.index, hds]
    rw [hdrop, Result.ok.injEq] at htail
    subst htail
    have hxs : (data.drop 1#usize).val = ds' := by simp [hds]
    have hv' : ∀ x ∈ ds', valid x := fun x hx => hv x (by simp [hx])
    obtain ⟨hvres, hval⟩ := ih (data.drop 1#usize) next hxs hv' vnext h
    refine ⟨hvres, ?_⟩
    rw [hval, enext, esq, ecdiff, ediff, ex0, emean]
    simp only [sqDevSum]
    ring

private theorem is_sorted_valid_ok (ss : List fraction.Ratio) (s : Slice fraction.Ratio)
    (hss : s.val = ss) (h : stats.is_sorted_valid s = .ok true) :
    (∀ x ∈ ss, valid x) ∧ isSorted ss := by
  induction ss generalizing s with
  | nil =>
    refine ⟨?_, ?_⟩
    · intro x hx; cases hx
    · simp [isSorted]
  | cons x0 xs ih =>
    rw [stats.is_sorted_valid.eq_def] at h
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
      cases xs with
      | nil =>
        have hlen_le : ¬ (Slice.len s > 1#usize) := by
          intro hgt
          have hv : (1#usize).val < (Slice.len s).val := by scalar_tac
          simp [Slice.len, hss] at hv
        simp only [hlen_le, ite_false] at h
        refine ⟨?_, by simp [isSorted]⟩
        intro y hy
        rcases List.mem_cons.mp hy with rfl | hy'
        · exact hx0
        · cases hy'
      | cons x1 xs' =>
        have hlen_gt : Slice.len s > 1#usize := by
          by_contra hle
          have hv : (Slice.len s).val ≤ (1#usize).val := by scalar_tac
          simp [Slice.len, hss] at hv
        simp only [hlen_gt, ite_true] at h
        obtain ⟨s1', hs1', h⟩ := bind_ok h
        have hs1_b : (1#usize).val < s.length := by simp [Slice.length, hss]
        have hs1_eq := ok_of_spec (Slice.index_usize_spec s 1#usize hs1_b) hs1'
        have hs1_val : (s.val[(1#usize).val]'hs1_b) = x1 := by simp [hss]
        rw [hs1_val] at hs1_eq
        subst s1'
        obtain ⟨bord, hbord, h⟩ := bind_ok h
        cases bord with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hord := (check_order_ok hbord).mp rfl
          have hle : val x0 ≤ val x1 := hord.2.2
          obtain ⟨tail, htail, h⟩ := bind_ok h
          have hdrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              s { start := 1#usize } = .ok (s.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hss]
          rw [hdrop, Result.ok.injEq] at htail
          subst htail
          have hxs : (s.drop 1#usize).val = x1 :: xs' := by simp [hss]
          obtain ⟨hv_rest, hsort_rest⟩ := ih (s.drop 1#usize) hxs h
          refine ⟨?_, ?_⟩
          · intro y hy
            rcases List.mem_cons.mp hy with rfl | hy'
            · exact hx0
            · exact hv_rest y hy'
          · exact ⟨hle, hsort_rest⟩

/-- Relative frequency certificate: `0 < total`, `count ≤ total`, `rel_freq` is valid, and
`val rel_freq = count / total`. -/
theorem check_relative_freq_ok {count total : U128} {rel_freq : fraction.Ratio} {ok : Bool}
    (h : stats.check_relative_freq count total rel_freq = .ok ok) :
    ok = true → 0 < total.val ∧ count.val ≤ total.val ∧ valid rel_freq ∧
      val rel_freq = (count.val : ℚ) / (total.val : ℚ) := by
  intro hok
  subst hok
  unfold stats.check_relative_freq at h
  by_cases htot0 : total = 0#u128
  · simp [htot0] at h
  · simp only [htot0, ite_false] at h
    have htot_nz : total.val ≠ 0 := fun hz => htot0 (UScalar.eq_of_val_eq hz)
    have htot_pos : 0 < total.val := Nat.pos_of_ne_zero htot_nz
    have htot_q : (total.val : ℚ) ≠ 0 := by exact_mod_cast htot_nz
    by_cases hgt : count > total
    · simp [hgt] at h
    · simp only [hgt, ite_false] at h
      have hle : count.val ≤ total.val := by scalar_tac
      obtain ⟨z, hz, h⟩ := bind_ok h
      have ez := is_zero_ok hz
      simp only [deref_val] at ez
      cases z with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hrf : valid rel_freq := fun zz => by simpa using ez.mpr zz
        obtain ⟨rrf, hrrf, h⟩ := bind_ok h
        obtain ⟨vrf, erf⟩ := clone_ok hrf hrrf
        obtain ⟨rtot, hrtot, h⟩ := bind_ok h
        obtain ⟨vtot, etot⟩ := from_u128_pair_ok (by decide) hrtot
        obtain ⟨lhs, hlhs, h⟩ := bind_ok h
        obtain ⟨vlhs, elhs⟩ := mul_ok vrf vtot hlhs
        obtain ⟨rhs, hrhs, h⟩ := bind_ok h
        obtain ⟨vrhs, erhs⟩ := from_u128_pair_ok (by decide) hrhs
        have eq := same_ok vlhs vrhs h
        have heq : val lhs = val rhs := of_decide_eq_true eq.symm
        rw [elhs, erf, etot, erhs] at heq
        have h1 : ((1#u128).val : ℚ) = 1 := by simp
        rw [h1, div_one, div_one] at heq
        refine ⟨htot_pos, hle, hrf, ?_⟩
        exact (eq_div_iff htot_q).mpr heq

/-- Arithmetic mean certificate: `data` is nonempty, `mean` and all entries are valid, and
`data.length * val mean = ratioSum data`. -/
theorem check_mean_ok {data : Slice fraction.Ratio} {mean : fraction.Ratio} {ok : Bool}
    (h : stats.check_mean data mean = .ok ok) :
    ok = true → data.val ≠ [] ∧ valid mean ∧ (∀ x ∈ data.val, valid x) ∧
      (data.val.length : ℚ) * val mean = ratioSum data.val := by
  intro hok
  subst hok
  unfold stats.check_mean at h
  simp only at h
  obtain ⟨emp, hemp, h⟩ := bind_ok h
  cases emp with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hne : data.val ≠ [] := by
      intro hnil
      have : core.slice.Slice.is_empty data = .ok true := by
        simp [core.slice.Slice.is_empty, hnil]
      rw [this, Result.ok.injEq] at hemp
      cases hemp
    obtain ⟨zm, hzm, h⟩ := bind_ok h
    have ezm := is_zero_ok hzm
    simp only [deref_val] at ezm
    cases zm with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hmean : valid mean := fun zz => by simpa using ezm.mpr zz
      obtain ⟨av, hav, h⟩ := bind_ok h
      cases av with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hv : ∀ x ∈ data.val, valid x := all_valid_ok data.val data rfl hav
        obtain ⟨z0, hz0, h⟩ := bind_ok h
        obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
        have ez0' : val z0 = 0 := by rw [ez0]; norm_num
        obtain ⟨opt, hopt, h⟩ := bind_ok h
        cases opt with
        | none => simp at h
        | some acc =>
          simp only at h
          obtain ⟨vacc, eacc⟩ := sum_ratios_ok data.val data z0 acc rfl hv vz0 hopt
          obtain ⟨n_u128, hn_u128, h⟩ := bind_ok h
          obtain rfl := lift_ok hn_u128
          have hn_cast : (UScalar.cast .U128 (Slice.len data)).val = (Slice.len data).val := by
            apply UScalar.cast_val_mod_pow_greater_numBits_eq
            cases System.Platform.numBits_eq <;> simp [UScalarTy.numBits, *]
          have hn_val : (UScalar.cast .U128 (Slice.len data)).val = data.val.length := by
            rw [hn_cast]; simp [Slice.len]
          obtain ⟨n_rat, hn_rat, h⟩ := bind_ok h
          obtain ⟨vn_rat, en_rat⟩ := from_u128_pair_ok (by decide) hn_rat
          have en_rat' : val n_rat = (data.val.length : ℚ) := by rw [en_rat, hn_val]; simp
          obtain ⟨rm, hrm, h⟩ := bind_ok h
          obtain ⟨vm, em⟩ := clone_ok hmean hrm
          obtain ⟨lhs, hlhs, h⟩ := bind_ok h
          obtain ⟨vlhs, elhs⟩ := mul_ok vn_rat vm hlhs
          have eq := same_ok vlhs vacc h
          have heq : val lhs = val acc := of_decide_eq_true eq.symm
          rw [elhs, en_rat', em, eacc, ez0', zero_add] at heq
          exact ⟨hne, hmean, hv, heq⟩

/-- Exact variance certificate: `0 < denom`, `mean`, `var`, and all entries are valid, and
`denom * val var = sqDevSum (val mean) data`. -/
theorem check_variance_ok {data : Slice fraction.Ratio} {mean : fraction.Ratio} {denom : U128}
    {var : fraction.Ratio} {ok : Bool}
    (h : stats.check_variance data mean denom var = .ok ok) :
    ok = true → 0 < denom.val ∧ valid mean ∧ valid var ∧ (∀ x ∈ data.val, valid x) ∧
      (denom.val : ℚ) * val var = sqDevSum (val mean) data.val := by
  intro hok
  subst hok
  unfold stats.check_variance at h
  simp only at h
  by_cases hd0 : denom = 0#u128
  · simp [hd0] at h
  · simp only [hd0, ite_false] at h
    have hd_pos : 0 < denom.val := by
      have : denom.val ≠ 0 := fun hz => hd0 (UScalar.eq_of_val_eq hz)
      omega
    obtain ⟨zm, hzm, h⟩ := bind_ok h
    have ezm := is_zero_ok hzm
    simp only [deref_val] at ezm
    cases zm with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hmean : valid mean := fun zz => by simpa using ezm.mpr zz
      obtain ⟨zv, hzv, h⟩ := bind_ok h
      have ezv := is_zero_ok hzv
      simp only [deref_val] at ezv
      cases zv with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hvar : valid var := fun zz => by simpa using ezv.mpr zz
        obtain ⟨av, hav, h⟩ := bind_ok h
        cases av with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hv : ∀ x ∈ data.val, valid x := all_valid_ok data.val data rfl hav
          obtain ⟨z0, hz0, h⟩ := bind_ok h
          obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
          have ez0' : val z0 = 0 := by rw [ez0]; norm_num
          obtain ⟨opt, hopt, h⟩ := bind_ok h
          cases opt with
          | none => simp at h
          | some acc =>
            simp only at h
            obtain ⟨vacc, eacc⟩ := sum_sq_dev_ok data.val data mean z0 acc rfl hv hmean vz0 hopt
            obtain ⟨d_rat, hd_rat, h⟩ := bind_ok h
            obtain ⟨vd_rat, ed_rat⟩ := from_u128_pair_ok (by decide) hd_rat
            have ed_rat' : val d_rat = (denom.val : ℚ) := by rw [ed_rat]; simp
            obtain ⟨rv, hrv, h⟩ := bind_ok h
            obtain ⟨vv, ev⟩ := clone_ok hvar hrv
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := mul_ok vd_rat vv hlhs
            have eq := same_ok vlhs vacc h
            have heq : val lhs = val acc := of_decide_eq_true eq.symm
            rw [elhs, ed_rat', ev, eacc, ez0', zero_add] at heq
            exact ⟨hd_pos, hmean, hvar, hv, heq⟩

/-- Sorted-slice median certificate: `sorted` is nonempty, `median` and all entries are valid,
`sorted` is non-decreasing, and `median` matches the odd middle element or average of the two
middle elements. -/
theorem check_sorted_median_ok {sorted : Slice fraction.Ratio} {median : fraction.Ratio}
    {ok : Bool} (h : stats.check_sorted_median sorted median = .ok ok) :
    ok = true → sorted.val ≠ [] ∧ valid median ∧ (∀ x ∈ sorted.val, valid x) ∧
      isSorted sorted.val ∧
      if sorted.val.length % 2 = 1 then
        ∃ (hmid : sorted.val.length / 2 < sorted.val.length),
          val median = val (sorted.val[sorted.val.length / 2]'hmid)
      else
        ∃ (hmid1 : sorted.val.length / 2 - 1 < sorted.val.length)
          (hmid2 : sorted.val.length / 2 < sorted.val.length),
          2 * val median = val (sorted.val[sorted.val.length / 2 - 1]'hmid1) +
                           val (sorted.val[sorted.val.length / 2]'hmid2) := by
  intro hok
  subst hok
  unfold stats.check_sorted_median at h
  simp only at h
  obtain ⟨emp, hemp, h⟩ := bind_ok h
  cases emp with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hne : sorted.val ≠ [] := by
      intro hnil
      have : core.slice.Slice.is_empty sorted = .ok true := by
        simp [core.slice.Slice.is_empty, hnil]
      rw [this, Result.ok.injEq] at hemp
      cases hemp
    have hlen_pos : 0 < sorted.val.length := by
      cases hxs : sorted.val with
      | nil => contradiction
      | cons _ _ => simp
    obtain ⟨zm, hzm, h⟩ := bind_ok h
    have ezm := is_zero_ok hzm
    simp only [deref_val] at ezm
    cases zm with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hmed : valid median := fun zz => by simpa using ezm.mpr zz
      obtain ⟨sv, hsv, h⟩ := bind_ok h
      cases sv with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        obtain ⟨hv, hsort⟩ := is_sorted_valid_ok sorted.val sorted rfl hsv
        obtain ⟨mid, hmid, h⟩ := bind_ok h
        have emid := ok_of_spec (Usize.div_spec (Slice.len sorted) (by decide)) hmid
        have hmid_val : mid.val = sorted.val.length / 2 := by
          have : mid.val = (Slice.len sorted).val / (2#usize).val := by scalar_tac
          simpa [Slice.len] using this
        obtain ⟨rem, hrem, h⟩ := bind_ok h
        have erem := ok_of_spec (Usize.rem_spec (Slice.len sorted) (by decide)) hrem
        have hrem_val : rem.val = sorted.val.length % 2 := by
          have : rem.val = (Slice.len sorted).val % (2#usize).val := by scalar_tac
          simpa [Slice.len] using this
        by_cases hodd : rem = 1#usize
        · simp only [hodd, ite_true] at h
          have hmod1 : sorted.val.length % 2 = 1 := by
            rw [← hrem_val, hodd]; rfl
          simp only [hmod1, ite_true]
          have hmid_b : mid.val < sorted.length := by
            simp [Slice.length]; omega
          obtain ⟨smid, hsmid, h⟩ := bind_ok h
          have esmid := ok_of_spec (Slice.index_usize_spec sorted mid hmid_b) hsmid
          have hv_smid : valid smid := by
            rw [esmid]
            exact hv _ (List.getElem_mem hmid_b)
          have eq := same_ok hv_smid hmed h
          have heq : val smid = val median := of_decide_eq_true eq.symm
          have hmid_len : sorted.val.length / 2 < sorted.val.length := by omega
          have hget : smid = sorted.val[sorted.val.length / 2]'hmid_len := by
            rw [esmid]
            exact getElem_idx_eq hmid_b hmid_len hmid_val
          rw [hget] at heq
          exact ⟨hne, hmed, hv, hsort, hmid_len, heq.symm⟩
        · simp only [hodd, ite_false] at h
          have hmod0 : sorted.val.length % 2 ≠ 1 := by
            intro h1
            have : rem.val = 1 := by rw [hrem_val, h1]
            exact hodd (UScalar.eq_of_val_eq (by simpa using this))
          have hmod_even : sorted.val.length % 2 = 0 := by omega
          simp only [hmod0, ite_false]
          have hmid_ge1 : 1 ≤ mid.val := by omega
          have hmid_b : mid.val < sorted.length := by
            simp [Slice.length]; omega
          obtain ⟨two, htwo, h⟩ := bind_ok h
          obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
          obtain ⟨rm, hrm, h⟩ := bind_ok h
          obtain ⟨vm, em⟩ := clone_ok hmed hrm
          obtain ⟨lhs, hlhs, h⟩ := bind_ok h
          obtain ⟨vlhs, elhs⟩ := mul_ok vtwo vm hlhs
          obtain ⟨m1, hm1, h⟩ := bind_ok h
          have em1 := ok_of_spec (Usize.sub_spec (by scalar_tac)) hm1
          have hm1_val : m1.val = sorted.val.length / 2 - 1 := by
            have : m1.val = mid.val - 1 := by scalar_tac
            omega
          have hm1_b : m1.val < sorted.length := by
            simp [Slice.length]; omega
          obtain ⟨s1, hs1, h⟩ := bind_ok h
          have es1 := ok_of_spec (Slice.index_usize_spec sorted m1 hm1_b) hs1
          have hvs1 : valid s1 := by
            rw [es1]
            exact hv _ (List.getElem_mem hm1_b)
          obtain ⟨rs1, hrs1, h⟩ := bind_ok h
          obtain ⟨vrs1, ers1⟩ := clone_ok hvs1 hrs1
          obtain ⟨s2, hs2, h⟩ := bind_ok h
          have es2 := ok_of_spec (Slice.index_usize_spec sorted mid hmid_b) hs2
          have hvs2 : valid s2 := by
            rw [es2]
            exact hv _ (List.getElem_mem hmid_b)
          obtain ⟨rs2, hrs2, h⟩ := bind_ok h
          obtain ⟨vrs2, ers2⟩ := clone_ok hvs2 hrs2
          obtain ⟨rhs, hrhs, h⟩ := bind_ok h
          obtain ⟨vrhs, erhs⟩ := add_ok vrs1 vrs2 hrhs
          have eq := same_ok vlhs vrhs h
          have heq : val lhs = val rhs := of_decide_eq_true eq.symm
          rw [elhs, erhs, etwo, em, ers1, ers2] at heq
          have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
          rw [h2] at heq
          have hmid1_len : sorted.val.length / 2 - 1 < sorted.val.length := by omega
          have hmid2_len : sorted.val.length / 2 < sorted.val.length := by omega
          have hg1 : s1 = sorted.val[sorted.val.length / 2 - 1]'hmid1_len := by
            rw [es1]; exact getElem_idx_eq hm1_b hmid1_len hm1_val
          have hg2 : s2 = sorted.val[sorted.val.length / 2]'hmid2_len := by
            rw [es2]; exact getElem_idx_eq hmid_b hmid2_len hmid_val
          rw [hg1, hg2] at heq
          exact ⟨hne, hmed, hv, hsort, hmid1_len, hmid2_len, heq⟩

/-- Probability event & complement certificate: `0 < total`, `favorable ≤ total`, `p` and
`p_comp` are valid, `0 ≤ val p ≤ 1`, `val p = favorable / total`, and `val p + val p_comp = 1`. -/
theorem check_prob_event_ok {favorable total : U128} {p p_comp : fraction.Ratio} {ok : Bool}
    (h : stats.check_prob_event favorable total p p_comp = .ok ok) :
    ok = true → 0 < total.val ∧ favorable.val ≤ total.val ∧ valid p ∧ valid p_comp ∧
      0 ≤ val p ∧ val p ≤ 1 ∧ val p = (favorable.val : ℚ) / (total.val : ℚ) ∧
      val p + val p_comp = 1 := by
  intro hok
  subst hok
  unfold stats.check_prob_event at h
  simp only at h
  by_cases htot0 : total = 0#u128
  · simp [htot0] at h
  · simp only [htot0, ite_false] at h
    have htot_nz : total.val ≠ 0 := fun hz => htot0 (UScalar.eq_of_val_eq hz)
    have htot_pos : 0 < total.val := Nat.pos_of_ne_zero htot_nz
    have htot_q : (total.val : ℚ) ≠ 0 := by exact_mod_cast htot_nz
    by_cases hgt : favorable > total
    · simp [hgt] at h
    · simp only [hgt, ite_false] at h
      have hle : favorable.val ≤ total.val := by scalar_tac
      obtain ⟨zp, hzp, h⟩ := bind_ok h
      have ezp := is_zero_ok hzp
      simp only [deref_val] at ezp
      cases zp with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hp : valid p := fun zz => by simpa using ezp.mpr zz
        obtain ⟨zpc, hzpc, h⟩ := bind_ok h
        have ezpc := is_zero_ok hzpc
        simp only [deref_val] at ezpc
        cases zpc with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hpc : valid p_comp := fun zz => by simpa using ezpc.mpr zz
          obtain ⟨one, hone, h⟩ := bind_ok h
          obtain ⟨vone, eone⟩ := from_u128_pair_ok (by decide) hone
          have h1 : val one = 1 := by rw [eone]; simp
          obtain ⟨rp1, hrp1, h⟩ := bind_ok h
          obtain ⟨vp1, ep1⟩ := clone_ok hp hrp1
          obtain ⟨rtot, hrtot, h⟩ := bind_ok h
          obtain ⟨vtot, etot⟩ := from_u128_pair_ok (by decide) hrtot
          obtain ⟨lhs1, hlhs1, h⟩ := bind_ok h
          obtain ⟨vlhs1, elhs1⟩ := mul_ok vp1 vtot hlhs1
          obtain ⟨rfav, hrfav, h⟩ := bind_ok h
          obtain ⟨vfav, efav⟩ := from_u128_pair_ok (by decide) hrfav
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          cases b1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have eq1 := same_ok vlhs1 vfav hb1
            have heq1 : val p * (total.val : ℚ) = (favorable.val : ℚ) := by
              have := of_decide_eq_true eq1.symm
              rw [elhs1, ep1, etot, efav] at this
              simpa using this
            have hp_val : val p = (favorable.val : ℚ) / (total.val : ℚ) :=
              (eq_div_iff htot_q).mpr heq1
            have hp_nn : 0 ≤ val p := by
              rw [hp_val]
              exact div_nonneg (Nat.cast_nonneg _) (Nat.cast_nonneg _)
            have hp_le1 : val p ≤ 1 := by
              rw [hp_val]
              have hle_q : (favorable.val : ℚ) ≤ (total.val : ℚ) := by exact_mod_cast hle
              have hpos_q : (0 : ℚ) < (total.val : ℚ) := by exact_mod_cast htot_pos
              exact (div_le_one hpos_q).mpr hle_q
            obtain ⟨rpc, hrpc, h⟩ := bind_ok h
            obtain ⟨vpc, epc⟩ := clone_ok hpc hrpc
            obtain ⟨sum_p, hsum_p, h⟩ := bind_ok h
            obtain ⟨vsum_p, esum_p⟩ := add_ok vp1 vpc hsum_p
            have eq2 := same_ok vsum_p vone h
            have heq2 : val p + val p_comp = 1 := by
              have := of_decide_eq_true eq2.symm
              rw [esum_p, ep1, epc, h1] at this
              exact this
            exact ⟨htot_pos, hle, hp, hpc, hp_nn, hp_le1, hp_val, heq2⟩

/-- Conditional probability & independence certificate: all four probabilities valid,
`0 < p_b ≤ 1`, `0 ≤ p_a ≤ 1`, `0 ≤ p_ab ≤ p_b`, `p_a_given_b * p_b = p_ab`, and
`independent = decide (val p_ab = val p_a * val p_b)`. -/
theorem check_cond_prob_ok {p_a p_b p_ab p_a_given_b : fraction.Ratio} {independent ok : Bool}
    (h : stats.check_cond_prob p_a p_b p_ab p_a_given_b independent = .ok ok) :
    ok = true → valid p_a ∧ valid p_b ∧ valid p_ab ∧ valid p_a_given_b ∧
      0 < val p_b ∧ val p_b ≤ 1 ∧ 0 ≤ val p_a ∧ val p_a ≤ 1 ∧
      0 ≤ val p_ab ∧ val p_ab ≤ val p_b ∧
      val p_a_given_b * val p_b = val p_ab ∧
      independent = decide (val p_ab = val p_a * val p_b) := by
  intro hok
  subst hok
  unfold stats.check_cond_prob at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hpa : valid p_a := fun zz => by simpa using ez1.mpr zz
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hpb : valid p_b := fun zz => by simpa using ez2.mpr zz
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hpab : valid p_ab := fun zz => by simpa using ez3.mpr zz
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hpagb : valid p_a_given_b := fun zz => by simpa using ez4.mpr zz
          obtain ⟨zero, hzero, h⟩ := bind_ok h
          obtain ⟨_, ezero⟩ := from_u128_pair_ok (by decide) hzero
          have h0 : val zero = 0 := by rw [ezero]; simp
          obtain ⟨one, hone, h⟩ := bind_ok h
          obtain ⟨_, eone⟩ := from_u128_pair_ok (by decide) hone
          have h1 : val one = 1 := by rw [eone]; simp
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          cases b1 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            have hpb_pos : 0 < val p_b := by
              have hc := (check_order_ok hb1).mp rfl
              rw [h0] at hc; exact hc.2.2
            obtain ⟨b2, hb2, h⟩ := bind_ok h
            cases b2 with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have hpb_le1 : val p_b ≤ 1 := by
                have hc := (check_order_ok hb2).mp rfl
                rw [h1] at hc; exact hc.2.2
              obtain ⟨b3, hb3, h⟩ := bind_ok h
              cases b3 with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hpa_nn : 0 ≤ val p_a := by
                  have hc := (check_order_ok hb3).mp rfl
                  rw [h0] at hc; exact hc.2.2
                obtain ⟨b4, hb4, h⟩ := bind_ok h
                cases b4 with
                | false => simp at h
                | true =>
                  simp only [ite_true] at h
                  have hpa_le1 : val p_a ≤ 1 := by
                    have hc := (check_order_ok hb4).mp rfl
                    rw [h1] at hc; exact hc.2.2
                  obtain ⟨b5, hb5, h⟩ := bind_ok h
                  cases b5 with
                  | false => simp at h
                  | true =>
                    simp only [ite_true] at h
                    have hpab_nn : 0 ≤ val p_ab := by
                      have hc := (check_order_ok hb5).mp rfl
                      rw [h0] at hc; exact hc.2.2
                    obtain ⟨b6, hb6, h⟩ := bind_ok h
                    cases b6 with
                    | false => simp at h
                    | true =>
                      simp only [ite_true] at h
                      have hpab_leb : val p_ab ≤ val p_b :=
                        ((check_order_ok hb6).mp rfl).2.2
                      obtain ⟨ragb, hragb, h⟩ := bind_ok h
                      obtain ⟨vagb, eagb⟩ := clone_ok hpagb hragb
                      obtain ⟨rb1, hrb1, h⟩ := bind_ok h
                      obtain ⟨vb1, eb1⟩ := clone_ok hpb hrb1
                      obtain ⟨lhs1, hlhs1, h⟩ := bind_ok h
                      obtain ⟨vlhs1, elhs1⟩ := mul_ok vagb vb1 hlhs1
                      obtain ⟨beq, hbeq, h⟩ := bind_ok h
                      cases beq with
                      | false => simp at h
                      | true =>
                        simp only [ite_true] at h
                        have eq1 := same_ok vlhs1 hpab hbeq
                        have heq_cond : val p_a_given_b * val p_b = val p_ab := by
                          have := of_decide_eq_true eq1.symm
                          rw [elhs1, eagb, eb1] at this
                          exact this
                        obtain ⟨ra2, hra2, h⟩ := bind_ok h
                        obtain ⟨va2, ea2⟩ := clone_ok hpa hra2
                        obtain ⟨prod, hprod, h⟩ := bind_ok h
                        obtain ⟨vprod, eprod⟩ := mul_ok va2 vb1 hprod
                        obtain ⟨ind_b, hind_b, h⟩ := bind_ok h
                        have eq2 := same_ok hpab vprod hind_b
                        rw [eprod, ea2, eb1] at eq2
                        have h_ind_eq : independent = ind_b := by
                          simpa [Result.ok.injEq] using h
                        rw [h_ind_eq, eq2]
                        exact ⟨hpa, hpb, hpab, hpagb, hpb_pos, hpb_le1, hpa_nn, hpa_le1,
                          hpab_nn, hpab_leb, heq_cond, rfl⟩

private theorem factorial_u128_ok (k : Nat) (n : U32) (f : U128) (hk : n.val = k)
    (h : stats.factorial_u128 n = .ok (some f)) :
    f.val = Nat.factorial k := by
  induction k generalizing n f with
  | zero =>
    rw [stats.factorial_u128.eq_def] at h
    have hn0 : n = 0#u32 := UScalar.eq_of_val_eq (by simpa using hk)
    have hn34 : ¬ (0#u32 > 34#u32) := by decide
    simp only [hn0, hn34, ite_false, ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp
  | succ k ih =>
    rw [stats.factorial_u128.eq_def] at h
    by_cases hgt : n > 34#u32
    · simp [hgt] at h
    · simp only [hgt, ite_false] at h
      have hn_ne : n ≠ 0#u32 := fun heq => by subst heq; simp at hk
      simp only [hn_ne, ite_false] at h
      obtain ⟨prev_n, hpn, h⟩ := bind_ok h
      have hpn_val : prev_n.val = k := by
        have sp := ok_of_spec (U32.sub_spec (by scalar_tac)) hpn
        scalar_tac
      obtain ⟨opt_prev, hopt, h⟩ := bind_ok h
      cases opt_prev with
      | none => simp at h
      | some prev =>
        simp only at h
        have hprev := ih prev_n prev hpn_val hopt
        obtain ⟨cn, hcn, h⟩ := bind_ok h
        obtain rfl := lift_ok hcn
        have hmul_spec := U128.checked_mul_bv_spec prev (UScalar.cast .U128 n)
        have hmul : U128.checked_mul prev (UScalar.cast .U128 n) = some f := (lift_ok h).symm
        rw [hmul] at hmul_spec
        have hcast : (UScalar.cast .U128 n).val = n.val := by scalar_tac
        rw [hmul_spec.2.1, hprev, hcast, hk, Nat.factorial_succ, Nat.mul_comm]

/-- Exact factorial certificate: `fact.val = Nat.factorial n.val`. -/
theorem check_factorial_ok {n : U32} {fact : U128} {ok : Bool}
    (h : stats.check_factorial n fact = .ok ok) :
    ok = true → fact.val = Nat.factorial n.val := by
  intro hok
  subst hok
  unfold stats.check_factorial at h
  obtain ⟨opt, hopt, h⟩ := bind_ok h
  cases opt with
  | none => simp at h
  | some v =>
    simp only [Result.ok.injEq, decide_eq_true_eq] at h
    subst h
    exact factorial_u128_ok n.val n v rfl hopt

/-- Exact permutation & combination certificate: `k ≤ n`,
`perm * (n - k)! = n!`, and `comb * k! = perm`. -/
theorem check_perm_comb_ok {n k : U32} {fact_n fact_nk fact_k perm comb : U128} {ok : Bool}
    (h : stats.check_perm_comb n k fact_n fact_nk fact_k perm comb = .ok ok) :
    ok = true → k.val ≤ n.val ∧
      perm.val * Nat.factorial (n.val - k.val) = Nat.factorial n.val ∧
      comb.val * Nat.factorial k.val = perm.val := by
  intro hok
  subst hok
  unfold stats.check_perm_comb at h
  by_cases hgt : k > n
  · simp [hgt] at h
  · simp only [hgt, ite_false] at h
    have hkn : k.val ≤ n.val := by scalar_tac
    obtain ⟨bfn, hbfn, h⟩ := bind_ok h
    cases bfn with
    | false => simp at h
    | true =>
      simp only [ite_true] at h
      have hfn : fact_n.val = Nat.factorial n.val := check_factorial_ok hbfn rfl
      obtain ⟨nk, hnk, h⟩ := bind_ok h
      have enk := ok_of_spec (U32.sub_spec (by scalar_tac)) hnk
      have hnk_val : nk.val = n.val - k.val := by scalar_tac
      obtain ⟨bfnk, hbfnk, h⟩ := bind_ok h
      cases bfnk with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hfnk : fact_nk.val = Nat.factorial (n.val - k.val) := by
          rw [← hnk_val]
          exact check_factorial_ok hbfnk rfl
        obtain ⟨bfk, hbfk, h⟩ := bind_ok h
        cases bfk with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hfk : fact_k.val = Nat.factorial k.val := check_factorial_ok hbfk rfl
          obtain ⟨o1, ho1, h⟩ := bind_ok h
          obtain rfl := lift_ok ho1
          have hp_spec := U128.checked_mul_bv_spec perm fact_nk
          cases hp : U128.checked_mul perm fact_nk with
          | none => rw [hp] at h; simp at h
          | some prod1 =>
            rw [hp] at h hp_spec
            simp only at h
            by_cases hp_eq : prod1 = fact_n
            · subst hp_eq
              simp only [bne_self_eq_false, Bool.false_eq_true, ite_false] at h
              have hperm : perm.val * Nat.factorial (n.val - k.val) = Nat.factorial n.val := by
                rw [← hfn, hp_spec.2.1, hfnk]
              obtain ⟨o2, ho2, h⟩ := bind_ok h
              obtain rfl := lift_ok ho2
              have hc_spec := U128.checked_mul_bv_spec comb fact_k
              cases hc : U128.checked_mul comb fact_k with
              | none => rw [hc] at h; simp at h
              | some prod2 =>
                rw [hc] at h hc_spec
                simp only [Result.ok.injEq, decide_eq_true_eq] at h
                have hcomb : comb.val * Nat.factorial k.val = perm.val := by
                  rw [← h, hc_spec.2.1, hfk]
                exact ⟨hkn, hperm, hcomb⟩
            · have hbne : (prod1 != fact_n) = true := bne_iff_ne.mpr hp_eq
              simp [hbne] at h

private theorem sum_abs_dev_ok (ds : List fraction.Ratio) (data : Slice fraction.Ratio)
    (mean acc res : fraction.Ratio)
    (hds : data.val = ds) (hv : ∀ x ∈ ds, valid x) (hmean : valid mean) (hacc : valid acc)
    (h : stats.sum_abs_dev data mean acc = .ok (some res)) :
    valid res ∧ val res = val acc + absDevSum (val mean) ds := by
  induction ds generalizing data acc with
  | nil =>
    rw [stats.sum_abs_dev.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_true : b = true := by
      have : core.slice.Slice.is_empty data = .ok true := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_true
    simp only [ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp [absDevSum, hacc]
  | cons x0 ds' ih =>
    rw [stats.sum_abs_dev.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb_false : b = false := by
      have : core.slice.Slice.is_empty data = .ok false := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb_false
    simp only [Bool.false_eq_true, ite_false] at h
    have hx0 : valid x0 := hv x0 (by simp)
    obtain ⟨hd, hhd, h⟩ := bind_ok h
    have hfirst : data.index_usize 0#usize = .ok x0 := by simp [Slice.index_usize, hds]
    rw [hfirst, Result.ok.injEq] at hhd
    subst hhd
    obtain ⟨cx0, hcx0, h⟩ := bind_ok h
    obtain ⟨vx0, ex0⟩ := clone_ok hx0 hcx0
    obtain ⟨cmean, hcmean, h⟩ := bind_ok h
    obtain ⟨vmean, emean⟩ := clone_ok hmean hcmean
    obtain ⟨diff, hdiff, h⟩ := bind_ok h
    obtain ⟨vdiff, ediff⟩ := sub_ok vx0 vmean hdiff
    obtain ⟨ord, hord, h⟩ := bind_ok h
    have eord := cmp_ok vdiff hord
    obtain ⟨ad, had, h⟩ := bind_ok h
    have had_ok : valid ad ∧ val ad = |val diff| := by
      rcases lt_trichotomy (val diff) 0 with hlt | heq | hgt
      · simp only [hlt, ↓reduceIte] at eord
        subst eord
        obtain ⟨vad, ead⟩ := neg_ok vdiff had
        exact ⟨vad, by rw [ead, abs_of_neg hlt]⟩
      · simp only [heq, lt_self_iff_false, ↓reduceIte] at eord
        subst eord
        rw [Result.ok.injEq] at had
        subst had
        exact ⟨vdiff, by rw [heq, abs_zero]⟩
      · have hnot : ¬ (val diff < 0) := not_lt.mpr hgt.le
        simp only [hnot, hgt.ne', ↓reduceIte] at eord
        subst eord
        rw [Result.ok.injEq] at had
        subst had
        exact ⟨vdiff, by rw [abs_of_pos hgt]⟩
    obtain ⟨next, hnext, h⟩ := bind_ok h
    obtain ⟨vnext, enext⟩ := add_ok hacc had_ok.1 hnext
    obtain ⟨tail, htail, h⟩ := bind_ok h
    have hdrop : core.slice.index.Slice.index
        (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
        data { start := 1#usize } = .ok (data.drop 1#usize) := by
      simp [core.slice.index.Slice.index,
        core.slice.index.SliceIndexRangeFromUsizeSlice.index, hds]
    rw [hdrop, Result.ok.injEq] at htail
    subst htail
    have hxs : (data.drop 1#usize).val = ds' := by simp [hds]
    have hv' : ∀ x ∈ ds', valid x := fun x hx => hv x (by simp [hx])
    obtain ⟨hvres, hval⟩ := ih (data.drop 1#usize) next hxs hv' vnext h
    refine ⟨hvres, ?_⟩
    rw [hval, enext, had_ok.2, ediff, ex0, emean]
    simp only [absDevSum]
    ring

/-- Mean absolute deviation certificate: `data` is nonempty, `mean`, `mad`, and all entries are
valid, `data.length * val mean = ratioSum data`, and
`data.length * val mad = absDevSum (val mean) data`. -/
theorem check_mad_ok {data : Slice fraction.Ratio} {mean mad : fraction.Ratio} {ok : Bool}
    (h : stats.check_mad data mean mad = .ok ok) :
    ok = true → data.val ≠ [] ∧ valid mean ∧ valid mad ∧ (∀ x ∈ data.val, valid x) ∧
      (data.val.length : ℚ) * val mean = ratioSum data.val ∧
      (data.val.length : ℚ) * val mad = absDevSum (val mean) data.val := by
  intro hok
  subst hok
  unfold stats.check_mad at h
  simp only at h
  obtain ⟨zmad, hzmad, h⟩ := bind_ok h
  have ezmad := is_zero_ok hzmad
  simp only [deref_val] at ezmad
  cases zmad with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hmad : valid mad := fun zz => by simpa using ezmad.mpr zz
    obtain ⟨bm, hbm, h⟩ := bind_ok h
    cases bm with
    | false => simp at h
    | true =>
      simp only [ite_true] at h
      obtain ⟨hne, hmean, hv, hmean_eq⟩ := check_mean_ok hbm rfl
      obtain ⟨z0, hz0, h⟩ := bind_ok h
      obtain ⟨vz0, ez0⟩ := from_u128_pair_ok (by decide) hz0
      have ez0' : val z0 = 0 := by rw [ez0]; norm_num
      obtain ⟨opt, hopt, h⟩ := bind_ok h
      cases opt with
      | none => simp at h
      | some acc =>
        simp only at h
        obtain ⟨vacc, eacc⟩ := sum_abs_dev_ok data.val data mean z0 acc rfl hv hmean vz0 hopt
        obtain ⟨n_u128, hn_u128, h⟩ := bind_ok h
        obtain rfl := lift_ok hn_u128
        have hn_cast : (UScalar.cast .U128 (Slice.len data)).val = (Slice.len data).val := by
          apply UScalar.cast_val_mod_pow_greater_numBits_eq
          cases System.Platform.numBits_eq <;> simp [UScalarTy.numBits, *]
        have hn_val : (UScalar.cast .U128 (Slice.len data)).val = data.val.length := by
          rw [hn_cast]; simp [Slice.len]
        obtain ⟨n_rat, hn_rat, h⟩ := bind_ok h
        obtain ⟨vn_rat, en_rat⟩ := from_u128_pair_ok (by decide) hn_rat
        have en_rat' : val n_rat = (data.val.length : ℚ) := by rw [en_rat, hn_val]; simp
        obtain ⟨rm, hrm, h⟩ := bind_ok h
        obtain ⟨vm, em⟩ := clone_ok hmad hrm
        obtain ⟨lhs, hlhs, h⟩ := bind_ok h
        obtain ⟨vlhs, elhs⟩ := mul_ok vn_rat vm hlhs
        have eq := same_ok vlhs vacc h
        have heq : val lhs = val acc := of_decide_eq_true eq.symm
        rw [elhs, en_rat', em, eacc, ez0', zero_add] at heq
        exact ⟨hne, hmean, hmad, hv, hmean_eq, heq⟩

private theorem check_subslice_median_ok {sorted : Slice fraction.Ratio}
    {start len : Usize} {median : fraction.Ratio}
    (hv : ∀ x ∈ sorted.val, valid x)
    (h : stats.check_subslice_median sorted start len median = .ok true) :
    valid median ∧ isSliceMedian sorted.val start.val len.val (val median) := by
  unfold stats.check_subslice_median at h
  simp only at h
  by_cases hlen0 : len = 0#usize
  · simp [hlen0] at h
  · simp only [hlen0, ite_false] at h
    have hlen_pos : 0 < len.val := by
      have : len.val ≠ 0 := fun hz => hlen0 (UScalar.eq_of_val_eq hz)
      omega
    by_cases hstart_gt : start > Slice.len sorted
    · simp [hstart_gt] at h
    · simp only [hstart_gt, ite_false] at h
      have hstart_le : start.val ≤ sorted.val.length := by
        have : start.val ≤ (Slice.len sorted).val := by scalar_tac
        simpa [Slice.len] using this
      obtain ⟨rem_len, hrem_len, h⟩ := bind_ok h
      have erem_len := ok_of_spec (Usize.sub_spec (by scalar_tac)) hrem_len
      have hrem_len_val : rem_len.val = sorted.val.length - start.val := by
        have : rem_len.val = (Slice.len sorted).val - start.val := by scalar_tac
        simpa [Slice.len] using this
      by_cases hlen_gt : len > rem_len
      · simp [hlen_gt] at h
      · simp only [hlen_gt, ite_false] at h
        have hbound : start.val + len.val ≤ sorted.val.length := by
          have : len.val ≤ rem_len.val := by scalar_tac
          omega
        obtain ⟨zm, hzm, h⟩ := bind_ok h
        have ezm := is_zero_ok hzm
        simp only [deref_val] at ezm
        cases zm with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hmed : valid median := fun zz => by simpa using ezm.mpr zz
          obtain ⟨mid, hmid, h⟩ := bind_ok h
          have emid := ok_of_spec (Usize.div_spec len (by decide)) hmid
          have hmid_val : mid.val = len.val / 2 := by scalar_tac
          have hadd_ok : start.val + mid.val ≤ Usize.max := by
            have hmax : sorted.val.length ≤ Usize.max := by
              have := (Slice.len sorted).hBounds
              simp
            omega
          obtain ⟨hi, hhi, h⟩ := bind_ok h
          have ehi := ok_of_spec (Usize.add_spec hadd_ok) hhi
          have hhi_val : hi.val = start.val + len.val / 2 := by
            have : hi.val = start.val + mid.val := by scalar_tac
            omega
          obtain ⟨rem, hrem, h⟩ := bind_ok h
          have erem := ok_of_spec (Usize.rem_spec len (by decide)) hrem
          have hrem_val : rem.val = len.val % 2 := by scalar_tac
          refine ⟨hmed, hlen_pos, hbound, ?_⟩
          by_cases hodd : rem = 1#usize
          · simp only [hodd, ite_true] at h
            have hmod1 : len.val % 2 = 1 := by rw [← hrem_val, hodd]; rfl
            simp only [hmod1, ite_true]
            have hhi_b : hi.val < sorted.length := by simp [Slice.length]; omega
            obtain ⟨shi, hshi, h⟩ := bind_ok h
            have eshi := ok_of_spec (Slice.index_usize_spec sorted hi hhi_b) hshi
            have hv_shi : valid shi := by
              rw [eshi]
              exact hv _ (List.getElem_mem hhi_b)
            have eq := same_ok hv_shi hmed h
            have heq : val shi = val median := of_decide_eq_true eq.symm
            have hhi_len : start.val + len.val / 2 < sorted.val.length := by omega
            have hget : shi = sorted.val[start.val + len.val / 2]'hhi_len := by
              rw [eshi]
              exact getElem_idx_eq hhi_b hhi_len hhi_val
            rw [hget] at heq
            exact ⟨hhi_len, heq.symm⟩
          · simp only [hodd, ite_false] at h
            have hmod0 : len.val % 2 ≠ 1 := by
              intro h1
              have : rem.val = 1 := by rw [hrem_val, h1]
              exact hodd (UScalar.eq_of_val_eq (by simpa using this))
            simp only [hmod0, ite_false]
            have hhi_ge1 : 1 ≤ hi.val := by omega
            have hhi_b : hi.val < sorted.length := by simp [Slice.length]; omega
            obtain ⟨lo, hlo, h⟩ := bind_ok h
            have elo := ok_of_spec (Usize.sub_spec (by scalar_tac)) hlo
            have hlo_val : lo.val = start.val + len.val / 2 - 1 := by
              have : lo.val = hi.val - 1 := by scalar_tac
              omega
            have hlo_b : lo.val < sorted.length := by simp [Slice.length]; omega
            obtain ⟨two, htwo, h⟩ := bind_ok h
            obtain ⟨vtwo, etwo⟩ := from_u128_pair_ok (by decide) htwo
            obtain ⟨rm, hrm, h⟩ := bind_ok h
            obtain ⟨vm, em⟩ := clone_ok hmed hrm
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := mul_ok vtwo vm hlhs
            obtain ⟨s1, hs1, h⟩ := bind_ok h
            have es1 := ok_of_spec (Slice.index_usize_spec sorted lo hlo_b) hs1
            have hvs1 : valid s1 := by
              rw [es1]
              exact hv _ (List.getElem_mem hlo_b)
            obtain ⟨rs1, hrs1, h⟩ := bind_ok h
            obtain ⟨vrs1, ers1⟩ := clone_ok hvs1 hrs1
            obtain ⟨s2, hs2, h⟩ := bind_ok h
            have es2 := ok_of_spec (Slice.index_usize_spec sorted hi hhi_b) hs2
            have hvs2 : valid s2 := by
              rw [es2]
              exact hv _ (List.getElem_mem hhi_b)
            obtain ⟨rs2, hrs2, h⟩ := bind_ok h
            obtain ⟨vrs2, ers2⟩ := clone_ok hvs2 hrs2
            obtain ⟨rhs, hrhs, h⟩ := bind_ok h
            obtain ⟨vrhs, erhs⟩ := add_ok vrs1 vrs2 hrhs
            have eq := same_ok vlhs vrhs h
            have heq : val lhs = val rhs := of_decide_eq_true eq.symm
            rw [elhs, erhs, etwo, em, ers1, ers2] at heq
            have h2 : ((2#u128).val : ℚ) / ((1#u128).val : ℚ) = 2 := by simp
            rw [h2] at heq
            have hlo_len : start.val + len.val / 2 - 1 < sorted.val.length := by omega
            have hhi_len : start.val + len.val / 2 < sorted.val.length := by omega
            have hg1 : s1 = sorted.val[start.val + len.val / 2 - 1]'hlo_len := by
              rw [es1]; exact getElem_idx_eq hlo_b hlo_len hlo_val
            have hg2 : s2 = sorted.val[start.val + len.val / 2]'hhi_len := by
              rw [es2]; exact getElem_idx_eq hhi_b hhi_len hhi_val
            rw [hg1, hg2] at heq
            exact ⟨hlo_len, hhi_len, heq⟩

/-- Sorted-slice quartiles and IQR certificate (both exclusive and inclusive halves):
`sorted.length ≥ 2`, all values valid and sorted, `q2` is the full median, `q1` and `q3` are
the lower and upper half medians for `half = if inclusive then n - n / 2 else n / 2`, and
`val iqr = val q3 - val q1`. -/
theorem check_quartiles_ok {sorted : Slice fraction.Ratio} {inclusive : Bool}
    {q1 q2 q3 iqr : fraction.Ratio} {ok : Bool}
    (h : stats.check_quartiles sorted inclusive q1 q2 q3 iqr = .ok ok) :
    ok = true → 2 ≤ sorted.val.length ∧ valid q1 ∧ valid q2 ∧ valid q3 ∧ valid iqr ∧
      (∀ x ∈ sorted.val, valid x) ∧ isSorted sorted.val ∧
      isSliceMedian sorted.val 0 sorted.val.length (val q2) ∧
      (let half := if inclusive then sorted.val.length - sorted.val.length / 2
                   else sorted.val.length / 2
       isSliceMedian sorted.val 0 half (val q1) ∧
       isSliceMedian sorted.val (sorted.val.length - half) half (val q3)) ∧
      val iqr = val q3 - val q1 := by
  intro hok
  subst hok
  unfold stats.check_quartiles at h
  simp only at h
  by_cases hlt2 : Slice.len sorted < 2#usize
  · simp [hlt2] at h
  · simp only [hlt2, ite_false] at h
    have hn2 : 2 ≤ sorted.val.length := by
      have : (2#usize).val ≤ (Slice.len sorted).val := by scalar_tac
      simpa [Slice.len] using this
    obtain ⟨zi, hzi, h⟩ := bind_ok h
    have ezi := is_zero_ok hzi
    simp only [deref_val] at ezi
    cases zi with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hiqr : valid iqr := fun zz => by simpa using ezi.mpr zz
      obtain ⟨bm, hbm, h⟩ := bind_ok h
      cases bm with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        obtain ⟨_, hq2, hv, hsort, hq2_med⟩ := check_sorted_median_ok hbm rfl
        have hq2_slice : isSliceMedian sorted.val 0 sorted.val.length (val q2) := by
          refine ⟨by omega, by omega, ?_⟩
          simpa using hq2_med
        obtain ⟨half, hhalf, h⟩ := bind_ok h
        have hhalf_val : half.val =
            if inclusive then sorted.val.length - sorted.val.length / 2
            else sorted.val.length / 2 := by
          cases inclusive with
          | true =>
            simp only [ite_true] at hhalf ⊢
            obtain ⟨d, hd, hsub⟩ := bind_ok hhalf
            have ed := ok_of_spec (Usize.div_spec (Slice.len sorted) (by decide)) hd
            have hd_val : d.val = sorted.val.length / 2 := by
              have : d.val = (Slice.len sorted).val / (2#usize).val := by scalar_tac
              simpa [Slice.len] using this
            have esub := ok_of_spec (Usize.sub_spec (by scalar_tac)) hsub
            have : half.val = (Slice.len sorted).val - d.val := by scalar_tac
            simp [Slice.len, hd_val] at this
            exact this
          | false =>
            simp only [Bool.false_eq_true, ite_false] at hhalf ⊢
            have ed := ok_of_spec (Usize.div_spec (Slice.len sorted) (by decide)) hhalf
            have : half.val = (Slice.len sorted).val / (2#usize).val := by scalar_tac
            simpa [Slice.len] using this
        obtain ⟨b1, hb1, h⟩ := bind_ok h
        cases b1 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          obtain ⟨hq1, hq1_med⟩ := check_subslice_median_ok hv hb1
          have hhalf_le : half.val ≤ (Slice.len sorted).val := by
            simp only [Slice.len, hhalf_val]
            cases inclusive with
            | false => simp only [Bool.false_eq_true, ite_false]; exact Nat.div_le_self _ _
            | true => simp only [ite_true]; exact Nat.sub_le _ _
          obtain ⟨start3, hstart3, h⟩ := bind_ok h
          have estart3 := ok_of_spec (Usize.sub_spec hhalf_le) hstart3
          have hstart3_val : start3.val = sorted.val.length - half.val := by
            have : start3.val = (Slice.len sorted).val - half.val := by scalar_tac
            simpa [Slice.len] using this
          obtain ⟨b3, hb3, h⟩ := bind_ok h
          cases b3 with
          | false => simp at h
          | true =>
            simp only [ite_true] at h
            obtain ⟨hq3, hq3_med⟩ := check_subslice_median_ok hv hb3
            obtain ⟨rq3, hrq3, h⟩ := bind_ok h
            obtain ⟨vq3, eq3⟩ := clone_ok hq3 hrq3
            obtain ⟨rq1, hrq1, h⟩ := bind_ok h
            obtain ⟨vq1, eq1⟩ := clone_ok hq1 hrq1
            obtain ⟨diff, hdiff, h⟩ := bind_ok h
            obtain ⟨vdiff, ediff⟩ := sub_ok vq3 vq1 hdiff
            have eq := same_ok vdiff hiqr h
            have heq : val diff = val iqr := of_decide_eq_true eq.symm
            rw [ediff, eq3, eq1] at heq
            have hq1_med' : isSliceMedian sorted.val 0
                (if inclusive then sorted.val.length - sorted.val.length / 2
                 else sorted.val.length / 2) (val q1) := by
              simpa [hhalf_val] using hq1_med
            have hq3_med' : isSliceMedian sorted.val
                (sorted.val.length -
                  (if inclusive then sorted.val.length - sorted.val.length / 2
                   else sorted.val.length / 2))
                (if inclusive then sorted.val.length - sorted.val.length / 2
                 else sorted.val.length / 2) (val q3) := by
              simpa [hstart3_val, hhalf_val] using hq3_med
            exact ⟨hn2, hq1, hq2, hq3, hiqr, hv, hsort, hq2_slice, ⟨hq1_med', hq3_med'⟩, heq.symm⟩

/-- Two-way contingency table cell certificate: positive totals, valid counts bounded by row,
column, and grand totals, and exact joint, row-conditional, and column-conditional frequencies. -/
theorem check_two_way_cell_ok {cell row_total col_total grand_total : U128}
    {joint row_cond col_cond : fraction.Ratio} {ok : Bool}
    (h : stats.check_two_way_cell cell row_total col_total grand_total joint row_cond col_cond = .ok ok) :
    ok = true → 0 < grand_total.val ∧ 0 < row_total.val ∧ 0 < col_total.val ∧
      cell.val ≤ row_total.val ∧ row_total.val ≤ grand_total.val ∧
      cell.val ≤ col_total.val ∧ col_total.val ≤ grand_total.val ∧
      valid joint ∧ valid row_cond ∧ valid col_cond ∧
      val joint = (cell.val : ℚ) / (grand_total.val : ℚ) ∧
      val row_cond = (cell.val : ℚ) / (row_total.val : ℚ) ∧
      val col_cond = (cell.val : ℚ) / (col_total.val : ℚ) := by
  intro hok
  subst hok
  unfold stats.check_two_way_cell at h
  by_cases hrg : row_total > grand_total
  · simp [hrg] at h
  · simp only [hrg, ite_false] at h
    have hrow_le : row_total.val ≤ grand_total.val := by scalar_tac
    by_cases hcg : col_total > grand_total
    · simp [hcg] at h
    · simp only [hcg, ite_false] at h
      have hcol_le : col_total.val ≤ grand_total.val := by scalar_tac
      obtain ⟨bj, hbj, h⟩ := bind_ok h
      cases bj with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        obtain ⟨hgt_pos, _, hjoint, ejoint⟩ := check_relative_freq_ok hbj rfl
        obtain ⟨br, hbr, h⟩ := bind_ok h
        cases br with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          obtain ⟨hrow_pos, hcell_row, hrc, erc⟩ := check_relative_freq_ok hbr rfl
          obtain ⟨hcol_pos, hcell_col, hcc, ecc⟩ := check_relative_freq_ok h rfl
          exact ⟨hgt_pos, hrow_pos, hcol_pos, hcell_row, hrow_le, hcell_col, hcol_le,
            hjoint, hrc, hcc, ejoint, erc, ecc⟩

#print axioms check_relative_freq_ok
#print axioms check_mean_ok
#print axioms check_variance_ok
#print axioms check_sorted_median_ok
#print axioms check_prob_event_ok
#print axioms check_cond_prob_ok
#print axioms check_factorial_ok
#print axioms check_perm_comb_ok
#print axioms check_mad_ok
#print axioms check_quartiles_ok
#print axioms check_two_way_cell_ok
end TeacherKit.Stats

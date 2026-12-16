import Order

/-! Exactness of the kit's standalone regression residual, LSRL normal-equations, sample
inference, plot-axis scale, and histogram bin conservation checkers (`school/data.rs`). -/

namespace TeacherKit.Data
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic
  TeacherKit.Order

/-- Pure rational sum of a list of fractions. -/
def sumQ : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => val x + sumQ xs

/-- Pure sum of squared deviations `Σ (x_i - xm)^2`. -/
def sxxQ (xm : ℚ) : List fraction.Ratio → ℚ
  | [] => 0
  | x :: xs => (val x - xm) * (val x - xm) + sxxQ xm xs

/-- Pure sum of cross-deviations `Σ (x_i - xm) * (y_i - ym)`. -/
def sxyQ (xm ym : ℚ) : List fraction.Ratio → List fraction.Ratio → ℚ
  | [], _ => 0
  | _, [] => 0
  | x :: xs, y :: ys => (val x - xm) * (val y - ym) + sxyQ xm ym xs ys

/-- Pure natural sum of a list of `U128` bin counts. -/
def binSum (xs : List U128) : Nat :=
  xs.foldl (fun acc x => acc + x.val) 0

/-- Number of entries in `bin_of` whose value equals `target`. -/
def countBin (target : Nat) : List U128 → Nat
  | [] => 0
  | b :: bs => (if b.val = target then 1 else 0) + countBin target bs

private theorem foldl_add (xs : List U128) (k : Nat) :
    xs.foldl (fun acc x => acc + x.val) k = k + xs.foldl (fun acc x => acc + x.val) 0 := by
  induction xs generalizing k with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, Nat.zero_add]
    rw [ih (k + x.val), ih x.val, Nat.add_assoc]

private theorem binSum_cons (b : U128) (bs : List U128) :
    binSum (b :: bs) = b.val + binSum bs := by
  unfold binSum
  simp only [List.foldl_cons, Nat.zero_add]
  exact foldl_add bs b.val

private theorem valid_of_is_zero_false {r : fraction.Ratio} {b : Bool}
    (hb : fraction.is_zero r.bottom.deref = .ok b) (hbf : b = false) : valid r := by
  have ez := is_zero_ok hb
  simp only [deref_val] at ez
  subst hbf
  exact fun zr => by simpa using ez.mpr zr

private theorem all_valid_ok (l : List fraction.Ratio) (xs : Slice fraction.Ratio)
    (hxs : xs.val = l) (h : data.all_valid xs = .ok true) :
    ∀ x ∈ l, valid x := by
  induction l generalizing xs with
  | nil =>
    intro x hx
    cases hx
  | cons a tl ih =>
    rw [data.all_valid.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty xs = .ok false := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨x0, hx0, h⟩ := bind_ok h
    have hfirst : xs.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hxs]
    rw [hfirst, Result.ok.injEq] at hx0
    subst hx0
    obtain ⟨z, hz, h⟩ := bind_ok h
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha : valid a := valid_of_is_zero_false hz rfl
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs' : (xs.drop 1#usize).val = tl := by simp [hxs]
      have htl := ih (xs.drop 1#usize) hxs' h
      intro x hx
      rcases List.mem_cons.mp hx with rfl | hmem
      · exact ha
      · exact htl x hmem

private theorem sum_ratios_ok (l : List fraction.Ratio) (xs : Slice fraction.Ratio)
    {res : fraction.Ratio} (hxs : xs.val = l) (hl : ∀ x ∈ l, valid x)
    (h : data.sum_ratios xs = .ok res) :
    valid res ∧ val res = sumQ l := by
  induction l generalizing xs res with
  | nil =>
    rw [data.sum_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb1 : b = true := by
      have : core.slice.Slice.is_empty xs = .ok true := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb1
    simp only [ite_true] at h
    obtain ⟨vr, er⟩ := from_u128_pair_ok (by decide) h
    have er0 : val res = 0 := by rw [er]; norm_num
    exact ⟨vr, by simp [sumQ, er0]⟩
  | cons a tl ih =>
    rw [data.sum_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty xs = .ok false := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨x0, hx0, h⟩ := bind_ok h
    have hfirst : xs.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hxs]
    rw [hfirst, Result.ok.injEq] at hx0
    subst hx0
    have ha : valid a := hl a List.mem_cons_self
    obtain ⟨ra, hra, h⟩ := bind_ok h
    obtain ⟨va, ea⟩ := clone_ok ha hra
    obtain ⟨tail, htail, h⟩ := bind_ok h
    have hdrop : core.slice.index.Slice.index
        (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
        xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
      simp [core.slice.index.Slice.index,
        core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
    rw [hdrop, Result.ok.injEq] at htail
    subst htail
    obtain ⟨s, hs, h⟩ := bind_ok h
    have hxs' : (xs.drop 1#usize).val = tl := by simp [hxs]
    have htl : ∀ x ∈ tl, valid x := fun x hx => hl x (List.mem_cons_of_mem _ hx)
    obtain ⟨vs, es⟩ := ih (xs.drop 1#usize) hxs' htl hs
    obtain ⟨vres, eres⟩ := add_ok va vs h
    exact ⟨vres, by rw [eres, ea, es]; simp [sumQ]⟩

private theorem sxx_ratios_ok (l : List fraction.Ratio) (xs : Slice fraction.Ratio)
    {xm res : fraction.Ratio} (hxs : xs.val = l) (hl : ∀ x ∈ l, valid x) (hxm : valid xm)
    (h : data.sxx_ratios xs xm = .ok res) :
    valid res ∧ val res = sxxQ (val xm) l := by
  induction l generalizing xs res with
  | nil =>
    rw [data.sxx_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb1 : b = true := by
      have : core.slice.Slice.is_empty xs = .ok true := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb1
    simp only [ite_true] at h
    obtain ⟨vr, er⟩ := from_u128_pair_ok (by decide) h
    have er0 : val res = 0 := by rw [er]; norm_num
    exact ⟨vr, by simp [sxxQ, er0]⟩
  | cons a tl ih =>
    rw [data.sxx_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty xs = .ok false := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨x0, hx0, h⟩ := bind_ok h
    have hfirst : xs.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hxs]
    rw [hfirst, Result.ok.injEq] at hx0
    subst hx0
    have ha : valid a := hl a List.mem_cons_self
    obtain ⟨ra, hra, h⟩ := bind_ok h
    obtain ⟨va, ea⟩ := clone_ok ha hra
    obtain ⟨rxm, hrxm, h⟩ := bind_ok h
    obtain ⟨vxm, exm⟩ := clone_ok hxm hrxm
    obtain ⟨d, hd, h⟩ := bind_ok h
    obtain ⟨vd, ed⟩ := sub_ok va vxm hd
    obtain ⟨rd, hrd, h⟩ := bind_ok h
    obtain ⟨vd', ed'⟩ := clone_ok vd hrd
    obtain ⟨sq, hsq, h⟩ := bind_ok h
    obtain ⟨vsq, esq⟩ := mul_ok vd' vd hsq
    obtain ⟨tail, htail, h⟩ := bind_ok h
    have hdrop : core.slice.index.Slice.index
        (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
        xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
      simp [core.slice.index.Slice.index,
        core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
    rw [hdrop, Result.ok.injEq] at htail
    subst htail
    obtain ⟨rest, hrest, h⟩ := bind_ok h
    have hxs' : (xs.drop 1#usize).val = tl := by simp [hxs]
    have htl : ∀ x ∈ tl, valid x := fun x hx => hl x (List.mem_cons_of_mem _ hx)
    obtain ⟨vrest, erest⟩ := ih (xs.drop 1#usize) hxs' htl hrest
    obtain ⟨vres, eres⟩ := add_ok vsq vrest h
    exact ⟨vres, by rw [eres, esq, ed', ed, ea, exm, erest]; simp [sxxQ]⟩

private theorem sxy_ratios_ok (l1 l2 : List fraction.Ratio)
    (xs ys : Slice fraction.Ratio) {xm ym res : fraction.Ratio}
    (hxs : xs.val = l1) (hys : ys.val = l2) (hlen : l1.length = l2.length)
    (hl1 : ∀ x ∈ l1, valid x) (hl2 : ∀ y ∈ l2, valid y)
    (hxm : valid xm) (hym : valid ym)
    (h : data.sxy_ratios xs ys xm ym = .ok res) :
    valid res ∧ val res = sxyQ (val xm) (val ym) l1 l2 := by
  induction l1 generalizing l2 xs ys res with
  | nil =>
    rw [data.sxy_ratios.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb1 : b = true := by
      have : core.slice.Slice.is_empty xs = .ok true := by
        simp [core.slice.Slice.is_empty, hxs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb1
    simp only [ite_true] at h
    obtain ⟨vr, er⟩ := from_u128_pair_ok (by decide) h
    have er0 : val res = 0 := by rw [er]; norm_num
    exact ⟨vr, by simp [sxyQ, er0]⟩
  | cons a tl ih =>
    cases l2 with
    | nil => simp at hlen
    | cons b bs =>
      have hlen' : tl.length = bs.length := by simpa using hlen
      rw [data.sxy_ratios.eq_def] at h
      obtain ⟨be, hbe, h⟩ := bind_ok h
      have hbe0 : be = false := by
        have : core.slice.Slice.is_empty xs = .ok false := by
          simp [core.slice.Slice.is_empty, hxs]
        rw [this, Result.ok.injEq] at hbe
        exact hbe.symm
      subst hbe0
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨x0, hx0, h⟩ := bind_ok h
      have hfx : xs.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hxs]
      rw [hfx, Result.ok.injEq] at hx0
      subst hx0
      have ha : valid a := hl1 a List.mem_cons_self
      obtain ⟨ra, hra, h⟩ := bind_ok h
      obtain ⟨va, ea⟩ := clone_ok ha hra
      obtain ⟨rxm, hrxm, h⟩ := bind_ok h
      obtain ⟨vxm, exm⟩ := clone_ok hxm hrxm
      obtain ⟨dx, hdx, h⟩ := bind_ok h
      obtain ⟨vdx, edx⟩ := sub_ok va vxm hdx
      obtain ⟨y0, hy0, h⟩ := bind_ok h
      have hfy : ys.index_usize 0#usize = .ok b := by simp [Slice.index_usize, hys]
      rw [hfy, Result.ok.injEq] at hy0
      subst hy0
      have hb : valid b := hl2 b List.mem_cons_self
      obtain ⟨rb, hrb, h⟩ := bind_ok h
      obtain ⟨vb, eb⟩ := clone_ok hb hrb
      obtain ⟨rym, hrym, h⟩ := bind_ok h
      obtain ⟨vym, eym⟩ := clone_ok hym hrym
      obtain ⟨dy, hdy, h⟩ := bind_ok h
      obtain ⟨vdy, edy⟩ := sub_ok vb vym hdy
      obtain ⟨prod, hprod, h⟩ := bind_ok h
      obtain ⟨vprod, eprod⟩ := mul_ok vdx vdy hprod
      obtain ⟨tx, htx, h⟩ := bind_ok h
      have hdropx : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          xs { start := 1#usize } = .ok (xs.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hxs]
      rw [hdropx, Result.ok.injEq] at htx
      subst htx
      obtain ⟨ty, hty, h⟩ := bind_ok h
      have hdropy : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          ys { start := 1#usize } = .ok (ys.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hys]
      rw [hdropy, Result.ok.injEq] at hty
      subst hty
      obtain ⟨rest, hrest, h⟩ := bind_ok h
      have hxs' : (xs.drop 1#usize).val = tl := by simp [hxs]
      have hys' : (ys.drop 1#usize).val = bs := by simp [hys]
      have htl : ∀ x ∈ tl, valid x := fun x hx => hl1 x (List.mem_cons_of_mem _ hx)
      have hbs : ∀ y ∈ bs, valid y := fun y hy => hl2 y (List.mem_cons_of_mem _ hy)
      obtain ⟨vrest, erest⟩ := ih bs (xs.drop 1#usize) (ys.drop 1#usize) hxs' hys' hlen' htl hbs hrest
      obtain ⟨vres, eres⟩ := add_ok vprod vrest h
      exact ⟨vres, by rw [eres, eprod, edx, edy, ea, exm, eb, eym, erest]; simp [sxyQ]⟩

/-- Residual certificate: all five fractions are valid and `residual = y - (slope * x + intercept)`
iff `check_residual` returns true. -/
theorem check_residual_ok {x y slope intercept residual : fraction.Ratio} {ok : Bool}
    (h : data.check_residual x y slope intercept residual = .ok ok) :
    ok = true ↔ valid x ∧ valid y ∧ valid slope ∧ valid intercept ∧ valid residual ∧
      val residual = val y - (val slope * val x + val intercept) := by
  unfold data.check_residual at h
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
      have zy : value y.bottom.val = 0 := ez2.mp rfl
      simp [valid, zy]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hy : valid y := fun zy => by simpa using ez2.mpr zy
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zsl : value slope.bottom.val = 0 := ez3.mp rfl
        simp [valid, zsl]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hsl : valid slope := fun zsl => by simpa using ez3.mpr zsl
        obtain ⟨z4, hz4, h⟩ := bind_ok h
        have ez4 := is_zero_ok hz4
        simp only [deref_val] at ez4
        cases z4 with
        | true =>
          simp only [ite_true, Result.ok.injEq] at h
          subst h
          have zin : value intercept.bottom.val = 0 := ez4.mp rfl
          simp [valid, zin]
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hin : valid intercept := fun zin => by simpa using ez4.mpr zin
          obtain ⟨z5, hz5, h⟩ := bind_ok h
          have ez5 := is_zero_ok hz5
          simp only [deref_val] at ez5
          cases z5 with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have zr : value residual.bottom.val = 0 := ez5.mp rfl
            simp [valid, zr]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hres : valid residual := fun zr => by simpa using ez5.mpr zr
            obtain ⟨rsl, hrsl, h⟩ := bind_ok h
            obtain ⟨vsl, esl⟩ := clone_ok hsl hrsl
            obtain ⟨rx, hrx, h⟩ := bind_ok h
            obtain ⟨vx, ex⟩ := clone_ok hx hrx
            obtain ⟨mx, hmx, h⟩ := bind_ok h
            obtain ⟨vmx, emx⟩ := mul_ok vsl vx hmx
            obtain ⟨rin, hrin, h⟩ := bind_ok h
            obtain ⟨vin, ein⟩ := clone_ok hin hrin
            obtain ⟨pred, hpred, h⟩ := bind_ok h
            obtain ⟨vpred, epred⟩ := add_ok vmx vin hpred
            obtain ⟨ry, hry, h⟩ := bind_ok h
            obtain ⟨vy, ey⟩ := clone_ok hy hry
            obtain ⟨diff, hdiff, h⟩ := bind_ok h
            obtain ⟨vdiff, ediff⟩ := sub_ok vy vpred hdiff
            have eq := same_ok vdiff hres h
            rw [eq, ediff, ey, epred, emx, esl, ex, ein]
            simp [hx, hy, hsl, hin, hres, eq_comm]

/-- LSRL normal-equations certificate: non-empty equal-length slices, all values valid,
`n * x_bar = sum xs`, `n * y_bar = sum ys`, `sxx > 0`, `slope * sxx = sxy`, and
`y_bar = slope * x_bar + intercept`. -/
theorem check_lsrl_ok {xs ys : Slice fraction.Ratio}
    {x_bar y_bar slope intercept : fraction.Ratio} {ok : Bool}
    (h : data.check_lsrl xs ys x_bar y_bar slope intercept = .ok ok) :
    ok = true → xs.val ≠ [] ∧ xs.val.length = ys.val.length ∧
      valid x_bar ∧ valid y_bar ∧ valid slope ∧ valid intercept ∧
      (∀ x ∈ xs.val, valid x) ∧ (∀ y ∈ ys.val, valid y) ∧
      (xs.val.length : ℚ) * val x_bar = sumQ xs.val ∧
      (ys.val.length : ℚ) * val y_bar = sumQ ys.val ∧
      0 < sxxQ (val x_bar) xs.val ∧
      val slope * sxxQ (val x_bar) xs.val = sxyQ (val x_bar) (val y_bar) xs.val ys.val ∧
      val y_bar = val slope * val x_bar + val intercept := by
  intro hok
  subst hok
  unfold data.check_lsrl at h
  simp only at h
  obtain ⟨b0, hb0, h⟩ := bind_ok h
  cases b0 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hne_empty : xs.val ≠ [] := by
      intro hemp
      have : core.slice.Slice.is_empty xs = .ok true := by
        simp [core.slice.Slice.is_empty, hemp]
      rw [this, Result.ok.injEq] at hb0
      cases hb0
    cases hlen_b : (Slice.len xs != Slice.len ys) with
    | true => simp [hlen_b] at h
    | false =>
      simp only [hlen_b, Bool.false_eq_true, ite_false] at h
      have hlen_eq : xs.val.length = ys.val.length := by
        have heq : Slice.len xs = Slice.len ys := by simpa [bne] using hlen_b
        have hv := congrArg UScalar.val heq
        simpa [Slice.len] using hv
      obtain ⟨z1, hz1, h⟩ := bind_ok h
      cases z1 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hxb : valid x_bar := valid_of_is_zero_false hz1 rfl
        obtain ⟨z2, hz2, h⟩ := bind_ok h
        cases z2 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hyb : valid y_bar := valid_of_is_zero_false hz2 rfl
          obtain ⟨z3, hz3, h⟩ := bind_ok h
          cases z3 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hsl : valid slope := valid_of_is_zero_false hz3 rfl
            obtain ⟨z4, hz4, h⟩ := bind_ok h
            cases z4 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hin : valid intercept := valid_of_is_zero_false hz4 rfl
              obtain ⟨bxv, hbxv, h⟩ := bind_ok h
              cases bxv with
              | false => simp at h
              | true =>
                simp only [ite_true] at h
                have hxs_valid := all_valid_ok xs.val xs rfl hbxv
                obtain ⟨byv, hbyv, h⟩ := bind_ok h
                cases byv with
                | false => simp at h
                | true =>
                  simp only [ite_true] at h
                  have hys_valid := all_valid_ok ys.val ys rfl hbyv
                  obtain ⟨len128, hlen128, h⟩ := bind_ok h
                  obtain rfl := lift_ok hlen128
                  have hlen_cast : (UScalar.cast .U128 (Slice.len xs)).val = xs.val.length := by
                    have hc : (UScalar.cast .U128 (Slice.len xs)).val = (Slice.len xs).val := by
                      apply UScalar.cast_val_mod_pow_greater_numBits_eq
                      cases System.Platform.numBits_eq <;> simp [UScalarTy.numBits, *]
                    simpa [Slice.len] using hc
                  obtain ⟨n, hn, h⟩ := bind_ok h
                  obtain ⟨vn, en⟩ := from_u128_pair_ok (by decide) hn
                  have en_val : val n = (xs.val.length : ℚ) := by
                    rw [en, hlen_cast]
                    norm_num
                  obtain ⟨rn1, hrn1, h⟩ := bind_ok h
                  obtain ⟨vn1, en1⟩ := clone_ok vn hrn1
                  obtain ⟨rxb1, hrxb1, h⟩ := bind_ok h
                  obtain ⟨vxb1, exb1⟩ := clone_ok hxb hrxb1
                  obtain ⟨nxb, hnxb, h⟩ := bind_ok h
                  obtain ⟨vnxb, enxb⟩ := mul_ok vn1 vxb1 hnxb
                  obtain ⟨sx, hsx, h⟩ := bind_ok h
                  obtain ⟨vsx, esx⟩ := sum_ratios_ok xs.val xs rfl hxs_valid hsx
                  obtain ⟨bmx, hbmx, h⟩ := bind_ok h
                  cases bmx with
                  | false => simp at h
                  | true =>
                    simp only [ite_true] at h
                    have eq_mx := same_ok vnxb vsx hbmx
                    have hmx : (xs.val.length : ℚ) * val x_bar = sumQ xs.val := by
                      have h1 : val nxb = val sx := of_decide_eq_true eq_mx.symm
                      rw [enxb, en1, en_val, exb1, esx] at h1
                      exact h1
                    obtain ⟨ryb1, hryb1, h⟩ := bind_ok h
                    obtain ⟨vyb1, eyb1⟩ := clone_ok hyb hryb1
                    obtain ⟨nyb, hnyb, h⟩ := bind_ok h
                    obtain ⟨vnyb, enyb⟩ := mul_ok vn1 vyb1 hnyb
                    obtain ⟨sy, hsy, h⟩ := bind_ok h
                    obtain ⟨vsy, esy⟩ := sum_ratios_ok ys.val ys rfl hys_valid hsy
                    obtain ⟨bmy, hbmy, h⟩ := bind_ok h
                    cases bmy with
                    | false => simp at h
                    | true =>
                      simp only [ite_true] at h
                      have eq_my := same_ok vnyb vsy hbmy
                      have hmy : (ys.val.length : ℚ) * val y_bar = sumQ ys.val := by
                        have h1 : val nyb = val sy := of_decide_eq_true eq_my.symm
                        rw [enyb, en1, en_val, hlen_eq, eyb1, esy] at h1
                        exact h1
                      obtain ⟨sxx, hsxx, h⟩ := bind_ok h
                      obtain ⟨vsxx, esxx⟩ := sxx_ratios_ok xs.val xs rfl hxs_valid hxb hsxx
                      obtain ⟨sxy, hsxy, h⟩ := bind_ok h
                      obtain ⟨vsxy, esxy⟩ :=
                        sxy_ratios_ok xs.val ys.val xs ys rfl rfl hlen_eq hxs_valid hys_valid hxb hyb hsxy
                      obtain ⟨osxx, hosxx, h⟩ := bind_ok h
                      have eosxx := cmp_ok vsxx hosxx
                      obtain ⟨bsxx, hbsxx, h⟩ := bind_ok h
                      rcases lt_trichotomy (val sxx) 0 with hslt | hseq | hsgt
                      · simp only [hslt, ↓reduceIte] at eosxx; subst eosxx
                        rw [Result.ok.injEq] at hbsxx; subst hbsxx
                        simp at h
                      · simp only [hseq, lt_self_iff_false, ↓reduceIte] at eosxx; subst eosxx
                        rw [Result.ok.injEq] at hbsxx; subst hbsxx
                        simp at h
                      · have hsnot : ¬ (val sxx < 0) := not_lt.mpr hsgt.le
                        simp only [hsnot, hsgt.ne', ↓reduceIte] at eosxx; subst eosxx
                        rw [Result.ok.injEq] at hbsxx; subst hbsxx
                        simp only [ite_true] at h
                        have hsxx_pos : 0 < sxxQ (val x_bar) xs.val := by rw [← esxx]; exact hsgt
                        obtain ⟨rsl1, hrsl1, h⟩ := bind_ok h
                        obtain ⟨vsl1, esl1⟩ := clone_ok hsl hrsl1
                        obtain ⟨sl_sxx, hsl_sxx, h⟩ := bind_ok h
                        obtain ⟨vsl_sxx, esl_sxx⟩ := mul_ok vsl1 vsxx hsl_sxx
                        obtain ⟨bsl, hbsl, h⟩ := bind_ok h
                        cases bsl with
                        | false => simp at h
                        | true =>
                          simp only [ite_true] at h
                          have eq_sl := same_ok vsl_sxx vsxy hbsl
                          have hnorm : val slope * sxxQ (val x_bar) xs.val =
                              sxyQ (val x_bar) (val y_bar) xs.val ys.val := by
                            have h1 : val sl_sxx = val sxy := of_decide_eq_true eq_sl.symm
                            rw [esl_sxx, esl1, esxx, esxy] at h1
                            exact h1
                          obtain ⟨sl_xb, hsl_xb, h⟩ := bind_ok h
                          obtain ⟨vsl_xb, esl_xb⟩ := mul_ok vsl1 vxb1 hsl_xb
                          obtain ⟨rin, hrin, h⟩ := bind_ok h
                          obtain ⟨vin, ein⟩ := clone_ok hin hrin
                          obtain ⟨rhs, hrhs, h⟩ := bind_ok h
                          obtain ⟨vrhs, erhs⟩ := add_ok vsl_xb vin hrhs
                          have eq_int := same_ok hyb vrhs h
                          have hint : val y_bar = val slope * val x_bar + val intercept := by
                            have h1 : val y_bar = val rhs := of_decide_eq_true eq_int.symm
                            rw [erhs, esl_xb, esl1, exb1, ein] at h1
                            exact h1
                          exact ⟨hne_empty, hlen_eq, hxb, hyb, hsl, hin, hxs_valid, hys_valid,
                            hmx, hmy, hsxx_pos, hnorm, hint⟩

/-- Sample-proportion inference & population scaling certificate. -/
theorem check_sample_inference_ok {sample_k sample_n pop_size : U128}
    {p_hat margin lo hi pop_est : fraction.Ratio} {ok : Bool}
    (h : data.check_sample_inference sample_k sample_n pop_size p_hat margin lo hi pop_est = .ok ok) :
    ok = true → 0 < sample_n.val ∧ sample_k.val ≤ sample_n.val ∧
      valid p_hat ∧ valid margin ∧ valid lo ∧ valid hi ∧ valid pop_est ∧
      val p_hat * (sample_n.val : ℚ) = (sample_k.val : ℚ) ∧
      0 ≤ val margin ∧
      val lo = val p_hat - val margin ∧
      val hi = val p_hat + val margin ∧
      val pop_est * (sample_n.val : ℚ) = (sample_k.val : ℚ) * (pop_size.val : ℚ) := by
  intro hok
  subst hok
  unfold data.check_sample_inference at h
  simp only at h
  by_cases hn0 : sample_n = 0#u128
  · simp [hn0] at h
  · simp only [hn0, ite_false] at h
    have hn_pos : 0 < sample_n.val := by
      have : sample_n.val ≠ 0 := fun hz => hn0 (UScalar.eq_of_val_eq hz)
      omega
    by_cases hgt : sample_k > sample_n
    · simp [hgt] at h
    · simp only [hgt, ite_false] at h
      have hkn : sample_k.val ≤ sample_n.val := by scalar_tac
      obtain ⟨z1, hz1, h⟩ := bind_ok h
      cases z1 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hp : valid p_hat := valid_of_is_zero_false hz1 rfl
        obtain ⟨z2, hz2, h⟩ := bind_ok h
        cases z2 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hm : valid margin := valid_of_is_zero_false hz2 rfl
          obtain ⟨z3, hz3, h⟩ := bind_ok h
          cases z3 with
          | true => simp at h
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hlo : valid lo := valid_of_is_zero_false hz3 rfl
            obtain ⟨z4, hz4, h⟩ := bind_ok h
            cases z4 with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hhi : valid hi := valid_of_is_zero_false hz4 rfl
              obtain ⟨z5, hz5, h⟩ := bind_ok h
              cases z5 with
              | true => simp at h
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hpe : valid pop_est := valid_of_is_zero_false hz5 rfl
                obtain ⟨n, hn, h⟩ := bind_ok h
                obtain ⟨vn, en⟩ := from_u128_pair_ok (by decide) hn
                have en_val : val n = (sample_n.val : ℚ) := by rw [en]; norm_num
                obtain ⟨k, hk, h⟩ := bind_ok h
                obtain ⟨vk, ek⟩ := from_u128_pair_ok (by decide) hk
                have ek_val : val k = (sample_k.val : ℚ) := by rw [ek]; norm_num
                obtain ⟨rp, hrp, h⟩ := bind_ok h
                obtain ⟨vp, ep⟩ := clone_ok hp hrp
                obtain ⟨rn, hrn, h⟩ := bind_ok h
                obtain ⟨vn', en'⟩ := clone_ok vn hrn
                obtain ⟨pn, hpn, h⟩ := bind_ok h
                obtain ⟨vpn, epn⟩ := mul_ok vp vn' hpn
                obtain ⟨bpn, hbpn, h⟩ := bind_ok h
                cases bpn with
                | false => simp at h
                | true =>
                  simp only [ite_true] at h
                  have eq_pn := same_ok vpn vk hbpn
                  have hp_eq : val p_hat * (sample_n.val : ℚ) = (sample_k.val : ℚ) := by
                    have h1 : val pn = val k := of_decide_eq_true eq_pn.symm
                    rw [epn, ep, en', en_val, ek_val] at h1
                    exact h1
                  obtain ⟨om, hom, h⟩ := bind_ok h
                  have eom := cmp_ok hm hom
                  obtain ⟨bm, hbm, h⟩ := bind_ok h
                  have ⟨hbm_f, hm_nn⟩ : bm = false ∧ 0 ≤ val margin := by
                    rcases lt_trichotomy (val margin) 0 with hmlt | hmeq | hmgt
                    · simp only [hmlt, ↓reduceIte] at eom; subst eom
                      rw [Result.ok.injEq] at hbm; subst hbm
                      simp at h
                    · simp only [hmeq, lt_self_iff_false, ↓reduceIte] at eom; subst eom
                      rw [Result.ok.injEq] at hbm; subst hbm
                      exact ⟨rfl, by linarith⟩
                    · have hmnot : ¬ (val margin < 0) := not_lt.mpr hmgt.le
                      simp only [hmnot, hmgt.ne', ↓reduceIte] at eom; subst eom
                      rw [Result.ok.injEq] at hbm; subst hbm
                      exact ⟨rfl, by linarith⟩
                  subst hbm_f
                  simp only [Bool.false_eq_true, ite_false] at h
                  obtain ⟨rm1, hrm1, h⟩ := bind_ok h
                  obtain ⟨vm1, em1⟩ := clone_ok hm hrm1
                  obtain ⟨dlo, hdlo, h⟩ := bind_ok h
                  obtain ⟨vdlo, edlo⟩ := sub_ok vp vm1 hdlo
                  obtain ⟨blo, hblo, h⟩ := bind_ok h
                  cases blo with
                  | false => simp at h
                  | true =>
                    simp only [ite_true] at h
                    have eq_lo := same_ok hlo vdlo hblo
                    have hlo_eq : val lo = val p_hat - val margin := by
                      have h1 : val lo = val dlo := of_decide_eq_true eq_lo.symm
                      rw [edlo, ep, em1] at h1
                      exact h1
                    obtain ⟨shi, hshi, h⟩ := bind_ok h
                    obtain ⟨vshi, eshi⟩ := add_ok vp vm1 hshi
                    obtain ⟨bhi, hbhi, h⟩ := bind_ok h
                    cases bhi with
                    | false => simp at h
                    | true =>
                      simp only [ite_true] at h
                      have eq_hi := same_ok hhi vshi hbhi
                      have hhi_eq : val hi = val p_hat + val margin := by
                        have h1 : val hi = val shi := of_decide_eq_true eq_hi.symm
                        rw [eshi, ep, em1] at h1
                        exact h1
                      obtain ⟨rpe, hrpe, h⟩ := bind_ok h
                      obtain ⟨vpe, epe⟩ := clone_ok hpe hrpe
                      obtain ⟨lhs, hlhs, h⟩ := bind_ok h
                      obtain ⟨vlhs, elhs⟩ := mul_ok vpe vn hlhs
                      obtain ⟨pop, hpop, h⟩ := bind_ok h
                      obtain ⟨vpop, epop⟩ := from_u128_pair_ok (by decide) hpop
                      have epop_val : val pop = (pop_size.val : ℚ) := by rw [epop]; norm_num
                      obtain ⟨rhs, hrhs, h⟩ := bind_ok h
                      obtain ⟨vrhs, erhs⟩ := mul_ok vk vpop hrhs
                      have eq_pe := same_ok vlhs vrhs h
                      have hpe_eq : val pop_est * (sample_n.val : ℚ) =
                          (sample_k.val : ℚ) * (pop_size.val : ℚ) := by
                        have h1 : val lhs = val rhs := of_decide_eq_true eq_pe.symm
                        rw [elhs, epe, en_val, erhs, ek_val, epop_val] at h1
                        exact h1
                      exact ⟨hn_pos, hkn, hp, hm, hlo, hhi, hpe, hp_eq, hm_nn, hlo_eq, hhi_eq, hpe_eq⟩

private theorem values_in_range_ok (l : List fraction.Ratio) (values : Slice fraction.Ratio)
    {min_val max_val : fraction.Ratio}
    (hvs : values.val = l)
    (h : data.values_in_range values min_val max_val = .ok true) :
    ∀ v ∈ l, valid v ∧ val min_val ≤ val v ∧ val v ≤ val max_val := by
  induction l generalizing values with
  | nil =>
    intro v hv
    cases hv
  | cons a tl ih =>
    rw [data.values_in_range.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe0 : be = false := by
      have : core.slice.Slice.is_empty values = .ok false := by
        simp [core.slice.Slice.is_empty, hvs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨v0, hv0, h⟩ := bind_ok h
    have hfirst : values.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hvs]
    rw [hfirst, Result.ok.injEq] at hv0
    subst hv0
    obtain ⟨z, hz, h⟩ := bind_ok h
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have ha : valid a := valid_of_is_zero_false hz rfl
      obtain ⟨b1, hb1, h⟩ := bind_ok h
      cases b1 with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hle1 : val min_val ≤ val a := by
          have := (check_order_ok hb1).mp rfl
          simpa [cmpHolds] using this.2.2
        obtain ⟨b2, hb2, h⟩ := bind_ok h
        cases b2 with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hle2 : val a ≤ val max_val := by
            have := (check_order_ok hb2).mp rfl
            simpa [cmpHolds] using this.2.2
          obtain ⟨tail, htail, h⟩ := bind_ok h
          have hdrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
              values { start := 1#usize } = .ok (values.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hvs]
          rw [hdrop, Result.ok.injEq] at htail
          subst htail
          have hvs' : (values.drop 1#usize).val = tl := by simp [hvs]
          have htl := ih (values.drop 1#usize) hvs' h
          intro v hv
          rcases List.mem_cons.mp hv with rfl | hmem
          · exact ⟨ha, hle1, hle2⟩
          · exact htl v hmem

/-- Chart / axis scale and data-range certificate: `ticks > 0`, valid bounds and positive `step`,
`min_val + ticks * step = max_val`, and every value in `[min_val, max_val]`. -/
theorem check_plot_axis_ok {min_val max_val step : fraction.Ratio} {ticks : U128}
    {values : Slice fraction.Ratio} {ok : Bool}
    (h : data.check_plot_axis min_val max_val step ticks values = .ok ok) :
    ok = true → 0 < ticks.val ∧ valid min_val ∧ valid max_val ∧ valid step ∧ 0 < val step ∧
      val min_val + (ticks.val : ℚ) * val step = val max_val ∧
      ∀ v ∈ values.val, valid v ∧ val min_val ≤ val v ∧ val v ≤ val max_val := by
  intro hok
  subst hok
  unfold data.check_plot_axis at h
  simp only at h
  by_cases ht0 : ticks = 0#u128
  · simp [ht0] at h
  · simp only [ht0, ite_false] at h
    have ht_pos : 0 < ticks.val := by
      have : ticks.val ≠ 0 := fun hz => ht0 (UScalar.eq_of_val_eq hz)
      omega
    obtain ⟨z1, hz1, h⟩ := bind_ok h
    cases z1 with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hmin : valid min_val := valid_of_is_zero_false hz1 rfl
      obtain ⟨z2, hz2, h⟩ := bind_ok h
      cases z2 with
      | true => simp at h
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hmax : valid max_val := valid_of_is_zero_false hz2 rfl
        obtain ⟨z3, hz3, h⟩ := bind_ok h
        cases z3 with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hstep : valid step := valid_of_is_zero_false hz3 rfl
          obtain ⟨os, hos, h⟩ := bind_ok h
          have eos := cmp_ok hstep hos
          obtain ⟨bs, hbs, h⟩ := bind_ok h
          rcases lt_trichotomy (val step) 0 with hslt | hseq | hsgt
          · simp only [hslt, ↓reduceIte] at eos; subst eos
            rw [Result.ok.injEq] at hbs; subst hbs
            simp at h
          · simp only [hseq, lt_self_iff_false, ↓reduceIte] at eos; subst eos
            rw [Result.ok.injEq] at hbs; subst hbs
            simp at h
          · have hsnot : ¬ (val step < 0) := not_lt.mpr hsgt.le
            simp only [hsnot, hsgt.ne', ↓reduceIte] at eos; subst eos
            rw [Result.ok.injEq] at hbs; subst hbs
            simp only [ite_true] at h
            obtain ⟨rmin, hrmin, h⟩ := bind_ok h
            obtain ⟨vmin, emin⟩ := clone_ok hmin hrmin
            obtain ⟨t, ht, h⟩ := bind_ok h
            obtain ⟨vt, et⟩ := from_u128_pair_ok (by decide) ht
            have et_val : val t = (ticks.val : ℚ) := by rw [et]; norm_num
            obtain ⟨rst, hrst, h⟩ := bind_ok h
            obtain ⟨vst, est⟩ := clone_ok hstep hrst
            obtain ⟨prod, hprod, h⟩ := bind_ok h
            obtain ⟨vprod, eprod⟩ := mul_ok vt vst hprod
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := add_ok vmin vprod hlhs
            obtain ⟨beq, hbeq, h⟩ := bind_ok h
            cases beq with
            | false => simp at h
            | true =>
              simp only [ite_true] at h
              have eq_ax := same_ok vlhs hmax hbeq
              have haxis : val min_val + (ticks.val : ℚ) * val step = val max_val := by
                have h1 : val lhs = val max_val := of_decide_eq_true eq_ax.symm
                rw [elhs, emin, eprod, et_val, est] at h1
                exact h1
              have hvals := values_in_range_ok values.val values rfl h
              exact ⟨ht_pos, hmin, hmax, hstep, hsgt, haxis, hvals⟩

private theorem sum_bins_ok (bs : List U128) (bins : Slice U128) (acc n : U128)
    (hbs : bins.val = bs) (h : data.sum_bins bins acc = .ok (some n)) :
    n.val = acc.val + binSum bs := by
  induction bs generalizing bins acc with
  | nil =>
    rw [data.sum_bins.eq_def] at h
    simp [hbs] at h
    subst h
    simp [binSum]
  | cons b bs ih =>
    rw [data.sum_bins.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe0 : be = false := by
      have : core.slice.Slice.is_empty bins = .ok false := by
        simp [core.slice.Slice.is_empty, hbs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨b', hb', h⟩ := bind_ok h
    have hfirst : bins.index_usize 0#usize = .ok b := by simp [Slice.index_usize, hbs]
    rw [hfirst, Result.ok.injEq] at hb'
    subst hb'
    obtain ⟨o, ho, h⟩ := bind_ok h
    obtain rfl := lift_ok ho
    have hadd_spec := U128.checked_add_bv_spec acc b
    cases hadd : U128.checked_add acc b with
    | none => rw [hadd] at h; simp at h
    | some next =>
      rw [hadd] at h hadd_spec
      simp only at h
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
          bins { start := 1#usize } = .ok (bins.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hbs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs : (bins.drop 1#usize).val = bs := by simp [hbs]
      have hn_eq := ih (bins.drop 1#usize) next hxs h
      rw [hn_eq, hadd_spec.2.1, binSum_cons]
      ring

/-- Histogram / bar-chart bin conservation certificate: `total = binSum bins`. -/
theorem check_bin_counts_ok {bins : Slice U128} {total : U128} {ok : Bool}
    (h : data.check_bin_counts bins total = .ok ok) :
    ok = true → total.val = binSum bins.val := by
  intro hok
  subst hok
  unfold data.check_bin_counts at h
  obtain ⟨res, hres, h⟩ := bind_ok h
  cases res with
  | none => simp at h
  | some n =>
    simp only [Result.ok.injEq, decide_eq_true_eq] at h
    subst h
    have hval := sum_bins_ok bins.val bins 0#u128 n rfl hres
    rw [hval]
    simp

private theorem in_bin_ok {v min_val step : fraction.Ratio} {ticks b : U128}
    (hmin : valid min_val) (hstep : valid step)
    (h : data.in_bin v min_val step ticks b = .ok true) :
    b.val < ticks.val ∧ valid v ∧
      val min_val + (b.val : ℚ) * val step ≤ val v ∧
      (if b.val + 1 = ticks.val then
        val v ≤ val min_val + ((b.val + 1 : Nat) : ℚ) * val step
      else
        val v < val min_val + ((b.val + 1 : Nat) : ℚ) * val step) := by
  unfold data.in_bin at h
  simp only at h
  by_cases hge : b ≥ ticks
  · simp [hge] at h
  · simp only [hge, ite_false] at h
    have hlt : b.val < ticks.val := by scalar_tac
    obtain ⟨z, hz, h⟩ := bind_ok h
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hv : valid v := valid_of_is_zero_false hz rfl
      obtain ⟨o, ho, h⟩ := bind_ok h
      obtain rfl := lift_ok ho
      have hadd_spec := U128.checked_add_bv_spec b 1#u128
      cases hadd : U128.checked_add b 1#u128 with
      | none => rw [hadd] at h; simp at h
      | some b1 =>
        rw [hadd] at h hadd_spec
        simp only at h
        have hb1_val : b1.val = b.val + 1 := by simpa using hadd_spec.2.1
        obtain ⟨rm1, hrm1, h⟩ := bind_ok h
        obtain ⟨vm1, em1⟩ := clone_ok hmin hrm1
        obtain ⟨fb, hfb, h⟩ := bind_ok h
        obtain ⟨vfb, efb⟩ := from_u128_pair_ok (by decide) hfb
        have efb_val : val fb = (b.val : ℚ) := by rw [efb]; norm_num
        obtain ⟨rs1, hrs1, h⟩ := bind_ok h
        obtain ⟨vs1, es1⟩ := clone_ok hstep hrs1
        obtain ⟨p1, hp1, h⟩ := bind_ok h
        obtain ⟨vp1, ep1⟩ := mul_ok vfb vs1 hp1
        obtain ⟨lo, hlo, h⟩ := bind_ok h
        obtain ⟨vlo, elo⟩ := add_ok vm1 vp1 hlo
        have elo_val : val lo = val min_val + (b.val : ℚ) * val step := by
          rw [elo, em1, ep1, efb_val, es1]
        obtain ⟨fb1, hfb1, h⟩ := bind_ok h
        obtain ⟨vfb1, efb1⟩ := from_u128_pair_ok (by decide) hfb1
        have efb1_val : val fb1 = ((b.val + 1 : Nat) : ℚ) := by rw [efb1, hb1_val]; norm_num
        obtain ⟨p2, hp2, h⟩ := bind_ok h
        obtain ⟨vp2, ep2⟩ := mul_ok vfb1 vs1 hp2
        obtain ⟨hi, hhi, h⟩ := bind_ok h
        obtain ⟨vhi, ehi⟩ := add_ok vm1 vp2 hhi
        have ehi_val : val hi = val min_val + ((b.val + 1 : Nat) : ℚ) * val step := by
          rw [ehi, em1, ep2, efb1_val, es1]
        obtain ⟨ble, hble, h⟩ := bind_ok h
        cases ble with
        | false => simp at h
        | true =>
          simp only [ite_true] at h
          have hlo_le : val min_val + (b.val : ℚ) * val step ≤ val v := by
            have := (check_order_ok hble).mp rfl
            rw [← elo_val]
            simpa [cmpHolds] using this.2.2
          by_cases hlast : b1 = ticks
          · simp only [hlast, ite_true] at h
            have hlast_nat : b.val + 1 = ticks.val := by rw [← hb1_val, hlast]
            have hhi_le : val v ≤ val min_val + ((b.val + 1 : Nat) : ℚ) * val step := by
              have := (check_order_ok h).mp rfl
              rw [← ehi_val]
              simpa [cmpHolds] using this.2.2
            exact ⟨hlt, hv, hlo_le, by split_ifs; exact hhi_le⟩
          · simp only [hlast, ite_false] at h
            have hnotlast_nat : b.val + 1 ≠ ticks.val := by
              intro heq
              apply hlast
              exact UScalar.eq_of_val_eq (by rw [hb1_val, heq])
            have hhi_lt : val v < val min_val + ((b.val + 1 : Nat) : ℚ) * val step := by
              have hord := (check_order_ok h).mp rfl
              simp only [cmpHolds] at hord
              rw [← ehi_val]
              change cmpHolds .Lt (val v) (val hi)
              simp [cmpHolds, hord.2.2]
            refine ⟨hlt, hv, hlo_le, ?_⟩
            split_ifs with h_eq
            · exact absurd h_eq hnotlast_nat
            · exact hhi_lt

private theorem all_in_bins_ok (vs : List fraction.Ratio) (bs : List U128)
    (values : Slice fraction.Ratio) (bin_of : Slice U128)
    {min_val step : fraction.Ratio} {ticks : U128}
    (hvs : values.val = vs) (hbs : bin_of.val = bs)
    (hmin : valid min_val) (hstep : valid step)
    (h : data.all_in_bins values bin_of min_val step ticks = .ok true) :
    vs.length = bs.length ∧
      ∀ (i : Nat) (hi1 : i < vs.length) (hi2 : i < bs.length),
        (bs[i]'hi2).val < ticks.val ∧ valid (vs[i]'hi1) ∧
          val min_val + ((bs[i]'hi2).val : ℚ) * val step ≤ val (vs[i]'hi1) ∧
          (if (bs[i]'hi2).val + 1 = ticks.val then
            val (vs[i]'hi1) ≤ val min_val + (((bs[i]'hi2).val + 1 : Nat) : ℚ) * val step
          else
            val (vs[i]'hi1) < val min_val + (((bs[i]'hi2).val + 1 : Nat) : ℚ) * val step) := by
  induction vs generalizing bs values bin_of with
  | nil =>
    rw [data.all_in_bins.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe1 : be = true := by
      have : core.slice.Slice.is_empty values = .ok true := by
        simp [core.slice.Slice.is_empty, hvs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe1
    simp only [ite_true] at h
    have hbs_empty : bs = [] := by
      cases bs with
      | nil => rfl
      | cons b tl =>
        have : core.slice.Slice.is_empty bin_of = .ok false := by
          simp [core.slice.Slice.is_empty, hbs]
        rw [this] at h
        simp at h
    subst hbs_empty
    exact ⟨rfl, fun i hi1 => by simp at hi1⟩
  | cons a tl ih =>
    rw [data.all_in_bins.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe0 : be = false := by
      have : core.slice.Slice.is_empty values = .ok false := by
        simp [core.slice.Slice.is_empty, hvs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe0
    simp only [Bool.false_eq_true, ite_false] at h
    cases bs with
    | nil =>
      obtain ⟨bb, hbb, h⟩ := bind_ok h
      have hbb1 : bb = true := by
        have : core.slice.Slice.is_empty bin_of = .ok true := by
          simp [core.slice.Slice.is_empty, hbs]
        rw [this, Result.ok.injEq] at hbb
        exact hbb.symm
      subst hbb1
      simp at h
    | cons b btl =>
      obtain ⟨bb, hbb, h⟩ := bind_ok h
      have hbb0 : bb = false := by
        have : core.slice.Slice.is_empty bin_of = .ok false := by
          simp [core.slice.Slice.is_empty, hbs]
        rw [this, Result.ok.injEq] at hbb
        exact hbb.symm
      subst hbb0
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨v0, hv0, h⟩ := bind_ok h
      have hfv : values.index_usize 0#usize = .ok a := by simp [Slice.index_usize, hvs]
      rw [hfv, Result.ok.injEq] at hv0
      subst hv0
      obtain ⟨b0, hb0, h⟩ := bind_ok h
      have hfb : bin_of.index_usize 0#usize = .ok b := by simp [Slice.index_usize, hbs]
      rw [hfb, Result.ok.injEq] at hb0
      subst hb0
      obtain ⟨ok0, hok0, h⟩ := bind_ok h
      cases ok0 with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hhead := in_bin_ok hmin hstep hok0
        obtain ⟨tv, htv, h⟩ := bind_ok h
        have hdv : core.slice.index.Slice.index
            (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
            values { start := 1#usize } = .ok (values.drop 1#usize) := by
          simp [core.slice.index.Slice.index,
            core.slice.index.SliceIndexRangeFromUsizeSlice.index, hvs]
        rw [hdv, Result.ok.injEq] at htv
        subst htv
        obtain ⟨tb, htb, h⟩ := bind_ok h
        have hdb : core.slice.index.Slice.index
            (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
            bin_of { start := 1#usize } = .ok (bin_of.drop 1#usize) := by
          simp [core.slice.index.Slice.index,
            core.slice.index.SliceIndexRangeFromUsizeSlice.index, hbs]
        rw [hdb, Result.ok.injEq] at htb
        subst htb
        have hvs' : (values.drop 1#usize).val = tl := by simp [hvs]
        have hbs' : (bin_of.drop 1#usize).val = btl := by simp [hbs]
        obtain ⟨hlen_tl, htl⟩ := ih btl (values.drop 1#usize) (bin_of.drop 1#usize) hvs' hbs' h
        refine ⟨by simp [hlen_tl], ?_⟩
        intro i hi1 hi2
        cases i with
        | zero => exact hhead
        | succ j => exact htl j (by simpa using hi1) (by simpa using hi2)

private theorem count_bin_ok (bs : List U128) (bin_of : Slice U128) (target acc n : U128)
    (hbs : bin_of.val = bs) (h : data.count_bin bin_of target acc = .ok (some n)) :
    n.val = acc.val + countBin target.val bs := by
  induction bs generalizing bin_of acc with
  | nil =>
    rw [data.count_bin.eq_def] at h
    simp [hbs] at h
    subst h
    simp [countBin]
  | cons b tl ih =>
    rw [data.count_bin.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe0 : be = false := by
      have : core.slice.Slice.is_empty bin_of = .ok false := by
        simp [core.slice.Slice.is_empty, hbs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨b0, hb0, h⟩ := bind_ok h
    have hfb : bin_of.index_usize 0#usize = .ok b := by simp [Slice.index_usize, hbs]
    rw [hfb, Result.ok.injEq] at hb0
    subst hb0
    by_cases heq : b = target
    · simp only [heq, ite_true] at h
      obtain ⟨o, ho, h⟩ := bind_ok h
      obtain rfl := lift_ok ho
      have hadd_spec := U128.checked_add_bv_spec acc 1#u128
      cases hadd : U128.checked_add acc 1#u128 with
      | none => rw [hadd] at h; simp at h
      | some next =>
        rw [hadd] at h hadd_spec
        simp only at h
        obtain ⟨tail, htail, h⟩ := bind_ok h
        have hdrop : core.slice.index.Slice.index
            (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
            bin_of { start := 1#usize } = .ok (bin_of.drop 1#usize) := by
          simp [core.slice.index.Slice.index,
            core.slice.index.SliceIndexRangeFromUsizeSlice.index, hbs]
        rw [hdrop, Result.ok.injEq] at htail
        subst htail
        have hbs' : (bin_of.drop 1#usize).val = tl := by simp [hbs]
        have hn := ih (bin_of.drop 1#usize) next hbs' h
        have hnext_val : next.val = acc.val + 1 := by simpa using hadd_spec.2.1
        rw [hn, hnext_val]
        simp [countBin, heq]
        omega
    · simp only [heq, ite_false] at h
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
          bin_of { start := 1#usize } = .ok (bin_of.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hbs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hbs' : (bin_of.drop 1#usize).val = tl := by simp [hbs]
      have hn := ih (bin_of.drop 1#usize) acc hbs' h
      have hne_val : b.val ≠ target.val := fun hv => heq (UScalar.eq_of_val_eq hv)
      rw [hn]
      simp [countBin, hne_val]

private theorem bins_match_counts_ok (bs : List U128) (bins bin_of : Slice U128) (idx : U128)
    (hbs : bins.val = bs) (h : data.bins_match_counts bins bin_of idx = .ok true) :
    ∀ (k : Nat) (hk : k < bs.length), (bs[k]'hk).val = countBin (idx.val + k) bin_of.val := by
  induction bs generalizing bins idx with
  | nil =>
    intro k hk
    simp at hk
  | cons b tl ih =>
    rw [data.bins_match_counts.eq_def] at h
    obtain ⟨be, hbe, h⟩ := bind_ok h
    have hbe0 : be = false := by
      have : core.slice.Slice.is_empty bins = .ok false := by
        simp [core.slice.Slice.is_empty, hbs]
      rw [this, Result.ok.injEq] at hbe
      exact hbe.symm
    subst hbe0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨res, hres, h⟩ := bind_ok h
    cases res with
    | none => simp at h
    | some c =>
      obtain ⟨b0, hb0, h⟩ := bind_ok h
      have hfb : bins.index_usize 0#usize = .ok b := by simp [Slice.index_usize, hbs]
      rw [hfb, Result.ok.injEq] at hb0
      subst hb0
      by_cases hcb : c = b
      · subst hcb
        simp only [bne_self_eq_false, Bool.false_eq_true, ite_false] at h
        have hc_eq : c.val = countBin idx.val bin_of.val := by
          have := count_bin_ok bin_of.val bin_of idx 0#u128 c rfl hres
          simpa using this
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        have hadd_spec := U128.checked_add_bv_spec idx 1#u128
        cases hadd : U128.checked_add idx 1#u128 with
        | none =>
          rw [hadd] at h
          simp only at h
          have htl_nil : tl = [] := by
            cases tl with
            | nil => rfl
            | cons x xs =>
              have hlen : (Slice.len bins).val = xs.length + 2 := by simp [Slice.len, hbs]
              have hne1 : Slice.len bins ≠ 1#usize := by
                intro heq
                have h1 : (Slice.len bins).val = (1#usize).val := congrArg UScalar.val heq
                rw [hlen] at h1
                have h1v : (1#usize).val = 1 := rfl
                omega
              simp [hne1] at h
          subst htl_nil
          intro k hk
          cases k with
          | zero => simpa using hc_eq
          | succ j => simp at hk
        | some next_idx =>
          rw [hadd] at h hadd_spec
          simp only at h
          obtain ⟨tail, htail, h⟩ := bind_ok h
          have hdrop : core.slice.index.Slice.index
              (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
              bins { start := 1#usize } = .ok (bins.drop 1#usize) := by
            simp [core.slice.index.Slice.index,
              core.slice.index.SliceIndexRangeFromUsizeSlice.index, hbs]
          rw [hdrop, Result.ok.injEq] at htail
          subst htail
          have hbs' : (bins.drop 1#usize).val = tl := by simp [hbs]
          have htl := ih (bins.drop 1#usize) next_idx hbs' h
          have hnext_val : next_idx.val = idx.val + 1 := by simpa using hadd_spec.2.1
          intro k hk
          cases k with
          | zero => simpa using hc_eq
          | succ j =>
            have hj := htl j (by simpa using hk)
            rw [hnext_val] at hj
            have hidx_eq : idx.val + 1 + j = idx.val + (j + 1) := by omega
            simpa [hidx_eq] using hj
      · have hbne : (c != b) = true := bne_iff_ne.mpr hcb
        simp [hbne] at h

/-- Complete equal-width histogram certificate: positive bin count, valid axis scale
`min_val + bins.len * step = max_val` with `step > 0`, every `values[i]` uniquely placed in
disjoint bin `bin_of[i]` (`[min + b*step, min + (b+1)*step)` with last bin closed), exact
per-bin count `bins[k] = countBin k bin_of`, and `values.len = binSum bins`. -/
theorem check_histogram_ok {min_val max_val step : fraction.Ratio}
    {values : Slice fraction.Ratio} {bin_of bins : Slice U128} {ok : Bool}
    (h : data.check_histogram min_val max_val step values bin_of bins = .ok ok) :
    ok = true → 0 < bins.val.length ∧ valid min_val ∧ valid max_val ∧ valid step ∧ 0 < val step ∧
      val min_val + (bins.val.length : ℚ) * val step = val max_val ∧
      values.val.length = bin_of.val.length ∧
      (∀ (i : Nat) (hi1 : i < values.val.length) (hi2 : i < bin_of.val.length),
        (bin_of.val[i]'hi2).val < bins.val.length ∧ valid (values.val[i]'hi1) ∧
          val min_val + ((bin_of.val[i]'hi2).val : ℚ) * val step ≤ val (values.val[i]'hi1) ∧
          (if (bin_of.val[i]'hi2).val + 1 = bins.val.length then
            val (values.val[i]'hi1) ≤
              val min_val + (((bin_of.val[i]'hi2).val + 1 : Nat) : ℚ) * val step
          else
            val (values.val[i]'hi1) <
              val min_val + (((bin_of.val[i]'hi2).val + 1 : Nat) : ℚ) * val step)) ∧
      (∀ (k : Nat) (hk : k < bins.val.length),
        (bins.val[k]'hk).val = countBin k bin_of.val) ∧
      values.val.length = binSum bins.val := by
  intro hok
  subst hok
  unfold data.check_histogram at h
  simp only at h
  obtain ⟨ticks, hticks, h⟩ := bind_ok h
  obtain rfl := lift_ok hticks
  have hticks_val : (UScalar.cast .U128 (Slice.len bins)).val = bins.val.length := by
    have hc : (UScalar.cast .U128 (Slice.len bins)).val = (Slice.len bins).val := by
      apply UScalar.cast_val_mod_pow_greater_numBits_eq
      cases System.Platform.numBits_eq <;> simp [UScalarTy.numBits, *]
    simpa [Slice.len] using hc
  obtain ⟨b_ax, hb_ax, h⟩ := bind_ok h
  cases b_ax with
  | false => simp at h
  | true =>
    simp only [ite_true] at h
    obtain ⟨ht_pos, hmin, hmax, hstep, hsgt, haxis, _⟩ := check_plot_axis_ok hb_ax rfl
    rw [hticks_val] at ht_pos haxis
    obtain ⟨b_mem, hb_mem, h⟩ := bind_ok h
    cases b_mem with
    | false => simp at h
    | true =>
      simp only [ite_true] at h
      obtain ⟨hlen, hmem⟩ := all_in_bins_ok values.val bin_of.val values bin_of rfl rfl hmin hstep hb_mem
      obtain ⟨b_cnt, hb_cnt, h⟩ := bind_ok h
      cases b_cnt with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        have hcounts := bins_match_counts_ok bins.val bins bin_of 0#u128 rfl hb_cnt
        obtain ⟨vlen, hvlen, h⟩ := bind_ok h
        obtain rfl := lift_ok hvlen
        have hvlen_val : (UScalar.cast .U128 (Slice.len values)).val = values.val.length := by
          have hc : (UScalar.cast .U128 (Slice.len values)).val = (Slice.len values).val := by
            apply UScalar.cast_val_mod_pow_greater_numBits_eq
            cases System.Platform.numBits_eq <;> simp [UScalarTy.numBits, *]
          simpa [Slice.len] using hc
        have hsum := check_bin_counts_ok h rfl
        rw [hvlen_val] at hsum
        refine ⟨ht_pos, hmin, hmax, hstep, hsgt, haxis, hlen, ?_, ?_, hsum⟩
        · intro i hi1 hi2
          simpa [hticks_val] using hmem i hi1 hi2
        · intro k hk
          simpa using hcounts k hk

#print axioms check_residual_ok
#print axioms check_lsrl_ok
#print axioms check_sample_inference_ok
#print axioms check_plot_axis_ok
#print axioms check_bin_counts_ok
#print axioms check_histogram_ok
end TeacherKit.Data

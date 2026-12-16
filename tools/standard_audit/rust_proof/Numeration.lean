import Arithmetic

/-! Exactness of the kit's standalone place-value, mixed-number, decimal-representation,
count-sum, and equal-partition checkers (`school/numeration.rs`). -/

namespace TeacherKit.Numeration
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

def base10Val : List U8 → Nat
  | [] => 0
  | d :: ds => d.val + 10 * base10Val ds

def listSum (xs : List U128) : Nat :=
  xs.foldl (fun acc x => acc + x.val) 0

private theorem foldl_add (xs : List U128) (k : Nat) :
    xs.foldl (fun acc x => acc + x.val) k = k + xs.foldl (fun acc x => acc + x.val) 0 := by
  induction xs generalizing k with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, Nat.zero_add]
    rw [ih (k + x.val), ih x.val, Nat.add_assoc]

private theorem listSum_cons (g : U128) (gs : List U128) :
    listSum (g :: gs) = g.val + listSum gs := by
  unfold listSum
  simp only [List.foldl_cons, Nat.zero_add]
  exact foldl_add gs g.val

private theorem eval_base10_ok (ds : List U8) (digits : Slice U8) (place acc n : U128)
    (hds : digits.val = ds)
    (h : numeration.eval_base10 digits place acc = .ok (some n)) :
    (∀ d ∈ ds, d.val ≤ 9) ∧ n.val = acc.val + place.val * base10Val ds := by
  induction ds generalizing digits place acc with
  | nil =>
    rw [numeration.eval_base10.eq_def] at h
    simp [hds] at h
    subst h
    simp [base10Val]
  | cons d ds ih =>
    rw [numeration.eval_base10.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty digits = .ok false := by
        simp [core.slice.Slice.is_empty, hds]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨d', hd', h⟩ := bind_ok h
    have hfirst : digits.index_usize 0#usize = .ok d := by simp [Slice.index_usize, hds]
    rw [hfirst, Result.ok.injEq] at hd'
    subst hd'
    by_cases hgt : d > 9#u8
    · simp [hgt] at h
    · simp only [hgt, ite_false] at h
      have hd9 : d.val ≤ 9 := by scalar_tac
      obtain ⟨i, hi, h⟩ := bind_ok h
      obtain rfl := lift_ok hi
      obtain ⟨o, ho, h⟩ := bind_ok h
      obtain rfl := lift_ok ho
      have hmul_spec := U128.checked_mul_bv_spec (UScalar.cast .U128 d) place
      cases hmul : U128.checked_mul (UScalar.cast .U128 d) place with
      | none => rw [hmul] at h; simp at h
      | some term =>
        rw [hmul] at h hmul_spec
        simp only at h
        obtain ⟨o1, ho1, h⟩ := bind_ok h
        obtain rfl := lift_ok ho1
        have hadd_spec := U128.checked_add_bv_spec acc term
        cases hadd : U128.checked_add acc term with
        | none => rw [hadd] at h; simp at h
        | some next_acc =>
          rw [hadd] at h hadd_spec
          simp only at h
          have hterm_val : term.val = d.val * place.val := by
            rw [hmul_spec.2.1, U8.cast_U128_val_eq]
          have hacc_val : next_acc.val = acc.val + d.val * place.val := by
            rw [hadd_spec.2.1, hterm_val]
          cases ds with
          | nil =>
            have hlen1 : Slice.len digits = 1#usize := by
              apply UScalar.eq_of_val_eq
              simp [Slice.len, hds]
            simp only [hlen1, ite_true, Result.ok.injEq, Option.some.injEq] at h
            subst h
            refine ⟨?_, ?_⟩
            · intro x hx
              rcases List.mem_cons.mp hx with rfl | hx'
              · exact hd9
              · cases hx'
            · simp only [base10Val, Nat.mul_zero, Nat.add_zero]
              rw [hacc_val]
              ring
          | cons d2 ds2 =>
            have hlen_gt : Slice.len digits ≠ 1#usize := by
              intro heq
              have hv := congrArg UScalar.val heq
              simp [Slice.len, hds] at hv
            simp only [hlen_gt, ite_false] at h
            obtain ⟨o2, ho2, h⟩ := bind_ok h
            obtain rfl := lift_ok ho2
            have hpmul_spec := U128.checked_mul_bv_spec place 10#u128
            cases hpmul : U128.checked_mul place 10#u128 with
            | none => rw [hpmul] at h; simp at h
            | some next_place =>
              rw [hpmul] at h hpmul_spec
              simp only at h
              obtain ⟨tail, htail, h⟩ := bind_ok h
              have hdrop : core.slice.index.Slice.index
                  (core.slice.index.SliceIndexRangeFromUsizeSlice U8)
                  digits { start := 1#usize } = .ok (digits.drop 1#usize) := by
                simp [core.slice.index.Slice.index,
                  core.slice.index.SliceIndexRangeFromUsizeSlice.index, hds]
              rw [hdrop, Result.ok.injEq] at htail
              subst htail
              have hxs : (digits.drop 1#usize).val = d2 :: ds2 := by simp [hds]
              obtain ⟨hds_le, hn_eq⟩ := ih (digits.drop 1#usize) next_place next_acc hxs h
              refine ⟨?_, ?_⟩
              · intro x hx
                rcases List.mem_cons.mp hx with rfl | hmem
                · exact hd9
                · exact hds_le x hmem
              · have h10 : (10#u128).val = 10 := rfl
                rw [hn_eq, hacc_val, hpmul_spec.2.1, h10]
                simp only [base10Val]
                ring

/-- Place-value certificate: every digit is at most `9` and `out` equals its base-10 value. -/
theorem check_place_value_ok {ds : Slice U8} {out : U128} {ok : Bool}
    (h : numeration.check_place_value ds out = .ok ok) :
    ok = true → (∀ d ∈ ds.val, d.val ≤ 9) ∧ out.val = base10Val ds.val := by
  intro hok
  subst hok
  unfold numeration.check_place_value at h
  obtain ⟨res, hres, h⟩ := bind_ok h
  cases res with
  | none => simp at h
  | some n =>
    simp only [Result.ok.injEq, decide_eq_true_eq] at h
    subst h
    obtain ⟨hd, hval⟩ := eval_base10_ok ds.val ds 1#u128 0#u128 n rfl hres
    refine ⟨hd, ?_⟩
    rw [hval]
    simp

/-- Mixed-number representation certificate: `den ≠ 0`, `num < den`, `out` is valid, and
`val out = ±(whole + num / den)` iff `check_mixed_number` returns true. -/
theorem check_mixed_number_ok {neg : Bool} {whole num den : U128} {out : fraction.Ratio} {ok : Bool}
    (h : numeration.check_mixed_number neg whole num den out = .ok ok) :
    ok = true ↔ den.val ≠ 0 ∧ num.val < den.val ∧ valid out ∧
      val out = (if neg then -((whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ))
        else (whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ)) := by
  unfold numeration.check_mixed_number at h
  by_cases hden0 : den = 0#u128
  · simp only [hden0, ite_true, Result.ok.injEq] at h
    subst h
    have hdv : den.val = 0 := by simp [hden0]
    simp [hdv]
  · simp only [hden0, ite_false] at h
    have hden : den.val ≠ 0 := fun hz => hden0 (UScalar.eq_of_val_eq (by simpa using hz))
    by_cases hge : num ≥ den
    · simp only [hge, ite_true, Result.ok.injEq] at h
      subst h
      have hge' : ¬ num.val < den.val := by scalar_tac
      simp [hge']
    · simp only [hge, ite_false] at h
      have hlt : num.val < den.val := by scalar_tac
      obtain ⟨z1, hz1, h⟩ := bind_ok h
      have ez1 := is_zero_ok hz1
      simp only [deref_val] at ez1
      cases z1 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zout : value out.bottom.val = 0 := ez1.mp rfl
        simp [valid, zout]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hout : valid out := fun zout => by simpa using ez1.mpr zout
        obtain ⟨w, hw, h⟩ := bind_ok h
        obtain ⟨vw, ew⟩ := from_u128_pair_ok (by decide) hw
        obtain ⟨f, hf, h⟩ := bind_ok h
        obtain ⟨vf, ef⟩ := from_u128_pair_ok hden hf
        obtain ⟨s, hs, h⟩ := bind_ok h
        obtain ⟨vs, es⟩ := add_ok vw vf hs
        have es_val : val s = (whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ) := by
          rw [es, ew, ef]; simp
        obtain ⟨exp, hexp, h⟩ := bind_ok h
        have ⟨vexp, eexp⟩ : valid exp ∧
            val exp = (if neg then -((whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ))
                       else (whole.val : ℚ) + (num.val : ℚ) / (den.val : ℚ)) := by
          cases neg with
          | true =>
            simp only [ite_true] at hexp ⊢
            obtain ⟨v1, e1⟩ := neg_ok vs hexp
            exact ⟨v1, by rw [e1, es_val]⟩
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at hexp ⊢
            subst hexp
            exact ⟨vs, es_val⟩
        have eq := same_ok vexp hout h
        rw [eq, eexp]
        simp [hden, hlt, hout, eq_comm]

private theorem pow10_u128_ok (k : Nat) (exp : U8) (hd : U128) (hk : exp.val = k)
    (h : numeration.pow10_u128 exp = .ok (some hd)) :
    hd.val = 10 ^ k := by
  induction k generalizing exp hd with
  | zero =>
    rw [numeration.pow10_u128.eq_def] at h
    have hexp0 : exp = 0#u8 := UScalar.eq_of_val_eq (by simpa using hk)
    simp only [hexp0, ite_true, Result.ok.injEq, Option.some.injEq] at h
    subst h
    simp
  | succ k ih =>
    rw [numeration.pow10_u128.eq_def] at h
    have hexp_ne : exp ≠ 0#u8 := fun heq => by subst heq; simp at hk
    simp only [hexp_ne, ite_false] at h
    obtain ⟨prev_exp, hpexp, h⟩ := bind_ok h
    have hpexp_val : prev_exp.val = k := by
      have sp := ok_of_spec (U8.sub_spec (by scalar_tac)) hpexp
      scalar_tac
    obtain ⟨opt_prev, hopt, h⟩ := bind_ok h
    cases opt_prev with
    | none => simp at h
    | some prev =>
      simp only at h
      have hprev := ih prev_exp prev hpexp_val hopt
      have hmul_spec := U128.checked_mul_bv_spec prev 10#u128
      have hmul : U128.checked_mul prev 10#u128 = some hd := (lift_ok h).symm
      rw [hmul] at hmul_spec
      have h10 : (10#u128).val = 10 := rfl
      rw [hmul_spec.2.1, hprev, h10, pow_succ]

/-- Decimal representation certificate: `out` is valid and `val out = ±digits / 10^scale`. -/
theorem check_decimal_rep_ok {neg : Bool} {digits : U128} {scale : U8} {out : fraction.Ratio}
    {ok : Bool} (h : numeration.check_decimal_rep neg digits scale out = .ok ok) :
    ok = true → valid out ∧
      val out = (if neg then -((digits.val : ℚ) / (10 : ℚ) ^ scale.val)
        else (digits.val : ℚ) / (10 : ℚ) ^ scale.val) := by
  intro hok
  subst hok
  unfold numeration.check_decimal_rep at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true => simp at h
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hout : valid out := fun zout => by simpa using ez1.mpr zout
    obtain ⟨opt_den, hopt, h⟩ := bind_ok h
    cases opt_den with
    | none => simp at h
    | some den =>
      simp only at h
      have hden_val : den.val = 10 ^ scale.val := pow10_u128_ok scale.val scale den rfl hopt
      have hden_nz : den.val ≠ 0 := by
        rw [hden_val]; exact pow_ne_zero _ (by decide)
      obtain ⟨mag, hmag, h⟩ := bind_ok h
      obtain ⟨vmag, emag⟩ := from_u128_pair_ok hden_nz hmag
      have emag_val : val mag = (digits.val : ℚ) / (10 : ℚ) ^ scale.val := by
        rw [emag, hden_val]; push_cast; rfl
      obtain ⟨exp, hexp, h⟩ := bind_ok h
      have ⟨vexp, eexp⟩ : valid exp ∧
          val exp = (if neg then -((digits.val : ℚ) / (10 : ℚ) ^ scale.val)
                     else (digits.val : ℚ) / (10 : ℚ) ^ scale.val) := by
        cases neg with
        | true =>
          simp only [ite_true] at hexp ⊢
          obtain ⟨v1, e1⟩ := neg_ok vmag hexp
          exact ⟨v1, by rw [e1, emag_val]⟩
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at hexp ⊢
          subst hexp
          exact ⟨vmag, emag_val⟩
      have eq := same_ok vexp hout h
      have heq : val exp = val out := of_decide_eq_true eq.symm
      exact ⟨hout, heq ▸ eexp⟩

private theorem sum_slice_ok (gs : List U128) (groups : Slice U128) (acc n : U128)
    (hgs : groups.val = gs)
    (h : numeration.sum_slice groups acc = .ok (some n)) :
    n.val = acc.val + listSum gs := by
  induction gs generalizing groups acc with
  | nil =>
    rw [numeration.sum_slice.eq_def] at h
    simp [hgs] at h
    subst h
    simp [listSum]
  | cons g gs ih =>
    rw [numeration.sum_slice.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty groups = .ok false := by
        simp [core.slice.Slice.is_empty, hgs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨g', hg', h⟩ := bind_ok h
    have hfirst : groups.index_usize 0#usize = .ok g := by simp [Slice.index_usize, hgs]
    rw [hfirst, Result.ok.injEq] at hg'
    subst hg'
    obtain ⟨o, ho, h⟩ := bind_ok h
    obtain rfl := lift_ok ho
    have hadd_spec := U128.checked_add_bv_spec acc g
    cases hadd : U128.checked_add acc g with
    | none => rw [hadd] at h; simp at h
    | some next =>
      rw [hadd] at h hadd_spec
      simp only at h
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
          groups { start := 1#usize } = .ok (groups.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hgs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs : (groups.drop 1#usize).val = gs := by simp [hgs]
      have hn_eq := ih (groups.drop 1#usize) next hxs h
      rw [hn_eq, hadd_spec.2.1, listSum_cons]
      ring

/-- Count-sum certificate: `total` equals the sum of `groups`. -/
theorem check_count_sum_ok {groups : Slice U128} {total : U128} {ok : Bool}
    (h : numeration.check_count_sum groups total = .ok ok) :
    ok = true → total.val = listSum groups.val := by
  intro hok
  subst hok
  unfold numeration.check_count_sum at h
  obtain ⟨res, hres, h⟩ := bind_ok h
  cases res with
  | none => simp at h
  | some n =>
    simp only [Result.ok.injEq, decide_eq_true_eq] at h
    subst h
    have hval := sum_slice_ok groups.val groups 0#u128 n rfl hres
    rw [hval]
    simp

/-- Equal-partition certificate: `parts ≠ 0`, `total` and `share` are valid, and
`val share = val total / parts` iff `check_partition` returns true. -/
theorem check_partition_ok {total share : fraction.Ratio} {parts : U128} {ok : Bool}
    (h : numeration.check_partition total parts share = .ok ok) :
    ok = true ↔ parts.val ≠ 0 ∧ valid total ∧ valid share ∧
      val share = val total / (parts.val : ℚ) := by
  unfold numeration.check_partition at h
  by_cases hp0 : parts = 0#u128
  · simp only [hp0, ite_true, Result.ok.injEq] at h
    subst h
    have hpv : parts.val = 0 := by simp [hp0]
    simp [hpv]
  · simp only [hp0, ite_false] at h
    have hpnz : parts.val ≠ 0 := fun hz => hp0 (UScalar.eq_of_val_eq (by simpa using hz))
    have hpnzq : (parts.val : ℚ) ≠ 0 := by exact_mod_cast hpnz
    obtain ⟨z1, hz1, h⟩ := bind_ok h
    have ez1 := is_zero_ok hz1
    simp only [deref_val] at ez1
    cases z1 with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h
      subst h
      have ztot : value total.bottom.val = 0 := ez1.mp rfl
      simp [valid, ztot]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have htot : valid total := fun ztot => by simpa using ez1.mpr ztot
      obtain ⟨z2, hz2, h⟩ := bind_ok h
      have ez2 := is_zero_ok hz2
      simp only [deref_val] at ez2
      cases z2 with
      | true =>
        simp only [ite_true, Result.ok.injEq] at h
        subst h
        have zshr : value share.bottom.val = 0 := ez2.mp rfl
        simp [valid, zshr]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hshr : valid share := fun zshr => by simpa using ez2.mpr zshr
        obtain ⟨rs, hrs, h⟩ := bind_ok h
        obtain ⟨vs, es⟩ := clone_ok hshr hrs
        obtain ⟨rp, hrp, h⟩ := bind_ok h
        obtain ⟨vp, ep⟩ := from_u128_pair_ok (by decide) hrp
        obtain ⟨prod, hprod, h⟩ := bind_ok h
        obtain ⟨vprod, eprod⟩ := mul_ok vs vp hprod
        have eq := same_ok vprod htot h
        rw [eq, eprod, es, ep]
        simp only [decide_eq_true_eq, htot, hshr, true_and]
        rw [show (parts.val : ℚ) / ((1#u128).val : ℚ) = (parts.val : ℚ) by simp]
        exact ⟨fun heq => ⟨hpnz, (eq_div_iff hpnzq).mpr heq⟩,
               fun ⟨_, hdiv⟩ => (eq_div_iff hpnzq).mp hdiv⟩

#print axioms check_place_value_ok
#print axioms check_mixed_number_ok
#print axioms check_decimal_rep_ok
#print axioms check_count_sum_ok
#print axioms check_partition_ok
end TeacherKit.Numeration

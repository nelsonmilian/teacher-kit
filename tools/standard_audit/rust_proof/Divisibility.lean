import Digits

/-! Exactness of the kit's standalone Euclidean division, divisibility, GCD, LCM, factor product,
and parity checkers on 128-bit unsigned integers (`school/divisibility.rs`). -/

namespace TeacherKit.Divisibility
open Aeneas Aeneas.Std Result school TeacherKit.Digits

/-- Product of a list of `U128` factors as an unbounded natural number. -/
def listProd (fs : List U128) : Nat :=
  fs.foldl (fun acc x => acc * x.val) 1

private theorem foldl_mul (fs : List U128) (acc : Nat) :
    fs.foldl (fun a x => a * x.val) acc = acc * listProd fs := by
  unfold listProd
  induction fs generalizing acc with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, Nat.one_mul]
    rw [ih (acc * x.val), ih x.val, Nat.mul_assoc]

private theorem listProd_cons (x : U128) (xs : List U128) :
    listProd (x :: xs) = x.val * listProd xs := by
  unfold listProd
  simp only [List.foldl_cons, Nat.one_mul]
  exact foldl_mul xs x.val

/-- Euclidean division certificate: `b > 0`, `r < b`, `a = b * q + r`, `q = a / b`, and `r = a % b`. -/
theorem check_div_rem_ok {a b q r : U128} {ok : Bool}
    (h : divisibility.check_div_rem a b q r = .ok ok) :
    ok = true → 0 < b.val ∧ r.val < b.val ∧ a.val = b.val * q.val + r.val ∧
      q.val = a.val / b.val ∧ r.val = a.val % b.val := by
  intro hok
  subst hok
  unfold divisibility.check_div_rem at h
  by_cases hb0 : b = 0#u128
  · simp [hb0] at h
  · simp only [hb0, ite_false] at h
    have hbpos : 0 < b.val := by
      have : b.val ≠ 0 := fun hz => hb0 (UScalar.eq_of_val_eq hz)
      omega
    by_cases hge : r ≥ b
    · simp [hge] at h
    · simp only [hge, ite_false] at h
      have hrlt : r.val < b.val := by scalar_tac
      obtain ⟨o1, ho1, h⟩ := bind_ok h
      obtain rfl := lift_ok ho1
      have hmul_spec := U128.checked_mul_bv_spec b q
      cases hmul : U128.checked_mul b q with
      | none => rw [hmul] at h; simp at h
      | some bq =>
        rw [hmul] at h hmul_spec
        simp only at h
        obtain ⟨o2, ho2, h⟩ := bind_ok h
        obtain rfl := lift_ok ho2
        have hadd_spec := U128.checked_add_bv_spec bq r
        cases hadd : U128.checked_add bq r with
        | none => rw [hadd] at h; simp at h
        | some total =>
          rw [hadd, Result.ok.injEq] at h
          rw [hadd] at hadd_spec
          have htot : total = a := by simpa using h
          have ha : a.val = b.val * q.val + r.val := by
            rw [← htot, hadd_spec.2.1, hmul_spec.2.1]
          have hq : q.val = a.val / b.val := by
            rw [ha, Nat.add_comm (b.val * q.val) r.val, Nat.add_mul_div_left r.val q.val hbpos,
              Nat.div_eq_of_lt hrlt, Nat.zero_add]
          have hr : r.val = a.val % b.val := by
            rw [ha, Nat.mul_add_mod, Nat.mod_eq_of_lt hrlt]
          exact ⟨hbpos, hrlt, ha, hq, hr⟩

/-- Divisibility witness: `d ∣ a` and `d * k = a`. -/
theorem check_divides_ok {d a k : U128} {ok : Bool}
    (h : divisibility.check_divides d a k = .ok ok) :
    ok = true → d.val ∣ a.val ∧ d.val * k.val = a.val := by
  intro hok
  subst hok
  unfold divisibility.check_divides at h
  obtain ⟨o, ho, h⟩ := bind_ok h
  obtain rfl := lift_ok ho
  have hmul_spec := U128.checked_mul_bv_spec d k
  cases hmul : U128.checked_mul d k with
  | none => rw [hmul] at h; simp at h
  | some prod =>
    rw [hmul, Result.ok.injEq] at h
    rw [hmul] at hmul_spec
    have hprod : prod = a := by simpa using h
    have heq : d.val * k.val = a.val := by rw [← hprod, hmul_spec.2.1]
    exact ⟨⟨k.val, heq.symm⟩, heq⟩

private theorem check_gcd_body {a b g qa qb s t : U128} {sub_ab : Bool}
    (h : (if g = 0#u128 then Result.ok false
          else do
            let o ← lift (U128.checked_mul g qa)
            match o with
            | none => Result.ok false
            | some pa =>
              if pa != a then Result.ok false
              else do
                let o1 ← lift (U128.checked_mul g qb)
                match o1 with
                | none => Result.ok false
                | some pb =>
                  if pb != b then Result.ok false
                  else do
                    let o2 ← lift (U128.checked_mul s qa)
                    match o2 with
                    | none => Result.ok false
                    | some sq => do
                      let o3 ← lift (U128.checked_mul t qb)
                      match o3 with
                      | none => Result.ok false
                      | some tq =>
                        if sub_ab = true then do
                          let o4 ← lift (U128.checked_sub sq tq)
                          match o4 with | none => Result.ok false | some d => Result.ok (decide (d = 1#u128))
                        else do
                          let o4 ← lift (U128.checked_sub tq sq)
                          match o4 with | none => Result.ok false | some d => Result.ok (decide (d = 1#u128))) =
          Result.ok true) :
    g.val = Nat.gcd a.val b.val ∧ 0 < g.val ∧ g.val * qa.val = a.val ∧ g.val * qb.val = b.val := by
  by_cases hg0 : g = 0#u128
  · simp [hg0] at h
  · simp only [hg0, ite_false] at h
    have hgpos : 0 < g.val := by
      have : g.val ≠ 0 := fun hz => hg0 (UScalar.eq_of_val_eq hz)
      omega
    obtain ⟨o, ho, h⟩ := bind_ok h
    obtain rfl := lift_ok ho
    have hma_spec := U128.checked_mul_bv_spec g qa
    cases hma : U128.checked_mul g qa with
    | none => rw [hma] at h; simp at h
    | some pa =>
      rw [hma] at h hma_spec
      simp only at h
      by_cases hpa : pa ≠ a
      · simp [hpa] at h
      · simp only [bne_iff_ne, hpa, ite_false] at h
        have ha : g.val * qa.val = a.val := by
          have : pa = a := Classical.not_not.mp hpa
          rw [← this, hma_spec.2.1]
        obtain ⟨o1, ho1, h⟩ := bind_ok h
        obtain rfl := lift_ok ho1
        have hmb_spec := U128.checked_mul_bv_spec g qb
        cases hmb : U128.checked_mul g qb with
        | none => rw [hmb] at h; simp at h
        | some pb =>
          rw [hmb] at h hmb_spec
          simp only at h
          by_cases hpb : pb ≠ b
          · simp [hpb] at h
          · simp only [hpb, ite_false] at h
            have hb : g.val * qb.val = b.val := by
              have : pb = b := Classical.not_not.mp hpb
              rw [← this, hmb_spec.2.1]
            obtain ⟨o2, ho2, h⟩ := bind_ok h
            obtain rfl := lift_ok ho2
            have hms_spec := U128.checked_mul_bv_spec s qa
            cases hms : U128.checked_mul s qa with
            | none => rw [hms] at h; simp at h
            | some sq =>
              rw [hms] at h hms_spec
              simp only at h
              obtain ⟨o3, ho3, h⟩ := bind_ok h
              obtain rfl := lift_ok ho3
              have hmt_spec := U128.checked_mul_bv_spec t qb
              cases hmt : U128.checked_mul t qb with
              | none => rw [hmt] at h; simp at h
              | some tq =>
                rw [hmt] at h hmt_spec
                simp only at h
                have hg_dvd_gcd : g.val ∣ Nat.gcd a.val b.val :=
                  Nat.dvd_gcd ⟨qa.val, ha.symm⟩ ⟨qb.val, hb.symm⟩
                have hd_a : Nat.gcd a.val b.val ∣ g.val * qa.val :=
                  ha ▸ Nat.gcd_dvd_left a.val b.val
                have hd_b : Nat.gcd a.val b.val ∣ g.val * qb.val :=
                  hb ▸ Nat.gcd_dvd_right a.val b.val
                have hd_dvd_g : Nat.gcd a.val b.val ∣ g.val := by
                  cases sub_ab with
                  | true =>
                    simp only [ite_true] at h
                    obtain ⟨o4, ho4, h⟩ := bind_ok h
                    obtain rfl := lift_ok ho4
                    have hsub_spec := U128.checked_sub_bv_spec sq tq
                    cases hsub : U128.checked_sub sq tq with
                    | none => rw [hsub] at h; simp at h
                    | some diff =>
                      rw [hsub, Result.ok.injEq] at h
                      rw [hsub] at hsub_spec
                      have hdiff1 : diff = 1#u128 := by simpa using h
                      have hbez : s.val * qa.val = t.val * qb.val + 1 := by
                        have hv : diff.val = 1 := by subst hdiff1; rfl
                        have hsq : sq.val = s.val * qa.val := hms_spec.2.1
                        have htq : tq.val = t.val * qb.val := hmt_spec.2.1
                        have hge := hsub_spec.1
                        have hsubv := hsub_spec.2.1
                        omega
                      have hmul : g.val + t.val * (g.val * qb.val) = s.val * (g.val * qa.val) := by
                        calc g.val + t.val * (g.val * qb.val)
                            = g.val * (t.val * qb.val + 1) := by ring
                          _ = g.val * (s.val * qa.val) := by rw [← hbez]
                          _ = s.val * (g.val * qa.val) := by ring
                      exact (Nat.dvd_add_left (Nat.dvd_mul_left_of_dvd hd_b t.val)).mp
                        (hmul ▸ Nat.dvd_mul_left_of_dvd hd_a s.val)
                  | false =>
                    simp only [Bool.false_eq_true, ite_false] at h
                    obtain ⟨o4, ho4, h⟩ := bind_ok h
                    obtain rfl := lift_ok ho4
                    have hsub_spec := U128.checked_sub_bv_spec tq sq
                    cases hsub : U128.checked_sub tq sq with
                    | none => rw [hsub] at h; simp at h
                    | some diff =>
                      rw [hsub, Result.ok.injEq] at h
                      rw [hsub] at hsub_spec
                      have hdiff1 : diff = 1#u128 := by simpa using h
                      have hbez : t.val * qb.val = s.val * qa.val + 1 := by
                        have hv : diff.val = 1 := by subst hdiff1; rfl
                        have hsq : sq.val = s.val * qa.val := hms_spec.2.1
                        have htq : tq.val = t.val * qb.val := hmt_spec.2.1
                        have hge := hsub_spec.1
                        have hsubv := hsub_spec.2.1
                        omega
                      have hmul : g.val + s.val * (g.val * qa.val) = t.val * (g.val * qb.val) := by
                        calc g.val + s.val * (g.val * qa.val)
                            = g.val * (s.val * qa.val + 1) := by ring
                          _ = g.val * (t.val * qb.val) := by rw [← hbez]
                          _ = t.val * (g.val * qb.val) := by ring
                      exact (Nat.dvd_add_left (Nat.dvd_mul_left_of_dvd hd_a s.val)).mp
                        (hmul ▸ Nat.dvd_mul_left_of_dvd hd_b t.val)
                exact ⟨Nat.dvd_antisymm hg_dvd_gcd hd_dvd_g, hgpos, ha, hb⟩

private theorem check_gcd_witness {a b g qa qb s t : U128} {sub_ab ok : Bool}
    (h : divisibility.check_gcd a b g qa qb s t sub_ab = .ok ok) (hok : ok = true) :
    g.val = Nat.gcd a.val b.val ∧
      ((a.val ≠ 0 ∨ b.val ≠ 0) → 0 < g.val ∧ g.val * qa.val = a.val ∧ g.val * qb.val = b.val) := by
  subst hok
  unfold divisibility.check_gcd at h
  by_cases ha0 : a = 0#u128
  · simp only [ha0, ite_true] at h
    by_cases hb0 : b = 0#u128
    · simp only [hb0, ite_true, Result.ok.injEq] at h
      have hg0 : g = 0#u128 := by simpa using h
      subst ha0; subst hb0; subst hg0
      exact ⟨rfl, fun hne => by simp at hne⟩
    · simp only [hb0, ite_false] at h
      obtain ⟨hg, hpos, hqa, hqb⟩ := check_gcd_body (a := 0#u128) (b := b) h
      subst ha0
      exact ⟨hg, fun _ => ⟨hpos, hqa, hqb⟩⟩
  · simp only [ha0, ite_false] at h
    obtain ⟨hg, hpos, hqa, hqb⟩ := check_gcd_body h
    exact ⟨hg, fun _ => ⟨hpos, hqa, hqb⟩⟩

/-- Exact GCD certificate: `g = Nat.gcd a b`. -/
theorem check_gcd_ok {a b g qa qb s t : U128} {sub_ab ok : Bool}
    (h : divisibility.check_gcd a b g qa qb s t sub_ab = .ok ok) :
    ok = true → g.val = Nat.gcd a.val b.val :=
  fun hok => (check_gcd_witness h hok).1

/-- Exact LCM certificate: `l = Nat.lcm a b`. -/
theorem check_lcm_ok {a b g l qa qb s t : U128} {sub_ab ok : Bool}
    (h : divisibility.check_lcm a b g l qa qb s t sub_ab = .ok ok) :
    ok = true → l.val = Nat.lcm a.val b.val := by
  intro hok
  subst hok
  unfold divisibility.check_lcm at h
  by_cases ha0 : a = 0#u128
  · simp only [ha0, ite_true, Result.ok.injEq] at h
    have hl0 : l = 0#u128 := by simpa using h
    subst ha0; subst hl0; simp
  · simp only [ha0, ite_false] at h
    by_cases hb0 : b = 0#u128
    · simp only [hb0, ite_true, Result.ok.injEq] at h
      have hl0 : l = 0#u128 := by simpa using h
      subst hb0; subst hl0; simp
    · simp only [hb0, ite_false] at h
      have ha_nz : a.val ≠ 0 := fun hz => ha0 (UScalar.eq_of_val_eq hz)
      obtain ⟨gcd_ok, hgcd, h⟩ := bind_ok h
      cases gcd_ok with
      | false => simp at h
      | true =>
        simp only [ite_true] at h
        obtain ⟨hg_eq, hgw⟩ := check_gcd_witness hgcd rfl
        obtain ⟨hgpos, ha_mul, _⟩ := hgw (Or.inl ha_nz)
        obtain ⟨o, ho, h⟩ := bind_ok h
        obtain rfl := lift_ok ho
        have hm_spec := U128.checked_mul_bv_spec qa b
        cases hm : U128.checked_mul qa b with
        | none => rw [hm] at h; simp at h
        | some prod =>
          rw [hm, Result.ok.injEq] at h
          rw [hm] at hm_spec
          have hl_eq : l.val = qa.val * b.val := by
            have : prod = l := by simpa using h
            rw [← this, hm_spec.2.1]
          have hgl : g.val * l.val = g.val * Nat.lcm a.val b.val := by
            calc g.val * l.val
                = g.val * (qa.val * b.val) := by rw [hl_eq]
              _ = (g.val * qa.val) * b.val := by ring
              _ = a.val * b.val := by rw [ha_mul]
              _ = Nat.gcd a.val b.val * Nat.lcm a.val b.val := (Nat.gcd_mul_lcm a.val b.val).symm
              _ = g.val * Nat.lcm a.val b.val := by rw [hg_eq]
          exact Nat.eq_of_mul_eq_mul_left hgpos hgl

private theorem product_slice_ok (fs : List U128) (factors : Slice U128) (acc n : U128)
    (hfs : factors.val = fs) (h : divisibility.product_slice factors acc = .ok (some n)) :
    (∀ f ∈ fs, 2 ≤ f.val) ∧ n.val = acc.val * listProd fs := by
  induction fs generalizing factors acc with
  | nil =>
    rw [divisibility.product_slice.eq_def] at h
    simp [hfs] at h
    subst h
    simp [listProd]
  | cons x xs ih =>
    rw [divisibility.product_slice.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty factors = .ok false := by
        simp [core.slice.Slice.is_empty, hfs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨f, hf, h⟩ := bind_ok h
    have hfirst : factors.index_usize 0#usize = .ok x := by simp [Slice.index_usize, hfs]
    rw [hfirst, Result.ok.injEq] at hf
    subst hf
    by_cases hlt : x < 2#u128
    · simp [hlt] at h
    · simp only [hlt, ite_false] at h
      have hx2 : 2 ≤ x.val := by scalar_tac
      obtain ⟨o, ho, h⟩ := bind_ok h
      obtain rfl := lift_ok ho
      have hmul_spec := U128.checked_mul_bv_spec acc x
      cases hmul : U128.checked_mul acc x with
      | none => rw [hmul] at h; simp at h
      | some next =>
        rw [hmul] at h hmul_spec
        simp only at h
        obtain ⟨tail, htail, h⟩ := bind_ok h
        have hdrop : core.slice.index.Slice.index
            (core.slice.index.SliceIndexRangeFromUsizeSlice U128)
            factors { start := 1#usize } = .ok (factors.drop 1#usize) := by
          simp [core.slice.index.Slice.index,
            core.slice.index.SliceIndexRangeFromUsizeSlice.index, hfs]
        rw [hdrop, Result.ok.injEq] at htail
        subst htail
        have hxs : (factors.drop 1#usize).val = xs := by simp [hfs]
        obtain ⟨hxs_ge, hn_eq⟩ := ih (factors.drop 1#usize) next hxs h
        refine ⟨?_, ?_⟩
        · intro f hf_mem
          rcases List.mem_cons.mp hf_mem with rfl | hmem
          · exact hx2
          · exact hxs_ge f hmem
        · rw [hn_eq, hmul_spec.2.1, listProd_cons]
          ring

/-- Factor product certificate: every factor is at least `2` and `n` equals their product. -/
theorem check_factor_product_ok {n : U128} {factors : Slice U128} {ok : Bool}
    (h : divisibility.check_factor_product n factors = .ok ok) :
    ok = true → (∀ f ∈ factors.val, 2 ≤ f.val) ∧ n.val = listProd factors.val := by
  intro hok
  subst hok
  unfold divisibility.check_factor_product at h
  obtain ⟨res, hres, h⟩ := bind_ok h
  cases res with
  | none => rw [Result.ok.injEq] at h; cases h
  | some p =>
    rw [Result.ok.injEq] at h
    have hp : p = n := by simpa using h
    subst hp
    obtain ⟨hge, hprod⟩ := product_slice_ok factors.val factors 1#u128 p rfl hres
    refine ⟨hge, ?_⟩
    rw [hprod]
    simp

/-- Parity witness: `is_even = true` implies `Even n`, `is_even = false` implies `Odd n`. -/
theorem check_parity_ok {n half : U128} {is_even ok : Bool}
    (h : divisibility.check_parity n is_even half = .ok ok) :
    ok = true → (if is_even then Even n.val else Odd n.val) := by
  intro hok
  subst hok
  unfold divisibility.check_parity at h
  obtain ⟨o, ho, h⟩ := bind_ok h
  obtain rfl := lift_ok ho
  have hm_spec := U128.checked_mul_bv_spec half 2#u128
  cases hm : U128.checked_mul half 2#u128 with
  | none => rw [hm] at h; simp at h
  | some two_k =>
    rw [hm] at h hm_spec
    simp only at h
    have htwo : two_k.val = half.val * 2 := hm_spec.2.1
    cases is_even with
    | true =>
      simp only [ite_true, Result.ok.injEq] at h ⊢
      have heq : two_k = n := by simpa using h
      have hn : n.val = half.val + half.val := by rw [← heq, htwo]; omega
      exact ⟨half.val, hn⟩
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h ⊢
      obtain ⟨o1, ho1, h⟩ := bind_ok h
      obtain rfl := lift_ok ho1
      have ha_spec := U128.checked_add_bv_spec two_k 1#u128
      cases ha : U128.checked_add two_k 1#u128 with
      | none => rw [ha] at h; simp at h
      | some sum =>
        rw [ha, Result.ok.injEq] at h
        rw [ha] at ha_spec
        have heq : sum = n := by simpa using h
        have h1 : (1#u128).val = 1 := rfl
        have hn : n.val = 2 * half.val + 1 := by rw [← heq, ha_spec.2.1, htwo, h1]; omega
        exact ⟨half.val, hn⟩

#print axioms check_div_rem_ok
#print axioms check_divides_ok
#print axioms check_gcd_ok
#print axioms check_lcm_ok
#print axioms check_factor_product_ok
#print axioms check_parity_ok
end TeacherKit.Divisibility

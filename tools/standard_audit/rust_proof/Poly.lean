import Arithmetic

/-! Exactness of the kit's standalone polynomial evaluation, polynomial equality/rewrite,
pointwise polynomial division-remainder, quadratic discriminant/root/Vieta, rational expression
equivalence, and excluded-domain checkers (`school/poly.rs`). -/

namespace TeacherKit.Poly
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

/-- Pure rational evaluation of an ascending-degree polynomial `cs` at `x`. -/
def polyVal (cs : List fraction.Ratio) (x : ℚ) : ℚ :=
  match cs with
  | [] => 0
  | c :: rest => val c + x * polyVal rest x

private theorem valid_ok {r : fraction.Ratio} {b : Bool}
    (h : poly.valid r = .ok b) : b = true ↔ valid r := by
  unfold poly.valid at h
  obtain ⟨z, hz, h⟩ := bind_ok h
  have ez := is_zero_ok hz
  simp only [deref_val] at ez
  rw [Result.ok.injEq] at h
  subst h
  cases z with
  | true =>
    have zv : value r.bottom.val = 0 := ez.mp rfl
    simp [valid, zv]
  | false =>
    have vr : valid r := fun zv => by simpa using ez.mpr zv
    simp [vr]

private theorem nat_ok {n : U128} {r : fraction.Ratio}
    (h : poly.nat n = .ok r) : valid r ∧ val r = (n.val : ℚ) := by
  unfold poly.nat at h
  obtain ⟨vr, er⟩ := from_u128_pair_ok (by decide : (1#u128).val ≠ 0) h
  refine ⟨vr, ?_⟩
  rw [er]
  simp

private theorem polyVal_eq_zero_of_all_zero (cs : List fraction.Ratio)
    (hz : ∀ c ∈ cs, val c = 0) (q : ℚ) : polyVal cs q = 0 := by
  induction cs with
  | nil => simp [polyVal]
  | cons c rest ih =>
    have hc : val c = 0 := hz c (by simp)
    have hrest : ∀ c' ∈ rest, val c' = 0 := fun c' hm => hz c' (by simp [hm])
    simp [polyVal, hc, ih hrest]

private theorem eval_poly_acc_ok (cs : List fraction.Ratio)
    (coeffs : Slice fraction.Ratio) (x x_pow acc res : fraction.Ratio)
    (hcs : coeffs.val = cs)
    (hx : valid x) (hpow : valid x_pow) (hacc : valid acc)
    (h : poly.eval_poly_acc coeffs x x_pow acc = .ok (some res)) :
    (∀ c ∈ cs, valid c) ∧ valid res ∧ val res = val acc + val x_pow * polyVal cs (val x) := by
  induction cs generalizing coeffs x_pow acc with
  | nil =>
    rw [poly.eval_poly_acc.eq_def] at h
    simp [hcs] at h
    subst h
    refine ⟨?_, hacc, ?_⟩
    · intro c hc; cases hc
    · simp [polyVal]
  | cons c rest ih =>
    rw [poly.eval_poly_acc.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty coeffs = .ok false := by
        simp [core.slice.Slice.is_empty, hcs]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨c', hc', h⟩ := bind_ok h
    have hfirst : coeffs.index_usize 0#usize = .ok c := by simp [Slice.index_usize, hcs]
    rw [hfirst, Result.ok.injEq] at hc'
    subst hc'
    obtain ⟨z, hz, h⟩ := bind_ok h
    have ez := is_zero_ok hz
    simp only [deref_val] at ez
    cases z with
    | true => simp at h
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hc : valid c := fun zc => by simpa using ez.mpr zc
      obtain ⟨c1, hc1, h⟩ := bind_ok h
      obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
      obtain ⟨p1, hp1, h⟩ := bind_ok h
      obtain ⟨vp1, ep1⟩ := clone_ok hpow hp1
      obtain ⟨prod, hprod, h⟩ := bind_ok h
      obtain ⟨vprod, eprod⟩ := mul_ok vc1 vp1 hprod
      obtain ⟨next_acc, hna, h⟩ := bind_ok h
      obtain ⟨vna, ena⟩ := add_ok hacc vprod hna
      obtain ⟨x1, hx1, h⟩ := bind_ok h
      obtain ⟨vx1, ex1⟩ := clone_ok hx hx1
      obtain ⟨next_pow, hnp, h⟩ := bind_ok h
      obtain ⟨vnp, enp⟩ := mul_ok hpow vx1 hnp
      obtain ⟨tail, htail, h⟩ := bind_ok h
      have hdrop : core.slice.index.Slice.index
          (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
          coeffs { start := 1#usize } = .ok (coeffs.drop 1#usize) := by
        simp [core.slice.index.Slice.index,
          core.slice.index.SliceIndexRangeFromUsizeSlice.index, hcs]
      rw [hdrop, Result.ok.injEq] at htail
      subst htail
      have hxs : (coeffs.drop 1#usize).val = rest := by simp [hcs]
      obtain ⟨hrest_v, hres_v, hres_eq⟩ := ih (coeffs.drop 1#usize) next_pow next_acc hxs vnp vna h
      refine ⟨?_, hres_v, ?_⟩
      · intro y hy
        rcases List.mem_cons.mp hy with rfl | hmem
        · exact hc
        · exact hrest_v y hmem
      · rw [hres_eq, ena, enp, eprod, ec1, ep1, ex1]
        simp only [polyVal]
        ring

private theorem all_zero_ok (ls : List fraction.Ratio) (cs : Slice fraction.Ratio)
    (hls : cs.val = ls) (h : poly.all_zero cs = .ok true) :
    ∀ c ∈ ls, valid c ∧ val c = 0 := by
  induction ls generalizing cs with
  | nil =>
    intro c hc
    cases hc
  | cons c rest ih =>
    rw [poly.all_zero.eq_def] at h
    obtain ⟨b, hb, h⟩ := bind_ok h
    have hb0 : b = false := by
      have : core.slice.Slice.is_empty cs = .ok false := by
        simp [core.slice.Slice.is_empty, hls]
      rw [this, Result.ok.injEq] at hb
      exact hb.symm
    subst hb0
    simp only [Bool.false_eq_true, ite_false] at h
    obtain ⟨c', hc', h⟩ := bind_ok h
    have hfirst : cs.index_usize 0#usize = .ok c := by simp [Slice.index_usize, hls]
    rw [hfirst, Result.ok.injEq] at hc'
    subst hc'
    obtain ⟨bv, hbv, h⟩ := bind_ok h
    cases bv with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    | true =>
      simp only [ite_true] at h
      have hvc : valid c := (valid_ok hbv).mp rfl
      obtain ⟨z0, hz0, h⟩ := bind_ok h
      obtain ⟨vz0, ez0⟩ := nat_ok hz0
      obtain ⟨beq, hbeq, h⟩ := bind_ok h
      have ebeq := same_ok hvc vz0 hbeq
      cases beq with
      | false =>
        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
      | true =>
        simp only [ite_true] at h
        have hcz : val c = 0 := by
          have := of_decide_eq_true ebeq.symm
          rw [this, ez0]
          norm_num
        obtain ⟨tail, htail, h⟩ := bind_ok h
        have hdrop : core.slice.index.Slice.index
            (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
            cs { start := 1#usize } = .ok (cs.drop 1#usize) := by
          simp [core.slice.index.Slice.index,
            core.slice.index.SliceIndexRangeFromUsizeSlice.index, hls]
        rw [hdrop, Result.ok.injEq] at htail
        subst htail
        have hxs : (cs.drop 1#usize).val = rest := by simp [hls]
        have ih_res := ih (cs.drop 1#usize) hxs h
        intro y hy
        rcases List.mem_cons.mp hy with rfl | hmem
        · exact ⟨hvc, hcz⟩
        · exact ih_res y hmem

private theorem poly_eq_at_ok (la : List fraction.Ratio) (a b : Slice fraction.Ratio)
    (lb : List fraction.Ratio) (hla : a.val = la) (hlb : b.val = lb)
    (h : poly.poly_eq_at a b = .ok true) :
    (∀ c ∈ la, valid c) ∧ (∀ c ∈ lb, valid c) ∧ ∀ q : ℚ, polyVal la q = polyVal lb q := by
  induction la generalizing a b lb with
  | nil =>
    rw [poly.poly_eq_at.eq_def] at h
    obtain ⟨ba, hba, h⟩ := bind_ok h
    have hba1 : ba = true := by
      have : core.slice.Slice.is_empty a = .ok true := by
        simp [core.slice.Slice.is_empty, hla]
      rw [this, Result.ok.injEq] at hba
      exact hba.symm
    subst hba1
    simp only [ite_true] at h
    have hzb := all_zero_ok lb b hlb h
    refine ⟨(fun _ hc => nomatch hc), fun c hc => (hzb c hc).1, fun q => ?_⟩
    rw [polyVal, polyVal_eq_zero_of_all_zero lb (fun c hc => (hzb c hc).2) q]
  | cons ca ra ih =>
    rw [poly.poly_eq_at.eq_def] at h
    obtain ⟨ba, hba, h⟩ := bind_ok h
    have hba0 : ba = false := by
      have : core.slice.Slice.is_empty a = .ok false := by
        simp [core.slice.Slice.is_empty, hla]
      rw [this, Result.ok.injEq] at hba
      exact hba.symm
    subst hba0
    simp only [Bool.false_eq_true, ite_false] at h
    cases lb with
    | nil =>
      obtain ⟨bb, hbb, h⟩ := bind_ok h
      have hbb1 : bb = true := by
        have : core.slice.Slice.is_empty b = .ok true := by
          simp [core.slice.Slice.is_empty, hlb]
        rw [this, Result.ok.injEq] at hbb
        exact hbb.symm
      subst hbb1
      simp only [ite_true] at h
      have hza := all_zero_ok (ca :: ra) a hla h
      refine ⟨fun c hc => (hza c hc).1, (fun _ hc => nomatch hc), fun q => ?_⟩
      rw [polyVal_eq_zero_of_all_zero (ca :: ra) (fun c hc => (hza c hc).2) q, polyVal]
    | cons cb rb =>
      obtain ⟨bb, hbb, h⟩ := bind_ok h
      have hbb0 : bb = false := by
        have : core.slice.Slice.is_empty b = .ok false := by
          simp [core.slice.Slice.is_empty, hlb]
        rw [this, Result.ok.injEq] at hbb
        exact hbb.symm
      subst hbb0
      simp only [Bool.false_eq_true, ite_false] at h
      obtain ⟨ca', hca', h⟩ := bind_ok h
      have hfa : a.index_usize 0#usize = .ok ca := by simp [Slice.index_usize, hla]
      rw [hfa, Result.ok.injEq] at hca'
      subst hca'
      obtain ⟨cb', hcb', h⟩ := bind_ok h
      have hfb : b.index_usize 0#usize = .ok cb := by simp [Slice.index_usize, hlb]
      rw [hfb, Result.ok.injEq] at hcb'
      subst hcb'
      obtain ⟨bva, hbva, h⟩ := bind_ok h
      cases bva with
      | false =>
        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
      | true =>
        simp only [ite_true] at h
        have hvca : valid ca := (valid_ok hbva).mp rfl
        obtain ⟨bvb, hbvb, h⟩ := bind_ok h
        cases bvb with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
        | true =>
          simp only [ite_true] at h
          have hvcb : valid cb := (valid_ok hbvb).mp rfl
          obtain ⟨beq, hbeq, h⟩ := bind_ok h
          have ebeq := same_ok hvca hvcb hbeq
          cases beq with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          | true =>
            simp only [ite_true] at h
            have hcab : val ca = val cb := of_decide_eq_true ebeq.symm
            obtain ⟨ta, hta, h⟩ := bind_ok h
            have hda : core.slice.index.Slice.index
                (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
                a { start := 1#usize } = .ok (a.drop 1#usize) := by
              simp [core.slice.index.Slice.index,
                core.slice.index.SliceIndexRangeFromUsizeSlice.index, hla]
            rw [hda, Result.ok.injEq] at hta
            subst hta
            obtain ⟨tb, htb, h⟩ := bind_ok h
            have hdb : core.slice.index.Slice.index
                (core.slice.index.SliceIndexRangeFromUsizeSlice fraction.Ratio)
                b { start := 1#usize } = .ok (b.drop 1#usize) := by
              simp [core.slice.index.Slice.index,
                core.slice.index.SliceIndexRangeFromUsizeSlice.index, hlb]
            rw [hdb, Result.ok.injEq] at htb
            subst htb
            have hxa : (a.drop 1#usize).val = ra := by simp [hla]
            have hxb : (b.drop 1#usize).val = rb := by simp [hlb]
            obtain ⟨ih_a, ih_b, ih_eq⟩ := ih (a.drop 1#usize) (b.drop 1#usize) rb hxa hxb h
            refine ⟨?_, ?_, ?_⟩
            · intro y hy
              rcases List.mem_cons.mp hy with rfl | hm
              · exact hvca
              · exact ih_a y hm
            · intro y hy
              rcases List.mem_cons.mp hy with rfl | hm
              · exact hvcb
              · exact ih_b y hm
            · intro q
              simp only [polyVal, hcab, ih_eq q]

/-- Polynomial evaluation certificate: `x`, `out`, and all coefficients are valid, and
`polyVal coeffs.val (val x) = val out`. -/
theorem check_poly_eval_ok {coeffs : Slice fraction.Ratio} {x out : fraction.Ratio} {ok : Bool}
    (h : poly.check_poly_eval coeffs x out = .ok ok) :
    ok = true → valid x ∧ valid out ∧ (∀ c ∈ coeffs.val, valid c) ∧
      polyVal coeffs.val (val x) = val out := by
  intro hok
  subst hok
  unfold poly.check_poly_eval at h
  obtain ⟨bx, hbx, h⟩ := bind_ok h
  cases bx with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
  | true =>
    simp only [ite_true] at h
    have hx : valid x := (valid_ok hbx).mp rfl
    obtain ⟨bout, hbout, h⟩ := bind_ok h
    cases bout with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    | true =>
      simp only [ite_true] at h
      have hout : valid out := (valid_ok hbout).mp rfl
      obtain ⟨one, hone, h⟩ := bind_ok h
      obtain ⟨vone, eone⟩ := nat_ok hone
      obtain ⟨zero, hzero, h⟩ := bind_ok h
      obtain ⟨vzero, ezero⟩ := nat_ok hzero
      obtain ⟨opt, hopt, h⟩ := bind_ok h
      cases opt with
      | none => simp at h
      | some v =>
        simp only at h
        obtain ⟨hcs, hv, hev⟩ := eval_poly_acc_ok coeffs.val coeffs x one zero v rfl hx vone vzero hopt
        have eq := same_ok hv hout h
        have heq : val v = val out := of_decide_eq_true eq.symm
        have heval : polyVal coeffs.val (val x) = val v := by
          rw [hev, eone, ezero]
          norm_num
        exact ⟨hx, hout, hcs, heval.trans heq⟩

/-- Polynomial equality / normalized rewrite certificate: all coefficients in `a` and `b` are
valid and they define the same polynomial function over `ℚ`. -/
theorem check_poly_eq_ok {a b : Slice fraction.Ratio} {ok : Bool}
    (h : poly.check_poly_eq a b = .ok ok) :
    ok = true → (∀ c ∈ a.val, valid c) ∧ (∀ c ∈ b.val, valid c) ∧
      ∀ q : ℚ, polyVal a.val q = polyVal b.val q := by
  intro hok
  subst hok
  unfold poly.check_poly_eq at h
  exact poly_eq_at_ok a.val a b b.val rfl rfl h

/-- Pointwise polynomial division certificate: `x` and all coefficients are valid, `d(x) ≠ 0`, and
`p(x) = q(x) * d(x) + r(x)`. -/
theorem check_poly_div_rem_at_ok
    {p d q r : Slice fraction.Ratio} {x : fraction.Ratio} {ok : Bool}
    (h : poly.check_poly_div_rem_at p d q r x = .ok ok) :
    ok = true → valid x ∧
      (∀ c ∈ p.val, valid c) ∧ (∀ c ∈ d.val, valid c) ∧
      (∀ c ∈ q.val, valid c) ∧ (∀ c ∈ r.val, valid c) ∧
      polyVal d.val (val x) ≠ 0 ∧
      polyVal p.val (val x) = polyVal q.val (val x) * polyVal d.val (val x) + polyVal r.val (val x) := by
  intro hok
  subst hok
  unfold poly.check_poly_div_rem_at at h
  obtain ⟨bx, hbx, h⟩ := bind_ok h
  cases bx with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
  | true =>
    simp only [ite_true] at h
    have hx : valid x := (valid_ok hbx).mp rfl
    obtain ⟨one1, hone1, h⟩ := bind_ok h
    obtain ⟨vone1, eone1⟩ := nat_ok hone1
    obtain ⟨zero1, hzero1, h⟩ := bind_ok h
    obtain ⟨vzero1, ezero1⟩ := nat_ok hzero1
    obtain ⟨optp, hoptp, h⟩ := bind_ok h
    cases optp with
    | none => simp at h
    | some px =>
      simp only at h
      obtain ⟨hp_v, hpx_v, epx⟩ :=
        eval_poly_acc_ok p.val p x one1 zero1 px rfl hx vone1 vzero1 hoptp
      have epx' : val px = polyVal p.val (val x) := by
        rw [epx, eone1, ezero1]; norm_num
      obtain ⟨optd, hoptd, h⟩ := bind_ok h
      cases optd with
      | none => simp at h
      | some dx =>
        simp only at h
        obtain ⟨hd_v, hdx_v, edx⟩ :=
          eval_poly_acc_ok d.val d x one1 zero1 dx rfl hx vone1 vzero1 hoptd
        have edx' : val dx = polyVal d.val (val x) := by
          rw [edx, eone1, ezero1]; norm_num
        obtain ⟨bdz, hbdz, h⟩ := bind_ok h
        have ebdz := same_ok hdx_v vzero1 hbdz
        cases bdz with
        | true => simp at h
        | false =>
          simp only [Bool.false_eq_true, ite_false] at h
          have hdx_nz : polyVal d.val (val x) ≠ 0 := by
            have := of_decide_eq_false ebdz.symm
            rw [← edx']
            intro hz
            apply this
            rw [hz, ezero1]
            norm_num
          obtain ⟨optq, hoptq, h⟩ := bind_ok h
          cases optq with
          | none => simp at h
          | some qx =>
            simp only at h
            obtain ⟨hq_v, hqx_v, eqx⟩ :=
              eval_poly_acc_ok q.val q x one1 zero1 qx rfl hx vone1 vzero1 hoptq
            have eqx' : val qx = polyVal q.val (val x) := by
              rw [eqx, eone1, ezero1]; norm_num
            obtain ⟨optr, hoptr, h⟩ := bind_ok h
            cases optr with
            | none => simp at h
            | some rx =>
              simp only at h
              obtain ⟨hr_v, hrx_v, erx⟩ :=
                eval_poly_acc_ok r.val r x one1 zero1 rx rfl hx vone1 vzero1 hoptr
              have erx' : val rx = polyVal r.val (val x) := by
                rw [erx, eone1, ezero1]; norm_num
              obtain ⟨qd, hqd, h⟩ := bind_ok h
              obtain ⟨vqd, eqd⟩ := mul_ok hqx_v hdx_v hqd
              obtain ⟨rhs, hrhs, h⟩ := bind_ok h
              obtain ⟨vrhs, erhs⟩ := add_ok vqd hrx_v hrhs
              have eq := same_ok hpx_v vrhs h
              have heq := of_decide_eq_true eq.symm
              rw [epx', erhs, eqd, eqx', edx', erx'] at heq
              exact ⟨hx, hp_v, hd_v, hq_v, hr_v, hdx_nz, heq⟩

/-- Quadratic discriminant certificate: all four fractions are valid and `disc = b^2 - 4ac` iff
`check_quadratic_disc` returns true. -/
theorem check_quadratic_disc_ok {a b c disc : fraction.Ratio} {ok : Bool}
    (h : poly.check_quadratic_disc a b c disc = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid disc ∧
      val disc = val b * val b - 4 * val a * val c := by
  unfold poly.check_quadratic_disc at h
  obtain ⟨ba, hba, h⟩ := bind_ok h
  cases ba with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    subst h
    have nha : ¬ valid a := fun ha => by
      have : false = true := (valid_ok hba).mpr ha
      cases this
    simp [nha]
  | true =>
    simp only [ite_true] at h
    have ha : valid a := (valid_ok hba).mp rfl
    obtain ⟨bb, hbb, h⟩ := bind_ok h
    cases bb with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
      subst h
      have nhb : ¬ valid b := fun hb => by
        have : false = true := (valid_ok hbb).mpr hb
        cases this
      simp [nhb]
    | true =>
      simp only [ite_true] at h
      have hb : valid b := (valid_ok hbb).mp rfl
      obtain ⟨bc, hbc, h⟩ := bind_ok h
      cases bc with
      | false =>
        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
        subst h
        have nhc : ¬ valid c := fun hc => by
          have : false = true := (valid_ok hbc).mpr hc
          cases this
        simp [nhc]
      | true =>
        simp only [ite_true] at h
        have hc : valid c := (valid_ok hbc).mp rfl
        obtain ⟨bd, hbd, h⟩ := bind_ok h
        cases bd with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have nhd : ¬ valid disc := fun hd => by
            have : false = true := (valid_ok hbd).mpr hd
            cases this
          simp [nhd]
        | true =>
          simp only [ite_true] at h
          have hd : valid disc := (valid_ok hbd).mp rfl
          obtain ⟨b1, hb1, h⟩ := bind_ok h
          obtain ⟨vb1, eb1⟩ := clone_ok hb hb1
          obtain ⟨bb_p, hbb_p, h⟩ := bind_ok h
          obtain ⟨vbb, ebb⟩ := mul_ok vb1 vb1 hbb_p
          obtain ⟨four, hfour, h⟩ := bind_ok h
          obtain ⟨vfour, efour⟩ := nat_ok hfour
          obtain ⟨a1, ha1, h⟩ := bind_ok h
          obtain ⟨va1, ea1⟩ := clone_ok ha ha1
          obtain ⟨fa, hfa, h⟩ := bind_ok h
          obtain ⟨vfa, efa⟩ := mul_ok vfour va1 hfa
          obtain ⟨c1, hc1, h⟩ := bind_ok h
          obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
          obtain ⟨fac, hfac, h⟩ := bind_ok h
          obtain ⟨vfac, efac⟩ := mul_ok vfa vc1 hfac
          obtain ⟨rhs, hrhs, h⟩ := bind_ok h
          obtain ⟨vrhs, erhs⟩ := sub_ok vbb vfac hrhs
          have eq := same_ok hd vrhs h
          have erhs' : val rhs = val b * val b - 4 * val a * val c := by
            rw [erhs, ebb, efac, efa, eb1, efour, ea1, ec1]
            norm_num
          rw [eq, erhs']
          simp [ha, hb, hc, hd]

/-- Quadratic root certificate: all four fractions are valid, `a ≠ 0`, and
`a * root^2 + b * root + c = 0` iff `check_quadratic_root` returns true. -/
theorem check_quadratic_root_ok {a b c root : fraction.Ratio} {ok : Bool}
    (h : poly.check_quadratic_root a b c root = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ valid c ∧ valid root ∧
      val a ≠ 0 ∧ val a * val root * val root + val b * val root + val c = 0 := by
  unfold poly.check_quadratic_root at h
  obtain ⟨ba, hba, h⟩ := bind_ok h
  cases ba with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    subst h
    have nha : ¬ valid a := fun ha => by
      have : false = true := (valid_ok hba).mpr ha
      cases this
    simp [nha]
  | true =>
    simp only [ite_true] at h
    have ha : valid a := (valid_ok hba).mp rfl
    obtain ⟨bb, hbb, h⟩ := bind_ok h
    cases bb with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
      subst h
      have nhb : ¬ valid b := fun hb => by
        have : false = true := (valid_ok hbb).mpr hb
        cases this
      simp [nhb]
    | true =>
      simp only [ite_true] at h
      have hb : valid b := (valid_ok hbb).mp rfl
      obtain ⟨bc, hbc, h⟩ := bind_ok h
      cases bc with
      | false =>
        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
        subst h
        have nhc : ¬ valid c := fun hc => by
          have : false = true := (valid_ok hbc).mpr hc
          cases this
        simp [nhc]
      | true =>
        simp only [ite_true] at h
        have hc : valid c := (valid_ok hbc).mp rfl
        obtain ⟨br, hbr, h⟩ := bind_ok h
        cases br with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          subst h
          have nhr : ¬ valid root := fun hr => by
            have : false = true := (valid_ok hbr).mpr hr
            cases this
          simp [nhr]
        | true =>
          simp only [ite_true] at h
          have hr : valid root := (valid_ok hbr).mp rfl
          obtain ⟨z0, hz0, h⟩ := bind_ok h
          obtain ⟨vz0, ez0⟩ := nat_ok hz0
          obtain ⟨baz, hbaz, h⟩ := bind_ok h
          have ebaz := same_ok ha vz0 hbaz
          cases baz with
          | true =>
            simp only [ite_true, Result.ok.injEq] at h
            subst h
            have ha0 : val a = 0 := by
              have := of_decide_eq_true ebaz.symm
              rw [this, ez0]; norm_num
            simp [ha0]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have hanz : val a ≠ 0 := by
              have := of_decide_eq_false ebaz.symm
              intro hz
              apply this
              rw [hz, ez0]; norm_num
            obtain ⟨a1, ha1, h⟩ := bind_ok h
            obtain ⟨va1, ea1⟩ := clone_ok ha ha1
            obtain ⟨r1, hr1, h⟩ := bind_ok h
            obtain ⟨vr1, er1⟩ := clone_ok hr hr1
            obtain ⟨ar, har, h⟩ := bind_ok h
            obtain ⟨var, ear⟩ := mul_ok va1 vr1 har
            obtain ⟨arr, harr, h⟩ := bind_ok h
            obtain ⟨varr, earr⟩ := mul_ok var vr1 harr
            obtain ⟨b1, hb1, h⟩ := bind_ok h
            obtain ⟨vb1, eb1⟩ := clone_ok hb hb1
            obtain ⟨brt, hbrt, h⟩ := bind_ok h
            obtain ⟨vbrt, ebrt⟩ := mul_ok vb1 vr1 hbrt
            obtain ⟨sum1, hsum1, h⟩ := bind_ok h
            obtain ⟨vsum1, esum1⟩ := add_ok varr vbrt hsum1
            obtain ⟨c1, hc1, h⟩ := bind_ok h
            obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
            obtain ⟨lhs, hlhs, h⟩ := bind_ok h
            obtain ⟨vlhs, elhs⟩ := add_ok vsum1 vc1 hlhs
            have eq := same_ok vlhs vz0 h
            have elhs' : val lhs = val a * val root * val root + val b * val root + val c := by
              rw [elhs, esum1, earr, ear, ebrt, ea1, er1, eb1, ec1]
            have ez0' : val z0 = 0 := by rw [ez0]; norm_num
            rw [eq, elhs', ez0']
            simp [ha, hb, hc, hr, hanz]

/-- Vieta complete-roots certificate: all five fractions are valid, `a ≠ 0`,
`a * (r1 + r2) = -b`, and `a * (r1 * r2) = c`. -/
theorem check_quadratic_vieta_ok {a b c r1 r2 : fraction.Ratio} {ok : Bool}
    (h : poly.check_quadratic_vieta a b c r1 r2 = .ok ok) :
    ok = true → valid a ∧ valid b ∧ valid c ∧ valid r1 ∧ valid r2 ∧
      val a ≠ 0 ∧ val a * (val r1 + val r2) = -val b ∧ val a * (val r1 * val r2) = val c := by
  intro hok
  subst hok
  unfold poly.check_quadratic_vieta at h
  obtain ⟨ba, hba, h⟩ := bind_ok h
  cases ba with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
  | true =>
    simp only [ite_true] at h
    have ha : valid a := (valid_ok hba).mp rfl
    obtain ⟨bb, hbb, h⟩ := bind_ok h
    cases bb with
    | false =>
      simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
    | true =>
      simp only [ite_true] at h
      have hb : valid b := (valid_ok hbb).mp rfl
      obtain ⟨bc, hbc, h⟩ := bind_ok h
      cases bc with
      | false =>
        simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
      | true =>
        simp only [ite_true] at h
        have hc : valid c := (valid_ok hbc).mp rfl
        obtain ⟨br1, hbr1, h⟩ := bind_ok h
        cases br1 with
        | false =>
          simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
        | true =>
          simp only [ite_true] at h
          have hr1 : valid r1 := (valid_ok hbr1).mp rfl
          obtain ⟨br2, hbr2, h⟩ := bind_ok h
          cases br2 with
          | false =>
            simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
          | true =>
            simp only [ite_true] at h
            have hr2 : valid r2 := (valid_ok hbr2).mp rfl
            obtain ⟨z0, hz0, h⟩ := bind_ok h
            obtain ⟨vz0, ez0⟩ := nat_ok hz0
            obtain ⟨baz, hbaz, h⟩ := bind_ok h
            have ebaz := same_ok ha vz0 hbaz
            cases baz with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hanz : val a ≠ 0 := by
                have := of_decide_eq_false ebaz.symm
                intro hz
                apply this
                rw [hz, ez0]; norm_num
              obtain ⟨a1, ha1, h⟩ := bind_ok h
              obtain ⟨va1, ea1⟩ := clone_ok ha ha1
              obtain ⟨r1_1, hr1_1, h⟩ := bind_ok h
              obtain ⟨vr1_1, er1_1⟩ := clone_ok hr1 hr1_1
              obtain ⟨r2_1, hr2_1, h⟩ := bind_ok h
              obtain ⟨vr2_1, er2_1⟩ := clone_ok hr2 hr2_1
              obtain ⟨sr, hsr, h⟩ := bind_ok h
              obtain ⟨vsr, esr⟩ := add_ok vr1_1 vr2_1 hsr
              obtain ⟨ls, hls, h⟩ := bind_ok h
              obtain ⟨vls, els⟩ := mul_ok va1 vsr hls
              obtain ⟨b1, hb1, h⟩ := bind_ok h
              obtain ⟨vb1, eb1⟩ := clone_ok hb hb1
              obtain ⟨nb, hnb, h⟩ := bind_ok h
              obtain ⟨vnb, enb⟩ := neg_ok vb1 hnb
              obtain ⟨sum_ok, hsum, h⟩ := bind_ok h
              have esum := same_ok vls vnb hsum
              obtain ⟨pr, hpr, h⟩ := bind_ok h
              obtain ⟨vpr, epr⟩ := mul_ok vr1_1 vr2_1 hpr
              obtain ⟨lp, hlp, h⟩ := bind_ok h
              obtain ⟨vlp, elp⟩ := mul_ok va1 vpr hlp
              obtain ⟨c1, hc1, h⟩ := bind_ok h
              obtain ⟨vc1, ec1⟩ := clone_ok hc hc1
              obtain ⟨prod_ok, hprod, h⟩ := bind_ok h
              have eprod := same_ok vlp vc1 hprod
              cases sum_ok with
              | false => simp at h
              | true =>
                simp only [ite_true, Result.ok.injEq] at h
                subst h
                have hsum_eq : val a * (val r1 + val r2) = -val b := by
                  have := of_decide_eq_true esum.symm
                  rw [els, esr, enb, ea1, er1_1, er2_1, eb1] at this
                  exact this
                have hprod_eq : val a * (val r1 * val r2) = val c := by
                  have := of_decide_eq_true eprod.symm
                  rw [elp, epr, ea1, er1_1, er2_1, ec1] at this
                  exact this
                exact ⟨ha, hb, hc, hr1, hr2, hanz, hsum_eq, hprod_eq⟩

/-- Rational expression equivalence certificate at point `x`: `x` and all coefficients are
valid, both denominators are nonzero at `x`, and `n1(x) / d1(x) = n2(x) / d2(x)`. -/
theorem check_rational_expr_at_ok
    {n1 d1 n2 d2 : Slice fraction.Ratio} {x : fraction.Ratio} {ok : Bool}
    (h : poly.check_rational_expr_at n1 d1 n2 d2 x = .ok ok) :
    ok = true → valid x ∧
      (∀ c ∈ n1.val, valid c) ∧ (∀ c ∈ d1.val, valid c) ∧
      (∀ c ∈ n2.val, valid c) ∧ (∀ c ∈ d2.val, valid c) ∧
      polyVal d1.val (val x) ≠ 0 ∧ polyVal d2.val (val x) ≠ 0 ∧
      polyVal n1.val (val x) / polyVal d1.val (val x) =
        polyVal n2.val (val x) / polyVal d2.val (val x) := by
  intro hok
  subst hok
  unfold poly.check_rational_expr_at at h
  obtain ⟨bx, hbx, h⟩ := bind_ok h
  cases bx with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
  | true =>
    simp only [ite_true] at h
    have hx : valid x := (valid_ok hbx).mp rfl
    obtain ⟨one1, hone1, h⟩ := bind_ok h
    obtain ⟨vone1, eone1⟩ := nat_ok hone1
    obtain ⟨zero1, hzero1, h⟩ := bind_ok h
    obtain ⟨vzero1, ezero1⟩ := nat_ok hzero1
    obtain ⟨optn1, hoptn1, h⟩ := bind_ok h
    cases optn1 with
    | none => simp at h
    | some n1x =>
      simp only at h
      obtain ⟨hn1_v, hn1x_v, en1x⟩ :=
        eval_poly_acc_ok n1.val n1 x one1 zero1 n1x rfl hx vone1 vzero1 hoptn1
      have en1x' : val n1x = polyVal n1.val (val x) := by
        rw [en1x, eone1, ezero1]; norm_num
      obtain ⟨optd1, hoptd1, h⟩ := bind_ok h
      cases optd1 with
      | none => simp at h
      | some d1x =>
        simp only at h
        obtain ⟨hd1_v, hd1x_v, ed1x⟩ :=
          eval_poly_acc_ok d1.val d1 x one1 zero1 d1x rfl hx vone1 vzero1 hoptd1
        have ed1x' : val d1x = polyVal d1.val (val x) := by
          rw [ed1x, eone1, ezero1]; norm_num
        obtain ⟨optn2, hoptn2, h⟩ := bind_ok h
        cases optn2 with
        | none => simp at h
        | some n2x =>
          simp only at h
          obtain ⟨hn2_v, hn2x_v, en2x⟩ :=
            eval_poly_acc_ok n2.val n2 x one1 zero1 n2x rfl hx vone1 vzero1 hoptn2
          have en2x' : val n2x = polyVal n2.val (val x) := by
            rw [en2x, eone1, ezero1]; norm_num
          obtain ⟨optd2, hoptd2, h⟩ := bind_ok h
          cases optd2 with
          | none => simp at h
          | some d2x =>
            simp only at h
            obtain ⟨hd2_v, hd2x_v, ed2x⟩ :=
              eval_poly_acc_ok d2.val d2 x one1 zero1 d2x rfl hx vone1 vzero1 hoptd2
            have ed2x' : val d2x = polyVal d2.val (val x) := by
              rw [ed2x, eone1, ezero1]; norm_num
            obtain ⟨bd1z, hbd1z, h⟩ := bind_ok h
            have ebd1z := same_ok hd1x_v vzero1 hbd1z
            cases bd1z with
            | true => simp at h
            | false =>
              simp only [Bool.false_eq_true, ite_false] at h
              have hd1nz : polyVal d1.val (val x) ≠ 0 := by
                have := of_decide_eq_false ebd1z.symm
                rw [← ed1x']
                intro hz
                apply this
                rw [hz, ezero1]; norm_num
              obtain ⟨bd2z, hbd2z, h⟩ := bind_ok h
              have ebd2z := same_ok hd2x_v vzero1 hbd2z
              cases bd2z with
              | true => simp at h
              | false =>
                simp only [Bool.false_eq_true, ite_false] at h
                have hd2nz : polyVal d2.val (val x) ≠ 0 := by
                  have := of_decide_eq_false ebd2z.symm
                  rw [← ed2x']
                  intro hz
                  apply this
                  rw [hz, ezero1]; norm_num
                obtain ⟨lhs, hlhs, h⟩ := bind_ok h
                obtain ⟨vlhs, elhs⟩ := mul_ok hn1x_v hd2x_v hlhs
                obtain ⟨rhs, hrhs, h⟩ := bind_ok h
                obtain ⟨vrhs, erhs⟩ := mul_ok hn2x_v hd1x_v hrhs
                have eq := same_ok vlhs vrhs h
                have heq := of_decide_eq_true eq.symm
                rw [elhs, erhs, en1x', ed2x', en2x', ed1x'] at heq
                exact ⟨hx, hn1_v, hd1_v, hn2_v, hd2_v, hd1nz, hd2nz,
                  (div_eq_div_iff hd1nz hd2nz).mpr heq⟩

/-- Excluded domain point certificate: `excl` and all coefficients of `den` are valid, and
`den(excl) = 0`. -/
theorem check_domain_excluded_ok {den : Slice fraction.Ratio} {excl : fraction.Ratio} {ok : Bool}
    (h : poly.check_domain_excluded den excl = .ok ok) :
    ok = true → valid excl ∧ (∀ c ∈ den.val, valid c) ∧ polyVal den.val (val excl) = 0 := by
  intro hok
  subst hok
  unfold poly.check_domain_excluded at h
  obtain ⟨bx, hbx, h⟩ := bind_ok h
  cases bx with
  | false =>
    simp only [Bool.false_eq_true, ite_false, Result.ok.injEq] at h
  | true =>
    simp only [ite_true] at h
    have hex : valid excl := (valid_ok hbx).mp rfl
    obtain ⟨one, hone, h⟩ := bind_ok h
    obtain ⟨vone, eone⟩ := nat_ok hone
    obtain ⟨zero, hzero, h⟩ := bind_ok h
    obtain ⟨vzero, ezero⟩ := nat_ok hzero
    obtain ⟨opt, hopt, h⟩ := bind_ok h
    cases opt with
    | none => simp at h
    | some v =>
      simp only at h
      obtain ⟨hden_v, hv, hev⟩ :=
        eval_poly_acc_ok den.val den excl one zero v rfl hex vone vzero hopt
      have eq := same_ok hv vzero h
      have heq := of_decide_eq_true eq.symm
      have hev' : polyVal den.val (val excl) = 0 := by
        rw [heq, ezero, eone] at hev
        norm_num at hev
        linarith
      exact ⟨hex, hden_v, hev'⟩

#print axioms check_poly_eval_ok
#print axioms check_poly_eq_ok
#print axioms check_poly_div_rem_at_ok
#print axioms check_quadratic_disc_ok
#print axioms check_quadratic_root_ok
#print axioms check_quadratic_vieta_ok
#print axioms check_rational_expr_at_ok
#print axioms check_domain_excluded_ok
end TeacherKit.Poly

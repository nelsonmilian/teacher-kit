import LinAlg

/-!
# Linear-Combination Proof Inference Soundness (UNVERIFIED LOCAL CANDIDATE)

This file has **NOT** yet been type-checked by `lean` or `lake`. Lean/lake/reproduce runs
are deferred pending owner approval. It lives under `docs/proof-candidates/` outside
`tools/standard_audit/` so it does not affect the live audit boundary or `Claims.lean`.

It proves that if every monomial column of a linear-combination step
`sum_i w_i * r_i = target` passes the already-proved `school.linalg.check_dot_eq`
checker (`LinAlg.check_dot_eq_ok`), then:
1. All weights, column entries, and target entries are valid nonzero-denominator `Ratio`s.
2. Each column satisfies `dotVal ws col_m = val target_m`.
3. For any exact rational monomial valuation `σ` on which every premise residual evaluates
   to `0`, the target residual evaluates to `0`.
4. As a corollary, for equations `L_i = R_i` (residuals `L_i - R_i`), if `L_i = R_i` holds
   under `σ` for every premise, then `L = R` holds under `σ`.
-/

namespace TeacherKit.ProofInference
open Aeneas Aeneas.Std Result school TeacherKit.Fractions TeacherKit.LinAlg

/-- Exact rational evaluation of a coefficient row against a monomial valuation vector `σ`. -/
def evalRow : List fraction.Ratio → List ℚ → ℚ
  | c :: cs, s :: ss => val c * s + evalRow cs ss
  | _, _ => 0

/-- Weighted sum of premise evaluations under weights `ws`. -/
def weightedEval (σ : List ℚ) : List fraction.Ratio → List (List fraction.Ratio) → ℚ
  | w :: ws, r :: rs => val w * evalRow r σ + weightedEval σ ws rs
  | _, _ => 0

/-- Head column extracted across a list of premise rows. -/
def headCol : List (List fraction.Ratio) → List fraction.Ratio
  | (c :: _) :: rs => c :: headCol rs
  | _ :: rs => headCol rs
  | [] => []

/-- Tail of every premise row after dropping its first column. -/
def tailRows : List (List fraction.Ratio) → List (List fraction.Ratio)
  | (_ :: cs) :: rs => cs :: tailRows rs
  | [] :: rs => [] :: tailRows rs
  | [] => []

/-- Column `m` extracted across a list of premise rows. -/
def getCol (m : Nat) : List (List fraction.Ratio) → List fraction.Ratio
  | [] => []
  | r :: rs =>
    match r[m]? with
    | some c => c :: getCol m rs
    | none => getCol m rs

/-- Column-major evaluation starting at monomial column `m`. -/
def evalFrom (m : Nat) : List ℚ → List fraction.Ratio → List (List fraction.Ratio) → ℚ
  | [], _, _ => 0
  | s :: ss, ws, rs => dotVal ws (getCol m rs) * s + evalFrom (m + 1) ss ws rs

theorem evalRow_nil (r : List fraction.Ratio) : evalRow r [] = 0 := by
  cases r <;> rfl

theorem weightedEval_nil (ws : List fraction.Ratio) (rs : List (List fraction.Ratio)) :
    weightedEval [] ws rs = 0 := by
  induction ws generalizing rs with
  | nil => rfl
  | cons w ws ih =>
    cases rs with
    | nil => rfl
    | cons r rs => simp [weightedEval, evalRow_nil, ih]

/-- A linear combination of zero-evaluating residuals evaluates to `0`. -/
theorem weightedEval_eq_zero_of_all_zero {σ : List ℚ}
    {ws : List fraction.Ratio} {rs : List (List fraction.Ratio)}
    (hz : ∀ r ∈ rs, evalRow r σ = 0) :
    weightedEval σ ws rs = 0 := by
  induction ws generalizing rs with
  | nil => simp [weightedEval]
  | cons w ws ih =>
    cases rs with
    | nil => simp [weightedEval]
    | cons r rs =>
      have hr : evalRow r σ = 0 := hz r (by simp)
      have hrs : ∀ r' ∈ rs, evalRow r' σ = 0 := fun r' h => hz r' (by simp [h])
      simp [weightedEval, hr, ih hrs]

/-- Zipping a column onto the front of premise rows distributes over evaluation. -/
theorem weightedEval_zipWith_cons {s : ℚ} {ss : List ℚ}
    {ws : List fraction.Ratio} {col : List fraction.Ratio}
    {rest : List (List fraction.Ratio)}
    (hlen : col.length = rest.length) :
    weightedEval (s :: ss) ws (List.zipWith List.cons col rest) =
      dotVal ws col * s + weightedEval ss ws rest := by
  induction ws generalizing col rest with
  | nil => simp [weightedEval, dotVal]
  | cons w ws ih =>
    cases col with
    | nil =>
      cases rest with
      | nil => simp [weightedEval, dotVal]
      | cons _ _ => simp at hlen
    | cons c cs =>
      cases rest with
      | nil => simp at hlen
      | cons r rs =>
        simp only [List.length_cons, Nat.add_right_cancel_iff] at hlen
        simp only [List.zipWith_cons_cons, weightedEval, evalRow, dotVal]
        rw [ih hlen]
        ring

private theorem getCol_zero_zipWith_cons {col : List fraction.Ratio}
    {rest : List (List fraction.Ratio)} (hlen : col.length = rest.length) :
    getCol 0 (List.zipWith List.cons col rest) = col := by
  induction col generalizing rest with
  | nil =>
    cases rest with
    | nil => rfl
    | cons _ _ => simp at hlen
  | cons c cs ih =>
    cases rest with
    | nil => simp at hlen
    | cons r rs =>
      simp only [List.length_cons, Nat.add_right_cancel_iff] at hlen
      simp only [List.zipWith_cons_cons, getCol, List.getElem?_cons_zero]
      exact congrArg (List.cons c) (ih hlen)

private theorem getCol_succ_zipWith_cons {m : Nat} {col : List fraction.Ratio}
    {rest : List (List fraction.Ratio)} (hlen : col.length = rest.length) :
    getCol (m + 1) (List.zipWith List.cons col rest) = getCol m rest := by
  induction col generalizing rest with
  | nil =>
    cases rest with
    | nil => rfl
    | cons _ _ => simp at hlen
  | cons c cs ih =>
    cases rest with
    | nil => simp at hlen
    | cons r rs =>
      simp only [List.length_cons, Nat.add_right_cancel_iff] at hlen
      simp only [List.zipWith_cons_cons, getCol, List.getElem?_cons_succ]
      cases hrm : r[m]? with
      | none => exact ih hlen
      | some v => exact congrArg (List.cons v) (ih hlen)

private theorem eq_zipWith_head_tail {k : Nat} {rs : List (List fraction.Ratio)}
    (hrows : ∀ r ∈ rs, r.length = k + 1) :
    (headCol rs).length = (tailRows rs).length ∧
    (∀ r ∈ tailRows rs, r.length = k) ∧
    rs = List.zipWith List.cons (headCol rs) (tailRows rs) := by
  induction rs with
  | nil => simp [headCol, tailRows]
  | cons r rs ih =>
    have hr : r.length = k + 1 := hrows r (by simp)
    have hrs : ∀ r' ∈ rs, r'.length = k + 1 := fun r' h => hrows r' (by simp [h])
    cases r with
    | nil => simp at hr
    | cons c cs =>
      simp only [List.length_cons, Nat.add_right_cancel_iff] at hr
      obtain ⟨hlen, htail_len, heq⟩ := ih hrs
      refine ⟨by simp [headCol, tailRows, hlen], ?_, ?_⟩
      · intro r' hr'
        simp only [tailRows, List.mem_cons] at hr'
        rcases hr' with rfl | hr''
        · exact hr
        · exact htail_len r' hr''
      · simp only [headCol, tailRows, List.zipWith_cons_cons]
        exact congrArg (List.cons (c :: cs)) heq

private theorem evalFrom_congr {m₁ m₂ : Nat} {σ : List ℚ}
    {ws : List fraction.Ratio} {rs₁ rs₂ : List (List fraction.Ratio)}
    (hcol : ∀ k, k < σ.length → getCol (m₁ + k) rs₁ = getCol (m₂ + k) rs₂) :
    evalFrom m₁ σ ws rs₁ = evalFrom m₂ σ ws rs₂ := by
  induction σ generalizing m₁ m₂ with
  | nil => rfl
  | cons s ss ih =>
    simp only [evalFrom]
    have h0 : getCol m₁ rs₁ = getCol m₂ rs₂ := by simpa using hcol 0 (by simp)
    have htail : evalFrom (m₁ + 1) ss ws rs₁ = evalFrom (m₂ + 1) ss ws rs₂ :=
      ih fun k hk => by
        have := hcol (k + 1) (by simp; omega)
        have h1 : m₁ + 1 + k = m₁ + (k + 1) := by omega
        have h2 : m₂ + 1 + k = m₂ + (k + 1) := by omega
        rw [h1, h2]
        exact this
    rw [h0, htail]

/-- Summing column-by-column over monomials equals the weighted sum of premise evaluations. -/
theorem evalFrom_eq_weightedEval {σ : List ℚ} {ws : List fraction.Ratio}
    {rs : List (List fraction.Ratio)}
    (hrows : ∀ r ∈ rs, r.length = σ.length) :
    evalFrom 0 σ ws rs = weightedEval σ ws rs := by
  induction σ generalizing rs with
  | nil =>
    simp [evalFrom, weightedEval_nil]
  | cons s ss ih =>
    have hrows' : ∀ r ∈ rs, r.length = ss.length + 1 := by
      intro r hr; simpa using hrows r hr
    obtain ⟨hlen, htail_len, heq⟩ := eq_zipWith_head_tail hrows'
    conv_lhs => rw [heq]
    conv_rhs => rw [heq]
    rw [evalFrom, getCol_zero_zipWith_cons hlen, weightedEval_zipWith_cons hlen]
    have hshift :
        evalFrom 1 ss ws (List.zipWith List.cons (headCol rs) (tailRows rs)) =
        evalFrom 0 ss ws (tailRows rs) := by
      apply evalFrom_congr
      intro k _
      have := getCol_succ_zipWith_cons (m := k) hlen
      have h1 : 1 + k = k + 1 := by omega
      have h2 : 0 + k = k := by omega
      rw [h1, h2]
      exact this
    rw [hshift, ih htail_len]

/-- If every monomial column passes `linalg.check_dot_eq`, all weights (when `target ≠ []`),
matrix column entries, and target entries are valid nonzero-denominator `Ratio`s, and every
column satisfies `dotVal ws (getCol m rs) = val target[m]`. -/
theorem all_columns_checked_valid
    {rs : List (List fraction.Ratio)} {ws target : List fraction.Ratio}
    {wSlice : Slice fraction.Ratio} {colSlices : Nat → Slice fraction.Ratio}
    (hw : wSlice.val = ws)
    (hcols : ∀ m, m < target.length → (colSlices m).val = getCol m rs)
    (hcheck : ∀ m, m < target.length →
      ∀ t, target[m]? = some t → linalg.check_dot_eq wSlice (colSlices m) t = .ok true) :
    (target ≠ [] → ∀ w ∈ ws, valid w) ∧
    (∀ m, m < target.length → ∀ c ∈ getCol m rs, valid c) ∧
    (∀ m, m < target.length → ∀ t, target[m]? = some t → valid t) ∧
    (∀ m, m < target.length →
      ∀ t, target[m]? = some t → dotVal ws (getCol m rs) = val t) := by
  refine ⟨?_, ?_, ?_, ?_⟩
  · intro hne w hwm
    cases target with
    | nil => exact absurd rfl hne
    | cons t0 ts =>
      have hk := check_dot_eq_ok (hcheck 0 (by simp) t0 (by simp)) rfl
      rw [hw] at hk
      exact hk.2.1 w hwm
  · intro m hm c hcm
    obtain ⟨t, ht⟩ : ∃ t, target[m]? = some t := by
      exact ⟨target[m]'hm, by simp [hm]⟩
    have hk := check_dot_eq_ok (hcheck m hm t ht) rfl
    rw [hcols m hm] at hk
    exact hk.2.2.1 c hcm
  · intro m hm t ht
    exact (check_dot_eq_ok (hcheck m hm t ht) rfl).2.2.2.1
  · intro m hm t ht
    have hk := check_dot_eq_ok (hcheck m hm t ht) rfl
    rw [hw, hcols m hm] at hk
    exact hk.2.2.2.2

/-- Empty-target (0-column) weight-validity corollary matching the runtime zero-column check. -/
theorem empty_target_weights_valid
    {ws zeros : List fraction.Ratio} {wSlice zSlice : Slice fraction.Ratio}
    {zero : fraction.Ratio}
    (hw : wSlice.val = ws)
    (hz : zSlice.val = zeros)
    (hcheck : linalg.check_dot_eq wSlice zSlice zero = .ok true) :
    ws.length = zeros.length ∧ ∀ w ∈ ws, valid w := by
  have hk := check_dot_eq_ok hcheck rfl
  rw [hw, hz] at hk
  exact ⟨hk.1, hk.2.1⟩

private theorem evalRow_eq_evalFrom_of_cols {σ : List ℚ}
    {ws : List fraction.Ratio} {rs : List (List fraction.Ratio)}
    {target : List fraction.Ratio}
    (hlen : target.length = σ.length)
    (hdot : ∀ m, m < target.length →
      ∀ t, target[m]? = some t → dotVal ws (getCol m rs) = val t) :
    evalFrom 0 σ ws rs = evalRow target σ := by
  have aux : ∀ (m : Nat) (s : List ℚ) (ts : List fraction.Ratio),
      ts.length = s.length →
      (∀ k, k < ts.length →
        ∀ t, ts[k]? = some t → dotVal ws (getCol (m + k) rs) = val t) →
      evalFrom m s ws rs = evalRow ts s := by
    intro m s
    induction s generalizing m with
    | nil =>
      intro ts hts _
      cases ts with
      | nil => rfl
      | cons _ _ => simp at hts
    | cons x xs ih =>
      intro ts hts hcol
      cases ts with
      | nil => simp at hts
      | cons t ts' =>
        simp only [List.length_cons, Nat.add_right_cancel_iff] at hts
        simp only [evalFrom, evalRow]
        have h0 : dotVal ws (getCol m rs) = val t :=
          hcol 0 (by simp) t (by simp)
        have hrest : evalFrom (m + 1) xs ws rs = evalRow ts' xs :=
          ih (m + 1) ts' hts fun k hk t' ht' => by
            have := hcol (k + 1) (by simp; omega) t' (by simpa using ht')
            have heq : m + 1 + k = m + (k + 1) := by omega
            rw [heq]
            exact this
        rw [h0, hrest]
  exact aux 0 σ target hlen (fun k hk t ht => by simpa using hdot k hk t ht)

/-- Linear-combination residual soundness: if every monomial column passes
`linalg.check_dot_eq`, then for any exact rational monomial valuation `σ` on which
every premise residual vanishes, the target residual vanishes. -/
theorem linear_combination_residual_sound
    {rs : List (List fraction.Ratio)} {ws target : List fraction.Ratio}
    {wSlice : Slice fraction.Ratio} {colSlices : Nat → Slice fraction.Ratio}
    {σ : List ℚ}
    (hw : wSlice.val = ws)
    (hcols : ∀ m, m < target.length → (colSlices m).val = getCol m rs)
    (hrows : ∀ r ∈ rs, r.length = target.length)
    (hlen : target.length = σ.length)
    (hcheck : ∀ m, m < target.length →
      ∀ t, target[m]? = some t → linalg.check_dot_eq wSlice (colSlices m) t = .ok true)
    (hz : ∀ r ∈ rs, evalRow r σ = 0) :
    evalRow target σ = 0 := by
  have hval := all_columns_checked_valid hw hcols hcheck
  have hrows_σ : ∀ r ∈ rs, r.length = σ.length := fun r hr => (hrows r hr).trans hlen
  have heq := evalRow_eq_evalFrom_of_cols hlen hval.2.2.2
  rw [← heq, evalFrom_eq_weightedEval hrows_σ]
  exact weightedEval_eq_zero_of_all_zero hz

/-- Equation corollary: if premise equations `(L_i, R_i)` have residual rows `res_i`
evaluating to `L_i - R_i` and the target equation `(L, R)` has residual row `target`
evaluating to `L - R`, then column-wise `check_dot_eq` acceptance implies that whenever
every premise equation holds under `σ`, `L = R` holds under `σ`. -/
theorem linear_combination_equation_sound
    {rs : List (List fraction.Ratio)} {ws target : List fraction.Ratio}
    {wSlice : Slice fraction.Ratio} {colSlices : Nat → Slice fraction.Ratio}
    {σ : List ℚ} {lhsVal rhsVal : ℚ}
    (hw : wSlice.val = ws)
    (hcols : ∀ m, m < target.length → (colSlices m).val = getCol m rs)
    (hrows : ∀ r ∈ rs, r.length = target.length)
    (hlen : target.length = σ.length)
    (hcheck : ∀ m, m < target.length →
      ∀ t, target[m]? = some t → linalg.check_dot_eq wSlice (colSlices m) t = .ok true)
    (htarget : evalRow target σ = lhsVal - rhsVal)
    (hz : ∀ r ∈ rs, evalRow r σ = 0) :
    lhsVal = rhsVal := by
  have hzero : evalRow target σ = 0 :=
    linear_combination_residual_sound hw hcols hrows hlen hcheck hz
  rw [htarget] at hzero
  exact sub_eq_zero.mp hzero

#print axioms weightedEval_eq_zero_of_all_zero
#print axioms weightedEval_zipWith_cons
#print axioms evalFrom_eq_weightedEval
#print axioms all_columns_checked_valid
#print axioms linear_combination_residual_sound
#print axioms linear_combination_equation_sound
end TeacherKit.ProofInference

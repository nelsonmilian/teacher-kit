import Arithmetic

/-! Exactness of parameterized rational expression evaluation, relation checking, and
single-operation missing-value checking (`school/subst.rs`). -/

namespace TeacherKit.SubstEval
open Aeneas Aeneas.Std Result ControlFlow school TeacherKit.Digits TeacherKit.Fractions
  TeacherKit.Arithmetic

local instance (r : fraction.Ratio) : Decidable (valid r) := by
  unfold valid; infer_instance

/-- Pure rational semantics of `subst.SubstExpr` under environment `env`. -/
def substVal (env : List fraction.Ratio) : subst.SubstExpr → Option ℚ
  | .Lit num den => if den.val = 0 then none else some ((num.val : ℚ) / (den.val : ℚ))
  | .Var idx =>
      match env[idx.val]? with
      | some r => if valid r then some (val r) else none
      | none => none
  | .Neg e => (substVal env e).map (fun x => -x)
  | .Add a b => match substVal env a, substVal env b with | some x, some y => some (x + y) | _, _ => none
  | .Sub a b => match substVal env a, substVal env b with | some x, some y => some (x - y) | _, _ => none
  | .Mul a b => match substVal env a, substVal env b with | some x, some y => some (x * y) | _, _ => none
  | .Div a b => match substVal env a, substVal env b with
      | some x, some y => if y = 0 then none else some (x / y)
      | _, _ => none

/-- Pure rational meaning of `subst.RelOp`. -/
def relHolds (op : subst.RelOp) (x y : ℚ) : Prop :=
  match op with
  | .Eq => x = y
  | .Ne => x ≠ y
  | .Lt => x < y
  | .Le => x ≤ y
  | .Gt => x > y
  | .Ge => x ≥ y

/-- Pure rational meaning of `subst.ArithOp` on `(left, right, result)`. -/
def arithHolds (op : subst.ArithOp) (x y z : ℚ) : Prop :=
  match op with
  | .Add => x + y = z
  | .Sub => x - y = z
  | .Mul => x * y = z
  | .Div => y ≠ 0 ∧ z = x / y

@[local simp] theorem ok_bind {α β : Type} (a : α) (f : α → Result β) :
    (do let x ← ok a; f x) = f a := by
  simp

@[local simp] theorem try_branch_ok {T E : Type} (v : T) :
    core.result.Result.Insts.CoreOpsTry.branch (E := E) (.Ok v) =
      ok (.Continue v) := rfl

@[local simp] theorem try_branch_err {T E : Type} (e : E) :
    core.result.Result.Insts.CoreOpsTry.branch (T := T) (.Err e) =
      ok (.Break (.Err e)) := rfl

@[local simp] theorem try_from_res_err {T E : Type} (e : E) :
    core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual
      T (core.convert.FromSame E) (.Err e) = ok (.Err e) := by
  simp [core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]

private theorem nonzero_of_top {r : fraction.Ratio} (hr : valid r) (hz : value r.top.val ≠ 0) :
    val r ≠ 0 := by
  obtain ⟨_, neg_r, pos_r⟩ := sign_of hr
  cases hn : r.negative with
  | true => exact (neg_r hz hn).ne
  | false => exact (pos_r hz hn).ne'

/-- Evaluating `e` on `env` fails with `Err` iff `substVal env.val e = none`, and otherwise
returns a valid `Ratio` whose rational value equals `substVal env.val e`. -/
theorem eval_subst_ok (e : subst.SubstExpr) (env : Slice fraction.Ratio)
    {r : core.result.Result fraction.Ratio subst.EvalErr}
    (h : subst.eval_subst e env = .ok r) :
    match r with
    | .Ok q => valid q ∧ substVal env.val e = some (val q)
    | .Err _ => substVal env.val e = none := by
  induction e generalizing r with
  | Lit num den =>
    rw [subst.eval_subst.eq_def] at h
    simp only at h
    by_cases hden : den = 0#u128
    · subst hden
      simp only [↓reduceIte, Result.ok.injEq] at h
      subst h
      simp [substVal]
    · have hdnz : den.val ≠ 0 := by scalar_tac
      simp only [hden, ↓reduceIte] at h
      obtain ⟨q, hq, h⟩ := bind_ok h
      rw [Result.ok.injEq] at h
      subst h
      obtain ⟨vq, eq⟩ := from_u128_pair_ok hdnz hq
      exact ⟨vq, by simp [substVal, hdnz, eq]⟩
  | Var idx =>
    rw [subst.eval_subst.eq_def] at h
    simp only at h
    split at h
    · rename_i hge
      have hb : env.length ≤ idx.val := by scalar_tac
      rw [Result.ok.injEq] at h
      subst h
      simp [substVal, List.getElem?_eq_none hb]
    · rename_i hlt
      have hb : idx.val < env.length := by scalar_tac
      obtain ⟨v, hv, h⟩ := bind_ok h
      have ev := ok_of_spec (Slice.index_usize_spec env idx hb) hv
      subst ev
      obtain ⟨z, hz, h⟩ := bind_ok h
      have ez := is_zero_ok hz
      simp only [deref_val] at ez
      cases z with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zv : value (env.val[idx.val]'hb).bottom.val = 0 := ez.mp rfl
        simp [substVal, List.getElem?_eq_getElem hb, valid, zv]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have vv : valid (env.val[idx.val]'hb) := fun zv => by simpa using ez.mpr zv
        obtain ⟨c, hc, h⟩ := bind_ok h
        obtain ⟨vc, ec⟩ := clone_ok vv hc
        rw [Result.ok.injEq] at h
        subst h
        exact ⟨vc, by simp [substVal, List.getElem?_eq_getElem hb, vv, ec]⟩
  | Neg inner ih =>
    rw [subst.eval_subst.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ih hr1
      simp [substVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨q2, hq2, h⟩ := bind_ok h
      rw [Result.ok.injEq] at h
      subst h
      obtain ⟨vq1, eq1⟩ := ih hr1
      obtain ⟨vq2, eq2⟩ := neg_ok vq1 hq2
      exact ⟨vq2, by simp [substVal, eq1, eq2]⟩
  | Add left right ihl ihr =>
    rw [subst.eval_subst.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hr1
      simp [substVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hr2
        simp [substVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hr1
        obtain ⟨vq2, eq2⟩ := ihr hr2
        obtain ⟨vq3, eq3⟩ := add_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [substVal, eq1, eq2, eq3]⟩
  | Sub left right ihl ihr =>
    rw [subst.eval_subst.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hr1
      simp [substVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hr2
        simp [substVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hr1
        obtain ⟨vq2, eq2⟩ := ihr hr2
        obtain ⟨vq3, eq3⟩ := sub_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [substVal, eq1, eq2, eq3]⟩
  | Mul left right ihl ihr =>
    rw [subst.eval_subst.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hr1
      simp [substVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hr2
        simp [substVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨q3, hq3, h⟩ := bind_ok h
        rw [Result.ok.injEq] at h
        subst h
        obtain ⟨vq1, eq1⟩ := ihl hr1
        obtain ⟨vq2, eq2⟩ := ihr hr2
        obtain ⟨vq3, eq3⟩ := mul_ok vq1 vq2 hq3
        exact ⟨vq3, by simp [substVal, eq1, eq2, eq3]⟩
  | Div left right ihl ihr =>
    rw [subst.eval_subst.eq_def] at h
    obtain ⟨r1, hr1, h⟩ := bind_ok h
    cases r1 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      have hnone := ihl hr1
      simp [substVal, hnone]
    | Ok q1 =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨r2, hr2, h⟩ := bind_ok h
      cases r2 with
      | Err _ =>
        simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
        subst h
        have hnone := ihr hr2
        simp [substVal, hnone]
      | Ok q2 =>
        simp only [try_branch_ok, ok_bind] at h
        obtain ⟨vq1, eq1⟩ := ihl hr1
        obtain ⟨vq2, eq2⟩ := ihr hr2
        obtain ⟨rq, hrq, h⟩ := bind_ok h
        have hq := quotient_ok vq1 vq2 hrq
        cases rq with
        | Err _ =>
          simp only at h
          rw [Result.ok.injEq] at h
          subst h
          simp [substVal, eq1, eq2, hq]
        | Ok q3 =>
          simp only at h
          rw [Result.ok.injEq] at h
          subst h
          obtain ⟨bnz, vq3, eq3⟩ := hq
          exact ⟨vq3, by simp [substVal, eq1, eq2, bnz, eq3]⟩

/-- Checking `lhs op rhs` under `env` refuses iff either side fails to evaluate, and otherwise
returns `true` iff `relHolds op` holds on their exact rational values. -/
theorem check_relation_subst_ok (lhs rhs : subst.SubstExpr) (op : subst.RelOp)
    (env : Slice fraction.Ratio) {r : core.result.Result Bool subst.EvalErr}
    (h : subst.check_relation_subst lhs op rhs env = .ok r) :
    match r with
    | .Ok b => ∃ x y, substVal env.val lhs = some x ∧ substVal env.val rhs = some y ∧
        (b = true ↔ relHolds op x y)
    | .Err _ => substVal env.val lhs = none ∨ substVal env.val rhs = none := by
  unfold subst.check_relation_subst at h
  obtain ⟨r1, hr1, h⟩ := bind_ok h
  cases r1 with
  | Err _ =>
    simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
    subst h
    exact Or.inl (eval_subst_ok lhs env hr1)
  | Ok lv =>
    simp only [try_branch_ok, ok_bind] at h
    obtain ⟨r2, hr2, h⟩ := bind_ok h
    cases r2 with
    | Err _ =>
      simp only [try_branch_err, ok_bind, try_from_res_err, Result.ok.injEq] at h
      subst h
      exact Or.inr (eval_subst_ok rhs env hr2)
    | Ok rv =>
      simp only [try_branch_ok, ok_bind] at h
      obtain ⟨vlv, elv⟩ := eval_subst_ok lhs env hr1
      obtain ⟨vrv, erv⟩ := eval_subst_ok rhs env hr2
      obtain ⟨d, hd, h⟩ := bind_ok h
      obtain ⟨vd, ed⟩ := sub_ok vlv vrv hd
      obtain ⟨ord, hord, h⟩ := bind_ok h
      have eord := cmp_ok vd hord
      rw [ed] at eord
      rcases lt_trichotomy (val lv) (val rv) with hlt | heq | hgt
      · have hsub : val lv - val rv < 0 := sub_lt_zero.mpr hlt
        simp only [hsub, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          refine ⟨val lv, val rv, elv, erv, ?_⟩ <;>
          simp [relHolds, hlt, hlt.le, hlt.ne, not_lt_of_gt hlt, not_le_of_gt hlt]
      · have hsub : val lv - val rv = 0 := sub_eq_zero.mpr heq
        simp only [hsub, lt_self_iff_false, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          refine ⟨val lv, val rv, elv, erv, ?_⟩ <;>
          simp [relHolds, heq]
      · have hsub : ¬ (val lv - val rv < 0) := not_lt.mpr (sub_nonneg.mpr hgt.le)
        have hsub0 : val lv - val rv ≠ 0 := sub_ne_zero.mpr hgt.ne'
        simp only [hsub, hsub0, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          refine ⟨val lv, val rv, elv, erv, ?_⟩ <;>
          simp [relHolds, hgt, hgt.le, hgt.ne', not_lt_of_gt hgt, not_le_of_gt hgt]

/-- All three fractions have nonzero denominators and `arithHolds op (val left) (val right) (val result)`
iff `check_missing` returns true. -/
theorem check_missing_ok {op : subst.ArithOp} {left right result : fraction.Ratio} {ok : Bool}
    (h : subst.check_missing op left right result = .ok ok) :
    ok = true ↔ valid left ∧ valid right ∧ valid result ∧
      arithHolds op (val left) (val right) (val result) := by
  unfold subst.check_missing at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have zl : value left.bottom.val = 0 := ez1.mp rfl
    simp [valid, zl]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have hl : valid left := fun zl => by simpa using ez1.mpr zl
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zr : value right.bottom.val = 0 := ez2.mp rfl
      simp [valid, zr]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hr : valid right := fun zr => by simpa using ez2.mpr zr
      obtain ⟨z3, hz3, h⟩ := bind_ok h
      have ez3 := is_zero_ok hz3
      simp only [deref_val] at ez3
      cases z3 with
      | true =>
        simp only [ite_true] at h
        rw [Result.ok.injEq] at h
        subst h
        have zres : value result.bottom.val = 0 := ez3.mp rfl
        simp [valid, zres]
      | false =>
        simp only [Bool.false_eq_true, ite_false] at h
        have hres : valid result := fun zres => by simpa using ez3.mpr zres
        cases op with
        | Add =>
          obtain ⟨rl, hrl, h⟩ := bind_ok h
          obtain ⟨vl, el⟩ := clone_ok hl hrl
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hr hrr
          obtain ⟨s, hs, h⟩ := bind_ok h
          obtain ⟨vs, es⟩ := add_ok vl vr hs
          have eq := same_ok vs hres h
          rw [eq, es, el, er]
          simp [arithHolds, hl, hr, hres]
        | Sub =>
          obtain ⟨rl, hrl, h⟩ := bind_ok h
          obtain ⟨vl, el⟩ := clone_ok hl hrl
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hr hrr
          obtain ⟨d, hd, h⟩ := bind_ok h
          obtain ⟨vd, ed⟩ := sub_ok vl vr hd
          have eq := same_ok vd hres h
          rw [eq, ed, el, er]
          simp [arithHolds, hl, hr, hres]
        | Mul =>
          obtain ⟨rl, hrl, h⟩ := bind_ok h
          obtain ⟨vl, el⟩ := clone_ok hl hrl
          obtain ⟨rr, hrr, h⟩ := bind_ok h
          obtain ⟨vr, er⟩ := clone_ok hr hrr
          obtain ⟨p, hp, h⟩ := bind_ok h
          obtain ⟨vp, ep⟩ := mul_ok vl vr hp
          have eq := same_ok vp hres h
          rw [eq, ep, el, er]
          simp [arithHolds, hl, hr, hres]
        | Div =>
          obtain ⟨zt, hzt, h⟩ := bind_ok h
          have ezt := is_zero_ok hzt
          simp only [deref_val] at ezt
          cases zt with
          | true =>
            simp only [ite_true] at h
            rw [Result.ok.injEq] at h
            subst h
            have zr0 : val right = 0 := (sign_of hr).1 (ezt.mp rfl)
            simp [arithHolds, zr0]
          | false =>
            simp only [Bool.false_eq_true, ite_false] at h
            have rnz : val right ≠ 0 := nonzero_of_top hr (fun e => by simpa using ezt.mpr e)
            obtain ⟨rres, hrres, h⟩ := bind_ok h
            obtain ⟨vres, eres⟩ := clone_ok hres hrres
            obtain ⟨rr, hrr, h⟩ := bind_ok h
            obtain ⟨vr, er⟩ := clone_ok hr hrr
            obtain ⟨p, hp, h⟩ := bind_ok h
            obtain ⟨vp, ep⟩ := mul_ok vres vr hp
            have eq := same_ok vp hl h
            rw [eq, ep, eres, er]
            simp only [decide_eq_true_eq, hl, hr, hres, arithHolds, rnz, ne_eq, not_false_eq_true,
              true_and]
            exact (eq_div_iff rnz).symm

#print axioms eval_subst_ok
#print axioms check_relation_subst_ok
#print axioms check_missing_ok
end TeacherKit.SubstEval

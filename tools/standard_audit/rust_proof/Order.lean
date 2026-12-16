import Arithmetic

/-! Exactness of the kit's rational order, equivalence, and absolute-value checkers.
Note: Aeneas translates Rust `core::cmp::Ordering` to Lean's `Ordering` (`.lt`, `.eq`, `.gt`). -/

namespace TeacherKit.Order
open Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.Fractions TeacherKit.Arithmetic

def cmpHolds (op : order.CmpOp) (x y : ℚ) : Prop :=
  match op with
  | .Eq => x = y
  | .Ne => x ≠ y
  | .Lt => x < y
  | .Le => x ≤ y
  | .Gt => x > y
  | .Ge => x ≥ y

def ordHolds (ord : Ordering) (x y : ℚ) : Prop :=
  match ord with
  | .lt => x < y
  | .eq => x = y
  | .gt => x > y

/-- Both fractions have nonzero denominators and `a` compares to `b` as `expected` iff `check_ordering` returns true. -/
theorem check_ordering_ok {a b : fraction.Ratio} {expected : Ordering} {ok : Bool}
    (h : order.check_ordering a b expected = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ ordHolds expected (val a) (val b) := by
  unfold order.check_ordering at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨ra, hra, h⟩ := bind_ok h
      obtain ⟨va, ea⟩ := clone_ok ha hra
      obtain ⟨rb, hrb, h⟩ := bind_ok h
      obtain ⟨vb, eb⟩ := clone_ok hb hrb
      obtain ⟨d, hd, h⟩ := bind_ok h
      obtain ⟨vd, ed⟩ := sub_ok va vb hd
      obtain ⟨ord, hord, h⟩ := bind_ok h
      have eord := cmp_ok vd hord
      rw [ed, ea, eb] at eord
      rcases lt_trichotomy (val a) (val b) with hlt | heq | hgt
      · have hsub : val a - val b < 0 := sub_lt_zero.mpr hlt
        simp only [hsub, ↓reduceIte] at eord
        subst eord
        cases expected <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [ordHolds, ha, hb, hlt, hlt.ne, not_lt_of_gt hlt]
      · have hsub : val a - val b = 0 := sub_eq_zero.mpr heq
        simp only [hsub, lt_self_iff_false, ↓reduceIte] at eord
        subst eord
        cases expected <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [ordHolds, ha, hb, heq]
      · have hsub : ¬ (val a - val b < 0) := not_lt.mpr (sub_nonneg.mpr hgt.le)
        have hsub0 : val a - val b ≠ 0 := sub_ne_zero.mpr hgt.ne'
        simp only [hsub, hsub0, ↓reduceIte] at eord
        subst eord
        cases expected <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [ordHolds, ha, hb, hgt, hgt.ne', not_lt_of_gt hgt]

/-- Both fractions have nonzero denominators and `a` compares to `b` per `op` iff `check_order` returns true. -/
theorem check_order_ok {a b : fraction.Ratio} {op : order.CmpOp} {ok : Bool}
    (h : order.check_order a b op = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ cmpHolds op (val a) (val b) := by
  unfold order.check_order at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      obtain ⟨ra, hra, h⟩ := bind_ok h
      obtain ⟨va, ea⟩ := clone_ok ha hra
      obtain ⟨rb, hrb, h⟩ := bind_ok h
      obtain ⟨vb, eb⟩ := clone_ok hb hrb
      obtain ⟨d, hd, h⟩ := bind_ok h
      obtain ⟨vd, ed⟩ := sub_ok va vb hd
      obtain ⟨ord, hord, h⟩ := bind_ok h
      have eord := cmp_ok vd hord
      rw [ed, ea, eb] at eord
      rcases lt_trichotomy (val a) (val b) with hlt | heq | hgt
      · have hsub : val a - val b < 0 := sub_lt_zero.mpr hlt
        simp only [hsub, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [cmpHolds, ha, hb, hlt, hlt.le, hlt.ne, not_lt_of_gt hlt, not_le_of_gt hlt]
      · have hsub : val a - val b = 0 := sub_eq_zero.mpr heq
        simp only [hsub, lt_self_iff_false, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [cmpHolds, ha, hb, heq]
      · have hsub : ¬ (val a - val b < 0) := not_lt.mpr (sub_nonneg.mpr hgt.le)
        have hsub0 : val a - val b ≠ 0 := sub_ne_zero.mpr hgt.ne'
        simp only [hsub, hsub0, ↓reduceIte] at eord
        subst eord
        cases op <;> simp only at h <;> rw [Result.ok.injEq] at h <;> subst h <;>
          simp [cmpHolds, ha, hb, hgt, hgt.le, hgt.ne', not_lt_of_gt hgt, not_le_of_gt hgt]

/-- Both fractions have nonzero denominators and equal rational values iff `check_equiv` returns true. -/
theorem check_equiv_ok {a b : fraction.Ratio} {ok : Bool}
    (h : order.check_equiv a b = .ok ok) :
    ok = true ↔ valid a ∧ valid b ∧ val a = val b := by
  unfold order.check_equiv at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zb : value b.bottom.val = 0 := ez2.mp rfl
      simp [valid, zb]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hb : valid b := fun zb => by simpa using ez2.mpr zb
      have eq := same_ok ha hb h
      rw [eq]
      simp [ha, hb]

/-- Both fractions have nonzero denominators and `val out = |val a|` iff `check_abs` returns true. -/
theorem check_abs_ok {a out : fraction.Ratio} {ok : Bool}
    (h : order.check_abs a out = .ok ok) :
    ok = true ↔ valid a ∧ valid out ∧ val out = |val a| := by
  unfold order.check_abs at h
  simp only at h
  obtain ⟨z1, hz1, h⟩ := bind_ok h
  have ez1 := is_zero_ok hz1
  simp only [deref_val] at ez1
  cases z1 with
  | true =>
    simp only [ite_true] at h
    rw [Result.ok.injEq] at h
    subst h
    have za : value a.bottom.val = 0 := ez1.mp rfl
    simp [valid, za]
  | false =>
    simp only [Bool.false_eq_true, ite_false] at h
    have ha : valid a := fun za => by simpa using ez1.mpr za
    obtain ⟨z2, hz2, h⟩ := bind_ok h
    have ez2 := is_zero_ok hz2
    simp only [deref_val] at ez2
    cases z2 with
    | true =>
      simp only [ite_true] at h
      rw [Result.ok.injEq] at h
      subst h
      have zout : value out.bottom.val = 0 := ez2.mp rfl
      simp [valid, zout]
    | false =>
      simp only [Bool.false_eq_true, ite_false] at h
      have hout : valid out := fun zout => by simpa using ez2.mpr zout
      obtain ⟨ord, hord, h⟩ := bind_ok h
      have eord := cmp_ok ha hord
      rcases lt_trichotomy (val a) 0 with hlt | heq | hgt
      · simp only [hlt, ↓reduceIte] at eord
        subst eord
        simp only at h
        obtain ⟨ra, hra, h⟩ := bind_ok h
        obtain ⟨va, ea⟩ := clone_ok ha hra
        obtain ⟨na, hna, h⟩ := bind_ok h
        obtain ⟨vna, ena⟩ := neg_ok va hna
        have eq := same_ok vna hout h
        rw [eq, ena, ea, abs_of_neg hlt]
        simp [ha, hout, eq_comm]
      · simp only [heq, lt_self_iff_false, ↓reduceIte] at eord
        subst eord
        simp only at h
        have eq := same_ok ha hout h
        rw [eq, heq, abs_zero]
        simp [ha, hout, eq_comm]
      · have hnot : ¬ (val a < 0) := not_lt.mpr hgt.le
        simp only [hnot, hgt.ne', ↓reduceIte] at eord
        subst eord
        simp only at h
        have eq := same_ok ha hout h
        rw [eq, abs_of_pos hgt]
        simp [ha, hout, eq_comm]

#print axioms check_ordering_ok
#print axioms check_order_ok
#print axioms check_equiv_ok
#print axioms check_abs_ok
end TeacherKit.Order

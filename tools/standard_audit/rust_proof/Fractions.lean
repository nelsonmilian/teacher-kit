import AnyNumber
import Digits
import Mathlib.Tactic.FieldSimp

/-! The kit's own fractions are exact: each of the nine operations the proved code uses, when it returns,
returns the exact result. So the claims that hold for every exact implementation hold for the fractions
the product computes with, with no assumption about a fraction library. -/

namespace TeacherKit.Fractions
open Linear Aeneas Aeneas.Std Result school TeacherKit.Digits TeacherKit.AnyNumber

/-- The sign of a fraction as a factor. -/
def sgn (negative : Bool) : ℚ := if negative then -1 else 1

/-- The fraction that a Rust value means. -/
def val (r : fraction.Ratio) : ℚ :=
  sgn r.negative * (value r.top.val : ℚ) / (value r.bottom.val : ℚ)

/-- A fraction in use: its bottom is not zero. -/
def valid (r : fraction.Ratio) : Prop := value r.bottom.val ≠ 0

/-- The number interface of the Rust fractions, as translated. -/
abbrev number : lesson.Number fraction.Ratio fraction.ZeroDivisor :=
  fraction.Ratio.Insts.SchoolLessonNumberZeroDivisor

/-- The equality test of the Rust fractions, as translated. -/
abbrev same : core.cmp.PartialEq fraction.Ratio fraction.Ratio := fraction.Ratio.Insts.CoreCmpPartialEqRatio

theorem signed_cast (n : Bool) (v : Nat) : ((signed n v : ℤ) : ℚ) = sgn n * (v : ℚ) := by
  cases n <;> simp [signed, sgn]

theorem add_ok {a b c : fraction.Ratio} (ha : valid a) (hb : valid b)
    (h : fraction.Ratio.Insts.CoreOpsArithAddRatioRatio.add a b = .ok c) :
    valid c ∧ val c = val a + val b := by
  unfold fraction.Ratio.Insts.CoreOpsArithAddRatioRatio.add at h
  simp only at h
  obtain ⟨left, hleft, h⟩ := bind_ok h
  have el := product_ok hleft
  obtain ⟨right, hright, h⟩ := bind_ok h
  have er := product_ok hright
  obtain ⟨⟨negative, top⟩, hs, h⟩ := bind_ok h
  have es := signed_sum_ok hs
  obtain ⟨v, hv, h⟩ := bind_ok h
  have ev := product_ok hv
  rw [Result.ok.injEq] at h
  subst h
  simp only [deref_val] at el er es ev
  have ha' : (value a.bottom.val : ℚ) ≠ 0 := by exact_mod_cast ha
  have hb' : (value b.bottom.val : ℚ) ≠ 0 := by exact_mod_cast hb
  constructor
  · show value v.val ≠ 0
    rw [ev]
    exact Nat.mul_ne_zero ha hb
  · have es' : sgn negative * (value top.val : ℚ) =
        sgn a.negative * (value left.val : ℚ) + sgn b.negative * (value right.val : ℚ) := by
      have := congrArg (fun z : ℤ => (z : ℚ)) es
      simpa [signed_cast] using this
    show sgn negative * (value top.val : ℚ) / (value v.val : ℚ) = val a + val b
    rw [es', el, er, ev, val, val]
    push_cast
    field_simp

theorem neg_ok {a c : fraction.Ratio} (ha : valid a)
    (h : fraction.Ratio.Insts.CoreOpsArithNegRatio.neg a = .ok c) : valid c ∧ val c = -val a := by
  unfold fraction.Ratio.Insts.CoreOpsArithNegRatio.neg at h
  rw [Result.ok.injEq] at h
  subst h
  refine ⟨ha, ?_⟩
  cases hn : a.negative <;> simp [val, sgn, hn] <;> ring

theorem sub_ok {a b c : fraction.Ratio} (ha : valid a) (hb : valid b)
    (h : fraction.Ratio.Insts.CoreOpsArithSubRatioRatio.sub a b = .ok c) :
    valid c ∧ val c = val a - val b := by
  unfold fraction.Ratio.Insts.CoreOpsArithSubRatioRatio.sub at h
  obtain ⟨m, hm, h⟩ := bind_ok h
  obtain ⟨vm, em⟩ := neg_ok hb hm
  obtain ⟨vc, ec⟩ := add_ok ha vm h
  exact ⟨vc, by rw [ec, em]; ring⟩

theorem mul_ok {a b c : fraction.Ratio} (ha : valid a) (hb : valid b)
    (h : fraction.Ratio.Insts.CoreOpsArithMulRatioRatio.mul a b = .ok c) :
    valid c ∧ val c = val a * val b := by
  unfold fraction.Ratio.Insts.CoreOpsArithMulRatioRatio.mul at h
  simp only at h
  obtain ⟨top, ht, h⟩ := bind_ok h
  have et := product_ok ht
  obtain ⟨bottom, hb', h⟩ := bind_ok h
  have eb := product_ok hb'
  rw [Result.ok.injEq] at h
  subst h
  simp only [deref_val] at et eb
  constructor
  · show value bottom.val ≠ 0
    rw [eb]
    exact Nat.mul_ne_zero ha hb
  · show sgn (a.negative != b.negative) * (value top.val : ℚ) / (value bottom.val : ℚ) = val a * val b
    rw [et, eb, val, val]
    push_cast
    cases a.negative <;> cases b.negative <;> simp [sgn] <;> ring

theorem vec_clone_ok {v w : alloc.vec.Vec U32} (h : alloc.vec.CloneVec.clone core.clone.CloneU32 v = .ok w) :
    w = v := by
  unfold alloc.vec.CloneVec.clone at h
  obtain ⟨s, hs, h⟩ := bind_ok h
  have e := ok_of_spec (Slice.clone_spec (clone := core.clone.CloneU32.clone) (s := v.slice)
    (fun x _ => by rfl)) hs
  rw [Result.ok.injEq] at h
  subst h
  subst e
  rfl

theorem clone_ok {a c : fraction.Ratio} (ha : valid a)
    (h : fraction.Ratio.Insts.CoreCloneClone.clone a = .ok c) : valid c ∧ val c = val a := by
  unfold fraction.Ratio.Insts.CoreCloneClone.clone at h
  obtain ⟨n, hn, h⟩ := bind_ok h
  obtain rfl := lift_ok hn
  obtain ⟨t, ht, h⟩ := bind_ok h
  obtain rfl := vec_clone_ok ht
  obtain ⟨b, hb, h⟩ := bind_ok h
  obtain rfl := vec_clone_ok hb
  rw [Result.ok.injEq] at h
  subst h
  exact ⟨ha, rfl⟩

theorem natural_ok {n : U128} {c : fraction.Ratio}
    (h : fraction.Ratio.Insts.SchoolLessonNumberZeroDivisor.natural n = .ok c) :
    valid c ∧ val c = n.val := by
  unfold fraction.Ratio.Insts.SchoolLessonNumberZeroDivisor.natural at h
  obtain ⟨one, ho, h⟩ := bind_ok h
  have eo := push_ok ho
  obtain ⟨top, ht, h⟩ := bind_ok h
  have et := whole_ok ht
  rw [Result.ok.injEq] at h
  subst h
  have v1 : value one.val = 1 := by
    rw [eo]
    simp [value]
  constructor
  · show value one.val ≠ 0
    rw [v1]
    decide
  · show sgn false * (value top.val : ℚ) / (value one.val : ℚ) = n.val
    rw [v1, et]
    simp [sgn]

/-- The sign of a fraction in use follows its top and its sign flag. -/
theorem sign_of {a : fraction.Ratio} (ha : valid a) :
    (value a.top.val = 0 → val a = 0) ∧
    (value a.top.val ≠ 0 → a.negative = true → val a < 0) ∧
    (value a.top.val ≠ 0 → a.negative = false → 0 < val a) := by
  have bottom : (0 : ℚ) < (value a.bottom.val : ℚ) := by exact_mod_cast Nat.pos_of_ne_zero ha
  refine ⟨fun z => by simp [val, z], fun nz neg => ?_, fun nz pos => ?_⟩
  · have top : (0 : ℚ) < (value a.top.val : ℚ) := by exact_mod_cast Nat.pos_of_ne_zero nz
    simp only [val, sgn, neg, ite_true]
    have : (0 : ℚ) < (value a.top.val : ℚ) / (value a.bottom.val : ℚ) := div_pos top bottom
    rw [neg_one_mul, neg_div]
    linarith
  · have top : (0 : ℚ) < (value a.top.val : ℚ) := by exact_mod_cast Nat.pos_of_ne_zero nz
    simp only [val, sgn, pos, Bool.false_eq_true, ite_false, one_mul]
    exact div_pos top bottom

theorem cmp_ok {a : fraction.Ratio} {o : Ordering} (ha : valid a)
    (h : fraction.Ratio.Insts.SchoolScalarZeroDivisor.cmp_zero a = .ok o) :
    o = if val a < 0 then .lt else if val a = 0 then .eq else .gt := by
  unfold fraction.Ratio.Insts.SchoolScalarZeroDivisor.cmp_zero at h
  simp only at h
  obtain ⟨z, hz, h⟩ := bind_ok h
  have ez := is_zero_ok hz
  simp only [deref_val] at ez
  obtain ⟨zero, neg, pos⟩ := sign_of ha
  cases z with
  | true =>
    replace h : (ok Ordering.eq : Result Ordering) = ok o := h
    rw [Result.ok.injEq] at h
    subst h
    simp [zero (ez.mp rfl)]
  | false =>
    have nz : value a.top.val ≠ 0 := fun e => by simpa using ez.mpr e
    cases hn : a.negative with
    | true =>
      rw [hn] at h
      replace h : (ok Ordering.lt : Result Ordering) = ok o := h
      rw [Result.ok.injEq] at h
      subst h
      simp [neg nz hn]
    | false =>
      rw [hn] at h
      replace h : (ok Ordering.gt : Result Ordering) = ok o := h
      rw [Result.ok.injEq] at h
      subst h
      have p := pos nz hn
      simp [not_lt.mpr p.le, p.ne']

theorem quotient_ok {a b : fraction.Ratio} {r : core.result.Result fraction.Ratio fraction.ZeroDivisor}
    (ha : valid a) (hb : valid b)
    (h : fraction.Ratio.Insts.SchoolScalarZeroDivisor.quotient a b = .ok r) :
    match (generalizing := false) r with
    | .Ok c => val b ≠ 0 ∧ valid c ∧ val c = val a / val b
    | .Err _ => val b = 0 := by
  unfold fraction.Ratio.Insts.SchoolScalarZeroDivisor.quotient at h
  simp only at h
  obtain ⟨z, hz, h⟩ := bind_ok h
  have ez := is_zero_ok hz
  simp only [deref_val] at ez
  obtain ⟨zero, neg, pos⟩ := sign_of hb
  cases z with
  | true =>
    replace h : (ok (core.result.Result.Err ()) : Result (core.result.Result fraction.Ratio Unit)) = ok r := h
    rw [Result.ok.injEq] at h
    subst h
    exact zero (ez.mp rfl)
  | false =>
    have nz : value b.top.val ≠ 0 := fun e => by simpa using ez.mpr e
    replace h : (do
        let v ← fraction.product a.top.deref b.bottom.deref
        let v1 ← fraction.product a.bottom.deref b.top.deref
        ok (core.result.Result.Ok
          ({ negative := (a.negative != b.negative), top := v, bottom := v1 } : fraction.Ratio)) :
        Result (core.result.Result fraction.Ratio Unit)) = ok r := h
    obtain ⟨top, ht, h⟩ := bind_ok h
    have et := product_ok ht
    obtain ⟨bottom, hbo, h⟩ := bind_ok h
    have eb := product_ok hbo
    rw [Result.ok.injEq] at h
    subst h
    simp only [deref_val] at et eb
    have bnz : val b ≠ 0 := by
      cases hn : b.negative with
      | true => exact (neg nz hn).ne
      | false => exact (pos nz hn).ne'
    have ha' : (value a.bottom.val : ℚ) ≠ 0 := by exact_mod_cast ha
    have hb' : (value b.bottom.val : ℚ) ≠ 0 := by exact_mod_cast hb
    have ht' : (value b.top.val : ℚ) ≠ 0 := by exact_mod_cast nz
    refine ⟨bnz, ?_, ?_⟩
    · show value bottom.val ≠ 0
      rw [eb]
      exact Nat.mul_ne_zero ha nz
    · show sgn (a.negative != b.negative) * (value top.val : ℚ) / (value bottom.val : ℚ) = val a / val b
      rw [et, eb, val, val]
      push_cast
      cases a.negative <;> cases b.negative <;> simp [sgn] <;> field_simp

theorem same_ok {a b : fraction.Ratio} {r : Bool} (ha : valid a) (hb : valid b)
    (h : fraction.Ratio.Insts.CoreCmpPartialEqRatio.eq a b = .ok r) : r = decide (val a = val b) := by
  unfold fraction.Ratio.Insts.CoreCmpPartialEqRatio.eq at h
  obtain ⟨a', ha', h⟩ := bind_ok h
  obtain ⟨va, ea⟩ := clone_ok ha ha'
  obtain ⟨b', hb', h⟩ := bind_ok h
  obtain ⟨vb, eb⟩ := clone_ok hb hb'
  obtain ⟨d, hd, h⟩ := bind_ok h
  obtain ⟨vd, ed⟩ := sub_ok va vb hd
  have ez := is_zero_ok h
  simp only [deref_val] at ez
  obtain ⟨zero, neg, pos⟩ := sign_of vd
  rw [ea, eb] at ed
  cases r with
  | true =>
    have z := zero (ez.mp rfl)
    rw [ed] at z
    simp [sub_eq_zero.mp z]
  | false =>
    have nz : value d.top.val ≠ 0 := fun e => by simpa using ez.mpr e
    have dnz : val d ≠ 0 := by
      cases hn : d.negative with
      | true => exact (neg nz hn).ne
      | false => exact (pos nz hn).ne'
    rw [ed] at dnz
    have : val a ≠ val b := fun e => dnz (sub_eq_zero.mpr e)
    simp [this]

/-- The kit's own fractions are exact: whatever one of the nine operations returns on fractions in use
is a fraction in use that means the exact result. -/
theorem sound : Sound number same valid val where
  sub := sub_ok
  add := add_ok
  mul := mul_ok
  neg := neg_ok
  clone := clone_ok
  natural := natural_ok
  cmp_zero := cmp_ok
  quotient := by
    intro a b r ha hb h
    have q := quotient_ok ha hb h
    cases r <;> exact q
  same := same_ok

/-- With the kit's own fractions, and no assumption about them: when the Rust elimination returns an
answer, a real number satisfies the written relation exactly when the answer says so. -/
theorem answer {op : Sign} {l r : Affine fraction.Ratio} {found : Solution fraction.Ratio}
    (hl : ValidAffine valid l) (hr : ValidAffine valid r)
    (h : op.eliminate number.ScalarInst l r = .ok (.Ok found)) (x : ℝ) :
    (sides val op l r).over.holds x ↔ Says val x found :=
  eliminate_any sound hl hr h x

/-- With the kit's own fractions, and no assumption about them: when the Rust step checker returns a
decision, it approves exactly when carrying the step out on the first line gives the second. -/
theorem step {l t : replay.Line fraction.Ratio} {a : replay.Action fraction.Ratio} {approved : Bool}
    (hl : ValidLine valid l) (ha : ValidAction valid a) (ht : ValidLine valid t)
    (h : replay.Line.checks number same l a t = .ok (.Ok approved)) :
    approved = decide (applyMove (rowOf val l) (moveOf val a) = some (rowOf val t)) :=
  checks_any sound hl ha ht h

#print axioms sound
#print axioms answer
#print axioms step
end TeacherKit.Fractions

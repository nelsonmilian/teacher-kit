import PowerChoice
import Mathlib.Topology.Instances.NNReal.Lemmas

namespace TeacherKit.Powers
open Aeneas.Std school.inverse

/-- The symbolic nth root is the inverse of the order isomorphism on
    nonnegative reals. Integer outputs are interpreted directly. -/
noncomputable def value (d : Degree) : Magnitude → ℝ
  | .Integer k => k.val
  | .Radical m => (NNReal.powOrderIso (degree d) (by cases d <;> decide)).symm m.val

theorem magnitude {d : Degree} {n : ℕ} {a : Magnitude} (out : Exact d n a) :
    0 ≤ value d a ∧ (value d a) ^ degree d = (n : ℝ) := by
  cases a with
  | Integer k =>
    change k.val ^ degree d = n at out
    simp [value,← out]
  | Radical m =>
    change m.val = n ∧ _ at out
    obtain ⟨rfl,_⟩ := out
    let f := NNReal.powOrderIso (degree d) (by cases d <;> decide)
    have h : (f.symm (m.val : NNReal)) ^ degree d = m.val := f.apply_symm_apply _
    refine ⟨(f.symm m.val).property,?_⟩
    change ((f.symm m.val : NNReal) : ℝ) ^ degree d = m.val
    rw [← NNReal.coe_pow,h, NNReal.coe_natCast]

def signed (negative : Bool) (v : ℝ) : ℝ := if negative then -v else v

noncomputable def contains (x : ℝ) : Roots → Prop
  | .Zero => x = 0
  | .Pair a => x = value .Square a ∨ x = -value .Square a
  | .One neg a => x = signed neg (value .Cube a)

def appropriate (d : Degree) (neg : Bool) (n : ℕ) (set : Roots) : Prop :=
  if n = 0 then set = .Zero else ∃ a, set = roots d neg a ∧ Exact d n a ∧ 0 < value d a

/-- No integer extraction or exactness of radicals is assumed about the
    Rust solver. It computes its own floor and branches on the exact power. -/
theorem real_solutions (d : Degree) (neg : Bool) (n : U32) (valid : d = .Square → neg = false) :
    ∃ set, d.solve neg n = .ok (some set) ∧ appropriate d neg n.val set ∧
      ∀ x : ℝ, x ^ degree d = signed neg n.val ↔ contains x set := by
  by_cases z : n.val = 0
  · have hn : n = 0#u32 := UScalar.eq_of_val_eq z
    refine ⟨.Zero,hn ▸ zero d neg,by simp [appropriate,z],?_⟩
    intro x
    cases d <;> simp [signed,contains,degree,z]
  have pos := Nat.pos_of_ne_zero z
  obtain ⟨a,ok,exactRoot⟩ := choose_exact d neg n pos valid
  obtain ⟨nonneg,raised⟩ := magnitude exactRoot
  have positive : 0 < value d a := by
    apply lt_of_le_of_ne nonneg
    intro eq
    rw [← eq,zero_pow (by cases d <;> decide)] at raised
    exact z (by exact_mod_cast raised.symm)
  refine ⟨_,ok,?_,?_⟩
  · rw [appropriate,ite_eq_right z]; exact ⟨a,rfl,exactRoot,positive⟩
  intro x
  cases d with
  | Square =>
    have h := valid rfl
    subst neg
    rw [← raised]
    exact sq_eq_sq_iff_eq_or_eq_neg
  | Cube =>
    have odd : Odd 3 := by decide
    have cube : signed neg n.val = signed neg (value .Cube a) ^ 3 := by
      change value .Cube a ^ 3 = _ at raised
      cases neg <;> simp [signed,odd.neg_pow,raised]
    rw [cube]
    exact odd.pow_inj

#print axioms magnitude
#print axioms real_solutions
end TeacherKit.Powers

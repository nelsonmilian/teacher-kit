/-
Exact size bounds for the rational formulas in MA.7.AR.2. The limits are on
components of reduced fractions. This says nothing about arbitrary spellings,
physical resource use, the parser or optional graph displays.
-/
import Init

namespace TeacherKit.Size

set_option exponentiation.threshold 512

def Small (m : Nat) (x : Rat) : Prop := x.num.natAbs ≤ m ∧ x.den ≤ m

variable {m n : Nat} {a b : Rat}

private theorem reduced {x : Int} {y : Nat} (ne : y ≠ 0)
    (hx : x.natAbs ≤ m) (hy : y ≤ m) : Small m (Rat.normalize x y ne) := by
  unfold Small
  rw [Rat.num_normalize, Rat.den_normalize]
  exact ⟨Nat.le_trans (Int.natAbs_ediv_le_natAbs _ _) hx, Nat.le_trans (Nat.div_le_self _ _) hy⟩

theorem Small.add (ha : Small m a) (hb : Small n b) :
    Small (m * n + n * m) (a + b) := by
  rw [Rat.add_def]
  apply reduced
  · apply Nat.le_trans (Int.natAbs_add_le _ _)
    simp only [Int.natAbs_mul, Int.natAbs_natCast]
    exact Nat.add_le_add (Nat.mul_le_mul ha.1 hb.2) (Nat.mul_le_mul hb.1 ha.2)
  · exact Nat.le_trans (Nat.mul_le_mul ha.2 hb.2) (Nat.le_add_right _ _)

theorem Small.sub (ha : Small m a) (hb : Small n b) :
    Small (m * n + n * m) (a - b) := by
  rw [Rat.sub_def]
  apply reduced
  · apply Nat.le_trans (Int.natAbs_sub_le _ _)
    simp only [Int.natAbs_mul, Int.natAbs_natCast]
    exact Nat.add_le_add (Nat.mul_le_mul ha.1 hb.2) (Nat.mul_le_mul hb.1 ha.2)
  · exact Nat.le_trans (Nat.mul_le_mul ha.2 hb.2) (Nat.le_add_right _ _)

theorem Small.mul (ha : Small m a) (hb : Small n b) : Small (m * n) (a * b) := by
  rw [Rat.mul_def]
  apply reduced
  · rw [Int.natAbs_mul]
    exact Nat.mul_le_mul ha.1 hb.1
  · exact Nat.mul_le_mul ha.2 hb.2

theorem Small.div (ha : Small m a) (hb : Small n b) (nz : b ≠ 0) :
    Small (m * n) (a / b) := by
  have z : b.num ≠ 0 := fun h => nz (Rat.num_eq_zero.mp h)
  rw [Rat.div_def]
  apply ha.mul
  simp only [Small, Rat.num_inv, Rat.den_inv, Int.natAbs_mul, Int.natAbs_sign,
    Int.natAbs_natCast, z, ↓reduceIte, Nat.one_mul]
  exact ⟨hb.2,hb.1⟩

def limit : Nat := 2^127 - 1

/-- Fits the 384-bit component guard. A reduced numerator and denominator
    also each fit within 115 decimal digits, including the largest outputs. -/
def Fits (x : Rat) : Prop :=
  x.num.natAbs < 2^384 ∧ x.den < 2^384 ∧ x.num.natAbs < 10^115 ∧ x.den < 10^115

private theorem fits (h : Small m a) (bound : m < 2^382) : Fits a := by
  have binary := Nat.lt_trans bound (show 2^382 < 2^384 by decide +kernel)
  have decimal := Nat.lt_trans bound (show 2^382 < 10^115 by decide +kernel)
  exact ⟨Nat.lt_of_le_of_lt h.1 binary, Nat.lt_of_le_of_lt h.2 binary,
    Nat.lt_of_le_of_lt h.1 decimal, Nat.lt_of_le_of_lt h.2 decimal⟩

theorem difference (hp : Small limit a) (hr : Small limit b) : Fits (a - b) :=
  fits (hp.sub hr) (by decide +kernel)

/-- All distinct one-step endpoints, including a zero shift. A zero
    multiplier or divisor has separate all/empty or undefined semantics. -/
theorem one_step {p r : Rat} (hp : Small limit p) (hr : Small limit r) :
    Fits (r - p) ∧ Fits (r + p) ∧ Fits (p - r) ∧
      (p ≠ 0 → Fits (r * p) ∧ Fits (r / p)) :=
  ⟨difference hr hp, fits (hr.add hp) (by decide +kernel), difference hp hr,
    fun nz => ⟨fits (hr.mul hp) (by decide +kernel), fits (hr.div hp nz) (by decide +kernel)⟩⟩

/-- The four equation endpoints, the grouped coefficient and the intermediate
    values from undoing either a shift or a scale first. -/
theorem two_step {p q r : Rat} (hp : Small limit p) (hq : Small limit q)
    (hr : Small limit r) (nz : p ≠ 0) :
    Fits (p * q) ∧ Fits (r - q) ∧ Fits (r + q) ∧ Fits (r / p) ∧
    Fits ((r - q) / p) ∧ Fits ((r + q) / p) ∧ Fits (r / p - q) ∧ Fits (r / p + q) := by
  have u := hr.div hp nz
  exact ⟨fits (hp.mul hq) (by decide +kernel), difference hr hq,
    fits (hr.add hq) (by decide +kernel), fits u (by decide +kernel),
    fits ((hr.sub hq).div hp nz) (by decide +kernel),
    fits ((hr.add hq).div hp nz) (by decide +kernel),
    fits (u.sub hq) (by decide +kernel), fits (u.add hq) (by decide +kernel)⟩

/-- The next larger parameter box already admits an answer that exceeds
    the Rust guard. Same construction as the shipped Wasm regression. -/
theorem counterexample_128 :
    ∃ p q r : Rat, Small (2^128-1) p ∧ Small (2^128-1) q ∧
      Small (2^128-1) r ∧ p ≠ 0 ∧ 2^384 ≤ ((r + q) / p).num.natAbs := by
  let m : Rat := 2^128 - 1
  let y := m - 1
  let z := m - 2
  refine ⟨1 / m, z / y, y / z, ?_⟩
  unfold Small
  decide +kernel +revert

#print axioms counterexample_128
#print axioms difference
#print axioms one_step
#print axioms two_step
end TeacherKit.Size

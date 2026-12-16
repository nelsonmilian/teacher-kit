import PowerFloor

namespace TeacherKit.Powers
open Aeneas Aeneas.Std school.inverse

/-- When an integer root exists, the engine must actually return it. Otherwise
    it must retain exactly the assigned radicand for the symbolic root. -/
def Exact (d : Degree) (n : ℕ) : Magnitude → Prop
  | .Integer k => k.val ^ degree d = n
  | .Radical m => m.val = n ∧ ∀ k : ℕ, k ^ degree d ≠ n

theorem no_integer {d : Degree} {n k : ℕ} (lo : k ^ degree d < n)
    (hi : n < (k+1) ^ degree d) (j : ℕ) : j ^ degree d ≠ n := by
  rcases Nat.lt_or_ge k j with h|h
  · exact (hi.trans_le (Nat.pow_le_pow_left (Nat.succ_le_of_lt h) (degree d))).ne'
  · exact ((Nat.pow_le_pow_left h _).trans_lt lo).ne

def choose (p n k : U64) : Magnitude := if p = n then .Integer k else .Radical n

theorem result (d : Degree) (n : U64) (h : n.val ≤ 4294967295) :
    ∃ k p, d.floor n = .ok k ∧ d.power k = .ok p ∧ Exact d n.val (choose p n k) := by
  obtain ⟨k, hk, lo, hi⟩ := floor_exact d n h
  have cap := root_bound lo h
  obtain ⟨p,hp,vp⟩ := power d k (by omega)
  refine ⟨k,p,hk,hp,?_⟩
  unfold choose
  split
  · rename_i eq; exact vp.symm.trans (congrArg UScalar.val eq)
  · rename_i ne
    rw [UScalar.eq_equiv,vp] at ne
    exact ⟨rfl,no_integer (Nat.lt_of_le_of_ne lo ne) hi⟩

def roots : Degree → Bool → Magnitude → Roots
  | .Square,_ => .Pair
  | .Cube,negative => .One negative

theorem zero (d : Degree) (negative : Bool) : d.solve negative 0#u32 = .ok (some .Zero) := by
  simp [Degree.solve]

theorem invalid (n : U32) (pos : 0 < n.val) : Degree.Square.solve true n = .ok none := by
  have nz : n ≠ 0#u32 := by intro h; exact (Nat.ne_of_gt pos) (congrArg UScalar.val h)
  simp [Degree.solve,nz]

theorem choose_exact (d : Degree) (negative : Bool) (m : U32) (pos : 0 < m.val)
    (valid : d = .Square → negative = false) :
    ∃ a, d.solve negative m = .ok (some (roots d negative a)) ∧ Exact d m.val a := by
  let n := UScalar.cast .U64 m
  have vn : n.val = m.val := U32.cast_U64_val_eq _
  have small : n.val ≤ 4294967295 := by
    rw [vn]; have h : m.val < 4294967296 := m.hBounds; omega
  have nz : m ≠ 0#u32 := by intro h; exact (Nat.ne_of_gt pos) (congrArg UScalar.val h)
  obtain ⟨k,p,hk,hp,h⟩ := result d n small
  refine ⟨choose p n k,?_,vn ▸ h⟩
  dsimp [n] at hk ⊢
  cases d <;> cases negative <;> simp_all [Degree.solve,roots,choose,lift] <;> split <;> simp

#print axioms result
#print axioms zero
#print axioms invalid
#print axioms choose_exact
end TeacherKit.Powers

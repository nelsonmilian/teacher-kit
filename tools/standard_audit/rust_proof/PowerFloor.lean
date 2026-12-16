import School
namespace TeacherKit.Powers
open Aeneas Aeneas.Std school.inverse

def degree : Degree → ℕ
  | .Square => 2
  | .Cube => 3

theorem checked (n : ℕ) (le : n ≤ 18446744073709551615) :
    ∃ k : U64, UScalar.tryMk .U64 n = .ok k ∧ k.val = n := by
  have h : UScalar.check_bounds .U64 n := by scalar_tac
  simp only [UScalar.tryMk, UScalar.tryMkOpt, dite_eq_left h, Result.ofOption]
  exact ⟨_, rfl, by simp⟩

theorem mul (a b : U64) (h : a.val * b.val ≤ 18446744073709551615) :
    ∃ k, a * b = Result.ok k ∧ k.val = a.val * b.val := checked _ h

theorem power (d : Degree) (x : U64) (small : x.val ≤ 131072) :
    ∃ k, d.power x = .ok k ∧ k.val = x.val ^ degree d := by
  have cap := Nat.mul_le_mul small small
  obtain ⟨v, hv, vv⟩ := mul x x (by omega)
  cases d with
  | Square => exact ⟨v,hv,by rw [vv,degree,pow_two]⟩
  | Cube =>
    rw [← vv] at cap
    have cap' := Nat.mul_le_mul cap small
    obtain ⟨k,hk,vk⟩ := mul v x (by omega)
    refine ⟨k,?_,by rw [vk,vv,degree]; ring⟩
    simp [Degree.power,hv,hk]

theorem root_bound {d : Degree} {k n : ℕ} (le : k ^ degree d ≤ n)
    (small : n ≤ 4294967295) : k ≤ 65535 := by
  by_contra! h
  have big := Nat.pow_le_pow_left (show 65536 ≤ k by omega) (degree d)
  have impossible := (big.trans le).trans small
  cases d <;> revert impossible <;> decide

/-- The translated recursion always succeeds, and returns the unique floor
    of the nonnegative d-th root. Each call is on a smaller unsigned integer. -/
theorem floor_exact (d : Degree) (n : U64) (small : n.val ≤ 4294967295) :
    ∃ k, d.floor n = .ok k ∧ k.val ^ degree d ≤ n.val ∧ n.val < (k.val+1) ^ degree d := by
  induction n using WellFounded.induction (measure (fun n : U64 => n.val)).wf with
  | h n ih =>
    rw [Degree.floor.eq_def]
    by_cases z : n = 0#u64
    · subst n
      exact ⟨0#u64,by simp,by cases d <;> decide,by cases d <;> decide⟩
    rw [ite_eq_right z]
    have pos : 0 < n.val := by rw [UScalar.eq_equiv] at z; exact Nat.pos_of_ne_zero z
    obtain ⟨m,hm,vm⟩ := power d 2#u64 (by decide)
    change m.val = 2 ^ degree d at vm
    have big : 1 < m.val := by rw [vm]; cases d <;> decide
    obtain ⟨q,hq,vq⟩ := UScalar.div_spec n (y:=m) (by omega)
    have lt : q.val < n.val := by rw [vq]; exact Nat.div_lt_self pos big
    obtain ⟨k,hk,lo,hi⟩ := ih q lt (by omega)
    have cap := root_bound lo (by omega)
    rw [vq, Nat.le_div_iff_mul_le (by omega),vm,← Nat.mul_pow] at lo
    rw [vq, Nat.div_lt_iff_lt_mul (by omega),vm,← Nat.mul_pow] at hi
    obtain ⟨a,ha,va⟩ := mul 2#u64 k (by change 2*k.val ≤ _; omega)
    change a.val = 2*k.val at va
    obtain ⟨b,hb,vb⟩ := checked (a.val+1) (by omega)
    change a + 1#u64 = Result.ok b at hb
    obtain ⟨v,hv,vv⟩ := power d b (by omega)
    rw [show k.val*2 = a.val by omega] at lo
    rw [show (k.val+1)*2 = b.val+1 by omega] at hi
    by_cases ok : v ≤ n
    · refine ⟨b,?_,?_,hi⟩
      · rw [UScalar.le_equiv] at ok; simp [hm,hq,hk,ha,hb,hv,ok]
      · rw [UScalar.le_equiv,vv] at ok; exact ok
    · refine ⟨a,?_,lo,?_⟩
      · rw [UScalar.le_equiv] at ok; simp [hm,hq,hk,ha,hb,hv,ok]
      · rw [UScalar.le_equiv,vv,vb] at ok; exact Nat.lt_of_not_ge ok

#print axioms power
#print axioms floor_exact
end TeacherKit.Powers

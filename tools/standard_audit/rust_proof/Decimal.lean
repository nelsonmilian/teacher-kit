import Bytes
namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

def value : List Digit → Nat → Nat
  | [], n => n
  | d :: ds, n => value ds (n * 10 + d.val)

theorem prefix_le (ds : List Digit) (a : Nat) : a ≤ value ds a := by
  induction ds generalizing a with
  | nil => exact Nat.le_refl _
  | cons d ds ih =>
    apply Nat.le_trans _ (ih _)
    omega

def front : Bytes → U8
  | [] => 0#u8
  | c :: _ => c

theorem peek {s : Buffer} {t : Bytes} (h : s.val = t) : head s = .ok (front t) := by
  cases t with
  | nil => simp [head,front,h]
  | cons c cs => exact first h

def delimiter (t : Bytes) : Prop := (front t).val < 48 ∨ 57 < (front t).val

instance (t : Bytes) : Decidable (delimiter t) := by unfold delimiter; infer_instance

/-- Each prefix fits u128. Only the final natural is assumed to fit 127 bits. -/
theorem digits_ok (ds : List Digit) (t : Bytes) (s : Buffer) (a : U128)
    (last : delimiter t) (input : s.val = ds.map ascii ++ t)
    (small : value ds a.val ≤ 2^127 - 1) :
    ∃ (n : U128) (rem : Buffer), digits s a = .ok (.Ok (n,rem)) ∧
      n.val = value ds a.val ∧ rem.val = t := by
  induction ds generalizing s a with
  | nil =>
    have h : s.val = t := input
    refine ⟨a, s, ?_, rfl, h⟩
    rw [digits.eq_def]
    rcases last with o|o <;> simp [peek h, o]
  | cons d ds ih =>
    have h : s.val = ascii d :: (ds.map ascii ++ t) := input
    have bound : a.val * 10 + d.val ≤ 2^127 - 1 := (prefix_le ds _).trans small
    obtain ⟨m, hm, vm⟩ := mul_ten a (by omega)
    let b := U8.ofNat d.val (by change _ ≤ 255; omega)
    have vb : b.val = d.val := by simp [b]
    obtain ⟨v, hv, vv⟩ := add_digit m b (by omega)
    have va : v.val = a.val * 10 + d.val := by omega
    obtain ⟨n, rem, ok, val, endAt⟩ := ih (s.drop 1#usize) v (dropped h) (by rw [va]; exact small)
    refine ⟨n, rem, ?_, by rw [val,va]; rfl, endAt⟩
    rw [digits.eq_def]
    have diff : ascii d - 48#u8 = Result.ok b := difference d
    have hi : ¬57 < 48 + d.val := by omega
    have vl : ¬170141183460469231731687303715884105727 < v.val := by omega
    simp [first h, hi, hm, lift, diff, hv, limit, vl, rest h, ok]

/-- Big-endian nonempty decimal representation without leading zeros. -/
def decimal (n : Nat) : List Digit :=
  if h : n < 10 then [⟨n, h⟩]
  else decimal (n/10) ++ [⟨n%10, Nat.mod_lt n (by decide)⟩]
termination_by n
decreasing_by omega

theorem value_append (ds es : List Digit) (n : Nat) :
    value (ds ++ es) n = value es (value ds n) := by
  induction ds generalizing n with
  | nil => rfl
  | cons d ds ih => exact ih _

theorem decimal_exact (n : Nat) : value (decimal n) 0 = n := by
  induction n using Nat.strong_induction_on with
  | ind n ih =>
    rw [decimal]
    split
    · simp [value]
    · rw [value_append, ih _ (by omega)]
      simp [value]
      omega

theorem decimal_length (n k : Nat) (h : n < 10^k) (pos : 0 < k) :
    (decimal n).length ≤ k := by
  induction k generalizing n with
  | zero => omega
  | succ k ih =>
    rw [decimal]
    split
    · simp
    · rw [Nat.pow_succ] at h
      have nz : 0 < k := by
        by_contra! e
        have : k = 0 := by omega
        subst k
        simp at h
        omega
      have small := ih (n / 10) (by omega) nz
      simpa using small

theorem leading {n : Nat} (pos : 0 < n) :
    ∃ d ds, decimal n = d :: ds ∧ 0 < d.val := by
  induction n using Nat.strong_induction_on with
  | ind n ih =>
    rw [decimal]
    split
    · exact ⟨_, [], rfl, pos⟩
    · obtain ⟨d, ds, hd, hp⟩ := ih (n / 10) (by omega) (by omega)
      rw [hd, List.cons_append]
      exact ⟨d, _, rfl, hp⟩

#print axioms digits_ok
#print axioms decimal_exact
end TeacherKit.Wire

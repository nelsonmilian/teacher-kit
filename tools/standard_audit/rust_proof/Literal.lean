import Decimal
import Bounds

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

def decimalText (n : Nat) : Bytes := (decimal n).map ascii

theorem starts_digit (n : Nat) : ∃ d t, decimalText n = ascii d :: t := by
  by_cases z : n = 0
  · subst n; unfold decimalText; rw [decimal]; exact ⟨⟨0, by decide⟩, [], rfl⟩
  · obtain ⟨d, ds, h, _⟩ := leading (show 0 < n by omega)
    unfold decimalText
    rw [h]
    exact ⟨d, _, rfl⟩

def part (n : Nat) (h : n ≤ Size.limit) : U128 :=
  U128.ofNat n (by unfold Size.limit at h; change n ≤ 2^128-1; omega)

@[simp] theorem part_val (n : Nat) (h : n ≤ Size.limit) : (part n h).val = n := by simp [part]

theorem unsigned_ok {n : Nat} (hn : n ≤ Size.limit) {t : Bytes} {s : Buffer}
    (last : delimiter t) (input : s.val = decimalText n ++ t) :
    ∃ rem : Buffer, unsigned s = .ok (.Ok (part n hn,rem)) ∧ rem.val = t := by
  by_cases z : n = 0
  · subst n
    have h : s.val = 48#u8 :: t := by
      unfold decimalText at input; rw [decimal] at input; exact input
    have zero : part 0 hn = 0#u128 := by apply UScalar.eq_of_val_eq; simp
    exact ⟨s.drop 1#usize, by simp [unsigned, first h, rest h, zero]; rfl, dropped h⟩
  · obtain ⟨v, rem, parse, val, tailv⟩ :=
      digits_ok (decimal n) t s 0#u128 last input (by simpa [decimal_exact, Size.limit] using hn)
    have hv : v = part n hn := by apply UScalar.eq_of_val_eq; simpa [decimal_exact] using val
    subst v
    obtain ⟨d, ds, hd, pos⟩ := leading (show 0 < n by omega)
    have h : s.val = ascii d :: (ds.map ascii ++ t) := by
      unfold decimalText at input
      rw [hd] at input
      exact input
    have low : 49 ≤ 48 + d.val := by omega
    have high : 48 + d.val ≤ 57 := by omega
    refine ⟨rem, ?_, tailv⟩
    simp [unsigned, first h, low, high, parse]
    split
    · rename_i q
      have eq := congrArg UScalar.val q
      rw [ascii_value] at eq
      change 48 + d.val = 48 at eq
      omega
    · rfl

abbrev Small (q : Rat) := Size.Small Size.limit q

def fields (q : Rat) (h : Small q) : Literal :=
  ⟨decide (q.num < 0), part q.num.natAbs h.1, part q.den h.2⟩

def fraction (q : Rat) : Bytes :=
  decimalText q.num.natAbs ++ 47#u8 :: decimalText q.den ++ [41#u8]

def body (q : Rat) : Bytes :=
  if q.num < 0 then 45#u8 :: fraction q else fraction q

def number (q : Rat) : Bytes := 40#u8 :: body q

theorem digits_start (q : Rat) (t : Bytes) :
    ∃ (d : Digit) (xs : Bytes), fraction q ++ t = ascii d :: xs := by
  obtain ⟨d, xs, h⟩ := starts_digit q.num.natAbs
  unfold fraction
  rw [h, List.cons_append, List.cons_append, List.cons_append]
  exact ⟨d, _, rfl⟩

theorem signed (q : Rat) (t : Bytes) (s : Buffer) (input : s.val = body q ++ t) :
    ∃ (c : U8) (rem : Buffer), head s = .ok c ∧
     (if c = 45#u8 then tail s else Result.ok s) = .ok rem ∧
     rem.val = fraction q ++ t ∧ decide (c = 45#u8) = decide (q.num < 0) ∧
     45 ≤ c.val ∧ c.val ≤ 57 := by
  unfold body at input
  split at input
  · next neg =>
    have h : s.val = 45#u8 :: (fraction q ++ t) := input
    exact ⟨45#u8, s.drop 1#usize, first h, by simp [rest h], dropped h, by simp [neg], by decide, by decide⟩
  · next pos =>
    obtain ⟨d, xs, h⟩ := digits_start q t
    have neq : ascii d ≠ 45#u8 := by
      intro e
      have v := congrArg UScalar.val e
      simp at v
      omega
    exact ⟨ascii d, s, first (input.trans h), by simp [neq], input, by simp [neq, pos],
      by rw [ascii_value]; omega, by rw [ascii_value]; omega⟩

theorem literal_ok {q : Rat} (h : Small q) {t : Bytes} {s : Buffer}
    (input : s.val = body q ++ t) :
    ∃ rem : Buffer, literal s = .ok (.Ok (fields q h, rem)) ∧ rem.val = t := by
  obtain ⟨c,s₁,hc,ht,h₁,hs,_,_⟩ := signed q t s input
  have num : s₁.val = decimalText q.num.natAbs ++ 47#u8 :: (decimalText q.den ++ 41#u8 :: t) := by
    simp [h₁, fraction]
  obtain ⟨s₂,h₂,v₂⟩ := unsigned_ok h.1 (Or.inl (by change 47 < 48; decide)) num
  obtain ⟨s₃,h₃,v₃⟩ := unsigned_ok h.2 (Or.inl (by change 41 < 48; decide)) (dropped v₂)
  have nz : part q.den h.2 ≠ 0#u128 := by
    intro e
    have v := congrArg UScalar.val e
    simp at v
  refine ⟨s₃.drop 1#usize, ?_, dropped v₃⟩
  simp [literal, hc, ht, h₂, eaten v₂, h₃, eaten v₃, hs, nz, fields,
    core.result.Result.Insts.CoreOpsTry.branch]

theorem number_length {q : Rat} (h : Small q) : (number q).length ≤ 82 := by
  have hn := decimal_length q.num.natAbs 39 (Nat.lt_of_le_of_lt h.1 (by decide +kernel)) (by decide)
  have hd := decimal_length q.den 39 (Nat.lt_of_le_of_lt h.2 (by decide +kernel)) (by decide)
  unfold number body
  split <;> simp [fraction, decimalText] <;> omega

#print axioms unsigned_ok
#print axioms literal_ok
#print axioms number_length
end TeacherKit.Wire

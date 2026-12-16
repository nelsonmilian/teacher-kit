import School

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school school.canonical school.decimal

abbrev Buffer := Slice U8
abbrev Bytes := List U8

theorem first {s : Buffer} {c : U8} {t : Bytes} (h : s.val = c :: t) : head s = .ok c := by
  simp [head, Slice.index_usize, h]

theorem rest {s : Buffer} {c : U8} {t : Bytes} (h : s.val = c :: t) :
    tail s = .ok (s.drop 1#usize) := by
  simp [tail, core.slice.index.Slice.index,
    core.slice.index.SliceIndexRangeFromUsizeSlice.index, h]

theorem dropped {s : Buffer} {c : U8} {t : Bytes} (h : s.val = c :: t) :
    (s.drop 1#usize).val = t := by simp [h]

theorem eaten {s : Buffer} {c : U8} {t : Bytes} (h : s.val = c :: t) :
    eat s c = .ok (.Ok (s.drop 1#usize)) := by
  simp [eat, first h, rest h]

theorem limit : MAX_PART = .ok 170141183460469231731687303715884105727#u128 := by
  have shift : 1#u128 <<< 127#i32 = Result.ok 170141183460469231731687303715884105728#u128 := by rfl
  simp [MAX_PART, shift]
  rfl

abbrev Digit := Fin 10

def ascii (d : Digit) : U8 := U8.ofNat (48+d.val) (by change _ ≤ 255; omega)

@[simp] theorem ascii_value (d : Digit) : (ascii d).val = 48+d.val := by simp [ascii]

theorem difference (d : Digit) :
    ascii d - 48#u8 = Result.ok (U8.ofNat d.val (by change _ ≤ 255; omega)) := by
  change UScalar.sub .. = _
  simp only [UScalar.sub, ascii_value, show (48#u8).val = 48 from rfl, Nat.add_sub_cancel_left]
  rw [ite_eq_right (by omega)]
  apply congrArg Result.ok
  apply UScalar.eq_of_val_eq
  change d.val % 256 = d.val
  exact Nat.mod_eq_of_lt (by omega)

theorem mul_ten (acc : U128) (h : acc.val * 10 ≤ 2^127-1) :
    ∃ v, acc.checked_mul 10#u128 = some v ∧ v.val = acc.val * 10 := by
  have spec := U128.checked_mul_bv_spec acc 10#u128
  cases hc : acc.checked_mul 10#u128 with
  | none =>
    rw [hc] at spec
    simp [U128.max, U128.numBits] at spec
    omega
  | some v =>
    rw [hc] at spec
    exact ⟨v, rfl, spec.2.1⟩

theorem add_digit (acc : U128) (d : U8) (h : acc.val + d.val ≤ 2^127-1) :
    ∃ v, acc.checked_add (UScalar.cast .U128 d) = some v ∧ v.val = acc.val + d.val := by
  have spec := U128.checked_add_bv_spec acc (UScalar.cast .U128 d)
  cases hc : acc.checked_add (UScalar.cast .U128 d) with
  | none =>
    rw [hc] at spec
    simp [U128.max, U128.numBits] at spec
    omega
  | some v =>
    rw [hc] at spec
    exact ⟨v, rfl, by rw [spec.2.1, U8.cast_U128_val_eq]⟩

#print axioms first
#print axioms rest
#print axioms eaten
#print axioms mul_ten
#print axioms add_digit
end TeacherKit.Wire

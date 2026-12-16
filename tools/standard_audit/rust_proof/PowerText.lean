import Literal
import PowerReal

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

def Letter (v : U8) : Prop := 65 ≤ v.val ∧ v.val ≤ 90 ∨ 97 ≤ v.val ∧ v.val ≤ 122

theorem letter_true {v : U8} (hv : Letter v) : letter v = .ok true := by
  unfold Letter at hv
  simp [letter]
  split_ifs <;> first | rfl | omega | simp; omega

def powerText (v : U8) (d : Degree) : Bytes :=
  [v,94#u8,match d with | .Square => 50#u8 | .Cube => 51#u8]

theorem power_ok {v : U8} (hv : Letter v) (d : Degree) {s : Buffer} {t : Bytes}
    (h : s.val = powerText v d ++ t) :
    ∃ rem, inverse.power s = .ok (.Ok ((v,d), rem)) ∧ rem.val = t := by
  let c : U8 := match d with | .Square => 50#u8 | .Cube => 51#u8
  have h1 : s.val = v :: 94#u8 :: c :: t := by cases d <;> exact h
  have h2 := dropped h1
  have h3 := dropped h2
  refine ⟨_,?_,dropped h3⟩
  simp [inverse.power,first h1,letter_true hv,rest h1,eaten h2,first h3,rest h3,
    core.result.Result.Insts.CoreOpsTry.branch]
  cases d <;> rfl

def target (neg : Bool) (n : U32) : Bytes :=
  if neg then 45#u8 :: decimalText n.val else decimalText n.val

theorem integer_start (neg : Bool) (n : U32) {s : Buffer} {t : Bytes}
    (h : s.val = target neg n ++ t) :
    ∃ c : U8, ∃ xs : Buffer, head s = .ok c ∧ letter c = .ok false ∧
      (if c = 45#u8 then tail s else Result.ok s) = .ok xs ∧
      xs.val = decimalText n.val ++ t ∧ decide (c = 45#u8) = neg := by
  cases neg with
  | true =>
    have h1 : s.val = 45#u8 :: (decimalText n.val ++ t) := h
    exact ⟨45#u8,_, first h1, rfl, by simp [rest h1], dropped h1,rfl⟩
  | false =>
    obtain ⟨d,ds,start⟩ := starts_digit n.val
    have h1 : s.val = decimalText n.val ++ t := h
    rw [start,List.cons_append] at h1
    have ne : ascii d ≠ 45#u8 := by
      intro e
      have val := congrArg UScalar.val e
      simp at val
      omega
    have small : letter (ascii d) = .ok false := by
      simp [letter]
      split_ifs <;> first | rfl | omega
    exact ⟨_,s,first h1,small,by simp [ne],h,by simp [ne]⟩

theorem integer_ok (neg : Bool) (n : U32) {s : Buffer} {t : Bytes} (last : delimiter t)
    (h : s.val = target neg n ++ t) :
    ∃ rem, inverse.integer s = .ok (.Ok ((neg,n),rem)) ∧ rem.val = t := by
  obtain ⟨c,x,hc,_,hx,vx,sign⟩ := integer_start neg n h
  have cap : n.val < 4294967296 := n.hBounds
  have fits : n.val ≤ Size.limit := by unfold Size.limit; omega
  obtain ⟨rem,ok,vr⟩ := unsigned_ok fits last vx
  have back : UScalar.cast .U32 (part n.val fits) = n := by
    apply UScalar.eq_of_val_eq
    simp only [UScalar.cast, UScalar.val, BitVec.truncate_eq_setWidth, BitVec.toNat_setWidth]
    change (part n.val fits).val % 4294967296 = n.val
    rw [part_val, Nat.mod_eq_of_lt cap]
  have fits32 : ¬ U32.rMax < n.val := by change ¬4294967295 < n.val; omega
  refine ⟨rem,?_,vr⟩
  simp [inverse.integer, hc, hx, ok, lift, core.result.Result.Insts.CoreOpsTry.branch,
    back, sign, fits32]

#print axioms letter_true
#print axioms power_ok
#print axioms integer_ok
end TeacherKit.Powers

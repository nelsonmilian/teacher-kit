import Surface
namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

/-- Signed decimal digits, omitting the denominator exactly for integers. -/
def suffix (q : ℚ) : Bytes :=
  if q.den = 1 then [] else 47#u8 :: decimalText q.den

def raw (q : ℚ) : Bytes := decimalText q.num.natAbs ++ suffix q

def numeral (q : ℚ) : Bytes :=
  if q.num < 0 then 45#u8 :: raw q else raw q

theorem raw_start (q : ℚ) (t : Bytes) : ∃ d ds, raw q ++ t = ascii d :: ds := by
  obtain ⟨d, ds, first⟩ := starts_digit q.num.natAbs
  unfold raw
  rw [first,List.cons_append,List.cons_append]
  exact ⟨d,_,rfl⟩

theorem lead (q : ℚ) : ∃ c cs, numeral q = c :: cs ∧ 45 ≤ c.val ∧ c.val ≤ 57 := by
  unfold numeral
  split
  · exact ⟨_,_,rfl,by decide,by decide⟩
  · obtain ⟨d, ds, h⟩ := raw_start q []
    exact ⟨_,_,by simpa using h, by simp; omega, by simp; omega⟩

theorem numeral_length {q : ℚ} (h : Small q) : (numeral q).length ≤ 80 := by
  have hn := decimal_length q.num.natAbs 39 (Nat.lt_of_le_of_lt h.1 (by decide +kernel)) (by decide)
  have hd := decimal_length q.den 39 (Nat.lt_of_le_of_lt h.2 (by decide +kernel)) (by decide)
  unfold numeral raw suffix
  split_ifs <;> simp [decimalText] <;> omega

theorem sign_prefix {q : ℚ} {t : Bytes} {s : Buffer} (input : s.val = numeral q ++ t) :
    ∃ (c : U8) (xs : Buffer), head s = .ok c ∧
      (if c = 45#u8 then tail s else Result.ok s) = .ok xs ∧
      xs.val = raw q ++ t ∧ decide (c = 45#u8) = decide (q.num < 0) := by
  unfold numeral at input
  split at input
  · next neg =>
    have h : s.val = 45#u8 :: (raw q ++ t) := input
    exact ⟨45#u8, _, first h, by simp [rest h], dropped h, by simp [neg]⟩
  · next pos =>
    obtain ⟨d, ds, h⟩ := raw_start q t
    have ne : ascii d ≠ 45#u8 := by
      intro e
      have v := congrArg UScalar.val e
      simp at v
      omega
    exact ⟨ascii d,s,first (input.trans h),by simp [ne],input,by simp [ne,pos]⟩

theorem scalar_ok {q : ℚ} (h : Small q) (allow : Bool) (valid : q.den ≠ 1 → allow = true)
    {t : Bytes} {s : Buffer} (last : delimiter t) (ns : front t ≠ 47#u8)
    (input : s.val = numeral q ++ t) :
    ∃ rem : Buffer, scalar s allow = .ok (.Ok (fields q h,rem)) ∧ rem.val = t := by
  obtain ⟨c,x,hc,ht,vx,sign⟩ := sign_prefix input
  by_cases unit : q.den = 1
  · have e : x.val = decimalText q.num.natAbs ++ t := by simp [vx,raw,suffix,unit]
    obtain ⟨r,h₁,v₁⟩ := unsigned_ok h.1 last e
    have one : part q.den h.2 = 1#u128 := by apply UScalar.eq_of_val_eq; simp [unit]
    refine ⟨r,?_,v₁⟩
    cases allow <;> simp [scalar, hc, ht, h₁, peek v₁, ns, fields, one, sign,
      core.result.Result.Insts.CoreOpsTry.branch]
  · have e : x.val = decimalText q.num.natAbs ++ 47#u8 :: (decimalText q.den ++ t) := by
      simp [vx,raw,suffix,unit]
    obtain ⟨m,h₁,v₁⟩ := unsigned_ok h.1 (Or.inl (by change 47 < 48;decide)) e
    obtain ⟨r,h₂,v₂⟩ := unsigned_ok h.2 last (dropped v₁)
    have nz : part q.den h.2 ≠ 0#u128 := by
      intro eq; have u := congrArg UScalar.val eq; simp at u
    refine ⟨r,?_,v₂⟩
    simp [scalar, hc, ht, h₁, valid unit, first v₁, rest v₁, h₂, fields, nz, sign,
      core.result.Result.Insts.CoreOpsTry.branch]

#print axioms numeral_length
#print axioms scalar_ok
end TeacherKit.Wire

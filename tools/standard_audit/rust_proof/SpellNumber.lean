import ReadNumbers

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

theorem Valid.length {n : Literal} (h : Valid n) :
    (whole n).length ≤ 40 ∧ (fraction n).length ≤ 80 := by
  have hn := decimal_length n.numerator.val 39 (Nat.lt_of_le_of_lt h.1 (by decide +kernel)) (by decide)
  have hd := decimal_length n.denominator.val 39 (Nat.lt_of_le_of_lt h.2.1 (by decide +kernel)) (by decide)
  unfold fraction whole
  split <;> simp [decimalText] <;> omega

theorem Bare.length (h : Bare allow n b) : b.length ≤ 80 := by
  rcases h with ⟨v,⟨_,rfl⟩|⟨_,rfl⟩⟩
  · exact v.length.1.trans (by decide)
  · exact v.length.2

theorem initial (n : Literal) : ∃ c cs, whole n = c :: cs ∧ 45 ≤ c.val ∧ c.val ≤ 57 := by
  obtain ⟨d,ds,h⟩ := starts_digit n.numerator.val
  unfold whole
  split
  · exact ⟨_,_,rfl,by decide,by decide⟩
  · exact ⟨_,_,h,by simp; omega,by simp; omega⟩

theorem Bare.lead (h : Bare allow n b) : ∃ c cs, b = c :: cs ∧ 45 ≤ c.val ∧ c.val ≤ 57 := by
  obtain ⟨c,cs,eq,lo,hi⟩ := initial n
  rcases h.2 with ⟨_,rfl⟩|⟨_,rfl⟩
  · exact ⟨_,_,eq,lo,hi⟩
  · exact ⟨_,_,by unfold fraction; rw [eq]; rfl,lo,hi⟩

theorem signed_prefix {n : Literal} {s : Buffer} {t : Bytes} (h : s.val = whole n ++ t) :
    ∃ (c : U8) (u : Buffer), head s = .ok c ∧
      (if c = 45#u8 then tail s else Result.ok s) = .ok u ∧
      u.val = decimalText n.numerator.val ++ t ∧ decide (c = 45#u8) = n.negative := by
  unfold whole at h
  split at h
  · next neg =>
    have v : s.val = 45#u8 :: (decimalText n.numerator.val ++ t) := h
    exact ⟨45#u8,_,first v,by simp [rest v],dropped v,by simp [neg]⟩
  · next pos =>
    obtain ⟨d,ds,eq⟩ := starts_digit n.numerator.val
    have v : s.val = ascii d :: (ds ++ t) := by rw [h,eq]; rfl
    have ne : ascii d ≠ 45#u8 := by
      intro e; have q := congrArg UScalar.val e; simp at q; omega
    exact ⟨_,s,first v,by simp [ne],h,by simp [ne,pos]⟩

theorem read_part {n : U128} (hn : n.val ≤ Size.limit) {s : Buffer} {t : Bytes}
    (last : delimiter t) (h : s.val = decimalText n.val ++ t) :
    ∃ r, unsigned s = .ok (.Ok (n,r)) ∧ r.val = t := by
  have eq : part n.val hn = n := by apply UScalar.eq_of_val_eq; simp
  simpa only [eq] using unsigned_ok hn last h

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch

theorem Valid.literal_ok {n : Literal} (h : Valid n) {t : Bytes} {s : Buffer}
    (input : s.val = fraction n ++ 41#u8 :: t) :
    ∃ r, literal s = .ok (.Ok (n,r)) ∧ r.val = t := by
  rw [fraction,List.append_assoc,List.cons_append] at input
  obtain ⟨c,u,hc,hu,vu,sign⟩ := signed_prefix input
  obtain ⟨a,num,va⟩ := read_part h.1 (Or.inl (by change 47 < 48; decide)) vu
  obtain ⟨b,den,vb⟩ := read_part h.2.1 (Or.inl (by change 41 < 48; decide)) (dropped va)
  exact ⟨_,by simp [literal,hc,hu,num,eaten va,den,eaten vb,sign,h.2.2],dropped vb⟩

theorem Bare.scalar_ok (h : Bare allow n b) {t : Bytes} {s : Buffer}
    (last : delimiter t) (ns : front t ≠ 47#u8) (input : s.val = b ++ t) :
    ∃ r, scalar s allow = .ok (.Ok (n,r)) ∧ r.val = t := by
  rcases h with ⟨v,⟨one,rfl⟩|⟨rfl,rfl⟩⟩
  · obtain ⟨c,u,hc,hu,vu,sign⟩ := signed_prefix input
    obtain ⟨r,num,vr⟩ := read_part v.1 last vu
    refine ⟨r,?_,vr⟩
    have same : (⟨n.negative,n.numerator,1#u128⟩ : Literal) = n := by rw [← one]
    cases allow <;> simp [scalar,hc,hu,num,peek vr,ns,sign,same]
  · rw [fraction,List.append_assoc,List.cons_append] at input
    obtain ⟨c,u,hc,hu,vu,sign⟩ := signed_prefix input
    obtain ⟨a,num,va⟩ := read_part v.1 (Or.inl (by change 47 < 48; decide)) vu
    obtain ⟨r,den,vr⟩ := read_part v.2.1 last (dropped va)
    refine ⟨r,?_,vr⟩
    simp [scalar,hc,hu,num,first va,rest va,den,sign,v.2.2]

#print axioms Valid.length
#print axioms Bare.length
#print axioms Bare.lead
#print axioms read_part
#print axioms Valid.literal_ok
#print axioms Bare.scalar_ok
end TeacherKit.Accept

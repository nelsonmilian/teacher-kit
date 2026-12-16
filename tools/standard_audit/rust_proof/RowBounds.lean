import TwoSides

namespace TeacherKit.Balance
open Linear Aeneas.Std school TeacherKit.Wire

set_option exponentiation.threshold 512

/-- When both sides contain independently chosen fractions, each difference
    can use twice the input precision. -/
def cap := 2^95-1
def modest (x : ℚ) := Size.Small cap x

theorem row_limits (s : Row ℚ) (hl : Modest cap s.lhs) (hr : Modest cap s.rhs)
    {out : Solution ℚ} (result : Elimination.compute s = .ok (.Ok out)) :
    Size.Small (2^191-1) s.slope ∧ Size.Small (2^191-1) s.delta ∧ Elimination.fitsResult out := by
  have l : Size.Small (2^191-1) s.slope := small_mono (hl.1.sub hr.1) (by decide +kernel)
  have r : Size.Small (2^191-1) s.delta := small_mono (hr.2.sub hl.2) (by decide +kernel)
  refine ⟨l,r,?_⟩
  by_cases z : s.slope = 0
  · rw [Elimination.constant s z] at result
    cases Result.ok_injective result
    trivial
  rw [Elimination.isolated s z] at result
  cases Result.ok_injective result
  have h := r.div l z
  exact ⟨Nat.lt_of_le_of_lt h.1 (by decide +kernel), Nat.lt_of_le_of_lt h.2 (by decide +kernel),
         Nat.lt_of_le_of_lt h.1 (by decide +kernel), Nat.lt_of_le_of_lt h.2 (by decide +kernel)⟩

def side {a b : ℚ} (ha : modest a) (hb : modest b) : Script :=
  .two ⟨.MulLeft, a, small_mono ha (by decide +kernel)⟩ ⟨.Add,b,small_mono hb (by decide +kernel)⟩

theorem side_coeff {a b : ℚ} (ha : modest a) (hb : modest b) :
    (side ha hb).affine = ⟨a,b⟩ := by
  simp [side, Script.affine, Stage.outside,variableX]

def affineExpr (a b : ℚ) : Expr ℚ := .binary .add (.binary .mul (.lit a) .x) (.lit b)

/-- MA.8.AR.2.1. Construct the grouped bytes of ax+b=cx+d, including equal
    slopes. The numeric guarantee is for reduced components up to 95 bits. -/
theorem grade_eight_equations {a b c d : ℚ} (ha : modest a) (hb : modest b)
    (hc : modest c) (hd : modest d) (simplify : Bool) :
    let p : Pair := ⟨side ha hb,.Eq,side hc hd⟩
    ∃ out, VerifiedPair p.input ⟨affineExpr a b, .eq, affineExpr c d⟩ simplify out ∧
      Size.Small (2^191-1) (a-c) ∧ Size.Small (2^191-1) (d-b) ∧ Elimination.fitsResult out := by
  intro p
  obtain ⟨out,v,result⟩ := two_sides p ⟨trivial,trivial⟩ ⟨trivial,trivial⟩ simplify
  have row : p.row = ⟨⟨a,b⟩,.eq,⟨c,d⟩⟩ := by simp [p,Pair.row,side_coeff,Reflected.rel]
  rw [row] at result
  exact ⟨out,v,row_limits ⟨⟨a,b⟩,.eq,⟨c,d⟩⟩ ⟨ha,hb⟩ ⟨hc,hd⟩ result⟩

#print axioms row_limits
#print axioms grade_eight_equations
end TeacherKit.Balance

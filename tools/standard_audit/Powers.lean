/-
An executable checker for the final integer or radical terms returned by
the application. Mathlib supplies the root and power laws.
-/
import Mathlib.Topology.Instances.NNReal.Lemmas

namespace Powers

inductive Degree where
  | square | cube
  deriving DecidableEq

structure Term where
  coefficient : Int
  radicand : Nat
  deriving DecidableEq

def accepts (d : Degree) (n : Int) (roots : List Term) : Bool :=
  match d, roots with
  | .square, [t] => decide (n = 0 ∧ t = ⟨0,1⟩)
  | .square, [l,r] =>
    decide (0 < n ∧ 0 < r.coefficient ∧ 0 < r.radicand ∧
      l = ⟨-r.coefficient,r.radicand⟩ ∧
      n = r.coefficient*r.coefficient*(r.radicand:Int))
  | .cube, [t] =>
    decide (0 < t.radicand ∧ (n ≠ 0 ∨ t = ⟨0,1⟩) ∧
      n = t.coefficient*t.coefficient*t.coefficient*(t.radicand:Int))
  | _, _ => false

variable {R : Type} [Field R] [LinearOrder R] [IsStrictOrderedRing R]

def Degree.exponent : Degree → ℕ
  | .square => 2
  | .cube => 3

/-- A radical denotes its signed coefficient times a root of the radicand.
    Only the square root requires a nonnegative witness. -/
def means (d : Degree) (t : Term) (x : R) : Prop :=
  ∃ y : R, (d = .square → 0 ≤ y) ∧ y ^ d.exponent = (t.radicand:R) ∧ x = (t.coefficient:R)*y

theorem unique {d : Degree} {t : Term} {x z : R} (a : means d t x) (b : means d t z) :
    x = z := by
  obtain ⟨u,hu,pu,rfl⟩ := a
  obtain ⟨v,hv,pv,rfl⟩ := b
  have eq := pu.trans pv.symm
  congr 1
  cases d with
  | square => exact (sq_eq_sq₀ (hu rfl) (hv rfl)).mp eq
  | cube => exact (show Odd 3 by decide).pow_inj.mp eq

theorem integer (d : Degree) (c : Int) (x : R) :
    means d ⟨c,1⟩ x ↔ x = (c:R) := by
  have v : means d ⟨c,1⟩ (c:R) := ⟨1,fun _ => zero_le_one,by simp,by simp⟩
  exact ⟨fun h => unique h v,fun h => h.symm ▸ v⟩

/-- Removing a nonzero coefficient works identically at both degrees. -/
private theorem scaled {c : ℤ} (hc : c ≠ 0) (r n : ℕ) (x : R) :
    x ^ n = ((c ^ n * (r : ℤ) : ℤ) : R) ↔ ∃ y : R, y ^ n = r ∧ x = (c : R) * y := by
  have nz : (c : R) ≠ 0 := Int.cast_ne_zero.mpr hc
  push_cast
  constructor
  · intro h
    refine ⟨x / c, ?_, (mul_div_cancel₀ x nz).symm⟩
    rw [div_pow, h, mul_div_cancel_left₀ _ (pow_ne_zero n nz)]
  · rintro ⟨y,hy,rfl⟩
    rw [mul_pow, hy]

theorem square_pair (c : Int) (r : Nat) (hc : 0 < c) (x : R) :
    x ^ 2 = ((c ^ 2 * (r:Int):Int):R) ↔ means .square ⟨-c,r⟩ x ∨ means .square ⟨c,r⟩ x := by
  rw [scaled hc.ne']
  constructor
  · rintro ⟨y,hy,rfl⟩
    rcases le_total 0 y with h | h
    · exact .inr ⟨y,fun _ => h,hy,rfl⟩
    · exact .inl ⟨-y,fun _ => neg_nonneg.mpr h,(neg_sq y).trans hy,by simp⟩
  · rintro (⟨y,_,hy,rfl⟩ | ⟨y,_,hy,rfl⟩)
    · exact ⟨-y,(neg_sq y).trans hy,by simp⟩
    · exact ⟨y,hy,rfl⟩

theorem cube_term (c : Int) (r : Nat) (hc : c ≠ 0) (x : R) :
    x ^ 3 = ((c ^ 3 * (r:Int):Int):R) ↔ means .cube ⟨c,r⟩ x := by
  simpa [means, Degree.exponent] using scaled hc r 3 x

theorem zero (d : Degree) (x : R) :
    x ^ d.exponent = ((0:Int):R) ↔ means d ⟨0,1⟩ x := by
  rw [integer, Int.cast_zero, pow_eq_zero_iff (by cases d <;> decide)]

/-- The checker sees the terms that were actually returned. For every
    possible value of x the answer contains x iff the original equation
    holds. Neither a known solution nor a computed radical is assumed. -/
theorem exact_set {d : Degree} {n : Int} {roots : List Term}
    (pass : accepts d n roots = true) (x : R) :
    x ^ d.exponent = (n:R) ↔ ∃ t ∈ roots, means d t x := by
  match d,roots with
  | .square,[t] =>
    simp [accepts] at pass
    obtain ⟨rfl,rfl⟩ := pass
    simpa using (zero .square x)
  | .square,[l,r] =>
    simp [accepts] at pass
    obtain ⟨_,hc,_,rfl,rfl⟩ := pass
    simpa [Degree.exponent, pow_two] using (square_pair _ r.radicand hc x)
  | .cube,[t] =>
    simp [accepts] at pass
    obtain ⟨_,h,e⟩ := pass
    rcases h with ne | z
    · have nonzero : t.coefficient ≠ 0 := by
        intro eq
        simp [eq] at e
        contradiction
      rw [e]
      simpa [Degree.exponent, pow_succ, pow_two] using (cube_term _ t.radicand nonzero x)
    · subst t
      simp at e
      subst n
      simpa using (zero .cube x)
  | .square,[] | .square,_::_::_::_ | .cube,[] | .cube,_::_::_ => simp [accepts] at pass

/-- The two entries of a square answer cannot denote the same value. -/
theorem distinct {d : Degree} {n : Int} {l r : Term}
    (pass : accepts d n [l,r] = true) (x : R) (first : means d l x) (last : means d r x) :
    False := by
  have h := (exact_set pass x).mpr ⟨r,by simp,last⟩
  cases d with
  | cube => simp [accepts] at pass
  | square =>
    simp [accepts] at pass
    obtain ⟨hn,_,_,rfl,_⟩ := pass
    have same : means .square r (-x) := by
      obtain ⟨t,pos,root,e⟩ := first
      refine ⟨t,pos,root,?_⟩
      simpa using congrArg Neg.neg e
    have eq : x = 0 := neg_eq_self.mp (unique last same).symm
    rw [eq,zero_pow (by decide)] at h
    exact (Int.cast_pos.mpr hn : (0 : R) < n).ne h

/-- Use the same nonnegative root as the Rust translation proof. The
    coefficient carries the sign, including for a negative cube target. -/
noncomputable def value (d : Degree) (t : Term) : ℝ :=
  t.coefficient * ((NNReal.powOrderIso d.exponent (by cases d <;> decide)).symm t.radicand : NNReal)

theorem real_value (d : Degree) (t : Term) (x : ℝ) : means d t x ↔ x = value d t := by
  let f := NNReal.powOrderIso d.exponent (by cases d <;> decide)
  have e : (f.symm (t.radicand : NNReal)) ^ d.exponent = t.radicand := f.apply_symm_apply _
  have h : means d t (value d t) := by
    refine ⟨f.symm t.radicand, fun _ => (f.symm t.radicand).property, ?_, rfl⟩
    rw [← NNReal.coe_pow, e, NNReal.coe_natCast]
  exact ⟨fun hx => unique hx h, fun eq => eq.symm ▸ h⟩

/-- Every real solution occurs among the actual radical values and conversely. -/
theorem real_exact_set {d : Degree} {n : Int} {roots : List Term}
    (pass : accepts d n roots = true) (x : ℝ) :
    x ^ d.exponent = n ↔ x ∈ roots.map (value d) := by
  rw [exact_set pass, List.mem_map]
  simp only [real_value, eq_comm (a := x)]

#print axioms real_value
#print axioms real_exact_set
#print axioms unique
#print axioms integer
#print axioms square_pair
#print axioms cube_term
#print axioms zero
#print axioms exact_set
#print axioms distinct
end Powers

namespace Decode
open Powers

def degree : String → Option Degree
  | "2" => some .square
  | "3" => some .cube
  | _ => none

def term (s : String) : Option Term := do
  let [a,b] := s.splitOn " " | none
  let c ← a.toInt?
  let r ← b.toNat?
  guard (c.natAbs ≤ 4294967295 ∧ r ≤ 4294967295)
  return ⟨c,r⟩

def problem (s : String) : Option (Degree × Int) := do
  let (letter,exponent,number) ← match s.splitOn " " with
    | [v,"^",e,"=",n] => some (v,e,n)
    | [n,"=",v,"^",e] => some (v,e,n)
    | _ => none
  let [v] := letter.toList | none
  guard v.isAlpha
  let n ← number.toInt?
  guard (n.natAbs ≤ 4294967295)
  return (← degree exponent, n)

def check (line : String) : Option Bool := do
  guard (line.length ≤ 128)
  let first :: rest := line.splitOn " | " | none
  let (d,n) ← problem first
  return accepts d n (← rest.mapM term)

end Decode

def main : IO Unit := do
  let stdin ← IO.getStdin
  let mut count := 0
  let mut rejected := 0
  repeat
    let text ← stdin.getLine
    if text.isEmpty then break
    count := count + 1
    if Decode.check text.trimAscii.toString != some true then
      rejected := rejected + 1
      if rejected ≤ 10 then IO.println s!"Rejected line {count}"
  IO.println s!"Certificates {count}, rejected {rejected}"
  if count == 0 || rejected > 0 then throw (IO.userError "Missing or invalid certificates")

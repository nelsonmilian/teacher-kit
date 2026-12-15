/-
Accept a candidate transcript only when its source normalizes to the caller's
original problem and the decoded mathematical result passes the existing checker.
Always return the decoded certificate or the reference result, never raw prose.
-/
import Families

namespace GradeSeven
open Linear

def decodeCandidate (s : Row Rat) (raw : String) : Option Certificate := do
  let start :: rest := raw.splitOn " | " | none
  let last :: moves := rest.reverse | none
  let initial ← Decode.row (start.splitOn " ")
  guard (initial = s)
  if last = "all" ∨ last = "empty" then
    guard moves.isEmpty
    return .constant (last == "all")
  let goal ← Decode.answer (last.splitOn " ")
  let steps ← moves.reverse.mapM Decode.step
  return .pointOrRay goal steps

/-- This function treats the proposed certificate as untrusted data. -/
def validate (s : Row Rat) (raw : String) : Option Certificate :=
  (decodeCandidate s raw).filter (Certificate.checked s)

theorem validated {s : Row Rat} {raw : String} {c : Certificate}
    (h : validate s raw = some c) : Certificate.checked s c = true := by
  unfold validate at h
  cases hd : decodeCandidate s raw with
  | none => simp [hd] at h
  | some proposed =>
    cases hc : Certificate.checked s proposed <;> simp [hd, Option.filter, hc] at h
    subst c
    exact hc

/-- Every accepted, decoded answer is exact for the original typed problem.
    This remains true even for an arbitrary string supplied by an untrusted solver. -/
theorem validated_exact {p : Source Rat} {s : Row Rat} {raw : String} {c : Certificate}
    (hr : p.row = some s) (h : validate s raw = some c) : Exact p c :=
  exact_result hr (validated h)

/-- A proposed architecture. The fallback is a Lean reference implementation. -/
def verifiedSolve (p : Source Rat) (raw : String) : Option Certificate :=
  p.row.map fun s => (validate s raw).getD (construct s)

theorem verified_all (f : Form) (r : Rat) (onRight : Bool) (ok : f.valid) (raw : String) :
    ∃ (s : Row Rat) (c : Certificate),
      (problem f r onRight).row = some s ∧
      verifiedSolve (problem f r onRight) raw = some c ∧
      Certificate.checked s c = true ∧ Exact (problem f r onRight) c := by
  obtain ⟨s, hr, hside⟩ := reads f r onRight ok
  cases hc : validate s raw with
  | none =>
    have h := checked s hside
    exact ⟨s, construct s, hr, by simp [verifiedSolve, hr, hc], h, exact_result hr h⟩
  | some c =>
    exact ⟨s, c, hr, by simp [verifiedSolve, hr, hc], validated hc, validated_exact hr hc⟩

theorem verified_zero_division (op : OrderSign) (r : Rat) (onRight : Bool) (raw : String) :
    verifiedSolve (problem (.xOver op 0) r onRight) raw = none := by
  cases onRight <;> simp [verifiedSolve, problem, Form.expression, Source.row,
    Expr.normalize, Binary.normalize]

#print axioms validated_exact
#print axioms verified_all
#print axioms verified_zero_division
end GradeSeven

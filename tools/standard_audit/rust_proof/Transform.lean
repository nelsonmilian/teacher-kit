import LineCheck
import Balance

namespace TeacherKit.Check
open Linear Aeneas.Std school TeacherKit.Wire
open TeacherKit.Elimination (sign)

theorem flip (op : Rel) : (sign op).flip = .ok (sign op.rev) := by cases op <;> rfl

theorem compare (n : ℚ) : rational.ScalarInst.cmp_zero n =
    .ok (if n < 0 then .lt else if n = 0 then .eq else .gt) := rfl

theorem divide (n : ℚ) (h : n ≠ 0) :
    rational.ScalarInst.quotient 1 n = .ok (.Ok n⁻¹) := by
  simp [rational,Elimination.exact,h]

theorem negate (n : ℚ) : rational.coreopsarithNegInst.neg n = .ok (-n) := rfl

theorem transform (s : Row ℚ) (m : Move ℚ) :
    replay.Line.transform rational (line s) (action m) = .ok (.Ok ((applyMove s m).map line)) := by
  cases m with
  | swap => simp [replay.Line.transform, line, action, applyMove, Row.swap, flip]
  | simplify => rfl
  | subtractTerm n =>
    simp [replay.Line.transform, line, action, applyMove, Row.removeTerm, Balance.remove_exact]
    exact ⟨rfl,rfl⟩
  | add n | subtract n | subtractFrom n =>
    norm_num [replay.Line.transform, line, action, applyMove, Row.map, compare, negate, flip]
  | multiply n =>
    rcases lt_trichotomy n 0 with neg|zero|pos
    · simp [replay.Line.transform, line, action, applyMove, Row.map, compare, flip, neg, neg.ne]
    · subst n; simp [replay.Line.transform, line, action, applyMove, compare]
    · simp [replay.Line.transform, line, action, applyMove, Row.map, compare, pos.not_gt, pos.ne']
  | divide n =>
    rcases lt_trichotomy n 0 with neg|zero|pos
    · simp [replay.Line.transform, line, action, applyMove, Row.map, compare, flip, neg, neg.ne,
        divide n neg.ne,core.result.Result.Insts.CoreOpsTry.branch]
    · subst n; simp [replay.Line.transform, line, action, applyMove, compare]
    · simp [replay.Line.transform, line, action, applyMove, Row.map, compare, pos.not_gt, pos.ne',
        divide n pos.ne',core.result.Result.Insts.CoreOpsTry.branch]

#print axioms flip
#print axioms transform
end TeacherKit.Check

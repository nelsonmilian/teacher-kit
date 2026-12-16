import Elimination

namespace TeacherKit.Elimination
open Linear

/-- An invertible rescaling followed by a common translation preserves
    the exact normalized answer, including the open or closed endpoint. -/
theorem map_solve (s : Row ℚ) (nz : s.slope ≠ 0) (k d : ℚ) (nk : k ≠ 0) :
    (s.map k d).solve = s.solve := by
  have slope : (s.map k d).slope = s.slope * k := by
    simp [Row.map, Row.slope, Aff.map, sub_mul]
  have delta : (s.map k d).delta = s.delta * k := by
    simp [Row.map, Row.delta, Aff.map, sub_mul]
  have dir : (if (s.map k d).slope < 0 then (s.map k d).op.rev else (s.map k d).op) =
      (if s.slope < 0 then s.op.rev else s.op) := by
    rw [slope]
    rcases lt_or_gt_of_ne nk with kn | kp
    · have twice : s.op.rev.rev = s.op := by cases s.op <;> rfl
      rcases lt_or_gt_of_ne nz with sn | sp
      · simp [Row.map, kn, sn, not_lt_of_ge (mul_pos_of_neg_of_neg sn kn).le]
      · simp [Row.map, kn, not_lt_of_ge sp.le, mul_neg_of_pos_of_neg sp kn, twice]
    · rcases lt_or_gt_of_ne nz with sn | sp
      · simp [Row.map, not_lt_of_ge kp.le, sn, mul_neg_of_neg_of_pos sn kp]
      · simp [Row.map, not_lt_of_ge kp.le, not_lt_of_ge sp.le, not_lt_of_ge (mul_pos sp kp).le]
  simp only [Row.solve, dir]
  simp only [slope, delta, mul_div_mul_right _ _ nk]

theorem move_solve {s t : Row ℚ} (nz : s.slope ≠ 0) {m : Move ℚ}
    (h : applyMove s m = some t) : t.solve = s.solve := by
  cases m <;> simp only [applyMove] at h
  · cases h; exact swap_solve s nz
  · cases h; rfl
  · cases h
    simp [Row.solve, Row.removeTerm, Row.slope, Row.delta]
  · cases h; exact map_solve s nz _ _ one_ne_zero
  · cases h; exact map_solve s nz _ _ one_ne_zero
  · cases h; exact map_solve s nz _ _ (neg_ne_zero.mpr one_ne_zero)
  · split at h
    · contradiction
    · cases h; exact map_solve s nz _ _ (by assumption)
  · split at h
    · contradiction
    · cases h; exact map_solve s nz _ _ (inv_ne_zero (by assumption))

theorem prepend {s : Row ℚ} {st : Step ℚ} {steps : List (Step ℚ)}
    (nz : s.slope ≠ 0) (h : applyMove s st.move = some st.after)
    (tail : accepts st.after.solve st.after steps = true) :
    accepts s.solve s (st :: steps) = true := by
  rw [move_solve nz h] at tail
  simp [accepts, h, tail]

#print axioms map_solve
#print axioms move_solve
#print axioms prepend
end TeacherKit.Elimination

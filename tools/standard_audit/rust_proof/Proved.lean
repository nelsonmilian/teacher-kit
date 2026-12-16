import Claims

/-! Each claim of Claims.lean, proved by the theorem it restates. No proof here takes a step of its own. -/

theorem Kit.linear_grammar : Claims.linear_grammar := @TeacherKit.Accept.parse_iff
theorem Kit.linear_rejection : Claims.linear_rejection := @TeacherKit.Accept.reject_iff
theorem Kit.unique_interpretation : Claims.unique_interpretation := @TeacherKit.Accept.unique
theorem Kit.linear_dispatch : Claims.linear_dispatch := @TeacherKit.Accept.solve_total
theorem Kit.grammar_miss : Claims.grammar_miss := @TeacherKit.Accept.fallback_iff
theorem Kit.arithmetic_refusal : Claims.arithmetic_refusal := @TeacherKit.Accept.refused_iff
theorem Kit.exact_lesson : Claims.exact_lesson := @TeacherKit.Accept.taught
theorem Kit.exact_ray : Claims.exact_ray := @TeacherKit.Wire.ray_exact
theorem Kit.power_grammar : Claims.power_grammar := @TeacherKit.Powers.parse_iff
theorem Kit.power_rejection : Claims.power_rejection := @TeacherKit.Powers.reject_iff
theorem Kit.power_dispatch : Claims.power_dispatch := @TeacherKit.Powers.solve_total
theorem Kit.one_unknown : Claims.one_unknown := @TeacherKit.Dispatch.grouped
theorem Kit.both_sides : Claims.both_sides := @TeacherKit.Dispatch.grouped_pair
theorem Kit.each_step : Claims.each_step := @TeacherKit.Check.checks
theorem Kit.affine_row : Claims.affine_row := @TeacherKit.Balance.all_rows
theorem Kit.grade_seven : Claims.grade_seven := @TeacherKit.Wire.grade_seven
theorem Kit.compact_grade_seven : Claims.compact_grade_seven := @TeacherKit.Dispatch.classroom_seven
theorem Kit.undefined : Claims.undefined := @TeacherKit.Dispatch.divide_zero
theorem Kit.two_slopes : Claims.two_slopes := @TeacherKit.Balance.grade_eight_equations
theorem Kit.compact_two_slopes : Claims.compact_two_slopes := @TeacherKit.Dispatch.classroom_equations
theorem Kit.inequality_and_ray : Claims.inequality_and_ray := @TeacherKit.Wire.grade_eight
theorem Kit.compact_inequality_and_ray : Claims.compact_inequality_and_ray := @TeacherKit.Dispatch.classroom_inequalities
theorem Kit.integer_extraction : Claims.integer_extraction := @TeacherKit.Powers.choose_exact
theorem Kit.power_solutions : Claims.power_solutions := @TeacherKit.Powers.real_solutions
theorem Kit.compact_powers : Claims.compact_powers := @TeacherKit.Powers.grade_eight_roots
theorem Kit.each_step_any_number : Claims.each_step_any_number := @TeacherKit.AnyNumber.checks_any
theorem Kit.answer_any_number : Claims.answer_any_number := @TeacherKit.AnyNumber.eliminate_any
theorem Kit.own_fractions_exact : Claims.own_fractions_exact := @TeacherKit.Fractions.sound
theorem Kit.answer_own_fractions : Claims.answer_own_fractions := @TeacherKit.Fractions.answer
theorem Kit.each_step_own_fractions : Claims.each_step_own_fractions := @TeacherKit.Fractions.step
theorem Kit.lesson_own_fractions : Claims.lesson_own_fractions := @TeacherKit.Fractions.lesson_exact

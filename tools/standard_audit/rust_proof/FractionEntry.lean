import School

namespace TeacherKit.Fractions
open Aeneas Aeneas.Std school

/-- The public reader calls the generic solver on these same bytes with Rust's own fractions.
This includes its distinction between a grammar miss and a failed calculation. -/
theorem entry (s : Slice U8) :
    assignment.solve_fractions s = assignment.solve fraction.Ratio.Insts.SchoolLessonNumberZeroDivisor s := by
  simp [assignment.solve_fractions]

#print axioms entry
end TeacherKit.Fractions

import Transform

namespace TeacherKit.Check
open Linear Aeneas.Std school TeacherKit.Wire

/-- The two inputs are independent. The next line is supplied by the user,
    a model or a teacher. No assumption is made about its correctness. -/
theorem checks (s : Row ℚ) (m : Move ℚ) (t : Row ℚ) :
    replay.Line.checks rational numberEq (line s) (action m) (line t) =
      .ok (.Ok (decide (applyMove s m = some t))) := by
  cases h : applyMove s m <;>
    simp [replay.Line.checks, transform, h, line_eq, core.result.Result.Insts.CoreOpsTry.branch]

def Approved (s : Row ℚ) (m : Move ℚ) (t : Row ℚ) :=
  replay.Line.checks rational numberEq (line s) (action m) (line t) = .ok (.Ok true)

theorem approved_iff (s t : Row ℚ) (m : Move ℚ) :
    Approved s m t ↔ applyMove s m = some t := by
  simp [Approved,checks]

theorem approved_sound {s t : Row ℚ} {m : Move ℚ} (h : Approved s m t) (x : ℝ) :
    s.over.holds x ↔ t.over.holds x := by
  have lifted : applyMove (s.over : Row ℝ) m.over = some t.over := by
    rw [move_over, (approved_iff s t m).mp h]; rfl
  exact move_sound lifted x

/-- A list of calls to the actual typed checker, with an independent
    obligation on the final row. Parsing and display are separate. -/
def Follows (finish : Row ℚ → Prop) (s : Row ℚ) : List (Step ℚ) → Prop
  | [] => finish s
  | st :: rest => Approved s st.move st.after ∧ Follows finish st.after rest

def PointOrRay (g : Answer ℚ) (s : Row ℚ) := s = g.row ∧ g.shade = g.op.diagram g.bound

theorem checked_trace (s : Row ℚ) (steps : List (Step ℚ)) (g : Answer ℚ) :
    Follows (PointOrRay g) s steps ↔ accepts g s steps = true := by
  induction steps generalizing s with
  | nil => simp [Follows,PointOrRay,accepts]
  | cons st rest ih => simp [Follows,approved_iff,accepts,ih]

theorem checked_constant (s : Row ℚ) (steps : List (Step ℚ)) (all : Bool) :
    Follows (fun t => constantAccepts t all = true) s steps ↔ constantTrace all s steps = true := by
  induction steps generalizing s with
  | nil => rfl
  | cons st rest ih => simp [Follows,approved_iff,constantTrace,ih]

theorem checked_real {p : Source ℚ} {s : Row ℚ} {g : Answer ℚ} {steps : List (Step ℚ)}
    (read : p.row = some s) (passed : Follows (PointOrRay g) s steps) (x : ℝ) :
    (p.over.holds x ↔ g.op.test x g.bound) ∧ (p.over.holds x ↔ g.over.contains x) :=
  rational_certificate_sound read ((checked_trace s steps g).mp passed) x

theorem checked_all_none {p : Source ℚ} {s : Row ℚ} {all : Bool} {steps : List (Step ℚ)}
    (read : p.row = some s) (passed : Follows (fun t => constantAccepts t all = true) s steps)
    (x : ℝ) : p.over.holds x ↔ all = true :=
  rational_constant_trace_sound read ((checked_constant s steps all).mp passed) x

#print axioms checks
#print axioms approved_sound
#print axioms checked_trace
#print axioms checked_constant
#print axioms checked_real
#print axioms checked_all_none
end TeacherKit.Check

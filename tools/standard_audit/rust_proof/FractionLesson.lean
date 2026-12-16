import AllAssigned
import FractionEntry
import Fractions
import TeachNumber

/-! From the original bytes to the returned Rust answer and typed lesson. Arithmetic is on
the kit's digits. The result is conditional on the calls returning, including Rust errors. -/

namespace TeacherKit.Fractions
open Linear Aeneas.Std school school.assignment TeacherKit.Wire TeacherKit.AnyNumber
open TeacherKit.Accept (Assigned source)
open TeacherKit.Elimination (realSolutions)
open TeacherKit.Reflected (rel shade)
open TeacherKit.Dispatch (moves)

/-- Every valid encoding of this move and its two lines gives approval if the Rust checker returns.
A refusal or an arithmetic error would both contradict this. -/
def approves (s : Row ℚ) (st : Step ℚ) : Prop :=
  ∀ {l t : replay.Line fraction.Ratio} {a : replay.Action fraction.Ratio}
    (_ : ValidLine valid l) (_ : ValidAction valid a) (_ : ValidLine valid t)
    (_ : rowOf val l = s) (_ : moveOf val a = st.move) (_ : rowOf val t = st.after)
    {r} (_ : replay.Line.checks number same l a t = .ok r), r = .Ok true

/-- Check the operation itself, preservation of the entire real solution set, the Rust
decision on the typed move, and finally the required last line. -/
def follows (finish : Row ℚ → Prop) (s : Row ℚ) : List (Step ℚ) → Prop
  | [] => finish s
  | st :: rest =>
    applyMove s st.move = some st.after ∧
    (∀ x : ℝ, s.over.holds x ↔ st.after.over.holds x) ∧
    approves s st ∧ follows finish st.after rest

def passed (s : Row ℚ) (steps : List (Step ℚ)) : Solution ℚ → Prop
  | .Constant all => follows (fun t => constantAccepts t all = true) s steps
  | .Isolated op b =>
    ∃ ray, op.ray = .ok ray ∧
      follows (Check.PointOrRay ⟨rel op,b,shade b ray⟩) s steps

theorem approves_of_move {s : Row ℚ} {st : Step ℚ} (h : applyMove s st.move = some st.after) :
    approves s st := by
  intro l t a hl ha ht hs hm hafter r run
  cases r with
  | Err e => exact (checks_no_error sound hl ha ht run).elim
  | Ok decision =>
    have checked := step hl ha ht run
    rw [hs,hm,hafter,decide_eq_true h] at checked
    rw [checked]

theorem follows_of_checked {finish : Row ℚ → Prop} {s : Row ℚ} {steps : List (Step ℚ)}
    (h : Check.Follows finish s steps) : follows finish s steps := by
  induction steps generalizing s with
  | nil => exact h
  | cons st rest ih =>
    obtain ⟨first,tail⟩ := h
    have move := (Check.approved_iff s st.after st.move).mp first
    exact ⟨move,Check.approved_sound first,approves_of_move move,ih tail⟩

theorem passed_of_checked {s : Row ℚ} {steps : List (Step ℚ)} {answer : Solution ℚ}
    (h : Dispatch.passed s steps answer) : passed s steps answer := by
  cases answer with
  | Constant _ => exact follows_of_checked h
  | Isolated op b =>
    obtain ⟨ray,found,trace⟩ := h
    exact ⟨ray,found,follows_of_checked trace⟩

/-- Identify the work and answer in a delivered lesson with this solver's actual return. -/
theorem from_delivered {s : Buffer} {w : Work fraction.Ratio} {src : Source ℚ}
    {simplify : Bool} {out : Solution ℚ}
    (run : assignment.solve rational s = .ok (.Ok (some (workOf val w))))
    (lesson : Dispatch.Delivered s src simplify out) :
    ∃ route, Work.teach rational (workOf val w) = .ok (.Ok route) ∧
      src.row = some (sides val w.sign w.left w.right) ∧
      realSolutions src (solutionOf val w.answer) ∧
      passed (sides val w.sign w.left w.right)
        (moves (sides val w.sign w.left w.right) simplify route) (solutionOf val w.answer) := by
  obtain ⟨actual,route,solved,taught,read,answer,checked,real⟩ := lesson
  rw [run] at solved
  cases Result.ok_injective solved
  subst out
  exact ⟨route,taught,read,real,passed_of_checked checked⟩

/-- For every byte string, classify the actual Rust return. A successful answer is exact even
before asking for a lesson. If teaching returns, it gives a valid route for that same task. -/
theorem lesson_exact :
    ∀ {s : Buffer} {result} (_ : assignment.solve_fractions s = .ok result),
    match result with
    | .Ok none => ¬∃ p, Assigned p s.val
    | .Err _ => ∃ p, canonical.parse s = .ok (.Ok p) ∧
        ∃ h : Assigned p s.val, (source p h.safe).row = none
    | .Ok (some w) =>
      ValidWork valid w ∧ ∃ p, canonical.parse s = .ok (.Ok p) ∧ ∃ h : Assigned p s.val,
        let src := source p h.safe
        let row := sides val w.sign w.left w.right
        let answer := solutionOf val w.answer
        src.row = some row ∧ realSolutions src answer ∧
        ∀ {t} (_ : Work.teach number w = .ok t),
          ∃ route, t = .Ok route ∧ ValidOption (ValidRoute valid) route ∧
            ∀ simplify, passed row (moves row simplify (route.map (routeOf val))) answer := by
  intro s result run
  rw [entry] at run
  obtain ⟨hw,model⟩ := solve_sim sound s result run
  cases result with
  | Err _ =>
    rcases Accept.solve_total s with ⟨_,miss⟩ | ⟨p,read,h,_⟩
    · rw [miss] at model
      cases Result.ok_injective model
    exact ⟨p,read,h,(Accept.refused_iff h).mp model⟩
  | Ok found =>
    cases found with
    | none => exact (Accept.fallback_iff s).mp model
    | some w =>
      change assignment.solve rational s = .ok (.Ok (some (workOf val w))) at model
      rcases Accept.solve_total s with ⟨_,miss⟩ | ⟨p,read,h,fail | success⟩
      · rw [miss] at model
        cases Result.ok_injective model
      · rw [fail.2] at model
        cases Result.ok_injective model
      obtain ⟨_,first⟩ := success false
      obtain ⟨_,taught,rows,real,_⟩ := from_delivered model first
      refine ⟨hw,p,read,h,rows,real,?_⟩
      intro t returned
      obtain ⟨validRoute,teaching⟩ := teach_sim sound (w := w) hw t returned
      cases t with
      | Err _ =>
        rw [taught] at teaching
        cases Result.ok_injective teaching
      | Ok route =>
        refine ⟨route,rfl,validRoute,?_⟩
        intro simplify
        obtain ⟨_,lesson⟩ := success simplify
        obtain ⟨_,sameLesson,_,_,trace⟩ := from_delivered model lesson
        rw [teaching] at sameLesson
        cases Result.ok_injective sameLesson
        exact trace

#print axioms approves_of_move
#print axioms follows_of_checked
#print axioms passed_of_checked
#print axioms from_delivered
#print axioms lesson_exact
end TeacherKit.Fractions

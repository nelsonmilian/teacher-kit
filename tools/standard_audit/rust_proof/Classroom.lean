import DoubleForms
import GradeEight

namespace TeacherKit.Wire
open Linear GradeSeven Aeneas Aeneas.Std school school.canonical school.decimal
open TeacherKit.Elimination (sign smallParameters fitsResult)

def notationOf : Form → Bytes
  | .px _ p => numeral p ++ [120#u8]
  | .xOver _ p => 120#u8 :: 47#u8 :: divisor p
  | .xPlus _ p => 120#u8 :: 43#u8 :: numeral p
  | .xMinus _ p => 120#u8 :: 45#u8 :: numeral p
  | .plusX _ p => numeral p ++ [43#u8,120#u8]
  | .minusX _ p => numeral p ++ [45#u8,120#u8]
  | .pxPlus p q => distributed p q false
  | .pxMinus p q => distributed p q true
  | .groupedPlus p q => factored p q false
  | .groupedMinus p q => factored p q true

theorem form_operand (f : Form) (h : smallParameters f) :
    Operand (notationOf f) (.Variable (encodeForm f h).chain) := by
  cases f with
  | px => exact scalar_x h
  | xOver => exact x_over h
  | xPlus => exact x_shift h false
  | xMinus => exact x_shift h true
  | plusX => exact shift_x h false
  | minusX => exact shift_x h true
  | pxPlus => exact px_shift h.1 h.2 false
  | pxMinus => exact px_shift h.1 h.2 true
  | groupedPlus => exact outside h.1 h.2 false
  | groupedMinus => exact outside h.1 h.2 true

theorem form_length (f : Form) (h : smallParameters f) :
    (notationOf f).length ≤ 164 := by
  cases f with
  | px _ p | xPlus _ p | xMinus _ p | plusX _ p | minusX _ p =>
    have := numeral_length (q:=p) h
    simp [notationOf]; omega
  | xOver _ p =>
    have n := numeral_length (q:=p) h
    have m := number_length (q:=p) h
    simp only [notationOf,divisor]
    split <;> simp <;> omega
  | pxPlus p q | pxMinus p q | groupedPlus p q | groupedMinus p q =>
    have a := numeral_length (q:=p) h.1
    have b := numeral_length (q:=q) h.2
    simp [notationOf,distributed,factored]; omega

def assignmentFor (f : Form) (op : Sign) (r : ℚ) (right : Bool)
    (h : smallParameters f) (hr : Small r) : Statement :=
  { encode f r right h hr with sign := op }

def written (f : Form) (op : Sign) (r : ℚ) (right : Bool) : Bytes :=
  if right then numeral r ++ (comparator op ++ notationOf f)
  else notationOf f ++ (comparator op ++ numeral r)

theorem text_limit (f : Form) (op : Sign) (r : ℚ) (right : Bool)
    (h : smallParameters f) (hr : Small r) : (written f op r right).length ≤ 246 := by
  have a := form_length f h
  have b := numeral_length hr
  have c : (comparator op).length ≤ 2 := by cases op <;> decide
  unfold written
  split <;> simp only [List.length_append] <;> omega

def classroom (f : Form) (op : Sign) (r : ℚ) (right : Bool)
    (h : smallParameters f) (hr : Small r) : Buffer :=
  Slice.from (written f op r right) (Nat.le_trans (text_limit f op r right h hr) (by scalar_tac))

/-- Changing spelling preserves every operation, sign and operand in the
    actual parser output. No assumption that either parse succeeds. -/
theorem same_parse (f : Form) (op : Sign) (r : ℚ) (right : Bool)
    (h : smallParameters f) (hr : Small r) :
    canonical.parse (classroom f op r right h hr) =
      canonical.parse (assignmentFor f op r right h hr).input := by
  let s := classroom f op r right h hr
  let p := assignmentFor f op r right h hr
  have v : s.val = written f op r right := by simp [s,classroom]
  have lim : s.val.length ≤ 512 := by rw [v]; exact Nat.le_trans (text_limit _ _ _ _ h hr) (by decide)
  rw [parse_complete p p.input p.value]
  exact single p s (form_operand f h) (alone hr) lim v

theorem grade_seven_classroom (f : Form) (r : ℚ) (right : Bool) (ok : f.valid)
    (h : smallParameters f) (hr : Small r) :
    ∃ out, Verified (classroom f (sign f.relation) r right h hr) (problem f r right) out ∧
      fitsResult out := by
  unfold Verified
  rw [same_parse]
  exact grade_seven f r right ok h hr

theorem grade_eight_classroom (l : Layout) (op : OrderSign) {p q r : ℚ}
    (hp : Small p) (hq : Small q) (hr : Small r) (right : Bool) (nz : p ≠ 0) :
    ∃ (answer : Sign) (b : ℚ) (ray : Ray),
      Verified (classroom (l.form p q) (sign op.relation) r right
          (by cases l <;> exact ⟨hp,hq⟩) hr)
        (assignment l op p q r right) (.Isolated answer b) ∧ Fits (.Isolated answer b) ∧
      answer.ray = .ok (some ray) ∧
      ∀ x : ℝ, ((assignment l op p q r right).over.holds x ↔ onRay ray b x) := by
  unfold Verified
  rw [same_parse]
  exact grade_eight l op hp hq hr right nz

#print axioms form_operand
#print axioms text_limit
#print axioms same_parse
#print axioms grade_seven_classroom
#print axioms grade_eight_classroom
end TeacherKit.Wire

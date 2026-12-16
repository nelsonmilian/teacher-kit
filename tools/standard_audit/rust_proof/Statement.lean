import Surface

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school school.canonical school.decimal

def comparator : Sign → Bytes
  | .Eq => [61#u8]
  | .Lt => [60#u8]
  | .Le => [60#u8,61#u8]
  | .Gt => [62#u8]
  | .Ge => [62#u8,61#u8]

theorem comparison (op : Sign) {t : Bytes} {s : Buffer} (start : Begins t)
    (input : s.val = comparator op ++ t) :
    ∃ rem : Buffer, canonical.compare s = .ok (.Ok (op, rem)) ∧ rem.val = t := by
  obtain ⟨c,cs,rfl,ne⟩ := start
  cases op <;> simp only [comparator, List.cons_append, List.nil_append] at input
  case Eq | Lt | Gt =>
    refine ⟨s.drop 1#usize, ?_, dropped input⟩
    simp [canonical.compare, first input, rest input, first (dropped input), ne]
    split <;> first | contradiction | simp
  case Le | Ge =>
    refine ⟨(s.drop 1#usize).drop 1#usize, ?_, dropped (dropped input)⟩
    simp [canonical.compare, first input, rest input, first (dropped input), rest (dropped input)]
    split <;> first | contradiction | simp

theorem boundary (op : Sign) (t : Bytes) : Boundary (comparator op ++ t) := by
  cases op <;> simp [Boundary,comparator,front]

theorem operands {l r : Bytes} {x y : Side} (lhs : Operand l x)
    (rhs : Operand r y) (op : Sign) {s : Buffer}
    (input : s.val = l ++ (comparator op ++ r)) :
    ∃ mid rest last, operand s = .ok (.Ok (x,mid)) ∧
      canonical.compare mid = .ok (.Ok (op,rest)) ∧
      operand rest = .ok (.Ok (y,last)) ∧ last.val = [] := by
  obtain ⟨mid,a,h⟩ := lhs.read (boundary op r) input
  obtain ⟨q,b,k⟩ := comparison op rhs.start h
  obtain ⟨last,c,endAt⟩ := rhs.read (t:=[]) (Or.inl rfl) (by simpa using k)
  exact ⟨mid,q,last,a,b,c,endAt⟩

structure Statement where
  script : Script
  sign : Sign
  r : Rat
  small : Small r
  right : Bool

def Statement.text (p : Statement) : Bytes :=
  if p.right then number p.r ++ (comparator p.sign ++ p.script.text)
  else p.script.text ++ (comparator p.sign ++ number p.r)

def Statement.expected (p : Statement) : Problem :=
  ⟨p.script.chain, p.right, p.sign, fields p.r p.small⟩

theorem Statement.length (p : Statement) : p.text.length ≤ 255 := by
  have hn := number_length p.small
  have hx := p.script.length
  have hc : (comparator p.sign).length ≤ 2 := by cases p.sign <;> decide
  unfold text
  split <;> simp only [List.length_append] <;> omega

def Statement.input (p : Statement) : Buffer :=
  Slice.from p.text (Nat.le_trans p.length (by scalar_tac))

@[simp] theorem Statement.value (p : Statement) : p.input.val = p.text := by simp [input]

def Statement.join (p : Statement) (x target : Bytes) : Bytes :=
  if p.right then target ++ (comparator p.sign ++ x)
  else x ++ (comparator p.sign ++ target)

theorem single (p : Statement) {x target : Bytes} (s : Buffer)
    (expr : Operand x (.Variable p.script.chain)) (constant : Operand target (.Number (fields p.r p.small)))
    (lim : s.val.length ≤ 512) (input : s.val = p.join x target) :
    canonical.parse s = .ok (.Ok (.Single p.expected)) := by
  unfold Statement.join at input
  split at input
  · next right =>
    obtain ⟨mid,rhs,last,h₁,h₂,h₃,v₃⟩ := operands constant expr p.sign input
    simp [canonical.parse, Nat.not_lt.mpr lim, h₁, h₂, h₃, v₃,
      core.result.Result.Insts.CoreOpsTry.branch, Statement.expected, right]
  · next left =>
    obtain ⟨mid,rhs,last,h₁,h₂,h₃,v₃⟩ := operands expr constant p.sign input
    simp [canonical.parse, Nat.not_lt.mpr lim, h₁, h₂, h₃, v₃,
      core.result.Result.Insts.CoreOpsTry.branch, Statement.expected, left]

theorem parse_complete (p : Statement) (s : Buffer) (input : s.val = p.text) :
    canonical.parse s = .ok (.Ok (.Single p.expected)) := by
  exact single p s (grouped_script p.script) (grouped_number p.small)
    (by rw [input]; exact Nat.le_trans p.length (by decide)) input

#print axioms comparison
#print axioms Statement.length
#print axioms parse_complete
end TeacherKit.Wire

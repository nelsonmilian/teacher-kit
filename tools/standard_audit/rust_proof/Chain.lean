import Syntax

namespace TeacherKit.Wire
open Aeneas Aeneas.Std school.canonical school.decimal

/-- Seven choices preserve the order of the two operands. A variable divisor
    is deliberately absent. -/
structure Stage where
  op : Op
  q : Rat
  small : Small q

def Stage.change (a : Stage) : Change := ⟨a.op, fields a.q a.small⟩

def Stage.spell (a : Stage) (x : Bytes) : Bytes :=
  match a.op with
  | .Add => wrap x 43#u8 (number a.q)
  | .Sub => wrap x 45#u8 (number a.q)
  | .Mul => wrap x 42#u8 (number a.q)
  | .Div => wrap x 47#u8 (number a.q)
  | .AddLeft => wrap (number a.q) 43#u8 x
  | .SubLeft => wrap (number a.q) 45#u8 x
  | .MulLeft => wrap (number a.q) 42#u8 x

theorem Stage.starts (a : Stage) (x : Bytes) : Starts (a.spell x) := by
  unfold spell
  split <;> exact ⟨_, _, rfl, Or.inl rfl⟩

theorem Stage.length (a : Stage) (x : Bytes) :
    (a.spell x).length ≤ x.length + 85 := by
  have h := number_length a.small
  unfold spell
  split <;> simp [wrap] <;> omega

def prior : Option Change → Chain
  | none => .X
  | some a => .One a

def extend (a : Stage) : Option Change → Chain
  | none => .One a.change
  | some b => .Two b a.change

theorem read_apply {fuel sub : U8} (nz : fuel ≠ 0#u8) (cut : fuel - 1#u8 = Result.ok sub)
    (a : Stage) {x : Bytes} (before : Option Change) (start : Starts x)
    (inside : Reads sub x (.Variable (prior before))) :
    Reads fuel (a.spell x) (.Variable (extend a before)) := by
  obtain ⟨op,q,h⟩ := a
  have right := read_number h sub
  have digits : Starts (number q) := ⟨_, _, rfl, Or.inl rfl⟩
  cases op <;> first
    | exact read_wrap nz cut start inside right (by cases before <;> rfl)
    | exact read_wrap nz cut digits right inside (by cases before <;> rfl)

inductive Script where
  | x
  | one (a : Stage)
  | two (a b : Stage)

def Script.text : Script → Bytes
  | .x => [120#u8]
  | .one a => a.spell [120#u8]
  | .two a b => b.spell (a.spell [120#u8])

def Script.chain : Script → Chain
  | .x => .X
  | .one a => .One a.change
  | .two a b => .Two a.change b.change

theorem Script.starts (p : Script) : Starts p.text := by
  cases p with
  | x => exact ⟨_, _, rfl, Or.inr rfl⟩
  | one a => exact a.starts _
  | two a b => exact b.starts _

theorem Script.length (p : Script) : p.text.length ≤ 171 := by
  cases p with
  | x => decide
  | one a => exact Nat.le_trans (a.length _) (by decide)
  | two a b =>
    have h := a.length [120#u8]
    change _ ≤ 1 + 85 at h
    exact Nat.le_trans (b.length _) (by omega)

theorem read_script (p : Script) : Reads 2#u8 p.text (.Variable p.chain) := by
  have start : Starts [120#u8] := Script.x.starts
  cases p with
  | x => exact read_x _
  | one a => exact read_apply (by decide) (sub := 1#u8) (by rfl) a none start (read_x _)
  | two a b =>
    apply read_apply (by decide) (sub := 1#u8) (by rfl) b (some a.change) (a.starts [120#u8])
    exact read_apply (by decide) (sub := 0#u8) (by rfl) a none start (read_x _)

#print axioms read_apply
#print axioms read_script
#print axioms Script.length
end TeacherKit.Wire

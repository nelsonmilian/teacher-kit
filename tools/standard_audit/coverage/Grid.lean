/-
Generate a finite differential test from the same typed inputs as the proof.
Formatting a source and running a target are outside the theorem.
-/
import Verified

namespace GradeSeven.Grid
open Linear

def values : List Rat := [-5, -1, -2/3, -1/4, 0, 2/5, 1, 4/3, 7]

def number (q : Rat) : String :=
  if q.den == 1 then toString q.num else s!"{q.num}/{q.den}"

def sign : Rel → String
  | .eq => "="
  | .lt => "<"
  | .le => "<="
  | .gt => ">"
  | .ge => ">="

def symbol : Binary → String
  | .add => "+"
  | .sub => "-"
  | .mul => "*"
  | .div => "/"

def render : Expr Rat → String
  | .x => "x"
  | .lit n => s!"({number n})"
  | .binary op a b => s!"({render a}{symbol op}{render b})"

def describe : Certificate → List String
  | .constant all => [if all then "all" else "empty"]
  | .pointOrRay g _ =>
    let fields := ["isolated", sign g.op, number g.bound]
    match g.shade with
    | .none => fields
    | .ray a left closed =>
      fields ++ [number a, if left then "left" else "right", if closed then "closed" else "open"]

def visit (test : String → Source Rat → IO Unit) : IO Unit := do
  let emit (label : String) (f : Form) (r : Rat) : IO Unit := do
    for right in [false, true] do
      test label (problem f r right)
  for p in values do
    for r in values do
      for op in [OrderSign.lt, .le, .gt, .ge] do
        emit "px" (.px op p) r
        emit "x/p" (.xOver op p) r
        emit "x+p" (.xPlus op p) r
        emit "x-p" (.xMinus op p) r
        emit "p+x" (.plusX op p) r
        emit "p-x" (.minusX op p) r
      for q in values do
        emit "px+q" (.pxPlus p q) r
        emit "px-q" (.pxMinus p q) r
        emit "p(x+q)" (.groupedPlus p q) r
        emit "p(x-q)" (.groupedMinus p q) r

end GradeSeven.Grid

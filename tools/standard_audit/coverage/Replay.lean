import Grid

namespace GradeSeven.Grid
open Linear

-- A correct certificate for a different assignment must fail. A second
-- valid solution method for the original assignment must pass.
def controls : IO Unit := do
  let p := problem (.pxPlus 3 2) 5 false
  let some s := p.row | throw (IO.userError "cannot read control problem")
  let a := "= 3 X * 2 + ; 5 | subtract 2 = 3 X * ; 3 | divide 3 = X ; 1 | = 1 none"
  let b := "= 3 X * 2 + ; 5 | divide 3 = X 2 3 / + ; 5 3 / | subtract 2/3 = X ; 1 | = 1 none"
  let other := "= 3 X * 2 + ; 8 | subtract 2 = 3 X * ; 6 | divide 3 = X ; 2 | = 2 none"
  unless Decode.check other == some true do throw (IO.userError "incorrect control setup")
  for input in [a, b] do
    unless (validate s input).isSome do throw (IO.userError "valid solution rejected")
  for bad in ["", other, a.replace "subtract 2" "subtract 7", a.replace "1 none" "2 none",
              a.replace "; 3 |" "; 8 |", "= 3 X * 2 + ; 5 | all"] do
    unless (validate s bad).isNone do throw (IO.userError "corrupt proposal accepted")
    let some c := verifiedSolve p bad | throw (IO.userError "fallback did not run")
    unless c.checked s do throw (IO.userError "fallback failed")
  let ray := problem (.px .le (-3)) 12 false
  let some row := ray.row | throw (IO.userError "cannot read inequality")
  let good := "<= 3 neg X * ; 12 | divide -3 >= X ; 4 neg | >= -4 -4 right closed"
  unless (validate row good).isSome do throw (IO.userError "valid ray rejected")
  for bad in [good.replace "right" "left", good.replace "closed" "open",
              good.replace ">= X" "<= X", good.replace "-4 -4" "-4 4"] do
    unless (validate row bad).isNone do throw (IO.userError "corrupt ray accepted")
    let some c := verifiedSolve ray bad | throw (IO.userError "ray fallback did not run")
    unless c.checked row do throw (IO.userError "ray fallback failed")
  IO.println "Controls accepted 3 valid proposals and rejected 10 bad or unrelated ones"
  IO.println "All 10 rejected proposals produced checked fallback answers"

def replay : IO Unit := do
  let file ← IO.FS.Handle.mk "certs.txt" .read
  let n ← IO.mkRef 0
  let invalid ← IO.mkRef 0
  visit fun _ src => do
    match src.row with
    | none =>
      unless (verifiedSolve src "").isNone do throw (IO.userError "undefined problem solved")
      invalid.modify (· + 1)
    | some s =>
      let raw := (← file.getLine).trimAscii.toString
      -- Never use fallback to count a Rust success.
      let some c := validate s raw | throw (IO.userError s!"rejected certificate {(← n.get) + 1}")
      unless c.checked s do throw (IO.userError "internal check failed")
      n.modify (· + 1)
  unless (← file.getLine).isEmpty do throw (IO.userError "extra certificate")
  unless (← n.get) == 9648 && (← invalid.get) == 72 do throw (IO.userError "incomplete run")
  IO.println s!"Lean verified {← n.get} Rust transcripts against the original typed inputs without fallback"
  IO.println s!"Lean refused {← invalid.get} undefined inputs"

#eval controls
#eval replay
end GradeSeven.Grid

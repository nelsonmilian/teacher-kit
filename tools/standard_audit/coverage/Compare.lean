import Grid

namespace GradeSeven.Grid
open Linear

def report : IO Unit := do
  visit fun label src => do
    let cols := [label, render src.lhs, sign src.op, render src.rhs]
    match src.row, solve src with
    | some s, some c =>
      unless c.checked s do throw (IO.userError "reference certificate failed")
      IO.println (String.intercalate "\t" (cols ++ describe c))
    | none, none => IO.println (String.intercalate "\t" (cols ++ ["invalid"]))
    | _, _ => throw (IO.userError "reference normalization and solver disagree")

#eval report
end GradeSeven.Grid

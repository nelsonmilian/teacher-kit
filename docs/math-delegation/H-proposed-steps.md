# Propose eight Teacher Kit lessons

Use this page alone. Do not use tools. Give exactly eight lines of JSON, one object per assignment in order, with keys `id` and `steps`. No commentary, Markdown, answer, graph or replacement statement. The engine has the original assignments.

Each step has three fields. Set `rule` to a string from the list below. Set `operand` to an exact rational string such as `"-2"` or `"5/3"`, or to JSON null where specified. Set `after` to an array of three strings giving the complete new left side, sign and right side. Keep the original letter. Use ASCII math with * for multiplication and one of =, <, <=, > or >=. Reverse an inequality when needed.

- `swap` exchanges sides and takes null.
- `add`, `subtract`, `multiply`, `divide` apply the same operation to both sides. Scaling by zero is forbidden.
- `subtract_from` replaces each side with the operand minus that side.
- Only for equations with variables on both sides, `simplify` takes null and distributes or collects like terms without moving anything across the sign. `subtract_term` subtracts the operand times the unknown from both sides.

End with the letter alone on the left and one exact number on the right. If the variable cancels, end with a numerical equality. Use at most 16 steps. Respect the first requested operation.

For example, the entire response line for a separate problem H00, `w+7=9`, would be

```json
{"id":"H00","steps":[{"rule":"subtract","operand":"7","after":["w","=","2"]}]}
```

| ID | Original assignment | First rule |
|---|---|---|
| H01 | `3x+2=5` | divide |
| H02 | `14>15-y` | swap |
| H03 | `5/6<=-2/3*x` | swap |
| H04 | `-3(x-2)>=12` | divide |
| H05 | `3x+2=5x+6` | subtract_term |
| H06 | `2(x+1)=2x+2` | simplify |
| H07 | `2(x+1)=2x+3` | simplify |
| H08 | `1/2>=-2/3*(x-1)` | swap |

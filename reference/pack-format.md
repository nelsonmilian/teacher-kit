# How to write a pack

A pack is one TOML file holding a set of problems. `scripts/check_pack.py` checks it and
`scripts/make_worksheet.py` turns it into a worksheet and an answer key.

## A complete small pack

```toml
grade = 6                          # the grade level of the content, not the student's own grade
benchmarks = ["MA.6.AR.3.3"]       # only codes that scripts/lookup.py returned
theme = "classic"                  # how the pages look: classic, football or soccer. See reference/themes.md

[title]
en = "Scaling a recipe"
es = "Aumentar una receta"

[focus]                            # the gap this pack works on. Shown to the teacher only.
en = "Adds the same amount to both quantities when a ratio must stay the same."
es = "Suma la misma cantidad a las dos cantidades cuando la razón debe mantenerse."

[[problem]]
id = "p1"
level = "practice"                 # practice, stretch or challenge
answer = "6"                       # a whole number, a/b, a mixed number "1 2/5", a decimal "0.75", or words
show_as = "integer"                # optional: integer, fraction, mixed, decimal, money, percent, text
check = "answer = 2 * (9 // 3)"    # Python that works the answer out and stores it in answer
cross_check = '''
batches = sum(1 for eggs in range(3, 10, 3))
answer = batches * 2
'''

[problem.unit]                     # optional; printed after the answer
en = "cups"
es = "tazas"

[problem.text]
en = "A recipe uses 2 cups of flour for every 3 eggs. How many cups of flour go with 9 eggs?"
es = "Una receta usa 2 tazas de harina por cada 3 huevos. ¿Cuántas tazas de harina van con 9 huevos?"

[problem.hints]                    # exactly three in each language, from a nudge to nearly there
en = ["How many groups of 3 eggs are in 9 eggs?", "Each group of 3 eggs needs its own 2 cups of flour.", "There are 3 groups. What is 3 groups of 2 cups?"]
es = ["¿Cuántos grupos de 3 huevos hay en 9 huevos?", "Cada grupo de 3 huevos necesita sus propias 2 tazas de harina.", "Hay 3 grupos. ¿Cuánto son 3 grupos de 2 tazas?"]

[problem.solution]                 # optional: one way to solve it, for the key
en = "9 eggs is 3 groups of 3 eggs. Each group takes 2 cups, so 3 x 2 = 6 cups."
es = "9 huevos son 3 grupos de 3 huevos. Cada grupo lleva 2 tazas, así que 3 x 2 = 6 tazas."
```

## Rules the checker enforces

- Every problem needs `id`, `level`, `answer` and `check`. Ids must differ.
- A check must **work the answer out** from the numbers in the problem. `answer = 6` is refused.
- A check may use `Fraction`, `Decimal`, `math`, `itertools` and ordinary arithmetic. It may not
  import anything, open files, or use the network.
- Answers are compared exactly. Use `Fraction(3, 5)`, never `3 / 5`: a rounded number is refused.
- A `challenge` problem must have a `cross_check` that reaches the answer a different way:
  count every case, work backwards, or use the inverse operation. A copy of `check` is refused.
- `benchmarks` may only hold codes from the kit's map.
- `theme` must be a built-in theme, or a `[theme]` table as `reference/themes.md` shows.
- The key prints the answer from the checked value in the form `show_as` asks for. If the value
  cannot take that form (1/3 as a decimal), the pack is refused.

## Rules only you can keep

- **Original problems only.** Never reproduce or lightly reword a problem from a competition
  (MATHCOUNTS, AMC 8, Math Kangaroo, Math Olympiad and the like), a textbook or a website. Start
  from the benchmark and the gap, then choose your own situation and numbers.
- **One clear answer.** Read each problem as a student would. If two readings give different
  answers, rewrite it. The checker confirms the arithmetic, not the wording.
- **Hints never give the answer.** Hint 1 points at what to notice. Hint 2 names a first step.
  Hint 3 leaves only the last step.
- **No real people.** Use invented first names, varied, with no stereotypes. Never a student's name.
- **A theme is a world, not a costume.** If the pack has a theme, every problem happens in that
  world and every fact in it is true. `reference/themes.md` has the facts for each built-in theme.
- **Both languages say the same thing.** Write the Spanish as natural classroom Spanish, with the
  same numbers and units. Use the same numerals and decimal point in both.
- When a check and the stated answer disagree, find out which one is wrong by solving the problem
  a third way. Do not simply change the answer to match the check.

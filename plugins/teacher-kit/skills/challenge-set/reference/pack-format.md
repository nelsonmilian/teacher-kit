# How to write a pack

A pack is one TOML file holding a set of problems. `scripts/pack_file.py` checks its structure,
and `scripts/build_page.py` turns it into one page: worksheet, answer key and checks, and a lesson
if the teacher wanted one. The page runs every answer check each time it opens.

## A complete small pack

```toml
grade = 6                          # the grade level of the content, not the student's own grade ("K" is kindergarten, 912 high school)
benchmarks = ["MA.6.AR.3.3"]       # only codes that scripts/lookup.py returned
langs = ["en"]                     # the language the students read: any code, one or two. See "Languages" below

[theme]                            # any interest: here, baking. See reference/themes.md
base = "classic"
accent = "#8E3B5E"
accent2 = "#B5541C"
tint = "#FBEFF3"
font = "Baloo 2"
strip = "band"
emblem = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><polygon points="25,55 75,55 68,92 32,92" fill="#C98B4E"/><ellipse cx="50" cy="48" rx="30" ry="18" fill="#F7B6C8"/><circle cx="50" cy="26" r="7" fill="#C62828"/></svg>'
[theme.name]
en = "Baking"
[theme.levels.practice]
en = "Mix"
[theme.levels.stretch]
en = "Bake"
[theme.levels.challenge]
en = "Decorate"

[title]
en = "Scaling a recipe"

[focus]                            # the gap this pack works on. Shown to the teacher only.
en = "Adds the same amount to both quantities when a ratio must stay the same."

[example]                          # the worked example at the top of the worksheet: shows what is wanted
answer = "10"
check = 'return F(15, 3).mul(2);'      # checked like every problem
[example.unit]
en = "cups"
[example.text]
en = "A recipe uses 2 cups of flour for every 3 eggs. How many cups of flour go with 15 eggs?"
[example.steps]                    # two to five steps, the same method the lesson teaches
en = ['Write the ratio as a fraction: \(\frac{2}{3} = \frac{c}{15}\).', 'Find what turns 3 into 15: \(3 \times 5 = 15\).', 'Multiply the top by the same number: \(2 \times 5 = 10\).']

[[problem]]
id = "p1"
level = "practice"                 # practice, stretch or challenge
form = "direct"                    # what kind of problem it is. See "Forms" below
answer = "6"                       # a whole number, a/b, a mixed number "1 2/5", a decimal "0.75", or words
show_as = "integer"                # optional: integer, fraction, mixed, decimal, money, percent, text
check = 'return F(9, 3).mul(2);'   # JavaScript that works the answer out and returns it
trap = 'return 2 + (9 - 3);'       # the answer the gap gives: 6 more eggs, so 6 more cups. See "Traps" below
cross_check = '''
// A second way: count batches of 3 eggs until there are 9.
var cups = 0;
for (var eggs = 3; eggs <= 9; eggs += 3) { cups += 2; }
return cups;
'''

[problem.unit]                     # optional; printed after the answer
en = "cups"

[problem.text]
en = "A recipe uses 2 cups of flour for every 3 eggs. How many cups of flour go with 9 eggs?"

[problem.hints]                    # exactly three, from a nudge to nearly there
en = ["How many groups of 3 eggs are in 9 eggs?", "Each group of 3 eggs needs its own 2 cups of flour.", "There are 3 groups. What is 3 groups of 2 cups?"]

[problem.work]                     # what work to show, printed above the grid
en = "Make a ratio table and write the multiplier you used."

[problem.solution]                 # one way to solve it, step by step, for the key. Every checked problem has one
en = [
  '9 eggs is 3 groups of 3 eggs, because \(9 \div 3 = 3\).',
  'Each group takes 2 cups of flour, so \(3 \times 2 = {}\) cups.',      # {}: the key prints the checked answer here
]

[[problem]]
id = "p2"
level = "stretch"
form = "missing"
answer = "12"
check = 'return F(8, 2).mul(3);'
trap = 'return 3 + (8 - 2);'           # 6 more cups, so 6 more eggs
[problem.unit]
en = "eggs"
[problem.text]
en = "A big batch of the same recipe uses 8 cups of flour. How many eggs go in it?"
[problem.hints]
en = ["How many groups of 2 cups are in 8 cups?", "Each group of 2 cups needs its own 3 eggs.", "There are 4 groups. What is 4 groups of 3 eggs?"]
[problem.work]
en = "Make a ratio table from 2 cups and 3 eggs up to 8 cups."
[problem.solution]
en = [
  '8 cups is 4 groups of 2 cups, because \(8 \div 2 = 4\).',
  'Each group takes 3 eggs, so \(4 \times 3 = {}\) eggs. Adding 6 to both would give 9 eggs, too few for the flour.',
]

[[problem]]
id = "p3"
level = "challenge"
form = "compare"
answer = "Rosa"
show_as = "text"
check = 'return F(4, 6).gt(F(5, 8)) ? "Rosa" : F(5, 8).gt(F(4, 6)) ? "Theo" : "Same";'
cross_check = '''
// A second way: make both recipes for 24 eggs and compare the flour.
var rosa = 4 * (24 / 6), theo = 5 * (24 / 8);
return rosa > theo ? "Rosa" : theo > rosa ? "Theo" : "Same";
'''
[problem.text]
en = "Rosa's batter uses 4 cups of flour for 6 eggs. Theo's uses 5 cups of flour for 8 eggs. Whose batter has more flour for each egg? Answer Rosa, Theo or Same."
[problem.hints]
en = ["More flour in all does not mean more flour for each egg.", "Make both recipes for the same number of eggs.", "For 24 eggs, Rosa needs 16 cups. How many does Theo need?"]
[problem.work]
en = "Scale both recipes to the same number of eggs, then compare the flour."
[problem.solution]
en = [
  "Make both recipes for 24 eggs, which is a multiple of both 6 and 8.",
  'Rosa: 6 eggs times 4 is 24, so she needs \(4 \times 4 = 16\) cups of flour.',
  'Theo: 8 eggs times 3 is 24, so he needs \(5 \times 3 = 15\) cups of flour.',
  "For the same number of eggs, {} uses more flour.",
]
```

## Languages

Write the pack in the language the students read. Teacher Kit can write the pack in any language. `langs` lists it
by its code: `en`, `es`, `ht` (Haitian Creole), `pt` (Portuguese), `vi` (Vietnamese), `ar`, `zh` and so on.
Without `langs`, a pack is in English.

- **One language** is the usual case. Every text table has one line, keyed by that code.
- **Two languages side by side,** such as `langs = ["en", "ht"]`, for a student learning English who reads
  both. Every text table then has both lines, and the page can show either one or both side by side.
- **The words the sheet prints itself** (Name, Date, Answer, Hint, the level names and so on) come with the
  kit in English and Spanish. For any other language, write them in a `[words.<code>]` table.
  `pack_file.py` lists any that are missing:

```
[words.ht]
language = "Kreyòl ayisyen"        # the name on the page's language button
worksheet = "Fèy egzèsis"
key = "Repons yo"
name = "Non"
date = "Dat"
answer = "Repons"
hint = "Endis"
gap = "Sa fèy sa a travay"
grade = "Kontni klas {}"           # {} is where the grade number goes
highSchool = "Kontni lekòl segondè"
kindergarten = "Kontni jadendanfan" # only when the pack's grade is "K": kindergarten has a name, not a number
benchmarks = "Referans B.E.S.T. Florid"
solution = "Yon fason pou rezoud li"
glance = "Repons yo an rezime"
example = "Men kijan"              # the heading of the worked example
showWork = "Montre travay ou:"
directions = "Montre travay ou nan griy ki anba chak pwoblèm."
confirmed = "Yon pwogram kalkile epi verifye chak repons lè paj la louvri."
practice = "Pratik"                # the three levels, and the score box, unless the theme names them
stretch = "Yon ti pa anplis"
challenge = "Defi"
score = "Pwen"
theme = "Klasik"                   # the look's name, unless the theme names it
trap = "Ak erè a"                  # on the key, before the answer the gap gives
lookFor = "Sa pou w chèche"        # these two only when the pack has an open problem: the heading on the key,
notChecked = "Pa gen pwogram ki ka verifye repons sa a. Li rezònman elèv la."   # and the sentence under it
```

Write each language as a fluent teacher in it would: natural classroom language, the same numbers and
units, and the words students there use for the math. Tell the teacher which languages were written by
you and not yet read by a fluent speaker.

## How many problems, and what mix

Six is the usual set: three `practice`, two `stretch` and one `challenge`. Ask the teacher if they want
a different number or mix.

- **A pack aimed at a gap,** one with `[focus]`, needs at least one problem at each level, rising from
  `practice` (the idea used directly) through `stretch` (an extra step or an awkward number) to
  `challenge` (reasoning about the idea itself). Two of its problems at least need a trap.
- **A challenge set** aims at no gap: leave out `[focus]`. Its problems may all be `challenge`.

## Forms

Every problem names its `form`: the kind of question it asks. Asking the same idea in different
forms shows whether a student has the idea or only a routine. A set uses at least three different
forms (or as many as it has problems, if fewer than three).

| `form` | The problem asks the student to | Example |
| --- | --- | --- |
| `direct` | use the idea straight on | 3/5 + 4/5 = ? |
| `missing` | find a missing number | 1/4 + ? = 5/8 |
| `backwards` | start from the result and work back to the start | after cutting off 7/8 ft, 1 5/8 ft is left: how long was it? |
| `compare` | say which is more, or whether two are the same | whose paint is the darker blue? |
| `mistake` | find out whether someone's work is right, and fix it | Diego says 23 × 4 = 812. Is he right? |
| `always` | say whether something is always, sometimes or never true | is a fraction times a whole number always bigger? |
| `cases` | count or list every case | how many pairs of ninths add to 1 1/9? |
| `most` | find the largest or the smallest possible | the most paint that can be mixed in that shade |
| `pattern` | find the rule and use it | the 10th figure in a growing pattern |

The Checks tab lists each problem's form.

## Traps

A trap is a check for the wrong answer: JavaScript that works out the answer a student **with the
gap** would give, the same way they would. The page runs it with the other checks and confirms it
differs from the right answer. If it does not, the problem cannot show whether the gap has closed,
and the page says so: change the numbers until the gap leads somewhere else.

```
trap = 'return F(3 + 4, 5 + 5);'      # adds the denominators too: 3/5 + 4/5 = 7/10
trap = 'return 3 + (20 - 4);'         # adds the same 16 to both parts of the ratio
```

The answer key prints what each trap gives under the right answer ("The gap gives: 7/10"), so the
teacher knows what that answer means when it turns up. A trap may not simply write the wrong answer
down, as with checks.

## Show what is wanted

The worksheet shows students what work is wanted. Two parts of a pack do that:

- **`[example]`, the worked example** at the top of the worksheet: a problem like the others, solved
  step by step with the method the lesson teaches, two to five steps, ending in its answer. Its
  answer is checked by code like every problem's. Make it easier than the practice problems, and
  never the same numbers as any of them.
- **`work` on every problem:** one short line saying what to show in the grid, such as "Make a
  ratio table", "Draw a tape diagram" or "Write the percent as a fraction first". Ask for the work
  that shows whether the gap has closed.

A sheet for trying a problem before being shown how has no worked example. When the teacher wants that, write
`example = false` with the pack's own settings, before the first table, and leave `[example]` out. A pack that
has neither is refused, so that a missing example is a choice and not an oversight.

## One way to solve it

Every problem with an answer has a solution for the key: `[problem.solution]`, one to eight steps in each
language. The key prints it under the hints, numbered. The worksheet never shows it.

The hints and the solution do different jobs. A hint is what to say to a student who is stuck, and it never gives
the answer. The solution is the whole working, written for the teacher, so that a wrong response can be compared
with it line by line.

- Write one move in each step, with its numbers: what is done and what it gives.
- Use the method the pack teaches, the one the worked example and the hints use.
- Where the problem asks for a list or a count, write the list out.
- The last step states the answer, and it states it as `{}`. The key prints the checked answer there, in the form
  it prints it everywhere else but without its unit, so the solution cannot end on a different answer. Write the
  unit after it yourself: `'so \(5 \times 3 = {}\) scoops of blue.'`
- In the words, and in math that ends `= {}`, the answer is printed in the accent colour. Anywhere else in math
  it is written in place: `\sqrt{}` is the root of the answer.
- In a pack aimed at a gap, the last step can go on to say what the gap would give and why that cannot be right.

No program reads the steps before the answer. Work each line out, and check that the steps lead to the answer the
`check` returns. An open problem has no `solution`: its `look_for` lines do that job.

## A solution to study, finish or correct

A problem can show a solution on the sheet, under its text. Give it `steps`, one to eight lines in each language:

```
[problem.steps]
en = [
  "3 fifths and 4 fifths are ___ fifths.",
  "7 fifths is 1 whole and ___ fifths.",
]
```

Three or more underscores are a blank to write on. That gives three kinds of problem:

- **A solution to study.** Every step is there. The problem asks about it: an open problem can ask why a step is
  allowed, or a checked one can ask for the same method on new numbers.
- **A solution to finish.** Some steps have blanks. Later problems can leave more blank.
- **A solution to correct.** One step is wrong. The text says plainly that the work has a mistake, and asks where
  it is or what the right answer is. Its form is `mistake`.

The key prints the same steps. When they have blanks or a mistake, give the key the finished solution too, so the
teacher sees what goes in each blank or how the wrong step should read. `key_steps` has the same form as `steps`,
with no blank left in it, and the key prints it in place of `steps`:

```
[problem.key_steps]
en = [
  "3 fifths and 4 fifths are 7 fifths.",
  "7 fifths is 1 whole and 2 fifths.",
]
```

No program reads `steps` or `key_steps`. Work each line out, and make the last line agree with the problem's `check`.

## Open problems

Some questions have no one answer a program can work out: explain why, draw one, give an example of your own, say
whether something is always true. Mark such a problem `open = true`. It has no `answer`, `check`, `cross_check`,
`trap`, `show_as` or `unit`. It has `look_for` in their place: one to four lines in each language saying what a
strong response shows. Everything else is as for any problem: `id`, `level`, `form`, text, three hints, a `work`
line, and a `figure` or `steps` if wanted.

```
[[problem]]
id = "p5"
level = "stretch"
form = "always"
open = true

[problem.text]
en = "Is the sum of two fractions always more than each of them? Explain how you know."

[problem.look_for]
en = [
  "Tries more than one pair of fractions.",
  "Says that adding an amount more than zero always makes more.",
]
```

On the worksheet an open problem gets more room and no answer line. On the key it gets its `look_for` lines and a
sentence saying that no program checked it. The Checks tab lists it as open, and it is not counted among the
answers confirmed. `look_for` is your own writing: say so when you hand the pack over. A trap needs an answer, so
in a pack with `[focus]` the two problems with traps are checked ones.

## Pictures

A problem about something that can be seen can show it. Give the numbers and the page draws the picture: on the
worksheet, on the key and in the worked example. Nobody draws it by hand. A problem takes one `figure`. A narrow
picture sits beside the space to work in, and a wide one, such as a number line, goes above it.

**A box**, a rectangular prism.

```
figure = { box = [5, 2, 3] }                      # [length, width, height], whole numbers from 1 to 20
figure = { box = [5, 2, 3], fill = "full" }       # with the lines between its unit cubes
figure = { box = [5, 3, 4], fill = "layer" }      # only the bottom layer of unit cubes
figure = { box = [4, 3, "?"], fill = "layer" }    # the height is what the problem asks for: drawn open
```

**A flat shape**, from its corners in order round the shape. A corner is `[across, up]`, each from 0 to 24, in
whole numbers or halves. The shape is drawn to scale.

```
figure = { shape = [[0, 0], [6, 0], [6, 2], [4, 2], [4, 5], [0, 5]], grid = true }       # on unit squares to count
figure = { shape = [[0, 0], [6, 0], [6, 4], [0, 4]], sides = ["6 cm", "4 cm", "", ""] }  # a label for each side
figure = { shape = [[0, 0], [5, 0], [5, 3], [0, 3]], sides = ["5 m", "?", "", ""] }      # "?" for the side asked for
figure = { shape = [[0, 0], [8, 0], [3, 4]], sides = ["8 cm", "", ""], dashed = [[3, 0, 3, 4, "4 cm"]] }   # a height
```

`sides` gives one label for every side, starting with the side from the first corner to the second; `""` leaves a
side bare. `dashed` adds up to four dashed lines, each `[across, up, across, up]` with a label if wanted: a height,
or the cut that splits a shape into two. On a `grid` a student can count any length, so leave the grid off when a
length is what the problem asks for.

**A number line.**

```
figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2] }                      # a tick every quarter, three numbered
figure = { line = [-5, 5] }                                                       # a tick at each whole number
figure = { line = [0, 1], step = "0.1", labels = "all" }                          # every tick numbered
figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2], points = ["3/4", ["1 1/2", "A"]] }   # two dots, one named
figure = { line = [0, 10], labels = "all", hops = [[2, 5, "+3"], [5, 4, "-1"]] }  # arcs from one number to another
```

Write a number on a line as a whole number, or in quotes as `"3/4"`, `"1 1/2"` or `"0.25"`, so that it is read
exactly. `step` is how far apart the ticks are (1 when left out) and cuts the line into at most 40 steps. `labels`
lists the ticks to number, and each prints as it is written, so `"2/4"` stays 2/4. Left out, the two ends are
numbered. `points` is up to 6 dots, each a number or `[number, name]`. `hops` is up to 12 arcs, each `[from, to]`
with a label if wanted.

**A strip diagram**, also called a tape diagram or a bar model.

```
figure = { strip = [{ parts = [[12, "12"], [18, "?"]], total = "30" }] }
figure = { strip = [{ name = "flour", parts = [[2, "2"], [2, "2"]], total = "4" }, { name = "eggs", parts = [[3, "3"], [3, "?"]] }] }
```

One to three rows of 1 to 12 parts. A part is `[size, label]`. The size sets how long the part is drawn and is not
printed. Every row is drawn to one scale, so two rows can be compared. `name` goes at the left of its row, and
`total` over a bracket above it.

**A shaded fraction**, on a bar or a circle cut into equal parts.

```
figure = { shaded = "3/5" }                    # a bar in 5 equal parts, 3 of them shaded
figure = { shaded = "3/8", as = "circle" }     # 3 of 8 slices
figure = { shaded = "7/4" }                    # more than one whole runs on into a second bar; at most 4 wholes
figure = { shaded = ["1/2", "2/4"] }           # up to four, one under the other on wholes of one size, to compare
figure = { shaded = "0/8" }                    # nothing shaded: the student does the shading
```

A whole has at most 24 parts.

**A table.**

```
figure = { table = [["cups", 2, 4, 6], ["eggs", 3, 6, "?"]] }                  # names down the left side
figure = { table = [["x", "y"], [1, 4], [2, 8], [3, ""]], headers = "top" }    # names across the top
```

2 to 6 rows of 2 to 10 cells. `""` is an empty cell for the student to fill in. A fraction in a cell is typeset.

**The picture on the key.** When the work a problem asks for is a picture to finish or to draw, give the key the
finished one, so the teacher sees how the work should look. `key_figure` takes any picture `figure` takes, and the
key draws it in place of the worksheet's. A problem with no `figure` can still have one, for a picture the student
draws from nothing.

```
figure = { shaded = ["0/5", "0/5"] }                                               # the worksheet: two bars to shade
key_figure = { shaded = ["3/5", "4/5"] }                                           # the key: shaded as it should be
key_figure = { table = [["cups", 2, 4, 6], ["eggs", 3, 6, "{}"]] }                 # the empty cell, filled in
key_figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2], hops = [["3/4", "1 1/4", "+1/2"]], points = [["1 1/4", "{}"]] }
key_figure = { strip = [{ parts = [[3, "3"], [3, "3"], [3, "3"]], total = { en = "{} eggs", es = "{} huevos" } }] }
```

`{}` in a label is where the answer goes. The key prints the checked answer there, in the form it prints it
everywhere else but without its unit, and in the accent colour. Use it wherever the answer itself shows in the
picture, so that the picture cannot disagree with the key. Every other label of a `key_figure` is your own
writing, and no program checks it. `{}` is refused in a worksheet's `figure`, and in the `key_figure` of an open
problem, which has no checked answer.

Put `figure` with the problem's own settings, before `[problem.text]` and the other tables, and use the numbers
the text and the check use. No program compares a picture with its problem, so read the two against each other.
Never let a picture give the answer away: write `"?"` where the answer would be printed, and leave the picture out
when any picture drawn would be an answer ("how many different boxes can you build?").

A label is a few characters: 12 on a shape, a line or a strip, 16 for a row's name or total, 30 in a table. A
number, a letter or `"?"` reads the same in every language. Give words in each of the pack's languages, and each
sheet prints its own:

```
figure = { table = [[{ en = "cups", es = "tazas" }, 2, 4], [{ en = "eggs", es = "huevos" }, 3, "?"]] }
```

These are all the pictures the page draws for a problem. It draws no graph on axes, no angle, no circle with its
radius and no picture of a thing such as a coin or a clock. Do not promise one.

## Math in the text

- Write math between `\(` and `\)`: `\(3 \times 2 = 6\)`, `\(\frac{3}{4} = \frac{n}{20}\)`, `\(x^2 = 49\)`.
  It is typeset as proper math on the page.
- A plain fraction such as `3/5` or `1 2/5` is typeset on its own. Use `\(\times\)` and `\(\div\)`
  for times and divide, never the letter x.
- **Any text with a backslash goes in single quotes**, `'...'`, or triple single quotes for several
  lines. In double quotes TOML reads `\f`, `\t` and `\b` as control characters, so `"\frac"` would
  silently become nonsense. `pack_file.py` refuses a pack where that has happened.
- Do not use `p` as a letter in an equation. The animation engine draws the italic p wrongly.

## The checks

A check is JavaScript that **works the answer out** from the numbers in the problem and returns it.

| You can use | For |
| --- | --- |
| `F(3, 5)` | the fraction 3/5, exact. `F(7)` is 7. |
| `.add(x)` `.sub(x)` `.mul(x)` `.div(x)` | arithmetic on fractions, giving a new fraction |
| `.eq(x)` `.lt(x)` `.gt(x)` `.le(x)` `.ge(x)` | comparing exactly |
| `range(a, b)` | the whole numbers a, a+1, ... b-1, for counting every case |
| `sum(list)` | adding a list |
| loops, `if`, plain whole-number arithmetic | anything else |

- A check must `return` the answer: a whole number, a fraction made with `F`, or a word.
  `return 7 / 5` is refused, because 1.4 is not exact. Write `return F(7, 5)`.
- `return 6` and `return F(7, 5)` are refused: a check has to work the answer out, not write it down.
- A `challenge` problem needs a `cross_check` that reaches the answer a different way: count every
  case, work backwards, or use the inverse operation. A copy of `check` is refused.
- A check cannot fetch anything or touch the page. It runs in a worker and is stopped after 5 seconds.

## Rules the page and the scripts enforce

- Every problem needs `id`, `level` and `form`, and `answer` and `check` unless it is open. Ids must differ.
- An open problem (`open = true`) needs `look_for` and may not have an answer, a check, a trap, `show_as` or `unit`.
- A set uses at least three different forms, or one per problem when it has fewer than three.
- A pack with `[focus]` has a problem at each level, and at least two problems with a trap.
  Every trap gives a different answer from the right one.
- Every problem has text, a `work` line and exactly three hints in each of the pack's languages.
- Every problem with an answer has a `solution` of one to eight steps in each language, and its last step has
  `{}` where the answer goes. An open problem has none.
- The pack has a worked example with text and two to five steps in each language, and its answer checks.
  Or it says `example = false`.
- A problem's `steps` are one to eight lines in each language. Its `key_steps`, if it has them, are the same,
  go with `steps`, and have no blank left in them.
- `langs` is one or two language codes. A language other than English or Spanish has a complete `[words.<code>]`
  table, with `lookFor` and `notChecked` as well when the pack has an open problem.
- `benchmarks` may only hold codes from the kit's map.
- A `figure` or a `key_figure` names one picture the kit draws, with numbers in the ranges the Pictures section gives.
- `theme` is one of the ready-made looks (`classic`, `football`, `soccer`), or a `[theme]` table for
  any interest, as `reference/themes.md` shows. Its picture may only use simple shapes.
- The key prints the answer from the checked value in the form `show_as` asks for. If the value
  cannot take that form (1/3 as a decimal), the check fails.
- If any answer is not confirmed, the page hides the worksheet and the key and says which one failed.

## Rules only you can keep

- **Original problems only.** Never reproduce or lightly reword a problem from a competition
  (MATHCOUNTS, AMC 8, Math Kangaroo, Math Olympiad and the like), a textbook or a website. Start
  from the benchmark and the gap, then choose your own situation and numbers.
- **One clear answer.** Read each problem as a student would. If two readings give different
  answers, rewrite it. The checker confirms the arithmetic, not the wording.
- **Hints never give the answer.** Hint 1 points at what to notice. Hint 2 names a first step.
  Hint 3 leaves only the last step.
- **The solution shows all the work.** A teacher reading it should not have to work anything out. Only the
  answer at its end is checked by a program, so every step before it is yours to get right.
- **No real people.** Use invented first names, varied, with no stereotypes. Never a student's name.
- **A theme is a world, not a costume.** If the pack has a theme, every problem happens in that
  world and every fact in it is true. `reference/themes.md` has the facts for each built-in theme.
- **Two languages say the same thing.** When a pack has two, both lines of every text give the same
  problem with the same numbers and units, each in natural classroom language.
- When a check and the stated answer disagree, find out which one is wrong by solving the problem
  a third way. Do not simply change the answer to match the check.

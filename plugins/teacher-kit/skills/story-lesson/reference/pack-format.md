# How to write a pack

A pack is one TOML file holding a set of problems. `scripts/pack_file.py` checks its structure,
and `scripts/build_page.py` turns it into one page: worksheet, answer key and checks, and a lesson
if the teacher wanted one. The page runs every answer check each time it opens.

## A complete small pack

```toml
grade = 6                          # the grade level of the content, not the student's own grade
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

[problem.solution]                 # optional: one way to solve it, for the key
en = '9 eggs is 3 groups of 3 eggs. Each group takes 2 cups, so \(3 \times 2 = 6\) cups.'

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

The worksheet always shows students what work is wanted. Two parts of every pack do that:

- **`[example]`, the worked example** at the top of the worksheet: a problem like the others, solved
  step by step with the method the lesson teaches, two to five steps, ending in its answer. Its
  answer is checked by code like every problem's. Make it easier than the practice problems, and
  never the same numbers as any of them.
- **`work` on every problem:** one short line saying what to show in the grid, such as "Make a
  ratio table", "Draw a tape diagram" or "Write the percent as a fraction first". Ask for the work
  that shows whether the gap has closed.

## Pictures of boxes

A problem about a box, a rectangular prism, should show it. Give the measurements and the page draws it on the
worksheet beside the space to work in, and on the key beside the answer. The worked example takes one too.

```
figure = { box = [5, 2, 3] }                      # [length, width, height], whole numbers from 1 to 20
figure = { box = [5, 2, 3], fill = "full" }       # with the lines between its unit cubes
figure = { box = [5, 3, 4], fill = "layer" }      # only the bottom layer of unit cubes
figure = { box = [4, 3, "?"], fill = "layer" }    # the height is what the problem asks for: drawn open
```

Put `figure` with the problem's own settings, before `[problem.text]` and the other tables, and use the numbers
the text and the check use. Never let a picture give the answer away: write `"?"` for a height the problem asks
for, and leave the picture out when any box drawn would be an answer ("how many different boxes can you build?").

Boxes are the only pictures the page draws for a problem.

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

- Every problem needs `id`, `level`, `form`, `answer` and `check`. Ids must differ.
- A set uses at least three different forms, or one per problem when it has fewer than three.
- A pack with `[focus]` has a problem at each level, and at least two problems with a trap.
  Every trap gives a different answer from the right one.
- Every problem has text, a `work` line and exactly three hints in each of the pack's languages.
- The pack has a worked example with text and two to five steps in each language, and its answer checks.
- `langs` is one or two language codes. A language other than English or Spanish has a complete `[words.<code>]` table.
- `benchmarks` may only hold codes from the kit's map.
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
- **No real people.** Use invented first names, varied, with no stereotypes. Never a student's name.
- **A theme is a world, not a costume.** If the pack has a theme, every problem happens in that
  world and every fact in it is true. `reference/themes.md` has the facts for each built-in theme.
- **Two languages say the same thing.** When a pack has two, both lines of every text give the same
  problem with the same numbers and units, each in natural classroom language.
- When a check and the stated answer disagree, find out which one is wrong by solving the problem
  a third way. Do not simply change the answer to match the check.

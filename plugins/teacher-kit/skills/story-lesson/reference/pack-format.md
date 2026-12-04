# How to write a pack

A pack is one TOML file holding a set of problems. `scripts/pack_file.py` checks its structure,
and `scripts/build_page.py` turns it into one page: worksheet, answer key and checks, and a lesson
if the teacher wanted one. The page runs every answer check each time it opens.

## A complete small pack

```toml
grade = 6                          # the grade level of the content, not the student's own grade ("PK" is pre-K, "K" kindergarten, 912 high school)
benchmarks = ["MA.6.AR.3.3"]       # only codes that scripts/lookup.py returned. Any other standard: see "Standards" below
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

## Standards

A pack says which standards it works to. The page prints them at the foot of each sheet and on the key.

- **Florida's B.E.S.T. mathematics, kindergarten to high school.** `benchmarks` lists the codes. The kit holds
  that list, so use only codes `scripts/lookup.py benchmark` returned: the checker refuses any other.
- **A standard from anywhere else:** another state's, Common Core, a pre-K framework, another country's
  curriculum, a district's pacing guide, a school's own goal. Give each one in a `[[standard]]` table, one to six
  of them, below the settings at the top of the pack:

```toml
[[standard]]
code = "K.CC.B.4"                  # as its own document writes it. Leave out when the standard has no code
from = "Common Core State Standards for Mathematics"   # whose standard it is
text = "Understand the relationship between numbers and quantities; connect counting to cardinality."
```

The kit holds no list of these, so no program checks one, and the page prints it as given. Take the code and the
wording from the teacher or from the document they give you, and never write one from memory: a code that looks
right and is wrong sends the teacher to the wrong standard. When the teacher only describes what they need
("our district wants counting to 20 by winter"), leave `code` out and put their words in `text`. `text` is the
standard's own wording, or the teacher's summary of it, in at most 600 characters.

Florida's standards for four-year-olds come with the kit. `scripts/lookup.py benchmark WORDS --grade PK` prints
them, with the name of their document for `from`. They are not B.E.S.T. benchmarks, so they go in `[[standard]]`.

A pack can have `benchmarks`, `[[standard]]` tables, both, or neither. In a language other than English or
Spanish, a pack with a `[[standard]]` also gives the word `standards`, the heading on the key, in `[words.<code>]`.

Whatever the standard, start from its own words: what does it ask the child to do (count out, compare, sort,
name, measure, build, draw, explain)? Then choose the tools that let a child do that.
`reference/from-a-standard.md` goes through it, act by act.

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
# preK = "Kontni preskolè"          # only when the pack's grade is "PK"
# forAdult = "Pou granmoun nan"     # only on a young sheet with a line for the adult. See "A sheet for young children"
benchmarks = "Referans B.E.S.T. Florid"
# standards = "Estanda yo"          # only when the pack has a [[standard]] table. See "Standards"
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
# These only when the pack has an [[activity]]: the card's name and its headings. See "Things to do and things to print"
# activity = "Kat aktivite"
# goal = "Sa li pratike"
# need = "Sa ou bezwen"
# how = "Sa pou fè"
# ask = "Mande"
# watch = "Gade epi koute"
# easier = "Pou fè l pi fasil"
# harder = "Pou fè l pi difisil"
# minutes = "Anviwon {} minit"      # {} is where the number goes
# These two only when the pack has a [[material]]: the tab's name, and the line over cards to cut apart
# materials = "Pou enprime"
# cutOut = "Koupe sou liy pwentiye yo."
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

**A solid that is not a box**: a cylinder, a cone, a sphere, a pyramid, or a prism on a triangle. Give its
measurements and the page draws it in proportion and writes each one on it.

```
figure = { solid = "cylinder", radius = 3, height = 8, unit = "cm" }               # the radius across its top, the height beside it
figure = { solid = "cylinder", diameter = 6, height = "?" }                        # "?" for the measurement the problem asks for
figure = { solid = "cone", radius = 3, height = 4, slant = 5, unit = "cm" }        # the height runs inside, so it is measured beside the cone
figure = { solid = "sphere", radius = "2.5", unit = "in" }                         # or diameter = 5
figure = { solid = "pyramid", base = 6, height = 4, slant = 5, unit = "m" }        # a square base, 6 on a side
figure = { solid = "pyramid", base = [8, 6], height = 5 }                          # a base 8 long and 6 wide
figure = { solid = "prism", base = 6, height = 4, length = 10, unit = "ft" }       # a triangle 6 wide and 4 high, running back 10
```

| Solid | Takes |
| --- | --- |
| `"cylinder"` | `radius` or `diameter`, and `height` |
| `"cone"` | `radius` or `diameter`, and `height`; `slant` if wanted |
| `"sphere"` | `radius` or `diameter` |
| `"pyramid"` | `base`, the side of a square base or `[length, width]`, and `height`; `slant` if wanted |
| `"prism"` | `base` and `height` of its triangle, and `length`, how far it runs back |

Write a measurement as a whole number, or in quotes as `"2.5"` or `"1/2"`. Give `radius` or `diameter`, whichever
the problem states, and the picture draws that one. `unit` is written after every number. One measurement can be
`"?"`: it is labelled "?" and drawn at a middling size, because the page does not know it. `slant` is the slant
height, from the tip straight down a side to the edge of the base (on a pyramid, to the middle of its front edge).
It has to be the one the other measurements make, to the nearest tenth: a radius of 3 and a height of 4 make a
slant of 5, and the kit refuses any other. Edges on the far side are dashed. A solid is drawn in proportion as
far as 5 to 2: a very tall or very flat one is drawn less so, with its true numbers on it.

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
figure = { line = [-5, 5], labels = "all", shade = [[3, "right", "open"]] }       # x > 3: a hollow dot at 3 and a ray to the right
figure = { line = [-5, 5], labels = "all", shade = [[-1, 3, "open", "closed"]] }  # -1 < x ≤ 3: hollow at -1, filled at 3
figure = { line = [0, 10], labels = "all", shade = [[2, "left"], [7, "right"]] }  # x ≤ 2 or x ≥ 7
```

Write a number on a line as a whole number, or in quotes as `"3/4"`, `"1 1/2"` or `"0.25"`, so that it is read
exactly. `step` is how far apart the ticks are (1 when left out) and cuts the line into at most 40 steps. `labels`
lists the ticks to number, and each prints as it is written, so `"2/4"` stays 2/4. Left out, the two ends are
numbered. `points` is up to 6 dots, each a number or `[number, name]`. `hops` is up to 12 arcs, each `[from, to]`
with a label if wanted. `shade` draws up to 3 parts of the line heavy, as for an inequality. A ray is
`[number, "left"]` or `[number, "right"]` and runs on to the arrowhead at that end of the line. A stretch is
`[from, to]`. An end is a filled dot, which says the number is part of it, or a hollow dot when the part says
`"open"`. A ray takes one such word and a stretch takes two or none. Leave `shade` off the worksheet and put it in
`key_figure` when the student is to draw it.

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

**A bar graph**, drawn from its data.

```
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]] }                             # a bar for each name, on a scale that counts in ones
figure = { bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", 0]], step = 10, top = 50, title = "Books read", axes = ["Day", "Books"] }
figure = { bar_graph = [["0-9", 3], ["10-19", 6], ["20-29", 4]], joined = true }             # bars that touch: a histogram
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]], flat = true, axes = ["Pet", "Children"] }   # on its side
figure = { bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], step = 5, legend = ["Grade 3", "Grade 4"] }      # two bars to a name
```

2 to 8 bars, each `[name, number]`, the number a whole number. `step` is what each line of the scale counts, 1
when left out, and a bar may end between two lines: 35 on a scale of tens. `top` is the number the scale ends on,
a whole number of steps and at least the tallest bar. Left out, it is the first line at or above the tallest bar.
A scale has at most 12 lines, so choose a `step` to suit the data. A bar of 0 is not drawn, which leaves it for the
student to draw, and when every bar is 0 the graph needs `top`. `title` goes over the graph. `axes` names its two
sides, `[what the bars are, what the scale counts]`. `joined = true` makes the bars touch, for a histogram: name
each bar with its interval. Keep the names short, because every bar is as wide as the longest name.

`flat = true` lays the bars on their side: they run from one line at the left, the names go down that side and
the scale runs along the bottom. For two or three bars to a name, give every name that many numbers, as in
`["Mon", 20, 15]`, and a `legend` that names each in turn. The bars of a name stand side by side, the first light,
the second dark and the third white, so they can be told apart on a printer with no colour. Such a graph has at
most 12 bars in all.

**A line plot**, also called a dot plot: a mark over a number line for every value in the data.

```
figure = { line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }                               # one X for each value, stacked where a number repeats
figure = { line_plot = ["1/2", "1/2", "3/4", 1, "1 1/4"], scale = [0, 2], step = "1/4", title = "Leaf lengths (in)" }
figure = { line_plot = [], scale = [0, 10] }                                                 # no data: the student draws the marks
```

Up to 40 values, each a number written as on a number line: `3`, `"3/4"`, `"1 1/2"`, `"0.25"`. `scale` is where
the number line starts and ends, and it is always given. `step` cuts it into at most 24 steps, each one numbered,
and is 1 when left out. Every value sits on a step, and at most 10 marks stand over one number. `title` goes over
the plot. An empty list keeps room above the line for the student's own marks.

**A circle graph**, drawn from its data: each part is as large as its share of the total.

```
figure = { circle_graph = [["dogs", 6], ["cats", 4], ["fish", 2]] }                          # each part with its name and its number
figure = { circle_graph = [["walk", 50], ["bus", 30], ["car", 20]], numbers = false, title = "How we get to school" }
```

2 to 8 parts, each `[name, number]`, a whole number from 1 up. The first part starts at the top and the rest
follow clockwise, each in a colour of its own. Beside each part is its name and its number. `numbers = false`
leaves the numbers off, for a question about which part is largest or what share a part is. `title` goes over
the graph. For percents, give numbers that add to 100 and put the percent sign in the question. A circle graph
needs a colour printer to read well.

**A box plot**, from its five numbers, over a number line.

```
figure = { box_plot = [2, 5, 7, 9, 12], scale = [0, 14], step = 2 }                          # least, first quarter, median, third quarter, greatest
figure = { box_plot = ["1.5", "2.5", 3, "4.5", 6], scale = [0, 6], title = "Hours of reading" }
```

`box_plot` is `[least, first quarter, median, third quarter, greatest]`, in order. `scale`, `step` and `title` are
as for a line plot, and a value need not sit on a step. Work the five numbers out from the data by running code.

**A plane with two axes**, for points, lines and curves.

```
figure = { plane = [[0, 10], [0, 10]] }                                                      # the first quadrant, empty, to plot on
figure = { plane = [[-5, 5], [-5, 5]], points = [[2, 3, "A"], [-4, 1, "B"], [0, -2]] }       # four quadrants, and three points, two of them named
figure = { plane = [[0, 10], [0, 50]], step = [1, 5], axes = ["Hours", "Miles"], lines = [[0, 0, 2, 10]] }
figure = { plane = [[-4, 4], [-5, 5]], curves = [{ poly = [-4, 0, 1] }], segments = [[-2, 0, 2, 0]] }
figure = { plane = [[-4, 4], [-2, 6]], curves = [{ through = [[-4, 4], [0, 0], [4, 4]] }] }  # straight pieces through points: y = |x|
```

`plane` is `[[x from, x to], [y from, y to]]`, whole numbers. The axes cross at 0 when 0 is on the plane, and
run along its left and bottom edges when it is not. `step = [x step, y step]` is what each line of the grid
counts along each axis, `[1, 1]` when left out, and each axis has at most 20 steps. Every square of the grid is
one step each way, so with `step = [1, 5]` a line that looks as steep as 1 rises 5. `axes` names the axes, `x` and
`y` when left out.

| On a plane | What it is |
| --- | --- |
| `points = [[2, 3, "A"], [0, -2]]` | Up to 12 dots, each `[x, y]` or `[x, y, name]`. A number that is not whole goes in quotes: `"1/2"`, `"2.5"`. |
| `segments = [[-2, 0, 2, 0]]` | Up to 12 straight pieces, each `[x1, y1, x2, y2]`, from one point to another: the sides of a shape, a distance. |
| `lines = [[0, 0, 2, 10]]` | Up to 4 lines, each through the two points given and drawn on to the edges of the plane, with an arrowhead at each end. |
| `curves = [{ poly = [-4, 0, 1] }]` | Up to 3 curves. `poly` is a polynomial from its 2 to 5 numbers, the constant first: `[-4, 0, 1]` is y = -4 + 0x + 1x², and `[1, 2]` is y = 1 + 2x. `through` is 2 to 60 points joined in turn by straight pieces: an absolute value, a graph in steps, or any other curve from points you have worked out. No part of a curve is drawn outside the plane. |

Work the points of a `through` curve out by running code, never in your head. A scatter plot is a plane with
`points` and names for its `axes`.

The pictures below are the ones the early years use most, from kindergarten up.

**Objects to count.**

```
figure = { objects = 7 }                           # seven counters in a row; more than ten start a second row
figure = { objects = 14, row = 5 }                 # in rows of five
figure = { objects = [4, 3] }                      # two groups, one under the other, lined up to match one to one
figure = { objects = [4, 4, 4], as = "star" }      # equal groups make an array: three rows of four stars
figure = { objects = 9, scatter = true }           # spread about, not in rows
figure = { objects = [3, 5, 2], as = ["circle", "star", "square"], scatter = true }    # mixed together, to sort and count
figure = { objects = 7, crossed = 2 }              # the last two crossed out: 7 take away 2
figure = { objects = 4, as = "frog" }              # four frogs: a small picture of a real thing
figure = { objects = 5, as = "red circle" }        # in a colour you name
figure = { objects = [3, 2], as = ["big blue fish", "small yellow duck"] }    # big or small, to sort and compare by size
```

A group is 1 to 20 objects, and a list is two to five groups. `as` is what to draw, `circle` when left out; one
for every group, or a list with one for each. `row` is how many of one group go in a row, from 2 to 10. `scatter`
spreads at most 20 objects about, in the same places on the worksheet and on the key, with all the groups mixed
together. `crossed` crosses out the last objects of one group.

**The things a picture can draw.** `as` names a thing, with a colour before it if you want one, and `big` or
`small` before that: `"star"`, `"red apple"`, `"big blue fish"`.

- Flat shapes: `circle`, `square`, `rectangle`, `oval`, `heart`, `triangle`, `diamond` (a rhombus on its corner),
  `trapezoid`, `pentagon`, `hexagon`, `octagon`, `star`.
- Solids, as small pictures to name and sort: `sphere`, `cube`, `cone`, `cylinder`.
- Real things: `apple`, `banana`, `ball`, `balloon`, `fish`, `cat`, `dog`, `bear`, `frog`, `duck`, `bug`,
  `butterfly`, `car`, `boat`, `house`, `tree`, `flower`, `leaf`, `sun`, `moon`, `cup`, `cookie`.
- Colours: `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `brown`, `gray`, `black`, `white`.

A flat shape with no colour takes the sheet's own tint. A solid or a real thing has a colour of its own (an apple
is red, a frog green), and a colour you name replaces it. These pictures are the kit's own, each drawn from a few
plain shapes. When the list lacks the thing a problem is about (a candle, a dinosaur, a cupcake), draw it in the
pack: "A thing of your own", below, shows how. A page that asks about colour ("circle the blue ones") needs a
colour printer: tell the teacher so.

**A ten frame.**

```
figure = { ten_frame = 7 }                 # five counters along the top row and two below
figure = { ten_frame = 14 }                # more than ten runs on into a second frame
figure = { ten_frame = [8, 5] }            # 8 counters and 5 more in outline: 8 + 5, making a ten on the way
figure = { ten_frame = 0, frames = 2 }     # two empty frames for the student to fill
figure = { ten_frame = 9, crossed = 3 }    # the last three crossed out
```

At most 20 counters, as one number or as two that are drawn apart, the first filled in and the second in outline.
`frames` is 1 or 2: how many frames to draw when the counters do not need both. `crossed` crosses out the last
counters.

**Base-ten blocks.**

```
figure = { blocks = 134 }           # one flat of a hundred, three rods of ten and four ones
figure = { blocks = [0, 13, 4] }    # [hundreds, tens, ones] drawn as given: 134 as 13 tens and 4 ones
```

A whole number from 1 to 999, or a list of up to 9 hundreds, 20 tens and 20 ones. Each block shows its squares, and
a rod is ten ones long.

**A number bond.**

```
figure = { bond = [8, 5, 3] }         # the whole on top, joined to its two parts below
figure = { bond = [8, 5, "?"] }       # "?" for the number asked for
figure = { bond = [10, 2, 3, ""] }    # three parts; "" is an empty circle to fill in
```

The whole first, then two or three parts, each of at most 4 characters.

**Tally marks.**

```
figure = { tally = 7 }                                                              # a five and two more
figure = { tally = [["dogs", 7], ["cats", 4], ["fish", 0]], title = "Our pets" }    # a chart; 0 leaves a row to fill in
```

A whole number from 1 to 30, or a chart of 2 to 6 rows, each `[name, count]` with a count from 0 to 30. `title`
goes over a chart.

**A pictograph.**

```
figure = { pictograph = [["dogs", 4], ["cats", 3], ["fish", 5]] }                              # one picture for each
figure = { pictograph = [["red", 8], ["blue", 6]], each = 2, as = "star", title = "Votes" }    # each star stands for 2
```

2 to 6 rows, each `[name, number]`. `each` is how many one picture stands for, 1 when left out, and the chart
prints it in a key underneath. Every number is a whole number of pictures, at most 12 in a row: the page draws no
half picture. `as` is one of the things `objects` draws, in a colour if you name one. Every picture in a chart is
one size, so it takes no `big` or `small`.

**A clock.**

```
figure = { clock = "3:30" }    # the long hand on the 6, the short hand halfway from the 3 to the 4
figure = { clock = "" }        # a face with no hands, for the student to draw them
```

A time on a 12-hour clock, in quotes. The short hand moves on as the minutes pass, as on a real clock.

**Money.**

```
figure = { money = ["quarter", "dime", "dime", "penny"] }    # a name in quotes is a coin
figure = { money = [10, 5, 1, 1] }                           # a number is a bill of that many dollars
```

1 to 12 coins and bills, drawn in the order given. A coin is `penny`, `nickel`, `dime` or `quarter`; a bill is 1,
5, 10, 20, 50 or 100. A coin is a plain disc in proportion to the real one with its value on it, such as 25¢, and
a bill is a note marked with its value, such as $5. They do not show the faces of real coins, so they suit counting
money and not learning to tell coins apart.

**A ruler.**

```
figure = { ruler = 6, unit = "in" }                                                     # numbered from 0 to 6
figure = { ruler = 12, unit = "cm", measure = [0, 7] }                                  # something to measure, from 0 to 7
figure = { ruler = 6, unit = "in", marks = "1/2", measure = [[0, "3 1/2"], [0, 5]] }    # half-inch marks, two things to compare
figure = { ruler = 8, measure = [1, 6] }                                                # a thing that does not start at 0
```

`ruler` is how many units long it is, from 1 to 20. `unit` is printed on it. `marks` cuts each unit into parts:
`"1/2"`, `"1/4"`, `"1/8"` or `"1/10"`, with at most 160 marks in all. `measure` lays one or two things along the
ruler, each `[from, to]`; write a number that is not whole in quotes, as on a number line. The ruler is a picture
and is not life-size: an inch on it is not an inch on the paper, so it cannot measure a real thing.

**A protractor**, with an angle to read on it.

```
figure = { protractor = 40 }                      # one side along the baseline to the right, the other at 40 degrees
figure = { protractor = 130, from = "left" }      # the angle opens from the left end, so it is read on the other scale
figure = { protractor = [30, 100] }               # neither side on 0: the sides cross the scale at 30 and at 100
figure = { protractor = "" }                      # no angle: for the student to draw one
```

A half circle with a mark for every degree and two scales numbered in tens. The inner scale counts from the
right end of the baseline and the outer one from the left, as on most protractors, so a student has to choose the
scale that starts at 0 on a side of the angle. `protractor` is the angle, a whole number of degrees from 1 to 180,
or the two readings where its sides cross the scale, the smaller first. Readings count from the right end, or from
the left with `from = "left"`. The sides run from the middle point out past the edge, under the numbers, as when
a clear protractor lies over an angle. For an angle with no protractor, set down an `arc` in a scene.

**A five frame**, one row of five squares, for numbers to 5.

```
figure = { five_frame = 3 }    # three counters, filled from the left
figure = { five_frame = 0 }    # an empty frame for the child to fill
```

**A number card**: the numeral, and under it that many dots in a frame.

```
figure = { card = 3 }    # 3 over three dots in a five frame
figure = { card = 8 }    # past 5, a ten frame
```

A whole number from 0 to 10. A card is most use as one of the things to match or to pick from, below.

**A number path**, a row of numbered boxes.

```
figure = { path = 5 }                       # boxes numbered 1 to 5
figure = { path = 10, missing = [4, 7] }    # the boxes for 4 and 7 left empty, for the child to write them
figure = { path = 20 }                      # past ten it runs on into a second row
```

3 to 20 boxes. `missing` lists the numbers to leave out.

The next three are pictures the child **answers on**: they circle things, join them with a line, or draw what
comes next. The sheet prints no line to write an answer on under them. Their `answer` says what a finished page
shows, and the key marks it on the picture, so write the check to work that out from the picture itself.

**A chart of numbers**, such as a hundred chart.

```
figure = { number_chart = [1, 100] }                                                 # a hundred chart, ten to a row
figure = { number_chart = [1, 120], missing = [34, 57, 99], shade = [10, 20, 30] }   # numbers to write in, and a pattern shaded
figure = { number_chart = [0, 49], across = 5 }                                      # five to a row
```

`number_chart` is `[from, to]`, the first and the last whole number on it, at most 120 numbers from 0 to 1000.
`across` is how many go in a row, from 2 to 12, and 10 when left out. A number in `missing` is left out for the
student to write. A number in `shade` has its square tinted: every tenth number, the multiples of 3, the numbers
a child has counted. As a page to print it is a board to count along.

**Things to pick from.** The child circles the ones that fit.

```
answer = "1, 3"                                                       # which ones to circle: the first and the third
figure = { pick = ["blue fish", "red apple", "blue car"] }
answer = "2"                                                          # the group with more
figure = { pick = [{ objects = 3, as = "frog" }, { objects = 5, as = "frog" }] }
answer = "3"                                                          # the frame that shows 4
figure = { pick = [{ ten_frame = 7 }, { five_frame = 2 }, { ten_frame = 4 }] }
answer = "2"                                                          # numerals to choose from
figure = { pick = [3, 4, 5] }
answer = "2"                                                          # the tallest: three heights, standing on one line
figure = { pick = ["tree", "tree", "tree"], tall = [1, 2, 1.5] }
answer = "3"                                                          # the longest: three lengths, one under another
figure = { pick = ["fish", "fish", "fish"], long = [2, 1, 3] }
answer = "2"                                                          # drawn with no colour, for the child to color the one that fits
figure = { pick = ["tree", "tree", "tree"], tall = [1, 2, 1.5], mark = "color" }
answer = "3"                                                          # the child crosses out the one that does not belong
figure = { pick = ["apple", "banana", "car", "apple"], mark = "cross" }
answer = "1, 3"                                                       # a box round each square
figure = { pick = ["square", "circle", "square", "triangle"], mark = "box" }
answer = "2; 3"                                                       # two marks at once: the tallest blue and the shortest red
figure = { pick = ["tree", "tree", "tree"], tall = [1.5, 3, 1], mark = ["blue", "red"] }
answer = "2, 3, 1"                                                    # a box under each to write in: 1 for the shortest, then 2, then 3
figure = { pick = ["tree", "tree", "tree"], tall = [2, 3, 1], mark = "number" }
answer = "3"                                                          # any three of the five: the answer is how many
figure = { pick = ["apple", "apple", "apple", "apple", "apple"], mark = "color", any = 3 }
answer = "7"                                                          # objects can be marked too: count out seven and circle them
figure = { objects = 12, as = "flower", mark = "circle", any = 7 }
answer = "4, 5, 6, 7, 8"                                              # cross out every star: objects are counted group by group, as written
figure = { objects = [3, 5, 2], as = ["circle", "star", "square"], scatter = true, mark = "cross" }
```

Two to six things. A thing is a name in quotes, drawn large; a whole number from 0 to 100, printed as a numeral;
or a small picture of its own in braces. The `answer` is the places of the ones to mark, counted from 1 and in
order.

`tall` or `long` gives the things heights or lengths to compare, one number for each: how many times its own
height or length it is drawn, from 1 to 3. With `tall` they stand on one line, and with `long` they lie one under
another with their left ends in line, which is how a child compares them. Every thing is then a thing by name. A
flat shape is stretched, and so is a real thing unless it has a part made to grow: a taller `tree` has a longer
trunk under the same crown, and a taller `house` or `cylinder` has higher walls. A thing you draw yourself can
name such a part too.

`mark` is how the child marks the ones that fit. Write the direction to match: "Color the tallest tree."

| `mark` | The child | The key |
| --- | --- | --- |
| `"circle"`, or left out | draws a circle round each | circles them |
| `"cross"` | crosses each out | crosses them out |
| `"box"` | draws a box round each | boxes them |
| `"color"` | colours each in, with any crayon | colours them in |
| a colour, such as `"blue"` | colours each that colour | colours them that colour |
| `"number"` | writes a number in a box by each thing | writes the numbers in |

When a mark colours, every thing is drawn with no colour, so they are all things by name. A list of two or three
marks asks for them all at once, `mark = ["circle", "cross"]` for "Circle the circles. Cross out the squares.", and
the `answer` then gives the places for each mark in turn with `; ` between: `"1, 3; 2, 4"`. No thing takes two.
With `"number"`, which stands alone, the `answer` gives the number for each thing in turn: `"2, 3, 1"`. That is
how a child puts things in order, or counts each group and writes how many.

`any` is for a direction like "Color 3 apples", where any three are right: `any = 3`. With a list of marks it is
a list, one number for each: `mark = ["red", "green"], any = [3, 2]` is three red and two green. The `answer` is
then how many (`"3"`, or `"3; 2"`), and its check reads it from the picture: `return figure.any;`, or
`return figure.any.join("; ");` for a list. The key marks that many from the first thing on and prints the number.

Objects to count take `mark` and `any` in the same way, all but `"number"`: the picture then is one the child
answers on. Its objects are counted in the order they are written, group by group, wherever `scatter` puts them.

**Two rows to match.** The child draws a line from each thing above to its partner below.

```
answer = "2, 3, 1"                                                    # the apple goes to the second below, and so on
figure = { match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }
answer = "2, 1, 2"                                                    # two groups may share a partner
figure = { match = [[{ objects = 2, as = "duck" }, { objects = 3, as = "frog" }, { objects = 2, as = "cat" }], [{ card = 3 }, { card = 2 }]] }
```

Two rows of two to five things each, written as the things to pick from are. The `answer` gives one number for
each thing above: the place of its partner below. A dot under each thing above and over each thing below shows
where a line starts and ends. A group to count stands in one row unless you give it `row`, and a narrow group
prints larger: `{ objects = 4, as = "big bug", row = 2 }`.

**A pattern**, with an empty box where the next thing goes.

```
answer = "red circle"                                                 # what goes in the box
figure = { pattern = ["red circle", "blue square", "red circle", "blue square", "?"] }
answer = "heart, star"                                                # one for each box
figure = { pattern = ["star", "star", "heart", "star", "star", "?", "?"] }
answer = "small frog"                                                 # a pattern can be one of size
figure = { pattern = ["big frog", "small frog", "big frog", "?"] }
```

Three to ten places: things by name, and `"?"` for one to three empty boxes. The `answer` names what goes in each
box, written as in the pattern.

The small pictures that can stand among the things to pick from or to match are `objects`, `ten_frame`,
`five_frame`, `card`, `blocks`, `tally`, `clock`, `money`, `shaded`, `shape` and `scene`. Things by name are drawn
a little smaller when that keeps a row on the sheet in one line; a row with a small picture in it runs on into a
second row instead.

**A scene**, for whatever no other picture draws. You set things down where you want them, at any size, and turned
if you like: a ball under a table, two triangles that make a square, a strip with blocks laid along it, a balance,
shelves to sort onto.

```
figure = { scene = [{ thing = "tree", at = [3, 3], size = 4 }, { thing = "ball", at = [3, 0.5] }, { thing = "cat", at = [6.5, 0.6] }] }
figure = { scene = [{ thing = "red triangle", at = [2, 2.55], size = 2 }, { thing = "square", at = [2, 1], size = 2 }] }     # shapes put together
figure = { scene = [{ thing = "rectangle", at = [1.5, 1], size = 2 }, { thing = "rectangle", at = [4, 1], size = 2, turn = 90 }, { thing = "rectangle", at = [6.5, 1], size = 2, turn = 30 }] }
figure = { scene = [{ thing = "green rectangle", at = [2.5, 1.4], long = 5 }, { thing = "rectangle", at = [0.5, 0.5] }, { thing = "rectangle", at = [1.5, 0.5] }, { thing = "rectangle", at = [2.5, 0.5] }, { thing = "rectangle", at = [3.5, 0.5] }, { thing = "rectangle", at = [4.5, 0.5] }] }
figure = { scene = [{ thing = "apple", at = [2, 1] }, { label = "A", at = [2, 2] }, { line = [0, 0, 8, 0] }, { line = [4, 0, 4, 3], as = "dashed" }, { line = [0, 3, 8, 3], as = "arrow" }], room = [8, 4], grid = true }
figure = { scene = [{ thing = "cup", at = [1, 1] }, { five_frame = 3, at = [5, 1] }, { card = 3, at = [10, 1.5] }] }          # small pictures set down among things
answer = "2"                                                          # the child circles what is under the tree
figure = { scene = [{ thing = "tree", at = [3, 3], size = 4 }, { thing = "ball", at = [3, 0.5] }, { thing = "cat", at = [6.5, 0.6] }], mark = "circle" }
answer = "1, 3; 2"                                                    # color the triangles blue and the square red
figure = { scene = [{ thing = "triangle", at = [1.5, 1.5], size = 2 }, { thing = "square", at = [4, 1.5], size = 2 }, { thing = "triangle", at = [6.5, 1.5], size = 2, turn = 180 }], mark = ["blue", "red"] }
figure = { scene = [{ arc = [0, 40], at = [1, 1], rays = 4 }, { label = "40°", at = [2.7, 1.5] }] }          # an angle: its two sides, the arc between them, and its size
figure = { scene = [{ polygon = [[1, 1], [5, 1], [1, 4]] }, { arc = [0, 90], at = [1, 1], as = "square", size = 0.4 }, { label = "3 cm", at = [0.3, 2.5] }, { label = "4 cm", at = [3, 0.6] }, { label = "?", at = [3.4, 2.9] }] }
figure = { scene = [{ circle = 2, at = [3, 3] }, { dot = "O", at = [3, 3] }, { line = [3, 3, 5, 3] }, { label = "4 cm", at = [4.1, 2.6] }] }   # a circle, its centre and a radius
figure = { scene = [{ polygon = [[2, 2], [4, 2], [4, 4], [2, 4]], fill = "blue" }, { polygon = [[2, 4], [4, 4], [3, 5.7]] }, { polygon = [[4, 2], [4, 4], [5.7, 3]] }, { polygon = [[2, 2], [4, 2], [3, 0.3]] }, { polygon = [[2, 2], [2, 4], [0.3, 3]], as = "dashed" }] }
answer = "2"                                                          # the child circles the right angle
figure = { scene = [{ arc = [0, 40], at = [1, 1], rays = 2 }, { arc = [0, 90], at = [5, 1], rays = 2 }, { arc = [0, 130], at = [10, 1], rays = 2 }], mark = "circle" }
answer = "1"                                                          # scenes to pick from: the picture with the ball under the tree
figure = { pick = [{ scene = [{ thing = "tree", at = [2, 2.5], size = 3 }, { thing = "ball", at = [2, 0.5] }] }, { scene = [{ thing = "tree", at = [2, 1.5], size = 3 }, { thing = "ball", at = [2, 3.4] }] }] }
```

Each thing in a scene is a table that says what it is and, with `at`, where its middle goes: `[across, up]` in
units from the bottom left of the scene. A unit is how wide a thing's square is at size 1. It prints a little under
half an inch, and larger on a young sheet, where a picture fills the width of the page.

| In a scene | What it is |
| --- | --- |
| `{ thing = "red ball", at = [3, 1] }` | A thing by name, the kit's or one the pack draws. `size` is how many units across its square is, from 0.25 to 8, and 1 when left out. `turn` turns it so many degrees clockwise. `tall` and `long` draw it so many times its own height or length, from 1 to 8. |
| `{ label = "A", at = [3, 2] }` | A few characters, or words in each language. |
| `{ line = [0, 0, 8, 0] }` | A line from one point to another: the ground, a shelf, an edge. `as = "dashed"` or `as = "arrow"`. |
| `{ ten_frame = 7, at = [3, 4] }` | A small picture of its own, any that can stand among things to pick from except a scene. |
| `{ polygon = [[1, 1], [5, 1], [1, 4]] }` | A shape through its corners in turn, 3 to 12 of them, each `[across, up]`: a triangle or a quadrilateral of any form, one face of a net. `fill` is a colour by name, and left out the shape is only its outline. `as = "dashed"` dashes the outline. |
| `{ circle = 2, at = [3, 3] }` | A circle by its radius in units, from 0.1 to 7, round the point `at`. `fill` and `as = "dashed"` as for a polygon. |
| `{ arc = [0, 40], at = [1, 1] }` | The mark of an angle at a point: an arc from one direction to another, in degrees. 0 points right, 90 up and 180 left, and the arc turns anticlockwise from the first to the second, which is the larger. `size` is how far from the point it is drawn, 0.6 when left out. `rays` draws the angle's two sides as well, each so many units long. `as = "square"` draws the small square that marks a right angle, for an arc of exactly 90. |
| `{ dot = "O", at = [3, 3] }` | A point with its name beside it, or `""` for a dot with no name. |

One to 40 of them, drawn in the order written, so a later one lies over an earlier one. Left alone, a scene is as
large as what is in it, at most 14 units across and 10 up. `room = [wide, high]` keeps a space of that size
whatever is in it: give it to leave the child room to draw ("Draw a ball under the tree."). `grid = true` rules
the room in squares.

`mark` makes a scene a picture the child answers on, exactly as with things to pick from: any mark but
`"number"`, or a list of them. The `answer` names things by their place in the list, counted from 1 and counting
every label and line too, so write the things to mark first.

**Geometry in a scene.** With a polygon, a circle, an arc, a dot, lines and labels, a scene draws what a
geometry problem is about: an angle with its size, a circle with its radius or its diameter, a triangle with a
right-angle mark and its sides labelled, two parallel lines cut by a third, the net of a solid, a shape cut into
parts. These are placed exactly, on the scene's own units, so shapes that share a side meet with no gap. A
polygon, a circle and an arc can be marked like a thing, with a circle, a cross or a box, though not coloured in:
"Circle the right angle." The degree sign goes in a label. No program checks that a label says what is drawn, so
take both from the same numbers, and let the check read them from the picture: the size of the first angle is
`var arc = figure.scene[0].arc; return arc[1] - arc[0];`. For one flat shape with its sides labelled, or one on a
grid of unit squares to count, the `shape` picture is quicker.

A thing is drawn inside its square and most do not touch its sides, so two things one unit apart do not quite
meet. To lay things end to end, or to put shapes together with no gap, use things that fill their square from
side to side: a `rectangle` does, and a thing you draw yourself can be made to (run its parts from -11 to 11).
Build the page and look at the scene: no program can see whether the ball is under the tree, though a check can
work out which thing is lowest from the numbers in `at`.

**A spinner**, to print and spin: a circle in equal parts. A child holds a pencil point on the dot in the middle,
through a paper clip, and flicks the clip. It serves a game ("spin, then move that many"), a choice by chance
("spin a color, then find something that color"), and in later grades a question about chance.

```
figure = { spinner = [1, 2] }                                         # two halves
figure = { spinner = [1, 2, 3, 1, 2, 3] }                             # six parts, each number twice
figure = { spinner = ["red", "blue", "red", "green"] }                # parts in a colour
figure = { spinner = ["apple", "fish", "cat"] }                       # a thing in each part
```

Two to eight parts, the first starting at the top and the rest following clockwise. Each part is a whole number
from 0 to 100, a colour by name, or a thing by name. The parts are always equal in size, so to make one result
more likely, give it more parts. A check can count them: `figure.spinner.filter(function (part) { return part
=== "red"; }).length`.

What Florida's benchmarks ask for with these pictures, so that a sheet can stay inside them when the teacher wants
that:

- Kindergarten counts up to 20 objects, and up to 10 when they are scattered (MA.K.NSO.1.1).
- A grade 1 pictograph has one picture for each (MA.1.DP.1.1). In grade 2 a picture stands for 1, 5 or 10
  (MA.2.DP.1.1).
- Grade 1 tells time to the hour and the half-hour (MA.1.M.2.1), and grade 2 to the nearest five minutes
  (MA.2.M.2.1).
- Grades 1 and 2 keep coins and bills in separate problems and write no decimals (MA.1.M.2.3, MA.2.M.2.2).
- Grade 1 measures to the nearest inch or centimetre, from the 0 of the ruler (MA.1.M.1.1).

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
key_figure = { bond = [8, 5, "{}"] }                                               # the missing part, filled in
key_figure = { ten_frame = 7 }                                                     # the empty frame, filled
key_figure = { clock = "3:30" }                                                    # the hands, drawn
key_figure = { path = 10 }                                                         # the missing numbers, written in
key_figure = { bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", 40]], step = 10, top = 50 }    # the bar the student drew
key_figure = { line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }                 # the marks the student drew
key_figure = { line = [-5, 5], labels = "all", shade = [[3, "right", "open"]] }    # the inequality the student graphed
key_figure = { protractor = 65 }                                                   # the angle the student drew
key_figure = { plane = [[0, 10], [0, 10]], points = [[3, 4, "{}"]] }               # the point plotted, named with the answer
```

`{}` in a label is where the answer goes. The key prints the checked answer there, in the form it prints it
everywhere else but without its unit, and in the accent colour. Use it wherever the answer itself shows in the
picture, so that the picture cannot disagree with the key. Every other label of a `key_figure` is your own
writing, and no program checks it. Only a label can hold `{}`. A number that draws the picture, such as how many
counters fill a ten frame or the time on a clock, is written out, so read it against the answer. `{}` is refused in
a worksheet's `figure`, and in the `key_figure` of an open problem, which has no checked answer.

Things to pick from, two rows to match, a pattern, and objects or a scene with a `mark` need no `key_figure`. The
key finishes them from the checked answer: it marks the things, draws the lines, or draws the thing in the box. Where the answer is places in the
picture ("1, 3"), the key shows it only there and prints no "Answer: 1, 3", which would read as a count.

Put `figure` with the problem's own settings, before `[problem.text]` and the other tables, and use the numbers
the text and the check use. No program compares a picture with its problem, so read the two against each other.
Never let a picture give the answer away: write `"?"` where the answer would be printed, and leave the picture out
when any picture drawn would be an answer ("how many different boxes can you build?").

A label is a few characters: 12 on a shape, a line or a strip, 16 for a row's name or total, 30 in a table or for
a chart's title, 8 for a ruler's unit and 4 in a number bond. A number, a letter or `"?"` reads the same in every
language. Give words in each of the pack's languages, and each sheet prints its own:

```
figure = { table = [[{ en = "cups", es = "tazas" }, 2, 4], [{ en = "eggs", es = "huevos" }, 3, "?"]] }
```

These are all the pictures the page draws for a problem. It draws no graph on axes, no bar graph, no angle, no
circle with its radius, no solid to measure other than a box, and no face of a coin. Do not promise one. A real
thing is another matter: the kit has a list of them, and a pack can draw any other.

## A thing of your own

The kit's list of things is a start. When a problem is about something it lacks, draw it in the pack, as
`[things.NAME]`, and use the name wherever a thing is named: in `as`, among things to pick from or to match, in a
pattern, in `choices`. It takes a colour and a size like the kit's own: `"big red candle"`.

```toml
grade = "K"
sheet = "young"
langs = ["en"]
benchmarks = ["MA.K.M.1.2"]

[title]
en = "Taller and longer"

[for_adult]
en = "Comparing heights and lengths. Read each direction aloud. Any crayon will do."

[things.candle]
main = "red"                # its colour when a picture names none
tall = [-3, 11]             # the part that grows when it is drawn taller: the wax, and not the flame
parts = [
  ["main", "M -5 -3 L 5 -3 L 5 11 L -5 11 Z"],                                           # the wax
  ["line", "M 0 -3 L 0 -5"],                                                              # the wick
  ["orange", "M 0 -11 C 4.4 -8 3.4 -5 0 -5 C -3.4 -5 -4.4 -8 0 -11 Z"],                  # the flame, orange whatever the candle's colour
]

[things.pencil]
main = "yellow"
long = [-8, 5]              # the part that grows when it is drawn longer: the shaft
parts = [
  ["pink", "M -11 -3 L -8 -3 L -8 3 L -11 3 Z"],                                          # the eraser
  ["main", "M -8 -3 L 5 -3 L 5 3 L -8 3 Z"],                                              # the shaft
  ["light brown", "M 5 -3 L 11 0 L 5 3 Z"],                                               # the wood
  ["ink", "M 9 -1 L 11 0 L 9 1 Z"],                                                       # the point
]

[things.cupcake]
main = "blue"
parts = [
  ["main", "M -7 1 L 7 1 L 5 11 L -5 11 Z"],                                              # the paper cup
  ["line", "M -2.5 1 L -2 11"],
  ["line", "M 2.5 1 L 2 11"],
  ["pink", "M -8.5 1 C -10.5 -3 -6 -5.5 -4.5 -5 C -4 -8.5 4 -8.5 4.5 -5 C 6 -5.5 10.5 -3 8.5 1 Z"],   # the frosting
  ["red", 0, -8.2, 2.6],                                                                  # a cherry: a circle at (0, -8.2), radius 2.6
]

[[problem]]
id = "tallest"
answer = "2"
check = "var sizes = figure.tall; return sizes.indexOf(Math.max.apply(null, sizes)) + 1;"
figure = { pick = ["candle", "candle", "candle"], tall = [1.5, 2.5, 1], mark = "color" }
[problem.text]
en = "Color the tallest candle."

[[problem]]
id = "longest"
answer = "3"
check = "var sizes = figure.long; return sizes.indexOf(Math.max.apply(null, sizes)) + 1;"
figure = { pick = ["pencil", "pencil", "pencil"], long = [2, 1, 3] }
[problem.text]
en = "Circle the longest pencil."

[[problem]]
id = "cupcakes"
answer = "4"
check = "return figure.objects;"
figure = { objects = 4, as = "big cupcake" }
choices = [3, 4, 5]
[problem.text]
en = "Count the cupcakes. Circle the number."
```

A thing is drawn in a square that runs from -11 to 11 across and from -11 at the top to 11 at the foot, with
(0, 0) in the middle. Its `parts` are listed from the back to the front, and each is what it is filled with, then
a shape:

| A shape | Written |
| --- | --- |
| a path | `["main", "M -7 1 L 7 1 L 5 11 L -5 11 Z"]`: `M` moves to a point, `L` draws a line to one, `Q` a curve with one point that pulls it, `C` a curve with two, and `Z` closes the shape. Capitals only, with one space between everything |
| a circle | `["ink", x, y, radius]` |
| an oval | `["ink", x, y, across, up]`: how far it reaches each way from its middle |

| A fill | What it is |
| --- | --- |
| `main` | the thing's colour: `main` above, or the colour a picture names (`"blue candle"`) |
| `light`, `dark` | a lighter and a darker shade of that colour: a side in shadow, a stripe |
| a colour by name, or `light` or `dark` and a colour | that colour whatever the thing's colour: `"orange"`, `"light brown"`. The colours are those a picture can name |
| `white`, `ink` | white, and the dark of the outlines: an eye, a wheel, a spot |
| `line`, `dashed` | no fill, only the outline: a stem, a string, a whisker, a fold |

Every part gets an outline in ink, so shapes that touch read as one drawing. A pack draws at most 12 things, each
of 1 to 24 parts, under a name of its own: one word in small letters that is not already a thing, a colour or a
fill.

`tall` and `long` are for a thing that will be compared by height or by length. Each names the part that takes
all the growing, from one `y` to another (`tall`) or one `x` to another (`long`), and what lies beyond keeps its
shape: the candle's flame stays a flame however tall the wax. Leave them out and the thing is stretched whole.

**Drawing one that a child knows at a glance.**

- Start from the outline a child would draw: one or two large shapes that fill most of the square. Add only the
  parts that make it what it is (a wick and a flame, a wheel, an eye). Three to eight parts is usual.
- One colour for the body, as `main`, so that a picture can ask for it in any colour. Give a part its own colour
  only where that colour says what it is: an orange flame, a green leaf.
- Use the whole square. A thing that will be compared by height should reach from -11 to 11 up and down, and one
  compared by length from -11 to 11 across, with its foot or its left end flat.
- Keep small parts large enough to see when the thing is one of ten in a row: a radius of 1 at least, and no
  writing or numbers, which a picture cannot hold.
- Mirror the left side to make the right: the same numbers with the sign of each `x` changed.
- Then look at it. Build the page, open it, and change what does not read. A drawing is checked by no program.

Draw things, not characters. Never draw a character, a mascot or a logo from a book, a show, a game or a brand,
or copy a picture from a published page, and never draw a real person.

## A sheet for young children

A child in pre-K or kindergarten, and often in grade 1, does not read a worksheet. An adult reads the direction
aloud and the child answers by doing: circling, drawing a line, drawing a picture, or writing one numeral. The
sheet above, with its level tags, its grid and its answer line, is not for them. `sheet = "young"` asks for the
other one. Which sheet suits a class is the teacher's call: ask when the grade does not settle it.

```toml
grade = "K"                        # "PK" for pre-K
sheet = "young"
langs = ["en"]
benchmarks = ["MA.K.NSO.1.1"]      # for pre-K, a [[standard]] table in its place: see "Standards"

[title]
en = "Count to five"

[for_adult]                        # one line at the foot of the sheet: what it practises and how to use it
en = "Counting up to 5 things. Read each direction aloud, once. Let the child touch each thing as they count it."

[[problem]]
id = "frogs"
answer = "4"
check = 'return figure.objects;'   # read off the picture, so the key cannot disagree with what is drawn
figure = { objects = 4, as = "big frog" }
choices = [3, 4, 5]                # the child circles one. The key circles the checked answer
[problem.text]                     # one direction, at most 80 characters, said the way you would say it to the child
en = "Count the frogs. Circle the number."
[problem.hints]                    # optional: one to three things to say if the child is stuck
en = ["Touch each frog as you say its number."]

[[problem]]
id = "ducks"
answer = "5"
check = 'return figure.objects;'
figure = { objects = 5, as = "big duck", scatter = true }
[problem.unit]                     # optional; printed beside the box
en = "ducks"
[problem.text]
en = "Count the ducks. Write the number."     # no choices, so the sheet prints a large box to write in

[[problem]]
id = "blue"
answer = "1, 3"
check = 'return figure.pick.map(function (thing, place) { return /blue/.test(thing) ? place + 1 : 0; }).filter(Boolean).join(", ");'
figure = { pick = ["blue fish", "red apple", "blue car", "yellow sun"] }
[problem.text]
en = "Circle the blue things."                # answered on the picture: no box, no choices

[[problem]]
id = "dots"
open = true                        # the child draws; no program can check a drawing
figure = { five_frame = 0 }
key_figure = { five_frame = 4 }    # the key shows the frame filled
[problem.text]
en = "Draw 4 dots in the frame."
[problem.look_for]
en = ["Four dots, one in a box. They need not start at the left."]
```

What the sheet prints: a line for the child's name; under each number the direction in large type and the picture,
drawn large; and the line for the adult at the foot. It prints no worked example, level, grid, answer line or
score. The key shows each activity finished, with its hints if it has any.

How the child answers follows from what the problem has:

| The problem has | The child | The sheet prints |
| --- | --- | --- |
| `choices` | circles one | the choices in a row under the picture |
| a picture to answer on (`pick`, `match`, `pattern`, or `objects` or a `scene` with a `mark`) | circles, boxes, colours or crosses out, or writes a number by each; draws lines; or draws what comes next | only the picture |
| a `key_figure` | finishes the picture, as the key shows it | only the picture |
| `open = true` and no picture | draws | an empty box to draw in |
| none of these | writes one numeral | a large box, with the `unit` beside it |

`choices` is two to four whole numbers or things by name, and exactly one of them is the answer. A young sheet
leaves out much of what the other sheet needs: `level`, `form`, `[problem.work]`, `[problem.solution]` and the
worked example are not wanted, and hints are optional. It still needs a `check` for every answer. Every activity
that has an answer needs a picture, because a child who cannot read the question can still see what it is about.

Keep to what an adult can say in one breath and a child can do with a crayon. One idea to an activity. Count
things the child can touch with a finger: `big` things, and at most five or six in a group for a four-year-old.
Two or three activities fill a page, and for pre-K one or two are plenty: make the pack as short as that.

## Things to do and things to print

A worksheet is one tool. Young children learn number mostly with things in their hands and an adult talking with
them, and many standards ask for something no sheet of paper can show: counting out objects, building, sorting
real things, moving along a path, measuring the table. For those, and whenever a teacher asks for an activity, a
game, a center, a small-group task, cards, a board or a mat, a pack can hold two more things:

- **An activity card** (`[[activity]]`): what an adult needs to lead the activity, on one page for that adult.
- **A page to print** (`[[material]]`): cards to cut apart, or a board or a mat to use whole, drawn with the same
  pictures a problem uses.

A pack can have these beside a worksheet, or with no worksheet at all: then it has no `[[problem]]`, and the page
shows only the card and the pages to print. Here is one with no worksheet.

```toml
grade = "PK"
sheet = "young"
langs = ["en"]

[title]
en = "Walk the path to 10"

[[standard]]                       # a standard from outside the B.E.S.T. benchmarks: see "Standards"
code = "V.A.3"
from = "Florida Early Learning and Developmental Standards, 4 Years Old to Kindergarten (2017)"
text = "Count objects set out in a row, one number for each object, to 15 and beyond."

[[activity]]
minutes = 15                       # about how long, if you want to say
[activity.title]
en = "Walk the path to 10"
[activity.goal]                    # one sentence: what the children practise
en = "Say the numbers 1 to 10 in order, one for each square, and see that a bigger number is further along."
[activity.need]                    # what to gather: things a classroom has
en = [
  "The board and the spinner, printed",
  "A pencil and a paper clip, to spin",
  "A small marker for each player: a button, a bean, a block",
]
[activity.how]                     # what to do, step by step
en = [
  "Two players put their markers before square 1.",
  "Hold the pencil point on the dot of the spinner, through the paper clip. Flick the clip. It stops on 1 or 2.",
  "Move that many squares, and say the number on each square as you land on it: from 3, a spin of 2 is \"4, 5\".",
  "Take turns. The game ends when a marker reaches 10.",
]
[activity.ask]                     # optional: questions to ask, word for word
en = ["Which square are you on?", "Who is further along? How do you know?", "How many more to get to 10?"]
[activity.watch]                   # optional: what to look and listen for
en = "A child who says \"1, 2\" for every move is counting hops, not reading squares. Point to each square and say its number together."
[activity.easier]                  # optional
en = "Play to 5: fold the board after square 5. Move the marker with the child, saying each number together."
[activity.harder]                  # optional
en = "Play back from 10 to 1, or ask before each move which square the marker will land on."

[[material]]                       # a board and a spinner, used whole
across = 1
cut = false
pieces = [{ path = 10 }, { spinner = [1, 2, 1, 2] }]
[material.title]
en = "The board and the spinner"
[material.note]                    # optional: one line for the adult
en = "To spin: hold a pencil point on the dot, through a paper clip, and flick the clip."

[[material]]                       # cards to cut apart
across = 5
copies = 1
pieces = [1, 2, 3, 4, 5, { five_frame = 1 }, { five_frame = 2 }, { five_frame = 3 }, { five_frame = 4 }, { five_frame = 5 }]
[material.title]
en = "Numerals and dots, 1 to 5"
[material.note]
en = "After the game: match each numeral to its dots."
```

**An activity card** has a `title`, a `goal`, a list of what you `need` and a list of `how` it goes, each list one
to eight lines. It can add `ask` (questions to ask, word for word), `watch` (what to look and listen for, and what
it tells you), `easier` and `harder` (one change each way), and `minutes`. Write it for the adult who leads it,
who may be an aide or a parent: plain steps, in order, with the words to say where they matter. Ask for things a
classroom already has. A pack has up to six cards.

**A page to print** has a `title`, and `pieces`: 1 to 48 of them, set out in rows of `across` (1 to 6, and 3 when
left out), each drawn to fill its place. `copies` prints the whole set that many times, up to 6. `cut` is true
when left out: dashed lines to cut along. `cut = false` is a board or a mat to use whole. `note` is one line for
the adult. Each page starts on a new sheet of paper, and a pack has up to six.

| A piece | What it prints |
| --- | --- |
| `3` | A numeral, 0 to 100. |
| `"red apple"` | A thing by name, the kit's or one the pack draws, in a colour and a size if you say. |
| `{ label = "three" }` | A word, up to 24 characters, or `{ label = { en = "three", es = "tres" } }` in each language. |
| `{ five_frame = 3 }` | Any picture from "Pictures" except a box and the three a child answers on (`pick`, `match`, `pattern`): a frame, a number card, a number path, a clock, coins, base-ten blocks, a shape, a spinner, a scene. |

So the same settings make number cards, dot cards, cards to match or sort, shapes to cut out and put together,
strips to order by length, a number path to walk, a ten frame to fill with counters, a mat to sort onto (a scene
with labels and lines), or a spinner. Choose pieces from what the activity needs.

No program checks an activity card or a page to print: there is no answer in them to work out. Build the page and
look at both, and say so when you hand over. An activity is an option for the teacher, who knows the children and
the room: say what it practises and what it needs, and leave the choice with them. Make it your own. Counting
games, matching cards and paths are common to every early classroom, but never copy a published game, its name,
its board or its characters.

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
| `figure` | the problem's own picture, as the pack gives it: `figure.objects`, `figure.clock`. `null` when it has none. |
| loops, `if`, plain whole-number arithmetic | anything else |

- `F` reads a number the way a picture writes it, so a check can use a fraction it finds there: `F("3/4")`,
  `F("1 1/4")`, `F("0.25")`.
- A check must `return` the answer: a whole number, a fraction made with `F`, or a word.
  `return 7 / 5` is refused, because 1.4 is not exact. Write `return F(7, 5)`.
- `return 6` and `return F(7, 5)` are refused: a check has to work the answer out, not write it down.
- When the answer is what the picture shows, take it from the picture, so that the key cannot disagree with what
  is drawn. Counting objects is `return F(figure.objects);`. Seven with two crossed out is
  `return figure.objects - figure.crossed;`. Reading a clock is `return figure.clock;`. The length of a thing on a
  ruler is `return figure.measure[1] - figure.measure[0];` when both ends are whole numbers. For coins, add their
  values: `var cents = { penny: 1, nickel: 5, dime: 10, quarter: 25 }; return sum(figure.money.map(function (coin) { return cents[coin]; }));`
  A check reads a copy of the picture and cannot change it.
- For a picture the child answers on, work out what a finished page shows. Which things to circle:
  `return figure.pick.map(function (thing, place) { return /blue/.test(thing) ? place + 1 : 0; }).filter(Boolean).join(", ");`
  Which group has more: `var counts = figure.pick.map(function (group) { return group.objects; }); return counts.indexOf(Math.max.apply(null, counts)) + 1;`
  Each group's number card: `return figure.match[0].map(function (group) { return figure.match[1].map(function (card) { return card.card; }).indexOf(group.objects) + 1; }).join(", ");`
  What comes next in a pattern that repeats every two: `var row = figure.pattern; return row[row.indexOf("?") - 2];`
  The tallest, from the heights the picture is drawn with: `var sizes = figure.tall; return sizes.indexOf(Math.max.apply(null, sizes)) + 1;`
  Two marks at once, the triangles circled and the circles crossed out, each list of places in turn:
  `function places(name) { return figure.pick.map(function (thing, place) { return thing.indexOf(name) >= 0 ? place + 1 : 0; }).filter(Boolean).join(", "); } return places("triangle") + "; " + places("circle");`
  A number by each thing, 1 for the shortest: `var sizes = figure.tall; return sizes.map(function (size) { return sizes.filter(function (other) { return other < size; }).length + 1; }).join(", ");`
  Any so many: `return figure.any;`
  The tallest bar's name: `var bars = figure.bar_graph; return bars.reduce(function (best, bar) { return bar[1] > best[1] ? bar : best; })[0];`
  How many more one bar counts than another: `return figure.bar_graph[0][1] - figure.bar_graph[1][1];`
  How many values on a line plot are 3/4 or more: `return figure.line_plot.filter(function (value) { return F(value).ge("3/4"); }).length;`
  What share of a circle graph one part is: `var parts = figure.circle_graph; return F(parts[0][1], sum(parts.map(function (part) { return part[1]; })));`
  The spread of the middle half on a box plot: `return F(figure.box_plot[3]).sub(figure.box_plot[1]);`
  How many more one bar of a name is than the other: `var row = figure.bar_graph[1]; return row[1] - row[2];`
  The angle between two sides on a protractor: `return figure.protractor[1] - figure.protractor[0];`
  A cylinder's volume from its picture, with 3.14 for π: `var r = F(figure.radius); return F("3.14").mul(r).mul(r).mul(figure.height);`
  How far apart two points on a plane are, along a line of the grid: `return figure.points[1][0] - figure.points[0][0];`
  What is lowest in a scene, from where its things are set down: `var ups = figure.scene.map(function (item) { return item.at[1]; }); return ups.indexOf(Math.min.apply(null, ups)) + 1;`
- A `challenge` problem needs a `cross_check` that reaches the answer a different way: count every
  case, work backwards, or use the inverse operation. A copy of `check` is refused.
- A check cannot fetch anything or touch the page. It runs in a worker and is stopped after 5 seconds.

## Rules the page and the scripts enforce

- Every problem needs `id`, `level` and `form`, and `answer` and `check` unless it is open. Ids must differ.
- A young sheet (`sheet = "young"`) needs neither `level` nor `form`, nor hints, a solution, a work line or a worked
  example, and refuses a work line, shown `steps` and an `[example]`. Each of its problems with an answer has a
  picture, its text is at most 80 characters in each language, and its hints, if it has any, are one to three.
  `choices` and `[for_adult]` belong to a young sheet only.
- A pack has at least one `[[problem]]`, `[[activity]]` or `[[material]]`. One with no problem is not a worksheet:
  it takes no `[example]`, and its page shows no worksheet, key or checks.
- An `[[activity]]` has a `title`, a `goal`, a `need` list and a `how` list in each language, each list of one to
  eight lines; `ask`, `watch`, `easier`, `harder` and `minutes` (1 to 60) are optional. A pack has at most six.
- A `[[material]]` has a `title` in each language and 1 to 48 `pieces`: a thing by name, a numeral, a `label`, or
  any picture but a box and the three a child answers on, and none of them marked. `across` is 1 to 6, `copies`
  1 to 6, at most 96 pieces print in all, and a pack has at most six.
- A problem whose key shows things to pick from, two rows to match or a pattern has an answer that says what to
  mark: places in order, a place for each thing above, or a thing for each empty box. With several marks it gives
  the places for each in turn; with `mark = "number"`, a number for each thing; with `any`, the numbers `any` gives.
- A thing a pack draws itself has a colour, 1 to 24 parts that are paths, circles and ovals inside the square from
  -11 to 11, and a name no other thing has. Nothing else can be put on the page through it.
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
- `benchmarks` may only hold codes from the kit's map. A standard from anywhere else is a `[[standard]]` table
  with `from` and `text`, and `code` if it has one; a pack has at most six.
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

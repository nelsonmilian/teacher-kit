# How to write a pack

A pack is a TOML file validated by `scripts/pack_file.py` and built by `scripts/build_page.py`. Run `python3 scripts/pack_file.py --schema` for the live list of valid pictures, settings, solids, scene parts, things, colours, forms, themes, and `[words.<code>]` keys; `pack_file.py` reports exact errors for any missing or out-of-range field.

## A complete small pack

```toml
format_version = 2                 # the version of this format the pack is written in, before anything else: see "Standards"
grade = 6                          # the grade level of the content, not the student's own grade ("PK" is pre-K, "K" kindergarten, "HS" or 912 high school)
cite = { "us-fl.best-math-2025" = ["MA.6.AR.3.3"] }   # each framework by its id, with codes scripts/lookup.py returned: see "Standards"
langs = ["en"]                     # the language the students read: any code, one or two. See "Languages" below

[theme]                            # any interest: here, baking. scripts/pack_file.py --schema lists the settings and built-in looks
base = "classic"
accent = "#8E3B5E"
accent2 = "#B5541C"
tint = "#FBEFF3"
font = "Baloo 2"
strip = "band"
emblem = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><polygon points="25,55 75,55 68,92 32,92" fill="#C98B4E"/><ellipse cx="50" cy="48" rx="30" ry="18" fill="#F7B6C8"/><circle cx="50" cy="26" r="7" fill="#C62828"/></svg>'
# banner = "assets/banner.jpg"     # optional local PNG, JPEG or WebP (<= 1.5 MB), inlined at the top of the worksheet & activity card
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

[example]                          # the worked example at the top of the worksheet: shows what is wanted.
                                   # It may be worded like a problem, with its own numbers or its own picture
answer = "10"
check = "15 / 3 * 2"               # checked like every problem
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
answer = "6"                       # a whole number, a/b, a mixed number "1 2/5", a decimal "0.75", "$3.50", "40%", "72°", or words
show_as = "integer"                # optional, to print another form than the one stated: integer, fraction, mixed, decimal, money, percent, text, math
check = '''
# The math engine's language works the answer out from the problem's numbers: its last line is the answer.
let groups = given.eggs / given.per
keep("groups", groups)                 # keep: a value worked out on the way, for the solution to print
groups * given.flour
'''
trap = "given.flour + (given.eggs - given.per)"   # the answer the gap gives: 6 more eggs, so 6 more cups
cross_check = '''
# A second way: a batch of flour for each batch of eggs, counted up to the eggs there are.
sum(map(range(given.per, given.eggs + 1, given.per), "eggs", given.flour))
'''

[problem.given]                    # optional: the numbers the problem gives, by name. The text prints them and the checks read them
flour = 2
per = 3
eggs = 9

[problem.unit]                     # optional; printed after the answer. Where 1 may be the answer: en = { one = "cup", other = "cups" }
en = "cups"

[problem.text]
en = "A recipe uses {given.flour} cups of flour for every {given.per} eggs. How many cups of flour go with {given.eggs} eggs?"

[problem.hints]                    # exactly three, from a nudge to nearly there
en = ["How many groups of 3 eggs are in 9 eggs?", "Each group of 3 eggs needs its own 2 cups of flour.", "There are 3 groups. What is 3 groups of 2 cups?"]

[problem.work]                     # what work to show, printed above the grid
en = "Make a ratio table and write the multiplier you used."

[problem.solution]                 # one way to solve it, step by step, for the key. Every checked problem has one
en = [
  '{given.eggs} eggs is {kept.groups} groups of {given.per} eggs, because \({given.eggs} \div {given.per} = {kept.groups}\).',   # {kept.groups}: what the check kept
  'Each group takes {given.flour} cups of flour, so \({kept.groups} \times {given.flour} = {}\) cups.',      # {}: the key prints the checked answer here
]

[[problem]]
id = "p2"
level = "stretch"
form = "missing"
answer = "12"
check = "8 / 2 * 3"
trap = "3 + (8 - 2)"               # 6 more cups, so 6 more eggs
[problem.unit]
en = "eggs"
[problem.text]
en = "The same recipe uses 2 cups of flour for every 3 eggs. A big batch uses 8 cups of flour. How many eggs go in it?"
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
check = 'if 4 / 6 > 5 / 8 { "Rosa" } else if 5 / 8 > 4 / 6 { "Theo" } else { "Same" }'
cross_check = '''
# A second way: make both recipes for a number of eggs that 6 and 8 both go into, and compare the flour.
let eggs = lcm(6, 8)
let rosa = 4 * (eggs / 6)
let theo = 5 * (eggs / 8)
if rosa > theo { "Rosa" } else if theo > rosa { "Theo" } else { "Same" }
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

A pack says first which version of this format it is written in: `format_version = 2`. It cites standards in `[cite]`, each framework by its id, edition and all, with the codes cited from it. Cite only codes that `lookup.py` returned, never a code from memory. `lookup.py frameworks` lists the frameworks the kit has, and `lookup.py benchmark WORDS --framework ID` finds a code in one of them (Florida's B.E.S.T. when `--framework` is left out). A pack may cite any number of codes, from one framework or several:

```toml
format_version = 2

[cite]
"us-fl.best-math-2025" = ["MA.6.AR.3.3", "MA.K12.MTR.6.1"]
"us-ca.ccssm-2013" = ["6.EE.3", "MP.7"]
```

| Framework id | What it holds |
|---|---|
| `us-fl.best-math-2025` | Florida's B.E.S.T. benchmarks; their access points, for a student taught on Florida's alternate standards (`MA.5.NSO.2.AP.1`: `lookup.py benchmark` lists each benchmark's, and a code with `.AP` finds them); and Florida's seven thinking and reasoning practices (`lookup.py benchmark MTR` lists them, `lookup.py benchmark reasonableness` finds one by its words) |
| `us-fl.early-learning-math-2017` | Florida's standards for four-year-olds: `lookup.py benchmark WORDS --grade PK` |
| `us-ca.ccssm-2013` | California's Common Core standards and its Standards for Mathematical Practice (`MP.1` to `MP.8`) |
| `us-ma.frameworks-math-2017` | Massachusetts' framework standards, a high school standard by its model course's code (`AI.A-SSE.A.1`), and its practices |
| `us-tx.teks-math-2025` | Texas' TEKS, each student expectation by its rule (`§111.26(b)(2)(A)`) |

The page prints what a pack cites grouped by framework, in the order above, each framework under its own heading with each code linked to its place in the source. A code is a framework's: California's `MP.1` and Massachusetts' `MP.1` are two citations. A practice is how the work is done, and is cited beside a standard; the key prints a framework's practices after its standards. California's and Massachusetts' terms for their wording are not settled, so a page prints their codes and links and not their words. Each catalog gives its headings in English and Spanish; a pack in another language gives the words that head them, `benchmarks` and `practices`, in `[words.<code>]`.

A standard from anywhere else (another state's, a school's own) goes in `[[standard]]` with the teacher's exact wording, never a wording from memory (omit `code` if none). A name of a framework the kit does not have, an edition it does not have or a code its catalog does not hold is refused, and the message says which frameworks, editions or codes of that form it has.

```toml
[[standard]]
code = "K.CC.B.4"                  # as its own document writes it. Leave out when the standard has no code
from = "Common Core State Standards for Mathematics"   # whose standard it is
text = "Understand the relationship between numbers and quantities; connect counting to cardinality."
```

`grade` is the grade of the content, and each catalog says which grades each of its standards is for. A pack that states a grade cites at least one standard of that grade: `grade = 3` with only `MA.912.AR.1.2` is refused, since one of the two is wrong. Standards of two grades may stand together, as a skill and the one it builds on do. A standard that is a high school course's and of no grade, as Massachusetts' and Texas' are, is not held to the grade, and a practice never is. No program can say whether a problem is the work its standard asks for, so `pack_file.py` prints each standard it cites when the pack is well formed. Read each against the problems.

A pack says `format_version = 2` first; one that does not is refused, and so is format version 1, with what to write instead. Format version 1 cited Florida's codes in `benchmarks` and `practices`, a chapter's in its own `benchmarks`, and a lesson's in `math.benchmark`: each of those is refused by name and told to cite in `[cite]`. What a pack cites never reaches the math engine, so it never changes its math. A pack written in a newer format than the kit reads is refused with that alone, saying to update the kit. `pack_file.py --schema` lists the format versions and the frameworks.

## Languages

Each language says the same problem. Where a pack has two or more, the numbers each text states are compared with the first language's: a number in digits in one has to be in the other, in digits or in words (`six` beside `6`), and each prints the same givens. A number that differs gets a `look` from `check_answers.mjs`, and so do the same numbers in another order, 24 among 6 in one and 6 among 24 in the other. Givens settle it: `{given.apples}` is the same number wherever a language puts it in its sentence. An amount keeps its unit: 7 cm in one language and 7 m in the other gets a `look` too, where the math engine knows the unit (its name in English or Spanish, or its sign). What the words mean is not compared, so read the two side by side.

Write natural classroom language in `langs`: one language, or up to four. A page shows one, or two side by side; for a pack in more, `build_page.py --langs en,ht` picks the one or two a page shows (by default its first two), and each page built from the one pack has the same numbers, givens and checks. Every text is in every language, and the checks read each. A lesson gives a text in each of the pack's languages, in the pack's order, and the page says the ones it shows. For languages beyond `en`/`es`, supply `[words.<code>]` (run `pack_file.py` or `--schema` for required keys). Where such a pack writes a number as a word, give the word too, in quotes, in `[number_words.<code>]`: `"três" = 3`, `"vinte e cinco" = 25`. The answer checks then read it as a number the problem states, and the pages to print read it on a card to match or a piece to put in order. Disclose AI-written languages not yet reviewed by a fluent speaker.

Where a language writes a number another way than 1,234.5, the pack says how, and the math engine reads that language's text and prints its numbers that way: answers, what the gaps give, the numbers on a picture and the numbers of the problems.

```toml
[numbers.es]
decimal = ","                      # 1.234,5: the thousands take the other mark, or thousands = " ", or "" for none

[numbers.ar]
digits = "٠١٢٣٤٥٦٧٨٩"              # a language's own ten digits, from zero to nine
decimal = "٫"
thousands = "٬"
```

`answer` and `given` are written the way the pack's first language writes numbers (`answer = "7,5"`, `"3,75 €"`, and a list with semicolons, `"1,25; 3,75"`). Each language's text is written its own way, so a sheet in English and Spanish prints 7.5 in one column and 7,5 in the other. A check is code and writes its numbers one way, whatever the language: `F("1.5")`. In math write the comma in braces, `\(2{,}5 \times 3\)`, as LaTeX takes it. A language written from right to left (Arabic, Hebrew, Persian, Urdu and their like) is laid out that way, with its math and its pictures left to right; for one the kit does not know, add `direction = "rtl"` to its `[words.<code>]`.

## Forms

Valid `form` values: `direct`, `missing`, `backwards`, `compare`, `mistake`, `always`, `cases`, `most`, `pattern`.

## A solution to study, finish or correct

Use `steps` (with `___` blanks or a stated mistake) and `key_steps` (completed, no blanks) on a problem. The math engine works out every equation of numbers on a line, as it does in a problem's words (see "Math and checks"), and leaves the steps of a `form = "mistake"` problem as they are. A line in words is yours to work out: no program reads what it says.

```
[problem.steps]
en = [
  "3 fifths and 4 fifths are ___ fifths.",
  "7 fifths is 1 whole and ___ fifths.",
]
```

```
[problem.key_steps]
en = [
  "3 fifths and 4 fifths are 7 fifths.",
  "7 fifths is 1 whole and 2 fifths.",
]
```

## More than one answer to a problem

Each of these is a field on a problem (or on a part of one). `check_answers.mjs` checks every one, and the key prints what it found.

**Choices.** `choices` gives two to six answers to choose from. The sheet letters them A, B, C in place of a line to write on, and the key prints the letter of the answer and of what each trap leads to. Exactly one choice is the answer: a second one equal to it (`6/8` beside `3/4`) is refused. Where the problem asks for every choice that fits, state them all (`answer = "18, 42, 54"`) and the key prints each letter. Numbers the choices print count as numbers the problem states. Choices that are words are given in each language, in one order, with an answer in each language.

```
answer = "3/4"
choices = ["5/12", "3/4", "7/10", "2/3"]
check = "greatest([5 / 12, 3 / 4, 7 / 10, 2 / 3])"
```

**Several known mistakes.** One `trap` is one mistake and gives one answer. For more, give each a table, up to four: `gives` is the code, `mistake` the words the key prints beside what it leads to. Two that lead to the same answer are refused, since the key could not tell them apart. A `trap` that returns several answers as one list is refused too, unless one mistake does lead to them all (every even number circled): write that one as a table with its `mistake`.

```
[[problem.trap]]
gives = '''
let a = Fraction(given.a)
let b = Fraction(given.b)
(a.top + b.top) / (a.bottom + b.bottom)
'''
mistake = { en = "adds the tops and adds the bottoms" }
[[problem.trap]]
gives = "given.a * given.b"
mistake = { en = "multiplies in place of adding" }
```

**An answer that is a word, in each language.** Where the pack has two languages and the answer is a word (a day, even or odd, yes or no), state it in each. The check is run once for each language and is handed `language`, the one being checked; it returns the answer in that one, so neither is typed without being worked out. A trap is run the same way. A word the problem itself gives, such as the day it starts from, goes in `given` in each language, `start = { en = "Monday", es = "lunes" }`: each language's text prints its own at `{given.start}`, and the check reads the one being checked (the first, where the answer is the same in every language). A number is stated or given once: `[numbers.<code>]` says how a language writes it. A `unit` is given in every language of the pack or in none.

```
answer = { en = "Friday", es = "viernes" }
show_as = "text"
check = """
let days = if language == "es" { ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] }
  else { ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] }
days[mod(positionOf(days, given.start) + given.more, known(7))]
"""
```

**Answers that vary.** Where many answers are right ("write a fraction between 2/5 and 3/5"), say `varies = true`, state one right answer and list one to six wrong ones in `wrong`. The check then tests an answer in place of working one out: it is handed `answer` and returns true or false, and it has to take the stated answer and refuse every one in `wrong` and what each trap gives. `fits(value)` says whether the answer being tested is that value, for a problem with a few right answers. The key prints "Answers vary. For example:" and the answer; say what every right answer has in `look_for`.

```
answer = "1/2"
varies = true
wrong = ["2/5", "3/5", "7/10"]
check = "answer > given.low && answer < given.high"
```

**An answer that is about right.** For an estimate, a measurement or a reading from a graph, `within` says how far from the stated answer an answer may be: `answer = "900"` with `within = "50"` takes 850 to 950, and the key prints "about 900 (accept 850 to 950)". The check works out the exact value, which has to land in that range; it may return a decimal here. A trap has to land outside it. A list answer takes one distance for all or one for each: `within = ["0.5", "5"]`.

**Solve and explain.** `look_for` on a checked problem lists what to look for in the explanation, as on an open one. The key prints it under the answer and says a program checked the answer and not the explanation.


**Parts.** A problem that asks (a), (b), (c) of one situation gives two to eight `[[problem.part]]` tables, lettered in the order given. The problem keeps what the parts share: `id`, `level`, `form`, `given`, `text` (the stem), `figure`, `hints`, `work` and one `solution`. Each part has `text` and its own `answer` and `check`, and may have `show_as`, `unit`, `cross_check`, `trap`, `choices`, `varies`, `within` and `look_for`; or it is `open = true` with `look_for`. Each part is checked alone and listed as `garden.a`, `garden.b`, so an id has no point in it. The solution states each checked part's answer at `{answer.a}`, `{answer.b}`, and may print what any part kept. On a challenge problem each checked part needs its own `cross_check`. A young sheet has no parts.

```
[[problem]]
id = "garden"
level = "stretch"
form = "direct"
figure = { shape = [[0, 0], [8, 0], [8, 5], [0, 5]], sides = ["{given.long} m", "{given.wide} m", "", ""] }
key_figure = { table = [["fence (m)", "{answer.a}"], ["area (m²)", "{answer.b}"]] }
[problem.given]
long = 8
wide = 5
[problem.text]
en = "A garden is a rectangle {given.long} m long and {given.wide} m wide."
[[problem.part]]
answer = "26"
check = "2 * (given.long + given.wide)"
trap = "given.long + given.wide"
unit = { en = "m" }
text = { en = "How long is the fence that goes all the way round it?" }
[[problem.part]]
answer = "40"
check = "given.long * given.wide"
unit = { en = "m²" }
text = { en = "What is its area?" }
[[problem.part]]
open = true
text = { en = "A second garden has the same area and a shorter fence. Draw one, and say how you know." }
look_for = { en = ["A rectangle nearer to a square, with the same area.", "Adds its four sides and gets less than 26 m."] }
[problem.hints]
en = ["Which measurement goes round the edge?", "The fence has two long sides and two short sides.", "The area is rows of square metres."]
[problem.solution]
en = ["The fence is 2 × ({given.long} + {given.wide}) = {answer.a} m.", "The area is {given.long} × {given.wide} = {answer.b} m²."]
[problem.work]
en = "Label what you find for each part."
```

**The things of a list answer, one at a time.** `{}` is the whole answer. Where an answer states several things (`answer = "9, 15"`), `{answer.1}` is the first and `{answer.2}` the second, in the steps of the solution and in `key_figure`: `key_figure = { bond = ["{given.total}", "{answer.1}", "{answer.2}"] }`. A solution that states each thing in its place needs no `{}` in its last step. These places are for the key only: not the text, the hints or the sheet's own picture. A list of more than nine things numbers on: `{answer.10}`, `{answer.11}`.

**A place is written only where it is filled in.** `{}` and `{answer.N}` go in the solution and `key_figure` (and an example's steps); `{given.name}` and `{kept.name}` where the section above says. Anywhere else, and spelled any other way (`{ }`), a place would print as written, so it is refused, and so is `{math}`, which the kit does not fill in. A plan's quick check and its steps are held to the same rule. Braces in LaTeX, `\(\frac{3}{5}\)`, are LaTeX and not places.

**Two worked examples, or one solved two ways.** Give `[[example]]` twice for two examples (each with its own numbers). To show two methods side by side, give one example two `[[example.method]]` tables in place of `steps`, each with a `name` and two to five `steps`, which print the one checked answer at `{}` and what the check kept.

```
[[example.method]]
name = { en = "Partial products" }
steps = { en = ["{given.a} × 10 = {kept.tens}", "{given.a} × 4 = {kept.ones}", "{kept.tens} + {kept.ones} = {}"] }
[[example.method]]
name = { en = "Double and halve" }
steps = { en = ["Double {given.a} to get {kept.double}, and halve {given.b} to get {kept.half}.", "{kept.double} × {kept.half} = {}"] }
```

A pack in a language beyond `en`/`es` gives a few more `[words.<code>]` keys, each only when it uses the field: `lookFor` and `explanation` (a checked problem with `look_for`), `varies` and `forExample`, `about` (with `{}`) and `accept` (with `{low}` and `{high}`).

## An open problem

`open = true` is a problem with no one answer for a program to work out: draw, explain, make up your own. It has no `answer`; `look_for` lists what the teacher looks for, and `key_figure` may show one response. What the key shows is held to the problem's words: a number in `look_for` or `key_figure` must be stated by the problem, written as `{given.name}`, or worked out on its own line (`17 × 20 = 340 and 17 × 3 = 51, and 340 + 51 = 391`); any other is a `look`; a number another part answers counts as worked out. A line or a curve the key draws on a plane is one of the graphs the words print in LaTeX, in the text, `look_for` or the key's steps, or it is a `look`. Where the key shows a number worked out from the problem's, a `check` keeps it and returns nothing, and the key writes `{kept.name}`:

```
open = true
given = { a = 3, b = 4 }
text = { en = "Make up a story for {given.a} + {given.b}, and finish the number bond." }
figure = { bond = ["?", "{given.a}", "{given.b}"] }
check = 'keep("sum", given.a + given.b)'
key_figure = { bond = ["{kept.sum}", "{given.a}", "{given.b}"] }
look_for = { en = ["A story that puts {given.a} things and {given.b} things together, {kept.sum} in all."] }
```

A kept value goes where a label of the key's picture or a line of `look_for` goes. A check on an open problem must keep something; where the problem does have one answer, give it `answer` and `check` and leave out `open`.

## Pictures

Each picture has a label that a screen reader says in its place: its numbers, the points of a plane and of a number line with their coordinates, a path's numbers. On the worksheet, a label that would say the problem's own answer says `"?"` there, so a clock to read is "?" and not its time; the key says it. Where the label says too little, as for a scene, things to pick, a spinner, a pattern or things to match, or where a reading question should describe the drawing without the answer, give `alt`, in each of the pack's languages, and it is said instead: `alt = { en = "A clock. The short hand is between 3 and 4; the long hand points to 6.", es = "Un reloj. La aguja corta está entre el 3 y el 4; la larga señala el 6." }` (at most 300 characters each; plain text in a pack of one language). Any picture but a table takes it.

Give numbers and the page draws the picture. When a problem asks about its picture, read the answer from `figure` in `check` so the key cannot disagree with what is drawn. Never let a picture give the answer away (`"?"` where asked). In `key_figure`, write `"{}"` for the checked answer, in a label or where a number goes (a bar's height, how many counters): the key draws it from the answer, and an answer typed there by hand is refused, alone or with its sign or unit (`"72°"` is written `"{}°"`). Every other number the key's picture adds or changes has to be vouched for: see **Numbers on the key's picture** under "Math and checks". Nothing typesets a picture's labels, so math in one is drawn with its signs: write `x^{2}`, `\sqrt{3}/2`, `\frac{1}{2}` or `a_1` and the label reads x², √3/2, 1/2 or a₁, and counts as that many characters.

```
figure = { box = [5, 2, 3] }                      # [length, width, height], whole numbers from 1 to 20
figure = { box = [5, 2, 3], fill = "full" }       # with the lines between its unit cubes
figure = { box = [5, 3, 4], fill = "layer" }      # only the bottom layer of unit cubes
figure = { box = [4, 3, "?"], fill = "layer" }    # the height is what the problem asks for: drawn open
figure = { box = ["2 1/2", 3, 4], unit = "ft" }   # any edges, drawn in proportion: a fraction, a decimal in quotes, up to 10000
figure = { box = [25, "?", 15], unit = "cm" }     # "?" for any one edge; a letter such as "w" is written as it is
figure = { box = ["2 1/2", "1 1/2", 2], cube = "1/2", unit = "in" }   # packed with cubes half an inch on an edge
figure = { box = [4, 3, 12], diagonal = "?", floor_diagonal = "5" }   # the line through the box, and the one across its floor
figure = { box = [20, 15, 30], water = 20, unit = "cm" }              # a tank with water 20 deep
figure = { box = [[4, 3, 5], [6, 3, 2]], unit = "cm" }                # two or three boxes joined side by side, backs in line
figure = { box = [[6, 4, 2], [3, 4, 3]], join = "top", unit = "m" }   # or one on another
```

A plain `box` of whole edges from 1 to 20 is drawn as unit cubes, and `fill` goes with that one only. With any other edge, or with `unit`, `cube`, `diagonal`, `floor_diagonal`, `water` or `join`, the box is drawn in proportion with each edge written beside it. A diagonal's label that is a number has to be the diagonal those edges make.

```
figure = { solid = "cylinder", radius = 3, height = 8, unit = "cm" }               # the radius across its top, the height beside it
figure = { solid = "cylinder", diameter = 6, height = "?" }                        # "?" for the measurement the problem asks for
figure = { solid = "cone", radius = 3, height = 4, slant = 5, unit = "cm" }        # the height runs inside, so it is measured beside the cone
figure = { solid = "sphere", radius = "2.5", unit = "in" }                         # or diameter = 5
figure = { solid = "pyramid", base = 6, height = 4, slant = 5, unit = "m" }        # a square base, 6 on a side
figure = { solid = "pyramid", base = [8, 6], height = 5 }                          # a base 8 long and 6 wide
figure = { solid = "prism", base = 6, height = 4, length = 10, unit = "ft" }       # a triangle 6 wide and 4 high, running back 10
figure = { solid = "hemisphere", radius = 3, unit = "cm" }                         # a dome; flip = true turns it over, a bowl
figure = { solid = "frustum", radius = 5, top = 3, height = 6, slant = "?" }       # a cone with its tip cut off: top is the radius up there
figure = { solid = "pyramid", sides = 6, base = 4, height = 9 }                    # on a regular base of 3, 5, 6 or 8 sides, each 4 long
figure = { solid = "pyramid", base = [8, 6], height = 4, slant = [5, "5.66"] }     # both slant heights, [front, side], for surface area
figure = { solid = "prism", triangle = [4, 5, 3], length = 10, unit = "cm" }       # on any triangle, by its three sides, the floor first
figure = { solid = "prism", trapezoid = [8, 4, 3], length = 10, unit = "m" }       # on a trapezoid: its bottom, its top and its height
figure = { solid = "prism", sides = 6, base = 3, height = 8 }                      # standing on a regular base of 3, 5, 6 or 8 sides
figure = { solid = "cylinder", radius = 3, height = 8, oblique = true }            # leaning: a cylinder, a cone, a pyramid or a standing prism
figure = { solid = "cone", radius = "r", height = "h", slant = "l" }               # letters for measures, written as they are
figure = { solid = "cylinder", radius = 5, height = 20, water = 12, unit = "cm" }  # water 12 deep, in a cylinder, a cone, a frustum or a bowl
figure = { solid = "cone", radius = 4, height = 10, flip = true, water = ["h", "r"], unit = "ft" }   # a cone on its tip, with the depth and the radius of the water named
figure = { solid = "cone", radius = 4, height = 9, cut = "parallel" }              # cut by a flat sheet level with its base, and the shape the cut leaves
figure = { solid = "cylinder", radius = 3, height = 8, cut = "slanted" }           # cut = "parallel", "perpendicular", or "slanted" on a round solid
figure = { solid = "stack", stack = [{ solid = "cylinder", radius = 4, height = 6 }, { solid = "cone", radius = 4, height = 5 }], unit = "m" }   # two or three solids, one on another, from the bottom up
figure = { solid = "stack", stack = [{ box = [6, 6, 6] }, { solid = "pyramid", base = 6, height = 4 }], unit = "ft" }   # a box takes its three edges
figure = { solid = "row", row = [{ solid = "cylinder", radius = 2, height = 4 }, { solid = "cylinder", radius = 4, height = 8 }], unit = "cm" }   # two or three solids side by side at one scale: similar solids
figure = { solid = "slices", between = ["sqrt(x)", 0], from = 0, to = 4, slice = "square" }   # on the region between two graphs, with every slice across it a square, a semicircle, a triangle or a right triangle
```

A slant height that is written has to be the one the other measures make, and so does the height of a prism's triangle. The shape a cut leaves is a fact the math engine owns: the check returns `cut(figure)`, "circle" for the cone above, and `cut("cone", "perpendicular")` names it with no picture. The volume of a solid of slices is an integral the check works out with `integral`.

```
figure = { cubes = [[2, 1, 1], [1, 0, 0]] }                  # a solid of unit cubes: rows from the back to the front, with how many cubes stand at each spot
figure = { cubes = [[3, 2, 1], [2, 1, 0], [1, 0, 0]], view = "front" }   # the squares seen from the front; view = "side" is from the right, and "top" from above
```

The check reads the solid with `building(figure.cubes)`: `.cubes` is how many cubes, `.surface` the squares on its outside, `.front`, `.side` and `.top` each view (the heights of the columns, and the plan as rows of 1 and 0), and `.seen.front`, `.seen.side` and `.seen.top` how many squares each view has.

```
figure = { net = "box", edges = [2, 3, 4], unit = "cm" }     # the faces of a solid laid flat, from its own measures, with a dashed line at each fold
figure = { net = "cube", edge = 3 }
figure = { net = "cylinder", radius = 3, height = 8, around = "?" }       # around is what is written along the long side of the rectangle
figure = { net = "cone", radius = 3, slant = 5 }
figure = { net = "pyramid", base = 6, slant = 5, unit = "cm" }            # base = [8, 6] with slant = [5, "5.66"] for a base that is not square
figure = { net = "pyramid", sides = 3, base = 4, slant = 4, labels = false }   # on a regular base of 3, 5 or 6 sides; labels = false writes nothing on it
figure = { net = "prism", triangle = [3, 5, 4], length = 7, unit = "cm" }
figure = { net = [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]] }           # squares joined edge to edge: 1 where a square is
```

A net comes from the solid, so it folds into it, and the check works the surface area out from the same numbers: `figure.edges`, `figure.radius`. Whether squares fold into a cube is `folds(figure.net)`, true or false, for a check such as `if folds(figure.net) { "yes" } else { "no" }`.

```
figure = { tiles = [{ tile = "small triangle" }, { tile = "small triangle", join = [1, 2, 2] }] }   # tiles set side by side: the second against side 2 of the first, by its own side 2
figure = { tiles = [{ tile = "trapezoid" }, { tile = "rhombus", join = [1, 1] }, { tile = "triangle", join = [2, 2] }], show = "outline" }   # only the outline of the shape they make: the puzzle
figure = { tiles = [{ tile = "hexagon" }, { tile = "triangle", at = [2, 0], turn = 60, colour = "red" }, { tile = "rectangle", size = [2, 1], at = [4, 0] }, { tile = "parallelogram", at = [9, 0], flip = true }], loose = true }   # tiles that lie apart, each set by where its first corner goes
figure = { tiles = [{ tile = "trapezoid" }, { tile = "triangle", join = [1, 1] }, { tile = "triangle", join = [1, 1], slide = 1 }], show = "lines" }   # the tiles with no colour; slide moves a tile along the side it is set against
```

The tiles are the pattern blocks, `triangle`, `square`, `rhombus`, `thin rhombus`, `trapezoid` and `hexagon`, with sides of 1 (2 along the foot of the trapezoid); the pieces of a tangram, `small triangle`, `medium triangle`, `large triangle`, `square` and `parallelogram`, measured by the side of its square; and a `rectangle` or a `right triangle` of any `size`. A tile's sides are counted anticlockwise from its first corner. The math engine sets each tile and refuses the picture where two tiles overlap, or where they leave a gap or do not join into one shape, unless `loose = true` says they lie apart. The check counts from the picture: `len(figure.tiles)`.

```
figure = { geometry = [{ triangle = "ABC", sides = [3, 4, 5] }, { right = "ABC" }, { segment = "AB", label = "3 cm" }, { segment = "BC", label = "4 cm" }, { segment = "CA", label = "?" }] }   # a diagram built step by step from its measures
figure = { geometry = [{ triangle = "ABC", side = 6, angles = [40, 75] }, { angle = "BAC", label = "40°" }, { angle = "ABC", label = "75°" }, { angle = "ACB", label = "?" }] }   # a side and the angles at its two ends
figure = { geometry = [{ regular = "ABCDEF", side = 2 }, { segment = "AD", as = "dashed" }, { point = "M", mid = "AD" }, { dot = "M" }] }   # a regular polygon, a diagonal and its midpoint
figure = { geometry = [{ point = "A", at = [0, 0] }, { point = "B", at = [6, 0] }, { point = "C", from = "A", turn = 50, far = 5 }, { line = "AB" }, { ray = "AC" }, { angle = "BAC", label = "50°", arcs = 1 }] }   # a line, a ray and the angle between them
figure = { geometry = [{ circle = "O", radius = 3 }, { point = "A", on = "O", turn = 20 }, { point = "B", on = "O", turn = 140 }, { point = "P", at = [6, 0] }, { point = "T", tangent = ["P", "O"], which = 1 }, { segment = "AB" }, { segment = "PT" }, { sector = "AOB", fill = true }] }   # a circle, a chord, a sector and a tangent from P
figure = { geometry = [{ triangle = "ABC", sides = [5, 5, 6] }, { segment = "AB", label = "x + 2" }, { segment = "BC", label = "13" }, { segment = "CA", label = "2x" }], to_scale = false }   # a sketch: its labels are not held to what is drawn
```

Each step of a `geometry` diagram is a table that says what it is with one name: `point`, `triangle`, `regular`, `polygon`, `segment`, `ray`, `line`, `circle`, `arc`, `sector`, `angle`, `right`, `dot` or `text`. A capital letter is printed beside its point, and a small letter names a point to build with. A point is set by `at`, or `from` another with `turn` and `far`, or as the `mid` of two, a `part` of the way, the `foot` of a perpendicular, where two lines or circles `meet`, `on` a circle, or where a `tangent` touches. Marks say what is so: `ticks` for equal sides, `arrows` for parallel ones, `right` for a right angle, `arcs` on an angle. An angle known by a number, as angle 1 is in a proof, has it written in it with `name = "1"`, which is a name and not a size: `{ angle = "AOC", name = "1" }`. The math engine holds a mark and a label that is a number to what is drawn, and refuses a diagram they contradict, unless `to_scale = false` says it is a sketch. The measures a diagram is built from state nothing to the student: only a `label` or a `text` does, and the check reads the measures from `figure.geometry`.

```
figure = { shape = [[0, 0], [6, 0], [6, 2], [4, 2], [4, 5], [0, 5]], grid = true }       # on unit squares to count
figure = { shape = [[0, 0], [6, 0], [6, 4], [0, 4]], sides = ["6 cm", "4 cm", "", ""] }  # a label for each side
figure = { shape = [[0, 0], [5, 0], [5, 3], [0, 3]], sides = ["5 m", "?", "", ""] }      # "?" for the side asked for
figure = { shape = [[0, 0], [8, 0], [3, 4]], sides = ["8 cm", "", ""], dashed = [[3, 0, 3, 4, "4 cm"]] }   # a height
figure = { shape = [[0, 0], [4, 0], [4, 3], [1, 4]], open = true }                        # an open figure: the last corner is not joined back to the first
figure = { shape = [[0, 0], [4, 0], [5, 3], [2, 5], [0, 3]], curved = true }              # a closed figure with curved sides, through its corners
figure = { shape = [[0, 0], [2, 3], [4, 0], [6, 3]], curved = true, open = true }         # an open curve
figure = { shape = "hexagon" }                                                             # a regular polygon by name, standing on a side: triangle to dodecagon
figure = { shape = [[0, 0], [6, 0], [5, 2], [1, 2]], symmetry = true }                     # its lines of symmetry, dashed, worked out by the math engine
```

```
figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2] }                      # a tick every quarter, three numbered
figure = { line = [-5, 5] }                                                       # a tick at each whole number
figure = { line = [0, 1], step = "0.1", labels = "all" }                          # every tick numbered
figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2], points = ["3/4", ["1 1/2", "A"]] }   # two dots, one named
figure = { line = [0, 10], labels = "all", hops = [[2, 5, "+3"], [5, 4, "-1"]] }  # arcs from one number to another
figure = { line = [-5, 5], labels = "all", shade = [[3, "right", "open"]] }       # x > 3: a hollow dot at 3 and a ray to the right
figure = { line = [-5, 5], labels = "all", shade = [["all"]] }                    # every number: the whole line drawn heavy, on to both arrowheads
figure = { line = [-5, 5], labels = "all", shade = [[-1, 3, "open", "closed"]] }  # -1 < x ≤ 3: hollow at -1, filled at 3
figure = { line = [0, 10], labels = "all", shade = [[2, "left"], [7, "right"]] }  # x ≤ 2 or x ≥ 7
figure = { line = [0, 20], step = 5, labels = "all", unit = "$", points = [["12.50", "lunch"]] }   # a unit written with every number: "$" before it, "%", "°C" or another after it
figure = { line = [0, 100], step = 10, labels = "all", unit = "%", blank = [30, 70] }    # a box in place of a number, for the student to write it; the key writes it in
figure = { line = [-20, 10], step = 5, labels = "all", upright = true, points = [[5, "bird"], [-12, "diver"]] }   # standing on end, as a thermometer or sea level
figure = { line = ["9:45", "11:20"], labels = "all", hops = [["9:45", "10:00", "15"], ["10:00", "11:00", "60"], ["11:00", "11:20", "20"]] }   # a line of times: a tick every 5 minutes, written as times
figure = { line = ["11:30", "1:30"], step = 30, labels = "all" }                         # through noon on a 12-hour clock; "13:00" to "18:00" is a 24-hour one
figure = { line = [0, 20], step = 4, labels = "all", double = [0, 5], double_labels = [0, 1, 2, 3, 4], double_blank = [5], names = ["eggs", "cups"] }   # a double number line: a second scale along the same ticks
figure = { line = [0, 60], step = 10, labels = "all", blank = [40], double = [0, 9], double_labels = "all", double_unit = "$", names = ["miles", "cost"] }
```

```
figure = { strip = [{ parts = [[12, "12"], [18, "?"]], total = "30" }] }
figure = { strip = [{ name = "flour", parts = [[2, "2"], [2, "2"]], total = "4" }, { name = "eggs", parts = [[3, "3"], [3, "?"]] }] }
```

```
figure = { shaded = "3/5" }                    # a bar in 5 equal parts, 3 of them shaded
figure = { shaded = "3/8", as = "circle" }     # 3 of 8 slices
figure = { shaded = "7/4" }                    # more than one whole runs on into a second bar; at most 4 wholes
figure = { shaded = ["1/2", "2/4"] }           # up to four, one under the other on wholes of one size, to compare
figure = { shaded = "0/8" }                    # nothing shaded: the student does the shading
figure = { shaded = "4/10", as = "strips" }    # a square cut into equal strips: tenths of one square
figure = { shaded = "3/4", as = "grid" }       # a rectangle cut into rows and columns: fourths as 2 by 2
figure = { shaded = "5/12", as = "grid", across = 4 }   # how many columns: 12 parts as 4 across and 3 down
figure = { shaded = "0.37" }                   # hundredths: 37 of 100 small squares, filled a column of ten at a time
figure = { shaded = "45%" }                    # a percent is hundredths too; "0.7" is 7 of 10 strips
figure = { shaded = "1/2", as = "square" }     # a square cut corner to corner; "3/4" cuts it by both diagonals
figure = { shaded = "2/3", as = "triangle" }   # triangle, square, pentagon, hexagon or octagon, cut from its middle
figure = { shaded = "1/4", unequal = true }    # four parts that are not equal: not fourths
```

`as` is how the whole is cut: `"bar"` into strips, `"circle"` into slices, `"grid"` into rows and columns (up to 100 parts), or a shape of equal sides, cut from its middle to its corners and to the middles of its sides, so the number of parts divides twice its sides. A decimal or a percent is tenths or hundredths, and `F(figure.shaded)` is the amount in a check, whichever way it is written. `unequal = true` cuts the whole into parts of different sizes, to tell from equal ones: a check reads `figure.unequal`.

```
figure = { fraction_wall = [1, 2, 3, 4, 6, 8, 12] }                       # a fraction wall: one whole in each row, cut into that many equal parts, each with its name in it
figure = { fraction_wall = [1, 2, 4, 8], shade = ["3/4", "5/8"] }         # shade so many parts of a row, to compare
figure = { fraction_wall = [2, 3, 6], labels = false }                    # no names; labels = "first" names only the first part of each row
```

```
figure = { area_model = [23, 14] }                                        # 23 × 14: a column for 20 and for 3, a row for 10 and for 4, and a cell for each product
figure = { area_model = [345, 27], products = true }                      # the products printed on the worksheet too
figure = { area_model = ["x + 3", "x + 2"] }                              # two expressions, taken apart by their terms
figure = { area_model = ["2.4", "1.5"] }                                  # decimals by their places; "2 1/2" is 2 and 1/2
figure = { area_model = [[10, 10, 3], 6] }                                # the parts as you give them
figure = { area_model = ["2/3", "1/4"] }                                  # two fractions: a square cut both ways, one shaded and one hatched, and their product is the part with both
figure = { area_model = [23, 14], as = "lattice" }                        # lattice multiplication: a cell for each pair of digits
```

The math engine takes each number apart and works out every cell. The worksheet leaves the cells empty to fill in, unless `products = true`, and the key always shows them, so a partial product on a key is never typed by hand. A lattice's key has each cell's tens over its ones and the product down the left side and along the bottom.

```
figure = { table = [["cups", 2, 4, 6], ["eggs", 3, 6, "?"]] }                  # names down the left side
figure = { table = [["x", "y"], [1, 4], [2, 8], [3, ""]], headers = "top" }    # names across the top
figure = { table = [["", "Walk", "Bus"], ["Grade 6", 12, 18], ["Grade 7", 20, 10]], headers = "both" }   # names down the side and across the top: a two-way table
```

A table has up to 13 rows of 13 cells, which is a multiplication chart to 12 with its names. One of more than 8 rows or 10 cells across is drawn with smaller cells.

```
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]] }                             # a bar for each name, on a scale that counts in ones
figure = { bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", 0]], step = 10, top = 50, title = "Books read", axes = ["Day", "Books"] }
figure = { bar_graph = [["0-9", 3], ["10-19", 6], ["20-29", 4]], joined = true }             # bars that touch: a histogram
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]], flat = true, axes = ["Pet", "Children"] }   # on its side
figure = { bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], step = 5, legend = ["Grade 3", "Grade 4"] }      # two bars to a name
figure = { bar_graph = [["2020", 520], ["2021", 540]], from = 500, step = 10, top = 550 }    # a scale that starts at 500, its break marked: a graph to judge
figure = { bar_graph = [["0", "1/8"], ["1", "3/8"], ["2", "3/8"], ["3", "1/8"]], step = "1/8", joined = true }   # a decimal or a fraction in quotes: the chance of each number of heads
figure = { bar_graph = [["Mon", 3], ["Tue", -2], ["Wed", 5]] }                               # a bar below 0 hangs from the line at 0
figure = { bar_graph = [["Rent", "950.50"], ["Food", 420]], step = 250, unit = "$" }         # unit goes with each number of the scale: "$" before it, "%" or another after
figure = { bar_graph = [["Grade 6", 12, 18], ["Grade 7", 20, 10]], step = 5, legend = ["Dog", "Cat"], stacked = true }   # the numbers of a name one on another, up to four: a segmented bar
figure = { bar_graph = [["Grade 6", 12, 18], ["Grade 7", 20, 10]], legend = ["Dog", "Cat"], stacked = true, share = true }   # every bar as 100%, each part its share
```

```
figure = { histogram = [3, 7, 12, 9, 4], edges = [140, 145, 150, 155, 160, 165], step = 2, axes = ["Height (cm)", "Students"] }   # how many in each class, and where the classes begin and end
figure = { histogram = [30, 40, 25], edges = [0, 10, 30, 35], density = true }               # classes of unequal width: a bar is its count for each unit of its width, so its area is its count
figure = { histogram = [3, 7, "", 9, 4], edges = [140, 145, 150, 155, 160, 165], step = 2, top = 12 }   # "" is a bar the student draws
```

A histogram has 2 to 20 classes. A count can be a share of the whole, written in quotes: `histogram = ["0.15", "0.35", "0.3", "0.2"]` with `step = "0.05"`. A check reads the counts and the edges: `figure.histogram[2]`, `figure.edges`.

```
figure = { line_graph = [["Jan", 12], ["Feb", 15], ["Mar", 9], ["Apr", 18]], step = 3, title = "Price ($)", axes = ["Month", "Dollars"] }   # a dot over each name, joined in turn
figure = { line_graph = [["2019", 520, 505], ["2020", 540, 515], ["2021", 535, 530]], from = 500, step = 10, top = 550, legend = ["North", "South"] }   # two lines, on a scale from 500
figure = { line_graph = [["Mon", "2.5"], ["Tue", "3.25"], ["Wed", ""], ["Thu", "1.75"]], step = "0.5", top = 4 }   # "" is a value the student plots; the line breaks there
```

```
figure = { line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }                               # one X for each value, stacked where a number repeats
figure = { line_plot = ["1/2", "1/2", "3/4", 1, "1 1/4"], scale = [0, 2], step = "1/4", title = "Leaf lengths (in)" }
figure = { line_plot = [], scale = [0, 10] }                                                 # no data: the student draws the marks
figure = { line_plot = [[1, 2, 2, 3], [2, 3, 3, 4, 5]], names = ["Before", "After"], scale = [0, 6] }   # two or three plots, each over its own copy of the scale
```

A line plot takes up to 300 values, as the results of a simulation are, and 40 over one number: a tall stack is drawn closer, as dots. Its scale has up to 60 steps, and past 24 only some are numbered.

```
figure = { stem_leaf = [34, 41, 45, 52, 58, 58, 63], title = "Scores" }                      # the math engine sorts the data and writes a key under the plot: 3 | 4 = 34
figure = { stem_leaf = ["3.4", "4.1", "4.5"], leaf = "0.1" }                                 # leaf is what the last digit counts: 1, 10, 100, "0.1" or "0.01"
figure = { stem_leaf = [[34, 41, 45], [38, 47, 47]], names = ["Class A", "Class B"] }        # two lists back to back, the first to the left of the stems
```

A check reads the data of a stem-and-leaf plot as it is given: `Data(figure.stem_leaf).median()`.

```
figure = { circle_graph = [["dogs", 6], ["cats", 4], ["fish", 2]] }                          # each part with its name and its number
figure = { circle_graph = [["walk", 50], ["bus", 30], ["car", 20]], numbers = false, title = "How we get to school" }
figure = { circle_graph = [["Rent", "62.5"], ["Food", 25], ["Other", "12.5"]], unit = "%" }  # any numbers above 0, each with its unit
```

```
figure = { box_plot = [2, 5, 7, 9, 12], scale = [0, 14], step = 2 }                          # least, first quarter, median, third quarter, greatest
figure = { box_plot = ["1.5", "2.5", 3, "4.5", 6], scale = [0, 6], title = "Hours of reading" }
figure = { box_plot = [30, 38, 45, 52, 60], outliers = [10, 85], scale = [0, 90], step = 10 }   # outliers are dots of their own, and each whisker ends at the last value that is not one
figure = { box_plot = [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]], names = ["Class A", "Class B"], scale = [0, 14], step = 2 }   # two to four on one scale, the first at the top
```

A value marked as an outlier is one: more than 1.5 times the width of the box beyond it. `Data(list).outliers()` finds them and `Data(list).whiskers()` where the whiskers then end. With several box plots, `outliers` is a list for each in turn, `[]` for one with none.

```
figure = { gantt = [["Dig", 0, 3], ["Pour", 3, 5], ["Frame", 5, 12]], unit = "days" }         # a bar for each job, from when it starts to when it ends
figure = { gantt = ["A 3", "B 2 A", "C 4 A", "D 5 B C"], critical = true, unit = "weeks" }   # jobs as Schedule takes them: each starts as soon as the jobs before it are done
```

A chart of 2 to 12 jobs. Given as `"B 2 A"`, the math engine works out when each job starts, and `critical = true` draws the jobs with no time to spare in a darker tone. A check reads the same jobs: `Schedule(figure.gantt).length()`.

**Diagrams of structure.** Each of these is set out by the math engine from the same roads, sets, branches, pairs, rules or bricks its check reads, so the picture and the answer cannot differ, and nothing in it is placed by hand.

```
figure = { network = ["AB 7", "AC 9", "AF 14", "BC 10", "BD 15", "CD 11", "CF 2", "DE 6", "EF 9"] }   # places joined by roads, each road with its length on it
figure = { network = ["Ana Ben 4", "Ben Cal 2", "Ana Cal 5"], places = { Ana = [0, 0], Ben = [4, 0], Cal = [2, 3] } }   # where each place stands, across and then up
figure = { network = ["AB", "BC", "CA", "CD"], arrows = true }                                # one-way roads, each from its first end to its second, and no lengths
figure = { network = ["A 3", "B 2", "C 4 A", "D 1 A B", "E 5 C D"], as = "jobs" }             # a project: a box for each job with its time, and an arrow from each job it waits on
```

A network of up to 12 places and 24 roads, written as a check gives them to `Network`: `Network(figure.network).tree().weight`. Left to itself, the math engine stands the places round a circle in the order the roads name them, and `places` puts each where the pack says. `weights = false` leaves the lengths off. On a key, `highlight = "tree"` draws the shortest tree heavy and `shortest = ["A", "E"]` the shortest way between two places, both found by the math engine, and `highlight = ["AB", "BC"]` the roads it names. With `as = "jobs"` the list is jobs as `Schedule` takes them, and `critical = true` draws the jobs with no time to spare heavy.

```
figure = { venn = ["Soccer", "Basketball"], inside = { A = 15, AB = 7, B = 11, none = "?" } }   # what each part holds: A is the first set only, AB both, none outside them
figure = { venn = ["even", "prime", "under 6"], inside = { A = [6, 8, 10], B = [7, 11], C = [1], AC = [4], BC = [3, 5], ABC = [2], none = [9] } }   # three sets, and the things in each part
figure = { venn = ["A", "B"], shade = "A and not B" }                                         # the part a statement about the sets names, shaded
```

A Venn diagram of two or three sets. A check calls the sets A, B and C in the order they are named, and reads what a part holds from the picture: `40 - figure.inside.A - figure.inside.AB - figure.inside.B`. A part holds a number, a label of up to 8 characters or a list of up to 8 things. `shade` is a statement written with A, B, C and the words and, or and not, as `"not (A or B)"` or `"(A or B) and not C"`, or the parts to shade by name, `shade = ["AB", "none"]`. A sorting grid with two questions, a Carroll diagram, is a `table` with `headers = "both"`.

```
figure = { chips = [4, 2] }                                                                   # 4 positive chips over 2 negative ones
figure = { algebra_tiles = "x^2 - 3x + 4" }                                                   # a square, three strips and four units, each in the colour of its sign
figure = { algebra_tiles = ["2x + 3", "7"], as = "equation" }                                 # the two sides of an equation on a mat
figure = { algebra_tiles = ["x + 2", "x + 3"], as = "product" }                               # two factors along the edges of a rectangle, and the tiles of their product inside
```

Chips are up to 20 of each sign, and `pairs = 2` rings two zero pairs, as a key does. Algebra tiles are drawn from an expression in one letter, up to 4 squares, 10 strips and 20 units, and a list of expressions puts each in a row of its own. With `as = "product"`, `inside = false` leaves the rectangle empty to fill in. A check reads the same expression: `P(figure.algebra_tiles[0]) * P(figure.algebra_tiles[1])`.

```
figure = { tree = [{ to = "R", p = "3/5", then = [{ to = "R", p = "2/4" }, { to = "B", p = "2/4" }] }, { to = "B", p = "2/5", then = [{ to = "R", p = "3/4" }, { to = "B", p = "1/4" }] }] }   # two draws without putting back
figure = { tree = [{ to = "H", then = [{ to = "H" }, { to = "T" }] }, { to = "T", then = [{ to = "H" }, { to = "T" }] }] }   # no chances: a tree to count the ways
figure = { factor_tree = 60 }                                                                 # 60 split down to its prime factors, each in a circle
figure = { factor_tree = 360, split = [36, 10], blank = "ends" }                              # how the top is split first, and the prime factors left to write in
```

A tree of up to 4 stages and 16 ends. The chances on the branches from one point add up to 1, `"?"` is a chance to find, and on a key `ends = true` writes the chance of each whole way through at its end, multiplied out by the math engine. A check reads the same branches: `Tree(figure.tree).chance("R", "R")` is 3/10. A factor tree is of a whole number from 4 to 100000; `blank = "all"` leaves everything under the top to write in.

```
figure = { mapping = [[1, 4], [2, 5], [1, 6]], names = ["Input", "Output"] }                  # each input and each output once, and an arrow for each pair
figure = { machine = ["× 3", "+ 2"], in = 4, out = "?" }                                      # what goes in, a box for each rule, and a box to write what comes out
figure = { machine = ["?"], in = [1, 2, 3], out = [5, 10, 15], names = ["in", "out"] }        # several numbers through one machine, and its rule to find
```

A mapping diagram of up to 12 pairs; `arrows = false` leaves the arrows for the student to draw. `Relation(figure.mapping).function()` says whether each input has one output. A function machine has 1 to 4 rules, each a sign and a number with `+ - × ÷ ^`, and what it shows going in and coming out has to agree with them. `Machine(figure.machine).out(figure.in)` runs it and `.in(14)` runs it backwards.

```
figure = { circuit = "(p and q) or not r" }                                                   # a gate for each sign of the statement, wired as it is put together
figure = { circuit = "(p and q) nor r", inputs = { p = 1, q = 0, r = 0 }, out = "?", names = true }   # the value on each input, a box for the output, and each gate named
```

A logic circuit drawn from a statement with `not`, `and`, `or`, `xor`, `nand` and `nor`: up to 8 inputs and 5 gates in a row. A letter the statement uses twice is an input twice. `out` is what is written where the circuit ends: `"?"` for a box, a name such as `"X"`, or the 0 or 1 its gates give. A check reads the same statement: `if Logic(figure.circuit).value(figure.inputs) { 1 } else { 0 }`.

```
figure = { number_pyramid = [[""], ["", ""], [3, 5, 4]] }                                     # rows of bricks from the top down, each brick the sum of the two under it
figure = { number_pyramid = [[20], [8, ""], ["", 5, ""]] }                                    # bricks given anywhere, as long as they settle the rest
figure = { pascal = 6 }                                                                       # six rows of Pascal's triangle, from the 1 at the top, which is row 0
figure = { pascal = 8, blank = [[4, 2], [6, 3]] }                                             # numbers left out by row and place, both counted from 0
```

A number pyramid of 2 to 6 rows. `bricks(figure.number_pyramid)` works out every brick, so `bricks(figure.number_pyramid)[0][0]` is the top one, and it refuses bricks that leave more than one pyramid or that none has. On a key, `solved = true` writes every empty brick in, tinted. Pascal's triangle has 2 to 13 rows, and `highlight = [[5, 2]]` tints a number, as a key does. A check reads a number of it with `choose(5, 2)`.

A key's diagram is read with the answer in it. Where a `key_figure` writes `"{}"` in a brick, on a branch, or by what goes into or comes out of a machine or a circuit, the checker puts the answer there and holds the diagram to its own rule: the brick is the sum of the two under it, the chances from one point add up to 1, the machine's rules turn what went in into what came out, and the circuit's gates give the output for the inputs shown. An answer the diagram does not bear out stops the pack, as does a circuit on the worksheet that shows an output its gates do not give. Bricks a key types in are held to the pyramid as well, and those the worksheet's bricks settle need no `keep`.

```
figure = { plane = [[0, 10], [0, 10]] }                                                      # the first quadrant, empty, to plot on
figure = { plane = [[-5, 5], [-5, 5]], points = [[2, 3, "A"], [-4, 1, "B"], [0, -2]] }       # four quadrants, and three points, two of them named
figure = { plane = [[0, 10], [0, 50]], step = [1, 5], axes = ["Hours", "Miles"], lines = [[0, 0, 2, 10]] }
figure = { plane = [[-4, 4], [-5, 5]], curves = [{ poly = [-4, 0, 1] }], segments = [[-2, 0, 2, 0]] }
figure = { plane = [[-4, 4], [-2, 6]], curves = [{ through = [[-4, 4], [0, 0], [4, 4]] }] }  # straight pieces through points: y = |x|
```

A curve can be drawn from the function itself. Write it as an answer is written: `2 sin(x)`, `1/(x - 2)`, `√(x + 3)` or `sqrt(x + 3)`, `|x - 1|` or `abs(x - 1)`, `e^x`, `ln(x)`, `log_2(x)`, `π` or `pi`. The graph breaks where the function jumps or has no value. `node scripts/check_answers.mjs` reads every expression of a picture and refuses one it cannot read or one that draws nothing on the plane.

```
figure = { plane = [["-2π", "2π"], [-3, 3]], step = ["π/2", 1], curves = [{ fn = "2 sin(x)", name = "y = 2 sin x" }] }   # a function of x, on an axis counted in π
figure = { plane = [[-6, 6], [-6, 6]], curves = [{ fn = "1/(x - 2)" }], lines = [[2, -6, 2, 6, "dashed", "x = 2"]] }      # it breaks at x = 2; the asymptote is a dashed line with a name
figure = { plane = [[-4, 4], [-2, 6]], curves = [{ fn = "x + 3", to = 1, ends = ["arrow", "open"] }, { fn = "x^2", from = 1, ends = ["closed", "arrow"] }] }   # two pieces: from and to, and what is at each end
figure = { plane = [[-5, 5], [-5, 5]], curves = [{ relation = "x^2 + y^2 = 9" }, { relation = "x^2/16 - y^2/4 = 1", dashed = true }] }   # an equation in x and y: a circle, a hyperbola
figure = { plane = [[-4, 4], [-4, 4]], curves = [{ x = "3 cos(t)", y = "2 sin(t)", t = [0, "2π"], arrows = true }] }   # a path traced as t goes on, with the way it is traced
figure = { plane = [[-5, 5], [-5, 5]], curves = [{ r = "2 + 2 cos(θ)" }, { r = "θ/2", theta = [0, "2π"], dashed = true }] }   # polar curves on x and y axes
figure = { plane = [[-5, 5], [-5, 5]], rays = [[1, 2, 4, 4, "open"]], segments = [[-4, -2, 1, 2, "closed", "open"], [0, 0, 3, -2, "arrow", "v"]], points = [[1, 3, "open"]] }
figure = { plane = [[-5, 5], [-5, 5]], shade = [{ where = ["y <= 2x + 1", "y > -x"] }] }     # where every inequality holds; the edge of < or > is dashed
figure = { plane = [[0, 4], [0, 8]], curves = [{ fn = "x^2/2" }], shade = [{ between = ["x^2/2", 0], from = 1, to = 3 }] }   # the area between two graphs, here a curve and the x axis
figure = { plane = [[-2, 3], [-1, 4]], curves = [{ fn = "x^2" }, { fn = "x + 1" }], shade = [{ between = ["x^2", "x + 1"] }] }   # with no from and to: the region the two graphs close in, from where they first cross to where they last do
figure = { plane = [[0, 4], [0, 8]], curves = [{ fn = "x^2/2" }], rectangles = { fn = "x^2/2", from = 0, to = 4, count = 4, at = "left" } }   # at = "left", "right", "middle" or "trapezoid"
figure = { plane = [[-3, 3], [-3, 3]], slope_field = "x - y" }                               # a short mark at every crossing of the grid, as steep as dy/dx is there
figure = { plane = [[0, 5], [-3, 3]], curves = [{ fn = "sqrt(x)" }], shade = [{ between = ["sqrt(x)", 0], from = 0, to = 4 }], revolve = "x-axis", slice = 3 }   # what is shaded, turned about a line: its mirror image, the rim each end sweeps out, and a slice at x = 3 with its disc or washer
figure = { plane = [[-3, 3], [0, 5]], curves = [{ fn = "x^2" }], shade = [{ between = [4, "x^2"], from = 0, to = 2 }], revolve = "y-axis", shell = 1 }   # revolve = "x-axis", "y-axis", "y = -1" or "x = 2"; shell is a strip along the line, with the shell it sweeps out
figure = { plane = [[0, 10], [0, 10]], points = [[2, 2, "A"], [8, 2, "B"], [5, 8, "C"]], cells = true }   # the cell about each point: every place nearer it than any other point
figure = { plane = [[0, 5], [1, 1000]], scale = ["linear", "log"], curves = [{ fn = "4^x" }] }   # a y axis that counts in powers of ten
figure = { plane = [[0, 2], [0, 2]], step = ["1/2", "1/2"], points = [["1/2", "3/2", "P"]] }  # a grid of halves
```

After the numbers of a point, a segment, a ray or a line come the words for how it is drawn, and then its name: `"open"` and `"closed"` are a hollow and a filled dot (a segment takes two, in the order of its ends, or one for both), `"dashed"` draws it dashed, and `"arrow"` puts an arrowhead at a segment's second point, which makes it a vector. A ray runs from its first point through its second to the edge of the plane. `ends` of a curve is one word for both ends or `[first, last]`, each `"open"`, `"closed"`, `"arrow"` or `"none"`.

```
figure = { polar = 5, points = [[3, "2π/3", "A"]], curves = [{ r = "2 + 2 cos(θ)" }] }       # a polar grid: rings to 5, a spoke every π/6, a point by its r and its angle
figure = { polar = 8, step = 2, spokes = 8, angles = "degrees", points = [[4, "45°", "P", "open"]] }   # rings every 2, a spoke every 45°; angles = "none" writes none
```

```
figure = { unit_circle = "7π/6" }                                                            # one angle turned from the x axis, to find its point
figure = { unit_circle = "150°", coordinates = true, triangle = true, name = "P" }           # for a key: (-√3/2, 1/2) worked out by the math engine, and the triangle it comes from
figure = { unit_circle = ["0°", "30°", "45°", "60°", "90°", "120°", "135°", "150°", "180°"], coordinates = true }   # up to 16 angles, each with its point
```

```
figure = { normal_curve = [70, 4], shade = [74, 78] }                                        # mean 70, standard deviation 4: the bell over 58 to 82, shaded from 74 to 78
figure = { normal_curve = [100, 15], shade = [[85, 115, "68%"], [130, "inf", "2.5%"]], title = "Scores" }   # regions with labels; "-inf" and "inf" are the tails
figure = { normal_curve = [0, 1], labels = "z", shade = [["-inf", "-1.5"]] }                 # the line marked in z from -3 to 3
```

```
figure = { sign_chart = "3x^2 - 6x - 9", at = [-1, 3], name = "f′(x)" }                      # a number line cut at -1 and 3, with the sign over each stretch: the math engine works the signs out
figure = { sign_chart = "3x^2 - 6x - 9", at = [-1, 3], name = "f′(x)", signs = false }       # the same chart with no signs, for the student to fill
figure = { sign_chart = "(x - 2)/(x + 1)", at = [-1, 2], arrows = true }                     # a hollow dot where there is no value; arrows that rise and fall with the sign
figure = { sign_chart = "cos(x)", at = ["π/2", "3π/2"], from = 0, to = "2π" }                # the chart of one stretch of the line
```

```
figure = { space = [4, 5, 4], points = [[2, 3, 4, "P"]] }                                    # x, y and z axes, and a point found by its dashed lines
figure = { space = [4, 4, 4], step = 2, segments = [[0, 0, 0, 2, 4, 2, "arrow", "v"], [0, 0, 0, 4, 0, 2, "arrow", "dashed", "w"]] }   # vectors in space
```

```
figure = { objects = 7 }                           # seven counters in a row; more than ten start a second row
figure = { objects = 14, row = 5 }                 # in rows of five
figure = { objects = [4, 3] }                      # two groups, one under the other, lined up to match one to one
figure = { objects = [3, 0], as = "apple" }        # a group of none: each group lies on a plate, and one plate is empty
figure = { objects = [4, 4, 4], as = "star" }      # equal groups make an array: three rows of four stars
figure = { objects = 9, scatter = true }           # spread about, not in rows
figure = { objects = [3, 5, 2], as = ["circle", "star", "square"], scatter = true }    # mixed together, to sort and count
figure = { objects = 7, crossed = 2 }              # the last two crossed out: 7 take away 2
figure = { objects = 4, as = "frog" }              # four frogs: a small picture of a real thing
figure = { objects = 5, as = "red circle" }        # in a colour you name
figure = { objects = [3, 2], as = ["big blue fish", "small yellow duck"] }    # big or small, to sort and compare by size
```

```
figure = { ten_frame = 7 }                 # five counters along the top row and two below
figure = { ten_frame = 14 }                # more than ten runs on into a second frame
figure = { ten_frame = [8, 5] }            # 8 counters and 5 more in outline: 8 + 5, making a ten on the way
figure = { ten_frame = 0, frames = 2 }     # two empty frames for the student to fill
figure = { ten_frame = 9, crossed = 3 }    # the last three crossed out
```

```
figure = { blocks = 134 }           # one flat of a hundred, three rods of ten and four ones
figure = { blocks = [0, 13, 4] }    # [hundreds, tens, ones] drawn as given: 134 as 13 tens and 4 ones
```

```
figure = { bond = [8, 5, 3] }         # the whole on top, joined to its two parts below
figure = { bond = [8, 5, "?"] }       # "?" for the number asked for
figure = { bond = [10, 2, 3, ""] }    # three parts; "" is an empty circle to fill in
```

```
figure = { tally = 7 }                                                              # a five and two more
figure = { tally = 47 }                                                             # up to 60
figure = { tally = [["dogs", 7], ["cats", 4], ["fish", 0]], title = "Our pets" }    # a chart; 0 leaves a row to fill in
```

```
figure = { pictograph = [["dogs", 4], ["cats", 3], ["fish", 5]] }                              # one picture for each
figure = { pictograph = [["red", 8], ["blue", 6]], each = 2, as = "star", title = "Votes" }    # each star stands for 2
figure = { pictograph = [["red", 7], ["blue", 4]], each = 2, as = "star" }                     # 7 is three stars and half of one; a quarter and three quarters are drawn too
```

```
figure = { clock = "3:30" }    # the long hand on the 6, the short hand halfway from the 3 to the 4
figure = { clock = "" }        # a face with no hands, for the student to draw them
figure = { clock = "7:15 p.m." }                 # a.m. or p.m. written under the face
figure = { clock = "15:40" }                     # a time on a 24-hour clock: the hands stand at 3:40
figure = { clock = "10:05 a.m.", as = "digital" }   # the time on a display, as it is written; "" is an empty display
```

```
figure = { money = ["quarter", "dime", "dime", "penny"] }    # a name in quotes is a coin
figure = { money = [10, 5, 1, 1] }                           # a number is a bill of that many dollars
figure = { money = ["half dollar", "dollar coin", "nickel"] }
figure = { money = ["quarter", "dime", "nickel", "penny"], values = false }    # no value written on a coin: it is told by its size, its colour and its edge
figure = { money = ["€2", "€1", "50c", "20c", 5], currency = "euro" }          # euro coins from 1c to €2, and notes
figure = { money = ["£1", "50p", "20p", "5p", 10], currency = "pound" }        # pound coins from 1p to £2: the 20p and 50p have seven sides
```

Coins are drawn in proportion to the real ones, in their metal. `coin("dime")`, `coin("50c")` and `coin("£1")` are what each is worth in hundredths, so `sum(map(figure.money, "name", coin(name)))` adds a picture of coins up.

```
figure = { ruler = 6, unit = "in" }                                                     # numbered from 0 to 6
figure = { ruler = 12, unit = "cm", measure = [0, 7] }                                  # something to measure, from 0 to 7
figure = { ruler = 6, unit = "in", marks = "1/2", measure = [[0, "3 1/2"], [0, 5]] }    # half-inch marks, two things to compare
figure = { ruler = 8, measure = [1, 6] }                                                # a thing that does not start at 0
figure = { ruler = 6, unit = "in", marks = "1/4", measure = [0, "4 3/4"], as = "crayon" }   # a thing by name laid along the ruler, as long as it measures
figure = { ruler = 4, unit = "in", marks = "1/16", measure = [1, "2 5/16"], as = "paperclip" }   # sixteenths of an inch
figure = { ruler = 30, unit = "cm", measure = [[0, 17], [0, 9]], as = ["green leaf", "fish"] }   # up to 30 units long
figure = { ruler = 6, marks = "1/8", life_size = "in", measure = [0, "2 3/8"], as = "crayon" }   # printed at its true size: an inch on it is an inch on the paper
figure = { ruler = 15, marks = "1/10", life_size = "cm" }                               # 15 centimetres with millimetres, at its true size
```

A ruler is a picture unless `life_size` says `"in"` (up to 6) or `"cm"` (up to 15): then it prints at its true size on every sheet, the young sheet too, for a student to lay a real thing on or to check with a real ruler. Print at 100%, not "fit to page".

```
figure = { span = 5, of = "crayon", with = "cube" }      # units laid end to end: a crayon 5 cubes long, and 5 cubes touching under it
figure = { span = 3, of = "leaf", with = "paperclip" }
figure = { span = 8 }                                    # a bar, and 8 cubes
```

The one number draws the thing and the units, so the count is the length: a check reads `figure.span`.

```
figure = { thermometer = 23, scale = [-10, 40], marks = 5, unit = "°C" }           # the liquid stands at 23; a number every 5 and a small mark for each degree
figure = { thermometer = "", scale = [0, 50], marks = 5 }                           # an empty tube, to colour in
figure = { beaker = 350, scale = [0, 500], step = 100, marks = 4, unit = "mL" }     # a measuring jug filled to 350
figure = { dial = "3.5", scale = [0, 10], marks = 2, unit = "kg" }                  # a dial with its needle at 3.5
figure = { dial = 240, scale = [0, 500], step = 100, marks = 5, unit = "g", as = "scale" }   # a weighing scale: the dial with a pan on top
figure = { balance = [["apple"], ["cube", "cube", "cube"]], tilt = "left" }         # a balance: what lies in each pan, and the side that goes down
figure = { balance = [["x", "x", "1"], ["7"]] }                                     # level; anything that is not a thing by name is a weight with that written on it
```

A tool that is read has a `scale`, the numbers at its two ends. `step` is how far apart its numbers are (left out, the math engine picks one that gives at most ten), and `marks` how many parts smaller marks cut a step into. The reading is the first number, so a check returns `figure.thermometer`, `figure.beaker` or `figure.dial`, and `""` is a tool with no reading. A check reads `figure.tilt` for the heavier side of a balance.

```
figure = { calendar = "2027-03", marked = [12, 25] }                     # March 2027, set out by the math engine from the day its first falls on; two days ringed
figure = { calendar = "2026-08", start = "monday" }                      # weeks that begin on Monday
figure = { calendar = [30, "wednesday"], title = "June" }                # any month: 30 days, the first a Wednesday
```

`weekday(figure.calendar, 12)` is the day of the week of the 12th, as `"Friday"`, and `weekday("2027-03-12")` of a date. The month and the days are named in the sheet's language.

```
figure = { protractor = 40 }                      # one side along the baseline to the right, the other at 40 degrees
figure = { protractor = 130, from = "left" }      # the angle opens from the left end, so it is read on the other scale
figure = { protractor = [30, 100] }               # neither side on 0: the sides cross the scale at 30 and at 100
figure = { protractor = "" }                      # no angle: for the student to draw one
```

```
figure = { five_frame = 3 }    # three counters, filled from the left
figure = { five_frame = 0 }    # an empty frame for the child to fill
```

```
figure = { card = 3 }    # 3 over three dots in a five frame
figure = { card = 8 }    # past 5, a ten frame
```

```
figure = { path = 5 }                       # boxes numbered 1 to 5
figure = { path = 10, missing = [4, 7] }    # the boxes for 4 and 7 left empty, for the child to write them
figure = { path = 20 }                      # past ten it runs on into a second row
figure = { path = 10, from = 20, step = -1, missing = [17, 16] }    # counting back from 20: the key writes the numbers left out
figure = { path = 12, from = 5, step = 5 }  # counting in fives
```

```
figure = { dice = 5 }                       # the face of a die
figure = { dice = [3, 4] }                  # up to six dice
figure = { domino = [3, 5] }                # a domino: 0 to 9 dots on each half
figure = { domino = [[3, 5], [0, 2]] }      # up to four
figure = { fingers = 7 }                    # fingers held up: five on one hand and two on the other
figure = { fingers = 3, hands = 2 }         # both hands drawn, though one would do
figure = { beads = 12 }                     # a string of beads, which change colour every five
figure = { beads = [7, 5] }                 # a gap between the groups
figure = { cube_train = [4, 3] }            # cubes snapped together, each group in a colour of its own
figure = { cube_train = [2, 3, 1], upright = true }    # a tower
figure = { trace = 3, times = 5 }           # a numeral to go over with a pencil, in dots, five times along a line, with a dot where the pencil starts
figure = { trace = "A" }                    # anything else is its outline in dots
figure = { growing = [[1], [1, 2], [1, 2, 3], "?"] }                              # a pattern that grows: each figure is its columns of tiles, and "?" is room to draw the next
figure = { growing = [[1], [1, 3, 1], [1, 1, 5, 1, 1]], align = "middle" }        # columns about the middle: a cross that grows by 4
```

The numbers draw the dots, the fingers, the beads, the cubes and the tiles, so a check reads them: `sum(figure.dice)`, `figure.fingers`, `sum(figure.growing[2])` for how many tiles the third figure has. `labels = false` leaves the numbers off the figures of a pattern that grows.

```
figure = { number_chart = [1, 100] }                                                 # a hundred chart, ten to a row
figure = { number_chart = [1, 120], missing = [34, 57, 99], shade = [10, 20, 30] }   # numbers to write in, and a pattern shaded
figure = { number_chart = [0, 49], across = 5 }                                      # five to a row
```

```
answer = "1, 3"                                                       # which ones to circle: the first and the third
figure = { pick = ["blue fish", "red apple", "blue car"] }
answer = "2"                                                          # the group with more
figure = { pick = [{ objects = 3, as = "frog" }, { objects = 5, as = "frog" }] }
answer = "3"                                                          # the frame that shows 4
figure = { pick = [{ ten_frame = 7 }, { five_frame = 2 }, { ten_frame = 4 }] }
answer = "2"                                                          # graphs to choose from: any graph, chart or diagram can be a thing to pick or to match, drawn small enough for two side by side
figure = { pick = [{ plane = [[-4, 4], [-4, 4]], curves = [{ fn = "x^2 + 2" }] }, { plane = [[-4, 4], [-4, 4]], curves = [{ fn = "x^2 - 2" }] }, { plane = [[-4, 4], [-4, 4]], curves = [{ fn = "2 - x^2" }] }] }
answer = "2"                                                          # numerals to choose from
figure = { pick = [3, 4, 5] }
answer = "1"                                                          # something written to choose from: a word, a time, a fraction
figure = { pick = [{ label = "three" }, { label = "five" }, { label = "3:00" }] }
answer = "1"                                                          # number lines to choose from: the one with a dot on 7
figure = { pick = [{ line = [0, 10], points = [7] }, { line = [0, 10], points = [4] }] }
answer = "2"                                                          # boxes to choose from: the one that holds 27 cubes
figure = { pick = [{ box = [4, 3, 2] }, { box = [3, 3, 3] }] }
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

```
answer = "2, 3, 1"                                                    # the apple goes to the second below, and so on
figure = { match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }
answer = "2, 1, 2"                                                    # two groups may share a partner
figure = { match = [[{ objects = 2, as = "duck" }, { objects = 3, as = "frog" }, { objects = 2, as = "cat" }], [{ card = 3 }, { card = 2 }]] }
answer = "3, 1, 2"                                                    # written things, in two columns: the first on the left goes to the third on the right
figure = { match = [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]], as = "text" }
```

With `as = "text"` the two lists are columns of written things, 2 to 8 in each: expressions, numbers or words of up to 30 characters. The key draws the lines from the checked answer, and a check works the answer out from the same columns: `pairing(figure.match)` joins each thing on the left to the one thing on the right that is equal to it, as a number or as an expression, and refuses a thing with no partner or with two.

```
answer = "red circle"                                                 # what goes in the box
figure = { pattern = ["red circle", "blue square", "red circle", "blue square", "?"] }
answer = "heart, star"                                                # one for each box
figure = { pattern = ["star", "star", "heart", "star", "star", "?", "?"] }
answer = "small frog"                                                 # a pattern can be one of size
figure = { pattern = ["big frog", "small frog", "big frog", "?"] }
answer = "8, 12"                                                      # a pattern of numbers, written in numerals
figure = { pattern = [2, 4, 6, "?", 10, "?"] }
check = "Pattern(figure.pattern).unit"
answer = "star, heart, heart"                                         # the child rings the part that repeats; the key rings the checked answer
figure = { pattern = ["star", "heart", "heart", "star", "heart", "heart", "star", "heart", "heart"], ask = "unit" }
check = "Pattern(figure.pattern).mistake"
answer = "5"                                                          # the child circles the thing that breaks the pattern: its place from the left
figure = { pattern = ["red circle", "blue square", "red circle", "blue square", "blue square", "blue square"], ask = "mistake" }
answer = "heart"                                                      # the part that repeats ringed, found by the math engine, to show it
figure = { pattern = ["star", "heart", "heart", "star", "heart", "?"], ring = "unit" }
```

A pattern is 3 to 12 things. One that shows every thing, with no "?", asks the child to ring the part that repeats, `ask = "unit"`, or circle the thing that breaks it, `ask = "mistake"`, and the key rings the checked answer. `ring = "unit"` or `ring = "mistake"` on any pattern rings that part itself, where the math engine finds it, to show a child what to look for; the math engine refuses a ring where the pattern has no such part.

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

```
figure = { spinner = [1, 2] }                                         # two halves
figure = { spinner = [1, 2, 3, 1, 2, 3] }                             # six parts, each number twice
figure = { spinner = ["red", "blue", "red", "green"] }                # parts in a colour
figure = { spinner = ["apple", "fish", "cat"] }                       # a thing in each part
figure = { spinner = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }                 # up to 12 parts
figure = { spinner = ["red", "blue", "green"], sizes = [3, 2, 1] }    # parts of unequal size: a half, a third and a sixth
```

A picture with two or more colours that tell things apart (parts of a spinner, things by colour, shapes and regions filled with a colour) gives each colour a texture as well, so a black-and-white copy keeps them apart: lines one way for red, dots for blue, lines across for green, upright lines for orange, crossed lines for purple, rings for pink and a grid for brown. Yellow, gray, black and white differ in how light they are. A pack whose sheets are copied in colour can leave the textures off with `in_colour = true`, a line at the top of the pack.

The sheets print on the printer's own paper, letter or A4, and fit its width. A pack for one kind of paper names it with `paper = "letter"` or `paper = "a4"`, a line at the top of the pack, and `build_page.py --paper a4` does the same for one build.

```
figure = { shaded = ["0/5", "0/5"] }                                               # the worksheet: two bars to shade
key_figure = { shaded = ["3/5", "4/5"] }                                           # the key: shaded as it should be
key_figure = { table = [["cups", 2, 4, 6], ["eggs", 3, 6, "{}"]] }                 # the empty cell, filled in
key_figure = { line = [0, 2], step = "1/4", labels = [0, 1, 2], hops = [["3/4", "1 1/4", "+1/2"]], points = [["1 1/4", "{}"]] }
key_figure = { strip = [{ parts = [[3, "3"], [3, "3"], [3, "3"]], total = { en = "{} eggs", es = "{} huevos" } }] }
key_figure = { bond = [8, 5, "{}"] }                                               # the missing part, filled in
key_figure = { ten_frame = "{}" }                                                  # the empty frame, filled with as many as the answer
key_figure = { clock = "{}" }                                                      # the hands, drawn at the answer, such as "3:30"
key_figure = { path = 10 }                                                         # the missing numbers, written in
key_figure = { bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", "{}"]], step = 10, top = 50 }    # the bar the student drew, as tall as the answer
key_figure = { line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }                 # the marks the student drew
key_figure = { histogram = [3, 7, "{}", 9, 4], edges = [140, 145, 150, 155, 160, 165], step = 2, top = 12 }   # the bar the student drew
key_figure = { line = [-5, 5], labels = "all", shade = [[3, "right", "open"]] }    # the inequality the student graphed
key_figure = { protractor = "{}" }                                                 # the angle the student drew, the answer in degrees
key_figure = { plane = [[0, 10], [0, 10]], points = [[3, 4, "{}"]] }               # the point plotted, named with the answer
key_figure = { plane = [[-5, 5], [-5, 5]], curves = [{ fn = "{}" }] }              # the graph of the answer, y = 2x - 3 or x^2 - 4, drawn from the answer itself
key_figure = { plane = [[-6, 6], [-6, 6]], curves = [{ relation = "{}" }] }        # the same for an answer that is an equation in x and y, x^2 + y^2 = 25
key_figure = { plane = [[-5, 5], [-5, 5]], shade = [{ where = ["{}"] }] }          # the region where the answer holds: x >= 2, y <= 2x + 1, or a system stated y <= 2x + 1, y > -x
key_figure = { sign_chart = "3x^2 - 6x - 9", at = "{}", arrows = true }            # the chart cut at the numbers the answer lists, -1, 3
key_figure = { unit_circle = "150°", coordinates = true, triangle = true }         # the point's exact numbers, worked out by the math engine
```

```
figure = { table = [[{ en = "cups", es = "tazas" }, 2, 4], [{ en = "eggs", es = "huevos" }, 3, "?"]] }
```

## A thing of your own

Define custom things under `[things.NAME]` (up to 24 per pack) on a `[-11, 11]` square using flat vector `parts` (1 to 48 back-to-front parts, each a path, a circle, or an oval; fills: `main`, `light`, `dark`, `white`, `ink`, `line`, `dashed`, named colours with optional `light`/`dark`, or `#RRGGBB` hex colours, each optionally preceded by `soft` for no-stroke shading/highlights hidden in outline colouring mode or `thin` for a finer 0.9px stroke; optional `tall`/`long` stretch interval), OR a single isolated raster stamp `image = "assets/elf.png"` (local PNG, JPEG or WebP next to the pack, `<= 350 KB`, inlined by `build_page.py` and stamped exact N times by the kit so every count stays code-verified). An `image` stamp may also theme a built-in illustrated object such as `duck`, `cat`, `frog`, `apple`, or `cup` so every object in a book shares one art style; geometric shapes and solids (`triangle`, `circle`, `cube`, `cone`, etc.) cannot be replaced. Add `outline = "assets/elf-outline.png"` (a black-and-white version) or vector `parts` if any problem asks the child to colour the thing in (`mark = "color"` or a colour name). Never draw or generate trademarked characters, logos, or real people.

```toml
format_version = 2
grade = "K"
sheet = "young"
langs = ["en"]
cite = { "us-fl.best-math-2025" = ["MA.K.M.1.2"] }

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
check = "positionOfLargest(figure.tall) + 1"
figure = { pick = ["candle", "candle", "candle"], tall = [1.5, 2.5, 1], mark = "color" }
[problem.text]
en = "Color the tallest candle."

[[problem]]
id = "longest"
answer = "3"
check = "positionOfLargest(figure.long) + 1"
figure = { pick = ["pencil", "pencil", "pencil"], long = [2, 1, 3] }
[problem.text]
en = "Circle the longest pencil."

[[problem]]
id = "cupcakes"
answer = "4"
check = "figure.objects"
figure = { objects = 4, as = "big cupcake" }
choices = [3, 4, 5]
[problem.text]
en = "Count the cupcakes. Circle the number."
```

## A sheet for young children

Use `sheet = "young"` for non-readers (`"PK"` or `"K"`; adult reads aloud; child circles `choices`, marks/joins/completes pictures with `key_figure`, draws with `open = true`, or writes one numeral with optional `unit`; 1–3 activities per page; `[for_adult]` guidance at foot).

```toml
format_version = 2
grade = "K"                        # "PK" for pre-K
sheet = "young"
langs = ["en"]
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1"] }   # for pre-K, "us-fl.early-learning-math-2017" = ["V.A.3"]: see "Standards"

[title]
en = "Count to five"

[for_adult]                        # one line at the foot of the sheet: what it practises and how to use it
en = "Counting up to 5 things. Read each direction aloud, once. Let the child touch each thing as they count it."

[[problem]]
id = "frogs"
answer = "4"
check = 'figure.objects'           # read off the picture, so the key cannot disagree with what is drawn
figure = { objects = 4, as = "big frog" }
choices = [3, 4, 5]                # the child circles one. The key circles the checked answer
[problem.text]                     # one direction, at most 80 characters, said the way you would say it to the child
en = "Count the frogs. Circle the number."
[problem.hints]                    # optional: one to three things to say if the child is stuck
en = ["Touch each frog as you say its number."]

[[problem]]
id = "ducks"
answer = "5"
check = 'figure.objects'
figure = { objects = 5, as = "big duck", scatter = true }
[problem.unit]                     # optional; printed beside the box
en = "ducks"
[problem.text]
en = "Count the ducks. Write the number."     # no choices, so the sheet prints a large box to write in

[[problem]]
id = "blue"
answer = "1, 3"
check = 'filter(range(1, len(figure.pick) + 1), "n", contains(figure.pick[n - 1], "blue"))'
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

## A book for young children

`sheet = "book"` prints the pack as a book for a child who does not read yet, to work through at home with an adult: a cover with a line for the child's name, a page for the adult with what is in the book, one activity to a page with its page number, and the answers at the back, each page drawn as it looks finished, nine to a page. Every rule of the young sheet holds: one direction of at most 80 characters, `choices` to circle, a picture to mark or complete with `key_figure`, `open = true` to draw, or one numeral in a box. A page whose key has a picture is answered on the picture, so it gets no box: say so in the direction ("Write it in the circle", "Draw them"). Things print in outline, to be colored in, and a key's colored answer stays colored; `in_colour = true` prints them in color. `samples/princess-drawing-book` is a whole kindergarten year of 40 pages.

A book adds a cover, chapters, and a story line and a note for the adult on each page:

```toml
format_version = 2
grade = "K"
sheet = "book"
langs = ["en"]                     # with ["en", "es"], one book in each: build_page.py --lang en, then --lang es
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1", "MA.K.NSO.1.3"] }

[title]
en = "Princess Lila's Royal Year"  # the cover's title

[for_adult]                        # on the page for the adult, above what is in the book
en = "Read the line of the story on each page aloud, then the direction. The answers are at the back."

[cover]
figure = { scene = [{ thing = "house", at = [4.6, 2.4], size = 4 }, { thing = "tree", at = [1.6, 2], size = 3 }, { thing = "sun", at = [8, 5], size = 1.4 }], room = [9, 6] }
subtitle = { en = "Kindergarten math to count, draw and color" }   # at most 240 characters

[[chapter]]                        # the parts of the book, in order; the page for the adult lists each and its first page
id = "count"
title = { en = "Counting in the castle" }    # at most 60 characters, printed on the chapter's first page
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.1"] }   # optional: what of the pack's citations its pages work to, at the foot of each

[[chapter]]
id = "parade"
title = { en = "The royal parade" }
cite = { "us-fl.best-math-2025" = ["MA.K.NSO.1.3"] }

[[problem]]
id = "stars"
chapter = "count"                  # every page names its chapter; a chapter's pages come together, in the chapters' order
answer = "4"
check = 'figure.objects'
figure = { objects = 4, as = "big star", row = 2 }
story = { en = "Princess Lila counts the stars from her window." }        # at most 200 characters, read before the direction
text = { en = "Count the stars. Write the number." }
for_adult = { en = "Let your child touch each star once as they count." }  # at most 240 characters, at the foot of the page

[[problem]]
id = "duck"
chapter = "parade"
answer = "3"
check = 'positionOf(figure.pick, "big duck") + 1'
figure = { pick = ["big cat", "big dog", "big duck", "big frog"], mark = "circle" }
story = { en = "The animals march in a parade. The cat is first." }
text = { en = "Circle the duck. Is it first, second or third?" }
```

A chapter cites only what the pack cites, framework and code together. Where every chapter says what it works to (`cite = {}` says none of it), together they cover every standard the pack cites; a practice needs no chapter. The cover's picture is either a `figure` (such as a `scene` of the pack's own things) or a local illustration `image = "assets/cover.png"` (PNG, JPEG or WebP, `<= 1.5 MB`, inlined by `build_page.py`, with optional `outline = "assets/cover-outline.png"` for the black-and-white colouring edition and optional `alt`). Any page of a book—or any `[[chapter]]` when `chapter_pages = true`—may also carry an optional storybook scene `art` (`image`, optional `outline`, optional `alt`) to accompany compact math diagrams like a number line, tracing row or number path (keep decorative story art free of conflicting countable groups; the finished answers grid shows only the math `figure`). Custom `[things.NAME]` stamps with `image` and `outline` work the same way throughout the book—including theming built-in objects like `duck`, `cat`, `frog` or `apple`—printing `outline` on coloring pages, `image` on colored answers, and `image` everywhere when `in_colour = true`. The book's characters are its own: draw or generate original characters, and never use a character from a book, a film or a toy. `story` and `for_adult` are optional on each page. Print the Book tab at 100%: each page is a sheet of paper. A pack in a language beyond English and Spanish gives `belongsTo`, `contents` and `answers` in `[words.<code>]`, and `forAdult` where a page has a note.

### Customizing layout (`[layout]`, CSS and `layout.js`)

Any sheet may include a `[layout]` table with `orientation = "portrait" | "landscape"` (also settable via `build_page.py --orientation`), `one_per_page = true | false` (places the header and worked examples on Page 1 and each practice problem on its own full page, mirrored 1-to-1 on the answer key), `work_space = "grid" | "blank" | "lined" | "none"` (default `"grid"`; `"blank"` replaces the graph-paper grid with open white paper and updates directions accordingly), and an optional local stylesheet `css = "layout.css"` (`<= 64 KB`, self-contained with no `@import` or remote URLs; also settable via `build_page.py --css`). Individual problems on gridded worksheets may also set `work_rows` (whole number `4` to `24`) to request that many `.25 in` grid rows instead of the level default. `[theme]` also accepts `strip = "none"` to omit the decorative bar under the masthead, and built pages link each cited code to its place in its framework's source.

A book (`sheet = "book"`) also supports declarative layout options and a custom layout script in `[layout]`:
- `style = "classic" | "storybook" | "playful" | "minimal"` (default `"classic"`).
- `frame = "none" | "line" | "double" | "rounded" | "dashed"` (defaults to `"double"` in `"storybook"`, `"none"` otherwise).
- `art_position = "auto" | "top" | "bottom" | "left" | "right"` (`"auto"` puts art on top in portrait and on the left in landscape).
- `chapter_pages = true | false`: inserts a dedicated chapter opener page before each `[[chapter]]` (using optional `chapter.art`).
- `answers_per_page = 4 | 6 | 9` (defaults to `9` in portrait, `6` in landscape).
- `script = "layout.js"` (or `build_page.py --layout layout.js`): a local ES module exporting `export default function layout(book, kit)` for completely custom page designs while keeping every math figure, choice, text and answer kit-verified. It runs when the page is built, not in the page, so it builds strings and does not touch a `document`. `book` provides `title`, `subtitle`, `orientation`, `layout`, `cover`, `chapters`, `items` (each with `id`, `number`, `story`, `text`, `art`, `figure`, `fitFigure(maxWide, maxScale)`, `writeBox`, `choices`, `fitChoices(scale)`, `forAdult`, `answer`), and `words`. `kit` provides `esc`, `page(inner, extraClass, attrs)`, `cover()`, `inside()`, `chapterPage(chapter)`, `activity(item)`, and `answers(perPage)`. Return an HTML string or `{ pages | html, css, className }`.

## A drill sheet

For facts the student already knows how to work out and is making quick: `sheet = "drill"`, and `minutes` for the time the sheet gives (1 to 20). Each `[[problem]]` is a short fact, at most 40 characters in each language, with its `id`, `answer`, `check` and `text`, and nothing else: no hints, solution, work line, picture, form or worked example. The sheet sets the facts in columns, each with a line for its answer, prints the time and a chart of eight boxes for the scores, to meet or beat the last one, and the key is the answers at a glance. Up to 100 facts; put the easier ones first. A pack in a language other than English or Spanish gives `time` (`"... {} ..."`, with `{}` for the minutes) and `tries` in `[words.<code>]`.

```toml
sheet = "drill"
minutes = 3

[[problem]]
id = "f1"
answer = "63"
check = "9 * 7"
[problem.text]
en = '\(9 \times 7 =\)'
es = '\(9 \times 7 =\)'
```

## A second version

For a retake or a form B: the same problems with other numbers. A problem gives each other version in a `[[problem.version]]` table, with its own value of every given and the answer they lead to; its words, hints and steps are the problem's, so write its numbers as givens (`{given.rows}`) and they follow. A version also changes the problem's `figure`, `key_figure` or `choices` where they hold numbers, and for a problem with parts it states each part's answer in `part = [{ answer = "..." }, ...]`. A problem with no version is the same in every version, and every problem with versions gives the same number of them, up to three: versions B, C and D. `pack_file.py` and `check_answers.mjs` check every version; `build_page.py --version B` builds the page of one, and its sheet and key say which on the masthead. A pack in a language other than English or Spanish gives `version` (`"... {}"`, with `{}` for the letter) in `[words.<code>]`.

```toml
[[problem]]
id = "hall"
answer = "84"
check = "given.rows * given.seats"
[problem.given]
rows = 12
seats = 7
# ... its text, hints, solution and work, with {given.rows} and {given.seats}
[[problem.version]]
given = { rows = 13, seats = 8 }
answer = "104"
```

## A page for students

The page `build_page.py` makes by default is the teacher's: its key and the checks are on it, and in its source. For a page to hand to students, build with `--students`. The page is the lesson, if there is one, and the worksheet, with no key, no checks, and nothing for the adult. Its worksheet is drawn when the page is built, in each language the page shows, and the page carries none of the pack's answers, checks, hints or solutions. It is built only from a pack whose every answer `check_answers.mjs` confirms, with nothing to look at again; otherwise the build says what to put right.

Answering on screen is kept as it is and not offered: build it only when asked for a page students answer on screen. `--students --on-screen` gives each problem a box to answer on screen: the student types an answer and presses Check, and it says right or not yet, read the way the math engine reads a stated answer (`7/5`, `1 2/5` and `1.4` are the same, a letter is taken for a choice, and an answer about right anywhere in its range). Each incorrect value shows the next hint, up to three. A correct value that needs a different form gets a prompt about the form. An open problem, a proof or one whose answers vary gets no box. This page carries the whole pack, to read each answer against, so a student who reads its source can find the answers: it is for practice, not a test. A young sheet is answered on paper and is not built on screen. Neither box nor button prints.

## Things to do and things to print

Use `[[activity]]` (adult-led card: `title`, `goal`, `need`, `how`, optional `ask`, `watch`, `easier`, `harder`, `minutes`) and `[[material]]` (printable pieces: `title`, `pieces`, `across`, `copies`, `cut`, optional `note`, `match`, `fair`).

- `match = 2` (up to 4) says the pieces come in sets to match, one set after another, such as a numeral and then its dots. The math engine reads the number, amount of money or time each piece shows (a numeral, number words, a fraction, `35¢`, a time, or a ten frame, five frame, card, objects, tally, blocks, money, shaded or clock picture) and refuses a set whose pieces show different things, or a piece it cannot read.
- `fair = true` says each spinner on the page gives each of its outcomes the same chance; the math engine refuses a spinner that does not.
- The words of a card and a page are read as a problem's are (see "Math and checks"): an equation of numbers that does not hold is a look, and LaTeX a page cannot typeset fails.

No program checks whether a game works or a card teaches what its goal says; inspect the built page and never copy published games, boards, or characters.

```toml
format_version = 2
grade = "PK"
sheet = "young"
langs = ["en"]
cite = { "us-fl.early-learning-math-2017" = ["V.A.3"] }   # Florida's standards for four-year-olds: see "Standards"

[title]
en = "Walk the path to 10"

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
fair = true                        # each number comes up as often: the math engine checks the spinner
pieces = [{ path = 10 }, { spinner = [1, 2, 1, 2] }]
[material.title]
en = "The board and the spinner"
[material.note]                    # optional: one line for the adult
en = "To spin: hold a pencil point on the dot, through a paper clip, and flick the clip."

[[material]]                       # cards to cut apart
across = 4
copies = 1
match = 2                          # pairs, one after the other: the math engine checks each numeral against its dots
pieces = [1, { five_frame = 1 }, 2, { five_frame = 2 }, 3, { five_frame = 3 }, 4, { five_frame = 4 }, 5, { five_frame = 5 }]
[material.title]
en = "Numerals and dots, 1 to 5"
[material.note]
en = "After the game: match each numeral to its dots."
```

## Math and checks

### Generate a checked algebra lesson

For an equation or inequality in one letter, write a top-level problem like this. Standalone `[[item]]` entries need only the `math` field.

```toml
[[problem]]
id = "balance"
level = "practice"
form = "direct"
math = { operation = "isolate", statement = "3x+2=5" }

[[problem]]
id = "reverse"
level = "practice"
form = "backwards"
math = { operation = "isolate", statement = "5/6<=-2/3*x", prompt = "words", graph = true }
```

Put the original expression on either side of the comparison. Use one real letter, exact numbers, parentheses and `+ - * /`. Write `3x`, `3(x-1)` or explicit products. Group fractional divisors as in `x/(2/3)`. Use `< <= > >=` or the corresponding inequality symbols. A lesson is made for the math the engine can show: one operation on the unknown, as in `x + 2 = 5` or `5/6<=-2/3*x`; two, a shift with multiplication or division, as in `3x+2=5`; or the unknown on both sides or repeated (see Grade 8 below). A statement whose unknown is alone already, or cancels at once as in `0x+5=4`, has no step to teach and is refused.

The math engine generates the text, work instruction, hints, solution, check, key and requested response from the statement. Omit those fields when authoring. A changed generated field fails verification. Use English, Spanish or both. The optional `variable` and `domain = "real"` must agree with the problem. Cite what the lesson works to in `[cite]`, from any framework the kit has: for Florida, a one-step inequality is MA.7.AR.2.1 and a two-step equation MA.7.AR.2.2. A citation never changes the lesson: its answer, words, hints and certificate are the same with no citation, Florida's or California's. A lesson names no standard of its own: `math.benchmark`, format version 1's way, is refused.

| Optional field inside `math` | What the learner does |
|---|---|
| `prompt = "symbols"` (default) | Solve the displayed relation and write the letter alone. |
| `prompt = "words"` | Write the mathematical relation from words, then solve it. |
| `prompt = "tickets"` | Write an equation about a fee or discount, solve it and identify the price per ticket. Use 2–100 tickets and positive cent amounts. Group a per-ticket adjustment inside the parentheses. |
| `prompt = "temperature"` | Use hours relative to noon and a nonzero shift. Identify the unknown rate in °C per hour. Use up to 12 hours before or after noon. |
| `graph = true` | For an inequality, also enter the endpoint, direction and open or closed point. The key shows the matching ray. Without it the inequality is still solved and checked; a standard that asks for the graph, such as Florida's MA.8.AR.2.2, needs it. |

To propose a different solution route for `3x+2=5`, use the following table in place of the first inline `math`. The answer and wording still come from the checker.

```toml
[problem.math]
operation = "isolate"
statement = "3x+2=5"
steps = [
  { rule = "divide", operand = "3", after = ["x+2/3", "=", "5/3"] },
  { rule = "subtract", operand = "2/3", after = ["x", "=", "1"] }
]
```

Use `add`, `subtract`, `multiply`, `divide` or `subtract_from` with an exact operand string. `subtract_from` subtracts each side from the operand. `swap` exchanges sides and omits the operand. Use ASCII comparisons in `after`. Finish with the letter on the left. A worksheet allows eight solution lines including the model line for a written prompt. Student answers accept either orientation. Hints and worked solutions come from the verified moves. Free responses and explanations on paper still need teacher review.

#### Grade 8 equations, graphs and roots

For equations with the unknown on both sides, two-step inequalities and square or cube equations (Florida MA.8.AR.2, California 8.EE.2 and 8.EE.7), choose the operation that fits the original question. Keep both sides intact when the variable occurs on both sides. Cite each standard the lessons work to in the pack's `[cite]`.

```toml
[[problem]]
id = "compare"
level = "practice"
form = "direct"
math = { operation = "isolate", statement = "2(x+1)=2x+3" }

[[problem]]
id = "ray"
level = "practice"
form = "backwards"
math = { operation = "isolate", statement = "1/2>=-2/3(x-1)", graph = true }

[[problem]]
id = "roots"
level = "practice"
form = "direct"
math = { operation = "power_roots", statement = "x^2=12" }
```

- Use the symbolic prompt when the unknown is on both sides or repeated, for an equation or an inequality. A proposed `simplify` step preserves each side. A `subtract_term` step subtracts a variable term from both sides. Give only its nonzero coefficient as `operand`. If the variable cancels, finish on a numerical equality. The math engine distinguishes one solution, all real numbers and no solution.
- Set `graph = true` on a two-step inequality for the student to graph it too, as MA.8.AR.2.2 asks: the student enters an isolated inequality and marks the endpoint, inclusion and direction. Use `symbols` or `words`. Keep the floor of the endpoint between −10,000 and 10,000. Without `graph` the inequality is still solved and checked, and the standards audit is what refuses it as an example of a benchmark that asks for the graph.
- For `power_roots` give a square equal to a nonnegative integer or a cube equal to an integer, with absolute value up to 4,294,967,295. Either side can contain the power. Use one ASCII letter, `^2` or `^3`. The lesson accepts `variable` and `domain = "real"`. Omit `steps`, `prompt` and `graph`. The answer is a set of exact real values. For `x^2=12` both `±√12` and `-2√3, 2√3` work. A decimal approximation or a single positive root fails.

In JSON each `after` is an array of three separate strings, for example `["3x","=","3"]`. A saved certificate uses `"operand": null` for `swap` and `simplify`. In TOML omit that operand. A certificate is the lesson's math alone: its statement, letter, steps, answer, ray and outcome. Any other key, a standard's code among them, is refused.

### Keep what the original denominator excludes

An equation with the unknown in a denominator is solved where every denominator of the equation as it is written is nonzero. Write the equation in the text, in `\( \)`, and give `check` the top and the bottom as they are written, before anything cancels. `solve("ratio", top, bottom, value)` solves top ÷ bottom = value and leaves out every value that makes the bottom zero. `holes(top, bottom)` gives each hole of top ÷ bottom as a point. A key that keeps an excluded value is refused.

Save this example as `items.toml` and run `node src/check_answers.mjs --items items.toml`.

```toml
checker = "dsl"

[[item]]
id = "hole"
text = 'Solve \(\frac{(x - {given.a})(x - {given.b})}{x - {given.a}} = 0\) over the real numbers.'
given = { a = 3, b = 2 }
answer = "2"
check = 'solve("ratio", P(1, -(given.a + given.b), given.a * given.b), P(1, -given.a), 0)'
cross_check = 'solve(P(1, -(given.a + given.b), given.a * given.b)).minus(solve(P(1, -given.a)))'
response = { kind = "set" }

[[item]]
id = "where"
text = 'Where does the graph of \(y = \frac{ {given.top} }{ {given.bottom} }\) have a hole?'
given = { top = "x^2 - 1", bottom = "x - 1" }
answer = "(1, 2)"
check = 'holes(P(given.top), P(given.bottom))'
```

Cancelling `x − 3` leaves `x = 3` excluded, so the key is `2`, not `2, 3`. Changing `b` to 3 gives no solutions: write `answer = "∅"` for that case. Only a generated lesson has a `math` table (`isolate` or `power_roots`, above); `{math}` is not a place the kit fills in.


### Choose the form students must write

`show_as` controls printing. Add `response` when the writing itself is part of the skill. With no form requirement, `0.4`, `2/5` and `40%` are equivalent. A correct value in the wrong form gets a specific prompt and keeps the next hint available.

| Goal | Setting |
| --- | --- |
| Write a decimal | `response = { kind = "decimal" }` |
| Write a fraction in lowest terms | `response = { kind = "fraction", simplified = true }` |
| Use a given denominator | `response = { kind = "fraction", denominator = 12 }` |
| Write a mixed number | `response = { kind = "mixed" }` |
| Write in scientific notation (optional significant figures) | `response = { kind = "scientific" }` or `{ kind = "scientific", figures = 3 }` |
| Leave one variable alone in a comparison | `response = { kind = "isolated", variable = "x" }` with `show_as = "math"` |
| Write an expression multiplied out | `response = { kind = "expanded" }` (with `show_as = "math"`) |
| Write an expression factored | `response = { kind = "factored" }` (with `show_as = "math"`) |
| List distinct solutions in either order | `response = { kind = "set" }` |
| Keep a sequence in order | `response = { kind = "list" }` |

Choose one fraction requirement. Model it in the key. For `fraction`, `decimal`, `mixed` and `scientific`, `show_as` must agree with `response.kind`; `expanded` and `factored` require `show_as = "math"` without `within`. Solution sets and multiple selections already allow reordering. For estimates list the answers in order and use one `within` for all entries or a tolerance for each position. Give tolerances in the requested unit. Use the first language's number marks for a shared key. Students type using the displayed language. A written currency or degree sign must agree with the question.

### Check the calculation and the reasoning

Use parentheses for division by a fraction, as in `2 ÷ (1/2) = 4`. In printed work the math engine also reads `1/2 ÷ 1/4` as division of two fractions and flags division by zero. For an algebraic proof, name the property used at each step. Going from `2x = 6` to `x = 3` can use `Division Property of Equality (by 2)`. The checker tests the stated factor or divisor. A valid Pythagorean equation still needs a teacher to confirm that the triangle is right.

- Write LaTeX inside `\( ... \)` using single-quoted strings (`'...'`) so backslashes are preserved; use `\(\times\)` and `\(\div\)`, never letter `x`; avoid variable `p` if pairing with an animated lesson.
- Checks are written in the math engine's language (see "Checks in the DSL" below), with exact numbers (`2 / 3` is two thirds, `0.1` a tenth), `range(a, b)`, `sum(list)`, `log(number, base)`, `rounded(value, to)`, `figure`, and `given`, with the kinds of answer and the standard methods in the two tables below. Compute the answer—never give a literal. One kind of problem has nothing to work out but the form: it asks for its own number another way, as 5/8 as a decimal, 0.35 as a fraction, 6/8 in simplest form or 7/4 as a mixed number. There the check hands the number back as the problem writes it, `5 / 8` or `F("0.35")`, and the math engine confirms the answer is equal to it. That holds where it is the only number in the problem's text; with a second number there is something to choose or to work out, and the check does it. Several numbers asked for in another form ("write each as a decimal: 1/2, 3/4 and 5/8") are handed back as a list, `[1 / 2, 3 / 4, 5 / 8]`, where they are the only numbers the text states.
- **Answer forms:** the key prints an answer in the form it is stated in, written as it is stated: `"0.75"`, `"1 3/4"`, `"34,206"`, `"$3.50"`, `"40%"`. That takes in the places a number is stated to (`"4.0"` rounded to the tenth, `"6.10%"`), the commas at its thousands (`"4,206"`; from 10,000 and in money the key adds them itself), the sign of its money and whether it has cents (`"$35"`, `"$1,628.89"`, `"€230.30"`, `"2.50 €"`, `"47¢"`, and `"$0.129"` for a price past the cent) and a degree sign (`"72°"`). What the gap gives is written the same way. A list of numbers is printed item by item, each in its form: `"$1.25, $2.50"`, `"1/2, 3/4"`; write a space after each comma of a list. A number may be stated in LaTeX too, `\frac{28}{3}` or `8\frac{2}{3}`, alone or in a list: it is read as the number, and the key prints it in the form `show_as` asks for, or else in the form it is written in (with `show_as = "math"` it is typeset as it stands). Any other answer written in LaTeX, such as a point, `\pm 3` or `\infty`, takes `show_as = "math"`: without it the key would print the code, and the check says so. `show_as` says another form, among them `"scientific"` (1.6 × 10^8, stated `1.6 \times 10^{8}` or `1.6 × 10^8`) and `"repeating"` (stated `0.\overline{45}`); an answer stated in either is read as that form without `show_as`. A percent with no exact decimal is stated `33 1/3%`. A percent and money are stated with their sign, and their check returns a percent as a fraction of the whole (`40 / 100` for 40%) and money in dollars (`350 / 100` for $3.50): a bare `40` shown as a percent is 4000%, and is refused. An answer may be stated as a book sets it, `7½` or `13 000`. Text a check returns is compared as text, with what changes nothing left out of account: capitals, the room around a sign or a comma, which minus sign was typed and how a.m. is dotted. So `300+20+5` matches `300 + 20 + 5`, `8 − 3 = 5` matches `8 - 3 = 5` and `7:45 AM` matches `7:45 a.m.`; words keep their letters and digits their places. When that text also reads as a number, as the date `6/12` does, add `show_as = "text"` and the key prints it as written; in that problem's words `6/1` is then printed as written too. In any other problem write a date as `June 12` or `6/12/2026`: a bare `6/12` is typeset as a fraction.
- **A fraction as it is written:** a check's number says nothing of how it is written, so a stated fraction is normally in lowest terms, in plain marks or in LaTeX and alone or in a list: where the check gives 3/4, `6/8`, `\frac{6}{8}` and `1/2, 6/8` are refused wherever the key would print the fraction as the pack writes it. Asked for in another form (`show_as = "decimal"`), the key prints 0.75 either way and both are taken. To accept 12/20 with a check that gives 3/5, specify `response = { kind = "fraction", denominator = 20 }`. Where the writing is the answer (3/4 with denominator 12, 2.6 as a mixed number in tenths, 4 as a fraction), the check builds it from the problem's numbers and the key prints it so: `Fraction(9, 12)`, `Fraction(3, 4).over(12)` (the same fraction over 12), `Fraction(F("2.6")).over(10).mixed()` for `2 6/10`, `Mixed(2, 6, 10)`. `.improper()`, `.simplest()` and `.value()` (the number) go the other way. The stated answer then has to be written that way: `3/4` is not `9/12`.
- **A unit that agrees:** `unit` is one word in each language, or a word for each count the language tells apart: `en = { one = "hour", other = "hours" }` prints `1 hour` and `144 hours`. The counts are `zero`, `one`, `two`, `few`, `many` and `other`, as the language uses them (Arabic uses all six), and `other` is always given. Beside the blank on the worksheet the word is `other`, which gives nothing away. A fraction below one written as a fraction takes `one` (`3/4 hour`), or `fraction` when given (`fraction = "of an hour"`); a decimal takes `other` (`0.75 hours`). A unit that is a sign stands against its number: `°`, `%`.
- **The unit the question asks for:** where the words ask "how many hours" or "in meters?", the unit is that one, and where they ask for an area or a volume of lengths, it is square or cubic: `cm²`, `cm^2`, `sq cm` or `square centimeters`, not `cm`. In two languages the unit is the same one in each, `meters` and `metros`. Each of these gets a `look` when it does not hold. The math engine reads the names and signs of units in English and Spanish; a thing counted (`goals`, `cups` of a count) is not a unit it holds, and is left to you.
- **Math in the words:** every equation of numbers a page prints is worked out once its `{given...}`, `{kept...}` and `{}` are written in: in a problem's text, hints, solution, steps, `look_for` and `work`, an example's steps, the pack's title and focus, an activity card and a page to print. One that does not hold is a `look` that says what its sides come to: `3 × 6 = 15, where 3 × 6 is 18`. A number rounded on purpose is written with ≈ (`1/3 ≈ 0.33`). An equation with a letter, with different units on its sides, or with words between its numbers (`2:3 = 4:6`, `60 + 60 = 2 hours`) is left alone.
  - **A mistake shown on purpose** is left alone in a `trap`, `choices`, `wrong`, `focus`, and the text and steps of a `form = "mistake"` problem. Anywhere else, put it in quotation marks, as someone's words: `Sam says "3 × 6 = 15". Is he right?`
  - **LaTeX that will not typeset** fails the problem: a brace or a `\(` left open, a bare `%` or `#` (write `\%`), `\left` without `\right`, an environment that is not closed or not known, `&` outside a table, two exponents on one base (`x^2^3`), `\frac` or `\sqrt` without its parts, and a command MathJax does not know, which a page prints in red as it was typed. A command the pack defines with `\newcommand` is known.
- **Line breaks:** a line break in a problem's words is kept, and an empty line leaves a gap, so two plans or the lines of a table can stand one under the other. Write the text in three quotes to break it.
- **Givens:** `[problem.given]` names the numbers a problem states (`eggs = 9`, `flour = "2 1/2"`). Its text prints each at `{given.eggs}` and its checks read `given.eggs`, so the words and the code cannot give different numbers. A picture takes them too: `"{given.long} cm"` in a label, and `"{given.long}"` alone where the picture takes a number, which is then drawn from it. Every given is printed in the text or in the picture. A given can be a list of up to 60 values, as a set of data or the roads of a network is: `times = [9, 72, 105]` prints as `9, 72, 105`, and `given.times` is the list. A word that differs by language is given in each, `start = { en = "Monday", es = "lunes" }`, and is printed in the text only.
- **Every given is used:** a number the problem gives is one its answer comes from, so a given that no `check` or `cross_check` reads, by name, through the picture's label that prints it (`figure.sides[0]` for `"{given.long} cm"`) or by its number written out, gets a `look`. Reading one label reads only the given in it, and counting a list, `len(figure.dice)`, reads the given that filled the whole list and none of the labels in it. Where a number is there to be left out, as in a problem that asks which number is not needed, the check says so, on a line of its own: `extra(given.blue)`. For a problem with parts, a given read by any part is read.
- **An expression is given once:** where a problem prints an expression and its check works on it, give it as text, and both read the same one. `P(given.e)` reads it as the problem prints it: a product with no sign, brackets, a power, a fraction (`x/2 + 1`, `(x + 1)/(x - 1)`), several letters (`2ab + b^2`). A statement of logic is given in plain signs and words, `s = "(p and q) -> p"`, and read with `Logic(given.s)`. Inside `\( ... \)` such a given is set as math, with its brackets as typed; in a sentence it prints as typed. A given holds up to 40 characters and no backslash.

```
check = 'P(given.e)'                              # Simplify \({given.e}\): the same expression the words print
[problem.given]
e = "3(2x - 4) + 5x"
```

  An expression typed whole in the check, `P("3(2x - 4) + 5x")` beside a text that prints it, is the answer written down, and is refused. One built from numbers, `P(1, 5, 6)`, is compared with the math the text prints: where it is a sign or one number away from an expression printed there (x² + 5x + 6 beside a printed x² − 5x + 6), it gets a `look`, and so does a statement of logic typed in the check that is not the one printed. Only math inside `\( ... \)` is read for this.
- **Kept values:** `keep("groups", value)` in `check` hands a value worked out on the way to the hints and the solution, which print it at `{kept.groups}` (a third argument sets its form: `keep("rate", 1 / 4, "percent")` prints 25%). A label of `key_figure` prints one as well: `"{kept.around} cm"`. Keep every number a step works out, so no step states one typed by hand.
- **A value inside math:** in `\( ... \)` a given prints so that the expression reads as its value does, and so does a kept value that is one number or one expression.
  - In front of a letter, a bracket, a root or π it is the number that multiplies it, so a 1 is left out and −1 is a minus sign: `{given.a}x^2 + {given.b}x` with 1 and 5 prints x² + 5x. A 1 anywhere else stays: alone, as a power, before a space or `\text{ cm}`, and in a sentence.
  - A number below zero stands in brackets after a sign of operation, after what it multiplies and before a power: `{given.a} + {given.b}` prints 5 + (−3), `2{given.b}` prints 2(−3), and `{given.b}^2` prints (−3)² and not −3², which is −9. A fraction before a power stands in brackets too, and so does a number in scientific notation beside `\times` or `\div`. Alone, after `=`, in a point or after `x \to` a number prints as it is, and brackets the text writes itself get no second pair.
  - A kept sum stands in brackets wherever it is multiplied, divided, taken away or raised to a power: `2{kept.sum}` prints 2(x + 1).
  - Where LaTeX reads one group, the value is that group whatever its length: `\sqrt{given.n}`, `\sqrt[3]{given.n}`, `x^{given.n}` and `\frac{given.a}{given.b}` need no second pair of braces.
  - A 0 in front of a letter would print a term that is not there, 0x, so `check_answers.mjs` reports it: leave the term out of the text, or use another number. For the usual x − 3 where a given is below zero, write the minus sign in the text and give the size of the number: `x - {given.c}` with 3.
  - A letter straight after a given is read as a letter it multiplies. Write a unit in words outside the math, or in `\text{ }`.
- **The answer is worked out, and the work reaches it:** a check that only writes its answer down is refused, however the answer is dressed: `47 + 0`, `47 * 1`. So is a check that works something out and returns something else, `let m = (0 - 2) / (6 - 2)` and then `"2x + y = 6"`: what it returns has to come from the work. A word answer is chosen or built by the code (`if mod(n, 2) == 1 { "odd" } else { "even" }`, `greatest(record("Rosa", a, "Theo", b))`, `polygon(5)`), never typed alone. `cross_check` and each trap are held to the same rule.
- **A second way is another way:** `cross_check` is refused where it is `check` again: the same code under other names, comments or spacing, or one sum or one product with its numbers in another order (`4 * 3` for `3 * 4`). Count up where the check multiplies, build a table where it scales, try each value where it solves.
- **Numbers come from the problem:** a number `check`, `cross_check` or a trap writes must be in the problem's text, picture or given, or be 0, 1, 2 or a power of ten (1000, 0.01). Work everything else out in the code, never in your head: write `17 * 17 - 8 * 8`, not `225`, and `F("1 3/4")`, not `7 / 4`. For a number both 30 and 35 go into, find it: `lcm(30, 35)`. Every number the code writes is read, wherever it is written, and in text it puts together too (`join(["y = ", m, "x + 9"], "")` writes a 9). Left alone are a place in a list (`row[3]`), the name of a part or of a kept value, a digit that ends a name (`x_1`, `A2`) and the words of a message. A problem states a number in more ways than digits, and each is read:
  - a number word in English or Spanish, of one word or several, and a fraction word: `five twelfths`, `one hundred twenty`, `dos mil quinientos`, `siete centésimos`. Another language gives its words in `[number_words.<code>]`;
  - the name of a shape that has a number in it: `pentagon` states 5, `hexagonal` 6, `octaedro` 8, `icosahedron` 20. A square and a cube state no count: look those up, below;
  - a percent, which states its decimal and what an amount grows or shrinks by at that rate: `4.5%` states 0.045, 1.045 and 0.955, and so does `4.5 percent` or `4.5 por ciento`;
  - a number set in type: `x³` states 3, `2½` is 2 1/2, and `12 500` with a space is 12,500;
  - the end of a range: `range(1, 7)` is the numbers 1 to 6, so its 7 is stated where 6 is, and so is the 5 of `made < 5` where 4 is. A power of ten may be written `1e-12`.

  A stated number states itself, and a decimal the number after its point (0.75 states 75). Its digits are stated only to a check that takes the whole number apart: `40 + 6` and `4 + 6` for 46, `23 * 10 + 23 * 4` for 23 × 14, each digit there as itself or as what it stands for. One digit on its own, the 6 of a stated 60 or the 4 of 46, is a number someone worked out: write `60 / 10`, or `floor(46 / 10)`.

  A picture states what it writes and shows: its labels, its values, the points on a plane, the numbers along a number line. Where a thing is drawn in a scene, how large it is and which way it is turned, and how far the axes of a plane run, state nothing. Nor does an expression a graph is drawn from (`fn`, `relation`, `where`, the expression of a `sign_chart`): the graph of x² − 4 prints no 4. A check that is about the graph reads it, `P(figure.curves[0].fn)`, or the words print the function from a given that the picture draws too: `fn = "{given.f}"`.

  A fact the math engine knows is looked up, not typed, and so it is checked: `sides("hexagon")` is 6 (and 4 for a square, a rectangle, a rhombus, a trapezoid; 0 for a circle), `polygon(5)` is `"pentagon"` and `polygon(5, "es")` is `"pentágono"`, `solid("cube").faces` is 6 with `.edges` and `.vertices` beside it (prisms, pyramids and the five regular solids; a cylinder, a cone and a sphere have `.flat` and `.curved`, since books count their faces and edges in different ways, and `.rolls` is true for those three), `cut("cone", "parallel")` is `"circle"`, the shape a flat cut leaves (`"parallel"` to the base, `"perpendicular"` to it through the middle, or `"slanted"` on a round solid; `cut(figure)` reads both from a picture of a solid with a cut), `building([[2, 1, 1]]).cubes` is 4 for a solid of unit cubes by its layout (with `.surface`, `.front`, `.side`, `.top` and `.seen`), `folds([[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]])` is true where the squares fold into a cube, `nearest(figure.points, [7, 4])` is the site nearest a place and `voronoi(figure.points).vertices` the corners where the cells about the sites meet, `coin("dime")` is 10 cents (a penny, a nickel, a dime, a quarter, a half dollar, a dollar), and `Amount(1, "week").to("days")` is 7 for a time or a length. A shape or a solid is named in English or Spanish. A check that is `known(6)` and nothing else is the answer written down, and is refused. Mark any other fact the problem takes as known with `known(60)`: everything written inside its brackets is marked, as in `known(4 / 3)`, and a fact marked once is known wherever the problem's code writes it again, in `check`, `cross_check` or a trap. A number in a line a check writes out for `Network`, `Schedule` or `Election` is looked at like any other: give those lines in a given. Otherwise `check_answers.mjs` prints `look` and exits 1, and the page's key says to look again in place of saying every answer was confirmed.
- **A known fact can say which fact it is:** `known(180, "degrees in a triangle")` prints its name beside it in the run, `takes as known: 180 (degrees in a triangle)`. A name the math engine holds is checked: `known(14, "ounces in a pound")` is refused, since a pound is 16 ounces. And the words of a problem name facts of their own. One that names minutes and hours has a 60 in it; one that names a nickel, a 5. Where the code never uses that number and never has the math engine look it up (`Amount(135, "min").to("h")`, `coin("nickel")`), and puts in its place a number it takes as known without a name, or a power of ten the problem does not state, `check_answers.mjs` prints `look` and says which fact: 135 minutes divided by 100 is not hours. Use the fact, or name the other one. Unit names are read in English and Spanish, in the text and in `unit`.
- **Numbers on the key's picture:** every place `key_figure` differs from `figure`, and every number of a `key_figure` with no `figure` under it, is read, with its sign or unit or without: `81°`, `13 cm`, `$4.50`. Where the worksheet's picture leaves a blank (`"?"` or `""`), the key's number there is the answer (`"{}"`, or `{answer.2}`, `{answer.b}`), a value the check kept, or one of the problem's givens. Where the key adds a thing or changes a number, it may also be any number the problem states, or the parts of one the key takes apart whole, 20 and 3 for 23 beside an area model. Anything else is a number nothing checked, and gets a `look`: `keep` it in the check, and better still write it `"{kept.name}"` in a label, so the key cannot show another. A longer number line, another scale on a graph and where a thing is drawn claim nothing.
- **The key's picture shows the answer:** what `key_figure` adds is set beside the answer the check gives, and a picture that shows another is refused.
  - A ray or a stretch shaded on a number line (`shade`) is the inequality that is the answer: its end, its direction, and whether the end is open or closed.
  - A point the key plots on a plane, which the worksheet did not, is the point that is the answer, and each line the key draws there passes through it. Where the answer is several points, as the corners of a figure moved or turned are, the points the key plots are those, and so are the ends of the segments that join them.
  - A line or a curve the key draws is the equation or the polynomial that is the answer: `lines = [[0, 1, 2, 5]]` for y = 2x + 1, `curves = [{ poly = [-3, -2, 1] }]` for x² − 2x − 3.
  - A curve the key draws from an expression (`fn`, `relation`) is compared with the answer place by place where the answer is a function of x or an equation in x and y, and a region the key shades (`where`) where the answer is an inequality. Write `"{}"` for the expression and the key draws the answer itself: `curves = [{ fn = "{}" }]`. It goes there whole, and on the key only.
  - A box plot (`box_plot`), on the key or the worksheet, beside one list the problem gives, is the five numbers of that list, with its quartiles found either way a book finds them. Otherwise it gets a `look`: `Data(given.times).five()` finds them. Where `outliers` are marked they are the outliers of the list, and the whiskers end where `Data(given.times).whiskers()` says. Several box plots beside as many lists are compared each with its own.

  This is for a problem with one answer. Where the answer is none of these kinds (a number, a word), and for a problem with parts, the key's picture is read as the bullet above says. A list answer written into the blanks of a picture, as the cells of a table are, is written in its order: the same numbers in another order get a `look`. `"{answer.1}"`, `"{answer.2}"` in those places cannot be put another way.
- **The picture and the words say one problem:**
  - A picture that shows numbers the words do not state, while the words state numbers the picture does not show, has to be used: a check reads it (`figure`), or writes one of its numbers. Otherwise it gets a `look`, since the two may be about different things: a side labelled 6 cm beside a text that says 8 cm. Write a label that repeats the words from a given, `"{given.long} cm"`. A picture that shows every number of the words and more, as a table with a column between does, goes with them.
  - A worksheet picture that prints the answer gives it away, and gets a `look`: write `"?"` where the answer goes, and show it on the key, `key_figure` with `"{}"` in that place. Not for a problem whose check only reads the value off the picture (a table, a graph), for a picture with a `"?"` or a blank in it, for a number the words state as well, or for a worked example.
  - A picture holds together, or it is refused: the labels of a strip's parts add up to its `total`; three numbers labelled on a triangle's sides can be a triangle's; a right-angle mark in a `scene` stands where two sides meet at 90°. An angle labelled with one size and drawn at another gets a `look`.
  - A curve or a line the picture draws beside a graph the words print, `\(y = x^2 - 2x - 3\)`, is that graph, whether it is drawn from `poly` or from `fn`. Where it is a sign or a number away, it gets a `look`: draw the one printed, or have the check read the one drawn, `figure.curves[0].poly` or `P(figure.curves[0].fn)`. A line or a curve the key adds is held the same way, to the graphs the text, the solution, `key_steps` and `look_for` print: a key that draws another line than the one in the text prints it in the solution, `\(y = 2x + 1\)`.
  - An expression of a picture that the math engine cannot read, a curve none of which lies on its plane, a region that is nowhere on it, and a sign chart that leaves out a number where the sign changes are refused: the page would draw nothing, or a chart with a wrong sign. That holds for a picture inside `pick` or `match`, for an open problem and for a piece of a page to print.
  - A number a picture writes in quotes, `"5"` in a bond or a table, is read as the number, as a given is: `figure.bond[1] + figure.bond[2]` adds 5 and 3.
  - Where the picture says how many to mark, `any = 3`, and the check reads it, the words say that number in each language, in digits or in words: "Color 3 apples." Another number there is refused.
- **Rounding:** round with `rounded(value, 0.01)`, on the exact number. Where the problem names the place, "to the nearest tenth", "two decimal places", "a la centena más cercana", "to the nearest 5", and the check rounds to another, `check_answers.mjs` prints `look`. A percent is held as a fraction of the whole, so the nearest tenth of a percent is `rounded(value, 0.001)`.
- **Capitals in a text answer:** a word may be stated small, with a capital first or all in capitals (`odd`, `Odd`, `ODD`), and so may the word a phrase opens with. Capitals count where they are the meaning: in a name of one letter (side `a` is not vertex `A`) and inside a word (`mL` is not `ML`). State such an answer the way the check gives it.
- **Large numbers:** a check's arithmetic is exact at any size (`3 ^ 40`, `given.a * given.b`). Write a given past 9,007,199,254,740,991 in quotes: `n = "12345678901234567"`.
- **Math answers** (`show_as = "math"`, `answer` in LaTeX): `P("x")` is a letter and `P(1, -5, 6)` is x² − 5x + 6 (`+`, `-`, `*`, `^`, `.at`, `.roots()`, `.factored()`); `root(12)` is 2√3; `PI` is π. Each stays exact. A polynomial is stated multiplied out with its like terms combined, in any order and with a fraction either way: `7 - 2x + 3x^3` matches 3x³ − 2x + 7, and `\frac{x}{2} + \frac{2}{3}`, `0.5x + \frac{2}{3}` and `\frac{3x + 4}{6}` match ½x + ⅔. A factoring is stated as its factors, the brackets in any order and the terms in each either way round: `(2 + x)(x - 2)` and `-(2 - x)(x + 2)` match (x + 2)(x − 2). One left partly done does not match either way: like terms apart, a doubled sign (`3x + -2`), a bracket multiplied out, or a factor written twice where its power goes. A number with roots or π in it is stated in any usual way: see **Roots and π** below. A check may return a list, such as `P(1, -5, 6).roots()`, stated in any order: `answer = "3, 2"`. Where the order is the answer, `check` and `trap` each return `Ordered(list)`, which matches in its own order only: a plain list would take the trap's order for the answer, and `check_answers.mjs` says so. `roots()` gives every real solution or refuses, so none is dropped. `factored()` factors completely, in any degree and in one letter or several: see **Factoring** under **Polynomials** below.

```
answer = '6x + 6'                                  # Simplify 2(x + 3) + 4x. "6 + 6x" matches too, "2x + 6 + 4x" does not
show_as = "math"
check = '(P("x") + 3) * 2 + P("x") * 4'
answer = '2(x + 2)(x - 2)'                         # Factor 2x^2 - 8. "2(x - 2)(2 + x)" matches too, "2(x^2 - 4)" does not
check = 'P(2, 0, -8).factored()'
answer = '2\sqrt{3}'                               # the positive solution of x^2 = 12. "\sqrt{12}" does not match
check = 'root(12)'
answer = '\frac{9\pi}{2}'                          # the area of a half circle of radius 3
check = 'PI * 3 * 3 / 2'
```

- **Roots and π:** `root(41)` is √41, `root(20, 3)` is the cube root of 20 (any root up to the 60th), and `5 ^ (3 / 4)` is the fourth root of 125. They work like fractions (`+`, `-`, `*`, `/`, `^`) and the number stays exact, whatever is in it:
  - two different roots, or π beside a root or itself: `root(41) + root(26)`, `PI * root(3)`, `PI ^ 2`;
  - π or roots under a fraction: `10 / (PI * 2)` is 5/π, and `1 / (root(2) + root(3))` is √3 − √2;
  - the root of a number that has a root in it: `root(3 + root(8))` is 1 + √2, and `root(4 + root(8))` stays √(4 + 2√2).

  Every root comes out simplified and like roots combine: `root(16, 3) + root(54, 3)` is 5∛2. `==`, `<`, `>`, `<=` and `>=` compare two of them exactly, with no rounding: `root(10) > PI` is true. `rounded(value, 0.001)` rounds one, and `sum(list)` adds a list of them.

  State the answer written out, with nothing left to do, in any usual way. The terms go in any order, and a fraction goes in front or over all: `\frac{8\pi}{3} - 4\sqrt{3}`, `\frac{8\pi - 12\sqrt{3}}{3}` and `\frac{8}{3}\pi - 4\sqrt{3}` all match. So do `∛2` for `\sqrt[3]{2}`, `5^{3/4}` for `\sqrt[4]{125}`, and `5\sqrt{\frac{2}{\pi}}` for `\frac{5\sqrt{2}}{\sqrt{\pi}}`. These do not match: a root with something left to take out (`\sqrt{12}`, `\sqrt[3]{54}`, `\sqrt{3 + 2\sqrt{2}}`), like terms left apart, a fraction not in lowest terms (`\frac{10}{2\pi}`), and a root of a number below the line (`\frac{6}{\sqrt{3}}`).

  The root of a sum is taken apart only where it comes out as square roots. Any other is kept whole: `root((PI + 3) ^ 2)` stays √(9 + 6π + π²). It is still proved to be π + 3 where the two are compared or the answer is stated, so state π + 3. A number with two such roots in it may be refused with `Too close to tell which side of zero ... is on`: work it out without one of them. Dividing by a number with many different roots in it is refused too.

```
answer = '5 + \sqrt{41} + \sqrt{26}'               # the perimeter of a triangle with sides 5, √41 and √26
show_as = "math"
check = 'root(41) + root(26) + 5'
answer = '5\sqrt[3]{2}'                            # ∛16 + ∛54. "\sqrt[3]{16} + \sqrt[3]{54}" does not match
check = 'root(16, 3) + root(54, 3)'
answer = '\frac{5}{\pi}'                           # the radius of a circle 10 cm around. "\frac{10}{2\pi}" does not match
check = '10 / (PI * 2)'
answer = '\frac{\sqrt{6} + \sqrt{2}}{4}'           # √(2 + √3) over 2. "\frac{\sqrt{2 + \sqrt{3}}}{2}" does not match
check = 'root(2 + root(3)) / 2'
```

- **π or a root beside a letter:** a polynomial takes any exact number in front of a letter. `P("r") ^ 2 * PI` is πr², `P("s") ^ 2 * root(3) / 4` is (√3/4)s², and `P("x") * root(18)` is 3√2x. `+`, `-`, `*`, `^`, `/`, `.at`, `.derivative`, `.integral`, `.degree`, `.coef` and `.leading` work with them exactly: (x + √2)(x − √2) is x² − 2, and the derivative of (4π/3)r³ is 4πr². One polynomial over another is put in lowest terms with no root left below: 2πr over πr² is 2/r, and x over √2y is √2x/(2y). `Equation(...).solvedFor`, `Line` and `.where` take them too: V = πr²h solved for h is h = V/(πr²).

  A number of several terms is written a term at a time: (2 + π)r is `2r + \pi r`, a binomial. State the answer in any usual way: `\frac{4\pi}{3}r^3`, `\frac{4}{3}\pi r^3` and `\frac{4\pi r^3}{3}` all match, as do `3x\sqrt{2}` for 3√2x and `(2 + \pi)r` for 2r + πr. These do not match: a root not simplified (`\sqrt{18}x`), a fraction not in lowest terms (`\frac{8\pi r^3}{6}`), a root left below (`\frac{x}{\sqrt{2}y}`), a decimal for π or the root, and π or the root dropped.

  `factored()` puts in front the number every term holds: 2πr² + 2πrh is 2πr(h + r), πR² − πr² is π(R + r)(R − r), and 2r + πr is (2 + π)r. `roots()` solves degree 1 and 2 exactly: πr² − 50 has ±5√2/√π. `factored("reals")` writes a factor with a root beside its letter: x⁴ + 1 is (x² − √2x + 1)(x² + √2x + 1).

  What is worked out in whole numbers and fractions refuses a root or π beside a letter, and says so: `factored()` of what is left once the shared number is out (πx² + √2x + 1), `quotient`, `remainder`, `turningPoints`, `vertex`, `multiplicity`, `asymptotes`, `holes`, and `standard()` of an equation. Where every term holds the same number, divide it out first: `p / PI`. `roots()` past degree 2 does that itself, so the roots of πx³ − 3πx are those of x³ − 3x, −√3, 0 and √3; where the terms share no number it is refused and points to `zeros(f, low, high)` for decimals. `limit` works with a root or π beside a letter: πx/(x − 2) at 2 from the right is ∞.

```
answer = '36\pi r^3'                               # the volume of a sphere of radius 3r. "36r^3\pi" matches too, "113.1r^3" does not
show_as = "math"
check = '(P("r") * given.k) ^ 3 * PI * given.n / given.d'
answer = 'h = \frac{3V}{\pi r^2}'                  # V = (1/3)πr^2h solved for h
check = 'Equation(P("V"), P("r") ^ 2 * P("h") * PI / given.d).solvedFor("h")'
answer = '2\pi r(r + h)'                           # Factor 2πr^2 + 2πrh. "2\pi(r^2 + rh)" does not match
check = '''
let r = P("r")
let h = P("h")
(r ^ 2 * PI * given.k + r * h * PI * given.k).factored()
'''
```

- **Greek letters and letters with a number below:** a Greek letter is a letter like any other. In a check it is `P("\\theta")`, with the backslash written twice, or `P("θ")`; in a stated answer it is `\theta` or `θ`. The two ways one is drawn are one letter (`\varphi` and `\phi`, `\vartheta` and `\theta`), and π is the number `PI`, never a letter. A letter with a number or a letter below it is its own letter: `P("x_1")`, `P("v_0")`, `P("\\theta_0")`. So is a term before or after the nth, a small letter with 1 to 9 added or taken away: `P("a_{n-1}")` and `P("a_{n+1}")` are two letters, and a rule is `Equation(P("a_n"), P("a_{n-1}") + 4)`, stated `a_n = a_{n-1} + 4`. `.at(record("\\theta", PI / 2))`, `.solvedFor("\\theta")` and `.derivative("\\theta")` name one the same way, and an inequality can be in one: `0 \le \theta < 2\pi`. An expression is written with its Latin letters first and its Greek ones after (rθ, ½r²θ), and Δ before them all (Δx). It is stated in any order.

```
answer = '\frac{1}{2}r^2\theta'                    # the area of a sector. "\frac{\theta r^2}{2}" and "0.5r^2θ" match too
show_as = "math"
check = 'P("r") ^ 2 * P("\\theta") / given.d'
answer = 'x_2 = 2M - x_1'                          # M = (x_1 + x_2)/2 solved for x_2. "x_2 = 2M - x" does not match
check = 'Equation(P("M"), (P("x_1") + P("x_2")) / given.d).solvedFor("x_2")'
```

- **Complex numbers:** `I` is i and `Complex(3, 2)` is 3 + 2i, each part a number of any kind above. They work like fractions (`+`, `-`, `*`, `/`, `^` with a whole power, `==`), and a result with no imaginary part left is the real number again: `I * I` is −1. `z.conj()` is the conjugate, `z.abs()` the size, `z.re()` and `z.im()` the two parts, and `z.arg()` the angle from −π to π: exact where it is one of the exact angles, π/4 for 1 + i, and otherwise a decimal once rounded, `rounded(Complex(3, 4).arg(), 0.01)` is 0.93. `Complex.root(-12)` is 2i√3: the square root of any number, real or complex (`root(-12)` is refused, since a check for real numbers should not turn complex by accident). `Complex.polar(2, PI / 3)` is 1 + i√3, the number with that size at that angle. `P(1, -2, 5).complexRoots()` is every root, real and complex, where `roots()` is the real ones only. Complex numbers are not in an order, so `<` and `>` are refused, and `rounded` takes a part of one, not the whole.

  State the answer written out as a + bi, in any usual way: `\frac{1}{2} + \frac{5}{2}i`, `\frac{1 + 5i}{2}` and `0.5 + 2.5i` all match, and so do `2i\sqrt{3}` and `2\sqrt{3}i`. These do not match: a quotient left undivided (`\frac{3 + 2i}{1 - i}`), a power of i (`5 - i^3`), `\sqrt{-12}`, and a fraction not in lowest terms. Two answers that differ by a sign can be stated as one with `\pm` or `±`, in any list of answers: `1 \pm 2i`, `\frac{-1 \pm i\sqrt{3}}{2}`, `\pm 7`.

```
answer = '\frac{1}{2} + \frac{5}{2}i'              # (3 + 2i) ÷ (1 − i). "\frac{3 + 2i}{1 - i}" does not match
show_as = "math"
check = 'Complex(3, 2) / Complex(1, -1)'
answer = '1 \pm 2i'                                # Solve x^2 − 2x + 5 = 0
check = 'P(1, -2, 5).complexRoots()'
answer = '2i\sqrt{3}'                              # Simplify √(−12). "\sqrt{-12}" and "i\sqrt{12}" do not match
check = 'Complex.root(-12)'
answer = "5"                                       # how far 5 + 2i is from 1 − i on the complex plane
check = 'abs(Complex(5, 2) - Complex(1, -1))'
```

- **Angles and trigonometry:** an angle is a plain number of degrees, `30`, or a multiple of π in radians, `PI / 6`, which is the same angle. `degrees(30)` says the 30 is in degrees, and `inDegrees(PI / 6)` is 30. `sin`, `cos`, `tan`, `sec`, `csc` and `cot` of an angle are exact wherever square roots can write the value: at every multiple of 3° (π/60), which takes in every angle of the unit circle, 15°, 75° and 18°, and at any of those halved once or twice (22.5°, 7.5°). `sin(PI / 3)` is √3/2, `cos(15)` is (√6 + √2)/4 and `tan(PI / 8)` is √2 − 1. Any other angle is refused: work in decimals there, `rounded(sin(1), 0.001)`. With a letter inside, each is a function of that letter, `sin(2 * P("x"))`: see **Functions of a letter** below.

  `asin`, `acos` and `atan` give the angle back, exactly, from −π/2 to π/2, 0 to π and −π/2 to π/2: `asin(1 / 2)` is π/6 and `acos(-root(2) / 2)` is 3π/4. The angle is handed back only when its sine, worked out exactly, is the number given. A number that is the sine of none of the angles above has no exact angle, and is refused as it stands: `asin(1 / 5)` is. Rounded, it is a decimal, as any angle is: `rounded(inDegrees(asin(1 / 5)), 0.1)` is 11.5, and the angles of a 3-4-5 triangle are `rounded(inDegrees(atan(3 / 4)), 0.1)`, 36.9, and 53.1.

  `asin.all(1 / 2)` is every angle whose sine is 1/2, and so with `acos.all` and `atan.all`. Each takes one number or a list, such as the roots of a quadratic in sin x, and a number that is the sine of no angle adds nothing. From there:
  - `.within(0, 2 * PI)` lists the ones with 0 ≤ x < 2π, in order. A third argument closes the ends another way: `within(0, 2 * PI, "[]")`.
  - `.add`, `.sub`, `.mul` and `.div` move or scale every one: `asin.all(1 / 2).div(2)` is every x with sin 2x = 1/2.
  - `.and(other)` joins two, `.inDegrees()` turns the whole into degrees, and `.letter("n")` writes it with n.
  - Returned whole, it is the general solution, π/6 + 2πk and 5π/6 + 2πk, written with the fewest starts and the shortest step that say it: `acos.all(0)` is π/2 + πk. `Every(start, step)` builds one outright: `Every(PI / 4, PI)` is π/4 + πk, and `Every(30, 360, "°")` is 30° + 360°k.

  A stated general solution matches when it names the same set of angles, however it is put: the families in any order, `2k\pi` or `2\pi k`, any letter, `x =` in front, `\pm \frac{\pi}{3} + 2\pi k` for two families, two families where one would do, and `k \in \mathbb{Z}` or `\text{ for any integer } k` after. One in degrees carries its degree signs, `30° + 360°k` or `30^\circ + 360^\circ k`, and one in radians has none. With no angle in it, it is stated `no solution`.

```
answer = '-\frac{\sqrt{3}}{2}'                     # cos(5π/6), exactly. "-0.866" does not match
show_as = "math"
check = 'cos(PI * 5 / 6)'
answer = '\langle 4, 4\sqrt{3} \rangle'            # a vector of length 8 at 60°
check = 'Vector(cos(60) * 8, sin(60) * 8)'
answer = '\frac{\pi}{6}, \frac{5\pi}{6}'           # Solve 2 sin x − 1 = 0 for 0 ≤ x < 2π
check = 'asin.all(1 / 2).within(0, 2 * PI)'
answer = '\frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}'   # Solve 2 sin²x − 3 sin x + 1 = 0 for 0 ≤ x < 2π
check = 'asin.all(P(2, -3, 1).roots()).within(0, 2 * PI)'
answer = 'x = \frac{\pi}{6} + 2\pi k, x = \frac{5\pi}{6} + 2\pi k'   # every solution of 2 sin x − 1 = 0
check = 'asin.all(1 / 2)'
answer = '135° + 180°k'                            # every solution of tan x = −1, in degrees
check = 'atan.all(-1).inDegrees()'
```

- **One polynomial over another** (a rational expression): `.div` by a polynomial gives it in lowest terms, with what the top and the bottom share taken out, in one letter or several. `P(1, 0, -9).div(P(1, 5, 6))` is (x − 3)/(x + 2), and `1 / P("x")` is 1/x. `/` between two polynomials divides out whole (in one letter or with exact multivariable cancellation) and is refused where something is left over; when the divisor has a letter, `/` keeps the excluded denominator points across `let`, aliases, arithmetic, `solve`, `solve_ineq`, `.where`, `.at`, `Equation(...).solvedFor(...)`, and `.eq(g)`. To avoid silent confusion between polynomial long division and a rational function with holes, `==` and `!=` refuse when either side carries an excluded point: use `p.quotient(d)` for the plain polynomial result of long division (with no holes), and `f.eq(g)` to compare rational functions including their excluded points. Polynomial-part inspectors (`.coef`, `.degree`, `.leading`, `.constant`, `.termCount`, `.name`, `.standard`, `.dividedBy`, `.quotient`, `.remainder`) read the reduced polynomial when nothing with a letter remains in the denominator; `.vertex` refuses when the vertex x-value is an excluded point, and `claim` refuses when an excluded point lies inside the claim domain (use `"nonzero"` to exclude 0 from the reals, or `.quotient(d)` for polynomial division). Because `claim` takes a single domain for every letter, a quotient whose excluded point is in one letter refuses when another letter remains in the difference of the two sides. A rational expression adds, subtracts, multiplies and divides like a polynomial (`+`, `-`, `*`, `/`, `^`, `.at`), so a sum of fractions and a fraction inside a fraction come out as one fraction. Where nothing with a letter is left under it, it takes `factored()` and `roots()`. `.top()` and `.bottom()` are its two polynomials, and `.derivative()` is its derivative in lowest terms. State the answer as one fraction in lowest terms, with whole numbers, each of the top and the bottom multiplied out or left in factors: `\frac{7x - 7}{(x + 2)(x - 5)}` and `\frac{7x - 7}{x^2 - 3x - 10}` both match. A fraction with a factor left in, or a sum of fractions, does not. Where the expression has no value is asked of the bottom the problem gives: `P(1, 5, 6).roots()` is −3 and −2.

```
answer = '\frac{x - 3}{x + 2}'                     # Simplify (x^2 - 9)/(x^2 + 5x + 6). "\frac{2x - 6}{2x + 4}" does not match
show_as = "math"
check = 'P(1, 0, -given.square).div(P(1, given.middle, given.last))'
answer = '\frac{7x - 7}{(x + 2)(x - 5)}'           # 3/(x + 2) + 4/(x - 5), as one fraction
check = '''
let x = P("x")
given.a / (x + given.p) + given.b / (x - given.q)
'''
answer = '\frac{3ab}{2a + 3b}'                     # (6a^2b - 9ab^2)/(4a^2 - 9b^2)
check = '''
let a = P("a")
let b = P("b")
(6 * a ^ 2 * b - 9 * a * b ^ 2) / (4 * a ^ 2 - 9 * b ^ 2)
'''
answer = 'f^{-1}(x) = \frac{4x + 2}{3 - x}'        # the inverse of f(x) = (3x - 2)/(x + 4): swap the letters, solve for y
check = '''
let y = P("y")
Equation(P("x"), (3 * y - 2).div(y + 4)).solvedFor("y", "f^{-1}(x)")
'''
```

- **Polynomials: parts, dividing, zeros, turning points and limits.** Each of these is exact.
  - **Parts:** `.degree()` (`.degree("x")` in one letter of several), `.leading()`, `.constant()`, `.coef(1)` for the number in front of x, `.termCount()`, and `.name()` for `cubic trinomial` (`.name("es")` for `trinomio cúbico`).
  - **Dividing:** `p.quotient(d)` and `p.remainder(d)` are the two results of long division in one letter, and `p.dividedBy(d)` is the whole answer, x² + 2x + 5/(x − 2). State it as the quotient and then what is left over the divisor, or with `R`: `x^2 + 2x + \frac{5}{x - 2}` and `x^2 + 2x R 5` both match, and the undivided `\frac{x^3 - 4x + 5}{x - 2}` does not.
  - **Zeros:** `roots()` gives each real zero once and `p.multiplicity(3)` says how many times 3 is one (0 when it is not). `factored()` writes a factor that repeats with its power: (x + 1)(x − 3)², (x² + 3)². The zeros come from the complete factoring, whatever the degree: x⁴ − 7x² + 10 has −√5, −√2, √2 and √5, x³ = 54 has 3∛2, x⁴ − 10x² + 1 has √3 + √2 and the three like it, and x⁵ + 32 has −2 alone. `complexRoots()` is every zero, the real ones first and then each pair with i: 2, −1 − i√3, −1 + i√3 for x³ = 8. Both give every zero or refuse, so none is dropped. Refused: a factor that cannot be factored and whose zeros are not written with roots, as x³ − 3x + 1 (use `zeros(p, -10, 10)` for decimals), and for `complexRoots()` an angle that is not kept exact, as the seventh roots of 1.
  - **Factoring:** `factored()` factors completely over the whole numbers, whatever the degree and with one letter or several. x⁴ + 4 is (x² − 2x + 2)(x² + 2x + 2), x⁶ − 1 is (x + 1)(x − 1)(x² − x + 1)(x² + x + 1), 12x²y + 18xy² is 6xy(2x + 3y), x² + 5xy + 6y² is (x + 3y)(x + 2y), x³ − 8y³ is (x − 2y)(x² + 2xy + 4y²) and ax + ay + bx + by is (a + b)(x + y). A factor it leaves does not factor with whole numbers. `factored("gcf")` takes out only what every term shares, 6x(x² − 4), for a problem that asks for that step alone. In one letter, `factored("reals")` goes on to factors with a root in them, (x + √2)(x − √2)(x² + 2) for x⁴ − 4, and `factored("complex")` to the letter less a number every time, (x + 2i)(x − 2i) for x² + 4. Each matches as those factors and no others: `6x(x^2 - 4)` does not match the complete factoring, and `6x(x + 2)(x - 2)` does not match `factored("gcf")`. A bracket with a root or i in it is stated with the number written out and in simplest form: `(x - 1 + \sqrt{2})`, `(x + 3 - 2i)`, and not `(x + \sqrt{12})` for (x + 2√3). Over the reals a factor that never comes to zero has a root beside its letter where its numbers call for one: x⁴ + 1 is (x² − √2x + 1)(x² + √2x + 1), and x³ − 2 is (x − ∛2)(x² + ∛2x + ∛4). Where that number has two terms, as in x⁵ − 1, state it as one number in front of the letter, `x^2 + \frac{1 - \sqrt{5}}{2}x + 1`, or a term at a time. Refused, each with its reason: `"reals"` and `"complex"` in more than one letter; over the reals, a polynomial whose roots are not written with roots, as x³ − 3x + 1 is; and a polynomial too large to factor, which is one letter past degree 160, or several letters whose degrees, each plus one, multiply to more than 161 once what the terms share is out.
  - **Slopes and areas:** `.derivative()`, with `.derivative("y")` to say the letter when there are several. `.integral()` with no ends is every antiderivative, stated with `+ C`, and `.integral(0, 2)` is the area between two ends. `.antiderivative()` is the one with no constant, for a check to work with. A sine, a log, a root of x and the rest take the same three: see **Functions of a letter** below.
  - **Turning points:** `.turningPoints()`, `.maxima()`, `.minima()` and `.inflections()` are lists of points. For a quadratic, `.vertex()` is the point and `.vertexForm()` is 3(x + 2)² − 5, which matches only vertex form: `3x^2 + 12x + 7` does not.
  - **Limits:** `limit(f, 2)` is the limit of a polynomial or of one over another at a number, exact at a hole, and `limit(f, "inf")` is the limit far out. A third argument takes one side: `limit(f, 3, "-")` from the left, `"+"` from the right. Where the function has other letters, name the one that moves: `limit(f, "h", 0)` keeps x a letter, so the difference quotient of x² is 2x. The quotient itself has no value at h = 0, and `.at` there says to take the limit. Where the function grows without end the answer is `\infty` or `-\infty`, and where the two sides differ it is `does not exist` (`DNE` matches too). `asymptotes(f)` is a list of equations, the vertical ones and then the horizontal or the slant one; a vertical one stands at a root as well as at a fraction, x = −√2 and x = √2 for 1/(x² − 2). `holes(top, bottom)` takes the two polynomials as the problem gives them, since dividing them cancels the hole away, and gives the points. `limit` takes a function of a letter as well, sin x / x at 0: see **Functions of a letter** below.
  - **A rule from terms:** `nthTerm([4, 11, 22, 37, 56])` is 2n² + n + 1, the polynomial rule whose first term is at n = 1 (`nthTerm(terms, 0)` starts at n = 0). Terms that are each the one before times the same number have a rule with n in a power: `nthTerm([5, 10, 20, 40])` is 5 · 2ⁿ⁻¹ and `nthTerm([27, 18, 12, 8])` is 27(2/3)ⁿ⁻¹. So do terms that are multiplied by the same number and then have the same number added: `nthTerm([1, 5, 17, 53])` is 2 · 3ⁿ⁻¹ − 1, the closed form of aₙ = 3aₙ₋₁ + 2. It refuses terms that show neither kind of rule, as 1, 1, 2, 3, 5, 8 do not: the differences, or the ratio, have to come out the same at least once more than the rule needs. A closed form is proved against its recurrence with `.at`: `f.at(record("n", n + 1)) - f * 3 - 2` is 0.
  - **A sum as a formula:** `sigma(P("i") ^ 2, "i", 1, P("n"))` is the sum of i² for i from 1 to n, as a polynomial in n, and with a number at each end it is a number: `sigma(3 * P("k") + 2, "k", 1, 20)` is 670. What is added is a polynomial in the counting letter, and other letters can be anywhere in it, under the line too, so the terms of a Riemann sum, `sigma(P("k") ^ 2 / P("n") ^ 3, "k", 1, P("n"))`, add up to one fraction in n, and `limit` of it at `"inf"` is the area, 1/3. `.factored()` gives the form the books print: `\frac{n(n + 1)(2n + 1)}{6}`. Terms that grow by one ratio, as 3 · 2ᵏ, are added up to a formula too: see **Functions of a letter** below.
  - **Counting with a letter:** `factorial`, `choose` and `arrange` take a polynomial in a letter. `factorial(n + 1) / factorial(n - 1)` is n² + n, and `choose(n, 2)` is ½n² − ½n.
  - **Putting in:** `.at(record("x", 3))` puts a number in for one letter and keeps the rest, and a letter can be given an expression: `f.at(record("x", x + h))` is f(x + h). With one letter the expression goes in alone: `f.at(a + 1)` is f(a + 1). `^ -2` is one over the square.
  - **The form of the answer:** a polynomial matches with its terms in any order. `.standard()` asks for standard form, highest power first. `.as(form)` asks for a form the check builds from `Sum`, `Product` and `Power`, and refuses one that does not come to the polynomial. A part of the form can be a polynomial or a number with a root or i in it, so a second way that finds factors one at a time hands them back as `p.as(Product(P(1, 2), P(1, -2)))`, or `p.as(Product(found))` for a list of them, stated in any order like a factoring. A form with a root in it, `Product(Sum("x", root(2)), Difference("x", root(2)))`, is multiplied out and compared like any other, in any number of letters. A form with i in it is set beside a polynomial in one letter by its value. `.anyForm()` takes any way of writing the same thing, factored or not, simplified or not (`x^{-2}` for 1/x²): use it only when the form is not what is asked. `choose(n, 2).factored()` is stated `\frac{n(n - 1)}{2}` or `\frac{1}{2}n(n - 1)`.
  - **Decimals and plain arithmetic:** a number in front of a letter is stated as a decimal or a fraction, `2.5x + 10` or `\frac{5}{2}x + 10`, and the key prints the one stated. `keep("line", p, "decimal")` prints a kept polynomial or equation with decimals in a step. A decimal in a check is exact, `P(2.5, 10)`, and a given that is one is written in quotes, `rate = "2.50"`. The signs `+`, `-`, `*`, `/` and `^` work on an expression with a letter, and a comparison such as `<` is refused.

```
answer = 'x^2 + 2x + \frac{5}{x - 2}'              # Divide x^3 - 4x + 5 by x - 2. "x^2 + 2x R 5" matches too
show_as = "math"
check = 'P(1, 0, -given.b, given.c).dividedBy(P(1, -given.r))'
answer = "2"                                       # the multiplicity of the zero 3 of x^3 - 5x^2 + 3x + 9
check = 'P(1, -given.b, given.c, given.d).multiplicity(given.zero)'
answer = '2x^3 - 2x^2 + 3x + C'                    # the integral of 6x^2 - 4x + 3. With no "+ C" it does not match
show_as = "math"
check = 'P(given.a, -given.b, given.c).integral()'
answer = '3(x + 2)^2 - 5'                          # 3x^2 + 12x + 7 in vertex form
show_as = "math"
check = 'P(given.a, given.b, given.c).vertexForm()'
answer = '\frac{4}{3}'                             # the limit of (x^2 - 4)/(x^2 - x - 2) as x goes to 2
show_as = "math"
check = 'limit(P(1, 0, -given.a).div(P(1, -1, -given.b)), given.at)'
answer = 'x = 1, y = x + 4'                        # the asymptotes of (x^2 + 3x - 1)/(x - 1)
show_as = "math"
check = 'asymptotes(P(1, given.b, -given.c).div(P(1, -given.r)))'
answer = '2n^2 + n + 1'                            # a rule for 4, 11, 22, 37, 56
show_as = "math"
check = 'nthTerm(given.terms)'
answer = '(x^2 + 2x + 2)(x^2 - 2x + 2)'            # Factor x^4 + 4. It has no real zero, and still it factors
show_as = "math"
check = '(P("x") ^ 4 + given.c).factored()'
answer = '(2x + 3y)(4x^2 - 6xy + 9y^2)'            # Factor 8x^3 + 27y^3. "(2x + 3y)^3" does not match
show_as = "math"
check = '(P("x") ^ 3 * given.p + P("y") ^ 3 * given.q).factored()'
answer = '6x(x^2 - 4)'                             # Take the greatest common factor out of 6x^3 - 24x, and no more
show_as = "math"
check = '''
let x = P("x")
(x ^ 3 * given.a - x * given.b).factored("gcf")
'''
answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'          # Factor x^2 - 12 over the real numbers
show_as = "math"
check = 'P(1, 0, -given.c).factored("reals")'
answer = '\pm\sqrt{2}, \pm\sqrt{5}'                # Solve x^4 - 7x^2 + 10 = 0. "\sqrt{2}, \sqrt{5}" alone does not match
show_as = "math"
check = 'P(1, 0, -given.b, 0, given.c).roots()'
answer = '\frac{n(n + 1)}{2}'                      # 1 + 2 + 3 + ... + n as a formula
show_as = "math"
check = 'sigma(P("i"), "i", 1, P("n")).factored()'
answer = "f'(x) = 6x - 5"                          # the derivative of f(x) = 3x^2 - 5x + 1
check = '''Equation("f'(x)", P(given.a, -given.b, 1).derivative())'''
answer = '2x + h - 4'                              # (f(x + h) - f(x))/h for f(x) = x^2 - 4x
show_as = "math"
check = '''
let x = P("x")
let h = P("h")
let f = x ^ given.two - x * given.b
(f.at(record("x", x + h)) - f) / h
'''
```

- **Functions of a letter: sines, logs, powers with the letter in them, roots and |x|.** An answer need not be a polynomial. Each of these takes an expression as well as a number, and what it gives works as a polynomial does (`+`, `-`, `*`, `/`, `^`, `.at`), alone or as a side of an `Equation`:
  - `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos` and `atan`: `sin(2 * P("x"))` is sin 2x.
  - `ln(x)` is the natural log and `log(x, 2)` the log to the base 2 (`log(x, 10)` prints log x). `exp(x)` is eˣ and `E` is the number e. `pow(2, x)` is 2ˣ: the base, then the power, each a number or an expression.
  - `root(x)` is √x and `root(x, 3)` its cube root. `x ^ (3 / 2)` is x√x. `abs(x)` is |x|.

  Each comes out simplified. sin²x + cos²x is 1. `ln(E ^ 2)` is 2 and `ln(8) / ln(2)` is 3. `pow(2, x) * 8` is 2ˣ⁺³. `root(12 * x ^ 3)` is 2x√(3x). The log of a product is held as a sum, ln 3 + ln x, and matches either writing. The stated answer is that simplified form, in any usual writing of it: `\sin^2 x + \cos^2 x` is refused for 1, `\sqrt{x^2 - 2x + 1}` for |x − 1|, `\sqrt[6]{x^2}` for ∛|x|, `\sqrt[3]{1 - x}` for −∛(x − 1), and `|\sin x|^2` for sin²x, whose bars have nothing to do.
  - **A letter is any real number** unless the pack says otherwise, in the math engine and in grading. So `root(x ^ 2)` is |x|, the sixth root of (x − 1)² is ∛|x − 1|, the fourth root of x² is √|x|, and `ln(x ^ 2)` is 2 ln|x|. `ln(x * y)` stays ln(xy), since xy is above zero where x and y are both below zero and ln x + ln y is not; ln(x³) is 3 ln x, since both need x above zero. For the same reason two letters under one even root stay under it together: `root(x ^ 3 * y)` is |x|√(xy), `root(x) * root(y)` is √x √y and not √(xy), and v = √(2E/m) is not √(2E)/√m or √(2Em)/m, which have no value or another one where E and m are both below zero. `root(x ^ 2).at(-3)` is 3, and √x = −3 has no solution.
  - **Letters said to be above zero.** When the problem says its letters are positive, as a book does with "assume all letters are positive", say so beside the checks:

    ```toml
    letters = { x = "positive", y = "positive" }   # the pack, a problem, a part, the example, an items file or one item
    ```

    Then `root(x ^ 2)` is x, `root(18 * x ^ 5 * y ^ 2)` is 3x²y√(2x), `ln(x ^ 2 * y)` is 2 ln x + ln y, A = Peʳᵗ solved for t is (ln A − ln P)/r, and v = √(2E/m) matches √(2E)/√m and √(2Em)/m where E and m are said to be above zero. A problem's `letters` add to the pack's, and a part has its problem's. The stated answer is the simplest form: `|x|` is refused where `x` is said to be above zero, and the check says to write `x`. A student who types |x| or √(x²) for it is right. Each name is one letter (x, A or θ), not e, i or π, and `"positive"` is the only kind for now. Write it in `letters`, never in `given`. A formula solved for a letter gives the root above zero whether or not it is said: A = πr² gives r = √(A/π).
  - **Domains.** A stated answer keeps the real domain of the check: the root of x² is `|x|` and not `x`, (√x)² is not `x`, the root of 12x³ is `2x\sqrt{3x}` (both need `x \ge 0`), ln(ex) is `\ln(x) + 1`, and rational holes such as `x/x` are never dropped inside functions. Where a shorter form has points the original lacks, as cos x for sin x · cot x, or x + 1 for (√(x + 1))², the check keeps the form it is written in. `.at(...)` gives the exact value where there is one and leaves the rest as it is: `sin(x).at(PI / 6)` is 1/2, `ln(x).at(E)` is 1 and `ln(x).at(2)` is ln 2. For a decimal, round it: `rounded(ln(x).at(2), 0.01)`.
  - **Derivatives:** `.derivative()` takes the product, quotient and chain rules: `(x ^ 3 * ln(x)).derivative()` is 3x² ln x + x². With two letters, name the one: `.derivative("x")`.
  - **Antiderivatives and areas:** `.integral()` is every antiderivative, stated with `+ C`, and `.integral(2, 6)` is the exact area between two ends: 3 ln 3 for 3/x. It finds powers and roots of x, 1/x, eˣ and aˣ, the sines and cosines, a function of a line or of a power of x with its derivative beside it (substitution), a polynomial beside eˣ, sin x, cos x or ln x (parts), one polynomial over another (partial fractions, which gives logs and an arctan), and a power of a sine or a cosine of a line, up to the 16th, by reduction: sin⁴x from 0 to π is 3π/8. Every result is proved by taking its derivative before it is handed back. Past that it refuses by name, as for e^(x²), and says to work the area in decimals: `rounded(integral(f, 0, 1), 0.001)`. An area takes the antiderivative with its bars, so 1/x from −3 to −1 is −ln 3 and tan x from 2 to 3 is ln|cos 2| − ln|cos 3|, about −0.867. An area across a place where the function breaks off is refused (1/x from −2 to 6, tan x from 0 to π). An end can be `"inf"`: 1/x² from 1 on is 1, and 1/x from 1 on is refused, since it grows without end.
  - **Where a derivative is zero:** `Equation(f.derivative(), 0).solvedFor("x")` solves it where the letter stands in one place: ln x + 1 gives x = e⁻¹, and eˣ − 2 gives x = ln 2. With eˣ in every term, divide it out and take the roots of the polynomial that is left: for x²eˣ, `(f.derivative() / exp(x)).roots()` is −2 and 0. For sines and cosines, find the angles with `asin.all`, `acos.all` or `atan.all`, and prove each one: `f.derivative().at(PI / 3)` is 0. The point is `Point(1, f.at(1))`, stated `(1, \frac{1}{e})` or `(1, e^{-1})`. No one call finds every zero of such a function exactly: `zeros(f, low, high)` finds them in decimals, to count them and to round.
  - **Limits:** `limit(f, 0)` is exact here too: sin x / x is 1, (1 − cos x)/x² is 1/2, and `limit(pow(1 + 1 / x, x), "inf")` is e. A third argument takes one side, `"+"` or `"-"`.
  - **Solving for a letter:** `Equation(left, right).solvedFor("x")` undoes a power, a root, a log, a power with the letter in it and an inverse sine, cosine or tangent. 2ˣ = 11 gives x = log₂ 11, 800(1.05)ᵗ = 1600 gives t = ln 2 / ln 1.05, ln(x + 1) = 2 gives x = e² − 1, and A = πr² gives r = √(A/π). An even power gives the root above zero, as a length is. A letter inside a sine or inside | | has more than one answer and is refused: use `asin.all` for every angle, or solve each case and return the list. A letter that is squared and stands alone as well is refused too. The inverse of a quadratic on its right half comes from the vertex, `let v = f.vertex()` and then `root(x - v.y) + v.x` where the number in front of x² is 1, and `f.at(inverse)` comes back to x.
  - **The sum of a geometric sequence:** `sigma(3 * pow(2, P("k")), "k", 0, P("n") - 1)` is 3 · 2ⁿ − 3. With `"inf"` at the top it is the sum of the whole series, 12 for 6(1/2)ᵏ from k = 0, and it is refused where the terms do not shrink. Other terms with a function in them are added up only between two whole numbers.
  - **An integral or a sum left as it is written:** `Integral(f, "x", 2, 5)` and `Sigma(f, "i", 1, P("n"))` are the answer to "write the integral" and "write it in sigma notation". Each names its letter. A stated one matches when it is the same integral or sum, in any letter, and for a sum with its range moved as well: `\sum_{i=0}^{n-1} (3i + 4)` for the sum of 3i + 1 from 1 to n. Its value does not match it. A sum after a sigma goes in brackets. `.value()` works it out.
  - **Decimals:** `zero`, `zeros`, `minimum`, `maximum`, `derivative(f, at)` and `integral(f, low, high)` take these functions as they take a `P`. Round what they give.

  State the answer simplified, in any usual way: the terms in any order, factored or multiplied out, `\sin 2x` or `\sin(2x)`, `x\sqrt{x}` or `x^{3/2}`, `|x|` or `|-x|`, `2^{n+3}` or `8 \cdot 2^n`, `8(-1/2)^{n-1}` or `-16(-1/2)^n`, `4(1.5)^x` or `4\left(\frac{3}{2}\right)^x`, `\log_2 11` or `\frac{\ln 11}{\ln 2}`, `3\ln 3` or `\ln 27`, `\ln|x| + C` or `\ln|2x| + C`, and `\ln x + C` only where the pack says x is above zero, since 1/x has values below zero too. An antiderivative matches any other that differs from it by a number: `\sin^2 x + C` for −½ cos 2x + C. These do not match: the question restated (`\csc x\cos x` for cot x, `\frac{\sin x}{\cos x}` for tan x, `\sqrt{12x^3}`, `e^x \cdot e^x`), domain-changing rewrites (`x` for `\sqrt{x^2}` or `(\sqrt{x})^2`, `\sqrt{x}\sqrt{y}` for `\sqrt{xy}`, `\sqrt{2}(-2)^n` for `(-2)^{n+1/2}`, or an extra `+ 0/x` / `+ 0\sqrt{x}`), a decimal for an exact value (`3.46` for log₂ 11), an antiderivative with no `+ C`, logs of numbers left apart (`3\ln 6 - 3\ln 2`), a fraction not in lowest terms, and one piece of a function with bars (`2 - x` for 4 − |x + 2|). Where an identity gives two writings of the same length, both match: 1 − 2 sin²x is also `\cos^2 x - \sin^2 x`, `2\cos^2 x - 1` and `\cos 2x`. A check that gives cos 2x matches `\cos 2x` alone, so build the form the problem asks for. In a stated answer the letter e is the number e.

```
answer = '\cot x'                                  # Simplify csc x cos x. "\frac{\cos x}{\sin x}" does not match
show_as = "math"
check = 'csc(P("x")) * cos(P("x"))'
answer = '3x^2\ln x + x^2'                         # the derivative of x^3 ln x. "x^2(3\ln x + 1)" matches too
check = '''
let x = P("x")
(x ^ given.p * ln(x)).derivative()
'''
answer = 'x\sin x + \cos x + C'                    # the integral of x cos x. With no "+ C" it does not match
check = '(P("x") * cos(P("x"))).integral()'
answer = '3\ln 3'                                  # the area under y = 3/x from 2 to 6. "\ln 27" matches too, "3.296" does not
check = '(given.k / P("x")).integral(given.a, given.b)'
answer = 't = \frac{\ln 2}{\ln 1.05}'              # Solve 800(1.05)^t = 1600. "t = \log_{1.05} 2" matches too
check = 'Equation(pow((100 + given.rate) / 100, P("t")) * given.start, given.start * 2).solvedFor("t")'
answer = 'r = \sqrt{\frac{V}{\pi h}}'              # V = πr^2h solved for r
check = 'Equation(P("V"), P("r") ^ given.p * P("h") * PI).solvedFor("r")'
answer = '5x^2\sqrt{2x}'                           # Simplify √(50x^5). "\sqrt{50x^5}" does not match
check = 'root(P("x") ^ given.p * given.c)'
answer = 'y = -2|x + 3| + 5'                       # y = |x| made twice as steep, turned over, moved 3 left and 5 up
check = 'Equation(P("y"), abs(P("x") + given.left) * -given.steep + given.up)'
answer = '3 \cdot 2^n - 3'                         # 3 + 6 + 12 + ... to n terms. "3(2^n - 1)" matches too
check = 'sigma(pow(given.ratio, P("k")) * given.first, "k", 0, P("n") - 1)'
answer = '\int_2^5 x^3\,dx'                        # the limit of a Riemann sum, written as an integral. "\frac{609}{4}" does not match
check = 'Integral(P("x") ^ given.p, "x", given.start, given.start + given.width)'
```

- **Answers of other kinds:** when the answer is more than one number or one expression, the check builds it as what it is, and the stated answer matches however it is usually written: order where order does not count, spacing, `>=` or `\ge`, a decimal or a fraction inside. State it the way the key should print it. Add `show_as = "math"` only when it is written in LaTeX (`\`, `^` or `_`); there a set's braces are `\{ \}`. A check may return a list of these, and `keep` takes one.
- **The order of a list:** a list a check builds, `[a, b]`, is stated in that order: "the smaller first", a quotient and then what is left, a table read down. Solutions come in no order, so a list the math engine works out is stated in any order: `roots()`, `complexRoots()`, `zeros`, `turningPoints()`, `within`, `mode()`, `outliers()`, `corners` and their like. For any other list whose order does not count, say so: `AnyOrder([a, b])`. A stated answer that has the right things in another order is refused with that advice.
- **How many answers a question has:** `greatest` and `least` pick one, and refuse a tie between two different things rather than take the first. `greatest(record("Rosa", 3 / 4, "Theo", 5 / 8))` returns the name; a second argument says what a tie gives, `greatest(record("Rosa", a, "Theo", b), "Same")`, and so does a third after `by`. Two things `check_answers.mjs` sends back to be looked at: a problem that asks to solve an equation with two solutions and states one (return them all, as `P(...).roots()` does, or say which is wanted, as "the positive solution" or "where x is not 0" does); and an inequality whose sign the check types itself, `join(["x >", n], " ")`, since dividing by a number below zero turns it (build it, `(P("x") * -2).where(">", 6)`, or choose the sign in the code).

| The answer is | The check returns | Stated as, for example |
|---|---|---|
| a point, a vector | `Point(1, 2)`, `Vector(4, 1)` | `(1/2, 3)`, `(0.5, 3)`, `\left(\frac{1}{2}, 3\right)`; `<6, 4>`, `\langle 6, 4 \rangle` |
| a set | `SetOf([1, 2, 3])` | `{3, 1, 2}`, `\{1, 2, 3\}`, `∅` |
| an inequality, an interval | `(3 * P("x") - 4).where(">=", 1)`, `Interval(3, "inf", "[)")` | `x >= 5/3`, `x \ge \frac{5}{3}`, `[5/3, ∞)`, `x < -2 or x > 2` |
| every solution, with a whole number k | `asin.all(1 / 2)`, `Every(30, 360, "°")` | `\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k`, `x = π/6 + 2πn, x = 5π/6 + 2πn`, `30° + 360°k` |
| an equation | `Equation(left, right)`, `Line(Point(2, 2), Point(6, 0))` | `x + 2y = 6`, `y = -\frac{1}{2}x + 3`, `6 × n = 48` |
| an inequality as it is written, in one letter or several | `Inequality(2 * P("x") + 3, "<=", 11)`, `Inequality(Line(Point(0, 1), 2), "<=")` | `2x + 3 <= 11`, `2x + 3 \le 11`; `y \le 2x + 1`, `2x - y >= -1` |
| the rule of a function in pieces | `Piecewise([x + 1, x.where("<", 2)], [5, x.where(">=", 2)])` | `\begin{cases} x + 1 & x < 2 \\ 5 & x \ge 2 \end{cases}`, `x + 1 if x < 2; 5 if x >= 2` |
| numbers left unworked | `Product(2, Sum(8, 7))`, `Power(10, 3)`, `primes(360)`, `expanded(3425)` | `2 × (8 + 7)`, `10^3`, `2^3 \times 3^2 \times 5`, `3,000 + 400 + 20 + 5` |
| answers in a set order, or in any | `[a, b, c]` or `Ordered([a, b, c])`; `AnyOrder([a, b])` | `1/4, 0.3, 2/5`; `3, -2` or `-2, 3` |
| a time of day | `Time("11:35 a.m.").add(95)` | `1:10 p.m.`, `1:10 PM` |
| an amount in units | `Amount(205, "min").as("h", "min")` | `3 h 25 min`, `3 hours 25 minutes`, `3 horas y 25 minutos` |
| a quotient and what is left | `divide(23, 3)` | `7 R 2`, `7 remainder 2` |
| a ratio | `Ratio(12, 20).simplest()` | `3:5`, `3 to 5` |
| a fraction as it is written | `Fraction(3, 4).over(12)`, `Mixed(2, 6, 10)` | `9/12`, `\frac{9}{12}`; `2 6/10` |
| things sorted into groups | `Groups(record("even", [4, 10], "odd", [7, 9]))`, `Groups([[1, 4], [2, 5]])` | `even: 4, 10; odd: 7, 9`; `1, 4; 2, 5` |
| a matrix | `Matrix([[2, 2], [3, 4]]).inverse()` | `\begin{bmatrix} 2 & -1 \\ -\frac{3}{2} & 1 \end{bmatrix}`, `[[2, -1], [-3/2, 1]]` |
| a statement in logic | `Logic("p -> q").contrapositive()`, `Logic("p xor q")`, with `nand` and `nor` | `\lnot q \to \lnot p`, `~q -> ~p`, `p \oplus q` |
| a number in words, a Roman numeral | `words(325)`, `words(325, "es")`, `ordinal(3)`, `roman(29)` | `three hundred twenty-five`, `trescientos veinticinco`, `third`, `XXIX` |

  What each can do on the way to the answer:
  - `Point`, `Vector`: `.x .y .z`, `.midpoint(q)`, `.distance(q)` (exact, `2\sqrt{13}`), `.slope(q)`, `.add .sub .times(k) .dot(v) .length()`; `area([points in order])`.
  - `SetOf`: `.union .intersect .minus`, `.has(x)`, `.size`, `.subsets()`, `.list()`.
  - `Interval(low, high, ends)` with ends `"()"`, `"[]"`, `"[)"` or `"(]"` and `"inf"` or `"-inf"` for no end: `.or .and`, `.except(5)`, `.has(x)`, `.of("t")` to name its letter. `poly.where(sign, value)` solves a first- or second-degree inequality, and says `all real numbers` or `no solution`.
  - `Equation`: a side is a number, a letter, `P(...)`, one polynomial over another, an unworked `Sum`/`Product`, or a name such as `"f(x)"`, `"a_n"`, `"f'(x)"`, `"y'"`, `"\\hat{y}"` (stated `\hat{y}` or `ŷ`) or `"dy/dx"` (stated `\frac{dy}{dx}` or `dy/dx`). It matches any equation that says the same thing, so state the form the problem asks for. `.standard()`, `.solvedFor("y")` for a letter to the first power, with numbers or letters beside it or under a fraction (1/p + 1/q = 1/f solved for q is q = fp/(p − f)), `.solvedFor("y", "f^{-1}(x)")` to write a name on the left in its place (a letter that is squared, under a root, in a log or in a power is solved for as well: see **Functions of a letter** above), `.meets(other)`; `Line(point, point or slope)`.
  - `Inequality(left, sign, right)` is an inequality left as it is written: the answer to "write an inequality", and the one a shaded region of a plane stands for. `where` is for solving one. The sign is `<`, `<=`, `>`, `>=` or `!=`, and a side is whatever a side of an `Equation` is, with no letter underneath. `Inequality(equation, sign)` puts the sign between the two sides of an equation, so `Inequality(Line(Point(0, 1), 2), "<=")` is y ≤ 2x + 1. It matches any inequality that says the same thing, `2x + 1 >= y` or `2x - y >= -1`, and never one turned round: −y ≤ −2x − 1 says y ≥ 2x + 1. `.has(Point(1, 3))` says whether a point fits, the letters taken in the order of the alphabet, and `.has(record("a", 2, "c", 5))` names them. A system is a list: `AnyOrder([Inequality(...), Inequality(...)])`, stated `y <= 2x + 1, y > -x`. On the key, `shade = [{ where = ["{}"] }]` shades where the answer holds.
  - `Piecewise([rule, where it holds], ...)` takes two to eight pieces. A rule is a number or anything with a letter in it, and where it holds is worked out with `where` or is an `Interval`: `Piecewise([3 * x, Interval(0, 5, "[]")], [2 * x + 5, x.where(">", 5)])`. A name can come first, `Piecewise("C(x)", ...)`. Two pieces that both hold at a number are refused. It is stated as cases, with or without `f(x) =` before them and with `\text{if }` or a comma in a row, or in a line, `3x if 0 <= x <= 5; 2x + 5 if x > 5`; its pieces in any order, and `otherwise` for where one of them holds. `.at(4)` is its value at a number. A check reads the pieces from a graph it is about: `P(figure.curves[0].fn)` and `figure.curves[0].to`.
  - `Sum`, `Product`, `Difference`, `Quotient`, `Power` match by how they are put together, never by their value (`.value()` works it out). `primes(n).repeated()` is 2 × 2 × 3 and `.list()` the factors; `expanded(n).places()` is 3 × 1,000 + 4 × 100.
  - `Time(text)` or `Time(11, 35, "a.m.")`: `.add(95)`, `.add(2, "h")`, `.sub`, `.until(later)` in minutes, `.hour .minute`, and `.as("24")` or `.as("12")` for the same time on the other clock, 7:15 p.m. as 19:15. A time written with a.m. or p.m. is stated with one.
  - `Amount(5, "ft", 3, "in")`: `.to("in")` is the number, `.as("ft", "in")` the amount in those units, `.add .sub .times .cmp`. Lengths, weights, capacities and times, customary and metric, each within its own kind.
  - `divide(a, b)`: `.quotient`, `.remainder`. `Ratio`: `.simplest()`, `.times(k)`, `.total()`, `.share(40)`.
  - `Matrix`: `.add .sub .mul` (a matrix or a number), `.transpose()`, `.det()`, `.inverse()`, `.entry(row, column)`.
  - `Logic`: `->`, `<->`, `~`, `&`, `|` or the words `not and or`: `.converse() .inverse() .contrapositive() .not()`, `.table()` (the last column, T and F, rows from all true down), `.value(record("p", true))`, `.equivalent(other)`, `.always()`.
  - `words` reads back with `number("forty-six")`, and `roman("XXIX")` is 29.

- **Standard methods:** a check calls these and does not carry the method itself.

| For | A check calls |
|---|---|
| a set of data | `Data(list)`: `.mean() .median() .mode() .range() .min() .max() .q1() .q3() .iqr() .five() .outliers() .whiskers() .mad() .sd(kind) .variance(kind)` with kind `"sample"` or `"population"`, `.frequency(x)`, `.count`. Quartiles are the medians of the halves with the middle value left out, or `.q1("inclusive")`. `.line(ys)` is the line of best fit (`.slope .intercept .at(x) .equation()`), `.r(ys)` the correlation |
| counting and chance | `factorial(n)`, `arrange(n, r)`, `choose(n, r)`, exact however large, and with a letter for n; `binomial(n, p)` of up to 500 trials: `.exactly(k) .atMost(k) .atLeast(k) .between(a, b) .mean() .sd()` |
| areas under a curve | `normal(mean, sd)`, `tDist(df)`, `chiSquare(df)`, `fDist(df1, df2)`: `.below(x) .above(x) .between(a, b) .outside(a, b) .beyond(x)` (both tails), `.cutoff(area below)`. Not exact: round them |
| whole parts | `floor(x)`, `ceil(x)`, `mod(a, b)`, `rounded(x, to, "up")` or `"down"`, `significant(x, figures)`, exact on fractions |
| equations and regions | `solve(rows)`: each row the numbers in front of the letters, then what they come to. `corners(rows)`: each row `[a, b, "<=", c]` for ax + by ≤ c, giving the corners as points; `greatest(list, by)` and `least(list, by)` pick one, and refuse a tie unless told what it gives |
| zeros, slopes and areas of any curve | `zero(f, low, high)`, `zeros(f, low, high)`, `minimum(f, low, high)` and `maximum` (`.at .value`), `derivative(f, at)`, `integral(f, low, high)`, where `f` is a function, a `P`, or a function of a letter built with `sin`, `ln`, `root` and the rest. Not exact: round them. A `P` has `.derivative()`, `.integral()` and `.integral(a, b)`, `.turningPoints()` and `limit(f, at)`, exact: see **Polynomials** above |
| networks | `Network(["AB 4", "BC 2", "AC 5"])`, each road its two ends and its length: `.tree()` (`.weight .roads`), `.shortest("A", "C")` (`.length .path`), `.colors()`, `.degree("A")`, `.odd()`, `.total()`, `.connected()`. A set of roads is a network too |
| trees, relations, machines | `Tree(figure.tree)`, branches as the picture takes them: `.chance("R", "R")`, `.paths()` (`.path .chance`), so `sum(map(filter(Tree(figure.tree).paths(), "w", w.path[0] != w.path[1]), "w", w.chance))` is the chance the two draws differ, `.leaves`. `Relation([[1, 4], [2, 5], [1, 6]])`: `.function() .oneToOne() .domain() .range() .outputs(1)`. `Machine(["× 3", "+ 2"])`: `.out(4)`, `.in(14)`, and `.out(P("x"))` for its rule |
| pyramids, matching | `bricks([[""], ["", ""], [3, 5, 4]])` fills a number pyramid in, rows from the top: `[0][0]` is its top brick. `pairing([["3/4", "1/2"], ["0.5", "0.75"]])` gives, for each thing of the first list, the place of its equal in the second: 2, 1 |
| schedules, packing | `Schedule(["A 3", "B 2 A", "C 4 A B"])`, each job its name, its time and the jobs before it: `.length() .critical() .start("C") .finish .late .slack`, and `.paths()`, every chain of jobs from a first to a last. `packed(sizes, room)` fills bins first-fit, or with `"decreasing"`, `"next"`, `"best"`, `"worst"` |
| votes and seats | `Election(["12 ABC", "8 BCA", "5 CAB"])`: `.plurality() .borda() .runoff() .pairwise() .condorcet()`, `.first("A") .points("A") .prefer("A", "B") .majority()`. `apportion(populations, seats, "hamilton")`, or `"jefferson"`, `"adams"`, `"webster"`, `"huntington-hill"`. `power(weights, quota, "banzhaf")` or `"shapley"` |
| a number inside built text | `show(x, "decimal")`, `tex(x)`, `x.show(form)`, `x.tex()`; `scientific(x)` gives `.mantissa` and `.power` |
| shapes and their kinds | `Shape([[0, 0], [5, 0], [8, 4], [3, 4]])` or `Shape("hexagon")`: `.name` (the most exact, `rhombus`), `.sides .regular .convex .right .acute .obtuse .parallel` (pairs of parallel sides), `.symmetry` (lines of symmetry) `.turns` (its order of turn symmetry), `.bySides` and `.byAngles` for a triangle, `.is("rectangle")`. `always("square", "rhombus")` says whether a shape of one kind is always, sometimes or never one of the other; `"es"` last gives `siempre`, `a veces`, `nunca` |
| always, sometimes or never | `claim(P("x^2"), ">", P("x"), "real")` for polynomials, exact, over `"real"`, `"integer"`, `"whole"`, `"counting"`, `"even"`, `"odd"`, `"positive"`, `"nonnegative"`, `"negative"`, `"nonzero"`, an `Interval` or a span of whole numbers such as `[1, 20]` (the single domain applies to every letter in the claim; see **Always, sometimes or never** below); `divides(3, P("n^3 - n"), "integer")` |
| patterns | `Pattern(["star", "heart", "heart", "star", "?"])`: `.unit .period .missing .next .at(k)`, `.mistake` (the place of the one thing that breaks it, from 1) and `.belongs` (what goes there) |
| moves of the plane | `image([[1, 2], [4, 2]], "reflect over the x-axis", "translate 3, -2")`: each move in turn, `translate a, b`, `reflect over` the x-axis, the y-axis, `y = x`, `y = -x`, `x = 2` or `y = -1`, `rotate 90` (180, 270; `clockwise`; `about (1, 1)`), `dilate 2` (`about (1, 1)`) |
| arguments, studies, samples | `inference(["p -> q", "~q"], "~p")` names the form: modus ponens, modus tollens, hypothetical syllogism, disjunctive syllogism and the rest, and the fallacies affirming the consequent and denying the antecedent; `follows(premises, conclusion)` is true or false from the truth table. `study(record("assigned", true))` is an experiment (`whole`: a census, `asked`: a survey, else an observational study); `sampling(record("every", 10))` a systematic sample (`random`, `groups = "each"` stratified, `"whole"` cluster, `volunteers`, `easy` convenience) |

  Where two answers are equally right (two shortest trees, a tie for the last seat, a tied vote), the method refuses and says so: change the numbers or ask for what is not in doubt. `sort(list)` and `Data(list).sorted()` put numbers in order, the smallest first.

```
answer = '\left(\frac{1}{2}, 3\right)'             # the midpoint of (-3, 4) and (4, 2). "(0.5, 3)" matches too
show_as = "math"
check = 'Point(given.ax, given.ay).midpoint(Point(given.bx, given.by))'
answer = 'x \ge \frac{5}{3}'                        # Solve 3x - 4 >= 1. "[5/3, ∞)" matches too
show_as = "math"
check = '(P("x") * given.a - given.b).where(">=", given.c)'
answer = "1:10 p.m."                               # starts 11:35 a.m. and lasts 95 minutes
check = 'Time(given.start).add(given.minutes)'
answer = "64"                                      # the median of times = [9, 72, 105, 64, 8]
check = 'Data(given.times).median()'
answer = "0.8907"                                  # the area below z = 1.23, to four decimal places
show_as = "decimal"
check = 'rounded(normal().below(given.z), 0.0001)'
```

- **Always, sometimes or never:** a check that answers with one of these words decides it with `always`, `claim` or `divides`. One that returns a word it typed is refused or sent back to be looked at: trying a few cases cannot show always, and a word typed in a check checks nothing. Where a trapezoid is one of the kinds and the answer turns on it, say which definition the class uses, `always("parallelogram", "trapezoid", "inclusive")` (at least one pair of parallel sides) or `"exclusive"` (exactly one), and the math engine refuses to guess. Because `claim` applies one domain to every letter, a two-letter difference quotient such as `let f = P("x^2"); let q = (f.at(record("x", P("x+h"))) - f) / P("h")` refuses to apply `"nonzero"` to `h` alone while keeping `x` real. Compare `q.top()` over `"real"` only when the difference of the two sides no longer contains the excluded letter (`h`) and `.bottom()` is `1` (otherwise `.top()` drops a denominator constant or hides the nonzero condition on `h`). Claims requiring a different domain for each letter are not supported yet.

| Prompt: real `x`, nonzero `h` | Check | `always` | `sometimes` | `never` |
|---|---|---|---|---|
| Is the quotient equal to `h`? | `claim(q.top(), "=", P("h"), "real")` | FAIL | **ok** | FAIL |
| Is it equal to `2x`? | `claim(q, "=", P("2x"), "nonzero")` | FAIL | FAIL | **ok** |
- **A proof in two columns:** a problem that asks for a proof has `prove`, what it proves, and `proof`, its lines, each a statement and its reason, in place of `answer` and `check`. The math engine reads each line. A statement is an equation in measures (`m∠1`, `∠ABC`, `AB`) and letters, or two triangles congruent or similar (`△ABC ≅ △DEF`, `△ABC ∼ △DEF`), written plainly or in LaTeX. The math engine checks that each statement has the form its reason gives (a linear pair adds to 180, vertical angles are equal, the triangle's angles add to 180, the parts make the whole in angle and segment addition), that algebra (substitution, the properties of equality, transitive, distributive, simplifying) follows from the lines before it, that SSS, SAS, ASA, AAS, HL and AA have their pairs of parts shown equal before them in the order the triangles name their corners, and that CPCTC gives a pair of parts that correspond. It refuses SSA, a line that does not follow, and a proof whose last statement is not what it proves. A reason the math engine does not know, or a statement in words, sends the proof back to be looked at. The kit reads the proof, not the picture: which angles form a linear pair is the proof's word. `proof_show` says what the worksheet prints for the student to finish: `"statements"` (they give the reasons), `"reasons"`, or `"none"`, an empty row for each line. The key prints the whole proof. A reason may be given in each language, `{ en = "Given", es = "Dado" }`.

```
prove = '\(\angle 1 \cong \angle 3\)'
proof = [
  ['\(m\angle 1 + m\angle 2 = 180\)', "Linear pair"],
  ['\(m\angle 2 + m\angle 3 = 180\)', "Linear pair"],
  ['\(m\angle 1 + m\angle 2 = m\angle 2 + m\angle 3\)', "Substitution"],
  ['\(m\angle 1 = m\angle 3\)', "Subtraction property of equality"],
  ['\(\angle 1 \cong \angle 3\)', "Definition of congruent angles"],
]
proof_show = "statements"
answer = "sometimes"                               # Always, sometimes or never: a rhombus is a square
check = 'always("rhombus", "square")'
answer = "always"                                  # Always, sometimes or never: n^2 + n is even, for a whole number n
check = 'divides(2, P("n^2 + n"), "whole")'
answer = "affirming the consequent"                # If it rains the field is wet. The field is wet, so it rained.
check = 'inference(["p -> q", "q"], "p")'
```

- **Powers and logarithms:** `2 ^ -3` is 1/8 and `8 ^ (2 / 3)` is 4. `log(8, 2)` is 3, the power of 2 that gives 8: the number first, then its base. Both are exact and never hand back a near decimal: `8 ^ (1 / 2)` is 2√2, and where no fraction is the power, the log stays as it is. `log(6, 2)` is log₂ 6, stated `\log_2 6`, `\frac{\ln 6}{\ln 2}` or `1 + \log_2 3`. `ln(x)` is the natural log, and `E` is e.
- **Rounded decimals:** where the answer is a decimal no fraction gives exactly, the problem's text says what to round to, the check works the value out and rounds it with `rounded(value, to)`, and the problem has `show_as = "decimal"`. `to` is what it rounds to: `0.001` for three decimal places, `100` for the nearest hundred, `1 / 4` for the nearest quarter, and nothing for the nearest whole number. A half rounds away from zero. `rounded` takes a fraction, `root(2)` or `PI` as well, and rounds those exactly. `significant(value, 3)` rounds to three significant figures the same way, finding the step from the size of the value: `significant(1 / 13983816, 3)` is 0.0000000715, and a third argument `"up"` or `"down"` says which way.

```
answer = "-5/2"                                    # Solve 4^x = 1/32
check = 'log(1 / 32, 4)'
answer = "0.778"                                   # Evaluate log 6. Round to three decimal places
show_as = "decimal"
check = 'rounded(log(6, 10), 0.001)'
answer = "4603"                                    # the model h = -8005 ln(P / 101300), at P = 57000, to the nearest meter
check = 'rounded(-8005 * ln(given.pressure / 101300))'
answer = "1.41"                                    # the diagonal of a unit square, to the nearest hundredth
show_as = "decimal"
check = 'rounded(root(1 + 1), 0.01)'
```

- **One answer on every computer:** a check runs when the pack is checked and when its page is built, never in the page: the page shows what the build worked out, so it opens the same in any viewer, with no network. The math engine works every check out exactly, with no numbers drawn at random and no clock, so the key is the same whichever computer builds the page, and on any day.

```
answer = "55, 58, 59"                              # the three fastest of times = [58, 61, 55, 64, 59], fastest first
check = 'slice(sort(given.times), 0, given.places)'
answer = "4.32"                                    # 1 dollar at 5% a year for 30 years, to the nearest cent
show_as = "decimal"
check = 'rounded((1 + given.percent / 100) ^ given.years, 0.01)'
```

## Checks in the DSL (`checker = "dsl"`)

Every check of a pack, a plan or an items file is worked out by the Rust math engine, and written in its small math language. `checker = "dsl"` at the top of a file names that language, and may be left out; JavaScript checks are no longer run, and `checker = "js"` is refused. Everything else in the pack is as the sections above say: givens, kept values, traps, cross checks, pictures, parts, versions, the rules on numbers and on writing an answer down. `check_answers.mjs` runs every check, and `build_page.py` runs them again as it builds the page. The `math-engine` skill teaches this language in full, with worked items, the way from a JavaScript check and what each message means; this section is its summary.

**What it holds to.** It reads numbers as exact (`2/3` is two thirds, `0.1` is a tenth), preserves strict real domains throughout, and holds units to what they measure: an area in `ft` or a length in `sq ft` is refused. It covers the classroom helpers: exact arithmetic, units, polynomials and rational expressions, equations and inequalities, elementary functions and calculus, geometry, data and distributions, matrices, sequences, logic and discrete math. It has no loop, no function of your own, no clock and no number drawn at random: `math-engine.md` says what to write in their place, under "What the language lacks".

**How a check reads.** Each line is `let name = value`. The last line is the answer, with no `return`. There is no `var`, no loop and no `;`. `#` starts a comment.

```toml
check = '''
let left = given.slices - given.eaten   # slices still on the plate
left / given.slices
'''
cross_check = "1 - given.eaten / given.slices"
trap = "given.eaten / given.slices"      # what a student with the gap gives
```

- **Numbers and signs.** `+ - * /`, `^` for a power, and `mod(a, b)` for a remainder. A comparison is `== != < <= > >=`, joined with `&&`, `||` and `!`. A choice is written `if mod(given.n, 2) == 0 { "even" } else { "odd" }`, and an `else` is always given. Text is written in double quotes.
- **Stated answers.** A stated number is read however it is written: `0.75`, `3/4`, `75%`, `\frac{3}{4}`, `8\frac{2}{3}`, alone, in a list (`\frac{1}{2}, \frac{3}{4}`), in roots (`\pm\frac{1}{2}`) and in a point. These answers are refused, each with a note: a fraction not in lowest terms where the key prints it as written (`6/8`, `\frac{6}{8}`, `1/2, 6/8`), a percent stated without its sign, and an answer in LaTeX that is no number and has no `show_as = "math"` (`\pm 3`, `(\frac{3}{2}, 3)`, `\infty`). A limit that is no number is stated `does not exist`, `DNE` or `\text{does not exist}`.
- **Lists and points.** A list is `[a, b, c]`, and its first item is `xs[0]`. `let (l, w, h) = figure.edges` names the items of a list. `Point(x, y)` has `.x` and `.y`. `map(xs, "n", step)` and `filter(xs, "n", test)` take a step to each item or keep the ones that fit. `sort`, `slice`, `contains`, `positionOf`, `positionOfLargest` and `positionOfSmallest` order, cut, search and place a list, and `split`, `join`, `startsWith`, `endsWith` and `lastWord` read words. `math-engine.md` shows each, under "Lists and words".
- **A fraction as it is written.** `Fraction(a, b)` and `Mixed(w, a, b)` take `.over(d)`, `.mixed()`, `.improper()` and `.simplest()`, and also `.decimal()`, the same amount in decimal notation (shown with `show_as = "decimal"`, and refused for a fraction such as 1/3 with no decimal that ends), `.equivalent(other)`, whether two fractions name the same amount, and `.words()`, the fraction in Florida's word form, four-thirds, or with `.words("numeral")` its numeral-word form, 4 thirds (shown with `show_as = "text"`, for a top from 1 to 20 and a bottom from 2 to 12). `Fraction("four-thirds")` and `Fraction("4 thirds")` read either form back as 4/3, keeping the top and bottom as written. Each passes a proved check the check names: `.over` and `.simplest` the equivalence check, `.mixed` and `.improper` the mixed-number check, `.decimal` the decimal check, `.equivalent` the equivalence check, and `.words` and reading words the word-form check. A rewriting that leaves the writing as it was names none: writing a fraction down, 7/100 over 100, or 3/4 in lowest terms or as a mixed number.
- **Units.** A unit goes with its number: `qty(given.l, "ft")`. Quantities multiply into `sq ft` and `cu ft`, and adding a length to an area is refused. `unit(q, "in")` puts an amount into another unit of the same kind, and `q / qty(1, "min")` is the plain number of minutes in it. An answer whose `unit` is another unit of the same kind is turned into it before it is compared: a check that gives 3 ft confirms 36 with `unit = { en = "in" }`.
- **Kept values, known facts and numbers to leave out.** `keep("each", each, "money")` stands alone on a line, and so does `extra(given.blue)`. The form named in a `keep` is one of `integer`, `fraction`, `mixed`, `decimal`, `money`, `percent`, `scientific`, `repeating`, `math`, `set` and `text`. `known(60)` marks a number the problem takes as known, inside the line that uses it: `given.h * known(60)`.
- **Exact numbers.** Use `PI^2`, `E`, `sqrt(x)`, `root(x, n)` or `x^(1/3)`. Root indices run from 1 to 64. An odd root of a negative number is real, so `root(-2, 3)` gives −∛2. Use `show_as = "math"` for an exact expression. Round only where asked, as in `round(PI^2, 2)` or `rounded(PI^2, 0.01)` for 9.87.
- **Logs and exponentials.** `ln(8) / ln(2)` and `log(8, 2)` both give 3. Give the number first and the base second. Both must be positive and the base must differ from 1. Use products and quotients of rational numbers, roots, π and e. `exp(ln(12) - ln(3))` gives 4. On symbolic expressions, `pow(2, P("n").add(3))` matches `8 \cdot 2^n`, negative constant bases shift by integers (`8(-1/2)^{n-1}` matches `-16(-1/2)^n`), and positive constant factors pull out of `ln(...)` while preserving the original real domain and rational holes.
- **Polynomials and rational expressions.** `P(given.e)` reads a given such as `e = "3(2x - 4) + 5x"`. `P(1, 5, 6)` means x² + 5x + 6, with coefficients from the highest power down. Polynomials and rational functions support `+`, `-`, `*`, `/`, `.add`, `.sub`, `.mul`, `.div`, `.pow`, `.at`, `.top()`, `.bottom()`, `.factored(...)`, `.dividedBy`, `.quotient`, `.remainder`, `.vertex()`, `.vertexForm()`, `.standard()`, `.as(...)`, `.anyForm()`, `.turningPoints()`, `.maxima()`, `.minima()`, `.inflections()`, `asymptotes(f)`, `holes(top, bottom)`, `sigma(...)`, `nthTerm(...)`, as well as `poly_eval`, `poly_deriv`, `poly_anti`, `poly_int` and `poly_gcd`.
- **Elementary functions, calculus and limits.** `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos`, `atan`, `ln`, `log`, `exp`, `pow`, `sqrt`, `root` and `abs` work symbolically on expressions while keeping strict real domains (`root(P("x") ^ 2)` matches `|x|` and refuses `x`, unless the pack says `letters = { x = "positive" }`). The stated answer has nothing left to do in it: `\sqrt{12x^3}`, `\sin x\cot x`, `\frac{6\sin x}{4}`, `\sec^2 x - 1` for tan²x, `\sin^2 x + \cos^2 x` for 1, `\sqrt{x^2 - 2x + 1}` for |x − 1|, `\sqrt[6]{x^2}` for ∛|x|, `|x|^2` for x², `\ln 2 + 2\ln 3` for ln 18 and `e^1 - 1` are refused, and the check says what it gives. The math engine's own printing of its answer is taken where it reads back as the same function. It prints its answer finished: `1` for sin²x + cos²x, `5\sqrt{3x}` for √(12x) + √(27x), `|x - 1|` for √((x − 1)²), `\cot x` for csc x · cos x, `2^{n + 1}` for 3 · 2ⁿ − 2ⁿ and `\arctan x + C` for the antiderivative of 1/(x² + 1), and `\frac{1}{2}\sqrt{\frac{S}{\pi}}` for √(S/4π). Where the shorter form is another function, it prints what the check built: `\sin x\cdot \cot x` has no value at 0 and cos x has one, so cos x is not its key. `.derivative()` and `.integral()` / `.integral(a, b)` handle polynomials, rationals, elementary functions, substitution, integration by parts, partial fractions and convergent improper integrals. `limit(f, at)` and one-sided `limit(f, at, "+")` / `limit(f, at, "-")` accept finite points, `"inf"` and `"-inf"` using exact directed limits, asymptotics, L'Hôpital's rule, squeeze arguments and oscillation checks. For numerical roots and extrema over a bounded interval, use `rounded(zero(f, low, high), step)`, `rounded(zeros(f, low, high), step)`, `rounded(zeros(f, low, high)[k], step)`, and `maximum(f, low, high)` / `minimum(f, low, high)` (with `.at` and `.value`, rounded when irrational). `rounded(integral(f, low, high), step)` works an area in decimals where no antiderivative is found, also where a root comes to zero at an end: `root(1 - x^2)` from 0 to 1 is π/4, 0.785. A root that is below zero between the ends, or that comes to zero under a fraction, is refused. An exact area with a log of a cosine in it, as `tan(x).integral(2, 3)`, rounds too, the cosine of a number there being in radians.
- **Solving.** `solve(p)` and `.roots()` give the distinct real roots in ascending order, including elementary equations and derivatives (`f.derivative().roots()`). `solve(P(1, 0, 0, -2))` gives ∛2. `solve_complex(p)` and `.complexRoots()` include nonreal roots, so `solve_complex(P(1, 0, 2))` gives ±i√2. `Equation(left, right).solvedFor(letter)` isolates a letter in linear, rational, polynomial and elementary equations (including two-sided derivative equations). Write ∅ for no roots. Use a space after the comma for `1, 250` as `1,250` is one number. The checker refuses a problem if it cannot prove the complete solution set. The optional `math` statement for a real equation still requires degree at most two after exclusions.
- **Complex numbers.** Write `I * sqrt(2)` or `Complex(0, sqrt(2))`. Use `re(z)`, `im(z)`, `conj(z)` and `abs(z)` (or `.re`, `.im`, `.conj()`, `.abs()`, `.arg()`) for the parts, conjugate, magnitude and angle.
- **Angles.** `sin(18)`, `sin(deg(18))`, `sin(degrees(18))` and `sin(PI/10)` agree. Plain numbers give degrees and multiples of π give radians. `sin`, `cos`, `tan`, `sec`, `csc` and `cot` are exact at multiples of ¾° where defined. `asin`, `acos` and `atan` return the principal angle in radians; `asin.all`, `acos.all`, `atan.all` and `Every` build general solutions (`.within(...)`, `.inDegrees()`, `.letter(...)`). `in_degrees(asin(1/2))` gives 30.
- **Equations, inequalities and structured answers.** `Equation`, `Line`, `Inequality`, `Piecewise`, `solve_ineq(a, b, ">")`, `p.where(">=", c)` (including quadratic and multi-ray solutions), `Interval(low, low_closed, high, high_closed)` or `Interval(low, high, "[)")` with `"inf"` and `"-inf"`, `Fraction`, `Mixed`, `Ratio`, `Time`, `Amount`, `Groups`, `AnyOrder`, `Ordered`, `Sum`, `Difference`, `Product`, `Quotient`, `Power`, `expanded`, `primePowers`, `Integral` and `Sigma` work as the sections above say.
- **Classroom helpers.** `F`, `abs`, `floor`, `ceil`, `round`, `rounded`, `significant`, `min`, `max`, `sum`, `prod`, `len`, `range`, `gcd`, `lcm`, `factorial`, `choose`, `arrange`, `primes`, `is_prime`, `divide`, `greatest`, `least`, `Data` (and `mean`, `median`, `mode`, `quartiles`, `variance`, `sample_variance`, `linreg`), `binomial`, `binomial_pmf`, `binomial_cdf`, `normal`, `tDist`, `chiSquare`, `fDist`, `Matrix` (`det`, `transpose`, `inv`, `solve_linear`, `solve`, `corners`), `Point`, `Vector` (`dist`, `midpoint`, `slope`, `line_through`, `dot`, `cross`, `polygon_area`, `area`), `Shape`, `image`, `always`, `claim`, `divides`, `Logic`, `inference`, `follows`, `study`, `sampling`, `Network`, `Schedule`, `Election`, `apportion`, `power`, `packed`, `Tree`, `Relation`, `Machine`, `Pattern`, `bricks`, `pairing`, `sides`, `polygon`, `solid`, `cut`, `building`, `folds`, `nearest`, `voronoi`, `coin`, `words`, `number`, `ordinal`, `roman`, `set`, `SetOf`, `contains` and `intersect`.
- **Answers that vary.** With `varies = true` the check is handed the student's answer as `answer` and returns true or false: `answer > 1/3 && answer < 1/2`. `fits(given.a / given.b)` is true when the answer is that number in any written form, for "write 3/4 another way".

A message may name a JavaScript method, as the kit's own code names it. In a check the same thing is written in the forms above.

## Items without a page

A few items given in a chat and not on a page (a guided item, a retry, a transfer check, the right answer a report gives) are checked the same way from an items file. It cites nothing, so it may leave out `format_version`; one that says it says `format_version = 2`, as a pack does. An item's `math.benchmark` is refused, as a pack's is. `lines` comes first, before any `[[item]]`; each item is read as a problem is, with `text`, `answer` and `check`, and optionally `given`, `unit`, `show_as`, `figure`, `look_for`, `trap`, `choices`, `varies` with `wrong`, `within`, `cross_check` and `letters`; up to 12 items. A `letters` table before the first item holds for every item.

```toml
langs = ["en"]                     # optional: en if left out
lines = [                          # other words you will give whose math is to be read: equations and LaTeX
  "Line up the twelfths: 8/12 + 3/12 = 11/12.",
  'She added across: "2/3 + 1/4 = 3/7".',
]

[[item]]
id = "retry"
text = "Find 2/3 + 1/6."
answer = "5/6"
check = "2 / 3 + 1 / 6"
```

The checks are written as in the section above. Run `node check_answers.mjs --items items.toml`. Every item's answer is worked out by its check and every line is read as a problem's words are. Give nothing while the run ends with a `FAIL` or a `look`.

## Rules only you can keep

- **Original problems only:** never copy or lightly reword contest, textbook, or website problems.
- **One clear answer:** rewrite any wording with two valid readings.
- **Hints never give the answer:** Hint 1 points to notice, Hint 2 names a first step, Hint 3 leaves only the last step.
- **Solutions show all work:** only `{}` and each `{kept.name}` is code-checked; verify everything else a step says.
- **No real people:** varied invented names, never a student's name.
- **Authentic world & bilingual parity:** every themed fact must be true; bilingual pairs must ask the exact same problem with the same numbers and units. The numbers and the units are compared for you; whether the two sentences mean the same is not.
- **The check answers the question asked:** where the words of a problem of two numbers name the operation ("3 rows of 4", "how many more", "shared equally", the area or the perimeter of a rectangle), an answer that another operation gives is sent back as a `look`. A problem of several steps, or one whose words name no operation, is not read that way: a check can read every given, use the picture and agree with a second way, and still work out something the problem did not ask. Read the question, then read what the check returns.
- **The standard is the work:** `pack_file.py` prints each standard the pack cites. Read it against the problems.
- **Check disagreements:** solve a third way before changing an answer or check.

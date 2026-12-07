# How to write a pack

A pack is a TOML file validated by `scripts/pack_file.py` and built by `scripts/build_page.py`. Run `python3 scripts/pack_file.py --schema` for the live list of valid pictures, settings, solids, scene parts, things, colours, forms, themes, and `[words.<code>]` keys; `pack_file.py` reports exact errors for any missing or out-of-range field.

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
answer = "6"                       # a whole number, a/b, a mixed number "1 2/5", a decimal "0.75", "$3.50", "40%", or words
show_as = "integer"                # optional, to print another form than the one stated: integer, fraction, mixed, decimal, money, percent, text, math
check = '''
// JavaScript that works the answer out from the problem's numbers and returns it.
var groups = keep("groups", F(given.eggs, given.per));   // keep: a value worked out on the way, for the solution to print
return groups.mul(given.flour);
'''
trap = 'return given.flour + (given.eggs - given.per);'   # the answer the gap gives: 6 more eggs, so 6 more cups
cross_check = '''
// A second way: count batches of eggs until there are enough.
var cups = 0;
for (var eggs = given.per; eggs <= given.eggs; eggs += given.per) { cups += given.flour; }
return cups;
'''

[problem.given]                    # optional: the numbers the problem gives, by name. The text prints them and the checks read them
flour = 2
per = 3
eggs = 9

[problem.unit]                     # optional; printed after the answer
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
check = 'return F(8, 2).mul(3);'
trap = 'return 3 + (8 - 2);'           # 6 more cups, so 6 more eggs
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

Cite Florida B.E.S.T. codes returned by `lookup.py benchmark` in `benchmarks`. For Florida Pre-K (`lookup.py benchmark WORDS --grade PK`) or any non-Florida standard, cite it in `[[standard]]` using the teacher's exact wording—never write a code or wording from memory (omit `code` if none).

```toml
[[standard]]
code = "K.CC.B.4"                  # as its own document writes it. Leave out when the standard has no code
from = "Common Core State Standards for Mathematics"   # whose standard it is
text = "Understand the relationship between numbers and quantities; connect counting to cardinality."
```

## Languages

Write natural classroom language in `langs` (one language, or two side by side). For languages beyond `en`/`es`, supply `[words.<code>]` (run `pack_file.py` or `--schema` for required keys). Where such a pack writes a number as a word, give the word too, in quotes, in `[number_words.<code>]`: `"três" = 3`, `"vinte e cinco" = 25`. The answer checks then read it as a number the problem states. Disclose AI-written languages not yet reviewed by a fluent speaker.

## Forms

Valid `form` values: `direct`, `missing`, `backwards`, `compare`, `mistake`, `always`, `cases`, `most`, `pattern`.

## A solution to study, finish or correct

Use `steps` (with `___` blanks or a stated mistake) and `key_steps` (completed, no blanks) on a problem. Work every line out—no program reads them.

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

## Pictures

Give numbers and the page draws the picture. When a problem asks about its picture, read the answer from `figure` in `check` so the key cannot disagree with what is drawn. Never let a picture give the answer away (`"?"` where asked). In `key_figure`, write `"{}"` for the checked answer, in a label or where a number goes (a bar's height, how many counters): the key draws it from the answer, and an answer typed there by hand is refused.

```
figure = { box = [5, 2, 3] }                      # [length, width, height], whole numbers from 1 to 20
figure = { box = [5, 2, 3], fill = "full" }       # with the lines between its unit cubes
figure = { box = [5, 3, 4], fill = "layer" }      # only the bottom layer of unit cubes
figure = { box = [4, 3, "?"], fill = "layer" }    # the height is what the problem asks for: drawn open
```

```
figure = { solid = "cylinder", radius = 3, height = 8, unit = "cm" }               # the radius across its top, the height beside it
figure = { solid = "cylinder", diameter = 6, height = "?" }                        # "?" for the measurement the problem asks for
figure = { solid = "cone", radius = 3, height = 4, slant = 5, unit = "cm" }        # the height runs inside, so it is measured beside the cone
figure = { solid = "sphere", radius = "2.5", unit = "in" }                         # or diameter = 5
figure = { solid = "pyramid", base = 6, height = 4, slant = 5, unit = "m" }        # a square base, 6 on a side
figure = { solid = "pyramid", base = [8, 6], height = 5 }                          # a base 8 long and 6 wide
figure = { solid = "prism", base = 6, height = 4, length = 10, unit = "ft" }       # a triangle 6 wide and 4 high, running back 10
```

```
figure = { shape = [[0, 0], [6, 0], [6, 2], [4, 2], [4, 5], [0, 5]], grid = true }       # on unit squares to count
figure = { shape = [[0, 0], [6, 0], [6, 4], [0, 4]], sides = ["6 cm", "4 cm", "", ""] }  # a label for each side
figure = { shape = [[0, 0], [5, 0], [5, 3], [0, 3]], sides = ["5 m", "?", "", ""] }      # "?" for the side asked for
figure = { shape = [[0, 0], [8, 0], [3, 4]], sides = ["8 cm", "", ""], dashed = [[3, 0, 3, 4, "4 cm"]] }   # a height
```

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
```

```
figure = { table = [["cups", 2, 4, 6], ["eggs", 3, 6, "?"]] }                  # names down the left side
figure = { table = [["x", "y"], [1, 4], [2, 8], [3, ""]], headers = "top" }    # names across the top
```

```
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]] }                             # a bar for each name, on a scale that counts in ones
figure = { bar_graph = [["Mon", 20], ["Tue", 35], ["Wed", 0]], step = 10, top = 50, title = "Books read", axes = ["Day", "Books"] }
figure = { bar_graph = [["0-9", 3], ["10-19", 6], ["20-29", 4]], joined = true }             # bars that touch: a histogram
figure = { bar_graph = [["dogs", 7], ["cats", 4], ["fish", 2]], flat = true, axes = ["Pet", "Children"] }   # on its side
figure = { bar_graph = [["Mon", 20, 15], ["Tue", 35, 30]], step = 5, legend = ["Grade 3", "Grade 4"] }      # two bars to a name
```

```
figure = { line_plot = [1, 2, 2, 3, 3, 3, 5], scale = [0, 6] }                               # one X for each value, stacked where a number repeats
figure = { line_plot = ["1/2", "1/2", "3/4", 1, "1 1/4"], scale = [0, 2], step = "1/4", title = "Leaf lengths (in)" }
figure = { line_plot = [], scale = [0, 10] }                                                 # no data: the student draws the marks
```

```
figure = { circle_graph = [["dogs", 6], ["cats", 4], ["fish", 2]] }                          # each part with its name and its number
figure = { circle_graph = [["walk", 50], ["bus", 30], ["car", 20]], numbers = false, title = "How we get to school" }
```

```
figure = { box_plot = [2, 5, 7, 9, 12], scale = [0, 14], step = 2 }                          # least, first quarter, median, third quarter, greatest
figure = { box_plot = ["1.5", "2.5", 3, "4.5", 6], scale = [0, 6], title = "Hours of reading" }
```

```
figure = { plane = [[0, 10], [0, 10]] }                                                      # the first quadrant, empty, to plot on
figure = { plane = [[-5, 5], [-5, 5]], points = [[2, 3, "A"], [-4, 1, "B"], [0, -2]] }       # four quadrants, and three points, two of them named
figure = { plane = [[0, 10], [0, 50]], step = [1, 5], axes = ["Hours", "Miles"], lines = [[0, 0, 2, 10]] }
figure = { plane = [[-4, 4], [-5, 5]], curves = [{ poly = [-4, 0, 1] }], segments = [[-2, 0, 2, 0]] }
figure = { plane = [[-4, 4], [-2, 6]], curves = [{ through = [[-4, 4], [0, 0], [4, 4]] }] }  # straight pieces through points: y = |x|
```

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
figure = { tally = [["dogs", 7], ["cats", 4], ["fish", 0]], title = "Our pets" }    # a chart; 0 leaves a row to fill in
```

```
figure = { pictograph = [["dogs", 4], ["cats", 3], ["fish", 5]] }                              # one picture for each
figure = { pictograph = [["red", 8], ["blue", 6]], each = 2, as = "star", title = "Votes" }    # each star stands for 2
```

```
figure = { clock = "3:30" }    # the long hand on the 6, the short hand halfway from the 3 to the 4
figure = { clock = "" }        # a face with no hands, for the student to draw them
```

```
figure = { money = ["quarter", "dime", "dime", "penny"] }    # a name in quotes is a coin
figure = { money = [10, 5, 1, 1] }                           # a number is a bill of that many dollars
```

```
figure = { ruler = 6, unit = "in" }                                                     # numbered from 0 to 6
figure = { ruler = 12, unit = "cm", measure = [0, 7] }                                  # something to measure, from 0 to 7
figure = { ruler = 6, unit = "in", marks = "1/2", measure = [[0, "3 1/2"], [0, 5]] }    # half-inch marks, two things to compare
figure = { ruler = 8, measure = [1, 6] }                                                # a thing that does not start at 0
```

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
```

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

```
answer = "2, 3, 1"                                                    # the apple goes to the second below, and so on
figure = { match = [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }
answer = "2, 1, 2"                                                    # two groups may share a partner
figure = { match = [[{ objects = 2, as = "duck" }, { objects = 3, as = "frog" }, { objects = 2, as = "cat" }], [{ card = 3 }, { card = 2 }]] }
```

```
answer = "red circle"                                                 # what goes in the box
figure = { pattern = ["red circle", "blue square", "red circle", "blue square", "?"] }
answer = "heart, star"                                                # one for each box
figure = { pattern = ["star", "star", "heart", "star", "star", "?", "?"] }
answer = "small frog"                                                 # a pattern can be one of size
figure = { pattern = ["big frog", "small frog", "big frog", "?"] }
```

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
```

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
key_figure = { line = [-5, 5], labels = "all", shade = [[3, "right", "open"]] }    # the inequality the student graphed
key_figure = { protractor = "{}" }                                                 # the angle the student drew, the answer in degrees
key_figure = { plane = [[0, 10], [0, 10]], points = [[3, 4, "{}"]] }               # the point plotted, named with the answer
```

```
figure = { table = [[{ en = "cups", es = "tazas" }, 2, 4], [{ en = "eggs", es = "huevos" }, 3, "?"]] }
```

## A thing of your own

Define custom things under `[things.NAME]` on a `[-11, 11]` square using flat vector `parts` (1 to 48 back-to-front parts, each a path, a circle, or an oval; fills: `main`, `light`, `dark`, `white`, `ink`, `line`, `dashed`, named colours with optional `light`/`dark`, or `#RRGGBB` hex colours, each optionally preceded by `soft` for no-stroke shading/highlights hidden in outline colouring mode or `thin` for a finer 0.9px stroke; optional `tall`/`long` stretch interval), OR a single isolated raster stamp `image = "assets/elf.png"` (local PNG, JPEG or WebP next to the pack, `<= 350 KB`, inlined by `build_page.py` and stamped exact N times by the kit so every count stays code-verified). Add `outline = "assets/elf-outline.png"` (a black-and-white version) or vector `parts` if any problem asks the child to colour the thing in (`mark = "color"` or a colour name). Never draw or generate trademarked characters, logos, or real people.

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

## A sheet for young children

Use `sheet = "young"` for non-readers (`"PK"` or `"K"`; adult reads aloud; child circles `choices`, marks/joins/completes pictures with `key_figure`, draws with `open = true`, or writes one numeral with optional `unit`; 1–3 activities per page; `[for_adult]` guidance at foot).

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

## Things to do and things to print

Use `[[activity]]` (adult-led card: `title`, `goal`, `need`, `how`, optional `ask`, `watch`, `easier`, `harder`, `minutes`) and `[[material]]` (printable pieces: `title`, `pieces`, `across`, `copies`, `cut`, optional `note`). No program checks an activity card or a page to print; inspect the built page and never copy published games, boards, or characters.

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

## Math and checks

- Write LaTeX inside `\( ... \)` using single-quoted strings (`'...'`) so backslashes are preserved; use `\(\times\)` and `\(\div\)`, never letter `x`; avoid variable `p` if pairing with an animated lesson.
- Checks run in a sandbox with `F(n, d)` (exact fractions: `add`, `sub`, `mul`, `div`, `pow`, `eq`, `lt`, `gt`, `le`, `ge`), `range(a, b)`, `sum(list)`, `log(number, base)`, `rounded(value, to)`, `figure`, and `given`, with the kinds of answer and the standard methods in the two tables below. Compute the answer—never return a literal or float. Work inside a template's `${ }` is work like any other. One kind of problem has nothing to work out but the form: it asks for its own number another way, as 5/8 as a decimal, 0.35 as a fraction, 6/8 in simplest form or 7/4 as a mixed number. There the check hands the number back as the problem writes it, `return F(5, 8);` or `return F("0.35");`, and the kit confirms the answer is equal to it. That holds where it is the only number in the problem's text; with a second number there is something to choose or to work out, and the check does it. Write no `finally`: where a page runs checks in an interpreter, a `return` or a `break` through one is lost.
- **Answer forms:** the key prints an answer in the form it is stated in: `"0.75"`, `"1 3/4"`, `"34,206"`, `"$3.50"`, `"40%"`. `show_as` says another form, among them `"scientific"` (1.6 × 10^8, stated `1.6 \times 10^{8}` or `1.6 × 10^8`) and `"repeating"` (stated `0.\overline{45}`); an answer stated in either is read as that form without `show_as`. A percent with no exact decimal is stated `33 1/3%`. A percent and money are stated with their sign, and their check returns a percent as a fraction of the whole (`F(40, 100)` for 40%) and money in dollars (`F(350, 100)` for $3.50): a bare `40` shown as a percent is 4000%, and is refused. An answer may be stated as a book sets it, `7½` or `13 000`. Text a check returns is compared as text, with what changes nothing left out of account: capitals, the room around a sign or a comma, which minus sign was typed and how a.m. is dotted. So `300+20+5` matches `300 + 20 + 5`, `8 − 3 = 5` matches `8 - 3 = 5` and `7:45 AM` matches `7:45 a.m.`; words keep their letters and digits their places. When that text also reads as a number, as the date `6/12` does, add `show_as = "text"` and the key prints it as written; in that problem's words `6/1` is then printed as written too. In any other problem write a date as `June 12` or `6/12/2026`: a bare `6/12` is typeset as a fraction.
- **Givens:** `[problem.given]` names the numbers a problem states (`eggs = 9`, `flour = "2 1/2"`). Its text prints each at `{given.eggs}` and its checks read `given.eggs`, so the words and the code cannot give different numbers. A picture takes them too: `"{given.long} cm"` in a label, and `"{given.long}"` alone where the picture takes a number, which is then drawn from it. Every given is printed in the text or in the picture. A given can be a list of up to 60 values, as a set of data or the roads of a network is: `times = [9, 72, 105]` prints as `9, 72, 105`, and `given.times` is the list.
- **Kept values:** `keep("groups", value)` in `check` hands a value worked out on the way to the hints and the solution, which print it at `{kept.groups}` (a third argument sets its form: `keep("rate", F(1, 4), "percent")` prints 25%). A label of `key_figure` prints one as well: `"{kept.around} cm"`. Keep every number a step works out, so no step states one typed by hand.
- **A value inside math:** in `\( ... \)` a given prints so that the expression reads as its value does, and so does a kept value that is one number or one expression.
  - In front of a letter, a bracket, a root or π it is the number that multiplies it, so a 1 is left out and −1 is a minus sign: `{given.a}x^2 + {given.b}x` with 1 and 5 prints x² + 5x. A 1 anywhere else stays: alone, as a power, before a space or `\text{ cm}`, and in a sentence.
  - A number below zero stands in brackets after a sign of operation, after what it multiplies and before a power: `{given.a} + {given.b}` prints 5 + (−3), `2{given.b}` prints 2(−3), and `{given.b}^2` prints (−3)² and not −3², which is −9. A fraction before a power stands in brackets too, and so does a number in scientific notation beside `\times` or `\div`. Alone, after `=`, in a point or after `x \to` a number prints as it is, and brackets the text writes itself get no second pair.
  - A kept sum stands in brackets wherever it is multiplied, divided, taken away or raised to a power: `2{kept.sum}` prints 2(x + 1).
  - Where LaTeX reads one group, the value is that group whatever its length: `\sqrt{given.n}`, `\sqrt[3]{given.n}`, `x^{given.n}` and `\frac{given.a}{given.b}` need no second pair of braces.
  - A 0 in front of a letter would print a term that is not there, 0x, so `check_answers.mjs` reports it: leave the term out of the text, or use another number. For the usual x − 3 where a given is below zero, write the minus sign in the text and give the size of the number: `x - {given.c}` with 3.
  - A letter straight after a given is read as a letter it multiplies. Write a unit in words outside the math, or in `\text{ }`.
- **Numbers come from the problem:** a number `check` writes must be in the problem's text, picture or given, or be 0, 1, 2 or a power of ten (1000, 0.01). Work everything else out in the check, never in your head: write `17 * 17 - 8 * 8`, not `225`, and `F("1 3/4")`, not `F(7, 4)`. A problem states a number in more ways than digits, and each is read:
  - a number word in English or Spanish, of one word or several, and a fraction word: `five twelfths`, `one hundred twenty`, `dos mil quinientos`, `siete centésimos`. Another language gives its words in `[number_words.<code>]`;
  - the name of a shape that has a number in it: `pentagon` states 5, `hexagonal` 6, `octaedro` 8, `icosahedron` 20. A square and a cube state no count: look those up, below;
  - a percent, which states its decimal and what an amount grows or shrinks by at that rate: `4.5%` states 0.045, 1.045 and 0.955, and so does `4.5 percent` or `4.5 por ciento`;
  - a number set in type: `x³` states 3, `2½` is 2 1/2, and `12 500` with a space is 12,500;
  - the end of a range: `range(1, 7)` is the numbers 1 to 6, so its 7 is stated where 6 is. A power of ten may be written `1e-12`.

  How many times a loop turns is looked at like any other number. A fact the kit knows is looked up, not typed, and so it is checked: `sides("hexagon")` is 6 (and 4 for a square, a rectangle, a rhombus, a trapezoid; 0 for a circle), `polygon(5)` is `"pentagon"` and `polygon(5, "es")` is `"pentágono"`, `solid("cube").faces` is 6 with `.edges` and `.vertices` beside it (prisms, pyramids and the five regular solids; a cylinder, a cone and a sphere have `.flat` and `.curved`, since books count their faces and edges in different ways, and `.rolls` is true for those three), `coin("dime")` is 10 cents (a penny, a nickel, a dime, a quarter, a half dollar, a dollar), and `Amount(1, "week").to("days")` is 7 for a time or a length. A shape or a solid is named in English or Spanish. A check that is `known(6)` and nothing else is the answer written down, and is refused. Mark any other fact the problem takes as known with `known(60)`: everything written inside its brackets is marked, as in `known(F(4, 3))`, and a fact marked once is known wherever the check writes it again. So is a number in a line a check writes out for `Network`, `Schedule` or `Election`: give those lines in a given. Otherwise `check_answers.mjs` prints `look` and exits 1, and the page's key says to look again in place of saying every answer was confirmed. The same goes for a number typed on `key_figure` that is not the answer: state it, or `keep` it in the check.
- **Large numbers:** plain arithmetic is exact only up to 9,007,199,254,740,991, and a whole number past that is refused. Work with `F` from the start (`F(3).pow(40)`, `F(a).mul(b)`), and write a given that large in quotes: `n = "12345678901234567"`.
- **Math answers** (`show_as = "math"`, `answer` in LaTeX): `P("x")` is a letter and `P(1, -5, 6)` is x² − 5x + 6 (`add`, `sub`, `mul`, `pow`, `at`, `roots()`, `factored()`); `root(12)` is 2√3; `PI` is π. Each stays exact. A polynomial is stated multiplied out with its like terms combined, in any order and with a fraction either way: `7 - 2x + 3x^3` matches 3x³ − 2x + 7, and `\frac{x}{2} + \frac{2}{3}`, `0.5x + \frac{2}{3}` and `\frac{3x + 4}{6}` match ½x + ⅔. A factoring is stated as its factors, the brackets in any order and the terms in each either way round: `(2 + x)(x - 2)` and `-(2 - x)(x + 2)` match (x + 2)(x − 2). One left partly done does not match either way: like terms apart, a doubled sign (`3x + -2`), a bracket multiplied out, or a factor written twice where its power goes. A number with roots or π in it is stated in any usual way: see **Roots and π** below. A check may return a list, such as `P(1, -5, 6).roots()`, stated in any order: `answer = "3, 2"`. Where the order is the answer, `check` and `trap` each return `Ordered(list)`, which matches in its own order only: a plain list would take the trap's order for the answer, and `check_answers.mjs` says so. `roots()` gives every real solution or refuses, so none is dropped. `factored()` factors completely, in any degree and in one letter or several: see **Factoring** under **Polynomials** below.

```
answer = '6x + 6'                                  # Simplify 2(x + 3) + 4x. "6 + 6x" matches too, "2x + 6 + 4x" does not
show_as = "math"
check = 'var x = P("x"); return x.add(3).mul(2).add(x.mul(4));'
answer = '2(x + 2)(x - 2)'                         # Factor 2x^2 - 8. "2(x - 2)(2 + x)" matches too, "2(x^2 - 4)" does not
check = 'return P(2, 0, -8).factored();'
answer = '2\sqrt{3}'                               # the positive solution of x^2 = 12. "\sqrt{12}" does not match
check = 'return root(12);'
answer = '\frac{9\pi}{2}'                          # the area of a half circle of radius 3
check = 'return PI.mul(3 * 3).div(2);'
```

- **Roots and π:** `root(41)` is √41, `root(20, 3)` is the cube root of 20 (any root up to the 60th), and `F(5).pow(F(3, 4))` is the fourth root of 125. They work like fractions (`add`, `sub`, `mul`, `div`, `pow`, `neg`) and the number stays exact, whatever is in it:
  - two different roots, or π beside a root or itself: `root(41).add(root(26))`, `PI.mul(root(3))`, `PI.pow(2)`;
  - π or roots under a fraction: `F(10).div(PI.mul(2))` is 5/π, and `F(1).div(root(2).add(root(3)))` is √3 − √2;
  - the root of a number that has a root in it: `root(F(3).add(root(8)))` is 1 + √2, and `root(F(4).add(root(8)))` stays √(4 + 2√2).

  Every root comes out simplified and like roots combine: `root(16, 3).add(root(54, 3))` is 5∛2. `eq`, `lt`, `gt`, `le`, `ge` and `cmp` compare two of them exactly, with no rounding: `root(10).gt(PI)` is true. `rounded(value, 0.001)` rounds one, `sum(list)` adds a list of them, and `.toNumber()` hands one to `Math`.

  State the answer written out, with nothing left to do, in any usual way. The terms go in any order, and a fraction goes in front or over all: `\frac{8\pi}{3} - 4\sqrt{3}`, `\frac{8\pi - 12\sqrt{3}}{3}` and `\frac{8}{3}\pi - 4\sqrt{3}` all match. So do `∛2` for `\sqrt[3]{2}`, `5^{3/4}` for `\sqrt[4]{125}`, and `5\sqrt{\frac{2}{\pi}}` for `\frac{5\sqrt{2}}{\sqrt{\pi}}`. These do not match: a root with something left to take out (`\sqrt{12}`, `\sqrt[3]{54}`, `\sqrt{3 + 2\sqrt{2}}`), like terms left apart, a fraction not in lowest terms (`\frac{10}{2\pi}`), and a root of a number below the line (`\frac{6}{\sqrt{3}}`).

  The root of a sum is taken apart only where it comes out as square roots. Any other is kept whole: `root(PI.add(3).pow(2))` stays √(9 + 6π + π²). It is still proved to be π + 3 where the two are compared or the answer is stated, so state π + 3. A number with two such roots in it may be refused with `Too close to tell which side of zero ... is on`: work it out without one of them. Dividing by a number with many different roots in it is refused too.

```
answer = '5 + \sqrt{41} + \sqrt{26}'               # the perimeter of a triangle with sides 5, √41 and √26
show_as = "math"
check = 'return root(41).add(root(26)).add(5);'
answer = '5\sqrt[3]{2}'                            # ∛16 + ∛54. "\sqrt[3]{16} + \sqrt[3]{54}" does not match
check = 'return root(16, 3).add(root(54, 3));'
answer = '\frac{5}{\pi}'                           # the radius of a circle 10 cm around. "\frac{10}{2\pi}" does not match
check = 'return F(10).div(PI.mul(2));'
answer = '\frac{\sqrt{6} + \sqrt{2}}{4}'           # √(2 + √3) over 2. "\frac{\sqrt{2 + \sqrt{3}}}{2}" does not match
check = 'return root(F(2).add(root(3))).div(2);'
```

- **π or a root beside a letter:** a polynomial takes any exact number in front of a letter. `P("r").pow(2).mul(PI)` is πr², `P("s").pow(2).mul(root(3)).div(4)` is (√3/4)s², and `P("x").mul(root(18))` is 3√2x. `add`, `sub`, `mul`, `pow`, `div`, `at`, `derivative`, `integral`, `degree`, `coef` and `leading` work with them exactly: (x + √2)(x − √2) is x² − 2, and the derivative of (4π/3)r³ is 4πr². One polynomial over another is put in lowest terms with no root left below: 2πr over πr² is 2/r, and x over √2y is √2x/(2y). `Equation(...).solvedFor`, `Line` and `.where` take them too: V = πr²h solved for h is h = V/(πr²).

  A number of several terms is written a term at a time: (2 + π)r is `2r + \pi r`, a binomial. State the answer in any usual way: `\frac{4\pi}{3}r^3`, `\frac{4}{3}\pi r^3` and `\frac{4\pi r^3}{3}` all match, as do `3x\sqrt{2}` for 3√2x and `(2 + \pi)r` for 2r + πr. These do not match: a root not simplified (`\sqrt{18}x`), a fraction not in lowest terms (`\frac{8\pi r^3}{6}`), a root left below (`\frac{x}{\sqrt{2}y}`), a decimal for π or the root, and π or the root dropped.

  `factored()` puts in front the number every term holds: 2πr² + 2πrh is 2πr(h + r), πR² − πr² is π(R + r)(R − r), and 2r + πr is (2 + π)r. `roots()` solves degree 1 and 2 exactly: πr² − 50 has ±5√2/√π. `factored("reals")` writes a factor with a root beside its letter: x⁴ + 1 is (x² − √2x + 1)(x² + √2x + 1).

  What is worked out in whole numbers and fractions refuses a root or π beside a letter, and says so: `roots()` past degree 2, `factored()` of what is left once the shared number is out (πx² + √2x + 1), `quotient`, `remainder`, `turningPoints`, `vertex`, `multiplicity`, `limit`, `asymptotes`, `holes`, and `standard()` of an equation. Where every term holds the same number, divide it out first: `p.div(PI)`.

```
answer = '36\pi r^3'                               # the volume of a sphere of radius 3r. "36r^3\pi" matches too, "113.1r^3" does not
show_as = "math"
check = 'return P("r").mul(given.k).pow(3).mul(PI).mul(F(given.n, given.d));'
answer = 'h = \frac{3V}{\pi r^2}'                  # V = (1/3)πr^2h solved for h
check = 'var r = P("r"), h = P("h"); return Equation(P("V"), r.pow(2).mul(h).mul(PI).div(given.d)).solvedFor("h");'
answer = '2\pi r(r + h)'                           # Factor 2πr^2 + 2πrh. "2\pi(r^2 + rh)" does not match
check = 'var r = P("r"), h = P("h"); return r.pow(2).mul(PI).mul(given.k).add(r.mul(h).mul(PI).mul(given.k)).factored();'
```

- **Greek letters and letters with a number below:** a Greek letter is a letter like any other. In a check it is `P("\\theta")`, with the backslash written twice, or `P("θ")`; in a stated answer it is `\theta` or `θ`. The two ways one is drawn are one letter (`\varphi` and `\phi`, `\vartheta` and `\theta`), and π is the number `PI`, never a letter. A letter with a number or a letter below it is its own letter: `P("x_1")`, `P("v_0")`, `P("\\theta_0")`. `.at({ "\\theta": PI.div(2) })`, `.solvedFor("\\theta")` and `.derivative("\\theta")` name one the same way, and an inequality can be in one: `0 \le \theta < 2\pi`. An expression is written with its Latin letters first and its Greek ones after (rθ, ½r²θ), and Δ before them all (Δx). It is stated in any order.

```
answer = '\frac{1}{2}r^2\theta'                    # the area of a sector. "\frac{\theta r^2}{2}" and "0.5r^2θ" match too
show_as = "math"
check = 'return P("r").pow(2).mul(P("\\theta")).div(given.d);'
answer = 'x_2 = 2M - x_1'                          # M = (x_1 + x_2)/2 solved for x_2. "x_2 = 2M - x" does not match
check = 'return Equation(P("M"), P("x_1").add(P("x_2")).div(given.d)).solvedFor("x_2");'
```

- **Complex numbers:** `I` is i and `Complex(3, 2)` is 3 + 2i, each part a number of any kind above. They work like fractions (`add`, `sub`, `mul`, `div`, `neg`, `pow` with a whole power, `eq`), and a result with no imaginary part left is the real number again: `I.mul(I)` is −1. `z.conj()` is the conjugate, `z.abs()` the size, `z.re()` and `z.im()` the two parts, and `z.arg()` the angle from −π to π. `Complex.root(-12)` is 2i√3: the square root of any number, real or complex (`root(-12)` is refused, since a check for real numbers should not turn complex by accident). `Complex.polar(2, PI.div(3))` is 1 + i√3, the number with that size at that angle. `P(1, -2, 5).complexRoots()` is every root, real and complex, where `roots()` is the real ones only. Complex numbers are not in an order, so `lt` and `gt` are refused, and `rounded` and `Math` take a part of one, not the whole.

  State the answer written out as a + bi, in any usual way: `\frac{1}{2} + \frac{5}{2}i`, `\frac{1 + 5i}{2}` and `0.5 + 2.5i` all match, and so do `2i\sqrt{3}` and `2\sqrt{3}i`. These do not match: a quotient left undivided (`\frac{3 + 2i}{1 - i}`), a power of i (`5 - i^3`), `\sqrt{-12}`, and a fraction not in lowest terms. Two answers that differ by a sign can be stated as one with `\pm` or `±`, in any list of answers: `1 \pm 2i`, `\frac{-1 \pm i\sqrt{3}}{2}`, `\pm 7`.

```
answer = '\frac{1}{2} + \frac{5}{2}i'              # (3 + 2i) ÷ (1 − i). "\frac{3 + 2i}{1 - i}" does not match
show_as = "math"
check = 'return Complex(3, 2).div(Complex(1, -1));'
answer = '1 \pm 2i'                                # Solve x^2 − 2x + 5 = 0
check = 'return P(1, -2, 5).complexRoots();'
answer = '2i\sqrt{3}'                              # Simplify √(−12). "\sqrt{-12}" and "i\sqrt{12}" do not match
check = 'return Complex.root(-12);'
answer = "5"                                       # how far 5 + 2i is from 1 − i on the complex plane
check = 'return Complex(5, 2).sub(Complex(1, -1)).abs();'
```

- **Angles and trigonometry:** an angle is a number in radians, `PI.div(6)`, and `degrees(30)` is the same angle. `inDegrees(PI.div(6))` is 30. `sin`, `cos`, `tan`, `sec`, `csc` and `cot` of an angle are exact wherever square roots can write the value: at every multiple of 3° (π/60), which takes in every angle of the unit circle, 15°, 75° and 18°, and at any of those halved once or twice (22.5°, 7.5°). `sin(PI.div(3))` is √3/2, `cos(degrees(15))` is (√6 + √2)/4 and `tan(PI.div(8))` is √2 − 1. Any other angle is refused: work in decimals there, `rounded(Math.sin(1.2), 0.001)`. `sin(30)` is refused too, since 30 radians is not 30°: write `sin(degrees(30))`. With a letter inside, each is a function of that letter, `sin(P("x").mul(2))`: see **Functions of a letter** below.

  `asin`, `acos` and `atan` give the angle back, exactly, from −π/2 to π/2, 0 to π and −π/2 to π/2: `asin(F(1, 2))` is π/6 and `acos(root(2).div(-2))` is 3π/4. The angle is handed back only when its sine, worked out exactly, is the number given. A number that is the sine of none of the angles above is refused: `asin(F(1, 5))` is a decimal's work, `rounded(Math.asin(0.2), 0.001)`.

  `asin.all(F(1, 2))` is every angle whose sine is 1/2, and so with `acos.all` and `atan.all`. Each takes one number or a list, such as the roots of a quadratic in sin x, and a number that is the sine of no angle adds nothing. From there:
  - `.within(0, PI.mul(2))` lists the ones with 0 ≤ x < 2π, in order. A third argument closes the ends another way: `within(0, PI.mul(2), "[]")`.
  - `.add`, `.sub`, `.mul` and `.div` move or scale every one: `asin.all(F(1, 2)).div(2)` is every x with sin 2x = 1/2.
  - `.and(other)` joins two, `.inDegrees()` turns the whole into degrees, and `.letter("n")` writes it with n.
  - Returned whole, it is the general solution, π/6 + 2πk and 5π/6 + 2πk, written with the fewest starts and the shortest step that say it: `acos.all(0)` is π/2 + πk. `Every(start, step)` builds one outright: `Every(PI.div(4), PI)` is π/4 + πk, and `Every(30, 360, "°")` is 30° + 360°k.

  A stated general solution matches when it names the same set of angles, however it is put: the families in any order, `2k\pi` or `2\pi k`, any letter, `x =` in front, `\pm \frac{\pi}{3} + 2\pi k` for two families, two families where one would do, and `k \in \mathbb{Z}` or `\text{ for any integer } k` after. One in degrees carries its degree signs, `30° + 360°k` or `30^\circ + 360^\circ k`, and one in radians has none. With no angle in it, it is stated `no solution`.

```
answer = '-\frac{\sqrt{3}}{2}'                     # cos(5π/6), exactly. "-0.866" does not match
show_as = "math"
check = 'return cos(PI.mul(5).div(6));'
answer = '\langle 4, 4\sqrt{3} \rangle'            # a vector of length 8 at 60°
check = 'var a = degrees(60); return Vector(cos(a).mul(8), sin(a).mul(8));'
answer = '\frac{\pi}{6}, \frac{5\pi}{6}'           # Solve 2 sin x − 1 = 0 for 0 ≤ x < 2π
check = 'return asin.all(F(1, 2)).within(0, PI.mul(2));'
answer = '\frac{\pi}{6}, \frac{\pi}{2}, \frac{5\pi}{6}'   # Solve 2 sin²x − 3 sin x + 1 = 0 for 0 ≤ x < 2π
check = 'return asin.all(P(2, -3, 1).roots()).within(0, PI.mul(2));'
answer = 'x = \frac{\pi}{6} + 2\pi k, x = \frac{5\pi}{6} + 2\pi k'   # every solution of 2 sin x − 1 = 0
check = 'return asin.all(F(1, 2));'
answer = '135° + 180°k'                            # every solution of tan x = −1, in degrees
check = 'return atan.all(-1).inDegrees();'
```

- **One polynomial over another** (a rational expression): `div` by a polynomial gives it in lowest terms, with what the top and the bottom share taken out, in one letter or several. `P(1, 0, -9).div(P(1, 5, 6))` is (x − 3)/(x + 2), and `F(1).div(P("x"))` is 1/x. It adds, subtracts, multiplies and divides like a polynomial (`add`, `sub`, `mul`, `div`, `pow`, `at`), so a sum of fractions and a fraction inside a fraction come out as one fraction. Where nothing with a letter is left under it, it is a polynomial again and takes `factored()` and `roots()`. `.top()` and `.bottom()` are its two polynomials, and `.derivative()` is its derivative in lowest terms. State the answer as one fraction in lowest terms, with whole numbers, each of the top and the bottom multiplied out or left in factors: `\frac{7x - 7}{(x + 2)(x - 5)}` and `\frac{7x - 7}{x^2 - 3x - 10}` both match. A fraction with a factor left in, or a sum of fractions, does not. Where the expression has no value is asked of the bottom the problem gives: `P(1, 5, 6).roots()` is −3 and −2.

```
answer = '\frac{x - 3}{x + 2}'                     # Simplify (x^2 - 9)/(x^2 + 5x + 6). "\frac{2x - 6}{2x + 4}" does not match
show_as = "math"
check = 'return P(1, 0, -given.square).div(P(1, given.middle, given.last));'
answer = '\frac{7x - 7}{(x + 2)(x - 5)}'           # 3/(x + 2) + 4/(x - 5), as one fraction
check = 'var x = P("x"); return F(given.a).div(x.add(given.p)).add(F(given.b).div(x.sub(given.q)));'
answer = '\frac{3ab}{2a + 3b}'                     # (6a^2b - 9ab^2)/(4a^2 - 9b^2)
check = 'var a = P("a"), b = P("b"); return a.pow(2).mul(b).mul(6).sub(a.mul(b.pow(2)).mul(9)).div(a.pow(2).mul(4).sub(b.pow(2).mul(9)));'
answer = 'f^{-1}(x) = \frac{4x + 2}{3 - x}'        # the inverse of f(x) = (3x - 2)/(x + 4): swap the letters, solve for y
check = 'var x = P("x"), y = P("y"); return Equation(x, y.mul(3).sub(2).div(y.add(4))).solvedFor("y", "f^{-1}(x)");'
```

- **Polynomials: parts, dividing, zeros, turning points and limits.** Each of these is exact.
  - **Parts:** `.degree()` (`.degree("x")` in one letter of several), `.leading()`, `.constant()`, `.coef(1)` for the number in front of x, `.termCount()`, and `.name()` for `cubic trinomial` (`.name("es")` for `trinomio cúbico`).
  - **Dividing:** `p.quotient(d)` and `p.remainder(d)` are the two results of long division in one letter, and `p.dividedBy(d)` is the whole answer, x² + 2x + 5/(x − 2). State it as the quotient and then what is left over the divisor, or with `R`: `x^2 + 2x + \frac{5}{x - 2}` and `x^2 + 2x R 5` both match, and the undivided `\frac{x^3 - 4x + 5}{x - 2}` does not.
  - **Zeros:** `roots()` gives each real zero once and `p.multiplicity(3)` says how many times 3 is one (0 when it is not). `factored()` writes a factor that repeats with its power: (x + 1)(x − 3)², (x² + 3)². The zeros come from the complete factoring, whatever the degree: x⁴ − 7x² + 10 has −√5, −√2, √2 and √5, x³ = 54 has 3∛2, x⁴ − 10x² + 1 has √3 + √2 and the three like it, and x⁵ + 32 has −2 alone. `complexRoots()` is every zero, the real ones first and then each pair with i: 2, −1 − i√3, −1 + i√3 for x³ = 8. Both give every zero or refuse, so none is dropped. Refused: a factor that cannot be factored and whose zeros are not written with roots, as x³ − 3x + 1 (use `zeros(p, -10, 10)` for decimals), and for `complexRoots()` an angle that is not kept exact, as the seventh roots of 1.
  - **Factoring:** `factored()` factors completely over the whole numbers, whatever the degree and with one letter or several. x⁴ + 4 is (x² − 2x + 2)(x² + 2x + 2), x⁶ − 1 is (x + 1)(x − 1)(x² − x + 1)(x² + x + 1), 12x²y + 18xy² is 6xy(2x + 3y), x² + 5xy + 6y² is (x + 3y)(x + 2y), x³ − 8y³ is (x − 2y)(x² + 2xy + 4y²) and ax + ay + bx + by is (a + b)(x + y). A factor it leaves does not factor with whole numbers. `factored("gcf")` takes out only what every term shares, 6x(x² − 4), for a problem that asks for that step alone. In one letter, `factored("reals")` goes on to factors with a root in them, (x + √2)(x − √2)(x² + 2) for x⁴ − 4, and `factored("complex")` to the letter less a number every time, (x + 2i)(x − 2i) for x² + 4. Each matches as those factors and no others: `6x(x^2 - 4)` does not match the complete factoring, and `6x(x + 2)(x - 2)` does not match `factored("gcf")`. A bracket with a root or i in it is stated with the number written out and in simplest form: `(x - 1 + \sqrt{2})`, `(x + 3 - 2i)`, and not `(x + \sqrt{12})` for (x + 2√3). Over the reals a factor that never comes to zero has a root beside its letter where its numbers call for one: x⁴ + 1 is (x² − √2x + 1)(x² + √2x + 1), and x³ − 2 is (x − ∛2)(x² + ∛2x + ∛4). Where that number has two terms, as in x⁵ − 1, state it as one number in front of the letter, `x^2 + \frac{1 - \sqrt{5}}{2}x + 1`, or a term at a time. Refused, each with its reason: `"reals"` and `"complex"` in more than one letter; over the reals, a polynomial whose roots are not written with roots, as x³ − 3x + 1 is; and a polynomial too large to factor, which is one letter past degree 160, or several letters whose degrees, each plus one, multiply to more than 161 once what the terms share is out.
  - **Slopes and areas:** `.derivative()`, with `.derivative("y")` to say the letter when there are several. `.integral()` with no ends is every antiderivative, stated with `+ C`, and `.integral(0, 2)` is the area between two ends. `.antiderivative()` is the one with no constant, for a check to work with. A sine, a log, a root of x and the rest take the same three: see **Functions of a letter** below.
  - **Turning points:** `.turningPoints()`, `.maxima()`, `.minima()` and `.inflections()` are lists of points. For a quadratic, `.vertex()` is the point and `.vertexForm()` is 3(x + 2)² − 5, which matches only vertex form: `3x^2 + 12x + 7` does not.
  - **Limits:** `limit(f, 2)` is the limit of a polynomial or of one over another at a number, exact at a hole, and `limit(f, Infinity)` is the limit far out. A third argument takes one side: `limit(f, 3, "-")` from the left, `"+"` from the right. Where the function grows without end the answer is `\infty` or `-\infty`, and where the two sides differ it is `does not exist` (`DNE` matches too). `asymptotes(f)` is a list of equations, the vertical ones and then the horizontal or the slant one; a vertical one stands at a root as well as at a fraction, x = −√2 and x = √2 for 1/(x² − 2). `holes(top, bottom)` takes the two polynomials as the problem gives them, since dividing them cancels the hole away, and gives the points. `limit` takes a function of a letter as well, sin x / x at 0: see **Functions of a letter** below.
  - **A rule from terms:** `nthTerm([4, 11, 22, 37, 56])` is 2n² + n + 1, the polynomial rule whose first term is at n = 1 (`nthTerm(terms, 0)` starts at n = 0). Terms that are each the one before times the same number have a rule with n in a power: `nthTerm([5, 10, 20, 40])` is 5 · 2ⁿ⁻¹ and `nthTerm([27, 18, 12, 8])` is 27(2/3)ⁿ⁻¹. So do terms that are multiplied by the same number and then have the same number added: `nthTerm([1, 5, 17, 53])` is 2 · 3ⁿ⁻¹ − 1, the closed form of aₙ = 3aₙ₋₁ + 2. It refuses terms that show neither kind of rule, as 1, 1, 2, 3, 5, 8 do not: the differences, or the ratio, have to come out the same at least once more than the rule needs. A closed form is proved against its recurrence with `.at`: `f.at({ n: n.add(1) }).sub(f.mul(3)).sub(2)` is 0.
  - **A sum as a formula:** `sigma(P("i").pow(2), "i", 1, P("n"))` is the sum of i² for i from 1 to n, as a polynomial in n, and with a number at each end it is a number: `sigma(P("k").mul(3).add(2), "k", 1, 20)` is 670. What is added is a polynomial in the counting letter, and other letters can be anywhere in it, so the terms of a Riemann sum add up to one fraction in n, and `limit(sum, Infinity)` is the area. `.factored()` gives the form the books print: `\frac{n(n + 1)(2n + 1)}{6}`. Terms that grow by one ratio, as 3 · 2ᵏ, are added up to a formula too: see **Functions of a letter** below.
  - **Counting with a letter:** `factorial`, `choose` and `arrange` take a polynomial in a letter. `factorial(n.add(1)).div(factorial(n.sub(1)))` is n² + n, and `choose(n, 2)` is ½n² − ½n.
  - **Putting in:** `.at({ x: 3 })` puts a number in for one letter and keeps the rest, and a letter can be given an expression: `f.at({ x: x.add(h) })` is f(x + h). With one letter the expression goes in alone: `f.at(a.add(1))` is f(a + 1). `.pow(-2)` is one over the square.
  - **The form of the answer:** a polynomial matches with its terms in any order. `.standard()` asks for standard form, highest power first. `.as(form)` asks for a form the check builds from `Sum`, `Product` and `Power`, and refuses one that does not come to the polynomial. A part of the form can be a polynomial or a number with a root or i in it, so a second way that finds factors one at a time hands them back as `p.as(Product(P(1, 2), P(1, -2)))`, or `p.as(Product(found))` for a list of them, stated in any order like a factoring. A form with a root in it, `Product(Sum("x", root(2)), Difference("x", root(2)))`, is multiplied out and compared like any other, in any number of letters. A form with i in it is set beside a polynomial in one letter by its value. `.anyForm()` takes any way of writing the same thing, factored or not, simplified or not (`x^{-2}` for 1/x²): use it only when the form is not what is asked. `choose(n, 2).factored()` is stated `\frac{n(n - 1)}{2}` or `\frac{1}{2}n(n - 1)`.
  - **Decimals and plain arithmetic:** a number in front of a letter is stated as a decimal or a fraction, `2.5x + 10` or `\frac{5}{2}x + 10`, and the key prints the one stated. `keep("line", p, "decimal")` prints a kept polynomial or equation with decimals in a step, and so does `p.tex("decimal")` in text a check builds. A decimal reaches a polynomial in quotes, `F("2.5")`, and so a given that is one is written `rate = "2.50"`. `*`, `-`, `/` and `<` do not work on an expression with a letter and are refused, as is a loop that counts up to one: use `.mul()`, `.sub()`, `.div()`, and `factorial(n)` for n!.

```
answer = 'x^2 + 2x + \frac{5}{x - 2}'              # Divide x^3 - 4x + 5 by x - 2. "x^2 + 2x R 5" matches too
show_as = "math"
check = 'return P(1, 0, -given.b, given.c).dividedBy(P(1, -given.r));'
answer = "2"                                       # the multiplicity of the zero 3 of x^3 - 5x^2 + 3x + 9
check = 'return P(1, -given.b, given.c, given.d).multiplicity(given.zero);'
answer = '2x^3 - 2x^2 + 3x + C'                    # the integral of 6x^2 - 4x + 3. With no "+ C" it does not match
show_as = "math"
check = 'return P(given.a, -given.b, given.c).integral();'
answer = '3(x + 2)^2 - 5'                          # 3x^2 + 12x + 7 in vertex form
show_as = "math"
check = 'return P(given.a, given.b, given.c).vertexForm();'
answer = '\frac{4}{3}'                             # the limit of (x^2 - 4)/(x^2 - x - 2) as x goes to 2
show_as = "math"
check = 'return limit(P(1, 0, -given.a).div(P(1, -1, -given.b)), given.at);'
answer = 'x = 1, y = x + 4'                        # the asymptotes of (x^2 + 3x - 1)/(x - 1)
show_as = "math"
check = 'return asymptotes(P(1, given.b, -given.c).div(P(1, -given.r)));'
answer = '2n^2 + n + 1'                            # a rule for 4, 11, 22, 37, 56
show_as = "math"
check = 'return nthTerm(given.terms);'
answer = '(x^2 + 2x + 2)(x^2 - 2x + 2)'            # Factor x^4 + 4. It has no real zero, and still it factors
show_as = "math"
check = 'var x = P("x"); return x.pow(4).add(given.c).factored();'
answer = '(2x + 3y)(4x^2 - 6xy + 9y^2)'            # Factor 8x^3 + 27y^3. "(2x + 3y)^3" does not match
show_as = "math"
check = 'var x = P("x"), y = P("y"); return x.pow(3).mul(given.p).add(y.pow(3).mul(given.q)).factored();'
answer = '6x(x^2 - 4)'                             # Take the greatest common factor out of 6x^3 - 24x, and no more
show_as = "math"
check = 'var x = P("x"); return x.pow(3).mul(given.a).sub(x.mul(given.b)).factored("gcf");'
answer = '(x + 2\sqrt{3})(x - 2\sqrt{3})'          # Factor x^2 - 12 over the real numbers
show_as = "math"
check = 'return P(1, 0, -given.c).factored("reals");'
answer = '\pm\sqrt{2}, \pm\sqrt{5}'                # Solve x^4 - 7x^2 + 10 = 0. "\sqrt{2}, \sqrt{5}" alone does not match
show_as = "math"
check = 'return P(1, 0, -given.b, 0, given.c).roots();'
answer = '\frac{n(n + 1)}{2}'                      # 1 + 2 + 3 + ... + n as a formula
show_as = "math"
check = 'return sigma(P("i"), "i", 1, P("n")).factored();'
answer = "f'(x) = 6x - 5"                          # the derivative of f(x) = 3x^2 - 5x + 1
check = '''return Equation("f'(x)", P(given.a, -given.b, 1).derivative());'''
answer = '2x + h - 4'                              # (f(x + h) - f(x))/h for f(x) = x^2 - 4x
show_as = "math"
check = 'var x = P("x"), h = P("h"), f = x.pow(given.two).sub(x.mul(given.b)); return f.at({ x: x.add(h) }).sub(f).div(h);'
```

- **Functions of a letter: sines, logs, powers with the letter in them, roots and |x|.** An answer need not be a polynomial. Each of these takes an expression as well as a number, and what it gives works as a polynomial does (`add`, `sub`, `mul`, `div`, `pow`, `neg`, `at`), alone or as a side of an `Equation`:
  - `sin`, `cos`, `tan`, `sec`, `csc`, `cot`, `asin`, `acos` and `atan`: `sin(P("x").mul(2))` is sin 2x.
  - `ln(x)` is the natural log and `log(x, 2)` the log to the base 2 (`log(x, 10)` prints log x). `exp(x)` is eˣ and `E` is the number e. `pow(2, x)` is 2ˣ: the base, then the power, each a number or an expression.
  - `root(x)` is √x and `root(x, 3)` its cube root. `x.pow(F(3, 2))` is x√x. `abs(x)` is |x|.

  Each comes out simplified. sin²x + cos²x is 1 and tan x · cos x is sin x. `ln(E.pow(2))` is 2 and `ln(8).div(ln(2))` is 3. `pow(2, x).mul(8)` is 2ˣ⁺³. `root(x.pow(3).mul(12))` is 2x√(3x). The log of a product is held as a sum, ln 3 + ln x, and matches either writing. A letter under a root or in a log is taken to be above zero, so `root(x.pow(2))` is x: write `abs(x)` where the problem wants |x|. `.at(...)` gives the exact value where there is one and leaves the rest as it is: `sin(x).at(PI.div(6))` is 1/2, `ln(x).at(E)` is 1 and `ln(x).at(2)` is ln 2. For a decimal, round it: `rounded(ln(x).at(2), 0.01)`.
  - **Derivatives:** `.derivative()` takes the product, quotient and chain rules: `x.pow(3).mul(ln(x)).derivative()` is 3x² ln x + x². With two letters, name the one: `.derivative("x")`.
  - **Antiderivatives and areas:** `.integral()` is every antiderivative, stated with `+ C`, and `.integral(2, 6)` is the exact area between two ends: 3 ln 3 for 3/x. It finds powers and roots of x, 1/x, eˣ and aˣ, the sines and cosines, a function of a line or of a power of x with its derivative beside it (substitution), a polynomial beside eˣ, sin x, cos x or ln x (parts), and one polynomial over another (partial fractions, which gives logs and an arctan). Every result is proved by taking its derivative before it is handed back. Past that it refuses by name, as for sin⁴x or e^(x²), and says to work the area in decimals: `rounded(integral(f, 0, 1), 0.001)`. An area across a place where the function breaks off is refused (1/x from −2 to 6, tan x from 0 to π). An end can be `Infinity`: 1/x² from 1 on is 1, and 1/x from 1 on is refused, since it grows without end.
  - **Where a derivative is zero:** `Equation(f.derivative(), 0).solvedFor("x")` solves it where the letter stands in one place: ln x + 1 gives x = e⁻¹, and eˣ − 2 gives x = ln 2. With eˣ in every term, divide it out and take the roots of the polynomial that is left: for x²eˣ, `f.derivative().div(exp(x)).roots()` is −2 and 0. For sines and cosines, find the angles with `asin.all`, `acos.all` or `atan.all`, and prove each one: `f.derivative().at(PI.div(3))` is 0. The point is `Point(1, f.at(1))`, stated `(1, \frac{1}{e})` or `(1, e^{-1})`. No one call finds every zero of such a function exactly: `zeros(f, low, high)` finds them in decimals, to count them and to round.
  - **Limits:** `limit(f, 0)` is exact here too: sin x / x is 1, (1 − cos x)/x² is 1/2, and `limit(pow(P(1).add(F(1).div(x)), x), Infinity)` is e. A third argument takes one side, `"+"` or `"-"`.
  - **Solving for a letter:** `Equation(left, right).solvedFor("x")` undoes a power, a root, a log, a power with the letter in it and an inverse sine, cosine or tangent. 2ˣ = 11 gives x = log₂ 11, 800(1.05)ᵗ = 1600 gives t = ln 2 / ln 1.05, ln(x + 1) = 2 gives x = e² − 1, and A = πr² gives r = √(A/π). An even power gives the root above zero, as a length is. A letter inside a sine or inside | | has more than one answer and is refused: use `asin.all` for every angle, or solve each case and return the list. A letter that is squared and stands alone as well is refused too. The inverse of a quadratic on its right half comes from the vertex, `var v = f.vertex(); root(x.sub(v.y)).add(v.x)` where the number in front of x² is 1, and `f.at({ x: inverse })` comes back to x.
  - **The sum of a geometric sequence:** `sigma(pow(2, P("k")).mul(3), "k", 0, P("n").sub(1))` is 3 · 2ⁿ − 3. With `Infinity` at the top it is the sum of the whole series, 12 for 6(1/2)ᵏ from k = 0, and it is refused where the terms do not shrink. Other terms with a function in them are added up only between two whole numbers.
  - **An integral or a sum left as it is written:** `Integral(f, "x", 2, 5)` and `Sigma(f, "i", 1, P("n"))` are the answer to "write the integral" and "write it in sigma notation". Each names its letter. A stated one matches when it is the same integral or sum, in any letter, and for a sum with its range moved as well: `\sum_{i=0}^{n-1} (3i + 4)` for the sum of 3i + 1 from 1 to n. Its value does not match it. A sum after a sigma goes in brackets. `.value()` works it out.
  - **Decimals:** `zero`, `zeros`, `minimum`, `maximum`, `derivative(f, at)` and `integral(f, low, high)` take these functions as they take a `P`. Round what they give.

  State the answer simplified, in any usual way: the terms in any order, factored or multiplied out, `\sin 2x` or `\sin(2x)`, `x\sqrt{x}` or `x^{3/2}`, `4(1.5)^x` or `4\left(\frac{3}{2}\right)^x`, `\log_2 11` or `\frac{\ln 11}{\ln 2}`, `3\ln 3` or `\ln 27`, `\ln|x| + C` or `\ln x + C`. An antiderivative matches any other that differs from it by a number: `\sin^2 x + C` for −½ cos 2x + C. These do not match: the question restated (`\csc x\cos x` for cot x, `\frac{\sin x}{\cos x}` for tan x, `\sqrt{12x^3}`, `e^x \cdot e^x`), a decimal for an exact value (`3.46` for log₂ 11), an antiderivative with no `+ C`, logs of numbers left apart (`3\ln 6 - 3\ln 2`), a fraction not in lowest terms, and one piece of a function with bars (`2 - x` for 4 − |x + 2|). Where an identity gives two writings of the same length, both match: 1 − 2 sin²x is also `\cos^2 x - \sin^2 x`, `2\cos^2 x - 1` and `\cos 2x`. A check that gives cos 2x matches `\cos 2x` alone, so build the form the problem asks for. In a stated answer the letter e is the number e.

```
answer = '\cot x'                                  # Simplify csc x cos x. "\frac{\cos x}{\sin x}" does not match
show_as = "math"
check = 'var x = P("x"); return csc(x).mul(cos(x));'
answer = '3x^2\ln x + x^2'                         # the derivative of x^3 ln x. "x^2(3\ln x + 1)" matches too
check = 'var x = P("x"); return x.pow(given.p).mul(ln(x)).derivative();'
answer = 'x\sin x + \cos x + C'                    # the integral of x cos x. With no "+ C" it does not match
check = 'var x = P("x"); return x.mul(cos(x)).integral();'
answer = '3\ln 3'                                  # the area under y = 3/x from 2 to 6. "\ln 27" matches too, "3.296" does not
check = 'return P(given.k).div(P("x")).integral(given.a, given.b);'
answer = 't = \frac{\ln 2}{\ln 1.05}'              # Solve 800(1.05)^t = 1600. "t = \log_{1.05} 2" matches too
check = 'var t = P("t"); return Equation(pow(F(100 + given.rate, 100), t).mul(given.start), given.start * 2).solvedFor("t");'
answer = 'r = \sqrt{\frac{V}{\pi h}}'              # V = πr^2h solved for r
check = 'var r = P("r"), h = P("h"); return Equation(P("V"), r.pow(given.p).mul(h).mul(PI)).solvedFor("r");'
answer = '5x^2\sqrt{2x}'                           # Simplify √(50x^5). "\sqrt{50x^5}" does not match
check = 'return root(P("x").pow(given.p).mul(given.c));'
answer = 'y = -2|x + 3| + 5'                       # y = |x| made twice as steep, turned over, moved 3 left and 5 up
check = 'return Equation(P("y"), abs(P("x").add(given.left)).mul(-given.steep).add(given.up));'
answer = '3 \cdot 2^n - 3'                         # 3 + 6 + 12 + ... to n terms. "3(2^n - 1)" matches too
check = 'return sigma(pow(given.ratio, P("k")).mul(given.first), "k", 0, P("n").sub(1));'
answer = '\int_2^5 x^3\,dx'                        # the limit of a Riemann sum, written as an integral. "\frac{609}{4}" does not match
check = 'return Integral(P("x").pow(given.p), "x", given.start, given.start + given.width);'
```

- **Answers of other kinds:** when the answer is more than one number or one expression, the check builds it as what it is, and the stated answer matches however it is usually written: order where order does not count, spacing, `>=` or `\ge`, a decimal or a fraction inside. State it the way the key should print it. Add `show_as = "math"` only when it is written in LaTeX (`\`, `^` or `_`); there a set's braces are `\{ \}`. A check may return a list of these, stated in any order, and `keep` takes one.

| The answer is | The check returns | Stated as, for example |
|---|---|---|
| a point, a vector | `Point(1, 2)`, `Vector(4, 1)` | `(1/2, 3)`, `(0.5, 3)`, `\left(\frac{1}{2}, 3\right)`; `<6, 4>`, `\langle 6, 4 \rangle` |
| a set | `SetOf([1, 2, 3])` | `{3, 1, 2}`, `\{1, 2, 3\}`, `∅` |
| an inequality, an interval | `P("x").mul(3).sub(4).where(">=", 1)`, `Interval(3, Infinity, "[)")` | `x >= 5/3`, `x \ge \frac{5}{3}`, `[5/3, ∞)`, `x < -2 or x > 2` |
| every solution, with a whole number k | `asin.all(F(1, 2))`, `Every(30, 360, "°")` | `\frac{\pi}{6} + 2\pi k, \frac{5\pi}{6} + 2\pi k`, `x = π/6 + 2πn, x = 5π/6 + 2πn`, `30° + 360°k` |
| an equation | `Equation(left, right)`, `Line(Point(2, 2), Point(6, 0))` | `x + 2y = 6`, `y = -\frac{1}{2}x + 3`, `6 × n = 48` |
| numbers left unworked | `Product(2, Sum(8, 7))`, `Power(10, 3)`, `primes(360)`, `expanded(3425)` | `2 × (8 + 7)`, `10^3`, `2^3 \times 3^2 \times 5`, `3,000 + 400 + 20 + 5` |
| answers in a set order | `Ordered([a, b, c])` | `1/4, 0.3, 2/5` |
| a time of day | `Time("11:35 a.m.").add(95)` | `1:10 p.m.`, `1:10 PM` |
| an amount in units | `Amount(205, "min").as("h", "min")` | `3 h 25 min`, `3 hours 25 minutes`, `3 horas y 25 minutos` |
| a quotient and what is left | `divide(23, 3)` | `7 R 2`, `7 remainder 2` |
| a ratio | `Ratio(12, 20).simplest()` | `3:5`, `3 to 5` |
| things sorted into groups | `Groups({ even: [4, 10], odd: [7, 9] })`, `Groups([[1, 4], [2, 5]])` | `even: 4, 10; odd: 7, 9`; `1, 4; 2, 5` |
| a matrix | `Matrix([[2, 2], [3, 4]]).inverse()` | `\begin{bmatrix} 2 & -1 \\ -\frac{3}{2} & 1 \end{bmatrix}`, `[[2, -1], [-3/2, 1]]` |
| a statement in logic | `Logic("p -> q").contrapositive()` | `\lnot q \to \lnot p`, `~q -> ~p` |
| a number in words, a Roman numeral | `words(325)`, `words(325, "es")`, `ordinal(3)`, `roman(29)` | `three hundred twenty-five`, `trescientos veinticinco`, `third`, `XXIX` |

  What each can do on the way to the answer:
  - `Point`, `Vector`: `.x .y .z`, `.midpoint(q)`, `.distance(q)` (exact, `2\sqrt{13}`), `.slope(q)`, `.add .sub .times(k) .dot(v) .length()`; `area([points in order])`.
  - `SetOf`: `.union .intersect .minus`, `.has(x)`, `.size`, `.subsets()`, `.list()`.
  - `Interval(low, high, ends)` with ends `"()"`, `"[]"`, `"[)"` or `"(]"` and `Infinity` for no end: `.or .and`, `.except(5)`, `.has(x)`, `.of("t")` to name its letter. `poly.where(sign, value)` solves a first- or second-degree inequality, and says `all real numbers` or `no solution`.
  - `Equation`: a side is a number, a letter, `P(...)`, one polynomial over another, an unworked `Sum`/`Product`, or a name such as `"f(x)"`, `"a_n"`, `"f'(x)"`, `"y'"`, `"\\hat{y}"` (stated `\hat{y}` or `ŷ`) or `"dy/dx"` (stated `\frac{dy}{dx}` or `dy/dx`). `P("a_{n-1}")` is a letter with a subscript. It matches any equation that says the same thing, so state the form the problem asks for. `.standard()`, `.solvedFor("y")` for a letter to the first power, with numbers or letters beside it or under a fraction (1/p + 1/q = 1/f solved for q is q = fp/(p − f)), `.solvedFor("y", "f^{-1}(x)")` to write a name on the left in its place (a letter that is squared, under a root, in a log or in a power is solved for as well: see **Functions of a letter** above), `.meets(other)`; `Line(point, point or slope)`.
  - `Sum`, `Product`, `Difference`, `Quotient`, `Power` match by how they are put together, never by their value (`.value()` works it out). `primes(n).repeated()` is 2 × 2 × 3 and `.list()` the factors; `expanded(n).places()` is 3 × 1,000 + 4 × 100.
  - `Time(text)` or `Time(11, 35, "a.m.")`: `.add(95)`, `.add(2, "h")`, `.sub`, `.until(later)` in minutes, `.hour .minute`. A time written with a.m. or p.m. is stated with one.
  - `Amount(5, "ft", 3, "in")`: `.to("in")` is the number, `.as("ft", "in")` the amount in those units, `.add .sub .times .cmp`. Lengths, weights, capacities and times, customary and metric, each within its own kind.
  - `divide(a, b)`: `.quotient`, `.remainder`. `Ratio`: `.simplest()`, `.times(k)`, `.total()`, `.share(40)`.
  - `Matrix`: `.add .sub .mul` (a matrix or a number), `.transpose()`, `.det()`, `.inverse()`, `.entry(row, column)`.
  - `Logic`: `->`, `<->`, `~`, `&`, `|` or the words `not and or`: `.converse() .inverse() .contrapositive() .not()`, `.table()` (the last column, T and F, rows from all true down), `.value({ p: true })`, `.equivalent(other)`, `.always()`.
  - `words` reads back with `number("forty-six")`, and `roman("XXIX")` is 29.

- **Standard methods:** a check calls these and does not carry the method itself.

| For | A check calls |
|---|---|
| a set of data | `Data(list)`: `.mean() .median() .mode() .range() .min() .max() .q1() .q3() .iqr() .five() .outliers() .mad() .sd(kind) .variance(kind)` with kind `"sample"` or `"population"`, `.frequency(x)`, `.count`. Quartiles are the medians of the halves with the middle value left out, or `.q1("inclusive")`. `.line(ys)` is the line of best fit (`.slope .intercept .at(x) .equation()`), `.r(ys)` the correlation |
| counting and chance | `factorial(n)`, `arrange(n, r)`, `choose(n, r)`, exact however large, and with a letter for n; `binomial(n, p)`: `.exactly(k) .atMost(k) .atLeast(k) .between(a, b) .mean() .sd()` |
| areas under a curve | `normal(mean, sd)`, `tDist(df)`, `chiSquare(df)`, `fDist(df1, df2)`: `.below(x) .above(x) .between(a, b) .outside(a, b) .beyond(x)` (both tails), `.cutoff(area below)`. Not exact: round them |
| whole parts | `floor(x)`, `ceil(x)`, `mod(a, b)`, `rounded(x, to, "up")` or `"down"`, `significant(x, figures)`, exact on fractions. `Math.floor`, `Math.ceil` and `Math.round` refuse a worked-out decimal too near the line to call, as `0.7 / 0.1` is |
| equations and regions | `solve(rows)`: each row the numbers in front of the letters, then what they come to. `corners(rows)`: each row `[a, b, "<=", c]` for ax + by ≤ c, giving the corners as points; `greatest(list, by)` and `least(list, by)` pick one |
| zeros, slopes and areas of any curve | `zero(f, low, high)`, `zeros(f, low, high)`, `minimum(f, low, high)` and `maximum` (`.at .value`), `derivative(f, at)`, `integral(f, low, high)`, where `f` is a function, a `P`, or a function of a letter built with `sin`, `ln`, `root` and the rest. Not exact: round them. A `P` has `.derivative()`, `.integral()` and `.integral(a, b)`, `.turningPoints()` and `limit(f, at)`, exact: see **Polynomials** above |
| networks | `Network(["AB 4", "BC 2", "AC 5"])`, each road its two ends and its length: `.tree()` (`.weight .roads`), `.shortest("A", "C")` (`.length .path`), `.colors()`, `.degree("A")`, `.odd()`, `.total()`, `.connected()` |
| schedules, packing | `Schedule(["A 3", "B 2 A", "C 4 A B"])`, each job its name, its time and the jobs before it: `.length() .critical() .start("C") .finish .late .slack`. `packed(sizes, room)` fills bins first-fit, or with `"decreasing"`, `"next"`, `"best"`, `"worst"` |
| votes and seats | `Election(["12 ABC", "8 BCA", "5 CAB"])`: `.plurality() .borda() .runoff() .pairwise() .condorcet()`, `.first("A") .points("A") .prefer("A", "B") .majority()`. `apportion(populations, seats, "hamilton")`, or `"jefferson"`, `"adams"`, `"webster"`, `"huntington-hill"`. `power(weights, quota, "banzhaf")` or `"shapley"` |
| a number inside built text | `show(x, "decimal")`, `tex(x)`, `x.show(form)`, `x.tex()`; `scientific(x)` gives `.mantissa` and `.power` |

  Where two answers are equally right (two shortest trees, a tie for the last seat, a tied vote), the method refuses and says so: change the numbers or ask for what is not in doubt. `sort()` with nothing in its brackets orders numbers as words and is refused: use `Data(list).sorted()` or `sort(function (a, b) { return a - b; })`.

```
answer = '\left(\frac{1}{2}, 3\right)'             # the midpoint of (-3, 4) and (4, 2). "(0.5, 3)" matches too
show_as = "math"
check = 'return Point(given.ax, given.ay).midpoint(Point(given.bx, given.by));'
answer = 'x \ge \frac{5}{3}'                        # Solve 3x - 4 >= 1. "[5/3, ∞)" matches too
show_as = "math"
check = 'return P("x").mul(given.a).sub(given.b).where(">=", given.c);'
answer = "1:10 p.m."                               # starts 11:35 a.m. and lasts 95 minutes
check = 'return Time(given.start).add(given.minutes);'
answer = "64"                                      # the median of times = [9, 72, 105, 64, 8]
check = 'return Data(given.times).median();'
answer = "0.8907"                                  # the area below z = 1.23, to four decimal places
show_as = "decimal"
check = 'return rounded(normal().below(given.z), 0.0001);'
```

- **Powers and logarithms:** `F(2).pow(-3)` is 1/8 and `F(8).pow(F(2, 3))` is 4. `log(8, 2)` is 3, the power of 2 that gives 8: the number first, then its base. Both are exact and never hand back a near decimal: `F(8).pow(F(1, 2))` is 2√2, and where no fraction is the power, the log stays as it is. `log(6, 2)` is log₂ 6, stated `\log_2 6`, `\frac{\ln 6}{\ln 2}` or `1 + \log_2 3`. `ln(x)` is the natural log, and `E` is e. `Math.E` is a decimal near e and `log` refuses it by name: `ln(3)`, not `log(3, Math.E)`.
- **Rounded decimals:** where the answer is a decimal no fraction gives exactly, the problem's text says what to round to, the check works the value with `Math` and rounds it with `rounded(value, to)`, and the problem has `show_as = "decimal"`. `to` is what it rounds to: `0.001` for three decimal places, `100` for the nearest hundred, `F(1, 4)` for the nearest quarter, and nothing for the nearest whole number. A half rounds away from zero. `rounded` takes a fraction, `root(2)` or `PI` as well, and rounds those exactly. It refuses a decimal the computer worked out that lies too near a half to call: work that one with `F`. `significant(value, 3)` rounds to three significant figures the same way, finding the step from the size of the value: `significant(F(1, 13983816), 3)` is 0.0000000715, and a third argument `"up"` or `"down"` says which way.

```
answer = "-5/2"                                    # Solve 4^x = 1/32
check = 'return log(F(1, 32), 4);'
answer = "0.778"                                   # Evaluate log 6. Round to three decimal places
show_as = "decimal"
check = 'return rounded(Math.log10(6), 0.001);'
answer = "4603"                                    # the model h = -8005 ln(P / 101300), at P = 57000, to the nearest meter
check = 'return rounded(-8005 * Math.log(given.pressure / 101300));'
answer = "1.41"                                    # the diagonal of a unit square, to the nearest hundredth
show_as = "decimal"
check = 'return rounded(root(1 + 1), 0.01);'
```

## Rules only you can keep

- **Original problems only:** never copy or lightly reword contest, textbook, or website problems.
- **One clear answer:** rewrite any wording with two valid readings.
- **Hints never give the answer:** Hint 1 points to notice, Hint 2 names a first step, Hint 3 leaves only the last step.
- **Solutions show all work:** only `{}` and each `{kept.name}` is code-checked; verify everything else a step says.
- **No real people:** varied invented names, never a student's name.
- **Authentic world & bilingual parity:** every themed fact must be true; bilingual pairs must ask the exact same problem with the same numbers and units.
- **Check disagreements:** solve a third way before changing an answer or check.

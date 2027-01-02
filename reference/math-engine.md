# Checks in the math engine's language

A pack, a lesson plan or an items file has every answer worked out by the math engine, in Rust. Its checks are written in the small math language this guide teaches: every `check`, `cross_check` and trap. `checker = "dsl"` at the top of the file names that language, and may be left out. JavaScript checks are no longer run, and `checker = "js"` is refused.

Everything else in the file stays as `pack-format.md` says: its fields, givens, pictures, kept values, traps, hints and the rules on numbers.

## What this engine holds to

- **Every value has a kind.** A number, a length, a polynomial, a set of roots and a point are different kinds of value. An operation that makes no sense for the kinds it is handed is refused with a message. Nothing is guessed, and no value is quietly turned into another kind.
- **Numbers are exact.** `0.1 + 0.2` is three tenths and `2 / 3` is two thirds. No decimal is rounded behind your back, so nothing has to be wrapped in `F(...)`. A value that can only be estimated is refused until the check rounds it to a place it names.
- **A unit travels with its number.** Feet times feet is square feet, and an area stated in feet is refused.
- **A function keeps its real domain.** The square root of x² is `|x|`, and it is `x` only where the file says the letter is positive.

## Try a line

`math_engine.mjs` and `check_answers.mjs` are in a skill's `scripts` folder (in the kit's repository, in `src`). Try any line before it goes in a file:

```sh
node math_engine.mjs try 'solve(P(1, -5, 6))'                    # set: 2, 3
node math_engine.mjs try 'given.top / 4' '{"given":{"top":3}}'   # rational: 3/4   (LaTeX: \frac{3}{4})
node math_engine.mjs try 'qty(3, "ft") + qty(2, "sq ft")'        # refused: cannot add incompatible units 'ft' and 'sq ft'
```

It prints the kind of value, the value, and what the check kept. The second argument is JSON with `given`, `figure` or `letters`, as the file would give them.

`try` works one check out. Only a run of the whole file holds it to the stated answer, the file's `unit` and the rules on numbers, so a line that tries well is not yet an item that is confirmed.

## How a check reads

A check is `let` lines, then the answer on the last line. There is no `return`.

```toml
check = '''
let baked = given.rows * given.each   # every muffin on the tray
keep("baked", baked)
baked - given.eaten
'''
```

- **One statement to a line.** A line goes on inside `( )` and `[ ]`, and after a sign that cannot end it, such as `+` or a comma. To break a long formula, end the line with its operator.
- **A name is given once.** `let total = ...` names a value. It cannot be named again, and it cannot take the name of a helper, of `given`, `figure`, `kept` or `answer`, or of `PI`, `E` and `I`.
- **Several names at once.** `let (l, w, h) = figure.edges` names the items of a list.
- **Only `keep(...)` and `extra(...)` stand alone.** Any other line before the last is a `let`.
- **A comment** starts with `#`.
- **A choice** is `if a > b { a } else { b }`. The `else` is always given, and `else if` chains. It is a value, so it can be named: `let each = if given.w < given.limit { given.low } else { given.high }`.
- **Text** is in double or single quotes. `true` and `false` are written so. In text a backslash comes only before another backslash or a quote, so a LaTeX command takes two, `P("\\theta")`, or is the letter itself, `P("θ")`. One backslash before anything else, as in `"\theta"`, is refused with the way to write it.

Signs, from the one that binds loosest: `||`, `&&`, the comparisons `== != < <= > >=`, `+ -`, `* /`, a minus sign or `!` in front, `^`. Multiplying is always written: `2 * (3 + 4)` and `2 * PI`.

```check
2 + 3 * 4                                     # gives 14
(2 + 3) * 4                                   # gives 20
2 ^ 10                                        # gives 1024
-2 ^ 2                                        # gives -4
2 ^ -1                                        # gives 1/2
7 / 2                                         # gives 7/2
0.1 + 0.2                                     # gives 3/10
1e-3                                          # gives 1/1000
mod(17, 5)                                    # gives 2
1 < 2 && 2 < 3                                # gives true
1 / 2 == 0.5                                  # gives true
if mod(7, 2) == 0 { "even" } else { "odd" }   # gives odd
[4, 5, 6][0]                                  # gives 4
len([4, 5, 6])                                # gives 3
2 (3 + 4)                                     # refused: two things stand side by side
1 < 2 < 3                                     # refused: cannot compare bool and rational
"a" + "b"                                     # refused: cannot add text and text
1 / 0                                         # refused: division by zero
```

## The numbers a problem gives

A problem states its numbers in `given`, its text prints them at `{given.name}`, and its checks read `given.name`. A given is already an exact number, however the problem writes it.

| The file gives | The check reads |
| --- | --- |
| `eggs = 9` | 9 |
| `flour = "1 1/2"` | three halves |
| `price = "$0.35"` | 35 hundredths, known to be money |
| `rate = "15%"` | 15 hundredths |
| `times = [9, 72, 105]` | a list: `given.times[0]`, `sum(given.times)`, `len(given.times)` |
| `e = "3(2x - 4) + 5x"` | text, read as an expression with `P(given.e)` |

A picture's values are read the same way, as `figure.edges` or `figure.unit`. A number written out in a check is read with `F`: `F("1 3/4")`. Every number a check writes has to be one the problem states, or 0, 1, 2 or a power of ten. Mark a fact the problem takes as known with `known(60)`, and a given that is there to be left out with `extra(given.blue)` on a line of its own.

## Kinds of value

`try` names the kind in front of the value.

| Kind | What it is | How it is made |
| --- | --- | --- |
| `rational` | an exact whole number, fraction or decimal | `3`, `0.25`, `7 / 2`, `given.n` |
| `radical`, `pi`, `exact` | an exact number that is no fraction | `sqrt(8)`, `2 * PI`, `ln(2)`, `E` |
| `complex` | a complex number | `2 + 3 * I` |
| `quantity` | a number with its unit | `qty(5, "ft")` |
| `poly`, `multi`, `function` | an expression in a letter, in several letters, or with roots, logs and trig in it | `P("x^2 - 4")`, `P("2ab + b^2")`, `sin(P("x"))` |
| `factored`, `structured` | an expression in a form asked for | `.factored()`, `.vertexForm()`, `.integral()` |
| `comparison` | an equation or an inequality | `Equation(left, right)`, `Inequality(left, ">", right)` |
| `interval`, `region` | the numbers an inequality allows | `Interval(1, 5, "[)")`, `p.where(">", 0)` |
| `set`, `list`, `tuple` | values in no order, or in order | `solve(p)`, `[a, b]`, `(a, b)` |
| `point`, `matrix` | a point of the plane, a table of numbers | `Point(3, 4)`, `Matrix([[1, 2], [3, 4]])` |
| `written` | a number in the writing asked for | `Fraction(9, 12)`, `Mixed(2, 6, 10)`, `Ratio(6, 4)`, `divide(17, 5)` |
| `text` | a word the check chose or looked up | `"odd"`, `polygon(5)` |
| `record` | values with names, to pick one from | `record("Rosa", 5, "Theo", 7)`, read by name as `scores.Theo`; `maximum(f, 0, 5)`, read with `.at` and `.value` |
| `bool` | true or false | `given.a > given.b` |

A check's answer is a number, an expression, a point, a set, a list or text. True or false is the answer only where the problem says `varies = true`, or where the answer is the word itself and the problem says `show_as = "text"`. To answer yes or no, choose the word: `if given.a > given.b { "yes" } else { "no" }`.

### Exact numbers

```check
sqrt(8)                         # gives 2√2
sqrt(2) * sqrt(8)               # gives 4
root(27, 3)                     # gives 3
root(-8, 3)                     # gives -2
8 ^ (1 / 3)                     # gives 2
2 * PI                          # gives 2π
log(8, 2)                       # gives 3
ln(E ^ 2)                       # gives 2
sin(30)                         # gives 1/2
cos(45)                         # gives (1/2)√2
in_degrees(asin(1 / 2))         # gives 30
round(PI ^ 2, 2)                # gives 987/100
rounded(PI * 4 ^ 2, 0.01)       # gives 5027/100
floor(7 / 2)                    # gives 3
sqrt(-4)                        # refused: The square root of -4 is not a real number. Complex.root(-4)
tan(90)                         # refused: tan(90°) is undefined
sin(1)                          # refused: exact trig needs a multiple of 3/4°
rounded(sin(1), 0.001)          # gives 17/1000
```

A plain number handed to `sin`, `cos` or `tan` is in degrees, and a multiple of `PI` is in radians. Symbolic trig (`sin(P("x"))`) uses radians. A rounded value is still an exact number: 50.27 is 5027 hundredths, and the key prints it as a decimal.

### Units

```check
qty(5, "ft") * qty(3, "ft")                 # gives 15 sq ft
qty(5, "ft") * qty(3, "ft") * qty(2, "ft")  # gives 30 cu ft
qty(5, "ft") + qty(6, "in")                 # gives 11/2 ft
unit(qty(3, "ft"), "in")                    # gives 36 in
qty(150, "mi") / qty(3, "h")                # gives 50 mi/hr
qty(90, "min") / qty(1, "h")                # gives 3/2
qty(12, "sq ft") / qty(4, "ft")             # gives 3 ft
qty(3, "ft") == qty(36, "in")               # gives true
Amount(135, "min").to("h")                  # gives 9/4
qty(2, "kg") + qty(3, "m")                  # refused: cannot add incompatible units
qty(3, "apples")                            # refused: unknown unit
PI * qty(4, "cm")                           # refused: cannot multiply pi_expr and quantity
qty(rounded(PI * 7, 0.1), "cm")             # gives 22 cm
```

- A check that gives a quantity is held to the file's `unit`: 15 sq ft is refused beside `unit = { en = "ft" }`, and a check that gives 3 ft confirms 36 beside `unit = { en = "in" }`.
- A check that gives a plain number is not held to it: the file's `unit` is then only printed beside the answer. Where the unit is part of what could go wrong, carry it with `qty`.
- A thing counted (muffins, goals) is no unit. Work with the plain numbers.
- A unit does not go with π or a root. Where the answer is rounded, round first and then give the unit: `qty(rounded(PI * given.d, 0.1), "cm")`. Where it is exact, work with the plain numbers and give the unit in the file's `unit`: `PI * given.r ^ 2`.
- Money is a plain number of dollars. A given written `"$4.50"` is read as 4.5, and a price for each pound is `given.cost / given.lb`, stated `"$1.50"`.

### Expressions, equations and functions

A letter is made with `P`. `P(given.e)` reads an expression as the problem prints it, `P("x")` is the letter itself, and `P(1, 5, 6)` is x² + 5x + 6 from its coefficients. A letter is one character: `P("ab")` is a times b, so an unknown is named `b` and not `bananas`. The signs work on expressions, and so do the methods `pack-format.md` names (`.add`, `.mul`, `.pow`, `.at`, `.factored()` and the rest).

```check
P("3(2x - 4) + 5x")                                    # gives 11x - 12
P("x + 3") * P("x - 2")                                # gives x^2 + x - 6
P(1, 5, 6).factored()                                  # gives (x + 3)(x + 2)
P("3ax + 6ay - 2bx - 4by").factored()                  # gives (3a - 2b)(x + 2y)
P("2x + 1").at(3)                                      # gives 7
solve(P(1, -5, 6))                                     # gives 2, 3
solve(P(1, 0, 1))                                      # gives ∅
P(1, 0, -2).roots()                                    # gives -√2, √2
P(1, 2, -3).vertex()                                   # gives (-1, -4)
Equation(P("2x + 3"), 11).solvedFor("x")               # gives x = 4
Equation(P("2x + 3"), 11).solvedFor("x").right         # gives 4
solve(P("2x + 3") - 11)                                # gives 4
solve(P("x^2 - 4x - 1"))                               # gives 2 - √5, 2 + √5
Equation("a_n", nthTerm([5, 8, 11]))                   # gives a_n = 3n + 2
Equation(Product(7, "n"), 56)                          # gives 7n = 56
P("2x - 6").where(">", 0)                              # gives (3, ∞)
solve_linear(Matrix([[1, 1], [1, -1]]), [10, 2])       # gives 6, 4
slope(Point(0, 1), Point(2, 5))                        # gives 2
dist(Point(0, 0), Point(1, 1))                         # gives √2
P("x^3").derivative()                                  # gives 3x^2
P("3x^2").integral()                                   # gives x^3 + C
P("3x^2").integral(0, 2)                               # gives 8
limit((P("x") ^ 2 - 4) / (P("x") - 2), 2)              # gives 4
limit(1 / P("x"), 0)                                   # gives does not exist
sqrt(P("x") ^ 2)                                       # gives |x|
E ^ P("2x")                                            # gives e^{2x}
exp(P("2x")).derivative()                              # gives 2e^{2x}
nthTerm([3, 7, 11, 15])                                # gives 4n - 1
sigma(P("k") ^ 2, "k", 1, 4)                           # gives 30
sigma(P("k"), "kk", 1, 4)                              # refused: Name a single variable
maximum(P("-x^2 + 4x"), 0, 5).value                    # gives 4
maximum(P("-x^2 + 4x"), 0, 5)                          # refused: Select a field from this result
x + 1                                                  # refused: unknown identifier 'x'
```

Where the question says a letter is above zero, the file says so too, on the problem or at the top: `letters = { x = "positive" }`. The root of x² is then `x`.

An equation is one kind of value and its solution another. `solvedFor("x")` gives the equation `x = 4`, which confirms an answer stated `x = 4`. Where the answer is the number 4, take it with `.right` or with `solve`. A system's answer is a point: name the two values with `let (x, y) = solve_linear(...)` and give `Point(x, y)`. An answer with a name in front, `a_n = 3n + 2` or `f'(x) = 3x^2`, is an `Equation` with that name as its left side.

### Data, counting and chance

```check
Data([3, 5, 5, 9]).mean()                   # gives 11/2
Data([3, 5, 5, 9]).median()                 # gives 5
Data([3, 5, 5, 9]).five()                   # gives 3, 4, 5, 7, 9
sum(range(1, 11))                           # gives 55
range(8, 41, 8)                             # gives 8, 16, 24, 32, 40
len(range(8, 41, 8))                        # gives 5
gcd(12, 18)                                 # gives 6
lcm(30, 35)                                 # gives 210
choose(5, 2)                                # gives 10
choose(5, 2) / choose(10, 2)                # gives 2/9
binomial(4, 1 / 2).exactly(2)               # gives 3/8
greatest(record("Rosa", 5, "Theo", 7))      # gives Theo
normal().below(1.96)                        # refused: An estimate needs explicit rounding
```

### Lists and words

A check reads a picture's rows, a table or a list of names as a child would: it takes a step to each item, keeps the ones that fit, and finds a place. `map(list, "n", step)` and `filter(list, "n", test)` name each item with the letter in quotes, for the step or the test that follows. Places count from 0, as `list[0]` reads them.

```check
map([1, 2, 3], "n", n * n)                            # gives 1, 4, 9
filter(range(1, 21), "n", mod(n, 6) == 0)             # gives 6, 12, 18
sum(map([[2, 5], [3, 4]], "row", row[0] * row[1]))    # gives 22
sort([root(10), F(22, 7), PI])                        # gives π, 22/7, √10
positionOf(["red", "blue", "green"], "blue")          # gives 1
positionOfLargest([4, 9, 2])                          # gives 1
positionOfSmallest([4, 9, 2])                         # gives 2
positionOf([4, 9, 2], 5)                              # refused: positionOf finds 5 nowhere in the list
slice([4, 9, 2, 7], 1, 3)                             # gives 9, 2
slice([4, 9, 2, 7], -1)                               # gives 7
flat([[1, 2], [3]])                                   # gives 1, 2, 3
contains([4, 9, 2], 9)                                # gives true
contains(["3", "4"], 3)                               # gives false
contains("sunflower", "flower")                       # gives true
startsWith("sunflower", "sun")                        # gives true
endsWith("sunflower", "flower")                       # gives true
lastWord("the tall red barn")                         # gives barn
split("3, 4, 5", ", ")                                # gives 3, 4, 5
join([3, 4, 5], " + ")                                # gives 3 + 4 + 5
gcd(12, 18, 30)                                       # gives 6
lcm(4, 6, 10)                                         # gives 60
record("Rosa", 5, "Theo", 7)["Theo"]                  # gives 7
Network(SetOf(["AB 4", "BC 2"])).total()              # gives 6
len(Schedule(["A 3", "B 2", "C 4 A B"]).paths())      # gives 2
```

A network's roads have no order of their own, so a set of them is a network too, and every set of roads can be tried: `SetOf(roads).subsets()`. A schedule lists every chain of jobs from a job with none before it to one with none after it, `Schedule(jobs).paths()`, as a class lists them to find the longest.

A word is never a number: `"3"` on a list of names is not 3, so a blank in a picture, `""`, is found with `positionOf`, and the numbers on each side of it with `slice`. To pick the item with the largest of something, find its place with `positionOfLargest(map(...))` and read the item there: `fractions[positionOfLargest(map(fractions, "f", f.bottom))]`.

Where the problem gives its answer in each language, `answer = { en = "...", es = "..." }`, the check is run once for each, and `language` names the one it is run in: `if language == "es" { "pares" } else { "pairs" }`. A check run for one answer has no `language`.

### A number in the writing asked for

A number says nothing of how it is written. Where the writing is the answer, the check builds it.

```check
Fraction(3, 4).over(12)          # gives 9/12
Fraction(7, 4).mixed()           # gives 1 3/4
Fraction(6, 8).simplest()        # gives 3/4
Mixed(2, 6, 10)                  # gives 2 6/10
Mixed(2, 6, 10).improper()       # gives 26/10
Fraction(7, 100).decimal()       # gives 7/100
Fraction(2, 4).equivalent(Fraction(3, 6))   # gives true
Fraction(1, 3).decimal()         # refused: no factor but 2 and 5 has a decimal that ends
Fraction(4, 3).words()           # gives four-thirds
Fraction(4, 3).words("numeral")  # gives 4 thirds
Fraction("four-thirds")          # gives 4/3
Fraction("4 eighths")            # gives 4/8
Ratio(6, 4).simplest()           # gives 3:2
divide(17, 5)                    # gives 3 R 2
expanded(325)                    # gives 300 + 20 + 5
```

Each rewriting of a fraction passes the proved check of what it writes, and the check names it: `.over` and `.simplest` the equivalence check (`check_equiv`), `.mixed` and `.improper` the mixed-number check (`check_mixed_number`), and `.decimal` the decimal check (`check_decimal_rep`). `.equivalent` says whether two fractions name the same amount, held to the equivalence check, for a problem that asks a student to identify equivalent fractions rather than make one. A rewriting that leaves the writing as it was names no check either: writing a fraction down, as `Fraction(7, 10)`, writing 7/100 over 100 (`Fraction("0.07")` already reads as 7/100), putting 3/4 in lowest terms or writing it as a mixed number. `.decimal` gives the number itself, 7/100 above, so the problem shows it with `show_as = "decimal"`, which prints 0.07.

A fraction in words is written as Florida writes it: `.words()` gives word form, four-thirds, with a hyphen, and `.words("numeral")` numeral-word form, 4 thirds, with a space. The part is singular for a top of 1 (one-half), and the plural of half is halves; fourths is the word, not quarters. `Fraction` reads either form back, keeping the top and bottom as written, so four-eighths is 4/8. Both pass the proved word-form check (`check_fraction_words`), which holds the text byte by byte to the count, the hyphen or space, and the name of the parts. They take a top from 1 to 20 and a bottom from 2 to 12, Florida's denominators and more, and refuse any other: a word form like "four thirds" or "one-halves" is refused, not corrected. A problem that asks for words states the answer as the check gives it, with `show_as = "text"`. The page's JavaScript engine writes and reads neither: the check runs when the page is built, and the answer box compares what a student types with the key's words, as it does any text answer, ignoring capitals and extra spaces, so nine eighths without its hyphen is not yet right.

### Every helper

The helpers have the names and take the arguments that `pack-format.md` gives, in "Math and checks" and in the list under "Checks in the DSL". When unsure of one, try it.

## How the answer is stated

The file states the answer in `answer`, and the check has to come to it.

- **A number** is stated in the form the key should print: `"0.75"`, `"3/4"`, `"1 3/4"`, `"75%"`, `"$3.60"`. A fraction is stated in lowest terms. A percent and money are stated with their sign, and their check gives a percent as a fraction of the whole (`given.part / given.whole`) and money in dollars.
- **An expression, an equation or an inequality** is stated in LaTeX with `show_as = "math"`, finished as a book writes it: `11x - 12`, `x = 4`, `x > 3`, `3x^2\sin x + x^3\cos x`.
- **Roots** are stated as a list, `"2, 3"`, and no roots as `"∅"`. Roots that are no fractions are stated in LaTeX with `show_as = "math"`, as `2 \pm \sqrt{5}` or `2 - \sqrt{5}, 2 + \sqrt{5}`, with no `x =` in front.
- **A point** is stated `"(6, 4)"`.
- **Text** is stated as the check gives it: `"odd"`.

Where a check comes to another answer than the file states, solve the problem a third way to find which is wrong. Never change an answer only to match a check.

## Worked items

Save any of the three blocks as `items.toml` and run `node check_answers.mjs --items items.toml`. A pack's problems are written the same way under `[[problem]]`. An items file holds up to 12 items, so a longer set goes in several files.

```toml
checker = "dsl"

[[item]]
id = "muffins"
text = "A tray holds {given.rows} rows of {given.each} muffins. {given.eaten} are eaten. How many are left?"
given = { rows = 4, each = 6, eaten = 5 }
answer = "19"
check = '''
let baked = given.rows * given.each   # every muffin on the tray
keep("baked", baked)
baked - given.eaten
'''
cross_check = "sum([given.each, given.each, given.each, given.each]) - given.eaten"
trap = "given.rows + given.each - given.eaten"

[[item]]
id = "flour"
text = "A recipe takes {given.flour} cups of flour and {given.oats} cups of oats. How many cups is that?"
given = { flour = "1 1/2", oats = "2 3/4" }
answer = "4 1/4"
unit = { en = "cups" }
check = "given.flour + given.oats"

[[item]]
id = "tip"
text = "A meal costs {given.bill}. What is a {given.rate} tip?"
given = { bill = "$24.00", rate = "15%" }
answer = "$3.60"
check = "given.bill * given.rate"

[[item]]
id = "walkers"
text = "{given.part} of the {given.whole} students walk to school. What percent walk?"
given = { part = 12, whole = 48 }
answer = "25%"
check = "given.part / given.whole"

[[item]]
id = "rug"
text = "A rug is {given.l} ft long and {given.w} ft wide. What is its area?"
given = { l = 5, w = 3 }
answer = "15"
unit = { en = "sq ft" }
check = 'qty(given.l, "ft") * qty(given.w, "ft")'

[[item]]
id = "shelf"
text = "A shelf is {given.l} ft long. How long is it in inches?"
given = { l = "2 1/2" }
answer = "30"
unit = { en = "in" }
check = 'unit(qty(given.l, "ft"), "in")'

[[item]]
id = "train"
text = "A train goes {given.d} miles in {given.t} hours. What is its speed?"
given = { d = 150, t = 3 }
answer = "50"
unit = { en = "miles per hour" }
check = 'qty(given.d, "mi") / qty(given.t, "h")'

[[item]]
id = "circle"
text = 'A circle has radius {given.r} cm. What is its area, in terms of \(\pi\)?'
given = { r = 4 }
answer = '16\pi'
show_as = "math"
unit = { en = "sq cm" }
check = "PI * given.r ^ 2"

[[item]]
id = "parity"
text = "Is {given.n} even or odd?"
given = { n = 7 }
answer = "odd"
check = 'if mod(given.n, 2) == 0 { "even" } else { "odd" }'
```

```toml
checker = "dsl"

[[item]]
id = "simplify"
text = 'Simplify \({given.e}\).'
given = { e = "3(2x - 4) + 5x" }
answer = "11x - 12"
show_as = "math"
check = "P(given.e)"

[[item]]
id = "linear"
text = 'Solve \({given.left} = {given.right}\).'
given = { left = "2x + 3", right = 11 }
answer = "x = 4"
show_as = "math"
check = 'Equation(P(given.left), given.right).solvedFor("x")'

[[item]]
id = "quadratic"
text = 'Solve \(x^2 - {given.s}x + {given.p} = 0\).'
given = { s = 5, p = 6 }
answer = "2, 3"
check = "solve(P(1, -given.s, given.p))"
trap = "set(given.s, given.p)"

[[item]]
id = "inequality"
text = 'Solve \({given.e} > 0\).'
given = { e = "2x - 6" }
answer = "x > 3"
show_as = "math"
check = 'P(given.e).where(">", 0)'

[[item]]
id = "derivative"
text = 'Differentiate \(x^{given.n} \sin x\).'
given = { n = 3 }
answer = '3x^2\sin x + x^3\cos x'
show_as = "math"
check = '''
let x = P("x")
(x ^ given.n * sin(x)).derivative()
'''

[[item]]
id = "median"
text = "The times were {given.times} seconds. What is the median?"
given = { times = [9, 72, 105, 40] }
answer = "56"
check = "Data(given.times).median()"
cross_check = "median(given.times)"

[[item]]
id = "committee"
text = "How many ways can {given.k} of {given.n} students be chosen?"
given = { n = 5, k = 2 }
answer = "10"
check = "choose(given.n, given.k)"

[[item]]
id = "sine"
text = 'What is \(\sin {given.a}^\circ\)?'
given = { a = 30 }
answer = "1/2"
check = "sin(given.a)"

[[item]]
id = "root"
text = 'Simplify \(\sqrt{x^{given.n}}\) for \(x > 0\).'
given = { n = 2 }
answer = "x"
show_as = "math"
letters = { x = "positive" }
check = 'root(P("x") ^ given.n)'

[[item]]
id = "between"
text = "Name a fraction between {given.a} and {given.b}."
given = { a = "1/3", b = "1/2" }
answer = "2/5"
wrong = ["1/2", "1/4"]
varies = true
check = "answer > given.a && answer < given.b"
```

The third block is answers that take more care: a point, an answer with a name in front, roots that are no fractions, a number taken out of an equation, money for each pound, a rounded length with its unit, a fact taken as known, a count that JavaScript would loop for, a choice that is named, and a power of e.

```toml
checker = "dsl"

[[item]]
id = "system"
text = 'Solve the system \(x + y = {given.s}\) and \(x - y = {given.d}\). Give the point \((x, y)\).'
given = { s = 10, d = 2 }
answer = "(6, 4)"
show_as = "math"
check = '''
let (x, y) = solve_linear(Matrix([[1, 1], [1, -1]]), [given.s, given.d])
Point(x, y)
'''
cross_check = "Point((given.s + given.d) / 2, (given.s - given.d) / 2)"

[[item]]
id = "rule"
text = 'A sequence starts {given.terms}. Write a rule for \(a_n\).'
given = { terms = [5, 8, 11] }
answer = "a_n = 3n + 2"
show_as = "math"
check = 'Equation("a_n", nthTerm(given.terms))'

[[item]]
id = "surds"
text = 'Solve \({given.e} = 0\).'
given = { e = "x^2 - 4x - 1" }
answer = '2 \pm \sqrt{5}'
show_as = "math"
check = "solve(P(given.e))"

[[item]]
id = "unknown"
text = 'What number is \(x\), if \({given.left} = {given.right}\)?'
given = { left = "2x + 3", right = 11 }
answer = "4"
check = "solve(P(given.left) - given.right)"
cross_check = 'Equation(P(given.left), given.right).solvedFor("x").right'

[[item]]
id = "apples"
text = "{given.lb} pounds of apples cost {given.cost}. What does one pound cost?"
given = { cost = "$4.50", lb = 3 }
answer = "$1.50"
check = "given.cost / given.lb"

[[item]]
id = "wheel"
text = "A wheel is {given.d} cm across. How far is it round the wheel, to the nearest tenth?"
given = { d = 7 }
answer = "22.0"
unit = { en = "cm" }
check = 'qty(rounded(PI * given.d, 0.1), "cm")'

[[item]]
id = "third-angle"
text = "Two angles of a triangle are {given.a}° and {given.b}°. What is the third?"
given = { a = 50, b = 60 }
answer = "70°"
check = 'known(180, "degrees in a triangle") - given.a - given.b'
trap = "given.a + given.b"

[[item]]
id = "multiples"
text = "How many multiples of {given.step} are there from {given.step} to {given.last}?"
given = { step = 8, last = 40 }
answer = "5"
check = "len(range(given.step, given.last + 1, given.step))"
cross_check = "floor(given.last / given.step)"

[[item]]
id = "parcels"
text = "A parcel under {given.limit} kg costs {given.low} to send, and a heavier one costs {given.high}. What do {given.n} parcels of {given.w} kg each cost?"
given = { limit = 2, low = "$4.50", high = "$7.00", n = 3, w = 5 }
answer = "$21.00"
check = '''
let each = if given.w < given.limit { given.low } else { given.high }
each * given.n
'''

[[item]]
id = "growth"
text = 'Differentiate \(e^{{given.e}}\).'
given = { e = "2x" }
answer = '2e^{2x}'
show_as = "math"
check = "(E ^ P(given.e)).derivative()"
```

## Verified one-variable lessons

For an equation or inequality in one letter, from any framework's standards (Florida MA.7.AR.2 and MA.8.AR.2, California 7.EE.4 and 8.EE.7), keep the teacher's original statement. Use one letter, exact fractions or decimals, parentheses and one comparison. Write multiplication with `*` or use a classroom form like `3x`. Put a fractional divisor in parentheses. The four inequalities accept either the ASCII or the mathematical signs.

```check
isolate("3x+2=5")                  # gives x = 1
isolate("7/2=(-3/4)*(t-2/3)")      # gives t = -4
isolate("5/6<=-2/3*x")             # gives x ≤ -5/4
isolate("14>15-y")                 # gives y > 1
isolate("3x+2=5").right            # gives 1
isolate("3x+2=5x+6")               # gives x = -2
isolate("2(x+1)=2x+3")             # gives ∅
power_roots("x^2=225")             # gives -15, 15
power_roots("-16=t^3")             # gives -2∛2
isolate("0x+5=4")                  # gives ∅
isolate("x/0<3")                   # refused: division by zero
```

`isolate` returns a comparison for a point or ray and a region for all or no solutions. Use `.right` only for the number in an isolated comparison. The function also collects repeated terms and balances linear equations with the unknown on both sides. An already isolated input like `x=1` cannot stand in for the assigned problem.

To teach a checked problem, give the original statement to `math`. The math engine generates the prompt, answer, check, three hints, worked steps, response form and any requested number line. This replaces writing those fields by hand. Use a top-level `[[problem]]` in a pack or a standalone item as below.

```toml
checker = "dsl"

[[item]]
id = "balance"
math = { operation = "isolate", statement = "3x+2=5" }

[[item]]
id = "ray"
math = { operation = "isolate", statement = "5/6<=-2/3*x", prompt = "words", graph = true }

[[item]]
id = "tickets"
math = { operation = "isolate", statement = "24=3(t+2)", prompt = "tickets" }

[[item]]
id = "forecast"
math = { operation = "isolate", statement = "3/2*(u-1/2)=-3", prompt = "temperature" }
```

Run the following in the skill's `scripts` directory. The last command checks a certificate against the original supplied separately. Keep that original under the caller's control when verifying a model's work.

```sh
node math_engine.mjs teach '3x+2=5'
node math_engine.mjs teach '14>15-x' '{"lang":"es","prompt":"words","graph":true}'
node math_engine.mjs teach '1/2>=-2/3(x-1)' '{"graph":true}'
node math_engine.mjs teach 'x^2=12'
node math_engine.mjs linear '3x+2=5' | node math_engine.mjs verify-linear '3x+2=5'
node math_engine.mjs roots 'x^2=12' | node math_engine.mjs verify-roots 'x^2=12'
```

In Node, `await loadMathEngineWasm()` provides `solveLinear(statement)`, `verifyLinear(statement, derivation)` and `linearLesson(statement, options)` for linear work. Use `powerLesson(statement, options)` for squares and cubes. Check `ok` before using the result. A model may propose an array of `steps` in the options. Rust checks each operand and resulting line, including any reversal of order. An isolated solution finishes with the unknown alone on the left. If the variable cancels in a lesson with the unknown on both sides, finish with a numerical equality. The student may write it on either side. Read the generated steps and hints when teaching. Check any additional mathematical claims separately. A verified calculation by itself cannot establish that an arbitrary story was translated faithfully.

A lesson is made for the math the engine can show, whatever it is for: one operation to undo, as in `x + 2 = 5`, two, or the unknown on both sides or repeated, which takes `prompt = "symbols"`. Nothing in a lesson names a standard, and a `benchmark` among the options is read by no one. Add `graph = true` to an inequality for its ray, as Florida's MA.8.AR.2.2 asks; without it the inequality is still solved. A certificate holds the statement, its letter, the steps, the answer, the ray and the outcome. One an older kit wrote with a `benchmark` in it is checked without that code. A proposed JSON step looks like `{"rule":"subtract_term","operand":"5","after":["-2x+2","=","6"]}`. Each `after` has three strings. Use `"operand": null` for `simplify` and `swap` in a full certificate. Keep the original statement under the caller's control.

For `math = { operation = "power_roots", statement = "x^2=12" }`, the engine supplies all real roots, a sign argument and substitutions. Give a whole-number target for a square or an integer for a cube. The absolute value must fit 32 unsigned bits. Accept exact radicals and both signs when needed. Leave the prompt, graph and step fields out of this operation.

## From a JavaScript check

Take away `return`, each `;` and `var`. Name each value with `let`, once. Take every number out of `F(...)` unless it is written out in quotes. Then change what is left by this table. Both columns give the same value.

| JavaScript | Math language |
| --- | --- |
| `F(3, 4).add(F(1, 6))` | `3 / 4 + 1 / 6` |
| `F(3, 4).div(F(1, 2)).mul(5)` | `3 / 4 / (1 / 2) * 5` |
| `F(2, 3).pow(3)` | `(2 / 3) ^ 3` |
| `F("1 3/4")` | `F("1 3/4")` |
| `Math.pow(2, 10)` | `2 ^ 10` |
| `17 % 5` | `mod(17, 5)` |
| `3 > 5 ? "first" : "second"` | `if 3 > 5 { "first" } else { "second" }` |
| `Math.floor(17 / 5)` | `floor(17 / 5)` |
| `Math.abs(3 - 5)` | `abs(3 - 5)` |
| `Math.max(3, 5)` | `max(3, 5)` |
| `Math.sqrt(49)` | `sqrt(49)` |
| `[9, 72, 105].length` | `len([9, 72, 105])` |
| `rounded(Math.PI * 4 * 4, 0.01)` | `rounded(PI * 4 ^ 2, 0.01)` |
| `greatest({ Rosa: 5, Theo: 7 })` | `greatest(record("Rosa", 5, "Theo", 7))` |
| `P("x").pow(2).sub(4).div(P("x").sub(2)).at(5)` | `((P("x") ^ 2 - 4) / (P("x") - 2)).at(5)` |
| `P(1, 5, 6).factored()` | `P(1, 5, 6).factored()` |
| `var t = 0; for (var k = 1; k <= 10; k++) { t += k; } return t;` | `sum(range(1, 11))` |
| `var both = 30; while (both % 35) { both += 30; } return both;` | `lcm(30, 35)` |
| `var n = 0; for (var k = 8; k <= 40; k += 8) { n++; } return n;` | `len(range(8, 41, 8))` |
| `return range(1, 41).filter(function (n) { return n % 8 === 0; }).length;` | `len(range(8, 41, 8))` |
| `var t = F(0); for (var w = 1; w <= 9; w++) { t = t.add(F(4, 6)); } return t;` | `sigma(4 / 6, "w", 1, 9)` |
| `var b = 1; while (b * 20 !== 8 * 5) { b++; } return b;` | `solve(P("b") * 20 - 8 * 5)` |

A loop becomes the helper that says what it was for. One that adds up is `sum` or `sigma`, one that counts is `len` of a `range` with its step, and one that searches for the number that fits is `solve`. `solve` gives a set, which can be the answer but takes no arithmetic: to work on with the number, write the equation and solve it for its letter, `Equation(P("b") * 20, 8 * 5).solvedFor("b").right / 2`. A formula may stand in for a loop in `check`, but `cross_check` still has to reach the answer another way, and a moved file keeps the two ways it had.

Some of JavaScript's writing is read here as it stands: `F(3, 4).add(F(1, 6))` and the other methods on a number, a `;` at the end of a line, a `//` comment and `list.length`. A check moved with these left in still runs. Write them the plain way where you touch the line.

Four things change in more than writing:

- **An angle.** `sin(30)` is the sine of 30 degrees here. A JavaScript check writes `sin(degrees(30))`, which reads the same in both.
- **A root.** `sqrt(8)` is the exact `2√2`, where `Math.sqrt(8)` was a decimal to round.
- **Prime factors.** `primes(20)` is the list 2, 2, 5. For 2² × 5 as a book writes it, use `primePowers(20)`.
- **A check that tests an answer.** With `varies = true` it reads the answer as `answer`, and `fits(value)` says whether the answer is that value in any writing.

To move a whole file, copy it first. Take out `checker = "js"`, change the checks, and leave every `answer`, every `given` and every word of the problems as it was. Run `check_answers.mjs` on it. Every answer has to be confirmed, and where the file's old key is kept, the run has to print what it printed, problem for problem, with the same `the gap gives`, the same `keeps` and the same `takes as known`. A line that differs is a finding to report: the two engines are meant to print one key.

## What a message means

| The message says | What to do |
| --- | --- |
| `this reads as JavaScript` | The check still has a `return`, a `var`, a loop, `%`, `?` or `===`. The message names what this language writes in place of each. |
| `Math is JavaScript's` | Write the helper with no `Math.` in front, and a power with `^`. |
| `two things stand side by side` | Write `*` to multiply, and put each statement on its own line. |
| `works something out and does nothing with it` | A formula was broken before its operator. End the line with the operator, or name the value with `let`. |
| `unknown identifier 'x'` | A letter is `P("x")`. A value has to be named with `let` on a line above, and a given is `given.name`. |
| `unknown function` | The language has no helper of that name. Names keep their capitals: `Data`, `Point`, `nthTerm`. |
| `a second value. Give each value its own name` | A name is given once. Give the new value a name of its own. |
| `has nothing in front of it` | A formula was broken before its operator. End the line above with the `+`, and start the next with the value. |
| `stands where a value is expected` | A value is missing before a bracket or a comma, as in `2 * (3 + )`. |
| `expected Else` | An `if` always has its `else`. |
| `cannot add incompatible units` | The two amounts measure different things. Look at which lengths were multiplied. |
| `sq ft and ft measure different things` | The check gives an area and the file's `unit` is a length, or the other way round. One of them is wrong. |
| `Select a field from this result` | The helper gives several named results. Pick one: `.at`, `.value`. |
| `Name a single variable` | The letter a helper counts with is one character: `sigma(term, "k", 1, 4)`. |
| `Solve for a single letter` | A letter is one character, and `P("ab")` is a times b. Name the unknown with one letter. |
| `cannot multiply pi_expr and quantity` | A unit does not go with π or a root. Round first, `qty(rounded(PI * given.d, 0.1), "cm")`, or work with the plain numbers. |
| `An estimate needs explicit rounding` | Round it to the place the problem asks for: `rounded(value, 0.01)`. |
| `check gives true or false` | True or false is an answer only where answers vary. Where the problem asks whether something holds, choose the word with `if ... { "yes" } else { "no" }`; where the answer is the word itself, add `show_as = "text"`. |
| `only writes the answer down` | The check has to work the answer out from the problem's numbers. |
| `uses 7, which the problem does not state` | Read the number from `given`, work it out, or mark a known fact with `known(7)`. |
| `gives each, and no check reads it` | Read `given.each` in the check, or the picture's label that prints it, or say it is left out with `extra(given.each)`. |
| `which is not in lowest terms` | State the fraction in lowest terms, or build the writing with `Fraction(...)`. |
| `states 26 but check gives 24` | One of the two is wrong. Solve it a third way before changing either. |
| `states 4 but check gives x = 4` | The check gives an equation and the file states a number. State `x = 4` with `show_as = "math"`, or take the number with `.right` or `solve`. |

## What the language lacks

- A loop, a function of your own, and a value that changes. Use `map`, `filter`, `range`, `sum`, `sigma`, `gcd`, `lcm`, `Data` and the other helpers.
- Math put together as text. Build the value instead, an `Equation` or a `Fraction`, and let the key write it. `join` sets words and numbers in a row, as a list is read.
- A unit beside π or a root.
- Dates, random numbers and anything else of JavaScript's own.

Where a check needs one of these and no helper does the work, the problem cannot be checked as it stands: write it another way, with numbers a helper can work out, or leave it out.

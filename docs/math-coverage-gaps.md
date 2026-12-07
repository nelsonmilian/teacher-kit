# What Teacher Kit's math does not cover

An audit made on 2026-12-05 of the answer checker, the pictures and the pages, against the working tree of that day. That tree had uncommitted work in it: given numbers, kept values, exact answers with a letter, a root or π, and `log`, `rounded` and `pow`.

The audit found **263 gaps**. 140 were confirmed as first described. 123 hold in a narrower form than first claimed, and the detail of each says which part holds. 75 would come up on most worksheets of their topic.

**Since the audit.** The twelve faults under "Faults to fix whatever else is decided" were fixed the same day. Their rows in the list are marked Fixed, and the detail of each says what the kit does now. The counts on this page are the audit's and still include them.

Parts 3 and 5 were then closed: answers with a structure, and standard methods. A check now builds a point, a set, an inequality, an equation, a time, a matrix and the rest as what it is, and the stated answer matches however it is usually written. The methods of part 5 are helpers a check calls. Their rows are marked Fixed, with what is left where something is, and three gaps elsewhere that the same work closed are marked too (G174, G223, and in part G177). What is left of parts 3 and 5:

- A word answer in a pack of two languages, such as a number in words. `words(325)` and `words(325, "es")` each give the words, and a problem still states one answer for both languages. That is part 6 (G40).
- A formula with a letter in a power, such as a_n = 3 · 2^(n - 1), and one defined in pieces. Those are part 1.
- Naming a quadrilateral from its corners (G66, part 4), tying a box plot on the key to its data (part 9), and a picture of a normal curve (part 8).

On 2026-12-06 the first gap of part 1 was closed, rational expressions (G03), and then the exact numbers of part 2 that have no letter in them (G15 to G18). A number now holds two different roots at once, π beside a root or itself, any root up to the 60th, a root inside a root, and π or roots under a fraction, and two of them are compared exactly. The same work closed four gaps beside them: an answer with π or a root is stated in any order and fraction form (G43), an exact value is handed to `Math` with `toNumber()` (G76), `sum()` and `pow()` take roots and π (L09, in part), and √3/2 among words is stacked whole (G192).

The rest of part 2 was closed the same day: complex numbers (G06), exact trigonometric values (G07) and solutions with a whole-number parameter (G42). `Complex(3, 2)` and `I` are complex numbers with exact parts, and `complexRoots()` gives every root of a polynomial. `sin`, `cos` and `tan` are exact at every multiple of 3° and at those halved, and `asin`, `acos` and `atan` give the angle back only when it is proved. `asin.all(F(1, 2))` is every angle with that sine: `.within(0, PI.mul(2))` lists the ones in a stretch, and returned whole it is the general solution, which a stated answer matches as the set of angles it is. Beside the three gaps, two answers stated as one with ± match a list of two, and `±`, `°` and `π/6` typed plainly are typeset. Part 2 has no open row. What it does not reach is noted under G06, G07 and G42 in the detail: an angle with no value in square roots, a complex number left in trigonometric form (G08), and a single angle stated with its degree sign (G32).

The first batch of part 1 followed, also on 2026-12-06: what is done with a polynomial, and with one polynomial over another. `dividedBy()` is long division written out, `multiplicity()` counts a zero, `factored()` and `roots()` take a factor that repeats, `integral()` is every antiderivative with its `+ C`, `turningPoints()`, `vertexForm()`, `limit()`, `asymptotes()` and `holes()` do what they say, `nthTerm()` finds the rule of a sequence, `sigma()` adds up to n as a formula, and `factorial` and `choose` take a letter. A stated polynomial matches with its terms in any order, with a fraction or a decimal either way, and a factoring with its brackets in any order; `.standard()`, `.as(form)` and `.anyForm()` say when the form itself is asked. An equation takes `f'(x)`, `ŷ` or `dy/dx` on its left. Eleven rows of part 1 are marked Fixed for it (G55, G72, A14, G74, G53, G33, G54, G20, G23, G27, A13), G04 is fixed for whole powers, and thirteen rows of part 1 stay open. What the batch does not reach is noted in the detail of each.

The factoring batch of part 1 came next, the same day (G12, G21). `factored()` factors a polynomial completely over the whole numbers, whatever its degree and with one letter or several: x⁴ + 4, x⁶ − 64, a difference of squares or a trinomial in x and y, a sum of cubes, grouping. `factored("gcf")` takes out only what the terms share, and in one letter `factored("reals")` and `factored("complex")` go on to factors with a root or i in them. `roots()` and `complexRoots()` solve from the complete factoring, so a biquadratic, a cube root and a root of a root come out, and a factor that is never zero adds nothing. A form a check builds takes polynomials and exact numbers as its parts, so a second way hands its factors back as a product. Part 1 then had fourteen rows Fixed and eleven open. What the batch did not reach was refused with its reason and is noted under G12 and G21 in the detail: a root beside a letter (x⁴ + 1 over the reals, which the next batch closed with G05), roots that are not written with roots (x³ − 3x + 1), and a polynomial in several letters past a size.

The batch on letters and numbers as they print followed, the same day (G05, G41, A27). A polynomial takes π or a root as the number in front of a letter, so 4πx², (√3/4)s² and 3√2x are built, multiplied, put over one another in lowest terms, differentiated, factored with the shared number in front and solved to degree 2. A formula is solved for a letter with π in it, an asymptote stands at a root, and `factored("reals")` writes x⁴ + 1 as (x² − √2x + 1)(x² + √2x + 1). A Greek letter is a letter, typed `"\\theta"` or `"θ"`, and so is a letter with a number below it. A given written into math prints as the expression reads: a 1 in front of a letter is left out, a number below zero stands in brackets after a sign and before a power, and a 0 in front of a letter is reported. A kept value that is one number or one expression prints the same way. Part 1 then had seventeen rows Fixed and eight open. What the batch does not reach is noted under G05 and G41 in the detail: work done in whole numbers and fractions refuses a root or π beside a letter by name (roots past degree 2, factoring what is left once the shared number is out, long division, turning points, limits), and a kept value stays out of the problem's text.

The last batch of part 1 came on 2026-12-07: expressions that are not polynomials (G08, G10, G11, G13, G14, G19, G22 and the rest of G04). A check builds a sine, a log, eˣ, a power with the letter in it, a root of a letter and |x| as what they are, with `sin`, `ln`, `log`, `exp`, `E`, `pow`, `root` and `abs`, and they add, multiply, divide and simplify like polynomials: sin x cot x is cos x, √(12x³) is 2x√(3x), log₃ 5 stays exact. `.derivative()`, `.integral()` with its `+ C`, the exact area between two ends and `limit()` work on them, and each antiderivative is proved by its derivative before it is handed back. `solvedFor` undoes a power, a root, a log and a power with the letter in it, so A = πr² is solved for r and 2ˣ = 11 for x. `nthTerm` and `sigma` take a geometric sequence, and `Integral` and `Sigma` are an integral and a sum left as they are written. A stated answer matches in its usual writings and not as the question restated, as a decimal, or with something left to do. Part 1 has all twenty-five rows Fixed. What the batch does not reach is noted under each gap in the detail: no one call finds every zero of such a function exactly, an antiderivative past the methods it knows is refused by name, a check that gives cos 2x matches `\cos 2x` alone, and a complex number left in trigonometric form is still not built.

Part 12 was closed on 2026-12-07: checks that are right and were refused or sent back to be looked at (16 rows, and G64 of part 4 with them). The numbers a problem states are read in more of the ways a problem states them: a percent states its decimal and its growth factors, the name of a shape the number in it, a number said in several words is one number, fraction words go past tenths, and a number set in type as `x³`, `2½` or `12 500` is read. A pack in a language other than English and Spanish gives its own number words in `[number_words.<code>]`. What a check writes is read as the code it is: work inside a template counts, `1e-12` is one number and the end of a range is the number after its last. Text is compared with the room around its signs, the kind of minus and the dots of a.m. left out of account. A fact the kit knows is looked up, and so checked, with `sides`, `polygon`, `solid` and `coin`; `significant` rounds to a number of figures; a polynomial takes an expression for its letter; a problem that asks for its one number in another form hands it back; and a worked example may be worded like a problem. Each rule has a test of what it must still stop. What is left of part 12, by design: a loop's count is looked at like any other number, and an answer stated `x = 5` against a number is told to return an `Equation`.

## What counts as covered

A kind of problem is covered only when all of these hold:

1. A check can work the answer out from the problem's numbers, exactly, or rounded the way the problem says. Testing an answer the assistant typed is not working it out.
2. The answer can be stated, compared and printed in the form a teacher expects, and a correct answer written another usual way is not refused.
3. The picture the problem needs, on the worksheet and on the key, can be drawn from numbers.
4. All of this happens with no `look` warning, without a long method written by hand in the check, and the same on the command line and in the page.

The wording of solution steps and hints is the assistant's own. The owner accepts that, so it is not on this list.

## How the list was made

- **Sweep.** Fourteen agents (Claude Opus 5.5) each took one slice. Ten went through Florida's 640 benchmarks and its pre-K standards one by one, by grade band and strand. Four cut across them: every form an answer can take, every picture a problem can need, ways to get a wrong answer through with everything green, and the three places checks run. A gap counted only with a run against the real checker. They reported 433 findings.
- **Merge.** One agent folded duplicates into 229 gaps.
- **Disprove.** Each gap went to a second agent told to disprove it by making the kit do the thing. Five were disproved and are listed at the end. Nearly half of the rest were narrowed.
- **Critics.** Two agents then looked for what the list missed: one from other curricula (Common Core, a Singapore-style primary course, AP and IB courses), one from what a problem asks a student to do. They added 29. A last critic added 14 more. Those 43 went through the same attempt to disprove them.
- Four of the critics' gaps repeat an earlier one and are listed with it. That leaves 263.

## How complete it is

The list is not closed: the last critic still found new gaps. What each wave found, by kind:

| Kind | Sweep | First critics | Last critic |
|---|---|---|---|
| Kinds of answer (parts 1 to 4) | 52 | 5 | 1 |
| Methods, forms and printing (parts 5 to 7) | 36 | 5 | 3 |
| Pictures (part 8) | 74 | 9 | 1 |
| Wrong answers that pass, unread math (parts 9 to 11) | 31 | 2 | 3 |
| False alarms and where checks run (parts 12 and 13) | 31 | 3 | 0 |
| Sheets and settings (part 14) | 0 | 2 | 5 |

New kinds of answer and of picture had nearly run out by the last pass. What it still found was mostly small holes in the guards, and features of the kit as a product for a teacher. A longer search would keep finding more of those.

Three limits to keep in mind:

- Florida's benchmarks were the spine. Other curricula were covered by one critic working from memory.
- "How often" is each auditor's judgment, not a count.
- Each gap was run by the agent that found it and again by the one told to disprove it. None has been run again by hand, apart from the fill fault in part 8f, whose style rule was read in the source.

## What the gaps hang from

The 263 gaps are leaves. Grouped by what would have to change to close them, they hang from eleven causes. This grouping is a reading of the list, not a finding of the audit.

| Cause | Gaps | Parts |
|---|---|---|
| The engine holds four kinds of exact value: a fraction, a fraction beside one square root or π, a polynomial, and a factored polynomial. Any other object cannot be worked out. | 35 | 1, 2 |
| Whatever is not one of those is text, compared character for character. | 16 | 3 |
| There is no library of standard methods: statistics, counting, distributions, solving, geometry. | 12 | 5 |
| A problem has one answer, in one form, in one language, and one known mistake. | 11 | 6 |
| `show_as` is a short list of forms. | 21 | 7 |
| The set of pictures, and its fixed limits. | 84 | 8 |
| A check proves that code gives the stated answer. Nothing ties it to the text, the picture or the second language, and the guards read the code word by word. | 27 | 9, 10 |
| Only a pack's answers are checked: not a word answer, a proof, or the math in a hint, a lesson, a plan or a report. | 16 | 4, 11 |
| The guards refuse some correct checks. | 18 | 12 |
| Checks run in three places that differ. | 16 | 13 |
| Kinds of sheet and settings the kit does not offer. | 7 | 14 |

## Faults to fix whatever else is decided

These are not missing features. On the day of the audit each printed something wrong or let a wrong answer through.

**All twelve have been fixed since, on 2026-12-05.** Each fix has a test that fails without it, and the audit's own packs for these faults were run again against the fixed kit, on the command line and in a browser. Each line below says what was found and then what the kit does now. Their rows in the list are marked Fixed. The counts on this page are the audit's and still include them.

- **G171.** Coloured counters, spinner parts, circle-graph slices, bars, closed endpoints and plotted points print hollow. In `web/figures.js` the rule that sets `fill: none` on a circle, rect, ellipse or path with no fill attribute outranks the rules that fill them by class. **Now:** The rule that leaves a shape unfilled no longer outranks the rules that fill one by its class, so every such shape prints filled. A browser test measures the fill of each kind.
- **G182.** A number line labelled `all` that reaches 10,000 breaks the page, while the validator, the checker and the build stay green. **Now:** The line keeps each label's place as a number, so a label printed with a comma is never read back as one.
- **G193.** A whole number above 2^53 from plain JavaScript arithmetic is taken as exact, so a wrong large number can be confirmed and printed. **Now:** A whole number past 9,007,199,254,740,991 from plain arithmetic is refused, as an answer and inside `F`, `log` and `rounded`, and the message names the exact way: `F(3).pow(40)`.
- **G198.** A whole-number given above 2^53 loses digits without a word. **Now:** A bare whole-number given that large is refused, with the fix: write it in quotes, which `F` reads exactly.
- **G175, G176.** An answer stated as 40 with `show_as = "percent"` prints 4000%. With no `show_as`, a decimal prints as a fraction. **Now:** A percent and money are stated with their sign (`"40%"`, `"$3.50"`); a bare number with `show_as = "percent"` or `"money"` is refused with what it would print. With no `show_as`, the key prints the form the answer is stated in.
- **G212.** An answer stated as `$13.21`, `40%` or `34,206` is refused with a note that shows the same value twice. **Now:** All three are read as the numbers they are, as are a true minus sign, `.75` and a given written with commas. `x = 5` is still text: an equation as an answer is G52.
- **L03.** A misspelled field (`show_ass`, `cross_chek`) is ignored without a word. **Now:** A field the kit does not know is refused in a pack, a problem, the worked example and a lesson plan, with the nearest name offered.
- **L02.** A date written with a slash is read as a fraction. **Now:** Text a check returns is compared as text, so the date `6/12` no longer matches `1/2`, and with `show_as = "text"` the key prints it as written. In the words of such a problem `6/1` is printed as written too. In a problem with any other answer a bare `6/1` in the words is still stacked: the guide says to write `June 1` or `6/1/2026`.
- **G200.** A check that declares `let` or `const` with the name of a helper fails only in the page where eval is allowed. **Now:** The check runs as a function of its own inside the one that is handed the helpers, as it does on the command line. A browser test opens a page under no artifact rules.
- **G197.** The page's interpreter can keep other values, and give another trap answer, than the command line did, while the answer still matches. **Now:** Before the interpreter runs a check, each `for (let ...)` loop is rewritten so that every turn has its own variable, as in JavaScript. The same interpreter loses a `return` or `break` that passes through a `finally`, so a check that uses `finally` is refused.
- **G187, G195.** A given or kept value written in a picture's label prints as typed, braces and all. **Now:** A picture's label prints the given at `{given.name}`, and `"{given.name}"` alone where the picture takes a number is drawn from it. A label on the key's picture prints a kept value at `{kept.name}`. Where the key's picture takes a number, a kept value is still refused, now with a message that says so.
- **G194.** The page shows the key in full for a pack the command line flagged `look`. The doubt appears only on the Checks tab. **Now:** The key opens with a warning that names the problems to look at again, in place of saying every answer was confirmed, and the page's state is `look`, not `ok`.

## The list

Each gap's example, the run that shows it and what an assistant can do today are in [math-coverage-gaps-detail.md](math-coverage-gaps-detail.md), under the same number.

| Part | Gaps | Confirmed | Hold in part | On most sheets of their topic |
|---|---|---|---|---|
| 1. Algebra beyond a polynomial in one letter at a time | 25 | 12 | 13 | 11 |
| 2. Exact numbers beyond a fraction, one square root or π | 10 | 4 | 6 | 2 |
| 3. Answers with structure: equations, inequalities, points, sets and the like | 16 | 6 | 10 | 11 |
| 4. Answers that are a word, a judgment or a proof | 7 | 1 | 6 | 6 |
| 5. Standard methods the kit does not own | 12 | 3 | 9 | 5 |
| 6. One answer, in one form, in one language, for each problem | 11 | 8 | 3 | 1 |
| 7. How an answer prints | 21 | 13 | 8 | 4 |
| 8a. Pictures: graphs on the plane | 22 | 8 | 14 | 12 |
| 8b. Pictures: geometry diagrams and solids | 18 | 6 | 12 | 8 |
| 8c. Pictures: data displays | 12 | 3 | 9 | 1 |
| 8d. Pictures: diagrams of structure | 8 | 1 | 7 | 2 |
| 8e. Pictures: number and measurement models for the younger grades | 21 | 2 | 19 | 2 |
| 8f. Pictures that print wrong | 3 | 3 | 0 | 1 |
| 9. The text, the picture and the check are not tied to one another | 12 | 11 | 1 | 4 |
| 10. Guards that a wrong check gets past | 15 | 14 | 1 | 2 |
| 11. Math on a page that no code reads | 9 | 9 | 0 | 1 |
| 12. Correct checks that are refused or warned about | 18 | 17 | 1 | 2 |
| 13. Three places to run, three behaviours | 16 | 15 | 1 | 0 |
| 14. Sheets and settings the kit does not offer | 7 | 4 | 3 | 0 |
| **All** | **263** | **140** | **123** | **75** |

### 1. Algebra beyond a polynomial in one letter at a time

The engine holds a polynomial with whole-number or fraction coefficients, expanded or fully factored. An expression with a letter in a denominator, under a root, in an exponent or inside a function has no type, so a check can only paste text together.

**Now:** a letter in a denominator has a type. `P(...).div(P(...))` is one polynomial over another in lowest terms, in one letter or several (G03). What is done with a polynomial or with one over another is covered: long division, repeated zeros, its parts and its name, derivatives and antiderivatives with `+ C`, turning points, limits and asymptotes, the rule of a sequence, sums as a formula, factorials of a letter, and a stated answer in any order, with decimals, or in a form the check asks for (G55, G72, A14, G74, G53, G33, G54, G20, G23, G27, A13). Factoring is complete: `factored()` factors all the way over the whole numbers in any degree and in one letter or several, `factored("gcf")`, `factored("reals")` and `factored("complex")` say how far to go, and `roots()` and `complexRoots()` solve from the factoring (G12, G21). π or a root is the number in front of a letter, a Greek letter or a letter with a number below it is a letter, and a given prints inside an expression as the expression reads (G05, A27, G41). An expression that is not a polynomial or one over another has a type too: a letter under a root, in a power or inside a function, with its derivative, its antiderivative, its areas and its limits (G04, G08, G10, G11, G13, G14, G19, G22). All twenty-five rows are Fixed.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G03 | Rational expressions (polynomial over polynomial) | Fixed | most sheets on the topic | high school |
| G05 | π or a root beside a letter (4πx^2, (√3/4)s^2, 3√2x) | Fixed | most sheets on the topic | 7-12 |
| G08 | Trigonometric expressions and equations as answers (identities, shifts, models, polar equations) | Fixed | most sheets on the topic | high school |
| G10 | Calculus numbers for non-polynomial functions come only from a closed form derived by hand | Fixed | most sheets on the topic | high school |
| G27 | Decimal coefficients in expressions print as fractions (2.5x + 10, 18.75π, regression lines) | Fixed | most sheets on the topic | 6-12 |
| G33 | The constant of integration lands mid-expression | Fixed | most sheets on the topic | high school |
| G04 | Negative or fractional exponents on letters, monomial quotients, polynomial ÷ monomial | Fixed | most sheets on the topic | 8-12 |
| G23 | Equivalent forms of algebraic answers are refused: only expanded or fully factored | Fixed | most sheets on the topic | 6-12 |
| G53 | Derivatives and antiderivatives of polynomials (critical points, extrema, areas, motion) | Fixed | most sheets on the topic | high school |
| G54 | Limits at a hole, one-sided and infinite limits, slant asymptotes | Fixed | most sheets on the topic | high school |
| G55 | Dividing a polynomial by a polynomial (long or synthetic division, remainder) | Fixed | most sheets on the topic | high school |
| G11 | A letter under a root (√(12x^3), solving A = πr^2 for r) | Fixed | common | high school |
| G12 | Factoring with two or more letters | Fixed | common | 6-12 |
| G13 | Exact answers with a logarithm that is not a fraction, or with e | Fixed | common | 8-12 |
| G14 | Formulas with the variable in an exponent (a·b^x, geometric nth term, compound-interest function, closed forms) | Fixed | common | high school |
| G72 | Multiplicity of each zero | Fixed | common | high school |
| G19 | Function expressions with \|x\| or a root of x (transformed parents, inverses of quadratics) | Fixed | common | high school |
| G20 | The derivative from its limit definition | Fixed | common | high school |
| G41 | Givens print as written inside expressions (1x + -3) | Fixed | common | 6-12 |
| G74 | Fitting a polynomial to sequence terms (finite differences) | Fixed | common | high school |
| G22 | Answers in sigma or integral notation, Riemann sums as a formula in n | Fixed | occasional | high school |
| A13 | Factorials and binomial coefficients of a letter ((n+2)!/n!, C(n,2), ratio-test terms) | Fixed | occasional | high school (Algebra 2, Precalculus, AP Calculus BC) |
| A14 | Reading parts of a polynomial: degree, leading coefficient, number of terms, a named coefficient | Fixed | occasional | 8-12 |
| A27 | Expressions in Greek or subscripted letters (θ, x₁, y₁, b₁, v₀) | Fixed | occasional | 8-12 |
| G21 | Factoring and solving when a degree-4+ piece has no rational root; factoring over the reals | Fixed | occasional | high school |

### 2. Exact numbers beyond a fraction, one square root or π

A root keeps one radical, or π, at a time. There are no complex numbers, no exact trigonometric values, no cube roots that do not come out, and no number with two different irrationals in it.

**Now:** a number holds any roots and π together, exactly: `root(41).add(root(26))`, `PI.mul(root(3))`, `root(20, 3)`, `root(F(3).add(root(8)))`, `F(10).div(PI.mul(2))` (G15 to G18, G43, G76). The root of a sum is taken apart only where it comes out as square roots. Any other is kept whole, and is still proved equal to what it comes to where the two are compared. `Complex(3, 2)` and `I` are complex numbers, and `complexRoots()` gives every root (G06). `sin`, `cos`, `tan` and their inverses are exact at every multiple of 3° and at those halved (G07). `asin.all(F(1, 2))` is every solution, listed in a stretch with `.within()` or stated whole with a whole number k (G42). Every row of this part is closed.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G06 | Complex numbers | Fixed | most sheets on the topic | high school |
| G07 | Exact trig values at special angles, exact inverse trig, exact trig solutions and vector components | Fixed | most sheets on the topic | high school |
| G42 | All solutions with an integer parameter (x = π/6 + 2πk) | Fixed | common | high school |
| G43 | Answers in terms of π follow one order and fraction form | Fixed | common | 7 |
| G15 | Two different irrationals at once (√41 + √26, π√3, π^2, comparing √10 and π) | Fixed | common | 8-12 |
| G16 | Cube roots, nth-root radical form and fractional powers of numbers | Fixed | common | 8-12 |
| G17 | A square root of a number that already has a root (substituting an irrational solution back in) | Fixed | common | high school |
| G18 | Exact answers with π in the denominator (5/π, 1/π, 2/π) | Fixed | common | 7-12 |
| G76 | Exact values passed to Math give NaN | Fixed | occasional | high school |
| L09 | Exact-arithmetic helpers stop short: sum(), pow() and decimals beside exact values | Fixed for sum(), and for pow() on roots and π; P.pow past 20 and a decimal written in a check are not | occasional | 4-12 |

### 3. Answers with structure: equations, inequalities, points, sets and the like

Anything that is not a number, a polynomial or a plain list is text, compared character for character. The check decides the notation by hand, and the same answer written another usual way is refused.

**Now:** each of these is a kind of answer a check builds (`Point`, `SetOf`, `Interval`, `Equation`, `Time`, `Matrix`, `Logic` and the rest), compared by what it is. The guide's table "Answers of other kinds" lists them with the ways each can be stated.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G25 | Points, ordered pairs and vectors as answers | Fixed | most sheets on the topic | 5-12 |
| G26 | Answers that are sets | Fixed | most sheets on the topic | 6-12 |
| G28 | Scientific notation | Fixed | most sheets on the topic | 8-12 |
| G57 | Matrices | Fixed | most sheets on the topic | high school |
| G62 | Times of day, elapsed time, mixed units and remainders as written answers | Fixed; words in two languages are part 6 | most sheets on the topic | 1-6 |
| G02 | Equation or expression that models a situation | Fixed | most sheets on the topic | 3-5 |
| G09 | Logic formulas, recursive formulas and set-builder notation as answers | Fixed; a letter in a power and piecewise rules are part 1 | most sheets on the topic | high school |
| G24 | Inequality and interval answers (domain, range, increasing intervals, third side, confidence intervals) | Fixed | most sheets on the topic | 6-12 |
| G29 | Repeating decimals and non-terminating percents | Fixed | most sheets on the topic | 6-8 |
| G52 | Equations as answers (lines in any form, circles, conics, tangent lines, asymptotes, x = 7) | Fixed; equations with a function in them are part 1 | most sheets on the topic | 6-12 |
| G63 | Number words: to and from words, ordinals, other languages | Fixed; one answer for two languages is part 6 | most sheets on the topic | K-5 |
| G36 | Numeric expressions left unevaluated (power form, prime factorization, exponent notation, expanded form) | Fixed | common | 1-8 |
| A25 | Answers that are several groups: sort into categories, partitions, equivalence classes, power sets | Fixed | occasional | K-5, high school |
| G46 | Ratios a:b | Fixed | occasional | 6-12 |
| G48 | Numerals in other bases get thousands commas or lose leading zeros | Fixed | occasional | 4-12 |
| G78 | Roman numerals | Fixed | rare | 3-5 |

### 4. Answers that are a word, a judgment or a proof

No numbers lead to the word, so a check that returns it is refused as only writing it down, while a table or a flag holding the assistant's own belief passes.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G01 | Answers that name or classify from definitions (shape hierarchy, cross-section, study type, sampling method, rule of inference) | Confirmed | most sheets on the topic | 3-12 |
| G154 | Proofs and written explanations | Holds in part | most sheets on the topic | high school |
| G155 | A proof problem cannot carry a check of the fact it rests on | Holds in part | most sheets on the topic | high school |
| G64 | No table of facts children take as known (coin values, sides of shapes, faces of solids, shape names) | Fixed | most sheets on the topic | PK-2 |
| G65 | Repeating patterns: next item, unit of repeat, broken pattern | Holds in part | most sheets on the topic | PK-K |
| G66 | Naming shapes and counting lines of symmetry from a drawing | Holds in part | most sheets on the topic | 2-5 |
| A18 | Universal claims: always, sometimes or never; true for every n? | Holds in part | occasional | 3-12 (challenge sets), high school logic |

### 5. Standard methods the kit does not own

These can be worked out today, but each check has to carry the method itself, written by hand every time.

**Now:** each is a helper a check calls. The guide's table "Standard methods" lists them. Where two answers are equally right, as with a tied vote, the helper refuses and says so.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G56 | Systems of three linear equations and linear-programming vertices | Fixed | most sheets on the topic | high school |
| G59 | Normal-distribution probabilities and percentiles | Fixed; a picture of the curve is part 8 | most sheets on the topic | high school |
| G58 | No statistics helpers (median, quartiles, mode, MAD, SD, r, regression) | Fixed; a box plot on the key tied to its data is part 9 | most sheets on the topic | 4-12 |
| G60 | Counting: factorial, nPr, nCr | Fixed | most sheets on the topic | high school |
| G61 | Discrete algorithms (spanning trees, shortest paths, critical path, coloring, bin packing, voting, power indices, apportionment) | Fixed | most sheets on the topic | high school |
| G68 | Numeric equation solving (approximate zeros, intersections, rates such as APR and IRR) | Fixed | common | high school |
| A01 | Probabilities and critical values from t, chi-square and other non-normal distributions | Fixed | common | high school (AP Statistics, IB) |
| G67 | No way inside a check to write a number in a built answer (tex, show, decimal) | Fixed | common | 3-12 |
| G69 | Numeric integration and optimisation | Fixed | common | high school |
| G71 | Coordinate-geometry building blocks (distance, slope, parallel and perpendicular, intersection, area from corners) | Fixed; naming a quadrilateral is G66 | common | 6-12 |
| G73 | Rounding up or down, whole parts and mod | Fixed | common | 4-12 |
| G77 | Constants that belong to a formula trip look (b^2 - 4ac, Simpson's 4, sphere's 4/3) | Fixed | occasional | high school |

### 6. One answer, in one form, in one language, for each problem

A problem states one answer and one known mistake. Parts (a), (b), (c), a choice among options, an answer that may vary, an answer within a tolerance and a word answer in two languages have no place to go.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G165 | Answers whose order matters match in any order when the check returns a list | Confirmed | most sheets on the topic | K-12 |
| G183 | Answers with several parts: a dropped root, a typed sign, a tie | Confirmed | common | K-12 |
| G190 | Multiple-choice and select-all on worksheets | Confirmed | common | 3-12 |
| G228 | Multi-part questions on one stem and one picture | Confirmed | common | high school |
| G38 | A key picture cannot show an answer of more than one number | Confirmed | common | PK-12 |
| G40 | Word answers in a two-language pack print in one language | Confirmed | common | K-12 |
| L06 | Several known mistakes on one problem (diagnostic distractors) | Confirmed | common | 3-12 |
| L07 | Solve and explain: a checked problem cannot say what to look for in the explanation | Confirmed | common | K-12 |
| G37 | Problems with many right answers | Holds in part | common | K-12 |
| G44 | Approximate answers with a tolerance (line of fit by eye, estimates, readings) | Holds in part | common | K-12 |
| A29 | Two worked examples, or two methods side by side | Holds in part | occasional | K-12 |

### 7. How an answer prints

show_as is a short list of forms. What a teacher expects to see on a key often differs from what it prints.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G172 | Fractions whose written form is the answer print reduced; unsimplified or wrong-denominator answers pass | Confirmed | most sheets on the topic | 3-7 |
| G30 | Thousands separators: money and decimals ≥ 1,000 and 4-digit integers print without commas | Confirmed | most sheets on the topic | 3-12 |
| G31 | Currencies other than dollars, and amounts in cents | Holds in part | most sheets on the topic | 1-12 |
| G32 | Angle answers with a degree sign | Holds in part | most sheets on the topic | 4-12 |
| A19 | Money in whole dollars prints with cents ($35.00) | Confirmed | common | 1-5 |
| G175 | Percent and cents scale: an answer stated as 40 prints 4000%, cents print as dollars | Fixed | common | 6-8 |
| G176 | With no show\_as, decimals and money print as fractions and mixed numbers as improper | Fixed | common | 3-8 |
| G187 | {given.name} in a picture label prints raw | Fixed | common | 2-12 |
| G191 | Hand-built LaTeX without show\_as = "math" confirms and prints raw code | Confirmed | common | 4-12 |
| G192 | Plain-text √3/2 prints as √ beside a stacked 3/2 | Fixed | common | high school |
| G35 | Rounded decimals and percents lose trailing zeros | Confirmed | common | 4-12 |
| G34 | List answers ignore show\_as: money, percents, decimals, mixed numbers and fractions print as typed | Holds in part | common | 3-12 |
| G195 | {kept.name} in a key picture prints literally | Fixed in labels; a number slot still refuses it | occasional | high school |
| G47 | Money to a fraction of a cent (unit prices) | Confirmed | occasional | 6-12 |
| G50 | Lesson-plan page prints a math answer as raw LaTeX | Confirmed | occasional | 8-12 |
| A09 | Answer unit word does not agree with the number (1 hours) | Holds in part | occasional | K-12 |
| A10, A22 | Right-to-left languages and non-Latin digits | Holds in part | occasional | K-12 |
| G45 | Decimal comma | Holds in part | occasional | 3-12 |
| G49 | Math in picture labels: key labels print raw LaTeX, SVG labels cannot typeset | Holds in part | occasional | 8-12 |
| L14 | Line breaks in a problem's text are lost | Holds in part | occasional | 3-12 |
| G51 | Terminating decimals over 12 places refused as not exact | Confirmed | rare | 8 |

### 8a. Pictures: graphs on the plane

The plane draws points, segments, lines, polynomial curves up to degree 4 and straight pieces through points.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G80 | Open (hollow) dots and pieces on a restricted domain (piecewise, step, holes, jumps, rays) | Confirmed | most sheets on the topic | 8-12 |
| G82 | Shaded regions on a plane (two-variable inequalities, systems, feasible regions) | Confirmed | most sheets on the topic | high school |
| G86 | Normal curves with a shaded region | Confirmed | most sheets on the topic | high school |
| G89 | Parametric curves with direction of motion | Confirmed | most sheets on the topic | high school |
| G79 | Curves that are not polynomials of degree ≤ 4 (rational, radical, exponential, trig, circles, conics, semicircles, degree 5+) | Holds in part | most sheets on the topic | high school |
| G81 | Dashed lines and curves on a plane (asymptotes, strict boundaries, pre-image vs image) | Holds in part | most sheets on the topic | 8-12 |
| G83 | Shaded area under or between curves | Holds in part | most sheets on the topic | high school |
| G84 | Riemann and trapezoid rectangles (more than 5, unfilled) | Holds in part | most sheets on the topic | high school |
| G85 | Slope fields | Holds in part | most sheets on the topic | high school |
| G87 | Vectors as arrows on a coordinate plane (sums, scalar multiples, 3D axes) | Holds in part | most sheets on the topic | high school |
| G88 | Polar grids and polar curves | Holds in part | most sheets on the topic | high school |
| G90 | Unit circle with an angle in standard position | Holds in part | most sheets on the topic | high school |
| G130 | Fractional, π-labelled or small-range plane scales | Confirmed | common | 5-12 |
| G132 | Scatter plots with more than 12 points | Confirmed | common | 8-12 |
| G133 | Names, legends and more than three curves on a plane | Confirmed | common | high school |
| G138 | Line graphs with named periods on the axis (months, days, years) | Confirmed | common | 3-12 |
| G128 | Choosing among several graphs (which is f', which scatter plot has r = -0.9) | Holds in part | common | 8-12 |
| G129 | Sign charts for derivative tests | Holds in part | common | high school |
| G131 | Plane axes beyond ±1000 (years, money, population) | Holds in part | common | 5-12 |
| G137 | Related-rates diagrams (ladder, shadow, water level in a cone) | Holds in part | common | high school |
| A03 | Logarithmic-scale axes (semi-log and log-log plots) | Holds in part | occasional | high school (AP Precalculus, IB AI) |
| G141 | Graphs whose scale does not start at zero (truncated axes) | Holds in part | occasional | 6-12 |

### 8b. Pictures: geometry diagrams and solids

Shapes are drawn from their corners and five solids from their measures. Marks, constructions, circle parts and most solids can only be placed by hand in a scene, where nothing checks them against the numbers.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G103 | Solids of revolution, washers and known-cross-section solids | Confirmed | most sheets on the topic | high school |
| G94 | Marks on polygons: angle arcs and sizes, vertex names, equal-side ticks, parallel arrows, right-angle squares, lines vs rays | Confirmed | most sheets on the topic | 3-12 |
| G100 | Rectangular prisms with fraction, decimal or large edges, units, or an unknown length | Holds in part | most sheets on the topic | 5-6 |
| G101 | Nets of solids | Holds in part | most sheets on the topic | 5-7 |
| G102 | Cross-sections of solids | Holds in part | most sheets on the topic | high school |
| G95 | Angle diagrams from measures (intersecting lines, parallels and a transversal, exterior angles) | Holds in part | most sheets on the topic | 7-12 |
| G96 | A 2-D circle with radius, chords, tangents, inscribed angles, sectors; composites with semicircles | Holds in part | most sheets on the topic | 7-12 |
| G97 | Compass and straightedge constructions | Holds in part | most sheets on the topic | high school |
| G117 | Solids beyond cylinder, cone, sphere, square pyramid and isosceles triangular prism | Confirmed | common | 5-12 |
| G123 | Composing and decomposing shapes (pattern blocks, tangrams) | Confirmed | common | PK-1 |
| G114 | Polygons from side lengths or angles; regular polygons | Holds in part | common | 6-12 |
| G115 | Two figures at one scale (similar figures, dilations, similar solids) | Holds in part | common | 7-12 |
| G116 | Shaded flat regions (sector, segment, ring, square minus circle, cut-outs) | Holds in part | common | 6-12 |
| G145 | A box with its space diagonal | Confirmed | occasional | 8-12 |
| A04 | Solids built from unit cubes that are not boxes, and their plan and elevation views | Holds in part | occasional | 3-8 |
| A05 | Containers partly filled with liquid (water level in a tank or cylinder) | Holds in part | occasional | 5-8 (Singapore P5-P6 heavily) |
| G144 | Pyramid and prism pictures lack measures for surface area | Holds in part | occasional | 6-7 |
| A08 | Voronoi diagrams | Confirmed | rare | high school (IB Applications and Interpretation) |

### 8c. Pictures: data displays

Bar graphs, line plots, circle graphs, box plots, pictographs and tables are drawn from their data, within fixed limits.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G91 | Two distributions on one scale (parallel box plots, double dot plots, back-to-back) | Holds in part | most sheets on the topic | 6-12 |
| G110 | Tables longer than 6 rows or wider than 10 cells | Confirmed | common | 3-12 |
| G134 | Dot plots of large or wide data sets (simulations) | Confirmed | common | 6-12 |
| G135 | Box plots with outliers marked | Confirmed | common | 6-12 |
| G108 | Bar and circle-graph values must be whole numbers 0-10,000 (decimals, cents, negatives, relative frequency, probability) | Holds in part | common | 3-12 |
| G109 | Histograms with more than 8 bins or labelled bin edges | Holds in part | common | 6-12 |
| G111 | Stem-and-leaf plots | Holds in part | common | 4-12 |
| G125 | Segmented (stacked or 100%) bar graphs | Holds in part | common | high school |
| G126 | Gantt charts (bars that start after zero) | Holds in part | common | high school |
| G136 | Scaled pictographs with part of a picture | Holds in part | common | 3 |
| A02 | Histograms with unequal class widths (frequency density) | Holds in part | occasional | high school (UK GCSE, IB) |
| G142 | Spinners with more than 8 or unequal parts | Holds in part | occasional | 6-12 |

### 8d. Pictures: diagrams of structure

Sets, networks, trees, mappings and tiles have no picture of their own.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G93 | Vertex-edge graphs and networks (weighted, directed, project networks) | Confirmed | most sheets on the topic | high school |
| G92 | Venn and Carroll diagrams (counts, shaded regions, sorting) | Holds in part | most sheets on the topic | K-12 |
| A06 | Algebra tiles, integer chips and equation mats | Holds in part | common | 6-9 |
| A28 | Matching columns of math items (expressions, equations, values) on a worksheet | Holds in part | common | 3-12 |
| G112 | Tree diagrams (probability trees, factor trees, rooted and decision trees) | Holds in part | common | 6-12 |
| G113 | Mapping diagrams and function machines | Holds in part | common | 7-12 |
| G127 | Logic circuit diagrams | Holds in part | common | high school |
| A07, A21 | Staggered number layouts: number pyramids, Pascal's triangle, addition triangles | Holds in part | occasional | 1-5 and high school |

### 8e. Pictures: number and measurement models for the younger grades

The young sheets draw a good deal. These are the models, tools and limits they stop at.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G98 | Measuring length: nothing life-size, units laid end to end placed by hand | Holds in part | most sheets on the topic | PK-2 |
| G99 | Coins drawn with their value written on them, US coins only | Holds in part | most sheets on the topic | 1-2 |
| G106 | Vertical number lines | Confirmed | common | PK-7 |
| G104 | Time pictures beyond a 12-hour analog face (digital, 24-hour, a.m./p.m., time number line, time as a choice) | Holds in part | common | 1-4 |
| G105 | Measuring tools other than ruler, clock and protractor (thermometer, beaker, scale, balance, hanger) | Holds in part | common | PK-7 |
| G107 | Double number lines and number lines labelled with money | Holds in part | common | 2-7 |
| G118 | Equal parts in other arrangements and unequal parts as non-examples | Holds in part | common | 1-3 |
| G119 | Hundredths grids (10 × 10) for decimals and percents | Holds in part | common | 4-7 |
| G120 | Area models (partial products, fraction × fraction, binomials, lattice) | Holds in part | common | 3-12 |
| G124 | Tracing numerals and shapes | Holds in part | common | PK-K |
| G140 | Number-line labels collide for nearby points | Confirmed | occasional | 7-8 |
| A20 | Fraction walls: more than four fraction bars on one picture | Holds in part | occasional | 3-4 |
| G139 | Number lines with more than 6 points | Holds in part | occasional | 6-7 |
| G143 | Calendars | Holds in part | occasional | K-2 |
| G147 | An empty group (zero objects) | Holds in part | occasional | K |
| G148 | Number sequences other than counting up by ones (counting back, numeral patterns) | Holds in part | occasional | PK-2 |
| G149 | Dot dice, dominoes, fingers, bead strings, cube trains | Holds in part | occasional | PK-1 |
| G150 | Open figures and curved-sided shapes to sort | Holds in part | occasional | PK-2 |
| G151 | Young pictures that cannot be choices or matched (number lines, rulers, pyramids, boxes, words) | Holds in part | occasional | PK-2 |
| G152 | Growing patterns of tiles | Holds in part | occasional | 3-5 |
| G153 | Other picture caps (ten frames 20, tally 30, coins 12, rulers 20 units without 1/16, strips 3 rows, scenes 40 parts) | Holds in part | occasional | K-8 |

### 8f. Pictures that print wrong

Faults in what is drawn today.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G171, L01 | Fills are dropped: coloured circles, squares, ovals, hearts, two-colour counters, bond circles, dots and scene circles print unfilled | Fixed | most sheets on the topic | PK-12 |
| G182 | Number lines labelled 'all' that reach 10,000 break the page | Fixed | common | 3-5 |
| L05 | Pictures that tell things apart only by colour are lost on a black-and-white copy | Confirmed | common | PK-7 |

### 9. The text, the picture and the check are not tied to one another

A check proves that some code gives the stated answer. Nothing compares what the code works out with what the text asks, what the picture shows, or what the second language says.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G164 | Key pictures with several values, or answers shown by position or shape, are typed by hand and not compared with the answer | Confirmed | most sheets on the topic | PK-12 |
| G166 | A picture's numbers, labels and marks are not tied to the text, the givens, the check or the drawing | Confirmed | most sheets on the topic | K-12 |
| G167 | Expressions and equations printed in the problem are not tied to the one the check uses | Confirmed | most sheets on the topic | 6-12 |
| G170 | A check that works out a different problem from its text | Confirmed | most sheets on the topic | K-12 |
| G162 | Benchmarks, grade, level and form are not compared with the problems | Confirmed | common | PK-12 |
| G181 | Numbers in a number bond, table or strip label reach the check as text | Confirmed | common | PK-8 |
| G184 | A given or picture the check never reads | Confirmed | common | 3-12 |
| G185 | Second-language text is not compared with the first | Confirmed | common | PK-12 |
| G186 | Units are free text, never compared with the question | Confirmed | common | 3-8 |
| G189 | The number in a 'color N things' direction is not tied to the picture | Confirmed | common | PK-K |
| L04 | A worksheet picture that shows the answer is not caught | Confirmed | common | K-12 |
| G174 | Data sets cannot be givens, so the check retypes them and a slip passes | Fixed | common | 6-12 |

### 10. Guards that a wrong check gets past

The rule against writing the answer down and the warning about unstated numbers read the code's words and numbers one by one. Each has ways through.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G168 | Any operation passes the 'only writes the answer down' guard (decoy sums, + 0, reading a part, gluing string literals) | Confirmed | most sheets on the topic | K-12 |
| G169 | cross\_check and trap can be typed by hand, are not linted, and stretch problems need none | Confirmed | most sheets on the topic | 3-12 |
| G173 | Numbers the lint does not see: inside string literals, template literals, hex or binary | Confirmed | common | all |
| G177 | Rounding outside rounded() passes misrounded answers, and the rounding place is not compared with the text | Fixed for Math.round, floor and ceil; text from toFixed and the rounding place are not | common | 2-12 |
| G178 | Conversion factors and known facts: 2, powers of ten and anything in known() are never questioned | Confirmed | common | 3-7 |
| G179 | The lint counts every digit and place-value part of a stated number as stated | Confirmed | common | K-12 |
| G180 | Layout numbers in a picture count as stated and silence look | Confirmed | common | K-12 |
| G188 | A typed key number with a unit or degree sign escapes the key guard | Confirmed | common | 6-12 |
| G193 | Whole numbers above 2^53 from plain JavaScript arithmetic are taken as exact | Fixed | occasional | 6-12 |
| G194 | The page shows a pack flagged 'look' as fully confirmed | Fixed | occasional | K-12 |
| G196 | A single typed key number passes when it is any stated number, 0, 1, 2 or a power of ten | Confirmed | occasional | 2-8 |
| L02 | Dates written with a slash are read as fractions | Fixed where the answer is the date | occasional | 3-5, financial literacy |
| L03 | Misspelled or unknown pack and problem fields are ignored without a word | Fixed | occasional | K-12 |
| A11 | Text answers are compared without regard to case | Holds in part | occasional | 6-12 |
| G198 | Big whole-number givens are silently rounded | Fixed | rare | 5-12 |

### 11. Math on a page that no code reads

Apart from the wording of steps, which the owner accepts as the assistant's own.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G156 | Equations in hints, steps, worked examples, key\_steps and look\_for are not evaluated | Confirmed | most sheets on the topic | 3-12 |
| A15 | Follow-up and first-lesson material from create-enrichment and create-lesson is unchecked | Confirmed | common | K-12 |
| G157 | Open problems check nothing: key drawing and look\_for can contradict the text, and computable problems can be marked open | Confirmed | common | PK-12 |
| G158 | Activity cards and printed materials | Confirmed | common | PK-5 |
| G159 | LaTeX in text, hints and steps is never parsed | Confirmed | common | all |
| G160 | Animated and story lessons show hand-typed math | Confirmed | common | 3-12 |
| G161 | Lesson-plan steps, questions and mistakes carry unread math | Confirmed | common | K-12 |
| G163 | Spot-the-thinking reports' math is not checked | Confirmed | common | 3-12 |
| G75 | A lesson plan's quick check cannot use givens, a picture or a unit | Confirmed | common | K-12 |

### 12. Correct checks that are refused or warned about

False alarms. Each teaches an assistant to work around a guard.

**Now:** every row is closed. A guard that stops a right check was either loosened by a rule that says what it still stops, or given a route that is checked: a fact is looked up in the kit where `known(6)` alone would only be typed, and an order is returned as `Ordered`. Two things stay as they are and are told plainly: how many times a loop turns is a number like any other (G221), and an answer stated with its letter needs an `Equation` from the check (G212).

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G212 | Answers written with %, $, thousands commas, a Unicode minus, a leading point or 'x =' are refused with a note showing equal values | Fixed; 'x = 5' against a number worked out is told to return an Equation | most sheets on the topic | 2-12 |
| G213 | A stated percent written in the check as its decimal or growth factor gets look | Fixed | most sheets on the topic | 6-12 |
| A23 | A worked example worded like the problems is refused even when its numbers or picture differ | Fixed | common | K-12 |
| G215 | Short text answers are compared character for character | Fixed | common | K-2 |
| G216 | LaTeX strings a check builds are compared raw (spaces, \\dfrac, \\left, \\geq, \\rightarrow) | Fixed | common | high school |
| G217 | Number words for geometric counts (cube, hexagon, pentagon, octagon) are not read as stated | Fixed | common | 6-12 |
| G218 | Evaluating a polynomial at an expression, f(a + 1), fails with a misleading error | Fixed | common | high school |
| G214 | An answer that is a known fact or the ordinal the direction names is refused | Fixed: a fact is looked up in the kit | common | PK-2 |
| A12 | Typographic number forms the lint cannot read: superscript digits, vulgar fractions, space as thousands separator | Fixed | occasional | K-12 |
| G219 | A trap that only gets the order wrong is refused | Fixed with Ordered; a plain list in any order is G165 | occasional | 3-7 |
| G220 | A fraction stated in LaTeX under show\_as = math is refused | Fixed | occasional | high school |
| G221 | Code-shaped numbers trip look (range end, tolerances, loop counts) | Fixed, but for a loop's count, which is looked at like any other number | occasional | 7-12 |
| G222 | A check whose only work is F(a, b) with literal numbers is refused | Fixed | occasional | 6-12 |
| G223 | known() clears only a literal directly inside it (known(F(3, 2)), a later bare 60, table keys) | Fixed | occasional | 3-12 |
| G224 | Number words past tenths or 99 (twelfths, one hundred twenty) are not read | Fixed | occasional | 3-5 |
| G225 | Number words in languages other than English and Spanish raise look | Fixed: a pack gives its own number words | occasional | K-8 |
| G226 | A check that does its work inside a template literal is refused | Fixed | occasional | all |
| G227 | rounded() with a tiny float step is refused | Fixed | rare | 8-12 |

### 13. Three places to run, three behaviours

The command line, the page where eval is allowed and the page where it is not (an artifact viewer) do not always agree.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G200 | Local names that shadow a check helper break the page when eval is allowed | Fixed | common | 3-12 |
| A24 | Float results from Math differ between Node/Chrome and Safari, so a check passes in one and fails in the other | Confirmed | occasional | 8-12 |
| G199 | Newer JavaScript syntax than ES2019 fails only in the page interpreter | Confirmed | occasional | all |
| G201 | Brute-force checks run out of the page's 5-second budget | Confirmed | occasional | 4-12 |
| G202 | Time-zone and locale dependence (dates, DST, toLocaleString) | Confirmed | occasional | 3-12 |
| G203 | Random checks flip between runs; no seeded helper | Confirmed | occasional | 7-12 |
| G204 | A boolean sort comparator gives different results by engine | Confirmed | occasional | 4-12 |
| G205 | BigInt arithmetic fails in the artifact page even without literals | Confirmed | occasional | 6-12 |
| G206 | A slow CDN connection fails a pack of instant checks | Confirmed | occasional | all |
| G207 | The command-line vm makes global reads slow, failing correct loops | Confirmed | occasional | 4-12 |
| G208 | With no network, sheets print raw LaTeX, the key is hidden and the page misreports | Holds in part | occasional | all |
| G197 | The artifact page prints kept values and trap answers the command line never produced | Fixed | rare | all |
| G209 | The artifact interpreter runs some JavaScript differently (finally, for-let closures, this) | Confirmed | rare | all |
| G210 | Recursion deeper than about 500 calls fails in the artifact page | Confirmed | rare | high school |
| G211 | The command line refuses checks the page accepts (other realm, missing globals) | Confirmed | rare | all |
| G229 | A viewer without workers runs checks in the page with no interpreter or time limit | Confirmed | rare | all |

### 14. Sheets and settings the kit does not offer

Outside the correctness of answers. The last critic was asked to look at the kit as a tool for a teacher, and found these.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| A16, A26 | Fact-fluency drills and sheets of many short items | Confirmed | common | K-8 |
| L11 | Handing a sheet to students on a screen: no student-only page and no answering on screen | Confirmed | common | K-12 |
| L08 | Florida's Mathematical Thinking and Reasoning standards and Access Points cannot be looked up or cited | Holds in part | common | K-12 |
| A17 | No second version of a sheet (form A/B, new numbers for a retake) | Confirmed | occasional | K-12 |
| L12 | Paper size is fixed at US Letter | Confirmed | occasional | K-12 |
| L10 | Sheets in more than two languages | Holds in part | occasional | K-12 |
| L13 | Pictures have no text alternative that says what they show | Holds in part | rare | K-12 |

## Claimed and then disproved

Five claims did not survive: the agent told to disprove each one made the kit do it. What is left of each is a small rough edge.

- **G39. Young-sheet answers other than one numeral or a pictured choice.** Only the narrow point holds: \`choices\` takes numerals and thing names, not words. Word choices (yes/no, same/different, more/fewer) can be circled as scene polygons with labels and mark = 'circle'. Two-number answers get one box each through pick with mark = 'number'. Both are checked and drawn by the kit.
- **G70. Absolute value of an exact number.** Covered by a one-line ternary that is exact in every runtime. What is left: F has no abs(). Math.abs works on a whole F but gives NaN on a fraction, with a misleading 'not exact' message, and inside a comparison NaN quietly takes the wrong branch.
- **G121. Base-ten blocks for thousands and decimals.** No coverage gap. What is left is ease of use and guidance: (a) \`blocks\` has no thousands piece, so a thousand cube is a scene \`cube\` thing, or a custom thing, that must be sized by hand (the built-in cube is a blank solid and at size 1.8 draws smaller than a flat); (b) filled scene polygons hide the room grid, so a shaded hundredths grid needs 18 hand-placed lines on top; (c) with a flat as the whole, the blocks' aria label still reads '1 × 100, 3 × 10, 4 × 1'; (d) pack-format.md shows none of these ways.
- **G122. Arrays and equal groups of more than 20 objects or 5 rows.** The cap applies only to a single \`objects\` picture: at most 5 groups of at most 20, so up to 100 objects in 5 rows or fewer. An array with more rows can be drawn by stacking \`objects\` pictures in a scene, and the check reads them. The only thing left is guidance: for the rows to stay evenly spaced, the pictures must sit exactly rows x 0.65 scene units apart (26 drawing units for each object, 40 for each scene unit, both in figures.js), and the guide does not document this.
- **G146. Large loose collections to count (more than 20).** objects and scatter stop at 20, but a scene with up to 40 scattered objects pictures (each up to 20) draws a loose collection of more than 20, and the check sums the counts from the figure. Only caveat: nothing checks that clumps or scene things don't overlap. Two stars typed at the same point in a hand scene still check as 35 (overlap.toml).

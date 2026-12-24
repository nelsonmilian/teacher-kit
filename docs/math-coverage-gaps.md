# What Teacher Kit's math does not cover

An audit made on 2026-12-05 of the answer checker, the pictures and the pages, against the working tree of that day. That tree had uncommitted work in it: given numbers, kept values, exact answers with a letter, a root or π, and `log`, `rounded` and `pow`.

The audit found **263 gaps**. 140 were confirmed as first described. 123 hold in a narrower form than first claimed, and the former detail document noted which part holds. 75 would come up on most worksheets of their topic.

*Note: References below to "the detail" point to a companion working note that was removed during repository cleanup; the summary counts and tables remain on this page.*

**Benchmark codes.** The audit's high school codes follow the February 2020 edition of Florida's standards. On 2026-12-08 the kit moved to the July 2025 edition that Florida's math page links, which numbers some high school benchmarks differently, drops 25 and adds 20 (`reference/NOTICE.md`). A high school code named in this audit may now be another benchmark: `lookup.py benchmark CODE` gives what it is today. Kindergarten to grade 8 are the same in both.

**Since the audit.** The twelve faults under "Faults to fix whatever else is decided" were fixed the same day. Their rows in the list are marked Fixed, and the former detail document noted what the kit does now. The counts on this page are the audit's and still include them.

Parts 3 and 5 were then closed: answers with a structure, and standard methods. A check now builds a point, a set, an inequality, an equation, a time, a matrix and the rest as what it is, and the stated answer matches however it is usually written. The methods of part 5 are helpers a check calls. Their rows are marked Fixed, with what is left where something is, and three gaps elsewhere that the same work closed are marked too (G174, G223, and in part G177). What is left of parts 3 and 5:

- A word answer in a pack of two languages, such as a number in words. `words(325)` and `words(325, "es")` each give the words, and a problem then stated one answer for both languages. That was part 6 (G40), closed on 2026-12-07: an answer is stated in each language.
- A formula with a letter in a power, such as a_n = 3 · 2^(n - 1), and one defined in pieces. The first was part 1. The second is `Piecewise`, built with part 8a on 2026-12-07.
- Naming a quadrilateral from its corners (G66, part 4), and a picture of a normal curve, which part 8a drew on 2026-12-07 (G86). A box plot is tied to its data since part 9 was closed, on 2026-12-07.

On 2026-12-06 the first gap of part 1 was closed, rational expressions (G03), and then the exact numbers of part 2 that have no letter in them (G15 to G18). A number now holds two different roots at once, π beside a root or itself, any root up to the 60th, a root inside a root, and π or roots under a fraction, and two of them are compared exactly. The same work closed four gaps beside them: an answer with π or a root is stated in any order and fraction form (G43), an exact value is handed to `Math` with `toNumber()` (G76), `sum()` and `pow()` take roots and π (L09, in part), and √3/2 among words is stacked whole (G192).

The rest of part 2 was closed the same day: complex numbers (G06), exact trigonometric values (G07) and solutions with a whole-number parameter (G42). `Complex(3, 2)` and `I` are complex numbers with exact parts, and `complexRoots()` gives every root of a polynomial. `sin`, `cos` and `tan` are exact at every multiple of 3° and at those halved, and `asin`, `acos` and `atan` give the angle back only when it is proved. `asin.all(F(1, 2))` is every angle with that sine: `.within(0, PI.mul(2))` lists the ones in a stretch, and returned whole it is the general solution, which a stated answer matches as the set of angles it is. Beside the three gaps, two answers stated as one with ± match a list of two, and `±`, `°` and `π/6` typed plainly are typeset. Part 2 has no open row. What it does not reach is noted under G06, G07 and G42 in the detail: an angle with no value in square roots, a complex number left in trigonometric form (G08), and a single angle stated with its degree sign (G32).

The first batch of part 1 followed, also on 2026-12-06: what is done with a polynomial, and with one polynomial over another. `dividedBy()` is long division written out, `multiplicity()` counts a zero, `factored()` and `roots()` take a factor that repeats, `integral()` is every antiderivative with its `+ C`, `turningPoints()`, `vertexForm()`, `limit()`, `asymptotes()` and `holes()` do what they say, `nthTerm()` finds the rule of a sequence, `sigma()` adds up to n as a formula, and `factorial` and `choose` take a letter. A stated polynomial matches with its terms in any order, with a fraction or a decimal either way, and a factoring with its brackets in any order; `.standard()`, `.as(form)` and `.anyForm()` say when the form itself is asked. An equation takes `f'(x)`, `ŷ` or `dy/dx` on its left. Eleven rows of part 1 are marked Fixed for it (G55, G72, A14, G74, G53, G33, G54, G20, G23, G27, A13), G04 is fixed for whole powers, and thirteen rows of part 1 stay open. What the batch does not reach is noted in the detail of each.

The factoring batch of part 1 came next, the same day (G12, G21). `factored()` factors a polynomial completely over the whole numbers, whatever its degree and with one letter or several: x⁴ + 4, x⁶ − 64, a difference of squares or a trinomial in x and y, a sum of cubes, grouping. `factored("gcf")` takes out only what the terms share, and in one letter `factored("reals")` and `factored("complex")` go on to factors with a root or i in them. `roots()` and `complexRoots()` solve from the complete factoring, so a biquadratic, a cube root and a root of a root come out, and a factor that is never zero adds nothing. A form a check builds takes polynomials and exact numbers as its parts, so a second way hands its factors back as a product. Part 1 then had fourteen rows Fixed and eleven open. What the batch did not reach was refused with its reason and is noted under G12 and G21 in the detail: a root beside a letter (x⁴ + 1 over the reals, which the next batch closed with G05), roots that are not written with roots (x³ − 3x + 1), and a polynomial in several letters past a size.

The batch on letters and numbers as they print followed, the same day (G05, G41, A27). A polynomial takes π or a root as the number in front of a letter, so 4πx², (√3/4)s² and 3√2x are built, multiplied, put over one another in lowest terms, differentiated, factored with the shared number in front and solved to degree 2. A formula is solved for a letter with π in it, an asymptote stands at a root, and `factored("reals")` writes x⁴ + 1 as (x² − √2x + 1)(x² + √2x + 1). A Greek letter is a letter, typed `"\\theta"` or `"θ"`, and so is a letter with a number below it. A given written into math prints as the expression reads: a 1 in front of a letter is left out, a number below zero stands in brackets after a sign and before a power, and a 0 in front of a letter is reported. A kept value that is one number or one expression prints the same way. Part 1 then had seventeen rows Fixed and eight open. What the batch does not reach is noted under G05 and G41 in the detail: work done in whole numbers and fractions refuses a root or π beside a letter by name (roots past degree 2, factoring what is left once the shared number is out, long division, turning points, limits), and a kept value stays out of the problem's text.

The last batch of part 1 came on 2026-12-07: expressions that are not polynomials (G08, G10, G11, G13, G14, G19, G22 and the rest of G04). A check builds a sine, a log, eˣ, a power with the letter in it, a root of a letter and |x| as what they are, with `sin`, `ln`, `log`, `exp`, `E`, `pow`, `root` and `abs`, and they add, multiply, divide and simplify like polynomials: sin x cot x is cos x, √(12x³) is 2x√(3x), log₃ 5 stays exact. `.derivative()`, `.integral()` with its `+ C`, the exact area between two ends and `limit()` work on them, and each antiderivative is proved by its derivative before it is handed back. `solvedFor` undoes a power, a root, a log and a power with the letter in it, so A = πr² is solved for r and 2ˣ = 11 for x. `nthTerm` and `sigma` take a geometric sequence, and `Integral` and `Sigma` are an integral and a sum left as they are written. A stated answer matches in its usual writings and not as the question restated, as a decimal, or with something left to do. Part 1 has all twenty-five rows Fixed. What the batch does not reach is noted under each gap in the detail: no one call finds every zero of such a function exactly, an antiderivative past the methods it knows is refused by name, a check that gives cos 2x matches `\cos 2x` alone, and a complex number left in trigonometric form is still not built.

Part 12 was closed on 2026-12-07: checks that are right and were refused or sent back to be looked at (16 rows, and G64 of part 4 with them). The numbers a problem states are read in more of the ways a problem states them: a percent states its decimal and its growth factors, the name of a shape the number in it, a number said in several words is one number, fraction words go past tenths, and a number set in type as `x³`, `2½` or `12 500` is read. A pack in a language other than English and Spanish gives its own number words in `[number_words.<code>]`. What a check writes is read as the code it is: work inside a template counts, `1e-12` is one number and the end of a range is the number after its last. Text is compared with the room around its signs, the kind of minus and the dots of a.m. left out of account. A fact the math engine knows is looked up, and so checked, with `sides`, `polygon`, `solid` and `coin`; `significant` rounds to a number of figures; a polynomial takes an expression for its letter; a problem that asks for its one number in another form hands it back; and a worked example may be worded like a problem. Each rule has a test of what it must still stop. What is left of part 12, by design: a loop's count is looked at like any other number, and an answer stated `x = 5` against a number is told to return an `Equation`.

Part 7 was closed the same day: how an answer prints (16 rows). The key writes an answer the way its pack states it. That takes in the zeros a rounded number ends in (`4.0`, `6.10%`), commas at the thousands, any currency sign before or after the amount, whole dollars, cents and a price past the cent, a degree sign, and a list printed item by item in its form. A fraction whose writing is the answer is built as written, `Fraction(3, 4).over(12)` or `Mixed(2, 6, 10)`, and is matched as written; a stated fraction that is not in lowest terms no longer passes against a check that gives only its number. A unit agrees with its number (`{ one = "hour", other = "hours" }`, with the counts each language tells apart), a line break in a problem's words is kept, math in a picture's label is drawn with its signs (x², √3/2), and the plan page typesets a math answer. A pack whose language writes 1.234,5, or has digits of its own, says so in `[numbers.<code>]`: its text is read that way and the sheet, the key and the pictures print that way, each language of a sheet in its own. Arabic, Hebrew and their like are laid out from right to left. Found beside them and closed: a worked example's step printed a raw `{}`, and a problem that asks for several of its own numbers in another form ("write each as a decimal") was refused.

Part 6 was closed the same day too: one answer, in one form, in one language, for each problem (11 rows). A list a check builds is now stated in its order, where any order used to pass, and the lists the math engine works out as solutions (`roots()`, `zeros`, `mode()` and their like) are stated in any; `AnyOrder` says so for another. A problem that asks to solve an equation and states one of its two solutions is sent back to be looked at, and so is an inequality whose sign the check types itself; `greatest` and `least` refuse a tie. `choices` on a sheet with a grid are lettered, exactly one is the answer, and the key prints its letter. `[[problem.part]]` gives a problem parts (a), (b), (c) on one stem and one picture, each with its own answer and check. `[[problem.trap]]` names up to four known mistakes with the words for each. An answer that is a word is stated in each language and its check is run in each, with `language`; a word the problem gives is given in each; a unit in one language only is refused. `varies = true` has the check test an answer where many are right, against a list of wrong ones. `within` takes an answer that is about right. `look_for` goes on a checked problem. `{answer.1}` and `{answer.a}` put one thing of a list answer, or one part's answer, in its place on the key and its picture. `[[example]]` twice is two worked examples, and `[[example.method]]` is one problem solved two ways side by side. Each rule has a test of what it must still stop. What changed for a pack written before: a hand-built list of solutions needs `AnyOrder`, a trap that returns several mistakes as one list is refused in favour of a table for each, a unit is given in every language or none, and an id has no point in it.

Part 10 was closed the same day as well: guards that a wrong check gets past (9 rows, and what was left of a tenth). What only looks like work is no longer taken for it: adding 0, multiplying by 1, two typed texts joined, a number in another base, and work whose result the check never returns. `cross_check` and each trap are weighed for numbers the problem does not state, as `check` is, and a `cross_check` that is `check` again under other names or with a sum turned round is refused. Numbers in text a check writes are read. One digit of a stated number is no longer a stated number: a check has to take the whole number apart, or work the digit out. A scene's positions and sizes and a plane's ranges state nothing. The words of a problem name facts the math engine holds, 60 for minutes and hours, 5 for a nickel, and a check that never uses that number and puts another in its place is sent back; `known(16, "ounces in a pound")` names a fact, and a named fact the math engine holds is checked. On the key's picture every difference from the worksheet's is read, a number with its unit like a bare one, and a blank takes the answer, a kept value or a given. A text answer's capitals count where they are the meaning. `toFixed` is refused and the place a check rounds to is compared with the place its problem names. Each rule has a test of what it must still let through. What changed for a pack written before: a second way or a trap with a number worked out in someone's head now gets a `look`, and so does a key's picture with numbers nothing checked, so the kit's own samples had their second ways rewritten to work their numbers out.

Part 9 followed on 2026-12-07: the words, the picture and the check tied to one another (10 of 11 rows, and the eleventh narrowed). What the key's picture draws is compared with the answer where the answer is an inequality, a point, several points, a line, a curve or a list written into blanks, and a box plot with the data it is of. A picture that says other numbers than the words and that no check reads, a picture that prints the answer, a given nothing reads, two languages that state different numbers or units, a unit that is not the one asked for and a typed expression a sign away from the printed one are each sent back to be looked at; a strip that does not add up, an impossible triangle, a false right-angle mark, picture numbers added as text and a "color N" that is not the picture's N are refused. An expression or a statement of logic can be a given, read by `P(given.e)` and `Logic(given.s)`. A stated grade has to be the grade of a benchmark cited. The last row, a check that works out another problem than the words ask (G170), was closed on 2026-12-08 where the words name the operation: the check's answer is set beside what the two numbers give under each operation.

Part 13 was closed the same day: three places to run, one behaviour (14 rows). The command line now runs every check twice, as the computer runs it and in the interpreter that a page uses where it may not run code, and refuses a check that gives another answer, keeps another value or fails in one of the two. So a check that passes there gives the same key on every page. What a device does its own way is taken out of a check's hands. `Math` gives the correctly rounded number on every device. `random(seed)` gives the same numbers every time, and `Math.random` is refused. A date has no time zone and no now. A sort that compares with true or false, anything written the device's way, JavaScript newer than the interpreter reads, functions newer than some devices and names that only some places have are each refused, with what to write instead. The interpreter counts a check's turns and how deep it calls itself, so a check is stopped at the same place on a fast device and a slow one. A page carries the interpreter, so its answers are checked with no network; it gives each problem its own time, names one that never ends and still checks the rest; and where a viewer has no workers it checks in the page. Where nothing may run a check the page says the answers are unchecked, and where the typesetter cannot be loaded it says its math is not drawn. Drawing math still needs the network (G208).

Part 8a followed, still on 2026-12-07: graphs on the plane (21 of 22 rows; the related-rates diagrams of G137 are geometry and go with part 8b). A plane draws a curve from the math itself: a function of x with its breaks, its stretch and what stands at each end, an equation in x and y, a path traced as t goes on, a polar curve. It shades where inequalities hold and between two graphs, draws rectangles under a graph and a slope field, and its axes count in fractions, in π or in powers of ten and run to a billion. Six pictures are new: a line graph over named periods, a polar grid, a unit circle whose point the math engine works out, a normal curve with regions shaded, a sign chart whose signs the math engine works out, and x, y and z axes. A bar graph's scale can start above 0 with its break marked. Any of them can be one of the things to pick from or to match. The engine that reads a check reads the math of a picture, so a graph the page could not draw is refused where the answers are checked, and on the key `"{}"` in place of an expression draws the checked answer. Two kinds of answer these graphs ask for, which no row of the audit listed, were built with them: an inequality left as it is written, in one letter or several (`Inequality`), and the rule of a function in pieces (`Piecewise`), which was what G09 had left.

Part 8b followed, still on 2026-12-07: geometry diagrams and solids (all 18 rows, and G137 of part 8a). `geometry` is a diagram built step by step from its measures, with marks, names, lines against rays, circles and their parts, constructions, shaded regions with cut-outs and two figures at one scale; the math engine works every point out and refuses a mark or a label the drawing contradicts. A box takes any edges, small cubes, diagonals, water and other boxes joined to it. Solids gained the hemisphere, the frustum, pyramids and prisms on other bases, both slant heights, a lean, letters for measures, water, a flat cut with the shape it leaves, and two or three solids one on another or side by side at one scale. Four pictures are new: `cubes` with its views, `net`, `tiles` that the math engine tests for gaps and overlaps, and the cells about sites on a plane; a plane also turns a shaded region about a line, and a solid of slices stands on one. Five facts answer what these problems ask: `cut`, `building`, `folds`, `nearest` and `voronoi`.

Part 8c followed, still on 2026-12-07: data displays (all 12 rows). Three pictures are new: a `histogram` from the counts of its classes and their edges, by density where the classes differ in width; a `stem_leaf` plot built and sorted from the data, with its key, single or back to back; and a `gantt` chart of jobs, set out by the math engine from what each job waits on. A table has up to 13 rows of 13 cells and names on both sides. Bars stand for fractions, decimals, money and numbers below 0, are stacked into one or drawn as 100%, and carry a unit. Box plots mark their outliers and share a scale, line plots hold a few hundred values and stand one over another, a pictograph draws part of a picture, and a spinner has up to 12 parts of any sizes. A value marked as an outlier has to be one, and a box plot beside the list it draws is held to that list, outliers and whiskers included. `tests/fixtures/data_pack.toml` holds a worked example and nineteen problems on them.

Part 8d followed on 2026-12-08: diagrams of structure (all 8 rows). Eleven pictures are new, each set out by the math engine from what its check reads: `network`, of places and roads or of the jobs of a project; `venn`, with parts shaded; `chips` and `algebra_tiles`; `tree` and `factor_tree`; `mapping` and `machine`; `circuit`; `number_pyramid` and `pascal`. `match` takes two columns of numbers or expressions. The key's picture is worked out by the math engine: the shortest tree and the shortest way of a network, the jobs with no time to spare, the chance of each way through a tree, every brick of a pyramid, the lines between two columns. `Tree`, `Relation`, `Machine`, `bricks` and `pairing` are new facts, and `Logic` reads `xor`, `nand` and `nor`. A tree whose chances do not add up to 1, a machine or a circuit that shows what its rules do not give, and a pyramid whose bricks do not add up stop the pack, on the worksheet and on the key with the answer written in.

Part 8e followed on 2026-12-08: number and measurement models for the younger grades (all 21 rows). Number lines of times, with a unit, upright, double, with boxes and with 12 points whose names never collide; digital, 24-hour and a.m./p.m. clocks; coins without their value, of the dollar, the euro and the pound; rulers at their true size with a real thing along them, sixteenths and 30 units, and units laid end to end (`span`); wholes cut into grids, shapes and unequal parts, and hundredths; a `fraction_wall`; an `area_model` of numbers, expressions or fractions, or a lattice, whose cells the key works out; a `thermometer`, a `beaker`, a `dial`, a `balance` and a `calendar`, with `weekday`; `dice`, a `domino`, `fingers`, `beads`, a `cube_train`, numerals to `trace` and `growing` patterns; empty groups, paths that count back, patterns of numerals, written things and boxes to pick, open and curved figures; and higher caps for tallies, strips and scenes.

Part 8f was closed the same day: pictures that print wrong (L05, the last of its three rows). Where two or more colours a pack names tell things apart, each colour carries a texture of fine ink lines, dots or rings as well, so a black-and-white copy keeps the parts of a spinner, things by colour and shapes filled with a colour apart; `in_colour = true` leaves the textures off a sheet copied in colour.

Part 4 was closed the same day: answers that are a word, a judgment or a proof (all six open rows). The math engine decides the word itself: `Shape` names a shape from its corners or by name and counts its lines of symmetry exactly, `always` sets one kind of shape against another, `claim` and `divides` decide always, sometimes or never for polynomials and by trying cases as far as cases can go, `Pattern` finds a pattern's unit, what is missing and the one thing out of place, `image` moves points, `inference` and `follows` name and test an argument, and `study` and `sampling` name a study and a sample. A check that types always, sometimes or never itself is sent back. A proof is a table of statements and reasons that the math engine reads line by line, and a regular shape by name, its lines of symmetry, and a pattern's unit or mistake are drawn where the math engine finds them.

Part 11 was closed the same day: math on a page that no code reads (all nine rows). Every equation of numbers a page prints, in a problem's words, hints, steps and key, in an activity card, a page to print, a lesson plan's lines, a lesson and a story, is worked out once its given and kept values are written in, and one that does not hold is a `look`; a mistake shown on purpose is left alone where the pack says it is one, or in quotation marks. Its LaTeX is read for what MathJax cannot typeset, against the commands MathJax itself handles. An open problem's key is held to its words, and a check may keep what it shows. Cards to match and fair spinners are checked. A lesson or a story that would show something untrue stops before it plays, and `check_answers.mjs --lesson` and `--story` say so first. A few items given in a chat, with no page, are checked with `--items`, and create-enrichment, create-lesson and spot-the-thinking carry the checker. A plan's quick check takes givens, a picture and a unit.

Part 14 was closed the same day: sheets and settings the kit did not offer (all seven rows). Florida's thinking and reasoning practices and its Access Points are looked up, cited and shown on the map, and the reference follows the July 2025 edition of the standards. The sheets print on the printer's own paper, or the one a pack or a build names. One pack is written in up to four languages, and a page shows one or two of them. A picture says what it shows to a screen reader, never the answer, and a pack may write its own words for it. `sheet = "drill"` is a timed sheet of up to 100 short facts with a chart for the scores. A problem gives versions B to D with other numbers, each checked, and `--version` builds one. `build_page.py --students` builds a page to hand to students, with none of the answers on it, and `--on-screen` one to answer on screen, for practice.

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

The table below summarizes the open and closed gaps by category.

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
| G09 | Logic formulas, recursive formulas and set-builder notation as answers | Fixed | most sheets on the topic | high school |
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

No numbers led to the word, so a check that returned it was refused as only writing it down, while a table or a flag holding the assistant's own belief passed.

**Now:** all 6 open rows are closed, on 2026-12-08. The word comes from the math engine, which works it out from the shape, the claim, the pattern or the argument, and a proof is read line by line.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G01 | Answers that name or classify from definitions (shape hierarchy, cross-section, study type, sampling method, rule of inference) | Fixed: the math engine names it | most sheets on the topic | 3-12 |
| G154 | Proofs and written explanations | Fixed: a two-column proof is read line by line | most sheets on the topic | high school |
| G155 | A proof problem cannot carry a check of the fact it rests on | Fixed | most sheets on the topic | high school |
| G64 | No table of facts children take as known (coin values, sides of shapes, faces of solids, shape names) | Fixed | most sheets on the topic | PK-2 |
| G65 | Repeating patterns: next item, unit of repeat, broken pattern | Fixed | most sheets on the topic | PK-K |
| G66 | Naming shapes and counting lines of symmetry from a drawing | Fixed | most sheets on the topic | 2-5 |
| A18 | Universal claims: always, sometimes or never; true for every n? | Fixed: exact for polynomials | occasional | 3-12 (challenge sets), high school logic |

### 5. Standard methods the kit does not own

These can be worked out today, but each check has to carry the method itself, written by hand every time.

**Now:** each is a helper a check calls. The guide's table "Standard methods" lists them. Where two answers are equally right, as with a tied vote, the helper refuses and says so.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G56 | Systems of three linear equations and linear-programming vertices | Fixed | most sheets on the topic | high school |
| G59 | Normal-distribution probabilities and percentiles | Fixed | most sheets on the topic | high school |
| G58 | No statistics helpers (median, quartiles, mode, MAD, SD, r, regression) | Fixed | most sheets on the topic | 4-12 |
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

**Now:** every row is closed. A problem can give choices, lettered on the sheet, with the letter of the answer on the key; ask its question in parts, each checked on its own; name up to four known mistakes, each with what it leads to; state an answer that is a word in each language of the pack, and give a word in each; say that answers vary and have its check test one; take an answer that is about right; and say what to look for in an explanation beside a checked answer. A sheet shows one worked example or two, and an example can solve its problem two ways side by side. A list a check builds is stated in its order, and the things of a list answer go one at a time into the key's picture. What is left, by design, is under each gap in the detail: a check that compares by hand, with `?:`, still takes the first of two equal things; a part has no picture or hints of its own and cannot read another part's answer; and the check of a problem whose answers vary is tried only on the wrong answers its pack lists.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G165 | Answers whose order matters match in any order when the check returns a list | Fixed | most sheets on the topic | K-12 |
| G183 | Answers with several parts: a dropped root, a typed sign, a tie | Fixed | common | K-12 |
| G190 | Multiple-choice and select-all on worksheets | Fixed | common | 3-12 |
| G228 | Multi-part questions on one stem and one picture | Fixed | common | high school |
| G38 | A key picture cannot show an answer of more than one number | Fixed | common | PK-12 |
| G40 | Word answers in a two-language pack print in one language | Fixed | common | K-12 |
| L06 | Several known mistakes on one problem (diagnostic distractors) | Fixed | common | 3-12 |
| L07 | Solve and explain: a checked problem cannot say what to look for in the explanation | Fixed | common | K-12 |
| G37 | Problems with many right answers | Fixed | common | K-12 |
| G44 | Approximate answers with a tolerance (line of fit by eye, estimates, readings) | Fixed | common | K-12 |
| A29 | Two worked examples, or two methods side by side | Fixed | occasional | K-12 |

### 7. How an answer prints

show_as is a short list of forms. What a teacher expects to see on a key often differs from what it prints.

**Now:** every row is closed. The key prints an answer the way its pack states it: the places it is stated to, the commas at its thousands, the sign of its money and whether it has cents, a degree sign, and a list item by item. A fraction whose writing is the answer is built by the check as `Fraction` or `Mixed`, and a stated fraction that is not in lowest terms is refused against a check that gives only its number. A unit has a word for each count, a line break is kept, math in a picture's label is drawn with its signs, and the plan page typesets its answer. A pack says how its language writes numbers in `[numbers.<code>]`, and a language written from right to left is laid out that way. Where the key's picture takes a number, only the answer, `{}`, is drawn from; a kept value there is typed, and since part 10 the checks hold a number typed on the key's picture to the answer and to the values the check kept (G195).

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G172 | Fractions whose written form is the answer print reduced; unsimplified or wrong-denominator answers pass | Fixed | most sheets on the topic | 3-7 |
| G30 | Thousands separators: money and decimals ≥ 1,000 and 4-digit integers print without commas | Fixed | most sheets on the topic | 3-12 |
| G31 | Currencies other than dollars, and amounts in cents | Fixed | most sheets on the topic | 1-12 |
| G32 | Angle answers with a degree sign | Fixed | most sheets on the topic | 4-12 |
| A19 | Money in whole dollars prints with cents ($35.00) | Fixed | common | 1-5 |
| G175 | Percent and cents scale: an answer stated as 40 prints 4000%, cents print as dollars | Fixed | common | 6-8 |
| G176 | With no show\_as, decimals and money print as fractions and mixed numbers as improper | Fixed | common | 3-8 |
| G187 | {given.name} in a picture label prints raw | Fixed | common | 2-12 |
| G191 | Hand-built LaTeX without show\_as = "math" confirms and prints raw code | Fixed | common | 4-12 |
| G192 | Plain-text √3/2 prints as √ beside a stacked 3/2 | Fixed | common | high school |
| G35 | Rounded decimals and percents lose trailing zeros | Fixed | common | 4-12 |
| G34 | List answers ignore show\_as: money, percents, decimals, mixed numbers and fractions print as typed | Fixed | common | 3-12 |
| G195 | {kept.name} in a key picture prints literally | Fixed: a label prints it, and a number typed where the picture takes one is held to it | occasional | high school |
| G47 | Money to a fraction of a cent (unit prices) | Fixed | occasional | 6-12 |
| G50 | Lesson-plan page prints a math answer as raw LaTeX | Fixed | occasional | 8-12 |
| A09 | Answer unit word does not agree with the number (1 hours) | Fixed | occasional | K-12 |
| A10, A22 | Right-to-left languages and non-Latin digits | Fixed | occasional | K-12 |
| G45 | Decimal comma | Fixed | occasional | 3-12 |
| G49 | Math in picture labels: key labels print raw LaTeX, SVG labels cannot typeset | Fixed | occasional | 8-12 |
| L14 | Line breaks in a problem's text are lost | Fixed | occasional | 3-12 |
| G51 | Terminating decimals over 12 places refused as not exact | Fixed | rare | 8 |

### 8a. Pictures: graphs on the plane

The plane draws points, segments, lines, polynomial curves up to degree 4 and straight pieces through points.

**Now:** all 22 rows are closed, on 2026-12-07. The related-rates diagrams (G137) are geometry diagrams, and were closed with part 8b.

A plane draws a curve from the math itself. `fn` is a function of x: the math engine traces it, breaks it where it has no value or jumps, and cuts it to a stretch with `from`, `to` and what stands at each end (`"open"`, `"closed"`, `"arrow"`). `relation` is an equation in x and y, a circle or a hyperbola. `x` and `y` with `t` are a path, with arrows for the way it is traced, and `r` is a polar curve. A polynomial goes to degree 11, and a plane holds 8 curves, 8 lines, 12 rays, 40 segments and 60 points. A point is filled or hollow; a segment, a ray, a line and a curve are solid or dashed, a segment can end in an arrowhead or a dot, and each can carry a name, which the math engine sets beside it clear of the other lines. `shade` fills where inequalities hold, with the edge of < and > dashed, or between two graphs: with no ends given, the region the two close in. `rectangles` draws up to 50 rectangles or trapezoids under a graph, and `slope_field` a mark at every crossing of the grid. An axis counts in fractions, in π or in powers of ten and runs to a billion, and a plane of few steps is drawn large enough to read.

Six pictures are new: `line_graph` over named periods, with up to three lines, a gap for a value the student plots and a scale that can start above 0; `polar`, a grid with points and curves; `unit_circle`, one angle or up to 16, with the exact coordinates of each point worked out by the math engine; `normal_curve` with regions shaded and labelled; `sign_chart`, whose signs the math engine works out, with a hollow dot where the expression has no value and arrows that rise and fall; and `space`, x, y and z axes with points and vectors. A bar graph's scale can start above 0 with its break marked, and its bars reach a billion. A number line shades the whole of itself with `shade = [["all"]]`. Any picture but a box, a pick, a match and a pattern can be one of the things in a `pick` or a `match`, drawn small enough for two side by side.

The math in a picture is read by the engine that reads a check, on the command line and in the page. An expression that cannot be read, a curve none of which lies on its plane, a region that is nowhere on it and a sign chart that leaves out a number where the sign changes are refused, in a problem's picture, on the key, inside a pick, on an open problem and on a piece to print. On the key, `"{}"` in place of an expression draws the checked answer itself (`curves = [{ fn = "{}" }]`, `relation`, `where`, and the `at` of a sign chart), and a graph or a region typed there by hand is compared with the answer place by place. A curve drawn from `fn` beside a graph the words print is that graph, or gets a `look`. An expression of a picture states no numbers: a check that is about the graph reads it, `P(figure.curves[0].fn)`.

Two kinds of answer that these graphs ask for were built with them. Neither was a row of the audit. `Inequality(left, sign, right)` is an inequality left as it is written, in one letter or several: the answer to "write an inequality", and the one a shaded region stands for. It matches however it is arranged and never turned round, a system is a list of them, and the key shades it with `where = ["{}"]`. `Piecewise([rule, where it holds], ...)` is the rule of a function in pieces, stated as cases or in a line with its pieces in any order. That was what G09 had left.

Limits. An axis has at most 20 steps. The curves of a plane are one colour, told apart by dashes and names, and there is no legend box. A name too long for a small plane is written outside it, beside the end of its curve. A region shaded with `between` is not compared with an answer, since no kind of answer is an area drawn. The pictures were looked at in Chrome only.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G80 | Open (hollow) dots and pieces on a restricted domain (piecewise, step, holes, jumps, rays) | Fixed | most sheets on the topic | 8-12 |
| G82 | Shaded regions on a plane (two-variable inequalities, systems, feasible regions) | Fixed | most sheets on the topic | high school |
| G86 | Normal curves with a shaded region | Fixed | most sheets on the topic | high school |
| G89 | Parametric curves with direction of motion | Fixed | most sheets on the topic | high school |
| G79 | Curves that are not polynomials of degree ≤ 4 (rational, radical, exponential, trig, circles, conics, semicircles, degree 5+) | Fixed | most sheets on the topic | high school |
| G81 | Dashed lines and curves on a plane (asymptotes, strict boundaries, pre-image vs image) | Fixed | most sheets on the topic | 8-12 |
| G83 | Shaded area under or between curves | Fixed | most sheets on the topic | high school |
| G84 | Riemann and trapezoid rectangles (more than 5, unfilled) | Fixed: up to 50, filled | most sheets on the topic | high school |
| G85 | Slope fields | Fixed | most sheets on the topic | high school |
| G87 | Vectors as arrows on a coordinate plane (sums, scalar multiples, 3D axes) | Fixed | most sheets on the topic | high school |
| G88 | Polar grids and polar curves | Fixed | most sheets on the topic | high school |
| G90 | Unit circle with an angle in standard position | Fixed: the math engine works out the point | most sheets on the topic | high school |
| G130 | Fractional, π-labelled or small-range plane scales | Fixed | common | 5-12 |
| G132 | Scatter plots with more than 12 points | Fixed: up to 60 points | common | 8-12 |
| G133 | Names, legends and more than three curves on a plane | Fixed: a name beside each of up to 8 curves; one colour, no legend box | common | high school |
| G138 | Line graphs with named periods on the axis (months, days, years) | Fixed | common | 3-12 |
| G128 | Choosing among several graphs (which is f', which scatter plot has r = -0.9) | Fixed | common | 8-12 |
| G129 | Sign charts for derivative tests | Fixed: the math engine works the signs out | common | high school |
| G131 | Plane axes beyond ±1000 (years, money, population) | Fixed: ends to a billion; still at most 20 steps along an axis | common | 5-12 |
| G137 | Related-rates diagrams (ladder, shadow, water level in a cone) | Fixed, with part 8b | common | high school |
| A03 | Logarithmic-scale axes (semi-log and log-log plots) | Fixed | occasional | high school (AP Precalculus, IB AI) |
| G141 | Graphs whose scale does not start at zero (truncated axes) | Fixed | occasional | 6-12 |

### 8b. Pictures: geometry diagrams and solids

Shapes are drawn from their corners and five solids from their measures. Marks, constructions, circle parts and most solids can only be placed by hand in a scene, where nothing checks them against the numbers.

**Now:** all 18 rows are closed, on 2026-12-07, and with them the related-rates diagrams of part 8a (G137).

`geometry` is a diagram built step by step from its measures. A triangle comes from three sides, two sides and their angle, or a side and two angles; a regular polygon from a side or a radius; a point from where it is, how far and which way from another, the middle of two, the foot of a perpendicular, where lines or circles meet, a place on a circle or where a tangent touches. Segments, rays and lines are told apart, and a diagram carries ticks for equal sides, arrows for parallel ones, right-angle squares, angle arcs with their sizes, names beside the points, circles with chords, arcs, sectors and the arcs of a compass, and regions filled with shapes cut out of them. The math engine works every point out, draws all of it at one scale, and holds each mark and each label that is a number to what is drawn: a right-angle mark on an angle of 53°, ticks on sides that are not equal, or 5 cm written on a side drawn 4 long beside one marked 3 cm, is refused. `to_scale = false` says a diagram is a sketch.

A `box` takes any edges, a fraction, a decimal, a number up to 10000, a letter or `"?"` for any one of them, with a unit; small cubes packed into it (`cube = "1/2"`); the line through it and the one across its floor; water to a depth; and two or three boxes joined side by side or one on another. A `solid` is also a hemisphere, a frustum, a pyramid on a regular base of 3, 5, 6 or 8 sides or with both slant heights, and a prism on any triangle, on a trapezoid or standing on a regular base. A solid can lean (`oblique`), stand on its tip (`flip`), take letters for its measures, hold water, and be cut by a flat sheet, with the shape the cut leaves drawn on it. Two or three solids stand one on another (`stack`) or side by side at one scale (`row`).

Four pictures are new beside `geometry`. `cubes` is a solid of unit cubes by its layout, drawn joined on the slant of isometric paper, and each of its views. `net` lays the faces of a box, a cube, a cylinder, a cone, a pyramid or a prism flat from the solid's own measures, or draws squares joined edge to edge. `tiles` sets pattern blocks and tangram pieces side by side, and the math engine refuses tiles that overlap, leave a gap or do not join into one shape. A plane draws the cell about each of its points (`cells = true`), and turns what is shaded about a line (`revolve`), with the rims, a slice and a shell; a `solid` of `slices` stands on a region with every slice across it one shape.

What a problem asks of these, a check looks up or works out: `cut(figure)` is the shape a cut leaves; `building(figure.cubes)` counts the cubes, the squares on the outside and each view; `folds(figure.net)` says whether squares fold into a cube; `nearest(figure.points, place)` is the nearest site and `voronoi(figure.points).vertices` the corners of the cells, exactly.

Limits. A cut is level with the base, square to it through the middle, or slanted on a cylinder, a cone, a frustum or a sphere: any other cut is drawn by hand. A solid of slices has four shapes of slice. A net of a pyramid is on a square, a rectangle or a regular base of 3, 5 or 6 sides, and a prism's is on a triangle. The solids of unit cubes are stacks: no cube hangs in the air. The pictures were looked at in Chrome only.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G103 | Solids of revolution, washers and known-cross-section solids | Fixed: a region turned about a line, and four shapes of slice | most sheets on the topic | high school |
| G94 | Marks on polygons: angle arcs and sizes, vertex names, equal-side ticks, parallel arrows, right-angle squares, lines vs rays | Fixed | most sheets on the topic | 3-12 |
| G100 | Rectangular prisms with fraction, decimal or large edges, units, or an unknown length | Fixed | most sheets on the topic | 5-6 |
| G101 | Nets of solids | Fixed | most sheets on the topic | 5-7 |
| G102 | Cross-sections of solids | Fixed: level with the base, square to it through the middle, or slanted on a round solid | most sheets on the topic | high school |
| G95 | Angle diagrams from measures (intersecting lines, parallels and a transversal, exterior angles) | Fixed | most sheets on the topic | 7-12 |
| G96 | A 2-D circle with radius, chords, tangents, inscribed angles, sectors; composites with semicircles | Fixed | most sheets on the topic | 7-12 |
| G97 | Compass and straightedge constructions | Fixed | most sheets on the topic | high school |
| G117 | Solids beyond cylinder, cone, sphere, square pyramid and isosceles triangular prism | Fixed | common | 5-12 |
| G123 | Composing and decomposing shapes (pattern blocks, tangrams) | Fixed | common | PK-1 |
| G114 | Polygons from side lengths or angles; regular polygons | Fixed | common | 6-12 |
| G115 | Two figures at one scale (similar figures, dilations, similar solids) | Fixed | common | 7-12 |
| G116 | Shaded flat regions (sector, segment, ring, square minus circle, cut-outs) | Fixed | common | 6-12 |
| G145 | A box with its space diagonal | Fixed | occasional | 8-12 |
| A04 | Solids built from unit cubes that are not boxes, and their plan and elevation views | Fixed: up to 6 by 6 spots, 6 cubes high | occasional | 3-8 |
| A05 | Containers partly filled with liquid (water level in a tank or cylinder) | Fixed | occasional | 5-8 (Singapore P5-P6 heavily) |
| G144 | Pyramid and prism pictures lack measures for surface area | Fixed | occasional | 6-7 |
| A08 | Voronoi diagrams | Fixed: up to 12 sites | rare | high school (IB Applications and Interpretation) |

### 8c. Pictures: data displays

Bar graphs, line plots, circle graphs, box plots, pictographs and tables are drawn from their data, within fixed limits.

**Now:** all 12 rows are closed, on 2026-12-07.

Three pictures are new. `histogram` is drawn from the counts of its classes and their `edges`, up to 20 classes with each edge named under the scale; with `density = true` the classes can differ in width and a bar's area is its count; `""` leaves a bar for the student, which the key draws as tall as the answer. `stem_leaf` is built from the data: the math engine sorts it, sets each leaf beside its stem, and writes the key under the plot (`3 | 4 = 34`); `leaf` says what a leaf counts, and two lists stand back to back. `gantt` draws a bar for each job from its start to its end; jobs given as `Schedule` takes them, `"B 2 A"`, are set out by the math engine, each as soon as it can start, and `critical = true` marks those with no time to spare.

The pictures there were take more. A `table` has up to 13 rows of 13 cells and can name its rows and its columns both (`headers = "both"`). A bar of a `bar_graph` stands for any number: a fraction, a decimal, money with cents, or a number below 0, which hangs from the line at 0; `unit` goes with every number of the scale; `stacked = true` sets the numbers of a name one on another, up to four, and `share = true` draws every such bar as 100%. A `circle_graph` takes any numbers above 0 and a `unit`. A `box_plot` marks its `outliers` as dots beyond the whiskers, and two to four box plots share one scale with `names`. A `line_plot` takes 300 values, 40 over one number and 60 steps, and two or three plots stand each over its own copy of the scale. A `pictograph` draws a quarter, a half or three quarters of a picture. A `spinner` has up to 12 parts, equal or of the `sizes` given.

The math engine holds these to their data where it can. A value marked as an outlier has to be one, by the quartiles the plot shows, and a whisker has to stop short of the outliers. A box plot beside a list the problem gives is that list's: its quartiles, the ends of its whiskers (`Data(list).whiskers()`, new) and its outliers, and each of several plots is compared with its own list. A histogram of classes of unequal width is refused without `density`. Jobs that wait on each other in a ring, or on a job that is not there, are refused.

Limits. A stem-and-leaf plot has up to 15 stems and 20 leaves to a stem on one side, and its values are whole numbers of leaves from 0 up. A circle graph still has 2 to 8 parts, and a bar graph 2 to 8 names. A chart of jobs does not draw arrows from a job to the ones that wait on it: the words say which waits on which. The pictures were looked at in Chrome only.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G91 | Two distributions on one scale (parallel box plots, double dot plots, back-to-back) | Fixed: two to four box plots, two or three line plots, two lists back to back | most sheets on the topic | 6-12 |
| G110 | Tables longer than 6 rows or wider than 10 cells | Fixed: up to 13 rows of 13 cells | common | 3-12 |
| G134 | Dot plots of large or wide data sets (simulations) | Fixed: up to 300 values, 40 over one number, 60 steps | common | 6-12 |
| G135 | Box plots with outliers marked | Fixed | common | 6-12 |
| G108 | Bar and circle-graph values must be whole numbers 0-10,000 (decimals, cents, negatives, relative frequency, probability) | Fixed | common | 3-12 |
| G109 | Histograms with more than 8 bins or labelled bin edges | Fixed: up to 20 classes | common | 6-12 |
| G111 | Stem-and-leaf plots | Fixed | common | 4-12 |
| G125 | Segmented (stacked or 100%) bar graphs | Fixed | common | high school |
| G126 | Gantt charts (bars that start after zero) | Fixed: up to 12 jobs | common | high school |
| G136 | Scaled pictographs with part of a picture | Fixed: a quarter, a half or three quarters of a picture | common | 3 |
| A02 | Histograms with unequal class widths (frequency density) | Fixed | occasional | high school (UK GCSE, IB) |
| G142 | Spinners with more than 8 or unequal parts | Fixed: up to 12 parts | occasional | 6-12 |

### 8d. Pictures: diagrams of structure

Sets, networks, trees, mappings and tiles had no picture of their own.

**Now:** all 8 rows are closed, on 2026-12-08.

Eleven pictures are new, and each is set out by the math engine from what its check reads, so nothing in it is placed by hand. `network` draws places and the roads between them with their lengths, as a check gives them to `Network`, with one-way roads as `arrows`; with `as = "jobs"` it is a project, a box for each job with its time and an arrow from each job it waits on, as `Schedule` takes them. `venn` draws two or three sets with what each part holds `inside`, and shades the parts a statement names (`shade = "(A or B) and not C"`), the lens of two sets among them. `chips` draws chips of the two signs, and `algebra_tiles` the squares, strips and units of an expression, the two sides of an equation on a mat, or two factors along the edges of a rectangle with the tiles of their product inside. `tree` draws the branches of what can happen with the chance on each; `factor_tree` splits a number down to its primes. `mapping` writes each input and each output once and draws an arrow for each pair; `machine` is a box for each rule, with what goes in and what comes out. `circuit` draws a gate for each sign of a statement and wires them as the statement is put together. `number_pyramid` stacks bricks, each the sum of the two under it, and `pascal` draws Pascal's triangle. And `match` takes two columns of numbers or expressions with `as = "text"`.

The key's picture is worked out by the math engine. `highlight = "tree"` draws the shortest tree of a network heavy and `shortest = ["A", "E"]` the shortest way, both found by the page; `critical = true` marks the jobs with no time to spare; `ends = true` writes the chance of each whole way through a tree at its end; `pairs` rings zero pairs; `solved = true` writes in every brick; and the lines between two columns are drawn from the checked answer.

Five facts are new, for a check that reads these: `Tree(figure.tree)` gives the chance of a way through or of every way a rule picks; `Relation(figure.mapping)` says whether pairs are a function or one to one, with their domain and range; `Machine(figure.machine)` runs rules forwards and backwards, on a number or on a letter; `bricks(figure.number_pyramid)` works out every brick; and `pairing(figure.match)` joins each thing to the one equal to it, as a number or as an expression. `Logic` reads `xor`, `nand` and `nor`, and takes 1 and 0 as true and false.

The math engine holds these to their own rules. The chances from one point of a tree add up to 1. What a machine shows going in and coming out is what its rules give. A circuit that shows its output shows what its gates give for the inputs shown. No brick of a pyramid differs from the sum of the two under it. A road, a place, a set or a part that a setting names is one the diagram has. On a key, a diagram that writes the answer (`"{}"`) in a brick, on a branch or by a machine or a circuit is read with the answer in it, so an answer the diagram does not bear out stops the pack, and bricks a key types in are held to the pyramid.

Limits. A network has up to 12 places and 24 roads, and its places stand round a circle unless `places` says where; a project has up to 12 jobs, 7 in a chain. A Venn diagram has two or three sets, and nothing adds up what its parts hold: the check does. There are up to 20 chips of a sign; 4 squares, 10 strips and 20 units; a tree of 4 stages and 16 ends; a factor tree of a number from 4 to 100000; 12 pairs and 8 different things on a side of a mapping; 4 rules and 6 rows of a machine; 8 inputs and 5 gates in a row; 6 rows of bricks and 13 of Pascal's triangle; and 2 to 8 things of up to 30 characters to match. A circuit has no gate for if-then: the statement is written with the signs it has gates for. Where a key's picture changes a number of the worksheet's to another the problem states, nothing asks about it, as with every picture. The pictures were looked at in Chrome only.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G93 | Vertex-edge graphs and networks (weighted, directed, project networks) | Fixed: up to 12 places and 24 roads, or 12 jobs | most sheets on the topic | high school |
| G92 | Venn and Carroll diagrams (counts, shaded regions, sorting) | Fixed: two or three sets | most sheets on the topic | K-12 |
| A06 | Algebra tiles, integer chips and equation mats | Fixed | common | 6-9 |
| A28 | Matching columns of math items (expressions, equations, values) on a worksheet | Fixed: 2 to 8 things a side | common | 3-12 |
| G112 | Tree diagrams (probability trees, factor trees, rooted and decision trees) | Fixed: up to 4 stages and 16 ends | common | 6-12 |
| G113 | Mapping diagrams and function machines | Fixed | common | 7-12 |
| G127 | Logic circuit diagrams | Fixed: up to 8 inputs | common | high school |
| A07, A21 | Staggered number layouts: number pyramids, Pascal's triangle, addition triangles | Fixed: up to 6 rows of bricks, 13 of Pascal's triangle | occasional | 1-5 and high school |

### 8e. Pictures: number and measurement models for the younger grades

The young sheets drew a good deal. These were the models, tools and limits they stopped at.

**Now:** all 21 rows are closed, on 2026-12-08.

Every picture here is set out by the math engine from numbers a check reads, so nothing in it is placed by hand. A number line runs from one time to another and writes each tick as a time, on a 12-hour clock or a 24-hour one; writes a `unit` with every number, money as money; stands `upright`; leaves a `blank` box for a number, which the key fills; has a second scale along the same ticks with `double`, `double_labels`, `double_unit` and `names`; takes 12 points; and sets names that would collide out in a row over their dots, with a thin line to each. A clock writes a.m. or p.m. under its face, stands its hands for a 24-hour time, and is a display with `as = "digital"`. Coins are drawn in proportion and in their metal, with no value on them when `values = false`, and the half dollar, the dollar coin and the coins and notes of the euro and the pound come in with `currency`. A ruler marks sixteenths, reaches 30 units, lays a real thing along its edge with `as`, and prints at its true size with `life_size`, which a young sheet does not enlarge. `span` lays units end to end under a thing, as many as it is long. `shaded` cuts a whole into a `grid`, a shape of 3 to 8 equal sides or `unequal` parts, and takes a decimal or a percent as tenths or hundredths. `fraction_wall`, `area_model`, `thermometer`, `beaker`, `dial`, `balance`, `calendar`, `dice`, `domino`, `fingers`, `beads`, `cube_train`, `trace` and `growing` are new pictures. A group of `objects` can be 0, an empty plate; a `path` counts on or back from any number by any step; a `pattern` can be numerals; something written, `{ label = "three" }`, and a box can be a thing to pick or to match; and a `shape` can be `open` or `curved`.

The key's picture is worked out by the math engine. An area model's cells are its products, of numbers, decimals, mixed numbers or expressions, and a lattice's digits and product; the boxes of a number line and the numbers left out of a path are filled in; and two fractions are a square cut both ways with the part they share ringed. A worksheet leaves them for the student.

Two facts are new: `weekday(figure.calendar, 12)` or `weekday("2027-03-12")` gives the day of the week, and a time's `.as("24")` and `.as("12")` write it on the other clock. `coin` knows the half dollar, the dollar coin and the coins of the euro and the pound, so a check adds up any picture of coins.

Limits. A ruler is at its true size up to 6 inches or 15 centimetres, and only when the sheet is printed at 100%. Coins are of three moneys. A shape cut from its middle has 3 to 8 sides, cut into parts that divide twice its sides. An area model has up to 4 parts a side and a lattice up to 4 digits a number; a square cut for two fractions has at most 12 parts each way. A tool that is read has a scale of at most 20 steps and 100 small marks. A calendar is of a year from 1600 to 2999, or of 28 to 31 days. A numeral to trace has its strokes for 0 to 9 only; any other character is its outline in dots. The new pictures were looked at in Chrome only.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G98 | Measuring length: nothing life-size, units laid end to end placed by hand | Fixed: a ruler at its true size up to 6 in or 15 cm | most sheets on the topic | PK-2 |
| G99 | Coins drawn with their value written on them, US coins only | Fixed: the dollar, the euro and the pound | most sheets on the topic | 1-2 |
| G106 | Vertical number lines | Fixed | common | PK-7 |
| G104 | Time pictures beyond a 12-hour analog face (digital, 24-hour, a.m./p.m., time number line, time as a choice) | Fixed | common | 1-4 |
| G105 | Measuring tools other than ruler, clock and protractor (thermometer, beaker, scale, balance, hanger) | Fixed | common | PK-7 |
| G107 | Double number lines and number lines labelled with money | Fixed | common | 2-7 |
| G118 | Equal parts in other arrangements and unequal parts as non-examples | Fixed: shapes of 3 to 8 equal sides | common | 1-3 |
| G119 | Hundredths grids (10 × 10) for decimals and percents | Fixed | common | 4-7 |
| G120 | Area models (partial products, fraction × fraction, binomials, lattice) | Fixed: up to 4 parts a side; a lattice of up to 4 digits | common | 3-12 |
| G124 | Tracing numerals and shapes | Fixed: the digits 0 to 9, and any other character in outline | common | PK-K |
| G140 | Number-line labels collide for nearby points | Fixed | occasional | 7-8 |
| A20 | Fraction walls: more than four fraction bars on one picture | Fixed: up to 12 rows, 16 parts a row | occasional | 3-4 |
| G139 | Number lines with more than 6 points | Fixed: up to 12 points | occasional | 6-7 |
| G143 | Calendars | Fixed | occasional | K-2 |
| G147 | An empty group (zero objects) | Fixed | occasional | K |
| G148 | Number sequences other than counting up by ones (counting back, numeral patterns) | Fixed | occasional | PK-2 |
| G149 | Dot dice, dominoes, fingers, bead strings, cube trains | Fixed | occasional | PK-1 |
| G150 | Open figures and curved-sided shapes to sort | Fixed | occasional | PK-2 |
| G151 | Young pictures that cannot be choices or matched (number lines, rulers, pyramids, boxes, words) | Fixed | occasional | PK-2 |
| G152 | Growing patterns of tiles | Fixed: up to 6 figures of 10 columns of 10 | occasional | 3-5 |
| G153 | Other picture caps (ten frames 20, tally 30, coins 12, rulers 20 units without 1/16, strips 3 rows, scenes 40 parts) | Fixed: tally 60, strips 6 rows, scenes 80 parts, rulers 30 units and 320 marks | occasional | K-8 |

### 8f. Pictures that print wrong

Faults in what was drawn.

**Now:** all 3 rows are closed, on 2026-12-08.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G171, L01 | Fills are dropped: coloured circles, squares, ovals, hearts, two-colour counters, bond circles, dots and scene circles print unfilled | Fixed | most sheets on the topic | PK-12 |
| G182 | Number lines labelled 'all' that reach 10,000 break the page | Fixed | common | 3-5 |
| L05 | Pictures that tell things apart only by colour are lost on a black-and-white copy | Fixed: unless the sheet is copied in colour | common | PK-7 |

### 9. The text, the picture and the check are not tied to one another

A check proves that some code gives the stated answer. Nothing compares what the code works out with what the text asks, what the picture shows, or what the second language says.

**Now:** ten of the eleven rows are closed, and the eleventh is narrowed. The key's picture is set beside the answer: a ray it shades is the inequality, a point it plots is the point, the lines it draws pass through it, a line or a curve is the equation, the corners of a figure moved are the answer's points, a box plot is the five numbers of the data, and a list answer written into blanks is in its order. A picture is set beside the words: one that shows other numbers than the words state has to be read or used by a check, one that prints the answer is asked for a `"?"`, and a strip whose parts do not add up, a triangle no sides can make and a right-angle mark that is not one are refused. A number a picture writes as text and a check adds as text is refused. A given no check reads is asked about, and `extra(given.name)` says it is there to be left out. An expression is given once, `e = "3(2x - 4) + 5x"`: the text prints it and `P(given.e)` reads it, and a check that types one a sign away from the one printed is asked about. Two languages state the same numbers, print the same givens and give each amount the same unit. The unit of an answer is the one the question asks for, square for an area. The words of "color 3 apples" say the picture's 3. A stated grade is the grade of a benchmark the pack or the plan cites, and the validator prints each benchmark in short to be read against the problems.

The words are read for the operation they ask (G170), closed on 2026-12-08. Where the words of a problem of two numbers name what to do with them, the check's answer is set beside their sum, difference, product and quotient, and an answer that comes from another operation than the one named is a `look` that names both and gives the right result. The words read are "3 rows of 4", "each" with "in all", "times as many", "how many more", "how much longer", "left", "shared equally", "in each", "teams of 4" with "how many teams", "how many times", and the area or the perimeter of a figure of two measures, in English and in Spanish; a plan's quick check is read the same way. "3 rows of 4 seats" with a check that adds is sent back: `The en words ask for a product ("3 rows of 4"), and the check's answer, 7, is the sum of 3 and 4. Their product is 12.` What words alone cannot say is left as it was and told plainly: a problem of several steps, or one whose words name no operation, is held by the second way of working, which a challenge problem must give, and by the writer, and the guide says so.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G164 | Key pictures with several values, or answers shown by position or shape, are typed by hand and not compared with the answer | Fixed; a kept value where the key's picture takes a number is G195 | most sheets on the topic | PK-12 |
| G166 | A picture's numbers, labels and marks are not tied to the text, the givens, the check or the drawing | Fixed, but for how true to scale a drawing is | most sheets on the topic | K-12 |
| G167 | Expressions and equations printed in the problem are not tied to the one the check uses | Fixed | most sheets on the topic | 6-12 |
| G170 | A check that works out a different problem from its text | Fixed where the words name the operation; a problem of several steps is held by the second way | most sheets on the topic | K-12 |
| G162 | Benchmarks, grade, level and form are not compared with the problems | Fixed for the grade; the rest is printed for a person to read | common | PK-12 |
| G181 | Numbers in a number bond, table or strip label reach the check as text | Fixed | common | PK-8 |
| G184 | A given or picture the check never reads | Fixed | common | 3-12 |
| G185 | Second-language text is not compared with the first | Fixed for numbers, givens and units; meaning is read by a person | common | PK-12 |
| G186 | Units are free text, never compared with the question | Fixed for the units the math engine knows | common | 3-8 |
| G189 | The number in a 'color N things' direction is not tied to the picture | Fixed | common | PK-K |
| L04 | A worksheet picture that shows the answer is not caught | Fixed where the picture writes the answer; a value only drawn is not read | common | K-12 |
| G174 | Data sets cannot be givens, so the check retypes them and a slip passes | Fixed | common | 6-12 |

### 10. Guards that a wrong check gets past

The rule against writing the answer down and the warning about unstated numbers read the code's words and numbers one by one. Each has ways through.

**Now:** every row is closed. A check that adds 0, multiplies by 1, joins two typed texts or works something out and returns something else is the answer written down, and is refused; a second way that is the first one again is refused too. Every number a check, a second way or a trap writes is read, in text, in a template, in another base and as the length of something typed out. A stated number states itself, and its digits only to a check that takes it apart whole; a picture states what it writes and shows, and not where its things are drawn. A problem that names two units, or a coin, has their fact in it, and a check that puts another number there is asked about it; a known fact can say which fact it is, and one the math engine holds is checked. Every place the key's picture differs from the worksheet's is read, with a sign or a unit or without, and a blank is filled by the answer, a kept value or a given only. Capitals count in a name of one letter and inside a word. `toFixed` is refused, and a check that rounds to another place than its problem names is asked. What no reading of the code can close is under each gap in the detail: a check can still return a stated number behind a real sum, and a fact the math engine has no table for is the pack's word. The second way of working, required on a challenge problem, is what stands behind those.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G168 | Any operation passes the 'only writes the answer down' guard (decoy sums, + 0, reading a part, gluing string literals) | Fixed | most sheets on the topic | K-12 |
| G169 | cross\_check and trap can be typed by hand, are not linted, and stretch problems need none | Fixed | most sheets on the topic | 3-12 |
| G173 | Numbers the lint does not see: inside string literals, template literals, hex or binary | Fixed | common | all |
| G177 | Rounding outside rounded() passes misrounded answers, and the rounding place is not compared with the text | Fixed | common | 2-12 |
| G178 | Conversion factors and known facts: 2, powers of ten and anything in known() are never questioned | Fixed | common | 3-7 |
| G179 | The lint counts every digit and place-value part of a stated number as stated | Fixed | common | K-12 |
| G180 | Layout numbers in a picture count as stated and silence look | Fixed | common | K-12 |
| G188 | A typed key number with a unit or degree sign escapes the key guard | Fixed | common | 6-12 |
| G193 | Whole numbers above 2^53 from plain JavaScript arithmetic are taken as exact | Fixed | occasional | 6-12 |
| G194 | The page shows a pack flagged 'look' as fully confirmed | Fixed | occasional | K-12 |
| G196 | A single typed key number passes when it is any stated number, 0, 1, 2 or a power of ten | Fixed | occasional | 2-8 |
| L02 | Dates written with a slash are read as fractions | Fixed where the answer is the date | occasional | 3-5, financial literacy |
| L03 | Misspelled or unknown pack and problem fields are ignored without a word | Fixed | occasional | K-12 |
| A11 | Text answers are compared without regard to case | Fixed | occasional | 6-12 |
| G198 | Big whole-number givens are silently rounded | Fixed | rare | 5-12 |

### 11. Math on a page that no code reads

Apart from the wording of steps, which the owner accepts as the assistant's own.

**Now:** all 9 rows are closed, on 2026-12-08. The math engine reads the math in every line a page or a chat prints: it works out each equation of numbers, reads the LaTeX, and holds an open problem's key, a card set and a spinner to what they say.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G156 | Equations in hints, steps, worked examples, key\_steps and look\_for are not evaluated | Fixed: equations of numbers are worked out | most sheets on the topic | 3-12 |
| A15 | Follow-up and first-lesson material from create-enrichment and create-lesson is unchecked | Fixed | common | K-12 |
| G157 | Open problems check nothing: key drawing and look\_for can contradict the text, and computable problems can be marked open | Fixed: the key is held to the words | common | PK-12 |
| G158 | Activity cards and printed materials | Fixed for sets to match, spinners and their math | common | PK-5 |
| G159 | LaTeX in text, hints and steps is never parsed | Fixed | common | all |
| G160 | Animated and story lessons show hand-typed math | Fixed | common | 3-12 |
| G161 | Lesson-plan steps, questions and mistakes carry unread math | Fixed | common | K-12 |
| G163 | Spot-the-thinking reports' math is not checked | Fixed | common | 3-12 |
| G75 | A lesson plan's quick check cannot use givens, a picture or a unit | Fixed | common | K-12 |

### 12. Correct checks that are refused or warned about

False alarms. Each teaches an assistant to work around a guard.

**Now:** every row is closed. A guard that stops a right check was either loosened by a rule that says what it still stops, or given a route that is checked: a fact is looked up in the math engine where `known(6)` alone would only be typed, and an order is returned as `Ordered`. Two things stay as they are and are told plainly: how many times a loop turns is a number like any other (G221), and an answer stated with its letter needs an `Equation` from the check (G212).

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G212 | Answers written with %, $, thousands commas, a Unicode minus, a leading point or 'x =' are refused with a note showing equal values | Fixed; 'x = 5' against a number worked out is told to return an Equation | most sheets on the topic | 2-12 |
| G213 | A stated percent written in the check as its decimal or growth factor gets look | Fixed | most sheets on the topic | 6-12 |
| A23 | A worked example worded like the problems is refused even when its numbers or picture differ | Fixed | common | K-12 |
| G215 | Short text answers are compared character for character | Fixed | common | K-2 |
| G216 | LaTeX strings a check builds are compared raw (spaces, \\dfrac, \\left, \\geq, \\rightarrow) | Fixed | common | high school |
| G217 | Number words for geometric counts (cube, hexagon, pentagon, octagon) are not read as stated | Fixed | common | 6-12 |
| G218 | Evaluating a polynomial at an expression, f(a + 1), fails with a misleading error | Fixed | common | high school |
| G214 | An answer that is a known fact or the ordinal the direction names is refused | Fixed: a fact is looked up in the math engine | common | PK-2 |
| A12 | Typographic number forms the lint cannot read: superscript digits, vulgar fractions, space as thousands separator | Fixed | occasional | K-12 |
| G219 | A trap that only gets the order wrong is refused | Fixed with Ordered; a plain list is in its order too since G165 | occasional | 3-7 |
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

**Now:** all fourteen rows are closed, G208 with a limit. The command line is the strictest of the three places. It runs every check as the computer runs it and again in the interpreter, and refuses a check whose answer, kept values or failure differ between the two: `It gives 20 where the device runs the check itself and 10 in the interpreter`. What passes there passes on every page with the same answer.

What a device did its own way is made the same or refused. `Math.sin`, `Math.log`, `Math.pow`, `Math.hypot` and the rest are worked out by the math engine and correctly rounded, so `Math.hypot(20, 99)` is 101 on every device, and a quotient of logs that lands a hair from a whole number is refused the same way everywhere. `**` is refused for `Math.pow` or `F(2).pow(64)`. `random(seed)` gives the same numbers on every run and every device, and `Math.random` is refused. `new Date("2025-07-04")` is a Friday in every time zone, `new Date()` and `Date.now()` are refused, and so is a date not written year first. `toLocaleString`, `localeCompare` and `Intl` are refused. A sort handed a comparison that answers true or false is refused. `?.`, `??`, `||=`, `12n`, `1_000` and a look-behind are refused by name in every place; so are functions newer than some devices (`at`, `findLast`, `toSorted`, `Object.hasOwn`, the methods of a set) and names only some places have (`console`, `setTimeout`, `structuredClone`, `URL`, `atob`, `window`, `process`). Each refusal says what to write instead.

The interpreter counts. A check may take 1,000,000 turns of its loops and calls, and call itself 100 deep. Past either it is refused with the shorter way, at the same place on every device, and the command line refuses it too. On the command line the engine and the check now share one set of built-in types, so `r instanceof Array` is true there as in a page, and the names a check reads are its own, so a loop of 900,000 turns that reads `Math` each time takes a third of a second there, where it once ran out of the 2 seconds.

A page carries the interpreter (212 KB, under its licence) and downloads nothing before it checks. Each problem has its own time, counted from when the checks are ready to start: 5 seconds where the device runs the check, and 2 minutes where the interpreter does, whose real limit is the count. One that runs past it is stopped and named, and a new worker checks the problems after it. A viewer with no workers checks in the page, with the turns counted so that a check that never ends does not freeze it. Where nothing may run a check, the page says the answers could not be checked and hides only the key; it no longer says they need fixing. Where the typesetter cannot be loaded, each sheet with math on it says so at its top and the page reports `unavailable`, not `done`.

Three limits. A page that runs code itself does not count turns or depth: it gives each problem 5 seconds, so a check the command line refuses for its count may still run there. Math is still not drawn without a network (G208): the page carries the interpreter and not the typesetter. And the kit's tests open pages in Chrome only; nothing here was run in Safari, where `Math` is the math engine's own arithmetic by construction and not by test.

**Since 2026-12-14, a page runs no check.** The build runs every check, both ways as above, and draws each tab in each language the page shows; the page carries what was drawn. So the parts of this section that happened in the page are gone with it: the interpreter it carried, the 5 seconds and 2 minutes, the worker and the page with none, and the page that said its answers could not be checked. The command line, the strictest of the three places, is now the one that makes the page, and the first of the three limits goes: no check runs where its turns are not counted. A page with answers typed on screen carries the engine's arithmetic (`core.js`, 1.2 MB) to read what is typed, and no interpreter. A page with a lesson or a story carried it too until 2026-12-17; now their math is worked out by the Rust engine, and every text they show read, when the page is built ([the tiers](architecture-tiers.md)). Any other page is about 0.1 to 0.3 MB with its pictures, where every page was over 2 MB. Building a page now needs Node.

**Since 2026-12-17, no check is JavaScript.** The Rust engine checks every pack, and the interpreter, the count of turns and the device's own JavaScript are gone with the JavaScript checker. A check in the math engine's language has no loop, no date, no randomness and no arithmetic of the device's own, and it runs once, in one engine, so the gaps below cannot come back.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| G200 | Local names that shadow a check helper break the page when eval is allowed | Fixed | common | 3-12 |
| A24 | Float results from Math differ between Node/Chrome and Safari, so a check passes in one and fails in the other | Fixed: Math is correctly rounded by the math engine, the same on every device | occasional | 8-12 |
| G199 | Newer JavaScript syntax than ES2019 fails only in the page interpreter | Fixed: refused by name in every place, with the older way to write it | occasional | all |
| G201 | Brute-force checks run out of the page's 5-second budget | Fixed: each problem has its own time, and a check past 1,000,000 turns is refused in every place | occasional | 4-12 |
| G202 | Time-zone and locale dependence (dates, DST, toLocaleString) | Fixed: a date has no time zone and no now; what is written the device's way is refused | occasional | 3-12 |
| G203 | Random checks flip between runs; no seeded helper | Fixed: random(seed); Math.random is refused | occasional | 7-12 |
| G204 | A boolean sort comparator gives different results by engine | Fixed: refused | occasional | 4-12 |
| G205 | BigInt arithmetic fails in the artifact page even without literals | Fixed: refused, with F in its place | occasional | 6-12 |
| G206 | A slow CDN connection fails a pack of instant checks | Fixed: the page carries the interpreter | occasional | all |
| G207 | The command-line vm makes global reads slow, failing correct loops | Fixed; a loop past 1,000,000 turns is refused by the count | occasional | 4-12 |
| G208 | With no network, sheets print raw LaTeX, the key is hidden and the page misreports | Fixed for the checks and for what the page says; math is still not drawn without a network | occasional | all |
| G197 | The artifact page prints kept values and trap answers the command line never produced | Fixed | rare | all |
| G209 | The artifact interpreter runs some JavaScript differently (finally, for-let closures, this) | Fixed: the command line runs each check both ways and refuses a difference | rare | all |
| G210 | Recursion deeper than about 500 calls fails in the artifact page | Fixed: calls are counted, 100 deep wherever the interpreter runs | rare | high school |
| G211 | The command line refuses checks the page accepts (other realm, missing globals) | Fixed | rare | all |
| G229 | A viewer without workers runs checks in the page with no interpreter or time limit | Fixed | rare | all |

### 14. Sheets and settings the kit does not offer

Outside the correctness of answers. The last critic was asked to look at the kit as a tool for a teacher, and found these.

**Now:** all 7 rows are closed, on 2026-12-08. A pack cites a practice in `practices` and an access point beside its benchmark. It prints on any paper, in up to four languages, and its pictures say what they show without giving the answer away. A drill sheet, a second version and a page for students are each a word in the pack or the build. What stays as it is: the page that checks answers on screen carries them in its source, and the guide says it is for practice, not a test.

| | Gap | Verdict | How often | Grades |
|---|---|---|---|---|
| A16, A26 | Fact-fluency drills and sheets of many short items | Fixed: a drill sheet of up to 100 facts, timed, with a score chart | common | K-8 |
| L11 | Handing a sheet to students on a screen: no student-only page and no answering on screen | Fixed: a page for students with no answers on it, or one to answer on screen | common | K-12 |
| L08 | Florida's Mathematical Thinking and Reasoning standards and Access Points cannot be looked up or cited | Fixed: both are found, cited and shown on the map | common | K-12 |
| A17 | No second version of a sheet (form A/B, new numbers for a retake) | Fixed: up to four versions in one pack, each checked | occasional | K-12 |
| L12 | Paper size is fixed at US Letter | Fixed: the printer's own paper, or the one a pack or a build names | occasional | K-12 |
| L10 | Sheets in more than two languages | Fixed: one pack in up to four, a page in one or two of them | occasional | K-12 |
| L13 | Pictures have no text alternative that says what they show | Fixed: labels say what is marked, never the answer, and a pack may write its own | rare | K-12 |

## Claimed and then disproved

Five claims did not survive: the agent told to disprove each one made the kit do it. What is left of each is a small rough edge.

- **G39. Young-sheet answers other than one numeral or a pictured choice.** Only the narrow point holds: \`choices\` takes numerals and thing names, not words. Word choices (yes/no, same/different, more/fewer) can be circled as scene polygons with labels and mark = 'circle'. Two-number answers get one box each through pick with mark = 'number'. Both are checked and drawn by the math engine.
- **G70. Absolute value of an exact number.** Covered by a one-line ternary that is exact in every runtime. What is left: F has no abs(). Math.abs works on a whole F but gives NaN on a fraction, with a misleading 'not exact' message, and inside a comparison NaN quietly takes the wrong branch.
- **G121. Base-ten blocks for thousands and decimals.** No coverage gap. What is left is ease of use and guidance: (a) \`blocks\` has no thousands piece, so a thousand cube is a scene \`cube\` thing, or a custom thing, that must be sized by hand (the built-in cube is a blank solid and at size 1.8 draws smaller than a flat); (b) filled scene polygons hide the room grid, so a shaded hundredths grid needs 18 hand-placed lines on top; (c) with a flat as the whole, the blocks' aria label still reads '1 × 100, 3 × 10, 4 × 1'; (d) pack-format.md shows none of these ways.
- **G122. Arrays and equal groups of more than 20 objects or 5 rows.** The cap applies only to a single \`objects\` picture: at most 5 groups of at most 20, so up to 100 objects in 5 rows or fewer. An array with more rows can be drawn by stacking \`objects\` pictures in a scene, and the check reads them. The only thing left is guidance: for the rows to stay evenly spaced, the pictures must sit exactly rows x 0.65 scene units apart (26 drawing units for each object, 40 for each scene unit, both in figures.js), and the guide does not document this.
- **G146. Large loose collections to count (more than 20).** objects and scatter stop at 20, but a scene with up to 40 scattered objects pictures (each up to 20) draws a loose collection of more than 20, and the check sums the counts from the figure. Only caveat: nothing checks that clumps or scene things don't overlap. Two stars typed at the same point in a hand scene still check as 35 (overlap.toml).

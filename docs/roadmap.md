# Roadmap

What is done, what comes next and what waits, as of 2026-12-07.

The gaps themselves are in the audit, [math-coverage-gaps.md](math-coverage-gaps.md). This page only says in what order they are taken.

## Done

- The twelve faults the audit said to fix whatever else is decided.
- Part 3, answers with a structure, and part 5, standard methods.
- Rational expressions (G03), the first gap of part 1.
- Exact numbers with no letter in them (G15 to G18 of part 2): several roots at once, any root, a root inside a root, and π or roots under a fraction. With them, the order and fraction form of an answer with π or a root (G43), an exact value handed to `Math` (G76), and √3/2 among words (G192).
- The rest of part 2: complex numbers (G06), exact sines, cosines and tangents with the angle back from one (G07), and every solution of a trigonometric equation with a whole number k (G42). Part 2 is closed.
- The first batch of part 1, what is done with a polynomial and with one polynomial over another: long division (G55), repeated zeros (G72), a polynomial's parts and name (A14), the rule of a sequence (G74), derivatives, antiderivatives and turning points (G53) with the `+ C` (G33), limits and asymptotes (G54), the derivative from its definition (G20), a stated answer in any order or in the form asked (G23) and with decimals (G27), and factorials of a letter (A13). Whole powers below zero as well (G04, in part).
- The factoring batch of part 1: factoring in two or more letters (G12), and factoring and solving past what rational roots give, with factoring over the reals and the complex numbers (G21).
- Letters and numbers as they print, the third batch of part 1: π or a root as the number in front of a letter (G05), Greek letters and letters with a number below (A27), and a given written into math so that the expression reads as its value does (G41).
- Expressions that are not polynomials, the last batch of part 1: trigonometric expressions (G08), the calculus of functions that are not polynomials (G10), a letter under a root (G11), logs and e left exact (G13), a letter in a power (G14), |x| and a root of x (G19), an integral or a sum left as it is written (G22), and powers of a letter that are fractions (the rest of G04). Part 1 is closed.
- Part 12, checks that are right and were refused or sent back to be looked at (16 rows), and with them the table of facts of part 4 (G64): what a problem states is read as a percent, a shape's name, number words and numbers set in type; a pack gives the number words of its own language; work in a template, `1e-12` and the end of a range are read as the code they are; text is compared without the room around its signs; a fact is looked up with `sides`, `polygon`, `solid` and `coin`; `significant` rounds to figures; a polynomial takes an expression for its letter; and a worked example may be worded like a problem. Part 12 is closed.

- Part 7, how an answer prints (16 rows): an answer is printed the way its pack states it, with its places, its commas, the sign of its money and a degree sign, and a list item by item; a fraction whose writing is the answer is built as `Fraction` or `Mixed`; a unit agrees with its number; line breaks are kept; math in a picture's label is drawn with its signs; the plan page typesets its answer; and a pack says how its language writes numbers in `[numbers.<code>]`, with right-to-left languages laid out their way.

- Part 6, one answer in one form and one language for each problem (11 rows): a list a check builds is stated in its order, and `AnyOrder` says where order does not count (G165); a dropped solution and a typed sign are sent back, and a tie is refused (G183); choices with letters (G190); parts (a), (b), (c) on one stem (G228); the things of a list answer one at a time on the key's picture (G38); a word answer and a word given in each language (G40); up to four known mistakes with their words (L06); what to look for beside a checked answer (L07); answers that vary (G37); an answer that is about right (G44); two worked examples, or one solved two ways side by side (A29).

- Part 10, guards that a wrong check gets past (9 rows, and the rest of G177): work that only looks like work is refused (G168); a second way and a trap are weighed like the check, and a second way that repeats the first is refused (G169); every number a check writes is read, in text and in any base (G173); the facts a problem's words name, and a known fact that says which fact it is (G178); digits only to a check that takes the number apart (G179); a picture's layout states nothing (G180); a number on the key with its unit (G188) and every place the key differs (G196); capitals where they are the meaning (A11); `toFixed` refused and the rounding place compared (G177).

- Part 9, the words, the picture and the check tied to one another (11 rows, G170 on 2026-12-08 where the words name the operation): the key's picture is compared with the answer where it shades a ray, plots a point or several, draws a line or a curve, fills blanks from a list or draws a box plot of given data (G164); a picture that says other numbers than the words has to be read or used, and a strip, a triangle, a right-angle mark and an angle's label hold together (G166); an expression or a statement of logic is a given the check reads, `P(given.e)`, and one typed a sign away from the printed one is asked about (G167); picture numbers added as text are refused (G181); a given nothing reads is asked about, and `extra()` marks one meant to be left out (G184); two languages state the same numbers, givens and units (G185); the unit is the one the question asks for (G186); "color N" says the picture's N (G189); a picture that prints the answer is asked for a "?" (L04); and a stated grade is the grade of a benchmark cited, with each benchmark printed in short (G162). G170 stays: no program can decide whether a check answers the question the words ask.

- Part 13, three places to run and one behaviour (14 rows): `Math` is correctly rounded by the math engine, the same on every device (A24); JavaScript newer than the interpreter reads is refused by name (G199); a check's turns are counted, each problem has its own time and a slow one is named (G201); a date has no time zone and no now, and what is written the device's way is refused (G202); `random(seed)` in place of `Math.random` (G203); a sort that compares with true or false is refused (G204); `**` and a stepped BigInt are refused (G205); the page carries the interpreter and downloads nothing before it checks (G206); a check's names are its own on the command line, so its loops are fast there (G207); the page says where its math is not drawn and where its answers are unchecked (G208, which still needs the network to draw math); the command line runs every check both ways and refuses a difference (G209); calls are counted, 100 deep (G210); one set of built-in types on the command line, and names only some places have are refused (G211); a viewer with no workers checks in the page, counted (G229).

- Part 8a, graphs on the plane (21 of 22 rows): a curve drawn from its function, with breaks, a stretch and open or closed ends (G79, G80); dashed lines and curves (G81); regions shaded where inequalities hold and between two graphs (G82, G83); rectangles under a graph (G84); slope fields (G85); vectors, and x, y and z axes (G87); a normal curve (G86); parametric and polar curves and a polar grid (G88, G89); a unit circle whose point the math engine works out (G90); axes in fractions, in π, in powers of ten and to a billion (G130, G131, A03); 60 points and 8 named curves (G132, G133); a line graph over named periods (G138); graphs to pick from and to match (G128); a sign chart whose signs the math engine works out (G129); and a scale that does not start at 0 (G141). With them, two kinds of answer no row listed: an inequality left as it is written, and the rule of a function in pieces.

- Part 8b, geometry diagrams and solids (18 rows, and G137 of part 8a): `geometry`, a diagram built from its measures, with marks and names the math engine holds to the drawing (G94), angles (G95), circles and their parts (G96), constructions (G97), triangles and polygons from sides and angles (G114), two figures at one scale (G115), shaded regions with cut-outs (G116) and the related-rates diagrams (G137); a box of any size, with small cubes, diagonals and water (G100, G145, A05); more solids, leaning, stacked and side by side (G117, G144); cuts and the shape each leaves (G102); solids of unit cubes and their views (A04); nets (G101); tiles tested for gaps and overlaps (G123); the cells about sites (A08); and a region turned about a line or built of slices (G103).

- Part 8c, data displays (12 rows): `histogram`, from the counts of its classes and their edges (G109), by density where the classes differ in width (A02); `stem_leaf`, built and sorted from the data, with its key (G111); `gantt`, a chart of jobs set out from what each waits on (G126); two distributions on one scale, as box plots, line plots or a back-to-back plot (G91); tables of up to 13 rows of 13 cells with names on both sides (G110); line plots of a few hundred values (G134); box plots with their outliers, held to the data (G135); bars of any number, with a unit (G108), stacked or as 100% (G125); part of a picture in a pictograph (G136); spinners of up to 12 parts of any sizes (G142).

- Part 8d, diagrams of structure (8 rows): `network`, places and roads from the list a check gives to `Network`, with the shortest tree or way drawn heavy on the key, and the jobs of a project with `as = "jobs"` (G93); `venn`, two or three sets with what each part holds and the parts a statement names shaded (G92); `chips` and `algebra_tiles`, with zero pairs, an equation mat and the tiles of a product (A06); `match` with `as = "text"`, two columns of numbers or expressions that `pairing` joins (A28); `tree`, with the chance on each branch and of each way, and `factor_tree` (G112); `mapping` and `machine` (G113); `circuit`, a gate for each sign of a statement, with `xor`, `nand` and `nor` in `Logic` (G127); `number_pyramid` and `pascal` (A07, A21). `Tree`, `Relation`, `Machine`, `bricks` and `pairing` are new facts. A diagram that shows what its own rule does not give stops the pack, and a key's diagram is read with the answer in it.

- Part 8e, number and measurement models for the younger grades (21 rows): number lines of times, with a unit, upright and double, with boxes, 12 points and names that never collide (G104, G106, G107, G139, G140); digital, 24-hour and a.m./p.m. clocks, with `Time(...).as("24")` (G104); coins without their value, of the dollar, the euro and the pound (G99); rulers at their true size with a real thing along them, and `span`, units laid end to end (G98); wholes cut into grids, shapes and unequal parts, hundredths, `fraction_wall` and `area_model` (G118, G119, A20, G120); `thermometer`, `beaker`, `dial`, `balance` and `calendar` with `weekday` (G105, G143); `dice`, `domino`, `fingers`, `beads`, `cube_train`, `trace` and `growing` (G149, G124, G152); empty groups, paths that count back, numeral patterns, written things and boxes to pick, open and curved figures (G147, G148, G150, G151); and higher caps (G153).

- Part 8f, pictures that print wrong (L05): colours a pack names carry a texture each, so a black-and-white copy keeps them apart; `in_colour = true` leaves them off.

- Part 4, answers that are a word, a judgment or a proof (6 rows): `Shape`, `always`, `claim`, `divides`, `Pattern`, `image`, `inference`, `follows`, `study` and `sampling` work the word out (G01, G65, G66, A18); a check that types always, sometimes or never is sent back; a two-column proof, `prove` and `proof`, is read line by line (G154, G155); a regular shape by name, its lines of symmetry and a pattern's unit or mistake are drawn where the math engine finds them, and an angle can be known by a number.

- Part 11, math on a page that no code reads (9 rows): every equation of numbers in a problem's words and key, an activity card, a page to print, a plan, a lesson and a story is worked out, and its LaTeX read against what MathJax handles (G156, G159, G160, G161); an open problem's key is held to its words and may keep values (G157); cards to match and fair spinners are checked (G158); `--items` checks items given in a chat, and three more skills carry the checker (A15, G163); a plan's quick check takes givens, a picture and a unit (G75).

- Part 14, sheets and settings the kit did not offer (7 rows): Florida's thinking and reasoning practices and its Access Points are looked up and cited, on the July 2025 edition of the standards (L08); the sheets print on any paper (L12); one pack is written in up to four languages (L10); a picture says what it shows, never the answer (L13); `sheet = "drill"` is a timed sheet of short facts with a score chart (A16, A26); `[[problem.version]]` gives a second version with other numbers, each checked (A17); and `build_page.py --students` is a page with no answers on it, or with `--on-screen` one to answer on screen, for practice (L11).

All 263 of the audit's rows are marked Fixed. G170, the last, was closed on 2026-12-08 where the words name the operation; a problem of several steps is held by the second way of working and the writer.

## Algebra (parts 1 and 2): closed

The approach was chosen on 2026-12-06 for parts 1 and 2 together, 35 gaps. All 35 are closed, the last eight on 2026-12-07. Eight things are done:

- **The library is in the repo, compressed.** See "How the library reaches the command line" below.
- **Rational expressions (G03) are built**, in the JavaScript math engine and not on the library. See "What G03 showed" below.
- **Exact numbers with roots and π (G15 to G18) are built**, in the JavaScript math engine too. The library checks them in a test. See "What G15 to G18 showed" below.
- **Complex numbers, exact trigonometry and every solution with a whole number k (G06, G07, G42) are built**, in the JavaScript math engine as well. The library checks the first two in tests. See "What G06, G07 and G42 showed" below.
- **What is done with a polynomial is built**, eleven gaps of part 1, in the JavaScript math engine again. The library checks the derivatives, divisions, limits and areas in a test. See "What the first batch of part 1 showed" below.
- **Complete factoring is built**, two gaps of part 1, in the JavaScript math engine: any degree, one letter or several, over the whole numbers, the reals and the complex numbers, with the roots it gives. The library checks the factorings in one letter in a test. See "What the factoring batch showed" below.
- **Letters and numbers as they print are built**, three gaps of part 1, in the JavaScript math engine: π or a root as the number in front of a letter, Greek letters and letters with a number below, and a given written into math so that the expression reads as its value does. The library checks the polynomials in a test. See "What the batch on letters and numbers showed" below.

- **Expressions that are not polynomials are built**, the last eight gaps of part 1, in the JavaScript math engine: a sine, a log, e^x, a power with the letter in it, a root of a letter and |x|, with their derivatives, antiderivatives, areas and limits. The library was tried on them first, and it checks their values in a test. See "What the batch on functions showed" below.

No answer check calls the library, and the page does not load it. All 35 gaps were built without it. On 2026-12-14 the owner decided that it stays, as a second opinion in tests and nothing more: see "Next step".

The approach, as chosen on 2026-12-06 and as it stands since 2026-12-14:

- **The math engine stays the only engine a check is written against.** A JavaScript algebra library, the [Compute Engine](https://github.com/cortex-js/compute-engine), was to sit behind it and work out what the engine's four kinds of exact value cannot. It never had to: every gap was built in the engine. Since 2026-12-14 the library only checks the engines' answers in tests. It is pinned to one version, 0.212.0.
- **A page never loads the library.** The plan was for a page to load it only when its pack needed algebra, and the real artifact viewer did load it from the CDN and run it on 2026-12-06. That side was never built, and on 2026-12-14 it was dropped: every answer is checked, when a page is built, with the kit's own math engines.
- **The engine's own numbers stay where they are.** When this was decided, fractions, a root or π, and polynomials were 464 of the engine's 3,987 lines, and the rest of the engine used them in about 376 places. Moving them onto the library would also make every page load it, a grade 3 fractions sheet included.

### Why this and not the others

| | Extend the JavaScript math engine | Compute Engine | SymPy |
|---|---|---|---|
| Who writes the algebra | The math engine | The library | The library |
| Where a check runs | Command line and page | Command line and page | Only when the page is built |
| Language | JavaScript | JavaScript | Python beside JavaScript |
| Trial: 160 problems over the 35 gaps | Not run | 160 worked out, 10 of them on a second way of writing the check | 160 worked out |
| Trial: 48 harder problems | Not run | 46 | 46 |

Both trials used the same problems, written for the trials, so they are a sample and not a proof. In the Compute Engine trial the comparison took all 309 right statements, refused all 443 wrong ones and all 50 that were equal but not in the form asked, and took none of 712 right statements with one number changed.

SymPy did as well, but it needs Python when the page is built, and its answers could not be checked again where the page is shown: the artifact viewer blocks the download (tested 2026-12-05).

### What G03 showed

Rational expressions were the first gap to build. The library puts a fraction of polynomials in lowest terms every time in one letter, and not in several:

| Fractions of polynomials with a common factor put in, at random | One letter | Two letters | Three letters |
|---|---|---|---|
| The library's `Cancel` left it in lowest terms | 97 of 97 | 64 of 146 | 56 of 80 |
| Its `simplify` did | 97 of 97 | 92 of 146 | 51 of 80 |
| Its common factor, one letter at a time, did | 97 of 97 | 134 of 146 | 74 of 80 |

It never gave a wrong value. It left a factor in: `Cancel` returns (14a² − 6a)/(7ab − 3b) as it went in, where the answer is 2a/b. The trial's six problems on this gap were all in one letter, so the trial did not see it.

So the engine does this itself. It already held exact polynomials in several letters. It now divides one by another: Euclid's steps find what the top and the bottom share, in any number of letters, with exact fractions throughout. On 10,601 fractions in one to four letters, every result had the same value and nothing left to cancel, each proved a second way, and in one letter all 644 compared were the library's own answer. It takes under 1 ms a fraction on average, and the slowest took under 40 ms. It needs no download, so a sheet of rational expressions is checked in a page opened with no network.

### What G15 to G18 showed

These four gaps have no letter in them, and the library was to be tried on them first. It gives the right digits and no dependable simplest form:

| Asked of the library | What came back |
|---|---|
| Digits of 30 chosen numbers and 5,503 made at random, to 40 places | The same as the engine's, every time |
| `\sqrt[3]{54}` simplified | `\sqrt[3]{54}`, where the answer is 3∛2 |
| `\sqrt[3]{16} + \sqrt[3]{54}` | `2\sqrt[3]{2} + \sqrt[3]{54}`, where the answer is 5∛2 |
| `\frac{\sqrt{2 + \sqrt{3}}}{2}` | As it went in, where the answer is (√6 + √2)/4 |
| `\sqrt{3 + 2\sqrt{2}}` | `1 + \sqrt{2}` |

So the library could have given digits only, and digits do not prove that two numbers are the same. For digits alone a page would have had to download 5.9 MB.

The engine holds these numbers itself. A number is a sum of terms, and a term is a fraction times powers of π, of primes, and of any sum under a root that does not come out. Roots of different primes are never sums of one another, so two numbers are the same only when their terms are. That makes "equal" exact, and the simplest form the only form: the cube root of 54 is 3 times the cube root of 2 the moment it is made. Dividing clears each root from the bottom by Euclid's steps, as G03 does for letters. Where the root of a sum is kept whole, whether a number is zero is proved by raising to the power, and where even that does not settle it the engine says it cannot tell. It never decides from digits.

The measurements, on numbers made at random from fractions, π and roots, up to three operations deep:

- 5,503 values agreed with the library's digits to 40 places. None disagreed.
- 10,863 times a root of a square or a cube was proved to be what went in. 27 times, all on numbers three operations deep, the engine said it could not tell. It never said two equal numbers differ.
- What the engine writes for a number read back as that number, written out, every time.
- A number takes under 1 ms on average, and the slowest took 15 ms.

The library has a use here after all: `web/test/algebra.test.mjs` has it work thirty of the engine's numbers out another way and compares the digits.

### What G06, G07 and G42 showed

The library was tried on these three before anything was built. Its two ways of working something out, `evaluate` and `simplify`, do not agree with each other on which of these they finish:

| Asked of the library | What came back |
|---|---|
| (3 + 2i) ÷ (1 − i), (1 + i)⁸, i²³, the size of 3 − 4i | Right, and exact |
| `\sqrt{-12}` | `evaluate` hands it back. `simplify` gives 2√3 i |
| sin, cos and tan at π/6, π/4, π/3, π/12, π/10, π/5 | Right, and exact |
| `\cos\frac{\pi}{8}` | `evaluate` gives √(2 + √2)/2. `simplify` hands it back |
| arcsin ½, arccos(−√2/2), arctan √3 | `evaluate` gives the angle. `simplify` hands them back |
| Solve x² − 2x + 5 = 0, x³ − 1 = 0 | Every root, the complex ones too |
| Solve 2 sin x − 1 = 0 | π/6 and 5π/6, with no way to name a stretch |
| Solve tan x = 1 | π/4 alone |
| Every solution of 2 sin x − 1 = 0 | Nothing: it has no general solution |

So the library would have done the complex arithmetic, and the engine would still have needed a way to hold a complex number, to compare a stated one and to say whether it is written out. For a trigonometric equation the library gives some of the answers and cannot say which. For G42 it gives none.

All three are built from the numbers the engine already held:

- **A complex number is two exact numbers**, a real part and an imaginary part, each of any kind the engine has. A result with no imaginary part left is the real number again. The square root of a number below zero has its own name, `Complex.root`, so that a check about real numbers does not turn complex by accident.
- **An exact sine is one exact number.** The values at 15° and 18° steps are a short table, a multiple of 3° comes from two of those by the formula for a difference, and an angle halved comes from the half-angle formula. That covers every multiple of 3° and those halved once or twice. `asin`, `acos` and `atan` find the angle near enough from a decimal and hand it back only when its sine, worked out exactly, is the number given. `asin(F(1, 5))` is refused, where the audit found a rounding step that confirmed π/12 for it.
- **Every solution is a set of numbers**: starts, and one step. It is written with the fewest starts and the shortest step that say it, so two stated answers are the same when they come to the same starts and step. π/2 + πk matches π/2 + 2πk with 3π/2 + 2πk, and ±π/3 + 2πk is two families.

The measurements:

- 8,620 exact values, at every multiple of 0.75° over three turns and for all six functions, agree with the computer's own decimals. 391 of them agree with the library's digits to 40 places, in a test.
- sin² + cos² = 1 and tan = sin ÷ cos were proved exactly, not from digits, at every one of 481 angles. Each inverse gave back every angle of its own stretch, 721 of them.
- 2,975 complex numbers made at random, up to three operations deep, came to what plain decimal arithmetic gives, and what the engine wrote for each read back as that number, written out. 11 chosen ones and the roots of 4 quadratics are the library's own answers, in a test.
- 3,000 pairs of general solutions made at random, 1,755 of them the same set said another way, were all matched or told apart as counting the angles out by hand says. What `within` listed was what counting gave, every time.

What the work closed beside the three gaps: two answers stated as one with ± match a list of two (`1 \pm 2i`, `\pm 7`), for real answers as well; and `±`, `°`, `∈`, `ℤ` and `π/6` typed plainly are typeset.

What it does not do:

- An angle that is not a multiple of 3° or one of those halved has no exact sine here, and most have none in square roots at all (20°, π/7). Those are a decimal's work, and the refusal says so.
- A complex number takes whole powers only, and a polynomial does not take complex coefficients.
- A complex number written in trigonometric form, 2(cos 60° + i sin 60°), is not read as a stated answer. `Complex.polar`, `abs()` and `arg()` give its parts as numbers. The form itself belongs with trigonometric expressions (G08).
- A single angle stated with its degree sign, 72°, is still the unit's job (G32). Only a general solution carries its signs.

What the gaps built so far say about the rest:

- **The library is sound with one letter and numbers beside it, as far as values go.** It does not always give the simplest form, with a letter or without one.
- **With letters beside the main letter it is not complete.** Factoring in two letters (G12) and a formula solved for a letter showed the same in the trial, and the factoring batch saw it again: past what the terms share and a difference of squares, the library hands a polynomial in several letters back as it went in. Each such result has to be proved by the engine before it is used, and where the proof fails the engine has to do the work or say that it cannot.
- **A gap that is polynomials underneath does not need the library.** The first batch of part 1 was eleven of them and the factoring batch two more. See below.

### What the first batch of part 1 showed

The library was tried first on what this batch needed. With one letter it does all of it: a derivative, a quotient and a remainder, a common factor, a limit at a hole and far out, a factoring with a factor that repeats, an area under a curve and the roots of a cubic. Its antiderivative has no `+ C`, and none of its answers says whether a stated one is written the way a key asks.

So the work was again in what the engine does around a value, and the values themselves were short to get from polynomials the engine already held:

- **A factor that repeats is found by Yun's steps**: a polynomial and its derivative share exactly the factors that repeat. That gives multiplicity, and it lets `factored()` and `roots()` take (x^2 + 3)^2 and (x^2 - 2)^2, which they refused.
- **A limit is exact from lowest terms.** At a hole the fraction is reduced first. Where the bottom is still zero, the sign of the top and of the bottom's first derivative that is not zero say which way it goes on each side.
- **The rule of a sequence comes from its differences**, and it is handed back only when the terms show it: the last difference has to be seen to stay the same. A sum up to n is the same fit, made once for each power.
- **A stated polynomial is compared by value and by how it is written**: equal, one term for each term, no like terms apart, no doubled sign. Before, only the engine's own order matched.

The measurements, on answers made at random with five different seeds:

- 2,500 divisions: the quotient times the divisor plus what is left came back to what was divided each time, each answer read back as itself, and none with one number changed was taken.
- 2,395 polynomials built from factors that repeat came back as those factors with those powers. Another 163 were refused because a part of degree 4 or more with no rational root was left. That was G21, which the factoring batch then closed.
- 2,500 rules of sequences were found again from their own terms, and 2,500 curves had the turning points their derivative says.
- 10,000 limits agreed with decimals worked out close to the point, from each side.
- 2,260 polynomials read back with their terms in another order, and none was taken with a term changed or left uncombined.
- 244 values are the library's own, in a test: derivatives, quotients, remainders, areas and limits.

What the work closed beside the eleven gaps: whole powers of a letter below zero (G04, in part); a sum as a formula in n, so a Riemann sum's formula and its limit are worked out (G22, in part); an equation with `f'(x)`, `ŷ` or `dy/dx` on its left; and plain arithmetic on an expression with a letter is refused, where a loop that counted up to n ran no times and gave 1.

What it does not do:

- Division with a remainder takes one letter. Exact division takes any number.
- A turning point is found where the derivative's roots are fractions or square roots, and refused past that. A vertical asymptote at a root, such as x = √2, was refused until G05 was closed, and is written now.
- No one answer lists every zero beside its multiplicity. A check asks for the factored form or for one zero's count.
- A polynomial written in powers of (x - a) is a form the check builds, and `.as()` proves it. No helper writes it.
- An answer written with Σ or ∫ in it is still text.

### What the factoring batch showed

The library was tried first. In one letter its `Factor` is complete: x^4 + 4, x^6 - 1, x^8 + x^4 + 1 and x^12 - 1 all come out in factors that do not factor. In several letters it takes out what the terms share and a difference of squares, and hands the rest back as it went in, with no error: x^2 + 5xy + 6y^2, ax + ay + bx + by, x^3 + y^3. It does not factor over the reals in the form a key asks, and its roots are values and not a list in simplest form.

So both gaps were built in the engine:

- **One letter is factored the way a computer algebra system does it.** Factors that repeat are split off first. What is left is factored modulo a small prime (Berlekamp). Those factors are lifted to a modulus past twice the largest number a true factor can hold (Hensel's lifting, Mignotte's bound). They are then tried in groups by exact division. Every answer is multiplied back before it is handed over.
- **Several letters go one of three ways, each exact.** Letters that always come together are made one, so x^2y^2 - 16a^2b^2 is a difference of squares in xy and ab. A letter of degree 1 is split off by what its two parts share, which is grouping. Otherwise all the letters are packed into one (Kronecker's substitution), that polynomial is factored, and groups of its factors are tried by exact division.
- **Roots come from the factors.** A factor of degree 1 or 2 in some power of x gives its roots, and roots of roots. A count of sign changes (Sturm's) says when a factor has no real root, so x^5 + 32 gives -2 and stops. For the complex roots, a factor that divides x^n - a gives n-th roots where their angles are kept exact.
- **A stated factoring with a root or i in it is matched bracket by bracket**, each bracket to one factor or its opposite, once, with its number written out in simplest form.

The measurements, on polynomials made at random with five seeds:

- 13,334 polynomials in one letter came back with the same factors as the library's: products of factors made at random, degrees up to 40, large numbers, x^n - a, and polynomials in a power of x.
- 1,845 polynomials in two or three letters were factored and multiplied back to what went in. All 3,474 of their factors were seen not to factor a second way: with numbers put in for every letter but one, the library could not factor what was left. Each factoring read back with its brackets turned round. 43 more were refused as too large.
- 1,789 lists of roots held every root and no other, set beside decimals. 85 were refused for roots that are not written with roots.
- 841 factorings over the reals read back as stated. 948 were refused for a root beside the letter, a shape the trial made on purpose.
- 63 factorings are the library's own, in a test, and a test factors 120 products of factors known not to factor, in one letter and several.
- The slowest single factoring took 0.9 s in a run on its own and 1.5 s with five runs going at once: a product in three letters near the size where the engine refuses.

What the work closed beside the two gaps: a form a check builds takes polynomials and exact numbers as its parts, so a second way hands the factors it found back as a product, and `.as()` proves a form with a root or i in it by its value; and a fault in the page, which wrapped `\text{ or }` a second time when a pack stated an inequality as the engine writes it, so the key showed an error.

What it does not do:

- Over the reals, a factor with a root beside the letter was refused until G05 was closed. x^4 + 1 is now written (x^2 - √2x + 1)(x^2 + √2x + 1).
- The roots of a factor that cannot be factored and are not written with roots are refused, as x^3 - 3x + 1. `zeros()` gives them as decimals.
- `complexRoots()` refuses where an angle is not kept exact: the seventh roots of 1.
- A polynomial in several letters is refused past a size: its degrees in the letters, each plus one, multiply to more than 161 once what the terms share is out. One letter is refused past degree 160.
- `factored("reals")` and `factored("complex")` take one letter.
- The sign in front follows the engine's order of terms, so 9x^2y^2 - 16a^2b^2 prints as -(4ab + 3xy)(4ab - 3xy). Stated either way round it matches.

### What the batch on letters and numbers showed

This batch was built in the engine first, on the numbers part 2 had already built, and the library was tried on it afterwards. The trial was small, 15 problems of the kind the batch covers, chosen by hand. The library gave 13 in the form a key prints: (x + √2)(x - √2) multiplied out, √18x as 3√2x, x/(√2y) as √2x/(2y), 2πr/(πr^2) as 2/r, (x^2 - 2)/(x - √2) as x + √2, 2πr^2 + 2πrh and πR^2 - πr^2 factored with π in front, and a derivative. It did not solve V = πr^2h for h, where it handed back nothing, and it left √(50/π) as it is. It says whether two expressions are equal by value and has no test that one is in simplest form, so √18x and 3√2x are the same to it. So on working these out the library would have done most of what the engine now does. What it would not have given is the same as before: the tests of form, the reading of stated answers, and a refusal with a reason where it stops. This bears on the open question under "Next step".

- **A polynomial's number is any exact number.** It was a fraction. It is now a fraction, or a number with roots or π in it, the same numbers part 2 built. Adding, multiplying, powers, values, derivatives, integrals, exact division and lowest terms go through those numbers' own arithmetic. What is worked out in whole numbers and fractions asks for them by name and refuses anything else, and a root or π read as a fraction stops with a message in place of going on with nothing.
- **A number of several terms is written a term at a time.** (2 + π)r is 2r + πr, and is stated either way. The count of terms and the name follow the writing.
- **Lowest terms with a root or π.** The bottom's first number is made 1, a number that is divided by a sum with π is multiplied away, the least power of π is taken out of both, and then whole numbers are cleared as before. So x/(√2y) is √2x/(2y) and C/(2π) stays as it is.
- **A Greek letter is a letter whose name is its LaTeX command.** The mark and the two drawn forms are the same letter, and π is never one.
- **A given is written into math by what stands on each side of it.** The rules are few and each keeps the value the author gave: a 1 in front of a letter is left out, a number below zero stands in brackets after a sign, after what it multiplies and before a power, and a kept sum stands in brackets where it is multiplied, divided or taken away. The sign the author wrote is never changed.

The measurements, on polynomials made at random with five seeds, 300 rounds each:

- 1,500 sums, products and powers came to what plain decimal arithmetic gives, with π, π², square roots, a cube root, a root times π and a number of two terms in front of up to three letters. The 1,485 that still held a letter were read by the library to the same value as written out and read back by the math engine as written, and their derivatives agreed with the slope in decimals. 1,466 of more than one term read back with the terms turned round, and none was taken with a term added.
- 1,049 quotients agreed with decimals, came out written the same with a factor put in above and below, and read back as stated. The library read 1,045 of them to the same value, and the other four had no value at the place tried.
- 1,500 factorings with a root or π in front multiplied back by the library's reading, and 1,500 factorings over the reals had every factor of degree 1, or of degree 2 and never zero, and read back.
- 1,500 quadratics with a root or π among their numbers were solved, and each of their 1,722 roots was put back.
- 172 values are the library's own, in a test: products, powers, quotients, derivatives and factorings, each at four places.

The trial found two faults before anything was written up, both fixed: a quotient with a sum of numbers on top did not read back as stated, and a number with π in a sum under it was divided in without end.

What the work closed beside the three gaps: `factored("reals")` writes x^4 + 1, x^3 - 2, x^6 + 1 and x^5 - 1; a vertical asymptote stands at a root; `.as()` takes a form with a root beside a letter in several letters; a kept value prints inside an expression as a given does; a given under a root of any order, `\sqrt[3]{given.n}`, is the whole number, where the root took its first digit alone; and read as plain words a Greek letter is its own mark.

What it does not do:

- With a root or π still beside a letter once the shared number is out, `roots()` stops at degree 2, and complete factoring, long division with a remainder, turning points, a zero's multiplicity and limits are refused by name.
- x + (-3) is not turned into x - 3. For that form the text writes the minus sign and the given is the size.
- A kept value stays out of the problem's text.
- An equation matches any equation that says the same thing, as it did, so a root not simplified inside one is not refused.
- A factor whose number has several terms prints a term at a time: x^5 - 1 over the reals has x^2 + ½x - (√5/2)x + 1, which is stated that way or as x^2 + ((1 - √5)/2)x + 1.

### What the batch on functions showed

This is the batch the library was kept for: a letter under a root, in a power or inside a function, where the engine had no type at all. So the library was tried first, on 67 problems of the kind the batch covers, written for the trial.

| Asked of the library | Right |
|---|---|
| Derivatives | 9 of 9 |
| Antiderivatives and areas between two numbers | 14 of 14 |
| Limits | 7 of 7 |
| Powers of a letter that are fractions (G04) | 4 of 4 |
| Logs brought to one log or one number (G13) | 6 of 6 |
| \|x\| and roots of x (G19) | 4 of 4 |
| Trigonometric expressions brought to the key's form by `simplify` (G08) | 4 of 8 |
| Two writings of a formula with the letter in a power found the same by `simplify` (G14) | 2 of 5 |

Its calculus was right every time. Its form was not the key's. √(12x^3) came back as 2√3|x|√x, which holds for any x and is not what a key prints. Solving A = πr^2 for r gave both roots. Solving an equation with the letter in a power added the complex solutions. `isEqual` gave no answer on sin x cot x and cos x. And it reads a typed `2e - 3` as 0.002, so the tests hand it e by name.

The batch was built in the JavaScript math engine all the same. This was a call made during the build, for two reasons. A check is run again in the page, by the math engine's interpreter, where no library is loaded and that side is not built. And one engine is what a check is written against: the rules for how an answer is stated are the math engine's own, and they have to read the same value the check worked out. What it cost is size. The engine went from 7,033 lines to 9,508, and from 125 KB compressed to 165 KB, and every page with checks carries it. (Since 2026-12-14 a page's checks run when it is built, and since 2026-12-17 only a page with answers typed on screen carries the engine.)

How it is built:

- **A function of something is one name.** sin 3x, e^(2x), ln x, √(x - 4) and |x + 2| are each a name that the polynomial arithmetic treats as a letter. So like terms combine and common factors cancel through the arithmetic the polynomials already had. What ties the names to one another is put in as each is made and again when a result is reduced: sin^2 + cos^2 is 1, a tangent is a sine over a cosine, powers of e multiply by adding, the logs of a product come apart, and the roots of one thing in a term are one root.
- **Sameness is tried with numbers where the arithmetic does not show it.** Two expressions are the same when nothing is left between them. Where that does not come out, each is worked out to 80 places at eight places or more, in decimal arithmetic the engine does itself, and they have to agree to 40 places at every one. Where bars make pieces, they have to agree on every piece. This is a test and not a proof.
- **An antiderivative is checked before it is handed back.** It comes from powers, 1/x, e^x and a^x, sines and cosines, substitution, parts and partial fractions. Its derivative is then taken and set beside the function, by the test above.
- **A stated answer has the same value, nothing left to do in it, and no more terms than the worked one.** So sin x cot x is not the answer cos x, √(12x^3) is not 2x√(3x), and ln 2 + ln 3 is not ln 6.

The measurements, on expressions made at random with ten seeds, 150 rounds each, set beside the library's values:

- 1,498 expressions came to the library's value at every place tried and read back as printed. The other two were refused with a reason.
- 1,489 derivatives agreed with the library's derivative and with a small step. The other nine were of a plain number.
- 1,496 expressions with a change put in were refused as the first.
- 1,470 antiderivatives had the function as their slope, by a small step in the library's arithmetic. 18 had no place to compare, and 12 were of a plain number.
- 1,376 areas between two numbers agreed with Simpson's rule on the library's values, and 112 were refused because the function breaks off between the two.
- 1,500 limits at 0, where top and bottom both come to zero, agreed with the library's values close by, and 1,393 limits far out came to the value known for them.
- 238 values are the library's own, in a test: the functions, their derivatives, areas and limits.

The battery is `tools/random_battery.mjs`, kept in the repo since 2026-12-07. A seed gives the same expressions every time, so each of these runs can be made again: `node tools/random_battery.mjs functions 301-310 150`. It exits with 1 where it finds a fault, and `--core` hands it another copy of the engine.

The batteries of the earlier batches are in it too, each as one kind with one file in `tools/battery/`. `node tools/random_battery.mjs` runs all six in about four minutes, and `--list` says what each asks.

**Removed on 2026-12-17**, with the JavaScript checker: the battery ran the JavaScript engine against the library, and both are gone. A battery for the Rust engine would be new work.

| Kind | What it makes at random | What the engine is set beside |
|---|---|---|
| `numbers` | numbers with roots and π, of ordinary size and large | the library's digits, to 40 places |
| `complex` | complex numbers, angles for exact sines, cosines and tangents, families of solutions | plain decimal arithmetic, `Math`, and members counted out |
| `polynomials` | divisions, repeated factors, rules of sequences, limits, turning points, vertex form and `+ C` | the polynomial put back together, and decimals close by |
| `factoring` | polynomials in one letter and several, and products with exact roots | the library's factors, and roots found as decimals another way |
| `letters` | polynomials with a root or π beside their letters | plain decimals, and the library reading what the engine wrote |
| `functions` | sines, logs, powers, roots and bars | the library's values, derivatives, areas and limits |

`complex` and `polynomials` run without the library. Every kind also has the engine read back what it wrote, and most hand it a changed answer to refuse.

The first run of all six, on the day they came in, found four faults in exact numbers, all fixed. No run before had made a large number, and the faults that take a very long one are rare: the wrong "not equal" showed three times in 6,000 numbers. The `numbers` kind now makes large numbers too. None of the four had been released.

- A root or π times a large number was refused where it should round. `rounded(root(3).mul(3e9))` said "Could not round", and `floor` and `ceil` with it. The places taken were set by the step alone and not by the size of the number. This came in with G15 to G18: the engine before them rounded it.
- A large number of π was not told from a whole number next to it. Eight places of π were all that was tried.
- Two equal numbers were said not to be equal. With x = 1/(π + ∛20 + ∛29), √(x^2) was said to differ from x. The proof that nothing is left between the two was too long for the fraction as it first stood, went through once the fraction was cancelled, and was not asked again. This one was a wrong answer and not a refusal.
- `toNumber()` gave a wrong decimal where large parts all but cancel. (√2 + √3) × 10^30 less the whole number below it came to 34285, and is 0.5704.

Its run before the last one found one fault, fixed: a fraction whose top and bottom shared a power of x that is a fraction, √x · ∛x^2, was printed with it left in, and the reader then refused the printed answer. Probing by hand found five more before anything was written up, all fixed: ln(1 + √2) printed without its brackets, a root or π in front of a fraction printed as a fraction over a fraction, a number shared above and below was taken when it stood beside a root, a quotient of a sine and a cosine was taken for the tangent it is, and `log(3, Math.E)` took seconds to refuse.

The browser tests showed a fault of their own, not of the product. The page gives its checks 5 seconds, and under Chrome's virtual time that clock raced the download of the interpreter. The factoring page's test failed the same way at the commit before this batch. The test server now holds the page's clock in short waits until the checks report.

What it does not do:

- No one call finds every zero of a function of a letter exactly. Where a derivative is zero comes from `solvedFor` where the letter stands in one place, from dividing e^x out and taking the roots of what is left, from an angle that `.at` proves, or from `zeros` in decimals.
- An antiderivative past the methods above is refused by name, sin^4 x and e^(x^2) among them, with the way to work the area in decimals.
- A check that gives cos 2x matches `\cos 2x` alone, and not 1 - 2sin^2 x. The check builds the form the problem asks for.
- A complex number left in trigonometric form is still not built.
- `solvedFor` refuses a letter inside a sine or inside bars, and a letter that is squared and stands alone as well. It says what to do in each case.
- `sigma` adds a geometric sequence to n terms or without end. Terms of any other function are added only between two whole numbers.
- A fraction that shares a root of x above and below is still taken as stated, x + 2√x over 2x^2√x, because the form with the root cleared from the bottom, √x over x, has to be.
- An antiderivative stated with a power left under a root, √((2x + 1)^3), is refused.

### What has to be built around the library

This is what a check that calls the library would have needed. Since 2026-12-14 no check calls it, so none of it is to be built. One item stands without the library: "Kinds of letter".

- **A thin reader of stated answers.** The library reads school LaTeX. The math engine first cuts a list at its commas, takes off a label such as `y =`, writes each ± out both ways, and puts a function's argument in brackets. Without the last step the library reads `\sin x \cdot 3` as sin 3x.
- **Sameness by trying numbers.** The library does not say whether two expressions with letters in them are equal. The math engine puts numbers in for the letters, at 8 points to 50 digits, and only then asks the library to confirm. In the trial 10 of the 309 right statements were found equal by this alone.
- **Tests of form.** Lowest terms, factored, simplest radical and the rest are the math engine's own: the trial needed fifteen. The library can check a form it cannot always produce. It leaves the cube root of 54 as it is.
- **A result that is not worked out has to be caught.** When the library cannot do something it hands the question back, with no error. A check must count that as not worked out.
- **Helpers where the library stops short.** Solving a formula for a letter fails often (V = ⅓πr²h for h), factoring and cancelling stop at one letter, and it does not turn sin x cot x into cos x. The trial wrote a helper for each. A recurrence with a constant term, and a sum with n inside it, it does not do at all.
- **Inequalities stay with the math engine.** The library solves none. The engine already solves those of first and second degree.
- **Kinds of letter.** About one trial problem in eight needed a way to say that a letter is positive, whole or complex. Positive is built (2026-12-14): `letters = { x = "positive" }` on a pack, a problem, a part, the example, an items file or a plan's quick check, in both engines and in grading. A letter left out is any real number, so the JavaScript engine no longer takes every letter as positive. Whole and complex are still to come.
- **The guards on a check.** A check has to work the answer out from the problem's numbers and not only write it down. Those rules read the engine's own names today. They have not been tried on a check that calls the library.
- **Where a page may not build code from text**, the library leaves some trig equations unsolved: 3 of the 48 harder problems. Node and the real viewer allow it. The kit's own browser test forbids it.

### How the library reaches the command line

So it stood until 2026-12-17, when these files were removed at the cutover.

Decided on 2026-12-06: the repo carries it, compressed.

- `web/vendor/compute-engine-0.212.0.tgz` is the release's own built files, 26 modules and its licence: 5.9 MB, 1.8 MB compressed.
- `tools/get_algebra.py` makes it from npm's tarball, after checking the tarball against the hash npm publishes. With `--check` it says whether the copy in the repo is that release, and `tools/check.py` runs that.
- `web/algebra.mjs` unpacks it into a folder of the run's own and loads it, with no network, in about 0.1 s.
- The skills do not carry it, and since 2026-12-14 they will not: `tools/sync_skills.py` leaves it out.

A page does not load it, from the CDN or anywhere else (decided 2026-12-14).

### Next step

Parts 1 and 2 are closed: 35 gaps, every one built in the JavaScript math engine.

**Decided (2026-12-14):** Keep Compute Engine (`web/vendor/compute-engine-0.212.0.tgz`) and SymPy strictly as independent test and oracle checkers. Neither is loaded by generated pages or bundled into the skills; both stay in the repository's verification harness (tests, `tools/random_battery.mjs`, `tools/oracle_sympy.py`, and `tools/oracle_classroom.py`) as an independent second opinion against both the JavaScript and Rust/WASM engines.

**Decided (2026-12-16), done 2026-12-17:** the Compute Engine and the tests that compare the engines go at the cutover, after parity. They are gone: the library, `web/algebra.mjs`, `tools/get_algebra.py`, the battery and the parity tools. SymPy stays, in `tools/oracle_sympy.py`, `tools/oracle_classroom.py` and the Python tests, as the second opinion on the Rust engine.

What could come next in algebra, if it is wanted: a call that finds every zero of a function of a letter exactly. It is the one thing in this batch a problem set would ask for that has no single call.

## The rest of the audit: closed

The owner has not set an order. The one proposed to them on 2026-12-07, and followed so far: part 12 first (done), then how an answer prints (7, done), one answer in one form (6, done), the guards (10, done), the ties between the words, the picture and the check (9, done, G170 on 2026-12-08), then the three places to run (13, done), the pictures (8a to 8f done), and last parts 4, 11 and 14 (all done, on 2026-12-08). With the pictures goes what part 9 left for them: a value a check kept, written where the key's picture takes a number (G195).

**Open, and the owner's to decide,** from part 13: whether a page should carry the typesetter. Today a page draws math with MathJax from the network, and without a network it says so and shows the math as written (G208). Carrying it would add about 2 MB to every page. Since 2026-12-14 a page carries no interpreter: its checks run when it is built, and it shows what they worked out.


## After that: problems that need their picture

[MATH-Vision](https://huggingface.co/datasets/MathLLMs/MathVision) is a public set of 3,040 problems that cannot be answered without their picture, in 16 subjects and 5 levels. It is a map of the kinds of picture problem a teacher may ask for. The problems are other people's: none of them, and none of their pictures, goes into a pack, a fixture or a test.

### A first reading

Made on 2026-12-06 by eye: 12 problems from each subject, set against the pack format guide. Nothing was built, and the shares are whole subjects, not counts of problems the kit can do.

| Group | Subjects (problems) | Share | The kit today |
|---|---|---|---|
| Measured plane figures and data | area (500), length (449), angle (173), coordinate plane (84), statistics (58), counting (67) | 44% | Mostly drawn and checked: about five in six of those read |
| One-off boards and puzzles | algebra (345), combinatorial geometry (308), combinatorics (168), arithmetic (140), logic (119), graph theory (90) | 38% | Partly |
| Space and movement | solid geometry (244), transformations (168), views and nets (104), topology (23) | 18% | Mostly not |

### What it needs that the audit already lists

- Shading with a curved edge, and the parts of a circle: G116, G96. On the plane: G79, G82, G83.
- Marks on a diagram, and a diagram tied to its numbers: G94, G166.
- Solids beyond the five, nets, builds of unit cubes with their views, cross-sections: G117, G101, A04, G102, G145.
- Networks (G93), tangrams (G123), staggered number layouts (A07, A21), a balance (G105).
- A list of choices on a sheet above kindergarten, and choosing among graphs: G190, G128.

### What it adds

These were seen in the reading and have not been run against the kit, so they are not rows of the audit yet.

- **Turning, mirroring and folding a picture**, and paper that is folded and cut. A thing in a picture can be turned today. Nothing mirrors or folds one.
- **Answers that are a judgment about space**: which net folds into this cube, which view is from above, which piece fits. Code can check one only if the picture and its choices are drawn from a model the code can turn, fold or look at from the side. That is within reach for shapes on a grid and for stacks of cubes.
- **Puzzles on a board**: a number grid, cards, a maze. A check can try every case. Nothing yet proves that a puzzle has exactly one answer.
- **Knots and linked rings.** These cannot be drawn from numbers the way the rest can, and they are 23 problems of the 3,040. They are left out.

### First step when its turn comes

A trial like the two for algebra: three original problems for each of the 16 subjects, written as a pack, counting which draw and which check. That replaces the reading above with a measured result. The audit's rows are then marked, and what is new joins the audit under its own numbers.

## Later exploration of math visualizations

Review [GLSL Studies](https://github.com/gokayfem/glsl-studies) for WebGL2 examples and [Shader Skills](https://github.com/gokayfem/shader-skills) for its `shader-art-coding` skill, bundler and checks. Try one lesson where students move a point around the unit circle and see its height trace the sine curve.

Use the same angle for the picture, labels and exact checker. Compare the marked values at 0°, 30°, 90° and 270°. Before adopting a shader, check the license, offline playback, keyboard controls, reduced motion and a static diagram for print or devices without WebGL2.

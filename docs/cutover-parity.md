# How the math engine replaced the JavaScript checker

The owner's rule for the cutover: the JavaScript checker, sval, the Compute Engine and the tests that compare the engines go only after parity and the flip. Both came on 2026-12-17, and so did the removal (see "The cutover" below). On 2026-12-17 every sample and test fixture still checked in JavaScript was ported to `checker = "dsl"` where the port printed the same key, line for line, as [the guide](../reference/math-engine.md#from-a-javascript-check) asks. 18 of the 48 moved that day: 13 samples and 5 fixtures. A second pass the same day closed the gaps below and moved 25 more: 4 samples and 21 fixtures. A third pass moved the last three, `answers`, `factoring` and `structure`.

## The cutover

Every check now runs in the math engine. A file that says `checker = "js"` is refused with a pointer to [the guide](../reference/math-engine.md#from-a-javascript-check), and a file with no `checker` line is read in the math engine's language. Gone with the JavaScript checker:

- the checker in `web/core.js`, with sval, the interpreter that ran a check apart from the page;
- `loops` and `everywhere`, the two fixtures that tested only that checker;
- the Compute Engine, which compared the two engines, and the battery and parity tools built on it;
- the tests that compared the engines, and the JavaScript column of the verification matrix.

The page still draws, fills in and grades in JavaScript: the answer box grades a typed answer with `Core.gradeTyped` against the key the math engine wrote, and the pictures a key draws are page logic. SymPy stays, as an oracle independent of both.

## Closed in the second pass

Each is a general rule or helper with its own test, never a branch for one problem.

- **Lists and words.** `map`, `filter`, `sort`, `slice`, `flat`, `contains`, `positionOf`, `positionOfLargest`, `positionOfSmallest`, `split`, `join`, `startsWith`, `endsWith` and `lastWord`; a record read by a text key; `gcd` and `lcm` of any count of numbers; `else if`. The guide shows each under "Lists and words". The ported checks use them in place of items written out one by one: a picture's bars are summed with `map`, four numbers are put in order with `sort`, and the fraction with the largest bottom is found with `positionOfLargest`.
- **An answer in each language.** Where a problem gives its answer in each language, the check is run once for each, and `language` names the one it is run in.
- **Answers read.** `5\sqrt{\frac{2}{\pi}}`, an answer with its unit in it ("12 square cm"), an inequality joined by `\text{ or }`, and pieces written `x^2 - 1, & \text{if } x > 0 \\ 2 - x, & \text{otherwise}`.
- **Answers refused.** A letter written twice to a number power, `x^{1/3}x^{5/3}` for `x^2`, restates the question; `x \cdot x^n` is still finished, since it differs from `x^{n + 1}` where both are 0. A root of a sum with a factor left under it, `\sqrt{8 - 4\sqrt{2}}` for `2\sqrt{2 - \sqrt{2}}`, is not finished.
- **Order.** Solutions found in a stretch, `.within(...)`, are a set and may be stated in any order. Turning points stay a list from left to right, as the operations matrix holds them (`algebra.tsv`, `P.turningPoints`, whose wrong key is the same points in the other order). A pack test that stated them right to left only pinned JavaScript's way, and was deleted.
- **A root past degree 16.** Root isolation stops at degree 16, where a Sturm sequence grows too large. Past it the roots in a stretch are counted by Descartes' rule of signs, so a loan's yearly rate over 24 months, a root of a polynomial of degree 24 with one sign change, works out (`answers`).
- **Messages.** A Greek letter spelled out, `P("theta")`, is refused with its spelling. A vertex past the engine and an area that grows without end say so in JavaScript's words. A stated answer that is a number of another kind, `-i` where the check gives `-1`, is called a different answer, not an unreadable one.
- **Rules that now agree with JavaScript.** The picture rule reads only the picture's words, so a bar of 6 is not the answer 6. A challenge proof needs no `cross_check`. The last step may be `{answer.1}` and on. A failing open problem counts against the pack. The key's line is held to a stated equation, so a line through the wrong point fails.

## Closed in the third pass

- **Factoring in several letters.** `.factored()` factored one letter, or two in a homogeneous polynomial. It now factors any number of letters over the whole numbers, three exact ways in turn: letters that always come together are read as one (x²y² − 16a²b²), terms of one degree are read with a letter set to 1 ((a + b + c)²), and anything else is read in one letter by Kronecker's substitution, each product of the factors found there tried by dividing ((3a − 2b)(x + 2y)). The homogeneous two-letter case is the second way, so it is no longer code of its own.
- **A model written as an equation.** `Equation` keeps a side written as a model writes it, `Equation(Product(7, "n"), 56)`, and takes another arrangement as the same equation when it says the same of its one letter: 56 ÷ n = 7 is, 7 + n = 56 is not. The DSL prints a number beside its letter, 7n = 56, as it prints `Product(7, "n")` anywhere; and, as every answer with a letter, the model answer has `show_as = "math"`.
- **A second way for a spanning tree and a schedule.** A set of roads is a network, so the least tree can be found by trying every set of roads, one fewer than the towns, that joins every town. `Schedule(jobs).paths()` lists every chain of jobs, and the longest chain's time is the schedule's length. Neither reads the helper the check uses.
- **Numbers written another way.** A pack that writes 2,5 without saying `[numbers]` is told how to say it, on an answer that matches read that way, on one that cannot be read, and on a given the check cannot read.
- **Messages.** A decimal that is the check's exact number rounded is told to round it, at the place the pack states. A fraction not in lowest terms is told how a check builds a written fraction. `pairing` names the thing it cannot match, the roots of a cubic that does not factor point to `zeros`, and `factored("reals")` says why two letters are refused.
- **Writing.** A degree sign is kept apart from the letter after it, `135^\circ k`. Two bracketed factors with letters sit side by side, `(x^{2} - 4)(x^{2} - 9)`. A region joined by `\text{ or }` is read back as the engine writes it. A set a trap gives is written in braces where the answer is.
- **A port that showed the answer.** `structure`'s `differ` printed 3/5 on a branch and asked for 3/5. JavaScript's picture rule only looked when a check did arithmetic, and its check did none; the port adds the two ways, so the rule saw it. The bag is now 4 red and 2 blue, and the answer 8/15 is on no branch.

## Left out on purpose

- **`(2x + 3y)6xy` for `6xy(2x + 3y)`.** The engine's reader stops at a number right after a bracket, where `(x + 1)2` could be a power typed without its sign. The pack test that held JavaScript to reading it was deleted.

## Found at the cutover, still open

Moving the JavaScript checker's tests to the Rust engine found what the checker did and Rust did not. Most of it was closed the same day, each with its own test: the sum in a Riemann sum, a key signed in another unit than the question asks for, a claim in several letters, a cut read from its solid, figure text filled from the givens, a trap that gives several mistakes as one, checks that only type the answer in each language or join written text, a number hidden in a word's length, wrong known facts, kept points and words as math, a statement of logic typed apart from the printed one, `\dfrac`, "A.M.", "x > −2 and x < 2", "for any integer k", fractions in a matrix, number words with "and", ±√2 in a list, pieces on one line, `\left(` in an equation, vertex form with its number first, "(2x + 3y)6xy", points in any order where the problem says so, and the unfinished forms "6x + −5", "5 − 1i", √(3π²), √(1/2), 2π/12 and x/(√2 y). What is left, for the next pass:

- **Closed since:** `P("\theta")` read `\t` as a tab, so the letters were a, e, h and t. In a string a backslash now comes only before another backslash or a quote; any other is refused with the way to write it, `"\\theta"` or `"θ"`.
- **Taken where the checker refused:** true or false as an answer with no `varies`; a list kept with `keep`; an empty list as an answer; a list of lists, flattened, with a note that contradicts itself; "6/12" or the numeral 101101 with no `show_as = "text"`, though the key may print them as numbers; rounding a number already written rounded counted as work; a `Logic(...)` or `Inequality(...)` that only writes the answer down; `choose(3, 5)` and a sum from 5 down to 2 give 0.
- **Refused where the checker took it:** `d/t = 60` against `Equation("d", 60t)`; a rule in terms of `a_{n-1}`; (π² − 1)/(π + 1) left unreduced; `\text{all real numbers}` and `\text{no solution}` in LaTeX; named groups written without a colon; the loan rate by `zero(...)` past the work limit; a difference quotient at h = 0, and `limit` in two letters; `factorial(n) * 3`; the antiderivative of sin⁴x; `nthTerm` of a list that is neither arithmetic nor geometric says "division by zero"; `(2r + πr).termCount()` is 1.
- **Printed shorter than a book writes it:** `\sin(-x)`, `(3)(x + 2)`, `-4\pi + \pi^{3}`, and `3\frac{1}{2\sqrt{x}}`, which reads as a mixed number.
- **Refusals that lost their hint:** what to write instead for a number built as text, `F("2,5")`, `x = 5` that is not an `Equation`, a list in another order, `known(6)` for a hexagon, `sqrt(-4)`, the inverse sines out of range, `Every` and `.all`, a vertical slope, the names `sides`, `solid`, `coin` and `cut` know, and a tie that names its items.
- **A set stated without braces** is taken where the value is a set a check built. The engine holds a set it built and an answer in any order as one kind of value, so telling them apart needs a mark on the value: the owner's call.
- **The command line:** `try` prints without the pack's `letters`, and gives no LaTeX for ±∞.
- **Gone with the checker, not yet in the language:** `random(seed)`. The language has no random numbers, so a problem that samples or simulates states its sample in `given`. A seeded helper, bounded and giving the same numbers on every device, waits for the K-8 standards work on sampling and simulation, which counts on one.

Not gaps: what the checker did that the language means not to. sin x cot x is not cos x, √x · x^{3/2} is not x², and 1/tan x is not cot x, each where the left side has no value; `log(0.1 + 0.2)` is exact; `/` between two polynomials refuses a remainder, as the guide says, where `.div` gives the fraction; 47 + 0 · 12 writes 47 down; and an answer in words that is every number, with a check that gives an interval, is math and says `show_as = "math"`.

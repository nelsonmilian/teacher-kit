# What the math engine's language lacks before the cutover

The owner's rule for the cutover: the JavaScript checker, sval, the Compute Engine and the tests that compare the engines go only after parity and the flip. On 2026-12-17 every sample and test fixture still checked in JavaScript was ported to `checker = "dsl"` where the port printed the same key, line for line, as [the guide](../reference/math-engine.md#from-a-javascript-check) asks. 18 of the 48 moved that day: 13 samples and 5 fixtures. A second pass the same day closed the gaps below and moved 25 more: 4 samples and 21 fixtures. This page is what the rest wait on.

## Still in JavaScript

- **Tests of the JavaScript checker itself:** `loops` and `everywhere`. They go with it. Every other sample and fixture checks in the math engine's language: `answers`, `factoring` and `structure` were ported in the third pass.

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

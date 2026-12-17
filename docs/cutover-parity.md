# What the math engine's language lacks before the cutover

The owner's rule for the cutover: the JavaScript checker, sval, the Compute Engine and the tests that compare the engines go only after parity and the flip. On 2026-12-17 every sample and test fixture still checked in JavaScript was ported to `checker = "dsl"` where the port printed the same key, line for line, as [the guide](../reference/math-engine.md#from-a-javascript-check) asks. 18 of the 48 moved: 13 samples and 5 fixtures. The other 30 stay in JavaScript, so the JavaScript checker stays too. This page is what they wait on.

## Still in JavaScript

- **Samples:** `counting-to-five`, `shapes-sort-and-make` and `princess-drawing-book` (text matching), and `garden-graphs` (a new look, under "Rules that disagree").
- **Fixtures the language cannot yet write:** `answers`, `complex_trig`, `factoring`, `reasoning`, `roots`, `several`, `several_es`, `stated`, `structure` and `ties`.
- **Fixtures that port but print another key:** `data`, `functions`, `graphs`, `letters`, `polynomial` and `shapes`.
- **Fixtures that port the same, whose tests edit their JavaScript or pin a JavaScript message:** `algebra`, `drill`, `forms`, `logs`, `numbers_ar`, `numbers_es`, `rings` and `tools`. They move with their tests once the messages below agree.
- **Tests of the JavaScript checker itself:** `loops` and `everywhere`. They go with it.

## The gaps, by kind

### The key prints another form

What a mistake gives ("the gap gives") and what a check gives in a message print in the engine's own form where JavaScript printed LaTeX: `√13` for `\sqrt{13}`, `16 - 2π`, `(4)/(x - 3)` for `\frac{4}{x - 3}`, `∞`, `∫` and `Σ`, `3 × (x + 2)^{2} + 7`, `(1/7)√7`, `1/2r^2s`, `(ln(240))/(ln(3))` for `\log_{3} 240`, an interval `(-1, 3)` for `-1 < x < 3`, and pieces joined with `if` for `\begin{cases}`. Some differ only in brackets: `\cos(\theta)` for `\cos\theta`. A teacher reads these lines on the key (`functions`, `graphs`, `letters`, `logs`, `polynomial`, `shapes`).

### Rules that disagree

- **A picture that shows the answer.** Rust counts any number the picture draws, so a bar of 6 shows the answer 6 even where the question asks how many more one bar is than another. JavaScript counts only the picture's words. The DSL then asks for a look (`garden-graphs`, and `data`, `graphs` and `shapes`).
- **A challenge proof.** Rust asks a challenge problem for a `cross_check`, and the pack's reader refuses a `cross_check` on a proof, so a challenge proof cannot pass both (`reasoning`).
- **The last step.** Rust asks the last step of a solution for `{}`, where the pack's reader also takes `{answer.1}` (`several`).
- **Numbers written another way.** A pack that writes 2,5 without saying `[numbers]` gets "invalid number" from the DSL, where JavaScript says how to declare the pack's way of writing numbers, and the DSL writes the stated answer back in the pack's numerals, "states ١٣" (`numbers_es`, `numbers_ar`).
- **An answer the DSL takes and JavaScript refused:** `x^{1/3}x^{5/3}` for `x^2` (`functions`).

### What the language cannot write

- Text: whether a word contains, starts or ends with another, its last word, and text joined from pieces (`counting-to-five`, `shapes-sort-and-make`, `princess-drawing-book`, `answers`, `stated`).
- An answer in words in each language a pack shows, which JavaScript chose by `language` (`ties`, `several_es`).
- On lists: a map, a slice, the position of an item or of the largest, a filter by a rule, and the length of a list of picture objects. Checks that need them are written out item by item for a fixed picture.
- A record looked up by a text key; `lcm` of more than two numbers; an `else if` on its own line.
- Math: `select` takes only a test on a polynomial, and `solve` refuses an equation in sine or cosine (`complex_trig`); factoring by grouping in several letters (`factoring`); `Product` of a quotient or with a root in a coefficient (`letters`); sorting irrational numbers; `zero(...)` past its work limit (`answers`); a cut through a solid named by the picture (`shapes`); `"£1"` read as a coin (`tools`).
- A second way that is a search: a spanning tree grown from one town (Prim's), a schedule's forward pass (`structure`), a search over a grid of numbers (`factoring`) or over multiples of π/12 (`complex_trig`).

### Answers the DSL does not read

`5\sqrt{\frac{2}{\pi}}` (`roots`), an answer with its unit in it, "12 square cm" (`stated`), two inequalities joined by `\text{ or }` (`factoring`), a sum such as 300 + 20 + 5 without `show_as = "math"` (`stated`, `answers`), and pieces written with `\text{otherwise}` (`graphs`).

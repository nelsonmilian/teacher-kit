# Roadmap

What is done, what comes next and what waits, as of 2026-12-06.

The gaps themselves are in the audit, [math-coverage-gaps.md](math-coverage-gaps.md). This page only says in what order they are taken.

## Done

- The twelve faults the audit said to fix whatever else is decided.
- Part 3, answers with a structure, and part 5, standard methods.
- Rational expressions (G03), the first gap of part 1.
- Exact numbers with no letter in them (G15 to G18 of part 2): several roots at once, any root, a root inside a root, and π or roots under a fraction. With them, the order and fraction form of an answer with π or a root (G43), an exact value handed to `Math` (G76), and √3/2 among words (G192).

54 of the audit's 263 rows are marked Fixed. 209 are open.

## Next: algebra and exact numbers (parts 1 and 2, 27 gaps left of 35)

The approach was chosen on 2026-12-06. Three things are done:

- **The library is in the repo, compressed.** See "How the library reaches the command line" below.
- **Rational expressions (G03) are built**, in the kit's own engine and not on the library. See "What G03 showed" below.
- **Exact numbers with roots and π (G15 to G18) are built**, in the kit's own engine too. The library checks them in a test. See "What G15 to G18 showed" below.

No answer check calls the library yet, and the page does not load it yet. Both gaps built so far were built without it. Whether the rest need it is the open question under "Next step".

The approach:

- **The kit's engine stays the only engine a check is written against.** A JavaScript algebra library, the [Compute Engine](https://github.com/cortex-js/compute-engine), sits behind it and works out what the engine's four kinds of exact value cannot. It is pinned to one version, 0.212.0.
- **A page loads the library only when its pack needs algebra.** Such an answer is checked again in the page like any other. The real artifact viewer loaded the library from the CDN and ran it on 2026-12-06.
- **The engine's own numbers stay where they are.** When this was decided, fractions, a root or π, and polynomials were 464 of the engine's 3,987 lines, and the rest of the engine used them in about 376 places. Moving them onto the library would also make every page load it, a grade 3 fractions sheet included.

### Why this and not the others

| | Extend the kit's engine | Compute Engine | SymPy |
|---|---|---|---|
| Who writes the algebra | The kit | The library | The library |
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

What the two gaps say about the rest:

- **The library is sound with one letter and numbers beside it, as far as values go.** It does not always give the simplest form, with a letter or without one.
- **With letters beside the main letter it is not complete.** Factoring in two letters (G12) and a formula solved for a letter showed the same in the trial. Each such result has to be proved by the engine before it is used, and where the proof fails the engine has to do the work or say that it cannot.
- **A gap that is polynomials underneath may not need the library.** Dividing one polynomial by another with a remainder (G55) is one to look at this way first.

### What has to be built around the library

- **A thin reader of stated answers.** The library reads school LaTeX. The kit first cuts a list at its commas, takes off a label such as `y =`, writes each ± out both ways, and puts a function's argument in brackets. Without the last step the library reads `\sin x \cdot 3` as sin 3x.
- **Sameness by trying numbers.** The library does not say whether two expressions with letters in them are equal. The kit puts numbers in for the letters, at 8 points to 50 digits, and only then asks the library to confirm. In the trial 10 of the 309 right statements were found equal by this alone.
- **Tests of form.** Lowest terms, factored, simplest radical and the rest are the kit's own: the trial needed fifteen. The library can check a form it cannot always produce. It leaves the cube root of 54 as it is.
- **A result that is not worked out has to be caught.** When the library cannot do something it hands the question back, with no error. A check must count that as not worked out.
- **Helpers where the library stops short.** Solving a formula for a letter fails often (V = ⅓πr²h for h), factoring and cancelling stop at one letter, and it does not turn sin x cot x into cos x. The trial wrote a helper for each. A recurrence with a constant term, and a sum with n inside it, it does not do at all.
- **Inequalities stay with the kit's engine.** The library solves none. The engine already solves those of first and second degree.
- **Kinds of letter.** A pack has no way to say that a letter is positive, whole or complex. About one trial problem in eight needed it.
- **The guards on a check.** A check has to work the answer out from the problem's numbers and not only write it down. Those rules read the engine's own names today. They have not been tried on a check that calls the library.
- **Where a page may not build code from text**, the library leaves some trig equations unsolved: 3 of the 48 harder problems. Node and the real viewer allow it. The kit's own browser test forbids it.

### How the library reaches the command line

Decided on 2026-12-06: the repo carries it, compressed.

- `web/vendor/compute-engine-0.212.0.tgz` is the release's own built files, 26 modules and its licence: 5.9 MB, 1.8 MB compressed.
- `tools/get_algebra.py` makes it from npm's tarball, after checking the tarball against the hash npm publishes. With `--check` it says whether the copy in the repo is that release, and `tools/check.py` runs that.
- `web/algebra.mjs` unpacks it into a folder of the run's own and loads it, with no network, in about 0.1 s.
- The four skills do not carry it yet. `tools/sync_skills.py` leaves it out until a check calls it. Then it adds 1.8 MB to each.

A page gets the same release from the CDN. That side is not built.

### Next step

Three gaps are left in part 2, and each is made of the numbers the engine now holds: a complex number (G06) is two of them, an exact trigonometric value (G07) is one, and a whole-number parameter (G42) is one with a letter beside it. They are the next to try in the engine.

**Open, and the owner's to decide:** whether the library still earns its place. It was chosen to work out what the engine's own numbers could not, and both gaps built so far turned out to be within the engine's reach, proved, with no download. The gaps where the library would do work the engine has nothing for are in part 1: trigonometric expressions (G08), derivatives and integrals of functions that are not polynomials (G10), logarithms and e left exact (G13), and a letter in a power (G14). Trying the library on one of those, with the page's side built, would settle it either way. Until then the page's side stays unbuilt and the skills do not carry the library.

## Then: the rest of the audit (182 open rows)

The order among these is not set.

| Part | Open | What it is |
|---|---|---|
| 4 | 7 | Answers that are a word, a judgment or a proof |
| 6 | 11 | One answer, in one form, in one language, for each problem |
| 7 | 16 | How an answer prints |
| 8a | 22 | Pictures: graphs on the plane |
| 8b | 18 | Pictures: geometry diagrams and solids |
| 8c | 12 | Pictures: data displays |
| 8d | 8 | Pictures: diagrams of structure |
| 8e | 21 | Pictures: number and measurement models for the younger grades |
| 8f | 1 | Pictures that print wrong |
| 9 | 11 | The text, the picture and the check are not tied to one another |
| 10 | 9 | Guards that a wrong check gets past |
| 11 | 9 | Math on a page that no code reads |
| 12 | 16 | Correct checks that are refused or warned about |
| 13 | 14 | Three places to run, three behaviours |
| 14 | 7 | Sheets and settings the kit does not offer |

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

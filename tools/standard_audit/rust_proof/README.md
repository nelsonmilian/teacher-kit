# What the Rust proof covers

Try `node src/kit_check.mjs teach '3x+2=5'`. [The example theorem](Example.lean) starts from the six ASCII bytes, proves `x = 1` and checks the ordered transcript. The first line subtracts 2 to give `3x = 3`. The second divides by 3. This example instantiates the general results below.

[The runner](verify.py) copies [the production Rust module](../../../rust/crates/kit-math/src/school.rs) and its seven children byte for byte into a temporary crate. Charon and [Aeneas](https://github.com/AeneasVerif/aeneas) translate them into `School.lean` on every run. Lean checks proofs about those generated functions. [The specification](Linear.lean) defines the meaning of expressions, operations, real solution sets and graphs. Every proof is stated against it.

## Read what is claimed

[Claims.lean](Claims.lean) is the list: 31 statements about the Rust code, each with its meaning in plain words above it. The standards map cites these and nothing else. [Proved.lean](Proved.lean) proves each claim from one theorem of the files below, and [Challenge.lean](Challenge.lean) repeats the claims with no proofs.

Every run hands the two to Lean’s own judge, `lake comparator`, with [this configuration](comparator.json). It accepts only when each proof is a proof of exactly the statement in the list, uses no axiom but `propext`, `Quot.sound` and `Classical.choice`, and is replayed by Lean’s kernel and by the five other checkers that ship with Lean, four of them written independently. A changed statement, a changed definition under a statement or one more axiom makes it refuse.

A claim uses names that other files define. The run counts them: to know exactly what the 31 claims say, a reader looks up 176 declarations of the translated Rust, 68 of the specification and 210 spread through the proof files. Add `--definitions FILE` to the short check below to list them.

## Read the proofs by input and output

| Entry point | What is quantified |
|---|---|
| [SpellAssignment.lean](SpellAssignment.lean) and [AllAssigned.lean](AllAssigned.lean) | For **every byte slice**, parsing succeeds with a particular result exactly when the [linear grammar](ReadAssignment.lean) assigns those bytes that meaning. The interpretation is unique. Dispatch falls back exactly on a grammar miss. A recognized, undefined expression is refused. For each defined assignment either simplification choice gives an exact solution and checked moves. |
| [AllRead.lean](AllRead.lean) | For **every byte slice**, the power reader succeeds exactly on the specified grammar. Dispatch distinguishes a grammar miss, a negative nonzero square target and a complete real solution set. |
| [Dispatch.lean](Dispatch.lean) and [Taught.lean](Taught.lean) | The production [assignment solver](../../../rust/crates/kit-math/src/school/assignment.rs) reads the original bytes and returns a typed result. Its `teach` method selects the route that the adapter renders. The proofs check the row, exact answer, all typed moves and the complete real solution set. An out-of-grammar input can fall back. A recognized division by zero returns an error. |
| [CheckedSteps.lean](CheckedSteps.lean) | Given any two rational affine rows and any of eight typed operations, the [Rust step checker](../../../rust/crates/kit-math/src/school/replay.rs) returns exactly the decision specified by `applyMove`. In particular, scaling by zero fails. A chain of successful calls with a checked final row certifies the complete solution set over the reals. |
| [VerifiedInput.lean](VerifiedInput.lean) | For every valid grouped script with at most two operations on `x`, parsing succeeds, the affine coefficients represent the intended expression, and elimination is exact. The typed teaching sequence for an isolated answer takes at most three moves including a swap. Every move passes the translated checker. Constant comparisons have a checked truth value. |
| [Classroom.lean](Classroom.lean) and [GradeSevenInput.lean](GradeSevenInput.lean) | All six one-step inequality layouts and four two-step equation layouts in [Families.lean](Families.lean), either placement, all applicable signs. Grouped and compact spellings have the same parse. Division by zero fails during preparation in the grouped language. |
| [GradeEight.lean](GradeEight.lean) and [Classroom.lean](Classroom.lean) | `px±q` and `p(x±q)` compared with `r` by any of four inequalities on either side, with `p ≠ 0`. The returned endpoint, direction and inclusion rule specify exactly the original solutions for every real value of `x`. |
| [Rows.lean](Rows.lean), [TwoSides.lean](TwoSides.lean) and [Board.lean](Board.lean) | Any already normalized affine row, including equal slopes. Two grouped scripts or two compact forms can be read from the same equation. Subtracting the right variable term, undoing the remaining operations and handling all or no solutions give checked transcripts. The optional first simplification preserves each side. |
| [AnyNumber.lean](AnyNumber.lean) | For **every implementation of numbers that is exact**, with no model in its place. `Sound` says what exact means: each of the nine operations the Rust code uses, when it returns on valid values, returns a valid value that means the exact result. For such an implementation, the answer that the [function that finds it](../../../rust/crates/kit-math/src/school.rs) returns for `ax+b` compared with `cx+d` holds for exactly the real numbers that satisfy the comparison, and the step checker approves exactly the steps that `applyMove` allows. Neither passes on an error of the implementation as a decision. |
| [Digits.lean](Digits.lean) and [Fractions.lean](Fractions.lean) | The [kit’s own fraction arithmetic](../../../rust/crates/kit-math/src/school/fraction.rs) (sign and base-2^32 digits of any size) satisfies `Sound` across all nine operations, so elimination and the step checker hold directly on `Ratio` with nothing assumed about a fraction library. |
| [FractionLesson.lean](FractionLesson.lean), [FractionEntry.lean](FractionEntry.lean), [PrepareNumber.lean](PrepareNumber.lean), [SolveNumber.lean](SolveNumber.lean) and [TeachNumber.lean](TeachNumber.lean) | For **every byte slice** entering `assignment::solve_fractions` on `Ratio`: when the Rust solver returns, a miss is outside the linear grammar, a refusal means undefined arithmetic, and a solved task has the exact real solution set. When `Work::teach` returns, every typed move preserves that solution set, passes the translated step checker on `Ratio` when it returns, and reaches the final answer and ray. |
| [PowerInput.lean](PowerInput.lean) and [PowerReal.lean](PowerReal.lean) | `v^2=n` or `v^3=n` in either order with any Latin ASCII letter. Target magnitude fits `u32` and square targets are nonnegative. The Rust parser preserves all fields. The solver returns exactly the real roots. A negative nonzero square target is refused. [PowerFloor.lean](PowerFloor.lean) proves the integer algorithm and its machine arithmetic bounds. [PowerChoice.lean](PowerChoice.lean) proves the choice between an integer and a symbolic root. |

There are two directions. The family proofs construct input bytes without assuming a successful parse. The reverse proofs reconstruct the written operands, grouping and comparison from an arbitrary accepted slice and account for every byte. Both results apply to the two specialized readers. A grammar miss may still be a valid expression in the broader classroom parser.

## Grammar and resource bounds

- The compact linear spelling uses `x`, no whitespace, ASCII signs, implicit products, and signed numerals like `3` and `-2/5`. Use `x/(2/3)` when the divisor is a fraction. In `-2/3x` the coefficient is `-2/3`. Each numerator magnitude and positive denominator is at most `2^127−1`. The grouped spelling writes every number as `(a/b)` and every binary operation with parentheses, as in `(((3/1)*x)+(2/1))=(5/1)`. Neither spelling permits a variable divisor. The [numeric grammar](ReadNumbers.lean) permits unreduced fractions and signed zero. Each variable side has one `x` and at most two operations. The grammar requires a variable on at least one side. Every such statement fits in 344 bytes, within the 512-byte reader guard.
- [Guard.lean](Guard.lean) bounds the isolated Grade 7 answer by 384 bits and 115 decimal digits per component. One example in the next larger input box needs more than 384 bits. [Resources.lean](Resources.lean) gives bounds for arbitrary valid grouped scripts of depth at most two. [RowBounds.lean](RowBounds.lean) uses a conservative 95-bit bound per input component for both sides of `ax+b=cx+d`. Bounds on coefficients or answers are separate from rendering and re-reading a transcript.
- Compact power assignments use ASCII `^`, a single equality and decimal digits without leading zeros. The syntax preserves the sign on `-0`. Either spelling of zero gives the same solution. A cube target can be negative. The proof covers a magnitude up to `4,294,967,295` and a length up to 15 bytes. The exact root is interpreted via a Mathlib order isomorphism on nonnegative reals.

## Where trust remains

The judge runs here with its sandbox off, because the sandbox needs Linux. The sandbox protects a machine from proofs written by a stranger. It adds nothing to what the judge decides about our own.

The linear functions are generic over numeric operations. For 25 of the 31 earlier claims Lean instantiates that interface with exact rational arithmetic and equality. Two claims in [AnyNumber.lean](AnyNumber.lean) hold for every implementation that is exact, and four claims in [Fractions.lean](Fractions.lean) and [FractionLesson.lean](FractionLesson.lean) hold directly for [the kit’s own fractions](../../../rust/crates/kit-math/src/school/fraction.rs) (`Ratio`) with nothing assumed about a fraction library. The [linear adapter](../../../rust/crates/kit-math/src/linear.rs) enters the proved core through `assignment::solve_fractions` and runs solving, teaching and step replay on `Ratio` for both readers, converting at the boundary in [numbers.rs](../../../rust/crates/kit-math/src/linear/numbers.rs) through [rational.rs](../../../rust/crates/kit-math/src/rational.rs) (`num`) only to parse numbers in the general reader, reduce fractions for display and enforce the 384-bit size limit on reduced values. The saved proof record also fingerprints the surrounding lesson adapter and shipped `kit_check.wasm` separately so changes there flag the record stale without extending the proof’s scope. The [power adapter](../../../rust/crates/kit-math/src/power.rs) materializes radicals and checks them by exact substitution. Those adapters, the boundary conversions, termination of the concrete `Ratio` calls, the general reader, the large-number and radical libraries, serialization, resource exhaustion, the compiler, source translation and runtime are outside these proofs. Neither a mathematical proof nor a passing row decides whether a story was modeled faithfully or a teacher’s explanation is appropriate.

## Prove it again

From the repository root on Apple silicon macOS, use Python 3.11+, Git, curl, tar, zstd and rustup. Install the pinned tools once. They take 6 to 8 GiB and leave the project’s installed toolchains in place.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch --keep
```

The tools go to `~/.local/share/teacher-kit/proof-tools`, or to the folder `KIT_PROOF_TOOLS` names, or to a folder written after `--keep`. After that, this runs the regular checks and then the proof. It downloads nothing.

```sh
python3 tools/check.py --proof
```

Run with `--fetch` again after a proof imports a Mathlib module the installation lacks. Without `--keep`, `--fetch` uses a temporary folder and removes it at the end.

The [setup script](reproduce_macos.py) checks SHA-256 digests for [Aeneas nightly b89ab1e](https://github.com/AeneasVerif/aeneas/releases/tag/nightly-2026.12.15-b89ab1e) and [Lean 4.36.0](https://github.com/leanprover/lean4/releases/tag/v4.36.0). It uses Rust nightly 2026-11-25 with rustc-dev and rust-src. The Aeneas release manifest pins the Mathlib and supporting package revisions. To reuse the two release archives by their original filenames, add `--archives /path/to/cache`. The Rust toolchain, Git revisions and Mathlib cache still need network access.

With the matching Aeneas release and Lean backend already prepared, put Lean 4.36.0 and Lake on PATH, select the Rust nightly above for the process and make the release libraries available to Charon. Then use the shorter check.

```sh
python3 tools/standard_audit/rust_proof/verify.py --aeneas /path/to/expanded-release --control
```

Use `--report dist/standard-audit/rust-proof.json` with either command to keep a local verification record. The short command also requires `--control` to produce a record. [standards.py](../standards.py) checks that the input hashes, theorem inventory, allowed axioms and negative controls still match. A saved record is for provenance. Rebuild it from trusted sources to verify the result.

A full run audits 245 named results about the Rust code plus 16 results of the specification, in [Linear.lean](Linear.lean), [Families.lean](Families.lean) and [Bounds.lean](Bounds.lean). The allowed axioms are `propext`, `Classical.choice` and `Quot.sound`. It then has the judge accept the 31 claims, before any control changes the Rust. The [23 controls](verify.py) each change one Rust line, retranslate and require an unsolved goal in the intended proof. They include reading digits in base nine, discarding a fraction or a minus sign, swapping the two sides, deleting an endpoint, changing the order of steps, ignoring a required swap, passing the wrong side to the tutor, ignoring half a submitted line, dropping the negative square root, breaking digit scaling or `one` in `fraction.rs`, and bypassing `solve::<Ratio>` with `Ok(None)`. Two controls allow one extra trailing byte in the respective readers. Those break the reverse proofs even though generated valid inputs still pass. A translation error or missing import fails the run.

Run the proof again whenever the Rust core, a Lean file or the toolchain changes.

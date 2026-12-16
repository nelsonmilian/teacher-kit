# What the Rust proof covers

Try `node src/kit_check.mjs teach '3x+2=5'`. [The example theorem](Example.lean) starts from the six ASCII bytes, proves `x = 1` and checks the ordered transcript. The first line subtracts 2 to give `3x = 3`. The second divides by 3. This example instantiates the general results below.

[The runner](verify.py) copies [the production Rust module](../../../rust/crates/kit-math/src/school.rs) and its six children byte for byte into a temporary crate. Charon and [Aeneas](https://github.com/AeneasVerif/aeneas) translate them into `School.lean` on every run. Lean checks proofs about those generated functions. A separate [specification](../Linear.lean) defines the meaning of expressions, operations, real solution sets and graphs. Both checks use the same mathematical namespace verbatim, up to `end Linear`.

## Read the claims by input and output

| Entry point | What is quantified |
|---|---|
| [SpellAssignment.lean](SpellAssignment.lean) and [AllAssigned.lean](AllAssigned.lean) | For **every byte slice**, parsing succeeds with a particular result exactly when the [linear grammar](ReadAssignment.lean) assigns those bytes that meaning. The interpretation is unique. Dispatch falls back exactly on a grammar miss. A recognized, undefined expression is refused. For each defined assignment either simplification choice gives an exact solution and checked moves. |
| [AllRead.lean](AllRead.lean) | For **every byte slice**, the power reader succeeds exactly on the specified grammar. Dispatch distinguishes a grammar miss, a negative nonzero square target and a complete real solution set. |
| [Dispatch.lean](Dispatch.lean) and [Taught.lean](Taught.lean) | The production [assignment solver](../../../rust/crates/kit-math/src/school/assignment.rs) reads the original bytes and returns a typed result. Its `teach` method selects the route that the adapter renders. The proofs check the row, exact answer, all typed moves and the complete real solution set. An out-of-grammar input can fall back. A recognized division by zero returns an error. |
| [CheckedSteps.lean](CheckedSteps.lean) | Given any two rational affine rows and any of eight typed operations, the [Rust step checker](../../../rust/crates/kit-math/src/school/replay.rs) returns exactly the decision specified by `applyMove`. In particular, scaling by zero fails. A chain of successful calls with a checked final row certifies the complete solution set over the reals. |
| [VerifiedInput.lean](VerifiedInput.lean) | For every valid grouped script with at most two operations on `x`, parsing succeeds, the affine coefficients represent the intended expression, and elimination is exact. The typed teaching sequence for an isolated answer takes at most three moves including a swap. Every move passes the translated checker. Constant comparisons have a checked truth value. |
| [Classroom.lean](Classroom.lean) and [GradeSevenInput.lean](GradeSevenInput.lean) | All six one-step inequality layouts and four two-step equation layouts in [Families.lean](../coverage/Families.lean), either placement, all applicable signs. Grouped and compact spellings have the same parse. Division by zero fails during preparation in the grouped language. |
| [GradeEight.lean](GradeEight.lean) and [Classroom.lean](Classroom.lean) | `px±q` and `p(x±q)` compared with `r` by any of four inequalities on either side, with `p ≠ 0`. The returned endpoint, direction and inclusion rule specify exactly the original solutions for every real value of `x`. |
| [Rows.lean](Rows.lean), [TwoSides.lean](TwoSides.lean) and [Board.lean](Board.lean) | Any already normalized affine row, including equal slopes. Two grouped scripts or two compact forms can be read from the same equation. Subtracting the right variable term, undoing the remaining operations and handling all or no solutions give checked transcripts. The optional first simplification preserves each side. |
| [PowerInput.lean](PowerInput.lean) and [PowerReal.lean](PowerReal.lean) | `v^2=n` or `v^3=n` in either order with any Latin ASCII letter. Target magnitude fits `u32` and square targets are nonnegative. The Rust parser preserves all fields. The solver returns exactly the real roots. A negative nonzero square target is refused. [PowerFloor.lean](PowerFloor.lean) proves the integer algorithm and its machine arithmetic bounds. [PowerChoice.lean](PowerChoice.lean) proves the choice between an integer and a symbolic root. |

There are two directions. The family proofs construct input bytes without assuming a successful parse. The reverse proofs reconstruct the written operands, grouping and comparison from an arbitrary accepted slice and account for every byte. Both results apply to the two specialized readers. A grammar miss may still be a valid expression in the broader classroom parser.

## Grammar and resource bounds

- The compact linear spelling uses `x`, no whitespace, ASCII signs, implicit products, and signed numerals like `3` and `-2/5`. Use `x/(2/3)` when the divisor is a fraction. In `-2/3x` the coefficient is `-2/3`. Each numerator magnitude and positive denominator is at most `2^127−1`. The grouped spelling writes every number as `(a/b)` and every binary operation with parentheses, as in `(((3/1)*x)+(2/1))=(5/1)`. Neither spelling permits a variable divisor. The [numeric grammar](ReadNumbers.lean) permits unreduced fractions and signed zero. Each variable side has one `x` and at most two operations. The grammar requires a variable on at least one side. Every such statement fits in 344 bytes, within the 512-byte reader guard.
- [Guard.lean](Guard.lean) bounds the isolated Grade 7 answer by 384 bits and 115 decimal digits per component. One example in the next larger input box needs more than 384 bits. [Resources.lean](Resources.lean) gives bounds for arbitrary valid grouped scripts of depth at most two. [RowBounds.lean](RowBounds.lean) uses a conservative 95-bit bound per input component for both sides of `ax+b=cx+d`. Bounds on coefficients or answers are separate from rendering and re-reading a transcript.
- Compact power assignments use ASCII `^`, a single equality and decimal digits without leading zeros. The syntax preserves the sign on `-0`. Either spelling of zero gives the same solution. A cube target can be negative. The proof covers a magnitude up to `4,294,967,295` and a length up to 15 bytes. The exact root is interpreted via a Mathlib order isomorphism on nonnegative reals.

## Where trust remains

The linear functions are generic over numeric operations. Lean instantiates that interface with exact rational arithmetic and equality. The runtime supplies [the rational implementation](../../../rust/crates/kit-math/src/rational.rs). The [linear adapter](../../../rust/crates/kit-math/src/linear.rs) passes the original bytes to the solver, handles a miss with the broader reader, selects a benchmark and converts typed lines to and from text. The [power adapter](../../../rust/crates/kit-math/src/power.rs) materializes radicals and checks them by exact substitution. Those adapters, the general reader, the large-number and radical libraries, serialization, resource exhaustion, the compiler, source translation and runtime are outside these proofs. Neither a mathematical proof nor a passing row decides whether a story was modeled faithfully or a teacher’s explanation is appropriate.

## Reproduce the translation

From the repository root on Apple silicon macOS, use Python 3.11+, Git, curl, tar, zstd and rustup. The command explicitly downloads tools and dependencies into temporary storage. Allow several gigabytes of temporary space, roughly 8 GiB in the pilot. It leaves the project’s installed toolchains in place.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch
```

The [setup script](reproduce_macos.py) checks SHA-256 digests for [Aeneas nightly b89ab1e](https://github.com/AeneasVerif/aeneas/releases/tag/nightly-2026.12.15-b89ab1e) and [Lean 4.36.0](https://github.com/leanprover/lean4/releases/tag/v4.36.0). It uses Rust nightly 2026-11-25 with rustc-dev and rust-src. The Aeneas release manifest pins the Mathlib and supporting package revisions. To reuse the two release archives by their original filenames, add `--archives /path/to/cache`. The Rust toolchain, Git revisions and Mathlib cache still need network access.

With the matching Aeneas release and Lean backend already prepared, put Lean 4.36.0 and Lake on PATH, select the Rust nightly above for the process and make the release libraries available to Charon. Then use the shorter check.

```sh
python3 tools/standard_audit/rust_proof/verify.py --aeneas /path/to/expanded-release --control
```

Use `--report dist/standard-audit/rust-proof.json` with either command to keep a local verification record. The short command also requires `--control` to produce a record. [standards.py](../standards.py) checks that the input hashes, theorem inventory, allowed axioms and negative controls still match. A saved record is for provenance. Rebuild it from trusted sources to verify the result.

A full run audits 206 named implementation results plus 16 imported certificate, family and size results. The allowed axioms are `propext`, `Classical.choice` and `Quot.sound`. The [20 controls](verify.py) each change one Rust line, retranslate and require an unsolved goal in the intended proof. They include reading digits in base nine, discarding a fraction or a minus sign, swapping the two sides, deleting an endpoint, changing the order of steps, ignoring a required swap, passing the wrong side to the tutor, ignoring half a submitted line and dropping the negative square root. Two controls allow one extra trailing byte in the respective readers. Those break the reverse proofs even though generated valid inputs still pass. A translation error or missing import fails the run.

Add `--mathlib-report dist/standard-audit/mathlib.json` to the macOS setup command to [check DSL results with the same library](../../../docs/math-capabilities.md). The library lookup and these result proofs are independent of the translation inventory. Editing a proposed benchmark mapping alone does not require a Rust translation.

The [certificate checks](../README.md#prepare-mathlib-once) and Rust translation now compile the same complete [Linear.lean](../Linear.lean) with the same Lean and Mathlib versions. The Rust proof still concerns the translated operations and stated input grammars. Compiling the separate certificate decoder does not prove the correctness of the decoder or its input.

Use `--checks all` with the macOS command to include fresh [reference and certificate checks](../coverage/README.md) and the [Grade 8 audit](../grade_eight.py) before the Rust translation. Use `--checks certificates` for just those classroom checks. A prepared project can run them with `python3 tools/check.py --proof`. Rebuild the translation whenever its Rust core, Lean sources or toolchain change.

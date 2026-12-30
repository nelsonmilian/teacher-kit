# Reuse a mathematical proof across benchmarks

**Start with the mathematics the problem actually needs.** A two-step equation and a two-step inequality can use the same affine solver. A negative scale reverses an inequality, and a graph must show the correct open or closed endpoint. The [Florida benchmarks](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=94) determine which of those outputs the student must supply.

Local map (`dist/standard-audit/capabilities.html`) · [Commands](../tools/standard_audit/README.md) · [See the Rust proof boundaries](../tools/standard_audit/rust_proof/README.md)

## Look up existing work

These commands use the shipped WebAssembly build, Node and Python. No Lean installation is needed to inspect the plan.

```sh
python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2
python3 tools/standard_audit/standards.py --impact linear.solve
python3 tools/standard_audit/standards.py --priorities
python3 tools/standard_audit/standards.py --order
python3 tools/standard_audit/standards.py --export dist/proof-map
```

`--order` ranks the unproved capabilities by how many benchmarks each next proof would complete. Open `dist/proof-map/capabilities.html`. Compare grades, filter by a capability and expand a benchmark for its source page. The CSVs give both directions of the map. Without a saved proof record the display identifies proposed work and source links only.

| What the map records | What it establishes |
|---|---|
| Proposed targets | Pi suggested matches from curriculum summaries. The edited [routes](../tools/standard_audit/capability_routes.tsv) cover all 635 benchmarks in 144 parent standards using [84 capabilities](../tools/standard_audit/capabilities.tsv). They prioritize review. |
| Rust implementation | [Aeneas](https://github.com/AeneasVerif/aeneas) translates the production Rust core (4,535 lines across `school.rs` and 24 children; 9,306 lines with tests). Lean checks 360 named results about the Rust code plus 16 results of the specification, and accepts 152 claims under stated assumptions. Sixty-four capabilities have links to these proofs — **all 64 strictly runtime-enforced** (gated by a production-only call-site audit requiring every distinctive checker live, with no standalone-only checkers; `finance` is runtime-enforced). They cover every capability in the proposed routes of all 298 K–8 benchmarks and of 471 of 635 benchmarks overall. The linear solver and pure-rational evaluators compute end-to-end on the math engine’s own proved fractions (`Ratio`); the wider math and DSL runtimes certify `num-bigint` results through the proved checkers (with output-guarding per-value histogram, expanded-form digit/total, non-tautological independence, irrational hypotenuse/distance, multi-point polynomial/quotient, zero-skip cell-decomposition region, unbounded interval, actual-root irrational/complex quadratic, `n × n` inverse, and arbitrary-precision `Ratio` fallback checks). Boundary conversions, display reduction, size capping and the general DSL/reader remain outside the proof. |
| Student actions | [All 635 benchmarks](../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) have a review of what the student hands in, the limits Florida sets and what a check must still establish. Pi drafted 618 of them and the strongest model approved each against Florida’s text. **277 K–8 benchmarks have checked examples and named Rust proof links**, each through [a worksheet pack of its own](../tools/standard_audit/README.md#bind-a-benchmark-through-a-worksheet-pack) (the five grade 7–8 linear and roots benchmarks moved from legacy generated lessons to packs backed by solver certificates). Twenty-one more are reviewed through a pack [a reader judges in full](../tools/standard_audit/README.md#a-reader-judges-what-code-cannot), with no proof link. Each link covers only the reviewed examples. |

Never add these counts together. Across the five grade 7 and 8 linear and roots benchmarks (now ordinary worksheet packs using `isolate` and `power_roots` solver certificates), 91 references reduce to **31 distinct claims**. Four use `linear.solve`. Two also use `linear.ray`. The fifth uses the power solver. Grade 7 allows symbols **or** a graph for its one-step inequalities. Grade 8 requires symbols **and** a graph for its two-step inequalities.

All 298 K–8 benchmarks have reviewed examples in worksheet packs: 277 link proved claims and 21 rest on a reader (zero legacy generated lessons). Across the 277 pack-linked K–8 benchmarks (including the five migrated linear and roots packs, which add 22 problems: 18 checked by code and 4 judged by a teacher), the 272 earlier packs held 1,401 problems (1,061 checked, 340 reader-judged) across 46 capabilities, with 1,874 references reducing to **98 distinct claims**; the five migrated packs add `linear.solve` (4), `linear.ray` (2), `linear.balance` (1) and `roots.solve` (1). Each pack has 3 to 10 problems. Every check passed a proved checker or solver certificate of a bound capability in the shipped binary. See each entry’s `remaining` in [us-fl.best-math-2025.review.json](../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) for the limits of this evidence.

## What the proof does not decide

Distinct formal expressions in e, π and logarithms are not assumed to have distinct numerical values (`rust/crates/math-engine-core/src/exact.rs`). Zero-equivalence for expressions with exp and log is undecidable in general (Richardson), so no proof assistant or CAS closes it. The engine refuses an unconfirmed comparison instead of guessing, and an estimate needs explicit rounding (`rounded(...)`). A proved checker guarantees that an accepted relation is the relation the checker states; it does not make the comparison decidable. The per-family scope table is in [the Rust proof README](../tools/standard_audit/rust_proof/README.md#proof-scope).

## Reproduce and extend the map

With [the pinned tools installed](../tools/standard_audit/rust_proof/README.md#prove-it-again), the first command proves the Rust code again and saves a record. The second puts that record in the map.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep --report dist/standard-audit/rust-proof.json
python3 tools/standard_audit/standards.py --export dist/proof-map --rust-report dist/standard-audit/rust-proof.json
```

## Find a theorem before writing one

Let Lean search Mathlib with `exact?`. State the precise goal and the hypotheses the engine can establish. For example, save the following as `FindFacts.lean`. With `T` set to [the kept installation](../tools/standard_audit/rust_proof/README.md#prove-it-again), run `(cd "$T/tools/backends/lean" && PATH="$T/lean/bin:$PATH" lake env lean /absolute/path/to/FindFacts.lean)`.

```lean
import Mathlib.Algebra.Order.Field.Basic
import Mathlib.Data.Rat.Cast.Order

variable {R : Type} [Field R] [LinearOrder R] [IsStrictOrderedRing R]

example (q : ℚ) : (q : R) = 0 ↔ q = 0 := by exact?
example (x y k : R) (hk : k < 0) : x * k ≤ y * k ↔ y ≤ x := by exact?
example (x y : R) (hx : 0 ≤ x) (hy : 0 ≤ y) : x ^ 2 = y ^ 2 ↔ x = y := by exact?
example (x y : R) (k : ℕ) (hk : Odd k) : x ^ k = y ^ k ↔ x = y := by exact?
```

On the pinned revision Lean finds `Rat.cast_eq_zero`, `mul_le_mul_right_of_neg hk`, `sq_eq_sq₀ hx hy` and `Odd.pow_inj hk`. Store the specific theorem or use the applicable simp lemmas in the proof. Keep the search out of the normal build. If a search misses, check the imports and the hypotheses. Dropping nonnegativity from the third example would admit `x = 2` and `y = −2`.

## Add another benchmark

The learner’s device runs the shipped checker. The following work happens during development.

1. Read the linked benchmark and clarifications. Record required actions and alternatives, including any method, modeling, representation or unit restrictions. [Pi’s draft](../tools/standard_audit/README.md#draft-what-each-standard-requires) for the standard is a starting point to correct, never the record.
2. Check `--plan` and `--impact`. [Search Mathlib](#find-a-theorem-before-writing-one) for a fact before writing a lemma. Add only the binding from the engine’s representation, domains and checked output to that mathematics.
3. Put provisional matches in `capability_routes.tsv`. Keep the shared dependencies in `capabilities.tsv` and the theorem bindings in [capabilities.py](../tools/standard_audit/capabilities.py). The validator rejects unknown names, duplicate or missing benchmarks and dependency cycles.
4. Add examples and proof links to the benchmark’s entry in [us-fl.best-math-2025.review.json](../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json) only after checking the intended benchmark, its boundaries and the actual lesson result. Keep requirements that remain open explicit. Each group in `requires` offers one or more alternatives. Every group must be satisfied.
5. Add a change to the Rust that the new proof must reject. Forty-four such mutations exercise the proofs today. A match proposed by a model can never promote a benchmark.

# Reuse a mathematical proof across benchmarks

**Start with the mathematics the problem actually needs.** A two-step equation and a two-step inequality can use the same affine solver. A negative scale reverses an inequality, and a graph must show the correct open or closed endpoint. The [Florida benchmarks](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=94) determine which of those outputs the student must supply.

[Open the local map](../dist/standard-audit/capabilities.html) · [Commands](../tools/standard_audit/README.md) · [See the Rust proof boundaries](../tools/standard_audit/rust_proof/README.md)

## Look up existing work

These commands use the shipped WebAssembly build, Node and Python. No Lean installation is needed to inspect the plan.

```sh
python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2
python3 tools/standard_audit/standards.py --impact linear.solve
python3 tools/standard_audit/standards.py --priorities
python3 tools/standard_audit/standards.py --order
python3 tools/standard_audit/standards.py --export dist/proof-map
```

`--order` ranks the unproved capabilities by how many benchmarks each next proof would complete. [The plan by capability](math-delegation/by-capability.md) uses it. Open `dist/proof-map/capabilities.html`. Compare grades, filter by a capability and expand a benchmark for its source page. The CSVs give both directions of the map. Without a saved proof record the display identifies proposed work and source links only.

| What the map records | What it establishes |
|---|---|
| Proposed targets | Pi suggested matches from curriculum summaries. The edited [routes](../tools/standard_audit/capability_routes.tsv) cover all 635 benchmarks in 144 parent standards using [84 capabilities](../tools/standard_audit/capabilities.tsv). They prioritize review. |
| Rust implementation | [Aeneas](https://github.com/AeneasVerif/aeneas) translates the production Rust core (4,535 lines across `school.rs` and 24 children; 9,306 lines with tests). Lean checks 376 theorems and 145 claims under stated assumptions. Sixty-four capabilities have links to these proofs — **63 strictly runtime-enforced** (gated by a production-only call-site audit requiring every distinctive checker live, completing strict runtime enforcement for all 298 K–8 benchmarks and 445 of 635 overall) and **1 standalone library checker** (9–12 `finance`, together completing proved route closure for 471 of 635 benchmarks). The linear solver and pure-rational evaluators compute end-to-end on the kit’s own proved fractions (`Ratio`); the wider math and DSL runtimes certify `num-bigint` results through the proved checkers (with output-guarding per-value histogram, expanded-form digit/total, non-tautological independence, irrational hypotenuse/distance, multi-point polynomial/quotient, zero-skip cell-decomposition region, unbounded interval, actual-root irrational/complex quadratic, `n × n` inverse, and arbitrary-precision `Ratio` fallback checks). Boundary conversions, display reduction, size capping and the general DSL/reader remain outside the proof. |
| Student actions | [All 635 benchmarks](../tools/standard_audit/reviewed.py) have a review of what the student hands in, the limits Florida sets and what a check must still establish. Pi drafted 618 of them and the strongest model approved each against Florida’s text. **278 benchmarks have checked examples and named Rust proof links**. Five use generated lessons and 273 use [a worksheet pack of their own](../tools/standard_audit/README.md#bind-a-benchmark-through-a-worksheet-pack). Twenty more are reviewed through a pack [a reader judges in full](../tools/standard_audit/README.md#a-reader-judges-what-code-cannot), with no proof link. Each link covers only the reviewed examples. |

Never add these counts together. Across the five lesson-linked grade 7 and 8 benchmarks, 82 references reduce to **31 distinct claims**. Four use `linear.solve`. Two also use `linear.ray`. The fifth uses the power solver. Grade 7 allows symbols **or** a graph for its one-step inequalities. Grade 8 requires symbols **and** a graph for its two-step inequalities.

All 298 K–8 benchmarks have reviewed examples: 278 link proved claims and 20 rest on a reader. Across the 273 pack-linked benchmarks, 1,818 references reduce to **91 distinct claims**. Their packs hold 1,398 problems: code works the answer to 1,059, and a reader judges the other 339 against what to look for. The checks span 46 capabilities. The number of benchmarks bound to each is `add` (53), `multiply` (41), `ratio` (18), `order` (17), `area` (14), `place` (14), `shape` (13), `units` (12), `summary` (9), `missing` (8), `perimeter` (8), `round` (8), `truth` (8), `count` (7), `partition` (7), `power` (7), `factors` (6), `plot.data` (6), `solid` (6), `angle` (5), `line` (5), `money` (5), `probability` (5), `time` (5), `transform` (5), `divide.remainder` (4), `equivalence` (4), `function` (4), `represent` (4), `rewrite` (4), `absolute` (3), `percent` (3), `polynomial` (3), `pythagoras` (3), `sequence` (3), `system` (3), `enumerate` (2), `expr` (2), `frequency` (2), `plane` (2), `real.order` (2), `similar` (2), `association` (1), `circle` (1), `express` (1), `inference` (1).data` (6), `solid` (6), `angle` (5), `line` (5), `money` (5), `probability` (5), `time` (5), `transform` (5), `divide.remainder` (4), `equivalence` (4), `function` (4), `rewrite` (4), `absolute` (3), `percent` (3), `polynomial` (3), `pythagoras` (3), `represent` (3), `sequence` (3), `system` (3), `enumerate` (2), `expr` (2), `frequency` (2), `plane` (2), `real.order` (2), `similar` (2), `association` (1), `circle` (1), `express` (1), `inference` (1). Each pack has 3 to 9 problems. Every check passed a proved checker of a bound capability in the shipped binary. See the [evidence by grade band](math-delegation/k8-pack-gaps.md) and each entry’s `remaining` for the limits of this evidence.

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
4. Add examples and proof links to the benchmark’s entry in [reviewed.py](../tools/standard_audit/reviewed.py) only after checking the intended benchmark, its boundaries and the actual lesson result. Keep requirements that remain open explicit. Each group in `requires` offers one or more alternatives. Every group must be satisfied.
5. Add a change to the Rust that the new proof must reject. Forty-three such mutations exercise the proofs today. A match proposed by a model can never promote a benchmark.

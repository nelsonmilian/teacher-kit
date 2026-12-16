# Reuse a mathematical proof across benchmarks

**Start with the mathematics the problem actually needs.** A two-step equation and a two-step inequality can use the same affine solver. A negative scale reverses an inequality, and a graph must show the correct open or closed endpoint. The [Florida benchmarks](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=94) determine which of those outputs the student must supply.

[Open the local map](../dist/standard-audit/capabilities.html) · [Rebuild the audit](../tools/standard_audit/README.md) · [See the Rust proof boundaries](../tools/standard_audit/rust_proof/README.md)

## Look up existing work

These commands use the shipped WebAssembly build, Node and Python. No classifier, public problem set or Lean installation is needed to inspect the plan.

```sh
python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2
python3 tools/standard_audit/standards.py --impact linear.solve
python3 tools/standard_audit/standards.py --priorities
python3 tools/standard_audit/standards.py --export dist/proof-map
```

Open `dist/proof-map/capabilities.html`. Compare grades, filter by a capability and expand a benchmark for its source page. The CSVs give both directions of the map. Without a saved proof record the display identifies proposed work and source links only.

| What the map records | What it establishes |
|---|---|
| Proposed targets | Pi suggested matches from curriculum summaries. The edited [routes](../tools/standard_audit/capability_routes.tsv) cover all 635 benchmarks in 144 parent standards using [84 capabilities](../tools/standard_audit/capabilities.tsv). They prioritize review. |
| Library declarations | The [import list](../tools/standard_audit/mathlib/Library.lean) checks 137 existing Lean and Mathlib declarations for 37 capabilities. The saved run includes the actual types and hypotheses. Availability alone gives no Rust guarantee. |
| Calculations | Lean checked 749 distinct results from 771 fixture examples across 373 benchmarks in 134 standards. Each applies to the specified DSL expression. The 36 polynomial identities hold for every real value of the variable in those expressions. |
| Rust implementation | [Aeneas](https://github.com/AeneasVerif/aeneas) translates the production Rust core. Lean checks the code under stated assumptions. Eight capabilities have links to these results. The linear solver assumes exact rational operations. |
| Student actions | [17 benchmarks](../tools/standard_audit/standards.py) have a review of their requirements. Five have checked lesson examples and named Rust proof links. All retain explicit limits. The remaining 618 still need action review. |

These sets overlap. Never add their counts together or infer that a passing expression covers the benchmark. Across the five linked grade 7 and 8 benchmarks, 58 references reduce to **25 distinct Rust theorems**. Four use `linear.solve`. Two also use `linear.ray`. The fifth uses the power solver. Grade 7 allows symbols **or** a graph for its one-step inequalities. Grade 8 requires symbols **and** a graph for its two-step inequalities.

## Use Mathlib directly

The [classroom checkers](../tools/standard_audit/README.md#prove-one-answer-or-the-generated-set), the calculation audit and the translated Rust modules use [one pinned Lean and Mathlib installation](../tools/standard_audit/README.md#prepare-mathlib-once).

| Reuse from Mathlib | What the project still proves |
|---|---|
| `Rat.cast_add`, `Rat.cast_div`, `Rat.cast_eq_zero` and sign lemmas | [Linear.lean](../tools/standard_audit/Linear.lean) transfers the normalized expression and every accepted step from exact rational coefficients to any linearly ordered field. The variable can be irrational. |
| `mul_lt_mul_right_of_neg` and `mul_le_mul_right_of_neg` | The step checker reverses the inequality for a negative factor. The final comparison and its ray denote the original solution set. The engine explicitly rejects zero factors and divisors. |
| `sq_eq_sq₀`, `Odd.pow_inj` and `NNReal.powOrderIso` | [Powers.lean](../tools/standard_audit/Powers.lean) checks the returned terms, their signs and the full solution set. [PowerReal.lean](../tools/standard_audit/rust_proof/PowerReal.lean) connects the translated Rust result to the same real root operation. |

[The auditor](../tools/standard_audit/mathlib_audit.py) runs the actual Rust DSL via WebAssembly. It translates the original operation tree and the typed Rust output into a Lean proposition. It never supplies the expected answer to Rust. For example, for `P("x+3").mul(P("x-2"))` Rust supplies the ascending coefficients `[-6, 1, 1]`. Mathlib's `ring` proves that `(x+3)(x−2) = −6+x+x²` for every real `x`. The same proof script handles all 36 identities, including compositions. A different example, `132/12`, is used by both MA.3.NSO.2.4 and MA.4.AR.2.2. A single checked result serves both rows.

- [`norm_num`](https://leanprover-community.github.io/mathlib4_docs/Mathlib/Tactic/NormNum.html) checks exact arithmetic. Lean's `decide +kernel` checks bounded lists and library operations, including extrema, floors, GCD and combinations.
- Explicit domain conditions rule out division by zero, zero to a nonpositive power and invalid ranges. The [polynomial translator](../tools/standard_audit/polynomial_claims.py) refuses variable denominators. Cancelling `x−2` from `(x³−8)/(x−2)` could discard an excluded value.
- The translator uses a restricted expression grammar. It is a trusted part of the result check. The 1,339 other rows of the 2,110-fixture matrix carry individual reasons for exclusion in this run. The operation order, original DSL spelling, WASM hash and source references are retained for the checked rows. A proof about one expression leaves the parser, evaluator implementation, grading, teaching prose and original modeling decision as separate obligations.

Set `KIT_MATHLIB` as in the [setup guide](../tools/standard_audit/README.md#prepare-mathlib-once). To use a different prepared project for an individual command, pass `--backend /path/to/project`.

```sh
python3 tools/standard_audit/mathlib_audit.py
python3 tools/standard_audit/mathlib_audit.py --reuse --dsl '132/12' --dsl 'P("x+3").mul(P("x-4"))'
python3 tools/standard_audit/standards.py --impact polynomial --mathlib-report dist/standard-audit/mathlib.json
```

The first command creates `mathlib.json` and `mathlib.lean` in `dist/standard-audit`. The second reads an optional trusted cache, prints the exact statements and results, and leaves the curriculum files untouched. The third shows the library statements for polynomial algebra.

To refresh fixtures quickly, run `python3 tools/standard_audit/mathlib_audit.py --reuse`. Rust runs again. A matching expression and identical proposition can reuse a local record from the same audited environment. With `KIT_MATHLIB` set, Lean checks only new declarations and new or changed calculations. The run reports both counts separately. Updating which capabilities use a theorem or which benchmarks use a capability requires only rebuilding the map. Changing imports, the Lean query macro, the proof generator or the pinned toolchain invalidates the cache. Omit `--reuse` for a fresh verification. A JSON record and file digests can detect stale data. They cannot authenticate a record supplied by someone else.

## Reproduce and extend the map

The optional Apple silicon setup checks the Rust translation and DSL examples with a single temporary toolchain. Use the last command on its own when records already exist.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch \
  --report dist/standard-audit/rust-proof.json \
  --mathlib-report dist/standard-audit/mathlib.json
python3 tools/standard_audit/standards.py --export dist/proof-map \
  --rust-report dist/standard-audit/rust-proof.json \
  --mathlib-report dist/standard-audit/mathlib.json
```

## Find a theorem before writing one

Check `--impact` first. For a missing fact, let Lean search the imported declarations with `exact?`. State the precise goal and the hypotheses the engine can establish. For example, save the following as `FindFacts.lean` and run `(cd "$KIT_MATHLIB" && lake env lean /absolute/path/to/FindFacts.lean)`.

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

To make a fact discoverable in the capability map, list it once in [Library.lean](../tools/standard_audit/mathlib/Library.lean). For example, the following entry shares the same negative-factor rule between the step checker and ray construction.

```lean
-- Used by linear.step linear.ray
#library_fact mul_le_mul_right_of_neg
```

The local command asks Lean for the declaration type and its axioms together. If the theorem already appears, extend its capability list. After adding a declaration, run `python3 tools/standard_audit/mathlib_audit.py --reuse` and rebuild the map. The map keeps the hypotheses available for later review.

## Add another benchmark

The learner’s device runs the shipped checker. The following work happens during development.

1. Read the linked benchmark and clarifications. Record required actions and alternatives, including any method, modeling, representation or unit restrictions.
2. Check `--plan` and `--impact`. Reuse a listed declaration when its hypotheses fit. Search upstream for missing library facts before writing a lemma. Add only the binding from the engine’s representation, domains and checked output to that mathematics.
3. Put provisional matches in `capability_routes.tsv`. Keep the shared dependencies in `capabilities.tsv` and the theorem bindings in [capabilities.py](../tools/standard_audit/capabilities.py). The validator rejects unknown names, duplicate or missing benchmarks and dependency cycles.
4. Add a reviewed action and examples in [standards.py](../tools/standard_audit/standards.py) only after checking the intended benchmark, its boundaries and the actual lesson result. Keep requirements that remain open explicit. Each group in `requires` offers one or more alternatives. Every group must be satisfied.
5. Add a failing example for an overly broad claim. Recheck the affected evidence. The six Mathlib controls include a wrong coefficient, invalid powers and a zero denominator. Twenty separate Rust mutations exercise the translated proof. Neither a classifier score nor a match proposed by a model can promote a benchmark.

# MA.7.AR.2 reference solver and Rust replay

Run `python3 tools/standard_audit/coverage/verify.py` at the repository root with Python 3.11+, Node 20+ and Lean 4.26.0. Put `lean` on PATH or set `LEAN` to its executable. The same run is part of `python3 tools/check.py --proof`. All temporary modules are rebuilt from the checkout. No dataset, model, Mathlib or saved report is required.

The runner audits 18 named results and allows only `propext`, `Classical.choice` and `Quot.sound` as axioms. Use `--proofs-only` to omit the finite Rust comparison.

| Source | Guarantee |
|---|---|
| [Linear.lean](../Linear.lean) | Nine results on normalization, exact solution sets, moves and certificates. |
| [Families.lean](Families.lean) | A Lean solver constructs an accepted exact result for each of ten typed forms with rational parameters, either placement, and every applicable comparator. Division by zero is undefined. |
| [Verified.lean](Verified.lean) | Three results about checking an arbitrary candidate against the original normalized row and using the reference answer if validation fails. This fallback exists only in the Lean exercise. |
| [Bounds.lean](Bounds.lean) | Four results covering component sizes for the one-step and two-step formulas and a counterexample at 128 bits. The parameter limit here is a proof domain. Production guards are unchanged. |

[Grid.lean](Grid.lean) and [Compare.lean](Compare.lean) generate 9,720 distinct statements for [the Wasm comparison](compare.mjs). Expect 8,928 isolated answers, 96 all-real, 624 empty and 72 refusals of division by zero. All 9,648 defined results must pass the independent certificate checker and [the original-input replay](Replay.lean) **without fallback**. Three valid and ten invalid or unrelated proposals test the validator separately. The runner prints hashes of the grid, Wasm and transcripts.

The generated cases overlap the classroom lesson audit. Keep these counts separate. Agreement on samples does not establish exhaustive Rust coverage. The [Rust translation proof](../rust_proof/README.md) connects the production elimination calculation to these same mathematical definitions. The typed input still needs a faithful translation from the learner's assignment.

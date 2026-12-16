# Decisions for the proof reviewer

**Use MA.7.AR.2 and MA.8.AR.2 as the first two cases.** The expensive work is deciding what counts as a correct solution and proving that the executable satisfies that contract. Ask for review again only when a counterexample, a changed assumption or a final proof warrants it.

## 1. State the guarantee before assigning implementation

For every valid typed problem `t` in the chosen family, require the following for the **Rust solver**.

1. Printing and parsing `t` preserves the assigned expression, grouping, unknown, relation and side. Keep the original assignment outside the candidate response.
2. On that input, `kit_math::linear::derive(statement, None)` terminates and returns a derivation. Every intermediate step fits the documented limits and is readable by the verifier.
3. Decoding the actual derivation against `t` succeeds. Every step preserves both directions of the solution relation. The final result contains **all and only** the correct values, including endpoint membership, the universal set or the empty set.
4. Record separately whether the assignment requires writing a model, a particular answer form, a graph, units, interpretation or an explanation. Verify every requested item before claiming a complete lesson.

The [certificate proof](../../tools/standard_audit/Linear.lean) proves soundness of accepted mathematical certificates. The [reference solver](../../tools/standard_audit/coverage/README.md) proves existence for the ten typed forms and gives a verified fallback inside Lean. **Record any fallback as a Rust miss.** An accepted normalized row alone does not establish the meaning of the original prose.

**Implementation results.** The [production module](../../rust/crates/kit-math/src/school.rs) and six children go through Charon and Aeneas. The [proof guide](../../tools/standard_audit/rust_proof/README.md) links the exact grammars, component bounds, affine rows, inverse steps, arbitrary typed proposals and power equations to Lean results. [The worked case](../../tools/standard_audit/rust_proof/Example.lean) begins with the bytes of `3x+2=5`. These discharge parts of obligations 1–3 for bounded input families. The complete path from arbitrary classroom text to an accepted rendered transcript remains open.

## 2. Start with a tractable Rust claim

Use the following domain to connect the remaining parts of the implementation. Production limits and the broader curriculum goal are unchanged.

- Take the ten forms in [the lesson scope](../ma7-ar2.md#what-is-covered), both placements and all four inequality signs. Use a single `x` and exact rational constants. Reject `x/0` as undefined. Include zero multipliers as constant comparisons in the solver.
- Use the proved grouped spelling with signed reduced constants, a positive denominator, explicit `*`, and parentheses around every constant and binary expression. The compact spelling also allows implicit products and integer constants. Check the [grammar](../../tools/standard_audit/rust_proof/README.md#grammar-and-resource-bounds) before extending either claim.
- Bound each reduced input numerator in magnitude and each denominator by `M = 2^127 − 1` for the resource theorem. The semantic result for the translated calculation already holds over all rational parameters in the valid typed family. Keep decimal notation, alternate letters, display bounds and the wider Rust grammar visible in the backlog.

**Why 127 bits?** For rational parameters bounded by M, the two-step answers are `(r ∓ q)/p` or `r/p ∓ q` for nonzero p. On clearing denominators their unreduced numerators have magnitude at most `2M³` and their positive denominators are at most `M³`. Reduction cannot increase either magnitude. The [formal formula bounds](../../tools/standard_audit/coverage/Bounds.lean) cover the endpoints and the intermediate quantities from undoing the scale and shift. The [translated calculation](../../tools/standard_audit/rust_proof/Guard.lean) returns an endpoint that fits 384 bits and 115 digits per component. Prove the Rust number implementation, general reader, rendering, reparse and wrapper termination separately.

**A larger box actually fails.** Let `m = 2^b − 1`, `y = m − 1` and `z = m − 2`. In `(1/m)x − z/y = y/z` the answer is `m(y²+z²)/(yz)`. The fraction is reduced since m is odd and each pair of m, y, z is coprime. At b = 127 the numerator has 382 bits. At b = 128 it has 385. The shipped solver accepts the first and returns `limit` on the second for both placements. Both statements use 209 ASCII bytes in [task A](A-limits.md). Increasing the guard merely moves this boundary.

## 3. Review the implementation connection

| Obligation | Code to connect | Evidence still needed |
|---|---|---|
| Read the original problem | `Task::parse`, `Reader::expression`, `Expression::attach` and `combine` in [linear.rs](../../rust/crates/kit-math/src/linear.rs) | Round trip from the formal family, exact arithmetic, no loss of grouping or variable identity |
| Produce the moves | `Task::propose`, `derive`, `replay` | Link the adapter to the translated inverses and checked steps, including its numeric operations, guards and rendering bounds |
| Cross the executable boundary | [Wasm adapter](../../src/kit_wasm.mjs), [transcript export](../../tools/standard_audit/lessons.py), Lean decoder | Preserve the caller’s input, each step, answer and ray. State exactly which translation, compiler and runtime components must be trusted. |
| Teach and assess | [lesson builder](../../rust/crates/kit-schema/src/linear.rs), [shared grader](../../web/core.js) | Separate evidence for model, fee or rate meaning, equivalent student work, requested drawing and language |

**Next proof target.** The grouped and compact results include `p−x` on either side. The [assignment proof](../../tools/standard_audit/rust_proof/AllAssigned.lean) checks both directions of the grammar and the typed route sent to the renderer. The [library inventory](../math-capabilities.md) exposes existing theorems and their hypotheses for reuse. Connect the actual numeric instance and the wrapper's call site to that proof. For every admitted input require that the wrapper selects the expected branch and that each emitted line re-reads with the same meaning under the production limits. Keep the general reader's decimal and repeated-term spellings separate until proved. The finite Wasm regression in [linear_assignment.test.mjs](../../web/test/linear_assignment.test.mjs) exercises these calls. For a failure, preserve the smallest input and actual return status.

## 4. Decide what may be claimed

Keep one row per benchmark action and family. Record the source and clarification, domain, required outputs, theorem or test, build identity, negative control, counterexample and outstanding review. Maintain separate columns for reference proof, Rust proof, observed Rust behavior and lesson fidelity. A test passing changes only its evidence column. For example, accepting a different notation for a student's answer can be correct while changing the story that was assigned is an error.

Only a reviewer can decide whether a clarification is covered, a guard can change, a proof assumes its conclusion or a failure requires revising the domain. Return just the smallest counterexample, the conflicting requirement, and the decision needed. Leave unsupported and untested work visible.

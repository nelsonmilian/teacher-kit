# Decisions for the proof reviewer

**Start with MA.7.AR.2.** The expensive work is deciding what counts as a correct solution and proving that the executable satisfies that contract. Ask for review again only when a counterexample, a changed assumption or a final proof warrants it.

## 1. State the guarantee before assigning implementation

For every valid typed problem `t` in the chosen family, require the following for the **Rust solver**.

1. Printing and parsing `t` preserves the assigned expression, grouping, unknown, relation and side. Keep the original assignment outside the candidate response.
2. On that input, `kit_math::linear::derive(statement, None)` terminates and returns a derivation. Every intermediate step fits the documented limits and is readable by the verifier.
3. Decoding the actual derivation against `t` succeeds. Every step preserves both directions of the solution relation. The final result contains **all and only** the correct values, including endpoint membership, the universal set or the empty set.
4. Record separately whether the assignment requires writing a model, a particular answer form, a graph, units, interpretation or an explanation. Verify every requested item before claiming a complete lesson.

The [certificate proof](../../tools/standard_audit/Linear.lean) proves soundness of accepted mathematical certificates. The [reference solver](../../tools/standard_audit/coverage/README.md) proves existence for the ten typed forms and gives a verified fallback inside Lean. **Record any fallback as a Rust miss.** An accepted normalized row alone does not establish the meaning of the original prose.

**First implementation result.** The [production calculation](../../rust/crates/kit-math/src/linear/order.rs) is now translated to Lean. [Elimination.exact_real](../../tools/standard_audit/rust_proof/Elimination.lean) proves exact answers and point or ray membership for every valid member of the ten forms given the Lean-normalized row and exact arithmetic. [Guard.lean](../../tools/standard_audit/rust_proof/Guard.lean) proves the returned endpoint fits the stated size bound. [Reflected.lean](../../tools/standard_audit/rust_proof/Reflected.lean) checks a composition of the production functions for the `p−x` route. These results cover part of obligations 2 and 3. The entire Rust path from a string to an accepted teaching transcript remains open.

## 2. Start with a tractable Rust claim

Use the following domain to connect the remaining parts of the implementation. Production limits and the broader curriculum goal are unchanged.

- Take the ten forms in [the lesson scope](../ma7-ar2.md#what-is-covered), both placements and all four inequality signs. Use a single `x` and exact rational constants. Reject `x/0` as undefined. Include zero multipliers as constant comparisons in the solver.
- First use a canonical ASCII spelling. Parenthesize signed reduced constants, use decimal integer digits and a positive denominator, no exponent or whitespace, explicit `*`, and group every binary expression. Later prove and test other spellings separately.
- Bound each reduced input numerator in magnitude and each denominator by `M = 2^127 − 1` for the resource theorem. The semantic result for the translated calculation already holds over all rational parameters in the valid typed family. Keep decimal notation, alternate letters, display bounds and the wider Rust grammar visible in the backlog.

**Why 127 bits?** For rational parameters bounded by M, the two-step answers are `(r ∓ q)/p` or `r/p ∓ q` for nonzero p. On clearing denominators their unreduced numerators have magnitude at most `2M³` and their positive denominators are at most `M³`. Reduction cannot increase either magnitude. The [formal formula bounds](../../tools/standard_audit/coverage/Bounds.lean) cover the endpoints and the intermediate quantities from undoing the scale and shift. The [translated calculation](../../tools/standard_audit/rust_proof/Guard.lean) returns an endpoint that fits 384 bits and 115 digits per component. Prove the Rust number implementation, parser, rendering, reparse and termination separately.

**A larger box actually fails.** Let `m = 2^b − 1`, `y = m − 1` and `z = m − 2`. In `(1/m)x − z/y = y/z` the answer is `m(y²+z²)/(yz)`. The fraction is reduced since m is odd and each pair of m, y, z is coprime. At b = 127 the numerator has 382 bits. At b = 128 it has 385. The shipped solver accepts the first and returns `limit` on the second for both placements. Both statements use 209 ASCII bytes in [task A](A-limits.md). Increasing the guard merely moves this boundary.

## 3. Review the implementation connection

| Obligation | Code to connect | Evidence still needed |
|---|---|---|
| Read the original problem | `Task::parse`, `Reader::expression`, `Expression::attach` and `combine` in [linear.rs](../../rust/crates/kit-math/src/linear.rs) | Round trip from the formal family, exact arithmetic, no loss of grouping or variable identity |
| Produce the moves | `Task::propose`, `derive`, `replay` | Invariant for the reverse list of inverses, swaps, `p−x`, signs, division guards, constant branch and size bounds |
| Cross the executable boundary | [Wasm adapter](../../src/kit_wasm.mjs), [transcript export](../../tools/standard_audit/lessons.py), Lean decoder | Preserve the caller’s input, each step, answer and ray. State exactly which translation, compiler and runtime components must be trusted. |
| Teach and assess | [lesson builder](../../rust/crates/kit-schema/src/linear.rs), [shared grader](../../web/core.js) | Separate evidence for model, fee or rate meaning, equivalent student work, requested drawing and language |

**Next proof target.** For the canonical spelling of `p−x ≤ r` and `p−x < r` on either side, prove that parsing succeeds, returns the expected variable and sign, and constructs exactly the intercepts, slopes and inverse list consumed by the translated functions. Produce the parser and step bounds as conclusions. Require a direct link to the Rust code. The finite Wasm regression in [linear_assignment.test.mjs](../../web/test/linear_assignment.test.mjs) exercises these calls but cannot establish the quantified claim. For a failure, preserve the smallest input and actual return status.

## 4. Decide what may be claimed

Keep one row per benchmark action and family. Record the source and clarification, domain, required outputs, theorem or test, build identity, negative control, counterexample and outstanding review. Maintain separate columns for reference proof, Rust proof, observed Rust behavior and lesson fidelity. A test passing changes only its evidence column. For example, accepting a different notation for a student's answer can be correct while changing the story that was assigned is an error.

Only a reviewer can decide whether a clarification is covered, a guard can change, a proof assumes its conclusion or a failure requires revising the domain. Return just the smallest counterexample, the conflicting requirement, and the decision needed. Leave unsupported and untested work visible.

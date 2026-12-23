# Grading and verification

[All capabilities](README.md) · [Verification details](../math-verification.md) · [Proof boundaries](../../tools/standard_audit/rust_proof/README.md)

## Which question are you asking?

| Question | What Teacher Kit checks | Where to inspect it |
| --- | --- | --- |
| Does the authored answer follow from the problem? | The pack checker evaluates the DSL against the supplied inputs and compares the stated answer. Inspect the overall result for doubts or invalid versions even when one item passes. | [Pack checks](../../tests/test_consolidation_contracts.py) |
| Is a student response acceptable? | The Rust grader uses the expected answer and requested form. Equivalent values can receive different decisions when the exercise asks for a particular representation. | [Grader](../../rust/crates/math-engine-grader/src/) and [student response cases](../../web/test/student_answers.test.mjs) |
| Does a proposed solution follow valid steps? | Supported one-variable equation lessons can replay operations on both sides and check them against the assignment. | [Linear balance cases](../../web/test/linear_balance.test.mjs) |
| What has a formal proof? | A proof concerns a particular checker, input domain and claim. Only the 25 translated Rust files in `verify.SOURCES` and the 152 claims in `Claims.lean` carry Lean formal proofs; `verify.RUNTIME` fingerprints exist solely for staleness/change detection and do not extend proof scope. | [Proof map](../math-capabilities.md) and [audit tests](../../tests/test_capability_audit.py) |
| Does an activity meet a standard? | A catalog entry identifies a target. Inspect the task, the required student action, the grading evidence and any human review separately. | [Standards audit](../../tools/standard_audit/README.md) |

The JavaScript ingestion boundaries ([math_engine_wasm.mjs](../../src/math_engine_wasm.mjs), [math_engine.mjs](../../src/math_engine.mjs), [check_answers.mjs](../../src/check_answers.mjs), and [grader.js](../../web/grader.js)) fail closed on unsafe JavaScript integers (outside `±(2⁵³ − 1)`), `BigInt`, non-finite numbers, and circular references before serialization, reporting the offending path while preserving exact raw JSON strings end to end.

## A correct answer can hide a wrong step

For `2x + 4 = 10`, subtracting four from both sides gives `2x = 6`. A proposed route that goes through `2x = 8` and ends at `x = 3` still contains a false line. An answer-only check sees the correct 3. A step check needs the intermediate operation and both equations.

The same distinction matters for generated lessons. A model can propose a solution. The assignment fixes the original problem and requested form. Free-form teaching prose still needs review. Under the R1/R2 enforcement rules, no-op rewrites, identity operations (such as adding zero or multiplying by one), and round-trip loops that return to an earlier equation are rejected; valid non-minimal routes without repeated lines remain mathematically valid and distinct from teaching quality.

For an identity such as `2(x+1) = 2x+2`, the grader accepts “infinitely many” and “infinitas” when the checked derivation matches the assigned equation. An arbitrary infinite set need not contain every real number.

## Written fractions

The [fraction pilot](../../tests/test_typed_fractions_pilot.py) targets nonnegative whole numerators with a common positive denominator. For `2/6 + 1/6`, the intended work shows `3/6` before reducing to `1/2`. A displayed subtotal of `4/6` must fail even if the final answer says `1/2`.

The caller sets the operands, form and strict mode. A proposal can name a fraction or a subtotal and reuse that name. Every binding must contribute to the result. The checker rejects an unused alias even when another name points to the same value. A conditional that returns a copy of the givens cannot stand in for a direct reference.

For a whole-number result, the generated grading rule requires an integer. A student writing `14/7` for `2` gets feedback about the requested form. Ordinary exercises that only display an answer as an integer still accept equivalent numbers.

Run the shipped engine from the repository root to inspect a checked lesson.

```sh
node --input-type=module <<'JS'
import { loadMathEngineWasm } from "./src/math_engine.mjs";
import { lessonText } from "./src/math_engine_wasm.mjs";
const engine = await loadMathEngineWasm();
const task = { left: ["a", "d"], right: ["b", "d"], form: "reduced", strict: true };
const proposal = "let s = Fraction(given.a, given.d) + Fraction(given.b, given.d)\ns.simplest()";
const result = engine.fractionLesson(task, { a: 2, b: 1, d: 6 }, proposal);
if (!result.ok) throw new Error(result.error);
console.log(lessonText(result.lesson).steps);
JS
```

Before extending that claim to another operation, check a valid path, an invalid path with the right final answer, and a missing proposal in strict mode. Compare native Rust and shipped WebAssembly results, then inspect the rendered work. The pilot does not establish general verification of arbitrary explanations.

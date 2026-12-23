# Machine-checking proposed solution steps

## Decision

The authoring assistant proposes a solution. Rust checks each transition against a fixed problem and generates the mathematical lines and rule explanations that reach the learner. A worksheet can be built offline. No model call belongs in the engine or the student page.

The caller owns the original task, including the givens, units, domain and requested form. If an assistant also drafts the problem, freeze that draft before asking for a solution. Verification establishes correctness relative to that draft. A teacher still checks that the draft represents the story and learning goal.

## 1. Use the existing linear path today

Give the model this instruction with a separate immutable statement.

> Return only a JSON array of proposed steps. Use the allowed rules and exact operands from the linear lesson contract. Each `after` is the full resulting left side, relation and right side. Use one legal operation per line. Finish with the variable isolated on the left for a unique solution. Do not return a replacement problem, checker, answer, code or prose. If you cannot express the route, report unsupported separately.

For `3x+2=5` a proposal is

```json
[
  {"rule":"subtract","operand":"2","after":["3x","=","3"]},
  {"rule":"divide","operand":"3","after":["x","=","1"]}
]
```

Require a nonempty array at the authoring boundary. The existing lesson API generates its own route when steps are missing or null. That is useful for generation, but it cannot establish that a model supplied valid steps.

```js
// Run from the repo root in Node with --input-type=module.
import { loadMathEngineWasm } from "./src/math_engine.mjs";
const engine = await loadMathEngineWasm();
function checkProposal(original, steps) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return { ok: false, error: "Supply the proposed steps." };
  }
  return engine.linearLesson(original, { steps });
}
```

For a worksheet, populate only `problem.math.steps` under the existing `operation = "isolate"` after a successful check. Keep the statement and other options under caller control. See [the pack contract](../../reference/pack-format.md) and [existing alternate-route tests](../../web/test/linear_balance.test.mjs).

Reproduce the accepted route from the repository root.

```sh
node src/math_engine.mjs teach '3x+2=5' '{"steps":[{"rule":"subtract","operand":"2","after":["3x","=","3"]},{"rule":"divide","operand":"3","after":["x","=","1"]}]}'
```

Change the first right side to 4 while retaining the final answer. The build must fail at step 1. Never retry by removing `steps`, changing the input or substituting an automatically solved route and crediting the proposal. Feed the first diagnostic back to the author, request corrected steps only and replay from the original. After two failed corrections, flag for review. This retry limit is a proposed authoring policy.

## 2. Implement one new family in Rust

Start with addition of two nonnegative fractions with a common positive denominator. Use the existing fraction representation and exact comparisons in [school/fraction.rs](../../rust/crates/math-engine-core/src/school/fraction.rs). Follow [linear.rs](../../rust/crates/math-engine-core/src/linear.rs) for replay and [the lesson adapter](../../rust/crates/math-engine-schema/src/linear.rs) for generated fields. Keep the written numerators and denominators alongside their exact value because normalization erases the teaching step.

For the fixed task `3/5 + 4/5`, requesting a mixed number, the following is a proposed contract, not current syntax.

| Proposed rule | Proposed result | Rust must check |
|---|---|---|
| Add like fractions | 7/5 | The current operands share a denominator. The new numerator is exactly their sum and the denominator is unchanged. |
| Convert to mixed | 1 2/5 | The quotient and remainder reconstruct 7 with divisor 5. The remainder is nonnegative and below 5. |

Render `(3+4)/5` from the validated operands. This avoids adding a general expression rewrite engine. If reduction is requested, check the common factor, exact division of both terms and the final reduced form. Specify zero, proper fractions and whole numbers explicitly. Reject an unsupported task before checking any proposed steps.

For the pilot, use small typed records for the resulting fraction or mixed number. Reuse existing parsing where it preserves the written form. Reject unknown fields, unrelated computations, invalid operations, missing steps and unfinished solutions. Independently compare the terminal value to the original sum with `check_sum` and check the requested form. Keep the rule-specific checks in Rust. No mirrored evaluator in Python or JavaScript.

## 3. Prove the boundary before expanding

Run one shared table of input, proposed steps and expected failure location through native Rust and the shipped WASM. Include a real worksheet build and an installed-plugin build. Confirm the rendered lines, hints and key use the checked values in English and Spanish.

| Control | Expected |
|---|---|
| 3/5 + 4/5 → 7/5 → 1 2/5 | Accept |
| 3/5 + 4/5 → 7/10 → 1 2/5 | Reject the first step despite the correct ending |
| 3/5 + 4/5 → 14/10 under the add-like-fractions rule | Reject the undeclared rescaling despite equal value |
| 2 + 5 = 7 substituted for the numerator computation | Reject unrelated operands or exclude them by construction |
| 2/6 + 1/6 → 3/6 → 1/2 | Accept a valid reduction and preserve the intermediate sixths |
| Zero denominator, wrong remainder, swapped problem, changed answer or unsupported rule | Reject each independently |
| Correct value in the wrong requested form | Reject as incomplete |
| Extra unverified explanation contradicts a checked line | Exclude from verified output or label separately for review |

For multi-version packs, require stable problem identity, correctly resolved givens and one result for each expected problem or part in each version. Close the known direct-JSON version gaps before granting pack-wide verification. A single checked solution does not certify a whole pack.

Use the existing build and release checks, refresh proof evidence when affected and sync bundled skills. Report production size, number of independent implementations and deleted duplicate logic. Keep human review, mathematical verification and formal proof distinct.

## 4. Expand only after the pilot passes

Next candidates are unlike denominators, proportional reasoning and geometric formulas with units. Add one reusable mathematical rule at a time. Require two different contexts for each new rule and an incorrect route that ends at the correct value. Use the existing final-answer checker for unsupported topics and mark their reasoning as unverified. Avoid a general framework until multiple families demonstrate the same need.

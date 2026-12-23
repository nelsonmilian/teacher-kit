# A checked lesson for Florida MA.7.AR.2

**Status on December 15, 2026.** Teacher Kit generates and checks one-step inequalities and two-step equations over the reals with exact rational coefficients. It checks a solution against the separate, original assignment. Lean proves the translated Rust core on two precise input grammars. The course-level claim is limited to the language, lesson templates and representations below.

## What the learner sees

```sh
node src/math_engine.mjs teach '3x+2=5'
```

1. Subtract 2 from both sides. Removing the same amount keeps both sides equal. Now `3x = 3`.
2. Divide both sides by 3. Dividing by the same nonzero number preserves equality. Now `x = 1`.
3. Check by substitution. `3(1) + 2 = 5`. Both transformations are reversible, so no other solution was lost.

The calculation alone takes one DSL call, `isolate("3x+2=5")`. For the full lesson, give the engine the original assignment. To cite the standard a lesson works to, put it in the pack’s `[cite]` table; a standalone items file cites nothing, and `math.benchmark` from format version 1 is refused. For example, the following standalone items file generates questions in both languages.

```toml
checker = "dsl"
langs = ["en", "es"]

[[item]]
id = "total"
math = { operation = "isolate", statement = "24=3(t+2)", prompt = "tickets" }

[[item]]
id = "order"
math = { operation = "isolate", statement = "5/6<=-2/3*x", prompt = "words", graph = true }
```

Run `node src/check_answers.mjs --items items.toml`. The [eleven-problem pack](../tests/fixtures/ma7_linear.toml) uses the same shorthand under `[[problem]]` with an ID, level and form. The [pack format](../reference/pack-format.md#generate-a-checked-algebra-lesson) includes a proposed route.

## What belongs to the model and the engine

Keep the source assignment under the caller’s control. An LLM may choose a prompt format, select a supported real context or propose a sequence of typed moves. Rust derives the result, checks each step, generates the question, three hints, answer, reasoning and any ray, and checks those fields when the expanded pack is loaded. A replacement answer and a matching replacement check cannot override a retained statement. If an LLM can replace the entire assignment before verification, a correct calculation can still answer the wrong question.

```js
import {loadMathEngineWasm} from "./src/math_engine.mjs";

const kit = await loadMathEngineWasm();
const original = "3x+2=5";
const steps = [
  {rule: "divide", operand: "3", after: ["x+2/3", "=", "5/3"]},
  {rule: "subtract", operand: "2/3", after: ["x", "=", "1"]},
];
const r = kit.linearLesson(original, {steps, lang: "en"});
if (!r.ok) throw new Error(r.error);
const checked = kit.verifyLinear(original, r.derivation);
if (!checked.ok) throw new Error(checked.error);
console.log(checked.formatted, r.lesson.solution.en);
```

The example divides first. The generated wording follows the submitted method. The last solution line uses the pack’s `{}` answer slot. Use `lessonText(r.lesson, "en")` from `src/math_engine_wasm.mjs` for plain text. With a separate certificate, pipe JSON to `node src/math_engine.mjs verify-linear '3x+2=5'`. A wrong operation, operand, intermediate result, order sign, final form, endpoint or changed assignment fails. The CLI returns a nonzero exit status.

The LLM can build dialogue around these checked facts. A claim in unrestricted prose needs its own verification or review. An upstream story needs an independently established translation into the assigned math. A correct derivation alone cannot certify that translation.

## What is covered

The engineering target comes from [Florida B.E.S.T., printed page 80](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=85). Its two benchmarks involve writing, solving and representing or interpreting the result. We exercise both placements of the expression containing the unknown.

| Benchmark | Assignment and presentation | What is checked |
|---|---|---|
| MA.7.AR.2.1 | `px`, `x/p`, `x±p` or `p±x` compared with `q` using `<`, `≤`, `>` or `≥`. Use symbols or mathematical wording. | The written model for words, the isolated comparison, order reversal under negative scaling and the complete ray. With `graph=true`, require endpoint, direction and inclusion as well as the algebraic answer. |
| MA.7.AR.2.2 | `px±q=r`, `p(x±q)=r` and related one-scale, one-shift forms. Use symbols, mathematical wording, tickets or temperature. | The original relationship, exact transformations, isolated value, substitution and the requested contextual quantity. A per-order fee and a per-ticket fee produce different models. |

**Student work.** The on-screen grader accepts reversed sides, equivalent fractions and a correctly distributed model. It compares each side of the model separately, with domain checks, so the solved value or a different equation with the same root cannot replace the model. Writing `3x+2=5` or `2x=2` in the solution box does not earn credit. For a non-generated item use `response = { kind = "isolated", variable = "x" }` with `show_as = "math"`. Existing equivalence tasks retain their original grading. Handwritten work, freehand drawings and free-text reasoning remain for teacher review. The on-screen pages include the key for local grading. Distribute the printable student sheet when the answers must stay private.

**Input boundary.** Use a single ASCII letter, integers, terminating decimals or fractions, parentheses and arithmetic with exact constant operands. A letter may occur once on the variable side. Put fractional divisors in parentheses. Multiplication may be implicit before a letter or group. In this DSL the letter is a number, so `x(3)` means `x*3`. Use explicit multiplication when translating a problem. The parser uses ordinary left-to-right multiplication and division at equal precedence. It recognizes the classroom symbols `× · ÷ − ≤ ≥`.

A lesson needs an invertible scale when an operation scales the unknown. A zero coefficient can instead give the whole real line or the empty set. The lower-level solver reports these separately. It refuses division by zero, unsupported forms such as nonlinear products, and inputs outside its limits. A refusal has no solution attached.

**Bounds.** The Rust parser caps a statement or side at 512 UTF-8 bytes, a numeric token at 120 bytes, parser depth at 24 and expression reads at 96 per side. It checks 384-bit bounds on normalized coefficients. The verification API permits 16 moves and a 64 KiB request. Lessons allow eight solution lines, including an optional model. Generated graphs require the floor of the endpoint between −10,000 and 10,000. The ticket template uses 2–100 tickets and positive exact cent amounts. The temperature template uses a nonzero shift and a time within 12 hours of noon. The English and Spanish prompts are templates. These limits describe guardrails and supported use, without a guarantee of parser completeness at the resource limits.

## What is proved

[Linear.lean](../tools/standard_audit/rust_proof/Linear.lean) is the specification. It defines what an expression, a move, a solution set and a ray mean, and proves the following about that meaning with Lean 4.36.0 and Mathlib. Every proof about the Rust code is stated against it.

- A successfully normalized expression has the stated affine value for every input. Division requires an everywhere-defined nonzero constant denominator.
- Each accepted move preserves the full solution set in both directions. Multiplying or dividing by zero cannot be a step. A negative scale reverses order. The final comparison and the returned ray describe the same set.
- Direct elimination produces an equivalent predicate when the slope difference is nonzero. For equal slopes the truth value is constant. For a normalized variable on one side and a nonzero slope, the checker has a constructive accepted route from either placement.
- The specification’s checker uses exact rationals. `rational_certificate_sound` and `rational_constant_sound` prove that its accepted certificates remain valid at **every** value of any linearly ordered field, including irrational real values. Mathlib’s `Rat.cast_*` lemmas preserve arithmetic, zero tests and signs when converting a rational coefficient into the field. One proof covers all eight moves. The project checks where the moves are defined and when a ray must reverse.

Run `python3 tools/check.py --proof` to have Lean check every proof again, with [the pinned tools](../tools/standard_audit/rust_proof/README.md#prove-it-again). The runner rejects a proof hole and any axiom beyond the standard `propext`, `Classical.choice` and `Quot.sound`.

### What is proved about production Rust

The [Rust proof](../tools/standard_audit/rust_proof/README.md) uses Aeneas, Lean 4.36.0 and Mathlib. It translates the [shared Rust core](../rust/crates/math-engine-core/src/school.rs). For the [ten supported forms](../tools/standard_audit/rust_proof/Taught.lean), the theorem starts from compact or fully grouped bytes and proves successful parsing and exact construction of the affine row. It covers either placement, every applicable sign and the component bounds below. It proves the typed moves pass [the translated checker](../tools/standard_audit/rust_proof/CheckedSteps.lean), including order reversal. It checks the solution set for every real value of the unknown. A zero slope produces a checked truth value.

[The worked example](../tools/standard_audit/rust_proof/Example.lean) proves the six bytes of `3x+2=5` give exactly `x=1` and the two operations shown above. The family proof covers unboundedly many values of the real unknown. The allowed numerals in the input have a finite size. The [elimination theorem](../tools/standard_audit/rust_proof/Elimination.lean) alone permits all valid rational parameters after normalization.

With reduced input numerators in magnitude and denominators at most 2^127−1, every isolated endpoint from that calculation fits the 384-bit component guard. At 128 bits there is a [proved counterexample](../tools/standard_audit/rust_proof/Guard.lean). These are mathematical bounds on the exact result. They leave the production input and display limits unchanged.

The compact linear reader uses `x` and no spaces. The [grammar proof](../tools/standard_audit/rust_proof/SpellAssignment.lean) also covers unreduced fractions and signed zero. For any byte slice the [dispatch proof](../tools/standard_audit/rust_proof/AllAssigned.lean) distinguishes a grammar miss, undefined arithmetic and a checked solution. The [capability map](math-capabilities.md) shows which other benchmarks share these results.

The general reader, including decimal notation and alternate letters, relies on tests. The linear core now computes with [the math engine’s own fractions](../rust/crates/math-engine-core/src/school/fraction.rs), proved exact in [Fractions.lean](../tools/standard_audit/rust_proof/Fractions.lean) and wired from raw input bytes through solving, teaching and step checking in [FractionLesson.lean](../tools/standard_audit/rust_proof/FractionLesson.lean), conditional on the Rust calls returning. The external caller and general fallback, display reduction and size capping, string formatting, re-reading a printed step, serialization, display and classroom language remain outside the formal result. [Grade 8](ma8-ar2.md) reuses the checked operations with a different assignment and output contract.

## What is tested and not proved

The general reader, the lesson text, the grader and the pages rest on ordinary tests: [lessons](../web/test/linear_lesson.test.mjs), [what a student may rewrite](../web/test/linear_assignment.test.mjs), [the size limits](../web/test/linear_limits.test.mjs), [large exact fractions](../tests/test_linear_large_fractions.py) and [the eleven-problem pack](../tests/fixtures/ma7_linear.toml). A passing test says the engine was right on that input. It guarantees nothing about the next one.

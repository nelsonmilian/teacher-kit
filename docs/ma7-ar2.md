# A checked lesson for Florida MA.7.AR.2

**Status on December 15, 2026.** Teacher Kit generates and checks one-step inequalities and two-step equations over the reals with exact rational coefficients. It checks a solution against the separate, original assignment. Lean proves what accepted certificates mean and checks the translated Rust core on two precise input grammars. The course-level claim is limited to the language, lesson templates and representations below.

[Try a problem](../dist/standard-audit/solve.html) · [Student practice](../dist/standard-audit/practice.html) · [Teacher key](../dist/standard-audit/teacher.html#key) · [Print worksheet](../dist/standard-audit/worksheet.html) · [Audit](../dist/standard-audit/index.html)

Generated pages live in the ignored `dist` directory. In a fresh checkout, build the interactive solver with `python3 tools/standard_audit/playground.py`. The [reproduction guide](../tools/standard_audit/README.md) includes the other pages, public data, independent checks and portable archive.

## What the learner sees

```sh
node src/kit_check.mjs teach '3x+2=5'
```

1. Subtract 2 from both sides. Removing the same amount keeps both sides equal. Now `3x = 3`.
2. Divide both sides by 3. Dividing by the same nonzero number preserves equality. Now `x = 1`.
3. Check by substitution. `3(1) + 2 = 5`. Both transformations are reversible, so no other solution was lost.

The calculation alone takes one DSL call, `isolate("3x+2=5")`. For the full lesson, give the engine the original assignment. Supply the requested benchmark if a particular one must be met. For example, the following standalone items file generates questions in both languages.

```toml
checker = "dsl"
langs = ["en", "es"]

[[item]]
id = "total"
math = { operation = "isolate", statement = "24=3(t+2)", prompt = "tickets", benchmark = "MA.7.AR.2.2" }

[[item]]
id = "order"
math = { operation = "isolate", statement = "5/6<=-2/3*x", prompt = "words", graph = true, benchmark = "MA.7.AR.2.1" }
```

Run `node src/check_answers.mjs --items items.toml`. The [eight-problem pack](../tests/fixtures/ma7_linear.toml) uses the same shorthand under `[[problem]]` with an ID, level and form. The [pack format](../reference/pack-format.md#generate-a-checked-equation-or-inequality-lesson) includes a proposed route.

## What belongs to the model and the engine

Keep the source assignment under the caller’s control. An LLM may choose a prompt format, select a supported real context or propose a sequence of typed moves. Rust derives the result, checks each step, generates the question, three hints, answer, reasoning and any ray, and checks those fields when the expanded pack is loaded. A replacement answer and a matching replacement check cannot override a retained statement. If an LLM can replace the entire assignment before verification, a correct calculation can still answer the wrong question.

```js
import {loadKitWasm} from "./src/kit_check.mjs";

const kit = await loadKitWasm();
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

The example divides first. The generated wording follows the submitted method. The last solution line uses the pack’s `{}` answer slot. Use `lessonText(r.lesson, "en")` from `src/kit_wasm.mjs` for plain text. With a separate certificate, pipe JSON to `node src/kit_check.mjs verify-linear '3x+2=5'`. A wrong operation, operand, intermediate result, order sign, final form, endpoint or changed assignment fails. The CLI returns a nonzero exit status.

The LLM can build dialogue around these checked facts. A claim in unrestricted prose needs its own verification or review. An upstream story needs an independently established translation into the assigned math. A correct derivation alone cannot certify that translation.

## What is covered

The engineering target comes from [Florida B.E.S.T., printed page 80](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=85). Its two benchmarks involve writing, solving and representing or interpreting the result. We exercise both placements of the expression containing the unknown.

| Benchmark | Assignment and presentation | What is checked |
|---|---|---|
| MA.7.AR.2.1 | `px`, `x/p`, `x±p` or `p±x` compared with `q` using `<`, `≤`, `>` or `≥`. Use symbols or mathematical wording. | The written model for words, the isolated comparison, order reversal under negative scaling and the complete ray. With `graph=true`, require endpoint, direction and inclusion as well as the algebraic answer. |
| MA.7.AR.2.2 | `px±q=r`, `p(x±q)=r` and related one-scale, one-shift forms. Use symbols, mathematical wording, tickets or temperature. | The original relationship, exact transformations, isolated value, substitution and the requested contextual quantity. A per-order fee and a per-ticket fee produce different models. |

**Student work.** The on-screen grader accepts reversed sides, equivalent fractions and a correctly distributed model. It compares each side of the model separately, with domain checks, so the solved value or a different equation with the same root cannot replace the model. Writing `3x+2=5` or `2x=2` in the solution box does not earn credit. For a non-generated item use `response = { kind = "isolated", variable = "x" }` with `show_as = "math"`. Existing equivalence tasks retain their original grading. Handwritten work, freehand drawings and free-text reasoning remain for teacher review. The on-screen pages include the key for local grading. Distribute the printable student sheet when the answers must stay private.

**Input boundary.** Use a single ASCII letter, integers, terminating decimals or fractions, parentheses and arithmetic with exact constant operands. A letter may occur once on the variable side. Put fractional divisors in parentheses. Multiplication may be implicit before a letter or group. In this DSL the letter is a number, so `x(3)` means `x*3`. Use explicit multiplication when translating a problem. The public question classifier defers on a letter followed by parentheses because `f(3)` may refer to a function. The parser uses ordinary left-to-right multiplication and division at equal precedence. It recognizes the classroom symbols `× · ÷ − ≤ ≥`.

A lesson needs an invertible scale when an operation scales the unknown. A zero coefficient can instead give the whole real line or the empty set. The lower-level solver reports these separately. It refuses division by zero, unsupported forms such as nonlinear products, and inputs outside its limits. A refusal has no solution attached.

**Bounds.** The Rust parser caps a statement or side at 512 UTF-8 bytes, a numeric token at 120 bytes, parser depth at 24 and expression reads at 96 per side. It checks 384-bit bounds on normalized coefficients. The verification API permits 16 moves and a 64 KiB request. Lessons allow eight solution lines, including an optional model. Generated graphs require the floor of the endpoint between −10,000 and 10,000. The ticket template uses 2–100 tickets and positive exact cent amounts. The temperature template uses a nonzero shift and a time within 12 hours of noon. The English and Spanish prompts are templates. These limits describe guardrails and supported use, without a guarantee of parser completeness at the resource limits.

## What is proved

[Linear.lean](../tools/standard_audit/Linear.lean) checks the following properties independently of Rust using [Lean 4.36.0 and Mathlib](../tools/standard_audit/README.md#prepare-mathlib-once).

- A successfully normalized expression has the stated affine value for every input. Division requires an everywhere-defined nonzero constant denominator.
- Each accepted move preserves the full solution set in both directions. Multiplying or dividing by zero cannot be a step. A negative scale reverses order. The final comparison and the returned ray describe the same set.
- Direct elimination produces an equivalent predicate when the slope difference is nonzero. For equal slopes the truth value is constant. For a normalized variable on one side and a nonzero slope, the checker has a constructive accepted route from either placement.
- The executable checker uses exact rationals. `rational_certificate_sound` and `rational_constant_sound` prove that its accepted certificates remain valid at **every** value of any linearly ordered field, including irrational real values. Mathlib’s `Rat.cast_*` lemmas preserve arithmetic, zero tests and signs when converting a rational coefficient into the field. One proof covers all eight moves. The project checks where the moves are defined and when a ray must reverse.

The [exporter](../tools/standard_audit/lessons.py) independently reads each original expression and each submitted line into postfix tokens. Lean redoes the normalization and checks the operations, signs, result and ray. [The proof runner](../tools/standard_audit/prove.py) checks each file hash and all theorem dependencies. It rejects proof holes and extra axioms beyond the standard `propext`, `Classical.choice` and `Quot.sound`. Lean runs separately for an audit or an individual certificate. Live browser and production checks use Rust. This leaves the text-to-tree conversion, the decoder, toolchain, application code and natural-language meaning outside the theorem. The proof does not establish that the Rust parser or solver accepts every intended wording or always terminates within the limits.

With the [shared proof environment](../tools/standard_audit/README.md#prepare-mathlib-once) available, run `python3 tools/check.py --proof` to require fresh certificates from the shipped Rust/WASM build. This covers 9,504 locally generated lessons plus constant cases, invalid divisions and corruption tests. It also rebuilds a [reference solver for ten typed forms](../tools/standard_audit/coverage/README.md) and replays a separate, overlapping grid of 9,720 inputs. All 9,648 defined cases must pass without a reference fallback. The other 72 must refuse division by zero. These checks need no public datasets or language model. The larger [audit](../tools/standard_audit/README.md#check-the-selected-public-calculations) adds public calculations.

### What is proved about production Rust

The [separate Rust proof](../tools/standard_audit/rust_proof/README.md) uses Aeneas, Lean 4.36.0 and Mathlib. It translates the [shared Rust core](../rust/crates/kit-math/src/school.rs). For the [ten supported forms](../tools/standard_audit/rust_proof/Taught.lean), the theorem starts from compact or fully grouped bytes and proves successful parsing and exact construction of the affine row. It covers either placement, every applicable sign and the component bounds below. It proves the typed moves pass [the translated checker](../tools/standard_audit/rust_proof/CheckedSteps.lean), including order reversal. It checks the solution set for every real value of the unknown. A zero slope produces a checked truth value.

[The worked example](../tools/standard_audit/rust_proof/Example.lean) proves the six bytes of `3x+2=5` give exactly `x=1` and the two operations shown above. The family proof covers unboundedly many values of the real unknown. The allowed numerals in the input have a finite size. The [elimination theorem](../tools/standard_audit/rust_proof/Elimination.lean) alone permits all valid rational parameters after normalization.

With reduced input numerators in magnitude and denominators at most 2^127−1, every isolated endpoint from that calculation fits the 384-bit component guard. At 128 bits there is a [proved counterexample](../tools/standard_audit/rust_proof/Guard.lean). These are mathematical bounds on the exact result. They leave the production input and display limits unchanged.

The compact linear reader uses `x` and no spaces. The [grammar proof](../tools/standard_audit/rust_proof/SpellAssignment.lean) also covers unreduced fractions and signed zero. For any byte slice the [dispatch proof](../tools/standard_audit/rust_proof/AllAssigned.lean) distinguishes a grammar miss, undefined arithmetic and a checked solution. The [capability map](math-capabilities.md) shows which other benchmarks share these results.

The general reader, including decimal notation and alternate letters, relies on tests. The proof assumes exact arithmetic. The external caller and general fallback, string formatting, re-reading a printed step, serialization, display and classroom language remain outside the formal result. [Grade 8](ma8-ar2.md) reuses the checked operations with a different assignment and output contract.

## Evidence on the shipped build

| Run | Cases | Result |
|---|---:|---|
| Generated forms, both placements | 8,640 | 5,184 equations and 3,456 inequalities. Two algebra paths, exact inverse formulas, proposed steps and independently replayed Rust lessons agreed. |
| Additional zero offsets | 288 | All four order signs, including `0−x`, on both sides. |
| Real-world templates | 576 | 288 ticket and 288 temperature cases with price or rate interpretation. |
| Previously selected public calculations | 991 | 866 Linear 1D, 97 MathCAMPS and 28 MathFish components, including four inequalities. |
| Supplementary inequality components | 38 | Extracted from other MathFish groups, including choices and subproblems. Selected independently of whether the solver succeeded. |
| **Total checked lessons** | **10,533** | Both languages, full pack round trip, typed grading, alternative answers, mutations, independent Python replay and Lean checking. |
| Constant comparisons | 720 | 96 all-real and 624 empty, checked separately by Rust and Lean. |
| Undefined division | 72 | Every case rejected. |

The sets include repeated mathematical instances. All 9,504 generated written models, 3,786 requested rays and 576 interpretations received applicable tests. The separate graph run accepted 3,456 correct keys and rejected 10,368 changes to direction, inclusion or position. Lean accepted eight positive controls and rejected 26 corrupted records. The symbolic run checked 152 equivalences with Z3 and obtained counterexamples to seven incorrect ones.

[Thirteen paired fixtures](../tests/verification/g7-linear.tsv) cover all 13 applicable task categories for this standard. The six earlier examples remain, including five with human-review components. The wider K–12 matrix has 1,955 paired passes, 83 review-only and 2,602 untested cells among 4,640 applicable cells. The 42.1% is a measure of tested example categories. It gives no estimate of the fraction of all mathematics the engine can prove.

The [earlier classifier pilot](rust-standard-audit.md#can-a-decision-model-select-evaluation-questions) remains separate. Its model and rules use provisional labels. The additional MathFish expressions test calculation only. No alignment score, student learning effect or open-ended story comprehension is inferred from them. [Reproduction and source attribution](../tools/standard_audit/README.md).

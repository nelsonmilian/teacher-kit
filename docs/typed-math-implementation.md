# Teacher Kit | One checked computation for answers and worked steps

Implementation brief, 2026-12-20. This resolves the open choices in [Gemini's audit](plans/cas-simplification-plan.md) and [the step pilot](plans/verified-steps-plan.md). The current working tree is the baseline. Keep the project-owned CAS, its exact arithmetic and its formal proof boundaries.

## The design in one screen

```text
Caller freezes the task, operands, assumptions, units and requested form.
Author proposes calculations in the existing math DSL.
Rust evaluates them, checks their relationship to the task and records the work.
Rust derives the answer, checked mathematical lines and grading data.
JS draws the supplied values and lays out the page.
```

TOML holds the document. Rust owns educational verification. Lean proves specific claims. SymPy remains an independent development check. Keep Python's current file and packaging work during this migration. Do not add mathematical decisions there. Revisit its orchestration cost after the duplicate JS math is gone.

An author's variable name is a convenience. A checked step gets its meaning from the operation, its actual inputs, the result as written and its exact value. Existing `keep("sum", ...)` can still fill legacy templates. A name alone earns no credit for a mathematical claim.

## 0. Close the known verification gaps first

Start in `rust/crates/math-engine-schema/src/verify.rs`. Turn the isolated cases in [the audit](plans/cas-simplification-plan.md#4-phase-0-mandatory-prerequisite-fixes-all-4-reproduced-in-isolation) into small, permanent regression cases. Run them against the old behavior before changing it.

- Restrict version and part overrides to the existing authored fields. Reject altered IDs or checks, malformed arrays, missing or surplus parts and unknown fields. Keep internal template metadata separate from authored fields. A version changing the ID must never hide a wrong answer. Check expected result identities and multiplicities, including multipart items, and propagate failures even if a result is unexpected.
- Expand versions consistently for validation and evaluation. When only givens change, refill inherited picture templates before validation. For dice [2,4] changing to [3,5], version B must compute 8. Reject a face of 7. Never guess a template from a previously filled number. Preserve actual picture-read evidence and remove internal metadata from student output.
- Check answer slots in every language, including key pictures. Reversing the language order must leave acceptance unchanged.
- Test native validate, native full check, shipped WASM and the applicable author path separately. Inspect computed results, errors and doubts. A passing item with doubts can still fail the full pack.

## 1. Remove duplicated JS math in recoverable slices

Capture a pre-edit inventory of live callers, sample outputs, diagnostics, grader payloads and tests. Begin with prose arithmetic. Compare Rust `typed_wrong` to JS `typedWrong`, including the animation and story dry runs, intended mistakes, locale marks, logs, roots, units, rounding and undefined operations. Reuse the existing Rust check path where it fits. Keep LaTeX lint separate. Delete the JS evaluator only after its consumers use Rust.

Temporary rendering breakage is acceptable during local migration. Before disconnecting a caller, record its replacement, a failing fixture and the recovery check. Restore each slice before moving on. Keep existing student artifacts usable. No release with broken rendering.

| Live consumer | Replacement and recovery check |
| --- | --- |
| `src/check_answers.mjs`, `web/stage.js` | Feed Rust diagnostics into build-time validation. Exercise lesson captions, story math and deliberately quoted errors. Keep full WASM off Tier 1 pages. |
| `dslReportToResults` in `web/core.js` | Carry needed exact values, notation and form from Rust. Compare keys, traps, locales and typed grading against baseline. |
| `Plot.number`, plot expressions, geometry and polar axes | Trace `readMath`, `F`, `constantOf`, `rootOf` and exact operations first. Supply checked values, labels and domain information from Rust. JS may compute screen coordinates. Check 3/4, π/2, √3, negative inputs, holes and discontinuities. |
| `drawnChecks`, `keyTies` and graph/box-plot checks | Preserve validation that compares actual drawings to checked values. Deliberately wrong labels, plots and axes must still fail. |

Delete proven-unused branches and their dependencies. Count net changes across Rust, JS, Python, tests and generated payloads separately. A fixed line quota is unsafe here. Moving a function or narrowing an import does not remove a decision.

## 2. One typed DSL pilot for fractions

Reuse `math-engine-dsl/src/{ast,eval}.rs`, `math-engine-core/src/writing.rs`, `Value::Written`, `Writing::Fraction`, exact `Rational` and the proved `school` checkers. Existing `.over()`, `.simplest()`, `.mixed()`, `.improper()` and `.equivalent()` already handle written fractions. Do not introduce a second expression parser, separate fraction lesson language or duplicate `add_like_fractions` interpreter.

Proposed pilot syntax using the existing DSL. The new part is addition of two written fractions and automatic capture of checked work.

```text
let a = Fraction(given.a, given.d)
let b = Fraction(given.b, given.d)
let total = a + b
total.simplest()
```

1. Fix a caller-owned addition task with references to the operands and requested form, separately from the proposed code. Use the smallest existing representation that binds these facts. The model cannot redefine the task, allowed assumptions, grader or verification switch. Ordinary free-form checks remain answer-only unless this binding is available.
2. For this pilot accept nonnegative whole numerators and equal positive denominators. Preserve normal numeric division behavior. Check written addition structurally and against exact arithmetic. For 2/6 + 1/6 retain 3/6 before 1/2. A step may be equivalent in value and still use the wrong operation.
3. During evaluation retain bounded typed work for supported operations. Reference inputs by identity, preserve aliases and follow only dependencies of the returned result. Validate each edge against the original task and previous checked operands. A correct final value, a used variable, or a trace of executed code alone is insufficient. Reject unrelated computations, hidden substitutions, dead work presented as evidence, identity detours and arithmetic that discards the original inputs. Keep tracing opt-in and respect resource limits.
4. Derive displayed math and localized rule descriptions from accepted operations. Extra prose remains subject to review. Legacy placeholders must never inject unchecked claims into verified lines. Unsupported routes receive a precise diagnostic and no step credit. Keep normal answer-only generation available separately.
5. Preserve existing linear replay and automatic lesson generation. Explicit proposal checking must reject missing, null or empty proposals. Keep verification mode under caller control. Reuse rules across topics only when a second real use warrants it.

**Form policy.** Follow the current grader. A mixed response requires a nonzero whole part and a proper, nonzero remainder. Reject incompatible requests for zero, integers or proper fractions with a clear diagnostic. For automatic presentation, print 0, a whole number or a proper fraction naturally. A reduced fraction must be in lowest terms. Preserve a requested denominator when specified.

**Proof policy.** Use proved operations immediately. Keep new unproved orchestration outside the proved core. Claims about the new transition require their own evidence. If changing the proved kernel, update the corresponding Lean evidence and mutation controls in the same slice. Never infer an end-to-end proof from the presence of certified suboperations.

**Acceptance examples.** Test the same proposals through native Rust and shipped WASM, then build a bilingual pack from source and bundled scripts.

| Input or change | Required behavior |
| --- | --- |
| 2/6 + 1/6, reduce | Show 3/6 then 1/2, with no manual `keep`. Renaming variables changes nothing. |
| 3/5 + 4/5, mixed | Show 7/5 then 1 2/5. Accept commuted input when the task permits it. |
| 4/6 displayed before 1/2, or 8/5 before 1 2/5 | No verified credit, even if the final answer is correct. |
| 2 + 5 in place of 3 + 4, or 14/10 in place of the required first sum 7/5 | Reject as the requested step. Include equal-valued but unrelated givens. |
| Missing steps, wrong form, zero denominator, unlike denominators, overflow or unbounded work | Fail safely in strict mode. Keep existing ordinary DSL and automatic lesson behavior intact. |

## 3. Close the migration

Consolidate proven-identical number parsing and figure decisions where this removes real maintenance. Keep distinct author diagnostics, runtime safety, rendering and independent test oracles. Defer new domains and broad language rewrites. Document remaining duplicate decisions and the next smallest deletion.

Use focused tests per change. Rebuild the native CLI and WASM when relevant. Sync bundled skills, compare live schemas and verify every intentional schema change. Run `python3 tools/check.py` at integration checkpoints. Include browser checks, independent oracle checks where applicable and `git diff --check`. Preserve the review baseline and record each checkpoint, any temporary breakage and its recovery in the local handoff. Stop for independent review with no commits or pushes.

Keep formal verification separate from development. Record stale or missing proof evidence as pending. The `--if-stale` option can start a full proof. Wait for explicit owner approval before running Lean or the release gate. For an approved release, freeze inputs and run `python3 tools/check.py --release --answer-box` once. It refreshes stale evidence before exporting the standards maps.

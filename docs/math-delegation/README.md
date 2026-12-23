# Dividing the math verification work

**Lean proves the Rust engine, and the assistant that makes a lesson calls the engine for every calculation.** Use the strongest model for the mathematical contract, the proof and any claim about coverage. Give Pi small jobs whose pass conditions are fixed in advance, and check each submission with a script. [The proofs so far](../../tools/standard_audit/rust_proof/README.md) cover 64 of 84 capabilities (all 64 runtime-enforced with no standalone-only checkers). Those capabilities span the proposed capability routes for 298 of 298 K–8 benchmarks and 471 of 635 benchmarks overall (route planning only, with 0 of 337 high-school bindings and reader-judged tags still open); keep that separate from reviewed K–8 bindings (5 generated lessons in MA.7.AR.2 and MA.8.AR.2 in [us-fl.best-math-2025.review.json](../../tools/standard_audit/frameworks/us-fl.best-math-2025.review.json), 273 pack-linked benchmarks, and 20 rubric-only packs), verified keys, optional requested student-form grading (`--on-screen` / `KIT_ANSWER_BOX=1`), and human rubric review. The [review brief](review.md) describes where those proofs stop.

To take the work through every standard, follow [the plan by capability](by-capability.md): four lanes, the order of proofs and where Lean runs.

## Reuse before assigning a proof

Run `python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2` or substitute the requested codes. Look up the reviewed Rust links in the [capability map](../math-capabilities.md). Pi proposed targets in batches using benchmark summaries. Those suggestions guide review. They cannot earn a proof link. Give a worker the remaining examples, inputs, negative controls or proposed mappings for one shared capability. The reviewer checks the exact domain and learner actions against the source.

## Jobs Pi has done

Pi worked in separate sessions with only the individual prompts and selected excerpts. It had no checkout access, tools, prior answers or authority to change the proof or acceptance conditions. The coordinator reviewed its output, corrected draft tests and ran all checks. Each job left tests that still run.

| Job | Delegated work | Integrated result |
|---|---|---|
| [A](A-limits.md) | Numeric and graph limits | [Wasm tests](../../web/test/linear_limits.test.mjs) cover four large equations and five graph requests. The coordinator corrected the checks for the graph key. |
| [B](B-assignment.md) | Equivalent student work and changed assignments | [Assignment tests](../../web/test/linear_assignment.test.mjs) check fee placement, different models with the same answer and the original problem. The coordinator corrected the draft API usage and added both placements of five comparisons for `p−x`. |
| [C](C-large-fractions.md) | Exact rational comparisons | Pi returned two empty submissions. The coordinator implemented [112 tests in one batch](../../tests/test_linear_large_fractions.py), covering all 56 combinations with both signs of the scale or shift. |
| [F](F-next-standard.md) | Inventory MA.8.AR.2 | Pi found the three benchmarks. The reviewer resolved the graph question from the original source. [The action index](../../tools/standard_audit/standards.py) requires both symbols and a graph for MA.8.AR.2.2. |
| Roots | Supply 16 pairs of correct answers and likely errors | The shared grader accepted the correct answers and rejected the errors in this trial. The [regression tests](../../web/test/power_roots.test.mjs) include missing signs, incorrect variables, approximations and repeated zero. |

A format failure says nothing about the algebra. Record the original submission, the precise prompt change and the new result separately.

## Requirements of every standard

[The dispatcher](../../tools/standard_audit/README.md#draft-what-each-standard-requires) turns job F into a run over all 144 standards. Pi gets one standard with Florida’s own text and returns what the student must do, a scope, a reading of each numbered clarification and one risk to check. The dispatcher checks the shape of every reply, keeps every attempt and builds a page that sets each draft beside the source. A draft never reaches the index by itself: a reviewer corrects the entry, and the index refuses one that still carries the draft mark.

On December 15, 2026 Pi drafted all 144 standards in 20 minutes for $0.21. Four of 148 replies came back empty or incomplete and were sent again. A second reading of each waiting standard cost another $0.23. The two readings count the required actions differently for 61 of the 608 benchmarks read twice, in 45 standards. Review those first. One calculus standard, MA.912.C.3, returned no second reading in three tries.

The first instructions let Pi list conditions and given inputs as actions. On the four reviewed algebra standards its drafts had the reviewed structure for 9 of 17 benchmarks. After the instructions named those two mistakes the figure was 16 of 17. The rules were written from those same four standards, so the control flatters them.

The strongest model then approved all 618 against Florida’s text, six slices in parallel under [one set of rules](../../tools/standard_audit/README.md#how-the-reviewer-decides). It changed the structure of 87 drafts. Where Pi’s two readings differed it changed 33 of 61, and where they agreed 54 of 557. A second reading costs less than a fifth of a cent a standard and points at the drafts most likely to be wrong.

## Reserve the hard decisions

The compact and grouped parsers now cover `p−x` on both sides. The next reviewer should check the boundary between the verified numeric interface and runtime arithmetic, the general reader used after a grammar miss and re-reading formatted steps. Keep the user’s assignment outside the candidate response. Preserve grouping, variable identity, sign and every requested representation. The [proof boundary](review.md) distinguishes the computation, the teaching steps and the lesson itself. A change in a theorem, trusted component, grade policy, limit or interpretation of a standard returns to this reviewer.

For a new coding task give the worker one file to own, the relevant API excerpt, fixed inputs and pass conditions. Request a patch and the smallest failing input. Stop before changing an expected result, a guard or a theorem. Avoid sending full successful logs to a model. A useful escalation includes the task ID, exact input, expected result and source, observed result, shortest reproduction command and decision needed.

## Keep repeated checks local

- `python3 tools/check.py` runs the regular checks. Add `--browser` for a smoke test of the classroom pages in a browser, and `--sweep` for every page and reviewed pack.
- `python3 tools/check.py --proof` also has Lean prove the Rust code again, with [the pinned tools](../../tools/standard_audit/rust_proof/README.md#prove-it-again). Run it after changing the proved Rust, a Lean file or the specification. No LLM takes part in the proof.
- `python3 tools/verification_matrix.py --out dist/math-delegation/matrix` refreshes the K–12 inventory. For F, give the worker only the selected standard, matching benchmark rows and official source pages. Track sample passes, proofs, manual review and untested work separately.

# Can Rust verify a whole math standard?

**Follow-up on December 15, 2026.** The original audit selected Florida B.E.S.T. **MA.7.AR.2** as a first acceptance test. [The implemented lesson path and proof](ma7-ar2.md) now cover both benchmarks under the stated bounds. This note keeps the baseline, classifier pilot and curriculum-wide evidence. Use the generated lesson path for new work.

[Reproduction and blind evaluation instructions](../tools/standard_audit/README.md) · [Generated evidence](../dist/standard-audit/index.html) · [K–12 matrix](../dist/standard-audit/matrix/index.html)

## What “supports the standard” should mean

The repository uses Florida B.E.S.T. A standard contains benchmarks and their clarifications matter. For this pilot the [official text, printed page 80](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=85) defines two benchmarks. This is a proposed engineering interpretation of that text.

| Benchmark | What to vary | What the student must be able to do |
|---|---|---|
| MA.7.AR.2.1 | One operation on the unknown, including `px`, `x/p`, `x±p`, `p±x`. Use rational values, both sides of the relation and all four order signs. | Translate a mathematical statement into an inequality, solve it and represent the entire set symbolically or on a number line. Assess the requested representation. |
| MA.7.AR.2.2 | Two inverse operations. Include `px±q=r` and `p(x±q)=r`, rational terms, either placement of the unknown, symbolic problems and situations involving quantities. | Write an equation, solve it using equality properties and interpret the result in context. Keep writing the model and solving it separately assessable. |

The listed shapes are a minimum test set. They do not exhaust equivalent presentations. The same endpoint can come from a one-step equation, a two-step equation or a problem with variables on both sides. Retain the original operations, grouping and requested action before simplifying. A task asking whether one proposed value works does not by itself demonstrate solving for the whole set.

**Example for a lesson.** A class paid $23 in total for three identical notebooks and a $5 delivery charge. Write an equation and find the price of one notebook. Assign `x` to dollars per notebook. Three notebooks cost `3x` dollars, so the model is `3x+5=23`. Removing the delivery charge from both sides leaves `3x=18`. Divide both sides by three to get `x=6`. Substitution gives `3(6)+5=23`. The final price is $6 per notebook. A grader should distinguish the model, transformations, result and unit. Writing `x=6` alone would answer only one part.

## Initial measurements

| Evidence | Observation | What it establishes |
|---|---|---|
| Generated algebra | 5,184 equation cases and 3,456 inequality cases. All 8,640 passed both Rust paths. | The isolated comparison and the full set or region agree with independent exact inverse formulas. |
| Rust pack report → JSON → shared answer-box grader | All 8,640 accepted the intended key and an equivalent response and rejected the changed key and wrong response. | The tested answer formats survive serialization. See the copied-input exception below. |
| External algebra | Both Rust paths matched 10,100 independently recomputed source answers. Another 28 curated calculations agreed with the supplied transcriptions. | Evidence on public problems. Many are outside this standard. The 28 are selected math components, including parts of multi-part prompts. |
| Z3 arithmetic specification | 152 equivalences and 7 counterexamples to deliberately wrong claims. | The solution formulas and permitted moves under their guards. The Rust implementation has no proof connection to this script. |
| Step replay | Python proposed 8,640 paths independently. Rust checked each proposed route and Python checked each Rust route. All 10 corrupted replay examples failed. | Additional cross-check of the [production verifier](../rust/crates/kit-math/src/linear.rs). The [Lean check](ma7-ar2.md#what-is-proved) is separate. |

The [grid](../tools/standard_audit/audit.py) uses eight nonzero choices of `p` and nine choices each of `q` and `r`, including negatives, fractions and finite decimals. The unknown is `x`. Repeated mathematical instances, zero offsets and identity scales are intentional stress tests. They are not 8,640 distinct teaching objectives. An [additional regression](../tests/test_standard_audit.py) checks all 288 zero-addend placements and signs in the same number grid, plus a rejected zero divisor. Zero multipliers, division by zero and identities need separate outcomes. The [pack test](../tools/standard_audit/pack.py) gives equations an original expression tree and a numeric key. It gives inequalities a region key and checks boundary direction. It uses minimal items, without testing a full rendered lesson.

### Can an LLM write one program for a family?

The [family evaluation](../tools/standard_audit/families.py) asks for one program per shape, placement and sign. It replaces the numbers underneath that same program and requires every substitution to work. All **56 reference templates** passed across the original 8,640 cases. This measures reference-program behavior. An independent model evaluation is still needed. For example, the grouped form uses `Equation(given.p * (P("x") + given.q), given.r).solvedFor("x")`.

| Deliberately bad program | Cases that would still receive credit from a value-only test | Cases that expose it |
|---|---:|---:|
| Always return x = 0 for `px+q=r` | 72 | 576 |
| Read `p(x+q)` as `px+q` | 144 | 504 |
| Keep the original inequality direction even for negative p | 36 | 36 |

Test an LLM with the parameterized prompts as well as individual stories. Vary the givens after the program is written. A finite test can expose these faults but cannot prove the program for every rational input.

## Failure cases and current behavior

The [diagnostics](../tools/standard_audit/engine.mjs) use deliberately wrong submissions. The [number-line run](../tools/standard_audit/pack.py) checks figure syntax, the Rust report and the existing JavaScript drawing comparison. Correct and corrupted pictures share the same math key. These observations describe specific entry points.

| Probe | Current behavior | Scope |
|---|---|---|
| Change the DSL and key together while leaving the question unchanged | The legacy free-text question can still disagree with its calculation. A fixed original tree and the new `math.operation = "isolate"` item both reject the change. | Retain the statement outside the candidate's control. |
| Copy `3x+2=5` or the original inequality into the answer box | Legacy equivalence grading accepts these, including all 3,456 unchanged inequalities. The generated lesson requires an isolated response and rejects the copied input. | Require the form explicitly on hand-authored tasks. |
| Justify `3x=3` with “Subtraction by 99” | Both proof entry points now reject the incorrect operand. An isolated proof goal requires reaching the requested form. | A standalone list without a goal can still end with its given. Legacy free prose and the choice of premise still require review. |
| Reverse a ray, move its endpoint or change the dot | The initial WASM check missed all three. The current Rust check accepts 3,456 correct keys and rejects 10,368 corrupted keys. | The generated lesson also grades a student's point, direction and inclusion. |
| Request all real solutions of `x²=4` | `.solvedFor("x")` gives the principal branch, +2. `solve(P("x^2-4"))` gives −2 and +2. | Outside the linear standard. Preserve domain exclusions and specify whether all solutions are wanted. |
| Cancel the variable | The new linear API reports all or empty when appropriate. Invalid division and unsupported inputs are separate outcomes. | The teaching template requires a point or a ray. The proof audit checks constant comparisons separately. |

One practical authoring issue surfaced in the second pass. With literal numbers inside the DSL and a `{math}` placeholder, 5,040 of 5,184 correct equation items raised unstated-number doubts. Using the same integer `given` leaves in the displayed tree and the DSL cleared every doubt. The warnings concerned the source of the numbers. The arithmetic agreed throughout. See [the two encodings](../tools/standard_audit/pack.py) and [the pack contract](../reference/pack-format.md#check-the-original-expression).

## The boundary between Rust and the LLM

Use the first two commands for new lessons. The other commands exercise the lower-level paths and independent replay.

```sh
node src/kit_check.mjs teach '3x+2=5'
node src/kit_check.mjs try 'isolate("3x+2=5")'
node src/kit_check.mjs try 'Equation(P("3x+2"),5).solvedFor("x")'
node src/kit_check.mjs try 'solve(P("3x+2")-5)'
node src/kit_check.mjs try 'solve_ineq(P("-2/3*x"),5/6,">=")'
python3 tools/standard_audit/replay.py '7/2=(-3/4)*(x-2/3)'
```

The design has four responsibilities. The new implementation supports these for the scoped linear tasks.

1. **Fix the task.** Store the unsimplified original relation, unknown, domain, units and requested deliverables. Keep it outside the candidate program. For stories, store spans for each quantity, variable meaning and restrictions. Get the mapping reviewed or use an approved template that generates both the story and the relation. If an LLM supplies both, its interpretation is still provisional.
2. **Compute.** Let an LLM propose a DSL call that refers to that task. Let Rust derive the answer without requiring the model to guess a key. Have the pack builder fill the key from the result. An independently fixed original statement must still agree with it. Keep the existing checks on the completed pack.
3. **Replay.** Rust should return a typed result and a sequence of transformations. A smaller checker should recalculate each next line from the previous one and the exact operand. It should also verify every side condition, the final solution set, the requested form and any graph. Allow a different valid solution path. Require extra evidence if a particular method is requested.
4. **Teach.** Render the lines, numbers, signs and reasons from the replayed data. Let the LLM choose how to explain the goal, ask a question or respond to a misconception. If free text contains further mathematical claims, require linked checks or flag it for review. A checked derivation gives no guarantee about the clarity or truth of unrestricted prose.

For example, the record for `3x+2=5` contains `subtract(2) → 3x=3` then `divide(3) → x=1`. The teaching question can be “What can we remove from both sides to leave just the three groups of x?” The exact check is `3(1)+2=5`. Substitution alone proves that a candidate works. Reversibility also proves there are no missing solutions.

| Additional example | Evidence that must survive the trip to the learner |
|---|---|
| `7/2=(-3/4)(x-2/3)` | Exchange sides. Divide by −3/4 to obtain `x−2/3=−14/3`. Add 2/3 to get `x=−4`. The grouped shift happens last. |
| `−(2/3)x ≥ 5/6` | Divide by a negative. The comparison reverses to `x ≤ −5/4`. Include −5/4, shade left and exclude points to the right. |
| `14 > 15−x` | Exchange sides and subtract both expressions from 15. The result is `x > 1`. The number line has an open endpoint at 1 and extends right. |

### What the proof covers

For each declared language, give its grammar, meaning, allowed inputs and resource bounds. Write `D(t)` for the original domain of task `t` and `S` for the returned answer set. Require the following invariant for **every** real value `v`.

```text
v ∈ S  ⇔  v ∈ D(t) and the original relation of t is true at v
```

A proof of the forward direction excludes spurious answers. The reverse direction rules out omitted solutions. Separately prove that every well-formed input inside the published bounds terminates with the required kind of answer. Include bounds on intermediate arithmetic, parsing and output. A safe refusal on a valid in-scope input still counts against completeness.

For this standard, represent each side by its rational slope and intercept while retaining the original tree. For `ax+b ⋈ cx+d`, compute `A=a−c` and `B=d−b`. If `A>0`, compare `x` with `B/A`. If `A<0`, reverse the order sign. If `A=0`, compare 0 with B to choose the whole domain or the empty set. Exclude zero denominators before normalization. The [symbolic audit](../tools/standard_audit/laws.py) separately checks that the guards are satisfiable, then asks whether the input and solved predicates can ever disagree. Each valid law returned unsatisfiable. Each deliberately wrong law had a witness. This establishes the checked formulas within the solver's assumptions.

**Current proof.** [The Lean checker](../tools/standard_audit/Linear.lean) proves the invariant for accepted linear certificates. [The power checker](../tools/standard_audit/Powers.lean) proves complete solution sets for accepted integer and radical answers. Run `python3 tools/check.py --proof` with the [shared Lean and Mathlib environment](../tools/standard_audit/README.md#prepare-mathlib-once) for fresh Grade 7 and 8 classroom results and a Grade 7 reference comparison. A [separate Aeneas translation](../tools/standard_audit/rust_proof/README.md) checks the actual bounded Rust readers, normalization, assignment dispatch, linear solver, typed step generator and operation checker, plus the square and cube solver. Its proofs include real solution sets, constant cases, sign reversals and concrete input grammars. The number libraries, broader text reader, external caller and display remain separate obligations.

### Implementation links

The [Rust linear engine](../rust/crates/kit-math/src/linear.rs) checks moves, signs, domains and exact answers. The [lesson generator](../rust/crates/kit-schema/src/linear.rs) verifies generated fields. The [WASM interface](../src/kit_wasm.mjs) serves Node and browsers, the [shared grader](../web/core.js) checks student responses, and [Lean](../tools/standard_audit/Linear.lean) supplies the formal check.

## Can a decision model select evaluation questions?

Yes, as a retrieval experiment. The [Jev Decision Index](https://huggingface.co/spaces/multimodalart/jev-decision-index) is a model comparison site. I tested one local candidate, [Tasksource Decider Nano](https://huggingface.co/tasksource/tasksource-decider-nano), without sending the questions to a hosted model. The results below apply only to this model, these options and this sample.

| Source | Calculation evidence | Classification use |
|---|---|---|
| [MathCAMPS](https://huggingface.co/datasets/mathcamps/mathcamps) | All 100 original 8.EE.C.7 equations checked against the reference and a separate Python parser. | 97 provisional two-step matches, three one-step contrasts and 100 systems as negatives. The Common Core code does not decide the Florida label. |
| [MathFish](https://huggingface.co/datasets/allenai/mathfish/blob/main/README.md) | 28 hand-transcribed computations. Some prompts also ask for models, choices, comparisons or explanations. | 36 selected Illustrative Mathematics subquestions in the pilot, then 22 from distinct parent items in the second sample. Upstream tags apply to larger tasks and can cover several skills. |
| [Linear 1D](https://huggingface.co/datasets/marcov/math_dataset_algebra__linear_1d_promptsource) | 10,000 distinct test equations from one rendering per problem. A separate affine parser recomputed all source keys. | A 64 + 64 contrast chosen by prompt hash from 866 clear two-step forms and 4,056 with variables on both sides. The other 5,078 received no proposed standard. |

The 236 pilot prompts and 150 second-sample prompts exclude repeated normalized prompts and shared parent tasks across the two groups. Repeated templates and possible model training overlap remain. The 386 provisional labels include only **four** positive one-step inequalities. The 144 separately generated controls are evenly divided among the two benchmarks and other skills. They are excluded from external counts.

| Classifier | Pilot, 236 | Second sample, 150 | Generated controls, 144 |
|---|---:|---:|---:|
| Always predict other | 119 matches | 78 matches | 48 matches |
| Nano with three choices | 113 | 71 | 80 |
| Nano with eight choices, collapse neighboring skills after selecting the top choice | 118 | 78 | 63 |
| Prompt structure, allowed to defer | 203 matches, 33 deferred | 144 matches, 6 deferred | 132 matches, 12 deferred |

With three choices the model never selected “other” on the external items. With eight, it missed **all 70** target equations in the second sample. Neither version reached a top score of 0.90 on any of those 150 prompts. On the 39 external deferrals, the eight-choice version matched 24 provisional labels. Always choosing “other” matched 25. Do not let this classifier automatically admit items to a benchmark.

The [structural baseline](../tools/standard_audit/structure.py) made 347 decisions that agreed with the provisional labels. It decided only one of the four target inequalities. It was developed after inspecting the samples and many provisional labels rely on closely related rules. This measures internal consistency. **Independent alignment accuracy remains unknown.**

### Turn the pilot into a trusted test

1. Freeze the benchmark wording and a rubric for **what the student must produce**. Label the primary skill, secondary skills, necessary givens, permissible models, domain, requested representation, required explanation and any missing diagram. Distinguish direct evidence, prerequisites, nearby skills and ambiguous tasks.
2. Give two independent reviewers the blinded prompts. Adjudicate disagreements and preserve reasons. Add fresh sets rich in inequalities, verbal modeling, graphs, rational signs and nearly identical problems with different instructions. Split by source, parent task and mathematical template **before** tuning. Keep a sealed final split. The current samples have been examined.
3. Run structural recognition first for explicit mathematics. Retrieve a short list of candidate benchmarks and neighbors for other prompts. Compare the decision model with simple baselines on the same independent references. Report per-benchmark precision, recall, false admissions, abstentions and coverage. Choose thresholds on development data. Send uncertain or conflicting cases to review.
4. Evaluate three separate tasks on the same IDs. Measure routing against reviewed labels, DSL translation against the original task and Rust computation against an independent oracle. Then test end-to-end explanations and student grading. Include refusals and missing outputs in the denominator. A model cannot supply its own reference answer or alignment label.
5. Mutate coefficients, signs, units, parentheses and requested goals while keeping the vocabulary similar. Change irrelevant names and order without changing the math. Compare answers and derivations after each edit. This exposes a program that simply returns a memorized number.

[Blind export and scoring](../tools/standard_audit/evalset.py) support 386 alignment prompts and 256 calculation prompts drawn from them. A 20-submission demonstration matched the expected values. The same author developed the references and examples. The scorer checks the exact typed answer, so a program that hard-codes the answer can still match. A separately reviewed model or a replay tied to an independent input is required to claim faithful translation.

## What this says about K–12

The existing [matrix generator](../tools/verification_matrix.py) exercises both engines and the shared typed grader. Each of the 635 benchmarks across 144 parent standards has at least one paired example. Of 4,640 applicable benchmark × problem-form cells, **1,955** have a paired pass, **83** have only review evidence and **2,602** remain untested. Another 1,075 cells are marked inapplicable. Of 2,007 scored examples, 1,269 still include something for a person to review. There are also 103 rubric-only examples.

For MA.7.AR.2, the original six examples covered six of 13 applicable task categories. Three equation examples already rearranged the calculation before execution. The [13 additional paired fixtures](../tests/verification/g7-linear.tsv) now exercise the solvers in every applicable category. Five older examples still include teacher review. The [larger proof audit](ma7-ar2.md) remains separate from the matrix.

| Strand | Benchmarks | Paired / applicable cells | Review only | Untested | Additional evidence to demand |
|---|---:|---:|---:|---:|---|
| Number sense and operations | 108 | 327 / 803 | 2 | 474 | Relate a set of objects, rearrangements and written counts. Check place-value work. |
| Fractions | 21 | 63 / 162 | 3 | 96 | Verify the chosen whole, partition, equivalence, number line and requested writing. |
| Algebraic reasoning | 148 | 480 / 1,100 | 18 | 602 | Verify original models, reversible steps, all solution branches and excluded values. |
| Functions | 26 | 81 / 192 | 3 | 108 | Match formulas, tables and graphs on the original domain, including holes. |
| Measurement | 23 | 68 / 136 | 8 | 60 | Check units, scale, instrument readings, uncertainty and drawing constraints. |
| Geometric reasoning | 103 | 309 / 727 | 19 | 399 | Verify incidence, constructions and argument dependencies. A midpoint alone cannot certify a bisector construction. |
| Trigonometry | 23 | 70 / 183 | 3 | 110 | Verify angle units, periods, branch restrictions and complete requested intervals. |
| Data analysis and probability | 81 | 243 / 567 | 17 | 307 | Verify the sample space, data extraction and assumptions. Review interpretations. |
| Financial literacy | 27 | 81 / 221 | 1 | 139 | Verify time basis, cash flows, rounding stage and units. |
| Logic and theory | 30 | 90 / 212 | 2 | 120 | Verify premises, inference rules, quantifiers, counterexamples and goals. |
| Calculus | 45 | 143 / 337 | 7 | 187 | Check domains, one-sided behavior, hypotheses and graphical estimates separately. |

These counts describe test artifacts. Dividing them gives **42.1% of applicable cells with paired examples**. It cannot estimate the fraction of K–12 mathematics solved or proved. Independent regression checks on this build also passed 10,300 classroom cases in 103 families and 4,831 randomized SymPy comparisons. The 366 function comparisons classified 352 shared keys, 13 domain differences and one negative control. Keep the external oracles in developer tests.

### How to scale the proofs

Use the [capability map](math-capabilities.md) to find work that already exists in Mathlib or in the Rust translation. The map proposes targets for all 635 benchmarks and distinguishes reviewed lesson links from checks of individual expressions. The five grade 7 and 8 rows share 25 distinct theorem links across 58 references. Run `python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2` to see the shared work and the requirements specific to each benchmark.

[The action index](../tools/standard_audit/standards.py) tracks 17 reviewed benchmarks in the AR.2 parents for grades 6, 7, 8 and high school. Only the five Grade 7 and 8 rows have both runtime examples and links to relevant implementation proofs. Another 618 benchmarks await review. Run `python3 tools/standard_audit/standards.py` for a fresh JSON index. Add `--rust-report dist/standard-audit/rust-proof.json` to bind a saved translation run to its source inputs.

For each new benchmark, identify what the learner must produce, including alternatives and any required context. Then choose the smallest reusable mathematical family. For example, the same exact ray can serve a Grade 7 inequality and a Grade 8 inequality. Grade 8 requires both the algebraic answer and a graph. Passing an algebraic test cannot fill the graph obligation. The Grade 6 task of classifying supplied integers instead needs a decision for every candidate. Reuse the proven membership predicate and separately check the completeness of the labels.

### Recommended order of work

1. **Maintain the MA.7.AR.2 evidence.** Keep the negative controls and alternate valid routes, including formal replay, when the solver or its application changes. Use the same obligation list for nearby standards.
2. **Evaluate the interpretation.** Measure the language-to-task mapping, word problem models, teaching explanations and student work on independently reviewed unseen prompts. Retain a record of what still needs human review.
3. **Extend by shared mathematics.** The [Grade 8 extension](ma8-ar2.md) reuses the linear proofs for equations with variables on both sides, all three solution counts and two-step inequalities. It adds a separate power solver. Establish independent elementary, geometry and data pilots early. A linear equation checker cannot stand in for object counting, diagram construction or interpreting a survey.
4. **Maintain an evidence record for each benchmark obligation.** Track the source clarification, input language and limits, output and representation, proof or oracle, positive and negative cases, independent task references, runtime build hash and remaining review. Keep statuses such as sampled, formally checked within scope, review required, unsupported and untested separate. A whole-standard claim requires every required obligation to have the stated level of evidence.

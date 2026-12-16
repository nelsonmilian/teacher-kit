# Dividing the math verification work

**Start with the reviewed Grade 7 and 8 contracts.** Use a high-reasoning reviewer for the mathematical contract, the connection to executable Rust and any claim about coverage. Give Pi small jobs whose pass conditions are fixed in advance. Use scripts to check each submission locally. The first two rounds include [proofs of the production parsers, calculations and typed steps](../../tools/standard_audit/rust_proof/README.md). The [review brief](review.md) describes the remaining work.

## Reuse before assigning a proof

Run `python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2` or substitute the requested codes. Look up the existing Mathlib declarations and the reviewed Rust links in the [capability map](../math-capabilities.md). Pi proposed targets in batches using benchmark summaries. Those suggestions guide review. They cannot earn a proof link. Give a worker the remaining examples, inputs, negative controls or proposed mappings for one shared capability. The reviewer checks the exact domain and learner actions against the source.

## First round, December 15, 2026

Pi worked in separate sessions with only the individual prompts and selected excerpts. It had no checkout access, tools, prior answers or authority to change the proof or acceptance conditions. The coordinator reviewed its output, corrected draft tests and ran all checks. These are first-attempt model results where indicated. They measure a single run.

| Job | Delegated work | Integrated result |
|---|---|---|
| [A](A-limits.md) | Numeric and graph limits | [Wasm tests](../../web/test/linear_limits.test.mjs) cover four large equations and five graph requests. The coordinator corrected the checks for the graph key. |
| [B](B-assignment.md) | Equivalent student work and changed assignments | [Assignment tests](../../web/test/linear_assignment.test.mjs) check fee placement, different models with the same answer and the original problem. The coordinator corrected the draft API usage and added both placements of five comparisons for `p−x`. |
| [C](C-large-fractions.md) | Exact rational comparisons | Pi returned two empty submissions. The coordinator implemented [112 tests in one batch](../../tests/test_linear_large_fractions.py), covering all 56 combinations with both signs of the scale or shift. |
| [D](D-proof-runner.md) | Reproducible runner and failure tests | The [integrated runner](../../tools/standard_audit/coverage/README.md) checks 19 named results. The coordinator added the size proofs. The original 14-result task is retained as provenance. The current runner shares one Mathlib environment with the Rust proofs. |
| [E](E-blind-dsl.md) | Translate 56 symbolic assignments in a fresh session | All 56 passed on the first submission, with 8,640 correct substitutions. The programs matched the reference after whitespace normalization. The task supplied the mathematical structure. |
| [G](G-blind-stories.md) | Translate English and Spanish problems in a fresh session | 19/20 strict matches, including all four review decisions. All 16 calculable problems produced checked lessons. S15 wrote `(x-3)*4=20` where the key had `4*(x-3)=20`. It kept the operations and solution. The exact-tree check still flagged it. |

## Grade 8 and alternative solutions

| Job | Delegated work | Integrated result |
|---|---|---|
| [F](F-next-standard.md) | Inventory MA.8.AR.2 | Pi found the three benchmarks. The reviewer resolved the graph question from the original source. [The action index](../../tools/standard_audit/standards.py) requires both symbols and a graph for MA.8.AR.2.2. |
| [H](H-proposed-steps.md) | Supply eight alternative routes with required first moves | The first prompt yielded 0/8 well-formed responses. A new run with one unrelated example of the JSON format yielded 8/8 checked routes. The [scorer](../../tools/standard_audit/proposals.py) checks the original assignment and requested method with Rust and replays accepted steps in Lean. |
| Roots | Supply 16 pairs of correct answers and likely errors | The shared grader accepted the correct answers and rejected the errors in this trial. The [regression tests](../../web/test/power_roots.test.mjs) include missing signs, incorrect variables, approximations and repeated zero. |

A format failure says nothing about the algebra. Record the original submission, the precise prompt change and the new result separately. The [Grade 8 grid](../../tools/standard_audit/grade_eight.py) uses fixed inputs and an independent calculation. It runs without Pi.

## Repeat a blind exercise with Pi

Give each model only [E](E-blind-dsl.md), [G](G-blind-stories.md) or [H](H-proposed-steps.md). Keep the key and previous results with the reviewer. In the checkout root the following example saves G to a new directory. The configured Pi provider receives the prompt. No private handoff, raw student records or repository access are needed.

```sh
mkdir -p dist
run_dir="$(mktemp -d "$PWD/dist/story-attempt.XXXXXXXX")"
pi --offline --no-session --no-extensions --no-mcp --no-skills --no-prompt-templates \
   --no-context-files --no-approve --no-tools --thinking low --print \
   "$(cat docs/math-delegation/G-blind-stories.md)" > "$run_dir/first.jsonl"
python3 tools/standard_audit/stories.py "$run_dir/first.jsonl" --out "$run_dir/score.json"
```

The [story scorer](../../tools/standard_audit/stories.py) returns nonzero on any strict miss. Read the diagnostics before assigning a mathematical failure. For E, substitute the other prompt and use `python3 tools/standard_audit/families.py --score "$run_dir/first.jsonl"`. This writes `dist/standard-audit/family-score.json`. Preserve any prior score before replacing it. Never repair the first submission in place.

For H, use a fresh directory and the H prompt, then run `python3 tools/standard_audit/proposals.py "$run_dir/first.jsonl" --out "$run_dir/score.json"` with the [shared Lean and Mathlib environment](../../tools/standard_audit/README.md#prepare-mathlib-once). The result records the input and Wasm hashes, each attempt's status and the replayed traces. The prompt includes the example added for the second run.

## Reserve the hard decisions

The compact and grouped parsers now cover `p−x` on both sides. The next reviewer should check the boundary between the verified numeric interface and runtime arithmetic, the general reader used after a grammar miss and re-reading formatted steps. Keep the user’s assignment outside the candidate response. Preserve grouping, variable identity, sign and every requested representation. The [proof boundary](review.md) distinguishes the computation, the teaching steps and the lesson itself. A change in a theorem, trusted component, grade policy, limit or interpretation of a standard returns to this reviewer.

For a new coding task give the worker one file to own, the relevant API excerpt, fixed inputs and pass conditions. Request a patch and the smallest failing input. Stop before changing an expected result, a guard or a theorem. Avoid sending full successful logs to a model. A useful escalation includes the task ID, exact input, expected result and source, observed result, shortest reproduction command and decision needed.

## Keep repeated checks local

- `python3 tools/check.py --proof` runs the regular checks, fresh Grade 7 and 8 lesson audits and the ten-form reference and replay tests. Set `KIT_MATHLIB` as in the [setup guide](../../tools/standard_audit/README.md#prepare-mathlib-once). Add `--browser` for the classroom pages.
- Run the [separate Rust translation](../../tools/standard_audit/rust_proof/README.md) after changing the calculation or its mathematical specification. No LLM participates in either proof.
- `python3 tools/verification_matrix.py --out dist/math-delegation/matrix` refreshes the K–12 inventory. For F, give the worker only the selected standard, matching benchmark rows and official source pages. Track sample passes, proofs, manual review and untested work separately.

# Dividing the math verification work

**Keep MA.7.AR.2 first.** Use a high-reasoning reviewer for the mathematical contract, the connection to executable Rust and any claim about coverage. Give Pi small jobs whose pass conditions are fixed in advance. Use scripts to check each submission locally. The first round is complete, including a [proof of the production elimination calculation](../../tools/standard_audit/rust_proof/README.md). The [review brief](review.md) describes the remaining work.

## First round, December 15, 2026

Pi worked in separate sessions with only the individual prompts and selected excerpts. It had no checkout access, tools, prior answers or authority to change the proof or acceptance conditions. The coordinator reviewed its output, corrected draft tests and ran all checks. These are first-attempt model results where indicated. They measure a single run.

| Job | Delegated work | Integrated result |
|---|---|---|
| [A](A-limits.md) | Numeric and graph limits | [Wasm tests](../../web/test/linear_limits.test.mjs) cover four large equations and five graph requests. The coordinator corrected the checks for the graph key. |
| [B](B-assignment.md) | Equivalent student work and changed assignments | [Assignment tests](../../web/test/linear_assignment.test.mjs) check fee placement, different models with the same answer and the original problem. The coordinator corrected the draft API usage and added both placements of five comparisons for `p−x`. |
| [C](C-large-fractions.md) | Exact rational comparisons | Pi returned two empty submissions. The coordinator implemented [112 tests in one batch](../../tests/test_linear_large_fractions.py), covering all 56 combinations with both signs of the scale or shift. |
| [D](D-proof-runner.md) | Reproducible runner and failure tests | The [integrated runner](../../tools/standard_audit/coverage/README.md) checks 18 named results. The coordinator added the size proofs and made one proof tactic work under both Lean versions. The earlier 14-result task is retained as provenance. |
| [E](E-blind-dsl.md) | Translate 56 symbolic assignments in a fresh session | All 56 passed on the first submission, with 8,640 correct substitutions. The programs matched the reference after whitespace normalization. The task supplied the mathematical structure. |
| [G](G-blind-stories.md) | Translate English and Spanish problems in a fresh session | 19/20 strict matches, including all four review decisions. All 16 calculable problems produced checked lessons. S15 wrote `(x-3)*4=20` where the key had `4*(x-3)=20`. It kept the operations and solution. The exact-tree check still flagged it. |
| [F](F-next-standard.md) | Later source inventory | Leave the other standards queued until the reviewer selects the next parent. |

## Repeat a blind exercise with Pi

Give each model only [E](E-blind-dsl.md) or [G](G-blind-stories.md). Keep the key and previous results with the reviewer. In the checkout root the following example saves G to a new directory. The configured Pi provider receives the prompt. No private handoff, raw student records or repository access are needed.

```sh
mkdir -p dist
run_dir="$(mktemp -d "$PWD/dist/story-attempt.XXXXXXXX")"
pi --offline --no-session --no-extensions --no-mcp --no-skills --no-prompt-templates \
   --no-context-files --no-approve --no-tools --thinking low --print \
   "$(cat docs/math-delegation/G-blind-stories.md)" > "$run_dir/first.jsonl"
python3 tools/standard_audit/stories.py "$run_dir/first.jsonl" --out "$run_dir/score.json"
```

The [story scorer](../../tools/standard_audit/stories.py) returns nonzero on any strict miss. Read the diagnostics before assigning a mathematical failure. For E, substitute the other prompt and use `python3 tools/standard_audit/families.py --score "$run_dir/first.jsonl"`. This writes `dist/standard-audit/family-score.json`. Preserve any prior score before replacing it. Never repair the first submission in place.

## Reserve the hard decisions

The next reviewer should connect the Rust parser and its construction of the affine row to the typed input, starting with `p−x` on both sides. Keep the user’s assignment outside the candidate response. Preserve grouping, variable identity, sign and every requested representation. The [proof boundary](review.md) distinguishes the computation, the teaching steps and the lesson itself. A change in a theorem, trusted component, grade policy, limit or interpretation of a standard returns to this reviewer.

For a new coding task give the worker one file to own, the relevant API excerpt, fixed inputs and pass conditions. Request a patch and the smallest failing input. Stop before changing an expected result, a guard or a theorem. Avoid sending full successful logs to a model. A useful escalation includes the task ID, exact input, expected result and source, observed result, shortest reproduction command and decision needed.

## Keep repeated checks local

- `python3 tools/check.py --proof` runs the regular checks, a fresh lesson audit and the ten-form reference and replay tests. Use Lean 4.26.0. Add `--browser` for the classroom pages.
- Run the [separate Rust translation](../../tools/standard_audit/rust_proof/README.md) after changing the calculation or its mathematical specification. No LLM participates in either proof.
- `python3 tools/verification_matrix.py --out dist/math-delegation/matrix` refreshes the K–12 inventory. For F, give the worker only the selected standard, matching benchmark rows and official source pages. Track sample passes, proofs, manual review and untested work separately.

# Evaluations

Dev-only scripts for measuring the math engine against datasets and model runs.

- `step_check.mjs [rows.json] [out.json]`: classifies every `math` step of a K-12 rows file
  (worked-solution steps) as `true`, `computed`, `false`, `symbolic`, `refused`, or `words`.
  The seeded fixture `fixtures/k12_step_sample.json` and its summary are gated by
  `tests/test_eval_step_check.py`.
- `fineswarms_classify.py <problems.json> <out.jsonl>`: band-classifies FineSwarms-Math problems
  with `subquadratic/subq-snap-1.3` through the OpenRouter Decisions API. The recorded result for
  all 1,953 problems is in `fineswarms-k12-summary.json`: 454 K-12 (403 grade 9-12, 44 grade 6-8,
  7 grade 3-5), 1,499 above grade 12; cost $0.013.
- `pilot_ab.py`: asks each problem twice, plain and with the math engine as a tool, and reports accuracy,
  Wilson intervals and an exact McNemar test on the paired results. `--set exact|aime|taleem`; see the top
  of the script. `tests/test_eval_hard_set.py` gates the set, the grader and the recorded runs.
- `hard_set.py`: writes `fixtures/hard_exact.json`, 64 seeded school-computation problems, 8 in each of 8
  families (large products, fraction sums, power differences, 3x3 systems, compound interest, polynomial
  integrals, binomial differences, lcm over gcd). Python works out each answer apart from the engine.

## Tool-vs-no-tool, 2026-12-30

Two sets: `exact` (n=64), whose problems are chosen to be what the engine computes, and AIME 2025 and 2026
(n=60), which were not chosen for it. Three conditions, set after a plain-arm probe of 8 problems on another
seed showed that models with reasoning on may get all of them. Results are in `results/`.

| Set | Model, reasoning | Plain | Tool | Right in one arm only (plain / tool) | McNemar p |
| --- | --- | --- | --- | --- | --- |
| exact | `qwen/qwen4-35b-a3b`, off | 30/64 (47%) | 58/64 (91%) | 2 / 30 | <0.001 |
| exact | `openai/gpt-oss-20b`, low | 11/64 (17%) | 22/64 (34%) | 3 / 14 | 0.013 |
| exact | `anthropic/claude-haiku-5.5`, default | 62/64 (97%) | 64/64 (100%) | 0 / 2 | 0.50 |
| AIME | `qwen/qwen4-35b-a3b`, off | 28/60 (47%) | 39/60 (65%) | 3 / 14 | 0.013 |
| AIME | `openai/gpt-oss-20b`, low | 21/60 (35%) | 25/60 (42%) | 5 / 9 | 0.42 |
| AIME | `anthropic/claude-haiku-5.5`, default | 58/60 (97%) | 58/60 (97%) | 1 / 1 | 1.0 |

What it says:

- Without reasoning, or with little, the tool helps on exact computation. qwen's compound-interest score went
  from 0/8 to 8/8 and binomial differences from 1/8 to 6/8.
- A model has to use it. gpt-oss called the tool on 16 of 64 exact and 5 of 60 AIME problems, so its arms
  differ partly by run-to-run noise, the AIME gap above all.
- With reasoning on, haiku is at a ceiling on both sets. On `exact` the tool still cut output tokens from
  205k to 20k and the cost of the arm from $0.10 to $0.02.
- Calls in the engine's language still fail often on contest work: 118 of qwen's 286 AIME calls were refused
  (if/else syntax, JavaScript or Python habits, the step limit). The language has no loops, which is what a
  search over cases needs.

Limits: one run to a cell; `temperature` 0 did not make runs repeat (plain arms moved by up to 4 problems
between two runs); OpenRouter chooses the provider; AIME is public, so a model may have trained on it. The
six cells are not corrected for multiple tests. A first run, not kept, let the 8-turn cap decide many tool-arm
problems (qwen AIME 24/60, exact 47/64): the recorded run tells the model on its last turn that no call is
left, and asks once more, in either arm, for a missing `FINAL:` line. The grader also reads `<answer>` tags
and a boxed result at the end of an equation chain, both found by reading answers marked wrong.

## Earlier pilot (TaleemSquare)

Its levels stop at 3 and current models get nearly all of them.

- `pilot_results.json`: `deepseek/deepseek-v4.1-flash-1214`, n=40 mixed levels, plain 40/40, tool 40/40
  (10 problems called the tool, 13 calls, 6x prompt tokens). Ceiling effect.
- `pilot_results_hard.json`: `qwen/qwen4-35b-a3b`, n=40 level-3 only, plain 40/40, tool 34/40 (103 calls).
  Every tool-arm failure is the model exhausting the 5-turn tool loop after natural-notation calls were
  refused (`derivative(4x^4...)`, `solve([3*x...])`), not a wrong value.

Data sources (not vendored): `taleemsquare/k12-math-practice-questions` (CC-BY-4.0, 27,094 rows,
test split 5,508), `HuggingFaceSwarms/FineSwarms-Math` (Apache-2.0, 1,953 unique problems),
`MathArena/aime_2025` and `MathArena/aime_2026` (CC BY-NC-SA 4.0; downloaded at a pinned revision, problem
text never committed).

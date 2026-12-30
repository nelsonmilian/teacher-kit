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
- `pilot_ab.py`: runs the tool-vs-no-tool pilot on a stratified sample of the TaleemSquare K-12
  test split and grades answers with the engine (`uv run python tools/evals/pilot_ab.py`).
  Recorded runs:
  - `pilot_results.json`: `deepseek/deepseek-v4.1-flash-1214`, n=40 mixed levels, plain 40/40,
    tool 40/40 (10 problems called the tool, 13 calls, 6x prompt tokens). Ceiling effect.
  - `pilot_results_hard.json`: `qwen/qwen4-35b-a3b`, n=40 level-3 only, plain 40/40, tool 34/40
    (103 calls). Every tool-arm failure is the model exhausting the 5-turn tool loop after
    natural-notation calls were refused (`derivative(4x^4...)`, `solve([3*x...])`), not a wrong
    value. The tool loop cap, not the math, decided those six.

Data sources (not vendored): `taleemsquare/k12-math-practice-questions` (CC-BY-4.0, 27,094 rows,
test split 5,508), `HuggingFaceSwarms/FineSwarms-Math` (Apache-2.0, 1,953 unique problems).

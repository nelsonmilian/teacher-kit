# Reproduce the Grade 7 and 8 algebra audits

[Reusable capabilities](../../docs/math-capabilities.md) · [Grade 7](../../docs/ma7-ar2.md) · [Grade 8](../../docs/ma8-ar2.md) · [Rust implementation proofs](rust_proof/README.md) · [Original assessment and classifier pilot](../../docs/rust-standard-audit.md)

Run from the repository root with Python 3.11+ and Node 20+. The production checker is `web/wasm/kit_check.wasm`. All generated audit files go under the ignored `dist/standard-audit/` folder. The public data, decision model and proof toolchain are optional for teaching.

## Try the shipped checker

```sh
node src/kit_check.mjs teach '3x+2=5'
node src/kit_check.mjs teach '3x+2=5x+6'
node src/kit_check.mjs teach 'x^2=12'
node src/kit_check.mjs teach '5/6<=-2/3*x' '{"prompt":"words","lang":"es","graph":true}'
node src/kit_check.mjs linear '3x+2=5' | node src/kit_check.mjs verify-linear '3x+2=5'
node src/check_answers.mjs tests/fixtures/ma7_linear.toml
node src/check_answers.mjs tests/fixtures/ma8_ar2.toml
python3 tools/standard_audit/playground.py
python3 src/build_page.py tests/fixtures/ma7_linear.toml --students --on-screen --out dist/standard-audit/practice.html
python3 src/build_page.py tests/fixtures/ma7_linear.toml --students --out dist/standard-audit/worksheet.html
python3 src/build_page.py tests/fixtures/ma7_linear.toml --out dist/standard-audit/teacher.html
```

Open [the solver](../../dist/standard-audit/solve.html) locally. The same Rust/WASM module and plain-text renderer also serve the CLI. The application never sends a problem to a model. The practice and teacher pages have the usual Teacher Kit typesetting dependencies. To distribute a copy without the embedded key, use the printable student worksheet.

## Prepare Mathlib once

All the proof runners use [Lean 4.36.0](https://github.com/leanprover/lean4/releases/tag/v4.36.0) and [one Mathlib revision](https://github.com/leanprover-community/mathlib4/tree/fc4f59e577feb1a4956671bc04ac18aaaf8cd842). Teaching, grading and the ordinary repository checks still run without them.

**For repeated runs**, put the matching `lean` and `lake` on PATH. Point `KIT_MATHLIB` to a prepared Mathlib checkout or a Lake project that contains it in `.lake/packages/mathlib`. The [Aeneas release](rust_proof/README.md#reproduce-the-translation) already pins this revision. If `AENEAS_HOME` is set, the certificate runners can use its `backends/lean` directory by default.

```sh
export KIT_MATHLIB=/absolute/path/to/prepared/project
python3 tools/standard_audit/prove.py --statement '3x+2=5'
```

If the pinned checkout needs its compiled dependencies, run this once from the Teacher Kit repository root. It discovers the direct Mathlib imports of the certificate and DSL checks and fetches the matching modules and dependencies. The [shared runner](lean_checks.py) checks the Lean version, Mathlib commit, tracked changes and Lake module path. It ignores any inherited `LEAN_PATH`.

```sh
awk '/^import Mathlib\./ {print $2}' tools/standard_audit/*.lean \
  tools/standard_audit/coverage/*.lean tools/standard_audit/mathlib/Library.lean | \
  sort -u | (cd "$KIT_MATHLIB" && xargs lake exe cache get)
```

**For a one-off check on Apple silicon**, the following downloads the pinned toolchain, runs the three fresh classroom checks and then removes the temporary installation. It needs Python 3.11+, Node 20+, Git, curl, tar, zstd and several GiB of temporary storage. It uses the Aeneas release for its pinned Lake manifest and skips installing nightly Rust. Use `--checks all` to include the Rust translation in the same installation.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch --checks certificates
```

## Prove one answer or the generated set

[Linear.lean](Linear.lean) uses Mathlib’s rational casts and ordered-field laws to check each typed move. [Powers.lean](Powers.lean) uses Mathlib’s power and root laws to check the exact values in an answer. Both proofs use the [same setup](#prepare-mathlib-once). These commands need no model or dataset.

Run `python3 tools/check.py --proof` to require a fresh Lean verification alongside the repository checks. Add `--browser` to include classroom page tests. The proof step runs `python3 tools/standard_audit/prove.py --fresh`, `python3 tools/standard_audit/coverage/verify.py` and `python3 tools/standard_audit/grade_eight.py --fresh` in temporary storage and leaves the saved audit intact. Missing Lean, an incomplete grid, a rejected answer or an accepted corruption fails the check. A plain `python3 tools/check.py` does not require Lean.

The [reference proof and replay](coverage/README.md) cover ten forms and an overlapping comparison of 9,720 distinct statements. For proofs about the Rust parsers, affine operations, step verifier and power solver, run the [translation check](rust_proof/README.md) separately. That check adds Aeneas to the same Lean and Mathlib environment.

To check a single answer or save a new local batch, use the commands below. The last two replace the saved lesson and proof files, including any public-data run.

```sh
python3 tools/standard_audit/prove.py --statement '7/2=(-3/4)*(t-2/3)'
node src/kit_check.mjs roots 'x^2=12' | python3 tools/standard_audit/prove.py --statement 'x^2=12' --stdin
node src/kit_check.mjs linear '3x+2=5' | python3 tools/standard_audit/prove.py --statement '3x+2=5' --stdin
python3 tools/standard_audit/lessons.py
python3 tools/standard_audit/prove.py
```

The first three commands prove individual results. Both pipelines accept a full solver response or the downloaded derivation. Keep the original assignment separate. For a problem beginning with a minus sign, use `--statement='-2/3*x>=5/6'`.

The Grade 7 local batch contains 9,504 lessons, 720 constant comparisons and 72 invalid divisions. It exercises the full bilingual lesson, the serialized result, alternate student answers and deliberate errors. The proof runner checks source expressions, every step and the final point or full ray. It verifies the SHA-256 hashes, rejects incomplete data and checks the allowed axioms of ten theorems. Eight correct examples and 26 corruptions test the executable checker separately. It cannot certify the meaning of additional prose.

`lessons.jsonl` and `edges.jsonl` contain individual results. `traces.txt` and `constant-traces.txt` are mathematical data for the independent Lean checker. Each expression uses postfix order and X denotes the same single variable throughout a record. The exporter supplies operands, after-lines, answer and ray exactly from the record. Each `|` separates a move or result. A semicolon separates the sides. The first and last parts of a constant comparison are the source and `all` or `empty`.

## Check Grade 8 and the standards inventory

```sh
python3 tools/standard_audit/grade_eight.py
python3 tools/standard_audit/standards.py
```

The first command saves 686 equations and 1,728 inequalities with Lean replay in `grade-eight/`. Another 954 checks compare the exact real roots, both orders of the equation and the shared grader. These use Rust, JavaScript, Python and Lean. In `root-traces.txt` each pair of integers after the assignment denotes a signed coefficient and a radicand. The [exporter](power_certificates.py) reads these from the serialized result. Lean rechecks the complete set and rejects 16 deliberate errors. The standards index records reviewed learner actions, their prerequisites, representative assignments and remaining work. A passing assignment gives no automatic credit to a related benchmark.

To record a separate implementation proof, use the [pinned macOS setup](rust_proof/README.md). Allow roughly 8 GiB of temporary space. With the tools already installed use the shorter `verify.py` command from that guide with `--control --report dist/standard-audit/rust-proof.json`.

```sh
python3 tools/standard_audit/rust_proof/reproduce_macos.py --fetch --report dist/standard-audit/rust-proof.json
python3 tools/standard_audit/standards.py --rust-report dist/standard-audit/rust-proof.json
```

## Find and reuse proofs

The [capability guide](../../docs/math-capabilities.md) explains the evidence levels, shared dependencies and remaining learner actions. For a map without the external data pipeline, run the first three commands. The last three use the [prepared environment](#prepare-mathlib-once) and the imports in [Library.lean](mathlib/Library.lean).

```sh
python3 tools/standard_audit/standards.py --plan MA.7.AR.2 MA.8.AR.2
python3 tools/standard_audit/standards.py --priorities
python3 tools/standard_audit/standards.py --export dist/proof-map
python3 tools/standard_audit/mathlib_audit.py
python3 tools/standard_audit/mathlib_audit.py --reuse --dsl 'P("x+3").mul(P("x-2"))'
python3 tools/standard_audit/standards.py --export dist/proof-map --mathlib-report dist/standard-audit/mathlib.json
```

The output includes `capabilities.html`, `standards.json`, `benchmark-plan.csv` and `capabilities.csv`. Pass `--rust-report dist/standard-audit/rust-proof.json` to the export for implementation evidence. Add `--mathlib-report dist/standard-audit/mathlib.json` to the macOS setup in the previous section to run both proofs in the same temporary installation. Use `--reuse` with a trusted local Mathlib record to check only new declarations and changed or new calculations. Shared assignments still run through Rust. The [theorem lookup guide](../../docs/math-capabilities.md#find-a-theorem-before-writing-one) shows how to ask Lean for existing results and share them across capabilities. Omit `--reuse` for a fully fresh verification.

## Run the remaining local checks

```sh
python3 tools/standard_audit/audit.py
python3 tools/standard_audit/pack.py
python3 tools/standard_audit/pack.py --graphs
python3 tools/standard_audit/families.py
python3 tools/standard_audit/replay.py --audit
uv run --frozen python -m pytest -q -m "not browser" tests/test_standard_audit.py
node --test web/test/linear_lesson.test.mjs
uv run --isolated --no-project --with z3-solver==5.5.0 python tools/standard_audit/laws.py
python3 tools/verification_matrix.py --out dist/standard-audit/matrix
python3 src/build_map.py --out dist/standard-audit/standards-map.html
```

- `algebra.jsonl` records inputs, programs, expected and actual typed results. Each generated case must pass both Rust paths. `teaching.json` separately records product probes, including known gaps.
- `pack.jsonl` checks minimal packs, changed answer keys, equivalent answers, wrong answers and unchanged starting relations through the JSON adapter and shared grader. The last is a diagnostic for requested form. Run `python3 tools/standard_audit/pack.py --literals` separately to reproduce the literal-number warnings. That diagnostic writes `pack-literals-summary.json` and exits nonzero if any key needs review.
- `graphs.json` compares correct answer rays with three separate corruptions per inequality. A wrong direction, dot type or endpoint value must be detected. This tests answer drawings, without scoring student freehand work.
- `replay.json` includes four demonstrations and the results of deliberately corrupted traces. `laws.json` records guards, both predicates, solver outcomes and counterexample assignments. The latter checks mathematical formulas independently of the implementation.
- For the broader regressions use `uv run python tools/oracle_classroom.py --seed 20261215 --rounds 100 --out dist/standard-audit/oracle`, `uv run python tools/oracle_sympy.py --seed 20261215 --rounds 120` and `node tools/function_parity.mjs --out dist/standard-audit/parity`.

## Test an LLM program under changing inputs

The default `families.py` run writes 56 parameterized requests in `dist/standard-audit/family-prompts.jsonl`. Give the candidate only that file and the [DSL guide](../../reference/rust-checks.md). Ask for one JSON Lines record with `id` and `dsl` per task. The program reads `given.p`, `given.q` and, for equations, `given.r`. Use x as the unknown. Produce the isolated relation or complete solution set. For example, a candidate for `px+q = r` could use `Equation(given.p * P("x") + given.q, given.r).solvedFor("x")`.

Run `python3 tools/standard_audit/families.py --score programs.jsonl`. The file `family-score.json` shows correct, wrong, refused or missing results and a first counterexample per failed family. One failed or omitted case makes the entire family incomplete and gives a nonzero exit. The reference run in `families.json` includes three negative controls. The coefficients come from the same finite grid as the other local checks.

## Check the translation of a written problem

Give a fresh model only [the twenty prompts](../../docs/math-delegation/G-blind-stories.md) and preserve the first response as JSON Lines. Keep [the independent key](story_keys.json) with the reviewer. Run `python3 tools/standard_audit/stories.py attempt.jsonl --out score.json`. A missing task, different mathematical tree, wrong context, missing graph, unsuccessful lesson or incorrect decision to defer costs a point and makes the command exit nonzero.

The key includes two pairs of ticket stories with identical answers and different fee structures. The scorer compares operation trees before it runs the submitted spellings through the bilingual lesson and grading checks. If a different tree applies the same ordered operations to x, it reports that fact and checks the lesson separately. The strict score stays unchanged. This is a small authored exercise with explicit conventions. It supplies no general guarantee about understanding language.

## Build the local external sets

```sh
python3 tools/standard_audit/corpus.py --fetch
uv run --isolated --no-project --python 3.12 --with pyarrow==26.0.1 python tools/standard_audit/holdout.py --fetch
uv run --isolated --no-project --python 3.12 --with pyarrow==26.0.1 python tools/standard_audit/structure.py
uv run --isolated --no-project --python 3.12 --with pyarrow==26.0.1 python tools/standard_audit/evalset.py --export
```

The first two commands fetch missing pinned files from Hugging Face with curl. Omit `--fetch` to use local files only. [corpus.py](corpus.py) pins revisions, paths and SHA-256 digests and contains the selected student-facing line numbers. [holdout.py](holdout.py) excludes exact normalized prompt overlap and parent-task overlap with the pilot. It selects one version of each linear test equation. Similar mathematical templates can still occur. The pilots are development data.

The resulting `external.json` and `fresh.json` preserve IDs, grouping, upstream labels, proposed labels, selection reasons and computation results. `classification_only` has no verified calculation. The classification sample takes only a defined subset of the 10,000 Linear 1D rows. Keep prompts and raw downloaded files local. Source records and attribution follow.

- [MathCAMPS](https://huggingface.co/datasets/mathcamps/mathcamps) supplies original tasks only. Follow-ups are excluded.
- [MathFish by AllenAI](https://huggingface.co/datasets/allenai/mathfish/blob/main/README.md) identifies the database as ODC-By 1.0. This audit extracts and joins selected lines from the Illustrative Mathematics component, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Fishtank items are excluded from selection.
- [Linear 1D on Hugging Face](https://huggingface.co/datasets/marcov/math_dataset_algebra__linear_1d_promptsource) supplies the `no_question` rendering of the test split. The original dataset is [DeepMind Mathematics Dataset](https://github.com/google-deepmind/mathematics_dataset).

## Check the selected public calculations

```sh
python3 tools/standard_audit/lessons.py --external --components --fetch
python3 tools/standard_audit/prove.py
```

Run after the public-data commands above. `--external` adds exactly 991 previously selected calculations. `--components` includes those and adds 38 inline inequalities from MathFish. `--fetch` downloads the additional pinned training split when missing. Re-run `prove.py` after any change to a batch. The full run yields 10,533 lessons and the same separate edge cases.

[The component filter](order_components.py) includes only Illustrative Mathematics practice items and the first student-facing block of lessons. It skips parents used by the two pilots. It keeps explicit one-step comparisons with exactly one variable, deduplicates by operation, operand, oriented sign and bound, and computes expected results without querying Rust. IDs retain the split, record, zero-based line and inline position. The 38 components include 13 test, eight development and 17 training expressions. They can be subquestions or choices. Keep these out of the classifier accuracy totals.

## Evaluate a model or reviewer

Give only the relevant file under `dist/standard-audit/blind/` to the candidate. The key mapping is separate in `evaluation-key.json`. Each prompt is one JSON object with an opaque ID and the original problem. The numeric evaluation subset is selected for computation. Do not use that subset for measuring label prevalence.

| File | Request | Scope |
|---|---|---|
| `classify.jsonl` | Return `id` and a primary `label` chosen from `MA.7.AR.2.1`, `MA.7.AR.2.2`, `other` or `review`. | 386 prompts including close alternatives. Use the requested mathematical skill. Abstain when the prompt is ambiguous. |
| `calculate.jsonl` | Return `id` and a `dsl` string for the calculation. Use the original unknown, or x for an unnamed unknown. | 256 of those prompts. Compare the exact isolated relation or the complete set or region. Some questions ask for additional reasoning or choices that this score excludes. |

Use JSON Lines with one prediction per ID. The same file may contain both fields. An illustrative record for a new problem is shown below. Substitute the actual ID from the export.

```json
{"id":"example","label":"MA.7.AR.2.2","dsl":"Equation(P(\"3x+2\"),5).solvedFor(\"x\")"}
```

```sh
uv run --isolated --no-project --python 3.12 --with pyarrow==26.0.1 python tools/standard_audit/evalset.py --score predictions.jsonl --output dist/standard-audit/score.json
```

Add `--labels adjudicated.jsonl` to compare to separately reviewed `id` and `label` records. Absent or unresolved reviewed labels become `no_reference` without silently falling back to the provisional labels. A scorer run may be partial. Inspect the counts of missing, refused, deferred, excluded and matched rows by stage. Unknown and duplicate IDs fail. `value_match` compares the final typed output and **cannot** establish a faithful translation or a valid explanation.

## Rerun the local decision model and build the report

The [Jev Decision Index](https://huggingface.co/spaces/multimodalart/jev-decision-index) lists candidate models. [rank.py](rank.py) pins the weights, tokenizer, configuration and executable scoring adapter of [Tasksource Decider Nano](https://huggingface.co/tasksource/tasksource-decider-nano). The first run downloads those files, including about 284 MiB of weights. It verifies their hashes before loading the adapter. Subsequent runs use the local directory. All inference uses the CPU. No model service is called.

```sh
run_standard_decider() {
  uv run --isolated --no-project --python 3.12 \
    --with torch==2.15.0 --with transformers==5.27.1 --with safetensors==0.8.0 \
    --with numpy==2.5.5 --with pyarrow==26.0.1 python tools/standard_audit/rank.py "$@"
}
run_standard_decider --fetch-model
run_standard_decider --neighbors
run_standard_decider --fresh
run_standard_decider --fresh --neighbors
python3 tools/standard_audit/report.py
```

The four `routing*.json` files contain the exact task, options, scores, decisions and confusion tables. The larger choice set takes the top individual choice and maps adjacent skills to `other`. A softmax score is not a calibrated probability of curriculum alignment. Run the report command after the **full** lesson and proof runs, Grade 8 run, local checks, matrix and routing runs. Use `python3 tools/standard_audit/report.py --rust-proof --mathlib-proof` to include both the Rust translation and independent Mathlib checks. Each flag independently requires a matching record. The default omits both optional records. It verifies the fingerprints and row counts, rebuilds [the interactive solver](../../dist/standard-audit/solve.html), three classroom pages per grade and the map, then creates [the report](../../dist/standard-audit/index.html) and [the portable ZIP](../../dist/standard-audit/teacher-kit-audit.zip). The solver and report run offline. The ZIP includes the Lean source and replay inputs, a SHA-256 manifest and [source notes](bundle.md). It leaves out model weights, the raw public files and unrelated workspace material.

For the full regression suite, synchronize with `python3 tools/sync_skills.py`, run `python3 tools/check.py` and use `uv run --frozen python -m pytest -m browser` with the repository's pinned Chromium build. If modifying the Rust sources, rebuild with `python3 tools/build_wasm.py` first.

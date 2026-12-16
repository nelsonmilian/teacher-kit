# Teacher Kit · MA.7.AR.2 and MA.8.AR.2

Extract the archive before opening [the evidence report](index.html). It links to the examples, the live solver and the answer-checking records.

## Teach a problem

1. Open [the standalone solver](solve.html) in a modern browser with WebAssembly enabled. It runs locally. Try `3x+2=5`, `3x+2=5x+6`, `x^2=12` or `-16=t^3`. Switch between English and Spanish. Use the problem buttons to explore the two real-world contexts.
2. Choose **Show all steps** to see the checked work. For a linear problem, open **Verify another solution path** and change one operand. A rejected route leaves the last checked solution in the display. A valid alternative updates the lesson.
3. Save a certificate if you want to recheck the problem in Teacher Kit. Supply the original statement separately. A model can propose steps, but it should never supply its own replacement for the assignment.

| Grade | Practice | Print | Key | Source |
|---|---|---|---|---|
| 7 | [Student page](practice.html) | [Worksheet](worksheet.html) | [Teacher key](teacher.html#key) | [Pack](lesson.toml) |
| 8 | [Student page](grade-eight/practice.html) | [Worksheet](grade-eight/worksheet.html) | [Teacher key](grade-eight/teacher.html#key) | [Pack](grade-eight/lesson.toml) |

The pages follow the usual Teacher Kit page conventions and may load fonts or typesetting resources. Only the paper worksheet is suitable for distributing without an embedded answer key. Keep this entire archive for teacher or developer use.

## Compare shared work

Open [the proof map](capabilities.html) to compare grades 7 and 8, find a capability or review an individual benchmark. The [benchmark CSV](benchmark-plan.csv) lists proposed dependencies, reviewed links and unresolved requirements. The [capability CSV](capabilities.csv) shows which tasks can share work. Suggested mappings are provisional.

When included, `mathlib.json` and `mathlib.lean` document separate calculation checks on the shipped DSL. In the map, expand a calculation to read the exact proposition or inspect the imported declarations to see their hypotheses. For example, a polynomial identity holds for every real input to that specific expression. A whole benchmark can require additional modeling, explanation or representation. Replay the calculation file with `lake env lean /absolute/path/to/mathlib.lean` from a prepared Lean 4.36.0 project at the Mathlib revision recorded in the JSON file.

## Inspect the evidence

The [Florida Grade 7 standard](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=85) includes one-step inequalities and two-step equations. The solver verifies one real unknown and exact coefficients in a bounded grammar. [Lesson counts](lessons.json) record which cases required a written model, quantity interpretation or ray. The [row log](lessons.jsonl) contains the generated classroom text, Rust transcript, applicable tests and public source IDs where available. [Edge cases](edges.json) separate all-real and empty results from undefined inputs. The [matrix](matrix/index.html) counts pairs of executable examples across the curriculum. A passing cell alone cannot demonstrate full coverage.

The [Grade 8 standard](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=94) adds multi-step equations, two-step inequalities and square or cube roots. The [Grade 8 record](grade-eight/proof.json) separates [linear lessons](grade-eight/lessons.jsonl) from [exact root checks](grade-eight/roots.json). See the [standards index](standards.json) for individual learner actions, checked examples and gaps.

Use a prepared Lake project with [Lean 4.36.0](https://github.com/leanprover/lean4/releases/tag/v4.36.0) and [the Mathlib revision in the proof records](https://github.com/leanprover-community/mathlib4/tree/fc4f59e577feb1a4956671bc04ac18aaaf8cd842). The solver and report work offline without this toolchain. To replay the mathematical checks, run these commands from the extracted folder with the matching Lean and Lake executables on PATH.

```sh
export KIT_MATHLIB=/absolute/path/to/prepared/project
export LEAN_PATH="$(cd "$KIT_MATHLIB" && unset LEAN_PATH && lake env printenv LEAN_PATH)"
lean --run Linear.lean < traces.txt
lean --run Linear.lean < constant-traces.txt
lean --run Linear.lean < grade-eight/traces.txt
lean --run Powers.lean < grade-eight/root-traces.txt
```

All four runs must finish with zero rejected certificates. [The proof record](proof.json) includes input hashes, theorem dependencies and deliberate negative controls. The theorems apply to every value in a linearly ordered field, with a proof that rational certificates transfer to that field. This verifies the mathematical meaning of the decoded input. The text parser, export process, Rust implementation, screen drawing and natural-language interpretation remain separate trust boundaries. Human review is still needed for freely authored prose and paper reasoning.

When present, `rust-proof.json` records a separate run of Charon, Aeneas and Lean with Mathlib on the Rust implementation. It proves acceptance and rejection on arbitrary bytes for the two specialized readers, and checks typed operations within those grammars. The general parser, external arithmetic libraries, formatting and application are outside this proof. The fourth command checks the actual [root certificates](grade-eight/root-traces.txt). Each pair in a certificate is a signed coefficient and radicand. For example, `-2 3` in a square equation means −2√3. The [root proof](Powers.lean) checks both directions of the solution relation. `real_exact_set` uses Mathlib’s nonnegative root and the signed coefficient to identify the real values of the listed terms. Use the source checkout to rerun the translation or to regenerate the certificates.

`SHA256SUMS` lists the contents for integrity checking. Use `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.

## Provenance

Public calculations include normalized mathematics from [DeepMind Mathematics Dataset](https://github.com/google-deepmind/mathematics_dataset) via [Linear 1D](https://huggingface.co/datasets/marcov/math_dataset_algebra__linear_1d_promptsource), [MathCAMPS](https://huggingface.co/datasets/mathcamps/mathcamps) and [AllenAI MathFish](https://huggingface.co/datasets/allenai/mathfish/blob/main/README.md). MathFish identifies its database as [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). The selected [Illustrative Mathematics](https://illustrativemathematics.org/) components are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We extracted, normalized and independently solved mathematical expressions and generated new teaching text. The supplementary inequality selection includes parts of exercises and answer options. It does not measure the ability to classify the surrounding prompt. The archive omits the raw datasets and model weights.

The model-selection pilot used [Tasksource Decider Nano](https://huggingface.co/tasksource/tasksource-decider-nano) from the [Jev Decision Index](https://huggingface.co/spaces/multimodalart/jev-decision-index). Its labels are provisional. No decision model is required by the solver or the proof.

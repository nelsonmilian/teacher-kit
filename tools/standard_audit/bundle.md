# Teacher Kit · MA.7.AR.2

Extract the archive before opening [the evidence report](index.html). It links to the examples, the live solver and the answer-checking records.

## Teach a problem

1. Open [the standalone solver](solve.html) in a modern browser with WebAssembly enabled. It runs locally. Try `3x+2=5`, a negative coefficient or a grouped expression. Switch between English and Spanish. Use the problem buttons to explore the two real-world contexts.
2. Choose **Show all steps** to see the checked work. Open **Verify another solution path** and change one operand. A rejected route leaves the last checked solution in the display. A valid alternative updates the lesson.
3. Save a certificate if you want to recheck the problem in Teacher Kit. Supply the original statement separately. A model can propose steps, but it should never supply its own replacement for the assignment.

[Student practice](practice.html), the [printable worksheet](worksheet.html) and the [teacher key](teacher.html#key) come from [this pack](lesson.toml). They follow the usual Teacher Kit page conventions and may load fonts or typesetting resources. Only the paper worksheet is suitable for distributing without an embedded answer key. Keep this entire archive for teacher or developer use.

## Inspect the evidence

The [Florida standard](https://cpalmsmediaprod.blob.core.windows.net/uploads/docs/standards/best/ma/mathbeststandardsfinal.pdf#page=85) includes one-step inequalities and two-step equations. The solver verifies one real unknown and exact coefficients in a bounded grammar. [Lesson counts](lessons.json) record which cases required a written model, quantity interpretation or ray. The [row log](lessons.jsonl) contains the generated classroom text, Rust transcript, applicable tests and public source IDs where available. [Edge cases](edges.json) separate all-real and empty results from undefined inputs. The [matrix](matrix/index.html) counts pairs of executable examples across the curriculum. A passing cell alone cannot demonstrate full coverage.

With [Lean 4.26.0](https://github.com/leanprover/lean4/releases/tag/v4.26.0) on your path, run these commands in the extracted folder. No Mathlib or downloads are needed by the proof.

```sh
lean --run Linear.lean < traces.txt
lean --run Linear.lean < constant-traces.txt
```

Both runs must finish with zero rejected certificates. [The proof record](proof.json) includes input hashes, theorem dependencies and deliberate negative controls. The theorems apply to every value in a linearly ordered field, with a proof that rational certificates transfer to that field. This verifies the mathematical meaning of the decoded input. The text parser, export process, Rust implementation, screen drawing and natural-language interpretation remain separate trust boundaries. Human review is still needed for freely authored prose and paper reasoning.

`SHA256SUMS` lists the contents for integrity checking. Use `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.

## Provenance

Public calculations include normalized mathematics from [DeepMind Mathematics Dataset](https://github.com/google-deepmind/mathematics_dataset) via [Linear 1D](https://huggingface.co/datasets/marcov/math_dataset_algebra__linear_1d_promptsource), [MathCAMPS](https://huggingface.co/datasets/mathcamps/mathcamps) and [AllenAI MathFish](https://huggingface.co/datasets/allenai/mathfish/blob/main/README.md). MathFish identifies its database as [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). The selected [Illustrative Mathematics](https://illustrativemathematics.org/) components are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We extracted, normalized and independently solved mathematical expressions and generated new teaching text. The supplementary inequality selection includes parts of exercises and answer options. It does not measure the ability to classify the surrounding prompt. The archive omits the raw datasets and model weights.

The model-selection pilot used [Tasksource Decider Nano](https://huggingface.co/tasksource/tasksource-decider-nano) from the [Jev Decision Index](https://huggingface.co/spaces/multimodalart/jev-decision-index). Its labels are provisional. No decision model is required by the solver or the proof.

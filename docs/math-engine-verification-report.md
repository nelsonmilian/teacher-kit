# Math engine verification report

Checkpoint for December 13, 2026 (Miami), WASM SHA-256 beginning `5631813f367d`.

**Every Florida B.E.S.T. math benchmark in this repository has at least one passing example in JavaScript and Rust/WASM, and all 303 extracted function-parity programs now run with zero execution errors and zero unresolved output mismatches.** Complete multi-form coverage of student work across all nine forms remains ongoing. Of the 635 benchmarks, 433 have auto-scored passing evidence in just one problem form (373 when including teacher-review-only cells), down from 579 on the previous checkpoint.

## What changed

- **Equivalent answers and strict real domains.** Both Rust (`kit-math`) and the browser grader (`web/core.js`) now prove exact equivalence with original real domains preserved across logarithms, positive scaling, absolute values, radicals, rational exponents, and constant-base variable-exponent identities (such as `2^{n+3} = 8 \cdot 2^n` and `8(-1/2)^{n-1} = -16(-1/2)^n`). Both engines enforce real-domain restrictions (for example, `\sqrt{x^2}` matches `|x|` and refuses bare `x`, `(\sqrt{x})^2` refuses `x`, `(-2)^{n+1/2}` refuses `\sqrt{2}(-2)^n`, and `\ln(x) + x/x - 1` keeps the hole `x \ne 0`).
- **Rust computation.** Closed all 20 previously open execution gaps in the function-parity audit: added exact directed symbolic limits (`limits.rs`: Hardy-scale asymptotics, L'Hôpital's rule with oscillation guards, squeeze theorem, one-sided and infinite limits) and exact/bounded critical-point analysis (`critical.rs`: elementary derivative `.roots()`, two-sided `Equation(...).solvedFor(...)`, bounded `maximum`/`minimum`, and indexed `zeros(...)[k]` before rounding), alongside earlier substitution, integration by parts, partial fractions, and selected improper integrals.
- **Verification and authoring reference.** Added 126 paired K–4 multi-form cases (`tests/verification/k4-depth.tsv`) and 20 paired high-school calculus/exact-math parity cases (`tests/verification/hs-parity.tsv`), promoted the repeatable function-parity check into `tests/test_function_parity.py`, updated [reference/pack-format.md](../reference/pack-format.md) for the expanded DSL and response rules, rebuilt the WebAssembly checker, and synchronized all bundled skills.

## What the matrix establishes

The [interactive matrix](../dist/math-verification-matrix/index.html) and [CSV](../dist/math-verification-matrix/matrix.csv) cover 144 parent standards and 635 benchmarks. The nine forms give 5,715 possible combinations.

| Problem form | Both pass | Teacher review only | Untested |
|---|---:|---:|---:|
| Direct | 371 | 69 | 195 |
| Missing value | 118 | 0 | 517 |
| Work backwards | 60 | 0 | 575 |
| Compare | 121 | 5 | 509 |
| Find the mistake | 92 | 2 | 541 |
| Always true | 16 | 4 | 615 |
| Cases | 37 | 3 | 595 |
| Most or least | 29 | 0 | 606 |
| Pattern | 27 | 0 | 608 |
| **Total** | **871** | **83** | **4,761** |

The 871 passing cells (15.2%) contain 917 scored examples. Multiple examples can occupy the same cell. Another 103 examples have rubrics only. Among the scored examples, 418 also ask teachers to review reasoning, diagrams or other work. Some combinations may be inappropriate for a benchmark and still need classification.

Each scored example checks a correct key, a wrong key and student responses. Both calculation engines feed the same browser grader through serialized results. The grader therefore has a shared source of possible errors. A passing calculation does not establish that a student has demonstrated the whole standard.

The matrix also records 187 checks outside the catalog. Together the fixtures exercise 120 of 120 listed computational helpers and 267 of 267 listed method entries at least once. The counts measure examples, with no guarantee about every input or combination of operations.

## Function parity audit

The repeatable audit (`node tools/function_parity.mjs`, enforced by `tests/test_function_parity.py`) evaluates 303 programs extracted from [the JavaScript function tests](../web/test/functions.test.mjs) in both engines:

- **286 shared key:** Rust and JavaScript both accept the same verified key.
- **16 verified real-domain differences:** Expected differences where JS simplifies under an implicit positive-variable assumption while Rust strictly preserves the real domain (for example, `\sqrt{x^2}` returning `|x|` rather than `x`, or refusing to drop holes/positivity restrictions on radicals and logarithms).
- **1 negative control:** Intentional failing domain control.
- **0 execution errors** (down from 20) and **0 unresolved review mismatches** (down from 32).

## Remaining work in priority order

1. **Deepen Grade 5–12 multi-form coverage.** Continue reviewing benchmark alignment, identifying applicable forms, and adding distinct correct and incorrect paired examples across the remaining 433 single-form benchmarks (especially grades 5–12 and under-represented forms such as `always`, `most`, `pattern`, and `cases`). Preserve teacher review for proof, construction, interpretation and modeling tasks.
2. **Audit JS positive-domain legacy simplifications.** Evaluate whether any of the 16 remaining JS-side positive-variable simplifications should eventually align with Rust's stricter real-domain convention without breaking existing packs.
3. **Classify non-applicable matrix cells.** Distinguish genuinely inapplicable benchmark × form pairs from genuinely untested ones so coverage percentages reflect applicable classroom work.

## Verification results

All 228 Rust tests, 2,572 non-browser Python tests, 1,049 Node tests and 102 headless browser tests passed on this checkpoint. The repository checks also validated the bundled skill copies, vendored assets and WASM hashes.

## Reproduce the verification

Run these commands from the repository root. The generated reports under `dist/math-verification-matrix/` are local artifacts.

```sh
python3 tools/build_wasm.py
python3 tools/sync_skills.py
python3 tools/check.py
uv run --frozen python -m pytest -m browser
python3 tools/verification_matrix.py
uv run --frozen python tools/oracle_classroom.py --seed 42 --rounds 100 --out dist/math-verification-matrix
node tools/function_parity.mjs --out dist/math-verification-matrix
```

The [oracle summary](../dist/math-verification-matrix/oracles.csv) records 10,300 passing cases across 103 families. Expected values use independent calculations including rational arithmetic, enumeration, SymPy and mpmath. The matrix and oracle evidence have matching input hashes. The [case log](../dist/math-verification-matrix/cases.csv), [function audit](../dist/math-verification-matrix/functions.csv) and [operation checks](../dist/math-verification-matrix/controls.csv) contain the prompts, answers, rejected alternatives and individual results.

# Math engine verification report

Checkpoint for December 14, 2026 (Miami), WASM SHA-256 beginning `5631813f367d`.

**Every Florida B.E.S.T. math benchmark in this repository (635 of 635 across all 144 parent standards) now has at least two passing auto-graded examples in both JavaScript and Rust/WASM, and all 303 extracted function-parity programs run with zero execution errors and zero unresolved output mismatches.** Single-form benchmarks dropped from 579 (previous baseline) → 433 → **0**.

## What changed

- **100% K–12 multi-form auto-graded coverage.** Added 433 paired JS + Rust/WASM cases across 11 depth fixtures (`g45-depth.tsv`, `g6-depth.tsv`, `g7-depth.tsv`, `g8-depth.tsv`, `hs-ar-depth.tsv`, `hs-gr-depth.tsv`, `hs-cf-depth.tsv`, `hs-tn-depth.tsv`, `hs-dp-depth.tsv`, `hs-lt-depth.tsv`, `hs-fl-depth.tsv`), bringing every K–12 benchmark to ≥2 auto-graded forms (`623` at 2, `7` at 3, `2` at 5, `3` at all 9) and expanding grading depth across `also` (223 → **470** cases), `avoid` (154 → **586** cases), and `response` `rule` enforcement (82 → **209** cases).
- **Equivalent answers and strict real domains.** Both Rust (`kit-math`) and the browser grader (`web/core.js`) prove exact equivalence with original real domains preserved across logarithms, positive scaling, absolute values, radicals, rational exponents, and constant-base variable-exponent identities (`2^{n+3} = 8 \cdot 2^n`, `8(-1/2)^{n-1} = -16(-1/2)^n`). Both engines enforce real-domain restrictions (`\sqrt{x^2}` matches `|x|` and refuses bare `x`, `(\sqrt{x})^2` refuses `x`, `(-2)^{n+1/2}` refuses `\sqrt{2}(-2)^n`, and `\ln(x) + x/x - 1` keeps the hole `x \ne 0`).
- **Rust computation.** Closed all 20 previously open execution gaps in the function-parity audit: exact directed symbolic limits (`limits.rs`) and exact/bounded critical-point analysis (`critical.rs`: elementary derivative `.roots()`, two-sided `Equation(...).solvedFor(...)`, bounded `maximum`/`minimum`, and indexed `zeros(...)[k]` before rounding), alongside substitution, integration by parts, partial fractions, and selected improper integrals.
- **Verification and authoring reference.** Promoted the repeatable function-parity check into `tests/test_function_parity.py`, updated [reference/pack-format.md](../reference/pack-format.md) for the expanded DSL and response rules, recorded the decision in [roadmap.md](roadmap.md) to keep Compute Engine and SymPy strictly as independent test/oracle checkers, rebuilt the WebAssembly checker, and synchronized all bundled skills.

## What the matrix establishes

The [interactive matrix](../dist/math-verification-matrix/index.html) and [CSV](../dist/math-verification-matrix/matrix.csv) cover 144 parent standards and 635 benchmarks. The nine forms give 5,715 possible combinations.

| Problem form | Both pass | Teacher review only | Untested |
|---|---:|---:|---:|
| Direct | 372 | 69 | 194 |
| Missing value | 177 | 0 | 458 |
| Work backwards | 119 | 0 | 516 |
| Compare | 174 | 5 | 456 |
| Find the mistake | 170 | 2 | 463 |
| Always true | 55 | 4 | 576 |
| Cases | 93 | 3 | 539 |
| Most or least | 75 | 0 | 560 |
| Pattern | 69 | 0 | 566 |
| **Total** | **1,304** | **83** | **4,328** |

The 1,304 passing cells (22.8%) contain 1,350 scored examples. Multiple examples can occupy the same cell. Another 103 examples have rubrics only. Among the scored examples, 738 also ask teachers to review reasoning, diagrams or other work. Of the 1,350 scored examples, **470** verify alternate equivalent student responses (`also`), **586** verify domain/form/misconception exclusions (`avoid`), and **209** enforce explicit `response` writing rules (`list`: 73, `set`: 41, `simplified`: 32, `expanded`: 19, `decimal`: 18, `factored`: 12, `fraction`: 5, `scientific`: 5, `mixed`: 4). Some untested benchmark × form combinations may be inapplicable and still need classification.

Each scored example checks a correct key, a wrong key and student responses. Both calculation engines feed the same browser grader through serialized results. The grader therefore has a shared source of possible errors. A passing calculation does not establish that a student has demonstrated the whole standard.

The matrix also records 187 checks outside the catalog. Together the fixtures exercise 120 of 120 listed computational helpers and 267 of 267 listed method entries at least once. The counts measure examples, with no guarantee about every input or combination of operations.

## Function parity audit

The repeatable audit (`node tools/function_parity.mjs`, enforced by `tests/test_function_parity.py`) evaluates 303 programs extracted from [the JavaScript function tests](../web/test/functions.test.mjs) in both engines:

- **286 shared key:** Rust and JavaScript both accept the same verified key.
- **16 verified real-domain differences:** Expected differences where JS simplifies under an implicit positive-variable assumption while Rust strictly preserves the real domain (for example, `\sqrt{x^2}` returning `|x|` rather than `x`, or refusing to drop holes/positivity restrictions on radicals and logarithms).
- **1 negative control:** Intentional failing domain control.
- **0 execution errors** (down from 20) and **0 unresolved review mismatches** (down from 32).

## Remaining work in priority order

1. **Polish cross-engine edge cases surfaced by K–12 multi-form expansion.** Fix minor JS-vs-Rust/grader inconsistencies identified while authoring the 433 new cases:
   - Rust DSL: accept `Interval` directly in `select(...)`; align constant `right` polynomial variable in `claim(...)` (e.g. `P("1-p")` vs `P(1/2)`); support radical components in `Vector(...)`, π endpoints in `maximum`/`minimum`, `Repeating.div(PI/k)` unit conversion, multivariate division under `response = { kind = "expanded" }`, and factored exact log sums like `4(\ln 2 + 1)`.
   - Serialization & browser grading (`web/core.js` / `src/kit_check.mjs`): unify `holes(...)` single-point `coordinates`, `Point(6, 2\pi/3)` vs `(6, 2pi/3)`, `SetOf(...)` bare vs braced `rule=set` matching, `Logic` `Formula` structure serialization, `Relation.domain()`/`range()` interop with `SetOf`, `rule=mixed` acceptance of LaTeX `1\frac{5}{8}`, and `elementaryFits` parsing of `x^x`.
2. **Classify non-applicable matrix cells.** Distinguish genuinely inapplicable benchmark × form pairs from genuinely untested ones in `tools/verification_matrix.py` so coverage percentages reflect applicable classroom tasks.
3. **Deepen remaining under-represented forms & audit JS legacy positive-domain simplifications.** Expand `always`, `pattern`, `most`, `cases`, and `backwards` to ≥3 forms on core algebra/calculus/geometry benchmarks where natural, and evaluate whether any of the 16 JS-side positive-variable simplifications should align with Rust's stricter real-domain convention.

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

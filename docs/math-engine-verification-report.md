# Math engine verification report

Checkpoint for December 14, 2026 (Miami), WASM SHA-256 beginning `658d377d0af1`.

**Every Florida B.E.S.T. math benchmark in this repository (635 of 635 across all 144 parent standards) now has at least two passing auto-graded examples in both JavaScript and Rust/WASM, and all 303 extracted function-parity programs run with zero execution errors and zero unresolved output mismatches.** Single-form benchmarks dropped from 579 (previous baseline) → 433 → **0**.

## What changed

- **Deepened under-represented problem forms across K–12 (+311 paired cases).** Added 311 paired JS + Rust/WASM auto-graded cases across eight new form-depth fixtures (`k3-forms.tsv`, `g45-forms.tsv`, `g67-forms.tsv`, `g8-forms.tsv`, `hs-ar-forms.tsv`, `hs-cf-forms.tsv`, `hs-grtn-forms.tsv`, `hs-dpltfl-forms.tsv`), lifting every previously under-represented form above 33% of applicable cells: `always` (11.5% → **33.8%**), `most` (17.9% → **35.0%**), `cases` (18.9% → **33.6%**), and `backwards` (22.3% → **33.7%**). Total applicable coverage rose from 28.1% to **34.8%** (**1,615 / 4,640** passing cells across **1,661** scored cases), and benchmarks with ≥3 auto-graded forms jumped from 12 to **299** (`336` at 2, `272` at 3, `21` at 4, `2` at 5, `1` at 6, `3` at all 9).
- **Cross-engine parity polish (all 14 surfaced edge cases closed).** Closed every JS-vs-Rust and browser-grader discrepancy surfaced during K–12 multi-form expansion:
  - *Rust DSL & exact matcher*: accepted `Interval` directly in `select(...)`; aligned constant RHS/LHS polynomial variables in `claim(...)`; added exact radical/π vector support (`ExactVector`, `.x`/`.y`/`.z`, `.add`/`.sub`/`.times`/`.dot`/`.cross`/`.length`); enabled exact real endpoints (such as `0, PI`) and bounded trig critical-point solving in `maximum`/`minimum`; added `Repeating.div(PI/k)` and `.mul(PI/k)` unit conversion; allowed exact multivariate polynomial quotients under `response = { kind = "expanded" }`; and accepted simplified factored exact log/radical sums (`4(\ln 2 + 1)`, `6(\sqrt{2} - 1)`) plus ASCII `pi` in exact expressions and points.
  - *Serialization & browser grading (`web/core.js`)*: unified single-point `holes(...)` coordinate serialization (while preserving braced singleton set semantics), upgraded `exact_point`/`exact_vector` grading for `\left(...\right)` and ASCII `pi`, accepted bare and braced `SetOf(...)` answers under `response = { kind = "set" }`, serialized `Logic` `Formula` structure for equivalence grading, accepted `Relation.domain()`/`range()` lists in `SetOf(...)`, accepted LaTeX mixed numbers (`1\frac{5}{8}`, `1 \frac{5}{8}`) under `response = { kind = "mixed" }`, and added domain-safe `a^b = \exp(b \ln a)` handling in `elementaryFits` for variable-base variable-exponent identities such as `x^x(\ln x + 1)`.
- **Non-applicable cell classification.** Added first-class `na` ("Not applicable") support to [tools/verification_matrix.py](../tools/verification_matrix.py) and [tools/verification_matrix.html](../tools/verification_matrix.html) with anti-conflict validation (no cell with an example may be marked `na`), SHA-256 fingerprinting, `not_applicable.csv` export, and drawer explanations. Reviewed all 635 benchmarks conservatively across eight files in `tests/applicability/`, classifying **1,075** of 5,715 cells (18.8%) as genuinely non-applicable with 1,075 distinct benchmark-specific justifications and **4,640** cells as applicable (**1,304 / 4,640 = 28.1%** passing both engines).
- **100% K–12 multi-form auto-graded coverage.** Added 433 paired JS + Rust/WASM cases across 11 depth fixtures (`g45-depth.tsv`, `g6-depth.tsv`, `g7-depth.tsv`, `g8-depth.tsv`, `hs-ar-depth.tsv`, `hs-gr-depth.tsv`, `hs-cf-depth.tsv`, `hs-tn-depth.tsv`, `hs-dp-depth.tsv`, `hs-lt-depth.tsv`, `hs-fl-depth.tsv`), bringing every K–12 benchmark to ≥2 auto-graded forms (`623` at 2, `7` at 3, `2` at 5, `3` at all 9) and expanding grading depth across `also` (223 → **470** cases), `avoid` (154 → **586** cases), and `response` `rule` enforcement (82 → **209** cases).
- **Equivalent answers and strict real domains.** Both Rust (`kit-math`) and the browser grader (`web/core.js`) prove exact equivalence with original real domains preserved across logarithms, positive scaling, absolute values, radicals, rational exponents, and constant-base variable-exponent identities (`2^{n+3} = 8 \cdot 2^n`, `8(-1/2)^{n-1} = -16(-1/2)^n`). Both engines enforce real-domain restrictions (`\sqrt{x^2}` matches `|x|` and refuses bare `x`, `(\sqrt{x})^2` refuses `x`, `(-2)^{n+1/2}` refuses `\sqrt{2}(-2)^n`, and `\ln(x) + x/x - 1` keeps the hole `x \ne 0`).
- **Rust computation.** Closed all 20 previously open execution gaps in the function-parity audit: exact directed symbolic limits (`limits.rs`) and exact/bounded critical-point analysis (`critical.rs`: elementary derivative `.roots()`, two-sided `Equation(...).solvedFor(...)`, bounded `maximum`/`minimum`, and indexed `zeros(...)[k]` before rounding), alongside substitution, integration by parts, partial fractions, and selected improper integrals.
- **Verification and authoring reference.** Promoted the repeatable function-parity check into `tests/test_function_parity.py`, updated [reference/pack-format.md](../reference/pack-format.md) for the expanded DSL and response rules, recorded the decision in [roadmap.md](roadmap.md) to keep Compute Engine and SymPy strictly as independent test/oracle checkers, rebuilt the WebAssembly checker, and synchronized all bundled skills.

## What the matrix establishes

The [interactive matrix](../dist/math-verification-matrix/index.html) and [CSV](../dist/math-verification-matrix/matrix.csv) cover 144 parent standards and 635 benchmarks. The nine forms give 5,715 possible combinations.

| Problem form | Both pass | Teacher review only | Untested (applicable) | Not applicable | Applicable total | Pass / applicable |
|---|---:|---:|---:|---:|---:|---:|
| Direct | 372 | 69 | 194 | 0 | 635 | 58.6% |
| Missing value | 177 | 0 | 410 | 48 | 587 | 30.2% |
| Work backwards | 180 | 0 | 354 | 101 | 534 | 33.7% |
| Compare | 174 | 5 | 427 | 29 | 606 | 28.7% |
| Find the mistake | 170 | 2 | 463 | 0 | 635 | 26.8% |
| Always true | 161 | 4 | 312 | 158 | 477 | 33.8% |
| Cases | 165 | 3 | 323 | 144 | 491 | 33.6% |
| Most or least | 147 | 0 | 273 | 215 | 420 | 35.0% |
| Pattern | 69 | 0 | 186 | 380 | 255 | 27.1% |
| **Total** | **1,615** | **83** | **2,942** | **1,075** | **4,640** | **34.8%** |

The 1,615 passing cells (**34.8%** of 4,640 applicable cells; 28.3% of 5,715 raw cells) contain 1,661 scored examples. Multiple examples can occupy the same cell. Another 103 examples have rubrics only, and 1,075 cells are classified as not applicable with per-cell justifications in [not_applicable.csv](../dist/math-verification-matrix/not_applicable.csv) (zero `direct` or `mistake` cells marked not applicable; no cell with an existing example may be marked `na`). Among the scored examples, 948 also ask teachers to review reasoning, diagrams or other work. Of the 1,661 scored examples, **605** verify alternate equivalent student responses (`also`), **897** verify domain/form/misconception exclusions (`avoid`), and **301** enforce explicit `response` writing rules (`list`: 97, `set`: 86, `simplified`: 39, `expanded`: 26, `decimal`: 22, `factored`: 12, `mixed`: 7, `scientific`: 6, `fraction`: 6).

Each scored example checks a correct key, a wrong key and student responses. Both calculation engines feed the same browser grader through serialized results. The grader therefore has a shared source of possible errors. A passing calculation does not establish that a student has demonstrated the whole standard.

The matrix also records 187 checks outside the catalog. Together the fixtures exercise 120 of 120 listed computational helpers and 267 of 267 listed method entries at least once. The counts measure examples, with no guarantee about every input or combination of operations.

## Function parity audit

The repeatable audit (`node tools/function_parity.mjs`, enforced by `tests/test_function_parity.py`) evaluates 303 programs extracted from [the JavaScript function tests](../web/test/functions.test.mjs) in both engines:

- **286 shared key:** Rust and JavaScript both accept the same verified key.
- **16 verified real-domain differences:** Expected differences where JS simplifies under an implicit positive-variable assumption while Rust strictly preserves the real domain (for example, `\sqrt{x^2}` returning `|x|` rather than `x`, or refusing to drop holes/positivity restrictions on radicals and logarithms).
- **1 negative control:** Intentional failing domain control.
- **0 execution errors** (down from 20) and **0 unresolved review mismatches** (down from 32).

## Remaining work in priority order

1. **Continue broadening applicable matrix coverage & audit JS legacy positive-domain simplifications.** Every one of the nine forms now exceeds 26.8% of applicable cells (with five above 30% and 34.8% overall); next priorities are raising `mistake` (26.8%), `pattern` (27.1%), and `compare` (28.7%) above 35%, expanding the remaining 336 two-form benchmarks to 3+ forms, and evaluating whether any of the 16 JS-side positive-variable simplifications should align with Rust's stricter real-domain convention.

## Verification results

All 232 Rust tests, 2,573 non-browser Python tests, 1,051 Node tests and 102 headless browser tests passed on this checkpoint. The repository checks also validated the bundled skill copies, vendored assets and WASM hashes.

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

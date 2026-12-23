# Math engine verification report

Checkpoint for December 14, 2026 (Miami), WASM SHA-256 beginning `658d377d0af1`.

**Since then (2026-12-17):** the Rust engine replaced the JavaScript checker ([how](cutover-parity.md)). The JavaScript checker, the Compute Engine and the function-parity audit below are gone, and the matrix checks each case in Rust alone: every case that passed in both engines passes there, and a case is now said to pass, not to pass both. The typed grader is now the Rust/WASM crate behind `web/grader.js`, still kept behind the answer box. **Since then (2026-12-23):** the 63 Florida fixtures named below (`tests/verification/*.tsv`) were removed. All but a few were free text, never bound to what a benchmark asks. The eight Florida not-applicable files (`tests/applicability/*.tsv`, 1,075 cells) were removed the same day. Florida’s matrix now has no cases, no not-applicable cells and 199 shared controls; the reviewed packs carry its evidence. What follows is the record as it stood on December 14.

**Every Florida B.E.S.T. math benchmark in this repository (635 of 635 across all 144 parent standards) now has at least three passing auto-graded forms in both JavaScript and Rust/WASM — or 100% of its applicable cells covered (the three hands-on/construction benchmarks `MA.4.M.1.1`, `MA.5.GR.4.1`, and `MA.912.GR.5.2` each have 2 passing forms, 1 review-only direct form, and 6 non-applicable forms, with 0 untested cells). All 303 extracted function-parity programs run with zero execution errors and zero unresolved output mismatches.** Every non-direct problem form is now balanced uniformly at **39.3%–39.6%** of applicable cells (with `direct` at **58.6%** and **42.0%** overall).

## What changed

- **Balanced K–12 Tier-3 coverage (+333 paired cases).** Added 333 paired JS + Rust/WASM auto-graded cases across ten new Tier-3 fixtures (`k1-tier3.tsv`, `g23-tier3.tsv`, `g45-tier3.tsv`, `g68-tier3.tsv`, `hs-ar-tier3.tsv`, `hs-cf-tier3.tsv`, `hs-gr-tier3.tsv`, `hs-tn-tier3.tsv`, `hs-dp-tier3.tsv`, `hs-ltfl-tier3.tsv`), moving all 333 remaining two-form benchmarks with untested cells to ≥3 auto-graded forms (`605` at 3, `21` at 4, `2` at 5, `1` at 6, `3` at all 9; the remaining 3 benchmarks have 0 untested cells left). Every non-direct form now sits uniformly at **39.3%–39.6%** of applicable cells, lifting total applicable coverage from 34.8% to **42.0%** (**1,948 / 4,640** passing cells across **1,994** scored cases).
- **Deepened under-represented problem forms across K–12 (+311 paired cases).** Added 311 paired JS + Rust/WASM auto-graded cases across eight new form-depth fixtures (`k3-forms.tsv`, `g45-forms.tsv`, `g67-forms.tsv`, `g8-forms.tsv`, `hs-ar-forms.tsv`, `hs-cf-forms.tsv`, `hs-grtn-forms.tsv`, `hs-dpltfl-forms.tsv`), lifting every previously under-represented form above 33% of applicable cells: `always` (11.5% → **33.8%**), `most` (17.9% → **35.0%**), `cases` (18.9% → **33.6%**), and `backwards` (22.3% → **33.7%**). Total applicable coverage rose from 28.1% to **34.8%** (**1,615 / 4,640** passing cells across **1,661** scored cases), and benchmarks with ≥3 auto-graded forms jumped from 12 to **299** (`336` at 2, `272` at 3, `21` at 4, `2` at 5, `1` at 6, `3` at all 9).
- **Cross-engine parity polish (all 14 surfaced edge cases closed).** Closed every JS-vs-Rust and browser-grader discrepancy surfaced during K–12 multi-form expansion:
  - *Rust DSL & exact matcher*: accepted `Interval` directly in `select(...)`; aligned constant RHS/LHS polynomial variables in `claim(...)`; added exact radical/π vector support (`ExactVector`, `.x`/`.y`/`.z`, `.add`/`.sub`/`.times`/`.dot`/`.cross`/`.length`); enabled exact real endpoints (such as `0, PI`) and bounded trig critical-point solving in `maximum`/`minimum`; added `Repeating.div(PI/k)` and `.mul(PI/k)` unit conversion; allowed exact multivariate polynomial quotients under `response = { kind = "expanded" }`; and accepted simplified factored exact log/radical sums (`4(\ln 2 + 1)`, `6(\sqrt{2} - 1)`) plus ASCII `pi` in exact expressions and points.
  - *Serialization & browser grading (`web/core.js`)*: unified single-point `holes(...)` coordinate serialization (while preserving braced singleton set semantics), upgraded `exact_point`/`exact_vector` grading for `\left(...\right)` and ASCII `pi`, accepted bare and braced `SetOf(...)` answers under `response = { kind = "set" }`, serialized `Logic` `Formula` structure for equivalence grading, accepted `Relation.domain()`/`range()` lists in `SetOf(...)`, accepted LaTeX mixed numbers (`1\frac{5}{8}`, `1 \frac{5}{8}`) under `response = { kind = "mixed" }`, and added domain-safe `a^b = \exp(b \ln a)` handling in `elementaryFits` for variable-base variable-exponent identities such as `x^x(\ln x + 1)`.
- **Non-applicable cell classification.** Added first-class `na` ("Not applicable") support to [tools/verification_matrix.py](../tools/verification_matrix.py) and [tools/verification_matrix.html](../tools/verification_matrix.html) with anti-conflict validation (no cell with an example may be marked `na`), SHA-256 fingerprinting, `not_applicable.csv` export, and drawer explanations. Reviewed all 635 benchmarks conservatively across eight files in `tests/applicability/`, classifying **1,075** of 5,715 cells (18.8%) as genuinely non-applicable with 1,075 distinct benchmark-specific justifications and **4,640** cells as applicable (**1,304 / 4,640 = 28.1%** passing both engines).
- **100% K–12 multi-form auto-graded coverage.** Added 433 paired JS + Rust/WASM cases across 11 depth fixtures (`g45-depth.tsv`, `g6-depth.tsv`, `g7-depth.tsv`, `g8-depth.tsv`, `hs-ar-depth.tsv`, `hs-gr-depth.tsv`, `hs-cf-depth.tsv`, `hs-tn-depth.tsv`, `hs-dp-depth.tsv`, `hs-lt-depth.tsv`, `hs-fl-depth.tsv`), bringing every K–12 benchmark to ≥2 auto-graded forms (`623` at 2, `7` at 3, `2` at 5, `3` at all 9) and expanding grading depth across `also` (223 → **470** cases), `avoid` (154 → **586** cases), and `response` `rule` enforcement (82 → **209** cases).
- **Equivalent answers and strict real domains.** Both Rust (`math-engine-core`) and the browser grader (`web/core.js`) prove exact equivalence with original real domains preserved across logarithms, positive scaling, absolute values, radicals, rational exponents, and constant-base variable-exponent identities (`2^{n+3} = 8 \cdot 2^n`, `8(-1/2)^{n-1} = -16(-1/2)^n`). Both engines enforce real-domain restrictions when they compare a stated answer with a key (a key written `\sqrt{x^2}` matches `|x|` and refuses bare `x`, `(\sqrt{x})^2` refuses `x`, `(-2)^{n+1/2}` refuses `\sqrt{2}(-2)^n`, and `\ln(x) + x/x - 1` keeps the hole `x \ne 0`). Working a JavaScript check out is another matter: there, a letter under a root is taken above zero, so the check `root(x.pow(2))` comes to `x` (see "Function parity audit").
- **Rust computation.** Closed all 20 previously open execution gaps in the function-parity audit: exact directed symbolic limits (`limits.rs`) and exact/bounded critical-point analysis (`critical.rs`: elementary derivative `.roots()`, two-sided `Equation(...).solvedFor(...)`, bounded `maximum`/`minimum`, and indexed `zeros(...)[k]` before rounding), alongside substitution, integration by parts, partial fractions, and selected improper integrals.
- **Verification and authoring reference.** Promoted the repeatable function-parity check into `tests/test_function_parity.py`, updated [reference/pack-format.md](../reference/pack-format.md) for the expanded DSL and response rules, recorded the decision in [roadmap.md](roadmap.md) to keep Compute Engine and SymPy strictly as independent test/oracle checkers, rebuilt the WebAssembly checker, and synchronized all bundled skills.

## What the matrix establishes

The [interactive matrix](../dist/math-verification-matrix/index.html) and [CSV](../dist/math-verification-matrix/matrix.csv) cover 144 parent standards and 635 benchmarks. The nine forms give 5,715 possible combinations.

| Problem form | Both pass | Teacher review only | Untested (applicable) | Not applicable | Applicable total | Pass / applicable |
|---|---:|---:|---:|---:|---:|---:|
| Direct | 372 | 69 | 194 | 0 | 635 | 58.6% |
| Missing value | 231 | 0 | 356 | 48 | 587 | 39.4% |
| Work backwards | 210 | 0 | 324 | 101 | 534 | 39.3% |
| Compare | 238 | 5 | 363 | 29 | 606 | 39.3% |
| Find the mistake | 250 | 2 | 383 | 0 | 635 | 39.4% |
| Always true | 188 | 4 | 285 | 158 | 477 | 39.4% |
| Cases | 193 | 3 | 295 | 144 | 491 | 39.3% |
| Most or least | 165 | 0 | 255 | 215 | 420 | 39.3% |
| Pattern | 101 | 0 | 154 | 380 | 255 | 39.6% |
| **Total** | **1,948** | **83** | **2,609** | **1,075** | **4,640** | **42.0%** |

The 1,948 passing cells (**42.0%** of 4,640 applicable cells; 34.1% of 5,715 raw cells) contain 1,994 scored examples. Multiple examples can occupy the same cell. Another 103 examples have rubrics only, and 1,075 cells are classified as not applicable with per-cell justifications in [not_applicable.csv](../dist/math-verification-matrix/not_applicable.csv) (zero `direct` or `mistake` cells marked not applicable; no cell with an existing example may be marked `na`). Among the scored examples, 1,269 also ask teachers to review reasoning, diagrams or other work. Of the 1,994 scored examples, **762** verify alternate equivalent student responses (`also`), **1,229** verify domain/form/misconception exclusions (`avoid`), and **375** enforce explicit `response` writing rules (`list`: 118, `set`: 104, `simplified`: 55, `decimal`: 32, `expanded`: 31, `factored`: 12, `mixed`: 10, `fraction`: 7, `scientific`: 6).

Each scored example checks a correct key, a wrong key and student responses. Both calculation engines feed the same browser grader through serialized results. The grader therefore has a shared source of possible errors. A passing calculation does not establish that a student has demonstrated the whole standard.

The matrix also records 187 checks outside the catalog. Together the fixtures exercise 120 of 120 listed computational helpers and 267 of 267 listed method entries at least once. The counts measure examples, with no guarantee about every input or combination of operations.

## Function parity audit

The repeatable audit (`node tools/function_parity.mjs`, enforced by `tests/test_function_parity.py`) evaluates 353 programs extracted from [the function tests](../web/test/functions_dsl.test.mjs) in both engines, with no letter said to be above zero:

- **339 shared key:** Rust and JavaScript both accept the same verified key. Both refuse a key with something left to do in it (a root with something to take out, a fraction not in lowest terms, more sines and cosines or more terms than the answer needs); Rust had no such rule before 2026-12-14 and took them.
- **13 verified real-domain differences:** In each, JavaScript prints a simplified form whose value is right wherever the original has one, and Rust keeps the check as written. Eleven add points where the original has no value, as a textbook does (`\sin x \cot x \to \cos x`, `(\sqrt{x+1})^2 \to x + 1`). Two leave out points where it has one: `\sqrt{18x^5y^2} \to 3x^2|y|\sqrt{2x}` drops the line `y = 0` for `x < 0`, and `\sqrt{-8x^2y} \to 2|x|\sqrt{-2y}` drops the line `x = 0` for `y > 0`. The twelfth that added points, `\sqrt{x}/\sqrt{x+1} \to \sqrt{x/(x+1)}`, is gone: JavaScript keeps two roots apart where joining them adds points, and took `\sqrt{x^3y}` as `x\sqrt{xy}`, which is wrong where x and y are both below zero.
- **1 negative control:** Intentional failing domain control.
- **0 execution errors** (down from 20) and **0 unresolved review mismatches** (down from 32).

## Remaining work in priority order

1. **Optionally deepen toward 50%+ applicable coverage.** Expand high-priority algebra, calculus, and geometry benchmarks toward 4+ auto-graded forms. The positive-letter assumption is settled (2026-12-14): a letter is any real number unless a pack says `letters = { x = "positive" }` ([roadmap.md](roadmap.md), "Kinds of letter"). That removed the two wrong values and the two lost domains among the 16 differences found before, and four more wrong values found while planning it: `root((x-1)^2)` gave `x - 1`, `root(x.pow(2)).at(-3)` gave −3, the limit of √(x²)/x at 0 gave 1, the integral of √(x²) from −1 to 1 gave 0, and √x = −3 gave x = 9. Rust now proves `\ln(x^2) = 2\ln|x|` and `|xy| = |x||y|`, and integrates and takes limits of an even root of a power as a size. Later the same day: JavaScript took `\ln x + C` as every antiderivative of 1/x, which it is only above zero, and worked areas from the antiderivative without its bars, so tan x from 2 to 3 came out as logs of numbers below zero and 1/x from −3 to −1 was refused; both now take the bars, as Rust did. The student grader now takes `\ln|\sec x| + C`, `\ln|2x| + C` and `\frac{1}{2}\ln(x^2) + C` for every antiderivative of tan x or 1/x, which it refused before, since it compared the domains of two logs by how they were written.

## Verification results

All 245 Rust tests, 2,585 non-browser Python tests, 1,060 Node tests and 104 headless browser tests passed on this checkpoint (2026-12-14, after Rust printed roots of a term finished and numbers of two terms in brackets, and the grader took any number out of a root or a log). The classroom oracle matrix gave 10,300 of 10,300 with seed 42. The random battery's functions kind had found 4 round trips of cube roots of products that JavaScript printed and did not read back as themselves; they are fixed, and the battery finds no fault on seeds 1 to 5 (functions) and 1 to 3 (every kind). The repository checks also validated the bundled skill copies, vendored assets and WASM hashes.

## Reproduce the verification

Run these commands from the repository root. The generated reports under `dist/math-verification-matrix/` are local artifacts.

```sh
python3 tools/build_wasm.py
python3 tools/sync_skills.py
python3 tools/check.py
uv run --frozen python -m pytest -m browser
python3 tools/verification_matrix.py
uv run --frozen python tools/oracle_classroom.py --seed 42 --rounds 100 --out dist/math-verification-matrix
```

The [oracle summary](../dist/math-verification-matrix/oracles.csv) records 10,300 passing cases across 103 families. Expected values use independent calculations including rational arithmetic, enumeration, SymPy and mpmath. The matrix and oracle evidence have matching input hashes. The [case log](../dist/math-verification-matrix/cases.csv), [function audit](../dist/math-verification-matrix/functions.csv) and [operation checks](../dist/math-verification-matrix/controls.csv) contain the prompts, answers, rejected alternatives and individual results.

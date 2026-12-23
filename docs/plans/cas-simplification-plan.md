# Teacher Kit CAS Simplification, Verified-Steps, and Deletion Plan

*Evidence-based architecture audit and phased simplification plan (2026-12-20, planning only — no code changes). Prepared by Neon orchestrating three independent read-only `Gemini Helium (High)` audits (`eb1756aa-80e5-44af-b6e5-ce493a47a237`, `80cd682d-8223-4585-9707-5a2c11a0d199`, `a17f8618-d947-476e-8b25-af8dcf386f34`) plus Neon's direct code verification and isolated reproductions of `/tmp/swarm-review.lzvyRg/{id,correct,parts,probe}.py`.*

## Hard Invariants (What Does Not Change)

1. **Keep our own CAS, educational semantics, and verification layer** — no replacement CAS, no new language, no parallel evaluator, no generic rule framework.
2. **Preserve historical architecture decisions:** SymPy stays strictly an independent dev oracle (`2ce53ea`, `9133c3f`, `8d44159` deleted Compute Engine and `-5,733L` of parity batteries); Tier 0 proved Rust (`school.rs` + 24 modules, `d4a234a`) stays pure, Aeneas/Lean-translatable, and unweakened.
3. **Preserve exactness, domain restrictions (`letters = { x = "positive" }`), requested forms (`response` vs `show_as`), Tier 1/Tier 2 offline native & WASM parity, and existing author diagnostics.**

---

## One-Screen Target Architecture

```text
  AUTHORING (Python stdlib, 0 deps)          SINGLE MATH & VERIFICATION AUTHORITY (Rust)
  ┌──────────────────────────────────┐       ┌──────────────────────────────────────────────────┐
  │ pack.toml / plan.toml            │ JSON  │ math-engine-schema (JSON only, version expansion)│
  │  pack_file.py + pack_figures/    ├──────►│   ├─ validate_pack_schema & check_pack_with      │
  │  lesson_plan.py + lookup.py      │       │   ├─ verified step replay (isolate, power_roots, │
  │  build_page.py (HTML assembly)   │       │   │   [PROPOSED] add_like_fractions, ...)        │
  └───────────────▲──────────────────┘       │   └─ words/stated/proof checks                   │
                  │ shared data              │        │                                         │
         src/pack_rules.json                 │        ▼                                         │
                  │                          │ math-engine-dsl (eval + typed_wrong)             │
  RENDERING ONLY (JS, NO CAS)                │        │                                         │
  ┌───────────────▼──────────────────┐       │        ▼                                         │
  │ web/figures.js, pages.js, view.js│◄──────┤ math-engine-core (Value, Exact, Writing,         │
  │ web/core.js (SLIM: display,      │ WASM  │   shared number/math parsers)                    │
  │   locale, figure layout ONLY;    │       │        │ certified!                              │
  │   NO 2nd CAS, NO statedIn dup)   │       │        ▼                                         │
  │ Tier 1 HTML: app/typeset/players │       │ Tier 0: school.rs + 24 modules (Lean-proved:     │
  │ Tier 2 opt-in: grader.js +       │       │   152 claims, 6 checkers, 48 mutation controls)  │
  │   math_grader.wasm (reuses core  │       ├──────────────────────────────────────────────────┤
  │   parsers; zero JS grading)      │       │ Dev Oracle ONLY: SymPy (tools/oracle_*.py)       │
  └──────────────────────────────────┘       └──────────────────────────────────────────────────┘
```

**Who owns each decision:**
- **Python (`src/`)**: v2 TOML parsing, citations (`lookup.py`), local image/privacy checks, 70 render-side figure diagnostics, HTML/PDF assembly, standalone `--schema`.
- **Rust (`rust/crates/`)**: ALL mathematical truth, exact arithmetic, domain/form equivalence, verified step transitions, direct-JSON version expansion & schema checks, typed student grading (`math-engine-grader`), and prose arithmetic lint (`typed_wrong`).
- **JavaScript (`web/`)**: SVG figure layout/drawing, print pagination, page players, and thin WASM adapters — **zero CAS, zero grading, zero duplicate prose-math evaluator**.

---

## 1. Verified Baseline & True Coupling Metrics

Measuring **actual working tree vs `HEAD` (`1568e6c`) including untracked files** (not tracked-only `git diff`, and measuring real call sites/decisions rather than import counts):

| Layer / Bucket | HEAD lines | Current WT lines | Net vs HEAD | Key Reality Check |
| --- | ---: | ---: | ---: | --- |
| `src/` (`.py`, `.mjs`, `.json`) | 9,198 | 9,716 | **+518** | `pack_file.py` (2,680L) + `pack_figures/` (3,212L, 6 files) = **+356L** over `HEAD pack_file.py` (5,536L) |
| `web/` (prod `.js`, `.css`) | 21,974 | 19,969 | **−2,005** | `web/core.js` is still **8,880L** (**62.9% / 5,589L** duplicate CAS + `stated.rs`/`words.rs` re-impl) |
| `rust/crates/` (prod `.rs`) | 63,626 | 70,523 | **+6,897** | Includes `math-engine-grader` (3,813L) + `grader-wasm` (71L) + `schema` growth (`verify.rs` 3,163L) |
| **Maintained Prod Total** | **94,798** | **100,208** | **+5,410** | Plus `math_engine.wasm` (3.75 MB) + `math_grader.wasm` (1.71 MB) |
| Maintained Tests (`py`+`web`+`rs`) | 46,540 | 52,654 | **+6,114** | `tests/*.py` 21,751L, `web/test/*.mjs` 15,301L, `rust/*/tests/*.rs` 10,422L (plus inline Rust tests) |
| Tools + Lean proofs | 31,604 | 40,133 | **+8,529** | `tools/` code 16,690L + 89 `.lean` files 23,443L (`Claims.lean`: **152** claims; README stale at 145) |

**Three honesty checks on the previous swarm:**
1. **Production vs test delta:** The previous swarm added **+409 production lines** (`verify.rs +364`, `words.rs +8`, `pack_figures/__init__.py +74`, `common.py -36`, `pack_file.py -11`, `shared.py +9`, `counting.py +1`) and cut **−213 test lines** (`test_consolidation_contracts.py -360`, `lib.rs +144`, `test_pack_file.py +3`; `-207` prior to Probe C fix).
2. **Real Python coupling (`src/pack_file.py` → `pack_figures`):** Despite collapsing `from pack_figures import ...` from 54 names to 1 `import pack_figures` (`pack_file.py:31`), AST analysis confirms **`pack_file.py` still depends on 29 distinct `pack_figures.*` symbols across 44 call/access sites** (9 re-exports for callers/tests + 20 internal dependencies for `_check_things`, `_check_material`, `_check_key_figure`, `_check_choices`, `schema()`).
3. **Duplicated validation decisions (`pack_file.py` vs `verify.rs`):** 14 distinct validation rules execute twice in the normal build (`checker`, book-only layout fields, `answers_per_page`, `quartiles`, `response` rules, `{answer.*}` slots, `{kept.*}` on `key_figure`, bounded figure constraints, duplicate IDs, `generated` worksheet gate, 3 hints, final solution slot, `with_version`, coin values). *(Verified: `Response::Isolated { variable: char }` at `types.rs:294` already enforces single-char ASCII letter, matching `pack_file.py:1232`.)*

---

## 2. K–12 Mathematical Principles, Role Separation & End-to-End Traces

### Smallest Reusable Principles & Existing Primitives (Demonstrated vs Gaps)
- **Tier 0 Proved Core (`math-engine-core/src/school.rs` + 24 modules, 4,590L prod):**
  - *End-to-end proved execution on pure `Ratio` / `u32`:* `fraction.rs` (base-2³² unreduced `Ratio`, `check_{same,sum,difference,product,quotient,zero_divisor}`), `arith.rs` (`eval_fractions`), `canonical.rs` (linear grammar parser), `school.rs` (`Sign::eliminate` for `ax+b ⋈ cx+d`), `lesson.rs` (`Undo`/`History`/`Tutorial`), `assignment.rs` (`solve_fractions`, `Work::teach`), `replay.rs` (`Action`/`Line::checks`), `inverse.rs` (`x^2=n`, `x^3=n`), `subst.rs`, `decimal.rs`.
  - *Proved output checkers via `certified!` (`certify.rs:1-226`):* `order`, `divisibility`, `proportion`, `numeration` (incl. `check_mixed_number`), `measure`, `complex`, `linalg`, `poly`, `geometry`, `mensuration`, `shapes`, `exponents`, `stats`, `data`, `series`.
- **General Exact Runtime (`math-engine-core/src/`, 27,404L non-school, checked-unproved algorithms with certified `Rational` sub-ops):**
  - `Rational(BigRational)` (`rational.rs:22`, 33,220-bit cap), `RadicalSum`, `Complex`, `PiExpr` + special-angle trig, `Exact` (`exact.rs:62`, `e`/`π`/`ln`/`log`/radicals), `Poly`, `Sparse` + `Factored` + Zassenhaus (`zassenhaus.rs`), `Quotient`, `solver.rs` + Sturm `roots.rs`, `Region`, `Matrix`, `Point`/`Vector2`, `Dim`/`Unit`, `Clock`, `stats.rs`, `logic.rs`, `Writing` (`writing.rs:12-32`), `Expression` (`expression.rs:14`), `proof.rs` (single-var `Poly` two-column proof).
- **Genuine K–12 Gaps:**
  1. **Step-by-step verified derivations:** Exist ONLY for 1-var affine linear (`linear.rs` + `school/{lesson,replay}.rs`) and pure `x^2=n`/`x^3=n` (`power.rs` + `school/inverse.rs`). No verified transition checkers for fraction arithmetic/reduction/mixed conversion, multi-step arithmetic, factoring/quadratics, radical simplification, or systems.
  2. **Two-column proofs:** `proof.rs:42` handles single-var `Poly` equalities and linear basis checks (`follows_from`); collapses fractions to reduced `Rational` (`proof.rs:193-197`); geometry rules beyond single-pair checkers emit `doubts`, not `errors` (`proof.rs:977-1017`).
  3. **Symbolic nonlinear systems & transcendental solvers:** No general nonlinear system solver or verified calculus step engine; `Exact` identities are one-directional (`exact.rs:4-5`).

### Role Separation: Distinct Roles vs Real Duplication
| Layer / Representation | Distinct Role (Justified) | Real Removable Duplication |
| --- | --- | --- |
| `school::fraction::Ratio` (`school/fraction.rs:136`) | Pure base-2³² struct translatable by Charon+Aeneas into `School.lean` without `num-bigint`; preserves unreduced `(top, bottom)` | None (`linear/numbers.rs`, 108L, is the minimal explicit boundary) |
| `core::Rational` / `Value` / `Exact` (`value.rs:28`) | Fast 33,220-bit runtime CAS & full K–12 value types | `rational.rs:245-247` parses pure ASCII rational `src` twice in `eval_proved` |
| `core::Writing` (`writing.rs:12`) + `Expression` | Preserves written form (`1 2/5`, `3/6`, `7 R 2`) erased by canonical `Rational` normalization | `Value::Written` lacks structural `==` in DSL `values_equal` (`eval.rs:2806`) |
| `math-engine-grader` (`numbers.rs` 899L, `algebra.rs` 775L) | Student input grading, locale marks, requested-form feedback codes (`math_grader.wasm`) | **Duplicates** written-number & LaTeX/math normalization (`written_number`, `expand_superscripts`, `rewrite_root_calls`, `split_relation`, `parse_exact_rational`) alongside `core/src/{rational,text,expression,exact/read}.rs` |
| `web/core.js` (**8,880L**) | Build-time figure compilers (`1,658L`: `plot`/`geometry`/`diagram`/`tiles`/`gantt`) + display/locale/template formatting (`996L`) + `texWrong` | **5,589L (62.9%) is a dead/duplicate 2nd CAS + prose checker:** `4,452L` CAS (`F`, `Surd`, `Exact`, `Complex`, `Poly`, `Factored` 630L, `Rational`, `readMath`, `Fn` 1,277L calculus/limits kept alive by **one line**, `core.js:6320` in `typedEval`) + `1,137L` duplicate `stated.rs`/`words.rs` (`statedIn`, `typedOnKey`, `keyTies`) |
| `web/figures_dice.js` (45L) | None (arbitrary split from `web/figures.js`) | Extra file, UMD wrapper, `check_answers.mjs:182` VM hop, and synced plugin copy (+21L net bloat) |

### Two Concrete End-to-End Traces
1. **Fraction pack (`samples/fractions-same-denominator/pack.toml:37-47`, `answer = "1 2/5"`, `show_as = "mixed"`, `check = '3 / 5 + 4 / 5'`, `trap = '(3 + 4) / (5 + 5)'`):**
   - `pack_file.py:2497` (`load_cited`) → `check_cited` (`2100`) → `pack_figures` checks `shaded` → `for_engine` (`2080`) strips `format_version`/`cite`.
   - `build_page.py:91` spawns `node src/check_answers.mjs --page` → `check_answers.mjs:133` calls `wasm.checkPackJson` (`math-engine-wasm/src/lib.rs:84`).
   - `Pack::from_page_json` → `certify::scope` → `verify.rs:1111` (`check_pack_with`) → `check_problem` (`1283`) → `run_code` (`1880`, checks `writes_down`) → `math_engine_dsl::run` (`dsl/src/lib.rs:206`).
   - Fast path `lib.rs:209` → `Rational::eval_proved` (`rational.rs:238`) → **Tier 0** `school::arith::eval_fractions` (`school/arith.rs:190`) on base-2³² `Ratio` → `from_ratio_checked` (`rational.rs:224`) → `Value::Rational(7/5)` formatted via `ShowAs::Mixed` → `"1 2/5"`. Trap evaluates via same fast path → `7/10 ≠ 1 2/5`.
   - `math_engine.mjs:27` loads ALL 8,880L of `web/core.js` just for `dslReportToResults` (`core.js:8753`) → `check_answers.mjs:153` runs `drawnChecks` → `pages.js`/`figures.js`/`view.js` render Tier 1 HTML (zero engine/WASM embedded).
2. **Linear lesson (`tests/fixtures/ma7_linear.toml:14-18`, `math = { operation = "isolate", statement = "3x+2=5" }`):**
   - `pack_file.py:2178` → `_prepare_lessons` (`1190-1212`) spawns **Node #1** (`node src/math_engine.mjs lesson-pack`, `1200`) → `math_engine.mjs:109` → `wasm.checkPackJson` → `verify.rs:1251` (`Statement::Isolate`) → `schema/linear.rs:521`.
   - `core/linear.rs:665` (`derive_with_reader`) → **Tier 0** `school::assignment::solve_fractions` (`school/assignment.rs:80` → `canonical::parse` + `Sign::eliminate`) → `Work::teach` (`school/lesson.rs:222`) → `replay_rows` (`core/linear.rs:605` → `school::replay::Line::checks`, `school/replay.rs:68`).
   - `schema/linear.rs:560` independently cross-checks against DSL `isolate("3x+2=5")`, emits localized EN/ES `text`/`hints`/`solution`/`work`/`answer`/`response`, merges back into `pack_file.py:1211`. Then `build_page.py:93` spawns **Node #2** (`check_answers.mjs --page`) which re-runs `checkPackJson` on the merged pack before rendering HTML.

### Should Rust Own Orchestration? — **NO (High Cost, Wrong Target)**
- Porting `src/` Python (`pack_file.py` 2,680L + `pack_figures/` 3,212L with 70 figure validators + `lesson_plan.py` 1,086L + `lookup.py` 851L + `build_page.py` 431L + `build_map.py` 304L + `privacy_scan.py` 84L = ~8.9KL of **zero-dependency** Python ≥3.11 stdlib) into Rust would either:
  1. Require shipping OS/arch native binaries (macOS arm64/x64, Linux x64/arm64, Windows x64) inside `plugins/teacher-kit/`, breaking the current zero-install cross-platform skill bundle; or
  2. Compile authoring + `toml` into `math_engine.wasm` (already 3.75 MB), while STILL requiring Node for `web/figures.js`/`pages.js`/`view.js` SVG/HTML rendering and adding WASI filesystem plumbing for local images, TOML, and standards JSON.
- **Verdict:** Keep **stdlib Python authoring/assembly + Rust/WASM math/validation/grading + JS SVG/HTML rendering**. Keep `math_engine.wasm` JSON-only (`toml` stays dev-dependency). Put engineering effort into **deleting the 5.5KL duplicate JS CAS in `web/core.js`** instead.

---

## 3. DSL Expressiveness Audit & Verified-Steps Recommendation

### Why Current Prose/DSL Checks Cannot Verify Solution Steps
1. **Unrelated true equations (`2 + 5 = 7`) pass:** `typed_wrong` (`dsl/src/steps.rs:512-565`) evaluates each equation in isolation (`eval_side` with empty context, `steps.rs:346-386`); `2 + 5 = 7` is true, so zero errors/doubts. Worse, `open_doubts` (`words.rs:2257`) treats `typed_holding` equations as vouching for their numbers.
2. **Faked/unused `keep("num", 8)` with correct `7/5` passes:** `keep` (`eval.rs:864-929`) has no dataflow binding to the returned value; `writes_down` (`restate.rs:154-184`) passes whenever the final expression is `Status::Worked` (`given.a + given.b`); `place_notes` (`words.rs:2141`) only checks key existence; `verify.rs:2958` only cross-checks `keep` when `cross_check` uses the identical key name.
3. **Canonical normalization erases written teaching steps (`2/6 + 1/6 → 3/6 → 1/2`):** `Rational::new` (`rational.rs:44`) reduces immediately (`3/6 → 1/2`); `typed_wrong` compares via `values_equal` (`steps.rs:536`), so `3/5 + 4/5 = 14/10` passes; `proof.rs` collapses numbers into reduced `Rational` (`proof.rs:193`); `Value::Written` preserves unreduced `top`/`bottom` (`writing.rs:15-21`), but `values_equal` refuses it (`eval.rs:2806`).
4. **Missing/null `steps` or `solution` bypasses checks:** `core/linear.rs:715-719` and `schema/linear.rs:553-558` silently call `t.propose()` when `math.steps` is `None`/omitted (`docs/plans/verified-steps-plan.md:23`); `verify.rs:885,904,929,945` skip `solution` validation when `prob.solution` is `None` or on `young`/`drill` in direct JSON.

### Comparison: Extending DSL+AST vs Reusing TOML `math.steps` + Rust Replay

| Dimension | Option A: Extend DSL + AST (`ast.rs` / `eval.rs`) | Option B (RECOMMENDED): Existing TOML `math` + Typed `math.steps` + Rust `school/` Replay |
| --- | --- | --- |
| **LLM contract** | Model writes executable code; caller must police AST/dataflow against dead `let`/`keep` and tautologies | **Caller freezes task + requested form; model emits ONLY closed JSON array (`#[serde(deny_unknown_fields)]`) — zero code, answer, or prose** |
| **Unrelated `2+5=7` / `keep("num", 8)`** | Needs a new static use-def + rewrite checker inside `math-engine-dsl` | **Excluded by construction:** closed rule enum only transitions current typed state; rendered math comes solely from validated records |
| **Written form (`2/6+1/6 → 3/6 → 1/2`)** | Awkward: `Rational` reduces eagerly; `Value::Written` has no `==` | **Native:** step records carry exact written integers `(num, den, whole)` checked beside unreduced `school::fraction::Ratio` |
| **Legitimate alternative routes** | Fragile under `same_working` / `cross_check` | **Built in:** local transition replay (`school/replay.rs` pattern) accepts any valid rule sequence reaching the terminal state + form |
| **Missing / `null` steps credit** | Requires dual AST + schema guards | **One strict proposal-mode gate** refusing missing/`null`/`[]` `steps` before auto-solve (`t.propose()`) can run |
| **Lean proof boundary** | Expands unproved `math-engine-dsl` surface (`23.8KL` outside Lean) | **Minimal, inside Tier 0 `school/`:** reuses proved `fraction::check_sum`, `order::check_equiv`, `numeration::check_mixed_number`, `divisibility::check_gcd` |
| **Prose / modeling separation** | Blurred (`solution` prose + `{kept.*}` slots) | **Hard wall:** Rust renders all verified math & rule lines; any extra teacher/model prose is excluded from verified output or explicitly tagged unverified for human review |

### Recommended Single Authoring Workflow (**ALL NEW SYNTAX EXPLICITLY MARKED `PROPOSED`**)

1. **Existing linear path (strict proposal gate — closes `docs/plans/verified-steps-plan.md:23`):**
   - Keep `operation = "isolate"` (`statement.rs:8`) and `math.steps` (`linear.rs:68-74`).
   - Add an explicit boolean (`PROPOSED`: `require_steps = true` or a dedicated `verify_steps` entry point / schema check) so proposal verification **hard-fails** on missing, `null`, non-array, or empty `steps` and never falls back to `t.propose()`.
2. **New verified-step family (`PROPOSED` — NOT current syntax):**
   - Caller fixes immutable task in TOML/JSON (`statement.rs` enum variant, `#[serde(deny_unknown_fields)]`):
     ```toml
     # PROPOSED SYNTAX (not yet implemented)
     [problem.math]
     operation = "add_like_fractions"
     left = "2/6"       # written (num, den), den > 0, num >= 0
     right = "1/6"      # must match left.den; unlike/zero den refused before steps
     form = "reduced"   # PROPOSED enum: "unreduced" | "reduced" | "mixed" | "whole"
     # steps populated ONLY after Rust validates the model's proposal JSON
     ```
   - Model proposes **only** a JSON array (`PROPOSED`, `#[serde(deny_unknown_fields)]`):
     ```json
     [
       { "rule": "add_like_fractions", "result": { "num": 3, "den": 6 } },
       { "rule": "reduce", "factor": 3, "result": { "num": 1, "den": 2 } }
     ]
     ```
     *(For `3/5 + 4/5` with `form = "mixed"`, step 2 is `{ "rule": "to_mixed", "result": { "whole": 1, "num": 2, "den": 5 } }`.)*
   - **Replay semantics (`PROPOSED`):**
     - State starts as `Pair((a, d), (b, d))` (after rejecting zero/negative/mismatched `d`).
     - `add_like_fractions`: requires `Pair((a, d), (b, d))`, exact written `result.den == d` and `result.num == a + b`; renders `(a + b)/d = (a+b)/d` from validated operands; transitions to `Frac(a + b, d)`. (Rejects `7/10`, rejects undeclared `14/10`, rejects skipping `3/6 → 1/2` in one step!)
     - `reduce`: requires `Frac(n, d)`, `factor > 1`, exact divisibility `n % factor == 0 && d % factor == 0`, `result.num == n / factor`, `result.den == d / factor`, certified via `order::check_equiv`. Allows multi-step reductions (`12/24 → 6/12 → 1/2`) as legitimate alternatives!
     - `to_mixed` / `to_whole`: requires `Frac(n, d)`, `whole * d + rem == n`, `0 <= rem < d` (or `rem == 0` for `to_whole`), certified via `numeration::check_mixed_number` / `divisibility`.
     - **Terminal gate:** independently verifies `school::fraction::check_sum(left, right, final)` AND enforces `form` (`reduced` requires `gcd(n, d) == 1`; `mixed` requires `whole > 0 && 0 < rem < d` when improper; explicit rules for `0`, proper fractions, whole numbers).
     - **Prose & modeling separation:** Rust renders every mathematical line and rule label (EN/ES). Story context/modeling stays caller-owned and human-reviewed; any extra unverified prose is never mixed into verified lines.

---

## 4. Phase 0: Mandatory Prerequisite Fixes (All 4 Reproduced in Isolation)

Reproduced cleanly in an isolated temp directory from `/tmp/swarm-review.lzvyRg/{id,correct,parts,probe}.py` against current `math-engine` CLI and `math_engine.wasm`:

| # | Bug & Isolated Repro | Exact Root Cause (`file:line`) | Concrete Fix |
| --- | --- | --- | --- |
| **P0.1** | **Direct-JSON version `id` change silently drops a wrong answer:** `version = [{"id": "other", "figure": {"dice": [3, 5]}, "answer": "15"}]` returns `validate=0`, `pack.ok=True`, `wasm.ok=True` (only `dv` reported; failed `other` vanished!). Also allows `version` to mutate `check`. | `verify.rs:1165-1196` (`with_version`) merges arbitrary keys into `raw`; `verify.rs:1135-1142` (`check_pack_with`) silently skips any result whose `own` ID is not in version-A `problems`. | Allowlist `VERSION_FIELDS = ["given", "answer", "figure", "key_figure", "choices", "part"]` (shared via `pack_rules.json` with `pack_file.py:520`) in `with_version` (return `Err` on any other key, incl. `id`/`check`); in `check_pack_with`, filter only `!result.words` and assert every expected problem/part ID is present per version. |
| **P0.2** | **`given`-only version overrides reuse stale version-A filled `figure`:** `figure = [2, 4]`, `_figure_template = ["{given.a}", "{given.b}"]`, `version = [{"given": {"a": 3, "b": 5}, "answer": "6"}]` **falsely passes** `check_pack` (`sum([2,4]) == 6`); `given = {"a": 1, "b": 7}` **passes** `validate=0` instead of rejecting die face `7`! | `verify.rs:1170-1202` (`with_version`) keeps `raw["figure"]` untouched when `changes` has `"given"` without `"figure"`, leaving version A's concrete values while carrying `_figure_template`. | When `with_version` overrides `"given"` without `"figure"` and `_figure_template` is present, re-substitute `{given.*}` from `_figure_template` using the version's new `given` into `raw["figure"]` (failing on missing given keys) before validation and checking. Verify `key_figure` templates identically if present. |
| **P0.3** | **Malformed `part` overrides pass silently:** `part = "nope"`, `part = []`, extra 3rd part `{"choices": [{"dice": 7}]}`, and `part[0]` injecting `"check": "1+2"` ALL return `validate=0`, `wasm.ok=True`! | `verify.rs:1177-1186` uses `if let` (ignoring wrong type) and `.zip()` (silently ignoring empty/short/extra arrays) with zero field allowlist. | In `with_version`, when `key == "part"`, require base `part` array and override `part` array with `changed.len() == parts.len()`, every entry an object with keys ⊆ `VERSION_PART_FIELDS = ["answer", "choices"]` (shared via `pack_rules.json` with `pack_file.py:521`), returning `Err` otherwise. |
| **P0.4** | **Multilingual list-answer slot checks depend on `langs` order:** `answer = {"en": "1, 2, 3", "es": "1, 2"}` with `{answer.3}` passes `validate=0` when `langs = ["en", "es"]`, fails `validate=1` when `langs = ["es", "en"]`. | `verify.rs:316-326` (`AnswerSlots::single`) computes `min_count = 2`, then ignores it and builds `list_items` from `first_lang` (`len = 3` for `en`, `2` for `es`). | Bound allowed list slot indices by `min_count` across ALL languages (invariant to `langs` order), and validate bounded `key_figure` integer slots against every language's answer item (not just `first_lang`). |

---

## 5. Ranked Deletions & False Simplifications

### Ranked Real Deletions (Ordered by Complexity & Line Reduction)

| Rank | Deletion / Consolidation | Decisions / Hops Removed | Est. Net Lines | Risk / Proof Impact |
| --- | --- | --- | ---: | --- |
| **1** | **Retire duplicate JS CAS in `web/core.js` (`Fn` 1,277L, `Factored`/Zassenhaus 630L, `Exact` 611L, `Complex` 125L, `Rational` 205L, `Tuple`/`Region`/trig/stats 598L, `readMath` 370L)** by adding ONE 15L `check_typed_wrong` export in `math-engine-wasm` wrapping existing `math_engine_dsl::typed_wrong` (`steps.rs:512`), wiring `check_answers.mjs:378` & `stage.js:616` to it, and moving the 6 `web/test/` files off `K.{F,P,root,PI}` to WASM. | Eliminates the **entire 2nd CAS** and removes the 1-line `core.js:6320` escape point keeping 1,277L of calculus alive | **−3,500 to −4,200 L** | Low; zero Tier 0 Lean math change (fingerprinted `web/core.js` + `math_engine.wasm` trigger one `--if-stale` proof refresh) |
| **2** | **Delete duplicate `stated.rs`/`words.rs` prose-number re-implementation in `web/core.js`** (`statedIn`/`typedOnKey`/`keyTies`/`boxPlotDoubts`, `core.js:6875-7502`) after auditing which SVG-key checks stay in `drawnChecks` vs Rust `words.rs`. | Eliminates 3-way prose-number parsing split across Python/JS/Rust | **−500 to −628 L** | Medium; verify every `web/test/ties.test.mjs` & `guards.test.mjs` diagnostic before deleting |
| **3** | **Deduplicate `math-engine-grader/src/{numbers,algebra}.rs` parsing against `math-engine-core/src/{rational,text,expression,exact/read}.rs`** (share `expand_superscripts`, `split_relation`, LaTeX fraction/root normalization, exact rational parsing). | Removes parallel Rust parser maintenance between engine & grader crates | **−350 to −600 L** | Low–Medium; re-verify `math_grader.wasm` size & 15K golden/browser grader tests |
| **4** | **Extract `dslReportToResults` (~99L, `core.js:8753`) out of `web/core.js`** (or emit formatted `expressionShape`/`division` directly in Rust) so `src/math_engine.mjs:27` stops loading `web/core.js`. Delete dead `SHOW_AS` export (`core.js:8869`) & stale `KitCore.cut` comment (`figures.js:3468`). | Breaks `math_engine.mjs → web/core.js` dependency | **−30 to −80 L** | Very low |
| **5** | **Fold `web/figures_dice.js` (45L) back into `web/figures.js`.** | Removes 1 file, 1 UMD wrapper, 1 VM load (`check_answers.mjs:182`), 1 synced copy | **−21 L** | Zero |
| **6** | **Reduce real Python `pack_file.py → pack_figures` coupling (29 symbols / 44 sites):** move figure-owned checks (`_check_things`, material/piece figure helpers) into `pack_figures` OR collapse unnecessary indirection (`__init__.py` 136L re-export facade) and share `VERSION_FIELDS`/`VERSION_PART_FIELDS` via `pack_rules.json`. | Drops real cross-module coupling from 29 symbols to ~8–10 cohesive entry points | **−100 to −250 L** | Low; keep live `--schema` byte-identical |

### Explicit False Simplifications (Do NOT Do)
- **Do NOT port `src/pack_file.py` / `pack_figures/` / `lesson_plan.py` / `build_page.py` to Rust** (breaks zero-install plugin or forces WASI+Node bloat).
- **Do NOT delete `pack_file.py` structural checks** (needed for zero-Rust/zero-Node authoring & `--schema`) or `validate_pack_schema` in Rust (needed for standalone CLI/WASM direct-JSON safety).
- **Do NOT move `web/core.js`'s 1,658L figure layout compilers (`plot`, `geometry`, `diagram`, `tiles`, `gantt`) or 996L display/locale helpers into Rust** (pure build-time SVG geometry/formatting; moving bloats `math_engine.wasm`).
- **Do NOT remove `CHECK_NAMES`/`DSL_*` in `pack_file.py:63-120`** (bidirectional contract with `builtins.rs` & `--schema`).
- **Do NOT merge `build_page.py` & `check_answers.mjs` `play_rules.json` scanners via subprocess** (100L each; a subprocess bridge is worse).
- **Do NOT collapse `math_grader.wasm` into `math_engine.wasm`** (preserves Tier 1/Tier 2 boundary and keeps `--on-screen` payload minimal).

---

## 6. Phased Migration, First Small Pilot, Negative Controls & Stop Criteria

### Phase 0 — Prerequisite Direct-JSON Correctness Fixes (Before Any New Features)
- Fix P0.1 (version field allowlist + never drop failed version results), P0.2 (`given`-only template re-fill), P0.3 (strict `part` override length/type/field validation), and P0.4 (`langs`-order-independent `min_count` + per-lang `key_figure` checks).
- Share `version_fields` and `version_part_fields` in `src/pack_rules.json`.
- Add isolated fail-first regression controls in `tests/test_consolidation_contracts.py` reproducing all 4 `/tmp/swarm-review.lzvyRg/` failures across Python, native CLI `validate`/`pack`, and WASM `checkPackJson`.

### Phase 1 — First Small Pilot: Strict Verified-Steps (`isolate` Gate + `add_like_fractions`)
- **Scope (narrow & self-contained):**
  1. Enforce strict proposal mode on existing `operation = "isolate"` (missing/`null`/`[]` `steps` rejected; never falls back to `t.propose()` when checking a proposal).
  2. Implement `PROPOSED` `operation = "add_like_fractions"` (common positive denominator, nonnegative numerators, `form` in `unreduced | reduced | mixed | whole`, closed rules `add_like_fractions`, `reduce`, `to_mixed`, `to_whole`) in `math-engine-core/src/school/` (reusing proved `fraction::check_sum`, `order::check_equiv`, `numeration::check_mixed_number`, `divisibility`) + `math-engine-schema` adapter (`statement.rs`, `verify.rs`) + `pack_file.py` `_prepare_lessons`.
  3. Zero changes to `math-engine-dsl` AST/eval; zero mirrored fraction-step logic in Python or JS.
- **Required Negative Controls (shared table run through native Rust, shipped WASM, real worksheet build, and installed plugin copy):**
  - `3/5 + 4/5 → 7/5 → 1 2/5` (accept, renders EN & ES from validated operands).
  - `2/6 + 1/6 → 3/6 → 1/2` (accept; preserves intermediate sixths) and `12/24 → 6/12 → 1/2` (accept legitimate multi-step reduction).
  - `3/5 + 4/5 → 7/10 → 1 2/5` (reject step 1 despite right ending).
  - `3/5 + 4/5 → 14/10` under `add_like_fractions` (reject undeclared rescaling despite equal value).
  - `2/6 + 1/6 → 1/2` skipping `3/6` (reject step 1).
  - Unrelated `2 + 5 = 7` or faked `keep("num", 8)` or unknown field/rule (rejected by closed typed schema `deny_unknown_fields`).
  - Missing, `null`, or `[]` `steps` on BOTH `isolate` proposal mode and `add_like_fractions` (rejected; zero credit).
  - Zero denominator, unlike denominators, negative numerator, wrong remainder (`7/5 → 1 3/5`), wrong requested form (`7/5` for `form = "mixed"`, `3/6` for `form = "reduced"`), swapped problem/answer (each rejected independently).
  - Extra unverified prose contradicting checked line (excluded from verified output or explicitly flagged unverified).

### Phase 2 — Major Net Deletion: Retire Duplicate JS CAS in `web/core.js` & Fold `figures_dice.js`
- Add thin `check_typed_wrong` export in `math-engine-wasm` wrapping existing `math_engine_dsl::typed_wrong`; switch `check_answers.mjs:378` & `stage.js:616` to it.
- Delete `Fn` (1,277L), `Factored`/Zassenhaus (630L), `Exact` (611L), `Complex` (125L), `Rational` (205L), dead `Tuple`/`Region`/trig/stats (`~598L`), and `SHOW_AS` export from `web/core.js`; extract `dslReportToResults` for `math_engine.mjs`; fold `web/figures_dice.js` back into `web/figures.js`; migrate the 6 `web/test/` files using `K.{F,P,root,PI}` to WASM.
- Audit and delete duplicate `statedIn`/`typedOnKey` (`core.js:6875-7502`) where Rust `words.rs`/`stated.rs` already owns the check.
- **Target:** **−4,000+ net production lines** in `web/` with 0 deleted test assertions (`1,097/1,097` Node tests preserved).

### Phase 3 — Internal Deduplication (Rust Grader + Python Figure Coupling)
- Share written-number/math normalization helpers from `math-engine-core` into `math-engine-grader` (without pulling `dsl`/`schema` into `math_grader.wasm`; measure `math_grader.wasm` payload before/after).
- Reduce real `pack_file.py → pack_figures` symbol dependencies from 29 to ≤10 cohesive entry points without breaking `--schema` or any public API; update stale `tools/standard_audit/rust_proof/README.md` (`145 → 152` claims).

### Phase 4 — Demand-Driven Expansion (Only After Phases 0–2 Pass)
- Add unlike denominators, proportional reasoning, or formula-with-units step families **one rule at a time**, only when two distinct contexts demand it and an incorrect-route/correct-answer negative control is written first.

### Validation & Stop Criteria (Every Phase)
- **Validation per phase:** Rebuild CLI (`CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli`) and WASM (`CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py`), `uv run python tools/sync_skills.py --check`, live `--schema` parity, source==bundled parity across all 17 packs + 2 plans + map + 14 `--on-screen` variants (Tier 1 engine-free, Tier 2 grader-only), SymPy oracle checks where applicable, fresh Lean proof via `reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json --if-stale` whenever fingerprinted inputs change, then sequential `CARGO_INCREMENTAL=0 uv run python tools/check.py` and `--release --answer-box`, plus `git diff --check`.
- **Hard Stop Criteria (halt and reassess before continuing):**
  1. Any phase introduces a **net increase in duplicate decisions** or adds a new parallel evaluator/bridge.
  2. `math_grader.wasm` grows by >5% or Tier 1 pages leak any WASM/`core.js`/grader bytes.
  3. Any negative control (correct final answer with wrong intermediate step, missing/null steps, or version bypass) passes.
  4. Lean proof checks, any of the 48 mutation controls, or SymPy differential checks fail or require weakening an assertion.
  5. Phase 2 fails to achieve **≥3,000 net deleted lines** in `web/core.js` (indicates hidden coupling requiring redesign before further cleanup).

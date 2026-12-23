# Code reduction and migration review

Local working note, 2026-12-17. This records where the repository is large, what is general, what should move to Rust, and what should stay in JS or Python. It is not yet a committed guide.

The premise: the Rust math engine is the authority for checking and working out math. JS should draw and run the browser page. Python should build artifacts and templates. Everything that is a second math implementation, a second schema authority, or a second copy of the check rules is a candidate for deletion or migration.

## Snapshot

| Area | Size | Notes |
|---|---:|---|
| `web/core.js` | 19,392 lines | Four jobs in one fingerprinted file: JS checker, build-time math formatting/drawing support, typed grader (Tier 2), lesson/story text readers |
| `web/figures.js` | 5,233 lines, 175 functions | Build-time SVG/HTML drawing |
| `src/pack_file.py` | 5,514 lines | Pack TOML loader and structural/figure validation |
| `rust/crates/math-engine-core` | ~33,500 lines with tests | Proved school core and runtime values |
| `rust/crates/math-engine-dsl` | ~27,100 lines with tests | DSL parser/evaluator/helpers; ~21,600 source lines |
| `rust/crates/math-engine-schema` | ~9,600 lines with tests | Pack/plan checking; ~8,100 source lines |
| `tests/test_pack_file.py` | 5,734 lines | 2,170 of the 2,707 non-browser Python cases (80%) |
| `web/test/` | 17,340 lines, 42 files | 15 files, 6,470 lines are pure JS-checker tests |
| Plugin | 8.4 MB tracked, ~2.5 MB ZIP | WASM 3.8 MB; scripts 6.8 MB total; reference 2.1 MB |

The browser gate is already a 25-test, ~62-second smoke test; the 580-test sweep runs only with `--sweep` / `--release`. Do not cut that further.

## 1. Remove the JavaScript checker and every duplicate layer around it

This is the largest reduction and the main reason to finish Cutover A.

### Production code to remove when the 30 remaining files are ported or decided

- `web/sval.min.js` (212 KB) and its licence; `tools/get_interpreter.py` (103 lines); the `get_interpreter.py --check` step in `tools/check.py`.
- Compute Engine second opinion: `web/vendor/compute-engine-0.212.0.tgz` (1.7 MB), `web/algebra.mjs` (45 lines), `tools/get_algebra.py` (128 lines), and its `tools/check.py` step.
- JS parity and battery tools: `tools/function_parity.mjs` (185), `tools/check_trig_parity.mjs` (78), `tools/random_battery.mjs` (91), and `tools/battery/` (1,163 lines).
- `src/check_answers.mjs` (321 lines): remove the VM/sval interpreter, `bothWays`, `kit.check`, and the `checker === "dsl"` branch. Keep the Rust path, page drawing, and lesson/story dry-run.
- `tools/verify_cases.mjs` (74 lines): remove the JS attempt and dual-engine report. Keep the Rust check and, behind `KIT_ANSWER_BOX=1`, the typed grader check. `tests/verification/*.tsv` has a `js` column (932 KB of TSV data); after the cutover either drop that column/update `tools/verification_matrix.py` or keep it as historical data outside the runnable matrix.
- `tools/oracle_classroom.py` and `tools/verification_matrix.py`: stop using the JS path as the engine under test; keep the SymPy/mpmath reference oracle. This is test tooling, not proof code, but the JS columns/branches become dead weight.
- `src/pack_file.py`: remove `CHECKERS = ("js", "dsl")`, JS-code acceptance, JS-checker error wording, and `checker` documentation that says JavaScript is the default. Make `checker = "dsl"` the only accepted checker form.
- `tests/k8_oracles.py`: remove `as_js` (from line 801, ~225 lines) and `JS_LACKS`; keep the SymPy oracle. Remove the JS-twin test in `tests/test_example_contract.py` (~80 lines).
- Seven skills repeat the "Checks are JavaScript unless the file says otherwise..." paragraph. Replace it with one sentence that names `checker = "dsl"` and the `math-engine` skill.
- `docs/cutover-parity.md` becomes historical (or is removed); remove the cutover caveat from `docs/architecture-tiers.md` and `components/math-engine/README.md`.

### `web/core.js`: checker-only code

`web/core.js` section line ranges (current):

| Lines | Section | Use after cutover |
|---:|---|---|
| 13–7357 | exact fractions, roots, complex numbers, polynomials, rational expressions, notation, structured answers, angles, discrete methods | Mostly keep: formatting, plotting and Tier 2 grader use these |
| 7358–8104 | read stated answer, language number marks, show/tex, text with math and values | Keep |
| 8105–8817 | facts a problem takes as known / names / rounding places | Check which helpers are only check-time; keep drawing-facing ones |
| 8818–11435 | functions of a letter | Keep for plot/curve drawing and grading |
| 11577–12358 | answers that are a word | Keep only what grading needs |
| 12359–12881 | **proof in two columns** | **Remove:** duplicate of Rust `math-engine-schema/src/proof.rs`; only JS checker and tests call it |
| 12882–13572 | typed text and LaTeX checks, `drawnChecks`, `withDrawn` | Keep build-time text/drawing checks; check for overlap with Rust `steps.rs` |
| 13573–14354 | **run/interpreter/reproducible check runner** | **Remove:** ~782 lines |
| 14355–14911 | numbers a check uses / numbers a problem states | Rust `stated.rs`/`words.rs` already own these rules; keep only helpers `drawnChecks` needs |
| 14912–16714 | words, picture and check ties | Keep only drawing-specific checks; the rest duplicates Rust `words.rs` |
| 16715–16908 | stated vs worked answer equality | Keep for Tier 2 grader and `dslReportToResults` |
| 16909–18637 | more than one answer, gradeTyped, factual answer grading | Keep Tier 2 grader (frozen); `dslReportToResults` can shrink |
| 18638–19392 | **checkProblem / checkPack / checkSaid / checkWhole / checkAsked** | **Remove:** ~755 lines |

Unambiguously checker-only blocks account for **about 2,100 lines** before pruning helper functions: proof checker (523), check runner (782), problem/pack checking block (755), and `namesFor`/`CHECK_NAMES` (66). Three more blocks are almost entirely checker-only:

- `CheckMath` / `steadyMath` (lines 5019–5400, ~382 lines): the device-independent JS math used only as `Math` in `namesFor` and by `everywhere.test.mjs`. Delete it with the checker.
- `answers that are a word` (lines 11577–12358, ~782 lines): `Shape`, `alwaysFact`, `study`, `sampling`, `inference`, `follows`, `claimFact`, `divides`, `Pattern`, `image` and their helpers are only for JS checks; Rust has `shapes.rs`, `claims.rs`, `models.rs`, `spatial.rs` and the DSL. Only `shapeLines` and `patternMarks` (last ~25 lines) are used by `figures.js`; keep or move those.
- `building`, `folds`, `nearest`, `voronoi` (around lines 8228–8328, ~100 lines) are exported for `namesFor` and tests only. Rust `math-engine-dsl/src/spatial.rs` already implements the same models.

That brings the definite checker-only total to roughly 3,300 lines, before pruning helper functions in lines 14355–16714. Moving the remaining non-drawing word/tie rules into Rust could remove another 1,000–2,000 lines while keeping only JS typesetting and figure-render validation.

`dslReportToResults` (lines 18203–18321) is a 119-line Rust-report-to-JS-result converter. It can shrink if Rust emits the final page fields or if pages consume the Rust report directly.

### Tests to remove or rewrite

Fifteen Node test files test only the JS checker APIs (`checkPack`, `checkProblem`, `runIn`, `bothWays`, `interpreter`, `sval`): **6,470 lines**.

- `answers` 2,103
- `core` 919
- `functions` 719
- `algebra` 401
- `ties` 396
- `guards` 380
- `several` 348
- `everywhere` 346
- `math_engine_guide` 176
- `latex_numbers` 163
- `step_arithmetic` 152
- `dsl_parity` 125
- `proof_reasons` 108
- `trap_writing` 73
- `statements` 61

Some are deletion-only; others keep a small Rust-only or guide-only part. Mixed files (`pages`, `equivalence`, `exact_parity`, `linear_*`, `student_answers`, `typed`, `elementary-grading`) keep only page drawing, Tier 2 grading, and tests of surviving utilities.

In `tests/test_pack_file.py`, the command-line checker section is lines ~2469–3449 (980 lines) and several fixture tests pin old JS behavior. Many can collapse to one Rust path.

## 2. Migration map: what should move to Rust

| Logic today | Where | Recommendation |
|---|---|---|
| Pack answer checks and traps | JS checker in `core.js` | Move finished; remove JS |
| Proof checking | JS `proofCheck` (523 lines) duplicated with Rust `proof.rs` | Delete JS; Rust already runs via `check_pack_json` and `verify_proof` |
| Pack/plan word, number and doubt rules | JS `core.js` lines 14355–16714 duplicated with Rust `stated.rs` + `words.rs` | Keep JS only for LaTeX/typesetting and figure-render checks; move the rest to Rust |
| Lesson/story text checks (`typedWrong` / `texWrong`) | JS `core.js` ~690 lines; Rust `steps.rs` + `restate.rs` (1,609 lines) cover much of the same ground | Candidate: expose one Rust WASM text-check/report function and call it from `check_answers.mjs`; keep only LaTeX validity in JS if Rust cannot cover it |
| `math = { operation = "evaluate" / "solve" }` validation and rendering | Python `pack_file._check_math` (lines 4186–4252) duplicates Rust `statement.rs` (same node limit, depth, operators, powers, Rational rules) | Move the rendered LaTeX into Rust output or remove the legacy shorthand if only two fixtures use it |
| Plan quick-check and plan schema | Python `lesson_plan.check()` (~200 lines) vs Rust `Plan` types and `check_plan_toml` (which currently checks only the quick check) | Candidate: make Rust `check_plan_toml` the structural authority too; Python keeps templates/HTML |
| Answer/display formatting (`show`, `tex`, number forms, `readNumber`, `readItems`) | JS `core.js` | Longer-term candidate: Rust emits formatted text/LaTeX fields in its report; JS pages render those strings. Keep JS fallback only where Tier 2 grading needs it |
| `segments`, `plainMath`, `labelMath`, fill-text helpers | JS `core.js` duplicates Rust `steps::segments` / `plain_math` and `words::fill` | Expose through Rust output or WASM; remove JS duplicates once pages consume precomputed strings |
| Figure schema validation | Python `pack_file.py` (~3,300 lines of `_check_*`) vs Rust `types.rs`/`validate_pack_schema` (partial) | Major long-term migration; first table-drive Python validators, then move schema checks to Rust WASM if worth the interface work |
| Lookup/graph data queries | Python `lookup.py`, `build_map.py` | Stay Python: data loading and HTML map generation; no math trust boundary |
| PII scanner, env check | Python `privacy_scan.py`, `env_check.py` | Stay Python: tiny, no math |
| HTML/PDF page builders | Python `build_page.py`, `lesson_plan.py`, `build_map.py`, `tools/render_*` | Stay Python: presentation/orchestration |
| SVG/HTML drawing, DOM, animation, typesetting | JS `figures.js`, `pages.js`, `view.js`, `lesson.js`, `stage.js`, `typeset.js` | Stay JS: browser drawing and players (pixel/camera arithmetic is drawing by owner decision) |
| Typed-answer grader | JS `core.js` `gradeTyped` / `structuredFits` | Stay frozen for now (Tier 2, answer box off by default). Moving the grader to Rust is Tier 3 and waits for an owner decision |

### Explicit non-goals

- Do not move HTML templates, CSS, DOM, SVG drawing, Manim or LaTeX typesetting to Rust.
- Do not move Python's TOML parsing or friendly validation messages wholesale before Rust has equivalent messages and normalized page output.
- Do not rewrite `school/` proof files for style; those are proof-fingerprinted and require a full release proof.
- Do not make deterministic check helpers call an LLM. Open explanations/drawings remain `open = true` rubric work for a teacher or LLM reader.

## 3. Rust DSL: make additions general and small

The current WIP has already replaced several fixture-shaped workarounds:

- `garden-graphs` uses `map` over bars and circle-graph parts.
- `roots_pack` uses `sort`.
- `several_pack` uses `map(..., f.bottom)` plus `positionOfLargest`.
- `lists.rs` has `map`, `filter`, `slice`, `positionOf`, `positionOfLargest/Smallest`, `sort`, `contains`, `endsWith`, `lastWord`, `join`, `split`.

Still to do:

- **Centralize builtin registration.** Adding a helper currently touches `analyze.rs` arity, the giant match in `eval.rs`, `lists.rs`/`classroom.rs` arity and apply, plus sometimes `pack_file.CHECK_NAMES`, `core.js` names, docs and tests. Use one per-module registry (arity + dispatch + doc name) so a helper is one local addition. Move the `contains` special case into the same path.
- **Share error/limit helpers.** `fn bad(...)` is repeated in 10 DSL modules; `check_bits` has four near-identical implementations; `parse_rational_str`, `cmp_utf16`, `require_arity`, `integer`, `has_var` are each duplicated in multiple modules. Add a small `util`/`error` module.
- **One ordering implementation.** `min`/`max`, `greatest`/`least`, `positionOfLargest/Smallest` and `sort` all own comparison and tie logic. Route them through one `pick_extreme` / `order_of` helper.
- **Prune speculative helpers.** `startsWith` currently has test coverage but no content use; `split` has little/no sample use. Keep helpers with real, general demand; every helper adds Rust code, tests, guide text, and API surface.
- **Finish remaining WIP workarounds.** `samples/volume-unit-cubes/pack.toml` lines 150–163 still unroll `shortest[0..1]` / `longest[0..3]` select chains; use `map`/`filter`/`sort` or a general product helper. `verify.rs`'s `stated_unit` still uses a narrow `split_once(' ')`; reuse the answer/unit parser. `worked_in_each` scans code tokens for the literal identifier `language`; replace it with a direct rule (for example run a per-language answer once per language whenever the answer or its givens differ).
- **Keep additions genuinely general.** No fixture names, problem ids, or sample-only constants in Rust. Each helper gets a general unit test and at least one real content use.

The three largest Rust refactoring targets outside the proof boundary:

1. `math-engine-schema/src/words.rs` (2,258 lines) and `stated.rs` (952 lines): one collected problem context plus shared text/number/figure extraction instead of repeated passes. Likely 20–30% reduction.
2. `math-engine-schema/src/verify.rs` (2,080 lines): factor repeated answer/given/trap/choice preparation into shared structs/helpers.
3. `math-engine-dsl` numeric modules: share guard/rounding/bits helpers; keep `limits.rs`, `critical.rs`, `integration.rs`, `quadrature.rs` algorithms separate unless a concrete duplicate is found. (No exact cross-file duplicate blocks were found; the duplication is small helper boilerplate.)

## 4. Python cleanup

- **`src/pack_file.py` is the largest Python file.** Around 3,300 lines validate figure payloads and themes. Several validators repeat the same shape: unknown-key check, language-label check, number/unit checks, nested figure checks. Start with shared helpers and table-driven field/constraint tables; do not change error text contracts while consolidating.
- **Remove duplicate Python helpers:** `_json_safe` (`build_page.py`, `lesson_plan.py`), `_code_safe` (`build_page.py`, `lesson_plan.py`), `is_kindergarten` / `is_pre_k` (`pack_file.py`, `lesson_plan.py`), `_strings` (`pack_file.py`, `lesson_plan.py`), `_rank` / `links` (`lookup.py`, `build_map.py`). Extract one small helper module; the plugin already ships one shared `scripts/` folder.
- **Remove `_check_math` duplication** by having Rust return the rendered math or retiring the two legacy fixture uses (`tests/fixtures/domain_pack.toml`).
- **Plan validation:** keep HTML/templates in Python; if moving plan schema validation to Rust, first cover all `PLAN_FIELDS`, step/mistake/visual/subskill fields and tests so error parity is maintained.
- **Shared schema constants:** Python duplicates `SHOW_AS`, `LEVELS`, `THEMES`, `THEME_SETTINGS`, `PICTURES`, `GEOMETRY_STEPS`, `SOLIDS`, `SCENE_PARTS`, `THINGS`, `COLOURS`, `SIZES`, `PAINTS`, `WAYS`, `COINS`, `MONEY`, `MARKS`, `FORMS` with JS/figures/themes. When the JS checker goes, `WRITTEN`, `KEPT_IN`, and `CHECK_NAMES` need only one owner. A small shared JSON schema/manifest read by Python and JS removes the repeated lists and the `test_python_and_the_page_agree...` tests.
- **Python tests:** `tests/test_pack_file.py` has 2,170 of 2,707 cases and 109 parametrizations. Collapse duplicate fixture matrices to representative valid/invalid cases per rule family; keep the contract-critical error messages and every proof/evidence check. Target 600–900 cases.

## 5. JS outside `core.js`

- `web/figures.js` is 5,233 lines with 175 functions. Chart/axes/scales and solids share recurring scaffolding; refactor only with screenshot/browser-sweep coverage, after the engine cutover. Do not risk the drawing layer for a line-count win first.
- `web/pages.js` and `web/view.js` contain user-facing words in English/Spanish; `view.js` adds live labels, `pages.js` adds sheet words. Some duplication can be centralized in one locale object if it stays small.
- `web/onScreen` / `web/onscreen_draw.js` remain Tier 2, untouched.
- `web/typeset.js`, `app.js`, `lesson.js`, `stage.js` are presentation/runtime; keep.

## 6. Tests and release hygiene

- Keep the browser smoke gate (25 tests / ~62 s); the sweep (580 tests) stays release-only.
- Remove or rewrite the 15 pure JS-checker Node tests (6,470 lines) and the JS-twin portions of Python tests.
- Keep the Rust tests (6,941 lines across DSL/schema tests; fast) and the SymPy oracle.
- Combine any fingerprinted Rust/`web/core.js`/WASM edits into one batch and run `python3 tools/check.py --release` for the proof restamp. Do not run a release proof for each small cleanup.
- Plugin size: after removing sval and shrinking `core.js`, the remaining bulk is WASM (3.8 MB), `core.js`, `pack_file.py`, `figures.js` and 2.1 MB of reference data. Compact JSON in `reference/` could save ~250–300 KB unzipped, but most of that compresses away in the ZIP. `wasm-opt` is not currently in `build_wasm.py`; the Rust release profile is already size-optimized.

## 7. Suggested order

1. Finish Cutover A: port/decide remaining JS files, delete JS checker/sval/Compute Engine/parity tools, shrink `check_answers.mjs`/`verify_cases.mjs`/`pack_file.py`, rewrite Node tests, update skills/docs. One full release proof.
2. Clean the DSL additions made during the port: builtin registry, shared error/limit helpers, reuse `order_of`, prune speculative helpers, finish unrolled fixture workarounds.
3. Consolidate Rust schema word/doubt logic (`words.rs`/`verify.rs`/`stated.rs`).
4. Migrate Python schema/plan validation where Rust can be the single authority (after Python table-driven cleanup); remove `_check_math` duplicated rendering.
5. Test diet: shrink `test_pack_file.py`; keep browser smoke and Rust tests.
6. Shared schema constants JSON, compact reference data, final ZIP/install check.

## 8. Additional migration candidates found in the second pass

These are concrete JS/Python duplicates that can move to Rust (or, for JS-source checks, to Node) after Cutover A.

### Move JS source checks out of Python into Node

`src/build_page.py` checks `lesson.js`/`story.js` with regexes and a hand-written JavaScript string/comment scanner (`_code_only`, `_strip_js_comments`, `check_lesson_source`, `check_story_source`, story/camera regexes). `src/check_answers.mjs` separately duplicates the lesson/story/checked header regexes (`LESSON_HEAD`, `STORY_HEAD`, `CHECKED_HEAD`) and sandbox wrapping. Python is the wrong parser for JavaScript. Consolidate these in Node, where the source is already parsed/executed, and let Python call one Node command or consume its result. This removes Python lexer code and avoids regex drift; it is not Rust migration, but it reduces Python and makes the JS checks stronger.

### `math = { operation = "evaluate" / "solve" }`

`src/pack_file.py::_check_math` (lines 4186–4252) enforces the same MathJSON subset as `rust/crates/math-engine-schema/src/statement.rs`: operators, 96-node budget, depth 16, powers 1..8, `Rational` integer operands, non-zero denominators, solve domain/variable/requires. Rust already computes the value (`Statement::result`); Python separately renders LaTeX and replaces `{math}` in text. Only two fixture rows (`tests/fixtures/domain_pack.toml`) and the format guide use this legacy shorthand. Either expose Rust's rendered statement text (one source of truth) or retire the shorthand and delete both halves. Prefer retiring it unless a real pack needs it; ordinary DSL checks supersede it.

### Answer/trap/response structural validation

`pack_file.py` validates answers, traps, choices, responses, units and letters (`_check_answered`, `_check_traps`, `_check_response`, `_check_letters`, `_check_answer_places`, `_check_unit`). Rust `types.rs`/`verify.rs` checks much of the same semantic space (answer reading, response matching, not-lowest terms, conflicting marks, traps). Python still owns friendly messages and pack normalization, so this is not a direct delete. The clean split is: Rust owns a full `Pack`/`Plan` schema validation and semantic answer checks; Python owns TOML loading, pretty messages, and page-build normalization. Move one rule family at a time when adding a Rust schema test, starting with the small independent ones (`letters`, `response` shape, allowed answer types) rather than the figure validators.

Already duplicated at the pack-rule level today: Rust `validate_pack_schema` (in `math-engine-schema/src/verify.rs:68–160`) enforces book-only layout fields, `answers_per_page` in {4,6,9}, duplicate problem ids, generated-lesson requirements, challenge `cross_check`, exactly three hints, and the final-solution `{}`/`{answer.N}` rule. Python `pack_file.py` enforces the same rules with friendlier errors. These two must not drift: pick one authority (ideally Rust) and let Python format/translate the result, or remove the Rust duplicate if Python stays authoritative. Also remove `CheckerKind::Js` from Rust `types.rs` (and `CheckerKind` if `dsl` becomes the only form) after the cutover; it is the last trace of the JS checker in the schema.

### Language word tables

`src/pack_file.py` owns the list of sheet words in each language (`WORDS`, `WORDS_OPEN`, `WORDS_EXPLAIN`, `WORDS_VARIES`, `WORDS_ABOUT`, `WORDS_KINDERGARTEN`, `WORDS_PRE_K`, `WORDS_YOUNG`, `WORDS_BOOK`, `WORDS_STANDARD`, `WORDS_PRACTICES`, `WORDS_DRILL`, `WORDS_ACTIVITY`, `WORDS_MATERIAL`, `WORDS_PROOF`) and `web/pages.js` independently owns the English/Spanish values and subsets (`FOR_OPEN`, `FOR_VARIES`, `FOR_ABOUT`, etc.). Keep the word keys in one shared JSON/JS table if this area is touched; Python validates presence, JS supplies default values. This is the same class of duplicated schema constant as `PICTURES`/`THINGS` and can share the same manifest.

### JS text/formatting helpers that duplicate Rust `steps.rs`/`words.rs`/`value.rs`

Concrete duplicate pairs already in the tree:

- JS `CheckMath` (382 lines) duplicates deterministic math already in Rust; delete with the JS checker.
- JS `building` / `folds` / `nearest` / `voronoi` duplicate Rust `spatial.rs`; JS word-answer `Shape` / `always` / `study` / `sampling` / `inference` / `follows` / `divides` / `Pattern` / `image` duplicate Rust `shapes.rs`, `claims.rs`, `models.rs`, `spatial.rs`; delete after the checker goes.
- For drawing, `figures.js` calls `Core.diagram`, `Core.gantt`, `Core.tiles`, `Core.geometry`, `Core.plot`, `Core.cut`. Rust already has `discrete.rs` (`Network`, `Schedule`), `election.rs`, `allocation.rs`, `spatial.rs`, `shapes.rs` and `facts.rs` for several of these models. These are valid future candidates for a single Rust model source feeding a page payload, but the JS renderers need drawing data in their own shape; do not remove the JS renderers.

- JS `segments` / `plainMath` / `labelMath` in `web/core.js` vs Rust `math-engine-dsl/src/steps.rs` (`segments`, `plain_math`).
- JS `typedWrong` / `texWrong` / `texNotes` vs Rust `steps.rs` (`typed_wrong`, `typed_holding`) and `restate.rs`; Rust is already used by `words.rs`, while JS is still used for lesson/story dry runs.
- JS `fill` / `fillFigure` / context words vs Rust `schema/src/words.rs::fill` and `texts_of`.
- JS `readNumber` / `parseAnswer` / `show` / `tex` / `formOf` vs Rust `Rational::parse_written`, `Value::format_as`, `Value::format_latex`.

Do not try to delete these immediately: pages and the Tier 2 grader depend on JS value objects. The path that removes the duplicate is to make Rust emit pre-formatted strings and fill data in the check/page payload (`formatted`, `latex`, number style, kept values), and have `pages.js`/`view.js` consume those. Keep JS value parsing only for Tier 2 grading until the grader decision changes. The first safe slice is proof checking (already duplicate) and the word/doubt rules; the formatting slice comes after pages stop recomputing `show`/`tex`.

### Plan and figure validation

- `src/lesson_plan.py::check` has its own `PLAN_FIELDS`, `STEP_FIELDS`, `QUICK_FIELDS`, method/who/layout validation and language/title checks. Rust `math-engine-schema` already has a `Plan` struct and `check_plan_toml`, but currently Rust only checks the quick check. Either extend Rust's plan schema to the whole file and let Python keep rendering/HTML, or leave it in Python and avoid adding more Rust plan types. Decide once; today both partly describe a plan.
- `src/pack_file.py` uses Python `Fraction`/`math` for figure geometry constraints (scale steps, solid dimensions, box-plot fences, angles, lattice dimensions). Those are schema validation, not answer checking. Moving them to Rust only pays off as part of one schema authority; otherwise table-driven Python validators are the cheaper reduction.

### Keep in JS/Python

- `web/figures.js`, `pages.js`, `view.js`, `lesson.js`, `stage.js`, `typeset.js`, `plan.js`, `map.js`, `onscreen*.js`: DOM/SVG/Manim/CSS/LaTeX and pixel/camera arithmetic. These are drawing and presentation, not the math engine.
- `src/lookup.py`, `build_map.py`, `privacy_scan.py`, `env_check.py`, PDF/render tools, and audit/test scripts: orchestration, data lookup, or test tooling with no math trust boundary.
- `oracle_sympy.py`: independent test oracle (kept by owner decision).

## 9. Open owner decisions

- Whether the legacy `math = { operation = "evaluate" / "solve" }` shorthand still needs to exist. If not, Python `_check_math` and its Rust duplicate can go.
- Whether a full move of lesson/story text checking and answer formatting to Rust is worth the extra WASM surface while Tier 2 grading keeps JS math alive.
- Whether the schema validation authority should eventually be Rust-only (larger Rust code, smaller Python) or stay in Python with shared data/table-driven validators.
- Whether to keep unused general DSL helpers (`startsWith`, `split`, `positionOfSmallest`) if no content uses them after the port.

## 10. Verification log

- Counts and line ranges in this note were read from the worktree on 2026-12-17.
- Current WIP ports and `lists.rs` are uncommitted; the exact `web/core.js` removals depend on which build helpers pages still call after the JS checker goes.
- `tests/test_plugin.py` and `tests/test_repo_lints.py` (40 tests) passed; `tools/sync_skills.py --check` passed; the Claude ZIP was 2.5 MB / 86 files from `HEAD` at review time.

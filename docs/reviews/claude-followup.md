# Teacher Kit follow-up for Claude

Local working note • 19 December 2026 • keep out of Git

## Start here

Finish or reconcile the current two-batch cleanup first. Read `docs/handoff-claude.md`, the owner's current instructions and the checkout. Check `git status --short --branch`, `git log -4 --oneline` and `git worktree list`. I use Batch 1 and Batch 2 for the cleanup that started from `5ce9516`, after the two DSL batches in the older handoff. Some of the code below was uncommitted. Reproduce each finding on the current branch and skip anything already resolved. Do not overwrite other sessions' edits. This note grants no push authorization.

**Next move.** Keep Claude's framework and link fixes. Start with the validation leak in section 3. It can change whether identical input is accepted after a different pack succeeds or fails. Fix the independent issues in small changes before splitting modules. Keep citations out of the math engine and preserve on-screen grading. Leave proved school code alone.

## Recheck at 13:44 Eastern on 19 December

Claude's uncommitted edits now reject the wrong-framework worksheet and leave all nine cells of the synthetic foreign standard untested. All 2,920 matrix row links matched their catalogs. Clicking and reloading the first cell worked for all five frameworks. The map contains all 171 practices, including all 147 from Texas. The synthetic policy switch now hides cluster descriptions. Sections 1 and 2 preserve the original failures as regression cases.

| Priority | What remains | First check |
|---|---|---|
| 1 | A prior pack can change validation of an unrelated item, lesson visual or quick check. | Run the five consecutive validations in section 3, including a rejected pack. |
| 2 | Adding a second evidence directory leaves the report fingerprints insensitive to its contents. | Change only that framework's case, then only its N/A reason. Each must change its own evidence hash. |
| 3 | Python and Node disagree on a valid Unicode identifier. | Compare the three small lesson controls in section 3. |
| 4 | Texas Independent Study prompts teachers to choose a level they already chose. | Check the map footer for a course with no practices. |
| 5 | The helper inventory omits 98 plain Rust names. A deliberately false passing cell survives export validation. | Classify the names and independently rebuild cell labels from case evidence. |
| 6 | Large Python and JS files still combine several jobs. | Preserve serialized grades and extract one small drawing family at a time. |

**What passed.** The normal `python3 tools/check.py` run ended successfully during Batch 1, based on `5ce9516`. Rust passed 683 tests, Python passed 2,790 with six skipped, and Node passed 1,108. The proof record was fresh. A separate synchronized snapshot passed 150 tests with `KIT_ANSWER_BOX=1` across map, lookup, catalogs, repository lint, matrix, action audit and worksheet evidence, including the existing matrix browser test. After the map, matrix and citation fixes, I synchronized a fresh snapshot and verified its WASM against the Rust build. All 56 tests passed with the answer box enabled across `test_build_map.py`, `test_verification_matrix.py`, `test_example_contract.py` and the new Texas practice browser test. These runs overlap. They predate the integration of the second cleanup batch. No browser sweep or Lean rerun was included in this investigation.

**Reduction accounting.** At the normal check the working tree was down 12,447 lines, including 141 lines of primary source. After the new regressions and fixes, the synchronized snapshot of 409 changed files was down 12,262 lines (7,266 added, 19,528 deleted). This includes −115 in source, −5,960 in reference data, −6,046 in plugin copies, −389 in fixtures, +244 in tests and +4 in documentation. Test-only changes to the schema crate’s `lib.rs` count as tests. Reference markdown counts as documentation. The separate worker's JS edits are excluded.

**Worker comparison.** Commit `cee692c` removes a net 2,580 lines from `web/core.js`. I varied just that file against `5ce9516` in a disposable Batch 1 snapshot with the same WASM and `KIT_ANSWER_BOX=1`. All 2,110 matrix cases and 199 controls produced identical results (2,206 pass and 103 review-only). The 293 K–8 pack reports were also identical, covering 1,059 checked problems, 422 open ones and 3,364 additional typed responses. [Saved comparison](../../dist/claude-followup-2026-12-19/worker-comparison.txt) includes file hashes. This comparison cannot establish full browser, integration or release readiness.

### Reproduce from the repository root

The [defect probes](../../dist/claude-followup-2026-12-19/probe.py), [matrix recount](../../dist/claude-followup-2026-12-19/evidence.py) and [browser checks](../../dist/claude-followup-2026-12-19/browser.py) use the checkout as input. They create experimental files only in temporary folders. Python 3.11+, Node and the project's test Chrome are sufficient. The browser probe uses `tools/get_chrome.py` or `KIT_CHROME`.

```sh
python3 -B dist/claude-followup-2026-12-19/probe.py --shadow
python3 -B dist/claude-followup-2026-12-19/evidence.py --both --browser
python3 -B dist/claude-followup-2026-12-19/compare_core.py --before 5ce9516 --after cee692c
```

The first two commands returned 1 because the probes still found gaps. Compare the [original probes](../../dist/claude-followup-2026-12-19/probe-results.txt) and [original matrix](../../dist/claude-followup-2026-12-19/evidence-results.txt) with the [probe recheck](../../dist/claude-followup-2026-12-19/probe-recheck.txt) and [browser and matrix recheck](../../dist/claude-followup-2026-12-19/evidence-recheck.txt). The recheck adds second-framework fingerprint controls, both lesson-plan paths, every matrix source URL and all map level selections. Its one browser mismatch is in the Texas map footer. Inventory and mutation checks report observations separately. The [core comparison](../../dist/claude-followup-2026-12-19/compare_core.py) returned 0. After integration use `--after working` to test the local core against the earlier one. This requires Git access to the named revisions.

These diagnostics use the current data shapes. Port confirmed cases into repository tests before cleaning `dist/`. A clean exit alone does not establish language coverage.

## 1. Keep evidence attached to the right framework

**Remaining fingerprint issue.** `build` now reads per-framework folders from `EVIDENCE`. At recheck `fingerprints` still read the Florida constants `FIXTURES` and `APPLICABILITY` for every framework. In a temporary second evidence directory I changed a working example from `2+2` to `1+3`, then changed one applicability reason. The exported case and reason changed but every hash stayed identical both times. The five installed catalogs currently have evidence files only for Florida. Derive the fixtures and applicability hashes from the same folder selection used by `build`. Include shared operation controls for every framework. Test that unrelated framework edits leave the other report unchanged and a shared control edit affects both. Keep fingerprints deterministic for a catalog with no evidence.

**Original collision, now passing.** An unrelated standard with the code `MA.4.FR.2.2` received three Florida passing cells (direct, missing and mistake) and the Florida N/A decision for cases. Its own nine cells should all be untested. The worksheet audit also accepted the real pack when its only citation changed to that other framework. Changing only the code to `MA.4.FR.2.1` correctly failed. The installed catalogs have no content-code collision today. California and Massachusetts already share eight practice codes, `MP.1` through `MP.8`.

- The original `tools/verification_matrix.py` selected cases and applicability by code alone. The `others` set could not disambiguate equal codes. `tools/standard_audit/examples.py` discarded the framework in `cited` and compared `found["cites"]` to `[code]` in `check`. The new version retains `(book.id, code)` and requires the Florida citation.
- Use the catalog id including edition plus the opaque code throughout. Keep the existing verification and applicability directories scoped to Florida. Add explicitly scoped files for any other framework. Never infer ownership from a prefix or uniqueness today. Keep operation controls separate. Preserve rejection of unknown codes, unknown forms, duplicate cases and conflicting N/A rows.
- Carry framework identity through evidence exports, lookup keys, summaries, fingerprints and navigation. For the existing Florida-only audit, require exactly the Florida content citation in addition to its code. Keep practice citations separate. The engine still receives math only.
- The new tests in `tests/test_example_contract.py` and `tests/test_verification_matrix.py` cover the same-code collision. Also exercise the file reader by changing an actual fixture citation in a temporary directory, as in `probe.py`. Preserve the existing two-framework citation test in `tests/test_standards_catalogs.py`. Also test two editions with the same code and different content, and an N/A record in only one edition. Changing a fixture's framework must not change its math result.

## 2. Make all five catalogs usable

**Remaining wording issue.** I selected all 64 grade and course options in Chrome and checked the practice links against each catalog. They matched. Texas has 22 choices and practices for 21. Independent Study in Mathematics has seven standards and zero separate practices. In `web/map.js:drawFoot` the fallback still claims each level has practices and prompts the teacher to select a level even after selecting that course. Restrict the prompt to the all-level view, say some levels have their own practices, and suppress the prompt for a selected course with none. Check kindergarten, a combined grade and course, Independent Study and the all-level view. Run `python3 -B dist/claude-followup-2026-12-19/browser.py` for the map alone.

**Original regressions, now passing on the working tree**

| Reproduction | Cause and narrow change | Regression check |
|---|---|---|
| All 147 Texas process standards are absent from the map, including 84 for K–8. Lookup finds all 147. | `src/build_map.py`, `framework` filters practices with levels or a course out of the footer. `lookup.outline` returns content standards only. Keep global practices in their own list. Show scoped practices with their levels and courses, once each, including entries with both. | In `tests/test_build_map.py` count exact (framework, code, kind) multisets across every presentation location. Require 2,920 standards, 484 access points and 171 practices. Test filtering and source links in `tests/test_pages_in_browser.py`. Practices do not count as content. |
| Clicking the first Texas matrix cell or reloading its address leaves the detail panel closed. | `tools/verification_matrix.html` uses raw code strings in grid and helper links. `location.hash` contains `%C2%A7` for `§`. Encode each route component at both writers. Split first, decode once in `inspect`, handle malformed escapes, and preserve existing Florida bookmarks. | Open `§111.2(b)(2)(A)` in Chrome, click, reload, and check the code and form. Include a synthetic opaque code containing a slash and percent sign. |
| Pre-K, California and Massachusetts detail links end in `#page=null`. Texas also has no page numbers. | `lookup.outline` already supplies a resolved URL. `tools/verification_matrix.py:catalog` drops it. Carry it to the row and use it directly in the detail link. Add a page label only for a known page. | Compare every row URL with `book.link(entry)`. Test the first cell of every framework in `tests/test_verification_matrix.py`. The Florida first cell must still reach PDF page 18. |
| A synthetic catalog with `text_on_pages=false` emitted all 144 cluster descriptions. | `src/build_map.py:framework` guards the summary and title but copies `details.description` without the flag. Suppress restricted copy in the serialized payload as well as on screen. | Toggle the flag on a copy of a catalog with clusters. Use distinctive marker strings to test the payload and rendered page. Current CA and MA catalogs have no explicit cluster descriptions. Check any separate translation policy before changing translations. |

A control on disposable HTML exports used the resolved URL and encoded both route components. The first cell of each framework then opened and reloaded with the expected link, with zero mismatches. The [control results](../../dist/claude-followup-2026-12-19/temporary-link-control.txt) came from throwaway HTML. At baseline the California test let a row with no examples pass regardless of cell values. The new test requires all nine cells to be `untested` and rejects foreign cases and N/A rows.

## 3. Remove shared validation state and align the two lesson checks

**Figure state escapes a pack.** In one Python process an item using `figure = { objects = 2, as = "sunflake" }` gets rejected, accepted, rejected, accepted, rejected after these five packs in order. The packs are plain, one defining sunflake, plain, a pack defining sunflake but failing on `sheet`, then plain. The same acceptances occur in `lesson_plan.check` when I put the figure in a visual or the quick check of `samples/trig-first-look/plan.toml`. The unchanged sample passed on all five calls. Each altered input should always be rejected because none defines the custom figure. Separate CLI processes can hide this.

- In `src/pack_file.py`, `_check_pack` sets module globals `_own` and `_no_outline` before later checks can raise. `_check_thing`, `_check_balance` and `_check_mark` read that state. `check_items` reuses the validators without a fresh context. In `src/lesson_plan.py`, the visual and quick check both call `pack_file._check_figure` directly. A reset inside `check_items` would miss both.
- Tracing the figure dispatch table to those three readers identified ten kinds for focused tests. They are `balance`, `match`, `objects`, `pattern`, `pick`, `pictograph`, `ruler`, `scene`, `span` and `spinner`. This is a static dependency list. The reproductions use `objects`.
- Make custom names and image-only names immutable per validation call. Thread the context through nested items, scenes, marks, materials, choices, worked examples, answer figures and version checks. Start standalone items and plan quick checks with their own state. Avoid a reset that only runs on success. Test the five calls above, a legal use inside its own pack, an image-only outline refusal, and successive versions.
- Keep the public functions, `PackError.at`, version prefixes, error wording and authored figure templates stable. Run `tests/test_pack_file.py`, `tests/test_lesson_plan.py` and the example-contract tests.

**Static play rules diverge.** In `samples/decimals-first-look/lesson.js` insert `const caféFlash = 1;` after the lesson header in a temporary copy. Python accepts it. Standalone Node reports the banned `Flash` API. Both accept `cafeFlash` and reject `new M.Flash();`. The same word-boundary expression has different Unicode semantics in Python and JavaScript. This compares the Python static stage with the standalone checker. The full page build also calls Node.

- Keep `src/play_rules.json` as the rule and message source. Add those three cases to `tests/test_repo_lints.py` alongside interpolation, comment, export, bilingual and diagnostic-order tests. Cover a dollar sign in an identifier too. Preserve rejection before an invalid file executes.
- Fix identifier boundaries consistently first. For consolidation, evaluate one Node static checker with a JSON input mode that the Python builder and standalone checker can share. Preserve Python's public error contract and measure process startup. If two implementations remain, run one shared set of valid and invalid files against both. Do not assume shared JSON ensures identical semantics.

## 4. Make the language inventory and coverage reports honest

`rust/crates/math-engine-dsl/src/builtins.rs` registers 394 names. Of these, 218 are plain functions, five are qualified static functions, and 171 are method spellings. `src/pack_file.py --schema` lists 120 of the plain functions plus `E`, `I`, `PI`, `figure` and `given`. The 267 matrix entries for method and static calls represent 163 distinct method spellings and all five static functions. A receiver and a method form a pair. Comparing 267 with 171 directly would be misleading.

- `mean([2,4])`, `split("a b", " ")`, `sqrt(9)` and `isolate("x+2=5")` evaluated in WASM but were invisible to the matrix helper index. `F(2).add(3)` exposed both `F` and `F.add`. The diagnostic found 28 omitted plain names in 203 Florida case programs by scanning call syntax. That count measures mentions only.
- First classify omissions as public, internal, alias, or intentionally excluded with a reason. Add a deterministic inventory export or test from the Rust registry. Derive public schema names from it, with language constants and contextual names explicit. Make parity bidirectional. Keep receiver-specific rules in `tools/verification_matrix.py` until their signatures can be derived reliably. The diagnostic reads a Rust literal for investigation only.
- Keep supported, mentioned, executed, checked by a positive/negative pair, formally proved and reviewed for a learning action distinct. A call in an unexecuted branch or a helper-name match cannot establish an action. Test unused branches, quoted names, comments, the wrong receiver and a negative control. Do not credit a calculation solely because its name entered the registry.
- `matrix.failures` did not flag an in-memory change to `MA.K.NSO.1.1 / compare` from untested to pass. The existing test independently recomputes cell labels. Add that invariant to export validation, including codes, forms, indices, N/A reasons and mixed reviews. Preserve Florida's strict coverage checks. For a new catalog decide explicitly whether to report coverage shortfalls separately from export errors. The four catalogs without cases export valid untested cells and produce nonzero coverage diagnostics. For example, `python3 tools/verification_matrix.py --check --framework us-tx.teks-math-2025` built all 8,541 untested cells in memory, then returned 1 with 1,296 coverage messages. Avoid suppressing them or manufacturing demonstrations.

## 5. Split by dependency, after the behavior tests

| Order | Evidence and proposed boundary |
|---|---|
| Python figures | The active `src/pack_file.py` had 5,614 lines. The main figure section from `_drawn` through `_alt` depends on `PackError`, `_listed`, `_number` and `_resolve_image` plus constants. Put these dependencies below the validator layer to avoid importing the pack loader back into it. Keep pack orchestration, version handling, citation handling, templates and conversion to engine JSON in the loader. Start with one family and re-export any imported public names. |
| Figure registry | All 70 current picture kinds have a validation path. `five_frame` and `card` depend on `_WHOLE` alone. Six other kinds have a whole-value check and a function. Three share `_check_gauge`. The dynamic `globals().get` can silently skip a future misspelled validator. Assert every kind has its required paths, including both where appropriate. Match the 69 JS draw entries plus the separate box renderer. |
| Browser drawing | `web/figures.js` had 5,230 lines and 175 top-level functions. `pipsOf`, `pips`, `dice` and `domino` need only `Drawing` from outside their group. Try that family first, then `gauge`, `thermometer`, `beaker` and `dial`. Keep `KitFigures` and the CommonJS API, VM load order, language handling, printed sizes, alt text and hidden answers intact. Test `web/test/figures.test.mjs`, browser prints and sample snapshots. |
| Core last | `web/core.js` was 13,938 lines in the main checkout and 11,358 at worker commit `cee692c`. The worker version's `gradeTypedIn` referenced about 40 other bindings. `dslReportToResults` referenced nine. These are static dependency estimates. Start by documenting and testing the report adapter. Preserve domain holes, requested forms, trap formatting and grading of serialized results. Avoid moving the frozen on-screen grader as part of routine cleanup. |

Any new script loaded by packs, items or plans needs the corresponding entry in `tools/sync_skills.py`. Check `PAGE`, `ITEMS` and the explicit lesson-plan list. Inspect `src/check_answers.mjs` (VM order), `src/math_engine.mjs` (CommonJS adapter), and `src/build_page.py` (on-screen inlining). Verify a fresh plugin without the source tree. Keep runtime math out of ordinary teacher pages. A new runtime dependency of fingerprinted code needs fingerprint review, even if the new file itself was never listed.

## Baseline for acceptance

I compared the original Florida files in `5ce9516` with the new catalog and audit projection. All 635 benchmark records, 11 domain names, 144 cluster names, descriptions and page numbers, 484 access-point parents and page numbers, seven practice page numbers and 23 pre-K code, component and summary records matched. All 328 remaining fixture TOMLs use v2 citations. The supported pack and plan schema versions were both `[2]`. The Florida action audit counted 635 reviewed rows. Of 298 K–8 rows, 278 are linked (five generated, 90 fully checked packs, 183 checked plus rubrics) and 20 are rubric-only.

| Matrix snapshot | Rows | Pass | Review only | Untested | N/A |
|---|---:|---:|---:|---:|---:|
| Florida B.E.S.T. | 635 | 1,955 | 83 | 2,602 | 1,075 |
| Florida pre-K | 23 | 0 | 0 | 207 | 0 |
| California | 498 | 0 | 0 | 4,482 | 0 |
| Massachusetts | 815 | 0 | 0 | 7,335 | 0 |
| Texas | 949 | 0 | 0 | 8,541 | 0 |

Florida's 2,110 cases comprise 2,007 passing computations and 103 review-only cases. Of the 1,955 passing cells, 1,261 also involve review. Each case belongs to one standard and form. The 199 operation controls stay outside these counts. Independent reconstruction matched all cells before and after the matrix migration, with the Florida answer box off and on. Other frameworks have no matrix cases in this snapshot. Catalog presence alone says nothing about reviewed evidence.

## Work Claude was already doing

- **Batch 1** had migrated the fixtures, removed the old Florida JSON files and their builder, changed map, lookup, audit, matrix, skill descriptions and shared figure validators. Recheck the current commit before doing any of that again. Keep the v1 migration error messages and teacher-supplied `[[standard]]` support.
- **Batch 2** was assigned the remaining JS checker cleanup, legacy `evaluate` and `solve` shorthand, Rust TOML readers, ignored fields and certificate compatibility. Distinguish the obsolete shorthand from the live DSL `solve(...)` and generated `isolate` and `power_roots`. Cover `tests/fixtures/domain_pack.toml` with original-domain and denominator-hole checks, including wrong answers that would be accepted after cancellation.
- The TOML migration reaches the workspace, CLI, schema and WASM Cargo manifests plus the native CLI and Node wrappers. Keep Python author TOML. Plan quick checks use `lesson_plan.quick_check`, `check_answers.mjs --plan-page` and `lesson_plan.py --json`. Exercise all three. The loaded JSON path must preserve integers beyond JavaScript's safe range. Inspect the shipped WASM exports as well as the command help and tests.

## Verification order

1. Reproduce on the current checkout. Check the new tests already in the branch. Add a failing regression for each confirmed gap before changing production code. Run the narrow tests first. Use `python3 src/pack_file.py --schema` and `python3 src/lesson_plan.py --schema` for the public contract.
2. After source changes run `python3 tools/sync_skills.py` and `python3 tools/check.py`. Check `python3 tools/check.py --browser` before committing. Run the browser sweep for page or print changes. Report separately any tests skipped because they require another mode. For grading changes also run `python3 tools/check.py --answer-box` and preserve `responses.tsv` checks.
3. If a separately authorized engine change needs a WASM rebuild, group it with the engine batch. Build before sync with `CARGO_INCREMENTAL=0 python3 tools/build_wasm.py`. Review `tools/standard_audit/rust_proof/verify.py` inputs and use the full release gate for changed fingerprints. Avoid restamping proofs just to probe freshness. The reproducible checks above did not run Lean.
4. Compare the new matrix to these counts and report every justified delta. Record separately what ran on an isolated snapshot and what passed on the integrated tree. Stage only authorized paths. Leave this note, `docs/handoff-claude.md` and `dist/` local.

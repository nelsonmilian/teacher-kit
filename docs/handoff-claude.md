# Teacher Kit — Session Handoff

## LANDED · 2026-12-23 (`legacy-step5-and-fixes-land`)

- `legacy-step5-and-fixes-land`: Landed Item 4 review fixes, legacy cleanup Step 5, and fixed the 5 pre-existing `KIT_ANSWER_BOX=1` failures in `tests/test_pilot_in_browser.py`.
  - **Item 4 review fixes:** applied `/tmp/kit-delivery.0XJfOe/review/fl-legacy-lessons-4-land-verify/fixes.patch` (`tools/standard_audit/example_report.mjs:28` now checks `said.derivation?.target === 0` for `power_roots_zero`, `tests/test_example_contract.py:551` restored to `["power_roots", "power_roots_zero"]`, `test_a_required_graph_cannot_be_closed_in_pack` now uses a complete checked graph problem expecting `"a required graph needs a derivation"`). Updated stale 272-pack counts in `docs/math-capabilities.md:29` and `docs/math-delegation/by-capability.md:87` (`1,401` problems: `1,061` checked, `340` reader-judged; `1,874` refs to `98` claims; `3`–`10` per pack), and updated `tools/standard_audit/standards.py:262` docstring.
  - **Step 5 (backed up & applied):** ran `backup.sh` (`10` files + `SHA256SUMS` verified in `/tmp/kit-delivery.0XJfOe/removed-legacy/legacy-step5/`), then applied `legacy-step5.patch`. Deleted the 8 top-level `tests/applicability/*.tsv` files (`1,075` N/A records; `ca/`, `ma/`, `tx/` kept). Removed `legacy_direct_pack_names` from `tools/standard_audit/discovery.py` and `us-fl.best-math-2025.manifest.json`, and listed all `454` Florida packs explicitly under `pack_files`.
  - **Pilot browser test fix:** confirmed `web/onscreen_draw.js:38` intentionally says `"You have an equivalent equation. Write it in the form the problem asks for."` (pinned by `web/test/forms.test.mjs:473` and `tests/test_pages_in_browser.py:1948-1952`). Updated `tests/test_pilot_in_browser.py:96` to map `"isolated" -> "alone"`, `"equation" -> "equivalent equation"`, others `"right value"`.
  - **Docs:** marked Step 5 done in `docs/math-delegation/k12-delivery.md:45`, added `CHANGELOG.md` entry, plus Step 5 patch updates to `docs/k8-state-standards-engine-gaps.md`, `docs/math-engine-verification-report.md`, and `tools/standard_audit/README.md`.
  - **Counts & gate:** FL `rev=454/181 dem=454 plan=181 plnk=exec=394 rub_only=60 rub_def=362 partial=309 grad=0/394 fv=0/69 req_fv=0/69 auto=0 hum=0 pend_hum=454 stale=0 k8=298`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`; matrices `FL 635/0/199/0`, `FL-EL 23/0/199/0`, `CA 498/47/199/2`, `MA 815/29/199/2`, `TX 949/50/199/2`, `cf=0 mm=0`, `--check` exits `0` for all 5. Proof record untouched; no commits.

## LANDED · 2026-12-23 (`fl-legacy-lessons-4-land`)

- `fl-legacy-lessons-4-land`: Legacy cleanup Step 4 — migrated the 5 Florida generated-lesson standards (`MA.7.AR.2.1`, `MA.7.AR.2.2`, `MA.8.AR.2.1`, `MA.8.AR.2.2`, `MA.8.AR.2.3`) to ordinary worksheet packs (`22` problems: `18` checked with `responses.tsv` lines + `4` open teacher-rubric problems) and detached/removed the legacy generated-lesson path from the standards audit.
  - Applied sequentially: `4a-solver-certificate.patch`, `4b-five-packs.patch`, `4c-remove-lesson-path.patch` from `/tmp/kit-delivery.0XJfOe/review/fl-legacy-lessons-migration/patches/`.
  - Removed leftovers (`†` in `PLAN.md §6`): `"extra"` removed from `contract.py` (`REVIEW_RECORD_FIELDS`, now refused as unknown field), `standards.py`, `capabilities.py` (`link()`), and `examples.py`; dropped `"lesson"` comments from `AuthoredTask`; updated `capability_map.html` (`Proof link` / `linked` / removed `readers` block); fixed K-8 wording on `MA.6.AR.2.2` and `MA.6.AR.2.3` in `us-fl.best-math-2025.review.json` (no new binding; HS frozen).
  - Kept `tests/fixtures/ma7_linear.toml` and `tests/fixtures/ma8_ar2.toml` untouched on disk (still exercised by `test_linear_lesson.py`, `test_plugin.py`, and 6 `test_pages_in_browser.py` tests for `math = {operation = ...}`), detached from the audit (`legacy_lesson_fixtures` removed from FL manifest and `discovery.py`).
  - Updated all 25 test cases across `test_standard_audit.py`, `test_capability_audit.py`, `test_example_contract.py`, `test_codex_blockers.py`, `test_standards_alignment.py`, `test_action_paths.py`, and `test_evidence_bypasses.py`; added canonical-reader guard (`MA.7.AR.2.1`–`MA.8.AR.2.2`), `MA.8.AR.2.1` one/all/none case guard, closed-graph refusal, solver-certificate misuse controls (5 negative + 1 honest control), and strict refusal checks for `evidence_kind='lesson'`, `"lesson"`, `"extra"`, and `legacy_lesson_fixtures`; fixed LaTeX `\frac` parsing in `tests/k8_oracles.py`.
  - Updated docs: `tools/standard_audit/README.md`, `docs/math-capabilities.md`, `docs/math-delegation/by-capability.md`, `docs/k8-state-standards-engine-gaps.md`, `docs/standards-language-design.md`, `docs/math-delegation/k12-delivery.md` (Step 4 marked done), and `CHANGELOG.md`.
  - Dual-mode live counts: FL `rev=454/181 dem=454 plan=181 plnk=exec=394 rub_only=60 rub_def=362 partial=309 grad=0/394 fv=0/69 req_fv=0/69 auto=0 hum=0 pend_hum=454 stale=0 k8=298(277pl/21rb)`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18` (`stale=0`, `hum=0`); matrices `FL 635/0/199/1075`, `FL-EL 23/0/199/0`, `CA 498/47/199/2`, `MA 815/29/199/2`, `TX 949/50/199/2`, `cf=0 mm=0`. Note: `example_report.mjs` reads `said.computed` which is absent on `checkPackJson` so `MA.8.AR.2.3` emits `['power_roots']` (all 5 proof claims still covered by `power_roots` + `square`/`cube`/`exact`); `power_roots_zero` left untouched in `actions.SOLVER_PATHS`. Proof record untouched; no commits. Step 5 (`tests/applicability/*.tsv`, `legacy_direct_pack_names`) not started.

## LANDED · 2026-12-23 (`fl-review-json-3c-3d`)

- `fl-review-json-3c-3d`: Step A applied Claude's `legacy-matrix-rows-removal-followup.patch` (`verification_matrix.py --check` separates `faults()` from missing examples, method count `>= 188`, updated `docs/architecture-tiers.md` + `docs/math-engine-verification-report.md`) and `review-shown-and-complete.patch` (`capability_map.html` + `capabilities.py` key off `requires`, 635-code review-record test). Step B backed up `tools/standard_audit/reviewed.py` (`cp -p` + `SHA256SUMS` verified OK) to `/tmp/kit-delivery.0XJfOe/removed-legacy/legacy-fl-review/` and deleted it; removed `review_adapter` from `discovery.py` (refusing `"legacy:florida"` explicitly), removed all `legacy:florida`/`_DEFAULT_REVIEW`/`_uses_legacy_fl_review`/`_florida_evidence_kind` branches from `standards.py` and `verification_matrix.py`, migrated `dispatch.py` (`entries()` emits JSON) and `review_page.html`, migrated all 6 test files (`test_standard_audit.py`, `test_capability_audit.py`, `test_example_contract.py`, `test_standards_alignment.py`, `test_codex_blockers.py`, `test_math_dispatch.py`), and updated docs (`k8-pack-gaps.md`, `by-capability.md`, `tools/standard_audit/README.md`, `math-capabilities.md`, `math-delegation/README.md`, `standards-language-design.md`, `engine-generalization.md`, `k12-delivery.md` Step 3 marked done). 5 temporary legacy lessons remain working (gated on `legacy_lesson_fixtures`). Proof record untouched; no commits. Live counts unchanged (`FL dem=454 plan=181 plnk/exec=394 rub=60 grad=0/389 fv=0-69/454 partial=306 rub_def=359 rev=454/181 auto=0 hum=0 pend_hum=454 stale=0`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`; matrices `635/0`, `23/0`, `498/47`, `815/29`, `949/50`, `cf=0 mm=0`).

## LANDED · 2026-12-23 (`fl-review-json-3b`)

- `fl-review-json-3b`: generated `tools/standard_audit/frameworks/us-fl.best-math-2025.review.json` (`588,663` bytes, 635 records: `389` `proof_linked`, `60` `rubric_only` incl. 5 HS geometry `coverage="partial"`, `5` temporary `lesson` gated on `legacy_lesson_fixtures`, `181` `planning`; 635/635 round-trip parity via `contract.py`) and empty v2 `tools/standard_audit/frameworks/us-fl.best-math-2025.attestations.json` (`105` bytes, `decisions: {}`) via `/tmp/kit-delivery.0XJfOe/review/fl-review-json-migration/convert_fl_review.py`. Switched `us-fl.best-math-2025.manifest.json` from `"review": "legacy:florida"` to the JSON paths (`review` + `attestations`). Kept `reviewed.py` and `review_adapter` intact for 3c/3d (with `_uses_legacy_fl_review` keeping existing `standards.REVIEW` monkeypatch tests green until 3c; live FL runs 100% through JSON). Updated `docs/k8-state-standards-engine-gaps.md`. Live counts unchanged (`FL dem=454, plan=181, rub_only=60, plnk/exec=394, grad=0/389, fv=0-69/454, partial=306, rub_def=359, rev=454, unrev=181, hum=0, auto=0, pending_human_review=454, stale=0`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`; matrices `FL 635/0/199/1075`, `CA 498/47/199/2`, `MA 815/29/199/2`, `TX 949/50/199/2`).

## LANDED · 2026-12-23 (`fl-review-json-3a`)

- `fl-review-json-3a`: Patch 3a plumbing prep for migrating Florida off `legacy:florida` (no FL JSON files generated yet; `reviewed.py` untouched). Implemented Decisions A–D and fixed both latent bugs:
  - **Decision A (`contract.py`)**: keep `action_specs` mandatory for non-FL frameworks; validate `action_specs` if present on FL without requiring them.
  - **Decision B (`standards.py`, `dispatch.py`, docs, tests)**: unified `reviewed=is_demo` semantics — FL `reviewed` / `unreviewed` changed from `635 / 0` to `454 / 181` (181 HS planning rows are now `reviewed=False`, `planned=181`). Updated `dispatch.py` `pending()`/`summary()` to key off `row.get("requires")` and updated `test_standard_audit.py`, `test_framework_evidence.py`, `test_standards_alignment.py`, `test_capability_audit.py`, `test_math_dispatch.py`, and `docs/k8-state-standards-engine-gaps.md`.
  - **Decision C (`contract.py`)**: allow `coverage="partial"` on `evidence_kind="rubric_only"` (still refuses `"full"`, `"planning"`, `"quarantined"`).
  - **Decision D (`contract.py`, `standards.py`)**: narrow temporary JSON `lesson` support gated strictly on `code.rpartition(".")[0] in layout.legacy_lesson_fixtures` (to be deleted in Step 4).
  - **Bug fixes**: `standards.catalog_entries(FLORIDA)` now includes `entry_id`, `levels`, and `course` (preserving int grades); `verification_matrix.py` filters FL `route_codes` to `kind == "standard"` by framework ID instead of `review_adapter`.
  - Added `test_fl_review_json_3a_plumbing_decisions_and_bug_fixes` in `tests/test_standards_alignment.py`. All other live counts unchanged (`FL dem=454, plan=181, plnk=394, rub_only=60, rub_def=359, partial=306, grad=0/389, fv=0-69/454, hum=0, stale=0`; FL matrix `635/0/199/1075`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`legacy-parallel-batch-1-land`)

- `legacy-parallel-batch-1-land`: applied both patches sequentially from `/tmp/kit-delivery.0XJfOe/review/`: (1) `legacy-map-bookmarks/legacy-map-bookmarks.patch` (`web/map.js`, `tests/test_pages_in_browser.py` — removed `findLegacy` shim and legacy FL hash comments, updated 5 hash usages to `#us-fl.best-math-2025/...` and `#connections/us-fl.best-math-2025/...`, added closed-hash assertions for legacy tokens), synced `web/map.js` -> `plugins/teacher-kit/scripts/web/map.js` via `python3 tools/sync_skills.py`; (2) `legacy-teacher-reviewed-alias/legacy-teacher-reviewed-alias.patch` (`tools/standard_audit/standards.py`, `tests/test_framework_evidence.py` — dropped `teacher_reviewed` alias from `status_summary`). Updated `docs/k8-state-standards-engine-gaps.md` and `docs/math-delegation/k12-delivery.md` (Step 2 marked done). Proof record untouched. Standards counts unchanged (`FL 454/181/394/60`, graded `0/389`, form `0/69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`; FL matrix `635/0/199/1075`).

## LANDED · 2026-12-23 (`legacy-matrix-rows-removal`)

- `legacy-matrix-rows-removal`: backed up all 63 top-level legacy free-text Florida `tests/verification/*.tsv` files (with `cp -p` and verified `SHA256SUMS`) to `/tmp/kit-delivery.0XJfOe/removed-legacy/legacy-matrix-rows/`, then removed only those 63 top-level files. Left `tests/verification/{ca,ma,tx}/`, `tests/applicability/` (FL's 1,075 N/A rows), and `dist/standard-audit/rust-proof.json` untouched. `tools/verification_matrix.py` needed no changes (handles zero-case FL cleanly: `rows=635, cases=0, controls=199, notApplicable=1075, alignmentSummary` all `0`, `cf=0, mm=0`; 50/120 math ops and 188/267 methods covered by shared controls alone). Updated `tests/test_standards_alignment.py` (removed FL skip in `test_all_discovered_framework_matrix_rows_pass_shared_validators`), `tests/test_verification_matrix.py` (rewrote tests to verify zero-case FL + live CA structured matrix + synthetic 2-standard/2-grade 9-form fixture + inlined `G7_LINEAR_TSV`), and `docs/k8-state-standards-engine-gaps.md`. Matrix counts: `FL 635/0/199/1075`, `FL-EL 23/0/199/0`, `CA 498/47/199/2`, `MA 815/29/199/2`, `TX 949/50/199/2`. Standards counts unchanged (`FL 454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-6-land`)

- `k8-mixed-rubric-fixes-6-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-6/k8-mixed-rubric-fixes-6.patch` (10 K-8 packs under `tests/fixtures/k8/`, 11 items: 4 task edits, 2 open problems given `keep(...)` lines while staying open, false extra remarks / `4 4/4` cup decisions; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-answer-box-limits-2-land`)

- `k8-answer-box-limits-2-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-answer-box-limits-2/k8-answer-box-limits-2.patch` (3 files: `rust/crates/math-engine-grader/src/lib.rs`, `tests/grading.rs`, `tests/fixtures/k8/responses.tsv`): accepts one trailing full stop and one leading equals sign on fallback retry while preserving `"p.m."`, sign answers, form rules, and all 3,630 wrong-answer refusals; rebuilt WASM (`tools/build_wasm.py`) and synced bundled skills (`tools/sync_skills.py`). Proof record intentionally NOT restamped. Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-5-land`)

- `k8-mixed-rubric-fixes-5-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-5/k8-mixed-rubric-fixes-5.patch` (11 K-8 packs under `tests/fixtures/k8/`, 11 problems: fixes wrong math in `MA.7.AR.4.1 / graph-misses-origin` where `(0, 2)` divided by 0, adds "Label each one with its name." to `MA.3.GR.1.1 / draw-lines`, and updates the remaining rubric items; item 10 slips in unasked parts noted not failed; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-answer-box-limits-land`)

- `k8-answer-box-limits-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-answer-box-limits/k8-answer-box-limits.patch` (6 files: `rust/crates/math-engine-grader/src/{lib,types}.rs`, `tests/grading.rs`, `web/grader.js`, `tests/fixtures/k8/MA.8.AR.3.3.toml`, `tests/fixtures/k8/responses.tsv`): fixes `letter = value` (27 K-8 problems), ordered-pair parentheses/`x = ..., y = ...` (9 problems), and `MA.8.AR.3.3 / negative` prompt wording; owner confirmed updated unit test allowing `"x = 4"` where an integer is asked. Also added `de_opt_given` in `types.rs` so native CLI (`math-engine grade -`) deserializes numeric/mixed JSON `problem.given` matching `web/grader.js`'s `givenAsText`. Rebuilt WASM (`tools/build_wasm.py`) and synced bundled skills (`tools/sync_skills.py`); proof record intentionally NOT restamped. Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-4-land`)

- `k8-mixed-rubric-fixes-4-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-4/k8-mixed-rubric-fixes-4.patch` (15 K-8 packs under `tests/fixtures/k8/`, 21 problems: 3 black-bar double-backslash fixes in `MA.5.AR.2.3`, `MA.7.GR.1.3`, `MA.7.GR.1.5` + all 13 rubric items from `REPORT-k8-rest-v3.md`, including task edits in `MA.1.NSO.1.2` and `MA.1.DP.1.1`; `MA.4.NSO.1.3` false extra remark noted not failed; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`grader-hyphens-land`)

- `grader-hyphens-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-3/grader-hyphens.patch` (3 files: `rust/crates/math-engine-grader/src/lib.rs`, `rust/crates/math-engine-grader/tests/grading.rs`, `tests/fixtures/k8/responses.tsv`) per owner decision to accept unhyphenated spelling-only word forms (`nine eighths`, `seventy five`, `eight hundred fifty six`, `x axis`) while keeping value-carrying hyphens strict; rebuilt WASM (`tools/build_wasm.py`) and synced bundled skills (`tools/sync_skills.py`). Proof record intentionally NOT restamped (no `--release`). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-3-land`)

- `k8-mixed-rubric-fixes-3-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-3/k8-mixed-rubric-fixes-3.patch` (7 K-8 packs under `tests/fixtures/k8/`, 11 problems: 6 grade-8 `+ {given.b}` print fixes in `MA.8.AR.1.2`, `MA.8.AR.3.1`, `MA.8.AR.4.1`, `MA.8.AR.4.3`, plus 6 rubric fixes including `MA.8.AR.4.3`, `MA.8.GR.2.3`, `MA.4.GR.1.3`, `MA.4.NSO.1.2`; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-2-land`)

- `k8-mixed-rubric-fixes-2-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes-2/k8-mixed-rubric-fixes-2.patch` (13 K-8 mixed packs under `tests/fixtures/k8/`, 14 problems; `MA.7.DP.1.4` `draw` left unchanged because the task requires a drawing; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-rubric-fixes-3-land`)

- `k8-rubric-fixes-3-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-rubric-fixes-3/k8-rubric-fixes-3.patch` (3 K-8 rubric-only packs under `tests/fixtures/k8/`: `MA.K.M.1.1` cup now says "circle" the measurable ideas, `MA.7.AR.4.3` table-run origin need not be named, `MA.K.GR.1.5` other-way false claims now count; no `reviewed.py` changes, no answers added). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-23 (`k8-mixed-rubric-fixes-land`)

- `k8-mixed-rubric-fixes-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-mixed-rubric-fixes/k8-mixed-rubric-fixes.patch` (49 files: 48 K-8 mixed packs under `tests/fixtures/k8/` + 1 phrase in `tools/standard_audit/reviewed.py` for `MA.5.NSO.2.4`; 55 of 63 pilot-flagged problems updated + 3 printing fixes: `MA.4.NSO.1.3` plot key position, `MA.7.NSO.1.2` repeat-both raw LaTeX, `MA.6.NSO.2.1` algorithm-multiply `17/4 -> 4.25`; no answers added, all open problems stay open). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-22 (`k8-rubric-fixes-2-land`)

- `k8-rubric-fixes-2-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-rubric-fixes-2/k8-rubric-fixes-2.patch` (3 K-8 rubric-only packs under `tests/fixtures/k8/`: `MA.K.GR.1.3` sort rule about shape or size not color, `MA.8.DP.1.1` grades/quiz/construct marked scale on each axis, `MA.8.DP.1.3` draw-fit equal split asked in task and criterion; no `reviewed.py` changes, no answers added). `samples/aquarium-surface-and-volume/worksheet.png` was already restored in `k8-rubric-fixes-land`. Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-22 (`k8-rubric-fixes-land`)

- `k8-rubric-fixes-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/k8-rubric-fixes/k8-rubric-fixes.patch` (21 K-8 rubric-only packs under `tests/fixtures/k8/`, 85 of 86 open tasks updated, criteria `259 -> 200`, `figure.alt`/table data added so text-only readers can answer, `MA.7.AR.4.3` story changed to walker/hours; no `reviewed.py` changes, no answers added). Also copied Claude's `samples/aquarium-surface-and-volume/worksheet.png` fix (`176302` bytes, sha256 `17fce78af3c5e2e0da17c3c8b986aa922cc5ce96775e897b2c691fefe4206d13`). Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-22 (`browser-tests-fix`)

- `browser-tests-fix`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/browser-tests-fix/browser-tests-fix.patch` (3 files: `web/figures.js`, `web/test/tools.test.mjs`, `tests/test_pages_in_browser.py`) fixing all 5 pre-existing browser test failures (restored coin names in `aria-label` when `values = false`, updated tree dashed-line expectation to 0, gave `picture_pack()` number-line key points their `"{}"` coordinate as the answer), and ran `python3 tools/sync_skills.py`. Standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`). High-school work paused per owner K-8-first priority.

## LANDED · 2026-12-22 (`visual-fixes-2-land`)

- `visual-fixes-2-land`: applied Claude's `/tmp/kit-delivery.0XJfOe/review/visual-fixes-2/visual-fixes-2.patch` (17 files, 11 visual items: `M14`, `M8`, `M13`, `M1`, `M2`, `M3`, `M15` wording in `data_pack.toml`, `M16`, `H2`, `H4`, `H5`), ran `python3 tools/sync_skills.py` (5 files updated), and rebuilt sample preview pictures via `tools/build_sample_pictures.py` for `decimals-first-look`, `multiplication-garden`, `multiplying-by-parts`, `volume-unit-cubes`, and `aquarium-surface-and-volume`. Also folded in the updated K-8-first owner priority line in `docs/math-delegation/k12-delivery.md` (stop high school work; CA, MA, TX wait) and the deferred interactive-prototype open-problem evaluation section in `docs/math-delegation/engine-generalization.md`. Answers, keys, and standards counts unchanged (`FL` remains `454/181/60/394/0-389/306/359/0-69`; `FL-EL 23`, `CA 13`, `MA 10`, `TX 18`).

## LANDED · 2026-12-22 (`fl-hs-fl4-land`)

- `fl-hs-fl4-land`: landed 6 FL HS Financial Literacy packs (`MA.912.FL.4.1-4.3, 4.6` proof-linked; `FL.4.4, 4.5` rubric-only; from `pi-fl-hs-fl4-fixes/`, byte-identical to Claude's `fix/`; `GR.1.*` untouched), updated `reviewed.py` (0 multi-action tasks), appended 12 `responses.tsv` rows (`1,453` lines), applied Claude's `b448/landing_from_448.patch` (skipped FL `k8_oracles.patch`, already added by FL.1-2; SymPy `389/1452`, `multi_total` stays `40`). Live FL: `demonstrated=454 (298 K-8 + 156 HS), planned=181, rubric_only=60, proof_linked=executed=394, graded=0/389, partial=306, rubric_defined=teacher_reviewed=359, requested_form_verified=form_verified=0/69, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-fl3-land`)

- `fl-hs-fl3-land`: landed 12 FL HS Financial Literacy packs (`MA.912.FL.3.1-3.3, 3.6-3.8, 3.11` proof-linked; `FL.3.4, 3.5, 3.9, 3.10, 3.12` rubric-only; from `pi-fl-hs-fl3-fixes/`, byte-identical to Claude's `fix/`; `FL.4.*` untouched), updated `reviewed.py` (0 multi-action tasks), appended 21 `responses.tsv` rows (`1,441` lines), applied Claude's `b436/landing_from_436.patch` (skipped FL `k8_oracles.patch`, already added by FL.1-2; SymPy `385/1440`, `multi_total` stays `40`). Live FL: `demonstrated=448 (298 K-8 + 150 HS), planned=187, rubric_only=58, proof_linked=executed=390, graded=0/385, partial=302, rubric_defined=teacher_reviewed=353, requested_form_verified=form_verified=0/65, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-fl12-land`)

- `fl-hs-fl12-land`: landed 9 FL HS Financial Literacy packs (`MA.912.FL.1.1-1.3`, `FL.2.4-2.6` proof-linked; `FL.2.1-2.3` rubric-only; from `pi-fl-hs-fl12-fixes/`, byte-identical to Claude's `fix/`; `FL.3.*` untouched), updated `reviewed.py` (0 multi-action tasks), appended 20 `responses.tsv` rows (`1,420` lines), applied `pi-fl-hs-fl12-fixes/k8_oracles.patch` (`simple_interest`, `compound_interest`, money-with-thousands parsing) and Claude's `b427/landing_from_427.patch` (SymPy `378/1419`, `multi_total` stays `40`). Live FL: `demonstrated=436 (298 K-8 + 138 HS), planned=199, rubric_only=53, proof_linked=executed=383, graded=0/378, partial=295, rubric_defined=teacher_reviewed=341, requested_form_verified=form_verified=0/58, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-t234-rubric-land`)

- `fl-hs-t234-rubric-land`: landed 15 FL HS rubric-only trig/polar packs (`MA.912.T.2.1-2.5`, `T.3.1-3.3`, `T.4.1-4.7`, 46 open problems, from `pi-fl-hs-t234-rubric-fixes/`, byte-identical to Claude's `fix/`; `T.1.*` and `DP.1.*` untouched), updated `reviewed.py` (all `rubric_only`, `bound=[]`, `examples={}`, 0 multi-action tasks), applied Claude's `b412/landing_from_412.patch` (no response/oracle changes; SymPy unchanged `372/1399`, `multi_total` stays `40`). Live FL: `demonstrated=427 (298 K-8 + 129 HS), planned=208, rubric_only=50, proof_linked=executed=377, graded=0/372, partial=289, rubric_defined=teacher_reviewed=332, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-t1-land`)

- Owner priority (2026-12-22): finish Florida first; CA, MA and TX wait until Florida is complete (recorded in `docs/math-delegation/k12-delivery.md`).
- `fl-hs-t1-land`: landed 2 FL HS trig packs (`MA.912.T.1.2`, `MA.912.T.1.4` from `pi-fl-hs-t1-fixes/`, byte-identical to Claude's `fix/`; updated 6 planning-only notes `T.1.1, 1.3, 1.5-1.8`; `T.2.*` untouched), updated `reviewed.py` (0 multi-action tasks), appended 6 `responses.tsv` rows (`1,400` lines), applied Claude's `b410/landing_from_410.patch` (adds `sin` in degrees to `tests/k8_oracles.py`; SymPy `372/1399`, `multi_total` stays `40`; no `k8_oracles_ext.py` copied). Live FL: `demonstrated=412 (298 K-8 + 114 HS), planned=223, proof_linked=executed=377, graded=0/372, rubric_only=35, partial=289, rubric_defined=teacher_reviewed=317, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-dp-chain-land`)

- `fl-hs-dp-chain-land`: landed 24 FL HS DP packs (`MA.912.DP.1.2-1.4`, `DP.2.1,2.2,2.4-2.9`, `DP.3.2-3.5`, `DP.4.2-4.5,4.7-4.9`, `DP.5.4-5.5` from Pi's 7 corrected dirs, all byte-identical to Claude's `fix/`; updated planning-only notes for `DP.1.1`, `DP.2.3`, `DP.4.1`, `DP.4.6`, `DP.5.1-5.3`; `DP.1.5`, `DP.3.1`, `DP.4.10`, and `DP.5.6+` untouched), updated `reviewed.py` (0 multi-action tasks), appended 77 `responses.tsv` rows (`1,394` lines), applied Claude's 7 chained patches (`b386`, `b389`, `b392`, `b397`, `b401`, `b404`, `b408`; SymPy `370/1393`, `multi_total` stays `40`; no `k8_oracles_ext.py` copied). Live FL: `demonstrated=410 (298 K-8 + 112 HS), planned=225, proof_linked=executed=375, graded=0/370, rubric_only=35, partial=287, rubric_defined=teacher_reviewed=315, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-gr2b-gr3-land`)

- `fl-hs-gr2b-gr3-land`: landed 12 FL HS geometry packs (`MA.912.GR.2.1-2.4` from `pi-fl-hs-gr2-fixes/`, `MA.912.GR.2.6-2.9` and `MA.912.GR.3.1-3.4` from `pi-fl-hs-gr2b-gr3-fixes/`; all byte-identical to Claude's `fix/`; `GR.2.5` untouched), updated `reviewed.py` (0 multi-action tasks), appended 40 `responses.tsv` rows (`1,317` lines), applied Claude's `landing_from_374.patch` (adds `reflect over y = -x` only; old `k8_oracles_ext.py` NOT copied), `landing_from_378.patch`, and `landing_from_382.patch` (adds 3 GR.3 oracle functions; SymPy `346/1316`, `multi_total` stays `40`). Live FL: `demonstrated=386 (298 K-8 + 88 HS), planned=249, proof_linked=executed=351, graded=0/346, rubric_only=35, partial=263, rubric_defined=teacher_reviewed=291, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-f3-rubric-land`)

- `fl-hs-f3-rubric-land`: landed 9 FL HS rubric-only packs (`MA.912.F.2.1, 2.2, 2.4, 2.5`, `MA.912.F.3.1-3.5` from `pi-fl-hs-f3-fixes/`, byte-identical to Claude's `fix/`; `F.2.3` and `F.3.6-3.9` untouched), updated `reviewed.py` (all `rubric_only`, `bound=[]`, `examples={}`, 0 multi-action tasks), applied Claude's `landing_from_365.patch` (no response/oracle changes; SymPy unchanged `334/1276`, `multi_total` stays `40`). Live FL: `demonstrated=374 (298 K-8 + 76 HS), planned=261, rubric_only=35, proof_linked=executed=339, graded=0/334, partial=251, rubric_defined=teacher_reviewed=279, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-ar67f1-land`)

- `fl-hs-ar67f1-land`: landed 16 FL HS packs (`MA.912.AR.6.1-6.6` and `MA.912.F.1.1-1.6` from `pi-fl-hs-ar6-f1-fixes/`, `MA.912.AR.7.1-7.4` from `pi-fl-hs-ar7-fixes/`; all byte-identical to Claude's `fix/`; `F.1.7-1.9` untouched), updated `reviewed.py`, appended 50 `responses.tsv` rows (`1,277` lines), applied Claude's `landing_from_349.patch`, `landing_from_355.patch`, and `landing_from_359.patch` in order (including `tests/k8_oracles.py` `sp.Expr` `==`/`!=` guard + derivative/multiplicity/remainder/complex-root sort; SymPy `334/1276`, `multi_total` stays `40`). Live FL: `demonstrated=365 (298 K-8 + 67 HS), planned=270, proof_linked=executed=339, graded=0/334, rubric_only=26, partial=251, rubric_defined=teacher_reviewed=270, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-ar5-land`)

- `fl-hs-ar5-land`: landed 5 FL HS AR.5 packs (`MA.912.AR.5.1-5.5` from `pi-fl-hs-ar5-fixes/`, byte-identical to Claude's `fix/`; `AR.5.6-5.9` untouched), updated `reviewed.py`, appended 20 `responses.tsv` rows (`1,227` lines), applied Claude's `landing_from_344.patch` (SymPy `318/1226`, `multi_total` stays `40`). Live FL: `demonstrated=349 (298 K-8 + 51 HS), planned=286, proof_linked=executed=323, graded=0/318, rubric_only=26, partial=235, rubric_defined=teacher_reviewed=254, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23`, CA `13`, MA `10`, TX `18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-hs-ar345-land` + `framework-packs-visual-fixes-opt`)

- `framework-packs-visual-fixes-opt`: updated `curation.json` (`MA MP.3 always-bigger` reason) and both `curation.json` + `us-ca.ccssm-2013.attestations.json` (`CA 8.G.9 solid-compare` `rubric_quote`). Drift guard verified clean.
- `fl-hs-ar345-land`: landed 12 FL HS packs (`MA.912.AR.3.1-3.8` from `pi-fl-hs-ar34-fixes/`, `MA.912.AR.4.1-4.4` from `pi-fl-hs-ar4-fixes/`; `AR.3.9`/`3.10` planning-only), updated `reviewed.py`, appended 47 `responses_12.tsv` rows (`1,207` lines), applied Claude's `landing_from_332.patch` (SymPy `313/1206`, `multi_total` `38->40`). Live FL: `demonstrated=344 (298 K-8 + 46 HS), planned=291, proof_linked=executed=318, graded=0/313, rubric_only=26, partial=230, rubric_defined=teacher_reviewed=249, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23/23 rubric_only`, CA `13/13`, MA `10/10`, TX `18/18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`visual-fixes-1b` + `engine-generalization-note` + `framework-packs-visual-fixes` + `fl-hs-ar12-land`)

- `visual-fixes-1b` (reported READY, gate `CHECK_EXIT=0`, pytest `2938p/6sk`, Node `1119p/0f`; log: `.../scratch/check-visual-fixes-1b.log`): reverted M5 coin names in `web/figures.js`, named coins in `tests/fixtures/tools_pack.toml:84`, updated `web/test/tools.test.mjs` to assert `texts(bare) == []`, synced bundled skill copies. M8/M15/deferred untouched.
- `engine-generalization-note` (reported READY, docs only, `git diff --check` clean): copied `docs/math-delegation/engine-generalization.md` and added `## Later work` link in `docs/math-delegation/k12-delivery.md`.
- `framework-packs-visual-fixes` (reported READY, gate `CHECK_EXIT=0`, pytest `2938p/6sk`, Node `1119p/0f`; log: `.../scratch/check-framework-packs-visual-fixes.log`): landed 17 corrected CA/MA/TX packs (+ CA `iqr-odd` `avoid` `6`), genuinely re-reviewed 29 changed tasks, updated 8 finding quotes/reasons across the 3 `*.attestations.json` files and `curation.json` (drift guard OK). `automated_reviewed`: CA `13/13`, MA `10/10`, TX `18/18`, `stale=0`, `human=0`.
- `fl-hs-ar12-land`: landed 10 FL HS AR.1/AR.2 packs (`MA.912.AR.1.2-1.6`, `AR.2.2-2.6`; kept `AR.1.1`, `AR.2.1` planning-only), updated `reviewed.py`, appended 33 `responses.tsv` rows (`1,160` lines), applied Claude's `landing_both.patch` (SymPy `301/1159`), updated `multi_total` `36 -> 38` (`AR.2.5` adds 2 shared rubric tasks). Live FL: `demonstrated=332 (298 K-8 + 34 HS), planned=303, proof_linked=executed=306, graded=0/301, rubric_only=26, partial=218, rubric_defined=teacher_reviewed=237, requested_form_verified=form_verified=0/54, human_reviewed=0, stale_reviews=0`; FL-EL `23/23 rubric_only`, CA `13/13`, MA `10/10`, TX `18/18`. Matrix unchanged (`2,135` cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-overclaim-fixes-2` + `fl-el-land-docs` + `fl-hs-land`)

- `fl-overclaim-fixes-2` (reported READY, gate `CHECK_EXIT=0`, pytest `2938p/6sk`, Node `1119p/0f`; log: `.../scratch/check-fl-overclaim-fixes-2.log`): fixed `docs/k8-state-standards-engine-gaps.md:120` (`275->274`) and `tests/fixtures/k8/MA.5.GR.1.2.toml` `pyramid-face` (`a=9,b=9,c=8,h=7`, removed `slant`, `3/3` confirmed).
- `fl-el-land-docs` (reported READY, gate `CHECK_EXIT=0`, pytest `2938p/6sk`, Node `1119p/0f`; log: `.../scratch/check-fl-el-land-docs.log`): fixed `docs/k8-state-standards-engine-gaps.md` lines 11, 519 (`fl-early-learning`), 534 (`FL-EL reviewed in full 23/23 rubric_only`) and `us-fl.early-learning-math-2017.review.json` `V.A.5`/`V.A.7` `remaining`.
- `fl-hs-land`: landed 17 FL HS NSO packs (`MA.912.NSO.1.1, 1.2, 1.4, 2.1-2.4, 3.1-3.4, 3.6, 3.7, 4.1-4.4`; kept `1.3, 1.5, 1.6, 1.7, 3.5` planning-only), updated `reviewed.py`, appended 58 `responses.tsv` rows (`1,127` lines), applied Claude's `test_example_contract.patch` (`291, 1126`) and `k8_oracles.patch`. Live FL: `demonstrated=322 (298 K-8 + 24 HS), planned=313, proof_linked=executed=296, graded=0/291 (box off/on), rubric_only=26, partial=208, rubric_defined=teacher_reviewed=227, requested_form_verified=form_verified=0/47, human_reviewed=0, stale_reviews=0`; FL-EL `23/23 rubric_only`, CA `13/13`, MA `10/10`, TX `18/18`. Matrix unchanged (`2,135` FL cases, `0` failures/mismatches).

## LANDED · 2026-12-22 (`fl-overclaim-fixes` + `fl-el-land`)

- `fl-overclaim-fixes` (reported READY, gate `CHECK_EXIT=0`, pytest `2938 passed / 6 skipped`, Node `1119 pass / 0 fail`, `git diff --check` clean; log: `/Users/nmilian/.gemini/antigravity-cli/brain/3f27bf4a-01b2-456c-a558-3e484ebff6e6/scratch/check-fl-overclaim-fixes.log`): applied A1 (`MA.5.GR.1.2`), A2 (`MA.8.NSO.1.2`), A3 strict (`MA.5.AR.3.2` -> `rubric_only`), B1–B12, C1–C28, and 4 student-visible pack fixes (`MA.5.AR.3.1`, `MA.3.NSO.2.1` x2, `MA.3.AR.2.2`). FL deltas: `demonstrated=305`, `proof_linked/executed 280->279`, `graded(box=1) 275->274`, `rubric_only 25->26`, `partial 192->191`, `rubric_defined=212`, `human_reviewed=0`, `stale_reviews=0`.
- `fl-el-land`: landed all 23 FL Early Learning 2017 packs (`V.A.1`–`V.F.5`, 92 open tasks, all `rubric_only`) + `responses.tsv` under `tests/fixtures/frameworks/fl-early-learning/`, and `us-fl.early-learning-math-2017.{manifest.json,review.json,routes.tsv}` under `tools/standard_audit/frameworks/`. Live FL-EL: `routed=23, supported=20, planned=0, reviewed=23, demonstrated=23, rubric_only=23, rubric_defined=23, executed=0, graded=0, proof_linked=0, automated_reviewed=0, pending_human_review=23, human_reviewed=0, stale_reviews=0, problem_form_verified=23`.

## TAKE OVER HERE · 2026-12-22 12:45 EST

**Coordinator: Pi in %10.** Codex stopped at 2% quota. The kit-report helper (`~/.agents/skills/kit-report/scripts/report.py`) now falls back to the pane marked `@kit_coordinator` (set on %10) when no Codex pane exists, and handles Pi's TUI for wake delivery. Gemini owns repo edits; Claude and Pi stay read-only in the repo. No commits, pushes, resets, Lean, release gates or proof restamping.

**Green gate established.** `CARGO_INCREMENTAL=0 python3 tools/check.py` CHECK_EXIT=0 at 12:38: pytest 2936 passed / 6 skipped, Node 1118 passed / 0 failed, all 37 Rust targets 0 failed, `git diff --check` clean. Log: `/Users/nmilian/.gemini/antigravity-cli/brain/3f27bf4a-01b2-456c-a558-3e484ebff6e6/scratch/check-graphics-clear-2.log`. Proof remains stale.

**Landed and verified since 11:18**
- `action-integration` (Gemini, 11:59): A4/A5, action-audit, web/view.js screen key notes (keyNote/keyNoteMixed/keyNoteOpen), MA 4.MD.A.3/A1/A2 guards, Pi Geometry v4 (FL demonstrated 305, rubric_only 25, cases 2135), multi-action all-or-nothing finding binding (packs, single-action lessons, semantics-mapped matrix; unmapped matrix rows and multi-action lessons fail closed to pending with reason; `tests/test_action_paths.py` added), 5 FL shared-task removals (39->34). Live counts verified: FL 305 demonstrated/25 rubric_only/192 partial/212 rubric_defined/0 automated/0 human/0 stale; CA 13/0/0; MA 10/0/0; TX 18/0/0. All 163 automated records now read pending ("missing finding") until real findings exist.
- `graphics-clear` + `graphics-clear-2` (Gemini, 12:25, 12:38; verified by Claude `two-verifications`):
  - `clear-only.patch` applied; Claude's R1/R2/R3 rules and `review/graph-tests/01+02` were withdrawn in `review/policy-audit` (they newly stopped 29 valid keys; R3 hard-failed a correct system key). Clear-only only clears false warnings.
  - Mixed-key printed reminder: `web/pages.js` adds optional `confirmedMixed` (en/es), prints it on checked+open keys, keeps `confirmed` on fully checked keys, suppresses both on open-only keys; `wordsFor` skips `confirmedMixed` so existing custom-language packs work. `web/test/pages.test.mjs` updated.
  - Two-letter claim: guard message now suggests `.top()` over "real" when the difference has no excluded letter and `.bottom()` is 1; `certified_paths.rs` has both cases (`q.top()=h` over real -> sometimes, nonzero -> never); `reference/pack-format.md` has the table. `.top()` grading verified live.
  - G2 safe checks from `g2-gaps/landed-safe.patch` + `graphics-clear-verify/valid-keys.patch`: pre-binned histogram role from the check expression/name (rebinned-right ok, rebinned-wrong FAIL), scatter blank/helper points compared to given x/y pairs, number-line right-key fixes, line plot/histogram scale, piecewise closed-dot-at-same-x look, sloped pieces, `ln(x)/ln(2)+2` exact change of base. Out-of-range histogram look was dropped to keep valid keys ok. Claude verified 0/25 new right-key controls newly stopped vs dc272c24, 0 crashes, 5 pre-existing stops remain; g2-gaps 14/70 stopped (0 newly), policy-audit exact match to safe, corpus 1264 results 0 crashes.
  - Recorded open gaps: four ambiguous Pi negatives and their right-key twins (blank redraw `1.toml`, shaded count 2/5 for answer 3, blank/helper scatter wrong pairs), A12/A13, remaining number-line/shading/data-display/piecewise/unprinted/polar graph gaps, out-of-range histogram observations, per-letter claim domains. See `/tmp/kit-delivery.0XJfOe/review/{policy-audit,g2-gaps,graphics-clear-verify,two-verifications}/REPORT.md`.

**Landed · 13:16 (Gemini `evidence-findings`, gate CHECK_EXIT=0; Claude `evidence-findings-live-verify` PASS 5/5)**
- `tools/standard_audit/frameworks/{us-ca.ccssm-2013,us-ma.frameworks-math-2017,us-tx.teks-math-2025}.attestations.json` now equal Pi's verified `evidence-findings-3` overlays; `tools/standard_audit/frameworks/curation.json` is the cited per-task judgement file. `make_curation.py`/`build_overlays.py` were NOT landed.
- Live counts verified by coordinator: CA 13 demonstrated / 13 automated_reviewed; MA 10 / 7 (not fully automated: `4.MD.A.3` missing record, `7.G.B.6` and `AI.A-REI.B.3` mismatch pending); TX 18 / 16 (not `§111.28(b)(5)(D)` mismatch, `§111.39(c)(8)(A)` missing); FL 305 / 0; human_reviewed 0, stale 0 everywhere.
- `tests/test_codex_blockers.py` and `tests/test_evidence_bypasses.py` updated on purpose (live counts CA 13, MA 7, TX 16; negative controls on constructed no-finding records kept); `docs/k8-state-standards-engine-gaps.md` updated.
- Dual-mode focused tests: `KIT_ANSWER_BOX=0` 110 passed / 2 skipped; `KIT_ANSWER_BOX=1` 112 passed. Gate log: `/Users/nmilian/.gemini/antigravity-cli/brain/3f27bf4a-01b2-456c-a558-3e484ebff6e6/scratch/check-evidence-findings.log` (pytest 2936 passed/6 skipped, Node 1118 pass, Rust 37 targets ok, `git diff --check` clean). Proof stale.
- Claude live verify PASS 5/5 (`review/evidence-findings-live-verify/REPORT.md`): live attestations + curation.json byte-identical to verified files; counts, tests and docs match; no test weakened. Drift guard landed 13:26 (`test_curation_json_matches_live_attestations` in `tests/test_codex_blockers.py`, 1 passed in 0.04s); gate CHECK_EXIT=0 at `/Users/nmilian/.gemini/antigravity-cli/brain/3f27bf4a-01b2-456c-a558-3e484ebff6e6/scratch/check-curation-drift-guard.log` (pytest 2937 passed/6 skipped, Node 1118 pass, Rust 37 targets ok, diff --check clean). Pi reset 13:00 (fresh session, standby).

**Open gaps recorded (do not add rules that warn or refuse valid keys)**
- Four ambiguous Pi negatives and their right-key twins (blank redraw `1.toml`, shaded count 2/5 for answer 3, blank/helper scatter wrong pairs).
- A12 cut-short curves, A13 stand-in segments, remaining number-line/shading/data-display/piecewise/unprinted/polar graph gaps, out-of-range histogram observations, per-letter claim domains.
- 3 mismatch attestation tasks (MA `7.G.B.6#surface-vs-volume`, MA `AI.A-REI.B.3#lin-backwards`, TX `§111.28(b)(5)(D)#slope-fit`) and 10 missing live attestation tasks (MA `4.MD.A.3#rect-missing-width`, TX `§111.39(c)(8)(A)` x9).
- Proof remains stale; release pending owner approval. No commits or pushes.

## Earlier checkpoint · 2026-12-22 11:18 EST

**Claude update after handoff.** `geometry-live` complete. I confirmed four live packs and CSS match v4 byte-for-byte, matrix matches ignoring trailing whitespace and reviewed.py differs only in the five intended Florida mapping removals. Claude reports 305 demonstrated, 25 rubric-only with answer box off. See `/tmp/kit-delivery.0XJfOe/review/geometry-live/REPORT.md`. Recheck both modes. I confirmed docs/k8-state-standards-engine-gaps.md still lists 301 and web/pages.js:1374 drops the entire printed note on mixed keys. Preserve the reminder to check wording and worked steps without claiming all answers were checked. Check Gemini's current edits before assigning these. Claude and Pi are on standby.

**Pi update after handoff.** Pi finished `g2-final` and is on standby. I checked `/tmp/kit-delivery.0XJfOe/pi-g2-final/ties.patch` applies and reran the cases with live runDsl. 12/17 passed. Failures were the correct pre-binned histogram, swapped scatter coordinates with and without an origin helper, wrong shaded numerator and wrong blank redraw. Next coordinator should forward this scratch patch to Gemini for adaptation with graphics fixes. Retain separate wrong pre-binned and out-of-range controls omitted from this patch. Check for relevant diagnostics since any non-ok currently passes a negative test.

Owner is switching coordinators at 2% quota. Workers remain running. This checkpoint supersedes older status below. Be the low-token coordinator. Keep [five K–12 priorities](math-delegation/k12-delivery.md) moving. Preserve the shared dirty checkout, no commits or pushes. Gemini alone edits repo code. No Lean, release gate or proof restamp. Read live pane tails and saved report slugs first.

```sh
tmux list-panes -a -F '#{pane_id} #{pane_current_command} #{pane_current_path}'
for a in gemini claude pi; do tmux show-options -pqv -t %10 "@${a}_report"; done
for p in %0 %15 %16; do tmux capture-pane -pJ -t "$p" | tail -14; done
```

%10 was Codex. Confirm current IDs. Keep only one Teacher Kit Codex pane for the kit-report helper. Recheck old %10 receipts before replacing it. Workers use `~/.agents/skills/kit-report/SKILL.md` to wake the coordinator by typing and pressing Enter separately. Notifications may arrive late. Read reports directly and independently verify consequential findings. Scratch root for paths below is `/tmp/kit-delivery.0XJfOe/`.

- **Gemini %0** has multiple queued instructions. Last saved evidence-integration READY is old. Let Gemini finish the division and evidence checkpoint, then graphics-integrity. Confirm both checkpoints actually run. Avoid duplicate prompts or simultaneous gates.
- **Claude %15** is independently checking live geometry integration and screen/print disclaimers. Look for `review/geometry-live/REPORT.md`. Last saved action-path-tests already reviewed. **Pi %16** is consolidating graphics regression tests in `pi-g2-final`, then standing by. Last saved redraw-contract already reviewed. Keep both scratch-only. Reset Pi when idle near 40% context with /new and concise context.
- **Review evidence first.** I reran `review/action-path-tests/applied/tests/test_action_paths.py` via `.venv/bin/python3 -B -m pytest -q --noconftest -p no:cacheprovider`. Four of five failed BEFORE Gemini added lesson_slots and matrix_slots. Rerun now, check positive and negative controls and pending reasons. Verify multi-action binding, no shared credit, and five Florida removals per `review/shared-task-audit/REPORT.md`. No human approval implied. Verify exact totals, both answer-box modes.
- **Division.** New WASM passed the three matrix cases (hs-ar-forms:3 sometimes, hs-cf-forms:3 always and :23 18). Retest `review/division-contract` and `review/nonzero`. Mixed real x and nonzero h could still silently exclude x=0. Gemini has the ambiguity guard request. Preserve solver holes, distinguish polynomial quotient from function equality.
- **Geometry.** Four Florida packs are now in the checkout. Approved `pi-proof-v4` scratch content and checked 12 three-page PDFs. Keep partial, teacher-judged, no machine proof credit. TX/FL corrections accepted as partial. Await live validation.
- **Graphics still open.** Gemini has pointers to `review/graphics-current`, `review/graph-tests`, and Pi's data/shading work. Forward consolidated `pi-g2-final` after review. Known failures include swapped data, missing points/steps, incorrect histogram binning and shaded counts. Use `/tmp/kit-hist-follow.xo6X4e/rebinned-{right,wrong}.toml`. No dedicated redraw field. Use `pi-redraw-contract/blank_redraw.toml` and my negative `/tmp/kit-target.nXD4Yd/1.toml`. Preserve unchanged source diagrams. Avoid guessing intent from English. Graph sampling can warn only. Exact contradictory asymptote lines should fail.
- **No current green gate established.** Last diff check flagged trailing whitespace in tests/verification/hs-cf-forms.tsv line 3, already sent to Gemini. Verify skill sync, `python3 tools/check.py` and `git diff --check` after integration. Proof remains stale.

## Coordinator queue · 2026-12-22 after graph-boundaries

Texas method execution and Florida frequency interpretation match the partial claims. Pi is revising the six remaining geometry rubric issues in `pi-proof-v4`. Gemini is handling the domain and evidence blockers below with TX/FL refinements and G2/G15 queued. Check live receipts before reassigning.

Next give Gemini `review/graph-boundaries/REPORT.md` and Claude's forthcoming `review/graph-tests` under the scratch root. I reproduced a clean result for an unexplained cubic stub and a false path, and identical warnings for correct and wrong asymptote pairs. Prioritize exact unordered line matching. Keep legitimate clipping and helper lines. The scratch prototype samples 96 positions and scans unrelated prose for domains. Treat sampling as a warning heuristic only. Its reported gains are experimental, with three wrong keys still passing and three correct keys warned. No graph-boundary change has been integrated at this checkpoint.

## Coordinator correction · 2026-12-22 after post-integration review

**Hold signoff.** Direct division passed but storing a quotient with `let` loses excluded values. I reproduced wrong acceptance in m1 and m8 and wrong rejection in m13 via `node src/check_answers.mjs` on files under `/tmp/kit-delivery.0XJfOe/review/post-integration/dc/toml`. The MA missing-width prompt supplies the requested equation. The remaining 164 automated records (37 MA, 69 TX, 58 CA) all had the same generic note at inspection. Treat review quality as unverified until task-specific evidence is available. Shared wording alone cannot establish whether a review occurred.

Gemini received these corrections queued after A4/A5. Check that the queue was consumed before relying on a green run. Claude is independently reviewing TX/FL and evidence examples in `review/action-audit`. Pi continues geometry-v3.

## Coordinator checkpoint · 2026-12-22 10:36 EST

All three workers reported and were reassigned. Their previous reports stay in tmux until replaced. Confirm pane IDs and task slugs before prompting. The scratch root is `/tmp/kit-delivery.0XJfOe/`. Keep the five [K–12 priorities](math-delegation/k12-delivery.md) open until verified. No commits, pushes, release proofs or restamping. Keep existing local changes.

- **Gemini %0, action-integration** owns repo edits. Integrate Pi's seven selective patches in `pi-action-fixes` for Texas method execution and Florida interpretation. I checked applicability and reran both pack checkers. Seven numerical keys passed, eight responses need teacher judgment. Check Texas method selection separately. The printed-key change below leaves the blanket screen claim in `web/view.js` lines 45, 73 and 193. Gemini was asked to fix it and run the dual-mode checks, skill sync and normal repository gate. Ask for log evidence.
- **Claude %15, post-integration** independently checks evidence for the 22 Massachusetts automated reviews, A1–A3 and grading regressions. See `review/post-integration/REPORT.md` once ready. Inspect any alleged review provenance independently. No human approval implied.
- **Pi %16, geometry-v3** started a fresh session and is revising four Florida teacher-judged geometry packs after `review/geometry-v2/REPORT.md`. Check the new student and key PDFs, all eight matrix rows and coverage disclosures before integration. Keep Pi and Claude repo-read-only.
- **Verification**. Earlier coordinator log `/tmp/kit-live-check.DwWbt5` failed five tests during active edits. Gemini reports a later green gate below. I independently verified the current checker rejects both the incorrect continuous interval and the excluded root 4, and accepts the correct split interval in `review/domain-controls/toml`. Recheck the final gate after new patches. Lean remains stale.
- **Notifications**. All three workers successfully woke Codex %10. On narrow panes the shared kit-report helper uses shortened notifications. Check the saved reports and live panes as described below. Older pause and assignment snapshots are historical.

## `evidence-integration` + A1–A3/B + `web/pages.js` Open-Key Disclaimer + Engine Fixes — DONE (`READY evidence-integration`)

- **Status:** **READY FOR INDEPENDENT REVIEW.** `CARGO_INCREMENTAL=0 python3 tools/check.py && git diff --check` PASSED (**exit 0**, `4m33s`). Dual-mode focused pytest passed cleanly (`KIT_ANSWER_BOX=0`: `158 passed, 5 skipped, 3 deselected`; `KIT_ANSWER_BOX=1`: `163 passed, 3 deselected`). **Proof STALE; `--release` PENDING.** No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, proof restamping, `git add`, `git commit`, `git push`, or `git reset`. Local and unstaged.
- **Landed in this integration:**
  - **Engine & proof fixes:**
    - `math-engine-schema/src/proof.rs` (`web/test/proof_reasons_dsl.test.mjs`): bound affirmative premises to actual involved lines/transversal/segments/points; negated/unrelated facts return `look`; figure-fact `look` safeguard intentionally preserved. Updated the 11 proof fixtures in `tests/test_consolidation_contracts.py` (`test_teaching_verification_pairs_native_and_wasm`) to state their `Given` premise explicitly (closing the 5th failure from `/tmp/kit-live-check.DwWbt5`).
    - `math-engine-schema/src/words.rs`: G4/contract-check fixes — skipped complex/imaginary roots (`cube`, `complex`, `every`), scoped principal-root guard away from lists/classify/ties/polar pairs/multi-radical prompts, replaced blunt global keywords/`SkipOther` with exact numeric inequality filtering, sentence-scoped attribution/inclusive wording, and variable/question-scoped physical nonnegativity.
    - `math-engine-grader/src/{lib,algebra,structured}.rs`, `tests/fixtures/k8/MA.6.AR.3.4.toml`, `responses.tsv`: removed `is_unevaluated_integer_fraction` veto (all 3 paths incl. labelled keys), removed `asks_solve_for_var` / `"standard form"` / literal-isolation / non-isolated inequality shape blocks, scoped Path 4c `asked_variable_in_prompt`, added currency/degree/percent guard in Path 4e, enabled equivalence checking for `Structured::Inequality`, refused `÷`/`\div`, and added explicit `response = { kind = "fraction", simplified = true }` on `MA.6.AR.3.4 non-protein`.
    - G6 opt-in equation forms (`point_slope` & `center_radius`) across `math-engine-core`, `math-engine-schema`, `math-engine-grader`, and `src/pack_file.py`; default equivalence preserved when `response` is absent.
    - Domain-controls `/` denominator-exclusion preservation (`math-engine-dsl/src/{builtins,eval}.rs`, `tests/certified_paths.rs`): added `"Equation"`, `"Inequality"`, `"solve_ineq"`, `".where"` to `CALCULUS`; shared `solve_inequality` for both `solve_ineq` and `.where`.
  - **5-patch 4-state evidence stack + A1–A3 + Section B scope fixes:**
    - Applied approved stack in order (`integration/v2/accepted.patch`, `v3/ca-a-rei-6.patch`, `v3/fl-dp-semantics.patch`, `pi-delta/ca-4MD3.patch`, `pi-delta/tx-111-47c4E.patch`); trailing tabs stripped; SymPy oracle extended (`tests/k8_oracles.py`).
    - **A1 (`CA 4.MD.3`) & A2 (`MA 4.MD.A.3`):** converted `missing-width` / `rect-missing-width` to `open = true` rubric tasks (asking for unknown-factor multiplication equation & multiply-back justification), removed their `responses.tsv` rows, dropped `multiply` from CA `4.MD.3` `routes.tsv` & `bound`, removed generic multiplication / tautological `polygon.area` proof credit, and tightened CA matrix row 26.
    - **A3 (`tools/standard_audit/contract.py`):** added `REQUIRED_AUTOMATED_ASPECTS = frozenset({"prompt_matches_action", "form_matches_prompt"})` (plus `"rubric_criteria"` for open tasks) in `attestation_status`; replaced all 22 MA `evidence-gate` / `["loads"]` records with real action-verified automated alignment records (`curriculum-alignment-audit-2026-12-21`, `pending_human`), refreshed CA (`4.MD.3`, `S-ID.2`) and TX (`§111.41(c)(11)(D)`) hashes, and added negative controls in `tests/test_codex_blockers.py`.
    - **Section B:** added `"convention": "exclusive"` on MA `AI.S-ID.A.2` `"compare spreads"`, clarified CA `S-ID.2` single-data-set outlier scope, updated CA `G-GMD.3` matrix rows (lines 40–43) to distinct operands, renamed TX `§111.5(b)(6)(C)` matrix label to `"Rectangle area (whole-number sides)"`, trimmed TX `§111.41(c)(11)(D)` `scope`, added optional `coverage` to `reviewed.py` `entry(...)` and set FL `MA.912.GR.2.5` to `coverage="partial"` with separate `draw the transformed figure` / `draw the preimage` requirements, and updated `tests/verification/hs-gr.tsv:12` prompt.
    - Updated `tests/test_example_contract.py:363` (`sorted` → `set` for `MA.912.NSO.3.8` `add-sub-pair`), `tests/test_evidence_bypasses.py` CA counts (`13`/`12`), and `docs/k8-state-standards-engine-gaps.md`.
  - **Open-key disclaimer fix (`web/pages.js:1374`, synced to `plugins/teacher-kit/scripts/web/pages.js`):**
    - Suppressed the universal `confirmed` claim (`"Every answer on this key was worked out by a program..."`) whenever any task or multipart sub-part in the pack is `open: true`, keeping `WORDS`/`wordsFor` unchanged and preserving `confirmed` on fully checked keys across `en`, `es`, `both`, and custom languages (`ht`). Added focused regression tests in `web/test/pages.test.mjs` (`141/141` pass across `pages.test.mjs` + `several.test.mjs`).
    - Minor note: screen-only `.kit-sheet-note` (`keyNote` in `web/view.js`, hidden in print) was left untouched.
- **Verification & hashes:**
  - `CARGO_INCREMENTAL=0 python3 tools/check.py && git diff --check` (**exit 0**, `4m33s`): `sync_skills.py --check` PASS (`79 files in place`), `build_wasm.py --check` PASS, Rust **37 suites / 782 passed / 0 failed / 0 ignored**, Python (`-m "not browser"`) **2,925 passed / 6 skipped / 0 failed** (`203.16s`), Node **1,112 passed / 0 failed** (`42.45s`).
  - Dual-mode focused pytest (`example_contract`, `standards_alignment`, `framework_evidence`, `standard_audit`, `codex_blockers`, `evidence_bypasses`, `verification_matrix`, `grader_correctness`, `repo_lints`, `consolidation_contracts`): `KIT_ANSWER_BOX=0` **158 passed, 5 skipped, 3 deselected** (`361.86s`); `KIT_ANSWER_BOX=1` **163 passed, 3 deselected** (`404.79s`).
  - **Live 5-framework totals (both `KIT_ANSWER_BOX=0` and `1`; 0 case failures, 0 mismatches, 0 stale reviews, `human_reviewed=0` everywhere):**
    - `us-fl.best-math-2025` (no recorded review / no attestations file): `citable=1126, entries=635, reviewed=635, demonstrated=301, partial=188, executed=280, proof_linked=280, rubric_only=21, planned=334, rubric_defined=208, automated_reviewed=0, pending_human_review=301, human_reviewed=0, key_verified=280, problem_form_verified=301`; `box=0: graded=0, form_verified=0`; `box=1: graded=275, form_verified=47`; matrix `cases=2126, align={aligned:3, structured:3, human_reviewed:0, rubric:111, unverified:2012, failed:0}`.
    - `us-fl.early-learning-math-2017`: `citable=23, entries=23, unrouted=23, unreviewed=23`; matrix `cases=0`.
    - `us-ca.ccssm-2013`: `citable=507, entries=507, routed=23, supported=20, quarantined=1, reviewed=13, demonstrated=13, partial=12, executed=12, proof_linked=12, rubric_only=1, rubric_defined=12, automated_reviewed=13, human_reviewed=0`; `box=1: graded=12`; matrix `cases=47, align={aligned:37, structured:37, human_reviewed:0, rubric:10, unverified:0, failed:0}`.
    - `us-ma.frameworks-math-2017`: `citable=823, entries=823, routed=23, supported=19, reviewed=10, demonstrated=10, partial=8, executed=8, proof_linked=7, checked_unproved=1, rubric_only=2, rubric_defined=7, automated_reviewed=10, human_reviewed=0`; `box=1: graded=8`; matrix `cases=29, align={aligned:24, structured:24, human_reviewed:0, rubric:5, unverified:0, failed:0}`.
    - `us-tx.teks-math-2025`: `citable=1096, entries=1096, routed=27, supported=22, reviewed=18, demonstrated=18, partial=15, executed=15, proof_linked=13, checked_unproved=2, rubric_only=3, rubric_defined=17, automated_reviewed=18, human_reviewed=0`; `box=1: graded=15`; matrix `cases=46, align={aligned:33, structured:33, human_reviewed:0, rubric:13, unverified:0, failed:0}`.
  - **SHA-256 hashes (source == bundled):**
    - `web/wasm/math_engine.wasm`: `d3428c0a989d94ad28a82de059b199dab93e999d985210a33967a9aac281f275`
    - `web/wasm/math_grader.wasm`: `b40e85468031101420f2229dc1b503b170c08f69f19101c9513274e16f961540`
    - `web/core.js`: `dc272c24aa26d6088f039055916dcdaa6322d84a15ba127ac867fa3b77dd950b`
    - `web/pages.js`: `3fd9769e82409fe3d3f52318140e52b524e8b50afb221710cd78ccf22b7c78c9`
    - `rust/target/debug/math-engine`: `46b81e05cce92c63b57e1d1912484559898aeaf17df987cda85ecab65312ff70`
- **Retired expectations, deferred work & untouched files:**
  - Old **330/337** QA harness score is **retired** as acceptance; QA B expectation conflicts (`arith unevaluated` `96/2`, `unreduced isolated`, prompt-word form checks) are withdrawn per `/tmp/kit-delivery.0XJfOe/review/{contract-check,grader-boundaries}/REPORT.md`. Figure-fact `look` safeguard in `proof.rs` intentionally preserved.
  - **Deferred to Pi (not edited in this pass):** A4 (`TX §111.39(c)(8)(A)`), A5 (`FL MA.912.DP.3.1`), and all Pi geometry drafts (`pi-proof-v2` / `pi-proof-render`).
  - **Untouched:** `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`).

## Live coordinator handoff · 2026-12-21 23:11 EST

**Quota handoff. Workers still running.** This section supersedes older status and pause instructions. Keep the five priorities in [K–12 delivery](math-delegation/k12-delivery.md) moving. No commits or pushes. Shared dirty branch `rust-checks-skill` at `1568e6c`. Preserve concurrent edits. Read pane tails as well as receipts before assigning work.

1. **Gemini %0** owns repository changes. The saved visual-concurrent-writes BLOCKED report predates resumed work. Check actual progress, especially queued messages. Coordinator ran `python3 tools/check.py` during edits, log `/tmp/kit-live-check.DwWbt5`. Skill sync and WASM hash passed, pytest has failures. Triage the final failure list with Gemini. Recheck both answer-box modes, sync via `python3 tools/sync_skills.py` and run the normal gate after integration. Avoid duplicate suites, Lean, release gates and proof restamping.
2. **Claude %15** finished geometry review. Next give Pi B1–B4 and matrix corrections from `review/geometry-v2/REPORT.md` after the action fixes and context reset. I confirmed GR.1.4 gives away the first proof and GR.1.1 permits circular reasoning. GR.1.5 is isosceles, so the feet are inside, but base lengths alone do not justify that step. State point order explicitly. Check omitted theorem disclosures. **Pi %16** is drafting TX and FL corrections in `pi-action-fixes`. Scratch paths here are under `/tmp/kit-delivery.0XJfOe/`. Both workers are repo-read-only. Reset Pi with /new while idle before 40% context (last ~32%), verify reset and supply fresh context.
3. **Standards**. The 21 partial additions landed in the working tree. Do not quote coverage totals yet. I confirmed A1–A5 in `review/live-coverage/REPORT.md`. Gemini owns CA/MA missing-width proof overcredit and the 22 MA loads-only automated reviews. Require real action evidence. Pi owns TX four worked methods and FL joint/marginal interpretation plus labeled tables. Independently review patches before Gemini integrates. Preserve human review requirements. Check section B too.
4. **Geometry drafts are separate and unmerged.** Compare `pi-proof-v2` with `pi-proof-render` overlay. Four Florida GR.1.1/1.3/1.4/1.5 packs, 16 teacher-judged tasks, 8 proposed matrix rows. Student PDFs showed all 17 blanks across four three-page worksheets. All four teacher keys falsely claim every answer was checked by a program. Gemini has a queued fix for web/pages.js around line 1374. GR.1.1 key page 4 contains only benchmark and footer text despite Pi's report. Reprint after correction before approving. Avoid a fixture-specific styling workaround if unnecessary.
5. **Engine**. Retire the 330/337 score. See `review/contract-check/REPORT.md` and `review/domain-controls/REPORT.md`. Retest real serialized results for equivalent forms without response, explicit required forms, root selection, complex and radical warnings. Recheck s1_slash_wrong_key and s1_slash_right_key in domain-controls/toml. Cancellation must exclude x=4. Verify graph and proof-premise regressions before closing the five priorities.

The coordinator is %10. Use the recovery commands below. Check @AGENT_report, @AGENT_pending_wake and @AGENT_last_wake. The local kit-report helper now shortens fixed announcements for narrow panes and sends Enter separately. Pi and Claude woke Codex successfully, including the shortened Claude announcement. Gemini narrow delivery still needs live confirmation. If a report was missed, read it directly. Do not interrupt workers for quota rollover.

## Coordinator takeover · 2026-12-21 · Resumed by owner

**Active assignments supersede the pause snapshot below.** The owner authorized [all five K–12 workstreams](math-delegation/k12-delivery.md). Gemini owns engine integration, starting with `key-plots` and `integrity`. Pi in window 6 coordinates four-state writing under `evidence-batch1`. Claude owns independent `acceptance-review` and batch review. Coordinate using the live panes and report slugs before dispatching. Keep this handoff local and unstaged.

### Your job

Act as the low-token meta-prompter. Prioritize, give bounded assignments, independently reproduce consequential findings and report short verdicts. Gemini owns integration. Claude and Pi test independently in separate scratch directories. Treat every report as evidence to verify. Avoid overlapping edits and repeated full runs.

The target is K–12 teacher-authored exercises with fast local verification. Start from a benchmark and a student action. Keep the existing DSL and TOML, shared Rust grading compiled to WASM, JS interaction and rendering, Python packaging. Prefer small reusable fixes. Lean is for development and release assurance. No teacher-side Lean or server. No general CAS expansion.

### Recover the team

The shared checkout is `/Users/nmilian/Projects/teacher-kit`, branch `rust-checks-skill`, HEAD `1568e6c` at pause. Many pre-existing uncommitted changes are intentional. Inspect current files and hashes before attributing edits. Preserve local work. No reset, cleanup, staging, commit or push.

| Pane at pause | Role | Last state |
| --- | --- | --- |
| `0:0 %10` | Codex coordinator | Holds report options and `@kit_pause`. Never send yourself keys. |
| `0:0 %0` | Gemini Neon, agy | Interrupted during linear locale investigation. May use Helium for independent subtasks. Last saved READY is older `equation-cleanup`. |
| `0:0 %15` | Claude | Finished `switch-method`. Independent review pending. |
| `0:6 %16` | Pi, node | Interrupted during `switch-composite` at about 30% context. Last READY is older `switch-lists`. |

```sh
tmux list-panes -a -F '#{session_name}:#{window_index} #{pane_id} #{pane_current_command} #{pane_current_path}'
for key in @kit_pause @gemini_report @claude_report @pi_report; do tmux show-options -pqv -t %10 "$key"; done
```

Confirm pane identity before sending anything. The shared worker skill `~/.agents/skills/kit-report/SKILL.md` needs exactly one Codex pane in this project. Reports belong to the old pane if the coordinator changes. Read the full scratch report when tmux truncates it. Scratch files under `/tmp` may expire. After resume, send a single-line prompt via `tmux send-keys -t "$pane" -l "$prompt"`, wait half a second, send `Enter` separately and verify with `tmux capture-pane -pJ -t "$pane" | tail -10`. Ask workers to notify via kit-report with agent, READY or BLOCKED, unique task slug and evidence path, then stop. Check task and timestamp on wake.

Keep Claude and Pi repo-read-only. Use fresh scratch directories, local assets, `python3 -B`, no installs, network, suites, proof runs or builds beyond scratch pages. Have Pi checkpoint around 40% context. When idle, save concise findings and use `/new` or `/compact` before context grows large. Verify the reset and supply the goal, constraints, evidence paths and reporting instructions again.

### Backlog recorded at pause

1. **Gemini — finish linear decimal grading.** Inspect current diffs before continuing. Reproducer in `/tmp/kit-linear-comma.J75iU2/{REPORT.md,packs/comma.toml}`. With Spanish decimal comma enabled, `2x<=-2.5` accepts endpoint `-1,25` and solution `x<=-5/4` but rejects `x<=-1,25`. It accepts `x<=-1.250` for −5/4 while the endpoint reads −1250. The printed model `1,5x+2=5` is rejected. Codex reproduced in native CLI and WASM. Inspect `rust/crates/math-engine-grader/src/{numbers,structured,lib}.rs`. Use existing number marks on numeric tokens inside linear solutions and models. Preserve exactness and grouping, avoid global punctuation replacement and guessing by correctness. Test wrong values, EN controls, fractions, model and ray consistency through CLI and shipped WASM.
2. **Pi — finish the interrupted composite test.** Partial files in `/tmp/kit-switch-composite.icVbFy`, no final report. Use the same pack with EN `x<=-5/4` and endpoint `-1.250`. Switch to ES. Change only ray direction or openness and restore it, then separately edit only the solution. Check whether the untouched endpoint moves, gets reinterpreted or costs a try. Compare with no edit. The input handler in `web/onscreen.js` appears to retag the entire box. This is a hypothesis. Send a minimal confirmed failure to Gemini.
3. **Coordinator — review Claude before assigning more.** See `/tmp/kit-switch-method.5J9Ltm/REPORT.md` and raw logs. Claude reports the real bilingual ma8_ar2 method hides on switch, restores on return and stays hidden after edits or clearing, with no unearned disclosure. Verify before closing. Reserve Claude for adversarial checks of Gemini's fix.
4. **Integration.** Focused browser tests were retried. Verify actual outcomes. The previous full pass for equation cleanup does not certify later work. Have Gemini sync via `python3 tools/sync_skills.py`, rebuild affected WASM, check bundled copies, run targeted browser tests with `KIT_ANSWER_BOX=1` and run `python3 tools/check.py` once on the integrated tree. Record exit status and remaining gaps here. Proof is stale and release pending. No Lean, lake, proof, release, if-stale, restamping or long reproduction runs without explicit owner approval.

### Already reviewed

- Print follow-up in `/tmp/kit-print-followup.uHe1MB/REPORT.md`. Bilingual ties key now fits six pages with both disclaimers intact. Student pagination and aquarium one-per-page control preserved.
- Switch lists in `/tmp/kit-switch-lists.itvJSh/REPORT.md`. Both language orders preserve unchanged work without charging tries and restore prior verdicts. Mixed-language button names in notices are minor copy polish. Reviewed versions include `web/onscreen.js` cb4960f1 and grader WASM a2445778. Match serialized results by problem ID, since multipart items can change order.
- Multipart hints are intentionally shared by the parent. The garden fixture has a misplaced fence hint for area, no demonstrated answer leak. No schema expansion planned.

## `forms-capabilities` (G6, G8, G9, G10, G11, G13, G14) — DONE (`READY forms-capabilities`)

- **Status:** Phase 2 verified (**330 PASS / 2 `needsApi` FAIL / 5 honest UNPROVEN** out of 337 independent QA cases, up from baseline **140 / 136 / 61**). **Proof STALE; `--release` PENDING.**
- **Binaries (SHA-256):**
  - `web/wasm/math_engine.wasm` (`4108.4 KB`): `8f4ed9731396...` (exact hash recorded at final gate)
  - `web/wasm/math_grader.wasm` (`1746.8 KB`): `813476e0bf09...`
- **`accept.py A B C` (`scratch/accept_3/verdicts.tsv`):**
  - `G3`: **43 / 43** PASS
  - `G4`: **45 / 47** PASS, **0** FAIL, **2** UNPROVEN (`G4 minus form dropped wide`, `G4 two thirds dropped` — honest refusals in `Equation::solvedFor`, principal-root API preserved)
  - `G5`: **34 / 34** PASS
  - `G8`: **32 / 32** PASS (incl. `g8 log irrational` algebraic verification after `satisfies_domain`)
  - `G10`: **30 / 33** PASS, **0** FAIL, **3** UNPROVEN (all 3 emit `"Between ... this function breaks off, where ... is 0"`, incl. `1/cos^2 x` and `sec x tan x` across `π/2`, `1/√(1-x²)` over `0..2`)
  - `G11`: **34 / 34** PASS (incl. typed `Structured::Inequality` accepting `|50 - L| <= 1/2` for `|L - 50| <= 0.5`)
  - `G12`: **28 / 28** PASS
  - `G14`: **33 / 33** PASS
  - `G6/G9`: **51 / 53** PASS, **2** FAIL (`point slope form` and `circle form` — explicitly `needsApi` per `B/CONTRACT.md`, no unsolicited schema syntax added)
- **Next:** Phase 3 (Visual workstream in `web/core.js`: cubic line exact substitution closing `/tmp/kit-cubic.QnOFpb/wrong.toml`, G1 nonpolynomial printed graphs incl. `log_2_x_2_wrong.toml`, G7 asymptote/axis beside curve, G2 number lines/shaded bars/labelled data, G15 step/piecewise open/closed ends) -> Phase 4 (`tools/check.py` final gate).

## `integrity` (G3, G4, G5, G12) + Worker Integrations (G8, G9, G10, G11, G13, G14) — DONE (`READY integrity`)

- **Status:** Phase 1 `integrity` verified and ready for review; Helium Workers 1 (G9/G13), 2 (G10/G14), and 3 (G8/G11) integrated and passing Rust workspace tests. **Proof STALE; `--release` PENDING.** No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup.
- **Binaries (SHA-256):**
  - `web/wasm/math_engine.wasm` (`4097.3 KB`): `6eb207cc103977edcf3b3dd41de1a6dbb77d686e8237be600ce5fa6db99ebaa4`
  - `web/wasm/math_grader.wasm` (`1703.2 KB`): `fe04fc1f44b49072e0b86ce6cd81ae1d52f81a244c3a28df1f1d539a7f3764aa`
  - `rust/target/debug/math-engine`: `824a6f738047140445206659b62180622bfd021a968d18ccbe5f0ab0721434f0`
- **Implemented:**
  - **G3 (`words.rs`):** multi-word & comma-grouped rounding places (`ten thousand`, `hundred thousand`, `10,000`, `100,000`, `ten million`, `ten-thousandth`, `hundred-thousandth`, Spanish `decena/centena de millar/mil`), `"to the <place> place"` without `"nearest"`, and `"nearest one <noun>"` guard.
  - **G4 (`words.rs`, `steps.rs`):** unwrapped 0-degree `Value::Poly` and exact/radical RHS in `single_equation_solution`; extended `solutions()` for `x^(p/q) = c` (even/odd & odd/even) and simple `\sqrt{poly} = poly`; enforced stated sign/domain/one-solution/principal-root restrictions instead of skipping checks; kept bare `"less"` (`"Show less work"`) and `"is not"` restrictions honest; preserved `Equation::solved_for` principal-root semantics.
  - **G12 (`words.rs`):** structural multiplicative & additive comparison direction from reference noun `<O>` after `as`/`than` (incl. `twice`, `times more than`), flagging wrong-direction multiply/divide AND additive errors, and two-step `"how much taller"` without bogus `"difference is 2"` advice.
  - **G5 (`proof.rs`, `verify.rs`):** `FigureGeom` exact rational verifier, sound `TextGeom` (`on_side`, `midpoint`, `between`, `perps`, `adjacent_pairs`, `parallel` + `corresponding`/`alt_int`), multi-variable linear substitution in `follows_from` (Pass 3 for Pythagorean `c*(x+y) = c*c` vs `2*c^2`), `similarSides` proportional-sides check, structural vertical-angle & ray-coincidence hard FAILs (never infers rays coincide from angle names alone), algebraic equation extraction in `statements_in_text`, and Spanish filler-stripped vertical check.
  - **Integrated Helium workers:** G9 (`math-engine-grader/src/{numbers,structured,lib}.rs`), G13 (`src/privacy_scan.py`, `tests/test_privacy_scan.py` 16/16), G10 (`math-engine-dsl/src/integration.rs`), G14 (`math-engine-dsl/src/eval.rs` `ExactVector` method dispatch), G8 (`math-engine-dsl/src/polynomial.rs`), G11 (`math-engine-core/src/region.rs`, `math-engine-dsl/src/eval.rs`).
- **Verification:**
  - `CARGO_INCREMENTAL=0 cargo test --manifest-path rust/Cargo.toml`: all 5 crates passing (core 287/287, dsl 19/19 suites, grader 8/8+1/1+5/5, schema 41/41+45/45 verify, wasm 5/5).
  - `node --test web/test/guards.test.mjs web/test/reasons.test.mjs web/test/proof_reasons_dsl.test.mjs`: **42/42 passed**.
  - `uv run python -m pytest -q tests/test_privacy_scan.py`: **16/16 passed**.
  - `accept.py A` (`scratch/accept_A3/verdicts.tsv`): **150 PASS / 0 FAIL / 2 UNPROVEN** (`G3 43/43`, `G5 34/34`, `G12 28/28`, `G4 45/47`). The 2 UNPROVEN rows (`G4 minus form dropped wide`, `G4 two thirds dropped`) fail honestly in `Equation::solvedFor` (principal-root API preserved).
  - Prior full `accept.py A B C` baseline (`scratch/accept_1`): **296 PASS / 34 FAIL / 7 UNPROVEN** (up from 140/136/61): `G8 29/32`, `G10 28/33`, `G11 33/34`, `G14 33/33`, `G6/G9 29/53` (next).
- **Next:** Phase 2A (close remaining G8/G10/G11 C rows), Phase 2B (G6 required forms & G9 false-credit fixes), Phase 3 (cubic line exact substitution + G1/G7/G15/G2 in `web/core.js`), Phase 4 (final `tools/check.py` gate).

## `key-plots` (D2/D3) Fixed & Verified — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py && git diff --check` PASSED (`task-7246`, **exit 0**, `5m1s`). No Rust/WASM changes were needed; WASM hashes unchanged. No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup.
- **Implemented:**
  1. **`web/core.js`** (synced to `plugins/teacher-kit/scripts/web/core.js`):
     - `fromEngine`: decodes `structured` `sequence`/`set` values into `List` so `AnyOrder([Point(...), ...])` and `Set([Point(...), ...])` are checked by `severalPoints` instead of returning `undefined`.
     - `keyChecks`: passes `kept` into `keyTies(problem, answered, kept)`.
     - **D2 (points, independent of count):** added `pointLabel`, `samePoint`, `parsePointText`, `keptPoints`, `sheetEndpoints`, `isHelperPoint`, and `pointOnAnyLine`. Multi-point answers perform exact multiset matching over ALL added plotted points: wrong/extra points emit `notes` (FAIL), duplicates emit `notes` (FAIL, naming omitted corners), partial plots emit `doubts` (`look`), while legitimate helpers (labelled origin `[0, 0, "O"]`, `kept` points, labelled worksheet segment vertices alongside full answer, and existing worksheet points) remain `ok`. Single-point answers with multiple added points catch wrong unlabelled points (FAIL), duplicate answer points (FAIL), and unverified extra points (`look`) while preserving helper points on drawn lines.
     - **D3 (unified lines & curves):** removed the old `curves.length === 1` split from `plotTies` (leaving `shade`/`checkShadedRegion` intact) and checked all newly added `lines`, `poly`, `fn`, and `relation` curves together via `checkGraphItem`, `polyOfExpression` (handling `F`, `Poly`, and constant-denominator `Rational` so `2x + 1.000001` vs `2x + 1` is caught exactly), `equationOfText`, `curveSpan` (clamping `[from, to]` via Rust `plotNumber`), and `supportedGraphsFor` (`text`/`solution`/`key_steps`/`look_for`/`kept`/`given`). Zero matching items -> FAIL; multiple items with `>= 1` match and unsupported extras -> `look` (naming the extra graph, e.g. `y = x`); piecewise/semicircle/companion/kept/existing worksheet curves remain `ok`.
  2. **Tests:**
     - [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs): table-driven D2 and D3 tests covering all positive, negative, duplicate, partial, `AnyOrder`, kept-helper, tiny-shift, piecewise, semicircle, companion, and vertical-asymptote controls.
     - [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py): `test_key_plots_d2_d3_rendered_pack_contracts` exercising `node src/check_answers.mjs` and `node src/check_answers.mjs --page` end to end.
- **Verification:**
  - **D2/D3 repro probes (`/tmp/kit-engine-depth.7Qd2Mk/probes/`):** `fig_points_right` `ok` (`rc=0`), `fig_points_one_off` `FAIL`, `fig_points_one_wrong_stated_nums` `FAIL`, `fig_points_three_one_extra_wrong` `FAIL`, `fig_points_dup_one_point` `FAIL`, `fig_points_one_only` `look`, `fig_points_none` `ok` (`rc=0`), `fig_line_two_curves_one_wrong` `look` (names `y = x`), `fig_line_two_lines_one_wrong` `look` (names `y = x`, not accidental `5`).
  - **Repo-wide sweep:** 368/368 existing fixture & sample packs OK, **0 false alarms** (3 non-pack lesson plans excluded: `samples/aquarium-surface-and-volume/plan.toml`, `samples/trig-first-look/plan.toml`, `tests/fixtures/example_plan.toml`).
  - **Additional control assessed (`/tmp/kit-k12-challenge.OFa17t/florida/toml/log_2_x_2_wrong.toml`):** Confirmed it asks `"Graph \(y = \log_2 x + 2\). What is y when x is 1?"` with scalar `answer = "2"` and `key_figure` curve `log2(x) - 2`, returning `ok`. Documented as **residual G1** (outside D2/D3): because the answer is scalar (`2`), `keyTies` does not compare the curve against the answer, and `keyGraphDoubts` -> `printedIn` (`web/core.js`) only extracts polynomial printed graphs (`polyOfSide`), skipping logarithmic/nonpolynomial printed graphs; sampling alone also cannot prove functional equality (queued for G1/G2/G7/G15 picture agreement).
  - **Sync & parity:** `uv run python tools/sync_skills.py` synced `plugins/teacher-kit/scripts/web/core.js` (`cmp` OK); `tools/build_wasm.py --check` passed.
  - **Integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py && git diff --check` (`task-7246`, exit 0, `5m1s`):** Rust **37 suites / 758 passed / 0 failed**, Python **2,921 passed / 6 skipped / 0 failed** (`226.96s`), Node **1,107 passed / 0 failed** (`45.46s`).
- **SHA-256 hashes:**
  - `web/core.js`: `aeda5a32af07330e5ad91b19708b7b1752516fddaab62d8e6de13495c684c2c3`
  - `web/wasm/math_engine.wasm`: `c7cad425b5852932ce3e196f46baf417422606c95d283adcc9148311660a2f57` (unchanged)
  - `web/wasm/math_grader.wasm`: `0dd8150e356be7e641d67364d8964296cf898fc42a42dc4bcaec73859e2cc436` (unchanged)
- **Untouched:** `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`).

## `result-identity` (D1) Fixed & Verified — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py && git diff --check` PASSED (`task-7106`, **exit 0**, `5m8s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run. No figure changes were made.
- **Implemented:**
  1. **Rust schema enforcement** ([verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs)):
     - Extracted `example_result_ids(pack)` (single source of truth for `"example"` / `"example2"`) and reused it in `expected_result_ids(pack)`.
     - Added `validate_unique_result_ids(pack, dup_problem_ids, errs)` called from `validate_single_pack_schema` (runs on every version via `with_version` and every `check_one`): rejects collisions between problem IDs / generated multipart IDs and active worked example slots, as well as duplicate generated result IDs (e.g. direct-JSON `p1` + `p1.a`).
     - Hardened `check_result_identities` to fail if any expected ID appears `> 1` time even when called directly without `validate_single_pack_schema`.
     - Hardened `check_pack_with` (multi-version branch) to reject duplicate non-`words` result IDs after combining versions (e.g. direct-JSON `"p1 (version B)"`).
  2. **Python author-facing validation** ([pack_file.py](file:///Users/nmilian/Projects/teacher-kit/src/pack_file.py)):
     - Added `_example_result_ids(pack)` reusing `_examples(pack)` and rejected `pid in example_ids` at `problem[{pid}].id` for actual collisions only (ordinary, multipart, and versioned). Legitimate noncollision IDs (`example = false` + `example`/`example2`, single `[example]` + `example2` single/multipart, two `[[example]]` + `example3`) remain allowed.
  3. **Page defense-in-depth** ([view.js](file:///Users/nmilian/Projects/teacher-kit/web/view.js)):
     - `KitView.page` now checks for duplicate non-`words` result IDs in `checks` and marks `status: "failed"` if any repeat.
  4. **Tests** ([lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/lib.rs), [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py)):
     - Rust: `unique_result_ids_reject_example_and_generated_collisions_without_false_refusals`.
     - Python/CLI/WASM/`--page`/`view.js`: `test_result_identity_collisions_blocked_and_noncollisions_allowed`.
- **Verification:**
  - Build & sync: `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli` PASS; `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py` PASS; `uv run python tools/sync_skills.py` PASS (`79 files in place, 3 of them changed, 0 removed`).
  - Live schemas (`src/pack_file.py --schema`, `src/lesson_plan.py --schema`) PASS; `cmp` confirmed `pack_file.py`, `view.js`, `math_engine.wasm`, and `math_grader.wasm` match `plugins/teacher-kit/scripts/...`.
  - Direct D1 repro (`/tmp/kit-engine-depth.7Qd2Mk/probes/`): `coll_p9.toml` passes (`status="ok"`, prints `"There are 5 groups of eggs."`, never `"8 groups of eggs"`); `coll_example.toml` refused (`problem[example].id: Problem example: the id 'example' collides with the worked example. Use another id such as "p1".`).
  - Focused: `math-engine-schema` **38/38** (`0.25s`), `test_result_identity_collisions_blocked_and_noncollisions_allowed` **1/1** (`1.18s`), Node `pages`+`math_engine_wasm` **127/127** (`172.98ms`).
  - **Full integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py && git diff --check` (`task-7106`, exit 0, `5m8s`):** Rust **37 suites / 758 passed / 0 failed / 0 ignored**, Python **2,920 passed / 6 skipped / 0 failed** (`218.07s`), Node **1,105 passed / 0 failed** (`43.18s`).
- **Sizes & SHA-256 hashes:**
  - `web/wasm/math_engine.wasm`: `4,063,997` B (`+5,656` B vs `linear-locale`), `c7cad425b5852932ce3e196f46baf417422606c95d283adcc9148311660a2f57`
  - `web/wasm/math_grader.wasm`: `1,731,513` B (unchanged), `0dd8150e356be7e641d67364d8964296cf898fc42a42dc4bcaec73859e2cc436`
  - `rust/target/debug/math-engine`: `40,967,104` B (`+105,968` B vs `linear-locale`), `60ad64923d8fc0587347dbfc9264ee72ac7381894da217abaa32670b4eb7690e`
  - `src/pack_file.py`: `1b3ff3480d1ee5bc970746d85c2e4acffbfc328d9438d5fd2072094c3274db79`
  - `web/view.js`: `da4c8f8fc1ccd3906d4ad1ecc0deb3c91eb3306844e55fa78c9b505aec8358f0`
- **Untouched:** `plot.rs` (`126,934` B, `Dec 21 13:21`), `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`); staged empty.

## `linear-browser` Fixed & Verified — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** Fixed the Section 8 linear-comma Chrome test in [test_pages_in_browser.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_pages_in_browser.py) (only test & handoff edited; no Rust/JS/bundle changes).
- **Changes:**
  - Removed `waitFrame` and all 6 double `requestAnimationFrame` waits in `comma_probe`, relying deterministically on `window.KitGrader.readyPromise` (preview runs synchronously once ready) with `try/catch` recording `data-probe-error`.
  - Added `read_probe(dom, label, attrs, errors)` used by all 6 probe reads inside `test_bilingual_on_screen_preserves_work_and_selects_number_format` for clear diagnostics if `data-probe` is absent — zero retries.
  - Replaced hardcoded `[-5, 5]` in `rayAt` with `lineBounds` derived from rendered `svg.figure-line` `<text>` tick labels (`[-5, 2]`), asserting exact **`-1.25`** across `esDecRight`, `enStart`, `esSwitched`, `afterToggle`, `afterPartialEdit`, and `afterBothEdited` (plus `bounds == [-5, 2]`).
- **Verification:**
  - **5/5 consecutive fresh passes** (`KIT_ANSWER_BOX=1 .venv/bin/python3 -B -m pytest -q tests/test_pages_in_browser.py::test_bilingual_on_screen_preserves_work_and_selects_number_format`, `task-6998`): `7.58s`, `7.31s`, `7.96s`, `7.91s`, `8.25s`, 0 retries.
  - **7/7 answer-box browser tests** (`14.00s`, 0 skipped).
  - **Integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py && git diff --check`** (`task-7002`, **exit 0**, `4m33s`): Rust **37 suites / 757 passed / 0 failed**, Python **2,919 passed / 6 skipped / 0 failed** (`201.58s`), Node **1,105 passed / 0 failed** (`43.22s`).
- **Untouched:** `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale); no Lean/proof/release/commits.

## `linear-locale` & `bilingual-format` Complete — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-6960`, **exit 0**, `4m45s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **Shared Rust numeric-token locale handling** ([numbers.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/numbers.rs), [structured.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/structured.rs), [lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/lib.rs)):
     - Added `localize_numeric_tokens(text, marks)` reusing `math_engine_core::rational::{from_local, NumberMarks}` without global punctuation replacement, guessing by correctness, DSL/schema changes, or JS math.
     - Handles maximal numeric tokens including decimal comma, `{,}` LaTeX decimal commas (`1{,}5x+2=5`), space-thousands without swallowing mixed numbers (`1 1/4`, `1 250/3`), and mixed-dot rejection (`1.250.25`).
     - Wired `localize_numeric_tokens` through `read_endpoint_rational` (single read in `ray_matches`, removing the double `to_plain` + `"en"` read), `linear_grade` model checking, and `isolated` solution + un-isolated fallback grading (`2x<=-2,5` -> `"isolated"`, `2x<=-2.500` -> `"notYet"`).
     - Confirmed `/tmp/kit-linear-comma.J75iU2/packs/comma.toml`: ES `x<=-1,25`, `x≤-1,25`, `-1,25>=x`, `x<=-1,250`, `x<=-3,0`, `x=2,0`, `1,5x+2=5`, `1{,}5x+2=5`, `1,5(u-0,5)=-3`, endpoint `-1,25` all pass; ES `x<=-1.250` and endpoint `-1.250` are rejected for `-5/4` and accepted for `-1250`; ES `1.500x+2=5` is rejected for `1.5x+2=5` and accepted for `1500x+2=5`; EN and ES-no-table controls preserved.
  2. **Bilingual format selector, print rules & per-input switch protection** ([onscreen_draw.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen_draw.js), [onscreen.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen.js), [app.js](file:///Users/nmilian/Projects/teacher-kit/web/app.js), [view.js](file:///Users/nmilian/Projects/teacher-kit/web/view.js), [pages.js](file:///Users/nmilian/Projects/teacher-kit/web/pages.js)):
     - Added localized `writtenIn` switch notice in `WORDS.en`, `WORDS.es`, and `LIVE`.
     - Replaced whole-box `enteredLang` tracking with **per-`<input>`** `enteredLang` / `enteredSnapshot` (in-memory only, zero `localStorage`/`sessionStorage`). Untouched foreign inputs in composite boxes (e.g. EN `-1.250` endpoint after switching to ES, toggling `<select>`, or editing only `.typed-answer`) stay anchored to their original locale for both `previewRay` and `applyGrade` with non-penalizing localized guidance; `clearVerdict` also clears `saved[id]` verdict fields so toggling a `<select>` and switching back cannot restore a stale `Right!`.
     - Covers R2–R4 (`several_es_pack.toml` `viernes`/`impar`/`sí`/`36 lápices`), R3 (`1,5`), decimal-comma lists (`ribbon` `1,25; 3,75` & `steps` `12.500`), reversed pack orders, explicit `.kit-number-format` switching, bilingual `glance` (both orders + single-language controls), and key-only `:not(.one-per-page)` disclaimer print rules.
  3. **Tests added** ([lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/lib.rs), [test_grader_correctness.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_grader_correctness.py), [pages.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/pages.test.mjs), [test_pages_in_browser.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_pages_in_browser.py)):
     - Table-driven Rust unit test `linear_locale_numeric_tokens_preserve_exactness_and_grouping` (including `fr` space-thousands & `forecast`).
     - CLI vs shipped WASM parity test `test_linear_locale_numeric_tokens_match_across_cli_and_wasm` (24 cases).
     - Real Chrome browser tests covering `en_first`, `es_first`, `several_es_pack.toml`, decimal `1,5`, `list_es_en.toml` (`ribbon`/`steps`), `comma.toml` ES grading, and composite partial-edit / `<select>`-toggle protection.
- **Verification:**
  - `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli` PASS; `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py` PASS; `uv run python tools/sync_skills.py` PASS (`79 files in place, 2 of them changed, 0 removed`).
  - Live schemas (`src/pack_file.py --schema`, `src/lesson_plan.py --schema`) PASS; `cmp` confirmed `web/{onscreen,onscreen_draw}.js` and `web/wasm/math_{grader,engine}.wasm` match `plugins/teacher-kit/scripts/web/...`.
  - Focused: `math-engine-grader` **10/10**, `test_grader_correctness.py` + `test_tiers.py` **18/18** (`3.80s`), Node `pages`/`several`/`forms`/`student_answers` **185/185** (`256ms`), Chrome `KIT_ANSWER_BOX=1` **7/7 passed / 0 skipped** (`13.09s`).
  - **Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-6960`, exit 0, `4m45s`):** `sync_skills.py --check` PASS, `build_wasm.py --check` PASS, Rust **37 suites / 757 passed / 0 failed / 0 ignored**, Python `-m "not browser"` **2,919 passed / 6 skipped / 0 failed** (`212.41s`), Node **1,105 passed / 0 failed** (`43.15s`).
  - Hygiene: `git diff --check` clean, staged empty, zero `localStorage`/`sessionStorage` in `web/app.js` / `web/onscreen.js`.
- **Sizes & SHA-256 hashes (vs `equation-cleanup`):**
  - `web/wasm/math_grader.wasm`: `1,731,513` B (`+1,617` B), `0dd8150e356be7e641d67364d8964296cf898fc42a42dc4bcaec73859e2cc436`
  - `web/wasm/math_engine.wasm`: `4,058,341` B (unchanged), `39a725099f53a58363add11ee8e2c93b7a5ed06d5e960e871497fe90ef79af1b`
  - `rust/target/debug/math-engine`: `40,861,136` B (`+5,040` B), `cd6e2196c7beea8b5e4d6bcaea5a2b558f93abdee168ea94c70ce580a8667266`
  - `web/onscreen.js`: `5a01ddb3e847752caf2894b419923782739301f32e518465d28a7251f6787a44`
  - `web/onscreen_draw.js`: `ca3f45dc2a610a9a730dcaedb427bec4d988234f55d87e7a7693f7284b37cd2f`
  - `web/app.js`: `2a6b69bac9b65e2f0263f85dcf694f4352af981b61192085ae56ccdba2f5b1a7`
  - `web/pages.js`: `732343fede7266ff203005a172761139e3aefa8013b9a88f7793001c8dd2bbfe`
  - `web/view.js`: `5eb6966dcde93bffbb6489510683e16861ed8d8e046d4bad17a66150d0b152cc`
- **Untouched:** `rust/crates/math-engine-core/src/expression/plot.rs` (`126,934` B, `Dec 21 13:21`), `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`).
- **Remaining gaps / minor notes (unchanged policy decisions):**
  - Switch notice inserts native language button names (`"Written in Español..."` / `"Escrito en English..."`) via `page.names[lang]` (minor copy polish).
  - Returning to `both` from a single-language view preserves the last selected single-language format rather than resetting to `langs[0]`.
  - Localized `.` in Spanish two-digit decimals like `x<=-1.25` remains accepted (matching `from_local` and existing endpoint behavior), while three-digit grouping `x<=-1.250` reads `-1250` and mixed dots `x<=-1.250.25` are rejected.
  - Proof record remains stale and `--release` verification remains pending explicit owner approval.

## Earlier Gemini checkpoint · 2026-12-21

## `equation-cleanup` (Simplify-Review Candidate 1) & Print Follow-Up (D-Rubric Aligned) — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-6749`, **exit 0**, `5m52s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **Simplify-review Candidate 1 ONLY** ([expression.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression.rs)):
     - Kept `const_number_value` 100% untouched (preserves all `product`-specific signed-number & negative-denominator behavior with zero new flag combinations).
     - Extracted `reduced_int_den` (reused in `reduced_int_fraction` and `linear_division_var`, preserving bare `x/d` and `-x/d` denominator validation), reused `reduced_int_fraction` inside `linear_division_var`'s `Shape::Product` branch, extracted `var_factor_pair` (reused in `product_var_side`, `linear_product_var`, `linear_division_var`), and extracted `validate_equation_key` returning parsed `(kl, kr, isolated_var)` so `equation_form_matches` never double-parses keys.
     - Added regression controls for bare `x/d`, `-x/d`, `x/1`, `-x/1`, `x/-2`, `-x/-2`, `(-3e)/8`, `-((-3)e)/8` (kept rejected under `Shape::Neg`), `y = 4 - (-3/8)x`, `(-6)n = -24`, and `(-24/-1)n = 48`.
     - **Exact `expression.rs` line delta:** `total 2035 -> 2035 (0 net)`, **`prod 1757 -> 1737 (-20 L)`**, **`eq_slice 319 -> 299 (-20 L)`**, `tests 278 -> 298 (+20 L)`. `plot.rs` untouched (`Dec 21 13:21`).
  2. **Print follow-up & `MA.8.AR.4.2` problem 9 v2 + D-rubric alignment** ([pages.js](file:///Users/nmilian/Projects/teacher-kit/web/pages.js), [MA.8.AR.4.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.4.2.toml), [pages.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/pages.test.mjs)):
     - Added `@media print { .kit-sheet .foot { break-before: avoid; margin-top: .04in; padding-top: 0; } }` in `web/pages.js` (synced via `tools/sync_skills.py` to `plugins/teacher-kit/scripts/web/pages.js`).
     - Applied verified `candidate-problem9-v2.patch` (no coincident-line giveaway, fits one graph, marks single intersection) — never applied original `candidate-problem9.patch` — plus aligned D rubric (`"Labels the infinitely-many-solutions system D: a line drawn unambiguously coincident with A (lying on top of A); no additional verbal explanation is required."`).
- **Verification:**
  - **Old vs new golden comparison (98 rows, CLI & WASM):** **`rows=98 diffs=0`** across `product`, `slope_intercept`, `proportional`, and `ordinary`.
  - Focused: `math-engine-core` `equation_form_tests` **5/5**, `math-engine-schema` `slope_intercept_and_proportional` **1/1**, `math-engine-grader` `slope_intercept_and_proportional` **1/1**, Node `pages`/`forms`/`ties` **165/165**, `test_grader_correctness.py` **5/5**.
  - **`MA.8.AR.4.2` check & real US Letter PDF print (local MathJax `3.2.2`, `preferCSSPageSize: true`):** `pack_file --json` + CLI `pack` (`ok=True`) + `check_answers.mjs` OK; **`ar42-ws-mj.pdf`: 9 pages**, **`ar42-key-mj.pdf`: 9 pages**.
  - **Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-6749`, exit 0, `5m52s`):** `sync_skills.py --check` PASS, `build_wasm.py --check` PASS, Rust **37 suites / 756 passed / 0 failed / 0 ignored**, Python `-m "not browser"` **2,918 passed / 6 skipped / 0 failed** (`218.95s`), Node **1,104 passed / 0 failed** (`44.94s`).
- **Artifact sizes & deltas (vs `feedback-units` `40,850,528` / `4,058,976` / `1,730,728` B):**
  - `rust/target/debug/math-engine`: `40,856,096` B (`+5,568` B)
  - `web/wasm/math_engine.wasm`: `4,058,341` B (`-635` B, `sha256=39a725099f53...`)
  - `web/wasm/math_grader.wasm`: `1,729,896` B (`-832` B, `sha256=a2445778de14...`)
- **Untouched:** `plot.rs` (`Dec 21 13:21`), `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`).
- **Next:** `bilingual-format` (explicit active numeric format selector, in-memory work preservation across language switches, bilingual `glance` in both orders + single-language controls).

---

**Updated 2026-12-21 by Gemini Neon (`feedback-units` complete: B1–B3, exact declared scalar suffix & SI symbol case checks; starting `equation-cleanup` + print follow-up next). Local only. Leave this file unstaged.**

## `feedback-units` (B1–B3 + Additional B2 + SI Symbol Case) — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-6662`, **exit 0**, `4m41s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **B1 — Clear stale verdict/color on edit for every `.on-screen` box** ([onscreen.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen.js)):
     - Extracted `clearVerdict(typed)` clearing `dataset.right`, `.said`, and null-safe `details` (`hidden = true; open = false`) while preserving `dataset.tries`, intentional hint access (`.hints-shown`), and `previewRay`.
     - Triggered on `input` for every `.on-screen` box (not just `.linear-response`) and `change` on `<select>` inside `.on-screen`.
  2. **B3 — Empty/whitespace submission prompt EN/ES** ([onscreen_draw.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen_draw.js), [onscreen.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen.js)):
     - Added `enterAnswer` (`"Enter an answer first."` / `"Escribe una respuesta primero."`) to `WORDS.en`, `WORDS.es`, and `LIVE`.
     - In `applyGrade` (after `!Grader || !Grader.ready`), checks `.typed-answer || input` (respects composite `.linear-response` where `.typed-model` precedes `.typed-answer`); prompts `ui("enterAnswer")` with neutral color, closed/hidden `details`, zero `tries` increment, and untouched `.hints-shown`.
  3. **B2 + Additional B2 + SI Symbol Case** ([units.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/units.rs), [lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/lib.rs)):
     - Added `DeclaredUnit` (`Measured`, `Currency`, `TempCelsius`, `TempFahrenheit`, `TempKelvin`, `AngleDegree`, `ExactSuffix`), `unit_variants_in` (reads `other` and `one`), and `strip_matching_unit_for_answer`.
     - Accepted declared currency (`dollars`/`USD`/`dólares`, `euros`, `cents`, `£`/`GBP`/`pounds sterling`, `yen`), temperature (`°C`/`℃`/`degrees`/`C`, `°F`/`℉`/`F`, `K`), angle (`degrees`/`deg`/`grados`/`°`), `acre`/`acres`/`ac`, generic `unit`/`units`/`square units`, and `\pi` measures (`12\pi sq in`), keeping `c` = cups and `pound`/`pounds` = `lb` collision-free.
     - Added narrowly scoped `ExactSuffix` ONLY for scalar numeric answers (count nouns, descriptive phrases, rates, `thousand dollars`, `percent`, and `per pound` keeping explicit currency `$1.50 per pound` right / `1.50 per pound` -> `money`), requiring whitespace separator, blocking lists/ratios/glued words/doubled units/mixed or duplicate currencies, and moving unit stripping before `to_plain` for localized decimals (`-50,5 dólares`, `-4,5 °C`).
     - Guarded prefix against `$`/`°`/`℃`/`℉`/`%`/`\circ` so doubled units (`-$50 dollars`, `-50 dollars dollars`, `-4° °C`, `-4^{\circ}^{\circ}C`, `-4 °C °C`, `90° degrees`, `92 ft ft`) stay rejected.
     - **SI symbol case fix (`/tmp/kit-unit-policy.O74uDU/regression.tsv`):** added `si_case_conflict` and `temp_case_conflict` checked BEFORE `bare()` lowercases, rejecting `425 ML`/`Ml`, `46 M`, `3250 G`, `4 5/12 H`, `mm`/`mg`/`s`/`d`/`c` uppercase variants, `-4 °c`/`-4 c`, `-4 °f`/`-4 f`, `300 k`, while preserving `mL`/`ml`, `L`/`l`, and word aliases. Left `"cm"`/`"km"`/`"kg"` case-insensitive to preserve the existing `web/test/student_answers.test.mjs:197` `"25 CM"` contract without modifying that test.
  4. **Fixtures & tests:** updated [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv) (`MA.6.NSO.1.2` `warmer`/`debt`, `MA.5.AR.1.3` `acre`, `MA.6.AR.3.2` `price`), [test_grader_correctness.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_grader_correctness.py), [pages.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/pages.test.mjs), and added Chrome browser test `test_on_screen_boxes_clear_stale_feedback_guard_empty_and_grade_units` in [test_pages_in_browser.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_pages_in_browser.py).
- **Verification:**
  - `cargo test -p math-engine-grader`: **9/9** (3 unit + 1 correctness_table + 5 grading).
  - Node `pages.test.mjs` + `forms.test.mjs`: **142/142**; `student_answers.test.mjs`: **21/21**.
  - Python `test_grader_correctness.py` + `test_tiers.py`: **17/17**; `KIT_ANSWER_BOX=1 test_example_contract.py`: **17/17** (`responses.tsv` verified).
  - **Real Chrome browser (`KIT_ANSWER_BOX=1 test_pages_in_browser.py -k "on_screen or linear_lesson_on_screen or grade_eight_lesson_on_screen"`):** **5 passed, 0 skipped** (`4.76s`).
  - **`/tmp/kit-unit-audit.cEIxUW/evidence.tsv` (1,257 rows, CLI==WASM):** **0 mismatches, 0 false credits, 5 intentional remaining non-`right`** (`order-three` list ×2, `MA.6.AR.3.2 rate` ratio, `MA.6.AR.3.2 price` missing `$` → `money`, `MA.6.AR.2.2 temperature` `degrees` rejecting undeclared `Celsius`).
  - **`/tmp/kit-unit-policy.O74uDU/regression.tsv` (199 rows, CLI==WASM):** **0 mismatches, 0 non-policy fails** (all 4 uppercase symbol false credits `ML`/`M`/`G`/`H` & all 11 repeated-unit hazards rejected; 42 policy rows: `18 right, 23 notYet, 1 money`).
  - **Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-6662`, exit 0, `4m41s`):** `sync_skills.py --check` PASS, `build_wasm.py --check` PASS, Rust **37 suites / 756 passed / 0 failed / 0 ignored**, Python `-m "not browser"` **2,918 passed / 6 skipped / 0 failed** (`206.79s`), Node **1,104 passed / 0 failed** (`43.85s`).
- **Remaining / Policy Notes:** `"cm"`/`"km"`/`"kg"` stay case-insensitive (`student_answers.test.mjs:197`); 42 `regression.tsv` policy rows remain policy decisions (18 `right`, 23 `notYet`, 1 `money`). Next: `equation-cleanup` + print follow-up (with D-rubric alignment), then `bilingual-format`.
- **Artifact sizes & deltas (vs `40,797,872` / `4,058,976` / `1,722,053` B):**
  - `rust/target/debug/math-engine`: `40,850,528` B (`+52,656` B / `+51.4 KB`)
  - `web/wasm/math_engine.wasm`: `4,058,976` B (`0` B)
  - `web/wasm/math_grader.wasm`: `1,730,728` B (`+8,675` B / `+8.5 KB`, `sha256=9bf3611f9cf3...`)
- **Untouched:** `dist/standard-audit/rust-proof.json` (`70,425` B, `Dec 20 21:41`, stale), `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4,075` B, `Dec 19 23:44`).

---

**Updated 2026-12-21 by Gemini Neon (S5 `slope_intercept`/`proportional` + F1, Extra Visible Region Boundaries, S4 `MA.8.AR.1.1`, `MA.6.NSO.1.2` `dive` no-units, and 10 coordinate/gym solution-only fixes complete). Local only. Leave this file unstaged.**

## S5 (+ F1), Visible Region Boundaries, S4 `MA.8.AR.1.1`, `dive` No-Units & Solution-Only Fixes — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean integrated `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-6391`, **exit 0**, `4m41s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **S5 — Opt-in `slope_intercept` & `proportional` equation forms + F1 undistributed group negation** ([types.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/types.rs), [expression.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression.rs), [verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs), [pack_file.py](file:///Users/nmilian/Projects/teacher-kit/src/pack_file.py), [onscreen_draw.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen_draw.js), [MA.8.AR.3.3.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.3.3.toml), [MA.7.AR.4.4.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.7.AR.4.4.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv), [reviewed.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/reviewed.py)):
     - Extended `EquationForm` with `SlopeIntercept` / `Proportional` (plus `as_str` helpers on `EquationForm` / `EquationSide`), exposed `EQUATION_FORMS` in `pack_file.py` validation and live `--schema`, and generalized EN/ES `equation` feedback in `onscreen_draw.js`.
     - Added exact reduced-form linear RHS checking in `expression.rs` (`reduced_int_fraction`, `reduced_const_number`, `linear_product_var`, `linear_division_var`, `linear_term_in_other`, `is_slope_intercept_rhs`, `isolated_equation_var`), keeping `product` and ordinary equivalence unchanged.
     - **F1 fix (`/tmp/kit-slope-review.dLVxeB/REPORT.md`):** added `negated_sum` tracking in `Reader::unary` / `Reader::sum` via `parse_with_flags` + `parse_equation_side`, rejecting undistributed group negation (`y = -(3x - 4)`, `y = -(-3 - 2x)`, `y = -(-2x - 3)`, `y = -(2 - 3x)`, `y = -(-(2x + 3))`, `y = 4 - (3x - 1)`, LaTeX `\left/\right`, Unicode `−`) regardless of term ordering for BOTH student answers and authored keys. Preserves harmless parens (`(2x + 3)`, `4 - (3x)`, `-(3x) + 4`), valid signed constants (`3x + (-2)`, `(-3)x + 4`), reordered terms, and **F2 double-negatives (`y = 2x - (-3)`) untouched** (policy-sensitive, no explicit contract).
     - Verified `verify.rs::response_matches` enforces key form/variable/side while `compare` uses `c.matches(local)` for `SlopeIntercept`/`Proportional` (preserving point-slope/alternate `cross_check`s and full Redteam F1 exact-side check for `Product`/`None`).
     - Wired `MA.8.AR.3.3` (`table`, `gym`, `swap` `slope_intercept`; `negative` `side = "left"`) and `MA.7.AR.4.4` (`table-equation`, `swap-roles`, `printer` `proportional`), updated `responses.tsv` and `reviewed.py` (without overclaiming F2).
  2. **Extra visible region boundaries (`/tmp/kit-claude-regress.ilnOlv/REPORT.md`)** ([plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs), [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs), [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py)):
     - Changed `parse_region_constraints` internally to return `ParsedRegion { planes, lines }` tracking undirected canonical boundary lines -> `(has_solid, has_dashed)` before half-plane merging.
     - Added `canonical_line`, `line_meets_open_window` (affine corner sign test for open interior `(x0, x1) × (y0, y1)`), and `compare_visible_boundaries`, wired into both Step A1 (`drawn.planes == answer.planes`, catching mixed-style duplicates) and Step A2 (`compare_clipped_polygons`, after polygon shading and edge/vertex strictness match).
     - Rejects extra/missing visible boundaries (`kind = "boundary"`) and visible style mismatches (`kind = "strictness"`), matching `Figures.draw` SVG `<path class="graph">` / `<path class="graph dashed">` counts. Preserves off-window bounds (`y < 100`, `x < 7`), clipped border axes (`x >= 0, y >= 0`, `x >= -5`), flipped/scaled equivalents, and legitimate multi-constraint redundant answers whose visible lines and styles agree.
  3. **S4 `MA.8.AR.1.1` (hardened from `/tmp/kit-pi-s4.8pudet/candidate.patch`)** ([MA.8.AR.1.1.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.1.1.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv), [reviewed.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/reviewed.py)):
     - `power-product`: `response = { kind = 'expanded' }`, explicit expanded monomial prompt, rejects copies `(3x^2)^3`, `(3x^2)(3x^2)(3x^2)` and unexpanded `3^3 x^6` with `expanded`.
     - `multivariable-negative`, `negative-base-power`, `quotient-negative`: structured-blank list answers (`27, 9, -6`; `-1/8, 6`; `1/4, -3`), **fixed solutions** showing actual monomials (`27x^9y^{-6}`, `-\frac{1}{8}x^6`, `\frac{1}{4}x^{-3}`) and accurate blank labels (no `"An equivalent expression is <comma list>"`), **aligned hint #3** on `multivariable-negative` and `quotient-negative`, and **strengthened independent `cross_check`s** (`geom_seq`/`arith_seq` with `.term` and `(b^p)/(b^q)` — zero cosmetic/no-op traces).
     - `zero-exponent`: converted to `open = true` with substantive `look_for` rubric and disclosed in `reviewed.py` (`rubric={"write equivalent expression": ["zero-exponent"]}`).
     - Updated `test_example_contract.py` `(273, 1065) -> (273, 1064)` and the 4 live narrative docs ([k8-pack-gaps.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/k8-pack-gaps.md): 6–8 `27/73/400/174`, Total `88/185/1064/425`; [math-capabilities.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-capabilities.md) & [by-capability.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/by-capability.md): `1,064` / `342`; [tools/standard_audit/README.md](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/README.md): `88/185/1,064/425`). Zero `dist/` edits.
  4. **`MA.6.NSO.1.2` `dive` no-units clarification (`/tmp/kit-pi-units.OoIkHZ/candidate.patch`)** ([MA.6.NSO.1.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.6.NSO.1.2.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv)): appended `"Write only the two numbers, without units."` and pinned `10 ft, -8 ft` in `avoid`.
  5. **10 solution-only coordinate/gym label fixes** ([MA.8.AR.4.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.4.2.toml), [MA.8.AR.4.3.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.4.3.toml), [MA.8.GR.2.3.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.GR.2.3.toml)): integrated `/tmp/kit-pi-key-review.L0svwL/candidate.patch` (concise `gym` without duplicated `"6 months and $80"`: `"Gym A starts lower and climbs faster, so the two cost lines cross where the plans are equal."` / `"They cost the same after {answer.1} months, at {answer.2} dollars."`; `translate`, `rotate-ccw`, `dilate` `\(({answer.1}, {answer.2})\)`) plus `/tmp/kit-pi-coordinate.WNZNsQ/candidate.patch` (6 solution lines only: `(x, y) = ({answer.1}, {answer.2})` and `A'({answer.1}, {answer.2}), B'({answer.3}, {answer.4}), C'({answer.5}, {answer.6})`). Math and grading untouched.
  6. **Cross-layer tests updated:** [test_grader_correctness.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_grader_correctness.py), [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py), [test_codex_blockers.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_codex_blockers.py) (replaced FL negative controls with live `MA.5.AR.2.2`, `MA.6.AR.3.2`, `MA.7.NSO.1.2`; added `MA.7.AR.4.4`, `MA.8.AR.1.1`, `MA.8.AR.3.3` to positive controls; added strip-`response` mutation control on `MA.8.AR.3.3`), [test_pack_file.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_pack_file.py), [forms.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/forms.test.mjs), [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs).
- **Verification (final tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt & synced (`task-6249` + final `sync_skills.py`): Rust `core` **6/6**, `schema` **1/1**, `grader` **1/1**, CLI + both WASM rebuilt, `sync_skills.py` (`79` files in place, `0` changed, `0` removed), live `--schema` on `pack_file.py` (`equation_forms: ['product', 'slope_intercept', 'proportional']`) and `lesson_plan.py` OK.
  - External & serialized sweeps:
    - S5 + F1 CLI==WASM sweep: **22/22** matched expected; authored key `y = -(3x - 4)` rejected (`exit=1`, `ok=False`) in BOTH CLI and WASM.
    - Visible-boundary read-only sweep against `/tmp/kit-claude-regress.ilnOlv/fixtures/p01_*.toml`: **16/16** matched expected (all 4 extra-line-in-window cases exit 1 with `"extra visible boundary line"`; all passing controls exit 0).
    - S4 + `dive` CLI==WASM sweep: **45/45** matched expected.
    - `check_answers.mjs`: `MA.8.AR.1.1` **4/4 confirmed, 1 open, 0 doubts**; `MA.6.NSO.1.2` **4/4, 2 open**; `MA.8.AR.4.2` **6/6, 4 open**; `MA.8.AR.4.3` **4/4, 2 open**; `MA.8.GR.2.3` **5/5, 3 open**.
    - Rendered HTML (`src/build_page.py`) inspected for all 5 packs: `MA.8.AR.1.1` monomials/blank labels/aligned hints/open rubric verified; `MA.6.NSO.1.2` no-units line verified; `MA.8.AR.4.3` concise `gym` verified; ordered pairs & `A', B', C'` verified.
  - Focused tests: Node `forms.test.mjs` + `ties.test.mjs` **47/47** (incl. `Figures.draw` SVG path counts); `test_example_contract.py` **14 passed, 3 skipped** (`52.20s`, SymPy oracle verified across `273` packs / `1,064` items); `task-6256` `KIT_ANSWER_BOX=0` **59 + 16 passed**, `KIT_ANSWER_BOX=1` **59 + 16 passed** (pre-S4).
  - FL audit counts (`task-6365`, final S4 state):
    - `KIT_ANSWER_BOX=0`: `demonstrated=298, key_verified=278, problem_form_verified=298, requested_form_verified=0, form_verified=0, partial=185, rubric_defined=205, graded=0` (`MA.7.AR.4.4`, `MA.8.AR.1.1`, `MA.8.AR.3.3` all `False`/`False`).
    - `KIT_ANSWER_BOX=1`: `demonstrated=298, key_verified=278, problem_form_verified=298, requested_form_verified=46, form_verified=46, partial=185, rubric_defined=205, graded=273` (`MA.7.AR.4.4`, `MA.8.AR.1.1`, `MA.8.AR.3.3` all `True`/`True`, up from `43` to `46`).
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-6391`, **exit 0**, `4m41s`):
    - `sync_skills.py --check`: PASS · `build_wasm.py --check`: PASS
    - Rust `cargo test`: **37 suites, 755 passed, 0 failed, 0 ignored** (was 751)
    - Python `pytest -m "not browser"`: **2,918 passed, 6 skipped, 0 failed** (`197.77s`)
    - Node `web/test/*.test.mjs`: **1,104 passed, 0 failed, 0 skipped** (`43.33s`)
- **Artifact sizes & deltas (vs prior `40,575,616` / `4,039,802` / `1,717,942` B):**
  - `rust/target/debug/math-engine`: `40,797,872` B (`+222,256` B / `+217.0 KB`, `sha256=f5e4f10a0fff...`)
  - `web/wasm/math_engine.wasm`: `4,058,976` B (`+19,174` B / `+18.7 KB`, `sha256=59dd184062cc...`)
  - `web/wasm/math_grader.wasm`: `1,722,053` B (`+4,111` B / `+4.0 KB`, `sha256=9ec77dbdaa46...`)
- **Line counts & hygiene:**
  - `expression.rs` `2,035` L · `plot.rs` `3,588` L · `types.rs` `513` L · `verify.rs` `3,975` L · `grader/src/lib.rs` `986` L · `src/pack_file.py` `2,692` L · `web/onscreen_draw.js` `181` L · `MA.8.AR.1.1.toml` `85` L · `MA.8.AR.3.3.toml` `126` L · `MA.7.AR.4.4.toml` `101` L · `MA.6.NSO.1.2.toml` `92` L · `MA.8.AR.4.2.toml` `289` L · `MA.8.AR.4.3.toml` `122` L · `MA.8.GR.2.3.toml` `142` L · `responses.tsv` `1,065` L · `reviewed.py` `2,430` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --check` clean, `git diff --cached --stat` empty, `git status --short -- dist/` empty, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4075` B, `Dec 19 23:44`) and both `.claude/worktrees/*` untouched.
- **Remaining caveats & proof status:**
  - **S5 F2 (policy):** double negatives (`y = 2x - (-3)`) remain accepted intentionally without an explicit simplification contract.
  - **Cosmetic HTML fallback nit:** `show_as = "text"` wraps list items in `\text{...}` inside the fallback text of `<span class="tex" data-tex="({\text{2}}, {\text{2}})">` on `MA.8.AR.4.2`, `MA.8.AR.4.3`, and `MA.8.GR.2.3` (renders cleanly in KaTeX; plain fallback shows `{\text{2}}`).
  - **S4 scope:** `MA.8.AR.1.1` structured blanks accept equivalent unreduced coefficients (`-0.125`, `8/32`); runtime zero-base guards remain open; `zero-exponent` is teacher-rubric only.
  - **R4 caveat:** prompt-figure region shift reports `look` (exit 1) rather than hard `FAIL`.
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** (`70,425` B, `Dec 20 21:41`). Lean/`lake`/`reproduce_macos.py`/`--proof`/`--release` remain pending explicit owner approval.

---

# Teacher Kit — Session Handoff

**Updated 2026-12-21 by Gemini Neon (R2–R5 Region Gate Hardening, Hardened S6 `power_roots`, S7 `MA.6.NSO.1.2` & Grade-8 P1–P4 complete). Local only. Leave this file unstaged.**

## R2–R5 Region Gate Hardening, S6, S7 & Grade-8 P1–P4 — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-6020`, **exit 0**, `4m55s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **R2–R5 — Exact Rust region matching & fail-closed gate** ([plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs), [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js)):
     - Extended `PlotRequest::RegionMatch` with optional `window: Option<[[PlotInput; 2]; 2]>`.
     - **Path A (linear systems in `(x, y)`):** retains exact global matching and adds exact rational Sutherland-Hodgman convex polygon clipping over rational windows (`compare_clipped_polygons`), checking **both edge AND vertex strictness** (so `tickets` `5x + 3y < 60, x >= 0, y >= 0`, `x > 0, y > 0`, `x + y > 0`, and redundant `y < 2x + 1, y < 100` / `x > -100` are caught exactly; degenerate `< 3`-vertex regions stay `supported: false`).
     - **Path B (single nonlinear inequality):** reuses `super::functions::same_symbolic_relation` (requiring variables `⊆ {x, y, π}` with at least one of `x`/`y`, rejecting constants like `0 <= 1` and extra variables), catching `y < x^2 + 1`, `x^2 + y^2 < 9`, `y < |x|`, `y < sin(x)` strictness/side exactly; shifts like `y <= x^2 + 1.01` stay honestly `supported: false`.
     - Extracted `checkShadedRegion` in [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js): **R5** stale/throwing `KitPlot` emits a hard note (never falls back to silent `ok`); **R3** `supported: false` without a grid counterexample emits a `look` doubt (never certifies `ok`); **R4** prompt-only `figure.shade` is checked before `key_figure`'s early return while preserving prompt givens when `key_figure` supplies the answer region or the check reads `figure`.
  2. **S6 — Hardened `power_roots` notation & empty-solution phrases** ([grader/src/lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/lib.rs), [grader/src/numbers.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/numbers.rs), [core/src/region.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/region.rs), [grading.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/tests/grading.rs)):
     - Added `power_root_parts` / `strip_power_root_variable` (case-sensitive matching variable via `split_relation`, supporting `or`, `and`, guarded Spanish `o`/`y`), **hardened** to return `notYet` on leading/trailing/doubled conjunctions (`x = 15 or or x = -15`, `x = 15 or`, `or x = 15, -15`) or blank RHS, preserving exactness and multiplicity (`z = ±0`, `0, 0`, `x = 15, x = 15`, `y = ±2√3, y = ±2√3`, `y = ±3.46`, wrong variable `y = ±15` all `notYet`).
     - Added `"no real solution(s)"` / `"sin solución real"` / `"ninguna solución real"` to both `numbers.rs::empty_answer` and `region.rs` empty-region word lists (note per Claude S6-1: these apply to empty-solution linear/region equations, not `power_roots`).
  3. **S7 — `MA.6.NSO.1.2` split & no-op `max`/`min` removal** ([MA.6.NSO.1.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.6.NSO.1.2.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv), [reviewed.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/reviewed.py), [capability_routes.tsv](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/capability_routes.tsv)):
     - Applied Pi's split into ordered `dive` (`10, -8`) and `dive-lower` (`-8 ft`).
     - Fixed **Claude S7-2**: replaced the no-op `[max(given.up, 0 - given.down), min(given.up, 0 - given.down)]` in `dive` with `[0 + given.up, 0 - given.down]` (`cross_check = '[given.up, given.down * (0 - 1)]'`), and honestly bound `MA.6.NSO.1.2` to `["add", "order"]` (`add order` in routes) so `dive` certifies `check_sum`/`check_difference` rather than a no-op `check_ordering`.
  4. **Grade-8 P1–P4 — Validated Pi `/tmp/kit-pi-next.qS8Vlf/candidate.patch`** ([MA.8.GR.1.3.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.GR.1.3.toml), [MA.8.AR.4.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.4.2.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv), [reviewed.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/reviewed.py), [capability_routes.tsv](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/capability_routes.tsv)):
     - `MA.8.GR.1.3`: removed no-op `triangle_class(...) != ""` guard, updated `isosceles-triangle` trap, added standalone `impossible-triangle` (`3, 4, 8 -> no`), honestly rebound from `["shape", "pythagoras"]` to `["add", "truth", "pythagoras"]`.
     - `MA.8.AR.4.2`: switched `classify-{one,none,many}` to standard wording (`one solution`, `no solution`, `infinitely many solutions`) and replaced shared slope/intercept cross-check with independent point-on-line augmented-matrix `solutionType()`.
  5. **Counts & docs:** Updated [test_example_contract.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_example_contract.py) `(273, 1063) -> (273, 1065)` (`MA.6.NSO.1.2: ["add", "order"]`, `MA.8.GR.1.3: ["add", "truth", "pythagoras"]`) and the 4 live narrative docs ([math-capabilities.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-capabilities.md): `1,406` / `1,065`, `add` `55`, `shape` `12`, `truth` `9`; [by-capability.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/by-capability.md); [k8-pack-gaps.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/k8-pack-gaps.md); [tools/standard_audit/README.md](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/README.md)). Zero `dist/` edits.
  6. **Tests added:** Rust `region_match` + `power_roots` tests; Node R2–R5 fail-first tests in [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs); Python R2/R3 CLI==WASM parity in [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py) and S2/S3/S7 both-mode checks in [test_standards_alignment.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_standards_alignment.py).
- **Verification (final tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt & synced (`task-6007`, exit 0, `35s`): `math-engine-grader --test grading` **5/5**, CLI (`4.54s`), WASM (`23.86s`), `sync_skills.py` (`79` files in place, `3` changed, `0` removed), live `--schema` on `pack_file.py` and `lesson_plan.py` (exit 0).
  - External read-only repro replays (11/11 matched expected): `p02_tkey_quadrant_strict` **exit 1**, `p02_tkey_quadrant_strict_axes` **exit 1**, `p02_rkey_redundant_strict` **exit 1**, `p02_rkey_redundant_in_window` **exit 1**, `p03_quad_key_strict` **exit 1**, `p03_quad_key_shift` **exit 1** (`look`), `p03_rfig_shifted_from_givens` **exit 1** (`look`), `p02_tkey_quadrant` **exit 0**, `p02_rkey_redundant` **exit 0**, `p03_quad_key_same` **exit 0**, `tests/fixtures/graphs_pack.toml` **exit 0**.
  - Focused: Node `ties.test.mjs` + `graphs.test.mjs` + `forms.test.mjs` **72/72** (`457ms`); `task-6013` `KIT_ANSWER_BOX=0` **71/71** (`3 skipped`, `127.01s`), `KIT_ANSWER_BOX=1` **74/74** (`0 skipped`, `126.82s`), `test_pack_file.py -k "equation or region or shades"` **16/16** (`1.27s`).
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-6020`, **exit 0**, `4m55s`):
    - `sync_skills.py --check`: PASS · `build_wasm.py --check`: PASS
    - Rust `cargo test`: **37 suites, 751 passed, 0 failed, 0 ignored** (was 750)
    - Python `pytest -m "not browser"`: **2,918 passed, 6 skipped, 0 failed** (`203.82s`)
    - Node `web/test/*.test.mjs`: **1,104 passed, 0 failed, 0 skipped** (`43.04s`)
- **Artifact sizes & deltas (vs prior `40,469,888` / `4,021,294` / `1,715,583` B):**
  - `rust/target/debug/math-engine`: `40,575,616` B (`+105,728` B / `+103.3 KB`, `sha256=4e6d17218ea9...`)
  - `web/wasm/math_engine.wasm`: `4,039,802` B (`+18,508` B / `+18.1 KB`, `sha256=2c94b97060ef...`)
  - `web/wasm/math_grader.wasm`: `1,717,942` B (`+2,359` B / `+2.3 KB`, `sha256=1f16fd323416...`)
- **Line counts & hygiene:**
  - `plot.rs` `3,429` L · `region.rs` `1,113` L · `web/core.js` `6,009` L · `grader/src/lib.rs` `905` L · `grader/src/numbers.rs` `910` L · `grading.rs` `430` L · `MA.6.NSO.1.2.toml` `92` L · `MA.8.GR.1.3.toml` `172` L · `MA.8.AR.4.2.toml` `289` L · `responses.tsv` `1,066` L · `reviewed.py` `2,430` L · `capability_routes.tsv` `636` L · `ties.test.mjs` `496` L · `test_consolidation_contracts.py` `1,624` L · `test_standards_alignment.py` `801` L · `test_example_contract.py` `749` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --check` clean, `git diff --cached --stat` empty, `git status --short dist/` empty, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4075` B, `Dec 19 23:44`) and both `.claude/worktrees/*` untouched.
- **Remaining gaps & proof status:**
  - **S4/S5** (`MA.8.AR.1.1`, `MA.8.AR.3.3`, `MA.7.AR.4.4`): inventoried in `/tmp/kit-pi-queue.2ZYXbO/task3_forms/evidence.tsv` and drafted in `/tmp/kit-pi-next.qS8Vlf/S4_S5_REGRESSION_PLAN.md` (deferred as separate task).
  - **Claude S7-1 (list units):** `dive` (`10, -8`) has no `unit` because `strip_matching_unit` strips only a trailing unit; `10 ft, -8 ft` remains `notYet` (unit-free signed list requested in prompt).
  - **Claude Pass 2 nits:** 3 `equal` items (`MA.K.NSO.1.4`, `MA.K.NSO.2.3`, `MA.1.NSO.1.4`) evaluate `max` eagerly; `MA.8.GR.1.3` `not-right` doesn't depend on sorting; `classify-{one,none,many}` ids name the answer (`data-item` nit).
  - **Redteam F2/F3:** `6 x n = 24`, `6N = 24`, `6n = 24.` UX/policy items; stale Dec 20 `dist/standard-audit/standards.json`; Spanish not exercised by `example_report.mjs`; `verify.rs:3549` generic suffix.
  - **S6-3 (policy):** `x = ±√225` and `x = ±15.0` remain accepted (pre-existing bare behavior).
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** (`verify.is_record_fresh(...) == False`). Lean/`lake`/`reproduce_macos.py`/`--proof`/`--release` remain pending explicit owner approval.

---

## S1 Exact Rust Linear Region Check, S2/S3 (Pi Patch) & Redteam F1 — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-5848`, **exit 0**, `5m4s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Implemented:**
  1. **S1 — Exact typed Rust linear region checking** ([plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs), [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js)):
     - Added `PlotRequest::RegionMatch`, `PlotOk::RegionMatch`, and `op_region_match` using existing `plot_text`, `parse_with(..., true, false)`, `Shape::sparse`, `Sparse`, and exact `Rational` arithmetic (already in `verify.RUNTIME` and exposed by both CLI `math-engine plot -` and WASM `plotValue`). Zero new JS math parser or bridge.
     - Exact canonical half-plane normalization (`a*x + b*y + c < 0` or `<= 0`, divided by strictly positive `|first_nonzero(a, b)|`), Unicode minus/op and LaTeX normalization, top-level clause splitting (with `is_char_boundary` guard caught by Unicode test), chained inequalities, and multi-constraint strictness mismatch detection. Nonlinear, non-`(x, y)`, equation, extra-variable, degenerate, redundant, or contradictory multi-constraint inputs fail closed to `supported: false` so `plotTies` falls back cleanly to its existing `plotGrid` check.
     - Wired `plotRegionMatch` in [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js) (`plotTies`), preserving `"the two differ at"` messages for viewport-visible side/boundary mismatches while catching `<` vs `<=` (dashed vs solid) and off-viewport linear shifts with Rust's exact reason.
  2. **Redteam F1 — Altered-quantity equation key tie** ([verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs)):
     - Added `Some(Response::Equation { form, variable, .. })` branch in `fn compare` requiring the key's sides to match the worked `Value::Comparison` (`c.left.format(true)`, `c.right.format(true)`) via `equation_form_matches(..., side = None)`. (`response_matches` already enforces `key_matches_equation_form` with the author's `side`.)
     - Rejects `3n = 12` and `12n = 48` against a `6n = 24` check on CLI, WASM, and both `check_answers.mjs` copies; preserves `6n = 24`, `6 × n = 24`, `24 = 6n` (unset side or `side = "right"`), `(1/2)n = 6`, and `-6n = -24`.
  3. **S2 & S3 — Validated Pi `candidate.patch` + SymPy oracle support** ([MA.8.GR.1.3.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.GR.1.3.toml), [MA.8.AR.4.2.toml](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/MA.8.AR.4.2.toml), [responses.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/fixtures/k8/responses.tsv), [reviewed.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/reviewed.py), [k8_oracles.py](file:///Users/nmilian/Projects/teacher-kit/tests/k8_oracles.py)):
     - **S2 (`MA.8.GR.1.3`):** replaced `triangle_class(...) == "scalene"` with the general triangle inequality plus guarded `triangle_class(...) != ""` (preserving proved `check_triangle_class` trace without domain errors on degenerate/impossible triples), updated `degenerate-compare`, added `isosceles-triangle` (`5, 5, 8`) with `responses.tsv` row and `reviewed.py` update.
     - **S3 (`MA.8.AR.4.2`):** added `classify-one`, `classify-none`, `classify-many` (choices `["one", "none", "infinitely many"]`, `show_as = "text"`, coordinate-plane figures, zero giveaway words, `check` via `Matrix` multiplication -> Lean-proved `check_dot_eq`, `cross_check` via `Matrix(...).solutionType()`, wrong-classification traps, solution line polished to `"Number of solutions: {}."`), added `responses.tsv` rows, updated `reviewed.py` preserving all 4 open rubric items and `cross`/`off-page`/`negative`.
     - **Independent SymPy oracle:** added `sp.MatrixBase` `.entry(r, c)` and `.solutionType()` (rank test) in [k8_oracles.py](file:///Users/nmilian/Projects/teacher-kit/tests/k8_oracles.py); updated [test_example_contract.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_example_contract.py) `(273, 1059) -> (273, 1063)` and the 4 live narrative docs ([math-capabilities.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-capabilities.md), [by-capability.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/by-capability.md), [k8-pack-gaps.md](file:///Users/nmilian/Projects/teacher-kit/docs/math-delegation/k8-pack-gaps.md), [tools/standard_audit/README.md](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/README.md)). Zero `dist/` edits.
  4. **Tests added:**
     - Rust: `expression::plot::tests::region_match_checks_linear_half_planes_exactly_and_fails_closed` (incl. cross-check vs `same_symbolic_relation`); extended `tests::equation_response_validates_key_form_side_and_rejects_unknown_fields` in [schema/src/lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/lib.rs).
     - Node: strictness/side/boundary/equivalent/multi-inequality/nonlinear region assertions in [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs).
     - Python: `test_region_match_and_equation_key_tie_cli_wasm_and_bundle_parity` in [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py) and `test_s2_and_s3_fl_pack_regressions_in_both_modes` in [test_standards_alignment.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_standards_alignment.py).
- **Verification (final tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt & synced (`task-5773`, exit 0, `33s`): CLI (`7.53s`), WASM (`25.20s`), `sync_skills.py` (`79` files in place, `2` changed, `0` removed), live `--schema` on `pack_file.py` and `lesson_plan.py` (exit 0).
  - External read-only repro replays (7/7 expected): `p04_region_key_strict.toml` **exit 1** (`dashed (< or >) instead of solid`), `same` **exit 0**, `flipped` **exit 0**, `other_side` **exit 1** (`the two differ at (-4.89, -4.91)`), `p02_key_altered_3n_12.toml` **exit 1** (`states 3n = 12 but check gives 6n = 24`), `p02_key_altered_12n_48.toml` **exit 1**, `p02_shipped.toml` **exit 0**.
  - Focused: Node `ties.test.mjs` + `graphs.test.mjs` + `forms.test.mjs` **72/72** (`689ms`); `KIT_ANSWER_BOX=0` & `1` new S1/F1/S2/S3 tests **2/2** each (`2.46s` / `2.43s`); `test_pack_file.py -k "equation or region or shades"` **16/16** (`1.28s`); `task-5784` existing batch **65/65** passed (`3 skipped`, incl. SymPy `(273, 1063)`).
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-5848`, **exit 0**, `5m4s`):
    - `sync_skills.py --check`: PASS · `build_wasm.py --check`: PASS
    - Rust `cargo test`: **37 suites, 750 passed, 0 failed, 0 ignored** (was 749)
    - Python `pytest -m "not browser"`: **2,918 passed, 6 skipped, 0 failed** (`216.09s`, was 2,916)
    - Node `web/test/*.test.mjs`: **1,104 passed, 0 failed, 0 skipped** (`43.42s`)
- **Artifact sizes & deltas (vs D1–D6 baseline `40,303,600` / `4,002,598` / `1,715,583` B):**
  - `rust/target/debug/math-engine`: `40,469,888` B (`+166,288` B / `+162.4 KB`, `sha256=fac63ea9808d...`)
  - `web/wasm/math_engine.wasm`: `4,021,294` B (`+18,696` B / `+18.3 KB`, `sha256=0965ee27c5cf...`)
  - `web/wasm/math_grader.wasm`: `1,715,583` B (`+0` B, `sha256=e278867c0c2e...`)
- **Line counts & hygiene:**
  - `plot.rs` `3,071` L · `web/core.js` `5,976` L · `verify.rs` `3,972` L · `schema/src/lib.rs` `1,361` L · `MA.8.GR.1.3.toml` `150` L · `MA.8.AR.4.2.toml` `286` L · `responses.tsv` `1,064` L · `reviewed.py` `2,430` L · `k8_oracles.py` `808` L · `test_example_contract.py` `749` L · `ties.test.mjs` `471` L · `test_consolidation_contracts.py` `1,607` L · `test_standards_alignment.py` `786` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --check` clean, `git diff --cached --stat` empty, `git status --short dist/` empty, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4075` B, `Dec 19 23:44`) and both `.claude/worktrees/*` untouched.
- **Caveats, open items & proof status:**
  - **Open from `/tmp/kit-secondary-audit.eMwaN0/REPORT.md`:** S4 (`MA.8.AR.1.1` accepts unapplied copy of input), S5 (`MA.8.AR.3.3` / `MA.7.AR.4.4` requested equation form not graded), S6 (`MA.8.AR.2.3` `power_roots` rejects `x = ...` prefix and `"no real solution"`).
  - **Open from `/tmp/kit-form-redteam.fOo4m4/REPORT.md`:** F2 (`6 x n = 24`, `6N = 24`, `6n = 24.` UX/policy items — no ad-hoc parser hacks added) and F3 (stale Dec 20 `dist/standard-audit/standards.json` predates rule; `example_report.mjs` grades `langs[0]` only so Spanish is not exercised by audit evidence; `verify.rs:3549` generic `"A set takes exact answers."` suffix).
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** (`verify.is_record_fresh(...) == False`). Lean/`lake`/`reproduce_macos.py`/`--proof`/`--release` remain pending explicit owner approval.

---

## D1–D6 Opt-In `equation` Response, Benchmark Fixes & `form_verified` Honesty — DONE (Proof STALE; `--release` PENDING)

- **Status:** **COMPLETE & VERIFIED.** Clean default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`task-5579`, **exit 0**, `4m34s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Verification (final tree):**
  - Rebuilt & synced (`task-5517`, exit 0, `31s`): `sync_skills.py` (`79` files in place, `5` changed), `pack_file.py --schema` & `lesson_plan.py --schema` exit 0.
  - Artifact sizes (baseline for subsequent S1/S2/S3/Redteam F1 work):
    - `rust/target/debug/math-engine`: `40,303,600` B (`39,359.0 KB`, `sha256=4d4dffe25ecb...`, `+140,304` B vs prior)
    - `web/wasm/math_engine.wasm`: `4,002,598` B (`3,908.8 KB`, `sha256=82ba27aa90b7...`, `+10,169` B vs prior)
    - `web/wasm/math_grader.wasm`: `1,715,583` B (`1,675.4 KB`, `sha256=e278867c0c2e...`, `+4,214` B vs prior)
  - Exact FL summaries (`task-5558`, exit 0):
    - `KIT_ANSWER_BOX=0`: `entries=635, demonstrated=298, key_verified=278, problem_form_verified=298, requested_form_verified=0, form_verified=0, executed=278, graded=0, proof_linked=278, rubric_only=20, rubric_defined=204, human_reviewed=0, planned=337`
    - `KIT_ANSWER_BOX=1`: `requested_form_verified=43, form_verified=43, graded=273` (`MA.3.AR.2.1` & `MA.3.NSO.2.2` `form_verified=True`; `MA.7.AR.4.4` & `MA.8.AR.3.3` honestly `form_verified=False`).
  - Focused: `node --test web/test/forms.test.mjs` **24/24** (`199ms`); Chrome `test_check_button_uses_the_verified_answer_and_the_requested_form` **13/13** (`MA.3.AR.2.1.toml` passed `0.90s`); `KIT_ANSWER_BOX=1` audit/matrix suite **70/70** (`112.59s`).
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-5579`, **exit 0**, `4m34s`):
    - `sync_skills.py --check`: PASS · `build_wasm.py --check`: PASS
    - Rust `cargo test`: **37 suites, 749 passed, 0 failed, 0 ignored**
    - Python `pytest -m "not browser"`: **2,916 passed, 6 skipped, 0 failed** (`204.44s`)
    - Node `web/test/*.test.mjs`: **1,104 passed, 0 failed, 0 skipped** (`43.14s`)
  - Proof record: `verify.is_record_fresh(Path("dist/standard-audit/rust-proof.json")) == False` (honestly stale).

---

## MA.912.AR.6.5 Exact Sign-Chart Completeness & MA.8.AR.2.1 U+2212 Normalization — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (**exit 0**, `4m25s`). No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Workers (Gemini Helium High, strictly disjoint scopes):**
  - `56c5256b-b476-4f52-ae0e-211f9bcf5847` (*Exact Sign-Chart Engineer* — [region.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/region.rs), [plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs), [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js), [graphs.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/graphs.test.mjs)).
  - `37014b9e-148f-49e2-8ab5-b09960b6ad57` (*Linear U+2212 Normalization Engineer* — [linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/linear.rs), [proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/proof.rs), [schema/src/linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/linear.rs), [linear_lesson.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/linear_lesson.test.mjs)).
  - Neon integration: diff review, cross-client regressions in [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py), CLI/WASM rebuild, `sync_skills.py`, live `--schema` checks, `p01_linear.py`/`p02_proofs.py` replays, full `tools/check.py` gate.
- **Implemented:**
  1. **MA.912.AR.6.5 — Exact sign-chart completeness (G2 fixed):**
     - [region.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/region.rs): extracted `pub(crate) fn real_roots_with_flip(p: &Poly)` (retaining degree `≤ 16` / coeff bits `≤ 128` guard) and reused it in `Region::solve`.
     - [plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs): added `confirmed: bool` to `PlotOk::Signs` (no other Rust file matches `PlotOk::Signs`); **deleted** `eval_f64`, `const_rational_shape`, and the `f64` grid sampling loop (confirmed zero matches for `eval_f64`, `const_rational_shape`, `f64::sin`, `f64::cos`). Added exact `approx::compare` cut ordering/validation (`cmp_exact`), `sign_equivalent_quotient` (reusing `Shape::quotient(var)`, plus `Neg`/`Product`/`Division`/odd `Root`/even `Root` of nonnegative constants/odd-denom rational `Power`/`e^u`/`abs`/`exp`), exact `analyze_quotient_signs` (rational via `Sturm::new`/`Sturm::isolate` + `refine_bracket_label`; irrational cuts/bounds via `real_roots_with_flip` + `approx::compare`; zero poly → `confirmed: false`, `"it is zero everywhere"`), exact bounded affine `sin`/`cos` (finite `from`/`to`, cap 64 zeros, zero `f64` trig), and fail-closed `unverified_signs` (`confirmed: false`, `signs: [""...]`, `"its zeros and domain breaks cannot be verified completely here"`).
     - `(x-1)*(x-1001/1000)*(x+2)` with `at: ["-2", "1"]` now reports the missed sign change near `1.001`; full cuts `["-2", "1", "1001/1000"]` yield `["-", "+", "-", "+"]`, `trouble: null`, `confirmed: true`. Even root `(x-3)^2`, zero polynomial `0`, constants `5`/`-3`, removable hole `(x^2-1)/(x-1)`, vertical asymptotes `1/(x-2)` & `1/(x-2)^2`, `cbrt(x)`, `cos(x)` on `[0, 2π]`, unbounded `sin(x)`, `tan(x)`, and `x - π` all covered.
     - [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js): forwards `confirmed` in `plotSigns`; `plotNotes` fails closed on `chart && (chart.trouble || chart.confirmed === false)`.
  2. **MA.8.AR.2.1 — Unicode minus (`−`, U+2212) normalization & deduplication:**
     - [linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/linear.rs): added `pub(crate) fn normalize_minus` (`Cow<'_, str>`), unified both duplicate `compact` closures (`Task::propose` and `replay_rows`) into `compact_line`, added `pub(crate) fn parse_strict_rational` (delegated from `operand`), normalized `'−'` → `'-'` in `read_side` before the ASCII check, and applied `normalize_step` in `derive_task` so `Derivation.steps` stores ASCII `'-'`. Left `assignment::solve_fractions(raw.as_bytes())` untouched.
     - [proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/proof.rs): consolidated `explicit_scale_operand` to delegate strict rational parsing to `crate::linear::parse_strict_rational` (now strictly rejects internal spaces like `"2 / 3"` at parse time; existing prose `+` and trailing `.` handling preserved).
     - [schema/src/linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/linear.rs): replaced `raw.starts_with('-')` in `reason()` with `number(raw).is_ok_and(|q| q.is_negative())`, emitting bilingual EN/ES negative-factor inequality reversal explanations for U+2212 operands.
  3. **Tests added:** Rust table-driven unit tests in `plot.rs`, `core/src/linear.rs`, `core/src/proof.rs`, `schema/src/linear.rs`; Node tests in [graphs.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/graphs.test.mjs) and [linear_lesson.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/linear_lesson.test.mjs); cross-client CLI/WASM, `check_answers.mjs`, and source-vs-bundled `build_page.py` tests in [test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py).
- **Verification (final tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt & synced: `CARGO_INCREMENTAL=0 cargo build -p math-engine-cli`, `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py`, `uv run python tools/sync_skills.py` (`79` files in place, `3` changed, `0` removed), live `--schema` on `pack_file.py` and `lesson_plan.py` (exit 0).
  - Artifact sizes & deltas (vs prior checkpoint):
    - `rust/target/debug/math-engine`: `40,163,296` B (`39,222.0 KB`, `sha256=33f52cf0b441...`, **`+73,040` B / `+71.3 KB`**)
    - `web/wasm/math_engine.wasm`: `3,992,429` B (`3,898.9 KB`, `sha256=e31e569415f7...`, **`+20,143` B / `+19.7 KB`**)
    - `web/wasm/math_grader.wasm`: `1,711,369` B (`1,671.3 KB`, `sha256=c8ca00f7b2ec...`, **`+0` B**)
  - Focused: Node `graphs.test.mjs` + `linear_lesson.test.mjs` **53/53** (`2.5s`); `p01_linear.py` `uminus_{final,operand,middle,statement}` **4/4 ACCEPT** (`cli==wasm:True`, `cert:True`); `p02_proofs.py` **33/33** (`cli==wasm:True`, 23 legit accept, 10 error reject); Python `test_consolidation_contracts.py` new/updated tests all passed.
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-5365`, **exit 0**, `4m25s`):
    - `sync_skills.py --check`: PASS · `build_wasm.py --check`: PASS
    - `cargo test --manifest-path rust/Cargo.toml -q`: **37 suites, 744 passed, 0 failed, 0 ignored** (was 739)
    - `pytest -m "not browser"`: **2,913 passed, 6 skipped, 0 failed** (`176.66s`, was 2,911)
    - `node --test web/test/*.test.mjs`: **1,103 passed, 0 failed, 0 skipped** (`42.63s`, was 1,102)
- **Line counts & hygiene:**
  - `region.rs`: `1,101` L · `plot.rs`: `2,673` L · `core/src/linear.rs`: `1,329` L · `core/src/proof.rs`: `1,101` L · `schema/src/linear.rs`: `736` L · `web/core.js`: `5,955` L · `graphs.test.mjs`: `485` L · `linear_lesson.test.mjs`: `763` L · `test_consolidation_contracts.py`: `1,438` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --cached --stat` empty, `git diff --check` clean, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4075` B, `Dec 19 23:44`) and both `.claude/worktrees/*` untouched.
- **Limitations & proof status:**
  - Sign-chart analyzer limits: all-rational path uses `Sturm::new` (degree `≤ 16` Sturm, `≤ 64` Descartes, coeff bits `≤ 128`); irrational cuts/bounds use `real_roots_with_flip` (degree `≤ 16`, coeff bits `≤ 128`, solvable by radicals); affine `sin`/`cos` requires finite `from`/`to` and caps at 64 zeros. Even roots of non-constant expressions, `ln`, `tan`/`sec`/`csc`/`cot`, inverse trig, non-affine trig, and non-rational sums (e.g. `x - π`) fail closed with `confirmed: false`.
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** (`verify.is_record_fresh(...) == False`). Lean/`lake`/`reproduce_macos.py`/`--proof`/`--release` remain pending explicit owner approval.
  - Remaining pre-existing deferred items: `ItemCheckResult.certified` population on `prob.proof` items (`schema/src/verify.rs:1530-1536`), G3 (linear replay loop / `Step::action`), G4 (box-plot dedup), G6 (fraction `check_gcd`/`check_mixed_number` wiring).

---

## Proof Foundations: Provenance, Linear-Combination Certification, xdist Race Fix & R4 Fix — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Clean default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (**exit 0**, `4m5s`) with zero xdist CLI relink races. No Lean, `lake`, `reproduce_macos.py`, `--proof`, `--release`, `--if-stale`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Workers (Gemini Helium High, strictly disjoint scopes):**
  - `decde9a1-4979-4600-b1f6-be59e100e14a` (*xdist CLI Race Engineer* — [conftest.py](file:///Users/nmilian/Projects/teacher-kit/tests/conftest.py), [test_engine_cli.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_engine_cli.py)).
  - `b347f30b-f48e-4610-a497-9814a2b45cd6` (*Proof Provenance & Docs Engineer* — [verify.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/rust_proof/verify.py), [test_rust_order_proof.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_rust_order_proof.py), [README.md](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/rust_proof/README.md), [verification.md](file:///Users/nmilian/Projects/teacher-kit/docs/capabilities/verification.md)).
  - `dba1ee9d-5ddb-45cc-a0c8-b966dbb68e1f` (*Algebraic Proof Inference Soundness Engineer* — [core/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/proof.rs), [schema/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/proof.rs), [certify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/tests/certify.rs), [ProofInference.lean](file:///Users/nmilian/Projects/teacher-kit/docs/proof-candidates/ProofInference.lean), [docs/proof-candidates/README.md](file:///Users/nmilian/Projects/teacher-kit/docs/proof-candidates/README.md)).
  - Neon integration (from `/tmp/kit-proof-review.2FTYSJ/REPORT.md`): added 4 additional runtime fingerprints (`67 -> 71`), added local candidate hygiene test, fixed R4 symmetry/distribution false rejections in [schema/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/proof.rs), tightened comment in [certify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/tests/certify.rs), rebuilt CLI/WASM, synced skills, ran full verification.
- **Implemented:**
  1. **Provenance gaps closed (`verify.RUNTIME` `53 -> 71`):** Added `core/src/{algebra,exact,expression,proof,trig}.rs`, `dsl/src/{fractions,steps}.rs`, `schema/src/{generated,lib,power,proof,stated,statement,types,words}.rs`, `cli/src/main.rs`, `src/check_answers.mjs`, and `src/pack_file.py`. Added 1-byte mutation invalidation test covering `expression.rs`, `core/src/proof.rs`, `schema/src/proof.rs`, `cli/src/main.rs`, `check_answers.mjs`, and `pack_file.py`, plus `test_local_proof_inference_candidate_is_clean_and_not_claimed`. Updated `rust_proof/README.md` (fixed stale `48` count → `71`) and `docs/capabilities/verification.md` (fixed stale add-zero note, separated fingerprints from Lean proofs).
  2. **Linear-combination proof inference certification (G1 slice):**
     - `core/src/proof.rs`: added `check_linear_combination_ratios`, `check_linear_combination`, `certify_linear_combination`, `poly_residual`, and `certify_poly_linear_combination` calling the already-proved `school::linalg::check_dot_eq` directly inside `certified!` (so `certify::scope` records `"check_dot_eq"`). Handles 0-column empty targets against a zero column so zero-denominator weights are still rejected. Wired into `verify_algebraic_proof` for `first_valid`, `Reflexive`, `Rewrite`, `Symmetric`, `Addition`/`Subtraction`, `Multiplication`/`Division`, `Transitive` (`transitive_witness`), and constant-weight `Substitution`. Kept R1/R2 separate.
     - `schema/src/proof.rs`: added `certify_terms_linear_combination`, replaced `reduce_by` with `reduce_with_witness` tracking exact rational multipliers (`out == original + Σ w[j] * row_j`), split `follows_from` via `check_witnessed_span` (Pass 1 pure linear combination; Pass 2 nonlinear `put(...)` substitution outside the linear-combination slice), and wired `check_dot_eq` certification into `additive_follows`, `multiplicative_follows`, `symmetric`, `transitive_witness`, `rewrite`, `substitution`, and `congruenceDef` (`same_equation_ratio`). Kept R1/R2/R4 separate.
     - Local Lean candidate outside `tools/standard_audit/`: [ProofInference.lean](file:///Users/nmilian/Projects/teacher-kit/docs/proof-candidates/ProofInference.lean) (`347` L, zero `sorry`/`axiom`/`opaque`/`admit`, imports `LinAlg` / `check_dot_eq_ok`) + [README.md](file:///Users/nmilian/Projects/teacher-kit/docs/proof-candidates/README.md).
  3. **xdist CLI relink race fix:** [conftest.py](file:///Users/nmilian/Projects/teacher-kit/tests/conftest.py) `_ensure_engine_cli` serializes builds per `(session_dir, resolved target_dir)` with `fcntl.flock` and atomically stages a single per-session executable (honoring `CARGO_TARGET_DIR`, never overwriting Mach-O in place, never creating `.ready` on failure). Tested with concurrent spy unit test and real cold/warm `pytest -n 4 --dist=each` against isolated `CARGO_TARGET_DIR` (`9 passed in 13.25s`, `-n 4` `9 passed in 12.18s`).
  4. **R4 symmetry & distribution false rejections fixed** (from `/tmp/kit-proof-review.2FTYSJ/REPORT.md` `p02_proofs.py`):
     - Added structural helpers (`split_top_level_terms`, `has_uncombined_like_terms`, `has_distribution`, `has_structural_rewrite_work`, `has_non_cosmetic_rewrite`) in [schema/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/proof.rs).
     - `assumes_goal` now allows a swapped `Given` only when `!sole_line && has_later_symmetric`, and a same-order canonically-equal `Given` only when `!sole_line && has_later_rewrite && has_non_cosmetic_rewrite(lt, gt)`. Handles `kind == "symmetric"` on `Statement::Triangles` (rejecting round-trip loops).
     - Rejects cosmetic restatements even with follow-up rewrite labels (`(x) = (4)`, `1x = 4`, `x + 0 = 4`, `1(x + 0) = 4`, `0(x + 1) + x = 4`, `x = 4.0`, `x = 8/2`), vague skips (`AB = CD -> CD = AB` by `Algebra`, `2(x+3)+x = 12 -> 3x+6 = 12` by `Algebra`), and sole-line/circular `Given`s.
     - Replayed all **33/33** `p02_proofs.py` cases on rebuilt native CLI and shipped WASM: **`23` legit accepted, `10` error controls rejected, `0` mismatches**.
- **What is formally established vs. runtime vs. candidate:**
  - **Formally established (when `rust-proof.json` is refreshed):** `LinAlg.check_dot_eq_ok` / `Claims.checked_dot_eq` (within the 152 claims over 25 translated `verify.SOURCES` files and 6 Lean checkers). Currently **STALE**.
  - **Runtime fingerprint coverage (`verify.RUNTIME`, `71` files):** staleness / change-detection provenance only — NOT translated to Lean and NOT formally proved.
  - **Runtime certification (`core/src/proof.rs` + `schema/src/proof.rs`):** live `certified!(school::linalg::check_dot_eq(...))` checks on constant-weight linear-combination proof steps; `certify::scope` fault-injection tested.
  - **Unverified local Lean candidate (`docs/proof-candidates/ProofInference.lean`):** NOT yet type-checked by `lean`/`lake`, NOT in `tools/standard_audit/` or `Claims.lean`/`standards.py`.
- **Outstanding verified findings from `/tmp/kit-proof-review.2FTYSJ/REPORT.md` (deferred, NOT edited here):**
  1. **G2 sign-chart false accept** (confirmed live via `rust/target/debug/math-engine plot -` in `expression/plot.rs:380-470`): `{"op":"signs","expr":"(x-1)*(x-1001/1000)","at":["1"]}` returns `{"ok":true,"signs":["+","+"],"trouble":null}` (missed root at `1.001`); `{"op":"signs","expr":"(x-3)^2","at":[]}` returns `{"ok":true,"signs":["+"],"trouble":null}`.
  2. **Pre-existing linear U+2212 step/operand rejection** (`core/src/linear.rs:329`): `read_side` rejects non-ASCII U+2212 in step lines or operands even though the statement accepts it.
  3. **`ItemCheckResult.certified` population on `prob.proof` items** (`schema/src/verify.rs:1530-1536`): `verify.rs:1485` wraps every problem in `certify::scope` (so a failed `check_dot_eq` refuses the problem), but `ItemCheckResult.certified` is populated only by `check_item`.
  4. **Remaining proof slices:** G3 (linear replay loop / `Step::action`), G4 (box-plot fences/outliers/whiskers dedup with `dsl/src/data.rs`), G6 (fraction `check_gcd`/`check_mixed_number` wiring).
- **Verification results (final tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt CLI & WASM: `rust/target/debug/math-engine` (`40,090,256` B, `sha256=e0b6aa3bcad3...`), `web/wasm/math_engine.wasm` (`3,972,286` B / `3879.2 KB`, `sha256=1a4df11aab13...`), `web/wasm/math_grader.wasm` (`1,711,369` B / `1671.3 KB`, `sha256=38c19bd9ba68...`), `sync_skills.py` (`79` files in place, `1` changed, `0` removed), live `--schema` checks on `pack_file.py` and `lesson_plan.py` exited 0.
  - Focused: Rust `core --features fault proof` **10/10**, `schema proof` **8/8**, `schema --test certify` **11/11**; Node (`reasons`, `proof_reasons_dsl`, `linear_lesson`, `math_engine_wasm`) **54/54**; Python (`test_engine_cli`, `test_rust_order_proof`, `test_standard_audit`, `test_capability_audit`) **61/61**, `test_consolidation_contracts.py -k teaching_verification` **1/1**; `p02_proofs.py` replay (CLI == WASM) **33/33** (`23` legit pass, `10` error reject, `0` mismatches).
  - Full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-5228`, **exit 0**, `4m5s`):
    - `sync_skills.py --check`: PASS
    - `build_wasm.py --check`: PASS
    - `cargo test --manifest-path rust/Cargo.toml -q`: **37 suites, 739 passed, 0 failed, 0 ignored**
    - `pytest -m "not browser" -n auto --dist worksteal`: **2,911 passed, 6 skipped, 0 failed** (`175.87s`) — zero xdist CLI races
    - `node --test web/test/*.test.mjs`: **1,102 passed, 0 failed, 0 skipped** (`42.97s`)
- **Line counts & hygiene:**
  - `core/src/proof.rs`: `1,070` L · `schema/src/proof.rs`: `1,924` L · `schema/tests/certify.rs`: `363` L · `tests/conftest.py`: `84` L · `tests/test_engine_cli.py`: `288` L · `tests/test_rust_order_proof.py`: `693` L · `docs/proof-candidates/ProofInference.lean`: `347` L · `docs/proof-candidates/README.md`: `44` L · `tools/standard_audit/rust_proof/verify.py`: `825` L · `tools/standard_audit/rust_proof/README.md`: `128` L · `docs/capabilities/verification.md`: `48` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --cached --stat` empty, `git diff --check` clean, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`4075` B, `Dec 19 23:44`) and both `.claude/worktrees/*` untouched.
- **Proof record & blockers:**
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** (`verify.is_record_fresh(...) == False`).
  - **Blocker:** Lean / `lake` / `reproduce_macos.py` / `--release` remain deferred pending explicit owner approval.
  - **Next proof command (when approved):** `python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json`

---

## Phase B: K-12 Teaching Verification Fixes (R1a, R1, R2, R3, R4) — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT CODEX REVIEW.** Implemented all 3 priorities from `/tmp/kit-teaching.hS0CD8/REPORT.md` strictly in runtime Rust (zero `school/*.rs` proved-source edits). Rebuilt CLI & WASM, synced skills, ran full Rust/Python/Node checks. No Lean, `--proof`, `--release`, `--if-stale`, `reproduce_macos.py`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Workers (Gemini Helium High, strictly disjoint scopes):**
  - `43cfc2c8-9841-4d82-87b7-93129a10c03b` (*Rust Linear Teaching Fixes Engineer* — `core/src/linear.rs`, `schema/src/linear.rs`).
  - `31937517-52ae-433a-b4aa-6ab5023a2dc4` (*Rust Proof Verification Engineer* — `core/src/proof.rs`, `schema/src/proof.rs`).
- **Implemented:**
  1. **Priority 1 / R4 — Reject circular pack-proof premises** ([schema/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/proof.rs)):
     - Added `congruent: bool` to `Statement::Equal` and `assumes_goal(stmt, goal, sole_line)` comparing ordered/swapped `(left, right)` `Terms` (NOT `same_equation`, so `2x = 6` -> `x = 3` and `3x + 2 = 5` -> `x = 1` stay valid!).
     - Any `Given` line (first, second, or later) that assumes the goal is rejected with `"assumes what is to be proved (...) as Given."`; all-Given proofs with `prove` are rejected with `"The proof only lists Given statements and derives nothing."`.
     - Goal-free `verifyProof` (`[{"statement": "x = 4", "reason": "Given"}]`), forward proofs, geometry proofs (`vertical`, `kite`, `SAS`/`CPCTC`), and backward proofs (`prove = "2x + 3 = 11"` from `Given x = 4`) remain valid.
     - Updated one circular test fixture in [web/test/reasons.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/reasons.test.mjs#L148) (`["m∠1 = m∠2", "Given"]` -> `["m∠1 = m∠2", "Corresponding angles"]` while preserving the unreadable-line-1 doubt check).
  2. **Priority 2 / R1a, R1, R2 — Linear auto routes, progress & loop rejection** ([core/src/linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/linear.rs), [core/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/proof.rs), [schema/src/proof.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/proof.rs)):
     - `propose()` skips identity `Add/Subtract 0` and `Multiply/Divide 1` (never skipping `SubtractFrom` or `-1`) and omits uncompacted self-cancelling `Instructions::Two` pairs (`returns_to_start` — caught by `canonical_tests` on `((x+(1/1))+(-1/1))=(-5/7)`). `replay()` tracks `already_isolated` for empty/swap routes.
     - `x+0=5`, `1x=5`, `1/1x=4`, `x/1=5`, `x-0>1`, `1*x<4`, `(x)=3` emit `steps = []`, so `schema/src/linear.rs` refuses them with `"there is no step to teach"`. `2x+0=6` emits `[divide 2]`; `3(x+0)=9` emits `[divide 3]`; `-x=3` keeps `[divide -1]`.
     - Explicit linear replay (`replay_rows`), core `verify_algebraic_proof`, and pack `proof_check` reject no-op/repeated rewrites (by compact writing) and identity operations or round-trip loops (by exact value), while preserving distribute-then-combine, zero form, divide-first, swap-divide-swap, right-isolation swap, literal-application simplify, distinct substitution checks, and non-minimal routes without repeated lines.
     - Fraction no-op protections remain intact (verified in cross-client tests).
  3. **Priority 3 / R3 — Substitution agrees with checked answer** ([schema/src/linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/linear.rs)):
     - Added `checked_bound(&d.answer)` so EN and ES substitution lines print `4(1/2) = 2` for `4x=2` (even when proposed step writes `2/4` or `0.5`) and `2(5/2) = 5` for `2x=5` (even when proposed step writes `2.5`), preserving Spanish decimal marks (`0{,}5(5) + 1{,}5 = 4`).
- **Verification (rebuilt CLI/WASM, synced skills; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt native CLI + WASM (`math_engine.wasm` `3,956,878` B / `3864.1 KB` `sha256=dde993bdb2c1...`; `math_grader.wasm` `1,711,369` B / `1671.3 KB` `sha256=c203a6a87f08...`), synced skills (`79 files in place, 1 of them changed, 0 removed`).
  - Added fail-first Rust unit tests (`core::linear` 19/19, `schema::linear` 2/2, `core::proof` 5/5, `schema::proof` 5/5) and cross-client regressions in [web/test/linear_lesson.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/linear_lesson.test.mjs) and [tests/test_consolidation_contracts.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_consolidation_contracts.py) (`test_teaching_verification_pairs_native_and_wasm`, passed `0.62s`).
  - Focused Node (`linear_*`, `proof_reasons_dsl`): **45/45 passed**.
  - `CARGO_INCREMENTAL=0 uv run python tools/check.py` (log in task-5018):
    - `sync_skills.py --check`: PASS
    - `build_wasm.py --check`: PASS
    - `cargo test --manifest-path rust/Cargo.toml -q`: **37 suites, 730 passed, 0 failed, 0 ignored**
    - `pytest -m "not browser"`: **2,906 passed, 6 skipped, 1 failed** (the 1 failure was the pre-existing parallel xdist relink race on `rust/target/debug/math-engine` in `test_phase3_shared_vocabularies_and_behavioral_rule_exceptions`, which passed standalone in `0.60s`).
  - Full Node suite (`node --test web/test/*.test.mjs`, task-5022): **1,101 passed, 1 failed** (`web/test/reasons.test.mjs:148`, the circular `m∠1 = m∠2 (Given)` fixture); after updating that line to `"Corresponding angles"`, `node --test web/test/reasons.test.mjs` passed **15/15**.
  - **Note on Phase B final state:** `tools/check.py` was not re-run a second time solely for the 1-line `web/test/reasons.test.mjs` fixture fix; all 37 Rust suites (730), 2,907 non-browser Python tests (6 skipped, 1 raced then passed standalone), and all 1,102 Node tests (1,101 + fixed `reasons.test.mjs` 15/15) are verified on this tree.
- **Line counts & hygiene:**
  - `core/src/linear.rs`: `1,126` L · `schema/src/linear.rs`: `689` L · `core/src/proof.rs`: `614` L · `schema/src/proof.rs`: `1,416` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --cached --stat` empty, `git diff --check` clean, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`Dec 19 23:44`, `4075` B) and both `.claude/worktrees/*` untouched.
- **Proof status & remaining policy questions (for human review):**
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE**; Lean/`--release` remain **PENDING explicit owner approval**.
  - **Open policy questions documented honestly:**
    1. **Pure-simplification pack proofs:** because `read_terms` expands canonically, `assumes_goal` treating `(left, right)` `Terms` equality as assuming the goal would reject a pure-simplification proof like `Given: 2(x+3)+x = 12`, `prove = "3x+6 = 12"`. Revisit only if pure-simplification pack proofs are needed.
    2. **Non-minimal routes without repeated lines** (e.g. `add 7`, `subtract 9`, `divide 3`): accepted by design; review by hand only when the caller asks.
    3. **Skipped combining/distributing inside another step** (e.g. combining `2x+3x` inside `Subtract 1`): invisible to value-based replay; requires human review.
    4. **Backward proofs from the answer** (e.g. `prove = "2x+3 = 11"` from `Given x = 4`): valid converse, intent-dependent; route to human review.
    5. **Decimal-key display choice** (e.g. `2x = 5` ending `x = 2.5`): R3 prints `2(5/2) = 5` to match the key's existing `x = 5/2`; whether the key itself should show `2.5` remains a separate presentation question.
    6. **Sharper diagnostics** for `Fraction(given.a + given.b, given.d)` and `(x)=3`, plus **test-infra fix** for the transient xdist relink race on `rust/target/debug/math-engine` in `tests/conftest.py`.

---

## Consolidation Checkpoint: JS Exactness, Rust `plot.rs` & `box_plot.rs` — DONE (Proof STALE; `--release` PENDING)

**Updated 2026-12-21 by Gemini Neon (Phase A Consolidation complete). Local only. Leave this file unstaged.**

- **Status:** Default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (**exit 0**, `4m2s`). No Lean, `--proof`, `--release`, `--if-stale`, `reproduce_macos.py`, restamping, staging, commits, pushes, resets, or cleanup were run. Proceeding directly to the queued K-12 teaching verification follow-up (`/tmp/kit-teaching.hS0CD8/REPORT.md`).
- **Workers:**
  - Read-only auditors: `d3ed11a5-51a2-4745-a026-69c864aef436` (*JS Exactness & Ingestion Auditor*), `306f9a18-cd89-4e25-8190-9bb982c9e902` (*Plot, Geometry & Box-Plot Consumer Auditor*).
  - Implementation (Gemini Helium High): `a87ffc17-8c59-422f-8c5e-22d7103ba591` (*Rust Plot Module Engineer* — `expression/plot.rs`), `a5d2990a-6934-441a-9f38-05cc09bc1931` (*Rust Box-Plot Module Engineer* — `box_plot.rs`).
- **Implemented:**
  1. **JS exactness & ingestion guards** ([src/math_engine_wasm.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine_wasm.mjs), [src/math_engine.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine.mjs), [src/check_answers.mjs](file:///Users/nmilian/Projects/teacher-kit/src/check_answers.mjs), [web/grader.js](file:///Users/nmilian/Projects/teacher-kit/web/grader.js)):
     - Exported `parseJsonPreserveUnsafeInts` (covers `/^-?\d+(?:[eE]\+?\d+)?$/`) and `findUnsafeNumber` (rejects `bigint`, non-finite floats, unsafe integers, and circular refs with exact paths while allowing finite floats and shared DAG refs).
     - Guarded `checkPackJson` (returning `{ ok: false, schema_errors: [err], results: [] }`), `evalDsl`, `verifyLinear`, `verifyProof`, `typedWrong`, and nested `fractionLesson` (keeping integer-only top-level check).
     - Replaced plain `JSON.parse` on raw pack JSON in `src/check_answers.mjs` and `src/math_engine.mjs`.
     - Added local `findUnsafeNumber` in `web/grader.js` inside `callJson` and unsafe-number check in `readEndpoint`.
  2. **Rust `expression/plot.rs`** ([plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/expression/plot.rs), `1,419` L after trimming unreachable JS LaTeX tables from `1,656` L; exposed via `plot_value` in [math-engine-wasm](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-wasm/src/lib.rs) and `math-engine plot <request.json|->` in [math-engine-cli](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-cli/src/main.rs)):
     - Handles all 7 ops (`number`, `label`, `step_label`, `ratio_label`, `angle`, `unit`, `signs`), reusing `expression::parse_with`, `Shape`, `Exact`, `Rational`, `PiExpr`, `approx::bounds`, and `trig::special_angle`. Kept `math-engine-core` free of `serde_json`.
     - Injected `KitPlot` in `src/check_answers.mjs` and `web/test/helpers.mjs`; switched `web/core.js` `plotNumber`/`plotLabel`/`plotAngle`/`plotUnit`/`plotSigns` + added `stepLabel`/`ratioLabel` (fails closed if `KitPlot` is missing).
     - Removed all 10 `.exact` arithmetic sites in `web/figures.js` (`rg -n '\.exact\b' web/figures.js` -> 0 matches).
  3. **Rust `box_plot.rs`** ([box_plot.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/box_plot.rs), `633` L; wired in `lib.rs`/`verify.rs`, forwarded as `box_plot` in `reportToKitResults`):
     - Reuses `stats::quartiles_with_mode` and `Rational::parse_written`, checks exclusive and inclusive quartiles, whiskers, `1.5 × IQR` outliers, multi-plot list matching, and records checked snapshots.
     - Added stale-drawing check in `web/core.js:keyChecks` and deleted JS `Numbers`, `byValue`, `middle`, `halves`, `dataLists`, and `boxPlotDoubts` (kept `added`). Guarded deletions in `tests/test_consolidation_contracts.py`.
  4. **Proof runtime inventory** ([verify.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/rust_proof/verify.py)): added `expression/plot.rs` and `box_plot.rs` to `RUNTIME`.
  5. **Docs:** Updated [docs/capabilities/rendering.md](file:///Users/nmilian/Projects/teacher-kit/docs/capabilities/rendering.md) and [docs/capabilities/verification.md](file:///Users/nmilian/Projects/teacher-kit/docs/capabilities/verification.md).
- **Verification (clean post-prewarm tree; no Lean / `--proof` / `--release` / `--if-stale`):**
  - Rebuilt native CLI (`math-engine`), WASM (`math_engine.wasm` `3,951,538` B / `3858.9 KB` `sha256=dc4011d46721...`; `math_grader.wasm` `1,711,369` B / `1671.3 KB` `sha256=c203a6a87f08...`), synced skills (`79 files in place, 8 of them changed, 0 removed`).
  - First `tools/check.py` run hit the known transient xdist relink race on `rust/target/debug/math-engine` (`2,905 passed, 6 skipped, 1 failed` in pytest; `722 passed` in Rust). Pre-warming `math-engine-cli` with `conftest.py`'s exact Cargo args eliminated it.
  - Clean `CARGO_INCREMENTAL=0 uv run python tools/check.py` (**exit 0**, `4m2s`):
    - `sync_skills.py --check`: PASS
    - `build_wasm.py --check`: PASS
    - `cargo test --manifest-path rust/Cargo.toml -q`: **37 suites, 722 passed, 0 failed, 0 ignored**
    - `pytest -m "not browser"`: **2,906 passed, 6 skipped, 0 failed** (`174.00s`)
    - `node --test web/test/*.test.mjs`: **1,101 passed, 0 failed, 0 skipped** (`42.75s`)
  - Browser smoke (`tests/test_pages_in_browser.py -k "graphs or unit_circle or box_plot or figure or linear"`): **6 passed, 1 skipped**. Live `--schema` on `pack_file.py` and `lesson_plan.py`: exit 0.
  - New tests verified: CLI vs WASM `plotValue` parity across all 7 ops; bilingual versioned A/B Tier 1 source-vs-bundle byte-identical HTML with zero WASM/grader/`core.js`; wrong/mutated drawings (box plot, outlier, sign chart, invalid plot number, wrong ray); post-check mutated box-plot/outlier guard; JS exactness boundaries incl. `check_answers.mjs --page` preserving `9,007,199,254,740,993` and `3002399751580331`.
- **Line counts & hygiene:**
  - `web/core.js`: `6,070 -> 5,954` L (`−116` L; cumulative `8,880 -> 5,954`, `−2,926` L / `−32.9%`).
  - `web/figures.js`: `5,234` L (`0` `.exact` refs) · `web/grader.js`: `328` L (`+48`) · `src/math_engine_wasm.mjs`: `337` L (`+58`) · `src/math_engine.mjs`: `162` L (`0`) · `src/check_answers.mjs`: `402` L (`+1`) · `expression/plot.rs`: `1,419` L · `box_plot.rs`: `633` L.
  - `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `git diff --cached --stat` empty, `git diff --check` clean, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`Dec 19 23:44`, `4075` B) and both `.claude/worktrees/*` untouched.
- **Note (pre-existing rendering quirk, not a precision bug):** `web/pages.js`'s inline plain-fraction regex turns `1/9,007,199,254,740,993` into `\frac{1}{9},007,199,254,740,993` when comma grouping runs before fraction stacking (all digits remain exact `993`, no rounding to `992`).
- **Proof & remaining JS:** **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE**; Lean/`--release` remain **PENDING explicit owner approval**. Remaining JS drawing math in `web/core.js`: `plotOf`/`plotSides`, `plotNotes`, `geometryOf` (pure `Math.*`), `plotTies`/`graphsApart`, plus `Surd`/`Exact`/`PI` (still used by `Core.F/P/root/PI`, `Poly`/`Rational`, `ratioOf`, `readExact`, `plotNode`, `keyTies`).

---

## Independent review and follow-up

**Updated 2026-12-21 by Codex. Local only. Leave this file unstaged.**

The design is in [typed math](typed-math-implementation.md). The [verification guide](capabilities/verification.md) has a runnable fraction example. Rust owns the assigned mathematics, the DSL records proposed work, and the renderer checks it is drawing the data Rust evaluated. The [rendering guide](capabilities/rendering.md) lists the remaining boundary.

- Replayed Claude’s adversarial cases against the rebuilt engine. Whole and reduced-integer answers enforce their form, unused tables fail, the bilingual identity and contradiction responses work, and the original decimal fixture prints Spanish decimal commas. Linear replay still permits mathematically valid detours. An incorrect middle line fails. Keep that distinction separate from teaching quality.
- Fixed two more trace gaps. `WorkGraph` tracks each binding separately from its operation. Unused aliases fail even if another name for the same value is used. A table returned by a conditional cannot masquerade as a direct given. Chained aliases and ordinary untraced evaluation still work.
- Removed the grader’s inference from an equals sign alone. Count phrases such as “infinitas” require the matching checked linear equation, outcome and universal solution. The same Rust parser splits the assignment for solving and grading.
- In [number_line.rs](../rust/crates/math-engine-schema/src/number_line.rs), exact intervals, regions and linear comparisons use the existing region solver and union operations. The checker rejects the wrong key and flags a conflicting worksheet diagram unless the calculation reads its shade. JS binds the drawn shade rows to the report. A bare generated assignment is checked before the diagram is materialized. The wrong-ray diagnostic now names the actual and expected inequalities. The full math engine remains off ordinary pages.
- Unified five native test build paths in `tests/conftest.py`. All workers request the same Cargo profile, flags and target directory and rebuild stale binaries. The focused five-worker run passed 48 tests.
- From Gemini’s last checkpoint, `web/core.js` went from 6,185 to 6,070 lines. From the earlier local inventory, production deltas are web −2,825, src +191 and Rust +2,676, net +42. Tests grew by 2,457 lines across these folders and tests/. The inventory excludes generated plugin copies and this subtotal excludes tools. Consolidation reduced the number of places solving comparisons. Total source size still needs attention.
- Extra local checks in `/tmp/kit-foundations.TNwWKk` covered 2,525 small fraction inputs/forms, 1,810 valid key grades, and 64 linear ray cases across CLI, WASM and drawing checks with no discrepancies. Three Chrome smoke tests passed for the printed linear lesson, graph rendering and offline grading. These finite checks are separate from formal proof.

**Default gate passed.** `python3 tools/check.py` exited 0 with 712 Rust, 2,901 Python and 1,100 Node tests passing. Six Python tests skipped. The bundled copies and WASM were rebuilt and checked. Log in `/tmp/kit-foundations.TNwWKk/gate`. The bare-assignment drawing guard was refined during pytest, then checked in the full Node run and focused browser checks.

**Release remains pending.** The proof record is stale. The runtime inventory now covers the trace and number-line modules. Do not regenerate or restamp proof evidence during routine development. Wait for explicit approval for the long proof or release run.

**Next bounded task.** Inventory callers of `plotNumber` and `plotAngle` before deletion. Preserve fraction, decimal, π and radical labels, error diagnostics and screen coordinates. Reuse the Rust reader only for cases it actually supports. Keep the drawing checks and recover the rendered examples before deleting any remaining math types. Avoid expanding the curriculum or the DSL during this work.

---

## Adversarial Follow-Up (F1–F4, Item 4) + Slice 1d JS `Region` Deletion — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** All items implemented test-first with positive and negative controls, CLI & WASM rebuilt, skills synced, and full default `CARGO_INCREMENTAL=0 uv run python tools/check.py` PASSED (`exit 0`, `4m2s`). No Lean, `--proof`, `--if-stale`, `--release`, `reproduce_macos.py`, restamping, staging, commits, pushes, resets, or cleanup were run.
- **Changes implemented:**
  1. **F1 — `Response::Integer` form enforcement** ([pack_rules.json](file:///Users/nmilian/Projects/teacher-kit/src/pack_rules.json#L5), [pack_file.py](file:///Users/nmilian/Projects/teacher-kit/src/pack_file.py#L1238), [types.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/types.rs#L289), [verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs#L185), [verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs#L3366), [fractions.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/fractions.rs#L834), [numbers.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/numbers.rs#L604), [onscreen_draw.js](file:///Users/nmilian/Projects/teacher-kit/web/onscreen_draw.js)):
     - Added `"integer"` to `response_kinds`, `Response::Integer {}`, `validate_response_rules`, `response_matches`, `required_form`, and EN/ES `onscreen_draw.js` feedback (`LIVE`).
     - Generated `FractionForm::Whole` (`9/7 + 5/7 = 2`) and integer-valued `FractionForm::Reduced` (`3/7 + 4/7 = 1`, `0/5 + 0/5 = 0`) now emit `response: {"kind": "integer"}` alongside `show_as: "integer"`, rejecting `14/7`, `\frac{14}{7}`, `2.0`, `200%`, `2 0/7`, `1 7/7`, `0/5` with `"integer"`.
     - Ordinary problems with `show_as: "integer"` and NO `response` keep existing numeric equivalence semantics (`14/7` and `2.0` still grade `"right"`).
  2. **F2 — General trace-boundary tracking for untracked dead statements** ([work.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-dsl/src/work.rs), [eval.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-dsl/src/eval.rs), [fractions.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/fractions.rs#L90)):
     - Added `source: Option<NodeId>` to `WorkOp::Given` and `WorkOp::Opaque { label, inputs }` to `WorkOp`, updating `WorkGraph::reachable` to traverse both.
     - Every `Stmt::Let` (including tuple bindings) and `Stmt::Expr` in traced mode records a node (or `WorkOp::Opaque`) into `statement_nodes`, and untracked `Expr` branches (`filter`, `map`, nested JSON tables, `index`, `if`, `apply`) emit `WorkOp::Opaque` instead of leaving `last_node = None`.
     - Rejects dead `filter`/`map`/`given.t`/`given`/`given.rows[0]`/`if`/bare statements in strict fraction proposals while preserving valid `let g = given` / chained aliases, scalar/sum aliases, commutation, and ordinary (non-traced) DSL evaluation.
  3. **F3 — Linear-equation identity/contradiction EN/ES grading** ([region.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/region.rs), [numbers.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/numbers.rs#L755), [lib.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-grader/src/lib.rs#L154)):
     - Added Spanish empty/universal phrases (`"sin solucion"`, `"ninguna"`, `"ninguna solución"`, `"ninguna solucion"`, `"todos los numeros reales"`, `"todo número real"`, `"todo numero real"`) to `Region` and `empty_answer`, plus `'∅'` to `has_region_markers` and `Region::is_all(&self)`.
     - Added `is_linear_equation_identity_context` + `is_universal_region` in `math-engine-grader/src/lib.rs`: `"infinitely many"`, `"infinitely many solutions"`, `"infinite solutions"`, `"infinitas"`, `"infinitas soluciones"` are accepted **only** in linear-equation identity context. Quadratic inequalities, general intervals `(-∞, ∞)`, and linear inequalities (`2x+1<2x+3`, `x>3`) continue to reject those phrases (`"notYet"`).
  4. **Item (4) — Exact 64-bit integer preservation in `checkPackJson` and `lessonText`** ([math_engine_wasm.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine_wasm.mjs)):
     - Added `parseJsonPreserveUnsafeInts` in `checkPackJson` using the `JSON.parse` reviver `context.source` to keep integer literals with `!Number.isSafeInteger(value)` as exact decimal strings (safe integers remain JS `number`).
     - `lessonText` throws `RangeError` if given an unsafe JS `number` directly (fail closed) and formats `{,}` / `\,` cleanly for localized plain text. Verified `1/9007199254740993 + 2/9007199254740993` matches prompt and solution identically in both EN and ES.
  5. **F4 — Spanish decimal marks on generated linear lessons** ([verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs#L2216), [linear.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/linear.rs), [pack_file.py](file:///Users/nmilian/Projects/teacher-kit/src/pack_file.py#L1197), [math_engine_wasm.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine_wasm.mjs)):
     - Exposed `pub(crate) fn local_marks_in(text, marks, in_tex)` in `verify.rs`, passed `ctx.numbers` into `linear::check`, threaded `marks` through all formatting helpers (`math`, `line`, `words`, `temperature`, `tickets`, `reason`, `ray`, `teach`), forwarded `"numbers"` in `pack_file._prepare_lessons`, and accepted optional `numbers` in `lesson(...)`.
     - Verified bilingual EN/ES `0.5x + 1.5 = 4` renders `0.5x + 1.5 = 4` / `0.5(5) + 1.5 = 4` in EN and `0{,}5x + 1{,}5 = 4` / `0{,}5(5) + 1{,}5 = 4` in ES across `checkPackJson`, `lessonText`, `pages.js`, and byte-identical `src/build_page.py` / bundled `plugins/teacher-kit/scripts/build_page.py` Tier 1 HTML.
  6. **F5 — Policy question only (no change):** Existing linear replay rules were left unchanged as instructed.
  7. **Slice 1d — Delete duplicated JS `Region` / `readRegion` in `web/core.js`** ([core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js), [ties.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/ties.test.mjs)):
     - Extended `fromEngine` to decode Rust `"interval"`, `"region"`, and single-variable linear `"comparison"` (needed by `isolate("5/6 <= -2/3x")` in `tests/fixtures/ma7_linear.toml`) directly into `{ _region: true, letter, pieces }`, moved `tidy(pieces)` beside `shadedPieces`, removed `readRegion` fallback in `keyTies`, and deleted `Region`, `kind(Region, true)`, `Region.prototype.tex`, `meetOf`, `isPoint`, `endOf`, `readIntervals`, `readInequalities`, and `readRegion` (`readExact` kept — still called by `exactOf`).
     - `web/core.js`: `6,276 -> 6,185` L (**`−91` L**; cumulative **`8,880 -> 6,185`, `−2,695` L / `−30.3%`**).
- **Verification results (final tree; no Lean / `--proof` / `--if-stale` / `--release`):**
  - Fail-first before fixes: Rust `grading::f1_integer_response_and_f3_linear_equation_identity_context`, Node `linear_balance.test.mjs` (`infinitely many`), `linear_lesson.test.mjs` (`0.5x + 1.5 = 4`), pytest `test_typed_fractions_pilot.py` (`test_f1_*`, `test_f2_*`, `test_item4_*`) all failed for the exact expected reasons.
  - Moved shipped-WASM `gradeTyped` F1/F3 assertions into [test_grader_correctness.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_grader_correctness.py#L54) so [test_tiers.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_tiers.py#L83) stays completely intact and unrelaxed.
  - Live schemas: `uv run python src/pack_file.py --schema` reports `response.kinds = ['isolated', 'integer', 'decimal', 'money', 'fraction', 'mixed', 'scientific', 'list', 'set', 'expanded', 'factored']`; `uv run python src/lesson_plan.py --schema` ok.
  - Full `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`4m2s`, **exit 0**):
    - `sync_skills.py --check`: PASS (`79` files in place)
    - `build_wasm.py --check`: PASS
    - `cargo test --manifest-path rust/Cargo.toml -q`: **37 suites, 712 passed, 0 failed, 0 ignored**
    - `pytest -m "not browser"`: **2,901 passed, 6 skipped, 0 failed** (`173.91s`)
    - `node --test web/test/*.test.mjs`: **1,098 passed, 0 failed, 0 skipped** (`42.75s`)
  - Focused: `web/test/ties.test.mjs` **21/21**, 6 Python suites (`test_linear_lesson`, `test_plugin`, `test_tiers`, `test_grader_correctness` incl. native/WASM/Chrome, `test_typed_fractions_pilot`, `test_consolidation_contracts`) **77/77** (`27.69s`), `math-engine-schema --lib` **24/24**.
  - Hygiene: `git diff --check` exit `0`, `git diff --cached --stat` empty, `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`Dec 19 23:44`, `4075` B) and `.claude/worktrees/*` untouched.
- **Net changes & WASM sizes (vs prior handoff checkpoint):**
  - `web/core.js`: `6,276 -> 6,185` L (`−91` L)
  - `src/math_engine_wasm.mjs`: `255 -> 279` L (`+24` L)
  - `src/pack_file.py`: `2,684` L (`0` net) · `src/pack_rules.json`: `42` L (`0` net) · `web/onscreen_draw.js`: `177 -> 179` L (`+2` L)
  - `rust/crates/math-engine-dsl/src/work.rs`: `108 -> 118` L (`+10` L) · `eval.rs`: `3,313 -> 3,347` L (`+34` L)
  - `rust/crates/math-engine-core/src/region.rs`: `1,066 -> 1,101` L (`+35` L)
  - `rust/crates/math-engine-grader/src/lib.rs`: `651 -> 709` L (`+58` L) · `numbers.rs`: `891 -> 904` L (`+13` L)
  - `rust/crates/math-engine-schema/src/types.rs`: `470 -> 471` L (`+1` L) · `verify.rs`: `3,891 -> 3,921` L (`+30` L) · `fractions.rs`: `924 -> 934` L (`+10` L) · `linear.rs`: `595 -> 606` L (`+11` L) · `lib.rs`: `1,206 -> 1,207` L (`+1` L)
  - `tests/test_typed_fractions_pilot.py`: `575 -> 760` L (`+185` L) · `tests/test_grader_correctness.py`: `245 -> 261` L (`+16` L)
  - `web/wasm/math_engine.wasm`: `3,847,196 -> 3,852,322` B (`+5,126` B, `3762.0 KB`)
  - `web/wasm/math_grader.wasm`: `1,708,203 -> 1,710,064` B (`+1,861` B, `1670.0 KB`)
- **Stale proof & remaining gaps:**
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** relative to `region.rs`, `work.rs`, `eval.rs`, `verify.rs`, `types.rs`, `fractions.rs`, `linear.rs`, `grader`, `math_engine_wasm.mjs`, `web/core.js`, and rebuilt WASMs. Lean proof refresh and `tools/check.py --release --answer-box` remain **PENDING explicit owner approval**.
  - **Remaining Slice 1c/1d JS:** `plotNumber`/`plotAngle`/`plotOf`/`plotSides`/`plotSigns`, `geometryOf`, `drawnChecks`/`withDrawn`/`keyTies`/`boxPlotDoubts`/`graphsApart`/`plotNotes`. Next smallest deletion: back `plotNumber`/`plotAngle` with Rust so `constantOf` and `Surd`/`Exact`/`PI` can be removed from `web/core.js`.
  - **Note on parallel xdist relink race:** During the first `check.py` run, `test_consolidation_contracts.py` hit a transient `FileNotFoundError` on `rust/target/debug/math-engine` when another parallel worker triggered `cargo build`. Pre-building `math-engine-cli` resolved it cleanly; consider serializing or scoping `engine_cli` fixtures in a future test-infra cleanup.

---

**Prior checkpoint: 2026-12-20 22:47 EST by Lead Worker (Neon)**

## Codex-Verified Follow-Up (Items 1–4) — DONE (Proof STALE; `--release` PENDING)

- **Status:** **READY FOR INDEPENDENT REVIEW.** All 4 items implemented test-first, CLI & WASM rebuilt, skills synced, single default `python3 tools/check.py` PASSED (`exit 0`, `4m1s`). No Lean, `--proof`, `--release`, `reproduce_macos.py`, restamping, staging, commits, or pushes were run.
- **Changes implemented:**
  1. **Item (1) — Strict no-ops, `Whole` form & EN/ES `.over(k)` guidance** ([fractions.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/fractions.rs)):
     - Added per-rewrite no-op rejection (`out_w == prev_w`). In `FractionForm::Reduced`, irreducible sums must return direct `a + b` (reject `.simplest()` no-op). In `FractionForm::Whole`, `den == 1` must return direct `a + b` (reject `.simplest()` and `.mixed()`); `den > 1` requires `[RewriteKind::Simplest]` only (never `.mixed()`, so `2/2 = 1` is never taught as a mixed number).
     - Classified `FractionForm::Denominator` into `DenScale::{Same, ScaleUp, Reduce, SimplifyThenScale}` with accurate EN/ES step instructions and hints (scale-up = multiply, exact reduction `3/6 -> 1/2` = divide, non-integer factor `3/6 -> 2/4` = simplify first then scale, unchanged `3/6 -> 3/6` = already has denominator). Updated irreducible `Reduced`, `den == 1` `Whole`, and 1-step `work` guidance.
  2. **Item (2) — `lessonText` plain-text rendering & unsafe JS number guard** ([math_engine_wasm.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine_wasm.mjs)):
     - `lessonText` now substitutes `{given.NAME}` from `lesson.given`, substitutes `{}`, and converts mixed (`1\frac{2}{5}` → `1 2/5`) and plain (`\frac{3}{6}` → `3/6`) fractions with zero raw TeX or `{given.*}` leaks in EN/ES.
     - `fractionLesson` rejects `BigInt` and non-safe JS numbers (`!Number.isSafeInteger`, e.g. `9007199254740993`, `1.5`) in `given` and `task.denominator` before `JSON.stringify`. Raw JSON strings via `checkPackJson` remain exact (`"d": 9007199254740993` computes exact `"1/3002399751580331"`).
  3. **Item (3) — Simplify `fractions.rs` via shared core/schema helpers + Version B regression** ([value.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/value.rs#L569), [writing.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-core/src/writing.rs#L292), [types.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/types.rs#L297), [verify.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/verify.rs#L151), [fractions.rs](file:///Users/nmilian/Projects/teacher-kit/rust/crates/math-engine-schema/src/fractions.rs)):
     - Reused `pub(crate) fn fraction_str_to_latex`, new `Writing::rational_value()` & `Writing::format_latex()`, `pub(crate) const EXACT_MOST`, typed `ShowAs`, and `Response::{Mixed, Fraction}` (added `#[serde(skip_serializing_if = "Option::is_none")]` on `Response::Fraction` fields). Deleted duplicate `const EXACT_MOST`, `fn frac_tex`, and `fn as_exact_amount`. Retained `school::fraction::check_sum` & `school::order::check_equiv`, typed `WorkOp`/`RewriteKind`, operand identity, caller-owned strict mode, mixed-number policy, and commutation.
     - Added Version A/B pack regression across native CLI (`pack`) and shipped WASM (`checkPackJson`) verifying valid `6/8 -> 3/4`, strict no-op rejection on Version B `3/5`, and unstrict `3/5`.
  4. **Item (4) — Bounded Slice 1c deletion: `plotUnit` exact trig via existing Rust** ([math_engine_wasm.mjs](file:///Users/nmilian/Projects/teacher-kit/src/math_engine_wasm.mjs), [check_answers.mjs](file:///Users/nmilian/Projects/teacher-kit/src/check_answers.mjs#L127), [helpers.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/helpers.mjs#L7), [core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js#L5186), [graphs.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/graphs.test.mjs)):
     - Added `exactUnitTrig(deg)` reusing existing `evalDsl` (`math_engine_core::trig::special_angle`, no new WASM export, no full WASM on Tier 1 pages), injected `context.KitUnitTrig` at build time in `check_answers.mjs` and `web/test/helpers.mjs`, switched `plotUnit` to require `root.KitUnitTrig` for exact rational-degree angles (throws explicitly if missing), and deleted the JS exact `sin`/`cos` table (`web/core.js` `6,326 -> 6,276`, **`−50` L**; cumulative **`8,880 -> 6,276`, `−2,604` L / `−29.3%`**).
     - **Remaining `plotUnit` dependencies:** `plotAngle`, `plotNumber`, `readMath`, `constantOf`, `F`/`Surd`/`Exact`/`PI`/`rootOf`, `Math.cos`/`Math.sin` (approximate screen coords), and `labelMath`.
- **Verification results (final tree, no Lean / no `--proof` / no `--release`):**
  - Fail-first before fixes: `test_typed_fractions_pilot.py` `3 failed, 2 passed` (strict no-op, `BigInt` unguarded, version B lookup); `web/test/graphs.test.mjs` `1 failed, 24 passed` (`15°` radical formatting parity).
  - Focused Slice 1–2: `cargo test` green, CLI + WASM rebuilt, `sync_skills.py` ok, `test_typed_fractions_pilot` + `test_capability_audit` + `test_consolidation_contracts` **`36 passed`** (`42.02s`), `linear_lesson.test.mjs` **`25 passed`**.
  - Focused Slice 3: `graphs` + `figures` + `ties` **`186 passed`**, isolated `figures.test.mjs` **`140 passed`**, `test_tiers.py` **`12 passed`**, `test_pages_in_browser.py -k "graphs or unit_circle or figure"` **`5 passed`**.
  - Single final default gate (`CARGO_INCREMENTAL=0 uv run python tools/check.py`, `4m1s`): **PASS (exit 0)** — `sync_skills.py --check` PASS, `build_wasm.py --check` PASS, `cargo test` **37 suites, 711 passed, 0 failed**, `pytest -m "not browser"` **2,897 passed, 6 skipped, 0 failed** (`173.55s`), `node --test web/test/*.test.mjs` **1,097 passed, 0 failed, 0 skipped** (`42.63s`).
  - Hygiene: `git diff --check` exit `0`, `git diff --cached --stat` empty, `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`, `tests/fixtures/frameworks/ca/7.SP.2.toml` (`Dec 19 23:44`) and `.claude/worktrees/*` untouched.
- **Net changes in this turn:**
  - `web/core.js`: `6,326 -> 6,276` L (`−50` L)
  - `src/math_engine_wasm.mjs`: `228 -> 255` L (`+27` L: safe-int guard + `lessonText` `{given.*}`/frac + `exactUnitTrig`)
  - `src/check_answers.mjs`: `400 -> 401` L (`+1` L: `KitUnitTrig` injection)
  - `web/test/helpers.mjs`: `43 -> 44` L (`+1` L)
  - `web/test/graphs.test.mjs`: `438 -> 457` L (`+19` L)
  - `rust/crates/math-engine-core/src/value.rs`: `813` L (`0` net; `pub(crate)`)
  - `rust/crates/math-engine-core/src/writing.rs`: `1,006 -> 1,027` L (`+21` L: `rational_value` + `format_latex`)
  - `rust/crates/math-engine-schema/src/types.rs`: `465 -> 470` L (`+5` L: `skip_serializing_if`)
  - `rust/crates/math-engine-schema/src/verify.rs`: `3,891` L (`0` net; `pub(crate)`)
  - `rust/crates/math-engine-schema/src/fractions.rs`: `816 -> 924` L (`+108` L: removed duplicate helpers, added `DenScale` EN/ES guidance & no-op guard)
  - `tests/test_typed_fractions_pilot.py`: `364 -> 575` L (`+211` L: 3 new regression tests)
  - `web/wasm/math_engine.wasm`: `3,844,370 -> 3,847,196` B (`+2,826` B, `3757.0 KB`)
  - `web/wasm/math_grader.wasm`: `1,708,203` B (`0` B delta, `1668.2 KB`)
- **Stale proof & remaining work:**
  - **[dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is STALE** relative to `writing.rs`, `value.rs`, `verify.rs`, `fractions.rs`, `math_engine_wasm.mjs`, `web/core.js`, and `math_engine.wasm` (and `verify.py` `RUNTIME` += `fractions.rs`). Lean proof refresh and `tools/check.py --release --answer-box` remain **PENDING explicit owner approval**.
  - **Remaining Slice 1c/1d JS:** `plotNumber`/`plotAngle`/`plotOf`/`plotSides`/`plotSigns`, `geometryOf`, `drawnChecks`/`withDrawn`/`keyTies`/`boxPlotDoubts`/`graphsApart`/`plotNotes`, plus intentionally kept display/lint/diagram JS.
  - **Next smallest deletion:** back `plotNumber`/`plotAngle` with Rust so `constantOf` and `Surd`/`Exact`/`PI` can be removed from `web/core.js`.

## Typed-Math Implementation — Prior Checkpoints & History

- **Controlling Plan:** [docs/typed-math-implementation.md](file:///Users/nmilian/Projects/teacher-kit/docs/typed-math-implementation.md) (supersedes conflicting recommendations in `docs/plans/cas-simplification-plan.md` and `docs/plans/verified-steps-plan.md`).
- **Workspace Invariants:** Local unstaged edits only on `rust-checks-skill` (`HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`); zero staging/commits/pushes/resets/cleanups (`git diff --cached --stat` empty, `git diff --check` exit 0); `.claude/worktrees/*` and quarantined `tests/fixtures/frameworks/ca/7.SP.2.toml` (`Dec 19 23:44`) untouched.
- **Orchestration:** Neon designs, reviews, integrates, rebuilds CLI/WASM, syncs skills, and runs final gates. Parallel `Gemini Helium (High)` workers own strictly non-overlapping write scopes; no recursive delegation.

### File Ownership Map (Non-Overlapping)

| Owner | Exclusive Write Scope |
| --- | --- |
| **Orchestrator (Neon)** | `docs/handoff-claude.md`, first failing Phase 0 test, CLI/WASM rebuilds, skill sync, integration reviews, sequential final gates |
| **Wave 1 Worker A** (Phase 0 Rust + shared rules) | `rust/crates/math-engine-schema/src/{verify.rs,types.rs,lib.rs}`, `src/pack_rules.json`, `src/pack_file.py` (`VERSION_FIELDS`/`VERSION_PART_FIELDS` from `PACK_RULES`) |
| **Wave 1 Worker B** (Phase 0 regression controls) | `tests/test_consolidation_contracts.py` (after Orchestrator records first failing version-ID test) |
| **Wave 1 Worker C** (JS consumer inventory) | READ-ONLY across `web/`, `src/*.mjs`, `rust/crates/math-engine-dsl/src/steps.rs`, `rust/crates/math-engine-schema/src/{words.rs,stated.rs}` |
| **Waves 2–4 (to assign sequentially)** | Phase 1 slices (`math-engine-wasm`, `web/core.js`, `src/check_answers.mjs`, `web/stage.js`, `src/math_engine.mjs`, `web/figures*.js`, `web/test/`), Phase 2 typed DSL fractions (`math-engine-dsl`, `math-engine-core/src/writing.rs`, `math-engine-schema`, `tests/`), Phase 3 dedup (`math-engine-grader`, `math-engine-core`, `src/pack_figures/`) |

### Acceptance Tests Summary

- **Phase 0 (Direct-JSON verification):** Version `id`/`check`/`_figure_template`/unknown rejected; malformed/short/surplus/injected `part` rejected; `given`-only `_figure_template` refill (`[2,4]->[3,5]` computes `8`, rejects `"6"` and face `7`, never guesses template, strips internal metadata); `langs`-order-invariant `AnswerSlots` & `key_figure`; multipart result identity/multiplicity checks & failure propagation; passing item with `doubts` fails full pack. Tested separately on native `validate`, native `pack`, shipped WASM, and Python author path.
- **Phase 1 (Recoverable JS slices):** (1a) prose `typed_wrong` vs `typedWrong` + `stage.js`/`check_answers.mjs`; (1b) `dslReportToResults`; (1c) `Plot.number`/plot/geometry/polar axes; (1d) `drawnChecks`/`keyTies`/box-plot. No arbitrary line quota; net deltas tracked separately across Rust, JS, Python, tests, and generated payloads.
- **Phase 2 (Typed DSL fractions pilot):** Reuse `Writing::Fraction`/`.over()`/`.simplest()`/`.mixed()`/`.improper()`/`.equivalent()` + proved `school` checks with `let a = Fraction(given.a, given.d); let b = Fraction(given.b, given.d); let total = a + b; total.simplest()` / `.mixed()`. Caller binds task separately; retains `3/6` before `1/2` and `7/5` before `1 2/5`; rejects `4/6`, `8/5`, `2+5`, `14/10`, equal-valued unrelated givens, missing steps, wrong form, zero/unlike denominators, overflow. Automatic linear generation stays valid; explicit proposal mode rejects missing/`null`/empty steps. Verified on native Rust, shipped WASM, and bilingual source+bundled pack.
- **Phase 3 (Close migration):** Consolidate proven-identical number parsing / figure decisions; rebuild CLI + WASM; `sync_skills.py --check`; live `--schema` parity; `--if-stale` Lean proof refresh; sequential default + `--release --answer-box` gates; browser & SymPy checks; `git diff --check`.

### Rendering Recovery Protocol (Phase 1)

Before disconnecting ANY JS consumer, record in this section: (a) disconnected consumer & replacement path, (b) failing fixture path/command, (c) exact recovery verification command. Restore each slice completely before moving to the next; never release with broken rendering.

#### Active Rendering Recovery Log
- **Slice 1a (`typedWrong` + dead `Fn` CAS) — `recovered`:**
  - Disconnected consumer: `web/core.js` `typedWrong`/`typedEval`/`typedEquations` (~200L) and its sole consumer-locked dependency `Fn`/`fnOfNode`/`fnOut`/`lnOf` (~1,277L).
  - Replacement path: Rust `math_engine_dsl::typed_wrong` -> `math-engine-wasm::typed_wrong` -> `src/math_engine_wasm.mjs` (`typedWrong`) -> `src/check_answers.mjs` (`readPlay`) & `web/stage.js` (`storyNotes` adapter). `texWrong` stays separate in `web/core.js`; full WASM stays strictly off Tier 1 pages.
  - Recovery verified: `node --test web/test/typed.test.mjs web/test/exact_answers.test.mjs web/test/stage.test.mjs` (`54/54`), full `node --test web/test/*.test.mjs` (`1,097/1,097`), `web/core.js` `8,880 -> 7,426` lines (`−1,454` lines).
- **Slice 1b (`dslReportToResults` + dead JS CAS + `figures_dice.js`) — `recovered`:**
  - Disconnected consumers: `web/core.js` `dslReportToResults`/`shownLike`/`decimalsFor` + proven-dead CAS (`styleOf`, top-level `shapeOf`, `UNIT_TABLE`/`UNITS`, `F.prototype.ceil`, `unquoted`), `src/math_engine.mjs -> web/core.js` import, and split `web/figures_dice.js`.
  - Replacement paths: Rust `ItemCheckResult` emitting `division` + locale-aware `traps` -> pure-JS `reportToKitResults` in `src/math_engine_wasm.mjs`; `web/figures_dice.js` (45L) folded directly into `web/figures.js` and removed from both source and bundled scripts.
  - Localized-trap regression found & recovered: pre-edit browser sweep caught `numbers_es.html` printing `El error da: 2,505 pasos` instead of `2.505 pasos` (and `numbers_ar.html` printing `٧ مقعد` instead of plural `٧ مقاعد`) because `web/pages.js:trapLines` passed Rust-localized `r.traps` into `Core.parseAnswer` without un-localizing. Fixed by exporting `toPlain` in [web/core.js](file:///Users/nmilian/Projects/teacher-kit/web/core.js#L6316) (`toPlain: toPlain`), converting primary-language trap strings via `Core.toPlain(gives, marksNow((pack.langs && pack.langs[0]) || "en"))` in [web/pages.js](file:///Users/nmilian/Projects/teacher-kit/web/pages.js#L1253), and pinning `key({ ...steps, trap: "2500 + 5" }, COMMA).trap === "2.505"` in [web/test/forms.test.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/forms.test.mjs#L362). Also restored `key_text -> shown_like` for mismatch errors in `verify.rs` while keeping `format_like_answer` on `trap_outputs`.
  - Recovery verified: `web/core.js` `7,426 -> 7,231` (`−195` L), `1,097/1,097` Node, `numbers_es.html` browser test `1/1` passed (`1.26s`), `numbers_ar.html` verified `['الخطأ الشائع يعطي: ٧ مقاعد', 'الخطأ الشائع يعطي: ٣٠']`.
- **Slice 1b+ (`Poly.prototype.factored` / `Factored` / Zassenhaus / Kronecker) — `recovered`:**
  - Disconnected consumer: `web/core.js` `Factored`/`factoredWide`/Zassenhaus/Kronecker factoring (`−703` L), kept alive solely by `web/test/ties.test.mjs:238`.
  - Replacement path: `wasm.evalDsl('P("x^2 - 5x + 6").factored()')` + `K.P("x^2 - 5x + 6")` in `web/test/ties.test.mjs:238`.
  - Recovery verified: `web/core.js` `7,231 -> 6,528` (`−703` L), `1,097/1,097` Node.
- **Slice 1b++ (dead `Complex`, non-`sin`/`cos` trig, `Poly.leading`/`derivative`) — `recovered`:**
  - Disconnected consumers: unreachable JS `Complex`/`I`/`complexOf`/`complexOf.root`/`complexOf.polar`/`onTop`/`oneFraction` + dead `instanceof Complex` branches + unused `constantOf(..., withI)` param (`isZero` kept; `Complex.root(...)` hint trimmed from `rootOf` error), dead `TANGENTS`/`NO_VALUE`/`tangentOf`/`oneOverOf`/`TRIG.{tan,sec,csc,cot}`/`inverse`/`asin`/`acos`/`atan` (`SINES`/`sineOf`/`cosineOf`/`sin`/`cos` kept for `plotUnit`), and dead `Poly.prototype.leading`, `letterFor`, `Poly.prototype.derivative`.
  - Recovery verified: `web/core.js` `6,528 -> 6,326` (**`−202` L**, cumulative **`8,880 -> 6,326`, `−2,554` L / `−28.8%`**), `sync_skills.py --check` exit 0, `node --test web/test/*.test.mjs` **`1,097/1,097` passed (0 failed, 0 skipped)**.

### Checkpoints

| ID | Milestone | Status | Notes / Evidence |
| --- | --- | --- | --- |
| **C0** | Brief recorded + first failing Phase 0 version-ID test | `done` | Reproduced `id` bypass on CLI `validate`, CLI `pack`, and WASM (`test_phase0_version_id_change_cannot_hide_wrong_answer` failed before fix; Python already rejected `id`) |
| **C1** | Phase 0 fixes + independent regressions + JS consumer inventory | `done` | Workers A (`3258be4f-db31-4dc6-95c3-59f42d85486b`), B (`50ac34cd-db2f-4340-bb0c-6d0bd6b140ed`), C (`37d7bd58-5063-485c-9bad-4b449f075323`), all `Gemini Helium (High)`. CLI + WASM rebuilt (`math_engine.wasm` 3673.4 KB, `math_grader.wasm` 1668.4 KB, 0 warnings); `math-engine-schema` + `math-engine-wasm` `112/112`; `pack_file.py --schema` unchanged (`608197da8c2f`); `test_pack_file.py` + contracts + CLI `2,233/2,234` (1 assertion fixed in `no_tmpl_keeps_a`), then `test_consolidation_contracts.py` + `test_engine_cli.py` `28/28` (`KIT_ANSWER_BOX=0`) and `28/28` (`KIT_ANSWER_BOX=1`). |
| **C2a** | Phase 1 Slice 1a (Rust `typed_wrong` + delete JS `typedWrong`/`Fn`) | `done` | Worker 2A (`b03d87eb-842e-441a-9505-f76621269223`, `Gemini Helium (High)`): `web/core.js` `8,880 -> 7,426` (`−1,454` L); `math_grader.wasm` unchanged (`1668.4 KB`, `5e2ed6ea7da8...`); `54/54` recovery, `1,097/1,097` Node. |
| **C2b** | Phase 1 Slices 1b, 1b+, 1b++ + localized-trap fix + `figures_dice.js` fold | `done` | Workers 3A (`9ce686b3-b0f3-4b6d-a405-dea7ffa798be`), 3B (`9e3a6a35-8822-4748-a5ae-dec09a50493d`), 1b+ (`b8f2df40-164f-4629-8eec-6e9edc2ecf3f`), all `Gemini Helium (High)`, plus Neon Slice 1b++ cleanup + `toPlain`/`trapLines` fix. `web/core.js` `7,426 -> 6,326` (`−1,100` L); `web/figures_dice.js` deleted; `1,097/1,097` Node; `numbers_es.html` browser `1/1`; `numbers_ar.html` plural verified. |
| **C3** | Phase 2 typed DSL fractions pilot (native + WASM + bilingual pack + edge cases) | `done` | Worker 2B (`4c4aa796-e2d5-42e9-b074-1633e9bead7b`, `Gemini Helium (High)`): `Writing::add_like`, bounded `WorkGraph`/`run_traced`, strict `isolate` `require_steps`, `add_like_fractions` verified lesson (`teach()` emits `{given.*}`), `fractionLesson` WASM helper. Extended `tests/test_typed_fractions_pilot.py` (`364` L) with `denominator: 12` / `6`, JSON `null` proposal & linear `steps` / `verifyLinear(..., null)`, `EXACT_MOST` overflow (`unreduced` + `denominator`), and `135`-`let` `MAX_WORK_NODES = 128` bound. Schema SHA-256 `f25a39fc01299d4834dba510b4b4155b49a3084095231fe67d9b7ee22ee1313c` (`source==bundled`, intentional: `math.operations` += `add_like_fractions`, `math.add_like_fractions`, `math.isolate.optional` += `require_steps`). |
| **C4** | Phase 3 dedup + `verify.RUNTIME` fix + focused checks | `done (proof STALE; release PENDING)` | Worker 3C (`8f8410e6-d3c0-4f8c-870c-e7536e9eba93`, `Gemini Helium (High)`): `math-engine-grader/src/numbers.rs` dedup (`−8` L) + `rust_proof/README.md` sync (`145 -> 152` claims). Added `"rust/crates/math-engine-schema/src/fractions.rs"` to `verify.RUNTIME` ([verify.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/rust_proof/verify.py#L49)); `test_capability_audit.py` `10/10`. All focused checks green (below). **Proof `dist/standard-audit/rust-proof.json` is STALE; `--release` PENDING owner approval; default `tools/check.py` owned by Codex.** |

### Stale Proof, Cancelled Run & Pending Checks (Honest Status)

- **Pre-fix Lean proof (`task-3933`, exit 0, 46m25s):** Proved 152 claims, 6 checkers, 48/48 rejected controls (`rests_on`: 473 translated Rust / 68 specification / 289 proof files) on the tree **before** the `toPlain` export (`web/core.js`), Slice 1b++ deletion (`web/core.js`), and `verify.RUNTIME` addition (`fractions.rs`).
- **Pre-fix full sweeps (before `toPlain` + Slice 1b++ + `verify.RUNTIME`):** Non-browser pytest (`KIT_ANSWER_BOX=0`): `2,893 passed, 6 skipped, 1 failed` (`test_capability_audit.py:321` only). Browser smoke (`KIT_ANSWER_BOX=1`): `32 passed`. Browser sweep (`KIT_ANSWER_BOX=1`): `577 passed, 1 failed` (`test_pages_in_browser.py:1083` localized trap — subsequently fixed and re-verified).
- **Cancelled proof rerun (`task-4094`, exit 143, 17m8s):** Owner explicitly cancelled after 24/48 controls were rejected; NOT restarted.
- **Current proof record status:** [dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) is **STALE** against current `web/core.js` (`toPlain` export + Slice 1b++ deletion) and `tools/standard_audit/rust_proof/verify.py` (`RUNTIME` += `fractions.rs`).
- **Pending checks / ownership:**
  - **Codex owns:** `tools/check.py`, proof freshness test selection, and default `python3 tools/check.py` run.
  - **Pending explicit owner approval:** Fresh Lean proof refresh (`reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json --if-stale`) and `tools/check.py --release --answer-box`.

### Latest Focused Verification Evidence (Post Slice 1b++ & Post Pilot Edge Cases, No Lean/Release)

- `uv run python tools/sync_skills.py --check && uv run python tools/build_wasm.py --check` — **PASS (exit 0)**
- `CARGO_INCREMENTAL=0 cargo test --manifest-path rust/Cargo.toml -q` — **711 passed, 0 failed** (37 suites)
- `node --test web/test/*.test.mjs` — **1,097 passed, 0 failed, 0 skipped** (`42.65s`)
- `KIT_ANSWER_BOX=0` focused Python (`test_typed_fractions_pilot`, `test_consolidation_contracts`, `test_engine_cli`, `test_tiers`, `test_capability_audit`) — **52 passed** (`45.71s`) + `test_pack_file -k "python_and_the_page_agree or answer_checker_reads_a_pack_whose_language"` — **8 passed** (`0.90s`)
- `KIT_ANSWER_BOX=1` focused Python (same sets) — **52 passed** (`45.32s`) + **8 passed** (`0.89s`)
- `KIT_ANSWER_BOX=1` focused browser (`tests/test_pages_in_browser.py -k "test_a_language_that_writes_its_numbers_another_way or tier"`) — **1 passed** (`1.26s`; note `tier` tests live in `test_tiers.py` and passed in both modes above)
- Note on `tests/test_typed_fractions_pilot.py`: initial `overflow_denominator` case used `form: "reduced"` (where `1 << 54` fits within `MAX_BITS = 33,220` and legitimately returned `3/18014398509481984`); updated to test the `EXACT_MOST = (1 << 53) - 1` response denominator limit on both `form: "unreduced"` and `form: "denominator"` (`52/52` passed both modes).
- Schema & boundary parity: `pack_file.py --schema` `f25a39fc01299d4834dba510b4b4155b49a3084095231fe67d9b7ee22ee1313c` (`source==bundled`), `lesson_plan.py --schema` `66781a31ab72adf95bd58c3a8acc42240e664b7621269b2b55ed1763981f303b` (`source==bundled`), `git diff --check` clean (exit 0), `git diff --cached --stat` empty, `HEAD = 1568e6cd2580e564831d88e37a6a0548919f5434`.

### All 9 Helium Workers (Typed-Math Implementation)

| Wave / Role | Conversation ID | Model | Scope |
| --- | --- | --- | --- |
| **1A** Phase 0 Rust Verification | `3258be4f-db31-4dc6-95c3-59f42d85486b` | `Gemini Helium (High)` | `math-engine-schema/{verify,types,lib}.rs`, `pack_rules.json`, `pack_file.py` |
| **1B** Phase 0 Regression Tests | `50ac34cd-db2f-4340-bb0c-6d0bd6b140ed` | `Gemini Helium (High)` | `tests/test_consolidation_contracts.py` |
| **1C** JS Consumer Inventory | `37d7bd58-5063-485c-9bad-4b449f075323` | `Gemini Helium (High)` | READ-ONLY (`web/`, `src/*.mjs`, `steps.rs`, `words.rs`, `stated.rs`) |
| **2A** Slice 1a `typedWrong` & `Fn` | `b03d87eb-842e-441a-9505-f76621269223` | `Gemini Helium (High)` | `steps.rs`, `math-engine-wasm`, `math_engine_wasm.mjs`, `check_answers.mjs`, `stage.js`, `web/core.js` |
| **2B** Phase 2 Typed Fractions Pilot | `4c4aa796-e2d5-42e9-b074-1633e9bead7b` | `Gemini Helium (High)` | `writing.rs`, `dsl/{work,eval,lib}.rs`, `schema/{fractions,linear}.rs`, `pack_file.py` |
| **3A** Slice 1b Traps & Report Adapter | `9ce686b3-b0f3-4b6d-a405-dea7ffa798be` | `Gemini Helium (High)` | `verify.rs`, `math_engine_wasm.mjs`, `math_engine.mjs`, `check_answers.mjs` |
| **3B** Dead JS CAS & Figures Fold | `9e3a6a35-8822-4748-a5ae-dec09a50493d` | `Gemini Helium (High)` | `web/core.js`, `web/figures.js` (deleted `web/figures_dice.js`) |
| **3C** Phase 3 Rust Parser Dedup | `8f8410e6-d3c0-4f8c-870c-e7536e9eba93` | `Gemini Helium (High)` | `math-engine-grader/src/numbers.rs`, `tools/standard_audit/rust_proof/README.md` |
| **1b+** Dead JS Factoring Cleanup | `b8f2df40-164f-4629-8eec-6e9edc2ecf3f` | `Gemini Helium (High)` | `web/core.js` (`Factored`/Zassenhaus/Kronecker), `web/test/ties.test.mjs:238` |

### Exact Final Line Counts, Diff Stats & WASM Payloads

| Artifact / File | Final Size / Lines | Key Delta |
| --- | ---: | --- |
| `web/core.js` | `6,326` L | `−2,554` L (`−28.8%`) from `8,880` L Wave 1 baseline (`5,124` changed vs `HEAD`) |
| `web/figures.js` | `5,232` L | folded in `web/figures_dice.js` (`45` L, deleted from `web/` & `plugins/`) |
| `web/pages.js` | `1,789` L | `trapLines` `Core.toPlain` fix + `PACK_RULES` layout |
| `web/stage.js` | `865` L | switched `storyNotes` to Rust `typedWrong` adapter |
| `src/math_engine_wasm.mjs` | `228` L | `typedWrong`, `fractionLesson`, pure-JS `reportToKitResults` |
| `src/math_engine.mjs` | `162` L | severed `web/core.js` import |
| `src/check_answers.mjs` | `400` L | Rust `typedWrong` + removed `figures_dice.js` VM load |
| `src/pack_file.py` / `src/pack_rules.json` | `2,684` L / `42` L | `add_like_fractions` + `require_steps` schema + `version_fields` |
| `rust/crates/math-engine-core/src/writing.rs` | `1,006` L | `+151` L vs `HEAD` (`Writing::add_like`) |
| `rust/crates/math-engine-dsl/src/{work,steps,eval,lib}.rs` | `108` / `1,347` / `3,313` / `489` L | bounded `WorkGraph`/`run_traced` (`MAX_WORK_NODES = 128`) + `typed_wrong` parity |
| `rust/crates/math-engine-schema/src/{fractions,linear,verify,lib}.rs` | `816` / `595` / `3,891` / `1,206` L | `fractions.rs` pilot, strict `require_steps`, Phase 0 hardening, `division`/localized `traps` |
| `rust/crates/math-engine-wasm/src/lib.rs` | `309` L | `typed_wrong` export |
| `rust/crates/math-engine-grader/src/numbers.rs` | `891` L | `−8` L proven-identical helper dedup |
| `tests/test_consolidation_contracts.py` | `1,037` L | Phase 0 + consolidation contracts |
| `tests/test_typed_fractions_pilot.py` | `364` L | Section 2 acceptance table + SymPy oracle + EN/ES Tier-1 parity + 5 edge cases |
| `web/wasm/math_engine.wasm` | `3,844,370` B (`3754.3` KB) | `+93,686` B (`+2.50%`) vs pre-Phase-0 (`3,750,684` B) |
| `web/wasm/math_grader.wasm` | `1,708,203` B (`1668.2` KB) | `−191` B vs pre-Phase-0 (`1,708,394` B) |

*(Note: `git diff --stat` over the 16 tracked source files listed above: `4,053` insertions, `8,325` deletions — net `−4,272` lines, with new untracked Rust files `work.rs` `108` L + `fractions.rs` `816` L = `+924` L and new tests `1,401` L.)*

### Audit of Remaining JS Math Decisions & Deferred Items

- **Deferred Slice 1c (`Core.plot.*`, `Core.geometry`):**
  - **Completed in Codex follow-up:** `plotUnit` exact `sin`/`cos` moved to existing Rust `evalDsl` (`math_engine_core::trig::special_angle`) via `KitUnitTrig`; deleted the JS `sin`/`cos` exact table (`−50` net L in `web/core.js`).
  - Live callers: [web/figures.js](file:///Users/nmilian/Projects/teacher-kit/web/figures.js#L2273) (`Core.plot`) and [web/figures.js](file:///Users/nmilian/Projects/teacher-kit/web/figures.js#L4239) (`Core.geometry`), plus `web/test/{graphs,geometry,figures}.test.mjs`.
  - Dependencies kept in `web/core.js`: `readMath`, `constantOf`, `F`, `Surd`, `Exact`, `PI`, `rootOf`, and approximate `Math.cos`/`Math.sin` for screen coordinates.
  - Why deferred: requires defining a new build-time pre-evaluated plot/geometry Rust→JS payload contract and migrating 20+ non-WASM Node tests.
  - **Next smallest deletion:** back `plotNumber` / `plotAngle` with Rust so `constantOf` and `Surd`/`Exact`/`PI` can be removed from `web/core.js`.
- **Deferred Slice 1d (`drawnChecks`, `withDrawn`, `keyTies`, `boxPlotDoubts`, `graphsApart`, `plotNotes`):**
  - Live callers: [src/check_answers.mjs](file:///Users/nmilian/Projects/teacher-kit/src/check_answers.mjs#L153) (`withDrawn`/`drawnChecks`) and `web/test/{ties,data,graphs,answers}.test.mjs`.
  - Dependencies kept in `web/core.js`: `Numbers` (`halves`/`q1`/`q3`/`iqr`/`outliers`/`whiskers`), `Region`/`readRegion`, `Equation`/`Expr`, `Poly`/`Rational` (reached via `ratioOf`/`wideLowest`/`plotNotes`), `statedIn`/`typedOnKey`, `boxPlotDoubts`, `keyTies`, `graphsApart`.
  - Why deferred: build-time only (never shipped to Tier-1 browser pages); migrating SVG-to-math consistency checks into Rust would require a new SVG/figure validation bridge with higher churn than benefit during this milestone.
- **Intentionally kept build-time Display / Lint / Diagram JS:**
  - `texWrong`/`texDefined` (LaTeX lint — no Rust equivalent; kept separate from `typed_wrong`).
  - `readNumber`/`readCoded`/`readItems`/`show`/`showItem`/`tex`/`localMarks`/`toPlain`/`plainPack`/`marksIn`/`labelMath`/`plainMath` (key/worksheet formatting & localization).
  - `tilesOf`, `ganttOf`, `diagram.{network,venn,tree,factorTree,mapping,machine,circuit,bricks,algebraTiles,areaModel,shapeLines,patternMarks}` (layout/diagram helpers; discrete `Network`/`Schedule` calculations live inside those diagram builders).
  - Test-only `KitCore` exports kept for existing Node unit tests: `K.F`, `K.P`, `K.root`, `K.PI`, `K.SHOW_AS`, `K.texDefined` (zero production callers outside `web/core.js`).

### Next Engineering Follow-Up Plan: Fast Local Proof Feedback (Out of Scope for Current Assignment)

- **Observed Bottleneck:** Compared with the prior proof record, all formal inputs (`SOURCES`, `.lean`, `verify.py`, `lean_checks.py`, `claims.py`, `claims.json`) and all 48 `CONTROLS` definitions matched while only 13 `RUNTIME` fingerprints changed. Yet `verify.py` reran full Charon+Aeneas translation and all 48 mutation controls (~35–50m), repeating full `charon rustc` and serialized `aeneas_lock` Aeneas translation once per mutation (`tools/standard_audit/rust_proof/verify.py:706-711`).
- **Immediate Targeted Developer Loop (measured/typical timings):**
  - Rust workspace + WASM + skill sync: `CARGO_INCREMENTAL=0 cargo test --manifest-path rust/Cargo.toml -q` (~22s) + `uv run python tools/build_wasm.py` (~18s) + `uv run python tools/sync_skills.py --check` (<1s).
  - Node + focused Python contracts/audit: `node --test web/test/*.test.mjs` (~45s) + `.venv/bin/python -m pytest tests/test_capability_audit.py tests/test_consolidation_contracts.py tests/test_typed_fractions_pilot.py tests/test_tiers.py -q` (~35s).
  - Scoped formal controls only when touching `school/` or `.lean`: `reproduce_macos.py --keep --workers 4 --changed-since dist/standard-audit/rust-proof.json` (or `--module <Name>` / `--controls <range>`, ~1–4m).
  - Total inner loop: **~2m** (runtime-only changes) / **~5m** (scoped formal change) vs ~50m full release cycle.
- **Evaluated Safe Reuse Design (Next Assignment — Proof Runner Redesign Out of Scope Here):**
  - Key formal proof + 48-control mutation evidence strictly by `(inputs_hashes [school/*.rs, *.lean, verify.py, lean_checks.py, claims.py, claims.json], controls_spec_hash, lean_version, mathlib_rev, charon_rev, aeneas_sha256, backend_manifest_sha256, rust_nightly_pin, translation_sha256)`.
  - When that formal key matches and only `RUNTIME` files changed, require **fresh runtime integration checks** (`cargo test` across `core`/`schema`/`wasm`, `build_wasm.py --check`, `test_capability_audit.py`, live `certified!` checks) and record explicit provenance (`formal_reused_from` alongside freshly recorded `runtime` hashes and check outcomes — never silent restamping).
  - Also evaluate removing or narrowing `aeneas_lock` across isolated `subwork` directories and reusing precompiled `.olean` bases across mutation workers to speed up cold/full formal runs.
- **Required Invalidation Tests & Full Fallback:**
  - Negative tests forcing cache miss / full formal rerun on any 1-byte edit to `school/*.rs`, any `.lean`, `verify.py`/`lean_checks.py`/`claims.py`/`claims.json`, any `CONTROLS` entry, any toolchain or dependency pin (`LEAN`, `AENEAS`, `CHARON`, `NIGHTLY`, `lake-manifest.json`), or any tampered/incomplete prior record.
  - Preserve strict release gates (`tools/check.py --release`) and an explicit `--full-proof` / `--no-reuse` cold end-to-end fallback; never restamp evidence.

### Wave 1 JS Consumer Inventory Summary (Worker C, Read-Only)

- **Slice 1a (`typedWrong` vs Rust `math_engine_dsl::typed_wrong`):** `typedWrong` (`web/core.js:6421`) has 2 live prod callers (`web/stage.js:616,622`, `src/check_answers.mjs:378`); `texWrong` (`core.js:6486`) has no Rust counterpart and stays separate. Gaps to close before switchover: (1) no WASM export for `typed_wrong` in `math-engine-wasm/src/lib.rs`, (2) `school_argument` (`steps.rs:948-954`) rejects unbraced `\ln \pi` / `\sqrt\pi` / `\ln -1`, (3) identifier guard (`steps.rs:928-931`) strips tokens without word boundaries, (4) broad `\,` stripping (`steps.rs:342,845`), (5) `TYPED_SIGN` (`\\log` vs `\\log_`), (6) `conversion_apart` base list (`28` English abbreviations) & plain-text locale test coverage (`2,5 + 2,5 = 5`).
- **Slice 1b (`dslReportToResults`, `core.js:8753-8851`, 99L):** Used by `src/math_engine.mjs:27,119`, `src/check_answers.mjs:25,133`, `web/test/helpers.mjs:3,10,43`. Gaps vs Rust `ItemCheckResult`: `kept.formatted`→`text` rename, `likeTheAnswer` trap formatting (`trap_numbers`), `part` label slice, and `worked`-derived grader metadata (`expressionShape = shapeOf(readMath(...))`, `division` polynomial TeX, `region`, `anyOrder`, `coordinates`, `matrix`, `factorMode`, `clock`, `ratio`, `response.denominator`).
- **Slice 1c (`Plot.*` & `geometryOf`):** `figures.js` uses `Core.plot` (`number`/`label`/`angle`/`unit`/`fn`/`sides`/`closed`/`signs`) + `Core.geometry` (`core.js:7693-8067`). `plot*` calls `readMath` → `constantOf` → `F`/`Surd`/`PI`/`rootOf`/`Exact` (NO direct `Fn` or `Poly`). Covered by `web/test/graphs.test.mjs` and `packs/engine-and-oracles/pack.toml`.
- **Slice 1d (`drawnChecks`, `keyTies`, `boxPlotDoubts`):** Entry `src/check_answers.mjs:153` → `KitCore.withDrawn`/`drawnChecks`. Covers `texNotes`, `pictureNotes`/`plotNotes`, `boxPlotDoubts`, `graphsApart`, `keyChecks` (`keyTies`, `typedOnKey`, `blanksInOrder`, `keyGraphDoubts`).
- **Test inventory (`web/test/*.test.mjs`, 39 tests + 2 helpers):** 20 call `KitCore` directly, 1 `LEVELS` only (`themes`), 15 via `check_answers.mjs`/WASM/`checkDrawn`/`reportToKitResults`, 3 pure JS (`lesson`, `power_roots`, `stage`).
- **Key removable `web/core.js` (8,880L) blocks:** `F` (127L), `Surd`/`PI` (125L), `Exact` (611L), `Complex` (125L), `Poly`/factoring (945L), `Rational` (205L), `readMath`/`constantOf` (370L), `Fn` (1,268L), `typedWrong` (200L), `dslReportToResults` (99L), plus `web/figures_dice.js` (45L).

---

## Parallel Helium Swarm Follow-Up (Schema Unification, Figure Surface Collapse & Test Simplification) — DONE (Pending Independent Review)

- **Status:** COMPLETE AND VERIFIED. Both sequential `tools/check.py` gates passed after a fresh Lean proof rerun. Local and unstaged on `rust-checks-skill`, `HEAD` untouched at `1568e6cd2580e564831d88e37a6a0548919f5434`, zero staged changes, `git diff --check` clean (exit 0), both `.claude/worktrees/*` and `tests/fixtures/frameworks/ca/7.SP.2.toml` untouched (`Dec 19 23:44`).

### Worker Identities & Exclusive Scopes

| Role | Conversation ID | Model | Exclusive Scope |
| --- | --- | --- | --- |
| **Worker A** (Rust Schema Validation Engineer) | `44b7f036-f8d6-47aa-b7e1-74b256336a60` | `Gemini Helium (High)` | `rust/crates/math-engine-schema/src/{verify.rs,words.rs,types.rs,lib.rs}` |
| **Worker B** (Python Pack Figures Engineer) | `ef5aab56-2cd2-4d17-995f-78fbf20190fb` | `Gemini Helium (High)` | `src/pack_file.py`, `src/shared.py`, `src/pack_figures/{__init__,common,counting,measure,geometry,data}.py` |
| **Worker C** (Consolidation Contract Test Engineer) | `5dc1f29f-8b79-4f87-a5e1-89d40f71a891` | `Gemini Helium (High)` | `tests/test_consolidation_contracts.py` |

*(No recursive delegation, no model substitutions, no worker builds/generated-file edits/repo-wide gates. Neon reviewed all diffs, deduplicated `words.rs`/`verify.rs`, updated 3 private-reexport assertions in `tests/test_pack_file.py`, updated `docs/architecture-tiers.md`, fixed test fixtures, rebuilt CLI & WASM, synced skills, ran probes, refreshed proof, and ran both gates sequentially.)*

### Summary of Changes & Neon Deduplication

- **Rust `math-engine-schema` (Worker A + Neon dedup):**
  - Unified `validate_pack_schema` to expand every version via shared `with_version(pack, at)` (same path as `check_pack_with`), removing the incomplete ad-hoc `prob.version` loop; `with_version` now clears stale version-A `_figure_template` when `figure` is overridden without `_figure_template` and preserves it when only `given` changes.
  - Deleted permissive `is_figure_placeholder` shortcut; added `AnswerSlots` (with `resolve_placeholder` collapsing duplicate `{}`/`{answer.KEY}` handling in `exact_int_in`), `parse_whole_answer`, `collect_kept_names` (via `math_engine_dsl::pieces`), and `validate_problem_pictures` (shared across `prob` and `part`, also covering `part[*].choices`).
  - Added `words::picture_place_notes` (keeping `places_in_picture` private in `words.rs`) and replaced duplicated `figure`/`key_figure` loops in both `words::place_notes` and `verify.rs`.
  - Added local `regex!` macro in `verify.rs` and 3 unit tests in `lib.rs` (`cargo test -p math-engine-schema`: `104/104` passed, 0 warnings).
- **Python `src/pack_file.py` + `src/shared.py` + `src/pack_figures/` (Worker B + Neon cleanup):**
  - Collapsed `src/pack_file.py`'s **54-name** `from pack_figures import ...` to `1` `import pack_figures` (`0` private re-exports; only 9 public figure re-exports kept).
  - Collapsed `src/pack_figures/__init__.py`'s **55-name** `from .common import ...` to `0` (`from . import common, counting, data, geometry, measure`), removed mutable `_WHOLE`/`_PICTURE_CHECKS` back-patching, wrapped `WHOLE`/`PICTURE_CHECKS` in immutable `types.MappingProxyType`, moved `listed`/`whole` into `src/shared.py`, added `schema_fields()`, and compacted `__all__` (32 explicit exports). All 70 figure kinds preserved; live schema SHA-256 unchanged (`608197da8c2f`, `66781a31ab72`).
- **Tests & Docs (Worker C + Neon fixes):**
  - Simplified `tests/test_consolidation_contracts.py` from `1,013 -> 653` lines (`-360` lines) using table-driven cases and shared helpers while adding **Probe A** (`key_figure` placeholders + positive controls), **Probe B** (multipart `garden` & list `{answer.*}` slots), **Probe C** (version B invalid `choices` die `7` direct JSON + version B `figure` `[0, 7]`/`[6, 1]` + stale `_figure_template` isolation), and collapsed-surface dependency checks.
  - Updated the 3 removed-private-reexport assertions in `tests/test_pack_file.py` (lines 776–778, 6146–6148, 6155–6160) to use `pack_figures.{PICTURES,PICTURE_CHECKS,WHOLE,WHOLE_ONLY,check_figure}`.
  - Updated [docs/architecture-tiers.md](file:///Users/nmilian/Projects/teacher-kit/docs/architecture-tiers.md): fixed `figures.dice.max_face` → `figures.dice.max`, added separate native CLI rebuild command (`cargo build --manifest-path rust/Cargo.toml -p math-engine-cli`), and clarified actual ownership including Rust `serde` enum parity.

### Exact Pre-Swarm vs. Post-Swarm Metrics

| File / Metric | Pre-Swarm | Post-Swarm | Delta |
| --- | ---: | ---: | ---: |
| `rust/crates/math-engine-schema/src/verify.rs` | `2,799` L | `3,163` L | `+364` L |
| `rust/crates/math-engine-schema/src/types.rs` | `465` L | `465` L | `0` L |
| `rust/crates/math-engine-schema/src/lib.rs` | `242` L | `386` L | `+144` L |
| `rust/crates/math-engine-schema/src/words.rs` | `2,529` L | `2,537` L | `+8` L |
| `src/pack_file.py` | `2,691` L | `2,680` L | `-11` L |
| `src/shared.py` | `63` L | `72` L | `+9` L |
| `src/pack_figures/__init__.py` | `62` L | `136` L | `+74` L |
| `src/pack_figures/common.py` | `775` L | `739` L | `-36` L |
| `src/pack_figures/counting.py` | `592` L | `593` L | `+1` L |
| `src/pack_figures/{measure,geometry,data}.py` | `1,744` L | `1,744` L | `0` L |
| `tests/test_consolidation_contracts.py` | `1,013` L | `653` L | `-360` L |
| `docs/architecture-tiers.md` | `135` L | `140` L | `+5` L |
| **14-file subtotal** | **`13,110` L** | **`13,308` L** | **`+198` L** *(tests `-360` L; Rust schema unification/tests `+516` L; Python figure facade `+37` L)* |
| `from pack_figures import ...` in `src/pack_file.py` | `54` names | `0` (`1` module import) | `-54` |
| `from .common import ...` in `src/pack_figures/__init__.py` | `55` names | `0` (`32` `__all__` exports) | `-55` |
| `web/wasm/math_engine.wasm` | `3,739,775` B | `3,750,684` B | `+10,909` B |
| `web/wasm/math_grader.wasm` | `1,708,394` B | `1,708,394` B | `0` B |
| `plugins/teacher-kit/scripts` (clean, 0 `.pyc`) | `40` files | `40` files (`7,383,346` B) | `80` total synced entries |

### Verification Evidence (All Freshly Executed on Final Checkout)

- **CLI & WASM rebuild + skill sync:** `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli` (`2.26s`, 0 warnings), `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py` (`16.56s`, 0 warnings), `uv run python tools/sync_skills.py && uv run python tools/sync_skills.py --check` (`80 files in place, 0 removed`).
- **Sequential reference probes (`/tmp/kit-review.W3stiF/`, zero racing):**
  - `key.py`: `'{}'`, `'?'`, `'{kept.fake}'`, `'{answer.b}'`, `7` → **all fail** across PY, CLI `validate` (`1`), and WASM (`schema`); `6` → **all pass**.
  - `garden.py`: `''` → **all pass**; `'c'` (open part) and `'d'` (nonexistent part) → **all fail** across PY, CLI `validate` (`1`), and WASM (`schema`).
  - `version.py`: `6` → CLI `0` & WASM `pass`; `7` → CLI `1` & WASM `["Version B: problem 'dice' choices: figure.dice values must be whole numbers from 1 to 6 ..."]` (PY fails on missing `answer` in that raw probe).
- **Schema, sample & installed parity:** `pack_file.py --schema` (`608197da8c2f`) and `lesson_plan.py --schema` (`66781a31ab72`) byte-identical (`source==bundled==baseline`); `17/17` sample packs + `2/2` plans + standards map byte-identical (`source==bundled==baseline`, Tier-1 clean); `14/17` `--students --on-screen` byte-identical (grader-only WASM; 3 young/book sheets properly refused).
- **Focused both-mode + Node suite:** `tests/{test_consolidation_contracts,test_tiers,test_engine_cli}.py`: `KIT_ANSWER_BOX=0` **35 passed** (`23.24s`), `KIT_ANSWER_BOX=1` **35 passed** (`23.10s`); `node --test web/test/*.test.mjs`: **1,097 passed, 0 failed, 0 skipped** (`42.88s`).
- **Fresh Lean proof rerun (`--if-stale`):** `CARGO_INCREMENTAL=0 uv run python tools/standard_audit/rust_proof/reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json --if-stale` — **PASS (exit 0, 36m54s)**, all proofs from `[propext, Classical.choice, Quot.sound]`, 152/152 claims, **48/48** Rust mutation controls rejected.
- **Gate 1 — Default (`CARGO_INCREMENTAL=0 uv run python tools/check.py`, `KIT_ANSWER_BOX=0`, 4m21s): PASS (exit 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `698 passed / 0 failed`, Python non-browser `2,884 passed, 6 skipped, 0 failed`, Node `1,097 passed, 0 failed, 0 skipped`.
- **Gate 2 — Release (`CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box`, `KIT_ANSWER_BOX=1`, 12m54s): PASS (exit 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `698 passed / 0 failed`, Python non-browser `2,890 passed, 0 skipped, 0 failed`, Node `1,097 passed, 0 failed, 0 skipped`, Browser smoke `32 passed, 0 skipped` (`72.25s`), Browser sweep `578 passed, 0 skipped` (`408.45s`), `reproduce_macos.py --if-stale` confirmed fresh record, `standards.py --export` regenerated `dist/standard-audit/capabilities.html`.
- **`git diff --check`:** PASS (exit 0).

### Limitations & Notes

- **Direct-JSON vs Python authoring divergence on `choices`:** `src/pack_file.py:_check_choices` unconditionally rejects object choices (like `{"dice": 6}`) on young/book sheets; Rust `validate_pack_schema` still validates object choices for standalone direct-JSON engine clients (`Probe C` pins `choices` on CLI/WASM and `figure` `[6, 1]`/`[0, 7]` across all three paths).
- **`collect_kept_names` lexer behavior:** Uses `math_engine_dsl::pieces`; if a `check` expression fails to lex, `{kept.NAME}` in `key_figure` is also flagged as unkept until the syntax error is fixed.
- **Minor wording overlap on missing `{given.NAME}` in bounded figure fields:** Emits both the field-specific `figure.<field>` message and `picture_place_notes`'s message; both are accurate.
- **Scope note on net line count:** Adding unified Rust version/placeholder validation and unit tests (`verify.rs` +364, `lib.rs` +144, `words.rs` +8) outweighed the `-360` line test simplification (`+198` net across the 14 files), while genuinely eliminating the 3 missed schema holes, the 54/55-name import surfaces, mutable registry back-patching, and duplicated picture-place/version-expansion paths.

---

## Consolidation Plan (`docs/plans/consolidation-plan.md`) — DONE (Pending Independent Codex Review)

- **Status:** ALL 4 PHASES, ONE-SCREEN GUIDE, FRESH LEAN PROOF RERUN, AND BOTH SEQUENTIAL GATES COMPLETE AND PASSED. Ready for independent Codex review.
- **Git & Environment State:** Branch `rust-checks-skill`, `HEAD` untouched at `1568e6cd2580e564831d88e37a6a0548919f5434`, zero staged changes (`git diff --cached --stat` empty), `git diff --check` clean (exit 0), both `.claude/worktrees/*` untouched, `tests/fixtures/frameworks/ca/7.SP.2.toml` untouched (`Dec 19 23:44`).
- **Baseline Captured:** `/Users/nmilian/.gemini/antigravity-cli/brain/f34e4770-d853-49c2-82ad-9ec19b72e41b/scratch/consolidation_baseline/baseline.json` (`pack_schema.json` sha256 `608197da8c2f`, `plan_schema.json` sha256 `66781a31ab72`, 20 sample/plan/map HTML hashes, line counts, WASM bytes, plugin bundle size).

### Before vs. After Complexity, Generated Output & Bundle Sizes

| Metric / Component | Before (Baseline) | After (Final) | Delta | Notes |
| --- | ---: | ---: | ---: | --- |
| `src/pack_file.py` | `5,648` L | `2,691` L | `-2,957` L | Figure checks extracted cleanly into one-way `src/pack_figures/` |
| `src/pack_figures/*.py` (6 modules) | `0` L | `3,173` L | `+3,173` L | Single registry `__init__.py` (62L), `common` (775L), `counting` (590L), `measure` (315L), `geometry` (851L), `data` (572L); 0 wildcards, 0 imports of `pack_file` |
| `src/shared.py` | `48` L | `63` L | `+15` L | Shared `PackError`, `PACK_RULES`, `HEX_COLOR`, `PLACE`, `ANSWER_PLACE` |
| `src/pack_rules.json` | `0` L | `40` L | `+40` L | Single editable source for 16 shared finite vocabularies + engine figure bounds |
| `src/lesson_plan.py` + `src/build_page.py` | `1,516` L | `1,517` L | `+1` L | Eliminated all 14 private `pack_file._*` cross-module calls via narrow public API |
| *Python authoring total* | `7,212` L | `7,484` L | `+272` L | Net cost of explicit imports across 6 modules + `pack_rules.json` + narrow public API |
| `rust/crates/math-engine-schema/src/{types,verify,lib}.rs` | `2,999` L | `3,506` L | `+507` L | `-2` `types.rs`; `+447` `verify.rs` (shared `pack_rules.json` loader + direct-JSON figure bounds + `response`/`show_as` + multipart `solution` checks); `+62` `lib.rs` (13-enum bidirectional parity test) |
| `src/check_answers.mjs` + `web/{core,pages,themes}.js` | `11,417` L | `11,346` L | `-71` L | `core.js` `-97` L (`-112` dead pre-cutover JS checker code, `+15` `PACK_RULES`); `pages.js` `+10` L (removed duplicate `[4,6,9]`, duplicate fs loader, 4 layout maps); `themes.js` `+15` L; `check_answers.mjs` `+1` L |
| `web/test/*.mjs` (incl. `helpers.mjs` 43L) | — | — | `-150` L | Deduplicated 32 test files onto shared `web/test/helpers.mjs`; **0 assertions deleted** (`1,097/1,097`) |
| `tests/test_consolidation_contracts.py` | `0` L | `1,013` L | `+1,013` L | 13 independent regression/probe/mutation/standalone-plugin tests |
| `web/wasm/math_engine.wasm` (generated) | `3,707,225` B | `3,739,775` B | `+32,550` B | `+0.88%` for embedded `pack_rules.json` + real figure/`response`/multipart validation; incremental rebuild `0.11s` |
| `web/wasm/math_grader.wasm` (generated) | `1,708,394` B | `1,708,394` B | `+0` B | Unchanged |
| `plugins/teacher-kit/scripts` (installed) | `37` files (`7,941,808` B) | `50` files (`7,989,630` B) | `+13` files (`+47,822` B) | `+0.60%` (`80` total synced entries across `plugins/teacher-kit/`; full plugin `95` files / `11,957,471` B) |

### Per-Phase Owners, Removed Duplicates & Added Complexity

- **Phase 1 (Layout `answers_per_page` pilot) — DONE & REVIEWED:**
  - **Owner:** [src/pack_rules.json](file:///Users/nmilian/Projects/teacher-kit/src/pack_rules.json) (`layout.answers_per_page = [4, 6, 9]`), read by Python (`pack_file.py`), Rust (`verify.rs` via `include_str!` + `OnceLock`), and JS (`check_answers.mjs` -> `web/pages.js`).
  - **Removed:** 4 independent `[4, 6, 9]` checks (`pack_file.py`, `verify.rs`, 2 in `pages.js`).
  - **Pilot review:** `+61` net lines (`~53` one-time loader overhead) amortized cleanly across Phases 2 & 3 with zero runtime dependencies, zero `build.rs`, zero codegen, and standalone plugin portability.
- **Phase 2 (Separate figure validation & share engine figure constraints) — DONE:**
  - **Owners:** Render/authoring figure checks live in one-way [src/pack_figures/](file:///Users/nmilian/Projects/teacher-kit/src/pack_figures/__init__.py); engine-needed bounds (`dice`, `domino`, `beads`, `cube_train`, 8 `whole_bounds`) live in [src/pack_rules.json](file:///Users/nmilian/Projects/teacher-kit/src/pack_rules.json) and are enforced in both Python and Rust `validate_pack_schema`.
  - **Removed:** Direct-JSON engine blind spots on bounded counting figures (same-sum `[0, 7]` and seven ones dice, invalid domino/beads/cube_train/whole_bounds now fail with field-specific `schema_errors` in CLI `validate` and WASM `checkPackJson` across cover, example, problem, key_figure, choices, parts, versions, and nested `pick`/`match`/`pattern`/`scene`); all **14** private `pack_file._*` calls in `lesson_plan.py` (11) and `build_page.py` (3). Preserved `_figure_template` provenance, consumed-given checks, authored metadata rejection, and HTML stripping.
  - **Added complexity:** One-way `pack_figures/` package + 6 lines of directory copy support in `tools/sync_skills.py`.
- **Phase 3 (Consolidate remaining pack & plan rules) — DONE:**
  - **Owners:** All 16 shared finite vocabularies live once in [src/pack_rules.json](file:///Users/nmilian/Projects/teacher-kit/src/pack_rules.json); direct-JSON mathematical/schema checks (`response` vs `show_as`/`within`/`figures`/`denominator`/`isolated.variable`, multipart `solution` placeholders, `quartiles`, `plan_layouts`, bidirectional 13-enum parity) live in `math-engine-schema`.
  - **Removed:** 14 duplicated lists/maps across Python, Rust `types.rs`/`verify.rs`, and JS `web/{core,themes,pages}.js` (including `pages.js`'s duplicate filesystem loader); closed direct-JSON blind spots on `response`/`show_as` and multipart `solution` placeholders. Documented preserved intentional boundaries (`challenge` `cross_check`, optional `hints` in minimal direct JSON, duplicate IDs in both layers).
- **Phase 4 (Reduce remaining JS & test duplication) — DONE:**
  - **Owner:** Build-time JS rendering/drawing/prose checks stay in `web/core.js` (never embedded in browser pages); shared Node test setup lives in [web/test/helpers.mjs](file:///Users/nmilian/Projects/teacher-kit/web/test/helpers.mjs).
  - **Removed:** 112 lines of 100%-unreachable pre-cutover JS checker code from `web/core.js` (`F/Surd/Exact.prototype.le`, `vertexOf`/`Vertex`/`Poly.prototype.vertexForm`, `Standard`/`Poly.prototype.standard`, `floorOfReal`, `everyAngle`/`TURN`/`asin.all`/`acos.all`/`atan.all`, `Repeating`/`STARTS_MOST`/`repeatingOf`, unused `fromLocal` export); `-150` net lines across 32 `web/test/` files with **0 deleted assertions**.
  - **Concrete retention evidence:** `drawnChecks`/`withDrawn` and `Equation`/`Expr` (`keyTies`) verify drawn SVG key figures; `Fn` (`fnOut`/`fnOfNode` -> `fnLnWhole` -> `Poly.prototype.factored`) is live in `typedEval` for `/\\(?:ln|log_)/` prose equations tested by `web/test/answers.test.mjs`. Moving prose equation evaluation to Rust would add a new cross-language prose-AST bridge with higher complexity than keeping it build-time only.
- **One-Screen Guide & Python Cost Reassessment — DONE:**
  - Added `## One-screen guide: flow, rule owners, and one traced example` to [docs/architecture-tiers.md](file:///Users/nmilian/Projects/teacher-kit/docs/architecture-tiers.md) and added `src/pack_rules.json` to the proof fingerprint documentation.
  - **Python authoring CLI reassessment:** Keeping Python for v2 TOML, citations, local assets, privacy, and 70 render-oriented figure validators while sharing a 40-line `src/pack_rules.json` with Rust and JS removed real drift without forcing Node/WASM on ordinary structural checks or porting 3,173 lines of render/localization figure diagnostics into Rust. A Rust-only authoring CLI would increase complexity and install footprint and is not warranted now.

### Final Verification Results (All Freshly Executed on Final Checkout)

- **WASM build & skill sync:** `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py` (`0.11s` cached release, exit 0) + `uv run python tools/sync_skills.py && uv run python tools/sync_skills.py --check` (`80 files in place, 0 changed, 0 removed`, exit 0).
- **Schema & sample source-vs-bundled-vs-baseline parity:**
  - `pack_file.py --schema` (`608197da8c2f`) and `lesson_plan.py --schema` (`66781a31ab72`): **source == bundled == baseline** byte-for-byte.
  - All **17 sample packs + 2 lesson plans + standards map**: **source == bundled == baseline** byte-for-byte, zero WASM/`kit-core`/`kit-grader` in ordinary Tier-1 pages.
  - **14/17 `--students --on-screen`** variants: **source == bundled** byte-for-byte, carry only `kit-grader-wasm` + `kit-grader` + `answerTyped` (zero `kit-core`/`math_engine.wasm`); 3 young/book sheets (`counting-to-five`, `princess-drawing-book`, `shapes-sort-and-make`) properly refused identically.
- **Focused suites in both answer-box modes:** `tests/{test_consolidation_contracts,test_tiers,test_engine_cli,test_verification_matrix}.py`: `KIT_ANSWER_BOX=0` **51 passed, 2 skipped** (`93.99s`); `KIT_ANSWER_BOX=1` **53 passed, 0 skipped** (`93.10s`).
- **Full Lean proof rerun (actual rerun, NOT reused):** Because Phases 1–4 updated fingerprinted runtime/schema files (`verify.py`, `verify.rs`, `src/pack_rules.json`, `web/core.js`, `web/wasm/math_engine.wasm`), `CARGO_INCREMENTAL=0 uv run python tools/standard_audit/rust_proof/reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json --if-stale` ran to completion in **36m20s (exit 0)** — freshly verifying all Lean proofs from `[propext, Classical.choice, Quot.sound]`, all 152 comparator claims, and **48/48** Rust mutation controls, writing a genuinely fresh [dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json).
- **Gate 1 — Default (`CARGO_INCREMENTAL=0 uv run python tools/check.py`, `KIT_ANSWER_BOX=0`, 6m56s): PASS (exit 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **695 passed, 0 failed**, Python non-browser **2,881 passed, 6 skipped, 0 failed**, Node **1,097 passed, 0 failed, 0 skipped**.
- **Gate 2 — Release (`CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box`, `KIT_ANSWER_BOX=1`, 12m20s): PASS (exit 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **695 passed, 0 failed**, Python non-browser **2,887 passed, 0 skipped, 0 failed**, Node **1,097 passed, 0 failed, 0 skipped**, Browser smoke **32 passed, 0 skipped** (`70.77s`), Browser sweep **578 passed, 0 skipped** (`394.53s`), `reproduce_macos.py --if-stale` confirmed freshly proved record, `standards.py --export` regenerated `dist/standard-audit/{capabilities.html,capabilities.csv,standards.json}`.
- **`git diff --check`:** PASS (empty / exit 0).

### Unresolved Risks / Residual Notes

- **Specialized geometry/render-only figure checks remain Python-only:** Direct JSON engine clients now enforce bounded counting figures (`dice`, `domino`, `beads`, `cube_train`, and 8 `whole_bounds` families across all contexts and nesting), `response`/`show_as`, and multipart `solution` placeholders, while specialized geometry/layout/localization rules (`plane`, `line`, `solid`, `alt`, etc.) intentionally remain in `src/pack_figures/` until any engine consumer needs them.
- **Stale proof ordering in non-release `tools/check.py`:** `tests/test_codex_blockers.py` passes `dist/standard-audit/rust-proof.json` directly to `standards.checked_index(PROOF, ...)`, so any future edit to fingerprinted runtime files (`verify.rs`, `src/pack_rules.json`, `web/core.js`, `math_engine.wasm`) will make those 5 tests fail in default `tools/check.py` until `reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json --if-stale` refreshes the proof record. Left untouched to avoid weakening any test.
- **Prior Codex-review items preserved untouched:** `human_reviewed=0` (pending real human sign-off), `tests/fixtures/frameworks/ca/7.SP.2.toml` quarantined/untouched, and `us-tx.teks-math-2025 §111.31(d)(12)(E)` `checked_unproved` remain unchanged from the prior checkpoint.
- **Independent Codex review:** **PENDING**.

---

## Codex 3-Blocker Follow-Up — DONE (Pending Independent Codex Review)

- **Status:** ALL THREE BLOCKERS IMPLEMENTED AND ALL FINAL SEQUENTIAL GATES PASSED. Ready for independent Codex review.
- **Git & Environment State:**
  - Branch `rust-checks-skill`, `HEAD` untouched at `1568e6cd2580e564831d88e37a6a0548919f5434`, zero staged changes (`git diff --cached --stat` empty), `git diff --check` clean (exit 0), both `.claude/worktrees/*` preserved, `tests/fixtures/frameworks/ca/7.SP.2.toml` untouched (`Dec 19 23:44`), disk free `9.4 GiB`.
  - Proof freshness: `dist/standard-audit/rust-proof.json` untouched (`Dec 20 00:52`), verified fresh live by `reproduce_macos.py --if-stale` (`Proof record dist/standard-audit/rust-proof.json is up to date; skipping rerun.`; zero Rust/WASM/proved `school/` edits; zero manual restamping).
- **Before vs. After Evidence & Credit Changes (All 5 Frameworks, Live Counts):**

| Framework | Metric | Before (Prior Generalization End) | After (3-Blocker Follow-Up) | Credit / Contract Change |
| --- | --- | --- | --- | --- |
| **`us-fl.best-math-2025`** | `executed / graded (box=1) / graded (box=0)` | `278 / 278 / 0` | `278 / 273 / 0` | **-5 unearned `graded` credit** on the 5 generated lessons (`MA.7.AR.2.1`–`MA.8.AR.2.3`) that have no recorded positive/negative student-response checks. |
| **`us-fl.best-math-2025`** | `form_verified / form_diagnostics` | `202 / 112 (96 packs)` *(exempt via `strict_forms = not is_fl`)* | `298 / 0` *(zero exemption)* | Removed `strict_forms = not is_fl`; audited & fixed all 112 diagnostics (40 validator blind spots + 72 pack errors across 65 packs incl. 12 genuine rewrites). |
| **`us-fl.best-math-2025`** | 5 lessons `exercised_proofs` | Copied all static `links` (incl. unexecuted negative claims) | Live executed checks only (`16/15/16/16/5` vs static `17/16/17/17/6`) | Excluded static-only negative claims (`linear rejection`, `grammar miss`, `arithmetic refusal`, `power rejection`) from `exercised_proofs`; real lesson-aware `validate_problem_form`. |
| **`us-fl.best-math-2025`** | `automated_reviewed / pending_human_review / human_reviewed` | `— / — / 0` | `0 / 298 / 0` | Legacy packs explicitly pending human review (`rubric_defined=203` kept distinct from review). |
| **`us-fl.best-math-2025`** | Matrix `alignmentSummary` (`2,110` cases) | *(untracked)* | `aligned=0, structured=0, human_reviewed=0, rubric=103, unverified=2007, failed=0` | Legacy free-text rows honestly marked `unverified` (0 automatic alignment credit). |
| **`us-fl.early-learning-math-2017`** | All evidence & matrix counts | `citable=23`, all evidence `0` | `citable=23`, all evidence `0`, matrix `0` | Unchanged (zero unearned credit). |
| **`us-ca.ccssm-2013`** | `automated_reviewed / pending_human_review / human_reviewed` | `— / — / 7` *(false from 28 generated records)* | `7 / 7 / 0` | **-7 unearned `human_reviewed` credit** (28 generated records migrated to `reviewer_kind="automated"`, `decision="pending_human"` with `requirement_hash`). `executed=6, graded=6/0, proof_linked=6, rubric_only=1, quarantined=1 (7.SP.2), form_verified=7`. |
| **`us-ca.ccssm-2013`** | Matrix `alignmentSummary` (`22` cases) | `survive.py`: **3/3 false passes** | `aligned=22, structured=22, unverified=0, failed=0`; `survive.py`: **3/3 FAILED** | 14th `semantics` column + AST-only operand/action/prompt binding + `alignment`/`aligned` exports. |
| **`us-ma.frameworks-math-2017`** | `automated_reviewed / pending_human_review / human_reviewed` | `— / — / 4` *(false from 15 generated records)* | `4 / 4 / 0` | **-4 unearned `human_reviewed` credit** (15 generated records migrated to `automated`/`pending_human`). `executed=2, graded=2/0, proof_linked=2, rubric_only=2, form_verified=4`. |
| **`us-ma.frameworks-math-2017`** | Matrix `alignmentSummary` (`13` cases) | *(untracked)* | `aligned=12, structured=12, rubric=1, unverified=0, failed=0` | All 12 DSL rows verified via shared structured `semantics`; 1 rubric row separate. |
| **`us-tx.teks-math-2025`** | `automated_reviewed / pending_human_review / human_reviewed` | `— / — / 12` *(false from 47 generated records)* | `12 / 12 / 0` | **-12 unearned `human_reviewed` credit** (47 generated records migrated to `automated`/`pending_human`). `executed=9, graded=9/0, proof_linked=8, checked_unproved=1, rubric_only=3, form_verified=12`. |
| **`us-tx.teks-math-2025`** | Matrix `alignmentSummary` (`19` cases) | *(untracked)* | `aligned=16, structured=16, rubric=3, unverified=0, failed=0` | All 16 DSL rows verified via shared structured `semantics`; 3 rubric rows separate. |

- **Key Changes by Blocker:**
  - **Blocker 1 (Stop false matrix passes):** Added [tools/standard_audit/semantics.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/semantics.py) (actor/number/code-agnostic multi-language `en`/`es`/`fr` renderer, strict schema/duplicate-key parser, AST-only `verify_dsl_and_operands` supporting canonical helpers and mathematically equivalent ASTs with zero parallel math engine, zero fixture IDs, zero prompt keyword patches); added 14th `semantics` column across all 50 DSL rows in `tests/verification/{ca,ma,tx}/k8.tsv`; wired operand grounding (`validate_operands_match_prompt`), 84-capability derivation (`derive_task_capabilities`), positive action evidence, and honest `alignment`/`aligned`/`alignmentSummary` through `validators.py`, `actions.py`, `verification_matrix.py`, `verification_matrix.html`, and CSV/JSON exports.
  - **Blocker 2 (Remove false human sign-off):** Upgraded [tools/standard_audit/contract.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/contract.py) to `ATTESTATION_SCHEMA_VERSION=2` with dual `content_hash` + `requirement_hash` binding (invalidating edits to either the task OR catalog/review/route), explicit `reviewer_kind` (`automated` | `human`) and `decision` (`automated_pass` | `pending_human` | `approved` | `rejected`), strict refusal of generated/bot/audit/AI/self human claims, and required `reviewed_at` + non-generated `provenance` for real human sign-off. Migrated all 90 `curriculum-alignment-audit-2026-12-20` entries (`28 CA + 15 MA + 47 TX`) to `reviewer_kind="automated"`, `decision="pending_human"` preserving full provenance. Exported distinct `evidence_kind`, `executed`, `graded`, `exercised_proofs`, `rubric_defined`, `automated_reviewed`, `human_reviewed`, `form_verified` in `benchmark-plan.csv` and `standards.json`.
  - **Blocker 3 (Remove FL `strict_forms` exemption, repair 112 FL diagnostics, fix 5 lessons & real `graded`):** Deleted `strict_forms = not is_fl` in [tools/standard_audit/examples.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/examples.py); fixed 40 validator blind spots in `dsl_ast.py`/`validators.py` (LaTeX fractions/exponents, `Ratio.simplest()`, `solve_linear`, `unit_rate`, algebraic unknown equations, smaller-to-larger unit scaling, narrow concrete error inflections) and 72 genuine pack errors across 65 FL packs (12 genuine `compare`/`missing`/`backwards` rewrites + 2 authoring bug fixes with matching updates to `tests/fixtures/k8/responses.tsv`: `MA.K.NSO.1.1`, `MA.2.GR.2.2`, `MA.2.NSO.1.4`, `MA.3.NSO.1.4`, `MA.3.NSO.2.2`, `MA.3.GR.2.1`, `MA.4.NSO.1.4`, `MA.5.NSO.1.5`, `MA.6.NSO.3.3`, `MA.6.GR.1.2`, `MA.6.DP.1.5`, `MA.8.GR.1.4`, `MA.5.NSO.1.1`, `MA.3.M.2.1`; 7 non-direct form corrections; 46 packs verified `>= 3` distinct forms with cleaned bogus wording). Replaced unconditional lesson `form_verified=True` and static-copy `exercised_proofs` with lesson-aware `validate_problem_form` and `actions.lesson_exercised_proofs`. Added `_task_is_graded(said, box)` requiring recorded positive (`answer`+`also`) AND non-empty negative (`traps`/`avoid`, plus wrong-form exclusion when requested) response checks for every credited task; `status_summary` counts `graded = sum(bool(r.get("graded")) for r in rows)`.
  - **New Fail-First Regression Suite:** Added [tests/test_codex_blockers.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_codex_blockers.py) (12 tests — observed `12 failed` in both modes before fixes, now `12 passed` in both modes) covering independent + combined `survive.py` cases, stripped semantics/free text, held-out Spanish/French translations + equivalent ASTs + exports, live `human_reviewed == 0` + 90 preserved automated records, refused automated/generated human claims, dual task+requirement invalidation on catalog OR review edits, zero `strict_forms` exemption + FL fake `compare`/`mistake` controls, 5 lessons real form validation & exercised-vs-static proofs, and real `graded` derivation with missing/failing negative checks in both modes.
- **Verification Commands & Results (Freshly Executed vs. Reused Evidence):**
  - *Freshly executed after final edits:*
    - `uv run python tools/sync_skills.py && uv run python tools/sync_skills.py --check`: **PASS** (`73 files in place, 0 of them changed, 0 removed`).
    - Focused 9-suite regression (`KIT_ANSWER_BOX=1` / `KIT_ANSWER_BOX=0`, `task-2761`): **112 passed, 0 skipped, 0 failed** (`box=1`) / **107 passed, 5 skipped, 0 failed** (`box=0`).
    - `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-2812`, `KIT_ANSWER_BOX=0`, 4m26s): **PASS (EXIT 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **694 passed, 0 failed**, Python **2,868 passed, 6 skipped, 0 failed**, Node **1,097 passed, 0 failed, 0 skipped**.
    - `CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box` (`task-2817`, `KIT_ANSWER_BOX=1`, 12m45s): **PASS (EXIT 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **694 passed, 0 failed**, Python non-browser **2,874 passed, 0 skipped, 0 failed**, Node **1,097 passed, 0 failed**, Browser smoke **32 passed, 0 skipped** (73.7s), Browser sweep incl. updated `responses.tsv` & rewritten FL packs **578 passed, 0 skipped** (6m22s), `reproduce_macos.py --if-stale` verified fresh record, `standards.py --export dist/standard-audit --rust-report dist/standard-audit/rust-proof.json` regenerated `dist/standard-audit/{capabilities.html,capabilities.csv,standards.json}` (`graded=273, human_reviewed=0, form_verified=298`).
    - `git diff --check`: **PASS** (empty / exit 0).
    - `PYTHONPATH=tests:src:tools:tools/standard_audit KIT_ANSWER_BOX=1` and `0` `uv run python -B /tmp/gemreview.N7HDKw/survive.py`: **3/3 mutated rows FAILED** (`prompt_semantics_mismatch` on `7.G.4` & `8.SP.4`, `matrix_code_action_mismatch` + `matrix_review_action_mismatch` on `6.SP.5.c`), 0 false positives on unmutated rows; `/tmp/gemreview.N7HDKw/run.py`: **5/5 mutated rows FAILED**.
    - `uv run python -B dist/claude-followup-2026-12-19/probe.py --shadow`: **PASS** (`Failing groups [] probe errors []`).
    - `uv run python -B dist/claude-followup-2026-12-19/evidence.py --both --browser` (`task-2825`, 24s): **PASS** (`0` recount discrepancies, `0` link mismatches, `0` incorrect map views, `0` browser mismatches across all 5 frameworks).
  - *Reused verified evidence (zero Rust/WASM/proved `school/` sources changed since execution):*
    - Lean proof record [dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) (`152/152` claims accepted across 6 comparator checkers, `48/48` mutation controls rejected; freshness verified live by `--if-stale`).
    - Targeted Rust grader mutation controls (`tools/grader_mutations.py`: `7/7 KILLED`) and 15,139-case pre-migration golden parity (`0 diffs`).
- **Remaining Gaps & Open Items (Honestly Recorded):**
  - `human_reviewed == 0` across all 5 installed frameworks until actual human reviewers sign off (`pending_human_review`: FL `298`, CA `7`, MA `4`, TX `12`; CA/MA/TX carry `90` machine-audit records preserved as `automated`/`pending_human`).
  - Legacy Florida matrix rows (`2,007` free-text rows in `tests/verification/{k5,g68-*,hs-*}.tsv`) remain explicitly `alignment="unverified"` (`aligned=0`) until given structured `semantics` or verified human attestations; `103` rows are `rubric`.
  - The 5 Florida generated lessons (`MA.7.AR.2.1`–`MA.8.AR.2.3`) remain `graded=False` (no recorded positive/negative student-response checks) and their unexecuted negative Lean claims (`linear rejection`, `grammar miss`, `arithmetic refusal`, `power rejection`) stay in `static_proofs` only.
  - `tests/fixtures/frameworks/ca/7.SP.2.toml` remains quarantined (`0` credit) and untouched on disk; `us-tx.teks-math-2025 §111.31(d)(12)(E)` remains `checked_unproved` (`proof_linked=False`).
  - **Independent Codex review:** **PENDING**.

---

## Full Generalization Plan (`docs/plans/generalization-implementation-plan.md`) — DONE (Pending Independent Codex Review)

- **Status:** ALL 5 PHASES AND FINAL VERIFICATION GATES COMPLETE AND PASSED. Ready for independent Codex review.
- **Git & Environment State:**
  - Branch `rust-checks-skill`, `HEAD` untouched at `1568e6cd2580e564831d88e37a6a0548919f5434` (zero staged changes; no commits/pushes/publication; both `.claude/worktrees/*` preserved; `git diff --check` clean; disk free `9.1 GiB`; `tests/fixtures/frameworks/ca/7.SP.2.toml` untouched at `Dec 19 23:44`).
  - Proof freshness: `dist/standard-audit/rust-proof.json` untouched (`Dec 20 00:52`), `verify.is_record_fresh() == True`, confirmed by `reproduce_macos.py --if-stale` (zero manual restamping).
- **Phase Status Summary:**
  - **Phase 1 (Reproduce & close evidence bypasses):** `done` — 11 initial Codex bypasses reproduced failing first (11/11 failed) and now caught by production validators & strict loaders; expanded to 18 tests in [tests/test_evidence_bypasses.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_evidence_bypasses.py) (`0` surviving mutations).
  - **Phase 2 (Structured task contract):** `done` — [tools/standard_audit/contract.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/contract.py) cleanly separates Layer 1 catalog requirements (`evidence_kind`, `action_specs`, `disallow_actions`), Layer 2 authored tasks (`AuthoredTask`, mode-invariant `semantic_hash()`), and Layer 3 bound reviewer attestations (`<fw>.attestations.json`), refusing list `examples`, empty demonstrated claims, unverified `extra`, unknown fields, duplicate JSON keys, and stale reviews.
  - **Phase 3 (Reusable production validators):** `done` — [dsl_ast.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/dsl_ast.py) (4,608/4,608 repo DSL expressions parsed, 0 errors, 0 dead bindings), [actions.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/actions.py) (exact `CLAIMS` checker->theorem mapping, `static_proofs` vs `exercised_proofs`, language-neutral unit dimensionality), and [validators.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/validators.py) (shared across packs, matrix, and audit exports: dead/disguised computations, hidden PRNG draws, sequence derivation, scatterplot construction + quadratic/cubic/V-shape/Spearman/dCor/degenerate/ambiguous bivariate classification, all 9 problem forms, units checked against BOTH `expected_spec` and `derived_actions`, stats conventions, two-way consistency, N/A checks, FL lesson extra validation). Wired through [capabilities.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/capabilities.py), [examples.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/examples.py), [standards.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/standards.py), [verification_matrix.py](file:///Users/nmilian/Projects/teacher-kit/tools/verification_matrix.py), [example_report.mjs](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/example_report.mjs), and [verify_cases.mjs](file:///Users/nmilian/Projects/teacher-kit/tools/verify_cases.mjs).
  - **Phase 4 (Data-driven discovery & onboarding):** `done` — [discovery.py](file:///Users/nmilian/Projects/teacher-kit/tools/standard_audit/discovery.py) + data manifests (`tools/standard_audit/frameworks/*.manifest.json`), removed hardcoded `EVIDENCE`/`TOPICS`/`FRAMEWORK_SLUGS`, added shared `lookup.band_label` + NFC/casefold collision guards in [src/lookup.py](file:///Users/nmilian/Projects/teacher-kit/src/lookup.py) and `standards_dir` in [src/build_map.py](file:///Users/nmilian/Projects/teacher-kit/src/build_map.py). Proven data-only onboarding (`us-zz.synth-math-2026` + `us-zz.synth-math-2027`, collision-safe `A:B`/`A/B`/`A_B`/`β`/`É/α`, path/symlink escapes, casefold/NFC collisions, `Pre-Calculus`/missing grades/`Cálculo I`, licensing, fresh/reused exports, fingerprint isolation, zero monkeypatching) in [tests/test_synthetic_framework_onboarding.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_synthetic_framework_onboarding.py) (8 tests).
  - **Phase 5 (Migration, generalized tests & docs):** `done` — Migrated CA/MA/TX `review.json` (quarantining `ca/7.SP.2` as `evidence_kind="quarantined"` with 0 credit while leaving `ca/7.SP.2.toml` untouched), bound mode-invariant `attestations.json` for CA (7 stds/28 tasks), MA (4 stds/15 tasks), TX (12 stds/47 tasks), fixed genuine odd-length quartile convention gap in [tests/verification/g68-tier3.tsv](file:///Users/nmilian/Projects/teacher-kit/tests/verification/g68-tier3.tsv#L12), generalized [tests/test_standards_alignment.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_standards_alignment.py) (10 tests: Spanish, renamed actors, paraphrases, held-out sequences, all 9 forms, zero hardcoded student names/state validators), updated [tests/test_verification_matrix.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_verification_matrix.py) & [tests/test_framework_evidence.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_framework_evidence.py), and reconciled [docs/k8-state-standards-engine-gaps.md](file:///Users/nmilian/Projects/teacher-kit/docs/k8-state-standards-engine-gaps.md) from live outputs.
- **Final Live Evidence Counts (`checked_index` with `dist/standard-audit/rust-proof.json`, `KIT_ANSWER_BOX=1`; `graded=0` for all frameworks when `KIT_ANSWER_BOX=0`):**
  - `us-fl.best-math-2025` (`2025`, `text_on_pages=true`): `citable=1126, entries=635, routed=635, supported=635, planned=337, quarantined=0, reviewed=635, demonstrated=298 (5 lessons + 273 proof_linked packs + 20 rubric_only packs), partial=183, executed=278, graded=278, proof_linked=278, checked_unproved=0, rubric_only=20, rubric_defined=203, human_reviewed=0, stale_reviews=0, form_verified=202` (96 legacy K–8 packs carry 112 recorded `form_diagnostics`); matrix `2,110` cases, `1,075` N/A, `0` fails/`0` mismatches.
  - `us-fl.early-learning-math-2017` (`2017`, `text_on_pages=true`): `citable=23`, `0` across all evidence/matrix counts.
  - `us-ca.ccssm-2013` (`2013`, `text_on_pages=false`): `citable=507, routed=17, supported=14, planned=0, quarantined=1 (7.SP.2), reviewed=7, demonstrated=7, partial=6, executed=6, graded=6, proof_linked=6, checked_unproved=0, rubric_only=1, rubric_defined=7, human_reviewed=7, stale_reviews=0, form_verified=7`; matrix `22` cases, `2` N/A, `0` fails/`0` mismatches.
  - `us-ma.frameworks-math-2017` (`2017`, `text_on_pages=false`): `citable=823, routed=17, supported=13, planned=0, quarantined=0, reviewed=4, demonstrated=4, partial=2, executed=2, graded=2, proof_linked=2, checked_unproved=0, rubric_only=2, rubric_defined=4, human_reviewed=4, stale_reviews=0, form_verified=4`; matrix `13` cases, `2` N/A, `0` fails/`0` mismatches.
  - `us-tx.teks-math-2025` (`2025`, `text_on_pages=true`): `citable=1096, routed=21, supported=16, planned=0, quarantined=0, reviewed=12, demonstrated=12, partial=9, executed=9, graded=9, proof_linked=8, checked_unproved=1 (§111.31(d)(12)(E)), rubric_only=3 (§111.31(d)(4)(A), §111.28(b)(12)(E), §111.26(b)(1)(A)), rubric_defined=11, human_reviewed=12, stale_reviews=0, form_verified=12`; matrix `19` cases, `2` N/A, `0` fails/`0` mismatches.
- **Phase 1 Adversarial Mutations -> Catching Assertions (`0` surviving):**
  - Unrelated valid proof via `extra` on CA `7.G.4` -> `test_bypass_1a_unrelated_extra_proof_on_ca_7_g_4_is_refused` (production `contract.load_framework_review` refuses unverified `extra` + `examples.check` refuses unexercised theorem claims).
  - Swapped circumference/area exercise IDs on CA `7.G.4` -> `test_bypass_1b_swapped_circumference_and_area_exercises_on_ca_7_g_4_is_refused` (production `examples.check` + `validators.validate_task_against_action_spec` catches `action_mismatch`/`unit_dimension_mismatch`).
  - Static dependency vs exercised proof confusion -> `test_bypass_1c_static_dependencies_separated_from_exercised_proofs_and_fl_lessons_retained` (`actions.claims_for_exercised_checkers` separates `static_proofs` from `exercised_proofs`; FL lessons validated via `validators.validate_florida_lesson_extra`).
  - Non-FL `examples` as list with nonexistent ID -> `test_bypass_2a_non_florida_list_examples_with_nonexistent_id_is_refused` (`contract.load_framework_review` rejects non-dict `examples` & broken references).
  - Empty `partial` review earning credit -> `test_bypass_2b_empty_partial_review_is_refused_while_planning_gets_zero_credit` (`contract.load_framework_review` refuses empty demonstrated claims while allowing `evidence_kind="planned"` with 0 credit).
  - Swapped CA `6.SP.5.c`/`7.G.4` matrix codes -> `test_bypass_3a_swapped_ca_mean_and_circumference_matrix_codes_caught` (`verification_matrix.case_failures` / `validators.validate_matrix_case` catches `matrix_code_action_mismatch`).
  - Valid-arithmetic fake `mistake` prompt ("A student recorded 15, 8, 17, 10, 6, 12. Find the median.") -> `test_bypass_3b_fake_mistake_prompt_caught_with_valid_arithmetic` (`validators.validate_problem_form` catches `mistake_missing_error_work`).
  - Valid-arithmetic fake `compare` equation ("Compare your answer with your notes.") -> `test_bypass_3c_fake_compare_equation_caught_with_valid_arithmetic` (`validators.validate_problem_form` catches `compare_missing_two_operands_or_relation`).
  - Combined 3a+3b+3c simultaneously -> `test_bypass_3d_combined_matrix_mutations_all_caught_simultaneously` (all 3 intended diagnostics raised together without exceptions masking each other).
  - TX reading-table prompt for scatterplot construction -> `test_bypass_4a_tx_reading_question_cannot_pass_as_scatterplot_construction` (`validators.validate_construction` catches `construction_reading_not_constructing`).
  - TX parabola `(x, (x-4)^2)` for `x=1..7` (`r=0`) as no-association -> `test_bypass_4b_tx_parabola_with_zero_correlation_refused_as_no_association` (`validators.classify_bivariate_points` classifies `"nonlinear_quadratic"` -> `validate_bivariate_association` refuses `no_association`).
  - Additional controls all caught (`0` surviving): dead/disguised computations (`0 * call`, dropped list element), FL lesson bogus extra proof, degenerate/V-shape/ambiguous bivariate sets, unchanged metadata+changed prompt & unchanged prompt+changed check (`stale_review`), rubric-without-attestation (`rubric_defined` != `human_reviewed`), unquarantining `ca/7.SP.2`, N/A on header/conflict/direct-automated, and isolated pack/matrix mutations in `test_standards_alignment.py` + `test_synthetic_framework_onboarding.py`.
- **Verification Commands & Results (Freshly Executed vs. Reused Evidence):**
  - *Freshly executed:*
    - `uv run python tools/sync_skills.py && uv run python tools/sync_skills.py --check`: **PASS** (`73 files in place, 2 of them changed, 0 removed`).
    - `KIT_ANSWER_BOX=0` focused 8-suite (`task-2450`): **95 passed, 5 skipped, 0 failed** (5m03s).
    - `KIT_ANSWER_BOX=1` focused 8-suite (`task-2451`): **100 passed, 0 skipped, 0 failed** (5m31s).
    - Live schemas (`src/pack_file.py --schema`, `src/lesson_plan.py --schema`): **PASS** (`format_versions=[2]`, 5 frameworks).
    - 19 sample artifacts + map + `--students --on-screen` parity: **PASS** (`17/17` packs + `2/2` plans + `build_map` `1,588,056 B` byte-identical source==bundled & Tier-1 clean; `14/17` `--students --on-screen` byte-identical Tier-2 WASM-only, 3 young sheets properly refused).
    - `uv run python -B dist/claude-followup-2026-12-19/probe.py --shadow`: **PASS** (`Failing groups [] probe errors []`).
    - `uv run python -B dist/claude-followup-2026-12-19/evidence.py --both --browser` (`task-2496`): **PASS** (`0` recount discrepancies, `0` link mismatches, `0` browser mismatches).
    - `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-2517`, 4m27s, `KIT_ANSWER_BOX=0`): **PASS (EXIT 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **694 passed, 0 failed**, Python **2,856 passed, 6 skipped, 0 failed**, Node **1,097 passed, 0 failed, 0 skipped**.
    - `CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box` (`task-2523`, 12m47s, `KIT_ANSWER_BOX=1`): **PASS (EXIT 0)** — `sync_skills --check` PASS, `build_wasm --check` PASS, Rust `cargo test` **694 passed, 0 failed**, Python non-browser **2,862 passed, 0 skipped**, Node **1,097 passed, 0 failed**, Browser smoke **32 passed, 0 skipped** (73.3s), Browser sweep (incl. `responses.tsv`) **578 passed, 0 skipped** (6m24s), `reproduce_macos.py --if-stale` verified fresh record, `standards.py --export dist/standard-audit --rust-report dist/standard-audit/rust-proof.json` regenerated `dist/standard-audit/{capabilities.html,capabilities.csv,standards.json}`.
    - `git diff --check`: **PASS** (empty / exit 0).
  - *Reused verified evidence (zero Rust/WASM/proved `school/` sources changed since execution):*
    - Lean proof record [dist/standard-audit/rust-proof.json](file:///Users/nmilian/Projects/teacher-kit/dist/standard-audit/rust-proof.json) (`152/152` claims accepted across 6 comparator checkers, `48/48` Rust/Lean mutation controls rejected; freshness verified live via `verify.is_record_fresh` & `--if-stale`).
    - Targeted Rust grader mutation controls (`tools/grader_mutations.py`, `task-1380`: `7/7 KILLED, 0 SURVIVED`) and 15,139-case pre-migration golden parity (`0 diffs`).
- **Changed & Untracked Paths (Generalization Work, All Local & Unstaged):**
  - *New production modules & data:* `tools/standard_audit/{actions.py,contract.py,discovery.py,dsl_ast.py,validators.py}`, `tools/standard_audit/frameworks/us-{fl.best-math-2025,ca.ccssm-2013,ma.frameworks-math-2017,tx.teks-math-2025}.manifest.json`, `tools/standard_audit/frameworks/us-{ca.ccssm-2013,ma.frameworks-math-2017,tx.teks-math-2025}.attestations.json`.
  - *Updated production & data:* `src/{lookup.py,build_map.py}`, `plugins/teacher-kit/scripts/{lookup.py,build_map.py}`, `tools/standard_audit/{capabilities.py,example_report.mjs,examples.py,standards.py}`, `tools/standard_audit/frameworks/us-{ca.ccssm-2013,ma.frameworks-math-2017,tx.teks-math-2025}.review.json`, `tools/{verification_matrix.py,verify_cases.mjs}`, `tests/verification/g68-tier3.tsv`, `docs/k8-state-standards-engine-gaps.md`, generated `dist/standard-audit/{capabilities.html,capabilities.csv,standards.json}`.
  - *New & updated tests:* `tests/{test_evidence_bypasses.py,test_synthetic_framework_onboarding.py,test_standards_alignment.py,test_framework_evidence.py,test_verification_matrix.py,test_standard_audit.py}`.
  - *(Prior dirty migration deliverables preserved intact: `rust/crates/math-engine-grader*`, `web/{grader.js,figures_dice.js,wasm/math_grader.wasm*}`, `tests/test_engine_cli.py`, `docs/{generalization-implementation-plan.md,handoff-claude.md,...}`.)*
- **Remaining Risks & Limitations:**
  - `tests/fixtures/frameworks/ca/7.SP.2.toml` remains deferred on disk (quarantined in `us-ca.ccssm-2013.review.json`, earning 0 credit); unquarantining requires replacing its hidden PRNG draw with visible sample data and explicit review.
  - Florida legacy K–8 packs have `human_reviewed=0` (no bound `.attestations.json` yet) and `96` packs carry `112` recorded `form_diagnostics` (mostly `direct` prompts that phrase comparisons or multi-part questions); these are now surfaced honestly rather than silently grandfathered or mass-relabeled.
  - `us-tx.teks-math-2025 §111.31(d)(12)(E)` (`nthTerm` sequence formula derivation) remains `checked_unproved` (`proof_linked=False`) because `nthTerm` is not yet backed by a Lean proof claim.
  - TwoWay Rust arithmetic (`TwoWay` table helpers) and broader unreviewed CA/MA/TX catalog entries remain out of scope per owner instructions.
  - Human pedagogical review remains essential for grade-appropriateness, rubric depth, and misconception authenticity even with bound semantic-hash attestations.
  - **Independent Codex review:** **PENDING**.

---

## Codex Follow-Up: Recommendations 1 & 4 (Standards Alignment & Problem-Form Accuracy) — DONE

- **Scope:** Implemented ONLY recommendations 1 (eliminate false standards and problem-form coverage across new frameworks) and 4 (independent regression tests for standards alignment and problem-form accuracy). Left the `7.SP.2` sampling worksheet (`tests/fixtures/frameworks/ca/7.SP.2.toml`), `TwoWay` Rust arithmetic, and general refactoring untouched per owner scope.
- **Git & Proof State:** `HEAD` unchanged at `1568e6c`, zero staged changes, both `.claude/worktrees/*` preserved, `git diff --check` clean. Zero fingerprinted Rust/WASM/core/grader inputs were modified: `verify.is_record_fresh(Path("dist/standard-audit/rust-proof.json"))` remains **`True`** (no release proof rerun needed).
- **Independent Codex review:** **PENDING**.

### Before vs. After Evidence Counts (`KIT_ANSWER_BOX=1`)

| Framework | Metric | Before | After | Delta / Honest Reason |
| --- | --- | --- | --- | --- |
| **`us-fl.best-math-2025`** | reviewed / executed / graded / proof_linked / rubric_only | `635 / 278 / 278 / 278 / 20` | `635 / 278 / 278 / 278 / 20` *(partial=183, teacher_reviewed=203, checked_unproved=0, supported=635)* | Exact Florida baseline preserved (`0` drift). |
| **`us-fl.early-learning-math-2017`** | routed / reviewed / executed / graded / proof_linked / rubric_only | `0 / 0 / 0 / 0 / 0 / 0` | `0 / 0 / 0 / 0 / 0 / 0` | Verified zero unearned credit. |
| **`us-ca.ccssm-2013`** (`text_on_pages=false`) | routed / supported / reviewed / executed / graded / proof_linked / checked_unproved / rubric_only | `17 / 15* / 8 / 7 / 7 / 7 / 0 / 1` | `17 / 14 / 8 / 7 / 7 / 7 / 0 / 1` *(partial=7, teacher_reviewed=8)* | Dropped `8.SP.1` from automated `plot.data association`; dropped HS `enumerate`/`cond_prob` from `7.SP.8.a`; fixed `6.SP.5.c`, `7.G.4`, `7.G.6`, `7.SP.8.a`, `8.G.9`, `8.SP.4` packs & forms. |
| **`us-ca.ccssm-2013`** matrix (`ca/k8.tsv`) | total cases (`direct / missing / compare / mistake / cases / na`) | `21` (`10 / 1 / 3 / 6 / 1 / 2`) | `22` (`12 / 1 / 2 / 7 / 0 / 2`) | Fixed false `mistake` (`#3`, `#10`, `#12`, `#15`, `#17`, `#20`), false `compare` (`#5`, `#6`, `#18`), false `missing` (`#14`), false `cases` (`#8`), and removed HS `cond_prob` (`#10`). `0 fails / 0 mismatches`. |
| **`us-ma.frameworks-math-2017`** (`text_on_pages=false`) | routed / supported / reviewed / executed / graded / proof_linked / checked_unproved / rubric_only | `17 / 15* / 4 / 2 / 2 / 2 / 0 / 2` | `17 / 13 / 4 / 2 / 2 / 2 / 0 / 2` *(partial=2, teacher_reviewed=4)* | Fixed non-leaf header `7.G.B.4` → leaf `7.G.B.4.d`; dropped `PK.CC.A.1` `count` and `8.SP.A.1` `plot.data association`; removed MAD from MA `6.SP.B.5.c` (added checked IQR); fixed `7.G.B.6` & `PK.CC.A.1` forms. |
| **`us-ma.frameworks-math-2017`** matrix (`ma/k8.tsv`) | total cases (`direct / compare / mistake / na`) | `12` (`8 [1 rev] / 2 / 2 / 2`) | `13` (`9 [1 rev] / 2 / 2 / 2`) | Replaced MAD (`#4`) with IQR; fixed header `7.G.B.4` → `7.G.B.4.d` (`#6`); fixed false `compare` (`#5`, `#11`) & false `mistake` (`#8`, `#10`). `0 fails / 0 mismatches`. |
| **`us-tx.teks-math-2025`** (`text_on_pages=true`) | routed / supported / reviewed / executed / graded / proof_linked / checked_unproved / rubric_only | `21 / 19* / 12 / 10 / 10 / 10 / 0 / 2` | `21 / 16 / 12 / 9 / 9 / 8 / 1 / 3` *(partial=9, teacher_reviewed=11)* | **Downgraded `§111.31(d)(4)(A)`** from `proof_linked` → `rubric_only` (`bound=[]`, route `- construct graph explain`); **downgraded `§111.31(d)(12)(E)`** from `proof_linked` → `checked_unproved` (`bound=[]`, genuine `nthTerm` formula derivation, route `- method explain`); dropped `§111.28(b)(5)(C)` `association` route; fixed `§111.26(b)(12)(C)`, `§111.26(b)(14)(C)`, `§111.27(b)(13)(E)`, `§111.28(b)(5)(D)`, `§111.28(b)(7)(B)`, `§111.28(b)(11)(B)`, `§111.31(d)(5)(C)`, `§111.31(d)(8)(A)`. |
| **`us-tx.teks-math-2025`** matrix (`tx/k8.tsv`) | total cases (`direct / compare / mistake / cases / pattern / na`) | `14` (`11 / 3 [1 rev] / 0 / 0 / 0 / 2`) | `19` (`12 [1 rev] / 3 [1 rev] / 1 / 1 [1 rev] / 2 / 2`) | Replaced `§111.31(d)(12)(E)` term-eval with genuine arithmetic + geometric `nthTerm` (`pattern` + `mistake`); replaced `§111.31(d)(4)(A)` `Data.r()` pass cell with teacher-`review` construction & linear/nonlinear/no-association classification; fixed false `compare` (`§111.27(b)(13)(E)`, `§111.28(b)(7)(A)`). `0 fails / 0 mismatches`. |

*\*Prior `supported` counts computed from pre-edit `routes.tsv` non-`-` targets before `supported` was added to `status_summary()`.*

### Corrected & Downgraded Claims by Code / Form

- **Downgraded standards claims (coverage reduced honestly):**
  - `us-tx.teks-math-2025 §111.31(d)(4)(A)`: downgraded `proof_linked` (`bound=["association"]`) → `rubric_only` (`bound=[]`, `examples={}`, route `- construct graph explain`); replaced pre-plotted slope/prediction/correlation pack with genuine open scatterplot construction from raw data table (`key_figure` plotted on teacher key) + plotted linear (`|r|>=0.85`), curved non-linear (monotone increasing slopes), and no-association (`|r|<=0.05`) scatterplots; replaced `tx/k8.tsv` `Data.r()` pass cell with `review` cells.
  - `us-tx.teks-math-2025 §111.31(d)(12)(E)`: downgraded `proof_linked` (`bound=["sequence"]`) → `checked_unproved` (`bound=[]`, `executed=True`, `graded=True`, `proof_linked=False`, `partial=True`, route `- method explain`); replaced `(a0, d)` / `(a0, r)` term-evaluation & sum pack with genuine arithmetic (`3n + 2`, accepting `5 + 3(n - 1)`, rejecting `5 + 3n`) and geometric (`3 * 2^(n - 1)`, accepting `3(2)^(n-1)` & `(3/2)*2^n`, rejecting `3 * 2^n`, `2 * 3^(n-1)`, `6^(n-1)`) nth-term formula derivation from given terms via `nthTerm`, plus `geom-mistake` and `seq-compare` rubric.
  - `us-ma.frameworks-math-2017 PK.CC.A.1`, `8.SP.A.1`; `us-ca.ccssm-2013 8.SP.1`; `us-tx.teks-math-2025 §111.28(b)(5)(C)`: removed unsupported automated capability targets (`count`, `plot.data association`, `association`) from `routes.tsv`.
  - `us-ma.frameworks-math-2017 7.G.B.4` → `7.G.B.4.d`: replaced non-leaf header code (`"Circles and measurement"`) with leaf circle-formula code in `routes.tsv` and `ma/k8.tsv`.
- **Action-fidelity fixes:** MA `6.SP.B.5.c` (removed MAD, added checked IQR/range); CA `7.SP.8.a` (removed HS `cond_prob` and `enumerate`, replaced with Grade 7 compound-event sample space); CA `7.G.4` (added informal wedge-rearrangement derivation rubric); CA `8.SP.4` (added two-way table construction rubric); TX `§111.26(b)(12)(C)` (added checked IQR + distribution shape); TX `§111.26(b)(14)(C)` (added transfer entry); TX `§111.27(b)(13)(E)` (compound interest earnings wording); TX `§111.28(b)(7)(B)` (added rectangular prism SA + cylinder lateral-vs-total contrast, marked `partial` for triangular prisms); TX `§111.31(d)(5)(C)` (added real-world ticket & bike-plan contexts + 3-case system rubric); TX `§111.31(d)(8)(A)` (added completing-the-square item, marked `partial` for teacher-reviewed method steps).
- **Problem-form accuracy fixes (packs + `tests/verification/{ca,ma,tx}/k8.tsv`):** Fixed every false `compare`, `mistake`, `missing`, and `cases` label (no bulk relabeling to `direct` or `N/A`: added real attributed student errors for `mistake`, real two-object/two-method comparisons for `compare`, real missing-input recovery for `missing`, and real multi-case prompts for `cases`).

### New Independent Regression Suite & Verification Results

- Added [tests/test_standards_alignment.py](file:///Users/nmilian/Projects/teacher-kit/tests/test_standards_alignment.py) (9 tests, framework-neutral, reads installed catalogs + actual TOML/TSV/engine outputs directly; explicitly documents human-judgment boundaries):
  - **Initial failing repro before fixes:** `5 failed in 0.17s` catching both Codex repros plus every additional header/action/form bug.
  - **Isolated mutation controls (all 9 caught):** (1) swapped code + leaf-to-header swap, (2) formula-to-term-eval in pack AND matrix, (3) removed scatterplot construction + linearized non-linear curve (which also caught & tightened our own `_is_nonlinear_curve` check!), (4) direct sphere volume / compound balance labeled `compare`, (5) direct median / box SA labeled `mistake`, (6) direct prism volume labeled `missing`, (7) rubric-only standard misattributed as auto-graded/proof-linked in review AND matrix, (8) unrelated `sequence` / `association` proof-link claimed, (9) MA `6.SP.B.5.c` MAD mismatch.
  - **Positive controls, rendered HTML, source==bundled builder parity, and `text_on_pages=False` licensing:** ALL PASSED.
- **Commands & Pass/Skip Counts:**
  - `KIT_ANSWER_BOX=0 uv run python -m pytest -q tests/test_standards_alignment.py tests/test_framework_evidence.py tests/test_k8_capabilities.py`: **25 passed, 0 skipped** (61.7s).
  - `KIT_ANSWER_BOX=1 uv run python -m pytest -q tests/test_standards_alignment.py tests/test_framework_evidence.py tests/test_k8_capabilities.py`: **25 passed, 0 skipped** (62.7s).
  - `KIT_ANSWER_BOX=1 uv run python -m pytest -q tests/test_standard_audit.py tests/test_example_contract.py tests/test_verification_matrix.py tests/test_standards_alignment.py tests/test_framework_evidence.py tests/test_k8_capabilities.py`: **75 passed, 0 skipped** (4m03s).
  - `uv run python -B dist/claude-followup-2026-12-19/probe.py --shadow`: **PASS** (`Failing groups [] probe errors []`).
  - `uv run python -B dist/claude-followup-2026-12-19/evidence.py --both --browser`: **PASS** (`0` recount discrepancies, `0` link mismatches, `0` browser mismatches across FL, FL-EL, CA, MA, TX).
  - `uv run python -m pytest -q -m browser tests/test_build_map.py tests/test_grader_correctness.py`: **1 passed** (27 deselected).
  - `KIT_ANSWER_BOX=0` / `KIT_ANSWER_BOX=1 uv run python -m pytest -q -m "browser and not sweep" tests/test_pages_in_browser.py`: **22 passed, 2 skipped** (`box=0`) / **24 passed, 0 skipped** (`box=1`).
  - `uv run python tools/sync_skills.py && uv run python tools/sync_skills.py --check`: **PASS** (`73 files in place, 0 changed, 0 removed`).
  - `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-2164`, 4m32s): **PASS (EXIT 0)** — Rust `cargo test` all passed; Python **2,829 passed, 6 skipped** (`KIT_ANSWER_BOX=0`); Node **1,097 passed, 0 failed, 0 skipped**.
- **Remaining Uncertainties & Deferred Items:**
  - `tests/fixtures/frameworks/ca/7.SP.2.toml` (sampling worksheet) is explicitly listed in `DEFERRED_PACKS` per owner instruction (*"Leave the sampling worksheet, TwoWay arithmetic and general refactoring for separate tasks."*).
  - Human pedagogical judgment remains required for grade-appropriateness, rubric depth, authentic misconception quality, and reviewing remaining unreviewed CA/MA/TX catalog entries.

---

## Overnight Five-Phase Plan — Current Checkpoint

- **Starting HEAD:** `1568e6cd2580e564831d88e37a6a0548919f5434` on `rust-checks-skill` (two local commits ahead of `origin/rust-checks-skill` `5ce9516`; all work local, unstaged, uncommitted; worktrees preserved).
- **Disk space:** `9.0 GiB` free on `/System/Volumes/Data` (always run `CARGO_INCREMENTAL=0`, no concurrent release jobs).
- **Independent Codex review:** **PENDING**.
- **Baseline Release Gate (`task-1058`) — PASSED (EXIT 0, 44m28s):**
  - Command: `CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box`
  - Log: `/Users/nmilian/.gemini/antigravity-cli/brain/f34e4770-d853-49c2-82ad-9ec19b72e41b/.system_generated/tasks/task-1058.log` (full output at `steps/1058/output.txt`)
  - Results: `sync_skills.py --check` PASS; `build_wasm.py --check` PASS (`math_engine.wasm` 3,584.3 KB, `math_grader.wasm` 1,662.4 KB); `cargo test` ALL passed (0 failed); Python non-browser (`KIT_ANSWER_BOX=1`) **2,803 passed, 0 skipped**; Node `web/test/*.test.mjs` **1,097 passed, 0 failed**; Browser smoke **31 passed, 0 skipped**; Browser sweep **578 passed, 0 skipped**; Lean proof **145 claims accepted by 6 comparator checkers, 44/44 Rust mutation controls rejected**; fresh `dist/standard-audit/rust-proof.json` & `dist/standard-audit/capabilities.html` exported.
- **Untracked deliverables preserved from Phase A/B:**
  - `rust/crates/math-engine-grader/`, `rust/crates/math-engine-grader-wasm/`
  - `web/grader.js`, `web/figures_dice.js`, `web/wasm/math_grader.wasm`, `web/wasm/math_grader.wasm.sha256`
  - `plugins/teacher-kit/scripts/web/{grader.js,figures_dice.js,wasm/math_grader.wasm}`
  - `tests/test_engine_cli.py`
  - Local notes & scratch preserved: `docs/plans/overnight-five-phase-plan.md`, `docs/handoff-claude.md`, `docs/reviews/claude-followup.md`, `docs/reviews/code-reduction-review.md`, `docs/reviews/math-engine-proof-wiring-review.md`, `docs/specs/mcp.md`, `.firecrawl/`, `dist/`, and pre-migration golden corpus at `/Users/nmilian/.gemini/antigravity-cli/brain/f34e4770-d853-49c2-82ad-9ec19b72e41b/scratch/pre_migration_goldens.json`.
- **Phase Status:**
  - **Phase 1 (Audit migration & matrix provenance):** `done`
    - Diff audit vs `1568e6c`: zero weakened assertions or skipped cases across all test files; all removed lines were `Core.gradeTyped`->`Grader.gradeTyped` cutover, Tier 2 `kit-core`->`kit-grader-wasm` assertions, or stricter `case_failures()` split.
    - Tracked classroom-oracle regressions added in `rust/crates/math-engine-grader/tests/grading.rs` (`cancelled_worked` + `Complex factor pair` `(x+i√2)(x-i√2)` + `Real factor pair` `(x-√2)(x+√2)`), which caught and fixed irrational/complex factored grading without `result.worked` (`math-engine-core/src/expression.rs`, `math-engine-grader/src/{algebra,lib}.rs`).
    - Pre-migration golden corpus (`/Users/nmilian/.gemini/antigravity-cli/brain/f34e4770-d853-49c2-82ad-9ec19b72e41b/scratch/pre_migration_goldens.json`, reproduced via `node .../scratch/diff_goldens.mjs`): **15,139/15,139 matched, 0 diffs (594.6 ms)** on rebuilt `math_grader.wasm` (`1666.9 KB`, `sha256=0b04bcf9337f...`).
    - Fixed matrix & audit provenance gaps: `tools/verification_matrix.py` (`WASM`/`GRADER`/`GRADER_WASM`, `fingerprints()`, `stale_reasons()`, `mismatches()` provenance checks, `case_failures()` enforcing `equivalent`/`exclusions`), `tools/verification_matrix.html` (displays answer-box mode), `tools/standard_audit/files.py`, `tools/standard_audit/examples.py` (`cache_key()` includes `GRADER`, `GRADER_WASM`, `lookup.py`, catalog), `tools/standard_audit/standards.py` (`data["runtime"]` records `grader`, `grader_wasm`, `answer_box`).
    - Verified: `cargo test -p math-engine-grader -p math-engine-dsl --test grading --test certified_paths` (18/18), `KIT_ANSWER_BOX=1 pytest tests/test_verification_matrix.py tests/test_standard_audit.py tests/test_math_contract.py tests/test_engine_cli.py tests/test_tiers.py tests/test_classroom_oracle.py -m "not browser"` (**70 passed, 0 failed**), `compare_samples.py` (**17/17 packs + 2/2 plans** source==bundled & Tier 1 clean, 14/14 `--on-screen` WASM-only).
  - **Phase 2 (Ownership & dead legacy removal):** `done`
    - Mapped all 44 `web/core.js` exports to their 7 production callers (`src/math_engine.mjs`, `src/check_answers.mjs`, `web/pages.js`, `web/figures.js`, `web/view.js`, `web/stage.js` build-time `storyNotes`, `tools/standard_audit/example_report.mjs`) and test callers.
    - Removed **1,118 lines** (-72 KB: `656,213` -> `584,161` bytes; `10,095` -> `8,977` lines) of confirmed dead legacy JS grading & checker code (`sameOne`, `sameFactored`, `sameNumber`, `sameComplex`, `samePoly`, `sameItems`, `fnLeftToDo`, `fnMatches`, `fnStated`, `readNotation`, `sameNotation`, `sturmRow`, `rootBound`, `Matrix`, `Ratio`, `Logic`/`Formula`, `Clock`, `Divided`, `Unbounded`, `NoLimit`, `pieceRows`, `*.prototype.matches`, etc.); 0 remaining unreachable top-level blocks; all 44 public exports preserved.
    - Payload & latency (before vs after): Plain Tier 1 student HTML `85,262` -> `85,262` bytes (zero WASM/grader/`core.js`); opt-in `--on-screen` HTML `2,391,670` -> `2,391,670` bytes; offline Chrome `ready=true`, `initMs=0 ms`, `grade2Ms=6.1–6.7 ms`, `0` console errors.
    - Strengthened `tests/test_tiers.py` (no legacy JS matchers in `web/core.js`, runtime dependency direction, source/bundle byte parity, Node VM fail-closed test on corrupt WASM); refreshed `docs/architecture-tiers.md`.
    - Verified: `node --test web/test/*.test.mjs` (**1,097/1,097**), `KIT_ANSWER_BOX=1 pytest tests/test_tiers.py tests/test_repo_lints.py tests/test_build_page.py` (**84/84**), `compare_samples.py` (**17/17 packs + 2/2 plans** identical & Tier 1 clean).
  - **Phase 3 (Mathematical correctness table, mutations & Lean proofs):** `done`
    - **3.1 Per-family correctness table & cross-client verification:** Added `rust/crates/math-engine-grader/tests/correctness_table.rs` (13 families, ~95+ independent cases) + `tests/test_grader_correctness.py` (49 cases cross-checked across native CLI `math-engine grade -`, Node WASM `web/grader.js`, and offline headless Chrome, plus 8 DSL->`math_engine.wasm`->`reportToKitResults`->`web/grader.js` structured families). Caught and fixed 3 real counterexamples: negative denominator / `\frac{-3}{4}` (`numbers.rs`, `algebra.rs`), `∛(-8)` exact `anyForm` numeric match (`lib.rs`), and `2*pi*n` / standalone `pi` in `Structured::Periodic` (`structured.rs`). Re-verified 15,139/15,139 pre-migration goldens (0 diffs, 577 ms).
    - **3.2 Targeted grader mutation controls:** Added `tools/grader_mutations.py` (7 isolated Rust grader mutations: `dropped_domain_hole`, `wrong_inequality_direction`, `wrong_within_upper_endpoint`, `bypassed_algebra_form_check`, `bypassed_number_form_check`, `false_accept_wrong_variable`, `false_accept_wrong_sign`). Live run (`task-1380`, 19s): **7/7 KILLED, 0 SURVIVED**.
    - **3.3 Lean claim audit & additive proofs:** Audited all 109 `pub fn check_*` in `school/`: 107/109 live-wired, only `check_simple_interest` & `check_compound_interest` standalone (`finance`, to be runtime-wired in Phase 5 `K8-02`). Added 7 strictly additive proved checkers to `school/stats.rs` (`check_mad`, `check_quartiles` supporting exclusive & inclusive halves, `check_two_way_cell`) and `school/mensuration.rs` (`check_circle_measure`, `check_cylinder_measure`, `check_cone_volume_pi`, `check_sphere_measure`) + Rust tests (191/191 passed). Proved all 7 in `Stats.lean` & `Mensuration.lean` with zero `sorry` and only `[propext, Classical.choice, Quot.sound]`; wired claims 146–152 across `Claims.lean`, `Challenge.lean`, `Proved.lean`, `comparator.json`, `claims.py`, `verify.py`, `capabilities.py`; added 4 targeted Rust mutation controls (total 48). Verified via `reproduce_macos.py --keep --controls 44-47 --workers 4` (`task-1509`, EXIT 0): **152/152 claims accepted by all 6 comparator checkers, 4/4 new mutation controls rejected in intended Lean cases**; `test_rust_order_proof.py` **28/28 passed**. Remaining `K8-10` unproved capabilities (20 of 84: `log`, `nonlinear`, `transform.function`, `compose`, `construction`, `conic`, `trig`, `polar`, `distribution`, `logic`, `induction`, `sets`, `network`, `optimize`, `voting`, `limit`, `differentiate`, `integrate`, `diffeq`, `motion`) documented honestly (no over-claiming).
  - **Phase 4 (Generalize standards evidence, K8-09):** `done`
    - Generalized `tools/standard_audit/{capabilities,examples,standards}.py` and `tools/verification_matrix.py` to support any installed framework via `(framework, code)` identity, `tools/standard_audit/frameworks/<framework>.{routes.tsv,review.json}`, `tests/fixtures/frameworks/{ca,ma,tx}/`, and `tests/verification/{ca,ma,tx}/` + `tests/applicability/{ca,ma,tx}/`, with zero parallel engines.
    - Per-framework verified summaries (`KIT_ANSWER_BOX=1`):
      - `us-fl.best-math-2025`: **635/635 reviewed, K–8 298 reviewed / 278 proof-linked (5 lessons + 273 packs) / 20 rubric-only** (exact baseline preserved!).
      - `us-ca.ccssm-2013` (`text_on_pages=false`): `citable=507, standards=498, practices=9, routed=17, unrouted=490, reviewed=3, executed=2, graded=2, proof_linked=2, rubric_only=1` (`6.SP.5.c`, `7.G.6`, `MP.1`) + 7 passing CA matrix cases & 2 N/A cells (`0` failures/`0` mismatches).
      - `us-ma.frameworks-math-2017` (`text_on_pages=false`): `citable=823, standards=815, practices=8, routed=17, unrouted=806, reviewed=4, executed=2, graded=2, proof_linked=2, rubric_only=2` (`6.SP.B.5.c`, `7.G.B.6`, `PK.CC.A.1`, `MP.3`) + 5 MA matrix cases (`4` pass, `1` review) & 2 N/A cells (`0` failures/`0` mismatches).
      - `us-tx.teks-math-2025` (`text_on_pages=true`): `citable=1096, standards=949, practices=147, routed=21, unrouted=1075, reviewed=4, executed=3, graded=3, proof_linked=3, rubric_only=1` (`§111.26(b)(12)(C)`, `§111.28(b)(5)(D)`, `§111.31(d)(5)(C)`, `§111.26(b)(1)(A)`) + 4 TX matrix cases (`3` pass, `1` review) & 2 N/A cells (`0` failures/`0` mismatches).
      - `us-fl.early-learning-math-2017`: `citable=23, routed=0, reviewed=0, executed=0, graded=0, proof_linked=0, rubric_only=0` (clean empty-evidence & empty-CSV-header test baseline).
    - Added `tests/test_framework_evidence.py` and updated `tests/test_verification_matrix.py` (47/47 non-wiring tests green; `test_capability_audit.py` strict runtime-caller gate intentionally awaits Phase 5 wiring of Phase 3.3's 7 new proved checkers).
  - **Phase 5 (Expand all 7 K–8 capability areas):** `done` (checklist: K8-03 `done`, K8-04 `done`, K8-05 `done`, K8-02 `done`, K8-06 `done`, K8-08 `done`, K8-07 `done`)
    - **K8-03 Statistics (`done`):** Wired `mad()` and `quartiles_with_mode(data, inclusive)` to proved `check_mad` & `check_quartiles`; added pack-level `quartiles = "exclusive" | "inclusive"` in `src/pack_file.py`, `rust/crates/math-engine-schema/src/{types,verify}.rs`, `math-engine-dsl` thread-local `in_quartiles`, and `src/build_page.py` (`kit-page` JSON); upgraded `tests/fixtures/frameworks/ca/6.SP.5.c.toml` & added `tx/tx_111_28_b_11_B.toml`.
    - **K8-04 Sampling & simulation (`done`):** Added portable SplitMix64 unbiased rejection-sampling `sample_indices` (`1..=10_000` cap, bit-identical native 64-bit == wasm32) exposed as `sample(pool, n, seed[, mode])` & `simulate(pool, trials, seed)`; added `tests/fixtures/frameworks/ca/7.SP.2.toml` pairing `simulate` with proved `sample_inference`.
    - **K8-05 Curved measures (`done`):** Wired exact-π `circle_circumference`, `circle_area`, `cylinder_volume`, `cylinder_surface_area`, `cone_volume`, `sphere_volume`, `sphere_surface_area` to proved `check_circle_measure`, `check_cylinder_measure`, `check_cone_volume_pi`, `check_sphere_measure`; added `ca/7.G.4.toml`, `ca/8.G.9.toml` (with rendered `solid` SVG figures), `tx/tx_111_28_b_7_B.toml`.
    - **K8-02 Financial math (`done`):** Wired `simple_interest(p, r, t)` & `compound_interest(p, r, [n,] t)` to proved `check_simple_interest` & `check_compound_interest`, plus `register_balance(opening, txs)` paired with `money(...)` (`check_money_cents`); emptied `capabilities.STANDALONE_LIBRARY` (**64/64 proved capabilities 100% runtime-enforced**); added `tx/tx_111_27_b_13_E.toml`, `tx/tx_111_26_b_14_C.toml`, `tx/tx_111_28_b_12_E.toml` (rubric-only qualitative finance).
    - **K8-06 Advanced algebra (`done`):** Added TX 2025 `§111.31(d)` packs (`tx_111_31_d_8_A.toml` quadratics, `tx_111_31_d_12_E.toml` sequences, `tx_111_31_d_4_A.toml` scatter/regression, alongside `tx_111_31_d_5_C.toml` systems); verified generated lessons (`isolate`, `power_roots`) citation-neutral across FL/CA/MA/TX/none; documented generated-lesson scope limits honestly.
    - **K8-08 Bivariate data & probability (`done`):** Added `TwoWay(rows)` constructor & methods (`.joint`, `.rowCond`, `.colCond`, `.rowMarginal`, `.colMarginal`, `.rowTotals`, `.colTotals`, `.total`) wired to proved `check_two_way_cell` & `check_relative_freq` with fail-closed degenerate guards; added `ca/8.SP.4.toml` (reading rendered `table` figure), `ca/7.SP.8.a.toml` (compound events), and `tx/tx_111_31_d_4_A.toml` (scatterplot `plane` figure).
    - **K8-07 Practices, process standards & Pre-K rubrics (`done`):** Verified `ca/MP.1.toml`, `ma/MP.3.toml`, `ma/PK.CC.A.1.toml`, `tx/tx_111_26_b_1_A.toml`, and `tx/tx_111_28_b_12_E.toml` render cleanly with observable `look_for` criteria, `rubric_only` status (`linked=[]`, `examples={}`), and zero Tier 1 grader/WASM leakage.
    - **Updated per-framework verified counts (`KIT_ANSWER_BOX=1`):** CA `8 reviewed (7 proof-linked, 1 rubric-only)`, `21` matrix cases (0 fails/0 mism); MA `4 reviewed (2 proof-linked, 2 rubric-only)`, `12` matrix cases (0 fails/0 mism); TX `12 reviewed (10 proof-linked, 2 rubric-only)`, `14` matrix cases (0 fails/0 mism).
    - **Tests & Docs:** Added `tests/test_k8_capabilities.py` (**7/7 passed**); `tests/test_framework_evidence.py` + `tests/test_verification_matrix.py` (**28 passed, 2 skipped**); reconciled `docs/k8-state-standards-engine-gaps.md` honestly without over-claiming full-catalog closure.
- **Final Acceptance Gates — ALL PASSED (`done`):**
  - `tools/build_wasm.py --check`: **PASS** (`math_engine.wasm` 3,620.3 KB, `math_grader.wasm` 1,668.4 KB).
  - `tools/sync_skills.py --check`: **PASS** (73 files in place, 0 changed, 0 removed).
  - `git diff --check`: **PASS** (0 whitespace errors); `HEAD` untouched at `1568e6c`, zero staged changes, both `.claude/worktrees/*` preserved.
  - `CARGO_INCREMENTAL=0 uv run python tools/check.py` (`task-1944`, 4m06s, default `KIT_ANSWER_BOX=0`): **PASS (EXIT 0)** — Rust `cargo test` ALL passed (0 failed); Python non-browser **2,820 passed, 6 skipped** (normal `KIT_ANSWER_BOX=0` answer-box skips); Node **1,097 passed, 0 failed, 0 skipped**.
  - `CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box` (`task-1951`, 48m56s, log `steps/1951/output.txt`): **PASS (EXIT 0)** — Rust `cargo test` ALL passed; Python non-browser (`KIT_ANSWER_BOX=1`) **2,826 passed, 0 skipped, 0 failed**; Node **1,097 passed, 0 failed, 0 skipped**; Browser smoke **32 passed, 0 skipped**; Browser sweep (incl. `responses.tsv`) **578 passed, 0 skipped**; Lean proof **152 claims accepted by 6 comparator checkers**, **48/48 Rust mutation controls rejected** in intended Lean cases; `dist/standard-audit/rust-proof.json` fresh (`verify.is_record_fresh(...) == True`, 118 inputs, 47 runtime files, 48 controls) & `dist/standard-audit/capabilities.html` exported.
  - Florida baseline preserved exactly: **635/635 reviewed; K–8 298 reviewed / 278 proof-linked / 20 rubric-only**.
  - `CARGO_INCREMENTAL=0 uv run python tools/grader_mutations.py` (`task-1969`, 21s): **PASS (7 killed, 0 survived of 7)**.
  - Pre-migration golden parity (`node .../scratch/diff_goldens.mjs`): **15,139 / 15,139 matched, 0 diffs (611.2 ms)**.
  - Sample & bundle parity (`compare_samples.py` + `compare_vs_head.py`): **17/17 sample packs + 2/2 sample plans** source==bundled, Tier 1 clean (zero WASM/grader/`core.js`), 14 opt-in `--on-screen` WASM-only, **19/19 byte-identical to `1568e6c`**.
  - Follow-up verification (`dist/claude-followup-2026-12-19`, `task-1976`, 26s): `probe.py --shadow` **PASS (`Failing groups [] probe errors []`)**; `evidence.py --both --browser` **PASS (`recount discrepancies 0`, `link mismatches 0`, `Browser mismatches 0` across all 5 interactive maps FL/FL-EL/CA/MA/TX)**.
- **Independent Acceptance / Next Steps:**
  - **Independent Codex review:** **PENDING** (all edits left local, unstaged, uncommitted for review).
  - Recommended independent verification commands for reviewer:
    - `CARGO_INCREMENTAL=0 uv run python tools/check.py --release --answer-box`
    - `CARGO_INCREMENTAL=0 uv run python tools/grader_mutations.py`
    - `uv run python -B dist/claude-followup-2026-12-19/probe.py --shadow && uv run python -B dist/claude-followup-2026-12-19/evidence.py --both --browser`
    - `git diff --stat` and `git status --short` (remember to keep local-only notes `docs/plans/overnight-five-phase-plan.md`, `docs/handoff-claude.md`, `docs/reviews/claude-followup.md`, `docs/reviews/code-reduction-review.md`, `docs/reviews/math-engine-proof-wiring-review.md`, `docs/specs/mcp.md`, `.firecrawl/` out of Git).

### Prior Phase A/B Milestone Record (Completed Before Overnight Plan)

HEAD is `1568e6c` (local, unstaged). Worktrees untouched.
- **Done — A1 (F1/F6):** `tools/verification_matrix.py`, `tools/oracle_classroom.py`, `tests/test_classroom_oracle.py`, `tests/test_verification_matrix.py`. Separated `case_failures()` from strict full-report `mismatches()` (reconstructing required sections, complete `totals`, unique `notApplicable`, `operations`, `methods`). Verified: `KIT_ANSWER_BOX=0` 16 passed / 2 skipped, `KIT_ANSWER_BOX=1` 18 passed, standalone `oracle_classroom.py --rounds 1` 103/103.
- **Done — A2 (F10/F2/F8/F11):** `rust/crates/math-engine-dsl/src/polynomial.rs` (`solve("ratio", ...)` now certifies excluded rational roots with `check_domain_excluded`), `rust/crates/math-engine-core/src/algebra.rs:571` (updated stale `math` hint), `docs/math-verification.md` (documented original-domain limit honestly), `rust/crates/math-engine-schema/src/types.rs` + `math-engine-cli` + `math-engine-wasm` (split `Pack::from_cli_json` with 3 `CLI_META` keys vs `Pack::from_page_json` with `PAGE_META` + known plan layouts), `tests/test_engine_cli.py` (`CARGO_TARGET_DIR`, strict CLI refusals, `_figure_template`, symlink test), `src/math_engine.mjs` (`realpathSync` CLI entry guard), `web/core.js` (removed dead `Expr.prototype.places` calling deleted `chain()`). Verified: `certified_paths` 15/15, `math-engine-schema` 100/100, `test_engine_cli.py` + `test_math_contract.py` 27/27. WASM rebuild deferred until Rust changes batch.
- **Done — A3/F3:** `src/lookup.py` (`band_name` preserves hyphenated courses like `Pre-Calculus` and gives empty band `"standards"`; `outline` reserves authored domain/cluster codes before `D#`/`C#` fallbacks), `src/build_map.py` (stable order-invariant `key` and `authored` in `details`, non-empty `standards` fallback), `web/map.js` (lossless `#<fw-id>/<key>` & `#connections/<fw-id>[/<key>]` bookmarks, unambiguous legacy FL hashes, safe closure of `#fN-...`/missing/malformed hashes, `hashchange`, `esc()` attributes, Texas footer suppresses choose-a-level on selected `Independent Study in Mathematics` and says `"Some levels"` when not every level has practices). Verified: `test_build_map.py` + `test_lookup.py` 46/46, `test_standards_catalogs.py` 42/42, 10 map browser tests 10/10, `dist/claude-followup-2026-12-19/browser.py` 0 errors across all 5 frameworks.
- **Done — A3/F5, F4, F7, F9:**
  - F5: Refused `{math}`/`{ math }` across every printed/accessible field in `pack_file.py` (`title`, `focus`, `figure.alt`, `figure` labels, `choices`, `trap`, `items`/`lines`, LaTeX outside macros like `\text{math}`) and `lesson_plan.py` (`words`, `check.figure`, LaTeX).
  - F4: Replaced module globals `_own`/`_no_outline` in `pack_file.py` with immutable per-call `FigureThings` context threaded through all 10 figure kinds and helpers; guarded unhashable list values in `currency`, `life_size`, `lesson_plan` `method`/`who`/`step.phase`.
  - F7: Aligned Unicode and `$` identifier boundaries across `src/play_rules.json`, `src/build_page.py`, and `src/check_answers.mjs`.
  - F9: Classified all 394 `builtins.rs` entries bidirectionally in `pack_file.schema()["dsl_registry"]` without fabricating matrix pass claims; replaced silent `globals().get` in `_PICTURE_CHECKS` with explicit `_WHOLE_ONLY` + `_picture_validator`; extracted low-dependency `web/figures_dice.js` (`pipsOf`/`pips`/`dice`/`domino`).
- **Done — Phase A Verification:** Rebuilt `web/wasm/math_engine.wasm` (3567.8 KB) & synced 71 plugin copies. Verified `probe.py --shadow` (0 gaps), `evidence.py --both --browser` (0 recount/link/browser mismatches, FL 635/2110/1955/83/2602/1075), Rust all passed, Node 1,097/1,097 passed, Python `KIT_ANSWER_BOX=0` 2,823 passed / 9 skipped, `KIT_ANSWER_BOX=1` 142 passed / 0 skipped.
- **Done — Phase B.1 (Inventory & Goldens):** Inventoried all `gradeTyped`/`typedFits`/`structuredFits`/`algebraFits` callers (`web/onscreen.js`, `tools/verify_cases.mjs`, `tools/standard_audit/example_report.mjs`, `web/test/*`, `tests/test_tiers.py`) and captured 15,139 serialized pre-migration evaluations (2,206 matrix cases/controls + 1,059 K–8 problems) in scratch before editing JS.
- **In progress — Phase B.2:** Implementing unified Rust typed grader crate (`rust/crates/math-engine-grader`) + minimal grader-only WASM (`rust/crates/math-engine-grader-wasm` -> `web/wasm/math_grader.wasm`) + CLI subcommand, starting with a vertical slice (numbers, fractions, algebra, requested forms) then completing every family before differential testing and cutover.
- **Next:** Differential verification against all 15,139 captured goldens + `web/test/*` + `responses.tsv`, remove duplicate JS grader from `web/core.js`, update tier boundaries & docs, run full acceptance + `--release --answer-box`.

<details>
<summary>Previous Codex handoff note (2026-12-19)</summary>

## Resume here — item 3, standards map

Claude paused in tmux window 0, pane %0. The pane reported automatic continuation at 7 am New York time.
Check the pane and working tree before starting a second session. HEAD is still `1568e6c`, two commits ahead
of origin. Nothing from this follow-up is staged or committed. Keep everything local. No push.

- **1. Matrix changes in source.** `tools/verification_matrix.py` and `tests/test_verification_matrix.py`
  cover empty CSV headers, fresh and reused FL/CA output in both orders, evidence-specific fingerprints,
  shared controls and reconstruction of cells. The paired regression exercises CA as the empty catalog.
  Check the remaining catalogs when running the broader diagnostics.
- **2. Native JSON changes in source.** CLI, schema and WASM now share `Pack::from_handed_json`
  in `rust/crates/math-engine-schema/src/types.rs`. Keep **untracked `tests/test_engine_cli.py`** with this change.
  It exercises real Python JSON for A/B, a B-only wrong answer through native and both JS checkers,
  unknown fields and plan quick checks. The JS tests still use the previous WASM binary.
- **3. Investigation only.** Claude stopped just after searching for map URL writers. No map edits yet.
  Start with a failing browser regression for the CA bookmark below. Inspect `web/map.js:40–41`,
  the connections route and reload handlers, and `src/lookup.py:490–501`. Catalog indexes and generated
  keys change with order. Replacing dots with hyphens loses information in actual CA and MA codes.
- **4–6 remain open.** Legacy placeholders, figure state and validation, play rules, registry evidence and
  module extraction are detailed below. The older sections describe the committed baseline.

**Codex recheck after interruption.** `uv run python -m pytest -q tests/test_engine_cli.py tests/test_verification_matrix.py -m 'not browser'`
reported 18 passed, 2 skipped and 2 browser tests deselected. Skill sync and `git diff --check` passed.
`python3 tools/check.py` stopped
at `tools/build_wasm.py --check` because the binary is stale. `verify.is_record_fresh` returned False.
Claude deferred the rebuild to group fingerprinted changes. Run `python3 tools/build_wasm.py` before
syncing again, then repeat the checks and release verification below. Earlier green results apply to HEAD only.

</details>

<details>
<summary>Full follow-up instructions sent to Claude, including reproductions and acceptance checks</summary>

Please take over the Teacher Kit review follow-up and implement the fixes. Start by checking HEAD, git status and active worktrees. Codex reviewed db7ff46 and 1568e6c on rust-checks-skill. Read AGENTS.md, docs/handoff-claude.md and docs/reviews/claude-followup.md. The latter predates the final commits. Reproduce against current code, keep what already works, and correct the handoff where it overstates completion. Preserve unrelated edits. No push, publication, history rewrites or staging local notes, dist/ or .firecrawl/.

Work through these in order. Add a failing repository regression for each confirmed issue before changing production code. Fix the whole affected class with small, reviewable changes. Keep the tests meaningful and do not weaken validators, evidence requirements, proof checks or grading.

1. Stop wrong-framework CSV downloads. In tools/verification_matrix.py export(), build Florida B.E.S.T. then CA into the SAME temporary --out. The CA JSON has zero cases but its visible Cases CSV downloads 2,110 Florida rows. A clean CA export links to a missing file. All four catalogs without cases are affected. Always emit current CSV headers even for zero rows, including controls. Test fresh and reused folders, reverse order, downloads and consistency with evidence.json. Preserve honest coverage failures. Make fingerprints() follow the selected EVIDENCE folders plus shared controls. Mutate a second framework's TSV and its N/A reason independently and verify correct hash isolation. Make failures() catch a false untested-to-pass cell by reconstructing labels, indices, reviews and N/A reasons from evidence.

2. Restore native JSON compatibility. Pipe the actual output of python3 src/pack_file.py --json --version A tests/fixtures/versions_pack.toml into a temporary JSON file. Run both native math-engine validate and pack on it, then repeat for B. Both reject version, while WASM accepts both. Normalize only the necessary top-level runtime fields at the Rust input boundary. Keep Python version and versions intact because src/check_answers.mjs uses them to check every version. Preserve strict unknown-field refusal and figure templates. Confirm a wrong answer only in B (104 changed to 105) still fails in source and bundled checkers. Test the real Python-to-CLI path rather than parsing fixture TOML directly in a Rust test.

3. Fix standards map identity and catalog generalization. In Chrome a California kindergarten bookmark #f2-C143 for K.CC.1 opened Massachusetts Algebra II after swapping the catalog order. Use stable framework ID including edition and a stable catalog identity or member code, encoded losslessly. Preserve unambiguous Florida bookmarks and handle missing or ambiguous targets safely. Test reorder, single-framework builds, changed entry order, punctuation and reload. In src/lookup.py outline(), reserve authored domain/cluster codes before generating fallbacks. A partial catalog with D2 and C1 already assigned silently merged Geometry and Algebra. A valid entry with just code, kind and text produces a blank card that cannot open. Give it a useful fallback. Keep hyphenated course names like Pre-Calculus intact. Fix the Texas footer for Independent Study in Mathematics, which has no separate practices. Keep all 147 Texas practice links and respect text_on_pages.

4. Finish legacy placeholder removal. In tests/fixtures/k8/MA.K.NSO.1.1.toml add literal {math} separately to title.en and problem figure.alt.en. Both build and leak into the heading or aria-label. Cover all printed and accessible prose across packs, items and plans, with field-specific errors. Preserve legitimate LaTeX braces and supported placeholders.

5. Isolate pack figure validation state. The five-call sunflake reproduction in the follow-up affects standalone items, plan visuals AND plan quick checks after a successful or rejected custom pack. Replace shared _own and _no_outline with per-call state, including nested figures and versions. Preserve legal custom figures within their pack. Make malformed currency and life_size arrays raise PackError instead of TypeError. Align Python and Node play-rule identifier boundaries with caféFlash, cafeFlash, dollar identifiers and real banned API calls as controls.

6. After correctness, reconcile the Rust builtin registry, public schema and matrix inventory. Classify the 98 omitted plain names before exposing them. Distinguish support, textual mentions, actual execution, positive/negative grading evidence and proof. Then tackle modularity in bounded steps using the dependency analysis in docs/reviews/claude-followup.md. Start with a low-dependency figure family. Preserve plugin completeness, rendering and the public API. Avoid speculative grader rewrites or deleting code just to hit a line target.

Recheck the local diagnostics from the repo root with python3 -B dist/claude-followup-2026-12-19/probe.py --shadow and python3 -B dist/claude-followup-2026-12-19/evidence.py --both --browser. Port the cases to tracked tests. Use live --schema outputs. Run python3 tools/sync_skills.py and python3 tools/check.py, then the answer-box browser gate and sweep including responses.tsv. Check the 17 sample pages and two plans against 1568e6c, explain any intended changes, and retain Florida 635 reviewed, K–8 298 reviewed / 278 linked / 20 rubric-only. Keep school proof sources untouched. Group any necessary fingerprinted changes, rebuild WASM if needed before sync, verify proof freshness and run the release gate if inputs changed. Never restamp without verification.

Work through implementation and verification. Report what reproduced, fixes with file references, test counts and skips, any remaining risks or scope decisions, and update the local handoff accurately. Keep changes local and follow the owner's existing commit instructions.

</details>

Teacher Kit is the product: skills that make teacher pages, lesson plans, worksheets, keys, lessons and stories.
The math engine is the Rust block under it (`rust/crates/math-engine-*`, built to `web/wasm/math_engine.wasm`).
It checks every answer at build time. Lean proves the engine's school code.

## 1. Committed baseline before the follow-up

- **Branch:** `rust-checks-skill`, **HEAD `1568e6c`, not pushed**: two commits on top of origin's `5ce9516`, from
  the audited code-reduction spec the owner handed over
  (`~/.gemini/antigravity-cli/brain/38f38d9e-.../scratch/code-reduction-legacy-spec.md`). Push only on the
  owner's word (the repo is public).
- **Code-reduction Batch 1, `db7ff46`** ("Cite in format version 2 alone, keep Florida's data in its catalogs,
  and put every framework on the map and the matrix"). No fingerprinted file changed; the record stayed fresh.
  - All 328 fixtures are v2 with `[cite]`; `tests/fixtures/format_v1/` is gone. `pack_file.py` and
    `lesson_plan.py` refuse a missing version and version 1, and `benchmarks`, `practices`, a chapter's
    `benchmarks` and `math.benchmark` by name, with the `[cite]` line to write. Items files may leave the
    version out (they cite nothing); the test helpers add version 2.
  - `reference/best-math.json`, `best-access.json`, `early-learning-math.json` and `tools/build_catalogs.py`
    are deleted; Florida's catalog gained its 11 domains and 144 clusters (`name`, description, page). The
    finders write into the catalogs. `standards.florida()` (`tools/standard_audit/standards.py`) now also
    returns `standards` (cluster names), used by `dispatch.write_review` and `test_math_dispatch.py`.
  - Map (`build_map.py`, `web/map.js`): all five frameworks; every practice once, Texas' 147 each with its level
    (`lookup.band`), shown when that level is chosen (`.map-practices`); no restricted wording in the data
    (`text_on_pages` false gives empty summaries/descriptions). Matrix (`verification_matrix.py --framework`):
    cases and not-applicable cells are Florida's alone (`EVIDENCE`), so a framework sharing Florida's codes
    borrows nothing; rows link to `row["url"]`; the `.html` encodes a cell's address (`route()`), so a `§` code
    opens. `examples.py` requires a worksheet pack to cite `(us-fl.best-math-2025, code)` alone.
  - `pack_file.py` picture checks table-driven (`WORDS_BY_FEATURE`, `_PICTURE_CHECKS`): only -70 lines, not the
    spec's -500 to -700.
  - Lines: code +1100 -1210, tests +1869 -2019, docs +45 -41, data +1665 -7625, plugin copies +2587 -8633
    (net -12,262). Gate `check.py --browser` exit 0: cargo 683, Python 2794 / 6 skipped, Node 1108, browser
    26 / 3 skipped; sweep 273 / 305 skipped. All 19 sample pages and plans identical to the pre-batch build.
- **Code-reduction Batch 2, `1568e6c`** ("Read a pack's JSON alone in the engine, check each problem by its
  check alone, and take the old JavaScript checker out of the page"). Zero `school/*.rs` edits; `verify.RUNTIME`
  unchanged (38 entries, all present).
  - `web/core.js` -2,580 lines (13,938 -> 11,358; Agent B's worktree commit `cee692c`, cherry-picked): the JS
    checker remnants and the exports only it used (`judge`, `WRITTEN`, `KEPT_IN`, `rounded`, `mathText`,
    `styleOf`, `withLetters`, `examplesOf`). Spec said about 3,200. `Core.gradeTyped` unchanged.
  - `math.operation` is `isolate` or `power_roots` only (`schema/src/statement.rs`); evaluate/solve are refused
    by `pack_file._check_answered` with what to write; `{math}` refused everywhere. Guide section "Keep what the
    original denominator excludes" in `reference/pack-format.md` (ratio `solve`, `holes`, `.minus()`), with the
    SymPy-oracle test `tests/test_math_contract.py`. `web/test/statements_dsl.test.mjs` deleted.
  - No TOML in the engine: `types::from_toml`, `Plan`/`PlanCheck`/`PlanLayout`, `check_pack_toml`,
    `check_plan_toml`, WASM `validate_pack_toml`/`check_pack_toml`/`check_plan_toml`, `math_engine.mjs`
    `validate`/`pack`/`plan` are gone. The CLI (`math-engine validate|pack <pack.json>`) and `pack-json` read
    `pack_file.py --json`. `toml` is a dev-dependency of `math-engine-schema` only; its tests read TOML through
    `tests::pack_of` (lib.rs) or a local `check_toml` (certify.rs).
  - Legacy fields refused, not ignored: `benchmarks`/`practices`/`standard` on `Pack`, `benchmark` on the lessons
    (no more `IgnoredAny`), `benchmark` in a certificate (WASM `linear_report`, `math_engine.mjs` `roots()`).
    `check_pack_json` strips a page's `citations` and free-text `standard` (dropped `benchmark_links`, set by
    nothing).
  - WASM 4,196,848 -> 3,652,925 bytes (-543,923, -13%). Lines: code +98 -3249, tests +247 -541, docs +29 -38,
    plugin copies +51 -2754 (net -6,157).
  - Gates: all pytest with `KIT_ANSWER_BOX=1` (-n auto, every marker) 3389 passed / 0 skipped; Node with the box
    1097 / 1097. **One `check.py --release` passed:** cargo 681, Python 2776 / 6 skipped, Node 1097, browser 26 /
    3 skipped, sweep 273 / 305 skipped; Lean's comparator accepted 145 claims, all 44 mutation controls rejected;
    the record was restamped and **is fresh**. Audit 635 / 635 reviewed; K-8 298 / 278 linked / 20 not linked.
- **Left from `docs/reviews/claude-followup.md`** (another session's local note; its sections 1 and 2 were closed in
  `db7ff46`): `pack_file` module globals `_own`/`_no_outline` can carry figure state between packs; the Python
  and JS play-rule identifier boundaries differ on Unicode (`caféFlash`); the builtins inventory misses about 98
  plain Rust names in the schema; splitting modules by dependency. None is started.
- **Batch 1, `1b36282`** ("Make a new standards framework catalog data alone, and write the samples in format
  version 2"). No fingerprinted Rust/WASM file changed. A custom framework works from its catalog and an
  `index.json` line alone (test `test.custom-math-2026`, GB-ENG); all 17 sample packs and both plans are v2 and
  cite in `[cite]` (the pre-K sample cites `us-fl.early-learning-math-2017` V.D.1-3, so its key's standards line
  is the one intended change); three v1 samples and one plan are kept as `tests/fixtures/format_v1/`, which the
  Rust and Node tests now validate (samples are refused by name). Neutral headings, `<html lang>`, `HS`, TX
  process standards as `practice` (147: 84 K-8), places refused where they would print as written,
  `number_words` on cards, all errors said at once, `play_rules.json` and `shared.py` as single sources.
  Gate: `check.py --browser` exit 0: cargo 661, Python 2772 passed / 6 skipped, Node 1108, browser 25 passed /
  3 skipped, proof fresh. Lines: code +473 -353, tests +1709 -28, docs +70 -29, plugin copies +568 -472,
  samples/data +266 -209. Deferred: the map/`build_map`/`map.js` and the verification matrix still read
  Florida's parent codes and strands (brief section 3 trigger); no field-path prefixes in messages.
- **Batch 2, `5c5a3f3`** ("Hold sixteen more engine paths to the proved checks, and name the language's
  functions in one table"). Zero `school/*.rs` edits; `verify.RUNTIME` unchanged (every new `school::` caller
  was already listed; `exact.rs`, `algebra.rs`, DSL `numeric.rs`/`claims.rs` go through `rational.rs` helpers
  `pow_i32`, `checked_equiv`, `div_rem_checked`, `div_rem_whole`). The 16 bypasses are pinned by
  `math-engine-dsl/tests/certified_paths.rs` (each names its checker). `binomial` capped at 500 trials (was
  2000; the certified choose limit). New `geom.rs` `Point::line_with_slope`/`vertical_through`,
  `solver.rs` `certify_meet`, `algebra.rs` `Sparse::checked_equal`. `CheckerKind::Js` gone: a custom
  deserializer refuses any checker but "dsl" with `CHECKER_SAID` (Python's words). DSL: `builtins.rs` is the one
  table of arities and pre-dispatch flags (CALCULUS, ROUNDS, AS_WRITTEN, RECORD, NUMBER_TEXT,
  NUMBER_TEXT_ON_NUMBER, TEXT_FIRST, REAL, FUNCTION_FORM, LISTS), generated from and checked against the three old
  tables (394 names); `helpers.rs` holds `bad`, `error`, `whole_number`, `text_of`, `items_of`, `within_bits`,
  `number_in_text` (strict: sign, whole, decimal, a/b, power of ten; no money/percent), `takes`, `cmp_utf16`,
  `has_var`; `eval.rs` `extreme_at`/`sorted` serve min/max, greatest/least (tie refusal kept), positionOf*,
  sort and set indexing. Schema: `Ctx::new`/`held_to`/`says`, `Item::bare`, one `strip_nulls`, `push_once` in 8
  loops, `stated_in` once per problem plus `Stated::state_figure`, `given_in` via `words::given_in_language`,
  one `counting_number`, one `placeholder()` regex, one `unit_pairs`/`coin_worth`, a per-problem `Reading`.
  `startsWith` kept (documented pair of `endsWith`); `split`, `positionOfSmallest`, `Statement::Evaluate/Solve`
  kept. `tests/expressiveness.rs` checks curved solids, compound interest and two-way tables with no new builtin
  (K8-02/05/08 notes in the gap register say so).
- **Polish, `5ce9516`** (no fingerprinted edits; proof still fresh). `check_answers.mjs --lesson/--story` run
  alone applies every static rule `build_page.py` does (`playNotes`), from patterns and words now in
  `play_rules.json` (`patterns`, `says`, `story.returns`, `camera_made_by`); its first note equals Python's
  message (`tests/test_repo_lints.py`). `_code_only`/`codeOnly` strip comments inside `${ }` and track braces
  past strings and comments there. `PackError(message, at=)` says a field path first (`problem[p1].hints.es: `),
  via `_at`/`_field` and `path=` on `_check_lines`, `_check_solution`, `_check_places`,
  `_check_answer_places`; a single problem error keeps its `at`; `Version B:` stays first; the items checker's
  pinned "Item retry has no check." has no path. Gate `check.py --browser` exit 0: cargo 683, Python 2785
  passed / 6 skipped, Node 1108, browser 25 passed / 3 skipped. Samples byte-identical. Lines: code +260 -128,
  tests +101 -1, docs +6 -1, plugin copies +291 -132, data +30 -3. Kept as they are, on the owner's word:
  `startsWith`, `build_map.py`, `web/map.js`, `verification_matrix.py`.
- **Release at `5c5a3f3` passed, nothing deselected:** cargo 683, Python 2772 passed / 6 skipped, Node 1108,
  browser 25 passed / 3 skipped, sweep 271 passed / 305 skipped; Lean's comparator accepted 145 claims and all
  44 mutation controls were rejected; the record was restamped and **is fresh**. Audit 635 of 635 reviewed;
  K-8 298 / 278 linked / 20 rubric-only. All 19 sample pages and plans byte-identical to the Batch 1 build.
  Lines: code +1238 -1020 (of which about 76 are in-module tests), tests +261, docs +25 -1, plugin copies
  +6 -5. WASM 4,197,190 -> 4,196,848 bytes.
- **Earlier, pushed:** `e628e19` is on origin. The owner said "push" on
  2026-12-19, and the push carried five commits on top of `f805b0b`: `7d19c08` catalogs and design brief,
  `7cee92a` Phase 1 defaults, `920064b` Phase 1, `a79a080` Phase 1 marked done, `e628e19` Phase 2. Push again
  only on the owner's word.
- **Phase 2 is done, `e628e19`** ("Make generated lessons the same whatever standard they are for"). The engine
  reads no standard code. What it chose is in `docs/standards-language-design.md` §4, "What Phase 2 chose":
  - `linear::Family` (`Alone`, `OneStep`, `TwoStep`, `Collect`, `MultiStep`) in `math-engine-core/src/linear.rs`,
    read from the original statement, returned in `Derived` beside the derivation, never serialized. Only a
    `MultiStep` equation replays its cancellation (`cancels_with_steps`), as `MA.8.AR.2.1` did.
  - A generated `isolate` lesson is refused only for its math: no step to teach, a story or words prompt on a
    family that collects, a story on an inequality, a graph of an equation, a domain or letter it cannot show.
    **Newly admitted:** one-step equations (`x + 2 = 5`), two-step inequalities without a graph, other operation
    pairs (`3x = 2`, `3x + 2 > 5`), and inequalities or single-operation equations that collect (`x = 2x`,
    `2x + 1 < 3x + 5`). Prompt, graph and steps settings are explicit and kept.
  - Certificates are math only: linear `input, variable, steps, answer, shade, outcome`; power `input, variable,
    exponent, target, answer`. An old certificate with a `benchmark` key is accepted with it ignored (WASM
    `linear_report`, `math_engine.mjs` `roots()`); any other extra key is refused.
  - Legacy `benchmarks`, `practices`, `standard` on `Pack`/`Plan` and `benchmark` on lessons stay in the Rust
    types as `Option<IgnoredAny>` (skip_serializing), so v1 TOML still reads; nothing reads them.
    *(Superseded by `1568e6c`: refused by name, and the TOML readers are gone.)*
    `StandardCitation` is gone.
  - Python sends no citations: `pack_file.for_engine` (now also what `--json` prints) and `_prepare_lessons`. The
    page JSON keeps `citations` for `pages.js`; WASM `check_pack_json` drops it with the other runtime keys, so the
    text reaches serde unparsed and integers past 2^53 stay exact (a JS re-parse was tried and backed out for
    that reason). `cite`/`format_version` in an engine payload is refused by name. The Phase 1 projection of v2
    Florida codes into `benchmarks` is gone.
  - Rust TOML readers go through `types::from_toml` (CLI `validate`, WASM `validate_pack_toml`, `check_pack_toml`,
    `check_plan_toml`): v1 with or without `format_version = 1`; any other version gets one message naming it and
    pointing to `pack_file.py` / `lesson_plan.py`. (A `Value::try_into` version cost +240 KB of WASM; the
    `to_string`/`from_str` one costs about +55 KB.)
  - Audit: `reviewed.py` `entry(..., lesson=...)` rules for the five generated benchmarks (MA.7.AR.2.1 inequality,
    1 op; MA.7.AR.2.2 equation, 2 ops; MA.8.AR.2.1 equation that collects; MA.8.AR.2.2 inequality, 2 ops;
    MA.8.AR.2.3 `power_roots`), applied by `standards.lesson_facts`/`lesson_fits` to the certificate.
    MA.8.AR.2.2's graph requirement checks the lesson's key ray. `examples.py` reads a worksheet pack's codes
    from its TOML file (`found["cites"]`), since the engine is never handed them.
  - Tests: `rust/crates/math-engine-schema/tests/lessons.rs` (new), cross-jurisdiction test in
    `tests/test_standards_catalogs.py` (none, Florida v2, California v2, v1 codes give identical lessons,
    certificates and engine requests), audit-rule tests in `tests/test_standard_audit.py`; the tests that pinned
    Florida admission/graph/`derivation.benchmark` were updated to the intended behavior.
- **Release at `e628e19` passed, nothing deselected:** Rust 660, Python 2742 passed and 6 skipped, Node 1108,
  browser smoke 25 passed and 3 skipped, sweep 271 passed and 305 skipped. Lean's comparator accepted 145 claims
  and all 44 mutation controls were rejected; the record was restamped and **is fresh**. Audit export: 635 of 635
  reviewed; K-8 298 reviewed, 278 links, 20 rubric-only (unchanged). Before/after: all 17 sample pages and both
  plans byte-identical to the Phase 1 build; the 20 lessons in `tests/fixtures/ma7_linear.toml` and
  `ma8_ar2.toml` identical to the pre-Phase-2 code, certificates identical apart from the removed code. Lines:
  engine code +334 −163, tests +417 −60, docs +36 −20, plugin copies +70 −67. WASM 4,140,980 → 4,197,190 bytes.
- **Before the follow-up** tracked files were clean. Untracked local-only files: `.firecrawl/`, `docs/handoff-claude.md`,
  `docs/reviews/code-reduction-review.md`, `docs/reviews/math-engine-proof-wiring-review.md`, `docs/specs/mcp.md`,
  `docs/reviews/claude-followup.md` (another session's; keep out of Git).
- **Phase 1 caveats:** *closed by Phase 2:* the Rust TOML "unknown field `format_version`" refusal (now the
  dialect message); `math.benchmark`'s engine-side checks (the engine ignores it); the v2→`benchmarks`
  projection. *Still standing:* the plugin carries the CA/MA catalogs as reference data with notices while pages
  print codes and links (redistribution terms for CA/MA wording unconfirmed, brief §7.2); missing Florida data is
  an error in v1; the pack command line says "Its standards".
- **Caveats Phase 2 leaves:**
  - `math.benchmark` is only type-checked: `pack_file._prepare_lessons` refuses one that is not a non-empty string
    (since `1b36282`), and a version 2 pack that names it is warned. Its code value is checked against no catalog
    and the engine never sees it, so a wrong code still fails nowhere. Which lessons count for a benchmark is the
    audit's `lesson=` rule alone.
  - *Closed by Batch 1 (`1b36282`):* `examples.py` reads resolved citations; every sample is v2 and
    `build_site.py` lists its codes; MA-only, MA pre-K and TX-only packs are tested; TX process standards are
    `practice`; the gap register shows K8-01 closed and the one-step bug gone.
- **Release baseline at clean `42cfdb3`:** `python3 tools/check.py --release` passed. Rust 649 tests, Python
  2688 passed and 6 skipped, Node 1107 passed, browser smoke 25 passed and 3 skipped, sweep 271 passed and
  305 skipped. The fresh Lean proof record reported 145 accepted claims and reused evidence for all 44 rejected
  mutation controls. These are baseline counts, before the figure-pipeline repair and the standards work.
  Recheck the current branch and record with:
  ```sh
  git status --short --branch && git log -3 --oneline
  PYTHONPATH=tools/standard_audit/rust_proof python3 -c 'from pathlib import Path; import verify; print(verify.is_record_fresh(Path("dist/standard-audit/rust-proof.json")))'
  ```
- **Figure-pipeline repair: done, `f805b0b`.** Codex hit its usage limit mid-integration; Claude finished it.
  Python keeps the authored figure as `_figure_template` beside the filled one, for the checker only, and strips it
  before drawing (`check_answers.mjs` `forRendering`, `pack_file._forget_figure_templates`). Rust's evaluator
  records the JSON pointer of every picture field a check reads (`eval.rs` `Source`), and `words.rs`
  `read_picture` credits only the givens behind those fields; a list only counted (`len`) is recorded with a
  leading `#` and credits a given only where one placeholder filled the whole list. `Pack::from_loaded_json`
  takes the template off before the strict schema. Guides (`pack-format.md`, `math-engine.md`), the audit READMEs
  and CHANGELOG are updated. **Release at `f805b0b` passed** with only the NOTICE lint deselected: Rust 652,
  Python 2697 passed and 6 skipped, Node 1107, browser smoke 25 passed and 3 skipped, sweep 271 passed and 305
  skipped, Lean 145 claims accepted and all 44 mutation controls rejected; the record is fresh. The deselected
  lint still fails only on `reference/NOTICE.md:84` (standards session). Lines: engine code +266 −74, tests
  +169 −1, docs +21 −18, plugin copies +39 −10.
- **The cutover is complete.** Every check runs in the math engine's language. `checker = "js"` is refused. The
  JavaScript checker, sval and the Compute Engine are gone. Each item the move found is closed, apart from those
  in section 4; see `docs/cutover-parity.md`, section "Found at the cutover, and closed".
- **K–8 audit at the baseline:** all 298 K–8 Florida benchmarks are reviewed. Of the 278 linked benchmarks,
  five have generated lessons and 273 have packs with checked examples (90 fully checked, 183 mixed with rubrics).
  The other 20 are rubric-only. The 293 packs contain 1059 checked and 422 open problems. See
  `tests/test_standard_audit.py:83-84` and `tests/test_example_contract.py`. The historical queue under
  `~/.local/share/teacher-kit/k8-queue/` has 206 matching packs, but its status is obsolete and its
  `queue_tool.py` still imports the removed `as_js` helper. Use the checked-in fixtures and audit as authority.

## 2. Who owns what

- **Standards work is committed and pushed.** `reference/standards/`, `docs/standards-language-design.md`,
  `docs/k8-state-standards-engine-gaps.md` and both NOTICE copies are tracked; the repo lint passes and no lint
  needs deselecting. Phase 1 defaults are in design §7; Phase 2's choices in §4.
- **Phase 3 is next in the brief** (Python/data/docs, no proof unless v3 touches fingerprinted Rust): migrate
  samples, fixtures and bundled skills to `[cite]`; remove legacy fields in format version 3; make the map,
  verification matrix and audit framework-aware; add CA/MA reviewed rules only when reviewed examples exist.
  It competes with the K8-02..K8-10 engine gaps; see section 5 for the proposed order, which waits on the owner.
- **Gap ids that touch the engine:** K8-04 seeded random/simulation (`random(seed)`), K8-06 grade-8 advanced
  algebra (`.solvedFor` principal-root contract), plus the other K8 items in the gap register.
- **The engine session** owns `rust/`, `web/` (Tier 2 frozen), `src/`, `tools/`, `tests/`, guides in
  `reference/`, `docs/cutover-parity.md` and `CHANGELOG.md`. Never commit local-only files.
## 3. Decisions in force (the owner's)

- **A standard code is a citation.** It never reaches the engine and never decides admission, wording or a value
  (design brief, Phase 2). Requirements such as a required graph live in the audit's reviewed rules.
- **One check language.** Checks are written in the math engine's DSL, and `checker = "dsl"` may be left out. New
  fixtures go in the DSL only. The skill that teaches it is `math-engine`, with its guide in
  `reference/math-engine.md`.
- **Engine changes stay general.**
  - Fix a rule or a helper, never one fixture.
  - Reuse what is there, with no fixture names or branches.
  - Every DSL addition gets a general unit test, and every refusal is tested for what it tells the author to write.
  - Delete only tests that pinned quirks of the old JS checker.
- **Batch the engine work:** one WASM build and sync, one `check.py --release`, then push when it is green (if the
  instruction says so).
- **Rust replaces the checker, not page rendering.** `web/pages.js`, `figures.js`, `view.js`, `stage.js`,
  `lesson.js` and `app.js` stay JS. `web/core.js` keeps the page library and the typed grader.
- **Tiers** (`docs/architecture-tiers.md`, every step done):
  - Tier 1 is the teacher artifacts: pages, plans, sheets, lessons and stories. None of them carries runtime math.
    Lessons and stories declare `export const checked = {...}`, which is worked out by Rust at build.
  - Tier 2, answering on screen, is frozen: it lives in `web/onscreen.js` and `web/onscreen_draw.js`, loaded only
    with `--on-screen`. Don't expand or delete it without the owner.
  - The answer box grades in JS (`Core.gradeTyped`) and is off by default. `KIT_ANSWER_BOX=1` or
    `check.py --answer-box` switches it on.
  - Offline use is not required, so CDNs are fine.
- **The browser gate is a smoke test.** The full sweep runs only with `--sweep` or `--release`.
- **SymPy stays** as an independent test oracle until the 9–12 scope is settled.
- **One proof system:** Lean proves the Rust engine and the assistant calls it. No tool proves single examples.
  There is no Linux or hosted runner, so the proof runs on the Mac.
- **Sets written without braces stay accepted** (owner, 2026-12-18). The engine treats a set it built and an answer
  in any order as one kind of value, and the guide's own `response = { kind = "set" }` example states `"2"` with no
  braces. Requiring braces would need a mark on the value in about 78 places.
- **Not gaps, by design** (recorded on the cutover page):
  - sin x cot x ≠ cos x, √x · x^{3/2} ≠ x², and 1/tan x ≠ cot x, each where the left side has no value;
  - `log(0.1 + 0.2)` is exact, and 47 + 0·12 counts as writing 47 down;
  - `/` between polynomials refuses a remainder and points to `.div`;
  - 2r + πr is one term;
  - `rounded(given.x, …)` counts as work, and so does `7 / 5`, while `F(7, 5)` writes the answer down;
  - `.range()` and `.domain()` are not methods of a polynomial.
- **The seen-and-left items** below are recorded on the cutover page as left alone. Preserve the existing
  formula, root-search and presentation behavior unless the owner assigns that work.

## 4. Open items, by kind

| Kind | Item | Where it lives | Status |
|---|---|---|---|
| Waiting on purpose | `random(seed)`: the language has no random numbers, so a sampling problem states its sample in `given` | DSL builtins (`rust/crates/math-engine-dsl/src/eval.rs`) | Waits on K8-04. It must be bounded and give the same numbers on every device. |
| Contract decision | `Equation(P("x") ^ 2, P("y")).solvedFor("x")` gives the principal root for formulas | `math-engine-dsl/tests/classroom.rs:2100`, `math-engine-core/src/equation.rs:135` | Deliberately pinned principal-root semantics. Use `solve` for all real roots. Preserve this behavior pending an explicit owner decision on K8-06. |
| Performance | Rounding the zeros of a high-degree polynomial is slow where the Sturm sequence grows large | `math-engine-core/src/roots.rs`, `solver/factors.rs` | Left alone. Degree 16 is an algorithm threshold: root isolation counts by Descartes past it, and factoring switches strategy. Isolation continues beyond degree 16. |
| Presentation choice | `ln(3) / 0.2` prints ln 243 where a book may write 5 ln 3 | `math-engine-core/src/exact/display.rs:36` `log_argument` | Left alone: it follows the same rule as 3 ln 2 → ln 8. |
| Presentation choice | `sin(1 - x)` prints `\sin(-x + 1)`, the polynomial's own order | `function.rs` `as_built`, and the polynomial's LaTeX | Left alone. |
| Presentation choice | A growth rate of rate/100 prints `(\frac{1}{20})^{t}` | function writer | Left alone, a matter of taste (noted at `fae347c`). |
| Pipeline (closed, `f805b0b`) | Python replaces figure placeholders before checking, losing the authored dependency on `given`. A rectangle with `long=8`, `wide=7`, sides `["{given.long} cm", "{given.wide} cm", "", ""]` and check `F(split(figure.sides[0], " ")[0])*F(split(figure.sides[1], " ")[0])` gives 56 as authored. | `src/pack_file.py` → `src/check_answers.mjs` | Student build refuses with false unused-given doubts. `several_pack.toml` reads `given.long` and `given.wide` directly, so it misses this bug. Closed for problems, worked examples, parts, items files and quick checks; each has a regression test. |
| Pipeline (known, documented) | A lesson's dry run never calls back into a function handed to manim-web, so text shown from inside one is missed at build and stops the lesson at play. `S.words` drawn in a story's `draw()` is not read. | `src/check_answers.mjs` `readPlay`; `docs/architecture-tiers.md:58` | Stated in the guides as the author's job. |
| Audit reader (closed, `1b36282`) | `examples.py` read a fixture's codes from its TOML `benchmarks` key, v1 only | `tools/standard_audit/examples.py` `reports` | Reads resolved citations in either format version now. |
| Partly audited | DSL evaluator shortcuts that return a value no certified path produced: the 16 the spec listed are closed in `5c5a3f3` and pinned by `tests/certified_paths.rs`; never swept across the whole evaluator | `math-engine-dsl/src/eval.rs` and the core methods | The contract catches one per example. |
| Frozen (Tier 2) | The answer box does not read units outside the kit's table ("°C") | `web/core.js` grader | Frozen; needs the owner. |

## 5. Next steps

1. **Resume the review follow-up at item 3 above.** `db7ff46` and `1568e6c`
   are committed and not pushed; the push waits for the owner's word (the repo is public).
2. **If the owner asks for the left-alone items:** work in one batch from section 4.
   - For `solvedFor`, preserve the explicitly tested principal-root formula contract until the owner decides to change it.
   - The presentation items need an owner's call on which writing a book uses before you change them.
   - Prints are pinned in four places (section 6), so `grep` all of them before changing a writer.
3. **If K8-04 lands and the owner asks for `random(seed)`:** design it as a builtin.
   - Seeded and bounded, the same on every device, with exact results.
   - A general unit test, and a refusal that says what to write.
   - Document it in `reference/math-engine.md` and `reference/pack-format.md`.
   - Close the item on `docs/cutover-parity.md` (section "Still open, and waiting on purpose") and add a CHANGELOG bullet.
4. **Proposed order after Phase 2 (given to the owner 2026-12-19, awaiting decisions):**
   1. Housekeeping, docs/tests only: refresh the gap register (K8-01 closed, one-step bug gone), add MA-only and
      TX-only pack tests, make `examples.py` read resolved citations.
   2. Owner decisions that block engine work: curved measure proof or rubric (K8-05), quartile convention
      (K8-03), simulation by seeded helper or given data (K8-04).
   3. One engine/proof batch: K8-02 wire the already proved `check_simple_interest`/`check_compound_interest`
      as DSL helpers; K8-05 circle and curved-solid helpers with claims; K8-03 MAD, quartiles/IQR, outliers and
      mode claims; K8-08 two-way-table frequencies if scoped in. One WASM build, one release.
   4. Phase 3 item 1 for samples (pages byte-identical); fixtures stay v1 as the v1 regression set.
   5. Audit expansion together: K8-07 reader-judged practices/process (TX kind tagging), Phase 3 item 3 and
      K8-09 CA/MA/TX routes, once the capabilities exist.
   6. K8-06 (TX 2025 advanced courses) and K8-10 after the scope decision; Phase 3 item 2 (v3) last or deferred.
5. Keep the repo lint passing as the standards work evolves.

## 6. How to work here (pitfalls)

- **Repo rules (`AGENTS.md`):** run `python3 tools/check.py` before finishing, sync bundled skill copies with
  `python3 tools/sync_skills.py`, and use `--schema` on `src/pack_file.py` and `src/lesson_plan.py` for live schemas.
  `CONTRIBUTING.md` also calls for `python3 tools/check.py --browser` before committing and explains packaging.
  Engine-session operating practices: rebuild shipped WASM after relevant Rust edits with
  `CARGO_INCREMENTAL=0 python3 tools/build_wasm.py`, sync the copies, and use `CARGO_INCREMENTAL=0` for
  Rust gates. Avoid `cargo fmt`, which previously rewrote 94 files in this repo.
- **Lean-proved code** is `rust/crates/math-engine-core/src/school.rs` and `school/*.rs`. Never change it without
  the proof work.
- **Gates and timings:**
  - `check.py` takes about 3–4 minutes. `--browser` adds the 25-test smoke gate. `--sweep` adds the full browser
    sweep of 271 tests, about 3 minutes more.
  - `--release` runs everything plus the Lean proof when the record is stale. **Any change to a fingerprinted
    file makes the record stale**, and a release then takes about 40–45 minutes. The exact inputs are enumerated in
    `tools/standard_audit/rust_proof/verify.py` (`SOURCES`, `RUNTIME`, `fingerprints()`,
    `runtime_fingerprints()`). They include 25 translated Rust source files, selected Rust and JS runtime
    files, the shipped WASM, `verify.py`, `lean_checks.py`, `claims.py`, `comparator.json`, and the enumerated
    Lean modules. Runtime fingerprints do not extend the mathematical proof scope.
  - Never use `--if-stale` as a probe. Never edit a fingerprinted file while a proof runs. Run long gates in the
    background with the log in a temp file.
- **pytest:** system `python3` has no pytest. Run `uv run python -m pytest -m "not browser" -n auto --dist worksteal`,
  as `check.py` does.
- **Prints are pinned in four places:**
  - Rust tests, `rust/crates/*/tests/*.rs`, for example `book_prints.rs` and `finished_prints.rs`;
  - Node tests, `web/test/*.test.mjs`;
  - `tests/test_pack_file.py`;
  - the browser sweep, `tests/test_pages_in_browser.py`, which runs **only** with `--sweep` and `--release`. The
    first release after the cutover failed there.

  When a print changes, grep all four, and run `check.py --sweep` before the release.
- **Probe the engine** with `node src/math_engine.mjs try '<dsl expression>'`. It prints the value's kind and
  LaTeX. A value with no `show_as` prints its exact LaTeX (a rounded number shows as `\frac{93}{100}`); a pack that
  states decimals prints decimals.
- **Rule of the DSL lexer:** a backslash in a check's string comes only before `\`, `"` or `'`. Write
  `P("\\theta")` or `P("θ")`.
- **The old JS checker** is gone, but git still has it: `git show b00d267^:web/core.js`, and the old tests at
  `git show b00d267^:web/test/<file>`. Earlier sessions kept copies in Claude's scratchpad; assume those are gone.
- **Showing a change leaves pages alone:** build every `samples/*/pack.toml` page (and `plan.toml` where present)
  with `build_page.build` / `lesson_plan.build` before and after, pull the `kit-page` JSON (drop `citations`), and
  diff. Phase 1 and Phase 2 were both checked this way.
- **Staging:**
  - Use explicit paths only. Never `git add -A` or `-u`: it once staged `.firecrawl/` and the local docs.
  - In zsh an unquoted `$files` is not split into words, so write the list to a file and use `xargs git add --`.
  - Before every commit, scan `git diff --cached` for private details: the owner's email address and website
    domain, `/Users/`, `/private/tmp` and temp-folder names.
- **The repo is public.** A push publishes, so push only when the instruction says to (for example "push when the
  gate is green").
- **Commits:** one commit per batch, with a message saying what changed for an author. Report lines added and
  removed, split into engine code, tests and docs.
- **The owner's working style** (from Claude's memory, which Codex does not load):
  - "take a look" means review only, with no edits until they name what to build.
  - Close any gap the design can take in the same pass.
  - When one gap is found, map its whole class and offer the sweep.
  - The kit offers options and the teacher decides.
  - The kit gives the answer, the language model gives the steps.

## 7. Reference

- **Proof tooling:**
  - The toolchain is kept in `~/.local/share/teacher-kit/proof-tools`.
  - The record is at `dist/standard-audit/rust-proof.json` (untracked).
  - To run the proof alone: `python3 tools/standard_audit/rust_proof/reproduce_macos.py --keep --workers 4 --report dist/standard-audit/rust-proof.json`.
  - Filtered runs (`--module`, `--controls`) cannot stamp the record.
  - Not fingerprinted: `standards.py`, `examples.py`, `example_report.mjs`, `reviewed.py`, `tests/`, the Rust
    `tests/` folders, fixture packs, docs and `web/test/`.
- **Adding a K–8 pack:**
  1. Write `tests/fixtures/k8/<code>.toml` with `benchmarks = ["<code>"]` and at least 3 problems in 3 forms.
     Each checked problem needs a `cross_check` and `trap`. Each open problem uses `open = true` with
     `work`, `hints` and `look_for` criteria.
  2. Add a line per checked problem to `responses.tsv`, read only with the answer box on. Open problems have
     no typed responses.
  3. Set `bound`, `examples`, `rubric` and `remaining` as applicable in `tools/standard_audit/reviewed.py`.
     Bind only capabilities genuinely exercised by the checked examples. Put open problems only in `rubric`.
  4. Update `PACKS` for linked packs or `RUBRIC_PACKS` for entirely open packs in
     `tests/test_example_contract.py`, and adjust the counts in `tests/test_standard_audit.py` as warranted.
  5. Run `python3 tools/standard_audit/standards.py`, then `check.py --browser`.

  A number in a check must be stated in the problem or be 0, 1, 2 or a power of ten; mark any other with `known(n)`.
- **Capability bindings and remaining limits:**
  - `represent` has four actual bindings; percent and money have reviewed bindings too. Reading a written
    value alone remains silent in the certified trace.
  - An in-memory test using a true MA.8.NSO.1.5 pack with `keep(..., "scientific")` exercises
    `check_scientific`. The checked-in pack binds arithmetic only. Printing by itself is insufficient evidence
    for a formatting capability.
  - Respect proved windows, including `pow_i32` through 32, `format_scientific` through 64, `det` through 2×2,
    and 2-D coordinates only.
  - Graphs that a student must produce require reviewed evidence, such as a generated derivation or an open
    problem with a rubric.
- **Where the history is:**
  - `git log`, and `CHANGELOG.md` under Unreleased.
  - `docs/cutover-parity.md` for the whole cutover: what was closed in each pass, the decisions, and what was left.
  - `docs/architecture-tiers.md` for the tiers.
  - `tools/standard_audit/README.md` for the evidence contract.
  - Landmarks: pilot `7859b51`; K–8 reviewed through `bd90186`; tiers `8a86e45`…`2d21707`; rename to math-engine
    `435d73a`/`5494c6e`; one shared plugin copy `a2b8156`; cutover `0cfe5a0`…`42cfdb3`; figure pipeline `f805b0b`; standards catalogs `7d19c08`; Phase 1 `920064b`;
    Phase 2 `e628e19`.
- **Local-only, never commit:** `docs/handoff-claude.md` (this file), `docs/reviews/math-engine-proof-wiring-review.md`,
  `docs/specs/mcp.md`, `docs/reviews/code-reduction-review.md`, `.firecrawl/`, `dist/`.
- **Other agents' logs:** Antigravity keeps its logs in `~/.gemini/antigravity-cli`, and Codex keeps its session
  transcripts in `~/.codex/sessions`.

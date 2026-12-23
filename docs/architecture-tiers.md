# What the agent makes, in tiers

A teacher talks to the agent and gets artifacts: a page with a worksheet and its key, a sheet to hand out, a lesson plan, a lesson or a story. The commands and flags that build them are the agent's, not the teacher's. So the kit is cut into tiers by what those artifacts carry, and each tier is a block that sits on the ones inside it: an outer block uses an inner one, never the other way, and can be taken away without touching what is inside.

[tests/test_tiers.py](../tests/test_tiers.py) holds the kit to this map. Where an artifact does not keep to its tier yet, the test names it, with the step below that ends it.

## One-screen guide: flow, rule owners, and one traced example

```text
pack.toml / plan.toml
  │  v2 TOML, citations, local assets, privacy, versions, 70 figure checks
  ▼
Python: src/pack_file.py + src/pack_figures/ + src/lesson_plan.py   ◄── src/pack_rules.json
  │  engine JSON via pack_file.for_engine (_figure_template kept for provenance)
  ▼
Rust:   math-engine-schema → math-engine-dsl → math-engine-core     ◄── include_str!("pack_rules.json")
  │     CLI `math-engine` & WASM `math_engine.wasm`; math-engine-grader → `math_grader.wasm`
  ▼
Node:   src/check_answers.mjs → web/{core,figures,pages,view,themes}.js (build-time only)
  │
  ▼
HTML:   src/build_page.py → Tier 1 artifact (app.js, typeset.js, lesson.js/stage.js — zero engine/WASM)
                          └─ opt-in --on-screen → Tier 2 adds grader.js + onscreen.js + math_grader.wasm
```

| If you need to change… | Edit here | Then run |
|---|---|---|
| Shared finite vocabularies or engine-checked figure bounds (`answers_per_page`, `levels`, `forms`, `show_as`, `response_kinds`, `quartiles`, `dice`/`domino`/`beads`/`cube_train`/`whole_bounds`, `plan.layouts`) | [src/pack_rules.json](../src/pack_rules.json) | `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py`, `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli`, and `uv run python tools/sync_skills.py` |
| Authoring structure, TOML v2, citations, versions, local images, privacy | [src/pack_file.py](../src/pack_file.py), [src/lesson_plan.py](../src/lesson_plan.py), [src/shared.py](../src/shared.py) | `uv run python tools/sync_skills.py` |
| Render-only figure checks (`alt`, labels, geometry/data layouts) | [src/pack_figures/](../src/pack_figures/__init__.py) (`common`, `counting`, `measure`, `geometry`, `data`; one-way, never imports `pack_file`) | `uv run python tools/sync_skills.py` |
| Direct-JSON engine validation, DSL evaluation, exact math, typed grading | `rust/crates/math-engine-{schema,dsl,core,grader}` | `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py`, `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli`, and `uv run python tools/sync_skills.py` |
| SVG drawing, print pagination, playback, opt-in box UI | `web/{figures,pages,view,themes,app,lesson,stage,onscreen,grader}.js` (build-time helpers in `web/core.js`) | `uv run python tools/sync_skills.py` |
| Standards alignment, verification matrices, and proof exports | `tools/standard_audit/` and `tools/verification_matrix.py` | `CARGO_INCREMENTAL=0 uv run python tools/check.py` |

**Actual ownership & enum parity:**
- `src/pack_rules.json` is read directly at runtime/compile-time by Python (`shared.py:PACK_RULES`), JS (`check_answers.mjs` → `core.js` → `pages.js`/`themes.js`), and Rust (`verify.rs` via `include_str!` + `OnceLock` for `layout.answers_per_page`, `quartiles`, `plan.layouts`, and `figures.*`).
- Rust `types.rs` keeps compiled `serde` enums (`Level`, `Form`, `ShowAs`, `Response`, `Paper`, `CheckerKind`, `LetterKind`, `Strip`, `Orientation`, `WorkSpace`, `BookStyle`, `BookFrame`, `ArtPosition`) for type safety; a bidirectional unit test in `rust/crates/math-engine-schema/src/lib.rs` enforces exact parity against `src/pack_rules.json` (plus `layout.book_only_fields`).
- `validate_pack_schema` expands every version through the shared `with_version` helper used by `check_pack_with`, so native CLI `math-engine validate`, CLI `math-engine pack`, and WASM `checkPackJson` run the exact same version, figure, and placeholder checks.

**Traced example (`figures.dice` and `layout.answers_per_page`):**
1. Edit [src/pack_rules.json](../src/pack_rules.json) once (e.g. `figures.dice.max = 6`, `max_count = 6`, or `layout.answers_per_page = [4, 6, 9]`).
2. **Python** loads it once via `src/shared.py:PACK_RULES`: `src/pack_figures/counting.py` enforces dice bounds with author diagnostics, and `src/pack_file.py` enforces `answers_per_page` and emits live `--schema`.
3. **Rust** embeds `src/pack_rules.json` at compile time (`rust/crates/math-engine-schema/src/verify.rs`): rebuild WASM with `CARGO_INCREMENTAL=0 uv run python tools/build_wasm.py` (updates `web/wasm/math_engine.wasm` and `web/wasm/math_grader.wasm`) and the native CLI separately with `CARGO_INCREMENTAL=0 cargo build --manifest-path rust/Cargo.toml -p math-engine-cli` (updates `rust/target/debug/math-engine`). Direct JSON clients then reject `[0, 7]` dice or `answers_per_page = 5` at schema time instead of accepting an incidental sum.
4. **JS build** passes `PACK_RULES` from `src/check_answers.mjs` through `web/core.js` to `web/pages.js` (book pagination options and custom answers callback).
5. **Packaging & proofs** `tools/sync_skills.py` bundles `src/pack_rules.json`, `src/pack_figures/`, scripts, and WASM into `plugins/teacher-kit/`; `tools/standard_audit/rust_proof/verify.py` fingerprints `src/pack_rules.json` so `--release` knows when proof artifacts are stale.

## The tiers

| Tier | What it is | The rule |
|---|---|---|
| 0. The proved core | [school.rs](../rust/crates/math-engine-core/src/school.rs) and its 24 modules, which Lean proves ([the proofs](../tools/standard_audit/rust_proof/README.md)). | Nothing outside changes what is proved. |
| 1. What the agent makes for a teacher | The engine that checks a pack, the build that draws a page from it, and the artifacts: a teacher page, a printable student sheet, a book for young children, a lesson plan and its PDF, a worksheet PDF, a lesson, a story, and a simulation when there is one. | Every answer and every piece of math is worked out and checked when the artifact is built. The artifact carries no engine to work math out as it runs, and nothing that grades a typed answer. |
| 2. Optional, off by default, offered to no one | Answering on screen (`--on-screen`): a box for each problem that grades what a student types via the Rust/WASM typed grader ([math_grader.wasm](../web/wasm) + [grader.js](../web/grader.js)). | No skill offers it. The agent builds it only when asked. Nothing in tier 1 carries it or loads it. Its tests and the evidence it grades are off unless switched on (below). |
| 3. Not built | The artifact-viewer spike and moving the players to Rust. | Waits for the owner. |

## Where each piece lives

**Tier 1, the engine:** `math-engine-core`, `math-engine-dsl`, `math-engine-schema` and `math-engine-wasm` in [rust/crates](../rust/crates), built into [math_engine.wasm](../web/wasm), and its loaders [math_engine.mjs](../src/math_engine.mjs) and [math_engine_wasm.mjs](../src/math_engine_wasm.mjs).

**Tier 1, the build, which the agent runs:** [pack_file.py](../src/pack_file.py) reads a pack. [check_answers.mjs](../src/check_answers.mjs) checks it with the Rust engine and draws each tab with [view.js](../web/view.js), [pages.js](../web/pages.js), [figures.js](../web/figures.js) and [themes.js](../web/themes.js). [build_page.py](../src/build_page.py), [lesson_plan.py](../src/lesson_plan.py) and `tools/render_*_pdf.py` put the result into the artifact.

**Tier 1, the artifact as it opens:** [app.js](../web/app.js) switches its tabs and its language, and [typeset.js](../web/typeset.js) typesets its math. A lesson plays in [lesson.js](../web/lesson.js) and a story in [stage.js](../web/stage.js), each with the values its build worked out and only the texts its build read.

**Tier 2:** in `build_page.py`, the `on_screen` flag and what it puts in the page alone: the whole pack (`kit-pack`), the minimal self-contained Rust grader WASM (`kit-grader-wasm`, built from `math-engine-grader` / `math-engine-grader-wasm`), its shared adapter [grader.js](../web/grader.js), and [onscreen.js](../web/onscreen.js), which reads the box as the page runs (`labelTyped`, `entered`, `previewRay`, `answerTyped`) and fails closed to `cannotCheck` if the grader WASM is unavailable. No browser page carries `web/core.js`. [onscreen_draw.js](../web/onscreen_draw.js), which `check_answers.mjs` loads only for a pack built to answer on screen, draws the box (`box`, `lessonBox`), its styles, the steps and note of such a page, the words it says of a typed answer and the hints a wrong try shows. It plugs into `pages.js` through one hook (`answerOnScreen`), and `pages.js` and `view.js` ask that hook for a pack that wants a box (`Pages.onScreen(pack)`). Then the tests and audits that ask the box, all behind [the switch](#the-answer-box-switch):
- in [test_pilot_in_browser.py](../tests/test_pilot_in_browser.py), the 293 tests that build each reviewed pack to answer on screen and type answers into it: two in the browser gate, the rest in the browser sweep (its other 203, on the teacher's key, run with the box off: one in the gate, the rest in the sweep);
- in [examples.py](../tools/standard_audit/examples.py), the grades from [example_report.mjs](../tools/standard_audit/example_report.mjs): the key graded right, each trap not yet, and the answers in [responses.tsv](../tests/fixtures/k8/responses.tsv);
- in [verify_cases.mjs](../tools/verify_cases.mjs), the verification matrix's grades (California, Massachusetts and Texas cases, and the shared controls): the key taken, the wrong answer refused, and the other answers each case lists;
- the on-screen tests in `tests/test_pages_in_browser.py` (the check button and offline/fail-closed grader checks in the browser gate, the rest in the sweep), `tests/test_build_page.py`, `tests/test_example_contract.py` and `tests/test_verification_matrix.py`;
- the grading tests in [web/test](../web/test), which stay on: they are quick, and they test the Rust grader through `web/grader.js`.

**`response` is both.** The Rust checker holds the key to the form a problem asks for, which is tier 1. The Rust grader checking a typed answer against that form is tier 2.

### Ownership map and `web/core.js`

Responsibility boundaries across the codebase:
- **Rust** (`rust/crates/math-engine-*`) owns mathematical calculation, DSL execution, exact equivalence, typed student grading, requested-form checks, and Tier 0 proved school checkers (`school.rs` + `school/*.rs`).
- **Python** (`src/pack_file.py`, `src/pack_figures/`, `src/shared.py`, `src/lesson_plan.py`, `src/build_page.py`, `src/build_map.py`, `src/lookup.py`, `tools/`) owns authoring schemas, figure checks, catalog resolution, orchestration, PDF/page assembly, and audit/matrix provenance; shared finite vocabularies and bounded engine figure facts live once in [src/pack_rules.json](../src/pack_rules.json).
- **JavaScript** (`web/`) owns rendering, layout, interaction, and WASM adaptation:
  - Browser Tier 1 runtime: `app.js`, `typeset.js`, `lesson.js`, `stage.js`, `map.js`, `plan.js` (zero `KitCore`, zero WASM).
  - Browser Tier 2 opt-in (`--on-screen` only): `grader.js` (shared Rust/WASM adapter, fails closed to `null` -> `cannotCheck` with zero JS grading fallback) + `onscreen.js` + embedded `math_grader.wasm`.
  - Build-time rendering/authoring checks (Node VM only, never embedded in any browser page): `core.js`, `pages.js`, `view.js`, `figures.js`, `figures_dice.js`, `themes.js`, `onscreen_draw.js`.

[core.js](../web/core.js) is a build-time library (never embedded in any browser page) with 7 production callers (`src/math_engine.mjs`, `src/check_answers.mjs`, `web/pages.js`, `web/figures.js`, `web/view.js`, `web/stage.js` build-time `storyNotes`, and `tools/standard_audit/example_report.mjs`) and three justified build-time jobs:
- presentation formatting, pack localization/templating, and DSL report normalization (`show`, `tex`, `plainMath`, `segments`, `fill`, `fillFigure`, `inLanguage`, `partOf`, `givenIn`, `trapsOf`, `choicesOf`, `chosenLetters`, `acceptedRange`, `dslReportToResults`, `readNumber`, `readCoded`, `readItems`, `showItem`, `plainPack`, `marksIn`, `localMarks`, `fromLocal`, `labelMath`, `parseAnswer`, `formOf`, `itemsStated`);
- build-time figure geometry/plot/diagram layout and drawn-key consistency checks (`plot`, `geometry`, `diagram`, `tiles`, `gantt`, `drawnChecks`, `withDrawn`, using exact `F`/`P`/`root`/`PI` presentation arithmetic);
- build-time prose/LaTeX validation for worksheets, lessons, and stories (`typedWrong`, `texWrong`, `texDefined`).

It held the JavaScript checker until the cutover on 2026-12-17 ([how it took over](cutover-parity.md)), and the duplicate JavaScript typed grader plus dead legacy checker/matcher paths (`sameOne`, `sameFactored`, `fnLeftToDo`, `fnMatches`, `sameNotation`, `readNotation`, `sturmRow`, `*.prototype.matches`, etc.) until Rust (`math-engine-grader` -> `web/wasm/math_grader.wasm`) became the sole production grading authority and dead paths were removed. `tests/test_tiers.py` enforces that `web/core.js` contains no grader or legacy matcher, is never embedded in or imported by browser runtime scripts, keeps source/bundle parity, and fails closed without fallback when grader WASM is unavailable.

## What is not yet so

Nothing that `tests/test_tiers.py` lists: its `NOT_YET` is empty. Steps 2, 3 and 4 are done: a lesson and a story get their math when they are built, answering on screen is in files only its own page loads, and the gates ask the answer box only when it is switched on.

## The plan

**Step 1 (done):** this map, `tests/test_tiers.py`, and skills that do not offer answering on screen ([the lesson-pack skill](../components/math/skills/lesson-pack/SKILL.md); [the format guide](../reference/pack-format.md), A page for students, says it is built only when asked).

**Step 2 (done, 2026-12-17): lessons and stories get their math when they are built.** The owner confirmed the line for drawing first: arithmetic in pixels, easing, the camera and random motion is drawing, and stays in a player's code; exact arithmetic, writing a math value and claiming something true are math, and happen at build. What was built:

- A lesson or a story declares `export const checked = { values, facts }`. `check_answers.mjs` works each out with the Rust engine (`evalDsl`); a fact that is not true, or a value that cannot be worked out, stops the build.
- A story is run at build as before, and its math and captions read (`storyNotes`). A lesson is played through once with nothing drawn (`KitLesson.dryRun`, against a stand-in for manim-web), in each language the page shows, and each text it hands `k.tex`, `k.say` and `k.label` is read. A text made from where a shape landed comes out NaN in the dry run, and is refused.
- The page carries `values`, `facts` and `read`, every text the build read. As it plays, a lesson or a story shows only those texts: one made as it plays was never read, and stops it. The page carries no engine and no `core.js`: `build_page.py` adds the small grader WASM and adapter only for an `--on-screen` page.
- `lesson.js` has no `k.F`, `k.value`, `k.confirm` or run-time check; `stage.js` builds `makeKit(values)` with no `S.F` or `S.confirm`. `check_lesson_source` and `check_story_source` refuse them, and any `F(` call, and point to `checked`.
- The 12 sample lessons and stories, `tests/fixtures/example_story.js`, the tests, the animation guide and the story-lesson skill moved over. The lesson-pack and story-lesson skills now carry `math-engine.md`.

What the build does not read, and the guides ask of the author: a lesson's dry run hands manim-web a stand-in that never calls a function back, so a text shown from inside a function handed to a manim-web object is missed; as the page plays, that text was never read, and the lesson stops. A number a story draws in words in its picture (`S.words`) is not read, as before. The stage's header and the story-lesson skill ask that it be written in the story or come from `S.values`, and the samples do so.

A lesson or a story that needs what the Rust language lacks needs the language to grow, and that is a change to Rust: a full `check.py --release`.

**Step 3 (done, 2026-12-17): answering on screen in its own files.** What was built:

- [onscreen.js](../web/onscreen.js) holds what `app.js` had for answering on screen: naming each box, the ray a student's endpoint draws on a number line, reading a typed answer with the Rust/WASM grader (`web/grader.js`) against the key the build confirmed, the hints after a wrong try, and the events that start them. `app.js` reads no answer and no pack: where the page carries `onscreen.js`, it hands `KitOnScreen` the page's data and its own helpers, and tells it when a worksheet is in place. `build_page.py` adds the file, before `app.js`, only with `--on-screen`, as it adds the grader WASM, the grader adapter and the pack.
- [onscreen_draw.js](../web/onscreen_draw.js) holds what the build drew for it: the box `pages.js` drew under each answer, the box of a problem solved step by step, a problem's hints written for showing one at a time, the sheet's classes and its 21 lines of styles, and, from `view.js`, the steps and note of such a page and the 36 words a page said of a typed answer. `check_answers.mjs` loads it only for a pack built to answer on screen. A pack that asks for a box is not drawn without it.
- Every other page carries what it did, less those styles and words: about 11 KB a page. A page to answer on screen carries the same drawn page as before, with its one print rule for the box in a print block of its own.
- `tests/test_tiers.py` has no `NOT_YET` lines, counts the box's words among what a teacher's artifact may not carry, and holds the marks of answering on screen to its two files and the two lines that load them.

Taking answering on screen away now means deleting `onscreen.js` and `onscreen_draw.js`, the `on_screen` flag and what it adds in `build_page.py`, the line that loads the draw file in `check_answers.mjs`, the hook in `pages.js` and the places `view.js` asks it, the tests that ask the box, and the paragraph in the format guide.

**Step 4 (done): the gates.** The answer box is off unless switched on. On 2026-12-17 the owner cut the browser gate to a smoke test, since the Rust engine, Python and Node already check what each page shows: one built page of each artifact and of each family of drawing, a lesson and a story played through, the tier boundary as each page runs, a lesson and a story that stop at a text their build did not read, a page with no network and the layout checks; and, with the box on, the box on two reviewed packs and the check button on one. Every other page and pack, one test each, is the browser sweep (`pytest.mark.sweep`), which `check.py --sweep` and `--release` run.

## The answer box switch

The answer box is off by default. `KIT_ANSWER_BOX=1` turns it on, and `python3 tools/check.py --answer-box` sets it for every step, with or without `--browser` or `--release`. `check.py` also keeps it on if the variable is already set.

| | Off (the default) | On |
|---|---|---|
| The evidence a reviewed pack gives ([examples.py](../tools/standard_audit/examples.py)) | The Rust engine confirms every answer two ways with no doubt, each checked problem has a trap, the actions are covered and the check ran a proved checker of each bound capability. The Rust checker itself refuses a trap the key would take. No grade is asked, and `responses.tsv` is not read. | All of that, and the box takes each stated answer and each `also` answer, refuses each trap and each `avoid` answer, and a problem that asks for a form has a right value in another form among its `avoid` answers. Every checked problem needs a line in `responses.tsv`. |
| The verification matrix ([verify_cases.mjs](../tools/verify_cases.mjs)) | Each case passes when the Rust engine confirms its key, raises no doubt and refuses its wrong answer. | Also when the box takes its answer and its `also` answers and refuses its wrong answer and its `avoid` answers. |
| Tests marked `answer_box` | Skipped, each with the reason, so a run says how many it left out. | Run. |

What the switch changes, said plainly: with the box off, a benchmark's link no longer says anything about what a student would see typing on screen. It still says everything about the key: the answer is worked out by proved Rust code, two ways, with a trap. `responses.tsv` stays in the repository and is held to the packs again the moment the box is turned on. A pack added while the box is off may need its lines then.

## The owner's decisions

- **Offline** (2026-12-17): not needed. A page may load manim-web, roughjs and MathJax from jsDelivr and the Lexend font from Google as it opens.
- **The line for drawing** (2026-12-17): confirmed as above. Plain arithmetic in a player, in pixels, easing, the camera and random motion, is drawing and allowed; every number or claim a lesson or a story shows comes from what its build worked out and read.

## The proof record

The record fingerprints `rust/crates`, `src/pack_rules.json`, `web/core.js`, `web/grader.js`, `src/math_engine.mjs`, `src/math_engine_wasm.mjs`, `web/wasm/math_engine.wasm` and `web/wasm/math_grader.wasm`.

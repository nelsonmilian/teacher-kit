# What the agent makes, in tiers

A teacher talks to the agent and gets artifacts: a page with a worksheet and its key, a sheet to hand out, a lesson plan, a lesson or a story. The commands and flags that build them are the agent's, not the teacher's. So the kit is cut into tiers by what those artifacts carry, and each tier is a block that sits on the ones inside it: an outer block uses an inner one, never the other way, and can be taken away without touching what is inside.

[tests/test_tiers.py](../tests/test_tiers.py) holds the kit to this map. Where an artifact does not keep to its tier yet, the test names it, with the step below that ends it.

## The tiers

| Tier | What it is | The rule |
|---|---|---|
| 0. The proved core | [school.rs](../rust/crates/kit-math/src/school.rs) and its 24 modules, which Lean proves ([the proofs](../tools/standard_audit/rust_proof/README.md)). | Nothing outside changes what is proved. |
| 1. What the agent makes for a teacher | The engine that checks a pack, the build that draws a page from it, and the artifacts: a teacher page, a printable student sheet, a book for young children, a lesson plan and its PDF, a worksheet PDF, a lesson, a story, and a simulation when there is one. | Every answer and every piece of math is worked out and checked when the artifact is built. The artifact carries no engine to work math out as it runs, and nothing that grades a typed answer. |
| 2. Kept as it is, offered to no one | Answering on screen: a box for each problem that reads what a student types and says right or not yet. | No skill offers it. The agent builds it only when asked. Nothing in tier 1 carries it or loads it. Its tests and the evidence it grades are off unless switched on (below). |
| 3. Not built | A typed-answer grader in Rust, WebAssembly in the pages students use, a grader-only binary, the artifact-viewer spike, and moving the players to Rust. | Waits for the owner. |

## Where each piece lives

**Tier 1, the engine:** `kit-math`, `kit-dsl`, `kit-schema` and `kit-wasm` in [rust/crates](../rust/crates), built into [kit_check.wasm](../web/wasm), and its loaders [kit_check.mjs](../src/kit_check.mjs) and [kit_wasm.mjs](../src/kit_wasm.mjs).

**Tier 1, the build, which the agent runs:** [pack_file.py](../src/pack_file.py) reads a pack. [check_answers.mjs](../src/check_answers.mjs) checks it with the Rust engine and draws each tab with [view.js](../web/view.js), [pages.js](../web/pages.js), [figures.js](../web/figures.js) and [themes.js](../web/themes.js). [build_page.py](../src/build_page.py), [lesson_plan.py](../src/lesson_plan.py) and `tools/render_*_pdf.py` put the result into the artifact.

**Tier 1, the artifact as it opens:** [app.js](../web/app.js) switches its tabs and its language, and [typeset.js](../web/typeset.js) typesets its math. A lesson plays in [lesson.js](../web/lesson.js) and a story in [stage.js](../web/stage.js).

**Tier 2:** in `build_page.py`, the `on_screen` flag, the whole pack it puts in the page (`kit-pack`) and the engine it adds for it. In `app.js`, the answering block (`labelTyped`, `entered`, `previewRay`, `answerTyped`, lines ~108–200). In `pages.js`, the box it draws (`typedBox`, ~670–790 and 1072) and its styles (~1683). In `view.js`, its flag (line 142). Then the tests and audits that ask the box, all behind [the switch](#the-answer-box-switch):
- in [test_pilot_in_browser.py](../tests/test_pilot_in_browser.py), the 293 tests that build each reviewed pack to answer on screen and type answers into it (its other 203, on the teacher's key, stay on);
- in [examples.py](../tools/standard_audit/examples.py), the grades from [example_report.mjs](../tools/standard_audit/example_report.mjs): the key graded right, each trap not yet, and the answers in [responses.tsv](../tests/fixtures/k8/responses.tsv);
- in [verify_cases.mjs](../tools/verify_cases.mjs), the 9–12 matrix's grades: the key taken, the wrong answer refused, and the other answers each case lists;
- the on-screen tests in `tests/test_pages_in_browser.py`, `tests/test_build_page.py`, `tests/test_example_contract.py` and `tests/test_verification_matrix.py`;
- the grading tests in [web/test](../web/test), which stay on: they are quick, and they test `core.js`, which no one changes before the cutover.

**`response` is both.** The Rust checker holds the key to the form a problem asks for, which is tier 1. The box grading a typed answer by that form is tier 2.

### web/core.js

[core.js](../web/core.js) is one file with four jobs:
- the JavaScript checker, with its interpreter;
- the library the build draws and writes math with (`show`, `tex`, `plot`, `geometry`, `diagram`, `choicesOf`, `chosenLetters`, `acceptedRange`);
- the grader of a typed answer (`gradeTyped`, `gradeTypedIn`, `structuredFits`, `typedFits`);
- the engine the lesson and story players work math out with as they play.

At build time it is tier 1, and stays until the Rust engine takes over checking. The grader is tier 2. It is not split: no work is done on the JavaScript engine before the cutover, and the proof record fingerprints the file. Instead, `tests/test_tiers.py` lists who may call the grader.

## What is not yet so

1. **A lesson or a story carries the engine.** `build_page.py` adds `core.js` for a lesson, a story or answering on screen. As a lesson plays, it works with `k.F`, writes values with `k.value` (`core.tex`), and reads every string it shows with `core.typedWrong` and `core.texWrong`. A story gets `S.F` from `makeKit(core)`, and on every play reads its math and captions again with `storyNotes`, which the build has already done. Step 2 ends this.
2. **Every page drawn by `app.js` carries the answering block, inert.** With no pack in the page and no engine, it never runs. This covers a teacher page, a printable sheet, a book, a lesson and a story. Step 3 ends this.
3. **The gates no longer ask the box unless it is switched on** (below). Done: see the switch.

## The plan

**Step 1 (done):** this map, `tests/test_tiers.py`, and skills that do not offer answering on screen ([the lesson-pack skill](../components/math/skills/lesson-pack/SKILL.md); [the format guide](../reference/pack-format.md), A page for students, says it is built only when asked).

**Step 2: lessons and stories get their math when they are built.**

1. **What changes in the code:**
   - **The lesson or story declares its math as data**, which the build works out with the Rust engine through the existing `evalDsl`: `export const checked = { values: { three: ["3/10", "decimal"] }, facts: [["3/6 == 1/2", "3 of 6 bones is 1/2"]] }`. A fact that is false stops the build. The values reach the page as text, LaTeX and number, and the code reads `k.values.three` or `S.values.three`. The Rust engine already gives `3/6 == 1/2` as true, `3/10` shown as a decimal as 0.3, and `7/5` shown as a mixed number as 1 2/5.
   - **`check_answers.mjs`** reads `checked`. A story it already runs whole at build. A lesson it runs in a dry run against a stand-in for manim-web, to collect every string `k.tex`, `k.say` and `k.label` are handed and read them as the player reads them now. None of the sample lessons reads a measured size, which a dry run could not give. A lesson that cannot be run dry is refused.
   - **`lesson.js`** loses `opts.core`, `k.F`, `k.value`, `k.confirm` and its run-time check (`shows`), and gains `k.values` and the dry run.
   - **`stage.js`** builds `makeKit(values)` with no `F` or `confirm`, and no longer calls `storyNotes` as it plays. The build keeps calling it.
   - **`app.js`** hands a player `page.values` instead of `core`.
   - **`build_page.py`** adds `core.js` only for answering on screen. `check_lesson_source` and `check_story_source` refuse `F(`, `k.F`, `k.value`, `k.confirm`, `S.F` and `S.confirm`, and point to `checked`.
2. **What moves over:**
   - the 12 sample lessons and stories and `tests/fixtures/example_story.js`, about 85 lines that use `F`, most of them a fact asserted; then rebuild the sample site;
   - the tests: `tests/test_build_page.py`, `web/test/lesson.test.mjs`, `web/test/stage.test.mjs`, and the browser tests that play a lesson or a story;
   - the guides that teach `F` and `confirm`: `reference/animation-guide.md` and the story-lesson skill;
   - in `tests/test_tiers.py`, the step 2 lines of `NOT_YET` come out.
3. **What to watch:**
   - The rule is that nothing exact is worked out or asserted as an artifact plays. Arithmetic in pixels, easing and the camera is drawing, not math.
   - A lesson loses its check at run time, so a string built from the state of the animation would pass unread.
   - The agent learns from the samples and the guide, so they move together.
   - If a lesson needs what the Rust language lacks (it refuses `==` between written fractions, and arithmetic on them), that is a change to Rust and needs a full `check.py --release`.

**Step 3: answering on screen in its own files.** The answering block of `app.js` moves to `web/onscreen.js`, and the box `pages.js` draws, with its styles, to a hook only an on-screen page loads. `build_page.py` adds them only with `--on-screen`. Taking answering on screen away then means deleting those files, the flag, the tests that ask the box, and the paragraph in the format guide. The step 3 lines of `NOT_YET` come out.

**Step 4 (done): the gates.** The answer box is off unless switched on.

## The answer box switch

The answer box is off by default. `KIT_ANSWER_BOX=1` turns it on, and `python3 tools/check.py --answer-box` sets it for every step, with or without `--browser` or `--release`. `check.py` also keeps it on if the variable is already set.

| | Off (the default) | On |
|---|---|---|
| The evidence a reviewed pack gives ([examples.py](../tools/standard_audit/examples.py)) | The Rust engine confirms every answer two ways with no doubt, each checked problem has a trap, the actions are covered and the check ran a proved checker of each bound capability. The Rust checker itself refuses a trap the key would take. No grade is asked, and `responses.tsv` is not read. | All of that, and the box takes each stated answer and each `also` answer, refuses each trap and each `avoid` answer, and a problem that asks for a form has a right value in another form among its `avoid` answers. Every checked problem needs a line in `responses.tsv`. |
| The 9–12 matrix ([verify_cases.mjs](../tools/verify_cases.mjs)) | Each case passes when both engines confirm its key, raise no doubt and refuse its wrong answer. | Also when the box takes its answer and its `also` answers and refuses its wrong answer and its `avoid` answers. |
| Tests marked `answer_box` | Skipped, each with the reason, so a run says how many it left out. | Run. |

What the switch changes, said plainly: with the box off, a benchmark's link no longer says anything about what a student would see typing on screen. It still says everything about the key: the answer is worked out by proved Rust code, two ways, with a trap. `responses.tsv` stays in the repository and is held to the packs again the moment the box is turned on. A pack added while the box is off may need its lines then.

## Open questions for the owner

- **Offline.** Decided: not needed. A page may load manim-web, roughjs and MathJax from jsDelivr and the Lexend font from Google as it opens.
- **The line for drawing.** Confirm that plain arithmetic in a player, in pixels, easing and the camera, is drawing and allowed, before step 2 starts.

## The proof record

The record fingerprints `rust/crates`, `web/core.js`, `src/kit_check.mjs`, `src/kit_wasm.mjs` and `web/wasm/kit_check.wasm`. Steps 1, 2 and 3 touch none of them, unless step 2 needs the Rust language to grow.

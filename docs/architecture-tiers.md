# What the agent makes, in tiers

A teacher talks to the agent and gets artifacts: a page with a worksheet and its key, a sheet to hand out, a lesson plan, a lesson or a story. The commands and flags that build them are the agent's, not the teacher's. So the kit is cut into tiers by what those artifacts carry, and each tier is a block that sits on the ones inside it: an outer block uses an inner one, never the other way, and can be taken away without touching what is inside.

[tests/test_tiers.py](../tests/test_tiers.py) holds the kit to this map. Where an artifact does not keep to its tier yet, the test names it, with the step below that ends it.

## The tiers

| Tier | What it is | The rule |
|---|---|---|
| 0. The proved core | [school.rs](../rust/crates/math-engine-core/src/school.rs) and its 24 modules, which Lean proves ([the proofs](../tools/standard_audit/rust_proof/README.md)). | Nothing outside changes what is proved. |
| 1. What the agent makes for a teacher | The engine that checks a pack, the build that draws a page from it, and the artifacts: a teacher page, a printable student sheet, a book for young children, a lesson plan and its PDF, a worksheet PDF, a lesson, a story, and a simulation when there is one. | Every answer and every piece of math is worked out and checked when the artifact is built. The artifact carries no engine to work math out as it runs, and nothing that grades a typed answer. |
| 2. Kept as it is, offered to no one | Answering on screen: a box for each problem that reads what a student types and says right or not yet. | No skill offers it. The agent builds it only when asked. Nothing in tier 1 carries it or loads it. Its tests and the evidence it grades are off unless switched on (below). |
| 3. Not built | A typed-answer grader in Rust, WebAssembly in the pages students use, a grader-only binary, the artifact-viewer spike, and moving the players to Rust. | Waits for the owner. |

## Where each piece lives

**Tier 1, the engine:** `math-engine-core`, `math-engine-dsl`, `math-engine-schema` and `math-engine-wasm` in [rust/crates](../rust/crates), built into [math_engine.wasm](../web/wasm), and its loaders [math_engine.mjs](../src/math_engine.mjs) and [math_engine_wasm.mjs](../src/math_engine_wasm.mjs).

**Tier 1, the build, which the agent runs:** [pack_file.py](../src/pack_file.py) reads a pack. [check_answers.mjs](../src/check_answers.mjs) checks it with the Rust engine and draws each tab with [view.js](../web/view.js), [pages.js](../web/pages.js), [figures.js](../web/figures.js) and [themes.js](../web/themes.js). [build_page.py](../src/build_page.py), [lesson_plan.py](../src/lesson_plan.py) and `tools/render_*_pdf.py` put the result into the artifact.

**Tier 1, the artifact as it opens:** [app.js](../web/app.js) switches its tabs and its language, and [typeset.js](../web/typeset.js) typesets its math. A lesson plays in [lesson.js](../web/lesson.js) and a story in [stage.js](../web/stage.js), each with the values its build worked out and only the texts its build read.

**Tier 2:** in `build_page.py`, the `on_screen` flag and what it puts in the page alone: the whole pack (`kit-pack`), the engine and [onscreen.js](../web/onscreen.js), which reads the box as the page runs (`labelTyped`, `entered`, `previewRay`, `answerTyped`). [onscreen_draw.js](../web/onscreen_draw.js), which `check_answers.mjs` loads only for a pack built to answer on screen, draws the box (`box`, `lessonBox`), its styles, the steps and note of such a page, the words it says of a typed answer and the hints a wrong try shows. It plugs into `pages.js` through one hook (`answerOnScreen`), and `pages.js` and `view.js` ask that hook for a pack that wants a box (`Pages.onScreen(pack)`). Then the tests and audits that ask the box, all behind [the switch](#the-answer-box-switch):
- in [test_pilot_in_browser.py](../tests/test_pilot_in_browser.py), the 293 tests that build each reviewed pack to answer on screen and type answers into it: two in the browser gate, the rest in the browser sweep (its other 203, on the teacher's key, run with the box off: one in the gate, the rest in the sweep);
- in [examples.py](../tools/standard_audit/examples.py), the grades from [example_report.mjs](../tools/standard_audit/example_report.mjs): the key graded right, each trap not yet, and the answers in [responses.tsv](../tests/fixtures/k8/responses.tsv);
- in [verify_cases.mjs](../tools/verify_cases.mjs), the 9–12 matrix's grades: the key taken, the wrong answer refused, and the other answers each case lists;
- the on-screen tests in `tests/test_pages_in_browser.py` (the check button on one pack in the browser gate, the rest in the sweep), `tests/test_build_page.py`, `tests/test_example_contract.py` and `tests/test_verification_matrix.py`;
- the grading tests in [web/test](../web/test), which stay on: they are quick, and they test the grader in `core.js`.

**`response` is both.** The Rust checker holds the key to the form a problem asks for, which is tier 1. The box grading a typed answer by that form is tier 2.

### web/core.js

[core.js](../web/core.js) is one file with three jobs:
- the library the build draws and writes math with (`show`, `tex`, `plot`, `geometry`, `diagram`, `choicesOf`, `chosenLetters`, `acceptedRange`), and the checks a drawn key makes of its own picture (`drawnChecks`);
- the grader of a typed answer (`gradeTyped`, `gradeTypedIn`, `structuredFits`, `typedFits`);
- the reader of what a lesson or a story shows (`typedWrong`, `texWrong`), which the build runs on every text a lesson or a story would show. Until step 2 the players ran it as they played; now no page carries it but one to answer on screen.

It held the JavaScript checker too, with its interpreter, until the cutover on 2026-12-17: since then the Rust engine checks every pack ([how it took over](cutover-parity.md)). At build time the file is tier 1; the grader is tier 2. It is not split, and the proof record fingerprints the file. Instead, `tests/test_tiers.py` lists who may call the grader.

## What is not yet so

Nothing that `tests/test_tiers.py` lists: its `NOT_YET` is empty. Steps 2, 3 and 4 are done: a lesson and a story get their math when they are built, answering on screen is in files only its own page loads, and the gates ask the answer box only when it is switched on.

## The plan

**Step 1 (done):** this map, `tests/test_tiers.py`, and skills that do not offer answering on screen ([the lesson-pack skill](../components/math/skills/lesson-pack/SKILL.md); [the format guide](../reference/pack-format.md), A page for students, says it is built only when asked).

**Step 2 (done, 2026-12-17): lessons and stories get their math when they are built.** The owner confirmed the line for drawing first: arithmetic in pixels, easing, the camera and random motion is drawing, and stays in a player's code; exact arithmetic, writing a math value and claiming something true are math, and happen at build. What was built:

- A lesson or a story declares `export const checked = { values, facts }`. `check_answers.mjs` works each out with the Rust engine (`evalDsl`); a fact that is not true, or a value that cannot be worked out, stops the build.
- A story is run at build as before, and its math and captions read (`storyNotes`). A lesson is played through once with nothing drawn (`KitLesson.dryRun`, against a stand-in for manim-web), in each language the page shows, and each text it hands `k.tex`, `k.say` and `k.label` is read. A text made from where a shape landed comes out NaN in the dry run, and is refused.
- The page carries `values`, `facts` and `read`, every text the build read. As it plays, a lesson or a story shows only those texts: one made as it plays was never read, and stops it. The page carries no engine: `build_page.py` adds `core.js` only for answering on screen.
- `lesson.js` has no `k.F`, `k.value`, `k.confirm` or run-time check; `stage.js` builds `makeKit(values)` with no `S.F` or `S.confirm`. `check_lesson_source` and `check_story_source` refuse them, and any `F(` call, and point to `checked`.
- The 12 sample lessons and stories, `tests/fixtures/example_story.js`, the tests, the animation guide and the story-lesson skill moved over. The lesson-pack and story-lesson skills now carry `math-engine.md`.

What the build does not read, and the guides ask of the author: a lesson's dry run hands manim-web a stand-in that never calls a function back, so a text shown from inside a function handed to a manim-web object is missed; as the page plays, that text was never read, and the lesson stops. A number a story draws in words in its picture (`S.words`) is not read, as before. The stage's header and the story-lesson skill ask that it be written in the story or come from `S.values`, and the samples do so.

A lesson or a story that needs what the Rust language lacks needs the language to grow, and that is a change to Rust: a full `check.py --release`.

**Step 3 (done, 2026-12-17): answering on screen in its own files.** What was built:

- [onscreen.js](../web/onscreen.js) holds what `app.js` had for answering on screen: naming each box, the ray a student's endpoint draws on a number line, reading a typed answer with `core.js` against the key the build confirmed, the hints after a wrong try, and the events that start them. `app.js` reads no answer and no pack: where the page carries `onscreen.js`, it hands `KitOnScreen` the page's data and its own helpers, and tells it when a worksheet is in place. `build_page.py` adds the file, before `app.js`, only with `--on-screen`, as it adds the engine and the pack.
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
| The 9–12 matrix ([verify_cases.mjs](../tools/verify_cases.mjs)) | Each case passes when the Rust engine confirms its key, raises no doubt and refuses its wrong answer. | Also when the box takes its answer and its `also` answers and refuses its wrong answer and its `avoid` answers. |
| Tests marked `answer_box` | Skipped, each with the reason, so a run says how many it left out. | Run. |

What the switch changes, said plainly: with the box off, a benchmark's link no longer says anything about what a student would see typing on screen. It still says everything about the key: the answer is worked out by proved Rust code, two ways, with a trap. `responses.tsv` stays in the repository and is held to the packs again the moment the box is turned on. A pack added while the box is off may need its lines then.

## The owner's decisions

- **Offline** (2026-12-17): not needed. A page may load manim-web, roughjs and MathJax from jsDelivr and the Lexend font from Google as it opens.
- **The line for drawing** (2026-12-17): confirmed as above. Plain arithmetic in a player, in pixels, easing, the camera and random motion, is drawing and allowed; every number or claim a lesson or a story shows comes from what its build worked out and read.

## The proof record

The record fingerprints `rust/crates`, `web/core.js`, `src/math_engine.mjs`, `src/math_engine_wasm.mjs` and `web/wasm/math_engine.wasm`. Steps 1, 2 and 3 touch none of them: step 2 used the Rust language as it is.

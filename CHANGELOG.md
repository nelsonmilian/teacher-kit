# Changelog

## 0.21.0

- The standards data now starts at kindergarten. Florida's 75 benchmarks for kindergarten, grade 1 and grade 2 are in the reference, each with a one-line description in our own words and its page in the official document, so the kit now holds all 640 from kindergarten through high school.
- The Standards Map has a column each for kindergarten, grade 1 and grade 2. Florida's links between benchmarks now come from fourteen instructional guides, kindergarten included, so a standard's chain can be followed back to where it starts.
- The topics, with what each builds on and the mistakes children commonly make, now reach down to age 5: 583 topics, up from 543. All but one of the new benchmarks are matched to topics for their ages.
- `lookup.py benchmark WORDS --grade K` narrows a search to kindergarten. A pack or a plan can name a kindergarten to grade 2 benchmark, and one with `grade = "K"` prints “Kindergarten content”. A pack or plan in a language the kit does not ship gives that word, `kindergarten`, only when it is for kindergarten.
- Worksheets are still designed for grade 3 and up. Pictures and a layout for young children are not built yet.

## 0.20.0

- Worksheets and answer keys can draw more pictures from a problem's numbers: a number line with points and hops, a strip diagram, a fraction shaded on bars or circles, a table, and a flat shape with labelled sides, dashed lines and a grid of unit squares to count. A narrow picture sits beside the space to work in and a wide one above it. Words on a picture can be given in each of the pack's languages.
- The answer key can draw the finished picture, `key_figure`: the bars shaded, the table filled in, the hop's landing marked. Where its labels have `{}`, the key prints the answer the program worked out, so the picture cannot disagree with the key.
- The answer key now shows how each problem is solved. Every problem with an answer has a solution in numbered steps, `[problem.solution]`, printed under its hints. Its last step ends on `{}`, where the key prints the checked answer, so a solution cannot end on a different one. The steps before the answer are written by the assistant and are not checked by a program, and the key says so. A pack without solutions is refused: a pack made with an earlier version needs one added to each problem, and `solution` is now a list of steps, not one line of text. Every sample has them.
- A problem can be open: one that asks for an explanation, a drawing or an example. It has no answer for a program to work out. The worksheet gives it more room, the key prints what to look for and says that no program checked it, and the checks list it as open without counting it as a confirmed answer.
- A problem can show a solution on the sheet, to study, to finish where it has blanks, or to correct where it has a mistake. The key can print it finished, `key_steps`: every blank filled in, or the mistake put right.
- A pack can say `example = false` for a sheet where students try a problem before being shown how. A pack that only forgets its worked example is still refused.
- Added a guide to kinds of sheet, `reference/worksheet-types.md`: what each is, when it fits, what studies found and with whom, and what the kit makes today. The `lesson-pack` skill offers them when a teacher asks for something other than practice on one gap, and leaves the choice with the teacher.
- Added a grade 6 sample, a sheet for trying triangle area on a grid before the formula is taught, and pictures in the fractions and ratios samples.

## 0.19.0

- Animated lessons can show solids: a box, a cube, a prism, a cylinder, a cone, a sphere, and a box built from unit cubes. The player lights the stage so their faces show.
- Animated lessons can move the view. `k.zoom` shows one place bigger, moves along at that size, and goes back to the whole stage. A lesson that is played again starts from the whole stage.
- The animation guide lists the pictures and motions that have been tried in the player, what each one suits, and what to leave out, so that lessons on different ideas do not look alike.
- Added a pictured menu of those options for teachers, [What an animated lesson can show](docs/animation-menu/README.md), with a picture or a short clip of each. `python3 tools/build_menu.py` records it from the guide's tables.

## 0.18.1

- Narrowed the descriptions that decide when the Standards Map and setup check skills are used.
- The README opens with the two teaching interviews, and the math details moved to a new math guide, `components/math/README.md`.
- Removed the README's instructions for a private repository.

## 0.18.0

- Worksheets and answer keys can draw a box beside the space to work in. A pack gives the measurements, such as `figure = { box = [5, 2, 3] }`, and says whether to show all its unit cubes, one layer or none. A height of `"?"` is drawn open, so the answer cannot be measured off the page.
- Animated lessons can draw shader pictures. `k.shader` draws a picture from the lesson's numbers, under its shapes and words, and `k.tween` moves those numbers. A shader that does not compile stops the lesson and says why.
- Added a grade 5 volume sample. A box fills with unit cubes layer by layer, and its worksheet and key draw the boxes.

## 0.17.0

- Added two shared teacher interviews. `create-lesson` guides a first introduction and `create-enrichment` builds a follow-up for a specific sticking point.
- Added a beginner decimals animation and practice sheet. Learners connect equal strips to tenths, read a decimal from a picture, and draw a picture for a decimal.

## 0.16.0

- Added Codex marketplace installation for the same eight skills available in Claude.

- Renamed the plugin and marketplace to Teacher Kit. The seven teaching skills form its first subject component, Math. The environment check is shared across the kit.

- The browser tests run in one pinned build of chrome-headless-shell (158.0.8127.107), installed once with
  `python3 tools/get_chrome.py` into `.cache/chrome`, which is never committed. It works the same on macOS and Linux
  with no Chrome installed, and starts in about half a second where the Chrome app took eight. The browser suite now
  takes about a minute instead of five. `KIT_CHROME` still picks another browser. Without a browser the tests fail
  and say how to get one, instead of being skipped.

## 0.15.2

- The paper look draws about five times faster. The grain pattern is made once per canvas instead of once per shape
  every frame; the grain is laid by filling the shape's path again instead of clipping to it (the same pixels); and
  pieces smaller than 24 px, such as grass blades and petals, get no grain, which on them was a few specks no one
  could see. The multiplication-garden page, which draws hundreds of such pieces, now plays through its browser test
  in about 14 seconds instead of 35-47. That test had failed once under the load of a full run.
- The plugin's description, shown when installing, describes the toolkit as it is: any language, the answer key
  checked by code, lesson plans and the standards map, and an animated or story lesson only when wanted.
- The README's test section is headed "For developers" and says teachers never run the tests.

## 0.15.1

- The key shows a trap's answer in the problem's own form: a mixed-number problem's trap reads 1 5/7, not 12/7.

## 0.15.0

- Traps. A problem can carry a `trap`: code that works out the answer a student with the gap would give, the way
  they would. The page runs it with the other checks and refuses a trap that gives the right answer, since that
  problem could not show the gap. The key prints what each trap gives under the right answer ("The gap gives: 19"),
  and `check_answers.mjs` and the Checks tab show it too. A pack aimed at a gap (one with `[focus]`) needs at least
  two problems with a trap.
- Forms. Every problem names its `form`: `direct`, `missing`, `backwards`, `compare`, `mistake`, `always`, `cases`,
  `most` or `pattern`. A set uses at least three different forms (one per problem when it has fewer than three). The
  Checks tab lists each problem's form.
- A pack aimed at a gap has at least one `practice`, one `stretch` and one `challenge` problem. A challenge set leaves
  out `[focus]` and may be all `challenge`.
- The lesson-pack skill asks how many problems and what mix, offering six (three, two, one) as the default. The
  challenge-set skill names each problem's twist as its form.
- The samples carry forms and traps. Four problems were rewritten so each sample asks its idea in at least three
  forms: the dino-dig painting problem now has a missing part, the ribbon problem is worked backwards, Marco and
  Ana's sunflowers are compared, and the school-hall chairs are compared with the 400 people coming.
- The pack guide's example has three problems, one per level, and sections on the mix, the forms and traps.
- The words a sheet prints gain `trap` ("The gap gives" / "El error da"); a pack in another language gives it in
  `[words.<code>]`.

## 0.14.0

- Any language, not English and Spanish together. A pack, a story, an animated lesson and a lesson plan are written in
  the language the students read, named by its code in `langs` (`["en"]`, `["ht"]`, `["pt"]`, ...). One language is
  the default; two side by side remain possible for a student learning English. A pack without `langs` is English.
- The words a sheet prints itself (Name, Date, Answer, Hint, the level names) ship in English and Spanish; for any
  other language the pack gives them in `[words.<code>]`, and `pack_file.py` lists any that are missing. Lesson plans
  work the same way, including the names of the method, the phases and the practices they use.
- The page builds its language buttons from the pack: none for one language; each language and both, for two.
  `--lang` takes any of the pack's codes, or `both`.
- Animated lessons: `k.say` and `k.label` take one text per pack language, in `langs` order. Story beats carry a
  caption per language code, and `draw` (and now `S.lang`) gets the code of the language drawn in the picture. This
  also fixes the multiplication-garden story, whose "6 in each row" stayed English on Spanish pages.
- Custom themes are named in the pack's own languages. The Standards Map asks, in a text box, what language the
  students read.
- The skills ask what language the students read, and say which languages no fluent speaker has read yet. The guides'
  examples and all the samples are in English alone.

## 0.13.2

- The MIT licence now travels with the plugin: `plugins/math-challenge-kit/LICENSE` is a copy of the repository's,
  and every skill declares `license: MIT` in its header (pointing to `reference/NOTICE.md` for the data's own
  licences). Tests hold both to the repository's licence.
- README rewritten around the kit as a toolkit, with sections for lesson plans and the Standards Map, corrected
  facts (565 benchmark codes; stories typeset by MathJax; no hosted CI; the sample site is not published) and
  credits for the two adapted skills. The opening picture is a fresh worksheet; the old lesson picture is removed.

## 0.13.1

- The kit is a toolkit: an animated lesson is made only when the teacher wants one. The lesson-pack skill now makes a
  worksheet and key by default and asks once whether to add an animated lesson. The lesson-plan skill recommends
  materials the lesson needs on its own (the board, paper, objects) and adds a kit page only if the teacher says yes.
- The sample trigonometry plan no longer depends on the animation: it uses cut-out 3-4-5, 6-8-10 and 9-12-15
  triangles.
- A browser test for the default pack page: worksheet and key, no lesson.

## 0.13.0

- A new skill, **lesson-plan**. It interviews the teacher in rounds: each round asks every decision that is ready
  (whose own prerequisites are settled), numbered, with a recommended answer, so "yes" accepts it. Claude looks up
  facts itself and asks only for decisions, and writes nothing until the teacher confirms the lesson. The interview is
  adapted from Matt Pocock's `grilling` skill (MIT).
- Five teaching methods to choose from, with when each fits and its sources (`reference/teaching-methods.md`):
  explicit instruction (Rosenshine 2012), worked examples (What Works Clearinghouse algebra guide), problem first then
  discuss (Sinha & Kapur 2021; Smith & Stein's five practices), Socratic tutoring (adapted from Jane Street's
  `socratic-tutor` skill, MIT) and concrete, pictures, symbols.
- `lesson_plan.py` checks a plan (the minutes add up, the steps follow the method's order, Socratic tutoring is for one
  student or a small group and starts with a diagnostic, the benchmarks and Florida's thinking practices are real, every
  text is in each language listed, nothing identifies a student) and builds a printable page. The plan's quick check is
  worked out by code when the page opens, and by `check_answers.mjs --plan`.
- `lookup.py links CODE` gives what a benchmark builds on and leads to, from Florida's instructional guides.
- The answer-check runner moved from `web/app.js` to `web/checks.js`, so pack pages and plan pages share it.
- Sample: a 45-minute Socratic plan for one student starting trigonometry, using the animated lesson.

## 0.12.0

- A new sample, *A first look at trigonometry* (high school, MA.912.T.1.1), an animated manim-web lesson for someone
  who has never met trigonometry. It names the sides of a right triangle from an angle θ, shows that a triangle twice
  as big with the same angle gives the same comparison (6/10 = 3/5), names sine, cosine and tangent, changes the angle
  to show the ratios change with it, and uses tangent to find a ramp's height.

## 0.11.0

- A new sample, *How tall is the tree?* (high school, MA.912.T.1.1 and MA.912.T.1.2): a stick and an oak cast
  shadows at the same sun angle, so their right triangles have the same shape. The oak's height comes from the
  stick's ratio, the ratio gets its name (tan θ), sine and cosine follow from the sunbeam, and when the sun sinks the
  angle and the ratio change together. Every ratio is exact (a 3-4-5 triangle).
- High school content is called high school on the page and the worksheet, not "grade 912".

## 0.10.0

- **Math is typeset by MathJax** (3.2.2, Apache 2.0, from jsdelivr) on the worksheet, the answer key and in story
  lessons, instead of manim-web's typesetter. `\color` now works, so part of a fraction can carry its own colour, and
  a story page no longer loads manim-web (3 MB) at all. Animated lessons still run on manim-web.

## 0.9.1

- Story text is big enough to read: the layout check reports words and math too small where they land on screen,
  math can drop the fraction-height strut so whole numbers fill their height, and the chalkboard sample is re-laid out.
- Fixed: chalk math was skipped by the layout check after its grain was lightened.

## 0.9.0

- **People in ink:** `S.walker` draws a person in the line-art way who walks at their own speed with planted feet
  (a gait solver ported from line-art-animation, MIT), stops, breathes, and can point at what they face.
- **A chalkboard that writes itself:** a slate board, and chalk lines, fills, words and math that can be drawn
  part-way, after anidoodle's chalkboard style. Chalk works in any look, and `chalk` is also a look of its own.
- A new sample, *Multiplying by parts* (grade 4): a teacher walks to the board, where 23 × 4 = 812 is shown far too
  big by an estimate, then worked out with an area model as 80 + 12 = 92.

## 0.8.0

- **Looks for story lessons:** the same story drawn flat, as a hand-drawn sketch (Rough.js) or in cut paper. A story
  names the look it opens in, and the teacher can switch looks on the page while it plays. Words and math are never
  restyled.
- A new sample, *Rows of plants* (grade 3, multiplying equal rows), told in a garden seen from above: 4 rows of 6
  counted by sixes, 6 + 6 + 6 + 6 turning into 4 × 6, and the same garden counted by columns as 6 × 4.

## 0.7.0

- **Story lessons,** a new skill (`story-lesson`). The lesson is told in the student's world as a living scene:
  ambient motion that never stops, a camera that pushes, glides and pulls out, one colour per idea, and the math
  landing on things in the world. Every number is checked before it is shown. It plays in the Lesson tab of the
  usual page, beside the worksheet and the key.
- The story stage checks every story before it plays: no step may stand still, and no word or piece of math may
  sit on top of another or be cut by the edge of the picture while at rest.
- A new sample, *Dino dig* (grade 5, adding fractions with different denominators), with a story lesson.
- Lesson labels measure the room below their letters in the browser drawing them, so no browser cuts the bottoms
  off g, j, p, q and y.

## 0.6.0

The first version packaged for use.

- **Standards Map.** A card for every Florida B.E.S.T. math standard from grade 3 through high school,
  each with a short description and a link to its page in Florida's official document. A Connections
  view shows how the standards build on one another, from Florida's own Instructional Guides; choosing
  a standard lights up everything it rests on and everything it opens up.
- **Themes for any interest.** A pack can set its own name, colours, title font, picture, strip and
  level names. American football and soccer are ready-made examples.
- **Every worksheet shows what to do:** a worked example, checked like the problems, and a line on each
  problem saying what work to show.
- **High school.** Lesson packs can name any benchmark from grade 3 through high school.
- An icon for the plugin.

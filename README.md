# Math Challenge Kit

A plugin for Claude, made for teachers of math from grade 3 through high school. It runs in claude.ai and in Claude Code.

It is a toolkit: you pick the tools you need. Show it where a student is stuck and it explains the
thinking behind the work. Ask for a lesson plan and it interviews you until the plan is yours. Ask for
materials and it makes a worksheet and an answer key for the gap, in English, Spanish or both, themed on
what the student loves, and, only if you want one, an animated or story lesson to present. You set the
pace. The kit never decides for you.

Every answer on a key is worked out by code and matched each time the page opens. Nothing has to be
installed: the page does its work in the browser that opens it.

![A step of the football lesson: the equation (3 × 5)/(4 × 5) = n/20, beside five sets of play blocks, with the caption below.](docs/football-lesson.png)

## What you can ask it

| You say | What you get |
| --- | --- |
| "Here is a student's answer. What were they thinking?" | A plain reading of the work: what the student did, what they understand, the likely gap with the line that shows it, any sign of advanced thinking, and two questions to ask the student. |
| "Make a lesson pack for a student who adds the same amount to both parts of a ratio." | One page: a worksheet aimed at that mistake that rises from practice to challenge, and an answer key with three hints per problem. Claude asks once whether you want an animated lesson to present as well. |
| "She loves soccer. Make it about soccer." | The same pack written in her world, drawn in a soccer look. |
| "Tell it as a story in her world." | A story lesson: a living scene in the student's world (a dinosaur dig, a kitchen) with a moving camera, where the math happens on things in the world and every number is checked first. It plays on the same page as the worksheet and key. |
| "Write six challenge problems on grade 6 ratios for a strong 4th grader." | Original contest-style problems, each answer checked two different ways. |
| "Help me plan a lesson on trig ratios for one student." | An interview in short rounds: a few numbered questions at a time, each with a recommended answer, so "yes" accepts it. Claude looks up the facts itself (benchmarks, what the standard builds on in Florida's guides, the common mistakes) and asks only for decisions: what, who, how long, the goal, and a teaching method from five (explicit instruction, worked examples, problem first, Socratic tutoring, concrete to symbols), each with its source. Once you confirm, a printable plan: timed steps with the questions to ask, the mistakes to watch for, Florida's benchmarks and thinking practices, and a quick check whose answer is worked out by code. Then it offers to make the materials the plan names. |
| "This student has multi-digit multiplication secure. What are they ready for?" | Topics whose requirements are met, including ones above their grade, from a map of what builds on what. |
| "Show me the standards so I can pick what to teach." | The Standards Map: a card for every Florida standard from grade 3 through high school, each with a short description and a link to its page in the official document. A Connections view lays every standard out by grade and strand with the links between them; choosing one lights up everything it rests on and everything it opens up, through high school. Open a standard to see what it builds on and leads to, its benchmarks, the mistakes students commonly make on each, and a button that copies a request for a lesson pack. High school has fewer ready lesson ideas: the topic dataset stops around algebra 1, so for most high school benchmarks the teacher describes the gap. |
| "Is the kit working here?" | A check of what can run on your computer or in your claude.ai conversation. |

The content runs from grade 3 through high school, because the students this was built for are often
ahead. A strong 4th grader may be working on grade 6 ratios or grade 7 equations, and a strong 7th
grader on algebra 1. The kit always asks for the grade level of the content, not the grade the
student is in.

## A worked example

A student is told a playbook calls 3 passing plays for every 4 running plays, and is asked how many
passing plays go with 20 running plays. The student answers 19: "running went up by 16, so passing
goes up by 16."

The sample in [`samples/football-game-plan`](samples/football-game-plan) is the lesson pack for that gap:

- **The lesson** shows one set of plays, tries the student's idea and shows why it changes the game
  plan, then turns 20 running plays into five sets of four. The equation changes one step at a time,
  and each piece moves to where it goes next: 3/4 = n/20, then (3 × 5)/(4 × 5) = n/20, then
  15/20 = n/20, then n = 15. It ends on the season problem, solved the same way: 5k − 3k = 24 down to k = 12.
- **The worksheet** has six problems. In each one, adding the same amount gives a wrong answer
  that looks reasonable, so the teacher can see whether the gap has closed.
- **The answer key** gives each answer, three hints that never give it away, and the Florida
  B.E.S.T. benchmarks the set covers.

## Themes: pages about what the student loves

A theme can be anything a teacher or student chooses: dinosaurs, baking, basketball, music, space.
It does two things:

- **The problems happen in that world.** Claude writes them with the world's real facts and
  measures: cups and batches, yards and carries, beats and measures. The math is unchanged.
- **The page takes a look made for it:** its own name, colours, title font, a small picture at the
  top, a strip under the title, and the three levels renamed (Mix, Bake, Decorate for baking).

American football and soccer have ready-made looks, as examples. For anything else Claude makes the
look, including the picture, drawn in simple shapes. When a teacher says "football", the kit asks
which one they mean, because in Spanish *fútbol* is soccer. A learner plan can remember what a
student likes, so the next pack is themed without asking.

## What is checked, and what you must still check

Checked by code, every time:

- **Every answer,** each time the page opens. Each problem carries a few lines of code that work the
  answer out. If one disagrees, the page hides the worksheet and the key and says which one failed.
  Numbers are compared exactly, as fractions, never rounded.
- **Challenge problems twice,** by two different methods, usually one of them trying every case.
- **The answer as printed.** The key prints the checked value, not something typed by hand.
- **Every result in a lesson,** before it appears on screen. An untrue one stops the lesson.
- **The lesson's layout** after every step: text on top of other text, text too small to read, or
  anything off the stage. The page's Checks tab lists what it found.
- **Benchmark codes:** a code that is not in Florida's standards is refused.

Not checked by a program. This part is yours:

- **The wording.** A problem can have a confirmed answer and still be unclear. Read each one.
- **The Spanish.** Claude writes it. In the samples here, no fluent speaker has read it yet.
- **Originality.** The kit is told to write its own problems and never to reuse competition
  problems. No program can prove a problem resembles nothing ever published.
- **The reading of a student's work.** It is a suggestion based on one piece of work. The lists
  of common mistakes it draws on were written by AI models and have not been validated in
  classrooms.
- **Whether a lesson teaches well.** Watch it before you show it.

## Student privacy

- The kit works without names. It never asks for one and never needs one.
- Before it reads pasted work, a scan looks for labelled names, email addresses, phone numbers,
  student numbers and dates of birth. If it finds one, the kit stops and asks you to remove it.
- The scan cannot recognise a bare first name and cannot read a photo. Take names off before you
  paste, and crop them out of photos.
- A learner's plan is a small file named by a code you choose, such as `S07`. You keep the file.
  The kit holds nothing between conversations.
- Anything you paste is sent to Claude under your own account. Follow your school's and
  district's rules about student work.

## Install

**In claude.ai:** go to Customize, then Plugins, then Add. Either add this repository as a
marketplace, or upload the plugin as a zip of the `plugins/math-challenge-kit` folder. Code
execution must be on in Settings: claude.ai reads a skill's files there. Nothing is installed.

**In Claude Code:**

```
/plugin marketplace add nelsonmilian/math-challenge-kit
/plugin install math-challenge-kit@math-challenge-kit
```

Then ask: "Run the Math Challenge Kit check."

What it needs:

- **To build a page:** Python 3.11 or newer, nothing else.
- **To open a page:** any current browser with internet. The page loads MathJax, and for an
  animated lesson [manim-web](https://github.com/maloyan/manim-web), from jsdelivr.
- **To print:** open the page file in a browser and use its Print command. Inside the claude.ai
  chat a page cannot print, so Claude saves the file for you to download.
- **Optional:** Node, to check every answer before the page is handed over. The page checks them anyway.

## How it is built

```
plugins/math-challenge-kit/   what teachers install: eight skills, each with its own copy of what it runs
web/                          the page kit, in plain JavaScript: answers, themes, sheets, lesson player
src/                          Python scripts: build a page, check a pack file, lookups, privacy scan, plans
reference/                    benchmark map, topics and common mistakes, the writing guides
samples/                      sample packs and lessons, published as the website
tests/  web/test/             the Python tests and the JavaScript tests
tools/                        build the reference data, copy scripts into skills, build the site
```

| Part | File | What it does |
| --- | --- | --- |
| Answers | `web/core.js` | Exact fractions, how an answer is shown, and the answer checks. Runs in the page and under Node. |
| Themes | `web/themes.js` | The look of each theme, and the checks on a custom one. |
| Worksheet and key | `web/pages.js` | Builds the two sheets from a pack, with math typeset. |
| Lesson player | `web/lesson.js` | Runs a lesson written with manim-web: captions in two languages, confirmed results, morphing equations, steps, and the layout check. |
| Story stage | `web/stage.js` | Plays a story lesson on a canvas, in any of its looks (flat, sketch, cut paper, chalk), switchable while it plays, with people drawn in ink who walk and a chalkboard that writes itself: a world drawn from the story clock (so Back, Next and scrubbing land anywhere), a camera, math typeset by manim-web, and checks that no step stands still and no word overlaps another or is cut by the edge. |
| The page | `web/app.js` | Tabs, language, and the answer checks. |
| Answer checks | `web/checks.js` | Runs a page's answer checks in a worker, in sval where eval is forbidden. Shared by pack pages and plan pages. |
| Lesson plans | `src/lesson_plan.py`, `web/plan.js`, `web/plan.css` | Checks a plan (minutes, the method's order of steps, benchmarks, languages, privacy) and builds its printable page. The methods are described, with sources, in `reference/teaching-methods.md`. |
| Page builder | `src/build_page.py` | Puts a pack, its lesson and the kit into one HTML file. |
| Pack checker | `src/pack_file.py` | Checks a pack file's structure before anything is built. |
| Answer checker for Node | `src/check_answers.mjs` | Runs every answer check outside the browser, for CI and for Claude Code. |
| Standards map | `src/build_map.py`, `web/map.js` | Builds the map page from the benchmark map, the topics and `reference/best-topics.json`, which matches each benchmark to up to three topics. Links between standards come from Florida's own B.E.S.T. Instructional Guides, which list each benchmark's previous and next benchmarks; `tools/find_alignment.py` reads them into `reference/best-alignment.json`. |
| Lookup, privacy scan, plans | `src/lookup.py`, `src/privacy_scan.py`, `src/learner_plan.py` | Read-only tools the skills use. |

Choices worth knowing about:

- **The browser does the work.** Nothing is installed anywhere. A page is one file; Python's
  standard library puts it together, and the browser that opens it runs the lesson, typesets the
  math and checks every answer.
- **MathJax for typesetting, manim-web for animated lessons.** The worksheet, the answer key and story
  lessons typeset their math with [MathJax](https://www.mathjax.org) 3 (Apache 2.0), loaded from jsdelivr
  (`web/typeset.js`); it supports `\color`, so one part of a fraction can carry its own colour. Animated
  lessons run on manim-web, the Manim API in JavaScript, so Claude writes them the way it writes Manim
  and the equations morph piece by piece; a story page does not load it. The kit works around two faults
  in manim-web 0.42.0: after a morph it leaves the old equation on the stage, so the kit cleans up; and it
  draws the italic letter p wrongly, so animated lessons avoid that letter.
- **No eval needed.** Some artifact viewers forbid `eval`. Where they do, each answer check runs in
  [sval](https://github.com/Siubaak/sval), a JavaScript interpreter, loaded from jsdelivr.
  The browser tests run every sample under those rules.
- **Skills only.** claude.ai loads a plugin's skills and ignores its agents and hooks, so everything
  lives in skills. claude.ai puts one skill folder at a time into its sandbox, so each skill carries
  its own copy of what it runs, and a test fails if a copy differs from the tested source.
- **A check has to work the answer out.** `return 6` is refused. Checks run in a worker and are
  stopped after 5 seconds, so one that never ends cannot freeze the page.
- **The benchmark map is in our own words.** The official Florida document states no reuse
  terms, so the map holds the 223 official codes from grade 3 through high school with one-line descriptions
  written for this project, and points to the official text.

## Run the tests

```
uv run pytest -m "not browser"     # Python: pack files, the page builder, tools (uses Node if present)
node --test web/test/*.test.mjs    # JavaScript: answers, themes, worksheets and keys
uv run pytest -m browser           # every sample page in Google Chrome, under artifact rules
```

Run all three before every commit. The project uses no hosted CI. To build the sample site, one page
per sample and the Standards Map, run `python3 tools/build_site.py --out _site`.

## Credits and licences

- Code: MIT. See `LICENSE`.
- Topics, the links between them, and common mistakes: an extract of
  [Marble's os-taxonomy](https://github.com/withmarbleapp/os-taxonomy), under ODbL 1.0 and
  CC BY-SA 4.0. See `reference/NOTICE.md`.
- Benchmark codes: Florida Department of Education, B.E.S.T. Standards for Mathematics. Links between
  benchmarks: the Vertical Alignment lists in its B.E.S.T. Instructional Guides for Mathematics.
- People in story lessons walk with a gait solver ported from
  [line-art-animation](https://github.com/JDhruv14/line-art-animation) (MIT, copyright 2026 JDhruv14; the notice is in
  `web/stage.js`), and are drawn in its line-art way. The chalkboard follows the chalkboard style of
  [anidoodle](https://github.com/alexgreensh/anidoodle) (Apache 2.0); it is written for this kit.
- The sketch look draws with [Rough.js](https://roughjs.com) (MIT), loaded from jsdelivr. The paper look follows the
  method of [papercraft](https://github.com/xikhar/papercraft) (MIT); it is written for this kit.
- Story lessons follow methods from [huashu-art-motion](https://github.com/alchaincyf/huashu-art-motion) (MIT): a
  world that never stands still, a camera that moves for a reason, one colour per idea, and a check for steps that
  do not move. The stage is written for this kit; no code was copied.
- Math is typeset by [MathJax](https://www.mathjax.org) (Apache 2.0). Animated lessons run on
  [manim-web](https://github.com/maloyan/manim-web) (MIT). Answer checks fall back to
  [sval](https://github.com/Siubaak/sval) (MIT) where eval is not allowed.
- Built by Nelson Milian with Claude Code.

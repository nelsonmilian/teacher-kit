# Teacher Kit

Teacher Kit is an open-source toolkit for teachers to plan lessons, understand student thinking, and create classroom materials. You can use it as a plugin in your AI assistant. Its first subject is **math, from grade 3 through high school**, with alignment to Florida’s B.E.S.T. mathematics standards.

**Try asking** “My student thinks a 3-to-4 ratio becomes 19-to-20. Make a football-themed worksheet that helps them see what stays the same.” You choose the language, teaching method, and whether to include an animation. Each time the HTML page opens, it works out the answers and checks them against the key.

Install for [Codex](#codex), [Claude Code](#claude-code), or [Claude web and desktop](#claude-web-and-desktop) · [See the worked example](#a-worked-example) · [Contribute](CONTRIBUTING.md)

![The top of a football-themed worksheet: the title Game Plan: Keep the Ratio, a worked example under the heading Here's how, and the first problem with a grid to show work in.](docs/football-worksheet.png)

## What you can ask the math component

In the order a teacher usually works:

| You say | What you get |
| --- | --- |
| "Here is a student's answer. What were they thinking?" | A plain reading of the work: what the student did, what they understand, the likely gap with the line that shows it, any sign of advanced thinking, and two questions to ask the student. |
| "Help me plan a lesson on trig ratios for one student." | A short interview, then a printable lesson plan. See [Lesson plans](#lesson-plans). |
| "Make a lesson pack for a student who adds the same amount to both parts of a ratio." | One page: a worksheet aimed at that mistake, rising from practice to challenge, and an answer key with three hints per problem. Teacher Kit asks once whether you also want an animated lesson to present. |
| "She loves soccer. Make it about soccer." | The same pack written in her world, drawn in a soccer look. |
| "Tell it as a story in her world." | A story lesson to present: a living scene in the student's world (a dinosaur dig, a kitchen) where the math happens on things in the world and every number is checked first. It plays on the same page as the worksheet and key. |
| "Write six challenge problems on grade 6 ratios for a strong 4th grader." | Original contest-style problems, each answer checked two different ways. |
| "This student has multi-digit multiplication secure. What are they ready for?" | Topics whose requirements are met, including ones above their grade, from a map of what builds on what. |
| "Show me the standards so I can pick what to teach." | The Standards Map. See [The Standards Map](#the-standards-map). |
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

- **The worksheet** opens with a worked example, so it shows what is wanted, then has six problems.
  In each one, adding the same amount gives a wrong answer that looks reasonable, so the teacher can
  see whether the gap has closed. Each problem says what work to show in the grid under it.
- **The answer key** gives each answer, three hints that never give it away, and the Florida
  B.E.S.T. benchmarks the set covers.
- **An animated lesson,** because this sample shows one. A teacher who wants one gets a short
  animation to present: one set of plays, the student's idea tried and shown to change the game
  plan, then 20 running plays turned into five sets of four, with the equation changing one step at
  a time: 3/4 = n/20, then (3 × 5)/(4 × 5) = n/20, then 15/20 = n/20, then n = 15.

## Lesson plans

The lesson-plan skill interviews you in short rounds. Each round asks only the questions that are ready
to be asked (those whose answers no longer depend on anything still open), numbered, each with a
recommended answer, so "yes" accepts it and you can answer the whole round by number. Say "one at a
time" to get one question per message, or "you decide the rest" to stop.

Teacher Kit looks up the facts itself: the benchmark codes, what the benchmark builds on and leads to in
Florida's instructional guides, and the mistakes students commonly make. It asks you only for
decisions:

1. What to teach, who it is for (a class, a small group or one student), how long, and the plan's language.
2. The goal, where the students start, and the teaching method.
3. The timed steps, the heart of the lesson for that method, the mistakes to watch for, the quick check
   at the end, and which of Florida's thinking and reasoning practices it uses.
4. Support, stretch, materials and what comes next.

The five methods, each described with when it fits and where it comes from in
[`reference/teaching-methods.md`](reference/teaching-methods.md):

| Method | Fits best | Source |
| --- | --- | --- |
| Explicit instruction (I do, we do, you do) | Procedures, notation, a first meeting with an idea | Rosenshine (2012) |
| Worked examples | Multi-step algebra, repairing a known mistake | What Works Clearinghouse algebra guide |
| Problem first, then discuss | Concepts, with older students | Sinha & Kapur (2021); Smith & Stein |
| Socratic tutoring | One student or a small group | Jane Street's socratic-tutor skill |
| Concrete, pictures, symbols | Number and fractions, younger students | Witzel et al. (2003); What Works Clearinghouse |

Nothing is written until you confirm a summary of the whole lesson. The plan then prints with its timed
steps, the questions to ask word for word, the mistakes to watch for with what to do, the benchmarks
linked to Florida's document, and the quick check. A plan works with the board, paper and objects
alone; it names a kit page only if you chose one. Afterwards Teacher Kit offers to make the materials the
plan names, without asking again what is settled.

The sample in [`samples/trig-first-look/plan.toml`](samples/trig-first-look/plan.toml) is a 45-minute
Socratic plan for one student starting trigonometry, using cut-out triangles.

## The Standards Map

A card for every Florida standard from grade 3 through high school, each with a short description and
a link to its page in the official document. Open a standard to see what it builds on and leads to, its
benchmarks, the mistakes students commonly make on each, and a button that copies a request for a
lesson pack.

The Connections view lays every standard out by grade and strand with the links between them. Choosing
one lights up everything it rests on and everything it opens up, through high school. The links come
from Florida's own B.E.S.T. Instructional Guides.

High school has fewer ready lesson ideas: the topic dataset stops around algebra 1, so for most high
school benchmarks the teacher describes the gap.

## Any language

A pack, a lesson and a plan are written in the language the students read: English, Spanish, Haitian Creole,
Portuguese, Vietnamese or any other. Teacher Kit writes it. Usually that is one language. For a student learning
English who reads both, a pack can carry two, and the page shows either one or both side by side.

The kit ships the words a sheet prints on its own (Name, Date, Answer, Hint, the level names) in English and
Spanish. For any other language, Teacher Kit writes those too, and the pack checker makes sure none is missing.
The samples here are in English.

## Themes: pages about what the student loves

A theme can be anything a teacher or student chooses: dinosaurs, baking, basketball, music, space.
It does two things:

- **The problems happen in that world.** Teacher Kit writes them with the world's real facts and
  measures: cups and batches, yards and carries, beats and measures. The math is unchanged.
- **The page takes a look made for it:** its own name, colours, title font, a small picture at the
  top, a strip under the title, and the three levels renamed (Mix, Bake, Decorate for baking).

American football and soccer have ready-made looks, as examples. For anything else Teacher Kit makes the
look, including the picture, drawn in simple shapes. When a teacher says "football", the kit asks
which one they mean, because in almost every language but American English, football is soccer. A learner plan can remember what a
student likes, so the next pack is themed without asking.

## What is checked, and what you must still check

Checked by code, every time:

- **Every answer,** each time the page opens. Each problem carries a few lines of code that work the
  answer out. If one disagrees, the page hides the worksheet and the key and says which one failed.
  Numbers are compared exactly, as fractions, never rounded.
- **Challenge problems twice,** by two different methods, usually one of them trying every case.
- **The answer as printed.** The key prints the checked value, not something typed by hand.
- **That the problems can show the gap.** In a pack aimed at a gap, at least two problems carry a
  trap: code that works out the answer a student with the gap would give. The page confirms it differs
  from the right answer, and the key prints it ("The gap gives: 19"), so you know what that answer
  means when it turns up.
- **A mix of problems.** A pack aimed at a gap has a problem at every level, and every set asks its
  idea in at least three forms (straight on, a missing number, working backwards, comparing, finding
  a mistake and so on). The Checks tab lists each problem's form.
- **Benchmark codes:** a code that is not in Florida's standards is refused.
- **A lesson plan holds together:** the steps' minutes add up to the lesson, the steps follow the
  chosen method's order, Socratic tutoring is planned only for one student or a small group, every
  text is in each language the plan lists, and the quick check's answer is worked out by code.
- **In an animated or story lesson, if there is one:** every number is confirmed before it appears
  on screen, and after every step the layout is checked for text on top of other text, text too
  small to read, or anything cut off by the edge. The page's Checks tab lists what it found.

Not checked by a program. This part is yours:

- **The wording.** A problem can have a confirmed answer and still be unclear. Read each one.
- **The language.** Teacher Kit writes every language, and says which ones no fluent speaker has read yet.
- **Originality.** The kit is told to write its own problems and never to reuse competition
  problems. No program can prove a problem resembles nothing ever published.
- **The reading of a student's work.** It is a suggestion based on one piece of work. The lists
  of common mistakes it draws on were written by AI models and have not been validated in
  classrooms.
- **Whether a plan is good teaching for your students.** The research behind each method says what
  tends to work for whom. You know the students.
- **Whether a lesson teaches well,** if you made one. Watch it before you show it.

## Student privacy

- The kit works without names. It never asks for one and never needs one.
- Before it reads pasted work, a scan looks for labelled names, email addresses, phone numbers,
  student numbers and dates of birth. If it finds one, the kit stops and asks you to remove it.
  Lesson plans go through the same scan before they are built.
- The scan cannot recognise a bare first name and cannot read a photo. Take names off before you
  paste, and crop them out of photos.
- A learner's plan is a small file named by a code you choose, such as `S07`. You keep the file.
  The kit holds nothing between conversations.
- Anything you paste is sent to the AI service you are using under your own account. Follow your school's and
  district's rules about student work.

## Install

### Codex

**Codex CLI.** Run these commands in your terminal.

```sh
codex plugin marketplace add nelsonmilian/teacher-kit
codex plugin add teacher-kit@teacher-kit
```

**Codex in the ChatGPT desktop app.** Open **Plugins**, choose **Add plugin marketplace**, and enter `nelsonmilian/teacher-kit`. Open **Teacher Kit** in the new marketplace and install it.

Start a new Codex session after installation. [Codex plugin commands](https://learn.chatgpt.com/docs/developer-commands#codex-plugin)

For a local checkout, run `codex plugin marketplace add .` from the repository root in place of the first command.

### Claude Code

**From your terminal.**

```sh
claude plugin marketplace add nelsonmilian/teacher-kit
claude plugin install teacher-kit@teacher-kit
```

**From an open Claude Code session.** Enter each command at the Claude Code prompt.

```text
/plugin marketplace add nelsonmilian/teacher-kit
/plugin install teacher-kit@teacher-kit
```

Start a new session or run `/reload-plugins` in the current one. Run `/teacher-kit:kit-check` to check your setup. [Claude Code plugin guide](https://code.claude.com/docs/en/plugins/install)

If you previously installed Math Challenge Kit, install Teacher Kit under the new name and disable the old plugin.

To try a local checkout, run `claude --plugin-dir ./plugins/teacher-kit` from the repository root.

### Claude web and desktop

1. Open **Customize → Plugins → Add → Add marketplace**. In Cowork, open the **Cowork** tab first.
2. Select **Add from a repository** and enter `https://github.com/nelsonmilian/teacher-kit`.
3. Open **Discover**, select **Teacher Kit**, and click **Add**. Enable code execution in Settings to build lesson files.

Claude also accepts a ZIP of the `plugins/teacher-kit` folder through **Customize → Plugins → Add**. [Claude plugin guide](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)

### Ask your assistant to help install

Paste this into Codex or Claude and replace `<host>` with **Codex CLI**, **Claude Code**, or **Claude web and desktop**.

> Help me install Teacher Kit for `<host>`. Follow the matching install instructions at https://github.com/nelsonmilian/teacher-kit#install. Use the Teacher Kit marketplace and install only Teacher Kit. Walk me through any steps that require my app or account, then show me how to run the Teacher Kit check.

### Grok Build and Google Antigravity

Clone the repository and run the command for your host from its root.

```sh
git clone https://github.com/nelsonmilian/teacher-kit.git
cd teacher-kit
```

| Host | Install the local package | Packaging check |
| --- | --- | --- |
| Grok Build CLI | `grok plugin install ./plugins/teacher-kit` | Grok Build validated the plugin manifest. |
| Google Antigravity CLI | `agy plugin install ./plugins/teacher-kit` | Strict validation discovered all eight skills. |

### First run

Ask “Run the Teacher Kit check” to see which tools are available in your session.

- **To build a page:** Python 3.11 or newer, nothing else.
- **To open a page:** any current browser with internet. The page loads MathJax, and for an
  animated lesson [manim-web](https://github.com/maloyan/manim-web), from jsdelivr.
- **To print:** open the page file in a browser and use its Print command. Inside the claude.ai
  chat a page cannot print, so Claude saves the file for you to download.
- **Optional:** Node, to check every answer before the page is handed over. The page checks them anyway.

## How it is built

The package ships seven math skills and one shared environment check. The portable [Agent Plugins 1.0 manifest](plugins/teacher-kit/plugin.json) and the Claude and Codex manifests point hosts to the same packaged skills. Math currently uses Florida’s standards. Additional subjects and state frameworks are planned extensions.

```
components/math/skills/       source instructions for the seven math skills
plugins/teacher-kit/          installable plugin, including the shared kit-check skill
web/                          the page kit, in plain JavaScript: answers, themes, sheets, plans, lesson players
src/                          Python scripts: build a page, check a pack or a plan, lookups, privacy scan
reference/                    benchmark map, topics and common mistakes, teaching methods, the writing guides
samples/                      sample packs, lessons and a lesson plan
tests/  web/test/             the Python tests and the JavaScript tests
tools/                        build the reference data, copy scripts into skills, build the sample site
```

| Part | File | What it does |
| --- | --- | --- |
| Answers | `web/core.js` | Exact fractions, how an answer is shown, and the answer checks. Runs in the page and under Node. |
| Answer checks | `web/checks.js` | Runs a page's answer checks in a worker, in sval where eval is forbidden. Shared by pack pages and plan pages. |
| Themes | `web/themes.js` | The look of each theme, and the checks on a custom one. |
| Worksheet and key | `web/pages.js` | Builds the two sheets from a pack, with math typeset. |
| The page | `web/app.js` | Tabs, language, and reporting the answer checks. |
| Lesson plans | `src/lesson_plan.py`, `web/plan.js`, `web/plan.css` | Checks a plan (minutes, the method's order of steps, benchmarks, languages, privacy) and builds its printable page. |
| Lesson player | `web/lesson.js` | Runs an animated lesson written with manim-web: captions in two languages, confirmed results, morphing equations, steps, and the layout check. |
| Story stage | `web/stage.js` | Plays a story lesson on a canvas, in any of its looks (flat, sketch, cut paper, chalk), with people drawn in ink who walk and a chalkboard that writes itself. The world is drawn from the story clock, so Back, Next and scrubbing land anywhere. Math is typeset by MathJax. It checks that no step stands still and no word overlaps another or is cut by the edge. |
| Page builder | `src/build_page.py` | Puts a pack, its lesson if there is one, and the kit into one HTML file. |
| Pack checker | `src/pack_file.py` | Checks a pack file's structure before anything is built. |
| Answer checker for Node | `src/check_answers.mjs` | Runs every answer check outside the browser, for a pack or (with `--plan`) a plan's quick check: in Claude Code, and before a commit. |
| Standards map | `src/build_map.py`, `web/map.js` | Builds the map page from the benchmark map, the topics and `reference/best-topics.json`, which matches each benchmark to up to three topics. `tools/find_alignment.py` reads Florida's instructional guides into `reference/best-alignment.json` for the links. |
| Lookup, privacy scan, learner plans | `src/lookup.py`, `src/privacy_scan.py`, `src/learner_plan.py` | Tools the skills use: find a topic or benchmark and its links, scan pasted work, keep a learner's record. |

Choices worth knowing about:

- **The browser does the work.** Each generated page is one HTML file. Python's
  standard library puts it together, and the browser that opens it typesets the math, checks every
  answer and plays any lesson.
- **MathJax for typesetting, manim-web for animated lessons.** Worksheets, answer keys, plans and story
  lessons typeset their math with [MathJax](https://www.mathjax.org) 3 (Apache 2.0), loaded from jsdelivr
  (`web/typeset.js`); it supports `\color`, so one part of a fraction can carry its own colour. Animated
  lessons run on manim-web, the Manim API in JavaScript, so Teacher Kit writes them the way it writes Manim
  and the equations morph piece by piece; no other page loads it. The kit works around two faults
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
  terms, so the map holds the 565 official benchmark codes, in 115 standards from grade 3 through high
  school, with one-line descriptions written for this project, and points to the official text.

## For developers: run the tests

Teachers using the plugin never run these. They test the kit itself, and they do not ship with the plugin.
What a teacher's pages do check, every time they open, is described above.

```
python3 tools/get_chrome.py        # once: the pinned chrome-headless-shell the browser tests run in (needs Node)
uv run python -m pytest -m "not browser"     # Python: packs, plans, the page builder, tools (uses Node if present)
node --test web/test/*.test.mjs    # JavaScript: answers, themes, worksheets and keys, the story stage
uv run python -m pytest -m browser           # every sample page and plan in that browser, under artifact rules
```

The browser tests run in one pinned build of Google's chrome-headless-shell, kept in `.cache/chrome` and never
committed, so every machine tests the same browser and none needs Chrome installed. Set `KIT_CHROME` to test in
another browser.

Run all three before every commit. The project uses no hosted CI. To build the sample site on your own
computer, one page per sample and the Standards Map, run `python3 tools/build_site.py --out _site`.
It is not published anywhere.

## Credits and licences

- Code: MIT. See `LICENSE`.
- Topics, the links between them, and common mistakes: an extract of
  [Marble's os-taxonomy](https://github.com/withmarbleapp/os-taxonomy), under ODbL 1.0 and
  CC BY-SA 4.0. See `reference/NOTICE.md`.
- Benchmark codes and the thinking and reasoning practices: Florida Department of Education, B.E.S.T.
  Standards for Mathematics. Links between benchmarks: the Vertical Alignment lists in its B.E.S.T.
  Instructional Guides for Mathematics.
- The lesson-plan interview is adapted from the `grilling` skill in
  [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, copyright 2026 Matt Pocock). The
  Socratic tutoring method is adapted from the `socratic-tutor` skill in
  [janestreet/agent_skills](https://github.com/janestreet/agent_skills) (MIT, copyright 2026 Jane Street
  Group, LLC). Both notices are in `reference/NOTICE.md`. The research behind the five methods is cited
  in `reference/teaching-methods.md`.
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

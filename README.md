# Math Challenge Kit

A plugin for Claude, made for teachers of grades 3 to 8 math. It runs in claude.ai and in Claude Code.

You show it where a student is stuck. It explains the thinking behind the work, and then makes
what you ask for to close the gap: a short teaching animation, a worksheet and an answer key, in
English, Spanish or both. You set the pace. The kit never decides for you.

Every answer on a key has been worked out by a program and matched before you see it.

![A frame from a sample animation: mixing 12 scoops of blue with 15 of white gives a darker paint than the recipe of 2 to 5.](docs/ratio-lesson-wrong-mix.png)

## What you can ask it

| You say | What you get |
| --- | --- |
| "Here is a student's answer. What were they thinking?" | A plain reading of the work: what the student did, what they understand, the likely gap with the line that shows it, any sign of advanced thinking, and two questions to ask the student. |
| "Make a lesson pack for a student who adds the same amount to both parts of a ratio." | A 60-second animation aimed at that mistake, a worksheet that rises from practice to challenge, and an answer key with three hints per problem. |
| "Write six challenge problems on grade 6 ratios for a strong 4th grader." | Original contest-style problems, each answer checked two different ways. |
| "She loves soccer. Make it about soccer." | The same pack written in her world, on pages drawn in a soccer look. |
| "This student has multi-digit multiplication secure. What are they ready for?" | Topics whose requirements are met, including ones above their grade, from a map of what builds on what. |
| "Is the kit working here?" | A check of what can run on your computer or in your claude.ai conversation. |

The content runs from grade 3 to grade 8 because the students this was built for are often
ahead. A strong 4th grader may be working on grade 6 ratios or grade 7 equations. The kit
always asks for the grade level of the content, not the grade the student is in.

## A worked example

A student is told a paint recipe uses 2 scoops of blue for every 5 scoops of white, and is asked
how much blue goes with 15 scoops of white. The student answers 12: "white went up by 10, so
blue goes up by 10."

The sample in [`samples/ratios-same-mix`](samples/ratios-same-mix) is the lesson pack for that gap:

- **The animation** shows the recipe and the shade it makes, tries the student's idea, mixes it,
  and shows the paint come out darker. Then it builds the answer from three whole batches and
  mixes again: the same shade.
- **The worksheet** has six problems. In each one, adding the same amount gives a wrong answer
  that looks reasonable, so the teacher can see whether the gap has closed.
- **The answer key** gives each answer, three hints that never give it away, and the Florida
  B.E.S.T. benchmarks the set covers.

## Themes: pages about what the student loves

A student who loves football works harder on a page about football. A theme does two things:

- **The problems happen in that world.** Claude writes them about the sport or interest, with its
  real rules and measures: yards and carries, minutes and penalty kicks. The math is unchanged.
- **The pages take its look:** colours, type, a picture at the top, a strip under it (a field with
  yard lines, a pitch, a ruler), and the three levels renamed. In the football look they are
  Warm-up, Game time and Overtime.

Built-in looks: `classic`, `football` and `soccer`. When a teacher says "football", the kit asks
which one they mean, because in Spanish *fútbol* is soccer. For any other interest it starts
from `classic` with its own colours and level names. A learner plan can remember what a student
likes, so the next pack is themed without asking.

Samples: [`football-game-plan`](samples/football-game-plan) (grade 6 ratios) and
[`soccer-percent-of-the-whole`](samples/soccer-percent-of-the-whole) (grade 6 percents).

![The first page of the football worksheet: a field strip with yard lines, a scoreboard for the score, and numbered problems with a grid to work in.](docs/football-worksheet.png)

## What is checked, and what you must still check

Checked by a program, every time:

- **Every answer.** Each problem carries a few lines of Python that work the answer out. The key
  is not made unless they agree. Numbers are compared exactly, as fractions, never rounded.
- **Challenge problems twice,** by two different methods, usually one of them trying every case.
- **The answer as printed.** The key prints the checked value, not something typed by hand.
- **Every equation in an animation,** before it appears on screen.
- **The layout of an animation:** text on top of other text, text running off the screen, and
  text too small to read stop the render.
- **Benchmark codes:** a code that is not in Florida's standards is refused.

Not checked by a program. This part is yours:

- **The wording.** A problem can have a confirmed answer and still be unclear. Read each one.
- **The Spanish.** Claude writes it. In the samples here, no fluent speaker has read it yet.
- **Originality.** The kit is told to write its own problems and never to reuse competition
  problems. No program can prove a problem resembles nothing ever published.
- **The reading of a student's work.** It is a suggestion based on one piece of work. The lists
  of common mistakes it draws on were written by AI models and have not been validated in
  classrooms.
- **Whether an animation teaches well.** Watch it before you show it.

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
execution must be on in Settings. For animations, choose Opus as the model.

**In Claude Code:**

```
/plugin marketplace add nelsonmilian/math-challenge-kit
/plugin install math-challenge-kit@math-challenge-kit
```

Then ask: "Run the Math Challenge Kit check."

What it needs:

- Reading student work, worksheets, answer keys and learner plans need Python 3.11 or newer and
  nothing else.
- Animations need [Manim](https://www.manim.community), which the kit installs into its own
  folder the first time. On a Mac that needs `brew install pkgconf cairo pango` first. LaTeX is
  never needed.
- Animations inside claude.ai: the full path has been run in a bare Linux container, where the
  kit installs what it needs and renders in about two minutes. It has not yet been confirmed
  inside claude.ai itself. If it cannot run there, the kit says so and still makes the worksheet
  and key.

## How it is built

```
plugins/math-challenge-kit/   what teachers install: five skills, each with its own scripts
src/                          the scripts, in one place, where the tests run
reference/                    benchmark map, topics, common mistakes, the two writing guides
samples/                      sample packs and a sample lesson, published as the website
tests/                        the test suite
tools/                        build the reference data, copy scripts into skills, build the site
```

| Part | File | What it does |
| --- | --- | --- |
| Answer checker | `src/check_pack.py` | Runs each problem's check in a separate, short-lived Python and compares exactly. |
| Worksheet and key | `src/make_worksheet.py` | Turns a confirmed pack into two printable pages. Writes nothing if an answer fails. |
| Themes | `src/themes.py` | The look of each theme, and the checks on a custom one. |
| Privacy scan | `src/privacy_scan.py` | Finds things that could identify a student. Reports the line, never the value. |
| Lookup | `src/lookup.py` | Finds a topic, its common mistakes, or a benchmark by a few words. |
| Learner plan | `src/learner_plan.py` | Records where a learner is and lists what they are ready for. |
| Animation base | `src/kit_scene.py` | Captions in two languages, confirmed statements, and a layout check after every step. |
| Renderer | `src/render_lesson.py` | Renders a lesson, saves a still per caption, and reports layout problems. |
| Manim installer | `src/manim_env.py` | Finds or installs Manim in the kit's own folder. |

Choices worth knowing about:

- **Skills only.** claude.ai loads a plugin's skills and ignores agents and hooks, so everything
  lives in skills. It also refuses any skill setting beyond a short list, so the skills cannot
  pick a model themselves: on claude.ai the teacher chooses Opus.
- **One copy of each script per skill.** claude.ai puts one skill folder at a time into its
  sandbox. `tools/sync_skills.py` copies the tested scripts into each skill, and a test fails if
  a copy differs from what was tested.
- **Nothing to install for the core.** The checker uses Python's own exact fractions, so it runs
  anywhere, including a sandbox with no network.
- **A check has to work the answer out.** `answer = 6` is refused. A check can only do
  arithmetic: no files, no network, no imports. That guards against accidents. It is not a
  security wall.
- **No LaTeX.** Fractions are drawn from plain text and a line, so a teacher has one less thing
  to install.
- **The layout check exists because of published findings.** Studies of AI-written Manim code
  report overlapping and misplaced elements as the usual fault, so the kit looks for them after
  every step and saves stills for a person, or Claude, to look at.
- **The benchmark map is in our own words.** The official Florida document states no reuse
  terms, so the map holds the 223 official codes for grades 3 to 8 with one-line descriptions
  written for this project, and points to the official text.

## Run the tests

```
uv run pytest                 # checker, worksheets, privacy scan, plans: plain Python
uv run --group anim pytest    # the same, plus the animation tests (needs Manim)
```

GitHub Actions runs both on every change, on Python 3.11 and 3.13, then renders the sample
animations and publishes the sample site.

## Credits and licences

- Code: MIT. See `LICENSE`.
- Topics, the links between them, and common mistakes: an extract of
  [Marble's os-taxonomy](https://github.com/withmarbleapp/os-taxonomy), under ODbL 1.0 and
  CC BY-SA 4.0. See `reference/NOTICE.md`.
- Benchmark codes: Florida Department of Education, B.E.S.T. Standards for Mathematics.
- Animations are made with [Manim Community](https://www.manim.community) (MIT).
- Built by Nelson Milian with Claude Code.

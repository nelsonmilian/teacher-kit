---
name: story-lesson
description: Make a story lesson for one gap in a student's math, told in the world the student loves (a dinosaur dig, a kitchen, a stadium) as a living animated scene with a moving camera, where every number is checked by code before it is shown; it plays in the Lesson tab of a page with the worksheet and the answer key, in whatever language the students read. Use when a teacher asks for a story, a more engaging or cinematic animation, a lesson set in the student's interest, or a story version of an existing lesson pack, for content from grade 3 through high school.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Story lesson

Tell the idea as a short story in the student's world. The world stays alive the whole time, a camera moves
through it, and the math happens on things in the world. It plays on one page with the worksheet and the
answer key, like any lesson pack.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## 1. Settle what is wanted

You need a pack: the gap, the grade level of the content, the language and the world. If the teacher already
has a `pack.toml` (from the lesson-pack skill, say), use it. Otherwise ask, in one message, only for what you do
not know:

- **The gap:** the misconception or skill. "Adds the tops and the bottoms" beats "fractions".
- **The grade level of the content,** not the student's own grade.
- **Language:** the language the students read. Any language works: English, Spanish, Haitian Creole, Portuguese, Vietnamese and so on. Usually one. Two side by side only if the teacher asks, for a student learning English who reads both. Do not ask if the conversation already says.
- **The world:** what the student loves. Anything works. When the teacher says "football", ask whether they mean
  American football or soccer.

Never ask for, use or write a student's name.

## 2. Write the pack, if there is none

Read `reference/pack-format.md` (and `reference/themes.md` for the look). Look up the benchmark codes:

```
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N
python3 "<skill-dir>/scripts/lookup.py" topic WORDS
```

Use only codes the lookup returned. A standard from anywhere but Florida's B.E.S.T. benchmarks goes in a `[[standard]]` table, with its wording as the teacher gave it and never from memory ("Standards" in `reference/pack-format.md`). Write the worked example, a work line and a `form` on every problem (at
least three different forms), a problem at each level, and at least two problems with a `trap`: code that works
out the believable wrong answer the misconception gives. Give every problem a solution for the key
(`[problem.solution]`): one way to solve it, step by step, ending on `{}`, where the key prints the checked
answer. `reference/pack-format.md` shows all three.

## 3. Find the thing in the world that is the math

Before writing any code, decide what in the world *is* the idea. A tail of 6 equal bones makes sixths the
natural piece, so counting bones is the common denominator. Trays of 3 eggs and 2 cups make a ratio something
you can lay out. Then decide where the tempting wrong idea is written in the world (a notebook, a recipe card, a
scoreboard) and how the world shows it cannot be right (a tape that falls short, a batch that does not fit).

## 4. Write the story

Read `reference/story-guide.md` first: the shape of a story, the rules, what the kit gives you, and a complete
example. Write `story.js` in the pack's folder. Pick the look it opens in (flat, sketch or paper, or one of
your own) to suit the world: paper for a storybook, sketch for a notebook or a field journal. The teacher can switch
looks on the page. Check every number with `S.confirm` before returning. Keep the
world moving, give the camera a reason for every move, give every idea one colour, and land numbers on things.

Writing a good story is the hardest step. If the teacher can choose the model, suggest Opus for it.

## 5. Check it and build the page

```
python3 "<skill-dir>/scripts/pack_file.py" pack.toml
node "<skill-dir>/scripts/check_answers.mjs" pack.toml
python3 "<skill-dir>/scripts/build_page.py" pack.toml --story story.js --out page.html
```

The second command runs every answer check if Node is here (skip it if `node` is missing: the page runs the same
checks when it opens). Every line must say `ok`. Never change an answer just to match a check.

## 6. Look at it

- **In Codex:** link the generated HTML file in the workspace.
- **In Claude Code, with the Artifact tool:** also build `--fragment --out page-artifact.html` and publish that,
  so the teacher can open it from a link. If you can open pages in a browser, open the **Checks** tab: it must
  say every answer is confirmed and list no story problems (`too still`, `overlap`, `cut by the edge`). Fix any
  and build again. Then watch the story at normal speed from the start.
- **In claude.ai:** save `page.html` where the teacher can download it, and tell them to open it in a browser.

## 7. Hand over

List the files. Then say, in a few lines:

- **Checked by code:** every answer on the key, each time the page opens; every number the story shows, through
  `S.confirm`; and that the words in the story do not overlap or run off the picture, and that no step stands still.
- **Not checked by code:** whether the story teaches well, the wording, the language, and the steps of each
  solution on the key before its answer. Ask the teacher to watch
  it through before showing it. Say which languages you wrote that no fluent speaker has read yet.

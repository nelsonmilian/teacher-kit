---
name: lesson-pack
description: Make a lesson pack for one gap in a student's math, themed on what the student loves (football, soccer or anything else), as one page with an animated lesson that shows the algebra step by step, a printable worksheet, and an answer key whose every answer is checked by running code, in English, Spanish or both. Use when a teacher names a misconception or a skill to work on in content from grade 3 through high school, asks for practice problems, a worksheet with an answer key or an animated explanation, or wants material to follow a spot-the-thinking report.
---

# Lesson pack

Make three things for one gap: a short animation that teaches the idea, a worksheet to practise it, and an answer key the teacher can trust.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. `${CLAUDE_SKILL_DIR}` stands for this skill's folder.

## 1. Settle what is wanted

Ask only for what you do not already know, in one message:

- **The gap:** the misconception or skill to work on. The more exact the better: "adds the denominators" beats "fractions".
- **The grade level of the content.** This is not the student's own grade. An advanced 4th grader may be working on grade 6 ratios.
- **Language:** English, Spanish, or both side by side.
- **What the student loves,** if anything: anything at all, such as dinosaurs, baking, basketball or music. The problems will be written in that world and the pages drawn in a look made for it (football and soccer have ready-made looks; for anything else, make one as `reference/themes.md` shows). If the teacher has a learner plan file, read its likes instead of asking. When the teacher says "football", ask whether they mean American football or soccer: in Spanish, fútbol means soccer.
- **Which parts:** animation, worksheet, or both. Default: both.

Default set: six problems, three `practice`, two `stretch`, one `challenge`.

Never ask for, use or write a student's name. The pack is about a gap, not a child.

## 2. Look it up

```
python3 ${CLAUDE_SKILL_DIR}/scripts/lookup.py topic WORDS
python3 ${CLAUDE_SKILL_DIR}/scripts/lookup.py benchmark WORDS --grade N
```

The first prints the common mistakes for the topic and what it builds on. The second prints Florida B.E.S.T. benchmark codes. Use only codes it returned. The mistake lists are AI-written suggestions (see `reference/NOTICE.md`): use them for ideas, and let the teacher's description of the gap lead.

## 3. Write the pack

Read `reference/pack-format.md` first: the file format, a complete example and the rules. If there is a theme, read `reference/themes.md` too. Work in a new folder named for the topic, in a place the teacher can open or download files from.

The worksheet must always show what is wanted: write the worked example (`[example]`, solved step by step with the method the lesson teaches) and a `work` line on every problem saying what to show in the grid.

Aim the problems at the gap:

- In at least two problems, the misconception must lead to a different, believable wrong answer. Those problems show the teacher whether the gap has closed.
- Rise gently: `practice` uses the idea directly, `stretch` adds a step or an awkward number, `challenge` asks the student to reason about the idea itself.
- Keep the arithmetic inside the grade level of the content, so the idea is the hard part.

## 4. Write the lesson

Read `reference/animation-guide.md` first: a complete example, what the kit gives you, and the rules. Write the lesson as `lesson.js` in the same folder. Show the student's wrong step kindly, then build the idea that works, and use `k.morph` for every step of algebra so the student sees each piece move. Confirm every result with `k.confirm`.

Writing a clear animation is the hardest step. If the teacher can choose the model, suggest Opus for it.

When the pack has a theme and the teacher wants something more engaging, offer a story lesson instead: the
`story-lesson` skill tells the same idea as a living scene in the student's world, on the same page.

## 5. Check it

```
python3 ${CLAUDE_SKILL_DIR}/scripts/pack_file.py pack.toml
node ${CLAUDE_SKILL_DIR}/scripts/check_answers.mjs pack.toml
```

The first checks the pack's structure. The second runs every answer check, if Node is here (it usually is in Claude Code; skip it if `node` is missing: the page runs the same checks when it opens). Every line must say `ok`. If a check disagrees with an answer, solve the problem a third way to find out which is wrong. Never change an answer just to match a check.

## 6. Build the page

```
python3 ${CLAUDE_SKILL_DIR}/scripts/build_page.py pack.toml --lesson lesson.js --out page.html --lang en
```

`--lang` is the language the page opens in: `en`, `es` or `both`. The teacher can switch it on the page. The page holds the lesson, the worksheet, the answer key and a Checks tab. It works in any browser with internet, and prints from there.

## 7. Show it

- **In Claude Code, with the Artifact tool:** also build `--fragment --out page-artifact.html` and publish that file as an artifact, so the teacher can open it from a link. If you can open pages in a browser, play the lesson through and look at every step, and look at the worksheet and key.
- **In claude.ai:** save `page.html` where the teacher can download it, and tell them to open it in a browser. Inside the chat it cannot print.
- In either place, ask the teacher to open the **Checks** tab. It must say that every answer was confirmed and that the layout check found nothing. If it lists a layout problem, fix the lesson and build again.

## 8. Hand over

List the files. Then say, in a few lines:

- **Checked by code:** every answer on the key, each time the page opens, and every statement the lesson shows through `k.confirm`.
- **Not checked by code:** the wording of the problems, the Spanish, and whether the animation teaches well. Ask the teacher to read the problems and watch the lesson before using them. If the Spanish was written by you and not read by a fluent speaker, say so.

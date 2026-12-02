---
name: lesson-pack
description: Make a lesson pack for one gap in a student's math, themed on what the student loves (football, soccer or anything else), with a short teaching animation made with Manim, a printable worksheet, and an answer key whose every answer is checked by running code, in English, Spanish or both. Use when a teacher names a misconception or a skill to work on in grades 3 to 8 content, asks for practice problems, a worksheet with an answer key or an animated explanation, or wants material to follow a spot-the-thinking report.
---

# Lesson pack

Make three things for one gap: a short animation that teaches the idea, a worksheet to practise it, and an answer key the teacher can trust.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. `${CLAUDE_SKILL_DIR}` stands for this skill's folder.

## 1. Settle what is wanted

Ask only for what you do not already know, in one message:

- **The gap:** the misconception or skill to work on. The more exact the better: "adds the denominators" beats "fractions".
- **The grade level of the content.** This is not the student's own grade. An advanced 4th grader may be working on grade 6 ratios.
- **Language:** English, Spanish, or both side by side.
- **What the student loves,** if anything: football, soccer, space, horses. The problems will be written in that world and the pages drawn in its look. If the teacher has a learner plan file, read its likes instead of asking. When the teacher says "football", ask whether they mean American football or soccer: in Spanish, fútbol means soccer.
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

Read `reference/pack-format.md` first. It has the file format, a complete example and the rules. If there is a theme, read `reference/themes.md` too: it says how to set the look and has the facts each world's problems must get right. Work in a new folder named for the topic, in a place where the teacher can open or download the files.

Aim the problems at the gap:

- In at least two problems, the misconception must lead to a different, believable wrong answer. Those problems show the teacher whether the gap has closed.
- Rise gently: `practice` uses the idea directly, `stretch` adds a step or an awkward number, `challenge` asks the student to reason about the idea itself.
- Keep the arithmetic inside the grade level of the content, so the idea is the hard part.

## 4. Check it

```
python3 ${CLAUDE_SKILL_DIR}/scripts/check_pack.py pack.toml
```

Every line must say `ok`. If a check disagrees with an answer, solve the problem a third way to find out which is wrong. Never change an answer just to match a check.

## 5. Make the worksheet and the key

```
python3 ${CLAUDE_SKILL_DIR}/scripts/make_worksheet.py pack.toml --out FOLDER --lang en
```

`--lang` is `en`, `es` or `both`. It writes `worksheet.html` and `answer-key.html`, which print from any browser. It refuses to write anything if an answer is not confirmed.

## 6. Make the animation

Read `reference/animation-guide.md` first. It has a complete example, what `KitScene` provides and the rules. Write the lesson as `lesson.py` in the same folder, then:

```
python3 ${CLAUDE_SKILL_DIR}/scripts/render_lesson.py lesson.py --out FOLDER --lang both
```

- Inside claude.ai's own code execution, add `--sandbox`. Never add it on a teacher's own computer.
- The first render installs Manim into the kit's own folder and can take several minutes. Tell the teacher before you start.
- If the command lists layout problems, fix the scene and render again.
- Then open every still picture it lists and look at it. Fix what you see: clutter, shapes that collide, a picture that does not show the idea. Render again. Do not hand over a video whose stills you have not looked at.
- If Manim cannot be installed here, say so plainly. Hand over the worksheet, the key and `lesson.py`, and tell the teacher the animation can be rendered where Claude Code runs. Do not replace it with something else without saying so.

Writing a clear animation is the hardest step. If the teacher can choose the model, suggest Opus for it.

## 7. Hand over

List the files. Then say, in a few lines:

- **Checked by code:** every answer on the key, and every statement the animation shows through `confirm()`.
- **Not checked by code:** the wording of the problems, the Spanish, and whether the animation's picture teaches well. Ask the teacher to read the problems and watch the video before using them. If the Spanish was written by you and not read by a fluent speaker, say so.

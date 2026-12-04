---
name: lesson-pack
description: Make a lesson pack for one gap in a student's math, themed on what the student loves (football, soccer or anything else), as one page with a printable worksheet and an answer key whose every answer is checked by running code, plus an animated lesson only if the teacher wants one, in whatever language the students read. Use when a teacher names a misconception or a skill to work on in content from grade 3 through high school, asks for practice problems, a worksheet with an answer key or an animated explanation, wants another kind of worksheet (worked examples to study or finish, a problem to try before it is taught, a mixed review), or wants material to follow a spot-the-thinking report.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Lesson pack

Make a worksheet to practise one gap and an answer key the teacher can trust. The worksheet opens with a worked example, so it shows what is wanted on its own. The kit is a toolkit: an animated lesson is one more tool, made only when the teacher wants it.

Practice on one gap is the usual sheet, and the same pack makes other kinds when the teacher wants one. The teacher decides how to teach. Offer what the kit can make, and leave the choice with them.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## 1. Settle what is wanted

When a teaching interview led here, use its agreed starting point, goal, and format. For a first introduction, describe what the learner can already do and the connection they are learning to make. Present a possible mistake as a question unless the teacher observed it.

Ask only for what you do not already know, in one message:

- **The gap:** the misconception or skill to work on. The more exact the better: "adds the denominators" beats "fractions".
- **The grade level of the content.** This is not the student's own grade. An advanced 4th grader may be working on grade 6 ratios.
- **Language:** the language the students read. Any language works: English, Spanish, Haitian Creole, Portuguese, Vietnamese and so on. Usually one. Two side by side only if the teacher asks, for a student learning English who reads both. Do not ask if the conversation already says.
- **What the student loves,** if anything: anything at all, such as dinosaurs, baking, basketball or music. The problems will be written in that world and the pages drawn in a look made for it (football and soccer have ready-made looks; for anything else, make one as `reference/themes.md` shows). If the teacher has a learner plan file, read its likes instead of asking. When the teacher says "football", ask whether they mean American football or soccer: in almost every language but American English, football (fútbol, foutbòl, futebol) means soccer.
- **How many problems, and the mix of levels.** Offer the default in the question, so a yes accepts it: six problems, three `practice`, two `stretch`, one `challenge`. Any mix works as long as there is at least one problem at each level.
- **An animated lesson?** Ask once: "Would you like an animated lesson to present as well?" Default: no. Make one only if the teacher says yes or asked for it.

Do not ask what kind of sheet when the teacher asked for practice on a gap: make that. When the teacher asks for something else, asks what else is possible, or describes a step that practice on one gap does not fit (trying a problem before it is taught, studying worked examples, going back over older topics), read `reference/worksheet-types.md`. It describes each kind of sheet, what it suits, what studies found and with whom, and what the kit makes today. Say what the options are in a few plain lines and let the teacher choose. Do not argue for one, and do not promise a sheet that guide says the kit does not make.

Never ask for, use or write a student's name. The pack is about a gap, not a child.

## 2. Look it up

```
python3 "<skill-dir>/scripts/lookup.py" topic WORDS
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N
```

The first prints the common mistakes for the topic and what it builds on. The second prints Florida B.E.S.T. benchmark codes. Use only codes it returned. The mistake lists are AI-written suggestions (see `reference/NOTICE.md`): use them for ideas, and let the teacher's description of the gap lead.

## 3. Write the pack

Read `reference/pack-format.md` first: the file format, a complete example and the rules. If there is a theme, read `reference/themes.md` too. Work in a new folder named for the topic, in a place the teacher can open or download files from.

The worksheet shows what is wanted: write the worked example (`[example]`, solved step by step with the method the lesson teaches) and a `work` line on every problem saying what to show in the grid. Leave the worked example out only when the teacher chose a sheet for trying a problem first.

The key shows how each problem is solved: give every problem that has an answer a solution (`[problem.solution]`), one way to solve it step by step, in the method the pack teaches. The hints are what to say to a stuck student and never give the answer. The solution is the whole working, so the teacher can compare a response with it line by line. Where a problem asks for a list or a count, write the list out. End the last step on `{}`: the key prints the checked answer there. Work every step out, because only that answer is checked by a program.

`reference/pack-format.md` lists what a sheet can hold besides text. Use what fits the idea and the kind of sheet:

- **A picture** beside or above a problem, drawn from its numbers: a number line, a strip diagram, a shaded fraction, a table, a flat shape with or without a grid, a box. When a problem is about something that can be seen, show it, and never let the picture give the answer away. When the work is to finish or draw a picture, give the key the finished one (`key_figure`), with `{}` where the checked answer goes. When shown steps have blanks or a mistake, give the key the finished steps (`key_steps`).
- **A solution shown on the sheet** (`steps`) to study, to finish where it has blanks, or to correct where it has a mistake.
- **An open problem** (`open = true`) that asks for an explanation, a drawing or an example. No program checks it. The key prints what to look for.

Aim the problems at the gap:

- **Traps.** In at least two problems, the misconception must lead to a different, believable wrong answer. Give each of them a `trap`: code that works out that wrong answer the way a student with the gap would. The page confirms it differs from the right answer, and the key prints it, so the teacher knows what that answer means when it turns up. If a trap gives the right answer, change the numbers: that problem cannot show the gap.
- **Forms.** Give every problem a `form` and use at least three: the idea straight on, a missing number, working backwards, comparing, finding someone's mistake and so on (`reference/pack-format.md` lists them). A student who has learned only a routine is caught by a form they have not met.
- Rise gently: `practice` uses the idea directly, `stretch` adds a step or an awkward number, `challenge` asks the student to reason about the idea itself.
- Keep the arithmetic inside the grade level of the content, so the idea is the hard part.

## 4. Write the lesson, if the teacher wants one

Skip this step unless the teacher asked for an animated lesson. Read `reference/animation-guide.md` first: a complete example, what the kit gives you, the rules, and the pictures and motions to choose from. Before you write, choose the picture a teacher would draw for this idea and how each step moves, so this lesson does not look like every other one. Write the lesson as `lesson.js` in the same folder. Show the student's wrong step kindly, then build the idea that works, and use `k.morph` for every step of algebra so the student sees each piece move. Confirm every result with `k.confirm`.

Writing a clear animation is the hardest step. If the teacher can choose the model, suggest Opus for it.

When the teacher wants a lesson to present and the pack has a theme, a story lesson is another choice: the
`story-lesson` skill tells the same idea as a living scene in the student's world, on the same page.

## 5. Check it

```
python3 "<skill-dir>/scripts/pack_file.py" pack.toml
node "<skill-dir>/scripts/check_answers.mjs" pack.toml
```

The first checks the pack's structure. The second runs every answer check, if Node is here (it usually is in Claude Code; skip it if `node` is missing: the page runs the same checks when it opens). Every line must say `ok`. If a check disagrees with an answer, solve the problem a third way to find out which is wrong. Never change an answer just to match a check.

## 6. Build the page

```
python3 "<skill-dir>/scripts/build_page.py" pack.toml --out page.html
```

Add `--lesson lesson.js` only if you wrote a lesson. A pack in two languages opens in the first; add `--lang both` to open side by side. The teacher can switch on the page. The page holds the worksheet, the answer key and a Checks tab, and the lesson if there is one. It works in any browser with internet, and prints from there.

## 7. Show it

- **In Codex:** link the generated HTML file in the workspace.
- **In Claude Code, with the Artifact tool:** also build `--fragment --out page-artifact.html` and publish that file as an artifact, so the teacher can open it from a link. If you can open pages in a browser, look at the worksheet and key, and play any lesson through, looking at every step.
- **In claude.ai:** save `page.html` where the teacher can download it, and tell them to open it in a browser. Inside the chat it cannot print.
- In either place, ask the teacher to open the **Checks** tab. It must say that every answer was confirmed, and for a page with a lesson, that the layout check found nothing. If it lists a layout problem, fix the lesson and build again.

## 8. Hand over

List the files. Then say, in a few lines:

- **Checked by code:** every answer on the key, each time the page opens; that each trap's wrong answer differs from the right one; and every statement a lesson shows through `k.confirm`.
- **Not checked by code:** the wording of the problems, the language, the steps of each solution on the key before its answer, whether a picture or a shown solution agrees with its problem, what to look for in any open problem, and whether a lesson teaches well. Ask the teacher to read the problems, and watch any lesson, before using them. Say which languages you wrote that no fluent speaker has read yet. For a language the kit does not ship, that includes the words the sheet prints (Name, Answer, the level names).

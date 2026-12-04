---
name: challenge-set
description: Write an original set of competition-style math problems for strong students on content from grade 3 through high school, themed on what the student loves, tied to Florida B.E.S.T. benchmarks, with three hints per problem and an answer key whose every answer is checked two different ways by running code, in whatever language the students read. Use when a teacher asks for harder problems, extension beyond a skill already understood, or contest-style practice.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Challenge set

Write problems that make a strong student think, and a key the teacher can trust.

Scripts are in the `scripts` folder next to this file, and the guide is in `reference`. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## 1. Settle what is wanted

Ask only for what you do not already know, in one message:

- **The content:** a topic or a benchmark, and its grade level. This is the grade level of the content, not the student's own grade. A strong 4th grader may be ready for grade 6 to 8 content.
- **Language:** the language the students read. Any language works: English, Spanish, Haitian Creole, Portuguese, Vietnamese and so on. Usually one. Two side by side only if the teacher asks, for a student learning English who reads both. Do not ask if the conversation already says.
- **What the student loves,** if anything: anything at all, such as dinosaurs, baking, basketball or music. The problems will be written in that world and the pages drawn in a look made for it (football and soccer have ready-made looks; for anything else, make one as `reference/themes.md` shows). If the teacher has a learner plan file, read its likes instead of asking. When the teacher says "football", ask whether they mean American football or soccer: in almost every language but American English, football (fútbol, foutbòl, futebol) means soccer.
- **How many problems.** Offer the default in the question, so a yes accepts it: six.

Never ask for, use or write a student's name.

## 2. Find the benchmarks

```
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N
```

Use only codes it returned. When the teacher works to a standard that is not Florida's, cite it in a `[[standard]]` table with its wording as the teacher gave it, and never from memory ("Standards" in `reference/pack-format.md`).

## 3. Write original problems

Read `reference/pack-format.md` first. It has the file format, a complete example and the rules. If there is a theme, read `reference/themes.md` too: it says how to set the look and has the facts each world's problems must get right.

The worksheet must always show what is wanted: write the worked example (`[example]`, solved step by step with the method the lesson teaches) and a `work` line on every problem saying what to show in the grid.

**Every problem must be your own.** Never reproduce, translate or lightly reword a problem from MATHCOUNTS, AMC 8, Math Kangaroo, Math Olympiad, Noetic, any other competition, a textbook or a website. If a problem you are writing reminds you of a known one, drop it and start from a different situation. Never say or suggest that the set comes from, or is endorsed by, any competition.

A way to build one:

1. Start from one benchmark.
2. Add one twist that makes it a thinking problem: work backwards, count every case, find the largest or smallest, spot a hidden pattern, ask whether something is always true, or find the mistake in someone's reasoning. Name the twist as the problem's `form` (`backwards`, `cases`, `most`, `pattern`, `always`, `mistake`), and use at least three different forms in the set.
3. Keep the arithmetic inside the content's grade level. The thinking is the hard part, not the calculation.
4. Make the first step reachable for every student in the group, and the last step hard.
5. Give it one answer that can be stated as a number or a word.

Set `level = "challenge"` on every problem, or use `stretch` for one or two to warm up. Leave out `[focus]`: a challenge set aims at no gap, so it needs no traps.

Hints matter here more than anywhere. Hint 1 points at what to notice. Hint 2 suggests a way to organise the work. Hint 3 leaves the last step. None gives the answer.

The key shows how each problem is solved: give every problem a solution (`[problem.solution]`), the whole working step by step. Where a problem counts cases, list every case. End the last step on `{}`: the key prints the checked answer there. Work every step out, because only that answer is checked by a program.

## 4. Check it two ways

Every `challenge` problem needs a `check` and a `cross_check` that reach the answer by different methods. The most trustworthy second method is to have code try every case.

```
python3 "<skill-dir>/scripts/pack_file.py" pack.toml
node "<skill-dir>/scripts/check_answers.mjs" pack.toml
```

Every line must say `ok`. Skip the second command if `node` is missing: the page runs the same checks when it opens. If the two checks disagree, the problem is probably unclear or wrong. Solve it a third way before you change anything.

## 5. Build the page

```
python3 "<skill-dir>/scripts/build_page.py" pack.toml --out page.html
```

The page holds the worksheet, the answer key and a Checks tab, and prints from any browser. In Codex, link the generated HTML file in the workspace. In Claude Code with the Artifact tool, also build `--fragment --out page-artifact.html` and publish that as an artifact. In claude.ai, save `page.html` where the teacher can download it.

## 6. Hand over

List the files. Then say what code checked (every answer, two ways, each time the page opens) and what it did not (the wording, the language, the steps of each solution before its answer, and whether a problem happens to resemble a published one). Ask the teacher to read each problem before using it. Say which languages you wrote that no fluent speaker has read yet. For a language the kit does not ship, that includes the words the sheet prints (Name, Answer, the level names).

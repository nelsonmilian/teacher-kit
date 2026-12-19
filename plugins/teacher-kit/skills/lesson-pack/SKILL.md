---
name: lesson-pack
description: Make a lesson pack for one gap in a student's math or for any standard a teacher brings, themed on what the student loves, as one page with a printable worksheet and an answer key whose every answer is checked by running code, hands-on activities with a card for the adult and pages to print (cards to cut out, a board, a spinner, a mat), plus a short step-by-step animated lesson only if the teacher wants one, in whatever language the students read. Use when a teacher names a misconception, a skill or a standard (Florida's or any other) to work on from pre-K through high school, asks for practice problems, a worksheet with an answer key, an activity, a game, a center, cards or a step-by-step animated explanation, wants another kind of worksheet (worked examples to study or finish, a problem to try before it is taught, a mixed review, a sheet or a whole drawing book for young children who do not read yet), or wants material to follow a spot-the-thinking report. A story in the student's world is story-lesson.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Lesson pack

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder.

1. Ask once for missing inputs (gap/standard, content grade, language, theme—disambiguate American football vs soccer—problem count/mix; ask once if a short step-by-step animated lesson is wanted, default no; a story set in the student's world is the story-lesson skill). Never ask for or write student names.
2. Look up standards/topics: `python3 "<kit>/scripts/lookup.py" topic WORDS` and `benchmark WORDS --grade N` (Florida's B.E.S.T.; `--grade PK` for Florida pre-K; `--framework ID` for another framework the kit has, which `lookup.py frameworks` lists). Write `format_version = 2` and cite the codes it returned in `[cite]`, under the framework's id; a standard from a framework the kit does not have goes in `[[standard]]` from the teacher's wording; never write a code from memory. Consult `<kit>/reference/from-a-standard.md` for standards/Pre-K–2 and `<kit>/reference/worksheet-types.md` if choosing non-practice sheet formats.
3. Inspect schema with `python3 "<kit>/scripts/pack_file.py" --schema` (examples in `<kit>/reference/pack-format.md`; optional animation menu in `<kit>/reference/animation-guide.md`). Write original problems only; never leak answers in hints. Every check is written in the math engine's language: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks, and the `math-engine` skill teaches it in full.
   For MA.7.AR.2, use the verified `math` operation `isolate` in `<kit>/reference/pack-format.md` to generate the prompt, key, hints and checked steps from the original relation. Choose words, a supported context or symbols, and request a graph where needed. For MA.8.AR.2 use `isolate` for multi-step equations and two-step inequalities. Require `graph = true` for those inequalities. Use `power_roots` for square and cube equations.
4. Validate & build:
   ```sh
   python3 "<kit>/scripts/pack_file.py" pack.toml
   node "<kit>/scripts/check_answers.mjs" pack.toml
   python3 "<kit>/scripts/build_page.py" pack.toml --out page.html
   ```
   Add `--lesson lesson.js` only if requested, to both `check_answers.mjs` (it reads the math the lesson shows) and `build_page.py`; `--fragment --out page-artifact.html` if publishing as an artifact. A class reading three or four languages gets one pack in all of them and a page per pair: `--langs en,ht --out page-ht.html`. A book for young children (`sheet = "book"`) is built once for each of its languages: `--lang en --out book-en.html`. A page to hand to students, with no answers on it, is `--students`; see `<kit>/reference/pack-format.md`, A page for students. Resolve every `FAIL` and `look` the checks print. Disclose what code did not check (wording, non-native language fluency, what a solution step says outside `{}` and `{kept.NAME}`, activity cards/printables, `[[standard]]` text).

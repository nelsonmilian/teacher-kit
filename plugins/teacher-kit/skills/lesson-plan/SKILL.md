---
name: lesson-plan
description: Interview a teacher, in short rounds of questions each with a recommended answer, until the two of you agree on one math lesson for a class, a small group or one student, then write it as a printable plan with timed steps, the questions to ask, the mistakes to watch for, a quick check whose answer is worked out by code, the standards it works to (from any installed data pack or any standard the teacher brings in `[[standard]]`) and a teaching method the teacher chose. Use when a teacher asks for a math lesson plan, asks how to teach a math topic as a plan, or wants to plan a math lesson, a tutoring session or an intervention. A first lesson in another subject, or help deciding how to introduce an idea before any plan, is create-lesson.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Lesson plan

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder.

1. Interview in numbered rounds (only questions whose prerequisites are settled), each with a `Recommended:` line; stop and wait for teacher answers. Never write files until the teacher confirms the summary. Never include student names or family/health/home details.
2. Run facts lookups between rounds: check `python3 "<kit>/scripts/kit_data.py" list` / `lookup.py frameworks` and ask once which standards the teacher uses. Use `python3 "<kit>/scripts/lookup.py"` (`benchmark --framework ID`, `links`, `topic` if a topics pack is installed), `python3 "<kit>/scripts/learner_plan.py" show`, and `python3 "<kit>/scripts/privacy_scan.py" -` on any pasted student work (stop on `REMOVE`). Consult `<kit>/reference/from-a-standard.md` when starting from a standard. A plan writes `format_version = 2` and cites codes `lookup.py` returned in `[cite]`, or uses `[[standard]]` from the teacher's wording when the framework is not installed (offer `kit_data.py install --framework ID` for hosted Florida packs or `--from PATH` for local-only/other catalogs if wanted). Never invent standard codes/wording from memory.
3. Inspect schema with `python3 "<kit>/scripts/lesson_plan.py" --schema`. Write `plan.toml` with original problems only and only agreed materials. Pick a borderless print template via `layout` (`"editorial"` 3-page warm portrait monograph, `"guide"` 3-page landscape visual spreads, or `"edition"` 3-page annotated teacher edition) and optionally add `cover`, `preview`, or `[[visual]]` figure/image plates. The quick check is written as a pack's problem is (`<kit>/reference/pack-format.md`, "Math and checks"): a `check` that works the answer out, and if wanted `given` numbers printed at `{given.name}`, a `figure`, a `unit` and `letters` for letters the question says are above zero. The checker also works out every equation of numbers in the plan's words and reads their LaTeX: a mistake described under `mistake.seen` is left as it is, and one shown anywhere else goes in quotation marks. Every check is written in the math engine's language: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks, and the `math-engine` skill teaches it in full.
4. Validate & build (use `--layout editorial|guide|edition` to switch templates at build time):
   ```sh
   python3 "<kit>/scripts/lesson_plan.py" check plan.toml
   node "<kit>/scripts/check_answers.mjs" --plan plan.toml
   python3 "<kit>/scripts/lesson_plan.py" build plan.toml --out plan.html
   ```
   Disclose what code checked vs pedagogical fit left to the teacher.

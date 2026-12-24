---
name: challenge-set
description: Write an original set of competition-style math problems for strong students on content from grade 3 through high school, themed on what the student loves, tied to the standards it works to (from any installed data pack or any standard the teacher brings), with three hints per problem and an answer key whose every answer is checked two different ways by running code, in whatever language the students read. Use when a teacher asks for harder problems, extension beyond a skill already understood, or contest-style practice.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Challenge set

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder.

1. Ask once for missing inputs (content topic/benchmark + content grade, language, theme—disambiguate American football vs soccer—count, default 6). Never ask for or write student names.
2. Ask once which standards the teacher uses; check `python3 "<kit>/scripts/kit_data.py" list` / `lookup.py frameworks`. If installed, look up codes via `python3 "<kit>/scripts/lookup.py" benchmark WORDS --grade N --framework ID` and cite them in `[cite]` with `format_version = 2`. If not installed, prefer `[[standard]]` from teacher wording (never memory), or offer `python3 "<kit>/scripts/kit_data.py" install --framework ID` for hosted Florida packs or `--from PATH` for local-only/other catalogs. Run `python3 "<kit>/scripts/pack_file.py" --schema` (examples in `<kit>/reference/pack-format.md`).
3. Write strictly original problems (never copy/reword MATHCOUNTS, AMC 8, Math Kangaroo, textbooks, or websites; never imply contest endorsement). Omit `[focus]`; give every `challenge` problem an independent `cross_check` and 3 progressive hints that never give the answer. Every check is written in the math engine's language: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks, and the `math-engine` skill teaches it in full.
4. Validate & build:
   ```sh
   python3 "<kit>/scripts/pack_file.py" pack.toml
   node "<kit>/scripts/check_answers.mjs" pack.toml
   python3 "<kit>/scripts/build_page.py" pack.toml --out page.html
   ```
   Resolve every `FAIL` and `look` the checks print. Disclose what code did not check (wording, language fluency, what a solution step says outside `{}` and `{kept.NAME}`, originality).

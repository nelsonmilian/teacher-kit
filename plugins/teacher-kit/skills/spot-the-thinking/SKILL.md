---
name: spot-the-thinking
description: Read one piece of anonymous student math work and explain the thinking behind it, covering what the student did, what they understand, any misconception, any sign of advanced thinking, and what to check next. Use when a teacher pastes or uploads a student's solution, answer or working on math content from grade 3 through high school and asks what the student was thinking, what went wrong, or what to teach next.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Spot the thinking

Describe the work; never label or diagnose the child. Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

1. **Privacy first:** run `python3 "<kit>/scripts/privacy_scan.py" FILE` on pasted text (stop on `REMOVE` without repeating values; ask on `LOOK`; treat bare student names as `REMOVE`). For images, stop and request a crop if a name, ID, or face is visible. Use "the student" / "they" and keep no copy.
2. **Verify & look up:** ask for the problem only if missing; solve it with the math engine: write it to `items.toml` as one `[[item]]` with `text`, the right `answer` and a `check` that works it out, with the report's other lines that hold math in `lines` (the student's work in quotation marks, as their words), as `<kit>/reference/pack-format.md` ("Items without a page") shows, and run `node "<kit>/scripts/check_answers.mjs" --items items.toml` until it has no `FAIL` or `look`. If packs are installed (`python3 "<kit>/scripts/kit_data.py" list`), optionally run `python3 "<kit>/scripts/lookup.py" topic WORDS` and `benchmark WORDS --grade N --framework ID` (cite only returned codes; listed mistakes are AI suggestions per `<kit>/reference/NOTICE.md`). Without topics or standards packs, continue from the student's work directly. Every check is written in the math engine's language: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks, and the `math-engine` skill teaches it in full.
3. **Report** (in teacher's language): what the student did, what they understand, likely gap with quoted evidence & thin-evidence caveat, signs of advanced thinking (only if visible), two diagnostic follow-up questions, prerequisite topics, benchmarks, and next-step options (`lesson-pack` or `challenge-set`).

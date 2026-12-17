---
name: create-enrichment
description: Interview a teacher about one sticking point in an existing lesson and create a short follow-up activity with an independent retry. Use when a student understands part of a lesson but gets stuck at a particular step, or when the teacher invokes create-enrichment and needs help choosing the follow-up.
license: MIT
---

# Create a follow-up activity

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

Clarify whether "enrichment" means a sticking point or extension (route secure learners ready for harder math to `challenge-set`):
1. **Privacy:** run `python3 "<kit>/scripts/privacy_scan.py" -` on pasted student work (stop on `REMOVE`, ask on `LOOK`); request a crop for images with identifying details.
2. **Locate & test:** identify the last successful step and break point; probe the reasoning behind observed answers (route deeper math work analysis to `spot-the-thinking`).
3. **Reteach & retry:** change one representation/move from the last working step, give one guided item + one fresh independent retry with listen-for cues. Route formal math outputs to `lesson-pack` or `lesson-plan`.
4. **Check the math before giving it:** write the guided item and the retry to `items.toml` as `<kit>/reference/pack-format.md` ("Items without a page") shows: `lines` first, for the reteach's other words that hold math, then one `[[item]]` each with `text`, `answer` and a `check` that works the answer out. Run `node "<kit>/scripts/check_answers.mjs" --items items.toml` and fix every `FAIL` and `look`; a mistake shown on purpose goes in quotation marks, as someone's words. Checks are JavaScript unless the file says otherwise. Where every check fits the math engine's language, put `checker = "dsl"` at the top of the file and write the checks in it: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks. The `math-engine` skill teaches that language in full.

---
name: create-lesson
description: Guide a teacher, in any subject, through introducing a new idea and make the explanation or material they choose; for math it hands the settled lesson to lesson-plan, lesson-pack or story-lesson. Use when a teacher asks to design a first lesson, wants help deciding how to introduce a concept, or invokes create-lesson with a topic or requested format. A teacher who already asks for a printable math lesson plan goes to lesson-plan.
license: MIT
---

# Create a lesson

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

Interview in the teacher's terms without re-asking settled decisions (including format):
1. **Starting point:** ask one concrete question to locate what learners already know and wait.
2. **Finish line:** propose one independent transfer goal and confirm key lesson choices.
3. **Deliver:** connect familiar → new, model, guided turn, fresh transfer check. Route math deliverables to `lesson-plan` (printable plan), `lesson-pack` (worksheet/animation), or `story-lesson` (animated story), passing all settled answers.
4. **Check the math you give here:** where the lesson stays in the chat and has math, write its items to `items.toml` as `<kit>/reference/pack-format.md` ("Items without a page") shows: `lines` first, for the model's and the explanation's words that hold math, then one `[[item]]` for the guided turn and one for the transfer check, each with `text`, `answer` and a `check` that works the answer out. Run `node "<kit>/scripts/check_answers.mjs" --items items.toml` and fix every `FAIL` and `look` before giving them. Checks are JavaScript unless the file says otherwise. Where every check fits the math engine's language, put `checker = "dsl"` at the top of the file and write the checks in it: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks. The `math-engine` skill teaches that language in full.

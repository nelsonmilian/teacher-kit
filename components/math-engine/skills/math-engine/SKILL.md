---
name: math-engine
description: Write the answer checks of a pack, a lesson plan or an items file in the math engine's typed language, which the math engine works out in Rust with exact numbers, units that travel with their numbers and real domains, or move a file's checks from JavaScript to that language and confirm the key comes out the same. Use when a file says `checker = "dsl"` or is to say it, when a teacher or the kit's owner asks for checks in the math engine or in its language, when JavaScript checks are to be converted, or when one of these checks is refused and its message has to be read.
license: MIT
---

# Math engine

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder. Read `<kit>/reference/math-engine.md` first: it teaches the language, with worked items, the way from a JavaScript check and what each message means. `<kit>/reference/pack-format.md` says what else a file holds. Of that long guide, read "Math and checks" for the rules on numbers and the helpers, "Checks in the DSL" for the full list of helpers, and "Items without a page" for an items file.

1. **See that the file fits.** One file uses one engine. The language has no loop, no function of your own and no text put together from pieces. Where a check needs one and no helper does the work, leave the whole file in JavaScript and say why.
2. **Write.** Put `checker = "dsl"` at the top of the file. Write every `check`, `cross_check` and trap as `let name = value` lines with the answer on the last line. State each number of the problem in `given` and read it there; never type an answer or a number the problem does not state. Try a line before it goes in the file:
   ```sh
   node "<kit>/scripts/math_engine.mjs" try 'given.top / 4' '{"given":{"top":3}}'
   ```
   For a one-step inequality or two-step equation in MA.7.AR.2, keep the original assignment and use `math = { operation = "isolate", statement = "3x+2=5" }` in a problem or item. The checker generates the lesson fields. Preview with `node "<kit>/scripts/math_engine.mjs" teach '3x+2=5'`. Use the guide's verified moves when explaining the answer. Review any translation of a separate story. For MA.8.AR.2 use `isolate` for multi-step equations and two-step inequalities. Require `graph = true` for those inequalities. Use `power_roots` for square and cube equations.
3. **Move a file from JavaScript.** Copy the file and keep the copy until the two runs agree. Run the checker on it and keep what it prints. Change `checker` and rewrite each check by the guide's table, leaving every `answer`, every `given` and every word of the problems as it was. Keep the two ways each problem is worked: a `cross_check` stays another way than its `check`. Run it again: both runs have to print the same lines, problem for problem, with the same `the gap gives`, `keeps` and `takes as known`. A line that differs, or a check that comes to another answer, is a finding to report, not an answer to change.
4. **Check.**
   ```sh
   python3 "<kit>/scripts/pack_file.py" pack.toml
   node "<kit>/scripts/check_answers.mjs" pack.toml
   node "<kit>/scripts/check_answers.mjs" --items items.toml
   ```
   The first two are for a pack and the last for items given in a chat. A lesson plan is checked with the `lesson-plan` skill's own script, and a page is built with `lesson-pack`. Put right every `FAIL` and `look`. Where a check and its answer disagree, solve the problem a third way before changing either.
5. **Say what was done.** Say which engine worked the answers out (the file's `checker` line names it: `"dsl"` is the math engine, in Rust), how many answers the run confirmed, any file that would not fit and stayed in JavaScript, and any line a moved file prints differently. Code checked the answers; the wording of the problems is still the teacher's to read.

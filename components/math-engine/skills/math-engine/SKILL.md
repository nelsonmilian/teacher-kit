---
name: math-engine
description: Write the answer checks of a pack, a lesson plan or an items file in the math engine's typed language, which the math engine works out in Rust with exact numbers, units that travel with their numbers and real domains, or move an older file's JavaScript checks to that language and confirm the key comes out the same. Use when checks are to be written or put right, when a teacher or the kit's owner asks for checks in the math engine or in its language, when a file still says `checker = "js"` or has JavaScript checks, or when a check is refused and its message has to be read.
license: MIT
---

# Math engine

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder. Read `<kit>/reference/math-engine.md` first: it teaches the language, with worked items, the way from a JavaScript check and what each message means. `<kit>/reference/pack-format.md` says what else a file holds. Of that long guide, read "Math and checks" for the rules on numbers and the helpers, "Checks in the DSL" for the full list of helpers, and "Items without a page" for an items file.

1. **See that the file fits.** The language has no loop, no function of your own and no text put together from pieces. Where a check needs one and no helper does the work, the problem cannot be checked as it stands: write it another way, with numbers a helper can work out, or leave it out, and say why.
2. **Write.** Write every `check`, `cross_check` and trap as `let name = value` lines with the answer on the last line. A `checker = "dsl"` line at the top of the file names the language and may be left out. State each number of the problem in `given` and read it there; never type an answer or a number the problem does not state. Try a line before it goes in the file:
   ```sh
   node "<kit>/scripts/math_engine.mjs" try 'given.top / 4' '{"given":{"top":3}}'
   ```
   For a linear equation or inequality in one letter (Florida MA.7.AR.2 and MA.8.AR.2, or any framework's), keep the original assignment and use `math = { operation = "isolate", statement = "3x+2=5" }` in a problem or item. A one-step equation such as `x + 2 = 5` works too. The checker generates the lesson fields. Preview with `node "<kit>/scripts/math_engine.mjs" teach '3x+2=5'`. Use the guide's verified moves when explaining the answer. Review any translation of a separate story. Use `isolate` for multi-step equations, with the symbols prompt, and for two-step inequalities; add `graph = true` where the standard asks for the graph, as MA.8.AR.2.2 does. Use `power_roots` for square and cube equations. Cite what a lesson is for in `[cite]`: it never changes the lesson.
3. **Move a file from JavaScript.** A file with `checker = "js"` or JavaScript checks is refused until it is moved. Copy the file. Take out `checker = "js"` and rewrite each check by the guide's table, leaving every `answer`, every `given` and every word of the problems as it was. Keep the two ways each problem is worked: a `cross_check` stays another way than its `check`. Run the checker: every answer has to be confirmed, and where the file's old key is kept, the run has to print what it printed, problem for problem, with the same `the gap gives`, `keeps` and `takes as known`. A line that differs, or a check that comes to another answer, is a finding to report, not an answer to change.
4. **Check.**
   ```sh
   python3 "<kit>/scripts/pack_file.py" pack.toml
   node "<kit>/scripts/check_answers.mjs" pack.toml
   node "<kit>/scripts/check_answers.mjs" --items items.toml
   ```
   The first two are for a pack and the last for items given in a chat. A lesson plan is checked with the `lesson-plan` skill's own script, and a page is built with `lesson-pack`. Put right every `FAIL` and `look`. Where a check and its answer disagree, solve the problem a third way before changing either.
5. **Say what was done.** Say how many answers the math engine confirmed, any problem that would not fit and how it was written another way or left out, and any line a moved file prints differently from its old key. Code checked the answers; the wording of the problems is still the teacher's to read.

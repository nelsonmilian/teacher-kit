---
name: kit-check
description: Check that the Math Challenge Kit can run here, on this computer or in this claude.ai conversation, including the Manim animation engine. Use when the kit is used for the first time, when the teacher asks whether the kit is set up or working, or when a worksheet, an answer check or an animation fails to build.
---

# Kit check

Find out what the Math Challenge Kit can do in this place, and tell the teacher in plain words.

The script is `scripts/env_check.py`, next to this file. `${CLAUDE_SKILL_DIR}` stands for this skill's folder.

## Steps

1. Run `python3 ${CLAUDE_SKILL_DIR}/scripts/env_check.py`. This run only looks. It changes nothing.
2. Run it again with `--animation` when the teacher wants animations, or asks why one failed. Tell the teacher first that this step:
   - installs the Manim animation engine into the kit's own folder (`~/.math-challenge-kit`), never into the system Python
   - renders a one-second test clip
   - can take several minutes the first time
3. Add `--sandbox` as well only when you are running inside claude.ai's own code execution, which is a throwaway computer. It lets the script add the system build files Manim needs on Linux. Never use `--sandbox` on a teacher's own computer.
4. Report what you found:
   - Say first whether the answer checker is ready and whether animations are ready.
   - If something is not ready, say which step failed and quote the error lines the script printed.
   - Then show the block between `RESULT-START` and `RESULT-END` exactly as printed, so the teacher can copy it to whoever is helping them.

## Rules

- Do not try other ways to install Manim when the script fails. Report the failure. A wrong install can leave the teacher's computer in a worse state.
- On a teacher's own computer, do not install system packages (`apt-get`, `brew`) unless the teacher asks you to.
- The check reads nothing about students. The only thing it sends anywhere is one request to pypi.org to see whether it can be reached.
- When animations cannot run here, say so plainly. Worksheets, answer keys and the reading of student work still work, because they need only Python.

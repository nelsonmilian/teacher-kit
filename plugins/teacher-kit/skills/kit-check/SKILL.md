---
name: kit-check
description: Check that the Teacher Kit can build its pages here, on this computer or in this claude.ai conversation. Use when the kit is used for the first time, when the teacher asks whether the kit is set up or working, or when a page fails to build.
license: MIT
---

# Kit check

The kit installs nothing. It builds each lesson as one page with Python's standard library, and the
page does the rest in the viewer's browser: the animation, the math and the answer checks.

The script is `scripts/env_check.py`, next to this file. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## Steps

1. Run `python3 "<skill-dir>/scripts/env_check.py"`. It only looks. It changes nothing.
2. Tell the teacher in plain words:
   - whether pages can be built here (Python 3.11 or newer)
   - whether answers can also be checked here before the page is handed over (Node), or only in the page when it opens, which is enough
   - whether jsdelivr can be reached. The page loads its animation engine from there, so the teacher's browser needs the internet when the page opens.
3. Show the block between `RESULT-START` and `RESULT-END` exactly as printed, so the teacher can copy it to whoever is helping them.

## Rules

- Do not install anything. Nothing the kit needs has to be installed.
- The check reads nothing about students. The only thing it sends anywhere is one request to jsdelivr to see whether it can be reached.

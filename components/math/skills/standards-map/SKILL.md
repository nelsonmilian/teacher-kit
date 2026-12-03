---
name: standards-map
description: Show a teacher the map of Florida B.E.S.T. math standards from grade 3 through high school, by strand and grade, with the mistakes students commonly make on each benchmark as lesson ideas they can turn into a lesson pack. Use when a teacher wants to see or browse the standards, choose what to teach, find a lesson idea, or asks what topics or benchmarks there are.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Standards map

One page that lays out every Florida B.E.S.T. math benchmark from grade 3 through high school. Strands run down the side and grades across the top, so the teacher can see where an idea starts and where it goes. Opening a standard shows its benchmarks and, under each, the mistakes students commonly make with it. Each mistake has a button that copies a ready-made request for a lesson pack, with the theme and language the teacher picks.

The script is `scripts/build_map.py`, next to this file. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## Steps

1. Build the page:
   ```
   python3 "<skill-dir>/scripts/build_map.py" --out standards-map.html
   ```
2. Show it:
   - **In Codex:** link the generated HTML file in the workspace.
   - **In Claude Code, with the Artifact tool:** build it again with `--fragment --out standards-map-artifact.html` and publish that file as an artifact.
   - **In claude.ai:** save `standards-map.html` where the teacher can download it and open it in a browser.
3. Tell the teacher in two sentences how to use it: open a standard, read the common mistakes, and press "Copy request" on the one that matches their student, then paste it here. The lesson-pack skill takes it from there.

## Rules

- The descriptions of the benchmarks are this project's own one-line wording. For the full benchmark the teacher should read the official Florida document; the page links to it.
- The lesson ideas come from an open dataset written by AI models. Say they are suggestions to weigh, not findings about any student.
- A student may be working above their grade. Encourage the teacher to look at the grades above as well.

---
name: kit-check
description: Check the tools used to build Teacher Kit pages and the connection to the animation service. Use when a teacher asks for the Teacher Kit setup check or needs help building a page or loading an animation.
license: MIT
---

# Kit check

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

1. Run `python3 "<kit>/scripts/env_check.py"` (read-only; installs nothing; only pings jsdelivr).
2. Summarize Python 3.11+ and Node (both needed: Node checks every answer and draws the page as it is built) and jsdelivr reachability, then show `RESULT-START`..`RESULT-END` verbatim.

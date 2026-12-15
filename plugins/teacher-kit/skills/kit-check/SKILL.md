---
name: kit-check
description: Check the tools used to build Teacher Kit pages and the connection to the animation service. Use when a teacher asks for the Teacher Kit setup check or needs help building a page or loading an animation.
license: MIT
---

# Kit check

Replace `<skill-dir>` with this `SKILL.md`'s directory.

1. Run `python3 "<skill-dir>/scripts/env_check.py"` (read-only; installs nothing; only pings jsdelivr).
2. Summarize Python 3.11+ and Node (both needed: Node checks every answer and draws the page as it is built) and jsdelivr reachability, then show `RESULT-START`..`RESULT-END` verbatim.

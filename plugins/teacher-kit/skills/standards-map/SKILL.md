---
name: standards-map
description: Show Florida’s B.E.S.T. math standards from kindergarten through high school, with benchmark connections and suggested lesson ideas. Use when a teacher asks to browse Florida math standards or see what a Florida math benchmark builds on or leads to.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Standards map

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

1. Run `python3 "<kit>/scripts/build_map.py" --out standards-map.html` (plus `--fragment --out standards-map-artifact.html` if publishing as an artifact).
2. Deliver the file and note: open a standard to inspect benchmarks/mistakes and press "Copy request" to launch `lesson-pack`; descriptions are project summaries (official FLDOE doc linked) and lesson ideas are AI suggestions (`<kit>/reference/NOTICE.md`).

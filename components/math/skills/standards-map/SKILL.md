---
name: standards-map
description: Show the math standards of every framework the kit has (Florida’s B.E.S.T. and pre-K standards, California’s, Massachusetts’ and Texas’) by grade and domain, each linked to its source, with how Florida’s benchmarks connect across the grades, how its pre-K standards build on one another (this project’s own links, not Florida’s) and suggested lesson ideas for them. Use when a teacher asks to browse math standards, see what a standard is in one of those frameworks, or see what a Florida math benchmark builds on or leads to.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Standards map

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

1. Run `python3 "<kit>/scripts/build_map.py" --out standards-map.html` (plus `--fragment --out standards-map-artifact.html` if publishing as an artifact). The page holds every framework and switches between them; `--framework ID` (an id `lookup.py frameworks` lists) builds one alone.
2. Deliver the file and note: open a group of standards to see each one, the mistakes students commonly make where the kit has them, and a "Copy request" to launch `lesson-pack`; the text beside a code is the kit's summary (each code links its official document), a framework whose terms keep its wording off a page shows its codes and links only, and lesson ideas are AI suggestions (`<kit>/reference/NOTICE.md`).

---
name: standards-map
description: Find and show math standards from the kit’s data, for every framework it has (Florida’s B.E.S.T. and pre-K standards, California’s, Massachusetts’ and Texas’), with each standard’s source, what Florida’s benchmarks build on and lead to, how its pre-K standards build on one another (this project’s own links, not Florida’s), and common mistakes as lesson ideas. Use when a teacher asks to browse math standards, see what a standard is in one of those frameworks, or see what a Florida math benchmark builds on or leads to, or when an app or page needs the kit’s standards as data.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Standards map

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

The standards are data. Show them in whatever way suits the teacher and where you are working: the app's own view, a table, a page or a few sentences.

1. **Read the data.** `<kit>/reference/data.json` lists each dataset: its files, its schema, its source and its licence. `<kit>/reference/DATA.md` says how to read them and how they join. `<kit>/scripts/lookup.py` answers one question without opening the large files: `benchmark WORDS --grade N --framework ID`, `links CODE`, `topic WORDS`, `frameworks` (add `--json` for structured output). Never write a code or a link from memory.
2. **Show what was asked for,** not the whole framework. Whatever the form:
   - give each code with its link to the official document, and say the text beside it is the kit's summary where it is (Florida's);
   - where a framework's `text_on_pages` is false, show its codes and links and not its wording;
   - say whose the links between standards are: Florida's guides, which are not complete, or this project's own for pre-K;
   - call common mistakes and lesson ideas AI suggestions, and credit their source (`<kit>/reference/NOTICE.md`).
3. **Offer a next step** if the teacher wants material for a standard: `lesson-pack` makes it.

The plugin ships the reference data and `lookup.py` rather than a prescribed HTML page; the repository has a standalone page builder if a static site is wanted.

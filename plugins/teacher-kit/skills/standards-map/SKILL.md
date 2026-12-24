---
name: standards-map
description: Find and show math standards from installed data packs (hosted Florida B.E.S.T. and 4-K packs, or local user-supplied packs such as California, Massachusetts, Texas, or any state), with each standard’s source, links between standards when a link pack is installed, and optional common-mistake lesson ideas. Use when a teacher asks to browse math standards, see what a standard is, or see what a benchmark builds on or leads to, or when an app or page needs standards data.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Standards map

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

The standards are data. Show them in whatever way suits the teacher and where you are working: the app's own view, a table, a page or a few sentences.

1. **Check what is installed.** Run `python3 "<kit>/scripts/kit_data.py" list` or `python3 "<kit>/scripts/lookup.py" frameworks`. `<kit>/reference/sources.json` lists hosted and local-only packs; `<kit>/reference/data.json` lists dataset files, schemas, sources and licences; `<kit>/reference/DATA.md` explains how to read and join them. If a requested pack is missing, offer `python3 "<kit>/scripts/kit_data.py" install --framework ID` for hosted Florida packs or `--from PATH` for local-only/other packs — never download silently.
2. **Query one question.** `<kit>/scripts/lookup.py` answers without opening large files: `benchmark WORDS --grade N --framework ID`, `links CODE`, `topic WORDS`, `frameworks` (add `--json` for structured output). Never write a code or a link from memory.
3. **Show what was asked for,** not the whole framework. Whatever the form:
   - give each code with its link to the official document, and say the text beside it is the kit's summary where it is (Florida's);
   - where a framework's `text_on_pages` is false, show its codes and links and not its wording;
   - say whose the links between standards are: Florida's guides, which are not complete, or this project's own for pre-K;
   - call common mistakes and lesson ideas AI suggestions, and credit their source (`<kit>/reference/NOTICE.md`).
4. **Offer a next step** if the teacher wants material for a standard: `lesson-pack` makes it.

The plugin ships tools, schemas, `sources.json`, `kit_data.py`, and `lookup.py` rather than pre-bundled state catalogs or a prescribed HTML page; the repository has a standalone page builder if a static site is wanted.

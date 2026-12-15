---
name: story-lesson
description: Make a story lesson for one gap in a student's math, told in the world the student loves (a dinosaur dig, a kitchen, a stadium) as a living animated scene with a moving camera, where every number is checked by code before it is shown; it plays in the Lesson tab of a page with the worksheet and the answer key, in whatever language the students read. Use when a teacher asks for a story, a more engaging or cinematic animation, a lesson set in the student's interest, or a story version of an existing lesson pack, for content from grade 3 through high school.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Story lesson

Replace `<skill-dir>` with this `SKILL.md`'s directory. Run commands from the teacher's working folder.

1. Reuse an existing `pack.toml` or ask once for missing inputs (gap, content grade, language, themed world). Never ask for or write student names. Look up standards with `python3 "<skill-dir>/scripts/lookup.py"` and inspect schema with `python3 "<skill-dir>/scripts/pack_file.py" --schema` (examples in `reference/pack-format.md`). Checks are JavaScript unless the file says otherwise. Where every check fits the kit's math language, put `checker = "dsl"` at the top of the file and write the checks in it: `reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks. The `rust-checks` skill teaches that language in full.
2. Write `story.js` (`export default function story(S)` — see `scripts/web/stage.js` header for live `S` API): map math onto world objects, optionally declare local PNG/JPEG/WebP artwork in `images: { key: "assets/..." }` (inlined by `build_page.py`, preloaded before frame 1, and drawn with `S.image(g, key, x, y, w, h, opts)`), show the wrong idea on an object (never a person/student) and mark its math `{ mistake: true }`, drive ambient motion via `a`, and verify every number with `S.confirm` (it takes true or false: compare with `.eq`).
3. Validate & build:
   ```sh
   python3 "<skill-dir>/scripts/pack_file.py" pack.toml
   node "<skill-dir>/scripts/check_answers.mjs" pack.toml --story story.js
   python3 "<skill-dir>/scripts/build_page.py" pack.toml --story story.js --out page.html
   ```
   Resolve every `FAIL` and `look` the checks print. Disclose what code did not check (teaching quality, wording, language fluency, what a solution step says outside `{}` and `{kept.NAME}`).

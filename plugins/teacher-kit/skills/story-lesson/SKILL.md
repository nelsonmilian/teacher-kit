---
name: story-lesson
description: Make a story lesson for one gap in a student's math, told in the world the student loves (a dinosaur dig, a kitchen, a stadium) as a living animated scene with a moving camera, whose every number is worked out and checked by code when the page is built; it plays in the Lesson tab of a page with the worksheet and the answer key, in whatever language the students read. Use when a teacher asks for a story, a more engaging or cinematic animation, a lesson set in the student's interest, or a story version of an existing lesson pack, for content from grade 3 through high school. A short step-by-step animation beside a worksheet is lesson-pack.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Story lesson

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses. Run commands from the teacher's working folder.

1. Reuse an existing `pack.toml` or ask once for missing inputs (gap, content grade, language, themed world, standards). Never ask for or write student names. Check `python3 "<kit>/scripts/kit_data.py" list` / `lookup.py frameworks`: if the teacher's framework is installed, look up codes with `python3 "<kit>/scripts/lookup.py" benchmark WORDS --grade N --framework ID` (cite in `[cite]` with `format_version = 2`); otherwise prefer `[[standard]]` from teacher wording, or offer `python3 "<kit>/scripts/kit_data.py" install --framework ID` for hosted Florida packs or `--from PATH` for local-only/other catalogs. Inspect schema with `python3 "<kit>/scripts/pack_file.py" --schema` (examples in `<kit>/reference/pack-format.md`). Every check is written in the math engine's language: `<kit>/reference/pack-format.md`, "Checks in the DSL", lists what that language has and what it lacks, and the `math-engine` skill teaches it in full.
2. Write `story.js` (`export default function story(S)` — see `<kit>/scripts/web/stage.js` header for live `S` API): map math onto world objects, optionally declare local PNG/JPEG/WebP artwork in `images: { key: "assets/..." }` (inlined by `build_page.py`, preloaded before frame 1, and drawn with `S.image(g, key, x, y, w, h, opts)`), show the wrong idea on an object (never a person/student) and mark its math `{ mistake: true }`, and drive ambient motion via `a`. Declare the story's math beside its function: `export const checked = { values: { half: "3/6" }, facts: [["3/6 == 1/2", "3 of 6 bones is 1/2"]] }`, each an expression in the math engine's language (`<kit>/reference/math-engine.md`), a value optionally `[expression, form]`. The build works each out with the Rust engine and reads every caption and piece of math; the story reads `S.values.half.text`, `.latex` or `.number` and works no math out as it plays. A number it draws in words is written in the story or comes from `S.values`; arithmetic for pixels, time and the camera is drawing.
3. Validate & build:
   ```sh
   python3 "<kit>/scripts/pack_file.py" pack.toml
   node "<kit>/scripts/check_answers.mjs" pack.toml --story story.js
   python3 "<kit>/scripts/build_page.py" pack.toml --story story.js --out page.html
   ```
   Resolve every `FAIL` and `look` the checks print. Disclose what code did not check (teaching quality, wording, language fluency, what a solution step says outside `{}` and `{kept.NAME}`).

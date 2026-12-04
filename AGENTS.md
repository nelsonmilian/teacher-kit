# Repository Guidelines

## Project Structure

Teacher Kit is a plugin for Codex and Claude. Math is its first subject component. `src/` contains Python validators, page builders, and the Node answer checker. `web/` holds the browser JavaScript and CSS. `reference/` contains standards data and the pack and plan format guides. `samples/` contains runnable lesson packs, plans, and story scripts. `docs/` holds screenshots and artwork, and `tools/` contains development scripts.

The portable Agent Plugins manifest and the Codex and Claude manifests share the skills in `plugins/teacher-kit/skills/`. Keep all three manifest names and versions aligned. Edit subject skill instructions in `components/math/skills/` and the shared `kit-check` instructions in the plugin. New subjects can add `components/<subject>/skills/<skill>/SKILL.md` using unique skill names. Edit shared sources in `src/`, `web/`, or `reference/`, then run `python3 tools/sync_skills.py` to update the bundled copies. Use `--check` to verify synchronization.

## Build and Test Commands

Use Python 3.11 or newer, uv, and Node.js. Run commands from the repository root.

- `python3 tools/build_site.py --out _site` builds the sample pages and Standards Map. Open the generated pages locally.
- `uv run python -m pytest -m "not browser"` checks packs, plans, builders, tooling, and plugin packaging.
- `node --test web/test/*.test.mjs` checks browser logic, including exact answers, rendering, and the story stage.
- `python3 tools/get_chrome.py` installs the pinned headless Chrome once. Then run `uv run python -m pytest -m browser` to exercise generated pages in Chrome.
- `python3 tools/build_menu.py` records the pictures and clips in `docs/animation-menu/` again. Run it after changing the tables in `reference/animation-guide.md`. It needs the pinned Chrome, ffmpeg, and the internet.

Run all three test suites before committing. The project uses no hosted CI.

`docs/not-built-yet.md` lists what the kit cannot make today. When you build something on it, take it off in the same change. When you find something a teacher could ask for that the kit cannot make, add it with what to use until then.

## Style and Testing

Use four spaces and `snake_case` for Python, and two spaces and `camelCase` for JavaScript. Follow nearby code for formatting. Use lowercase, hyphenated names for sample and skill folders, such as `trig-first-look`.

Put Python tests in `tests/test_*.py` and use descriptive `test_*` function names. Put Node tests in `web/test/*.test.mjs` and describe the behavior in each test name. Keep answer checks computational and use synthetic examples in fixtures.

## Commits and Pull Requests

Use a short, descriptive subject that names the change, as in `Typeset with MathJax instead of manim-web (0.10.0)`. In pull requests, describe the change and its effect on teachers, list the checks you ran, link related issues where available, and include screenshots for visible page changes.

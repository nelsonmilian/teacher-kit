# Contributing to Teacher Kit

Teachers, curriculum specialists, and developers can all contribute. Math is the first subject. Classroom feedback, clearer prompts, and examples from other subjects help shape what comes next.

## Share a classroom example

[Open an issue](https://github.com/nelsonmilian/teacher-kit/issues/new) with the grade or course, what you asked the kit to do, what it produced, and what you wanted instead. For example, if a worksheet lets a student get the right answer using the wrong reasoning, include the problem and explain both ways of solving it. Use invented student work and remove identifying details from screenshots. You can contribute this way without running any code.

## Choose where to make a change

The skills are grouped by what they are for, and [the skills map](docs/skills.md) shows each group and which skill hands a teacher to which.

| Contribution | Where to start |
| --- | --- |
| Improve a teaching interview across subjects | Edit [the shared skills](components/shared/skills). Keep subject-specific examples and builders in their subject component when they need their own resources. |
| Improve a math workflow | Edit its source instructions in [components/math/skills](components/math/skills). Put a runnable example in [samples](samples). |
| Improve how checks are written in the math engine's language | Edit [the math-engine skill](components/math-engine/skills/math-engine/SKILL.md) and [its guide](reference/math-engine.md). The engine itself is in [rust](rust). |
| Add a subject or standards framework | Describe one teacher request and the result it should produce. For a framework, include its subject, jurisdiction, edition, and official source. Standards catalogs are optional data packs installed in `~/.teacher-kit/` (not stored in this repo; see [the catalog schema](reference/standards/README.md)). |
| Fix a tool or generated page | Edit Python tools in [src](src) or browser code in [web](web). Keep to [the tiers](docs/architecture-tiers.md): what the agent hands a teacher works its math out when it is built and carries no engine or grader. For data and attribution, see [reference](reference) and its [notices](reference/NOTICE.md). |

## The math engine

The kit works out the answers of a worksheet, a lesson plan or a story in its math engine, written in Rust and run as WebAssembly when a page is built. Lean proves the Rust code. Try `node src/math_engine.mjs teach '3x+2=5'` or `node src/math_engine.mjs teach 'x^2=12'`: Rust writes an English or Spanish lesson and checks proposed linear steps against the original assignment. Grade 7 covers one-step inequalities and two-step equations. Grade 8 adds variables on both sides, all or no solutions, inequalities with graphs and exact square and cube roots. Read [what Lean proves about the Rust code](tools/standard_audit/rust_proof/README.md) for the supported input forms and remaining assumptions.

The [math capability map](docs/math-capabilities.md) groups the 635 Florida benchmarks by shared work. See which theorems about the Rust code a benchmark rests on and what each benchmark still requires. [The tiers](docs/architecture-tiers.md) say what runs where: the engine works a page's math out when it is built, and the page a teacher gets carries no engine.

## Install from a terminal

The whole plugin is what installs: its skills share one copy of the scripts and the reference data, so a skill folder uploaded on its own is not supported. Claude Code, Codex, claude.ai and chatgpt.com are tested this way; the Claude and Codex desktop apps and Cowork are not yet.

Run the two commands for your app.

**Codex**

```sh
codex plugin marketplace add nelsonmilian/teacher-kit
codex plugin add teacher-kit@teacher-kit
```

**Claude Code**

```sh
claude plugin marketplace add nelsonmilian/teacher-kit
claude plugin install teacher-kit@teacher-kit
```

Start a new session after installation. The two guided interviews are `$teacher-kit:create-lesson` and `$teacher-kit:create-enrichment` in Codex, or `/teacher-kit:create-lesson` and `/teacher-kit:create-enrichment` in Claude Code.

**Grok Build and Google Antigravity.** Clone the repository and run `grok plugin install ./plugins/teacher-kit` or `agy plugin install ./plugins/teacher-kit` from its root.

## Package a ZIP for a Claude user

From the repository root, run this command to package the committed plugin. Give the resulting ZIP to the teacher for upload in **Customize → Plugins → Add**.

```sh
git archive --format=zip --output=teacher-kit-claude.zip HEAD:plugins/teacher-kit .claude-plugin skills scripts reference LICENSE
```

## Bootstrap data packs

This repository keeps tools, skills, schemas, and [`reference/sources.json`](reference/sources.json)—not standards catalogs or Marble topics. Before running the audit, standards map, or full-data checks, install the hosted Florida data packs into your profile (`~/.teacher-kit/` by default, or set `KIT_PROFILE`):

```sh
python3 src/kit_data.py install --all
```

- **Hosted packs (`nelsonmilian/teacher-kit-data`):** Florida B.E.S.T. (`us-fl.best-math-2025`), Florida Early Learning 4-K (`us-fl.early-learning-math-2017`), B1G-M alignment, and project-authored 4-K prerequisites. `kit_data.py` prints licence, source, and size before downloading and verifies SHA-256 digests and schemas.
- **Local-only packs:** Texas, California, Massachusetts, and Marble topics are never downloaded automatically; supply them locally with `python3 src/kit_data.py install --from PATH`.
- **Without packs:** `python3 tools/check.py` never downloads; it runs core and synthetic tests and skips `@pytest.mark.data` tests cleanly. `python3 tools/check.py --release` fails fast if the hosted packs are missing.

## Build and test

Work from the repository root with Python 3.11 or newer, uv, and Node.js. After editing packaged skill instructions, scripts, or references, run `python3 tools/sync_skills.py` and include the updated copies in your change. The plugin carries one copy of the scripts and the reference data, in `plugins/teacher-kit/scripts` and `plugins/teacher-kit/reference`, beside its `skills/`, and a skill reaches them as `<kit>`, `../..` from its `SKILL.md`. `NEEDS` in [the sync tool](tools/sync_skills.py) is the packaging manifest: what each skill runs and reads. The plugin carries what some skill needs and nothing else, and the tests hold each `SKILL.md` to its own entry, so a skill that needs a new script or data file gets it in its entry.

To try a local checkout, use one of these commands from the repository root.

- **Codex.** In a profile without the GitHub marketplace of the same name, run `codex plugin marketplace add .` and then `codex plugin add teacher-kit@teacher-kit`.
- **Claude Code.** Run `claude --plugin-dir ./plugins/teacher-kit`.
- **Sample pages.** Run `python3 tools/build_site.py --out _site` and open `_site/index.html` to browse the samples and Standards Map.
- **Documentation website.** Run `python3 tools/build_docs.py --out _docs` and open `_docs/index.html` to read the documentation with its links, source files and images working offline. Add `--serve` to serve it at `http://127.0.0.1:8765/`.
- **Sample pictures.** Each sample keeps its pictures in its own folder: `worksheet.png`, its lesson or story as `lesson.gif` or `story.gif`, and `plan.png` for a plan. After changing a sample, run `python3 tools/build_sample_pictures.py <sample>` to draw them again.

Run `python3 tools/check.py --browser` before committing. The first command sets up the pinned browser once. The browser gate is a smoke test: one built page of each artifact and of each family of drawing, the tier boundary, a page with no network and the layout checks. `--sweep` adds the full sweep, every sample, fixture and reviewed pack one test each, and `--release` runs it. The answer box, the page students answer on screen, is off by default; add `--answer-box` to test it too ([the tiers](docs/architecture-tiers.md)).

```sh
python3 tools/get_chrome.py
uv run python -m pytest -m "not browser"
node --test web/test/*.test.mjs
uv run python -m pytest -m browser
```

The pinned browser is cached in `.cache/chrome`. Set `KIT_CHROME` to use another executable.

## Submit a pull request

Describe what changes for a teacher and how you checked it. Link a related issue if one exists. For a visible change, include a screenshot of the generated page. For a content change, include a before-and-after example so another teacher can review the wording and reasoning.

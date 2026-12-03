# How Teacher Kit is built

One package supplies two shared teaching interviews, seven math skills, and an environment check. Codex, Claude, and compatible Agent Plugins clients read their manifests from the same package and load the same `skills/` directory. Math currently uses Florida B.E.S.T. standards. Subject selection and support for additional standards frameworks are future work. [Portable manifest](../plugins/teacher-kit/plugin.json) · [Contributor guide](../CONTRIBUTING.md)

## Repository layout

| Path | Contents |
| --- | --- |
| [components/shared/skills](../components/shared/skills) | Teacher interviews for introducing an idea and following up on a sticking point |
| [components/math/skills](../components/math/skills) | Source instructions for the seven math skills |
| [plugins/teacher-kit](../plugins/teacher-kit) | Installable package, host manifests, and shared `kit-check` instructions |
| [src](../src) | Builders, validators, standards and topic lookup, learner plans, and privacy scanning |
| [web](../web) | Browser rendering, exact answer checks, and animation players |
| [reference](../reference) | Florida benchmarks and links, math topics, teaching methods, and file format guides |
| [samples](../samples) | Example packs, animations, and a lesson plan |
| [tools](../tools) | Packaging, sample site generation, and reference data tools |

`tools/sync_skills.py` assembles self-contained skills because Claude can load one skill’s files at a time. The packaging tests check that bundled copies match their sources and that the manifest names and versions agree. [Sync tool](../tools/sync_skills.py) · [Packaging tests](../tests/test_plugin.py)

## Other apps

- **Meta Muse.** Meta describes Muse skills as built in and developed by Meta. It also documents custom connectors for external services. We found no documented way to install Teacher Kit’s plugin or skill folders in Muse. [Muse skills](https://www.meta.com/help/superintelligence/2797651547267109/) · [Muse connectors](https://www.meta.com/help/superintelligence/1687253048996149/)
- **Grok Bot.** Teachers can ask a Bot to save a conversation that worked as a private skill. For example, after a useful lesson-planning conversation, ask “Save the interview we just used as a private skill.” Grok also offers packaged skills through **Connect apps**. Installation of Teacher Kit’s full package, including its answer checks and animation builder, is unverified in Grok Bot. [Grok Bot skills and routines](https://docs.grok.com/grok-bot/skills-routines-and-automations)
- **Grok Build.** The terminal app accepts local plugin folders. Grok Build 1.0.77 validated Teacher Kit 0.17.0 and recognized its skills directory. [Terminal installation](../CONTRIBUTING.md#install-from-a-terminal) · [Grok Build plugin guide](https://docs.grok.com/build/features/skills-plugins-marketplaces)

## How pages and checks work

- **Worksheets and keys.** Python’s standard library reads the pack TOML and assembles a single HTML file. The browser renders the problems, answer key, themes, and tabs. MathJax typesets equations. [Pack format](../reference/pack-format.md) · [Page builder](../src/build_page.py) · [Worksheet renderer](../web/pages.js)
- **Answer checks.** The browser normally runs the checks in a worker with a five-second timeout for the set. The worker uses sval if its evaluation policy blocks dynamic JavaScript. If worker creation fails, the page attempts to run the checks directly. The checker rejects simple direct returns such as `return 6`. Node can run the same checks on packs or lesson plans before delivery. [Browser checks](../web/checks.js) · [Exact arithmetic](../web/core.js) · [Node checker](../src/check_answers.mjs)
- **Lesson plans.** The builder validates timing, teaching phases, benchmark codes, required translations, and patterns that may identify a student in the plan text. The generated page executes the exit question’s answer check when it opens. [Plan format](../reference/plan-format.md) · [Plan builder](../src/lesson_plan.py) · [Browser check](../web/plan.js)
- **Animation and story lessons.** The animation player uses manim-web 0.42.0 for equation transforms and removes leftover equations after a morph. It lights the stage so solids show their faces, and it puts the view back on the whole stage each time a lesson is replayed. The authoring guide asks lesson authors to avoid the italic p glyph because that release renders it incorrectly. The canvas story player draws each scene from the story clock so the teacher can move between steps or scrub directly to a point. [Animation guide](../reference/animation-guide.md) · [Story guide](../reference/story-guide.md) · [Story stage](../web/stage.js)
- **Standards Map.** The map links 565 benchmark codes across 115 standards to Florida’s official document and uses descriptions written for this project. Vertical alignment comes from Florida’s B.E.S.T. Instructional Guides. The topic map links each benchmark to up to three topics. [Map builder](../src/build_map.py) · [Topic map](../reference/best-topics.json) · [Reference notices](../reference/NOTICE.md)

## Credits and licences

- Nelson Milian built Teacher Kit with Claude Code and Codex. The code is MIT licensed. [License](../LICENSE)
- Math topics, prerequisite links, and common mistakes come from Marble’s os-taxonomy. The data uses ODbL 1.0 and the text uses CC BY-SA 4.0. [Marble’s os-taxonomy](https://github.com/withmarbleapp/os-taxonomy) · [Reference notices](../reference/NOTICE.md)
- The Florida Department of Education provides the benchmark codes and mathematical thinking and reasoning practices in its B.E.S.T. Standards for Mathematics. The vertical alignment lists come from its instructional guides. [Reference notices](../reference/NOTICE.md)
- The lesson-plan interview adapts `grilling` from Matt Pocock’s skills (MIT, copyright 2026 Matt Pocock). Socratic tutoring adapts `socratic-tutor` from Jane Street Agent Skills (MIT, copyright 2026 Jane Street Group, LLC). [Matt Pocock’s skills](https://github.com/mattpocock/skills) · [Jane Street Agent Skills](https://github.com/janestreet/agent_skills) · [License notices](../reference/NOTICE.md)
- The canvas story stage uses a gait solver ported from line-art-animation (MIT, copyright 2026 JDhruv14) and draws its people in the same line-art style. Its chalkboard follows anidoodle (Apache 2.0). [line-art-animation](https://github.com/JDhruv14/line-art-animation) · [anidoodle](https://github.com/alexgreensh/anidoodle)
- Rough.js (MIT) draws the sketch look. The paper look follows papercraft (MIT). Story lessons use techniques from huashu-art-motion, including a moving camera and color cues. Teacher Kit implements the chalkboard, paper look, and story stage. [Rough.js](https://roughjs.com) · [papercraft](https://github.com/kixhar/papercraft) · [huashu-art-motion](https://github.com/alchaincyf/huashu-art-motion)
- Generated pages use MathJax for typesetting (Apache 2.0), manim-web for animated lessons (MIT), and sval for answer checks in artifact viewers that disallow `eval` (MIT). [MathJax](https://www.mathjax.org) · [manim-web](https://github.com/maloyan/manim-web) · [sval](https://github.com/Siubaak/sval)

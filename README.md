# Teacher Kit

Teacher Kit is an open-source toolkit for teachers to plan lessons, understand student thinking, and create classroom materials. It runs as a plugin in Codex and Claude. Its first subject is **math, from grade 3 through high school**, with alignment to Florida’s B.E.S.T. mathematics standards.

[Install](#install) · [Try a prompt](#first-run) · [See a worksheet](#a-worked-example) · [Contribute](CONTRIBUTING.md)

## Install

### Codex

**Terminal**

```sh
codex plugin marketplace add nelsonmilian/teacher-kit
codex plugin add teacher-kit@teacher-kit
```

**ChatGPT desktop app.** Open **Plugins → Add plugin marketplace** and enter `nelsonmilian/teacher-kit`. Open **Teacher Kit** in that marketplace and install it.

Start a new Codex session after installation. [Codex plugin commands](https://learn.chatgpt.com/docs/developer-commands#codex-plugin)

### Claude Code

**Terminal**

```sh
claude plugin marketplace add nelsonmilian/teacher-kit
claude plugin install teacher-kit@teacher-kit
```

**Inside Claude Code**

```text
/plugin marketplace add nelsonmilian/teacher-kit
/plugin install teacher-kit@teacher-kit
```

Start a new session or run `/reload-plugins`. If you previously installed Math Challenge Kit, disable it after installing Teacher Kit. [Claude Code plugin guide](https://code.claude.com/docs/en/plugins/install)

### Claude web and desktop

1. Open **Customize → Plugins → Add → Add marketplace**. If you’re using Cowork, open the **Cowork** tab first.
2. Choose **Add from a repository** and enter `https://github.com/nelsonmilian/teacher-kit`.
3. Open **Discover**, select **Teacher Kit**, and click **Add**. Enable code execution in Settings to build lesson files.

You can also upload a ZIP of the `plugins/teacher-kit` folder. [Claude plugin guide](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)

### Ask your assistant to help install

Paste this into Codex or Claude with the name of the app you use.

> Help me install Teacher Kit in [name of app]. Follow the matching steps at https://github.com/nelsonmilian/teacher-kit#install and guide me through any steps I need to do in the app. Then show me how to run the Teacher Kit check.

### Grok Build and Google Antigravity

Clone the repository with `git clone https://github.com/nelsonmilian/teacher-kit.git`. From the `teacher-kit` directory, run the command for your host.

| Host | Command |
| --- | --- |
| Grok Build CLI | `grok plugin install ./plugins/teacher-kit` |
| Google Antigravity CLI | `agy plugin install ./plugins/teacher-kit` |

## First run

Ask **“Run the Teacher Kit check.”** In Claude Code, you can also run `/teacher-kit:kit-check`. The check reports whether Python 3.11 or newer is available to build pages, whether Node.js can run answer checks before delivery, and whether the session can reach the CDN used by the HTML pages.

Then try a request like this one.

> My student thinks a 3-to-4 ratio becomes 19-to-20 because both numbers went up by 16. Make a football-themed worksheet that helps them see how equivalent ratios work.

Open the generated HTML in a browser with internet access. Use the browser’s Print command for the worksheet, answer key, or lesson plan. The page itself runs the answer checks when it opens, including on computers without Node.js.

## What you can ask the math component

| Ask Teacher Kit | What you get |
| --- | --- |
| “What does this answer tell me about how the student was thinking?” | A reading of the work, a likely misconception, and questions you can use to check your interpretation. |
| “Help me plan a Socratic lesson on trig ratios.” | A short interview and a printable lesson plan after you confirm the details. |
| “Make a worksheet for a student who adds the same amount to both parts of a ratio.” | A worked example, practice through challenge problems, and a checked answer key with hints. |
| “Make it a story about a dinosaur dig.” | An optional animated story that presents the math alongside the worksheet and key. |
| “Write six challenge problems on grade 6 ratios for a strong 4th grader.” | Original contest-style problems with two answer checks each. |
| “This student has multi-digit multiplication secure. What are they ready for?” | Topics to teach next based on the prerequisites the student has mastered. |
| “Show me what this standard builds on.” | Florida benchmarks and prerequisite links in the Standards Map. |

Teacher Kit uses the grade level of the material so a student can work above or below their enrolled grade. Ask for materials in the language your students read. A pack can show one language or two side by side. You can also request a theme such as soccer, baking, or music and use it in the problems and page design.

### A worked example

The football worksheet asks how many passing plays go with 20 running plays when there are 3 passes for every 4 runs. The key shows why adding 16 to both numbers gives 19 and why scaling both by 5 gives 15. The optional animation shows the five groups of plays and changes the equation one step at a time. [Football lesson pack source](samples/football-game-plan)

![Football-themed ratio worksheet with a worked example and a grid for showing work](docs/football-worksheet.png)

### Lesson plans

Teacher Kit asks in short rounds about the learning goal, audience, timing, student starting point, teaching method, and quick check. Say **“one at a time”** for a slower interview or **“you decide the rest”** for a proposed plan to review. Once you confirm, it produces a printable plan with timed steps, questions to ask, mistakes to watch for, and linked Florida benchmarks.

The kit supports explicit instruction, worked examples, problem-first discussion, Socratic tutoring, and concrete–pictorial–abstract instruction. The Socratic sample is a 45-minute trigonometry lesson for one student using cut-out triangles. [Teaching methods and sources](reference/teaching-methods.md) · [Sample lesson plan](samples/trig-first-look/plan.toml)

### The Standards Map

Browse Florida’s B.E.S.T. mathematics standards from grade 3 through high school. Each card links to the official standard and shows its benchmarks and common misconceptions. Use the Connections view to see how topics build on each other. High school benchmarks have fewer ready-made lesson ideas, so describing the gap helps Teacher Kit tailor the materials.

## What the kit checks

- **Math answers.** The page recomputes answers using exact values. A failed check identifies the problem and hides the worksheet and key. Challenge problems are checked two ways. For packs targeting a misconception, the key can show the wrong answer that misconception produces.
- **Lesson structure.** The validator checks Florida benchmark codes, the order required by the teaching method, whether the steps fit the allotted minutes, and the quick-check answer.
- **Optional animations.** The Checks tab reports whether displayed numbers were verified and flags layout issues such as overlapping text or content cut off at the edge.

Review wording, translations, and whether a lesson fits your students before sharing it. Treat suggested misconceptions as leads to explore with the student. [Where the topic data comes from](reference/NOTICE.md)

## Student privacy

Remove names and identifying details before sharing student work with your AI assistant. The kit scans pasted text and lesson plans for common identifiers. The scan can miss an unlabelled first name and does not read photos, so crop identifying details out of images yourself. Learner plans use a code such as `S07` and are kept in files you control. Follow your school or district’s rules when sending student work to an AI service.

## Contribute

Teachers can share classroom examples or report problems without writing code. Contributors can improve prompts, samples, and teaching methods or propose another subject or standards framework. The guide covers how to build the sample pages and test changes. [Contributor guide](CONTRIBUTING.md) · [How the plugin is built](docs/architecture.md)

Teacher Kit’s code is MIT licensed. Reference data and third-party material have their own notices. [License](LICENSE) · [Reference notices](reference/NOTICE.md) · [Credits](docs/architecture.md#credits-and-licences)

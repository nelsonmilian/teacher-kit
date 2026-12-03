# ![Teacher Kit](docs/teacher-kit-banner.svg)

Teacher Kit helps you create materials that build on what each student already understands. You choose what to teach next and how to show it. The kit brings that idea into the classroom as a diagram, an animation, a worked example, or a set of practice problems.

[Install](#install) · [Try a prompt](#first-run) · [Watch a lesson](#a-first-look-at-decimals) · [See a worksheet](#a-worked-example) · [Contribute](CONTRIBUTING.md)

## Install

Teacher Kit runs as a plugin in Codex and Claude.

The repository is private during development. Until it opens to the public, GitHub installs require an account with repository access and Git credentials that work in your install environment.

### Codex

**Terminal**

```sh
codex plugin marketplace add nelsonmilian/teacher-kit
codex plugin add teacher-kit@teacher-kit
```

**ChatGPT desktop app.** In Codex, choose **Add plugin marketplace** and enter `nelsonmilian/teacher-kit`. Open **Teacher Kit** in that marketplace and install it. [GitHub marketplace example](https://github.com/openai/community-plugins#add-it-to-codex)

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

Use a Claude account with plugin access. For a repository Claude can fetch, add it as a marketplace.

1. Open **Customize → Plugins → Add → Add marketplace**. If you’re using Cowork, open the **Cowork** tab first.
2. Choose **Add from a repository** and enter `https://github.com/nelsonmilian/teacher-kit`.
3. Open **Discover**, select **Teacher Kit**, and click **Add**.

If Claude can’t fetch the private repo, create a plugin ZIP from a local Git checkout and use the plugin upload option in **Customize → Plugins → Add**.

```sh
git archive --format=zip --output=teacher-kit-claude.zip HEAD:plugins/teacher-kit .claude-plugin skills LICENSE
```

Enable **Create and edit files** (also called **Code execution and file creation**) in Claude to build lesson files. [Claude plugin guide](https://support.claude.com/en/articles/13837440-use-plugins-in-claude) · [File creation settings](https://support.claude.com/en/articles/12111783-create-and-edit-files-with-claude)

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

Ask **“Run the Teacher Kit check.”** In Claude Code, you can also run `/teacher-kit:kit-check`. The check reports whether the session has Python 3.11 or newer and detects Node.js for optional answer checks before delivery. It also tests whether that session can reach the animation library on jsDelivr.

To introduce a new idea or revisit a sticking point, start with one of the guided interviews. In Codex CLI, type `$` to select a skill or open `/skills`. [Codex skill guide](https://learn.chatgpt.com/docs/build-skills)

| Starting point | Codex skill | Claude Code command |
| --- | --- | --- |
| Teach a new idea | `$teacher-kit:create-lesson` | `/teacher-kit:create-lesson` |
| Help with one step | `$teacher-kit:create-enrichment` | `/teacher-kit:create-enrichment` |

Try “Help me introduce decimals with an animation” or “My student can shade four tenths, then writes 4. What should I try next?” The assistant asks a focused question and uses your answer to shape the activity.

You can also request a specific material directly.

> My student thinks a 3-to-4 ratio becomes 19-to-20 because both numbers went up by 16. Make a football-themed worksheet that helps them see how equivalent ratios work.

Open the generated HTML in a browser with internet access so it can load math typesetting and any animation libraries. To print, select the Worksheet or Key tab, or open the lesson plan, and use your browser’s Print command. The browser runs the pack’s answer checks or the plan’s quick check when the page opens. Node.js is optional.

## What you can ask the math component

Math is Teacher Kit’s first subject and covers grade 3 through high school. Math lesson packs and plans use Florida’s B.E.S.T. benchmark codes.

| Ask Teacher Kit | What you get |
| --- | --- |
| “What does this answer tell me about how the student was thinking?” | A reading of the work, a likely misconception, and questions you can use to check your interpretation. |
| “Help me plan a Socratic lesson on trig ratios.” | A short interview and a printable lesson plan after you confirm the details. |
| “Make a worksheet for a student who adds the same amount to both parts of a ratio.” | A worked example, practice through challenge problems, and a checked answer key with hints. |
| “Make it a story about a dinosaur dig.” | An optional animated story that presents the math alongside the worksheet and key. |
| “Write six challenge problems on grade 6 ratios for a strong 4th grader.” | A contest-style set. The skill asks the assistant to write new problems and supply two ways to calculate each answer. |
| “This student has multi-digit multiplication secure. What are they ready for?” | Topics to teach next based on the prerequisites the student has mastered. |
| “Show me what this standard builds on.” | Florida benchmarks and prerequisite links in the Standards Map. |

Specify the grade level of the material, which can differ from the student’s enrolled grade. A pack can display one language or two side by side. English and Spanish page labels are built in. For other languages, the pack also supplies translated labels. You can request a theme such as soccer, baking, or music for the problems and page design. [Pack format](reference/pack-format.md)

### A first look at decimals

Three of ten equal strips are shaded. How much of the square is that? This ten-step animation connects the picture to “three tenths,” then to 3/10 and 0.3. Learners finish by reading a fresh picture and drawing one for 0.8. [Lesson and worksheet source](samples/decimals-first-look)

![Animated lesson showing one whole square divided into ten equal strips, with three strips shaded to represent 0.3.](docs/decimals-first-look.gif)

### A worked example

The football worksheet asks how many passing plays go with 20 running plays when there are 3 passes for every 4 runs. The key shows why adding 16 to both numbers gives 19 and why scaling both by 5 gives 15. The optional animation shows the five groups of plays and changes the equation one step at a time. [Football lesson pack source](samples/football-game-plan)

![Football-themed ratio worksheet with a worked example and a grid for showing work](docs/football-worksheet.png)

### Lesson plans

The lesson-plan skill guides the assistant to ask in short rounds about the goal, audience, timing, starting point, teaching method, and quick check. Say **“one question at a time”** to change the pace or **“you decide the rest”** for a summary to review. After you confirm, the skill builds a printable plan with timed steps, questions to ask, mistakes to watch for, and linked Florida benchmarks.

The lesson planner supports explicit instruction, worked examples, problem-first discussion, Socratic tutoring for one student or a small group, and concrete–pictorial–abstract instruction. The Socratic sample is a 45-minute trigonometry lesson for one student using cut-out triangles. [Teaching methods and sources](reference/teaching-methods.md) · [Sample lesson plan](samples/trig-first-look/plan.toml)

### The Standards Map

Browse Florida’s B.E.S.T. mathematics standards from grade 3 through high school. Each card links to the official document. Open a card to see its benchmarks and suggested misconceptions where topic data is available. The Connections view shows links between standards drawn from Florida’s instructional guides. Many high school benchmarks lack a matching lesson idea, so describe the difficulty you see in the student’s work.

## What the kit checks

- **Math answers.** The page runs each problem’s check code and compares numeric results exactly. A failed problem check identifies the problem and hides the worksheet and key. If the viewer can’t run the checks, the key stays hidden. Challenge problems require two check snippets that agree with the key. Where the pack includes code that models a misconception, the key can also show the answer that reasoning produces.
- **Lesson plans.** The Python validator checks the Florida benchmark codes, teaching phases, and that the timed steps add up. The browser runs the plan’s quick-check code and reveals the answer when it passes. The optional Node.js checker can run that calculation before delivery.
- **Optional animations.** The Checks tab lists the numerical checks supplied by the lesson script and reports layout issues detected during playback, such as overlapping or clipped text.

Review the wording, translations, and fit for your students before sharing a lesson. For challenge sets, review whether the two calculations really use different methods. Treat suggested misconceptions as leads to explore with the student. [Where the topic data comes from](reference/NOTICE.md)

## Student privacy

Remove names and identifying details before sharing student work with your AI assistant. The student-work review skill calls a text scanner before interpreting pasted work, and the lesson-plan validator scans plan text. The scanner looks for patterns such as labelled names, email addresses, and phone numbers. Inspect photos yourself and crop out identifying details before upload. Learner plans use a code such as `S07` and are stored as files you keep. Follow your school or district’s rules when sharing student work with an AI service.

## Contribute

Teachers can share classroom examples or report problems without writing code. Contributors can improve prompts, samples, and teaching methods or propose another subject or standards framework. The guide covers how to build the sample pages and test changes. [Contributor guide](CONTRIBUTING.md) · [How the plugin is built](docs/architecture.md)

Nelson Milian built Teacher Kit with Claude Code and Codex. The code is MIT licensed. Reference data and third-party material have their own notices. [License](LICENSE) · [Reference notices](reference/NOTICE.md) · [Credits](docs/architecture.md#credits-and-licences)

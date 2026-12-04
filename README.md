# ![Teacher Kit](docs/teacher-kit-banner.svg)

Teacher Kit helps you create materials that build on what each student already understands. You choose what to teach next and how to show it. The kit brings that idea into the classroom as a diagram, an animation, a worked example, or a set of practice problems.

[Install](#install) · [Try a prompt](#first-run) · [Watch a lesson](#a-first-look-at-decimals) · [See a worksheet](#a-worked-example) · [Contribute](CONTRIBUTING.md)

## Install

Teacher Kit is an add-on for Claude and Codex. It’s still in development.

For guided setup, paste this request into Claude or Codex.

> Help me install Teacher Kit from nelsonmilian/teacher-kit. Walk me through one step at a time and tell me what to click.

### Claude on the web or desktop

Use a Claude account with access to plugins.

1. Open **Customize** in the sidebar and select **Plugins**. In Cowork, open the **Cowork** tab first.
2. Select **Add → Add marketplace → Add from a repository**. Paste `https://github.com/nelsonmilian/teacher-kit`.
3. Open **Discover**, choose **Teacher Kit**, and click **Add**. [Claude plugin guide](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)

If Claude can’t create a worksheet after installation, check that file creation is enabled. [Claude file settings](https://support.claude.com/en/articles/12111783-create-and-edit-files-with-claude)

### Codex in the ChatGPT desktop app

1. In Codex, open the **Plugins** directory and choose **Add plugin marketplace**.
2. Paste `nelsonmilian/teacher-kit` into **Source** and add it.
3. Select **Teacher Kit**, click **Install**, and start a new Codex chat. [Codex installation guide](https://github.com/openai/community-plugins#add-it-to-codex)

### Claude Code

Paste this line into Claude Code and follow the prompts. Then start a new session. [Claude Code plugin guide](https://code.claude.com/docs/en/plugins/install#add-and-install-in-a-session)

```text
/plugin install teacher-kit --marketplace nelsonmilian/teacher-kit
```

Using Meta Muse or Grok Bot? Full Teacher Kit installation is unverified in both. [What works in other apps](docs/architecture.md#other-apps)

## First run

Start with something your students can already do, what you want to teach next, and how you’d like to show it. You can use either teaching interview in any subject.

- **Introduce an idea.** “My students can retell a story. I want them to compare how two characters describe the same event. Help me plan a discussion about point of view.”
- **Revisit a sticking point.** “My student can read the labeled numbers on a thermometer. I want to practice reading the marks in between. Help me make a short activity using two drawings.”

Teacher Kit asks a question at a time and uses your answers to draft a teaching sequence or follow-up activity in the conversation.

## What you can ask the math component

Math is the first subject with its own tools. You can make printable materials with checked answers and build animations for grade 3 through high school, and look up Florida’s B.E.S.T. math standards from kindergarten up. [Math guide](components/math/README.md)

| Ask Teacher Kit | What you get |
| --- | --- |
| “What does this answer tell me about how the student was thinking?” | A reading of the work, a likely misconception, and questions you can use to check your interpretation. |
| “Help me plan a Socratic lesson on trig ratios.” | A short interview and a printable lesson plan after you confirm the details. |
| “Make a worksheet for a student who adds the same amount to both parts of a ratio.” | A worked example, practice through challenge problems, and a checked answer key with hints and a worked solution for every problem. |
| “Make a sheet where students try the area of a triangle before I teach the formula.” | A worksheet with the triangles drawn on grids, no worked example, and an open question whose key says what to look for. |
| “Make it a story about a dinosaur dig.” | An optional animated story that presents the math alongside the worksheet and key. |
| “Write six challenge problems on grade 6 ratios for a strong 4th grader.” | A contest-style set. The skill asks the assistant to write new problems and supply two ways to calculate each answer. |
| “This student has multi-digit multiplication secure. What are they ready for?” | Topics to teach next based on the prerequisites the student has mastered. |
| “Show me what this Florida math standard builds on.” | Related benchmarks in the Florida Math Standards Map. |

Specify the grade level of the material, which can differ from the student’s enrolled grade. A pack can display one language or two side by side. English and Spanish page labels are built in. For other languages, the pack also supplies translated labels. You can request a theme such as soccer, baking, or music for the problems and page design. [Pack format](reference/pack-format.md)

### A first look at decimals

Three of ten equal strips are shaded. How much of the square is that? This ten-step animation connects the picture to “three tenths,” then to 3/10 and 0.3. Learners finish by reading a fresh picture and drawing one for 0.8. [Lesson and worksheet source](samples/decimals-first-look)

![Animated lesson showing one whole square divided into ten equal strips, with three strips shaded to represent 0.3.](docs/decimals-first-look.gif)

### What an animation can show

An animated lesson is put together from pictures and motions that have each been tried: a number line, a pen that draws a shape, one shape turning into another, a box that turns. Ask for any of them by name, or let the assistant choose what suits the idea. [See every picture and motion](docs/animation-menu/README.md)

<img src="docs/animation-menu/a-pen-draws-it.gif" alt="A pen draws a rectangle." width="32%"> <img src="docs/animation-menu/one-shape-turns-into-another.gif" alt="A rectangle turns into a circle." width="32%"> <img src="docs/animation-menu/a-solid-turns.gif" alt="A cube turns to show its other faces." width="32%">

### A worked example

The football worksheet asks how many passing plays go with 20 running plays when there are 3 passes for every 4 runs. The key shows why adding 16 to both numbers gives 19 and why scaling both by 5 gives 15. The optional animation shows the five groups of plays and changes the equation one step at a time. [Football lesson pack source](samples/football-game-plan)

![Football-themed ratio worksheet with a worked example and a grid for showing work](docs/football-worksheet.png)

### Lesson plans

The lesson-plan skill guides the assistant to ask in short rounds about the goal, audience, timing, starting point, teaching method, and quick check. Say **“one question at a time”** to change the pace or **“you decide the rest”** for a summary to review. After you confirm, the skill builds a printable plan with timed steps, questions to ask, mistakes to watch for, and linked Florida benchmarks.

The lesson planner supports explicit instruction, worked examples, problem-first discussion, Socratic tutoring for one student or a small group, and concrete–pictorial–abstract instruction. The Socratic sample is a 45-minute trigonometry lesson for one student using cut-out triangles. [Teaching methods and sources](reference/teaching-methods.md) · [Sample lesson plan](samples/trig-first-look/plan.toml)

## Student privacy

Remove names and identifying details before sharing student work with your AI assistant. The student-work review skill calls a text scanner before interpreting pasted work, and the lesson-plan validator scans plan text. The scanner looks for patterns such as labelled names, email addresses, and phone numbers. Inspect photos yourself and crop out identifying details before upload. Learner plans use a code such as `S07` and are stored as files you keep. Follow your school or district’s rules when sharing student work with an AI service.

## Contribute

Teachers can share classroom examples or report problems without writing code. Contributors can improve prompts, samples, and teaching methods or propose another subject or standards framework. [Contributor guide](CONTRIBUTING.md) · [Terminal installation and other apps](CONTRIBUTING.md#install-from-a-terminal) · [How the plugin is built](docs/architecture.md)

Nelson Milian built Teacher Kit with Claude Code and Codex. The code is MIT licensed. Reference data and third-party material have their own notices. [License](LICENSE) · [Reference notices](reference/NOTICE.md) · [Credits](docs/architecture.md#credits-and-licences)

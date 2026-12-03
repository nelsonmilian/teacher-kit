# ![Teacher Kit](docs/teacher-kit-banner.svg)

Teacher Kit helps you create materials that build on what each student already understands. You choose what to teach next and how to show it. The kit brings that idea into the classroom as a diagram, an animation, a worked example, or a set of practice problems.

[Install](#install) · [Try a prompt](#first-run) · [Watch a lesson](#a-first-look-at-decimals) · [See a worksheet](#a-worked-example) · [Contribute](CONTRIBUTING.md)

## Install

Teacher Kit is an add-on for Claude and Codex. It’s private while we develop it. To install it from GitHub, you’ll need an account with access to Teacher Kit.

For guided setup, paste this request into Claude or Codex.

> Help me install Teacher Kit from nelsonmilian/teacher-kit. Walk me through one step at a time and tell me what to click.

### Claude on the web or desktop

Use a Claude account with access to plugins.

1. Open **Customize** in the sidebar and select **Plugins**. In Cowork, open the **Cowork** tab first.
2. Select **Add → Add marketplace → Add from a repository**. Paste `https://github.com/nelsonmilian/teacher-kit`.
3. Open **Discover**, choose **Teacher Kit**, and click **Add**. [Claude plugin guide](https://support.claude.com/en/articles/13837440-use-plugins-in-claude)

If Claude can’t open the private link, ask the person who invited you for the Teacher Kit ZIP file. In **Customize → Plugins → Add**, choose the upload option and select that file. If Claude can’t create a worksheet after installation, check that file creation is enabled. [Claude file settings](https://support.claude.com/en/articles/12111783-create-and-edit-files-with-claude)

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

Ask **“Run the Teacher Kit check.”** It tells you whether your setup can create lesson pages and reach the service that plays animations.

Then describe one thing you want to teach. You can copy either example.

- **Introduce an idea.** “My students can count shaded strips. I want to use a square divided into ten equal parts to introduce decimals. Help me make an animation.”
- **Revisit a sticking point.** “My student can shade four tenths but writes 4. I want them to connect the picture to 0.4. Help me make a short practice activity.”

Open the lesson page in a browser while connected to the internet. To print a worksheet or answer key, choose the **Worksheet** or **Key** tab and use your browser’s **Print** option.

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

- **Worksheets.** When you open the page, it calculates each answer and compares it with the key. If an answer fails the check, the page hides the key. Open the **Checks** tab to see which problem needs attention.
- **Lesson plans.** The kit checks the timing, the order of the teaching steps, and the benchmark codes. The plan page also checks the answer to the final question.
- **Animations.** After playing the lesson, open **Checks** to see which calculations were verified and whether the player found overlapping or cut-off text.

Before sharing materials, read the questions as your students would. Check that the wording, examples, and language fit what you want to teach. [How the checks work](docs/architecture.md#how-pages-and-checks-work)

## Student privacy

Remove names and identifying details before sharing student work with your AI assistant. The student-work review skill calls a text scanner before interpreting pasted work, and the lesson-plan validator scans plan text. The scanner looks for patterns such as labelled names, email addresses, and phone numbers. Inspect photos yourself and crop out identifying details before upload. Learner plans use a code such as `S07` and are stored as files you keep. Follow your school or district’s rules when sharing student work with an AI service.

## Contribute

Teachers can share classroom examples or report problems without writing code. Contributors can improve prompts, samples, and teaching methods or propose another subject or standards framework. [Contributor guide](CONTRIBUTING.md) · [Terminal installation and other apps](CONTRIBUTING.md#install-from-a-terminal) · [How the plugin is built](docs/architecture.md)

Nelson Milian built Teacher Kit with Claude Code and Codex. The code is MIT licensed. Reference data and third-party material have their own notices. [License](LICENSE) · [Reference notices](reference/NOTICE.md) · [Credits](docs/architecture.md#credits-and-licences)

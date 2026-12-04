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

Math is the first subject with its own tools. From pre-K through high school you can make printable materials with checked answers, and hands-on activities with cards and boards to print. You can build animations for grade 3 through high school, and look up Florida’s B.E.S.T. math standards from kindergarten up. Materials can work to any standard you bring, from Florida or anywhere else. [Math guide](components/math/README.md)

| Ask Teacher Kit | What you get |
| --- | --- |
| “What does this answer tell me about how the student was thinking?” | A reading of the work, a likely misconception, and questions you can use to check your interpretation. |
| “Help me plan a Socratic lesson on trig ratios.” | A short interview and a printable lesson plan after you confirm the details. |
| “Make a worksheet for a student who adds the same amount to both parts of a ratio.” | A worked example, practice through challenge problems, and a checked answer key with hints and a worked solution for every problem. |
| “Make a sheet where students try the area of a triangle before I teach the formula.” | A worksheet with the triangles drawn on grids, no worked example, and an open question whose key says what to look for. |
| “Here is our pre-K standard on shapes. What can you make for it?” | Choices built from the standard’s own words: an activity card for the adult, cards and a mat to print and cut out, and a short sheet read aloud. |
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

### A sheet for children who do not read yet

For pre-K and kindergarten the worksheet is a different page. An adult reads each short direction aloud, and the child answers by circling, drawing a line, drawing, or writing one number. The kit has its own pictures of things to count and sort, and the assistant can draw one it lacks, so “Color the tallest candle” works even though the kit has no candle. The answer key shows the page finished. Each answer is still worked out by code, read off the picture itself. [Kindergarten sample source](samples/counting-to-five)

![Kindergarten worksheet with large pictures: four frogs to count with the numbers 3, 4 and 5 to circle, five ducks with a box to write the number in, and groups to match to number cards.](docs/young-worksheet.png)

### Things to do, and things to print

Young children often meet an idea with things in their hands before they meet it on paper, and many standards ask for work with objects. So a pack can hold an activity card for the adult who leads the activity, and pages to print for it: cards to cut out, a board, a spinner, a mat. A pack can have these beside a worksheet or with no worksheet at all. No program checks a card or a page to print, so read them through before you use them. This sample works to three of Florida’s standards for four-year-olds. [Pre-K sample source](samples/shapes-sort-and-make)

![Activity card for the adult: two activities on triangles, each with what it practises, what you need, what to do, what to ask, and what to watch and listen for.](docs/activity-card.png)

![Twelve shape cards to cut out along dashed lines: triangles of several sizes turned several ways, and shapes that are not triangles.](docs/shape-cards.png)

### Graphs and geometry from the numbers

A problem's picture is drawn from its own numbers, so the key cannot disagree with it: a bar graph, a line plot, a circle graph, a box plot, a plane with axes for points, lines and curves, and a hundred chart. A bar graph can lie on its side or stand two bars to a name, and a number line can show an inequality. A check reads the same numbers from the picture. For geometry there is a protractor with an angle to read, and a cylinder, cone, sphere, pyramid or prism with its measurements. For anything else, the assistant sets down shapes, circles, angles and labels exactly where it says, which draws an angle with its size, a circle with its radius or the net of a solid. [Grade 3 sample source](samples/garden-graphs)

![Grade 3 worksheet on reading graphs: a worked example with a bar graph, then a bar graph to compare two bars, a line plot of sunflower heights, a bar graph with one bar left to draw, and a circle graph of seeds planted.](docs/graphs-worksheet.png)

### Any standard

Florida’s B.E.S.T. benchmarks from kindergarten to high school and Florida’s standards for four-year-olds come with the kit. For any other standard, give the assistant its wording or its document. The page prints the standard as you gave it. The kit holds no list to check it against, so confirm the code and the wording yourself. [From a standard to what to make](reference/from-a-standard.md)

### Lesson plans

The lesson-plan skill guides the assistant to ask in short rounds about the goal, audience, timing, starting point, teaching method, and quick check. Say **“one question at a time”** to change the pace or **“you decide the rest”** for a summary to review. After you confirm, the skill builds a printable plan with timed steps, questions to ask, mistakes to watch for, and linked Florida benchmarks.

The lesson planner supports explicit instruction, worked examples, problem-first discussion, Socratic tutoring for one student or a small group, and concrete–pictorial–abstract instruction. The Socratic sample is a 45-minute trigonometry lesson for one student using cut-out triangles. [Teaching methods and sources](reference/teaching-methods.md) · [Sample lesson plan](samples/trig-first-look/plan.toml)

## Student privacy

Remove names and identifying details before sharing student work with your AI assistant. The student-work review skill calls a text scanner before interpreting pasted work, and the lesson-plan validator scans plan text. The scanner looks for patterns such as labelled names, email addresses, and phone numbers. Inspect photos yourself and crop out identifying details before upload. Learner plans use a code such as `S07` and are stored as files you keep. Follow your school or district’s rules when sharing student work with an AI service.

## Contribute

Teachers can share classroom examples or report problems without writing code. Contributors can improve prompts, samples, and teaching methods or propose another subject or standards framework. [Contributor guide](CONTRIBUTING.md) · [What is not built yet](docs/not-built-yet.md) · [Terminal installation and other apps](CONTRIBUTING.md#install-from-a-terminal) · [How the plugin is built](docs/architecture.md)

Nelson Milian built Teacher Kit with Claude Code and Codex. The code is MIT licensed. Reference data and third-party material have their own notices. [License](LICENSE) · [Reference notices](reference/NOTICE.md) · [Credits](docs/architecture.md#credits-and-licences)

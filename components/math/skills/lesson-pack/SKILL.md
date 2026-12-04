---
name: lesson-pack
description: Make a lesson pack for one gap in a student's math or for any standard a teacher brings, themed on what the student loves (football, soccer or anything else), as one page with a printable worksheet and an answer key whose every answer is checked by running code, hands-on activities with a card for the adult and pages to print (cards to cut out, a board, a spinner, a mat), plus an animated lesson only if the teacher wants one, in whatever language the students read. Use when a teacher names a misconception, a skill or a standard (Florida's or any other) to work on in content from pre-K through high school, asks for practice problems, a worksheet with an answer key, an activity, a game, a center, cards or an animated explanation, wants another kind of worksheet (worked examples to study or finish, a problem to try before it is taught, a mixed review, a sheet for young children who do not read yet), or wants material to follow a spot-the-thinking report.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Lesson pack

Make a worksheet to practise one gap and an answer key the teacher can trust. The worksheet opens with a worked example, so it shows what is wanted on its own. The kit is a toolkit: an animated lesson is one more tool, made only when the teacher wants it.

Practice on one gap is the usual sheet, and the same pack makes other kinds when the teacher wants one. A pack can also hold things to do with the hands: a card for the adult who leads an activity, and pages to print for it. For the youngest children those often serve a standard better than a sheet does. The teacher decides how to teach. Offer what the kit can make, and leave the choice with them.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## 1. Settle what is wanted

When a teaching interview led here, use its agreed starting point, goal, and format. For a first introduction, describe what the learner can already do and the connection they are learning to make. Present a possible mistake as a question unless the teacher observed it.

Ask only for what you do not already know, in one message:

- **The gap:** the misconception or skill to work on. The more exact the better: "adds the denominators" beats "fractions". A teacher may name a standard in its place, from Florida or from anywhere else: step 2 says how to bring it in.
- **The grade level of the content.** This is not the student's own grade. An advanced 4th grader may be working on grade 6 ratios.
- **Whether the children read the sheet themselves.** In pre-K and kindergarten they do not: an adult reads it to them, so make the sheet for young children (step 3) unless the teacher says otherwise. In grade 1 and 2, ask which the teacher wants. From grade 3 up, do not ask.
- **Something to do, something on paper, or both.** Ask this for pre-K to grade 2, and whenever the teacher asks for an activity, a game, a center or cards, or the standard asks for work with objects. Offer the choices in one line each: an activity card with pages to print, a sheet, or both. Say that young children usually meet an idea with things in their hands before a sheet. Default for pre-K and kindergarten: both. The teacher chooses.
- **Language:** the language the students read. Any language works: English, Spanish, Haitian Creole, Portuguese, Vietnamese and so on. Usually one. Two side by side only if the teacher asks, for a student learning English who reads both. Do not ask if the conversation already says.
- **What the student loves,** if anything: anything at all, such as dinosaurs, baking, basketball or music. The problems will be written in that world and the pages drawn in a look made for it (football and soccer have ready-made looks; for anything else, make one as `reference/themes.md` shows). If the teacher has a learner plan file, read its likes instead of asking. When the teacher says "football", ask whether they mean American football or soccer: in almost every language but American English, football (fútbol, foutbòl, futebol) means soccer.
- **How many problems, and the mix of levels.** Offer the default in the question, so a yes accepts it: six problems, three `practice`, two `stretch`, one `challenge`. Any mix works as long as there is at least one problem at each level. A sheet for young children has no levels: offer two or three activities to a page, and one or two for pre-K.
- **An animated lesson?** Ask once: "Would you like an animated lesson to present as well?" Default: no. Make one only if the teacher says yes or asked for it.

Do not ask what kind of sheet when the teacher asked for practice on a gap: make that. When the teacher asks for something else, asks what else is possible, or describes a step that practice on one gap does not fit (trying a problem before it is taught, studying worked examples, going back over older topics), read `reference/worksheet-types.md`. It describes each kind of sheet, what it suits, what studies found and with whom, and what the kit makes today. Say what the options are in a few plain lines and let the teacher choose. Do not argue for one, and do not promise a sheet that guide says the kit does not make.

Never ask for, use or write a student's name. The pack is about a gap, not a child.

## 2. Look it up

```
python3 "<skill-dir>/scripts/lookup.py" topic WORDS
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N
```

The first prints the common mistakes for the topic and what it builds on. The second prints Florida B.E.S.T. benchmark codes, kindergarten to high school. Use only codes it returned. The mistake lists are AI-written suggestions (see `reference/NOTICE.md`): use them for ideas, and let the teacher's description of the gap lead.

Any standard can be the starting point:

- **Florida's standards for four-year-olds:** `--grade PK` prints them. They are not B.E.S.T. benchmarks, so the pack cites one in a `[[standard]]` table.
- **A standard from anywhere else** (another state's, Common Core, a pre-K framework, another country's curriculum, a school's own goal): ask the teacher for its wording or its document, and cite it in a `[[standard]]` table. The kit holds no list of these. Never write a code or a wording from memory.

Then read `reference/from-a-standard.md`. It goes from what a standard asks a child to do to the tools that serve it, on a sheet and in the hands, and says what the kit does not draw. Read it whenever the pack starts from a standard, and always for pre-K to grade 2.

## 3. Write the pack

Read `reference/pack-format.md` first: the file format, a complete example and the rules. If there is a theme, read `reference/themes.md` too. Work in a new folder named for the topic, in a place the teacher can open or download files from.

The worksheet shows what is wanted: write the worked example (`[example]`, solved step by step with the method the lesson teaches) and a `work` line on every problem saying what to show in the grid. Leave the worked example out only when the teacher chose a sheet for trying a problem first.

The key shows how each problem is solved: give every problem that has an answer a solution (`[problem.solution]`), one way to solve it step by step, in the method the pack teaches. The hints are what to say to a stuck student and never give the answer. The solution is the whole working, so the teacher can compare a response with it line by line. Where a problem asks for a list or a count, write the list out. End the last step on `{}`: the key prints the checked answer there. Work every step out, because only that answer is checked by a program.

**Things to do and things to print.** An activity for an adult to lead is an `[[activity]]` table: what it practises, what to gather, what to do step by step, and optionally what to ask, what to watch for and how to make it easier or harder. A page to print is a `[[material]]` table: pieces drawn with the same pictures a problem uses, as cards to cut apart or as a board or a mat to use whole. A pack can hold these beside its worksheet, or with no worksheet at all. Read "Things to do and things to print" in `reference/pack-format.md` first. Write a card for the adult who will lead it, who may be an aide or a parent. Ask for things a classroom already has. Make each activity your own: never copy a published game, its name, its board or its characters.

**For children who do not read yet**, the pack says `sheet = "young"` and is a shorter, different thing. Read "A sheet for young children" in `reference/pack-format.md` before you write one. It has no worked example, levels, forms, work lines or solutions, and the three paragraphs above and the list under "Aim the problems at the gap" do not apply to it. Each activity is one short direction for an adult to read aloud and a large picture, and the child answers by doing: circling one of the `choices`, marking the things that fit (`pick`, or `objects` or a `scene` with a `mark`: a circle, a cross, a box, a color, or two of these at once, or a number written by each thing to put them in order), drawing a line from each thing to its partner (`match`), drawing what comes next (`pattern`), finishing a picture, drawing, or writing one numeral in a box. Write the direction the way an adult would say it to the child. Use the kit's pictures of things, in colours and sizes. When the thing wanted is not among them (a candle, a dinosaur, a cupcake), draw it in the pack: "A thing of your own" in `reference/pack-format.md` shows how, and how to draw one a child knows at a glance. Then build the page and look at what you drew. Give the sheet its line for the adult (`[for_adult]`): what it practises and how to use it. Every answer still has a check, and the check reads the answer off the picture. Hints are optional: write one when there is something useful to say to a child who is stuck. Make the activities your own. Counting, matching, sorting and patterns are common to every early classroom, but never copy or imitate the pages, characters or pictures of a published workbook.

`reference/pack-format.md` lists what a sheet can hold besides text. Use what fits the idea and the kind of sheet:

- **A picture** beside or above a problem, drawn from its numbers: a number line (with points, hops or an inequality shaded on it), a strip diagram, a shaded fraction, a table, a flat shape with or without a grid, a box, another solid with its measurements (a cylinder, a cone, a sphere, a pyramid, a prism), a protractor with an angle to read; graphs drawn from their data (a bar graph, upright or on its side, with up to three bars to a name, or a histogram; a line plot, a circle graph, a box plot, a plane with axes holding points, segments, lines and curves, and a chart of numbers such as a hundred chart); and for the early years, objects to count (as shapes, solids or small pictures of real things, in a colour and a size), a ten frame, a five frame, a number card, a number path, base-ten blocks, a number bond, tally marks, a pictograph, a clock, coins and bills, a ruler; a spinner; a scene, where you set things, labels and lines down wherever you want them, at any size and turned, for whatever no other picture draws, and geometry with them (a shape through its corners, a circle by its radius, an arc for an angle, a dot for a point), so an angle, a circle with its radius, a triangle with its marks or the net of a solid can be drawn exactly; and pictures a child answers on, by marking the things that fit (a circle round them, a cross, a box, a colour, or a number by each), joining two rows with lines, or drawing what comes next in a pattern. Things to pick from can have heights or lengths to compare: the tallest, the longest. These settings combine, so make the activity the teacher describes ("color the tallest candle") from them, and do not offer only the ones the guide shows. A thing the kit does not draw, the pack can. When a problem is about something that can be seen, show it, and never let the picture give the answer away. When a problem asks what its picture shows (how many, what time, how long), take the answer from the picture in the check (`figure`), so the key cannot disagree with what is drawn. When the work is to finish or draw a picture, give the key the finished one (`key_figure`), with `{}` where the checked answer goes. When shown steps have blanks or a mistake, give the key the finished steps (`key_steps`).
- **A solution shown on the sheet** (`steps`) to study, to finish where it has blanks, or to correct where it has a mistake.
- **An open problem** (`open = true`) that asks for an explanation, a drawing or an example. No program checks it. The key prints what to look for.

Aim the problems at the gap:

- **Traps.** In at least two problems, the misconception must lead to a different, believable wrong answer. Give each of them a `trap`: code that works out that wrong answer the way a student with the gap would. The page confirms it differs from the right answer, and the key prints it, so the teacher knows what that answer means when it turns up. If a trap gives the right answer, change the numbers: that problem cannot show the gap.
- **Forms.** Give every problem a `form` and use at least three: the idea straight on, a missing number, working backwards, comparing, finding someone's mistake and so on (`reference/pack-format.md` lists them). A student who has learned only a routine is caught by a form they have not met.
- Rise gently: `practice` uses the idea directly, `stretch` adds a step or an awkward number, `challenge` asks the student to reason about the idea itself.
- Keep the arithmetic inside the grade level of the content, so the idea is the hard part.

## 4. Write the lesson, if the teacher wants one

Skip this step unless the teacher asked for an animated lesson. Read `reference/animation-guide.md` first: a complete example, what the kit gives you, the rules, and the pictures and motions to choose from. Before you write, choose the picture a teacher would draw for this idea and how each step moves, so this lesson does not look like every other one. Write the lesson as `lesson.js` in the same folder. Show the student's wrong step kindly, then build the idea that works, and use `k.morph` for every step of algebra so the student sees each piece move. Confirm every result with `k.confirm`.

Writing a clear animation is the hardest step. If the teacher can choose the model, suggest Opus for it.

When the teacher wants a lesson to present and the pack has a theme, a story lesson is another choice: the
`story-lesson` skill tells the same idea as a living scene in the student's world, on the same page.

## 5. Check it

```
python3 "<skill-dir>/scripts/pack_file.py" pack.toml
node "<skill-dir>/scripts/check_answers.mjs" pack.toml
```

The first checks the pack's structure and says what the pack holds. The second runs every answer check, if Node is here (it usually is in Claude Code; skip it if `node` is missing: the page runs the same checks when it opens). Every line must say `ok`. If a check disagrees with an answer, solve the problem a third way to find out which is wrong. Never change an answer just to match a check. A pack with no worksheet has no answers to check, and the second command says so.

## 6. Build the page

```
python3 "<skill-dir>/scripts/build_page.py" pack.toml --out page.html
```

Add `--lesson lesson.js` only if you wrote a lesson. A pack in two languages opens in the first; add `--lang both` to open side by side. The teacher can switch on the page. The page holds a tab for each thing the pack has: the activity card, the pages to print, the worksheet, the answer key and the Checks, and the lesson if there is one. It works in any browser with internet, and prints from there.

## 7. Show it

- **In Codex:** link the generated HTML file in the workspace.
- **In Claude Code, with the Artifact tool:** also build `--fragment --out page-artifact.html` and publish that file as an artifact, so the teacher can open it from a link. If you can open pages in a browser, look at the worksheet and key, at any activity card and every page to print, and play any lesson through, looking at every step.
- **In claude.ai:** save `page.html` where the teacher can download it, and tell them to open it in a browser. Inside the chat it cannot print.
- In either place, when the pack has a worksheet, ask the teacher to open the **Checks** tab. It must say that every answer was confirmed, and for a page with a lesson, that the layout check found nothing. If it lists a layout problem, fix the lesson and build again.

## 8. Hand over

List the files. Then say, in a few lines:

- **Checked by code:** every answer on the key, each time the page opens, including which things a key circles, colours, crosses out or joins on a picture; that each trap's wrong answer differs from the right one; and every statement a lesson shows through `k.confirm`.
- **Not checked by code:** the wording of the problems, the language, the steps of each solution on the key before its answer, whether a picture or a shown solution agrees with its problem (unless the check reads the answer from the picture), what to look for in any open problem, any activity card and any page to print (there is no answer in them to work out, so read the card through and look at each page), a standard cited in a `[[standard]]` table (it is printed as given: ask the teacher to check its code and wording against their document), and whether a lesson teaches well. Say which part of the standard the materials practise and which they do not reach. For a sheet for young children, add: whether a child of that age can do what each direction asks, which only the teacher can judge; and that a page which asks about colour needs a colour printer. If you drew a thing yourself, say which, because no program judges a drawing: ask the teacher to look at it. Ask the teacher to read the problems, and watch any lesson, before using them. Say which languages you wrote that no fluent speaker has read yet. For a language the kit does not ship, that includes the words the sheet prints (Name, Answer, the level names).

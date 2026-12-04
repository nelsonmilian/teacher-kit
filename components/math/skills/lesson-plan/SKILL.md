---
name: lesson-plan
description: Interview a teacher, in short rounds of questions each with a recommended answer, until the two of you agree on one math lesson for a class, a small group or one student, then write it as a printable plan with timed steps, the questions to ask, the mistakes to watch for, a quick check whose answer is worked out by code, the standards it works to (Florida B.E.S.T. benchmarks, or any standard the teacher brings) and a teaching method the teacher chose. Use when a teacher asks for a lesson plan, asks how to teach a topic, or wants to plan a lesson, a tutoring session or an intervention.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Lesson plan

Interview the teacher until you share one understanding of the lesson. Then write it down as a plan they can print.

Scripts are in the `scripts` folder next to this file, and the guides are in `reference`. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## How the interview works

The lesson is a tree of decisions: each decision opens the ones that hang off it. You cannot sensibly ask about the method before you know who the lesson is for, or about the quick check before you know the goal.

Ask in **rounds**. A round asks every decision that is ready to be asked: those whose own prerequisites are already settled, and nothing that depends on another question in the same round. Number the questions, give your recommended answer to each, and word each question so that "yes" accepts your recommendation. Then stop and wait for the answers. The teacher can answer the whole round by number ("1 yes, 2 the second one, 3 no, 40 minutes").

Write a round like this:

```
**Q1. Who the lesson is for.** A class, a small group, or one student? Your notes mention a tutoring slot, so I would plan for one student.
Recommended: one student.

**Q2. ...**
Recommended: ...
```

After each round, work out what the answers have made ready and ask that next. A round usually has two to five questions; a plan usually takes three or four rounds.

**Facts are yours; decisions are the teacher's.** Never ask the teacher something the scripts can tell you. Look facts up between rounds and use them in your recommendations:

```
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N     the benchmark codes, in Florida's order
python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade PK    Florida's standards for four-year-olds, which a plan cites in a [[standard]] table
python3 "<skill-dir>/scripts/lookup.py" links CODE                   what the benchmark builds on and leads to, from Florida's guides
python3 "<skill-dir>/scripts/lookup.py" topic WORDS                  what it rests on, and the mistakes students commonly make
python3 "<skill-dir>/scripts/learner_plan.py" show plan-S07.json      where one learner is, if the teacher keeps a learner plan
```

Never answer a decision yourself, even when your recommendation seems obvious: put it to the teacher and wait. If the teacher says "one question at a time", ask one per message from then on. If they say "that's enough" or "you decide the rest", stop asking, use your recommendations for whatever is left, and list those as yours when you summarise.

**The interview is done when nothing is left unasked.** Then summarise the whole lesson in a few lines (goal, who, time, method, the steps with minutes, the quick check) and ask whether that is the lesson. Write no files until the teacher says yes.

This way of interviewing is adapted from the `grilling` skill by Matt Pocock (MIT licence; see `reference/NOTICE.md`).

## The decisions, and what each one waits for

**Ready at once.** Ask these in the first round, leaving out any the teacher has already answered:

1. **What to teach:** a topic, a standard (a Florida benchmark, or one from anywhere else: another state's, Common Core, a pre-K framework, a school's own goal), or a gap the teacher has seen in students' work. For a standard the kit holds no list of, ask for its wording or its document, and never write a code or a wording from memory: `reference/plan-format.md` shows how a plan cites it, under "Standards". If they paste student work, run `python3 "<skill-dir>/scripts/privacy_scan.py" -` on it first and do not go on while it says REMOVE.
2. **Who it is for:** a class, a small group, or one student; and the grade level of the content, which may be above the students' own grade.
3. **How long:** minutes, 10 to 120.
4. **The plan's language:** the language the teacher plans in, which may be any language. Usually one.

If the teacher has a learner plan file, read it instead of asking where the student is.

**After what and who are settled,** look up the benchmark, its links and the topic. When the lesson starts from a standard, read `reference/from-a-standard.md` too: it goes from what a standard asks a child to do to what the kit can make for it, on paper and in the hands, and says what is known about teaching the youngest children and from whom. Then ask:

5. **The goal:** one sentence saying what students can do at the end that they could not at the start. Recommend one from the benchmark.
6. **Where they start:** recommend from what the benchmark builds on (Florida's links) and the topic's "builds on" list, and ask whether those are secure. If they are not, say so: the lesson may need to start further back.
7. **The method:** read `reference/teaching-methods.md`, recommend one from its table with a one-line reason, and name one other that would also fit. When you recommend problem first, say what the research found for young learners and for skill practice.

**After the method and the goal are settled:**

8. **The steps and their minutes:** propose the whole sequence in the method's order (`teaching-methods.md` gives it) as one question. The teacher adjusts it.
9. **The heart of the lesson,** which depends on the method:
   - `explicit`: the examples you will model and the questions to ask during guided practice.
   - `worked-examples`: the examples, including one solution with the common mistake in it for students to fix.
   - `problem-first`: the problem itself, and the ways students are likely to try it.
   - `socratic`: the 2 to 10 subskills with a target level for each, and 3 to 5 diagnostic questions from easy to hard.
   - `cra`: the objects, the pictures, and the words used at every stage.
10. **The mistakes to watch for:** recommend from the topic's common mistakes, each with what it looks like and what to do.
11. **The quick check:** one question done alone at the end. Work its answer out in code before you recommend it.
12. **Florida's thinking and reasoning practices:** recommend the two or three the lesson really uses. Skip this question when the lesson works only to a standard that is not Florida's, unless the teacher asks for the practices.

**Last:**

13. **Support and stretch,** what the next lesson takes up, and **materials**. Recommend what the lesson itself needs: the board, paper, objects to handle, mini whiteboards. A plan must work with those alone. Then mention once that the kit can also make a worksheet and key, a challenge set, or an animated or story lesson to present, and put one in the plan only if the teacher says yes.

## Write the plan

Once the teacher confirms, read `reference/plan-format.md` and write `plan.toml` from what was decided. Do not add steps, questions or materials the teacher did not agree to.

```
python3 "<skill-dir>/scripts/lesson_plan.py" check plan.toml
node "<skill-dir>/scripts/check_answers.mjs" --plan plan.toml
python3 "<skill-dir>/scripts/lesson_plan.py" build plan.toml --out plan.html
```

The first must say the plan holds together. If it lists things to fix, fix them. If a fix would change a decision (for example, the minutes do not add up), ask the teacher which step gives way. The second must say `ok`; skip it if `node` is missing, because the page works the answer out when it opens. In Codex, link the generated HTML file in the workspace. In Claude Code with the Artifact tool, also build `--fragment --out plan-artifact.html` and publish that. In claude.ai, save `plan.html` where the teacher can download it.

## Hand over

List the files. Say what code checked: the minutes, the order of the method's steps, the Florida benchmark codes (a standard from anywhere else is printed as the teacher gave it, and no program checks it), the quick check's answer, and a scan for names, email addresses and phone numbers. Say what it did not check: whether this is good teaching for these students, which is the teacher's call.

Then offer to make the materials the plan names, using what was already decided: the benchmark, the goal, the grade, the language, the mistakes. Do not ask again about anything that is settled. A lesson pack, story lesson or challenge set is made with its own skill. A lesson pack can hold an activity card and pages to print (cards to cut out, a board, a spinner, a mat) as well as a worksheet, or in place of one.

## Rules

- Never ask for, use or write a student's name, or anything about a student's family, health or home. Call a student "the student" or by the code in their learner plan.
- Every problem in a plan is your own. Never reproduce a problem from a competition, a textbook or a website.
- The kit is a toolkit. Never build a step around an animation, a story or any kit page the teacher did not ask for.
- Research says what tends to work for whom. It does not overrule a teacher who knows the students. When the teacher chooses differently from your recommendation, write their choice without arguing.

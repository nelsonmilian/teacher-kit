---
name: learner-plan
description: Keep a teacher-held plan of where one learner is in math and what they love, and suggest what they are ready for next, including content above their grade. Use when a teacher asks what to teach next, what a topic builds on, wants to record that a student has a topic secure or is working on it, or wants to pace an advanced student through content from kindergarten through high school.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Learner plan

The teacher sets the pace. This skill keeps the record and suggests what could come next.

Scripts are in the `scripts` folder next to this file. In the commands below, replace `<skill-dir>` with the absolute directory containing this installed `SKILL.md`. Run the commands from the teacher’s working folder.

## The plan is a file the teacher keeps

A plan is one small file, such as `plan-S07.json`. It is named by a code the teacher chooses, with a digit in it. It never holds a name. If the teacher gives a name, ask for a code and do not repeat the name.

You do not remember anything between conversations. So:

- At the start, ask the teacher for the plan file, or make a new one.
- At the end, give the plan file back and tell the teacher to keep it. In claude.ai that means handing it over as a file to download.

## Commands

```
python3 "<skill-dir>/scripts/learner_plan.py" new S07 plan-S07.json
python3 "<skill-dir>/scripts/learner_plan.py" mark plan-S07.json TOPIC_ID secure --and-before
python3 "<skill-dir>/scripts/learner_plan.py" mark plan-S07.json TOPIC_ID working
python3 "<skill-dir>/scripts/learner_plan.py" next plan-S07.json
python3 "<skill-dir>/scripts/learner_plan.py" before TOPIC_ID
python3 "<skill-dir>/scripts/learner_plan.py" show plan-S07.json
python3 "<skill-dir>/scripts/learner_plan.py" likes plan-S07.json football
```

Find a topic's id with `python3 "<skill-dir>/scripts/lookup.py" topic WORDS`.

- `mark ... secure --and-before` also marks everything the topic cannot be learned without. Use it to place a learner quickly: "they have multi-digit multiplication secure" places everything under it.
- `next` lists topics whose requirements are all secure. Topics marked `working` come first.
- `before` lists what a topic builds on, nearest first. Use it when a topic is shaky and the cause may lie further back.
- Statuses are `not-started`, `working` and `secure`.
- `likes` records something the learner loves, in a few words, such as `football` or `space`. Lesson packs and challenge sets are then written about it. Record only interests the teacher states, never anything about the learner's family, health or home.

## Rules

- **Only the teacher changes a status.** Never mark a topic on your own judgement, even after reading strong work. Say what you saw and ask.
- `next` gives candidates, not a syllabus. Show the teacher the list with a sentence on each, and let them choose.
- Ages in the lists are the usual ages for a topic: kindergarten is about ages 5 to 6, grade 3 about 8 to 9, grade 8 about 13 to 14. A learner whose requirements are secure is ready for a topic whatever their age. Do not hold a strong student back because a topic is "for older children", and do not push one forward past a requirement that is not secure.
- The links between topics come from an open dataset (see `reference/NOTICE.md`). They are a sound guide to order, not a rule.
- For the Florida B.E.S.T. benchmark behind a topic, use `python3 "<skill-dir>/scripts/lookup.py" benchmark WORDS --grade N`. N is `K` for kindergarten, 1 to 8, or `912` for high school. `PK` prints Florida's standards for four-year-olds, which are not B.E.S.T. benchmarks.
- When the teacher picks a topic, offer the next step: a lesson pack if there is a gap, or a challenge set if the learner is ready for more.

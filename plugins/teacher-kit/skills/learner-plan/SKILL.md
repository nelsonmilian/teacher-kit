---
name: learner-plan
description: Keep a teacher-held plan of where one learner is in math and what they love, and suggest what they are ready for next, including content above their grade. Use when a teacher asks what to teach next, what a topic builds on, wants to record that a student has a topic secure or is working on it, or wants to pace an advanced student through content from kindergarten through high school.
license: MIT; the reference data has its own licences, see reference/NOTICE.md
---

# Learner plan

Replace `<kit>` with the plugin folder, `../..` from this `SKILL.md`'s directory: it holds the `scripts/` and `reference/` every skill uses.

- Plan files are teacher-held JSON named by a code with a digit (e.g., `plan-S07.json`), never a student name. Ask for the file at start and return it to keep.
- Use `python3 "<kit>/scripts/learner_plan.py"` (`--help` for subcommands) and `python3 "<kit>/scripts/lookup.py"`. `new`, `likes`, and `show` work without a topics pack; for `mark`, `next`, or `before` when no topics pack is installed, check `python3 "<kit>/scripts/kit_data.py" list` and tell the teacher how to install one (`--from PATH`).
- **Only the teacher changes a status.** Present `next` as candidates (not a syllabus), never hold an advanced learner back by age when prerequisites are secure, record only stated interests (never family/health/home), and treat topic links as a guide (`<kit>/reference/NOTICE.md`).

# Skills every subject shares

These skills belong to no one subject. Two are interviews a teacher can start for any lesson, and one checks that a session can build pages.

- **create-lesson** talks a teacher through introducing a new idea: what the learners know already, how to show the idea, and what to make of it. That can be an explanation in the chat, a lesson plan, a worksheet or a story. For math it hands the settled lesson to `lesson-plan`, `lesson-pack` or `story-lesson`. Ask "Help me plan a first lesson on equivalent fractions", or start it as `/teacher-kit:create-lesson` in Claude Code and `$teacher-kit:create-lesson` in Codex.
- **create-enrichment** starts from a lesson a student understands only in part. It finds the step where they get stuck and makes a short follow-up activity with a retry of their own. A student ready for harder math goes to `challenge-set` instead.
- **kit-check** checks that the session has Python 3.11 or newer and Node, which build a page and check each answer on it, and that it can reach the service the animations load from. Ask "Run the Teacher Kit check."

The interviews work any math they give in the chat out before they give it. They write it as items and run the plugin's checker on them, as [the format's "Items without a page"](../../reference/pack-format.md#items-without-a-page) shows.

Each skill's source is its `SKILL.md` in [skills](skills). `python3 tools/sync_skills.py` copies it into the plugin. [The skills map](../../docs/skills.md) shows where each one leads.

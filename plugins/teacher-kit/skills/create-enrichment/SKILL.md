---
name: create-enrichment
description: Interview a teacher about one sticking point in an existing lesson and create a short follow-up activity with an independent retry. Use when a student understands part of a lesson but gets stuck at a particular step, or when the teacher invokes create-enrichment and needs help choosing the follow-up.
license: MIT
---

# Create a follow-up activity

Start from the lesson the learner has already tried. If the teacher uses “enrichment” without saying why, ask whether they want help with a sticking point or a further challenge. For a student already secure and ready for harder math problems, use the installed `challenge-set` skill.

1. **Locate the break.** Ask for the last step the learner could do and what happened at the next one. Use the original prompt or a teacher's anonymous paraphrase. Ask one focused question at a time and wait. If the teacher has already described both steps, work from them.
2. **Test the explanation.** Treat an observed answer as evidence. For example, a learner might shade four of ten strips correctly and write 4. Ask “What would the 4 count if each entire square counted as one?” Use the response to decide whether to revisit the whole, the equal parts, or the notation. If the response is unavailable, give the teacher a short prompt with a next move for each likely answer.
3. **Reteach and retry.** Begin with the last successful step. Change one thing about the explanation, such as using a drawing or asking the learner to build the example. Give one similar item to try together, then a fresh one to try alone. Include the expected response, what reasoning to listen for, and what to revisit if the sticking point persists.

For pasted student work, run `python3 "<skill-dir>/scripts/privacy_scan.py" -` on the text before interpreting it. Ask for redaction of any REMOVE findings and clarification of LOOK findings. For an image, ask for a crop if identifying details are visible. Use the installed `spot-the-thinking` skill when the teacher wants a fuller interpretation of math work.

Deliver the short activity in the conversation unless the teacher chose a different format. For a checked math worksheet or animation, use the installed `lesson-pack` skill with the agreed sticking point and format. For a timed intervention plan, use `lesson-plan`. Carry forward the evidence and decisions so the teacher can pick up where they left off. With only this skill available, the teacher can still use the explanation, prompts, and retry directly.

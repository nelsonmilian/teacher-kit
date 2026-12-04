---
name: create-enrichment
description: Interview a teacher about one sticking point in an existing lesson and create a short follow-up activity with an independent retry. Use when a student understands part of a lesson but gets stuck at a particular step, or when the teacher invokes create-enrichment and needs help choosing the follow-up.
license: MIT
---

# Create a follow-up activity

Clarify whether "enrichment" means a sticking point or extension (route secure learners ready for harder math to `challenge-set`):
1. **Privacy:** run `python3 "<skill-dir>/scripts/privacy_scan.py" -` on pasted student work (stop on `REMOVE`, ask on `LOOK`); request a crop for images with identifying details.
2. **Locate & test:** identify the last successful step and break point; probe the reasoning behind observed answers (route deeper math work analysis to `spot-the-thinking`).
3. **Reteach & retry:** change one representation/move from the last working step, give one guided item + one fresh independent retry with listen-for cues. Route formal math outputs to `lesson-pack` or `lesson-plan`.

# The skills, and where each one hands a teacher next

Teacher Kit's skills are grouped by what they are for. Each skill's source is a `SKILL.md` under
`components/<group>/skills/<skill>/`. `python3 tools/sync_skills.py` copies it into the plugin, where
`plugins/teacher-kit/skills/` is one flat folder of skills. Beside it, `scripts/` and `reference/` hold one copy of what
the skills run and read, which each skill reaches as `<kit>`. `NEEDS` in the sync tool is that copy's manifest: what each
skill runs and reads. Edit the source, never the copy. [components/shared](../components/shared/README.md),
[components/math](../components/math/README.md) and [components/math-engine](../components/math-engine/README.md)
say what each group is for.

## The groups

| Group | Source | Skills | What they do |
| --- | --- | --- | --- |
| Entry interviews | [components/shared/skills](../components/shared/skills) | `create-lesson`, `create-enrichment` | Talk a teacher through what to teach, in any subject, and hand the math to a math workflow. |
| Math workflows | [components/math/skills](../components/math/skills) | `lesson-plan`, `lesson-pack`, `story-lesson`, `challenge-set`, `spot-the-thinking`, `learner-plan`, `standards-map` | Make what a teacher takes to class, with every answer worked out and checked when it is built. |
| Engine support | [components/math-engine/skills](../components/math-engine/skills) | `math-engine` | Teaches the math engine's language, for checks written in it (`checker = "dsl"`). |
| Setup check | [components/shared/skills](../components/shared/skills) | `kit-check` | Checks that a session has the tools to build pages and can reach the animation service. |

## The routing map

Each line is a hand-off a skill's instructions name.

```text
create-lesson ──────► lesson-plan       a printable plan
              ├─────► lesson-pack       a worksheet and key, activities, a step-by-step animation if wanted
              └─────► story-lesson      an animated story

create-enrichment ──► spot-the-thinking a closer look at one piece of student work
                  ├─► challenge-set     for a learner who is secure and ready for harder math
                  └─► lesson-pack, lesson-plan   for a formal follow-up

spot-the-thinking ──► lesson-pack, challenge-set   as the next step
standards-map ──────► lesson-pack       when the teacher wants material for a standard
learner-plan                            suggests what comes next; the teacher chooses what to make

lesson-pack, lesson-plan, story-lesson, challenge-set, spot-the-thinking,
create-lesson, create-enrichment ──► math-engine   when a file's checks are written in its language

math-engine ──► lesson-plan, lesson-pack   which check a plan and build a page
kit-check                               stands alone: run it when a page will not build or an animation will not load
```

No skill offers answering on screen. It is built only when someone asks for it
([the tiers](architecture-tiers.md)).

## Adding or moving a skill

Put its `SKILL.md` in the group it belongs to, add what it needs to `NEEDS` in
[tools/sync_skills.py](../tools/sync_skills.py), run the sync, and add it to `GROUPS` in
[tests/test_plugin.py](../tests/test_plugin.py), which holds the groups to this page. A skill's name is its folder's
name, and no two groups may hold the same name.

# Planning and authoring

[All capabilities](README.md) · [Skills](../skills.md) · [Worksheet choices](../../reference/worksheet-types.md)

## Choose a starting point

| Teacher goal | Available workflow | Boundary |
| --- | --- | --- |
| Find a learning target | Browse the standards map, built by [build_map.py](../../src/build_map.py), by framework and follow the source link. Use the [standard guide](../../reference/from-a-standard.md) to turn the target into a task. | Catalog coverage alone says nothing about which student actions have been graded. |
| Plan a class | Define a sequence, minutes, languages and an exit check. The [plan builder](../../src/lesson_plan.py) validates the plan and creates printable HTML. | The teacher chooses the method and decides whether the timing is realistic. |
| Create practice | Write a [TOML pack](../../reference/pack-format.md) with givens, checks, figures and hints. Include another version or language when needed. | Check every version and language, especially where a number changes a picture or an answer. |
| Adapt for one learner | Use a teacher-chosen code and a [local learner plan](../../src/learner_plan.py) to record progress and explore prerequisites. | The teacher decides when to change mastery status. |
| Present the material | Pair a pack with a lesson or story, or print a worksheet and key. See [rendering](rendering.md). | Check instructional wording, accessibility and layout in the intended format. |

## Try one change

1. Copy the [garden pack](../../samples/garden-graphs/pack.toml) to `scratch/garden.toml`. In the worked example change the corn count from 10 to 12 while leaving squash at 8. Keep the old stated answer.
2. Run `node src/check_answers.mjs scratch/garden.toml` from the repository root. It exits with status 1 and reports “The pack states 18 but check gives 20.”
3. Set the answer to 20 and update both lines in `[example.steps]` that mention the old values. Run the check again. It should exit with status 0.
4. Build the page and compare the picture with the key. The builder can produce HTML even when a check fails. Look in the page’s checks panel before sharing it.

## Find the current fields

Run these from the repository root. The two schemas describe different documents. A pack contains student-facing items, while a lesson plan organizes the class period.

```sh
python3 src/pack_file.py --schema
python3 src/lesson_plan.py --schema
```

See [pack tests](../../tests/test_pack_file.py), [plan tests](../../tests/test_lesson_plan.py) and [learner plan tests](../../tests/test_learner_plan.py) for examples of accepted and rejected inputs.

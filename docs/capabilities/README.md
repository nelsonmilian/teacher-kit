# What Teacher Kit can do

A teacher can start with a learning goal, build a worksheet or lesson, and check the mathematics behind its answer key. Each guide below explains where that capability ends and how to check it.

| I want to… | Start here | Example |
| --- | --- | --- |
| Plan a lesson or adapt it for a learner | [Planning and authoring](authoring.md) | Choose a standard, budget time and prepare an exit question. |
| Calculate an answer and preserve its mathematical form | [Math engine](math-engine.md) | Keep 3/6 visible before reducing to 1/2. |
| Decide which student answers and worked steps count | [Grading and verification](verification.md) | Catch a faulty algebra step even when the final answer is right. |
| Draw a figure, print a key or play a lesson | [Rendering](rendering.md) | Draw bars from the data used to calculate the answer. |

**Available** means the working tree contains an implementation and an example or test for the stated scope. **In progress** means an implementation is undergoing integration or review. **Idea** means there is no delivery commitment. The guides describe the local project as of December 21, 2026. See the [changelog](../../CHANGELOG.md) for released changes.

## What is changing

| Status | Work | How to tell when it is ready |
| --- | --- | --- |
| In progress | Check every pack version and language consistently | A changed ID cannot hide a wrong answer. A changed input updates the inherited picture. Reordering languages leaves grading unchanged. |
| In progress | Move duplicate JavaScript math decisions into Rust | The same cases yield the same decisions through the native and WebAssembly paths, and the rendered figures and keys still agree. |
| Available | [Check worked addition of fractions with a common denominator](verification.md#written-fractions) | Accept a valid subtotal and reject a substituted one even if both solutions end with the same correct answer. |
| Idea | [Interactive unit circle](../roadmap.md#later-exploration-of-math-visualizations) | Explore whether a movable point helps students connect an angle, coordinates and exact values. |
| Idea | [Download standards from their source](../future/standards-sources-and-import.md) | A teacher or developer imports a framework from its official source into a local cache; the repository and plugin keep only the schema, importer and synthetic tests. |
| Idea | [ML and AI curriculum](../future/future-ml-curriculum.md) | Deferred until curriculum planning resumes. |

The [implementation plan](../typed-math-implementation.md) defines the current work. When a feature is ready, move its description into the relevant guide with a runnable example, a limit and a test. Keep longer proposals in [future](../future/).

# Remaining JS math in `web/core.js`

Status of the migration in [typed-math-implementation.md](typed-math-implementation.md) §1 and §3.
`web/core.js` is build-time only (never embedded in a browser page; tier tests enforce it) and is
7,172 lines. What is done and what remains:

**Done:** the old JS checker (removed 2026-12-17); prose arithmetic `typedWrong` (Rust
`KIT_TYPED_WRONG`); `dslReportToResults` (gone); plot number/label/angle/unit-circle/sign-chart
math (delegates to Rust `KitPlot` via `wasm.plotValue`). `texWrong`/`texNotes` stay in JS by the
brief (LaTeX lint is separate).

**Remaining live math** (function sizes from the current tree; every one is reachable from
`check_answers.mjs`, `view.js`, `pages.js`, or `figures.js`):

| Area | Functions (lines) | Live consumer | Rust today |
| --- | --- | --- | --- |
| Key-figure vs answer checks | `drawnChecks` (74), `keyChecks` (71), `keyTies` (195), `typedOnKey` (51), `numberLineTies` (74), `shadedTies` + `matchesAnswer` (59 + 30), `dataPictureTies` (272), `piecewiseTies` (128), `keyGraphDoubts`, `pictureNotes` (90), `graphsApart` (55) | `check_answers.mjs` `KitRun.drawn` → `KitCore.withDrawn(drawnChecks(...))` | `number_line.rs` checks line shading; `box_plot.rs` checks box plots; `verify.rs` validates figure constraints and placeholders. No Rust port of plane points/lines/curves, shaded fractions, data pictures, or piecewise ties. |
| Exact value types and parsers | `F`, `Surd`, `Exact`, `rootOf`, `readMath`, `readNumber`, `mathTokens`, `Poly` | `figures.js`, `pages.js`, `view.js` (drawing coordinates, labels, exact display) | Rust has the exact value lattice and parsers; the JS side still owns rendering-time math. |
| Diagram geometry | `geometryOf` (325), `tilesOf` (119), `networkOf` (92), `areaModelOf` (79), `algebraTilesOf` (45), `plotNotes` (166) | `figures.js` | `src/pack_figures/` checks the inputs; Rust computes answer-side geometry for some figures. The drawing-side solver is still JS. |
| Answer parsing helpers | `itemsStated`, `chosenBy`, `chosenLetters`, `acceptedRange`, `parseAnswer`, `formOf`, `show`, `tex` | build-time validation, page rendering | Rust grader/schema own grading; these feed rendering. |

**Next smallest deletion.** `shadedTies` (59 lines) + `matchesAnswer` (30 lines) is the smallest
self-contained math check left: fraction/decimal/percent bar shading compared with an exact answer.
It needs three things from Rust first: `fillFigure`/`withAnswer` substitution (currently 46 lines
of JS), `parseShadedItem` (fraction/percent/decimal parse, 17 lines), and the existing exact
rational comparison. Port those into `math-engine-schema` beside `number_line.rs`, return a
`shaded` snapshot like `number_line` does, then delete `shadedTies` and `matchesAnswer` from
`core.js` and their direct tests. The larger `keyTies`/`dataPictureTies`/`piecewiseTies` port should
follow only after that slice proves the pattern.

Dead code removed this pass: `isZero` (10 lines, no callers).

# Rendering

[All capabilities](README.md) · [Pack format](../../reference/pack-format.md) · [Animation guide](../../reference/animation-guide.md)

## Choose an output

| Output | Available behavior | Example or check |
| --- | --- | --- |
| Worksheet and key | Print on Letter or A4. Show questions on the sheet and answers, units and hints on the key. | [Page tests](../../web/test/pages.test.mjs) |
| Data displays | Draw scaled bar graphs, line plots and circle graphs from problem data. | [Garden graphs](../../samples/garden-graphs/pack.toml) |
| Geometry and plots | Label lengths and heights, draw shapes on grids, plot functions and show solids. | [Figures](../../web/test/figures.test.mjs), [graphs](../../web/test/graphs.test.mjs), [solids](../../web/test/solids.test.mjs) |
| Animated lesson or story | Play scripted scenes with typeset math and accompanying text. | [Fraction lesson](../../samples/fractions-same-denominator/lesson.js) and [playback checks](../../tests/test_pages_in_browser.py) |
| Printable lesson plan | Choose editorial, guide or edition layout for a checked plan. | [Plan builder](../../src/lesson_plan.py) |
| Optional on-screen practice | Add response boxes and a small WebAssembly grader with `--on-screen`. | [Output tiers](../architecture-tiers.md) and [tier tests](../../tests/test_tiers.py) |

## Inspect an example

From the repository root, run the following with the project Python environment active and Node available.

```sh
python3 src/build_page.py samples/garden-graphs/pack.toml --out scratch/teacher-kit-garden.html
```

Open the HTML file and compare the worksheet with the key. The example’s graph uses increments of two. The corn and squash bars should reach 10 and 8, and the key should show 18. Check print preview for clipped axis labels. A correct numeric answer alone cannot detect a cropped graph.

## Where rendering happens

The [page builder](../../src/build_page.py) prepares checked content. [Figures](../../web/figures.js) draw diagrams and [pages](../../web/pages.js) assemble the sheet and key. [Stage](../../web/stage.js) handles lesson scenes.

Rust ([expression/plot.rs](../../rust/crates/math-engine-core/src/expression/plot.rs), exposed via `math-engine plot` in the CLI and `plot_value` in `math_engine.wasm`) owns plot number reading, exact and approximate label formatting (`step_label` and `ratio_label`), angle parsing, exact unit-circle trigonometry, and sign-chart analysis. [Figures](../../web/figures.js) call `Plot.label`, `Plot.stepLabel`, and `Plot.ratioLabel` with zero `.exact` arithmetic.

For [number lines](../../rust/crates/math-engine-schema/src/number_line.rs), Rust checks up to three shaded parts against the answer using exact rational endpoints. Two adjoining intervals can cover one stretch, but two open ends at the join leave a gap. For [box plots](../../rust/crates/math-engine-schema/src/box_plot.rs), Rust checks worksheet and key plots against data lists (exclusive and inclusive quartiles, whiskers, `1.5 × IQR` outlier fences, and multi-plot matching) and records a checked snapshot. JavaScript compares the drawn number-line rows and box-plot snapshot against the checked report; changing either requires checking the drawing again. Run `node --test web/test/ties.test.mjs` for the [examples](../../web/test/ties.test.mjs).

Remaining build-time JavaScript drawing math in [web/core.js](../../web/core.js) is curve and relation evaluation (`plotOf` / `plotSides`), diagram validation aggregation (`plotNotes`), floating-point coordinate construction (`geometryOf`, pure `Math.*`), and `plotTies` / `graphsApart`. Ordinary worksheet pages carry precomputed answers and omit the full math engine. Opening a local HTML file can still require network access for fonts, typesetting or animation assets. Check the target device before promising offline playback.

For a new drawing, check the input data, the generated graphic and the browser view separately. Use [browser tests](../../tests/test_pages_in_browser.py) for playback and layout. Include a print check for any change that affects paper output.

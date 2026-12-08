// Pictures for a problem, drawn from the numbers a pack gives: a flat shape, a number line, a strip diagram,
// a shaded fraction and a table; and the pictures of the early years: objects to count, a ten frame, base-ten
// blocks, a number bond, tally marks, a pictograph, a clock, money and a ruler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../core.js");
const Figures = require("../figures.js");

const draw = (figure) => Figures.draw(figure).html;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
// Every <name> in a drawing whose class has the word css, as its attributes.
const all = (html, name, css) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))].map((m) => attrs(m[0]))
  .filter((a) => (a.class || "").split(" ").includes(css));
const texts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const textAt = (html, label) => attrs([...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].find((m) => m[1] === label)[0]);
const points = (polygon) => polygon.points.split(" ").map((p) => p.split(",").map(Number));
const near = (a, b) => Math.abs(a - b) < 0.02;

test("every kind of picture is a drawing with a size to print at and a name for a screen reader", () => {
  for (const figure of [{ shape: [[0, 0], [6, 0], [0, 4]] }, { line: [0, 2] }, { strip: [{ parts: [[2, "2"]] }] }, { shaded: "3/5" },
    { objects: 7 }, { ten_frame: 7 }, { blocks: 134 }, { bond: [8, 5, 3] }, { tally: 7 }, { pictograph: [["dogs", 4], ["cats", 3]] },
    { clock: "3:30" }, { money: ["dime", 5] }, { ruler: 6 }, { five_frame: 3 }, { card: 3 }, { path: 5 }, { pick: ["apple", "fish"] },
    { match: [["apple", "fish"], ["fish", "apple"]] }, { pattern: ["red circle", "blue square", "red circle", "?"] },
    { scene: [{ thing: "ball", at: [1, 1] }] }, { spinner: [1, 2] }, { bar_graph: [["dogs", 7], ["cats", 4]] },
    { line_plot: [1, 2, 2], scale: [0, 4] }, { plane: [[0, 5], [0, 5]] }, { number_chart: [1, 20] },
    { circle_graph: [["dogs", 6], ["cats", 4]] }, { box_plot: [2, 5, 7, 9, 12], scale: [0, 14] }, { protractor: 40 },
    { solid: "cylinder", radius: 3, height: 8 }, { line_graph: [["Jan", 12], ["Feb", 15]] }, { polar: 5 }, { unit_circle: "150°" },
    { normal_curve: [70, 4] }, { sign_chart: "x^2 - 4", at: [-2, 2] }, { space: [4, 5, 4] },
    { geometry: [{ triangle: "ABC", sides: [3, 4, 5] }] }, { cubes: [[2, 1, 1]] }, { net: "box", edges: [2, 3, 4] }, { tiles: [{ tile: "hexagon" }] },
    { histogram: [3, 7, 4], edges: [0, 10, 20, 30] }, { stem_leaf: [34, 41, 45] }, { gantt: [["A", 0, 3], ["B", 3, 5]] },
    { network: ["AB 4", "BC 2", "AC 5"] }, { venn: ["A", "B"] }, { chips: [4, 2] }, { algebra_tiles: "x^2 - 3x + 4" },
    { tree: [{ to: "H" }, { to: "T" }] }, { factor_tree: 60 }, { mapping: [[1, 4], [2, 5]] }, { machine: ["× 3"], in: 4 },
    { circuit: "p and q" }, { number_pyramid: [[""], [3, 5]] }, { pascal: 4 },
    { span: 5, of: "crayon", with: "cube" }, { fraction_wall: [1, 2, 4] }, { area_model: [23, 14] },
    { thermometer: 23, scale: [-10, 40] }, { beaker: 350, scale: [0, 500] }, { dial: "3.5", scale: [0, 10] },
    { balance: [["apple"], ["cube", "cube"]], tilt: "left" }, { calendar: "2027-03" }, { dice: [3, 4] }, { domino: [3, 5] },
    { fingers: 7 }, { beads: [7, 5] }, { cube_train: [4, 3] }, { trace: 3, times: 2 }, { growing: [[1], [1, 2], "?"] }]) {
    assert.match(draw(figure), /^<svg class="figure figure-\w+(?: \w+)*" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]+">[\s\S]*<\/svg>$/);
  }
  assert.deepEqual(Figures.KINDS, ["shape", "line", "strip", "shaded", "table",
    "objects", "ten_frame", "blocks", "bond", "tally", "pictograph", "clock", "money", "ruler",
    "five_frame", "card", "path", "pick", "match", "pattern", "scene", "spinner", "bar_graph", "line_plot", "plane", "number_chart", "circle_graph", "box_plot", "protractor", "solid",
    "line_graph", "polar", "unit_circle", "normal_curve", "sign_chart", "space", "geometry", "cubes", "net", "tiles", "histogram", "stem_leaf", "gantt",
    "network", "venn", "chips", "algebra_tiles", "tree", "factor_tree", "mapping", "machine", "circuit", "number_pyramid", "pascal",
    "span", "fraction_wall", "area_model", "thermometer", "beaker", "dial", "balance", "calendar", "dice", "domino", "fingers", "beads", "cube_train",
    "trace", "growing"]);
});

test("a shape is drawn through its corners, to scale", () => {
  const outline = all(draw({ shape: [[0, 0], [6, 0], [6, 4], [0, 4]] }), "polygon", "outline");
  assert.equal(outline.length, 1);
  const [a, b, c] = points(outline[0]);
  assert.equal(points(outline[0]).length, 4);
  assert.ok(near((b[0] - a[0]) / (b[1] - c[1]), 6 / 4), "6 across and 4 up");
  assert.ok(b[1] > c[1], "up on the page is up in the shape");
});

test("a shape on a grid sits on unit squares that can be counted", () => {
  const page = draw({ shape: [[0, 0], [6, 0], [6, 2], [4, 2], [4, 5], [0, 5]], grid: true });
  const grid = all(page, "line", "grid");
  assert.equal(grid.filter((l) => l.x1 === l.x2).length, 7, "a line at each unit across");
  assert.equal(grid.filter((l) => l.y1 === l.y2).length, 6, "a line at each unit up");
  assert.equal(all(draw({ shape: [[0, 0], [6, 0], [0, 4]] }), "line", "grid").length, 0, "no grid unless the pack asks");
  // The squares are square, and the shape's corners land on them.
  const across = grid.filter((l) => l.x1 === l.x2).map((l) => Number(l.x1)).sort((p, q) => p - q);
  const up = grid.filter((l) => l.y1 === l.y2).map((l) => Number(l.y1)).sort((p, q) => p - q);
  assert.ok(near(across[1] - across[0], up[1] - up[0]));
  assert.ok(points(all(page, "polygon", "outline")[0]).every(([x]) => across.some((g) => near(g, x))));
});

test("each side of a shape can carry a label, printed outside the shape beside its side", () => {
  const page = draw({ shape: [[0, 0], [6, 0], [6, 4], [0, 4]], sides: ["6 cm", "4 cm", "", "?"] });
  assert.deepEqual(texts(page).sort(), ["4 cm", "6 cm", "?"]);
  const [a, b, c, d] = points(all(page, "polygon", "outline")[0]);
  assert.ok(Number(textAt(page, "6 cm").y) > a[1], "the bottom side's label is below it");
  assert.ok(Number(textAt(page, "4 cm").x) > b[0], "the right side's label is to its right");
  assert.ok(Number(textAt(page, "?").x) < d[0], "the left side's label is to its left");
  assert.ok(near(Number(textAt(page, "6 cm").x), (a[0] + b[0]) / 2) && c, "and at the middle of its side");
  // The same shape with its corners listed the other way round keeps its labels outside.
  const turned = draw({ shape: [[0, 0], [0, 4], [6, 4], [6, 0]], sides: ["?", "", "4 cm", "6 cm"] });
  const corners = points(all(turned, "polygon", "outline")[0]);
  assert.ok(Number(textAt(turned, "6 cm").y) > Math.max(...corners.map((p) => p[1])));
});

test("a dashed line shows a height or a cut, with its label", () => {
  const page = draw({ shape: [[0, 0], [8, 0], [3, 4]], dashed: [[3, 0, 3, 4, "4 cm"]] });
  const dashed = all(page, "line", "dashed");
  assert.equal(dashed.length, 1);
  assert.equal(dashed[0].x1, dashed[0].x2, "straight up");
  assert.deepEqual(texts(page), ["4 cm"]);
  const top = points(all(page, "polygon", "outline")[0])[2];
  assert.ok(near(Number(dashed[0].x1), top[0]), "it reaches the corner it measures to");
});

test("a number line has a tick at every step, evenly spaced, and prints the numbers the pack lists", () => {
  const page = draw({ line: [0, 2], step: "1/4", labels: [0, 1, 2] });
  const ticks = all(page, "line", "tick").map((t) => Number(t.x1));
  assert.equal(ticks.length, 9);
  for (let i = 2; i < ticks.length; i++) { assert.ok(near(ticks[i] - ticks[i - 1], ticks[1] - ticks[0])); }
  assert.deepEqual(texts(page), ["0", "1", "2"]);
  assert.equal(all(page, "line", "major").length, 3, "a labelled tick is longer");
  assert.equal(all(page, "line", "axis").length, 1);
  assert.equal(all(page, "polygon", "arrow").length, 2, "the line goes on past both ends");
});

test("a number line with no labels listed prints its two ends, and labels = \"all\" prints every tick", () => {
  assert.deepEqual(texts(draw({ line: [-5, 5] })), ["-5", "5"]);
  assert.deepEqual(texts(draw({ line: [3, 6], labels: "all" })), ["3", "4", "5", "6"]);
  assert.deepEqual(texts(draw({ line: [0, "0.3"], step: "0.1", labels: "all" })), ["0", "0.1", "0.2", "0.3"]);
});

test("a fraction on a picture is stacked: one number over the other with a bar between", () => {
  const page = draw({ line: [0, 1], step: "1/4", labels: ["3/4"] });
  assert.deepEqual(texts(page), ["3", "4"]);
  assert.equal(all(page, "line", "bar").length, 1);
  const mixed = draw({ line: [0, 2], step: "1/2", labels: "all" });
  assert.deepEqual(texts(mixed), ["0", "1", "2", "1", "1", "1", "2", "2"], "0, 1/2, 1, 1 1/2, 2");
  assert.equal(all(mixed, "line", "bar").length, 2);
});

test("a point is a dot on the line at its number, with its name above it if it has one", () => {
  const page = draw({ line: [0, 2], step: "1/2", labels: [0, 2], points: [1, ["1/2", "A"]] });
  const ticks = all(page, "line", "tick").map((t) => Number(t.x1));
  const dots = all(page, "circle", "point");
  assert.equal(dots.length, 2);
  assert.ok(near(Number(dots[0].cx), ticks[2]) && near(Number(dots[1].cx), ticks[1]));
  assert.deepEqual(texts(page), ["0", "2", "A"]);
  assert.ok(Number(textAt(page, "A").y) < Number(dots[1].cy), "the name is above the dot");
  assert.ok(Number(textAt(page, "0").y) > Number(dots[1].cy), "the numbers are below the line");
});

test("a hop is an arc over the line from one number to another, with an arrowhead and its label", () => {
  const page = draw({ line: [0, 10], hops: [[2, 5, "+3"], [5, 4]] });
  const ticks = all(page, "line", "tick").map((t) => Number(t.x1));
  const hops = all(page, "path", "hop");
  assert.equal(hops.length, 2);
  const ends = hops.map((hop) => { const n = hop.d.match(/-?[\d.]+/g).map(Number); return [n[0], n[4]]; });
  assert.ok(near(ends[0][0], ticks[2]) && near(ends[0][1], ticks[5]), "from 2 to 5");
  assert.ok(near(ends[1][0], ticks[5]) && near(ends[1][1], ticks[4]), "and back from 5 to 4");
  assert.equal(all(page, "polygon", "hop-head").length, 2);
  assert.ok(texts(page).includes("+3"));
});

test("a point's name moves aside when a hop starts or lands on its dot, so the arc does not run through it", () => {
  const leaving = draw({ line: [0, 2], step: "1/4", points: [["3/4", "A"]], hops: [["3/4", "1 1/4"]] });
  const dot = Number(all(leaving, "circle", "point")[0].cx);
  assert.ok(Number(textAt(leaving, "A").x) < dot - 5, "the hop leaves to the right, so the name sits to the left");
  const landing = draw({ line: [0, 2], step: "1/4", points: [["3/4", "A"]], hops: [["1/4", "3/4"]] });
  assert.ok(Number(textAt(landing, "A").x) > dot + 5, "the hop lands from the left, so the name sits to the right");
  const through = draw({ line: [0, 2], step: "1/4", points: [["3/4", "A"]], hops: [["1/4", "3/4"], ["3/4", "1 1/4"]] });
  const arcs = all(through, "path", "hop").map((hop) => hop.d.match(/-?[\d.]+/g).map(Number)[3]);
  assert.ok(Number(textAt(through, "A").y) < Math.min(...arcs) / 2, "between two hops the name sits above them both");
});

test("the parts of a strip are as long as their sizes, and every row is drawn to one scale", () => {
  const page = draw({ strip: [{ name: "flour", parts: [[2, "2"], [2, "2"]], total: "4" }, { name: "eggs", parts: [[3, "3"], [3, "?"]] }] });
  const parts = all(page, "rect", "part");
  assert.equal(parts.length, 4);
  assert.ok(near(Number(parts[0].width) / Number(parts[2].width), 2 / 3));
  assert.ok(near(Number(parts[1].x), Number(parts[0].x) + Number(parts[0].width)), "the parts of a row touch");
  assert.equal(parts[0].x, parts[2].x, "the rows start at the same place");
  assert.ok(Number(parts[2].y) > Number(parts[0].y) + Number(parts[0].height), "one row under the other");
  assert.deepEqual(texts(page).sort(), ["2", "2", "3", "4", "?", "eggs", "flour"]);
  assert.equal(all(page, "path", "total").length, 1, "a bracket over the row that has a total");
  assert.ok(Number(textAt(page, "4").y) < Number(parts[0].y), "with the total above it");
  assert.ok(Number(textAt(page, "flour").x) <= Number(parts[0].x), "a row's name is at its left");
});

test("a shaded bar is cut into equal parts with the fraction's share of them shaded", () => {
  const parts = all(draw({ shaded: "3/5" }), "rect", "part");
  assert.equal(parts.length, 5);
  assert.deepEqual(parts.map((p) => p.class.includes("on")), [true, true, true, false, false]);
  assert.ok(parts.every((p) => p.width === parts[0].width));
  assert.equal(all(draw({ shaded: "0/8" }), "rect", "on").length, 0, "0/8 leaves all eight parts for the student to shade");
});

test("a fraction more than one is shaded across as many wholes as it needs", () => {
  const parts = all(draw({ shaded: "7/4" }), "rect", "part");
  assert.equal(parts.length, 8);
  assert.equal(parts.filter((p) => p.class.includes("on")).length, 7);
  assert.ok(Number(parts[4].x) > Number(parts[3].x) + Number(parts[3].width) + 4, "a gap between the two wholes");
});

test("several fractions are shaded one under the other on wholes of the same size, to compare", () => {
  const parts = all(draw({ shaded: ["1/2", "2/4"] }), "rect", "part");
  assert.equal(parts.length, 6);
  assert.ok(near(Number(parts[0].width), 2 * Number(parts[2].width)));
  assert.ok(Number(parts[2].y) > Number(parts[0].y));
});

test("a fraction can be shaded on a circle cut into equal slices", () => {
  const page = draw({ shaded: "3/8", as: "circle" });
  assert.equal(all(page, "path", "part").length, 8);
  assert.equal(all(page, "path", "on").length, 3);
  assert.equal(all(draw({ shaded: "1/1", as: "circle" }), "circle", "on").length, 1, "one whole is a whole circle");
});

test("a table is a table: its names down the left side, or across the top", () => {
  const left = draw({ table: [["cups", "2", "4", "?"], ["eggs", "3", "6", ""]] });
  assert.match(left, /^<table class="figure figure-table"><tr><th>cups<\/th><td>2<\/td><td>4<\/td><td>\?<\/td><\/tr><tr><th>eggs<\/th>/);
  assert.match(left, /<td class="blank"><\/td><\/tr><\/table>$/, "an empty cell is left for the student to fill in");
  const top = draw({ table: [["x", "y"], ["1", "3"]], headers: "top" });
  assert.match(top, /<tr><th>x<\/th><th>y<\/th><\/tr><tr><td>1<\/td><td>3<\/td><\/tr>/);
});

test("a wide picture is marked wide, so the page can put it above the work instead of beside it", () => {
  assert.equal(Figures.draw({ line: [0, 2] }).wide, true);
  assert.equal(Figures.draw({ strip: [{ parts: [[2, "2"]] }] }).wide, true);
  assert.equal(Figures.draw({ table: [["x", "1"], ["y", "2"]] }).wide, true);
  assert.equal(Figures.draw({ shape: [[0, 0], [6, 0], [0, 4]] }).wide, false);
  assert.equal(Figures.draw({ shaded: "3/5" }).wide, false);
});

test("a label given in each language prints in the language of the sheet, and in both when the sheet has both", () => {
  const figure = { strip: [{ name: { en: "flour", es: "harina" }, parts: [[2, "2"]], total: { en: "2 cups", es: "2 tazas" } }] };
  assert.deepEqual(texts(Figures.draw(figure, null, ["es"]).html).sort(), ["2", "2 tazas", "harina"]);
  assert.deepEqual(texts(Figures.draw(figure, null, ["en", "es"]).html).sort(), ["2", "2 cups / 2 tazas", "flour / harina"]);
  const table = { table: [[{ en: "cups", es: "tazas" }, "2"], [{ en: "eggs", es: "huevos" }, "3"]] };
  assert.match(Figures.draw(table, null, ["es"]).html, /<th>tazas<\/th><td>2<\/td><\/tr><tr><th>huevos<\/th>/);
  const others = { line: [0, 2], points: [[1, { en: "home", es: "casa" }]], hops: [[0, 1, { en: "1 mile", es: "1 milla" }]] };
  assert.deepEqual(texts(Figures.draw(others, null, ["es"]).html), ["0", "2", "casa", "1 milla"]);
  const sides = { shape: [[0, 0], [6, 0], [0, 4]], sides: [{ en: "6 feet", es: "6 pies" }, "", ""], dashed: [[0, 0, 3, 2, { en: "cut", es: "corte" }]] };
  assert.deepEqual(texts(Figures.draw(sides, null, ["es"]).html), ["6 pies", "corte"]);
});

test("a picture leaves room for wide letters, so a name is not cut by the edge", () => {
  // The sheet's type is wide: "Omar" takes about 40 units at this size, where four narrow letters take under 20.
  const left = (name) => Number(attrs(draw({ strip: [{ name, parts: [[2, "2"]] }] }).match(/<svg[^>]*>/)[0]).viewBox.split(" ")[0]);
  assert.ok(left("Omar") <= -10 - 39.7, String(left("Omar")));
  assert.ok(left("Mmmm") < left("illi") - 25);
});

test("words from a pack cannot put markup into a picture", () => {
  for (const figure of [{ shape: [[0, 0], [6, 0], [0, 4]], sides: ["<b>", "", ""] }, { strip: [{ name: "<b>", parts: [[1, "<i>"]] }] },
    { line: [0, 1], points: [[1, "<b>"]] }, { table: [["<b>", "1"], ["y", "2"]] }]) {
    const page = draw(figure);
    assert.ok(!/<[bi]>/.test(page) && page.includes("&lt;b&gt;"), page);
  }
});

test("a picture is cut to fit everything in it, labels and all", () => {
  const page = draw({ shape: [[0, 0], [6, 0], [6, 4], [0, 4]], sides: ["6 cm", "4 cm", "6 cm", "4 cm"] });
  const [left, top, wide, tall] = attrs(page.match(/<svg[^>]*>/)[0]).viewBox.split(" ").map(Number);
  for (const label of [...page.matchAll(/<text[^>]*>/g)].map((m) => attrs(m[0]))) {
    assert.ok(Number(label.x) > left + 8 && Number(label.x) < left + wide - 8 && Number(label.y) > top + 4 && Number(label.y) < top + tall);
  }
});

/* ---------- the pictures of the early years ---------- */

const things = (html) => all(html, "circle", "thing");
const distinct = (values) => [...new Set(values.map((v) => Math.round(Number(v) * 10) / 10))].sort((p, q) => p - q);
const label = (html) => attrs(html.match(/<svg[^>]*>/)[0])["aria-label"];
const middle = (l) => [(Number(l.x1) + Number(l.x2)) / 2, (Number(l.y1) + Number(l.y2)) / 2];
const long = (l) => Math.hypot(Number(l.x2) - Number(l.x1), Number(l.y2) - Number(l.y1));

test("objects to count are drawn one for each, evenly spaced in a row", () => {
  const row = things(draw({ objects: 7 }));
  assert.equal(row.length, 7);
  assert.equal(distinct(row.map((c) => c.cy)).length, 1, "one row");
  const across = row.map((c) => Number(c.cx));
  for (let i = 2; i < across.length; i++) { assert.ok(near(across[i] - across[i - 1], across[1] - across[0])); }
  assert.ok(across[1] - across[0] > 2 * Number(row[0].r), "with a gap between them, so each can be touched and counted");
  assert.equal(label(draw({ objects: 7 })), "7");
});

test("more than ten objects start a new row, and row sets how many go in each", () => {
  const rows = (figure) => { const drawn = things(draw(figure)); return distinct(drawn.map((c) => c.cy)).map((y) => drawn.filter((c) => near(Number(c.cy), y)).length); };
  assert.deepEqual(rows({ objects: 14 }), [10, 4]);
  assert.deepEqual(rows({ objects: 14, row: 5 }), [5, 5, 4]);
  assert.deepEqual(rows({ objects: 10 }), [10]);
});

test("several groups of objects are drawn one under the other, lined up so they can be matched one to one", () => {
  const drawn = things(draw({ objects: [4, 3] }));
  assert.equal(drawn.length, 7);
  const ys = distinct(drawn.map((c) => c.cy));
  assert.equal(ys.length, 2);
  const top = drawn.filter((c) => near(Number(c.cy), ys[0])), under = drawn.filter((c) => near(Number(c.cy), ys[1]));
  assert.deepEqual([top.length, under.length], [4, 3]);
  under.forEach((c, i) => assert.equal(c.cx, top[i].cx));
  assert.equal(label(draw({ objects: [4, 3] })), "4, 3");
  // Equal groups make an array: its rows are as far apart as its columns.
  const array = things(draw({ objects: [4, 4, 4] }));
  const [xs, rows] = [distinct(array.map((c) => c.cx)), distinct(array.map((c) => c.cy))];
  assert.ok(xs.length === 4 && rows.length === 3 && near(xs[1] - xs[0], rows[1] - rows[0]));
});

test("objects can be squares, triangles, stars or hearts, one kind for all or a kind for each group", () => {
  assert.equal(all(draw({ objects: 5, as: "square" }), "rect", "thing").length, 5);
  assert.equal(all(draw({ objects: 5, as: "triangle" }), "polygon", "thing").length, 5);
  const stars = all(draw({ objects: 5, as: "star" }), "polygon", "thing");
  assert.equal(stars.length, 5);
  assert.equal(points(stars[0]).length, 10, "a star has five points and five dips");
  assert.equal(all(draw({ objects: 5, as: "heart" }), "path", "thing").length, 5);
  const mixed = draw({ objects: [3, 2], as: ["circle", "square"] });
  assert.equal(things(mixed).length, 3);
  assert.equal(all(mixed, "rect", "thing").length, 2);
});

test("a thing can be named with its colour, and each group can have its own", () => {
  const red = things(draw({ objects: 3, as: "red circle" }));
  assert.equal(red.length, 3);
  assert.ok(red.every((c) => c.class.split(" ").includes("c-red")), red[0].class);
  assert.ok(!things(draw({ objects: 3 }))[0].class.includes("c-"), "no colour named: the sheet's own tint");
  const two = draw({ objects: [2, 3], as: ["red circle", "blue square"] });
  assert.equal(all(two, "circle", "c-red").length, 2);
  assert.equal(all(two, "rect", "c-blue").length, 3);
  assert.ok(Figures.COLOURS.includes("red") && Figures.COLOURS.includes("blue") && Figures.COLOURS.length >= 8);
  for (const colour of Figures.COLOURS) {
    assert.ok(Figures.CSS.some((rule) => rule.includes(".figure .c-" + colour + " ")), "no style for " + colour);
  }
});

test("a thing can be big or small, to sort and compare by size", () => {
  const radius = (as) => Number(things(draw({ objects: 1, as }))[0].r);
  assert.ok(radius("big circle") > 1.25 * radius("circle") && radius("small circle") < 0.75 * radius("circle"));
  assert.equal(all(draw({ objects: 2, as: "small red square" }), "rect", "c-red").length, 2);
});

test("more flat shapes: a rectangle, an oval, a diamond and a hexagon", () => {
  const box = all(draw({ objects: 1, as: "rectangle" }), "rect", "thing")[0];
  assert.ok(Number(box.width) > 1.3 * Number(box.height), "a rectangle is longer than it is tall");
  assert.equal(all(draw({ objects: 2, as: "oval" }), "ellipse", "thing").length, 2);
  assert.equal(points(all(draw({ objects: 1, as: "diamond" }), "polygon", "thing")[0]).length, 4);
  assert.equal(points(all(draw({ objects: 1, as: "hexagon" }), "polygon", "thing")[0]).length, 6);
});

test("a real thing is a small picture made of a few shapes, in its own colour unless one is named", () => {
  const apples = draw({ objects: 3, as: "apple" }), groups = all(apples, "g", "thing");
  assert.equal(groups.length, 3);
  assert.ok(groups.every((g) => g.class.includes("c-red")), "an apple is red unless the pack says otherwise");
  assert.equal(all(draw({ objects: 2, as: "green apple" }), "g", "c-green").length, 2);
  assert.ok((apples.match(/class="m"/g) || []).length >= 3, "each has a part that takes the colour");
});

test("every thing the kit draws stays inside its own space, so things in a row never touch", () => {
  assert.ok(Figures.THINGS.length >= 20, String(Figures.THINGS.length));
  for (const name of Figures.THINGS) {
    const [, , wide, tall] = attrs(draw({ objects: 1, as: name }).match(/<svg[^>]*>/)[0]).viewBox.split(" ").map(Number);
    assert.ok(wide <= 32 && tall <= 32 && wide >= 14 && tall >= 14, name + " is " + wide + " by " + tall);
    assert.ok(/class="(thing|m)[ "]/.test(draw({ objects: 1, as: name })), name + " draws nothing that takes a colour");
  }
});

test("scattered objects are not in rows, never overlap, and land in the same places every time", () => {
  for (const count of [1, 5, 10, 20]) {
    const page = draw({ objects: count, scatter: true }), drawn = things(page);
    assert.equal(drawn.length, count);
    drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => {
      assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) >= 2 * Number(a.r) + 2, count + " objects: two of them touch");
    }));
    assert.equal(draw({ objects: count, scatter: true }), page, "the key shows the same picture as the worksheet");
  }
  const ten = things(draw({ objects: 10, scatter: true }));
  assert.ok(distinct(ten.map((c) => c.cy)).length >= 6 && distinct(ten.map((c) => c.cx)).length >= 6, "no neat rows or columns");
});

test("scattered groups are mixed together, to sort and count", () => {
  const page = draw({ objects: [3, 5, 2], as: ["circle", "star", "square"], scatter: true });
  assert.deepEqual([things(page).length, all(page, "polygon", "thing").length, all(page, "rect", "thing").length], [3, 5, 2]);
  // Not sorted already: the circles are not all to one side of the stars.
  const circles = things(page).map((c) => Number(c.cx)), stars = all(page, "polygon", "thing").map((p) => points(p)[0][0]);
  assert.ok(Math.min(...circles) < Math.max(...stars) && Math.min(...stars) < Math.max(...circles));
});

test("the last objects can be crossed out, to show taking away", () => {
  const page = draw({ objects: 7, crossed: 2 }), drawn = things(page), crosses = all(page, "line", "cross");
  assert.equal(crosses.length, 4, "two strokes for each");
  for (const n of [0, 1]) {
    const centre = [Number(drawn[5 + n].cx), Number(drawn[5 + n].cy)];
    for (const stroke of crosses.slice(2 * n, 2 * n + 2)) {
      assert.ok(near(middle(stroke)[0], centre[0]) && near(middle(stroke)[1], centre[1]), "a cross lies on its object");
      assert.ok(long(stroke) > 2 * Number(drawn[0].r), "and reaches past it");
    }
  }
  assert.equal(all(draw({ objects: 7 }), "line", "cross").length, 0);
  assert.equal(label(page), "7 − 2");
});

test("a ten frame is two rows of five squares, filled along the top row first", () => {
  const page = draw({ ten_frame: 7 }), cells = all(page, "rect", "cell"), counters = all(page, "circle", "counter");
  assert.equal(cells.length, 10);
  assert.deepEqual([distinct(cells.map((c) => c.x)).length, distinct(cells.map((c) => c.y)).length], [5, 2]);
  assert.ok(cells.every((c) => c.width === c.height), "of squares");
  assert.equal(counters.length, 7);
  const rows = distinct(counters.map((c) => c.cy));
  assert.deepEqual(rows.map((y) => counters.filter((c) => near(Number(c.cy), y)).length), [5, 2]);
  const under = counters.filter((c) => near(Number(c.cy), rows[1])).map((c) => Number(c.cx));
  assert.deepEqual(under, counters.slice(0, 2).map((c) => Number(c.cx)), "the bottom row fills from the left");
  // Each counter sits in the middle of its square.
  assert.ok(near(Number(counters[0].cx), Number(cells[0].x) + Number(cells[0].width) / 2));
  assert.ok(2 * Number(counters[0].r) < Number(cells[0].width));
  assert.equal(label(page), "7");
});

test("more than ten counters run on into a second ten frame, set apart from the first", () => {
  const page = draw({ ten_frame: 14 }), cells = all(page, "rect", "cell"), counters = all(page, "circle", "counter");
  assert.deepEqual([cells.length, counters.length], [20, 14]);
  const xs = distinct(cells.map((c) => c.x));
  assert.ok(xs[5] - xs[4] > xs[1] - xs[0] + 8, "a gap between the two frames");
  assert.ok(counters.slice(10).every((c) => Number(c.cx) > xs[5]), "the first frame is full before the second starts");
});

test("a ten frame can hold two numbers, the second in counters of another colour", () => {
  const page = draw({ ten_frame: [8, 5] }), counters = all(page, "circle", "counter");
  assert.equal(counters.length, 13);
  assert.deepEqual(counters.map((c) => c.class.includes("second")), [...Array(8).fill(false), ...Array(5).fill(true)]);
  assert.equal(label(page), "8 + 5");
});

test("an empty ten frame is left for the student to fill, and frames gives two of them", () => {
  assert.deepEqual([all(draw({ ten_frame: 0 }), "rect", "cell").length, all(draw({ ten_frame: 0 }), "circle", "counter").length], [10, 0]);
  assert.equal(all(draw({ ten_frame: 0, frames: 2 }), "rect", "cell").length, 20);
  assert.equal(all(draw({ ten_frame: 4, frames: 2 }), "circle", "counter").length, 4);
});

test("the last counters in a ten frame can be crossed out", () => {
  const page = draw({ ten_frame: 9, crossed: 3 }), counters = all(page, "circle", "counter"), crosses = all(page, "line", "cross");
  assert.equal(crosses.length, 6);
  assert.ok(near(middle(crosses[0])[0], Number(counters[6].cx)) && near(middle(crosses[0])[1], Number(counters[6].cy)));
});

test("base-ten blocks show a number as hundred flats, ten rods and ones, each ten times the last", () => {
  const page = draw({ blocks: 134 });
  const [flats, rods, ones] = ["flat", "rod", "one"].map((kind) => all(page, "rect", kind));
  assert.deepEqual([flats.length, rods.length, ones.length], [1, 3, 4]);
  const side = Number(ones[0].width);
  assert.ok(ones[0].width === ones[0].height);
  assert.ok(near(Number(flats[0].width), 10 * side) && near(Number(flats[0].height), 10 * side), "a flat is ten by ten");
  assert.ok(near(Number(rods[0].width), side) && near(Number(rods[0].height), 10 * side), "a rod is one by ten");
  assert.ok(Number(rods[0].x) > Number(flats[0].x) + Number(flats[0].width), "hundreds, then tens");
  assert.ok(Number(ones[0].x) > Number(rods[2].x) + side, "then ones");
  assert.ok(Number(rods[1].x) - Number(rods[0].x) > side, "rods stand apart, so they can be counted");
  assert.equal(label(page), "1 × 100, 3 × 10, 4 × 1");
});

test("a flat shows its hundred squares and a rod its ten", () => {
  assert.equal(all(draw({ blocks: 100 }), "line", "unit").length, 18, "nine lines each way");
  assert.equal(all(draw({ blocks: 10 }), "line", "unit").length, 9);
  assert.equal(all(draw({ blocks: 3 }), "line", "unit").length, 0);
});

test("blocks given as [hundreds, tens, ones] are drawn as given, so a number can be shown another way", () => {
  const page = draw({ blocks: [0, 13, 4] });
  assert.deepEqual(["flat", "rod", "one"].map((kind) => all(page, "rect", kind).length), [0, 13, 4]);
  assert.equal(label(page), "13 × 10, 4 × 1");
  assert.equal(distinct(all(page, "rect", "rod").map((rod) => rod.y)).length, 2, "more than ten rods start a second row");
  assert.equal(distinct(all(draw({ blocks: 9 }), "rect", "one").map((one) => one.x)).length, 2, "ones stand in columns of five");
});

test("a number bond has the whole on top, joined to each of its parts below", () => {
  const page = draw({ bond: [8, 5, 3] }), circles = all(page, "circle", "bond"), links = all(page, "line", "link");
  assert.deepEqual([circles.length, links.length], [3, 2]);
  assert.deepEqual(texts(page), ["8", "5", "3"]);
  assert.ok(Number(circles[0].cy) < Number(circles[1].cy) && circles[1].cy === circles[2].cy, "the whole above its parts");
  assert.ok(near(Number(circles[0].cx), (Number(circles[1].cx) + Number(circles[2].cx)) / 2), "and centred over them");
  assert.ok(near(Number(textAt(page, "5").x), Number(circles[1].cx)), "each number in its own circle");
  assert.ok(Number(circles[2].cx) - Number(circles[1].cx) > 2 * Number(circles[1].r), "the parts do not touch");
  assert.equal(label(page), "8 = 5 + 3");
});

test("a number bond can have three parts, a ? for the number asked for, and an empty circle to fill", () => {
  const three = draw({ bond: [10, 2, 3, ""] });
  assert.deepEqual([all(three, "circle", "bond").length, all(three, "line", "link").length], [4, 3]);
  assert.deepEqual(texts(three), ["10", "2", "3"]);
  assert.deepEqual(texts(draw({ bond: ["?", 5, 3] })), ["?", "5", "3"]);
  assert.equal(label(three), "10 = 2 + 3 + _");
});

test("on the key, {} in a number bond is the checked answer, marked", () => {
  const page = Figures.draw({ bond: [8, 5, "{}"] }, null, ["en"], "3").html;
  assert.deepEqual(texts(page), ["8", "5", "3"]);
  assert.equal(all(page, "text", "checked").length, 1);
});

test("tally marks stand in fives: four upright and the fifth across them", () => {
  const marks = all(draw({ tally: 7 }), "line", "tally");
  assert.equal(marks.length, 7);
  const upright = marks.filter((m) => m.x1 === m.x2), across = marks.filter((m) => m.x1 !== m.x2);
  assert.deepEqual([upright.length, across.length], [6, 1]);
  const first = upright.slice(0, 4).map((m) => Number(m.x1));
  assert.ok(Number(across[0].x1) < first[0] && Number(across[0].x2) > first[3], "the fifth crosses all four");
  assert.ok(Number(upright[4].x1) - first[3] > 2 * (first[1] - first[0]), "a gap after each five");
  assert.equal(all(draw({ tally: 10 }), "line", "tally").filter((m) => m.x1 !== m.x2).length, 2);
  assert.equal(label(draw({ tally: 7 })), "7");
});

test("a tally chart has a row for each name, with its marks beside it", () => {
  const page = draw({ tally: [["dogs", 7], ["cats", 4], ["fish", 0]], title: "Our pets" });
  assert.deepEqual(texts(page), ["Our pets", "dogs", "cats", "fish"]);
  assert.equal(all(page, "rect", "chart").length, 1, "one frame round the chart");
  assert.equal(all(page, "line", "rule").length, 3, "a line under each row but the last, and one between names and marks");
  const marks = all(page, "line", "tally"), rows = ["dogs", "cats"].map((name) => Number(textAt(page, name).y));
  assert.equal(marks.length, 11);
  assert.ok(marks.slice(0, 7).every((m) => Math.abs(middle(m)[1] - (rows[0] - 5)) < 3), "the first row's marks are level with its name");
  assert.ok(marks.slice(7).every((m) => Math.abs(middle(m)[1] - (rows[1] - 5)) < 3));
  assert.ok(marks.every((m) => Number(m.x1) > Number(textAt(page, "dogs").x)), "marks to the right of the names");
  assert.ok(Number(textAt(page, "Our pets").y) < Number(all(page, "rect", "chart")[0].y), "the title is above the chart");
  assert.equal(label(page), "Our pets: dogs 7, cats 4, fish 0");
});

test("a pictograph draws one picture for each, in a row beside its name, with a key below", () => {
  const page = draw({ pictograph: [["dogs", 4], ["cats", 3], ["fish", 0]] });
  const chart = all(page, "rect", "chart")[0], bottom = Number(chart.y) + Number(chart.height);
  const inChart = things(page).filter((c) => Number(c.cy) < bottom), below = things(page).filter((c) => Number(c.cy) > bottom);
  assert.deepEqual(distinct(inChart.map((c) => c.cy)).map((y) => inChart.filter((c) => near(Number(c.cy), y)).length), [4, 3]);
  assert.equal(below.length, 1, "the key shows one picture");
  assert.ok(texts(page).includes("= 1"), "and what it stands for");
  assert.deepEqual(texts(page).filter((t) => t !== "= 1"), ["dogs", "cats", "fish"]);
  assert.equal(label(page), "dogs 4, cats 3, fish 0");
});

test("each picture in a pictograph can stand for more than one", () => {
  const page = draw({ pictograph: [["red", 8], ["blue", 6]], each: 2, as: "star", title: "Votes" });
  const stars = all(page, "polygon", "thing"), chart = all(page, "rect", "chart")[0], bottom = Number(chart.y) + Number(chart.height);
  assert.equal(stars.filter((s) => points(s)[0][1] < bottom).length, 7, "four stars for 8 and three for 6");
  assert.ok(texts(page).includes("= 2") && texts(page).includes("Votes"));
});

test("a clock has twelve numbers, a mark for every minute, and a short hand and a long hand", () => {
  const page = draw({ clock: "3:00" });
  assert.equal(all(page, "circle", "face").length, 1);
  assert.deepEqual(texts(page).map(Number).sort((p, q) => p - q), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(all(page, "line", "tick").length, 60);
  assert.equal(all(page, "line", "major").length, 12, "a longer mark at each number");
  const hour = all(page, "line", "hour")[0], minute = all(page, "line", "minute")[0];
  assert.ok(near(Number(hour.y2), Number(hour.y1)) && Number(hour.x2) > Number(hour.x1), "at 3:00 the short hand points at the 3");
  assert.ok(near(Number(minute.x2), Number(minute.x1)) && Number(minute.y2) < Number(minute.y1), "and the long hand at the 12");
  assert.ok(long(minute) > 1.3 * long(hour));
  assert.ok(Number(textAt(page, "3").x) > Number(textAt(page, "9").x) && Number(textAt(page, "12").y) < Number(textAt(page, "6").y));
  assert.equal(label(page), "3:00");
});

test("the hour hand moves on as the minutes pass", () => {
  const hand = (time, name) => { const l = all(draw({ clock: time }), "line", name)[0]; return [Number(l.x2) - Number(l.x1), Number(l.y2) - Number(l.y1)]; };
  const [mx, my] = hand("3:30", "minute");
  assert.ok(near(mx, 0) && my > 0, "at half past, the long hand points at the 6");
  const [hx, hy] = hand("3:30", "hour");
  assert.ok(near(Math.atan2(hx, -hy) * 180 / Math.PI, 105), "and the short hand is halfway from the 3 to the 4");
  const [nx, ny] = hand("12:15", "hour");
  assert.ok(near(Math.atan2(nx, -ny) * 180 / Math.PI, 7.5));
  const [fx, fy] = hand("7:05", "minute");
  assert.ok(near(Math.atan2(fx, -fy) * 180 / Math.PI, 30), "five past: the long hand at the 1");
});

test("a clock with no time has no hands, for the student to draw them", () => {
  const page = draw({ clock: "" });
  assert.equal(all(page, "line", "hand").length, 0);
  assert.equal(texts(page).length, 12);
  assert.equal(all(page, "circle", "pin").length, 1, "the middle is marked, to draw the hands from");
});

test("coins are discs in proportion to the real ones, each with its value", () => {
  const page = draw({ money: ["quarter", "nickel", "penny", "dime"] }), coins = all(page, "circle", "coin");
  assert.equal(coins.length, 4);
  const radius = coins.map((c) => Number(c.r));
  assert.ok(radius[0] > radius[1] && radius[1] > radius[2] && radius[2] > radius[3], "quarter, nickel, penny, dime: largest to smallest");
  assert.ok(near(radius[0] / radius[3], 24.26 / 17.91));
  assert.deepEqual(texts(page), ["25¢", "5¢", "1¢", "10¢"]);
  assert.deepEqual(coins.map((c) => c.class.includes("copper")), [false, false, true, false], "the penny is the copper one");
  assert.ok(near(Number(textAt(page, "25¢").x), Number(coins[0].cx)), "the value is on its coin");
  assert.equal(label(page), "25¢, 5¢, 1¢, 10¢");
});

test("bills are notes with their value, and can sit with coins", () => {
  const page = draw({ money: [10, 5, 1, "dime"] }), bills = all(page, "rect", "bill");
  assert.equal(bills.length, 3);
  assert.ok(Number(bills[0].width) > 2 * Number(bills[0].height), "longer than it is tall");
  assert.deepEqual(texts(page), ["$10", "$5", "$1", "10¢"]);
  assert.ok(Number(bills[1].x) > Number(bills[0].x) + Number(bills[0].width), "side by side, not overlapping");
});

test("a long run of money wraps onto a second row", () => {
  const coins = all(draw({ money: Array(12).fill("quarter") }), "circle", "coin");
  assert.equal(distinct(coins.map((c) => c.cy)).length, 2);
  assert.equal(distinct(all(draw({ money: Array(4).fill("quarter") }), "circle", "coin").map((c) => c.cy)).length, 1);
});

test("a ruler is numbered from 0 at even steps, with its 0 in from the end", () => {
  const page = draw({ ruler: 6, unit: "in" }), body = all(page, "rect", "ruler")[0], ticks = all(page, "line", "tick");
  assert.equal(ticks.length, 7);
  const xs = ticks.map((t) => Number(t.x1));
  for (let i = 2; i < xs.length; i++) { assert.ok(near(xs[i] - xs[i - 1], xs[1] - xs[0])); }
  assert.deepEqual(texts(page), ["0", "1", "2", "3", "4", "5", "6", "in"]);
  assert.ok(near(Number(textAt(page, "4").x), xs[4]), "a number under its mark");
  assert.ok(xs[0] > Number(body.x) + 8 && xs[6] < Number(body.x) + Number(body.width) - 8, "the ruler runs on past 0 and past the last number");
  assert.ok(ticks.every((t) => near(Number(t.y1), Number(body.y))), "marks start at the ruler's edge");
  assert.equal(label(page), "0 – 6 in");
  assert.deepEqual(texts(draw({ ruler: 3 })), ["0", "1", "2", "3"], "no unit unless the pack names one");
});

test("a ruler can be marked in halves, quarters, eighths or tenths, a shorter mark for a smaller part", () => {
  const lengths = (marks) => all(draw({ ruler: 2, marks }), "line", "tick").map(long);
  assert.equal(lengths("1/2").length, 5);
  const quarters = lengths("1/4");
  assert.equal(quarters.length, 9);
  assert.ok(quarters[0] > quarters[2] && quarters[2] > quarters[1] && near(quarters[1], quarters[3]), "whole, half, quarter");
  assert.equal(lengths("1/8").length, 17);
  const tenths = lengths("1/10");
  assert.equal(tenths.length, 21);
  assert.ok(tenths[5] > tenths[4] && tenths[5] < tenths[0], "the fifth tenth stands out");
  assert.equal(all(draw({ ruler: 2, marks: "1/4" }), "line", "major").length, 3, "only whole numbers are numbered");
});

test("something to measure lies along the ruler from one number to another", () => {
  const page = draw({ ruler: 6, measure: [1, "4 1/2"] }), body = all(page, "rect", "ruler")[0], bar = all(page, "rect", "measure")[0];
  const xs = all(page, "line", "tick").map((t) => Number(t.x1));
  assert.ok(near(Number(bar.x), xs[1]), "it starts at 1");
  assert.ok(near(Number(bar.x) + Number(bar.width), (xs[4] + xs[5]) / 2), "and ends at 4 1/2");
  assert.ok(Number(bar.y) + Number(bar.height) <= Number(body.y), "above the ruler");
  assert.ok(Number(body.y) - Number(bar.y) - Number(bar.height) < 6, "close enough to read its ends against the marks");
  assert.equal(label(page), "0 – 6; 1 – 4 1/2");
});

test("two things can be measured on one ruler, one above the other", () => {
  const bars = all(draw({ ruler: 8, measure: [[0, 5], [0, 3]] }), "rect", "measure");
  assert.equal(bars.length, 2);
  assert.ok(Number(bars[1].y) + Number(bars[1].height) <= Number(bars[0].y), "the second above the first");
  assert.ok(near(Number(bars[0].width) / Number(bars[1].width), 5 / 3));
});

test("words on the early pictures follow the language of the sheet, and cannot put markup into them", () => {
  const chart = { tally: [[{ en: "dogs", es: "perros" }, 3], [{ en: "cats", es: "gatos" }, 2]], title: { en: "Pets", es: "Mascotas" } };
  assert.deepEqual(texts(Figures.draw(chart, null, ["es"]).html), ["Mascotas", "perros", "gatos"]);
  const graph = { pictograph: [[{ en: "red", es: "rojo" }, 2], [{ en: "blue", es: "azul" }, 1]] };
  assert.deepEqual(texts(Figures.draw(graph, null, ["en", "es"]).html).slice(0, 2), ["red / rojo", "blue / azul"]);
  assert.ok(texts(Figures.draw({ ruler: 4, unit: { en: "inches", es: "pulgadas" } }, null, ["es"]).html).includes("pulgadas"));
  for (const figure of [{ tally: [["<b>", 1], ["y", 2]], title: "<i>" }, { pictograph: [["<b>", 1], ["y", 2]] }, { bond: ["<b>", 1, 2] }, { ruler: 3, unit: "<b>" }]) {
    const page = draw(figure);
    assert.ok(!/<[bi]>/.test(page) && page.includes("&lt;b&gt;"), page);
  }
});

test("small pictures of the early years sit beside the work, and long ones above it", () => {
  for (const figure of [{ objects: 10 }, { ten_frame: 7 }, { blocks: 47 }, { bond: [8, 5, 3] }, { tally: 12 }, { clock: "3:30" }, { money: ["dime", "dime", "penny"] }]) {
    assert.equal(Figures.draw(figure).wide, false, JSON.stringify(figure));
  }
  for (const figure of [{ objects: [20, 15] }, { ten_frame: 14 }, { blocks: 345 }, { ruler: 12 }]) {
    assert.equal(Figures.draw(figure).wide, true, JSON.stringify(figure));
  }
});

/* ---------- the picture on the key ---------- */

test("on the key, {} in a label is the answer the program worked out, marked so it stands out", () => {
  const table = Figures.draw({ table: [["cups", "2", "4"], ["eggs", "3", "{}"]] }, null, ["en"], "6").html;
  assert.match(table, /<td>3<\/td><td class="checked">6<\/td><\/tr><\/table>$/);
  const strip = Figures.draw({ strip: [{ parts: [[2, "2"], [3, "3"]], total: { en: "{} cups", es: "{} tazas" } }] }, null, ["es"], "5").html;
  assert.ok(strip.includes('<text class="checked" '), strip);
  assert.ok(texts(strip).includes("5 tazas") && !strip.includes("{}"));
  assert.equal((strip.match(/class="checked"/g) || []).length, 1, "only the label that holds the answer is marked");
});

test("an answer that is a fraction is stacked on the key's picture like any other", () => {
  const line = Figures.draw({ line: [0, 2], step: "1/4", labels: [0, 2], points: [["1 1/4", "{}"]] }, null, ["en"], "1 1/4").html;
  assert.deepEqual(texts(line), ["0", "2", "1", "1", "4"]);
  assert.equal(all(line, "text", "checked").length, 3);
  assert.equal(all(line, "line", "checked").length, 1, "and its bar is marked with it");
});

test("a worksheet's picture is drawn without an answer, so nothing in it is marked", () => {
  assert.ok(!draw({ table: [["cups", "2"], ["eggs", "3"]] }).includes("checked"));
});

/* ---------- pictures a child answers on, before they can read ---------- */

const keyed = (figure, answer) => Figures.draw(figure, null, ["en"], answer).html;
const box = (html) => attrs(html.match(/<svg[^>]*>/)[0]).viewBox.split(" ").map(Number);

test("a five frame is one row of five squares, filled from the left", () => {
  const page = draw({ five_frame: 3 });
  assert.equal(all(page, "rect", "cell").length, 5);
  assert.equal(distinct(all(page, "rect", "cell").map((c) => c.y)).length, 1, "one row");
  const counters = all(page, "circle", "counter");
  assert.equal(counters.length, 3);
  assert.ok(Math.max(...counters.map((c) => Number(c.cx))) < Number(all(page, "rect", "cell")[3].x), "the first three squares");
  assert.equal(all(draw({ five_frame: 0 }), "circle", "counter").length, 0);
  assert.equal(label(page), "3");
});

test("a number card is a numeral over that many dots in a frame", () => {
  const three = draw({ card: 3 });
  assert.equal(all(three, "rect", "card").length, 1);
  assert.deepEqual(texts(three), ["3"]);
  assert.ok(/<text class="numeral"/.test(three), "a numeral large enough to read across a table");
  assert.equal(all(three, "rect", "cell").length, 5, "five squares up to 5");
  assert.equal(all(three, "circle", "counter").length, 3);
  const eight = draw({ card: 8 });
  assert.equal(all(eight, "rect", "cell").length, 10, "and ten for 6 to 10");
  assert.equal(all(eight, "circle", "counter").length, 8);
  assert.equal(label(eight), "8");
  assert.ok(Figures.draw({ card: 10 }).wide === false, "a card sits beside the work");
});

test("a number path is a row of numbered boxes, and a missing number leaves its box empty", () => {
  const path = draw({ path: 5 });
  assert.equal(all(path, "rect", "step").length, 5);
  assert.deepEqual(texts(path), ["1", "2", "3", "4", "5"]);
  const gaps = draw({ path: 10, missing: [4, 7] });
  assert.equal(all(gaps, "rect", "step").length, 10);
  assert.deepEqual(texts(gaps), ["1", "2", "3", "5", "6", "8", "9", "10"]);
  // A screen reader hears each number, and "?" for one to write.
  assert.equal(label(gaps), "1, 2, 3, ?, 5, 6, ?, 8, 9, 10");
  assert.equal(label(draw({ path: 50 })), "1 – 50", "a long path gives its ends");
  const long = all(draw({ path: 20 }), "rect", "step");
  assert.equal(distinct(long.map((s) => s.y)).length, 2, "past ten it starts a second row");
});

test("things to pick from stand in a row, large, each in a space of its own", () => {
  const page = draw({ pick: ["blue fish", "red apple", "blue car", "sun"] }), found = all(page, "g", "thing");
  assert.equal(found.length, 4);
  assert.equal(all(page, "g", "c-blue").length, 2);
  const eyes = all(page, "circle", "k").map((c) => Number(c.r));
  assert.ok(Math.max(...eyes) > 3, "drawn several times the size of a thing to count");
  assert.equal(all(page, "ellipse", "ring").length, 0, "nothing is circled on the worksheet");
  assert.equal(label(page), "4");
  assert.ok(box(page)[2] > 300, "and the row runs across the sheet");
});

test("on the key, the ones to pick are circled: the checked answer says which", () => {
  const page = keyed({ pick: ["blue fish", "red apple", "blue car", "sun"] }, "1, 3"), rings = all(page, "ellipse", "ring");
  assert.equal(rings.length, 2);
  const cells = distinct(all(page, "rect", "place").map((c) => Number(c.x) + Number(c.width) / 2));
  assert.equal(cells.length, 4);
  assert.deepEqual(rings.map((ring) => cells.findIndex((x) => near(x, Number(ring.cx))) + 1), [1, 3]);
  assert.equal(all(keyed({ pick: ["apple", "fish"] }, "2"), "ellipse", "ring").length, 1);
});

test("something to pick can be a numeral or a small picture, such as a group to count", () => {
  const page = draw({ pick: [{ objects: 3, as: "frog" }, { objects: 5, as: "frog" }, 4, { ten_frame: 7 }] });
  assert.equal(all(page, "g", "thing").length, 8);
  assert.ok(texts(page).includes("4") && /<text class="numeral"[^>]*>4</.test(page));
  assert.equal(all(page, "rect", "cell").length, 10);
  assert.equal(all(page, "rect", "place").length, 4);
  // No two places overlap, whatever is in them: a row too long for the sheet runs on into another under it.
  const places = all(page, "rect", "place").map((c) => [Number(c.x), Number(c.y), Number(c.x) + Number(c.width), Number(c.y) + Number(c.height)]);
  assert.ok(Math.max(...places.map((p) => p[2])) - Math.min(...places.map((p) => p[0])) <= 560.01, "no wider than the sheet");
  places.forEach((p, i) => places.slice(i + 1).forEach((q) => {
    assert.ok(p[2] <= q[0] + 0.01 || q[2] <= p[0] + 0.01 || p[3] <= q[1] + 0.01 || q[3] <= p[1] + 0.01, "two places overlap");
  }));
});

test("two rows to match have a dot under each thing above and over each thing below, to draw a line between", () => {
  const page = draw({ match: [["apple", "fish", "ball"], ["ball", "apple", "fish"]] });
  assert.equal(all(page, "g", "thing").length, 6);
  const dots = all(page, "circle", "dot");
  assert.equal(dots.length, 6);
  const ys = distinct(dots.map((dot) => dot.cy));
  assert.equal(ys.length, 2);
  assert.ok(ys[1] - ys[0] > 70, "with room between the rows for the lines");
  assert.equal(all(page, "line", "join").length, 0, "no line is drawn on the worksheet");
  assert.equal(label(page), "3, 3");
});

test("on the key, each thing above is joined to its partner below: the checked answer says which", () => {
  const page = keyed({ match: [["apple", "fish", "ball"], ["ball", "apple", "fish"]] }, "2, 3, 1");
  const joins = all(page, "line", "join"), dots = all(page, "circle", "dot");
  assert.equal(joins.length, 3);
  const top = dots.slice(0, 3), under = dots.slice(3);
  joins.forEach((join, i) => {
    assert.ok(near(Number(join.x1), Number(top[i].cx)) && near(Number(join.y1), Number(top[i].cy)));
    const to = [2, 3, 1][i] - 1;
    assert.ok(near(Number(join.x2), Number(under[to].cx)) && near(Number(join.y2), Number(under[to].cy)));
  });
});

test("things by name are drawn a little smaller when that keeps them in one row; pictures run on into rows shared out evenly", () => {
  const rowsOf = (page) => { const ys = all(page, "rect", "place").map((c) => c.y); return distinct(ys).map((y) => ys.filter((v) => near(Number(v), y)).length); };
  const six = draw({ pick: ["triangle", "square", "hexagon", "circle", "rectangle", "star"] });
  assert.deepEqual(rowsOf(six), [6]);
  assert.ok(box(six)[2] <= 568.01, "and the row is no wider than the sheet");
  const sized = draw({ pick: ["blue triangle", "red circle", "small yellow triangle", "big green triangle", "orange square"] });
  assert.deepEqual(rowsOf(sized), [5]);
  const radius = Number(all(sized, "circle", "thing")[0].r), usual = Number(all(draw({ pick: ["red circle", "apple"] }), "circle", "thing")[0].r);
  assert.ok(radius < usual && radius > 0.6 * usual, "smaller than when there is room, and still large");
  assert.deepEqual(rowsOf(draw({ pick: [{ ten_frame: 7 }, { ten_frame: 4 }, { ten_frame: 9 }, { ten_frame: 2 }] })), [2, 2]);
  assert.deepEqual(rowsOf(draw({ match: [["apple", "big fish", "ball", "cat", "big dog"], ["dog", "ball", "apple", "fish", "cat"]] })), [5, 5]);
  const dots = all(draw({ match: [[{ objects: 4, as: "frog" }, "cat", "duck"], [{ card: 3 }, { card: 2 }, { card: 4 }]] }), "circle", "dot");
  dots.slice(0, 3).forEach((dot, i) => assert.ok(near(Number(dot.cx), Number(dots[3 + i].cx)), "each thing above stands over one below"));
});

test("the rows to match can be of different lengths, and hold groups and number cards", () => {
  const page = keyed({ match: [[{ objects: 2, as: "duck" }, { objects: 3, as: "frog" }, { objects: 2, as: "cat" }], [{ card: 3 }, { card: 2 }]] }, "2, 1, 2");
  assert.equal(all(page, "circle", "dot").length, 5);
  assert.equal(all(page, "line", "join").length, 3);
  assert.equal(all(page, "rect", "card").length, 2);
});

test("a pattern is a row of things with an empty box where the next one goes", () => {
  const page = draw({ pattern: ["red circle", "blue square", "red circle", "blue square", "?"] });
  assert.equal(all(page, "circle", "c-red").length, 2);
  assert.equal(all(page, "rect", "c-blue").length, 2);
  assert.equal(all(page, "rect", "blank").length, 1);
  const blank = all(page, "rect", "blank")[0], last = all(page, "rect", "c-blue")[1];
  assert.ok(Number(blank.x) > Number(last.x), "the box comes after the things");
  assert.ok(Number(blank.width) > Number(last.width), "and is big enough to draw in");
  assert.equal(label(page), "5");
});

test("on the key, the checked answer is drawn in the empty box", () => {
  const page = keyed({ pattern: ["red circle", "blue square", "red circle", "blue square", "?"] }, "red circle");
  assert.equal(all(page, "circle", "c-red").length, 3);
  assert.equal(all(page, "rect", "blank").length, 1);
  assert.ok(all(page, "rect", "blank")[0].class.split(" ").includes("checked"));
  const two = keyed({ pattern: ["star", "star", "heart", "star", "star", "?", "?"] }, "heart, star");
  assert.equal(all(two, "path", "thing").length, 2);
  assert.equal(all(two, "polygon", "thing").length, 5);
});

/* ---------- things a pack draws itself, heights and lengths, and other ways to mark ---------- */

const CANDLE = { main: "yellow", tall: [-3, 11], parts: [
  ["main", "M -3.4 -3 L 3.4 -3 L 3.4 11 L -3.4 11 Z"],
  ["line", "M 0 -3 L 0 -5.2"],
  ["orange", "M 0 -11 C 3.6 -8.4 2.8 -5.6 0 -5.2 C -2.8 -5.6 -3.6 -8.4 0 -11 Z"],
  ["ink", 0, 4, 1]] };
// Draw with the things a pack draws itself, as the page does for the pack it shows.
const own = (things, work) => { Figures.own(things); try { return work(); } finally { Figures.own(null); } };
const ys = (path) => path.d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2);
const high = (path) => Math.max(...ys(path)) - Math.min(...ys(path));
const close = (a, b) => Math.abs(a - b) < 0.06;

test("a pack can draw a thing of its own, from the parts the kit's own pictures are made of", () => {
  const page = own({ candle: CANDLE }, () => draw({ objects: 2, as: "candle" })), found = all(page, "g", "thing");
  assert.equal(found.length, 2);
  assert.ok(found.every((g) => g.class === "thing c-yellow"), "in the colour it says is its own");
  assert.equal(all(page, "path", "c-orange").length, 2, "a part can keep a colour whatever the thing's colour");
  assert.equal(all(page, "path", "m").length, 4);
  assert.equal(all(page, "path", "s").length, 2);
  assert.equal(all(page, "circle", "k").length, 2);
  const red = own({ candle: CANDLE }, () => draw({ objects: 1, as: "big red candle" }));
  assert.equal(all(red, "g", "c-red").length, 1, "and it takes a colour and a size like any other thing");
  assert.equal(all(draw({ objects: 1, as: "candle" }), "g", "thing").length, 0, "only on the page of the pack that draws it");
});

test("the words for a part say how it is filled: the thing's colour, lighter, darker, white, ink, a line, or a colour by name", () => {
  const parts = [["main", 0, 0, 3], ["light", 0, 0, 3], ["dark", 0, 0, 3], ["white", 0, 0, 3], ["ink", 0, 0, 3], ["line", 0, 0, 3],
    ["dashed", 0, 0, 3], ["green", 0, 0, 3], ["light blue", 0, 0, 3, 2], ["dark red", 0, 0, 3, 2]];
  const page = own({ dot: { main: "pink", parts } }, () => draw({ objects: 1, as: "dot" }));
  assert.deepEqual([...page.matchAll(/<(?:circle|ellipse) class="([^"]*)"/g)].map((m) => m[1]),
    ["m", "l", "h", "w", "k", "s", "s dash", "m c-green", "l c-blue", "h c-red"]);
  assert.deepEqual(Figures.PAINTS, ["main", "light", "dark", "white", "ink", "line", "dashed"]);
});

test("a pack's own thing supports soft (no-stroke), thin strokes, and #RRGGBB hex fills without inline styles", () => {
  const parts = [
    ["#FAD0A9", 0, 0, 5],
    ["soft #F58DA0", -2, 2, 1.5, 1],
    ["soft dark", "M 0 0 L 4 0 L 4 4 Z"],
    ["thin line", "M -2 3 Q 0 5 2 3"],
    ["thin #F5C542", 0, -4, 1.5],
  ];
  const page = own({ elf: { main: "green", parts } }, () => draw({ objects: 1, as: "elf" }));
  assert.ok(!page.includes("style="), "hex fills use SVG fill attributes, not inline styles");
  assert.ok(page.includes('class="hx" fill="#FAD0A9"'), page);
  assert.ok(page.includes('class="hx soft" fill="#F58DA0"'), page);
  assert.ok(page.includes('class="h soft"'), page);
  assert.ok(page.includes('class="s thin"'), page);
  assert.ok(page.includes('class="hx thin" fill="#F5C542"'), page);
  const css = Figures.CSS.join("\n");
  assert.ok(css.includes(".figure .thing .soft { stroke: none; }"));
  assert.ok(css.includes(".figure .plain .soft { display: none; }"));
  assert.ok(css.includes(".figure .thing .thin { stroke-width: .9; }"));
  assert.ok(css.includes(".figure .plain .hx { fill: #FFFFFF; }"));
  // Outline colouring mode marks the thing .plain so soft shading hides and hex fills turn white.
  const blank = own({ elf: { main: "green", parts } }, () => draw({ pick: ["elf"], mark: "red" }));
  assert.ok(blank.includes('class="thing plain c-green"'), blank);
});

test("a thing of a pack's own can put nothing on the page but shapes", () => {
  const bad = { main: 'red" onload="x', parts: [['main"><script>', 'M 0 0 L 5 5"/><script>alert(1)</script>'], ["ink", '1" onload="x', 0, 2]] };
  const page = own({ bad }, () => draw({ objects: 1, as: "bad" }));
  assert.ok(!/script|onload|alert/.test(page), page);
  assert.equal(all(page, "g", "thing").length, 1);
});

const STAMP_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==";
const OUTLINE_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("a pack's own thing can use an embedded raster stamp and switches to outline or vector parts in colouring mode", () => {
  const page = own({ elf: { image: STAMP_PNG } }, () => draw({ objects: 5, as: "elf", scatter: true }));
  const imgs = all(page, "image", "stamp");
  assert.equal(imgs.length, 5, "exact count stamped");
  assert.ok(imgs.every((img) => img.href === STAMP_PNG && img.preserveAspectRatio === "xMidYMid meet"));
  // Stretched comparison uses preserveAspectRatio="none" so heights visibly differ.
  const tall = own({ elf: { image: STAMP_PNG } }, () => draw({ pick: ["elf", "elf"], tall: [1, 2] }));
  const tallImgs = all(tall, "image", "stamp");
  assert.equal(tallImgs.length, 2);
  assert.equal(tallImgs[0].preserveAspectRatio, "xMidYMid meet");
  assert.equal(tallImgs[1].preserveAspectRatio, "none");
  assert.ok(near(Number(tallImgs[1].height) / Number(tallImgs[0].height), 2));
  // With outline, colouring worksheet uses outline and the key colours the answered ones with image.
  const blank = own({ elf: { image: STAMP_PNG, outline: OUTLINE_PNG } }, () => draw({ objects: 4, as: "elf", mark: "color", any: 2 }));
  assert.deepEqual(all(blank, "image", "stamp").map((i) => i.href), [OUTLINE_PNG, OUTLINE_PNG, OUTLINE_PNG, OUTLINE_PNG]);
  const done = own({ elf: { image: STAMP_PNG, outline: OUTLINE_PNG } }, () => keyed({ objects: 4, as: "elf", mark: "color", any: 2 }, "2"));
  assert.deepEqual(all(done, "image", "stamp").map((i) => i.href), [STAMP_PNG, STAMP_PNG, OUTLINE_PNG, OUTLINE_PNG]);
  // With vector parts fallback (no outline), colouring worksheet draws plain vector parts and key shows colour.
  const hybrid = { main: "green", image: STAMP_PNG, parts: [["main", 0, 0, 5]] };
  const blankHybrid = own({ elf: hybrid }, () => draw({ pick: ["elf", "elf"], mark: "color" }));
  assert.equal(all(blankHybrid, "image", "stamp").length, 0);
  assert.equal(all(blankHybrid, "g", "plain").length, 2);
  const doneHybrid = own({ elf: hybrid }, () => keyed({ pick: ["elf", "elf"], mark: "color" }, "1"));
  assert.equal(all(doneHybrid, "image", "stamp").length, 1);
  assert.equal(all(doneHybrid, "g", "plain").length, 1);
  // Unsafe image URLs are ignored and never written into SVG.
  const unsafe = own({ bad: { image: "https://evil.example/x.png" }, svg: { image: "data:image/svg+xml;base64,PHN2Zz4=" } },
    () => draw({ pick: ["bad", "svg"] }));
  assert.ok(!unsafe.includes("<image") && !unsafe.includes("evil.example") && !unsafe.includes("svg+xml"));
});

test("things to pick from can be different heights, and then they stand on one line", () => {
  const page = draw({ pick: ["rectangle", "rectangle", "rectangle"], tall: [1, 2, 1.5] }), found = all(page, "rect", "thing");
  assert.equal(found.length, 3);
  const up = found.map((f) => Number(f.height)), foot = found.map((f) => Number(f.y) + Number(f.height));
  assert.ok(near(up[1] / up[0], 2) && near(up[2] / up[0], 1.5), up.join(" "));
  assert.ok(foot.every((y) => close(y, foot[0])), "their feet are level: " + foot.join(" "));
  assert.equal(distinct(found.map((f) => f.width)).length, 1, "and they are one width");
  assert.ok(box(draw({ pick: ["rectangle", "rectangle"], tall: [1, 3] }))[3] < 200, "the tallest still fits the sheet");
  const rings = all(keyed({ pick: ["rectangle", "rectangle", "rectangle"], tall: [1, 2, 1.5] }, "2"), "ellipse", "ring");
  assert.ok(rings.length === 1 && Number(rings[0].ry) > up[1] / 2, "the key's circle goes round the whole of a tall one");
});

test("a thing grows where it is made to: a taller tree has a longer trunk under the same crown", () => {
  const page = draw({ pick: ["tree", "tree"], tall: [1, 2] }), crowns = all(page, "circle", "m"), trunks = all(page, "path", "c-brown");
  assert.equal(crowns.length, 2, "the crown stays round");
  assert.equal(crowns[0].r, crowns[1].r);
  assert.ok(high(trunks[1]) > 3 * high(trunks[0]), "all of the growing is in the trunk");
  const candles = own({ candle: CANDLE }, () => draw({ pick: ["candle", "candle"], tall: [1, 2.5] }));
  const flames = all(candles, "path", "c-orange"), bodies = all(candles, "path", "m").filter((p) => !p.class.includes("c-"));
  assert.ok(close(high(flames[0]), high(flames[1])), "a pack's own thing says where it grows: the flame is the same");
  assert.ok(high(bodies[1]) > 2.5 * high(bodies[0]));
  assert.ok(close(Math.max(...ys(bodies[0])), Math.max(...ys(bodies[1]))), "and both stand on the line");
});

test("a thing with no part made to grow is stretched whole", () => {
  const found = draw({ pick: ["circle", "circle"], tall: [1, 2] });
  assert.equal(all(found, "circle", "thing").length, 1);
  const tall = all(found, "ellipse", "thing");
  assert.ok(tall.length === 1 && near(Number(tall[0].ry) / Number(tall[0].rx), 2));
});

test("things can be different lengths, and then they lie one under another with their ends in line", () => {
  const page = draw({ pick: ["rectangle", "rectangle", "rectangle"], long: [1, 3, 2] }), found = all(page, "rect", "thing");
  const left = found.map((f) => Number(f.x)), wide = found.map((f) => Number(f.width)), top = found.map((f) => Number(f.y));
  assert.ok(left.every((x) => close(x, left[0])), left.join(" "));
  assert.ok(near(wide[1] / wide[0], 3) && near(wide[2] / wide[0], 2), wide.join(" "));
  assert.ok(top[0] < top[1] && top[1] < top[2], "one under another");
  assert.equal(distinct(found.map((f) => f.height)).length, 1);
  assert.ok(box(page)[2] < 560, "and the longest fits the sheet");
  const high = Number(found[0].height);
  assert.ok(top[1] - top[0] < high + 30, "close enough to compare: " + (top[1] - top[0]) + " for things " + high + " high");
  const ring = all(keyed({ pick: ["rectangle", "rectangle", "rectangle"], long: [1, 3, 2] }, "2"), "ellipse", "ring")[0];
  assert.ok(Number(ring.ry) < high / 2 + 12 && Number(ring.rx) > wide[1] / 2, "and the key's circle fits the long one");
});

test("the child can be asked to color the ones that fit: they are drawn with no colour, and the key colors them in", () => {
  const figure = { pick: ["tree", "tree", "tree"], tall: [1, 2, 1.5], mark: "color" }, sheet = draw(figure);
  assert.equal(all(sheet, "g", "plain").length, 3, "nothing is coloured on the worksheet");
  const plain = (page) => all(page, "g", "thing").map((g) => g.class.split(" ").includes("plain"));
  assert.deepEqual(plain(keyed(figure, "2")), [true, false, true]);
  assert.equal(all(keyed(figure, "2"), "ellipse", "ring").length, 0, "and nothing is circled");
  assert.deepEqual(plain(keyed({ pick: ["circle", "star"], mark: "color" }, "1, 2")), []);
  assert.equal(all(draw({ pick: ["circle", "star"], mark: "color" }), "circle", "plain").length, 1, "a flat shape too");
  assert.ok(Figures.CSS.some((line) => /^\.figure \.thing\.plain\b/.test(line)), "plain is white on paper");
});

test("or to cross them out: the key crosses out the ones the answer names", () => {
  const figure = { pick: ["apple", "fish", "apple"], mark: "cross" };
  assert.equal(all(draw(figure), "line", "strike").length, 0);
  const key = keyed(figure, "2");
  assert.equal(all(key, "line", "strike").length, 2);
  assert.equal(all(key, "ellipse", "ring").length, 0);
});

/* ---------- more ways to mark: a box, a colour by name, several at once, a number to write, any so many ---------- */

const placesOf = (page) => distinct(all(page, "rect", "place").map((c) => Number(c.x) + Number(c.width) / 2));
const placeOf = (page, x) => placesOf(page).findIndex((at) => Math.abs(at - x) < 1) + 1;
const classes = (page) => all(page, "g", "thing").map((g) => g.class.split(" "));

test("the ways to mark are a circle, a cross, a box, coloring in, and a number to write", () => {
  assert.deepEqual(Figures.WAYS, ["circle", "cross", "box", "color", "number"]);
});

test("the child can be asked to draw a box round the ones that fit", () => {
  const figure = { pick: ["square", "circle", "rectangle"], mark: "box" }, key = keyed(figure, "1, 3");
  assert.equal(all(draw(figure), "rect", "ring").length, 0);
  const boxes = all(key, "rect", "ring");
  assert.deepEqual(boxes.map((b) => placeOf(key, Number(b.x) + Number(b.width) / 2)), [1, 3]);
  assert.equal(all(key, "ellipse", "ring").length, 0);
});

test("a colour by name asks for that colour: the key colours the ones that fit with it, whatever colour they are named with", () => {
  const figure = { pick: ["red apple", "apple", "apple"], mark: "blue" };
  assert.deepEqual(classes(draw(figure)).map((c) => c.includes("plain")), [true, true, true]);
  const key = classes(keyed(figure, "2"));
  assert.deepEqual(key.map((c) => c.includes("plain")), [true, false, true]);
  assert.ok(key[1].includes("c-blue") && !key[1].includes("c-red"));
  const flat = keyed({ pick: ["circle", "circle"], mark: "green" }, "1");
  assert.equal(all(flat, "circle", "c-green").length, 1, "a flat shape too");
});

test("a picture can ask for several marks at once, and the answer says which things take each", () => {
  const figure = { pick: ["circle", "square", "circle", "square"], mark: ["circle", "cross"] }, key = keyed(figure, "1, 3; 2, 4");
  assert.deepEqual(all(key, "ellipse", "ring").map((ring) => placeOf(key, Number(ring.cx))), [1, 3]);
  const strikes = all(key, "line", "strike");
  assert.equal(strikes.length, 4);
  assert.deepEqual(distinct(strikes.map((l) => placeOf(key, middle(l)[0]))), [2, 4]);
  const painted = classes(keyed({ pick: ["tree", "tree", "tree"], tall: [1, 3, 2], mark: ["blue", "red"] }, "2; 1"));
  assert.deepEqual(painted.map((c) => c.find((name) => /^c-/.test(name)) + (c.includes("plain") ? " plain" : "")), ["c-red", "c-blue", "c-green plain"]);
  assert.equal(classes(draw({ pick: ["tree", "tree"], mark: ["circle", "red"] })).filter((c) => c.includes("plain")).length, 2,
    "when any of the marks is a colour, nothing is coloured on the worksheet");
});

test("a number to write: a box under each thing, and the key prints the answer's number in each", () => {
  const figure = { pick: ["tree", "tree", "tree"], tall: [2, 1, 3], mark: "number" }, sheet = draw(figure);
  const boxes = all(sheet, "rect", "write");
  assert.equal(boxes.length, 3);
  assert.deepEqual(boxes.map((b) => placeOf(sheet, Number(b.x) + Number(b.width) / 2)), [1, 2, 3]);
  assert.deepEqual(texts(sheet), [], "empty on the worksheet");
  const feet = all(sheet, "path", "c-brown").map((path) => Math.max(...ys(path)));
  assert.ok(Math.min(...boxes.map((b) => Number(b.y))) > Math.max(...feet), "under the things, not over them");
  const key = keyed(figure, "2, 1, 3");
  assert.deepEqual(texts(key), ["2", "1", "3"]);
  assert.deepEqual(["2", "1", "3"].map((n) => placeOf(key, Number(textAt(key, n).x))), [1, 2, 3]);
  assert.match(textAt(key, "2").class, /checked/);
  assert.equal(all(key, "ellipse", "ring").length, 0);
});

test("things of different lengths get their box to write in at the start of each row", () => {
  const figure = { pick: ["fish", "fish", "fish"], long: [2, 1, 3], mark: "number" }, sheet = draw(figure);
  const boxes = all(sheet, "rect", "write"), rows = all(sheet, "rect", "place");
  assert.equal(boxes.length, 3);
  boxes.forEach((b, i) => {
    assert.ok(Number(b.x) + Number(b.width) <= Number(rows[i].x), "beside the row");
    assert.ok(near(Number(b.y) + Number(b.height) / 2, Number(rows[i].y) + Number(rows[i].height) / 2), "level with it");
  });
  assert.deepEqual(texts(keyed(figure, "2, 1, 3")), ["2", "1", "3"]);
});

test("any so many: the answer is how many to mark, and the key marks that many from the first", () => {
  const figure = { pick: ["apple", "apple", "apple", "apple", "apple"], mark: "color", any: 3 };
  assert.deepEqual(classes(keyed(figure, "3")).map((c) => c.includes("plain")), [false, false, false, true, true]);
  const two = classes(keyed({ pick: ["apple", "apple", "apple", "apple", "apple"], mark: ["red", "green"], any: [3, 2] }, "3; 2"));
  assert.deepEqual(two.map((c) => c.find((name) => /^c-/.test(name))), ["c-red", "c-red", "c-red", "c-green", "c-green"]);
  assert.equal(all(keyed({ pick: ["cat", "cat", "cat"], any: 2 }, "2"), "ellipse", "ring").length, 2);
});

test("objects to count can be marked too: count out so many, or mark the ones of a kind", () => {
  const flowers = { objects: 12, as: "flower", mark: "circle", any: 7 };
  assert.equal(all(draw(flowers), "ellipse", "ring").length, 0);
  assert.equal(all(keyed(flowers, "7"), "ellipse", "ring").length, 7);
  const mixed = { objects: [3, 5, 2], as: ["circle", "star", "square"], scatter: true, mark: "cross" }, key = keyed(mixed, "4, 5, 6, 7, 8");
  const stars = all(key, "polygon", "thing").map((star) => points(star)).map((corners) =>
    [corners.reduce((sum, c) => sum + c[0], 0) / corners.length, corners.reduce((sum, c) => sum + c[1], 0) / corners.length]);
  const crossed = all(key, "line", "strike").map(middle);
  assert.equal(crossed.length, 10);
  crossed.forEach((at) => assert.ok(stars.some((star) => Math.hypot(star[0] - at[0], star[1] - at[1]) < 2.5), "each cross is on a star"));
  const colored = { objects: 5, as: "apple", mark: "color", any: 3 };
  assert.equal(all(draw(colored), "g", "plain").length, 5);
  assert.equal(all(keyed(colored, "2"), "g", "plain").length, 3);
});

test("a picture says whether a child answers on it, and whether its answer is places in it", () => {
  assert.ok(Figures.answeredOn({ pick: ["apple", "fish"] }) && Figures.answeredOn({ match: [["apple"], ["apple"]] }) && Figures.answeredOn({ pattern: ["star", "?"] }));
  assert.ok(!Figures.answeredOn({ objects: 5 }) && Figures.answeredOn({ objects: 5, mark: "circle" }));
  assert.ok(!Figures.answeredOn(null) && !Figures.answeredOn({ ten_frame: 3 }));
  assert.ok(Figures.placed({ pick: ["apple", "fish"] }) && Figures.placed({ match: [["apple"], ["apple"]] }));
  assert.ok(!Figures.placed({ pattern: ["star", "?"] }), "a pattern's answer names a thing");
  assert.ok(!Figures.placed({ pick: ["apple", "fish"], any: 1 }), "how many is a number the key prints");
  assert.ok(Figures.placed({ pick: ["tree", "tree"], mark: "number" }));
});

/* ---------- a scene: things set down where the pack says, at any size, and turned ---------- */

const groups = (page) => [...page.matchAll(/<g class="(thing[^"]*)">/g)].map((m) => m[1]);
const centre = (circle) => [Number(circle.cx), Number(circle.cy)];
const dots = (page) => all(page, "circle", "thing").map(centre);

test("a scene sets each thing down where it says: across, then up, 40 to a unit", () => {
  const page = draw({ scene: [{ thing: "circle", at: [2, 1] }, { thing: "circle", at: [5, 1] }, { thing: "circle", at: [2, 3] }] });
  const [a, b, c] = dots(page);
  assert.ok(near(b[0] - a[0], 120) && near(b[1], a[1]), "three units to the right");
  assert.ok(near(c[0], a[0]) && near(a[1] - c[1], 80), "two units up the page");
  assert.equal(label(page), "3");
});

test("size is how many units across a thing's square is, and big or small still count", () => {
  const page = draw({ scene: [{ thing: "circle", at: [1, 1] }, { thing: "circle", at: [4, 1], size: 2 }, { thing: "big circle", at: [8, 1] }] });
  const [one, two, big] = all(page, "circle", "thing").map((c) => Number(c.r));
  assert.ok(near(one, 9 * 40 / 22), "a circle reaches 9 of the 11 from its middle to the edge of its square");
  assert.ok(near(two, 2 * one) && near(big, 1.5 * one));
});

test("turn turns a thing about its middle, so many degrees clockwise, and the picture makes room for it as turned", () => {
  const flat = draw({ scene: [{ thing: "rectangle", at: [3, 3], size: 4 }] }), turned = draw({ scene: [{ thing: "rectangle", at: [3, 3], size: 4, turn: 90 }] });
  assert.ok(!flat.includes("rotate("));
  assert.match(turned, /<g transform="rotate\(90 120 -120\)"><rect class="thing"/);
  const [, , wide, tall] = box(flat), [, , wideTurned, tallTurned] = box(turned);
  assert.ok(wide > tall && near(wideTurned, tall) && near(tallTurned, wide), "lying down, then standing up");
  const tilted = box(draw({ scene: [{ thing: "rectangle", at: [3, 3], size: 4, turn: 45 }] }));
  assert.ok(tilted[2] > tall && tilted[2] < wide + tall && near(tilted[2], tilted[3]));
});

test("a thing in a scene can be drawn taller or longer, as so many times its own", () => {
  const rod = { rod: { main: "blue", parts: [["main", "M -11 -2 L 11 -2 L 11 2 L -11 2 Z"]] } };
  const page = own(rod, () => draw({ scene: [{ thing: "rod", at: [3, 1], long: 5 }, { thing: "rod", at: [0.5, 0] }] }));
  const [long, short] = all(page, "path", "m").map((path) => path.d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0));
  assert.ok(near(Math.max(...long) - Math.min(...long), 200), "five units long");
  assert.ok(near(Math.max(...short) - Math.min(...short), 40), "one unit long: it fills its square from side to side");
  assert.ok(near(Math.min(...long), 20) && near(Math.min(...short), 0), "so things can be laid end to end");
});

test("a scene can hold labels, lines, and small pictures of their own", () => {
  const page = draw({ scene: [{ label: "A", at: [1, 2] }, { line: [0, 0, 6, 0] }, { line: [0, 1, 6, 1], as: "dashed" },
    { line: [0, 2, 6, 2], as: "arrow" }, { ten_frame: 7, at: [3, 4] }] });
  assert.deepEqual([Number(textAt(page, "A").x), Number(textAt(page, "A").y) - 5], [40, -80]);
  const lines = [...page.matchAll(/<line class="(stroke[^"]*)" x1="0" y1="(-?\d+)" x2="240" y2="\2"\/>/g)].map((m) => m[1] + " " + m[2]);
  assert.deepEqual(lines, ["stroke 0", "stroke dashed -40", "stroke -80"]);
  assert.equal(all(page, "polygon", "arrow").length, 1, "an arrow has a head");
  assert.equal(all(page, "circle", "counter").length, 7);
  const cells = all(page, "rect", "frame")[0], inset = /<g transform="translate\((-?[\d.]+) (-?[\d.]+)\)">/.exec(page);
  assert.ok(near(Number(inset[1]) + Number(cells.x) + Number(cells.width) / 2, 120) && near(Number(inset[2]) + Number(cells.y) + Number(cells.height) / 2, -160),
    "the frame's middle is where the scene says");
  assert.ok(!draw({ scene: [{ label: "<b>", at: [1, 1] }] }).includes("<b>"));
});

test("room keeps a space of that size whatever is in it, and grid rules it in squares", () => {
  const empty = draw({ scene: [{ thing: "ball", at: [1, 1] }], room: [8, 4] });
  assert.ok(box(empty)[2] >= 320 && box(empty)[3] >= 160);
  assert.equal(all(empty, "line", "grid").length, 0);
  const ruled = draw({ scene: [{ thing: "ball", at: [1, 1] }], room: [8, 4], grid: true });
  assert.equal(all(ruled, "line", "grid").length, 9 + 5);
  assert.ok(ruled.indexOf('class="grid"') < ruled.indexOf('class="thing'), "the grid lies under the things");
});

test("things in a scene can be marked: the key marks the ones the answer names, by their place in the list", () => {
  const figure = { scene: [{ thing: "house", at: [3, 2], size: 3 }, { thing: "ball", at: [3, 0.5] }, { label: "x", at: [0, 0] }, { thing: "cat", at: [6, 2] }], mark: "circle" };
  assert.equal(all(draw(figure), "ellipse", "ring").length, 0);
  const rings = all(keyed(figure, "2"), "ellipse", "ring");
  assert.equal(rings.length, 1);
  assert.ok(near(Number(rings[0].cx), 120) && near(Number(rings[0].cy), -20));
  assert.ok(Number(rings[0].rx) < 40, "a ring fits the thing it is round");
  const big = all(keyed(figure, "1"), "ellipse", "ring")[0];
  assert.ok(Number(big.rx) > 60, "and is larger round a larger thing");
  assert.equal(all(keyed(figure, "3"), "ellipse", "ring").length, 0, "a label is not a thing to mark");
  const colored = { ...figure, mark: ["red", "cross"] };
  assert.deepEqual(groups(draw(colored)).map((c) => c.includes("plain")), [true, true, true]);
  const key = keyed(colored, "2; 4");
  assert.deepEqual(groups(key), ["thing plain c-yellow", "thing c-red", "thing plain c-orange"]);
  assert.equal(all(key, "line", "strike").length, 2);
  assert.ok(Figures.answeredOn(figure) && Figures.placed(figure) && !Figures.answeredOn({ scene: figure.scene }));
});

test("a scene can be one of the things to pick from: which picture shows it", () => {
  const under = { scene: [{ thing: "house", at: [2, 2], size: 2 }, { thing: "ball", at: [2, 0.5] }] };
  const over = { scene: [{ thing: "house", at: [2, 1], size: 2 }, { thing: "ball", at: [2, 2.6] }] };
  const page = keyed({ pick: [under, over] }, "1");
  assert.equal(groups(page).length, 4);
  assert.equal(all(page, "ellipse", "ring").length, 1);
});

// ---------- a spinner: a circle in equal parts, to spin a paper clip on round a pencil point ----------
const sectors = (html) => [...html.matchAll(/<path class="sector[^"]*"[^>]*>/g)].map((m) => attrs(m[0]));

test("a spinner is a circle in equal parts, each with its number, starting at the top", () => {
  const spinner = draw({ spinner: [1, 2, 3, 4] });
  assert.equal(sectors(spinner).length, 4);
  assert.match(sectors(spinner)[0].d, /^M0 0 L0 -80 A80 80 0 0 1 80 0 Z$/, "the first part runs from the top a quarter turn clockwise");
  assert.deepEqual(texts(spinner), ["1", "2", "3", "4"]);
  const one = textAt(spinner, "1"), three = textAt(spinner, "3");
  assert.ok(Number(one.x) > 0 && Number(one.y) < 20 && Number(three.x) < 0 && Number(three.y) > 0, "each number sits in its own part");
  assert.equal(all(spinner, "circle", "pin").length, 1, "the middle is marked, for the pencil point");
  const two = sectors(draw({ spinner: [1, 2] }));
  assert.match(two[0].d, /^M0 0 L0 -80 A80 80 0 0 1 0 80 Z$/, "half a turn each");
});
test("a part of a spinner can be a colour, or hold a thing by name", () => {
  const colours = sectors(draw({ spinner: ["red", "blue", "red"] }));
  assert.deepEqual(colours.map((sector) => sector.class), ["sector c-red", "sector c-blue", "sector c-red"]);
  const things = draw({ spinner: ["apple", "blue fish", 3] });
  assert.equal(sectors(things).length, 3);
  assert.ok(sectors(things).every((sector) => sector.class === "sector"));
  assert.equal((things.match(/class="thing[ "]/g) || []).length, 2, "an apple and a fish");
  assert.deepEqual(texts(things), ["3"]);
});

// ---------- one piece to print and cut out: a thing, a numeral, a word or any picture ----------
test("a piece to cut out is a thing, a numeral, a word or a picture, each a drawing of its own", () => {
  const box = (html) => html.match(/viewBox="([-\d. ]+)"/)[1].split(" ").map(Number);
  const numeral = Figures.piece(7).html, thing = Figures.piece("red apple").html;
  assert.match(numeral, /^<svg class="figure figure-piece"/);
  assert.deepEqual(texts(numeral), ["7"]);
  assert.ok(thing.includes('class="thing c-red"') || thing.includes("c-red"));
  assert.deepEqual(box(numeral).slice(2), box(Figures.piece(10).html).slice(2), "cards of numerals are one size");
  assert.ok(box(numeral)[2] >= 110 && box(numeral)[3] >= 80);
  assert.deepEqual(texts(Figures.piece({ label: { en: "three", es: "tres" } }, null, ["es"]).html), ["tres"]);
  assert.deepEqual(texts(Figures.piece({ label: "seven" }).html), ["seven"]);
  assert.match(Figures.piece({ ten_frame: 4 }).html, /^<svg class="figure figure-ten_frame"/);
  assert.match(Figures.piece({ path: 10 }).html, /^<svg class="figure figure-path"/);
});


// ---------- graphs drawn from data, a plane with axes, a chart of numbers, and geometry set down in a scene ----------

const number = (value) => Number(value);
const turnedTexts = (html) => [...html.matchAll(/<text[^>]*transform="rotate\(-90[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

test("a bar graph stands a bar on one baseline for each name, as tall as its number on a scale from 0", () => {
  const graph = draw({ bar_graph: [["dogs", 7], ["cats", 4]] });
  const bars = all(graph, "rect", "column");
  assert.equal(bars.length, 2);
  assert.ok(near(number(bars[0].height) / number(bars[1].height), 7 / 4), "7 to 4");
  assert.ok(near(number(bars[0].y) + number(bars[0].height), number(bars[1].y) + number(bars[1].height)), "one baseline");
  assert.ok(number(bars[1].x) > number(bars[0].x) + number(bars[0].width), "a gap between the bars");
  for (const label of ["dogs", "cats", "0", "1", "7"]) { assert.ok(texts(graph).includes(label), label); }
  assert.ok(!texts(graph).includes("8"), "the scale ends on the first line at or above the tallest bar");
  assert.equal(all(graph, "line", "grid").length, 7, "a line across at every step above 0");
});

test("a bar graph's scale counts in steps and ends where the pack says, and a bar can end between two lines", () => {
  const graph = draw({ bar_graph: [["Mon", 20], ["Tue", 35]], step: 10, top: 50 });
  const scale = texts(graph).filter((label) => /^\d+$/.test(label));
  assert.deepEqual(scale, ["0", "10", "20", "30", "40", "50"]);
  const lines = all(graph, "line", "grid").map((line) => number(line.y1)).sort((a, b) => a - b);
  const rise = lines[1] - lines[0], bars = all(graph, "rect", "column");
  assert.ok(near(number(bars[1].height), 3.5 * rise), "35 is three and a half steps of 10");
});

test("a bar of 0 is left for the student to draw, and the graph can carry a title and a name for each side", () => {
  const graph = draw({ bar_graph: [["dogs", 7], ["cats", 0]], top: 10, title: "Our pets", axes: ["Pet", "Children"] });
  assert.equal(all(graph, "rect", "column").length, 1);
  assert.ok(texts(graph).includes("Our pets") && texts(graph).includes("Pet"));
  assert.deepEqual(turnedTexts(graph), ["Children"], "the name of the scale reads up its side");
  assert.ok(texts(graph).includes("10") && !texts(graph).includes("11"));
});

test("joined bars touch, as in a histogram", () => {
  const bars = all(draw({ bar_graph: [["0-9", 3], ["10-19", 6]], joined: true }), "rect", "column");
  assert.ok(near(number(bars[0].x) + number(bars[0].width), number(bars[1].x)));
});

test("a bar graph's labels can be in the sheet's languages, and its key can mark the checked answer", () => {
  const graph = Figures.draw({ bar_graph: [[{ en: "dogs", es: "perros" }, 3], ["{}", 5]] }, null, ["es"], "gatos").html;
  assert.ok(texts(graph).includes("perros") && !texts(graph).includes("dogs"));
  assert.match(graph, /<text class="checked"[^>]*>gatos<\/text>/);
});

test("a line plot draws one mark for each value over its number, stacked where a number comes more than once", () => {
  const plot = draw({ line_plot: [1, 2, 2, 3, 3, 3], scale: [0, 4] });
  const marks = all(plot, "path", "ex").map((mark) => mark.d.match(/-?[\d.]+/g).map(Number));
  assert.equal(marks.length, 6);
  const middles = marks.map((m) => [(m[0] + m[2]) / 2, (m[1] + m[3]) / 2]);
  const ticks = all(plot, "line", "tick").map((tick) => number(tick.x1));
  assert.equal(ticks.length, 5);
  assert.ok(near(middles[0][0], ticks[1]) && near(middles[1][0], ticks[2]) && near(middles[3][0], ticks[3]), "each over its own number");
  assert.ok(near(middles[1][0], middles[2][0]) && middles[2][1] < middles[1][1], "the second 2 sits above the first");
  assert.equal(new Set(middles.slice(3).map((m) => m[1])).size, 3, "three marks over 3, one above another");
  assert.deepEqual(texts(plot), ["0", "1", "2", "3", "4"]);
});

test("a line plot counts in fractions when its step is one, and an empty one keeps room for the student's marks", () => {
  const plot = draw({ line_plot: ["1/2", "3/4"], scale: [0, 1], step: "1/4", title: "Leaf lengths" });
  const ticks = all(plot, "line", "tick").map((tick) => number(tick.x1));
  assert.equal(ticks.length, 5);
  const marks = all(plot, "path", "ex").map((mark) => mark.d.match(/-?[\d.]+/g).map(Number));
  assert.ok(near((marks[0][0] + marks[0][2]) / 2, ticks[2]) && near((marks[1][0] + marks[1][2]) / 2, ticks[3]));
  assert.ok(texts(plot).includes("Leaf lengths") && all(plot, "line", "bar").length === 3, "1/4, 1/2 and 3/4 are stacked fractions");
  const empty = draw({ line_plot: [], scale: [0, 10] });
  assert.equal(all(empty, "path", "ex").length, 0);
  const [, top, , tall] = attrs(empty.match(/<svg[^>]*>/)[0]).viewBox.split(" ").map(Number);
  assert.ok(top < -60 && tall > 90, "room above the line to draw in");
});

test("a plane is a grid of squares with two numbered axes that cross at 0", () => {
  const plane = draw({ plane: [[-5, 5], [-5, 5]] });
  const grid = all(plane, "line", "grid");
  assert.equal(grid.length, 22, "eleven lines each way");
  const axes = all(plane, "line", "axis");
  assert.equal(axes.length, 2);
  const upright = grid.filter((line) => line.x1 === line.x2).map((line) => number(line.x1)).sort((a, b) => a - b);
  const level = grid.filter((line) => line.y1 === line.y2).map((line) => number(line.y1)).sort((a, b) => a - b);
  assert.ok(near(upright[1] - upright[0], level[1] - level[0]), "squares");
  const across = axes.find((line) => line.y1 === line.y2), up = axes.find((line) => line.x1 === line.x2);
  assert.ok(near(number(across.y1), level[5]) && near(number(up.x1), upright[5]), "the axes cross in the middle, at 0");
  for (const label of ["-5", "-1", "1", "5", "x", "y"]) { assert.ok(texts(plane).includes(label), label); }
  assert.equal(texts(plane).filter((label) => label === "0").length, 1, "one 0, where the axes cross");
});

test("a plane that starts at 0 has its axes along its left and bottom edges, and counts in the steps the pack gives", () => {
  const plane = draw({ plane: [[0, 10], [0, 50]], step: [1, 5], axes: ["Hours", "Miles"] });
  const grid = all(plane, "line", "grid");
  assert.equal(grid.length, 22);
  for (const label of ["10", "5", "50", "45", "Hours"]) { assert.ok(texts(plane).includes(label), label); }
  assert.ok(!texts(plane).includes("x") && !texts(plane).includes("y"));
  assert.deepEqual(turnedTexts(plane), ["Miles"]);
});

// How far a place is from the straight piece between two others.
function farFrom(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
// Where a number pair lies in a drawn plane, from two of its grid lines.
function placeIn(html, spans, steps) {
  const grid = all(html, "line", "grid");
  const upright = grid.filter((line) => line.x1 === line.x2).map((line) => number(line.x1)).sort((a, b) => a - b);
  const level = grid.filter((line) => line.y1 === line.y2).map((line) => number(line.y1)).sort((a, b) => b - a);
  const cell = upright[1] - upright[0];
  return (x, y) => [upright[0] + (x - spans[0][0]) / steps[0] * cell, level[0] - (y - spans[1][0]) / steps[1] * cell];
}

test("points, segments and lines are set on the plane by their numbers, and a line runs on to the edges", () => {
  const spans = [[-5, 5], [-5, 5]];
  const plane = draw({ plane: spans, points: [[2, 3, "A"], [-4, 1], ["1/2", "-2.5"]], segments: [[-4, 1, 2, 3]], lines: [[0, 1, 1, 3]] });
  const at = placeIn(plane, spans, [1, 1]);
  const dots = all(plane, "circle", "point").map((dot) => [number(dot.cx), number(dot.cy)]);
  assert.equal(dots.length, 3);
  [[2, 3], [-4, 1], [0.5, -2.5]].forEach((pair, n) => {
    const [x, y] = at(pair[0], pair[1]);
    assert.ok(near(dots[n][0], x) && near(dots[n][1], y), "point " + pair);
  });
  assert.ok(texts(plane).includes("A"));
  const segment = all(plane, "line", "stroke")[0];
  assert.ok(near(number(segment.x1), at(-4, 1)[0]) && near(number(segment.y2), at(2, 3)[1]));
  // y = 2x + 1 leaves a plane from -5 to 5 at (-3, -5) and (2, 5).
  const line = all(plane, "line", "graph")[0], ends = [[number(line.x1), number(line.y1)], [number(line.x2), number(line.y2)]].sort((a, b) => a[0] - b[0]);
  assert.ok(near(ends[0][0], at(-3, -5)[0]) && near(ends[0][1], at(-3, -5)[1]) && near(ends[1][0], at(2, 5)[0]) && near(ends[1][1], at(2, 5)[1]));
  assert.equal(all(plane, "polygon", "arrow").length >= 2, true, "an arrowhead where the line leaves the plane");
});

test("a curve is drawn from the numbers of its polynomial, or through its points, and stays on the plane", () => {
  const spans = [[-4, 4], [-5, 5]];
  const plane = draw({ plane: spans, curves: [{ poly: [-4, 0, 1] }, { through: [[-4, 4], [0, 0], [4, 4]] }] });
  const at = placeIn(plane, spans, [1, 1]);
  const [parabola, vee] = all(plane, "path", "graph").map((path) => path.d);
  const pairs = (d) => d.match(/-?[\d.]+ -?[\d.]+/g).map((pair) => pair.split(" ").map(Number));
  const [bottom, top] = [at(0, -5)[1], at(0, 5)[1]];
  assert.ok(pairs(parabola).every(([, y]) => y <= bottom + 0.02 && y >= top - 0.02), "no part of the curve is outside the plane");
  // The curve is drawn with as few points as show its shape, so a place is on it when it is on a piece between two of them.
  const closeTo = (target) => pairs(parabola).some((b, n, list) => n > 0 && farFrom(target, list[n - 1], b) < 1.5);
  assert.ok(closeTo(at(0, -4)) && closeTo(at(2, 0)) && closeTo(at(-3, 5)), "y = x² − 4 passes through (0, −4), (2, 0) and (−3, 5)");
  assert.deepEqual(pairs(vee).map((pair) => pair.map((v) => Math.round(v))), [at(-4, 4), at(0, 0), at(4, 4)].map((pair) => pair.map((v) => Math.round(v))));
});

test("a chart of numbers sets them out in rows, leaves out the ones the student writes, and shades the ones the pack lists", () => {
  const chart = draw({ number_chart: [1, 100], missing: [34, 57], shade: [10, 20, 30] });
  const cells = all(chart, "rect", "cell");
  assert.equal(cells.length, 100);
  assert.ok(near(number(cells[10].x), number(cells[0].x)) && number(cells[10].y) > number(cells[0].y), "11 is under 1");
  assert.ok(near(number(cells[9].y), number(cells[0].y)), "10 ends the first row");
  assert.equal(texts(chart).length, 98);
  assert.ok(!texts(chart).includes("34") && !texts(chart).includes("57") && texts(chart).includes("100"));
  assert.equal(all(chart, "rect", "on").length, 3);
  assert.ok((cells[9].class || "").split(" ").includes("on") && !(cells[8].class || "").split(" ").includes("on"), "10 is shaded and 9 is not");
  const fives = all(draw({ number_chart: [0, 49], across: 5 }), "rect", "cell");
  assert.ok(near(number(fives[5].x), number(fives[0].x)) && number(fives[5].y) > number(fives[0].y), "five in a row: 5 is under 0");
});

test("a scene draws a shape through its corners and a circle by its radius, in the scene's own units", () => {
  const scene = draw({ scene: [{ polygon: [[1, 1], [5, 1], [2, 4]] }, { polygon: [[6, 1], [8, 1], [8, 3]], fill: "blue", as: "dashed" },
    { circle: 2, at: [3, 3] }, { circle: 1, at: [9, 4], fill: "yellow" }] });
  const [first, second] = all(scene, "polygon", "stroke");
  assert.deepEqual(points(first), [[40, -40], [200, -40], [80, -160]], "40 to a unit, and up on the page is up in the scene");
  assert.ok(!first.class.includes("filled") && second.class.split(" ").includes("filled") && second.class.split(" ").includes("c-blue") && second.class.split(" ").includes("dashed"));
  const [ring, disc] = all(scene, "circle", "stroke");
  assert.deepEqual([ring.cx, ring.cy, ring.r], ["120", "-120", "80"]);
  assert.ok(disc.class.split(" ").includes("c-yellow"));
});

test("an arc marks an angle between two directions, with its sides when asked and a square for a right angle", () => {
  const scene = draw({ scene: [{ arc: [0, 90], at: [1, 1], size: 1, rays: 3 }, { arc: [0, 90], at: [6, 1], as: "square", size: 0.5 }, { arc: [0, 270], at: [10, 3], size: 1 }] });
  const [arc, reflex] = all(scene, "path", "arc").map((path) => path.d);
  // From the right of the point, anticlockwise, to straight above it.
  assert.match(arc, /^M 80 -40 A 40 40 0 0 0 40 -80$/);
  assert.match(reflex, /^M 440 -120 A 40 40 0 1 0 400 -80$/, "more than half a turn takes the long way round");
  const rays = all(scene, "line", "stroke").map((line) => [line.x1, line.y1, line.x2, line.y2].map(Number));
  assert.deepEqual(rays, [[40, -40, 160, -40], [40, -40, 40, -160]], "two sides, each 3 units long");
  assert.match(all(scene, "path", "corner")[0].d, /^M 260 -40 L 260 -60 L 240 -60$/);
});

test("a dot marks a point and sets its name beside it", () => {
  const scene = draw({ scene: [{ dot: "O", at: [3, 3] }, { dot: "", at: [5, 3] }] });
  const dots = all(scene, "circle", "dot");
  assert.deepEqual(dots.map((dot) => [dot.cx, dot.cy]), [["120", "-120"], ["200", "-120"]]);
  assert.deepEqual(texts(scene), ["O"]);
  const name = textAt(scene, "O");
  assert.ok(number(name.x) > 120 && number(name.y) < -115, "up and to the right of its dot");
});

test("a shape, a circle or an angle in a scene can be marked on the key", () => {
  const figure = { scene: [{ arc: [0, 40], at: [1, 1], rays: 2 }, { arc: [0, 90], at: [5, 1], rays: 2 }, { polygon: [[8, 1], [10, 1], [9, 3]] }, { circle: 1, at: [12, 2] }], mark: "circle" };
  assert.equal(all(Figures.draw(figure).html, "ellipse", "ring").length, 0);
  const rings = all(Figures.draw(figure, null, null, "2, 4").html, "ellipse", "ring");
  assert.equal(rings.length, 2);
  assert.ok(near(number(rings[1].cx), 480) && near(number(rings[1].cy), -80), "round the circle");
});

test("a circle graph cuts a circle into parts as large as their numbers, from the top and clockwise, each with its name", () => {
  const graph = draw({ circle_graph: [["dogs", 1], ["cats", 3]] });
  const parts = all(graph, "path", "sector").map((part) => part.d);
  assert.equal(parts.length, 2);
  // A quarter of the circle: from the top to the right. Then three quarters, the long way round, back to the top.
  assert.match(parts[0], /^M0 0 L0 -70 A70 70 0 0 1 70 0 Z$/);
  assert.match(parts[1], /^M0 0 L70 0 A70 70 0 1 1 0 -70 Z$/);
  assert.deepEqual(texts(graph), ["dogs 1", "cats 3"]);
  assert.ok(number(textAt(graph, "dogs 1").x) > 0 && number(textAt(graph, "cats 3").x) < 0, "each name is beside its own part");
  assert.notEqual(all(graph, "path", "sector")[0].class, all(graph, "path", "sector")[1].class, "neighbours differ in colour");
});

test("a circle graph can leave its numbers off, and carry a title", () => {
  const graph = draw({ circle_graph: [["walk", 50], ["bus", 30], ["car", 20]], numbers: false, title: "Getting to school" });
  assert.deepEqual(texts(graph).sort(), ["Getting to school", "bus", "car", "walk"]);
});

test("a box plot draws a box from the first quarter to the third over a numbered line, with the median in it and a whisker to each end", () => {
  const plot = draw({ box_plot: [2, 5, 7, 9, 12], scale: [0, 14], step: 2 });
  const ticks = all(plot, "line", "tick").map((tick) => number(tick.x1));
  assert.equal(ticks.length, 8);
  const unit = (ticks[1] - ticks[0]) / 2, box = all(plot, "rect", "column")[0];
  assert.ok(near(number(box.x), 5 * unit) && near(number(box.width), 4 * unit), "from 5 to 9");
  const median = all(plot, "line", "median")[0];
  assert.ok(near(number(median.x1), 7 * unit) && near(number(median.x2), 7 * unit));
  const whiskers = all(plot, "line", "whisker").map((line) => [number(line.x1), number(line.x2)].sort((a, b) => a - b));
  assert.ok(whiskers.some((w) => near(w[0], 2 * unit) && near(w[1], 5 * unit)) && whiskers.some((w) => near(w[0], 9 * unit) && near(w[1], 12 * unit)));
  assert.deepEqual(texts(plot), ["0", "2", "4", "6", "8", "10", "12", "14"]);
});

// ---------- a bar graph on its side or with several bars to a name, an inequality on a line, a protractor, a solid ----------

test("a bar graph on its side runs its bars from one line at the left, with the scale along the bottom", () => {
  const graph = draw({ bar_graph: [["dogs", 7], ["cats", 4]], flat: true, axes: ["Pet", "Children"] });
  const bars = all(graph, "rect", "column");
  assert.equal(bars.length, 2);
  assert.ok(near(number(bars[0].x), number(bars[1].x)), "one line at the left");
  assert.ok(near(number(bars[0].width) / number(bars[1].width), 7 / 4), "7 to 4");
  assert.ok(number(bars[1].y) > number(bars[0].y), "the second name is under the first");
  const scale = ["0", "1", "7"].map((label) => textAt(graph, label));
  assert.ok(near(number(scale[0].y), number(scale[2].y)) && number(scale[2].x) > number(scale[1].x), "the numbers run along the bottom");
  assert.deepEqual(turnedTexts(graph), ["Pet"], "the name of the bars' side reads up the page");
  assert.ok(texts(graph).includes("Children"));
});

test("a bar graph with two numbers to a name stands two bars side by side for each, and says in a legend which is which", () => {
  const graph = draw({ bar_graph: [["Mon", 20, 15], ["Tue", 35, 30]], step: 5, legend: ["Grade 3", "Grade 4"] });
  const bars = all(graph, "rect", "column").filter((bar) => number(bar.height) > 14);
  assert.equal(bars.length, 4);
  assert.ok(near(number(bars[0].x) + number(bars[0].width), number(bars[1].x)), "the two bars of a name touch");
  assert.ok(near(number(bars[0].height) / number(bars[1].height), 20 / 15));
  assert.ok(!bars[0].class.includes("second") && bars[1].class.split(" ").includes("second") && bars[3].class.split(" ").includes("second"));
  assert.ok(number(bars[2].x) > number(bars[1].x) + number(bars[1].width), "a gap between the names");
  assert.ok(texts(graph).includes("Grade 3") && texts(graph).includes("Grade 4"));
  assert.equal(all(graph, "rect", "second").length, 3, "two bars and the legend's own square");
});

test("an inequality is drawn heavy along the number line, with a hollow dot where its end is not included", () => {
  const ray = draw({ line: [-5, 5], shade: [[3, "right", "open"]] });
  const ticks = all(ray, "line", "tick").map((tick) => number(tick.x1)), at = (value) => ticks[value + 5];
  const heavy = all(ray, "line", "heavy")[0];
  assert.ok(near(Math.min(number(heavy.x1), number(heavy.x2)), at(3)) && Math.max(number(heavy.x1), number(heavy.x2)) > at(5), "from 3 on past the end");
  const ends = all(ray, "circle", "end");
  assert.equal(ends.length, 1);
  assert.ok(near(number(ends[0].cx), at(3)) && ends[0].class.split(" ").includes("open"));
  const stretch = draw({ line: [-5, 5], shade: [[-1, 3, "open", "closed"]] });
  const between = all(stretch, "line", "heavy")[0], dots = all(stretch, "circle", "end");
  assert.deepEqual([number(between.x1), number(between.x2)].sort((a, b) => a - b).map(Math.round), [at(-1), at(3)].map(Math.round));
  assert.ok(dots[0].class.split(" ").includes("open") && !dots[1].class.split(" ").includes("open"), "open at -1, filled at 3");
  // Every number: the whole line, with an arrowhead at each end and no dot.
  const whole = draw({ line: [-5, 5], shade: [["all"]] }), every = all(whole, "line", "heavy")[0];
  assert.ok(Math.min(number(every.x1), number(every.x2)) < at(-5) && Math.max(number(every.x1), number(every.x2)) > at(5), "past both ends");
  assert.equal(all(whole, "polygon", "heavy-head").length, 2);
  assert.equal(all(whole, "circle", "end").length, 0);
  const left = all(draw({ line: [0, 10], shade: [[2, "left"]] }), "line", "heavy")[0];
  assert.ok(Math.min(number(left.x1), number(left.x2)) < 0, "a ray to the left runs past the start of the line");
});

// The way a side of the angle points from the protractor's middle, in degrees: 0 right, 90 up, 180 left.
const pointing = (ray) => Math.round(Math.atan2(-number(ray.y2) || 0, number(ray.x2)) * 180 / Math.PI);

test("a protractor has a mark for every degree and two scales numbered in tens, one from each end", () => {
  const tool = draw({ protractor: 40 });
  assert.equal(all(tool, "line", "tick").length, 181);
  assert.equal(texts(tool).length, 38);
  assert.equal(texts(tool).filter((label) => label === "90").length, 2, "the scales agree at the top");
  assert.equal(texts(tool).filter((label) => label === "0").length, 2);
  const inner = [...tool.matchAll(/<text class="small" x="([-\d.]+)" y="([-\d.]+)">(\d+)<\/text>/g)].filter((m) => m[3] === "40").map((m) => Number(m[1]));
  assert.ok(inner.some((x) => x > 0) && inner.some((x) => x < 0), "40 is on the right of one scale and on the left of the other");
  assert.deepEqual(all(tool, "line", "ray").map(pointing), [0, 40], "one side along the baseline to the right, the other at 40 degrees");
});

test("a protractor's angle can open from the left, cross the scale at two readings, or be left for the student to draw", () => {
  assert.deepEqual(all(draw({ protractor: 130, from: "left" }), "line", "ray").map(pointing), [180, 50]);
  assert.deepEqual(all(draw({ protractor: [30, 100] }), "line", "ray").map(pointing), [30, 100]);
  assert.equal(all(draw({ protractor: "" }), "line", "ray").length, 0);
});

test("a cylinder is drawn in proportion, with its radius and height written on it and its far rim dashed", () => {
  const solid = draw({ solid: "cylinder", radius: 3, height: 8, unit: "cm" });
  const sides = all(solid, "line", "edge").filter((line) => line.x1 === line.x2);
  assert.equal(sides.length, 2);
  const tall = Math.abs(number(sides[0].y2) - number(sides[0].y1)), across = Math.abs(number(sides[1].x1) - number(sides[0].x1));
  assert.ok(near(tall / across, 8 / 6), "8 high and 6 across");
  assert.ok(texts(solid).includes("3 cm") && texts(solid).includes("8 cm"));
  assert.ok(all(solid, "path", "hidden").length >= 1);
  const wide = draw({ solid: "cylinder", diameter: 6, height: "?" });
  assert.ok(texts(wide).includes("6") && texts(wide).includes("?"), "a diameter in place of the radius, and ? for what is asked");
});

test("a cone and a pyramid show their height as a dashed line inside, and a slant height when given one", () => {
  const cone = draw({ solid: "cone", radius: 3, height: 4, slant: 5, unit: "cm" });
  assert.ok(["3 cm", "4 cm", "5 cm"].every((label) => texts(cone).includes(label)));
  assert.ok(all(cone, "line", "hidden").some((line) => line.x1 === line.x2), "the height, straight down from the tip");
  const square = draw({ solid: "pyramid", base: 6, height: 4, unit: "m" });
  assert.equal(texts(square).filter((label) => label === "6 m").length, 1, "a square base is labelled once");
  assert.equal(all(square, "line", "hidden").length, 4, "two far edges of the base, the far edge to the tip, and the height");
  const oblong = draw({ solid: "pyramid", base: [6, 3], height: 4, slant: 5 });
  assert.ok(["6", "3", "4", "5"].every((label) => texts(oblong).includes(label)));
});

test("a sphere shows its radius or its diameter, and a triangular prism its base, its height and its length", () => {
  const ball = draw({ solid: "sphere", radius: "2.5", unit: "in" });
  const round = all(ball, "circle", "body")[0], spoke = all(ball, "line", "edge")[0];
  assert.ok(near(Math.abs(number(spoke.x2) - number(spoke.x1)), number(round.r)) && texts(ball).includes("2.5 in"));
  const across = all(draw({ solid: "sphere", diameter: 12 }), "line", "edge")[0];
  assert.ok(near(Math.abs(number(across.x2) - number(across.x1)), 2 * number(round.r)));
  const prism = draw({ solid: "prism", base: 6, height: 4, length: 10, unit: "ft" });
  assert.ok(["6 ft", "4 ft", "10 ft"].every((label) => texts(prism).includes(label)));
  assert.equal(all(prism, "line", "hidden").length, 4, "three far edges and the height of the triangle");
});

test("figure titles and labels escape SVG-sensitive characters", () => {
  const tricky = 'A < B & "C"';
  for (const figure of [
    { bar_graph: [["A & B", 3], ["C < D", 5]], title: tricky },
    { line_plot: [1, 2, 2], scale: [0, 3], title: tricky },
    { circle_graph: [["A & B", 3], ["C", 5]], title: tricky },
    { box_plot: [1, 2, 3, 4, 5], scale: [0, 6], title: tricky },
    { tally: [["A & B", 3], ["C", 2]], title: tricky },
    { pictograph: [["A & B", 2], ["C", 3]], title: tricky },
  ]) {
    const svg = Figures.draw(figure, (s) => s, ["en"]).html;
    assert.ok(svg.includes("A &lt; B &amp;"), "escapes < and & in title");
    assert.ok(!svg.includes("A < B"), "never embeds raw < in SVG text");
  }
});

test("a number line that reaches ten thousand prints every label, the ones with a comma too", () => {
  const page = draw({ line: [9000, 10000], step: 100, labels: "all", points: [[9400, "A"]] });
  assert.deepEqual(texts(page).slice(0, 11), ["9000", "9100", "9200", "9300", "9400", "9500", "9600", "9700", "9800", "9900", "10,000"]);
  const ticks = all(page, "line", "major").map((t) => Number(t.x1));
  assert.equal(ticks.length, 11, "every labelled tick is a long one");
  assert.ok(near(Number(textAt(page, "10,000").x), ticks[10]), "the last label stands under the last tick");
  assert.deepEqual(texts(draw({ line: [0, 30000], step: 10000, labels: "all" })), ["0", "10,000", "20,000", "30,000"]);
});

test("the rule that leaves a shape hollow is weaker than every rule that fills one by its class", () => {
  // How strong a selector is, as [classes, names]: a class, an attribute or a :not() counts as a class, and
  // whatever stands inside :where() counts for nothing.
  const strength = (selector) => {
    const bare = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "");
    return [(bare.match(/\.[\w-]+|\[[^\]]*\]|:not\(/g) || []).length, (bare.match(/(^|[\s>+~])[a-z]+/g) || []).length];
  };
  const rules = Figures.CSS.map((rule) => /^([^{]+)\{([^}]*)\}/.exec(rule)).filter(Boolean)
    .map((m) => ({ selectors: m[1].split(",").map((s) => s.trim()), body: m[2] }));
  const hollow = rules.filter((rule) => /fill:\s*none/.test(rule.body)).flatMap((rule) => rule.selectors);
  assert.ok(hollow.some((s) => /circle/.test(s)) && hollow.some((s) => /rect/.test(s)) && hollow.some((s) => /path/.test(s)));
  const filled = rules.filter((rule) => /(^|[;\s])fill:\s*(?!none)\S/.test(rule.body)).flatMap((rule) => rule.selectors)
    .filter((s) => !/\btext\b/.test(s));
  assert.ok(filled.includes(".figure .counter") && filled.includes(".figure .point") && filled.includes(".figure .sector") && filled.includes(".figure .end"));
  const weakest = Math.min(...filled.map((s) => strength(s)[0]));
  for (const selector of hollow) {
    assert.ok(strength(selector)[0] < weakest, selector + " would outrank a rule that fills by class, and the shape would print hollow");
  }
  // A shape with a fill of its own keeps it: the rule does not reach it at all.
  assert.ok(hollow.filter((s) => /circle|rect|path|ellipse/.test(s)).every((s) => s.includes(":not([fill])")));
});

test("colours that tell things apart each carry a texture, so a copy in black and white keeps them apart", () => {
  const textures = (html) => [...html.matchAll(/<pattern id="kit-texture-([a-z]+)-(\d+)"/g)].map((m) => m[1]);
  const shapes = (html) => [...html.matchAll(/class="weave" style="fill: url\(#kit-texture-([a-z]+)-(\d+)\)"/g)].map((m) => m[1]);
  // A spinner of three colours: a texture for each colour, and one textured copy of each part over its colour.
  const spinner = draw({ spinner: ["red", "blue", "red", "green"] });
  assert.match(spinner, /class="figure figure-spinner textured"/);
  assert.deepEqual(textures(spinner).sort(), ["blue", "green", "red"]);
  assert.deepEqual(shapes(spinner), ["red", "blue", "red", "green"]);
  // Things by colour, wherever they stand: counted, to pick from, in a pattern, and shapes filled in a scene.
  for (const figure of [{ objects: [3, 2], as: ["red circle", "purple circle"] }, { pick: ["red star", "brown star"] },
    { pattern: ["red square", "blue square", "red square", "?"] }, { objects: [2, 2], as: ["red apple", "blue fish"] },
    { scene: [{ polygon: [[0, 0], [2, 0], [2, 2]], fill: "red" }, { circle: 1, at: [4, 1], fill: "blue" }] }]) {
    const html = draw(figure);
    assert.match(html, /textured/, JSON.stringify(figure));
    assert.ok(shapes(html).length >= 2 && new Set(shapes(html)).size === 2, JSON.stringify(figure));
  }
  // Each picture has textures of its own, so one on a tab that is hidden lends nothing to another.
  const one = /kit-texture-red-(\d+)/.exec(draw({ spinner: ["red", "blue"] }))[1], two = /kit-texture-red-(\d+)/.exec(draw({ spinner: ["red", "blue"] }))[1];
  assert.notEqual(one, two);
  // One colour tells nothing apart, and numbers need no texture: the picture is as it was.
  for (const figure of [{ objects: 5, as: "red circle" }, { spinner: [1, 2, 3] }, { spinner: ["apple", "fish"] }]) {
    assert.doesNotMatch(draw(figure), /textur|class="weave"/, JSON.stringify(figure));
  }
  // A sheet copied in colour leaves them off.
  Figures.own({}, null, true);
  try { assert.doesNotMatch(draw({ spinner: ["red", "blue"] }), /textur|class="weave"/); } finally { Figures.own({}, null, false); }
});

test("a picture's label says what it marks, so a student who hears the sheet read aloud can work from it", () => {
  assert.equal(label(draw({ plane: [[-5, 5], [-5, 5]], points: [[2, 3, "A"], [-1, 4]], segments: [[0, 0, 2, 3, "AB"]] })),
    "x -5 – 5, y -5 – 5; A (2, 3), (-1, 4); AB (0, 0) – (2, 3)");
  assert.equal(label(draw({ line: [0, 2], points: [["1/2", "A"], "3/2"], hops: [[0, 1, "+1"]] })), "0 – 2; A 1/2, 3/2; 0 → 1 +1");
  assert.equal(label(draw({ line: [0, 10], upright: true, points: [4] })), "0 – 10; 4");
  assert.equal(label(draw({ number_chart: [1, 100], missing: [24, 47] })), "1 – 100; 23, ?, 25; 46, ?, 48");
  assert.equal(label(draw({ plane: [[0, 10], [0, 10]], points: Array.from({ length: 41 }, (_, n) => [n % 10, n % 7]) })), "x 0 – 10, y 0 – 10; 41");
});

test("on a worksheet a label does not say the problem's own answer: it says ? in its place", () => {
  const asked = (figure, answers) => label(Figures.draw(figure, null, ["en"], undefined, answers).html);
  assert.equal(asked({ clock: "3:30" }, ["3:30"]), "?");
  assert.equal(asked({ clock: "3:30 p.m." }, ["3:30p.m."]), "?");
  assert.equal(asked({ clock: "3:30" }, ["4:30"]), "3:30");
  assert.equal(asked({ shaded: ["3/5", "2/5"] }, ["3/5"]), "?, 2/5");
  assert.equal(asked({ thermometer: 23, scale: [-10, 40], unit: "°C" }, ["23"]), "? °C");
  assert.equal(asked({ tally: 7 }, ["7"]), "?");
  assert.equal(asked({ plane: [[-5, 5], [-5, 5]], points: [[2, 3, "A"]] }, ["(2,3)"]), "x -5 – 5, y -5 – 5; A ?");
  assert.equal(asked({ line: [0, 2], points: [["3/4", "A"]] }, ["3/4"]), "0 – 2; A ?");
  // The key, and a sheet whose problem asks something else, say it.
  assert.equal(label(Figures.draw({ clock: "3:30" }, null, ["en"], "3:30").html), "3:30");
});

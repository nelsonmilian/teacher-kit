// Pictures for a problem, drawn from the numbers a pack gives: a flat shape, a number line, a strip diagram,
// a shaded fraction and a table.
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
  for (const figure of [{ shape: [[0, 0], [6, 0], [0, 4]] }, { line: [0, 2] }, { strip: [{ parts: [[2, "2"]] }] }, { shaded: "3/5" }]) {
    assert.match(draw(figure), /^<svg class="figure figure-\w+" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]+">[\s\S]*<\/svg>$/);
  }
  assert.deepEqual(Figures.KINDS, ["shape", "line", "strip", "shaded", "table"]);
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

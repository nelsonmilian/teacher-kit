// Data displays beyond their first limits: a table of two ways, a pictograph with part of a picture, a spinner of
// many or unequal parts, bars of any number, stacked bars, histograms from their classes, stem-and-leaf plots,
// box plots side by side and with their outliers, line plots of a few hundred values, and a chart of jobs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Figures = require("../figures.js");
const wasm = await loadMathEngineWasm();

const draw = (figure, answer) => Figures.draw(figure, null, ["en"], answer).html;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const all = (html, name, css) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))].map((m) => attrs(m[0]))
  .filter((a) => css.split(" ").every((word) => (a.class || "").split(" ").includes(word)));
const texts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const named = (html) => /aria-label="([^"]*)"/.exec(html)[1];
const SVG = /^<svg class="figure figure-\w+" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]+">[\s\S]*<\/svg>$/;
// One line of the language, reading a picture's values or a problem's givens: the value as the key prints it, or why
// it is refused.
const value = (code, figure, given) => { const out = wasm.evalDsl(code, { ...(figure ? { figure } : {}), ...(given ? { given } : {}) }); return out.ok ? out.formatted : "ERROR " + out.error; };
function said(result) { return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok"; }
// A problem checked as a pack is: its answer by the math engine, and what its pictures draw beside it.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return said(K.withDrawn(results, K.drawnChecks(pack, results))[0]);
}
const bars = (html, css) => all(html, "rect", css || "column").map((a) => [a.x, a.y, a.width, a.height].map(Number));

/* ---------- tables ---------- */

test("a table can name its rows and its columns both, and one of many cells is drawn with smaller ones", () => {
  const small = draw({ table: [["+", 1, 2], [1, 2, 3], [2, 3, 4]], headers: "both" });
  assert.match(small, /^<table class="figure figure-table"><tr><th>\+<\/th><th>1<\/th>/);
  assert.equal((small.match(/<th/g) || []).length, 5);
  assert.equal((small.match(/<td/g) || []).length, 4);
  // A multiplication chart to 12 with its names: 13 rows of 13 cells.
  const chart = Array.from({ length: 13 }, (_, i) => Array.from({ length: 13 }, (_, j) => i === 0 ? (j === 0 ? "×" : j) : j === 0 ? i : i * j));
  const big = draw({ table: chart, headers: "both" });
  assert.match(big, /^<table class="figure figure-table dense">/);
  assert.equal((big.match(/<th/g) || []).length, 25);
  assert.match(big, /<td>144<\/td><\/tr><\/table>$/);
  assert.match(Figures.CSS.join("\n"), /table\.figure\.dense th, table\.figure\.dense td \{[^}]*font-size/);
  // A table as it was is drawn as it was.
  assert.match(draw({ table: [["cups", 2, 4], ["eggs", 3, "?"]] }), /^<table class="figure figure-table"><tr><th>cups<\/th><td>2<\/td>/);
});

/* ---------- pictographs and spinners ---------- */

test("a pictograph draws half, a quarter or three quarters of a picture for what is left over", () => {
  const half = all(draw({ pictograph: [["red", 7], ["blue", 4]], each: 2, as: "star" }), "svg", "portion");
  assert.equal(half.length, 1);
  assert.deepEqual([half[0].width, half[0].height, half[0].overflow], ["12", "24", "hidden"]);
  assert.equal(half[0].viewBox, [half[0].x, half[0].y, "12", "24"].join(" "));
  // 10, 25 and 35 at 20 each: a half, one and a quarter, one and three quarters.
  const parts = all(draw({ pictograph: [["Mon", 10], ["Tue", 25], ["Wed", 35]], each: 20, as: "apple" }), "svg", "portion");
  assert.deepEqual(parts.map((a) => a.width), ["12", "6", "18"]);
  assert.equal(all(draw({ pictograph: [["red", 8], ["blue", 6]], each: 2 }), "svg", "portion").length, 0);
});

test("a spinner has up to 12 parts, and parts of the sizes given", () => {
  const twelve = draw({ spinner: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
  assert.equal(all(twelve, "path", "sector").length, 12);
  assert.deepEqual(texts(twelve), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  // Sizes of 3, 2 and 1: a half, a third and a sixth of the circle, from the top and clockwise.
  const unequal = all(draw({ spinner: ["red", "blue", "green"], sizes: [3, 2, 1] }), "path", "sector");
  assert.deepEqual(unequal.map((a) => a.d), ["M0 0 L0 -80 A80 80 0 0 1 0 80 Z", "M0 0 L0 80 A80 80 0 0 1 -69.28 -40 Z", "M0 0 L-69.28 -40 A80 80 0 0 1 0 -80 Z"]);
  assert.deepEqual(unequal.map((a) => a.class), ["sector c-red", "sector c-blue", "sector c-green"]);
  // A part of more than half the circle goes the long way round.
  assert.match(all(draw({ spinner: [1, 2], sizes: [3, 1] }), "path", "sector")[0].d, /A80 80 0 1 1 /);
  // Sizes that are not one for each part are left aside, and the parts are equal.
  assert.match(all(draw({ spinner: [1, 2], sizes: [3] }), "path", "sector")[0].d, /^M0 0 L0 -80 A80 80 0 0 1 0 80 Z$/);
  // A check counts the share of a part from its sizes.
  assert.equal(value("figure.sizes[0] / sum(figure.sizes)", { spinner: ["red", "blue", "green"], sizes: [3, 2, 1] }), "1/2");
});

/* ---------- bar graphs ---------- */

test("a bar stands for any number: a fraction, a decimal, or one below 0, which hangs from the line at 0", () => {
  const chance = draw({ bar_graph: [["0", "1/8"], ["1", "3/8"], ["2", "3/8"], ["3", "1/8"]], step: "1/8", joined: true });
  assert.deepEqual(texts(chance).slice(0, 4), ["0", "1/8", "1/4", "3/8"]);
  assert.deepEqual(bars(chance).map((bar) => bar[3]), [26, 78, 78, 26]);
  const below = draw({ bar_graph: [["Mon", 3], ["Tue", -2], ["Wed", 5]] });
  assert.deepEqual(texts(below).slice(0, 8), ["-2", "-1", "0", "1", "2", "3", "4", "5"]);
  // The line at 0 is two steps up from the foot of the scale. A bar above it ends there, and one below starts there.
  const [mon, tue, wed] = bars(below);
  assert.deepEqual([mon[1] + mon[3], tue[1], wed[1] + wed[3]], [-52, -52, -52]);
  assert.deepEqual([mon[3], tue[3], wed[3]], [78, 52, 130]);
  assert.deepEqual(all(below, "line", "axis").map((a) => [a.y1, a.y2]), [["-52", "-52"], ["0", "-182"]]);
  // Lying on its side, a bar below 0 runs left from the line at 0.
  const flat = bars(draw({ bar_graph: [["Mon", 3], ["Tue", -2]], flat: true }));
  assert.equal(flat[1][0] + flat[1][2], flat[0][0]);
  // Decimals count on a scale of decimals.
  assert.deepEqual(texts(draw({ bar_graph: [["a", "2.5"], ["b", "-1.5"]], step: "0.5" })).slice(0, 3), ["-1.5", "-1", "-0.5"]);
});

test("the numbers of a scale are written with their unit", () => {
  assert.deepEqual(texts(draw({ bar_graph: [["Rent", 950], ["Food", 420]], step: 250, unit: "$" })).slice(0, 5), ["$0", "$250", "$500", "$750", "$1,000"]);
  assert.deepEqual(texts(draw({ bar_graph: [["Rent", "950.50"], ["Food", 420]], step: 250, unit: "$" })).slice(0, 5), ["$0.00", "$250.00", "$500.00", "$750.00", "$1,000.00"]);
  assert.deepEqual(texts(draw({ bar_graph: [["A", "62.5"], ["B", "37.5"]], step: 25, top: 100, unit: "%" })).slice(0, 5), ["0%", "25%", "50%", "75%", "100%"]);
  assert.deepEqual(texts(draw({ bar_graph: [["A", 6], ["B", -4]], step: 2, unit: "°C" })).slice(0, 3), ["-4°C", "-2°C", "0°C"]);
  assert.deepEqual(texts(draw({ bar_graph: [["A", 500], ["B", -250]], step: 250, unit: "$" })).slice(0, 3), ["-$250", "$0", "$250"]);
});

test("the numbers of a name are stacked into one bar, and every stacked bar can be drawn as 100%", () => {
  const figure = { bar_graph: [["Grade 6", 12, 18], ["Grade 7", 20, 10]], step: 5, legend: ["Dog", "Cat"], stacked: true };
  const stacked = draw(figure);
  assert.deepEqual(texts(stacked).slice(0, 7), ["0", "5", "10", "15", "20", "25", "30"]);
  const [dog6, cat6, dog7, cat7] = bars(stacked);
  // 12 and 18 make a bar of 30, the second part standing on the first.
  assert.deepEqual([dog6[3], cat6[3], dog7[3], cat7[3]], [62.4, 93.6, 104, 52]);
  assert.ok(Math.abs(cat6[1] + cat6[3] - dog6[1]) < 0.01);
  assert.equal(dog6[0], cat6[0]);
  assert.deepEqual(all(stacked, "rect", "column").slice(0, 2).map((a) => a.class), ["column", "column second"]);
  // As a share, each bar is 100% tall and its parts are their shares: 40% and 60%, two thirds and a third.
  const share = draw({ ...figure, step: undefined, share: true });
  assert.deepEqual(texts(share).slice(0, 6), ["0%", "20%", "40%", "60%", "80%", "100%"]);
  const parts = bars(share);
  assert.deepEqual([parts[0][3], parts[1][3]], [52, 78]);
  assert.equal(Math.round(parts[2][3] + parts[3][3]), 130);
  // Up to four parts, each in its own tone, upright or on its side.
  const four = draw({ bar_graph: [["North", 3, 4, 2, 1], ["South", 2, 2, 5, 3]], legend: ["Q1", "Q2", "Q3", "Q4"], stacked: true, flat: true, step: 2 });
  assert.deepEqual(all(four, "rect", "column").slice(0, 4).map((a) => a.class), ["column", "column second", "column third", "column fourth"]);
  assert.match(Figures.CSS.join("\n"), /\.figure \.column\.fourth \{ fill:/);
  // Side by side, as before, a name has a bar for each number.
  const beside = bars(draw({ bar_graph: [["Mon", 20, 15], ["Tue", 35, 30]], step: 5, legend: ["Grade 3", "Grade 4"] }));
  assert.notEqual(beside[0][0], beside[1][0]);
  // A check reads the parts of a bar.
  assert.equal(value("figure.bar_graph[0][2] / (figure.bar_graph[0][1] + figure.bar_graph[0][2])", figure), "3/5");
});

test("a part of a circle graph stands for any number above 0, written with its unit", () => {
  const share = draw({ circle_graph: [["Rent", "62.5"], ["Food", 25], ["Other", "12.5"]], unit: "%" });
  assert.deepEqual(texts(share), ["Rent 62.5%", "Food 25%", "Other 12.5%"]);
  // Five eighths of the way round, then a quarter, then an eighth.
  assert.deepEqual(all(share, "path", "sector").map((a) => a.d),
    ["M0 0 L0 -70 A70 70 0 1 1 -49.5 49.5 Z", "M0 0 L-49.5 49.5 A70 70 0 0 1 -49.5 -49.5 Z", "M0 0 L-49.5 -49.5 A70 70 0 0 1 0 -70 Z"]);
  assert.deepEqual(texts(draw({ circle_graph: [["Rent", "950.50"], ["Food", "420.25"]], unit: "$" })), ["Rent $950.50", "Food $420.25"]);
  assert.deepEqual(texts(draw({ circle_graph: [["dogs", 6], ["cats", 4]] })), ["dogs 6", "cats 4"]);
});

/* ---------- histograms ---------- */

test("a histogram is drawn from its counts and the edges of its classes", () => {
  const figure = { histogram: [3, 7, 12, 9, 4], edges: [140, 145, 150, 155, 160, 165], step: 2, axes: ["Height (cm)", "Students"] };
  const html = draw(figure);
  assert.match(html, SVG);
  assert.deepEqual(texts(html), ["0", "2", "4", "6", "8", "10", "12", "140", "145", "150", "155", "160", "165", "Height (cm)", "Students"]);
  // The bars touch, each as wide as its class and as tall as its count.
  const drawn = bars(html);
  assert.deepEqual(drawn.map((bar) => bar[3]), [39, 91, 156, 117, 52]);
  drawn.slice(1).forEach((bar, n) => assert.ok(Math.abs(bar[0] - (drawn[n][0] + drawn[n][2])) < 0.05));
  assert.equal(named(html), "140 – 145: 3, 145 – 150: 7, 150 – 155: 12, 155 – 160: 9, 160 – 165: 4");
  // "" leaves a bar for the student to draw.
  const blank = draw({ ...figure, histogram: [3, 7, "", 9, 4], top: 12 });
  assert.equal(bars(blank).length, 4);
  assert.match(named(blank), /150 – 155: \?/);
  // Twenty classes: every edge has its tick, and every second one its number.
  const many = draw({ histogram: [1, 2, 4, 6, 9, 12, 15, 17, 18, 18, 17, 15, 12, 9, 6, 4, 2, 1, 1, 1], edges: Array.from({ length: 21 }, (_, n) => 5 * n), step: 2 });
  assert.equal(bars(many).length, 20);
  assert.equal(all(many, "line", "tick").length, 21);
  assert.deepEqual(texts(many).slice(10), ["0", "10", "20", "30", "40", "50", "60", "70", "80", "90", "100"]);
  // The bars can stand for shares of the whole, on a scale of decimals.
  const shares = draw({ histogram: ["0.15", "0.35", "0.3", "0.2"], edges: [0, 10, 20, 30, 40], step: "0.05" });
  assert.deepEqual(texts(shares).slice(0, 8), ["0", "0.05", "0.1", "0.15", "0.2", "0.25", "0.3", "0.35"]);
  assert.deepEqual(bars(shares).map((bar) => Math.round(bar[3] / bars(shares)[0][3] * 3)), [3, 7, 6, 4]);
  // A check reads the counts and the edges.
  assert.equal(value("sum(slice(figure.histogram, 2))", figure), "25");
  assert.equal(value("figure.edges[positionOfLargest(figure.histogram)]", figure), "150");
});

test("classes of unequal width are drawn by density, so the area of a bar is its count", () => {
  const html = draw({ histogram: [30, 40, 25], edges: [0, 10, 30, 35], density: true, axes: ["Minutes", "Frequency density"] });
  assert.deepEqual(texts(html).slice(0, 10), ["0", "1", "2", "3", "4", "5", "0", "10", "30", "35"]);
  const drawn = bars(html);
  // 30 over 10 wide is 3 tall, 40 over 20 wide is 2 tall, 25 over 5 wide is 5 tall.
  assert.deepEqual(drawn.map((bar) => bar[3] / 26), [3, 2, 5]);
  assert.deepEqual(drawn.map((bar) => Math.round(bar[2] / drawn[2][2])), [2, 4, 1]);
  const areas = drawn.map((bar) => bar[2] * bar[3]);
  assert.ok(Math.abs(areas[0] / areas[2] - 30 / 25) < 0.01 && Math.abs(areas[1] / areas[2] - 40 / 25) < 0.01);
});

/* ---------- stem-and-leaf plots ---------- */

test("a stem-and-leaf plot is built from the data, sorted, with a key that reads one value", () => {
  const html = draw({ stem_leaf: [58, 34, 41, 45, 52, 58, 63, 90], title: "Scores" });
  assert.match(html, SVG);
  // Each stem and then its leaves in order: 3 | 4, 4 | 1 5, 5 | 2 8 8, 6 | 3, 7 and 8 with none, 9 | 0.
  assert.deepEqual(texts(html), ["3", "4", "4", "1", "5", "5", "2", "8", "8", "6", "3", "7", "8", "9", "0", "Scores", "3 | 4 = 34"]);
  assert.equal(all(html, "line", "rule").length, 1);
  assert.equal(named(html), "Scores: 58, 34, 41, 45, 52, 58, 63, 90");
  // leaf says what the last digit counts.
  assert.deepEqual(texts(draw({ stem_leaf: ["3.4", "4.1", "4.5"], leaf: "0.1" })), ["3", "4", "4", "1", "5", "3 | 4 = 3.4"]);
  assert.deepEqual(texts(draw({ stem_leaf: [120, 130, 250], leaf: 10 })), ["1", "2", "3", "2", "5", "1 | 2 = 120"]);
  assert.deepEqual(texts(draw({ stem_leaf: [7, 12, 105] })).slice(-1), ["0 | 7 = 7"]);
  // Two lists stand back to back: the leaves of the second to the right of the stems, those of the first to the left.
  const two = draw({ stem_leaf: [[34, 41, 45], [38, 47, 47]], names: ["Class A", "Class B"] });
  assert.deepEqual(texts(two), ["3", "8", "4", "4", "7", "7", "1", "5", "Class A", "Class B", "3 | 8 = 38"]);
  assert.equal(all(two, "line", "rule").length, 2);
  const leaf = (text) => Number(/<text[^>]* x="([-\d.]+)"[^>]*>/.exec([...two.matchAll(/<text[^>]*>[^<]*<\/text>/g)].map((m) => m[0]).filter((tag) => tag.endsWith(">" + text + "</text>"))[0])[1]);
  assert.ok(leaf("8") > 0 && leaf("1") < 0 && leaf("5") < leaf("1"));
  // A check reads the data as it is given.
  assert.equal(value("Data(figure.stem_leaf).median()", { stem_leaf: [34, 41, 45, 52, 58] }), "45");
  assert.equal(run({ text: "What is the median score?", answer: "52", check: "Data(figure.stem_leaf).median()", figure: { stem_leaf: [34, 41, 45, 52, 58, 58, 63] } }), "ok");
});

/* ---------- box plots ---------- */

test("several box plots share one scale, each with its name, and outliers are dots beyond the whiskers", () => {
  const two = draw({ box_plot: [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]], names: ["Class A", "Class B"], scale: [0, 14], step: 2 });
  assert.deepEqual(texts(two), ["0", "2", "4", "6", "8", "10", "12", "14", "Class A", "Class B"]);
  // The first is at the top, 42 above the second, and both are over the one number line.
  assert.deepEqual(bars(two), [[92, -92, 115, 28], [115, -50, 138, 28]]);
  assert.equal(all(two, "line", "median").length, 2);
  assert.equal(named(two), "Class A 2, 4, 7, 9, 12; Class B 4, 5, 8, 11, 14");
  const marked = draw({ box_plot: [30, 38, 45, 52, 60], outliers: [10, 85], scale: [0, 90], step: 10 });
  assert.deepEqual(all(marked, "circle", "outlier").map((a) => [a.cx, a.cy]), [["46", "-36"], ["391", "-36"]]);
  // The whiskers end at 30 and 60, short of the dots.
  assert.deepEqual(all(marked, "line", "whisker").slice(0, 2).map((a) => [a.x1, a.x2]), [["138", "174.8"], ["239.2", "276"]]);
  // With several, each has its own list of outliers, and [] is none.
  const each = draw({ box_plot: [[30, 40, 45, 50, 60], [35, 45, 55, 60, 70]], names: ["A", "B"], outliers: [[10], []], scale: [0, 90], step: 10 });
  assert.deepEqual(all(each, "circle", "outlier").map((a) => a.cy), ["-78"]);
  // One box plot is drawn as it was.
  assert.deepEqual(bars(draw({ box_plot: [2, 5, 7, 9, 12], scale: [0, 14], step: 2 })), [[115, -50, 92, 28]]);
});

test("a set of data says where its whiskers end when its outliers are marked apart", () => {
  const data = [10, 30, 34, 38, 40, 42, 44, 46, 48, 50, 52, 56, 60, 85];
  assert.equal(value("Data(given.d).five()", null, { d: data }), "10, 38, 45, 52, 85");
  assert.equal(value("Data(given.d).outliers()", null, { d: data }), "10, 85");
  assert.equal(value("Data(given.d).whiskers()", null, { d: data }), "30, 60");
  // With no outliers the whiskers end at the least and the greatest.
  assert.equal(value("Data([2, 4, 5, 7, 8, 9, 12]).whiskers()"), "2, 12");
});

test("a box plot beside the list it draws is held to that list: its outliers, its whiskers, and each of several", () => {
  const data = [10, 30, 34, 38, 40, 42, 44, 46, 48, 50, 52, 56, 60, 85];
  const base = { text: "The scores of a class are {given.d}. Which scores are outliers?", answer: "10, 85", check: "Data(given.d).outliers()", given: { d: data } };
  // The median, 45, is not a value of the list, and the plot is still the plot of the list.
  assert.equal(run({ ...base, figure: { box_plot: [30, 38, 45, 52, 60], outliers: [10, 85], scale: [0, 90], step: 10 } }), "ok");
  assert.equal(run({ ...base, figure: { box_plot: [10, 38, 45, 52, 85], scale: [0, 90], step: 10 } }), "ok");
  assert.match(run({ ...base, figure: { box_plot: [30, 38, 45, 52, 60], outliers: [10], scale: [0, 90], step: 10 } }),
    /^look: The worksheet's picture draws a box plot of 30, 38, 45, 52, 60 with 10 marked as outliers, and the five numbers of given\.d are 30, 38, 45, 52, 60, with 10, 85 beyond them\. Draw the box plot the data gives: Data\(given\.d\)\.whiskers\(\), \.q1\(\), \.median\(\), \.q3\(\) and \.outliers\(\) in the check find them\.$/);
  assert.match(run({ ...base, figure: { box_plot: [30, 40, 45, 52, 60], outliers: [10, 85], scale: [0, 90], step: 10 } }), /^look: The worksheet's picture draws a box plot of 30, 40, 45, 52, 60 with 10, 85 marked/);
  const two = { text: "Class A scored {given.a} and class B scored {given.b}. Which class has the greater median? Answer A or B.", answer: "B",
    check: 'if Data(given.a).median() > Data(given.b).median() { "A" } else { "B" }', given: { a: [2, 4, 5, 7, 8, 9, 12], b: [4, 5, 6, 8, 10, 11, 14] } };
  assert.equal(run({ ...two, figure: { box_plot: [[2, 4, 7, 9, 12], [4, 5, 8, 11, 14]], names: ["Class A", "Class B"], scale: [0, 14], step: 2 } }), "ok");
  assert.equal(run({ ...two, figure: { box_plot: [[2, 4, 7, 9, 12], [4, 5, 9, 11, 14]], names: ["Class A", "Class B"], scale: [0, 14], step: 2 } }),
    "look: The worksheet's picture draws a box plot of 4, 5, 9, 11, 14, and the five numbers of given.b are 4, 5, 8, 11, 14. Draw the box plot the data gives: Data(given.b).five() in the check finds them.");
});

/* ---------- line plots ---------- */

test("a line plot holds a few hundred values, and two or three stand each over its own copy of the scale", () => {
  const many = [];
  [1, 4, 12, 22, 25, 20, 10, 4, 2].forEach((count, n) => { for (let k = 0; k < count; k++) { many.push(n); } });
  const tall = draw({ line_plot: many, scale: [0, 8] });
  // A hundred values: a dot for each, and no crosses, which would be too small to see.
  assert.equal(all(tall, "circle", "dot").length, 100);
  assert.equal(all(tall, "path", "ex").length, 0);
  const stack = all(tall, "circle", "dot").filter((a) => a.cx === "184").map((a) => Number(a.cy));
  assert.equal(stack.length, 25);
  assert.ok(Math.abs((stack[0] - stack[24]) - 24 * 8) < 0.5);
  // A few values are crosses, as before.
  assert.equal(all(draw({ line_plot: [1, 2, 2, 3], scale: [0, 6] }), "path", "ex").length, 4);
  // A scale of 50 steps has a tick for each and a number at every fourth.
  const wide = draw({ line_plot: [1, 2, 2], scale: [0, 50] });
  assert.deepEqual(texts(wide), ["0", "4", "8", "12", "16", "20", "24", "28", "32", "36", "40", "44", "48"]);
  assert.equal(all(wide, "line", "tick").length, 51);
  assert.equal(all(wide, "line", "major").length, 13);
  const two = draw({ line_plot: [[1, 2, 2, 3], [2, 3, 3, 4, 5]], names: ["Before", "After"], scale: [0, 6] });
  assert.deepEqual(texts(two), ["0", "1", "2", "3", "4", "5", "6", "Before", "0", "1", "2", "3", "4", "5", "6", "After"]);
  const moved = [...two.matchAll(/<g transform="translate\(0 ([-\d.]+)\)">/g)].map((m) => Number(m[1]));
  assert.equal(moved.length, 2);
  assert.ok(moved[1] > moved[0]);
  assert.equal(all(two, "path", "ex").length, 9);
  assert.equal(named(two), "Before 1, 2, 2, 3; After 2, 3, 3, 4, 5");
});

/* ---------- a chart of jobs ---------- */

test("a chart of jobs is set out from the jobs: each starts as soon as the jobs before it are done", () => {
  const jobs = ["A 3", "B 2 A", "C 4 A", "D 5 B C"];
  assert.deepEqual(K.gantt({ gantt: jobs }), { rows: [{ name: "A", start: 0, end: 3, critical: true }, { name: "B", start: 3, end: 5, critical: false },
    { name: "C", start: 3, end: 7, critical: true }, { name: "D", start: 7, end: 12, critical: true }], notes: [], end: 12, step: 1 });
  const html = draw({ gantt: jobs, critical: true, unit: "weeks" });
  assert.match(html, SVG);
  assert.deepEqual(texts(html), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "A", "B", "C", "D", "weeks"]);
  // A bar from each job's start to its end, 34 to a week, and the jobs with no time to spare in a darker tone.
  assert.deepEqual(all(html, "rect", "column").map((a) => [a.class, Number(a.x), Number(a.width)]), [["column second", 0, 102], ["column", 102, 68], ["column second", 102, 136], ["column second", 238, 170]]);
  assert.equal(named(html), "A 0 – 3, B 3 – 5, C 3 – 7, D 7 – 12");
  assert.equal(all(draw({ gantt: jobs }), "rect", "second").length, 0);
  // Jobs with their times given are drawn where they are given.
  const given = draw({ gantt: [["Dig", 0, 3], ["Pour", 3, "5.5"]] });
  assert.deepEqual(all(given, "rect", "column").map((a) => [Number(a.x), Number(a.width)]), [[0, 102], [102, 85]]);
  // A long project counts by a step that keeps the scale to about 16 lines.
  assert.equal(K.gantt({ gantt: ["A 30", "B 25 A", "C 40 A", "D 15 B C"] }).step, 10);
  assert.equal(K.gantt({ gantt: ["A 300", "B 250 A"] }).step, 50);
  assert.equal(K.gantt({ gantt: ["A 3", "B 2 A"], step: "0.5" }).step, 0.5);
  // The check reads the jobs the chart draws.
  assert.equal(value("Schedule(figure.gantt).length()", { gantt: jobs }), "12");
  assert.equal(value("Schedule(figure.gantt).critical()", { gantt: jobs }), "A, C, D");
  assert.equal(run({ text: "The chart shows the jobs of a project. What is the least time for all of them, in weeks?", answer: "12", check: "Schedule(figure.gantt).length()", figure: { gantt: jobs, unit: "weeks" } }), "ok");
});

test("jobs that cannot be set out, and a scale of too many lines, are notes and not a drawing gone wrong", () => {
  assert.deepEqual(K.plot.notes({ gantt: ["A 3", "B 2 Z"] }, "Problem p"), ["Problem p: the jobs of the chart cannot be set out. The job B waits on Z, which is not one of the jobs."]);
  assert.match(K.plot.notes({ gantt: ["A 3 B", "B 2 A"] }, "Problem p")[0], /These jobs wait on each other in a ring: A, B, A\.$/);
  assert.deepEqual(K.plot.notes({ gantt: ["A 30", "B 20 A"], step: 1 }, "Problem p"),
    ["Problem p: a scale of time from 0 to 50 in steps of 1 would have more than 24 lines. Use a larger step, such as step = 5, or leave step out."]);
  assert.deepEqual(K.plot.notes({ gantt: ["A 3", "B 2 A"] }, "Problem p"), []);
  // The drawing does not throw on any of them.
  for (const figure of [{ gantt: ["A 3", "B 2 Z"] }, { gantt: ["A 3 B", "B 2 A"] }, { gantt: ["A 30", "B 20 A"], step: 1 }, { gantt: [] }, { stem_leaf: [] }]) {
    assert.match(draw(figure), /^<svg class="figure figure-\w+"/);
  }
  assert.match(run({ text: "The chart shows the jobs of a project. What is the least time for all of them, in weeks?", answer: "12", check: "Schedule(figure.gantt).length()",
    figure: { gantt: ["A 3", "B 2 Z", "C 4 A", "D 5 B C"], unit: "weeks" } }), /The worksheet's picture: the jobs of the chart cannot be set out\. The job B waits on Z/);
});

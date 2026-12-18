// Diagrams of structure, each set out by the kit from what its check reads: a network of places and roads or of
// jobs, a Venn diagram with shaded parts, chips and algebra tiles, two columns of written things to match, a
// tree with its chances, a factor tree, a mapping diagram, a function machine, a logic circuit, a number pyramid
// and Pascal's triangle.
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
const count = (list, item) => list.filter((one) => one === item).length;
const SVG = /^<svg class="figure figure-\w+" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]*">[\s\S]*<\/svg>$/;
const notes = (figure) => K.plot.notes(figure, "The picture");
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

const TOWNS = ["AB 7", "AC 9", "AF 14", "BC 10", "BD 15", "CD 11", "CF 2", "DE 6", "EF 9"];
const DRAWS = [{ to: "R", p: "3/5", then: [{ to: "R", p: "2/4" }, { to: "B", p: "2/4" }] }, { to: "B", p: "2/5", then: [{ to: "R", p: "3/4" }, { to: "B", p: "1/4" }] }];

/* ---------- networks ---------- */

test("a network is drawn from its roads: a circle for each place, a line for each road and its length on it", () => {
  const html = draw({ network: TOWNS });
  assert.match(html, SVG);
  assert.equal(all(html, "circle", "bond").length, 6);
  assert.equal(all(html, "line", "road").length, 9);
  assert.equal(all(html, "line", "heavy").length, 0);
  assert.deepEqual(texts(html).filter((label) => /^\d+$/.test(label)).map(Number).sort((a, b) => a - b), [2, 6, 7, 9, 9, 10, 11, 14, 15]);
  assert.deepEqual(texts(html).filter((label) => /^[A-F]$/.test(label)).sort(), ["A", "B", "C", "D", "E", "F"]);
  // Every length stands on a white patch, so the road under it does not run through it.
  assert.equal(all(html, "rect", "patch").length, 9);
  assert.equal(all(draw({ network: TOWNS, weights: false }), "rect", "patch").length, 0);
});

test("a network's places stand where the pack says, and a long name is written beside a dot", () => {
  const html = draw({ network: ["Ana Ben 4", "Ben Cal 2.5", "Ana Cal 5"], places: { Ana: [0, 0], Ben: [4, 0], Cal: [2, 3] } });
  const dots = all(html, "circle", "dot").map((dot) => [Number(dot.cx), Number(dot.cy)]);
  assert.equal(dots.length, 3);
  assert.ok(dots[0][0] < dots[2][0] && dots[2][0] < dots[1][0], "Ana, Cal, Ben from left to right");
  assert.ok(dots[2][1] < dots[0][1] && dots[0][1] === dots[1][1], "Cal above Ana and Ben, which are level");
  for (const name of ["Ana", "Ben", "Cal", "2.5"]) { assert.ok(texts(html).includes(name), name); }
  // One-way roads end in an arrowhead each.
  assert.equal(all(draw({ network: ["AB", "BC", "CA"], arrows: true }), "polygon", "arrow").length, 3);
});

test("the key's network marks the shortest tree, the shortest way or the roads it names, found by the kit", () => {
  assert.equal(all(draw({ network: TOWNS, highlight: "tree" }), "line", "heavy").length, 5);
  assert.equal(all(draw({ network: TOWNS, shortest: ["A", "E"] }), "line", "heavy").length, 3);
  assert.equal(all(draw({ network: TOWNS, highlight: ["AB", "CF"] }), "line", "heavy").length, 2);
  assert.equal(value("Network(figure.network).tree().weight", { network: TOWNS }), "33");
  assert.equal(value('Network(figure.network).shortest("A", "E").length', { network: TOWNS }), "20");
  assert.deepEqual(notes({ network: TOWNS, highlight: "tree" }), []);
  assert.match(notes({ network: ["AB 4", "BC 2"], highlight: ["AC"] })[0], /highlight names a road from A to C, and the network has none/);
  assert.match(notes({ network: ["AB 2", "BC 2", "AC 2"], highlight: "tree" })[0], /More than one tree is the shortest here, so the picture cannot say which it is/);
  assert.match(notes({ network: ["AB 2", "CD 2"], shortest: ["A", "D"] })[0], /No way leads from A to D/);
});

test("a network the kit cannot draw as it is written is a note, with the reason", () => {
  assert.match(notes({ network: ["AB 2", "BC 2"], places: { A: [0, 0], B: [1, 1] } })[0], /It leaves out C\./);
  assert.match(notes({ network: ["AC 2", "AB 1"], places: { A: [0, 0], B: [1, 0], C: [2, 0] } })[0], /the road from A to C runs through B/);
  assert.match(notes({ network: ["AC 2", "AB 1"], places: { A: [0, 0], B: [0, 0], C: [2, 0] } })[0], /A and B stand at one spot/);
  assert.match(notes({ network: "ABCDEFGHIJKLM".split("").map((c, i, a) => c + a[(i + 1) % 13] + " 1") })[0], /at most 12 places, and this one has 13/);
  assert.match(notes({ network: ["AB 1", "BA 2"] })[0], /two roads join B and A, and the picture draws one road between two places/);
  assert.match(notes({ network: ["A"] })[0], /the roads of the network cannot be read/);
  // Such a picture is still a picture: the note is what stops the pack.
  assert.match(draw({ network: ["A"] }), SVG);
});

test("a project is a network of jobs: a box for each with its time, an arrow from each job it waits on", () => {
  const jobs = ["A 3", "B 2", "C 4 A", "D 1 A B", "E 5 C D", "F 2 D", "G 1 E F"];
  const html = draw({ network: jobs, as: "jobs" });
  assert.equal(all(html, "rect", "bond").length, 7);
  assert.equal(all(html, "polygon", "arrow").length, 8);
  assert.equal(all(html, "rect", "critical").length, 0);
  const key = draw({ network: jobs, as: "jobs", critical: true });
  assert.equal(all(key, "rect", "critical").length, 4);                 // A, C, E and G
  assert.equal(all(key, "polygon", "heavy-head").length, 3);
  assert.equal(value("Schedule(figure.network).length()", { network: jobs }), "13");
  // An arrow that would run through a box between its ends is bent round it.
  assert.match(draw({ network: ["A 3", "B 2 A", "C 4 B", "D 1 A C"], as: "jobs" }), /<path class="road" d="M [-\d. ]+ Q /);
  assert.match(notes({ network: ["A 3 B", "B 2 A"], as: "jobs" })[0], /These jobs wait on each other in a ring: A, B, A\./);
});

/* ---------- Venn diagrams ---------- */

test("a Venn diagram has a circle for each set in a box, and what each part holds written in it", () => {
  const two = draw({ venn: ["Soccer", "Basketball"], inside: { A: 15, AB: 7, B: 11, none: "?" } });
  assert.match(two, SVG);
  assert.equal(all(two, "circle", "ring-set").length, 2);
  assert.equal(all(two, "rect", "frame-box").length, 1);
  assert.deepEqual(texts(two), ["Soccer", "Basketball", "15", "11", "7", "?"]);
  const three = draw({ venn: ["Math", "Art", "Music"], inside: { A: 12, B: 9, C: 5, AB: 4, AC: 3, BC: 2, ABC: 1, none: 6 } });
  assert.equal(all(three, "circle", "ring-set").length, 3);
  assert.deepEqual(texts(three).slice(3).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 9, 12]);
  // The things of a part are listed in it, in lines that fit.
  const sorted = draw({ venn: ["multiples of 4", "multiples of 6"], inside: { A: [4, 8, 16, 20], AB: [12, 24], B: [6, 18] } });
  assert.deepEqual(texts(sorted).slice(2), ["4, 8, 16,", "20", "6, 18", "12, 24"]);
  // A check reads the numbers the picture shows.
  assert.equal(value("40 - figure.inside.A - figure.inside.AB - figure.inside.B", { venn: ["S", "B"], inside: { A: 15, AB: 7, B: 11 } }), "7");
});

test("the parts a statement about the sets names are shaded, each by its own outline", () => {
  const arcs = (path) => (path.d.match(/ A /g) || []).length;
  const shaded = (figure) => all(draw(figure), "path", "venn-on");
  assert.deepEqual(shaded({ venn: ["A", "B"], shade: "A and not B" }).map(arcs), [2]);
  assert.deepEqual(shaded({ venn: ["A", "B"], shade: "A and B" }).map(arcs), [2]);
  assert.equal(shaded({ venn: ["A", "B"], shade: "A or B" }).length, 3);
  assert.equal(shaded({ venn: ["A", "B"], shade: "A ∪ B" }).length, 3);
  assert.equal(shaded({ venn: ["A", "B"], shade: ["AB"] }).length, 1);
  // What is outside every set is the box with the sets cut out of it.
  const outside = shaded({ venn: ["A", "B"], shade: "not (A or B)" });
  assert.equal(outside.length, 1);
  assert.ok(/ H [-\d.]+ V [-\d.]+ H /.test(outside[0].d) && outside[0]["fill-rule"] === "evenodd");
  // Three sets: the middle is bounded by three arcs, and a part of one set only by three as well.
  assert.deepEqual(shaded({ venn: ["A", "B", "C"], shade: "A and B and C" }).map(arcs), [3]);
  assert.deepEqual(shaded({ venn: ["A", "B", "C"], shade: ["A"] }).map(arcs), [3]);
  assert.equal(shaded({ venn: ["A", "B", "C"], shade: "(A or B) and not C" }).length, 3);
  assert.equal(shaded({ venn: ["A", "B", "C"], shade: "not A" }).length, 4);
  // The lens of two sets ends at the two points where the circles cross, one above the other.
  const lens = shaded({ venn: ["A", "B"], shade: ["AB"] })[0].d.match(/-?[\d.]+ -?[\d.]+(?= A|$| Z)/g).map((pair) => pair.split(" ").map(Number));
  assert.ok(Math.abs(lens[0][0]) < 0.01 && Math.abs(lens[0][1]) > 60);
});

test("a Venn diagram that names a part or a set it does not have is a note", () => {
  assert.deepEqual(notes({ venn: ["A", "B"], inside: { A: 3, none: 2 }, shade: "A or B" }), []);
  assert.match(notes({ venn: ["A", "B"], shade: "A and C" })[0], /shade speaks of C, and the sets of this diagram are A and B/);
  assert.match(notes({ venn: ["A", "B"], inside: { ABC: 3 } })[0], /inside names ABC, which is not a part of the diagram/);
  assert.match(notes({ venn: ["A", "B"], shade: "A and" })[0], /"A and" cannot be read/);
  assert.match(notes({ venn: ["A", "B", "C"], shade: ["AD"] })[0], /shade names AD/);
});

/* ---------- chips and algebra tiles ---------- */

test("chips are drawn by sign, ten to a row, and zero pairs are ringed", () => {
  const html = draw({ chips: [4, 6] });
  assert.match(html, SVG);
  assert.equal(all(html, "circle", "chip").length, 10);
  assert.equal(all(html, "circle", "chip minus").length, 6);
  assert.deepEqual([count(texts(html), "+"), count(texts(html), "−")], [4, 6]);
  assert.equal(all(html, "rect", "ring").length, 0);
  assert.equal(all(draw({ chips: [4, 6], pairs: 4 }), "rect", "ring").length, 4);
  // Never more pairs than there are.
  assert.equal(all(draw({ chips: [2, 6], pairs: 5 }), "rect", "ring").length, 2);
  const many = all(draw({ chips: [14, 3] }), "circle", "chip").map((chip) => Number(chip.cy));
  assert.equal(new Set(many).size, 3, "two rows of positive chips and one of negative");
  assert.equal(value("figure.chips[0] - figure.chips[1]", { chips: [4, 6] }), "-2");
});

test("algebra tiles are drawn from the expression: its squares, its strips and its units, by sign", () => {
  const tiles = (figure, css) => all(draw(figure), "rect", "atile " + css).length;
  const one = { algebra_tiles: "x^2 - 3x + 4" };
  assert.match(draw(one), SVG);
  assert.deepEqual([tiles(one, "t-square"), tiles(one, "t-strip"), tiles(one, "t-one"), tiles(one, "t-minus")], [1, 0, 4, 3]);
  assert.deepEqual([count(texts(draw(one)), "x²"), count(texts(draw(one)), "−x"), count(texts(draw(one)), "1")], [1, 3, 4]);
  // The letter is the expression's own, and like terms are gathered first.
  assert.equal(count(texts(draw({ algebra_tiles: "2n + n - 1" })), "n"), 3);
  // Several expressions are a row each.
  const rows = all(draw({ algebra_tiles: ["2x + 1", "x - 2"] }), "rect", "atile").map((tile) => Number(tile.y));
  assert.equal(new Set(rows.filter((y) => y === 0 || y === 72)).size, 2);
  // The two sides of an equation on a mat.
  const mat = draw({ algebra_tiles: ["2x + 3", "7"], as: "equation" });
  assert.ok(texts(mat).includes("=") && all(mat, "rect", "bond").length === 1 && all(mat, "rect", "atile").length === 12);
});

test("two factors along the edges of a rectangle have the tiles of their product inside it", () => {
  const tiles = (figure, css) => all(draw(figure), "rect", "atile " + css).length;
  const product = { algebra_tiles: ["x + 2", "x + 3"], as: "product" };
  // Inside: 1 square, 5 strips and 6 units. Along the edges: 2 strips and 5 units.
  assert.deepEqual([tiles(product, "t-square"), tiles(product, "t-strip"), tiles(product, "t-one")], [1, 7, 11]);
  assert.equal(value("P(figure.algebra_tiles[0]) * P(figure.algebra_tiles[1])", product), "x^2 + 5x + 6");
  // A tile takes the sign of the two it stands between: (x − 3)(x − 2) has 5 strips below 0 and 6 units above.
  const signed = { algebra_tiles: ["x - 3", "x - 2"], as: "product" };
  assert.deepEqual([tiles(signed, "t-minus"), tiles(signed, "t-one"), tiles(signed, "t-square")], [10, 6, 1]);
  // Left empty, the rectangle is a box to fill in.
  const empty = draw({ ...product, inside: false });
  assert.equal(all(empty, "rect", "atile t-square").length, 0);
  assert.equal(all(empty, "rect", "blank").length, 1);
});

test("an expression no tiles show is a note", () => {
  assert.deepEqual(notes({ algebra_tiles: "x^2 - 3x + 4" }), []);
  for (const wrong of ["x^3 + 1", "x + y", "x/2 + 1"]) { assert.match(notes({ algebra_tiles: wrong })[0], /is not such an expression\./, wrong); }
  assert.match(notes({ algebra_tiles: "30x" })[0], /at most 4 squares, 10 of the letter and 20 units/);
  assert.match(notes({ algebra_tiles: ["x + 2"], as: "product" })[0], /a product of tiles takes its two sides/);
  assert.match(notes({ algebra_tiles: ["x^2 + 1", "x"], as: "product" })[0], /at most 4 of the letter and 9 units, with no square/);
  assert.match(draw({ algebra_tiles: "x^3 + 1" }), SVG);
});

/* ---------- two columns to match ---------- */

test("written things are matched in two columns, and the key draws the lines from the checked answer", () => {
  const figure = { match: [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]], as: "text" };
  const sheet = draw(figure);
  assert.match(sheet, SVG);
  assert.equal(all(sheet, "circle", "dot").length, 6);
  assert.equal(all(sheet, "line", "join").length, 0);
  assert.ok(["2(x + 3)", "x + x", "2x", "0.75", "2x + 6"].every((label) => texts(sheet).includes(label)));
  assert.equal(all(sheet, "line", "bar").length, 1, "3/4 is stacked");
  const key = all(draw(figure, "3, 1, 2"), "line", "join");
  assert.equal(key.length, 3);
  // The first on the left goes to the third on the right: the line runs down.
  assert.ok(Number(key[0].y2) > Number(key[0].y1) && Number(key[1].y2) < Number(key[1].y1));
  assert.ok(key.every((line) => Number(line.x1) === -48 && Number(line.x2) === 48));
  // Columns of different lengths, and math written in LaTeX drawn with its signs.
  const uneven = draw({ match: [["x^{2}", "\\sqrt{9}"], ["3", "x \\cdot x", "9"]], as: "text" });
  assert.equal(all(uneven, "circle", "dot").length, 5);
  assert.ok(texts(uneven).includes("x²") && texts(uneven).includes("√9"));
});

test("pairing joins each thing to the one equal to it, as a number or as an expression", () => {
  assert.equal(value("pairing(figure.match)", { match: [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]] }), "3, 1, 2");
  assert.equal(value('pairing([["3/4", "1/2", "2/5", "1 1/4"], [0.5, 1.25, 0.75, 0.4]])'), "3, 1, 4, 2");
  assert.equal(value('pairing([["4 + 3", "4 × 3", "50%"], ["12", "1/2", "7"]])'), "3, 1, 2");
  assert.equal(value('pairing([["x^2 - 1", "(x + 1)^2"], ["x^2 + 2x + 1", "(x - 1)(x + 1)"]])'), "2, 1");
  assert.match(value('pairing([["3/4", "1/2"], [0.5, 0.8]])'), /nothing in the second column is equal to thing 1 of the first, "3\/4"/);
  assert.match(value('pairing([["3/4", "1/2"], [0.5, "2/4", 0.75]])'), /more than one thing in the second column is equal to thing 2 of the first/);
  assert.match(value('pairing([["tall"], ["short"]])'), /pairing cannot read "short" as a number or an expression, so the check says which things match/);
  assert.match(value("pairing([1, 2])"), /^ERROR .*Expected a list, received rational/);
  assert.equal(run({ answer: "3, 1, 2", check: "pairing(figure.match)", figure: { match: [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]], as: "text" }, text: "Join each thing on the left to its equal." }), "ok");
  assert.match(run({ answer: "1, 3, 2", check: "pairing(figure.match)", figure: { match: [["2(x + 3)", "x + x", "3/4"], ["2x", "0.75", "2x + 6"]], as: "text" }, text: "Join each thing on the left to its equal." }), /The pack states 1, 3, 2 and check gives 3, 1, 2: the same answers in another order\. .*State them in that order\./);
});

/* ---------- trees ---------- */

test("a tree is drawn from its branches: a line to each outcome with its chance on it", () => {
  const html = draw({ tree: DRAWS });
  assert.match(html, SVG);
  assert.equal(all(html, "line", "road").length, 6);
  assert.equal(all(html, "rect", "patch").length, 6);
  assert.deepEqual(texts(html).filter((label) => /^[RB]$/.test(label)), ["R", "R", "B", "B", "R", "B"]);
  assert.equal(all(html, "line", "bar").length, 6, "each chance is a stacked fraction");
  // A tree to count the ways has no chances on it.
  const coins = draw({ tree: [{ to: "H", then: [{ to: "H" }, { to: "T" }] }, { to: "T", then: [{ to: "H" }, { to: "T" }] }] });
  assert.equal(all(coins, "rect", "patch").length, 0);
  assert.deepEqual(texts(coins), ["H", "H", "T", "T", "H", "T"]);
  // Words in each language of the sheet.
  assert.ok(texts(Figures.draw({ tree: [{ to: { en: "rain", es: "lluvia" } }, { to: { en: "sun", es: "sol" } }] }, null, ["es"]).html).includes("lluvia"));
});

test("the key's tree writes the chance of each whole way at its end, multiplied out by the kit", () => {
  const html = draw({ tree: DRAWS, ends: true });
  assert.equal(all(html, "line", "bar").length, 10);
  assert.equal(count(texts(html), "10"), 4);
  assert.equal(all(html, "line", "dashed").length, 4);
  // Chances in decimals stay decimals, and a way with a chance to find has none written.
  const rain = draw({ tree: [{ to: "rain", p: "0.3", then: [{ to: "late", p: "0.5" }, { to: "on time", p: "?" }] }, { to: "dry", p: "0.7" }], ends: true });
  assert.ok(texts(rain).includes("0.15") && texts(rain).includes("0.7") && texts(rain).includes("?"));
  assert.equal(all(rain, "line", "dashed").length, 2);
});

test("Tree gives the chance of a way through, of several ways, and how many ways there are", () => {
  assert.equal(value('Tree(figure.tree).chance("R", "R")', { tree: DRAWS }), "3/10");
  assert.equal(value('Tree(figure.tree).chance("R")', { tree: DRAWS }), "3/5");
  assert.equal(value("Tree(figure.tree).leaves", { tree: DRAWS }), "4");
  assert.equal(value('join(Tree(figure.tree).paths()[1].path, "")', { tree: DRAWS }), "RB");
  assert.match(value('Tree(figure.tree).chance("G")', { tree: DRAWS }), /^ERROR .*No such path through the tree/);
  assert.match(value('Tree(figure.tree).chance("H")', { tree: [{ to: "H" }, { to: "T" }] }), /^ERROR .*A branch on this path is missing its probability/);
  assert.match(value("Tree(5)"), /^ERROR .*Expected a list, received rational/);
});

test("branches whose chances do not add up to 1 are a note, and a chance to find is not", () => {
  assert.deepEqual(notes({ tree: DRAWS }), []);
  assert.deepEqual(notes({ tree: [{ to: "R", p: "3/5" }, { to: "B", p: "?" }] }), []);
  assert.match(notes({ tree: [{ to: "R", p: "3/5" }, { to: "B", p: "1/5" }] })[0], /the branches at the start have chances of 3\/5 and 1\/5, which add up to 4\/5 and not to 1/);
  assert.match(notes({ tree: [{ to: "R", p: "1/2", then: [{ to: "x", p: "0.5" }, { to: "y", p: "0.6" }] }, { to: "B", p: "1/2" }] })[0], /the branches after R have chances/);
  assert.match(notes({ tree: [{ to: "R", p: "3/5" }, { to: "B" }] })[0], /have a chance on some and none on others/);
  assert.match(notes({ tree: [{ p: "1/2" }, { to: "B", p: "1/2" }] })[0], /tree is the branches of a tree, each with where it leads/);
});

test("a factor tree splits its number down to primes, each in a circle, and can leave them to write in", () => {
  const html = draw({ factor_tree: 60 });
  assert.match(html, SVG);
  assert.deepEqual(texts(html).map(Number), [60, 2, 30, 2, 15, 3, 5]);
  assert.equal(all(html, "circle", "bond").length, 4);
  assert.equal(all(html, "line", "road").length, 6);
  assert.deepEqual(texts(draw({ factor_tree: 60, split: [6, 10] })).map(Number), [60, 6, 2, 3, 10, 2, 5]);
  const ends = draw({ factor_tree: 360, split: [36, 10], blank: "ends" });
  assert.equal(all(ends, "circle", "blank").length, 6);            // 2 · 2 · 2 · 3 · 3 · 5
  assert.ok(!texts(ends).includes("2") && texts(ends).includes("36"));
  const whole = draw({ factor_tree: 84, blank: "all" });
  assert.deepEqual(texts(whole), ["84"]);
  assert.equal(all(whole, "circle", "blank").length + all(whole, "rect", "blank").length, 6);
  assert.equal(value("primePowers(figure.factor_tree)", { factor_tree: 84 }), "2^{2} × 3 × 7");
  assert.equal(wasm.evalDsl("primePowers(figure.factor_tree)", { figure: { factor_tree: 84 } }).latex, "2^{2} \\times 3 \\times 7");
  assert.match(notes({ factor_tree: 13 })[0], /13 is prime, so a factor tree of it has nothing to split/);
  assert.match(notes({ factor_tree: 60, split: [7, 9] })[0], /two whole numbers above 1 whose product is 60/);
  assert.deepEqual(notes({ factor_tree: 60, split: [6, 10] }), []);
});

/* ---------- mappings and machines ---------- */

test("a mapping diagram writes each input and each output once and draws an arrow for each pair", () => {
  const html = draw({ mapping: [[1, 4], [2, 5], [1, 6]], names: ["Input", "Output"] });
  assert.match(html, SVG);
  assert.equal((html.match(/<ellipse class="bond"/g) || []).length, 2);
  assert.deepEqual(texts(html), ["1", "2", "Input", "4", "5", "6", "Output"]);
  assert.equal(all(html, "polygon", "arrow").length, 3);
  // The same pair twice is one arrow, and a number written two ways is one input.
  assert.equal(all(draw({ mapping: [[1, 4], [1, 4], ["1.0", 5]] }), "polygon", "arrow").length, 2);
  assert.equal(all(draw({ mapping: [[1, 4], [2, 5]], arrows: false }), "polygon", "arrow").length, 0);
  assert.match(notes({ mapping: [[1, 2, 3]] })[0], /mapping is its pairs, each an input and its output/);
});

test("Relation says whether pairs are a function, and lists their inputs and outputs", () => {
  const yes = (code, figure) => value("if " + code + ' { "yes" } else { "no" }', figure);
  assert.equal(yes("Relation(figure.mapping).function()", { mapping: [[1, 4], [2, 5], [1, 6]] }), "no");
  assert.equal(yes("Relation(figure.mapping).function()", { mapping: [[1, 4], [2, 5], [3, 4]] }), "yes");
  assert.equal(yes("Relation([[1, 4], [2, 5], [3, 4]]).oneToOne()"), "no");
  assert.equal(yes("Relation([[1, 4], [2, 5]]).oneToOne()"), "yes");
  assert.equal(yes('Relation([["1/2", 2], [0.5, 2]]).function()'), "yes");
  assert.equal(value("Relation([[1, 4], [2, 5], [1, 6]]).domain()"), "1, 2");
  assert.equal(value("Relation([[1, 4], [2, 5], [1, 6]]).range()"), "4, 5, 6");
  assert.equal(value("len(Relation([[1, 4], [2, 5], [1, 6]]).outputs(1))"), "2");
  assert.match(value("Relation([1, 2])"), /^ERROR .*Expected a list, received rational/);
});

test("a function machine is a box for each rule, with what goes in and what comes out", () => {
  const html = draw({ machine: ["× 3", "+ 2"], in: 4, out: "?" });
  assert.match(html, SVG);
  assert.equal(all(html, "rect", "bond").length, 2);
  assert.equal(all(html, "rect", "blank").length, 1);
  assert.equal(all(html, "polygon", "arrow").length, 3);
  assert.deepEqual(texts(html), ["4", "× 3", "+ 2"]);
  // On the key the answer is written where the box was, marked.
  assert.match(draw({ machine: ["× 3", "+ 2"], in: 4, out: "{}" }, "14"), /<text class="checked"[^>]*>14<\/text>/);
  // Several numbers through one machine, one under another, with a name over each side.
  const table = draw({ machine: ["?"], in: [1, 2, 3], out: [5, 10, "?"], names: ["in", "out"] });
  assert.deepEqual(texts(table), ["1", "2", "3", "in", "?", "5", "10", "out"]);
  assert.equal(all(table, "rect", "blank").length, 1);
});

test("Machine runs its rules forwards and backwards, and a machine that shows another result is a note", () => {
  assert.equal(value("Machine(figure.machine).out(figure.in)", { machine: ["× 3", "+ 2"], in: 4 }), "14");
  assert.equal(value("Machine(figure.machine).in(14)", { machine: ["× 3", "+ 2"] }), "4");
  assert.equal(value('Machine(figure.machine).out(P("x"))', { machine: ["× 3", "+ 2"] }), "3x + 2");
  assert.equal(value('Machine(["- 5", "÷ 2", "^ 2"]).out(13)'), "16");
  assert.equal(value('Machine("x 2", "+ 1/2").out("1/4")'), "1");
  assert.match(value('Machine(["^ 2"]).in(16)'), /^ERROR .*a rule that raises to a power cannot be run backwards to one number/);
  assert.match(value('Machine(["plus 2"]).out(1)'), /^ERROR .*The signs are \+ - × ÷ and \^, and "plus 2" is not one\./);
  assert.match(value('Machine(["÷ 0"]).out(1)'), /^ERROR .*A machine rule cannot divide by 0/);
  assert.deepEqual(notes({ machine: ["× 3", "+ 2"], in: 4, out: 14 }), []);
  assert.deepEqual(notes({ machine: ["?"], in: [1, 2], out: [5, 10] }), []);
  assert.match(notes({ machine: ["× 3", "+ 2"], in: 4, out: 15 })[0], /shows 4 going in and 15 coming out, and its rules turn 4 into 14/);
  assert.match(notes({ machine: ["× 5"], in: [1, 2, 3], out: [5, 11, "?"] })[0], /shows 2 going in and 11 coming out, and its rules turn 2 into 10/);
  assert.match(notes({ machine: ["times 3"], in: 4, out: 12 })[0], /a rule of the machine is a sign and a number/);
});

/* ---------- logic circuits ---------- */

test("a circuit is drawn from its statement: a gate for each sign, wired as the statement is put together", () => {
  const html = draw({ circuit: "(p and q) or not r" });
  assert.match(html, SVG);
  assert.equal(all(html, "path", "gate").length, 3);
  assert.equal(all(html, "circle", "gate").length, 1, "the round end of the NOT");
  assert.equal(all(html, "path", "wire").length, 5);                // two into AND, one into NOT, two into OR
  assert.deepEqual(texts(html), ["p", "q", "r"]);
  // The values on the inputs, a box for the output, and the gates named.
  const set = draw({ circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 }, out: "?", names: true });
  assert.deepEqual(texts(set), ["p = 1", "q = 0", "r = 0", "AND", "NOR"]);
  assert.equal(all(set, "rect", "blank").length, 1);
  assert.equal(all(set, "circle", "gate").length, 1, "the round end of the NOR");
  assert.match(draw({ circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 }, out: "{}" }, "1"), /<text class="checked"[^>]*>1<\/text>/);
  // XOR has a second curve behind it, and a letter used twice is an input twice.
  const twice = draw({ circuit: "(p xor q) nand (not p or r)" });
  assert.equal(all(twice, "path", "wire").length, 7 + 1);
  assert.deepEqual(texts(twice), ["p", "q", "p", "r"]);
  assert.equal(all(twice, "circle", "gate").length, 2);
});

test("a circuit with no gate for its statement, or with a value for an input it does not have, is a note", () => {
  assert.deepEqual(notes({ circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 } }), []);
  assert.match(notes({ circuit: "p -> q" })[0], /a circuit has no gate for if-then/);
  assert.match(notes({ circuit: "p and q", inputs: { r: 1 } })[0], /inputs gives a value for r, and the circuit has no input of that name. Its inputs are p and q\./);
  assert.match(notes({ circuit: "p" })[0], /a letter alone is a wire/);
  assert.match(notes({ circuit: "p and (q" })[0], /the statement of the circuit cannot be read/);
  assert.match(draw({ circuit: "p -> q" }), SVG);
});

test("Logic reads xor, nand and nor, the signs a circuit has gates for", () => {
  assert.equal(value('Logic("p xor q").table()'), "F, T, T, F");
  assert.equal(value('Logic("p nand q").table()'), "F, T, T, T");
  assert.equal(value('Logic("p nor q").table()'), "F, F, F, T");
  assert.equal(value('Logic("p ⊕ q").xor("r").table()'), "T, F, F, T, F, T, T, F");
  assert.equal(value("if Logic(figure.circuit).value(figure.inputs) { 1 } else { 0 }", { circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 } }), "1");
  assert.equal(value('if Logic("p nand q").equivalent("not (p and q)") && Logic("p nor q").equivalent("not p and not q") { "yes" } else { "no" }'), "yes");
  // As it is written, with brackets wherever two signs that bind alike meet.
  assert.equal(value('Logic("p xor (q or r)").tex()'), "p \\oplus (q \\lor r)");
  assert.equal(value('Logic("(p or q) xor r").tex()'), "(p \\lor q) \\oplus r");
  assert.equal(value('Logic("(p nand q) nand r").tex()'), "(p \\uparrow q) \\uparrow r");
  assert.equal(value('Logic("p xor q xor r").tex()'), "p \\oplus q \\oplus r");
  assert.equal(value('Logic("p and q or (not r -> p)").tex()'), "p \\land q \\lor (\\lnot r \\to p)");
  // What it writes reads back as the same statement, and nand does not regroup.
  for (const text of ["p xor (q or r)", "(p or q) xor r", "(p nand q) nand r", "p nand (q and r)", "not (p nor q) xor r"]) {
    assert.equal(value("if Logic(" + JSON.stringify(text) + ").matches(Logic(" + JSON.stringify(text) + ').tex()) { "same" } else { "other" }'), "same", text);
  }
  assert.equal(value('if Logic("p xor q").matches("q ⊕ p") && Logic("(p nand q) nand r").matches("r nand (q nand p)") { "same" } else { "other" }'), "same");
  assert.equal(value('if Logic("(p nand q) nand r").matches("p nand (q nand r)") { "same" } else { "other" }'), "other");
});

/* ---------- bricks ---------- */

test("a number pyramid is rows of bricks, and the key writes in every brick the given ones settle", () => {
  const sheet = draw({ number_pyramid: [["?"], ["", ""], [3, 5, 4]] });
  assert.match(sheet, SVG);
  assert.equal(all(sheet, "rect", "brick").length, 6);
  assert.deepEqual(texts(sheet), ["?", "3", "5", "4"]);
  const key = draw({ number_pyramid: [[""], ["", ""], [3, 5, 4]], solved: true });
  assert.deepEqual(texts(key), ["17", "8", "9", "3", "5", "4"]);
  assert.equal(all(key, "rect", "brick on").length, 3);
  // Each row is set half a brick in from the row under it.
  const xs = all(sheet, "rect", "brick").map((brick) => Number(brick.x)), wide = Number(all(sheet, "rect", "brick")[0].width);
  assert.equal(xs[1] - xs[3], wide / 2);
  // Bricks given anywhere, and fractions.
  assert.deepEqual(texts(draw({ number_pyramid: [[20], [8, ""], ["", 5, ""]], solved: true })), ["20", "8", "12", "3", "5", "7"]);
  assert.match(draw({ number_pyramid: [[""], ["1/2", "3/4"]], solved: true }), /<text class="digit"[^>]*>5<\/text>/);
});

test("bricks fills a pyramid in, and refuses bricks that leave more than one or that none has", () => {
  assert.equal(value("bricks(figure.number_pyramid)[0][0]", { number_pyramid: [[""], ["", ""], [3, 5, 4]] }), "17");
  assert.equal(value("bricks(figure.number_pyramid)[2][1]", { number_pyramid: [[20], [8, ""], [3, "", ""]] }), "5");
  assert.equal(value('bricks([[""], ["1/2", "3/4"]])[0][0]'), "5/4");
  assert.equal(value('bricks([["?"], ["", ""], ["", "", ""], [1, 2, 3, 4]])[0][0]'), "20");
  assert.match(value('bricks([[""], ["", ""], [3, "", 4]])[0][0]'), /these bricks do not settle the others: more than one pyramid has them/);
  assert.match(value("bricks([[20], [8, 9], [3, 5, 4]])[0][0]"), /no number pyramid has these bricks/);
  assert.match(value("bricks([[1], [2]])"), /bricks takes the rows of a number pyramid from the top down/);
  assert.deepEqual(notes({ number_pyramid: [[""], ["", ""], [3, 5, 4]], solved: true }), []);
  assert.deepEqual(notes({ number_pyramid: [[""], ["", ""], [3, "", 4]] }), [], "a pyramid to explore may leave more than one way");
  assert.match(notes({ number_pyramid: [[20], [8, 9], [3, 5, 4]] })[0], /a brick of row 1 is 20, and the two under it add up to 17/);
  assert.match(notes({ number_pyramid: [[""], ["", ""], [3, "", 4]], solved: true })[0], /solved = true writes in every brick, and these bricks do not settle the others/);
});

test("Pascal's triangle is drawn from its rows, with numbers left out or tinted by row and place", () => {
  const html = draw({ pascal: 6 });
  assert.match(html, SVG);
  assert.deepEqual(texts(html).map(Number), [1, 1, 1, 1, 2, 1, 1, 3, 3, 1, 1, 4, 6, 4, 1, 1, 5, 10, 10, 5, 1]);
  const sheet = draw({ pascal: 8, blank: [[4, 2], [6, 3]] });
  assert.equal(all(sheet, "rect", "blank").length, 2);
  assert.equal(texts(sheet).length, 36 - 2);
  assert.ok(!texts(sheet).includes("20") && count(texts(sheet), "6") === 2);
  assert.equal(all(draw({ pascal: 6, highlight: [[5, 2]] }), "rect", "brick on").length, 1);
  assert.ok(texts(draw({ pascal: 13 })).includes("924"));
  assert.equal(value("choose(figure.blank[0][0], figure.blank[0][1])", { pascal: 6, blank: [[5, 2]] }), "10");
});

/* ---------- the answer checker ---------- */

test("a problem with a diagram is confirmed when its check reads the diagram, and stopped when the diagram is wrong", () => {
  assert.equal(run({ answer: "33", check: "Network(figure.network).tree().weight", figure: { network: TOWNS }, text: "What is the least length of cable that joins the towns?" }), "ok");
  assert.equal(run({ answer: "3/10", check: 'Tree(figure.tree).chance("R", "R")', figure: { tree: DRAWS }, text: "What is the chance that both are red?" }), "ok");
  assert.equal(run({ answer: "17", check: "bricks(figure.number_pyramid)[0][0]", figure: { number_pyramid: [["?"], ["", ""], [3, 5, 4]] }, text: "What goes in the top brick?" }), "ok");
  assert.equal(run({ answer: "1", check: "if Logic(figure.circuit).value(figure.inputs) { 1 } else { 0 }", figure: { circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 } }, text: "What is the output of the circuit?" }), "ok");
  assert.equal(run({ answer: "4", check: "Machine(figure.machine).in(figure.out)", figure: { machine: ["× 3", "+ 2"], in: "?", out: 14 }, text: "What number went in?" }), "ok");
  // A machine that shows a result its rules do not give stops the pack, whatever the check says.
  assert.match(run({ answer: "15", check: "figure.out", figure: { machine: ["× 3", "+ 2"], in: 4, out: 15 }, text: "What comes out?" }), /its rules turn 4 into 14/);
  assert.match(run({ answer: "3/5", check: "figure.tree[0].p", figure: { tree: [{ to: "R", p: "3/5" }, { to: "B", p: "1/5" }] }, text: "What is the chance of red?" }), /add up to 4\/5 and not to 1/);
});

test("the key's diagram is read with the answer in it, so an answer the diagram does not bear out is stopped", () => {
  const top = { answer: "17", check: "bricks(figure.number_pyramid)[0][0]", figure: { number_pyramid: [["?"], ["", ""], [3, 5, 4]] }, text: "What goes in the top brick?" };
  // The brick that holds the answer is a brick of the pyramid, whether the page fills the others in or the pack does.
  for (const key of [[["{}"], ["", ""], [3, 5, 4]], [["{}"], [8, 9], [3, 5, 4]], [[17], [8, 9], [3, 5, 4]], [["{}"], [8, ""], [3, 5, 4]]]) {
    assert.equal(run({ ...top, key_figure: { number_pyramid: key } }), "ok", JSON.stringify(key));
  }
  assert.equal(run({ ...top, key_figure: { number_pyramid: [["{}"], ["", ""], [3, 5, 4]], solved: true } }), "ok");
  assert.match(run({ ...top, key_figure: { number_pyramid: [["{}"], [9, 8], [3, 5, 4]] } }), /key_figure: no number pyramid has these bricks: a brick of row 2 is 9, and the two under it add up to 8/);
  // An answer worked out wrong is caught by the pyramid it is written into.
  assert.match(run({ ...top, answer: "18", check: "let b = figure.number_pyramid[2]\nb[0] + 2 * b[1] + b[2] + 1", key_figure: { number_pyramid: [["{}"], ["", ""], [3, 5, 4]] } }),
    /key_figure: no number pyramid has these bricks/);
  // Bricks the worksheet's bricks do not settle are one way of many, and nothing checked the one the key picks.
  assert.match(run({ answer: "10", check: "figure.number_pyramid[0][0] - 2 * figure.number_pyramid[2][1]", figure: { number_pyramid: [[20], ["", ""], ["", 5, ""]] },
    key_figure: { number_pyramid: [[20], [9, 11], [4, 5, 6]] }, text: "The top brick is 20 and the middle brick of the bottom row is 5. What do the other two bricks of the bottom row add up to?" }),
    /^look: key_figure has 9 where the worksheet's picture leaves a place empty, and 11 where the worksheet's picture leaves a place empty/);
  // A machine, a branch and a circuit that hold the answer are held to their rules, their sum and their gates.
  const machine = { figure: { machine: ["× 3", "+ 2"], in: 4, out: "?" }, key_figure: { machine: ["× 3", "+ 2"], in: 4, out: "{}" }, text: "What comes out?" };
  assert.equal(run({ ...machine, answer: "14", check: "Machine(figure.machine).out(figure.in)" }), "ok");
  assert.match(run({ ...machine, answer: "15", check: "figure.in * 3 + 3" }), /key_figure: the machine shows 4 going in and 15 coming out, and its rules turn 4 into 14/);
  const branch = { figure: { tree: [{ to: "R", p: "3/5" }, { to: "B", p: "?" }] }, key_figure: { tree: [{ to: "R", p: "3/5" }, { to: "B", p: "{}" }] }, text: "What is the chance of blue?" };
  assert.equal(run({ ...branch, answer: "2/5", check: "1 - figure.tree[0].p" }), "ok");
  assert.match(run({ ...branch, answer: "1/5", check: "figure.tree[0].p - 2 / 5" }), /key_figure: the branches at the start have chances of 3\/5 and 1\/5, which add up to 4\/5 and not to 1/);
  const gates = { figure: { circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 }, out: "?" }, key_figure: { circuit: "(p and q) nor r", inputs: { p: 1, q: 0, r: 0 }, out: "{}" }, text: "What is the output of the circuit, 0 or 1?" };
  assert.equal(run({ ...gates, answer: "1", check: "if Logic(figure.circuit).value(figure.inputs) { 1 } else { 0 }" }), "ok");
  assert.match(run({ ...gates, answer: "0", check: "figure.inputs.q" }), /key_figure: the circuit shows an output of 0, and with these inputs its gates give 1/);
  // So is a circuit that shows its output on the worksheet. One with an input left open shows nothing to hold it to.
  assert.match(notes({ circuit: "p and q", inputs: { p: 1, q: 1 }, out: 0 })[0], /the circuit shows an output of 0, and with these inputs its gates give 1/);
  assert.deepEqual(notes({ circuit: "p and q", inputs: { p: 1 }, out: 0 }), []);
  assert.deepEqual(notes({ circuit: "p and q", inputs: { p: 1, q: 1 }, out: "X" }), []);
  // The key's pyramid, drawn: the answer in its brick, and the others worked out from it and the rest.
  assert.deepEqual(texts(draw({ number_pyramid: [["{}"], ["", ""], [3, "", 4]], solved: true }, "17")), ["17", "8", "9", "3", "5", "4"]);
  assert.deepEqual(texts(draw({ number_pyramid: [["{}"], ["", ""], [3, 5, 4]] }, "17")), ["17", "3", "5", "4"]);
});

// Boxes of any size, solids beyond the first five, solids one on another or side by side, water in them and cuts
// through them, solids of unit cubes, nets, tiles that make a shape, the cells about sites, and a region turned
// about a line. Each is drawn from its measures, and what a problem asks of one is a fact the kit works out.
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
const SVG = /^<svg class="figure figure-\w+" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]+">[\s\S]*<\/svg>$/;
// One line of the language, reading a picture's values: the value as the key prints it, or why it is refused.
const value = (code, figure) => { const out = wasm.evalDsl(code, figure ? { figure } : {}); return out.ok ? out.formatted : "ERROR " + out.error; };
function said(result) { return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok"; }
// A problem checked as a pack is: its answer by the math engine, and what its pictures draw beside it.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return said(K.withDrawn(results, K.drawnChecks(pack, results))[0]);
}
// The size of a drawing on the page, [wide, high], from its viewBox.
const sizeOf = (html) => /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(html).slice(1).map(Number);

/* ---------- boxes ---------- */

test("a box of whole unit cubes is the sheet's own picture, and any other box is drawn in proportion with its edges written", () => {
  assert.equal(Figures.plainBox({ box: [4, 3, 2] }), true);
  assert.equal(Figures.plainBox({ box: [4, 3, "?"], fill: "layer" }), true);
  for (const figure of [{ box: [4, 3, 21] }, { box: ["2 1/2", 3, 4] }, { box: ["?", 3, 2] }, { box: [4, 3, 2], unit: "cm" }, { box: [[4, 3, 5], [6, 3, 2]] }]) {
    assert.equal(Figures.plainBox(figure), false, JSON.stringify(figure));
    assert.match(draw(figure), SVG);
  }
  const html = draw({ box: ["2 1/2", 3, 4], unit: "ft" });
  assert.ok(texts(html).includes("3 ft") && texts(html).includes("4 ft"));
  // Three faces are seen, and the three edges behind them are dashed.
  assert.equal(all(html, "polygon", "skin").length, 3);
  assert.equal(all(html, "line", "hidden").length, 3);
  assert.equal(all(html, "line", "edge").length, 9);
  // A box twice as long is drawn twice as long: 25 by 10 by 15 is wider than it is high.
  const [wide, high] = sizeOf(draw({ box: [25, 10, 15] }));
  assert.ok(wide > high);
  assert.ok(texts(draw({ box: [25, "?", 15], unit: "cm" })).includes("?"));
  assert.ok(texts(draw({ box: ["l", "w", "h"] })).includes("w"));
});

test("a box shows the cubes it is packed with, its diagonals, the water in it, and boxes joined to it", () => {
  const packed = draw({ box: ["2 1/2", "1 1/2", 2], cube: "1/2", unit: "in" });
  // 5 by 3 by 4 half cubes: 4 + 3 lines up the front, 4 + 3 across it and the side, 2 + 4 over the top.
  assert.equal(all(packed, "line", "unit").length, 2 * (4 + 3 + 2));
  const diagonal = draw({ box: [4, 3, 12], diagonal: "?", floor_diagonal: "5" });
  assert.equal(all(diagonal, "line", "slant").length, 1);
  assert.ok(texts(diagonal).includes("?") && texts(diagonal).includes("5"));
  assert.equal(all(diagonal, "path", "corner").length, 1);
  const tank = draw({ box: [20, 15, 30], water: 20, unit: "cm" });
  assert.equal(all(tank, "polygon", "water").length, 3);
  assert.ok(texts(tank).filter((text) => text === "20 cm").length === 2);
  const joined = draw({ box: [[4, 3, 5], [6, 3, 2]], unit: "cm" });
  assert.equal(all(joined, "polygon", "skin").length, 6);
  // Boxes as wide as one another have their width written once.
  assert.equal(texts(joined).filter((text) => text === "3 cm").length, 1);
  const stacked = draw({ box: [[6, 4, 2], [3, 4, 3]], join: "top", unit: "m" });
  assert.equal(texts(stacked).filter((text) => text === "4 m").length, 1);
  // On a key, a label that holds the answer is marked.
  assert.match(draw({ box: [4, 3, 12], diagonal: "{}" }, "13"), /<text class="checked"[^>]*>13<\/text>/);
});

/* ---------- solids ---------- */

test("the first five solids are drawn as they always were, and each new solid from its own measures", () => {
  // Nothing added: no halo group, the old drawing.
  assert.doesNotMatch(draw({ solid: "cylinder", radius: 3, height: 8 }), /class="over"/);
  for (const figure of [{ solid: "hemisphere", radius: 3 }, { solid: "hemisphere", diameter: 10, flip: true }, { solid: "frustum", radius: 5, top: 3, height: 6, slant: "?" },
    { solid: "pyramid", sides: 3, base: 6, height: 7 }, { solid: "pyramid", sides: 6, base: 4, height: 9 }, { solid: "pyramid", base: [8, 6], height: 4, slant: [5, "5.66"] },
    { solid: "prism", triangle: [4, 5, 3], length: 10 }, { solid: "prism", trapezoid: [8, 4, 3], length: 10 }, { solid: "prism", sides: 6, base: 3, height: 8 },
    { solid: "cylinder", radius: 3, height: 8, oblique: true }, { solid: "cone", radius: "r", height: "h", slant: "l" }, { solid: "pyramid", base: 6, height: 7, oblique: true }]) {
    const html = draw(figure);
    assert.match(html, SVG, JSON.stringify(figure));
    assert.match(html, /class="over"/);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/, JSON.stringify(figure));
  }
  assert.deepEqual(texts(draw({ solid: "pyramid", base: [8, 6], height: 4, slant: [5, "5.66"], unit: "cm" })).sort(), ["4 cm", "5 cm", "5.66 cm", "6 cm", "8 cm"]);
  assert.equal(all(draw({ solid: "pyramid", base: [8, 6], height: 4, slant: [5, "5.66"] }), "line", "slant").length, 2);
  assert.deepEqual(texts(draw({ solid: "cone", radius: "r", height: "h", slant: "l" })).sort(), ["h", "l", "r"]);
  // A hexagonal pyramid seen from the front and the right: its faces that are turned to the reader, and no more.
  const faces = all(draw({ solid: "pyramid", sides: 6, base: 4, height: 9 }), "polygon", "skin").length;
  assert.ok(faces >= 2 && faces <= 4, String(faces));
  // A prism on a 3-4-5 triangle has its three sides and its length written.
  assert.deepEqual(texts(draw({ solid: "prism", triangle: [4, 5, 3], length: 10 })).sort(), ["10", "3", "4", "5"]);
});

test("solids one on another are at one scale, with what they share written once; solids side by side are at one scale too", () => {
  const cone = draw({ solid: "stack", stack: [{ solid: "cone", radius: 3, height: 8, flip: true }, { solid: "hemisphere", radius: 3 }], unit: "cm" });
  assert.deepEqual(texts(cone).sort(), ["3 cm", "8 cm"]);
  const silo = draw({ solid: "stack", stack: [{ solid: "cylinder", radius: 4, height: 6 }, { solid: "cone", radius: 4, height: 5 }], unit: "m" });
  assert.deepEqual(texts(silo).sort(), ["4 m", "5 m", "6 m"]);
  const house = draw({ solid: "stack", stack: [{ box: [6, 6, 6] }, { solid: "pyramid", base: 6, height: 4 }], unit: "ft" });
  assert.ok(texts(house).includes("4 ft") && texts(house).filter((text) => text === "6 ft").length === 3);
  // Two cylinders, one twice the other: the larger is drawn twice as wide and twice as high.
  const row = draw({ solid: "row", row: [{ solid: "cylinder", radius: 2, height: 4 }, { solid: "cylinder", radius: 4, height: 8 }], unit: "cm" });
  assert.equal([...row.matchAll(/<g transform="translate\(/g)].length, 2);
  const tops = all(row, "ellipse", "body").map((oval) => Number(oval.rx));
  assert.equal(tops.length, 2);
  assert.ok(Math.abs(tops[1] / tops[0] - 2) < 0.01, tops.join());
  assert.deepEqual(texts(row).sort(), ["2 cm", "4 cm", "4 cm", "8 cm"]);
  assert.match(draw({ solid: "row", row: [{ box: [2, 1, 3] }, { solid: "sphere", radius: 2 }, { solid: "prism", triangle: [3, 5, 4], length: 6 }] }), SVG);
});

test("a solid holds water to a depth, and a flat sheet cuts it and leaves a shape", () => {
  const glass = draw({ solid: "cylinder", radius: 5, height: 20, water: 12, unit: "cm" });
  assert.equal(all(glass, "path", "water").length, 1);
  assert.equal(all(glass, "ellipse", "level").length, 1);
  assert.ok(texts(glass).includes("12 cm"));
  const cone = draw({ solid: "cone", radius: 4, height: 10, flip: true, water: ["h", "r"], unit: "ft" });
  assert.ok(texts(cone).includes("h") && texts(cone).includes("r") && texts(cone).includes("10 ft"));
  // Water half way up a cone on its tip is half as wide as the cone's rim.
  const half = draw({ solid: "cone", radius: 4, height: 10, flip: true, water: 5 });
  assert.ok(Math.abs(Number(all(half, "ellipse", "level")[0].rx) / Number(all(half, "ellipse", "body")[0].rx) - 0.5) < 0.01);
  assert.equal(all(draw({ solid: "hemisphere", radius: 5, flip: true, water: 2 }), "path", "water").length, 1);
  for (const figure of [{ solid: "cone", radius: 4, height: 9, cut: "parallel" }, { solid: "cone", radius: 4, height: 9, cut: "perpendicular" }, { solid: "cylinder", radius: 3, height: 8, cut: "slanted" },
    { solid: "sphere", radius: 4, cut: "parallel" }, { solid: "hemisphere", radius: 4, cut: "perpendicular" }, { solid: "frustum", radius: 5, top: 3, height: 6, cut: "perpendicular" },
    { solid: "pyramid", base: 6, height: 7, cut: "parallel" }, { solid: "pyramid", base: 6, height: 7, cut: "perpendicular" }, { solid: "pyramid", sides: 6, base: 4, height: 9, cut: "parallel" },
    { solid: "prism", triangle: [6, 5, 5], length: 10, cut: "parallel" }, { solid: "prism", triangle: [6, 5, 5], length: 10, cut: "perpendicular" }, { solid: "prism", sides: 6, base: 3, height: 8, cut: "perpendicular" }]) {
    const html = draw(figure);
    assert.equal(all(html, "polygon", "plane").length, 1, JSON.stringify(figure));
    assert.equal(all(html, "polygon", "cut").length, 1, JSON.stringify(figure));
    assert.doesNotMatch(html, /NaN|undefined/, JSON.stringify(figure));
  }
  // The cut face has the corners its name says: a pyramid cut through its tip leaves a triangle, and a hexagonal one cut level a hexagon.
  const corners = (figure) => all(draw(figure), "polygon", "cut")[0].points.split(" ").length;
  assert.equal(corners({ solid: "pyramid", base: 6, height: 7, cut: "perpendicular" }), 3);
  assert.equal(corners({ solid: "pyramid", sides: 6, base: 4, height: 9, cut: "parallel" }), 6);
  assert.equal(corners({ solid: "prism", triangle: [6, 5, 5], length: 10, cut: "parallel" }), 3);
  assert.equal(corners({ solid: "prism", sides: 6, base: 3, height: 8, cut: "perpendicular" }), 4);
});

test("the shape a cut leaves is a fact the kit owns, read from the picture or named", () => {
  assert.equal(value('cut("cone", "parallel")'), "circle");
  assert.equal(value('cut("cone", "perpendicular")'), "triangle");
  assert.equal(value('cut("cylinder", "slanted")'), "ellipse");
  assert.equal(value('cut("cylinder", "perpendicular")'), "rectangle");
  assert.equal(value('cut("hemisphere", "perpendicular", "es")'), "semicírculo");
  assert.equal(value('cut("cube", "parallel")'), "square");
  assert.equal(value('cut("frustum", "perpendicular")'), "trapezoid");
  assert.equal(value("cut(figure)", { solid: "pyramid", sides: 6, base: 4, height: 9, cut: "parallel" }), "hexagon");
  assert.equal(value("cut(figure)", { solid: "pyramid", base: [8, 6], height: 4, cut: "parallel" }), "rectangle");
  assert.equal(value("cut(figure)", { solid: "pyramid", base: 6, height: 4, cut: "perpendicular" }), "triangle");
  assert.equal(value("cut(figure)", { solid: "prism", trapezoid: [8, 4, 3], length: 10, cut: "parallel" }), "trapezoid");
  assert.equal(value("cut(figure)", { solid: "prism", sides: 5, base: 3, height: 8, cut: "perpendicular" }), "rectangle");
  // A slanted cut of a hemisphere leaves a shape that depends on where it runs, and the kit does not guess.
  assert.match(value('cut("hemisphere", "slanted")'), /^ERROR .*cut\("hemisphere", "parallel"\), cut\("hemisphere", "perpendicular"\)\..*The shape a slanted cut leaves on this solid depends on where it runs/);
  assert.match(value('cut("blob", "parallel")'), /^ERROR .*cut does not know "blob"\. It knows cylinder, cone/);
  assert.match(value("cut(figure)", { solid: "cone", radius: 3, height: 4 }), /^ERROR .*cut\(figure\) names the shape the cut in the picture leaves, and this picture has no cut/);
  assert.match(value('cut("cone", "parallel", "fr")'), /^ERROR .*Use en or es/);
  const cone = { solid: "cone", radius: 4, height: 9, cut: "parallel" };
  assert.equal(run({ text: "A flat sheet cuts a cone level with its base. What shape does the cut leave?", answer: "circle", check: "cut(figure)", figure: cone }), "ok");
  assert.match(run({ text: "A flat sheet cuts a cone level with its base. What shape does the cut leave?", answer: "triangle", check: "cut(figure)", figure: cone }), /The pack states triangle but check gives circle/);
  // A check still reads a solid's measures, with the new ones among them.
  assert.equal(run({ text: "Water stands 12 cm deep in a cylinder of radius 5 cm. How much water is that, in terms of π?", show_as: "math", answer: "300\\pi",
    check: "PI * figure.radius * figure.radius * figure.water", figure: { solid: "cylinder", radius: 5, height: 20, water: 12, unit: "cm" } }), "ok");
});

/* ---------- solids of unit cubes ---------- */

test("a solid of unit cubes is drawn joined, each cube with the faces of it that are seen, and each view is its squares", () => {
  const html = draw({ cubes: [[2, 1, 1]] });
  assert.match(html, SVG);
  // Four cubes: three tops, three fronts and the top cube's front, and the sides at the right end and beside the step.
  assert.equal(all(html, "polygon", "iso-top").length, 3);
  assert.equal(all(html, "polygon", "iso-front").length, 4);
  assert.equal(all(html, "polygon", "iso-side").length, 2);
  // Steps: every column shows one top, whatever stands in front of it.
  assert.equal(all(draw({ cubes: [[3, 2, 1], [2, 1, 0], [1, 0, 0]] }), "polygon", "iso-top").length, 6);
  const squares = (figure) => all(draw(figure), "rect", "iso-front").length;
  assert.equal(squares({ cubes: [[3, 2, 1], [2, 1, 0], [1, 0, 0]], view: "front" }), 6);
  assert.equal(squares({ cubes: [[2, 1, 1], [1, 0, 0]], view: "front" }), 4);
  assert.equal(squares({ cubes: [[2, 1, 1], [1, 0, 0]], view: "side" }), 3);
  assert.equal(squares({ cubes: [[2, 1, 1], [1, 0, 0]], view: "top" }), 4);
  // The side view is from the right: the front row, one cube high, is on its left.
  const side = all(draw({ cubes: [[2, 1, 1], [1, 0, 0]], view: "side" }), "rect", "iso-front").map((square) => [Number(square.x), Number(square.y)]);
  assert.equal(side.filter((square) => square[0] === 0).length, 1);
  assert.match(draw({ cubes: [] }), SVG);
  assert.match(draw({ cubes: [["x"], null] }), SVG);
});

test("a check counts a solid of unit cubes, its surface and each of its views", () => {
  const layout = "[[2, 1, 1], [1, 0, 0]]";
  assert.equal(value("building(" + layout + ").cubes"), "5");
  assert.equal(value("building(" + layout + ").front"), "2, 1, 1");
  assert.equal(value("building(" + layout + ").side"), "1, 2");
  assert.equal(value("building(" + layout + ").seen.front"), "4");
  assert.equal(value("building(" + layout + ").seen.side"), "3");
  assert.equal(value("building(" + layout + ").seen.top"), "4");
  // One cube has six faces, two cubes in a row ten, and a tower of three fourteen.
  assert.equal(value("building([[1]]).surface"), "6");
  assert.equal(value("building([[1, 1]]).surface"), "10");
  assert.equal(value("building([[3]]).surface"), "14");
  assert.equal(value("building([[2, 1, 1]]).surface"), "18");
  assert.match(value("building([[2, 1], [1]])"), /^ERROR .*building takes the layout of a solid of unit cubes/);
  assert.match(value("building(4)"), /^ERROR .*building takes the layout/);
  const figure = { cubes: [[2, 1, 1]] };
  assert.equal(run({ text: "How many cubes make this solid?", answer: "4", check: "building(figure.cubes).cubes", figure }), "ok");
  assert.match(run({ text: "How many cubes make this solid?", answer: "5", check: "building(figure.cubes).cubes", figure }), /The pack states 5 but check gives 4/);
});

/* ---------- nets ---------- */

test("a net is laid out from the solid's own measures, with a dashed line at each fold", () => {
  const box = draw({ net: "box", edges: [2, 3, 4], unit: "cm" });
  assert.equal(all(box, "rect", "net-face").length, 6);
  assert.equal(all(box, "line", "fold").length, 5);
  assert.deepEqual(texts(box).sort(), ["2 cm", "3 cm", "4 cm"]);
  // The faces are the box's: two of each size, 2 by 4, 3 by 4 and 2 by 3, at one scale.
  const sizes = all(box, "rect", "net-face").map((face) => [Number(face.width), Number(face.height)]), unit = sizes[0][0] / 2;
  assert.deepEqual(sizes.map((size) => size.map((side) => Math.round(side / unit)).join("x")).sort(), ["2x3", "2x3", "2x4", "2x4", "3x4", "3x4"]);
  assert.deepEqual(texts(draw({ net: "cube", edge: 3 })), ["3"]);
  assert.deepEqual(texts(draw({ net: "box", edges: [2, 3, 4], labels: false })), []);
  // A cylinder's side opens to a rectangle as long as its rim: 2πr.
  const can = draw({ net: "cylinder", radius: 3, height: 8, around: "?" });
  const side = all(can, "rect", "net-face")[0], rims = all(can, "circle", "net-face");
  assert.equal(rims.length, 2);
  assert.ok(Math.abs(Number(side.width) / Number(rims[0].r) - 2 * Math.PI) < 0.01);
  assert.ok(Math.abs(Number(side.height) / Number(rims[0].r) - 8 / 3) < 0.01);
  assert.deepEqual(texts(can).sort(), ["3", "8", "?"]);
  assert.match(draw({ net: "cone", radius: 3, slant: 5 }), /<path class="net-face" d="M0 0 L/);
  const pyramid = draw({ net: "pyramid", base: 6, slant: 5, unit: "cm" });
  assert.equal(all(pyramid, "polygon", "net-face").length, 5);
  assert.equal(all(pyramid, "line", "fold").length, 4);
  assert.deepEqual(texts(pyramid).sort(), ["5 cm", "6 cm"]);
  assert.equal(all(draw({ net: "pyramid", sides: 3, base: 4, slant: 4 }), "polygon", "net-face").length, 4);
  assert.deepEqual(texts(draw({ net: "pyramid", base: [8, 6], slant: [5, "5.66"] })).sort(), ["5", "5.66", "6", "8"]);
  const prism = draw({ net: "prism", triangle: [3, 5, 4], length: 7 });
  assert.equal(all(prism, "rect", "net-face").length, 3);
  assert.equal(all(prism, "polygon", "net-face").length, 2);
  assert.deepEqual(texts(prism).sort(), ["3", "4", "5", "7"]);
  const squares = draw({ net: [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]] });
  assert.equal(all(squares, "rect", "net-face").length, 6);
  assert.equal(all(squares, "line", "fold").length, 5);
});

test("the kit says whether squares fold into a cube", () => {
  const folds = (layout) => value("if folds(" + JSON.stringify(layout) + ') { "yes" } else { "no" }');
  // Three of the eleven nets of a cube.
  assert.equal(folds([[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]]), "yes");
  assert.equal(folds([[1, 1, 1, 0, 0], [0, 0, 1, 1, 1]]), "yes");
  assert.equal(folds([[1, 0, 0, 0], [1, 1, 1, 1], [1, 0, 0, 0]]), "yes");
  // Six in a row, a block of four among the six, five squares, and six that do not touch along a side.
  assert.equal(folds([[1, 1, 1, 1, 1, 1]]), "no");
  assert.equal(folds([[1, 1, 0], [1, 1, 1], [0, 0, 1]]), "no");
  assert.equal(folds([[0, 1, 0], [1, 1, 1], [0, 1, 0]]), "no");
  assert.equal(folds([[1, 1, 1, 0], [0, 0, 0, 0], [0, 1, 1, 1]]), "no");
  assert.match(value("folds([[1, 2]])"), /^ERROR .*folds takes a net of squares/);
  const figure = { net: [[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]] };
  assert.equal(run({ text: "Do these squares fold into a cube? Answer yes or no.", answer: "yes", check: 'if folds(figure.net) { "yes" } else { "no" }', figure }), "ok");
  // The surface area a net shows is worked out from the solid's own measures.
  assert.equal(run({ text: "The net folds into a box. What is its surface area?", answer: "52", check: "let (l, w, h) = figure.edges\n2 * (l * w + l * h + w * h)",
    figure: { net: "box", edges: [2, 3, 4] } }), "ok");
});

/* ---------- tiles ---------- */

const outline = (tiles, more) => { const made = K.tiles({ tiles, ...more }); return (made.outline ? made.outline.length + " corners" : "no outline") + (made.notes.length ? ": " + made.notes.join(" ") : ""); };
const C = ["√2", "√2"];
const TANGRAM = [{ tile: "large triangle", at: C, turn: 135 }, { tile: "large triangle", at: C, turn: 45 }, { tile: "medium triangle", at: ["2√2", 0], turn: 90 },
  { tile: "small triangle", at: C, turn: 225 }, { tile: "square", at: C, turn: -45 }, { tile: "small triangle", at: ["3√2/2", "3√2/2"], turn: -45 },
  { tile: "parallelogram", flip: true, at: ["3√2/2", "√2/2"], turn: 45 }];

test("tiles are set side by side by the kit, which finds the outline of the shape they make", () => {
  assert.equal(outline([{ tile: "small triangle" }, { tile: "small triangle", join: [1, 2, 2] }]), "4 corners");
  assert.equal(outline([{ tile: "trapezoid" }, { tile: "trapezoid", join: [1, 1] }]), "6 corners");
  assert.equal(outline([{ tile: "trapezoid" }, { tile: "rhombus", join: [1, 1] }, { tile: "triangle", join: [2, 2] }]), "6 corners");
  // Six triangles round a point make a hexagon: each is set against the last side of the one before.
  const six = [{ tile: "triangle" }].concat([1, 2, 3, 4, 5].map((before) => ({ tile: "triangle", join: [before, 3, 1] })));
  assert.equal(outline(six), "6 corners");
  // The seven pieces of a tangram make its square, 2√2 on a side.
  const square = K.tiles({ tiles: TANGRAM });
  assert.deepEqual(square.notes, []);
  assert.equal(square.outline.length, 4);
  const xs = square.outline.map((corner) => corner[0]), ys = square.outline.map((corner) => corner[1]);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 2 * Math.SQRT2) < 1e-6 && Math.abs(Math.max(...ys) - Math.min(...ys) - 2 * Math.SQRT2) < 1e-6);
  // A tile slid along the side it is set against, and a rectangle and a right triangle of a size.
  assert.equal(outline([{ tile: "trapezoid" }, { tile: "triangle", join: [1, 1] }, { tile: "triangle", join: [1, 1], slide: 1 }]), "7 corners");
  assert.equal(outline([{ tile: "rectangle", size: [2, 1] }, { tile: "right triangle", size: [2, 1], join: [1, 3, 1] }]), "4 corners");
});

test("tiles that overlap, leave a gap or lie apart are refused, unless they are said to lie apart", () => {
  const apart = [{ tile: "small triangle" }, { tile: "small triangle", at: [3, 0] }];
  assert.match(outline(apart), /^no outline: the tiles of the picture do not make one shape: they leave a gap, or some lie apart or meet only at a corner\. Tiles that are meant to lie apart say so with loose = true\.$/);
  assert.equal(outline(apart, { loose: true }), "no outline");
  assert.match(outline([{ tile: "hexagon" }, { tile: "triangle" }]), /^no outline: tiles 1 and 2 of the picture lie one on the other\. Tiles lie side by side\.$/);
  assert.match(outline([{ tile: "hexagon" }, { tile: "triangle" }], { loose: true }), /tiles 1 and 2 of the picture lie one on the other/);
  // Two squares that meet only at a corner, and a ring of tiles with a hole in it.
  assert.match(outline([{ tile: "square" }, { tile: "square", at: [1, 1] }]), /do not make one shape/);
  assert.match(outline([{ tile: "rectangle", size: [3, 1] }, { tile: "rectangle", size: [1, 1], at: [0, 1] }, { tile: "rectangle", size: [1, 1], at: [2, 1] }, { tile: "rectangle", size: [3, 1], at: [0, 2] }]), /do not make one shape/);
  assert.match(outline([{ tile: "blob" }]), /^no outline: tile 1 of the picture: no tile is named "blob"\. The tiles are: triangle, square, rhombus/);
  assert.match(outline([{ tile: "hexagon" }, { tile: "triangle", join: [3, 1] }]), /It names tile 3, which is not set before this one/);
  assert.match(outline([{ tile: "hexagon" }, { tile: "triangle", join: [1, 7] }]), /tile 1 has sides 1 to 6, counted anticlockwise from its first corner, and no side 7/);
  assert.match(outline([{ tile: "rectangle" }]), /a rectangle takes its size, \[across, up\], as size = \[2, 1\]/);
  const figure = { tiles: [{ tile: "small triangle" }, { tile: "small triangle", join: [1, 2, 2] }], show: "outline" };
  assert.equal(run({ text: "How many of the small triangles make this square?", answer: "2", check: "len(figure.tiles)", figure }), "ok");
  assert.match(run({ text: "How many of the small triangles make this square?", answer: "2", check: "len(figure.tiles)", figure: { tiles: apart, show: "outline" } }),
    /The worksheet's picture: the tiles of the picture do not make one shape/);
});

test("tiles are drawn in their colours, with no colour, or as the outline of the shape they make", () => {
  const pair = [{ tile: "small triangle" }, { tile: "small triangle", join: [1, 2, 2] }];
  const coloured = draw({ tiles: pair });
  assert.equal(all(coloured, "polygon", "tile c-pink").length, 2);
  assert.equal(all(draw({ tiles: pair, show: "lines" }), "polygon", "tile bare").length, 2);
  const puzzle = draw({ tiles: pair, show: "outline" });
  assert.equal(all(puzzle, "polygon", "tile bare").length, 1);
  assert.equal(all(puzzle, "polygon", "tile bare")[0].points.split(" ").length, 4);
  assert.match(puzzle, /aria-label="a shape to make from tiles"/);
  assert.equal(all(draw({ tiles: [{ tile: "hexagon", colour: "red" }] }), "polygon", "tile c-red").length, 1);
  assert.equal(all(draw({ tiles: TANGRAM }), "polygon", "tile").length, 7);
  assert.match(draw({ tiles: [] }), SVG);
  assert.match(draw({ tiles: [{ tile: "blob" }, null, 7] }), SVG);
});

/* ---------- the cells about sites ---------- */

test("the plane draws the cell about each of its points, and a check finds the nearest site and the corners of the cells", () => {
  const wells = { plane: [[0, 10], [0, 10]], points: [[2, 2, "A"], [8, 2, "B"], [5, 8, "C"]], cells: true };
  const html = draw(wells);
  const cells = all(html, "polygon", "cell");
  assert.equal(cells.length, 3);
  // The three cells meet at one corner, as far from each well as from the others: (5, 4.25).
  const corners = cells.map((cell) => cell.points.split(" "));
  const shared = corners[0].filter((corner) => corners[1].includes(corner) && corners[2].includes(corner));
  assert.equal(shared.length, 1);
  assert.equal(all(draw({ ...wells, cells: undefined }), "polygon", "cell").length, 0);
  assert.equal(value("nearest(figure.points, [7, 4])[2]", wells), "B");
  assert.equal(value("nearest(figure.points, [5, 7])[2]", wells), "C");
  assert.match(value("nearest(figure.points, [5, 3])", wells), /^ERROR .*nearest: two sites are equally near \(5, 3\), which is on the edge between their cells/);
  assert.equal(value("voronoi(figure.points).vertices[0]", wells), "5, 17/4");
  assert.equal(value("len(voronoi([[0, 0], [4, 0], [0, 4], [4, 4]]).vertices)"), "1");
  assert.equal(value("len(voronoi([[0, 0], [1, 0], [2, 0]]).vertices)"), "0");
  assert.match(value("voronoi([[0, 0]])"), /^ERROR .*voronoi takes two to twelve sites/);
  assert.equal(run({ text: "Wells stand at A(2, 2), B(8, 2) and C(5, 8). Which well is nearest the house at (7, 4)?", answer: "B", check: "nearest(figure.points, [7, 4])[2]", figure: wells }), "ok");
});

/* ---------- a region turned about a line, and a solid of slices ---------- */

test("what is shaded on a plane is turned about a line: its mirror image, the rims, a slice and a shell", () => {
  const region = { plane: [[0, 5], [-3, 3]], curves: [{ fn: "sqrt(x)" }], shade: [{ between: ["sqrt(x)", 0], from: 0, to: 4 }] };
  assert.equal(all(draw(region), "path", "turned").length, 0);
  const disc = draw({ ...region, revolve: "x-axis", slice: 3 });
  assert.equal(all(disc, "path", "region turned").length, 1);
  assert.equal(all(disc, "line", "turn-axis").length, 1);
  // A rim at the wide end, none at the tip, and one at the slice, which is as high as √3 there.
  const rims = all(disc, "ellipse", "rim").map((rim) => Number(rim.ry));
  assert.equal(rims.length, 2);
  assert.ok(Math.abs(Math.min(...rims) / Math.max(...rims) - Math.sqrt(3) / 2) < 0.02, rims.join());
  assert.equal(all(disc, "rect", "slab").length, 2);
  // Between two graphs clear of the line, a slice sweeps out a washer: its rim and the rim of its hole. Where the
  // two graphs meet, at x = 2, the solid ends in one rim.
  const washer = draw({ plane: [[0, 3], [-5, 5]], shade: [{ between: ["2x", "x^2"] }], revolve: "x-axis", slice: 1 });
  assert.equal(all(washer, "ellipse", "rim").length, 3);
  const shell = draw({ plane: [[-3, 3], [0, 5]], shade: [{ between: [4, "x^2"], from: 0, to: 2 }], revolve: "y-axis", shell: 1 });
  assert.equal(all(shell, "rect", "slab").length, 2);
  assert.ok(all(shell, "ellipse", "rim").length >= 2);
  const lifted = draw({ ...region, plane: [[0, 5], [-4, 3]], revolve: "y = -1" });
  const axis = all(lifted, "line", "turn-axis")[0];
  assert.equal(axis.y1, axis.y2);
  assert.equal(all(lifted, "ellipse", "rim").length, 3);
  // A line the plane cannot read, or nothing shaded: the plane is drawn as it is.
  assert.equal(all(draw({ ...region, revolve: "sideways" }), "path", "turned").length, 0);
  assert.equal(all(draw({ plane: [[0, 5], [-3, 3]], revolve: "x-axis" }), "path", "turned").length, 0);
});

test("a slice or a strip that stands clear of what is shaded is a note, and one that stands in it is not", () => {
  const notes = (more) => K.plot.notes({ plane: [[0, 5], [-3, 3]], shade: [{ between: ["sqrt(x)", 0], from: 0, to: 4 }], revolve: "x-axis", ...more }, "The worksheet's picture");
  assert.deepEqual(notes({ slice: 3 }), []);
  assert.deepEqual(notes({ shell: 1 }), []);
  assert.deepEqual(notes({}), []);
  assert.deepEqual(notes({ slice: 9 }), ["The worksheet's picture has slice = 9, and nothing that is shaded lies there. A slice stands across the line the region turns about, at a place along it where the region is."]);
  assert.deepEqual(notes({ slice: "9/2" }), ["The worksheet's picture has slice = 9/2, and nothing that is shaded lies there. A slice stands across the line the region turns about, at a place along it where the region is."]);
  assert.deepEqual(notes({ shell: "5/2" }), ["The worksheet's picture has shell = 5/2, and nothing that is shaded lies there. A strip lies along the line the region turns about, as far from it as some of the region is."]);
  // About an upright line a slice is a height and a strip a place across.
  const upright = (more) => K.plot.notes({ plane: [[-3, 3], [0, 5]], shade: [{ between: [4, "x^2"], from: 0, to: 2 }], revolve: "y-axis", ...more }, "The key's picture");
  assert.deepEqual(upright({ shell: 1, slice: 2 }), []);
  assert.match(upright({ shell: "5/2" })[0], /^The key's picture has shell = 5\/2, and nothing that is shaded lies there\. A strip lies along/);
  assert.match(upright({ slice: "9/2" })[0], /^The key's picture has slice = 9\/2, and nothing that is shaded lies there\. A slice stands across/);
  // With no ends given the region is the one the two graphs close in, from 0 to 2 here, and a region can be where inequalities hold.
  const closed = (more) => K.plot.notes({ plane: [[0, 3], [-5, 5]], shade: [{ between: ["2x", "x^2"] }], revolve: "x-axis", ...more }, "The picture");
  assert.deepEqual(closed({ slice: 1 }), []);
  assert.equal(closed({ slice: "5/2" }).length, 1);
  const where = (more) => K.plot.notes({ plane: [[0, 6], [-4, 4]], shade: [{ where: ["y >= 0", "y <= 2", "1 <= x <= 3"] }], revolve: "x-axis", ...more }, "The picture");
  assert.deepEqual(where({ slice: 2, shell: 1 }), []);
  assert.equal(where({ slice: 5 }).length, 1);
  assert.equal(where({ shell: 3 }).length, 1);
  assert.deepEqual(K.plot.closed((x) => 2 * x, (x) => x * x, 0, 3).map((x) => Math.round(x * 1e6) / 1e6), [0, 2]);
  assert.equal(K.plot.closed((x) => x + 1, (x) => x, 0, 3), null);
  const turned = { plane: [[0, 5], [-3, 3]], curves: [{ fn: "sqrt(x)" }], shade: [{ between: ["sqrt(x)", 0], from: 0, to: 4 }], revolve: "x-axis", slice: 9 };
  assert.match(run({ text: "The region under \\(y = \\sqrt{x}\\) from 0 to 4 is turned about the x axis. What is the volume of the solid, in terms of π?", show_as: "math", answer: "8\\pi",
    check: 'PI * P("x").integral(0, 4)', figure: turned }), /The worksheet's picture has slice = 9, and nothing that is shaded lies there/);
});

test("a solid of slices stands on the region between two graphs, and one that cannot be read is a note", () => {
  const squares = draw({ solid: "slices", between: ["sqrt(x)", 0], from: 0, to: 4, slice: "square" });
  assert.match(squares, SVG);
  assert.equal(all(squares, "polygon", "plane").length, 1);
  // Nine slices are cut, and the one at 0 has no width.
  assert.equal(all(squares, "polygon", "cut").length, 8);
  assert.equal(all(draw({ solid: "slices", between: ["sqrt(4 - x^2)", "-sqrt(4 - x^2)"], from: -2, to: 2, slice: "semicircle" }), "polygon", "cut").length, 7);
  assert.equal(all(draw({ solid: "slices", between: ["2 - x/2", 0], from: 0, to: 4, slice: "triangle" }), "polygon", "cut")[0].points.split(" ").length, 3);
  assert.match(draw({ solid: "slices", between: ["sqrt(x", 0], from: 0, to: 4 }), SVG);
  assert.match(draw({ solid: "slices" }), SVG);
  const figure = { solid: "slices", between: ["sqrt(x)", 0], from: 0, to: 4, slice: "square" };
  assert.equal(run({ text: "A solid stands on the region under \\(y = \\sqrt{x}\\) from 0 to 4. Every slice across the x axis is a square. What is its volume?", answer: "8",
    check: 'integral(P("x"), figure.from, figure.to)', figure }), "ok");
  assert.match(run({ text: "A solid stands on a region from 0 to 4. What is its volume?", answer: "8", check: 'integral(P("x"), figure.from, figure.to)',
    figure: { ...figure, between: ["sqrt(x", 0] } }), /The worksheet's picture draws a solid from "sqrt\(x", and it cannot be read as math\./);
});

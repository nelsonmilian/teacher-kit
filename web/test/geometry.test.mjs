// A diagram built from its points: the engine works out where each point is from the measures the steps give
// (KitCore.geometry), the page draws it at one scale, and a mark or a label the drawing contradicts is a note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const Figures = require("../figures.js");
const wasm = await loadMathEngineWasm();

const read = (steps, more) => K.geometry({ geometry: steps, ...more });
const at = (steps, name) => read(steps).points[name].map((v) => Math.round(v * 1e6) / 1e6 + 0);
const notes = (steps, more) => read(steps, more).notes.join(" ");
const draw = (steps, more, answer) => Figures.draw({ geometry: steps, ...more }, null, ["en"], answer).html;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const all = (html, name, css) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))].map((m) => attrs(m[0]))
  .filter((a) => css.split(" ").every((word) => (a.class || "").split(" ").includes(word)));
const texts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function said(result) { return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok"; }
// A problem checked as a pack is: its answer by the math engine, and what its pictures draw beside it.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return said(K.withDrawn(results, K.drawnChecks(pack, results))[0]);
}

test("a triangle is built from its measures: three sides, two sides and the angle between them, or a side and its two angles", () => {
  // Sides are AB, BC and CA, so 3, 4, 5 has its right angle at B.
  const sides = [{ triangle: "ABC", sides: [3, 4, 5] }];
  assert.deepEqual([at(sides, "A"), at(sides, "B"), at(sides, "C")], [[0, 0], [3, 0], [3, 4]]);
  assert.deepEqual(at([{ triangle: "ABC", sides: [6, 8], angle: 90 }], "C"), [0, 8]);
  const angles = read([{ triangle: "ABC", side: 6, angles: [40, 75] }]).points;
  const turn = (o, a, b) => Math.abs(Math.atan2(a[1] - o[1], a[0] - o[0]) - Math.atan2(b[1] - o[1], b[0] - o[0])) * 180 / Math.PI;
  assert.ok(Math.abs(turn(angles.C, angles.A, angles.B) - 65) < 1e-9, "the third angle is what is left of 180°");
  // Where it is put, how it is turned, and which way round it goes.
  assert.deepEqual(at([{ triangle: "ABC", sides: [3, 4, 5], at: [10, 2], turn: 90 }], "C"), [6, 5]);
  assert.deepEqual(at([{ triangle: "ABC", sides: [3, 4, 5], flip: true }], "C"), [3, -4]);
  // A length can be a fraction or a root, written as a pack writes numbers.
  assert.deepEqual(at([{ triangle: "ABC", sides: ["2 1/2", "2 1/2", "2 1/2"] }], "B"), [2.5, 0]);
  assert.ok(Math.abs(at([{ triangle: "ABC", sides: [1, 1], angle: 90 }, { point: "D", from: "A", toward: "B", far: "√2" }], "D")[0] - Math.SQRT2) < 1e-6);
});

test("a triangle that cannot be is a note, and so is a step that builds on what is not there", () => {
  assert.match(notes([{ triangle: "ABC", sides: [2, 3, 6] }]), /^step 1 of the diagram: no triangle has sides 2, 3, 6: the two shorter together are no longer than the longest\.$/);
  assert.match(notes([{ triangle: "ABC", side: 5, angles: [100, 80] }]), /no triangle has the angles 100° and 80°: two angles of a triangle are each above 0° and add up to less than 180°/);
  assert.match(notes([{ triangle: "ABC", sides: [3, 4] }]), /a triangle ABC is given by its three sides, sides = \[3, 4, 5\] for AB, BC and CA; by two sides and the angle between them/);
  assert.match(notes([{ triangle: "ABC", sides: [3, 4, 5] }, { segment: "AD" }]), /^step 2 of the diagram: it builds on the point D, which no step before it makes\.$/);
  assert.match(notes([{ triangle: "ABC", sides: [3, 4, 5] }, { point: "A", at: [1, 1] }]), /the point A is made twice/);
  assert.match(notes([{ triangle: "AB", sides: [3, 4, 5] }]), /a triangle is named by three points with its corner in the middle, as "ABC", and this is "AB"/);
  assert.match(notes([{ point: "A", at: [0, 0] }, { point: "B", from: "A", far: "five" }]), /^step 2 of the diagram: far is a length: a number, or two points it is as long as, such as "AB"\. This is "five"\.$/);
  assert.match(notes([{ point: "A", at: [0, 0] }, { point: "B", from: "A", turn: "x", far: 2 }]), /turn is "x", which is not a number the kit can read/);
  assert.match(notes([{ point: "A", at: [0, 0] }, { point: "B", from: "A" }]), /a point set off from another says how far: far = 5/);
  assert.match(notes([{ point: "A" }]), /a point says where it is: at = \[0, 0\]; from another point, with far and the way; or mid, part, foot, meet, on or tangent/);
  assert.match(notes([{ blob: "A" }]), /^step 1 of the diagram: it says what it is with one of: point, triangle, regular, polygon, segment/);
  // Every step that can be built is built: one bad step does not take the rest of the diagram with it.
  assert.equal(read([{ triangle: "ABC", sides: [3, 4, 5] }, { segment: "AD" }, { segment: "AB", label: "3" }]).parts.length, 2);
});

test("a point is set off from another, the way it is told: toward a point, along a line or square to it, and turned", () => {
  const base = [{ point: "A", at: [0, 0] }, { point: "B", at: [4, 0] }, { point: "C", at: [4, 3] }];
  assert.deepEqual(at([...base, { point: "D", from: "A", turn: 90, far: 2 }], "D"), [0, 2]);
  assert.deepEqual(at([...base, { point: "D", from: "A", toward: "C", far: 10 }], "D"), [8, 6]);
  assert.deepEqual(at([...base, { point: "D", from: "A", toward: "B", turn: 90, far: 2 }], "D"), [0, 2]);
  assert.deepEqual(at([...base, { point: "D", from: "C", along: "BA", far: 4 }], "D"), [0, 3]);
  assert.deepEqual(at([...base, { point: "D", from: "B", square: "AB", far: 1 }], "D"), [4, 1]);
  // As far as two points are apart, the way a compass carries a length.
  assert.deepEqual(at([...base, { point: "D", from: "A", turn: 90, far: "AC" }], "D"), [0, 5]);
  assert.deepEqual(at([...base, { point: "M", mid: "AC" }], "M"), [2, 1.5]);
  assert.deepEqual(at([...base, { point: "D", part: ["AB", "1/4"] }], "D"), [1, 0]);
  assert.deepEqual(at([...base, { point: "F", foot: ["B", "AC"] }], "F"), [2.56, 1.92]);
});

test("where two lines, a line and a circle or two circles meet is worked out, and so is where a tangent touches", () => {
  const base = [{ point: "A", at: [0, 0] }, { point: "B", at: [4, 0] }, { point: "C", at: [0, 2] }, { point: "D", at: [4, 4] }];
  assert.deepEqual(at([...base, { point: "X", meet: ["AB", "CD"] }], "X"), [-4, 0]);
  assert.match(notes([...base, { point: "E", at: [4, 2] }, { point: "X", meet: ["AB", "CE"] }]), /AB and CE never meet: they are parallel/);
  const circle = [...base, { circle: "O", radius: 5, at: [0, 0] }];
  // A line meets a circle twice: the first place along it, and the second.
  assert.deepEqual(at([...circle, { point: "X", meet: ["AB", "circle O"] }], "X"), [-5, 0]);
  assert.deepEqual(at([...circle, { point: "X", meet: ["circle O", "AB"], which: 2 }], "X"), [5, 0]);
  assert.match(notes([...circle, { point: "P", at: [0, 9] }, { point: "Q", at: [1, 9] }, { point: "X", meet: ["PQ", "circle O"] }]), /the line PQ does not reach the circle O/);
  // Two circles cross twice: on the left of the way from the first centre to the second, and on the right.
  const two = [{ circle: "A", radius: 5, at: [0, 0] }, { circle: "B", radius: 5, at: [6, 0] }];
  assert.deepEqual(at([...two, { point: "P", meet: ["circle A", "circle B"] }], "P"), [3, 4]);
  assert.deepEqual(at([...two, { point: "P", meet: ["circle A", "circle B"], which: 2 }], "P"), [3, -4]);
  assert.match(notes([{ circle: "A", radius: 1, at: [0, 0] }, { circle: "B", radius: 1, at: [6, 0] }, { point: "P", meet: ["circle A", "circle B"] }]), /the circle A and the circle B do not cross/);
  assert.match(notes([...two, { point: "P", meet: ["circle A", "circle B"], which: 3 }]), /which is 1 or 2/);
  // On a circle, the way it is told from the centre; and the tangent from a point outside.
  assert.deepEqual(at([...circle, { point: "P", on: "O", turn: 90 }], "P"), [0, 5]);
  assert.deepEqual(at([...circle, { point: "P", on: "circle O", toward: "B" }], "P"), [5, 0]);
  const touch = read([{ circle: "O", radius: 3 }, { point: "P", at: [5, 0] }, { point: "T", tangent: ["P", "O"] }]).points.T;
  assert.ok(Math.abs(far(touch, [0, 0]) - 3) < 1e-9 && Math.abs(far(touch, [5, 0]) - 4) < 1e-9 && touch[1] > 0, "the radius meets the tangent at a right angle: 3, 4, 5");
  assert.match(notes([{ circle: "O", radius: 3 }, { point: "P", at: [1, 0] }, { point: "T", tangent: ["P", "O"] }]), /no tangent runs to the circle from a point on it or inside it/);
  // Two circles about one centre: one of them takes a name of its own.
  assert.match(notes([{ circle: "O", radius: 3 }, { circle: "O", radius: 5 }]), /two circles are both called O: give one a name of its own, such as name = "inner"/);
  assert.equal(notes([{ circle: "O", radius: 3, name: "inner" }, { circle: "O", radius: 5, fill: true, less: ["circle inner"] }]), "");
});

test("a regular polygon stands on a level side, and a polygon is its corners in turn", () => {
  const hexagon = read([{ regular: "ABCDEF", side: 2 }]).points;
  assert.ok(Math.abs(hexagon.A[1] - hexagon.B[1]) < 1e-9 && hexagon.B[0] > hexagon.A[0], "AB lies level at the bottom");
  ["AB", "BC", "CD", "DE", "EF", "FA"].forEach((side) => assert.ok(Math.abs(far(hexagon[side[0]], hexagon[side[1]]) - 2) < 1e-9, side));
  assert.ok(Math.abs(far(read([{ regular: "ABCDE", radius: 3 }]).points.C, [0, 0]) - 3) < 1e-9);
  assert.match(notes([{ regular: "ABCD" }]), /a regular polygon is given by its side or by its radius/);
  assert.equal(read([{ polygon: "ABCD", at: [[0, 0], [6, 0], [6, 4], [0, 4]] }]).parts[0].corners.length, 4);
  assert.match(notes([{ polygon: "ABC", at: [[0, 0], [1, 1], [2, 2]] }]), /the polygon ABC encloses nothing: its corners lie on one line/);
  assert.match(notes([{ polygon: "ABCD", at: [[0, 0], [1, 1]] }]), /at gives a place for each corner in turn/);
});

test("a mark says something of the drawing, and the drawing has to bear it out", () => {
  const right = [{ triangle: "ABC", sides: [3, 4, 5] }];
  assert.equal(notes([...right, { right: "ABC" }]), "");
  assert.match(notes([...right, { right: "BAC" }]), /^step 2 of the diagram: the angle BAC is drawn at 53\.13°, so it does not take the mark of a right angle\.$/);
  const kite = [{ polygon: "ABCD", at: [[0, 0], [4, 0], [5, 3], [1, 3]] }];
  assert.equal(notes([...kite, { segment: "AB", ticks: 1 }, { segment: "DC", ticks: 1 }, { segment: "AD", ticks: 2 }, { segment: "BC", ticks: 2 }]), "");
  assert.match(notes([...kite, { segment: "AB", ticks: 1 }, { segment: "BC", ticks: 1 }]), /^AB and BC carry the same ticks, which say they are equal, and AB is drawn 4 long and BC 3\.16\.$/);
  assert.equal(notes([...kite, { segment: "AB", arrows: 1 }, { segment: "DC", arrows: 1 }]), "");
  assert.match(notes([...kite, { segment: "AB", arrows: 1 }, { segment: "BC", arrows: 1 }]), /^AB and BC carry the same arrowheads, which say they are parallel, and they are drawn 71\.57° apart\.$/);
  assert.match(notes([...kite, { segment: "AB", ticks: 4 }]), /ticks is 1, 2 or 3/);
});

test("a number written on the diagram is the number drawn: an angle at its size, and lengths all to one scale", () => {
  const triangle = [{ triangle: "ABC", side: 6, angles: [40, 75] }];
  assert.equal(notes([...triangle, { angle: "BAC", label: "40°" }, { angle: "ABC", label: "75°" }, { angle: "ACB", label: "?" }]), "");
  assert.match(notes([...triangle, { angle: "BAC", label: "50°" }]),
    /^the angle BAC is labelled 50° and drawn at 40°\. The kit draws what the steps build, so build the angle the label names, or say to_scale = false for a sketch\.$/);
  // The other angle at a corner is the reflex one, and a label in each language is read in each.
  assert.equal(notes([...triangle, { angle: "BAC", label: "320°", reflex: true }]), "");
  assert.match(notes([...triangle, { angle: "BAC", label: { en: "45°", es: "45°" } }]), /the angle BAC is labelled 45° and drawn at 40°/);
  // A letter, an expression or a question mark names no number, and is held to nothing.
  assert.equal(notes([...triangle, { angle: "BAC", label: "x" }, { angle: "ABC", label: "(2x + 5)°" }, { angle: "ACB", label: "?" }]), "");
  // Lengths: 8 and 24 on sides drawn 1 to 3 are at one scale, whatever the unit of the drawing.
  const similar = [{ triangle: "ABC", sides: [8, 6, 10] }, { triangle: "DEF", sides: [24, 18, 30], at: [12, 0] }];
  assert.equal(notes([...similar, { segment: "AB", label: "8 cm" }, { segment: "BC", label: "6 cm" }, { segment: "DE", label: "24 cm" }, { segment: "EF", label: "?" }]), "");
  assert.equal(notes([{ triangle: "ABC", sides: [3, 4, 5] }, { segment: "AB", label: "30 m" }, { segment: "BC", label: "40 m" }, { segment: "CA", label: "50 m" }]), "", "a diagram can be drawn smaller than it is labelled");
  assert.match(notes([...similar, { segment: "AB", label: "8" }, { segment: "DE", label: "16" }]),
    /^AB is labelled 8 and DE 16, and DE is drawn 3 times as long as AB, not 2 times\. The kit draws what the steps build, so build the lengths the labels name, or say to_scale = false for a sketch\.$/);
  // A sketch: its labels and marks are believed, and what is drawn is not.
  assert.equal(notes([...similar, { segment: "AB", label: "8" }, { segment: "DE", label: "16" }, { angle: "BAC", label: "80°" }, { right: "BAC" }, { segment: "BC", ticks: 1 }, { segment: "EF", ticks: 1 }], { to_scale: false }), "");
});

test("the diagram is drawn at one scale, with each capital beside its point and each label beside what it measures", () => {
  const html = draw([{ triangle: "ABC", side: 6, angles: [40, 75] }, { angle: "BAC", label: "40°" }, { angle: "ABC", label: "75°" }, { angle: "ACB", label: "?" }, { segment: "AB", label: "6 cm" }]);
  assert.match(html, /^<svg class="figure figure-geometry"/);
  assert.deepEqual(texts(html).sort(), ["40°", "6 cm", "75°", "?", "A", "B", "C"].sort());
  assert.equal(all(html, "path", "arc").length, 3, "an arc in each corner");
  assert.equal(all(html, "path", "stroke").length, 1, "the outline of the triangle");
  // A point named with a small letter is one to build with: it is not printed.
  assert.deepEqual(texts(draw([{ point: "A", at: [0, 0] }, { point: "b", at: [4, 0] }, { segment: "Ab" }])), ["A"]);
  // Marks: ticks, arrowheads and the square of a right angle.
  const marked = draw([{ polygon: "ABCD", at: [[0, 0], [4, 0], [4, 3], [0, 3]] }, { segment: "AB", ticks: 2, arrows: 1 }, { segment: "DC", ticks: 2, arrows: 1 }, { right: "DAB" }]);
  assert.equal(all(marked, "line", "tick").length, 2 * (2 + 2), "two ticks and an arrowhead of two strokes on each");
  assert.equal(all(marked, "path", "corner").length, 1);
  // A ray has one arrowhead and a line two; a segment has none.
  const lines = draw([{ point: "A", at: [0, 0] }, { point: "B", at: [5, 0] }, { point: "C", at: [0, 2] }, { point: "D", at: [5, 2] }, { point: "E", at: [0, 4] }, { point: "F", at: [5, 4] }, { segment: "AB" }, { ray: "CD" }, { line: "EF", label: "m" }]);
  assert.equal(all(lines, "polygon", "arrow").length, 3);
  assert.ok(texts(lines).includes("m"));
  // What is filled lies under the lines, and what is cut out of it is a hole in the one path.
  const cut = draw([{ circle: "O", radius: 5, at: [5, 5] }, { polygon: "ABCD", at: [[0, 0], [10, 0], [10, 10], [0, 10]], fill: true, less: ["circle O"] }]);
  const region = all(cut, "path", "region")[0];
  assert.equal(region["fill-rule"], "evenodd");
  assert.equal((region.d.match(/Z/g) || []).length, 2, "the square, and the circle cut out of it");
  assert.ok(cut.indexOf('class="region"') < cut.indexOf('class="stroke"'));
  assert.equal(all(draw([{ circle: "O", radius: 4 }, { point: "A", on: "O", turn: 0 }, { point: "B", on: "O", turn: 60 }, { sector: "AOB", fill: "blue" }]), "path", "filled shade c-blue").length, 1);
  // A circle to build with is not drawn, and the mark a compass leaves is a short arc.
  const built = draw([{ point: "A", at: [0, 0] }, { point: "B", at: [6, 0] }, { circle: "A", radius: 5, as: "hidden" }, { circle: "B", radius: 5, as: "hidden" }, { point: "P", meet: ["circle A", "circle B"] }, { arc: "A", through: "P" }, { arc: "B", through: "P" }]);
  assert.equal(all(built, "circle", "dot").length, 0);
  assert.equal(all(built, "path", "arc").length, 2);
  // Nothing to draw, or steps the engine cannot read: a picture all the same, and never an error.
  assert.match(draw([{ segment: "AB" }]), /^<svg class="figure figure-geometry"/);
  assert.match(draw("nothing"), /^<svg class="figure figure-geometry"/);
});

test("two figures in one diagram are drawn at one scale", () => {
  const html = draw([{ triangle: "ABC", sides: [8, 6, 10] }, { triangle: "DEF", sides: [24, 18, 30], at: [12, 0] }]);
  const outlines = all(html, "path", "stroke").map((path) => path.d.match(/-?[\d.]+ -?[\d.]+/g).map((pair) => pair.split(" ").map(Number)));
  assert.equal(outlines.length, 2);
  assert.ok(Math.abs(far(outlines[1][0], outlines[1][1]) / far(outlines[0][0], outlines[0][1]) - 3) < 0.01, "DE is drawn 3 times as long as AB");
});

test("the answer check reads a diagram's measures, and refuses a diagram that cannot be drawn or that its labels contradict", () => {
  const third = { text: "In triangle ABC, what is the size of angle C?", answer: "65", unit: { en: "degrees" }, check: "let t = figure.geometry[0]\nknown(180) - t.angles[0] - t.angles[1]",
    figure: { geometry: [{ triangle: "ABC", side: 6, angles: [40, 75] }, { angle: "BAC", label: "40°" }, { angle: "ABC", label: "75°" }, { angle: "ACB", label: "?" }] } };
  assert.equal(run(third), "ok");
  // The key labels the angle with the answer, which is then held to the angle the key draws.
  assert.equal(run({ ...third, key_figure: { geometry: [...third.figure.geometry.slice(0, 3), { angle: "ACB", label: "{}°" }] } }), "ok");
  assert.match(run({ ...third, key_figure: { geometry: [{ triangle: "ABC", side: 6, angles: [40, 70] }, { angle: "ACB", label: "{}°" }] } }), /^key_figure: the angle ACB is labelled 65° and drawn at 70°\./);
  assert.match(run({ ...third, figure: { geometry: [{ triangle: "ABC", side: 6, angles: [40, 75] }, { angle: "BAC", label: "40°" }, { angle: "ABC", label: "57°" }] } }),
    /^The worksheet's picture: the angle ABC is labelled 57° and drawn at 75°\./);
  assert.match(run({ ...third, figure: { geometry: [{ triangle: "ABC", side: 6, angles: [140, 75] }] } }), /The worksheet's picture: step 1 of the diagram: no triangle has the angles 140° and 75°/);
  // The measures a diagram is built from are drawn, not printed: only its labels state a number.
  const hypotenuse = { text: "A ladder leans on a wall. Its foot is 6 ft from the wall and its top is 8 ft up. How long is the ladder?", answer: "10", unit: { en: "ft" },
    check: "let legs = figure.geometry[0].sides\nroot(legs[0] * legs[0] + legs[1] * legs[1])",
    figure: { geometry: [{ triangle: "ABC", sides: [6, 8], angle: 90 }, { right: "BAC" }, { segment: "AB", label: "6 ft" }, { segment: "AC", label: "8 ft" }, { segment: "BC", label: "?" }] } };
  assert.equal(run(hypotenuse), "ok");
});

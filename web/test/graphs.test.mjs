// Graphs drawn from the math: a function, an equation, a path, a polar curve, a region, rectangles under a graph and
// a slope field on a plane; and a polar grid, a unit circle, a normal curve, a sign chart, a line graph and axes in
// space. The engine reads each expression (KitCore.plot), and the page draws what it reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { K as Core, wasm } from "./helpers.mjs";
const require = createRequire(import.meta.url);
const Figures = require("../figures.js");
const Plot = Core.plot;

const draw = (figure, answer) => Figures.draw(figure, null, ["en"], answer).html;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const all = (html, name, css) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "g"))].map((m) => attrs(m[0]))
  .filter((a) => css.split(" ").every((word) => (a.class || "").split(" ").includes(word)));
const texts = (html) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const number = (text) => Number(text);
const near = (a, b, within = 0.6) => Math.abs(a - b) <= within;
// The runs of a path, each a list of places.
const runs = (d) => d.split("M").filter(Boolean).map((run) => run.match(/-?[\d.]+ -?[\d.]+/g).map((pair) => pair.split(" ").map(Number)));
function farFrom(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const onPath = (d, place, within = 1.5) => runs(d).some((run) => run.some((b, n) => n > 0 && farFrom(place, run[n - 1], b) < within));
// Where a number pair lies in a drawn plane, from its grid lines: the first and the last each way are its edges.
function placeIn(html, spans) {
  const grid = all(html, "line", "grid").filter((line) => !(line.class || "").includes("fine"));
  const upright = grid.filter((line) => line.x1 === line.x2).map((line) => number(line.x1)).sort((a, b) => a - b);
  const level = grid.filter((line) => line.y1 === line.y2).map((line) => number(line.y1)).sort((a, b) => b - a);
  const [left, right, bottom, top] = [upright[0], upright[upright.length - 1], level[0], level[level.length - 1]];
  return (x, y) => [left + (x - spans[0][0]) / (spans[0][1] - spans[0][0]) * (right - left), bottom + (y - spans[1][0]) / (spans[1][1] - spans[1][0]) * (top - bottom)];
}
const graphs = (html) => all(html, "path", "graph").map((path) => path.d);

test("the engine reads a picture's expression as a function of its letters, the way an answer is read", () => {
  const f = Plot.fn("2 sin(x) + 1", ["x"]);
  assert.ok(near(f(Math.PI / 2), 3, 1e-12) && near(f(0), 1, 1e-12));
  for (const [text, at, value] of [["x^2 - 2x - 3", 3, 0], ["1/(x - 2)", 4, 0.5], ["sqrt(x + 3)", 6, 3], ["√(x + 3)", 1, 2], ["|x - 1|", -2, 3], ["abs(x - 1)", -2, 3],
    ["e^x", 1, Math.E], ["ln(x)", Math.E, 1], ["log(x)", 100, 2], ["log_2(x)", 8, 3], ["pi x", 2, 2 * Math.PI], ["2π", 5, 2 * Math.PI], ["x**3", 2, 8], ["cbrt(x)", -8, -2],
    ["x^(1/3)", -8, -2], ["x^(2/3)", -8, 4], ["\\frac{x}{2} + 1", 4, 3], ["3", 9, 3], ["tan(x)", 0, 0], ["sec(x)", 0, 1], ["arctan(x)", 1, Math.PI / 4]]) {
    assert.ok(near(Plot.fn(text, ["x"])(at), value, 1e-9), text);
  }
  // What comes before the function with an equals sign is not part of it.
  assert.equal(Plot.fn("y = 2x + 1", ["x"], Plot.LEAD.x)(3), 7);
  assert.equal(Plot.fn("f(x) = 2x + 1", ["x"], Plot.LEAD.x)(3), 7);
  assert.equal(Plot.fn("dy/dx = x - y", ["x", "y"], Plot.LEAD.slope)(5, 2), 3);
  // Where it has no value, it has none: no number is made up.
  assert.ok(Number.isNaN(Plot.fn("sqrt(x)", ["x"])(-1)) && !Number.isFinite(Plot.fn("1/x", ["x"])(0)) && Number.isNaN(Plot.fn("ln(x)", ["x"])(-2)));
  assert.throws(() => Plot.fn("2x + (3", ["x"]), /it cannot be read as math/);
  assert.throws(() => Plot.fn("  ", ["x"]), /it is empty/);
  assert.throws(() => Plot.fn("kx + 1", ["x"]), /it has the letter k, and what is drawn here is written with x alone\. Write the number the letter stands for\./);
  assert.throws(() => Plot.fn("floor(x)", ["x"]), /it has floor, which is not drawn here/);
});

test("an equation or an inequality in x and y is read as what is zero along its edge", () => {
  const [circle] = Plot.sides("x^2 + y^2 = 9");
  assert.equal(circle.sign, "=");
  assert.equal(circle.gap(3, 0), 0);
  assert.ok(circle.gap(1, 1) < 0 && circle.gap(3, 3) > 0);
  assert.deepEqual(Plot.sides("y <= 2x + 1").map((side) => side.sign), ["≤"]);
  assert.deepEqual(Plot.sides("0 <= x < 6").map((side) => side.sign), ["≤", "<"], "a chain is each of its links");
  assert.deepEqual(Plot.sides("y \\ge x").map((side) => side.sign), ["≥"]);
  assert.throws(() => Plot.sides("x + y"), /it has no =, <, >, ≤ or ≥/);
});

test("a number of a graph can be a fraction, a decimal, a number of π or a root, and is written the way it was given", () => {
  for (const [value, at, label] of [[3, 3, "3"], ["3/4", 0.75, "3/4"], ["1 1/2", 1.5, "1 1/2"], ["0.25", 0.25, "0.25"], ["π/2", Math.PI / 2, "π/2"],
    ["-2π", -2 * Math.PI, "-2π"], ["3pi/4", 3 * Math.PI / 4, "3π/4"], ["√3/2", Math.sqrt(3) / 2, "√3/2"], ["sqrt(2)", Math.SQRT2, "√2"]]) {
    const read = Plot.number(value);
    assert.ok(near(read.at, at, 1e-12), String(value));
    assert.equal(Plot.label(read.exact, read.decimal), label);
  }
  assert.throws(() => Plot.number("three"), /it is not a number the kit can read/);
  assert.ok(near(Plot.angle("150°").at, 5 * Math.PI / 6, 1e-12) && near(Plot.angle("5π/6").at, 5 * Math.PI / 6, 1e-12));
  assert.equal(Plot.angle("150°").label, "150°");
  assert.equal(Plot.angle("5π/6").label, "5π/6");
});

test("the point of the unit circle at an angle has its two numbers exact where roots write them", () => {
  for (const [angle, cos, sin] of [["150°", "-√3/2", "1/2"], ["5π/6", "-√3/2", "1/2"], ["0°", "1", "0"], ["90°", "0", "1"], ["225°", "-√2/2", "-√2/2"],
    ["-π/3", "1/2", "-√3/2"], ["π", "-1", "0"], ["300°", "1/2", "-√3/2"]]) {
    const point = Plot.unit(angle);
    assert.deepEqual([point.cos, point.sin, point.exact], [cos, sin, true], angle);
    assert.ok(near(point.x, Math.cos(point.at), 1e-12) && near(point.y, Math.sin(point.at), 1e-12));
  }
  const other = Plot.unit("40°");
  assert.deepEqual([other.exact, other.cos, other.sin], [false, "0.766", "0.643"], "three places where no root writes it");
  const rad = Plot.unit("1");
  assert.deepEqual([rad.exact, rad.cos, rad.sin], [false, "0.54", "0.841"], "non-pi radians stay approximate");
  // Extra exact angles from Rust special_angle (15°, 18°, 45/2°).
  for (const [angle, cos, sin] of [["15°", "√2/4 + √6/4", "√6/4 - √2/4"], ["18°", "(√(10 + 2√5))/4", "√5/4 - 1/4"],
    ["45/2°", "(√(2 + √2))/2", "(√(2 - √2))/2"]]) {
    const pt = Plot.unit(angle);
    assert.deepEqual([pt.cos, pt.sin, pt.exact], [cos, sin, true], angle);
  }
  const svg = draw({ unit_circle: "150°", coordinates: true, triangle: true, name: "P" });
  assert.ok(texts(svg).some((t) => t.includes("-√3/2") && t.includes("1/2")), svg);
  // Missing KitPlot must throw explicitly rather than silently degrading to approximate coordinates.
  const saved = globalThis.KitPlot;
  delete globalThis.KitPlot;
  try {
    assert.throws(() => Plot.unit("150°"), /KitPlot/i);
    assert.throws(() => Plot.number("3/4"), /KitPlot/i);
    assert.throws(() => Plot.signs("x", [0]), /KitPlot/i);
  } finally {
    if (saved !== undefined) globalThis.KitPlot = saved;
  }
  assert.equal(typeof wasm.exactUnitTrig, "function");
});

test("the signs of an expression are worked out over each stretch its numbers cut the line into", () => {
  const chart = Plot.signs("3x^2 - 6x - 9", [3, -1]);
  assert.deepEqual(chart.signs, ["+", "-", "+"]);
  assert.deepEqual(chart.marks.map((mark) => [mark.label, mark.is]), [["-1", "0"], ["3", "0"]], "in order along the line, and zero at each");
  assert.equal(chart.trouble, null);
  const rational = Plot.signs("(x - 2)/(x + 1)", [-1, 2]);
  assert.deepEqual([rational.signs, rational.marks.map((mark) => mark.is)], [["+", "-", "+"], ["none", "0"]], "no value at -1");
  assert.deepEqual(Plot.signs("f'(x) = (x - 1)^2 (x + 2)", [-2, 1]).signs, ["-", "+", "+"], "a zero the sign does not change at");
  const stretch = Plot.signs("cos(x)", ["π/2", "3π/2"], 0, "2π");
  assert.deepEqual([stretch.signs, stretch.ends.map((end) => end.label), stretch.trouble], [["+", "-", "+"], ["0", "2π"], null]);
  // A number left out of the list is found: the sign changes inside a stretch.
  assert.match(Plot.signs("3x^2 - 6x - 9", [-1]).trouble, /^it changes sign near [\d.]+, after -1$/);
  assert.match(Plot.signs("x^2 - 4", []).trouble, /^it changes sign near -?[\d.]+, along the line$/);
  assert.match(Plot.signs("cos(x)", ["π/2"], 0, "2π").trouble, /between π\/2 and 2π$/);
  assert.throws(() => Plot.signs("x + y", [0]), /it has the letters x and y, and a sign chart is of an expression in one letter/);
});

test("a curve is drawn from its function, and passes where the function says", () => {
  const spans = [[-2 * Math.PI, 2 * Math.PI], [-3, 3]];
  const plane = draw({ plane: [["-2π", "2π"], [-3, 3]], step: ["π/2", 1], curves: [{ fn: "2 sin(x)", name: "y = 2 sin x" }] });
  const at = placeIn(plane, spans), [sine] = graphs(plane);
  for (const [x, y] of [[Math.PI / 2, 2], [0, 0], [-Math.PI / 2, -2], [Math.PI, 0], [3 * Math.PI / 2, -2]]) { assert.ok(onPath(sine, at(x, y)), "through " + [x, y]); }
  assert.ok(!onPath(sine, at(0, 1)), "and not through (0, 1)");
  // The axis is counted in π, and the curve's name is written.
  for (const label of ["-2π", "π", "2π", "y = 2 sin x"]) { assert.ok(texts(plane).includes(label), label); }
  assert.equal(all(plane, "line", "grid").filter((line) => line.x1 === line.x2).length, 9, "a line every π/2");
  // The same graph from "y = ...", and a number alone is the level line at that height.
  assert.equal(graphs(draw({ plane: [["-2π", "2π"], [-3, 3]], step: ["π/2", 1], curves: [{ fn: "y = 2 sin(x)" }] }))[0], sine);
  const level = runs(graphs(draw({ plane: [[-4, 4], [-4, 4]], curves: [{ fn: 3 }] }))[0])[0];
  assert.ok(level.every(([, y]) => near(y, placeIn(draw({ plane: [[-4, 4], [-4, 4]] }), [[-4, 4], [-4, 4]])(0, 3)[1])));
});

test("a graph breaks where its function jumps or has no value, and never leaves the plane", () => {
  const spans = [[-6, 6], [-6, 6]];
  const plane = draw({ plane: spans, curves: [{ fn: "1/(x - 2)" }], lines: [[2, -6, 2, 6, "dashed", "x = 2"]] });
  const at = placeIn(plane, spans), pieces = runs(graphs(plane)[0]);
  assert.equal(pieces.length, 2, "two branches, not joined across x = 2");
  const wall = at(2, 0)[0];
  assert.ok(pieces.every((piece) => piece.every(([x]) => x < wall) || piece.every(([x]) => x > wall)));
  const [left, right, bottom, top] = [at(-6, 0)[0], at(6, 0)[0], at(0, -6)[1], at(0, 6)[1]];
  assert.ok(pieces.flat().every(([x, y]) => x >= left - 0.05 && x <= right + 0.05 && y <= bottom + 0.05 && y >= top - 0.05));
  assert.ok(onPath(graphs(plane)[0], at(3, 1)) && onPath(graphs(plane)[0], at(1, -1)) && onPath(graphs(plane)[0], at(-2, -0.25)));
  // The asymptote is a dashed line with its name.
  assert.equal(all(plane, "line", "graph dashed").length, 1);
  assert.ok(texts(plane).includes("x = 2"));
  // A root starts where it has a value, and a step function is drawn as steps with no risers.
  const root = runs(graphs(draw({ plane: [[-4, 4], [-4, 4]], curves: [{ fn: "sqrt(x)" }] }))[0]);
  assert.equal(root.length, 1);
  assert.ok(near(root[0][0][0], placeIn(draw({ plane: [[-4, 4], [-4, 4]] }), [[-4, 4], [-4, 4]])(0, 0)[0], 1));
  const tan = runs(graphs(draw({ plane: [["-π", "π"], [-4, 4]], step: ["π/2", 1], curves: [{ fn: "tan(x)" }] }))[0]);
  assert.equal(tan.length, 3, "three branches of the tangent between -π and π");
});

test("a piece of a graph runs from and to where the pack says, with a dot or an arrowhead at each end", () => {
  const spans = [[-4, 4], [-2, 6]];
  const plane = draw({ plane: spans, curves: [{ fn: "x + 3", to: 1, ends: ["arrow", "open"] }, { fn: "x^2", from: 1, ends: ["closed", "arrow"] }] });
  const at = placeIn(plane, spans), [line, parabola] = graphs(plane);
  const hollow = all(plane, "circle", "point open"), filled = all(plane, "circle", "point").filter((dot) => !dot.class.includes("open"));
  assert.equal(hollow.length, 1);
  assert.ok(near(number(hollow[0].cx), at(1, 4)[0]) && near(number(hollow[0].cy), at(1, 4)[1]), "hollow at (1, 4)");
  assert.ok(near(number(filled[0].cx), at(1, 1)[0]) && near(number(filled[0].cy), at(1, 1)[1]), "filled at (1, 1)");
  assert.equal(all(plane, "polygon", "graph-head").length, 2, "an arrowhead where each piece runs on");
  assert.ok(runs(line).flat().every(([x]) => x <= at(1, 0)[0] + 0.05) && runs(parabola).flat().every(([x]) => x >= at(1, 0)[0] - 0.05));
  // The ends of a stretch can be any number the kit reads.
  const some = runs(graphs(draw({ plane: spans, curves: [{ fn: "x", from: "-π/2", to: "√2" }] }))[0])[0];
  assert.ok(near(some[0][0], at(-Math.PI / 2, 0)[0]) && near(some[some.length - 1][0], at(Math.SQRT2, 0)[0]));
});

test("an equation in x and y, a path traced as t goes on and a polar curve are drawn on the plane", () => {
  const spans = [[-5, 5], [-5, 5]];
  const plane = draw({ plane: spans, curves: [{ relation: "x^2 + y^2 = 9" }, { relation: "x^2/16 - y^2/4 = 1", dashed: true }] });
  const at = placeIn(plane, spans), unit = at(1, 0)[0] - at(0, 0)[0], middle = at(0, 0);
  const circle = runs(all(plane, "path", "graph").find((path) => !path.class.includes("dashed")).d);
  assert.ok(circle.flat().length > 40 && circle.flat().every(([x, y]) => near(Math.hypot(x - middle[0], y - middle[1]), 3 * unit, 0.5)), "every place of it is 3 from the middle");
  const hyperbola = all(plane, "path", "graph dashed")[0].d;
  assert.ok(onPath(hyperbola, at(4, 0)) && onPath(hyperbola, at(-4, 0)) && !onPath(hyperbola, at(0, 0)));
  assert.equal(runs(hyperbola).length, 2, "two branches");
  // A path: an ellipse, with arrowheads the way it is traced.
  const path = draw({ plane: [[-4, 4], [-4, 4]], curves: [{ x: "3 cos(t)", y: "2 sin(t)", t: [0, "2π"], arrows: true }] });
  const on = placeIn(path, [[-4, 4], [-4, 4]]);
  for (const [x, y] of [[3, 0], [0, 2], [-3, 0], [0, -2]]) { assert.ok(onPath(graphs(path)[0], on(x, y)), "through " + [x, y]); }
  assert.equal(all(path, "polygon", "graph-head").length, 2);
  // A polar curve on x and y axes: r = 2 + 2 cos θ reaches (4, 0) and passes through the origin.
  const polar = draw({ plane: spans, curves: [{ r: "2 + 2 cos(θ)" }, { r: "theta/2", theta: [0, "2π"], dashed: true }] });
  assert.ok(onPath(graphs(polar)[0], at(4, 0)) && onPath(graphs(polar)[0], at(0, 0)) && onPath(graphs(polar)[0], at(0, 2)));
  assert.ok(onPath(all(polar, "path", "graph dashed")[0].d, at(-Math.PI / 2, 0)), "r = θ/2 is at (-π/2, 0) when θ is π");
});

test("an expression the engine cannot read draws nothing, and the rest of the picture is still drawn", () => {
  for (const curve of [{ fn: "2x + (3" }, { fn: "kx" }, { relation: "x^2 + = 9" }, { x: "t +", y: "t", t: [0, 1] }, { r: "2 +" }]) {
    const plane = draw({ plane: [[-5, 5], [-5, 5]], curves: [curve], points: [[1, 2, "A"]] });
    assert.equal(graphs(plane).length, 0, JSON.stringify(curve));
    assert.ok(texts(plane).includes("A") && all(plane, "line", "axis").length === 2);
  }
  assert.doesNotThrow(() => draw({ plane: [[-5, 5], [-5, 5]], shade: [{ where: ["y <"] }], slope_field: "x -", rectangles: { fn: "(", from: 0, to: 2, count: 2 } }));
  assert.doesNotThrow(() => draw({ sign_chart: "x +", at: [1] }));
});

test("points, segments, rays and lines say how each is drawn after its numbers", () => {
  const spans = [[-5, 5], [-5, 5]];
  const plane = draw({ plane: spans, rays: [[1, 2, 4, 4, "open"]], segments: [[-4, -2, 1, 2, "closed", "open"], [0, 0, 3, -2, "arrow", "v"], [-4, 4, -1, 4, "dashed"]], points: [[1, 3, "open"], [2, 1, "B"]] });
  const at = placeIn(plane, spans);
  const hollow = all(plane, "circle", "point open").map((dot) => [number(dot.cx), number(dot.cy)]);
  const dotAt = (list, x, y) => list.some((dot) => near(dot[0], at(x, y)[0]) && near(dot[1], at(x, y)[1]));
  assert.ok(dotAt(hollow, 1, 2) && dotAt(hollow, 1, 3), "the ray starts at a hollow dot, the segment ends at one, and a point can be hollow");
  assert.equal(hollow.length, 3);
  const filled = all(plane, "circle", "point").filter((dot) => !dot.class.includes("open")).map((dot) => [number(dot.cx), number(dot.cy)]);
  assert.ok(dotAt(filled, -4, -2) && dotAt(filled, 2, 1));
  assert.ok(texts(plane).includes("v") && texts(plane).includes("B"));
  assert.equal(all(plane, "line", "dashed").length, 1);
  // A vector has its arrowhead at its second point, and a ray one where it leaves the plane.
  const heads = (css) => all(plane, "polygon", css).map((head) => head.points.split(" ")[0].split(",").map(Number));
  assert.ok(heads("arrow").some((tip) => near(tip[0], at(3, -2)[0]) && near(tip[1], at(3, -2)[1])));
  assert.ok(heads("graph-head").some((tip) => near(tip[0], at(5, 0)[0], 1) && near(tip[1], at(5, 14 / 3)[1], 1)), "the ray through (1, 2) and (4, 4) leaves at x = 5");
});

test("a region is shaded where every inequality holds, with a dashed edge for < and >", () => {
  const spans = [[-5, 5], [-5, 5]];
  const plane = draw({ plane: spans, shade: [{ where: ["y <= 2x + 1", "y > -x"] }] });
  const at = placeIn(plane, spans), [region] = all(plane, "path", "region");
  // Inside the region is inside the shape, by an even-odd crossing count of a level line to the right.
  const inside = (place) => runs(region.d).reduce((count, run) => count + run.filter((b, n) => {
    const a = run[(n + run.length - 1) % run.length];
    return (a[1] > place[1]) !== (b[1] > place[1]) && place[0] < a[0] + (place[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
  }).length, 0) % 2 === 1;
  assert.ok(inside(at(3, 1)) && inside(at(4, -3)) && inside(at(1, 2)), "where both hold");
  assert.ok(!inside(at(-3, 0)) && !inside(at(0, 4)) && !inside(at(-1, -3)), "and not where one fails");
  assert.equal(all(plane, "path", "graph").filter((path) => !path.class.includes("dashed")).length, 1, "the edge of ≤ is solid");
  assert.equal(all(plane, "path", "graph dashed").length, 1, "the edge of > is dashed");
  assert.equal(graphs(draw({ plane: spans, shade: [{ where: ["x^2 + y^2 < 4"], edges: false }] })).length, 0, "edges = false draws none");
  // Between two graphs from one x to another, with its two upright sides.
  const between = draw({ plane: [[0, 4], [0, 8]], curves: [{ fn: "x^2/2" }], shade: [{ between: ["x^2/2", 0], from: 1, to: 3 }] });
  const on = placeIn(between, [[0, 4], [0, 8]]), xs = runs(all(between, "path", "region")[0].d).flat().map(([x]) => x);
  assert.ok(near(Math.min(...xs), on(1, 0)[0]) && near(Math.max(...xs), on(3, 0)[0]));
  // With no ends given, it is the region the two graphs close in: here from (1 - √5)/2 to (1 + √5)/2.
  const wide = [[-2, 3], [-1, 4]], across = (figure) => runs(all(draw(figure), "path", "region")[0].d).flat().map(([x]) => x);
  const closed = across({ plane: wide, shade: [{ between: ["x^2", "x + 1"] }] }), put = placeIn(draw({ plane: wide }), wide);
  assert.ok(near(Math.min(...closed), put((1 - Math.sqrt(5)) / 2, 0)[0], 0.2) && near(Math.max(...closed), put((1 + Math.sqrt(5)) / 2, 0)[0], 0.2), [Math.min(...closed), Math.max(...closed)].join(" "));
  // Graphs that cross once or never, or where one only jumps past the other, are shaded across the whole plane.
  for (const pair of [["x^2 + 2", "x"], ["x", "1"], ["1/x", "0"]]) {
    const xs = across({ plane: [[-3, 3], [-3, 3]], shade: [{ between: pair }] }), on = placeIn(draw({ plane: [[-3, 3], [-3, 3]] }), [[-3, 3], [-3, 3]]);
    assert.ok(near(Math.min(...xs), on(-3, 0)[0], 0.5) && near(Math.max(...xs), on(3, 0)[0], 0.5), pair.join(" and "));
  }
});

test("rectangles under a graph are as tall as the function at the side the pack names", () => {
  const spans = [[0, 4], [0, 8]];
  const heights = (how) => {
    const plane = draw({ plane: spans, rectangles: { fn: "x^2/2", from: 0, to: 4, count: 4, at: how } }), at = placeIn(plane, spans);
    return all(plane, "polygon", "slab").map((slab) => slab.points.split(" ").map((p) => p.split(",").map(Number))).map((corners) =>
      [corners[1][1], corners[2][1]].map((y) => Math.round((at(0, 0)[1] - y) / (at(0, 0)[1] - at(0, 1)[1]) * 100) / 100));
  };
  assert.deepEqual(heights("left"), [[0, 0], [0.5, 0.5], [2, 2], [4.5, 4.5]]);
  assert.deepEqual(heights("right"), [[0.5, 0.5], [2, 2], [4.5, 4.5], [8, 8]]);
  assert.deepEqual(heights("middle"), [[0.13, 0.13], [1.13, 1.13], [3.13, 3.13], [6.13, 6.13]]);
  assert.deepEqual(heights("trapezoid"), [[0, 0.5], [0.5, 2], [2, 4.5], [4.5, 8]]);
});

test("a slope field has a mark at every crossing of the grid, as steep as the expression is there", () => {
  const spans = [[-3, 3], [-3, 3]];
  const plane = draw({ plane: spans, slope_field: "x - y" }), at = placeIn(plane, spans);
  const marks = all(plane, "path", "slope")[0].d.split("M").filter(Boolean).map((mark) => mark.match(/-?[\d.]+/g).map(Number));
  assert.equal(marks.length, 49);
  const markAt = (x, y) => marks.find((m) => near((m[0] + m[2]) / 2, at(x, y)[0]) && near((m[1] + m[3]) / 2, at(x, y)[1]));
  const steep = (m) => -(m[3] - m[1]) / (m[2] - m[0]);
  assert.ok(near(steep(markAt(1, 1)), 0, 0.01) && near(steep(markAt(2, 1)), 1, 0.01) && near(steep(markAt(0, 2)), -2, 0.01) && near(steep(markAt(3, -3)), 6, 0.05));
  assert.equal(all(draw({ plane: spans, slope_field: "dy/dx = x/y" }), "path", "slope")[0].d.split("M").filter(Boolean).length, 49 - 1, "no mark where the slope is 0/0, and an upright one where it has no end");
});

test("an axis can count in powers of ten, in fractions or far past a thousand", () => {
  const log = draw({ plane: [[0, 5], [1, 1000]], scale: ["linear", "log"], curves: [{ fn: "4^x" }] });
  for (const label of ["1", "10", "100", "1000"]) { assert.ok(texts(log).includes(label), label); }
  assert.equal(all(log, "line", "grid fine").length, 3 * 8, "lines at 2 to 9 in each power of ten");
  const [curve] = runs(graphs(log)[0]);
  const [a, b] = [curve[0], curve[curve.length - 1]];
  assert.ok(curve.every((p) => farFrom(p, a, b) < 0.3), "an exponential is a straight line there");
  const both = draw({ plane: [["0.01", 100], ["0.1", 1000]], scale: ["log", "log"], points: [[1, 10, "A"]] });
  for (const label of ["0.01", "0.1", "1", "100", "1000"]) { assert.ok(texts(both).includes(label), label); }
  const halves = draw({ plane: [[0, 2], [0, 2]], step: ["1/2", "1/2"], points: [["1/2", "3/2", "P"]] });
  assert.ok(texts(halves).includes("1/2") && texts(halves).includes("1 1/2"));
  const far = draw({ plane: [[1990, 2030], [0, 500000]], step: [5, 50000], axes: ["Year", "People"] });
  for (const label of ["1990", "2030", "500,000"]) { assert.ok(texts(far).includes(label), label); }
});

test("a polar grid has a ring for every step and a spoke at every angle, and takes points and curves by r and θ", () => {
  const grid = draw({ polar: 5, points: [[3, "2π/3", "A"], [2, "45°", "open"]], curves: [{ r: "2 + 2 cos(θ)" }] });
  const rings = all(grid, "circle", "grid").map((ring) => number(ring.r)).sort((a, b) => a - b);
  assert.equal(rings.length, 5);
  const unit = rings[0];
  assert.ok(rings.every((ring, n) => near(ring, (n + 1) * unit)));
  assert.equal(all(grid, "line", "grid").length, 12, "a spoke every π/6");
  for (const label of ["0", "π/6", "π/2", "π", "3π/2", "11π/6", "1", "5", "A"]) { assert.ok(texts(grid).includes(label), label); }
  const [dot] = all(grid, "circle", "point").filter((d) => !d.class.includes("open"));
  assert.ok(near(number(dot.cx), 3 * unit * Math.cos(2 * Math.PI / 3)) && near(number(dot.cy), -3 * unit * Math.sin(2 * Math.PI / 3)));
  assert.equal(all(grid, "circle", "point open").length, 1);
  assert.ok(onPath(graphs(grid)[0], [4 * unit, 0]) && onPath(graphs(grid)[0], [0, -2 * unit]));
  const degrees = draw({ polar: 8, step: 2, spokes: 8, angles: "degrees" });
  assert.equal(all(degrees, "circle", "grid").length, 4);
  assert.equal(all(degrees, "line", "grid").length, 8);
  for (const label of ["0°", "45°", "270°", "2", "8"]) { assert.ok(texts(degrees).includes(label), label); }
  assert.ok(!texts(draw({ polar: 5, angles: "none" })).some((label) => /π|°/.test(label)));
});

test("a unit circle shows an angle from the x axis, and on a key the point's exact numbers and its triangle", () => {
  const sheet = draw({ unit_circle: "7π/6" });
  assert.ok(texts(sheet).includes("7π/6") && !texts(sheet).some((label) => label.includes("(")), "the angle, and no coordinates unless asked");
  assert.equal(all(sheet, "circle", "stroke").length, 1);
  const reach = number(all(sheet, "circle", "stroke")[0].r), [dot] = all(sheet, "circle", "point");
  assert.ok(near(number(dot.cx), reach * Math.cos(7 * Math.PI / 6)) && near(number(dot.cy), -reach * Math.sin(7 * Math.PI / 6)));
  const key = draw({ unit_circle: "150°", coordinates: true, triangle: true, name: "P" });
  assert.ok(texts(key).includes("P (-√3/2, 1/2)") && texts(key).includes("150°"));
  assert.equal(all(key, "line", "stroke dashed").length, 1, "the line from the point straight to the x axis");
  assert.equal(all(key, "path", "corner").length, 1, "and its right angle");
  const chart = draw({ unit_circle: ["0°", "30°", "45°", "60°", "90°", "180°", "270°"], coordinates: true });
  assert.equal(all(chart, "circle", "point").length, 7);
  for (const label of ["30°  (√3/2, 1/2)", "45°  (√2/2, √2/2)", "90°  (0, 1)", "180°  (-1, 0)", "270°  (0, -1)"]) { assert.ok(texts(chart).includes(label), label); }
});

test("a normal curve is marked at the mean and at each standard deviation, and shades the regions the pack names", () => {
  const curve = draw({ normal_curve: [70, 4], shade: [[74, 78, "13.5%"]] });
  for (const label of ["58", "62", "66", "70", "74", "78", "82", "13.5%"]) { assert.ok(texts(curve).includes(label), label); }
  const ticks = all(curve, "line", "tick").map((tick) => number(tick.x1)).sort((a, b) => a - b), unit = ticks[4] - ticks[3];
  assert.equal(ticks.length, 7);
  const xs = runs(all(curve, "path", "region")[0].d).flat().map(([x]) => x);
  assert.ok(near(Math.min(...xs), unit) && near(Math.max(...xs), 2 * unit), "from one to two standard deviations above the mean");
  // The bell is highest at the mean, and a third as high, near enough, one and a half deviations out.
  const bell = runs(graphs(curve)[0])[0], top = Math.min(...bell.map(([, y]) => y));
  assert.ok(near(bell.find(([, y]) => y === top)[0], 0, 3));
  const z = draw({ normal_curve: [0, 1], labels: "z", shade: [["-inf", "-1.5"]], title: "z-scores" });
  for (const label of ["-3", "0", "3", "z-scores"]) { assert.ok(texts(z).includes(label), label); }
  const tail = runs(all(z, "path", "region")[0].d).flat().map(([x]) => x);
  assert.ok(near(Math.max(...tail), -1.5 * unit) && Math.min(...tail) < -3.4 * unit, "a tail runs out to the end of the line");
  assert.equal(all(draw({ normal_curve: [100, 15], shade: [[85, 115], [130, "inf"]] }), "path", "region").length, 2);
  assert.ok(texts(draw({ normal_curve: ["3.2", "0.4"], shade: [["2.9", "3.5"]] })).includes("2.9"), "an end between two marks is written under the line");
});

test("a sign chart writes the sign the kit works out over each stretch, and can leave the signs for the student", () => {
  const chart = draw({ sign_chart: "3x^2 - 6x - 9", at: [-1, 3], name: "f′(x)", arrows: true });
  const signs = [...chart.matchAll(/<text class="sign"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(signs, ["+", "−", "+"]);
  for (const label of ["-1", "3", "f′(x)"]) { assert.ok(texts(chart).includes(label), label); }
  assert.equal(texts(chart).filter((label) => label === "0").length, 2, "zero at each of the two numbers");
  // Rising, falling, rising: an arrow under each stretch.
  const arrows = all(chart, "line", "stroke").map((line) => Math.sign(number(line.y1) - number(line.y2)));
  assert.deepEqual(arrows, [1, -1, 1]);
  const blank = draw({ sign_chart: "3x^2 - 6x - 9", at: [-1, 3], name: "f′(x)", signs: false });
  assert.ok(!/class="sign"/.test(blank) && !texts(blank).includes("0") && texts(blank).includes("3"));
  const rational = draw({ sign_chart: "(x - 2)/(x + 1)", at: [-1, 2] });
  assert.equal(all(rational, "circle", "point open").length, 1, "a hollow dot where it has no value");
  assert.equal(texts(rational).filter((label) => label === "0").length, 1);
  const stretch = draw({ sign_chart: "cos(x)", at: ["π/2", "3π/2"], from: 0, to: "2π" });
  for (const label of ["0", "π/2", "3π/2", "2π"]) { assert.ok(texts(stretch).includes(label), label); }
  assert.equal(all(stretch, "polygon", "arrow").length, 0, "a line with two ends has no arrowheads");
});

test("a line graph sets a dot over each name at its height on the scale, and joins them in turn", () => {
  const graph = draw({ line_graph: [["Jan", 12], ["Feb", 15], ["Mar", 9], ["Apr", 18]], step: 3, title: "Price ($)", axes: ["Month", "Dollars"] });
  for (const label of ["Jan", "Apr", "0", "3", "18", "Price ($)", "Month"]) { assert.ok(texts(graph).includes(label), label); }
  const dots = all(graph, "circle", "point").map((dot) => [number(dot.cx), number(dot.cy)]);
  const rise = -dots[0][1] / 12;
  assert.deepEqual(dots.map((dot) => Math.round(-dot[1] / rise)), [12, 15, 9, 18]);
  assert.deepEqual(runs(graphs(graph)[0])[0].map(([x, y]) => [Math.round(x), Math.round(y)]), dots.map(([x, y]) => [Math.round(x), Math.round(y)]));
  assert.equal(all(graph, "path", "gap").length, 0, "no break in a scale that starts at 0");
  // Two lines on a scale that starts above 0: a legend, a dashed second line with hollow dots, and the break marked.
  const two = draw({ line_graph: [["2019", 520, 505], ["2020", 540, 515], ["2021", 535, 530]], from: 500, step: 10, top: 550, legend: ["North", "South"] });
  for (const label of ["500", "550", "North", "South"]) { assert.ok(texts(two).includes(label), label); }
  assert.ok(!texts(two).includes("0"));
  assert.equal(all(two, "path", "gap").length, 1);
  assert.equal(all(two, "path", "graph dashed").length, 2, "the second line, and its sample in the legend");
  assert.equal(all(two, "circle", "point open").length, 4);
  // A value left for the student breaks the line.
  const gap = draw({ line_graph: [["Mon", "2.5"], ["Tue", "3.25"], ["Wed", ""], ["Thu", "1.75"], ["Fri", 4]], step: "0.5", top: 4 });
  assert.equal(all(gap, "circle", "point").length, 4);
  assert.equal(runs(graphs(gap)[0]).length, 2);
  assert.ok(texts(gap).includes("0.5") && texts(gap).includes("3.5"));
});

test("a bar graph can start its scale above 0, with the break marked, and stand for large numbers", () => {
  const graph = draw({ bar_graph: [["2020", 520], ["2021", 540]], from: 500, step: 10, top: 550, title: "Tickets sold" });
  for (const label of ["500", "510", "550"]) { assert.ok(texts(graph).includes(label), label); }
  assert.ok(!texts(graph).includes("0"));
  assert.equal(all(graph, "path", "gap").length, 1);
  const bars = all(graph, "rect", "column").map((bar) => number(bar.height));
  assert.ok(near(bars[1] / bars[0], 2, 0.01), "the bars are as tall as what is above 500: 40 and 20");
  assert.equal(all(draw({ bar_graph: [["2020", 520], ["2021", 540]], step: 100 }), "path", "gap").length, 0);
  const large = draw({ bar_graph: [["a", 250000], ["b", 400000]], step: 100000 });
  assert.ok(texts(large).includes("400,000") && all(large, "rect", "column").length === 2);
});

test("axes in space find a point by dashed lines to the floor and to two axes, and draw a vector as an arrow", () => {
  const space = draw({ space: [4, 5, 4], points: [[2, 3, 4, "P"]], segments: [[0, 0, 0, 3, 4, 2, "arrow", "v"]] });
  for (const label of ["x", "y", "z", "P", "v", "1", "5"]) { assert.ok(texts(space).includes(label), label); }
  assert.equal(all(space, "line", "axis").length, 3);
  assert.equal(all(space, "line", "hidden").length, 3, "down to the floor, and across to the x axis and to the y axis");
  assert.equal(all(space, "polygon", "graph-head").length, 1);
  // y runs to the right and z up; x comes towards the reader, down and to the left.
  const [dot] = all(space, "circle", "point"), unit = number(all(space, "line", "tick")[1].x1) - number(all(space, "line", "tick")[0].x1);
  assert.ok(number(dot.cx) > 0 && number(dot.cy) < 0);
  assert.ok(unit !== 0);
  const flat = draw({ space: [3, 3, 3], points: [[0, 2, 0, "Q"]] });
  assert.equal(all(flat, "line", "hidden").length, 0, "a point on an axis needs no lines to find it");
});

test("a graph among the things to pick from is drawn smaller, so that two stand side by side", () => {
  const planes = ["x^2 - 2", "2 - x^2", "x^2 + 2", "(x - 2)^2"].map((fn) => ({ plane: [[-4, 4], [-4, 4]], curves: [{ fn }] }));
  const pick = draw({ pick: planes });
  const groups = [...pick.matchAll(/<g transform="translate\((-?[\d.]+) (-?[\d.]+)\) scale\(([\d.]+)\)">/g)].map((m) => m.slice(1).map(Number));
  assert.equal(groups.length, 4);
  assert.ok(groups.every((group) => group[2] < 1 && group[2] > 0.6), "each a little smaller than on its own");
  assert.equal(new Set(groups.map((group) => Math.round(group[1]))).size, 2, "in two rows");
  assert.equal(new Set(groups.map((group) => Math.round(group[0]))).size, 2, "of two");
  assert.equal(graphs(pick).length, 4);
  // On the key the one that is the answer is circled.
  assert.equal(all(draw({ pick: planes }, "3"), "ellipse", "ring").length, 1);
  // A small picture that has always stood inside another is drawn at its own size, as before.
  assert.ok(!/scale\(/.test(draw({ pick: [{ objects: 3, as: "frog" }, { ten_frame: 7 }] })));
});

test("the engine says which expression of a picture it cannot read, and which draws nothing on its plane", () => {
  const notes = (figure) => Plot.notes(figure, "The worksheet's picture");
  assert.deepEqual(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ fn: "2 sin(x)" }, { relation: "x^2 + y^2 = 9" }, { x: "3 cos(t)", y: "2 sin(t)", t: [0, "2π"] }, { r: "2 + 2 cos(θ)" }, { poly: [1, 2] }],
    shade: [{ where: ["y <= 2x + 1", "y > -x"] }, { between: ["x", "x^2"], from: 0, to: 1 }], rectangles: { fn: "x^2", from: 0, to: 2, count: 4 }, slope_field: "x - y" }), []);
  assert.deepEqual(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ fn: "2x + (3" }] }), ['The worksheet\'s picture draws a curve from "2x + (3", and it cannot be read as math.']);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ fn: "ax + b" }] })[0], /it has the letter a, and what is drawn here is written with x alone/);
  assert.deepEqual(notes({ plane: [[0, 4], [0, 8]], curves: [{ fn: "x^2 + 40" }] }),
    ['The worksheet\'s picture draws a curve from "x^2 + 40", and none of it lies on the plane, which runs from 0 to 4 across and from 0 to 8 up.']);
  assert.match(notes({ plane: [[0, 4], [0, 8]], curves: [{ fn: "x", from: 6, to: 9 }] })[0], /none of it lies on the plane/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ relation: "x^2 + y^2 = 400" }] })[0], /none of it lies on the plane/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ relation: "y > x" }] })[0], /a relation is one equation in x and y/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ r: "9 + cos(θ)" }] })[0], /draws a polar curve from "9 \+ cos\(θ\)", and none of it lies on the plane/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], shade: [{ where: ["y > 9"] }] })[0], /shades where y > 9, and that is nowhere on the plane/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], shade: [{ between: ["x", "x +"] }] })[0], /draws the edge of a shaded region from "x \+", and it cannot be read as math/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], curves: [{ fn: "x", from: "a + 1" }] })[0], /has from = "a \+ 1", and it is not a number the kit can read/);
  assert.match(notes({ plane: [[-5, 5], [-5, 5]], slope_field: "x - " })[0], /draws a slope field from "x - ", and it cannot be read as math/);
  assert.match(notes({ polar: 3, curves: [{ r: "5 + cos(θ)" }] })[0], /none of it lies on the grid, which reaches 3/);
  assert.match(notes({ sign_chart: "x^2 - 4", at: [2] })[0], /charts the sign of "x\^2 - 4", and it changes sign near -?[\d.]+, before 2\. A sign chart is cut at every number/);
  assert.deepEqual(notes({ sign_chart: "x^2 - 4", at: [-2, 2] }), []);
  // Exact sign-chart completeness checks: narrow roots, even zeros, zero polynomial, constants, holes, asymptotes, and unsupported expressions.
  const signCases = [
    { figure: { sign_chart: "(x-1)*(x-1001/1000)*(x+2)", at: ["-2", "1"] }, pattern: /1\.001/ },
    { figure: { sign_chart: "(x-1)*(x-1001/1000)*(x+2)", at: ["-2", "1", "1001/1000"] }, empty: true },
    { figure: { sign_chart: "(x-3)^2", at: [] }, pattern: /it is zero at 3/ },
    { figure: { sign_chart: "0", at: [] }, pattern: /zero everywhere/ },
    { figure: { sign_chart: "5", at: [] }, empty: true },
    { figure: { sign_chart: "-3", at: [] }, empty: true },
    { figure: { sign_chart: "(x^2 - 1)/(x - 1)", at: ["-1"] }, pattern: /it has no value at 1/ },
    { figure: { sign_chart: "(x^2 - 1)/(x - 1)", at: ["-1", "1"] }, empty: true },
    { figure: { sign_chart: "1/(x - 2)^2", at: [] }, pattern: /it has no value at 2/ },
    { figure: { sign_chart: "1/(x - 2)^2", at: ["2"] }, empty: true },
    { figure: { sign_chart: "sin(x)", at: [] }, pattern: /cannot be verified completely/ },
    { figure: { sign_chart: "tan(x)", at: [], from: 0, to: "π" }, pattern: /cannot be verified completely/ },
  ];
  for (const c of signCases) {
    const got = notes(c.figure);
    if (c.empty) {
      assert.deepEqual(got, [], JSON.stringify(c.figure));
    } else {
      assert.equal(got.length, 1, JSON.stringify(c.figure));
      assert.match(got[0], c.pattern, JSON.stringify(c.figure));
    }
  }
  assert.equal(Plot.signs("sin(x)", []).confirmed, false);
  assert.equal(Plot.signs("(x-1)*(x-1001/1000)*(x+2)", ["-2", "1", "1001/1000"]).confirmed, true);
  // The pictures inside a pick or a match are read too.
  assert.match(notes({ pick: [{ plane: [[-4, 4], [-4, 4]], curves: [{ fn: "x^2" }] }, { plane: [[-4, 4], [-4, 4]], curves: [{ fn: "x^" }] }] })[0], /draws a curve from "x\^", and it cannot be read as math/);
  assert.deepEqual(notes({ objects: 7 }), []);
});

test("every new kind of picture is one a pack can ask for, in the order the pack file lists them", () => {
  assert.deepEqual(Figures.KINDS.slice(-39, -33), ["line_graph", "polar", "unit_circle", "normal_curve", "sign_chart", "space"]);
  for (const figure of [{ line_graph: [["a", 1], ["b", 2]] }, { polar: 3 }, { unit_circle: "30°" }, { normal_curve: [0, 1] }, { sign_chart: "x", at: [0] }, { space: [2, 2, 2] }]) {
    assert.match(draw(figure), /^<svg class="figure figure-\w+" viewBox="[-\d. ]+" width="[\d.]+in" role="img" aria-label="[^"]+">[\s\S]*<\/svg>$/);
  }
});

test("the numbers and the names on a plane keep off one another, the points and the curves", () => {
  const words = (html) => [...html.matchAll(/<text class="small" x="([-\d.]+)" y="([-\d.]+)">([^<]*)</g)].map((m) => ({ x: +m[1], y: +m[2], text: m[3] }));
  // Squares too narrow for every number: every second one, across and up, and the 0 by itself.
  const narrow = words(draw({ plane: [[-8, 8], [-8, 8]] }));
  assert.deepEqual([...new Set(narrow.map((one) => one.text))].sort((a, b) => a - b), ["-8", "-6", "-4", "-2", "0", "2", "4", "6", "8"]);
  for (const a of narrow) { for (const b of narrow) { assert.ok(a === b || Math.abs(a.x - b.x) >= 9 || Math.abs(a.y - b.y) >= 9, a.text + " and " + b.text); } }
  // A wide plane keeps every number, where it always was.
  assert.equal(words(draw({ plane: [[0, 10], [0, 10]] })).length, 21);
  // A circle through 5 and -5: neither number is on it.
  const round = draw({ plane: [[-6, 6], [-6, 6]], curves: [{ relation: "x^2 + y^2 = 25" }] });
  const five = words(round).filter((one) => one.text === "5" || one.text === "-5"), on = graphs(round)[0];
  assert.equal(five.length, 4);
  for (const one of five) { assert.ok(!onPath(on, [one.x, one.y - 4.5], 3), one.text + " is clear of the circle"); }
  // The name of a point where two lines cross is off both of them.
  const crossed = draw({ plane: [[-5, 5], [-5, 5]], lines: [[0, 2, 1, 3], [0, 0, 1, 3]], points: [[1, 3, "(1, 3)"]] });
  const name = /<text x="([-\d.]+)" y="([-\d.]+)">\(1, 3\)/.exec(crossed).slice(1).map(Number), lines = all(crossed, "line", "graph");
  for (const line of lines) { assert.ok(farFrom([name[0], name[1] - 5], [+line.x1, +line.y1], [+line.x2, +line.y2]) > 5); }
});

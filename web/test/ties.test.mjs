// The words a student reads, the picture beside them and the code that checks the answer are about one problem.
// Each test holds a way they once came apart with nothing said, and what the tie must still let through.
// The answers are worked out by the math engine, and the pictures are read by the code that draws them, as a page is
// checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { K, wasm, checkPack, checkDrawn as checked, said } from "./helpers.mjs";

function runDsl(problem) {
  return said(checked({ checker: "dsl", problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] })[0]);
}

/* ---------- the key's picture and the answer ---------- */

const LINE = { line: [-5, 5], labels: "all" };
const PLANE = { plane: [[-5, 5], [-5, 5]] };

test("a generated ray can be checked before expansion and detects a removed key afterwards", () => {
  const problem = { id: "g", level: "practice", math: { operation: "isolate", statement: "5/6<=-2/3*x", graph: true } };
  const pack = { checker: "dsl", problem: [problem] };
  assert.equal(said(checked(pack)[0]), "ok");
  Object.assign(problem, wasm.checkPackJson(pack).results[0].lesson);
  const result = checkPack(pack);
  assert.deepEqual(K.drawnChecks(pack, result), []);
  delete problem.key_figure;
  assert.match(K.drawnChecks(pack, result)[0].notes.join(" "), /shading changed/);
});

test("checked number-line unions preserve open gaps and bind the rows actually drawn", () => {
  const problem = { id: "u", level: "practice", text: { en: "Graph the interval from -2 inclusive to 3 exclusive." },
    answer: "[-2, 3)", show_as: "math", check: 'Interval(0 - 2, 1 + 2, "[)")', figure: LINE,
    key_figure: { ...LINE, shade: [[0, 3, "closed", "open"], [-2, 0, "closed", "open"]] } };
  const pack = { checker: "dsl", problem: [problem] };
  const result = checkPack(pack);
  assert.equal(result[0].ok, true);
  assert.deepEqual(K.drawnChecks(pack, result), []);
  problem.key_figure.shade[0][2] = "open";
  assert.match(K.drawnChecks(pack, result)[0].notes.join(" "), /shading changed/);
  assert.match(checkPack(pack)[0].notes.join(" "), /key_figure shades/);
});

test("a ray shaded on the key is the inequality that is the answer", () => {
  // The engine refuses a key ray that is not the answer, and the page says what it shades.
  const solve = { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", check: 'P("x").mul(2).where(">", 6)', figure: LINE };
  assert.match(runDsl({ ...solve, key_figure: { ...LINE, shade: [[3, "left", "closed"]] } }), /key_figure shades x ≤ 3, and the answer is x > 3\. The key's picture has to show the answer/);
  assert.match(runDsl({ ...solve, key_figure: { ...LINE, shade: [[3, "right"]] } }), /key_figure shades x ≥ 3, and the answer is x > 3/);
  assert.match(runDsl({ ...solve, key_figure: { ...LINE, shade: [[4, "right", "open"]] } }), /key_figure shades x > 4, and the answer is x > 3/);
  // The ray that is the answer is vouched for by the answer: its 3 is not a number nothing checked.
  assert.equal(runDsl({ ...solve, key_figure: { ...LINE, shade: [[3, "right", "open"]] } }), "ok");
  // Two rays, and a stretch between two numbers.
  const outside = { text: "Solve \\(x^2 > 4\\) and graph it.", answer: "x < -2 \\text{ or } x > 2", show_as: "math", check: 'P("x").pow(2).where(">", 4)', figure: LINE };
  assert.equal(runDsl({ ...outside, key_figure: { ...LINE, shade: [[-2, "left", "open"], [2, "right", "open"]] } }), "ok");
  assert.match(runDsl({ ...outside, key_figure: { ...LINE, shade: [[-2, 2, "open", "open"]] } }), /key_figure shades -2 < x < 2, and the answer is x < -2 or x > 2/);
  // Every number: the whole line is shaded, and a ray is not the answer.
  const every = { text: "Solve \\(x^2 + 1 > 0\\) and graph it.", answer: "all real numbers", show_as: "math", check: 'P("x").pow(2).add(1).where(">", 0)', figure: LINE };
  assert.equal(runDsl({ ...every, key_figure: { ...LINE, shade: [["all"]] } }), "ok");
  assert.match(runDsl({ ...every, key_figure: { ...LINE, shade: [[0, "right"]] } }), /key_figure shades x ≥ 0, and the answer is every number\./);
  assert.match(runDsl({ ...solve, key_figure: { ...LINE, shade: [["all"]] } }), /key_figure shades every number, and the answer is x > 3\./);
  // Bare Interval(...) (no .of("x")) and empty region ("no solution") also validate through Rust's worked result.
  const iv = { text: "Graph \\(-2 \\le x < 3\\).", answer: "[-2, 3)", show_as: "math", check: 'Interval(0 - 2, 1 + 2, "[)")', figure: LINE };
  assert.equal(runDsl({ ...iv, key_figure: { ...LINE, shade: [[-2, 3, "closed", "open"]] } }), "ok");
  assert.match(runDsl({ ...iv, key_figure: { ...LINE, shade: [[-2, 3, "open", "closed"]] } }), /key_figure shades -2 < x ≤ 3, and the answer is -2 ≤ x < 3/);
  const empty = { text: "Solve \\(x^2 + 1 < 0\\).", answer: "no solution", show_as: "math", check: 'P("x").pow(2).add(1).where("<", 0)', figure: LINE };
  assert.match(runDsl({ ...empty, key_figure: { ...LINE, shade: [[0, "right"]] } }), /key_figure shades x ≥ 0, and the answer is no number\./);
  // Isolated linear comparison (as isolate() emits) validates key_figure.shade in Rust.
  const iso = { text: "Solve \\(5/6 \\le -2/3x\\).", answer: "x ≤ -5/4", show_as: "math", check: 'isolate("5/6 <= -2/3x")', figure: LINE };
  // The native checker must reject a reversed ray even without the drawing layer.
  const nativeRay = (direction) => wasm.checkPackJson({ checker: "dsl", problem: [
    { ...iso, id: "ray", level: "practice", text: { en: iso.text },
      key_figure: { ...LINE, shade: [["-5/4", direction, "closed"]] } }
  ] });
  assert.equal(nativeRay("left").ok, true);
  assert.match(nativeRay("right").results[0].errors.join(" "), /key_figure shades x ≥ -5\/4, and the answer is x ≤ -5\/4/);
  assert.equal(runDsl({ ...iso, key_figure: { ...LINE, shade: [["-5/4", "left", "closed"]] } }), "ok");
  assert.match(runDsl({ ...iso, key_figure: { ...LINE, shade: [["-5/4", "right", "open"]] } }), /key_figure shades x > -5\/4, and the answer is x ≤ -5\/4/);
  // The worksheet's own ray, where the problem asks which inequality it shows, is read by the check or asked about.
  const shown = { text: "Which inequality does the number line show?", answer: "x > 3", show_as: "math", figure: { ...LINE, shade: [[3, "left", "open"]] } };
  assert.match(runDsl({ ...shown, check: 'Interval(3, "inf", "()").of("x")' }), /^look: .*The worksheet's picture shades x < 3, and the answer is x > 3\. If the picture is the inequality the problem is about, the check reads it: figure\.shade/);
  assert.equal(runDsl({ ...shown, answer: "x < 3", check: 'let ray = figure.shade[0]\nif ray[1] == "left" { Interval("-inf", ray[0], "()").of("x") } else { Interval(ray[0], "inf", "()").of("x") }' }), "ok");
});

test("a point the key plots and the lines it draws to find it are the answer's", () => {
  const meet = { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)", figure: PLANE };
  assert.equal(runDsl({ ...meet, key_figure: { ...PLANE, points: [[2, 5, "{}"]] } }), "key_figure plots (2, 5), and the answer is (1, 3). The key's picture has to show the answer: plot the point where the answer is.");
  assert.match(runDsl({ ...meet, key_figure: { ...PLANE, points: [[3, 1]] } }), /^key_figure plots \(3, 1\), and the answer is \(1, 3\)/);
  assert.equal(runDsl({ ...meet, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 3]] } }), "ok");
  assert.equal(runDsl({ ...meet, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 2]] } }), "key_figure draws a line through (0, 0) and (1, 2), which does not pass through the answer, (1, 3).");
  // A point the worksheet had already is not one the key plots.
  assert.equal(runDsl({ ...meet, figure: { ...PLANE, points: [[0, 2, "A"]] }, key_figure: { ...PLANE, points: [[0, 2, "A"], [1, 3, "{}"]] } }), "ok");
});

test("the corners of a figure moved, plotted or joined on the key, are the points that are the answer", () => {
  const triangle = [[1, 1, 4, 1], [4, 1, 1, 3], [1, 3, 1, 1]];
  const flip = { text: "Reflect the triangle with corners (1, 1), (4, 1) and (1, 3) across the y-axis. Give its corners.", answer: "(-1, 1), (-4, 1), (-1, 3)", show_as: "math",
    check: 'map([[1, 1], [4, 1], [1, 3]], "c", Point(-c[0], c[1]))', figure: { ...PLANE, segments: triangle } };
  assert.equal(runDsl({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[-1, 1], [-4, 1], [-1, 3]] } }), "ok");
  assert.equal(runDsl({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[-1, 1], [-4, 1], [-1, 4]] } }),
    "key_figure plots (-1, 4), which is not one of the answer's points: (-1, 1), (-4, 1), (-1, 3). The key's picture has to show the answer.");
  // Joined with segments: the triangle turned over the other axis is another answer.
  assert.equal(runDsl({ ...flip, key_figure: { ...PLANE, segments: triangle.concat([[-1, 1, -4, 1], [-4, 1, -1, 3], [-1, 3, -1, 1]]) } }), "ok");
  assert.equal(runDsl({ ...flip, key_figure: { ...PLANE, segments: triangle.concat([[1, -1, 4, -1], [4, -1, 1, -3], [1, -3, 1, -1]]) } }),
    "key_figure draws a segment to (1, -1), which is not one of the answer's points: (-1, 1), (-4, 1), (-1, 3). The key's picture has to show the answer.");
  // Points in any order are the same points, and one point more on the key, such as the centre of a turn, claims nothing.
  assert.equal(runDsl({ ...flip, check: 'AnyOrder(map([[1, 1], [4, 1], [1, 3]], "c", Point(-c[0], c[1])))',
    key_figure: { ...PLANE, segments: triangle, points: [[-4, 1], [-1, 1], [-1, 3]] } }), "ok");
  assert.equal(runDsl({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[0, 0, "O"]] } }), "ok");
});

test("a list answer written into the blanks of the key is written in its order", () => {
  const table = { text: "Fill in the table for \\(y = 2x + 1\\).", answer: "3, 5, 7", check: 'map([1, 2, 3], "x", 2 * x + 1)',
    figure: { table: [["x", "1", "2", "3"], ["y", "?", "?", "?"]] } };
  assert.equal(runDsl({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "3", "5", "7"]] } }), "ok");
  assert.equal(runDsl({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "5", "3", "7"]] } }),
    "look: key_figure fills its blanks with 5, 3, 7, and the answer is 3, 5, 7: the same numbers in another order. " +
    "If each blank takes one thing of the answer, write {answer.1}, {answer.2} and so on in those places, and the key cannot put them another way.");
  assert.equal(runDsl({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "{answer.1}", "{answer.2}", "{answer.3}"]] } }), "ok");
  // A number that is not the answer's is asked about as any number typed on the key is.
  assert.match(runDsl({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "3", "5", "9"]] } }), /^look: key_figure has 9 where the worksheet's picture has \?\. It is not an answer|^look: key_figure has 9 where the worksheet's picture has \?\. It is not the answer/);
});

test("a line or a curve the key draws is the equation that is the answer", () => {
  const line = { text: "A line passes through (0, 1) and (2, 5). Write its equation.", answer: "y = 2x + 1", show_as: "math", check: "Line(Point(0, 1), Point(2, 5))", figure: PLANE };
  assert.equal(runDsl({ ...line, key_figure: { ...PLANE, lines: [[0, 4, 1, 1]] } }),
    "key_figure draws a line through (0, 4) and (1, 1), and the answer is y = 2x + 1, which does not pass through (0, 4). The key's picture has to show the answer.");
  assert.equal(runDsl({ ...line, key_figure: { ...PLANE, lines: [[0, 1, 2, 5]] } }), "ok");
  // Any two points of the line will do: these are not the two the problem states.
  assert.equal(runDsl({ ...line, key_figure: { ...PLANE, lines: [[-1, -1, 1, 3]] } }), "ok");
  const curve = { text: "Multiply out \\((x - 3)(x + 1)\\) and graph it.", answer: "x^2 - 2x - 3", show_as: "math", check: '(P("x") - 3) * (P("x") + 1)', figure: { plane: [[-4, 4], [-5, 5]] } };
  assert.match(runDsl({ ...curve, key_figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, 2, 1] }] } }), /^key_figure draws the curve y = x\^2 \+ 2x - 3, and the answer is y = x\^2 - 2x - 3/);
  assert.equal(runDsl({ ...curve, key_figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, -2, 1] }] } }), "ok");
});

test("D2: key points are checked regardless of count, catching extras, duplicates, and partial plots while preserving helpers", () => {
  const triangle = [[1, 1, 4, 1], [4, 1, 1, 3], [1, 3, 1, 1]];
  const twoPts = {
    text: "Reflect A(1, 2) and B(3, 4) over the y-axis. Write the two new points and plot them.",
    answer: "(-1, 2), (-3, 4)", show_as: "math",
    check: "[Point(0 - 1, 2), Point(0 - 3, 4)]", figure: PLANE,
  };
  const multiCases = [
    ["exact any order", twoPts, [[-3, 4], [-1, 2]], /^ok$/],
    ["AnyOrder with wrong point", { ...twoPts, check: "AnyOrder([Point(0 - 1, 2), Point(0 - 3, 4)])" }, [[-1, 2], [-3, 5]], /not one of the answer's points/],
    ["lone wrong point", twoPts, [[-3, 2]], /plots \(-3, 2\), which is not one of the answer's points/],
    ["extra wrong point", twoPts, [[-1, 2], [-3, 4], [-1, 4]], /plots \(-1, 4\), which is not one of the answer's points/],
    ["duplicate hiding missing", twoPts, [[-1, 2], [-1, 2]], /plots \(-1, 2\) more than once and leaves out \(-3, 4\)/],
    ["duplicate with all corners", twoPts, [[-1, 2], [-3, 4], [-1, 2]], /plots \(-1, 2\) more than once/],
    ["partial plot", twoPts, [[-1, 2]], /^look: key_figure plots only 1 of the 2 answer points, leaving out \(-3, 4\)/],
    ["empty points", twoPts, [], /^ok$/],
    ["labelled origin helper", twoPts, [[0, 0, "O"]], /^ok$/],
    ["unlabelled origin rejected", twoPts, [[0, 0]], /plots \(0, 0\), which is not one of the answer's points/],
    ["kept helper point", { ...twoPts, check: 'keep("mid", Point(0, 3))\n[Point(0 - 1, 2), Point(0 - 3, 4)]' }, [[-1, 2], [-3, 4], [0, 3]], /^ok$/],
    ["labelled worksheet vertex alongside full answer", { ...twoPts, figure: { ...PLANE, segments: triangle } }, [[-1, 2], [-3, 4], [1, 1, "A"]], /^ok$/],
    ["existing worksheet point untouched", { ...twoPts, figure: { ...PLANE, points: [[1, 2, "A"]] } }, [[1, 2, "A"], [-1, 2], [-3, 4]], /^ok$/],
  ];
  for (const [label, base, points, pattern] of multiCases) {
    assert.match(runDsl({ ...base, key_figure: { ...base.figure, points } }), pattern, label);
  }

  const singlePt = {
    text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?",
    answer: "(1, 3)", show_as: "math",
    check: "let x = 2 / (3 - 1)\nPoint(x, x * 3)", figure: PLANE,
  };
  const singleCases = [
    ["two wrong unlabelled points", { points: [[2, 4], [3, 1]] }, /none of them is the answer, \(1, 3\)/],
    ["duplicate answer point", { points: [[1, 3], [1, 3]] }, /plots \(1, 3\) more than once/],
    ["answer plus unverified extra point", { points: [[1, 3], [4, 0]] }, /^look: key_figure also plots \(4, 0\), which is not the answer/],
    ["answer plus helper point on drawn line", { points: [[1, 3], [0, 2]], lines: [[0, 2, 1, 3]] }, /^ok$/],
  ];
  for (const [label, extras, pattern] of singleCases) {
    assert.match(runDsl({ ...singlePt, key_figure: { ...PLANE, ...extras } }), pattern, label);
  }
});

test("D3: multiple added curves and lines are checked together while preserving companions, piecewise pieces, and helpers", () => {
  const line = {
    text: "A line has slope 2 and meets the y axis at 1. Write its equation and graph it.",
    answer: "y = 2x + 1", show_as: "math", check: "Line(Point(0, 1), 2)", figure: PLANE,
  };
  const cases = [
    ["two fn curves one wrong", line, { curves: [{ fn: "2x + 1" }, { fn: "x" }] }, /^look: key_figure also draws y = x/],
    ["two fn curves both wrong", line, { curves: [{ fn: "x + 1" }, { fn: "x" }] }, /none of them is the answer, y = 2x \+ 1/],
    ["two lines one wrong", line, { lines: [[0, 1, 2, 5], [0, 0, 1, 1]] }, /^look: key_figure also draws y = x/],
    ["two lines both wrong", line, { lines: [[0, 2, 2, 4], [0, 0, 1, 1]] }, /none of them is the answer, y = 2x \+ 1/],
    ["two poly curves one wrong", line, { curves: [{ poly: [1, 2] }, { poly: [0, 1] }] }, /^look: key_figure also draws y = x/],
    ["valid fn plus wrong line", line, { curves: [{ fn: "2x + 1" }], lines: [[0, 0, 1, 1]] }, /^look: key_figure also draws y = x/],
    ["tiny polynomial shift", line, { curves: [{ fn: "2x + 1.000001" }] }, /the two differ/],
    ["partial plot within from/to", line, { curves: [{ fn: "2x + 1", from: 0, to: 3 }] }, /^ok$/],
    ["piecewise valid curves", {
      text: "Graph the equation.", answer: "y = |x|", show_as: "math", check: 'if 1 == 1 { "y = |x|" } else { "" }', figure: PLANE,
    }, { curves: [{ fn: "-x", to: 0 }, { fn: "x", from: 0 }] }, /^ok$/],
    ["two semicircle branches", {
      text: "Write the circle equation with radius 5.", answer: "x^2 + y^2 = 25", show_as: "math",
      check: 'Equation(P("x^2 + y^2"), 5 * 5)', figure: { plane: [[-6, 6], [-6, 6]] },
    }, { plane: [[-6, 6], [-6, 6]], curves: [{ fn: "sqrt(25 - x^2)" }, { fn: "-sqrt(25 - x^2)" }] }, /^ok$/],
    ["companion curve printed in text", { ...line, text: "Compare \\(y = x\\) with the line of slope 2 through (0, 1)." },
      { curves: [{ fn: "2x + 1" }, { fn: "x" }] }, /^ok$/],
    ["companion curve printed in solution", { ...line, solution: { en: ["Compare with \\(y = x\\).", "The answer is {}."] } },
      { curves: [{ fn: "2x + 1" }, { fn: "x" }] }, /^ok$/],
    ["vertical asymptote printed in solution", { ...line, solution: { en: ["Draw \\(x = 2\\) as reference.", "The answer is {}."] } },
      { curves: [{ fn: "2x + 1" }], lines: [[2, -5, 2, 5, "dashed"]] }, /^ok$/],
    ["kept helper line", { ...line, check: 'keep("ref", Line(Point(0, 0), 1))\nLine(Point(0, 1), 2)' },
      { curves: [{ fn: "2x + 1" }], lines: [[0, 0, 1, 1]] }, /^ok$/],
    ["existing worksheet curve plus answer curve", { ...line, figure: { ...PLANE, curves: [{ fn: "x" }] } },
      { curves: [{ fn: "x" }, { fn: "2x + 1" }] }, /^ok$/],
  ];
  for (const [label, base, keyExtra, pattern] of cases) {
    assert.match(runDsl({ ...base, key_figure: { ...base.figure, ...keyExtra } }), pattern, label);
  }
});

test("a box plot is the five numbers of the data its problem gives", () => {
  const box = { text: "Find the median of {given.times}.", given: { times: [61, 70, 72, 75, 80, 84, 90] }, answer: "75", check: 'let data = Data(given.times)\nkeep("q1", data.q1())\nkeep("q3", data.q3())\ndata.median()' };
  assert.match(runDsl({ ...box, key_figure: { box_plot: [61, 72, 75, 84, 90], scale: [60, 90] } }),
    /key_figure draws a box plot of 61, 72, 75, 84, 90, and the five numbers of given\.times are 61, 70, 75, 84, 90\. Draw the box plot the data gives: Data\(given\.times\)\.five\(\) in the check finds them\./);
  assert.equal(runDsl({ ...box, key_figure: { box_plot: [61, 70, 75, 84, 90], scale: [60, 90] } }), "ok");
  // Quartiles found the other way a book finds them, the middle value counted in both halves, are the data's too.
  assert.equal(runDsl({ ...box, check: 'let data = Data(given.times)\nkeep("q1", data.q1("inclusive"))\nkeep("q3", data.q3("inclusive"))\ndata.median()',
    key_figure: { box_plot: [61, 71, 75, 82, 90], scale: [60, 90] } }), "ok");
  // A box plot the worksheet shows, with no data beside it, is the problem's own.
  assert.equal(runDsl({ text: "What is the median?", answer: "75", check: "figure.box_plot[2]", figure: { box_plot: [61, 70, 75, 84, 90], scale: [60, 90] } }), "ok");
  // Post-check mutation of a checked box plot or its outliers is caught by K.drawnChecks.
  const bpProblem = { id: "bp", level: "practice", text: { en: "Find the outliers of {given.d}." },
    given: { d: [10, 30, 34, 38, 40, 42, 44, 46, 48, 50, 52, 56, 60, 85] }, answer: "10, 85",
    check: 'let s = Data(given.d)\nkeep("q1", s.q1())\nkeep("med", s.median())\nkeep("q3", s.q3())\ns.outliers()',
    key_figure: { box_plot: [30, 38, 45, 52, 60], outliers: [10, 85], scale: [0, 90], step: 10 } };
  const bpPack = { checker: "dsl", problem: [bpProblem] };
  const bpResult = checkPack(bpPack);
  assert.equal(bpResult[0].ok, true);
  assert.deepEqual(K.drawnChecks(bpPack, bpResult), []);
  bpProblem.key_figure.box_plot[1] = 40;
  assert.match(K.drawnChecks(bpPack, bpResult)[0].notes.join(" "), /box plot changed/);
  bpProblem.key_figure.box_plot[1] = 38;
  bpProblem.key_figure.outliers = [10];
  assert.match(K.drawnChecks(bpPack, bpResult)[0].notes.join(" "), /box plot changed/);
});

/* ---------- the picture and the words ---------- */

// The same, for a problem written in the languages named.
function runIn(langs, problem, pack = {}) {
  return said(checked({ checker: "dsl", langs, ...pack, problem: [{ id: "p", level: "practice", ...problem }] })[0]);
}
const RECTANGLE = { text: "A rectangle is 8 cm by 4 cm. What is its area?", answer: "32", check: "8 * 4" };
const sides = (...labels) => ({ shape: [[0, 0], [8, 0], [8, 4], [0, 4]], sides: labels });

test("a picture that says other numbers than the words, and that no check reads, is asked about", () => {
  assert.equal(runDsl({ ...RECTANGLE, figure: sides("6 cm", "4 cm", "", "") }),
    "look: The picture shows 6, which the problem's words do not state, and the words state 8, which the picture does not show. No check reads the picture or uses its number. " +
    "Where the picture is what the problem is about, the check reads it: figure. Where a label only repeats a number of the words, write it from a given, \"{given.long} cm\", so the two cannot differ.");
  assert.equal(runDsl({ ...RECTANGLE, figure: sides("8 cm", "4 cm", "", "") }), "ok");
  // A label written from a given cannot differ from the words, and a check that reads the picture works from it.
  const given = { text: "A rectangle is {given.long} cm by {given.wide} cm. What is its area?", given: { long: 8, wide: 4 }, answer: "32", check: "given.long * given.wide" };
  assert.equal(runDsl({ ...given, figure: sides("{given.long} cm", "{given.wide} cm", "", "") }), "ok");
  assert.equal(runDsl({ text: "What is the area of the rectangle?", answer: "24", check: 'F(split(figure.sides[0], " ")[0]) * F(split(figure.sides[1], " ")[0])', figure: sides("6 cm", "4 cm", "", "") }), "ok");
  // A picture that shows every number of the words and more goes with them: the column between, in a table.
  assert.equal(runDsl({ text: "A recipe uses 2 cups for every 3 eggs. How many eggs go with 6 cups?", answer: "9", check: "6 / 2 * 3",
    figure: { table: [["cups", "2", "4", "6"], ["eggs", "3", "6", "?"]] } }), "ok");
  // A check that types the numbers it reads off the picture uses it. One that uses none of them does not.
  const bars = { bar_graph: [["pears", 5], ["apples", 8], ["plums", 3]] };
  assert.equal(runDsl({ text: "How many more chose apples than pears?", answer: "3", check: "8 - 5", figure: bars }), "ok");
  assert.match(runDsl({ text: "9 children were asked. 4 chose pears. How many did not?", answer: "5", check: "9 - 4", figure: bars }),
    /^look: The picture shows 5, 8 and 3, which the problem's words do not state, and the words state 4 and 9, which the picture does not show\./);
  // Where a thing is drawn, how a number line's scale runs, and the corners of a shape drawn off a grid say nothing.
  assert.equal(runDsl({ text: "Start at 2 and make 3 hops of 4. Where do you land?", answer: "14", check: "2 + 3 * 4", figure: { line: [0, 20], step: 2 } }), "ok");
  assert.equal(runDsl({ text: "Sam has 5 apples and eats 2. How many are left?", answer: "3", check: "5 - 2", figure: { objects: 5, crossed: 2 } }), "ok");
});

test("a worksheet picture that prints the answer gives it away", () => {
  const bus = { text: "A class of 30 has 12 walkers. The rest ride the bus. How many ride?", answer: "18", check: "30 - 12" };
  assert.equal(runDsl({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "30" }] } }),
    "look: The worksheet's picture shows 18, and that is the answer, so the picture gives it away. Write \"?\" where the answer goes, and show it on the key: key_figure with \"{}\" in that place. " +
    "If it is another number that happens to be the same, change one of the two.");
  assert.equal(runDsl({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "?"]], total: "30" }] } }), "ok");
  const recipe = { text: "A recipe uses 2 cups for every 3 eggs. How many eggs go with 6 cups?", answer: "9", check: "6 / 2 * 3" };
  assert.match(runDsl({ ...recipe, figure: { table: [["cups", "2", "4", "6"], ["eggs", "3", "6", "9"]] } }), /^look: The worksheet's picture shows 9, and that is the answer/);
  // Reading a value off a picture is a task of its own: the picture is meant to show it.
  assert.equal(runDsl({ text: "How many goals did Ana score?", answer: "7", check: "figure.table[1][1]", figure: { table: [["Ben", "4"], ["Ana", "7"]] } }), "ok");
  // A number the words state already is given away by the words, if by anything.
  assert.equal(runDsl({ text: "Each of 18 tables seats 1 child, and 12 are taken. The class of 30 fills them. How many still stand?", answer: "12", check: "30 - 18",
    figure: { strip: [{ parts: [[18, "18"], [12, "12"]], total: "30" }] } }), "ok");
  // A worked example shows its answer on purpose.
  assert.deepEqual(checked({ checker: "dsl", example: { ...bus, text: { en: bus.text }, steps: { en: ["Take 12 from 30: {}."] }, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "30" }] } } })[0].doubts, []);
});

test("numbers a picture writes as text are read as numbers by the check", () => {
  const bond = { text: "What is the whole?", figure: { bond: ["?", "5", "3"] } };
  assert.equal(runDsl({ ...bond, answer: "53", check: "figure.bond[1] + figure.bond[2]" }), "The pack states 53 but check gives 8.");
  assert.equal(runDsl({ ...bond, answer: "8", check: "figure.bond[1] + figure.bond[2]" }), "ok");
  // A cell handed back as it is, and the blank looked for, are found by their place.
  const goals = { figure: { table: [["Ben", "4"], ["Ana", "7"], ["Cy", "?"]] } };
  assert.equal(runDsl({ ...goals, text: "How many goals did Ana score?", answer: "7", check: "figure.table[1][1]" }), "ok");
  assert.equal(runDsl({ ...goals, text: "Whose goals are not known?", answer: "Cy", show_as: "text", check: 'figure.table[positionOf(map(figure.table, "row", row[1]), "?")][0]' }), "ok");
  // A cell read as a number finds its row, and the sum of two cells is their sum.
  assert.equal(runDsl({ ...goals, text: "Who scored 7 goals?", answer: "Ana", show_as: "text", check: 'figure.table[positionOf(map(figure.table, "row", row[1]), 7)][0]' }), "ok");
  assert.equal(runDsl({ ...goals, text: "How many goals did Ben and Ana score together?", answer: "11", check: "figure.table[0][1] + figure.table[1][1]" }), "ok");
});

test("the number in 'color 3 apples' is the number the picture asks for", () => {
  const apples = { answer: "3", check: "figure.any", figure: { objects: 6, mark: "color", any: 3 } };
  assert.equal(runDsl({ ...apples, text: "Color 4 apples." }),
    "The picture asks for 3 to be marked (any = 3), and the en text does not say 3: it says 4. The number in the words and the number in the picture have to be the same.");
  assert.equal(runDsl({ ...apples, text: "Color 3 apples." }), "ok");
  assert.equal(runIn(["en", "es"], { ...apples, text: { en: "Color three apples.", es: "Colorea tres manzanas." } }), "ok");
  assert.match(runIn(["en", "es"], { ...apples, text: { en: "Color three apples.", es: "Colorea cuatro manzanas." } }), /and the es text does not say 3\./);
  // Words that say no number leave the count to the picture.
  assert.equal(runDsl({ ...apples, text: "Color some apples, as many as your teacher says." }), "ok");
});

/* ---------- what the problem gives ---------- */

const SHIRTS = { text: "Two shirts cost ${given.price} each, with {given.tax}% tax. What is the total?", given: { price: 20, tax: 8 }, answer: "$40.00" };

test("a number the problem gives and no check reads is asked about", () => {
  assert.equal(runDsl({ ...SHIRTS, check: "2 * given.price" }),
    "look: The problem gives tax, and no check reads it. A number the problem gives is one its answer comes from: read given.tax in the check. " +
    "Where it is there to be left out, as in a problem that asks which number is not needed, the check says so on a line of its own: extra(given.tax).");
  assert.equal(runDsl({ ...SHIRTS, answer: "$43.20", check: "2 * given.price * (100 + given.tax) / 100" }), "ok");
  assert.equal(runDsl({ ...SHIRTS, check: "extra(given.tax)\n2 * given.price" }), "ok");
  // Read by another name, read whole, or written out as the number it is: each is a way of using it.
  assert.equal(runDsl({ ...SHIRTS, answer: "$43.20", check: '2 * given["price"] * (100 + given["tax"]) / 100' }), "ok");
  assert.equal(runDsl({ ...SHIRTS, answer: "$43.20", check: "let g = given\n2 * g.price * (100 + g.tax) / 100" }), "ok");
  assert.equal(runDsl({ ...SHIRTS, answer: "$43.20", check: "2 * 20 * (100 + 8) / 100" }), "ok");
  // A word the problem gives, a name or a day, is not a number to work from.
  assert.equal(runDsl({ text: "{given.who} has {given.n} cards and gets 4 more. How many now?", given: { who: "Rosa", n: 5 }, answer: "9", check: "given.n + 4" }), "ok");
  // A given the picture prints is read by a check that reads the picture.
  assert.equal(runDsl({ text: "What is the area of the rectangle?", given: { long: 8, wide: 4 }, answer: "32", check: 'F(split(figure.sides[0], " ")[0]) * F(split(figure.sides[1], " ")[0])',
    figure: sides("{given.long} cm", "{given.wide} cm", "", "") }), "ok");
});

test("the parts of a problem are taken together: a given one part reads is read", () => {
  const whole = (given, a, b) => checked({ checker: "dsl", problem: [{ id: "p", level: "practice", text: { en: "A shirt costs ${given.price} and tax is {given.tax}%." }, given, part: [
    { text: { en: "What do 2 shirts cost before tax?" }, answer: "$40.00", check: a, solution: { en: ["{}"] } },
    { text: { en: "What is the tax on one shirt?" }, answer: "$1.60", check: b, solution: { en: ["{}"] } }] }] }).map(said);
  assert.deepEqual(whole({ price: 20, tax: 8 }, "2 * given.price", "given.price * given.tax / 100"), ["ok", "ok"]);
  const unread = whole({ price: 20, tax: 8, shirts: 5 }, "2 * given.price", "given.price * given.tax / 100");
  assert.match(unread[0], /^look: The problem gives shirts, and no check reads it\./);
  assert.equal(unread[1], "ok");
});

test("what a picture says holds together: a strip's parts, a triangle's sides, a right angle, an angle's label", () => {
  const bus = { text: "A class of 30 has 12 walkers. The rest ride the bus. How many ride?", answer: "18", check: "30 - 12" };
  assert.equal(runDsl({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "35" }] } }), "The worksheet's picture has a strip whose parts are labelled 12 and 18, which make 30, under a total of 35.");
  assert.equal(runDsl({ ...bus, key_figure: { strip: [{ parts: [[12, "12 walk"], [18, "{} ride"]], total: "30" }] } }), "ok");
  assert.match(runDsl({ ...bus, key_figure: { strip: [{ parts: [[12, "12"], [18, "19"]], total: "30" }] } }), /^key_figure has a strip whose parts are labelled 12 and 19, which make 31, under a total of 30\./);
  const round = { text: "What is the distance round the triangle?", check: 'sum(map(figure.sides, "side", F(split(side, " ")[0])))' };
  assert.equal(runDsl({ ...round, answer: "17", figure: { shape: [[0, 0], [8, 0], [3, 4]], sides: ["3 cm", "4 cm", "10 cm"] } }),
    "The worksheet's picture labels a triangle's sides 3, 4 and 10, and no triangle has those: the two shorter sides together are longer than the third.");
  assert.equal(runDsl({ ...round, answer: "12", figure: { shape: [[0, 0], [4, 0], [0, 3]], sides: ["4 cm", "5 cm", "3 cm"] } }), "ok");
  assert.equal(runDsl({ ...round, answer: "9", check: "4 + 5", figure: { shape: [[0, 0], [4, 0], [0, 3]], sides: ["4 cm", "5 cm", "?"] }, text: "Two sides are 4 cm and 5 cm. How long are they together?" }), "ok");
  const third = { text: "The two shorter sides of a right triangle are 3 cm and 4 cm. How long is the third?", answer: "5", check: "sqrt(3 * 3 + 4 * 4)" };
  const marked = (corner) => ({ scene: [{ polygon: [[1, 1], [5, 1], corner] }, { arc: [0, 90], at: [1, 1], as: "square", size: 0.4 }, { label: "3 cm", at: [0.3, 2.5] }, { label: "4 cm", at: [3, 0.6] }] });
  assert.equal(runDsl({ ...third, figure: marked([2, 4]) }), "The worksheet's picture marks a right angle at (1, 1), and what is drawn there is not one. Mark a right angle where two sides meet at 90°.");
  assert.equal(runDsl({ ...third, figure: marked([1, 4]) }), "ok");
  const kind = { text: "Is the angle acute or obtuse?", answer: "acute", show_as: "text", given: { square: 90 },
    check: 'let arc = figure.scene[0].arc\nif arc[1] - arc[0] < given.square { "acute" } else { "obtuse" }' };
  assert.match(runDsl({ ...kind, text: "A right angle is {given.square}°. Is the angle acute or obtuse?", figure: { scene: [{ arc: [0, 35], at: [1, 1], rays: 4 }, { label: "45°", at: [2.7, 1.5] }] } }),
    /^look: The worksheet's picture labels an angle 45°, and the angle it draws is 35°\. An angle is drawn at the size its label says\./);
  assert.equal(runDsl({ ...kind, text: "A right angle is {given.square}°. Is the angle acute or obtuse?", figure: { scene: [{ arc: [0, 35], at: [1, 1], rays: 4 }, { label: "35°", at: [2.7, 1.5] }] } }), "ok");
});

/* ---------- an expression printed and the one worked on ---------- */

test("an expression is given once: the words print it and the check reads the same one", () => {
  const given = { text: "Simplify \\({given.e}\\).", given: { e: "3(2x - 4) + 5x" }, answer: "11x - 12", show_as: "math", check: "P(given.e)" };
  assert.equal(runDsl(given), "ok");
  // Inside math it is set as the expression it is. In a sentence it is printed as it was typed.
  assert.equal(K.fill("Simplify \\({given.e}\\). Then factor {given.e}.", { given: { e: "x^2 - 5x + 6" } }), "Simplify \\(x^2 - 5x + 6\\). Then factor x^2 - 5x + 6.");
  // P reads what a problem prints: a product with no sign, a fraction, one polynomial over another, several letters.
  const value = (make) => { try { return K.plainMath(K.tex(make())); } catch (error) { return error.message; } };
  assert.equal(value(() => K.P("2x")), "2x");
  assert.equal(value(() => K.P("x^2 - 5x + 6")), "x^2 - 5x + 6");
  assert.equal(wasm.evalDsl('P("x^2 - 5x + 6").factored()').formatted, "(x - 2)(x - 3)");
  assert.equal(value(() => K.P("\\frac{x}{2} + 1")), "(x + 2)/2");
  assert.equal(value(() => K.P("(x + 1)/(x - 1)")), "(x + 1)/(x - 1)");
  assert.equal(value(() => K.P("2ab + b^2")), "2ab + b^2");
  assert.equal(value(() => K.P("3(2x - 4) + 5x").at(2)), "10");
  assert.match(value(() => K.P("x +")), /^P\("x \+"\) cannot be read as an expression: .*Write it as the problem prints it, P\("3\(2x - 4\) \+ 5x"\), or build it: P\("x"\)\.mul\(2\)\.sub\(4\)\.$/);
  assert.match(value(() => K.P("xy")), /P takes one letter at a time/);
  // A statement of logic the same way, and a word stays a word.
  assert.equal(runDsl({ text: "Is \\({given.s}\\) true whatever p and q are?", given: { s: "(p and q) -> p" }, answer: "yes", show_as: "text", check: 'if Logic(given.s).always() { "yes" } else { "no" }' }), "ok");
  // Its brackets are kept as they were typed. A word, and a number with its unit, are text wherever they stand.
  assert.equal(K.fill("\\({given.s}\\), {given.s}, {given.day}, {given.cups}", { given: { s: "(p and q) -> p", day: "Monday", cups: "2 cups" } }),
    "\\((p \\land q) \\to p\\), (p and q) -> p, Monday, 2 cups");
  assert.equal(K.fill("\\({given.day}\\) \\({given.speed}\\) \\({given.cups}\\)", { given: { day: "Monday", speed: "5 m/s", cups: "2 cups" } }),
    "\\(\\text{Monday}\\) \\(\\text{5 m/s}\\) \\(\\text{2 cups}\\)");
});

test("an expression a check types that is a sign or a number away from the one printed is asked about", () => {
  const factor = { text: "Factor \\(x^2 - 5x + 6\\).", show_as: "math" };
  assert.equal(runDsl({ ...factor, answer: "(x + 2)(x + 3)", check: "P(1, 5, 6).factored()" }),
    "look: check builds x^2 + 5x + 6, and the problem prints x^2 - 5x + 6: a sign or a number differs. Give the expression once, in a given, and the words and the check read the same one: " +
    'e = "x^2 - 5x + 6" under [problem.given], \\({given.e}\\) in the text and P(given.e) in the check.');
  assert.equal(runDsl({ ...factor, answer: "(x - 2)(x - 3)", check: "P(1, -5, 6).factored()" }), "ok");
  assert.match(runDsl({ ...factor, answer: "(x - 1)(x - 4)", check: "P(1, -5, 4).factored()" }), /^look: check uses 4, which the problem does not state\..* check builds x\^2 - 5x \+ 4, and the problem prints x\^2 - 5x \+ 6/);
  // The same polynomial in the problem's own letter, and one built on the way that is nothing like it.
  assert.equal(runDsl({ text: "Factor \\(t^2 - 5t + 6\\).", show_as: "math", answer: "(t - 2)(t - 3)", check: 'P(1, -5, 6).at(P("t")).factored()' }), "ok");
  assert.equal(runDsl({ ...factor, answer: "(x - 2)(x - 3)", check: 'P(1, -5).mul(P("x")).add(6).factored()' }), "ok");
  // A trap is read like the check, and an expression typed whole is the answer written down.
  assert.match(runDsl({ ...factor, answer: "(x - 2)(x - 3)", check: "P(1, -5, 6).factored()", trap: "P(1, 5, 6).factored()" }), /^look: trap builds x\^2 \+ 5x \+ 6, and the problem prints x\^2 - 5x \+ 6/);
  assert.match(runDsl({ text: "Simplify \\(3(2x - 4) + 5x\\).", answer: "11x + 12", show_as: "math", check: 'P("3(2x + 4) + 5x")' }), /^check only writes the answer down\./);
  // A statement of logic typed apart from the one printed, and typed as it.
  const always = { text: "Is \\((p \\land q) \\to p\\) true whatever p and q are?", answer: "yes", show_as: "text" };
  assert.match(runDsl({ ...always, answer: "no", check: 'if Logic("(p or q) -> p").always() { "yes" } else { "no" }' }),
    /^look: check writes \(p or q\) -> p, and the problem prints \(p ∧ q\) → p: another statement\. Give it once, in a given, and the words and the check read the same one: \{given\.s\} in the text and Logic\(given\.s\) in the check\./);
  assert.equal(runDsl({ ...always, check: 'if Logic("(p and q) -> p").always() { "yes" } else { "no" }' }), "ok");
});

test("a graph the key draws from an expression is the answer's, and one the engine cannot read is said", () => {
  const through = { text: "Write the equation of the line with slope 2 that crosses the y axis at -3, and graph it.", answer: "y = 2x - 3", show_as: "math",
    check: "Line(Point(0, -3), 2)", figure: PLANE };
  const key = (curve) => ({ ...PLANE, curves: [curve] });
  // The answer itself, as the pack file hands it on where the key says "{}", and the same function typed another way.
  for (const fn of ["y = 2x - 3", "2x - 3", "f(x) = 2(x - 1) - 1"]) { assert.equal(runDsl({ ...through, key_figure: key({ fn }) }), "ok", fn); }
  assert.equal(runDsl({ ...through, key_figure: key({ relation: "2x - y = 3" }) }), "ok");
  assert.match(runDsl({ ...through, key_figure: key({ fn: "2x + 3" }) }),
    /^key_figure draws the curve y = 2x \+ 3, and the answer is y = 2x - 3: the two differ near \(-?[\d.]+, -?[\d.]+\)\. The key's picture has to show the answer: write "\{\}" for the expression and the key draws the answer itself\.$/);
  assert.match(runDsl({ ...through, key_figure: key({ relation: "x - 2y = 3" }) }), /^key_figure draws the curve x - 2y = 3, and the answer is y = 2x - 3: the two differ near/);
  assert.match(runDsl({ ...through, key_figure: key({ fn: "2x - (3" }) }), /^key_figure draws a curve from "2x - \(3", and it cannot be read as math\.$/);
  // An equation in x and y: the same curve written another way is the same curve.
  const circle = { text: "Write the equation of the circle centred at the origin with radius {given.r}.", answer: "x^2 + y^2 = 25", show_as: "math", check: 'Equation(P("x^2 + y^2"), given.r * given.r)', given: { r: 5 }, figure: PLANE };
  const round = (relation) => ({ plane: [[-6, 6], [-6, 6]], curves: [{ relation }] });
  for (const relation of ["x^2 + y^2 = 25", "y^2 = 25 - x^2", "2x^2 + 2y^2 = 50"]) { assert.equal(runDsl({ ...circle, key_figure: round(relation) }), "ok", relation); }
  assert.match(runDsl({ ...circle, key_figure: round("x^2 + y^2 = 5") }), /^key_figure draws the curve x\^2 \+ y\^2 = 5, and the answer is x\^2 \+ y\^2 = 25/);
  // A region the key shades is where the answer's inequality holds.
  const half = { text: "Solve \\(2x - 1 \\ge 3\\) and shade the solutions on the plane.", answer: "x >= 2", show_as: "math", check: 'P("2x - 1").where(">=", 3)', figure: PLANE };
  const shaded = (where) => ({ ...PLANE, shade: [{ where }] });
  assert.equal(runDsl({ ...half, key_figure: shaded(["x >= 2"]) }), "ok");
  assert.equal(runDsl({ ...half, key_figure: shaded(["2x - 1 >= 3"]) }), "ok");
  assert.match(runDsl({ ...half, key_figure: shaded(["x <= 2"]) }), /^key_figure shades where x <= 2, and the answer is x >= 2: the two differ at/);
  // Exact linear region checking catches dashed vs solid boundaries, off-viewport shifts, and accepts linear equivalents.
  const region = { text: "Graph \\(y \\le 2x + 1\\).", answer: "y \\le 2x + 1", show_as: "math", check: 'Inequality(Line(Point(0, 1), 2), "<=")', figure: PLANE };
  for (const ok of [["y <= 2x + 1"], ["2x + 1 >= y"], ["y - 2x <= 1"], ["2y <= 4x + 2"], ["-y >= -2x - 1"], ["(1/2)y <= x + 1/2"]]) {
    assert.equal(runDsl({ ...region, key_figure: shaded(ok) }), "ok", ok.join(", "));
  }
  assert.match(runDsl({ ...region, key_figure: shaded(["y < 2x + 1"]) }), /dashed \(< or >\) instead of solid/);
  const strictRegion = { text: "Graph \\(y < 2x + 1\\).", answer: "y < 2x + 1", show_as: "math", check: 'Inequality(Line(Point(0, 1), 2), "<")', figure: PLANE };
  assert.match(runDsl({ ...strictRegion, key_figure: shaded(["y <= 2x + 1"]) }), /solid \(≤ or ≥\) instead of dashed/);
  assert.match(runDsl({ ...region, key_figure: shaded(["y >= 2x + 1"]) }), /the two differ at/);
  assert.match(runDsl({ ...region, key_figure: shaded(["y <= 2x + 3"]) }), /the two differ at/);
  assert.match(runDsl({ ...region, key_figure: shaded(["y <= 2x + 100"]) }), /different boundary|the two differ at/);
  // Multi-inequality strictness mismatch is caught without disturbing equivalent orderings.
  const both = { text: "Graph \\(y \\le 2x + 1, x \\ge 0\\).", answer: "y <= 2x + 1, x >= 0", show_as: "text", given: { m: 2, b: 1, lo: 0 }, check: 'if given.m == 2 && given.b == 1 && given.lo == 0 { "y <= 2x + 1, x >= 0" } else { "" }', figure: PLANE };
  assert.equal(runDsl({ ...both, key_figure: shaded(["x >= 0", "2x + 1 >= y"]) }), "ok");
  assert.match(runDsl({ ...both, key_figure: shaded(["y < 2x + 1", "x >= 0"]) }), /wrong strictness/);
  // R2: extra/redundant constraints (first quadrant for tickets, far window bounds) preserve exact strictness checks.
  const ticketsPlane = { plane: [[0, 14], [0, 22]], step: [2, 2] };
  const tickets = { text: "Adult tickets cost 5 dollars and child tickets cost 3 dollars. Spend at most 60 dollars.", answer: "5x + 3y \\le 60", show_as: "math", check: 'Inequality(P("x") * 5 + P("y") * 3, "<=", 60)', figure: ticketsPlane };
  const tShade = (where) => ({ ...ticketsPlane, shade: [{ where }] });
  assert.equal(runDsl({ ...tickets, key_figure: tShade(["5x + 3y <= 60", "x >= 0", "y >= 0"]) }), "ok");
  assert.match(runDsl({ ...tickets, key_figure: tShade(["5x + 3y < 60", "x >= 0", "y >= 0"]) }), /dashed|strictness/);
  assert.match(runDsl({ ...tickets, key_figure: tShade(["5x + 3y <= 60", "x > 0", "y > 0"]) }), /dashed|strictness/);
  assert.equal(runDsl({ ...region, key_figure: shaded(["y <= 2x + 1", "y < 100"]) }), "ok");
  assert.match(runDsl({ ...region, key_figure: shaded(["y < 2x + 1", "y < 100"]) }), /dashed|strictness/);
  assert.match(runDsl({ ...region, key_figure: shaded(["y < 2x + 1", "x > -100"]) }), /dashed|strictness/);
  // Extra visible boundaries inside the open window fail, matching actual SVG boundary paths from Figures.draw.
  for (const extra of [["y <= 2x + 1", "y <= 2x + 3"], ["y <= 2x + 1", "y < 2x + 3"], ["y <= 2x + 1", "y < x + 8"]]) {
    assert.match(runDsl({ ...region, key_figure: shaded(extra) }), /extra visible boundary line/, extra.join(", "));
  }
  assert.match(runDsl({ ...tickets, key_figure: tShade(["5x + 3y <= 60", "x >= 0", "y >= 0", "x < 13"]) }), /extra visible boundary line/);
  assert.equal(runDsl({ ...region, key_figure: shaded(["y <= 2x + 1", "x < 7"]) }), "ok");
  assert.equal(runDsl({ ...region, key_figure: shaded(["y <= 2x + 1", "x >= -5"]) }), "ok");
  assert.equal(runDsl({ ...region, key_figure: shaded(["y <= 2x + 1", "2y <= 4x + 2"]) }), "ok");
  // Legitimate multi-constraint answers with redundancy pass when visible lines and styles match, and fail on style mismatch.
  const multi = { text: "Graph \\(y \\le 2x + 1, 2x + 3 \\ge y\\).", answer: "y <= 2x + 1, 2x + 3 >= y", show_as: "text", given: { m: 2, b1: 1, b2: 3 }, check: 'if given.m == 2 && given.b1 == 1 && given.b2 == 3 { "y <= 2x + 1, 2x + 3 >= y" } else { "" }', figure: PLANE };
  assert.equal(runDsl({ ...multi, key_figure: shaded(["-2y >= -4x - 2", "2y <= 4x + 6"]) }), "ok");
  assert.match(runDsl({ ...multi, key_figure: shaded(["y <= 2x + 1", "y < 2x + 3"]) }), /dashed|strictness/);
  // Actual Figures.draw SVG path count parity with visible-boundary checking.
  const Figures = createRequire(import.meta.url)("../figures.js");
  const countPaths = (fig) => {
    const html = Figures.draw(fig, null, ["en"]).html;
    return {
      solid: (html.match(/<path class="graph"/g) || []).length,
      dashed: (html.match(/<path class="graph dashed"/g) || []).length,
    };
  };
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1"])), { solid: 1, dashed: 0 });
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1", "y <= 2x + 3"])), { solid: 2, dashed: 0 });
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1", "y < 2x + 3"])), { solid: 1, dashed: 1 });
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1", "y < x + 8"])), { solid: 1, dashed: 1 });
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1", "x < 7"])), { solid: 1, dashed: 0 });
  assert.deepEqual(countPaths(shaded(["y <= 2x + 1", "x >= -5"])), { solid: 1, dashed: 0 });
  assert.deepEqual(countPaths(tShade(["5x + 3y <= 60", "x >= 0", "y >= 0"])), { solid: 1, dashed: 0 });
  assert.deepEqual(countPaths(tShade(["5x + 3y <= 60", "x >= 0", "y >= 0", "x < 13"])), { solid: 1, dashed: 1 });
  // R3: nonlinear regions check strictness exactly and never silently certify unverified shifts.
  const curve = { text: "Graph \\(y \\le x^2 + 1\\).", answer: "y \\le x^2 + 1", show_as: "math", given: { side: "<=" }, check: 'Inequality(P("y"), given.side, P("x")^2 + 1)', figure: PLANE };
  assert.equal(runDsl({ ...curve, key_figure: shaded(["y <= x^2 + 1"]) }), "ok");
  assert.match(runDsl({ ...curve, key_figure: shaded(["y < x^2 + 1"]) }), /dashed|strictness/);
  assert.match(runDsl({ ...curve, key_figure: shaded(["y >= x^2 + 1"]) }), /the two differ at/);
  assert.match(runDsl({ ...curve, key_figure: shaded(["y <= x^2 + 1.01"]) }), /cannot verify this shaded region/);
  // R4: prompt-only figure shading is checked against the answer; prompt givens with a separate key_figure are preserved.
  const promptOnly = { text: "Write the inequality.", answer: "y \\le 2x + 1", show_as: "math", given: { m: 2, b: 1, side: "<=" }, check: 'Inequality(Line(Point(0, given.b), given.m), given.side)' };
  assert.equal(runDsl({ ...promptOnly, figure: shaded(["y <= 2x + 1"]) }), "ok");
  assert.match(runDsl({ ...promptOnly, figure: shaded(["y <= 2x + 1.01"]) }), /^look: .*worksheet's picture shades/);
  assert.equal(runDsl({ ...promptOnly, figure: shaded(["x >= 0"]), key_figure: { ...PLANE, shade: [{ where: ["x >= 0"] }, { where: ["y <= 2x + 1"] }] } }), "ok");
  // R5: stale/throwing KitPlot fails closed instead of falling back to silent ok.
  const prevPlot = globalThis.KitPlot;
  try {
    globalThis.KitPlot = (req) => (req && req.op === "region_match" ? { ok: false, error: "unknown variant `region_match`" } : prevPlot(req));
    assert.match(runDsl({ ...region, key_figure: shaded(["y < 2x + 1"]) }), /could not verify this shaded region/);
  } finally {
    globalThis.KitPlot = prevPlot;
  }
  // An answer that is a number says nothing about a graph on the key.
  assert.equal(runDsl({ text: "The graph of \\(f(x) = x^2 - 4\\) is drawn on the key. What is \\(f(3)\\)?", answer: "5", check: 'P("x^2 - 4").at(3)', key_figure: key({ fn: "x^2 - 4" }) }), "ok");
});

test("lines and segments a key draws on the answer's own graph need no other source", () => {
  const graph = (fn, ...lines) => ({ ...PLANE, curves: [{ fn }], lines });
  const across = (y) => [0, y, 1, y, "dashed"], up = (x) => [x, 0, x, 1, "dashed"];
  const ask = (top, bottom, answer, check) => ({ text: `Find the asymptotes and graph \\(y = \\frac{${top}}{${bottom}}\\).`, answer, show_as: "math", check, figure: PLANE });
  const ratio = ask("x + 1", "x - 2", "x = 2, y = 1", 'asymptotes((P("x") + 1) / (P("x") - 2))');
  const oblique = ask("x^2 + 1", "x", "x = 0, y = x", 'asymptotes(P("x^2 + 1") / P("x"))');
  const axis = ask("1", "x - 2", "x = 2, y = 0", 'asymptotes(1 / P("x - 2"))');
  const Q = "(x + 1)/(x - 2)", O = "(x^2 + 1)/x";
  for (const [label, base, key] of [
    ["in the answer's order", ratio, graph(Q, up(2), across(1))],
    ["in the other order", ratio, graph(Q, across(1), up(2))],
    ["a slanted one", oblique, graph(O, up(0), [0, 0, 1, 1, "dashed"])],
    ["one that is an axis", axis, graph("1/(x - 2)", up(2))],
  ]) { assert.equal(runDsl({ ...base, key_figure: key }), "ok", label); }
  for (const [label, base, key] of [
    ["swapped", ratio, graph(Q, up(1), across(2))],
    ["one left out", ratio, graph(Q, up(2))],
    ["the wrong slope", oblique, graph(O, up(0), [0, 0, 1, -1, "dashed"])],
  ]) { assert.notEqual(runDsl({ ...base, key_figure: key }), "ok", label); }
  // The answer to a system is also a list of lines, and its key draws the two lines of the system.
  const system = {
    text: "One number y is 1 more than another, x. It is also 1 less than twice x. Graph both facts to find x and y.", answer: "x = 2, y = 3", show_as: "math",
    check: 'let s = solve([[-1, 1, 1], [-2, 1, -1]])\n[Equation(P("x"), s[0]), Equation(P("y"), s[1])]', figure: PLANE,
  };
  assert.equal(runDsl({ ...system, key_figure: { ...PLANE, lines: [[0, 1, 1, 2], [0, -1, 1, 1]] } }), "ok");
  const tangent = {
    text: "Find the tangent to \\(y = x^2\\) at (1, 1) and draw it.", answer: "y = 2x - 1", show_as: "math",
    check: 'let f = P("x^2")\nLine(Point(1, 1), f.derivative().at(1))', figure: { ...PLANE, curves: [{ fn: "x^2" }] },
  };
  assert.equal(runDsl({ ...tangent, key_figure: { ...tangent.figure, segments: [[0, -1, 2, 3]] } }), "ok");
});

test("a curve the picture draws beside a graph the words print is that graph, or the check reads it", () => {
  const zeros = { text: "The graph shows \\(y = x^2 - 2x - 3\\). What are its zeros?", answer: "-1, 3", check: "P(1, -2, -3).roots()" };
  assert.equal(runDsl({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, 2, 1] }] } }),
    "look: The picture draws y = x^2 + 2x - 3, and the problem prints y = x^2 - 2x - 3. If the picture is that graph, draw the one the words print. If it is another, the check reads it: figure.");
  assert.equal(runDsl({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, -2, 1] }] } }), "ok");
  // A line through two points, set beside a printed y = mx + b.
  const line = { text: "The graph shows \\(y = 2x + 1\\). What is y when x is 2?", answer: "5", check: "2 * 2 + 1" };
  assert.match(runDsl({ ...line, figure: { plane: [[-5, 5], [-5, 5]], lines: [[0, 4, 1, 1]] } }), /^look: The picture draws y = -3x \+ 4, and the problem prints y = 2x \+ 1\./);
  assert.equal(runDsl({ ...line, figure: { plane: [[-5, 5], [-5, 5]], lines: [[0, 1, 2, 5]] } }), "ok");
  // A curve drawn from its function is set beside the printed graph the same way, place by place.
  assert.equal(runDsl({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ fn: "x^2 + 2x - 3" }] } }),
    "look: The picture draws y = x^2 + 2x - 3, and the problem prints y = x^2 - 2x - 3. If the picture is that graph, draw the one the words print. If it is another, the check reads it: figure.");
  for (const fn of ["x^2 - 2x - 3", "y = (x - 3)(x + 1)", "f(x) = (x - 1)^2 - 4"]) { assert.equal(runDsl({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ fn }] } }), "ok", fn); }
  assert.match(runDsl({ ...line, figure: { plane: [[-5, 5], [-5, 5]], curves: [{ fn: "2 sin(x)" }] } }), /^look: The picture draws y = 2 sin\(x\), and the problem prints y = 2x \+ 1\./);
  // Another curve than the one printed, as the graph of g beside a printed f, is read by the check.
  assert.equal(runDsl({ text: "The graph of g is drawn. How far up was \\(f(x) = x^2\\) moved to make it?", answer: "3",
    check: "figure.curves[0].poly[0]", figure: { plane: [[-4, 4], [-2, 8]], curves: [{ poly: [3, 0, 1] }] } }), "ok");
});

/* ---------- two languages, and the unit ---------- */

const BOTH = ["en", "es"];

test("each language states the same numbers, in the same places", () => {
  const share = { answer: "4", check: "24 / 6" };
  assert.equal(runIn(BOTH, { ...share, text: { en: "Share 24 apples among 6 children. How many each?", es: "Reparte 25 manzanas entre 6 niños. ¿Cuántas para cada uno?" } }),
    "look: The text states 24 in en and not in es, and 25 in es and not in en. Each language says the same problem, so each states the same numbers.");
  assert.equal(runIn(BOTH, { ...share, text: { en: "Share 24 apples among 6 children. How many each?", es: "Reparte 6 manzanas entre 24 niños. ¿Cuántas para cada uno?" } }),
    "look: The numbers come in another order in es (6, 24) than in en (24, 6). If the two say the same thing, state the numbers once, as givens, and each language prints the same number for the same thing: {given.apples}.");
  // A number in words in one language and in digits in the other is the same number, and an article is not a 1.
  assert.equal(runIn(BOTH, { ...share, text: { en: "Share 24 apples among six children. How many each?", es: "Reparte 24 manzanas entre 6 niños. ¿Cuántas para cada uno?" } }), "ok");
  assert.equal(runIn(BOTH, { answer: "36", check: "12 * 3", text: { en: "A box holds 12 eggs. How many are in 3 boxes?", es: "Una caja tiene 12 huevos. ¿Cuántos hay en 3 cajas?" } }), "ok");
  // Givens tie each number to its place, whatever order a language says them in.
  const given = { given: { apples: 24, children: 6 }, answer: "4", check: "given.apples / given.children" };
  assert.equal(runIn(BOTH, { ...given, text: { en: "Share {given.apples} apples among {given.children} children. How many each?", es: "Entre {given.children} niños se reparten {given.apples} manzanas. ¿Cuántas para cada uno?" } }), "ok");
  assert.equal(runIn(BOTH, { ...given, text: { en: "Share {given.apples} apples among {given.children} children. How many each?", es: "Se reparten {given.apples} manzanas. ¿Cuántas para cada uno?" } }),
    "look: The text prints {given.children} in en and not in es. Each language says the same problem, so each prints the same givens.");
  // A language that writes its numbers another way states the same number.
  const lap = { answer: "5", check: 'F("2.5") * 2', text: { en: "A lap is 2.5 km. How long are 2 laps?", es: "Una vuelta mide 2,5 km. ¿Cuánto miden 2 vueltas?" } };
  assert.equal(runIn(BOTH, lap, { numbers: { es: { decimal: "," } } }), "ok");
  assert.match(runIn(BOTH, lap), /^look: The text states 2\.5 in en and not in es\./);
});

test("an amount has the same unit in each language", () => {
  const card = { answer: "28", check: "7 * 4" };
  assert.equal(runIn(BOTH, { ...card, text: { en: "A card is 7 cm by 4 cm. Find its area.", es: "Una tarjeta mide 7 m por 4 cm. Halla su área." } }),
    "look: The text says 7 cm in en and 7 m in es: two units for one amount. Each language gives the same amounts in the same units.");
  assert.equal(runIn(BOTH, { answer: "750", check: "250 * 3", text: { en: "A lap is 250 meters. How far are 3 laps?", es: "Una vuelta mide 250 kilómetros. ¿Cuánto son 3 vueltas?" } }),
    "look: The text says 250 meters in en and 250 kilómetros in es: two units for one amount. Each language gives the same amounts in the same units.");
  assert.match(runIn(BOTH, { answer: "28", given: { long: 7, wide: 4 }, check: "given.long * given.wide",
    text: { en: "A card is {given.long} cm by {given.wide} cm. Find its area.", es: "Una tarjeta mide {given.long} m por {given.wide} cm. Halla su área." } }),
    /^look: The text says \{given\.long\} cm in en and \{given\.long\} m in es: two units for one amount\./);
  // The name of a unit in one language and its sign in the other are one unit, and "in" is not inches.
  assert.equal(runIn(BOTH, { ...card, text: { en: "A card is 7 centimeters by 4 centimeters. Find its area.", es: "Una tarjeta mide 7 cm por 4 cm. Halla su área." } }), "ok");
  assert.equal(runIn(BOTH, { answer: "8", check: "5 + 3", text: { en: "Ana has 5 in a bag and 3 in a box. How many in all?", es: "Ana tiene 5 en una bolsa y 3 en una caja. ¿Cuántos en total?" } }), "ok");
  assert.equal(runIn(BOTH, { answer: "14", check: "3 * 4 + 2", text: { en: "Find \\(3m + 2\\) when m is 4.", es: "Halla \\(3m + 2\\) cuando m es 4." } }), "ok");
});

test("the unit of the answer is the one the question asks for, the same in each language", () => {
  const area = { text: "A rectangle is 7 cm by 4 cm. What is its area?", answer: "28", check: "7 * 4" };
  assert.equal(runDsl({ ...area, unit: { en: "cm" } }), 'look: The en text asks for an area, and the unit of the answer is "cm". An area is in square units: "cm²".');
  ["cm²", "cm^2", "square centimeters", "sq cm"].forEach((unit) => assert.equal(runDsl({ ...area, unit: { en: unit } }), "ok", unit));
  assert.equal(runDsl({ text: "A rectangle is 7 cm by 4 cm. What is the distance round it?", answer: "22", check: "2 * (7 + 4)", unit: { en: "cm" } }), "ok");
  assert.match(runDsl({ text: "A box is 2 m by 3 m by 4 m. Find its volume.", answer: "24", check: "2 * 3 * 4", unit: { en: "m²" } }), /asks for a volume, and the unit of the answer is "m²"\. A volume is in cubic units: "m³"\./);
  const film = { text: "A film lasts 135 minutes. How many hours is that?", answer: "2.25", check: 'Amount(135, "min").to("h")' };
  assert.equal(runDsl({ ...film, unit: { en: "min" } }), 'look: The en text asks for hours, and the unit of the answer is "min". The answer is in the unit the question asks for.');
  assert.equal(runDsl({ ...film, unit: { en: "h" } }), "ok");
  assert.equal(runDsl({ ...film, unit: { en: { one: "hour", other: "hours" } } }), "ok");
  const laps = { text: { en: "A lap is 250 meters. How many meters are 3 laps?", es: "Una vuelta mide 250 metros. ¿Cuántos metros son 3 vueltas?" }, answer: "750", check: "250 * 3" };
  assert.equal(runIn(BOTH, { ...laps, unit: { en: "meters", es: "km" } }),
    'look: The unit is "meters" in en and "km" in es: two units. Each language gives the answer in the same one. The es text asks for metros, and the unit of the answer is "km". The answer is in the unit the question asks for.');
  assert.equal(runIn(BOTH, { ...laps, unit: { en: "meters", es: "metros" } }), "ok");
  // A thing counted is not a unit the kit holds, and a question that names no unit asks for none.
  assert.equal(runDsl({ text: "Ana scored 3 goals and Ben 4. How many goals in all?", answer: "7", unit: { en: "goals" }, check: "3 + 4" }), "ok");
  assert.equal(runDsl({ text: "How many 250-milliliter cups fill a 2-liter bottle?", answer: "8", unit: { en: "cups" }, check: 'Amount(2, "L").to("mL") / 250' }), "ok");
  // A question that says square or cubic asks for that power of its unit.
  const box = { text: "A box is 2 ft by 3 ft by 4 ft. How many cubic feet does it hold?", answer: "24", check: "2 * 3 * 4" };
  assert.equal(runDsl({ ...box, unit: { en: "sq ft" } }), 'look: The en text asks for cubic feet, and the unit of the answer is "sq ft". The answer is in the unit the question asks for.');
  assert.equal(runDsl({ ...box, unit: { en: "cu ft" } }), "ok");
  assert.equal(runIn(["es"], { text: { es: "Una caja mide 2 m por 3 m por 4 m. ¿Cuántos metros cúbicos caben?" }, answer: "24", check: "2 * 3 * 4", unit: { es: "m²" } }),
    'look: The es text asks for metros cubicos, and the unit of the answer is "m²". The answer is in the unit the question asks for.');
});

test("an answer in another unit than the amounts is one the check turns them into", () => {
  const tank = { text: "A tank is 2.5 ft long and 1.5 ft wide, and it holds {given.v} cu ft of water. How tall is the tank?", given: { v: "7.5" }, answer: "2",
    check: 'given.v / (F("2.5") * F("1.5"))' };
  assert.equal(runDsl({ ...tank, unit: { en: "in" } }),
    'look: The problem gives its amounts in ft, and the answer is in in. check never turns one into the other: 1 ft is 12 in. Use the fact, or have the kit do it: unit(qty(1, "ft"), "in"). Or give the answer in ft.');
  assert.equal(runDsl({ ...tank, unit: { en: "ft" } }), "ok");
  assert.equal(runDsl({ ...tank, unit: { en: "in" }, answer: "24", check: 'given.v / (F("2.5") * F("1.5")) * known(12)' }), "ok");
  assert.equal(runDsl({ ...tank, unit: { en: "in" }, answer: "24", check: 'Amount(given.v / (F("2.5") * F("1.5")), "ft").to("in")' }), "ok");
  // A length in the picture's unit, and "in" after a number that is no inches.
  assert.equal(runDsl({ text: "Ana has 5 in a bag and 3 in a box. How many in all?", answer: "8", unit: { en: "in" }, check: "5 + 3" }), "ok");
  assert.match(runDsl({ text: "How long is the side of the square?", figure: { square: 3, unit: "ft" }, answer: "3", unit: { en: "in" }, check: "figure.square" }), /gives its amounts in ft, and the answer is in in/);
  // A problem that states an amount in the answer's unit is left alone: its check may work in that unit.
  assert.equal(runDsl({ text: "A board is 2 ft long and a 6 in piece is cut off. How long is the rest?", answer: "18", unit: { en: "in" }, check: "2 * known(12) - 6" }), "ok");
});

/* ---------- safe G2/G15 regressions and right-key twins (ambiguous negatives kept open) ---------- */

test("histogram and scatter data pictures preserve safe checks and right-key twins", () => {
  const edges = [0, 10, 20, 30];
  const raw = {
    text: "Six measurements are {given.observations}. Draw a histogram with classes 0 to 10, 10 to 20, and 20 to 30. A value on an edge goes in the class that starts there. How many measurements are there in all?",
    given: { observations: [1, 2, 3, 10, 10, 20] },
    answer: "6",
    check: "len(given.observations)",
  };
  const binned = {
    text: "A histogram has classes 0 to 10, 10 to 20, and 20 to 30. The counts in those classes are {given.counts}. How many measurements are there in all?",
    given: { counts: [3, 2, 1] },
    answer: "6",
    check: "sum(given.counts)",
  };
  const binnedBlank = {
    text: "A histogram has three bars with counts {given.counts}. What is the total of the three counts?",
    given: { counts: [1, 3, 2] },
    answer: "6",
    check: "let bars = len(figure.histogram)\nsum(given.counts)",
    figure: { histogram: ["", "", ""], edges, top: 4 },
  };
  const ambig = {
    text: "A histogram uses {given.nums} with classes 0 to 10, 10 to 20, and 20 to 30. What is the total?",
    given: { nums: [3, 2, 1] },
    answer: "6",
    check: "sum(given.nums)",
  };
  const withEdgesGiven = {
    text: "Times: {given.t}. Draw a histogram with class edges {given.e}. How many are in the middle class?",
    given: { t: [3, 12, 15, 18, 22, 27], e: [0, 10, 20, 30] },
    answer: "3",
    check: 'len(filter(given.t,"n",n>=given.e[1] && n<given.e[2]))',
  };
  const plane = [[0, 6], [0, 8]];
  const right = [[1, 2], [2, 4], [3, 7]];
  const wrong = [[1, 2], [2, 7], [3, 4]];
  const scatterPlain = {
    text: "Plot the points with x = {given.x} and y = {given.y}. How many points are plotted?",
    given: { x: [1, 2, 3], y: [2, 4, 7] },
    answer: "3",
    check: "if len(given.x) == len(given.y) { len(given.x) } else { 0 }",
    figure: { plane },
  };
  const scatterBlank = {
    ...scatterPlain,
    figure: { plane, points: [] },
  };
  const pairs = [
    ["raw boundary values",
      { ...raw, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...raw, key_figure: { histogram: [2, 3, 1], edges } }, /key_figure draws histogram counts \[2, 3, 1\], and the given data in those intervals give \[3, 2, 1\]/],
    ["pre-binned frequencies (rebinned-right / rebinned-wrong)",
      { ...binned, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...binned, key_figure: { histogram: [3, 0, 0], edges } }, /^(?!look: ).*key_figure draws histogram counts \[3, 0, 0\], and the given counts are \[3, 2, 1\]/],
    ["pre-binned frequencies wrong order",
      { ...binned, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...binned, key_figure: { histogram: [2, 3, 1], edges } }, /^(?!look: ).*key_figure draws histogram counts \[2, 3, 1\], and the given counts are \[3, 2, 1\]/],
    ["blank histogram template",
      { ...binnedBlank, key_figure: { histogram: [1, 3, 2], edges, top: 4 } }, /^ok$/,
      { ...binnedBlank, key_figure: { histogram: [3, 1, 2], edges, top: 4 } }, /^(?!look: ).*key_figure draws histogram counts \[3, 1, 2\], and the given counts are \[1, 3, 2\]/],
    ["ambiguous numeric array",
      { ...ambig, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...ambig, key_figure: { histogram: [3, 0, 0], edges } }, /^ok$/],
    ["ambiguous numeric array wrong either way",
      { ...ambig, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...ambig, key_figure: { histogram: [2, 3, 1], edges } }, /^look:.*histogram/],
    ["out-of-range observations (open gap matching dc272c24)",
      { ...raw, given: { observations: [1, 2, 3, 10, 10, 35] }, key_figure: { histogram: [3, 2, 1], edges } }, /^ok$/,
      { ...raw, given: { observations: [1, 2, 3, 10, 10, 35] }, key_figure: { histogram: [3, 2, 0], edges } }, /^ok$/],
    ["histogram with edges in given (right + corrected-time twin)",
      { ...withEdgesGiven, key_figure: { histogram: [1, 3, 2], edges } }, /^ok$/,
      { ...withEdgesGiven, text: "Times: {given.t}. The 12 should have been a 2. Draw the right histogram with class edges {given.e}.", key_figure: { histogram: [2, 2, 2], edges } }, /^ok$/],
    ["scatter plain plane right vs swapped",
      { ...scatterPlain, key_figure: { plane, points: right } }, /^ok$/,
      { ...scatterPlain, key_figure: { plane, points: wrong } }, /does not match the given pairs/],
    ["scatter right-key twins (subset y > 3, extra mean point)",
      { ...scatterPlain, text: "Data: x = {given.x}, y = {given.y}. Plot only the points with y above 3.", key_figure: { plane, points: [[2, 4], [3, 7]] } }, /^ok$/,
      { ...scatterPlain, text: "Plot x = {given.x} and y = {given.y}, and the point (2, 2).", key_figure: { plane, points: [...right, [2, 2]] } }, /^ok$/],
    ["scatter blank right + mixed-up y right-key twin (open gap)",
      { ...scatterBlank, key_figure: { plane, points: right } }, /^ok$/,
      { ...scatterBlank, text: "The data are x = {given.x} and y = {given.y}, but the last two y values were mixed up. Plot the right points.", key_figure: { plane, points: wrong } }, /^ok$/],
    ["scatter helper right + mixed-up y right-key twin (open gap)",
      { ...scatterPlain, figure: { plane, points: [[0, 0, "O"]] }, key_figure: { plane, points: [[0, 0, "O"], ...right] } }, /^ok$/,
      { ...scatterPlain, figure: { plane, points: [[0, 0, "O"]] }, text: "The last two y values were mixed up. Plot the right points.", key_figure: { plane, points: [[0, 0, "O"], ...wrong] } }, /^ok$/],
  ];
  for (const [label, rightProblem, rightPattern, wrongProblem, wrongPattern] of pairs) {
    assert.match(runDsl(rightProblem), rightPattern, label + " (first)");
    assert.match(runDsl(wrongProblem), wrongPattern, label + " (second)");
  }
  const clockBase = {
    text: "Draw the hands on the blank clock to show {given.h}:{given.m}. Write the time.",
    given: { h: 3, m: 30 }, answer: "3:30", show_as: "text", check: "Time(given.h, given.m)", figure: { clock: "" },
  };
  assert.equal(runDsl({ ...clockBase, key_figure: { clock: "{}" } }), "ok");
  assert.match(runDsl({ ...clockBase, key_figure: { clock: "6:15" } }), /^(?!look: ).*key_figure draws a clock showing 6:15/);
});

test("shaded fraction keys preserve repo sample p1 and right-key twins", () => {
  const bar = { figure: { shaded: "3/5" } };
  const redraw = {
    ...bar,
    text: "The bar shows 3/5 shaded. Redraw a new bar with the part that is not shaded shaded instead.",
    answer: "2/5",
    check: "1 - F(figure.shaded)",
  };
  const unchanged = {
    ...bar,
    text: "What fraction of the bar is not shaded?",
    answer: "2/5",
    check: "1 - F(figure.shaded)",
  };
  const count = {
    ...bar,
    given: { parts: 5 },
    text: "The bar is cut into {given.parts} equal parts. How many equal parts are shaded?",
    answer: "3",
    check: "F(figure.shaded) * given.parts",
  };
  const equivalent = {
    ...bar,
    text: "What fraction of the bar is shaded?",
    answer: "3/5",
    check: "F(figure.shaded)",
  };
  const blankTarget = {
    text: "The first bar shows 3/5 shaded. Shade the part that is not shaded on the second bar.",
    answer: "2/5",
    check: "1 - F(figure.shaded[0])",
    figure: { shaded: ["3/5", "0/5"] },
  };
  // Regression: samples/fractions-same-denominator/pack.toml p1 (two addend bars summing to 1 2/5).
  const sampleP1 = {
    text: "Maya ran 3/5 of a mile before school and 4/5 of a mile after school. How far did she run in all?",
    answer: "1 2/5",
    show_as: "mixed",
    check: "3 / 5 + 4 / 5",
    figure: { shaded: ["0/5", "0/5"] },
    key_figure: { shaded: ["3/5", "4/5"] },
  };
  const cases = [
    ["samples/fractions-same-denominator p1", sampleP1, /^ok$/],
    ["redraw right", { ...redraw, key_figure: { shaded: "{}" } }, /^ok$/],
    ["redraw wrong fraction", { ...redraw, key_figure: { shaded: "4/5" } }, /^look:/],
    ["unchanged diagram right", { ...unchanged, key_figure: { shaded: "3/5" } }, /^ok$/],
    ["shaded count right", { ...count, key_figure: { shaded: "3/5" } }, /^ok$/],
    ["shaded count wrong denominator", { ...count, key_figure: { shaded: "3/8" } }, /^look:/],
    ["shaded count right-key twin (one part rubbed out, open gap)", { ...count, text: "The bar is cut into {given.parts} equal parts. How many are shaded? Then draw it with one shaded part rubbed out.", key_figure: { shaded: "2/5" } }, /^ok$/],
    ["equivalent fraction right", { ...equivalent, key_figure: { shaded: "6/10" } }, /^ok$/],
    ["equivalent fraction wrong", { ...equivalent, key_figure: { shaded: "4/10" } }, /^look:/],
    ["blank target right", { ...blankTarget, key_figure: { shaded: ["3/5", "{}"] } }, /^ok$/],
    ["blank target left 0/5", { ...blankTarget, key_figure: { shaded: ["3/5", "0/5"] } }, /^look:.*0\/5/],
    ["blank target right-key twin (1.toml fields, open gap)", { ...blankTarget, text: "The first bar shows 3/5 shaded. Shade 1/5 of the second bar. What fraction of the first bar is not shaded?", key_figure: { shaded: ["3/5", "1/5"] } }, /^ok$/],
    ["unshaded part asked right key", { text: "Shade {given.f} of the bar. What fraction is not shaded?", given: { f: "3/4" }, answer: "1/4", check: "1 - F(given.f)", figure: { shaded: "0/4" }, key_figure: { shaded: "3/4" } }, /^ok$/],
    ["intentional unequal parts preserved", { text: "Is the bar cut into equal parts? Shade 1/4.", answer: "1/4", check: "F(figure.shaded)", figure: { shaded: "1/4", unequal: true }, key_figure: { shaded: "1/4", unequal: true } }, /^ok$/],
  ];
  for (const [label, problem, pattern] of cases) {
    assert.match(runDsl(problem), pattern, label);
  }
});

test("checked shaded rows bind the drawing and detect a changed key", () => {
  const problem = { id: "s", level: "practice", text: { en: "The bar shows 3/5 shaded. Redraw a new bar with the part that is not shaded shaded instead." },
    answer: "2/5", check: "1 - F(figure.shaded)", figure: { shaded: "3/5" }, key_figure: { shaded: "{}" } };
  const pack = { checker: "dsl", problem: [problem] };
  const result = checkPack(pack);
  assert.deepEqual(K.drawnChecks(pack, result), []);
  assert.equal(result[0].shaded.dropShaded, true);
  problem.key_figure.shaded = "1/5";
  assert.match(K.drawnChecks(pack, result)[0].notes.join(" "), /shaded picture changed/);
});

test("safe number line, data display, piecewise, and log change-of-base checks pass", () => {
  // Number line: right keys with 0 / start / distance twin / fraction count (no .map(show) crash).
  const nl = { line: [-6, 6], step: 1 };
  const twoPts = {
    text: "Plot both numbers that are {given.a} units from 0. What are they?",
    given: { a: 3 }, answer: "-3, 3", check: "[-given.a, given.a]", figure: nl,
  };
  assert.equal(runDsl({ ...twoPts, key_figure: { ...nl, points: [-3, 3] } }), "ok");
  assert.equal(runDsl({ ...twoPts, key_figure: { ...nl, points: [-3, 0, 3] } }), "ok");
  const distanceTwin = {
    text: "Plot the opposite of {given.a}. What is it, and how far is it from {given.a}?",
    given: { a: 3 }, answer: "-3, 6", check: "[-given.a, 2*given.a]", figure: nl,
  };
  assert.equal(runDsl({ ...distanceTwin, key_figure: { ...nl, points: [-3] } }), "ok");
  assert.equal(runDsl({ ...distanceTwin, key_figure: { ...nl, points: [-3, 0] } }), "ok");
  assert.equal(runDsl({ ...distanceTwin, key_figure: { ...nl, points: [-3, 3] } }), "ok");
  const oneAns = {
    text: "Plot {given.a} and its opposite. What is the opposite?",
    given: { a: 4 }, answer: "-4", check: "-given.a", figure: nl,
  };
  assert.equal(runDsl({ ...oneAns, key_figure: { ...nl, points: [4, -4] } }), "ok");
  assert.equal(runDsl({ ...oneAns, key_figure: { ...nl, points: [0, -4] } }), "ok");
  assert.match(runDsl({ ...oneAns, key_figure: { ...nl, points: [4, -3] } }), /^(?!look: ).*key_figure.*plots -3.*leaves out -4/);
  assert.match(runDsl({ ...oneAns, key_figure: { ...nl, points: [4] } }), /^(?!look: ).*key_figure.*leaves out -4/);
  const fracCount = {
    text: "Plot {given.f} on the line. How many fourths is that from 0?",
    given: { f: "3/4" }, answer: "3", check: "F(given.f)*4", figure: { line: [0, 1], step: "1/4" },
  };
  assert.equal(runDsl({ ...fracCount, key_figure: { line: [0, 1], step: "1/4", points: ["3/4"] } }), "ok");

  // Line plot: scale cleared on blank/no-sheet, wrong no-sheet fails, blank corrected-score twin ok.
  const lpBlank = {
    text: "Make a line plot of {given.vals}. What is the median?", given: { vals: [1, 2, 2, 3, 3, 3, 5] },
    answer: "3", check: "Data(given.vals).median()", figure: { line_plot: [], scale: [0, 6] },
  };
  assert.equal(runDsl({ ...lpBlank, key_figure: { line_plot: [1, 2, 2, 3, 3, 3, 5], scale: [0, 6] } }), "ok");
  assert.equal(runDsl({ ...lpBlank, text: "The scores were {given.vals}. One 3 should have been a 1. Draw the right line plot.", key_figure: { line_plot: [1, 1, 2, 2, 3, 3, 5], scale: [0, 6] } }), "ok");
  const lpNoSheet = {
    text: "Make a line plot of {given.vals}. What is the median?", given: { vals: [1, 2, 2, 3, 3, 3, 5] },
    answer: "3", check: "Data(given.vals).median()",
  };
  assert.equal(runDsl({ ...lpNoSheet, key_figure: { line_plot: [1, 2, 2, 3, 3, 3, 5], scale: [0, 6] } }), "ok");
  assert.match(runDsl({ ...lpNoSheet, key_figure: { line_plot: [1, 1, 1, 2, 2, 2, 5], scale: [0, 6] } }), /^(?!look: ).*key_figure draws line_plot/);

  // Bar graph: blank right ok, switched-labels twin ok, no-sheet wrong fails.
  const barGiven = {
    text: "Votes: cats {given.cats}, dogs {given.dogs}, fish {given.fish}. Finish the bar graph.",
    given: { cats: 4, dogs: 7, fish: 2 },
    answer: "5", check: "extra(given.cats)\ngiven.dogs - given.fish",
    figure: { bar_graph: [["cats", 0], ["dogs", 0], ["fish", 0]], step: 2, top: 10 },
  };
  assert.equal(runDsl({ ...barGiven, key_figure: { bar_graph: [["cats", 4], ["dogs", 7], ["fish", 2]], step: 2, top: 10 } }), "ok");
  assert.equal(runDsl({ ...barGiven, text: "The labels for cats and dogs were switched by mistake. Draw the right bar graph.", key_figure: { bar_graph: [["cats", 7], ["dogs", 4], ["fish", 2]], step: 2, top: 10 } }), "ok");
  const barNoSheet = { ...barGiven, figure: undefined };
  assert.match(runDsl({ ...barNoSheet, key_figure: { bar_graph: [["cats", 7], ["dogs", 4], ["fish", 2]], step: 2, top: 10 } }), /^(?!look: ).*key_figure draws a bar graph/);

  // Piecewise: level steps, dashed riser, sloped pieces, meeting pieces, and closed-dot-at-same-x look.
  const P4 = { plane: [[0, 4], [0, 8]] }, co = ["closed", "open"], cc = ["closed", "closed"], oc = ["open", "closed"];
  const step3 = {
    text: "Parking costs $2 for each started hour. Write the cost for 0 < x ≤ 3 hours as cases and graph it.",
    answer: "f(x) = \\begin{cases} 2, & 0 < x \\le 1 \\\\ 4, & 1 < x \\le 2 \\\\ 6, & 2 < x \\le 3 \\end{cases}",
    show_as: "math", check: 'Piecewise("f(x)", [2*1, Interval(0,1,"(]")], [2*2, Interval(1,2,"(]")], [2*3, Interval(2,3,"(]")])', figure: P4,
  };
  const Sg = (y, e) => y.map((v, i) => [i, v, i + 1, v, ...e]);
  assert.equal(runDsl({ ...step3, key_figure: { ...P4, segments: Sg([2, 4, 6], oc) } }), "ok");
  assert.match(runDsl({ ...step3, key_figure: { ...P4, segments: Sg([2, 4, 6], co) } }), /^(?!look: ).*piecewise/);
  assert.equal(runDsl({ ...step3, key_figure: { ...P4, segments: [...Sg([2, 4, 6], oc), [1, 2, 1, 4, "dashed"]] } }), "ok");
  assert.equal(runDsl({ ...step3, text: "Graph the first two hours. Then write the cost for 0 < x ≤ 3 hours as cases.", key_figure: { ...P4, segments: Sg([2, 4], oc) } }), "ok");

  const sloped = {
    text: "Graph the function that is {given.m}x for 0 ≤ x < 2 and {given.a} + {given.b} for 2 ≤ x ≤ 4, and write it as cases.",
    given: { m: 2, a: 4, b: 2 },
    answer: "f(x) = \\begin{cases} 2x, & 0 \\le x < 2 \\\\ 6, & 2 \\le x \\le 4 \\end{cases}",
    show_as: "math",
    check: 'Piecewise("f(x)", [given.m*P("x"), Interval(0,2,"[)")], [given.a+given.b, Interval(2,4,"[]")])',
    figure: P4,
  };
  const G = (f, e1, g, e2) => ({ ...P4, curves: [{ fn: f, from: 0, to: 2, ...(e1 ? { ends: e1 } : {}) }, { fn: g, from: 2, to: 4, ...(e2 ? { ends: e2 } : {}) }] });
  assert.equal(runDsl({ ...sloped, key_figure: G("2x", co, "6", cc) }), "ok");
  assert.equal(runDsl({ ...sloped, key_figure: { ...P4, segments: [[0, 0, 2, 4, "closed", "open"], [2, 6, 4, 6]] } }), "ok");
  const cont = {
    text: "Graph the function that is {given.m}x for 0 ≤ x < 2 and {given.a} for 2 ≤ x ≤ 4, and write it as cases.",
    given: { m: 2, a: 4 },
    answer: "f(x) = \\begin{cases} 2x, & 0 \\le x < 2 \\\\ 4, & 2 \\le x \\le 4 \\end{cases}",
    show_as: "math",
    check: 'Piecewise("f(x)", [given.m*P("x"), Interval(0,2,"[)")], [given.a, Interval(2,4,"[]")])',
    figure: P4,
  };
  assert.equal(runDsl({ ...cont, key_figure: G("2x", null, "4", null) }), "ok");
  assert.equal(runDsl({ ...cont, key_figure: G("2x", cc, "4", cc) }), "ok");
  const jump = {
    ...cont,
    given: { m: 2, a: 1 },
    answer: cont.answer.replace("4, & 2", "1, & 2"),
  };
  assert.match(runDsl({ ...jump, key_figure: G("2x", cc, "1", cc) }), /^look:.*two closed dots at x = 2/);

  // Non-polynomial graph: ln(x)/ln(2) + 2 matches log_2(x) + 2 by exact change of base.
  const W = { plane: [[-6, 6], [-8, 8]] };
  const logProb = { text: "Graph \\(y = \\log_2 x + 2\\). What is y when x is 1?", answer: "2", show_as: "math", check: '(log(P("x"),2)+2).at(1)', figure: W };
  assert.equal(runDsl({ ...logProb, key_figure: { ...W, curves: [{ fn: "ln(x)/ln(2) + 2" }] } }), "ok");
  assert.match(runDsl({ ...logProb, key_figure: { ...W, curves: [{ fn: "log2(x) - 2" }] } }), /^look:/);
});

test("valid-key twin shapes for kept points, set clocks, side lines, histograms and blank bars stay ok", () => {
  const nl = { line: [-6, 6], step: 1 }, N = (...points) => ({ ...nl, points });
  // 1-2: kept midpoint / kept opposites plotted while distance is asked.
  assert.equal(runDsl({
    text: "Plot the number halfway between {given.a} and {given.b}. How far is it from {given.b}?",
    given: { a: 1, b: 5 }, answer: "2", check: 'keep("mid", (given.a+given.b)/2)\ngiven.b-(given.a+given.b)/2',
    figure: nl, key_figure: N(3),
  }), "ok");
  assert.equal(runDsl({
    text: "Plot the opposites of {given.a} and {given.b}. How far apart are they?",
    given: { a: 1, b: 5 }, answer: "4", check: 'keep("p", -given.a)\nkeep("q", -given.b)\ngiven.b-given.a',
    figure: nl, key_figure: N(-1, -5),
  }), "ok");
  assert.match(runDsl({
    text: "Plot {given.a} and its opposite. What is the opposite?",
    given: { a: 4 }, answer: "-4", check: 'keep("start", given.a)\n-given.a',
    figure: nl, key_figure: N(4, -3),
  }), /^(?!look: ).*key_figure/);

  // 3: clock already set on sheet, key draws halfway time while end time is asked.
  const ck = (text, extra) => ({ text, given: { s: "3:00" }, answer: "4:00", check: "Time(given.s).add(60)", ...extra });
  assert.equal(runDsl({ ...ck("Class starts at {given.s} and lasts 60 minutes. Draw the time after the first 30 minutes. When does it end?", {
    figure: { clock: "3:00" }, check: 'keep("half", Time(given.s).add(30))\nTime(given.s).add(60)',
  }), key_figure: { clock: "3:30" } }), "ok");
  assert.equal(runDsl({ ...ck("Class starts at {given.s} and lasts 60 minutes. Draw the time after the first 30 minutes. When does it end?", {
    figure: { clock: "3:00" },
  }), key_figure: { clock: "3:30" } }), "ok");
  assert.match(runDsl({ ...ck("Class starts at {given.s} and lasts 60 minutes. Draw the time 60 minutes later. What time is it?", {
    figure: { clock: "" },
  }), key_figure: { clock: "5:00" } }), /^(?!look: ).*key_figure draws a clock/);

  // 4: step graph with y = 2x drawn beside it; sloped pieces beside a second function y = x.
  const P4 = { plane: [[0, 4], [0, 8]] }, co = ["closed", "open"], oc = ["open", "closed"], cc = ["closed", "closed"];
  const Sg = (y, e) => y.map((v, i) => [i, v, i + 1, v, ...e]);
  const st = {
    text: "Parking costs $2 for each started hour, so \\(2\\), \\(4\\) and \\(6\\) dollars. Write the cost for 0 < x ≤ 3 hours as cases and graph it. On the same plane draw \\(y = 2x\\) from 0 to 3.",
    answer: "f(x) = \\begin{cases} 2, & 0 < x \\le 1 \\\\ 4, & 1 < x \\le 2 \\\\ 6, & 2 < x \\le 3 \\end{cases}",
    show_as: "math", check: 'Piecewise("f(x)", [2*1, Interval(0,1,"(]")], [2*2, Interval(1,2,"(]")], [2*3, Interval(2,3,"(]")])', figure: P4,
  };
  assert.equal(runDsl({ ...st, key_figure: { ...P4, segments: Sg([2, 4, 6], oc), curves: [{ fn: "2x", from: 0, to: 3 }] } }), "ok");
  assert.equal(runDsl({ ...st, key_figure: { ...P4, segments: Sg([2, 4, 6], oc), curves: [{ fn: "2x" }] } }), "ok");
  const pw = {
    text: "Graph the function that is {given.m}x for 0 ≤ x < 2 and {given.a} for 2 ≤ x ≤ 4, and write it as cases. On the same plane draw \\(y = x\\) for 0 ≤ x ≤ 2.",
    given: { m: 2, a: 1 }, answer: "f(x) = \\begin{cases} 2x, & 0 \\le x < 2 \\\\ 1, & 2 \\le x \\le 4 \\end{cases}",
    show_as: "math", check: 'Piecewise("f(x)", [given.m*P("x"), Interval(0,2,"[)")], [given.a, Interval(2,4,"[]")])', figure: P4,
  };
  assert.match(runDsl({ ...pw, key_figure: { ...P4, curves: [{ fn: "2x", from: 0, to: 2, ends: co }, { fn: "1", from: 2, to: 4, ends: cc }, { fn: "x", from: 0, to: 2, ends: cc }] } }), /^look: (?!.*two closed dots)(?!.*piecewise)/);

  // 5-8: raw-data histograms (first/sum/range), counts named votes, out-of-range left out as asked, and wrong either way.
  const E = [0, 10, 20, 30], H = (...histogram) => ({ histogram, edges: E }), T = [3, 12, 15, 18, 22, 27];
  const h = (text, given, answer, check) => ({ text: text + " The classes are 0 to 10, 10 to 20 and 20 to 30.", given, answer, check });
  assert.equal(runDsl({ ...h("Times: {given.t}. Draw a histogram. What is the first time?", { t: T }, "3", "given.t[0]"), key_figure: H(1, 3, 2) }), "ok");
  assert.equal(runDsl({ ...h("Times: {given.t}. Draw a histogram. What do the times add to?", { t: T }, "97", "sum(given.t)"), key_figure: H(1, 3, 2) }), "ok");
  assert.equal(runDsl({ ...h("Times: {given.t}. Draw a histogram. How far apart are the first and last times?", { t: T }, "24", "given.t[5]-given.t[0]"), key_figure: H(1, 3, 2) }), "ok");
  assert.equal(runDsl({ ...h("The class counts are {given.votes}. Draw the histogram. How many in all?", { votes: [1, 3, 2] }, "6", "sum(given.votes)"), key_figure: H(1, 3, 2) }), "ok");
  assert.equal(runDsl({ ...h("Times: {given.t}. Draw a histogram of the times up to 30 only. How many times are there in all?", { t: [3, 12, 15, 18, 22, 27, 45] }, "7", "len(given.t)"), key_figure: H(1, 3, 2) }), "ok");
  assert.match(runDsl({ ...h("Times: {given.t}. Draw a histogram. What do the times add to?", { t: T }, "97", "sum(given.t)"), key_figure: H(2, 3, 1) }), /^look:.*histogram/);

  // 9: single empty bar left unchanged when asking what fraction is not shaded.
  assert.equal(runDsl({
    text: "What fraction of the bar is not shaded?", figure: { shaded: "0/4" }, answer: "1", check: "1-F(figure.shaded)", key_figure: { shaded: "0/4" },
  }), "ok");
});

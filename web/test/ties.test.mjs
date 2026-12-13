// The words a student reads, the picture beside them and the code that checks the answer are about one problem.
// Each test holds a way they once came apart with nothing said, and what the tie must still let through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");

// One problem through the checker: "ok", "look: " and what is to be looked at again, or its notes.
function said(result) { return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok"; }
function run(problem) {
  return said(K.checkPack({ problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] })[0]);
}

/* ---------- the key's picture and the answer ---------- */

const LINE = { line: [-5, 5], labels: "all" };
const PLANE = { plane: [[-5, 5], [-5, 5]] };

test("a ray shaded on the key is the inequality that is the answer", () => {
  const solve = { text: "Solve \\(2x > 6\\) and graph it.", answer: "x > 3", show_as: "math", check: 'return P("x").mul(2).where(">", 6);', figure: LINE };
  assert.match(run({ ...solve, key_figure: { ...LINE, shade: [[3, "left", "closed"]] } }), /^key_figure shades x ≤ 3, and the answer is x > 3\. The key's picture has to show the answer/);
  assert.match(run({ ...solve, key_figure: { ...LINE, shade: [[3, "right"]] } }), /^key_figure shades x ≥ 3, and the answer is x > 3/);
  assert.match(run({ ...solve, key_figure: { ...LINE, shade: [[4, "right", "open"]] } }), /^key_figure shades x > 4, and the answer is x > 3/);
  // The ray that is the answer is vouched for by the answer: its 3 is not a number nothing checked.
  assert.equal(run({ ...solve, key_figure: { ...LINE, shade: [[3, "right", "open"]] } }), "ok");
  // Two rays, a stretch between two numbers, and an answer the check hands back as text.
  const outside = { text: "Solve \\(x^2 > 4\\) and graph it.", answer: "x < -2 \\text{ or } x > 2", show_as: "math", check: 'return P("x").pow(2).where(">", 4);', figure: LINE };
  assert.equal(run({ ...outside, key_figure: { ...LINE, shade: [[-2, "left", "open"], [2, "right", "open"]] } }), "ok");
  assert.match(run({ ...outside, key_figure: { ...LINE, shade: [[-2, 2, "open", "open"]] } }), /^key_figure shades -2 < x < 2, and the answer is x < -2 or x > 2/);
  // Every number: the whole line is shaded, and a ray is not the answer.
  const every = { text: "Solve \\(x^2 + 1 > 0\\) and graph it.", answer: "all real numbers", check: 'return P("x").pow(2).add(1).where(">", 0);', figure: LINE };
  assert.equal(run({ ...every, key_figure: { ...LINE, shade: [["all"]] } }), "ok");
  assert.match(run({ ...every, key_figure: { ...LINE, shade: [[0, "right"]] } }), /^key_figure shades x ≥ 0, and the answer is every number\./);
  assert.match(run({ ...solve, key_figure: { ...LINE, shade: [["all"]] } }), /^key_figure shades every number, and the answer is x > 3\./);
  // The worksheet's own ray, where the problem asks which inequality it shows, is read by the check or asked about.
  const shown = { text: "Which inequality does the number line show?", answer: "x > 3", show_as: "math", figure: { ...LINE, shade: [[3, "left", "open"]] } };
  assert.match(run({ ...shown, check: 'return Interval(3, Infinity, "()").of("x");' }), /^look: .*The worksheet's picture shades x < 3, and the answer is x > 3\. If the picture is the inequality the problem is about, the check reads it: figure\.shade\./);
  assert.equal(run({ ...shown, answer: "x < 3", check: 'var ray = figure.shade[0]; return ray[1] === "left" ? Interval(-Infinity, ray[0], "()").of("x") : Interval(ray[0], Infinity, "()").of("x");' }), "ok");
});

test("a point the key plots and the lines it draws to find it are the answer's", () => {
  const meet = { text: "Where do \\(y = x + 2\\) and \\(y = 3x\\) meet?", answer: "(1, 3)", show_as: "math", check: "var x = F(2).div(3 - 1); return Point(x, x.mul(3));", figure: PLANE };
  assert.equal(run({ ...meet, key_figure: { ...PLANE, points: [[2, 5, "{}"]] } }), "key_figure plots (2, 5), and the answer is (1, 3). The key's picture has to show the answer: plot the point where the answer is.");
  assert.match(run({ ...meet, key_figure: { ...PLANE, points: [[3, 1]] } }), /^key_figure plots \(3, 1\), and the answer is \(1, 3\)/);
  assert.equal(run({ ...meet, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 3]] } }), "ok");
  assert.equal(run({ ...meet, key_figure: { ...PLANE, points: [[1, 3, "{}"]], lines: [[0, 2, 1, 3], [0, 0, 1, 2]] } }), "key_figure draws a line through (0, 0) and (1, 2), which does not pass through the answer, (1, 3).");
  // A point the worksheet had already is not one the key plots.
  assert.equal(run({ ...meet, figure: { ...PLANE, points: [[0, 2, "A"]] }, key_figure: { ...PLANE, points: [[0, 2, "A"], [1, 3, "{}"]] } }), "ok");
});

test("the corners of a figure moved, plotted or joined on the key, are the points that are the answer", () => {
  const triangle = [[1, 1, 4, 1], [4, 1, 1, 3], [1, 3, 1, 1]];
  const flip = { text: "Reflect the triangle with corners (1, 1), (4, 1) and (1, 3) across the y-axis. Give its corners.", answer: "(-1, 1), (-4, 1), (-1, 3)", show_as: "math",
    check: "return [[1, 1], [4, 1], [1, 3]].map(function (c) { return Point(-c[0], c[1]); });", figure: { ...PLANE, segments: triangle } };
  assert.equal(run({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[-1, 1], [-4, 1], [-1, 3]] } }), "ok");
  assert.equal(run({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[-1, 1], [-4, 1], [-1, 4]] } }),
    "key_figure plots (-1, 4), which is not one of the answer's points: (-1, 1), (-4, 1), (-1, 3). The key's picture has to show the answer.");
  // Joined with segments: the triangle turned over the other axis is another answer.
  assert.equal(run({ ...flip, key_figure: { ...PLANE, segments: triangle.concat([[-1, 1, -4, 1], [-4, 1, -1, 3], [-1, 3, -1, 1]]) } }), "ok");
  assert.equal(run({ ...flip, key_figure: { ...PLANE, segments: triangle.concat([[1, -1, 4, -1], [4, -1, 1, -3], [1, -3, 1, -1]]) } }),
    "key_figure draws a segment to (1, -1), which is not one of the answer's points: (-1, 1), (-4, 1), (-1, 3). The key's picture has to show the answer.");
  // Points in any order are the same points, and one point more on the key, such as the centre of a turn, claims nothing.
  assert.equal(run({ ...flip, check: "return AnyOrder([[1, 1], [4, 1], [1, 3]].map(function (c) { return Point(-c[0], c[1]); }));",
    key_figure: { ...PLANE, segments: triangle, points: [[-4, 1], [-1, 1], [-1, 3]] } }), "ok");
  assert.equal(run({ ...flip, key_figure: { ...PLANE, segments: triangle, points: [[0, 0, "O"]] } }), "ok");
});

test("a list answer written into the blanks of the key is written in its order", () => {
  const table = { text: "Fill in the table for \\(y = 2x + 1\\).", answer: "3, 5, 7", check: "return [1, 2, 3].map(function (x) { return 2 * x + 1; });",
    figure: { table: [["x", "1", "2", "3"], ["y", "?", "?", "?"]] } };
  assert.equal(run({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "3", "5", "7"]] } }), "ok");
  assert.equal(run({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "5", "3", "7"]] } }),
    "look: key_figure fills its blanks with 5, 3, 7, and the answer is 3, 5, 7: the same numbers in another order. " +
    "If each blank takes one thing of the answer, write {answer.1}, {answer.2} and so on in those places, and the key cannot put them another way.");
  assert.equal(run({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "{answer.1}", "{answer.2}", "{answer.3}"]] } }), "ok");
  // A number that is not the answer's is asked about as any number typed on the key is.
  assert.match(run({ ...table, key_figure: { table: [["x", "1", "2", "3"], ["y", "3", "5", "9"]] } }), /^look: key_figure has 9 where the worksheet's picture has \?\. It is not an answer|^look: key_figure has 9 where the worksheet's picture has \?\. It is not the answer/);
});

test("a line or a curve the key draws is the equation that is the answer", () => {
  const line = { text: "A line passes through (0, 1) and (2, 5). Write its equation.", answer: "y = 2x + 1", show_as: "math", check: "return Line(Point(0, 1), Point(2, 5));", figure: PLANE };
  assert.equal(run({ ...line, key_figure: { ...PLANE, lines: [[0, 4, 1, 1]] } }),
    "key_figure draws a line through (0, 4) and (1, 1), and the answer is y = 2x + 1, which does not pass through (0, 4). The key's picture has to show the answer.");
  assert.equal(run({ ...line, key_figure: { ...PLANE, lines: [[0, 1, 2, 5]] } }), "ok");
  // Any two points of the line will do: these are not the two the problem states.
  assert.equal(run({ ...line, key_figure: { ...PLANE, lines: [[-1, -1, 1, 3]] } }), "ok");
  const curve = { text: "Multiply out \\((x - 3)(x + 1)\\) and graph it.", answer: "x^2 - 2x - 3", show_as: "math", check: 'return P("x").sub(3).mul(P("x").add(1));', figure: { plane: [[-4, 4], [-5, 5]] } };
  assert.match(run({ ...curve, key_figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, 2, 1] }] } }), /^key_figure draws the curve y = x\^2 \+ 2x - 3, and the answer is y = x\^2 - 2x - 3/);
  assert.equal(run({ ...curve, key_figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, -2, 1] }] } }), "ok");
});

test("a box plot is the five numbers of the data its problem gives", () => {
  const box = { text: "Find the median of {given.times}.", given: { times: [61, 70, 72, 75, 80, 84, 90] }, answer: "75", check: 'var data = Data(given.times); keep("q1", data.q1()); keep("q3", data.q3()); return data.median();' };
  assert.match(run({ ...box, key_figure: { box_plot: [61, 72, 75, 84, 90], scale: [60, 90] } }),
    /key_figure draws a box plot of 61, 72, 75, 84, 90, and the five numbers of given\.times are 61, 70, 75, 84, 90\. Draw the box plot the data gives: Data\(given\.times\)\.five\(\) in the check finds them\./);
  assert.equal(run({ ...box, key_figure: { box_plot: [61, 70, 75, 84, 90], scale: [60, 90] } }), "ok");
  // Quartiles found the other way a book finds them, the middle value counted in both halves, are the data's too.
  assert.equal(run({ ...box, check: 'var data = Data(given.times); keep("q1", data.q1("inclusive")); keep("q3", data.q3("inclusive")); return data.median();',
    key_figure: { box_plot: [61, 71, 75, 82, 90], scale: [60, 90] } }), "ok");
  // A box plot the worksheet shows, with no data beside it, is the problem's own.
  assert.equal(run({ text: "What is the median?", answer: "75", check: "return figure.box_plot[2];", figure: { box_plot: [61, 70, 75, 84, 90], scale: [60, 90] } }), "ok");
});

/* ---------- the picture and the words ---------- */

const RECTANGLE = { text: "A rectangle is 8 cm by 4 cm. What is its area?", answer: "32", check: "return 8 * 4;" };
const sides = (...labels) => ({ shape: [[0, 0], [8, 0], [8, 4], [0, 4]], sides: labels });

test("a picture that says other numbers than the words, and that no check reads, is asked about", () => {
  assert.equal(run({ ...RECTANGLE, figure: sides("6 cm", "4 cm", "", "") }),
    "look: The picture shows 6, which the problem's words do not state, and the words state 8, which the picture does not show. No check reads the picture or uses its number. " +
    "Where the picture is what the problem is about, the check reads it: figure. Where a label only repeats a number of the words, write it from a given, \"{given.long} cm\", so the two cannot differ.");
  assert.equal(run({ ...RECTANGLE, figure: sides("8 cm", "4 cm", "", "") }), "ok");
  // A label written from a given cannot differ from the words, and a check that reads the picture works from it.
  const given = { text: "A rectangle is {given.long} cm by {given.wide} cm. What is its area?", given: { long: 8, wide: 4 }, answer: "32", check: "return given.long * given.wide;" };
  assert.equal(run({ ...given, figure: sides("{given.long} cm", "{given.wide} cm", "", "") }), "ok");
  assert.equal(run({ text: "What is the area of the rectangle?", answer: "24", check: "return parseInt(figure.sides[0]) * parseInt(figure.sides[1]);", figure: sides("6 cm", "4 cm", "", "") }), "ok");
  // A picture that shows every number of the words and more goes with them: the column between, in a table.
  assert.equal(run({ text: "A recipe uses 2 cups for every 3 eggs. How many eggs go with 6 cups?", answer: "9", check: "return F(6, 2).mul(3);",
    figure: { table: [["cups", "2", "4", "6"], ["eggs", "3", "6", "?"]] } }), "ok");
  // A check that types the numbers it reads off the picture uses it. One that uses none of them does not.
  const bars = { bar_graph: [["pears", 5], ["apples", 8], ["plums", 3]] };
  assert.equal(run({ text: "How many more chose apples than pears?", answer: "3", check: "return 8 - 5;", figure: bars }), "ok");
  assert.match(run({ text: "9 children were asked. 4 chose pears. How many did not?", answer: "5", check: "return 9 - 4;", figure: bars }),
    /^look: The picture shows 5, 8 and 3, which the problem's words do not state, and the words state 4 and 9, which the picture does not show\./);
  // Where a thing is drawn, how a number line's scale runs, and the corners of a shape drawn off a grid say nothing.
  assert.equal(run({ text: "Start at 2 and make 3 hops of 4. Where do you land?", answer: "14", check: "return 2 + 3 * 4;", figure: { line: [0, 20], step: 2 } }), "ok");
  assert.equal(run({ text: "Sam has 5 apples and eats 2. How many are left?", answer: "3", check: "return 5 - 2;", figure: { objects: 5, crossed: 2 } }), "ok");
});

test("a worksheet picture that prints the answer gives it away", () => {
  const bus = { text: "A class of 30 has 12 walkers. The rest ride the bus. How many ride?", answer: "18", check: "return 30 - 12;" };
  assert.equal(run({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "30" }] } }),
    "look: The worksheet's picture shows 18, and that is the answer, so the picture gives it away. Write \"?\" where the answer goes, and show it on the key: key_figure with \"{}\" in that place. " +
    "If it is another number that happens to be the same, change one of the two.");
  assert.equal(run({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "?"]], total: "30" }] } }), "ok");
  const recipe = { text: "A recipe uses 2 cups for every 3 eggs. How many eggs go with 6 cups?", answer: "9", check: "return F(6, 2).mul(3);" };
  assert.match(run({ ...recipe, figure: { table: [["cups", "2", "4", "6"], ["eggs", "3", "6", "9"]] } }), /^look: The worksheet's picture shows 9, and that is the answer/);
  // Reading a value off a picture is a task of its own: the picture is meant to show it.
  assert.equal(run({ text: "How many goals did Ana score?", answer: "7", check: "return Number(figure.table[1][1]);", figure: { table: [["Ben", "4"], ["Ana", "7"]] } }), "ok");
  // A number the words state already is given away by the words, if by anything.
  assert.equal(run({ text: "Each of 18 tables seats 1 child, and 12 are taken. The class of 30 fills them. How many still stand?", answer: "12", check: "return 30 - 18;",
    figure: { strip: [{ parts: [[18, "18"], [12, "12"]], total: "30" }] } }), "ok");
  // A worked example shows its answer on purpose.
  assert.deepEqual(K.checkPack({ example: { ...bus, text: { en: bus.text }, steps: { en: ["Take 12 from 30: {}."] }, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "30" }] } } })[0].doubts, []);
});

test("what a picture says holds together: a strip's parts, a triangle's sides, a right angle, an angle's label", () => {
  const bus = { text: "A class of 30 has 12 walkers. The rest ride the bus. How many ride?", answer: "18", check: "return 30 - 12;" };
  assert.equal(run({ ...bus, figure: { strip: [{ parts: [[12, "12"], [18, "18"]], total: "35" }] } }), "The worksheet's picture has a strip whose parts are labelled 12 and 18, which make 30, under a total of 35.");
  assert.equal(run({ ...bus, key_figure: { strip: [{ parts: [[12, "12 walk"], [18, "{} ride"]], total: "30" }] } }), "ok");
  assert.match(run({ ...bus, key_figure: { strip: [{ parts: [[12, "12"], [18, "19"]], total: "30" }] } }), /^key_figure has a strip whose parts are labelled 12 and 19, which make 31, under a total of 30\./);
  const round = { text: "What is the distance round the triangle?", check: "return figure.sides.reduce(function (sum, side) { return sum + parseInt(side); }, 0);" };
  assert.equal(run({ ...round, answer: "17", figure: { shape: [[0, 0], [8, 0], [3, 4]], sides: ["3 cm", "4 cm", "10 cm"] } }),
    "The worksheet's picture labels a triangle's sides 3, 4 and 10, and no triangle has those: the two shorter sides together are longer than the third.");
  assert.equal(run({ ...round, answer: "12", figure: { shape: [[0, 0], [4, 0], [0, 3]], sides: ["4 cm", "5 cm", "3 cm"] } }), "ok");
  assert.equal(run({ ...round, answer: "9", check: "return 4 + 5;", figure: { shape: [[0, 0], [4, 0], [0, 3]], sides: ["4 cm", "5 cm", "?"] }, text: "Two sides are 4 cm and 5 cm. How long are they together?" }), "ok");
  const third = { text: "The two shorter sides of a right triangle are 3 cm and 4 cm. How long is the third?", answer: "5", check: "return root(3 * 3 + 4 * 4);" };
  const marked = (corner) => ({ scene: [{ polygon: [[1, 1], [5, 1], corner] }, { arc: [0, 90], at: [1, 1], as: "square", size: 0.4 }, { label: "3 cm", at: [0.3, 2.5] }, { label: "4 cm", at: [3, 0.6] }] });
  assert.equal(run({ ...third, figure: marked([2, 4]) }), "The worksheet's picture marks a right angle at (1, 1), and what is drawn there is not one. Mark a right angle where two sides meet at 90°.");
  assert.equal(run({ ...third, figure: marked([1, 4]) }), "ok");
  const kind = { text: "Is the angle acute or obtuse?", answer: "acute", show_as: "text", given: { square: 90 },
    check: 'var arc = figure.scene[0].arc; return arc[1] - arc[0] < given.square ? "acute" : "obtuse";' };
  assert.match(run({ ...kind, text: "A right angle is {given.square}°. Is the angle acute or obtuse?", figure: { scene: [{ arc: [0, 35], at: [1, 1], rays: 4 }, { label: "45°", at: [2.7, 1.5] }] } }),
    /^look: The worksheet's picture labels an angle 45°, and the angle it draws is 35°\. An angle is drawn at the size its label says\./);
  assert.equal(run({ ...kind, text: "A right angle is {given.square}°. Is the angle acute or obtuse?", figure: { scene: [{ arc: [0, 35], at: [1, 1], rays: 4 }, { label: "35°", at: [2.7, 1.5] }] } }), "ok");
});

test("numbers a picture writes as text are read as numbers by the check, or it is told", () => {
  const bond = { text: "What is the whole?", figure: { bond: ["?", "5", "3"] } };
  assert.equal(run({ ...bond, answer: "53", check: "return figure.bond[1] + figure.bond[2];" }),
    "check could not be used. It reads a number of the picture as text: with the picture's numbers as text it gives 53, and with them as numbers 8. " +
    'Text joins where numbers add, "5" + "3" is "53", so say which is meant: Number(figure.bond[1]) or F(figure.bond[1]) for the number, String(...) for the text.');
  assert.match(run({ ...bond, answer: "8", check: "return figure.bond[1] + figure.bond[2];" }), /^check could not be used\. It reads a number of the picture as text/);
  assert.equal(run({ ...bond, answer: "8", check: "return Number(figure.bond[1]) + Number(figure.bond[2]);" }), "ok");
  assert.equal(run({ ...bond, answer: "8", check: "return F(figure.bond[1]).add(figure.bond[2]);" }), "ok");
  // A cell handed back as it is, a cell set beside text, and the blank looked for are the same either way.
  const goals = { figure: { table: [["Ben", "4"], ["Ana", "7"], ["Cy", "?"]] } };
  assert.equal(run({ ...goals, text: "How many goals did Ana score?", answer: "7", check: "return figure.table[1][1];" }), "ok");
  assert.equal(run({ ...goals, text: "Whose goals are not known?", answer: "Cy", show_as: "text", check: 'return figure.table.filter(function (row) { return row[1] === "?"; })[0][0];' }), "ok");
  // A cell set beside the text it is, to find a row, joins nothing: read as a number it finds no row, and that is not another answer.
  assert.equal(run({ ...goals, text: "Who scored 7 goals?", answer: "Ana", show_as: "text", check: 'return figure.table.filter(function (row) { return row[1] === "7"; })[0][0];' }), "ok");
  assert.equal(run({ ...goals, text: "Who scored 7 goals?", answer: "Ana", show_as: "text", check: "return figure.table.filter(function (row) { return Number(row[1]) === 7; })[0][0];" }), "ok");
  assert.match(run({ ...goals, text: "How many goals did Ben and Ana score together?", answer: "11", check: "return figure.table[0][1] + figure.table[1][1];" }),
    /^check could not be used\. It reads a number of the picture as text: with the picture's numbers as text it gives 47, and with them as numbers 11\./);
});

test("the number in 'color 3 apples' is the number the picture asks for", () => {
  const apples = { answer: "3", check: "return figure.any;", figure: { objects: 6, mark: "color", any: 3 } };
  assert.equal(run({ ...apples, text: "Color 4 apples." }),
    "The picture asks for 3 to be marked (any = 3), and the en text does not say 3: it says 4. The number in the words and the number in the picture have to be the same.");
  assert.equal(run({ ...apples, text: "Color 3 apples." }), "ok");
  assert.equal(run({ ...apples, text: { en: "Color three apples.", es: "Colorea tres manzanas." } }), "ok");
  assert.match(run({ ...apples, text: { en: "Color three apples.", es: "Colorea cuatro manzanas." } }), /and the es text does not say 3\./);
  // Words that say no number leave the count to the picture.
  assert.equal(run({ ...apples, text: "Color some apples, as many as your teacher says." }), "ok");
});

/* ---------- what the problem gives ---------- */

const SHIRTS = { text: "Two shirts cost ${given.price} each, with {given.tax}% tax. What is the total?", given: { price: 20, tax: 8 }, answer: "$40.00" };

test("a number the problem gives and no check reads is asked about", () => {
  assert.equal(run({ ...SHIRTS, check: "return F(2).mul(given.price);" }),
    "look: The problem gives tax, and no check reads it. A number the problem gives is one its answer comes from: read given.tax in the check. " +
    "Where it is there to be left out, as in a problem that asks which number is not needed, the check says so: extra(given.tax).");
  assert.equal(run({ ...SHIRTS, answer: "$43.20", check: "return F(2).mul(given.price).mul(F(100 + given.tax, 100));" }), "ok");
  assert.equal(run({ ...SHIRTS, check: "extra(given.tax); return F(2).mul(given.price);" }), "ok");
  // Read by another name, read whole, or written out as the number it is: each is a way of using it.
  assert.equal(run({ ...SHIRTS, answer: "$43.20", check: 'return F(2).mul(given["price"]).mul(F(100 + given["tax"], 100));' }), "ok");
  assert.equal(run({ ...SHIRTS, answer: "$43.20", check: "var g = given; return F(2).mul(g.price).mul(F(100 + g.tax, 100));" }), "ok");
  assert.equal(run({ ...SHIRTS, answer: "$43.20", check: "return F(2).mul(20).mul(F(100 + 8, 100));" }), "ok");
  // A word the problem gives, a name or a day, is not a number to work from.
  assert.equal(run({ text: "{given.who} has {given.n} cards and gets 4 more. How many now?", given: { who: "Rosa", n: 5 }, answer: "9", check: "return given.n + 4;" }), "ok");
  // A given the picture prints is read by a check that reads the picture.
  assert.equal(run({ text: "What is the area of the rectangle?", given: { long: 8, wide: 4 }, answer: "32", check: "return parseInt(figure.sides[0]) * parseInt(figure.sides[1]);",
    figure: sides("{given.long} cm", "{given.wide} cm", "", "") }), "ok");
});

test("the parts of a problem are taken together: a given one part reads is read", () => {
  const whole = (given, a, b) => K.checkPack({ problem: [{ id: "p", level: "practice", text: { en: "A shirt costs ${given.price} and tax is {given.tax}%." }, given, part: [
    { text: { en: "What do 2 shirts cost before tax?" }, answer: "$40.00", check: a, solution: { en: ["{}"] } },
    { text: { en: "What is the tax on one shirt?" }, answer: "$1.60", check: b, solution: { en: ["{}"] } }] }] }).map(said);
  assert.deepEqual(whole({ price: 20, tax: 8 }, "return F(2).mul(given.price);", "return F(given.price).mul(given.tax).div(100);"), ["ok", "ok"]);
  const unread = whole({ price: 20, tax: 8, shirts: 5 }, "return F(2).mul(given.price);", "return F(given.price).mul(given.tax).div(100);");
  assert.match(unread[0], /^look: The problem gives shirts, and no check reads it\./);
  assert.equal(unread[1], "ok");
});

/* ---------- an expression printed and the one worked on ---------- */

test("an expression is given once: the words print it and the check reads the same one", () => {
  const given = { text: "Simplify \\({given.e}\\).", given: { e: "3(2x - 4) + 5x" }, answer: "11x - 12", show_as: "math", check: "return P(given.e);" };
  assert.equal(run(given), "ok");
  // Inside math it is set as the expression it is. In a sentence it is printed as it was typed.
  assert.equal(K.fill("Simplify \\({given.e}\\). Then factor {given.e}.", { given: { e: "x^2 - 5x + 6" } }), "Simplify \\(x^2 - 5x + 6\\). Then factor x^2 - 5x + 6.");
  // P reads what a problem prints: a product with no sign, a fraction, one polynomial over another, several letters.
  const value = (code) => { const result = K.runCheck(code, null, null); return result.error || K.plainMath(K.tex(result.value)); };
  assert.equal(value('return P("2x");'), "2x");
  assert.equal(value('return P("x^2 - 5x + 6").factored();'), "(x - 2)(x - 3)");
  assert.equal(value('return P("\\\\frac{x}{2} + 1");'), "(x + 2)/2");
  assert.equal(value('return P("(x + 1)/(x - 1)");'), "(x + 1)/(x - 1)");
  assert.equal(value('return P("2ab + b^2");'), "2ab + b^2");
  assert.equal(value('return P("3(2x - 4) + 5x").at(2);'), "10");
  assert.match(value('return P("x +");'), /^P\("x \+"\) cannot be read as an expression: .*Write it as the problem prints it, P\("3\(2x - 4\) \+ 5x"\), or build it: P\("x"\)\.mul\(2\)\.sub\(4\)\.$/);
  assert.match(value('return P("xy");'), /P takes one letter at a time/);
  // A statement of logic the same way, and a word stays a word.
  assert.equal(run({ text: "Is \\({given.s}\\) true whatever p and q are?", given: { s: "(p and q) -> p" }, answer: "yes", show_as: "text", check: 'return Logic(given.s).always() ? "yes" : "no";' }), "ok");
  // Its brackets are kept as they were typed. A word, and a number with its unit, are text wherever they stand.
  assert.equal(K.fill("\\({given.s}\\), {given.s}, {given.day}, {given.cups}", { given: { s: "(p and q) -> p", day: "Monday", cups: "2 cups" } }),
    "\\((p \\land q) \\to p\\), (p and q) -> p, Monday, 2 cups");
  assert.equal(K.fill("\\({given.day}\\) \\({given.speed}\\) \\({given.cups}\\)", { given: { day: "Monday", speed: "5 m/s", cups: "2 cups" } }),
    "\\(\\text{Monday}\\) \\(\\text{5 m/s}\\) \\(\\text{2 cups}\\)");
});

test("an expression a check types that is a sign or a number away from the one printed is asked about", () => {
  const factor = { text: "Factor \\(x^2 - 5x + 6\\).", show_as: "math" };
  assert.equal(run({ ...factor, answer: "(x + 2)(x + 3)", check: "return P(1, 5, 6).factored();" }),
    "look: check builds x^2 + 5x + 6, and the problem prints x^2 - 5x + 6: a sign or a number differs. Give the expression once, in a given, and the words and the check read the same one: " +
    'e = "x^2 - 5x + 6" under [problem.given], \\({given.e}\\) in the text and P(given.e) in the check.');
  assert.equal(run({ ...factor, answer: "(x - 2)(x - 3)", check: "return P(1, -5, 6).factored();" }), "ok");
  assert.match(run({ ...factor, answer: "(x - 1)(x - 4)", check: "return P(1, -5, 4).factored();" }), /^look: check uses 4, which the problem does not state\..* check builds x\^2 - 5x \+ 4, and the problem prints x\^2 - 5x \+ 6/);
  // The same polynomial in the problem's own letter, and one built on the way that is nothing like it.
  assert.equal(run({ text: "Factor \\(t^2 - 5t + 6\\).", show_as: "math", answer: "(t - 2)(t - 3)", check: 'return P(1, -5, 6).at(P("t")).factored();' }), "ok");
  assert.equal(run({ ...factor, answer: "(x - 2)(x - 3)", check: 'return P(1, -5).mul(P("x")).add(6).factored();' }), "ok");
  // A trap is read like the check, and an expression typed whole is the answer written down.
  assert.match(run({ ...factor, answer: "(x - 2)(x - 3)", check: "return P(1, -5, 6).factored();", trap: "return P(1, 5, 6).factored();" }), /^look: trap builds x\^2 \+ 5x \+ 6, and the problem prints x\^2 - 5x \+ 6/);
  assert.match(run({ text: "Simplify \\(3(2x - 4) + 5x\\).", answer: "11x + 12", show_as: "math", check: 'return P("3(2x + 4) + 5x");' }),
    /^check only writes the answer down\..* An expression the problem prints is given once and read by both: e = "3\(2x - 4\) \+ 5x" under \[problem\.given\], \\\(\{given\.e\}\\\) in the text and P\(given\.e\) in the check\.$/);
  // A statement of logic typed apart from the one printed.
  const always = { text: "Is \\((p \\land q) \\to p\\) true whatever p and q are?", answer: "yes", show_as: "text" };
  assert.match(run({ ...always, answer: "no", check: 'return Logic("(p or q) -> p").always() ? "yes" : "no";' }),
    /^look: check writes \(p or q\) -> p, and the problem prints \(p ∧ q\) → p: another statement\. Give it once, in a given, and the words and the check read the same one: \{given\.s\} in the text and Logic\(given\.s\) in the check\./);
  assert.equal(run({ ...always, check: 'return Logic("(p and q) -> p").always() ? "yes" : "no";' }), "ok");
});

test("a graph the key draws from an expression is the answer's, and one the engine cannot read is said", () => {
  const through = { text: "Write the equation of the line with slope 2 that crosses the y axis at -3, and graph it.", answer: "y = 2x - 3", show_as: "math",
    check: "return Line(Point(0, -3), 2);", figure: PLANE };
  const key = (curve) => ({ ...PLANE, curves: [curve] });
  // The answer itself, as the pack file hands it on where the key says "{}", and the same function typed another way.
  for (const fn of ["y = 2x - 3", "2x - 3", "f(x) = 2(x - 1) - 1"]) { assert.equal(run({ ...through, key_figure: key({ fn }) }), "ok", fn); }
  assert.equal(run({ ...through, key_figure: key({ relation: "2x - y = 3" }) }), "ok");
  assert.match(run({ ...through, key_figure: key({ fn: "2x + 3" }) }),
    /^key_figure draws the curve y = 2x \+ 3, and the answer is y = 2x - 3: the two differ near \(-?[\d.]+, -?[\d.]+\)\. The key's picture has to show the answer: write "\{\}" for the expression and the key draws the answer itself\.$/);
  assert.match(run({ ...through, key_figure: key({ relation: "x - 2y = 3" }) }), /^key_figure draws the curve x - 2y = 3, and the answer is y = 2x - 3: the two differ near/);
  assert.match(run({ ...through, key_figure: key({ fn: "2x - (3" }) }), /^key_figure draws a curve from "2x - \(3", and it cannot be read as math\.$/);
  // An equation in x and y: the same curve written another way is the same curve.
  const circle = { text: "Write the equation of the circle centred at the origin with radius {given.r}.", answer: "x^2 + y^2 = 25", show_as: "math", check: 'return Equation(P("x^2 + y^2"), given.r * given.r);', given: { r: 5 }, figure: PLANE };
  const round = (relation) => ({ plane: [[-6, 6], [-6, 6]], curves: [{ relation }] });
  for (const relation of ["x^2 + y^2 = 25", "y^2 = 25 - x^2", "2x^2 + 2y^2 = 50"]) { assert.equal(run({ ...circle, key_figure: round(relation) }), "ok", relation); }
  assert.match(run({ ...circle, key_figure: round("x^2 + y^2 = 5") }), /^key_figure draws the curve x\^2 \+ y\^2 = 5, and the answer is x\^2 \+ y\^2 = 25/);
  // A region the key shades is where the answer's inequality holds.
  const half = { text: "Solve \\(2x - 1 \\ge 3\\) and shade the solutions on the plane.", answer: "x >= 2", show_as: "math", check: 'return P("2x - 1").where(">=", 3);', figure: PLANE };
  const shaded = (where) => ({ ...PLANE, shade: [{ where }] });
  assert.equal(run({ ...half, key_figure: shaded(["x >= 2"]) }), "ok");
  assert.equal(run({ ...half, key_figure: shaded(["2x - 1 >= 3"]) }), "ok");
  assert.match(run({ ...half, key_figure: shaded(["x <= 2"]) }), /^key_figure shades where x <= 2, and the answer is x >= 2: the two differ at/);
  // An answer that is a number says nothing about a graph on the key.
  assert.equal(run({ text: "The graph of \\(f(x) = x^2 - 4\\) is drawn on the key. What is \\(f(3)\\)?", answer: "5", check: 'return P("x^2 - 4").at({ x: 3 });', key_figure: key({ fn: "x^2 - 4" }) }), "ok");
});

test("a curve the picture draws beside a graph the words print is that graph, or the check reads it", () => {
  const zeros = { text: "The graph shows \\(y = x^2 - 2x - 3\\). What are its zeros?", answer: "-1, 3", check: "return P(1, -2, -3).roots();" };
  assert.equal(run({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, 2, 1] }] } }),
    "look: The picture draws y = x^2 + 2x - 3, and the problem prints y = x^2 - 2x - 3. If the picture is that graph, draw the one the words print. If it is another, the check reads it: figure.");
  assert.equal(run({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ poly: [-3, -2, 1] }] } }), "ok");
  // A line through two points, set beside a printed y = mx + b.
  const line = { text: "The graph shows \\(y = 2x + 1\\). What is y when x is 2?", answer: "5", check: "return 2 * 2 + 1;" };
  assert.match(run({ ...line, figure: { plane: [[-5, 5], [-5, 5]], lines: [[0, 4, 1, 1]] } }), /^look: The picture draws y = -3x \+ 4, and the problem prints y = 2x \+ 1\./);
  assert.equal(run({ ...line, figure: { plane: [[-5, 5], [-5, 5]], lines: [[0, 1, 2, 5]] } }), "ok");
  // A curve drawn from its function is set beside the printed graph the same way, place by place.
  assert.equal(run({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ fn: "x^2 + 2x - 3" }] } }),
    "look: The picture draws y = x^2 + 2x - 3, and the problem prints y = x^2 - 2x - 3. If the picture is that graph, draw the one the words print. If it is another, the check reads it: figure.");
  for (const fn of ["x^2 - 2x - 3", "y = (x - 3)(x + 1)", "f(x) = (x - 1)^2 - 4"]) { assert.equal(run({ ...zeros, figure: { plane: [[-4, 4], [-5, 5]], curves: [{ fn }] } }), "ok", fn); }
  assert.match(run({ ...line, figure: { plane: [[-5, 5], [-5, 5]], curves: [{ fn: "2 sin(x)" }] } }), /^look: The picture draws y = 2 sin\(x\), and the problem prints y = 2x \+ 1\./);
  // Another curve than the one printed, as the graph of g beside a printed f, is read by the check.
  assert.equal(run({ text: "The graph of g is drawn. How far up was \\(f(x) = x^2\\) moved to make it?", answer: "3",
    check: "return figure.curves[0].poly[0];", figure: { plane: [[-4, 4], [-2, 8]], curves: [{ poly: [3, 0, 1] }] } }), "ok");
});

/* ---------- two languages, and the unit ---------- */

test("each language states the same numbers, in the same places", () => {
  const share = { answer: "4", check: "return 24 / 6;" };
  assert.equal(run({ ...share, text: { en: "Share 24 apples among 6 children. How many each?", es: "Reparte 25 manzanas entre 6 niños. ¿Cuántas para cada uno?" } }),
    "look: The text states 24 in en and not in es, and 25 in es and not in en. Each language says the same problem, so each states the same numbers.");
  assert.equal(run({ ...share, text: { en: "Share 24 apples among 6 children. How many each?", es: "Reparte 6 manzanas entre 24 niños. ¿Cuántas para cada uno?" } }),
    "look: The numbers come in another order in es (6, 24) than in en (24, 6). If the two say the same thing, state the numbers once, as givens, and each language prints the same number for the same thing: {given.apples}.");
  // A number in words in one language and in digits in the other is the same number, and an article is not a 1.
  assert.equal(run({ ...share, text: { en: "Share 24 apples among six children. How many each?", es: "Reparte 24 manzanas entre 6 niños. ¿Cuántas para cada uno?" } }), "ok");
  assert.equal(run({ answer: "36", check: "return 12 * 3;", text: { en: "A box holds 12 eggs. How many are in 3 boxes?", es: "Una caja tiene 12 huevos. ¿Cuántos hay en 3 cajas?" } }), "ok");
  // Givens tie each number to its place, whatever order a language says them in.
  const given = { given: { apples: 24, children: 6 }, answer: "4", check: "return given.apples / given.children;" };
  assert.equal(run({ ...given, text: { en: "Share {given.apples} apples among {given.children} children. How many each?", es: "Entre {given.children} niños se reparten {given.apples} manzanas. ¿Cuántas para cada uno?" } }), "ok");
  assert.equal(run({ ...given, text: { en: "Share {given.apples} apples among {given.children} children. How many each?", es: "Se reparten {given.apples} manzanas. ¿Cuántas para cada uno?" } }),
    "look: The text prints {given.children} in en and not in es. Each language says the same problem, so each prints the same givens.");
  // A language that writes its numbers another way states the same number.
  assert.equal(run({ answer: "5", check: 'return F("2.5").mul(2);', numbers: { es: { decimal: "," } }, text: { en: "A lap is 2.5 km. How long are 2 laps?", es: "Una vuelta mide 2,5 km. ¿Cuánto miden 2 vueltas?" } }), "ok");
});

test("an amount has the same unit in each language", () => {
  const card = { answer: "28", check: "return 7 * 4;" };
  assert.equal(run({ ...card, text: { en: "A card is 7 cm by 4 cm. Find its area.", es: "Una tarjeta mide 7 m por 4 cm. Halla su área." } }),
    "look: The text says 7 cm in en and 7 m in es: two units for one amount. Each language gives the same amounts in the same units.");
  assert.equal(run({ answer: "750", check: "return 250 * 3;", text: { en: "A lap is 250 meters. How far are 3 laps?", es: "Una vuelta mide 250 kilómetros. ¿Cuánto son 3 vueltas?" } }),
    "look: The text says 250 meters in en and 250 kilómetros in es: two units for one amount. Each language gives the same amounts in the same units.");
  assert.match(run({ answer: "28", given: { long: 7, wide: 4 }, check: "return given.long * given.wide;",
    text: { en: "A card is {given.long} cm by {given.wide} cm. Find its area.", es: "Una tarjeta mide {given.long} m por {given.wide} cm. Halla su área." } }),
    /^look: The text says \{given\.long\} cm in en and \{given\.long\} m in es: two units for one amount\./);
  // The name of a unit in one language and its sign in the other are one unit, and "in" is not inches.
  assert.equal(run({ ...card, text: { en: "A card is 7 centimeters by 4 centimeters. Find its area.", es: "Una tarjeta mide 7 cm por 4 cm. Halla su área." } }), "ok");
  assert.equal(run({ answer: "8", check: "return 5 + 3;", text: { en: "Ana has 5 in a bag and 3 in a box. How many in all?", es: "Ana tiene 5 en una bolsa y 3 en una caja. ¿Cuántos en total?" } }), "ok");
  assert.equal(run({ answer: "14", check: "return 3 * 4 + 2;", text: { en: "Find \\(3m + 2\\) when m is 4.", es: "Halla \\(3m + 2\\) cuando m es 4." } }), "ok");
});

test("the unit of the answer is the one the question asks for, the same in each language", () => {
  const area = { text: "A rectangle is 7 cm by 4 cm. What is its area?", answer: "28", check: "return 7 * 4;" };
  assert.equal(run({ ...area, unit: "cm" }), 'look: The en text asks for an area, and the unit of the answer is "cm". An area is in square units: "cm²".');
  ["cm²", "cm^2", "square centimeters", "sq cm"].forEach((unit) => assert.equal(run({ ...area, unit }), "ok", unit));
  assert.equal(run({ text: "A rectangle is 7 cm by 4 cm. What is the distance round it?", answer: "22", check: "return 2 * (7 + 4);", unit: "cm" }), "ok");
  assert.match(run({ text: "A box is 2 m by 3 m by 4 m. Find its volume.", answer: "24", check: "return 2 * 3 * 4;", unit: "m²" }), /asks for a volume, and the unit of the answer is "m²"\. A volume is in cubic units: "m³"\./);
  const film = { text: "A film lasts 135 minutes. How many hours is that?", answer: "2.25", check: 'return Amount(135, "min").to("h");' };
  assert.equal(run({ ...film, unit: "min" }), 'look: The en text asks for hours, and the unit of the answer is "min". The answer is in the unit the question asks for.');
  assert.equal(run({ ...film, unit: "h" }), "ok");
  assert.equal(run({ ...film, unit: { en: { one: "hour", other: "hours" } } }), "ok");
  const laps = { text: { en: "A lap is 250 meters. How many meters are 3 laps?", es: "Una vuelta mide 250 metros. ¿Cuántos metros son 3 vueltas?" }, answer: "750", check: "return 250 * 3;" };
  assert.equal(run({ ...laps, unit: { en: "meters", es: "km" } }),
    'look: The unit is "meters" in en and "km" in es: two units. Each language gives the answer in the same one. The es text asks for metros, and the unit of the answer is "km". The answer is in the unit the question asks for.');
  assert.equal(run({ ...laps, unit: { en: "meters", es: "metros" } }), "ok");
  // A thing counted is not a unit the kit holds, and a question that names no unit asks for none.
  assert.equal(run({ text: "Ana scored 3 goals and Ben 4. How many goals in all?", answer: "7", unit: "goals", check: "return 3 + 4;" }), "ok");
  assert.equal(run({ text: "How many 250-milliliter cups fill a 2-liter bottle?", answer: "8", unit: "cups", check: 'return Amount(2, "L").to("mL") / 250;' }), "ok");
  // A question that says square or cubic asks for that power of its unit.
  const box = { text: "A box is 2 ft by 3 ft by 4 ft. How many cubic feet does it hold?", answer: "24", check: "return 2 * 3 * 4;" };
  assert.equal(run({ ...box, unit: "sq ft" }), 'look: The en text asks for cubic feet, and the unit of the answer is "sq ft". The answer is in the unit the question asks for.');
  assert.equal(run({ ...box, unit: "cu ft" }), "ok");
  assert.equal(run({ text: { es: "Una caja mide 2 m por 3 m por 4 m. ¿Cuántos metros cúbicos caben?" }, answer: "24", check: "return 2 * 3 * 4;", unit: { es: "m²" } }),
    'look: The es text asks for metros cubicos, and the unit of the answer is "m²". The answer is in the unit the question asks for.');
});

test("an answer in another unit than the amounts is one the check turns them into", () => {
  const tank = { text: "A tank is 2.5 ft long and 1.5 ft wide, and it holds {given.v} cu ft of water. How tall is the tank?", given: { v: "7.5" }, answer: "2",
    check: 'return F(given.v).div(F("2.5").mul(F("1.5")));' };
  assert.equal(run({ ...tank, unit: "in" }),
    'look: The problem gives its amounts in ft, and the answer is in in. check never turns one into the other: 1 ft is 12 in. Use the fact, or have the kit do it: Amount(1, "ft").to("in"). Or give the answer in ft.');
  assert.equal(run({ ...tank, unit: "ft" }), "ok");
  assert.equal(run({ ...tank, unit: "in", answer: "24", check: 'return F(given.v).div(F("2.5").mul(F("1.5"))).mul(known(12));' }), "ok");
  assert.equal(run({ ...tank, unit: "in", answer: "24", check: 'return Amount(F(given.v).div(F("2.5").mul(F("1.5"))), "ft").to("in");' }), "ok");
  // A length in the picture's unit, and "in" after a number that is no inches.
  assert.equal(run({ text: "Ana has 5 in a bag and 3 in a box. How many in all?", answer: "8", unit: "in", check: "return 5 + 3;" }), "ok");
  assert.match(run({ text: "How long is the side of the square?", figure: { square: 3, unit: "ft" }, answer: "3", unit: "in", check: "return figure.square;" }), /gives its amounts in ft, and the answer is in in/);
  // A problem that states an amount in the answer's unit is left alone: its check may work in that unit.
  assert.equal(run({ text: "A board is 2 ft long and a 6 in piece is cut off. How long is the rest?", answer: "18", unit: "in", check: "return 2 * known(12) - 6;" }), "ok");
});

// The guards a wrong check used to get past: the rule against writing the answer down, the numbers a check uses
// that its problem does not state, the facts a problem's words name, and what is typed on the key's picture.
// Each test holds what its rule stops, and what the rule must still let through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");

// One problem through the checker: "ok", "look: " and what is to be looked at again, or its notes.
function run(problem) {
  const result = K.checkPack({ problem: [{ id: "p", level: "practice", ...problem, text: typeof problem.text === "string" ? { en: problem.text } : problem.text }] })[0];
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look: " + result.doubts.join(" ") : "ok";
}
const known = (problem) => K.checkPack({ problem: [{ id: "p", level: "practice", ...problem, text: { en: problem.text } }] })[0].known;
const WRITTEN = /only writes the answer down/;
const UNUSED = /works something out and then returns something else, which is only written down/;
const uses = (name, ...numbers) => new RegExp("^look: " + name + " uses " + numbers.join(", ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ", which the problem does not state");

/* ---------- writing the answer down ---------- */

const SEATS = { text: "A hall has {given.rows} rows of {given.seats} seats and 47 lamps. How many seats?", given: { rows: 6, seats: 7 }, answer: "42" };

test("adding 0, multiplying by 1 and joining two written texts work nothing out", () => {
  const greater = { text: "Which is greater, 47 or 12?", answer: "47" };
  ["return 47 + 0;", "return 47 - 0;", "return 0 + 47;", "return 47 * 1;", "return 1 * 47;", "return 47 / 1;", "return (47 + 0);"].forEach((check) => {
    assert.match(run({ ...greater, check }), WRITTEN, check);
  });
  assert.match(run({ text: "Integrate 3x^2 - 4x + 4.", answer: "x^3 - 2x^2 + 4x + C", show_as: "text", check: "return 'x^3 - 2x^2 + 4x' + ' + C';" }), WRITTEN);
  assert.match(run({ text: "Is 7 odd?", answer: "yes", show_as: "text", check: "return '' + 'yes';" }), WRITTEN);
  // Work is still work: a real sum, a comparison, and text put together around something worked out.
  assert.equal(run({ ...greater, check: "return Math.max(47, 12);" }), "ok");
  assert.equal(run({ ...greater, check: "return 47 + 0 * 12;" }), "ok");
  assert.equal(run({ text: "Is 7 odd?", answer: "yes", show_as: "text", check: "return 7 % 2 ? 'yes' : 'no';" }), "ok");
  assert.equal(run({ text: "A line has slope {given.m} and passes through (0, 7). Write its equation.", given: { m: 2 }, answer: "y = 2x + 7", show_as: "text",
    check: 'return "y = " + given.m + "x + " + 7;' }), "ok");
});

test("a number written in another base, with a gap or with no 0 before its point is read as the number it is", () => {
  const minutes = { text: "How many minutes are in {given.h} hours?", given: { h: 3 }, answer: "210" };
  assert.match(run({ ...minutes, check: "return given.h * 0x46;" }), /^look: check uses 70 \(written 0x46\), which the problem does not state/);
  assert.match(run({ ...minutes, check: "return given.h * 0b1000110;" }), /^look: check uses 70 \(written 0b1000110\)/);
  assert.match(run({ ...minutes, check: "return given.h * 0o106;" }), /^look: check uses 70 \(written 0o106\)/);
  // A gap between digits is newer than the interpreter reads, so it is refused with the way to write it.
  assert.match(run({ ...minutes, check: "return given.h * 7_0;" }), /^check writes a number with _ between its digits, as 1_000\. .* Write the digits together: 1000\.$/);
  assert.match(run({ text: "What is 6 times 7?", answer: "42", check: "return 0x2A + 0;" }), WRITTEN);
  assert.match(run({ text: "Half of {given.n}?", given: { n: 9 }, answer: "4.5", check: "return F(given.n).mul(F('.5'));" }), uses("check", 0.5));
  assert.match(run({ text: "Take {given.n} and add a little.", given: { n: 9 }, answer: "9.75", check: "return F(given.n).add(F(String(.75)));" }), uses("check", 0.75));
  // Stated, each of them is the problem's own number.
  assert.equal(run({ ...minutes, text: "An hour here has 70 minutes. How many minutes are in {given.h} hours?", check: "return given.h * 0x46;" }), "ok");
  assert.equal(run({ text: "How many meters are {given.km} km?", given: { km: 3 }, answer: "3000", check: "return given.km * 1000;" }), "ok");
});

test("work that leads nowhere does not make a written answer a worked one", () => {
  assert.match(run({ text: "What is the most specific name of the shape with corners (0,0), (5,0), (8,4), (3,4)?", show_as: "text", answer: "square",
    figure: { shape: [[0, 0], [5, 0], [8, 4], [3, 4]] }, check: 'var c = figure.shape; return "square";' }), UNUSED);
  assert.match(run({ text: "Write the equation of the line through (0, 6) and (2, 2).", answer: "2x + y = 6", show_as: "text", check: 'var m = F(0 - 2, 6 - 2); return "2x + y = 6";' }), UNUSED);
  assert.match(run({ ...SEATS, answer: "47", check: "var seats = given.rows * given.seats; return 47;" }), UNUSED);
  assert.match(run({ ...SEATS, answer: "47", check: "var seats = given.rows * given.seats; var lamps = 47; return lamps;" }), UNUSED);
  assert.match(run({ ...SEATS, check: 'keep("lamps", 40 + 7); return 42;' }), UNUSED);
  assert.match(run({ ...SEATS, check: "var all = [given.rows, given.seats].map(function (n) { return n * 2; }); return F(42);" }), UNUSED);
  assert.match(run({ ...SEATS, trap: "var sum = given.rows + given.seats; return 14;" }), /trap works something out and then returns something else, which is only written down\. It has to work it out the way a student with the gap would/);
  assert.match(run({ ...SEATS, check: "return given.rows * given.seats;", cross_check: "var a = given.rows + 1; return 42;" }), /cross_check works something out and then returns something else/);
});

test("work that leads to the answer by any road is left alone", () => {
  const ok = (check, more) => assert.equal(run({ ...SEATS, check, ...more }), "ok", check);
  ok("var seats = given.rows * given.seats; return seats;");
  ok("var rows = given.rows; var each = given.seats; var all = rows * each; return all;");
  ok("var total = 0; for (var i = 0; i < given.rows; i++) { total += given.seats; } return total;");
  ok("var list = []; list.push(given.rows * given.seats); return list[0];");
  ok("function times(a, b) { return a * b; } return times(given.rows, given.seats);");
  ok("var times = function (a, b) { return a * b; }; return times(given.rows, given.seats);");
  ok("var each = range(0, given.rows).map(function () { return given.seats; }); return sum(each);");
  ok("var each = range(0, given.rows).map((row) => { return given.seats; }); return sum(each);");
  // A name the check gives a value to is its own, whatever the kit calls by that name.
  ok("var sum = given.rows * given.seats; return sum;");
  ok("var answer = given.rows * given.seats; var F = answer; return F;");
  // More than one way out, or a way out inside an if, is not read for unused work: any of it may choose the answer.
  ok("var big = given.rows > 1; if (big) { return given.rows * given.seats; } return 0;");
  assert.equal(run({ text: "Is {given.n} even or odd?", given: { n: 7 }, answer: "odd", show_as: "text", check: "var left = given.n % 2; if (left) { return 'odd'; } return 'even';" }), "ok");
  // What is kept on the way does not have to reach the answer.
  ok('keep("rows", given.rows); return given.rows * given.seats;');
});

/* ---------- a second way, and a trap ---------- */

const ROWS = { text: "There are 3 rows of 4 seats. How many seats?", answer: "12", check: "return 3 * 4;" };

test("a second way that is the first one again is refused, and one typed in is too", () => {
  const REPEATS = /cross_check repeats check\. It has to reach the answer a different way/;
  assert.match(run({ ...ROWS, cross_check: "return 3*4;  // again" }), REPEATS);
  assert.match(run({ ...ROWS, cross_check: "return 4 * 3;" }), REPEATS);
  assert.match(run({ ...ROWS, check: "var rows = 3; return rows * 4;", cross_check: "/* other names */ var r = 3;\nreturn r * 4;" }), REPEATS);
  assert.match(run({ text: "Add 3, 4 and 5.", answer: "12", check: "return 3 + 4 + 5;", cross_check: "return 5 + (4 + 3);" }), REPEATS);
  assert.match(run({ ...ROWS, cross_check: "return 12 + 0;" }), /cross_check only writes the answer down/);
  assert.match(run({ ...ROWS, trap: "return 13 + 0;" }), /trap only writes the wrong answer down/);
  // Another way with the same numbers is another way: counting up, or a rate where the check scales.
  assert.equal(run({ ...ROWS, cross_check: "return 4 + 4 + 4;", trap: "return 3 + 4;" }), "ok");
  assert.equal(run({ ...ROWS, cross_check: "var seats = 0; for (var row = 0; row < 3; row++) { seats += 4; } return seats;" }), "ok");
  assert.equal(run({ text: "Paint takes 4 scoops of blue for every 6 of white. How much blue for 9 of white?", answer: "6", check: "return F(9, 6).mul(4);", cross_check: "return F(4, 6).mul(9);" }), "ok");
});

test("a second way and a trap are weighed for numbers the problem does not state, like the check", () => {
  assert.match(run({ ...ROWS, cross_check: "return 2 * 6;" }), uses("cross_check", 6));
  assert.match(run({ ...ROWS, trap: "return 3 + 4 + 6;" }), /^look: trap uses 6, which the problem does not state\. If the problem's numbers lead to it, work it out from those in the trap/);
  assert.match(run({ ...ROWS, trap: [{ gives: "return 3 + 4;", mistake: { en: "adds" } }, { gives: "return 3 * 4 + 5;", mistake: { en: "adds five" } }] }), /^look: trap 2 uses 5, which/);
  // A fact one of them marks as known is known in the others.
  const hours = { text: "How many minutes is 2.5 hours?", answer: "150", check: 'return F("2.5").mul(known(60));' };
  assert.equal(run({ ...hours, cross_check: "return 2 * 60 + 60 / 2;", trap: 'return F("2.5").mul(60).add(60);' }), "ok");
  assert.match(run({ ...hours, check: 'return F("2.5").mul(60);', cross_check: "return 2 * 60 + 60 / 2;" }), /^look: check uses 60, which.*cross_check uses 60, which/);
});

/* ---------- every number a check writes ---------- */

test("a number in text a check writes is a number it uses, wherever the text goes", () => {
  const line = { text: "A line has slope {given.m} and passes through (0, 7). Write its equation.", given: { m: 2 }, show_as: "text" };
  assert.match(run({ ...line, answer: "y = 2x + 9", check: 'return "y = " + given.m + "x + 9";' }), uses("check", 9));
  assert.equal(run({ ...line, answer: "y = 2x + 7", check: 'return "y = " + given.m + "x + 7";' }), "ok");
  const weeks = { text: "How many days are in {given.w} weeks?", given: { w: 3 }, answer: "21" };
  assert.match(run({ ...weeks, check: 'return given.w * parseInt("7 days");' }), uses("check", 7));
  assert.match(run({ ...weeks, check: "return given.w * Number(`${3 + 4}`);" }), uses("check", 4));
  assert.match(run({ ...weeks, check: 'return given.w * "sevenss".length;' }), /^look: check uses 7 \(written "sevenss"\.length\), which/);
  assert.match(run({ text: "A film starts at 9:10 and lasts {given.min} minutes. When does it end?", given: { min: 25 }, answer: "11:35 a.m.", check: 'return Time("11:10 a.m.").add(given.min);' }),
    uses("check", 11));
  // The name of a part, the name a value is kept under, a message and a digit that ends a name are not numbers of the problem.
  assert.equal(run({ ...weeks, check: 'var table = { "week 9": 7 }; keep("days7", given.w * 7); return given.w * table["week 9"];' }), "look: check uses 7, which the problem does not state. " +
    'If the problem\'s numbers lead to it, work it out from those in the check, and write a mixed number or a decimal the way the problem does, as F("1 3/4"). ' +
    "A fact the problem takes as known, such as 60 minutes in an hour, is written known(60).");
  assert.equal(run({ ...weeks, check: 'if (given.w < 1) { throw new Error("expected 52 weeks or fewer"); } return given.w * known(7);' }), "ok");
  assert.equal(run({ text: "Solve \\(x_4 + {given.a} = {given.b}\\) for \\(x_4\\).", given: { a: 3, b: 8 }, answer: "5", check: 'return P("x_4").add(given.a).sub(given.b).roots()[0];' }), "ok");
  assert.equal(run({ text: "Row A9 holds {given.a} and row B9 holds {given.b}. What do both hold?", given: { a: 3, b: 8 }, answer: "11", check: 'var rows = { A9: given.a, B9: given.b }; return rows["A9"] + rows.B9;' }), "ok");
});

test("one digit of a stated number is a number someone worked out, and a number taken apart whole is not", () => {
  assert.match(run({ text: "What is 15% of 60?", answer: "8", check: "return 6 + 2;" }), uses("check", 6));
  assert.match(run({ text: "What is the value of the tens digit of 46?", answer: "40", check: "return 4 * 10;" }), uses("check", 4));
  assert.match(run({ text: "Round 46 to the nearest ten.", answer: "50", check: "return 40 + 10;" }), uses("check", 40));
  assert.match(run({ text: "What is 300 divided by 100?", answer: "3", check: "return 3 * 1;" }), /only writes the answer down/);
  // Taken apart whole, each digit there as itself or as what it stands for.
  assert.equal(run({ text: "What is 23 × 14?", answer: "322", check: "return 23 * 10 + 23 * 4;" }), "ok");
  assert.equal(run({ text: "What is 23 × 14?", answer: "322", check: "return 20 * 10 + 20 * 4 + 3 * 10 + 3 * 4;" }), "ok");
  assert.equal(run({ text: "What is the sum of the digits of 46?", answer: "10", check: "return 4 + 6;" }), "ok");
  assert.equal(run({ text: "Take 34,206 apart by its digits and add the parts back.", answer: "34206", check: "return 30000 + 4000 + 200 + 6;" }), "ok");
  assert.match(run({ text: "Take 34,206 apart by its digits and add the parts back.", answer: "34206", check: "return 30000 + 4000 + 206;" }), uses("check", 30000, 4000, 206));
  assert.equal(run({ text: "Write 0.75 as tenths and hundredths added.", answer: "0.75", check: "return F('0.7').add(F('0.05'));" }), "ok");
  // A decimal still states the number after its point: 0.75 is 75 hundredths.
  assert.equal(run({ text: "Write 0.75 as a fraction.", answer: "3/4", check: "return F(75).div(100);" }), "ok");
});

test("a loop that stops before its end counts up to the problem's number", () => {
  const tries = { text: "A kicker makes 12 field goals for every 16 tries. At the same rate, how many in 4 tries?", answer: "3" };
  assert.equal(run({ ...tries, check: "for (var made = 0; made < 5; made++) { if (F(made, 4).eq(F(12, 16))) { return made; } }" }), "ok");
  assert.match(run({ ...tries, check: "for (var made = 0; made < 9; made++) { if (F(made, 4).eq(F(12, 16))) { return made; } }" }), uses("check", 9));
});

/* ---------- what a picture states ---------- */

test("where a thing is drawn states nothing, and what the picture writes does", () => {
  const chords = { text: "Three chords have lengths 4, 3 and 2. What is their total length?", answer: "6", check: "return 9 - 3;" };
  assert.match(run(chords), uses("check", 9));
  assert.match(run({ ...chords, figure: { scene: [{ circle: 9, at: [3.072, 7.298] }, { line: [0, 9, 9, 9] }, { thing: "ball", at: [9, 9], size: 9 }], room: [9, 9] } }), uses("check", 9));
  assert.match(run({ ...chords, figure: { plane: [[-9, 9], [-9, 9]], step: [9, 9], points: [[4, 3]] } }), uses("check", 9));
  // A label, a small picture set down in a scene, and a point on a plane are the picture's own numbers.
  assert.equal(run({ ...chords, figure: { scene: [{ circle: 2, at: [3, 3] }, { label: "9 cm", at: [1, 1] }] } }), "ok");
  assert.equal(run({ ...chords, figure: { scene: [{ card: 9, at: [3, 3] }] } }), "ok");
  assert.equal(run({ ...chords, figure: { plane: [[0, 10], [0, 10]], points: [[9, 3]] } }), "ok");
  assert.equal(run({ ...chords, figure: { line: [0, 9] } }), "ok");
  assert.equal(run({ ...chords, figure: { table: [["chords", 9]] } }), "ok");
  // And a number in a picture is one number: the 3 of a position 3.072 used to state 3, 72 and each digit.
  assert.match(run({ text: "How long is the rope?", answer: "5", figure: { scene: [{ label: "?", at: [3.072, 7.298] }] }, check: "return 7 - 2;" }), uses("check", 7));
});

/* ---------- facts the problem's words name ---------- */

test("a problem that names two units has their fact in it, and a check that puts another number there is asked", () => {
  const hours = { text: "How many hours is {given.minutes} minutes?", given: { minutes: 135 } };
  assert.match(run({ ...hours, answer: "1.35", check: "return F(given.minutes, 100);" }),
    /^look: The problem names minutes and hours, and 1 h is 60 min\. check never uses 60: it uses 100, which the problem does not state\. If it turns one into the other, it needs the 60, or the kit can look it up: Amount\(1, "h"\)\.to\("min"\)\. If the 100 is another fact, mark it as known: known\(100\)\.$/);
  assert.match(run({ text: "How many ounces are in {given.pounds} pounds?", given: { pounds: 3 }, answer: "42", check: "return given.pounds * known(14);" }),
    /^look: The problem names ounces and pounds, and 1 lb is 16 oz\. check never uses 16: it takes 14 as known\..*If the 14 is another fact, say which: known\(14, "what it is"\)\.$/);
  assert.match(run({ text: "How many inches are in {given.feet} feet?", given: { feet: 4 }, answer: "40", check: "return given.feet * 10;" }), /1 ft is 12 in\. check never uses 12: it uses 10/);
  assert.match(run({ text: "How many millimeters are in {given.m} meters?", given: { m: 3 }, answer: "300", check: "return given.m * 100;" }), /1 m is 1000 mm\. check never uses 1000: it uses 100/);
  assert.match(run({ text: { es: "¿Cuántos minutos hay en {given.h} horas?" }, given: { h: 3 }, answer: "300", check: "return given.h * 100;" }), /^look: The problem names minutos and horas, and 1 h is 60 min/);
  assert.match(run({ text: "A film lasts {given.m} minutes. How long is that?", given: { m: 135 }, unit: { en: "hours" }, answer: "1.35", check: "return F(given.m, 100);" }), /1 h is 60 min/);
  assert.match(run({ text: "Ana has 3 quarters and 2 dimes. How many cents?", answer: "80", check: "return 3 * known(20) + 2 * 10;" }),
    /^look: The problem names a quarter, and a quarter is 25 cents\. check never uses 25: it takes 20 as known\. If it counts what the coin is worth, it needs the 25, or the kit can look it up: coin\("quarter"\)/);
  assert.match(run({ ...hours, answer: "2.25", check: "return F(given.minutes, 60);", cross_check: "return F(given.minutes, known(54)).sub(F(1, 4));" }), /cross_check never uses 60: it takes 54 as known/);
});

test("the fact used, looked up, or not needed leaves nothing to ask", () => {
  const hours = { text: "How many hours is {given.minutes} minutes?", given: { minutes: 135 }, answer: "2.25" };
  assert.equal(run({ ...hours, check: "return F(given.minutes, known(60));" }), "ok");
  assert.equal(run({ ...hours, check: 'return Amount(given.minutes, "min").to("h");' }), "ok");
  assert.equal(run({ text: "How many centimeters are in {given.km} kilometers?", given: { km: 3 }, answer: "300000", check: "return given.km * 1000 * 100;" }), "ok");
  assert.equal(run({ text: "Sam ran 3 miles in 30 minutes on Monday and 4 miles in 1 hour on Tuesday. How many miles in all?", answer: "7", check: "return 3 + 4;" }), "ok");
  assert.equal(run({ text: "A film lasts 2 hours. An hour has 60 minutes. 25% of the film is ads. How many hours of ads?", answer: "0.5", check: "return F(25, 100).mul(2);" }), "ok");
  assert.equal(run({ text: "A quarter of the 12 slices are gone. How many?", answer: "3", check: "return 12 / 4;" }), "ok");
  assert.equal(run({ text: "Ana has 3 quarters and 2 dimes. How many cents?", answer: "95", check: 'return 3 * coin("quarter") + 2 * coin("dime");' }), "ok");
  // A power of ten the problem states, or one marked as known, is the check's own to use.
  assert.equal(run({ text: "A film of {given.m} minutes is cut into 100 scenes of one length. How many hours is the film? An hour is 60 minutes.", given: { m: 120 }, answer: "2", check: "return F(given.m, 60);" }), "ok");
  assert.equal(run({ ...hours, text: "A machine runs {given.minutes} minutes in every 100 hours. What fraction of a minute is that for each hour?", answer: "1.35", check: "return F(given.minutes, known(100));" }), "ok");
});

test("a known fact can say which fact it is, and one the kit holds is checked", () => {
  const ounces = { text: "How many ounces are in {given.pounds} pounds?", given: { pounds: 3 } };
  assert.equal(run({ ...ounces, answer: "48", check: 'return given.pounds * known(16, "ounces in a pound");' }), "ok");
  assert.deepEqual(known({ ...ounces, answer: "48", check: 'return given.pounds * known(16, "ounces in a pound");' }), ["16 (ounces in a pound)"]);
  assert.equal(run({ ...ounces, answer: "42", check: 'return given.pounds * known(14, "ounces in a pound");' }),
    'check could not be used. known(14, "ounces in a pound"): 1 lb is 16 oz. Use that number, or have the kit turn one into the other: Amount(1, "lb").to("oz").');
  assert.match(run({ text: "How many cents is {given.n} nickels?", given: { n: 4 }, answer: "40", check: 'return given.n * known(10, "cents in a nickel");' }), /a nickel is 5 cents\. The kit looks it up: coin\("nickel"\)/);
  assert.equal(run({ text: "How many hours is {given.m} minutes?", given: { m: 135 }, answer: "2.25", check: 'return F(given.m).mul(known(F(1, 60), "hours in a minute"));' }), "ok");
  assert.equal(run({ text: "¿Cuántos días hay en {given.s} semanas?", given: { s: 3 }, answer: "21", check: 'return given.s * known(7, "días en una semana");' }), "ok");
  // A fact the kit does not hold is the pack's word, named for whoever reads the run, and it settles the doubt.
  const side = { text: "A triangle has a side of 2 feet and one of 6 inches. Two of its angles are 50 and 60 degrees. What is the third?", answer: "70" };
  assert.match(run({ ...side, check: "return known(180) - 50 - 60;" }), /check never uses 12: it takes 180 as known/);
  assert.equal(run({ ...side, check: 'return known(180, "degrees in a triangle") - 50 - 60;' }), "ok");
  assert.match(run({ ...side, check: "return known(180, 3) - 50 - 60;" }), /known takes a fact and, to say which fact it is, its name in quotes/);
});

/* ---------- what is typed on the key's picture ---------- */

const ANGLE = { text: "Two angles of a triangle are 48° and 60°. What is the third?", answer: "72", check: "return known(180) - 48 - 60;" };
const EGGS = { text: "A recipe uses 3 eggs for 2 cups. How many eggs for 6 cups?", answer: "9", check: 'keep("four", 3 * (4 / 2)); return 3 * (6 / 2);' };
const TABLE = (...eggs) => ({ table: [["cups", 2, 4, 6], ["eggs", 3, ...eggs]] });

test("a number on the key with its sign or its unit is read like a bare one", () => {
  const key = (label) => run({ ...ANGLE, figure: { table: [["angle", "?"]] }, key_figure: { table: [["angle", label]] } });
  assert.match(key("81°"), /^look: key_figure has 81° where the worksheet's picture has \?\. It is not the answer, 72, nor a value the check kept, so nothing checked it\. To draw the answer there, write "\{\}", and its sign or unit after it: "\{\}°"\./);
  assert.match(key("81"), /^look: key_figure has 81 where/);
  assert.match(key("81 cm"), /^look: key_figure has 81 cm where/);
  assert.match(key("$81.50"), /^look: key_figure has \$81\.50 where/);
  assert.match(key("x = 81"), /^look: key_figure has x = 81 where/);
  // The answer, however it is dressed, a place the page fills, and words are left alone.
  ["72", "72°", "72 degrees", "{}°", "the third angle", "A2"].forEach((label) => assert.equal(key(label), "ok", label));
  assert.equal(run({ ...ANGLE, check: 'var third = known(180) - 48 - 60; keep("third", third); return third;', figure: { table: [["angle", "?"]] }, key_figure: { table: [["angle", "{kept.third}°"]] } }), "ok");
});

test("where the worksheet leaves a blank, the key's number is the answer, a kept value or a given, and nothing else", () => {
  const key = (...eggs) => run({ ...EGGS, figure: TABLE("?", "?"), key_figure: TABLE(...eggs) });
  assert.equal(key(6, 9), "ok");
  assert.equal(key("?", 9), "ok");
  assert.match(key(6, 10), /^look: key_figure has 10 where the worksheet's picture has \?\. It is not the answer, 9, nor a value the check kept/);
  // A number the problem states, a digit of one, and 0, 1, 2 or a power of ten used to pass here.
  assert.match(key(2, 9), /^look: key_figure has 2 where/);
  assert.match(key(3, 9), /^look: key_figure has 3 where/);
  assert.match(key(7, 8), /^look: key_figure has 7 where the worksheet's picture has \?, and 8 where the worksheet's picture has \?\. They are not the answer, 9, nor a value the check kept, so nothing checked them/);
  // A given is the problem's own to copy into a blank.
  assert.equal(run({ text: "Ana has {given.apples} apples and {given.pears} pears. Fill in the table.", given: { apples: 3, pears: 5 }, answer: "8", check: "return given.apples + given.pears;",
    figure: { table: [["apples", ""], ["pears", ""], ["all", "?"]] }, key_figure: { table: [["apples", 3], ["pears", 5], ["all", 8]] } }), "ok");
});

test("every place the key differs is read, and what it adds may show the problem's own numbers", () => {
  const hops = { text: "Start at 2 and make 3 hops of 4. Where do you land?", answer: "14", check: "return 2 + 3 * 4;", figure: { line: [0, 20], labels: "all" } };
  assert.equal(run({ ...hops, key_figure: { line: [0, 20], labels: "all", hops: [[2, 6, "+4"], [6, 10, "+4"], [10, 14, "+4"]], points: [14] } }),
    'look: key_figure has 6. It is not the answer, 14, and the problem does not state it, so nothing checked it. To draw the answer there, write "{}", and its sign or unit after it: "{}°". ' +
    'For a number worked out on the way, keep it in the check: keep("name", value).');
  assert.equal(run({ ...hops, check: 'keep("one", 2 + 4); keep("two", 2 + 2 * 4); return 2 + 3 * 4;',
    key_figure: { line: [0, 20], labels: "all", hops: [[2, 6, "+4"], [6, 10, "+4"], [10, 14, "+4"]], points: [14] } }), "ok");
  // A longer line or another scale on the key claims nothing, and neither does where a thing is drawn.
  assert.equal(run({ ...hops, key_figure: { line: [0, 30], step: 5, labels: [0, 15, 30], points: [14] } }), "ok");
  const scene = { text: "The rope is 4 m and the pole is 3 m. How long are both?", answer: "7", check: "return 4 + 3;", figure: { scene: [{ label: "4 m", at: [1, 1] }, { label: "?", at: [5, 5] }] } };
  assert.equal(run({ ...scene, key_figure: { scene: [{ label: "4 m", at: [1.5, 2.25] }, { label: "{} m", at: [6.5, 5.75] }, { line: [0, 0, 8.5, 0] }] } }), "ok");
  assert.match(run({ ...scene, key_figure: { scene: [{ label: "4 m", at: [1, 1] }, { label: "8 m", at: [5, 5] }] } }), /^look: key_figure has 8 m where the worksheet's picture has \?/);
});

test("a picture on the key alone is read too, and the key of a problem in parts takes any part's answer", () => {
  const product = { text: "What is 23 × 14?", answer: "322", check: "return 23 * 14;" };
  assert.match(run({ ...product, key_figure: { table: [["", 20, 3], [10, 200, 30], [4, 80, 13]] } }), /^look: key_figure has 200, and 30, and 80, and 13\. They are not the answer, 322, and the problem does not state them/);
  assert.equal(run({ ...product, check: 'keep("a", 20 * 10); keep("b", 3 * 10); keep("c", 20 * 4); keep("d", 3 * 4); return 23 * 14;', key_figure: { table: [["", 20, 3], [10, 200, 30], [4, 80, 12]] } }), "ok");
  const parts = { id: "garden", level: "practice", text: { en: "A bed is 6 m long and 4 m wide." }, figure: { table: [["around", "?"], ["inside", "?"]] },
    part: [{ text: { en: "How far around?" }, answer: "20", check: "return 2 * (6 + 4);" }, { text: { en: "How much inside?" }, answer: "24", check: "return 6 * 4;" }] };
  const both = (around, inside) => K.checkPack({ problem: [{ ...parts, key_figure: { table: [["around", around], ["inside", inside]] } }] }).map((result) => (result.doubts || []).join(" "));
  assert.deepEqual(both(20, 24), ["", ""]);
  assert.match(both(20, 26)[0], /^key_figure has 26 where the worksheet's picture has \?\. It is not an answer, 20; 24, nor a value the check kept/);
});

test("an answer with its sign, a time and the answer added to what was there are the answer", () => {
  assert.equal(run({ text: "8 of 20 shots are goals. What percent?", answer: "40%", check: "return F(8).div(20);", figure: { table: [["goals", "?"]] }, key_figure: { table: [["goals", "40%"]] } }), "ok");
  assert.equal(run({ text: "It is 12:50 p.m. What time is it in 20 minutes?", answer: "1:10 p.m.", show_as: "text", check: 'return Time("12:50 p.m.").add(20);', figure: { clock: "12:50" }, key_figure: { clock: "1:10" } }), "ok");
  assert.equal(run({ text: "How many more make ten?", answer: "3", figure: { ten_frame: 7 }, check: "return 10 - figure.ten_frame;", key_figure: { ten_frame: 10 } }), "ok");
});

/* ---------- capitals ---------- */

test("capitals count in a name of one letter and inside a word, and nowhere else", () => {
  const side = { text: "In triangle ABC, a = 7, b = 5, c = 4. Name the longest side by its small letter.", show_as: "text", check: "return greatest({ a: 7, b: 5, c: 4 });" };
  assert.equal(run({ ...side, answer: "a" }), "ok");
  assert.equal(run({ ...side, answer: "A" }), "The pack states A but check gives a. They differ only in their capitals, which count in a name of one letter and inside a word: a is not A, and mL is not ML. " +
    "State the answer the way check gives it.");
  const unit = { text: "Which unit fits a spoonful: {given.small} or {given.large}?", given: { small: "mL", large: "L" }, show_as: "text", check: "return [given.small, given.large][0];" };
  assert.equal(run({ ...unit, answer: "mL" }), "ok");
  assert.match(run({ ...unit, answer: "ML" }), /^The pack states ML but check gives mL\. They differ only in their capitals/);
  assert.match(run({ ...unit, answer: "ml" }), /They differ only in their capitals/);
  assert.match(run({ text: "Which set holds 3: {given.one} or {given.other}?", given: { one: "A", other: "B" }, show_as: "text", answer: "set a", check: 'return "set " + [given.one, given.other][0];' }), /They differ only in their capitals/);
  // A whole word small, with a capital first or all in capitals, the word a phrase opens with, a.m. and T or F are the same.
  const odd = { text: "Is {given.n} even or odd?", given: { n: 7 }, show_as: "text", check: 'return given.n % 2 ? "odd" : "even";' };
  ["odd", "Odd", "ODD"].forEach((answer) => assert.equal(run({ ...odd, answer }), "ok", answer));
  assert.equal(run({ text: "What has {given.n} sides?", given: { n: 3 }, show_as: "text", answer: "A triangle", check: 'return "a " + polygon(given.n);' }), "ok");
  assert.equal(run({ text: "It is 7:25. What time is it in {given.m} minutes, in the morning?", given: { m: 20 }, show_as: "text", answer: "7:45 A.M.", check: 'return Time("7:25 a.m.").add(given.m);' }), "ok");
  assert.equal(run({ text: "Give the column for p → q.", given: { said: "p -> q" }, answer: "t, f, t, t", check: "return Logic(given.said).table();" }), "ok");
  // A trap that differs from the answer only by its capital is its own answer now.
  assert.equal(run({ ...side, answer: "a", trap: 'return greatest({ a: 7, b: 5, c: 4 }).toUpperCase();' }), "ok");
});

/* ---------- rounding ---------- */

test("a number rounded as the computer holds it is refused, and so is one turned into text with its error", () => {
  assert.match(run({ text: "Round 2.675 to the nearest hundredth.", answer: "2.67", show_as: "text", check: "return (2.675).toFixed(2);" }),
    /^check calls toFixed, which rounds the number as the computer holds it, only near the one meant: \(2\.675\)\.toFixed\(2\) is 2\.67\. Round the exact number, and the key writes its places: rounded\(F\("2\.675"\), 0\.01\)\.$/);
  assert.match(run({ text: "Write 1234.5 to 3 figures.", answer: "1.23e+3", show_as: "text", check: "return (1234.5).toPrecision(3);" }), /^check calls toPrecision/);
  assert.match(run({ text: "Add 0.1 and 0.2.", answer: "0.30000000000000004", show_as: "text", check: "return String(0.1 + 0.2);" }), /^check returns the text 0\.30000000000000004, a number as the computer holds it/);
  assert.equal(run({ text: "Round 2.675 to the nearest hundredth.", answer: "2.68", check: 'return rounded(F("2.675"), 0.01);' }), "ok");
  assert.equal(run({ text: "Add 0.1 and 0.2.", answer: "0.3", check: 'return F("0.1").add(F("0.2"));' }), "ok");
});

test("a check that rounds to another place than its problem names is asked about it", () => {
  const pi = { text: "Divide 22 by 7 and round to the nearest tenth." };
  assert.equal(run({ ...pi, answer: "3.14", check: "return rounded(F(22, 7), 0.01);" }), "look: The problem asks to round to 0.1, and check rounds to 0.01. Round to the place the problem names: rounded(value, 0.1).");
  assert.equal(run({ ...pi, answer: "3.1", check: "return rounded(F(22, 7), 0.1);" }), "ok");
  assert.equal(run({ ...pi, answer: "3.1", check: 'return rounded(F(22, 7), F("0.1"));', cross_check: "return rounded(F(22 * 100, 7 * 100), F(1, 10));" }), "ok");
  assert.match(run({ text: "Divide 22 by 7. Give two decimal places.", answer: "3.1", check: "return rounded(F(22, 7), 0.1);" }), /asks to round to 0\.01, and check rounds to 0\.1/);
  assert.match(run({ text: { es: "Redondea 2 345 a la centena más cercana." }, answer: "2350", check: "return rounded(F(2345), 10);" }), /asks to round to 100, and check rounds to 10/);
  assert.match(run({ text: "Round 37 to the nearest 5.", answer: "40", check: "return rounded(F(37), 10);" }), /asks to round to 5, and check rounds to 10/);
  // Two answers to choose between name no place, and nothing is rounded to 0.
  assert.equal(run({ text: "Which ten is 3 nearest: 0 or 10?", answer: "0", check: "return rounded(F(3), 10);" }), "ok");
  assert.equal(run({ text: "Which hundred is 260 nearest: 200 or 300?", answer: "300", check: "return rounded(F(260), 100);" }), "ok");
  assert.match(run({ text: "Round 260 to the nearest 10. Is it 200 or 300?", answer: "300", check: "return rounded(F(260), 100);" }), /asks to round to 10, and check rounds to 100/);
  assert.equal(run({ text: "Round 7/2 to the nearest whole number.", answer: "4", check: "return rounded(F(7, 2));" }), "ok");
  // A percent is held as a fraction of the whole, and a place worked out in the check is not second-guessed.
  assert.equal(run({ text: "8 of 30 shots are goals. What percent, to the nearest tenth of a percent?", answer: "26.7%", check: "return rounded(F(8, 30), 0.001);" }), "ok");
  assert.equal(run({ text: "Round 37 to the nearest ten.", answer: "40", check: "var step = 2 * 5; return rounded(F(37), step);" }).replace(/^look: check uses 5.*/, "worked out"), "worked out");
  // A trap may round wrong on purpose.
  assert.equal(run({ ...pi, answer: "3.1", check: "return rounded(F(22, 7), 0.1);", trap: "return rounded(F(22, 7), 0.01);" }), "ok");
});

/* ---------- the operation the words ask for (G170) ---------- */

test("a check that does another operation than the words of a one-step problem name is looked at again, with the right result", () => {
  const asks = (name, said, answer, gives, right) => new RegExp("^look: The en words ask for a " + name + ' \\("' + said + '"\\), and the check\'s answer, ' + answer +
    ", is the " + gives + " of .*Their " + name + " is " + right + "\\.");
  assert.match(run({ text: "A hall has {given.rows} rows of {given.seats} seats. How many seats are in the hall?", given: { rows: 3, seats: 4 }, answer: "7", check: "return given.rows + given.seats;" }),
    asks("product", "3 rows of 4", 7, "sum", 12));
  assert.match(run({ text: "Ana read 12 pages on Monday and 15 pages on Tuesday. How many more pages did she read on Tuesday?", answer: "27", check: "return 12 + 15;" }),
    asks("difference", "how many more", 27, "sum", 3));
  assert.match(run({ text: "20 apples are shared equally among 4 friends. How many apples does each friend get?", answer: "80", check: "return 20 * 4;" }),
    asks("quotient", "equally", 80, "product", 5));
  assert.match(run({ text: "Tom had $20. He spent $7.50. How much money is left?", answer: "27.5", check: "return F('20').add(F('7.50'));" }),
    asks("difference", "is left", "27\\.5", "sum", "12\\.5"));
  assert.match(run({ text: "24 students split into teams of 4. How many teams are there?", answer: "28", check: "return 24 + 4;" }), asks("quotient", "into teams of 4", 28, "sum", 6));
  assert.match(run({ text: { en: "A hall has 3 rows of 4 seats. How many seats?", es: "Una sala tiene 3 filas de 4 asientos. ¿Cuántos asientos hay?" }, answer: "7", check: "return 3 + 4;" }), /words ask for a product/);
  assert.match(run({ text: { es: "Se reparten 20 manzanas en partes iguales entre 4 amigos. ¿Cuántas recibe cada amigo?" }, answer: "80", check: "return 20 * 4;" }),
    /^look: The es words ask for a quotient \("en partes iguales"\)/);
  // The perimeter where the words ask for the area, and the other way round.
  assert.match(run({ text: "A garden is 6 m long and 4 m wide. What is its area?", answer: "20", unit: "m²", check: "return (6 + 4) * 2;" }),
    /^look: The en words ask for the area \("area"\), and the check's answer, 20, is twice the sum of 6 and 4\. The area of a rectangle 6 by 4 is 24/);
  assert.match(run({ text: "A rug is 6 ft long and 4 ft wide. What is the perimeter of the rug?", answer: "24", unit: "ft", check: "return 6 * 4;" }),
    /^look: The en words ask for the perimeter \("perimeter"\), and the check's answer, 24, is the product of 6 and 4\. The perimeter of a rectangle 6 by 4 is 20\./);
});

test("the words are read only where they name the operation, so a right check of any phrasing passes", () => {
  for (const [text, answer, check] of [
    ["A hall has 3 rows of 4 seats. How many seats are in the hall?", "12", "return 3 * 4;"],
    ["If each box holds 6 pencils, how many pencils do 4 boxes hold?", "24", "return 6 * 4;"],
    ["Maya has 12 stickers. She gives 3 to each friend. How many friends get stickers?", "4", "return 12 / 3;"],
    ["Sam earns $8 per hour. How much does he earn in 5 hours?", "40", "return 8 * 5;"],
    ["Sam had 12 marbles. He lost 5. How many does he have in all?", "7", "return 12 - 5;"],
    ["There are 6 boxes with 8 crayons in each box. How many crayons are there?", "48", "return 6 * 8;"],
    ["Ana has 4 stickers. Ben has 3 times as many. How many more does Ben have?", "8", "return 4 * 3 - 4;"],
    ["A van has 4 rows of 6 seats. 5 seats are empty. How many seats are full?", "19", "return 4 * 6 - 5;"],
    ["A tree is 18 m tall. A bush is 3 m tall. How many times as tall as the bush is the tree?", "6", "return F(18).div(3);"],
    ["24 students split into teams of 4. How many teams are there?", "6", "return 24 / 4;"],
  ]) assert.equal(run({ text, answer, check }), "ok", text);
  for (const [text, answer, unit, check] of [
    ["A garden is 6 m long and 4 m wide. What is its area?", "24", "m²", "return 6 * 4;"],
    ["A right triangle has legs of 6 cm and 4 cm. What is its area?", "12", "cm²", "return F(6 * 4, 2);"],
    ["A rug is 6 ft long and 4 ft wide. What is the perimeter of the rug?", "20", "ft", "return 2 * (6 + 4);"],
    ["An isosceles triangle has two sides of 5 cm and a base of 3 cm. What is its perimeter?", "13", "cm", "return 5 + 5 + 3;"],
  ]) assert.equal(run({ text, answer, unit, check }), "ok", text);
});

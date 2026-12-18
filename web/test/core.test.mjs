// The core runs in the page and under Node: exact fractions, how answers are shown, and what the page makes of the
// answers the Rust engine checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const { F } = K;
const wasm = await loadMathEngineWasm();

// One problem checked as src/check_answers.mjs checks a pack: its answers by the Rust engine, and what its page draws
// by the code that draws it.
function checked(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p1", level: "practice", ...problem }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return K.withDrawn(results, K.drawnChecks(pack, results))[0];
}
// A whole pack checked the same way: every problem, and the worked example where it has one.
function checkedPack(pack) {
  const whole = { checker: "dsl", langs: ["en"], ...pack };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(whole)), whole);
  return K.withDrawn(results, K.drawnChecks(whole, results));
}
// What the checker says of one problem: why it is refused, and what a person is to look at again.
const notesOf = (problem) => checked(problem).notes.join(" ");
const doubtsOf = (problem) => checked(problem).doubts.join(" ");

test("a whole number is read exactly", () => assert.ok(K.parseAnswer("12").eq(12)));
test("a fraction is read exactly", () => assert.ok(K.parseAnswer("7/5").eq(F(7, 5))));
test("a mixed number is read as one value", () => assert.ok(K.parseAnswer("1 2/5").eq(F(7, 5))));
test("a negative mixed number keeps its sign", () => assert.ok(K.parseAnswer("-1 1/2").eq(F(-3, 2))));
test("a decimal is read exactly, not as a float", () => assert.ok(K.parseAnswer("0.1").eq(F(1, 10))));
test("words stay words", () => assert.equal(K.parseAnswer("Tuesday"), "Tuesday"));
test("a zero denominator is refused", () => assert.throws(() => K.parseAnswer("3/0"), /zero/));

test("fractions reduce and compare exactly", () => {
  assert.ok(F(6, 8).eq(F(3, 4)));
  assert.ok(F(3, 5).add(F(4, 5)).eq(F(7, 5)));
  assert.ok(F(18, 30).gt(F(20, 35)));
  assert.equal(String(F(-6, 4)), "-3/2");
});

test("show: whole number plain, large ones with commas", () => {
  assert.equal(K.show(F(12)), "12");
  assert.equal(K.show(F(12500)), "12,500");
});
test("show: fractions in simplest form and mixed on request", () => {
  assert.equal(K.show(F(6, 8)), "3/4");
  assert.equal(K.show(F(7, 5), "mixed"), "1 2/5");
  assert.equal(K.show(F(-3, 2), "mixed"), "-1 1/2");
  assert.equal(K.show(F(3), "mixed"), "3");
  assert.equal(K.show(F(3, 4), "mixed"), "3/4");
});
test("show: decimals, money and percents", () => {
  assert.equal(K.show(F(15, 4), "decimal"), "3.75");
  assert.equal(K.show(F(1, 20), "decimal"), "0.05");
  assert.equal(K.show(F(7, 2), "money"), "$3.50");
  assert.equal(K.show(F(9, 20), "percent"), "45%");
});
test("show: forms an answer cannot take are refused", () => {
  assert.throws(() => K.show(F(1, 3), "decimal"), /decimal/);
  // Money ends as a decimal, to the cent or past it where a price is: $0.125.
  assert.equal(K.show(F(1, 8), "money"), "$0.125");
  assert.throws(() => K.show(F(1, 3), "money"), /1\/3 dollars does not end as a decimal, so it is not an amount of money\. Round it in the check: rounded\(value, 0\.01\)\./);
  // A decimal ends when what is under its line is made of twos and fives, however many places that takes.
  assert.equal(K.show(F(4).mul(F(10).pow(-13)), "decimal"), "0.0000000000004");
  assert.throws(() => K.show(F(1).div(F(2).pow(41)), "decimal"), /has 41 places after its point, more than a key prints\. Show it with show_as = "scientific"\./);
  assert.throws(() => K.show(F(1, 2), "roman"), /show_as/);
});
test("tex: a checked value written as LaTeX", () => {
  assert.equal(K.tex(F(7, 5), "mixed"), "1\\frac{2}{5}");
  assert.equal(K.tex(F(3, 4)), "\\frac{3}{4}");
  assert.equal(K.tex(F(9, 20), "percent"), "45\\%");
  assert.equal(K.tex(F(7, 2), "money"), "\\$3.50");
  assert.equal(K.tex("Lila"), "\\text{Lila}");
});

test("segments: math in \\( \\) and plain fractions become LaTeX, the rest stays text", () => {
  assert.deepEqual(K.segments("Maya ran 3/5 of a mile"), [
    { text: "Maya ran " }, { tex: "\\frac{3}{5}" }, { text: " of a mile" }]);
  assert.deepEqual(K.segments("It is 1 2/5 miles"), [{ text: "It is " }, { tex: "1\\frac{2}{5}" }, { text: " miles" }]);
  assert.deepEqual(K.segments("So \\(5 \\times 3 = 15\\)."), [{ text: "So " }, { tex: "5 \\times 3 = 15" }, { text: "." }]);
  assert.deepEqual(K.segments("born 3/14/2016"), [{ text: "born 3/14/2016" }]);
});

test("judge applies the same answer rules to a value worked out anywhere", () => {
  assert.ok(K.judge(15).value.eq(15));
  assert.match(K.judge(1.5).error, /exact/);
  assert.match(K.judge(undefined).error, /return/);
});


test("F reads a number the way a picture writes it, so a check can use a fraction, a mixed number or a decimal it finds there", () => {
  assert.ok(F("3/4").eq(F(3, 4)) && F("1 1/4").eq(F(5, 4)) && F("0.25").eq(F(1, 4)) && F("-1/2").eq(F(-1, 2)) && F(" 7 ").eq(7));
  assert.ok(F(1).add("1/2").eq(F(3, 2)) && F("1 1/4").ge("3/4"));
  assert.throws(() => F("dragon"), /Cannot make a number from dragon/);
  assert.throws(() => F("3/0"), /zero/);
});

/* ---------- values a check keeps for the steps of the solution ---------- */

const TAN = { answer: "8/15", text: { en: "An acute angle \\(\\theta\\) has \\(\\sin\\theta = \\frac{8}{17}\\). What is \\(\\tan\\theta\\)?" } };
const KEPT = { ...TAN, check: 'let difference = keep("difference", 17 * 17 - 8 * 8)\nlet adjacent = keep("adjacent", sqrt(difference))\n8 / adjacent',
  solution: { en: ["\\(17^2 - 8^2 = {kept.difference}\\), so the adjacent side is {kept.adjacent}.", "\\(\\tan\\theta = {}\\)."] } };

test("a check hands the values it works out on the way to the solution, which prints them", () => {
  const result = checked(KEPT);
  assert.ok(result.ok, result.notes.join(" "));
  assert.deepEqual(result.kept, { difference: { text: "225", tex: "225", math: false, expression: true, number: true }, adjacent: { text: "15", tex: "15", math: false, expression: true, number: true } });
  assert.equal(K.fill(KEPT.solution.en[0], { kept: result.kept }), "\\(17^2 - 8^2 = 225\\), so the adjacent side is 15.");
});

test("a kept value keeps the form it is given, and math is written as math", () => {
  const kept = checked({ answer: "3", text: { en: "A rate of 1/4, a side of \\(\\sqrt{12}\\) and \\(3(x - 2)\\). What is 7/4 + 5/4?" },
    check: 'keep("rate", 1 / 4, "percent")\nkeep("side", sqrt(12))\nkeep("left", (P("x") - 2) * 3)\nkeep("mixed", 7 / 4, "mixed") + 5 / 4' }).kept;
  assert.deepEqual([kept.rate.text, kept.mixed.text, kept.mixed.tex, kept.side.tex, kept.left.tex], ["25%", "1 3/4", "1\\frac{3}{4}", "2\\sqrt{3}", "3x - 6"]);
  assert.equal(K.fill("The side is {kept.side}, and \\(3(x - 2) = {kept.left}\\).", { kept }), "The side is \\(2\\sqrt{3}\\), and \\(3(x - 2) = 3x - 6\\).");
});

test("fill writes given and kept values into text, leaves {} for the answer, and leaves a name it does not have", () => {
  const values = { given: { eggs: 9, long: "1 3/4", who: "Ana", seats: 12500 }, kept: { groups: { text: "3", tex: "3" } } };
  assert.equal(K.fill("{given.who} has {given.eggs} eggs and {given.long} cups in {given.seats} seats: {kept.groups}, {}, {kept.none}, {given.none}.", values),
    "Ana has 9 eggs and 1 3/4 cups in 12,500 seats: 3, {}, {kept.none}, {given.none}.");
  // In math a value is one group where LaTeX reads a group: after \frac, \sqrt, ^ and a closing brace.
  assert.equal(K.fill("\\(\\frac{given.eggs}{kept.groups}\\) and \\(x = {given.long}\\) and \\(\\sqrt{given.eggs}\\) and \\(2^{kept.groups}\\) and \\(\\frac{{given.eggs}}{2}\\) and \\(3 \\times {given.eggs}\\)", values),
    "\\(\\frac{9}{3}\\) and \\(x = 1\\frac{3}{4}\\) and \\(\\sqrt{9}\\) and \\(2^{3}\\) and \\(\\frac{9}{2}\\) and \\(3 \\times 9\\)");
  assert.equal(K.fill("no places", undefined), "no places");
});

// A place inside an expression is written so the expression reads as the value does.
const filled = (text, given, kept) => K.fill(text, { given, kept });
test("a given of 1 in front of a letter, a bracket, a root or π is left out, and -1 is a minus", () => {
  assert.equal(filled("Solve \\({given.a}x + {given.b} = {given.c}\\).", { a: 1, b: 4, c: 9 }), "Solve \\(x + 4 = 9\\).");
  assert.equal(filled("\\(y = {given.m}x + {given.b}\\)", { m: -1, b: 2 }), "\\(y = -x + 2\\)");
  assert.equal(filled("\\({given.a}x^2 - {given.a}x\\), \\({given.a}(x + 2)\\), \\({given.a}\\left(x + 2\\right)\\), \\({given.a}\\sqrt{2}\\), \\({given.a}\\pi\\), \\({given.a}\\theta\\), \\(2 + {given.a}i\\)", { a: 1 }),
    "\\(x^2 - x\\), \\((x + 2)\\), \\(\\left(x + 2\\right)\\), \\(\\sqrt{2}\\), \\(\\pi\\), \\(\\theta\\), \\(2 + i\\)");
  assert.equal(filled("\\({given.a}x\\)", { a: "-1" }), "\\(-x\\)");
  // Any other number stays, and so does a 1 that is not the number in front: alone, a power, digits of a number,
  // the whole part of a mixed number, a number before a unit in words, or a number in a sentence.
  assert.equal(filled("\\({given.a}x\\), \\({given.h}x\\)", { a: 2, h: "1/2" }), "\\(2x\\), \\(\\frac{1}{2}x\\)");
  assert.equal(filled("\\(x = {given.a}\\), \\(x^{given.a}\\), \\(2{given.a}x\\), \\({given.a}.5x\\), \\({given.a}\\frac{1}{2}\\), \\({given.a}\\text{ cm}\\), \\({given.a} m\\)", { a: 1 }),
    "\\(x = 1\\), \\(x^{1}\\), \\(21x\\), \\(1.5x\\), \\(1\\frac{1}{2}\\), \\(1\\text{ cm}\\), \\(1 m\\)");
  assert.equal(filled("It is {given.a}x as long.", { a: 1 }), "It is 1x as long.");
});
test("a given below zero stands in brackets after a sign of operation and after what it multiplies", () => {
  assert.equal(filled("\\({given.a} + {given.b}\\), \\({given.a} - {given.b}\\), \\({given.a} \\times {given.b}\\), \\({given.a} \\div {given.b}\\), \\({given.a}/{given.b}\\), \\({given.a} \\cdot {given.b}\\)", { a: 5, b: -3 }),
    "\\(5 + (-3)\\), \\(5 - (-3)\\), \\(5 \\times (-3)\\), \\(5 \\div (-3)\\), \\(5/(-3)\\), \\(5 \\cdot (-3)\\)");
  assert.equal(filled("Solve \\({given.a}x + {given.c} = {given.d}\\).", { a: 1, c: -3, d: 5 }), "Solve \\(x + (-3) = 5\\).");
  assert.equal(filled("\\(x + {given.h}\\), \\(x - {given.d}\\), \\(x + {given.m}y\\)", { h: "-1/2", d: "-0.5", m: -1 }), "\\(x + \\left(-\\frac{1}{2}\\right)\\), \\(x - (-0.5)\\), \\(x + (-1)y\\)");
  assert.equal(filled("\\(2{given.b}\\), \\(x{given.b}\\), \\((x + 1){given.b}\\), \\({given.a}{given.b}\\)", { a: 5, b: -3 }), "\\(2(-3)\\), \\(x(-3)\\), \\((x + 1)(-3)\\), \\(5(-3)\\)");
  // Where nothing stands before it to be read with it, it is written as it is, and brackets the pack wrote are kept.
  assert.equal(filled("\\(x = {given.b}\\), \\(({given.b}, {given.b})\\), \\(x > {given.b}\\), \\(x \\le {given.b}\\), \\(x \\to {given.b}\\), \\(|{given.b}|\\), \\({given.b}x\\), \\(5 + ({given.b})\\), \\(\\frac{given.a}{given.b}\\), \\(\\sqrt{given.b}\\), \\(x^{given.b}\\)", { a: 5, b: -3 }),
    "\\(x = -3\\), \\((-3, -3)\\), \\(x > -3\\), \\(x \\le -3\\), \\(x \\to -3\\), \\(|-3|\\), \\(-3x\\), \\(5 + (-3)\\), \\(\\frac{5}{-3}\\), \\(\\sqrt{-3}\\), \\(x^{-3}\\)");
  assert.equal(filled("{given.a} + {given.b} in words", { a: 5, b: -3 }), "5 + -3 in words");
  // Two givens side by side that are both above zero are the digits of one number.
  assert.equal(filled("\\({given.a}{given.a}\\)", { a: 5 }), "\\(55\\)");
});
test("before a power a given that is not a plain number stands in brackets", () => {
  assert.equal(filled("\\({given.b}^2\\), \\({given.h}^x\\), \\({given.m}^{2}\\), \\({given.b}^{-2}\\)", { b: -3, h: "1/2", m: "-1 1/2" }),
    "\\((-3)^2\\), \\(\\left(\\frac{1}{2}\\right)^x\\), \\(\\left(-1\\frac{1}{2}\\right)^{2}\\), \\((-3)^{-2}\\)");
  assert.equal(filled("\\({given.p}^2\\), \\({given.d}^3\\), \\({given.n}^2\\), \\(({given.b})^2\\), \\(-{given.p}^2\\)", { p: 7, d: "0.5", n: 12500, b: -3 }),
    "\\(7^2\\), \\(0.5^3\\), \\(12{,}500^2\\), \\((-3)^2\\), \\(-7^2\\)");
  // The mark of a limit from one side is no power.
  assert.equal(filled("\\(\\lim_{x \\to {given.at}^-} f(x)\\), \\(\\lim_{x \\to {given.at}^{+}} f(x)\\)", { at: -3 }), "\\(\\lim_{x \\to -3^-} f(x)\\), \\(\\lim_{x \\to -3^{+}} f(x)\\)");
});
test("a given is one group where LaTeX reads a group, so a root of any order takes the whole number", () => {
  assert.equal(filled("\\(\\sqrt[3]{given.v}\\), \\(\\sqrt[{given.n}]{given.v}\\), \\(\\sqrt{given.v}\\), \\(\\frac{given.n}{given.v}\\), \\(\\frac{1}{given.v}\\), \\(x^{given.n}\\)", { n: 3, v: 243 }),
    "\\(\\sqrt[3]{243}\\), \\(\\sqrt[3]{243}\\), \\(\\sqrt{243}\\), \\(\\frac{3}{243}\\), \\(\\frac{1}{243}\\), \\(x^{3}\\)");
  // After a group that was read, the next value is a number beside it and follows the rules of an expression.
  assert.equal(filled("\\(\\log_{given.n} {given.v}\\), \\(\\log_{given.n} {given.b}\\), \\(\\log_{given.n} {given.h}\\)", { n: 3, v: 243, b: -5, h: "1/9" }),
    "\\(\\log_{3} 243\\), \\(\\log_{3} (-5)\\), \\(\\log_{3} \\left(\\frac{1}{9}\\right)\\)");
});

test("a given in scientific notation stands in brackets beside a sign of multiplying or dividing, and before a power", () => {
  const given = { a: "6 × 10^8", b: "3 × 10^4" };
  assert.equal(filled("\\({given.a} \\times {given.b}\\), \\({given.a} \\div {given.b}\\), \\({given.a}^2\\)", given),
    "\\((6 \\times 10^{8}) \\times (3 \\times 10^{4})\\), \\((6 \\times 10^{8}) \\div (3 \\times 10^{4})\\), \\((6 \\times 10^{8})^2\\)");
  assert.equal(filled("\\(({given.a}) \\div ({given.b})\\), \\({given.a} + {given.b}\\), \\(\\frac{given.a}{given.b}\\), \\(x = {given.a}\\)", given),
    "\\((6 \\times 10^{8}) \\div (3 \\times 10^{4})\\), \\(6 \\times 10^{8} + 3 \\times 10^{4}\\), \\(\\frac{6 \\times 10^{8}}{3 \\times 10^{4}}\\), \\(x = 6 \\times 10^{8}\\)");
});
test("a list and a word are written as they are", () => {
  assert.equal(filled("\\({given.list}\\), \\({given.word}x\\)", { list: [1, -2], word: "one" }), "\\(1, -2\\), \\(\\text{one}x\\)");
});
test("a value a check kept is written into an expression the same way, and a sum stands in brackets", () => {
  const result = checked({ id: "p1", level: "practice", text: { en: "\\({given.a}(x + {given.b})\\)" }, given: { a: 1, b: 1, c: -3 }, answer: "1",
    check: 'let x = P("x")\nkeep("sum", x + given.b)\nkeep("minus", -x + 4)\nkeep("neg", given.c)\nkeep("one", given.a)\nkeep("z", Complex(3, 2))\nkeep("r", root(3) + 2)\n' +
      'keep("half", F(given.a, 2))\nkeep("fact", P(1, 0, -4).factored())\nkeep("pt", Point(-1, 2))\nkeep("eq", Equation(P("y"), 2 * x - given.b))\nkeep("mono", 2 * x)\ngiven.a' });
  const kept = result.kept;
  assert.equal(kept.sum.expression, true);
  assert.ok(!kept.pt.expression);
  assert.equal(filled("\\(2{kept.sum}\\), \\({kept.sum}(x - 1)\\), \\(5 - {kept.sum}\\), \\({kept.sum}^2\\), \\({kept.sum} \\times 3\\), \\(3 + {kept.minus}\\), \\({kept.sum}{kept.minus}\\)", {}, kept),
    "\\(2(x + 1)\\), \\((x + 1)(x - 1)\\), \\(5 - (x + 1)\\), \\((x + 1)^2\\), \\((x + 1) \\times 3\\), \\(3 + (-x + 4)\\), \\((x + 1)(-x + 4)\\)");
  // Where it is read whole it has no brackets: after a plus or an equals sign, in a fraction, under a root.
  assert.equal(filled("\\(5 + {kept.sum}\\), \\(= {kept.sum}\\), \\(\\frac{kept.sum}{2}\\), \\(\\sqrt{kept.sum}\\), \\(({kept.sum})^2\\)", {}, kept),
    "\\(5 + x + 1\\), \\(= x + 1\\), \\(\\frac{x + 1}{2}\\), \\(\\sqrt{x + 1}\\), \\((x + 1)^2\\)");
  assert.equal(filled("\\(4 + {kept.neg}\\), \\({kept.neg}^2\\), \\({kept.one}x\\), \\(2 \\cdot {kept.z}\\), \\({kept.r}x\\), \\({kept.half}^2\\), \\(3{kept.half}\\), \\({kept.fact}^2\\), \\({kept.mono}^3\\)", {}, kept),
    "\\(4 + (-3)\\), \\((-3)^2\\), \\(x\\), \\(2 \\cdot (3 + 2i)\\), \\((2 + \\sqrt{3})x\\), \\(\\left(\\frac{1}{2}\\right)^2\\), \\(3\\left(\\frac{1}{2}\\right)\\), \\(((x + 2)(x - 2))^2\\), \\((2x)^3\\)");
  // A point, an equation and anything else that is not one number or one expression is written as it is.
  assert.equal(filled("\\(P{kept.pt}\\), \\({kept.eq}\\)", {}, kept), "\\(P(-1, 2)\\), \\(y = 2x - 1\\)");
});

/* ---------- a root, π and an expression ---------- */

test("a root comes out simplified, exactly, and a whole one is a number", () => {
  assert.equal(K.tex(K.root(12)), "2\\sqrt{3}");
  assert.equal(K.tex(K.root(50).div(5)), "\\sqrt{2}");
  assert.equal(K.tex(F(-1).add(K.root(5)).div(2)), "\\frac{-1 + \\sqrt{5}}{2}");
  assert.equal(K.tex(K.root(F(1, 2))), "\\frac{\\sqrt{2}}{2}");
  assert.ok(K.root(225).eq(15) && K.root(3).mul(K.root(3)).eq(3) && K.root(12).gt(3) && K.root(12).lt(F(7, 2)));
  assert.throws(() => K.root(-4), /square root of -4 is not a real number/);
  // Two different roots, and π times π, are held by the wider kind of number.
  assert.equal(K.tex(K.root(2).add(K.root(3))), "\\sqrt{2} + \\sqrt{3}");
  assert.equal(K.tex(K.PI.mul(K.PI)), "\\pi^2");
});

test("an expression is worked out with its letters, one letter at a time", () => {
  assert.equal(String(K.P(1, -5, 6).at(4)), "2");
  assert.equal(K.P(1, -5, 6).degree(), 2);
  assert.equal(String(K.P("x").div(K.P("x"))), "1");
  assert.throws(() => K.P("xy"), /one letter at a time/);
  assert.equal(String(K.P("x").mul(K.root(2))), "\\sqrt{2}x");
});

/* ---------- the key's picture ---------- */

const BARS = { id: "draw", answer: "25", text: { en: "70 carrots in all. Draw Thursday's bar." },
  figure: { bar_graph: [["Mon", 20], ["Tue", 25], ["Thu", 0]], step: 5 }, check: "70 - figure.bar_graph[0][1] - figure.bar_graph[1][1]" };
const keyed = (bar, more) => checked({ ...BARS, key_figure: { bar_graph: [["Mon", 20], ["Tue", 25], ["Thu", bar]], step: 5 }, ...more }).doubts.join(" ");

test("a number typed on the key's picture that is not the answer, stated or kept is doubted: nothing checked it", () => {
  assert.equal(keyed(25), "", "the answer, which the pack file writes in where the key has {}");
  assert.match(keyed(30), /key_figure has 30 where the worksheet's picture has 0\. It is not the answer, 25/);
  assert.equal(keyed(70), "", "a number the problem states");
  assert.equal(keyed(45, { check: '70 - keep("so_far", figure.bar_graph[0][1] + figure.bar_graph[1][1])' }), "", "a value the check kept");
  assert.equal(keyed("?"), "", "a label is not a number");
});

test("the key's picture may add the answer to what was there, or add one thing, and every place it differs is read", () => {
  const frame = { answer: "3", text: { en: "How many more make ten?" }, figure: { ten_frame: 7 }, check: "10 - figure.ten_frame" };
  assert.deepEqual(checked({ ...frame, key_figure: { ten_frame: 10 } }).doubts, []);
  assert.match(checked({ ...frame, text: { en: "How many more fill it?" }, key_figure: { ten_frame: 9 } }).doubts.join(" "), /key_figure has 9 where the worksheet's picture has 7/);
  const plot = { id: "p2", answer: "3", text: { en: "Add a mark at the answer." }, figure: { line_plot: [1, 2, 2] }, check: "len(figure.line_plot)" };
  assert.deepEqual(checked({ ...plot, key_figure: { line_plot: [1, 2, 2, 3] } }).doubts, []);
  assert.match(checked({ ...plot, key_figure: { line_plot: [1, 2, 2, 5] } }).doubts.join(" "), /key_figure has 5\. It is not the answer, 3/);
  assert.match(checked({ ...plot, key_figure: { line_plot: [1, 2, 2, 5, 6] } }).doubts.join(" "), /key_figure has 5, and 6\. They are not the answer, 3, and the problem does not state them/);
  assert.match(checked({ ...plot, key_figure: { line_plot: [4, 5, 6] } }).doubts.join(" "), /key_figure has 6 where the worksheet's picture has 2\. It is not the answer, 3/);
  assert.match(checked({ ...plot, key_figure: { line_plot: [7, 8, 9] } }).doubts.join(" "), /key_figure has 7 where the worksheet's picture has 1, and 8 where the worksheet's picture has 2, and 9 where/);
  assert.deepEqual(checked({ ...plot, key_figure: { line_plot: [1, 2, 2, 3, 3] } }).doubts, []);
});


/* ---------- powers, logarithms and rounded decimals ---------- */

test("a fraction is raised to a whole power, a power below zero or a fraction of one, exactly", () => {
  assert.ok(F(2, 3).pow(2).eq(F(4, 9)));
  assert.ok(F(2).pow(-3).eq(F(1, 8)));
  assert.ok(F(5).pow(0).eq(1));
  assert.ok(F(8).pow(F(2, 3)).eq(4));
  assert.ok(F(16, 81).pow(F(-3, 4)).eq(F(27, 8)));
  assert.ok(F(-8).pow(F(1, 3)).eq(-2));
  assert.ok(F(125).pow("2/3").eq(25), "a power as a pack writes it");
});

test("a power that is not a fraction is a root that stays exact, and one with no value or too large to hold is refused", () => {
  assert.equal(K.tex(F(8).pow(F(1, 2))), "2\\sqrt{2}");
  assert.equal(K.tex(F(5).pow(F(3, 4))), "\\sqrt[4]{125}");
  assert.throws(() => F(-4).pow(F(1, 2)), /not a real number/);
  assert.throws(() => F(0).pow(0), /0 to the power 0 has no value/);
  assert.throws(() => F(0).pow(-1), /divides by zero/);
  assert.throws(() => F(2).pow(0.5), /0\.5 is not a whole number/);
  assert.throws(() => F(7).pow(1000000), /too large to work out exactly/);
});

test("rounded gives the nearest multiple of what it rounds to, exactly, a half going away from zero", () => {
  const r = (value, to) => K.show(K.rounded(value, to), "decimal");
  assert.equal(r(Math.log10(6), 0.001), "0.778");
  assert.equal(r(Math.log(1 / 3), 0.001), "-1.099");
  assert.equal(r(-8005 * Math.log(57000 / 101300)), "4603", "to the nearest whole number when it is not told what to round to");
  assert.equal(r(3917.4, 100), "3900");
  assert.equal(r(F(7, 2)), "4");
  assert.equal(r(F(-7, 2)), "-4");
  assert.equal(r(2.5), "3", "a half the computer holds exactly");
  assert.equal(r(0.125, 0.01), "0.13");
  assert.equal(r(F("0.145"), 0.01), "0.15");
  assert.equal(r("0.145", "0.01"), "0.15");
  assert.equal(String(K.rounded(F(11, 8), F(1, 4))), "3/2", "to the nearest quarter");
});

test("a root and π round exactly", () => {
  const r = (value, to) => K.show(K.rounded(value, to), "decimal");
  assert.equal(r(K.root(2), 0.01), "1.41");
  assert.equal(r(K.root(2).neg(), 0.001), "-1.414");
  assert.equal(r(K.PI, 0.01), "3.14");
  assert.equal(r(K.PI.mul(9).div(2), 0.1), "14.1");
  assert.equal(r(K.root(3).add(1)), "3");
});

test("a root or π times a large number rounds exactly: to a whole number, up, down and to a large step", () => {
  const { root, PI, rounded } = K;
  const r = (value) => String(value);
  // The diagonal of a square 3,000,000,000 on a side is 4,242,640,687.119…, and a circle 300,000,000,000 across
  // is 942,477,796,076.9… round. The places a step of 1 asks for do not hold a number that size to a step.
  assert.equal(r(rounded(root(2).mul(3e9))), "4242640687");
  assert.equal(r(rounded(root(3).mul(3e9))), "5196152423");
  assert.equal(r(rounded(PI.mul(3e11), 1000)), "942477796000");
  assert.equal(r(rounded(root(2).mul(1e12))), "1414213562373");
  assert.equal(r(rounded(root(2).mul(1e12), 1, "up")), "1414213562374");
  assert.equal(r(rounded(root(2).mul(1e12), 1, "down")), "1414213562373");
  assert.equal(r(rounded(PI.mul(4e10).pow(2), 1e15)), "15791367000000000000000");
  assert.equal(r(rounded(root(2).mul(F(10).pow(20)), 0.001)), "141421356237309504880169/1000");
  assert.equal(r(rounded(root(2, 3).mul(5e14), 0.01)), "31498026247371829/50");
  assert.equal(r(rounded(PI.mul(1e15).sub(root(2).mul(1e15)))), "1727379091216698");
  assert.equal(r(rounded(root(2).mul(F(10).pow(40)))), "14142135623730950488016887242096980785697");
  // A large number of π is told from the whole numbers on each side of it: eight places of π do not reach.
  assert.ok(PI.mul(1e15).gt(3141592653589793) && PI.mul(1e15).lt(3141592653589794));
  // The small ones round as they did.
  assert.equal(r(rounded(root(2), 0.001)), "707/500");
  assert.equal(r(rounded(PI.mul(2), 0.01)), "157/25");
});

test("the decimal of a number is right where large terms all but cancel, and of a fraction too long for a plain decimal", () => {
  const { root } = K;
  // (√2 + √3) × 10^30 is 3146264369941972342329135065715.5704…: twenty-five places of each root do not reach the point.
  assert.equal(root(2).add(root(3)).mul(F(10n ** 30n)).sub(F(3146264369941972342329135065715n)).toNumber(), 0.5704455124771292);
  assert.equal(root(root(2).add(1)).mul(F(10n ** 30n)).sub(F(1553773974030037307344158953063n)).toNumber(), 0.1469481645834994);
  // The nearest decimal there is, as Math gives for one root: the sum of the three is 5.38233234744176203…
  assert.equal(root(2).add(root(3)).add(root(5)).toNumber(), 5.382332347441762);
  assert.equal(root(2).add(root(3)).toNumber(), 3.1462643699419726);
  // One root less a number near it: plain decimals of the two parts would keep ten true digits of what is left.
  assert.equal(root(2).mul(1000000).sub(1414213).toNumber(), 0.5623730950488017);
  assert.equal(K.PI.mul(1000000000).sub(3141592653).toNumber(), 0.5897932384626434);
  assert.equal(F(1414).sub(root(2).mul(1000)).toNumber(), -0.21356237309504880);
  assert.equal(root(2).add(1).toNumber(), 1 + Math.SQRT2);
  // A top and a bottom of hundreds of digits each are past a plain decimal, and their quotient is not.
  assert.equal(F(10n ** 400n, 3n * 10n ** 399n).toNumber(), 3.3333333333333335);
  assert.equal(F(-(10n ** 400n), 3n * 10n ** 399n).toNumber(), -3.3333333333333335);
  assert.equal(F(7n * 10n ** 320n + 1n, 10n ** 330n).toNumber(), 7e-10);
  assert.equal(F(1n, 10n ** 400n).toNumber(), 0);
  assert.equal(F(10n ** 400n).toNumber(), Infinity);
  assert.equal(F(22, 7).toNumber(), 22 / 7);
});

test("a decimal the computer worked out is not rounded when it is too near a half to call", () => {
  // 0.145 is held as a little under 0.145, which would round down to 0.14.
  assert.throws(() => K.rounded(0.145, 0.01), /0\.145 is too near the middle of 0\.14 and 0\.15 .* Work it exactly, with F\./);
  assert.throws(() => K.rounded(-0.285, 0.01), /too near the middle of -0\.29 and -0\.28/);
  assert.throws(() => K.rounded(1 / 0), /There is nothing to round: the work came to Infinity/);
  assert.throws(() => K.rounded(Math.log(-1)), /the work came to NaN/);
  // Math makes NaN of an exact value handed to it as it is, and the message says how to hand it one.
  assert.throws(() => K.rounded(Math.asin(K.root(F(1, 2)))), /the work came to NaN\. If Math was handed a fraction, a root or π, give it a decimal with toNumber\(\)/);
  assert.equal(String(K.rounded(Math.asin(K.root(F(1, 2)).toNumber()) * 180 / Math.PI, 1)), "45");
  assert.throws(() => K.rounded(5, 0), /rounded takes what to round to, above 0/);
  assert.throws(() => K.rounded(5, -0.1), /above 0/);
});

/* ---------- faults the audit of 2026-12-05 found ---------- */

// One problem with numbers to work from: 2 of 5 shots, 10 pens at 35 cents, and a day in June.
const FROM = { id: "p", given: { a: 2, b: 5, c: 35, n: 10, year: 2026, month: 6, days: 11 },
  text: { en: "{given.a} of {given.b}; {given.n} pens at {given.c} cents; {given.year}, {given.month}, {given.days}." } };
const judged = (more) => checked({ ...FROM, ...more });
// The stated answer as the key prints it (printed in pages.js): in its form, read as a number with the style it is
// written in, or as the text it is.
const keyPrints = (more) => {
  const problem = { ...FROM, ...more }, form = K.formOf(problem);
  let style = {};
  if (form !== "text") { try { style = K.readNumber(problem.answer).style; } catch (error) { style = {}; } }
  return K.show(form === "text" ? String(problem.answer).trim() : K.parseAnswer(problem.answer), form, style);
};

test("a stated number is read with the marks people write it with", () => {
  const read = (text) => String(K.parseAnswer(text));
  assert.equal(read("34,206"), "34206");
  assert.equal(read("1,234,567.5"), "2469135/2");
  assert.equal(read("−4"), "-4", "a true minus sign");
  assert.equal(read(".75"), "3/4");
  assert.equal(read("$13.21"), "1321/100");
  assert.equal(read("-$3.5"), "-7/2");
  assert.equal(read("40%"), "2/5");
  assert.equal(read("12.5 %"), "1/8");
  // What is not a number stays the words it is.
  for (const words of ["1,00", "5.", "$40%", "x = 3", "6/12/2026", "1, 3", "$", "%", "-", ""]) { assert.equal(K.parseAnswer(words), words); }
  assert.equal(String(F("4,206").mul(2)), "8412", "and so is a given F reads");
  assert.equal(String(F("25%").mul(80)), "20");
});

test("answers stated with a dollar sign, a percent sign or commas are confirmed and printed as stated", () => {
  const money = { answer: "$3.50", check: "given.n * given.c / 100" };
  assert.deepEqual([judged(money).ok, keyPrints(money)], [true, "$3.50"]);
  const percent = { answer: "40%", check: "given.a / given.b", trap: "given.a / 100" };
  assert.deepEqual([judged(percent).ok, keyPrints(percent), judged(percent).traps], [true, "40%", ["2%"]]);
  const large = { answer: "1,000,000", check: "10 ^ (given.a + given.b - 1)" };
  assert.deepEqual([judged(large).ok, keyPrints(large)], [true, "1,000,000"]);
  assert.equal(judged({ answer: "−3", check: "given.a - given.b" }).ok, true);
  assert.equal(K.show(F(1157625, 100), "money"), "$11,576.25", "money has its commas from ten thousand dollars");
  assert.equal(K.show(F(109399, 100), "money"), "$1,093.99", "and from one thousand");
  assert.equal(K.tex(F(34206)), "34{,}206", "a comma in math leaves no gap");
  // A wrong one is refused with the two values, which differ.
  assert.deepEqual(judged({ ...money, answer: "$35.00" }).notes, ["The pack states $35.00 but check gives $3.50."]);
});

test("with no show_as the key prints an answer in the form the pack states it in", () => {
  assert.equal(keyPrints({ answer: "0.75" }), "0.75");
  assert.equal(keyPrints({ answer: "3.50" }), "3.50", "with the places it is stated to");
  assert.equal(keyPrints({ answer: "1 3/4" }), "1 3/4");
  assert.equal(keyPrints({ answer: "7/4" }), "7/4");
  assert.equal(keyPrints({ answer: "6/8" }), "6/8", "and a fraction as it is written, which its check then has to return: Fraction(6, 8)");
  assert.equal(keyPrints({ answer: "12500" }), "12,500");
  assert.equal(keyPrints({ answer: "Rosa" }), "Rosa");
  // show_as still says another form when the pack wants one.
  assert.equal(keyPrints({ answer: "7/4", show_as: "mixed" }), "1 3/4");
  assert.equal(keyPrints({ answer: "3/4", show_as: "decimal" }), "0.75");
  // What a check kept and what a trap gives follow the same form.
  const decimal = judged({ answer: "0.4", check: "given.a / given.b", trap: "given.a / (given.b * 5)" });
  assert.deepEqual([decimal.ok, decimal.traps], [true, ["0.08"]]);
});

test("a picture's labels carry the problem's given numbers, and the key's a value the check kept", () => {
  const figure = { shape: [[0, 0], [8, 0], [8, 7], [0, 7]], sides: ["{given.long} cm", "{given.wide} cm", "{kept.around} around", "{}"], note: 3 };
  const kept = { around: { text: "30", tex: "30", math: false } };
  assert.deepEqual(K.fillFigure(figure, { given: { long: 8, wide: "7 1/2" }, kept }).sides, ["8 cm", "7 1/2 cm", "30 around", "{}"]);
  assert.deepEqual(K.fillFigure(figure, { given: { long: 12000 } }).sides, ["12,000 cm", "{given.wide} cm", "{kept.around} around", "{}"],
    "a number prints as the text prints it, and a name with no value is left to be reported");
  assert.equal(figure.sides[0], "{given.long} cm", "the pack's own picture is not changed");
  assert.equal(K.fillFigure(undefined, {}), null);
});

/* ---------- a check works its answer out ---------- */

// One line of the math engine's language, worked out as a check is.
const engine = (code, given) => wasm.evalDsl(code, given === undefined ? {} : { given });
test("a check gives its answer", () => assert.equal(engine("3 / 5 + 4 / 5").formatted, "7/5"));
test("a whole-number answer comes back exact", () => assert.deepEqual(engine("sum(range(1, 11))").value, { kind: "rational", value: "55" }));
test("a text answer comes back as text", () => assert.deepEqual(engine('"Tuesday"').value, { kind: "text", value: "Tuesday" }));
test("a check that returns nothing is refused", () => {
  assert.match(notesOf({ answer: "7", text: { en: "Add 3 and 4." }, check: "let total = 3 + 4" }), /check could not be used\. check program must end with a value expression, not a let binding/);
});
test("an error inside a check is reported", () => {
  assert.match(notesOf({ answer: "7", text: { en: "Share 1 among 0." }, check: "1 / 0" }), /check could not be used\. division by zero/);
});

const RIGHT = { id: "p1", level: "practice", answer: "1 2/5", text: { en: "Add 3/5 and 4/5." }, check: "3 / 5 + 4 / 5" };

/* ---------- a check that reads the problem's picture ---------- */

const COUNTED = { answer: "7", text: { en: "How many are in the picture?" }, figure: { objects: 7 }, check: "figure.objects" };

test("a check can read its problem's picture, so the answer cannot disagree with what is drawn", () => {
  assert.ok(checked(COUNTED).ok, notesOf(COUNTED));
  assert.match(notesOf({ ...COUNTED, figure: { objects: 8 } }), /states 7 but check gives 8/);
  assert.ok(checked({ answer: "3:30", text: { en: "What time does the clock show?" }, figure: { clock: "3:30" }, check: "figure.clock" }).ok);
  assert.ok(checked({ ...COUNTED, answer: "5", text: { en: "How many are left once the crossed ones go?" }, figure: { objects: 7, crossed: 2 }, check: "figure.objects - figure.crossed" }).ok);
});

test("a check may give a number as text, as when it joins the places to circle into a list", () => {
  const blue = 'join(filter(map(range(0, len(figure.pick)), "i", if contains(figure.pick[i], "blue") { i + 1 } else { 0 }), "n", n > 0), ", ")';
  const one = { answer: "2", text: { en: "Which places hold something blue?" }, figure: { pick: ["apple", "blue fish"] }, check: blue };
  assert.ok(checked(one).ok, notesOf(one));
  assert.ok(checked({ ...one, answer: "1, 2", figure: { pick: ["blue car", "blue fish"] } }).ok);
  assert.match(notesOf({ ...one, answer: "1" }), /states 1 but check gives 2/);
  assert.match(notesOf({ ...one, answer: "two" }), /states two but check gives 2/);
});

test("a check that only writes the answer down is still refused when the problem has a picture", () => {
  assert.match(notesOf({ ...COUNTED, check: "7" }), /only writes the answer down/);
});

test("a check that reads a picture the problem does not have is reported", () => {
  assert.match(notesOf({ ...COUNTED, figure: undefined }), /check could not be used\. unknown identifier 'figure'/);
});

test("a cross-check and a trap can read the picture too", () => {
  const result = checked({ ...COUNTED, level: "challenge", cross_check: 'sum(map(range(0, figure.objects), "n", 1))', trap: "figure.objects + 1" });
  assert.ok(result.ok, result.notes.join(" "));
  assert.deepEqual(result.traps, ["8"]);
});

test("a check cannot change the picture the sheet draws", () => {
  const problem = { ...COUNTED, figure: { objects: 7, as: ["circle"] }, check: "figure.objects = 9\nfigure.objects" };
  assert.match(notesOf(problem), /check could not be used\. two things stand side by side .*the sign = \(a value is named with let name = value/);
  assert.deepEqual(problem.figure, { objects: 7, as: ["circle"] });
});

test("a problem whose check agrees passes", () => assert.ok(checked(RIGHT).ok));
test("a wrong stated answer fails and names both values", () => {
  const result = checked({ ...RIGHT, answer: "7/10" });
  assert.ok(!result.ok);
  assert.match(result.notes[0], /7\/10/);
  assert.match(result.notes[0], /7\/5/);
});
test("a second check that disagrees fails", () => {
  const result = checked({ ...RIGHT, cross_check: "(3 + 4) / (5 + 5)" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /The pack states 1 2\/5 but cross_check gives 7\/10/);
});
test("a challenge problem needs a second check", () => {
  const result = checked({ ...RIGHT, level: "challenge" });
  assert.ok(!result.ok);
  assert.match(result.notes[0], /cross_check/);
});
test("text answers match whatever the capitals", () => {
  const day = { answer: "tuesday", given: { n: 8 }, text: { en: "Meetings fall on Monday, then Tuesday, then Monday, and so on. What day is meeting {given.n}?" },
    check: '["Monday", "Tuesday"][mod(given.n + 1, 2)]' };
  assert.ok(checked(day).ok, notesOf(day));
});
test("a check that only restates the answer is refused", () => {
  for (const check of ["F(7, 5)", "6", '"Ana"']) {
    const result = checked({ answer: "7/5", text: { en: "Add 3/5 and 4/5." }, check });
    assert.ok(!result.ok, check);
    assert.match(result.notes[0], /work the answer out/);
  }
});
test("a second check that copies the first is refused", () => {
  for (const cross_check of ["3 / 5 + 4 / 5", "3/5+4/5"]) {
    const result = checked({ ...RIGHT, cross_check });
    assert.ok(!result.ok);
    assert.match(result.notes.join(" "), /cross_check repeats check\. It has to reach the answer a different way/);
  }
});
test("checkPack checks every problem", () => {
  const results = checkedPack({ problem: [RIGHT, { ...RIGHT, id: "p2", answer: "3" }] });
  assert.deepEqual(results.map((r) => r.ok), [true, false]);
});

test("the worked example's answer is checked like every problem's", () => {
  const pack = { example: { answer: "1", text: { en: "Add 2/5 and 3/5." }, check: "2 / 5 + 3 / 5" }, problem: [RIGHT] };
  assert.deepEqual(checkedPack(pack).map((r) => [r.id, r.ok]), [["example", true], ["p1", true]]);
  const wrong = { ...pack, example: { ...pack.example, answer: "5/10" } };
  assert.ok(!checkedPack(wrong)[0].ok);
});

// A trap works out the answer a student with the gap would give, so the teacher knows the problem can show the gap.
const TRAPPED = { ...RIGHT, trap: "(3 + 4) / (5 + 5)" };
test("a trap that gives a different answer passes, and the result says what the gap gives", () => {
  const result = checked(TRAPPED);
  assert.ok(result.ok, result.notes.join(" "));
  assert.deepEqual(result.traps, ["7/10"]);
});
test("a trap that gives the right answer is refused: the problem would not show the gap", () => {
  const result = checked({ ...TRAPPED, trap: "3 / 5 + 4 / 5" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap gives the right answer/);
});
test("a trap has to work the wrong answer out, not write it down", () => {
  const result = checked({ ...TRAPPED, trap: "F(7, 10)" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap only writes/);
});
test("a trap that cannot run is reported", () => {
  const result = checked({ ...TRAPPED, trap: "1 / (2 - 2)" });
  assert.ok(!result.ok);
  assert.match(result.notes.join(" "), /trap could not be used.*zero/);
});
test("a trap answer is shown in the problem's form when it can be, and plainly when it cannot", () => {
  assert.deepEqual(checked({ answer: "$2.50", text: { en: "Share $5 between 2." }, check: "5 / 2", trap: "5 / 2 + 1" }).traps, ["$3.50"]);
  assert.deepEqual(checked({ answer: "2", show_as: "integer", text: { en: "Share 8 among 4." }, check: "8 / 4", trap: "(8 + 1) / 4" }).traps, ["9/4"]);
});
test("a problem without a trap reports none", () => assert.equal(checked(RIGHT).traps, undefined));

/* ---------- problems no program can check ---------- */

const OPEN = { id: "p9", level: "stretch", open: true, text: { en: "Make up a problem of your own whose answer is 12." } };
test("an open problem has nothing to work out, so it is not a failure and is marked as open", () => {
  const [result] = checkedPack({ problem: [OPEN] });
  assert.equal(result.ok, true);
  assert.equal(result.open, true);
  assert.deepEqual(result.notes, []);
});
test("a pack's checked problems are still checked beside an open one", () => {
  const results = checkedPack({ problem: [RIGHT, OPEN, { ...RIGHT, id: "p3", answer: "9" }] });
  assert.deepEqual(results.map((r) => [r.id, r.ok, Boolean(r.open)]), [["p1", true, false], ["p9", true, true], ["p3", false, false]]);
});
test("a pack that says it has no worked example has none to check", () => {
  assert.deepEqual(checkedPack({ example: false, problem: [RIGHT] }).map((r) => r.id), ["p1"]);
});

test("a check reads the fractions, mixed numbers and decimals a picture writes, so it can count the marks of a line plot", () => {
  // The marks on a line plot at 3/4 or more, counted from the picture's own values.
  const plot = { answer: "3", text: { en: "How many marks are at 3/4 or more?" }, figure: { line_plot: ["1/2", "3/4", 1, "1 1/4"], scale: [0, 2], step: "1/4" },
    check: 'len(filter(figure.line_plot, "value", F(value) >= F("3/4")))' };
  assert.ok(checked(plot).ok, notesOf(plot));
});

test("a check that only wraps a written number in F is refused like any other that writes the answer down", () => {
  assert.match(notesOf({ ...COUNTED, check: 'F("7")' }), /only writes the answer down/);
  assert.match(notesOf({ ...COUNTED, answer: "7/5", check: "F('7/5')" }), /only writes the answer down/);
});

/* ---------- a check works the answer out, however the number is dressed ---------- */

test("a number written down is refused behind a comment, in brackets, or handed from one name to another", () => {
  for (const check of ["7 # 3 + 4", "F(7)", "(7)", "let a = 7\nlet b = a\nb", "[7]", "-7", '"7"']) {
    assert.match(notesOf({ ...COUNTED, check }), /only writes the answer down/, check);
  }
  const sum = { answer: "7", text: { en: "Add 3 and 4, or take 3 from 10." } };
  for (const check of ["3 + 4", "10 - 3", "sum([3, 4])", "let all = [3, 4]\nall[0] + 4"]) {
    assert.ok(checked({ ...sum, check }).ok, check);
  }
  assert.ok(checked(COUNTED).ok, "figure.objects reads the picture");
});

/* ---------- the numbers a check uses are the numbers its problem states ---------- */

test("a check that uses a number its problem does not state is doubted: it may have been worked out in someone's head", () => {
  const skipped = checked({ ...TAN, check: "let a = 8\nlet b = 15\na / b" });
  assert.match(skipped.doubts.join(" "), /check uses 15, which the problem does not state/);
  assert.ok(skipped.ok, "a doubt is for a person to look at: the answer itself checked");
  assert.equal(doubtsOf({ ...TAN, check: "8 / sqrt(17 * 17 - 8 * 8)" }), "");
});

test("a check that solves a different equation from the one printed is doubted", () => {
  const solve = { text: { en: "Solve \\(3x - 5 = 16\\)." } };
  assert.match(doubtsOf({ ...solve, answer: "8", check: "(19 + 5) / 3" }), /check uses 19/);
  assert.equal(doubtsOf({ ...solve, answer: "7", check: "(16 + 5) / 3" }), "");
});

test("the numbers a problem states are in its text, in words or digits, in its picture and in its given", () => {
  const rows = { answer: "12", check: "3 * 4" };
  assert.equal(doubtsOf({ ...rows, text: { en: "Three rows of four chairs. How many chairs?" } }), "");
  const [spanish] = checkedPack({ langs: ["es"], problem: [{ id: "p1", level: "practice", ...rows, text: { es: "Tres filas de cuatro sillas. ¿Cuántas sillas?" } }] });
  assert.deepEqual([spanish.ok, spanish.doubts], [true, []]);
  assert.equal(doubtsOf({ ...rows, text: { en: "How many chairs?" }, figure: { array: [3, 4] } }), "");
  assert.equal(doubtsOf({ ...rows, text: { en: "How many chairs?" }, given: { rows: 3, each: 4 } }), "");
  assert.match(doubtsOf({ ...rows, text: { en: "Some rows of four chairs. How many chairs?" } }), /check uses 3,/);
  assert.match(doubtsOf({ ...rows, text: { en: "Twenty-five rows." }, answer: "50", check: "25 * 2 + 35 - 35" }), /check uses 35,/);
});

test("a stated number brings its digits and its place values, and counting brings 0, 1, 2 and the powers of ten", () => {
  const split = { answer: "322", text: { en: "What is 46 times 7?" } };
  assert.equal(doubtsOf({ ...split, check: "40 * 7 + 6 * 7" }), "");
  assert.equal(doubtsOf({ ...split, check: "(4 * 10 + 6) * 7 * 100 / 100 + 0 * 2 + 1 - 1" }), "");
  assert.equal(doubtsOf({ answer: "3/4", text: { en: "Write 0.75 as a fraction." }, check: "75 / 100" }), "");
});

test("a place in a list is not a number of the problem, and a comment is not code", () => {
  const picked = { answer: "9", text: { en: "Add the last two marks." }, figure: { line_plot: [1, 2, 4, 5] } };
  assert.equal(doubtsOf({ ...picked, check: "let marks = figure.line_plot\nmarks[3] + marks[2] # 5 + 4 is 9, not 17" }), "");
});

test("a fact the problem takes as known is marked known, and the result says so", () => {
  const film = { answer: "150", text: { en: "A film runs 2 1/2 hours. How many minutes is that?" } };
  assert.match(doubtsOf({ ...film, check: 'F("2 1/2") * 60' }), /check uses 60,.*known\(60\)/);
  const marked = checked({ ...film, check: 'F("2 1/2") * known(60)' });
  assert.deepEqual([marked.ok, marked.doubts, marked.known], [true, [], ["60"]]);
  // A mixed number worked into a fraction by hand is doubted; written as the problem writes it, it is not.
  assert.match(doubtsOf({ ...film, check: "5 / 2 * known(60)" }), /check uses 5,.*F\("1 3\/4"\)/);
});

test("a second check and a trap are doubted like the check, and a fact one marks as known is known in the others", () => {
  const tan = { ...TAN, check: "8 / sqrt(17 * 17 - 8 * 8)", cross_check: "let adj = 15\n(8 * 3) / (adj * 3)", trap: "8 / 17 + 4" };
  assert.deepEqual(checked(tan).doubts.map((doubt) => doubt.split(", which")[0]), ["cross_check uses 15, 3", "trap uses 4"]);
  assert.deepEqual(checked({ ...tan, cross_check: "let adj = sqrt(17 * 17 - 8 * 8)\n(8 / 17) / (adj / 17)", trap: "8 / 17" }).doubts, []);
  const hours = { answer: "150", text: { en: "How many minutes is 2.5 hours?" }, check: 'F("2.5") * known(60)' };
  assert.deepEqual(checked({ ...hours, cross_check: "2 * 60 + 60 / 2", trap: 'F("2.5") * 60 + 60' }).doubts, []);
  assert.match(doubtsOf({ ...hours, check: 'F("2.5") * 60' }), /^check uses 60, which/);
});

test("a trap may read a number straight off the problem, as a student with the gap does, but not write another down", () => {
  const goals = { answer: "10", check: "25 / 100 * 40", text: { en: "25% of 40 shots are goals. How many goals?" } };
  assert.deepEqual(checked({ ...goals, trap: "let percent = 25\nF(percent)" }).traps, ["25"]);
  assert.match(notesOf({ ...goals, trap: "65" }), /trap only writes/);
  assert.match(notesOf({ ...goals, answer: "12", check: "30 / 100 * 40", text: { en: "30% of 40 shots are goals. How many goals?" }, trap: "10" }), /trap only writes/);
});

/* ---------- the numbers a problem gives, by name ---------- */

const RECIPE = { answer: "6", given: { flour: 2, per: 3, eggs: 9 },
  text: { en: "A recipe uses {given.flour} cups of flour for every {given.per} eggs. How many cups go with {given.eggs} eggs?" },
  check: "given.eggs / given.per * given.flour" };

test("a check reads the numbers its problem gives, so the words and the code cannot give different ones", () => {
  assert.deepEqual([checked(RECIPE).ok, checked(RECIPE).doubts], [true, []]);
  assert.match(notesOf({ ...RECIPE, given: { ...RECIPE.given, eggs: 12 } }), /states 6 but check gives 8/);
  assert.equal(engine("given.long + given.short", { long: "1 3/4", short: "2/3" }).formatted, "29/12");
});

test("a given the problem does not have is reported, in a check and in the text", () => {
  const notes = notesOf({ ...RECIPE, given: { flour: 2, per: 3 } });
  assert.match(notes, /check reads given\.eggs, and the problem's given has no eggs/);
  assert.match(notes, /\{given\.eggs\} is written in the problem's text/);
});

test("a check cannot change the numbers the sheet prints", () => {
  const problem = { ...RECIPE, check: "given.eggs = 12\ngiven.eggs / given.per * given.flour" };
  assert.match(notesOf(problem), /check could not be used\. two things stand side by side .*the sign = \(a value is named with let name = value/);
  assert.deepEqual(problem.given, { flour: 2, per: 3, eggs: 9 });
});

/* ---------- values a check keeps for the steps of the solution ---------- */

test("a place for a kept value names one the check keeps, and stays out of what the student is asked", () => {
  assert.match(notesOf({ ...KEPT, solution: { en: ["{kept.hypotenuse} and {}"] } }), /check keeps no value by that name.*keep\("hypotenuse", value\)/);
  assert.match(notesOf({ ...KEPT, text: { en: "\\(\\sin\\theta = \\frac{8}{17}\\), adjacent {kept.adjacent}." } }), /A value a check kept goes in the steps of a solution or in a hint/);
  assert.equal(notesOf({ ...KEPT, hints: { en: ["Which side is opposite the angle?", "The adjacent side is {kept.adjacent}.", "Divide the opposite side by it."] } }), "");
});

test("keep takes a name and one value, and one name is one value", () => {
  const kept = (check) => notesOf({ answer: "7", text: { en: "Add 3 and 4." }, check });
  assert.match(kept('keep("a", 3)\nkeep("a", 4) + 3'), /keep\("a", \.\.\.\) is given two values, 3 and 4/);
  assert.match(kept('keep("Total cups", 3)\n3 + 4'), /keep\("Total cups", \.\.\.\): a kept value's name is letters, digits and _, starting with a letter/);
  assert.equal(kept('keep("a", 3)\nkeep("a", 3)\nkeep("b", 3) + 4'), "");
});

test("a value both ways of working keep has to come out the same", () => {
  const both = { answer: "7", text: { en: "Add 3 and 4." }, check: 'keep("a", 3) + 4', cross_check: 'keep("a", 2 + 2) + 3' };
  assert.match(notesOf(both), /check keeps a = 3 but cross_check keeps a = 4/);
  assert.ok(checked({ ...both, cross_check: 'keep("a", 4 - 1) * 2 + 1' }).ok);
});

test("a 0 written in front of a letter prints a term that is not there, and is reported", () => {
  const zero = { text: { en: "Solve \\({given.a}x^2 + {given.b}x + {given.c} = 0\\)." }, given: { a: 1, b: 0, c: -4 }, check: "P(given.a, given.b, given.c).roots()", answer: "-2, 2" };
  const result = checked(zero);
  assert.equal(result.ok, false);
  assert.deepEqual(result.notes, ["{given.b} is written in front of a letter or a bracket, and it is 0, so it prints a term that is not there, such as 0x. Leave that term out of what is written, or use another number."]);
  assert.ok(checked({ ...zero, given: { a: 1, b: 3, c: -4 }, answer: "-4, 1" }).ok);
  // A 0 that stands alone is a number like any other.
  assert.ok(checked({ ...zero, text: { en: "Solve \\({given.a}x^2 + {given.c} = {given.b}\\)." } }).ok);
  const kept = checked({ ...zero, given: { a: 1, b: 2, c: -8 }, answer: "-4, 2", check: 'keep("none", given.b - 2)\nP(given.a, given.b, given.c).roots()', solution: { en: ["\\({kept.none}x\\) and {}"] } });
  assert.match(kept.notes.join(" "), /\{kept\.none\} is written in front of a letter or a bracket, and it is 0/);
});

/* ---------- answers with a letter, a root or π in them, worked out by the math engine ---------- */

// One problem whose answer is math the key typesets.
const statedAsMath = (answer, check, text, more) => checked({ answer, show_as: "math", check, text: { en: text }, ...more });
// One line of the math engine's language: what it gives in plain marks, or why it is refused.
const lineGives = (code, given) => { const out = wasm.evalDsl(code, given === undefined ? {} : { given }); assert.equal(out.error, null, code + ": " + out.error); return out.formatted; };
const lineRefused = (code, given) => { const out = wasm.evalDsl(code, given === undefined ? {} : { given }); assert.equal(out.ok, false, code + " gives " + out.formatted); return out.error; };

test("a root that comes out whole is confirmed as a plain number", () => {
  assert.ok(checked({ answer: "15", text: { en: "Legs 8 and 17." }, check: "sqrt(17 * 17 - 8 * 8)" }).ok);
});

test("an answer with a root in it is stated in simplest form", () => {
  const simplify = "Simplify \\(\\sqrt{12}\\).";
  assert.ok(statedAsMath("2\\sqrt{3}", "sqrt(12)", simplify).ok);
  assert.match(statedAsMath("\\sqrt{12}", "sqrt(12)", simplify).notes.join(" "), /states \\sqrt\{12\} but check gives 2\\sqrt\{3\}/);
  assert.match(notesOf({ answer: "2\\sqrt{3}", text: { en: simplify }, check: "sqrt(12)" }), /Add show_as = "math"/);
});

test("π stays exact, and a rounded π is not the exact answer", () => {
  assert.ok(statedAsMath("\\frac{9\\pi}{2}", "PI * 3 * 3 / 2", "A half circle of radius 3.").ok);
  assert.ok(statedAsMath("25\\pi", "PI * 5 * 5", "A circle of radius 5.").ok);
  assert.match(statedAsMath("78.5", "PI * 5 * 5", "A circle of radius 5.").notes.join(" "), /check gives 25\\pi/);
});

test("an expression is worked out with its letters and written one way: like terms combined, highest power first", () => {
  const simplify = 'let x = P("x")\n(x + 3) * 2 + x * 4';
  const text = "Simplify \\(2(x + 3) + 4x\\).";
  assert.ok(statedAsMath("6x + 6", simplify, text).ok);
  assert.ok(statedAsMath("6x+6", simplify, text).ok);
  assert.match(statedAsMath("2x + 6 + 4x", simplify, text).notes.join(" "), /states 2x \+ 6 \+ 4x but check gives 6x \+ 6/);
  assert.ok(statedAsMath("a^2 + 2ab + b^2", '(P("a") + P("b")) ^ 2', "Expand \\((a + b)^2\\).").ok);
  assert.ok(statedAsMath("x^{2} - 5x + 6", 'P("x - 2") * P("x - 3")', "Multiply \\((x - 2)(x - 3)\\).").ok);
  assert.match(statedAsMath("x^2 - 5x + 6", "P(1, -5, 6)", "Multiply \\((x - 2)(x - 3)\\).").notes.join(" "), /only writes the answer down/);
  assert.ok(statedAsMath("-\\frac{1}{2}x^2 + x", 'let x = P("x")\nx ^ 2 / -2 + x', "Write \\(x - x^2/2\\) with the highest power first.").ok);
});

test("a letter that drops out leaves a plain number", () => {
  assert.ok(checked({ answer: "6", text: { en: "Simplify \\(2(x + 3) - 2x\\)." }, check: 'let x = P("x")\n(x + 3) * 2 - x * 2' }).ok);
});

test("a factored answer is factored completely, with its factors in any order", () => {
  const factor = (answer, check, of) => statedAsMath(answer, check, "Factor \\(" + of + "\\) completely.");
  assert.ok(factor("2(x + 2)(x - 2)", "P(2, 0, -8).factored()", "2x^2 - 8").ok);
  assert.ok(factor("2(x - 2)(x + 2)", "P(2, 0, -8).factored()", "2x^2 - 8").ok);
  assert.match(factor("2(x^2 - 4)", "P(2, 0, -8).factored()", "2x^2 - 8").notes.join(" "), /states 2\(x\^2 - 4\) but check gives 2\(x \+ 2\)\(x - 2\)/);
  assert.match(factor("(x - 3)(x + 2)", "P(1, -5, 6).factored()", "x^2 - 5x + 6").notes.join(" "), /check gives \(x - 2\)\(x - 3\)/);
  assert.ok(factor("(x - 3)(x + 1)^2", 'let x = P("x")\n((x + 1) ^ 2 * (x - 3)).factored()', "(x + 1)^2(x - 3)").ok);
  assert.ok(factor("(2x + 1)(x - 3)", "P(2, -5, -3).factored()", "2x^2 - 5x - 3").ok);
  assert.ok(factor("3x(x + 2)", "P(3, 6, 0).factored()", "3x^2 + 6x").ok);
  assert.ok(factor("x^2 + 1", "P(1, 0, 1).factored()", "x^2 + 1").ok, "nothing to factor: it stays as it is");
});

test("the solutions of an equation are a list, stated in any order, and none can be dropped", () => {
  const roots = (answer, check, equation, more) => checked({ answer, check, text: { en: "Solve \\(" + equation + "\\)." }, ...more });
  assert.ok(roots("3, 2", "P(1, -5, 6).roots()", "x^2 - 5x + 6 = 0").ok);
  assert.ok(roots("2, 3", "P(1, -5, 6).roots()", "x^2 - 5x + 6 = 0").ok);
  // x^2 = 3x: dividing both sides by x loses the solution 0.
  assert.match(roots("3", "P(1, -3, 0).roots()", "x^2 - 3x = 0").notes.join(" "), /states 3 but check gives 0, 3/);
  assert.match(roots("2, 3, 3", "P(1, -5, 6).roots()", "x^2 - 5x + 6 = 0").notes.join(" "), /states 2, 3, 3 but check gives 2, 3/);
  assert.ok(roots("-1/2, 3", "P(2, -5, -3).roots()", "2x^2 - 5x - 3 = 0").ok);
  assert.ok(roots("\\frac{1 + \\sqrt{5}}{2}, \\frac{1 - \\sqrt{5}}{2}", "P(1, -1, -1).roots()", "x^2 - x - 1 = 0", { show_as: "math" }).ok);
  assert.ok(roots("no real solutions", 'let found = P(1, 0, 1).roots()\nif len(found) > 0 { found } else { "no real solutions" }', "x^2 + 1 = 0").ok);
  assert.ok(roots("7", 'let x = P("x")\n((x - 2) * 3 - 15).roots()', "3(x - 2) = 15").ok, "one solution is one answer");
  // A root this cannot write exactly is refused, and never left out of the list.
  assert.match(roots("1", "P(1, -1, 0, -2, 2).roots()", "x^4 - x^3 - 2x + 2 = 0").notes.join(" "), /states 1 but check gives 1, \\sqrt\[3\]\{2\}/);
  assert.match(roots("1", "P(1, 0, -3, 1).roots()", "x^3 - 3x + 1 = 0").notes.join(" "), /Cannot find these roots exactly: x\^3 - 3x \+ 1 cannot be factored/);
});

test("text a check joins itself is compared as written, so an order that matters is kept", () => {
  const order = { answer: "1/2, 2/3, 3/4", text: { en: "Order 3/4, 1/2 and 2/3 from least to greatest." }, check: 'join(sort([3 / 4, 1 / 2, 2 / 3]), ", ")' };
  assert.ok(checked(order).ok, notesOf(order));
  assert.match(notesOf({ ...order, answer: "3/4, 2/3, 1/2" }), /The pack states 3\/4, 2\/3, 1\/2 but check gives 1\/2, 2\/3, 3\/4\./);
});

/* ---------- logarithms and rounded decimals, worked out by the math engine ---------- */

test("a logarithm that is a fraction is found exactly", () => {
  assert.equal(lineGives("log(8, 2)"), "3");
  assert.equal(lineGives("log(2, 8)"), "1/3");
  assert.equal(lineGives("log(1 / 625, 5)"), "-4");
  assert.equal(lineGives("log(128, 4)"), "7/2");
  assert.equal(lineGives("log(25, 125)"), "2/3");
  assert.equal(lineGives("log(1, 1 / 2)"), "0");
  assert.equal(lineGives("log(32, 1 / 2)"), "-5");
  assert.equal(lineGives("log(8 / 27, 4 / 9)"), "3/2");
  assert.equal(lineGives("log(0.001, 10)"), "-3", "a decimal as the check writes it");
  assert.equal(lineGives("log(given.value, 4)", { value: "0.25" }), "-1", "and as a pack gives it");
  assert.equal(lineGives("log(10 ^ 300, 10)"), "300", "longer than a decimal can hold");
});

test("a logarithm with no value is refused, and one with a single number says it takes two", () => {
  assert.match(lineRefused("log(8)"), /'log' called with 1 argument/);
  assert.match(lineRefused("log(-8, 2)"), /needs a positive real number/);
  assert.match(lineRefused("log(0, 2)"), /needs a positive real number/);
  assert.match(lineRefused("log(8, 1)"), /a logarithm's base cannot be 1/);
  assert.match(lineRefused("log(8, -2)"), /needs a positive real number/);
});

test("a check rounds a root or π times a large number exactly: to a whole number, up, down and to a large step", () => {
  // The diagonal of a square 3,000,000,000 on a side is 4,242,640,687.119…, and a circle 300,000,000,000 across
  // is 942,477,796,076.9… round.
  assert.equal(lineGives("rounded(sqrt(2) * 3e9)"), "4242640687");
  assert.equal(lineGives("rounded(sqrt(3) * 3e9)"), "5196152423");
  assert.equal(lineGives("rounded(PI * 3e11, 1000)"), "942477796000");
  assert.equal(lineGives("rounded(sqrt(2) * 1e12)"), "1414213562373");
  assert.equal(lineGives('rounded(sqrt(2) * 1e12, 1, "up")'), "1414213562374");
  assert.equal(lineGives('rounded(sqrt(2) * 1e12, 1, "down")'), "1414213562373");
  assert.equal(lineGives("floor(PI * 1e15)"), "3141592653589793");
  assert.equal(lineGives("ceil(sqrt(2) * 1e12)"), "1414213562374");
  assert.equal(lineGives("rounded((PI * 4e10) ^ 2, 1e15)"), "15791367000000000000000");
  assert.equal(lineGives("rounded(sqrt(2) * 10 ^ 20, 0.001)"), "141421356237309504880169/1000");
  assert.equal(lineGives("rounded(root(2, 3) * 5e14, 0.01)"), "31498026247371829/50");
  assert.equal(lineGives("rounded(PI * 1e15 - sqrt(2) * 1e15)"), "1727379091216698");
  assert.equal(lineGives("rounded(sqrt(2) * 10 ^ 40)"), "14142135623730950488016887242096980785697");
  // A large number of π is told from the whole numbers on each side of it.
  assert.equal(lineGives("if PI * 1e15 > 3141592653589793 && PI * 1e15 < 3141592653589794 { 1 } else { 0 }"), "1");
  // The small ones round as they did.
  assert.equal(lineGives("rounded(sqrt(2), 0.001)"), "707/500");
  assert.equal(lineGives("rounded(PI * 2, 0.01)"), "157/25");
});

test("a check answers with a decimal by rounding it, and one left unrounded is told how", () => {
  const LOG = { answer: "0.778", show_as: "decimal", text: { en: "Evaluate log 6. Round to three decimal places." } };
  assert.match(notesOf({ ...LOG, check: "log(6, 10)" }), /check gives \\frac\{\\ln 6\}\{\\ln 10\}\. It gives that number exactly, and the pack states it rounded\. Where the problem asks for a rounded decimal, round it: rounded\(value, 0\.001\)\./);
  assert.match(lineRefused("normal().below(1.96)"), /An estimate needs explicit rounding/);
  assert.equal(lineGives("rounded(log(6, 10), 0.001)"), "389/500");
  assert.equal(lineGives("log(given.value, given.base)", { value: "1/625", base: 5 }), "-4");
  assert.equal(lineGives("10 ^ -8"), "1/100000000");
});

test("rounding a fraction or a logarithm works the answer out", () => {
  assert.ok(checked({ answer: "0.78", given: { a: 7, b: 9 }, text: { en: "Round {given.a}/{given.b} to the hundredth." }, check: "rounded(given.a / given.b, 0.01)" }).ok);
  assert.ok(checked({ answer: "0.778", given: { x: 6 }, text: { en: "Evaluate log {given.x}. Round to three decimal places." }, check: "rounded(log(given.x, 10), 0.001)" }).ok);
  assert.ok(checked({ answer: "3", given: { x: 8, b: 2 }, text: { en: "Evaluate log base {given.b} of {given.x}." }, check: "log(given.x, given.b)" }).ok);
});

const LOGGED = { id: "log", answer: "0.778", show_as: "decimal", text: { en: "Evaluate log 6. Round to three decimal places." },
  check: "rounded(log(6, 10), 0.001)" };

test("a rounded answer is confirmed, and one rounded wrongly is named in the form the problem prints", () => {
  assert.deepEqual([checked(LOGGED).ok, checked(LOGGED).doubts], [true, []]);
  assert.deepEqual(checked({ ...LOGGED, answer: "0.779" }).notes, ["The pack states 0.779 but check gives 0.778."]);
  assert.deepEqual(checked({ ...LOGGED, answer: "0.78" }).notes, ["The pack states 0.78 but check gives 0.778."]);
  // What a check rounds to is a power of ten, which belongs to counting; any other number it writes has to be stated.
  assert.deepEqual(checked({ ...LOGGED, check: 'rounded(log(6, 10), F("0.001"))' }).doubts, []);
  assert.match(doubtsOf({ ...LOGGED, check: "rounded(log(6, 10) + 0.5 - 0.5, 0.001)" }), /check uses 0\.5, which the problem does not state/);
  assert.match(notesOf({ ...LOGGED, check: "rounded(log(6, 10), 0.005)" }), /The pack states 0\.778 but check gives 0\.78\./);
});

test("an exact logarithm is confirmed with no number of the check's own, and the base and the number cannot be swapped unseen", () => {
  const power = { id: "power", answer: "4/3", text: { en: "Find x: 8^x = 16." }, given: { base: 8, value: 16 }, check: "log(given.value, given.base)" };
  assert.deepEqual([checked(power).ok, checked(power).doubts], [true, []]);
  assert.deepEqual(checked({ ...power, check: "log(given.base, given.value)" }).notes, ["The pack states 4/3 but check gives 3/4."]);
  // A log that is no fraction is kept as it is, so a wrong stated answer is told what the check found.
  assert.deepEqual(checked({ ...power, given: { base: 8, value: 12 } }).notes, ["The pack states 4/3 but check gives \\frac{\\ln 12}{\\ln 8}."]);
});

/* ---------- faults the audit of 2026-12-05 found, on the math engine ---------- */

test("a whole number past where plain arithmetic is exact is worked out exactly", () => {
  const powers = { a: 3, b: 40 };
  assert.equal(lineGives("given.a ^ given.b", powers), "12157665459056928801");
  assert.equal(lineGives("9007199254740991"), "9007199254740991");
  assert.equal(lineGives("2 ^ 70 / 2 ^ 68"), "4");
  const stated = checked({ given: powers, text: { en: "{given.a} to the power {given.b}" }, answer: "12157665459056928768", check: "given.a ^ given.b" });
  assert.deepEqual(stated.notes, ["The pack states 12157665459056928768 but check gives 12157665459056928801."], "the wrong value plain arithmetic gives is not confirmed");
});

test("a number written with a power of ten is read exactly where a check rounds or takes a log", () => {
  assert.equal(lineGives("rounded(3.2e12 * 2.5e9, 1e20)"), "8000000000000000000000");
  assert.equal(lineGives("rounded(PI, 1e-7)"), "31415927/10000000");
  assert.equal(lineGives("log(1e22, 10)"), "22");
  assert.equal(lineGives("log(1e-7, 10)"), "-7");
});

test("a number a check writes in quotes is read with the marks people write it with", () => {
  assert.equal(lineGives('F("4,206") * 2'), "8412");
  assert.equal(lineGives('F("25%") * 80'), "20");
});

test("a bare number shown as a percent or as money is refused: the pack states it with its sign", () => {
  // 40 held as a percent is 4000%: the fault was that this was confirmed and printed.
  const scaled = judged({ answer: "40", show_as: "percent", check: "given.a / given.b * 100" });
  assert.equal(scaled.ok, false);
  assert.match(scaled.notes.join(" "), /^The answer 40 with show_as = "percent" prints as 4000%\. State a percent the way the key prints it, with its sign: answer = "4000%"\. A check returns a percent as a fraction of the whole: 40 \/ 100 for 40%\./);
  const cents = judged({ answer: "350", show_as: "money", check: "given.n * given.c" });
  assert.match(cents.notes.join(" "), /^The answer 350 with show_as = "money" prints as \$350\.00\. State money the way the key prints it, with its sign: answer = "\$350\.00"/);
  assert.match(judged({ answer: "0.4", show_as: "percent", check: "given.a / given.b" }).notes.join(" "), /answer = "40%"/);
  assert.match(judged({ answer: "$3.50", show_as: "percent", check: "given.n * given.c / 100" }).notes.join(" "), /prints as 350%/);
  // Stated with its sign, with show_as or without, it is confirmed.
  assert.equal(judged({ answer: "40%", show_as: "percent", check: "given.a / given.b" }).ok, true);
  assert.equal(judged({ answer: "$3.50", show_as: "money", check: "given.n * given.c / 100" }).ok, true);
});

test("an answer a check returns as text is compared as text: a date with a slash is not a fraction", () => {
  const due = 'join([given.month, given.days + 1], "/")';
  // 6/12 and 1/2 are the same fraction and different dates.
  assert.deepEqual(judged({ answer: "1/2", check: due }).notes, ["The pack states 1/2 but check gives 6/12."]);
  assert.deepEqual(judged({ answer: "1/2", show_as: "text", check: due }).notes, ["The pack states 1/2 but check gives 6/12."]);
  const date = { answer: "6/12", show_as: "text", check: due };
  assert.deepEqual([judged(date).ok, keyPrints(date)], [true, "6/12"]);
  // Text that prints as itself needs nothing: a place to circle, a name, a list of places.
  assert.equal(judged({ answer: "2", check: 'join([given.a], "")' }).ok, true);
  assert.equal(judged({ answer: "  rosa ", check: 'if given.a < given.b { "Rosa" } else { "Leo" }' }).ok, true);
  assert.equal(judged({ answer: "June 12", check: 'join(["June", given.days + 1], "  ")' }).ok, true, "room between words changes nothing");
  // Text is not read as a number to make it match.
  // Where the value is the same, the note says to return the number itself, as the key writes it the pack's way.
  assert.deepEqual(judged({ answer: "0.5", check: 'join([given.a - 1, given.a], "/")' }).notes, ["The pack states 0.5 but check gives 1/2. The value is the same, and check gives it as text, which is compared as it is written. Return the number itself: the key writes it the way the pack states it."]);
  assert.deepEqual(judged({ answer: "0.6", check: 'join([given.a - 1, given.a], "/")' }).notes, ["The pack states 0.6 but check gives 1/2."]);
});

test("a place in a picture that names nothing, or a kept value in the wrong picture, is reported", () => {
  const base = { id: "p", given: { long: 8, wide: 7 }, text: { en: "A rectangle {given.long} by {given.wide}." }, answer: "56",
    check: 'keep("around", 2 * (given.long + given.wide))\nkeep("side", sqrt(given.long))\ngiven.long * given.wide' };
  const notes = (more) => notesOf({ ...base, ...more });
  assert.equal(notes({ key_figure: { strip: [{ parts: [[8, "{kept.around}"]] }] } }), "");
  assert.match(notes({ figure: { strip: [{ parts: [[8, "{given.tall}"]] }] } }), /\{given\.tall\} is written in the problem's figure, and the problem's given has no tall\./);
  assert.match(notes({ figure: { strip: [{ parts: [[8, "{kept.around}"]] }] } }), /\{kept\.around\} is written in the problem's figure\. A value a check kept is printed on the key: write it in key_figure\./);
  assert.match(notes({ key_figure: { strip: [{ parts: [[8, "{kept.total}"]] }] } }), /\{kept\.total\} is written in the problem's key_figure, and check keeps no value by that name/);
  assert.match(notes({ key_figure: { strip: [{ parts: [[8, "{kept.side}"]] }] } }), /\{kept\.side\} is written in the problem's key_figure, and 2√2 is math\. A picture's label prints a number or words/);
});

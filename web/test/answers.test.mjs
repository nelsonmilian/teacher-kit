// How the page reads, typesets and prints answers that are more than one number: math typed with plain marks made
// LaTeX and LaTeX made plain, scientific and repeating forms, a percent with a fraction in it, a list filled into the
// words, and the exact roots and π the answer box works with. Every pack's answers are worked out by the math engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const { F } = K;
const wasm = await loadMathEngineWasm();

// One problem checked as a pack is, its answers by the math engine and what its page draws by the code that draws it:
// "ok", "look" when a number in it is to be looked at again, or its notes.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", text: { en: problem.words || "" }, ...problem }] };
  delete pack.problem[0].words;
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  const result = K.withDrawn(results, K.drawnChecks(pack, results))[0];
  return !result.ok ? result.notes.join(" ") : result.doubts.length ? "look" : "ok";
}
// Every way of stating an answer that is right, and every way that is wrong.
function states(problem, right, wrong = []) {
  for (const answer of right) {
    const [text, show_as] = [].concat(answer);
    assert.equal(run({ ...problem, answer: text, ...(show_as ? { show_as } : {}) }), "ok", text);
  }
  for (const answer of wrong) {
    const [text, show_as] = [].concat(answer);
    assert.match(run({ ...problem, answer: text, ...(show_as ? { show_as } : {}) }), /The pack states/, text);
  }
}
// One line of the math engine's language worked out: { ok, formatted, latex, error }.
const value = (code, given) => wasm.evalDsl(code, given === undefined ? {} : { given });
// What the line gives, in plain marks and in LaTeX, where the engine works it out.
const worked = (code, given) => { const out = value(code, given); assert.equal(out.error, null, out.error); return out.formatted; };
const workedTex = (code, given) => { const out = value(code, given); assert.equal(out.error, null, out.error); return out.latex; };

test("a number with roots in it gives its decimal to the last place", () => {
  assert.ok(Math.abs(K.root(2).add(K.root(3)).toNumber() - 3.1462643699419726) < 1e-12);
  assert.ok(Math.abs(K.root(2).toNumber() - Math.SQRT2) < 1e-15);
});
test("the square root of a square is the number, however long the sum under it", () => {
  const { F, root, PI } = K;
  // Each of these squared, under a root, is the root of a sum of a hundred terms that does not come out. Less the
  // number it is nothing, and the proof of that is too long for the top as it first stands: it goes through once
  // what the top shares with the bottom is out. The two were said not to be equal.
  const a = F(1).div(PI.add(root(20, 3)).add(root(29, 3))), b = F(1).div(root(2).sub(PI).mul(root(3, 3).sub(root(26, 4))));
  for (const x of [a, b]) {
    const back = root(x.mul(x));
    assert.equal(x.sign(), 1);
    assert.equal(back.eq(x), true);
    assert.equal(String(back.sub(x)), "0");
    assert.equal(back.eq(x.neg()), false);
    assert.equal(back.eq(x.add(F(1n, 10n ** 30n))), false);
    assert.equal(back.toNumber(), x.toNumber());
  }
});
test("math typed with plain marks is read the usual way around a power, a root and a slash", () => {
  assert.equal(K.tex("∛20 + ∜5", "math"), "\\sqrt[3]{20} + \\sqrt[4]{5}");
  // It is typeset the way it is read: the slash divides the whole power, and the whole root.
  assert.equal(K.tex("π^2/2", "math"), "\\pi ^2/2");
  assert.equal(K.tex("x^2/3 + 1/2", "math"), "x^2/3 + \\frac{1}{2}");
  assert.equal(K.tex("√3/2", "math"), "\\sqrt{3}/2");
  // Among words, a root over a number is stacked whole, where the 3/2 after the root sign used to be.
  assert.deepEqual(K.segments("sin 60° = √3/2 and tan 60° = √3."), [{ text: "sin 60° = " }, { tex: "\\frac{\\sqrt{3}}{2}" }, { text: " and tan 60° = √3." }]);
  assert.deepEqual(K.segments("It is 5√3/2 or ∛5/2."), [{ text: "It is " }, { tex: "\\frac{5\\sqrt{3}}{2}" }, { text: " or " }, { tex: "\\frac{\\sqrt[3]{5}}{2}" }, { text: "." }]);
  assert.deepEqual(K.segments("Add 1/2 and 1 3/4 on 3/14/2016."), [{ text: "Add " }, { tex: "\\frac{1}{2}" }, { text: " and " }, { tex: "1\\frac{3}{4}" }, { text: " on 3/14/2016." }]);
  assert.equal(K.plainMath("\\frac{1}{\\pi + 1}"), "1/(π + 1)");
  assert.equal(K.plainMath("\\frac{5}{2\\pi}"), "5/(2π)");
  assert.equal(K.plainMath("\\frac{9\\pi}{2}"), "9π/2");
  assert.equal(K.plainMath("5\\sqrt[3]{2} + \\sqrt{4 + 2\\sqrt{2}}"), "5∛2 + √(4 + 2√2)");
});
test("±, a degree sign and π over a number typed plainly are typeset", () => {
  assert.equal(K.tex("1 ± 2i", "math"), "1 \\pm 2i");
  assert.equal(K.tex("30° + 360°k, 150° + 360°k", "math"), "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k");
  assert.equal(K.tex("π/6 + 2πk, 5π/6 + 2πk", "math"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
  assert.equal(K.tex("x = π/6, k ∈ ℤ", "math"), "x = \\frac{\\pi}{6}, k \\in \\mathbb{Z}");
  assert.equal(K.tex("π^2/2", "math"), "\\pi ^2/2");
  assert.deepEqual(K.segments("sin π/6 = 1/2 and cos 5π/6 = -√3/2."),
    [{ text: "sin " }, { tex: "\\frac{\\pi}{6}" }, { text: " = " }, { tex: "\\frac{1}{2}" }, { text: " and cos " }, { tex: "\\frac{5\\pi}{6}" }, { text: " = -" }, { tex: "\\frac{\\sqrt{3}}{2}" }, { text: "." }]);
  assert.equal(K.plainMath("30^\\circ + 360^\\circ k"), "30° + 360°k");
  assert.equal(K.plainMath("\\frac{1}{2} + \\frac{5}{2}i"), "1/2 + 5/2 i");
  assert.equal(K.plainMath("-\\frac{1}{2} \\pm \\frac{\\sqrt{3}}{2}i"), "-1/2 ± √3/2 i");
  assert.equal(K.plainMath("\\frac{\\pi}{6} + 2\\pi k, k \\in \\mathbb{Z}"), "π/6 + 2πk, k ∈ ℤ");
  // A Greek letter is its own mark, with no space left where its name ended.
  assert.equal(K.plainMath("\\frac{1}{2}r^2\\theta"), "1/2 r^2θ");
  assert.equal(K.plainMath("\\Delta x = \\frac{s}{\\theta}"), "Δx = s/θ");
  assert.equal(K.plainMath("4\\pi x^2"), "4πx^2");
  assert.equal(K.plainMath("\\pi \\approx 3.14"), "π ≈ 3.14");
});
test("scientific notation is a form a number is stated and printed in", () => {
  assert.equal(K.formOf({ answer: "1.6 \\times 10^{8}", show_as: "math" }), "scientific");
  assert.equal(K.show(F(160000000), "scientific"), "1.6 × 10^8");
  assert.equal(K.tex(F(143, 2000000000), "scientific"), "7.15 \\times 10^{-8}");
  assert.equal(K.show(F(143, 2000000000), "scientific"), "7.15 × 10^-8");
  assert.equal(K.show(F("1204000000000000000000000"), "scientific"), "1.204 × 10^24");
  assert.equal(K.show(F(16, 1), "scientific"), "1.6 × 10^1");
  assert.throws(() => K.show(F(1, 3), "scientific"), /no exact decimal form/);
  // A given in scientific notation is typeset where it stands.
  assert.equal(K.fill("Multiply {given.a} by 2.", { given: { a: "3.2 × 10^4" } }), "Multiply \\(3.2 \\times 10^{4}\\) by 2.");
});
test("a repeating decimal is read from its bar and printed with one", () => {
  assert.equal(K.formOf({ answer: "0.\\overline{27}" }), "repeating");
  assert.equal(K.tex(F(1, 6), "repeating"), "0.1\\overline{6}");
  assert.equal(K.tex(F(-7, 3), "repeating"), "-2.\\overline{3}");
  assert.equal(K.show(F(1, 4), "repeating"), "0.25");
  assert.ok(K.parseAnswer(K.show(F(3, 11), "repeating")).eq(F(3, 11)));
  assert.throws(() => K.show(F(1, 3), "decimal"), /show_as = "repeating"/);
});
test("a percent that does not end as a decimal is written with a fraction", () => {
  assert.equal(K.show(F(1, 3), "percent"), "33 1/3%");
  assert.equal(K.tex(F(1, 3), "percent"), "33\\frac{1}{3}\\%");
  assert.equal(K.show(F(1, 8), "percent"), "12.5%");
});
test("a list of numbers a problem gives is filled into its words, each in its form", () => {
  assert.equal(K.fill("Times: {given.times} seconds.", { given: { times: [9, 72, 105, "1/2"] } }), "Times: 9, 72, 105, 1/2 seconds.");
  assert.equal(K.fill("\\({given.times}\\)", { given: { times: [9, "1/2"] } }), "\\(9, \\frac{1}{2}\\)");
});
test("a polynomial takes a root or π as the number in front of a letter", () => {
  assert.equal(String(K.P("x").mul(K.PI).add(K.root(2))), "\\pi x + \\sqrt{2}");
});
test("a root or π read as a whole number or a fraction says it is neither", () => {
  assert.throws(() => K.root(2).n, /This takes a whole number or a fraction, and \\sqrt\{2\} is neither\./);
  assert.throws(() => K.PI.mul(2).d, /This takes a whole number or a fraction, and 2\\pi is neither\./);
  assert.throws(() => K.root(2).add(K.PI).n, /This takes a whole number or a fraction, and \\sqrt\{2\} \+ \\pi is neither\./);
});
test("math typed with plain marks is made LaTeX to be typeset", () => {
  assert.equal(K.tex("x >= 5/3", "math"), "x \\ge  \\frac{5}{3}");
  assert.equal(K.tex("[3, 5) ∪ (5, ∞)", "math"), "[3, 5) \\cup  (5, \\infty )");
  assert.equal(K.tex("x < 1 or x > 3", "math"), "x < 1 \\text{ or } x > 3");
  // Stated as the engine writes it, with the word set as a word already, it is left alone.
  assert.equal(K.tex("x < 1 \\text{ or } x > 3", "math"), "x < 1 \\text{ or } x > 3");
  assert.equal(K.tex("-\\sqrt{3} < x < -\\sqrt{2} \\text{ or } \\sqrt{2} < x < \\sqrt{3}", "math"), "-\\sqrt{3} < x < -\\sqrt{2} \\text{ or } \\sqrt{2} < x < \\sqrt{3}");
  assert.equal(K.tex("x \\ne 1 \\text{ and } x \\ne 3", "math"), "x \\ne 1 \\text{ and } x \\ne 3");
  assert.equal(K.tex("x < 1 \\mathrm{ or } x > 3 or x = 2", "math"), "x < 1 \\mathrm{ or } x > 3 \\text{ or } x = 2");
  assert.equal(K.tex("2 * (8 + 7)", "math"), "2 \\times  (8 + 7)");
  assert.equal(K.tex("50%", "math"), "50\\%");
  assert.equal(K.tex("\\frac{1}{2}x \\le 3\\%", "math"), "\\frac{1}{2}x \\le 3\\%");
  assert.equal(K.tex("~q -> ~p", "math"), "\\lnot q \\to  \\lnot p");
});
test("math is read as plain words where it is not typeset", () => {
  for (const [source, plain] of [["2\\sqrt{3}", "2√3"], ["\\frac{1 + \\sqrt{5}}{2}", "(1 + √5)/2"], ["\\frac{9\\pi}{2}", "9π/2"], ["x \\ge \\frac{7}{2}", "x ≥ 7/2"],
    ["\\left(\\frac{1}{2}, 4\\right)", "(1/2, 4)"], ["\\{1, 2\\}", "{1, 2}"], ["\\lnot q \\to \\lnot p", "¬q → ¬p"], ["(-\\infty, -3) \\cup (3, \\infty)", "(-∞, -3) ∪ (3, ∞)"],
    ["\\begin{bmatrix} 5 & 1 \\\\ 4 & 6 \\end{bmatrix}", "[[5, 1], [4, 6]]"], ["2^{3} \\times 3^{2} \\times 5", "2^3 × 3^2 × 5"], ["x^2 - 5x + 6", "x^2 - 5x + 6"]]) {
    assert.equal(K.plainMath(source), plain);
  }
});
test("what a check keeps can be an answer of any of these kinds", () => {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", text: { en: "A(1, 2) and B(5, 4)" }, given: { ax: 1, ay: 2, bx: 5, by: 4 },
    check: 'let a = Point(given.ax, given.ay)\nlet b = Point(given.bx, given.by)\nkeep("middle", a.midpoint(b))\nkeep("left", Time("3:05 p.m."))\na.slope(b)', answer: "1/2" }] };
  const [result] = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  assert.ok(result.ok, result.notes.join(" "));
  const kept = (name) => { const { text, tex, math } = result.kept[name]; return { text, tex, math }; };
  assert.deepEqual(kept("middle"), { text: "(3, 3)", tex: "(3, 3)", math: true });
  assert.deepEqual(kept("left"), { text: "3:05 p.m.", tex: "\\text{3:05 p.m.}", math: false });
});

/* ---------- points and vectors ---------- */

const MIDPOINT = { words: "A(-3, 4) and B(4, 2)", given: { ax: -3, ay: 4, bx: 4, by: 2 }, check: "Point(given.ax, given.ay).midpoint(Point(given.bx, given.by))" };

test("a point matches however its numbers are written, and only in its own order", () => {
  states(MIDPOINT, ["(1/2, 3)", "(1/2,3)", "(0.5, 3)", ["(\\frac{1}{2}, 3)", "math"], ["\\left(\\frac{1}{2}, 3\\right)", "math"]], ["(3, 1/2)", "(1/2, 4)", "1/2, 3"]);
});
test("a point stated in LaTeX asks to be typeset", () => {
  assert.match(run({ ...MIDPOINT, answer: "(\\frac{1}{2}, 3)" }), /is written in LaTeX\. Add show_as = "math"/);
});
test("several points are stated in the order the check builds them, or in any order where it says so", () => {
  const turning = { words: "(-1, 9) and (3, -23)", given: { a: -1, b: 9, c: 3, d: -23 }, check: "[Point(given.c, given.d), Point(given.a, given.b)]" };
  states(turning, ["(3, -23), (-1, 9)", "(3,-23), (-1,9)"], ["(-1,9), (3,-23)", "(9, -1), (3, -23)"]);
  states({ ...turning, check: "AnyOrder([Point(given.c, given.d), Point(given.a, given.b)])" }, ["(-1,9), (3,-23)", "(3, -23), (-1, 9)"], ["(9, -1), (3, -23)"]);
  // The points the engine finds on a curve.
  states({ words: "x^3 - 3x^2 - 9x + 4", given: { a: 1, b: -3, c: -9, d: 4 }, check: "P(given.a, given.b, given.c, given.d).turningPoints()" },
    ["(-1,9), (3,-23)"], ["(9, -1), (3, -23)", "(-1, 9)"]);
});
test("points measure distance, slope and area exactly, and vectors add and project", () => {
  assert.equal(workedTex("Point(0, 0).distance(Point(4, 6))"), "2\\sqrt{13}");
  assert.equal(worked("Point(1, 1).slope(Point(4, 3))"), "2/3");
  assert.match(value("slope(Point(1, 1), Point(1, 3))").error, /goes straight up, so it has no slope\. Its equation is x = 1: Line\(Point\(1, 1\), Point\(1, 3\)\)/);
  assert.equal(worked("area([Point(0, 0), Point(4, 0), Point(4, 3)])"), "6");
  assert.equal(workedTex("let a = Vector(4, 1)\nlet b = Vector(2, 3)\nb.times(a.dot(b) / b.dot(b))"), "\\langle \\frac{22}{13}, \\frac{33}{13} \\rangle");
  assert.equal(worked("Vector(3, 4).length()"), "5");
  states({ words: "4 1 2 3", given: { a: 4, b: 1, c: 2, d: 3 }, check: "Vector(given.a, given.b).add(Vector(given.c, given.d))" },
    ["<6, 4>", ["\\langle 6, 4 \\rangle", "math"], "(6, 4)"], ["<4, 6>"]);
});
test("a point that is only written down is refused like any answer that is", () => {
  assert.match(run({ words: "(3, 4)", check: "Point(3, 4)", answer: "(3, 4)" }), /only writes the answer down/);
});

/* ---------- sets ---------- */

const UNION = { words: "A = {1, 2, 3}, B = {3, 4, 5}", given: { a: [1, 2, 3], b: [3, 4, 5] }, check: "SetOf(given.a).union(SetOf(given.b))" };

test("a set matches in any order, with its braces", () => {
  states(UNION, ["{5, 4, 3, 2, 1}", "{1,2,3,4,5}", ["\\{1, 2, 3, 4, 5\\}", "math"]], ["{1, 2, 3, 4}", "{1, 2, 3, 4, 5, 6}"]);
});
test("the set of nothing, a set of words and a set of sets", () => {
  const none = { words: "1 2 3 4", given: { a: [1, 2], b: [3, 4] }, check: "SetOf(given.a).intersect(SetOf(given.b))" };
  states(none, ["∅", "{}", ["\\varnothing", "math"], ["\\emptyset", "math"]], ["{0}"]);
  const tosses = { words: "H T", given: { sides: ["H", "T"] }, check: 'SetOf(flat(map(given.sides, "a", map(given.sides, "b", join([a, b], "")))))' };
  states(tosses, ["{HH, HT, TH, TT}", "{TT, TH, HT, HH}"], ["{HH, HT, TT}"]);
  states({ words: "a b", given: { all: ["a", "b"] }, check: "SetOf(given.all).subsets()" }, ["{{}, {a}, {b}, {a, b}}", "{{b, a}, {b}, {}, {a}}"], ["{{a}, {b}, {a, b}}"]);
  const less = value("SetOf([3, 1, 2, 3]).minus([2])");
  assert.equal(less.value.kind, "set");
  assert.equal(less.formatted, "1, 3");
  assert.equal(worked("SetOf([3, 1, 2, 3]).size"), "3");
});

/* ---------- intervals and inequalities ---------- */

const SOLVED = { words: "3x - 4 ≥ 1", given: { a: 3, b: 4, c: 1 }, check: 'P("x").mul(given.a).sub(given.b).where(">=", given.c)' };

test("an inequality is solved, and matches as an inequality or as an interval", () => {
  // An inequality is math, so it is typeset however it is stated.
  states({ ...SOLVED, show_as: "math" }, ["x \\ge \\frac{5}{3}", "x \\geq \\frac{5}{3}", "x >= 5/3", "x ≥ 5/3", "5/3 <= x", "[5/3, ∞)", "\\left[\\frac{5}{3}, \\infty\\right)",
    "\\{x \\mid x \\ge \\frac{5}{3}\\}"], ["x > 5/3", "x <= 5/3", "(5/3, ∞)", "x >= 5"]);
});
test("a quadratic inequality is worked out from its roots", () => {
  const inside = { words: "x^2 - 4 < 0", given: { c: 4 }, check: 'P("x").pow(2).sub(given.c).where("<", 0)', show_as: "math" };
  states(inside, ["-2 < x < 2", "(-2, 2)"], ["-2 <= x <= 2", "x < 2"]);
  states({ ...inside, check: 'P("x").pow(2).sub(given.c).where(">=", 0)' }, ["x <= -2 or x >= 2", "(-\\infty, -2] \\cup [2, \\infty)"], ["x < -2 or x > 2"]);
  // Every number, no number, and ends that are roots.
  states({ words: "x^2 + 1 > 0", given: { c: 1 }, check: 'P("x").pow(2).add(given.c).where(">", 0)', show_as: "math" }, ["all real numbers", "\\text{all real numbers}", "(-\\infty, \\infty)"], ["x > 0"]);
  states({ words: "x^2 + 1 < 0", given: { c: 1 }, check: 'P("x").pow(2).add(given.c).where("<", 0)', show_as: "math" }, ["no solution", "\\text{no solution}", "∅"], ["x < 0"]);
  states({ words: "x^2 - 2 < 0", given: { c: 2 }, check: 'P("x").pow(2).sub(given.c).where("<", 0)', show_as: "math" }, ["-\\sqrt{2} < x < \\sqrt{2}"], ["-2 < x < 2"]);
});
test("intervals join, meet and leave numbers out", () => {
  const domain = { words: "from 3, not 5", given: { from: 3, not: 5 }, check: 'Interval(given.from, "inf", "[)").except(given.not)', show_as: "math" };
  states(domain, ["[3, 5) ∪ (5, ∞)", "[3, 5) \\cup (5, \\infty)", "3 <= x < 5 or x > 5"], ["[3, ∞)", "(3, 5) ∪ (5, ∞)"]);
  states({ words: "4 7", given: { a: 4, b: 7 }, check: "Interval(given.b - given.a, given.b + given.a)" }, ["3 < x < 11", "(3, 11)"], ["[3, 11]"]);
  states({ words: "0.52 0.031", given: { p: "0.52", m: "0.031" }, check: "Interval(given.p - given.m, given.p + given.m)" }, ["(0.489, 0.551)"], ["(0.49, 0.55)"]);
  assert.equal(worked('Interval(1, 4, "[]").and(Interval(2, 9))'), "(2, 4]");
  assert.equal(worked('Interval(1, 2).or(Interval(2, 3, "[)"))'), "(1, 3)");
  states({ words: "not 2", given: { c: 2 }, check: 'Interval("-inf", "inf").except(given.c).of("x")', show_as: "math" }, ["x \\ne 2", "x \\neq 2"], ["x = 2"]);
  assert.match(value('Interval(3, "inf", "[]")').error, /infinity endpoint must be open/);
});

/* ---------- equations ---------- */

const LINE = { words: "(2, 2) and (6, 0)", given: { ax: 2, ay: 2, bx: 6, by: 0 }, check: "Line(Point(given.ax, given.ay), Point(given.bx, given.by))", show_as: "math" };

test("an equation matches any equation that says the same thing", () => {
  states(LINE, ["x + 2y = 6", "y = -\\frac{1}{2}x + 3", "y = -1/2x + 3", "2y = 6 - x", "y = 3 - 0.5x"], ["x + 2y = 5", "y = 1/2x + 3", "x + 2y"]);
  const circle = { words: "center (2, -1), radius 3", given: { h: 2, k: -1, r: 3 }, check: 'let x = P("x")\nlet y = P("y")\nEquation((x - given.h) ^ 2 + (y - given.k) ^ 2, given.r * given.r)', show_as: "math" };
  states(circle, ["(x - 2)^{2} + (y + 1)^{2} = 9", "(x - 2)^2 + (y + 1)^2 = 9", "x^2 - 4x + y^2 + 2y = 4"], ["(x + 2)^2 + (y - 1)^2 = 9"]);
  assert.equal(worked("Line(Point(2, 2), Point(6, 0)).standard()"), "x + 2y = 6");
  assert.equal(workedTex('Line(Point(2, 2), Point(6, 0)).standard().solvedFor("y")'), "y = -\\frac{1}{2}x + 3");
  assert.equal(worked("Line(Point(3, 1), Point(3, 8))"), "x = 3");
  assert.equal(worked("Line(Point(0, 1), 2).meets(Line(Point(0, 7), -1))"), "(2, 5)");
});
test("an equation that models a situation matches however it is arranged", () => {
  const bags = { words: "6 bags hold 48 apples", given: { bags: 6, apples: 48 }, check: 'Equation(Product(given.bags, "n"), given.apples)', show_as: "math" };
  states(bags, ["6 × n = 48", "n × 6 = 48", "6n = 48", "48 ÷ n = 6", "48 = 6 × n"], ["6 + n = 48", "6 × n = 84"]);
});
test("an equation can name a function or a term of a sequence", () => {
  states({ words: "2 3", given: { m: 2, b: 3 }, check: 'Equation("f(x)", P("x") * given.m + given.b)', show_as: "math" }, ["f(x) = 2x + 3", "f(x) = 3 + 2x"], ["f(x) = 3x + 2", "y = 2x + 3"]);
  const sequence = { words: "3, 7, 11", given: { first: 3, second: 7 }, show_as: "math", check: 'let d = given.second - given.first\n[Equation(P("a_1"), given.first), Equation(P("a_n"), P("a_{n-1}") + d)]' };
  states(sequence, ["a_1 = 3, a_n = a_{n-1} + 4", "a_{1} = 3, a_n = a_{n - 1} + 4"], ["a_1 = 3, a_n = a_{n-1} + 3", "a_n = a_{n - 1} + 4, a_{1} = 3"]);
});

/* ---------- one polynomial over another ---------- */

// (x² − 16)/(x² − x − 12): the top and the bottom share x − 4.
const SIMPLIFY = { words: "(x^2 - 16)/(x^2 - x - 12)", given: { top: 16, middle: 1, bottom: 12 }, check: "P(1, 0, -given.top).div(P(1, -given.middle, -given.bottom))" };

test("one polynomial over another comes out in lowest terms", () => {
  assert.equal(workedTex("P(1, 0, -16).div(P(1, -1, -12))"), "\\frac{x + 4}{x + 3}");
  assert.equal(workedTex('let x = P("x")\n2 / (x + 3) + 5 / (x - 1)'), "\\frac{7x + 13}{x^2 + 2x - 3}");
  assert.equal(workedTex('let x = P("x")\n(x ^ 2 - 1).div(x * 4).div((x + 1).div(x ^ 2 * 2))'), "\\frac{x^2 - x}{2}");
  // A fraction inside a fraction.
  assert.equal(workedTex('let x = P("x")\n(1 + 2 / x) / (1 - 4 / x ^ 2)'), "\\frac{x}{x - 2}");
  // The sign goes on top, and the numbers are whole with nothing all of them share.
  assert.equal(workedTex('let x = P("x")\n(x - 3).div(x * -2 + 4)'), "\\frac{-x + 3}{2x - 4}");
  assert.equal(workedTex('let x = P("x")\n(x / 3 + 1 / 2).div(x - 1 / 4)'), "\\frac{4x + 6}{12x - 3}");
});
test("where nothing is left under it, it is a polynomial or a number again", () => {
  assert.equal(worked("P(1, 0, -25).div(P(1, 2)).mul(P(1, 2).div(P(1, 5)))"), "x - 5");
  assert.equal(worked("P(1, 0, -25).div(P(1, 5)).factored()"), "x - 5");
  assert.equal(worked('let x = P("x")\nx * 3 / (x * 6)'), "1/2");
  assert.equal(worked('let x = P("x")\n(x - 1) / (1 - x)'), "-1");
  assert.equal(worked('let x = P("x")\n0 / (x + 1)'), "0");
  // What a function changes by over a step, before the step shrinks to nothing.
  assert.equal(worked('let x = P("x")\nlet h = P("h")\nlet f = P(3, -1, 0)\n(f.at(x + h) - f) / h'), "3h + 6x - 1");
});
test("what the top and the bottom share is found with several letters too", () => {
  assert.equal(workedTex('let a = P("a")\nlet b = P("b")\n(a ^ 2 * b * 6 - a * b ^ 2 * 9) / (a ^ 2 * 4 - b ^ 2 * 9)'), "\\frac{3ab}{2a + 3b}");
  assert.equal(workedTex('let x = P("x")\nlet y = P("y")\nx ^ 4 * y ^ 2 * 18 / (x * y ^ 5 * 12)'), "\\frac{3x^3}{2y^3}");
  assert.equal(workedTex('let x = P("x")\nlet y = P("y")\n(x ^ 2 - y ^ 2) / (x - y) ^ 2'), "\\frac{x + y}{x - y}");
  assert.equal(workedTex('let a = P("a")\nlet b = P("b")\nlet c = P("c")\n(a * c + b * c + a + b) / ((c ^ 2 - 1) * (a + b) ^ 2)'), "\\frac{1}{ac + bc - a - b}");
  assert.equal(workedTex('let x = P("x")\nlet y = P("y")\nlet z = P("z")\n(x * y + x * z) / (y ^ 2 - z ^ 2)'), "\\frac{x}{y - z}");
});
test("it is stated as one fraction in lowest terms, multiplied out or in factors", () => {
  states(SIMPLIFY,
    [["\\frac{x + 4}{x + 3}", "math"], ["(x + 4)/(x + 3)", "math"], ["\\frac{4 + x}{3 + x}", "math"], ["\\frac{-x - 4}{-x - 3}", "math"], ["-\\frac{x + 4}{-x - 3}", "math"]],
    [["\\frac{2x + 8}{2x + 6}", "math"], ["\\frac{x^2 - 16}{x^2 - x - 12}", "math"], ["\\frac{(x - 4)(x + 4)}{(x - 4)(x + 3)}", "math"], ["1 + \\frac{1}{x + 3}", "math"],
      ["\\frac{x + 5}{x + 3}", "math"], ["\\frac{x + 4}{x - 3}", "math"], "x + 4/x + 3", ["\\frac{\\frac{1}{2}x + 2}{\\frac{1}{2}x + \\frac{3}{2}}", "math"],
      ["\\frac{0.5x + 2}{0.5x + 1.5}", "math"], ["\\frac{x + x + 4 - x}{x + 3}", "math"], ["\\frac{x + 4}{1(x + 3)}", "math"], ["(x + 4)(x + 3)^{-1}", "math"]]);
  const sum = { words: "2/(x + 3) + 5/(x - 1)", given: { a: 2, p: 3, b: 5, q: 1 }, check: 'let x = P("x")\ngiven.a / (x + given.p) + given.b / (x - given.q)' };
  states(sum,
    [["\\frac{7x + 13}{x^2 + 2x - 3}", "math"], ["\\frac{7x + 13}{(x + 3)(x - 1)}", "math"], ["\\frac{7x+13}{(x-1)(x+3)}", "math"], ["\\frac{13 + 7x}{x^2 + 2x - 3}", "math"]],
    [["\\frac{2}{x + 3} + \\frac{5}{x - 1}", "math"], ["\\frac{14x + 26}{2x^2 + 4x - 6}", "math"], ["\\frac{7x + 13}{x^2 + 2x + 0 - 3}", "math"], ["\\frac{7x + 13}{x \\cdot x + 2x - 3}", "math"], ["\\frac{7x + 13}{x(x + 2) - 3}", "math"]]);
});
test("over a number alone it may be written as one fraction or as a polynomial", () => {
  const half = { words: "(x^2 - 1)/(2x + 2)", given: { one: 1, two: 2 }, check: 'let x = P("x")\n(x ^ 2 - given.one).div(x * given.two + given.two)' };
  states(half, [["\\frac{x - 1}{2}", "math"], ["(x - 1)/2", "math"], ["\\frac{1}{2}x - \\frac{1}{2}", "math"]], [["\\frac{2x - 2}{4}", "math"], ["\\frac{x + 1}{2}", "math"]]);
});
test("a stated one in LaTeX asks to be typeset", () => {
  assert.match(run({ ...SIMPLIFY, answer: "\\frac{x + 4}{x + 3}" }), /is math, with a letter, a root or π in it\. Add show_as = "math", so the key typesets it/);
});
test("a wrong one is answered with the lowest terms the check gives", () => {
  assert.match(run({ ...SIMPLIFY, answer: "\\frac{2x + 8}{2x + 6}", show_as: "math" }), /The pack states \\frac\{2x \+ 8\}\{2x \+ 6\} but check gives \\frac\{x \+ 4\}\{x \+ 3\}/);
});
test("it has a value, a top and a bottom, and a derivative", () => {
  assert.equal(worked("P(1, 0, -16).div(P(1, -1, -12)).at(2)"), "6/5");
  assert.equal(worked('let x = P("x")\nlet y = P("y")\n(x + y).div(x - y).at(record("x", 5, "y", 3))'), "4");
  assert.match(value("P(1, 0, -16).div(P(1, -1, -12)).at(-3)").error, /division by zero/);
  assert.match(value('let x = P("x")\nlet y = P("y")\n(x + y).div(x - y).at(2)').error, /Name each variable when giving its value/);
  assert.equal(worked("P(1, 0, -16).div(P(1, -1, -12)).top()"), "x + 4");
  assert.equal(worked("P(1, 0, -25).div(P(1, 5)).top()"), "x - 5");
  assert.equal(worked("P(1, 0, -25).div(P(1, 5)).bottom()"), "1");
  // An equation of fractions: where the top of one side less the other is zero, but for where a bottom is.
  assert.equal(worked('let x = P("x")\n(3 / (x - 2) - 5 / (x + 4)).top().roots()'), "11");
  // Where the bottom it started with is zero, the expression has no value, whatever cancelled.
  const zeros = value("SetOf(P(1, -1, -12).roots())");
  assert.equal(zeros.value.kind, "set");
  assert.equal(zeros.formatted, "-3, 4");
  assert.equal(workedTex("P(2, 1).div(P(1, 0, 3)).derivative()"), "\\frac{-2x^2 - 2x + 6}{x^4 + 6x^2 + 9}");
  assert.equal(run({ words: "(2x + 1)/(x^2 + 3)", given: { a: 2, b: 1, c: 3 }, check: 'let x = P("x")\n(x * given.a + given.b).div(x ^ 2 + given.c).derivative()', answer: "\\frac{-2x^2 - 2x + 6}{(x^2 + 3)^2}", show_as: "math" }), "ok");
  assert.equal(workedTex('let x = P("x")\nx.div(x + 1).pow(-2)'), "\\frac{x^2 + 2x + 1}{x^2}");
  assert.match(value('let x = P("x")\nlet y = P("y")\nx.div(y).derivative()').error, /Use a function of one letter or name the variable/);
  assert.match(value('let x = P("x")\nx.div(x - x)').error, /Division by zero/);
  // A root or π is a number like any other beside a letter.
  assert.equal(workedTex('let x = P("x")\nx.div(x + 1) + sqrt(2)'), "\\frac{x + \\sqrt{2}x + \\sqrt{2}}{x + 1}");
});
test("an equation is solved for a letter that is under a fraction or has letters beside it", () => {
  // The inverse of f(x) = (3x − 2)/(x + 4): swap the letters and solve for y.
  const inverse = { words: "f(x) = (3x - 2)/(x + 4)", given: { a: 3, b: 2, c: 4 }, check: 'let x = P("x")\nlet y = P("y")\nEquation(x, (y * given.a - given.b).div(y + given.c)).solvedFor("y", "f^{-1}(x)")' };
  states(inverse, [["f^{-1}(x) = \\frac{-4x - 2}{x - 3}", "math"], ["f^{-1}(x) = -\\frac{4x + 2}{x - 3}", "math"], ["f^{-1}(x) = \\frac{4x + 2}{3 - x}", "math"]], [["f^{-1}(x) = \\frac{4x + 2}{x - 3}", "math"], ["y = \\frac{-4x - 2}{x - 3}", "math"]]);
  assert.equal(workedTex('let x = P("x")\nlet y = P("y")\nEquation(x, (y * 3 - 2).div(y + 4)).solvedFor("y")'), "y = \\frac{-4x - 2}{x - 3}");
  // 1/p + 1/q = 1/f, for q.
  assert.equal(workedTex('let p = P("p")\nlet q = P("q")\nlet f = P("f")\nEquation(1 / p + 1 / q, 1 / f).solvedFor("q")'), "q = \\frac{-fp}{f - p}");
  states({ words: "1/p + 1/q = 1/f", given: { one: 1 }, check: 'let p = P("p")\nlet q = P("q")\nlet f = P("f")\nEquation(given.one / p + given.one / q, given.one / f).solvedFor("q")' },
    [["q = \\frac{fp}{p - f}", "math"], ["q = \\frac{pf}{p - f}", "math"]], [["q = \\frac{fp}{p + f}", "math"]]);
  assert.equal(workedTex('let A = P("A")\nlet p = P("p")\nlet r = P("r")\nlet t = P("t")\nEquation(A, p + p * r * t).solvedFor("t")'), "t = \\frac{A - p}{pr}");
  assert.equal(worked('Equation(P("x") * 4 - P("y"), 4).solvedFor("y")'), "y = 4x - 4");
  // A letter to one power only is solved by its root, taken above zero as a length is. Two powers are refused.
  assert.equal(worked('Equation(P("x") ^ 2, 4).solvedFor("x")'), "x = 2");
  assert.match(value('Equation(P("x") ^ 2 + P("x"), 4).solvedFor("x")').error, /Isolate a single power in a formula/);
});

/* ---------- numbers with several roots, roots of any kind, and π anywhere ---------- */

// Every way of stating a number with roots or π in it that is right, and every way that is wrong.
const exact = (words, given, check, right, wrong = []) => states({ words, given, check, show_as: "math" }, right, wrong);

test("two different roots, and π beside a root or itself, stay exact", () => {
  assert.equal(workedTex("sqrt(41) + sqrt(26) + 5"), "5 + \\sqrt{26} + \\sqrt{41}");
  assert.equal(workedTex("PI * sqrt(3)"), "\\pi \\sqrt{3}");
  assert.equal(workedTex("PI * PI"), "\\pi^{2}");
  assert.equal(workedTex("PI ^ 2 / 2"), "\\frac{\\pi^{2}}{2}");
  assert.equal(workedTex("PI * 8 / 3 - sqrt(3) * 4"), "\\frac{8\\pi}{3} - 4\\sqrt{3}");
  assert.equal(workedTex("PI * 3 * sqrt(34)"), "3\\pi \\sqrt{34}");
  // Like roots still combine, and what a simpler kind of number holds is that kind again.
  assert.equal(workedTex("sqrt(2) + sqrt(3) - sqrt(3)"), "\\sqrt{2}");
  assert.equal(worked("(sqrt(2) + sqrt(3)) * (sqrt(3) - sqrt(2))"), "1");
  assert.equal(workedTex("(sqrt(2) + sqrt(3)) ^ 2"), "5 + 2\\sqrt{6}");
  assert.equal(workedTex("sqrt(6) * sqrt(10)"), "2\\sqrt{15}");
});
test("numbers with different roots or π in them are told apart exactly", () => {
  assert.equal(worked("if sqrt(10) > PI { 1 } else { 0 }"), "1");
  assert.equal(worked("if sqrt(2) + sqrt(3) < PI { 1 } else { 0 }"), "0");
  assert.equal(worked("if sqrt(2) + sqrt(3) == sqrt(5 + sqrt(24)) { 1 } else { 0 }"), "1");
  assert.equal(worked("if sqrt(2) + sqrt(3) == sqrt(10) { 1 } else { 0 }"), "0");
  // √2 + √3 is 3.14626 and π is 3.14159: near, and still told apart.
  assert.equal(worked("sqrt(2) + sqrt(3) > PI"), "true");
  assert.equal(worked("rounded(sqrt(41) + sqrt(26), 0.001)"), "5751/500");
  assert.equal(worked("rounded(PI ^ 2, 0.0001)"), "12337/1250");
  assert.equal(worked('rounded(sqrt(2) + sqrt(3), 1, "down")'), "3");
});
test("a cube root, or any root, comes out simplified and stays exact", () => {
  assert.equal(workedTex("root(20, 3)"), "\\sqrt[3]{20}");
  assert.equal(workedTex("root(54, 3)"), "3\\sqrt[3]{2}");
  assert.equal(workedTex("root(16, 3) + root(54, 3)"), "5\\sqrt[3]{2}");
  assert.equal(worked("root(2, 3) * root(4, 3)"), "2");
  assert.equal(workedTex("root(-54, 3)"), "-3\\sqrt[3]{2}");
  assert.equal(worked("root(27, 3)"), "3");
  assert.equal(worked("root(0, 3)"), "0");
  assert.equal(workedTex("root(1 / 2, 3)"), "\\frac{\\sqrt[3]{4}}{2}");
  assert.equal(workedTex("5 ^ (3 / 4)"), "\\sqrt[4]{125}");
  assert.equal(workedTex("root(4, 4)"), "\\sqrt{2}");
  assert.equal(workedTex("sqrt(2) * root(2, 3)"), "\\sqrt[6]{32}");
  assert.equal(workedTex("sqrt(sqrt(2))"), "\\sqrt[4]{2}");
  assert.equal(workedTex("sqrt(2) ^ 3"), "2\\sqrt{2}");
  assert.equal(worked("root(5, 3) ^ -3"), "1/5");
  assert.match(value("root(-16, 4)").error, /even root of a negative number is not real/);
  assert.match(value("root(20, 65)").error, /root takes n from 1 to 64/);
});
test("a root inside a root comes out where it can and is kept where it cannot", () => {
  assert.equal(workedTex("sqrt(3 + sqrt(2) * 2)"), "1 + \\sqrt{2}");
  assert.equal(workedTex("sqrt((3 - sqrt(5)) / 2)"), "\\frac{\\sqrt{5}}{2} - \\frac{1}{2}");
  // The cosine of 15 degrees, from the half-angle formula.
  assert.equal(workedTex("sqrt(2 + sqrt(3)) / 2"), "\\frac{\\sqrt{2}}{4} + \\frac{\\sqrt{6}}{4}");
  assert.equal(workedTex("sqrt(10 + sqrt(24) + sqrt(40) + sqrt(60))"), "\\sqrt{2} + \\sqrt{3} + \\sqrt{5}");
  assert.equal(workedTex("root(17 + sqrt(2) * 12, 4)"), "1 + \\sqrt{2}");
  assert.equal(workedTex("sqrt(4 + sqrt(2) * 2)"), "\\sqrt{4 + 2\\sqrt{2}}");
  assert.equal(workedTex("sqrt(12 + sqrt(2) * 6)"), "\\sqrt{12 + 6\\sqrt{2}}");
  assert.equal(workedTex("sqrt(8 + sqrt(2) * 4)"), "2\\sqrt{2 + \\sqrt{2}}");
  // One that is kept is still a number like any other: its square is what was under it.
  assert.equal(workedTex("let r = sqrt(4 + sqrt(2) * 2)\nr * r"), "4 + 2\\sqrt{2}");
  assert.equal(worked("let r = sqrt(4 + sqrt(2) * 2)\n1 / r * r"), "1");
  assert.equal(workedTex("root(1 + root(2, 3), 3) ^ 3"), "1 + \\sqrt[3]{2}");
  assert.match(value("sqrt(1 - sqrt(2))").error, /is not a real number\. Complex\.root\(z\) is the complex one/);
});
test("a number is divided by π, by roots and by sums of them", () => {
  assert.equal(workedTex("10 / (PI * 2)"), "\\frac{5}{\\pi}");
  assert.equal(workedTex("1 / (PI + 1)"), "\\frac{1}{\\pi + 1}");
  assert.equal(workedTex("(PI + 2) / PI"), "\\frac{\\pi + 2}{\\pi}");
  assert.equal(workedTex("1 / (PI + 1) + 1 / (PI - 1)"), "\\frac{2\\pi}{\\pi^{2} - 1}");
  assert.equal(workedTex("sqrt(50 / PI)"), "\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}");
  assert.equal(workedTex("1 / (sqrt(2) + sqrt(3))"), "\\sqrt{3} - \\sqrt{2}");
  assert.equal(workedTex("1 / (1 + root(2, 3))"), "\\frac{1}{3} - \\frac{\\sqrt[3]{2}}{3} + \\frac{\\sqrt[3]{4}}{3}");
  assert.equal(workedTex("6 / (sqrt(2) + sqrt(3) + sqrt(5))"), "\\frac{3\\sqrt{2}}{2} + \\sqrt{3} - \\frac{\\sqrt{30}}{2}");
  assert.match(value("1 / (sqrt(2) - sqrt(2))").error, /division by zero/);
  // π² − 1 over π + 1 is π − 1, however it is stated.
  exact("π and 1", { one: 1, two: 2 }, "(PI ^ given.two - given.one) / (PI + given.one)", ["\\pi - 1", "-1 + \\pi"], ["\\pi + 1"]);
});
test("a number with roots or π in it is stated in any order, and has to be written out", () => {
  exact("(1,1), (6,1), (2,6)", { a: 5, b: 41, c: 26 }, "sqrt(given.b) + sqrt(given.c) + given.a",
    ["5 + \\sqrt{41} + \\sqrt{26}", "\\sqrt{26} + \\sqrt{41} + 5", "5 + √41 + √26"], ["5 + \\sqrt{41} + \\sqrt{27}", "5 + \\sqrt{67}", "2 + 3 + \\sqrt{41} + \\sqrt{26}", "16.5"]);
  exact("radius 3", { r: 3 }, "PI * sqrt(given.r)", ["\\pi\\sqrt{3}", "\\sqrt{3}\\pi", "π√3"], ["\\pi\\sqrt{2}", "1\\pi\\sqrt{3}"]);
  exact("half of the square", { two: 2 }, "PI ^ given.two / given.two",
    ["\\frac{\\pi^2}{2}", "\\frac{1}{2}\\pi^2", "\\pi^2/2", "0.5\\pi^2"], ["\\frac{2\\pi^2}{4}", "\\frac{\\pi \\cdot \\pi}{2}", "\\pi^2"]);
  exact("8/3 and 4 and 3", { a: "8/3", b: 4, c: 3 }, "PI * given.a - sqrt(given.c) * given.b",
    ["\\frac{8\\pi}{3} - 4\\sqrt{3}", "\\frac{8\\pi - 12\\sqrt{3}}{3}", "\\frac{8}{3}\\pi - 4\\sqrt{3}", "-4\\sqrt{3} + \\frac{8\\pi}{3}"],
    ["\\frac{8\\pi}{3} - \\sqrt{48}", "\\frac{16\\pi - 24\\sqrt{3}}{6}", "\\frac{8\\pi}{3} + 4\\sqrt{3}"]);
  exact("2 and 2", { a: 2, b: 2 }, "sqrt(given.a) * given.b + given.b",
    ["2 + 2\\sqrt{2}", "2\\sqrt{2} + 2", "2(\\sqrt{2} + 1)"], ["2(\\sqrt{2} + 2)", "\\sqrt{8} + 2"]);
});
test("a root is stated with nothing left to take out, and a power with a fraction stands for one", () => {
  exact("cube roots of 16 and 54", { a: 16, b: 54 }, "root(given.a, 3) + root(given.b, 3)",
    ["5\\sqrt[3]{2}", "5∛2"], ["\\sqrt[3]{16} + \\sqrt[3]{54}", "\\sqrt[3]{250}", "5\\sqrt{2}", "2\\sqrt[3]{2} + 3\\sqrt[3]{2}"]);
  exact("5 to the 3/4", { base: 5, power: "3/4" }, "given.base ^ given.power",
    ["\\sqrt[4]{125}", "5^{3/4}", "5^{\\frac{3}{4}}"], ["\\sqrt[4]{25}", "\\sqrt[8]{15625}", "5^{0.75}"]);
  exact("root 2 cubed", { n: 2, three: 3 }, "sqrt(given.n) ^ given.three", ["2\\sqrt{2}", "2^{3/2}", "8^{1/2}"], ["\\sqrt{8}", "4^{1/2}"]);
  exact("3 and 2 and 2", { a: 3, b: 2 }, "sqrt(given.a + sqrt(given.b) * given.b)", ["1 + \\sqrt{2}", "\\sqrt{2} + 1"], ["\\sqrt{3 + 2\\sqrt{2}}", "1 + \\sqrt{3}"]);
  exact("2 and 3", { a: 2, b: 3 }, "sqrt(given.a + sqrt(given.b)) / given.a",
    ["\\frac{\\sqrt{6} + \\sqrt{2}}{4}", "\\frac{\\sqrt{2} + \\sqrt{6}}{4}", "\\frac{\\sqrt{6}}{4} + \\frac{\\sqrt{2}}{4}"],
    ["\\frac{\\sqrt{2 + \\sqrt{3}}}{2}", "\\frac{2\\sqrt{6} + 2\\sqrt{2}}{8}", "\\frac{\\sqrt{6} - \\sqrt{2}}{4}"]);
  exact("4 and 2", { a: 4, b: 2 }, "sqrt(given.a + sqrt(given.b) * given.b)",
    ["\\sqrt{4 + 2\\sqrt{2}}", "\\sqrt{2\\sqrt{2} + 4}", "\\sqrt{2}\\sqrt{2 + \\sqrt{2}}"], ["\\sqrt{4 + \\sqrt{8}}", "\\sqrt{4 + 2\\sqrt{3}}", "2 + \\sqrt{2}"]);
});
test("π under a fraction is stated in lowest terms, with no root of a number below", () => {
  exact("circumference 10", { c: 10, two: 2 }, "given.c / (PI * given.two)",
    ["\\frac{5}{\\pi}", "5/\\pi", "5/π"], ["\\frac{10}{2\\pi}", "\\frac{5}{3.14}", "5\\pi", "\\frac{5\\pi}{\\pi^2}"]);
  exact("1 and 1", { one: 1 }, "given.one / (PI + given.one)", ["\\frac{1}{\\pi + 1}", "\\frac{1}{1 + \\pi}"], ["\\frac{1}{\\pi} + 1", "\\frac{2}{2\\pi + 2}"]);
  exact("2 more", { two: 2 }, "(PI + given.two) / PI", ["\\frac{\\pi + 2}{\\pi}", "1 + \\frac{2}{\\pi}"], ["\\frac{2\\pi + 4}{2\\pi}", "\\frac{\\pi^2 + 2\\pi}{\\pi^2}"]);
  exact("area 50", { area: 50 }, "sqrt(given.area / PI)",
    ["\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}", "5\\sqrt{\\frac{2}{\\pi}}", "\\frac{5\\sqrt{2\\pi}}{\\pi}"], ["\\sqrt{\\frac{50}{\\pi}}", "\\frac{\\sqrt{50}}{\\sqrt{\\pi}}"]);
  exact("1 over root 2 plus root 3", { a: 2, b: 3 }, "1 / (sqrt(given.a) + sqrt(given.b))",
    ["\\sqrt{3} - \\sqrt{2}", "\\sqrt{3} - \\sqrt{2}"], ["\\frac{1}{\\sqrt{2} + \\sqrt{3}}", "\\sqrt{2} - \\sqrt{3}"]);
});
test("a number with one root or π in it is stated in any order and with its fraction in front or over all", () => {
  exact("side 8, so 64 and 16", { side: 8, half: 4 }, "PI * (given.half * given.half) + given.side * given.side",
    ["64 + 16\\pi", "16\\pi + 64", "16(\\pi + 4)"], ["16\\pi + 65", "8\\pi + 8\\pi + 64"]);
  exact("25/4", { r: "25/4" }, "PI * given.r", ["\\frac{25\\pi}{4}", "\\frac{25}{4}\\pi", "6.25\\pi", "25π/4"], ["\\frac{50\\pi}{8}", "\\frac{25}{4}"]);
  exact("5, 1 and 2", { a: 5, b: 1, c: 2 }, "(sqrt(given.a) - given.b) / given.c",
    ["\\frac{-1 + \\sqrt{5}}{2}", "\\frac{\\sqrt{5} - 1}{2}", "\\frac{\\sqrt{5}}{2} - \\frac{1}{2}"], ["\\frac{\\sqrt{20} - 2}{4}", "\\frac{1 - \\sqrt{5}}{2}"]);
  exact("root 12", { n: 12 }, "sqrt(given.n)", ["2\\sqrt{3}", "2√3"], ["\\sqrt{12}", "\\sqrt{4}\\sqrt{3}", "2\\sqrt{3} + 0", "2\\sqrt{3} \\cdot 1"]);
  exact("6 over root 3", { a: 6, b: 3 }, "given.a / sqrt(given.b)", ["2\\sqrt{3}"], ["\\frac{6}{\\sqrt{3}}"]);
  exact("root 2 over 2", { n: 2 }, "sqrt(given.n) / given.n", ["\\frac{\\sqrt{2}}{2}", "\\frac{1}{2}\\sqrt{2}", "√2/2"], ["\\frac{1}{\\sqrt{2}}", "0.707"]);
});
test("a mismatch names the written-out number the check gives", () => {
  const cube = { words: "cube roots of 16 and 54", given: { a: 16, b: 54 }, check: "root(given.a, 3) + root(given.b, 3)", show_as: "math" };
  assert.match(run({ ...cube, answer: "\\sqrt[3]{16} + \\sqrt[3]{54}" }), /The pack states \\sqrt\[3\]\{16\} \+ \\sqrt\[3\]\{54\} but check gives 5\\sqrt\[3\]\{2\}\./);
  assert.match(run({ ...cube, answer: "5\\sqrt[3]{2}", show_as: undefined }), /is math, with a letter, a root or π in it\. Add show_as = "math"/);
  // "The cube root" states the 3, in either language the kit ships.
  assert.equal(run({ ...cube, answer: "5\\sqrt[3]{2}" }), "ok");
  const spanish = { checker: "dsl", langs: ["es"], problem: [{ id: "p", level: "practice", show_as: "math", text: { es: "La raíz cúbica de 54." }, given: { n: 54 }, answer: "3\\sqrt[3]{2}", check: "root(given.n, 3)" }] };
  assert.equal(reportToKitResults(wasm.checkPackJson(JSON.stringify(spanish)), spanish)[0].doubts.length, 0);
  assert.equal(run({ words: "The root of 54 that gives it back", given: { n: 54 }, check: "root(given.n, 3)", answer: "3\\sqrt[3]{2}", show_as: "math" }), "look");
});
test("roots and π go where a number goes: in a sum, in a point, in a list", () => {
  assert.equal(workedTex("sum([sqrt(2) * 2, sqrt(2) * 3, sqrt(3)])"), "5\\sqrt{2} + \\sqrt{3}");
  assert.equal(workedTex("sum([PI, PI ^ 2])"), "\\pi^{2} + \\pi");
  assert.equal(worked("sum([1, 2, 3])"), "6");
  states({ words: "legs 1 and 1, and 1 and 2", given: { a: 1, b: 2 }, check: "Point(sqrt(given.b) + sqrt(given.a + given.b), PI ^ given.b)", show_as: "math" },
    ["(\\sqrt{2} + \\sqrt{3}, \\pi^2)", "\\left(\\sqrt{3} + \\sqrt{2}, \\pi^2\\right)"], ["(\\sqrt{5}, \\pi^2)"]);
  states({ words: "2 and 3", given: { a: 2, b: 3 }, check: "[root(given.a, 3), sqrt(given.a) + sqrt(given.b)]", show_as: "math" },
    ["\\sqrt[3]{2}, \\sqrt{2} + \\sqrt{3}", "\\sqrt[3]{2}, \\sqrt{3} + \\sqrt{2}"], ["\\sqrt[3]{2}, \\sqrt{5}", "\\sqrt{3} + \\sqrt{2}, \\sqrt[3]{2}"]);
});
test("π squared over 2 typed with plain marks is read with the slash dividing the whole power", () => {
  exact("2", { n: 2 }, "PI ^ given.n / given.n", ["π^2/2", "\\pi^{2}/2"], ["π^(2/2)"]);
});

/* ---------- complex numbers ---------- */

test("complex numbers add, multiply, divide and take powers exactly", () => {
  assert.equal(worked("Complex(3, 2) + Complex(1, -5)"), "4 - 3i");
  assert.equal(worked("Complex(3, 2) * Complex(1, -1)"), "5 - i");
  assert.equal(workedTex("Complex(3, 2) / Complex(1, -1)"), "\\frac{1}{2} + \\frac{5}{2}i");
  assert.equal(workedTex("(I * 2 + 3) / (1 - I)"), "\\frac{1}{2} + \\frac{5}{2}i");
  assert.equal(worked("1 / I"), "-i");
  assert.equal(worked("I ^ 23"), "-i");
  assert.equal(worked("I ^ -3"), "i");
  assert.equal(worked("Complex(2, -3) ^ 3"), "-46 - 9i");
  assert.equal(worked("Complex(2, 3).conj()"), "2 - 3i");
  assert.equal(workedTex("sum([I, 1, 1 / 2])"), "\\frac{3}{2} + i");
  // The parts can have roots and π in them.
  assert.equal(workedTex("Complex(1 / 2, 2) * sqrt(3)"), "\\frac{\\sqrt{3}}{2} + 2i \\sqrt{3}");
  assert.equal(workedTex("Complex(PI, 2) * I"), "-2 + \\pi i");
  assert.equal(workedTex("Complex(1, sqrt(2) + 1)"), "1 + i + i \\sqrt{2}");
  // i stands before the roots, whatever is under them, and apart from π.
  assert.equal(workedTex("Complex(0, PI * sqrt(3))"), "\\pi i \\sqrt{3}");
  assert.equal(workedTex("Complex(1, sqrt(2 + sqrt(2)))"), "1 + i \\sqrt{2 + \\sqrt{2}}");
  assert.equal(workedTex("Complex(1, sqrt(2 + sqrt(2)) / 2)"), "1 + \\frac{i \\sqrt{2 + \\sqrt{2}}}{2}");
  assert.equal(workedTex("Complex(0, sqrt(2) * root(5, 3))"), "i \\sqrt{2} \\sqrt[3]{5}");
});
test("a result with no imaginary part left is a real number again", () => {
  assert.equal(worked("I * I"), "-1");
  assert.equal(worked("Complex(1, 1) ^ 8"), "16");
  assert.equal(worked("Complex(3, 4) * Complex(3, 4).conj()"), "25");
  assert.equal(worked("Complex(2, 0) + 1 / 2"), "5/2");
  assert.equal(worked("P(1, 0, 4).at(Complex(0, 2))"), "0");
  assert.equal(worked("P(1, -2, 5).at(Complex(1, -2))"), "0");
  // The trap of this topic: the root of −9 times the root of −4 is not the root of 36.
  assert.equal(worked("Complex.root(-9) * Complex.root(-4)"), "-6");
});
test("its parts, its size, its angle and its square root", () => {
  assert.equal(worked("Complex(3, -4).abs()"), "5");
  assert.equal(workedTex("Complex(1, 1).abs()"), "\\sqrt{2}");
  assert.equal(worked("Complex(3, -4).re() + Complex(3, -4).im()"), "-1");
  assert.equal(workedTex("let z = Complex(2, -3)\nlet w = Complex(-1, 5)\nabs(z - w)"), "\\sqrt{73}");
  assert.equal(workedTex("let z = Complex(2, -3)\nlet w = Complex(-1, 5)\n(z + w) / 2"), "\\frac{1}{2} + i");
  assert.equal(workedTex("Complex(-1, 1).arg()"), "\\frac{3\\pi}{4}");
  assert.equal(workedTex("Complex(1, -sqrt(3)).arg()"), "-\\frac{\\pi}{3}");
  assert.equal(workedTex("F(-5).arg()"), "\\pi");
  assert.equal(workedTex("Complex.polar(2, PI / 3)"), "1 + i \\sqrt{3}");
  assert.equal(worked("Complex.polar(2, PI / 3) * Complex.polar(3, PI / 6)"), "6i");
  assert.equal(worked("Complex.polar(1, PI * 2 / 3) ^ 3"), "1");
  assert.equal(workedTex("Complex.root(-12)"), "2i \\sqrt{3}");
  assert.equal(worked("Complex.root(16)"), "4");
  assert.equal(worked("Complex.root(Complex(3, 4))"), "2 + i");
  assert.equal(worked("Complex.root(Complex(3, -4))"), "2 - i");
  assert.equal(workedTex("Complex.root(I)"), "\\frac{\\sqrt{2}}{2} + \\frac{i \\sqrt{2}}{2}");
  assert.equal(worked("let z = Complex.root(Complex(5, 12))\nz * z"), "5 + 12i");
});
test("every root of a polynomial, the complex ones with the real ones", () => {
  assert.equal(worked("P(1, -2, 5).complexRoots()"), "1 - 2i, 1 + 2i");
  assert.equal(workedTex("P(1, 0, 12).complexRoots()"), "-2i \\sqrt{3}, 2i \\sqrt{3}");
  assert.equal(workedTex("P(1, 1, 1).complexRoots()"), "-\\frac{1}{2} - \\frac{i \\sqrt{3}}{2}, -\\frac{1}{2} + \\frac{i \\sqrt{3}}{2}");
  assert.equal(workedTex("P(1, 0, 0, -1).complexRoots()"), "1, -\\frac{1}{2} - \\frac{i \\sqrt{3}}{2}, -\\frac{1}{2} + \\frac{i \\sqrt{3}}{2}");
  assert.equal(worked("P(1, 0, 0, 0, -16).complexRoots()"), "-2, 2, -2i, 2i");
  assert.equal(worked("P(1, -5, 6).complexRoots()"), "2, 3");
  // roots() is the real ones, as before, and with none it says so.
  assert.equal(worked("P(1, 0, 0, -1).roots()"), "1");
  assert.equal(worked("P(1, -2, 5).roots()"), "∅");
  // Each one found is a root: put back, it gives nothing.
  assert.equal(worked('let p = P(2, -2, 5)\nif len(filter(p.complexRoots(), "z", p.at(z) == 0)) == len(p.complexRoots()) { 1 } else { 0 }'), "1");
});
test("a stated complex number matches written out, in any of the usual ways", () => {
  exact("Divide 3 + 2i by 1 - i.", { a: 3, b: 2, c: 1, d: -1 }, "Complex(given.a, given.b) / Complex(given.c, given.d)",
    ["\\frac{1}{2} + \\frac{5}{2}i", "\\frac{1 + 5i}{2}", "0.5 + 2.5i", "1/2 + 5/2 i", "\\frac{5}{2}i + \\frac{1}{2}", "\\frac{1}{2} + \\frac{5i}{2}"],
    ["\\frac{3 + 2i}{1 - i}", "\\frac{2 + 10i}{4}", "\\frac{1}{2} - \\frac{5}{2}i", "\\frac{5}{2} + \\frac{1}{2}i", "\\frac{1}{2}", "\\frac{1}{2} + \\frac{5}{2}i + 0"]);
  exact("Multiply 3 + 2i by 1 - i.", { a: 3, b: 2, c: 1, d: -1 }, "Complex(given.a, given.b) * Complex(given.c, given.d)",
    ["5 - i", "-i + 5"], ["5 + i", "5 - i^3", "5", "3 + 2 - i", "5 - \\frac{1}{i}", "5 - \\sqrt{-1}"]);
  exact("i to the power 23", { power: 23 }, "I ^ given.power", ["-i", "- i"], ["i", "i^{23}", "i^3", "-1"]);
  exact("The square root of -12", { n: -12 }, "Complex.root(given.n)",
    ["2i\\sqrt{3}", "2\\sqrt{3}i", "2√3 i", "2i√3"], ["i\\sqrt{12}", "\\sqrt{-12}", "2\\sqrt{3}", "-2i\\sqrt{3}", "2i + \\sqrt{3}"]);
  exact("z = π + 2i, times i", { a: 2 }, "Complex(PI, given.a) * I", ["-2 + \\pi i", "-2 + i\\pi", "\\pi i - 2"], ["-2 + \\pi", "2 + \\pi i"]);
  // One that came out real is stated as the real number it is.
  exact("(1 + i) to the power 8", { a: 1, n: 8 }, "Complex(given.a, given.a) ^ given.n", [["16", undefined], "16"], ["16i", "16 + 0i"]);
});
test("two answers stated as one with ± are the two", () => {
  exact("Solve x^2 - 2x + 5 = 0.", { a: 1, b: -2, c: 5 }, "P(given.a, given.b, given.c).complexRoots()",
    ["1 \\pm 2i", "1 ± 2i", "1 + 2i, 1 - 2i", "1 - 2i, 1 + 2i"], ["1 + 2i", "1 \\pm 3i", "\\frac{2 \\pm 4i}{2}", "-1 \\pm 2i", "1 \\pm 2", "1 \\pm 2i, 1 + 2i"]);
  exact("Solve x^2 + x + 1 = 0.", { a: 1 }, "P(given.a, given.a, given.a).complexRoots()",
    ["\\frac{-1 \\pm i\\sqrt{3}}{2}", "-\\frac{1}{2} \\pm \\frac{\\sqrt{3}}{2}i", "\\frac{-1 \\pm \\sqrt{3}i}{2}", "\\frac{-1 + i\\sqrt{3}}{2}, \\frac{-1 - i\\sqrt{3}}{2}", "(-1 ± i√3)/2"],
    ["\\frac{-1 \\pm \\sqrt{-3}}{2}", "\\frac{-1 \\pm \\sqrt{3}}{2}", "\\frac{1 \\pm i\\sqrt{3}}{2}"]);
  exact("Solve x^3 = 1.", { a: 1 }, "P(given.a, 0, 0, -given.a).complexRoots()", ["1, \\frac{-1 \\pm i\\sqrt{3}}{2}"], ["\\frac{-1 \\pm i\\sqrt{3}}{2}", "\\pm 1, \\frac{-1 \\pm i\\sqrt{3}}{2}"]);
  // Real answers too, and in a set.
  states({ words: "Solve x^2 = 49.", given: { n: 49 }, check: "P(1, 0, -given.n).roots()" }, ["±7", ["\\pm 7", "math"], "7, -7", "-7, 7"], ["7", "±49", "7, 7"]);
  exact("Solve x^2 + x - 1 = 0.", { a: 1 }, "P(given.a, given.a, -given.a).roots()", ["\\frac{-1 \\pm \\sqrt{5}}{2}", "-\\frac{1}{2} \\pm \\frac{\\sqrt{5}}{2}"], ["\\frac{1 \\pm \\sqrt{5}}{2}"]);
  exact("Solve x^2 - 2x + 5 = 0.", { a: 1, b: -2, c: 5 }, "SetOf(P(given.a, given.b, given.c).complexRoots())", ["\\{1 \\pm 2i\\}", "\\{1 - 2i, 1 + 2i\\}"], ["\\{1 + 2i\\}"]);
  // Answers in a set order are not two at once.
  states({ words: "-3 then 3", given: { a: -3, b: 3 }, check: "Ordered([given.a, given.b])" }, ["-3, 3"], ["±3", "3, -3"]);
  // Where the answers are already as many as the check gives, a ± in one is left as written.
  states({ words: "3 and 1, then 8 and 2", given: { a: 3, b: 1, c: 8, d: 2 }, check: '[join([given.a, given.b], " ± "), join([given.c, given.d], " ± ")]' }, ["3 ± 1, 8 ± 2"], ["3 ± 1"]);
});
test("a complex number is not in an order and is not a decimal, and each refusal says what to do", () => {
  assert.match(value("sqrt(-4)").error, /The square root of -4 is not a real number\. Complex\.root\(-4\) is the complex one\./);
  assert.match(value("Complex(1, 2) < 3").error, /1 \+ 2i is a complex number, and complex numbers have no order: none is larger or smaller than another\. Compare a part or the size: Complex\(1, 2\)\.re\(\) < 3, or Complex\(1, 2\)\.abs\(\) < 3\./);
  assert.match(value("3 > I").error, /i is a complex number, and complex numbers have no order/);
  assert.equal(worked("if 3 == I { 1 } else { 0 }"), "0");
  assert.equal(worked("if Complex(1, 2) == Complex(1, 2) { 1 } else { 0 }"), "1");
  assert.match(value("rounded(Complex(1, 2), 0.1)").error, /1 \+ 2i is a complex number, and rounded takes a real one\. Take a part of it, z\.re\(\), z\.im\(\) or z\.abs\(\)/);
  assert.equal(worked("rounded(Complex(1, 2).abs(), 0.01)"), "56/25");
  assert.match(value("Complex(1, I)").error, /complex parts must be real/);
  assert.equal(worked("I ^ 2026"), "-1");
  assert.equal(workedTex("(Complex(1, 1) / sqrt(2)) ^ 1001"), "\\frac{\\sqrt{2}}{2} + \\frac{i \\sqrt{2}}{2}");
  assert.equal(worked("Complex(3, 2) ^ 200 / Complex(3, 2) ^ 198"), "5 + 12i");
  assert.match(value('Complex(1, 2) + P("x")').error, /cannot add complex and polynomial/);
  assert.match(value("Complex(3, 4).arg()").error, /The angle of 3 \+ 4i has no exact value here, so arg\(\) gives it only as a decimal\. Round it: rounded\(Complex\(3, 4\)\.arg\(\), 0\.01\) is 0\.93/);
  assert.match(run({ words: "Solve x^2 - 2x + 5 = 0.", given: { a: 1, b: -2, c: 5 }, check: "P(given.a, given.b, given.c).complexRoots()", answer: "1 \\pm 2i" }), /Add show_as = "math"/);
  assert.match(run({ words: "i to the power 23", given: { n: 23 }, check: "I ^ given.n", answer: "i", show_as: "math" }), /The pack states i but check gives -i\./);
});

/* ---------- numbers left as they are written ---------- */

test("a sum or a product left unworked matches by how it is put together", () => {
  const spread = { words: "2 8 7", given: { a: 2, b: 8, c: 7 }, check: "Product(given.a, Sum(given.b, given.c))" };
  states(spread, [["2 \\times (8 + 7)", "math"], "(7 + 8) × 2", "2(8 + 7)", "2 * (8 + 7)"], ["30", "2 × 8 + 7", "2 × 8 + 2 × 7"]);
  // With a letter in it the answer is math, and the key typesets it.
  states({ words: "n 4", given: { k: 4 }, check: 'Quotient("n", given.k)', show_as: "math" }, ["n ÷ 4", "n/4", "\\frac{n}{4}"], ["4 ÷ n"]);
  states({ words: "2 5", given: { a: 2, b: 5 }, check: 'Sum(Product(given.a, "n"), given.b)', show_as: "math" }, ["2n + 5", "5 + 2n", "5 + n × 2"], ["2n - 5", "2 + 5n"]);
  assert.equal(worked("Product(2, Sum(8, 7)).value()"), "30");
});
test("a power, the prime factors of a number and its expanded form", () => {
  states({ words: "10 × 10 × 10", given: { base: 10, times: 3 }, check: "Power(given.base, given.times)" }, [["10^3", "math"], ["10^{3}", "math"]], ["1000", ["3^{10}", "math"]]);
  const factored = { words: "360", given: { n: 360 }, check: "primePowers(given.n)" };
  states(factored, [["2^3 \\cdot 3^2 \\cdot 5", "math"], ["2^{3} \\times 3^{2} \\times 5", "math"], ["5 × 3^2 × 2^3", "math"]], [["2^3 × 3 × 15", "math"], "360"]);
  states({ ...factored, check: "primes(given.n).repeated()" }, ["2 × 2 × 2 × 3 × 3 × 5"], [["2^3 × 3^2 × 5", "math"]]);
  assert.equal(worked("primes(84)"), "2, 2, 3, 7");
  const places = { words: "3,425", given: { n: 3425 }, check: "expanded(given.n)" };
  states(places, ["3,000 + 400 + 20 + 5", "3000 + 400 + 20 + 5", "5 + 20 + 400 + 3000"], ["3,425", "3000 + 425"]);
  states({ ...places, check: "expanded(given.n).places()" }, ["3 × 1,000 + 4 × 100 + 2 × 10 + 5 × 1"], ["3,000 + 400 + 20 + 5"]);
  assert.equal(worked('expanded("3.45")'), "3 + 0.4 + 0.05");
});

/* ---------- answers in a set order ---------- */

test("answers in order match in that order only, each by its value", () => {
  const ordered = { words: "1/4, 0.3, 2/5", given: { all: ["2/5", "1/4", "0.3"] }, check: 'Ordered(sort(map(given.all, "x", F(x))))' };
  states(ordered, ["1/4, 0.3, 2/5", "0.25, 0.3, 0.4", "1/4, 3/10, 2/5"], ["0.3, 1/4, 2/5", "1/4, 0.3"]);
});

/* ---------- times, amounts and remainders ---------- */

const HIKE = { words: "Starts 11:35 a.m., lasts 95 minutes", given: { start: "11:35 a.m.", lasts: 95 }, check: "Time(given.start).add(given.lasts)" };

test("a time of day matches however a.m. and p.m. are written", () => {
  states(HIKE, ["1:10 p.m.", "1:10 PM", "1:10pm", "1:10 p. m.", "13:10"], ["1:10 a.m.", "1:10", "1:20 p.m."]);
  states({ words: "3:45, 20 minutes", given: { at: "3:45", more: 20 }, check: "Time(given.at).add(given.more)" }, ["4:05"], ["4:05 p.m.", "4:5"]);
  assert.equal(worked('Time("9:50 a.m.").until("1:15 p.m.")'), "205");
  assert.equal(worked('Time("11:50 p.m.").add(1, "h")'), "12:50 a.m.");
  assert.equal(worked('Time(8, 5, "a.m.").sub(20)'), "7:45 a.m.");
  assert.match(value('Time("25:00")').error, /Expected a valid clock time/);
});
test("a time written in a check is a number of the problem like any other", () => {
  assert.equal(run({ words: "Starts 11:35 a.m., lasts 95 minutes", check: 'Time("11:35 a.m.").add(95)', answer: "1:10 p.m." }), "ok");
  assert.equal(run({ words: "Starts 11:35 a.m., lasts 95 minutes", check: 'Time("11:40 a.m.").add(95)', answer: "1:15 p.m." }), "look");
});
test("an amount in units is converted and matches in any of the unit's names", () => {
  const elapsed = { words: "9:50 a.m. to 1:15 p.m.", given: { a: "9:50 a.m.", b: "1:15 p.m." }, check: 'Amount(Time(given.a).until(given.b), "min").as("h", "min")' };
  states(elapsed, ["3 h 25 min", "3 hours 25 minutes", "3 hr, 25 min", "3 horas y 25 minutos", "3 hours and 25 minutes"], ["205 min", "3 h 35 min", "3 min 25 h"]);
  assert.equal(worked('Amount(41, "in").as("ft", "in")'), "3 ft 5 in");
  assert.equal(worked('Amount(5, "ft", 3, "in").to("in")'), "63");
  assert.equal(worked('Amount(2, "gal").to("c")'), "32");
  assert.equal(worked('Amount(2, "lb", 5, "oz").add(Amount(12, "oz"))'), "3 lb 1 oz");
  assert.equal(worked('Amount("1.5", "km").to("m")'), "1500");
  assert.equal(worked('Amount(120, "min").as("h", "min")'), "2 h");
  assert.match(value('Amount(5, "ft").to("kg")').error, /Use compatible units/);
  assert.match(value('Amount(5, "cubits")').error, /Unknown classroom unit/);
});
test("a division with a remainder", () => {
  const shared = { words: "23 ÷ 3", given: { a: 23, b: 3 }, check: "divide(given.a, given.b)" };
  states(shared, ["7 R 2", "7 R2", "7 r 2", "7 remainder 2", "7 R. 2"], ["7 R 3", "8 R 2", "7"]);
  states({ ...shared, given: { a: 24, b: 3 } }, ["8", "8 R 0"], ["8 R 1"]);
  assert.equal(worked("divide(23, 3).remainder"), "2");
  assert.equal(worked("divide(-7, 2).quotient"), "-4");
});

/* ---------- ratios, groups, matrices and logic ---------- */

test("a ratio matches part by part, however its sign is written", () => {
  const pets = { words: "12 and 20", given: { a: 12, b: 20 }, check: "Ratio(given.a, given.b).simplest()" };
  states(pets, ["3:5", "3 : 5", "3 to 5", "3/5"], ["12:20", "5:3", "6:10"]);
  states({ ...pets, check: "Ratio(given.a, given.b)" }, ["12:20"], ["3:5"]);
  assert.equal(worked("Ratio(8, 12, 20).simplest()"), "2:3:5");
  assert.equal(worked('Ratio("1/2", "3/4").simplest()'), "2:3");
  assert.equal(worked("Ordered(Ratio(3, 5).share(40))"), "15, 25");
});
test("things sorted into groups match in any order, the groups and what is in them", () => {
  const sorted = { words: "2, 3, 4, 5, 6", given: { all: [2, 3, 4, 5, 6] },
    check: 'Groups(record("primes", filter(given.all, "n", is_prime(n)), "composites", filter(given.all, "n", !is_prime(n))))' };
  states(sorted, ["primes: 2, 3, 5; composites: 4, 6", "composites: 6, 4; primes: 5, 3, 2", "Primes: 2, 3, 5; Composites: 4, 6", "composites 6, 4; primes 5, 3, 2", "Primes (2, 3, 5); Composites (4, 6)"], ["primes: 2, 3; composites: 4, 5, 6", "primes: 2, 3, 5"]);
  const classes = { words: "1 to 9, by 3", given: { last: 9, by: 3 }, check: 'Groups(map(range(given.by), "k", filter(range(1, given.last + 1), "x", mod(x, given.by) == k)))' };
  states(classes, ["1, 4, 7; 2, 5, 8; 3, 6, 9", "3, 6, 9; 1, 4, 7; 2, 5, 8", "{3, 6, 9}, {7, 4, 1}, {2, 5, 8}"], ["1, 4; 2, 5, 8; 3, 6, 9, 7"]);
});
test("a matrix is worked exactly and matches entry by entry", () => {
  const inverse = { words: "[[2, 2], [3, 4]]", given: { a: 2, b: 2, c: 3, d: 4 }, check: "Matrix([[given.a, given.b], [given.c, given.d]]).inverse()" };
  states(inverse, [["\\begin{bmatrix}2&-1\\\\-1.5&1\\end{bmatrix}", "math"], ["\\begin{pmatrix} 2 & -1 \\\\ -3/2 & 1 \\end{pmatrix}", "math"], "[[2, -1], [-3/2, 1]]"],
    ["[[2, -1], [3/2, 1]]", "[[2, -1, -3/2, 1]]"]);
  assert.equal(worked("Matrix([[2, 2], [3, 4]]).det()"), "2");
  assert.equal(worked("Matrix([[1, 2], [3, 4]]).mul(Matrix([[0, 1], [1, 0]]))"), "[[2, 1], [4, 3]]");
  assert.equal(worked("Matrix([[1, 2, 3], [4, 5, 6]]).transpose().entry(3, 2)"), "6");
  assert.equal(worked("Matrix([[2, 0, 1], [1, 3, 2], [1, 1, 2]]).det()"), "6");
  assert.match(value("Matrix([[1, 2], [2, 4]]).inverse()").error, /matrix is singular \(determinant is 0\)/);
});
test("equations of the first degree are solved, and the corners of a region are found", () => {
  assert.equal(worked("Point(solve([[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]]))"), "(1, 2, 3)");
  assert.match(value("solve([[1, 1, 2], [2, 2, 4]])").error, /matrix is singular/);
  const rows = '[[1, 1, "<=", 10], [1, 2, "<=", 14], [1, 0, ">=", 0], [0, 1, ">=", 0]]';
  assert.equal(worked(`corners(${rows})`), "(0, 0), (0, 7), (6, 4), (10, 0)");
  assert.equal(worked(`let cs = corners(${rows})\nlet values = map(cs, "p", 3 * p.x + 4 * p.y)\nlet best = positionOfLargest(values)\n[values[best], cs[best]]`), "34, (6, 4)");
  assert.equal(worked("least([5, 3, 8])"), "3");
});
test("a statement in logic matches by how it is put together, whatever its signs", () => {
  // A statement in letters is math, and the key typesets it.
  const rule = { words: "p → q", given: { said: "p -> q" }, check: "Logic(given.said).contrapositive()", show_as: "math" };
  states(rule, ["\\lnot q \\to \\lnot p", "\\neg q \\rightarrow \\neg p", "~q -> ~p", "¬q → ¬p", "not q -> not p"], ["q → p", "~p -> ~q", "p → q"]);
  assert.equal(worked('Logic("p -> q").converse()'), "q \\to p");
  assert.equal(worked('Logic("p -> q").inverse()'), "\\lnot p \\to \\lnot q");
  assert.equal(worked('Logic("p and (q or r)").not()'), "\\lnot (p \\land (q \\lor r))");
  states({ words: "p and q", given: { said: "p and q" }, check: "Logic(given.said).not()", show_as: "math" }, ["\\lnot (q \\land p)", "~(p & q)"], ["~p & ~q"]);
  const table = { words: "p → q", given: { said: "p -> q" }, check: "Logic(given.said).table()" };
  states(table, ["T, F, T, T", "t, f, t, t"], ["T, T, F, T", "T, F, T"]);
  assert.equal(worked('if Logic("~(p & q)").equivalent("~p | ~q") { 1 } else { 0 }'), "1");
  assert.equal(worked('if Logic("p | ~p").always() { 1 } else { 0 }'), "1");
});

/* ---------- number forms ---------- */

test("a number stated in scientific notation matches the number the check works out", () => {
  const product = { words: "(3.2 × 10^4)(5 × 10^3)", given: { a: "3.2 × 10^4", b: "5 × 10^3" }, check: "given.a * given.b" };
  states(product, ["1.6 × 10^8", "1.6 x 10^8", ["1.6 \\times 10^{8}", "math"], ["1.6 \\times 10^8", "math"], "160,000,000"], ["1.6 × 10^7", "16 × 10^8"]);
  assert.equal(worked("scientific(4500000).power"), "6");
  assert.equal(worked('scientific("0.00045").mantissa'), "9/2");
});
test("a number stated as a repeating decimal matches the fraction the check works out", () => {
  const eleventh = { words: "3/11", given: { top: 3, bottom: 11 }, check: "given.top / given.bottom" };
  states(eleventh, ["0.\\overline{27}", "0.(27)", "0.2\\overline{72}", "3/11"], ["0.\\overline{28}", "0.27"]);
});
test("a percent stated with a fraction in it matches the check, and a rounded one does not", () => {
  states({ words: "1/3", given: { top: 1, bottom: 3 }, check: "given.top / given.bottom" }, ["33 1/3%", "1/3"], ["33%", "33.3%"]);
});
test("a number matches however it is written, and a sum that only comes to it does not", () => {
  const half = { words: "2 4", given: { a: 2, b: 4 }, check: "given.a / given.b" };
  states(half, ["1/2", "0.5", "50%", ["\\frac{1}{2}", "math"]], ["0.6"]);
  assert.match(run({ ...half, answer: "1/4 + 1/4" }), /The pack states/);
  assert.match(run({ words: "10 3", given: { a: 10, b: 3 }, check: "given.a ^ given.b", answer: "10^3", show_as: "math" }), /The pack states 10\^3, which the kit cannot read as an answer, and check gives 1,?000/);
});
test("a numeral in another base stays the text it is", () => {
  // The digits of 45 in base 2, worked out place by place.
  const binary = { words: "45 in base 2", given: { n: 45, places: 6 }, check: 'join(map(range(given.places), "k", mod(floor(given.n / 2 ^ (given.places - 1 - k)), 2)), "")' };
  assert.equal(run({ ...binary, answer: "101101", show_as: "text" }), "ok");
  assert.match(run({ words: "6, four bits", given: { n: 6, wide: 4 }, check: 'join(map(range(given.wide), "k", mod(floor(given.n / 2 ^ (given.wide - 1 - k)), 2)), "")', answer: "110", show_as: "text" }),
    /The pack states 110 but check gives 0110/);
});

/* ---------- words and Roman numerals ---------- */

test("a number in words, in English and Spanish, and back", () => {
  states({ words: "325", given: { n: 325 }, check: "words(given.n)" }, ["three hundred twenty-five"], ["three hundred fifty-two", "325"]);
  states({ words: "325", given: { n: 325 }, check: 'words(given.n, "es")' }, ["trescientos veinticinco"], ["trescientos veinte"]);
  const said = (n, language) => worked(`words(${JSON.stringify(n)}${language ? ', "' + language + '"' : ""})`);
  assert.equal(said(0), "zero");
  assert.equal(said(1000001), "one million one");
  assert.equal(said(90019), "ninety thousand nineteen");
  assert.equal(said("3.45"), "three and forty-five hundredths");
  assert.equal(said("0.1"), "one tenth");
  assert.equal(said(16, "es"), "dieciséis");
  assert.equal(said(21000, "es"), "veintiún mil");
  assert.equal(said(100, "es"), "cien");
  assert.equal(said(101, "es"), "ciento uno");
  assert.equal(said(1500000, "es"), "un millón quinientos mil");
  assert.equal(said(2000000000, "es"), "dos mil millones");
  assert.equal(said(31, "es"), "treinta y uno");
  assert.equal(worked('number("forty-six")'), "46");
  assert.equal(worked('number("two thousand three hundred and five")'), "2305");
  assert.equal(worked('number("trescientos veinticinco")'), "325");
  assert.equal(worked('number("dos mil millones")'), "2000000000");
  assert.match(value('number("forty-something")').error, /cannot read "forty-something"/);
  assert.equal(worked('join([words(3), "apples"], " ")'), "three apples");
});
test("ordinals and Roman numerals", () => {
  for (const [n, word] of [[1, "first"], [2, "second"], [3, "third"], [5, "fifth"], [12, "twelfth"], [20, "twentieth"], [21, "twenty-first"], [100, "one hundredth"]]) {
    assert.equal(worked(`ordinal(${n})`), word);
  }
  assert.equal(worked('ordinal(3, "es")'), "tercero");
  assert.equal(worked('ordinal(21, "es")'), "vigésimo primero");
  for (const [n, numeral] of [[4, "IV"], [9, "IX"], [44, "XLIV"], [1994, "MCMXCIV"], [3999, "MMMCMXCIX"]]) {
    assert.equal(worked(`roman(${n})`), numeral);
    assert.equal(worked(`roman("${numeral}")`), String(n));
  }
  assert.match(value('roman("IIII")').error, /not a Roman numeral written the usual way/);
  assert.match(value("roman(4000)").error, /from 1 to 3,999/);
});

/* ---------- statistics ---------- */

test("the measures of a set of data are exact", () => {
  const times = "[9, 72, 105, 64, 8]", scores = "[2, 4, 4, 4, 5, 5, 7, 9]";
  assert.equal(worked(`Data(${times}).median()`), "64");
  assert.equal(worked(`Data(${times}).mean()`), "258/5");
  assert.equal(worked(`Data(${times}).range()`), "97");
  assert.equal(worked(`Data(${scores}).mode()`), "4");
  assert.equal(worked("Data([1, 1, 2, 2, 3]).mode()"), "1, 2");
  assert.equal(worked(`Data(${scores}).mad()`), "3/2");
  assert.equal(worked(`Data(${scores}).variance("population")`), "4");
  assert.equal(worked(`Data(${scores}).sd("population")`), "2");
  assert.equal(worked(`rounded(Data(${scores}).sd("sample"), 0.01)`), "107/50");
  // The spread is the sample's or the population's, and the check says which.
  assert.match(value(`Data(${scores}).sd()`).error, /"sample" divides by one less than the count, and "population" by the count/);
  assert.equal(worked('Data(["2.5", "3.5"]).mean()'), "3");
  assert.equal(worked("Data([4, 4, 4]).frequency(4)"), "3");
  assert.match(value("Data([1, 2, 3])").error, /Select a result from Data/);
});
test("quartiles are the medians of the halves, the middle value left out unless asked", () => {
  const data = "[2, 4, 5, 6, 7, 8, 9, 10, 12]";
  assert.equal(worked(`Data(${data}).q1()`), "9/2");
  assert.equal(worked(`Data(${data}).q3()`), "19/2");
  assert.equal(worked(`Data(${data}).iqr()`), "5");
  assert.equal(worked(`Data(${data}).iqr("inclusive")`), "4");
  assert.equal(worked(`Ordered(Data(${data}).five())`), "2, 9/2, 7, 19/2, 12");
  assert.equal(worked("Data([12, 40, 42, 45, 47, 50, 95]).outliers()"), "12, 95");
});
test("the line of best fit and how strongly two sets go together", () => {
  assert.equal(workedTex("Data([0, 2, 4, 6]).line([2, 5, 8, 11]).equation()"), "y = \\frac{3}{2}x + 2");
  assert.equal(worked("Data([1, 2, 3, 4]).line([2, 4, 5, 8]).slope"), "19/10");
  assert.equal(worked("Data([1, 2, 3, 4]).line([2, 4, 5, 8]).at(10)"), "19");
  assert.equal(worked("rounded(Data([1, 2, 3, 4]).r([2, 4, 5, 8]), 0.001)"), "981/1000");
  assert.equal(worked("Data([1, 2, 3]).r([2, 4, 6])"), "1");
  assert.equal(workedTex("Data([1, 2, 3, 4]).line([2, 4, 5, 9]).equation(0.1)"), "y = \\frac{11}{5}x - \\frac{1}{2}");
  assert.equal(run({ words: "x: 1, 2, 3, 4; y: 2, 4, 5, 9", given: { x: [1, 2, 3, 4], y: [2, 4, 5, 9] }, check: "Data(given.x).line(given.y).equation()", answer: "y = 2.2x - 0.5", show_as: "math" }), "ok");
});

/* ---------- counting ---------- */

test("factorials, arrangements and choices are exact however large", () => {
  assert.equal(worked("choose(30, 15)"), "155117520");
  assert.equal(worked("arrange(8, 3)"), "336");
  assert.equal(worked("factorial(25)"), "15511210043330985984000000");
  assert.equal(worked("factorial(0)"), "1");
  assert.equal(worked("binomial(4, 1 / 2).exactly(2)"), "3/8");
  assert.equal(worked("binomial(4, 1 / 2).atLeast(3)"), "5/16");
  assert.equal(worked('binomial(10, "0.3").mean()'), "3");
  assert.equal(worked("binomial(3, 1).exactly(3)"), "1");
});

/* ---------- whole parts, rounding up and down, what is left over ---------- */

test("whole parts and remainders are taken exactly", () => {
  assert.equal(worked("floor(7 / 2)"), "3");
  assert.equal(worked("ceil(7 / 2)"), "4");
  assert.equal(worked("floor(-7 / 2)"), "-4");
  assert.equal(worked('floor(F("0.70") / F("0.10"))'), "7");
  assert.equal(worked("floor(22 / 7) + ceil(22 / 7)"), "7");
  assert.equal(worked("mod(-17, 5)"), "3");
  assert.equal(worked("mod(17, 5) + 1"), "3");
  assert.equal(worked('mod("7.5", 2)'), "3/2");
  assert.equal(worked("floor(sqrt(50))"), "7");
  assert.equal(worked('rounded(F("23.41"), 0.1, "up")'), "47/2");
  assert.equal(worked('rounded(F("23.49"), 0.1, "down")'), "117/5");
  assert.equal(worked('rounded(PI, 0.01, "down")'), "157/50");
  assert.match(value('rounded(2, 1, "sideways")').error, /Use up, down or omit the rounding direction/);
});
test("a decimal is worked out exactly, so $0.70 at $0.10 each is 7 stamps, and a half rounds away from zero", () => {
  const stamps = { words: "Stamps cost $0.10. How many for $0.70?", given: { each: "0.10", have: "0.70" } };
  assert.equal(run({ ...stamps, check: "floor(given.have / given.each)", answer: "7" }), "ok");
  assert.match(run({ ...stamps, check: "floor(given.have / given.each)", answer: "6" }), /The pack states 6 but check gives 7/);
  assert.equal(worked('rounded(F("-2.5"))'), "-3");
});

/* ---------- areas under the curves of statistics ---------- */

test("normal, t and chi-square areas agree with the printed tables", () => {
  const to = (code, step) => K.show(K.parseAnswer(worked(`rounded(${code}, ${step})`)), "decimal");
  assert.equal(to("normal().below(1.23)", 0.0001), "0.8907");
  assert.equal(to("normal().below(-1.96)", 0.0001), "0.025");
  assert.equal(to("normal().between(-1, 1)", 0.0001), "0.6827");
  assert.equal(to("normal().above(2.5)", 0.0001), "0.0062");
  assert.equal(to("normal(70, 4).cutoff(0.9)", 0.1), "75.1");
  assert.equal(to("normal().cutoff(0.975)", 0.001), "1.96");
  assert.equal(to("normal(100, 15).above(130)", 0.0001), "0.0228");
  assert.equal(to("normal().beyond(1.645)", 0.001), "0.1");
  assert.equal(to("tDist(15).beyond(2.1)", 0.001), "0.053");
  assert.equal(to("tDist(15).cutoff(0.975)", 0.001), "2.131");
  assert.equal(to("tDist(1).cutoff(0.95)", 0.001), "6.314");
  assert.equal(to("tDist(30).above(1.697)", 0.001), "0.05");
  assert.equal(to("chiSquare(3).above(7.2)", 0.001), "0.066");
  assert.equal(to("chiSquare(4).cutoff(0.95)", 0.001), "9.488");
  assert.equal(to("chiSquare(10).above(18.307)", 0.001), "0.05");
  assert.equal(to("fDist(3, 20).cutoff(0.95)", 0.01), "3.1");
  assert.match(value("normal().below(1.23)").error, /An estimate needs explicit rounding/);
  assert.match(value("normal()").error, /Select a result from normal/);
  assert.match(value("rounded(normal(0, 0).below(1), 0.01)").error, /Use a positive standard deviation/);
});

/* ---------- zeros, areas and turning points ---------- */

test("zeros, areas and turning points are found to be rounded", () => {
  assert.equal(worked("rounded(zeros(P(1, 0, -3, 1), -3, 3), 0.01)"), "-47/25, 7/20, 153/100");
  assert.equal(worked('rounded(zero(P("x^2 - 2"), 0, 2), 0.0001)'), "7071/5000");
  assert.match(value('rounded(zero(P("x^2 + 1"), 0, 2), 0.01)').error, /The interval must contain exactly one zero/);
  assert.equal(worked('rounded(integral(E ^ (-P("x") ^ 2), 0, 1), 0.001)'), "747/1000");
  assert.equal(worked('rounded(integral(sin(P("x")), 0, PI), 0.000001)'), "2");
  assert.equal(worked("let low = minimum(P(1, -4, 7), 0, 5)\nPoint(rounded(low.at, 0.01), rounded(low.value, 0.01))"), "(2, 3)");
  assert.equal(worked('rounded(maximum(P("x") * (10 - P("x")), 0, 10).value, 0.01)'), "25");
  assert.equal(worked('P("x^3").derivative().at(2)'), "12");
  assert.equal(worked("P(1, 0, -3).derivative()"), "2x");
  assert.equal(worked("P(3, 0, 0).integral(0, 2)"), "8");
  assert.equal(worked("P(3, 0, 0).antiderivative()"), "x^3");
});

/* ---------- the methods of discrete mathematics ---------- */

const PATHS = '["AB 30", "AC 45", "BC 10", "BD 60", "CD 40", "DE 25", "CE 70"]';

test("a network gives its shortest tree, its shortest way and its fewest colours", () => {
  assert.equal(worked(`Network(${PATHS}).tree().weight`), "105");
  assert.deepEqual(worked(`SetOf(Network(${PATHS}).tree().roads)`).split(", ").sort(), ["AB", "BC", "CD", "DE"]);
  assert.equal(worked(`Network(${PATHS}).shortest("A", "D").length`), "80");
  assert.equal(worked(`Ordered(Network(${PATHS}).shortest("A", "D").path)`), "A, B, C, D");
  assert.equal(worked(`Network(${PATHS}).colors()`), "3");
  assert.equal(worked(`Network(${PATHS}).degree("C")`), "4");
  assert.equal(worked(`Network(${PATHS}).odd()`), "B, D");
  assert.equal(worked(`Network(${PATHS}).total()`), "280");
  assert.equal(worked(`len(Network(${PATHS}).vertices())`), "5");
  // A road is written "AB 4", "A-B 4", as two words, or as a row, and with no number it counts as 1.
  assert.equal(worked('Network(["Ana-Ben 2.5", ["Ben", "Cal", "1/2"], "Cal Dee 3"]).tree().weight'), "6");
  assert.equal(worked('Network(["AB", "BC", "CD", "DA", "AC", "BD"]).colors()'), "4");
  assert.equal(worked('Network(["AB", "BC", "CD", "DE", "EA"]).colors()'), "3");
  assert.equal(worked('len(Network(["AB", "BC", "CD", "DA"]).odd())'), "0");
  assert.equal(worked('if Network(["AB", "CD"]).connected() { 1 } else { 0 }'), "0");
});
test("a network that is not joined up, or has no such place, is refused with what is wrong", () => {
  assert.equal(worked('Network(["AB 1", "BC 1", "AC 1"]).tree().weight'), "2");
  assert.equal(worked('Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").length'), "2");
  assert.match(value('Network(["AB 1", "BC 1", "AC 1"]).tree().roads').error, /More than one tree is the shortest/);
  assert.match(value('Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").path').error, /More than one way from A to C is the shortest/);
  assert.match(value('Network(["AB", "CD"]).tree().weight').error, /not all joined up/);
  assert.match(value('Network(["AB", "CD"]).shortest("A", "D").length').error, /no way leads from A to D/);
  assert.match(value('Network(["AB 4"]).degree("Z")').error, /no place named "Z". Its places are A, B/);
  assert.match(value('Network(["AB 4"])').error, /Select a result from Network/);
  assert.match(value('Network(["ABC 4"]).total()').error, /each as its two ends and then its length/);
});
test("a network a check writes out itself is numbers the problem does not state", () => {
  const asked = { words: "Paths in meters: AB 30, AC 45, BC 10, BD 60, CD 40, DE 25, CE 70.", answer: "80" };
  const given = { paths: ["AB 30", "AC 45", "BC 10", "BD 60", "CD 40", "DE 25", "CE 70"] };
  assert.equal(run({ ...asked, given, check: 'Network(given.paths).shortest("A", "D").length' }), "ok");
  assert.equal(run({ ...asked, words: "Find the shortest way from A to D.", check: `Network(${PATHS}).shortest("A", "D").length` }), "look");
});
test("jobs that wait on other jobs give the least time and the chain that sets it", () => {
  const jobs = 'Schedule(["A 3", "B 2 A", "C 4 A", "D 1 B C", "E 2 D"])';
  assert.equal(worked(`${jobs}.length()`), "10");
  assert.equal(worked(`Ordered(${jobs}.critical())`), "A, C, D, E");
  assert.equal(worked(`let s = ${jobs}\nOrdered([s.start("D"), s.finish("D"), s.late("B"), s.slack("B"), s.slack("C")])`), "7, 8, 5, 2, 0");
  assert.match(value('Schedule(["A 3", "B 4 A", "C 4 A", "D 1 B C"]).critical()').error, /More than one chain of jobs is the longest/);
  assert.equal(worked('Schedule(["A 3", "B 4 A", "C 4 A", "D 1 B C"]).length()'), "8");
  assert.match(value('Schedule(["A 3 B", "B 2 A"]).length()').error, /wait on each other in a ring: A, B, A/);
  assert.match(value('Schedule(["A 3 Z"]).length()').error, /waits on Z, which is not one of the jobs/);
  assert.match(value('Schedule(["A 3", "A 2"]).length()').error, /given twice/);
});
test("sizes are packed into bins the ways a class learns", () => {
  const sizes = "[4, 8, 1, 4, 2, 1]";
  assert.equal(worked(`Groups(packed(${sizes}, 10))`), "4, 1, 4, 1; 8, 2");
  assert.equal(worked(`len(packed(${sizes}, 10, "next"))`), "3");
  assert.equal(worked(`Groups(packed(${sizes}, 10, "best"))`), "4, 4, 2; 8, 1, 1");
  assert.equal(worked(`Groups(packed(${sizes}, 10, "worst"))`), "4, 1, 4, 1; 8, 2");
  assert.equal(worked('Groups(packed([7, 6, 5, 4, 4, 3, 2, 2], 10, "decreasing"))'), "7, 3; 6, 4; 5, 4; 2, 2");
  assert.equal(worked('len(packed([7, 6, 5, 4, 4, 3, 2, 2], 10, "first-fit decreasing"))'), "4");
  assert.equal(worked('len(packed(["2.5", "1.5", "2"], 4))'), "2");
  assert.match(value("len(packed([11], 10))").error, /11 does not go into a bin that holds 10/);
  assert.match(value('len(packed([1], 10, "tidy"))').error, /packed takes the sizes/);
});
test("seats are shared by each of the five methods", () => {
  // 10,000 people and 20 seats, so 500 people to a seat: fair shares of 14.54, 2.46, 1.64 and 1.36.
  const people = "[7270, 1230, 820, 680]";
  assert.equal(worked(`apportion(${people}, 20, "hamilton")`), "15, 2, 2, 1");
  assert.equal(worked(`apportion(${people}, 20, "jefferson")`), "16, 2, 1, 1");          // 454 people to a seat, rounded down
  assert.equal(worked(`apportion(${people}, 20, "adams")`), "13, 3, 2, 2");              // 560 to a seat, rounded up
  assert.equal(worked(`apportion(${people}, 20, "webster")`), "15, 2, 2, 1");
  assert.equal(worked(`apportion(${people}, 20, "huntington-hill")`), "14, 3, 2, 1");    // 502 to a seat, rounded at the geometric mean
  assert.match(value('apportion([5, 5], 3, "hamilton")').error, /tie for the last seat/);
  assert.match(value('apportion([5, 5], 3, "webster")').error, /tie for the last seat/);
  assert.match(value('apportion([5, 5, 5], 2, "adams")').error, /fewer seats than that/);
  assert.match(value("apportion([5, 5], 3)").error, /function 'apportion' called with 2 argument/);
  states({ words: "520, 310, 170; 12 seats", given: { people: [520, 310, 170], seats: 12 }, check: 'apportion(given.people, given.seats, "hamilton")' }, ["6, 4, 2"], ["4, 6, 2", "6, 4"]);
});
test("a vote is counted by each method, and a tie names no winner", () => {
  const votes = 'Election(["9 ACBD", "7 BCDA", "6 DCBA", "5 CDBA"])';
  assert.equal(worked(`${votes}.plurality()`), "A");
  assert.equal(worked(`${votes}.borda()`), "C");
  assert.equal(worked(`${votes}.runoff()`), "D");
  assert.equal(worked(`${votes}.pairwise()`), "C");
  assert.equal(worked(`${votes}.condorcet()`), "C");
  assert.equal(worked(`let e = ${votes}\nOrdered([e.total(), e.majority(), e.first("A"), e.points("C"), e.points("C", 0), e.prefer("C", "B")])`), "27, 14, 9, 86, 59, 20");
  assert.equal(worked('Election(["3 Ana > Ben > Cal", "2 Ben, Cal, Ana"]).plurality()'), "Ana");
  assert.equal(worked('Election([[3, "Ana", "Ben"], [2, "Ben", "Ana"]]).plurality()'), "Ana");
  assert.match(value('Election(["3 AB", "3 BA"]).plurality()').error, /A and B tie, so this method names no winner/);
  assert.match(value('Election(["3 ABC", "3 BCA", "3 CAB"]).condorcet()').error, /no candidate beats each of the others/);
  assert.match(value('Election(["3 ABC", "3 BCA", "3 CAB"]).runoff()').error, /tie for the fewest first places/);
  assert.match(value('Election(["3 ABC", "3 BA"]).plurality()').error, /every ballot puts all the candidates in order/);
  assert.match(value('Election(["3 ABC"])').error, /Select a result from Election/);
  // Candidates no one puts first go out together, and the count goes on.
  assert.equal(worked('Election(["4 ABCDE", "3 BACDE", "2 CBADE"]).runoff()'), "B");
});
test("power in a weighted vote is shared out by both indexes", () => {
  assert.equal(worked('power([4, 3, 2, 1], 6, "banzhaf")'), "5/12, 1/4, 1/4, 1/12");
  assert.equal(worked('power([4, 3, 2, 1], 6, "shapley")'), "5/12, 1/4, 1/4, 1/12");
  assert.equal(worked('power([3, 2, 1], 4, "banzhaf")'), "3/5, 1/5, 1/5");
  assert.equal(worked('power([3, 2, 1], 4, "shapley-shubik")'), "2/3, 1/6, 1/6");
  assert.equal(worked('power([5, 3, 2], 10, "banzhaf")'), "1/3, 1/3, 1/3");
  assert.equal(worked('power([6, 3, 2], 6, "banzhaf")'), "1, 0, 0");
  assert.match(value('power([3, 2, 1], 9, "banzhaf")').error, /do not reach the quota/);
  assert.match(value("power([3, 2, 1], 4)").error, /function 'power' called with 2 argument/);
});

/* ---------- a number written into an answer a check builds ---------- */

test("text that is math, built by the check, matches as it is written, and a sign that differs does not", () => {
  // The check works out which way the sign points.
  const built = { words: "5", given: { n: 5 }, check: 'join(["x", if given.n > 0 { "\\\\ge" } else { "\\\\le" }, given.n], " ")', show_as: "math" };
  states(built, ["x \\ge 5"], ["x > 5"]);
  states({ words: "2 5", given: { a: 2, b: 5 }, check: 'join([given.a, "^", given.b, " \\\\cdot x"], "")', show_as: "math" }, ["2^5 \\cdot x"], ["2^6 \\cdot x"]);
});

/* ---------- facts taken as known, and numbers given as a list ---------- */

test("known() marks everything written inside its brackets", () => {
  const sphere = { words: "A sphere has radius 3.", given: { r: 3 }, answer: "36\\pi", show_as: "math" };
  assert.equal(run({ ...sphere, check: "PI * known(4 / 3) * given.r ^ known(3)" }), "ok");
  assert.equal(run({ ...sphere, check: "PI * (4 / 3) * given.r ^ known(3)" }), "look");
  assert.equal(run({ words: "3x^2 - 5x + 1", given: { a: 3, b: -5, c: 1 }, check: "given.b * given.b - known(4) * given.a * given.c", answer: "13" }), "ok");
  // A fact marked once is known where the check writes it again, and a table of facts is marked whole.
  assert.equal(run({ words: "An hour and a half, then 2 hours", given: { h: "1 1/2", more: 2 }, check: "given.h * known(60) + given.more * 60", answer: "210" }), "ok");
  assert.equal(run({ words: "3 nickels and 4 dimes", given: { nickels: 3, dimes: 4 }, check: 'let cents = known(record("nickel", 5, "dime", 10))\ngiven.nickels * cents.nickel + given.dimes * cents.dime', answer: "55" }), "ok");
  // A number written after the brackets close is not marked by them.
  assert.equal(run({ words: "An hour and a half", given: { h: "1 1/2" }, check: "given.h * known(60) + 7", answer: "97" }), "look");
});
test("a problem can give a list of numbers, each of them stated", () => {
  const laps = { words: "Times: 9, 72, 105, 64, 8", given: { times: [9, 72, 105, 64, 8] }, check: "Data(given.times).median()", answer: "64" };
  assert.equal(run(laps), "ok");
  // 72 and 105 side by side are two numbers, and not 72,105.
  assert.equal(run({ ...laps, words: "Some times.", check: "Data(given.times).max() - 105 + 105", answer: "105" }), "ok");
  assert.equal(run({ ...laps, words: "Some times.", check: "Data(given.times).max() - 72105 + 72105", answer: "105" }), "look");
});

/* ---------- a root or π beside a letter ---------- */

const LETTERS = 'let x = P("x")\nlet y = P("y")\nlet r = P("r")\nlet s = P("s")\nlet h = P("h")\n';
test("a polynomial with a root or π in front of a letter is worked out exactly by the math engine", () => {
  const made = (code) => workedTex(LETTERS + code);
  assert.equal(made("x.pow(2).mul(4).mul(PI)"), "4\\pi x^2");
  assert.equal(made("s.pow(2).mul(root(3)).div(4)"), "\\frac{\\sqrt{3}}{4}s^2");
  assert.equal(made("x.mul(root(2)).mul(3)"), "3\\sqrt{2}x");
  assert.equal(made("r.pow(3).mul(PI).mul(4 / 3)"), "\\frac{4\\pi}{3}r^3");
  assert.equal(made("PI.mul(r.pow(2))"), "\\pi r^2");
  assert.equal(made("root(2).mul(x).add(root(8).mul(x))"), "3\\sqrt{2}x");
  // It is worked with exactly: a root times itself is a whole number again.
  assert.equal(worked(LETTERS + "x.mul(root(2)).pow(2)"), "2x^2");
  assert.equal(worked(LETTERS + "x.add(root(2)).mul(x.sub(root(2)))"), "x^2 - 2");
  assert.equal(made("x.add(root(3)).pow(2)"), "x^2 + 2\\sqrt{3}x + 3");
  assert.equal(made("r.pow(2).mul(PI).at(3)"), "9\\pi");
  assert.equal(worked(LETTERS + "x.pow(2).mul(PI).sub(x.mul(4)).at(PI) == PI ^ 3 - 4 * PI"), "true");
  assert.equal(made("r.pow(2).mul(PI).derivative()"), "2\\pi r");
  assert.equal(made("r.pow(3).mul(PI).mul(4 / 3).derivative()"), "4\\pi r^2");
  assert.equal(made("r.pow(2).mul(PI).integral(0, 3)"), "9\\pi");
  assert.equal(made("x.mul(PI).add(root(2)).degree()"), "1");
  assert.equal(made("x.mul(PI).add(root(2)).coef(1)"), "\\pi");
  assert.equal(made("x.mul(PI).add(root(2)).leading()"), "\\pi");
  // A number of several terms is written one term at a time.
  assert.equal(made("r.mul(2).add(r.mul(PI))"), "2r + \\pi r");
});
test("an answer with a root or π beside a letter is stated in its usual writings, and in simplest form", () => {
  const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);
  const sphere = { words: "a sphere of radius r, 4/3", given: { n: 4, d: 3 }, check: 'P("r").pow(3).mul(PI).mul(given.n / given.d)' };
  mathStates(sphere, ["\\frac{4\\pi}{3}r^3", "\\frac{4}{3}\\pi r^3", "\\frac{4\\pi r^3}{3}", "\\frac{4}{3}πr^3"],
    ["\\frac{8\\pi r^3}{6}", "\\frac{4}{3}r^3", "4\\pi r^3", "4.19r^3", "\\frac{4\\pi}{3}r^2"]);
  const triangle = { words: "an equilateral triangle of side s, 3 and 4", given: { n: 3, d: 4 }, check: 'P("s").pow(2).mul(root(given.n)).div(given.d)' };
  mathStates(triangle, ["\\frac{\\sqrt{3}}{4}s^2", "\\frac{\\sqrt{3}s^2}{4}", "\\frac{s^2\\sqrt{3}}{4}", "\\frac{√3}{4}s^2"],
    ["\\frac{\\sqrt{3}}{4}s", "\\frac{3}{4}s^2", "\\frac{\\sqrt{12}}{8}s^2", "0.43s^2"]);
  const side = { words: "3 and 18", given: { n: 18 }, check: 'P("x").mul(root(given.n))' };
  mathStates(side, ["3\\sqrt{2}x", "3x\\sqrt{2}", "3√2x"], ["\\sqrt{18}x", "3\\sqrt{2}", "4.24x", "3\\sqrt{3}x"]);
  const around = { words: "half a circle of radius r and its 2 radii", given: { k: 2 }, check: 'let r = P("r")\nr.mul(given.k).add(r.mul(PI))' };
  mathStates(around, ["2r + \\pi r", "\\pi r + 2r", "(2 + \\pi)r", "r(\\pi + 2)"], ["2\\pi r", "2r + \\pi", "5.14r"]);
  const expanded = { words: "(x + √5)(x - √5), 5", given: { n: 5 }, check: 'let x = P("x")\nx.add(root(given.n)).mul(x.sub(root(given.n)))' };
  mathStates(expanded, ["x^2 - 5"], ["x^2 + 5", "x^2 - \\sqrt{5}", "(x + \\sqrt{5})(x - \\sqrt{5})"]);
  const square = { words: "(x + √3)^2, 3", given: { n: 3 }, check: 'P("x").add(root(given.n)).pow(2)' };
  mathStates(square, ["x^2 + 2\\sqrt{3}x + 3", "3 + 2\\sqrt{3}x + x^2", "x^2 + 2x\\sqrt{3} + 3"], ["x^2 + 3", "x^2 + \\sqrt{12}x + 3", "x^2 + 2\\sqrt{3} + 3"]);
});
test("one polynomial over another is in lowest terms with a root or π in it", () => {
  const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);
  const made = (code) => workedTex(LETTERS + code);
  assert.equal(made('P("C").div(PI.mul(2))'), "\\frac{C}{2\\pi}");
  assert.equal(made("r.mul(2).mul(PI).div(r.pow(2).mul(PI))"), "\\frac{2}{r}");
  assert.equal(made("x.pow(2).sub(2).div(x.sub(root(2)))"), "x + \\sqrt{2}");
  assert.equal(made("x.mul(root(2)).div(y.mul(2))"), "\\frac{\\sqrt{2}x}{2y}");
  assert.equal(made("x.div(y.mul(root(2)))"), "\\frac{\\sqrt{2}x}{2y}");
  assert.equal(made("x.div(PI.add(1))"), "\\frac{x}{1 + \\pi}");
  assert.equal(made('Equation(P("V"), r.pow(2).mul(h).mul(PI)).solvedFor("h")'), "h = \\frac{V}{\\pi r^2}");
  assert.equal(made('Equation(P("C"), r.mul(2).mul(PI)).solvedFor("r")'), "r = \\frac{C}{2\\pi}");
  assert.equal(made('Equation(P("V"), r.pow(2).mul(h).mul(PI).div(3)).solvedFor("h")'), "h = \\frac{3V}{\\pi r^2}");
  // The same quotient however it is built.
  assert.equal(made("x.mul(PI).add(PI).div(x.pow(2).sub(1).mul(PI))"), made("P(1).div(x.sub(1))"));
  const height = { words: "V = πr^2h, solved for h, 2", given: { p: 2 }, check: 'let r = P("r")\nlet h = P("h")\nEquation(P("V"), r.pow(given.p).mul(h).mul(PI)).solvedFor("h")' };
  mathStates(height, ["h = \\frac{V}{\\pi r^2}", "\\frac{V}{\\pi r^2} = h", "h = \\frac{V}{r^2\\pi}"], ["h = \\frac{V}{\\pi r}", "h = \\frac{V}{r^2}", "h = V\\pi r^2"]);
  const radius = { words: "C = 2πr, solved for r, 2", given: { k: 2 }, check: 'Equation(P("C"), P("r").mul(given.k).mul(PI)).solvedFor("r")' };
  mathStates(radius, ["r = \\frac{C}{2\\pi}", "r = \\frac{1}{2\\pi}C"], ["r = \\frac{C}{\\pi}", "r = \\frac{C}{2}", "r = 2\\pi C"]);
  const cleared = { words: "x over √2 y, 2", given: { n: 2 }, check: 'P("x").div(P("y").mul(root(given.n)))' };
  mathStates(cleared, ["\\frac{\\sqrt{2}x}{2y}", "\\frac{x\\sqrt{2}}{2y}"], ["\\frac{2\\sqrt{2}x}{4y}", "\\frac{\\sqrt{2}x}{y}"]);
});
test("a number with a root or π that every term holds is factored out in front", () => {
  const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);
  const made = (code) => workedTex(LETTERS + code);
  assert.equal(made("r.pow(2).mul(PI).mul(2).add(r.mul(h).mul(PI).mul(2)).factored()"), "2\\pi r(h + r)");
  assert.equal(made('P("R").pow(2).mul(PI).sub(r.pow(2).mul(PI)).factored()'), "\\pi(R + r)(R - r)");
  assert.equal(made("r.mul(2).add(r.mul(PI)).factored()"), "(\\pi + 2)r");
  assert.equal(made('P("a").pow(2).sub(P("b").pow(2)).mul(root(3)).div(4).factored()'), "\\frac{\\sqrt{3}}{4}(a + b)(a - b)");
  assert.equal(made('x.pow(2).mul(PI).mul(6).add(x.mul(PI).mul(9)).factored("gcf")'), "3\\pi x(2x + 3)");
  // Terms with no root or π in common are refused.
  assert.match(value(LETTERS + "x.pow(2).mul(PI).add(x.mul(root(2))).add(1).factored()").error,
    /The coefficients have no common irrational factor|Cannot factor .* completely here: it has a root or π beside a letter/);
  const can = { words: "2πr^2 + 2πrh, 2", given: { k: 2 }, check: 'let r = P("r")\nlet h = P("h")\nr.pow(2).mul(PI).mul(given.k).add(r.mul(h).mul(PI).mul(given.k)).factored()' };
  mathStates(can, ["2\\pi r(h + r)", "2\\pi r(r + h)", "2πr(r + h)"], ["2\\pi(r^2 + rh)", "\\pi r(2h + 2r)", "2r(h + r)", "2\\pi r(h - r)"]);
  const ring = { words: "πR^2 - πr^2, 2", given: { p: 2 }, check: 'P("R").pow(given.p).mul(PI).sub(P("r").pow(given.p).mul(PI)).factored()' };
  mathStates(ring, ["\\pi(R + r)(R - r)", "\\pi(R - r)(R + r)"], ["\\pi(R^2 - r^2)", "(R + r)(R - r)", "\\pi(R - r)^2"]);
});
test("the roots of a polynomial with a root or π in it are found to degree 2", () => {
  const made = (code) => workedTex(LETTERS + code);
  assert.equal(made("x.pow(2).sub(4).mul(PI).roots()"), "-2, 2");
  assert.equal(made("x.mul(root(3)).sub(6).roots()"), "2\\sqrt{3}");
  assert.equal(made("x.pow(2).mul(root(2)).sub(x.mul(3)).add(root(2)).roots()"), "\\frac{\\sqrt{2}}{2}, \\sqrt{2}");
  assert.equal(made("r.pow(2).mul(PI).sub(50).roots()"), "\\frac{-5\\sqrt{2}}{\\sqrt{\\pi}}, \\frac{5\\sqrt{2}}{\\sqrt{\\pi}}");
  assert.equal(made('x.pow(2).sub(4).mul(PI).where("<", 0)'), "(-2, 2)");
  assert.equal(made('x.mul(root(2)).sub(4).where("<=", 0)'), "(-\\infty, 2\\sqrt{2}]");
  // Past degree 2, a number every term holds comes out; where they hold none, the refusal says so.
  assert.equal(made("x.pow(3).sub(x.mul(3)).mul(PI).roots()"), "-\\sqrt{3}, 0, \\sqrt{3}");
  assert.match(value(LETTERS + "x.pow(3).mul(PI).sub(1).roots()").error, /Cannot find the roots of \\pi x\^3 - 1 here: past degree 2 that is worked out in whole numbers and fractions, and this has a root or π beside a letter that its terms do not all hold\./);
  const disc = { words: "a disc of area 50, π", given: { area: 50 }, check: 'P("r").pow(2).mul(PI).sub(given.area).roots()[1]', show_as: "math" };
  states(disc, ["\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}", "\\frac{5\\sqrt{2\\pi}}{\\pi}"], ["\\frac{50}{\\pi}", "\\frac{5\\sqrt{2}}{\\pi}", "3.99"]);
});
test("work done in whole numbers and fractions refuses a root or π beside a letter by name", () => {
  const refused = (code, message) => assert.match(value(LETTERS + code).error, message, code);
  refused("x.pow(2).mul(PI).sub(4).turningPoints()", /Cannot find the turning points of \\pi x\^2 - 4 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\. Where the root or π multiplies the whole of it, take it out first/);
  refused("x.pow(2).mul(PI).sub(4).vertex()", /Cannot find the vertex of \\pi x\^2 - 4 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\./);
  refused("x.pow(2).mul(PI).sub(4).quotient(x.sub(1))", /Cannot divide \\pi x\^2 - 4 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\./);
  refused("x.pow(2).mul(PI).sub(4).multiplicity(2)", /Cannot count a root of \\pi x\^2 - 4 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\./);
  // A limit with one is worked out: the top is π - 4 where the bottom comes to 0.
  assert.equal(worked(LETTERS + "limit(x.pow(2).mul(PI).sub(4).div(x.sub(1)), 1)"), "does not exist");
  assert.equal(worked(LETTERS + 'limit(x.pow(2).mul(PI).sub(4).div(x.sub(1)), 1, "+")'), "-∞");
  refused("asymptotes(x.mul(PI).div(x.sub(2)))", /Cannot find the asymptotes of \\frac\{\\pi x\}\{x - 2\} here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\./);
});
test("a line and an equation take a root or π among their numbers", () => {
  assert.equal(workedTex("Line(Point(0, 0), Point(1, root(3)))"), "y = \\sqrt{3}x");
  assert.equal(workedTex("Line(Point(0, 2), root(2))"), "y = \\sqrt{2}x + 2");
  assert.equal(workedTex('Equation(P("y"), P(1, 0, -4).mul(PI)).solvedFor("y")'), "y = \\pi x^2 - 4\\pi");
  assert.equal(workedTex('Equation(P("y").mul(root(2)), P("x").mul(2)).solvedFor("y")'), "y = \\sqrt{2}x");
  // An asymptote stands where the bottom is zero, a root as well as a fraction.
  assert.equal(worked("asymptotes(P(1).div(P(1, 0, -2)))"), "x = -√2, x = √2, y = 0");
  assert.equal(worked("asymptotes(P(1, 0, 0, 0).div(P(1, -2, -1)))"), "x = 1 - √2, x = 1 + √2, y = x + 2");
  assert.equal(worked("asymptotes(P(1).div(P(1, 0, 0, -2)))"), "x = ∛2, y = 0");
  const walls = { words: "1 over x^2 - 2", given: { c: 2 }, check: "asymptotes(P(1).div(P(1, 0, -given.c)))", show_as: "math" };
  states(walls, ["x = -\\sqrt{2}, x = \\sqrt{2}, y = 0", "y = 0, x = \\sqrt{2}, x = -\\sqrt{2}"],
    ["x = \\sqrt{2}, y = 0", "x = 2, x = -2, y = 0", "x = 1.41, x = -1.41, y = 0", "x = -\\sqrt{2}, x = \\sqrt{2}"]);
  const slope = { words: "through the origin at 60 degrees, 3", given: { n: 3 }, check: "Line(Point(0, 0), root(given.n))", show_as: "math" };
  states(slope, ["y = \\sqrt{3}x", "y = x\\sqrt{3}"], ["y = 3x", "y = \\sqrt{3}", "y = 1.73x"]);
});

/* ---------- Greek letters and letters with a number below ---------- */

test("a Greek letter is a letter, typed with a backslash or as itself", () => {
  assert.equal(workedTex('P("\\\\theta").mul(P("r"))'), "r\\theta");
  assert.equal(workedTex('P("θ").mul(P("r").pow(2)).div(2)'), "\\frac{1}{2}r^2\\theta");
  assert.equal(workedTex('P("\\\\mu").add(P("\\\\sigma").mul(2))'), "\\mu + 2\\sigma");
  assert.equal(workedTex('P("\\\\alpha").add(P("\\\\beta")).pow(2)'), "\\alpha^2 + 2\\alpha\\beta + \\beta^2");
  assert.equal(workedTex('P("\\\\omega").mul(P("t")).add(P("\\\\phi"))'), "t\\omega + \\phi");
  // The two ways a letter is drawn are one letter.
  assert.equal(workedTex('P("\\\\varphi").add(P("\\\\phi")).add(P("φ"))'), "3\\phi");
  assert.equal(workedTex('P("\\\\vartheta").sub(P("θ"))'), "0");
  assert.equal(workedTex('Equation(P("s"), P("r").mul(P("θ"))).solvedFor("θ")'), "\\theta = \\frac{s}{r}");
  assert.equal(workedTex('Equation(P("v"), P("f").mul(P("\\\\lambda"))).solvedFor("\\\\lambda")'), "\\lambda = \\frac{v}{f}");
  assert.equal(workedTex('P("r").mul(P("θ")).at(record("r", 3, "θ", PI.div(2)))'), "\\frac{3\\pi}{2}");
  assert.equal(workedTex('P("r").mul(P("\\\\theta")).at(record("r", 3, "\\\\theta", 2))'), "6");
  assert.equal(workedTex('Sum("\\\\theta", 1)'), "\\theta + 1");
  // An interval and an inequality are in one as in any letter.
  const turn = { words: "from 0 up to 2π", given: { a: 0, b: 2 }, check: 'Interval(given.a, PI.mul(given.b), "[)").of("\\\\theta")', show_as: "math" };
  states(turn, ["0 \\le \\theta < 2\\pi", "0 \\le θ < 2π"], ["0 \\le x < 2\\pi", "0 < \\theta < 2\\pi", "\\theta < 2\\pi"]);
  assert.equal(workedTex('P("θ").sub(PI.mul(2)).where("<", 0)'), "(-\\infty, 2\\pi)");
  // π is the number, and a name without its backslash is no letter.
  assert.match(value('P("\\\\pi")').error, /π is the number PI and not a letter: PI \* P\("r"\) \^ 2 is πr\^2\./);
  assert.match(value('P("π")').error, /π is the number PI and not a letter/);
  assert.match(value('P("theta")').error, /A Greek letter is written with a backslash or as itself: P\("\\\\theta"\)\./);
  const arc = { words: "an arc of radius r and angle θ", given: { p: 1 }, check: 'P("r").mul(P("\\\\theta").pow(given.p))', show_as: "math" };
  states(arc, ["r\\theta", "\\theta r", "rθ", "r\\vartheta"], ["r + \\theta", "r\\phi", "r", "r\\theta^2"]);
  const sector = { words: "a sector of radius r and angle θ, 2", given: { d: 2 }, check: 'P("r").pow(2).mul(P("θ")).div(given.d)', show_as: "math" };
  states(sector, ["\\frac{1}{2}r^2\\theta", "\\frac{r^2\\theta}{2}", "\\frac{\\theta r^2}{2}", "0.5r^2θ"], ["\\frac{1}{2}r\\theta", "r^2\\theta", "\\frac{1}{2}r^2"]);
  const angle = { words: "s = rθ, solved for θ", given: { p: 1 }, check: 'Equation(P("s"), P("r").pow(given.p).mul(P("θ"))).solvedFor("θ")', show_as: "math" };
  states(angle, ["\\theta = \\frac{s}{r}", "θ = s/r", "\\frac{s}{r} = \\theta"], ["\\theta = \\frac{r}{s}", "\\theta = sr", "\\phi = \\frac{s}{r}"]);
});
test("a letter with a number or a letter below it is its own letter", () => {
  assert.equal(workedTex('P("x_1").add(P("x_2")).div(2)'), "\\frac{1}{2}x_1 + \\frac{1}{2}x_2");
  assert.equal(workedTex('P("x_1").sub(P("x_1"))'), "0");
  assert.equal(workedTex('P("x_1").sub(P("x"))'), "-x + x_1");
  assert.equal(workedTex('P("y").sub(P("y_1")).div(P("x").sub(P("x_1")))'), "\\frac{y - y_1}{x - x_1}");
  assert.equal(workedTex('P("v_0").mul(P("t")).add(P("a").mul(P("t").pow(2)).div(2))'), "\\frac{1}{2}at^2 + tv_0");
  assert.equal(workedTex('Power("x_1", 2)'), "x_1^{2}");
  assert.equal(workedTex('P("\\\\theta_0").add(P("\\\\omega").mul(P("t")))'), "t\\omega + \\theta_0");
  const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);
  const speed = { words: "v = v_0 + at, solved for a", given: { p: 1 }, check: 'let t = P("t")\nEquation(P("v"), P("v_0").add(P("a").mul(t.pow(given.p)))).solvedFor("a")' };
  mathStates(speed, ["a = \\frac{v - v_0}{t}", "a = \\frac{-v_0 + v}{t}", "\\frac{v - v_0}{t} = a"], ["a = \\frac{v + v_0}{t}", "a = \\frac{v - v_1}{t}", "a = \\frac{v - v}{t}", "a = v - v_0"]);
  const middle = { words: "the midpoint of x_1 and x_2, 2", given: { d: 2 }, check: 'P("x_1").add(P("x_2")).div(given.d)' };
  mathStates(middle, ["\\frac{x_1 + x_2}{2}", "\\frac{1}{2}x_1 + \\frac{1}{2}x_2", "\\frac{x_{1} + x_{2}}{2}", "\\frac{x_2 + x_1}{2}"], ["\\frac{x_1 - x_2}{2}", "x_1 + x_2", "\\frac{x + x_2}{2}", "\\frac{2x_1}{2}"]);
  const base = { words: "A = (b_1 + b_2)h/2, solved for h, 2", given: { d: 2 }, check: 'Equation(P("A"), P("b_1").add(P("b_2")).mul(P("h")).div(given.d)).solvedFor("h")' };
  mathStates(base, ["h = \\frac{2A}{b_1 + b_2}", "h = \\frac{2A}{b_2 + b_1}"], ["h = \\frac{A}{b_1 + b_2}", "h = \\frac{2A}{b_1}", "h = \\frac{2A}{b_1b_2}"]);
});

/* ---------- an inequality as it is written, and a rule in pieces ---------- */

// An inequality in letters is math, and the key typesets it.
const AT_MOST = { words: "3 more than 2 times a number x is at most 11.", given: { a: 3, m: 2, c: 11 }, check: 'Inequality(P("x").mul(given.m).add(given.a), "<=", given.c)', show_as: "math" };
const BELOW = { words: "The line through (0, 1) with slope 2, and the region on it or below it.", given: { m: 2, b: 1 }, check: 'Inequality(Line(Point(0, given.b), given.m), "<=")', show_as: "math" };

test("an inequality left as it is written matches however it is arranged, and never turned round", () => {
  states(AT_MOST, ["2x + 3 <= 11", "2x + 3 \\le 11", "2x + 3 \\leq 11", "2x + 3 ≤ 11", "11 >= 2x + 3", "3 + 2x <= 11", "2x <= 8", "x <= 4", "-2x >= -8"],
    ["2x + 3 < 11", "2x + 3 >= 11", "-2x <= -8", "2x + 3 = 11", "2x + 3 <= 12", "3x + 2 <= 11", "2x + 3"]);
  assert.equal(workedTex(AT_MOST.check, AT_MOST.given), "2x + 3 \\le 11");
});
test("an inequality in x and y is built from its sides or from a line, and a system is a list of them", () => {
  states(BELOW, ["y <= 2x + 1", "y \\le 2x + 1", "2x - y >= -1", "2x + 1 >= y", "y - 2x <= 1", "-y >= -2x - 1", "2y <= 4x + 2"],
    ["y >= 2x + 1", "y < 2x + 1", "-y <= -2x - 1", "y <= 2x - 1", "y = 2x + 1", "x <= 2y + 1"]);
  const both = { words: "On or below y = 2x + 1 and above y = -1x.", given: { m: 2, b: 1, k: -1 }, show_as: "math",
    check: 'let x = P("x")\nlet y = P("y")\nAnyOrder([Inequality(y, "<=", x.mul(given.m).add(given.b)), Inequality(y, ">", x.mul(given.k))])' };
  states(both, ["y <= 2x + 1, y > -x", "y > -x, y <= 2x + 1", "y \\le 2x + 1, x + y > 0"], ["y <= 2x + 1, y >= -x", "y <= 2x + 1"]);
  // A curve as the edge, and letters other than x and y.
  states({ words: "Above the parabola y = x^2 - 4.", given: { c: 4 }, check: 'Inequality(P("y"), ">", P("x").pow(2).sub(given.c))', show_as: "math" }, ["y > x^2 - 4", "x^2 - y < 4"], ["y >= x^2 - 4", "y < x^2 - 4"]);
  states({ words: "5 adult tickets a and 3 child tickets c cost no more than 60 dollars.", given: { a: 5, c: 3, most: 60 }, show_as: "math",
    check: 'Inequality(P("a").mul(given.a).add(P("c").mul(given.c)), "<=", given.most)' }, ["5a + 3c <= 60", "3c + 5a <= 60", "60 >= 5a + 3c"], ["5a + 3c < 60", "3a + 5c <= 60"]);
});
test("whether a point fits an inequality", () => {
  const fits = (point) => worked('if Inequality(P("y"), "<=", P("x").mul(given.m).add(given.b)).has(' + point + ') { "yes" } else { "no" }', { m: 2, b: 1 });
  assert.equal(fits("Point(1, 3)"), "yes", "on the edge of ≤");
  assert.equal(fits("Point(1, 4)"), "no");
  assert.equal(fits("Point(-2, -5)"), "yes");
  assert.equal(fits('record("x", 0, "y", 2)'), "no");
  assert.equal(worked('if Inequality(P("y"), "<", P("x")).has(Point(1, 1)) { "yes" } else { "no" }'), "no", "the edge of < is left out");
  assert.equal(worked('if Inequality(P("x").mul(2), ">", 6).has(4) { "yes" } else { "no" }'), "yes");
  assert.match(value('Inequality(P("y"), "<", P("x")).has(3)').error, /Use a number for every variable/);
});
test("an inequality refuses what it cannot be", () => {
  assert.match(value('Inequality(P("y"), "=<", P("x"))').error, /Expected a comparison sign/);
  assert.match(value('Inequality(P("y"), "<")').error, /Use a left side, sign and right side/);
  assert.match(value('Inequality(1 / P("x"), "<", 2)').error, /Expected a polynomial with rational coefficients/);
  assert.match(value('Inequality(3, "<", 5)').error, /Use a relation in at least one variable/);
  // Solving is another thing: where works the numbers out, and is refused when it is handed two letters.
  assert.match(value('P("y").where("<=", P("x"))').error, /cannot combine polynomials in 'y' and 'x'/);
});

const FARE = { words: "A ride costs $3 a km for the first 5 km, and $2 a km after that.", given: { a: 3, b: 2, n: 5 }, show_as: "math",
  check: 'let x = P("x")\nPiecewise("C(x)", [x.mul(given.a), Interval(0, given.n, "[]")], [x.sub(given.n).mul(given.b).add(given.a * given.n), x.where(">", given.n)])' };

test("a rule in pieces matches as cases or in a line, with its pieces in any order", () => {
  states(FARE, ["C(x) = \\begin{cases} 3x & 0 \\le x \\le 5 \\\\ 2x + 5 & x > 5 \\end{cases}",
    "\\begin{cases} 2x + 5, & \\text{if } x > 5 \\\\ 3x, & \\text{if } 0 \\le x \\le 5 \\end{cases}",
    "C(x) = \\begin{cases} 3x & 0 \\le x \\le 5 \\\\ 5 + 2x & \\text{otherwise} \\end{cases}",
    "3x if 0 <= x <= 5; 2x + 5 if x > 5", "C(x) = 3x for 0 <= x <= 5; 2x + 5 for x > 5"],
    ["3x if 0 <= x < 5; 2x + 5 if x >= 5", "3x if 0 <= x <= 5; 2x + 15 if x > 5", "3x if 0 <= x <= 5", "3x otherwise; 2x + 5 otherwise", "3x if x > 5; 2x + 5 if 0 <= x <= 5",
      "\\begin{cases} 3x & 0 \\le x \\le 5 \\end{cases}"]);
  assert.equal(workedTex(FARE.check, FARE.given), "C(x) = \\begin{cases}3x & 0 \\le x \\le 5 \\\\ 2x + 5 & x > 5\\end{cases}");
});
test("a rule in pieces has a value at a number, and each number has one piece", () => {
  const at = (x) => value(FARE.check.replace("Piecewise(", "let f = Piecewise(") + "\nf.at(" + x + ")", FARE.given);
  assert.equal(at(4).formatted, "12");
  assert.equal(at(5).formatted, "15");
  assert.equal(at("13 / 2").formatted, "18");
  assert.match(at(-1).error, /No piece covers this value/);
  // A number for a piece, and the step of a jump.
  const jump = 'let x = P("x")\nlet f = Piecewise([x.add(given.up), x.where("<", given.at)], [given.flat, x.where(">=", given.at)])\n';
  states({ words: "f is x + 1 below 2 and 5 from 2 on.", given: { up: 1, at: 2, flat: 5 }, check: jump + "f", show_as: "math" }, ["\\begin{cases} x + 1 & x < 2 \\\\ 5 & x \\ge 2 \\end{cases}", "x + 1 if x < 2; 5 if x >= 2"], ["x + 1 if x <= 2; 5 if x > 2"]);
  assert.equal(worked(jump + "f.at(2)", { up: 1, at: 2, flat: 5 }), "5");
  assert.match(value('let x = P("x")\nPiecewise([x, x.where("<=", 2)], [5, x.where(">=", 2)])').error, /Two pieces overlap/);
  assert.match(value('let x = P("x")\nPiecewise([x, x.where("<", 2)])').error, /Piecewise takes its pieces, each a rule and where it holds/);
  assert.match(value('Piecewise([P("x"), 2], [5, 3])').error, /Give each piece an interval or solved inequality/);
});

/* ---------- angles: exact values, the angle back, and every angle that has one ---------- */

// The answers of this part and the next are math, so each is stated to be typeset.
const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);

test("sines, cosines and tangents of the usual angles are exact", () => {
  assert.equal(workedTex("sin(PI / 6)"), "\\frac{1}{2}");
  assert.equal(workedTex("cos(PI / 6)"), "\\frac{\\sqrt{3}}{2}");
  assert.equal(workedTex("tan(PI / 6)"), "\\frac{\\sqrt{3}}{3}");
  assert.equal(workedTex("sin(PI / 4)"), "\\frac{\\sqrt{2}}{2}");
  assert.equal(workedTex("tan(PI / 3)"), "\\sqrt{3}");
  assert.equal(worked("cos(PI)"), "-1");
  assert.equal(worked("sin(0)"), "0");
  // Every quarter of the circle, an angle past a full turn, and one below zero.
  assert.equal(worked("cos(PI * 2 / 3)"), "-1/2");
  assert.equal(worked("sin(PI * 7 / 6)"), "-1/2");
  assert.equal(worked("tan(PI * 5 / 4)"), "1");
  assert.equal(workedTex("cos(PI * 11 / 6)"), "\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("sin(PI * 13 / 6)"), "1/2");
  assert.equal(workedTex("sin(PI / -3)"), "-\\frac{\\sqrt{3}}{2}");
  assert.equal(workedTex("tan(PI * 2 / 3)"), "-\\sqrt{3}");
  // In degrees, which is the same angle.
  assert.equal(workedTex("degrees(30)"), "\\frac{\\pi}{6}");
  assert.equal(workedTex("cos(degrees(150))"), "-\\frac{\\sqrt{3}}{2}");
  assert.equal(workedTex("cos(150)"), "-\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("in_degrees(PI * 5 / 6)"), "150");
  assert.equal(worked("sec(PI / 3)"), "2");
  assert.equal(workedTex("csc(PI / 4)"), "\\sqrt{2}");
  assert.equal(workedTex("cot(PI / 6)"), "\\sqrt{3}");
});
test("angles from the sum, difference and half-angle formulas are exact too", () => {
  assert.equal(workedTex("sin(degrees(15))"), "\\frac{\\sqrt{6}}{4} - \\frac{\\sqrt{2}}{4}");
  assert.equal(workedTex("cos(degrees(15))"), "\\frac{\\sqrt{2}}{4} + \\frac{\\sqrt{6}}{4}");
  assert.equal(workedTex("tan(degrees(15))"), "2 - \\sqrt{3}");
  assert.equal(workedTex("cos(degrees(105))"), "\\frac{\\sqrt{2}}{4} - \\frac{\\sqrt{6}}{4}");
  assert.equal(workedTex("tan(PI * 5 / 12)"), "2 + \\sqrt{3}");
  assert.equal(workedTex("cos(PI / 8)"), "\\frac{\\sqrt{2 + \\sqrt{2}}}{2}");
  assert.equal(workedTex("sin(degrees(22.5))"), "\\frac{\\sqrt{2 - \\sqrt{2}}}{2}");
  assert.equal(workedTex("tan(PI / 8)"), "\\sqrt{2} - 1");
  assert.equal(workedTex("sin(degrees(18))"), "\\frac{\\sqrt{5}}{4} - \\frac{1}{4}");
  assert.equal(workedTex("cos(PI / 5)"), "\\frac{1}{4} + \\frac{\\sqrt{5}}{4}");
  assert.equal(workedTex("cos(degrees(18))"), "\\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}");
  assert.equal(workedTex("tan(degrees(36))"), "\\sqrt{5 - 2\\sqrt{5}}");
  assert.equal(workedTex("cos(degrees(7.5))"), "\\frac{\\sqrt{8 + 2\\sqrt{2} + 2\\sqrt{6}}}{4}");
  assert.equal(workedTex("cos(degrees(11.25))"), "\\frac{\\sqrt{2 + \\sqrt{2 + \\sqrt{2}}}}{2}");
  assert.equal(workedTex("sin(degrees(6))"), "\\frac{\\sqrt{30 - 6\\sqrt{5}}}{8} - \\frac{1}{8} - \\frac{\\sqrt{5}}{8}");
  // They are the numbers the formulas give: the engine proves each equal, not near.
  assert.equal(worked("sin(degrees(15)) == (sqrt(6) - sqrt(2)) / 4 && cos(degrees(105)) == (sqrt(2) - sqrt(6)) / 4"), "true");
  assert.equal(worked("let a = degrees(45)\nlet b = degrees(30)\nsin(degrees(75)) == sin(a) * cos(b) + cos(a) * sin(b)"), "true");
  assert.equal(worked("cos(PI / 8) == sqrt((1 + cos(PI / 4)) / 2)"), "true");
  assert.equal(worked("let a = degrees(18)\nsin(a * 2) == sin(a) * cos(a) * 2"), "true");
  assert.equal(worked("let a = degrees(3)\nsin(a) ^ 2 + cos(a) ^ 2"), "1");
});
test("every multiple of 3 degrees, and its halves, has the value the computer's decimals give", () => {
  const decimal = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x) };
  let seen = 0;
  for (let step = -120; step <= 600; step++) {
    const deg = step * 0.75;
    for (const name of Object.keys(decimal)) {
      // One over a sine with roots three deep is slow work: those three are tried at the multiples of 3 degrees.
      if (step % 4 !== 0 && ["sec", "csc", "cot"].includes(name)) { continue; }
      const got = value(`rounded(${name}(${step * 3} / 4), 1e-12)`), want = decimal[name](deg * Math.PI / 180);
      if (!got.ok) { assert.match(got.error, /is undefined/, name + " " + deg); assert.ok(Math.abs(want) > 1e9, name + " " + deg); continue; }
      const [top, bottom = 1] = got.formatted.split("/").map(Number), mine = top / bottom;
      assert.ok(Math.abs(mine - want) <= 1e-9 * Math.max(1, Math.abs(want)), name + " of " + deg + "° is " + mine + ", not " + want);
      seen += 1;
    }
  }
  assert.ok(seen > 2600, String(seen));
});
test("an angle with no exact value kept, or none at all, is refused with what to do", () => {
  assert.match(value("sin(PI / 7)").error, /exact trig needs a multiple of 3\/4°, got 180\/7°/);
  assert.match(value("cos(degrees(20))").error, /exact trig needs a multiple of 3\/4°, got 20°/);
  assert.match(value("tan(PI / 2)").error, /tan\(90°\) is undefined/);
  assert.match(value("cot(0)").error, /cot\(0°\) is undefined/);
  assert.match(value("sec(degrees(270))").error, /sec\(270°\) is undefined/);
  // A decimal is rounded to the place the problem asks for.
  assert.equal(worked("rounded(sin(1), 0.001)"), "17/1000");
});
test("the angle back from a sine, a cosine or a tangent is proved, or refused", () => {
  assert.equal(workedTex("asin(1 / 2)"), "\\frac{\\pi}{6}");
  assert.equal(workedTex("asin(sqrt(3) / -2)"), "-\\frac{\\pi}{3}");
  assert.equal(workedTex("acos(sqrt(2) / -2)"), "\\frac{3\\pi}{4}");
  assert.equal(workedTex("acos(0)"), "\\frac{\\pi}{2}");
  assert.equal(workedTex("atan(-sqrt(3))"), "-\\frac{\\pi}{3}");
  assert.equal(workedTex("atan(1)"), "\\frac{\\pi}{4}");
  assert.equal(workedTex("asin((sqrt(6) - sqrt(2)) / 4)"), "\\frac{\\pi}{12}");
  assert.equal(workedTex("acos(sqrt(2 + sqrt(2)) / 2)"), "\\frac{\\pi}{8}");
  assert.equal(workedTex("atan(2 - sqrt(3))"), "\\frac{\\pi}{12}");
  assert.equal(worked("in_degrees(acos(-1 / 2))"), "120");
  assert.equal(worked("in_degrees(asin((sqrt(5) - 1) / 4))"), "18");
  assert.match(value("asin(1 / 5)").error, /asin\(1\/5\) is not a supported exact angle/);
  assert.match(value("atan(2)").error, /atan\(2\) is not a supported exact angle/);
  // A number a hair from a real sine is not that angle: 0.5000001 is not the sine of 30°.
  assert.match(value("asin(5000001 / 10000000)").error, /is not a supported exact angle/);
});
test("each inverse gives back every angle of its own stretch", () => {
  for (let step = -120; step <= 240; step++) {
    const angle = "degrees(" + step * 3 + " / 4)", deg = step * 0.75;
    if (deg >= -90 && deg <= 90) { assert.equal(worked("let a = " + angle + "\nasin(sin(a)) == a"), "true", "asin " + deg); }
    if (deg >= 0 && deg <= 180) { assert.equal(worked("let a = " + angle + "\nacos(cos(a)) == a"), "true", "acos " + deg); }
    if (deg > -90 && deg < 90) { assert.equal(worked("let a = " + angle + "\natan(tan(a)) == a"), "true", "atan " + deg); }
  }
});
test("the solutions of a trigonometric equation in a stretch", () => {
  const turn = "Solve for 0 ≤ x < 2π.";
  mathStates({ words: "2 sin x - 1 = 0. " + turn, check: "asin.all(1 / 2).within(0, PI * 2)" }, ["\\frac{\\pi}{6}, \\frac{5\\pi}{6}", "π/6, 5π/6", "\\frac{5\\pi}{6}, \\frac{\\pi}{6}"], ["\\frac{\\pi}{6}", "\\frac{\\pi}{6}, \\frac{7\\pi}{6}", "30, 150"]);
  mathStates({ words: "2 cos x + √3 = 0. " + turn, given: { n: 3 }, check: "acos.all(sqrt(given.n) / -2).within(0, PI * 2)" }, ["\\frac{5\\pi}{6}, \\frac{7\\pi}{6}"], ["\\frac{\\pi}{6}, \\frac{11\\pi}{6}"]);
  mathStates({ words: "tan x = 1. " + turn, check: "atan.all(1).within(0, PI * 2)" }, ["\\frac{\\pi}{4}, \\frac{5\\pi}{4}"], ["\\frac{\\pi}{4}"]);
  // sin 2x = 1/2 has four, and a quadratic in sin x has the angles of each of its roots.
  mathStates({ words: "sin 2x = 1/2. " + turn, check: "asin.all(1 / 2).div(2).within(0, PI * 2)" }, ["\\frac{\\pi}{12}, \\frac{5\\pi}{12}, \\frac{13\\pi}{12}, \\frac{17\\pi}{12}"], ["\\frac{\\pi}{12}, \\frac{5\\pi}{12}"]);
  mathStates({ words: "2 sin^2 x - sin x - 1 = 0. " + turn, check: "asin.all(P(2, -1, -1).roots()).within(0, PI * 2)" }, ["\\frac{\\pi}{2}, \\frac{7\\pi}{6}, \\frac{11\\pi}{6}"], ["\\frac{\\pi}{2}, \\frac{\\pi}{6}, \\frac{5\\pi}{6}"]);
  mathStates({ words: "cos(x - π/4) = 1/2 for 0 ≤ x < 2π", given: { n: 4 }, check: "acos.all(1 / 2).add(PI / given.n).within(0, PI * 2)" }, ["\\frac{7\\pi}{12}, \\frac{23\\pi}{12}"], ["\\frac{\\pi}{12}, \\frac{7\\pi}{12}"]);
  // The stretch takes in its low end and not its high one, unless it is told otherwise.
  assert.equal(workedTex("asin.all(0).within(0, PI * 2)"), "0, \\pi");
  assert.equal(workedTex('asin.all(0).within(0, PI * 2, "[]")'), "0, \\pi, 2\\pi");
  assert.equal(workedTex('asin.all(0).within(0, PI * 2, "()")'), "\\pi");
  assert.equal(workedTex("acos.all(1 / 2).within(-PI, PI)"), "-\\frac{\\pi}{3}, \\frac{\\pi}{3}");
  assert.equal(worked("asin.all(1 / 2).inDegrees().within(0, 360)"), "30, 150");
  assert.equal(worked("acos.all(-1 / 2).inDegrees().within(-180, 180)"), "-120, 120");
  // Each one found is a solution: put back, it gives the number asked for.
  assert.equal(worked('let xs = asin.all(1 / 2).div(2).within(0, PI * 2)\nlen(filter(xs, "x", sin(x * 2) == 1 / 2)) == len(xs)'), "true");
  assert.match(value("asin.all(1 / 2).within(0)").error, /'\.within' called with 2 argument\(s\)/);
  assert.match(value("asin.all(1 / 2).within(0, PI * 100000)").error, /More than 1000 solutions in this interval/);
});
test("every solution, with a whole number k, matches as the set of numbers it is", () => {
  mathStates({ words: "Find every solution of 2 sin x - 1 = 0.", check: "asin.all(1 / 2)" }, ["\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "x = \\frac{5\\pi}{6} + 2\\pi n, x = \\frac{\\pi}{6} + 2n\\pi", "\\frac{\\pi}{6} + 2k\\pi, \\frac{5\\pi}{6} + 2k\\pi, k \\in \\mathbb{Z}",
      "π/6 + 2πk, 5π/6 + 2πk", "2\\pi k + \\frac{\\pi}{6}, 2\\pi k + \\frac{5\\pi}{6}", "\\frac{13\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi + 12\\pi k}{6}, \\frac{5\\pi + 12\\pi k}{6}",
      "\\frac{\\pi}{6} - 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 4\\pi k, \\frac{13\\pi}{6} + 4\\pi k, \\frac{5\\pi}{6} + 2\\pi k",
      "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k \\text{ for any integer } k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k, \\text{where k is a whole number}"],
    ["\\frac{\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + \\pi k, \\frac{5\\pi}{6} + \\pi k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{7\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6}, \\frac{5\\pi}{6}",
      "\\frac{2\\pi}{12} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 2\\pi k^2,\\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi n + k", "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k"]);
  // Two families that are one are stated either way, and ± is two.
  mathStates({ words: "Find every solution of cos x = 0.", check: "acos.all(0)" }, ["\\frac{\\pi}{2} + \\pi k", "\\frac{\\pi}{2} + 2\\pi k, \\frac{3\\pi}{2} + 2\\pi k", "\\pm \\frac{\\pi}{2} + 2\\pi k", "\\frac{\\pi}{2} + k\\pi", "\\frac{(2k + 1)\\pi}{2}"], ["\\frac{\\pi}{2} + 2\\pi k", "\\pi k"]);
  mathStates({ words: "Find every solution of 2 cos x = 1.", check: "acos.all(1 / 2)" }, ["\\pm \\frac{\\pi}{3} + 2\\pi k", "\\frac{\\pi}{3} + 2\\pi k, \\frac{5\\pi}{3} + 2\\pi k", "\\frac{\\pi}{3} + 2\\pi k, -\\frac{\\pi}{3} + 2\\pi k"], ["\\frac{\\pi}{3} + 2\\pi k", "\\pm \\frac{\\pi}{3} + \\pi k"]);
  mathStates({ words: "Find every solution of tan x = 1.", check: "atan.all(1)" }, ["\\frac{\\pi}{4} + \\pi k", "\\frac{\\pi}{4} + 2\\pi k, \\frac{5\\pi}{4} + 2\\pi k"], ["\\frac{\\pi}{4} + 2\\pi k"]);
  mathStates({ words: "Find every solution of sin x = 0.", check: "asin.all(0)" }, ["\\pi k", "k\\pi", "x = n\\pi"], ["2\\pi k", "0 + \\pi k", "\\frac{\\pi k}{2}"]);
  mathStates({ words: "Find every solution of sin 2x = 1/2.", check: "asin.all(1 / 2).div(2)" }, ["\\frac{\\pi}{12} + \\pi k, \\frac{5\\pi}{12} + \\pi k"], ["\\frac{\\pi}{12} + 2\\pi k, \\frac{5\\pi}{12} + 2\\pi k"]);
  // It is written with the fewest starts and the shortest step that say it, with the letter asked for.
  assert.equal(workedTex("asin.all(1 / 2)"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
  assert.equal(workedTex("acos.all(0)"), "\\frac{\\pi}{2} + \\pi k");
  assert.equal(workedTex("asin.all([1 / 2, -1 / 2])"), "\\frac{\\pi}{6} + \\pi k, \\frac{5\\pi}{6} + \\pi k");
  assert.equal(workedTex("acos.all(0).div(2)"), "\\frac{\\pi}{4} + \\frac{\\pi}{2}k");
  assert.equal(workedTex('asin.all(1 / 2).letter("n")'), "\\frac{\\pi}{6} + 2\\pi n, \\frac{5\\pi}{6} + 2\\pi n");
  assert.equal(workedTex("atan.all(1).and(atan.all(-1))"), "\\frac{\\pi}{4} + \\frac{\\pi}{2}k");
  assert.equal(workedTex("asin.all(1 / 2).mul(-1).add(PI)"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
});
test("every solution in degrees says so, and a start and a step can be given outright", () => {
  mathStates({ words: "Find every solution of 2 sin x - 1 = 0, in degrees.", check: "asin.all(1 / 2).inDegrees()" }, ["30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k", "30° + 360°k, 150° + 360°k", "360^\\circ k + 30^\\circ, 150^\\circ + 360^\\circ k", "x = 30° + 360°n, x = 150° + 360°n"],
    ["30 + 360k, 150 + 360k", "30° + 180°k, 150° + 180°k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k"]);
  mathStates({ words: "Starts at 30°, every 360°; and at 150°", given: { a: 30, b: 150, turn: 360 }, check: 'Every(given.a, given.turn, "°").and(Every(given.b, given.turn, "°"))' }, ["30° + 360°k, 150° + 360°k"], ["30° + 360°k"]);
  assert.equal(workedTex("asin.all(1 / 2).inDegrees()"), "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k");
  assert.equal(workedTex("atan.all(1).inDegrees()"), "45^\\circ + 180^\\circ k");
  assert.equal(workedTex("Every(1, 1)"), "k");
  assert.equal(workedTex("Every(1 / 2, 2).and(Every(3 / 2, 2))"), "\\frac{1}{2} + k");
  assert.match(value("Every(1, 0)").error, /Every takes a step that is not zero/);
  assert.match(value("Every(1)").error, /'Every' called with 1 argument\(s\)/);
  assert.match(value("Every(0, 1).and(Every(0, PI))").error, /These steps do not fit together/);
  assert.match(value('Every(0, 1).and(Every(0, 1, "°"))').error, /both in degrees or both in radians/);
});
test("a vector from its length and its angle has exact components", () => {
  states({ words: "Length 8, 60° above the x-axis", given: { length: 8, angle: 60 }, check: "let a = degrees(given.angle)\nVector(cos(a) * given.length, sin(a) * given.length)", show_as: "math" },
    ["\\langle 4, 4\\sqrt{3} \\rangle", "⟨4, 4√3⟩"], ["\\langle 4\\sqrt{3}, 4 \\rangle", "\\langle 4, 6.93 \\rangle"]);
  states({ words: "Length 10, at 225°", given: { length: 10, angle: 225 }, check: "let a = degrees(given.angle)\nVector(cos(a) * given.length, sin(a) * given.length)", show_as: "math" },
    ["\\langle -5\\sqrt{2}, -5\\sqrt{2} \\rangle"], ["\\langle 5\\sqrt{2}, 5\\sqrt{2} \\rangle"]);
});

/* ---------- polynomials: dividing, repeated roots, parts, turning points, limits, and how one is stated ---------- */

const DIVIDE = { words: "Divide x^3 - x - 1 by x - 2.", given: { a: 1, b: 0, c: -1, d: -1, r: 2 }, check: "P(given.a, given.b, given.c, given.d).dividedBy(P(1, -given.r))" };

test("one polynomial is divided by another, with what is left", () => {
  assert.equal(worked("P(1, 0, -1, -1).quotient(P(1, -2))"), "x^2 + 2x + 3");
  assert.equal(worked("P(1, 0, -1, -1).remainder(P(1, -2))"), "5");
  assert.equal(workedTex("P(1, 0, -1, -1).dividedBy(P(1, -2))"), "x^{2} + 2x + 3 + \\frac{5}{x - 2}");
  assert.equal(workedTex("P(1, -5, 1).dividedBy(P(1, 1))"), "x - 6 + \\frac{7}{x + 1}");
  assert.equal(workedTex("P(1, -5, -13).dividedBy(P(1, 1))"), "x - 6 - \\frac{7}{x + 1}");
  assert.equal(workedTex("P(2, 3, -1).dividedBy(P(2, -1))"), "x + 2 + \\frac{1}{2x - 1}");
  // Fractions on the way are kept exact.
  assert.equal(worked("P(1, 0, 0, 0).remainder(P(2, 1))"), "-1/8");
  // By a divisor of degree 2 or more, the remainder is a polynomial.
  assert.equal(worked("P(1, 0, 2, -1, 4).quotient(P(1, 0, 1))"), "x^2 + 1");
  assert.equal(worked("P(1, 0, 2, -1, 4).remainder(P(1, 0, 1))"), "-x + 3");
  assert.equal(workedTex("P(1, 0, 2, -1, 4).dividedBy(P(1, 0, 1))"), "x^{2} + 1 - \\frac{x - 3}{x^{2} + 1}");
  // Where it goes in exactly there is the quotient alone, and where nothing goes in, the fraction alone.
  assert.equal(worked("P(1, 0, -4).dividedBy(P(1, -2))"), "x + 2");
  assert.equal(worked("P(1, 0, -4).remainder(P(1, -2))"), "0");
  assert.equal(workedTex("P(1, 1).dividedBy(P(1, 0, 1))"), "\\frac{x + 1}{x^2 + 1}");
  // The remainder theorem: what is left on dividing by x − a is the value at a.
  assert.equal(worked("let p = P(2, -3, 0, 7)\np.remainder(P(1, -4)) - p.at(4)"), "0");
  assert.match(value('let x = P("x")\nlet y = P("y")\n(x * y).quotient(x + y)').error, /Use a polynomial in one variable/);
  assert.match(value("P(1, 2).quotient(0)").error, /division by zero/);
});
test("a division is stated as its quotient and one fraction, or with an R", () => {
  mathStates(DIVIDE,
    [["x^2 + 2x + 3 + \\frac{5}{x - 2}", "math"], ["x^2+2x+3+\\dfrac{5}{x-2}", "math"], ["\\frac{5}{x - 2} + x^2 + 2x + 3", "math"], ["3 + 2x + x^2 + \\frac{5}{x - 2}", "math"],
      ["x^2 + 2x + 3 - \\frac{5}{2 - x}", "math"], ["x^2 + 2x + 3 + \\frac{10}{2x - 4}", "math"], "x^2 + 2x + 3 R 5", ["x^2 + 2x + 3 \\text{ R } 5", "math"], "x^2 + 2x + 3, remainder 5"],
    [["\\frac{x^3 - x - 1}{x - 2}", "math"], ["x^2 + 2x + \\frac{3x - 1}{x - 2}", "math"], ["x^2 + 2x + 3", "math"], ["x^2 + 2x + 3 + \\frac{5}{x + 2}", "math"],
      ["x^2 + 2x + 3 + \\frac{4}{x - 2}", "math"], ["x^2 + x + x + 3 + \\frac{5}{x - 2}", "math"], "x^2 + 2x + 3 R 4", "x^2 + 2x R 5", ["x^2 + 2x + 3 + -\\frac{5}{2 - x}", "math"]]);
  // What is left may be put in lowest terms, where the divisor and it share a factor.
  mathStates({ words: "Divide x^2 + 3x + 2 by x^2 - 1.", given: { a: 3, b: 2, c: 1 }, check: "P(1, given.a, given.b).dividedBy(P(1, 0, -given.c))" },
    [["1 + \\frac{3x + 3}{x^2 - 1}", "math"], ["1 + \\frac{3}{x - 1}", "math"]], [["\\frac{x + 2}{x - 1}", "math"]]);
  assert.match(run({ ...DIVIDE, answer: "x^2 + 2x + 3", show_as: "math" }), /The pack states x\^2 \+ 2x \+ 3 but check gives x\^\{2\} \+ 2x \+ 3 \+ \\frac\{5\}\{x - 2\}/);
});
test("a factor or a root that repeats is found with its count", () => {
  assert.equal(worked("P(1, -3, 0, 4).factored()"), "(x - 2)^2(x + 1)");
  assert.equal(worked("P(1, -3, 0, 4).roots()"), "-1, 2");
  assert.equal(worked("P(1, -3, 0, 4).multiplicity(2)"), "2");
  assert.equal(worked("P(1, -3, 0, 4).multiplicity(-1)"), "1");
  assert.equal(worked("P(1, -3, 0, 4).multiplicity(5)"), "0");
  assert.equal(worked("P(1, -6, 12, -8).roots()"), "2");
  assert.equal(worked("P(1, -6, 12, -8).multiplicity(2)"), "3");
  // A factor with no root that is a fraction repeats too: it is found from what the polynomial shares with its derivative.
  assert.equal(worked("P(1, 0, 2, 0, 1).factored()"), "(x^2 + 1)^2");
  assert.equal(worked("P(6, 0, 12, 0, 6, 0).factored()"), "6x(x^2 + 1)^2");
  assert.equal(worked("P(1, 0, -4, 0, 4).factored()"), "(x^2 - 2)^2");
  assert.equal(workedTex("P(1, 0, -4, 0, 4).roots()"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("P(1, 0, -4, 0, 4).multiplicity(sqrt(2))"), "2");
  assert.equal(worked("P(1, 0, 2, 0, 1).complexRoots()"), "-i, i");
  assert.equal(worked("P(1, 0, 2, 0, 1).multiplicity(I)"), "2");
  assert.equal(worked("(P(1, 2, 1) * P(1, 0, -2)).pow(2).factored()"), "(x + 1)^4(x^2 - 2)^2");
  // Factors that repeat a different number of times are told apart by that, whatever their degree.
  assert.equal(workedTex("(P(1, 0, 3) * P(1, 0, -2).pow(2)).roots()"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("(P(1, 0, 3) * P(1, 0, -2).pow(2)).factored()"), "(x^2 - 2)^2(x^2 + 3)");
  // And two that repeat as often as each other are told apart by factoring what is left completely.
  assert.equal(workedTex("(P(1, 0, 3) * P(1, 0, -2)).roots()"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("(P(1, 0, 3) * P(1, 0, -2)).factored()"), "(x^2 - 2)(x^2 + 3)");
  // A factoring is stated with its brackets in any order, the terms inside either way round and either sign in front,
  // and it is still the factors: none multiplied out, none written twice where its power goes.
  mathStates({ words: "Factor x^4 + 6x^2 + 9.", given: { b: 6, c: 9 }, check: "P(1, 0, given.b, 0, given.c).factored()" },
    ["(x^2 + 3)^2", "(3 + x^2)^2", "(x^2 + 3)^{2}"], ["(x^2 + 3)(x^2 + 3)", "x^4 + 6x^2 + 9", "(x^2 + 3)^3"]);
  mathStates({ words: "Factor x^2 - 4.", given: { c: 4 }, check: "P(1, 0, -given.c).factored()" },
    ["(x - 2)(x + 2)", "(2 + x)(x - 2)", "-(2 - x)(x + 2)"], ["x^2 - 4", "(x - 2)(x + 3)", "1(x - 2)(x + 2)", "(2 - x)(x + 2)"]);
  mathStates({ words: "Factor 4 - x^2.", given: { c: 4 }, check: "P(-1, 0, given.c).factored()" }, ["(2 - x)(2 + x)", "-(x - 2)(x + 2)"], ["(x - 2)(x + 2)"]);
  mathStates({ words: "Factor 2x^2 - 8.", given: { a: 2, c: 8 }, check: "P(given.a, 0, -given.c).factored()" },
    ["2(x - 2)(x + 2)", "(x + 2) \\cdot 2(x - 2)"], ["2(x^2 - 4)", "(2x - 4)(x + 2)", "2 \\cdot 1(x - 2)(x + 2)"]);
  mathStates({ words: "Factor 6x^5 + 12x^3 + 6x.", given: { a: 6, b: 12 }, check: "P(given.a, 0, given.b, 0, given.a, 0).factored()" },
    ["6x(x^2 + 1)^2", "6x(1 + x^2)^2", "6(x^2 + 1)^2 x"], ["6x(x^2 + 1)(x^2 + 1)", "x(x^2 + 1)^2", "2 \\cdot 3x(x^2 + 1)^2"]);
  mathStates({ words: "Factor x^2/2 - x/2.", given: { d: 2 }, check: "P(1 / given.d, -1 / given.d, 0).factored()" },
    ["\\frac{1}{2}x(x - 1)", "\\frac{x(x - 1)}{2}", "0.5x(x - 1)", "\\frac{(x - 1)x}{2}"], ["\\frac{2x(x - 1)}{4}", "\\frac{x^2 - x}{2}", "\\frac{x(x - 1)}{1}", "\\frac{x(x + 1)}{2}"]);
  // What factored before factors as it did.
  assert.equal(worked("P(2, 0, -8).factored()"), "2(x + 2)(x - 2)");
  assert.equal(worked("P(-1, 0, 4).factored()"), "-(x - 2)(x + 2)");
  assert.equal(worked("P(4, 4, 1).factored()"), "(2x + 1)^2");
  assert.equal(worked("(P(1, 0, 0, 0) * P(1, -1)).factored()"), "x^3(x - 1)");
  assert.equal(workedTex("P(1 / 2, 0, -2).factored()"), "\\frac{1}{2}(x + 2)(x - 2)");
  assert.match(value('let x = P("x")\nlet y = P("y")\n(x * y).multiplicity(1)').error, /Use a polynomial in one variable/);
});
test("a polynomial is factored completely, whatever its degree and with no root that is a fraction", () => {
  const factored = (code) => worked(`${code}.factored()`);
  // Quadratics in x^2, a sum of two fourth powers, and ones with no real root at all.
  assert.equal(factored("P(1, 0, 5, 0, 4)"), "(x^2 + 1)(x^2 + 4)");
  assert.equal(factored("P(1, 0, 0, 0, 4)"), "(x^2 - 2x + 2)(x^2 + 2x + 2)");
  assert.equal(factored("P(4, 0, 0, 0, 1)"), "(2x^2 - 2x + 1)(2x^2 + 2x + 1)");
  assert.equal(factored("P(1, 0, 1, 0, 1)"), "(x^2 - x + 1)(x^2 + x + 1)");
  // Differences of powers, taken all the way down.
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, -1)"), "(x - 1)(x + 1)(x^2 - x + 1)(x^2 + x + 1)");
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, -64)"), "(x - 2)(x + 2)(x^2 - 2x + 4)(x^2 + 2x + 4)");
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, 0, 0, -256)"), "(x - 2)(x + 2)(x^2 + 4)(x^4 + 16)");
  assert.equal(factored("P(1, 0, 0, 0, 1, 0, 0, 0, 1)"), "(x^2 - x + 1)(x^2 + x + 1)(x^4 - x^2 + 1)");
  // A number in front, a fraction in front, first numbers other than 1, and a factor that repeats.
  assert.equal(factored("(P(6, 0, 6, 0, 6) * P(1, 0, -1, 1))"), "6(x^2 - x + 1)(x^2 + x + 1)(x^3 - x + 1)");
  assert.equal(workedTex("P(1 / 2, 0, 5 / 2, 0, 2).factored()"), "\\frac{1}{2}(x^2 + 1)(x^2 + 4)");
  assert.equal(factored("(P(2, 3, 5) * P(3, -1, 4) * P(1, 0, 0, 2))"), "(3x^2 - x + 4)(2x^2 + 3x + 5)(x^3 + 2)");
  assert.equal(factored("P(6, 0, 12, 0, 6, 0)"), "6x(x^2 + 1)^2");
  // What cannot be factored stays whole, and that is known: these two factor modulo every prime there is.
  assert.equal(factored("P(1, 0, -10, 0, 1)"), "x^4 - 10x^2 + 1");
  assert.equal(factored("P(1, 0, 0, 0, 1)"), "x^4 + 1");
  assert.equal(factored("P(1, 1, 1, 1, 1)"), "x^4 + x^3 + x^2 + x + 1");
  assert.equal(factored("(P(1, 0, -1).pow(4) * P(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1))").split("(").length, 5);
  // The stated one is the factors in any order, and not a factoring left part of the way.
  mathStates({ words: "x^4 + 5x^2 + 4 factored", given: { b: 5, c: 4 }, check: "P(1, 0, given.b, 0, given.c).factored()" },
    [["(x^2 + 1)(x^2 + 4)", "math"], ["(x^2 + 4)(x^2 + 1)", "math"], ["(4 + x^2)(1 + x^2)", "math"]], [["x^4 + 5x^2 + 4", "math"], ["(x^2 + 2)^2", "math"], ["(x^2 + 1)(x^2 + 5)", "math"]]);
  mathStates({ words: "x^6 - 64 factored", given: { c: 64 }, check: "P(1, 0, 0, 0, 0, 0, -given.c).factored()" },
    [["(x - 2)(x + 2)(x^2 + 2x + 4)(x^2 - 2x + 4)", "math"]], [["(x^3 - 8)(x^3 + 8)", "math"], ["(x - 2)(x^2 + 2x + 4)(x^3 + 8)", "math"], ["(x^2 - 4)(x^4 + 4x^2 + 16)", "math"]]);
  assert.match(value("P(0).factored()").error, /Factor a polynomial with a letter in it/);
  assert.match(value('P(1, 0, -5).factored("all")').error, /Use gcf, common, reals or complex when choosing a factorization/);
});
test("a polynomial in several letters is factored: what the terms share, squares, trinomials, cubes and grouping", () => {
  const xy = 'let x = P("x")\nlet y = P("y")\nlet z = P("z")\nlet a = P("a")\nlet b = P("b")\nlet c = P("c")\n';
  const factored = (code) => worked(`${xy}(${code}).factored()`);
  assert.equal(factored("12 * x ^ 2 * y + 18 * x * y ^ 2"), "6xy(2x + 3y)");
  assert.equal(factored("15 * a ^ 2 * b - 10 * a * b ^ 2 + 5 * a * b"), "5ab(3a - 2b + 1)");
  assert.equal(factored("x ^ 2 - 9 * y ^ 2"), "(x + 3y)(x - 3y)");
  assert.equal(factored("x ^ 4 - y ^ 4"), "(x - y)(x + y)(x^2 + y^2)");
  assert.equal(factored("x ^ 3 * y - x * y ^ 3"), "xy(x + y)(x - y)");
  assert.equal(factored("x ^ 2 + 5 * x * y + 6 * y ^ 2"), "(x + 3y)(x + 2y)");
  assert.equal(factored("6 * x ^ 2 + 7 * x * y - 3 * y ^ 2"), "(2x + 3y)(3x - y)");
  assert.equal(factored("4 * x ^ 2 - 12 * x * y + 9 * y ^ 2"), "(2x - 3y)^2");
  assert.equal(factored("x ^ 3 + y ^ 3"), "(x + y)(x^2 - xy + y^2)");
  assert.equal(factored("8 * x ^ 3 + 27 * y ^ 3"), "(2x + 3y)(4x^2 - 6xy + 9y^2)");
  assert.equal(factored("x ^ 3 - 8 * y ^ 3"), "(x - 2y)(x^2 + 2xy + 4y^2)");
  // Grouping, with two letters and with four.
  assert.equal(factored("a * x + a * y + b * x + b * y"), "(a + b)(x + y)");
  assert.equal(factored("a * b + a * 3 - b * 2 - 6"), "(a - 2)(b + 3)");
  assert.equal(factored("x ^ 2 * y - y * 4 + x ^ 2 - 4"), "(x + 2)(x - 2)(y + 1)");
  assert.equal(factored("x ^ 2 - y ^ 2 - x * 4 + 4"), "(x - y - 2)(x + y - 2)");
  assert.equal(factored("a ^ 2 - b ^ 2 + b * c * 2 - c ^ 2"), "(a + b - c)(a - b + c)");
  assert.equal(factored("x ^ 3 + y ^ 3 + z ^ 3 - x * y * z * 3"), "(x + y + z)(x^2 - xy - xz + y^2 - yz + z^2)");
  // A factor that repeats, a minus in front, a fraction in front, and one that cannot be factored.
  assert.equal(factored("(x - y) ^ 3 * (x + y * 2) * -4"), "-4(x - y)^3(x + 2y)");
  assert.equal(workedTex(`${xy}((x ^ 2 * y ^ 2 - 1) / 2).factored()`), "\\frac{1}{2}(xy + 1)(xy - 1)");
  assert.equal(factored("x ^ 2 + y ^ 2"), "x^2 + y^2");
  assert.equal(factored("(x ^ 2 - y) * (x + y ^ 2)"), "(x^2 - y)(y^2 + x)");
  // Letters that always come together are taken as one, so many letters are no harder than two.
  assert.equal(factored("x ^ 2 * y ^ 2 * 9 - a ^ 2 * b ^ 2 * 16"), "-(4ab - 3xy)(4ab + 3xy)");
  assert.equal(factored("a ^ 2 * b ^ 2 + a * b * c * z * 2 + c ^ 2 * z ^ 2"), "(ab + cz)^2");
  assert.equal(factored("x ^ 4 * y ^ 2 - z ^ 6"), "(x^2y + z^3)(x^2y - z^3)");
  assert.equal(factored("a ^ 2 * x + a ^ 2 * y - b ^ 2 * x - b ^ 2 * y"), "(a + b)(a - b)(x + y)");
  assert.equal(factored("a * x + a * y + b * x + b * y + c * x + c * y"), "(a + b + c)(x + y)");
  // Stated with its brackets in any order, the terms in each either way round, and either sign in front.
  const gcf = { words: "12x^2y + 18xy^2 factored", given: { a: 12, b: 18 }, check: 'let x = P("x")\nlet y = P("y")\n(x ^ 2 * y * given.a + x * y ^ 2 * given.b).factored()' };
  mathStates(gcf, [["6xy(2x + 3y)", "math"], ["6yx(3y + 2x)", "math"], ["(2x + 3y)6xy", "math"], ["-6xy(-2x - 3y)", "math"]],
    [["xy(12x + 18y)", "math"], ["6x(2xy + 3y^2)", "math"], ["3xy(4x + 6y)", "math"], ["12x^2y + 18xy^2", "math"], ["6xy(3x + 2y)", "math"]]);
  const squares = { words: "x^4 - y^4 factored", given: { n: 4 }, check: 'let x = P("x")\nlet y = P("y")\n(x ^ given.n - y ^ given.n).factored()' };
  mathStates(squares, [["(x - y)(x + y)(x^2 + y^2)", "math"], ["(y^2 + x^2)(y + x)(x - y)", "math"], ["-(y - x)(x + y)(x^2 + y^2)", "math"]],
    [["(x^2 - y^2)(x^2 + y^2)", "math"], ["(y^2 + x^2)(y + x)(y - x)", "math"], ["(x - y)^2(x^2 + y^2)", "math"]]);
  const grouped = { words: "ax + ay + bx + by factored", given: { n: 1 }, check: 'let a = P("a")\nlet b = P("b")\nlet x = P("x")\nlet y = P("y")\n((a * x + a * y + b * x + b * y) * given.n).factored()' };
  mathStates(grouped, [["(a + b)(x + y)", "math"], ["(y + x)(b + a)", "math"]], [["a(x + y) + b(x + y)", "math"], ["x(a + b) + y(a + b)", "math"]]);
  const cubed = { words: "-4(x - y)^3(x + 2y)", given: { n: 4 }, check: 'let x = P("x")\nlet y = P("y")\n((x - y) ^ 3 * (x + y * 2) * -given.n).factored()' };
  mathStates(cubed, [["-4(x - y)^3(x + 2y)", "math"], ["4(y - x)^3(x + 2y)", "math"], ["4(x + 2y)(y - x)^3", "math"]], [["-4(y - x)^3(x + 2y)", "math"], ["-4(x - y)^2(x - y)(x + 2y)", "math"]]);
});
test("only what every term shares is taken out when that is what is asked", () => {
  const xy = 'let x = P("x")\nlet y = P("y")\n';
  assert.equal(worked(xy + '(x ^ 3 * 4 - x * 16).factored("gcf")'), "4x(x^2 - 4)");
  assert.equal(worked(xy + '(x ^ 2 * y * -12 - x * y ^ 2 * 18).factored("gcf")'), "-6xy(2x + 3y)");
  assert.equal(worked(xy + '(x ^ 2 * 6).factored("gcf")'), "6x^2");
  assert.equal(worked(xy + '(x ^ 2 + 1).factored("gcf")'), "x^2 + 1");
  assert.equal(workedTex(xy + '(x ^ 2 / 2 + x / 4).factored("gcf")'), "\\frac{1}{4}x(2x + 1)");
  mathStates({ words: "4x^3 - 16x with its greatest common factor taken out", given: { a: 4, b: 16 }, check: 'let x = P("x")\n(x ^ 3 * given.a - x * given.b).factored("gcf")' },
    [["4x(x^2 - 4)", "math"], ["4x(-4 + x^2)", "math"], ["-4x(4 - x^2)", "math"]], [["4x(x - 2)(x + 2)", "math"], ["x(4x^2 - 16)", "math"], ["4(x^3 - 4x)", "math"], ["4x^3 - 16x", "math"]]);
});
test("roots are found from the complete factoring: a root of a root, any root, and none from a factor that is never zero", () => {
  assert.equal(workedTex("P(1, 0, -5, 0, 6).roots()"), "-\\sqrt{3}, -\\sqrt{2}, \\sqrt{2}, \\sqrt{3}");
  assert.equal(worked("P(1, 0, 5, 0, 4).complexRoots()"), "-2i, -i, i, 2i");
  assert.equal(workedTex("P(1, -1, 0, -2, 2).roots()"), "1, \\sqrt[3]{2}");
  assert.equal(workedTex("P(1, 0, 0, 0, -5, 0, 0, 0, 6).roots()"), "-\\sqrt[4]{3}, -\\sqrt[4]{2}, \\sqrt[4]{2}, \\sqrt[4]{3}");
  // A root of a number with a root in it comes out as a sum of roots where it does, and is left as it is where it does not.
  assert.equal(workedTex("P(1, 0, -10, 0, 1).roots()"), "-\\sqrt{2} - \\sqrt{3}, \\sqrt{2} - \\sqrt{3}, \\sqrt{3} - \\sqrt{2}, \\sqrt{2} + \\sqrt{3}");
  assert.equal(workedTex("P(1, 0, -4, 0, -1).roots()"), "-\\sqrt{2 + \\sqrt{5}}, \\sqrt{2 + \\sqrt{5}}");
  // A factor that is never zero adds no real root, and does not stand in the way of the others.
  assert.equal(worked("P(1, 0, 0, 0, 0, 1).roots()"), "-1");
  assert.equal(worked("(P(1, -2) * P(1, 1, 2, 1, 3)).roots()"), "2");
  assert.equal(workedTex("P(1, 0, 0, 0, 0, 0, 0, 0, -16).roots()"), "-\\sqrt{2}, \\sqrt{2}");
  // Every complex root, around the circle, where the angles are ones kept exact.
  assert.equal(worked("P(1, 0, 0, 0, 4).complexRoots()"), "-1 - i, -1 + i, 1 - i, 1 + i");
  assert.equal(workedTex("P(1, 0, 0, 0, 1).complexRoots()"), "-\\frac{\\sqrt{2}}{2} - \\frac{i \\sqrt{2}}{2}, -\\frac{\\sqrt{2}}{2} + \\frac{i \\sqrt{2}}{2}, \\frac{\\sqrt{2}}{2} - \\frac{i \\sqrt{2}}{2}, \\frac{\\sqrt{2}}{2} + \\frac{i \\sqrt{2}}{2}");
  assert.equal(workedTex("P(1, 0, 0, -8).complexRoots()"), "2, -1 - i \\sqrt{3}, -1 + i \\sqrt{3}");
  assert.equal(worked("len(P(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1).complexRoots())"), "12");
  assert.equal(worked("len(P(1, 0, 0, 0, 0, 1).complexRoots())"), "5");
  // Each one is a root: the polynomial is nothing there, exactly.
  assert.equal(worked('let p = P(1, 0, 0, 0, 0, 1)\nmap(p.complexRoots(), "z", abs(p.at(z)))'), "0, 0, 0, 0, 0");
  assert.equal(worked('let p = P(3, 0, -12, 0, 3)\nmap(p.roots(), "r", p.at(r))'), "0, 0, 0, 0");
  // What has roots that are not written with roots is refused, and is not left out.
  assert.match(value("P(1, 0, -3, 1).roots()").error, /Cannot find these roots exactly: x\^3 - 3x \+ 1 cannot be factored.*zeros\(p, -10, 10\)/);
  assert.match(value("(P(1, -2) * P(1, 0, -3, 1)).roots()").error, /Cannot find these roots exactly/);
  assert.match(value("P(1, 1, 1, 1, 1, 1, 1).complexRoots()").error, /exact trig needs a multiple of 3\/4°, got 360\/7°/);
  // An inequality and a turning point use the same roots.
  assert.equal(workedTex('P(1, 0, -5, 0, 6).where("<", 0)'), "(-\\sqrt{3}, -\\sqrt{2}) \\cup (\\sqrt{2}, \\sqrt{3})");
});
test("a polynomial is factored over the reals and over the complex numbers", () => {
  const over = (code, how) => workedTex(`${code}.factored("${how}")`);
  assert.equal(over("P(1, 0, -2)", "reals"), "(x + \\sqrt{2})(x - \\sqrt{2})");
  assert.equal(over("P(1, 0, -2, 0)", "reals"), "x(x + \\sqrt{2})(x - \\sqrt{2})");
  assert.equal(over("P(1, 0, 0, 0, -4)", "reals"), "(x + \\sqrt{2})(x - \\sqrt{2})(x^2 + 2)");
  assert.equal(over("P(1, 0, -4, 0, 4)", "reals"), "(x + \\sqrt{2})^{2}(x - \\sqrt{2})^{2}");
  assert.equal(over("P(2, -2, -1)", "reals"), "2(x - \\frac{1}{2} + \\frac{\\sqrt{3}}{2})(x - \\frac{1}{2} - \\frac{\\sqrt{3}}{2})");
  assert.equal(over("P(1, -2, -1)", "reals"), "(x - 1 + \\sqrt{2})(x - 1 - \\sqrt{2})");
  assert.equal(over("P(1, 0, 1)", "reals"), "x^2 + 1");
  assert.equal(over("P(1, -5, 6)", "reals"), "(x - 2)(x - 3)");
  assert.equal(over("P(1, 0, 4)", "complex"), "(x + 2i)(x - 2i)");
  assert.equal(over("P(1, 2, 5)", "complex"), "(x + 1 + 2i)(x + 1 - 2i)");
  assert.equal(over("P(1, 0, 0, 0, -1)", "complex"), "(x - 1)(x + 1)(x + i)(x - i)");
  assert.equal(over("P(1, 0, 0, -8)", "complex"), "(x - 2)(x + 1 + i \\sqrt{3})(x + 1 - i \\sqrt{3})");
  assert.equal(over("P(2, 0, 0, 0, -8)", "complex"), "2(x + \\sqrt{2})(x - \\sqrt{2})(x + i \\sqrt{2})(x - i \\sqrt{2})");
  // A factor that never comes to zero has a root beside the letter where its numbers call for one.
  assert.equal(over("P(1, 0, 0, 0, 1)", "reals"), "(x^2 + \\sqrt{2}x + 1)(x^2 - \\sqrt{2}x + 1)");
  assert.equal(over("P(1, 0, 0, -2)", "reals"), "(x - \\sqrt[3]{2})(x^2 + \\sqrt[3]{2}x + \\sqrt[3]{4})");
  assert.equal(over("P(2, 0, 0, 0, 2)", "reals"), "2(x^2 + \\sqrt{2}x + 1)(x^2 - \\sqrt{2}x + 1)");
  assert.equal(over("P(1, 0, 0, 0, 0, 0, 1)", "reals"), "(x^2 + 1)(x^2 + \\sqrt{3}x + 1)(x^2 - \\sqrt{3}x + 1)");
  // One whose roots are not written with roots is refused.
  assert.match(value('P(1, 0, -3, 1).factored("reals")').error, /Cannot find these roots exactly: x\^3 - 3x \+ 1 cannot be factored, and its roots are not written with roots here/);
  assert.match(value('let x = P("x")\nlet y = P("y")\n(x ^ 2 - y ^ 2 * 2).factored("reals")').error, /takes a polynomial in one letter other than i, and this has x and y/);
  // Stated with the brackets in any order, the letter first or last in each, and the number written out.
  const reals = { words: "x^2 - 8 over the reals", given: { c: 8 }, check: 'P(1, 0, -given.c).factored("reals")' };
  mathStates(reals, [["(x - 2\\sqrt{2})(x + 2\\sqrt{2})", "math"], ["(2\\sqrt{2} + x)(x - 2\\sqrt{2})", "math"], ["-(2\\sqrt{2} - x)(x + 2\\sqrt{2})", "math"], ["(x - 2√2)(x + 2√2)", "math"]],
    [["(x - \\sqrt{8})(x + \\sqrt{8})", "math"], ["x^2 - 8", "math"], ["(x - 2.83)(x + 2.83)", "math"], ["(x - 2\\sqrt{2})^2", "math"], ["(2\\sqrt{2} - x)(x + 2\\sqrt{2})", "math"]]);
  const halves = { words: "2x^2 - 2x - 1 over the reals", given: { a: 2, c: 1 }, check: 'P(given.a, -given.a, -given.c).factored("reals")' };
  mathStates(halves, [["2\\left(x - \\frac{1 + \\sqrt{3}}{2}\\right)\\left(x - \\frac{1 - \\sqrt{3}}{2}\\right)", "math"], ["2(x - \\frac{1}{2} - \\frac{\\sqrt{3}}{2})(x - \\frac{1}{2} + \\frac{\\sqrt{3}}{2})", "math"]],
    [["(x - \\frac{1 + \\sqrt{3}}{2})(x - \\frac{1 - \\sqrt{3}}{2})", "math"], ["2x^2 - 2x - 1", "math"]]);
  const complex = { words: "x^3 - 8 over the complex numbers", given: { c: 8 }, check: 'P(1, 0, 0, -given.c).factored("complex")' };
  mathStates(complex, [["(x - 2)(x + 1 + i\\sqrt{3})(x + 1 - i\\sqrt{3})", "math"], ["(x + 1 - \\sqrt{3}i)(x - 2)(x + 1 + \\sqrt{3}i)", "math"]],
    [["(x - 2)(x^2 + 2x + 4)", "math"], ["(x - 2)(x - 1 + i\\sqrt{3})(x - 1 - i\\sqrt{3})", "math"], ["(x - 2)(x + 1 + i\\sqrt{3})^2", "math"]]);
  // A factor with a root beside its letter is stated with the number as it is usually written, in front of the letter.
  const fourth = { words: "x^4 + 1 over the reals", given: { c: 1 }, check: 'P(1, 0, 0, 0, given.c).factored("reals")' };
  mathStates(fourth, [["(x^2 - \\sqrt{2}x + 1)(x^2 + \\sqrt{2}x + 1)", "math"], ["(x^2 + x\\sqrt{2} + 1)(1 - \\sqrt{2}x + x^2)", "math"]],
    [["x^4 + 1", "math"], ["(x^2 + 1)^2", "math"], ["(x^2 - \\sqrt{2}x + 1)^2", "math"], ["(x^2 - 2x + 1)(x^2 + 2x + 1)", "math"], ["(x^2 + i)(x^2 - i)", "math"]]);
  const fifth = { words: "x^5 - 1 over the reals", given: { n: 5, c: 1 }, check: 'P("x").pow(given.n).sub(given.c).factored("reals")' };
  mathStates(fifth, [["(x - 1)\\left(x^2 + \\frac{1 - \\sqrt{5}}{2}x + 1\\right)\\left(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1\\right)", "math"],
    ["(x - 1)(x^2 + \\frac{1}{2}x - \\frac{\\sqrt{5}}{2}x + 1)(x^2 + \\frac{1}{2}x + \\frac{\\sqrt{5}}{2}x + 1)", "math"], ["(x^2 + \\frac{(1 + \\sqrt{5})x}{2} + 1)(x - 1)(x^2 + \\frac{1 - \\sqrt{5}}{2}x + 1)", "math"]],
    [["(x - 1)(x^4 + x^3 + x^2 + x + 1)", "math"], ["(x - 1)(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1)^2", "math"], ["(x - 1)\\left(x^2 + \\frac{2 - 2\\sqrt{5}}{4}x + 1\\right)\\left(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1\\right)", "math"]]);
  const mixed = { words: "x^4 - 4 over the reals", given: { c: 4 }, check: 'P(1, 0, 0, 0, -given.c).factored("reals")' };
  mathStates(mixed, [["(x^2 + 2)(x - \\sqrt{2})(x + \\sqrt{2})", "math"]], [["(x^2 - 2)(x^2 + 2)", "math"], ["(x - \\sqrt{2})(x + \\sqrt{2})(x - i\\sqrt{2})(x + i\\sqrt{2})", "math"]]);
});
test("a fraction in front of a factoring is stated in front or under it all", () => {
  const half = { words: "half of x^3 - x", given: { d: 2 }, check: 'let x = P("x")\n((x ^ 3 - x) / given.d).factored()' };
  mathStates(half, [["\\frac{1}{2}x(x + 1)(x - 1)", "math"], ["\\frac{x(x + 1)(x - 1)}{2}", "math"], ["\\frac{1}{2}(x - 1)x(x + 1)", "math"], ["0.5x(x - 1)(x + 1)", "math"]],
    [["\\frac{2x(x + 1)(x - 1)}{4}", "math"], ["\\frac{1}{2}x(x^2 - 1)", "math"], ["x(x + 1)(x - 1)", "math"]]);
  const three = { words: "three halves of x^2 - 1", given: { n: 3, d: 2 }, check: "(P(given.n, 0, -given.n) / given.d).factored()" };
  mathStates(three, [["\\frac{3}{2}(x + 1)(x - 1)", "math"], ["\\frac{3(x + 1)(x - 1)}{2}", "math"], ["1.5(x - 1)(x + 1)", "math"]], [["\\frac{6(x + 1)(x - 1)}{4}", "math"], ["\\frac{3}{2}(x^2 - 1)", "math"]]);
});
test("a product is put together from polynomials and from numbers with a root or i in them", () => {
  // A second way that finds the factors one at a time hands them back as a product, and it is stated in any order.
  const found = { words: "x^6 - 64", given: { c: 64 }, check: 'let p = P("x") ^ 6 - given.c\np.as(Product(P(1, 2), P(1, -2), P(1, 2, 4), P(1, -2, 4)))' };
  mathStates(found, [["(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)", "math"], ["(x^2 - 2x + 4)(x - 2)(4 + 2x + x^2)(x + 2)", "math"]],
    [["(x^3 - 8)(x^3 + 8)", "math"], ["x^6 - 64", "math"], ["(x + 2)(x - 2)(x^2 + 2x + 4)", "math"]]);
  const two = { words: "6x^2 - 6y^2", given: { n: 6 }, check: 'let x = P("x")\nlet y = P("y")\n((x ^ 2 - y ^ 2) * given.n).as(Product(given.n, x + y, x - y))' };
  mathStates(two, [["6(x + y)(x - y)", "math"], ["6(x - y)(y + x)", "math"]], [["(6x + 6y)(x - y)", "math"], ["6(x^2 - y^2)", "math"]]);
  assert.equal(worked("Product(P(1, 2), P(1, 2))"), "(x + 2)(x + 2)");
  assert.equal(worked("Power(P(1, 2), 2)"), "(x + 2)^{2}");
  assert.match(value("P(1, 0, -4).as(Product(P(1, 2), P(1, -3)))").error, /\(x \+ 2\)\(x - 3\) is not x\^2 - 4 written another way: it comes to x\^2 - x - 6/);
  // With a root or i in it, a form is set beside the polynomial by its value, worked out exactly.
  const reals = { words: "x^2 - 12", given: { c: 12 }, check: 'P(1, 0, -given.c).as(Product(Sum("x", sqrt(given.c)), Difference("x", sqrt(given.c))))' };
  mathStates(reals, [["(x + 2\\sqrt{3})(x - 2\\sqrt{3})", "math"], ["(x - 2\\sqrt{3})(2\\sqrt{3} + x)", "math"]], [["(x + \\sqrt{12})(x - \\sqrt{12})", "math"], ["(x + 2\\sqrt{3})^2", "math"], ["x^2 - 12", "math"]]);
  const complex = { words: "x^2 + 6x + 13", given: { b: 6, c: 13 }, check: 'let root1 = Complex(-3, 2)\nP(1, given.b, given.c).as(Product(Difference("x", root1), Difference("x", root1.conj())))' };
  mathStates(complex, [["(x + 3 + 2i)(x + 3 - 2i)", "math"], ["(x + 3 - 2i)(x + 3 + 2i)", "math"]], [["(x - 3 - 2i)(x - 3 + 2i)", "math"], ["x^2 + 6x + 13", "math"]]);
  assert.equal(worked('P(1, 0, 4).as(Product(Sum("x", Product(2, "i")), Difference("x", Product(2, "i"))))'), "(x + 2i)(x - 2i)");
  assert.match(value('P(1, 0, -12).as(Product(Sum("x", sqrt(12)), Difference("x", sqrt(3))))').error, /is not x\^2 - 12 written another way: it comes to x\^2 \+ \\sqrt\{3\}x - 6/);
  assert.match(value('P(1, 6, 13).as(Product(Difference("x", Complex(-3, 2)), Difference("x", Complex(3, -2))))').error, /is not x\^2 \+ 6x \+ 13 written another way: at x = 0 it comes to/);
  // A form of a higher degree that agrees with the polynomial at its first places is still told apart.
  assert.match(value('P(1, 0, -2).as(Product(Sum("x", sqrt(2)), Difference("x", sqrt(2)), Sum(Product("x", Sum("x", -1), Sum("x", -2)), 1)))').error, /it comes to x\^5 - 3x\^4 \+ 7x\^2 - 4x - 2/);
});
test("factoring holds on polynomials made at random from factors known not to factor", () => {
  let state = 4242;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const int = (low, high) => low + Math.floor(rnd() * (high - low + 1));
  const other = (low, high) => { let v = 0; while (!v) { v = int(low, high); } return v; };
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  // In one letter: a first-degree one whose numbers share nothing, or one that a prime shows cannot be factored
  // (Eisenstein's test): the prime goes into every number but the first, and its square does not go into the last.
  const oneLetter = () => {
    if (rnd() < 0.35) { let a = int(1, 5), b = other(-7, 7); while (gcd(a, b) !== 1) { b = other(-7, 7); } return `P(${a}, ${b})`; }
    const p = [2, 3, 5][int(0, 2)], degree = int(2, 5), list = [[1, 2, 3, 4, 7].filter((c) => c % p)[int(0, 2)]];
    for (let i = 1; i < degree; i++) { list.push(p * int(-3, 3)); }
    let last = other(-4, 4); while (last % p === 0) { last = other(-4, 4); }
    list.push(p * last);
    const shared = list.reduce((most, c) => gcd(most, c), 0);
    return `P(${list.map((c) => c / shared).join(", ")})`;
  };
  // In two or three letters: a power of x and y times a number that y does not go into, which cannot be factored
  // for the same reason with y for the prime, or a first-degree one in x.
  const several = () => {
    if (rnd() < 0.4) { return `x * ${[1, 2, 3][int(0, 2)]} + y * ${[1, -1, 5, 7][int(0, 3)]} + z * ${int(0, 1)} + ${[0, 1, -1][int(0, 2)]}`; }
    const degree = int(2, 3);
    return `x ^ ${degree} + y * x * ${int(-2, 2)} + y * ${other(-3, 3)} * (z * ${int(0, 1)} + 1)`;
  };
  const letters = 'let x = P("x")\nlet y = P("y")\nlet z = P("z")\n';
  for (let i = 0; i < 15; i++) {
    for (const make of [oneLetter, several]) {
      const made = [], powers = [];
      // Up to three in one letter, where the degree can be anything. Up to two in several, to stay a size a class meets.
      for (let k = int(1, make === several ? 2 : 3); k > 0; k--) { const one = make(); if (made.indexOf(one) < 0) { made.push(one); powers.push(rnd() < (make === several ? 0.1 : 0.2) ? 2 : 1); } }
      if (make === several && made.length > 1) { powers.fill(1); }
      const front = [1, -1, 2, 6, -5][int(0, 4)];
      // A product past degree 10 in one letter is slow work for the engine, and is left out here.
      if (make === oneLetter && made.reduce((n, one, k) => n + (one.split(",").length - 1) * powers[k], 0) > 10) { continue; }
      const product = `${made.map((one, k) => `(${one}) ^ ${powers[k]}`).join(" * ")} * ${front}`;
      const whole = worked(`${letters}${product}`);
      // Each factor as it is printed, with the letter's terms as the engine orders them.
      const factors = made.map((one, k) => "(" + worked(`${letters}${one}`) + ")" + (powers[k] > 1 ? "^" + powers[k] : ""));
      const sign = front === 1 ? "" : front === -1 ? "-" : String(front);
      const problem = { words: "Factor " + whole + " completely.", given: { e: whole }, check: "P(given.e).factored()", show_as: "math" };
      // The very factors it was made from, each with its power, and the number in front: stated so, and with the
      // brackets the other way round, the factoring is the one the check gives, and multiplied out it is not.
      assert.equal(run({ ...problem, answer: sign + factors.join("") }), "ok", sign + factors.join("") + " for " + whole);
      assert.equal(run({ ...problem, answer: sign + factors.slice().reverse().join("") }), "ok", sign + factors.slice().reverse().join("") + " for " + whole);
      if (made.length > 1 || powers[0] > 1) { assert.match(run({ ...problem, answer: whole }), /The pack states/, whole); }
    }
  }
});
test("the parts of a polynomial are read off it, and it has a name", () => {
  assert.equal(worked("P(4, 0, -2, 7).degree()"), "3");
  assert.equal(worked("P(4, 0, -2, 7).leading()"), "4");
  assert.equal(worked("P(4, 0, -2, 7).constant()"), "7");
  assert.equal(worked("P(4, 0, -2, 7).coef(1)"), "-2");
  assert.equal(worked("P(4, 0, -2, 7).termCount()"), "3");
  assert.equal(worked("P(4, 0, -2, 7).name()"), "cubic trinomial");
  assert.equal(worked('P(4, 0, -2, 7).name("es")'), "trinomio cúbico");
  assert.equal(worked("P(3, 0).name()"), "linear monomial");
  assert.equal(worked("P(1, 0, -9).name()"), "quadratic binomial");
  assert.equal(worked("P(1, 2, 3, 4, 5).name()"), "quartic polynomial");
  assert.equal(worked("P(1, 0, 0, 0, 0, 0, 1).name()"), "binomial of degree 6");
  assert.equal(worked('P(1, 0, 0, 0, 0, 0, 1).name("es")'), "binomio de grado 6");
  assert.equal(worked('let x = P("x")\nlet y = P("y")\n(x ^ 3 * y + y ^ 2).degree()'), "4");
  assert.equal(worked('let x = P("x")\nlet y = P("y")\n(x ^ 3 * y + y ^ 2).degree("y")'), "2");
  assert.equal(run({ words: "Name 4x^3 - 2x + 7 by its degree and its number of terms.", given: { a: 4, b: -2, c: 7 }, check: "P(given.a, 0, given.b, given.c).name()", answer: "cubic trinomial" }), "ok");
  assert.match(run({ words: "Name 4x^3 - 2x + 7 by its degree and its number of terms.", given: { a: 4, b: -2, c: 7 }, check: "P(given.a, 0, given.b, given.c).name()", answer: "quartic binomial" }), /The pack states quartic binomial but check gives cubic trinomial/);
  assert.match(value('P(1, 2).name("fr")').error, /Use en or es/);
});
test("a derivative is taken in one letter of several, and every antiderivative ends in + C", () => {
  const xy = 'let x = P("x")\nlet y = P("y")\n';
  assert.equal(worked(xy + '(x ^ 2 * y + y ^ 3).derivative("y")'), "x^2 + 3y^2");
  assert.equal(worked(xy + '(x ^ 2 * y + y ^ 3).derivative("x")'), "2xy");
  assert.equal(workedTex(xy + '(x ^ 2 * y).antiderivative("x")'), "\\frac{1}{3}x^3y");
  // The slope of a curve given by an equation: −F_x / F_y.
  assert.equal(workedTex(xy + 'let f = x ^ 2 + y ^ 2 - 25\n-f.derivative("x") / f.derivative("y")'), "\\frac{-x}{y}");
  assert.equal(worked(xy + 'let f = x ^ 2 + y ^ 2 - 25\n(-f.derivative("x") / f.derivative("y")).at(record("x", 3, "y", 4))'), "-3/4");
  assert.equal(workedTex(xy + '(x / y).derivative("y")'), "\\frac{-x}{y^2}");
  assert.match(value(xy + "(x * y).derivative()").error, /Use a function of one letter or name the variable/);
  assert.equal(worked("P(3, 0, 0, -2, 5).derivative()"), "12x^3 - 2");
  assert.equal(worked("P(7).derivative()"), "0");
  assert.equal(worked("P(3, -4, 5).integral(1, 3)"), "20");
  assert.equal(worked("P(3, -4, 5).integral()"), "x^3 - 2x^2 + 5x + C");
  assert.equal(worked("P(0).integral()"), "C");
  const family = { words: "Integrate 3x^2 - 4x + 5.", given: { a: 3, b: -4, c: 5 }, check: "P(given.a, given.b, given.c).integral()" };
  mathStates(family,
    [["x^3 - 2x^2 + 5x + C", "math"], "x^3-2x^2+5x+C", ["C + x^3 - 2x^2 + 5x", "math"], ["x^3 - 2x^2 + C + 5x", "math"], ["5x - 2x^2 + x^3 + c", "math"], ["x^3 - 2x^2 + 5x + K", "math"]],
    [["x^3 - 2x^2 + 5x", "math"], ["x^3 - 2x^2 + 5x + 2C", "math"], ["x^3 - 2x^2 + 5x + C + C", "math"], ["x^3 - 2x^2 + 5x - C", "math"], ["x^3 - 2x^2 + 5x + D", "math"],
      ["x^3 - 2x^2 + 4x + C", "math"], ["3x^2 - 4x + 5 + C", "math"], ["x^3 - 2x^2 + 5x + 1 + C", "math"]]);
  mathStates({ words: "Integrate x^2.", given: { n: 2 }, check: 'P("x").pow(given.n).integral()' },
    [["\\frac{x^3}{3} + C", "math"], ["\\frac{1}{3}x^3 + C", "math"], ["\\dfrac{x^3}{3} + C", "math"], "x^3/3 + C"], [["\\frac{x^3}{2} + C", "math"], ["x^3 + C", "math"]]);
});
test("where a polynomial turns, and the vertex of a quadratic", () => {
  assert.equal(worked("P(1, 0, -3, 0).turningPoints()"), "(-1, 2), (1, -2)");
  assert.equal(worked("P(1, 0, -3, 0).maxima()"), "(-1, 2)");
  assert.equal(worked("P(1, 0, -3, 0).minima()"), "(1, -2)");
  assert.equal(worked("P(1, 0, -3, 0).inflections()"), "(0, 0)");
  assert.equal(worked("P(1, 0, -2, 0, 0).turningPoints()"), "(-1, -1), (0, 0), (1, -1)");
  assert.equal(worked("P(1, 0, -2, 0, 0).maxima()"), "(0, 0)");
  assert.equal(worked("P(1, 1, -1, 0).turningPoints()"), "(-1, 1), (1/3, -5/27)");
  // A flat place the curve passes straight through is no turning point, and x^4 turns where its slope touches zero three times.
  assert.equal(worked("len(P(1, 0, 0, 0).turningPoints())"), "0");
  assert.equal(worked("P(1, 0, 0, 0).inflections()"), "(0, 0)");
  assert.equal(worked("P(1, 0, 0, 0, 0).minima()"), "(0, 0)");
  assert.equal(worked("len(P(1, 0, 0, 0, 0).inflections())"), "0");
  // Turning points with a root in them stay exact.
  assert.equal(worked("P(1, 0, -6, 0).turningPoints()"), "(-√2, 4√2), (√2, -4√2)");
  assert.equal(worked("P(2, -12, 19).vertex()"), "(3, 1)");
  assert.equal(worked("P(2, -12, 19).vertexForm()"), "2(x - 3)^2 + 1");
  assert.equal(worked("P(-1, -4, 0).vertexForm()"), "-(x + 2)^2 + 4");
  assert.equal(workedTex("P(-2, 6, 1).vertexForm()"), "-2(x - \\frac{3}{2})^2 + \\frac{11}{2}");
  assert.equal(worked("P(1, 0, -5).vertexForm()"), "x^2 - 5");
  assert.equal(worked("P(1, 6, 9).vertexForm()"), "(x + 3)^2");
  assert.match(value("P(1, 2, 3, 4).vertexForm()").error, /A vertex requires a quadratic/);
  const vertex = { words: "Write 2x^2 - 12x + 19 in vertex form.", given: { a: 2, b: -12, c: 19 }, check: "P(given.a, given.b, given.c).vertexForm()" };
  mathStates(vertex, [["2(x - 3)^2 + 1", "math"], ["1 + 2(x - 3)^2", "math"], ["2(x-3)^{2}+1", "math"], ["2\\left(x - 3\\right)^2 + 1", "math"]],
    [["2x^2 - 12x + 19", "math"], ["2(x^2 - 6x) + 19", "math"], ["2(x - 3)^2 + 2", "math"], ["2(x + 3)^2 + 1", "math"], ["2(x - 3)(x - 3) + 1", "math"], ["2(x - 3)^2 + 0 + 1", "math"], ["1 \\cdot 2(x - 3)^2 + 1", "math"]]);
  mathStates({ words: "Write -2x^2 + 6x + 1 in vertex form.", given: { a: -2, b: 6, c: 1 }, check: "P(given.a, given.b, given.c).vertexForm()" },
    [["-2\\left(x - \\frac{3}{2}\\right)^2 + \\frac{11}{2}", "math"], ["-2(x - 1.5)^2 + 5.5", "math"], ["\\frac{11}{2} - 2\\left(x - \\frac{3}{2}\\right)^2", "math"]], [["-2(x + 1.5)^2 + 5.5", "math"]]);
});
test("limits, asymptotes and holes of one polynomial over another", () => {
  const f = "P(1, 0, -3, 2) / P(1, -1, -1, 1)";   // (x − 1)^2 (x + 2) over (x − 1)^2 (x + 1)
  assert.equal(worked(`limit(${f}, 1)`), "3/2");
  assert.equal(worked(`limit(${f}, 0)`), "2");
  assert.equal(worked(`limit(${f}, -1)`), "does not exist");
  assert.equal(worked(`limit(${f}, -1, "+")`), "∞");
  assert.equal(worked(`limit(${f}, -1, "-")`), "-∞");
  assert.equal(worked(`limit(${f}, "inf")`), "1");
  assert.equal(worked('limit(P(2, 1) / P(1, -3), "inf")'), "2");
  assert.equal(worked('limit(P(2, 1) / P(1, -3), "-inf")'), "2");
  assert.equal(worked('limit(P(1, 0) / P(1, 0, 1), "inf")'), "0");
  assert.equal(worked('limit(P(1, 0, 1) / P(1, -3), "inf")'), "∞");
  assert.equal(worked('limit(P(1, 0, 1) / P(1, -3), "-inf")'), "-∞");
  assert.equal(worked("limit(P(1) / P(1, 0, 0), 0)"), "∞");
  assert.equal(worked("limit(P(-1) / P(1, 0, 0), 0)"), "-∞");
  assert.equal(worked("limit(P(1, 2, 3), 2)"), "11");
  assert.equal(worked('limit(P(-1, 0, 0, 0), "-inf")'), "∞");
  assert.equal(worked("limit(P(1, 0, -2) / P(1, 0), sqrt(2))"), "0");
  assert.match(value(`limit(${f}, 1, "up")`).error, /A one-sided limit needs a left or right side/);
  const side = { words: "As x comes to -1 from the right, (x^3 - 3x + 2)/(x^3 - x^2 - x + 1).", given: { a: -3, b: 2, c: -1 }, check: 'limit(P(1, 0, given.a, given.b) / P(1, -1, -1, 1), given.c, "+")' };
  mathStates(side, [["\\infty", "math"], "∞", ["+\\infty", "math"], "infinity"], [["-\\infty", "math"], "does not exist", "0"]);
  states({ ...side, check: "limit(P(1, 0, given.a, given.b) / P(1, -1, -1, 1), given.c)" }, ["does not exist", "DNE", "Does not exist."], [["\\infty", "math"], "1"]);
  assert.equal(worked("asymptotes(P(2, 1) / P(1, -3))"), "x = 3, y = 2");
  assert.equal(worked("asymptotes(P(1, 0, 1) / P(1, -1))"), "x = 1, y = x + 1");
  assert.equal(worked("asymptotes(P(1) / P(1, 0, -4))"), "x = -2, x = 2, y = 0");
  assert.equal(worked("asymptotes(P(1, 0, 0, 0) / P(1, -1))"), "x = 1");
  assert.equal(worked("asymptotes(P(1, 0, 1) / P(1, 0, 4))"), "y = 1");
  mathStates({ words: "(2x + 1)/(x - 3)", given: { a: 2, b: 1, c: 3 }, check: "asymptotes(P(given.a, given.b) / P(1, -given.c))" },
    [["x = 3, y = 2", "math"], ["y = 2, x = 3", "math"]], [["x = 3", "math"], ["x = -3, y = 2", "math"], ["x = 3, y = 1", "math"]]);
  assert.equal(worked("holes(P(1, 0, -1), P(1, -1))"), "(1, 2)");
  assert.equal(worked("holes(P(1, 0, -3, 2), P(1, -1, -1, 1))"), "(1, 3/2)");
  assert.equal(worked("holes(P(1, -1) * P(1, 2), P(1, -1) * P(1, 2) * P(1, 5))"), "(-2, 1/3), (1, 1/6)");
  // Where the bottom is still zero after cancelling, it is an asymptote and no hole.
  assert.equal(worked("len(holes(P(1, -1), P(1, -2, 1)))"), "0");
  assert.equal(worked("len(holes(P(1, 1), P(1, -1)))"), "0");
});
test("the rule of a sequence is found from its terms", () => {
  assert.equal(worked("nthTerm([3, 7, 11, 15])"), "4n - 1");
  assert.equal(worked("nthTerm([2, 6, 12, 20, 30])"), "n^2 + n");
  assert.equal(worked("nthTerm([2, 10, 30, 68, 130])"), "n^3 + n");
  assert.equal(worked("nthTerm([1, 4, 9, 16], 0)"), "n^2 + 2n + 1");
  assert.equal(workedTex("nthTerm([1 / 2, 1, 3 / 2, 2])"), "\\frac{1}{2}n");
  assert.equal(worked("nthTerm([5, 5, 5])"), "5");
  assert.equal(worked("nthTerm([2, 6, 12, 20, 30]).at(10)"), "110");
  // Terms that show no rule are refused: any five numbers fit a polynomial of degree 4.
  assert.match(value("nthTerm([1, 4, 9])").error, /The terms do not confirm a polynomial or geometric rule/);
  assert.match(value("nthTerm([1, 4])").error, /Give 3 to 34 terms/);
  mathStates({ words: "2, 10, 30, 68, 130", given: { terms: [2, 10, 30, 68, 130] }, check: "nthTerm(given.terms)" }, [["n^3 + n", "math"], ["n + n^3", "math"]], [["n^3 - n", "math"], ["n^3 + n + 0", "math"]]);
});
test("factorials and ways of choosing with a letter in them", () => {
  assert.equal(worked('let n = P("n")\nfactorial(n + 2) / factorial(n)'), "n^2 + 3n + 2");
  assert.equal(worked('let n = P("n")\nfactorial(n) / factorial(n - 1)'), "n");
  assert.equal(workedTex('let n = P("n")\nfactorial(n - 1) / factorial(n + 1)'), "\\frac{1}{n^2 + n}");
  assert.equal(worked('let n = P("n")\nfactorial(n * 2) / factorial(n * 2 - 2)'), "4n^2 - 2n");
  assert.equal(workedTex('choose(P("n"), 2)'), "\\frac{1}{2}n^{2} - \\frac{1}{2}n");
  assert.equal(worked('arrange(P("n"), 3)'), "n^3 - 3n^2 + 2n");
  assert.equal(worked('choose(P("n"), 2).at(10)'), "45");
  assert.equal(worked("factorial(5)"), "120");
  assert.equal(worked("choose(6, 2)"), "15");
  assert.match(value('let n = P("n")\nfactorial(n * 2) / factorial(n)').error, /Factorial arguments must differ by a whole number/);
  assert.match(value('factorial(P("n")) / 2').error, /A symbolic factorial can be divided by another factorial/);
  mathStates({ words: "Simplify (n + 2)!/n!.", given: { up: 2 }, check: 'let n = P("n")\nfactorial(n + given.up) / factorial(n)' }, [["n^2 + 3n + 2", "math"], ["2 + 3n + n^2", "math"]], [["n^2 + 2n", "math"], ["(n + 2)(n + 1)", "math"]]);
  mathStates({ words: "The handshakes among n people.", given: { each: 2 }, check: 'choose(P("n"), given.each).anyForm()' }, [["\\frac{n(n - 1)}{2}", "math"], ["\\frac{n^2 - n}{2}", "math"]], [["\\frac{n(n + 1)}{2}", "math"]]);
});
test("a polynomial is stated with its terms in any order and its fractions either way", () => {
  const line = { words: "6x - 5", given: { m: 6, b: -5 }, check: "P(given.m, given.b)" };
  mathStates(line, [["6x - 5", "math"], "6x - 5", ["-5 + 6x", "math"], "6x-5", ["6 \\cdot x - 5", "math"]],
    [["6(x - 2) + 7", "math"], ["6x + -5", "math"], ["6x + (-5)", "math"], ["1 \\cdot 6x - 5", "math"], ["3 \\cdot 2x - 5", "math"], ["5x + x - 5", "math"], ["6x - 5 + 0", "math"], ["6x - 4", "math"], ["6x^1 - 5", "math"], ["\\frac{12x - 10}{2}", "math"], ["-(5 - 6x)", "math"]]);
  const third = { words: "(x + 5)/3", given: { a: 5, b: 3 }, check: "P(1, given.a) / given.b" };
  mathStates(third, [["\\frac{x + 5}{3}", "math"], ["\\frac{1}{3}x + \\frac{5}{3}", "math"], ["\\frac{x}{3} + \\frac{5}{3}", "math"], "(x + 5)/3", ["\\frac{5 + x}{3}", "math"], "x/3 + 5/3"],
    [["\\frac{2x + 10}{6}", "math"], ["\\frac{1}{3}(x + 5)", "math"], ["\\frac{x + 4}{3}", "math"], ["\\frac{2x}{6} + \\frac{5}{3}", "math"]]);
  mathStates({ words: "x/2", given: { b: 2 }, check: 'P("x") / given.b' }, [["\\frac{x}{2}", "math"], ["\\frac{1}{2}x", "math"], "0.5x", "x/2"], [["\\frac{2x}{4}", "math"], ["\\frac{1x}{2}", "math"], "2x"]);
  // A decimal in front of a letter is the number it is.
  mathStates({ words: "2.5 a game, and 10", given: { rate: 2.5, start: 10 }, check: "P(given.rate, given.start)" }, ["2.5x + 10", ["\\frac{5}{2}x + 10", "math"], "10 + 2.5x", "2.50x + 10"], ["2.4x + 10", "2.5x + 1"]);
  const several = { words: "(x + y)^2 with 2", given: { n: 2 }, check: '(P("x") + P("y")) ^ given.n' };
  mathStates(several, [["x^2 + 2xy + y^2", "math"], ["y^2 + 2yx + x^2", "math"], ["x^2 + y^2 + 2xy", "math"]], [["(x + y)^2", "math"], ["x^2 + xy + xy + y^2", "math"], ["x^2 + y^2", "math"]]);
  mathStates({ words: "8x^3 - xy", given: { a: 8 }, check: 'let x = P("x")\nlet y = P("y")\nx ^ 3 * given.a - x * y' }, [["8x^3 - xy", "math"], ["-xy + 8x^3", "math"], ["-yx + 8x^3", "math"]], [["xy + 8x^3", "math"], ["8x^3 + -xy", "math"]]);
  // The difference quotient of 3x^2 − 5x + 1.
  const quotient = { words: "3x^2 - 5x + 1", given: { a: 3, b: -5, c: 1 }, check: 'let x = P("x")\nlet h = P("h")\nlet f = P(given.a, given.b, given.c)\n(f.at(record("x", x + h)) - f) / h' };
  mathStates(quotient, [["6x + 3h - 5", "math"], ["3h + 6x - 5", "math"]], [["6x - 5", "math"]]);
  assert.match(run({ ...line, answer: "6(x - 2) + 7", show_as: "math" }), /The pack states 6\(x - 2\) \+ 7 but check gives 6x - 5/);
  // A polynomial with no letter left is its number, and nothing is 0.
  mathStates({ words: "5", given: { n: 5 }, check: "P(given.n)" }, ["5", "5.0"], ["6"]);
  mathStates({ words: "x - x with 1", given: { n: 1 }, check: 'P("x") * given.n - P("x")' }, ["0"], ["x"]);
});
test("a form can be asked for by name, built by hand and proved, or left open", () => {
  const line = { words: "6x - 5", given: { m: 6, b: -5 }, check: "P(given.m, given.b).standard()" };
  mathStates(line, [["6x - 5", "math"]], [["-5 + 6x", "math"], ["6(x - 2) + 7", "math"]]);
  mathStates({ words: "x^2 + 3 - 2x^3 with 1, 3, 2", given: { a: 1, b: 3, c: 2 }, check: 'let x = P("x")\n(x ^ 2 * given.a + given.b - x ^ 3 * given.c).standard()' },
    [["-2x^3 + x^2 + 3", "math"]], [["x^2 + 3 - 2x^3", "math"], ["3 + x^2 - 2x^3", "math"]]);
  mathStates({ ...line, check: "P(given.m, given.b).anyForm()" }, [["6(x - 2) + 7", "math"], ["6x - 5", "math"], ["-5 + 6x", "math"], ["3(2x - 1) - 2", "math"]], [["6x - 4", "math"], ["6(x - 2) + 8", "math"]]);
  // A form put together by hand is handed back only when it comes to the polynomial worked out.
  const built = { words: "The 2nd term is 7 and each term is 6 more.", given: { at: 2, term: 7, step: 6 }, check: 'let n = P("n")\nlet rule = (n - given.at) * given.step + given.term\nrule.as(Sum(Product(given.step, Difference("n", given.at)), given.term))' };
  mathStates(built, [["6(n - 2) + 7", "math"], ["7 + 6(n - 2)", "math"]], [["6n - 5", "math"], ["6(n - 2) + 8", "math"]]);
  assert.match(value('P(6, -5).as(Sum(Product(6, Difference("x", 2)), 8))').error, /is not 6x - 5 written another way: it comes to 6x - 4/);
  assert.match(value('P(6, -5).as("6(x - 2) + 7")').error, /"6\(x - 2\) \+ 7" is text, and it has the same value as 6x - 5: as takes a form built with Sum, Product, Power, Difference and Quotient/);
  // Negative powers: the fraction is the answer, and with anyForm() the power may be stated.
  assert.equal(workedTex('P("x").pow(-3)'), "\\frac{1}{x^3}");
  mathStates({ words: "x^2 / x^5", given: { a: 2, b: 5 }, check: 'P("x").pow(given.a - given.b)' }, [["\\frac{1}{x^3}", "math"]], [["x^{-3}", "math"], ["\\frac{1}{x^2}", "math"]]);
  mathStates({ words: "x^2 / x^5", given: { a: 2, b: 5 }, check: 'P("x").pow(given.a - given.b).anyForm()' }, [["\\frac{1}{x^3}", "math"], ["x^{-3}", "math"]], [["x^{-2}", "math"]]);
  // A number with a root in it, too: the form is left open only when the check says so.
  mathStates({ words: "5 over the root of 74", given: { a: 5, b: 74 }, check: "(given.a / sqrt(given.b)).anyForm()" }, [["\\frac{5}{\\sqrt{74}}", "math"], ["\\frac{5\\sqrt{74}}{74}", "math"]], [["\\frac{5}{\\sqrt{75}}", "math"]]);
  mathStates({ words: "5 over the root of 74", given: { a: 5, b: 74 }, check: "given.a / sqrt(given.b)" }, [["\\frac{5\\sqrt{74}}{74}", "math"]], [["\\frac{5}{\\sqrt{74}}", "math"]]);
});
test("division, the rule of a sequence and a stated polynomial hold on polynomials made at random", () => {
  let state = 2026;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const int = (low, high) => low + Math.floor(rnd() * (high - low + 1));
  const poly = (degree) => "P(" + Array.from({ length: degree + 1 }, (_, i) => (i ? (rnd() < 0.8 ? int(-6, 6) : `${int(-9, 9)} / ${int(2, 5)}`) : [1, 2, 3, -1, -2][int(0, 4)])).join(", ") + ")";
  for (let i = 0; i < 40; i++) {
    // What goes in times the divisor, and what is left, come back to what was divided, and what is left is of lower degree.
    const p = poly(int(1, 6)), d = poly(int(1, 3));
    assert.equal(worked(`let p = ${p}\nlet d = ${d}\np.quotient(d) * d + p.remainder(d) - p`), "0", p + " by " + d);
    if (/x/.test(worked(`${p}.remainder(${d})`))) { assert.ok(Number(worked(`${p}.remainder(${d}).degree()`)) < Number(worked(`${d}.degree()`)), p + " by " + d); }
    // A division is stated as the engine prints it, and not as another division prints.
    const whole = workedTex(`${p}.dividedBy(${d})`), other = workedTex(`(${p} + 1).dividedBy(${d})`);
    const division = { words: "Divide " + worked(p) + " by " + worked(d) + ".", given: { p: worked(p), d: worked(d) }, check: "P(given.p).dividedBy(P(given.d))", show_as: "math" };
    assert.equal(run({ ...division, answer: whole }), "ok", whole);
    assert.match(run({ ...division, answer: other }), /The pack states/, other + " for " + whole);
    // A rule is found again from its own terms, one more of them than its degree needs.
    const degree = int(0, 4), first = int(0, 2), rule = poly(degree);
    const inN = degree ? `${rule}.at(record("x", P("n")))` : rule;
    assert.equal(worked(`let p = ${inN}\nlet terms = map(range(${first}, ${first + Math.max(3, degree + 2)}), "k", p.at(k))\nnthTerm(terms, ${first}) - p`), "0", rule);
    // A factoring reads back with its brackets in another order and the terms in each the other way round, and not
    // with a bracket changed or one written twice where its power goes.
    const counts = new Map();
    for (let k = int(2, 4); k > 0; k--) { const root = int(-5, 5); counts.set(root, (counts.get(root) || 0) + 1); }
    const front = [1, 2, -1, 3, -4][int(0, 4)], zeros = [...counts.keys()];
    const expanded = worked(`${zeros.map((root) => `P(1, ${-root}) ^ ${counts.get(root)}`).join(" * ")} * ${front}`);
    const factoring = { words: "Factor " + expanded + ".", given: { e: expanded }, check: "P(given.e).factored()", show_as: "math" };
    const bracket = (root, power) => (root === 0 ? "x" : root > 0 ? `(-${root} + x)` : `(${-root} + x)`) + (power > 1 ? `^${power}` : "");
    const written = (list) => (front === 1 ? "" : front === -1 ? "-" : front) + list.slice().reverse().map((root) => bracket(root, counts.get(root))).join("");
    assert.equal(run({ ...factoring, answer: written(zeros) }), "ok", written(zeros) + " for " + expanded);
    const moved = zeros.slice(); moved[0] += 11; counts.set(moved[0], counts.get(zeros[0]));
    assert.match(run({ ...factoring, answer: written(moved) }), /The pack states/, written(moved) + " for " + expanded);
    const twice = zeros.find((root) => counts.get(root) > 1);
    if (twice !== undefined) {
      const apart = written(zeros).replace(bracket(twice, counts.get(twice)), bracket(twice, 1).repeat(counts.get(twice)));
      assert.match(run({ ...factoring, answer: apart }), /The pack states/, apart + " for " + expanded);
    }
    // A polynomial reads back with its terms turned round, and not with one of them changed.
    const made = worked(`${poly(int(1, 5))} * (P("y") + ${int(1, 4)})`), terms = made.replace(/ - /g, " + -").split(" + ");
    if (terms.length < 2) { continue; }
    const stated = { words: "Write " + made + ".", given: { e: made }, check: "P(given.e)", show_as: "math" };
    const turned = terms.slice().reverse().join(" + ").replace(/ \+ -/g, " - ");
    assert.equal(run({ ...stated, answer: turned }), "ok", turned + " for " + made);
    assert.match(run({ ...stated, answer: turned + " + y" }), /The pack states/, turned + " + y");
    assert.match(run({ ...stated, answer: terms.slice(1).join(" + ").replace(/ \+ -/g, " - ") }), /The pack states/, "a term dropped from " + made);
  }
});
test("plain arithmetic on an expression with a letter works it out, and a decimal given is the number it is", () => {
  assert.equal(worked("P(5) * 2"), "10");
  assert.equal(workedTex('let n = P("n")\nfactorial(n) / factorial(n + 1) * 3'), "\\frac{3}{n + 1}");
  assert.equal(workedTex("P(given.rate, given.fee)", { rate: 2.5, fee: 10 }), "\\frac{5}{2}x + 10");
  mathStates({ words: "It costs $10 plus $2.50 a game. Write the cost of x games.", given: { rate: "2.50", fee: 10 }, check: "P(given.rate, given.fee)" },
    [["2.5x + 10", "math"], ["2.50x + 10", "math"], ["10 + 2.5x", "math"], ["\\frac{5}{2}x + 10", "math"]], [["2.5x + 1", "math"], ["25x + 10", "math"]]);
  // What the check gives is said, and kept as it is.
  const game = { words: "It costs $10 plus $2.50 a game. Write the cost of x games.", show_as: "math", given: { rate: "2.50", fee: 10 } };
  assert.match(run({ ...game, answer: "\\frac{5}{2}x + 1", check: "P(given.rate, given.fee)" }), /but check gives \\frac\{5\}\{2\}x \+ 10\./);
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", text: { en: game.words }, show_as: "math", given: game.given, answer: "y = 2.5x + 10",
    check: 'let line = Equation("y", P(given.rate, given.fee))\nkeep("line", line, "decimal")\nkeep("plain", line)\nline', }] };
  const kept = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack)[0];
  assert.equal(kept.ok, true, kept.notes.join(" "));
  assert.equal(kept.kept.plain.tex, "y = \\frac{5}{2}x + 10");
});
test("a sum over a counting letter is a formula in its last end, or a number", () => {
  assert.equal(workedTex('sigma(P("i"), "i", 1, P("n")).factored()'), "\\frac{1}{2}n(n + 1)");
  assert.equal(workedTex('sigma(P("i") ^ 2, "i", 1, P("n")).factored()'), "\\frac{1}{6}n(n + 1)(2n + 1)");
  assert.equal(worked('sigma(P("i") * 2 - 1, "i", 1, P("n"))'), "n^2");
  assert.equal(workedTex('sigma(P("k"), "k", 0, P("n") - 1)'), "\\frac{1}{2}n^{2} - \\frac{1}{2}n");
  assert.equal(worked('sigma(P("k") * 3 + 2, "k", 1, 20)'), "670");
  assert.equal(worked('sigma(5, "k", 1, 10)'), "50");
  assert.equal(worked('sigma(P("i"), "i", 3, 2)'), "0");
  // The terms of a Riemann sum have n under a fraction: the sum is one fraction in n, and its limit the area.
  const riemann = 'let i = P("i")\nlet n = P("n")\nlet total = sigma((i * 2 / n + 1) ^ 2 * 2 / n, "i", 1, n)\n';
  assert.equal(workedTex(riemann + "total"), "\\frac{26n^2 + 24n + 4}{3n^2}");
  assert.equal(worked(riemann + 'limit(total, "inf")'), "26/3");
  assert.equal(worked(riemann + '[limit(total, "inf"), P(1, 0, 0).integral(1, 3)]'), "26/3, 26/3");
  // Each sum is the one a loop adds up, whatever the power and the ends.
  for (let k = 0; k <= 6; k++) {
    for (let low = -2; low <= 3; low++) {
      for (let high = low - 1; high <= low + 6; high++) {
        let sum = 0n;
        for (let i = low; i <= high; i++) { sum += 3n * BigInt(i) ** BigInt(k) - BigInt(i) + 2n; }
        assert.equal(worked(`sigma(P("i") ^ ${k} * 3 - P("i") + 2, "i", ${low}, ${high})`), String(sum), `the sum of 3i^${k} - i + 2 from ${low} to ${high}`);
      }
    }
  }
  // Ends that are not whole numbers, or have the counting letter in them, and a sum with no ends.
  assert.match(value('sigma(P("i"), "i", 1, 5 / 2)').error, /Expected a small integer/);
  assert.match(value('sigma(P("i"), "i", 1, P("i"))').error, /Use integer endpoints independent of the index/);
  assert.match(value('sigma(P("i"))').error, /'sigma' called with 1 argument\(s\)/);
});
test("an equation takes a name with a mark on it: a derivative, a fitted value, dy over dx", () => {
  const named = { words: "6x - 5", given: { m: 6, b: -5 }, show_as: "math" };
  states({ ...named, check: `Equation("f'(x)", P(given.m, given.b))` }, ["f'(x) = 6x - 5", "f′(x) = 6x - 5", "f'(x) = -5 + 6x"], ["f(x) = 6x - 5", "f''(x) = 6x - 5", "f'(x) = 6x + 5"]);
  states({ ...named, check: `Equation("y'", P(given.m, given.b))` }, ["y' = 6x - 5"], ["y = 6x - 5"]);
  states({ words: "6", given: { n: 6 }, show_as: "math", check: `Equation("f''(x)", P(given.n))` }, ["f''(x) = 6"], ["f'(x) = 6"]);
  states({ words: "5.31 and 56.73", given: { m: "5.31", b: "56.73" }, show_as: "math", check: 'Equation("\\\\hat{y}", P(given.m, given.b))' },
    ["\\hat{y} = 5.31x + 56.73", "ŷ = 5.31x + 56.73", "\\hat{y} = 56.73 + 5.31x"], ["y = 5.31x + 56.73", "\\hat{y} = 5.3x + 56.73"]);
  assert.equal(workedTex('Equation("ŷ", P(2, 1))'), "\\hat{y} = 2x + 1");
  const slope = 'let x = P("x")\nlet y = P("y")\nlet f = x ^ 2 + y ^ 2\nEquation("dy/dx", -f.derivative("x") / f.derivative("y"))';
  assert.equal(workedTex(slope), "\\frac{dy}{dx} = \\frac{-x}{y}");
  states({ words: "x^2 + y^2 = 25", given: { r: 25 }, show_as: "math", check: slope.replace("x ^ 2 + y ^ 2", "x ^ 2 + y ^ 2 - given.r") },
    ["\\frac{dy}{dx} = -\\frac{x}{y}", "dy/dx = -x/y", "\\dfrac{dy}{dx} = \\dfrac{-x}{y}"], ["\\frac{dy}{dx} = \\frac{x}{y}", "\\frac{dx}{dy} = -\\frac{x}{y}"]);
  // A plain letter on the left is still a letter of the equation, and a name that is none of these is refused.
  states({ words: "60 an hour", given: { rate: 60 }, show_as: "math", check: 'Equation("d", P("t") * given.rate)' }, ["d = 60t", "d/t = 60"], ["d = 6t", "d/t = 6"]);
  assert.match(value('Equation("hat", 12)').error, /Use a letter, a function name or a computed expression in Equation/);
});
test("a letter given no value stays, and one can be given an expression", () => {
  const xy = 'let x = P("x")\nlet y = P("y")\n';
  assert.equal(worked(xy + '(x * y + y).at(record("y", 3))'), "3x + 3");
  assert.equal(worked(xy + '(x * y + y).at(record("x", 2, "y", 3))'), "9");
  assert.equal(worked('let x = P("x")\nP(1, 0, 1).at(record("x", x + 1))'), "x^2 + 2x + 2");
  assert.equal(workedTex('let x = P("x")\nlet h = P("h")\n((1 / x).at(record("x", x + h)) - 1 / x) / h'), "\\frac{-1}{hx + x^2}");
  assert.match(value(xy + "(x * y).at(2)").error, /Use a polynomial in one variable/);
});

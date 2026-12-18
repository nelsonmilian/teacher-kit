// Answers that are not polynomials: a sine, a log, a power with the letter in it, a root of a letter, |x|, and the
// calculus of them, worked out by the math engine. A check builds the answer as what it is, and the stated answer
// matches it in its usual writings. A function keeps its real domain: where a shorter writing is another function
// (cos x for sin x · cot x, x for √x · √x), the engine keeps what the check built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const wasm = await loadMathEngineWasm();

// The letters the checks below use, each made with P.
const PRE = 'let x = P("x")\nlet y = P("y")\nlet n = P("n")\nlet t = P("t")\nlet r = P("r")\nlet k = P("k")\nlet a = P("a")\n';
// One problem checked as a pack is: "ok", or its notes. The checks here write their numbers out, which a pack states
// in the problem: that doubt is not what these tests are about.
function run(problem) {
  const { words, ...rest } = problem;
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", text: { en: words || "" }, show_as: "math", ...rest }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  const result = K.withDrawn(results, K.drawnChecks(pack, results))[0];
  return !result.ok ? result.notes.join(" ") : "ok";
}
// Every way of stating an answer that is right, and every way that is wrong. letters is what the pack says of its
// letters, as { x: "positive" }.
function states(check, right, wrong = [], letters) {
  const problem = { check: PRE + check, ...(letters ? { letters } : {}) };
  for (const text of right) { assert.equal(run({ ...problem, answer: text }), "ok", text); }
  for (const text of wrong) { assert.match(run({ ...problem, answer: text }), /The pack states/, text); }
}
const value = (code) => wasm.evalDsl(PRE + code);
// What a line gives: a number or a polynomial as the key prints it, anything else in LaTeX.
const worked = (code) => {
  const out = value(code);
  assert.equal(out.error, null, out.error);
  return ["rational", "poly"].includes(out.value.kind) || out.latex == null ? out.formatted : out.latex;
};
const refused = (code, why) => assert.match(value(code).error || "no error", why, code);
// What a check gives is read back as itself: the key never prints an answer it would refuse. With letters said to be
// above zero, the print is the pack's, which hears of them.
function printed(code, text, letters) {
  let shown;
  if (letters) {
    const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", text: { en: "" }, show_as: "math", check: PRE + code, answer: text, letters }] };
    shown = wasm.checkPackJson(JSON.stringify(pack)).results[0].computed;
  } else {
    const out = value(code);
    assert.equal(out.error, null, out.error);
    shown = out.latex;
  }
  assert.equal(shown, text, code);
  assert.equal(run({ check: PRE + code, answer: text, ...(letters ? { letters } : {}) }), "ok", text + " is not read back as itself");
}


/* ---------- trigonometric expressions ---------- */

test("a trigonometric expression is brought to its shortest form", () => {
  printed("sin(x) / cos(x) + cos(x) / sin(x)", "\\sec x\\csc x");
  printed("csc(x) ^ 2 - 1", "\\cot^{2} x");
  states("sin(-x)", ["-\\sin x"]);
  printed("cos(-x)", "\\cos x");
  printed("sin(x) * 2 * cos(x)", "2\\sin x\\cdot \\cos x");
  assert.equal(worked("sin(x) ^ 2 + cos(x) ^ 2"), "1");
});
test("a simplified trigonometric answer is stated in its usual writings, and the question restated is not an answer", () => {
  // sin x · cot x has no value at 0, and cos x has one: the engine keeps what the check built, and neither the question
  // restated nor another function is its answer.
  states("sin(x) * cot(x)", [],
    ["\\cos x", "\\sin x \\cot x", "\\frac{\\sin x\\cos x}{\\sin x}", "\\sin x", "1 \\cdot \\cos x", "\\cos x + 0", "\\cos 2x"]);
  states("sec(x) * csc(x)", ["\\sec x\\csc x", "\\frac{1}{\\sin x\\cos x}", "\\csc x \\sec x"], ["\\tan x + \\cot x + 0", "\\sec x", "\\frac{\\sin x}{\\sin^2 x\\cos x}"]);
  // A hand-written string is not a worked answer: the check has to build it.
  assert.match(run({ check: '"\\\\cos x"', answer: "\\cos x" }), /check only writes the answer down/);
});
test("an angle doubled is its own form, and a check builds the other form where that is wanted", () => {
  states("cos(x * 2)", ["\\cos 2x", "\\cos(2x)"], ["2\\cos x", "\\cos x^2", "\\cos^2 x"]);
  states("1 - sin(x) ^ 2 * 2", ["1 - 2\\sin^2 x", "\\cos^2 x - \\sin^2 x", "2\\cos^2 x - 1"], ["1 - \\sin^2 x", "1 - 2\\sin x"]);
});
test("a sine model and a polar equation are equations with a function on one side", () => {
  printed("Equation(y, sin(x * PI / 12) * 4 + 15)", "y = 4\\sin(\\frac{\\pi}{12}x) + 15");
  states("Equation(y, sin(x * PI / 12) * 4 + 15)",
    ["y = 4\\sin\\left(\\frac{\\pi x}{12}\\right) + 15", "y = 4\\sin(\\frac{\\pi}{12}x) + 15", "y = 15 + 4\\sin \\frac{\\pi x}{12}", "y = 4\\cos\\left(\\frac{\\pi x}{12} - \\frac{\\pi}{2}\\right) + 15"],
    ["y = 4\\sin\\left(\\frac{\\pi x}{6}\\right) + 15", "y = 4\\cos\\left(\\frac{\\pi x}{12}\\right) + 15", "y = 15\\sin\\left(\\frac{\\pi x}{12}\\right) + 4", "y = 4\\sin\\left(\\frac{x}{12}\\right) + 15"]);
  printed('Equation(r, sin(P("θ")) * 6)', "r = 6\\sin(\\theta)");
  states('Equation(r, sin(P("θ")) * 6)', ["r = 6\\sin\\theta", "r = 6\\sin θ", "6\\sin\\theta = r"], ["r = 6\\cos\\theta", "r = 3\\sin\\theta", "r = \\sin 6\\theta"]);
});
test("a function of a letter has its exact value where a number is put in", () => {
  assert.equal(worked("sin(x * 3).at(PI / 18)"), "1/2");
  assert.equal(worked("(sin(x) * 4 + 15).at(PI / 2)"), "19");
  assert.equal(worked("sin(PI / 6)"), "1/2");
  assert.equal(worked("atan(1)"), "\\frac{\\pi}{4}");
  assert.equal(worked("asin(1 / 2)"), "\\frac{\\pi}{6}");
  assert.equal(worked("ln(x).at(E)"), "1");
  assert.equal(worked("(root(x - 4) + 1).at(13)"), "4");
  assert.equal(worked("(abs(x - 3) * 2 + 1).at(1)"), "5");
  assert.equal(worked("(pow(2, n - 1) * 5).at(4)"), "40");
  refused("root(x * 2).at(-1)", /real root|even root of negative number is not real/);
});

/* ---------- derivatives ---------- */

test("a derivative is taken by the product, quotient and chain rules", () => {
  printed("(x ^ 2 * sin(x)).derivative()", "2x\\sin x + x^{2}\\cos x");
  printed("(ln(x) / x).derivative()", "\\frac{1 - \\ln x}{x^{2}}");
  printed("exp(x * 3).derivative()", "3e^{3x}");
  printed("root(x ^ 2 + 1).derivative()", "\\frac{x}{\\sqrt{x^2 + 1}}");
  printed("tan(x).derivative()", "\\sec^{2} x");
  states("pow(2, x).derivative()", ["2^{x}\\ln 2"]);
  printed("(sin(x * 3) ^ 2).derivative()", "6\\sin(3x)\\cdot \\cos(3x)");
  printed("(x * exp(x)).derivative()", "e^{x} + xe^{x}");
  printed("ln(x ^ 2 + 1).derivative()", "\\frac{2x}{x^2 + 1}");
  printed("(cos(x) / x).derivative()", "-\\frac{x\\sin x + \\cos x}{x^2}");
  printed("atan(x).derivative()", "\\frac{1}{x^2 + 1}");
  printed("asin(x).derivative()", "\\frac{1}{\\sqrt{-x^{2} + 1}}");
  printed("exp(-x ^ 2).derivative()", "-2xe^{-x^{2}}");
  printed("root(x, 3).derivative()", "\\frac{1}{3(\\sqrt[3]{x})^{2}}");
  printed("abs(x - 1).derivative()", "\\frac{x - 1}{|x - 1|}");
  assert.equal(worked("(x * ln(x) - x).derivative()"), "\\ln x");
  assert.equal(worked("sin(x).derivative().derivative()"), "-\\sin x");
  assert.equal(worked("(x ^ 2 * sin(x)).derivative().at(PI)"), "-\\pi^{2}");
  assert.equal(worked("ln(x).derivative().at(4)"), "1/4");
});
test("a derivative is stated in any order and factored, and a rule misapplied is not confirmed", () => {
  states("(x ^ 2 * sin(x)).derivative()", ["2x\\sin x + x^2\\cos x", "x^2\\cos x + 2x\\sin x", "x(2\\sin x + x\\cos x)", "x^{2}\\cos(x) + 2x\\sin(x)"],
    ["2x\\cos x", "2x\\sin x - x^2\\cos x", "2x\\sin x + x^2\\sin x", "x^2\\cos x"]);
  states("(ln(x) / x).derivative()", ["\\frac{1 - \\ln x}{x^2}", "\\frac{1 - \\ln(x)}{x^{2}}", "\\frac{1}{x^2} - \\frac{\\ln x}{x^2}"], ["\\frac{\\ln x - 1}{x^2}", "\\frac{1}{x^2}", "\\frac{1 - \\ln x}{x}"]);
  states("exp(x * 3).derivative()", ["3e^{3x}", "3 e^{3x}", "3\\exp(3x)"], ["e^{3x}", "3xe^{3x}", "3e^{3}"]);
  states("(root(x) * 3).derivative()", ["\\frac{3}{2\\sqrt{x}}", "\\frac{3}{2}x^{-1/2}", "\\frac{3\\sqrt{x}}{2x}", "\\frac{3}{2x^{1/2}}"], ["\\frac{3}{\\sqrt{x}}", "\\frac{3}{2}\\sqrt{x}"]);
});

/* ---------- antiderivatives and areas ---------- */

test("an antiderivative is found by the table, by parts, by substitution and by partial fractions", () => {
  printed("cos(x * 3).integral()", "\\frac{1}{3}\\sin(3x) + C");
  printed("(x * exp(x)).integral()", "xe^{x} - e^{x} + C");
  printed("(sec(x) ^ 2).integral()", "\\tan x + C");
  printed("exp(x * 2).integral()", "\\frac{1}{2}e^{2x} + C");
  printed("(x * cos(x)).integral()", "x\\sin x + \\cos x + C");
  printed("ln(x).integral()", "x\\ln x - x + C");
  printed("(1 / (x ^ 2 + 1)).integral()", "\\arctan x + C");
  printed("(x / (x ^ 2 + 1)).integral()", "\\frac{1}{2}\\ln(x^{2} + 1) + C");
  printed("root(x).integral()", "\\frac{2x\\sqrt{x}}{3} + C");
  printed("(sin(x) ^ 2).integral()", "\\frac{x - \\sin x\\cdot \\cos x}{2} + C");
  printed("(x * 2 * exp(x ^ 2)).integral()", "e^{x^{2}} + C");
  printed("pow(2, x).integral()", "\\frac{2^{x}}{\\ln 2} + C");
  printed("(1 / (x ^ 3 + x)).integral()", "\\ln|x| - \\frac{1}{2}\\ln(x^{2} + 1) + C");
  states("(1 / (x ^ 2 * (x + 1))).integral()", ["\\ln|x + 1| - \\frac{1}{x} - \\ln|x| + C"]);
  printed("((x + 3) / (x ^ 2 + x * 2 + 5)).integral()", "\\frac{1}{2}\\ln(x^2 + 2x + 5) + \\arctan(\\frac{1}{2}x + \\frac{1}{2}) + C");
});
test("a log that an integral brings in is written with bars, and one the function had keeps its own writing", () => {
  printed("(1 / x).integral()", "\\ln|x| + C");
  printed("(3 / (x * 2 + 1)).integral()", "\\frac{3}{2}\\ln|2x + 1| + C");
  printed("tan(x).integral()", "-\\ln|\\cos x| + C");
  printed("(1 / (x ^ 2 - 1)).integral()", "-\\frac{1}{2}\\ln|x + 1| + \\frac{1}{2}\\ln|x - 1| + C");
  printed("(ln(x) / x).integral()", "\\frac{(\\ln x)^{2}}{2} + C");
  printed("(1 / (x * ln(x))).integral()", "\\ln|\\ln x| + C");
  printed("(exp(x) / (exp(x) + 1)).integral()", "\\ln(e^{x} + 1) + C");
});
test("an antiderivative is stated with any constant, with its bars, and not without its constant", () => {
  states("(1 / x).integral()", ["\\ln|x| + C", "\\ln |x| + c", "\\ln\\left|x\\right| + C", "\\ln|x| + K", "\\ln|2x| + C", "\\frac{1}{2}\\ln(x^2) + C"],
    ["\\ln x", "\\frac{1}{x} + C", "-\\frac{1}{x^2} + C", "\\ln|x| + x", "\\ln x + C", "\\ln(-x) + C"]);
  states("tan(x).integral()", ["-\\ln|\\cos x| + C", "\\ln|\\sec x| + C"], ["\\ln|\\cos x| + C", "\\sec^2 x + C", "-\\ln|\\sin x| + C", "-\\ln(\\cos x) + C", "\\ln(\\sec x) + C"]);
  states("(1 / (x + 1)).integral()", ["\\ln|x + 1| + C"], ["\\ln(x + 1) + C"]);
  states("cot(x).integral()", ["\\ln|\\sin x| + C"], ["\\ln(\\sin x) + C"]);
  // With x said to be above zero, ln x + C is every antiderivative of 1/x there, and the key prints it so.
  states("(1 / x).integral()", ["\\ln x + C"], ["\\ln(-x) + C"], { x: "positive" });
  states("cos(x * 3).integral()", ["\\frac{1}{3}\\sin 3x + C", "\\frac{\\sin 3x}{3} + C", "C + \\frac{1}{3}\\sin(3x)"], ["3\\sin 3x + C", "\\sin 3x + C", "-\\frac{1}{3}\\sin 3x + C", "\\frac{1}{3}\\sin 3x"]);
  states("(x * exp(x)).integral()", ["xe^x - e^x + C", "e^x(x - 1) + C", "(x - 1)e^{x} + C"], ["xe^x + e^x + C", "xe^x + C", "\\frac{1}{2}x^2e^x + C"]);
  states("(1 / (x ^ 2 - 1)).integral()", ["\\frac{1}{2}\\ln|x - 1| - \\frac{1}{2}\\ln|x + 1| + C", "\\frac{1}{2}\\ln\\left|\\frac{x-1}{x+1}\\right| + C"], ["\\frac{1}{2}\\ln|x - 1| + \\frac{1}{2}\\ln|x + 1| + C", "\\ln|x^2 - 1| + C"]);
});
test("a sum that came in as one fraction is integrated part by part", () => {
  printed("(3 / (x ^ 2 + 1) - 3 / x).integral()", "3\\arctan x - 3\\ln|x| + C");
  printed("(sec(x) ^ 2 + 1 / x).integral()", "\\tan x + \\ln|x| + C");
  printed("(exp(x) / (exp(x) + 1) - 2 / (x + 1)).integral()", "\\ln(e^{x} + 1) - 2\\ln|x + 1| + C");
  printed("(x / (x ^ 2 + 4) + x / root(x ^ 2 + 2)).integral()", "\\frac{1}{2}\\ln(x^{2} + 4) + \\sqrt{x^{2} + 2} + C");
});
test("an antiderivative past what is worked out is refused, and the area is found in decimals", () => {
  refused("exp(x ^ 2).integral()", /No elementary antiderivative in this class/);
  refused("(sin(x) / x).integral()", /No elementary antiderivative in this class/);
  refused("(1 / ln(x)).integral()", /No elementary antiderivative in this class/);
  assert.equal(worked("rounded(integral(exp(-x ^ 2), 0, 1), 0.001)"), "747/1000");
  // A quarter circle has no antiderivative here, and its area in decimals is π/4, its slope unbounded at 1.
  refused("root(1 - x ^ 2).integral()", /No elementary antiderivative in this class/);
  assert.equal(worked("rounded(integral(root(1 - x ^ 2), 0, 1), 0.001)"), "157/200");
});
test("an area is exact: a log, a power of e, π, or a plain number", () => {
  assert.equal(worked("(1 / x).integral(1, 3)"), "\\ln 3");
  assert.equal(worked("exp(x).integral(0, 1)"), "e - 1");
  assert.equal(worked("sin(x).integral(0, PI)"), "2");
  assert.equal(worked("(sec(x) ^ 2).integral(0, PI / 4)"), "1");
  assert.equal(worked("(x * exp(x)).integral(0, 1)"), "1");
  assert.equal(worked("cos(x).integral(0, PI / 6)"), "1/2");
  assert.equal(worked("(1 / (x ^ 2 + 1)).integral(0, 1)"), "\\frac{\\pi}{4}");
  assert.equal(worked("root(x).integral(0, 4)"), "16/3");
  assert.equal(worked("(2 / (x + 1)).integral(0, 3)"), "\\ln 16");
  assert.equal(worked("(x ^ 2).integral(1, 3)"), "26/3");
  assert.equal(worked("rounded(exp(x).integral(0, 1), 0.001)"), "859/500");
  states("(1 / x).integral(1, 3)", ["\\ln 3", "\\ln(3)", "ln 3"], ["1.0986", "1.1", "\\ln 9 - \\ln 3", "\\frac{\\ln 9}{2}", "\\ln 2", "\\frac{2}{3}"]);
  states("exp(x).integral(0, 1)", ["e - 1", "-1 + e"], ["1.718", "e", "e^1 - 1", "e - 1 + 0", "e + 1"]);
});
test("an area with an end far out or at a break is the limit, and one that grows without end is refused", () => {
  assert.equal(worked('(1 / x ^ 2).integral(1, "inf")'), "1");
  assert.equal(worked('exp(-x).integral(0, "inf")'), "1");
  assert.equal(worked('(4 / (x ^ 2 + 1)).integral(0, "inf")'), "2\\pi");
  assert.equal(worked("ln(x).integral(0, 1)"), "-1");
  assert.equal(worked("(1 / root(x)).integral(0, 4)"), "4");
  refused('(1 / x).integral(1, "inf")', /This area has no value: it grows without end, so the integral diverges\./);
});
test("an area takes the antiderivative with its bars, so a log of a number below zero never comes into it", () => {
  assert.equal(worked("(1 / x).integral(-3, -1)"), "-\\ln 3");
  assert.equal(worked("tan(x).integral(2, 3)"), "-\\ln|\\cos 3| + \\ln|\\cos 2|");
  assert.equal(worked("cot(x).integral(4, 5)"), "\\ln|\\sin 5| - \\ln|\\sin 4|");
  assert.equal(worked("rounded(tan(x).integral(2, 3), 0.001)"), "-867/1000");
  states("tan(x).integral(2, 3)", ["\\ln|\\cos 2| - \\ln|\\cos 3|"], ["\\ln(\\cos 2) - \\ln(\\cos 3)"]);
  refused("(1 / x).integral(-1, 1)", /The integration interval includes an excluded input/);
});
test("an area across a break in the function is refused, also where the bottom only touches zero", () => {
  const excluded = /The integration interval includes an excluded input\./;
  refused("(1 / x ^ 2).integral(-1, 1)", excluded);
  refused("(1 / (x - 1) ^ 2).integral(0, 7)", excluded);
  assert.equal(worked("(1 / (x - 1) ^ 2).integral(2, 7)"), "5/6");
  assert.equal(worked("(sec(x) ^ 2).integral(0, 1)"), "\\tan 1");
});

/* ---------- limits ---------- */

test("a limit is found where top and bottom both come to nothing, and far out", () => {
  assert.equal(worked("limit(sin(x) / x, 0)"), "1");
  assert.equal(worked("limit((1 - cos(x)) / x ^ 2, 0)"), "1/2");
  assert.equal(worked("limit((exp(x) - 1) / x, 0)"), "1");
  assert.equal(worked("limit(sin(x * 5) / sin(x * 2), 0)"), "5/2");
  assert.equal(worked("limit(tan(x) / x, 0)"), "1");
  assert.equal(worked("limit((root(x + 5) - root(5)) / x, 0)"), "\\frac{\\sqrt{5}}{10}");
  assert.equal(worked("limit((x ^ 2 - 1) / (x - 1), 1)"), "2");
  assert.equal(worked('limit(pow(1 + 1 / x, x), "inf")'), "e");
  assert.equal(worked('limit(x * exp(-x), "inf")'), "0");
  assert.equal(worked('limit(ln(x) / x, "inf")'), "0");
  assert.equal(worked('limit(atan(x), "inf")'), "\\frac{\\pi}{2}");
  assert.equal(worked("limit(x * sin(1 / x), 0)"), "0");
  states("limit((root(x + 5) - root(5)) / x, 0)", ["\\frac{\\sqrt{5}}{10}", "\\frac{1}{10}\\sqrt{5}"], ["\\frac{1}{\\sqrt{5}}", "0", "0.2236", "\\frac{\\sqrt{5}}{5}"]);
});
test("a limit that grows without end, or that has none, says so", () => {
  assert.equal(worked('limit(1 / x, 0, "right")'), "\\infty");
  assert.equal(worked('limit(ln(x), 0, "right")'), "-\\infty");
  assert.equal(worked('limit(exp(x) / x ^ 2, "inf")'), "\\infty");
  assert.equal(worked("limit(1 / x, 0)"), "does not exist");
  assert.equal(worked('limit(sin(x), "inf")'), "does not exist");
  assert.equal(worked("limit(sin(1 / x), 0)"), "does not exist");
  assert.equal(worked("limit(abs(x) / x, 0)"), "does not exist");
});

/* ---------- a letter under a root ---------- */

// What a pack says of its letters: letters = { x = "positive" }, and with y too.
const X = { x: "positive" }, BOTH = { x: "positive", y: "positive" };

test("a letter stands for any real number, so nothing it works out is wrong where the letter is below zero", () => {
  printed("root(x ^ 2)", "|x|");
  printed("root(x ^ 6)", "x^2|x|");
  printed("root(x ^ 3)", "x\\sqrt{x}");
  printed("root((x - 1) ^ 2)", "|x - 1|");
  printed('root(P("x^2-2x+1"))', "|x - 1|");
  printed("root(x ^ 2, 6)", "\\sqrt[3]{|x|}");
  printed("root((x - 1) ^ 2, 6)", "\\sqrt[3]{|x - 1|}");
  printed("root(sin(x) ^ 2)", "|\\sin x|");
  printed("pow(x ^ 2, 1 / 2)", "|x|");
  // An even root of an even power is of the size of the letter also where the root left is even: the fourth root
  // of x^2 is √|x|, which has a value where x is below zero, and √x has none.
  printed("root(x ^ 2, 4)", "\\sqrt{|x|}");
  printed("root(x ^ 4, 8)", "\\sqrt{|x|}");
  printed("root(x ^ 2, 8)", "\\sqrt[4]{|x|}");
  printed("root(x ^ 6, 4)", "|x|\\sqrt{|x|}");
  printed("root(sin(x) ^ 2, 4)", "\\sqrt{|\\sin x|}");
  printed("pow(x ^ 2, 1 / 4)", "\\sqrt{|x|}");
  printed("root(x ^ 3, 4)", "\\sqrt[4]{x^{3}}");
  assert.equal(worked("root(x ^ 2, 4).at(-4)"), "2");
  assert.equal(worked("root(x ^ 6, 4).at(-4)"), "8");
  states("root(x ^ 2, 4)", ["\\sqrt{|x|}"], ["\\sqrt{x}", "\\sqrt[4]{x^2}"]);
  states("root(x ^ 2, 4)", ["\\sqrt{x}"], ["\\sqrt{|x|}"], X);
  printed("root(x ^ 6, 4)", "x\\sqrt{x}", X);
  printed("ln(x ^ 2)", "\\ln(x^{2})");
  printed("ln(x ^ 3)", "\\ln(x^{3})");
  printed("ln(x * y)", "\\ln(xy)");
  assert.equal(worked("root(x ^ 2).at(-3)"), "3");
  assert.equal(worked("root(x ^ 2).integral(-1, 1)"), "1");
  assert.equal(worked("limit(root(x ^ 2) / x, 0)"), "does not exist");
  assert.equal(worked("abs(x) - root(x ^ 2)"), "0");
  refused('Equation(root(x), -3).solvedFor("x")', /No real solution exists in the domain/);
  states("root(x ^ 2)", ["|x|", "|-x|"], ["x", "-x", "\\sqrt{x^2}"]);
  states("root((x - 1) ^ 2)", ["|x - 1|", "|1 - x|"], ["x - 1", "1 - x"]);
  states("ln(x * y)", ["\\ln(xy)", "\\ln xy"], ["\\ln x + \\ln y"]);
});
test("a product of roots is printed so that it is read back as itself", () => {
  // An odd root of a product is the product of the roots, for every real number, so one radical holds them all.
  printed("root(x * 2, 3) * root(x + 2, 3) ^ 2", "\\sqrt[3]{2x}(\\sqrt[3]{x + 2})^{2}");
  printed("root(x + 1, 3) * root(x - 1, 3)", "\\sqrt[3]{x + 1}\\sqrt[3]{x - 1}");
  printed("root(x + 1, 3) / (root(x - 1, 3) * root(x, 3))", "\\frac{\\sqrt[3]{x + 1}}{\\sqrt[3]{x - 1}\\sqrt[3]{x}}");
  states("root(x ^ 2 - 1, 3)", ["\\sqrt[3]{x^2 - 1}", "\\sqrt[3]{x + 1}\\sqrt[3]{x - 1}"]);
  // An even root is not: √x √(x + 1) has no value at x = −2, and √(x^2 + x) has one. Each sum keeps its own root.
  printed("root(x + 1) * root(x - 1)", "\\sqrt{x + 1}\\sqrt{x - 1}");
  printed("root(x * 2) * root(x + 1)", "\\sqrt{2x}\\sqrt{x + 1}");
  printed("root(x, 4) * root(x + 1, 4)", "\\sqrt[4]{x}\\sqrt[4]{x + 1}");
  printed("root(x + 1) / (root(x - 1) * root(x))", "\\frac{\\sqrt{x + 1}}{\\sqrt{x - 1}\\sqrt{x}}");
  printed("root(x * 2 + 2)", "\\sqrt{2x + 2}");
  states("root(x + 1) * root(x - 1)", ["\\sqrt{x + 1}\\sqrt{x - 1}"], ["\\sqrt{x^2 - 1}"]);
  // The root of the product has a value below −1, and the product of the roots does not.
  assert.equal(worked("root(x ^ 2 - 1).at(-2)"), "\\sqrt{3}");
  refused("(root(x + 1) * root(x - 1)).at(-2)", /real|value|below/);
});

test("a letter the pack says is above zero is worked with as a book that says so works with it", () => {
  printed("root(x ^ 2)", "x", X);
  printed("root(x ^ 6)", "x^3", X);
  printed("ln(x ^ 2)", "\\ln(x^{2})", X);
  printed("ln(x * y)", "\\ln(xy)", BOTH);
  printed("abs(x)", "x", X);
  printed("(1 / x).integral()", "\\ln x + C", X);
  // A factor that is not a letter it names is still any real number.
  printed("root((x - 1) ^ 2)", "|x - 1|", X);
  // The key is in simplest form: bars on a letter above zero are left to take off. A student who writes |x| is
  // still right (elementary-grading.test.mjs).
  states("root(x ^ 2)", ["x"], ["|x|", "-x", "x^2", "\\sqrt{x^2}"], X);
  states("ln(x * y)", ["\\ln x + \\ln y", "\\ln(xy)"], ["\\ln x - \\ln y"], BOTH);
  // Only the letters named: y is still any real number.
  states("root(x ^ 2 * y ^ 2)", ["x|y|", "|y|x", "|xy|"], ["xy", "x^2|y|"], X);
});

test("a root of letters brings out what it can, and roots multiply and add", () => {
  printed("root(x ^ 3 * 12)", "2x\\sqrt{3x}");
  // With both letters above zero, y comes out of the root whole, and x leaves the 2x under it.
  printed("root(x ^ 5 * y ^ 2 * 18)", "3x^2y\\sqrt{2x}", BOTH);
  printed("root(x ^ 4 * 16, 3)", "2x\\sqrt[3]{2x}");
  printed("root(x * 12) + root(x * 27)", "5\\sqrt{3x}");
  printed("1 / root(x)", "\\frac{1}{\\sqrt{x}}");
  // Two even roots are one root of the product or the fraction only where that reads back as them: √x √y has no value
  // at x = y = −1, and √(xy) has one.
  printed("root(x) / root(x + 1)", "\\frac{\\sqrt{x}}{\\sqrt{x + 1}}");
  printed("root(x / (x + 1))", "\\sqrt{\\frac{x}{x + 1}}");
  printed("root(x) * root(y)", "\\sqrt{x}\\sqrt{y}");
  printed("root(x) * root(y)", "\\sqrt{x}\\sqrt{y}", BOTH);
  printed("root(x) * root((x + 1) ^ 2 + 1)", "\\sqrt{x}\\sqrt{x^{2} + 2x + 2}");
  // A letter stands for any real number: the root of its square is |x|, unless the pack says it is above zero.
  assert.equal(worked("root(x ^ 2)"), "|x|");
  // So two letters under one even root stay under it together: xy is above zero where both are below it.
  printed("root(x ^ 3 * y)", "|x|\\sqrt{xy}");
  printed("root(x ^ 3 * y)", "x\\sqrt{xy}", BOTH);
  printed("root(x * -2)", "\\sqrt{-2x}");
  printed("root(x * y) / y", "\\frac{\\sqrt{xy}}{y}");
  assert.equal(worked('root(x * y).at(record("x", -1, "y", -4))'), "2");
  assert.equal(worked('root(x ^ 3 * y).at(record("x", -1, "y", -4))'), "2");
  assert.equal(worked('root(x / y).at(record("x", -1, "y", -4))'), "1/2");
  assert.equal(worked('(root(x * y) / y).at(record("x", -1, "y", -4))'), "-1/2");
  refused('(root(x) * root(y)).at(record("x", -1, "y", -4))', /real root|even root of negative number is not real/);
});
test("bars to an even power are left to drop in a stated answer", () => {
  states("abs(sin(x)) ^ 2", ["\\sin^2 x", "(\\sin x)^2"], ["|\\sin x|^2", "(|\\sin x|)^{2}"]);
  states("abs(x + 1) ^ 2 * sin(x)", ["(x^2 + 2x + 1)\\sin x", "(x + 1)^2\\sin x"], ["|x + 1|^2\\sin x"]);
  states("abs(sin(x)) ^ 4", ["\\sin^4 x"], ["|\\sin x|^4"]);
  // To an odd power the bars stay.
  states("abs(x) ^ 3", ["|x|^3", "x^2|x|"], ["x^3"]);
});

test("a root of letters is stated in simplest form or as a fraction power, and not with a factor left under it", () => {
  states("root(x ^ 3 * 12)", ["2x\\sqrt{3x}", "2x\\sqrt{3}\\sqrt{x}", "2\\sqrt{3}x^{3/2}", "2\\sqrt{3}x^{\\frac{3}{2}}"], ["\\sqrt{12x^3}", "2\\sqrt{3x^3}", "x\\sqrt{12x}", "2x\\sqrt{3}", "4x\\sqrt{3x}"]);
  states("root(x - 4) + 1", ["\\sqrt{x - 4} + 1", "1 + \\sqrt{x-4}", "(x-4)^{1/2} + 1"], ["\\sqrt{x + 4} + 1", "\\sqrt{x} - 2 + 1", "\\sqrt{x - 3}"]);
});
test("a formula is solved for a letter that is squared, cubed or under a root", () => {
  printed('Equation(P("A"), r ^ 2 * PI).solvedFor("r")', "r = \\sqrt{\\frac{A}{\\pi}}");
  printed('Equation(P("V"), r ^ 3 * PI * 4 / 3).solvedFor("r")', "r = \\sqrt[3]{\\frac{3V}{4\\pi}}");
  printed('Equation(P("T"), root(P("L") / P("g")) * PI * 2).solvedFor("L")', "L = \\frac{T^2g}{4\\pi^{2}}");
  printed('Equation(P("c") ^ 2, a ^ 2 + P("b") ^ 2).solvedFor("a")', "a = \\sqrt{-b^2 + c^2}");
  printed('Equation(P("E"), P("m") * P("v") ^ 2 / 2).solvedFor("v")', "v = \\sqrt{\\frac{2E}{m}}");
  assert.equal(worked('Equation(root(x + 3), 5).solvedFor("x")'), "x = 22");
  states('Equation(P("A"), r ^ 2 * PI).solvedFor("r")', ["r = \\sqrt{\\frac{A}{\\pi}}", "r = \\frac{\\sqrt{A}}{\\sqrt{\\pi}}", "r = \\frac{\\sqrt{A\\pi}}{\\pi}"], ["r = \\frac{A}{\\pi}", "r = \\sqrt{A\\pi}", "r = \\sqrt{\\frac{\\pi}{A}}", "r = \\frac{\\sqrt{A}}{\\pi}"]);
  // √(2E/m) has a value where E and m are both below zero: √(2E) over √m has none there, and √(2Em) over m is below
  // zero there. They are the answer where the pack says E and m are above zero.
  const energy = 'Equation(P("E"), P("m") * P("v") ^ 2 / 2).solvedFor("v")';
  states(energy, ["v = \\sqrt{\\frac{2E}{m}}"], ["v = \\frac{2E}{m}", "v = \\sqrt{\\frac{4E}{2m}}", "v = \\sqrt{\\frac{E}{m}}", "v = \\sqrt{2Em}", "v = \\frac{\\sqrt{2E}}{\\sqrt{m}}", "v = \\frac{\\sqrt{2Em}}{m}"]);
  states(energy, ["v = \\sqrt{\\frac{2E}{m}}", "v = \\frac{\\sqrt{2E}}{\\sqrt{m}}", "v = \\frac{\\sqrt{2Em}}{m}"], ["v = \\sqrt{\\frac{4E}{2m}}", "v = \\sqrt{2Em}"], { E: "positive", m: "positive" });
  printed(energy, "v = \\sqrt{\\frac{2E}{m}}", { E: "positive", m: "positive" });
});
test("solving for a letter to an even power gives the root above zero, and a letter in two powers is refused", () => {
  assert.equal(worked('Equation(x ^ 2, 4).solvedFor("x")'), "x = 2");
  refused('Equation(x ^ 2 + x, 4).solvedFor("x")', /Isolate a single power in a formula\. Use roots for multiple solutions\./);
});

/* ---------- logs and e ---------- */

test("a log that is not a fraction is exact, and one that is a fraction is the fraction", () => {
  printed("ln(3)", "\\ln 3");
  printed("log(5, 3)", "\\frac{\\ln 5}{\\ln 3}");
  printed("log(12, 8)", "\\frac{\\ln 12}{\\ln 8}");
  printed("log(x, 10)", "\\log_{10}(x)");
  printed("log(x, 2) * 3 + 1", "3\\log_{2}(x) + 1");
  printed("E - 1", "e - 1");
  printed("E ^ 2 * 3", "3e^{2}");
  printed("E * 2 - 3", "2e - 3");
  states("ln(5 / 2) * 5", ["5\\ln\\left(\\frac{5}{2}\\right)"]);
  assert.equal(worked("log(8, 2)"), "3");
  assert.equal(worked("log(27, 9)"), "3/2");
  assert.equal(worked("log(1 / 8, 2)"), "-3");
  assert.equal(worked("ln(E ^ 3)"), "3");
  assert.equal(worked("exp(ln(5))"), "5");
  assert.equal(worked("exp(1)"), "e");
  assert.equal(worked("exp(0)"), "1");
  assert.equal(worked("rounded(ln(3), 0.001)"), "1099/1000");
  assert.equal(worked("rounded(log(5, 3), 0.01)"), "73/50");
  refused("ln(-2)", /ln needs a positive real number/);
  refused("ln(0)", /ln needs a positive real number/);
});
test("the logs of numbers are one log, and the log of a product of letters is written out", () => {
  printed("ln(6) - ln(2)", "\\ln 3");
  printed("ln(2) + ln(3) * 2", "\\ln 18");
  printed("ln(8)", "\\ln 8");
  printed("ln(1 / 2)", "-\\ln 2");
  printed("ln(x ^ 2 * y)", "\\ln(x^2y)");
  printed("ln(x ^ 2 * y)", "\\ln(x^2y)", BOTH);
  states("ln(x * E)", ["\\ln x + 1"]);
  // One log of a number too long to read is kept as the logs it is made of.
  printed("ln(5) * 25 / 32 - ln(2) * 23 / 16", "\\frac{25\\ln 5}{32} - \\frac{23\\ln 2}{16}");
  states("ln(2) + ln(3) * 2", ["\\ln 18", "\\ln(18)"], ["\\ln 2 + 2\\ln 3", "\\ln 2 + \\ln 9", "2.89", "\\ln 12"]);
  states("ln(8)", ["3\\ln 2", "\\ln 8"], ["\\ln 4 + \\ln 2", "2.079", "\\ln 6"]);
  states("ln(x ^ 2 * y)", ["2\\ln|x| + \\ln y", "\\ln(x^2y)", "\\ln x^2 + \\ln y"], ["2\\ln x + \\ln y", "2\\ln x + y", "\\ln(2x + y)", "2\\ln(xy)"]);
  // Bars on a letter above zero are left to take off, as a factor left under a root is.
  states("ln(x ^ 2 * y)", ["2\\ln x + \\ln y", "\\ln(x^2y)"], ["2\\ln|x| + \\ln y", "2\\ln x + y", "\\ln(2x + y)", "2\\ln(xy)"], BOTH);
});
test("an exact log is stated in any base, and a decimal for it is not confirmed", () => {
  states("log(5, 3)", ["\\log_3 5", "\\log_{3} 5", "\\frac{\\ln 5}{\\ln 3}", "\\frac{\\log 5}{\\log 3}"], ["\\log_5 3", "1.465", "\\frac{\\ln 3}{\\ln 5}", "\\frac{5}{3}", "\\ln 5 - \\ln 3"]);
  states("ln(3)", ["\\ln 3", "\\ln(3)", "ln 3", "\\log_e 3"], ["1.0986", "\\ln 9 - \\ln 3", "\\frac{\\ln 9}{2}", "\\log 3"]);
  states("-(ln(2) / 6)", ["-\\frac{\\ln 2}{6}", "-\\frac{1}{6}\\ln 2", "\\frac{-\\ln 2}{6}"], ["-0.1155", "\\frac{\\ln 2}{6}", "-\\ln 12"]);
});
test("an equation with the letter in a power or in a log is solved exactly", () => {
  printed('Equation(pow(3, x), 5).solvedFor("x")', "x = \\frac{\\ln 5}{\\ln 3}");
  states('Equation(pow(1.04, t) * 1500, 3000).solvedFor("t")', ["t = \\frac{\\ln 2}{\\ln 1.04}"]);
  printed('Equation(exp(x * 2), 7).solvedFor("x")', "x = \\frac{\\ln 7}{2}");
  printed('Equation(ln(x), 2).solvedFor("x")', "x = e^{2}");
  printed('Equation(pow(2, x + 1), 20).solvedFor("x")', "x = \\frac{\\ln 10}{\\ln 2}");
  printed('Equation(P("A"), P("P") * exp(r * t)).solvedFor("t")', "t = \\frac{\\ln(\\frac{A}{P})}{r}");
  printed('Equation(P("A"), P("P") * exp(r * t)).solvedFor("t")', "t = \\frac{\\ln(\\frac{A}{P})}{r}", { A: "positive", P: "positive" });
  assert.equal(worked('Equation(log(x, 2), 5).solvedFor("x")'), "x = 32");
  assert.equal(worked('Equation(pow(1 / 2, t / 8) * 80, 10).solvedFor("t")'), "t = 24");
  states('Equation(pow(3, x), 5).solvedFor("x")', ["x = \\log_3 5", "x = \\frac{\\ln 5}{\\ln 3}", "x = \\frac{\\log 5}{\\log 3}"], ["x = \\log_5 3", "x = 1.46", "x = \\frac{5}{3}", "x = \\ln 5 - \\ln 3"]);
  states('Equation(pow(1.04, t) * 1500, 3000).solvedFor("t")', ["t = \\frac{\\ln 2}{\\ln 1.04}", "t = \\log_{1.04} 2", "t = \\frac{\\log 2}{\\log 1.04}"], ["t = 17.67", "t = \\frac{\\ln 1.04}{\\ln 2}", "t = \\frac{\\ln 3000}{\\ln 1.04}"]);
});

/* ---------- the letter in a power ---------- */

test("a power with the letter in it prints as a class writes it", () => {
  states("pow(2, n - 1) * 5", ["5 \\cdot 2^{n - 1}"]);
  printed("pow(2 / 3, n - 1) * 27", "27(\\frac{2}{3})^{n - 1}");
  printed("pow(-2, n - 1) * 3", "3(-2)^{n - 1}");
  states("pow(1.04, t) * 1500", ["1500 \\cdot 1.04^{t}"]);
  printed("pow(0.5, k)", "(\\frac{1}{2})^{k}");
  printed("pow(2, n) - 1", "2^{n} - 1");
  states("pow(2, n) * 12", ["12 \\cdot 2^{n}"]);
  printed("a * pow(r, n - 1)", "ar^{n - 1}");
  printed('P("P") * pow(r + 1, t)', "P(r + 1)^{t}");
  printed("pow(x, n)", "x^{n}");
  states("exp(x) ^ 2", ["e^{2x}"]);
});
test("the laws of exponents hold with the letter in the power", () => {
  states("pow(2, n) * pow(2, 3)", ["2^{n + 3}"]);
  states("pow(2, n) * pow(3, n)", ["6^{n}"]);
  assert.equal(worked("pow(2, n + 1) / pow(2, n)"), "2");
  assert.equal(worked("pow(4, n) / pow(2, n)"), "2^{n}");
  assert.equal(worked("pow(3, n * 2)"), "9^{n}");
  assert.equal(worked("pow(2, n) * 3 - pow(2, n)"), "2^{n + 1}");
  assert.equal(worked("exp(x) * exp(-x)"), "1");
  assert.equal(worked("pow(2, 10)"), "1024");
  assert.equal(worked("pow(2, 1 / 2)"), "\\sqrt{2}");
  assert.equal(worked("pow(2, -3)"), "1/8");
  assert.equal(worked("(pow(1.04, t) * 1500).at(2)"), "8112/5");
  assert.equal(worked("(pow(1 / 2, t / 8) * 80).at(24)"), "10");
});
test("an nth term and a growth formula are stated in their usual writings, and a shifted power is not confirmed", () => {
  states("pow(2, n - 1) * 5", ["5 \\cdot 2^{n-1}", "5(2)^{n - 1}", "5 \\times 2^{n-1}", "\\frac{5}{2} \\cdot 2^n"], ["5 \\cdot 2^n", "10^{n-1}", "5 \\cdot 2^{n+1}", "2 \\cdot 5^{n-1}", "5 \\cdot 2n - 1"]);
  states("pow(2 / 3, n - 1) * 27", ["27\\left(\\frac{2}{3}\\right)^{n-1}", "27(\\frac{2}{3})^{n-1}"], ["27 \\cdot \\frac{2}{3} \\cdot (n-1)", "27\\left(\\frac{2}{3}\\right)^{n}", "18^{n-1}"]);
  states("pow(-2, n - 1) * 3", ["3(-2)^{n-1}", "3 \\cdot (-2)^{n - 1}"], ["3 \\cdot -2^{n-1}", "-3(2)^{n-1}", "(-6)^{n-1}"]);
  states("pow(1.04, t) * 1500", ["1500(1.04)^t", "1500 \\cdot 1.04^{t}", "1500\\left(\\frac{26}{25}\\right)^t"], ["1500(1.4)^t", "1500(0.04)^t", "1500 \\cdot 1.04t", "1560^t"]);
  states('Equation(P("A"), pow(1.04, t) * 1500)', ["A = 1500(1.04)^t", "A = 1500 \\cdot 1.04^{t}"], ["A = 1500(1.04)t", "A = 1500(1.4)^t"]);
  states("a * pow(r, n - 1)", ["ar^{n-1}", "a \\cdot r^{n - 1}"], ["ar^n", "a^{n-1}r", "(ar)^{n-1}"]);
});
test("sigma adds up terms that grow by one ratio, to a last term or with none", () => {
  assert.equal(worked('sigma(pow(2, k), "k", 0, 5)'), "63");
  assert.equal(worked('sigma(pow(2, k), "k", 0, n)'), "2^{n + 1} - 1");
  assert.equal(worked('sigma(pow(2 / 3, k - 1) * 27, "k", 1, n)'), "-81(\\frac{2}{3})^{n} + 81");
  assert.equal(worked('sigma(pow(-2, k) * 3, "k", 0, 4)'), "33");
  assert.equal(worked('sigma(pow(1 / 2, k) * 3, "k", 0, "inf")'), "6");
  assert.equal(worked('sigma(1 / pow(2, k), "k", 1, "inf")'), "1");
  assert.equal(worked('sigma(a * pow(r, k), "k", 0, n - 1)'), "\\frac{ar^{n} - a}{r - 1}");
  assert.equal(worked('sigma(k ^ 2, "k", 1, n)'), "(1/3)n^3 + (1/2)n^2 + (1/6)n");
  states('sigma(a * pow(r, k), "k", 0, n - 1)', ["\\frac{a(r^n - 1)}{r - 1}", "\\frac{a(1 - r^n)}{1 - r}", "\\frac{ar^n - a}{r - 1}"], ["\\frac{a(r^n - 1)}{r + 1}", "\\frac{a(r^{n-1} - 1)}{r - 1}", "ar^n"]);
  refused('sigma(pow(2, k), "k", 0, "inf")', /An infinite geometric series needs a ratio of magnitude below one\./);
  refused('sigma(sin(k), "k", 1, n)', /Use a geometric series with an affine exponent\./);
});

/* ---------- |x| and powers that are fractions ---------- */

test("an absolute value keeps its bars, and what comes out of them comes out", () => {
  printed("-abs(x + 2) + 4", "-|x + 2| + 4");
  printed("abs(x * -2)", "2|x|");
  printed("abs(-x - 2)", "|x + 2|");
  printed("abs(x * 3 - 6)", "|3x - 6|");
  assert.equal(worked("abs(-3)"), "3");
  assert.equal(worked("abs(-7 / 2)"), "7/2");
  assert.equal(worked("abs(x).at(-3)"), "3");
  assert.equal(worked("abs(x) ^ 2"), "x^2");
  states("-abs(x + 2) + 4", ["-|x + 2| + 4", "4 - |x + 2|", "-\\left|x + 2\\right| + 4", "4 - \\lvert x + 2 \\rvert"], ["-|x - 2| + 4", "|x + 2| + 4", "-x - 2 + 4", "-|x + 2| - 4", "2 - x"]);
  states("Equation(y, -abs(x + 2) + 4)", ["y = -|x + 2| + 4", "y = 4 - |x + 2|"], ["y = |x + 2| - 4", "y = -|x| + 2 + 4"]);
});
test("a letter to a fraction power is a root of it, and the laws of exponents hold", () => {
  printed("x ^ (2 / 3)", "\\sqrt[3]{x^2}");
  printed("x ^ (-1 / 2)", "\\frac{1}{\\sqrt{x}}");
  printed("x ^ (3 / 2)", "x\\sqrt{x}");
  printed("3 / (root(x) * 2)", "\\frac{3}{2\\sqrt{x}}");
  states("(x ^ (3 / 2)).integral()", ["\\frac{2}{5}x^2\\sqrt{x} + C"]);
  assert.equal(worked("(x ^ (1 / 3)) ^ 3"), "x");
  assert.equal(worked("x ^ 0.5"), "\\sqrt{x}");
  assert.equal(worked("pow(x, 1 / 2)"), "\\sqrt{x}");
  states("x ^ (2 / 3)", ["x^{2/3}", "x^{\\frac{2}{3}}", "\\sqrt[3]{x^2}", "(\\sqrt[3]{x})^2"], ["x^{3/2}", "\\sqrt{x^3}", "\\frac{2}{3}x", "x^{2/3} + 0"]);
  // √x · x^{3/2} has no value below zero, and x² has one: x² is not its answer, and nor is the question restated.
  states("x ^ (1 / 2) * x ^ (3 / 2)", [], ["x^2", "x^{3/4}", "x^{1/2}x^{3/2}", "x^{3}"]);
});

/* ---------- answers written with Σ or ∫ ---------- */

test("an integral left as it is written matches in any letter, and its value is worked out", () => {
  printed('Integral(x ^ 2, "x", 1, 3)', "\\int_{1}^{3} x^{2}\\,dx");
  assert.equal(worked('Integral(x ^ 2, "x", 1, 3).value()'), "26/3");
  assert.equal(worked('Integral(sin(x), "x", 0, PI).value()'), "2");
  assert.equal(worked('Integral(1 / x, "x", 1, E).value()'), "1");
  states('Integral(x ^ 2, "x", 1, 3)', ["\\int_1^3 x^2\\,dx", "\\int_{1}^{3} x^{2} dx", "\\int_1^3 t^2\\,dt"], ["\\int_0^3 x^2\\,dx", "\\int_1^3 x\\,dx", "\\int_1^3 2x\\,dx", "\\frac{26}{3}", "\\int_3^1 x^2\\,dx"]);
  refused("Integral(x ^ 2, 1, 3)", /function 'Integral' called with 3 argument/);
});
test("a sum left as it is written matches in any counting letter, and its value is worked out", () => {
  printed('Sigma(P("i") * 2 - 1, "i", 1, n)', "\\sum_{i=1}^{n} (2i - 1)");
  printed('Sigma(k ^ 2, "k", 1, 4)', "\\sum_{k=1}^{4} k^{2}");
  printed('Sigma(pow(2, k), "k", 0, 5)', "\\sum_{k=0}^{5} 2^{k}");
  assert.equal(worked('Sigma(P("i") * 2 - 1, "i", 1, 5).value()'), "25");
  assert.equal(worked('Sigma(k ^ 2, "k", 1, 4).value()'), "30");
  assert.equal(worked('Sigma(pow(2, k), "k", 0, 5).value()'), "63");
  states('Sigma(P("i") * 2 - 1, "i", 1, n)', ["\\sum_{i=1}^{n} (2i - 1)", "\\sum_{k=1}^{n} (2k - 1)", "\\sum_{i=1}^n \\left(2i - 1\\right)", "\\sum_{i=0}^{n-1} (2i + 1)"],
    ["\\sum_{i=1}^{n} (2i + 1)", "\\sum_{i=0}^{n} (2i - 1)", "\\sum_{i=1}^{n} 2i - 1", "n^2", "\\sum_{i=1}^{n-1} (2i - 1)"]);
  refused('Sigma(P("i"), 1, 5)', /function 'Sigma' called with 3 argument/);
});

/* ---------- numbers in decimals, and what the checker says ---------- */

test("a formula solved for a letter keeps π under the root with what divides it, and a shared number or π is not left in", () => {
  const radius = 'Equation(P("V"), r ^ 2 * P("h") * PI).solvedFor("r")';
  printed(radius, "r = \\sqrt{\\frac{V}{\\pi h}}");
  states(radius, ["r = \\sqrt{\\frac{V}{h\\pi}}"],
    ["r = \\frac{V}{\\pi h}", "r = \\sqrt{\\frac{V}{h}}", "r = \\sqrt{\\frac{2V}{2\\pi h}}", "r = \\sqrt{\\frac{\\pi V}{\\pi^2 h}}", "r = \\frac{\\sqrt{V}}{\\sqrt{\\pi h}}", "r = \\frac{\\sqrt{\\pi hV}}{\\pi h}"]);
  states(radius, ["r = \\frac{\\sqrt{V}}{\\sqrt{\\pi h}}", "r = \\sqrt{\\frac{V}{h\\pi}}", "r = \\frac{\\sqrt{\\pi hV}}{\\pi h}"],
    ["r = \\sqrt{\\frac{2V}{2\\pi h}}", "r = \\sqrt{\\frac{\\pi V}{\\pi^2 h}}"], { V: "positive", h: "positive" });
  const sphere = 'Equation(P("S"), r ^ 2 * PI * 4).solvedFor("r")';
  printed(sphere, "r = \\frac{1}{2}\\sqrt{\\frac{S}{\\pi}}");
  states(sphere, ["r = \\frac{\\sqrt{S}}{2\\sqrt{\\pi}}"], ["r = \\sqrt{\\frac{S}{4\\pi}}"]);
  printed('Equation(P("V"), r ^ 3 * PI * 4 / 3).solvedFor("r")', "r = \\sqrt[3]{\\frac{3V}{4\\pi}}");
  states('Equation(P("V"), r ^ 3 * PI * 4 / 3).solvedFor("r")', [], ["r = \\sqrt[3]{\\frac{6V}{8\\pi}}"]);
  // The same holds with no root: a fraction with a number or a π in every term above and below is not in lowest terms.
  states("sin(x) * 3 / 2", ["\\frac{3\\sin x}{2}", "\\frac{3}{2}\\sin x"], ["\\frac{6\\sin x}{4}", "\\frac{3\\pi\\sin x}{2\\pi}"]);
  states("sin(x) * PI / 2", ["\\frac{\\pi\\sin x}{2}", "\\frac{\\pi}{2}\\sin x"], ["\\frac{2\\pi\\sin x}{4}", "\\frac{\\pi^2\\sin x}{2\\pi}"]);
  states("sin(x) / PI", ["\\frac{\\sin x}{\\pi}", "\\frac{1}{\\pi}\\sin x"]);
});

test("a product or a quotient of sines and cosines that is one function is not the answer while it is written with two", () => {
  // The question restated is refused: csc x cos x for cot x. A product that has no shorter writing stays right.
  // 1/tan x has no value where cos x is 0, and cot x has one there.
  states("csc(x) * cos(x)", ["\\cot x", "\\cot(x)"], ["\\frac{1}{\\tan x}", "\\csc x\\cos x", "\\frac{\\cos x}{\\sin x}", "\\tan x", "\\cos x"]);
  states("tan(x) ^ 2", ["\\tan^2 x"], ["\\frac{\\sin^2 x}{\\cos^2 x}", "\\sec^2 x - 1"]);
  states("sec(x) * tan(x)", ["\\sec x\\tan x", "\\frac{\\sin x}{\\cos^2 x}", "\\frac{\\tan x}{\\cos x}"]);
  states("sec(x) * csc(x)", ["\\sec x\\csc x", "\\csc x\\sec x", "\\frac{1}{\\sin x\\cos x}"], ["\\tan x\\csc^2 x"]);
  states("sin(x) * 2 * cos(x)", ["2\\sin x\\cos x"], ["2\\sin^2 x\\cot x"]);
  states("sin(x * 3) * cos(x * 3) * 6", ["6\\sin 3x\\cos 3x"]);
  states("sin(x) * cos(x * 2)", ["\\sin x\\cos 2x"]);
});

test("an equation with the letter inside an inverse sine, cosine or tangent is solved where the other side is an angle it gives", () => {
  printed('Equation(atan(x), PI / 4).solvedFor("x")', "x = 1");
  printed('Equation(asin(x / 2), PI / 6).solvedFor("x")', "x = 1");
  printed('Equation(acos(x), PI * 2 / 3).solvedFor("x")', "x = -\\frac{1}{2}");
  printed('Equation(atan(x) * 2, PI / 2).solvedFor("x")', "x = 1");
  printed('Equation(asin(x), PI / 2).solvedFor("x")', "x = 1");
  printed('Equation(atan(x), 1).solvedFor("x")', "x = \\tan 1");
  refused('Equation(atan(x), y).solvedFor("x")', /x is inside atan here, and the other side has a letter\. atan gives only angles between -π\/2 and π\/2, so x is tan of the other side only where that is one of them\. solvedFor undoes atan where the other side is a number: Equation\(atan\(x\), PI \/ 4\)\.solvedFor\("x"\) is x = 1\./);
});

test("where a derivative is zero is found exactly by solving for the letter, by dividing e^x out, or by proving an angle", () => {
  printed('Equation((x * ln(x)).derivative(), 0).solvedFor("x")', "x = e^{-1}");
  states('Equation((x * ln(x)).derivative(), 0).solvedFor("x")', ["x = \\frac{1}{e}"], ["x = 0.368", "x = e"]);
  printed('Equation((exp(x) - x * 2).derivative(), 0).solvedFor("x")', "x = \\ln 2");
  printed('Equation((ln(x) / x).derivative(), 0).solvedFor("x")', "x = e");
  printed('Equation((x * root(4 - x)).derivative(), 0).solvedFor("x")', "x = \\frac{8}{3}");
  states('Equation((x ^ 2 * ln(x)).derivative() / x, 0).solvedFor("x")', ["x = e^{-1/2}", "x = \\frac{1}{\\sqrt{e}}", "x = \\frac{\\sqrt{e}}{e}"], ["x = \\sqrt{e}"]);
  // With e^x in every term, what is left once it is divided out is a polynomial, and its roots are exact.
  assert.equal(worked("((x ^ 2 * exp(x)).derivative() / exp(x)).roots()"), "-2, 0");
  assert.equal(worked("((x * exp(-x)).derivative() / exp(-x)).roots()"), "1");
  states("Point(1, (x * exp(-x)).at(1))", ["(1, \\frac{1}{e})", "\\left(1, e^{-1}\\right)"], ["(1, 0.37)", "(1, e)"]);
  // An angle found with acos.all is proved to be a zero, exactly.
  assert.equal(worked("(x - sin(x) * 2).derivative().at(PI / 3)"), "0");
  assert.equal(worked("(x - sin(x) * 2).derivative().at(PI * 5 / 3)"), "0");
  assert.equal(worked("(sin(x) + cos(x)).derivative().at(PI / 4)"), "0");
  assert.notEqual(worked("(x - sin(x) * 2).derivative().at(PI / 6)"), "0");
  // The second derivative says which kind of point it is.
  printed("(x * exp(-x)).derivative().derivative().at(1)", "-e^{-1}");
});

test("the rule of terms that are multiplied by one number each time is found, with a number added too", () => {
  states("nthTerm([5, 10, 20, 40])", ["5 \\cdot 2^{n - 1}"]);
  states("nthTerm([5, 10, 20])", ["5 \\cdot 2^{n - 1}"]);
  printed("nthTerm([1, 2, 4, 8, 16])", "2^{n - 1}");
  printed("nthTerm([27, 18, 12, 8])", "27(\\frac{2}{3})^{n - 1}");
  printed("nthTerm([3, -6, 12, -24])", "3(-2)^{n - 1}");
  printed("nthTerm([8, -4, 2, -1])", "-16(-\\frac{1}{2})^{n}");
  states("nthTerm([2, 4, 8, 16], 0)", ["2^{n + 1}"]);
  // Multiplied by 3 and then 2 added, a_n = 3a_{n-1} + 2: the closed form, proved against the recurrence.
  states("nthTerm([1, 5, 17, 53])", ["2 \\cdot 3^{n - 1} - 1"]);
  states("nthTerm([1, 5, 17, 53], 0)", ["2 \\cdot 3^{n} - 1"]);
  assert.equal(worked(`let f = nthTerm([1, 5, 17, 53], 0)
[f.at(record("n", 0)), f.at(record("n", n + 1)) - f * 3 - 2, f.at(record("n", 4))]`), "1, 0, 161");
  printed("nthTerm([6, 4, 3, 5 / 2])", "4(\\frac{1}{2})^{n - 1} + 2");
  assert.equal(worked('nthTerm([5, 10, 20, 40]).at(record("n", 10))'), "2560");
  // A polynomial rule comes first, and terms that show neither are refused.
  assert.equal(worked("nthTerm([4, 11, 22, 37, 56])"), "2n^2 + n + 1");
  assert.equal(worked("nthTerm([5, 5, 5])"), "5");
  refused("nthTerm([1, 4, 9])", /The terms do not confirm a polynomial or geometric rule\./);
  refused("nthTerm([1, 5, 17])", /The terms do not confirm a polynomial or geometric rule\./);
  // Stated in the usual ways.
  states('Equation("a_n", nthTerm([5, 10, 20, 40]))', ["a_n = 5 \\cdot 2^{n-1}", "a_n = 5(2)^{n-1}", "a_n = \\frac{5}{2} \\cdot 2^n"], ["a_n = 5 \\cdot 2^n", "a_n = 10^{n-1}"]);
  states("nthTerm([3, -3, 3, -3])", ["3(-1)^{n+1}", "3(-1)^{n-1}", "-3(-1)^n"], ["3(-1)^n"]);
  states("nthTerm([8, -4, 2, -1])", ["8\\left(-\\frac{1}{2}\\right)^{n-1}", "8(-0.5)^{n-1}"], ["8\\left(\\frac{1}{2}\\right)^{n-1}"]);
  states("nthTerm([1, 5, 17, 53])", ["2 \\cdot 3^{n-1} - 1", "\\frac{2}{3} \\cdot 3^n - 1"], ["2 \\cdot 3^n - 1"]);
  states("nthTerm([6, 4, 3, 5 / 2])", ["4\\left(\\frac{1}{2}\\right)^{n-1} + 2", "2 + 2^{3-n}", "\\frac{8}{2^n} + 2"]);
});

test("a log takes a root or π, and reads a typed decimal exactly", () => {
  printed("log(root(2), 2)", "\\frac{1}{2}");
  printed("log(root(8, 3), 4)", "\\frac{1}{2}");
  printed("log(PI, 10)", "\\frac{\\ln \\pi}{\\ln 10}");
  printed("ln(root(2))", "\\frac{\\ln 2}{2}");
  // A number of several parts stands in brackets inside a function.
  printed("ln(root(2) + 1)", "\\ln(1 + \\sqrt{2})");
  printed("ln(PI + 1) * 2", "2\\ln(\\pi + 1)");
  // A decimal as it is typed is read where the power is a fraction, as it was before.
  assert.equal(worked("log(0.125, 2)"), "-3");
  assert.equal(worked("log(1.21, 1.1)"), "2");
  assert.equal(worked('log("1/8", 2)'), "-3");
  // And where the power is no fraction, the typed decimal stays exact in the log: the time to double at 5%.
  states("log(2, 1.05)", ["\\frac{\\ln 2}{\\ln 1.05}"]);
  states("log(2, 1 + 5 / 100)", ["\\frac{\\ln 2}{\\ln 1.05}"]);
  refused("log(8)", /function 'log' called with 1 argument/);
  refused("log(-8, 2)", /ln needs a positive real number/);
  refused("log(8, 1)", /a logarithm's base cannot be 1/);
});

test("a fraction is in lowest terms in powers that are fractions too, and is read back as it is printed", () => {
  // √x · ∛x² above and below is a power of x that every term shares with the bottom. The random battery found the
  // first of these printed with it left in, which the reader then refused.
  printed("(root(x) + root(x, 3) + ln(x)).derivative()", "\\frac{3\\sqrt{x} + 2\\sqrt[3]{x} + 6}{6x}");
  printed("(root(x) + root(x, 3)).derivative()", "\\frac{1}{2\\sqrt{x}} + \\frac{1}{3(\\sqrt[3]{x})^{2}}");
  printed("(1 / x + 1 / root(x)).derivative()", "-\\frac{\\sqrt{x} + 2}{2x^2}");
  printed("1 / root(x) + 1 / root(x, 3) + 1 / x", "\\frac{\\sqrt[3]{x^2} + \\sqrt{x} + 1}{x}");
  printed("(root(x + 1) + root(x + 1, 3)).derivative()", "\\frac{1}{2\\sqrt{x + 1}} + \\frac{1}{3(\\sqrt[3]{x + 1})^{2}}");
  // What was right before stays as it was.
  printed("(root(x) + 1 / root(x)).derivative()", "\\frac{x - 1}{2x\\sqrt{x}}");
  printed("(x + 1) / root(x)", "\\frac{x + 1}{\\sqrt{x}}");
  states("(root(x) * 3 + x * 5).derivative()", ["\\frac{10\\sqrt{x} + 3}{2\\sqrt{x}}"]);
  // Term by term, as a textbook writes it, is the same answer. A wrong power is not.
  states("(root(x) + root(x, 3) + ln(x)).derivative()",
    ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3\\sqrt[3]{x^2}} + \\frac{1}{x}", "\\frac{1}{2}x^{-1/2} + \\frac{1}{3}x^{-2/3} + x^{-1}", "\\frac{2\\sqrt[3]{x} + 3\\sqrt{x} + 6}{6x}"],
    ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3\\sqrt[3]{x}} + \\frac{1}{x}", "\\frac{2x\\sqrt{x} + 3x\\sqrt[3]{x^2} + 6\\sqrt{x}\\sqrt[3]{x^2}}{6x\\sqrt{x}\\sqrt[3]{x^2}}"]);
  states("(1 / x + 1 / root(x)).derivative()",
    ["-\\frac{1}{x^2} - \\frac{1}{2x\\sqrt{x}}", "-x^{-2} - \\frac{1}{2}x^{-3/2}"], ["-\\frac{1}{x^2} + \\frac{1}{2x\\sqrt{x}}"]);
});

test("a root or π in front of a fraction is written over the whole bottom, and a number shared through a root is seen", () => {
  printed("root(x * 2).derivative()", "\\frac{\\sqrt{2}}{2\\sqrt{x}}");
  printed("root(x * 4, 3).derivative()", "\\frac{\\sqrt[3]{4}}{3\\sqrt[3]{x^2}}");
  states("PI / 2 / root(x)", ["\\frac{\\pi}{2\\sqrt{x}}"]);
  // A power of π that comes out of the root whole stays in front of it: π√x, not √(π²x).
  printed("PI * root(x)", "\\pi\\sqrt{x}");
  printed("PI * 2 * root(x)", "2\\pi\\sqrt{x}");
  printed("root(2) * PI * root(x)", "\\pi \\sqrt{2}\\sqrt{x}");
  printed("PI * root(x, 3)", "\\pi\\sqrt[3]{x}");
  printed("root(PI) * root(x)", "\\sqrt{\\pi x}");
  printed("(root(2) - 3) / root(x)", "\\frac{\\sqrt{2} - 3}{\\sqrt{x}}");
  printed("(root(2) - 3) * sin(x) / root(x)", "\\frac{(\\sqrt{2} - 3)\\sin x}{\\sqrt{x}}");
  printed("(root(x) - root(x * 2)).derivative()", "\\frac{1 - \\sqrt{2}}{2\\sqrt{x}}");
  states("root(x * 2).derivative()",
    ["\\frac{\\sqrt{2}}{2\\sqrt{x}}", "\\frac{1}{\\sqrt{2x}}", "\\frac{\\sqrt{2x}}{2x}"],
    ["\\frac{2}{2\\sqrt{2x}}", "\\frac{2\\sqrt{2}}{4\\sqrt{x}}", "\\frac{1}{2\\sqrt{2x}}"]);
  states("root(x * 3) * 2 / ((x + 1) * 3)",
    ["\\frac{2\\sqrt{3x}}{3x + 3}", "\\frac{2\\sqrt{3x}}{3(x + 1)}", "\\frac{2\\sqrt{3}\\sqrt{x}}{3(x + 1)}"], ["\\frac{4\\sqrt{3x}}{6x + 6}"]);
  states("x * PI * root(3) / ((x + 2) * 2)",
    ["\\frac{\\pi\\sqrt{3}x}{2x + 4}", "\\frac{\\sqrt{3}\\pi x}{2(x + 2)}"], ["\\frac{2\\sqrt{3}\\pi x}{4x + 8}"]);
  states("(root(2) + 1) / (x * 2)", ["\\frac{1 + \\sqrt{2}}{2x}", "\\frac{\\sqrt{2} + 1}{2x}"], ["\\frac{2 + 2\\sqrt{2}}{4x}"]);
});

test("zeros, turning points and areas of these functions are found in decimals to be rounded", () => {
  assert.equal(worked("rounded(zeros(ln(x) - 1, 1, 5)[0], 0.001)"), "1359/500");            // e, 2.718
  assert.equal(worked("rounded(integral(sin(x) / x, 1, 2), 0.001)"), "659/1000");
  assert.equal(worked(`let top = maximum(x * exp(-x), 0, 5)
Point(rounded(top.at, 0.001), rounded(top.value, 0.001))`), "(1, \\frac{46}{125})");   // 1/e at 1
  assert.equal(worked("rounded(derivative(sin(x) * x, 2), 0.001)"), "77/1000");              // sin 2 + 2 cos 2
});
test("a whole problem with an answer that is not a polynomial is confirmed, and a wrong one is named", () => {
  const derivative = { words: "the derivative of x^2 sin x", check: 'let x = P("x")\n(x ^ 2 * sin(x)).derivative()' };
  assert.equal(run({ ...derivative, answer: "2x\\sin x + x^2\\cos x" }), "ok");
  assert.equal(run({ ...derivative, answer: "2x\\cos x" }), "The pack states 2x\\cos x but check gives 2x\\sin x + x^{2}\\cos x.");
  const growth = { words: "$1500 at 4% a year", given: { start: 1500, rate: "1.04" }, check: 'Equation(P("A"), pow(given.rate, P("t")) * given.start)' };
  assert.equal(run({ ...growth, answer: "A = 1500(1.04)^t" }), "ok");
  assert.match(run({ ...growth, answer: "A = 1500(1.4)^t" }), /^The pack states A = 1500\(1\.4\)\^t but check gives A = 1500/);
});

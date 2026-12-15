// Answers that are not polynomials: a sine, a log, a power with the letter in it, a root of a letter, |x|, and the
// calculus of them. A check builds the answer as what it is, and the stated answer matches it in its usual writings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");

// One problem through the checker: "ok", or its first note. The checks here write their numbers out, which a pack
// states in the problem: that doubt is not what these tests are about.
function run(problem) {
  const result = K.checkProblem({ id: "p", level: "practice", text: { en: problem.words || "" }, show_as: "math", ...problem });
  return !result.ok ? result.notes.join(" ") : "ok";
}
// Every way of stating an answer that is right, and every way that is wrong. letters is what the pack says of its
// letters, as { x: "positive" }.
function states(check, right, wrong = [], letters) {
  const problem = { check: PRE + check, ...(letters ? { letters } : {}) };
  for (const text of right) { assert.equal(run({ ...problem, answer: text }), "ok", text); }
  for (const text of wrong) { assert.match(run({ ...problem, answer: text }), /The pack states/, text); }
}
const PRE = 'var x = P("x"), y = P("y"), n = P("n"), t = P("t"), r = P("r"), k = P("k"), a = P("a"); ';
const value = (code) => K.runCheck(PRE + code, null, null);
const worked = (code) => { const out = value(code); assert.equal(out.error, undefined, out.error); return K.show(out.value); };
const refused = (code, why) => assert.match(value(code).error || "no error", why, code);
// What a check gives is read back as itself: the key never prints an answer it would refuse.
function printed(code, text, letters) {
  if (letters) { return K.withLetters(letters, () => printed(code, text)); }
  const out = value(code);
  assert.equal(out.error, undefined, out.error);
  assert.equal(K.tex(out.value), text, code);
  assert.equal(K.same(text, out.value, "math"), true, text + " is not read back as itself");
}

/* ---------- trigonometric expressions ---------- */

test("a trigonometric expression is brought to its shortest form", () => {
  printed("return sin(x).mul(cot(x));", "\\cos x");
  printed("return tan(x).mul(cos(x));", "\\sin x");
  printed("return P(1).sub(cos(x).pow(2)).div(sin(x));", "\\sin x");
  printed("return sin(x).div(cos(x)).add(cos(x).div(sin(x)));", "\\sec x\\csc x");
  printed("return csc(x).pow(2).sub(1);", "\\cot^{2} x");
  printed("return sin(x.neg());", "-\\sin x");
  printed("return cos(x.neg());", "\\cos x");
  printed("return sin(x).mul(2).mul(cos(x));", "2\\sin x\\cos x");
  assert.equal(worked("return sin(x).pow(2).add(cos(x).pow(2));"), "1");
  assert.equal(worked("return sec(x).pow(2).sub(tan(x).pow(2));"), "1");
});
test("a simplified trigonometric answer is stated in its usual writings, and the question restated is not an answer", () => {
  states("return sin(x).mul(cot(x));", ["\\cos x", "\\cos(x)", "cos x", "\\cos{x}"],
    ["\\sin x \\cot x", "\\frac{\\sin x\\cos x}{\\sin x}", "\\sin x", "1 \\cdot \\cos x", "\\cos x + 0", "\\cos 2x"]);
  states("return sec(x).mul(csc(x));", ["\\sec x\\csc x", "\\frac{1}{\\sin x\\cos x}", "\\csc x \\sec x"], ["\\tan x + \\cot x + 0", "\\sec x", "\\frac{\\sin x}{\\sin^2 x\\cos x}"]);
  // A hand-written string is not a worked answer: the check has to build it.
  assert.match(run({ check: 'return "\\\\cos x";', answer: "\\cos x" }), /check|built|string|LaTeX/i);
});
test("an angle doubled is its own form, and a check builds the other form where that is wanted", () => {
  states("return cos(x.mul(2));", ["\\cos 2x", "\\cos(2x)"], ["2\\cos x", "\\cos x^2", "\\cos^2 x"]);
  states("return P(1).sub(sin(x).pow(2).mul(2));", ["1 - 2\\sin^2 x", "\\cos^2 x - \\sin^2 x", "2\\cos^2 x - 1"], ["1 - \\sin^2 x", "1 - 2\\sin x"]);
});
test("a sine model and a polar equation are equations with a function on one side", () => {
  printed('return Equation(y, sin(x.mul(PI).div(12)).mul(4).add(15));', "y = 4\\sin\\left(\\frac{\\pi x}{12}\\right) + 15");
  states('return Equation(y, sin(x.mul(PI).div(12)).mul(4).add(15));',
    ["y = 4\\sin\\left(\\frac{\\pi x}{12}\\right) + 15", "y = 4\\sin(\\frac{\\pi}{12}x) + 15", "y = 15 + 4\\sin \\frac{\\pi x}{12}", "y = 4\\cos\\left(\\frac{\\pi x}{12} - \\frac{\\pi}{2}\\right) + 15"],
    ["y = 4\\sin\\left(\\frac{\\pi x}{6}\\right) + 15", "y = 4\\cos\\left(\\frac{\\pi x}{12}\\right) + 15", "y = 15\\sin\\left(\\frac{\\pi x}{12}\\right) + 4", "y = 4\\sin\\left(\\frac{x}{12}\\right) + 15"]);
  printed('return Equation(r, sin(P("θ")).mul(6));', "r = 6\\sin\\theta");
  states('return Equation(r, sin(P("θ")).mul(6));', ["r = 6\\sin\\theta", "r = 6\\sin θ", "6\\sin\\theta = r"], ["r = 6\\cos\\theta", "r = 3\\sin\\theta", "r = \\sin 6\\theta"]);
});
test("a function of a letter has its exact value where a number is put in", () => {
  assert.equal(worked("return sin(x.mul(3)).at(PI.div(18));"), "1/2");
  assert.equal(worked("return sin(x).mul(4).add(15).at(PI.div(2));"), "19");
  assert.equal(worked("return sin(PI.div(6));"), "1/2");
  assert.equal(worked("return atan(1);"), "\\frac{\\pi}{4}");
  assert.equal(worked("return asin(F(1, 2));"), "\\frac{\\pi}{6}");
  assert.equal(worked("return ln(x).at(E);"), "1");
  assert.equal(worked("return root(x.sub(4)).add(1).at(13);"), "4");
  assert.equal(worked("return abs(x.sub(3)).mul(2).add(1).at(1);"), "5");
  assert.equal(worked("return pow(2, n.sub(1)).mul(5).at(4);"), "40");
  refused("return root(x.mul(2)).at(-1);", /The square root of -1 is not a real number/);
});

/* ---------- derivatives ---------- */

test("a derivative is taken by the product, quotient and chain rules", () => {
  printed("return x.pow(2).mul(sin(x)).derivative();", "x^2\\cos x + 2x\\sin x");
  printed("return ln(x).div(x).derivative();", "\\frac{1 - \\ln x}{x^2}");
  printed("return exp(x.mul(3)).derivative();", "3e^{3x}");
  printed("return root(x.pow(2).add(1)).derivative();", "\\frac{x}{\\sqrt{x^2 + 1}}");
  printed("return tan(x).derivative();", "\\sec^{2} x");
  printed("return pow(2, x).derivative();", "2^{x}\\ln 2");
  printed("return sin(x.mul(3)).pow(2).derivative();", "6\\sin 3x\\cos 3x");
  printed("return x.mul(exp(x)).derivative();", "xe^{x} + e^{x}");
  printed("return ln(x.pow(2).add(1)).derivative();", "\\frac{2x}{x^2 + 1}");
  printed("return cos(x).div(x).derivative();", "-\\frac{x\\sin x + \\cos x}{x^2}");
  printed("return atan(x).derivative();", "\\frac{1}{x^2 + 1}");
  printed("return asin(x).derivative();", "\\frac{1}{\\sqrt{1 - x^2}}");
  printed("return exp(x.pow(2).neg()).derivative();", "-2xe^{-x^2}");
  printed("return root(x, 3).derivative();", "\\frac{1}{3\\sqrt[3]{x^2}}");
  printed("return abs(x.sub(1)).derivative();", "\\frac{x - 1}{|x - 1|}");
  assert.equal(worked("return x.mul(ln(x)).sub(x).derivative();"), "\\ln x");
  assert.equal(worked("return sin(x).derivative().derivative();"), "-\\sin x");
  assert.equal(worked("return x.pow(2).mul(sin(x)).derivative().at(PI);"), "-\\pi^2");
  assert.equal(worked("return ln(x).derivative().at(4);"), "1/4");
});
test("a derivative is stated in any order and factored, and a rule misapplied is not confirmed", () => {
  states("return x.pow(2).mul(sin(x)).derivative();", ["2x\\sin x + x^2\\cos x", "x^2\\cos x + 2x\\sin x", "x(2\\sin x + x\\cos x)", "x^{2}\\cos(x) + 2x\\sin(x)"],
    ["2x\\cos x", "2x\\sin x - x^2\\cos x", "2x\\sin x + x^2\\sin x", "x^2\\cos x"]);
  states("return ln(x).div(x).derivative();", ["\\frac{1 - \\ln x}{x^2}", "\\frac{1 - \\ln(x)}{x^{2}}", "\\frac{1}{x^2} - \\frac{\\ln x}{x^2}"], ["\\frac{\\ln x - 1}{x^2}", "\\frac{1}{x^2}", "\\frac{1 - \\ln x}{x}"]);
  states("return exp(x.mul(3)).derivative();", ["3e^{3x}", "3 e^{3x}", "3\\exp(3x)"], ["e^{3x}", "3xe^{3x}", "3e^{3}"]);
  states("return root(x).mul(3).derivative();", ["\\frac{3}{2\\sqrt{x}}", "\\frac{3}{2}x^{-1/2}", "\\frac{3\\sqrt{x}}{2x}", "\\frac{3}{2x^{1/2}}"], ["\\frac{3}{\\sqrt{x}}", "\\frac{3}{2}\\sqrt{x}"]);
});

/* ---------- antiderivatives and areas ---------- */

test("an antiderivative is found by the table, by parts, by substitution and by partial fractions", () => {
  printed("return cos(x.mul(3)).integral();", "\\frac{1}{3}\\sin 3x + C");
  printed("return x.mul(exp(x)).integral();", "xe^{x} - e^{x} + C");
  printed("return sec(x).pow(2).integral();", "\\tan x + C");
  printed("return exp(x.mul(2)).integral();", "\\frac{1}{2}e^{2x} + C");
  printed("return x.mul(cos(x)).integral();", "x\\sin x + \\cos x + C");
  printed("return ln(x).integral();", "x\\ln x - x + C");
  printed("return P(1).div(x.pow(2).add(1)).integral();", "\\arctan x + C");
  printed("return x.div(x.pow(2).add(1)).integral();", "\\frac{1}{2}\\ln(x^2 + 1) + C");
  printed("return root(x).integral();", "\\frac{2}{3}x\\sqrt{x} + C");
  printed("return sin(x).pow(2).integral();", "\\frac{1}{2}x - \\frac{1}{2}\\sin x\\cos x + C");
  printed("return x.mul(2).mul(exp(x.pow(2))).integral();", "e^{x^2} + C");
  printed("return pow(2, x).integral();", "\\frac{2^{x}}{\\ln 2} + C");
  printed("return P(1).div(x.pow(3).add(x)).integral();", "\\ln|x| - \\frac{1}{2}\\ln(x^2 + 1) + C");
  printed("return P(1).div(x.pow(2).mul(x.add(1))).integral();", "\\ln|x + 1| - \\frac{1}{x} - \\ln|x| + C");
  printed("return x.add(3).div(x.pow(2).add(x.mul(2)).add(5)).integral();", "\\arctan\\left(\\frac{1}{2}x + \\frac{1}{2}\\right) + \\frac{1}{2}\\ln(x^2 + 2x + 5) + C");
});
test("a log that an integral brings in is written with bars, and one the function had keeps its own writing", () => {
  printed("return P(1).div(x).integral();", "\\ln|x| + C");
  printed("return P(3).div(x.mul(2).add(1)).integral();", "\\frac{3}{2}\\ln|2x + 1| + C");
  printed("return tan(x).integral();", "-\\ln|\\cos x| + C");
  printed("return P(1).div(x.pow(2).sub(1)).integral();", "\\frac{1}{2}\\ln|x - 1| - \\frac{1}{2}\\ln|x + 1| + C");
  printed("return ln(x).div(x).integral();", "\\frac{1}{2}\\ln^{2} x + C");
  printed("return P(1).div(x.mul(ln(x))).integral();", "\\ln|\\ln x| + C");
  printed("return exp(x).div(exp(x).add(1)).integral();", "\\ln(e^{x} + 1) + C");
});
test("an antiderivative is stated with any constant, with its bars, and not without its constant", () => {
  states("return P(1).div(x).integral();", ["\\ln|x| + C", "\\ln |x| + c", "\\ln\\left|x\\right| + C", "\\ln|x| + K", "\\ln|2x| + C", "\\frac{1}{2}\\ln(x^2) + C"],
    ["\\ln x", "\\frac{1}{x} + C", "-\\frac{1}{x^2} + C", "\\ln|x| + x", "\\ln x + C", "\\ln(-x) + C"]);
  states("return tan(x).integral();", ["-\\ln|\\cos x| + C", "\\ln|\\sec x| + C"], ["\\ln|\\cos x| + C", "\\sec^2 x + C", "-\\ln|\\sin x| + C", "-\\ln(\\cos x) + C", "\\ln(\\sec x) + C"]);
  states("return P(1).div(x.add(1)).integral();", ["\\ln|x + 1| + C"], ["\\ln(x + 1) + C"]);
  states("return cot(x).integral();", ["\\ln|\\sin x| + C"], ["\\ln(\\sin x) + C"]);
  // With x said to be above zero, ln x + C is every antiderivative of 1/x there, and the key prints it so.
  states("return P(1).div(x).integral();", ["\\ln x + C"], ["\\ln(-x) + C"], { x: "positive" });
  states("return cos(x.mul(3)).integral();", ["\\frac{1}{3}\\sin 3x + C", "\\frac{\\sin 3x}{3} + C", "C + \\frac{1}{3}\\sin(3x)"], ["3\\sin 3x + C", "\\sin 3x + C", "-\\frac{1}{3}\\sin 3x + C", "\\frac{1}{3}\\sin 3x"]);
  states("return x.mul(exp(x)).integral();", ["xe^x - e^x + C", "e^x(x - 1) + C", "(x - 1)e^{x} + C"], ["xe^x + e^x + C", "xe^x + C", "\\frac{1}{2}x^2e^x + C"]);
  states("return P(1).div(x.pow(2).sub(1)).integral();", ["\\frac{1}{2}\\ln|x - 1| - \\frac{1}{2}\\ln|x + 1| + C", "\\frac{1}{2}\\ln\\left|\\frac{x-1}{x+1}\\right| + C"], ["\\frac{1}{2}\\ln|x - 1| + \\frac{1}{2}\\ln|x + 1| + C", "\\ln|x^2 - 1| + C"]);
});
test("a sum that came in as one fraction is integrated part by part", () => {
  printed("return P(3).div(x.pow(2).add(1)).sub(P(3).div(x)).integral();", "3\\arctan x - 3\\ln|x| + C");
  printed("return sec(x).pow(2).add(P(1).div(x)).integral();", "\\ln|x| + \\tan x + C");
  printed("return exp(x).div(exp(x).add(1)).sub(P(2).div(x.add(1))).integral();", "\\ln(e^{x} + 1) - 2\\ln|x + 1| + C");
  printed("return x.div(x.pow(2).add(4)).add(x.div(root(x.pow(2).add(2)))).integral();", "\\frac{1}{2}\\ln(x^2 + 4) + \\sqrt{x^2 + 2} + C");
});
test("an antiderivative past what is worked out is refused by name, and points at the area in decimals", () => {
  refused("return exp(x.pow(2)).integral();", /The antiderivative of e\^\{x\^2\} is past what is worked out here\. For an area, integral\(f, low, high\) works it in decimals to round\./);
  refused("return sin(x).div(x).integral();", /The antiderivative of \\frac\{\\sin x\}\{x\} is past what is worked out here/);
  refused("return sin(x).pow(4).integral();", /The antiderivative of \\sin\^\{4\} x is past what is worked out here/);
  refused("return P(1).div(ln(x)).integral();", /is past what is worked out here/);
  assert.equal(worked("return rounded(integral(exp(x.pow(2).neg()), 0, 1), 0.001);"), "747/1000");
  // A quarter circle has no antiderivative here, and its area in decimals is π/4, its slope unbounded at 1.
  refused("return root(P(1).sub(x.pow(2))).integral();", /is past what is worked out here/);
  assert.equal(worked("return rounded(integral(root(P(1).sub(x.pow(2))), 0, 1), 0.001);"), "157/200");
});
test("an area is exact: a log, a power of e, π, or a plain number", () => {
  assert.equal(worked("return P(1).div(x).integral(1, 3);"), "\\ln 3");
  assert.equal(worked("return exp(x).integral(0, 1);"), "e - 1");
  assert.equal(worked("return sin(x).integral(0, PI);"), "2");
  assert.equal(worked("return sec(x).pow(2).integral(0, PI.div(4));"), "1");
  assert.equal(worked("return x.mul(exp(x)).integral(0, 1);"), "1");
  assert.equal(worked("return cos(x).integral(0, PI.div(6));"), "1/2");
  assert.equal(worked("return P(1).div(x.pow(2).add(1)).integral(0, 1);"), "\\frac{\\pi}{4}");
  assert.equal(worked("return root(x).integral(0, 4);"), "16/3");
  assert.equal(worked("return P(2).div(x.add(1)).integral(0, 3);"), "4\\ln 2");
  assert.equal(worked("return x.pow(2).integral(1, 3);"), "26/3");
  assert.equal(worked("return rounded(exp(x).integral(0, 1), 0.001);"), "859/500");
  states("return P(1).div(x).integral(1, 3);", ["\\ln 3", "\\ln(3)", "ln 3"], ["1.0986", "1.1", "\\ln 9 - \\ln 3", "\\frac{\\ln 9}{2}", "\\ln 2", "\\frac{2}{3}"]);
  states("return exp(x).integral(0, 1);", ["e - 1", "-1 + e"], ["1.718", "e", "e^1 - 1", "e - 1 + 0", "e + 1"]);
});
test("an area with an end far out or at a break is the limit, and one that grows without end is refused", () => {
  assert.equal(worked("return P(1).div(x.pow(2)).integral(1, Infinity);"), "1");
  assert.equal(worked("return exp(x.neg()).integral(0, Infinity);"), "1");
  assert.equal(worked("return P(4).div(x.pow(2).add(1)).integral(0, Infinity);"), "2\\pi");
  assert.equal(worked("return ln(x).integral(0, 1);"), "-1");
  assert.equal(worked("return P(1).div(root(x)).integral(0, 4);"), "4");
  refused("return P(1).div(x).integral(1, Infinity);", /This area has no value: it grows without end, so the integral diverges\./);
});
test("an area takes the antiderivative with its bars, so a log of a number below zero never comes into it", () => {
  assert.equal(worked("return P(1).div(x).integral(-3, -1);"), "-\\ln 3");
  assert.equal(worked("return tan(x).integral(2, 3);"), "\\ln|\\cos 2| - \\ln|\\cos 3|");
  assert.equal(worked("return cot(x).integral(4, 5);"), "\\ln|\\sin 5| - \\ln|\\sin 4|");
  assert.equal(worked("return rounded(tan(x).integral(2, 3), 0.001);"), "-867/1000");
  states("return tan(x).integral(2, 3);", ["\\ln|\\cos 2| - \\ln|\\cos 3|"], ["\\ln(\\cos 2) - \\ln(\\cos 3)"]);
  refused("return P(1).div(x).integral(-1, 1);", /breaks off/);
  refused("return ln(cos(x)).at(2);", /no value there: The log of \\cos 2 is not a real number/);
});
test("an area across a break in the function is refused, also where the bottom only touches zero", () => {
  const breaks = /this function breaks off, so the area is not its antiderivative at the two ends\. Split it where it breaks, or work in decimals\./;
  refused("return P(1).div(x.pow(2)).integral(-1, 1);", breaks);
  refused("return P(1).div(x.sub(1).pow(2)).integral(0, 7);", breaks);
  refused("return sec(x).pow(2).integral(0, 2);", breaks);
  refused("return sec(x.mul(3)).pow(2).sub(x.div(x.pow(2).add(3))).integral(F(1, 2), F(5, 4));", breaks);
  assert.equal(worked("return P(1).div(x.sub(1).pow(2)).integral(2, 7);"), "5/6");
  assert.equal(worked("return sec(x).pow(2).integral(0, 1);"), "\\tan 1");
});

/* ---------- limits ---------- */

test("a limit is found where top and bottom both come to nothing, and far out", () => {
  assert.equal(worked("return limit(sin(x).div(x), 0);"), "1");
  assert.equal(worked("return limit(P(1).sub(cos(x)).div(x.pow(2)), 0);"), "1/2");
  assert.equal(worked("return limit(exp(x).sub(1).div(x), 0);"), "1");
  assert.equal(worked("return limit(sin(x.mul(5)).div(sin(x.mul(2))), 0);"), "5/2");
  assert.equal(worked("return limit(tan(x).div(x), 0);"), "1");
  assert.equal(worked("return limit(root(x.add(5)).sub(root(5)).div(x), 0);"), "\\frac{\\sqrt{5}}{10}");
  assert.equal(worked("return limit(x.pow(2).sub(1).div(x.sub(1)), 1);"), "2");
  assert.equal(worked("return limit(pow(P(1).add(P(1).div(x)), x), Infinity);"), "e");
  assert.equal(worked("return limit(x.mul(exp(x.neg())), Infinity);"), "0");
  assert.equal(worked("return limit(ln(x).div(x), Infinity);"), "0");
  assert.equal(worked("return limit(atan(x), Infinity);"), "\\frac{\\pi}{2}");
  assert.equal(worked("return limit(x.mul(sin(P(1).div(x))), 0);"), "0");
  states("return limit(root(x.add(5)).sub(root(5)).div(x), 0);", ["\\frac{\\sqrt{5}}{10}", "\\frac{1}{10}\\sqrt{5}"], ["\\frac{1}{\\sqrt{5}}", "0", "0.2236", "\\frac{\\sqrt{5}}{5}"]);
});
test("a limit that grows without end, or that has none, says so", () => {
  assert.equal(worked('return limit(P(1).div(x), 0, "right");'), "\\infty");
  assert.equal(worked('return limit(ln(x), 0, "right");'), "-\\infty");
  assert.equal(worked("return limit(exp(x).div(x.pow(2)), Infinity);"), "\\infty");
  assert.equal(worked("return limit(P(1).div(x), 0);"), "does not exist");
  assert.equal(worked("return limit(sin(x), Infinity);"), "does not exist");
  assert.equal(worked("return limit(sin(P(1).div(x)), 0);"), "does not exist");
  assert.equal(worked("return limit(abs(x).div(x), 0);"), "does not exist");
});

/* ---------- a letter under a root ---------- */

// What a pack says of its letters: letters = { x = "positive" }, and with y too.
const X = { x: "positive" }, BOTH = { x: "positive", y: "positive" };

test("a letter stands for any real number, so nothing it works out is wrong where the letter is below zero", () => {
  printed("return root(x.pow(2));", "|x|");
  printed("return root(x.pow(6));", "x^2|x|");
  printed("return root(x.pow(3));", "x\\sqrt{x}");
  printed("return root(x.sub(1).pow(2));", "|x - 1|");
  printed('return root(P("x^2-2x+1"));', "|x - 1|");
  printed("return root(x.pow(2), 6);", "\\sqrt[3]{|x|}");
  printed("return root(x.sub(1).pow(2), 6);", "\\sqrt[3]{|x - 1|}");
  printed("return root(sin(x).pow(2));", "|\\sin x|");
  printed("return pow(x.pow(2), F(1, 2));", "|x|");
  // An even root of an even power is of the size of the letter also where the root left is even: the fourth root
  // of x^2 is √|x|, which has a value where x is below zero, and √x has none.
  printed("return root(x.pow(2), 4);", "\\sqrt{|x|}");
  printed("return root(x.pow(4), 8);", "\\sqrt{|x|}");
  printed("return root(x.pow(2), 8);", "\\sqrt[4]{|x|}");
  printed("return root(x.pow(6), 4);", "|x|\\sqrt{|x|}");
  printed("return root(sin(x).pow(2), 4);", "\\sqrt{|\\sin x|}");
  printed("return pow(x.pow(2), F(1, 4));", "\\sqrt{|x|}");
  printed("return root(x.pow(3), 4);", "\\sqrt[4]{x^3}");
  assert.equal(worked("return root(x.pow(2), 4).at(-4);"), "2");
  assert.equal(worked("return root(x.pow(6), 4).at(-4);"), "8");
  states("return root(x.pow(2), 4);", ["\\sqrt{|x|}"], ["\\sqrt{x}", "\\sqrt[4]{x^2}"]);
  states("return root(x.pow(2), 4);", ["\\sqrt{x}"], ["\\sqrt{|x|}"], X);
  printed("return root(x.pow(6), 4);", "x\\sqrt{x}", X);
  printed("return ln(x.pow(2));", "2\\ln|x|");
  printed("return ln(x.pow(3));", "3\\ln x");
  printed("return ln(x.mul(y));", "\\ln(xy)");
  assert.equal(worked("return root(x.pow(2)).at(-3);"), "3");
  assert.equal(worked("return root(x.pow(2)).integral(-1, 1);"), "1");
  assert.equal(worked("return limit(root(x.pow(2)).div(x), 0);"), "does not exist");
  assert.equal(worked("return abs(x).sub(root(x.pow(2)));"), "0");
  refused('return Equation(root(x), -3).solvedFor("x");', /never below zero, so this has no solution/);
  states("return root(x.pow(2));", ["|x|", "|-x|"], ["x", "-x", "\\sqrt{x^2}"]);
  states("return root(x.sub(1).pow(2));", ["|x - 1|", "|1 - x|"], ["x - 1", "1 - x"]);
  states("return ln(x.mul(y));", ["\\ln(xy)", "\\ln xy"], ["\\ln x + \\ln y"]);
});
test("a product of roots is printed so that it is read back as itself", () => {
  // An odd root of a product is the product of the roots, for every real number, so one radical holds them all.
  printed("return root(x.mul(2), 3).mul(root(x.add(2), 3).pow(2));", "\\sqrt[3]{2x(x + 2)^{2}}");
  printed("return root(x.add(1), 3).mul(root(x.sub(1), 3));", "\\sqrt[3]{x^2 - 1}");
  printed("return root(x.add(1), 3).div(root(x.sub(1), 3).mul(root(x, 3)));", "\\sqrt[3]{\\frac{x + 1}{x^2 - x}}");
  states("return root(x.pow(2).sub(1), 3);", ["\\sqrt[3]{x^2 - 1}", "\\sqrt[3]{x + 1}\\sqrt[3]{x - 1}"]);
  // An even root is not: √x √(x + 1) has no value at x = −2, and √(x^2 + x) has one. Each sum keeps its own root.
  printed("return root(x.add(1)).mul(root(x.sub(1)));", "\\sqrt{x + 1}\\sqrt{x - 1}");
  printed("return root(x.mul(2)).mul(root(x.add(1)));", "\\sqrt{2x}\\sqrt{x + 1}");
  printed("return root(x, 4).mul(root(x.add(1), 4));", "\\sqrt[4]{x}\\sqrt[4]{x + 1}");
  printed("return root(x.add(1)).div(root(x.sub(1)).mul(root(x)));", "\\frac{\\sqrt{x + 1}}{\\sqrt{x}\\sqrt{x - 1}}");
  printed("return root(x.mul(2).add(2));", "\\sqrt{2x + 2}");
  states("return root(x.add(1)).mul(root(x.sub(1)));", ["\\sqrt{x + 1}\\sqrt{x - 1}"], ["\\sqrt{x^2 - 1}"]);
  // The root of the product has a value below −1, and the product of the roots does not.
  assert.equal(worked("return root(x.pow(2).sub(1)).at(-2);"), "\\sqrt{3}");
  refused("return root(x.add(1)).mul(root(x.sub(1))).at(-2);", /real|value|below/);
});

test("a letter the pack says is above zero is worked with as a book that says so works with it", () => {
  printed("return root(x.pow(2));", "x", X);
  printed("return root(x.pow(6));", "x^3", X);
  printed("return ln(x.pow(2));", "2\\ln x", X);
  printed("return ln(x.mul(y));", "\\ln x + \\ln y", BOTH);
  printed("return abs(x);", "x", X);
  printed("return P(1).div(x).integral();", "\\ln x + C", X);
  // A factor that is not a letter it names is still any real number.
  printed("return root(x.sub(1).pow(2));", "|x - 1|", X);
  // The key is in simplest form: bars on a letter above zero are left to take off. A student who writes |x| is
  // still right (elementary-grading.test.mjs).
  states("return root(x.pow(2));", ["x"], ["|x|", "-x", "x^2", "\\sqrt{x^2}"], X);
  states("return ln(x.mul(y));", ["\\ln x + \\ln y", "\\ln(xy)"], ["\\ln x - \\ln y"], BOTH);
  // Only the letters named: y is still any real number.
  states("return root(x.pow(2).mul(y.pow(2)));", ["x|y|", "|y|x", "|xy|"], ["xy", "x^2|y|"], X);
});

test("a root of letters brings out what it can, and roots multiply and add", () => {
  printed("return root(x.pow(3).mul(12));", "2x\\sqrt{3x}");
  // y comes out of the root as |y|, for y may be below zero; x is not, for the root of 2x has a value only where it is not.
  printed("return root(x.pow(5).mul(y.pow(2)).mul(18));", "3x^2|y|\\sqrt{2x}");
  printed("return root(x.pow(5).mul(y.pow(2)).mul(18));", "3x^2y\\sqrt{2x}", BOTH);
  printed("return root(x.pow(4).mul(16), 3);", "2x\\sqrt[3]{2x}");
  printed("return root(x.mul(12)).add(root(x.mul(27)));", "5\\sqrt{3x}");
  printed("return P(1).div(root(x));", "\\frac{1}{\\sqrt{x}}");
  // Two even roots are one root of the product or the fraction only where that reads back as them: √x √y has no value
  // at x = y = −1, and √(xy) has one.
  printed("return root(x).div(root(x.add(1)));", "\\frac{\\sqrt{x}}{\\sqrt{x + 1}}");
  printed("return root(x.div(x.add(1)));", "\\sqrt{\\frac{x}{x + 1}}");
  printed("return root(x).mul(root(y));", "\\sqrt{x}\\sqrt{y}");
  printed("return root(x).mul(root(y));", "\\sqrt{xy}", BOTH);
  printed("return root(x).mul(root(x.add(1).pow(2).add(1)));", "\\sqrt{x}\\sqrt{x^2 + 2x + 2}");
  assert.equal(worked("return root(x.mul(3)).mul(root(x.mul(12)));"), "6x");
  assert.equal(worked("return x.div(root(x));"), "\\sqrt{x}");
  assert.equal(worked("return root(x.add(1)).pow(2);"), "x + 1");
  assert.equal(worked("return root(x).add(1).mul(root(x).sub(1));"), "x - 1");
  // A letter stands for any real number: the root of its square is |x|, unless the pack says it is above zero.
  assert.equal(worked("return root(x.pow(2));"), "|x|");
  // So two letters under one even root stay under it together: xy is above zero where both are below it.
  printed("return root(x.pow(3).mul(y));", "|x|\\sqrt{xy}");
  printed("return root(x.pow(3).mul(y));", "x\\sqrt{xy}", BOTH);
  printed("return root(x.mul(-2));", "\\sqrt{-2x}");
  printed("return root(x.pow(2).mul(y).mul(-8));", "2|x|\\sqrt{-2y}");
  printed("return root(x.mul(y)).div(y);", "\\frac{\\sqrt{xy}}{y}");
  assert.equal(worked("return root(x.mul(y)).at({x: -1, y: -4});"), "2");
  assert.equal(worked("return root(x.pow(3).mul(y)).at({x: -1, y: -4});"), "2");
  assert.equal(worked("return root(x.div(y)).at({x: -1, y: -4});"), "1/2");
  assert.equal(worked("return root(x.mul(y)).div(y).at({x: -1, y: -4});"), "-1/2");
  refused("return root(x).mul(root(y)).at({x: -1, y: -4});", /no value/);
  assert.equal(K.withLetters(X, () => worked("return root(x.pow(2));")), "x");
});
test("bars to an even power are left to drop in a stated answer", () => {
  states("return abs(sin(x)).pow(2);", ["\\sin^2 x", "(\\sin x)^2"], ["|\\sin x|^2", "(|\\sin x|)^{2}"]);
  states("return abs(x.add(1)).pow(2).mul(sin(x));", ["(x^2 + 2x + 1)\\sin x", "(x + 1)^2\\sin x"], ["|x + 1|^2\\sin x"]);
  states("return abs(sin(x)).pow(4);", ["\\sin^4 x"], ["|\\sin x|^4"]);
  // To an odd power the bars stay.
  states("return abs(x).pow(3);", ["|x|^3", "x^2|x|"], ["x^3"]);
});

test("a root of letters is stated in simplest form or as a fraction power, and not with a factor left under it", () => {
  states("return root(x.pow(3).mul(12));", ["2x\\sqrt{3x}", "2x\\sqrt{3}\\sqrt{x}", "2\\sqrt{3}x^{3/2}", "2\\sqrt{3}x^{\\frac{3}{2}}"], ["\\sqrt{12x^3}", "2\\sqrt{3x^3}", "x\\sqrt{12x}", "2x\\sqrt{3}", "4x\\sqrt{3x}"]);
  states("return root(x.sub(4)).add(1);", ["\\sqrt{x - 4} + 1", "1 + \\sqrt{x-4}", "(x-4)^{1/2} + 1"], ["\\sqrt{x + 4} + 1", "\\sqrt{x} - 2 + 1", "\\sqrt{x - 3}"]);
});
test("a formula is solved for a letter that is squared, cubed or under a root", () => {
  printed('return Equation(P("A"), r.pow(2).mul(PI)).solvedFor("r");', "r = \\sqrt{\\frac{A}{\\pi}}");
  printed('return Equation(P("V"), r.pow(3).mul(PI).mul(F(4, 3))).solvedFor("r");', "r = \\sqrt[3]{\\frac{3V}{4\\pi}}");
  printed('return Equation(P("T"), root(P("L").div(P("g"))).mul(PI).mul(2)).solvedFor("L");', "L = \\frac{T^2g}{4\\pi^2}");
  printed('return Equation(P("c").pow(2), a.pow(2).add(P("b").pow(2))).solvedFor("a");', "a = \\sqrt{c^2 - b^2}");
  printed('return Equation(P("E"), P("m").mul(P("v").pow(2)).div(2)).solvedFor("v");', "v = \\sqrt{\\frac{2E}{m}}");
  assert.equal(worked('return Equation(root(x.add(3)), 5).solvedFor("x");'), "x = 22");
  states('return Equation(P("A"), r.pow(2).mul(PI)).solvedFor("r");', ["r = \\sqrt{\\frac{A}{\\pi}}", "r = \\frac{\\sqrt{A}}{\\sqrt{\\pi}}", "r = \\frac{\\sqrt{A\\pi}}{\\pi}"], ["r = \\frac{A}{\\pi}", "r = \\sqrt{A\\pi}", "r = \\sqrt{\\frac{\\pi}{A}}", "r = \\frac{\\sqrt{A}}{\\pi}"]);
  // √(2E/m) has a value where E and m are both below zero: √(2E) over √m has none there, and √(2Em) over m is below
  // zero there. They are the answer where the pack says E and m are above zero.
  const energy = 'return Equation(P("E"), P("m").mul(P("v").pow(2)).div(2)).solvedFor("v");';
  states(energy, ["v = \\sqrt{\\frac{2E}{m}}"], ["v = \\frac{2E}{m}", "v = \\sqrt{\\frac{4E}{2m}}", "v = \\sqrt{\\frac{E}{m}}", "v = \\sqrt{2Em}", "v = \\frac{\\sqrt{2E}}{\\sqrt{m}}", "v = \\frac{\\sqrt{2Em}}{m}"]);
  states(energy, ["v = \\sqrt{\\frac{2E}{m}}", "v = \\frac{\\sqrt{2E}}{\\sqrt{m}}", "v = \\frac{\\sqrt{2Em}}{m}"], ["v = \\sqrt{\\frac{4E}{2m}}", "v = \\sqrt{2Em}"], { E: "positive", m: "positive" });
  printed(energy, "v = \\sqrt{\\frac{2E}{m}}", { E: "positive", m: "positive" });
});
test("solving for a letter to an even power gives the root above zero, and a letter in two powers is refused by name", () => {
  assert.equal(worked('return Equation(x.pow(2), 4).solvedFor("x");'), "x = 2");
  refused('return Equation(x.pow(2).add(x), 4).solvedFor("x");', /solvedFor takes a letter the equation has to one power only, and this has x and x\^2\. Bring it to zero on one side and use roots\(\)\./);
});

/* ---------- logs and e ---------- */

test("a log that is not a fraction is exact, and one that is a fraction is the fraction", () => {
  printed("return ln(3);", "\\ln 3");
  printed("return log(5, 3);", "\\log_{3} 5");
  printed("return log(12, 8);", "\\log_{8} 12");
  printed("return log(x, 10);", "\\log x");
  printed("return log(x, 2).mul(3).add(1);", "3\\log_{2} x + 1");
  printed("return E.sub(1);", "e - 1");
  printed("return E.pow(2).mul(3);", "3e^{2}");
  printed("return E.mul(2).sub(3);", "2e - 3");
  printed("return ln(F(5, 2)).mul(5);", "5\\ln\\left(\\frac{5}{2}\\right)");
  assert.equal(worked("return log(8, 2);"), "3");
  assert.equal(worked("return log(27, 9);"), "3/2");
  assert.equal(worked("return log(F(1, 8), 2);"), "-3");
  assert.equal(worked("return ln(E.pow(3));"), "3");
  assert.equal(worked("return exp(ln(5));"), "5");
  assert.equal(worked("return exp(1);"), "e");
  assert.equal(worked("return exp(0);"), "1");
  assert.equal(worked("return rounded(ln(3), 0.001);"), "1099/1000");
  assert.equal(worked("return rounded(log(5, 3), 0.01);"), "73/50");
  refused("return ln(-2);", /The log of -2 is not a real number\. A log takes a number above 0\./);
  refused("return ln(0);", /The log of 0 is not a number/);
});
test("the logs of numbers are one log, and the log of a product of letters is written out", () => {
  printed("return ln(6).sub(ln(2));", "\\ln 3");
  printed("return ln(2).add(ln(3).mul(2));", "\\ln 18");
  printed("return ln(8);", "3\\ln 2");
  printed("return ln(F(1, 2));", "-\\ln 2");
  printed("return ln(x.pow(2).mul(y));", "2\\ln|x| + \\ln y");
  printed("return ln(x.pow(2).mul(y));", "2\\ln x + \\ln y", BOTH);
  printed("return ln(x.mul(E));", "\\ln x + 1");
  // One log of a number too long to read is kept as the logs it is made of.
  printed("return ln(5).mul(F(25, 32)).sub(ln(2).mul(F(23, 16)));", "\\frac{25}{32}\\ln 5 - \\frac{23}{16}\\ln 2");
  states("return ln(2).add(ln(3).mul(2));", ["\\ln 18", "\\ln(18)"], ["\\ln 2 + 2\\ln 3", "\\ln 2 + \\ln 9", "2.89", "\\ln 12"]);
  states("return ln(8);", ["3\\ln 2", "\\ln 8"], ["\\ln 4 + \\ln 2", "2.079", "\\ln 6"]);
  states("return ln(x.pow(2).mul(y));", ["2\\ln|x| + \\ln y", "\\ln(x^2y)", "\\ln x^2 + \\ln y"], ["2\\ln x + \\ln y", "2\\ln x + y", "\\ln(2x + y)", "2\\ln(xy)"]);
  // Bars on a letter above zero are left to take off, as a factor left under a root is.
  states("return ln(x.pow(2).mul(y));", ["2\\ln x + \\ln y", "\\ln(x^2y)"], ["2\\ln|x| + \\ln y", "2\\ln x + y", "\\ln(2x + y)", "2\\ln(xy)"], BOTH);
});
test("an exact log is stated in any base, and a decimal for it is not confirmed", () => {
  states("return log(5, 3);", ["\\log_3 5", "\\log_{3} 5", "\\frac{\\ln 5}{\\ln 3}", "\\frac{\\log 5}{\\log 3}"], ["\\log_5 3", "1.465", "\\frac{\\ln 3}{\\ln 5}", "\\frac{5}{3}", "\\ln 5 - \\ln 3"]);
  states("return ln(3);", ["\\ln 3", "\\ln(3)", "ln 3", "\\log_e 3"], ["1.0986", "\\ln 9 - \\ln 3", "\\frac{\\ln 9}{2}", "\\log 3"]);
  states("return ln(2).div(6).neg();", ["-\\frac{\\ln 2}{6}", "-\\frac{1}{6}\\ln 2", "\\frac{-\\ln 2}{6}"], ["-0.1155", "\\frac{\\ln 2}{6}", "-\\ln 12"]);
});
test("an equation with the letter in a power or in a log is solved exactly", () => {
  printed('return Equation(pow(3, x), 5).solvedFor("x");', "x = \\log_{3} 5");
  printed('return Equation(pow(F("1.04"), t).mul(1500), 3000).solvedFor("t");', "t = \\frac{\\ln 2}{\\ln 1.04}");
  printed('return Equation(exp(x.mul(2)), 7).solvedFor("x");', "x = \\frac{1}{2}\\ln 7");
  printed('return Equation(ln(x), 2).solvedFor("x");', "x = e^{2}");
  printed('return Equation(pow(2, x.add(1)), 20).solvedFor("x");', "x = \\log_{2} 10");
  printed('return Equation(P("A"), P("P").mul(exp(r.mul(t)))).solvedFor("t");', "t = \\frac{\\ln\\left(\\frac{A}{P}\\right)}{r}");
  printed('return Equation(P("A"), P("P").mul(exp(r.mul(t)))).solvedFor("t");', "t = \\frac{\\ln A - \\ln P}{r}", { A: "positive", P: "positive" });
  assert.equal(worked('return Equation(log(x, 2), 5).solvedFor("x");'), "x = 32");
  assert.equal(worked('return Equation(pow(F(1, 2), t.div(8)).mul(80), 10).solvedFor("t");'), "t = 24");
  states('return Equation(pow(3, x), 5).solvedFor("x");', ["x = \\log_3 5", "x = \\frac{\\ln 5}{\\ln 3}", "x = \\frac{\\log 5}{\\log 3}"], ["x = \\log_5 3", "x = 1.46", "x = \\frac{5}{3}", "x = \\ln 5 - \\ln 3"]);
  states('return Equation(pow(F("1.04"), t).mul(1500), 3000).solvedFor("t");', ["t = \\frac{\\ln 2}{\\ln 1.04}", "t = \\log_{1.04} 2", "t = \\frac{\\log 2}{\\log 1.04}"], ["t = 17.67", "t = \\frac{\\ln 1.04}{\\ln 2}", "t = \\frac{\\ln 3000}{\\ln 1.04}"]);
});

/* ---------- the letter in a power ---------- */

test("a power with the letter in it prints as a class writes it", () => {
  printed("return pow(2, n.sub(1)).mul(5);", "5 \\cdot 2^{n - 1}");
  printed("return pow(F(2, 3), n.sub(1)).mul(27);", "27\\left(\\frac{2}{3}\\right)^{n - 1}");
  printed("return pow(-2, n.sub(1)).mul(3);", "3(-2)^{n - 1}");
  printed('return pow(F("1.04"), t).mul(1500);', "1500 \\cdot 1.04^{t}");
  printed('return pow(F("0.5"), k);', "\\left(\\frac{1}{2}\\right)^{k}");
  printed("return pow(2, n).sub(1);", "2^{n} - 1");
  printed("return pow(2, n).mul(12);", "12 \\cdot 2^{n}");
  printed("return a.mul(pow(r, n.sub(1)));", "ar^{n - 1}");
  printed('return P("P").mul(pow(r.add(1), t));', "P(r + 1)^{t}");
  printed("return pow(x, n);", "x^{n}");
  printed("return exp(x).pow(2);", "e^{2x}");
});
test("the laws of exponents hold with the letter in the power", () => {
  assert.equal(worked("return pow(2, n).mul(pow(2, 3));"), "2^{n + 3}");
  assert.equal(worked("return pow(2, n).mul(pow(3, n));"), "6^{n}");
  assert.equal(worked("return pow(2, n.add(1)).div(pow(2, n));"), "2");
  assert.equal(worked("return pow(4, n).div(pow(2, n));"), "2^{n}");
  assert.equal(worked("return pow(3, n.mul(2));"), "9^{n}");
  assert.equal(worked("return pow(2, n).mul(3).sub(pow(2, n));"), "2^{n + 1}");
  assert.equal(worked("return exp(x).mul(exp(x.neg()));"), "1");
  assert.equal(worked("return x.mul(pow(x, n));"), "x^{n + 1}");
  assert.equal(worked("return pow(2, 10);"), "1024");
  assert.equal(worked("return pow(2, F(1, 2));"), "\\sqrt{2}");
  assert.equal(worked("return pow(2, -3);"), "1/8");
  assert.equal(worked('return pow(F("1.04"), t).mul(1500).at(2);'), "8112/5");
  assert.equal(worked("return pow(F(1, 2), t.div(8)).mul(80).at(24);"), "10");
});
test("an nth term and a growth formula are stated in their usual writings, and a shifted power is not confirmed", () => {
  states("return pow(2, n.sub(1)).mul(5);", ["5 \\cdot 2^{n-1}", "5(2)^{n - 1}", "5 \\times 2^{n-1}", "\\frac{5}{2} \\cdot 2^n"], ["5 \\cdot 2^n", "10^{n-1}", "5 \\cdot 2^{n+1}", "2 \\cdot 5^{n-1}", "5 \\cdot 2n - 1"]);
  states("return pow(F(2, 3), n.sub(1)).mul(27);", ["27\\left(\\frac{2}{3}\\right)^{n-1}", "27(\\frac{2}{3})^{n-1}"], ["27 \\cdot \\frac{2}{3} \\cdot (n-1)", "27\\left(\\frac{2}{3}\\right)^{n}", "18^{n-1}"]);
  states("return pow(-2, n.sub(1)).mul(3);", ["3(-2)^{n-1}", "3 \\cdot (-2)^{n - 1}"], ["3 \\cdot -2^{n-1}", "-3(2)^{n-1}", "(-6)^{n-1}"]);
  states('return pow(F("1.04"), t).mul(1500);', ["1500(1.04)^t", "1500 \\cdot 1.04^{t}", "1500\\left(\\frac{26}{25}\\right)^t"], ["1500(1.4)^t", "1500(0.04)^t", "1500 \\cdot 1.04t", "1560^t"]);
  states('return Equation(P("A"), pow(F("1.04"), t).mul(1500));', ["A = 1500(1.04)^t", "A = 1500 \\cdot 1.04^{t}"], ["A = 1500(1.04)t", "A = 1500(1.4)^t"]);
  states("return a.mul(pow(r, n.sub(1)));", ["ar^{n-1}", "a \\cdot r^{n - 1}"], ["ar^n", "a^{n-1}r", "(ar)^{n-1}"]);
});
test("sigma adds up terms that grow by one ratio, to a last term or with none", () => {
  assert.equal(worked('return sigma(pow(2, k), "k", 0, 5);'), "63");
  assert.equal(worked('return sigma(pow(2, k), "k", 0, n);'), "2^{n + 1} - 1");
  assert.equal(worked('return sigma(pow(F(2, 3), k.sub(1)).mul(27), "k", 1, n);'), "81 - 81\\left(\\frac{2}{3}\\right)^{n}");
  assert.equal(worked('return sigma(pow(-2, k).mul(3), "k", 0, 4);'), "33");
  assert.equal(worked('return sigma(pow(F(1, 2), k).mul(3), "k", 0, Infinity);'), "6");
  assert.equal(worked('return sigma(P(1).div(pow(2, k)), "k", 1, Infinity);'), "1");
  assert.equal(worked('return sigma(a.mul(pow(r, k)), "k", 0, n.sub(1));'), "\\frac{ar^{n} - a}{r - 1}");
  assert.equal(worked('return sigma(k.pow(2), "k", 1, n);'), "\\frac{1}{3}n^3 + \\frac{1}{2}n^2 + \\frac{1}{6}n");
  states('return sigma(a.mul(pow(r, k)), "k", 0, n.sub(1));', ["\\frac{a(r^n - 1)}{r - 1}", "\\frac{a(1 - r^n)}{1 - r}", "\\frac{ar^n - a}{r - 1}"], ["\\frac{a(r^n - 1)}{r + 1}", "\\frac{a(r^{n-1} - 1)}{r - 1}", "ar^n"]);
  refused('return sigma(pow(2, k), "k", 0, Infinity);', /This sum has no value: its ratio is 2, and the terms do not shrink\./);
  refused('return sigma(sin(k), "k", 1, n);', /sigma adds up a polynomial, or terms that grow by one ratio/);
});

/* ---------- |x| and powers that are fractions ---------- */

test("an absolute value keeps its bars, and what comes out of them comes out", () => {
  printed("return abs(x.add(2)).neg().add(4);", "4 - |x + 2|");
  printed("return abs(x.mul(-2));", "2|x|");
  printed("return abs(x.neg().sub(2));", "|x + 2|");
  printed("return abs(x.mul(3).sub(6));", "3|x - 2|");
  assert.equal(worked("return abs(-3);"), "3");
  assert.equal(worked("return abs(F(-7, 2));"), "7/2");
  assert.equal(worked("return abs(x).at(-3);"), "3");
  assert.equal(worked("return abs(x).pow(2);"), "x^2");
  states("return abs(x.add(2)).neg().add(4);", ["-|x + 2| + 4", "4 - |x + 2|", "-\\left|x + 2\\right| + 4", "4 - \\lvert x + 2 \\rvert"], ["-|x - 2| + 4", "|x + 2| + 4", "-x - 2 + 4", "-|x + 2| - 4", "2 - x"]);
  states('return Equation(y, abs(x.add(2)).neg().add(4));', ["y = -|x + 2| + 4", "y = 4 - |x + 2|"], ["y = |x + 2| - 4", "y = -|x| + 2 + 4"]);
});
test("a letter to a fraction power is a root of it, and the laws of exponents hold", () => {
  printed("return x.pow(F(2, 3));", "\\sqrt[3]{x^2}");
  printed("return x.pow(F(-1, 2));", "\\frac{1}{\\sqrt{x}}");
  printed("return x.pow(F(3, 2));", "x\\sqrt{x}");
  printed("return P(3).div(root(x).mul(2));", "\\frac{3}{2\\sqrt{x}}");
  printed("return x.pow(F(3, 2)).integral();", "\\frac{2}{5}x^2\\sqrt{x} + C");
  assert.equal(worked("return x.pow(F(1, 2)).mul(x.pow(F(3, 2)));"), "x^2");
  assert.equal(worked("return x.pow(F(5, 2)).div(x.pow(F(1, 2)));"), "x^2");
  assert.equal(worked("return x.pow(F(1, 3)).pow(3);"), "x");
  assert.equal(worked('return x.pow(F("0.5"));'), "\\sqrt{x}");
  assert.equal(worked("return pow(x, F(1, 2));"), "\\sqrt{x}");
  states("return x.pow(F(2, 3));", ["x^{2/3}", "x^{\\frac{2}{3}}", "\\sqrt[3]{x^2}", "(\\sqrt[3]{x})^2"], ["x^{3/2}", "\\sqrt{x^3}", "\\frac{2}{3}x", "x^{2/3} + 0"]);
  states("return x.pow(F(1, 2)).mul(x.pow(F(3, 2)));", ["x^2"], ["x^{3/4}", "x^{1/2}x^{3/2}", "x^{3}"]);
});

/* ---------- answers written with Σ or ∫ ---------- */

test("an integral left as it is written matches in any letter, and its value is worked out", () => {
  printed('return Integral(x.pow(2), "x", 1, 3);', "\\int_{1}^{3} x^2\\,dx");
  assert.equal(worked('return Integral(x.pow(2), "x", 1, 3).value();'), "26/3");
  assert.equal(worked('return Integral(sin(x), "x", 0, PI).value();'), "2");
  assert.equal(worked('return Integral(P(1).div(x), "x", 1, E).value();'), "1");
  states('return Integral(x.pow(2), "x", 1, 3);', ["\\int_1^3 x^2\\,dx", "\\int_{1}^{3} x^{2} dx", "\\int_1^3 t^2\\,dt"], ["\\int_0^3 x^2\\,dx", "\\int_1^3 x\\,dx", "\\int_1^3 2x\\,dx", "\\frac{26}{3}", "\\int_3^1 x^2\\,dx"]);
  refused("return Integral(x.pow(2), 1, 3);", /Integral takes what is integrated, its letter and the two ends/);
});
test("a sum left as it is written matches in any counting letter, and its value is worked out", () => {
  printed('return Sigma(P("i").mul(2).sub(1), "i", 1, n);', "\\sum_{i=1}^{n} \\left(2i - 1\\right)");
  printed('return Sigma(k.pow(2), "k", 1, 4);', "\\sum_{k=1}^{4} k^2");
  printed('return Sigma(pow(2, k), "k", 0, 5);', "\\sum_{k=0}^{5} 2^{k}");
  assert.equal(worked('return Sigma(P("i").mul(2).sub(1), "i", 1, 5).value();'), "25");
  assert.equal(worked('return Sigma(k.pow(2), "k", 1, 4).value();'), "30");
  assert.equal(worked('return Sigma(pow(2, k), "k", 0, 5).value();'), "63");
  states('return Sigma(P("i").mul(2).sub(1), "i", 1, n);', ["\\sum_{i=1}^{n} (2i - 1)", "\\sum_{k=1}^{n} (2k - 1)", "\\sum_{i=1}^n \\left(2i - 1\\right)", "\\sum_{i=0}^{n-1} (2i + 1)"],
    ["\\sum_{i=1}^{n} (2i + 1)", "\\sum_{i=0}^{n} (2i - 1)", "\\sum_{i=1}^{n} 2i - 1", "n^2", "\\sum_{i=1}^{n-1} (2i - 1)"]);
  refused('return Sigma(P("i"), 1, 5);', /Sigma takes what is added, its counting letter and the two ends/);
});

/* ---------- numbers in decimals, and what the checker says ---------- */

test("a formula solved for a letter keeps π under the root with what divides it, and a shared number or π is not left in", () => {
  const radius = 'return Equation(P("V"), r.pow(2).mul(P("h")).mul(PI)).solvedFor("r");';
  printed(radius, "r = \\sqrt{\\frac{V}{\\pi h}}");
  states(radius, ["r = \\sqrt{\\frac{V}{h\\pi}}"],
    ["r = \\frac{V}{\\pi h}", "r = \\sqrt{\\frac{V}{h}}", "r = \\sqrt{\\frac{2V}{2\\pi h}}", "r = \\sqrt{\\frac{\\pi V}{\\pi^2 h}}", "r = \\frac{\\sqrt{V}}{\\sqrt{\\pi h}}", "r = \\frac{\\sqrt{\\pi hV}}{\\pi h}"]);
  states(radius, ["r = \\frac{\\sqrt{V}}{\\sqrt{\\pi h}}", "r = \\sqrt{\\frac{V}{h\\pi}}", "r = \\frac{\\sqrt{\\pi hV}}{\\pi h}"],
    ["r = \\sqrt{\\frac{2V}{2\\pi h}}", "r = \\sqrt{\\frac{\\pi V}{\\pi^2 h}}"], { V: "positive", h: "positive" });
  const sphere = 'return Equation(P("S"), r.pow(2).mul(PI).mul(4)).solvedFor("r");';
  printed(sphere, "r = \\frac{1}{2}\\sqrt{\\frac{S}{\\pi}}");
  states(sphere, ["r = \\frac{\\sqrt{S}}{2\\sqrt{\\pi}}"], ["r = \\sqrt{\\frac{S}{4\\pi}}"]);
  printed('return Equation(P("V"), r.pow(3).mul(PI).mul(F(4, 3))).solvedFor("r");', "r = \\sqrt[3]{\\frac{3V}{4\\pi}}");
  states('return Equation(P("V"), r.pow(3).mul(PI).mul(F(4, 3))).solvedFor("r");', [], ["r = \\sqrt[3]{\\frac{6V}{8\\pi}}"]);
  // The same holds with no root: a fraction with a number or a π in every term above and below is not in lowest terms.
  states("return sin(x).mul(F(3, 2));", ["\\frac{3\\sin x}{2}", "\\frac{3}{2}\\sin x"], ["\\frac{6\\sin x}{4}", "\\frac{3\\pi\\sin x}{2\\pi}"]);
  states("return sin(x).mul(PI).div(2);", ["\\frac{\\pi\\sin x}{2}", "\\frac{\\pi}{2}\\sin x"], ["\\frac{2\\pi\\sin x}{4}", "\\frac{\\pi^2\\sin x}{2\\pi}"]);
  states("return sin(x).div(PI);", ["\\frac{\\sin x}{\\pi}", "\\frac{1}{\\pi}\\sin x"]);
});

test("a product or a quotient of sines and cosines that is one function is not the answer while it is written with two", () => {
  // The question restated is refused: csc x cos x for cot x. A product that has no shorter writing stays right.
  states("return csc(x).mul(cos(x));", ["\\cot x", "\\cot(x)", "\\frac{1}{\\tan x}"], ["\\csc x\\cos x", "\\frac{\\cos x}{\\sin x}", "\\tan x", "\\cos x"]);
  states("return tan(x).pow(2);", ["\\tan^2 x"], ["\\frac{\\sin^2 x}{\\cos^2 x}", "\\sec^2 x - 1"]);
  states("return sec(x).mul(tan(x));", ["\\sec x\\tan x", "\\frac{\\sin x}{\\cos^2 x}", "\\frac{\\tan x}{\\cos x}"]);
  states("return sec(x).mul(csc(x));", ["\\sec x\\csc x", "\\csc x\\sec x", "\\frac{1}{\\sin x\\cos x}"], ["\\tan x\\csc^2 x"]);
  states("return sin(x).mul(2).mul(cos(x));", ["2\\sin x\\cos x"], ["2\\sin^2 x\\cot x"]);
  states("return sin(x.mul(3)).mul(cos(x.mul(3))).mul(6);", ["6\\sin 3x\\cos 3x"]);
  states("return sin(x).mul(cos(x.mul(2)));", ["\\sin x\\cos 2x"]);
});

test("an equation with the letter inside an inverse sine, cosine or tangent is solved where the other side is an angle it gives", () => {
  printed('return Equation(atan(x), PI.div(4)).solvedFor("x");', "x = 1");
  printed('return Equation(asin(x.div(2)), PI.div(6)).solvedFor("x");', "x = 1");
  printed('return Equation(acos(x), PI.mul(2).div(3)).solvedFor("x");', "x = -\\frac{1}{2}");
  printed('return Equation(atan(x).mul(2), PI.div(2)).solvedFor("x");', "x = 1");
  printed('return Equation(asin(x), PI.div(2)).solvedFor("x");', "x = 1");
  printed('return Equation(atan(x), 1).solvedFor("x");', "x = \\tan 1");
  refused('return Equation(asin(x), 2).solvedFor("x");', /No x has an arcsin of 2: it is outside the angles an arcsin gives\./);
  refused('return Equation(atan(x), PI.div(2)).solvedFor("x");', /No x has an arctan of \\frac\{\\pi\}\{2\}/);
  refused('return Equation(acos(x), PI.neg()).solvedFor("x");', /No x has an arccos of -\\pi/);
  refused('return Equation(atan(x), y).solvedFor("x");', /solvedFor undoes an arctan only where the other side is a number\. Take the tangent of both sides in the check\./);
  // Inside a sine or bars there is more than one answer, and each refusal says what to do.
  refused('return Equation(sin(x), F(1, 2)).solvedFor("x");', /x is inside a sin, which has more than one answer\. For every angle use asin\.all, acos\.all or atan\.all\./);
  refused('return Equation(abs(x), 2).solvedFor("x");', /x is inside \| \|, which has more than one answer\. Solve each of the two cases, and return the list\./);
});

test("where a derivative is zero is found exactly by solving for the letter, by dividing e^x out, or by proving an angle", () => {
  printed('return Equation(x.mul(ln(x)).derivative(), 0).solvedFor("x");', "x = e^{-1}");
  states('return Equation(x.mul(ln(x)).derivative(), 0).solvedFor("x");', ["x = \\frac{1}{e}"], ["x = 0.368", "x = e"]);
  printed('return Equation(exp(x).sub(x.mul(2)).derivative(), 0).solvedFor("x");', "x = \\ln 2");
  printed('return Equation(ln(x).div(x).derivative(), 0).solvedFor("x");', "x = e");
  printed('return Equation(x.mul(root(P(4).sub(x))).derivative(), 0).solvedFor("x");', "x = \\frac{8}{3}");
  states('return Equation(x.pow(2).mul(ln(x)).derivative().div(x), 0).solvedFor("x");', ["x = e^{-1/2}", "x = \\frac{1}{\\sqrt{e}}", "x = \\frac{\\sqrt{e}}{e}"], ["x = \\sqrt{e}"]);
  // With e^x in every term, what is left once it is divided out is a polynomial, and its roots are exact.
  assert.equal(worked("return x.pow(2).mul(exp(x)).derivative().div(exp(x)).roots();"), "-2, 0");
  assert.equal(worked("return x.mul(exp(x.neg())).derivative().div(exp(x.neg())).roots();"), "1");
  states("return Point(1, x.mul(exp(x.neg())).at(1));", ["(1, \\frac{1}{e})", "\\left(1, e^{-1}\\right)"], ["(1, 0.37)", "(1, e)"]);
  // An angle found with acos.all is proved to be a zero, exactly.
  assert.equal(worked("return x.sub(sin(x).mul(2)).derivative().at(PI.div(3));"), "0");
  assert.equal(worked("return x.sub(sin(x).mul(2)).derivative().at(PI.mul(5).div(3));"), "0");
  assert.equal(worked("return sin(x).add(cos(x)).derivative().at(PI.div(4));"), "0");
  assert.notEqual(worked("return x.sub(sin(x).mul(2)).derivative().at(PI.div(6));"), "0");
  // The second derivative says which kind of point it is.
  printed("return x.mul(exp(x.neg())).derivative().derivative().at(1);", "-e^{-1}");
});

test("the rule of terms that are multiplied by one number each time is found, with a number added too", () => {
  printed("return nthTerm([5, 10, 20, 40]);", "5 \\cdot 2^{n - 1}");
  printed("return nthTerm([5, 10, 20]);", "5 \\cdot 2^{n - 1}");
  printed("return nthTerm([1, 2, 4, 8, 16]);", "2^{n - 1}");
  printed("return nthTerm([27, 18, 12, 8]);", "27\\left(\\frac{2}{3}\\right)^{n - 1}");
  printed("return nthTerm([3, -6, 12, -24]);", "3(-2)^{n - 1}");
  printed("return nthTerm([8, -4, 2, -1]);", "-16\\left(-\\frac{1}{2}\\right)^{n}");
  printed("return nthTerm([2, 4, 8, 16], 0);", "2^{n + 1}");
  // Multiplied by 3 and then 2 added, a_n = 3a_{n-1} + 2: the closed form, proved against the recurrence.
  printed("return nthTerm([1, 5, 17, 53]);", "2 \\cdot 3^{n - 1} - 1");
  printed("return nthTerm([1, 5, 17, 53], 0);", "2 \\cdot 3^{n} - 1");
  assert.equal(worked("var f = nthTerm([1, 5, 17, 53], 0); return [f.at({ n: 0 }), f.at({ n: n.add(1) }).sub(f.mul(3)).sub(2), f.at({ n: 4 })];"), "1, 0, 161");
  printed("return nthTerm([6, 4, 3, F(5, 2)]);", "8\\left(\\frac{1}{2}\\right)^{n} + 2");
  assert.equal(worked("return nthTerm([5, 10, 20, 40]).at({ n: 10 });"), "2560");
  // A polynomial rule comes first, and terms that show neither are refused.
  assert.equal(worked("return nthTerm([4, 11, 22, 37, 56]);"), "2n^2 + n + 1");
  assert.equal(worked("return nthTerm([5, 5, 5]);"), "5");
  refused("return nthTerm([1, 1, 2, 3, 5, 8]);", /do not show a polynomial rule.*They do not show a rule that multiplies by one number each time either, with or without a number added\./);
  refused("return nthTerm([1, 4, 9]);", /these 3 terms do not show a polynomial rule/);
  refused("return nthTerm([1, 5, 17]);", /these 3 terms do not show a polynomial rule/);
  // Stated in the usual ways.
  states('return Equation("a_n", nthTerm([5, 10, 20, 40]));', ["a_n = 5 \\cdot 2^{n-1}", "a_n = 5(2)^{n-1}", "a_n = \\frac{5}{2} \\cdot 2^n"], ["a_n = 5 \\cdot 2^n", "a_n = 10^{n-1}"]);
  states("return nthTerm([3, -3, 3, -3]);", ["3(-1)^{n+1}", "3(-1)^{n-1}", "-3(-1)^n"], ["3(-1)^n"]);
  states("return nthTerm([8, -4, 2, -1]);", ["8\\left(-\\frac{1}{2}\\right)^{n-1}", "8(-0.5)^{n-1}"], ["8\\left(\\frac{1}{2}\\right)^{n-1}"]);
  states("return nthTerm([1, 5, 17, 53]);", ["2 \\cdot 3^{n-1} - 1", "\\frac{2}{3} \\cdot 3^n - 1"], ["2 \\cdot 3^n - 1"]);
  states("return nthTerm([6, 4, 3, F(5, 2)]);", ["4\\left(\\frac{1}{2}\\right)^{n-1} + 2", "2 + 2^{3-n}", "\\frac{8}{2^n} + 2"]);
});

test("a log takes a root or π, keeps a typed decimal, and refuses a decimal the computer worked out at once", () => {
  printed("return log(root(2), 2);", "\\frac{1}{2}");
  printed("return log(root(8, 3), 4);", "\\frac{1}{2}");
  printed("return log(PI, 10);", "\\log\\pi");
  printed("return ln(root(2));", "\\frac{1}{2}\\ln 2");
  // A number of several parts stands in brackets inside a function.
  printed("return ln(root(2).add(1));", "\\ln(1 + \\sqrt{2})");
  printed("return ln(PI.add(1)).mul(2);", "2\\ln(1 + \\pi)");
  // A decimal as it is typed is read where the power is a fraction, as it was before.
  assert.equal(worked("return log(0.125, 2);"), "-3");
  assert.equal(worked("return log(1.21, 1.1);"), "2");
  assert.equal(worked('return log("1/8", 2);'), "-3");
  // And where the power is no fraction, the typed decimal stays exact in the log: the time to double at 5%.
  printed("return log(2, 1.05);", "\\frac{\\ln 2}{\\ln 1.05}");
  printed("return log(2, 1 + 5 / 100);", "\\frac{\\ln 2}{\\ln 1.05}");
  refused("return log(0.1 + 0.2, 10);", /0\.30000000000000004 is not exact/);
  // Math.E is not e. The search for a fraction took seconds on such a number before it gave up: now it is not begun.
  const began = performance.now();
  refused("return log(Math.exp(8), Math.E);", /log takes a number: 2980\.9579870417283 is not exact/);
  refused("return log(3, Math.E);", /log takes a number: 2\.718281828459045 is not exact/);
  refused("return log(1 / 3, 3);", /is not exact/);
  assert.ok(performance.now() - began < 1000, "a worked-out decimal is refused at once");
  refused("return log(8);", /log takes a number and then its base/);
  refused("return log(-8, 2);", /The log of -8 is not a real number/);
  refused("return log(8, 1);", /A log cannot have the base 1/);
});

test("a fraction is in lowest terms in powers that are fractions too, and is read back as it is printed", () => {
  // √x · ∛x² above and below is a power of x that every term shares with the bottom. The random battery found the
  // first of these printed with it left in, which the reader then refused.
  printed("return root(x).add(root(x, 3)).add(ln(x)).derivative();", "\\frac{2\\sqrt[3]{x} + 3\\sqrt{x} + 6}{6x}");
  printed("return root(x).add(root(x, 3)).derivative();", "\\frac{3\\sqrt[6]{x} + 2}{6\\sqrt[3]{x^2}}");
  printed("return F(1).div(x).add(F(1).div(root(x))).derivative();", "-\\frac{\\sqrt{x} + 2}{2x^2}");
  printed("return F(1).div(root(x)).add(F(1).div(root(x, 3))).add(F(1).div(x));", "\\frac{\\sqrt[3]{x^2} + \\sqrt{x} + 1}{x}");
  printed("return root(x.add(1)).add(root(x.add(1), 3)).derivative();", "\\frac{3\\sqrt[6]{x + 1} + 2}{6\\sqrt[3]{(x + 1)^{2}}}");
  // What was right before stays as it was.
  printed("return root(x).add(F(1).div(root(x))).derivative();", "\\frac{x - 1}{2x\\sqrt{x}}");
  printed("return x.add(1).div(root(x));", "\\frac{x + 1}{\\sqrt{x}}");
  printed("return root(x).mul(3).add(x.mul(5)).derivative();", "\\frac{10\\sqrt{x} + 3}{2\\sqrt{x}}");
  // Term by term, as a textbook writes it, is the same answer. A wrong power is not.
  states("return root(x).add(root(x, 3)).add(ln(x)).derivative();",
    ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3\\sqrt[3]{x^2}} + \\frac{1}{x}", "\\frac{1}{2}x^{-1/2} + \\frac{1}{3}x^{-2/3} + x^{-1}", "\\frac{2\\sqrt[3]{x} + 3\\sqrt{x} + 6}{6x}"],
    ["\\frac{1}{2\\sqrt{x}} + \\frac{1}{3\\sqrt[3]{x}} + \\frac{1}{x}", "\\frac{2x\\sqrt{x} + 3x\\sqrt[3]{x^2} + 6\\sqrt{x}\\sqrt[3]{x^2}}{6x\\sqrt{x}\\sqrt[3]{x^2}}"]);
  states("return F(1).div(x).add(F(1).div(root(x))).derivative();",
    ["-\\frac{1}{x^2} - \\frac{1}{2x\\sqrt{x}}", "-x^{-2} - \\frac{1}{2}x^{-3/2}"], ["-\\frac{1}{x^2} + \\frac{1}{2x\\sqrt{x}}"]);
});

test("a root or π in front of a fraction is written over the whole bottom, and a number shared through a root is seen", () => {
  printed("return root(x.mul(2)).derivative();", "\\frac{\\sqrt{2}}{2\\sqrt{x}}");
  printed("return root(x.mul(4), 3).derivative();", "\\frac{\\sqrt[3]{4}}{3\\sqrt[3]{x^2}}");
  printed("return PI.div(2).div(root(x));", "\\frac{\\pi}{2\\sqrt{x}}");
  // A power of π that comes out of the root whole stays in front of it: π√x, not √(π²x).
  printed("return PI.mul(root(x));", "\\pi\\sqrt{x}");
  printed("return PI.mul(2).mul(root(x));", "2\\pi\\sqrt{x}");
  printed("return root(2).mul(PI).mul(root(x));", "\\pi\\sqrt{2x}");
  printed("return PI.mul(root(x, 3));", "\\pi\\sqrt[3]{x}");
  printed("return root(PI).mul(root(x));", "\\sqrt{\\pi x}");
  printed("return root(2).sub(3).div(root(x));", "-\\frac{3 - \\sqrt{2}}{\\sqrt{x}}");
  printed("return root(2).sub(3).mul(sin(x)).div(root(x));", "-\\frac{(3 - \\sqrt{2})\\sin x}{\\sqrt{x}}");
  printed("return root(x).sub(root(x.mul(2))).derivative();", "-\\frac{-1 + \\sqrt{2}}{2\\sqrt{x}}");
  states("return root(x.mul(2)).derivative();",
    ["\\frac{\\sqrt{2}}{2\\sqrt{x}}", "\\frac{1}{\\sqrt{2x}}", "\\frac{\\sqrt{2x}}{2x}"],
    ["\\frac{2}{2\\sqrt{2x}}", "\\frac{2\\sqrt{2}}{4\\sqrt{x}}", "\\frac{1}{2\\sqrt{2x}}"]);
  states("return root(x.mul(3)).mul(2).div(x.add(1).mul(3));",
    ["\\frac{2\\sqrt{3x}}{3x + 3}", "\\frac{2\\sqrt{3x}}{3(x + 1)}", "\\frac{2\\sqrt{3}\\sqrt{x}}{3(x + 1)}"], ["\\frac{4\\sqrt{3x}}{6x + 6}"]);
  states("return x.mul(PI).mul(root(3)).div(x.add(2).mul(2));",
    ["\\frac{\\pi\\sqrt{3}x}{2x + 4}", "\\frac{\\sqrt{3}\\pi x}{2(x + 2)}"], ["\\frac{2\\sqrt{3}\\pi x}{4x + 8}"]);
  states("return root(2).add(1).div(x.mul(2));", ["\\frac{1 + \\sqrt{2}}{2x}", "\\frac{\\sqrt{2} + 1}{2x}"], ["\\frac{2 + 2\\sqrt{2}}{4x}"]);
});

test("zeros, turning points and areas of these functions are found in decimals to be rounded", () => {
  assert.equal(worked("return rounded(zeros(ln(x).sub(1), 1, 5)[0], 0.001);"), "1359/500");            // e, 2.718
  assert.equal(worked("return rounded(integral(sin(x).div(x), 1, 2), 0.001);"), "659/1000");
  assert.equal(worked("var top = maximum(x.mul(exp(x.neg())), 0, 5); return Point(rounded(top.at, 0.001), rounded(top.value, 0.001));"), "\\left(1, \\frac{46}{125}\\right)");   // 1/e at 1
  assert.equal(worked("return rounded(derivative(sin(x).mul(x), 2), 0.001);"), "77/1000");              // sin 2 + 2 cos 2
});
test("a whole problem with an answer that is not a polynomial is confirmed, and a wrong one is named", () => {
  const derivative = { words: "the derivative of x^2 sin x", check: 'var x = P("x"); return x.pow(2).mul(sin(x)).derivative();' };
  assert.equal(run({ ...derivative, answer: "2x\\sin x + x^2\\cos x" }), "ok");
  assert.equal(run({ ...derivative, answer: "2x\\cos x" }), "The pack states 2x\\cos x but check gives x^2\\cos x + 2x\\sin x.");
  const growth = { words: "$1500 at 4% a year", given: { start: 1500, rate: "1.04" }, check: 'return Equation(P("A"), pow(F(given.rate), P("t")).mul(given.start));' };
  assert.equal(run({ ...growth, answer: "A = 1500(1.04)^t" }), "ok");
  assert.equal(run({ ...growth, answer: "A = 1500(1.4)^t" }), "The pack states A = 1500(1.4)^t but check gives A = 1500 \\cdot 1.04^{t}.");
});

// Answers that are more than one number or one expression, and the standard methods a check can call.
// A check builds the answer as what it is, and the stated answer matches it however it is usually written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const { F } = K;

// One problem through the checker: "ok", "look" when a number in it is to be looked at again, or its first note.
function run(problem) {
  const result = K.checkProblem({ id: "p", level: "practice", text: { en: problem.words || "" }, ...problem });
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
const value = (code, given) => K.runCheck(code, null, given === undefined ? null : given);
const worked = (code, given) => { const out = value(code, given); assert.equal(out.error, undefined, out.error); return K.show(out.value); };

/* ---------- points and vectors ---------- */

const MIDPOINT = { words: "A(-3, 4) and B(4, 2)", given: { ax: -3, ay: 4, bx: 4, by: 2 }, check: "return Point(given.ax, given.ay).midpoint(Point(given.bx, given.by));" };

test("a point matches however its numbers are written, and only in its own order", () => {
  states(MIDPOINT, ["(1/2, 3)", "(1/2,3)", "(0.5, 3)", ["(\\frac{1}{2}, 3)", "math"], ["\\left(\\frac{1}{2}, 3\\right)", "math"]], ["(3, 1/2)", "(1/2, 4)", "1/2, 3"]);
});
test("a point stated in LaTeX asks to be typeset", () => {
  assert.match(run({ ...MIDPOINT, answer: "(\\frac{1}{2}, 3)" }), /is written in LaTeX. Add show_as = "math"/);
});
test("several points are stated in the order the check builds them, or in any order where it says so", () => {
  const turning = { words: "(-1, 9) and (3, -23)", given: { a: -1, b: 9, c: 3, d: -23 }, check: "return [Point(given.c, given.d), Point(given.a, given.b)];" };
  states(turning, ["(3, -23), (-1, 9)", "(3,-23), (-1,9)"], ["(-1,9), (3,-23)", "(9, -1), (3, -23)"]);
  states({ ...turning, check: "return AnyOrder([Point(given.c, given.d), Point(given.a, given.b)]);" }, ["(-1,9), (3,-23)", "(3, -23), (-1, 9)"], ["(9, -1), (3, -23)"]);
  // The points the engine finds on a curve come in no order of their own.
  states({ words: "x^3 - 3x^2 - 9x + 4", given: { a: 1, b: -3, c: -9, d: 4 }, check: "return P(given.a, given.b, given.c, given.d).turningPoints();" },
    ["(-1,9), (3,-23)", "(3, -23), (-1, 9)"], ["(9, -1), (3, -23)", "(-1, 9)"]);
});
test("points measure distance, slope and area exactly, and vectors add and project", () => {
  assert.equal(worked("return Point(0, 0).distance(Point(4, 6));"), "2\\sqrt{13}");
  assert.equal(worked("return Point(1, 1).slope(Point(4, 3));"), "2/3");
  assert.match(value("return Point(1, 1).slope(Point(1, 3));").error, /straight up/);
  assert.equal(worked("return area([Point(0, 0), Point(4, 0), Point(4, 3)]);"), "6");
  assert.equal(worked("var a = Vector(4, 1), b = Vector(2, 3); return b.times(a.dot(b).div(b.dot(b)));"), "\\langle \\frac{22}{13}, \\frac{33}{13} \\rangle");
  assert.equal(worked("return Vector(3, 4).length();"), "5");
  states({ words: "4 1 2 3", given: { a: 4, b: 1, c: 2, d: 3 }, check: "return Vector(given.a, given.b).add(Vector(given.c, given.d));" },
    ["<6, 4>", ["\\langle 6, 4 \\rangle", "math"], "(6, 4)"], ["<4, 6>"]);
});
test("a point that is only written down is refused like any answer that is", () => {
  assert.match(run({ words: "(3, 4)", check: "return Point(3, 4);", answer: "(3, 4)" }), /only writes the answer down/);
});

/* ---------- sets ---------- */

const UNION = { words: "A = {1, 2, 3}, B = {3, 4, 5}", given: { a: [1, 2, 3], b: [3, 4, 5] }, check: "return SetOf(given.a).union(SetOf(given.b));" };

test("a set matches in any order, with its braces", () => {
  states(UNION, ["{5, 4, 3, 2, 1}", "{1,2,3,4,5}", ["\\{1, 2, 3, 4, 5\\}", "math"]], ["{1, 2, 3, 4}", "1, 2, 3, 4, 5", "{1, 2, 3, 4, 5, 6}"]);
});
test("in math a set's braces are written so that they print", () => {
  assert.match(run({ ...UNION, answer: "{1, 2, 3, 4, 5}", show_as: "math" }), /In math a brace that prints is written \\\{ and \\\}/);
});
test("the set of nothing, a set of words and a set of sets", () => {
  const none = { words: "1 2 3 4", given: { a: [1, 2], b: [3, 4] }, check: "return SetOf(given.a).intersect(SetOf(given.b));" };
  states(none, ["∅", "{}", ["\\varnothing", "math"], ["\\emptyset", "math"]], ["{0}"]);
  const tosses = { words: "H T", given: { sides: ["H", "T"] }, check: "var out = []; given.sides.forEach(function (a) { given.sides.forEach(function (b) { out.push(a + b); }); }); return SetOf(out);" };
  states(tosses, ["{HH, HT, TH, TT}", "{TT, TH, HT, HH}"], ["{HH, HT, TT}"]);
  states({ words: "a b", given: { all: ["a", "b"] }, check: "return SetOf(given.all).subsets();" }, ["{{}, {a}, {b}, {a, b}}", "{{b, a}, {b}, {}, {a}}"], ["{{a}, {b}, {a, b}}"]);
  assert.equal(worked("return SetOf([3, 1, 2, 3]).minus([2]);"), "\\{1, 3\\}");
  assert.equal(value("return SetOf([3, 1, 2, 3]).size;").value.toString(), "3");
});

/* ---------- intervals and inequalities ---------- */

const SOLVED = { words: "3x - 4 ≥ 1", given: { a: 3, b: 4, c: 1 }, check: 'return P("x").mul(given.a).sub(given.b).where(">=", given.c);' };

test("an inequality is solved, and matches as an inequality or as an interval", () => {
  states(SOLVED, [["x \\ge \\frac{5}{3}", "math"], ["x \\geq \\frac{5}{3}", "math"], "x >= 5/3", "x ≥ 5/3", "5/3 <= x", "[5/3, ∞)", ["\\left[\\frac{5}{3}, \\infty\\right)", "math"],
    ["\\{x \\mid x \\ge \\frac{5}{3}\\}", "math"]], ["x > 5/3", "x <= 5/3", "(5/3, ∞)", "x >= 5"]);
});
test("a quadratic inequality is worked out from its roots", () => {
  const inside = { words: "x^2 - 4 < 0", given: { c: 4 }, check: 'return P("x").pow(2).sub(given.c).where("<", 0);' };
  states(inside, ["-2 < x < 2", "(-2, 2)", "x > -2 and x < 2"], ["-2 <= x <= 2", "x < 2"]);
  states({ ...inside, check: 'return P("x").pow(2).sub(given.c).where(">=", 0);' }, ["x <= -2 or x >= 2", ["(-\\infty, -2] \\cup [2, \\infty)", "math"]], ["x < -2 or x > 2"]);
  assert.equal(worked('return P("x").pow(2).add(1).where(">", 0);'), "\\text{all real numbers}");
  assert.equal(worked('return P("x").pow(2).add(1).where("<", 0);'), "\\text{no solution}");
  assert.equal(worked('return P("x").pow(2).sub(2).where("<", 0);'), "-\\sqrt{2} < x < \\sqrt{2}");
});
test("intervals join, meet and leave numbers out", () => {
  const domain = { words: "from 3, not 5", given: { from: 3, not: 5 }, check: 'return Interval(given.from, Infinity, "[)").except(given.not);' };
  states(domain, ["[3, 5) ∪ (5, ∞)", ["[3, 5) \\cup (5, \\infty)", "math"], "3 <= x < 5 or x > 5"], ["[3, ∞)", "(3, 5) ∪ (5, ∞)"]);
  states({ words: "4 7", given: { a: 4, b: 7 }, check: "return Interval(given.b - given.a, given.b + given.a);" }, ["3 < x < 11", "(3, 11)"], ["[3, 11]"]);
  states({ words: "0.52 0.031", given: { p: "0.52", m: "0.031" }, check: "return Interval(F(given.p).sub(given.m), F(given.p).add(given.m));" }, ["(0.489, 0.551)"], ["(0.49, 0.55)"]);
  assert.equal(worked('return Interval(1, 4, "[]").and(Interval(2, 9));'), "(2, 4]");
  assert.equal(worked('return Interval(1, 2).or(Interval(2, 3, "[)"));'), "(1, 3)");
  assert.equal(worked('return Interval(-Infinity, Infinity).except(2).of("x");'), "x \\ne 2");
  assert.match(value('return Interval(3, Infinity, "[]");').error, /open at an end that is not a number/);
});

/* ---------- equations ---------- */

const LINE = { words: "(2, 2) and (6, 0)", given: { ax: 2, ay: 2, bx: 6, by: 0 }, check: "return Line(Point(given.ax, given.ay), Point(given.bx, given.by));" };

test("an equation matches any equation that says the same thing", () => {
  states(LINE, ["x + 2y = 6", ["y = -\\frac{1}{2}x + 3", "math"], "y = -1/2x + 3", "2y = 6 - x", "y = 3 - 0.5x"], ["x + 2y = 5", "y = 1/2x + 3", "x + 2y"]);
  const circle = { words: "center (2, -1), radius 3", given: { h: 2, k: -1, r: 3 }, check: 'var x = P("x"), y = P("y"); return Equation(x.sub(given.h).pow(2).add(y.sub(given.k).pow(2)), given.r * given.r);' };
  states(circle, [["(x - 2)^{2} + (y + 1)^{2} = 9", "math"], ["(x - 2)^2 + (y + 1)^2 = 9", "math"], ["x^2 - 4x + y^2 + 2y = 4", "math"]], [["(x + 2)^2 + (y - 1)^2 = 9", "math"]]);
  assert.equal(worked("return Line(Point(2, 2), Point(6, 0)).standard();"), "x + 2y = 6");
  assert.equal(worked('return Line(Point(2, 2), Point(6, 0)).standard().solvedFor("y");'), "y = -\\frac{1}{2}x + 3");
  assert.equal(worked("return Line(Point(3, 1), Point(3, 8));"), "x = 3");
  assert.equal(worked("return Line(Point(0, 1), 2).meets(Line(Point(0, 7), -1));"), "(2, 5)");
});
test("an equation that models a situation matches however it is arranged", () => {
  const bags = { words: "6 bags hold 48 apples", given: { bags: 6, apples: 48 }, check: 'return Equation(Product(given.bags, "n"), given.apples);' };
  states(bags, ["6 × n = 48", "n × 6 = 48", "6n = 48", "48 ÷ n = 6", "48 = 6 × n"], ["6 + n = 48", "6 × n = 84"]);
});
test("an equation can name a function or a term of a sequence", () => {
  states({ words: "2 3", given: { m: 2, b: 3 }, check: 'return Equation("f(x)", P("x").mul(given.m).add(given.b));' }, ["f(x) = 2x + 3", "f(x) = 3 + 2x"], ["f(x) = 3x + 2", "y = 2x + 3"]);
  const sequence = { words: "3, 7, 11", given: { first: 3, second: 7 }, check: 'var d = given.second - given.first; return [Equation("a_1", given.first), Equation("a_n", P("a_{n-1}").add(d))];' };
  states(sequence, [["a_1 = 3, a_n = a_{n-1} + 4", "math"], ["a_{1} = 3, a_n = a_{n - 1} + 4", "math"]], [["a_1 = 3, a_n = a_{n-1} + 3", "math"], ["a_n = a_{n - 1} + 4, a_{1} = 3", "math"]]);
});

/* ---------- one polynomial over another ---------- */

// (x² − 16)/(x² − x − 12): the top and the bottom share x − 4.
const SIMPLIFY = { words: "(x^2 - 16)/(x^2 - x - 12)", given: { top: 16, middle: 1, bottom: 12 }, check: "return P(1, 0, -given.top).div(P(1, -given.middle, -given.bottom));" };

test("one polynomial over another comes out in lowest terms", () => {
  assert.equal(worked("return P(1, 0, -16).div(P(1, -1, -12));"), "\\frac{x + 4}{x + 3}");
  assert.equal(worked('var x = P("x"); return F(2).div(x.add(3)).add(F(5).div(x.sub(1)));'), "\\frac{7x + 13}{x^2 + 2x - 3}");
  assert.equal(worked('var x = P("x"); return x.pow(2).sub(1).div(x.mul(4)).div(x.add(1).div(x.pow(2).mul(2)));'), "\\frac{x^2 - x}{2}");
  // A fraction inside a fraction.
  assert.equal(worked('var x = P("x"); return F(1).add(F(2).div(x)).div(F(1).sub(F(4).div(x.pow(2))));'), "\\frac{x}{x - 2}");
  // The sign goes on top, and the numbers are whole with nothing all of them share.
  assert.equal(worked('var x = P("x"); return x.sub(3).div(x.mul(-2).add(4));'), "\\frac{-x + 3}{2x - 4}");
  assert.equal(worked('var x = P("x"); return x.div(3).add(F(1, 2)).div(x.sub(F(1, 4)));'), "\\frac{4x + 6}{12x - 3}");
});
test("where nothing is left under it, it is a polynomial or a number again", () => {
  assert.equal(worked("return P(1, 0, -25).div(P(1, 2)).mul(P(1, 2).div(P(1, 5)));"), "x - 5");
  assert.equal(worked("return P(1, 0, -25).div(P(1, 5)).factored();"), "x - 5");
  assert.equal(worked('var x = P("x"); return x.mul(3).div(x.mul(6));'), "1/2");
  assert.equal(worked('var x = P("x"); return x.sub(1).div(F(1).sub(x));'), "-1");
  assert.equal(worked('var x = P("x"); return F(0).div(x.add(1));'), "0");
  // What a function changes by over a step, before the step shrinks to nothing.
  assert.equal(worked('var x = P("x"), h = P("h"), f = P(3, -1, 0); return f.at({ x: x.add(h) }).sub(f).div(h);'), "3h + 6x - 1");
});
test("what the top and the bottom share is found with several letters too", () => {
  assert.equal(worked('var a = P("a"), b = P("b"); return a.pow(2).mul(b).mul(6).sub(a.mul(b.pow(2)).mul(9)).div(a.pow(2).mul(4).sub(b.pow(2).mul(9)));'), "\\frac{3ab}{2a + 3b}");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(4).mul(y.pow(2)).mul(18).div(x.mul(y.pow(5)).mul(12));'), "\\frac{3x^3}{2y^3}");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(2).sub(y.pow(2)).div(x.sub(y).pow(2));'), "\\frac{x + y}{x - y}");
  assert.equal(worked('var a = P("a"), b = P("b"), c = P("c"); return a.mul(c).add(b.mul(c)).add(a).add(b).div(c.pow(2).sub(1).mul(a.add(b).pow(2)));'), "\\frac{1}{ac + bc - a - b}");
  assert.equal(worked('var x = P("x"), y = P("y"), z = P("z"); return x.mul(y).add(x.mul(z)).div(y.pow(2).sub(z.pow(2)));'), "\\frac{x}{y - z}");
});
test("it is stated as one fraction in lowest terms, multiplied out or in factors", () => {
  states(SIMPLIFY,
    [["\\frac{x + 4}{x + 3}", "math"], ["\\dfrac{x+4}{x+3}", "math"], "(x + 4)/(x + 3)", ["\\frac{4 + x}{3 + x}", "math"], ["\\frac{-x - 4}{-x - 3}", "math"], ["-\\frac{x + 4}{-x - 3}", "math"]],
    [["\\frac{2x + 8}{2x + 6}", "math"], ["\\frac{x^2 - 16}{x^2 - x - 12}", "math"], ["\\frac{(x - 4)(x + 4)}{(x - 4)(x + 3)}", "math"], ["1 + \\frac{1}{x + 3}", "math"],
      ["\\frac{x + 5}{x + 3}", "math"], ["\\frac{x + 4}{x - 3}", "math"], "x + 4/x + 3", ["\\frac{\\frac{1}{2}x + 2}{\\frac{1}{2}x + \\frac{3}{2}}", "math"],
      ["\\frac{0.5x + 2}{0.5x + 1.5}", "math"], ["\\frac{x + x + 4 - x}{x + 3}", "math"], ["\\frac{x + 4}{1(x + 3)}", "math"], ["(x + 4)(x + 3)^{-1}", "math"]]);
  const sum = { words: "2/(x + 3) + 5/(x - 1)", given: { a: 2, p: 3, b: 5, q: 1 }, check: 'var x = P("x"); return F(given.a).div(x.add(given.p)).add(F(given.b).div(x.sub(given.q)));' };
  states(sum,
    [["\\frac{7x + 13}{x^2 + 2x - 3}", "math"], ["\\frac{7x + 13}{(x + 3)(x - 1)}", "math"], ["\\frac{7x+13}{(x-1)(x+3)}", "math"], ["\\frac{13 + 7x}{x^2 + 2x - 3}", "math"]],
    [["\\frac{2}{x + 3} + \\frac{5}{x - 1}", "math"], ["\\frac{14x + 26}{2x^2 + 4x - 6}", "math"], ["\\frac{7x + 13}{x^2 + 2x + 0 - 3}", "math"], ["\\frac{7x + 13}{x \\cdot x + 2x - 3}", "math"], ["\\frac{7x + 13}{x(x + 2) - 3}", "math"]]);
});
test("over a number alone it may be written as one fraction or as a polynomial", () => {
  const half = { words: "(x^2 - 1)/(2x + 2)", given: { one: 1, two: 2 }, check: 'var x = P("x"); return x.pow(2).sub(given.one).div(x.mul(given.two).add(given.two));' };
  states(half, [["\\frac{x - 1}{2}", "math"], "(x - 1)/2", ["\\frac{1}{2}x - \\frac{1}{2}", "math"]], [["\\frac{2x - 2}{4}", "math"], ["\\frac{x + 1}{2}", "math"]]);
});
test("a stated one in LaTeX asks to be typeset", () => {
  assert.match(run({ ...SIMPLIFY, answer: "\\frac{x + 4}{x + 3}" }), /is written in LaTeX. Add show_as = "math"/);
});
test("a wrong one is answered with the lowest terms the check gives", () => {
  assert.match(run({ ...SIMPLIFY, answer: "\\frac{2x + 8}{2x + 6}", show_as: "math" }), /The pack states \\frac\{2x \+ 8\}\{2x \+ 6\} but check gives \\frac\{x \+ 4\}\{x \+ 3\}/);
});
test("it has a value, a top and a bottom, and a derivative", () => {
  assert.equal(worked("return P(1, 0, -16).div(P(1, -1, -12)).at(2);"), "6/5");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.add(y).div(x.sub(y)).at({ x: 5, y: 3 });'), "4");
  assert.match(value("return P(1, 0, -16).div(P(1, -1, -12)).at(-3);").error, /The bottom, x \+ 3, is zero there/);
  assert.match(value('var x = P("x"), y = P("y"); return x.add(y).div(x.sub(y)).at(2);').error, /give each a value/);
  assert.equal(worked("return P(1, 0, -16).div(P(1, -1, -12)).top();"), "x + 4");
  assert.equal(worked("return P(1, 0, -25).div(P(1, 5)).top();"), "x - 5");
  assert.equal(worked("return P(1, 0, -25).div(P(1, 5)).bottom();"), "1");
  // An equation of fractions: where the top of one side less the other is zero, but for where a bottom is.
  assert.equal(worked('var x = P("x"); return F(3).div(x.sub(2)).sub(F(5).div(x.add(4))).top().roots();'), "11");
  // Where the bottom it started with is zero, the expression has no value, whatever cancelled.
  assert.equal(worked("return SetOf(P(1, -1, -12).roots());"), "\\{-3, 4\\}");
  assert.equal(worked("return P(2, 1).div(P(1, 0, 3)).derivative();"), "\\frac{-2x^2 - 2x + 6}{x^4 + 6x^2 + 9}");
  assert.equal(run({ words: "(2x + 1)/(x^2 + 3)", given: { a: 2, b: 1, c: 3 }, check: 'var x = P("x"); return x.mul(given.a).add(given.b).div(x.pow(2).add(given.c)).derivative();', answer: "\\frac{-2x^2 - 2x + 6}{(x^2 + 3)^2}", show_as: "math" }), "ok");
  assert.equal(worked('var x = P("x"); return x.div(x.add(1)).pow(-2);'), "\\frac{x^2 + 2x + 1}{x^2}");
  assert.match(value('var x = P("x"), y = P("y"); return x.div(y).derivative();').error, /This has the letters x and y: say which one to take the derivative in, as \.derivative\("x"\)/);
  assert.match(value('var x = P("x"); return x.div(x.sub(x));').error, /divides by zero/);
  // A root or π is a number like any other beside a letter.
  assert.equal(worked('var x = P("x"); return x.div(x.add(1)).add(root(2));'), "\\frac{x + \\sqrt{2}x + \\sqrt{2}}{x + 1}");
});
test("an equation is solved for a letter that is under a fraction or has letters beside it", () => {
  // The inverse of f(x) = (3x − 2)/(x + 4): swap the letters and solve for y.
  const inverse = { words: "f(x) = (3x - 2)/(x + 4)", given: { a: 3, b: 2, c: 4 }, check: 'var x = P("x"), y = P("y"); return Equation(x, y.mul(given.a).sub(given.b).div(y.add(given.c))).solvedFor("y", "f^{-1}(x)");' };
  states(inverse, [["f^{-1}(x) = \\frac{-4x - 2}{x - 3}", "math"], ["f^{-1}(x) = -\\frac{4x + 2}{x - 3}", "math"], ["f^{-1}(x) = \\frac{4x + 2}{3 - x}", "math"]], [["f^{-1}(x) = \\frac{4x + 2}{x - 3}", "math"], ["y = \\frac{-4x - 2}{x - 3}", "math"]]);
  assert.equal(worked('var x = P("x"), y = P("y"); return Equation(x, y.mul(3).sub(2).div(y.add(4))).solvedFor("y");'), "y = \\frac{-4x - 2}{x - 3}");
  // 1/p + 1/q = 1/f, for q.
  assert.equal(worked('var p = P("p"), q = P("q"), f = P("f"); return Equation(F(1).div(p).add(F(1).div(q)), F(1).div(f)).solvedFor("q");'), "q = \\frac{-fp}{f - p}");
  states({ words: "1/p + 1/q = 1/f", given: { one: 1 }, check: 'var p = P("p"), q = P("q"), f = P("f"); return Equation(F(given.one).div(p).add(F(given.one).div(q)), F(given.one).div(f)).solvedFor("q");' },
    [["q = \\frac{fp}{p - f}", "math"], ["q = \\frac{pf}{p - f}", "math"]], [["q = \\frac{fp}{p + f}", "math"]]);
  assert.equal(worked('var A = P("A"), p = P("p"), r = P("r"), t = P("t"); return Equation(A, p.add(p.mul(r).mul(t))).solvedFor("t");'), "t = \\frac{A - p}{pr}");
  assert.equal(worked('return Equation(P("x").mul(4).sub(P("y")), 4).solvedFor("y");'), "y = 4x - 4");
  // A letter to one power only is solved by its root, taken above zero as a length is. Two powers are refused.
  assert.equal(worked('return Equation(P("x").pow(2), 4).solvedFor("x");'), "x = 2");
  assert.match(value('return Equation(P("x").pow(2).add(P("x")), 4).solvedFor("x");').error, /to one power only, and this has x and x\^2/);
  assert.match(value('return Equation(P("x"), 4).solvedFor("y");').error, /this has no y/);
});

/* ---------- numbers with several roots, roots of any kind, and π anywhere ---------- */

// Every way of stating a number with roots or π in it that is right, and every way that is wrong.
const exact = (words, given, check, right, wrong = []) => states({ words, given, check, show_as: "math" }, right, wrong);

test("two different roots, and π beside a root or itself, stay exact", () => {
  assert.equal(worked("return root(41).add(root(26)).add(5);"), "5 + \\sqrt{26} + \\sqrt{41}");
  assert.equal(worked("return PI.mul(root(3));"), "\\pi\\sqrt{3}");
  assert.equal(worked("return PI.mul(PI);"), "\\pi^2");
  assert.equal(worked("return PI.pow(2).div(2);"), "\\frac{\\pi^2}{2}");
  assert.equal(worked("return PI.mul(F(8, 3)).sub(root(3).mul(4));"), "\\frac{8\\pi - 12\\sqrt{3}}{3}");
  assert.equal(worked("return PI.mul(3).mul(root(34));"), "3\\pi\\sqrt{34}");
  // Like roots still combine, and what a simpler kind of number holds is that kind again.
  assert.equal(worked("return root(2).add(root(3)).sub(root(3));"), "\\sqrt{2}");
  assert.equal(worked("return root(2).add(root(3)).mul(root(3).sub(root(2)));"), "1");
  assert.equal(worked("return root(2).add(root(3)).pow(2);"), "5 + 2\\sqrt{6}");
  assert.equal(worked("return root(6).mul(root(10));"), "2\\sqrt{15}");
});
test("numbers with different roots or π in them are told apart exactly", () => {
  assert.equal(worked("return root(10).gt(PI) ? 1 : 0;"), "1");
  assert.equal(worked("return root(2).add(root(3)).lt(PI) ? 1 : 0;"), "0");
  assert.equal(worked("return root(2).add(root(3)).eq(root(F(5).add(root(24)))) ? 1 : 0;"), "1");
  assert.equal(worked("return root(2).add(root(3)).eq(root(10)) ? 1 : 0;"), "0");
  // √2 + √3 is 3.14626 and π is 3.14159: near, and still told apart.
  assert.equal(worked("return root(2).add(root(3)).sub(PI).sign();"), "1");
  assert.equal(worked("return rounded(root(41).add(root(26)), 0.001);"), "5751/500");
  assert.equal(worked("return rounded(PI.pow(2), 0.0001);"), "12337/1250");
  assert.equal(worked('return rounded(root(2).add(root(3)), 1, "down");'), "3");
  assert.ok(Math.abs(K.root(2).add(K.root(3)).toNumber() - 3.1462643699419726) < 1e-12);
  assert.ok(Math.abs(K.root(2).toNumber() - Math.SQRT2) < 1e-15);
});
test("a cube root, or any root, comes out simplified and stays exact", () => {
  assert.equal(worked("return root(20, 3);"), "\\sqrt[3]{20}");
  assert.equal(worked("return root(54, 3);"), "3\\sqrt[3]{2}");
  assert.equal(worked("return root(16, 3).add(root(54, 3));"), "5\\sqrt[3]{2}");
  assert.equal(worked("return root(2, 3).mul(root(4, 3));"), "2");
  assert.equal(worked("return root(-54, 3);"), "-3\\sqrt[3]{2}");
  assert.equal(worked("return root(27, 3);"), "3");
  assert.equal(worked("return root(0, 3);"), "0");
  assert.equal(worked("return root(F(1, 2), 3);"), "\\frac{\\sqrt[3]{4}}{2}");
  assert.equal(worked("return F(5).pow(F(3, 4));"), "\\sqrt[4]{125}");
  assert.equal(worked("return root(4, 4);"), "\\sqrt{2}");
  assert.equal(worked("return root(2).mul(root(2, 3));"), "\\sqrt[6]{32}");
  assert.equal(worked("return root(root(2));"), "\\sqrt[4]{2}");
  assert.equal(worked("return root(2).pow(3);"), "2\\sqrt{2}");
  assert.equal(worked("return root(5, 3).pow(-3);"), "1/5");
  assert.match(value("return root(-16, 4);").error, /The 4th root of -16 is not a real number/);
  assert.match(value("return root(20, 1);").error, /root takes which root to take as a whole number from 2 to 60/);
  assert.match(value("return root(2).pow(99);").error, /pow takes a power from -60 to 60/);
});
test("a root inside a root comes out where it can and is kept where it cannot", () => {
  assert.equal(worked("return root(F(3).add(root(2).mul(2)));"), "1 + \\sqrt{2}");
  assert.equal(worked("return root(F(3).sub(root(5)).div(2));"), "\\frac{-1 + \\sqrt{5}}{2}");
  // The cosine of 15 degrees, from the half-angle formula.
  assert.equal(worked("return root(F(2).add(root(3))).div(2);"), "\\frac{\\sqrt{2} + \\sqrt{6}}{4}");
  assert.equal(worked("return root(F(10).add(root(24)).add(root(40)).add(root(60)));"), "\\sqrt{2} + \\sqrt{3} + \\sqrt{5}");
  assert.equal(worked("return root(F(17).add(root(2).mul(12)), 4);"), "1 + \\sqrt{2}");
  assert.equal(worked("return root(F(4).add(root(2).mul(2)));"), "\\sqrt{4 + 2\\sqrt{2}}");
  assert.equal(worked("return root(F(12).add(root(2).mul(6)));"), "\\sqrt{12 + 6\\sqrt{2}}");
  assert.equal(worked("return root(F(8).add(root(2).mul(4)));"), "2\\sqrt{2 + \\sqrt{2}}");
  // One that is kept is still a number like any other: its square is what was under it.
  assert.equal(worked("var r = root(F(4).add(root(2).mul(2))); return r.mul(r);"), "4 + 2\\sqrt{2}");
  assert.equal(worked("var r = root(F(4).add(root(2).mul(2))); return F(1).div(r).mul(r);"), "1");
  assert.equal(worked("return root(F(1).add(root(2, 3)), 3).pow(3);"), "1 + \\sqrt[3]{2}");
  assert.match(value("return root(F(1).sub(root(2)));").error, /The square root of 1 - \\sqrt\{2\} is not a real number/);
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
    // So the number as the engine writes it is taken for the root of its square.
    assert.equal(K.same(K.tex(x), back, "math"), true);
  }
});

test("a number is divided by π, by roots and by sums of them", () => {
  assert.equal(worked("return F(10).div(PI.mul(2));"), "\\frac{5}{\\pi}");
  assert.equal(worked("return F(1).div(PI.add(1));"), "\\frac{1}{1 + \\pi}");
  assert.equal(worked("return PI.add(2).div(PI);"), "\\frac{2 + \\pi}{\\pi}");
  assert.equal(worked("return PI.pow(2).sub(1).div(PI.add(1));"), "-1 + \\pi");
  assert.equal(worked("return F(1).div(PI.add(1)).add(F(1).div(PI.sub(1)));"), "\\frac{2\\pi}{\\pi^2 - 1}");
  assert.equal(worked("return root(F(50).div(PI));"), "\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}");
  assert.equal(worked("return F(1).div(root(2).add(root(3)));"), "\\sqrt{3} - \\sqrt{2}");
  assert.equal(worked("return F(1).div(F(1).add(root(2, 3)));"), "\\frac{1 - \\sqrt[3]{2} + \\sqrt[3]{4}}{3}");
  assert.equal(worked("return F(6).div(root(2).add(root(3)).add(root(5)));"), "\\frac{3\\sqrt{2} + 2\\sqrt{3} - \\sqrt{30}}{2}");
  assert.match(value("return F(1).div(root(2).sub(root(2)));").error, /divides by zero/);
});
test("a number with roots or π in it is stated in any order, and has to be written out", () => {
  exact("(1,1), (6,1), (2,6)", { a: 5, b: 41, c: 26 }, "return root(given.b).add(root(given.c)).add(given.a);",
    ["5 + \\sqrt{41} + \\sqrt{26}", "\\sqrt{26} + \\sqrt{41} + 5", "5 + √41 + √26"], ["5 + \\sqrt{41} + \\sqrt{27}", "5 + \\sqrt{67}", "2 + 3 + \\sqrt{41} + \\sqrt{26}", "16.5"]);
  exact("radius 3", { r: 3 }, "return PI.mul(root(given.r));", ["\\pi\\sqrt{3}", "\\sqrt{3}\\pi", "π√3"], ["\\sqrt{3\\pi^2}", "\\pi\\sqrt{2}", "1\\pi\\sqrt{3}"]);
  exact("half of the square", { two: 2 }, "return PI.pow(given.two).div(given.two);",
    ["\\frac{\\pi^2}{2}", "\\frac{1}{2}\\pi^2", "\\pi^2/2", "0.5\\pi^2"], ["\\frac{2\\pi^2}{4}", "\\frac{\\pi \\cdot \\pi}{2}", "\\pi^2"]);
  exact("8/3 and 4 and 3", { a: "8/3", b: 4, c: 3 }, "return PI.mul(F(given.a)).sub(root(given.c).mul(given.b));",
    ["\\frac{8\\pi}{3} - 4\\sqrt{3}", "\\frac{8\\pi - 12\\sqrt{3}}{3}", "\\frac{8}{3}\\pi - 4\\sqrt{3}", "-4\\sqrt{3} + \\frac{8\\pi}{3}"],
    ["\\frac{8\\pi}{3} - \\sqrt{48}", "\\frac{16\\pi - 24\\sqrt{3}}{6}", "\\frac{8\\pi}{3} + 4\\sqrt{3}"]);
  exact("2 and 2", { a: 2, b: 2 }, "return root(given.a).mul(given.b).add(given.b);",
    ["2 + 2\\sqrt{2}", "2\\sqrt{2} + 2", "2(\\sqrt{2} + 1)"], ["2(\\sqrt{2} + 2)", "\\sqrt{8} + 2"]);
});
test("a root is stated with nothing left to take out, and a power with a fraction stands for one", () => {
  exact("cube roots of 16 and 54", { a: 16, b: 54 }, "return root(given.a, 3).add(root(given.b, 3));",
    ["5\\sqrt[3]{2}", "5∛2"], ["\\sqrt[3]{16} + \\sqrt[3]{54}", "\\sqrt[3]{250}", "5\\sqrt{2}", "2\\sqrt[3]{2} + 3\\sqrt[3]{2}"]);
  exact("5 to the 3/4", { base: 5, power: "3/4" }, "return F(given.base).pow(F(given.power));",
    ["\\sqrt[4]{125}", "5^{3/4}", "5^{\\frac{3}{4}}"], ["\\sqrt[4]{25}", "\\sqrt[8]{15625}", "5^{0.75}"]);
  exact("root 2 cubed", { n: 2, three: 3 }, "return root(given.n).pow(given.three);", ["2\\sqrt{2}", "2^{3/2}", "8^{1/2}"], ["\\sqrt{8}", "4^{1/2}"]);
  exact("3 and 2 and 2", { a: 3, b: 2 }, "return root(F(given.a).add(root(given.b).mul(given.b)));", ["1 + \\sqrt{2}", "\\sqrt{2} + 1"], ["\\sqrt{3 + 2\\sqrt{2}}", "1 + \\sqrt{3}"]);
  exact("2 and 3", { a: 2, b: 3 }, "return root(F(given.a).add(root(given.b))).div(given.a);",
    ["\\frac{\\sqrt{6} + \\sqrt{2}}{4}", "\\frac{\\sqrt{2} + \\sqrt{6}}{4}", "\\frac{\\sqrt{6}}{4} + \\frac{\\sqrt{2}}{4}"],
    ["\\frac{\\sqrt{2 + \\sqrt{3}}}{2}", "\\frac{2\\sqrt{6} + 2\\sqrt{2}}{8}", "\\frac{\\sqrt{6} - \\sqrt{2}}{4}"]);
  exact("4 and 2", { a: 4, b: 2 }, "return root(F(given.a).add(root(given.b).mul(given.b)));",
    ["\\sqrt{4 + 2\\sqrt{2}}", "\\sqrt{2\\sqrt{2} + 4}", "\\sqrt{2}\\sqrt{2 + \\sqrt{2}}"], ["\\sqrt{4 + \\sqrt{8}}", "\\sqrt{4 + 2\\sqrt{3}}", "2 + \\sqrt{2}"]);
});
test("π under a fraction is stated in lowest terms, with no root of a number below", () => {
  exact("circumference 10", { c: 10, two: 2 }, "return F(given.c).div(PI.mul(given.two));",
    ["\\frac{5}{\\pi}", "5/\\pi", "\\dfrac{5}{\\pi}", "5/π"], ["\\frac{10}{2\\pi}", "\\frac{5}{3.14}", "5\\pi", "\\frac{5\\pi}{\\pi^2}"]);
  exact("1 and 1", { one: 1 }, "return F(given.one).div(PI.add(given.one));", ["\\frac{1}{\\pi + 1}", "\\frac{1}{1 + \\pi}", "1/(π + 1)"], ["\\frac{1}{\\pi} + 1", "\\frac{2}{2\\pi + 2}"]);
  exact("2 more", { two: 2 }, "return PI.add(given.two).div(PI);", ["\\frac{\\pi + 2}{\\pi}", "1 + \\frac{2}{\\pi}"], ["\\frac{2\\pi + 4}{2\\pi}", "\\frac{\\pi^2 + 2\\pi}{\\pi^2}"]);
  exact("area 50", { area: 50 }, "return root(F(given.area).div(PI));",
    ["\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}", "5\\sqrt{\\frac{2}{\\pi}}", "\\frac{5\\sqrt{2\\pi}}{\\pi}"], ["\\sqrt{\\frac{50}{\\pi}}", "\\frac{\\sqrt{50}}{\\sqrt{\\pi}}"]);
  exact("1 over root 2 plus root 3", { a: 2, b: 3 }, "return F(1).div(root(given.a).add(root(given.b)));",
    ["\\sqrt{3} - \\sqrt{2}", "-\\sqrt{2} + \\sqrt{3}"], ["\\frac{1}{\\sqrt{2} + \\sqrt{3}}", "\\sqrt{2} - \\sqrt{3}"]);
});
test("a number with one root or π in it is stated in any order and with its fraction in front or over all", () => {
  exact("side 8, so 64 and 16", { side: 8, half: 4 }, "return PI.mul(given.half * given.half).add(given.side * given.side);",
    ["64 + 16\\pi", "16\\pi + 64", "16(\\pi + 4)"], ["16\\pi + 65", "8\\pi + 8\\pi + 64"]);
  exact("25/4", { r: "25/4" }, "return PI.mul(F(given.r));", ["\\frac{25\\pi}{4}", "\\frac{25}{4}\\pi", "6.25\\pi", "25π/4"], ["\\frac{50\\pi}{8}", "\\frac{25}{4}"]);
  exact("5, 1 and 2", { a: 5, b: 1, c: 2 }, "return root(given.a).sub(given.b).div(given.c);",
    ["\\frac{-1 + \\sqrt{5}}{2}", "\\frac{\\sqrt{5} - 1}{2}", "\\frac{\\sqrt{5}}{2} - \\frac{1}{2}"], ["\\frac{\\sqrt{20} - 2}{4}", "\\frac{1 - \\sqrt{5}}{2}"]);
  exact("root 12", { n: 12 }, "return root(given.n);", ["2\\sqrt{3}", "2√3"], ["\\sqrt{12}", "\\sqrt{4}\\sqrt{3}", "2\\sqrt{3} + 0", "2\\sqrt{3} \\cdot 1"]);
  exact("6 over root 3", { a: 6, b: 3 }, "return F(given.a).div(root(given.b));", ["2\\sqrt{3}"], ["\\frac{6}{\\sqrt{3}}"]);
  exact("root 2 over 2", { n: 2 }, "return root(given.n).div(given.n);", ["\\frac{\\sqrt{2}}{2}", "\\frac{1}{2}\\sqrt{2}", "√2/2"], ["\\frac{1}{\\sqrt{2}}", "\\sqrt{\\frac{1}{2}}", "0.707"]);
});
test("a mismatch names the written-out number the check gives", () => {
  const cube = { words: "cube roots of 16 and 54", given: { a: 16, b: 54 }, check: "return root(given.a, 3).add(root(given.b, 3));", show_as: "math" };
  assert.match(run({ ...cube, answer: "\\sqrt[3]{16} + \\sqrt[3]{54}" }), /The pack states \\sqrt\[3\]\{16\} \+ \\sqrt\[3\]\{54\} but check gives 5\\sqrt\[3\]\{2\}\./);
  assert.match(run({ ...cube, answer: "5\\sqrt[3]{2}", show_as: undefined }), /is math, with a letter, a root or π in it. Add show_as = "math"/);
  // "The cube root" states the 3, in either language the kit ships.
  assert.equal(run({ ...cube, answer: "5\\sqrt[3]{2}" }), "ok");
  assert.equal(K.checkProblem({ id: "p", level: "practice", show_as: "math", text: { es: "La raíz cúbica de 54." }, given: { n: 54 }, answer: "3\\sqrt[3]{2}", check: "return root(given.n, 3);" }).doubts.length, 0);
  assert.equal(run({ words: "The root of 54 that gives it back", given: { n: 54 }, check: "return root(given.n, 3);", answer: "3\\sqrt[3]{2}", show_as: "math" }), "look");
});
test("roots and π go where a number goes: in a sum, in a point, in a list", () => {
  assert.equal(worked("return sum([root(2).mul(2), root(2).mul(3), root(3)]);"), "5\\sqrt{2} + \\sqrt{3}");
  assert.equal(worked("return sum([PI, PI.pow(2)]);"), "\\pi + \\pi^2");
  assert.equal(worked("return sum([1, 2, 3]);"), "6");
  states({ words: "legs 1 and 1, and 1 and 2", given: { a: 1, b: 2 }, check: "return Point(root(given.b).add(root(given.a + given.b)), PI.pow(given.b));", show_as: "math" },
    ["(\\sqrt{2} + \\sqrt{3}, \\pi^2)", "\\left(\\sqrt{3} + \\sqrt{2}, \\pi^2\\right)"], ["(\\sqrt{5}, \\pi^2)"]);
  states({ words: "2 and 3", given: { a: 2, b: 3 }, check: "return [root(given.a, 3), root(given.a).add(root(given.b))];", show_as: "math" },
    ["\\sqrt[3]{2}, \\sqrt{2} + \\sqrt{3}", "\\sqrt[3]{2}, \\sqrt{3} + \\sqrt{2}"], ["\\sqrt[3]{2}, \\sqrt{5}", "\\sqrt{3} + \\sqrt{2}, \\sqrt[3]{2}"]);
});
test("math typed with plain marks is read the usual way around a power, a root and a slash", () => {
  exact("2", { n: 2 }, "return PI.pow(given.n).div(given.n);", ["π^2/2", "\\pi^{2}/2"], ["π^(2/2)"]);
  assert.equal(K.tex("∛20 + ∜5", "math"), "\\sqrt[3]{20} + \\sqrt[4]{5}");
  // It is typeset the way it is read: the slash divides the whole power, and the whole root.
  assert.equal(K.mathText("π^2/2"), "\\pi ^2/2");
  assert.equal(K.mathText("x^2/3 + 1/2"), "x^2/3 + \\frac{1}{2}");
  assert.equal(K.mathText("√3/2"), "\\sqrt{3}/2");
  // Among words, a root over a number is stacked whole, where the 3/2 after the root sign used to be.
  assert.deepEqual(K.segments("sin 60° = √3/2 and tan 60° = √3."), [{ text: "sin 60° = " }, { tex: "\\frac{\\sqrt{3}}{2}" }, { text: " and tan 60° = √3." }]);
  assert.deepEqual(K.segments("It is 5√3/2 or ∛5/2."), [{ text: "It is " }, { tex: "\\frac{5\\sqrt{3}}{2}" }, { text: " or " }, { tex: "\\frac{\\sqrt[3]{5}}{2}" }, { text: "." }]);
  assert.deepEqual(K.segments("Add 1/2 and 1 3/4 on 3/14/2016."), [{ text: "Add " }, { tex: "\\frac{1}{2}" }, { text: " and " }, { tex: "1\\frac{3}{4}" }, { text: " on 3/14/2016." }]);
  assert.equal(K.plainMath("\\frac{1}{\\pi + 1}"), "1/(π + 1)");
  assert.equal(K.plainMath("\\frac{5}{2\\pi}"), "5/(2π)");
  assert.equal(K.plainMath("\\frac{9\\pi}{2}"), "9π/2");
  assert.equal(K.plainMath("5\\sqrt[3]{2} + \\sqrt{4 + 2\\sqrt{2}}"), "5∛2 + √(4 + 2√2)");
});

/* ---------- complex numbers ---------- */

test("complex numbers add, multiply, divide and take powers exactly", () => {
  assert.equal(worked("return Complex(3, 2).add(Complex(1, -5));"), "4 - 3i");
  assert.equal(worked("return Complex(3, 2).mul(Complex(1, -1));"), "5 - i");
  assert.equal(worked("return Complex(3, 2).div(Complex(1, -1));"), "\\frac{1}{2} + \\frac{5}{2}i");
  assert.equal(worked("return I.mul(2).add(3).div(F(1).sub(I));"), "\\frac{1}{2} + \\frac{5}{2}i");
  assert.equal(worked("return F(1).div(I);"), "-i");
  assert.equal(worked("return I.pow(23);"), "-i");
  assert.equal(worked("return I.pow(-3);"), "i");
  assert.equal(worked("return Complex(2, -3).pow(3);"), "-46 - 9i");
  assert.equal(worked("return Complex(2, 3).conj();"), "2 - 3i");
  assert.equal(worked("return sum([I, 1, F(1, 2)]);"), "\\frac{3}{2} + i");
  // The parts can have roots and π in them.
  assert.equal(worked("return Complex(F(1, 2), 2).mul(root(3));"), "\\frac{\\sqrt{3}}{2} + 2i\\sqrt{3}");
  assert.equal(worked("return Complex(PI, 2).mul(I);"), "-2 + \\pi i");
  assert.equal(worked("return Complex(1, root(2).add(1));"), "1 + (1 + \\sqrt{2})i");
  // i stands before the roots, whatever is under them, and apart from π.
  assert.equal(worked("return Complex(0, PI.mul(root(3)));"), "\\pi i\\sqrt{3}");
  assert.equal(worked("return Complex(1, root(F(2).add(root(2))));"), "1 + i\\sqrt{2 + \\sqrt{2}}");
  assert.equal(worked("return Complex(1, root(F(2).add(root(2))).div(2));"), "1 + \\frac{\\sqrt{2 + \\sqrt{2}}}{2}i");
  assert.equal(worked("return Complex(0, root(2).mul(root(5, 3)));"), "i\\sqrt{2}\\sqrt[3]{5}");
  for (const code of ["Complex(0, PI.mul(root(3)))", "Complex(1, root(F(2).add(root(2))))", "Complex(1, root(F(2).add(root(2))).div(2))", "Complex(0, root(2).mul(root(5, 3)))", "Complex(1, PI.pow(2))"]) {
    const made = value("return " + code + ";").value;
    assert.equal(K.same(K.tex(made), made, "math"), true, code);
  }
});
test("a result with no imaginary part left is a real number again", () => {
  assert.equal(worked("return I.mul(I);"), "-1");
  assert.equal(worked("return Complex(1, 1).pow(8);"), "16");
  assert.equal(worked("return Complex(3, 4).mul(Complex(3, 4).conj());"), "25");
  assert.equal(worked("return Complex(2, 0).add(F(1, 2));"), "5/2");
  assert.equal(worked("return P(1, 0, 4).at(Complex(0, 2));"), "0");
  assert.equal(worked("return P(1, -2, 5).at(Complex(1, -2));"), "0");
  // The trap of this topic: the root of −9 times the root of −4 is not the root of 36.
  assert.equal(worked("return Complex.root(-9).mul(Complex.root(-4));"), "-6");
});
test("its parts, its size, its angle and its square root", () => {
  assert.equal(worked("return Complex(3, -4).abs();"), "5");
  assert.equal(worked("return Complex(1, 1).abs();"), "\\sqrt{2}");
  assert.equal(worked("return Complex(3, -4).re().add(Complex(3, -4).im());"), "-1");
  assert.equal(worked("var z = Complex(2, -3), w = Complex(-1, 5); return z.sub(w).abs();"), "\\sqrt{73}");
  assert.equal(worked("var z = Complex(2, -3), w = Complex(-1, 5); return z.add(w).div(2);"), "\\frac{1}{2} + i");
  assert.equal(worked("return Complex(-1, 1).arg();"), "\\frac{3\\pi}{4}");
  assert.equal(worked("return Complex(1, root(3).neg()).arg();"), "-\\frac{\\pi}{3}");
  assert.equal(worked("return F(-5).arg();"), "\\pi");
  assert.equal(worked("return Complex.polar(2, PI.div(3));"), "1 + i\\sqrt{3}");
  assert.equal(worked("return Complex.polar(2, PI.div(3)).mul(Complex.polar(3, PI.div(6)));"), "6i");
  assert.equal(worked("return Complex.polar(1, PI.mul(2).div(3)).pow(3);"), "1");
  assert.equal(worked("return Complex.root(-12);"), "2i\\sqrt{3}");
  assert.equal(worked("return Complex.root(16);"), "4");
  assert.equal(worked("return Complex.root(Complex(3, 4));"), "2 + i");
  assert.equal(worked("return Complex.root(Complex(3, -4));"), "2 - i");
  assert.equal(worked("return Complex.root(I);"), "\\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i");
  assert.equal(worked("var z = Complex.root(Complex(5, 12)); return z.mul(z);"), "5 + 12i");
});
test("every root of a polynomial, the complex ones with the real ones", () => {
  assert.equal(worked("return P(1, -2, 5).complexRoots();"), "1 - 2i, 1 + 2i");
  assert.equal(worked("return P(1, 0, 12).complexRoots();"), "-2i\\sqrt{3}, 2i\\sqrt{3}");
  assert.equal(worked("return P(1, 1, 1).complexRoots();"), "-\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i");
  assert.equal(worked("return P(1, 0, 0, -1).complexRoots();"), "1, -\\frac{1}{2} - \\frac{\\sqrt{3}}{2}i, -\\frac{1}{2} + \\frac{\\sqrt{3}}{2}i");
  assert.equal(worked("return P(1, 0, 0, 0, -16).complexRoots();"), "-2, 2, -2i, 2i");
  assert.equal(worked("return P(1, -5, 6).complexRoots();"), "2, 3");
  // roots() is the real ones, as before, and with none it says so.
  assert.equal(worked("return P(1, 0, 0, -1).roots();"), "1");
  assert.match(value("return P(1, -2, 5).roots();").error, /empty list/);
  // Each one found is a root: put back, it gives nothing.
  assert.equal(worked("var p = P(2, -2, 5); return p.complexRoots().every(function (z) { return p.at(z).eq(0); }) ? 1 : 0;"), "1");
});
test("a stated complex number matches written out, in any of the usual ways", () => {
  exact("Divide 3 + 2i by 1 - i.", { a: 3, b: 2, c: 1, d: -1 }, "return Complex(given.a, given.b).div(Complex(given.c, given.d));",
    ["\\frac{1}{2} + \\frac{5}{2}i", "\\frac{1 + 5i}{2}", "0.5 + 2.5i", "1/2 + 5/2 i", "\\frac{5}{2}i + \\frac{1}{2}", "\\frac{1}{2} + \\frac{5i}{2}"],
    ["\\frac{3 + 2i}{1 - i}", "\\frac{2 + 10i}{4}", "\\frac{1}{2} - \\frac{5}{2}i", "\\frac{5}{2} + \\frac{1}{2}i", "\\frac{1}{2}", "\\frac{1}{2} + \\frac{5}{2}i + 0"]);
  exact("Multiply 3 + 2i by 1 - i.", { a: 3, b: 2, c: 1, d: -1 }, "return Complex(given.a, given.b).mul(Complex(given.c, given.d));",
    ["5 - i", "-i + 5"], ["5 - 1i", "5 + i", "5 - i^3", "5", "3 + 2 - i", "5 - \\frac{1}{i}", "5 - \\sqrt{-1}"]);
  exact("i to the power 23", { power: 23 }, "return I.pow(given.power);", ["-i", "- i"], ["i", "-1i", "i^{23}", "i^3", "-1"]);
  exact("The square root of -12", { n: -12 }, "return Complex.root(given.n);",
    ["2i\\sqrt{3}", "2\\sqrt{3}i", "2√3 i", "2i√3"], ["i\\sqrt{12}", "\\sqrt{-12}", "2\\sqrt{3}", "-2i\\sqrt{3}", "2i + \\sqrt{3}"]);
  exact("z = π + 2i, times i", { a: 2 }, "return Complex(PI, given.a).mul(I);", ["-2 + \\pi i", "-2 + i\\pi", "\\pi i - 2"], ["-2 + \\pi", "2 + \\pi i"]);
  // One that came out real is stated as the real number it is.
  exact("(1 + i) to the power 8", { a: 1, n: 8 }, "return Complex(given.a, given.a).pow(given.n);", [["16", undefined], "16"], ["16i", "16 + 0i"]);
});
test("two answers stated as one with ± are the two", () => {
  exact("Solve x^2 - 2x + 5 = 0.", undefined, "return P(1, -2, 5).complexRoots();",
    ["1 \\pm 2i", "1 ± 2i", "1 + 2i, 1 - 2i", "1 - 2i, 1 + 2i"], ["1 + 2i", "1 \\pm 3i", "\\frac{2 \\pm 4i}{2}", "-1 \\pm 2i", "1 \\pm 2", "1 \\pm 2i, 1 + 2i"]);
  exact("Solve x^2 + x + 1 = 0.", undefined, "return P(1, 1, 1).complexRoots();",
    ["\\frac{-1 \\pm i\\sqrt{3}}{2}", "-\\frac{1}{2} \\pm \\frac{\\sqrt{3}}{2}i", "\\frac{-1 \\pm \\sqrt{3}i}{2}", "\\frac{-1 + i\\sqrt{3}}{2}, \\frac{-1 - i\\sqrt{3}}{2}", "(-1 ± i√3)/2"],
    ["\\frac{-1 \\pm \\sqrt{-3}}{2}", "\\frac{-1 \\pm \\sqrt{3}}{2}", "\\frac{1 \\pm i\\sqrt{3}}{2}"]);
  exact("Solve x^3 = 1.", undefined, "return P(1, 0, 0, -1).complexRoots();", ["1, \\frac{-1 \\pm i\\sqrt{3}}{2}"], ["\\frac{-1 \\pm i\\sqrt{3}}{2}", "\\pm 1, \\frac{-1 \\pm i\\sqrt{3}}{2}"]);
  // Real answers too, and in a set.
  states({ words: "Solve x^2 = 49.", given: { n: 49 }, check: "return P(1, 0, -given.n).roots();" }, ["±7", ["\\pm 7", "math"], "7, -7", "-7, 7"], ["7", "±49", "7, 7"]);
  exact("Solve x^2 + x - 1 = 0.", undefined, "return P(1, 1, -1).roots();", ["\\frac{-1 \\pm \\sqrt{5}}{2}", "-\\frac{1}{2} \\pm \\frac{\\sqrt{5}}{2}"], ["\\frac{1 \\pm \\sqrt{5}}{2}"]);
  exact("Solve x^2 - 2x + 5 = 0.", undefined, "return SetOf(P(1, -2, 5).complexRoots());", ["\\{1 \\pm 2i\\}", "\\{1 - 2i, 1 + 2i\\}"], ["\\{1 + 2i\\}"]);
  // Answers in a set order are not two at once.
  states({ words: "-3 then 3", given: { a: -3, b: 3 }, check: "return Ordered([given.a, given.b]);" }, ["-3, 3"], ["±3", "3, -3"]);
  // Where the answers are already as many as the check gives, a ± in one is left as written.
  states({ words: "3 and 0.5, then 8 and 0.25", given: { a: 3, b: 0.5, c: 8, d: 0.25 }, check: 'return [given.a + " ± " + given.b, given.c + " ± " + given.d];' }, ["3 ± 0.5, 8 ± 0.25"], ["3 ± 0.5"]);
});
test("a complex number is not in an order and is not a decimal, and each refusal says what to do", () => {
  assert.match(value("return root(-4);").error, /The square root of -4 is not a real number\. Complex\.root\(-4\) is the complex one\./);
  assert.match(value("return Complex(1, 2).lt(3);").error, /Complex numbers are not in an order/);
  assert.match(value("return F(3).gt(I);").error, /Complex numbers are not in an order/);
  assert.equal(worked("return F(3).eq(I) ? 1 : 0;"), "0");
  assert.equal(worked("return Complex(1, 2).eq(Complex(1, 2)) ? 1 : 0;"), "1");
  assert.match(value("return rounded(Complex(1, 2), 0.1);").error, /1 \+ 2i is a complex number, and a real one goes here\. Take a part of it: z\.re\(\), z\.im\(\) or z\.abs\(\)/);
  assert.equal(worked("return rounded(Complex(1, 2).abs(), 0.01);"), "56/25");
  assert.match(value("return Complex(1, I);").error, /Complex takes a real number, and i is complex/);
  assert.match(value("return I.pow(F(1, 2));").error, /A complex number takes a whole power from -10,000 to 10,000/);
  assert.equal(worked("return I.pow(2026);"), "-1");
  assert.equal(worked("return Complex(1, 1).div(root(2)).pow(1001);"), "\\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i");
  assert.equal(worked("return Complex(3, 2).pow(200).div(Complex(3, 2).pow(198));"), "5 + 12i");
  assert.match(value('return Complex(1, 2).add(P("x"));').error, /are not worked together here/);
  assert.match(value("return I.toNumber();").error, /A complex number is not a decimal/);
  assert.match(value("return Complex(0, 0).arg();").error, /Zero has no angle/);
  assert.match(value("return Complex(3, 4).arg();").error, /acos\(3\/5\) is not an angle kept exact here/);
  assert.match(run({ words: "Solve x^2 - 2x + 5 = 0.", check: "return P(1, -2, 5).complexRoots();", answer: "1 \\pm 2i" }), /Add show_as = "math"/);
  assert.match(run({ words: "i to the power 23", given: { n: 23 }, check: "return I.pow(given.n);", answer: "i", show_as: "math" }), /The pack states i but check gives -i\./);
});

/* ---------- angles: exact values, the angle back, and every angle that has one ---------- */

test("sines, cosines and tangents of the usual angles are exact", () => {
  assert.equal(worked("return sin(PI.div(6));"), "1/2");
  assert.equal(worked("return cos(PI.div(6));"), "\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("return tan(PI.div(6));"), "\\frac{\\sqrt{3}}{3}");
  assert.equal(worked("return sin(PI.div(4));"), "\\frac{\\sqrt{2}}{2}");
  assert.equal(worked("return tan(PI.div(3));"), "\\sqrt{3}");
  assert.equal(worked("return cos(PI);"), "-1");
  assert.equal(worked("return sin(0);"), "0");
  // Every quarter of the circle, an angle past a full turn, and one below zero.
  assert.equal(worked("return cos(PI.mul(2).div(3));"), "-1/2");
  assert.equal(worked("return sin(PI.mul(7).div(6));"), "-1/2");
  assert.equal(worked("return tan(PI.mul(5).div(4));"), "1");
  assert.equal(worked("return cos(PI.mul(11).div(6));"), "\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("return sin(PI.mul(13).div(6));"), "1/2");
  assert.equal(worked("return sin(PI.div(-3));"), "-\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("return tan(PI.mul(2).div(3));"), "-\\sqrt{3}");
  // In degrees, which is the same angle.
  assert.equal(worked("return degrees(30);"), "\\frac{\\pi}{6}");
  assert.equal(worked("return cos(degrees(150));"), "-\\frac{\\sqrt{3}}{2}");
  assert.equal(worked("return inDegrees(PI.mul(5).div(6));"), "150");
  assert.equal(worked("return inDegrees(1);"), "\\frac{180}{\\pi}");
  assert.equal(worked("return sec(PI.div(3));"), "2");
  assert.equal(worked("return csc(PI.div(4));"), "\\sqrt{2}");
  assert.equal(worked("return cot(PI.div(6));"), "\\sqrt{3}");
});
test("angles from the sum, difference and half-angle formulas are exact too", () => {
  assert.equal(worked("return sin(degrees(15));"), "\\frac{\\sqrt{6} - \\sqrt{2}}{4}");
  assert.equal(worked("return cos(degrees(15));"), "\\frac{\\sqrt{2} + \\sqrt{6}}{4}");
  assert.equal(worked("return tan(degrees(15));"), "2 - \\sqrt{3}");
  assert.equal(worked("return cos(degrees(105));"), "\\frac{\\sqrt{2} - \\sqrt{6}}{4}");
  assert.equal(worked("return tan(PI.mul(5).div(12));"), "2 + \\sqrt{3}");
  assert.equal(worked("return cos(PI.div(8));"), "\\frac{\\sqrt{2 + \\sqrt{2}}}{2}");
  assert.equal(worked("return sin(degrees(22.5));"), "\\frac{\\sqrt{2 - \\sqrt{2}}}{2}");
  assert.equal(worked("return tan(PI.div(8));"), "-1 + \\sqrt{2}");
  assert.equal(worked("return sin(degrees(18));"), "\\frac{-1 + \\sqrt{5}}{4}");
  assert.equal(worked("return cos(PI.div(5));"), "\\frac{1 + \\sqrt{5}}{4}");
  assert.equal(worked("return cos(degrees(18));"), "\\frac{\\sqrt{10 + 2\\sqrt{5}}}{4}");
  assert.equal(worked("return tan(degrees(36));"), "\\sqrt{5 - 2\\sqrt{5}}");
  assert.equal(worked("return cos(degrees(7.5));"), "\\frac{\\sqrt{8 + 2\\sqrt{2} + 2\\sqrt{6}}}{4}");
  assert.equal(worked("return cos(degrees(11.25));"), "\\frac{\\sqrt{2 + \\sqrt{2 + \\sqrt{2}}}}{2}");
  assert.equal(worked("return sin(degrees(6));"), "\\frac{\\sqrt{30 - 6\\sqrt{5}} - 1 - \\sqrt{5}}{8}");
  // They are the numbers the formulas give: the engine proves each equal, not near.
  assert.equal(worked("var a = degrees(45), b = degrees(30); return sin(degrees(75)).eq(sin(a).mul(cos(b)).add(cos(a).mul(sin(b)))) ? 1 : 0;"), "1");
  assert.equal(worked("return cos(PI.div(8)).eq(root(F(1).add(cos(PI.div(4))).div(2))) ? 1 : 0;"), "1");
  assert.equal(worked("var a = degrees(18); return sin(a.mul(2)).eq(sin(a).mul(cos(a)).mul(2)) ? 1 : 0;"), "1");
  assert.equal(worked("var a = degrees(3); return sin(a).pow(2).add(cos(a).pow(2));"), "1");
});
test("every multiple of 3 degrees, and its halves, has the value the computer's decimals give", () => {
  const at = (name, deg) => value("return " + name + "(degrees(F(" + Math.round(deg * 4) + ", 4)));");
  const decimal = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x) };
  let seen = 0;
  for (let deg = -90; deg <= 450; deg += 0.75) {
    for (const name of Object.keys(decimal)) {
      // One over a sine with roots three deep is slow work: those three are tried at the multiples of 3 degrees.
      if (deg % 3 !== 0 && ["sec", "csc", "cot"].includes(name)) { continue; }
      const got = at(name, deg), want = decimal[name](deg * Math.PI / 180);
      if (got.error) { assert.match(got.error, /has no value at/, name + " " + deg); assert.ok(Math.abs(want) > 1e9, name + " " + deg); continue; }
      const mine = typeof got.value === "number" ? got.value : got.value.toNumber();
      assert.ok(Math.abs(mine - want) <= 1e-9 * Math.max(1, Math.abs(want)), name + " of " + deg + "° is " + mine + ", not " + want);
      seen += 1;
    }
  }
  assert.ok(seen > 2600, String(seen));
});
test("an angle with no exact value kept, or none at all, is refused with what to do", () => {
  assert.match(value("return sin(PI.div(7));").error, /sin of 180\/7° is not kept exact here\. Exact values are for the multiples of 3° \(π\/60\) and for those halved once or twice\. For a decimal, use Math and rounded\(\)/);
  assert.match(value("return cos(degrees(20));").error, /cos of 20° is not kept exact here/);
  assert.match(value("return tan(PI.div(2));").error, /tan has no value at 90°/);
  assert.match(value("return cot(0);").error, /cot has no value at 0°/);
  assert.match(value("return sec(degrees(270));").error, /sec has no value at 270°/);
  // 30 with no degrees() is 30 radians, which is no fraction of π.
  assert.match(value("return sin(30);").error, /sin takes an angle in radians that is a fraction of π: sin\(PI\.div\(6\)\), or sin\(degrees\(30\)\)/);
  assert.match(value("return cos(1.2);").error, /cos takes an angle in radians that is a fraction of π/);
  assert.equal(worked("return rounded(Math.sin(1), 0.001);"), "841/1000");
});
test("the angle back from a sine, a cosine or a tangent is proved, or refused", () => {
  assert.equal(worked("return asin(F(1, 2));"), "\\frac{\\pi}{6}");
  assert.equal(worked("return asin(root(3).div(-2));"), "-\\frac{\\pi}{3}");
  assert.equal(worked("return acos(root(2).div(-2));"), "\\frac{3\\pi}{4}");
  assert.equal(worked("return acos(0);"), "\\frac{\\pi}{2}");
  assert.equal(worked("return atan(root(3).neg());"), "-\\frac{\\pi}{3}");
  assert.equal(worked("return atan(1);"), "\\frac{\\pi}{4}");
  assert.equal(worked("return asin(root(6).sub(root(2)).div(4));"), "\\frac{\\pi}{12}");
  assert.equal(worked("return acos(root(F(2).add(root(2))).div(2));"), "\\frac{\\pi}{8}");
  assert.equal(worked("return atan(F(2).sub(root(3)));"), "\\frac{\\pi}{12}");
  assert.equal(worked("return inDegrees(acos(F(-1, 2)));"), "120");
  assert.equal(worked("return inDegrees(asin(root(5).sub(1).div(4)));"), "18");
  assert.match(value("return asin(F(1, 5));").error, /asin\(1\/5\) is not an angle kept exact here: a multiple of 3° \(π\/60\), or one of those halved once or twice\. For a decimal, in radians: rounded\(Math\.asin\(x\), 0\.001\)/);
  assert.match(value("return asin(2);").error, /asin takes a number from -1 to 1, and 2 is not one/);
  assert.match(value("return atan(2);").error, /atan\(2\) is not an angle kept exact here/);
  // A number a hair from a real sine is not that angle: 0.5000001 is not the sine of 30°.
  assert.match(value("return asin(F(5000001, 10000000));").error, /is not an angle kept exact here/);
});
test("each inverse gives back every angle of its own stretch", () => {
  for (let step = -120; step <= 240; step++) {
    const angle = "degrees(F(" + step * 3 + ", 4))", deg = step * 0.75;
    if (deg >= -90 && deg <= 90) { assert.equal(worked("var a = " + angle + "; return asin(sin(a)).eq(a) ? 1 : 0;"), "1", "asin " + deg); }
    if (deg >= 0 && deg <= 180) { assert.equal(worked("var a = " + angle + "; return acos(cos(a)).eq(a) ? 1 : 0;"), "1", "acos " + deg); }
    if (deg > -90 && deg < 90) { assert.equal(worked("var a = " + angle + "; return atan(tan(a)).eq(a) ? 1 : 0;"), "1", "atan " + deg); }
  }
});
test("the solutions of a trigonometric equation in a stretch", () => {
  const turn = "Solve for 0 ≤ x < 2π.";
  exact("2 sin x - 1 = 0. " + turn, undefined, "return asin.all(F(1, 2)).within(0, PI.mul(2));",
    ["\\frac{\\pi}{6}, \\frac{5\\pi}{6}", "π/6, 5π/6", "\\frac{5\\pi}{6}, \\frac{\\pi}{6}"], ["\\frac{\\pi}{6}", "\\frac{\\pi}{6}, \\frac{7\\pi}{6}", "30, 150"]);
  exact("2 cos x + √3 = 0. " + turn, { n: 3 }, "return acos.all(root(given.n).div(-2)).within(0, PI.mul(2));", ["\\frac{5\\pi}{6}, \\frac{7\\pi}{6}"], ["\\frac{\\pi}{6}, \\frac{11\\pi}{6}"]);
  exact("tan x = 1. " + turn, undefined, "return atan.all(1).within(0, PI.mul(2));", ["\\frac{\\pi}{4}, \\frac{5\\pi}{4}"], ["\\frac{\\pi}{4}"]);
  // sin 2x = 1/2 has four, and a quadratic in sin x has the angles of each of its roots.
  exact("sin 2x = 1/2. " + turn, undefined, "return asin.all(F(1, 2)).div(2).within(0, PI.mul(2));",
    ["\\frac{\\pi}{12}, \\frac{5\\pi}{12}, \\frac{13\\pi}{12}, \\frac{17\\pi}{12}"], ["\\frac{\\pi}{12}, \\frac{5\\pi}{12}"]);
  exact("2 sin^2 x - sin x - 1 = 0. " + turn, undefined, "return asin.all(P(2, -1, -1).roots()).within(0, PI.mul(2));",
    ["\\frac{\\pi}{2}, \\frac{7\\pi}{6}, \\frac{11\\pi}{6}"], ["\\frac{\\pi}{2}, \\frac{\\pi}{6}, \\frac{5\\pi}{6}"]);
  exact("cos(x - π/4) = 1/2 for 0 ≤ x < 2π", { n: 4 }, "return acos.all(F(1, 2)).add(PI.div(given.n)).within(0, PI.mul(2));", ["\\frac{7\\pi}{12}, \\frac{23\\pi}{12}"], ["\\frac{\\pi}{12}, \\frac{7\\pi}{12}"]);
  // The stretch takes in its low end and not its high one, unless it is told otherwise.
  assert.equal(worked("return asin.all(0).within(0, PI.mul(2));"), "0, \\pi");
  assert.equal(worked('return asin.all(0).within(0, PI.mul(2), "[]");'), "0, \\pi, 2\\pi");
  assert.equal(worked('return asin.all(0).within(0, PI.mul(2), "()");'), "\\pi");
  assert.equal(worked("return acos.all(F(1, 2)).within(PI.neg(), PI);"), "-\\frac{\\pi}{3}, \\frac{\\pi}{3}");
  assert.equal(worked("return asin.all(F(1, 2)).inDegrees().within(0, 360);"), "30, 150");
  assert.equal(worked("return acos.all(F(-1, 2)).inDegrees().within(-180, 180);"), "-120, 120");
  // Each one found is a solution: put back, it gives the number asked for.
  assert.equal(worked("return asin.all(F(1, 2)).div(2).within(0, PI.mul(2)).every(function (x) { return sin(x.mul(2)).eq(F(1, 2)); }) ? 1 : 0;"), "1");
  assert.match(value("return asin.all(2).within(0, PI.mul(2));").error, /empty list/);
  assert.match(value("return asin.all(F(1, 2)).within(0);").error, /within takes the two ends of a stretch/);
  assert.match(value("return asin.all(F(1, 2)).within(0, 100000);").error, /more than 1,000 of these/);
});
test("every solution, with a whole number k, matches as the set of numbers it is", () => {
  exact("Find every solution of 2 sin x - 1 = 0.", undefined, "return asin.all(F(1, 2));",
    ["\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "x = \\frac{5\\pi}{6} + 2\\pi n, x = \\frac{\\pi}{6} + 2n\\pi", "\\frac{\\pi}{6} + 2k\\pi, \\frac{5\\pi}{6} + 2k\\pi, k \\in \\mathbb{Z}",
      "π/6 + 2πk, 5π/6 + 2πk", "2\\pi k + \\frac{\\pi}{6}, 2\\pi k + \\frac{5\\pi}{6}", "\\frac{13\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi + 12\\pi k}{6}, \\frac{5\\pi + 12\\pi k}{6}",
      "\\frac{\\pi}{6} - 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 4\\pi k, \\frac{13\\pi}{6} + 4\\pi k, \\frac{5\\pi}{6} + 2\\pi k",
      "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k \\text{ for any integer } k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k, \\text{where k is a whole number}"],
    ["\\frac{\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + \\pi k, \\frac{5\\pi}{6} + \\pi k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{7\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6}, \\frac{5\\pi}{6}",
      "\\frac{2\\pi}{12} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 2\\pi k^2, \\frac{5\\pi}{6} + 2\\pi k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi n + k", "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k"]);
  // Two families that are one are stated either way, and ± is two.
  exact("Find every solution of cos x = 0.", undefined, "return acos.all(0);",
    ["\\frac{\\pi}{2} + \\pi k", "\\frac{\\pi}{2} + 2\\pi k, \\frac{3\\pi}{2} + 2\\pi k", "\\pm \\frac{\\pi}{2} + 2\\pi k", "\\frac{\\pi}{2} + k\\pi", "\\frac{(2k + 1)\\pi}{2}"], ["\\frac{\\pi}{2} + 2\\pi k", "\\pi k"]);
  exact("Find every solution of 2 cos x = 1.", undefined, "return acos.all(F(1, 2));",
    ["\\pm \\frac{\\pi}{3} + 2\\pi k", "\\frac{\\pi}{3} + 2\\pi k, \\frac{5\\pi}{3} + 2\\pi k", "\\frac{\\pi}{3} + 2\\pi k, -\\frac{\\pi}{3} + 2\\pi k"], ["\\frac{\\pi}{3} + 2\\pi k", "\\pm \\frac{\\pi}{3} + \\pi k"]);
  exact("Find every solution of tan x = 1.", undefined, "return atan.all(1);", ["\\frac{\\pi}{4} + \\pi k", "\\frac{\\pi}{4} + 2\\pi k, \\frac{5\\pi}{4} + 2\\pi k"], ["\\frac{\\pi}{4} + 2\\pi k"]);
  exact("Find every solution of sin x = 0.", undefined, "return asin.all(0);", ["\\pi k", "k\\pi", "x = n\\pi"], ["2\\pi k", "0 + \\pi k", "\\frac{\\pi k}{2}"]);
  exact("Find every solution of sin 2x = 1/2.", undefined, "return asin.all(F(1, 2)).div(2);", ["\\frac{\\pi}{12} + \\pi k, \\frac{5\\pi}{12} + \\pi k"], ["\\frac{\\pi}{12} + 2\\pi k, \\frac{5\\pi}{12} + 2\\pi k"]);
  exact("Find every solution of 2 sin^2 x - 5 sin x + 2 = 0.", { a: 5 }, "return asin.all(P(2, -given.a, 2).roots());", ["\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k"], ["\\frac{\\pi}{6} + 2\\pi k"]);
  // It is written with the fewest starts and the shortest step that say it, with the letter asked for.
  assert.equal(worked("return asin.all(F(1, 2));"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
  assert.equal(worked("return acos.all(0);"), "\\frac{\\pi}{2} + \\pi k");
  assert.equal(worked("return asin.all([F(1, 2), F(-1, 2)]);"), "\\frac{\\pi}{6} + \\pi k, \\frac{5\\pi}{6} + \\pi k");
  assert.equal(worked("return acos.all(0).div(2);"), "\\frac{\\pi}{4} + \\frac{\\pi}{2}k");
  assert.equal(worked('return asin.all(F(1, 2)).letter("n");'), "\\frac{\\pi}{6} + 2\\pi n, \\frac{5\\pi}{6} + 2\\pi n");
  assert.equal(worked("return atan.all(1).and(atan.all(-1));"), "\\frac{\\pi}{4} + \\frac{\\pi}{2}k");
  assert.equal(worked("return asin.all(F(1, 2)).mul(-1).add(PI);"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
});
test("every solution in degrees says so, and a start and a step can be given outright", () => {
  exact("Find every solution of 2 sin x - 1 = 0, in degrees.", undefined, "return asin.all(F(1, 2)).inDegrees();",
    ["30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k", "30° + 360°k, 150° + 360°k", "360^\\circ k + 30^\\circ, 150^\\circ + 360^\\circ k", "x = 30° + 360°n, x = 150° + 360°n"],
    ["30 + 360k, 150 + 360k", "30° + 180°k, 150° + 180°k", "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k"]);
  exact("Starts at 30°, every 360°; and at 150°", { a: 30, b: 150, turn: 360 }, 'return Every(given.a, given.turn, "°").and(Every(given.b, given.turn, "°"));', ["30° + 360°k, 150° + 360°k"], ["30° + 360°k"]);
  exact("x is about 0.34, and every 2π from it", { a: "0.34" }, "return Every(F(given.a), PI.mul(2));", ["0.34 + 2\\pi k", "\\frac{17}{50} + 2\\pi k"], ["0.35 + 2\\pi k", "0.34 + \\pi k"]);
  assert.equal(worked("return asin.all(F(1, 2)).inDegrees();"), "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k");
  assert.equal(worked("return inDegrees(atan.all(1));"), "45^\\circ + 180^\\circ k");
  assert.equal(worked("return Every(1, 1);"), "k");
  assert.equal(worked("return Every(F(1, 2), 2).and(Every(F(3, 2), 2));"), "\\frac{1}{2} + k");
  // With no angle in it, it is stated in words.
  states({ words: "Find every solution of sin x = 2.", given: { n: 2 }, check: "return asin.all(given.n);", show_as: "math" }, ["no solution", "\\text{no solution}", "sin solución"], ["\\frac{\\pi}{2} + 2\\pi k"]);
  assert.match(value("return Every(1, 0);").error, /Every takes a step that is not zero/);
  assert.match(value("return Every(1);").error, /Every takes where to start and the step/);
  assert.match(value("return Every(0, 1).and(Every(0, PI));").error, /These steps do not fit together/);
  assert.match(value('return Every(0, 1).and(Every(0, 1, "°"));').error, /both in degrees or both in radians/);
  assert.match(value('return asin.all(F(1, 2)).letter("i");').error, /letter takes one small letter/);
  assert.match(value("return Every(0, 1).and(Every(F(1, 1000), 1000));").error, /more than 360 starts/);
});
test("a vector from its length and its angle has exact components", () => {
  states({ words: "Length 8, 60° above the x-axis", given: { length: 8, angle: 60 }, check: "var a = degrees(given.angle); return Vector(cos(a).mul(given.length), sin(a).mul(given.length));", show_as: "math" },
    ["\\langle 4, 4\\sqrt{3} \\rangle", "⟨4, 4√3⟩"], ["\\langle 4\\sqrt{3}, 4 \\rangle", "\\langle 4, 6.93 \\rangle"]);
  states({ words: "Length 10, at 225°", given: { length: 10, angle: 225 }, check: "var a = degrees(given.angle); return Vector(cos(a).mul(given.length), sin(a).mul(given.length));", show_as: "math" },
    ["\\langle -5\\sqrt{2}, -5\\sqrt{2} \\rangle"], ["\\langle 5\\sqrt{2}, 5\\sqrt{2} \\rangle"]);
});
test("±, a degree sign and π over a number typed plainly are typeset", () => {
  assert.equal(K.tex("1 ± 2i", "math"), "1 \\pm 2i");
  assert.equal(K.tex("30° + 360°k, 150° + 360°k", "math"), "30^\\circ + 360^\\circ k, 150^\\circ + 360^\\circ k");
  assert.equal(K.tex("π/6 + 2πk, 5π/6 + 2πk", "math"), "\\frac{\\pi}{6} + 2\\pi k, \\frac{5\\pi}{6} + 2\\pi k");
  assert.equal(K.tex("x = π/6, k ∈ ℤ", "math"), "x = \\frac{\\pi}{6}, k \\in \\mathbb{Z}");
  assert.equal(K.mathText("π^2/2"), "\\pi ^2/2");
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

/* ---------- polynomials: dividing, repeated roots, parts, turning points, limits, and how one is stated ---------- */

// The answers of this part are math, so each is stated to be typeset.
const mathStates = (problem, right, wrong) => states({ ...problem, show_as: "math" }, right, wrong);
const DIVIDE = { words: "Divide x^3 - x - 1 by x - 2.", given: { a: 1, b: 0, c: -1, d: -1, r: 2 }, check: "return P(given.a, given.b, given.c, given.d).dividedBy(P(1, -given.r));" };

test("one polynomial is divided by another, with what is left", () => {
  assert.equal(worked("return P(1, 0, -1, -1).quotient(P(1, -2));"), "x^2 + 2x + 3");
  assert.equal(worked("return P(1, 0, -1, -1).remainder(P(1, -2));"), "5");
  assert.equal(worked("return P(1, 0, -1, -1).dividedBy(P(1, -2));"), "x^2 + 2x + 3 + \\frac{5}{x - 2}");
  assert.equal(worked("return P(1, -5, 1).dividedBy(P(1, 1));"), "x - 6 + \\frac{7}{x + 1}");
  assert.equal(worked("return P(1, -5, -13).dividedBy(P(1, 1));"), "x - 6 - \\frac{7}{x + 1}");
  assert.equal(worked("return P(2, 3, -1).dividedBy(P(2, -1));"), "x + 2 + \\frac{1}{2x - 1}");
  // Fractions on the way are kept exact, and what is left is written in whole numbers.
  assert.equal(worked("return P(1, 0, 0, 0).dividedBy(P(2, 1));"), "\\frac{1}{2}x^2 - \\frac{1}{4}x + \\frac{1}{8} - \\frac{1}{16x + 8}");
  assert.equal(worked("return P(1, 0, 0, 0).remainder(P(2, 1));"), "-1/8");
  // By a divisor of degree 2 or more, the remainder is a polynomial.
  assert.equal(worked("return P(1, 0, 2, -1, 4).quotient(P(1, 0, 1));"), "x^2 + 1");
  assert.equal(worked("return P(1, 0, 2, -1, 4).remainder(P(1, 0, 1));"), "-x + 3");
  assert.equal(worked("return P(1, 0, 2, -1, 4).dividedBy(P(1, 0, 1));"), "x^2 + 1 - \\frac{x - 3}{x^2 + 1}");
  // Where it goes in exactly there is the quotient alone, and where nothing goes in, the fraction alone.
  assert.equal(worked("return P(1, 0, -4).dividedBy(P(1, -2));"), "x + 2");
  assert.equal(worked("return P(1, 0, -4).remainder(P(1, -2));"), "0");
  assert.equal(worked("return P(1, 1).dividedBy(P(1, 0, 1));"), "\\frac{x + 1}{x^2 + 1}");
  // The remainder theorem: what is left on dividing by x − a is the value at a.
  assert.equal(worked("var p = P(2, -3, 0, 7); return p.remainder(P(1, -4)).sub(p.at(4));"), "0");
  assert.match(value('var x = P("x"), y = P("y"); return x.mul(y).quotient(x.add(y));').error, /Cannot divide with a remainder in x and y: that takes one letter/);
  assert.match(value("return P(1, 2).quotient(0);").error, /divides by zero/);
});
test("a division is stated as its quotient and one fraction, or with an R", () => {
  mathStates(DIVIDE,
    [["x^2 + 2x + 3 + \\frac{5}{x - 2}", "math"], ["x^2+2x+3+\\dfrac{5}{x-2}", "math"], ["\\frac{5}{x - 2} + x^2 + 2x + 3", "math"], ["3 + 2x + x^2 + \\frac{5}{x - 2}", "math"],
      ["x^2 + 2x + 3 - \\frac{5}{2 - x}", "math"], ["x^2 + 2x + 3 + \\frac{10}{2x - 4}", "math"], "x^2 + 2x + 3 R 5", ["x^2 + 2x + 3 \\text{ R } 5", "math"], "x^2 + 2x + 3, remainder 5"],
    [["\\frac{x^3 - x - 1}{x - 2}", "math"], ["x^2 + 2x + \\frac{3x - 1}{x - 2}", "math"], ["x^2 + 2x + 3", "math"], ["x^2 + 2x + 3 + \\frac{5}{x + 2}", "math"],
      ["x^2 + 2x + 3 + \\frac{4}{x - 2}", "math"], ["x^2 + x + x + 3 + \\frac{5}{x - 2}", "math"], "x^2 + 2x + 3 R 4", "x^2 + 2x R 5", ["x^2 + 2x + 3 + -\\frac{5}{2 - x}", "math"]]);
  // What is left may be put in lowest terms, where the divisor and it share a factor.
  mathStates({ words: "Divide x^2 + 3x + 2 by x^2 - 1.", given: { a: 3, b: 2, c: 1 }, check: "return P(1, given.a, given.b).dividedBy(P(1, 0, -given.c));" },
    [["1 + \\frac{3x + 3}{x^2 - 1}", "math"], ["1 + \\frac{3}{x - 1}", "math"]], [["\\frac{x + 2}{x - 1}", "math"]]);
  assert.match(run({ ...DIVIDE, answer: "x^2 + 2x + 3", show_as: "math" }), /The pack states x\^2 \+ 2x \+ 3 but check gives x\^2 \+ 2x \+ 3 \+ \\frac\{5\}\{x - 2\}/);
});
test("a factor or a root that repeats is found with its count", () => {
  assert.equal(worked("return P(1, -3, 0, 4).factored();"), "(x + 1)(x - 2)^2");
  assert.equal(worked("return P(1, -3, 0, 4).roots();"), "-1, 2");
  assert.equal(worked("return P(1, -3, 0, 4).multiplicity(2);"), "2");
  assert.equal(worked("return P(1, -3, 0, 4).multiplicity(-1);"), "1");
  assert.equal(worked("return P(1, -3, 0, 4).multiplicity(5);"), "0");
  assert.equal(worked("return P(1, -6, 12, -8).roots();"), "2");
  assert.equal(worked("return P(1, -6, 12, -8).multiplicity(2);"), "3");
  // A factor with no root that is a fraction repeats too: it is found from what the polynomial shares with its derivative.
  assert.equal(worked("return P(1, 0, 2, 0, 1).factored();"), "(x^2 + 1)^2");
  assert.equal(worked("return P(6, 0, 12, 0, 6, 0).factored();"), "6x(x^2 + 1)^2");
  assert.equal(worked("return P(1, 0, -4, 0, 4).factored();"), "(x^2 - 2)^2");
  assert.equal(worked("return P(1, 0, -4, 0, 4).roots();"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("return P(1, 0, -4, 0, 4).multiplicity(root(2));"), "2");
  assert.equal(worked("return P(1, 0, 2, 0, 1).complexRoots();"), "-i, i");
  assert.equal(worked("return P(1, 0, 2, 0, 1).multiplicity(I);"), "2");
  assert.equal(worked("return P(1, 2, 1).mul(P(1, 0, -2)).pow(2).factored();"), "(x + 1)^4(x^2 - 2)^2");
  // Factors that repeat a different number of times are told apart by that, whatever their degree.
  assert.equal(worked("return P(1, 0, 3).mul(P(1, 0, -2).pow(2)).roots();"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("return P(1, 0, 3).mul(P(1, 0, -2).pow(2)).factored();"), "(x^2 - 2)^2(x^2 + 3)");
  // And two that repeat as often as each other are told apart by factoring what is left completely.
  assert.equal(worked("return P(1, 0, 3).mul(P(1, 0, -2)).roots();"), "-\\sqrt{2}, \\sqrt{2}");
  assert.equal(worked("return P(1, 0, 3).mul(P(1, 0, -2)).factored();"), "(x^2 - 2)(x^2 + 3)");
  // A factoring is stated with its brackets in any order, the terms inside either way round and either sign in front,
  // and it is still the factors: none multiplied out, none written twice where its power goes.
  const factoring = (code) => value(`return ${code}.factored();`).value;
  const stated = (made, right, wrong) => {
    for (const text of right) { assert.equal(K.same(text, made, "math"), true, text + " for " + K.tex(made)); }
    for (const text of wrong) { assert.equal(K.same(text, made, "math"), false, text + " for " + K.tex(made)); }
  };
  stated(factoring("P(1, 0, 6, 0, 9)"), ["(x^2 + 3)^2", "(3 + x^2)^2", "(x^2 + 3)^{2}"], ["(x^2 + 3)(x^2 + 3)", "x^4 + 6x^2 + 9", "(x^2 + 3)^3"]);
  stated(factoring("P(1, 0, -4)"), ["(x - 2)(x + 2)", "(2 + x)(x - 2)", "-(2 - x)(x + 2)"], ["x^2 - 4", "(x - 2)(x + 3)", "1(x - 2)(x + 2)", "(2 - x)(x + 2)"]);
  stated(factoring("P(-1, 0, 4)"), ["(2 - x)(2 + x)", "-(x - 2)(x + 2)"], ["(x - 2)(x + 2)"]);
  stated(factoring("P(2, 0, -8)"), ["2(x - 2)(x + 2)", "(x + 2) \\cdot 2(x - 2)"], ["2(x^2 - 4)", "(2x - 4)(x + 2)", "2 \\cdot 1(x - 2)(x + 2)"]);
  stated(factoring("P(6, 0, 12, 0, 6, 0)"), ["6x(x^2 + 1)^2", "6x(1 + x^2)^2", "6(x^2 + 1)^2 x"], ["6x(x^2 + 1)(x^2 + 1)", "x(x^2 + 1)^2", "2 \\cdot 3x(x^2 + 1)^2"]);
  stated(factoring("P(F(1, 2), F(-1, 2), 0)"), ["\\frac{1}{2}x(x - 1)", "\\frac{x(x - 1)}{2}", "0.5x(x - 1)", "\\frac{(x - 1)x}{2}"],
    ["\\frac{2x(x - 1)}{4}", "\\frac{x^2 - x}{2}", "\\frac{x(x - 1)}{1}", "\\frac{x(x + 1)}{2}"]);
  // What factored before factors as it did.
  assert.equal(worked("return P(2, 0, -8).factored();"), "2(x + 2)(x - 2)");
  assert.equal(worked("return P(-1, 0, 4).factored();"), "-(x + 2)(x - 2)");
  assert.equal(worked("return P(4, 4, 1).factored();"), "(2x + 1)^2");
  assert.equal(worked("return P(1, 0, 0, 0).mul(P(1, -1)).factored();"), "x^3(x - 1)");
  assert.equal(worked("return P(F(1, 2), 0, -2).factored();"), "\\frac{1}{2}(x + 2)(x - 2)");
  assert.match(value('var x = P("x"), y = P("y"); return x.mul(y).multiplicity(1);').error, /that takes one letter/);
});
test("a polynomial is factored completely, whatever its degree and with no root that is a fraction", () => {
  const factored = (code) => worked(`return ${code}.factored();`);
  // Quadratics in x^2, a sum of two fourth powers, and ones with no real root at all.
  assert.equal(factored("P(1, 0, 5, 0, 4)"), "(x^2 + 1)(x^2 + 4)");
  assert.equal(factored("P(1, 0, 0, 0, 4)"), "(x^2 - 2x + 2)(x^2 + 2x + 2)");
  assert.equal(factored("P(4, 0, 0, 0, 1)"), "(2x^2 - 2x + 1)(2x^2 + 2x + 1)");
  assert.equal(factored("P(1, 0, 1, 0, 1)"), "(x^2 - x + 1)(x^2 + x + 1)");
  // Differences of powers, taken all the way down.
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, -1)"), "(x + 1)(x - 1)(x^2 - x + 1)(x^2 + x + 1)");
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, -64)"), "(x + 2)(x - 2)(x^2 - 2x + 4)(x^2 + 2x + 4)");
  assert.equal(factored("P(1, 0, 0, 0, 0, 0, 0, 0, -256)"), "(x + 2)(x - 2)(x^2 + 4)(x^4 + 16)");
  assert.equal(factored("P(1, 0, 0, 0, 1, 0, 0, 0, 1)"), "(x^2 - x + 1)(x^2 + x + 1)(x^4 - x^2 + 1)");
  // A number in front, a fraction in front, first numbers other than 1, and a factor that repeats.
  assert.equal(factored("P(6, 0, 6, 0, 6).mul(P(1, 0, -1, 1))"), "6(x^2 - x + 1)(x^2 + x + 1)(x^3 - x + 1)");
  assert.equal(factored("P(F(1, 2), 0, F(5, 2), 0, 2)"), "\\frac{1}{2}(x^2 + 1)(x^2 + 4)");
  assert.equal(factored("P(2, 3, 5).mul(P(3, -1, 4)).mul(P(1, 0, 0, 2))"), "(2x^2 + 3x + 5)(3x^2 - x + 4)(x^3 + 2)");
  assert.equal(factored("P(6, 0, 12, 0, 6, 0)"), "6x(x^2 + 1)^2");
  // What cannot be factored stays whole, and that is known: these two factor modulo every prime there is.
  assert.equal(factored("P(1, 0, -10, 0, 1)"), "x^4 - 10x^2 + 1");
  assert.equal(factored("P(1, 0, 0, 0, 1)"), "x^4 + 1");
  assert.equal(factored("P(1, 1, 1, 1, 1)"), "x^4 + x^3 + x^2 + x + 1");
  assert.equal(factored("P(1, 0, -1).pow(4).mul(P(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1))").split("(").length, 5);
  // The stated one is the factors in any order, and not a factoring left part of the way.
  mathStates({ words: "x^4 + 5x^2 + 4 factored", given: { b: 5, c: 4 }, check: "return P(1, 0, given.b, 0, given.c).factored();" },
    [["(x^2 + 1)(x^2 + 4)", "math"], ["(x^2 + 4)(x^2 + 1)", "math"], ["(4 + x^2)(1 + x^2)", "math"]], [["x^4 + 5x^2 + 4", "math"], ["(x^2 + 2)^2", "math"], ["(x^2 + 1)(x^2 + 5)", "math"]]);
  mathStates({ words: "x^6 - 64 factored", given: { c: 64 }, check: "return P(1, 0, 0, 0, 0, 0, -given.c).factored();" },
    [["(x - 2)(x + 2)(x^2 + 2x + 4)(x^2 - 2x + 4)", "math"]], [["(x^3 - 8)(x^3 + 8)", "math"], ["(x - 2)(x^2 + 2x + 4)(x^3 + 8)", "math"], ["(x^2 - 4)(x^4 + 4x^2 + 16)", "math"]]);
  assert.match(value('var x = P("x"), y = P("y"), z = P("z"); return x.pow(6).add(y.pow(6)).add(z.pow(6)).add(x.pow(5).mul(y)).add(1).factored();').error, /too large to factor here/);
  assert.match(value("return P(0).mul(0).factored();").error, /Cannot factor 0/);
  assert.match(value('return P(1, 0, -5).factored("all");').error, /factored takes nothing.*"gcf", "common", "reals" and "complex"/);
});
test("a polynomial in several letters is factored: what the terms share, squares, trinomials, cubes and grouping", () => {
  const xy = 'var x = P("x"), y = P("y"), z = P("z"), a = P("a"), b = P("b"), c = P("c"); return ';
  const factored = (code) => worked(`${xy}${code}.factored();`);
  assert.equal(factored("x.pow(2).mul(y).mul(12).add(x.mul(y.pow(2)).mul(18))"), "6xy(2x + 3y)");
  assert.equal(factored("a.pow(2).mul(b).mul(15).sub(a.mul(b.pow(2)).mul(10)).add(a.mul(b).mul(5))"), "5ab(3a - 2b + 1)");
  assert.equal(factored("x.pow(2).sub(y.pow(2).mul(9))"), "(x + 3y)(x - 3y)");
  assert.equal(factored("x.pow(4).sub(y.pow(4))"), "(x + y)(x - y)(x^2 + y^2)");
  assert.equal(factored("x.pow(3).mul(y).sub(x.mul(y.pow(3)))"), "xy(x + y)(x - y)");
  assert.equal(factored("x.pow(2).add(x.mul(y).mul(5)).add(y.pow(2).mul(6))"), "(x + 3y)(x + 2y)");
  assert.equal(factored("x.pow(2).mul(6).add(x.mul(y).mul(7)).sub(y.pow(2).mul(3))"), "(3x - y)(2x + 3y)");
  assert.equal(factored("x.pow(2).mul(4).sub(x.mul(y).mul(12)).add(y.pow(2).mul(9))"), "(2x - 3y)^2");
  assert.equal(factored("x.pow(3).add(y.pow(3))"), "(x + y)(x^2 - xy + y^2)");
  assert.equal(factored("x.pow(3).mul(8).add(y.pow(3).mul(27))"), "(2x + 3y)(4x^2 - 6xy + 9y^2)");
  assert.equal(factored("x.pow(3).sub(y.pow(3).mul(8))"), "(x - 2y)(x^2 + 2xy + 4y^2)");
  // Grouping, with two letters and with four.
  assert.equal(factored("a.mul(x).add(a.mul(y)).add(b.mul(x)).add(b.mul(y))"), "(a + b)(x + y)");
  assert.equal(factored("a.mul(b).add(a.mul(3)).sub(b.mul(2)).sub(6)"), "(a - 2)(b + 3)");
  assert.equal(factored("x.pow(2).mul(y).sub(y.mul(4)).add(x.pow(2)).sub(4)"), "(x + 2)(x - 2)(y + 1)");
  assert.equal(factored("x.pow(2).sub(y.pow(2)).sub(x.mul(4)).add(4)"), "(x + y - 2)(x - y - 2)");
  assert.equal(factored("a.pow(2).sub(b.pow(2)).add(b.mul(c).mul(2)).sub(c.pow(2))"), "(a + b - c)(a - b + c)");
  assert.equal(factored("x.pow(3).add(y.pow(3)).add(z.pow(3)).sub(x.mul(y).mul(z).mul(3))"), "(x + y + z)(x^2 - xy - xz + y^2 - yz + z^2)");
  // A factor that repeats, a minus in front, a fraction in front, and one that cannot be factored.
  assert.equal(factored("x.sub(y).pow(3).mul(x.add(y.mul(2))).mul(-4)"), "-4(x + 2y)(x - y)^3");
  assert.equal(factored("x.pow(2).mul(y.pow(2)).sub(1).div(2)"), "\\frac{1}{2}(xy + 1)(xy - 1)");
  assert.equal(factored("x.pow(2).add(y.pow(2))"), "x^2 + y^2");
  assert.equal(factored("x.pow(2).sub(y).mul(x.add(y.pow(2)))"), "(x^2 - y)(y^2 + x)");
  // Letters that always come together are taken as one, so many letters are no harder than two.
  assert.equal(factored("x.pow(2).mul(y.pow(2)).mul(9).sub(a.pow(2).mul(b.pow(2)).mul(16))"), "-(4ab + 3xy)(4ab - 3xy)");
  assert.equal(factored("a.pow(2).mul(b.pow(2)).add(a.mul(b).mul(c).mul(z).mul(2)).add(c.pow(2).mul(z.pow(2)))"), "(ab + cz)^2");
  assert.equal(factored("x.pow(4).mul(y.pow(2)).sub(z.pow(6))"), "(x^2y + z^3)(x^2y - z^3)");
  assert.equal(factored("a.pow(2).mul(x).add(a.pow(2).mul(y)).sub(b.pow(2).mul(x)).sub(b.pow(2).mul(y))"), "(a + b)(a - b)(x + y)");
  assert.equal(factored("a.mul(x).add(a.mul(y)).add(b.mul(x)).add(b.mul(y)).add(c.mul(x)).add(c.mul(y))"), "(x + y)(a + b + c)");
  assert.equal(factored("x.pow(6).mul(y.pow(6)).mul(z.pow(6)).add(x.pow(5)).add(1)"), "x^6y^6z^6 + x^5 + 1");
  // Stated with its brackets in any order, the terms in each either way round, and either sign in front.
  const gcf = { words: "12x^2y + 18xy^2 factored", given: { a: 12, b: 18 }, check: 'var x = P("x"), y = P("y"); return x.pow(2).mul(y).mul(given.a).add(x.mul(y.pow(2)).mul(given.b)).factored();' };
  mathStates(gcf, [["6xy(2x + 3y)", "math"], ["6yx(3y + 2x)", "math"], ["(2x + 3y)6xy", "math"], ["-6xy(-2x - 3y)", "math"]],
    [["xy(12x + 18y)", "math"], ["6x(2xy + 3y^2)", "math"], ["3xy(4x + 6y)", "math"], ["12x^2y + 18xy^2", "math"], ["6xy(3x + 2y)", "math"]]);
  const squares = { words: "x^4 - y^4 factored", given: { n: 4 }, check: 'var x = P("x"), y = P("y"); return x.pow(given.n).sub(y.pow(given.n)).factored();' };
  mathStates(squares, [["(x - y)(x + y)(x^2 + y^2)", "math"], ["(y^2 + x^2)(y + x)(x - y)", "math"], ["-(y - x)(x + y)(x^2 + y^2)", "math"]],
    [["(x^2 - y^2)(x^2 + y^2)", "math"], ["(y^2 + x^2)(y + x)(y - x)", "math"], ["(x - y)^2(x^2 + y^2)", "math"]]);
  const grouped = { words: "ax + ay + bx + by factored", given: { n: 1 }, check: 'var a = P("a"), b = P("b"), x = P("x"), y = P("y"); return a.mul(x).add(a.mul(y)).add(b.mul(x)).add(b.mul(y)).mul(given.n).factored();' };
  mathStates(grouped, [["(a + b)(x + y)", "math"], ["(y + x)(b + a)", "math"]], [["a(x + y) + b(x + y)", "math"], ["x(a + b) + y(a + b)", "math"]]);
  const cubed = { words: "-4(x - y)^3(x + 2y)", given: { n: 4 }, check: 'var x = P("x"), y = P("y"); return x.sub(y).pow(3).mul(x.add(y.mul(2))).mul(-given.n).factored();' };
  mathStates(cubed, [["-4(x - y)^3(x + 2y)", "math"], ["4(y - x)^3(x + 2y)", "math"], ["4(x + 2y)(y - x)^3", "math"]], [["-4(y - x)^3(x + 2y)", "math"], ["-4(x - y)^2(x - y)(x + 2y)", "math"]]);
});
test("only what every term shares is taken out when that is what is asked", () => {
  const xy = 'var x = P("x"), y = P("y"); return ';
  assert.equal(worked(xy + 'x.pow(3).mul(4).sub(x.mul(16)).factored("gcf");'), "4x(x^2 - 4)");
  assert.equal(worked(xy + 'x.pow(2).mul(y).mul(-12).sub(x.mul(y.pow(2)).mul(18)).factored("gcf");'), "-6xy(2x + 3y)");
  assert.equal(worked(xy + 'x.pow(2).mul(6).factored("gcf");'), "6x^2");
  assert.equal(worked(xy + 'x.pow(2).add(1).factored("gcf");'), "x^2 + 1");
  assert.equal(worked(xy + 'x.pow(2).mul(F(1, 2)).add(x.mul(F(1, 4))).factored("gcf");'), "\\frac{1}{4}x(2x + 1)");
  mathStates({ words: "4x^3 - 16x with its greatest common factor taken out", given: { a: 4, b: 16 }, check: 'var x = P("x"); return x.pow(3).mul(given.a).sub(x.mul(given.b)).factored("gcf");' },
    [["4x(x^2 - 4)", "math"], ["4x(-4 + x^2)", "math"], ["-4x(4 - x^2)", "math"]], [["4x(x - 2)(x + 2)", "math"], ["x(4x^2 - 16)", "math"], ["4(x^3 - 4x)", "math"], ["4x^3 - 16x", "math"]]);
});
test("roots are found from the complete factoring: a root of a root, any root, and none from a factor that is never zero", () => {
  assert.equal(worked("return P(1, 0, -5, 0, 6).roots();"), "-\\sqrt{3}, -\\sqrt{2}, \\sqrt{2}, \\sqrt{3}");
  assert.equal(worked("return P(1, 0, 5, 0, 4).complexRoots();"), "-2i, -i, i, 2i");
  assert.equal(worked("return P(1, -1, 0, -2, 2).roots();"), "1, \\sqrt[3]{2}");
  assert.equal(worked("return P(1, 0, 0, 0, -5, 0, 0, 0, 6).roots();"), "-\\sqrt[4]{3}, -\\sqrt[4]{2}, \\sqrt[4]{2}, \\sqrt[4]{3}");
  // A root of a number with a root in it comes out as a sum of roots where it does, and is left as it is where it does not.
  assert.equal(worked("return P(1, 0, -10, 0, 1).roots();"), "-\\sqrt{2} - \\sqrt{3}, \\sqrt{2} - \\sqrt{3}, \\sqrt{3} - \\sqrt{2}, \\sqrt{2} + \\sqrt{3}");
  assert.equal(worked("return P(1, 0, -4, 0, -1).roots();"), "-\\sqrt{2 + \\sqrt{5}}, \\sqrt{2 + \\sqrt{5}}");
  // A factor that is never zero adds no real root, and does not stand in the way of the others.
  assert.equal(worked("return P(1, 0, 0, 0, 0, 1).roots();"), "-1");
  assert.equal(worked("return P(1, -2).mul(P(1, 1, 2, 1, 3)).roots();"), "2");
  assert.equal(worked("return P(1, 0, 0, 0, 0, 0, 0, 0, -16).roots();"), "-\\sqrt{2}, \\sqrt{2}");
  // Every complex root, around the circle, where the angles are ones kept exact.
  assert.equal(worked("return P(1, 0, 0, 0, 4).complexRoots();"), "-1 - i, -1 + i, 1 - i, 1 + i");
  assert.equal(worked("return P(1, 0, 0, 0, 1).complexRoots();"), "-\\frac{\\sqrt{2}}{2} - \\frac{\\sqrt{2}}{2}i, -\\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i, \\frac{\\sqrt{2}}{2} - \\frac{\\sqrt{2}}{2}i, \\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2}i");
  assert.equal(worked("return P(1, 0, 0, -8).complexRoots();"), "2, -1 - i\\sqrt{3}, -1 + i\\sqrt{3}");
  assert.equal(worked("return P(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1).complexRoots().length;"), "12");
  assert.equal(worked("return P(1, 0, 0, 0, 0, 1).complexRoots().length;"), "5");
  // Each one is a root: the polynomial is nothing there, exactly.
  assert.equal(worked("var p = P(1, 0, 0, 0, 0, 1); return p.complexRoots().map(function (z) { return Complex(p.at(z)).abs(); });"), "0, 0, 0, 0, 0");
  assert.equal(worked("var p = P(3, 0, -12, 0, 3); return p.roots().map(function (r) { return p.at(r); });"), "0, 0, 0, 0");
  // What has roots that are not written with roots is refused, and is not left out.
  assert.match(value("return P(1, 0, -3, 1).roots();").error, /Cannot find these roots exactly: x\^3 - 3x \+ 1 cannot be factored.*zeros\(p, -10, 10\)/);
  assert.match(value("return P(1, -2).mul(P(1, 0, -3, 1)).roots();").error, /Cannot find these roots exactly/);
  assert.match(value("return P(1, 1, 1, 1, 1, 1, 1).complexRoots();").error, /Cannot find these roots exactly: the roots of x\^6 \+ x\^5 .* are not kept exact here/);
  // An inequality and a turning point use the same roots.
  assert.equal(worked('return P(1, 0, -5, 0, 6).where("<", 0);'), "-\\sqrt{3} < x < -\\sqrt{2} \\text{ or } \\sqrt{2} < x < \\sqrt{3}");
});
test("a polynomial is factored over the reals and over the complex numbers", () => {
  const over = (code, how) => worked(`return ${code}.factored("${how}");`);
  assert.equal(over("P(1, 0, -2)", "reals"), "(x + \\sqrt{2})(x - \\sqrt{2})");
  assert.equal(over("P(1, 0, -2, 0)", "reals"), "x(x + \\sqrt{2})(x - \\sqrt{2})");
  assert.equal(over("P(1, 0, 0, 0, -4)", "reals"), "(x + \\sqrt{2})(x - \\sqrt{2})(x^2 + 2)");
  assert.equal(over("P(1, 0, -4, 0, 4)", "reals"), "(x + \\sqrt{2})^2(x - \\sqrt{2})^2");
  assert.equal(over("P(2, -2, -1)", "reals"), "2\\left(x - \\frac{1 - \\sqrt{3}}{2}\\right)\\left(x - \\frac{1 + \\sqrt{3}}{2}\\right)");
  assert.equal(over("P(1, -2, -1)", "reals"), "(x - 1 + \\sqrt{2})(x - 1 - \\sqrt{2})");
  assert.equal(over("P(1, 0, 1)", "reals"), "x^2 + 1");
  assert.equal(over("P(1, -5, 6)", "reals"), "(x - 2)(x - 3)");
  assert.equal(over("P(1, 0, 4)", "complex"), "(x + 2i)(x - 2i)");
  assert.equal(over("P(1, 2, 5)", "complex"), "(x + 1 + 2i)(x + 1 - 2i)");
  assert.equal(over("P(1, 0, 0, 0, -1)", "complex"), "(x + 1)(x - 1)(x + i)(x - i)");
  assert.equal(over("P(1, 0, 0, -8)", "complex"), "(x - 2)(x + 1 + i\\sqrt{3})(x + 1 - i\\sqrt{3})");
  assert.equal(over("P(2, 0, 0, 0, -8)", "complex"), "2(x + \\sqrt{2})(x - \\sqrt{2})(x + i\\sqrt{2})(x - i\\sqrt{2})");
  // A factor that never comes to zero has a root beside the letter where its numbers call for one.
  assert.equal(over("P(1, 0, 0, 0, 1)", "reals"), "(x^2 - \\sqrt{2}x + 1)(x^2 + \\sqrt{2}x + 1)");
  assert.equal(over("P(1, 0, 0, -2)", "reals"), "(x - \\sqrt[3]{2})(x^2 + \\sqrt[3]{2}x + \\sqrt[3]{4})");
  assert.equal(over("P(2, 0, 0, 0, 2)", "reals"), "2(x^2 - \\sqrt{2}x + 1)(x^2 + \\sqrt{2}x + 1)");
  assert.equal(over("P(1, 0, 0, 0, 0, 0, 1)", "reals"), "(x^2 + 1)(x^2 - \\sqrt{3}x + 1)(x^2 + \\sqrt{3}x + 1)");
  // One whose roots are not written with roots is refused.
  assert.match(value('return P(1, 0, -3, 1).factored("reals");').error, /Cannot factor x\^3 - 3x \+ 1 over the reals here: its roots are not written with roots/);
  assert.match(value('var x = P("x"), y = P("y"); return x.pow(2).sub(y.pow(2).mul(2)).factored("reals");').error, /takes a polynomial in one letter, and this has x and y/);
  // Stated with the brackets in any order, the letter first or last in each, and the number written out.
  const reals = { words: "x^2 - 8 over the reals", given: { c: 8 }, check: 'return P(1, 0, -given.c).factored("reals");' };
  mathStates(reals, [["(x - 2\\sqrt{2})(x + 2\\sqrt{2})", "math"], ["(2\\sqrt{2} + x)(x - 2\\sqrt{2})", "math"], ["-(2\\sqrt{2} - x)(x + 2\\sqrt{2})", "math"], ["(x - 2√2)(x + 2√2)", "math"]],
    [["(x - \\sqrt{8})(x + \\sqrt{8})", "math"], ["x^2 - 8", "math"], ["(x - 2.83)(x + 2.83)", "math"], ["(x - 2\\sqrt{2})^2", "math"], ["(2\\sqrt{2} - x)(x + 2\\sqrt{2})", "math"]]);
  const halves = { words: "2x^2 - 2x - 1 over the reals", given: { a: 2, c: 1 }, check: 'return P(given.a, -given.a, -given.c).factored("reals");' };
  mathStates(halves, [["2\\left(x - \\frac{1 + \\sqrt{3}}{2}\\right)\\left(x - \\frac{1 - \\sqrt{3}}{2}\\right)", "math"], ["2(x - \\frac{1}{2} - \\frac{\\sqrt{3}}{2})(x - \\frac{1}{2} + \\frac{\\sqrt{3}}{2})", "math"]],
    [["(x - \\frac{1 + \\sqrt{3}}{2})(x - \\frac{1 - \\sqrt{3}}{2})", "math"], ["2x^2 - 2x - 1", "math"]]);
  const complex = { words: "x^3 - 8 over the complex numbers", given: { c: 8 }, check: 'return P(1, 0, 0, -given.c).factored("complex");' };
  mathStates(complex, [["(x - 2)(x + 1 + i\\sqrt{3})(x + 1 - i\\sqrt{3})", "math"], ["(x + 1 - \\sqrt{3}i)(x - 2)(x + 1 + \\sqrt{3}i)", "math"]],
    [["(x - 2)(x^2 + 2x + 4)", "math"], ["(x - 2)(x - 1 + i\\sqrt{3})(x - 1 - i\\sqrt{3})", "math"], ["(x - 2)(x + 1 + i\\sqrt{3})^2", "math"]]);
  // A factor with a root beside its letter is stated with the number as it is usually written, in front of the letter.
  const fourth = { words: "x^4 + 1 over the reals", given: { c: 1 }, check: 'return P("x").pow(4).add(given.c).factored("reals");' };
  mathStates(fourth, [["(x^2 - \\sqrt{2}x + 1)(x^2 + \\sqrt{2}x + 1)", "math"], ["(x^2 + x\\sqrt{2} + 1)(1 - \\sqrt{2}x + x^2)", "math"]],
    [["x^4 + 1", "math"], ["(x^2 + 1)^2", "math"], ["(x^2 - \\sqrt{2}x + 1)^2", "math"], ["(x^2 - 2x + 1)(x^2 + 2x + 1)", "math"], ["(x^2 + i)(x^2 - i)", "math"]]);
  const fifth = { words: "x^5 - 1 over the reals", given: { n: 5, c: 1 }, check: 'return P("x").pow(given.n).sub(given.c).factored("reals");' };
  mathStates(fifth, [["(x - 1)\\left(x^2 + \\frac{1 - \\sqrt{5}}{2}x + 1\\right)\\left(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1\\right)", "math"],
    ["(x - 1)(x^2 + \\frac{1}{2}x - \\frac{\\sqrt{5}}{2}x + 1)(x^2 + \\frac{1}{2}x + \\frac{\\sqrt{5}}{2}x + 1)", "math"], ["(x^2 + \\frac{(1 + \\sqrt{5})x}{2} + 1)(x - 1)(x^2 + \\frac{1 - \\sqrt{5}}{2}x + 1)", "math"]],
    [["(x - 1)(x^4 + x^3 + x^2 + x + 1)", "math"], ["(x - 1)(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1)^2", "math"], ["(x - 1)\\left(x^2 + \\frac{2 - 2\\sqrt{5}}{4}x + 1\\right)\\left(x^2 + \\frac{1 + \\sqrt{5}}{2}x + 1\\right)", "math"]]);
  const mixed = { words: "x^4 - 4 over the reals", given: { c: 4 }, check: 'return P(1, 0, 0, 0, -given.c).factored("reals");' };
  mathStates(mixed, [["(x^2 + 2)(x - \\sqrt{2})(x + \\sqrt{2})", "math"]], [["(x^2 - 2)(x^2 + 2)", "math"], ["(x - \\sqrt{2})(x + \\sqrt{2})(x - i\\sqrt{2})(x + i\\sqrt{2})", "math"]]);
});
test("a fraction in front of a factoring is stated in front or under it all", () => {
  const half = { words: "half of x^3 - x", given: { d: 2 }, check: 'var x = P("x"); return x.pow(3).sub(x).div(given.d).factored();' };
  mathStates(half, [["\\frac{1}{2}x(x + 1)(x - 1)", "math"], ["\\frac{x(x + 1)(x - 1)}{2}", "math"], ["\\frac{1}{2}(x - 1)x(x + 1)", "math"], ["0.5x(x - 1)(x + 1)", "math"]],
    [["\\frac{2x(x + 1)(x - 1)}{4}", "math"], ["\\frac{1}{2}x(x^2 - 1)", "math"], ["x(x + 1)(x - 1)", "math"]]);
  const three = { words: "three halves of x^2 - 1", given: { n: 3, d: 2 }, check: "return P(given.n, 0, -given.n).div(given.d).factored();" };
  mathStates(three, [["\\frac{3}{2}(x + 1)(x - 1)", "math"], ["\\frac{3(x + 1)(x - 1)}{2}", "math"], ["1.5(x - 1)(x + 1)", "math"]], [["\\frac{6(x + 1)(x - 1)}{4}", "math"], ["\\frac{3}{2}(x^2 - 1)", "math"]]);
});
test("a product is put together from polynomials and from numbers with a root or i in them", () => {
  // A second way that finds the factors one at a time hands them back as a product, and it is stated in any order.
  const found = { words: "x^6 - 64", given: { c: 64 }, check: 'var p = P("x").pow(6).sub(given.c); return p.as(Product([P(1, 2), P(1, -2), P(1, 2, 4), P(1, -2, 4)]));' };
  mathStates(found, [["(x + 2)(x - 2)(x^2 + 2x + 4)(x^2 - 2x + 4)", "math"], ["(x^2 - 2x + 4)(x - 2)(4 + 2x + x^2)(x + 2)", "math"]],
    [["(x^3 - 8)(x^3 + 8)", "math"], ["x^6 - 64", "math"], ["(x + 2)(x - 2)(x^2 + 2x + 4)", "math"]]);
  const two = { words: "6x^2 - 6y^2", given: { n: 6 }, check: 'var x = P("x"), y = P("y"); return x.pow(2).sub(y.pow(2)).mul(given.n).as(Product(given.n, x.add(y), x.sub(y)));' };
  mathStates(two, [["6(x + y)(x - y)", "math"], ["6(x - y)(y + x)", "math"]], [["(6x + 6y)(x - y)", "math"], ["6(x^2 - y^2)", "math"]]);
  assert.equal(worked("return Product(P(1, 2), P(1, 2));"), "(x + 2)(x + 2)");
  assert.equal(worked("return Power(P(1, 2), 2);"), "(x + 2)^{2}");
  assert.equal(worked("return Product(P(3), P(1, 2));"), "3(x + 2)");
  assert.match(value("return P(1, 0, -4).as(Product(P(1, 2), P(1, -3)));").error, /\(x \+ 2\)\(x - 3\) is not x\^2 - 4 written another way: it comes to x\^2 - x - 6/);
  // With a root or i in it, a form is set beside the polynomial by its value, worked out exactly.
  const reals = { words: "x^2 - 12", given: { c: 12 }, check: 'return P(1, 0, -given.c).as(Product(Sum("x", root(given.c)), Difference("x", root(given.c))));' };
  mathStates(reals, [["(x + 2\\sqrt{3})(x - 2\\sqrt{3})", "math"], ["(x - 2\\sqrt{3})(2\\sqrt{3} + x)", "math"]], [["(x + \\sqrt{12})(x - \\sqrt{12})", "math"], ["(x + 2\\sqrt{3})^2", "math"], ["x^2 - 12", "math"]]);
  const complex = { words: "x^2 + 6x + 13", given: { b: 6, c: 13 }, check: 'var zero = Complex(-3, 2); return P(1, given.b, given.c).as(Product(Difference("x", zero), Difference("x", zero.conj())));' };
  mathStates(complex, [["(x + 3 + 2i)(x + 3 - 2i)", "math"], ["(x + 3 - 2i)(x + 3 + 2i)", "math"]], [["(x - 3 - 2i)(x - 3 + 2i)", "math"], ["x^2 + 6x + 13", "math"]]);
  assert.equal(worked('return P(1, 0, 4).as(Product(Sum("x", Product(2, "i")), Difference("x", Product(2, "i"))));'), "(x + 2i)(x - 2i)");
  assert.equal(worked('return P(2, 0, -6).as(Product(2, Sum("x", root(3)), Difference("x", root(3))));'), "2(x + \\sqrt{3})(x - \\sqrt{3})");
  assert.equal(worked('return P(1, 0, 0, -2).as(Product(Difference("x", root(2, 3)), Sum(Power("x", 2), Product(root(2, 3), "x"), Power(root(2, 3), 2))));'),
    "(x - \\sqrt[3]{2})(x^{2} + \\sqrt[3]{2}x + \\sqrt[3]{2}^{2})");
  assert.match(value('return P(1, 0, -12).as(Product(Sum("x", root(12)), Difference("x", root(3))));').error,
    /\(x \+ 2\\sqrt\{3\}\)\(x - \\sqrt\{3\}\) is not x\^2 - 12 written another way: it comes to x\^2 \+ \\sqrt\{3\}x - 6/);
  assert.match(value('return P(1, 6, 13).as(Product(Difference("x", Complex(-3, 2)), Difference("x", Complex(3, -2))));').error, /at x = 0 it comes to -5 \+ 12i, and x\^2 \+ 6x \+ 13 to 13/);
  // A form of a higher degree that agrees with the polynomial at its first places is still told apart.
  assert.match(value('return P(1, 0, -2).as(Product(Sum("x", root(2)), Difference("x", root(2)), Sum(Product("x", Sum("x", -1), Sum("x", -2)), 1)));').error, /it comes to x\^5 - 3x\^4 \+ 7x\^2 - 4x - 2/);
  // With a root beside a letter the form is multiplied out like any other, in any number of letters.
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(2).sub(y.pow(2).mul(2)).as(Product(Sum("x", Product(root(2), "y")), Difference("x", Product(root(2), "y"))));'),
    "(x + \\sqrt{2}y)(x - \\sqrt{2}y)");
  // After π a letter is set apart, so the two are not read as one name.
  assert.equal(worked("return Product(PI, P(1, 0, 0));"), "\\pi x^{2}");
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
    if (rnd() < 0.4) { return `x.mul(${[1, 2, 3][int(0, 2)]}).add(y.mul(${[1, -1, 5, 7][int(0, 3)]})).add(z.mul(${int(0, 1)})).add(${[0, 1, -1][int(0, 2)]})`; }
    const degree = int(2, 3);
    return `x.pow(${degree}).add(y.mul(x).mul(${int(-2, 2)})).add(y.mul(${other(-3, 3)}).mul(z.mul(${int(0, 1)}).add(1)))`;
  };
  const sameFactors = (made, powers, found, label) => {
    const want = made.map((code, i) => { const p = value(`var x = P("x"), y = P("y"), z = P("z"); var p = ${code}; return p.mul(p.factored().front.n < 0n ? -1 : 1);`).value; return K.tex(p) + "^" + powers[i]; }).sort();
    const have = found.factors.map((pair) => K.tex(pair[0]) + "^" + pair[1]).sort();
    assert.deepEqual(have, want, label);
  };
  for (let i = 0; i < 60; i++) {
    for (const make of [oneLetter, several]) {
      const made = [], powers = [];
      // Up to three in one letter, where the degree can be anything. Up to two in several, to stay a size a class meets.
      for (let k = int(1, make === several ? 2 : 3); k > 0; k--) { const one = make(); if (made.indexOf(one) < 0) { made.push(one); powers.push(rnd() < (make === several ? 0.1 : 0.2) ? 2 : 1); } }
      if (make === several && made.length > 1) { powers.fill(1); }
      const front = [1, -1, 2, 6, -5][int(0, 4)];
      const code = `var x = P("x"), y = P("y"), z = P("z"); return ${made.map((one, k) => `(${one}).pow(${powers[k]})`).join(".mul(")}${")".repeat(made.length - 1)}.mul(${front})`;
      const out = value(code + ".factored();"), found = out.value, whole = value(code + ";").value;
      assert.equal(out.error, undefined, code + ": " + out.error);
      // The very factors it was made from, each with its power, and the number in front.
      sameFactors(made, powers, found, code);
      // And it reads back as stated, and with its brackets the other way round, and not multiplied out.
      assert.equal(K.same(K.tex(found), found, "math"), true, K.tex(found));
      const turned = (found.front.eq(1) ? "" : found.front.eq(-1) ? "-" : K.tex(found.front)) + found.factors.slice().reverse().map((pair) => "(" + K.tex(pair[0]) + ")" + (pair[1] > 1 ? "^" + pair[1] : "")).join("");
      assert.equal(K.same(turned, found, "math"), true, turned + " for " + K.tex(found));
      if (made.length > 1 || powers[0] > 1) { assert.equal(K.same(K.tex(whole), found, "math"), false, K.tex(whole) + " for " + K.tex(found)); }
    }
  }
});
test("the parts of a polynomial are read off it, and it has a name", () => {
  assert.equal(worked("return P(4, 0, -2, 7).degree();"), "3");
  assert.equal(worked("return P(4, 0, -2, 7).leading();"), "4");
  assert.equal(worked("return P(4, 0, -2, 7).constant();"), "7");
  assert.equal(worked("return P(4, 0, -2, 7).coef(1);"), "-2");
  assert.equal(worked("return P(4, 0, -2, 7).termCount();"), "3");
  assert.equal(worked("return P(4, 0, -2, 7).name();"), "cubic trinomial");
  assert.equal(worked('return P(4, 0, -2, 7).name("es");'), "trinomio cúbico");
  assert.equal(worked("return P(3, 0).name();"), "linear monomial");
  assert.equal(worked("return P(1, 0, -9).name();"), "quadratic binomial");
  assert.equal(worked("return P(1, 2, 3, 4, 5).name();"), "quartic polynomial");
  assert.equal(worked("return P(1, 0, 0, 0, 0, 0, 1).name();"), "binomial of degree 6");
  assert.equal(worked('return P(1, 0, 0, 0, 0, 0, 1).name("es");'), "binomio de grado 6");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(3).mul(y).add(y.pow(2)).degree();'), "4");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(3).mul(y).add(y.pow(2)).degree("y");'), "2");
  assert.equal(run({ words: "Name 4x^3 - 2x + 7 by its degree and its number of terms.", given: { a: 4, b: -2, c: 7 }, check: "return P(given.a, 0, given.b, given.c).name();", answer: "cubic trinomial" }), "ok");
  assert.match(run({ words: "Name 4x^3 - 2x + 7 by its degree and its number of terms.", given: { a: 4, b: -2, c: 7 }, check: "return P(given.a, 0, given.b, given.c).name();", answer: "quartic binomial" }), /The pack states quartic binomial but check gives cubic trinomial/);
  assert.match(value('return P(1, 2).name("fr");').error, /name takes "en" or "es"/);
});
test("a derivative is taken in one letter of several, and every antiderivative ends in + C", () => {
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(2).mul(y).add(y.pow(3)).derivative("y");'), "x^2 + 3y^2");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(2).mul(y).add(y.pow(3)).derivative("x");'), "2xy");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.pow(2).mul(y).antiderivative("x");'), "\\frac{1}{3}x^3y");
  // The slope of a curve given by an equation: −F_x / F_y.
  assert.equal(worked('var x = P("x"), y = P("y"), f = x.pow(2).add(y.pow(2)).sub(25); return f.derivative("x").neg().div(f.derivative("y"));'), "\\frac{-x}{y}");
  assert.equal(worked('var x = P("x"), y = P("y"), f = x.pow(2).add(y.pow(2)).sub(25); return f.derivative("x").neg().div(f.derivative("y")).at({ x: 3, y: 4 });'), "-3/4");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.div(y).derivative("y");'), "\\frac{-x}{y^2}");
  assert.match(value('var x = P("x"), y = P("y"); return x.mul(y).derivative();').error, /This has the letters x and y: say which one to take the derivative in, as \.derivative\("x"\)/);
  assert.equal(worked("return P(3, 0, 0, -2, 5).derivative();"), "12x^3 - 2");
  assert.equal(worked("return P(7).derivative();"), "0");
  assert.equal(worked("return P(3, -4, 5).integral(1, 3);"), "20");
  assert.equal(worked("return P(3, -4, 5).integral();"), "x^3 - 2x^2 + 5x + C");
  assert.equal(worked("return P(0).integral();"), "C");
  assert.match(value("return P(3, -4, 5).integral(1);").error, /integral takes both ends/);
  const family = { words: "Integrate 3x^2 - 4x + 5.", given: { a: 3, b: -4, c: 5 }, check: "return P(given.a, given.b, given.c).integral();" };
  mathStates(family,
    [["x^3 - 2x^2 + 5x + C", "math"], "x^3-2x^2+5x+C", ["C + x^3 - 2x^2 + 5x", "math"], ["x^3 - 2x^2 + C + 5x", "math"], ["5x - 2x^2 + x^3 + c", "math"], ["x^3 - 2x^2 + 5x + K", "math"]],
    [["x^3 - 2x^2 + 5x", "math"], ["x^3 - 2x^2 + 5x + 2C", "math"], ["x^3 - 2x^2 + 5x + C + C", "math"], ["x^3 - 2x^2 + 5x - C", "math"], ["x^3 - 2x^2 + 5x + D", "math"],
      ["x^3 - 2x^2 + 4x + C", "math"], ["3x^2 - 4x + 5 + C", "math"], ["x^3 - 2x^2 + 5x + 1 + C", "math"]]);
  mathStates({ words: "Integrate x^2.", given: { n: 2 }, check: 'return P("x").pow(given.n).integral();' },
    [["\\frac{x^3}{3} + C", "math"], ["\\frac{1}{3}x^3 + C", "math"], ["\\dfrac{x^3}{3} + C", "math"], "x^3/3 + C"], [["\\frac{x^3}{2} + C", "math"], ["x^3 + C", "math"]]);
});
test("where a polynomial turns, and the vertex of a quadratic", () => {
  assert.equal(worked("return P(1, 0, -3, 0).turningPoints();"), "(-1, 2), (1, -2)");
  assert.equal(worked("return P(1, 0, -3, 0).maxima();"), "(-1, 2)");
  assert.equal(worked("return P(1, 0, -3, 0).minima();"), "(1, -2)");
  assert.equal(worked("return P(1, 0, -3, 0).inflections();"), "(0, 0)");
  assert.equal(worked("return P(1, 0, -2, 0, 0).turningPoints();"), "(-1, -1), (0, 0), (1, -1)");
  assert.equal(worked("return P(1, 0, -2, 0, 0).maxima();"), "(0, 0)");
  assert.equal(worked("return P(1, 1, -1, 0).turningPoints();"), "(-1, 1), \\left(\\frac{1}{3}, -\\frac{5}{27}\\right)");
  // A flat place the curve passes straight through is no turning point, and x^4 turns where its slope touches zero three times.
  assert.equal(worked("return P(1, 0, 0, 0).turningPoints().length;"), "0");
  assert.equal(worked("return P(1, 0, 0, 0).inflections();"), "(0, 0)");
  assert.equal(worked("return P(1, 0, 0, 0, 0).minima();"), "(0, 0)");
  assert.equal(worked("return P(1, 0, 0, 0, 0).inflections().length;"), "0");
  // Turning points with a root in them stay exact.
  assert.equal(worked("return P(1, 0, -6, 0).turningPoints();"), "(-\\sqrt{2}, 4\\sqrt{2}), (\\sqrt{2}, -4\\sqrt{2})");
  assert.equal(worked("return P(2, -12, 19).vertex();"), "(3, 1)");
  assert.equal(worked("return P(2, -12, 19).vertexForm();"), "2(x - 3)^2 + 1");
  assert.equal(worked("return P(-1, -4, 0).vertexForm();"), "-(x + 2)^2 + 4");
  assert.equal(worked("return P(-2, 6, 1).vertexForm();"), "-2\\left(x - \\frac{3}{2}\\right)^2 + \\frac{11}{2}");
  assert.equal(worked("return P(1, 0, -5).vertexForm();"), "x^2 - 5");
  assert.equal(worked("return P(1, 6, 9).vertexForm();"), "(x + 3)^2");
  assert.match(value("return P(1, 2, 3, 4).vertexForm();").error, /vertexForm is for a quadratic/);
  const vertex = { words: "Write 2x^2 - 12x + 19 in vertex form.", given: { a: 2, b: -12, c: 19 }, check: "return P(given.a, given.b, given.c).vertexForm();" };
  mathStates(vertex, [["2(x - 3)^2 + 1", "math"], ["1 + 2(x - 3)^2", "math"], ["2(x-3)^{2}+1", "math"], ["2\\left(x - 3\\right)^2 + 1", "math"]],
    [["2x^2 - 12x + 19", "math"], ["2(x^2 - 6x) + 19", "math"], ["2(x - 3)^2 + 2", "math"], ["2(x + 3)^2 + 1", "math"], ["2(x - 3)(x - 3) + 1", "math"], ["2(x - 3)^2 + 0 + 1", "math"], ["1 \\cdot 2(x - 3)^2 + 1", "math"]]);
  mathStates({ words: "Write -2x^2 + 6x + 1 in vertex form.", given: { a: -2, b: 6, c: 1 }, check: "return P(given.a, given.b, given.c).vertexForm();" },
    [["-2\\left(x - \\frac{3}{2}\\right)^2 + \\frac{11}{2}", "math"], ["-2(x - 1.5)^2 + 5.5", "math"], ["\\frac{11}{2} - 2\\left(x - \\frac{3}{2}\\right)^2", "math"]], [["-2(x + 1.5)^2 + 5.5", "math"]]);
});
test("limits, asymptotes and holes of one polynomial over another", () => {
  const f = "P(1, 0, -3, 2).div(P(1, -1, -1, 1))";   // (x − 1)^2 (x + 2) over (x − 1)^2 (x + 1)
  assert.equal(worked(`return limit(${f}, 1);`), "3/2");
  assert.equal(worked(`return limit(${f}, 0);`), "2");
  assert.equal(worked(`return limit(${f}, -1);`), "does not exist");
  assert.equal(worked(`return limit(${f}, -1, "+");`), "\\infty");
  assert.equal(worked(`return limit(${f}, -1, "-");`), "-\\infty");
  assert.equal(worked(`return limit(${f}, Infinity);`), "1");
  assert.equal(worked("return limit(P(2, 1).div(P(1, -3)), Infinity);"), "2");
  assert.equal(worked("return limit(P(2, 1).div(P(1, -3)), -Infinity);"), "2");
  assert.equal(worked("return limit(P(1, 0).div(P(1, 0, 1)), Infinity);"), "0");
  assert.equal(worked("return limit(P(1, 0, 1).div(P(1, -3)), Infinity);"), "\\infty");
  assert.equal(worked("return limit(P(1, 0, 1).div(P(1, -3)), -Infinity);"), "-\\infty");
  assert.equal(worked("return limit(P(1).div(P(1, 0, 0)), 0);"), "\\infty");
  assert.equal(worked("return limit(P(-1).div(P(1, 0, 0)), 0);"), "-\\infty");
  assert.equal(worked("return limit(P(1, 2, 3), 2);"), "11");
  assert.equal(worked("return limit(P(-1, 0, 0, 0), -Infinity);"), "\\infty");
  assert.equal(worked("return limit(P(1, 0, -2).div(P(1, 0)), root(2));"), "0");
  assert.match(value("return limit(Math.sin, 0);").error, /limit takes a polynomial, or one over another/);
  assert.match(value(`return limit(${f}, 1, "up");`).error, /limit takes a side as "\+" or "-"/);
  const side = { words: "As x comes to -1 from the right, (x^3 - 3x + 2)/(x^3 - x^2 - x + 1).", given: { a: -3, b: 2, c: -1 }, check: 'return limit(P(1, 0, given.a, given.b).div(P(1, -1, -1, 1)), given.c, "+");' };
  mathStates(side, [["\\infty", "math"], "∞", ["+\\infty", "math"], "infinity"], [["-\\infty", "math"], "does not exist", "0"]);
  states({ ...side, check: "return limit(P(1, 0, given.a, given.b).div(P(1, -1, -1, 1)), given.c);" }, ["does not exist", "DNE", "Does not exist."], [["\\infty", "math"], "1"]);
  assert.equal(worked("return asymptotes(P(2, 1).div(P(1, -3)));"), "x = 3, y = 2");
  assert.equal(worked("return asymptotes(P(1, 0, 1).div(P(1, -1)));"), "x = 1, y = x + 1");
  assert.equal(worked("return asymptotes(P(1).div(P(1, 0, -4)));"), "x = -2, x = 2, y = 0");
  assert.equal(worked("return asymptotes(P(1, 0, 0, 0).div(P(1, -1)));"), "x = 1");
  assert.equal(worked("return asymptotes(P(1, 0, 1).div(P(1, 0, 4)));"), "y = 1");
  mathStates({ words: "(2x + 1)/(x - 3)", given: { a: 2, b: 1, c: 3 }, check: "return asymptotes(P(given.a, given.b).div(P(1, -given.c)));" },
    [["x = 3, y = 2", "math"], ["y = 2, x = 3", "math"]], [["x = 3", "math"], ["x = -3, y = 2", "math"], ["x = 3, y = 1", "math"]]);
  assert.equal(worked("return holes(P(1, 0, -1), P(1, -1));"), "(1, 2)");
  assert.equal(worked("return holes(P(1, 0, -3, 2), P(1, -1, -1, 1));"), "\\left(1, \\frac{3}{2}\\right)");
  assert.equal(worked("return holes(P(1, -1).mul(P(1, 2)), P(1, -1).mul(P(1, 2)).mul(P(1, 5)));"), "\\left(-2, \\frac{1}{3}\\right), \\left(1, \\frac{1}{6}\\right)");
  // Where the bottom is still zero after cancelling, it is an asymptote and no hole.
  assert.equal(worked("return holes(P(1, -1), P(1, -2, 1)).length;"), "0");
  assert.equal(worked("return holes(P(1, 1), P(1, -1)).length;"), "0");
  assert.match(value("return holes(P(1, 0, -1).div(P(1, -1)), 1);").error, /holes takes the top and the bottom as they are written/);
});
test("the rule of a sequence is found from its terms", () => {
  assert.equal(worked("return nthTerm([3, 7, 11, 15]);"), "4n - 1");
  assert.equal(worked("return nthTerm([2, 6, 12, 20, 30]);"), "n^2 + n");
  assert.equal(worked("return nthTerm([2, 10, 30, 68, 130]);"), "n^3 + n");
  assert.equal(worked("return nthTerm([1, 4, 9, 16], 0);"), "n^2 + 2n + 1");
  assert.equal(worked("return nthTerm([F(1, 2), 1, F(3, 2), 2]);"), "\\frac{1}{2}n");
  assert.equal(worked("return nthTerm([5, 5, 5]);"), "5");
  assert.equal(worked("return nthTerm([2, 6, 12, 20, 30]).at(10);"), "110");
  // Terms that show no rule are refused: any five numbers fit a polynomial of degree 4. (1, 2, 4, 8, 16 are each
  // the one before times 2, which is a rule with n in a power: see functions.test.mjs.)
  assert.match(value("return nthTerm([1, 1, 2, 3, 5, 8]);").error, /these 6 terms do not show a polynomial rule/);
  assert.match(value("return nthTerm([1, 4, 9]);").error, /these 3 terms do not show a polynomial rule/);
  assert.match(value("return nthTerm([1, 4]);").error, /three or more/);
  mathStates({ words: "2, 10, 30, 68, 130", given: { terms: [2, 10, 30, 68, 130] }, check: "return nthTerm(given.terms);" }, [["n^3 + n", "math"], ["n + n^3", "math"]], [["n^3 - n", "math"], ["n^3 + n + 0", "math"]]);
});
test("factorials and ways of choosing with a letter in them", () => {
  assert.equal(worked('var n = P("n"); return factorial(n.add(2)).div(factorial(n));'), "n^2 + 3n + 2");
  assert.equal(worked('var n = P("n"); return factorial(n).div(factorial(n.sub(1)));'), "n");
  assert.equal(worked('var n = P("n"); return factorial(n.sub(1)).div(factorial(n.add(1)));'), "\\frac{1}{n^2 + n}");
  assert.equal(worked('var n = P("n"); return factorial(n.mul(2)).div(factorial(n.mul(2).sub(2)));'), "4n^2 - 2n");
  assert.equal(worked('return choose(P("n"), 2);'), "\\frac{1}{2}n^2 - \\frac{1}{2}n");
  assert.equal(worked('return arrange(P("n"), 3);'), "n^3 - 3n^2 + 2n");
  assert.equal(worked('return choose(P("n"), 2).at(10);'), "45");
  assert.equal(worked("return factorial(5);"), "120");
  assert.equal(worked("return choose(6, 2);"), "15");
  assert.match(value('var n = P("n"); return factorial(n.mul(2)).div(factorial(n));').error, /a factorial with a letter in it divides by another that is a whole number of steps away/);
  assert.match(value('return factorial(P("n")).div(2);').error, /a factorial with a letter in it divides by another/);
  mathStates({ words: "Simplify (n + 2)!/n!.", given: { up: 2 }, check: 'var n = P("n"); return factorial(n.add(given.up)).div(factorial(n));' }, [["n^2 + 3n + 2", "math"], ["2 + 3n + n^2", "math"]], [["n^2 + 2n", "math"], ["(n + 2)(n + 1)", "math"]]);
  mathStates({ words: "The handshakes among n people.", given: { each: 2 }, check: 'return choose(P("n"), given.each).anyForm();' }, [["\\frac{n(n - 1)}{2}", "math"], ["\\frac{n^2 - n}{2}", "math"]], [["\\frac{n(n + 1)}{2}", "math"]]);
});
test("a polynomial is stated with its terms in any order and its fractions either way", () => {
  const line = { words: "6x - 5", given: { m: 6, b: -5 }, check: "return P(given.m, given.b);" };
  mathStates(line, [["6x - 5", "math"], "6x - 5", ["-5 + 6x", "math"], "6x-5", ["6 \\cdot x - 5", "math"]],
    [["6(x - 2) + 7", "math"], ["6x + -5", "math"], ["6x + (-5)", "math"], ["1 \\cdot 6x - 5", "math"], ["3 \\cdot 2x - 5", "math"], ["5x + x - 5", "math"], ["6x - 5 + 0", "math"], ["6x - 4", "math"], ["6x^1 - 5", "math"], ["\\frac{12x - 10}{2}", "math"], ["-(5 - 6x)", "math"]]);
  const third = { words: "(x + 5)/3", given: { a: 5, b: 3 }, check: "return P(1, given.a).div(given.b);" };
  mathStates(third, [["\\frac{x + 5}{3}", "math"], ["\\frac{1}{3}x + \\frac{5}{3}", "math"], ["\\frac{x}{3} + \\frac{5}{3}", "math"], "(x + 5)/3", ["\\frac{5 + x}{3}", "math"], "x/3 + 5/3"],
    [["\\frac{2x + 10}{6}", "math"], ["\\frac{1}{3}(x + 5)", "math"], ["\\frac{x + 4}{3}", "math"], ["\\frac{2x}{6} + \\frac{5}{3}", "math"]]);
  mathStates({ words: "x/2", given: { b: 2 }, check: 'return P("x").div(given.b);' }, [["\\frac{x}{2}", "math"], ["\\frac{1}{2}x", "math"], "0.5x", "x/2"], [["\\frac{2x}{4}", "math"], ["\\frac{1x}{2}", "math"], "2x"]);
  // A decimal in front of a letter is the number it is.
  mathStates({ words: "2.5 a game, and 10", given: { rate: 2.5, start: 10 }, check: "return P(F(String(given.rate)), given.start);" }, ["2.5x + 10", ["\\frac{5}{2}x + 10", "math"], "10 + 2.5x", "2.50x + 10"], ["2.4x + 10", "2.5x + 1"]);
  const several = { words: "(x + y)^2 with 2", given: { n: 2 }, check: 'return P("x").add(P("y")).pow(given.n);' };
  mathStates(several, [["x^2 + 2xy + y^2", "math"], ["y^2 + 2yx + x^2", "math"], ["x^2 + y^2 + 2xy", "math"]], [["(x + y)^2", "math"], ["x^2 + xy + xy + y^2", "math"], ["x^2 + y^2", "math"]]);
  mathStates({ words: "8x^3 - xy", given: { a: 8 }, check: 'var x = P("x"), y = P("y"); return x.pow(3).mul(given.a).sub(x.mul(y));' }, [["8x^3 - xy", "math"], ["-xy + 8x^3", "math"], ["-yx + 8x^3", "math"]], [["xy + 8x^3", "math"], ["8x^3 + -xy", "math"]]);
  // The difference quotient of 3x^2 − 5x + 1, and what it comes to when h is 0.
  const quotient = { words: "3x^2 - 5x + 1", given: { a: 3, b: -5, c: 1 }, check: 'var x = P("x"), h = P("h"), f = P(given.a, given.b, given.c); return f.at({ x: x.add(h) }).sub(f).div(h);' };
  mathStates(quotient, [["6x + 3h - 5", "math"], ["3h + 6x - 5", "math"]], [["6x - 5", "math"]]);
  mathStates({ ...quotient, check: quotient.check.replace("div(h);", "div(h).at({ h: 0 });") }, [["6x - 5", "math"]], [["6x + 3h - 5", "math"]]);
  assert.match(run({ ...line, answer: "6(x - 2) + 7", show_as: "math" }), /The pack states 6\(x - 2\) \+ 7 but check gives 6x - 5/);
  // A polynomial with no letter left is its number, and nothing is 0.
  mathStates({ words: "5", given: { n: 5 }, check: "return P(given.n);" }, ["5", "5.0"], ["6"]);
  mathStates({ words: "x - x with 1", given: { n: 1 }, check: 'return P("x").mul(given.n).sub(P("x"));' }, ["0"], ["x"]);
});
test("a form can be asked for by name, built by hand and proved, or left open", () => {
  const line = { words: "6x - 5", given: { m: 6, b: -5 }, check: "return P(given.m, given.b).standard();" };
  mathStates(line, [["6x - 5", "math"]], [["-5 + 6x", "math"], ["6(x - 2) + 7", "math"]]);
  mathStates({ words: "x^2 + 3 - 2x^3 with 1, 3, 2", given: { a: 1, b: 3, c: 2 }, check: 'var x = P("x"); return x.pow(2).mul(given.a).add(given.b).sub(x.pow(3).mul(given.c)).standard();' },
    [["-2x^3 + x^2 + 3", "math"]], [["x^2 + 3 - 2x^3", "math"], ["3 + x^2 - 2x^3", "math"]]);
  mathStates({ ...line, check: "return P(given.m, given.b).anyForm();" }, [["6(x - 2) + 7", "math"], ["6x - 5", "math"], ["-5 + 6x", "math"], ["3(2x - 1) - 2", "math"]], [["6x - 4", "math"], ["6(x - 2) + 8", "math"]]);
  // A form put together by hand is handed back only when it comes to the polynomial worked out.
  const built = { words: "The 2nd term is 7 and each term is 6 more.", given: { at: 2, term: 7, step: 6 }, check: 'var n = P("n"), rule = n.sub(given.at).mul(given.step).add(given.term); return rule.as(Sum(Product(given.step, Difference("n", given.at)), given.term));' };
  mathStates(built, [["6(n - 2) + 7", "math"], ["7 + 6(n - 2)", "math"]], [["6n - 5", "math"], ["6(n - 2) + 8", "math"]]);
  assert.match(value('return P(6, -5).as(Sum(Product(6, Difference("x", 2)), 8));').error, /is not 6x - 5 written another way: it comes to 6x - 4/);
  assert.match(value('return P(6, -5).as("6(x - 2) + 7");').error, /as takes a form put together with Sum, Product, Power, Difference and Quotient/);
  // Negative powers: the fraction is the answer, and with anyForm() the power may be stated.
  assert.equal(worked('return P("x").pow(-3);'), "\\frac{1}{x^3}");
  assert.equal(worked('return P("x").pow(2).div(P("x").pow(5));'), "\\frac{1}{x^3}");
  mathStates({ words: "x^2 / x^5", given: { a: 2, b: 5 }, check: 'return P("x").pow(given.a - given.b);' }, [["\\frac{1}{x^3}", "math"]], [["x^{-3}", "math"], ["\\frac{1}{x^2}", "math"]]);
  mathStates({ words: "x^2 / x^5", given: { a: 2, b: 5 }, check: 'return P("x").pow(given.a - given.b).anyForm();' }, [["\\frac{1}{x^3}", "math"], ["x^{-3}", "math"]], [["x^{-2}", "math"]]);
  // A number with a root in it, too: the form is left open only when the check says so.
  mathStates({ words: "5 over the root of 74", given: { a: 5, b: 74 }, check: "return F(given.a).div(root(given.b)).anyForm();" }, [["\\frac{5}{\\sqrt{74}}", "math"], ["\\frac{5\\sqrt{74}}{74}", "math"]], [["\\frac{5}{\\sqrt{75}}", "math"]]);
  mathStates({ words: "5 over the root of 74", given: { a: 5, b: 74 }, check: "return F(given.a).div(root(given.b));" }, [["\\frac{5\\sqrt{74}}{74}", "math"]], [["\\frac{5}{\\sqrt{74}}", "math"]]);
});
test("division, the rule of a sequence and a stated polynomial hold on polynomials made at random", () => {
  let state = 2026;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const int = (low, high) => low + Math.floor(rnd() * (high - low + 1));
  const poly = (degree) => "P(" + Array.from({ length: degree + 1 }, (_, i) => (i ? (rnd() < 0.8 ? int(-6, 6) : `F(${int(-9, 9)}, ${int(2, 5)})`) : [1, 2, 3, -1, -2][int(0, 4)])).join(", ") + ")";
  for (let i = 0; i < 80; i++) {
    // What goes in times the divisor, and what is left, come back to what was divided, and what is left is of lower degree.
    const p = poly(int(1, 6)), d = poly(int(1, 3));
    assert.equal(worked(`var p = ${p}, d = ${d}, r = P(p.remainder(d)); return [P(p.quotient(d)).mul(d).add(r).sub(p), F(!r.letters().length || r.degree() < d.degree() ? 1 : 0)];`), "0, 1", p + " by " + d);
    const whole = value(`return ${p}.dividedBy(${d});`).value, other = value(`return ${p}.add(1).dividedBy(${d});`).value;
    assert.equal(K.same(K.tex(whole), whole, "math"), true, K.tex(whole));
    assert.equal(K.same(K.tex(other), whole, "math"), false, K.tex(other) + " for " + K.tex(whole));
    // A rule is found again from its own terms, one more of them than its degree needs.
    const degree = int(0, 4), first = int(0, 2), rule = poly(degree);
    assert.equal(worked(`var p = P(${rule}.at({ x: P("n") })), terms = []; for (var k = 0; k < ${Math.max(3, degree + 2)}; k++) { terms.push(p.at(k + ${first})); } return P(nthTerm(terms, ${first})).sub(p);`), "0", rule);
    // A factoring reads back with its brackets in another order and the terms in each the other way round, and not
    // with a bracket changed or one written twice where its power goes.
    const counts = new Map();
    for (let k = int(2, 4); k > 0; k--) { const root = int(-5, 5); counts.set(root, (counts.get(root) || 0) + 1); }
    const front = [1, 2, -1, 3, -4][int(0, 4)], zeros = [...counts.keys()];
    const product = value(`return ${zeros.map((root) => `P(1, ${-root}).pow(${counts.get(root)})`).join(".mul(")}${")".repeat(zeros.length - 1)}.mul(${front}).factored();`).value;
    const bracket = (root, power) => (root === 0 ? "x" : root > 0 ? `(-${root} + x)` : `(${-root} + x)`) + (power > 1 ? `^${power}` : "");
    const written = (list) => (front === 1 ? "" : front === -1 ? "-" : front) + list.slice().reverse().map((root) => bracket(root, counts.get(root))).join("");
    assert.equal(K.same(written(zeros), product, "math"), true, written(zeros) + " for " + K.tex(product));
    const moved = zeros.slice(); moved[0] += 11; counts.set(moved[0], counts.get(zeros[0]));
    assert.equal(K.same(written(moved), product, "math"), false, written(moved) + " for " + K.tex(product));
    const twice = zeros.find((root) => counts.get(root) > 1);
    if (twice !== undefined) {
      const apart = written(zeros).replace(bracket(twice, counts.get(twice)), bracket(twice, 1).repeat(counts.get(twice)));
      assert.equal(K.same(apart, product, "math"), false, apart + " for " + K.tex(product));
    }
    // A polynomial reads back with its terms turned round, and not with one of them changed.
    const made = value(`return ${poly(int(1, 5))}.mul(P("y").add(${int(1, 4)}));`).value, terms = K.tex(made).replace(/ - /g, " + -").split(" + ");
    if (terms.length < 2) { continue; }
    const turned = terms.slice().reverse().join(" + ").replace(/ \+ -/g, " - ");
    assert.equal(K.same(turned, made, "math"), true, turned + " for " + K.tex(made));
    assert.equal(K.same(turned + " + y", made, "math"), false, turned + " + y");
    assert.equal(K.same(terms.slice(1).join(" + ").replace(/ \+ -/g, " - "), made, "math"), false, "a term dropped from " + K.tex(made));
  }
});
test("plain arithmetic on an expression with a letter is refused, where it used to go on with nothing", () => {
  // A loop that counts up to a letter ran no times and handed back 1 for n!.
  assert.match(value('var n = P("n"), out = F(1); for (var k = 1; k <= n; k++) { out = out.mul(k); } return out;').error, /n has a letter in it, so \*, -, \/ and < cannot work with it, and a loop cannot count up to it\..*factorial\(n\) for n!/);
  assert.match(value('var x = P("x"); return x.add(1) * 2;').error, /x \+ 1 has a letter in it/);
  assert.match(value('var x = P("x"); return x.pow(2).div(x.add(1)) - 1;').error, /\\frac\{x\^2\}\{x \+ 1\} has a letter in it/);
  // Joined to text it is written out, and one with no letter left is its number, as before.
  assert.equal(value('var x = P("x"); return "y = " + x.mul(2).add(1);').value, "y = 2x + 1");
  assert.equal(worked("return F(P(5) * 2);"), "10");
  // A factorial with a letter says what it can do, and a decimal typed bare says how to write it.
  assert.match(value('var n = P("n"); return F(3).mul(factorial(n));').error, /n! cannot be multiplied out while it has a letter in it\. Divide it by another factorial first/);
  assert.equal(worked('var n = P("n"); return factorial(n).div(factorial(n.add(1))).mul(3);'), "\\frac{3}{n + 1}");
  assert.match(value("return P(given.rate, given.fee);", { rate: 2.5, fee: 10 }).error, /2\.5 is not a whole number\. Use F\(top, bottom\) for a fraction\. A decimal goes in quotes, F\("2\.5"\), and so does one in a given: rate = "2\.5"\./);
  assert.match(value("return F(0.1 + 0.2);").error, /0\.30000000000000004 is not a whole number\. Use F\(top, bottom\) for a fraction\.$/);
  mathStates({ words: "It costs $10 plus $2.50 a game. Write the cost of x games.", given: { rate: "2.50", fee: 10 }, check: "return P(given.rate, given.fee);" },
    [["2.5x + 10", "math"], ["2.50x + 10", "math"], ["10 + 2.5x", "math"], ["\\frac{5}{2}x + 10", "math"]], [["2.5x + 1", "math"], ["25x + 10", "math"]]);
  // What the check gives is said in decimals where the pack states them, and a kept value prints in them when asked.
  const game = { id: "p", level: "practice", text: { en: "It costs $10 plus $2.50 a game. Write the cost of x games." }, show_as: "math", given: { rate: "2.50", fee: 10 } };
  const off = K.checkProblem({ ...game, answer: "2.5x + 1", check: "return P(given.rate, given.fee);" });
  assert.match(off.notes.join(" "), /The pack states 2\.5x \+ 1 but check gives 2\.5x \+ 10\./);
  assert.match(K.checkProblem({ ...game, answer: "\\frac{5}{2}x + 1", check: "return P(given.rate, given.fee);" }).notes.join(" "), /but check gives \\frac\{5\}\{2\}x \+ 10\./);
  const kept = K.checkProblem({ ...game, answer: "y = 2.5x + 10", check: 'var line = Equation("y", P(given.rate, given.fee)); keep("line", line, "decimal"); keep("plain", line); return line;',
    trap: 'return Equation("y", P(given.fee, given.rate));' });
  assert.equal(kept.ok, true, kept.notes.join(" "));
  assert.equal(kept.kept.line.tex, "y = 2.5x + 10");
  assert.equal(kept.kept.plain.tex, "y = \\frac{5}{2}x + 10");
  assert.equal(kept.trap, "y = 10x + 2.5");
  assert.equal(worked('return P(F(-5, 4), F(1, 3), F(-1, 8)).tex("decimal");'), "-1.25x^2 + \\frac{1}{3}x - 0.125");
});
test("a sum over a counting letter is a formula in its last end, or a number", () => {
  assert.equal(worked('return sigma(P("i"), "i", 1, P("n")).factored();'), "\\frac{1}{2}n(n + 1)");
  assert.equal(worked('return sigma(P("i").pow(2), "i", 1, P("n")).factored();'), "\\frac{1}{6}n(n + 1)(2n + 1)");
  assert.equal(worked('return sigma(P("i").mul(2).sub(1), "i", 1, P("n"));'), "n^2");
  assert.equal(worked('return sigma(P("k"), "k", 0, P("n").sub(1));'), "\\frac{1}{2}n^2 - \\frac{1}{2}n");
  assert.equal(worked('return sigma(P("k").mul(3).add(2), "k", 1, 20);'), "670");
  assert.equal(worked('return sigma(5, "k", 1, 10);'), "50");
  assert.equal(worked('return sigma(P("i"), "i", 3, 2);'), "0");
  // The terms of a Riemann sum have n under a fraction: the sum is one fraction in n, and its limit the area.
  const riemann = 'var i = P("i"), n = P("n"), sum = sigma(i.mul(2).div(n).add(1).pow(2).mul(2).div(n), "i", 1, n);';
  assert.equal(worked(riemann + " return sum;"), "\\frac{26n^2 + 24n + 4}{3n^2}");
  assert.equal(worked(riemann + " return limit(sum, Infinity);"), "26/3");
  assert.equal(worked(riemann + " return [limit(sum, Infinity), P(1, 0, 0).integral(1, 3)];"), "26/3, 26/3");
  // Each sum is the one a loop adds up, whatever the power and the ends.
  for (let k = 0; k <= 6; k++) {
    for (let low = -2; low <= 3; low++) {
      for (let high = low - 1; high <= low + 6; high++) {
        let sum = 0n;
        for (let i = low; i <= high; i++) { sum += 3n * BigInt(i) ** BigInt(k) - BigInt(i) + 2n; }
        const found = value(`return sigma(P("i").pow(${k}).mul(3).sub(P("i")).add(2), "i", ${low}, ${high});`).value;
        assert.equal(found.n, sum, `the sum of 3i^${k} - i + 2 from ${low} to ${high}`);
        assert.equal(found.d, 1n);
      }
    }
  }
  // What it does not add up, and ends that are not whole numbers or are the wrong way round.
  assert.match(value('return sigma(F(1).div(P("i")), "i", 1, P("n"));').error, /sigma adds up a polynomial in i, and \\frac\{1\}\{i\} has i under a fraction\./);
  assert.match(value('return sigma(P("i"), "i", 1, F(5, 2));').error, /sigma counts in whole numbers, and its last end is \\frac\{5\}\{2\}\./);
  assert.match(value('return sigma(P("i"), "i", 5, 2);').error, /the last end, 2, is before the first, 5\./);
  assert.match(value('return sigma(P("i"), "i", 1, P("i"));').error, /the last end cannot have the counting letter i in it\./);
  assert.match(value('return sigma(P("i"));').error, /sigma takes what is added, its counting letter and the two ends/);
});
test("an equation takes a name with a mark on it: a derivative, a fitted value, dy over dx", () => {
  const same = (code, right, wrong) => {
    const made = value(code).value;
    for (const text of right) { assert.equal(K.same(text, made, "math"), true, text + " for " + K.tex(made)); }
    for (const text of wrong) { assert.equal(K.same(text, made, "math"), false, text + " for " + K.tex(made)); }
  };
  same(`return Equation("f'(x)", P(6, -5));`, ["f'(x) = 6x - 5", "f′(x) = 6x - 5", "f'(x) = -5 + 6x"], ["f(x) = 6x - 5", "f''(x) = 6x - 5", "f'(x) = 6x + 5"]);
  same(`return Equation("y'", P(6, -5));`, ["y' = 6x - 5"], ["y = 6x - 5"]);
  same(`return Equation("f''(x)", P(6));`, ["f''(x) = 6"], ["f'(x) = 6"]);
  same(`return Equation("\\\\hat{y}", P(F("5.31"), F("56.73")));`, ["\\hat{y} = 5.31x + 56.73", "ŷ = 5.31x + 56.73", "\\hat{y} = 56.73 + 5.31x"], ["y = 5.31x + 56.73", "\\hat{y} = 5.3x + 56.73"]);
  assert.equal(worked(`return Equation("ŷ", P(2, 1));`), "\\hat{y} = 2x + 1");
  const slope = `var x = P("x"), y = P("y"), f = x.pow(2).add(y.pow(2)); return Equation("dy/dx", f.derivative("x").neg().div(f.derivative("y")));`;
  assert.equal(worked(slope), "\\frac{dy}{dx} = \\frac{-x}{y}");
  same(slope, ["\\frac{dy}{dx} = -\\frac{x}{y}", "dy/dx = -x/y", "\\dfrac{dy}{dx} = \\dfrac{-x}{y}"], ["\\frac{dy}{dx} = \\frac{x}{y}", "\\frac{dx}{dy} = -\\frac{x}{y}"]);
  // A plain letter on the left is still a letter of the equation, and a name that is none of these is refused.
  same(`return Equation("d", P("t").mul(60));`, ["d = 60t", "d/t = 60"], ["d = 6t"]);
  assert.match(value(`return Equation("hat", 12);`).error, /Equation takes a number, and "hat" is not one\./);
});
test("a letter given no value stays, and one can be given an expression", () => {
  assert.equal(worked('var x = P("x"), y = P("y"); return x.mul(y).add(y).at({ y: 3 });'), "3x + 3");
  assert.equal(worked('var x = P("x"), y = P("y"); return x.mul(y).add(y).at({ x: 2, y: 3 });'), "9");
  assert.equal(worked('var x = P("x"); return P(1, 0, 1).at({ x: x.add(1) });'), "x^2 + 2x + 2");
  assert.equal(worked('var x = P("x"), h = P("h"); return F(1).div(x).at({ x: x.add(h) }).sub(F(1).div(x)).div(h).at({ h: 0 });'), "\\frac{-1}{x^2}");
  assert.match(value('var x = P("x"), y = P("y"); return x.mul(y).at(2);').error, /give each a value/);
});

/* ---------- numbers left as they are written ---------- */

test("a sum or a product left unworked matches by how it is put together", () => {
  const spread = { words: "2 8 7", given: { a: 2, b: 8, c: 7 }, check: "return Product(given.a, Sum(given.b, given.c));" };
  states(spread, [["2 \\times (8 + 7)", "math"], "(7 + 8) × 2", "2(8 + 7)", "2 * (8 + 7)"], ["30", "2 × 8 + 7", "2 × 8 + 2 × 7"]);
  states({ words: "n 4", given: { k: 4 }, check: 'return Quotient("n", given.k);' }, ["n ÷ 4", "n/4", ["\\frac{n}{4}", "math"]], ["4 ÷ n"]);
  states({ words: "2 5", given: { a: 2, b: 5 }, check: 'return Sum(Product(given.a, "n"), given.b);' }, ["2n + 5", "5 + 2n", "5 + n × 2"], ["2n - 5", "2 + 5n"]);
  assert.equal(value("return Product(2, Sum(8, 7)).value();").value.toString(), "30");
});
test("a power, the prime factors of a number and its expanded form", () => {
  states({ words: "10 × 10 × 10", given: { base: 10, times: 3 }, check: "return Power(given.base, given.times);" }, [["10^3", "math"], ["10^{3}", "math"]], ["1000", ["3^{10}", "math"]]);
  const factored = { words: "360", given: { n: 360 }, check: "return primes(given.n);" };
  states(factored, [["2^3 \\cdot 3^2 \\cdot 5", "math"], ["2^{3} \\times 3^{2} \\times 5", "math"], ["5 × 3^2 × 2^3", "math"]], [["2^3 × 3 × 15", "math"], "360"]);
  states({ ...factored, check: "return primes(given.n).repeated();" }, ["2 × 2 × 2 × 3 × 3 × 5"], [["2^3 × 3^2 × 5", "math"]]);
  assert.deepEqual(value("return primes(84).list();").value.items.map(String), ["2", "2", "3", "7"]);
  const places = { words: "3,425", given: { n: 3425 }, check: "return expanded(given.n);" };
  states(places, ["3,000 + 400 + 20 + 5", "3000 + 400 + 20 + 5", "5 + 20 + 400 + 3000"], ["3,425", "3000 + 425"]);
  states({ ...places, check: "return expanded(given.n).places();" }, ["3 × 1,000 + 4 × 100 + 2 × 10 + 5 × 1"], ["3,000 + 400 + 20 + 5"]);
  assert.equal(worked('return expanded("3.45");'), "3 + 0.4 + 0.05");
});

/* ---------- answers in a set order ---------- */

test("answers in order match in that order only, each by its value", () => {
  const ordered = { words: "1/4, 0.3, 2/5", given: { all: ["2/5", "1/4", "0.3"] }, check: "return Ordered(given.all.map(function (x) { return F(x); }).sort(function (a, b) { return a.cmp(b); }));" };
  states(ordered, ["1/4, 0.3, 2/5", "0.25, 0.3, 0.4", "1/4, 3/10, 2/5"], ["0.3, 1/4, 2/5", "1/4, 0.3"]);
});

/* ---------- times, amounts and remainders ---------- */

const HIKE = { words: "Starts 11:35 a.m., lasts 95 minutes", given: { start: "11:35 a.m.", lasts: 95 }, check: "return Time(given.start).add(given.lasts);" };

test("a time of day matches however a.m. and p.m. are written", () => {
  states(HIKE, ["1:10 p.m.", "1:10 PM", "1:10pm", "1:10 p. m.", "13:10"], ["1:10 a.m.", "1:10", "1:20 p.m."]);
  states({ words: "3:45, 20 minutes", given: { at: "3:45", more: 20 }, check: "return Time(given.at).add(given.more);" }, ["4:05"], ["4:05 p.m.", "4:5"]);
  assert.equal(worked('return Time("9:50 a.m.").until("1:15 p.m.");'), "205");
  assert.equal(worked('return Time("11:50 p.m.").add(1, "h");'), "12:50 a.m.");
  assert.equal(worked('return Time(8, 5, "a.m.").sub(20);'), "7:45 a.m.");
  assert.match(value('return Time("25:00");').error, /Time takes a time as it is written/);
});
test("a time written in a check is a number of the problem like any other", () => {
  assert.equal(run({ words: "Starts 11:35 a.m., lasts 95 minutes", check: 'return Time("11:35 a.m.").add(95);', answer: "1:10 p.m." }), "ok");
  assert.equal(run({ words: "Starts 11:35 a.m., lasts 95 minutes", check: 'return Time("11:40 a.m.").add(95);', answer: "1:15 p.m." }), "look");
});
test("an amount in units is converted and matches in any of the unit's names", () => {
  const elapsed = { words: "9:50 a.m. to 1:15 p.m.", given: { a: "9:50 a.m.", b: "1:15 p.m." }, check: 'return Amount(Time(given.a).until(given.b), "min").as("h", "min");' };
  states(elapsed, ["3 h 25 min", "3 hours 25 minutes", "3 hr, 25 min", "3 horas y 25 minutos", "3 hours and 25 minutes"], ["205 min", "3 h 35 min", "3 min 25 h"]);
  assert.equal(worked('return Amount(41, "in").as("ft", "in");'), "3 ft 5 in");
  assert.equal(worked('return Amount(5, "ft", 3, "in").to("in");'), "63");
  assert.equal(worked('return Amount(2, "gal").to("c");'), "32");
  assert.equal(worked('return Amount(2, "lb", 5, "oz").add(Amount(12, "oz"));'), "3 lb 1 oz");
  assert.equal(worked('return Amount("1.5", "km").to("m");'), "1500");
  assert.equal(worked('return Amount(120, "min").as("h", "min");'), "2 h");
  assert.match(value('return Amount(5, "ft").to("kg");').error, /does not measure length/);
  assert.match(value('return Amount(5, "cubits");').error, /does not know the unit "cubits"/);
});
test("a division with a remainder", () => {
  const shared = { words: "23 ÷ 3", given: { a: 23, b: 3 }, check: "return divide(given.a, given.b);" };
  states(shared, ["7 R 2", "7 R2", "7 r 2", "7 remainder 2", "7 R. 2"], ["7 R 3", "8 R 2", "7"]);
  states({ ...shared, given: { a: 24, b: 3 } }, ["8", "8 R 0"], ["8 R 1"]);
  assert.equal(worked("return divide(23, 3).remainder;"), "2");
  assert.equal(worked("return divide(-7, 2).quotient;"), "-4");
});

/* ---------- ratios, groups, matrices and logic ---------- */

test("a ratio matches part by part, however its sign is written", () => {
  const pets = { words: "12 and 20", given: { a: 12, b: 20 }, check: "return Ratio(given.a, given.b).simplest();" };
  states(pets, ["3:5", "3 : 5", "3 to 5", "3/5"], ["12:20", "5:3", "6:10"]);
  states({ ...pets, check: "return Ratio(given.a, given.b);" }, ["12:20"], ["3:5"]);
  assert.equal(worked("return Ratio(8, 12, 20).simplest();"), "2:3:5");
  assert.equal(worked('return Ratio("1/2", "3/4").simplest();'), "2:3");
  assert.equal(worked("return Ordered(Ratio(3, 5).share(40));"), "15, 25");
});
test("things sorted into groups match in any order, the groups and what is in them", () => {
  const sorted = { words: "2, 3, 4, 5, 6", given: { all: [2, 3, 4, 5, 6] },
    check: "var prime = function (n) { return range(2, n).every(function (k) { return mod(n, k) > 0; }); }; return Groups({ primes: given.all.filter(prime), composites: given.all.filter(function (n) { return !prime(n); }) });" };
  states(sorted, ["primes: 2, 3, 5; composites: 4, 6", "composites 6, 4; primes 5, 3, 2", "Primes (2, 3, 5); Composites (4, 6)"], ["primes: 2, 3; composites: 4, 5, 6", "primes: 2, 3, 5"]);
  const classes = { words: "1 to 9, by 3", given: { last: 9, by: 3 }, check: "return Groups(range(given.by).map(function (k) { return range(1, given.last + 1).filter(function (x) { return mod(x, given.by) === k; }); }));" };
  states(classes, ["1, 4, 7; 2, 5, 8; 3, 6, 9", "3, 6, 9; 1, 4, 7; 2, 5, 8", "{3, 6, 9}, {7, 4, 1}, {2, 5, 8}"], ["1, 4; 2, 5, 8; 3, 6, 9, 7"]);
});
test("a matrix is worked exactly and matches entry by entry", () => {
  const inverse = { words: "[[2, 2], [3, 4]]", given: { a: 2, b: 2, c: 3, d: 4 }, check: "return Matrix([[given.a, given.b], [given.c, given.d]]).inverse();" };
  states(inverse, [["\\begin{bmatrix} 2 & -1 \\\\ -\\frac{3}{2} & 1 \\end{bmatrix}", "math"], ["\\begin{bmatrix}2&-1\\\\-1.5&1\\end{bmatrix}", "math"],
    ["\\begin{pmatrix} 2 & -1 \\\\ -3/2 & 1 \\end{pmatrix}", "math"], "[[2, -1], [-3/2, 1]]"], ["[[2, -1], [3/2, 1]]", "[[2, -1, -3/2, 1]]"]);
  assert.equal(worked("return Matrix([[2, 2], [3, 4]]).det();"), "2");
  assert.equal(worked("return Matrix([[1, 2], [3, 4]]).mul(Matrix([[0, 1], [1, 0]]));"), "\\begin{bmatrix} 2 & 1 \\\\ 4 & 3 \\end{bmatrix}");
  assert.equal(worked("return Matrix([[1, 2, 3], [4, 5, 6]]).transpose().entry(3, 2);"), "6");
  assert.equal(worked("return Matrix([[2, 0, 1], [1, 3, 2], [1, 1, 2]]).det();"), "6");
  assert.match(value("return Matrix([[1, 2], [2, 4]]).inverse();").error, /has no inverse/);
});
test("equations of the first degree are solved, and the corners of a region are found", () => {
  assert.equal(worked("return Point(solve([[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]]));"), "(1, 2, 3)");
  assert.match(value("return solve([[1, 1, 2], [2, 2, 4]]);").error, /no single solution/);
  const rows = '[[1, 1, "<=", 10], [1, 2, "<=", 14], [1, 0, ">=", 0], [0, 1, ">=", 0]]';
  assert.equal(worked(`return corners(${rows});`), "(0, 0), (0, 7), (6, 4), (10, 0)");
  assert.equal(worked(`var value = function (p) { return p.x.mul(3).add(p.y.mul(4)); }, best = greatest(corners(${rows}), value); return [value(best), best];`), "34, (6, 4)");
  assert.equal(worked("return least([5, 3, 8]);"), "3");
});
test("a statement in logic matches by how it is put together, whatever its signs", () => {
  const rule = { words: "p → q", given: { said: "p -> q" }, check: "return Logic(given.said).contrapositive();" };
  states(rule, [["\\lnot q \\to \\lnot p", "math"], ["\\neg q \\rightarrow \\neg p", "math"], "~q -> ~p", "¬q → ¬p", "not q -> not p"], ["q → p", "~p -> ~q", "p → q"]);
  assert.match(run({ words: "p → q", check: 'return Logic("~q -> ~p");', answer: "~q -> ~p" }), /only writes the answer down/);
  assert.equal(worked('return Logic("p -> q").converse();'), "q \\to p");
  assert.equal(worked('return Logic("p -> q").inverse();'), "\\lnot p \\to \\lnot q");
  assert.equal(worked('return Logic("p and (q or r)").not();'), "\\lnot (p \\land (q \\lor r))");
  states({ words: "p and q", given: { said: "p and q" }, check: "return Logic(given.said).not();" }, [["\\lnot (q \\land p)", "math"], "~(p & q)"], ["~p & ~q"]);
  const table = { words: "p → q", given: { said: "p -> q" }, check: "return Logic(given.said).table();" };
  states(table, ["T, F, T, T", "t, f, t, t"], ["T, T, F, T", "T, F, T"]);
  assert.equal(value('return Logic("~(p & q)").equivalent("~p | ~q") ? 1 : 0;').value.toString(), "1");
  assert.equal(value('return Logic("p | ~p").always() ? 1 : 0;').value.toString(), "1");
});

/* ---------- number forms ---------- */

test("scientific notation is a form a number is stated and printed in", () => {
  const product = { words: "(3.2 × 10^4)(5 × 10^3)", given: { a: "3.2 × 10^4", b: "5 × 10^3" }, check: "return F(given.a).mul(given.b);" };
  states(product, ["1.6 × 10^8", "1.6 x 10^8", ["1.6 \\times 10^{8}", "math"], ["1.6 \\times 10^8", "math"], "160,000,000"], ["1.6 × 10^7", "16 × 10^8"]);
  assert.equal(K.formOf({ answer: "1.6 \\times 10^{8}", show_as: "math" }), "scientific");
  // A check written before this form, which spells the notation out as text, is confirmed as it was.
  assert.equal(run({ ...product, check: 'var m = F(given.a).mul(given.b), e = 0; while (m.ge(10)) { m = m.div(10); e += 1; } return m.toNumber() + " \\\\times 10^{" + e + "}";', answer: "1.6 \\times 10^{8}", show_as: "math" }), "ok");
  assert.equal(K.show(F(160000000), "scientific"), "1.6 × 10^8");
  assert.equal(K.tex(F(143, 2000000000), "scientific"), "7.15 \\times 10^{-8}");
  assert.equal(K.show(F("1204000000000000000000000"), "scientific"), "1.204 × 10^24");
  assert.equal(K.show(F(16, 1), "scientific"), "1.6 × 10^1");
  assert.throws(() => K.show(F(1, 3), "scientific"), /no exact decimal form/);
  assert.equal(worked("return scientific(F(4500000)).power;"), "6");
  assert.equal(worked('return scientific("0.00045").mantissa;'), "9/2");
  // A given in scientific notation is typeset where it stands.
  assert.equal(K.fill("Multiply {given.a} by 2.", { given: { a: "3.2 × 10^4" } }), "Multiply \\(3.2 \\times 10^{4}\\) by 2.");
});
test("a repeating decimal is read from its bar and printed with one", () => {
  const eleventh = { words: "3/11", given: { top: 3, bottom: 11 }, check: "return F(given.top, given.bottom);" };
  states(eleventh, ["0.\\overline{27}", "0.(27)", "0.2\\overline{72}", "3/11"], ["0.\\overline{28}", "0.27"]);
  assert.equal(K.formOf({ answer: "0.\\overline{27}" }), "repeating");
  assert.equal(K.tex(F(1, 6), "repeating"), "0.1\\overline{6}");
  assert.equal(K.tex(F(-7, 3), "repeating"), "-2.\\overline{3}");
  assert.equal(K.show(F(1, 4), "repeating"), "0.25");
  assert.ok(K.parseAnswer(K.show(F(3, 11), "repeating")).eq(F(3, 11)));
  assert.throws(() => K.show(F(1, 3), "decimal"), /show_as = "repeating"/);
});
test("a percent that does not end as a decimal is written with a fraction", () => {
  states({ words: "1/3", given: { top: 1, bottom: 3 }, check: "return F(given.top, given.bottom);" }, ["33 1/3%", "1/3"], ["33%", "33.3%"]);
  assert.equal(K.show(F(1, 3), "percent"), "33 1/3%");
  assert.equal(K.tex(F(1, 3), "percent"), "33\\frac{1}{3}\\%");
  assert.equal(K.show(F(1, 8), "percent"), "12.5%");
});
test("a number matches however it is written, and a sum that only comes to it does not", () => {
  const half = { words: "2 4", given: { a: 2, b: 4 }, check: "return F(given.a, given.b);" };
  states(half, ["1/2", "0.5", "50%", ["\\frac{1}{2}", "math"]], ["0.6"]);
  assert.match(run({ ...half, answer: "1/4 + 1/4" }), /The pack states/);
  assert.match(run({ words: "10 3", given: { a: 10, b: 3 }, check: "return F(given.a).pow(given.b);", answer: "10^3", show_as: "math" }), /The pack states 10\^3 but check gives 1,?000/);
});
test("a numeral in another base stays the text it is", () => {
  const binary = { words: "45 in base 2", given: { n: 45 }, check: "return given.n.toString(2);" };
  assert.equal(run({ ...binary, answer: "101101", show_as: "text" }), "ok");
  assert.match(run({ ...binary, answer: "101101" }), /add show_as = "text"/);
  assert.match(run({ words: "6, four bits", given: { n: 6, wide: 4 }, check: "return given.n.toString(2).padStart(given.wide, '0');", answer: "110", show_as: "text" }), /The pack states 110 but check gives 0110/);
});

/* ---------- words and Roman numerals ---------- */

test("a number in words, in English and Spanish, and back", () => {
  states({ words: "325", given: { n: 325 }, check: "return words(given.n);" }, ["three hundred twenty-five", "Three hundred and twenty five"], ["three hundred fifty-two", "325"]);
  states({ words: "325", given: { n: 325 }, check: 'return words(given.n, "es");' }, ["trescientos veinticinco"], ["trescientos veinte"]);
  const said = (n, language) => worked(`return words(${JSON.stringify(n)}${language ? ', "' + language + '"' : ""});`);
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
  assert.equal(worked('return number("forty-six");'), "46");
  assert.equal(worked('return number("two thousand three hundred and five");'), "2305");
  assert.equal(worked('return number("trescientos veinticinco");'), "325");
  assert.equal(worked('return number("dos mil millones");'), "2,000,000,000");
  assert.match(value('return number("forty-something");').error, /cannot read/);
  assert.equal(worked('return words(3) + " apples";'), "three apples");
});
test("ordinals and Roman numerals", () => {
  for (const [n, word] of [[1, "first"], [2, "second"], [3, "third"], [5, "fifth"], [12, "twelfth"], [20, "twentieth"], [21, "twenty-first"], [100, "one hundredth"]]) {
    assert.equal(worked(`return ordinal(${n});`), word);
  }
  assert.equal(worked('return ordinal(3, "es");'), "tercero");
  assert.equal(worked('return ordinal(21, "es");'), "vigésimo primero");
  for (const [n, numeral] of [[4, "IV"], [9, "IX"], [44, "XLIV"], [1994, "MCMXCIV"], [3999, "MMMCMXCIX"]]) {
    assert.equal(worked(`return roman(${n});`), numeral);
    assert.equal(worked(`return roman("${numeral}");`), K.show(F(n)));
  }
  assert.match(value('return roman("IIII");').error, /not a Roman numeral written the usual way/);
  assert.match(value("return roman(4000);").error, /from 1 to 3,999/);
});

/* ---------- statistics ---------- */

test("the measures of a set of data are exact", () => {
  const times = "[9, 72, 105, 64, 8]", scores = "[2, 4, 4, 4, 5, 5, 7, 9]";
  assert.equal(worked(`return Data(${times}).median();`), "64");
  assert.equal(worked(`return Data(${times}).mean();`), "258/5");
  assert.equal(worked(`return Data(${times}).range();`), "97");
  assert.equal(worked(`return Data(${scores}).mode();`), "4");
  assert.equal(worked("return Data([1, 1, 2, 2, 3]).mode();"), "1, 2");
  assert.match(value("return Data([1, 2, 3]).mode();").error, /empty list/);
  assert.equal(worked(`return Data(${scores}).mad();`), "3/2");
  assert.equal(worked(`return Data(${scores}).variance("population");`), "4");
  assert.equal(worked(`return Data(${scores}).sd("population");`), "2");
  assert.equal(worked(`return rounded(Data(${scores}).sd("sample"), 0.01);`), "107/50");
  assert.match(value(`return Data(${scores}).sd();`).error, /"sample" divides by one less than the count, and "population" by the count/);
  assert.equal(worked('return Data(["2.5", "3.5"]).mean();'), "3");
  assert.equal(worked("return Data([4, 4, 4]).frequency(4);"), "3");
  assert.match(value("return Data([1, 2, 3]);").error, /Return one of its measures/);
});
test("quartiles are the medians of the halves, the middle value left out unless asked", () => {
  const data = "[2, 4, 5, 6, 7, 8, 9, 10, 12]";
  assert.equal(worked(`return Data(${data}).q1();`), "9/2");
  assert.equal(worked(`return Data(${data}).q3();`), "19/2");
  assert.equal(worked(`return Data(${data}).iqr();`), "5");
  assert.equal(worked(`return Data(${data}).iqr("inclusive");`), "4");
  assert.equal(worked(`return Ordered(Data(${data}).five());`), "2, 9/2, 7, 19/2, 12");
  assert.equal(worked("return Data([12, 40, 42, 45, 47, 50, 95]).outliers();"), "12, 95");
});
test("the line of best fit and how strongly two sets go together", () => {
  assert.equal(worked("return Data([0, 2, 4, 6]).line([2, 5, 8, 11]).equation();"), "y = \\frac{3}{2}x + 2");
  assert.equal(worked("return Data([1, 2, 3, 4]).line([2, 4, 5, 8]).slope;"), "19/10");
  assert.equal(worked("return Data([1, 2, 3, 4]).line([2, 4, 5, 8]).at(10);"), "19");
  assert.equal(worked("return rounded(Data([1, 2, 3, 4]).r([2, 4, 5, 8]), 0.001);"), "981/1000");
  assert.equal(worked("return Data([1, 2, 3]).r([2, 4, 6]);"), "1");
  assert.equal(worked("return Data([1, 2, 3, 4]).line([2, 4, 5, 9]).equation(0.1);"), "y = \\frac{11}{5}x - \\frac{1}{2}");
  assert.equal(run({ words: "x: 1, 2, 3, 4; y: 2, 4, 5, 9", given: { x: [1, 2, 3, 4], y: [2, 4, 5, 9] }, check: "return Data(given.x).line(given.y).equation();", answer: "y = 2.2x - 0.5", show_as: "math" }), "ok");
});
test("sort() with nothing in its brackets is refused, since it orders numbers as words", () => {
  const median = { words: "9, 72, 105, 64, 8", given: { times: [9, 72, 105, 64, 8] }, answer: "72" };
  assert.match(run({ ...median, check: "var d = given.times.slice().sort(); return d[(d.length - 1) / 2];" }), /sort\(\) with nothing in its brackets, which orders numbers as words/);
  assert.equal(run({ ...median, answer: "64", check: "var d = given.times.slice().sort(function (a, b) { return a - b; }); return d[(d.length - 1) / 2];" }), "ok");
});

/* ---------- counting ---------- */

test("factorials, arrangements and choices are exact however large", () => {
  assert.equal(worked("return choose(30, 15);"), "155,117,520");
  assert.equal(worked("return arrange(8, 3);"), "336");
  assert.equal(worked("return factorial(25);"), "15,511,210,043,330,985,984,000,000");
  assert.equal(worked("return factorial(0);"), "1");
  assert.match(value("return choose(3, 5);").error, /only 3 things to choose from/);
  assert.equal(worked("return binomial(4, F(1, 2)).exactly(2);"), "3/8");
  assert.equal(worked("return binomial(4, F(1, 2)).atLeast(3);"), "5/16");
  assert.equal(worked('return binomial(10, "0.3").mean();'), "3");
  assert.equal(worked("return binomial(3, 1).exactly(3);"), "1");
});

/* ---------- whole parts, rounding up and down, what is left over ---------- */

test("whole parts and remainders are taken exactly", () => {
  assert.equal(worked("return floor(F(7, 2));"), "3");
  assert.equal(worked("return ceil(F(7, 2));"), "4");
  assert.equal(worked("return floor(F(-7, 2));"), "-4");
  assert.equal(worked('return floor(F("0.70").div("0.10"));'), "7");
  assert.equal(worked("return F(22, 7).floor().add(F(22, 7).ceil());"), "7");
  assert.equal(worked("return mod(-17, 5);"), "3");
  assert.equal(worked("return mod(17, 5) + 1;"), "3");
  assert.equal(worked('return mod("7.5", 2);'), "3/2");
  assert.equal(worked("return floor(root(50));"), "7");
  assert.equal(worked('return rounded(F("23.41"), 0.1, "up");'), "47/2");
  assert.equal(worked('return rounded(F("23.49"), 0.1, "down");'), "117/5");
  assert.equal(worked('return rounded(PI, 0.01, "down");'), "157/50");
  assert.match(value('return rounded(2, 1, "sideways");').error, /"up" or "down"/);
});
test("a decimal the computer worked out is not floored when it is too near a whole number to call", () => {
  const stamps = { words: "Stamps cost $0.10. How many for $0.70?", given: { each: "0.10", have: "0.70" } };
  assert.equal(run({ ...stamps, check: "return floor(F(given.have).div(given.each));", answer: "7" }), "ok");
  assert.match(run({ ...stamps, check: "return Math.floor(given.have / given.each);", answer: "6" }), /Math.floor\(6.999999999999999\).*too near 7/);
  assert.match(run({ ...stamps, check: "return floor(given.have / given.each);", answer: "6" }), /too near 7 for a decimal the computer worked out/);
  assert.match(value("return Math.round(0.285 * 100);").error, /too near the middle of 28 and 29/);
  // A half is refused whichever way it would fall: Math.round takes -2.5 to -2, where rounding as a class does gives -3.
  assert.match(value("return Math.round(-2.5);").error, /too near the middle of -3 and -2.*rounded\(F\("0.285"\).mul\(100\)\)/);
  assert.equal(worked('return rounded(F("-2.5"));'), "-3");
  assert.equal(worked("return Math.floor(7 / 2) + Math.ceil(7 / 2) + Math.round(2.4) + Math.trunc(-2.5) + Math.max(1, 2) + Math.abs(-1);"), "10");
  assert.match(value('return rounded(0.7 / 0.1, 1, "down");').error, /too near 7/);
});

/* ---------- areas under the curves of statistics ---------- */

test("normal, t and chi-square areas agree with the printed tables", () => {
  const to = (code, step) => K.show(value(`return rounded(${code}, ${step});`).value, "decimal");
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
  assert.match(value("return normal().below(1.23);").error, /not exact.*rounded/);
  assert.match(value("return normal();").error, /Return an area under it, rounded/);
  assert.match(value("return normal(0, 0);").error, /standard deviation above 0/);
});

/* ---------- zeros, areas and turning points ---------- */

test("zeros, areas and turning points are found to be rounded", () => {
  assert.equal(worked("return zeros(P(1, 0, -3, 1), -3, 3).map(function (x) { return rounded(x, 0.01); });"), "-47/25, 7/20, 153/100");
  assert.equal(worked("return rounded(zero(function (x) { return x * x - 2; }, 0, 2), 0.0001);"), "7071/5000");
  assert.match(value("return zero(function (x) { return x * x + 1; }, 0, 2);").error, /above zero at both 0 and 2/);
  assert.equal(worked("return rounded(integral(function (x) { return Math.exp(-x * x); }, 0, 1), 0.001);"), "747/1000");
  assert.equal(worked("return rounded(integral(function (x) { return Math.sin(x); }, 0, Math.PI), 0.000001);"), "2");
  assert.equal(worked("var low = minimum(P(1, -4, 7), 0, 5); return Point(rounded(low.at, 0.01), rounded(low.value, 0.01));"), "(2, 3)");
  assert.equal(worked("return rounded(maximum(function (x) { return x * (10 - x); }, 0, 10).value, 0.01);"), "25");
  assert.equal(worked("return rounded(derivative(function (x) { return x * x * x; }, 2), 0.0001);"), "12");
  assert.equal(worked("return P(1, 0, -3).derivative();"), "2x");
  assert.equal(worked("return P(3, 0, 0).integral(0, 2);"), "8");
  assert.equal(worked("return P(3, 0, 0).antiderivative();"), "x^3");
  // A loan of 10,000 repaid with 36 payments of 305: the yearly rate.
  assert.equal(worked("var i = zero(function (i) { return 305 * (1 - Math.pow(1 + i, -36)) / i - 10000; }, 0.0001, 1); return rounded(i * 12, 0.0001);"), "617/10000");
});

/* ---------- the methods of discrete mathematics ---------- */

const PATHS = '["AB 30", "AC 45", "BC 10", "BD 60", "CD 40", "DE 25", "CE 70"]';

test("a network gives its shortest tree, its shortest way and its fewest colours", () => {
  assert.equal(worked(`return Network(${PATHS}).tree().weight;`), "105");
  assert.equal(worked(`return SetOf(Network(${PATHS}).tree().roads);`), "\\{\\text{AB}, \\text{BC}, \\text{CD}, \\text{DE}\\}");
  assert.equal(worked(`return Network(${PATHS}).shortest("A", "D").length;`), "80");
  assert.equal(worked(`return Ordered(Network(${PATHS}).shortest("A", "D").path);`), "A, B, C, D");
  assert.equal(worked(`return Network(${PATHS}).colors();`), "3");
  assert.equal(worked(`return Network(${PATHS}).degree("C");`), "4");
  assert.equal(worked(`return Network(${PATHS}).odd();`), "B, D");
  assert.equal(worked(`return Network(${PATHS}).total();`), "280");
  assert.equal(worked(`return Network(${PATHS}).vertices().length;`), "5");
  // A road is written "AB 4", "A-B 4", as two words, or as a row, and with no number it counts as 1.
  assert.equal(worked('return Network(["Ana-Ben 2.5", ["Ben", "Cal", "1/2"], "Cal Dee 3"]).tree().weight;'), "6");
  assert.equal(worked('return Network(["AB", "BC", "CD", "DA", "AC", "BD"]).colors();'), "4");
  assert.equal(worked('return Network(["AB", "BC", "CD", "DE", "EA"]).colors();'), "3");
  assert.equal(worked('return Network(["AB", "BC", "CD", "DA"]).odd().length;'), "0");
  assert.equal(worked('return Network(["AB", "CD"]).connected() ? 1 : 0;'), "0");
});
test("a network refuses to name one tree or one way where two are as short", () => {
  assert.equal(worked('return Network(["AB 1", "BC 1", "AC 1"]).tree().weight;'), "2");
  assert.match(value('return Network(["AB 1", "BC 1", "AC 1"]).tree().roads;').error, /More than one tree is the shortest/);
  assert.equal(worked('return Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").length;'), "2");
  assert.match(value('return Network(["AB 1", "BC 1", "AD 1", "DC 1"]).shortest("A", "C").path;').error, /More than one way from A to C is the shortest/);
  assert.match(value('return Network(["AB", "CD"]).tree().weight;').error, /not all joined up/);
  assert.match(value('return Network(["AB", "CD"]).shortest("A", "D").length;').error, /no way leads from A to D/);
  assert.match(value('return Network(["AB 4"]).degree("Z");').error, /no place named "Z". Its places are A, B/);
  assert.match(value('return Network(["AB 4"]);').error, /returned a network/);
  assert.match(value('return Network(["ABC 4"]);').error, /each as its two ends and then its length/);
});
test("a network a check writes out itself is numbers the problem does not state", () => {
  const asked = { words: "Paths in meters: AB 30, AC 45, BC 10, BD 60, CD 40, DE 25, CE 70.", answer: "80" };
  const given = { paths: ["AB 30", "AC 45", "BC 10", "BD 60", "CD 40", "DE 25", "CE 70"] };
  assert.equal(run({ ...asked, given, check: 'return Network(given.paths).shortest("A", "D").length;' }), "ok");
  assert.equal(run({ ...asked, words: "Find the shortest way from A to D.", check: `return Network(${PATHS}).shortest("A", "D").length;` }), "look");
  // A number in other quoted words, such as a message, is not one the answer is worked out from.
  assert.equal(run({ words: "Count the 3 bells.", given: { bells: 3 }, check: 'if (given.bells < 1) { throw new Error("expected 5 or more"); } return given.bells;', answer: "3" }), "ok");
});
test("jobs that wait on other jobs give the least time and the chain that sets it", () => {
  const jobs = 'Schedule(["A 3", "B 2 A", "C 4 A", "D 1 B C", "E 2 D"])';
  assert.equal(worked(`return ${jobs}.length();`), "10");
  assert.equal(worked(`return Ordered(${jobs}.critical());`), "A, C, D, E");
  assert.equal(worked(`var s = ${jobs}; return Ordered(s.start("D"), s.finish("D"), s.late("B"), s.slack("B"), s.slack("C"));`), "7, 8, 5, 2, 0");
  assert.match(value('return Schedule(["A 3", "B 4 A", "C 4 A", "D 1 B C"]).critical();').error, /More than one chain of jobs is the longest/);
  assert.equal(worked('return Schedule(["A 3", "B 4 A", "C 4 A", "D 1 B C"]).length();'), "8");
  assert.match(value('return Schedule(["A 3 B", "B 2 A"]).length();').error, /wait on each other in a ring: A, B, A/);
  assert.match(value('return Schedule(["A 3 Z"]).length();').error, /waits on Z, which is not one of the jobs/);
  assert.match(value('return Schedule(["A 3", "A 2"]).length();').error, /given twice/);
});
test("sizes are packed into bins the ways a class learns", () => {
  const sizes = "[4, 8, 1, 4, 2, 1]";
  assert.equal(worked(`return Groups(packed(${sizes}, 10));`), "4, 1, 4, 1; 8, 2");
  assert.equal(worked(`return packed(${sizes}, 10, "next").length;`), "3");
  assert.equal(worked(`return Groups(packed(${sizes}, 10, "best"));`), "4, 4, 2; 8, 1, 1");
  assert.equal(worked(`return Groups(packed(${sizes}, 10, "worst"));`), "4, 1, 4, 1; 8, 2");
  assert.equal(worked('return Groups(packed([7, 6, 5, 4, 4, 3, 2, 2], 10, "decreasing"));'), "7, 3; 6, 4; 5, 4; 2, 2");
  assert.equal(worked('return packed([7, 6, 5, 4, 4, 3, 2, 2], 10, "first-fit decreasing").length;'), "4");
  assert.equal(worked('return packed(["2.5", "1.5", "2"], 4).length;'), "2");
  assert.match(value("return packed([11], 10).length;").error, /11 does not go into a bin that holds 10/);
  assert.match(value('return packed([1], 10, "tidy").length;').error, /packed takes the sizes/);
});
test("seats are shared by each of the five methods", () => {
  // 10,000 people and 20 seats, so 500 people to a seat: fair shares of 14.54, 2.46, 1.64 and 1.36.
  const people = "[7270, 1230, 820, 680]";
  assert.equal(worked(`return apportion(${people}, 20, "hamilton");`), "15, 2, 2, 1");
  assert.equal(worked(`return apportion(${people}, 20, "jefferson");`), "16, 2, 1, 1");          // 454 people to a seat, rounded down
  assert.equal(worked(`return apportion(${people}, 20, "adams");`), "13, 3, 2, 2");              // 560 to a seat, rounded up
  assert.equal(worked(`return apportion(${people}, 20, "webster");`), "15, 2, 2, 1");
  assert.equal(worked(`return apportion(${people}, 20, "huntington-hill");`), "14, 3, 2, 1");    // 502 to a seat, rounded at the geometric mean
  assert.match(value("return apportion([5, 5], 3, \"hamilton\");").error, /tie for the last seat/);
  assert.match(value("return apportion([5, 5], 3, \"webster\");").error, /tie for the last seat/);
  assert.match(value("return apportion([5, 5, 5], 2, \"adams\");").error, /fewer seats than that/);
  assert.match(value("return apportion([5, 5], 3);").error, /The methods are hamilton, jefferson, adams, webster and huntington-hill/);
  states({ words: "520, 310, 170; 12 seats", given: { people: [520, 310, 170], seats: 12 }, check: 'return apportion(given.people, given.seats, "hamilton");' }, ["6, 4, 2"], ["4, 6, 2", "6, 4"]);
});
test("a vote is counted by each method, and a tie names no winner", () => {
  const votes = 'Election(["9 ACBD", "7 BCDA", "6 DCBA", "5 CDBA"])';
  assert.equal(worked(`return ${votes}.plurality();`), "A");
  assert.equal(worked(`return ${votes}.borda();`), "C");
  assert.equal(worked(`return ${votes}.runoff();`), "D");
  assert.equal(worked(`return ${votes}.pairwise();`), "C");
  assert.equal(worked(`return ${votes}.condorcet();`), "C");
  assert.equal(worked(`var e = ${votes}; return Ordered(e.total(), e.majority(), e.first("A"), e.points("C"), e.points("C", 0), e.prefer("C", "B"));`), "27, 14, 9, 86, 59, 20");
  assert.equal(worked('return Election(["3 Ana > Ben > Cal", "2 Ben, Cal, Ana"]).plurality();'), "Ana");
  assert.equal(worked('return Election([[3, "Ana", "Ben"], [2, "Ben", "Ana"]]).plurality();'), "Ana");
  assert.match(value('return Election(["3 AB", "3 BA"]).plurality();').error, /A and B tie, so this method names no winner/);
  assert.match(value('return Election(["3 ABC", "3 BCA", "3 CAB"]).condorcet();').error, /no candidate beats each of the others/);
  assert.match(value('return Election(["3 ABC", "3 BCA", "3 CAB"]).runoff();').error, /tie for the fewest first places/);
  assert.match(value('return Election(["3 ABC", "3 BA"]).plurality();').error, /every ballot puts all the candidates in order/);
  assert.match(value('return Election(["3 ABC"]);').error, /returned an election/);
  // Candidates no one puts first go out together, and the count goes on.
  assert.equal(worked('return Election(["4 ABCDE", "3 BACDE", "2 CBADE"]).runoff();'), "B");
});
test("power in a weighted vote is shared out by both indexes", () => {
  assert.equal(worked('return power([4, 3, 2, 1], 6, "banzhaf");'), "5/12, 1/4, 1/4, 1/12");
  assert.equal(worked('return power([4, 3, 2, 1], 6, "shapley");'), "5/12, 1/4, 1/4, 1/12");
  assert.equal(worked('return power([3, 2, 1], 4, "banzhaf");'), "3/5, 1/5, 1/5");
  assert.equal(worked('return power([3, 2, 1], 4, "shapley-shubik");'), "2/3, 1/6, 1/6");
  assert.equal(worked('return power([5, 3, 2], 10, "banzhaf");'), "1/3, 1/3, 1/3");
  assert.equal(worked('return power([6, 3, 2], 6, "banzhaf");'), "1, 0, 0");
  assert.match(value('return power([3, 2, 1], 9, "banzhaf");').error, /do not reach the quota/);
  assert.match(value("return power([3, 2, 1], 4);").error, /power takes the weights, the quota and the index/);
});

/* ---------- a number written into an answer a check builds ---------- */

test("a check can write a number the way the key prints it", () => {
  assert.equal(worked('return "y = " + show(F("0.3").div(3), "decimal") + "x";'), "y = 0.1x");
  assert.equal(worked('return show(F("52%"), "percent") + " ± " + show(F("3.1%"), "percent");'), "52% ± 3.1%");
  assert.equal(worked("return tex(F(5, 3));"), "\\frac{5}{3}");
  assert.equal(worked("return F(5, 3).tex() + F(1, 4).show('decimal');"), "\\frac{5}{3}0.25");
  assert.equal(worked('return [F(1, 4), F(3, 10), F(2, 5)].map(function (x) { return show(x, "decimal"); }).join(", ");'), "0.25, 0.3, 0.4");
  assert.equal(worked('return show(0.25, "percent");'), "25%");
  assert.match(value("return show(0.1 + 0.2);").error, /Round it first/);
});
test("text that is math matches however its signs are spelled and spaced", () => {
  // The check works out which way the sign points: one it only types is sent back to be looked at.
  const built = { words: "5", given: { n: 5 }, check: 'return "x " + (given.n > 0 ? "\\\\ge " : "\\\\le ") + given.n;', show_as: "math" };
  states(built, ["x \\ge 5", "x \\geq 5", "x >= 5", "x≥5"], ["x > 5"]);
  states({ words: "2 5", given: { a: 2, b: 5 }, check: 'return given.a + "^" + given.b + " \\\\cdot x";', show_as: "math" }, ["2^5 \\cdot x", "2^{5} \\times x"], ["2^6 \\cdot x"]);
});

/* ---------- facts taken as known, and numbers given as a list ---------- */

test("known() marks everything written inside its brackets", () => {
  const sphere = { words: "A sphere has radius 3.", given: { r: 3 }, answer: "36\\pi", show_as: "math" };
  assert.equal(run({ ...sphere, check: "return PI.mul(known(F(4, 3))).mul(F(given.r).pow(known(3)));" }), "ok");
  assert.equal(run({ ...sphere, check: "return PI.mul(F(4, 3)).mul(F(given.r).pow(known(3)));" }), "look");
  assert.equal(run({ words: "3x^2 - 5x + 1", given: { a: 3, b: -5, c: 1 }, check: "return given.b * given.b - known(4) * given.a * given.c;", answer: "13" }), "ok");
  // A fact marked once is known where the check writes it again, and a table of facts is marked whole.
  assert.equal(run({ words: "An hour and a half, then 2 hours", given: { h: "1 1/2", more: 2 }, check: "return F(given.h).mul(known(60)).add(given.more * 60);", answer: "210" }), "ok");
  assert.equal(run({ words: "3 nickels and 4 dimes", given: { nickels: 3, dimes: 4 }, check: "var cents = known({ nickel: 5, dime: 10 }); return given.nickels * cents.nickel + given.dimes * cents.dime;", answer: "55" }), "ok");
  // A number written after the brackets close is not marked by them.
  assert.equal(run({ words: "An hour and a half", given: { h: "1 1/2" }, check: "return F(given.h).mul(known(60)).add(7);", answer: "97" }), "look");
});
test("a problem can give a list of numbers, each of them stated", () => {
  const laps = { words: "Times: 9, 72, 105, 64, 8", given: { times: [9, 72, 105, 64, 8] }, check: "return Data(given.times).median();", answer: "64" };
  assert.equal(run(laps), "ok");
  assert.equal(K.fill("Times: {given.times} seconds.", { given: { times: [9, 72, 105, "1/2"] } }), "Times: 9, 72, 105, 1/2 seconds.");
  assert.equal(K.fill("\\({given.times}\\)", { given: { times: [9, "1/2"] } }), "\\(9, \\frac{1}{2}\\)");
  // 72 and 105 side by side are two numbers, and not 72,105.
  assert.equal(run({ ...laps, words: "Some times.", check: "return Data(given.times).max() - 105 + 105;", answer: "105" }), "ok");
  assert.equal(run({ ...laps, words: "Some times.", check: "return Data(given.times).max() - 72105 + 72105;", answer: "105" }), "look");
});

/* ---------- a root or π beside a letter ---------- */

const LETTERS = 'var x = P("x"), y = P("y"), r = P("r"), s = P("s"), h = P("h"); ';
test("a polynomial takes a root or π as the number in front of a letter", () => {
  const made = (code) => worked(LETTERS + "return " + code + ";");
  assert.equal(made("x.pow(2).mul(4).mul(PI)"), "4\\pi x^2");
  assert.equal(made("s.pow(2).mul(root(3)).div(4)"), "\\frac{\\sqrt{3}}{4}s^2");
  assert.equal(made("x.mul(root(2)).mul(3)"), "3\\sqrt{2}x");
  assert.equal(made("r.pow(3).mul(PI).mul(F(4, 3))"), "\\frac{4\\pi}{3}r^3");
  assert.equal(made("PI.mul(r.pow(2))"), "\\pi r^2");
  assert.equal(made("root(2).mul(x).add(root(8).mul(x))"), "3\\sqrt{2}x");
  // It is worked with exactly: a root times itself is a whole number again.
  assert.equal(made("x.mul(root(2)).pow(2)"), "2x^2");
  assert.equal(made("x.add(root(2)).mul(x.sub(root(2)))"), "x^2 - 2");
  assert.equal(made("x.add(root(3)).pow(2)"), "x^2 + 2\\sqrt{3}x + 3");
  assert.equal(made("r.pow(2).mul(PI).at({ r: 3 })"), "9\\pi");
  assert.equal(made("x.pow(2).mul(PI).sub(x.mul(4)).at(PI)"), "\\pi^3 - 4\\pi");
  assert.equal(made("r.pow(2).mul(PI).derivative()"), "2\\pi r");
  assert.equal(made("r.pow(3).mul(PI).mul(F(4, 3)).derivative()"), "4\\pi r^2");
  assert.equal(made("r.pow(2).mul(PI).integral(0, 3)"), "9\\pi");
  assert.equal(made("x.mul(PI).add(root(2)).degree()"), "1");
  assert.equal(made("x.mul(PI).add(root(2)).coef(1)"), "\\pi");
  assert.equal(made("x.mul(PI).add(root(2)).leading()"), "\\pi");
  // A number of several terms is written one term at a time, and each is a term of the polynomial.
  assert.equal(made("r.mul(2).add(r.mul(PI))"), "2r + \\pi r");
  assert.equal(made("r.mul(2).add(r.mul(PI)).termCount()"), "2");
  assert.equal(made("r.mul(2).add(r.mul(PI)).name()"), "linear binomial");
  assert.equal(String(K.P("x").mul(K.PI).add(K.root(2))), "\\pi x + \\sqrt{2}");
});
test("an answer with a root or π beside a letter is stated in its usual writings, and in simplest form", () => {
  const sphere = { words: "a sphere of radius r, 4/3", given: { n: 4, d: 3 }, check: 'return P("r").pow(3).mul(PI).mul(F(given.n, given.d));' };
  mathStates(sphere, [["\\frac{4\\pi}{3}r^3", "math"], ["\\frac{4}{3}\\pi r^3", "math"], ["\\frac{4\\pi r^3}{3}", "math"], ["\\frac{4}{3}πr^3", "math"]],
    [["\\frac{8\\pi r^3}{6}", "math"], ["\\frac{4}{3}r^3", "math"], ["4\\pi r^3", "math"], ["4.19r^3", "math"], ["\\frac{4\\pi}{3}r^2", "math"]]);
  const triangle = { words: "an equilateral triangle of side s, 3 and 4", given: { n: 3, d: 4 }, check: 'return P("s").pow(2).mul(root(given.n)).div(given.d);' };
  mathStates(triangle, [["\\frac{\\sqrt{3}}{4}s^2", "math"], ["\\frac{\\sqrt{3}s^2}{4}", "math"], ["\\frac{s^2\\sqrt{3}}{4}", "math"], ["\\frac{√3}{4}s^2", "math"]],
    [["\\frac{\\sqrt{3}}{4}s", "math"], ["\\frac{3}{4}s^2", "math"], ["\\frac{\\sqrt{12}}{8}s^2", "math"], ["0.43s^2", "math"]]);
  const side = { words: "3 and 18", given: { n: 18 }, check: 'return P("x").mul(root(given.n));' };
  mathStates(side, [["3\\sqrt{2}x", "math"], ["3x\\sqrt{2}", "math"], ["3√2x", "math"]], [["\\sqrt{18}x", "math"], ["3\\sqrt{2}", "math"], ["4.24x", "math"], ["3\\sqrt{3}x", "math"]]);
  const around = { words: "half a circle of radius r and its 2 radii", given: { k: 2 }, check: 'var r = P("r"); return r.mul(given.k).add(r.mul(PI));' };
  mathStates(around, [["2r + \\pi r", "math"], ["\\pi r + 2r", "math"], ["(2 + \\pi)r", "math"], ["r(\\pi + 2)", "math"]], [["2\\pi r", "math"], ["2r + \\pi", "math"], ["5.14r", "math"]]);
  const expanded = { words: "(x + √5)(x - √5), 5", given: { n: 5 }, check: 'var x = P("x"); return x.add(root(given.n)).mul(x.sub(root(given.n)));' };
  mathStates(expanded, [["x^2 - 5", "math"]], [["x^2 + 5", "math"], ["x^2 - \\sqrt{5}", "math"], ["(x + \\sqrt{5})(x - \\sqrt{5})", "math"]]);
  const square = { words: "(x + √3)^2, 3", given: { n: 3 }, check: 'return P("x").add(root(given.n)).pow(2);' };
  mathStates(square, [["x^2 + 2\\sqrt{3}x + 3", "math"], ["3 + 2\\sqrt{3}x + x^2", "math"], ["x^2 + 2x\\sqrt{3} + 3", "math"]], [["x^2 + 3", "math"], ["x^2 + \\sqrt{12}x + 3", "math"], ["x^2 + 2\\sqrt{3} + 3", "math"]]);
});
test("one polynomial over another is in lowest terms with a root or π in it", () => {
  const made = (code) => worked(LETTERS + "return " + code + ";");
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
  const height = { words: "V = πr^2h, solved for h, 2", given: { p: 2 }, check: 'var r = P("r"), h = P("h"); return Equation(P("V"), r.pow(given.p).mul(h).mul(PI)).solvedFor("h");' };
  mathStates(height, [["h = \\frac{V}{\\pi r^2}", "math"], ["\\frac{V}{\\pi r^2} = h", "math"], ["h = \\frac{V}{r^2\\pi}", "math"]],
    [["h = \\frac{V}{\\pi r}", "math"], ["h = \\frac{V}{r^2}", "math"], ["h = V\\pi r^2", "math"]]);
  const radius = { words: "C = 2πr, solved for r, 2", given: { k: 2 }, check: 'return Equation(P("C"), P("r").mul(given.k).mul(PI)).solvedFor("r");' };
  mathStates(radius, [["r = \\frac{C}{2\\pi}", "math"], ["r = \\frac{1}{2\\pi}C", "math"]], [["r = \\frac{C}{\\pi}", "math"], ["r = \\frac{C}{2}", "math"], ["r = 2\\pi C", "math"]]);
  const cleared = { words: "x over √2 y, 2", given: { n: 2 }, check: 'return P("x").div(P("y").mul(root(given.n)));' };
  mathStates(cleared, [["\\frac{\\sqrt{2}x}{2y}", "math"], ["\\frac{x\\sqrt{2}}{2y}", "math"]], [["\\frac{x}{\\sqrt{2}y}", "math"], ["\\frac{2\\sqrt{2}x}{4y}", "math"], ["\\frac{\\sqrt{2}x}{y}", "math"]]);
});
test("a number with a root or π that every term holds is factored out in front", () => {
  const made = (code) => worked(LETTERS + "return " + code + ";");
  assert.equal(made("r.pow(2).mul(PI).mul(2).add(r.mul(h).mul(PI).mul(2)).factored()"), "2\\pi r(h + r)");
  assert.equal(made('P("R").pow(2).mul(PI).sub(r.pow(2).mul(PI)).factored()'), "\\pi(R + r)(R - r)");
  assert.equal(made("r.mul(2).add(r.mul(PI)).factored()"), "(2 + \\pi)r");
  assert.equal(made("x.mul(PI).mul(2).add(4).factored()"), "2(\\pi x + 2)");
  assert.equal(made('P("a").pow(2).sub(P("b").pow(2)).mul(root(3)).div(4).factored()'), "\\frac{\\sqrt{3}}{4}(a + b)(a - b)");
  assert.equal(made('x.pow(2).mul(PI).mul(6).add(x.mul(PI).mul(9)).factored("gcf")'), "3\\pi x(2x + 3)");
  // What is left with a root or π beside a letter, and is not plainly prime, is refused.
  assert.match(value(LETTERS + "return x.pow(2).mul(PI).add(x.mul(root(2))).add(1).factored();").error,
    /Cannot factor \\pi x\^2 \+ \\sqrt\{2\}x \+ 1 completely here: it has a root or π beside a letter, and that is worked out in whole numbers and fractions\. factored\("gcf"\) takes out what its terms share\./);
  const can = { words: "2πr^2 + 2πrh, 2", given: { k: 2 }, check: 'var r = P("r"), h = P("h"); return r.pow(2).mul(PI).mul(given.k).add(r.mul(h).mul(PI).mul(given.k)).factored();' };
  mathStates(can, [["2\\pi r(h + r)", "math"], ["2\\pi r(r + h)", "math"], ["2πr(r + h)", "math"]], [["2\\pi(r^2 + rh)", "math"], ["\\pi r(2h + 2r)", "math"], ["2r(h + r)", "math"], ["2\\pi r(h - r)", "math"]]);
  const ring = { words: "πR^2 - πr^2, 2", given: { p: 2 }, check: 'return P("R").pow(given.p).mul(PI).sub(P("r").pow(given.p).mul(PI)).factored();' };
  mathStates(ring, [["\\pi(R + r)(R - r)", "math"], ["\\pi(R - r)(R + r)", "math"]], [["\\pi(R^2 - r^2)", "math"], ["(R + r)(R - r)", "math"], ["\\pi(R - r)^2", "math"]]);
});
test("the roots of a polynomial with a root or π in it are found to degree 2", () => {
  const made = (code) => worked(LETTERS + "return " + code + ";");
  assert.equal(made("x.pow(2).sub(4).mul(PI).roots()"), "-2, 2");
  assert.equal(made("x.mul(root(3)).sub(6).roots()"), "2\\sqrt{3}");
  assert.equal(made("x.pow(2).mul(root(2)).sub(x.mul(3)).add(root(2)).roots()"), "\\frac{\\sqrt{2}}{2}, \\sqrt{2}");
  assert.equal(made("r.pow(2).mul(PI).sub(50).roots()"), "\\frac{-5\\sqrt{2}}{\\sqrt{\\pi}}, \\frac{5\\sqrt{2}}{\\sqrt{\\pi}}");
  assert.equal(made('x.pow(2).sub(4).mul(PI).where("<", 0)'), "-2 < x < 2");
  assert.equal(made('x.mul(root(2)).sub(4).where("<=", 0)'), "x \\le 2\\sqrt{2}");
  assert.match(value(LETTERS + "return x.pow(3).mul(PI).sub(1).roots();").error, /Cannot find the roots of \\pi x\^3 - 1 here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\./);
  const disc = { words: "a disc of area 50, π", given: { area: 50 }, check: 'return P("r").pow(2).mul(PI).sub(given.area).roots()[1];' };
  mathStates(disc, [["\\frac{5\\sqrt{2}}{\\sqrt{\\pi}}", "math"], ["\\frac{5\\sqrt{2\\pi}}{\\pi}", "math"]], [["\\frac{50}{\\pi}", "math"], ["\\frac{5\\sqrt{2}}{\\pi}", "math"], ["3.99", "math"]]);
});
test("work done in whole numbers and fractions refuses a root or π beside a letter by name", () => {
  const refused = (code, doing) => assert.match(value(LETTERS + "return " + code + ";").error,
    new RegExp("Cannot " + doing + " .* here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter\\."), code);
  refused("x.pow(2).mul(PI).sub(4).turningPoints()", "find the turning points of");
  refused("x.pow(2).mul(PI).sub(4).vertex()", "find the vertex of");
  refused("x.pow(2).mul(PI).sub(4).quotient(x.sub(1))", "divide");
  refused("x.pow(2).mul(PI).sub(4).multiplicity(2)", "count a root of");
  refused("limit(x.pow(2).mul(PI).sub(4).div(x.sub(1)), 1)", "take the limit of");
  refused("asymptotes(x.mul(PI).div(x.sub(2)))", "find the asymptotes of");
  // A root or π read as a fraction says so, and does not pass for one.
  assert.throws(() => K.root(2).n, /This takes a whole number or a fraction, and \\sqrt\{2\} is neither\./);
  assert.throws(() => K.PI.mul(2).d, /This takes a whole number or a fraction, and 2\\pi is neither\./);
  assert.throws(() => K.root(2).add(K.PI).n, /This takes a whole number or a fraction, and \\sqrt\{2\} \+ \\pi is neither\./);
});
test("a line and an equation take a root or π among their numbers", () => {
  assert.equal(worked("return Line(Point(0, 0), Point(1, root(3)));"), "y = \\sqrt{3}x");
  assert.equal(worked("return Line(Point(0, 2), root(2));"), "y = \\sqrt{2}x + 2");
  assert.equal(worked('return Equation(P("y"), P(1, 0, -4).mul(PI)).solvedFor("y");'), "y = \\pi x^2 - 4\\pi");
  assert.equal(worked('return Equation(P("y").mul(root(2)), P("x").mul(2)).solvedFor("y");'), "y = \\sqrt{2}x");
  // An asymptote stands where the bottom is zero, a root as well as a fraction.
  assert.equal(worked("return asymptotes(P(1).div(P(1, 0, -2)));"), "x = -\\sqrt{2}, x = \\sqrt{2}, y = 0");
  assert.equal(worked("return asymptotes(P(1, 0, 0, 0).div(P(1, -2, -1)));"), "x = 1 - \\sqrt{2}, x = 1 + \\sqrt{2}, y = x + 2");
  assert.equal(worked("return asymptotes(P(1).div(P(1, 0, 0, -2)));"), "x = \\sqrt[3]{2}, y = 0");
  const walls = { words: "1 over x^2 - 2", given: { c: 2 }, check: "return asymptotes(P(1).div(P(1, 0, -given.c)));" };
  mathStates(walls, [["x = -\\sqrt{2}, x = \\sqrt{2}, y = 0", "math"], ["y = 0, x = \\sqrt{2}, x = -\\sqrt{2}", "math"], ["x = \\pm\\sqrt{2}, y = 0", "math"]],
    [["x = \\sqrt{2}, y = 0", "math"], ["x = 2, x = -2, y = 0", "math"], ["x = 1.41, x = -1.41, y = 0", "math"], ["x = -\\sqrt{2}, x = \\sqrt{2}", "math"]]);
  const slope = { words: "through the origin at 60 degrees, 3", given: { n: 3 }, check: "return Line(Point(0, 0), root(given.n));" };
  mathStates(slope, [["y = \\sqrt{3}x", "math"], ["y = x\\sqrt{3}", "math"]], [["y = 3x", "math"], ["y = \\sqrt{3}", "math"], ["y = 1.73x", "math"]]);
});

/* ---------- Greek letters and letters with a number below ---------- */

test("a Greek letter is a letter, typed with a backslash or as itself", () => {
  assert.equal(worked('return P("\\\\theta").mul(P("r"));'), "r\\theta");
  assert.equal(worked('return P("θ").mul(P("r").pow(2)).div(2);'), "\\frac{1}{2}r^2\\theta");
  assert.equal(worked('return P("\\\\mu").add(P("\\\\sigma").mul(2));'), "\\mu + 2\\sigma");
  assert.equal(worked('return P("\\\\alpha").add(P("\\\\beta")).pow(2);'), "\\alpha^2 + 2\\alpha\\beta + \\beta^2");
  assert.equal(worked('return P("\\\\omega").mul(P("t")).add(P("\\\\phi"));'), "t\\omega + \\phi");
  // The two ways a letter is drawn are one letter.
  assert.equal(worked('return P("\\\\varphi").add(P("\\\\phi")).add(P("φ"));'), "3\\phi");
  assert.equal(worked('return P("\\\\vartheta").sub(P("θ"));'), "0");
  // Δ is written first, as in Δx.
  assert.equal(worked('return P("x").mul(P("\\\\Delta")).mul(2);'), "2\\Delta x");
  assert.equal(worked('return Equation(P("s"), P("r").mul(P("θ"))).solvedFor("θ");'), "\\theta = \\frac{s}{r}");
  assert.equal(worked('return Equation(P("v"), P("f").mul(P("\\\\lambda"))).solvedFor("\\\\lambda");'), "\\lambda = \\frac{v}{f}");
  assert.equal(worked('return P("r").mul(P("θ")).at({ r: 3, "θ": PI.div(2) });'), "\\frac{3\\pi}{2}");
  assert.equal(worked('return P("r").mul(P("\\\\theta")).at({ r: 3, "\\\\theta": 2 });'), "6");
  assert.equal(worked('return Sum("\\\\theta", 1);'), "\\theta + 1");
  // An interval and an inequality are in one as in any letter.
  const turn = { words: "from 0 up to 2π", given: { a: 0, b: 2 }, check: 'return Interval(given.a, PI.mul(given.b), "[)").of("\\\\theta");' };
  mathStates(turn, [["0 \\le \\theta < 2\\pi", "math"], ["0 \\le θ < 2π", "math"]], [["0 \\le x < 2\\pi", "math"], ["0 < \\theta < 2\\pi", "math"], ["\\theta < 2\\pi", "math"]]);
  assert.equal(worked('return P("θ").sub(PI.mul(2)).where("<", 0);'), "\\theta < 2\\pi");
  // π is the number, and a name without its backslash is no letter.
  assert.match(value('return P("\\\\pi");').error, /π is the number PI and not a letter: P\("r"\)\.pow\(2\)\.mul\(PI\) is πr\^2\./);
  assert.match(value('return P("π");').error, /π is the number PI and not a letter/);
  assert.match(value('return P("theta");').error, /A Greek letter is written with a backslash or as itself: P\("\\\\theta"\)\./);
  assert.match(value('return P("\\\\Delta x");').error, /P takes one letter at a time/);
  // With one backslash the name does not reach the letter: "\theta" is a tab and then heta, and "\nu" a new line and u.
  for (const lost of ['P("\\theta")', 'P("\\nu")', 'P("\\rho").mul(2)', 'P("r").at({ "\\theta": 2 })', 'Equation(P("s"), P("r").mul(P("θ"))).solvedFor("\\theta")']) {
    assert.match(value("return " + lost + ";").error, /A backslash in a check is written twice, so that it reaches the letter: P\("\\\\theta"\), or the letter itself, P\("θ"\)\./, lost);
  }
  assert.match(value('return P("\\xi");').error, /escape sequence\. A backslash in a check is written twice: P\("\\\\xi"\)\./);
  const arc = { words: "an arc of radius r and angle θ", given: { p: 1 }, check: 'return P("r").mul(P("\\\\theta").pow(given.p));' };
  mathStates(arc, [["r\\theta", "math"], ["\\theta r", "math"], ["rθ", "math"], ["r\\vartheta", "math"]], [["r + \\theta", "math"], ["r\\phi", "math"], ["r", "math"], ["r\\theta^2", "math"]]);
  const sector = { words: "a sector of radius r and angle θ, 2", given: { d: 2 }, check: 'return P("r").pow(2).mul(P("θ")).div(given.d);' };
  mathStates(sector, [["\\frac{1}{2}r^2\\theta", "math"], ["\\frac{r^2\\theta}{2}", "math"], ["\\frac{\\theta r^2}{2}", "math"], ["0.5r^2θ", "math"]], [["\\frac{1}{2}r\\theta", "math"], ["r^2\\theta", "math"], ["\\frac{1}{2}r^2", "math"]]);
  const angle = { words: "s = rθ, solved for θ", given: { p: 1 }, check: 'return Equation(P("s"), P("r").pow(given.p).mul(P("θ"))).solvedFor("θ");' };
  mathStates(angle, [["\\theta = \\frac{s}{r}", "math"], ["θ = s/r", "math"], ["\\frac{s}{r} = \\theta", "math"]], [["\\theta = \\frac{r}{s}", "math"], ["\\theta = sr", "math"], ["\\phi = \\frac{s}{r}", "math"]]);
});
test("a letter with a number or a letter below it is its own letter", () => {
  assert.equal(worked('return P("x_1").add(P("x_2")).div(2);'), "\\frac{1}{2}x_1 + \\frac{1}{2}x_2");
  assert.equal(worked('return P("x_1").sub(P("x_1"));'), "0");
  assert.equal(worked('return P("x_1").sub(P("x"));'), "-x + x_1");
  assert.equal(worked('return P("y").sub(P("y_1")).div(P("x").sub(P("x_1")));'), "\\frac{y - y_1}{x - x_1}");
  assert.equal(worked('return P("v_0").mul(P("t")).add(P("a").mul(P("t").pow(2)).div(2));'), "\\frac{1}{2}at^2 + tv_0");
  assert.equal(worked('return Power("x_1", 2);'), "x_1^{2}");
  assert.equal(worked('return P("\\\\theta_0").add(P("\\\\omega").mul(P("t")));'), "t\\omega + \\theta_0");
  const speed = { words: "v = v_0 + at, solved for a", given: { p: 1 }, check: 'var t = P("t"); return Equation(P("v"), P("v_0").add(P("a").mul(t.pow(given.p)))).solvedFor("a");' };
  mathStates(speed, [["a = \\frac{v - v_0}{t}", "math"], ["a = \\frac{-v_0 + v}{t}", "math"], ["\\frac{v - v_0}{t} = a", "math"]], [["a = \\frac{v + v_0}{t}", "math"], ["a = \\frac{v - v_1}{t}", "math"], ["a = \\frac{v - v}{t}", "math"], ["a = v - v_0", "math"]]);
  const middle = { words: "the midpoint of x_1 and x_2, 2", given: { d: 2 }, check: 'return P("x_1").add(P("x_2")).div(given.d);' };
  mathStates(middle, [["\\frac{x_1 + x_2}{2}", "math"], ["\\frac{1}{2}x_1 + \\frac{1}{2}x_2", "math"], ["\\frac{x_{1} + x_{2}}{2}", "math"], ["\\frac{x_2 + x_1}{2}", "math"]], [["\\frac{x_1 - x_2}{2}", "math"], ["x_1 + x_2", "math"], ["\\frac{x + x_2}{2}", "math"], ["\\frac{2x_1}{2}", "math"]]);
  const base = { words: "A = (b_1 + b_2)h/2, solved for h, 2", given: { d: 2 }, check: 'return Equation(P("A"), P("b_1").add(P("b_2")).mul(P("h")).div(given.d)).solvedFor("h");' };
  mathStates(base, [["h = \\frac{2A}{b_1 + b_2}", "math"], ["h = \\frac{2A}{b_2 + b_1}", "math"]], [["h = \\frac{A}{b_1 + b_2}", "math"], ["h = \\frac{2A}{b_1}", "math"], ["h = \\frac{2A}{b_1b_2}", "math"]]);
});

/* ---------- how they print ---------- */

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
  const result = K.checkProblem({ id: "p", level: "practice", text: { en: "A(1, 2) and B(5, 4)" }, given: { ax: 1, ay: 2, bx: 5, by: 4 },
    check: 'var a = Point(given.ax, given.ay), b = Point(given.bx, given.by); keep("middle", a.midpoint(b)); keep("left", Time("3:05 p.m.")); return a.slope(b);', answer: "1/2" });
  assert.ok(result.ok, result.notes.join(" "));
  assert.deepEqual(result.kept.middle, { text: "(3, 3)", tex: "(3, 3)", math: true });
  assert.deepEqual(result.kept.left, { text: "3:05 p.m.", tex: "\\text{3:05 p.m.}", math: false });
});

/* ---------- an inequality as it is written, and a rule in pieces ---------- */

const AT_MOST = { words: "3 more than 2 times a number x is at most 11.", given: { a: 3, m: 2, c: 11 }, check: 'return Inequality(P("x").mul(given.m).add(given.a), "<=", given.c);' };
const BELOW = { words: "The line through (0, 1) with slope 2, and the region on it or below it.", given: { m: 2, b: 1 }, check: 'return Inequality(Line(Point(0, given.b), given.m), "<=");' };

test("an inequality left as it is written matches however it is arranged, and never turned round", () => {
  states(AT_MOST, ["2x + 3 <= 11", ["2x + 3 \\le 11", "math"], ["2x + 3 \\leq 11", "math"], "2x + 3 ≤ 11", "11 >= 2x + 3", "3 + 2x <= 11", "2x <= 8", "x <= 4", "-2x >= -8"],
    ["2x + 3 < 11", "2x + 3 >= 11", "-2x <= -8", "2x + 3 = 11", "2x + 3 <= 12", "3x + 2 <= 11", "2x + 3"]);
  assert.equal(worked(AT_MOST.check, AT_MOST.given), "2x + 3 \\le 11");
});
test("an inequality in x and y is built from its sides or from a line, and a system is a list of them", () => {
  states(BELOW, ["y <= 2x + 1", ["y \\le 2x + 1", "math"], "2x - y >= -1", "2x + 1 >= y", "y - 2x <= 1", "-y >= -2x - 1", "2y <= 4x + 2"],
    ["y >= 2x + 1", "y < 2x + 1", "-y <= -2x - 1", "y <= 2x - 1", "y = 2x + 1", "x <= 2y + 1"]);
  const both = { words: "On or below y = 2x + 1 and above y = -1x.", given: { m: 2, b: 1, k: -1 },
    check: 'var x = P("x"), y = P("y"); return AnyOrder([Inequality(y, "<=", x.mul(given.m).add(given.b)), Inequality(y, ">", x.mul(given.k))]);' };
  states(both, ["y <= 2x + 1, y > -x", "y > -x, y <= 2x + 1", ["y \\le 2x + 1, x + y > 0", "math"]], ["y <= 2x + 1, y >= -x", "y <= 2x + 1"]);
  // A curve as the edge, and letters other than x and y.
  states({ words: "Above the parabola y = x^2 - 4.", given: { c: 4 }, check: 'return Inequality(P("y"), ">", P("x").pow(2).sub(given.c));' }, [["y > x^2 - 4", "math"], ["x^2 - y < 4", "math"]], [["y >= x^2 - 4", "math"], ["y < x^2 - 4", "math"]]);
  states({ words: "5 adult tickets a and 3 child tickets c cost no more than 60 dollars.", given: { a: 5, c: 3, most: 60 },
    check: 'return Inequality(P("a").mul(given.a).add(P("c").mul(given.c)), "<=", given.most);' }, ["5a + 3c <= 60", "3c + 5a <= 60", "60 >= 5a + 3c"], ["5a + 3c < 60", "3a + 5c <= 60"]);
});
test("whether a point fits an inequality", () => {
  const fits = (point) => value('return Inequality(P("y"), "<=", P("x").mul(given.m).add(given.b)).has(' + point + ') ? "yes" : "no";', { m: 2, b: 1 }).value;
  assert.equal(fits("Point(1, 3)"), "yes", "on the edge of ≤");
  assert.equal(fits("Point(1, 4)"), "no");
  assert.equal(fits("Point(-2, -5)"), "yes");
  assert.equal(fits("{ x: 0, y: 2 }"), "no");
  assert.equal(value('return Inequality(P("y"), "<", P("x")).has(Point(1, 1)) ? "yes" : "no";').value, "no", "the edge of < is left out");
  assert.equal(value('return Inequality(P("x").mul(2), ">", 6).has(4) ? "yes" : "no";').value, "yes");
  assert.match(value('return Inequality(P("y"), "<", P("x")).has(3) ? "yes" : "no";').error, /has takes a point, as \.has\(Point\(1, 2\)\), or a number for each letter/);
});
test("an inequality refuses what it cannot be, and one only written down is refused like any answer that is", () => {
  assert.match(value('return Inequality(P("y"), "=<", P("x"));').error, /^Inequality takes a side, a sign and a side: .* The signs are < <= > >= and !=\.$/);
  assert.match(value('return Inequality(P("y"), "<");').error, /^Inequality takes a side, a sign and a side/);
  assert.match(value('return Inequality(F(1).div(P("x")), "<", 2);').error, /^Inequality takes sides with no letter underneath: multiplying through by a letter could turn the sign round\.$/);
  assert.match(value('return Inequality(3, "<", 5);').error, /^Inequality takes a letter on one side at least/);
  assert.match(run({ words: "y is at most 2x + 1", answer: "y <= 2x + 1", check: 'return Inequality(P("y"), "<=", P("2x + 1"));' }), /^check only writes the answer down\./);
  // Solving is another thing: where works the numbers out, and says so when it is handed two letters.
  assert.match(value('return P("y").where("<=", P("x"));').error, /^where takes a polynomial in one letter, and this has x and y\. An inequality in several letters is left as it is written: Inequality\(left, "<=", right\)\.$/);
});

const FARE = { words: "A ride costs $3 a km for the first 5 km, and $2 a km after that.", given: { a: 3, b: 2, n: 5 },
  check: 'var x = P("x"); return Piecewise("C(x)", [x.mul(given.a), Interval(0, given.n, "[]")], [x.sub(given.n).mul(given.b).add(given.a * given.n), x.where(">", given.n)]);' };

test("a rule in pieces matches as cases or in a line, with its pieces in any order", () => {
  states(FARE, [["C(x) = \\begin{cases} 3x & 0 \\le x \\le 5 \\\\ 2x + 5 & x > 5 \\end{cases}", "math"],
    ["\\begin{cases} 2x + 5, & \\text{if } x > 5 \\\\ 3x, & \\text{if } 0 \\le x \\le 5 \\end{cases}", "math"],
    ["C(x) = \\begin{cases} 3x & 0 \\le x \\le 5 \\\\ 5 + 2x & \\text{otherwise} \\end{cases}", "math"],
    "3x if 0 <= x <= 5; 2x + 5 if x > 5", "C(x) = 3x for 0 <= x <= 5; 2x + 5 for x > 5", "2x + 5 if x > 5; 3x otherwise", "3x, 0 ≤ x ≤ 5; 2x + 5, x > 5"],
    ["3x if 0 <= x < 5; 2x + 5 if x >= 5", "3x if 0 <= x <= 5; 2x + 15 if x > 5", "3x if 0 <= x <= 5", "3x otherwise; 2x + 5 otherwise", "3x if x > 5; 2x + 5 if 0 <= x <= 5",
      ["\\begin{cases} 3x & 0 \\le x \\le 5 \\end{cases}", "math"]]);
  assert.equal(worked(FARE.check, FARE.given), "C(x) = \\begin{cases} 3x & 0 \\le x \\le 5 \\\\ 2x + 5 & x > 5 \\end{cases}");
});
test("a rule in pieces has a value at a number, and each number has one piece", () => {
  const at = (x) => value(FARE.check.replace("return ", "return (").replace(/;$/, ").at(" + x + ");"), FARE.given);
  assert.equal(K.show(at(4).value), "12");
  assert.equal(K.show(at(5).value), "15");
  assert.equal(K.show(at("F(13, 2)").value), "18");
  assert.match(at(-1).error, /^The function has no value at -1: no piece holds there\.$/);
  // A number for a piece, and the step of a jump.
  const jump = 'var x = P("x"); return Piecewise([x.add(given.up), x.where("<", given.at)], [given.flat, x.where(">=", given.at)])';
  states({ words: "f is x + 1 below 2 and 5 from 2 on.", given: { up: 1, at: 2, flat: 5 }, check: jump + ";" }, [["\\begin{cases} x + 1 & x < 2 \\\\ 5 & x \\ge 2 \\end{cases}", "math"], "x + 1 if x < 2; 5 if x >= 2"], ["x + 1 if x <= 2; 5 if x > 2"]);
  assert.equal(K.show(value(jump + ".at(2);", { up: 1, at: 2, flat: 5 }).value), "5");
  assert.match(value('var x = P("x"); return Piecewise([x, x.where("<=", 2)], [5, x.where(">=", 2)]);').error, /^Piecewise: two pieces both hold where x = 2\. A function has one value at each number\.$/);
  assert.match(value('var x = P("x"); return Piecewise([x, x.where("<", 2)]);').error, /^Piecewise takes its pieces, each a rule and where it holds/);
  assert.match(value('return Piecewise([P("x"), 2], [5, 3]);').error, /^Piecewise takes its pieces/);
});

// Matching answer and calculation are insufficient if both solve a different problem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../core.js");
const x3 = ["Subtract", "x", 3], x2 = ["Subtract", "x", 2];
const solve = (left, right = 0, requires = []) =>
  ({operation: "solve", variable: "x", domain: "real", statement: ["Equal", left, right], requires});
const check = (math, answer, code, extra = {}) => K.checkPack({ langs: ["en"], problem: [
  {id: "q", text: {en: "Use 1, 2, 3, 4, 5 and 6."}, answer, check: code, math, ...extra}
]})[0];

test("a rational expression keeps holes through cancellation and reciprocals", () => {
  for (const e of [["Divide", ["Power", x3, 2], x3], ["Divide", 1, ["Divide", 1, x3]],
                   ["Divide", ["Power", x3, 4], ["Power", x3, 3]]]) {
    assert.equal(check(solve(e), "3", "return 1 + 2;").ok, false);
    assert.equal(check(solve(e), "∅", "return SetOf(P(1,0,1).roots());", {show_as: "math"}).ok, true);
  }
  assert.equal(check(solve(["Power", x3, 2]), "3", "return 1 + 2;").ok, true);
  assert.equal(check(solve(x3, 0, [["NotEqual", x3, 0]]), "3", "return 1 + 2;").ok, false);
});

test("solutions must be complete and in the original domain", () => {
  const product = ["Multiply", x2, x3];
  assert.equal(check(solve(["Divide",product,x3]), "2", "return 4 / 2;").ok, true);
  assert.equal(check(solve(product), "2", "return 4 / 2;").ok, false);
  assert.equal(check(solve(product), "3, 2", "return P(1,-5,6).roots();").ok, true);
  assert.equal(check(solve(product, 0, [["NotEqual", "x", 3]]), "3, 2", "return P(1,-5,6).roots();").ok, false);
  assert.equal(check(solve(["Power","x",2], 2), "-√2, √2", "return P(1,0,-2).roots();", {show_as: "math"}).ok, true);
});

test("exact evaluation is independent of the check and requested writing", () => {
  const math = {operation: "evaluate", statement: ["Rational", ["Given", "n"], 4]};
  const extra = {given: {n: 3}, response: {kind: "fraction", denominator: 12}};
  assert.equal(check(math, "9/12", "return F(given.n).div(4);", extra).ok, true);
  assert.equal(check(math, "6/12", "return F(given.n).div(6);", extra).ok, false);
  assert.equal(check({operation: "evaluate", statement: ["Divide", 2, ["Rational", 1, 2]]}, "4", "return 2 + 2;").ok, true);
});

test("unknown operators, identities, unsupported degrees, and excessive work fail closed", () => {
  let deep = 1;
  for (let i = 0; i < 24; i++) deep = ["Add", deep, 1];
  for (const math of [solve("x", "x"), solve(["Divide", "x", 0]), solve(["Subtract", "y", 3]),
    solve(["Power", "x", 100000]), solve(["Power", "x", 7], 1), solve(["Call", "x", 3]),
    solve("x", 3, [["Greater", "x", 1]]), {...solve("x", 3), domain: "complex"}, {operation: "evaluate", statement: deep}]) {
    const result = check(math, "3", "return 1 + 2;");
    assert.equal(result.ok, false);
    assert.match(result.notes.join(" "), /math/i);
  }
});

test("bound the quotient after excluding the same monic factor as Rust", () => {
  const hole = ["Subtract", ["Multiply", 2, "x"], 1];
  const scaled = k => ["Multiply", k, 1000000];
  const equation = (a, b) => solve(["Divide", ["Multiply", hole,
    ["Add", ["Multiply", scaled(a), "x"], scaled(b)]], hole]);
  assert.equal(check(equation(200, 300), "-3/2", "return P(2,3).roots();").ok, true);
  const tooLarge = check(equation(400, 600), "-3/2", "return P(2,3).roots();");
  assert.equal(tooLarge.ok, false);
  assert.match(tooLarge.notes.join(" "), /billion/);
});

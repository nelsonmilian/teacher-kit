// A problem may state its math beside its check: the equation to solve or the number to work out, in `math`. The math
// engine solves it on its own, and a key and a check that agree are still refused where both answer another problem:
// a solution in a hole, one left out, or an exclusion the statement makes. What it cannot read, it refuses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const require = createRequire(import.meta.url);
const K = require("../core.js");
const wasm = await loadMathEngineWasm();

// One problem checked as src/check_answers.mjs checks a pack: its answers by the Rust engine, and what its page draws
// by the code that draws it.
function checked(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "q", level: "practice", ...problem }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  return K.withDrawn(results, K.drawnChecks(pack, results))[0];
}
const x3 = ["Subtract", "x", 3], x2 = ["Subtract", "x", 2];
const solve = (left, right = 0, requires = []) =>
  ({ operation: "solve", variable: "x", domain: "real", statement: ["Equal", left, right], requires });
const check = (math, answer, code, extra = {}) =>
  checked({ text: { en: "Use 1, 2, 3, 4, 5 and 6." }, answer, check: code, math, ...extra });

test("a rational expression keeps holes through cancellation and reciprocals", () => {
  for (const e of [["Divide", ["Power", x3, 2], x3], ["Divide", 1, ["Divide", 1, x3]],
                   ["Divide", ["Power", x3, 4], ["Power", x3, 3]]]) {
    assert.equal(check(solve(e), "3", "1 + 2").ok, false);
    assert.equal(check(solve(e), "∅", "SetOf(P(1, 0, 1).roots())", { show_as: "math" }).ok, true);
  }
  assert.equal(check(solve(["Power", x3, 2]), "3", "1 + 2").ok, true);
  assert.equal(check(solve(x3, 0, [["NotEqual", x3, 0]]), "3", "1 + 2").ok, false);
});

test("solutions must be complete and in the original domain", () => {
  const product = ["Multiply", x2, x3];
  assert.equal(check(solve(["Divide", product, x3]), "2", "4 / 2").ok, true);
  assert.equal(check(solve(product), "2", "4 / 2").ok, false);
  assert.equal(check(solve(product), "3, 2", "P(1, -5, 6).roots()").ok, true);
  assert.equal(check(solve(product, 0, [["NotEqual", "x", 3]]), "3, 2", "P(1, -5, 6).roots()").ok, false);
  assert.equal(check(solve(["Power", "x", 2], 2), "-√2, √2", "P(1, 0, -2).roots()", { show_as: "math" }).ok, true);
});

test("exact evaluation is independent of the check and requested writing", () => {
  const math = { operation: "evaluate", statement: ["Rational", ["Given", "n"], 4] };
  const extra = { given: { n: 3 }, response: { kind: "fraction", denominator: 12 } };
  assert.equal(check(math, "9/12", "given.n / 4", extra).ok, true);
  assert.equal(check(math, "6/12", "given.n / 6", extra).ok, false);
  assert.equal(check({ operation: "evaluate", statement: ["Divide", 2, ["Rational", 1, 2]] }, "4", "2 + 2").ok, true);
});

test("unknown operators, identities, unsupported degrees, and excessive work fail closed", () => {
  let deep = 1;
  for (let i = 0; i < 24; i++) deep = ["Add", deep, 1];
  for (const math of [solve("x", "x"), solve(["Divide", "x", 0]), solve(["Subtract", "y", 3]),
    solve(["Power", "x", 100000]), solve(["Power", "x", 7], 1), solve(["Call", "x", 3]),
    solve("x", 3, [["Greater", "x", 1]]), { ...solve("x", 3), domain: "complex" }, { operation: "evaluate", statement: deep }]) {
    const result = check(math, "3", "1 + 2");
    assert.equal(result.ok, false);
    assert.match(result.notes.join(" "), /math/i);
  }
});

test("bound the quotient after excluding the same monic factor as Rust", () => {
  const hole = ["Subtract", ["Multiply", 2, "x"], 1];
  const scaled = k => ["Multiply", k, 1000000];
  const equation = (a, b) => solve(["Divide", ["Multiply", hole,
    ["Add", ["Multiply", scaled(a), "x"], scaled(b)]], hole]);
  assert.equal(check(equation(200, 300), "-3/2", "P(2, 3).roots()").ok, true);
  const tooLarge = check(equation(400, 600), "-3/2", "P(2, 3).roots()");
  assert.equal(tooLarge.ok, false);
  assert.match(tooLarge.notes.join(" "), /billion/);
});

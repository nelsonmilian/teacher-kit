import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadMathEngineWasm, reportToKitResults } from "../../src/math_engine.mjs";
const K = createRequire(import.meta.url)("../core.js");
const wasm = await loadMathEngineWasm();

// One problem checked as a pack is, by the math engine: "ok" or its notes.
function run(problem) {
  const pack = { checker: "dsl", langs: ["en"], problem: [{ id: "p", level: "practice", ...problem }] };
  const results = reportToKitResults(wasm.checkPackJson(JSON.stringify(pack)), pack);
  const result = K.withDrawn(results, K.drawnChecks(pack, results))[0];
  return result.ok ? "ok" : result.notes.join(" ");
}

test("an expression passed to P cannot erase a hole before solving", () => {
  for (const expr of ["x^2/x", "(x-3)^2/(x-3)", "1/(1/x)", "x*(1/x)", "(x^-1)^-1"]) {
    assert.throws(() => K.P(expr).roots(), /denominator|domain|excluded/i, expr);
  }
  assert.equal(String(K.P("(x-3)^2").roots()[0]), "3");
  assert.equal(String(K.P("(x+1)/(x-1)").at(3)), "2");
  assert.equal(String(K.P("x/2-3/2").at(3)), "0");
});

test("infinite endpoints keep their direction and must be open", () => {
  for (const [op, correct, wrong] of [[">", "(3, ∞)", ["(3, -∞)", "(3, ∞]"]], ["<", "(-∞, 3)", ["(∞, 3)", "[-∞, 3)"]]]) {
    const problem = { text: { en: "Solve \\(x " + op + " 3\\) and write the numbers as an interval." }, given: { a: 3 }, show_as: "math", check: 'P("x").where("' + op + '", given.a)' };
    assert.equal(run({ ...problem, answer: correct }), "ok", correct);
    for (const s of wrong) assert.match(run({ ...problem, answer: s }), /The pack states/, s);
  }
});

test("a shared monomial cancels before expanding the reciprocal of a large exact coefficient", () => {
  const x = K.P("x"), piRoot = K.PI.mul(K.root(5)), cube = K.root(2, 3);
  const top = x.pow(2).mul(piRoot.mul(-3)).sub(x.mul(cube.mul(2)));
  const bottom = x.pow(2).mul(K.F(3, 2)).add(x.mul(K.root(2).mul(K.F(5, 2))));
  const factor = x.pow(2).mul(piRoot.sub(cube).mul(2));
  assert.equal(K.tex(top.mul(factor).div(bottom.mul(factor))), K.tex(top.div(bottom)));
});

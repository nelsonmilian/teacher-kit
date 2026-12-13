import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const K = createRequire(import.meta.url)("../core.js");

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
    const interval = K.P("x").where(op, 3);
    assert.equal(K.same(correct, interval, "math"), true);
    for (const s of wrong) assert.equal(K.same(s, interval, "math"), false, s);
  }
});

test("a shared monomial cancels before expanding the reciprocal of a large exact coefficient", () => {
  const x = K.P("x"), piRoot = K.PI.mul(K.root(5)), cube = K.root(2, 3);
  const top = x.pow(2).mul(piRoot.mul(-3)).sub(x.mul(cube.mul(2)));
  const bottom = x.pow(2).mul(K.F(3, 2)).add(x.mul(K.root(2).mul(K.F(5, 2))));
  const factor = x.pow(2).mul(piRoot.sub(cube).mul(2));
  assert.equal(K.tex(top.mul(factor).div(bottom.mul(factor))), K.tex(top.div(bottom)));
});

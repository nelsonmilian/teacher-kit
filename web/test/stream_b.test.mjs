import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadMathEngineWasm, tried } from "../../src/math_engine.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const kit = await loadMathEngineWasm();

function cliTry(expr) {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["src/math_engine.mjs", "try", expr], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(stderr, "");
  return { status, stdout: stdout.trim() };
}

test("Stream B1 WASM JSON and text surface conditions, branch labels, and singular systems", () => {
  const sq = kit.evalDsl('Equation(P("x^2"), 4).solvedFor("x")');
  assert.equal(sq.ok, true);
  assert.equal(sq.formatted, "x = 2");
  assert.ok(sq.conditions.some((c) => c.includes("x = -2")), JSON.stringify(sq.conditions));
  assert.match(tried(sq), /x = -2/);

  const ax = kit.evalDsl('Equation(P("a*x"), 0).solvedFor("x")');
  assert.equal(ax.ok, true);
  assert.ok(ax.conditions.some((c) => c.includes("a ≠ 0") && c.includes("every real x")));
  assert.match(tried(ax), /every real x/);

  const ax20 = kit.evalDsl('Equation(P("a*x^2"), 0).solvedFor("x")');
  assert.equal(ax20.ok, true);
  assert.equal(ax20.formatted, "x = 0");
  assert.ok(ax20.conditions.some((c) => c.includes("a ≠ 0") && c.includes("every real x")));

  const dep = kit.tryMath("solve([x+y=2, 2x+2y=4])");
  assert.equal(dep.ok, true, dep.error);
  assert.equal(dep.formatted, "(t, -t + 2)");
  assert.ok(dep.conditions.some((c) => c.includes("infinitely many") && c.includes("t")));
  const depStrict = kit.evalDsl("solve([[1,1,2],[2,2,4]])");
  assert.deepEqual(dep.value, depStrict.value);
  assert.deepEqual(dep.conditions, depStrict.conditions);

  const inc = kit.tryMath("solve([x+y=2, 2x+2y=5])");
  assert.equal(inc.ok, true, inc.error);
  assert.equal(inc.formatted, "∅");
  assert.deepEqual(inc.value, kit.evalDsl("solve([[1,1,2],[2,2,5]])").value);

  const natDep = kit.evalMath("solve([x+y=2, 2x+2y=4])");
  assert.equal(natDep.ok, true, natDep.error);
  assert.deepEqual(natDep.value, depStrict.value);
  assert.deepEqual(natDep.conditions, depStrict.conditions);

  const cliDep = cliTry("solve([x+y=2, 2x+2y=4])");
  assert.equal(cliDep.status, 0);
  assert.match(cliDep.stdout, /structured: \(t, -t \+ 2\)/);
  assert.match(cliDep.stdout, /infinitely many.*free parameter t/);
});

test("Stream B2 WASM reports smooth-zero slopes, domain guards, and angle conventions", () => {
  for (const expr of [
    'sqrt(P("x")^4).derivative().at(0)',
    'derivative(sqrt(P("x")^4), 0)',
    'abs(P("x")^3).derivative().at(0)',
    'abs(sqrt(2) * P("x")^2).derivative().at(0)',
    'abs(-PI * P("x")^2).derivative().at(0)',
    'abs(P("a") * P("x")^2).derivative("x").at(record("x", 0))',
  ]) {
    const res = kit.evalDsl(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.equal(res.formatted, "0", expr);
  }
  for (const bad of [
    'abs(P("x")).derivative().at(0)',
    'sqrt(P("x")^2).derivative().at(0)',
    'sqrt(-P("x")^4).derivative().at(0)',
    'ln(P("x")).derivative().at(-1)',
  ]) {
    assert.equal(kit.evalDsl(bad).ok, false, bad);
  }

  const sinDeg = kit.evalDsl("sin(30)");
  assert.equal(sinDeg.ok, true);
  assert.equal(sinDeg.formatted, "1/2");
  assert.match(sinDeg.angles, /degrees/);
  assert.match(tried(sinDeg), /\(angles: degrees/);

  const sinRad = kit.evalDsl('sin(P("x")).at(1)');
  assert.equal(sinRad.ok, true);
  assert.match(sinRad.angles, /radians/);
  assert.match(tried(sinRad), /\(angles: radians/);

  const sinNat = kit.tryMath("sin(x)");
  assert.equal(sinNat.ok, true, sinNat.error);
  assert.match(sinNat.angles, /radians/);

  const sinMixed = kit.evalDsl('sin(30) + sin(P("x")).at(1)');
  assert.equal(sinMixed.ok, true);
  assert.match(sinMixed.angles, /mixed/);

  const cliSin = cliTry("sin(30)");
  assert.equal(cliSin.status, 0);
  assert.match(cliSin.stdout, /angles: degrees/);
});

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

test("B3 entry gate: Equation preserves exclusions in JSON, text, and substitution", () => {
  const eq = kit.evalDsl('Equation(P("x"), P("a^2-1")/P("a-1"))');
  assert.equal(eq.ok, true, eq.error);
  assert.equal(eq.formatted, "x = a + 1");
  assert.deepEqual(eq.conditions, ["a ≠ 1"]);
  assert.match(tried(eq), /\(where a ≠ 1\)/);

  const solved = kit.evalDsl('Equation(P("x"), P("a^2-1")/P("a-1")).solvedFor("x")');
  assert.equal(solved.ok, true, solved.error);
  assert.deepEqual(solved.conditions, ["a ≠ 1"]);

  assert.equal(kit.evalDsl('Equation(P("x"), P("a^2-1")/P("a-1")).at(record("a", 1))').ok, false);
  assert.equal(kit.evalDsl('Equation(P("x"), P("a^2-1")/P("a-1")).at(2)').formatted, "x = 3");

  // Varied cancelled rational expressions and letters.
  const eqT = kit.evalDsl('Equation(P("y"), P("t^2-9")/P("t+3"))');
  assert.equal(eqT.ok, true, eqT.error);
  assert.deepEqual(eqT.conditions, ["t ≠ -3"]);
  assert.match(tried(eqT), /\(where t ≠ -3\)/);
  assert.equal(kit.evalDsl('Equation(P("y"), P("t^2-9")/P("t+3")).at(record("t", -3))').ok, false);
  assert.equal(kit.evalDsl('Equation(P("y"), P("t^2-9")/P("t+3")).at(record("t", 1))').formatted, "y = -2");

  const eqM = kit.evalDsl('Equation(P("z"), P("m^2-4*m+4")/P("m-2"))');
  assert.equal(eqM.ok, true, eqM.error);
  assert.deepEqual(eqM.conditions, ["m ≠ 2"]);
  assert.equal(kit.evalDsl('Equation(P("z"), P("m^2-4*m+4")/P("m-2")).at(2)').ok, false);
  assert.equal(kit.evalDsl('Equation(P("z"), P("m^2-4*m+4")/P("m-2")).at(5)').formatted, "z = 3");
});

test("B3 #1: exact real roots, p > 0, shifts, family, and uncertified refusal", () => {
  const roots = kit.evalDsl('solve(P("x^3 - 3x + 1"))');
  assert.equal(roots.ok, true, roots.error);
  assert.equal(roots.value.kind, "set");
  assert.equal(roots.value.value.length, 3);
  assert.deepEqual(
    roots.value.value.map((r) => [r.kind, r.value.low, r.value.high]),
    [
      ["real_root", "-2", "-1"],
      ["real_root", "0", "1"],
      ["real_root", "1", "2"],
    ],
  );

  const pos = kit.tryMath("x^3 - 3x + 1 > 0");
  assert.equal(pos.ok, true, pos.error);
  assert.equal(pos.value.kind, "region");
  assert.match(pos.formatted, /∪.*∞\)/);

  assert.equal(kit.evalDsl('solve(P("x^3 - 3x - 2"))').formatted, "-1, 2");
  assert.equal(kit.evalDsl('solve(P("x^3 - 3x + 2"))').formatted, "-2, 1");
  const c3 = kit.evalDsl('solve(P("x^3 - 3x + 3"))');
  assert.equal(c3.ok, true);
  assert.equal(c3.value.value.length, 1);
  assert.equal(c3.value.value[0].value.low, "-3");
  assert.equal(c3.value.value[0].value.high, "-2");

  const deg17 = kit.evalDsl('solve(P("x^17 - 3x + 1"))');
  assert.equal(deg17.ok, false);
  assert.match(deg17.error, /degree 16/);
});

test("B3 #2: exponential inequalities and equations in WASM", () => {
  assert.equal(kit.tryMath("2^x > 8").formatted, "(3, ∞)");
  assert.equal(kit.tryMath("(1/2)^x >= 8").formatted, "(-∞, -3]");
  assert.equal(kit.tryMath("2^x <= 0").formatted, "∅");
  assert.equal(kit.tryMath("1^x = 1").formatted, "(-∞, ∞)");
  assert.equal(kit.tryMath("1^x = 2").formatted, "∅");
  assert.equal(kit.tryMath("2^x = 8").formatted, "3");
  assert.equal(kit.tryMath("(-2)^x > 8").ok, false);
  assert.equal(kit.tryMath("0^x > 1").ok, false);
});

test("B3 #3: periodic trig solutions, poles, and mixed-angle refusal in WASM & CLI", () => {
  const sHalf = kit.tryMath("sin(x) = 1/2");
  assert.equal(sHalf.ok, true, sHalf.error);
  assert.equal(sHalf.formatted, "π/6 + 2πk, 5π/6 + 2πk");
  assert.ok(sHalf.conditions.includes("k ∈ ℤ"), JSON.stringify(sHalf.conditions));

  assert.equal(kit.tryMath('solve(sin(x) = 1/2).within(0, 2*PI, "[]")').formatted, "π/6, 5π/6");
  assert.equal(kit.tryMath('solve(sin(x) = 0).within(0, 2*PI, "[]")').formatted, "0, π, 2π");
  assert.equal(kit.tryMath("sin(x) = 2").formatted, "∅");

  const tZero = kit.tryMath("tan(x) = 0");
  assert.equal(tZero.ok, true, tZero.error);
  assert.equal(tZero.formatted, "πk");
  assert.ok(tZero.conditions.some((c) => c === "k ∈ ℤ"));
  assert.ok(tZero.conditions.some((c) => c.includes("x ≠") && c.includes("π/2")));

  const mixed = cliTry("sin(x) = sin(30)");
  assert.equal(mixed.status, 1);
  assert.match(mixed.stdout, /Mixed angle conventions/);

  const explicit = kit.tryMath("sin(x) = sin(degrees(30))");
  assert.equal(explicit.ok, true, explicit.error);
  assert.equal(explicit.formatted, "π/6 + 2πk, 5π/6 + 2πk");
});

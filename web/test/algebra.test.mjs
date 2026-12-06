// The algebra library the kit carries: web/vendor/compute-engine-VERSION.tgz, loaded by web/algebra.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAlgebra, VERSION } from "../algebra.mjs";

test("the carried copy is the one release the loader names", () => {
  const vendor = join(dirname(fileURLToPath(import.meta.url)), "..", "vendor");
  assert.deepEqual(readdirSync(vendor).filter((name) => name.endsWith(".tgz")), [`compute-engine-${VERSION}.tgz`]);
});

test("the carried copy loads with no network and works algebra", async () => {
  const lib = await loadAlgebra();
  assert.equal(lib.version, VERSION);
  assert.equal(await loadAlgebra(), lib);   // unpacked and loaded once
  const ce = new lib.ComputeEngine();
  const lowest = ce.box(["Cancel", ["Divide", ["Subtract", ["Power", "x", 2], 9], ["Add", ["Power", "x", 2], ["Multiply", 5, "x"], 6]]]).evaluate();
  assert.deepEqual(lowest.json, ["Divide", ["Add", "x", -3], ["Add", "x", 2]]);
  assert.equal(ce.parse("\\frac{1}{3} + \\frac{1}{6}").evaluate().latex, "\\frac{1}{2}");
});

// A second opinion on the kit's own numbers with roots and π. The engine holds each exactly and proves what it
// says of it. The library works the same number out another way, to 60 digits, and the two must agree to 40 places.
test("the kit's exact numbers with roots and π have the digits the library gives", async () => {
  const K = createRequire(import.meta.url)("../core.js");
  const { F, PI, root } = K;
  const ce = new (await loadAlgebra()).ComputeEngine();
  ce.precision = 60;
  // The library's digits, as an exact fraction.
  function digitsOf(json) {
    const text = ce.box(json).N().latex.replace(/\\,|\s/g, "").replace(/\\cdot10\^\{?(-?\d+)\}?/, "e$1");
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:e(-?\d+))?$/.exec(text);
    assert.ok(m, "the library gave " + text);
    const after = (m[3] || "").slice(0, 50), power = Number(m[4] || 0);
    const value = F(BigInt(m[2] + after), 10n ** BigInt(after.length)).mul(power >= 0 ? F(10n ** BigInt(power)) : F(1n, 10n ** BigInt(-power)));
    return m[1] ? value.neg() : value;
  }
  const sqrt = (x) => ["Sqrt", x], cbrt = (x) => ["Root", x, 3];
  const numbers = [
    // two different roots, and π beside a root or itself
    [root(41).add(root(26)).add(5), ["Add", sqrt(41), sqrt(26), 5]],
    [PI.mul(root(3)), ["Multiply", "Pi", sqrt(3)]],
    [PI.pow(2), ["Power", "Pi", 2]],
    [PI.mul(F(8, 3)).sub(root(3).mul(4)), ["Subtract", ["Multiply", ["Rational", 8, 3], "Pi"], ["Multiply", 4, sqrt(3)]]],
    [root(10).sub(PI), ["Subtract", sqrt(10), "Pi"]],
    [root(2).add(root(3)).sub(PI), ["Subtract", ["Add", sqrt(2), sqrt(3)], "Pi"]],
    [root(6).mul(root(10)).add(root(15)), ["Add", ["Multiply", sqrt(6), sqrt(10)], sqrt(15)]],
    // cube roots, any root, and a number to a fraction power
    [root(20, 3), cbrt(20)],
    [root(16, 3).add(root(54, 3)), ["Add", cbrt(16), cbrt(54)]],
    [F(5).pow(F(3, 4)), ["Power", 5, ["Rational", 3, 4]]],
    [root(2).mul(root(2, 3)), ["Multiply", sqrt(2), cbrt(2)]],
    [root(F(7, 12), 5), ["Root", ["Rational", 7, 12], 5]],
    [root(-54, 3), ["Negate", cbrt(54)]],
    [root(2, 3).add(root(3, 3)).pow(3), ["Power", ["Add", cbrt(2), cbrt(3)], 3]],
    // a root of a number that has a root in it
    [root(F(3).add(root(2).mul(2))), sqrt(["Add", 3, ["Multiply", 2, sqrt(2)]])],
    [root(F(2).add(root(3))).div(2), ["Divide", sqrt(["Add", 2, sqrt(3)]), 2]],
    [root(F(4).add(root(2).mul(2))), sqrt(["Add", 4, ["Multiply", 2, sqrt(2)]])],
    [root(F(10).add(root(24)).add(root(40)).add(root(60))), sqrt(["Add", 10, sqrt(24), sqrt(40), sqrt(60)])],
    [root(F(1).add(root(2, 3)), 3), cbrt(["Add", 1, cbrt(2)])],
    [root(root(5).sub(root(3))).add(root(PI)), ["Add", sqrt(["Subtract", sqrt(5), sqrt(3)]), sqrt("Pi")]],
    [root(F(5).sub(root(5)).div(8)), sqrt(["Divide", ["Subtract", 5, sqrt(5)], 8])],
    // π, a root or a sum of them under a fraction
    [F(10).div(PI.mul(2)), ["Divide", 10, ["Multiply", 2, "Pi"]]],
    [F(1).div(PI.add(1)), ["Divide", 1, ["Add", "Pi", 1]]],
    [PI.add(2).div(PI), ["Divide", ["Add", "Pi", 2], "Pi"]],
    [root(F(50).div(PI)), sqrt(["Divide", 50, "Pi"])],
    [F(1).div(root(2).add(root(3))), ["Divide", 1, ["Add", sqrt(2), sqrt(3)]]],
    [F(6).div(root(2).add(root(3)).add(root(5))), ["Divide", 6, ["Add", sqrt(2), sqrt(3), sqrt(5)]]],
    [F(1).div(F(1).add(root(2, 3))), ["Divide", 1, ["Add", 1, cbrt(2)]]],
    [root(7).div(PI.pow(2).sub(23)), ["Divide", sqrt(7), ["Subtract", ["Power", "Pi", 2], 23]]],
    [F(1).div(root(F(4).add(root(2).mul(2))).add(PI)), ["Divide", 1, ["Add", sqrt(["Add", 4, ["Multiply", 2, sqrt(2)]]), "Pi"]]],
  ];
  for (const [mine, json] of numbers) {
    const gap = K.rounded(mine, F(1, 10n ** 45n)).sub(digitsOf(json));
    assert.ok((gap.n < 0n ? gap.neg() : gap).lt(F(1, 10n ** 40n)), `${K.tex(mine)} is not ${JSON.stringify(json)} to 40 places`);
    // What the engine writes for it reads back as the same number, and counts as written out.
    assert.ok(mine instanceof F || K.same(K.tex(mine), mine, "math"), `${K.tex(mine)} does not read back`);
  }
});

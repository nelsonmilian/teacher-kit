// The algebra library the kit carries: web/vendor/compute-engine-VERSION.tgz, loaded by web/algebra.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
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

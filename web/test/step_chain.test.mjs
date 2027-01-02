import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const kit = await loadMathEngineWasm();
const root = fileURLToPath(new URL("../..", import.meta.url));

test("chain checks each line against the previous one, including a wrong intermediate result", () => {
  for (const [start, steps, status, line, checked] of [
    ["2x + 5 = 53", ["2x=48", "x = (53 − 5) ÷ 2 = 24"], "equivalent", null, 2],
    ["2x + 5 = 53", ["2x=48", "x = 48 ÷ 2 = 23", "x = 24"], "different", 3, 1],
    ["−6x − 8 ≥ 16", ["−6x ≥ 24", "x ≥ −4", "x ≤ −4"], "different", 3, 1],
    ["x² = 9", ["x = 3"], "different", 2, 0],
    ["(x + 8)(x − 8)", ["x² − 8x + 8x − 64", "x² − 64"], "equivalent", null, 2],
    ["3 5/6 + 1 3/8", ["92/24 + 33/24", "125/24 = 5 5/24"], "equivalent", null, 2],
    ["1/3", ["2/6", "0.3333333333333333"], "different", 3, 1],
    ["x + 1", ["(x^2-1)/(x-1)"], "refused", 2, 0],
    ["1", ["1==1", "1==1==2"], "different", 3, 1],
  ]) {
    const got = kit.checkChain(start, steps);
    assert.equal(got.status, status, JSON.stringify({ start, steps, got }));
    assert.equal(got.ok, status === "equivalent");
    assert.equal(got.line, line);
    assert.equal(got.checked, checked);
    assert.equal(Boolean(got.error), !got.ok);
  }
});

test("the caller owns the starting line and must supply actual steps", () => {
  for (const [start, steps] of [
    [null, ["1"]], ["", ["1"]], ["2+3", [""]], ["x", [null]], ["1", []],
    ["x", undefined], ["x", "x"], ["x", [{ start: "1", steps: ["1"] }]],
    ["1", ["1# a", "1"]], ["x", ["1/2x"]], ["1", ["1 = = 1"]],
    ["x = 2", ["solve(x = 2)"]], ["2", ["2\n2"]], ["x", Array(33).fill("x")],
    ["x", ["x".repeat(2050)]], ["x", ["(".repeat(80) + "x" + ")".repeat(80)]],
  ]) {
    const r = kit.checkChain(start, steps);
    assert.equal(r.status, "refused", JSON.stringify(r));
    assert.equal(r.ok, false);
    assert.ok(r.error);
  }
  assert.equal(kit.checkChain("3x=12", ["x=4"]).ok, true);
});

test("source and bundled chain commands report the same errors and exit codes", () => {
  for (const script of ["src/math_engine.mjs", "plugins/teacher-kit/scripts/math_engine.mjs"]) {
    for (const [start, ...steps] of [["−2x < 6", "x > −3"], ["x²=1", "x=1"], ["x/x", "1"], ["1"]]) {
      const run = spawnSync(process.execPath, [script, "chain", start, ...steps], { cwd: root, encoding: "utf8" });
      assert.equal(run.stderr, "");
      const result = JSON.parse(run.stdout);
      assert.deepEqual(result, kit.checkChain(start, steps));
      assert.equal(run.status, result.ok ? 0 : 1);
    }
  }
});

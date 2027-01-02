import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadMathEngineWasm } from "../../src/math_engine.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const kit = await loadMathEngineWasm();
const hard = JSON.parse(readFileSync(new URL("../../tools/evals/pilot_results_hard.json", import.meta.url)));
const rows = hard.results.filter(r => r.arm === "tool");

function cli(args, script = "src/math_engine.mjs") {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8" });
  assert.equal(stderr, "");
  const firstLine = stdout.trim().split("\ninterpreted:")[0].split("   (LaTeX:")[0];
  return [status, firstLine];
}

test("the pilot's first calls on the six unfinished questions give exact answers through try", () => {
  const answers = {
    "systems-of-equations:3:104": "point: (8, 8)",
    "derivatives-power-rule:3:44": "poly: 16x^3 - 18x^2 - 16x + 6",
    "derivatives-power-rule:3:144": "poly: -24x^3 - 4x - 6",
    "derivatives-power-rule:3:174": "poly: 8x^3 + 12x^2 + 12x - 6",
    "two-step-equations:3:29": "set: -7",
    "derivatives-power-rule:3:59": "poly: -4x^3 + 6x^2 - 8x - 6",
  };
  const unfinished = rows.filter(r => !r.correct);
  assert.equal(unfinished.length, 6);
  for (const row of unfinished) {
    const expr = row.tool_calls[0].expr;
    assert.deepEqual(cli(["try", expr]), [0, answers[row.question_id]], expr);
  }
});

test("interactive notation does not change authored DSL syntax", () => {
  for (const [expr, expected] of [
    ["2(3 + 4)", "rational: 14"],
    ["3 5/6 + 1 3/8", "rational: 125/24"],
    ["−1 1/2 × 2", "rational: -3"],
    ["2√12 − √3", "radical: 3√3"],
    ["2π + π/2", "pi: 5π/2"],
    ["−7x − 8 = 41", "set: -7"],
    ["−6x − 8 ≥ 16", "region: (-∞, -4]"],
    ["expand((x + 8)(x - 8))", "poly: x^2 - 64"],
  ]) {
    assert.equal(kit.evalDsl(expr).ok, false, expr);
    assert.deepEqual(cli(["try", expr]), [0, expected], expr);
  }
});

test("the math API consumes the whole line and preserves exact typed data", () => {
  const input = "9007199254740993 1/3";
  const result = kit.evalMath(input);
  assert.deepEqual(result.value, kit.evalDsl("27021597764222980/3").value);
  const [status, json] = cli(["math", input]);
  assert.equal(status, 0);
  assert.deepEqual(JSON.parse(json), result);
  for (const expr of ["2//3", "1 # note", "1/2x", "√2x", "6÷2(1+2)", "2 3/2", "x/x", "1 = 1 = 2", "let x = 2; x", "1/0", null, ["x"]]) {
    const refused = kit.evalMath(expr);
    assert.equal(refused.ok, false, String(expr));
    assert.ok(refused.error);
    assert.equal(refused.value, null);
  }
  assert.equal(kit.evalMath("−2x = 1").formatted, "-1/2");
});

test("try preserves successful DSL calls, refusals at runtime and supplied bindings", () => {
  for (const expr of ['keep("√2", 2)', "solve(P(1, -5, 6))", "1/0", "sqrt(-1)", "return 4 * 6;"]) {
    assert.deepEqual(kit.tryMath(expr), kit.evalDsl(expr), expr);
  }
  assert.deepEqual(cli(["try", "given.x * 3", '{"given":{"x":4}}']), [0, "rational: 12"]);
  assert.equal(cli(["try", "x + 3", '{"given":{"x":4}}'])[0], 1);
  assert.match(cli(["try", "6/2(1+2)"])[1], /refused: .*division/);
  // Rewritten calls echo interpreted; strict DSL calls omit it.
  const lowered = kit.tryMath("1 < x <= 4");
  assert.equal(lowered.ok, true);
  assert.ok(lowered.interpreted && lowered.interpreted.includes("solve_ineq"));
  assert.equal(kit.tryMath("solve(P(1, -5, 6))").interpreted, undefined);
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadMathEngineWasm, tried, tryExpr } from "../../src/math_engine.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const kit = await loadMathEngineWasm();
const hard = JSON.parse(readFileSync(new URL("../../tools/evals/pilot_results_hard.json", import.meta.url)));
const exact = JSON.parse(readFileSync(new URL("../../tools/evals/fixtures/hard_exact.json", import.meta.url)));

function cliTry(expr) {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["src/math_engine.mjs", "try", expr], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(stderr, "");
  return { status, stdout: stdout.trim() };
}

test("Stream A replay: 39/39 hard pilot first calls match exact values", () => {
  const toolRows = hard.results.filter(r => r.arm === "tool" && r.tool_calls?.length);
  assert.equal(toolRows.length, 39);
  for (const row of toolRows) {
    const expr = row.tool_calls[0].expr;
    const res = kit.tryMath(expr);
    assert.equal(res.ok, true, `${row.question_id}: ${expr} -> ${res.error}`);
  }
});

test("Stream A replay: 64/64 exact reference programs match strict DSL values", () => {
  assert.equal(exact.items.length, 64);
  for (const item of exact.items) {
    const strict = kit.evalDsl(item.engine);
    const model = kit.tryMath(item.engine);
    assert.equal(strict.ok, true, `${item.id}: strict failed ${strict.error}`);
    assert.equal(model.ok, true, `${item.id}: tryMath failed ${model.error}`);
    assert.deepEqual(model.value, strict.value, item.id);
    assert.equal(model.interpreted, undefined, `${item.id}: strict call should not echo interpreted`);
  }
});

test("WASM parity: values, conditions, factor, comprehensions, lazy if, and hints", () => {
  for (const [modelSrc, strictSrc] of [
    ["let x = 3\n2x + 1", "7"],
    ["[k^2 for k in range(1, 5)]", "[1, 4, 9, 16]"],
    ["sum(k^2 for k in range(1, 5))", "30"],
    ["1 if true else 1/0", "1"],
    ["if(false, 1/0, 2)", "2"],
    ["factor(12)", "primes(12)"],
    ["factor(x^2 - 9)", 'P("x^2 - 9").factored()'],
    ["let p = x^2 - 4\nfactor(p)", 'P("x^2 - 4").factored()'],
    ["1 < x <= 4", 'P("x").where(">", 1).and(P("x").where("<=", 4))'],
    ["(x^2 - 1) / (x - 1)", 'P("x^2 - 1") / P("x - 1")'],
    ["solve((ln(x) + x).derivative())", 'solve((ln(P("x")) + P("x")).derivative())'],
    ["abs(x^2).derivative().at(0)", "0"],
  ]) {
    const m = kit.tryMath(modelSrc);
    const s = kit.evalDsl(strictSrc);
    assert.equal(m.ok, true, `${modelSrc}: ${m.error}`);
    assert.equal(s.ok, true, `${strictSrc}: ${s.error}`);
    assert.deepEqual(m.value, s.value, `${modelSrc} vs ${strictSrc}`);
    assert.equal(tried(m).split("\ninterpreted:")[0], tried(s), `formatted/conditions mismatch for ${modelSrc}`);
  }

  // CLI echoes interpreted on rewritten calls.
  const echoed = cliTry("sum(k^2 for k in range(1, 5))");
  assert.equal(echoed.status, 0);
  assert.match(echoed.stdout, /^rational: 30\ninterpreted: sum\(map\(range\(1, 5\)/);

  // Domain exclusion surfaces in model-facing output too.
  const hole = cliTry("(x^2 - 1) / (x - 1)");
  assert.equal(hole.status, 0);
  assert.match(hole.stdout, /x ≠ 1/);
  assert.match(hole.stdout, /\ninterpreted:/);

  // Refusals preserve specific hints.
  const logErr = tryExpr(kit, "log(8)");
  assert.equal(logErr.ok, false);
  assert.match(logErr.error, /ln\(x\)/);
  assert.match(logErr.error, /log\(x, 10\)/);

  const floatErr = tryExpr(kit, "float(1/3)");
  assert.equal(floatErr.ok, false);
  assert.match(floatErr.error, /unknown function 'float'/);

  const slashErr = tryExpr(kit, "10 // 3");
  assert.equal(slashErr.ok, false);
  assert.match(slashErr.error, /floor\(10\/3\)/);

  // Strict DSL stays unchanged.
  assert.equal(kit.evalDsl("factor(12)").ok, false);
  assert.equal(kit.evalDsl("1 < 2 < 3").ok, false);
  assert.equal(kit.evalDsl("1 if true else 2").ok, false);
});

test("bare multiline assignments echo interpreted bindings and refuse trailing/duplicate bindings", () => {
  const xRes = cliTry("x = 3\nx + 1");
  assert.equal(xRes.status, 0);
  assert.equal(xRes.stdout, "rational: 4\ninterpreted: let x = 3\nx + 1");

  const nRes = cliTry("n = 4\nn^2");
  assert.equal(nRes.status, 0);
  assert.equal(nRes.stdout, "rational: 16\ninterpreted: let n = 4\nn ^ 2");

  const tuple = kit.tryMath("(a, b) = (3, 4)\na + b");
  assert.equal(tuple.ok, true);
  assert.deepEqual(tuple.value, kit.evalDsl("7").value);

  const strictFlag = kit.tryMath("let flag = 1 < 2\nflag");
  assert.equal(strictFlag.ok, true);
  assert.deepEqual(strictFlag.value, kit.evalDsl("true").value);
  assert.equal(strictFlag.interpreted, undefined);

  const trailing = tryExpr(kit, "x = 3\ny = x + 1");
  assert.equal(trailing.ok, false);
  assert.match(trailing.error, /put 'y' on the last line/);

  const dup = tryExpr(kit, "x = 3\nx = 4\nx");
  assert.equal(dup.ok, false);
  assert.match(dup.error, /second value/);
});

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

test("A4 follow-up: 3x3 systems, integrate/integral signatures, .subs, and keep enhancements", () => {
  // 3x3 unique (exact eval refusal example).
  const sys3 = kit.tryMath("solve([67x + 27y + 49z = -741, -25x - 86y - 91z = -959, -85x - 73y + 18z = -681])");
  const sys3Ref = kit.evalDsl("solve_linear(Matrix([[67, 27, 49], [-25, -86, -91], [-85, -73, 18]]), [-741, -959, -681])");
  assert.equal(sys3.ok, true, sys3.error);
  assert.deepEqual(sys3.value, sys3Ref.value);

  const param3 = cliTry("solve([x + y + z = 6, 2x + 2y + 2z = 12, x - y = 1])");
  assert.equal(param3.status, 0);
  assert.match(param3.stdout, /where infinitely many solutions/);

  const incons3 = cliTry("solve([x + y + z = 6, 2x + 2y + 2z = 13, x - y = 1])");
  assert.equal(incons3.status, 0);
  assert.match(incons3.stdout, /^set: ∅/);

  // Integration signatures.
  const intRef = kit.evalDsl('P("3x^2 + 1").integral(1/3, 5/2)');
  for (const expr of [
    "integrate(3x^2 + 1, x, 1/3, 5/2)",
    "integral(3x^2 + 1, x, 1/3, 5/2)",
    "integrate(3x^2 + 1, (x, 1/3, 5/2))",
    "integrate(3x^2 + 1, 1/3, 5/2)",
    "integral(3x^2 + 1, 1/3, 5/2)",
  ]) {
    const res = kit.tryMath(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.deepEqual(res.value, intRef.value, expr);
  }
  const intBadVar = tryExpr(kit, "integrate(x^2, 2, 0, 1)");
  assert.equal(intBadVar.ok, false);
  assert.match(intBadVar.error, /integration variable must be a single letter/);

  // .subs single and multi-pair.
  const s1 = kit.tryMath("(3x^2 + 1).subs(x, 2)");
  assert.equal(s1.ok, true, s1.error);
  assert.deepEqual(s1.value, kit.evalDsl("13").value);

  const s2 = kit.tryMath("(x^2 + 2*x*y + y).subs(x, 3, y, 4)");
  assert.equal(s2.ok, true, s2.error);
  assert.deepEqual(s2.value, kit.evalDsl("37").value);

  // keep multi-pair, format hint, and non-terminating decimal hint.
  const keepMulti = cliTry('keep("a", 3 + 4, "b", 5 * 6)');
  assert.equal(keepMulti.status, 0);
  assert.match(keepMulti.stdout, /keeps a = 7, b = 30/);

  const keepBadFmt = tryExpr(kit, 'keep("a", 1/2, "bad")');
  assert.equal(keepBadFmt.ok, false);
  assert.match(keepBadFmt.error, /valid formats are:.*decimal.*money/);

  const keepNonTerm = tryExpr(kit, 'keep("a", 1/3, "decimal")');
  assert.equal(keepNonTerm.ok, false);
  assert.match(keepNonTerm.error, /round\(expr, 2\)/);
});

test("after-exact replay: 4 safe front-end fixes and 4 sharp refusal hints", () => {
  const factors = cliTry("factor(5014), factor(4145), factor(632), factor(7966)");
  assert.equal(factors.status, 0);
  assert.match(factors.stdout, /^tuple: \[\[2, 23, 109\], \[5, 829\], \[2, 2, 2, 79\], \[2, 7, 569\]\]/);

  const commaBind = kit.tryMath("x = 11471305/950006, y = 9450419/950006, z = 1004332/475003, x + y + z");
  assert.equal(commaBind.ok, true, commaBind.error);
  assert.deepEqual(commaBind.value, kit.evalDsl("11465194/475003").value);

  const reduced = kit.tryMath("reduce(-1564705/289012 + 179129/72253 - 478163/289012)");
  assert.equal(reduced.ok, true, reduced.error);
  assert.deepEqual(reduced.value, kit.evalDsl("-331588/72253").value);

  const oneEq = kit.tryMath("solve([x = gcd(1314914195, 1248395379)])");
  assert.equal(oneEq.ok, true, oneEq.error);
  assert.deepEqual(oneEq.value, kit.evalDsl("set(3017)").value);

  const badSolveArg = tryExpr(
    kit,
    "solve([28x + 28y - 93z = 420, 97x - 45y + 47z = 823, 58x - 88y - 52z = -285], x + y + z)",
  );
  assert.equal(badSolveArg.ok, false);
  assert.match(badSolveArg.error, /second argument must be a list/);
  assert.match(badSolveArg.error, /let \(x, y, z\) = solve\(/);

  const arrow = tryExpr(
    kit,
    'solve([52x + 83y - 28z = -450, -51x - 62y - 68z = -384, 67x + 78y + 75z = -223]) -> s; keep("v", round(s[0]+s[1]+s[2], 10), "decimal")',
  );
  assert.equal(arrow.ok, false);
  assert.match(arrow.error, /Right-arrow assignment \('-> s'\)/);

  const discarded = tryExpr(kit, "s = (-8769431 + 14533706 - 5039068)/596567; gcd(725207, 596567); s");
  assert.equal(discarded.ok, false);
  assert.match(discarded.error, /does nothing with it/);
  assert.match(discarded.error, /keep\("name", expr\)/);

  const badKeepName = tryExpr(kit, 'keep(54170 * 1.0865^21, round(54170 * 1.0865^21, 2), "decimal")');
  assert.equal(badKeepName.ok, false);
  assert.match(badKeepName.error, /quoted string/);
  assert.match(badKeepName.error, /keep\("v", round\(expr, 2\), "decimal"\)/);
});

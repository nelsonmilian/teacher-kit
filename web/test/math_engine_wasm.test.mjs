// Zero-install Rust/WASM checker tests + CortexJS Compute Engine differential oracle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadMathEngineWasm } from "../../src/math_engine.mjs";
import { loadAlgebra } from "../algebra.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("math_engine.wasm validates every sample pack.toml schema with zero Rust/Python runtime", async () => {
  const kit = await loadMathEngineWasm();
  assert.match(kit.version(), /^\d+\.\d+\.\d+$/);
  const samplesDir = join(ROOT, "samples");
  let count = 0;
  for (const name of readdirSync(samplesDir)) {
    const packPath = join(samplesDir, name, "pack.toml");
    if (!existsSync(packPath)) continue;
    const res = kit.validatePackToml(readFileSync(packPath, "utf8"));
    assert.equal(res.ok, true, `${name}: ${res.errors.join("; ")}`);
    count += 1;
  }
  assert.ok(count >= 15, `expected >= 15 sample packs, validated ${count}`);
});

test("math_engine.wasm enforces dimensional units, anti-restatement, cross_check distinctness, and step math", async () => {
  const kit = await loadMathEngineWasm();

  // Dimensional unit guard: area + volume is rejected at type/unit check time!
  const badDim = kit.evalDsl('qty(4, "ft") * qty(3, "ft") + qty(2, "ft") * qty(3, "ft") * qty(1, "ft")');
  assert.equal(badDim.ok, false);
  assert.match(badDim.error, /incompatible units 'sq ft' and 'cu ft'/);

  // Valid full typed-DSL pack check with kept values, trap, cross_check, and step equation verification.
  const toml = `
grade = 6
langs = ["en"]
benchmarks = ["MA.6.GR.2.4"]

[title]
en = "Unit Guard Test"

[[example]]
answer = "94"
figure = { net = "box", edges = [5, 4, 3], unit = "ft" }
unit = { en = "sq ft" }
check = '''
let (l, w, h) = figure.edges
let u = figure.unit
let tb = keep("tb", 2 * qty(l, u) * qty(w, u))
let fb = keep("fb", 2 * qty(l, u) * qty(h, u))
let lr = keep("lr", 2 * qty(w, u) * qty(h, u))
tb + fb + lr
'''
text = { en = "Find the glass area of a 5 x 4 x 3 ft closed tank." }
steps = { en = ['Add: \\(40 + 30 + 24 = {}\\) sq ft.'] }

[[problem]]
id = "p1"
level = "challenge"
form = "direct"
answer = "62"
figure = { net = "box", edges = [5, 3, 2], unit = "ft" }
unit = { en = "sq ft" }
check = '''
let (l, w, h) = figure.edges
let u = figure.unit
2 * (qty(l, u) * qty(w, u) + qty(l, u) * qty(h, u) + qty(w, u) * qty(h, u))
'''
cross_check = '''
let e = figure.edges
e[0]*e[1] + e[0]*e[1] + e[0]*e[2] + e[0]*e[2] + e[1]*e[2] + e[1]*e[2]
'''
text = { en = "Find surface area of a 5 x 3 x 2 ft tank." }
hints = { en = ["Use net.", "Pair faces.", "Add."] }
solution = { en = ['Total: \\(30 + 20 + 12 = {}\\) sq ft.'] }
work = { en = "Find face pairs and add." }

[[problem.trap]]
gives = '''
let (l, w, h) = figure.edges
l * w * h
'''
mistake = { en = "Found volume instead of surface area." }
`;
  const report = kit.checkPackToml(toml);
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.results[0].computed, "94 sq ft");
  assert.deepEqual(report.results[1].traps, ["30"]);

  // Anti-restatement + wrong inline step equation are caught cleanly.
  const badToml = toml
    .replace("Total: \\(30 + 20 + 12 = {}\\) sq ft.", "Total: \\(30 + 20 + 12 = 65\\) sq ft. Answer {}.")
    .replace('unit = { en = "sq ft" }', 'unit = { en = "cu ft" }');
  const badReport = kit.checkPackToml(badToml);
  assert.equal(badReport.ok, false);
  assert.match(badReport.results[0].errors.join(" "), /sq ft and cu ft measure different things/);
  assert.match(badReport.results[1].doubts.join(" "), /30 \+ 20 \+ 12 = 65, where 30 \+ 20 \+ 12 is 62/);
});

// Perform the subtraction at the engine's precision before converting the residual to binary64.
function agreesToTwentyPlaces(ce, expected, got) {
  const residual = ce.box(["Subtract", expected.N(), got.N()]).N().valueOf();
  return typeof residual === "number" && Math.abs(residual) < 1e-20;
}

test("differential oracle: math_engine.wasm agrees with CortexJS Compute Engine across randomized rationals, radicals, and polynomials", async () => {
  const kit = await loadMathEngineWasm();
  const ce = new (await loadAlgebra()).ComputeEngine();
  ce.precision = 40;
  const rng = mulberry32(2026);
  const randInt = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

  // 1. Randomized exact rationals vs Compute Engine
  for (let i = 0; i < 60; i++) {
    const a = randInt(-15, 15), da = randInt(1, 11);
    const b = randInt(1, 13), db = randInt(1, 11);
    const c = randInt(-11, 11), dc = randInt(1, 9);
    const wasmRes = kit.evalDsl(`(F(${a}, ${da}) + F(${b}, ${db}) * F(${c}, ${dc})) / F(${b}, ${db})`);
    assert.equal(wasmRes.ok, true, wasmRes.error);

    const ceVal = ce.box([
      "Divide",
      ["Add", ["Rational", a, da], ["Multiply", ["Rational", b, db], ["Rational", c, dc]]],
      ["Rational", b, db],
    ]).simplify();
    const wasmCe = ce.parse(wasmRes.latex).simplify();
    assert.equal(
      ce.box(["Equal", ceVal, wasmCe]).evaluate().symbol,
      "True",
      `rational mismatch: wasm=${wasmRes.latex} ce=${ceVal.latex}`,
    );
  }

  // 2. Randomized radicals & rationalizations vs Compute Engine (absolute residual below 1e-20)
  const rads = [2, 3, 5, 6, 7, 8, 12, 18, 20, 27, 32, 45];
  for (let i = 0; i < 40; i++) {
    const r1 = rads[randInt(0, rads.length - 1)];
    const r2 = rads[randInt(0, rads.length - 1)];
    const k1 = randInt(1, 5), k2 = randInt(1, 5);
    const wasmRes = kit.evalDsl(`(${k1} * sqrt(${r1}) + ${k2} * sqrt(${r2})) / (${k1} + sqrt(2))`);
    assert.equal(wasmRes.ok, true, wasmRes.error);

    const expectedN = ce.parse(`\\frac{${k1}\\sqrt{${r1}} + ${k2}\\sqrt{${r2}}}{${k1} + \\sqrt{2}}`);
    const gotN = ce.parse(wasmRes.latex);
    assert.ok(
      agreesToTwentyPlaces(ce, expectedN, gotN),
      `radical mismatch: wasm=${wasmRes.latex} (${gotN}) vs ce (${expectedN})`,
    );
  }

  // 3. Randomized polynomials (product, derivative, definite integral) vs Compute Engine
  for (let i = 0; i < 40; i++) {
    const c0 = randInt(-6, 6), c1 = randInt(-6, 6), c2 = randInt(-5, 5), c3 = randInt(-4, 4);
    const xv = randInt(-5, 5);
    const wasmDeriv = kit.evalDsl(`poly_eval(poly_deriv(P(${c3}, ${c2}, ${c1}, ${c0})), ${xv})`);
    assert.equal(wasmDeriv.ok, true, wasmDeriv.error);
    const ceDeriv = ce.box(["D", ["Add", c0, ["Multiply", c1, "x"], ["Multiply", c2, ["Power", "x", 2]], ["Multiply", c3, ["Power", "x", 3]]], "x"]).subs({ x: xv }).evaluate();
    assert.equal(
      ce.box(["Equal", ceDeriv, ce.parse(wasmDeriv.latex)]).evaluate().symbol,
      "True",
      `poly deriv mismatch at x=${xv}: wasm=${wasmDeriv.latex} ce=${ceDeriv.latex}`,
    );
  }

  // 4. Exact complex arithmetic vs Compute Engine
  for (let i = 0; i < 30; i++) {
    const a = randInt(-6, 6), b = randInt(-6, 6), c = randInt(1, 5), d = randInt(-5, 5);
    const wasmC = kit.evalDsl(`Complex(${a}, ${b}) * Complex(${c}, ${d})`);
    assert.equal(wasmC.ok, true, wasmC.error);
    const ceC = ce.box(["Multiply", ["Complex", a, b], ["Complex", c, d]]).evaluate();
    const gotRe = wasmC.value.kind === "complex" ? wasmC.value.value.re : wasmC.value.value;
    const gotIm = wasmC.value.kind === "complex" ? wasmC.value.value.im : "0";
    assert.equal(
      ce.box(["Equal", ceC, ce.parse(`${gotRe} + (${gotIm})i`)]).evaluate().symbol,
      "True",
      `complex mismatch: wasm=${wasmC.formatted} ce=${ceC.latex}`,
    );
  }

  // 5. Exact special-angle trig across all multiples of 15° vs Compute Engine
  for (let deg = 0; deg < 360; deg += 15) {
    const s = kit.evalDsl(`sin(${deg})`);
    const c = kit.evalDsl(`cos(${deg})`);
    assert.equal(s.ok && c.ok, true);
    const rad = `\\frac{${deg}\\pi}{180}`;
    assert.ok(Math.abs(ce.parse(s.latex).N().valueOf() - ce.parse(`\\sin(${rad})`).N().valueOf()) < 1e-12, `sin(${deg})`);
    assert.ok(Math.abs(ce.parse(c.latex).N().valueOf() - ce.parse(`\\cos(${rad})`).N().valueOf()) < 1e-12, `cos(${deg})`);
  }

  // 6. Machine-verified two-column algebraic proofs via WASM (closing Gap #2)
  const goodProof = kit.verifyProof([
    { statement: "3(x - 2) + 4 = 13", reason: "Given" },
    { statement: "3x - 6 + 4 = 13", reason: "Distributive Property" },
    { statement: "3x - 2 = 13", reason: "Combine like terms" },
    { statement: "3x = 15", reason: "Addition Property of Equality" },
    { statement: "x = 5", reason: "Division Property of Equality" },
  ]);
  assert.equal(goodProof.ok, true, JSON.stringify(goodProof));

  const badProof = kit.verifyProof([
    { statement: "2x + 3 = 11", reason: "Given" },
    { statement: "2x = 14", reason: "Subtraction Property of Equality" },
    { statement: "x = 4", reason: "Division Property of Equality" },
  ]);
  assert.equal(badProof.ok, false);
  assert.match(badProof.errors[0], /line 2/);
});

test("a checker = \"dsl\" pack's pictures and LaTeX are checked by the engine that draws them", async () => {
  const K = (await import("node:module")).createRequire(import.meta.url)("../core.js");
  const pack = {
    checker: "dsl", langs: ["en"], title: { en: "Tanks \\(\\frac{1}{2\\)" },
    problem: [{
      id: "p1", answer: "17", check: "given.a + given.b + given.c", given: { a: 3, b: 4, c: 10 },
      text: { en: "A triangle has sides 3, 4 and 10. What is its perimeter?" },
      hints: { en: ["Add \\(3 + 4 + 10\\).", "Add.", "Add all three \\(\\fracc{1}{2}\\)."] },
      figure: { shape: [[0, 0], [4, 0], [0, 3]], sides: ["3", "4", "10"] },
    }],
  };
  const drawn = K.drawnChecks(pack);
  const p1 = drawn.find((one) => one.id === "p1");
  assert.ok(p1.notes.some((n) => /no triangle has those/.test(n)), JSON.stringify(drawn));
  assert.ok(p1.notes.some((n) => /Hint 3 has LaTeX a page cannot typeset/.test(n)), JSON.stringify(drawn));
  assert.ok(drawn.some((one) => one.id === "the pack" && one.notes.some((n) => /The title has LaTeX/.test(n))), JSON.stringify(drawn));
  // Merged into the answers' results, a note fails the problem it is about.
  const merged = K.withDrawn([{ id: "p1", ok: true, notes: [], doubts: [] }], drawn);
  assert.equal(merged.find((one) => one.id === "p1").ok, false);
  assert.ok(merged.some((one) => one.id === "the pack" && !one.ok));
});

test("the radical oracle distinguishes a perturbation below binary64 resolution", async () => {
  const ce = new (await loadAlgebra()).ComputeEngine();
  ce.precision = 40;
  const exact = ce.parse("\\sqrt{3}");
  assert.ok(agreesToTwentyPlaces(ce, exact, ce.parse("\\sqrt{27}/3")));
  assert.equal(agreesToTwentyPlaces(ce, exact, ce.parse("\\sqrt{3} + 10^{-18}")), false);
});

test("math_engine.wasm evaluates pure rational arithmetic through the proved fraction path", async () => {
  const kit = await loadMathEngineWasm();
  for (const [expr, expected] of [
    ["3/4 + 2/5", "23/20"],
    ["0.8 / 0.008", "100"],
    ["(-3/4) / (9/8)", "-2/3"],
    ["(1/2 + 1/3) * 12 - 7", "3"],
    ["2.5 - 3 * 0.25 + 1/4", "2"],
  ]) {
    const res = kit.evalDsl(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.equal(res.formatted, expected, `${expr}: got ${res.formatted}`);
  }
  const divZero = kit.evalDsl("5 / (3 - 3)");
  assert.equal(divZero.ok, false);
  assert.match(divZero.error, /divide by zero|division by zero/i);
});

test("math_engine.wasm exercises Tier 1 proved checker paths (order, divisibility, rounding, numeration, subst, measure)", async () => {
  const kit = await loadMathEngineWasm();
  for (const [expr, expected] of [
    ["abs(-7/3)", "7/3"],
    ["gcd(48, 18)", "6"],
    ["lcm(12, 18)", "36"],
    ["mod(17, 5)", "2"],
    ["round(2.5)", "3"],
    ["round(-2.5)", "-3"],
    ["round(3.145, 2)", "63/20"],
    ['qty(2, "ft") + qty(6, "in")', "5/2 ft"],
    ['qty(10, "mi") / qty(2, "hr")', "5 mi/hr"],
    ["if 3/4 < 4/5 { 1 } else { 0 }", "1"],
    ["if 2/3 <= 4/6 { 1 } else { 0 }", "1"],
  ]) {
    const res = kit.evalDsl(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.equal(res.formatted, expected, `${expr}: got ${res.formatted}`);
  }
  const substToml = `
grade = 6
langs = ["en"]
benchmarks = ["MA.6.AR.1.3"]

[title]
en = "Tier 1 Checked Paths"

[[problem]]
id = "p1"
level = "practice"
form = "direct"
answer = "17"
given = { a = 3, b = 4, c = 5 }
check = "given.a * given.b + given.c"
text = { en = "Evaluate 3 * 4 + 5." }
hints = { en = ["Multiply first.", "Add 5.", "Check."] }
solution = { en = ["Result is {}."] }
work = { en = "3 * 4 + 5 = 17." }

[[problem]]
id = "p2"
level = "practice"
form = "direct"
answer = "$30.75"
show_as = "money"
check = "123 / 4"
text = { en = "Divide $123 equally among 4 friends." }
hints = { en = ["Divide 123 by 4.", "Write as dollars and cents.", "Check."] }
solution = { en = ["Each share is {}."] }
work = { en = "123 / 4 = $30.75." }

[[problem]]
id = "p3"
level = "practice"
form = "direct"
answer = "2 3/4"
show_as = "mixed"
check = "11 / 4"
text = { en = "Write 11/4 as a mixed number." }
hints = { en = ["Divide 11 by 4.", "Keep remainder over 4.", "Check."] }
solution = { en = ["Mixed form is {}."] }
work = { en = "11/4 = 2 3/4." }
`;
  const report = kit.checkPackToml(substToml);
  assert.equal(report.ok, true, JSON.stringify(report, null, 2));
  assert.equal(report.results[0].computed, "17");
  assert.equal(report.results[1].computed, "$30.75");
  assert.equal(report.results[2].computed, "2 3/4");
});

test("math_engine.wasm exercises Tier 2 (K-8 complete) proved checker paths (complex, linalg, poly, geom, mensuration, exponents, stats, data)", async () => {
  const kit = await loadMathEngineWasm();
  for (const [expr, expected] of [
    ["Complex(3, 4) * Complex(1, -2)", "11 - 2i"],
    ["Complex(11, -2) / Complex(1, -2)", "3 + 4i"],
    ["dot(Vector(2, 3), Vector(4, -1))", "5"],
    ["cross(Vector(2, 3), Vector(4, -1))", "-14"],
    ["det(Matrix([[2, 1], [5, 3]]))", "1"],
    ["poly_eval(P(1, -3, 2), 4)", "6"],
    ["slope(Point(1, 2), Point(3, 8))", "3"],
    ["midpoint(Point(1, 2), Point(5, 6))", "(3, 4)"],
    ["area([Point(0, 0), Point(4, 0), Point(0, 3)])", "6"],
    ["(2/3)^3", "8/27"],
    ["mean([2, 4, 6, 8])", "5"],
    ["median([1, 3, 9, 11])", "6"],
    ["variance([2, 4, 4, 4, 5, 5, 7, 9])", "4"],
    ["factorial(6)", "720"],
    ["arrange(5, 2)", "20"],
    ["choose(5, 2)", "10"],
  ]) {
    const res = kit.evalDsl(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.equal(res.formatted, expected, `${expr}: got ${res.formatted}`);
  }
});

test("math_engine.wasm exercises Track A strict K-8 runtime-enforced paths (all 7 partials + 19 K-8 capabilities)", async () => {
  const kit = await loadMathEngineWasm();
  for (const [expr, expected] of [
    ["rect_area(4, 7)", "28"],
    ["triangle_area(6, 5)", "15"],
    ["trapezoid_area(3, 5, 4)", "16"],
    ["section_point(Point(0, 0), Point(6, 3), 1, 2)", "(2, 1)"],
    ["line_relation(2, -1/2)", "perpendicular"],
    ["cond_prob(1/6, 1/2)", "1/3"],
    ["is_independent(1/3, 1/2, 1/6)", "true"],
    ["is_independent(1/2, 1/2, 1/6)", "false"],
    ["unit_rate(150, 3)", "50"],
    ["proportion(2, 3, 8)", "12"],
    ["relative_freq(3, 12)", "1/4"],
    ["Data(1, 2, 2, 4).relativeFrequency(2)", "1/2"],
    ["histogram([1, 2, 6, 10], 0, 10, 5)", "2, 2"],
    ["histogram([0, 5, 10], 0, 10, 5)", "1, 2"],
    ["triangle_class(3, 4, 5)", "scalene"],
    ["polygon_perimeter([3, 4, 5])", "12"],
    ["prism_volume(12, 5)", "60"],
    ["box_surface_area(2, 3, 4)", "52"],
    ["pyramid_volume(12, 5)", "20"],
    ["angle_pair(\"complementary\", 35)", "55"],
    ["polygon_angle_sum(5)", "540"],
    ["similar_sss([3, 4, 5], [6, 8, 10])", "2"],
    ["hypotenuse(3, 4)", "5"],
    ["hypotenuse(2, 4)", "2√5"],
    ["point_on_circle(Point(0, 0), 5, Point(3, 4))", "true"],
    ["arc_sector(90, 36)", "9"],
    ["count_groups([4, 4, 4])", "12"],
    ["equal_share(15, 4)", "15/4"],
    ["avg_rate(1, 3, 4, 15)", "4"],
    ["affine_model(3, 4, 2)", "14"],
    ["arith_seq(2, 3, 4).sum", "40"],
    ["geom_seq(2, 3, 3).term", "54"],
    ["sample_inference(15, 50, 400, 1/20).pop_est", "120"],
    ["Relation([[1, 2], [2, 4], [3, 6]]).function()", "true"],
    ["image(Point(2, 3), \"rotate 90\")", "(-3, 2)"],
    ["Machine(\"+ 5\").in(12)", "7"],
    ["expanded(\"4025\").value()", "4025"],
    ["expanded(\"40.25\").value()", "161/4"],
    ["expanded(\"40.25\").places().value()", "161/4"],
    ["expanded(\"1234567890123456789012345678901234567890\").value()", "1234567890123456789012345678901234567890"],
  ]) {
    const res = kit.evalDsl(expr);
    assert.equal(res.ok, true, `${expr}: ${res.error}`);
    assert.equal(res.formatted, expected, `${expr}: got ${res.formatted}`);
  }
});

test("math_engine.wasm names the proved checkers each check passed, and answers a failed operation without a trap", async () => {
  const kit = await loadMathEngineWasm();
  const problem = (id, answer, given, check) => ({ id, level: "practice", form: "direct", answer, given, check,
    text: { en: "Work it out from " + Object.keys(given).map(k => `{given.${k}}`).join(" and ") + "." } });
  const report = kit.checkPackJson({ checker: "dsl", langs: ["en"], problem: [
    problem("sum", "5/4", { a: 3, b: 7, parts: 8 }, "given.a / given.parts + given.b / given.parts"),
    problem("steps", "-2", { a: 3, b: 5 }, "let d = given.a - given.b\nd"),
    problem("power", "0", { base: 0, exp: 5 }, "given.base ^ given.exp"),
    problem("around", "12", { a: 3, b: 4, c: 5 }, "polygon_perimeter([given.a, given.b, given.c])"),
    problem("by-hand", "12", { a: 3, b: 4, c: 5 }, "given.a + given.b + given.c"),
  ] });
  const passed = Object.fromEntries(report.results.map(r => [r.id, r.certified || []]));
  assert.ok(report.results.every(r => r.ok), JSON.stringify(report.results.map(r => r.errors)));
  assert.deepEqual(passed.sum, ["check_same", "eval_subst", "eval_subst:add", "eval_subst:div"]);
  assert.deepEqual(passed.steps, ["check_difference"]);
  assert.ok(passed.power.includes("check_int_pow"), passed.power);
  assert.ok(passed.around.includes("check_perimeter"), passed.around);
  // The same perimeter added by hand is right and passes no perimeter checker.
  assert.ok(!passed["by-hand"].includes("check_perimeter") && passed["by-hand"].includes("eval_subst:add"));
  // Operations with no value are answered in words. The instance goes on working after each.
  for (const expr of ["1 / 0", "0 ^ 0", "0 ^ (-1)", "mod(7, 0)", "floor(1 / 0)"]) {
    const out = kit.evalDsl(expr);
    assert.equal(out.ok, false, expr);
    assert.ok(out.error && out.value === null, expr);
  }
  assert.equal(kit.evalDsl("floor(7 / 2) + ceil(7 / 2) + mod(7, 2)").formatted, "8");
  assert.equal(kit.evalDsl("-(3 / 4) - 1 / 4").formatted, "-1");
});

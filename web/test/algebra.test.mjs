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

// A second opinion on the exact sines, cosines and tangents. The engine builds each from square roots and proves
// what it says of it. The library works the same angle out as a decimal, to 60 digits, and the two must agree to
// 40 places: at every multiple of 3 degrees, and at angles halved from those.
test("the kit's exact sines, cosines and tangents have the digits the library gives", async () => {
  const K = createRequire(import.meta.url)("../core.js");
  const { F } = K;
  const ce = new (await loadAlgebra()).ComputeEngine();
  ce.precision = 60;
  function digitsOf(json) {
    const text = ce.box(json).N().latex.replace(/\\,|\s/g, "").replace(/\\cdot10\^\{?(-?\d+)\}?/, "e$1");
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:e(-?\d+))?$/.exec(text);
    assert.ok(m, "the library gave " + text);
    const after = (m[3] || "").slice(0, 50), power = Number(m[4] || 0);
    const value = F(BigInt(m[2] + after), 10n ** BigInt(after.length)).mul(power >= 0 ? F(10n ** BigInt(power)) : F(1n, 10n ** BigInt(-power)));
    return m[1] ? value.neg() : value;
  }
  // Each angle is a fraction of π: top over bottom.
  const angles = [];
  for (let k = 0; k < 120; k++) { angles.push([k, 60]); }
  angles.push([1, 8], [3, 8], [5, 8], [1, 16], [5, 16], [1, 24], [7, 24], [1, 120], [7, 120], [1, 240], [77, 240]);
  let seen = 0;
  for (const [top, bottom] of angles) {
    for (const [name, head] of [["sin", "Sin"], ["cos", "Cos"], ["tan", "Tan"]]) {
      if (name === "tan" && (2 * top) % bottom === 0 && ((2 * top) / bottom) % 2 === 1) { continue; }   // no tangent at a quarter turn
      const mine = K.runCheck(`return ${name}(PI.mul(F(${top}, ${bottom})));`);
      assert.equal(mine.error, undefined, `${name} of ${top}π/${bottom}: ${mine.error}`);
      const gap = K.rounded(mine.value, F(1, 10n ** 45n)).sub(digitsOf([head, ["Multiply", ["Rational", top, bottom], "Pi"]]));
      assert.ok((gap.n < 0n ? gap.neg() : gap).lt(F(1, 10n ** 40n)), `${name} of ${top}π/${bottom}, ${K.tex(mine.value)}, is not the library's to 40 places`);
      seen += 1;
    }
  }
  assert.ok(seen > 380, String(seen));
});

// And on complex numbers: the library reads each expression and works it out its own way.
test("the kit's complex numbers are the ones the library gives", async () => {
  const K = createRequire(import.meta.url)("../core.js");
  const ce = new (await loadAlgebra()).ComputeEngine();
  const pairs = [
    ["return Complex(3, 2).div(Complex(1, -1));", "\\frac{3 + 2i}{1 - i}"],
    ["return Complex(3, 2).mul(Complex(1, -1));", "(3 + 2i)(1 - i)"],
    ["return I.pow(23);", "i^{23}"],
    ["return Complex(1, 1).pow(8);", "(1 + i)^8"],
    ["return F(1).div(I);", "\\frac{1}{i}"],
    ["return Complex(2, -3).pow(3);", "(2 - 3i)^3"],
    ["return Complex(5, -1).div(Complex(2, 3));", "\\frac{5 - i}{2 + 3i}"],
    ["return Complex(F(1, 2), F(-3, 4)).pow(-2);", "(\\frac{1}{2} - \\frac{3}{4}i)^{-2}"],
    ["return Complex(1, 2).mul(Complex(3, -1)).sub(Complex(4, 4).div(Complex(1, 1)));", "(1 + 2i)(3 - i) - \\frac{4 + 4i}{1 + i}"],
    ["return Complex(7, 24).abs();", "|7 + 24i|"],
    ["return Complex.polar(2, PI.div(3)).pow(5);", "(1 + \\sqrt{3}i)^5"],
  ];
  for (const [code, latex] of pairs) {
    const mine = K.runCheck(code), theirs = ce.parse(latex).N();   // as a decimal: it leaves a power of a root as it is written
    assert.equal(mine.error, undefined, code + ": " + mine.error);
    const z = mine.value;
    assert.ok(Math.abs(z.re().toNumber() - theirs.re) < 1e-9 && Math.abs(z.im().toNumber() - theirs.im) < 1e-9, `${code} gives ${K.tex(z)}, and the library ${theirs.latex}`);
  }
  // The roots of a polynomial, as the library finds them.
  for (const [mine, latex] of [["P(1, -2, 5)", "x^2 - 2x + 5"], ["P(1, 1, 1)", "x^2 + x + 1"], ["P(2, -2, 5)", "2x^2 - 2x + 5"], ["P(1, 0, 12)", "x^2 + 12"]]) {
    const roots = K.runCheck(`return ${mine}.complexRoots();`).value.items, theirs = ce.parse(latex).solve("x").map((w) => w.N());
    assert.equal(theirs.length, roots.length, latex);
    for (const z of roots) {
      assert.ok(theirs.some((w) => Math.abs(z.re().toNumber() - w.re) < 1e-9 && Math.abs(z.im().toNumber() - w.im) < 1e-9), `${K.tex(z)} is not a root of ${latex} for the library`);
    }
  }
});

// And on polynomials: derivatives, division with a remainder, limits and areas, each worked out by the library its
// own way and set beside the kit's at several numbers.
test("the kit's derivatives, divisions, limits and areas of polynomials are the ones the library gives", async () => {
  const K = createRequire(import.meta.url)("../core.js");
  const ce = new (await loadAlgebra()).ComputeEngine();
  const at = (expr, x) => expr.subs({ x }).N().re;
  const mine = (code, x) => { const out = K.runCheck(`var f = ${code}; return f.at ? f.at(F("${x}")) : f;`); assert.equal(out.error, undefined, code + ": " + out.error); return out.value.toNumber(); };
  const close = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
  const polys = [
    ["P(1, 0, -3, 0)", "x^3 - 3x"], ["P(3, 0, 0, -2, 5)", "3x^4 - 2x + 5"], ["P(1, -3, 0, 4)", "x^3 - 3x^2 + 4"], ["P(2, -12, 19)", "2x^2 - 12x + 19"],
    ["P(F(1, 2), 0, -2, 1)", "\\frac{1}{2}x^3 - 2x + 1"], ["P(1, 0, 2, 0, 1)", "x^4 + 2x^2 + 1"], ["P(-1, 4, 0, 0, 7, -2)", "-x^5 + 4x^4 + 7x - 2"], ["P(6, -5)", "6x - 5"],
  ];
  const points = ["2", "-3", "0.5", "1.25"];
  let seen = 0;
  for (const [code, latex] of polys) {
    const slope = ce.box(["D", ce.parse(latex).json, "x"]).evaluate();
    for (const x of points) { assert.ok(close(mine(`${code}.derivative()`, x), at(slope, Number(x))), `the derivative of ${latex} at ${x}`); seen += 1; }
    const area = ce.parse(`\\int_{-1}^{2} (${latex}) dx`).evaluate().N().re;
    assert.ok(close(mine(`${code}.integral(-1, 2)`, "0"), area), `the area under ${latex}`);
    seen += 1;
    for (const [by, under] of [["P(1, -2)", "x - 2"], ["P(2, 1)", "2x + 1"], ["P(1, 0, 1)", "x^2 + 1"]]) {
      const quotient = ce.box(["PolynomialQuotient", ce.parse(latex).json, ce.parse(under).json, "x"]).evaluate();
      const left = ce.box(["PolynomialRemainder", ce.parse(latex).json, ce.parse(under).json, "x"]).evaluate();
      for (const x of points) {
        assert.ok(close(mine(`${code}.quotient(${by})`, x), at(quotient, Number(x))), `the quotient of ${latex} by ${under} at ${x}`);
        assert.ok(close(mine(`${code}.remainder(${by})`, x), at(left, Number(x))), `the remainder of ${latex} by ${under} at ${x}`);
        seen += 2;
      }
    }
  }
  // Limits at a hole, at any other place, and far out.
  const limits = [
    ["P(1, 0, -3, 2).div(P(1, -1, -1, 1))", "\\frac{x^3 - 3x + 2}{x^3 - x^2 - x + 1}", ["1", "0", "2"]],
    ["P(1, 0, -1).div(P(1, -1))", "\\frac{x^2 - 1}{x - 1}", ["1", "-1"]],
    ["P(1, -5, 6).div(P(1, 0, -9))", "\\frac{x^2 - 5x + 6}{x^2 - 9}", ["3", "0"]],
    ["P(2, 1).div(P(1, -3))", "\\frac{2x + 1}{x - 3}", ["0", "\\infty"]],
    ["P(3, 0, 1).div(P(2, 0, -5))", "\\frac{3x^2 + 1}{2x^2 - 5}", ["\\infty"]],
    ["P(1, 0).div(P(1, 0, 1))", "\\frac{x}{x^2 + 1}", ["\\infty", "1"]],
  ];
  for (const [code, latex, places] of limits) {
    for (const place of places) {
      const out = K.runCheck(`return limit(${code}, ${place === "\\infty" ? "Infinity" : place});`), theirs = ce.parse(`\\lim_{x \\to ${place}} ${latex}`).evaluate().N().re;
      assert.equal(out.error, undefined, out.error);
      assert.ok(close(out.value.toNumber(), theirs), `the limit of ${latex} at ${place}: ${K.tex(out.value)} here, ${theirs} for the library`);
      seen += 1;
    }
  }
  assert.ok(seen > 240, "only " + seen + " were compared");
});

// A second opinion on factoring in one letter. The kit finds its factors by its own steps and multiplies them back.
// The library factors the same polynomial its own way, and the two must find the same factors, each as often. A
// factor is told by what it comes to at three numbers, one over another, so a number in front does not matter.
test("the kit's factors of a polynomial in one letter are the ones the library finds", async () => {
  const K = createRequire(import.meta.url)("../core.js");
  const ce = new (await loadAlgebra()).ComputeEngine();
  const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const inOrder = (list) => list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function theirs(latex) {
    let top = ce.box(["Factor", ce.box(["Expand", ce.parse(latex).json]).evaluate().json]).evaluate().json;
    while (Array.isArray(top) && top[0] === "Negate") { top = top[1]; }
    const out = [];
    for (const part of Array.isArray(top) && top[0] === "Multiply" ? top.slice(1) : [top]) {
      const [base, power] = Array.isArray(part) && part[0] === "Power" ? [part[1], part[2]] : [part, 1];
      if (typeof base === "number" || (Array.isArray(base) && base[0] === "Rational")) { continue; }
      const at = (x) => ce.box(base).subs({ x }).N().re;
      out.push([at(7) / at(11), at(13) / at(11), power]);
    }
    return inOrder(out);
  }
  function mine(code) {
    const out = K.runCheck(`return ${code}.factored();`);
    assert.equal(out.error, undefined, code + ": " + out.error);
    return [K.tex(out.value), inOrder(out.value.factors.map((pair) => {
      const ratio = (a, b) => { const v = pair[0].at(a).div(pair[0].at(b)); return Number(v.n * 10n ** 15n / v.d) / 1e15; };
      return [ratio(7, 11), ratio(13, 11), pair[1]];
    }))];
  }
  // A polynomial as the kit writes it, for the library to read.
  const latexOf = (code) => K.tex(K.runCheck(`return ${code};`).value);
  const fixed = [
    "P(1, 0, 5, 0, 4)", "P(1, 0, 0, 0, 4)", "P(4, 0, 0, 0, 1)", "P(1, 0, 1, 0, 1)", "P(1, 0, 0, 0, 0, 0, -1)", "P(1, 0, 0, 0, 0, 0, -64)", "P(1, 0, 0, 0, 0, 0, 0, 0, -256)",
    "P(1, 0, 0, 0, 1, 0, 0, 0, 1)", "P(1, 0, -10, 0, 1)", "P(1, 0, 0, 0, 1)", "P(1, 1, 1, 1, 1)", "P(6, 0, 12, 0, 6, 0)", "P(1, 0, -5, 0, 6)", "P(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1)",
    "P(1, 0, 0, 0, 0, 0, 0, 0, 0, 1)", "P(1, 0, 0, 0, 0, 1, 1)", "P(1, 0, -40, 0, 352, 0, -960, 0, 576)", "P(2, 3, 5).mul(P(3, -1, 4)).mul(P(1, 0, 0, 2))", "P(6, 0, 6, 0, 6).mul(P(1, 0, -1, 1))",
    "P(1, 1, 1).pow(2).mul(P(1, 0, 1))", "P(1, 0, -2).pow(3).mul(P(2, 1)).mul(P(1, 0, 0, 0, 2))", "P(3, -2, 5).mul(P(2, 4, 7)).mul(P(5, 0, 0, 1, -1))", "P(1, 0, 0, 1, 1).mul(P(1, 1, 0, 0, 1))",
  ];
  // And products made at random: three or four polynomials of degree 1 to 5, multiplied out.
  let state = 77;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const int = (low, high) => low + Math.floor(rnd() * (high - low + 1));
  const poly = () => "P(" + Array.from({ length: int(2, 6) }, (_, i) => (i ? int(-6, 6) : int(1, 4))).join(", ") + ")";
  const made = Array.from({ length: 40 }, () => { const parts = Array.from({ length: int(2, 4) }, poly); return parts.join(".mul(") + ")".repeat(parts.length - 1); });
  let seen = 0, same = 0;
  for (const code of fixed.concat(made)) {
    const latex = latexOf(code);
    if (!/x/.test(latex)) { continue; }
    const [written, kit] = mine(code), library = theirs(latex);
    seen += 1;
    // The library leaves a few unfactored that the kit factors, and the kit's are multiplied back before they are
    // handed over. It must never find more than the kit does.
    assert.ok(kit.length >= library.length, `${latex}: the library finds more factors than ${written}`);
    if (kit.length === library.length) {
      assert.ok(kit.every((one, i) => near(one[0], library[i][0]) && near(one[1], library[i][1]) && one[2] === library[i][2]), `${latex}: ${written} is not what the library finds`);
      same += 1;
    }
  }
  assert.ok(seen >= 60 && same >= seen - 3, `${same} of ${seen} were the same`);
});

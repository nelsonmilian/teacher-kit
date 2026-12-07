// Complete factoring and the roots it gives, beside the Compute Engine's factors and roots found as decimals.
// One kind of tools/random_battery.mjs, which says how to run it.
//
// Each round asks three things:
//   1. In one letter, seven polynomials: products of factors made at random, of high degree, with large numbers,
//      x^n less a number, a polynomial in a power of x, and one made whole. Each is factored, the factors multiply
//      back to it, and they are the factors the library finds. Where the two differ the kit has to be the one with
//      more factors: the library leaves some polynomials as they went in.
//   2. In two or three letters, a product of up to three factors: it is factored into at least as many, they
//      multiply back, each factor is seen not to factor (with numbers put in for all letters but one, the library
//      cannot factor what is left), the answer is read back as written and turned round, and neither the product
//      multiplied out nor a changed one is taken for it.
//   3. Roots: every exact root of a product of factors is a root, exactly, and none is missing beside roots found
//      as decimals another way (Durand and Kerner's). Its factorings over the complex numbers and over the reals
//      are read back.
// And once, the same every run: twelve polynomials known to be hard, which factor modulo every prime and not over
// the whole numbers.
export const about = "factoring in one letter and several, and roots, beside the library's factors and roots found as decimals";
export const usual = 40;
export const library = true;

export async function make(ctx) {
  const { K, count, fault, timed, flags } = ctx, { P } = K, ce = await ctx.engine();
  let seed = 1;
  function rand() { seed = (seed + 0x6D2B79F5) | 0; let v = Math.imul(seed ^ (seed >>> 15), 1 | seed); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }
  function pick(low, high) { return low + Math.floor(rand() * (high - low + 1)); }
  function nonzero(low, high) { let v = 0; while (!v) { v = pick(low, high); } return v; }
  const refused = (what, error) => { if (flags.past) { console.log("PAST", what, "->", error.message.slice(0, 200)); } };

  // --- one letter ---
  function randomPoly(degree, size, letter = "x") {
    const coefs = [nonzero(1, size)];
    for (let i = 0; i < degree; i++) { coefs.push(pick(-size, size)); }
    if (coefs[coefs.length - 1] === 0 && rand() < 0.8) { coefs[coefs.length - 1] = nonzero(-size, size); }
    return letter === "x" ? P(...coefs) : coefs.reduce((sum, c, i) => sum.add(P(letter).pow(degree - i).mul(c)), P(0).mul(0));
  }
  function productOf(factored) {
    return factored.factors.reduce((all, pair) => all.mul(pair[0].pow(pair[1])), P("x").mul(0).add(factored.front));
  }
  // The library's factors of a polynomial in x, as fingerprints: what each comes to at three numbers, with its power.
  function libraryPrints(tex) {
    const json = ce.box(["Factor", ce.box(["Expand", ce.parse(tex).json]).evaluate().json]).evaluate().json;
    let top = json;
    while (Array.isArray(top) && top[0] === "Negate") { top = top[1]; }
    const parts = Array.isArray(top) && top[0] === "Multiply" ? top.slice(1) : [top];
    const out = [];
    for (const part of parts) {
      const [base, power] = Array.isArray(part) && part[0] === "Power" ? [part[1], part[2]] : [part, 1];
      if (typeof base === "number" || (Array.isArray(base) && base[0] === "Rational")) { continue; }
      const at = (n) => ce.box(base).subs({ x: n }).N().re;
      out.push([at(7) / at(11), at(13) / at(11), power]);
    }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  function kitPrints(factored) {
    return factored.factors.map((pair) => {
      const ratio = (a, b) => { const v = pair[0].at(a).div(pair[0].at(b)); return Number(v.n * 10n ** 15n / v.d) / 1e15; };
      return [ratio(7, 11), ratio(13, 11), pair[1]];
    }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  function oneLetterRound(make_, label) {
    let whole;
    try { whole = make_(); } catch (error) { count("made wrong"); return; }
    if (!whole.letters().length) { return; }
    let found;
    try { found = timed("to factor " + whole, () => whole.factored()); } catch (error) {
      count(label + ": refused");
      refused(String(whole), error);
      if (!/too large/.test(error.message)) { fault(label + " refused", whole + " -> " + error.message); }
      return;
    }
    count(label + ": factored");
    if (!productOf(found).eq(whole)) { fault(label + " product", String(whole)); return; }
    let theirs;
    try { theirs = libraryPrints(whole.tex()); } catch (error) { count(label + ": the library could not"); return; }
    const mine = kitPrints(found);
    const near = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
    if (mine.length !== theirs.length || !mine.every((one, i) => near(one[0], theirs[i][0]) && near(one[1], theirs[i][1]) && one[2] === theirs[i][2])) {
      // The library leaves some unfactored. Say which side has more factors.
      const more = mine.length > theirs.length ? "the kit finds more" : mine.length < theirs.length ? "the library finds more" : "different";
      count(label + ": unlike the library (" + more + ")");
      if (more !== "the kit finds more") { fault(label + " unlike the library", whole + ": the kit " + found + ", the library " + JSON.stringify(theirs)); }
    } else { count(label + ": the same factors as the library"); }
  }

  // --- several letters ---
  const LETTERS = ["x", "y", "z"];
  function randomSeveral(letters, terms, degree, size) {
    let out = P("x").mul(0);
    for (let i = 0; i < terms; i++) {
      let term = P("x").mul(0).add(nonzero(-size, size));
      letters.forEach((name) => { const power = pick(0, degree); if (power) { term = term.mul(P(name).pow(power)); } });
      out = out.add(term);
    }
    return out;
  }
  // Whether a factor in several letters cannot be factored, seen another way: with numbers for all letters but one it
  // is a polynomial in that one letter, of the same degree, with no number in common, that the library cannot factor.
  function provedWhole(g) {
    const letters = g.letters();
    if (letters.length === 1) { const only = libraryPrints(g.tex().replaceAll(letters[0], "x")); return only.length === 1 && only[0][2] === 1 ? "yes" : "no"; }
    let proofs = 0;
    // Each letter in turn is the one kept: a factor can share a number with its image whichever numbers go in for one
    // letter, as x^2y^2 - x^2y - 2 does when x is kept, and not for another.
    for (let attempt = 0; attempt < 30 * letters.length && proofs < 2; attempt++) {
      const main = letters[attempt % letters.length];
      const values = {};
      letters.forEach((name) => { values[name] = name === main ? P("x") : pick(3, 40) * (rand() < 0.5 ? -1 : 1); });
      const image = P("x").mul(0).add(g.at(values));
      if (!image.letters || image.degree() !== g.degree(main)) { continue; }
      const front = image.factored();
      if ((front.front.n === 1n || front.front.n === -1n) && front.front.d === 1n && front.factors.length === 1 && front.factors[0][1] === 1) {
        const only = libraryPrints(image.tex()); if (only.length === 1 && only[0][2] === 1) { proofs += 1; }
      }
    }
    return proofs >= 2 ? "yes" : "unsure";
  }
  function severalRound() {
    const letters = LETTERS.slice(0, pick(2, 3)), parts = [];
    const howMany = pick(1, 3);
    let whole = P("x").mul(0).add(nonzero(-4, 4)), made = 0;
    for (let i = 0; i < howMany; i++) {
      const part = randomSeveral(letters, pick(2, 3), pick(1, 2), 4), power = rand() < 0.2 ? 2 : 1;
      if (part.letters().length < 1) { continue; }
      whole = whole.mul(part.pow(power));
      made += power;
      parts.push(part);
    }
    if (whole.letters().length < 2) { return; }
    let found;
    try { found = timed("to factor " + whole, () => whole.factored()); } catch (error) {
      count("several: refused");
      refused(String(whole), error);
      if (!/too large/.test(error.message)) { fault("several refused", whole + " -> " + error.message); }
      return;
    }
    count("several: factored");
    const back = found.factors.reduce((all, pair) => all.mul(pair[0].pow(pair[1])), P("x").mul(0).add(found.front));
    if (!back.eq(whole)) { fault("several product", String(whole)); return; }
    const pieces = found.factors.reduce((sum, pair) => sum + pair[1], 0);
    if (pieces < made) { fault("several fewer factors than made", whole + " -> " + found + " from " + parts.join(" ; ")); }
    for (const pair of found.factors) {
      if (pair[0].termCount() === 1) { continue; }
      let proof;
      try { proof = provedWhole(pair[0]); } catch (error) { proof = "unsure"; }
      count("several: a factor that " + (proof === "yes" ? "is seen not to factor" : proof === "no" ? "factors" : "could not be confirmed"));
      if (proof === "no") { fault("several factor factors", pair[0] + " in " + whole); }
      if (proof === "unsure" && flags.past) { console.log("PAST", "not confirmed either way:", String(pair[0])); }
    }
    // The stated answer, turned round, is still the answer; a wrong one is not.
    const tex = found.tex();
    if (!K.same(tex, found, "math")) { fault("several read back", tex); }
    const turned = found.factors.slice().reverse().map((pair) => {
      const terms = pair[0].tex();
      return (pair[0].termCount() === 1 ? terms : "(" + terms + ")") + (pair[1] > 1 ? "^" + pair[1] : "");
    }).join("");
    const front = found.front.eq(1) ? "" : found.front.eq(-1) ? "-" : K.tex(found.front);
    if (!K.same(front + turned, found, "math")) { fault("several turned round", front + turned + " for " + tex); } else { count("several: read back turned round"); }
    const brackets = found.factors.filter((pair) => pair[0].termCount() > 1), pieces2 = brackets.reduce((sum, pair) => sum + pair[1], 0);
    if (K.same(whole.tex(), found, "math") && (pieces2 > 1 || (pieces2 === 1 && (found.factors.length > 1 || !(found.front.eq(1) || found.front.eq(-1)))))) { fault("several multiplied out taken", whole.tex()); }
    const wrong = whole.add(P(letters[0])).tex();
    if (K.same(wrong, found, "math")) { fault("several wrong taken", wrong); }
  }

  // --- roots, beside roots found as decimals another way (Durand and Kerner's) ---
  function decimalRoots(coefs) {   // highest power first, as numbers
    const n = coefs.length - 1, a = coefs.map((c) => c / coefs[0]);
    let roots = [];
    for (let k = 0; k < n; k++) { const angle = 2 * Math.PI * k / n + 0.4; roots.push([Math.cos(angle) * (1 + k / n), Math.sin(angle) * (1 + k / n)]); }
    const mul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
    const div = (p, q) => { const d = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d]; };
    for (let round = 0; round < 3000; round++) {
      let moved = 0;
      roots = roots.map((r, i) => {
        let value = [1, 0];
        for (let k = 1; k <= n; k++) { value = mul(value, r); value = [value[0] + a[k], value[1]]; }
        let under = [1, 0];
        roots.forEach((other, j) => { if (j !== i) { under = mul(under, [r[0] - other[0], r[1] - other[1]]); } });
        const step = div(value, under);
        moved = Math.max(moved, Math.abs(step[0]) + Math.abs(step[1]));
        return [r[0] - step[0], r[1] - step[1]];
      });
      if (moved < 1e-13) { break; }
    }
    return roots;
  }
  function rootsRound() {
    // Factors whose roots can be written: linear, quadratic, a power less a number, a quadratic in a power.
    const kinds = [
      () => randomPoly(1, 6), () => randomPoly(2, 5), () => randomPoly(2, 5),
      () => P("x").pow(pick(3, 5)).mul(nonzero(1, 3)).add(nonzero(-6, 6)),
      () => { const k = pick(2, 3); return P("x").pow(2 * k).mul(nonzero(1, 2)).add(P("x").pow(k).mul(pick(-6, 6))).add(nonzero(-5, 5)); },
    ];
    let whole = P("x").mul(0).add(nonzero(-3, 3));
    const howMany = pick(1, 3);
    for (let i = 0; i < howMany; i++) { whole = whole.mul(kinds[pick(0, kinds.length - 1)]()); }
    if (!whole.letters().length || whole.degree() > 12) { return; }
    let all;
    try { all = timed("to find the roots of " + whole, () => whole.complexRoots()); } catch (error) {
      count("roots: refused");
      refused(String(whole), error);
      if (!/Cannot find these roots exactly/.test(error.message)) { fault("roots refused", whole + " -> " + error.message); }
      return;
    }
    count("roots: found");
    const real = whole.roots();
    // A root that repeats is slow to find as a decimal, so those are left to the tests of repeated roots.
    if (whole.factored().factors.some((pair) => pair[1] > 1)) { count("roots: left out, a root repeats"); return; }
    // Each is a root, exactly.
    for (const r of all) {
      const value = whole.at(r), parts = value.real !== undefined ? [value.real, value.imag] : [value];
      if (!parts.every((part) => part.eq(0))) { fault("roots not a root", r + " of " + whole); return; }
    }
    // And none is missing: the distinct roots found as decimals are as many, and each is near one of these.
    const coefs = [];
    for (let k = whole.degree(); k >= 0; k--) { coefs.push(whole.coef(k).toNumber()); }
    const decimals = decimalRoots(coefs), distinct = [];
    decimals.forEach((r) => { if (!distinct.some((d) => Math.hypot(d[0] - r[0], d[1] - r[1]) < 1e-4)) { distinct.push(r); } });
    const mine = all.map((r) => (r.real !== undefined ? [r.real.toNumber(), r.imag.toNumber()] : [r.toNumber(), 0]));
    if (mine.length !== distinct.length) { fault("roots count", whole + ": " + mine.length + " exact, " + distinct.length + " as decimals"); return; }
    if (!distinct.every((d) => mine.some((m) => Math.hypot(d[0] - m[0], d[1] - m[1]) < 1e-4))) { fault("roots unlike decimals", String(whole)); return; }
    if (real.length !== distinct.filter((d) => Math.abs(d[1]) < 1e-6).length) { fault("real roots count", String(whole)); return; }
    count("roots: every one a root, none missing");
    // Over the complex numbers it factors into the letter less each root, and reads back.
    let wide;
    try { wide = whole.factored("complex"); } catch (error) { fault("complex factoring refused", whole + " -> " + error.message); return; }
    const tex = wide.tex();
    if (!K.same(tex, wide, "math")) { fault("complex factoring read back", tex); return; }
    count("over the complex numbers: read back");
    try {
      const over = whole.factored("reals");
      if (!K.same(over.tex(), over, "math")) { fault("reals read back", over.tex()); } else { count("over the reals: factored and read back"); }
    } catch (error) {
      count("over the reals: refused");
      refused(String(whole), error);
      if (!/root beside the letter|not written with roots/.test(error.message)) { fault("reals refused", whole + " -> " + error.message); }
    }
  }

  const families = [
    ["products", () => { let w = P("x").mul(0).add(nonzero(-6, 6)); const k = pick(1, 4); for (let i = 0; i < k; i++) { w = w.mul(randomPoly(pick(1, 4), 5).pow(rand() < 0.15 ? 2 : 1)); } return w; }],
    ["high degree", () => { let w = P("x").mul(0).add(1); const k = pick(2, 3); for (let i = 0; i < k; i++) { w = w.mul(randomPoly(pick(3, 6), 9)); } return w; }],
    ["very high degree", () => { let w = P("x").mul(0).add(1); const k = pick(3, 4); for (let i = 0; i < k; i++) { w = w.mul(randomPoly(pick(6, 10), 20)); } return w; }],
    ["large numbers", () => randomPoly(pick(2, 4), 400).mul(randomPoly(pick(2, 3), 300))],
    ["x^n - a", () => P("x").pow(pick(2, 30)).add(rand() < 0.7 ? (rand() < 0.5 ? 1 : -1) : nonzero(-64, 64))],
    ["in a power", () => { const k = pick(2, 4); const inner = randomPoly(pick(2, 3), 5); let out = P("x").mul(0); for (let i = 0; i <= inner.degree(); i++) { out = out.add(P("x").pow(i * k).mul(inner.coef(i))); } return out; }],
    ["random whole", () => randomPoly(pick(4, 10), 8)],
  ];
  function run(from, rounds) {
    seed = from;
    for (let i = 0; i < rounds; i++) {
      for (const [label, make_] of families) { oneLetterRound(make_, label); }
      severalRound();
      rootsRound();
    }
  }
  // Ones known to be hard: they factor modulo every prime and not over the whole numbers.
  function once() {
    for (const text of ["P(1,0,-10,0,1)", "P(1,0,-40,0,352,0,-960,0,576)", "P(1,0,-16,0,88,0,192,0,144)", "P(1,0,0,0,1)", "P(1,0,0,0,0,0,0,0,1)", "P(1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1)"]) {
      oneLetterRound(() => K.runCheck("return " + text + ";").value, "hard ones");
      oneLetterRound(() => K.runCheck("return " + text + ".mul(" + text + ".add(P(1, 1)));").value, "hard ones");
    }
  }
  return { run, once };
}

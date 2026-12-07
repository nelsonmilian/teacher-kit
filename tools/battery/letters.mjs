// Polynomials with a root or π beside their letters, beside plain decimal arithmetic done another way and beside
// the Compute Engine reading what the engine wrote. One kind of tools/random_battery.mjs, which says how to run it.
//
// Each round asks five things, in one, two or three letters:
//   1. Sums, products and powers of polynomials whose numbers have π, π², a square or cube root, a root times π or
//      two terms: they come to what decimals give. Written out, the library reads the same value, the kit reads
//      it back as written and with its terms turned round, a changed one is refused, and the derivative agrees
//      with the slope by a small step.
//   2. One over another: it agrees with decimals, it is written the same with a factor put in above and below, it
//      is read back, and the library reads the same value.
//   3. A number with a root or π in front of factors: factored, read back, and multiplying back by the library.
//   4. Factoring over the reals: every factor is of degree 1, or of degree 2 and never zero, they multiply back by
//      the library's reading, and the answer is read back.
//   5. A quadratic with a root or π among its numbers: as many roots as it has, and each one put back gives zero.
export const about = "a root or π beside a letter: arithmetic, lowest terms, factoring and roots, beside decimals and the library's reading";
export const usual = 400;
export const library = true;

export async function make(ctx) {
  const { K, count, fault, flags } = ctx, { F, P, PI, root } = K, ce = await ctx.engine();
  let state = 1;
  function rnd() { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }
  function pick(list) { return list[Math.floor(rnd() * list.length)]; }
  function int(lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)); }
  const LETTERS = ["x", "y", "r"];
  const close = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
  const trace = (error) => error.message + " | " + (error.stack || "").split("\n").slice(1, 4).map((line) => line.trim()).join(" | ");

  // A number with its decimal value, made two ways.
  function number(wide) {
    const k = int(1, 6) * (rnd() < 0.3 ? -1 : 1), d = pick([1, 1, 1, 2, 3, 4]);
    const base = { e: F(k, d), v: k / d };
    if (!wide) { return base; }
    const kind = pick(["r2", "r3", "r6", "pi", "pi", "pi2", "c2", "sum", "r5pi"]);
    if (kind === "r2") { return { e: base.e.mul(root(2)), v: base.v * Math.SQRT2 }; }
    if (kind === "r3") { return { e: base.e.mul(root(3)), v: base.v * Math.sqrt(3) }; }
    if (kind === "r6") { return { e: base.e.mul(root(6)), v: base.v * Math.sqrt(6) }; }
    if (kind === "pi") { return { e: base.e.mul(PI), v: base.v * Math.PI }; }
    if (kind === "pi2") { return { e: base.e.mul(PI).mul(PI), v: base.v * Math.PI * Math.PI }; }
    if (kind === "c2") { return { e: base.e.mul(root(2, 3)), v: base.v * Math.cbrt(2) }; }
    if (kind === "r5pi") { return { e: base.e.mul(root(5)).mul(PI), v: base.v * Math.sqrt(5) * Math.PI }; }
    return { e: base.e.add(root(2)), v: base.v + Math.SQRT2 };
  }
  // A polynomial as { e: the engine's, f: a function of { x, y, r } in decimals }.
  function monomial(letters, wide) {
    const c = number(wide), powers = {};
    letters.forEach((name) => { if (rnd() < 0.6) { powers[name] = int(1, 2); } });
    let e = P(1).mul(c.e);
    Object.keys(powers).forEach((name) => { e = e.mul(P(name).pow(powers[name])); });
    return { e, f: (at) => Object.keys(powers).reduce((all, name) => all * at[name] ** powers[name], c.v) };
  }
  function poly(letters, wide, terms) {
    let out = monomial(letters, wide && rnd() < 0.7);
    for (let i = 1; i < terms; i++) { const next = monomial(letters, wide && rnd() < 0.5), was = out; out = { e: was.e.add(next.e), f: (at) => was.f(at) + next.f(at) }; }
    return out;
  }
  function point() { const at = {}, exact = {}; LETTERS.forEach((name) => { const n = int(-7, 9), d = pick([1, 2, 3]); at[name] = (n || 1) / d + 0.0; exact[name] = F(n || 1, d); }); return { at, exact }; }
  function valueOf(e, exact) {
    const letters = e.letters ? e.letters() : [];
    const values = {};
    letters.forEach((name) => { values[name] = exact[name]; });
    const out = letters.length ? e.at(values) : (e.constant ? e.constant() : e);
    return typeof out.toNumber === "function" ? out.toNumber() : Number(out);
  }
  function agrees(name, made, detail) {
    for (let i = 0; i < 3; i++) {
      const where = point();
      let mine;
      try { mine = valueOf(made.e, where.exact); } catch (error) { if (/zero there|divides by zero/.test(error.message)) { continue; } fault(name, detail() + " -> " + error.message); return false; }
      const theirs = made.f(where.at);
      if (!isFinite(theirs)) { continue; }
      if (!close(mine, theirs)) { fault(name, detail() + " at " + JSON.stringify(where.at) + ": " + mine + " and " + theirs); return false; }
    }
    return true;
  }
  // The engine's writing, read by the library and worked out in decimals.
  function libraryValue(latex, at) { return ce.parse(latex).subs(at).N().re; }
  // A sum's terms turned round: the same thing stated another way.
  function turned(texText) {
    let deep = 0, from = 0;
    const parts = [], signs = ["+"];
    for (let i = 0; i < texText.length; i++) {
      const c = texText[i];
      if ("{(".includes(c)) { deep++; } else if ("})".includes(c)) { deep--; } else if (deep === 0 && (texText.startsWith(" + ", i) || texText.startsWith(" - ", i))) { parts.push(texText.slice(from, i)); signs.push(texText[i + 1]); from = i + 3; i += 2; }
    }
    parts.push(texText.slice(from));
    if (parts.length < 2) { return null; }
    if (parts[0].startsWith("-")) { signs[0] = "-"; parts[0] = parts[0].slice(1); }
    const all = parts.map((part, i) => [signs[i], part]).reverse();
    return all.map(([sign, part], i) => (i ? " " + sign + " " : sign === "-" ? "-" : "") + part).join("");
  }

  function round() {
    const letters = pick([["x"], ["x"], ["r"], ["x", "y"], ["r", "x"], ["x", "y", "r"]]);
    // --- sums, products, powers ---
    try {
      const a = poly(letters, true, int(1, 3)), b = poly(letters, true, int(1, 3)), c = poly(letters, rnd() < 0.5, int(1, 2));
      const made = pick([
        () => ({ e: a.e.mul(b.e).add(c.e), f: (at) => a.f(at) * b.f(at) + c.f(at), s: "ab+c" }),
        () => ({ e: a.e.sub(b.e).mul(c.e), f: (at) => (a.f(at) - b.f(at)) * c.f(at), s: "(a-b)c" }),
        () => ({ e: a.e.pow(2).sub(b.e.mul(c.e)), f: (at) => a.f(at) ** 2 - b.f(at) * c.f(at), s: "a^2-bc" }),
        () => ({ e: a.e.add(b.e).pow(3), f: (at) => (a.f(at) + b.f(at)) ** 3, s: "(a+b)^3" }),
        () => ({ e: a.e.mul(b.e).mul(c.e).neg(), f: (at) => -a.f(at) * b.f(at) * c.f(at), s: "-abc" }),
      ])();
      const detail = () => made.s + " of " + a.e + " | " + b.e + " | " + c.e + " = " + made.e;
      if (agrees("arithmetic", made, detail)) { count("sums, products and powers that agree with decimals"); }
      // as it is written, read by the library
      if (made.e.letters && made.e.letters().length) {
        const latex = K.tex(made.e), where = point();
        const theirs = libraryValue(latex, where.at), mine = made.f(where.at);
        if (close(theirs, mine)) { count("written out and read by the library to the same value"); } else { fault("the library reads another value", latex + " at " + JSON.stringify(where.at) + ": " + theirs + " and " + mine); }
        // read back by the kit: as written, and with its terms turned round; a changed one is refused
        const other = turned(latex);
        if (!K.same(latex, made.e, "math")) { fault("not read back", latex); } else { count("read back as written"); }
        if (other) {
          if (K.same(other, made.e, "math")) { count("read back with the terms turned round"); } else { fault("not read back turned round", other + " for " + latex); }
          const wrong = other + " + " + pick(["x", "1", "\\pi", "\\sqrt{2}"]);
          if (K.same(wrong, made.e, "math")) { fault("a changed one taken", wrong + " for " + latex); } else { count("a changed one refused"); }
        }
        // the derivative
        const name = made.e.letters()[0], h = 1e-6, at0 = point();
        const slope = made.e.derivative(name), up = { ...at0.at, [name]: at0.at[name] + h }, down = { ...at0.at, [name]: at0.at[name] - h };
        const rise = (made.f(up) - made.f(down)) / (2 * h), mineSlope = valueOf(slope, at0.exact);
        if (Math.abs(rise - mineSlope) <= 1e-3 * Math.max(1, Math.abs(rise))) { count("derivatives that agree with the slope in decimals"); } else { fault("derivative", detail() + ": " + mineSlope + " and " + rise); }
      }
    } catch (error) { fault("arithmetic threw", trace(error)); }
    // --- one over another, in lowest terms ---
    try {
      const top = poly(letters, true, int(1, 2)), bottom = poly(letters, rnd() < 0.6, int(1, 2)), shared = poly(letters, rnd() < 0.6, int(1, 2));
      if (bottom.e.letters && bottom.e.letters().length && shared.e.letters && shared.e.letters().length) {
        const plain = top.e.div(bottom.e), more = top.e.mul(shared.e).div(bottom.e.mul(shared.e));
        const made = { e: plain, f: (at) => top.f(at) / bottom.f(at) };
        const detail = () => "(" + top.e + ") / (" + bottom.e + ") = " + plain;
        if (agrees("quotient", made, detail)) { count("quotients that agree with decimals"); }
        if (K.tex(plain) === K.tex(more)) { count("quotients written the same with a factor put in above and below"); } else { fault("lowest terms", K.tex(plain) + " and " + K.tex(more) + " with " + shared.e); }
        const latex = K.tex(plain);
        if (!K.same(latex, plain, "math")) { fault("quotient not read back", latex); } else { count("quotients read back"); }
        const where = point(), theirs = libraryValue(latex, where.at), mine = made.f(where.at);
        if (isFinite(mine) && isFinite(theirs)) { if (close(theirs, mine)) { count("quotients the library reads to the same value"); } else { fault("the library reads another quotient", latex + ": " + theirs + " and " + mine); } }
      }
    } catch (error) {
      if (!/too large|Too close/.test(error.message)) { fault("quotient threw", trace(error)); } else { count("quotients refused as too large"); if (flags.past) { console.log("PAST", error.message.slice(0, 200)); } }
    }
    // --- a number with a root or π in front of factors ---
    try {
      const front = number(true), name = pick(letters), x = P(name);
      const pieces = [];
      for (let i = int(1, 3); i > 0; i--) { pieces.push(pick([x.add(int(1, 5)), x.sub(int(1, 5)), x.pow(2).add(int(1, 4)), x.mul(2).add(1), x.pow(2).add(x).add(1)])); }
      let whole = P(1).mul(front.e).mul(x.pow(int(0, 2)));
      pieces.forEach((piece) => { whole = whole.mul(piece); });
      const factored = whole.factored(), latex = K.tex(factored);
      const total = factored.factors.reduce((all, pair) => all + pair[1] * (pair[0].degree ? pair[0].degree() : 1), 0);
      if (total !== whole.degree()) { fault("factored degree", latex + " for " + whole); }
      else if (!K.same(latex, factored, "math")) { fault("factoring not read back", latex); }
      else {
        const where = point(), theirs = libraryValue(latex, where.at), mine = valueOf(whole, where.exact);
        if (close(theirs, mine)) { count("factorings with a root or π in front that multiply back, by the library"); } else { fault("factoring multiplies back to another value", latex + ": " + theirs + " and " + mine); }
      }
    } catch (error) {
      if (/sum|completely here/.test(error.message)) { count("factorings refused"); if (flags.past) { console.log("PAST", error.message.slice(0, 200)); } } else { fault("factoring threw", trace(error)); }
    }
    // --- over the reals ---
    try {
      const x = P("x");
      let whole = P(int(1, 3));
      for (let i = int(1, 2); i > 0; i--) {
        whole = whole.mul(pick([
          () => x.pow(int(2, 6)).sub(int(1, 9)), () => x.pow(int(2, 6)).add(int(1, 9)), () => x.pow(4).add(x.pow(2).mul(int(-5, 5))).add(int(1, 6)),
          () => x.pow(2).add(x.mul(int(-4, 4))).add(int(-5, 5) || 1), () => x.sub(int(-4, 4)),
        ])());
      }
      let factored;
      try { factored = whole.factored("reals"); } catch (error) {
        if (/not written with roots|too close|Too close|not kept exact|too large/.test(error.message)) { count("factorings over the reals refused: roots not written with roots"); if (flags.past) { console.log("PAST", String(whole), "->", error.message.slice(0, 200)); } factored = null; } else { throw error; }
      }
      if (factored) {
        const latex = K.tex(factored);
        let fine = true;
        factored.factors.forEach((pair) => {
          if (!pair[0].degree) { return; }
          const d = pair[0].degree();
          if (d > 2) { fine = false; }
          if (d === 2) { const c = [0, 1, 2].map((k) => pair[0].coef(k).toNumber()); if (c[1] * c[1] - 4 * c[2] * c[0] >= 1e-9) { fine = false; } }
        });
        if (!fine) { fault("reals not complete", latex + " for " + whole); }
        for (let i = 0; i < 3; i++) {
          const at = int(-5, 6) / pick([1, 2, 3]) + 0.25, theirs = libraryValue(latex, { x: at });
          const mine = [...Array(whole.degree() + 1).keys()].reduce((all, k) => all + whole.coef(k).toNumber() * at ** k, 0);
          if (!close(theirs, mine)) { fault("reals value", latex + " at " + at + ": " + theirs + " and " + mine); fine = false; break; }
        }
        if (fine && !K.same(latex, factored, "math")) { fault("reals not read back", latex); fine = false; }
        if (fine) { count("factorings over the reals: every factor of degree 1, or 2 and never zero, multiplying back by the library, read back"); }
      }
    } catch (error) { fault("reals threw", trace(error)); }
    // --- roots of a quadratic with a root or π among its numbers ---
    try {
      const a = number(true), b = number(rnd() < 0.5), c = number(rnd() < 0.5), x = P("x");
      const whole = x.pow(2).mul(a.e).add(x.mul(b.e)).add(c.e), inside = b.v * b.v - 4 * a.v * c.v;
      let roots = null;
      try { roots = whole.roots(); } catch (error) {
        if (/Too close|too close|too many parts|too large|past the 60th|not a real number/.test(error.message)) { count("roots refused"); if (flags.past) { console.log("PAST", String(whole), "->", error.message.slice(0, 200)); } } else { throw error; }
      }
      if (roots) {
        const expected = Math.abs(inside) < 1e-9 ? null : inside > 0 ? 2 : 0;
        if (expected !== null && roots.length !== expected) { fault("root count", whole + ": " + roots.length + " and " + expected); }
        else if (roots.every((at) => Math.abs(a.v * at.toNumber() ** 2 + b.v * at.toNumber() + c.v) < 1e-6 * Math.max(1, Math.abs(c.v)))) { count("quadratics with a root or π solved, each root put back"); count("roots put back", roots.length); }
        else { fault("root value", whole + ": " + roots.map(String).join(", ")); }
      }
    } catch (error) { fault("roots threw", trace(error)); }
  }

  function run(from, rounds) {
    state = from >>> 0;
    for (let i = 0; i < rounds; i++) { round(); }
  }
  return { run };
}

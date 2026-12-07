// Functions of a letter: expressions with sines, logs, powers, roots and bars in them, beside the Compute Engine.
// One kind of tools/random_battery.mjs, which says how to run it.
//
// Each round makes one expression, one function to integrate and two limits, and asks five things:
//   1. The engine's writing of the expression has the library's value at four places, and is read back as itself.
//   2. Its derivative has the value of the library's derivative, or of the slope by a small step.
//   3. An antiderivative's slope is the function, and an area between two numbers agrees with Simpson's rule.
//   4. A limit where top and bottom both come to zero agrees with the library's values close by, and a limit far
//      out comes to the value known for it.
//   5. The expression with a change put in is not taken for the first.
export const about = "sines, logs, powers, roots and bars: values, derivatives, antiderivatives, areas and limits beside the library";
export const usual = 150;
export const library = true;

export async function make(ctx) {
  const { K, count, fault, timed, flags } = ctx, ce = await ctx.engine();
  let seed = 1;
  function rnd() { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (list) => list[Math.floor(rnd() * list.length)];

  // An expression two ways: the kit's code, and LaTeX with every part in brackets for the library.
  const X = { kit: "x", lib: "x" };
  const num = (n) => ({ kit: `P(${n})`, lib: n < 0 ? `(${n})` : `${n}` });
  const scaled = (u, a) => (a === 1 ? u : { kit: `${u.kit}.mul(${a})`, lib: `${a}(${u.lib})` });
  const plus = (u, a) => ({ kit: `${u.kit}.add(${a})`, lib: `(${u.lib}+${a})` });
  const powered = (u, k) => ({ kit: `${u.kit}.pow(${k})`, lib: `(${u.lib})^{${k}}` });
  const FN = {
    sin: (u) => ({ kit: `sin(${u.kit})`, lib: `\\sin(${u.lib})` }),
    cos: (u) => ({ kit: `cos(${u.kit})`, lib: `\\cos(${u.lib})` }),
    tan: (u) => ({ kit: `tan(${u.kit})`, lib: `\\tan(${u.lib})` }),
    sec: (u) => ({ kit: `sec(${u.kit})`, lib: `\\sec(${u.lib})` }),
    exp: (u) => ({ kit: `exp(${u.kit})`, lib: `\\exp(${u.lib})` }),
    ln: (u) => ({ kit: `ln(${u.kit})`, lib: `\\ln(${u.lib})` }),
    root: (u) => ({ kit: `root(${u.kit})`, lib: `\\sqrt{${u.lib}}` }),
    cbrt: (u) => ({ kit: `root(${u.kit}, 3)`, lib: `\\sqrt[3]{${u.lib}}` }),
    abs: (u) => ({ kit: `abs(${u.kit})`, lib: `\\left|${u.lib}\\right|` }),
    atan: (u) => ({ kit: `atan(${u.kit})`, lib: `\\arctan(${u.lib})` }),
    two: (u) => ({ kit: `pow(2, ${u.kit})`, lib: `2^{${u.lib}}` }),
    three: (u) => ({ kit: `pow(3, ${u.kit})`, lib: `3^{${u.lib}}` }),
  };
  const add = (a, b) => ({ kit: `${a.kit}.add(${b.kit})`, lib: `(${a.lib})+(${b.lib})` });
  const sub = (a, b) => ({ kit: `${a.kit}.sub(${b.kit})`, lib: `(${a.lib})-(${b.lib})` });
  const mul = (a, b) => ({ kit: `${a.kit}.mul(${b.kit})`, lib: `(${a.lib})\\cdot(${b.lib})` });
  const div = (a, b) => ({ kit: `${a.kit}.div(${b.kit})`, lib: `\\frac{${a.lib}}{${b.lib}}` });

  function inside() { return pick([() => X, () => scaled(X, int(2, 4)), () => plus(X, int(1, 3)), () => plus(scaled(X, 2), 1), () => powered(X, 2), () => plus(powered(X, 2), 1)])(); }
  function leaf() {
    return pick([() => X, () => num(int(1, 5)), () => powered(X, int(2, 3)), () => scaled(X, int(2, 5)), () => plus(X, int(1, 3)),
      () => FN[pick(Object.keys(FN))](inside()), () => FN[pick(Object.keys(FN))](inside()), () => FN[pick(["sin", "cos", "exp", "ln", "root"])](X)])();
  }
  function tree(depth) {
    if (depth <= 0 || rnd() < 0.25) { return leaf(); }
    const a = tree(depth - 1), b = tree(depth - 1);
    return pick([() => add(a, b), () => sub(a, b), () => mul(a, b), () => mul(a, b), () => div(a, b), () => powered(a, 2), () => scaled(a, int(2, 6))])();
  }

  function kit(code) { return K.runCheck('var x = P("x"); return ' + code + ";", null, null); }
  // The library's value at a number: null where it has none, or one that is not a real number.
  function at(latex, x) {
    let out;
    try {
      // The library reads 2e - 3 as 0.002, so the number e is handed to it by its own name.
      if (!PARSED.has(latex)) { if (PARSED.size > 4000) { PARSED.clear(); } PARSED.set(latex, ce.parse(latex.replace(/(?<![A-Za-z\\])e(?![A-Za-z])/g, "\\exponentialE "))); }
      out = PARSED.get(latex).subs({ x: ce.number(x) }).N();
    } catch (error) { return null; }
    const re = out.re, im = out.im;
    return typeof re === "number" && isFinite(re) && (!im || Math.abs(im) < 1e-12) ? re : null;
  }
  const PARSED = new Map();
  const close = (a, b, by) => Math.abs(a - b) <= (by || 1e-8) * Math.max(1, Math.abs(a), Math.abs(b));
  const POINTS = [0.37, 0.9, 1.3, 2.1];

  // 1. What the kit works an expression out to is the same function, and its own writing of it is read back as it.
  function sameValue(e) {
    const made = kit(e.kit);
    if (made.error) { count(/divides by zero|not a real number|above 0|has no value|not a number|whole number from|A power here/.test(made.error) ? "value: refused with a reason" : "value: " + made.error.slice(0, 50)); return null; }
    const tex = K.tex(made.value);
    let seen = 0;
    for (const x of POINTS) {
      const want = at(e.lib, x), got = at(tex, x);
      if (want === null || got === null) { continue; }
      seen += 1;
      if (!close(want, got)) { fault("value", `${e.kit} => ${tex} at ${x}: library ${want}, kit's writing ${got}`); return null; }
    }
    count(seen ? "value: agrees" : "value: no place to compare");
    if (!timed("to read back " + e.kit, () => K.same(tex, made.value, "math"))) { fault("round trip", `${e.kit} => ${tex} is not read back as itself`); } else { count("round trip: read back"); }
    return { value: made.value, tex };
  }
  // 2. The derivative beside the library's own.
  function slope(e) {
    const made = kit(`(${e.kit}).derivative()`);
    if (made.error) { count("derivative: " + (/is not a function/.test(made.error) ? "a plain number" : made.error.slice(0, 50))); return; }
    const tex = K.tex(made.value);
    let theirs;
    try { theirs = ce.box(["D", ce.parse(e.lib).json, "x"]).evaluate(); } catch (error) { count("derivative: library refused"); return; }
    let seen = 0;
    for (const x of POINTS) {
      let want = null;
      try { const out = theirs.subs({ x: ce.number(x) }).N(); want = typeof out.re === "number" && isFinite(out.re) && (!out.im || Math.abs(out.im) < 1e-12) ? out.re : null; } catch (error) { want = null; }
      // The slope by a small step is the second opinion where the library's own derivative has no value.
      const h = 1e-6, up = at(e.lib, x + h), down = at(e.lib, x - h), stepped = up !== null && down !== null ? (up - down) / (2 * h) : null;
      const got = at(tex, x);
      if (got === null || (want === null && stepped === null)) { continue; }
      seen += 1;
      const ok = (want !== null && close(want, got, 1e-7)) || (stepped !== null && close(stepped, got, 1e-4));
      if (!ok) { fault("derivative", `${e.kit} => ${tex} at ${x}: library ${want}, by a step ${stepped}, kit ${got}`); return; }
    }
    count(seen ? "derivative: agrees" : "derivative: no place to compare");
    if (!K.same(tex, made.value, "math")) { fault("round trip", `derivative of ${e.kit}: ${tex} is not read back as itself`); }
  }
  // 3. An antiderivative: its slope, by a small step in the library's arithmetic, is what was integrated. And the
  // area between two numbers beside Simpson's rule on the library's values.
  function integrable() {
    const a = int(1, 4), b = int(1, 3), c = int(1, 5), lin = () => plus(scaled(X, a), b), ax = () => scaled(X, a);
    const terms = [
      () => scaled(powered(X, int(2, 4)), c), () => scaled(FN.sin(ax()), c), () => scaled(FN.cos(lin()), c), () => scaled(FN.exp(ax()), c), () => div(num(c), X), () => div(num(c), lin()),
      () => scaled(FN.root(lin()), c), () => mul(X, FN.exp(ax())), () => mul(X, FN.sin(ax())), () => mul(X, FN.cos(ax())), () => FN.ln(X), () => mul(X, FN.ln(X)), () => mul(powered(X, 2), FN.ln(X)),
      () => powered(FN.sec(ax()), 2), () => div(num(c), plus(powered(X, 2), a * a)), () => div(X, plus(powered(X, 2), a)), () => mul(X, FN.exp(powered(X, 2))), () => mul(FN.sin(ax()), FN.cos(ax())),
      () => mul(FN.exp(ax()), FN.sin(scaled(X, b))), () => FN.two(ax()), () => powered(FN.sin(ax()), 2), () => powered(FN.cos(ax()), 2), () => div(FN.ln(X), X), () => mul(X, FN.root(plus(X, b))),
      () => div(num(1), FN.root(lin())), () => FN.atan(X), () => powered(FN.ln(X), 2), () => mul(powered(X, 2), FN.exp(ax())), () => FN.tan(ax()), () => div(X, FN.root(plus(powered(X, 2), b))),
      () => div(num(c), mul(X, plus(X, b))), () => mul(FN.cos(X), FN.exp(FN.sin(X))), () => powered(FN.sin(X), 3), () => div(FN.exp(X), plus(FN.exp(X), b)), () => mul(powered(X, 3), FN.root(plus(powered(X, 2), 1))),
    ];
    let e = pick(terms)();
    if (rnd() < 0.5) { e = (rnd() < 0.5 ? add : sub)(e, pick(terms)()); }
    return e;
  }
  function area(e) {
    const family = kit(`(${e.kit}).integral().whole`);
    if (family.error) {
      if (/is not a function/.test(family.error)) { count("antiderivative: a plain number"); return; }
      if (/past what is worked out/.test(family.error)) { count("antiderivative: refused as past it"); if (flags.past) { console.log("PAST", e.kit); } } else { fault("antiderivative refused another way", `${e.kit}: ${family.error.slice(0, 120)}`); }
      return;
    }
    const tex = K.tex(family.value);
    let seen = 0;
    for (const x of [0.6, 0.9, 1.25]) {
      const h = 1e-5, up = at(tex, x + h), down = at(tex, x - h), want = at(e.lib, x);
      if (up === null || down === null || want === null) { continue; }
      seen += 1;
      if (!close((up - down) / (2 * h), want, 1e-5)) { fault("antiderivative", `${e.kit} => ${tex} at ${x}: its slope ${(up - down) / (2 * h)}, the function ${want}`); return; }
    }
    count(seen ? "antiderivative: its slope is the function" : "antiderivative: no place to compare");
    const low = "F(1, 2)", high = "F(5, 4)", made = kit(`(${e.kit}).integral(${low}, ${high})`);
    if (made.error) { count(/breaks off/.test(made.error) ? "area: refused, the function breaks off" : "area: " + made.error.slice(0, 60)); return; }
    // The kit's own number for it, and the library's reading of how the kit writes it.
    const own = kit(`rounded((${e.kit}).integral(${low}, ${high}), F(1, 1000000000000))`), mine = own.error ? null : at(K.tex(own.value), 1);
    const got = at(K.tex(made.value), 1), steps = 400;
    if (mine !== null && got !== null && !close(mine, got, 1e-9)) { fault("area as written", `${e.kit} => ${K.tex(made.value)} is ${mine}, and is read as ${got}`); }
    let sum = 0, fine = true;
    for (let i = 0; i <= steps; i++) {
      const y = at(e.lib, 0.5 + 0.75 * i / steps);
      if (y === null) { fine = false; break; }
      sum += y * (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2);
    }
    if (!fine || got === null) { count("area: no place to compare"); return; }
    const want = sum * (0.75 / steps) / 3;
    if (!close(want, got, 1e-6)) { fault("area", `${e.kit} from 1/2 to 5/4 => ${K.tex(made.value)} = ${got}, Simpson ${want}`); } else { count("area: agrees"); }
  }
  // 4. A limit where top and bottom both come to zero, beside the library's values close by.
  function limits() {
    const a = int(1, 5), b = int(1, 5), ax = scaled(X, a), bx = scaled(X, b);
    const zero = [() => FN.sin(ax), () => sub(FN.exp(ax), num(1)), () => FN.ln(plus(ax, 1)), () => FN.tan(ax), () => sub(num(1), FN.cos(ax)), () => sub(FN.root(plus(ax, 1)), num(1)),
      () => ax, () => powered(X, 2), () => FN.atan(ax), () => sub(FN.two(ax), num(1)), () => sub(FN.sin(ax), ax), () => mul(X, FN.sin(bx)), () => sub(FN.exp(powered(X, 2)), num(1))];
    const other = [() => FN.sin(bx), () => sub(FN.exp(bx), num(1)), () => FN.ln(plus(bx, 1)), () => bx, () => powered(X, 2), () => FN.tan(bx), () => sub(num(1), FN.cos(bx)), () => powered(X, 3), () => mul(X, FN.exp(bx))];
    const e = div(pick(zero)(), pick(other)());
    const made = kit(`limit(${e.kit}, 0)`);
    if (made.error) { count(/past what is worked out/.test(made.error) ? "limit: refused as past it" : "limit: " + made.error.slice(0, 60)); return; }
    const right = at(e.lib, 1e-5), left = at(e.lib, -1e-5), said = K.tex(made.value);
    if (right === null || left === null) { count("limit: no place to compare"); return; }
    let ok;
    if (/does not exist/.test(said)) { ok = Math.abs(right) > 1e3 && Math.abs(left) > 1e3 && Math.sign(right) !== Math.sign(left); }
    else if (/infty/.test(said)) { const sign = /^-/.test(said) ? -1 : 1; ok = right * sign > 1e3 && left * sign > 1e3; }
    else { const got = at(said, 1); ok = got !== null && Math.abs(right - got) < 2e-3 * Math.max(1, Math.abs(got)) && Math.abs(left - got) < 2e-3 * Math.max(1, Math.abs(got)); }
    if (!ok) { fault("limit", `${e.kit} at 0 => ${said}; close by the library has ${left} and ${right}`); } else { count("limit: agrees"); }
  }
  function farLimits() {
    const a = int(1, 5), b = int(1, 4), k = int(1, 3);
    const list = [
      [div(powered(X, k), FN.exp(scaled(X, b))), 0], [div(FN.ln(X), powered(X, k)), 0], [div(plus(scaled(powered(X, 2), a), b), plus(scaled(powered(X, 2), b), a)), a / b],
      [mul(X, FN.sin(div(num(a), X))), a], [sub(FN.root(plus(powered(X, 2), 0)), X), null], [sub(FN.root(add(powered(X, 2), scaled(X, a))), X), a / 2], [FN.atan(scaled(X, a)), Math.PI / 2],
      [div(FN.sin(X), X), 0], [div(FN.exp(X), powered(X, k)), Infinity], [mul(X, sub(FN.exp(div(num(a), X)), num(1))), a], [div(FN.root(plus(scaled(powered(X, 2), a * a), b)), X), a],
      [sub(FN.ln(plus(X, a)), FN.ln(X)), 0], [div(scaled(FN.exp(X), a), plus(FN.exp(X), b)), a], [{ kit: `pow(P(1).add(P(${a}).div(x)), x)`, lib: "" }, Math.exp(a)],
    ];
    const [e, want] = pick(list);
    if (want === null) { return; }
    const made = kit(`limit(${e.kit}, Infinity)`);
    if (made.error) { count(/past what is worked out/.test(made.error) ? "limit far out: refused as past it" : "limit far out: " + made.error.slice(0, 60)); return; }
    const said = K.tex(made.value), got = /infty/.test(said) ? (/^-/.test(said) ? -Infinity : Infinity) : at(said, 1);
    if (got === null || !(got === want || close(got, want, 1e-9))) { fault("limit far out", `${e.kit} => ${said}, and it is ${want}`); } else { count("limit far out: agrees"); }
  }
  // 5. A changed expression is not taken for the first.
  function mutants(e, mine) {
    const other = pick([() => add(e, num(1)), () => scaled(e, 2), () => sub(e, X), () => mul(e, plus(X, 1))])(), made = kit(other.kit);
    if (made.error) { return; }
    const tex = K.tex(made.value);
    // The two differ somewhere the library can see, or the change changed nothing.
    const differs = POINTS.some((x) => { const a = at(e.lib, x), b = at(other.lib, x); return a !== null && b !== null && !close(a, b, 1e-9); });
    if (!differs) { return; }
    if (K.same(tex, mine.value, "math")) { fault("a different one is taken", `${mine.tex} takes ${tex}`); } else { count("a different one is refused"); }
  }

  function run(from, rounds) {
    seed = from >>> 0;
    for (let round = 0; round < rounds; round++) {
      const e = tree(int(1, 3));
      let mine = null;
      try { mine = sameValue(e); } catch (error) { fault("crash", `${e.kit}: ${String(error.stack).split("\n").slice(0, 3).join(" | ")}`); }
      try { if (mine) { slope(e); mutants(e, mine); } } catch (error) { fault("crash", `derivative of ${e.kit}: ${String(error.stack).split("\n").slice(0, 3).join(" | ")}`); }
      const f = integrable();
      try { area(f); } catch (error) { fault("crash", `integral of ${f.kit}: ${String(error.stack).split("\n").slice(0, 3).join(" | ")}`); }
      try { limits(); farLimits(); } catch (error) { fault("crash", `limit: ${String(error.stack).split("\n").slice(0, 3).join(" | ")}`); }
    }
  }
  return { run };
}

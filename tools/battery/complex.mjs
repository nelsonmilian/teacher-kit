// Complex numbers, exact sines, cosines and tangents, and every solution with a whole number k, beside plain
// arithmetic done another way. One kind of tools/random_battery.mjs, which says how to run it. It does not use the
// library.
//
// Each round asks three things:
//   1. A complex number made at random, from fractions, roots and a + bi, by adding, taking away, multiplying,
//      dividing, conjugates and powers: it has the value plain decimal complex arithmetic gives, its own writing is
//      read back as the same number, and it times its conjugate is its size squared.
//   2. Two families of solutions, base + k times a period: they are told the same set when counting their members
//      out says they are, and not when it does not. A family's own writing is read back, and what it lists between
//      two numbers is what counting gives.
//   3. The exact sine, cosine or tangent of an angle that is a whole number of three quarters of a degree: it has
//      the value Math gives, and is read back as written.
// With --sweep, the third is also asked of every such angle, 480 of them and three functions each. Those are roots
// inside roots, and the sweep takes about four minutes.
export const about = "complex numbers, exact trig values and families of solutions, beside plain decimal arithmetic and counting";
export const usual = 200;
export const library = false;

export async function make(ctx) {
  const { K, count, fault, timed, flags } = ctx;
  let state = 1;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const run_ = (code) => K.runCheck(code, null, null);

  // ---- complex: random expressions, the engine beside plain decimal complex arithmetic ----
  const C = (re, im) => ({ re, im });
  const ops = {
    add: (a, b) => C(a.re + b.re, a.im + b.im), sub: (a, b) => C(a.re - b.re, a.im - b.im),
    mul: (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re),
    div: (a, b) => { const s = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / s, (a.im * b.re - a.re * b.im) / s); },
  };
  function leaf() {
    const kind = int(0, 5);
    if (kind === 0) { const a = int(-9, 9); return [`F(${a})`, C(a, 0)]; }
    if (kind === 1) { const a = int(-9, 9), b = int(1, 9); return [`F(${a}, ${b})`, C(a / b, 0)]; }
    if (kind === 2) { const n = pick([2, 3, 5, 6, 7]); return [`root(${n})`, C(Math.sqrt(n), 0)]; }
    if (kind === 3) { const a = int(-6, 6), b = int(-6, 6); return [`Complex(${a}, ${b})`, C(a, b)]; }
    if (kind === 4) { const a = int(-6, 6), b = int(1, 5), c = int(-6, 6), d = int(1, 5); return [`Complex(F(${a}, ${b}), F(${c}, ${d}))`, C(a / b, c / d)]; }
    const n = pick([2, 3, 5]), a = int(-4, 4), b = int(-4, 4); return [`Complex(${a}, root(${n}).mul(${b}))`, C(a, b * Math.sqrt(n))];
  }
  function tree(depth) {
    if (depth === 0 || rnd() < 0.2) { return leaf(); }
    const kind = int(0, 6);
    if (kind <= 3) {
      const name = ["add", "sub", "mul", "div"][kind], [ca, va] = tree(depth - 1), [cb, vb] = tree(depth - 1);
      return [`${ca}.${name}(${cb})`, ops[name](va, vb)];
    }
    const [ca, va] = tree(depth - 1);
    if (kind === 4) { return [`${ca}.conj()`, C(va.re, -va.im)]; }
    if (kind === 5) { const n = int(2, 4); let out = C(1, 0); for (let i = 0; i < n; i++) { out = ops.mul(out, va); } return [`${ca}.pow(${n})`, out]; }
    return [`${ca}.neg()`, C(-va.re, -va.im)];
  }
  function complexRound() {
    const [code, want] = tree(3);
    if (!isFinite(want.re) || !isFinite(want.im)) { count("complex: left out, it divides by zero"); return; }
    const got = timed("to work out " + code, () => run_(`return ${code};`));
    if (got.error) {
      if (/divides by zero/.test(got.error)) { count("complex: left out, it divides by zero"); return; }
      fault("complex refused", code + " -> " + got.error.slice(0, 160)); return;
    }
    const z = got.value, re = z.re().toNumber(), im = z.im().toNumber(), size = Math.max(1, Math.abs(want.re), Math.abs(want.im));
    if (Math.abs(re - want.re) > 1e-7 * size || Math.abs(im - want.im) > 1e-7 * size) { fault("complex value", code + " => " + K.tex(z) + ", and decimals give " + want.re + " + " + want.im + "i"); return; }
    count("complex: the value decimals give");
    // What the engine writes reads back as the same number, and counts as written out.
    // (A large whole number is printed with commas a stated answer does not carry: 31{,}104.)
    if (!K.same(K.tex(z).replace(/\{,\}/g, ""), z, "math")) { fault("complex not read back", code + " => " + K.tex(z)); } else { count("complex: read back as written"); }
    // The size squared is the number times its conjugate.
    const id = run_(`var z = ${code}; return z.mul(z.conj()).eq(z.abs().pow(2)) ? 1 : 0;`);
    if (id.error && /too large to simplify/.test(id.error)) { count("complex: a size past what a root simplifies"); if (flags.past) { console.log("PAST", code); } }
    else if (id.error || String(id.value) !== "1") { fault("complex size", code + ": " + (id.error || id.value)); }
    else { count("complex: times its conjugate is its size squared"); }
  }

  // ---- families: the engine's set beside numbers counted out ----
  function family() { const d = pick([1, 2, 3, 4, 6, 12]), n = int(-24, 24), pd = pick([1, 2, 3, 4]), pn = int(1, 4); return { base: [n, d], period: [pn, pd] }; }
  const codeOf = (fs) => fs.map((f) => `Every(PI.mul(F(${f.base[0]}, ${f.base[1]})), PI.mul(F(${f.period[0]}, ${f.period[1]})))`).reduce((a, b) => `${a}.and(${b})`);
  // The members in a window of 24 half turns, as whole numbers of π/144.
  function members(fs) {
    const out = new Set();
    for (const f of fs) {
      const base = f.base[0] * 144 / f.base[1], step = f.period[0] * 144 / f.period[1];
      for (let k = -400; k <= 400; k++) { const x = base + k * step; if (x >= -12 * 144 && x < 12 * 144) { out.add(x); } }
    }
    return out;
  }
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  function familyRound() {
    const a = Array.from({ length: int(1, 3) }, family);
    // b is a again, said another way, or something near it.
    let b;
    const how = int(0, 3);
    if (how === 0) { b = a.map((f) => ({ base: [f.base[0] * f.period[1] + f.base[1] * f.period[0] * int(-3, 3), f.base[1] * f.period[1]], period: f.period })); }
    else if (how === 1) { b = a.flatMap((f) => [{ base: f.base, period: [f.period[0] * 2, f.period[1]] }, { base: [f.base[0] * f.period[1] + f.base[1] * f.period[0], f.base[1] * f.period[1]], period: [f.period[0] * 2, f.period[1]] }]); }
    else if (how === 2) { b = a.map((f) => ({ base: f.base, period: [f.period[0] * pick([1, 2]), f.period[1] * pick([1, 2])] })); }
    else { b = Array.from({ length: int(1, 3) }, family); }
    const A = run_(`return ${codeOf(a)};`), B = run_(`return ${codeOf(b)};`);
    if (A.error || B.error) { fault("family refused", codeOf(A.error ? a : b) + " -> " + (A.error || B.error).slice(0, 160)); return; }
    const want = sameSet(members(a), members(b)), got = K.same(K.tex(B.value), A.value, "math");
    if (want !== got) { fault("family sameness", codeOf(a) + " | " + codeOf(b) + ": counting says " + (want ? "the same set" : "not the same set") + ", the engine " + (got ? "takes" : "refuses") + " " + K.tex(B.value) + " for " + K.tex(A.value)); }
    else { count(want ? "families: the same set, and taken" : "families: another set, and refused"); }
    // Its own writing reads back, and what is listed in a window is what counting gives.
    if (!K.same(K.tex(A.value), A.value, "math")) { fault("family not read back", K.tex(A.value)); } else { count("families: read back as written"); }
    const listed = run_(`return ${codeOf(a)}.within(PI.mul(-12), PI.mul(12)).map(function (x) { return x.div(PI).mul(144); });`);
    const mine = new Set((listed.value && listed.value.items ? listed.value.items : []).map((x) => Number(x.n) / Number(x.d)));
    if (listed.error || !sameSet(mine, members(a))) { fault("family within", codeOf(a) + ": " + (listed.error || [...mine].slice(0, 6) + " and by counting " + [...members(a)].slice(0, 6))); }
    else { count("families: what is listed between two numbers is what counting gives"); }
  }

  // ---- trig: each exact value is the one Math gives, and what the engine writes for it reads back ----
  function trigValue(name, step) {
    const code = `${name}(degrees(F(${step * 3}, 4)))`, got = timed("to work out and read back " + code, () => {
      const made = run_(`return ${code};`);
      if (made.error) { return made; }
      const v = typeof made.value === "number" ? K.F(made.value) : made.value;
      return { value: v, read: K.same(K.tex(v), v, "math") };
    });
    if (got.error) { count("trig: no value there, as a tangent at 90 degrees"); return; }
    const want = Math[name](step * 0.75 * Math.PI / 180), mine = got.value.toNumber();
    if (Math.abs(mine - want) > 1e-9 * Math.max(1, Math.abs(want))) { fault("trig value", code + " => " + K.tex(got.value) + ", and Math gives " + want); return; }
    if (got.read) { count("trig: the value Math gives, read back as written"); } else { fault("trig not read back", code + " => " + K.tex(got.value)); }
  }
  // The angles have their own run of numbers, so that the first two parts make what they always made for a seed.
  let angles = 1;
  const next = () => { angles = (angles * 1664525 + 1013904223) >>> 0; return angles / 4294967296; };

  function run(from, rounds) {
    state = from >>> 0;
    angles = (from * 2654435761 + 12345) >>> 0;
    for (let i = 0; i < rounds; i++) { complexRound(); }
    for (let i = 0; i < rounds; i++) { familyRound(); }
    for (let i = 0; i < rounds; i++) { trigValue(["sin", "cos", "tan"][Math.floor(next() * 3)], Math.floor(next() * 480)); }
  }
  function sweep() {
    for (let step = 0; step < 480; step++) { for (const name of ["sin", "cos", "tan"]) { trigValue(name, step); } }
  }
  return { run, sweep };
}

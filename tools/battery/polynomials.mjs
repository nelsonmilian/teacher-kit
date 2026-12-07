// What is done with a polynomial, beside the polynomial put back together and plain decimals. One kind of
// tools/random_battery.mjs, which says how to run it. It does not use the library.
//
// Each round asks seven things, each of polynomials made at random for it:
//   1. Division: the quotient times the divisor plus the remainder is the polynomial, the remainder is of lower
//      degree, the division written out is read back, and the division of another polynomial is not taken for it.
//   2. Repeated factors: a polynomial built from factors to powers is factored to the same polynomial, each root
//      has the multiplicity it was given, and the roots are as many as were put in.
//   3. The rule of a sequence: the terms of a polynomial rule give the rule back.
//   4. A polynomial as it is stated: with its terms in another order it is taken, and with one number changed or
//      one term cut in two it is not.
//   5. Limits of one polynomial over another, from each side and far out, beside decimals close by.
//   6. Turning points: where the slope changes sign, and at no other place where the slope is zero.
//   7. Vertex form read back, and every antiderivative with its + C: read back, with C first, not without the C,
//      and its derivative is the polynomial.
export const about = "division, repeated factors, sequences, stated polynomials, limits, turning points and forms, beside decimals";
export const usual = 2000;
export const library = false;

export async function make(ctx) {
  const { K, count, fault } = ctx;
  let state = 1;
  const rnd = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const run_ = (code) => K.runCheck(code, null, null);
  const num = () => (rnd() < 0.8 ? String(int(-6, 6)) : `F(${int(-9, 9)}, ${int(2, 5)})`);
  const poly = (degree, lead) => { const cs = []; for (let i = 0; i <= degree; i++) { cs.push(i === 0 ? (lead || String(pick([1, 1, 2, 3, -1, -2]))) : num()); } return `P(${cs.join(", ")})`; };
  const same = (text, value) => { try { return K.same(text, value, "math"); } catch (e) { return false; } };
  const shared = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a || 1; };

  // 1. division
  function division() {
    const p = poly(int(1, 6)), d = poly(int(1, 3));
    const r = run_(`var p = ${p}, d = ${d}, q = p.quotient(d), r = p.remainder(d); return [P(q).mul(d).add(r).sub(p), F(P(r).degree() < d.degree() || !P(r).letters().length ? 1 : 0)];`);
    count("division: pairs tried");
    if (r.error || K.show(r.value) !== "0, 1") { fault("division", p + " by " + d + ": " + (r.error || K.show(r.value))); return; }
    const whole = run_(`return ${p}.dividedBy(${d});`);
    if (whole.error) { fault("dividedBy", p + " by " + d + ": " + whole.error); return; }
    const text = K.tex(whole.value);
    if (!same(text, whole.value)) { fault("division not read back", text); }
    const other = run_(`return ${p}.add(1).dividedBy(${d});`);
    if (!other.error && same(K.tex(other.value), whole.value)) { fault("division took another", K.tex(other.value) + " for " + text); }
  }

  // 2. repeated factors
  function repeated() {
    const count_ = int(1, 3), roots = {};
    let code = String(pick([1, 2, -1, 3])), degree = 0;
    for (let j = 0; j < count_; j++) {
      const power = int(1, 3), kind = int(0, 3);
      if (kind <= 1) { const top = int(-5, 5), bottom = pick([1, 1, 1, 2, 3]), g = shared(top, bottom), key = `F(${top / g}, ${bottom / g})`; roots[key] = (roots[key] || 0) + power; code = `P(${code}).mul(P(${bottom}, ${-top}).pow(${power}))`; degree += power; }
      else if (kind === 2) { const c = pick([1, 2, 3, 5]); code = `P(${code}).mul(P(1, 0, ${c}).pow(${power}))`; degree += 2 * power; }
      else { const c = pick([2, 3, 5]); code = `P(${code}).mul(P(1, 0, ${-c}).pow(${power}))`; degree += 2 * power; roots[`root(${c})`] = (roots[`root(${c})`] || 0) + power; roots[`root(${c}).neg()`] = (roots[`root(${c}).neg()`] || 0) + power; }
    }
    if (degree > 12) { return; }
    count("repeated factors: polynomials tried");
    const f = run_(`var p = ${code}; return p.factored();`);
    if (f.error) { if (/Cannot be sure/.test(f.error)) { count("repeated factors: refused, the engine cannot be sure"); } else { fault("factored", code + ": " + f.error); } return; }
    // What is written reads back as the same polynomial.
    const back = run_(`var p = ${code}; return p.anyForm();`);
    if (!same(K.tex(f.value), back.value)) { fault("factored form is another polynomial", K.tex(f.value) + " for " + code); }
    for (const key of Object.keys(roots)) {
      const m = run_(`return ${code}.multiplicity(${key});`);
      if (m.error || K.show(m.value) !== String(roots[key])) { fault("multiplicity", code + " at " + key + ": " + (m.error || K.show(m.value)) + " and not " + roots[key]); }
    }
    const all = run_(`return F(${code}.roots().length);`);
    if (all.error && /what is left has degree/.test(all.error)) { count("repeated factors: roots refused, too high a degree is left"); }
    else if (all.error || K.show(all.value) !== String(Object.keys(roots).length)) { if (Object.keys(roots).length) { fault("roots", code + ": " + (all.error || K.show(all.value)) + " and not " + Object.keys(roots).length); } }
  }

  // 3. the rule of a sequence
  function sequence() {
    const degree = int(0, 4), first = pick([0, 1, 1, 2]), terms = Math.max(3, degree + int(2, 4)), p = poly(degree);
    const r = run_(`var p = P(${p}.at({ x: P("n") })), terms = []; for (var k = 0; k < ${terms}; k++) { terms.push(p.at(k + ${first})); } return nthTerm(terms, ${first}).sub(p);`);
    count("sequences: rules tried");
    if (r.error || K.show(r.value) !== "0") { fault("nthTerm", p + " from " + first + ": " + (r.error || K.show(r.value))); }
  }

  // 4. a polynomial as it is stated
  function stated() {
    const letters = pick([["x"], ["x"], ["x", "y"], ["a", "b", "c"]]), terms = {}, howMany = int(2, 5);
    for (let j = 0; j < howMany; j++) { const powers = letters.map(() => int(0, 3)); const c = int(-9, 9) || 4; terms[powers.join(",")] = [rnd() < 0.2 ? [c, int(2, 5)] : [c, 1], powers]; }
    const list = Object.values(terms).filter(([c]) => c[0] % c[1] !== 0 || c[1] === 1);
    if (list.length < 2) { return; }
    const code = list.map(([c, powers]) => `P(F(${c[0]}, ${c[1]}))` + powers.map((p, k) => (p ? `.mul(P("${letters[k]}").pow(${p}))` : "")).join("")).join(".add(") + ")".repeat(list.length - 1);
    const r = run_("return " + code + ";");
    if (r.error) { fault("stated", code + ": " + r.error); return; }
    if (!(K.tex(r.value).match(/[a-z]/))) { return; }
    count("stated polynomials: tried");
    const written = ([c, powers], k, sign) => {
      const g = shared(c[0], c[1]), top = Math.abs(c[0]) / g, bottom = c[1] / g;
      const word = powers.map((p, j) => (p ? letters[j] + (p > 1 ? "^" + p : "") : "")).join("");
      const size = bottom === 1 ? (top === 1 && word ? "" : String(top)) : pick([`\\frac{${top}}{${bottom}}`, word ? `\\frac{${top === 1 ? "" : top}${word}}{${bottom}}` : `\\frac{${top}}{${bottom}}`]);
      const body = size.endsWith(`}{${bottom}}`) && size.includes(word) && word && !size.startsWith(`\\frac{${top}}`) ? size : size + word;
      return (k ? (c[0] * sign < 0 ? " - " : " + ") : (c[0] * sign < 0 ? "-" : "")) + (body || "1");
    };
    // The engine's own merged terms, shuffled.
    const merged = [];
    for (const term of Object.values(r.value.terms)) { merged.push([[Number(term[0].n), Number(term[0].d)], letters.map((l) => term[1][l] || 0)]); }
    const shuffled = merged.map((t) => [rnd(), t]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    const text = shuffled.map((t, k) => written(t, k, 1)).join("");
    if (!same(text, r.value)) { fault("stated polynomial refused", text + " for " + K.tex(r.value)); }
    // One number changed, and one term cut in two.
    const off = shuffled.map((t, k) => (k === 0 ? [[t[0][0] + t[0][1], t[0][1]], t[1]] : t)).filter((t) => t[0][0] !== 0);
    const wrong = off.map((t, k) => written(t, k, 1)).join("");
    if (off.length && same(wrong, r.value)) { fault("another polynomial taken", wrong + " for " + K.tex(r.value)); }
    const cut = text + " + " + written([[1, 1], shuffled[0][1]], 0, 1) + " - " + written([[1, 1], shuffled[0][1]], 0, 1);
    if (same(cut, r.value)) { fault("uncombined taken", cut); }
  }

  // 5. limits beside decimals
  const value = (code, x) => { const r = run_(`var f = ${code}; return f.at ? f.at(F("${x}")) : f;`); return r.error ? NaN : Number(r.value.n) / Number(r.value.d); };
  function limits() {
    const a = int(-3, 3), common = `P(1, ${-a})`, top = `${poly(int(0, 2))}.mul(${common}.pow(${int(0, 2)}))`, bottom = `${poly(int(0, 2))}.mul(${common}.pow(${int(1, 2)}))`;
    const f = `${top}.div(${bottom})`;
    const made = run_(`return ${f}.anyForm ? ${f} : ${f};`);
    if (made.error) { return; }
    for (const side of ["+", "-", null]) {
      const r = run_(`return limit(${f}, ${a}${side ? `, "${side}"` : ""});`);
      count("limits: tried");
      if (r.error) { if (!/takes a polynomial/.test(r.error)) { fault("limit", f + ": " + r.error); } continue; }
      const shown = K.show(r.value), near = (s) => value(f, (a + s * 1e-6).toFixed(7));
      const right = near(1), left = near(-1), want = side === "+" ? right : side === "-" ? left : null;
      const big = (v) => Math.abs(v) > 1e3;
      let fine;
      if (shown === "\\infty" || shown === "-\\infty") { const s = shown === "\\infty" ? 1 : -1; fine = side ? big(want) && Math.sign(want) === s : big(right) && big(left) && Math.sign(right) === s && Math.sign(left) === s; }
      else if (shown === "does not exist") { fine = !side && big(right) && big(left) && Math.sign(right) !== Math.sign(left); }
      else { const got = Number(r.value.n) / Number(r.value.d); fine = Math.abs(got - (side ? want : right)) < 1e-3 * Math.max(1, Math.abs(got)) && (side || Math.abs(got - left) < 1e-3 * Math.max(1, Math.abs(got))); }
      if (!fine) { fault("limit", `${f} at ${a} ${side || ""}: ${shown}, and decimals close by give ${left} and ${right}`); }
    }
    const far = run_(`return limit(${f}, Infinity);`);
    count("limits: tried");
    if (!far.error) {
      const shown = K.show(far.value), v = value(f, "1000000");
      const fine = shown === "\\infty" ? v > 1e3 : shown === "-\\infty" ? v < -1e3 : Math.abs(Number(far.value.n) / Number(far.value.d) - v) < 1e-3;
      if (!fine) { fault("limit far out", f + ": " + shown + ", and at a million it is " + v); }
    }
  }

  // 6. turning points: the slope changes sign at each, and at no other place where it is zero
  function turning() {
    const roots = [], howMany = int(1, 3);
    let slope = String(pick([1, -1, 2, 3]));
    for (let j = 0; j < howMany; j++) { const at = int(-4, 4), power = int(1, 3); roots.push([at, power]); slope = `P(${slope}).mul(P(1, ${-at}).pow(${power}))`; }
    const merged = {};
    roots.forEach(([at, power]) => { merged[at] = (merged[at] || 0) + power; });
    const want = Object.keys(merged).filter((at) => merged[at] % 2).map(Number).sort((a, b) => a - b);
    const r = run_(`var f = ${slope}.antiderivative(); return f.turningPoints().map(function (p) { return p.x; }).concat([F(99)]);`);
    count("turning points: curves tried");
    const got = r.error ? r.error : K.show(r.value);
    if (got !== want.concat([99]).join(", ")) { fault("turning points", slope + ": " + got + " and not " + want.join(", ")); }
  }

  // 7. vertex form and every antiderivative read back
  function forms() {
    const q = poly(2), v = run_(`return ${q}.vertexForm();`), plain = run_(`return ${q}.anyForm();`);
    count("forms: tried");
    if (v.error || !same(K.tex(v.value), v.value) || !same(K.tex(v.value), plain.value)) { fault("vertex form", q + ": " + (v.error || K.tex(v.value))); }
    const p = poly(int(0, 4)), family = run_(`return ${p}.integral();`);
    count("forms: tried");
    if (family.error || !same(K.tex(family.value), family.value) || !same(("C + " + K.tex(family.value).replace(/ \+ C$/, "")).replace("C + -", "C - "), family.value) || same(K.tex(family.value).replace(/ \+ C$/, ""), family.value)) { fault("+ C", p + ": " + (family.error || K.tex(family.value))); }
    const back = run_(`return ${p}.integral().whole ? ${p}.antiderivative().derivative().sub(${p}) : 1;`);
    if (back.error || K.show(back.value) !== "0") { fault("derivative of antiderivative", p); }
  }

  // One thing at a time, each for every round: the order the numbers were always drawn in for a seed.
  function run(from, rounds) {
    state = from >>> 0;
    for (const part of [division, repeated, sequence, stated, limits, turning, forms]) {
      for (let i = 0; i < rounds; i++) { part(); }
    }
  }
  return { run };
}

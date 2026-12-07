// Exact numbers with roots and π, as the engine holds them, beside the Compute Engine's digits and beside themselves.
// One kind of tools/random_battery.mjs, which says how to run it.
//
// Each round makes one number from fractions, π, and square, cube and fourth roots, by adding, taking away,
// multiplying, dividing, taking a root or a power, and asks five things:
//   1. It has the library's digits, to 40 places.
//   2. Less itself it is the fraction 0, and over itself the fraction 1.
//   3. Its own writing is read back as the same number, written out.
//   4. Times another and over it again, and plus another and less it again, it comes back.
//   5. Its cube root cubed, and the square root of its square, come back. Where a root of a sum does not come out
//      the engine may not be able to tell: then it has to say so, and never say the two differ.
// A number the engine refuses as too large to hold is left out and counted.
//
// Those numbers are all of ordinary size. So each round also makes a large one, a root or π or a sum or product of
// them times a whole number of up to 40 digits, and asks three more things:
//   6. Rounded to a step picked at random, to the nearest, up and down, it is the library's digits rounded.
//   7. It lies between the whole number below it and the next, and its decimal is the library's.
//   8. Less the whole number below it, its decimal is still the library's: what is left of two large parts.
export const about = "numbers with roots and π: the library's digits to 40 places, and arithmetic that undoes itself";
export const usual = 1500;
export const library = true;

const DEPTH = 3;
// What the engine says of a number past what it holds. These are refusals with a reason, and not faults.
const PAST = /divides by zero|too many parts|too large|Cannot divide by|Too close|past the 60th|this many roots/;

export async function make(ctx) {
  const { K, count, fault, timed, flags } = ctx, { F } = K, ce = await ctx.engine();
  ce.precision = 90;
  let seed = 1;
  function random() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  const pick = (list) => list[Math.floor(random() * list.length)];
  const int = (low, high) => low + Math.floor(random() * (high - low + 1));

  // A random number, as the engine's value and as the library's expression. Each is [value, json].
  function leaf() {
    const kind = random();
    if (kind < 0.3) { const n = int(1, 12); return [F(n), n]; }
    if (kind < 0.4) { const n = int(1, 9), d = int(2, 7); return [F(n, d), ["Rational", n, d]]; }
    if (kind < 0.55) { return [K.PI, "Pi"]; }
    const under = int(2, 30), index = pick([2, 2, 2, 3, 3, 4]);
    return [K.root(under, index), index === 2 ? ["Sqrt", under] : ["Root", under, index]];
  }
  function made(depth) {
    if (depth === 0 || random() < 0.15) { return leaf(); }
    const how = pick(["add", "add", "sub", "mul", "mul", "div", "root", "pow", "neg"]);
    const a = made(depth - 1);
    if (how === "neg") { return [a[0].neg(), ["Negate", a[1]]]; }
    if (how === "root") {
      const index = pick([2, 2, 3]);
      const sign = a[0] instanceof F ? Math.sign(Number(a[0].n)) : a[0].sign();
      if (sign === 0) { return a; }
      const inside = sign < 0 ? [a[0].neg(), ["Negate", a[1]]] : a;
      return [K.root(inside[0], index), index === 2 ? ["Sqrt", inside[1]] : ["Root", inside[1], index]];
    }
    if (how === "pow") { const k = pick([2, 2, 3, -1]); return [a[0].pow(k), ["Power", a[1], k]]; }
    const b = made(depth - 1);
    if (how === "add") { return [a[0].add(b[0]), ["Add", a[1], b[1]]]; }
    if (how === "sub") { return [a[0].sub(b[0]), ["Subtract", a[1], b[1]]]; }
    if (how === "mul") { return [a[0].mul(b[0]), ["Multiply", a[1], b[1]]]; }
    return [a[0].div(b[0]), ["Divide", a[1], b[1]]];
  }
  const isZero = (x) => x instanceof F && x.n === 0n;
  // The library's digits as an exact fraction.
  function digitsOf(json) {
    const text = ce.box(json).N().latex.replace(/\\,|\s/g, "").replace(/\\cdot10\^\{?(-?\d+)\}?/, "e$1");
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:e(-?\d+))?$/.exec(text);
    if (!m) { throw new Error("library gave " + text); }
    const after = (m[3] || "").slice(0, 70), power = Number(m[4] || 0);
    let value = F(BigInt(m[2] + after), 10n ** BigInt(after.length));
    value = power >= 0 ? value.mul(F(10n ** BigInt(power))) : value.div(F(10n ** BigInt(-power)));
    return m[1] ? value.neg() : value;
  }
  const short = (text) => (text.length > 300 ? text.slice(0, 300) + " ..." : text);

  // The large ones have their own run of numbers, so that the first five parts make what they always made for a seed.
  let larger = 1;
  const next = () => { larger = (larger * 1664525 + 1013904223) >>> 0; return larger / 4294967296; };
  const UNITS = [
    () => [K.PI, "Pi"], () => [K.root(2), ["Sqrt", 2]], () => [K.root(3), ["Sqrt", 3]], () => [K.root(7, 3), ["Root", 7, 3]],
    () => [K.root(2).add(K.root(3)), ["Add", ["Sqrt", 2], ["Sqrt", 3]]], () => [K.PI.mul(K.root(5)), ["Multiply", "Pi", ["Sqrt", 5]]],
    () => [K.PI.pow(2), ["Power", "Pi", 2]], () => [K.PI.sub(K.root(2)), ["Subtract", "Pi", ["Sqrt", 2]]],
    () => [K.root(K.root(2).add(1)), ["Sqrt", ["Add", 1, ["Sqrt", 2]]]],
  ];
  const digitsKept = {};
  function largeRound() {
    const which = Math.floor(next() * UNITS.length), power = 3 + Math.floor(next() * 34), whole = 1 + Math.floor(next() * 9999), minus = next() < 0.3;
    const places = Math.floor(next() * (power + 8)) - 6, way = [undefined, "up", "down"][Math.floor(next() * 3)];
    const size = F(BigInt(minus ? -whole : whole) * 10n ** BigInt(power)), [unit, json] = UNITS[which]();
    // The library's digits of the root or π alone, to 70 places. Times a whole number they are still digits of its.
    digitsKept[which] = digitsKept[which] || digitsOf(json);
    const x = unit.mul(size), theirs = digitsKept[which].mul(size), step = places >= 0 ? F(10n ** BigInt(places)) : F(1n, 10n ** BigInt(-places));
    const said = () => JSON.stringify(json) + " times " + size + " to " + step + (way ? " " + way : "");
    count("large numbers made");
    try {
      const mine = timed("to round " + said(), () => K.rounded(x, step, way)), want = K.rounded(theirs, step, way);
      if (mine.eq(want)) { count("large: rounded as the library's digits round"); } else { fault("large rounding", said() + ": " + mine + " and the library's digits give " + want); }
      const below = K.rounded(theirs, 1, "down"), near = (a, b) => Math.abs(a - b) <= 4e-15 * Math.max(Math.abs(a), Math.abs(b));
      if (x.gt(below) && x.lt(below.add(1)) && near(x.toNumber(), theirs.toNumber())) { count("large: between the whole numbers on each side, with the library's decimal"); }
      else { fault("large size", said() + ": " + x.toNumber() + " and the library's " + theirs.toNumber()); }
      const left = x.sub(below).toNumber(), wanted = theirs.sub(below).toNumber();
      if (Math.abs(left - wanted) <= 1e-15) { count("large: what is left over the whole number below has the library's decimal"); }
      else { fault("large left over", said() + ": " + left + " and the library's " + wanted); }
    } catch (error) { fault("large threw", said() + ": " + error.message.slice(0, 200)); }
  }

  function run(from, rounds) {
    seed = from;
    larger = (from * 2654435761 + 97) >>> 0;
    for (let i = 0; i < rounds; i++) {
      largeRound();
      let pair, other = null;
      try { pair = timed("to make a number", () => made(DEPTH)); } catch (error) {
        if (PAST.test(error.message)) { count("left out: past what the engine holds, or divides by zero"); if (flags.past) { console.log("PAST", error.message.slice(0, 200)); } continue; }
        fault("making a number", error.message.slice(0, 300)); continue;
      }
      const [x, json] = pair;
      count("numbers made");
      count("held as " + x.constructor.name);
      try {
        // 1. The same digits as the library: worked to 45 places, and compared at 40 for the size of the number.
        const mine = K.rounded(x, F(1, 10n ** 45n)), theirs = digitsOf(json), gap = mine.sub(theirs), size = gap.n < 0n ? gap.neg() : gap;
        const large = theirs.n < 0n ? theirs.neg() : theirs;
        if (size.mul(F(10n ** 40n)).lt(large.add(1))) { count("digits: the library's, to 40 places"); } else { fault("digits", short(K.tex(x)) + " from " + JSON.stringify(json) + ": " + mine.toNumber() + " and the library's " + theirs.toNumber()); }
        // 2. Less itself is the fraction 0, and over itself the fraction 1.
        if (isZero(x.sub(x)) && (isZero(x) || (x.div(x) instanceof F && x.div(x).eq(1)))) { count("less itself is 0, and over itself is 1"); } else { fault("less or over itself", short(K.tex(x))); }
        // 3. Its own writing is read back as the same number, written out.
        if (x instanceof F || K.same(K.tex(x), x, "math")) { count("read back as written"); } else { fault("read back", short(K.tex(x))); }
        // 4. Times another and over it again, and plus another and less it again.
        try { other = made(2)[0]; } catch (error) { other = F(3, 7); }
        if (!isZero(other)) {
          if (isZero(x.mul(other).div(other).sub(x)) && isZero(x.add(other).sub(other).sub(x)) && isZero(x.div(other).mul(other).sub(x))) { count("times, over, plus and less another: undone"); } else { fault("not undone", short(K.tex(x)) + " with " + short(K.tex(other))); }
        }
        // 5. The cube root, cubed, and the square root of its square.
        const positive = x instanceof F ? (x.n < 0n ? x.neg() : x) : (x.sign() < 0 ? x.neg() : x);
        for (const [name, back] of [["cube", () => K.root(x, 3).pow(3)], ["square", () => K.root(x.mul(x), 2)]]) {
          const got = back(), target = name === "cube" ? x : positive;
          if (isZero(got.sub(target))) { count("a root and its power: come back"); continue; }
          let told;
          try { told = got.eq(target); } catch (error) { told = error.message; }
          if (told === false) { fault("a root and its power said to differ", name + " of " + short(K.tex(x)) + ": " + short(K.tex(got))); } else if (told === true) { count("a root and its power: come back"); } else { count("a root and its power: the engine says it cannot tell"); }
        }
      } catch (error) {
        if (PAST.test(error.message)) { count("left out: past what the engine holds, or divides by zero"); if (flags.past) { console.log("PAST", error.message.slice(0, 200)); } continue; }
        fault("threw", short(K.tex(x)) + ": " + error.message.slice(0, 200) + (other ? " | with " + short(K.tex(other)) : "") + " | from " + JSON.stringify(json).slice(0, 300));
      }
    }
  }
  return { run };
}

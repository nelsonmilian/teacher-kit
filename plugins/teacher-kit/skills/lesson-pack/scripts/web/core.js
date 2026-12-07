// Exact fractions, numbers with a root or π in them, polynomials, how answers are shown, and the answer checks.
// It runs in the page (as window.KitCore) and under Node (require). It has no dependencies.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  root.KitCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LEVELS = ["practice", "stretch", "challenge"];
  var SHOW_AS = ["integer", "fraction", "mixed", "decimal", "money", "percent", "scientific", "repeating", "text", "math"];

  /* ---------- exact fractions ---------- */

  // Plain arithmetic keeps a whole number exact only up to 9,007,199,254,740,991. Past that it drops digits without
  // a word: 3 ** 40 comes out 33 too small. So a plain number that large is never taken as exact.
  function tooLarge(x) {
    return withCommas(BigInt(x)) + " is past 9,007,199,254,740,991, where plain arithmetic " +
      "stops being exact, so its last digits may be wrong. Work with F from the start: F(3).pow(40), F(a).mul(b). " +
      'A large number is written in quotes: F("12345678901234567890").';
  }
  function big(x) {
    if (typeof x === "bigint") { return x; }
    if (typeof x === "number") {
      if (!Number.isInteger(x)) {
        throw new Error(x + " is not a whole number. Use F(top, bottom) for a fraction." +
          (/^-?\d+\.\d{1,6}$/.test(String(x)) ? ' A decimal goes in quotes, F("' + x + '"), and so does one in a given: rate = "' + x + '".' : ""));
      }
      if (!Number.isSafeInteger(x)) { throw new Error(tooLarge(x)); }
      return BigInt(x);
    }
    if (typeof x === "string" && /^-?\d+$/.test(x.trim())) { return BigInt(x.trim()); }
    if (x instanceof Complex) { throw new Error(x + " is a complex number, and a real one goes here. Take a part of it: z.re(), z.im() or z.abs()."); }
    if (x instanceof Factorial) { throw new Error(x + " cannot be multiplied out while it has a letter in it. Divide it by another factorial first: factorial(n).div(factorial(n.sub(2))) is n^2 - n. Then multiply what that gives."); }
    throw new Error("Cannot make a number from " + String(x) + ".");
  }
  function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { var t = a % b; a = b; b = t; } return a; }

  // F(3, 5) is three fifths. F(7) is seven. F(fraction) is that fraction. F("1 1/4") is five fourths. Every result is reduced.
  function F(top, bottom) {
    if (!(this instanceof F)) { return new F(top, bottom); }
    if (top instanceof F && bottom === undefined) { this.n = top.n; this.d = top.d; return; }
    if (top instanceof F || bottom instanceof F) { var q = F(top).div(F(bottom === undefined ? 1 : bottom)); this.n = q.n; this.d = q.d; return; }
    // A number as a picture writes it, "3/4", "1 1/4" or "0.25", so that a check can read one from its picture.
    if (typeof top === "string" && bottom === undefined && !/^\s*-?\d+\s*$/.test(top)) {
      var read = parseAnswer(top);
      if (!(read instanceof F)) { throw new Error("Cannot make a number from " + top + "."); }
      this.n = read.n; this.d = read.d;
      return;
    }
    var n = big(top), d = bottom === undefined ? 1n : big(bottom);
    if (d === 0n) { throw new Error("divides by zero"); }
    if (d < 0n) { n = -n; d = -d; }
    var g = gcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  function f(x) { return x instanceof F ? x : F(x); }
  // A fraction that meets a number with roots or π in it, a polynomial, or one polynomial over another, becomes one
  // of those, and the work goes on there.
  function wider(o) { return o instanceof Surd || o instanceof Exact || o instanceof Complex || o instanceof Poly || o instanceof Rational || o instanceof Fn; }
  function widened(self, o) {
    return o instanceof Surd ? new Surd(self, F(0), o.unit) : o instanceof Exact ? wideOf(self) : o instanceof Complex ? new Complex(self, F(0)) : polyOf(self);
  }
  F.prototype.add = function (o) { if (wider(o)) { return widened(this, o).add(o); } o = f(o); return F(this.n * o.d + o.n * this.d, this.d * o.d); };
  F.prototype.sub = function (o) { if (wider(o)) { return widened(this, o).sub(o); } o = f(o); return F(this.n * o.d - o.n * this.d, this.d * o.d); };
  F.prototype.mul = function (o) { if (wider(o)) { return widened(this, o).mul(o); } o = f(o); return F(this.n * o.n, this.d * o.d); };
  F.prototype.div = function (o) {
    if (wider(o)) { return widened(this, o).div(o); }
    o = f(o);
    if (o.n === 0n) { throw new Error("divides by zero"); }
    return F(this.n * o.d, this.d * o.n);
  };
  F.prototype.neg = function () { return F(-this.n, this.d); };
  F.prototype.cmp = function (o) {
    if (o instanceof Complex) { return o.cmp(this); }
    if (o instanceof Surd || o instanceof Exact) { return -o.cmp(this); }
    o = f(o);
    var l = this.n * o.d, r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  };
  F.prototype.eq = function (o) { return !(o instanceof Complex) && this.cmp(o) === 0; };
  F.prototype.lt = function (o) { return this.cmp(o) < 0; };
  F.prototype.gt = function (o) { return this.cmp(o) > 0; };
  F.prototype.le = function (o) { return this.cmp(o) <= 0; };
  F.prototype.ge = function (o) { return this.cmp(o) >= 0; };
  F.prototype.isWhole = function () { return this.d === 1n; };
  F.prototype.toString = function () { return this.d === 1n ? String(this.n) : this.n + "/" + this.d; };
  F.prototype.toNumber = function () {
    var top = Number(this.n), bottom = Number(this.d);
    if (isFinite(top) && isFinite(bottom)) { return top / bottom; }
    // One of the two is past what a plain decimal holds: the first 20 digits of the quotient, and where its point is.
    var shift = String(this.d).length - String(this.n < 0n ? -this.n : this.n).length + 20;
    var digits = shift >= 0 ? this.n * 10n ** BigInt(shift) / this.d : this.n / (this.d * 10n ** BigInt(-shift));
    return Number(digits + "e" + -shift);
  };

  // The whole number that gives n when it is raised to that power, or null when no whole number does.
  function wholeRoot(n, power) {
    if (n < 0n) {
      if (power % 2n === 0n) { return null; }
      var under = wholeRoot(-n, power);
      return under === null ? null : -under;
    }
    var low = floorRoot(n, power);
    return low ** power === n ? low : null;
  }
  // The largest whole number that, raised to that power, is no more than n.
  function floorRoot(n, power) {
    if (n < 2n) { return n; }
    // Newton's steps, begun above the root, come down onto it and stop there.
    var at = 1n << (BigInt(n.toString(2).length) / power + 1n);
    for (;;) {
      var next = ((power - 1n) * at + n / at ** (power - 1n)) / power;
      if (next >= at) { return at; }
      at = next;
    }
  }
  // F(2, 3).pow(2) is 4/9, F(2).pow(-3) is 1/8 and F(8).pow(F(2, 3)) is 4. A power that is not a fraction is a root
  // that stays exact: F(5).pow(F(3, 4)) is the fourth root of 125.
  var POWER_MOST = 200000n;   // how long a result may be, in binary digits
  F.prototype.pow = function (power) {
    if (fnLettered(power)) { return fnPow(this, power); }
    var e = f(power), up = e.n < 0n ? -e.n : e.n, top = this.n, bottom = this.d;
    if (this.n === 0n && e.n <= 0n) { throw new Error(e.n === 0n ? "0 to the power 0 has no value." : "divides by zero"); }
    if (e.d !== 1n) {
      if (this.n < 0n && e.d % 2n === 0n) { throw new Error(this + " to the power " + e + " is not a real number."); }
      top = wholeRoot(top, e.d);
      bottom = wholeRoot(bottom, e.d);
      if (top === null || bottom === null) { return powerOf(rootOf(this, e.d), F(e.n)); }
    }
    if (up * BigInt(top.toString(2).length + bottom.toString(2).length) > POWER_MOST) {
      throw new Error(this + " to the power " + e + " is too large to work out exactly.");
    }
    top = top ** up;
    bottom = bottom ** up;
    return e.n < 0n ? F(bottom, top) : F(top, bottom);
  };

  /* ---------- numbers with a root or π in them ---------- */

  // a + b·u, exact: a and b are fractions, and u is the square root of a whole number with no square in it, or π.
  // root(12) is 2√3 and PI is π. They add, subtract, multiply and divide like fractions and stay exact. Where the
  // result has two different roots in it, a power of π, or π under it, a wider kind of number holds it: Exact, below.
  function Surd(a, b, unit) { this.a = a; this.b = b; this.unit = unit; }   // unit: the whole number under the root, or "pi"
  // Beside an expression with a letter in it, a number is that expression's kind, and the work goes on there:
  // PI.mul(P("r").pow(2)) is πr^2.
  function lettered_(o) { return o instanceof Poly || o instanceof Rational || o instanceof Fn; }
  function surd(a, b, unit) { return b.n === 0n ? a : new Surd(a, b, unit); }   // nothing left of the root: a plain fraction
  function parts(x) { return x instanceof Surd ? x : { a: f(x), b: F(0), unit: null }; }
  function sharedUnit(x, y) { return x.unit === null ? y.unit : x.unit; }
  // Whether the two have different roots, or a root and π, so that no one root holds what they make together.
  function apart(x, o) { return o instanceof Exact || (o instanceof Surd && o.unit !== x.unit); }
  function signOf(x) { return x.n < 0n ? -1 : x.n > 0n ? 1 : 0; }

  // The square root of a whole number or a fraction, with every square taken out in front: root(12) is 2√3,
  // root(49) is 7 and root(F(1, 2)) is √2 over 2. root(20, 3) is the cube root of 20, and any root up to the 60th
  // goes the same way. The root of a number that has a root or π in it is worked out too: root(F(3).add(root(8)))
  // is 1 + √2.
  function rootOf(x, index) {
    var n = index === undefined ? 2 : typeof index === "number" ? index : wholeOf(index, "root");
    if (!Number.isInteger(n) || n < 2 || n > 60) {
      throw new Error("root takes which root to take as a whole number from 2 to 60: root(20, 3) is the cube root of 20.");
    }
    if (x instanceof Surd || x instanceof Exact) { return rootOfWide(x, n); }
    x = f(x);
    if (n !== 2) {
      if (x.n === 0n) { return x; }
      if (x.n < 0n && n % 2 === 0) { throw new Error("The " + nthName(n) + " root of " + x + " is not a real number."); }
      var size = made(rootOfFraction(x.n < 0n ? x.neg() : x, BigInt(n)), oneSum());
      return x.n < 0n ? size.neg() : size;
    }
    if (x.n < 0n) { throw new Error("The square root of " + x + " is not a real number. Complex.root(" + x + ") is the complex one."); }
    // √(top/bottom) = √(top × bottom) / bottom.
    var inside = x.n * x.d, front = 1n;
    if (inside > 1000000000000n) { throw new Error("The square root of " + x + " is too large to simplify here."); }
    for (var i = 2n; i * i <= inside; i++) {
      while (inside % (i * i) === 0n) { inside /= i * i; front *= i; }
    }
    return inside <= 1n ? F(inside * front, x.d) : new Surd(F(0), F(front, x.d), inside);
  }

  Surd.prototype.add = function (o) {
    if (lettered_(o)) { return polyOf(this).add(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).add(o); }
    if (apart(this, o)) { return wideOf(this).add(o); }
    o = parts(o);
    return surd(this.a.add(o.a), this.b.add(o.b), sharedUnit(this, o));
  };
  Surd.prototype.sub = function (o) {
    if (lettered_(o)) { return polyOf(this).sub(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).sub(o); }
    if (apart(this, o)) { return wideOf(this).sub(o); }
    o = parts(o);
    return surd(this.a.sub(o.a), this.b.sub(o.b), sharedUnit(this, o));
  };
  Surd.prototype.neg = function () { return new Surd(this.a.neg(), this.b.neg(), this.unit); };
  Surd.prototype.mul = function (o) {
    if (lettered_(o)) { return polyOf(this).mul(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).mul(o); }
    // Two different roots multiply into one, √2 × √3 = √6, and π times π is π²: the wider kind works both out.
    if (apart(this, o) || (o instanceof Surd && o.unit === "pi" && this.unit === "pi")) { return wideOf(this).mul(o); }
    o = parts(o);
    var unit = sharedUnit(this, o), both = this.b.mul(o.b);
    var squared = both.n === 0n ? F(0) : both.mul(F(unit));
    return surd(this.a.mul(o.a).add(squared), this.a.mul(o.b).add(this.b.mul(o.a)), unit);
  };
  Surd.prototype.div = function (o) {
    if (lettered_(o)) { return polyOf(this).div(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).div(o); }
    if (apart(this, o)) { return wideOf(this).div(o); }
    o = parts(o);
    if (o.unit === null) { return new Surd(this.a.div(o.a), this.b.div(o.a), this.unit); }
    if (this.unit === "pi") {
      // π over π is a fraction. Anything else over a number with π in it has π under it.
      return o.a.n === 0n && this.a.n === 0n ? this.b.div(o.b) : wideOf(this).div(wideOf(new Surd(o.a, o.b, o.unit)));
    }
    // 1 / (c + d√n) = (c − d√n) / (c² − d²n).
    var bottom = o.a.mul(o.a).sub(o.b.mul(o.b).mul(F(o.unit)));
    return this.mul(new Surd(o.a, o.b.neg(), o.unit)).div(bottom);
  };
  Surd.prototype.pow = function (power) { return powerOf(this, power); };
  Surd.prototype.toNumber = function () { return approx(this); };
  // Whether it is above zero, below it or zero: 1, -1 or 0.
  Surd.prototype.sign = function () {
    var a = this.a, b = this.b, sa = signOf(a), sb = signOf(b);
    if (sa === 0 || sa === sb) { return sb; }
    if (sb === 0) { return sa; }
    if (this.unit === "pi") {
      // Eight places of π settle most of them. A large number of π beside one nearly as large takes more places.
      var low = signOf(a.add(b.mul(F(314159265, 100000000)))), high = signOf(a.add(b.mul(F(314159266, 100000000))));
      return low === high ? low : signOfWide(wideOf(this));
    }
    // One part is above zero and one below: the part with the larger square wins.
    return a.mul(a).gt(b.mul(b).mul(F(this.unit))) ? sa : sb;
  };
  Surd.prototype.cmp = function (o) { var gap = this.sub(o); return gap instanceof F ? signOf(gap) : gap.sign(); };
  Surd.prototype.eq = function (o) {
    if (!(o instanceof Surd)) { return false; }   // a root that did not come out is no fraction
    return o.unit === this.unit && this.a.eq(o.a) && this.b.eq(o.b);
  };
  Surd.prototype.lt = function (o) { return this.cmp(o) < 0; };
  Surd.prototype.gt = function (o) { return this.cmp(o) > 0; };
  Surd.prototype.le = function (o) { return this.cmp(o) <= 0; };
  Surd.prototype.ge = function (o) { return this.cmp(o) >= 0; };
  // As LaTeX, one way only: over one denominator, the plain part first. 2\sqrt{3}, \frac{-1 + \sqrt{5}}{2}, \frac{9\pi}{2}.
  Surd.prototype.tex = function () {
    var a = this.a, b = this.b, bottom = a.d * b.d / gcd(a.d, b.d), plain = a.n * (bottom / a.d), count = b.n * (bottom / b.d);
    var size = count < 0n ? -count : count, unit = this.unit === "pi" ? "\\pi" : "\\sqrt{" + this.unit + "}";
    var term = (size === 1n ? "" : String(size)) + unit;
    if (plain === 0n) { return (count < 0n ? "-" : "") + (bottom === 1n ? term : "\\frac{" + term + "}{" + bottom + "}"); }
    var top = plain + (count < 0n ? " - " : " + ") + term;
    return bottom === 1n ? top : "\\frac{" + top + "}{" + bottom + "}";
  };
  Surd.prototype.toString = Surd.prototype.tex;
  var PI = new Surd(F(0), F(1), "pi");
  // A fraction is its top n over its bottom d. A number with a root or π in it has neither, and work that reads one
  // from it stops with the reason, where it would have gone on with nothing.
  function notAFraction(Kind) {
    ["n", "d"].forEach(function (part) {
      Object.defineProperty(Kind.prototype, part, { get: function () { throw new Error("This takes a whole number or a fraction, and " + this + " is neither."); } });
    });
  }
  notAFraction(Surd);

  /* ---------- numbers with several roots, roots of any kind, and π anywhere ---------- */

  // What a number with one square root or π in it cannot hold: √41 + √26, π√3, π², the cube root of 20, 5/π and
  // √(4 + 2√2). Such a number is a sum of terms over a bottom. A term is a fraction times powers of things that
  // have nothing to do with one another: π, the primes, and a sum under a root that does not come out. A prime's
  // power is a fraction between 0 and 1, as in 2^(1/2) or 5^(3/4): its whole part goes into the fraction in front.
  // Roots of different primes are never sums of one another, so two numbers written this way are the same number
  // only when they have the same terms. That is how one is told from another, exactly and with no rounding.
  // The bottom is 1, or has π alone in it and two terms or more, as π + 1 has. Anything else a number is divided by
  // is multiplied away. A result that a fraction or a number with one root can hold becomes one of those again.
  //
  // A sum is { key: [fraction, factors] }, and a factor is { base, of, power }: base names the thing, "π", a prime
  // as "41", or "(...)" for a sum under a root, which of then holds.
  function Exact(above, below) { this.above = above; this.below = below; }
  function oneSum() { return { "": [F(1), []] }; }
  function isOne(sum) { var keys = Object.keys(sum); return keys.length === 1 && keys[0] === "" && sum[""][0].eq(1); }
  function factorsKey(factors) { return factors.map(function (x) { return x.base + "^" + x.power; }).join(" "); }
  function sumFrom(list) {
    var out = {};
    list.forEach(function (term) {
      var key = factorsKey(term[1]), total = out[key] ? out[key][0].add(term[0]) : term[0];
      if (total.n === 0n) { delete out[key]; } else { out[key] = [total, term[1]]; }
    });
    return out;
  }
  function sumTerms(sum) { return Object.keys(sum).sort().map(function (key) { return sum[key]; }); }
  function sumKey(sum) { return Object.keys(sum).sort().map(function (key) { return sum[key][0] + (key ? " " + key : ""); }).join(" + "); }
  function sumPlus(a, b) { return sumFrom(sumTerms(a).concat(sumTerms(b))); }
  function sumScaled(sum, by) { return sumFrom(sumTerms(sum).map(function (term) { return [term[0].mul(by), term[1]]; })); }
  function hasNested(sum) { return sumTerms(sum).some(function (term) { return term[1].some(function (x) { return !!x.of; }); }); }
  // Math takes plain numbers and makes NaN of anything else, without a word. That is one usual way to reach NaN.
  function nothingToRound(value) {
    return "There is nothing to round: the work came to " + value + "." +
      (value !== value ? " If Math was handed a fraction, a root or π, give it a decimal with toNumber(): Math.sin(angle.toNumber())." : "");
  }
  function floorOf(x) { var whole = x.n / x.d; return x.n < 0n && x.n % x.d !== 0n ? whole - 1n : whole; }
  function lcm(a, b) { return a * b / gcd(a, b); }
  // Two terms multiplied. Powers of the same thing add, and a whole power comes out: of a prime into the fraction in
  // front, 2^(3/2) being 2√2, and of a sum under a root as that sum, which is why the product is a sum.
  function termTimes(a, b) {
    var coef = a[0].mul(b[0]), powers = {}, held = {}, factors = [], sums = [];
    a[1].concat(b[1]).forEach(function (x) {
      powers[x.base] = (powers[x.base] || F(0)).add(x.power);
      held[x.base] = x.of;
      // The 60th root is the last one read and written, so nothing is made that could not be stated.
      if (powers[x.base].d > 60n) { throw new Error("A root past the 60th is more than is kept exact here."); }
    });
    Object.keys(powers).sort().forEach(function (base) {
      var power = powers[base], whole = base === "π" ? 0n : floorOf(power);
      if (whole !== 0n) {
        power = power.sub(F(whole));
        if (held[base]) { sums.push([held[base], whole]); } else { coef = coef.mul(F(BigInt(base)).pow(F(whole))); }
      }
      if (power.n !== 0n) { factors.push({ base: base, of: held[base], power: power }); }
    });
    var out = together([coef, factors]);
    sums.forEach(function (pair) { for (var i = 0n; i < pair[1]; i++) { out = sumTimes(out, pair[0]); } });
    return out;
  }
  // Two square roots of sums in one term are the root of the two sums multiplied, and where that root comes out
  // the two are gone: √(2 − √2) √(2 + √2) is √2. What each pair comes to is found once.
  var TOGETHER = {};
  function together(term) {
    var nested = term[1].filter(function (x) { return x.of && x.power.eq(F(1, 2)); });
    for (var i = 0; i < nested.length; i++) {
      for (var j = i + 1; j < nested.length; j++) {
        var key = nested[i].base + "\u00d7" + nested[j].base;
        if (!has(TOGETHER, key)) {
          var both = null;
          try { both = rootOfSum(sumTimes(nested[i].of, nested[j].of), 2); } catch (error) { both = null; }
          TOGETHER[key] = both && !hasNested(both) ? both : null;
        }
        if (TOGETHER[key]) {
          var rest = term[1].filter(function (x) { return x !== nested[i] && x !== nested[j]; });
          return sumTimes(together([term[0], rest]), TOGETHER[key]);
        }
      }
    }
    return sumFrom([term]);
  }
  function sumTimes(a, b) {
    var left = sumTerms(a), right = sumTerms(b), all = [];
    if (left.length * right.length > 4000) { throw new Error("This number has too many parts to keep exact here."); }
    left.forEach(function (x) { right.forEach(function (y) { all = all.concat(sumTerms(termTimes(x, y))); }); });
    return sumFrom(all);
  }
  // A whole number as its primes, each with how many times it goes in: 360 is 2 three times, 3 twice and 5 once.
  function primesOf(n) {
    var out = [];
    for (var p = 2n; p * p <= n && p <= 1000000n; p += p === 2n ? 1n : 2n) {
      var count = 0n;
      while (n % p === 0n) { n /= p; count += 1n; }
      if (count) { out.push([p, count]); }
    }
    if (n > 1000000000000n) { throw new Error("A number here is too large to simplify under a root."); }
    return n > 1n ? out.concat([[n, 1n]]) : out;
  }
  // A fraction, a number with one root or one of these, as one of these.
  function wideOf(x) {
    if (x instanceof Exact) { return x; }
    if (x instanceof Surd) {
      var unit = x.unit === "pi" ? [{ base: "π", of: undefined, power: F(1) }]
        : primesOf(x.unit).map(function (pair) { return { base: String(pair[0]), of: undefined, power: F(1, 2) }; });
      return new Exact(sumFrom([[x.a, []], [x.b, unit]]), oneSum());
    }
    return new Exact(sumFrom([[f(x), []]]), oneSum());
  }
  // The simplest kind that holds a sum: a fraction, a number with one square root or π in it, or one of these.
  function narrowed(above) {
    var terms = sumTerms(above), plain = above[""] ? above[""][0] : F(0);
    var rest = terms.filter(function (term) { return term[1].length; });
    if (!rest.length) { return plain; }
    if (rest.length === 1) {
      var factors = rest[0][1];
      if (factors.length === 1 && factors[0].base === "π" && factors[0].power.eq(1)) { return new Surd(plain, rest[0][0], "pi"); }
      if (factors.every(function (x) { return !x.of && x.base !== "π" && x.power.eq(F(1, 2)); })) {
        return new Surd(plain, rest[0][0], factors.reduce(function (all, x) { return all * BigInt(x.base); }, 1n));
      }
    }
    return new Exact(above, oneSum());
  }
  // What a top and a bottom of several terms both hold is taken out. The bottom is a polynomial in π, and so is each
  // group of terms above that hold the same roots, so what they share is found as it is for polynomials. The bottom
  // is left in whole numbers that share nothing, its highest power of π above zero.
  function cancelled(above, below) {
    var step = 1n, low = F(0);
    [above, below].forEach(function (sum) {
      sumTerms(sum).forEach(function (term) {
        term[1].forEach(function (x) {
          if (x.base !== "π") { return; }
          step = lcm(step, x.power.d);
          if (x.power.lt(low)) { low = x.power; }
        });
      });
    });
    // Each group as a polynomial in a letter s that stands for π to the power 1/step.
    function grouped(sum) {
      var groups = {};
      sumTerms(sum).forEach(function (term) {
        var rest = term[1].filter(function (x) { return x.base !== "π"; }), pi = term[1].filter(function (x) { return x.base === "π"; })[0];
        var key = factorsKey(rest), power = Number((pi ? pi.power : F(0)).sub(low).mul(F(step)).n);
        (groups[key] = groups[key] || { rest: rest, terms: [] }).terms.push([term[0], power ? { s: power } : {}]);
      });
      return Object.keys(groups).sort().map(function (key) { return { rest: groups[key].rest, poly: polyFrom(groups[key].terms) }; });
    }
    var tops = grouped(above), bottom = grouped(below)[0].poly, shared = bottom;
    tops.forEach(function (group) { if (shared.letters().length) { shared = commonFactor(shared, group.poly); } });
    if (!shared.letters().length) { shared = polyOf(1); }
    bottom = dividedBy(bottom, shared);
    var scale = wholeScale(bottom);
    if (termsInOrder(bottom)[0][0].n < 0n) { scale = scale.neg(); }
    function asTerms(poly, rest) {
      return termsOf(poly.mul(scale)).map(function (term) {
        var factors = rest.concat(term[1].s ? [{ base: "π", of: undefined, power: F(BigInt(term[1].s), step) }] : []);
        return [term[0], factors.sort(function (x, y) { return x.base < y.base ? -1 : 1; })];
      });
    }
    var top = [];
    tops.forEach(function (group) { top = top.concat(asTerms(dividedBy(group.poly, shared), group.rest)); });
    return [sumFrom(top), sumFrom(asTerms(bottom, []))];
  }
  // Whether a sum that holds the root of a sum is zero, which its terms alone do not show: √((3 + π)²) less 3 + π
  // has two terms and is nothing. It is proved either way, true or false, in two cases, and is null, not known, in
  // any other.
  // Square roots of sums, however many: with T for the one written longest, which stands inside no other, the sum
  // is P + Q·T. It is zero only when P is −Q·T: when P and Q have opposite signs and P² is Q² times what is under
  // T. That is a sum with one such root fewer, so the same is asked of it.
  // One root of another kind, to one power: the sum is A + B·T. It is zero only when T is −A/B, and T is −A/B only
  // when −A/B is above zero and has the power that T has: for the cube root of u, when −A/B cubed is u.
  // Each test is between numbers that are told apart exactly, so nothing here is decided from digits.
  function provedZero(above) {
    var terms = sumTerms(above), roots = {}, square = true;
    if (!terms.length) { return true; }
    terms.forEach(function (term) {
      term[1].forEach(function (x) { if (x.of) { roots[x.base] = x; square = square && x.power.eq(F(1, 2)); } });
    });
    var names = Object.keys(roots).sort(function (x, y) { return y.length - x.length; });
    if (!names.length) { return false; }
    try {
      return square ? zeroBySquaring(terms, roots[names[0]]) : zeroByPower(terms, names.length === 1 && roots[names[0]]);
    } catch (error) {
      return null;
    }
  }
  function zeroBySquaring(terms, root) {
    var without = [], beside = [];
    terms.forEach(function (term) {
      var rest = term[1].filter(function (x) { return x.base !== root.base; });
      (rest.length < term[1].length ? beside : without).push([term[0], rest]);
    });
    var p = sumFrom(without), q = sumFrom(beside), noP = provedZero(p), noQ = provedZero(q);
    if (noP === null || noQ === null) { return null; }
    if (noQ) { return noP; }
    if (noP || signOfSum(p) === signOfSum(q)) { return false; }
    return provedZero(sumPlus(sumTimes(p, p), sumScaled(sumTimes(sumTimes(q, q), root.of), F(-1))));
  }
  function zeroByPower(terms, root) {
    var plain = [], beside = [], one = !!root && !hasNested(root.of);
    terms.forEach(function (term) {
      var nested = term[1].filter(function (x) { return x.of; });
      if (!nested.length) { plain.push(term); return; }
      one = one && nested[0].power.eq(root.power);
      beside.push([term[0], term[1].filter(function (x) { return !x.of; })]);
    });
    if (!one) { return null; }
    if (!plain.length) { return false; }
    var stands = wideOf(made(sumScaled(sumFrom(plain), F(-1)), oneSum())).div(made(sumFrom(beside), oneSum()));
    if ((stands instanceof F ? signOf(stands) : wideOf(stands).sign()) <= 0) { return false; }
    var gap = wideOf(powerOf(stands, F(root.power.d))).sub(powerOf(made(root.of, oneSum()), F(root.power.n)));
    return gap instanceof F && gap.n === 0n;
  }
  // A top over a bottom that has π alone in it, as the simplest kind that holds it.
  function made(above, below) {
    if (!sumTerms(below).length) { throw new Error("divides by zero"); }
    var none = !sumTerms(above).length ? true : hasNested(above) ? provedZero(above) : false;
    if (none === true) { return F(0); }
    if (sumTerms(below).length > 1) {
      var pair = cancelled(above, below);
      above = pair[0];
      below = pair[1];
      // A top too long to be proved zero can be short enough once what it shares with the bottom is out of it.
      if (none === null && hasNested(above) && provedZero(above) === true) { return F(0); }
    }
    var under = sumTerms(below);
    if (under.length > 1) { return new Exact(above, below); }
    // One term under it goes up: 5 over 2π is five halves of π to the power −1.
    var turned = [F(1).div(under[0][0]), under[0][1].map(function (x) { return { base: x.base, of: x.of, power: x.power.neg() }; })];
    return narrowed(sumTimes(above, sumFrom([turned])));
  }

  // --- how large one is: bounds as near as asked, for telling which side of zero it is on ---

  var TOO_CLOSE = "too close to zero to tell";
  function floorDiv(a, b) { var q = a / b; return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q; }
  function ceilDiv(a, b) { return -floorDiv(-a, b); }
  // π times 10 to so many digits, as the two whole numbers it lies between, from 16 arctan(1/5) − 4 arctan(1/239).
  var PI_BOUNDS = {};
  function piBounds(digits) {
    function arctan(x, unit) {
      var total = 0n, term = unit / x, k = 1n, sign = 1n;
      while (term !== 0n) { total += sign * (term / k); term /= x * x; k += 2n; sign = -sign; }
      return total;
    }
    if (!PI_BOUNDS[digits]) {
      // Ten more digits are worked than are kept: the terms cut short add up to far less than that.
      var unit = 10n ** BigInt(digits + 10), pi = (16n * arctan(5n, unit) - 4n * arctan(239n, unit)) / 10n ** 10n;
      PI_BOUNDS[digits] = [pi - 1n, pi + 1n];
    }
    return PI_BOUNDS[digits];
  }
  // Two whole numbers, in units of 10 to the power −digits, that one of these lies between.
  function boundsOf(value, digits) {
    var unit = 10n ** BigInt(digits);
    function ofFraction(x) { return [floorDiv(x.n * unit, x.d), ceilDiv(x.n * unit, x.d)]; }
    function times(a, b) {
      var all = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]];
      var least = all.reduce(function (x, y) { return y < x ? y : x; }), most = all.reduce(function (x, y) { return y > x ? y : x; });
      return [floorDiv(least, unit), ceilDiv(most, unit)];
    }
    function turned(a) {
      if (a[0] <= 0n && a[1] >= 0n) { throw new Error(TOO_CLOSE); }
      return [floorDiv(unit * unit, a[1]), ceilDiv(unit * unit, a[0])];
    }
    function rooted(a, n) {
      if (a[0] < 0n) { throw new Error(TOO_CLOSE); }
      var up = unit ** (n - 1n), high = floorRoot(a[1] * up, n);
      return [floorRoot(a[0] * up, n), high ** n === a[1] * up ? high : high + 1n];
    }
    function powered(a, power) {
      var out = [unit, unit], up = power.n < 0n ? -power.n : power.n;
      if (power.d !== 1n) { a = rooted(a, power.d); }
      for (var i = 0n; i < up; i++) { out = times(out, a); }
      return power.n < 0n ? turned(out) : out;
    }
    // Each thing to each power is worked out once, however many terms hold it.
    var found = {};
    function ofFactor(x) {
      var key = x.base + "^" + x.power;
      if (!found[key]) { found[key] = powered(x.base === "π" ? piBounds(digits) : x.of ? ofSum(x.of) : ofFraction(F(BigInt(x.base))), x.power); }
      return found[key];
    }
    function ofSum(sum) {
      var low = 0n, high = 0n;
      sumTerms(sum).forEach(function (term) {
        var part = ofFraction(term[0]);
        term[1].forEach(function (x) { part = times(part, ofFactor(x)); });
        low += part[0];
        high += part[1];
      });
      return [low, high];
    }
    return isOne(value.below) ? ofSum(value.above) : times(ofSum(value.above), turned(ofSum(value.below)));
  }
  // Whether one of these is above zero or below it: 1 or −1. None of them is zero, for one that is has become the
  // fraction 0. The bounds are drawn closer until they leave zero out.
  function signOfWide(value) {
    for (var digits = 40; digits <= 640; digits *= 4) {
      try {
        var bounds = boundsOf(value, digits);
        if (bounds[0] > 0n) { return 1; }
        if (bounds[1] < 0n) { return -1; }
      } catch (error) {
        if (error.message !== TOO_CLOSE) { throw error; }
      }
    }
    throw new Error("Too close to tell which side of zero " + value + " is on. A root of a sum in it may come out: work the number out without that root.");
  }
  // All the things in a term are above zero, so one term has the sign of the fraction in front of it.
  function signOfSum(sum) {
    var terms = sumTerms(sum);
    return !terms.length ? 0 : terms.length === 1 ? signOf(terms[0][0]) : signOfWide(new Exact(sum, oneSum()));
  }

  // --- dividing ---

  // One over a sum, as a top and a bottom with π alone below. Each root is taken out of the bottom in turn. With t
  // for the root and t^n for what is under it, the sum is a polynomial in t, and Euclid's steps on it and on t^n
  // less what is under the root give what to multiply by so that no t is left: for a + b√2 that is a − b√2.
  function withoutRoot(sum, base, budget) {
    var step = 1n, under = base.of || sumFrom([[F(BigInt(base.base)), []]]);
    sumTerms(sum).forEach(function (term) { term[1].forEach(function (x) { if (x.base === base.base) { step = lcm(step, x.power.d); } }); });
    function degree(p) { for (var i = p.length - 1; i >= 0; i--) { if (sumTerms(p[i]).length) { return i; } } return -1; }
    function times(p, by, shift) {
      var out = [], size = Object.keys(by).length;
      for (var i = 0; i < shift; i++) { out.push({}); }
      return out.concat(p.map(function (part) {
        // A bottom with several roots of several kinds takes more steps than there is time for.
        budget.left -= size * Object.keys(part).length;
        if (budget.left < 0) { throw new Error("Cannot divide by a number with this many roots in it and stay exact."); }
        return sumTimes(part, by);
      }));
    }
    function less(p, q) {
      var out = [];
      for (var i = 0; i < Math.max(p.length, q.length); i++) { out.push(sumPlus(p[i] || {}, sumScaled(q[i] || {}, F(-1)))); }
      return out;
    }
    var high = [sumScaled(under, F(-1))], low = [], highBy = [], lowBy = [oneSum()];
    for (var i = 1n; i < step; i++) { high.push({}); }
    high.push(oneSum());
    sumTerms(sum).forEach(function (term) {
      var at = 0, rest = [];
      term[1].forEach(function (x) { if (x.base === base.base) { at = Number(x.power.mul(F(step)).n); } else { rest.push(x); } });
      while (low.length <= at) { low.push({}); }
      low[at] = sumPlus(low[at], sumFrom([[term[0], rest]]));
    });
    while (degree(low) > 0) {
      var size = degree(low), left = high, leftBy = highBy;
      while (degree(left) >= size) {
        var top = left[degree(left)], shift = degree(left) - size;
        left = less(times(left, low[size], 0), times(low, top, shift));
        leftBy = less(times(leftBy, low[size], 0), times(lowBy, top, shift));
      }
      // The fraction every part of what is left shares is taken out of it and of what it was multiplied by, or the
      // numbers would double in length at each step.
      var front = 0n, back = 1n, held = 0, longest = 0;
      left.concat(leftBy).forEach(function (part) {
        sumTerms(part).forEach(function (term) { held += 1; longest = Math.max(longest, term[0].n.toString(16).length, term[0].d.toString(16).length); });
      });
      if (held > 3000 || longest > 500) { throw new Error("Cannot divide by a number with this many roots in it and stay exact."); }
      left.concat(leftBy).forEach(function (part) {
        sumTerms(part).forEach(function (term) { front = gcd(front, term[0].n); back = lcm(back, term[0].d); });
      });
      var scale = F(back, front || 1n);
      high = low; highBy = lowBy;
      low = left.map(function (part) { return sumScaled(part, scale); });
      lowBy = leftBy.map(function (part) { return sumScaled(part, scale); });
    }
    if (degree(low) < 0) { throw new Error("Cannot divide by " + new Exact(sum, oneSum()) + " and stay exact."); }
    var by = {};
    lowBy.forEach(function (part, power) {
      by = sumPlus(by, sumTimes(part, sumFrom([[F(1), power ? [{ base: base.base, of: base.of, power: F(BigInt(power), step) }] : []]])));
    });
    return [by, low[0]];
  }
  function oneOver(sum) {
    var above = oneSum(), budget = { left: 40000 };
    for (var turns = 0; turns < 60; turns++) {
      var base = null;
      // A root of a sum goes before a root of a number, and a longer one before a shorter, which may be inside it.
      sumTerms(sum).forEach(function (term) {
        term[1].forEach(function (x) {
          if (x.base !== "π" && (!base || (!!x.of && !base.of) || (!!x.of === !!base.of && x.base.length > base.base.length))) { base = x; }
        });
      });
      if (!base) { return [above, sum]; }
      // Two roots of sums can be one number written two ways, which their terms do not show. So such a sum is shown
      // to be off zero before anything is divided by it.
      if (hasNested(sum)) { signOfSum(sum); }
      var pair = withoutRoot(sum, base, budget);
      above = sumTimes(above, pair[0]);
      sum = pair[1];
    }
    throw new Error("Cannot divide by this and stay exact.");
  }

  // --- roots ---

  // The n-th root of a fraction above zero: each prime's count over n. The cube root of 54 is 3 times that of 2.
  function rootOfFraction(x, n) {
    var factors = [];
    primesOf(x.n).forEach(function (pair) { factors.push({ base: String(pair[0]), of: undefined, power: F(pair[1], n) }); });
    primesOf(x.d).forEach(function (pair) { factors.push({ base: String(pair[0]), of: undefined, power: F(-pair[1], n) }); });
    return termTimes([F(1), factors], [F(1), []]);
  }
  // The square root of a sum of square roots, where it comes out as a sum of square roots: √(3 + 2√2) is 1 + √2.
  // Written A + B√p with no √p in A or B, it does when A² − pB² has a root s made of the roots already there, and
  // is then √((A + s)/2) ± √((A − s)/2). What is found is squared again, so nothing is taken on trust.
  function denested(sum) {
    var terms = sumTerms(sum), primes = {};
    var plain = terms.every(function (term) {
      return term[1].every(function (x) { primes[x.base] = true; return !x.of && x.base !== "π" && x.power.eq(F(1, 2)); });
    });
    if (!plain) { return null; }
    var names = Object.keys(primes);
    for (var i = 0; i < names.length; i++) {
      var p = names[i], a = [], b = [];
      terms.forEach(function (term) {
        var rest = term[1].filter(function (x) { return x.base !== p; });
        (rest.length < term[1].length ? b : a).push([term[0], rest]);
      });
      a = sumFrom(a);
      b = sumFrom(b);
      var gap = sumPlus(sumTimes(a, a), sumScaled(sumTimes(b, b), F(-BigInt(p))));
      if (!sumTerms(a).length || signOfSum(gap) <= 0) { continue; }
      var s = rootOfSum(gap, 2);
      var known = sumTerms(s).every(function (term) {
        return term[1].every(function (x) { return !x.of && x.base !== p && primes[x.base] && x.power.eq(F(1, 2)); });
      });
      if (!known) { continue; }
      var more = rootOfSum(sumScaled(sumPlus(a, s), F(1, 2)), 2), fewer = sumScaled(sumPlus(a, sumScaled(s, F(-1))), F(1, 2));
      var found = sumPlus(more, sumScaled(sumTerms(fewer).length ? rootOfSum(fewer, 2) : {}, F(signOfSum(b))));
      if (!hasNested(found) && sumKey(sumTimes(found, found)) === sumKey(sum) && signOfSum(found) > 0) { return found; }
    }
    return null;
  }
  // The n-th root of a sum, as a sum. One term: the root of its fraction, and each power over n. Several: what
  // every term holds comes out first, then the root comes out as a sum of roots if it does, and is otherwise kept
  // as one thing, the root of what is left, which no other number is written with.
  function rootOfSum(sum, n) {
    var terms = sumTerms(sum), index = BigInt(n);
    function rootOfFactors(factors) {
      return termTimes([F(1), factors.map(function (x) { return { base: x.base, of: x.of, power: x.power.div(F(index)) }; })], [F(1), []]);
    }
    if (terms.length === 1) {
      var size = terms[0][0].n < 0n ? terms[0][0].neg() : terms[0][0];
      return sumScaled(sumTimes(rootOfFraction(size, index), rootOfFactors(terms[0][1])), F(signOf(terms[0][0])));
    }
    var front = F(terms.reduce(function (g, term) { return gcd(g, term[0].n); }, 0n), terms.reduce(function (m, term) { return lcm(m, term[0].d); }, 1n));
    var bases = {}, held = {};
    terms.forEach(function (term) { term[1].forEach(function (x) { bases[x.base] = true; held[x.base] = x.of; }); });
    var shared = Object.keys(bases).sort().map(function (base) {
      var least = terms.reduce(function (low, term) {
        var mine = term[1].filter(function (x) { return x.base === base; })[0], power = mine ? mine.power : F(0);
        return low === null || power.lt(low) ? power : low;
      }, null);
      return { base: base, of: held[base], power: least };
    }).filter(function (x) { return x.power.n !== 0n; });
    var rest = sumTimes(sum, sumFrom([[F(1).div(front), shared.map(function (x) { return { base: x.base, of: x.of, power: x.power.neg() }; })]]));
    var sign = signOfSum(rest), inner = null;
    if (sign < 0) { rest = sumScaled(rest, F(-1)); }
    if (n % 2 === 0) {
      var plain = denested(rest);
      if (plain) { inner = n === 2 ? plain : rootOfSum(plain, n / 2); }
    }
    if (!inner) { inner = sumFrom([[F(1), [{ base: "(" + sumKey(rest) + ")", of: rest, power: F(1n, index) }]]]); }
    return sumScaled(sumTimes(sumTimes(rootOfFraction(front, index), rootOfFactors(shared)), inner), F(sign));
  }
  function nthName(n) { return n === 2 ? "square" : n === 3 ? "cube" : n + "th"; }
  // root(20, 3) is the cube root of 20, and root(x) of a number that has a root in it already is a root inside a root.
  function rootOfWide(x, n) {
    var sign = x.sign();
    if (sign < 0) {
      if (n % 2 === 0) { throw new Error("The " + nthName(n) + " root of " + x + " is not a real number."); }
      return rootOfWide(x.neg(), n).neg();
    }
    // The root of a top over a bottom is the root of the top times the bottom n − 1 times, over the bottom: over
    // its size, for an even root, since a bottom such as π² − 23 is below zero.
    var wide = wideOf(x), under = wide.above;
    for (var i = 1; i < n && !isOne(wide.below); i++) { under = sumTimes(under, wide.below); }
    var out = made(rootOfSum(under, n), oneSum());
    if (isOne(wide.below)) { return out; }
    var bottom = made(wide.below, oneSum());
    return wideOf(out).div(n % 2 === 0 && signOfSum(wide.below) < 0 ? bottom.neg() : bottom);
  }
  // A number to a power: a whole one by multiplying, and a fraction a/b as the b-th root of the a-th power.
  function powerOf(x, power) {
    var e = f(power), up = e.n < 0n ? -e.n : e.n;
    if (e.d > 60n || up > 60n) { throw new Error("pow takes a power from -60 to 60, or a fraction of two such numbers."); }
    if (e.d !== 1n) { return rootOf(powerOf(x, F(e.n)), Number(e.d)); }
    var out = F(1);
    for (var i = 0n; i < up; i++) { out = out.mul(x); }
    return e.n < 0n ? F(1).div(out) : out;
  }

  Exact.prototype.add = function (o) {
    if (lettered_(o)) { return polyOf(this).add(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).add(o); }
    o = wideOf(o);
    return made(sumPlus(sumTimes(this.above, o.below), sumTimes(o.above, this.below)), sumTimes(this.below, o.below));
  };
  Exact.prototype.neg = function () { return new Exact(sumScaled(this.above, F(-1)), this.below); };
  Exact.prototype.sub = function (o) { return lettered_(o) ? polyOf(this).sub(o) : o instanceof Complex ? new Complex(this, F(0)).sub(o) : this.add(wideOf(o).neg()); };
  Exact.prototype.mul = function (o) {
    if (lettered_(o)) { return polyOf(this).mul(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).mul(o); }
    o = wideOf(o);
    return made(sumTimes(this.above, o.above), sumTimes(this.below, o.below));
  };
  Exact.prototype.div = function (o) {
    if (lettered_(o)) { return polyOf(this).div(o); }
    if (o instanceof Complex) { return new Complex(this, F(0)).div(o); }
    o = wideOf(o);
    if (!sumTerms(o.above).length) { throw new Error("divides by zero"); }
    var turned = oneOver(o.above);
    return made(sumTimes(sumTimes(this.above, o.below), turned[0]), sumTimes(this.below, turned[1]));
  };
  Exact.prototype.pow = function (power) { return powerOf(this, power); };
  Exact.prototype.sign = function () { return signOfWide(this); };
  Exact.prototype.cmp = function (o) { var gap = this.sub(o); return gap instanceof F ? signOf(gap) : gap.sign(); };
  // Another number is this one only when nothing is left between them. Where a root of a sum is in what is left,
  // the terms alone do not show that it is not zero, so it is shown to be off zero as well.
  Exact.prototype.eq = function (o) {
    if (typeof o !== "number" && !isNumber(o)) { return false; }
    var gap = this.sub(o);
    if (gap instanceof F) { return gap.n === 0n; }
    if (gap instanceof Exact && hasNested(gap.above)) {
      var none = provedZero(gap.above);
      if (none === true) { return true; }
      if (none === null) { gap.sign(); }
    }
    return false;
  };
  Exact.prototype.lt = function (o) { return this.cmp(o) < 0; };
  Exact.prototype.gt = function (o) { return this.cmp(o) > 0; };
  Exact.prototype.le = function (o) { return this.cmp(o) <= 0; };
  Exact.prototype.ge = function (o) { return this.cmp(o) >= 0; };
  Exact.prototype.toNumber = function () { return approx(this); };

  // The things a term holds, as LaTeX: π and its power, then each kind of root with all under it that takes that
  // root, \pi^2\sqrt{6}\sqrt[3]{5}, and a root of a sum last.
  function factorsTex(factors) {
    var out = "", groups = {}, nested = [];
    function powered(text, power) { return power === 1n ? text : text + (power < 10n ? "^" + power : "^{" + power + "}"); }
    function rootTex(n, inside) { return "\\sqrt" + (n === 2n ? "" : "[" + n + "]") + "{" + inside + "}"; }
    factors.forEach(function (x) {
      var whole = x.base === "π" ? floorOf(x.power) : 0n, part = x.power.sub(F(whole));
      if (whole !== 0n) { out += powered("\\pi", whole); }
      if (part.n === 0n) { return; }
      if (x.of) { nested.push([x.of, part]); return; }
      var group = groups[part.d] || (groups[part.d] = { number: 1n, pi: "" });
      if (x.base === "π") { group.pi = powered("\\pi", part.n); } else { group.number *= BigInt(x.base) ** part.n; }
    });
    Object.keys(groups).map(BigInt).sort(function (a, b) { return a < b ? -1 : 1; }).forEach(function (n) {
      var group = groups[n];
      // √2 beside the root of a sum is one root: √2 √(2 + √2) is √(4 + 2√2).
      if (!group.pi && nested.length === 1 && nested[0][1].eq(F(1n, n))) {
        out += rootTex(n, sumTex(sumScaled(nested.pop()[0], F(group.number))));
        return;
      }
      out += rootTex(n, (group.number === 1n ? "" : String(group.number)) + group.pi);
    });
    nested.forEach(function (pair) {
      var one = rootTex(pair[1].d, sumTex(pair[0]));
      out += pair[1].n === 1n ? one : "(" + one + ")^" + pair[1].n;
    });
    return out;
  }
  // Where a term goes when a sum is written: the plain number, then roots by which root and by the number under
  // it, then terms with π by its power, and roots of sums last.
  function placeOf(term) {
    var index = 1n, under = 1n, pi = F(0), nested = 0;
    term[1].forEach(function (x) { if (x.of) { nested += 1; } else if (x.base === "π") { pi = x.power; } else { index = lcm(index, x.power.d); } });
    term[1].forEach(function (x) { if (!x.of && x.base !== "π") { under *= BigInt(x.base) ** (x.power.n * index / x.power.d); } });
    return [nested, pi, index, under];
  }
  function inPlace(terms) {
    return terms.map(function (term) { return [placeOf(term), term]; }).sort(function (a, b) {
      for (var i = 0; i < 4; i++) {
        var x = a[0][i], y = b[0][i], less = i === 1 ? x.lt(y) : x < y, more = i === 1 ? y.lt(x) : y < x;
        if (less || more) { return less ? -1 : 1; }
      }
      return 0;
    }).map(function (pair) { return pair[1]; });
  }
  // A sum as LaTeX: the plain number first, unless a term above zero can go before one below it.
  function sumTex(sum) {
    var terms = inPlace(sumTerms(sum));
    if (!terms.length) { return "0"; }
    if (terms[0][0].n < 0n) {
      var first = terms.filter(function (term) { return term[0].n > 0n; })[0];
      if (first) { terms = [first].concat(terms.filter(function (term) { return term !== first; })); }
    }
    return terms.map(function (term, i) {
      var size = term[0].n < 0n ? term[0].neg() : term[0], things = factorsTex(term[1]);
      var number = size.d === 1n ? String(size.n) : "\\frac{" + size.n + "}{" + size.d + "}";
      return (i ? (term[0].n < 0n ? " - " : " + ") : term[0].n < 0n ? "-" : "") + (things && size.eq(1) ? "" : number) + things;
    }).join("");
  }
  // As LaTeX, one way: everything over one bottom, which has the whole number, the power of π and the sum that the
  // number is divided by. 5 + \sqrt{26} + \sqrt{41}, \frac{\pi^2}{2}, \frac{5}{\pi}, \frac{\sqrt{2} + \sqrt{6}}{4}.
  Exact.prototype.tex = function () {
    var under = 1n, low = F(0), bottom = "";
    sumTerms(this.above).forEach(function (term) {
      under = lcm(under, term[0].d);
      term[1].forEach(function (x) { if (x.base === "π" && x.power.lt(low)) { low = x.power; } });
    });
    var up = low.n ? [{ base: "π", of: undefined, power: low.neg() }] : [];
    if (under !== 1n) { bottom += under; }
    bottom += factorsTex(up);
    if (!isOne(this.below)) { bottom += bottom ? "(" + sumTex(this.below) + ")" : sumTex(this.below); }
    var top = sumTex(sumTimes(this.above, sumFrom([[F(under), up]])));
    return bottom ? "\\frac{" + top + "}{" + bottom + "}" : top;
  };
  Exact.prototype.toString = Exact.prototype.tex;
  notAFraction(Exact);

  /* ---------- complex numbers ---------- */

  // a + bi, exact: a and b are numbers of any of the kinds above, and b is not zero. I is i, and Complex(3, 2) is
  // 3 + 2i. They add, subtract, multiply and divide, and a result with no imaginary part left is the real number
  // again: I.mul(I) is the fraction −1.
  function Complex(real, imag) { this.real = real; this.imag = imag; }
  function isZero(x) { return x instanceof F && x.n === 0n; }
  function realOf(x) { return isNumber(x) ? x : f(x); }
  function signOfReal(x) { return x instanceof F ? signOf(x) : x.sign(); }
  function complexFrom(real, imag) { return isZero(imag) ? real : new Complex(real, imag); }
  function complexParts(x) {
    if (x instanceof Poly || x instanceof Rational) { throw new Error("A complex number and an expression with a letter in it are not worked together here."); }
    return x instanceof Complex ? x : { real: realOf(x), imag: F(0) };
  }
  var I = new Complex(F(0), F(1));
  Complex.prototype.add = function (o) { o = complexParts(o); return complexFrom(this.real.add(o.real), this.imag.add(o.imag)); };
  Complex.prototype.sub = function (o) { o = complexParts(o); return complexFrom(this.real.sub(o.real), this.imag.sub(o.imag)); };
  Complex.prototype.neg = function () { return new Complex(this.real.neg(), this.imag.neg()); };
  Complex.prototype.mul = function (o) {
    o = complexParts(o);
    return complexFrom(this.real.mul(o.real).sub(this.imag.mul(o.imag)), this.real.mul(o.imag).add(this.imag.mul(o.real)));
  };
  // (a + bi) / (c + di) is (a + bi)(c − di) over c² + d².
  Complex.prototype.div = function (o) {
    o = complexParts(o);
    var size = o.real.mul(o.real).add(o.imag.mul(o.imag));
    if (isZero(size)) { throw new Error("divides by zero"); }
    return complexFrom(this.real.mul(o.real).add(this.imag.mul(o.imag)).div(size), this.imag.mul(o.real).sub(this.real.mul(o.imag)).div(size));
  };
  // By squaring, so that i to the power 2026 is four steps of work and not two thousand.
  Complex.prototype.pow = function (power) {
    var e = f(power), up = e.n < 0n ? -e.n : e.n, out = F(1), square = this;
    if (e.d !== 1n || up > 10000n) { throw new Error("A complex number takes a whole power from -10,000 to 10,000."); }
    for (; up > 0n; up /= 2n) {
      if (up % 2n === 1n) { out = out.mul(square); }
      if (up > 1n) { square = square.mul(square); }
    }
    return e.n < 0n ? F(1).div(out) : out;
  };
  // a − bi, and how far the number is from zero: the root of a² + b².
  Complex.prototype.conj = function () { return new Complex(this.real, this.imag.neg()); };
  Complex.prototype.abs = function () { return rootOf(this.real.mul(this.real).add(this.imag.mul(this.imag))); };
  Complex.prototype.re = function () { return this.real; };
  Complex.prototype.im = function () { return this.imag; };
  Complex.prototype.eq = function (o) {
    if (!(o instanceof Complex) && typeof o !== "number" && !isNumber(o)) { return false; }
    return isZero(this.sub(o));
  };
  ["cmp", "lt", "gt", "le", "ge", "sign"].forEach(function (name) {
    Complex.prototype[name] = function () { throw new Error("Complex numbers are not in an order, so one is not less or more than another. Compare their sizes: z.abs()."); };
  });
  Complex.prototype.toNumber = function () { throw new Error("A complex number is not a decimal. Take a part of it first: z.re(), z.im() or z.abs()."); };
  // A real number answers the same questions, so a result that came out real can still be asked them.
  [F, Surd, Exact].forEach(function (Kind) {
    Kind.prototype.re = function () { return this; };
    Kind.prototype.im = function () { return F(0); };
    Kind.prototype.conj = function () { return this; };
    if (Kind !== F) { Kind.prototype.abs = function () { return this.sign() < 0 ? this.neg() : this; }; }
  });
  // As LaTeX, one way: the real part and then the imaginary part. 1 - 2i, \frac{1}{2} + \frac{5}{2}i, 2i\sqrt{3}.
  Complex.prototype.tex = function () {
    var below = signOfReal(this.imag) < 0, size = below ? this.imag.neg() : this.imag, written = tex(size), part;
    if (size instanceof F && size.eq(1)) {
      part = "i";
    } else if (oneFraction(written)) {
      part = written + "i";
    } else if (onTop(written, / [+-] /) >= 0) {
      part = "(" + written + ")i";
    } else {
      // i stands before the roots, so that it is not read as under one, and apart from a name such as \pi.
      var at = onTop(written, /\\sqrt/), front = at < 0 ? written : written.slice(0, at);
      part = front + (/[a-z]$/.test(front) ? " i" : "i") + (at < 0 ? "" : written.slice(at));
    }
    return isZero(this.real) ? (below ? "-" : "") + part : tex(this.real) + (below ? " - " : " + ") + part;
  };
  Complex.prototype.toString = Complex.prototype.tex;
  // Where a mark first stands in LaTeX outside every bracket, or -1.
  function onTop(text, mark) {
    for (var i = 0, deep = 0; i < text.length; i++) {
      if (text[i] === "{" || text[i] === "(") { deep += 1; } else if (text[i] === "}" || text[i] === ")") { deep -= 1; }
      else if (deep === 0 && text.slice(i).search(mark) === 0) { return i; }
    }
    return -1;
  }
  // Whether LaTeX is one fraction and nothing more: \frac{...}{...}, each bracket closing where it should.
  function oneFraction(text) {
    if (text.indexOf("\\frac{") !== 0) { return false; }
    var deep = 0, groups = 0;
    for (var i = 5; i < text.length; i++) {
      if (text[i] === "{") { deep += 1; } else if (text[i] === "}") { deep -= 1; if (deep === 0) { groups += 1; if (groups === 2) { return i === text.length - 1; } if (text[i + 1] !== "{") { return false; } } }
    }
    return false;
  }
  // Complex(3, 2) is 3 + 2i. Each part is a number of any kind: Complex(F(1, 2), root(3).div(2)).
  function complexOf(real, imag) {
    return complexFrom(exactOf(real, "Complex"), exactOf(imag === undefined ? 0 : imag, "Complex"));
  }

  // Complex.root(-12) is 2i√3 and Complex.root(Complex(3, 4)) is 2 + i: the square root of any number, the one of
  // its two with a real part above zero, or with none and an imaginary part above zero. For a + bi with size r it is
  // √((r + a)/2) + i√((r − a)/2), with the sign of b on the second part.
  complexOf.root = function (value) {
    var z = value instanceof Complex ? value : exactOf(value, "Complex.root");
    if (!(z instanceof Complex)) { return signOfReal(z) < 0 ? complexFrom(F(0), rootOf(z.neg())) : rootOf(z); }
    var size = z.abs(), second = rootOf(size.sub(z.real).div(2));
    return complexFrom(rootOf(size.add(z.real).div(2)), signOfReal(z.imag) < 0 ? second.neg() : second);
  };
  // Complex.polar(2, PI.div(3)) is 1 + i√3: the number that far from zero, at that angle. z.arg() is the angle back,
  // from −π up to π, and z.abs() is how far.
  complexOf.polar = function (size, angle) {
    var r = exactOf(size, "Complex.polar");
    return complexFrom(r.mul(cos(angle)), r.mul(sin(angle)));
  };
  Complex.prototype.arg = function () {
    var angle = acos(this.real.div(this.abs()));
    return signOfReal(this.imag) < 0 ? angle.neg() : angle;
  };
  [F, Surd, Exact].forEach(function (Kind) {
    Kind.prototype.arg = function () {
      var side = signOfReal(this);
      if (side === 0) { throw new Error("Zero has no angle."); }
      return side < 0 ? PI : F(0);
    };
  });

  /* ---------- polynomials ---------- */

  // A polynomial with exact coefficients, in one letter or several. P("x") is the letter x, P(5) is the number 5, and
  // P(1, -5, 6) is x² − 5x + 6: its coefficients from the highest power down. It adds, subtracts and multiplies, and
  // writes itself one way only, like terms combined and the highest power first. So "simplify" and "expand" have
  // one answer, and an answer left as 2x + 6 + 4x does not match.
  // The number beside a letter is any exact number, so a root or π can stand there: P("r").pow(2).mul(PI).mul(4) is
  // 4πr², and root(3).div(4).mul(P("s").pow(2)) is (√3/4)s². Such a polynomial adds, multiplies, divides and takes
  // values as any does. What is worked out in whole numbers only, as factoring completely is, says so and stops.
  function Poly(terms) { this.terms = terms; }   // terms: { "x^2*y^1": [coefficient, { x: 2, y: 1 }] }, none of them zero
  function monomial(powers) {
    return Object.keys(powers).sort().map(function (letter) { return letter + "^" + powers[letter]; }).join("*");
  }
  function polyFrom(list) {
    var terms = {};
    list.forEach(function (term) {
      var powers = {};
      Object.keys(term[1]).forEach(function (letter) { if (term[1][letter]) { powers[letter] = term[1][letter]; } });
      var key = monomial(powers), total = terms[key] ? terms[key][0].add(term[0]) : term[0];
      if (nothing(total)) { delete terms[key]; } else { terms[key] = [total, powers]; }
    });
    return new Poly(terms);
  }
  function polyOf(x) {
    if (x instanceof Rational) { throw new Error("This takes a polynomial, and " + x + " is one polynomial over another. Its top() and bottom() are polynomials."); }
    return x instanceof Poly ? x : polyFrom([[isNumber(x) ? x : f(x), {}]]);
  }
  // Whether every number beside the letters is a whole number or a fraction, with no root or π among them.
  function plainNumbers(p) { return termsOf(p).every(function (term) { return term[0] instanceof F; }); }
  function plainOnly(p, doing, named) {
    if (!plainNumbers(p)) { throw new Error("Cannot " + doing + " " + (named || p) + " here: that is worked out in whole numbers and fractions, and this has a root or π beside a letter."); }
  }
  // The same for one polynomial over another in one letter. Each of the two is looked at, since a root can multiply
  // away between them, and the refusal names the fraction as it is written.
  function plainPair(top, bottom, doing) {
    var letters = top.mul(bottom).letters(), named = bottom.letters().length ? "\\frac{" + top + "}{" + bottom + "}" : String(top);
    if (letters.length > 1) { throw new Error("Cannot " + doing + " a polynomial in " + letters.join(" and ") + ": that takes one letter."); }
    plainOnly(top, doing, named);
    plainOnly(bottom, doing, named);
  }
  // The Greek letters, by the names LaTeX gives them, each with the mark it is typed as. π is not among them: it is
  // the number. A letter drawn two ways is one letter: \varphi is \phi.
  var GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ", lambda: "λ",
    mu: "μ", nu: "ν", xi: "ξ", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "ϕ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω" };
  var GREEK_DRAWN = { varepsilon: "epsilon", vartheta: "theta", varphi: "phi", varrho: "rho", varsigma: "sigma" };
  var GREEK_MARK = { "ε": "epsilon", "ϑ": "theta", "φ": "phi", "ϱ": "rho", "ς": "sigma", "µ": "mu", "∆": "Delta", "Ω": "Omega" };
  Object.keys(GREEK).forEach(function (name) { GREEK_MARK[GREEK[name]] = name; });
  var GREEK_ONE = "\\\\(?:" + Object.keys(GREEK).concat(Object.keys(GREEK_DRAWN)).join("|") + ")(?![A-Za-z])|[" + Object.keys(GREEK_MARK).join("") + "]";
  // A letter, or a letter with a number or a letter below it: x, a_1, a_n, a_{n-1}. A Greek letter is one too,
  // written "\\theta" or "θ".
  var LETTER_SHAPE = "(?:[A-Za-z]|" + GREEK_ONE + ")(?:_(?:[A-Za-z0-9]|\\{[^{}]+\\}))?";
  var LETTER = new RegExp("^" + LETTER_SHAPE + "$"), LETTER_FIRST = new RegExp("^" + LETTER_SHAPE);
  var LETTER_ANY = new RegExp("[A-Za-z]|" + GREEK_ONE);
  // Such a name in one spelling: a_{1} is a_1, a_{n - 1} is a_{n-1}, and θ is \theta.
  // In a check, "\theta" with one backslash is a tab and then heta: the backslash is written twice to reach the letter.
  function backslashLost(text) {
    if (/[\u0000-\u001f]/.test(String(text))) { throw new Error('A backslash in a check is written twice, so that it reaches the letter: P("\\\\theta"), or the letter itself, P("θ").'); }
  }
  function letterName(text) {
    backslashLost(text);
    var name = String(text).trim();
    if (!LETTER.test(name)) { throw new Error('"' + text + '" is not a letter. A letter is written "x", "a_n" with something below it, or "\\\\theta" for a Greek one.'); }
    var cut = /^(\\[A-Za-z]+|[^_])(?:_([\s\S]*))?$/.exec(name), first = cut[1];
    if (first.charAt(0) === "\\") { first = "\\" + (GREEK_DRAWN[first.slice(1)] || first.slice(1)); } else if (has(GREEK_MARK, first)) { first = "\\" + GREEK_MARK[first]; }
    if (cut[2] === undefined) { return first; }
    var below = cut[2].replace(/^\{|\}$/g, "").replace(/\s+/g, "");
    return first + "_" + (below.length === 1 ? below : "{" + below + "}");
  }
  // Letters in the order they are written side by side: the Latin ones first, then the Greek, as in r\theta. Δ
  // comes before them all, since it is read with the letter after it: \Delta x.
  function byLetter(a, b) {
    function rank(name) { return name.indexOf("\\Delta") === 0 ? 0 : name.charAt(0) === "\\" ? 2 : 1; }
    return rank(a) !== rank(b) ? rank(a) - rank(b) : a < b ? -1 : a > b ? 1 : 0;
  }
  // The polynomial that is one name alone.
  function lettered(name) {
    var powers = {};
    powers[name] = 1;
    return polyFrom([[F(1), powers]]);
  }
  function P(first) {
    var given = Array.prototype.slice.call(arguments);
    if (given.length === 1 && first instanceof Poly) { return first; }
    if (given.length === 1 && typeof first === "string") { backslashLost(first); }
    if (given.length === 1 && typeof first === "string" && LETTER.test(first.trim())) { return lettered(letterName(first)); }
    if (given.length === 1 && typeof first === "string" && /^(?:\\pi|π)$/.test(first.trim())) { throw new Error('π is the number PI and not a letter: P("r").pow(2).mul(PI) is πr^2.'); }
    if (!given.length) { throw new Error('P takes a letter, as P("x"), or coefficients from the highest power down, as P(1, -5, 6).'); }
    if (given.length === 1 && typeof first === "string" && LETTER_ANY.test(first)) {
      throw new Error(has(GREEK, first.trim()) || has(GREEK_DRAWN, first.trim()) ? 'A Greek letter is written with a backslash or as itself: P("\\\\' + first.trim() + '").'
        : 'P takes one letter at a time: P("x").mul(P("y")) is xy.');
    }
    return polyFrom(given.map(function (coefficient, i) {
      var power = given.length - 1 - i;
      return [f(coefficient), power ? { x: power } : {}];
    }));
  }
  function termsOf(p) { return Object.keys(p.terms).map(function (key) { return p.terms[key]; }); }
  function degreeOf(term) { return Object.keys(term[1]).reduce(function (total, letter) { return total + term[1][letter]; }, 0); }
  Poly.prototype.add = function (o) { return o instanceof Rational ? o.add(this) : polyFrom(termsOf(this).concat(termsOf(polyOf(o)))); };
  Poly.prototype.neg = function () { return polyFrom(termsOf(this).map(function (term) { return [term[0].neg(), term[1]]; })); };
  Poly.prototype.sub = function (o) { return o instanceof Rational ? o.neg().add(this) : this.add(polyOf(o).neg()); };
  Poly.prototype.mul = function (o) {
    if (o instanceof Rational) { return o.mul(this); }
    if (o instanceof Exact && !isOne(o.below) && this.letters().length) { return quotientOf(scaledBy(this, made(o.above, oneSum())), polyOf(made(o.below, oneSum()))); }
    var out = [], theirs = termsOf(polyOf(o));
    termsOf(this).forEach(function (a) {
      theirs.forEach(function (b) {
        var powers = {};
        [a[1], b[1]].forEach(function (side) { Object.keys(side).forEach(function (letter) { powers[letter] = (powers[letter] || 0) + side[letter]; }); });
        out.push([a[0].mul(b[0]), powers]);
      });
    });
    return polyFrom(out);
  };
  // By a number it stays a polynomial. By a polynomial it is one over the other, in lowest terms:
  // P(1, 0, -9).div(P(1, 1, -6)) is (x − 3)/(x − 2), and P(1, 0, -4).div(P(1, -2)) is the polynomial x + 2.
  Poly.prototype.div = function (o) {
    if (o instanceof Rational) { return quotientOf(this.mul(o.below), o.above); }
    if (o instanceof Poly && o.letters().length) { return quotientOf(this, o); }
    var by = o instanceof Poly ? o.constant() : isNumber(o) ? o : f(o);
    if (nothing(by)) { throw new Error("divides by zero"); }
    // A number with π in a sum, as π + 1, stays under the whole of it: x/(π + 1).
    var turned = F(1).div(by);
    return turned instanceof Exact && !isOne(turned.below) && this.letters().length ? quotientOf(this, polyOf(by)) : scaledBy(this, turned);
  };
  // A polynomial with every number in it multiplied by one number.
  function scaledBy(p, c) { return polyFrom(termsOf(p).map(function (term) { return [term[0].mul(c), term[1]]; })); }
  // A power below zero is one over it: P("x").pow(-3) is 1/x^3.
  Poly.prototype.pow = function (power) {
    if (!Number.isInteger(power) || power < -20 || power > 20) { throw new Error("pow takes a whole number from -20 to 20."); }
    if (power < 0) { return quotientOf(polyOf(1), this.pow(-power)); }
    var out = polyOf(1);
    for (var i = 0; i < power; i++) { out = out.mul(this); }
    return out;
  };
  Poly.prototype.eq = function (o) {
    try { return termsOf(this.sub(o)).length === 0; } catch (error) { return false; }
  };
  Poly.prototype.letters = function () {
    var seen = {};
    termsOf(this).forEach(function (term) { Object.keys(term[1]).forEach(function (letter) { seen[letter] = true; }); });
    return Object.keys(seen).sort();
  };
  Poly.prototype.degree = function () { return Math.max.apply(null, [0].concat(termsOf(this).map(degreeOf))); };
  // Its value: .at(3) for a polynomial in one letter, .at({ a: 2, b: 5 }) for one in several. A letter that is given
  // no value stays as it is, so .at({ h: 0 }) leaves what is in x, and a letter can be given an expression:
  // .at({ x: P("x").add(P("h")) }), or with one letter .at(P("a").add(1)) for f(a + 1).
  Poly.prototype.at = function (values) {
    var letters = this.letters();
    if (typeof values !== "object" || values === null || isNumber(values) || values instanceof Complex || lettered_(values)) {
      if (letters.length > 1) {
        throw new Error("This has the letters " + letters.join(" and ") + ": give each a value, as .at({ " + letters[0] + ": 2, " + letters[1] + ": 5 }).");
      }
      var one = {};
      if (letters.length) { one[letters[0]] = values; }
      values = one;
    }
    // A letter is named any way it is written: { "θ": 2 } and { "\\theta": 2 } are the same.
    var named = {};
    Object.keys(values).forEach(function (key) { backslashLost(key); named[LETTER.test(key.trim()) ? letterName(key) : key] = values[key]; });
    values = named;
    var total = F(0);
    termsOf(this).forEach(function (term) {
      var value = term[0];
      Object.keys(term[1]).forEach(function (letter) {
        var into = has(values, letter) && values[letter] !== undefined ? values[letter] : lettered(letter);
        for (var i = 0; i < term[1][letter]; i++) { value = value.mul(into); }
      });
      total = total.add(value);
    });
    return total;
  };
  // The coefficients of a polynomial in one letter, from the plain number up. They are whole numbers and fractions
  // unless wide says a root or π may be among them.
  function coefficients(p, doing, wide) {
    var letters = p.letters(), out = [];
    if (letters.length > 1) { throw new Error("Cannot " + doing + " a polynomial in " + letters.join(" and ") + ": that takes one letter."); }
    if (!wide) { plainOnly(p, doing); }
    termsOf(p).forEach(function (term) { out[letters.length ? term[1][letters[0]] || 0 : 0] = term[0]; });
    for (var i = 0; i < out.length; i++) { out[i] = out[i] || F(0); }
    return out;
  }
  Poly.prototype.coef = function (power) { return coefficients(this, "read a coefficient of", true)[power] || F(0); };
  function powerTex(letter, power) { return power === 1 ? letter : letter + "^" + (power < 10 ? power : "{" + power + "}"); }
  function sizeTex(value) {   // without its sign
    var top = value.n < 0n ? -value.n : value.n;
    return value.d === 1n ? String(top) : "\\frac{" + top + "}{" + value.d + "}";
  }
  // As LaTeX, one way only: the term of highest degree first, letters in order within it. x^2 - 5x + 6, 2a + 2b.
  function termsInOrder(p) {
    var letters = p.letters();
    return termsOf(p).sort(function (a, b) {
      if (degreeOf(a) !== degreeOf(b)) { return degreeOf(b) - degreeOf(a); }
      for (var i = 0; i < letters.length; i++) {
        var gap = (b[1][letters[i]] || 0) - (a[1][letters[i]] || 0);
        if (gap) { return gap; }
      }
      return 0;
    });
  }
  // A number beside the letters as the terms it is written in: a fraction is one, and 2 + π is two, so that
  // (2 + π)r is written 2r + πr. Each is { size: its fraction, things: the roots and π it holds }. Where π stands in
  // a sum below, the number is written whole, as one: { whole: the number }.
  function numberPieces(c) {
    if (c instanceof F) { return [{ size: c, things: [] }]; }
    var wide = wideOf(c);
    if (!isOne(wide.below)) { return [{ whole: c }]; }
    return inPlace(sumTerms(wide.above)).map(function (term) { return { size: term[0], things: term[1] }; });
  }
  // Every term a polynomial is written in, in order: { size, things, powers }, or { whole, powers }.
  function writtenTerms(p) {
    var out = [];
    termsInOrder(p).forEach(function (term) {
      numberPieces(term[0]).forEach(function (piece) { out.push({ size: piece.size, things: piece.things, whole: piece.whole, powers: term[1] }); });
    });
    return out;
  }
  // Two things written side by side, with a space where a name such as \pi would run into a letter: \pi x.
  function sideBySide(left, right) { return left + (/\\[A-Za-z]+$/.test(left) && /^[A-Za-z]/.test(right) ? " " : "") + right; }
  // p.tex("decimal") writes each number in front as a decimal where it has one that ends: 2.5x + 10.
  // A root or π stands after its number and before the letters, over the bottom of its fraction: 4\pi x^{2},
  // \frac{\sqrt{3}}{4}s^{2}, \frac{4\pi}{3}r^{3}. With π below, the letters go on top: \frac{C}{2\pi}.
  Poly.prototype.tex = function (form) {
    var terms = writtenTerms(this);
    if (!terms.length) { return "0"; }
    function ends(value) { var d = value.d; while (d % 2n === 0n) { d /= 2n; } while (d % 5n === 0n) { d /= 5n; } return d === 1n; }
    return terms.map(function (term, i) {
      var word = Object.keys(term.powers).sort(byLetter).map(function (letter) { return powerTex(letter, term.powers[letter]); }).reduce(sideBySide, "");
      if (term.whole) { return (i ? " + " : "") + (word ? "\\left(" + term.whole.tex() + "\\right)" + word : term.whole.tex()); }
      var below = term.size.n < 0n, size, text, sign = i ? (below ? " - " : " + ") : (below ? "-" : "");
      if (!term.things.length) {
        size = form === "decimal" && term.size.d !== 1n && ends(term.size) ? decimalText(below ? term.size.neg() : term.size) : sizeTex(term.size);
        return sign + (word ? (size === "1" ? "" : size) + word : size);
      }
      var count = below ? -term.size.n : term.size.n, under = term.size.d === 1n ? "" : String(term.size.d), up = [], low = [];
      term.things.forEach(function (x) {
        if (x.base === "π" && x.power.n < 0n) { low.push({ base: x.base, of: x.of, power: x.power.neg() }); } else { up.push(x); }
      });
      text = (count === 1n && (up.length || (low.length && word)) ? "" : String(count)) + factorsTex(up);
      if (low.length) { return sign + "\\frac{" + sideBySide(text, word) + "}{" + under + factorsTex(low) + "}"; }
      return sign + sideBySide(under ? "\\frac{" + text + "}{" + under + "}" : text, word);
    }).join("");
  };
  Poly.prototype.toString = function () { return this.tex(); };
  // A polynomial with a letter in it is no one number, so plain arithmetic on it is refused where it used to go on
  // with nothing: "for (k = 1; k <= n; k++)" ran no times and handed back 1 for n!. Joined to text it is written out.
  function lettersOnly(hint) {
    if (hint === "number" && (this instanceof Rational || this.letters().length)) {
      throw new Error(this + " has a letter in it, so *, -, / and < cannot work with it, and a loop cannot count up to it. " +
        "Use .add(), .sub(), .mul(), .div() and .at(), and factorial(n) for n!.");
    }
    return this.toString();
  }
  if (typeof Symbol !== "undefined" && Symbol.toPrimitive) { Poly.prototype[Symbol.toPrimitive] = lettersOnly; }

  function absolute(x) { return x < 0n ? -x : x; }
  function divisors(n) {
    n = absolute(n);
    if (n > 10000000n) { throw new Error("These numbers are too large to factor here."); }
    var out = [];
    for (var i = 1n; i * i <= n; i++) {
      if (n % i === 0n) { out.push(i); if (i * i !== n) { out.push(n / i); } }
    }
    return out;
  }
  // A polynomial in one letter as whole numbers with no common factor and a first one above zero, and the fraction
  // that was taken out in front of them.
  function primitive(p, doing) {
    var all = coefficients(p, doing);
    if (!all.length) { throw new Error("Cannot " + doing + " 0."); }
    var bottom = all.reduce(function (least, c) { return least * c.d / gcd(least, c.d); }, 1n);
    var whole = all.map(function (c) { return c.n * (bottom / c.d); });
    var common = whole.reduce(function (g, c) { return gcd(g, c); }, 0n);
    if (whole[whole.length - 1] < 0n) { common = -common; }
    return { front: F(common, bottom), whole: whole.map(function (c) { return c / common; }), letter: p.letters()[0] || "x" };
  }
  function valueAt(whole, at) {
    var value = F(0);
    for (var i = whole.length - 1; i >= 0; i--) { value = value.mul(at).add(F(whole[i])); }
    return value;
  }
  // A fraction top/bottom at which these whole-number coefficients come to zero, as [top, bottom], or null for none.
  function fractionRoot(whole) {
    var tops = divisors(whole[0]), bottoms = divisors(whole[whole.length - 1]);
    for (var i = 0; i < tops.length; i++) {
      for (var j = 0; j < bottoms.length; j++) {
        for (var sign = -1n; sign <= 1n; sign += 2n) {
          if (gcd(tops[i], bottoms[j]) === 1n && valueAt(whole, F(sign * tops[i], bottoms[j])).n === 0n) { return [sign * tops[i], bottoms[j]]; }
        }
      }
    }
    return null;
  }
  // Take the letter out as often as it goes, and then every factor (bottom·x − top) with top/bottom a fraction.
  // What is left has no root that is a fraction.
  function split(whole) {
    var out = { letter: 0, linear: [], left: whole.slice() }, found;
    while (out.left.length > 1 && out.left[0] === 0n) { out.left.shift(); out.letter += 1; }
    while (out.left.length > 1 && (found = fractionRoot(out.left))) {
      // Divide by (bottom·x − top), which goes in exactly.
      var size = out.left.length - 1, next = new Array(size);
      next[size - 1] = out.left[size] / found[1];
      for (var i = size - 1; i >= 1; i--) { next[i - 1] = (out.left[i] + found[0] * next[i]) / found[1]; }
      out.linear.push(found);
      out.left = next;
    }
    return out;
  }

  // --- factoring completely ---

  // What follows finds every factor a polynomial of whole numbers has, of any degree, and not only the ones a
  // fraction root gives away. It is done the way such programs do it: the polynomial is factored with its numbers
  // taken modulo a small prime, where there are only so many polynomials to try; those factors are carried up to
  // a modulus larger than any number a true factor could hold; and their products are tried against the polynomial
  // itself by dividing. A factor is handed back only when it divides exactly, and what is left when every product
  // has been tried cannot be factored.
  //
  // A list of whole numbers, the plain one first, is a polynomial in one letter. Modulo m its numbers run from 0
  // up to m − 1.
  function cut(list) { while (list.length && list[list.length - 1] === 0n) { list.pop(); } return list; }
  function modOf(c, m) { c %= m; return c < 0n ? c + m : c; }
  function listMod(list, m) { return cut(list.map(function (c) { return modOf(c, m); })); }
  function listAdd(a, b, m) {
    var out = [];
    for (var i = 0; i < Math.max(a.length, b.length); i++) { out.push(modOf((a[i] || 0n) + (b[i] || 0n), m)); }
    return cut(out);
  }
  function listSub(a, b, m) {
    var out = [];
    for (var i = 0; i < Math.max(a.length, b.length); i++) { out.push(modOf((a[i] || 0n) - (b[i] || 0n), m)); }
    return cut(out);
  }
  // With no modulus the product is the plain one.
  function listMul(a, b, m) {
    if (!a.length || !b.length) { return []; }
    var out = [];
    for (var k = 0; k < a.length + b.length - 1; k++) { out.push(0n); }
    for (var i = 0; i < a.length; i++) {
      if (a[i] === 0n) { continue; }
      for (var j = 0; j < b.length; j++) { out[i + j] += a[i] * b[j]; }
    }
    return m ? listMod(out, m) : out;
  }
  function inverseOf(a, m) {
    var r0 = m, r1 = modOf(a, m), t0 = 0n, t1 = 1n;
    while (r1) {
      var q = r0 / r1, r = r0 - q * r1, t = t0 - q * t1;
      r0 = r1; r1 = r; t0 = t1; t1 = t;
    }
    if (r0 !== 1n) { throw new Error("Could not factor this."); }
    return modOf(t0, m);
  }
  // a divided by b modulo m: what goes in, and what is left. The first number of b is 1, or m is a prime.
  function listDivide(a, b, m) {
    var left = a.slice(), out = [], lead = b[b.length - 1], turn = lead === 1n ? 1n : inverseOf(lead, m);
    while (left.length >= b.length) {
      var times = modOf(left[left.length - 1] * turn, m), shift = left.length - b.length;
      out[shift] = times;
      for (var i = 0; i < b.length; i++) { left[shift + i] = modOf(left[shift + i] - times * b[i], m); }
      cut(left);
    }
    for (var k = 0; k < out.length; k++) { out[k] = out[k] || 0n; }
    return { q: out, r: left };
  }
  // The greatest polynomial that goes into both modulo a prime, with first number 1.
  function listGcd(a, b, p) {
    while (b.length) { var r = listDivide(a, b, p).r; a = b; b = r; }
    if (!a.length) { return a; }
    var turn = inverseOf(a[a.length - 1], p);
    return a.map(function (c) { return modOf(c * turn, p); });
  }
  // s and t with s·g + t·h = 1 modulo a prime, for g and h that share no factor there.
  function bezout(g, h, p) {
    var r0 = g, r1 = h, s0 = [1n], s1 = [], t0 = [], t1 = [1n];
    while (r1.length) {
      var d = listDivide(r0, r1, p), s2 = listSub(s0, listMul(d.q, s1, p), p), t2 = listSub(t0, listMul(d.q, t1, p), p);
      r0 = r1; r1 = d.r; s0 = s1; s1 = s2; t0 = t1; t1 = t2;
    }
    if (r0.length !== 1) { throw new Error("Could not factor this."); }
    var turn = inverseOf(r0[0], p);
    return { s: listMod(s0.map(function (c) { return c * turn; }), p), t: listMod(t0.map(function (c) { return c * turn; }), p) };
  }
  // The factors, modulo a prime p, of a polynomial whose first number is 1 and which has no repeated factor there
  // (Berlekamp's way). A polynomial v with v^p = v modulo f splits f: each factor of f goes into v − s for one
  // number s. Such v are found by solving, and there are as many to find as f has factors.
  function factorsModulo(f, p) {
    var n = f.length - 1, rows = [], power = [1n], step = [1n], i, r, c;
    for (var count = 0n; count < p; count++) { step = listDivide([0n].concat(step), f, p).r; }   // x^p
    for (i = 0; i < n; i++) { rows.push(power); power = listDivide(listMul(power, step, p), f, p).r; }   // x^(ip)
    var table = [];
    for (r = 0; r < n; r++) {
      table.push([]);
      for (c = 0; c < n; c++) { table[r].push(modOf((rows[c][r] || 0n) - (r === c ? 1n : 0n), p)); }
    }
    var pivots = [], row = 0;
    for (c = 0; c < n; c++) {
      var at = -1;
      for (r = row; r < n && at < 0; r++) { if (table[r][c] !== 0n) { at = r; } }
      if (at < 0) { pivots.push(-1); continue; }
      var held = table[at];
      table[at] = table[row];
      var turn = inverseOf(held[c], p);
      table[row] = held = held.map(function (x) { return modOf(x * turn, p); });
      for (r = 0; r < n; r++) {
        var times = table[r][c];
        if (r !== row && times !== 0n) { table[r] = table[r].map(function (x, k) { return modOf(x - times * held[k], p); }); }
      }
      pivots.push(row);
      row += 1;
    }
    var basis = [];
    for (c = 0; c < n; c++) {
      if (pivots[c] >= 0) { continue; }
      var v = [];
      for (var k = 0; k < n; k++) { v.push(k === c ? 1n : pivots[k] >= 0 ? modOf(-table[pivots[k]][c], p) : 0n); }
      basis.push(cut(v));
    }
    var parts = [f];
    for (i = 0; i < basis.length && parts.length < basis.length; i++) {
      if (basis[i].length < 2) { continue; }   // a plain number splits nothing
      for (var s = 0n; s < p && parts.length < basis.length; s++) {
        var shifted = basis[i].slice(), next = [];
        shifted[0] = modOf(shifted[0] - s, p);
        parts.forEach(function (u) {
          var g = u.length > 2 ? listGcd(u, shifted, p) : [];
          if (g.length > 1 && g.length < u.length) { next.push(g, listDivide(u, g, p).q); } else { next.push(u); }
        });
        parts = next;
      }
    }
    if (parts.length !== basis.length) { throw new Error("Could not factor this."); }
    return parts;
  }
  // f = g·h modulo m, with s·g + t·h = 1 there, carried up to the same modulo m·m (Hensel's step). The first
  // number of h is 1.
  function liftedPair(f, pair, m) {
    var mm = m * m, g = pair.g, h = pair.h, s = pair.s, t = pair.t;
    var e = listSub(f, listMul(g, h, mm), mm), first = listDivide(listMul(s, e, mm), h, mm);
    var g2 = listAdd(listAdd(g, listMul(t, e, mm), mm), listMul(first.q, g, mm), mm), h2 = listAdd(h, first.r, mm);
    var b = listSub(listAdd(listMul(s, g2, mm), listMul(t, h2, mm), mm), [1n], mm), second = listDivide(listMul(s, b, mm), h2, mm);
    return { g: g2, h: h2, s: listSub(s, second.r, mm), t: listSub(listSub(t, listMul(t, b, mm), mm), listMul(second.q, g2, mm), mm) };
  }
  // The factors of f modulo a prime, carried up to a modulus past the bound: p, p², p⁴ and so on.
  function liftedAll(f, parts, p, bound) {
    var m = p;
    if (parts.length === 1) {
      while (m <= bound) { m *= m; }
      return [listMod(f, m)];
    }
    var half = parts.length >> 1, left = parts.slice(0, half), right = parts.slice(half);
    var g = left.reduce(function (product, part) { return listMul(product, part, p); }, [1n]);
    var h = right.reduce(function (product, part) { return listMul(product, part, p); }, [1n]);
    var both = bezout(g, h, p), pair = { g: g, h: h, s: both.s, t: both.t };
    while (m <= bound) { pair = liftedPair(f, pair, m); m *= m; }
    return liftedAll(pair.g, left, p, bound).concat(liftedAll(pair.h, right, p, bound));
  }
  // a divided by b in whole numbers, where the first number of b is 1 and it goes in exactly. Null where it does not.
  function wholeDivide(a, b) {
    if (a.length < b.length) { return null; }
    var left = a.slice(), out = [];
    for (var shift = a.length - b.length; shift >= 0; shift--) {
      var times = left[shift + b.length - 1];
      out[shift] = times;
      if (times !== 0n) { for (var i = 0; i < b.length; i++) { left[shift + i] -= times * b[i]; } }
    }
    return left.every(function (c) { return c === 0n; }) ? out : null;
  }
  var TOO_LARGE_TO_FACTOR = "This is too large to factor here.";
  // The factors of a polynomial of whole numbers whose first number is 1 and which has no repeated factor.
  function monicFactors(f) {
    var n = f.length - 1, best = null, tried = 0;
    function prime(p) { for (var i = 2n; i * i <= p; i++) { if (p % i === 0n) { return false; } } return true; }
    for (var p = 2n; tried < 5 && p < 2000n; p++) {
      if (!prime(p)) { continue; }
      var here = listMod(f, p), slope = cut(here.slice(1).map(function (c, i) { return modOf(c * BigInt(i + 1), p); }));
      // A prime where it has a repeated factor says nothing of its factors.
      if (listGcd(here, slope, p).length !== 1) { continue; }
      var parts = factorsModulo(here, p);
      tried += 1;
      if (!best || parts.length < best.parts.length) { best = { p: p, parts: parts }; }
      if (parts.length === 1) { return [f]; }   // it cannot be factored modulo this prime, so it cannot be factored
    }
    if (!best) { throw new Error(TOO_LARGE_TO_FACTOR); }
    // No factor holds a number larger than this (Mignotte's bound), so past twice it a factor is read off whole.
    var bound = 2n * (1n << BigInt(n)) * f.reduce(function (total, c) { return total + absolute(c); }, 0n);
    var pool = liftedAll(f, best.parts, best.p, bound), m = best.p, left = f, found = [], tries = 0;
    while (m <= bound) { m *= m; }
    for (var size = 1; 2 * size <= pool.length; size++) {
      var pick = [];
      for (var k = 0; k < size; k++) { pick.push(k); }
      while (pick) {
        if (++tries > 400000) { throw new Error(TOO_LARGE_TO_FACTOR); }
        var last = pick.reduce(function (product, at) { return modOf(product * pool[at][0], m); }, 1n), rest = null;
        if (last > m / 2n) { last -= m; }
        // The plain number of a factor goes into the plain number of the whole, which is seen before anything is multiplied.
        if (last !== 0n && left[0] % last === 0n) {
          var g = pick.reduce(function (product, at) { return listMul(product, pool[at], m); }, [1n]).map(function (c) { return c > m / 2n ? c - m : c; });
          rest = wholeDivide(left, g);
        }
        if (rest) {
          found.push(g);
          left = rest;
          pool = pool.filter(function (part, at) { return pick.indexOf(at) < 0; });
          pick = 2 * size <= pool.length ? pick.map(function (at, i) { return i; }) : null;
          continue;
        }
        // The next choice of so many from the pool.
        var at = size - 1;
        while (at >= 0 && pick[at] === pool.length - size + at) { at -= 1; }
        if (at < 0) { pick = null; } else { pick[at] += 1; for (var j = at + 1; j < size; j++) { pick[j] = pick[j - 1] + 1; } }
      }
    }
    if (left.length > 1) { found.push(left); }
    return found;
  }
  // The factors of whole numbers that share nothing, the first above zero, with no repeated factor. A first number
  // other than 1 is taken away by counting in steps of it: with y for a·x, a^(n−1)·f is a polynomial in y that
  // begins y^n, and each factor of that, read with a·x for y again, is a factor of f.
  function irreducibles(whole) {
    var n = whole.length - 1, lead = whole[n];
    if (n > 160) { throw new Error(TOO_LARGE_TO_FACTOR); }
    if (n < 2) { return [whole]; }
    var monic = whole.map(function (c, i) { return i === n ? 1n : c * lead ** BigInt(n - 1 - i); });
    var found = monicFactors(monic).map(function (g) {
      var back = g.map(function (c, i) { return c * lead ** BigInt(i); });
      var shared = back.reduce(function (most, c) { return gcd(most, c); }, 0n);
      return back.map(function (c) { return c / shared; });
    });
    // They are multiplied back to see that they come to what was given.
    var product = found.reduce(function (all, g) { return listMul(all, g); }, [1n]);
    if (product.length !== whole.length || product.some(function (c, i) { return c !== whole[i]; })) { throw new Error("Could not factor this."); }
    return found;
  }
  // A polynomial in one letter as the factors that cannot be factored further, each as its whole numbers from the
  // plain one up, with how often it is repeated. The number in front of them all is left out.
  function factorParts(p, doing) {
    var out = [];
    // A factor that repeats is found with its power, whatever it is: (x^2 + 1)^2 as well as (x - 2)^2.
    repeatsIn(p).forEach(function (pair) {
      var whole = primitive(pair[0], doing).whole, pieces, sure = true;
      // The letter itself, and every factor a fraction root gives, come out first. Where the numbers are too large
      // to try each fraction, those factors are found with the rest.
      try { pieces = split(whole); } catch (error) {
        sure = false;
        pieces = { letter: 0, linear: [], left: whole.slice() };
        while (pieces.left.length > 1 && pieces.left[0] === 0n) { pieces.left.shift(); pieces.letter += 1; }
      }
      if (pieces.letter) { out.push([[0n, 1n], pieces.letter * pair[1]]); }
      pieces.linear.forEach(function (found) { out.push([[-found[0], found[1]], pair[1]]); });
      // With no root that is a fraction, what is left cannot be factored if its degree is 2 or 3. Past that it might be.
      if (pieces.left.length > 1) {
        (pieces.left.length > (sure ? 4 : 2) ? irreducibles(pieces.left) : [pieces.left]).forEach(function (one) { out.push([one, pair[1]]); });
      }
    });
    return out;
  }
  function inLetter(list, letter) { return polyIn(list.map(function (c) { return F(c); }), letter); }
  // The factors of a polynomial in one letter, in the one order they are written: each factor with a root from least
  // to greatest, then what cannot be factored, the lowest degree first.
  function factorsInOne(p, doing) {
    var letter = p.letters()[0], pairs = factorParts(p, doing);
    function rank(pair) { return pair[0].length > 2 ? 2 : pair[0][0] === 0n ? 0 : 1; }
    pairs.sort(function (a, b) {
      if (rank(a) !== rank(b)) { return rank(a) - rank(b); }
      if (rank(a) === 1) { return F(-a[0][0], a[0][1]).cmp(F(-b[0][0], b[0][1])); }
      if (a[0].length !== b[0].length) { return a[0].length - b[0].length; }
      for (var i = a[0].length - 1; i >= 0; i--) { if (a[0][i] !== b[0][i]) { return a[0][i] < b[0][i] ? -1 : 1; } }
      return 0;
    });
    return pairs.map(function (pair) { return [inLetter(pair[0], letter), pair[1]]; });
  }
  // The factors of a polynomial in several letters, of whole numbers that share nothing, with no letter in every term.
  // Three ways are tried in turn, each exact.
  function severalFactors(q) {
    var letters = q.letters(), terms = termsOf(q), i;
    function factorsOf(p) { return p.letters().length > 1 ? severalFactors(p) : factorsInOne(p, "factor"); }
    // Letters that always come together, each with its own share of one power, are one letter: x^2y^2 - 9a^2 is a
    // polynomial in xy and a, and a factor of it is one too.
    for (i = 0; i < letters.length; i++) {
      for (var j = i + 1; j < letters.length; j++) {
        var first = letters[i], second = letters[j], share = null;
        var together = terms.every(function (term) {
          var one = term[1][first] || 0, two = term[1][second] || 0;
          if (!one || !two) { return !one && !two; }
          var most = Number(gcd(BigInt(one), BigInt(two)));
          share = share || [one / most, two / most];
          return one * share[1] === two * share[0];
        });
        if (!together || !share) { continue; }
        var merged = polyFrom(terms.map(function (term) {
          var powers = {};
          Object.keys(term[1]).forEach(function (name) { if (name !== second) { powers[name] = name === first ? term[1][name] / share[0] : term[1][name]; } });
          return [term[0], powers];
        })), into = {};
        into[first] = lettered(first).pow(share[0]).mul(lettered(second).pow(share[1]));
        return factorsOf(merged).map(function (pair) { return [polyOf(pair[0].at(into)), pair[1]]; });
      }
    }
    // A letter that is never squared: the polynomial is A times the letter, plus B. What A and B share is a factor,
    // and what is left when it is taken out cannot be factored. This is factoring by grouping.
    for (i = 0; i < letters.length; i++) {
      if (q.degree(letters[i]) !== 1) { continue; }
      var both = partsIn(q, letters[i]), common = commonFactor(both[0], both[1]);
      if (!common.letters().length) { return [[q, 1]]; }
      common = common.mul(wholeScale(common));
      return [[dividedBy(q, common), 1]].concat(factorsOf(common));
    }
    return factorsAsOne(q);
  }
  // Several letters are factored as one (Kronecker's way). Each letter after the first is read as a power of the
  // first, high enough that no two terms land on one power, so the polynomial becomes one in a single letter and
  // each factor of it becomes a factor of that. The factors found in the one letter then say which products to
  // try: each is read back into its letters and tried by dividing, the smallest first, so what divides cannot be
  // factored further.
  function factorsAsOne(q) {
    var letters = q.letters(), sizes = letters.map(function (name) { return q.degree(name) + 1; }), places = [1], list = [], i;
    for (i = 1; i < letters.length; i++) { places.push(places[i - 1] * sizes[i - 1]); }
    var total = places[letters.length - 1] * sizes[letters.length - 1];
    if (total > 161) { throw new Error(TOO_LARGE_TO_FACTOR); }
    for (i = 0; i < total; i++) { list.push(0n); }
    termsOf(q).forEach(function (term) {
      list[letters.reduce(function (at, name, k) { return at + (term[1][name] || 0) * places[k]; }, 0)] = term[0].n;
    });
    function back(one) {
      return polyFrom(one.map(function (c, at) {
        var powers = {};
        letters.forEach(function (name, k) { var power = Math.floor(at / places[k]) % sizes[k]; if (power) { powers[name] = power; } });
        return [F(c), powers];
      }));
    }
    var single = factorParts(inLetter(cut(list), "x"), "factor"), choices = [[]];
    // Every choice of how many of each to take.
    single.forEach(function (pair) {
      var next = [];
      choices.forEach(function (chosen) { for (var k = 0; k <= pair[1]; k++) { next.push(chosen.concat([k])); } });
      if (next.length > 60000) { throw new Error(TOO_LARGE_TO_FACTOR); }
      choices = next;
    });
    choices = choices.map(function (chosen) {
      return [chosen.reduce(function (sum, k, at) { return sum + k * (single[at][0].length - 1); }, 0), chosen];
    }).sort(function (a, b) { return a[0] - b[0]; });
    var left = single.map(function (pair) { return pair[1]; }), out = [];
    choices.forEach(function (entry) {
      var chosen = entry[1];
      if (!entry[0] || !q.letters().length || chosen.some(function (k, at) { return k > left[at]; })) { return; }
      var product = chosen.reduce(function (all, k, at) { for (var j = 0; j < k; j++) { all = listMul(all, single[at][0]); } return all; }, [1n]);
      if (product.length > total) { return; }
      var g = back(product), rest = dividedBy(q, g), times = 0;
      if (!rest) { return; }
      while (rest) { q = rest; times += 1; rest = dividedBy(q, g); }
      chosen.forEach(function (k, at) { left[at] -= k * times; });
      out.push([g, times]);
    });
    // Every factor in the one letter has gone into a factor here, or something went wrong and nothing is handed back.
    if (q.letters().length || left.some(function (k) { return k !== 0; })) { throw new Error("Could not factor this."); }
    return out;
  }
  // Factors in several letters in one order: the lowest degree first, the fewest terms first, and then the greater
  // number first, as x + 3y comes before x - 3y. Each begins with a term above zero.
  function inFactorOrder(factors) {
    return factors.map(function (pair) { return [termsInOrder(pair[0])[0][0].n < 0n ? pair[0].neg() : pair[0], pair[1]]; }).sort(function (a, b) {
      if (a[0].degree() !== b[0].degree()) { return a[0].degree() - b[0].degree(); }
      var mine = termsInOrder(a[0]), yours = termsInOrder(b[0]);
      if (mine.length !== yours.length) { return mine.length - yours.length; }
      for (var k = 0; k < mine.length; k++) {
        var one = monomial(mine[k][1]), two = monomial(yours[k][1]);
        if (one !== two) { return one < two ? -1 : 1; }
        if (!mine[k][0].eq(yours[k][0])) { return yours[k][0].cmp(mine[k][0]); }
      }
      return 0;
    });
  }

  // A polynomial factored completely over the whole numbers, in one letter or several, written one way only: a
  // number in front, each letter that every term holds, then each factor. P(2, 0, -8).factored() is
  // 2(x + 2)(x - 2), so an answer left as 2(x^2 - 4) does not match, and 12x^2y + 18xy^2 is 6xy(2x + 3y).
  // factored("gcf") takes out only what every term shares, 2(x^2 - 4). factored("reals") goes on to factors with a
  // root in them, (x + √2)(x - √2), and factored("complex") to the letter less a number every time, (x + 2i)(x - 2i).
  function Factored(front, factors) { this.front = front; this.factors = factors; }   // factors: [[a polynomial, or { letter, root } for the letter less a number, its power]]
  Poly.prototype.factored = function (how) {
    if (how !== undefined && ["gcf", "reals", "complex"].indexOf(how) < 0) {
      throw new Error('factored takes nothing, to factor completely over the whole numbers, or one of "gcf", "reals" and "complex": p.factored("gcf").');
    }
    if (!termsOf(this).length) { throw new Error("Cannot factor 0."); }
    var letters = this.letters(), factors = [], shared = {};
    if (!letters.length) { return new Factored(this.constant(), []); }
    if (how === "reals" || how === "complex") { return factoredWide(this, how === "complex"); }
    // What every term shares: a number, and each letter as often as every term has it.
    var whole = this.mul(wholeScale(this));
    letters.forEach(function (name) {
      var least = termsOf(whole).reduce(function (low, term) { return Math.min(low, term[1][name] || 0); }, Infinity);
      if (least) { shared[name] = least; factors.push([lettered(name), least]); }
    });
    var rest = dividedBy(whole, polyFrom([[F(1), shared]]));
    if (!plainNumbers(rest)) {
      // A number with a root or π in it that every term holds goes in front with the rest: 2πr^2 + 2πrh is
      // 2πr(r + h). Where the terms hold different ones, a π they all hold still comes out.
      var over = scaledBy(rest, F(1).div(termsInOrder(rest)[0][0])), low = leastPi([rest]);
      if (plainNumbers(over)) { rest = over.mul(wholeScale(over)); } else if (low.gt(0)) { rest = scaledBy(rest, powerOf(PI, low.neg())); }
    }
    if (leadsBelow(rest)) { rest = rest.neg(); }
    if (how === "gcf") {
      if (rest.letters().length) { factors.push([rest, 1]); }
    } else if (rest.letters().length && !plainNumbers(rest)) {
      // What is left has a root or π beside a letter. With a letter that is never squared, and nothing its two
      // parts share, it cannot be factored: πx + 2. Past that, factoring completely is not worked out here.
      var once = rest.letters().filter(function (name) { return rest.degree(name) === 1; })[0], parts = once ? partsIn(rest, once) : null;
      if (!once || commonFactor(parts[0], parts[1]).letters().length) {
        throw new Error("Cannot factor " + rest + " completely here: it has a root or π beside a letter, and that is worked out in whole numbers and fractions. " +
          'factored("gcf") takes out what its terms share.');
      }
      factors.push([rest, 1]);
    } else if (rest.letters().length) {
      factors = factors.concat(rest.letters().length > 1 ? inFactorOrder(severalFactors(rest)) : factorsInOne(rest, "factor"));
    }
    // The number in front is whatever makes the factors come to the polynomial, and they are multiplied back to see that they do.
    var product = factors.reduce(function (all, pair) { return all.mul(pair[0].pow(pair[1])); }, polyOf(1));
    var front = termsInOrder(this)[0][0].div(termsInOrder(product)[0][0]);
    if (!product.mul(front).eq(this)) { throw new Error("Could not factor this."); }
    return new Factored(front, factors);
  };
  // The letter less a number, as it is written: x - \sqrt{2}, x + 1 - 2i.
  function lessTex(what) {
    var back = tex(what.root.neg()), plain = tex(what.root);
    if (back.charAt(0) === "-") { return what.letter + " - " + back.slice(1); }
    // One fraction with a minus first on top reads better taken away: x - \frac{1 + \sqrt{3}}{2}.
    if (back.indexOf("\\frac{-") === 0 && plain.indexOf("\\frac{") === 0 && plain.indexOf("\\frac{-") !== 0) { return what.letter + " - " + plain; }
    return what.letter + " + " + back;
  }
  Factored.prototype.tex = function () {
    var front = this.front, plain = front instanceof F, nothing = plain && front.d === 1n && front.n === 1n;
    var alone = nothing && this.factors.length === 1 && this.factors[0][1] === 1;   // one factor and nothing in front: no brackets
    var body = this.factors.map(function (pair) {
      var what = pair[0], whole = what instanceof Poly, inside = whole ? what.tex() : lessTex(what);
      var bare = alone || (whole && termsOf(what).length === 1);   // the letter itself
      var tall = inside.indexOf("\\frac") >= 0;
      return (bare ? inside : (tall ? "\\left(" : "(") + inside + (tall ? "\\right)" : ")")) + (pair[1] > 1 ? "^" + (pair[1] < 10 ? pair[1] : "{" + pair[1] + "}") : "");
    }).join("");
    // A number with a root or π in it stands in front as it is written, in brackets where it has two terms:
    // 2\pi r(r + h), \frac{\sqrt{3}}{4}(a + b)(a - b), (2 + \pi)r.
    if (!plain) { return body ? sideBySide(numberPieces(front).length > 1 ? "(" + tex(front) + ")" : tex(front), body) : tex(front); }
    var one = front.d === 1n && absolute(front.n) === 1n;
    return (front.n < 0n ? "-" : "") + (one && body ? "" : sizeTex(front)) + body;
  };
  Factored.prototype.toString = Factored.prototype.tex;

  // Where a polynomial in one letter is zero, exactly, from least to greatest: fractions, and numbers with a root
  // in them. None when it never is. It is factored completely first, so x^4 - 5x^2 + 6 gives the four roots of
  // x^2 - 2 and x^2 - 3, and a root that repeats is given once.
  Poly.prototype.roots = function () { return rootsOf(this, false); };
  // Every root there is, the complex ones too: P(1, -2, 5).complexRoots() is 1 − 2i and 1 + 2i.
  Poly.prototype.complexRoots = function () { return rootsOf(this, true); };
  var NO_EXACT_ROOTS = "Cannot find these roots exactly: ";
  // The roots of one factor that cannot be factored, of degree 2 or more, given as its whole numbers. It is taken
  // as a polynomial in a power of the letter, the highest that fits: x^4 − 4x^2 + 1 is one in x^2, and x^3 − 2 is
  // one in x^3. Where that is of degree 1 or 2 its roots are written with roots. Past that they are not.
  function rootsOfPart(list, letter, complex) {
    var step = Number(list.reduce(function (most, c, power) { return c === 0n ? most : gcd(most, BigInt(power)); }, 0n));
    var inner = list.filter(function (c, power) { return power % step === 0; }), real = [], unreal = [], values = [], pairs = [];
    if (inner.length > 3) {
      var unknown = NO_EXACT_ROOTS + inLetter(list, letter) + " cannot be factored, and its roots are not written with roots here. zeros finds them as decimals: zeros(p, -10, 10).";
      // A factor that is never zero adds no real root, whatever its complex ones are.
      if (!complex) { if (realRootCount(list) === 0) { return { real: [], complex: [] }; } throw new Error(unknown); }
      // Where a power of the letter leaves a plain number when it is divided by the factor, every root of the factor
      // is a root of that number: x^5 leaves -1 over x^4 - x^3 + x^2 - x + 1. Each such root is tried in the factor.
      var from = powerLeaving(list), whole = inLetter(list, letter);
      if (!from) { throw new Error(unknown); }
      try {
        var away = rootOf(signOf(from.a) < 0 ? from.a.neg() : from.a, from.n);
        for (var turn = 0; turn < from.n; turn++) {
          var tried = complexOf.polar(away, PI.mul(F(2 * turn + (signOf(from.a) < 0 ? 1 : 0), from.n)));
          if (isNothing(whole.at(tried))) { (tried instanceof Complex ? unreal : real).push(tried); }
        }
      } catch (error) {
        throw new Error(NO_EXACT_ROOTS + "the roots of " + whole + " are not kept exact here. " + error.message);
      }
      if (real.length + unreal.length !== list.length - 1) { throw new Error(unknown); }
      return { real: real, complex: unreal };
    }
    try {
      if (inner.length === 2) {
        values.push(F(-inner[0], inner[1]));
      } else {
        var inside = inner[1] * inner[1] - 4n * inner[2] * inner[0], middle = F(-inner[1]), twice = F(2n * inner[2]);
        if (inside > 0n) {
          var root = rootOf(F(inside));
          values.push(middle.sub(root).div(twice), middle.add(root).div(twice));
        } else {
          // Below zero under the root: the two are a − bi and a + bi.
          var beside = rootOf(F(-inside)).div(twice), size = signOfReal(beside) < 0 ? beside.neg() : beside;
          pairs.push(new Complex(middle.div(twice), size.neg()), new Complex(middle.div(twice), size));
        }
      }
      values.forEach(function (u) {
        var below = signOfReal(u) < 0;
        if (step === 1) { real.push(u); return; }
        if (step % 2) { real.push(rootOf(u, step)); } else if (!below) { real.push(rootOf(u, step).neg(), rootOf(u, step)); }
        if (!complex) { return; }
        // The others stand around a circle, each a step of the full turn from the last.
        var far = rootOf(below ? u.neg() : u, step);
        for (var j = 0; j < step; j++) {
          var z = complexOf.polar(far, PI.mul(F(2 * j + (below ? 1 : 0), step)));
          if (z instanceof Complex) { unreal.push(z); }
        }
      });
      if (complex) {
        pairs.forEach(function (u) {
          if (step === 1) { unreal.push(u); return; }
          if (step === 2) { var w = complexOf.root(u); unreal.push(w.neg(), w); return; }
          var far = rootOf(u.abs(), step), turn = u.arg();
          for (var j = 0; j < step; j++) { unreal.push(complexOf.polar(far, turn.add(PI.mul(2 * j)).div(step))); }
        });
      }
    } catch (error) {
      throw new Error(NO_EXACT_ROOTS + "the roots of " + inLetter(list, letter) + " are not kept exact here. " + error.message);
    }
    // As many real roots as it is counted to have, and with the complex ones as many as its degree.
    if (real.length !== realRootCount(list) || (complex && real.length + unreal.length !== list.length - 1)) { throw new Error("Could not find these roots."); }
    return { real: real, complex: unreal };
  }
  // How many different real roots a polynomial with no repeated factor has (Sturm's count). Take the polynomial,
  // its derivative, and then what is left, with its sign turned, when each is divided by the next. The signs along
  // that row change so many times far to the left and so many far to the right, and the roots are the difference.
  function realRootCount(list) {
    var row = [list.map(function (c) { return F(c); }), list.slice(1).map(function (c, i) { return F(c * BigInt(i + 1)); })];
    while (row[row.length - 1].length > 1) {
      var a = row[row.length - 2].slice(), b = row[row.length - 1];
      while (a.length >= b.length) {
        var times = a[a.length - 1].div(b[b.length - 1]), shift = a.length - b.length;
        for (var k = 0; k < b.length; k++) { a[shift + k] = a[shift + k].sub(times.mul(b[k])); }
        a.pop();
      }
      while (a.length && a[a.length - 1].n === 0n) { a.pop(); }
      if (!a.length) { break; }
      row.push(a.map(function (c) { return c.neg(); }));
    }
    function changes(side) {
      var signs = row.map(function (one) { var sign = signOf(one[one.length - 1]); return side < 0 && (one.length - 1) % 2 ? -sign : sign; });
      return signs.reduce(function (count, sign, i) { return count + (i && sign !== signs[i - 1] ? 1 : 0); }, 0);
    }
    return changes(-1) - changes(1);
  }
  // The least power of the letter, up to the 60th, that leaves a plain number when it is divided by this polynomial.
  function powerLeaving(list) {
    var g = list.map(function (c) { return F(c); }), left = [F(1)];
    for (var n = 1; n <= 60; n++) {
      left = [F(0)].concat(left);
      if (left.length >= g.length) {
        var times = left[left.length - 1].div(g[g.length - 1]);
        for (var k = 0; k < g.length; k++) { left[left.length - g.length + k] = left[left.length - g.length + k].sub(times.mul(g[k])); }
        left.pop();
      }
      if (left.every(function (c, i) { return !i || c.n === 0n; }) && left[0].n !== 0n) { return { n: n, a: left[0] }; }
    }
    return null;
  }
  // A polynomial whose terms all hold one number with a root or π in it, with that number divided out: πx^2 − 4π
  // is x^2 − 4. Any other is handed back as it is.
  function plainOver(p) {
    if (plainNumbers(p) || !termsOf(p).length) { return p; }
    var over = scaledBy(p, F(1).div(termsInOrder(p)[0][0]));
    return plainNumbers(over) ? over : p;
  }
  function rootsOf(poly, complex) {
    poly = plainOver(poly);
    if (!plainNumbers(poly)) {
      // With a root or π among its numbers, a polynomial of degree 1 or 2 is solved as it stands, by the quadratic
      // formula: πr^2 − 50 is zero at 5√(2π)/π and at that below zero. Past degree 2 it is not solved here.
      var all = coefficients(poly, "find the roots of", true);
      if (all.length === 2) { return [all[0].neg().div(all[1])]; }
      if (all.length !== 3) { plainOnly(poly, "find the roots of"); }
      var inside = all[1].mul(all[1]).sub(all[2].mul(all[0]).mul(4)), middle = all[1].neg().div(all[2].mul(2)), side = signAt(inside);
      if (side === 0) { return [middle]; }
      var half = rootOf(side < 0 ? inside.neg() : inside).div(all[2].mul(2));
      if (signAt(half) < 0) { half = half.neg(); }
      return side > 0 ? [middle.sub(half), middle.add(half)] : complex ? [new Complex(middle, half.neg()), new Complex(middle, half)] : [];
    }
    var prim = primitive(poly, "find the roots of"), found = [], others = [];
    if (prim.whole.length === 1) { throw new Error("A number alone has no roots to find."); }
    factorParts(poly, "find the roots of").forEach(function (pair) {
      var list = pair[0];
      if (list.length === 2) { found.push(F(-list[0], list[1])); return; }
      var all = rootsOfPart(list, prim.letter, complex);
      found = found.concat(all.real);
      others = others.concat(all.complex);
    });
    return found.sort(function (a, b) { return a.cmp(b); }).concat(others.sort(acrossThenUp));
  }
  // Complex numbers in one order: from left to right, and at one place from the lower to the upper.
  function acrossThenUp(a, b) { return compared(a.real, b.real) || compared(a.imag, b.imag); }
  function isNothing(value) { var both = complexParts(value); return nothing(both.real) && nothing(both.imag); }
  // Over the real numbers every factor is the letter less a number, or a quadratic that is never zero. Over the
  // complex numbers every factor is the letter less a number. They are written in one order: the factors with a
  // real root from least to greatest, then the quadratics, then the ones with i in them.
  function factoredWide(p, complex) {
    var over = complex ? "complex numbers" : "reals", letters = p.letters();
    if (letters.length > 1) {
      throw new Error('factored("' + (complex ? "complex" : "reals") + '") takes a polynomial in one letter, and this has ' + letters.join(" and ") + ".");
    }
    // A number with a root or π in it that every term holds is set in front, and the rest is factored.
    var inside = plainOver(p);
    if (inside !== p) {
      var rest = factoredWide(inside, complex);
      return new Factored(rest.front.mul(termsInOrder(p)[0][0]), rest.factors);
    }
    var letter = letters[0], found = [], front = p.leading();
    factorParts(p, "factor").forEach(function (pair) {
      var list = pair[0], whole = inLetter(list, letter), roots = [], unknown = "Cannot factor " + whole + " over the " + over + " here: its roots are not written with roots.";
      if (list.length > 2) {
        try {
          var all = rootsOfPart(list, letter, complex);
          roots = all.real.concat(all.complex);
        } catch (error) {
          throw new Error(unknown);
        }
        if (roots.length === list.length - 1) {
          roots.forEach(function (root) { found.push({ what: { letter: letter, root: root }, power: pair[1], rank: root instanceof Complex ? 3 : 1, root: root }); });
          return;
        }
        // Over the reals a quadratic that is never zero stays whole. Any other factor has complex roots in pairs,
        // a − bi and a + bi, and each pair is the quadratic x^2 − 2ax + a^2 + b^2, whose numbers are real:
        // x^4 + 1 is (x^2 − √2x + 1)(x^2 + √2x + 1).
        if (complex || list.length > 3 || roots.length) {
          var every, x = lettered(letter), upper;
          try { every = rootsOfPart(list, letter, true); } catch (error) { throw new Error(unknown); }
          upper = every.complex.filter(function (z) { return signOfReal(z.imag) > 0; });
          if (complex || every.real.length + 2 * upper.length !== list.length - 1) { throw new Error(unknown); }
          every.real.forEach(function (root) { found.push({ what: { letter: letter, root: root }, power: pair[1], rank: 1, root: root }); });
          upper.forEach(function (z) {
            var middle = z.real.mul(-2), end = z.real.mul(z.real).add(z.imag.mul(z.imag));
            found.push({ what: x.pow(2).add(x.mul(middle)).add(end), power: pair[1], rank: 2, root: null, middle: middle, end: end });
          });
          return;
        }
      }
      front = front.div(F(list[list.length - 1]).pow(pair[1]));
      found.push({ what: whole, power: pair[1], rank: list.length > 2 ? 2 : list[0] === 0n ? 0 : 1, root: list.length === 2 ? F(-list[0], list[1]) : null, list: list });
    });
    found.sort(function (a, b) {
      if (a.rank !== b.rank) { return a.rank - b.rank; }
      if (a.rank === 1) { return a.root.cmp(b.root); }
      if (a.rank === 3) { return acrossThenUp(a.root, b.root); }
      if (a.rank === 2) {
        // The quadratics in whole numbers first, and then those with a root in them, by their middle numbers.
        if (!a.list !== !b.list) { return a.list ? -1 : 1; }
        if (!a.list) { return compared(a.middle, b.middle) || compared(a.end, b.end); }
        if (a.list.length !== b.list.length) { return a.list.length - b.list.length; }
        for (var i = a.list.length - 1; i >= 0; i--) { if (a.list[i] !== b.list[i]) { return a.list[i] < b.list[i] ? -1 : 1; } }
      }
      return 0;
    });
    var factors = found.map(function (one) { return [one.what, one.power]; });
    // Tried at more numbers than its degree, which is as good as multiplying it out.
    for (var at = 0; at <= p.degree(); at++) {
      var value = factors.reduce(function (all, pair) {
        return all.mul((pair[0] instanceof Poly ? pair[0].at(at) : F(at).sub(pair[0].root)).pow(pair[1]));
      }, front);
      if (!isNothing(value.sub(p.at(at)))) { throw new Error("Could not factor this."); }
    }
    return new Factored(front, factors);
  }

  /* ---------- one polynomial over another ---------- */

  // A polynomial read as one in a single letter: what multiplies each power of that letter, from the plain part up.
  // Each is a polynomial in the other letters.
  function partsIn(p, letter) {
    var out = [];
    termsOf(p).forEach(function (term) {
      var power = term[1][letter] || 0, rest = {};
      Object.keys(term[1]).forEach(function (name) { if (name !== letter) { rest[name] = term[1][name]; } });
      (out[power] = out[power] || []).push([term[0], rest]);
    });
    for (var i = 0; i < out.length; i++) { out[i] = polyFrom(out[i] || []); }
    return out;
  }
  // The term that comes first when terms are put in order by the power of one letter, then of the next.
  function leadTerm(p, letters) {
    return termsOf(p).reduce(function (best, term) {
      for (var i = 0; i < letters.length; i++) {
        var gap = (term[1][letters[i]] || 0) - (best[1][letters[i]] || 0);
        if (gap) { return gap > 0 ? term : best; }
      }
      return best;
    });
  }
  // One polynomial divided by another where it goes in exactly, and null where it does not.
  function dividedBy(a, b) {
    var letters = a.letters().concat(b.letters()), lead = leadTerm(b, letters), out = [];
    while (termsOf(a).length) {
      var top = leadTerm(a, letters), powers = {};
      for (var i = 0; i < letters.length; i++) {
        var left = (top[1][letters[i]] || 0) - (lead[1][letters[i]] || 0);
        if (left < 0) { return null; }
        if (left) { powers[letters[i]] = left; }
      }
      var piece = [top[0].div(lead[0]), powers];
      out.push(piece);
      a = a.sub(polyFrom([piece]).mul(b));
    }
    return polyFrom(out);
  }
  // The fraction that turns a polynomial's numbers into whole numbers with no factor they all share.
  // With a root or π among them, the numbers are the fractions in front of each of their terms: for 2πx + 4 it is 1/2.
  function wholeScale(p) {
    var all = [];
    termsOf(p).forEach(function (term) {
      all = all.concat(term[0] instanceof F ? [term[0]] : sumTerms(wideOf(term[0]).above).map(function (one) { return one[0]; }));
    });
    var bottom = all.reduce(function (least, c) { return least * c.d / gcd(least, c.d); }, 1n);
    var shared = all.reduce(function (g, c) { return gcd(g, c.n * (bottom / c.d)); }, 0n);
    return F(bottom, shared || 1n);
  }
  // Whether a polynomial begins, as it is written, with a term below zero.
  function leadsBelow(p) { var first = writtenTerms(p)[0]; return !!first && !first.whole && first.size.n < 0n; }
  // The least power of π in any term of any of these polynomials' numbers.
  function leastPi(polys) {
    var low = null;
    polys.forEach(function (p) {
      termsOf(p).forEach(function (term) {
        numberPieces(term[0]).forEach(function (piece) {
          var pi = (piece.things || []).filter(function (x) { return x.base === "π"; })[0], power = pi ? pi.power : F(0);
          low = low === null || power.lt(low) ? power : low;
        });
      });
    });
    return low || F(0);
  }
  // A top and a bottom with a root or π among their numbers, scaled one way, so that the two are written one way
  // only. The bottom's first term is given the number 1. Then whatever a number is divided by goes up to the other
  // side, and a π that every term of both holds is taken out. So C/(2π) and V/(πr^2) come out as they are written,
  // and x/√2 as √2x/2.
  function wideLowest(top, bottom) {
    var lead = F(1).div(termsInOrder(bottom)[0][0]);
    top = scaledBy(top, lead);
    bottom = scaledBy(bottom, lead);
    for (var turn = 0; turn < 20; turn++) {
      var under = null;
      termsOf(top).concat(termsOf(bottom)).forEach(function (term) {
        if (term[0] instanceof Exact && !isOne(term[0].below)) { under = under || term[0].below; }
      });
      if (!under) { break; }
      var by = made(under, oneSum());
      top = scaledBy(top, by);
      bottom = scaledBy(bottom, by);
    }
    var low = leastPi([top, bottom]);
    if (low.n !== 0n) {
      var turned = powerOf(PI, low.neg());
      top = scaledBy(top, turned);
      bottom = scaledBy(bottom, turned);
    }
    return [top, bottom];
  }
  // The greatest polynomial that goes into both, in one letter or several, by Euclid's steps: divide, keep what is
  // left, and go on until nothing is. The steps are taken in one letter, the others standing in what multiplies its
  // powers, and what those share is found the same way with one letter fewer. A number in front means nothing
  // here: 2x + 2 and x + 1 are the same factor.
  function commonFactor(a, b) {
    if (!termsOf(a).length) { return b; }
    if (!termsOf(b).length) { return a; }
    // The letter with the lowest power is the one to take the steps in: the fewest steps, and the least to carry.
    var letter = a.letters().concat(b.letters()).sort().reduce(function (best, name) {
      var most = Math.max(partsIn(a, name).length, partsIn(b, name).length);
      return best && best[1] <= most ? best : [name, most];
    }, null);
    if (!letter) { return polyOf(1); }
    letter = letter[0];
    function shared(p) { return partsIn(p, letter).reduce(function (found, part) { return commonFactor(found, part); }, polyOf(0)); }
    function degree(p) { return partsIn(p, letter).length - 1; }
    var front = commonFactor(shared(a), shared(b)), high = dividedBy(a, shared(a)), low = dividedBy(b, shared(b));
    while (termsOf(low).length) {
      // What is left when high is divided by low, with no fraction made on the way.
      var parts = partsIn(low, letter), left = high;
      while (termsOf(left).length && degree(left) >= parts.length - 1) {
        var mine = partsIn(left, letter), up = {};
        up[letter] = mine.length - parts.length;
        left = left.mul(parts[parts.length - 1]).sub(low.mul(mine[mine.length - 1]).mul(polyFrom([[F(1), up]])));
        // Far past any school problem, what is carried from step to step can grow without end.
        if (termsOf(left).length > 3000) { throw new Error("These two are too large to put in lowest terms here."); }
      }
      high = low;
      low = termsOf(left).length ? dividedBy(left, shared(left)) : left;
      // What is carried is kept small: whole numbers that share nothing, or with a root or π a first term of 1.
      low = termsOf(low).length && !plainNumbers(low) ? scaledBy(low, F(1).div(termsInOrder(low)[0][0])) : low.mul(wholeScale(low));
    }
    return front.mul(high);
  }

  // One polynomial over another, in lowest terms: P(1, 0, -9).div(P(1, 1, -6)) is (x − 3)/(x − 2). What the top and
  // the bottom share is taken out, their numbers are whole with no factor in common, and the bottom's first term is
  // above zero, so it is written one way only. It adds, subtracts, multiplies and divides as a polynomial does.
  function Rational(top, bottom) { this.above = top; this.below = bottom; }
  kind(Rational, true);
  // top over bottom: a number where no letter is left, a polynomial where the bottom comes to 1, and else a Rational.
  function quotientOf(top, bottom) {
    if (!termsOf(bottom).length) { throw new Error("divides by zero"); }
    if (!termsOf(top).length) { return F(0); }
    var shared = commonFactor(top, bottom);
    top = dividedBy(top, shared);
    bottom = dividedBy(bottom, shared);
    // What they share goes into both exactly. If it ever did not, nothing is handed back as if it were in lowest terms.
    if (!top || !bottom) { throw new Error("Could not put this in lowest terms."); }
    if (!plainNumbers(top) || !plainNumbers(bottom)) {
      var pair = wideLowest(top, bottom);
      top = pair[0];
      bottom = pair[1];
    }
    var front = wholeScale(bottom).div(wholeScale(top));
    top = top.mul(wholeScale(top)).mul(F(front.n));
    bottom = bottom.mul(wholeScale(bottom)).mul(F(front.d));
    if (leadsBelow(bottom)) { top = top.neg(); bottom = bottom.neg(); }
    if (!bottom.letters().length) {
      if (!top.letters().length) { return top.constant().div(bottom.constant()); }
      if (bottom.constant().eq(1)) { return top; }
    }
    return new Rational(top, bottom);
  }
  // A number, a polynomial or one of these, as a top and a bottom.
  function splitOf(x) { return x instanceof Rational ? x : { above: polyOf(x), below: polyOf(1) }; }
  Rational.prototype.add = function (o) { o = splitOf(o); return quotientOf(this.above.mul(o.below).add(o.above.mul(this.below)), this.below.mul(o.below)); };
  Rational.prototype.sub = function (o) { o = splitOf(o); return quotientOf(this.above.mul(o.below).sub(o.above.mul(this.below)), this.below.mul(o.below)); };
  Rational.prototype.mul = function (o) { o = splitOf(o); return quotientOf(this.above.mul(o.above), this.below.mul(o.below)); };
  Rational.prototype.div = function (o) { o = splitOf(o); return quotientOf(this.above.mul(o.below), this.below.mul(o.above)); };
  Rational.prototype.neg = function () { return new Rational(this.above.neg(), this.below); };
  Rational.prototype.pow = function (power) {
    if (!Number.isInteger(power) || power < -20 || power > 20) { throw new Error("pow takes a whole number from -20 to 20."); }
    var top = this.above.pow(Math.abs(power)), bottom = this.below.pow(Math.abs(power));
    return power < 0 ? quotientOf(bottom, top) : quotientOf(top, bottom);
  };
  Rational.prototype.top = function () { return this.above; };
  Rational.prototype.bottom = function () { return this.below; };
  // A polynomial is itself over 1, so what a division gives can be asked for its top whether or not anything is left under it.
  Poly.prototype.top = function () { return this; };
  Poly.prototype.bottom = function () { return polyOf(1); };
  Rational.prototype.letters = function () {
    return this.above.letters().concat(this.below.letters()).filter(function (name, i, all) { return all.indexOf(name) === i; }).sort();
  };
  Rational.prototype.eq = function (o) {
    try { o = splitOf(o); return this.above.mul(o.below).eq(o.above.mul(this.below)); } catch (error) { return false; }
  };
  // Its value: .at(3) with one letter, .at({ a: 2, b: 5 }) with several.
  Rational.prototype.at = function (values) {
    var letters = this.letters();
    if (typeof values !== "object" || values === null || isNumber(values) || values instanceof Complex || lettered_(values)) {
      if (letters.length > 1) {
        throw new Error("This has the letters " + letters.join(" and ") + ": give each a value, as .at({ " + letters[0] + ": 2, " + letters[1] + ": 5 }).");
      }
      var one = {};
      one[letters[0]] = values;
      values = one;
    }
    var bottom = this.below.at(values);
    if (isNumber(bottom) && nothing(bottom)) { throw new Error("The bottom, " + this.below + ", is zero there, so it has no value."); }
    return this.above.at(values).div(bottom);
  };
  // Its derivative in its one letter, by the quotient rule, in lowest terms.
  Rational.prototype.derivative = function (letter) {
    var letters = this.letters();
    if (letter === undefined && letters.length > 1) { throw new Error("This has the letters " + letters.join(" and ") + ': say which one to take the derivative in, as .derivative("' + letters[0] + '").'); }
    var name = letter === undefined ? letters[0] : letterName(letter);
    return quotientOf(this.above.derivative(name).mul(this.below).sub(this.above.mul(this.below.derivative(name))), this.below.mul(this.below));
  };
  Rational.prototype.tex = function () { return "\\frac{" + this.above.tex() + "}{" + this.below.tex() + "}"; };
  if (typeof Symbol !== "undefined" && Symbol.toPrimitive) { Rational.prototype[Symbol.toPrimitive] = lettersOnly; }

  // A whole number as it is written, at least so large if that is given.
  function wholeNode(node, least) { return node.t === "num" && !node.decimal && node.v.d === 1n && (least === undefined || node.v.n >= least); }
  // What is added and taken away in a tree, one by one.
  function addedIn(node, out) {
    if (node.t === "+" || node.t === "-") { addedIn(node.a, out); addedIn(node.b, out); } else if (node.t === "neg") { addedIn(node.a, out); } else { out.push(node); }
    return out;
  }
  // Whether a top or a bottom is written simply: whole numbers and letters, either multiplied out with like terms
  // combined, as x^2 - 1, or left as factors that each are, as 2x(x + 1)(x - 1)^2.
  // alone: it has to be one term, with no brackets among its factors.
  // A root or π among the factors is part of the one number, which is written as such a number is: 2\pi r and
  // \sqrt{2}x are, and \sqrt{8}x and 2 \cdot \pi \cdot 3 are not.
  function writtenSimply(node, alone) {
    var plain = [], others = [], seen = {}, numbers = 0, stuff = [], wide = false;
    // A sum of numbers with no letter in it, as the top of \frac{2 + \pi}{x}: written out, in whole numbers.
    if (!alone && !hasLetter(node) && addedIn(node, []).length > 1) {
      try {
        var sum = wideOf(constantOf(node));
        return sumWrittenOut(node) && isOne(sum.below) && sumTerms(sum.above).every(function (term) { return term[0].d === 1n; });
      } catch (error) { return false; }
    }
    (function factors(node) {
      if (node.t === "*") { factors(node.a); factors(node.b); } else if (node.t === "neg") { factors(node.a); } else if (node.t === "num") { plain.push(node); stuff.push(node); } else if (node.t === "sym" || (node.t === "^" && node.a.t === "sym")) { plain.push(node); } else if (!hasLetter(node)) { wide = true; stuff.push(node); } else { others.push(node.t === "^" && wholeNode(node.b, 1n) ? node.a : node); }
    })(node);
    if (alone && others.length) { return false; }
    if (wide) {
      // The one number, with whatever roots and π it holds: a whole number of them, in one term.
      try {
        var number = stuff.reduce(function (all, one) { return all ? { t: "*", a: all, b: one } : one; }, null), value = wideOf(constantOf(number));
        if (!termWrittenOut(number) || !isOne(value.below) || sumTerms(value.above).length !== 1 || sumTerms(value.above)[0][0].d !== 1n) { return false; }
      } catch (error) { return false; }
      plain = plain.filter(function (node) { return node.t !== "num"; });
    }
    // One number at most, not a 1 beside something, and each letter once: 2 × 3x, 1(x + 2) and x × x are not worked out.
    var several = plain.length + others.length > 1;
    var worked = plain.every(function (node) {
      if (node.t === "num") { numbers += 1; return wholeNode(node) && numbers === 1 && !(several && (node.v.n === 1n || node.v.n === -1n)); }
      var letter = node.t === "^" ? node.a : node;
      if ((node.t === "^" && !wholeNode(node.b, 1n)) || seen[letter.v]) { return false; }
      seen[letter.v] = true;
      return true;
    });
    return worked && others.every(function (sum) {
      var terms = addedIn(sum, []);
      try { return terms.every(function (term) { return writtenSimply(term, true); }) && terms.length === writtenTerms(ratioOf(sum).n).length; } catch (error) { return false; }
    });
  }
  // Whether a stated top and bottom with a root or π among their numbers are in lowest terms: they share no factor
  // with a letter in it, their whole numbers share nothing, no π stands in every term of both, and the bottom is
  // not one term with a root in it, which would go up: \frac{\sqrt{2}x}{2y}, and not \frac{x}{\sqrt{2}y}.
  function wideInLowest(top, bottom) {
    var all = writtenTerms(top).concat(writtenTerms(bottom)), under = writtenTerms(bottom);
    if (all.some(function (term) { return term.whole || term.size.d !== 1n; })) { return false; }
    if (all.reduce(function (shared, term) { return gcd(shared, term.size.n); }, 0n) !== 1n) { return false; }
    if (leastPi([top, bottom]).n !== 0n || commonFactor(top, bottom).letters().length) { return false; }
    return !(under.length === 1 && under[0].things.some(function (x) { return x.base !== "π"; }));
  }
  // A stated one is the same when it comes to the same thing and is written as one fraction in lowest terms: a top
  // and a bottom in whole numbers that share no factor, each multiplied out or left in factors. \frac{x - 3}{x - 2},
  // (x - 3)/(x - 2) and \frac{3x + 1}{(x + 1)(x - 1)} are. \frac{2x - 6}{2x - 4} and 1 - \frac{1}{x - 2} are not.
  Rational.prototype.matches = function (text) {
    var tree, stated;
    try { tree = readMath(text); stated = ratioOf(tree); } catch (error) { return false; }
    if (!stated.n.mul(this.below).eq(this.above.mul(stated.d))) { return false; }
    while (tree.t === "neg") { tree = tree.a; }
    if (tree.t === "/" && writtenSimply(tree.a) && writtenSimply(tree.b)) {
      // In lowest terms there is one top and one bottom, but for which of them carries the sign.
      var bottom = ratioOf(tree.b).n;
      if (bottom.eq(this.below) || bottom.eq(this.below.neg())) { return true; }
      // With a root among the numbers the two can be scaled more ways than one: \frac{1}{\sqrt{2}x + 1}.
      return !plainNumbers(bottom) && wideInLowest(ratioOf(tree.a).n, bottom);
    }
    // Over a number alone, it may be written as a polynomial is: \frac{1}{2}x - \frac{1}{2} for \frac{x - 1}{2}.
    return !this.below.letters().length && sameOne(text, this.above.div(this.below));
  };

  /* ---------- what is done with a polynomial: its parts, dividing, repeated roots, turning points, limits ---------- */

  // Whether an exact value is zero.
  function nothing(value) { return value instanceof F ? value.n === 0n : value.eq(F(0)); }
  // A polynomial with no letter left in it is its number.
  function lowered(p) { return p.letters().length ? p : p.constant(); }
  function polyIn(list, letter) {
    return polyFrom(list.map(function (c, power) { var powers = {}; if (power) { powers[letter] = power; } return [c || F(0), powers]; }));
  }

  // --- its parts ---

  // P(4, 0, -2, 7) has degree() 3, leading() 4, constant() 7, coef(1) -2 and termCount() 3, and its name() is
  // "cubic trinomial". With several letters, degree("x") is the highest power of x alone.
  var wholeDegree = Poly.prototype.degree;
  Poly.prototype.degree = function (letter) {
    if (letter === undefined) { return wholeDegree.call(this); }
    var name = letterName(letter);
    return termsOf(this).reduce(function (most, term) { return Math.max(most, term[1][name] || 0); }, 0);
  };
  Poly.prototype.leading = function () {
    var all = coefficients(this, "read the leading coefficient of", true);
    return all.length ? all[all.length - 1] : F(0);
  };
  Poly.prototype.constant = function () { return has(this.terms, "") ? this.terms[""][0] : F(0); };
  Poly.prototype.termCount = function () { return writtenTerms(this).length; };
  var DEGREE_NAMES = { en: ["constant", "linear", "quadratic", "cubic", "quartic", "quintic"], es: ["constante", "lineal", "cuadrático", "cúbico", "cuártico", "quíntico"] };
  var TERM_NAMES = { en: ["", "monomial", "binomial", "trinomial"], es: ["", "monomio", "binomio", "trinomio"] };
  // Its name by degree and by how many terms it has: "cubic trinomial", and in Spanish, name("es"), "trinomio cúbico".
  Poly.prototype.name = function (language) {
    var lang = language === undefined ? "en" : language, degree = this.degree(), count = writtenTerms(this).length;
    if (!has(DEGREE_NAMES, lang)) { throw new Error('name takes "en" or "es": P(4, 0, -2, 7).name("es").'); }
    if (!count) { throw new Error("0 has no degree, so it has no name of this kind."); }
    var terms = TERM_NAMES[lang][count] || (lang === "es" ? "polinomio" : "polynomial"), by = DEGREE_NAMES[lang][degree];
    if (lang === "es") { return terms + " " + (by || "de grado " + degree); }
    return by ? by + " " + terms : terms + " of degree " + degree;
  };

  // --- dividing one by another, with what is left ---

  // Long division in the one letter the two share: what goes in, and what is left, of lower degree than the divisor.
  function divisionOf(p, by, doing) {
    by = polyOf(by);
    var letters = p.letters().concat(by.letters()).filter(function (name, i, all) { return all.indexOf(name) === i; }).sort();
    if (letters.length > 1) {
      throw new Error("Cannot " + doing + " with a remainder in " + letters.join(" and ") + ": that takes one letter. Where one goes into the other exactly, .div() divides in any number of letters.");
    }
    if (!termsOf(by).length) { throw new Error("divides by zero"); }
    var letter = letters[0] || "x", left = coefficients(p, doing).slice(), under = coefficients(by, doing), out = [];
    while (left.length >= under.length) {
      var times = left[left.length - 1].div(under[under.length - 1]), shift = left.length - under.length;
      out[shift] = times;
      for (var i = 0; i < under.length; i++) { left[shift + i] = left[shift + i].sub(times.mul(under[i])); }
      left.pop();
    }
    return { quotient: polyIn(out, letter), remainder: polyIn(left, letter), by: by };
  }
  // P(1, 0, -1, -1).quotient(P(1, -2)) is x^2 + 2x + 3 and .remainder(P(1, -2)) is 5.
  Poly.prototype.quotient = function (by) { return lowered(divisionOf(this, by, "divide").quotient); };
  Poly.prototype.remainder = function (by) { return lowered(divisionOf(this, by, "divide").remainder); };
  // What is left over the divisor, in whole numbers, with the bottom's first term above zero.
  function properParts(remainder, by) {
    var front = wholeScale(by).div(wholeScale(remainder));
    var top = remainder.mul(wholeScale(remainder)).mul(F(front.n)), bottom = by.mul(wholeScale(by)).mul(F(front.d));
    if (termsInOrder(bottom)[0][0].n < 0n) { top = top.neg(); bottom = bottom.neg(); }
    return { top: top, bottom: bottom };
  }
  // The whole of a division written out, as long division leaves it: the quotient, and then what is left over the
  // divisor. P(1, 0, -1, -1).dividedBy(P(1, -2)) is x^2 + 2x + 3 + \frac{5}{x - 2}. Where nothing is left it is the
  // quotient alone, and where nothing goes in it is the fraction alone.
  function Divided(quotient, remainder, by) { this.quotient = quotient; this.remainder = remainder; this.by = by; }
  kind(Divided, true);
  Poly.prototype.dividedBy = function (by) {
    var parts = divisionOf(this, by, "divide");
    if (!termsOf(parts.remainder).length) { return lowered(parts.quotient); }
    if (!termsOf(parts.quotient).length) { return this.div(by); }
    return new Divided(parts.quotient, parts.remainder, parts.by);
  };
  Divided.prototype.tex = function () {
    var parts = properParts(this.remainder, this.by), below = termsInOrder(parts.top)[0][0].n < 0n;
    return this.quotient.tex() + (below ? " - " : " + ") + "\\frac{" + (below ? parts.top.neg() : parts.top).tex() + "}{" + parts.bottom.tex() + "}";
  };
  // A stated one is the same when it comes to the same thing and is written the same way: the quotient's terms, in
  // any order, and one fraction whose top is of lower degree than its bottom. x^2 + 2x + 3 + \frac{5}{x - 2} is, and
  // so is x^2 + 2x + 3 R 5. \frac{x^3 - x - 1}{x - 2} and x^2 + 2x + \frac{3x - 1}{x - 2} are not.
  Divided.prototype.matches = function (text) {
    var said = /^(.*?\S)\s*,?\s+(?:\\text\s*\{\s*)?(?:R|remainder|residuo)(?![A-Za-z])\s*\}?\s*:?\s*(\S.*)$/.exec(String(text).trim());
    if (said && this.quotient.letters().concat(this.by.letters()).indexOf("R") < 0) {
      return samePoly(said[1], this.quotient) && samePoly(said[2], this.remainder);
    }
    var tree, stated, self = this;
    try { tree = readMath(text); stated = ratioOf(tree); } catch (error) { return false; }
    if (!stated.n.mul(this.by).eq(this.quotient.mul(this.by).add(this.remainder).mul(stated.d))) { return false; }
    var plain = 0, fractions = [];
    var fine = addedWith(tree, 1, []).every(function (part) {
      var node = part.node, under;
      try { under = node.t === "/" ? ratioOf(node.b) : null; } catch (error) { return false; }
      if (under && under.n.letters().length) { fractions.push(node); return true; }
      plain += 1;
      return termOf(node) !== null;
    });
    if (!fine || fractions.length !== 1 || plain !== termsOf(this.quotient).length) { return false; }
    var top, bottom;
    try { top = ratioOf(fractions[0].a); bottom = ratioOf(fractions[0].b); } catch (error) { return false; }
    if (!writtenSimply(fractions[0].a) || !writtenSimply(fractions[0].b) || top.n.degree() >= bottom.n.degree()) { return false; }
    // Over the divisor itself, or over what is left of it when the fraction is put in lowest terms.
    var lowest = quotientOf(this.remainder, this.by);
    return proportional(bottom.n, self.by) || (lowest instanceof Rational && proportional(bottom.n, lowest.below));
  };

  // --- roots that repeat ---

  // A polynomial in one letter as parts that have no repeated root, each with how often it is repeated:
  // x^3 − 3x^2 + 4 is x + 1 once and x − 2 twice. They are found from what it shares with its derivative.
  function repeatsIn(p) {
    var slope = p.derivative(), shared = commonFactor(p, slope), out = [];
    if (!shared.letters().length) { return [[p, 1]]; }
    var b = dividedBy(p, shared), c = dividedBy(slope, shared), d = c.sub(b.derivative());
    for (var i = 1; b.letters().length; i++) {
      var a = commonFactor(b, d);
      if (a.letters().length) { out.push([a, i]); }
      b = dividedBy(b, a);
      c = dividedBy(d, a);
      d = c.sub(b.derivative());
    }
    return out;
  }
  // How often a number is a root: P(1, -3, 0, 4).multiplicity(2) is 2, and 0 for a number that is no root. The
  // polynomial and its derivatives are tried there one after another, so a root with a square root in it is counted too.
  Poly.prototype.multiplicity = function (at) {
    var value = at instanceof Complex ? at : exactOf(at, "multiplicity"), p = this;
    coefficients(p, "count a root of");
    if (!termsOf(p).length) { throw new Error("0 is zero everywhere, so no root of it can be counted."); }
    for (var times = 0; nothing(complexParts(p.at(value)).imag) && nothing(complexParts(p.at(value)).real); times++) { p = p.derivative(); }
    return times;
  };

  // --- where it turns ---

  // The sign of an exact number: -1, 0 or 1.
  function signAt(value) { return value instanceof F ? signOf(value) : value.sign(); }
  // Where a polynomial in one letter turns, exactly: turningPoints() are its peaks and valleys as points from left to
  // right, maxima() the peaks, minima() the valleys, and inflections() where it stops bending one way and bends the
  // other. A flat place it passes straight through, as x^3 has at 0, is not a turning point.
  function turnsOf(p, order, doing) {
    var slope = p;
    coefficients(p, doing);
    for (var i = 0; i < order; i++) { slope = slope.derivative(); }
    if (!slope.letters().length) { return []; }
    return slope.roots().map(function (at) {
      var times = slope.multiplicity(at), next = slope;
      for (var i = 0; i < times; i++) { next = next.derivative(); }
      // An even count means it touches zero and goes back: no change of sign there.
      return times % 2 ? { at: at, sign: signAt(next.at(at)), point: new Tuple([at, p.at(at)], false) } : null;
    }).filter(function (found) { return found; });
  }
  function pointsOf(found) { return found.map(function (one) { return one.point; }); }
  Poly.prototype.turningPoints = function () { return pointsOf(turnsOf(this, 1, "find the turning points of")); };
  Poly.prototype.maxima = function () { return pointsOf(turnsOf(this, 1, "find the maxima of").filter(function (one) { return one.sign < 0; })); };
  Poly.prototype.minima = function () { return pointsOf(turnsOf(this, 1, "find the minima of").filter(function (one) { return one.sign > 0; })); };
  Poly.prototype.inflections = function () { return pointsOf(turnsOf(this, 2, "find the inflection points of")); };
  // The vertex of a quadratic, as a point, and the quadratic written around it: P(2, -12, 19).vertex() is (3, 1) and
  // .vertexForm() is 2(x − 3)^2 + 1.
  function vertexOf(p, doing) {
    var all = coefficients(p, doing);
    if (all.length !== 3) { throw new Error(doing.split(" ")[0] === "find" ? "vertex is for a quadratic: degree 2, in one letter." : "vertexForm is for a quadratic: degree 2, in one letter."); }
    var across = all[1].div(all[2].mul(-2));
    return { a: all[2], h: across, k: p.at(across), letter: p.letters()[0] };
  }
  Poly.prototype.vertex = function () { var found = vertexOf(this, "find the vertex of"); return new Tuple([found.h, found.k], false); };
  function Vertex(whole, found) { this.whole = whole; this.found = found; }
  kind(Vertex, true);
  Poly.prototype.vertexForm = function () { return new Vertex(this, vertexOf(this, "write the vertex form of")); };
  Vertex.prototype.tex = function () {
    var found = this.found, tall = found.h.d !== 1n, size = found.a.n < 0n ? found.a.neg() : found.a;
    var inside = found.letter + (found.h.n === 0n ? "" : (found.h.n > 0n ? " - " : " + ") + sizeTex(found.h));
    var square = found.h.n === 0n ? inside + "^2" : (tall ? "\\left(" : "(") + inside + (tall ? "\\right)" : ")") + "^2";
    return (found.a.n < 0n ? "-" : "") + (size.eq(1) ? "" : sizeTex(size)) + square + (found.k.n === 0n ? "" : (found.k.n > 0n ? " + " : " - ") + sizeTex(found.k));
  };
  // A stated one is the same when it comes to the same thing and is written as a square and a number: one number
  // at most times the square of the letter with a number added or taken away, and one number at most beside it.
  // 2(x - 3)^2 + 1 and 1 + 2(x - 3)^2 are. 2x^2 - 12x + 19 and 2(x^2 - 6x) + 19 are not.
  Vertex.prototype.matches = function (text) {
    var tree, stated, letter = this.found.letter, squares = 0, numbers = 0;
    try { tree = readMath(text); stated = ratioOf(tree); } catch (error) { return false; }
    if (stated.d.letters().length || !stated.n.eq(this.whole.mul(stated.d))) { return false; }
    function shifted(node) {
      if (node.t === "sym") { return node.v === letter; }
      return (node.t === "+" || node.t === "-") && node.a.t === "sym" && node.a.v === letter && node.b.t === "num" && node.b.v.n > 0n;
    }
    var fine = addedWith(tree, 1, []).every(function (part) {
      var beside = [], square = null;
      (function factors(node) {
        if (node.t === "*") { factors(node.a); factors(node.b); } else if (node.t === "^" && node.b.t === "num" && node.b.v.eq(2) && shifted(node.a)) { square = square ? { t: "bad" } : node; } else { beside.push(node); }
      })(part.node);
      if (!square) { numbers += 1; return part.node.t === "num" && part.node.v.n !== 0n; }
      squares += 1;
      return square.t !== "bad" && beside.length <= 1 && beside.every(function (node) { return node.t === "num" && !(node.v.d === 1n && absolute(node.v.n) === 1n) && node.v.n !== 0n; });
    });
    return fine && squares === 1 && numbers === (this.found.k.n === 0n ? 0 : 1);
  };

  // --- limits, asymptotes and holes ---

  // A limit that is no number: Unbounded(1) is ∞ and Unbounded(-1) is −∞, and NoLimit is "does not exist", in words.
  function Unbounded(sign) { this.sign = sign; }
  kind(Unbounded, true);
  Unbounded.prototype.tex = function () { return this.sign > 0 ? "\\infty" : "-\\infty"; };
  Unbounded.prototype.matches = function (text) {
    var said = plainMarks(String(text)).replace(/\s+/g, "");
    return said === (this.sign > 0 ? "∞" : "-∞") || (this.sign > 0 && said === "+∞");
  };
  function NoLimit() {}
  kind(NoLimit, false);
  NoLimit.prototype.text = function () { return "does not exist"; };
  NoLimit.prototype.matches = function (text) {
    return /^(?:doesnotexist|dne|noexiste)\.?$/.test(String(text).replace(/\\text\s*\{([^{}]*)\}/g, "$1").replace(/\s+/g, "").toLowerCase());
  };
  // limit(f, 1) is what a polynomial, or one over another, comes near as x comes near 1, exactly. At a hole it is
  // the value the hole leaves out, since the fraction is in lowest terms. limit(f, Infinity) and limit(f, -Infinity)
  // are what it comes near far to the right and far to the left. Where it grows without end the answer is ∞ or −∞,
  // and where the two sides disagree it "does not exist": limit(f, 1, "+") and limit(f, 1, "-") take one side.
  function limit(f, at, side) {
    var said = 'limit takes a polynomial, or one over another, in one letter, and where: limit(P(1, 0, -1).div(P(1, -1)), 1), limit(f, Infinity), limit(f, 2, "+").';
    if (typeof f === "number" || isNumber(f)) { return exactOf(f, "limit"); }
    if ((f instanceof Fn || ((f instanceof Poly || f instanceof Rational) && fnHas(f))) && at !== undefined) { return fnLimit(f, at, side, arguments[3]); }
    if (!(f instanceof Poly || f instanceof Rational) || at === undefined) { throw new Error(said + " For another kind of function, work in decimals."); }
    if (side !== undefined && ["+", "-", "right", "left"].indexOf(side) < 0) { throw new Error('limit takes a side as "+" or "-": limit(f, 2, "+") comes from the right.'); }
    var top = f.top(), bottom = f.bottom();
    plainPair(top, bottom, "take the limit of");
    if (at === Infinity || at === -Infinity) {
      var gap = top.degree() - bottom.degree(), ratio = top.leading().div(bottom.leading());
      if (side !== undefined) { throw new Error("Far out there is one side only: limit(f, Infinity)."); }
      if (gap < 0) { return F(0); }
      if (gap === 0) { return ratio; }
      return new Unbounded(signOf(ratio) * (at < 0 && gap % 2 ? -1 : 1));
    }
    var value = exactOf(at, "limit"), under = bottom.at(value);
    if (!nothing(under)) { return top.at(value).div(under); }
    // In lowest terms the top is not zero here, so it grows without end. Its sign just to the right is the top's
    // sign times the sign of the bottom's first derivative that is not zero, and to the left it turns over for
    // each odd count.
    var times = bottom.multiplicity(value), next = bottom;
    for (var i = 0; i < times; i++) { next = next.derivative(); }
    var right = signAt(top.at(value)) * signAt(next.at(value)), left = times % 2 ? -right : right;
    if (side === "+" || side === "right") { return new Unbounded(right); }
    if (side === "-" || side === "left") { return new Unbounded(left); }
    return left === right ? new Unbounded(right) : new NoLimit();
  }
  // asymptotes(f) are the lines one polynomial over another comes near, as equations: each x = a where its bottom
  // is zero, and then y = b, or the slanted line y = mx + b, that it follows far out.
  function asymptotes(f) {
    if (isNumber(f) || f instanceof Poly) { return []; }
    if (!(f instanceof Rational)) { throw new Error("asymptotes takes one polynomial over another: asymptotes(P(2, 1).div(P(1, -3)))."); }
    plainPair(f.above, f.below, "find the asymptotes of");
    var letter = f.letters()[0], other = letter === "y" ? "x" : "y", gap = f.above.degree() - f.below.degree();
    var lines = f.below.roots().map(function (at) { return new Equation(lettered(letter), polyOf(at)); });
    if (gap <= 1) { lines.push(new Equation(lettered(other), gap < 0 ? polyOf(0) : divisionOf(f.above, f.below, "divide").quotient)); }
    return lines;
  }
  // holes(top, bottom) are the points a fraction's graph leaves out: where top and bottom are both zero and what is
  // left after cancelling has a value. holes(P(1, 0, -1), P(1, -1)) is the point (1, 2).
  function holes(top, bottom) {
    if (!(top instanceof Poly) || !(bottom instanceof Poly) || !bottom.letters().length) {
      throw new Error("holes takes the top and the bottom as they are written, before anything cancels: holes(P(1, 0, -1), P(1, -1)).");
    }
    plainPair(top, bottom, "find the holes of");
    var shared = commonFactor(top, bottom), lowest = quotientOf(top, bottom);
    if (!shared.letters().length) { return []; }
    return shared.roots().filter(function (at) {
      return !(lowest instanceof Rational) || !nothing(lowest.below.at(at));
    }).map(function (at) {
      return new Tuple([at, lowest instanceof F ? lowest : lowest.at(at)], false);
    });
  }

  // --- the rule of a sequence ---

  // nthTerm([2, 10, 30, 68, 130]) is n^3 + n: the polynomial of least degree whose values at n = 1, 2, 3, … are the
  // terms, found from their differences. nthTerm(terms, 0) starts at n = 0. The terms have to show the rule: one
  // more of them than a polynomial of that degree needs, so that the last difference is seen to stay the same.
  function nthTerm(terms, first) {
    if (!Array.isArray(terms) || terms.length < 3) { throw new Error("nthTerm takes the terms of a sequence, three or more: nthTerm([2, 6, 12, 20])."); }
    var start = first === undefined ? F(1) : fractionOf(first, "nthTerm"), row = terms.map(function (term) { return fractionOf(term, "nthTerm"); }), firsts = [];
    while (row.length) {
      firsts.push(row[0]);
      row = row.slice(1).map(function (value, i) { return value.sub(row[i]); });
    }
    while (firsts.length && firsts[firsts.length - 1].n === 0n) { firsts.pop(); }
    if (firsts.length > terms.length - 1) {
      // Not a polynomial rule. Terms that are multiplied by one number each time have a rule with n in a power.
      var grown = fnRuleOf(terms.map(function (term) { return fractionOf(term, "nthTerm"); }), start);
      if (grown) { return grown; }
      throw new Error("nthTerm: these " + terms.length + " terms do not show a polynomial rule. Any " + terms.length + " numbers fit one of degree " + (terms.length - 1) + ", so the differences have to come out the same at least once: give more terms, or another kind of rule. " +
        "They do not show a rule that multiplies by one number each time either, with or without a number added.");
    }
    var steps = P("n").sub(start), out = polyOf(0), choose = polyOf(1);
    firsts.forEach(function (difference, level) {
      out = out.add(choose.mul(difference));
      choose = choose.mul(steps.sub(level)).div(level + 1);
    });
    return out;
  }

  // sigma(f, "i", 1, n) is f added up for i from 1 to n, as a formula: sigma(P("i"), "i", 1, P("n")) is
  // \frac{1}{2}n^2 + \frac{1}{2}n, and with a number at each end it is a number. f is a polynomial in the counting
  // letter, and the other letters can be anywhere in it, under a fraction too, as n is in the terms of a Riemann sum.
  // The sum of the kth powers up to m is a polynomial in m of degree k + 1, found here from its own first values.
  function sigma(f, letter, from, to) {
    var said = 'sigma takes what is added, its counting letter and the two ends: sigma(P("i").pow(2), "i", 1, P("n")).';
    if (f === undefined || letter === undefined || from === undefined || to === undefined) { throw new Error(said); }
    var name = letterName(letter);
    // Terms with a function in them, as 3 times 2^k, and a sum with no last term.
    if (f instanceof Fn || ((f instanceof Poly || f instanceof Rational) && fnHas(f)) || to === Infinity) { return fnSigma(f, name, from, to); }
    if (f instanceof Rational) {
      if (f.below.letters().indexOf(name) >= 0) { throw new Error("sigma adds up a polynomial in " + name + ", and " + f + " has " + name + " under a fraction."); }
      return quotientOf(polyOf(sigma(f.above, name, from, to)), f.below);
    }
    var whole = polyOf(f instanceof Poly ? f : fractionOf(f, "sigma")), parts = [];
    function end(value, which) {
      var made = value instanceof Poly ? value : polyOf(fractionOf(value, "sigma"));
      if (made.letters().indexOf(name) >= 0) { throw new Error("sigma: the " + which + " end cannot have the counting letter " + name + " in it."); }
      if (!made.letters().length && made.constant().d !== 1n) { throw new Error("sigma counts in whole numbers, and its " + which + " end is " + made + "."); }
      return made;
    }
    var low = end(from, "first"), high = end(to, "last");
    if (!low.letters().length && !high.letters().length && high.constant().lt(low.constant().sub(1))) { throw new Error("sigma: the last end, " + high + ", is before the first, " + low + "."); }
    // What multiplies each power of the counting letter.
    Object.keys(whole.terms).forEach(function (key) {
      var term = whole.terms[key], powers = {}, k = term[1][name] || 0;
      Object.keys(term[1]).forEach(function (other) { if (other !== name) { powers[other] = term[1][other]; } });
      parts[k] = (parts[k] || polyOf(0)).add(polyFrom([[term[0], powers]]));
    });
    if (parts.length > 13) { throw new Error("sigma takes powers of " + name + " up to the 12th."); }
    var total = polyOf(0);
    for (var k = 0; k < parts.length; k++) {
      if (!parts[k]) { continue; }
      var sums = [F(0)];
      for (var m = 1; m <= k + 2; m++) { sums.push(sums[m - 1].add(F(m).pow(k))); }
      var upTo = polyOf(nthTerm(sums, 0));
      total = total.add(parts[k].mul(polyOf(upTo.at({ n: high })).sub(polyOf(upTo.at({ n: low.sub(1) })))));
    }
    return lowered(total);
  }

  // --- factorials with a letter in them ---

  // n(n − 1)(n − 2)…, so many factors, for a polynomial n.
  function fallingOf(n, count) {
    var out = polyOf(1);
    for (var i = 0; i < count; i++) { out = out.mul(n.sub(i)); }
    return out;
  }
  function smallCount(r, doing) {
    var count = countOf(r, doing);
    if (count > 40n) { throw new Error(doing + " with a letter takes a count up to 40."); }
    return Number(count);
  }
  // factorial(P("n").add(2)) is (n + 2)!. It is not multiplied out, since it cannot be, and one divides by another:
  // factorial(n.add(2)).div(factorial(n)) is n^2 + 3n + 2, and factorial(n).div(factorial(n.add(1))) is 1/(n + 1).
  function Factorial(of) { this.of = of; }
  ["add", "sub", "mul", "pow", "neg", "at"].forEach(function (name) { Factorial.prototype[name] = function () { big(this); }; });
  Factorial.prototype.tex = function () { return (termsOf(this.of).length > 1 ? "(" + this.of.tex() + ")" : this.of.tex()) + "!"; };
  Factorial.prototype.toString = Factorial.prototype.tex;
  Factorial.prototype.div = function (o) {
    var said = "Cannot divide " + this + " by " + o + ": a factorial with a letter in it divides by another that is a whole number of steps away, as (n + 2)! and n!.";
    if (!(o instanceof Factorial)) { throw new Error(said); }
    var gap = this.of.sub(o.of);
    if (gap.letters().length || gap.constant().d !== 1n || absolute(gap.constant().n) > 40n) { throw new Error(said); }
    var steps = Number(gap.constant().n);
    return steps >= 0 ? lowered(fallingOf(this.of, steps)) : F(1).div(fallingOf(o.of, -steps));
  };

  // --- a polynomial as it is stated ---

  // What is added and taken away in a tree, each with its sign. A bracket with a minus in front stays whole.
  function addedWith(node, sign, out) {
    if (node.t === "+" || node.t === "-") {
      addedWith(node.a, sign, out);
      // What is added or taken away carries no sign of its own: 2x + -3 is not written out.
      var first = node.b;
      while (first.t === "*" || first.t === "/") { first = first.a; }
      if (first.t === "neg" || (first.t === "num" && first.v.n < 0n)) { out.push({ node: { t: "unsigned" }, sign: 1 }); } else { addedWith(node.b, node.t === "+" ? sign : -sign, out); }
    } else if (node.t === "neg" && node.a.t !== "+" && node.a.t !== "-") { addedWith(node.a, -sign, out); } else { out.push({ node: node, sign: sign }); }
    return out;
  }
  // One stated term as its number and its letters, where it is written as one term: one number at most, in front or
  // as a fraction, and each letter once. 3x^2, \frac{2}{3}x, \frac{2x}{3}, x/2, 0.5ab and x are. 2 \cdot 3x, 1x,
  // x \cdot x, \frac{4x}{6} and 2(x + 1) are not: null.
  // With a root or π beside the letters, the number is all that is not a letter, taken together, and it is written
  // as such a number is written alone: 4\pi r^2, \frac{\sqrt{3}}{4}s^2, \frac{4}{3}\pi r^3, \frac{4\pi r^3}{3}, x\sqrt{2},
  // \frac{C}{2\pi} and (2 + \pi)r are. \sqrt{8}x and 2 \cdot 2\pi x are not.
  function hasLetter(node) { return node.t === "sym" || (!!node.a && hasLetter(node.a)) || (!!node.b && typeof node.b === "object" && hasLetter(node.b)); }
  // The fraction in front of a number that is written as one term: 4 for 4π, and 1/2 for √2 over 2.
  function sizeIn(c) { return c instanceof F ? c : sumTerms(wideOf(c).above)[0][0]; }
  function termOf(node) {
    var numbers = [], powers = {}, fine = true, under = null, sign = 1, stuff = [], wide = false;
    function factors(node) {
      if (node.t === "*") { factors(node.a); factors(node.b); return; }
      // A minus in front is read with the first factor: -xy is (−x)·y.
      if (node.t === "neg") { sign = -sign; factors(node.a); return; }
      if (node.t === "num") { numbers.push(node); stuff.push(node); return; }
      // A fraction of two whole numbers, in lowest terms, is one number.
      if (node.t === "/" && wholeNode(node.a) && wholeNode(node.b, 2n)) {
        if (gcd(absolute(node.a.v.n), node.b.v.n) !== 1n) { fine = false; }
        numbers.push({ t: "num", v: node.a.v.div(node.b.v), fraction: true });
        stuff.push(node);
        return;
      }
      var name = node.t === "sym" ? node.v : node.t === "^" && node.a.t === "sym" && wholeNode(node.b, 2n) && node.b.v.n <= 20n ? node.a.v : null;
      if (name === null && !hasLetter(node)) { wide = true; stuff.push(node); return; }
      if (name === null || has(powers, name)) { fine = false; return; }
      powers[name] = node.t === "sym" ? 1 : Number(node.b.v.n);
    }
    // Letters over a number with π in it: \frac{C}{2\pi}.
    var over = node.t === "/" && !wholeNode(node.b, 2n) && !hasLetter(node.b) && hasLetter(node.a);
    if (node.t === "/" && wholeNode(node.b, 2n) && !(wholeNode(node.a))) { under = node.b.v; factors(node.a); } else if (over) { wide = true; factors(node.a); } else { factors(node); }
    if (fine && wide) {
      var top = stuff.reduce(function (all, one) { return all ? { t: "*", a: all, b: one } : one; }, null);
      var whole = under !== null || over ? { t: "/", a: top || { t: "num", v: F(1) }, b: node.b } : top, value;
      try {
        if (!termWrittenOut(whole)) { return null; }
        value = wideOf(constantOf(whole));
      } catch (error) { return null; }
      if (!isOne(value.below)) { return null; }
      // A number of two terms or more beside the letters, in brackets or over one bottom, is as many terms:
      // (2 + \pi)r is 2r + \pi r.
      return { c: narrowed(value.above).mul(sign), powers: powers, pieces: sumTerms(value.above).length };
    }
    var lettersHere = Object.keys(powers).length > 0, number = numbers.length ? numbers[0].v : F(1);
    if (!fine || numbers.length > 1 || number.n === 0n) { return null; }
    if (numbers.length && lettersHere && absolute(number.n) === 1n && number.d === 1n) { return null; }
    // Over a whole number, what is on top is whole and shares nothing with it: \frac{2x}{3}, and not \frac{2x}{4}.
    if (under !== null && (!lettersHere || number.d !== 1n || numbers.some(function (one) { return one.decimal; }) || gcd(absolute(number.n), under.n) !== 1n)) { return null; }
    return { c: (under === null ? number : number.div(under)).mul(sign), powers: powers };
  }
  // The terms of a stated polynomial where it comes to the worked one and is written out: its terms one by one,
  // like terms combined, in any order, or all of them over one whole number. 6x - 5, -5 + 6x, \frac{x}{3} + \frac{5}{3},
  // \frac{1}{3}x + \frac{5}{3}, \frac{x + 5}{3} and 2.5x + 10 are. 2(x - 3)^2 + 1, 2x + 4x and (x + 1)(x + 2) are not: null.
  function statedTerms(text, worked) {
    var tree;
    try { tree = readMath(text); } catch (error) { return null; }
    return termsInTree(tree, worked);
  }
  function termsInTree(tree, worked) {
    var stated;
    try { stated = ratioOf(tree); } catch (error) { return null; }
    if (stated.d.letters().length || !stated.n.eq(worked.mul(stated.d))) { return null; }
    // As many terms as the worked one is written in: 2r + \pi r is two.
    var written = writtenTerms(worked), count = written.length, inner = tree, sign = 1, terms;
    if (written.some(function (term) { return term.whole; })) { return null; }
    while (inner.t === "neg") { inner = inner.a; sign = -sign; }
    if (inner.t === "/" && wholeNode(inner.b, 2n) && (inner.a.t === "+" || inner.a.t === "-")) {
      // One fraction over a whole number, with whole numbers on top that do not all share a factor with it.
      terms = addedWith(inner.a, sign, []).map(function (part) { var term = termOf(part.node); return term && { c: term.c.mul(part.sign), powers: term.powers }; });
      if (terms.length !== count || terms.some(function (term) { return !term || term.pieces > 1 || sizeIn(term.c).d !== 1n; })) { return null; }
      if (terms.reduce(function (shared, term) { return gcd(shared, absolute(sizeIn(term.c).n)); }, inner.b.v.n) !== 1n) { return null; }
      return terms.map(function (term) { return { c: term.c.div(inner.b.v), powers: term.powers }; });
    }
    terms = addedWith(tree, 1, []).map(function (part) { var term = termOf(part.node); return term && { c: term.c.mul(part.sign), powers: term.powers, pieces: term.pieces || 1 }; });
    return terms.every(function (term) { return term; }) && terms.reduce(function (all, term) { return all + term.pieces; }, 0) === count ? terms : null;
  }
  function samePoly(text, worked) {
    if (isNumber(worked)) { return sameOne(text, worked); }
    if (!worked.letters().length) { return sameOne(text, worked.constant()); }
    return statedTerms(text, worked) !== null;
  }
  // A stated factoring is the same when it is written as the same factors: each bracket one of the factors, once,
  // with its power, its terms in any order and either sign in front, and one number at most in front of them all.
  // (x - 2)(x + 2), (2 + x)(x - 2) and -(2 - x)(x + 2) are x^2 - 4 factored, and (3y + 2x)6xy is 6xy(2x + 3y).
  // (x - 2)(x - 2) for (x - 2)^2, 2(x^2 - 4) for 2(x - 2)(x + 2), and x^2 - 4 itself are not. A fraction in front
  // can be written under them all: \frac{n(n - 1)}{2} is \frac{1}{2}n(n - 1). A bracket with a root or i in it,
  // (x - \sqrt{2}) or (x + 2i), is the letter once and a number that is written out.
  function sameFactored(text, worked) {
    var tree, sign = 1, top = null, under = null, numbers = 0, fine = true, seen = worked.factors.map(function () { return 0; }), stuff = [], rooted = false;
    if (!worked.factors.length) { return sameOne(text, worked.front); }
    try { tree = readMath(text); } catch (error) { return false; }
    var wide = worked.factors.filter(function (pair) { return !(pair[0] instanceof Poly); });
    if (!wide.length) {
      // With whole numbers all through, it is also worked out and set beside the polynomial.
      try {
        var stated = ratioOf(tree), whole = worked.factors.reduce(function (product, pair) { return product.mul(pair[0].pow(pair[1])); }, polyOf(worked.front));
        if (stated.d.letters().length || !stated.n.eq(whole.mul(stated.d))) { return false; }
      } catch (error) { return false; }
    }
    // Which factor a bracket is, and whether it is that factor with its signs turned.
    function which(base) {
      var inside = null, found = null;
      try { inside = ratioOf(base); } catch (error) { inside = null; }
      // A number under one term of the bracket, as in x^2 + \frac{1 - \sqrt{5}}{2}x + 1, is read into the bracket.
      if (inside && !inside.d.letters().length && !inside.d.constant().eq(1)) { inside = { n: inside.n.div(inside.d.constant()), d: polyOf(1) }; }
      if (inside && !inside.d.letters().length && inside.d.constant().eq(1) && (base.t === "sym" || termsInTree(base, inside.n) !== null)) {
        worked.factors.forEach(function (pair, at) {
          if (!(pair[0] instanceof Poly)) { return; }
          if (pair[0].eq(inside.n)) { found = { at: at, turned: false }; } else if (pair[0].eq(inside.n.neg())) { found = { at: at, turned: true }; }
        });
      }
      if (found || !wide.length) { return found; }
      // The letter less a number: the letter once, and beside it a number with a root or i in it, written out.
      var letter = wide[0][0].letter, count = 0, turned = false, rest = null, value = F(0);
      try {
        addedWith(base, 1, []).forEach(function (part) {
          if (part.node.t === "sym" && part.node.v === letter) { count += 1; turned = part.sign < 0; return; }
          var one = constantOf(part.node, true);
          value = part.sign < 0 ? value.sub(one) : value.add(one);
          rest = rest ? { t: part.sign < 0 ? "-" : "+", a: rest, b: part.node } : part.sign < 0 ? { t: "neg", a: part.node } : part.node;
        });
        if (count !== 1 || !rest || !letterInPlace(rest, "i", true) || !sumWrittenOut(withoutLetter(rest))) { return null; }
      } catch (error) { return null; }
      // x + c has the root −c, and c − x is x − c with its signs turned.
      var root = turned ? value : value.neg();
      worked.factors.forEach(function (pair, at) {
        if (!(pair[0] instanceof Poly) && isNothing(pair[0].root.sub(root))) { found = { at: at, turned: turned }; }
      });
      return found;
    }
    var inner = tree;
    while (inner.t === "neg") { sign = -sign; inner = inner.a; }
    // One whole number under them all: with the number on top, if there is one, it is the number in front.
    if (inner.t === "/" && wholeNode(inner.b, 2n) && !wholeNode(inner.a)) { under = inner.b.v; inner = inner.a; }
    (function factors(node) {
      if (node.t === "*") { factors(node.a); factors(node.b); return; }
      if (node.t === "neg") { sign = -sign; factors(node.a); return; }
      if (node.t === "num") { numbers += 1; top = node.v; stuff.push(node); if (node.v.d === 1n && absolute(node.v.n) === 1n) { fine = false; } return; }
      // A fraction of two whole numbers, in lowest terms, is one number.
      if (node.t === "/" && wholeNode(node.a) && wholeNode(node.b, 2n)) {
        numbers += 1;
        top = node.a.v.div(node.b.v);
        stuff.push(node);
        if (gcd(node.a.v.n, node.b.v.n) !== 1n || under !== null) { fine = false; }
        return;
      }
      // A root or π, or a sum of numbers in brackets, is part of the number in front: 2\pi r(r + h), (2 + \pi)r.
      if (!hasLetter(node)) { rooted = true; stuff.push(node); return; }
      var power = 1, base = node;
      if (node.t === "^" && wholeNode(node.b, 2n) && node.b.v.n <= 60n) { power = Number(node.b.v.n); base = node.a; }
      var found = which(base);
      // A bracket is one of the factors with its whole power.
      if (!found || power !== worked.factors[found.at][1]) { fine = false; return; }
      if (found.turned && power % 2) { sign = -sign; }
      seen[found.at] += 1;
    })(inner);
    if (!fine || numbers > 1 || !seen.every(function (count) { return count === 1; })) { return false; }
    if (rooted) {
      // The number in front is everything that is no bracket and no letter, taken together and written out.
      try {
        var number = stuff.reduce(function (all, one) { return all ? { t: "*", a: all, b: one } : one; }, null);
        if (under !== null) { number = { t: "/", a: number, b: { t: "num", v: under } }; }
        return termWrittenOut(number) && isNothing(constantOf(number).mul(sign).sub(worked.front));
      } catch (error) { return false; }
    }
    // Over a whole number, the number on top is whole and shares nothing with it: \frac{3n(n - 1)}{2}, and not \frac{2n(n - 1)}{4}.
    if (under !== null && top !== null && (top.d !== 1n || gcd(top.n, under.n) !== 1n)) { return false; }
    return (top === null ? F(1) : top).div(under === null ? F(1) : under).mul(sign).eq(worked.front);
  }
  // .standard() asks for standard form: the terms in the one order they are written here, highest power first.
  function Standard(whole) { this.whole = whole; }
  kind(Standard, true);
  Standard.prototype.tex = function () { return this.whole.tex(); };
  Standard.prototype.matches = function (text) {
    var terms = statedTerms(text, this.whole);
    var said = [];
    (terms || []).forEach(function (term) { for (var i = 0; i < (term.pieces || 1); i++) { said.push(monomial(term.powers)); } });
    return terms !== null && said.join("|") === writtenTerms(this.whole).map(function (term) { return monomial(term.powers); }).join("|");
  };
  Poly.prototype.standard = function () { return this.letters().length ? new Standard(this) : this.constant(); };
  // .anyForm() takes the answer however it is written, as long as it comes to the same thing: 6(n - 2) + 7 for
  // 6n - 5. It is for a problem whose words fix the form, or leave it open.
  function Equal(whole) { this.whole = whole; }
  kind(Equal, true);
  Equal.prototype.tex = function () { return this.whole.tex(); };
  Equal.prototype.matches = function (text) {
    try {
      // A number with a root or π in it is told by its value alone: \frac{5}{\sqrt{74}} for \frac{5\sqrt{74}}{74}.
      if (isNumber(this.whole)) { return nothing(constantOf(readMath(text)).sub(this.whole)); }
      var stated = ratioOf(readMath(text)), mine = splitOf(this.whole);
      return stated.n.mul(mine.below).eq(mine.above.mul(stated.d));
    } catch (error) { return false; }
  };
  Poly.prototype.anyForm = Rational.prototype.anyForm = Surd.prototype.anyForm = Exact.prototype.anyForm = function () { return new Equal(this); };
  // .as(form) hands back a form put together with Sum, Product, Power, Difference and Quotient, once it is seen to
  // come to this polynomial: P(6, -5).as(Sum(Product(6, Difference("n", 2)), 7)) with n for its letter.
  Poly.prototype.as = Rational.prototype.as = function (form) {
    if (!(form instanceof Expr)) { throw new Error('as takes a form put together with Sum, Product, Power, Difference and Quotient: p.as(Sum(Product(6, Difference("n", 2)), 7)).'); }
    var stated, mine = splitOf(this);
    // An i in the form is the number i, unless the polynomial has a letter i of its own.
    if (this instanceof Poly && this.letters().indexOf("i") < 0 && lettersIn(form.node, {}).i) { return sameByValue(this, form); }
    try { stated = ratioOf(form.node); } catch (error) { return sameByValue(this, form); }
    if (!stated.n.mul(mine.below).eq(mine.above.mul(stated.d))) {
      throw new Error(form + " is not " + this + " written another way: it comes to " + quotientOf(stated.n, stated.d) + ".");
    }
    return form;
  };
  // A form with a root or i in it, (x + \sqrt{2})(x - \sqrt{2}) or (x + 3 + 2i)(x + 3 - 2i), is not multiplied out
  // with whole numbers. It is set beside the polynomial by its value, worked out exactly at one whole number more
  // than the higher of the two degrees: two polynomials that agree at that many places are the same one.
  function sameByValue(p, form) {
    var said = "as sets a form with a root or i in it beside a polynomial in one letter, with the letter not under a root or below a fraction: " +
      'P(1, 0, -2).as(Product(Sum("x", root(2)), Difference("x", root(2)))).';
    if (!(p instanceof Poly) || p.letters().length > 1 || p.letters()[0] === "i") { throw new Error(said); }
    var letter = p.letters()[0] || "x";
    if (Object.keys(lettersIn(form.node, {})).some(function (name) { return name !== letter && name !== "i"; })) { throw new Error(said); }
    function degree(part) {
      switch (part.t) {
        case "num": case "pi": return 0;
        case "sym": return part.v === letter ? 1 : 0;
        case "neg": return degree(part.a);
        case "+": case "-": return Math.max(degree(part.a), degree(part.b));
        case "*": return degree(part.a) + degree(part.b);
        case "sqrt": if (degree(part.a)) { throw new Error(said); } return 0;
        case "/": if (degree(part.b)) { throw new Error(said); } return degree(part.a);
        case "^":
          if (!degree(part.a)) { return 0; }
          if (part.b.t !== "num" || part.b.v.d !== 1n || part.b.v.n < 0n || part.b.v.n > 60n) { throw new Error(said); }
          return degree(part.a) * Number(part.b.v.n);
        default: throw new Error(said);
      }
    }
    function put(part, k) {
      if (part.t === "sym") { return part.v === letter ? { t: "num", v: F(k) } : part; }
      var copy = {}, key;
      for (key in part) { copy[key] = part[key] && typeof part[key] === "object" && part[key].t ? put(part[key], k) : part[key]; }
      return copy;
    }
    var places = Math.max(degree(form.node), p.letters().length ? p.degree(letter) : 0), k, mine, theirs;
    for (k = 0; k <= places; k++) {
      mine = p.letters().length ? p.at(k) : p.constant();
      try { theirs = constantOf(put(form.node, k), true); } catch (error) { throw new Error(said); }
      if (!isNothing(theirs.sub(mine))) {
        throw new Error(form + " is not " + p + " written another way: at " + letter + " = " + k + " it comes to " + tex(theirs) + ", and " + p + " to " + tex(mine) + ".");
      }
    }
    return form;
  }
  // Every antiderivative at once: P(3, -4, 5).integral() is x^3 - 2x^2 + 5x + C. The C is stated last, first or
  // anywhere among the terms, and as C, c, K or k.
  function Family(whole, name, letter) { this.whole = whole; this.name = name; this.letter = letter; }
  kind(Family, true);
  Family.prototype.tex = function () {
    if (this.whole instanceof Poly && !termsOf(this.whole).length) { return this.name; }
    // An antiderivative writes the logs it brought in with bars: ln|x| + C.
    var kept = FN_BARS, text;
    FN_BARS = this.bars || null;
    try { text = tex(this.whole); } finally { FN_BARS = kept; }
    return text + " + " + this.name;
  };
  Family.prototype.matches = function (text) {
    if (!(this.whole instanceof Poly) || fnHas(this.whole)) { return fnFamilyMatches(text, this); }
    var tree, mine = this.whole.letters();
    try { tree = readMath(text); } catch (error) { return false; }
    var others = Object.keys(lettersIn(tree, {})).filter(function (name) { return mine.indexOf(name) < 0; });
    return others.length === 1 && ["C", "c", "K", "k"].indexOf(others[0]) >= 0 && statedTerms(text, this.whole.add(lettered(others[0]))) !== null;
  };

  // Several answers at once, such as the two roots of a quadratic. A check gives them as a list, [2, 3], and the
  // order they are stated in does not matter.
  function List(items) { this.items = items; }
  List.prototype.tex = function () { return this.items.map(function (item) { return tex(item); }).join(", "); };
  List.prototype.toString = function () { return this.items.map(String).join(", "); };

  // Whether a value is written as math: it has a letter, a root or π in it.
  function isMath(value) {
    return value instanceof Surd || value instanceof Exact || value instanceof Complex || value instanceof Poly || value instanceof Factored || (value instanceof Answer && value.math) ||
      (value instanceof List && value.items.some(isMath));
  }

  /* ---------- math as it is written ---------- */

  // A stated answer is read the way people write it, in LaTeX or in plain marks: \frac{1}{2} and 1/2, \times and ×,
  // \ge and ≥ and >=, \sqrt{3} and √3. First the marks are made one: each sign gets a single spelling.
  function plainMarks(text) {
    return String(text)
      .replace(/\\(?:text|textrm|mathrm|mathit|operatorname)\s*\{([^{}]*)\}/g, " $1 ")
      .replace(/\\(?:left|right|displaystyle|quad|qquad)(?![A-Za-z])/g, " ").replace(/\\[,;!: ]/g, " ").replace(/\$/g, "")
      .replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").replace(/[−–—]/g, "-")
      .replace(/\\(?:times|cdot|ast)(?![A-Za-z])|[×·∙⋅*]/g, "*").replace(/\\div(?![A-Za-z])/g, "÷")
      .replace(/\\pi(?![A-Za-z])/g, "π").replace(/\\sqrt(?![A-Za-z])/g, "√").replace(/∛/g, "√[3]").replace(/∜/g, "√[4]")
      .replace(/\\infty(?![A-Za-z])|\b(?:infinity|inf)\b/gi, "∞")
      .replace(/\\(?:leq|le)(?![A-Za-z])|<=/g, "≤").replace(/\\(?:geq|ge)(?![A-Za-z])|>=/g, "≥")
      .replace(/\\(?:neq|ne)(?![A-Za-z])|!=/g, "≠").replace(/\\lt(?![A-Za-z])/g, "<").replace(/\\gt(?![A-Za-z])/g, ">")
      .replace(/\\langle(?![A-Za-z])/g, "⟨").replace(/\\rangle(?![A-Za-z])/g, "⟩")
      .replace(/\\\{/g, "⦃").replace(/\\\}/g, "⦄").replace(/\\%/g, "%");
  }

  // Then it is cut into numbers, letters and marks. 1 2/5 is one number, and so are 3/4, 1,250 and 40%.
  // names: names of more than one mark that stand for one thing, such as f(x).
  function mathTokens(text, names) {
    var s = plainMarks(text), out = [], i = 0, m;
    // A function's name with no backslash is the function where something follows it to be the function of, and
    // each way of writing a bar is one bar.
    s = s.replace(/(^|[^\\A-Za-z])(arcsin|arccos|arctan|sin|cos|tan|sec|csc|cot|ln|log|exp)(?=\s*[\s(^|_\d\\{π√]|\s+[A-Za-z])/g, "$1\\$2")
      .replace(/\\(?:lvert|rvert|vert)(?![A-Za-z])/g, "|");
    // Each such name is swapped for one mark of its own first, however it is spaced.
    (names || []).forEach(function (name, at) {
      var spelled = name.replace(/\s+/g, "").split("").map(function (c) { return c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("\\s*");
      s = s.replace(new RegExp(spelled, "g"), String.fromCharCode(0xE000 + at));
    });
    while (i < s.length) {
      var rest = s.slice(i), c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if ((m = /^(\d+) (\d+)\/(\d+)(?![\d\/.])/.exec(rest)) && !/^0+$/.test(m[3])) {
        out.push({ num: F(m[1]).add(F(m[2], m[3])) });
        i += m[0].length;
        continue;
      }
      if ((m = /^(?:(\d{1,3}(?:,\d{3})+(?!\d)|\d+)(\.\d+)?|(\.\d+))/.exec(rest))) {
        var after = (m[2] || m[3] || ".").slice(1);
        var value = F((m[1] || "0").replace(/,/g, "") + after, 10n ** BigInt(after.length)), decimal = after.length > 0;
        i += m[0].length;
        // 3/4 is one number. After a power sign or a root sign the slash divides the whole of it: π^2/2 is half of
        // π squared, and √2/2 is half of the root of 2.
        var under = "^√".indexOf((out[out.length - 1] || {}).mark || "none") >= 0 ? null : /^\/(\d+)(?![\d.])/.exec(s.slice(i));
        if (under && !decimal && !/^0+$/.test(under[1])) { value = value.div(F(under[1])); i += under[0].length; }
        var percent = /^\s?%/.exec(s.slice(i));
        if (percent) { value = value.div(100); i += percent[0].length; }
        out.push({ num: value, decimal: decimal });
        continue;
      }
      if (c >= "\uE000" && c <= "\uF8FF") { out.push({ sym: names[c.charCodeAt(0) - 0xE000].replace(/\s+/g, "") }); i++; continue; }
      // A letter, Latin or Greek, and with a number or a letter below it one name: x, \theta, a_1, a_n, a_{n-1}.
      if ((m = LETTER_FIRST.exec(rest))) { out.push({ sym: letterName(m[0]) }); i += m[0].length; continue; }
      if (c === "\\") {
        m = /^\\([A-Za-z]+)/.exec(rest);
        if (!m) { throw new Error("cannot read " + rest.slice(0, 2)); }
        out.push({ word: m[1] });
        i += m[0].length;
        continue;
      }
      out.push({ mark: c });
      i++;
    }
    return out;
  }

  // And then it is read as a tree: numbers, letters, and what is done with them. Nothing is worked out here, so
  // 2 × (8 + 7) stays a product of 2 and a sum, and can be told from 30.
  // A node is { t: "num", v }, { t: "sym", v }, { t: "pi" }, { t: "sqrt", a } with n for a root other than the
  // square root, { t: "neg", a }, or { t, a, b } with t one of + - * / ^.
  function negated(node) {
    return node.t === "num" ? { t: "num", v: node.v.neg(), decimal: node.decimal } : { t: "neg", a: node };
  }
  var FN_WORDS = { sin: "sin", cos: "cos", tan: "tan", sec: "sec", csc: "csc", cot: "cot", arcsin: "asin", arccos: "acos", arctan: "atan", ln: "ln", log: "log", exp: "exp" };
  function readMath(text, names) {
    var all = mathTokens(text, names), at = 0, bars = 0;
    function peek() { return all[at] || {}; }
    function mark(c) { if (peek().mark === c) { at++; return true; } return false; }
    function need(c) { if (!mark(c)) { throw new Error("cannot read this as math: " + c + " is missing"); } }
    function group() { need("{"); var inside = sum(); need("}"); return inside; }
    function whole(node) { return node.t === "num" && node.v.d === 1n && !node.decimal; }
    function atom() {
      var token = peek(), inside;
      if (token.num !== undefined) { at++; return { t: "num", v: token.num, decimal: token.decimal }; }
      if (token.sym) { at++; return { t: "sym", v: token.sym }; }
      if (token.mark === "π") { at++; return { t: "pi" }; }
      if (token.mark === "√") {
        at++;
        // \sqrt[3]{20}: which root it is stands in square brackets. A square root carries no number.
        var index = null;
        if (mark("[")) {
          index = atom();
          need("]");
          if (!whole(index) || index.v.n < 2n || index.v.n > 60n) { throw new Error("cannot read which root this is"); }
        }
        var under = peek().mark === "{" ? group() : atom();
        return index && index.v.n !== 2n ? { t: "sqrt", a: under, n: Number(index.v.n) } : { t: "sqrt", a: under };
      }
      if (token.word === "frac") {
        at++;
        var top = group(), bottom = group();
        if (whole(top) && whole(bottom) && bottom.v.n !== 0n) { return { t: "num", v: top.v.div(bottom.v), stacked: true }; }
        return { t: "/", a: top, b: bottom };
      }
      if (token.mark === "(") { at++; inside = sum(); need(")"); return inside; }
      if (token.mark === "{") { return group(); }
      if (token.word && has(FN_WORDS, token.word)) { at++; return called(FN_WORDS[token.word]); }
      // |x + 2|: a bar opens what the next bar closes.
      if (token.mark === "|" && !bars) { at++; bars += 1; inside = sum(); bars -= 1; need("|"); return { t: "abs", a: inside }; }
      throw new Error("cannot read this as math");
    }
    // A function and what it is of: \sin x, \sin 3x, \sin(x + 1), \sin^2 x, \ln|x|, \log_3 5. With no bracket it
    // is of what is written next with no sign between, up to the next function or bracket.
    function called(name) {
      var power = null, base = null, of;
      function small() { return peek().mark === "{" ? group() : atom(); }
      if (name === "log" && mark("_")) { base = small(); }
      if (mark("^")) { power = peek().mark === "{" ? group() : mark("-") ? negated(atom()) : atom(); }
      if (name === "log" && !base && mark("_")) { base = small(); }
      if (peek().mark === "(") {
        at++; of = sum(); need(")");
      } else if (peek().mark === "|") {
        of = atom();
      } else {
        of = power_();
        while (peek().num !== undefined || !!peek().sym || peek().word === "frac" || "π√{".indexOf(peek().mark || "none") >= 0) { of = { t: "*", a: of, b: power_() }; }
      }
      var made = { t: "fn", f: name, a: of };
      if (base) { made.base = base; }
      if (!power) { return made; }
      // \sin^{-1} x is the angle whose sine is x.
      if (power.t === "num" && power.v.eq(-1) && ["sin", "cos", "tan"].indexOf(name) >= 0) { made.f = "a" + name; return made; }
      return { t: "^", a: made, b: power };
    }
    function power_() { return power(); }
    function power() {
      var base = atom();
      if (!mark("^")) { return base; }
      var exponent = peek().mark === "{" ? group() : mark("-") ? negated(atom()) : atom();
      return { t: "^", a: base, b: exponent };
    }
    function unary() {
      if (mark("-")) { return negated(unary()); }
      if (mark("+")) { return unary(); }
      return power();
    }
    function startsOne() {
      var token = peek();
      return token.num !== undefined || !!token.sym || token.word === "frac" || "(π√{".indexOf(token.mark || "none") >= 0 ||
        (!!token.word && has(FN_WORDS, token.word)) || (token.mark === "|" && !bars);
    }
    function product() {
      var left = unary();
      for (;;) {
        if (mark("*")) { left = { t: "*", a: left, b: unary() }; continue; }
        if (mark("÷") || mark("/")) { left = { t: "/", a: left, b: unary() }; continue; }
        if (!startsOne()) { return left; }
        var right = power();
        // 1\frac{2}{5} is a mixed number: one and two fifths.
        if (whole(left) && right.t === "num" && right.stacked && right.v.n > 0n && right.v.n < right.v.d) {
          left = { t: "num", v: left.v.n < 0n ? left.v.sub(right.v) : left.v.add(right.v) };
        } else {
          left = { t: "*", a: left, b: right };
        }
      }
    }
    function sum() {
      var left = product();
      for (;;) {
        if (mark("+")) { left = { t: "+", a: left, b: product() }; } else if (mark("-")) { left = { t: "-", a: left, b: product() }; } else { return left; }
      }
    }
    var tree = sum();
    if (at < all.length) { throw new Error("cannot read all of this as math"); }
    return tree;
  }

  // What a tree with no letter in it comes to, exactly: a fraction, or a number with roots or π in it.
  // withI: the letter i is the imaginary unit, so the tree may come to a complex number. Under a root it may not.
  function constantOf(node, withI) {
    var a, b;
    switch (node.t) {
      case "num": return node.v;
      case "pi": return PI;
      case "sqrt": return rootOf(constantOf(node.a), node.n);
      case "neg": return constantOf(node.a, withI).neg();
      case "+": return constantOf(node.a, withI).add(constantOf(node.b, withI));
      case "-": return constantOf(node.a, withI).sub(constantOf(node.b, withI));
      case "*": return constantOf(node.a, withI).mul(constantOf(node.b, withI));
      case "/": return constantOf(node.a, withI).div(constantOf(node.b, withI));
      case "^":
        a = constantOf(node.a, withI);
        b = constantOf(node.b);
        if (!(b instanceof F)) { throw new Error("a power that is not a fraction"); }
        return a.pow(b);
      case "sym":
        if (withI && node.v === "i") { return I; }
        throw new Error("a letter where a number goes");
      default: throw new Error("a letter where a number goes");
    }
  }
  // A tree of letters and numbers as one polynomial over another, so that 48 ÷ n = 6 can be set beside 6n = 48.
  function ratioOf(node) {
    var a, b, one = polyOf(1);
    switch (node.t) {
      case "num": return { n: polyOf(node.v), d: one };
      case "sym": return { n: lettered(node.v), d: one };
      // π, and a root with no letter under it, are numbers beside the letters.
      case "pi": return { n: polyOf(PI), d: one };
      case "sqrt": return { n: polyOf(constantOf(node)), d: one };
      case "neg": a = ratioOf(node.a); return { n: a.n.neg(), d: a.d };
      case "+": a = ratioOf(node.a); b = ratioOf(node.b); return { n: a.n.mul(b.d).add(b.n.mul(a.d)), d: a.d.mul(b.d) };
      case "-": a = ratioOf(node.a); b = ratioOf(node.b); return { n: a.n.mul(b.d).sub(b.n.mul(a.d)), d: a.d.mul(b.d) };
      case "*": a = ratioOf(node.a); b = ratioOf(node.b); return { n: a.n.mul(b.n), d: a.d.mul(b.d) };
      case "/":
        a = ratioOf(node.a);
        b = ratioOf(node.b);
        if (!termsOf(b.n).length) { throw new Error("divides by zero"); }
        return { n: a.n.mul(b.d), d: a.d.mul(b.n) };
      case "^":
        var power = constantOf(node.b);
        if (!(power instanceof F) || power.d !== 1n || power.n > 20n || power.n < -20n) {
          // A number to such a power is a number still: 2^{1/2}.
          try { return { n: polyOf(constantOf(node)), d: one }; } catch (error) { throw new Error("a power that is not a small whole number"); }
        }
        a = ratioOf(node.a);
        var up = Number(power.n < 0n ? -power.n : power.n);
        if (power.n < 0n && !termsOf(a.n).length) { throw new Error("divides by zero"); }
        return power.n < 0n ? { n: a.d.pow(up), d: a.n.pow(up) } : { n: a.n.pow(up), d: a.d.pow(up) };
      default: throw new Error("something other than letters and numbers");
    }
  }
  // A tree in one spelling, so that two can be told the same: what is added may be added in any order, and what is
  // multiplied may be multiplied in any order. Numbers are told by their value: 0.5 is 1/2.
  function shapeOf(node) {
    function terms(node, sign, out) {
      if (node.t === "+") { terms(node.a, sign, out); terms(node.b, sign, out); } else if (node.t === "-") { terms(node.a, sign, out); terms(node.b, -sign, out); } else if (node.t === "neg") { terms(node.a, -sign, out); } else if (node.t === "num") { out.push("#" + (sign < 0 ? node.v.neg() : node.v)); } else { out.push((sign < 0 ? "-" : "") + shapeOf(node)); }
      return out;
    }
    function factors(node, out) {
      if (node.t === "*") { factors(node.a, out); factors(node.b, out); } else { out.push(shapeOf(node)); }
      return out;
    }
    switch (node.t) {
      case "num": return "#" + node.v;
      case "sym": return node.v;
      case "pi": return "π";
      case "sqrt": return "(√" + (node.n || "") + " " + shapeOf(node.a) + ")";
      case "+": case "-": case "neg":
        var all = terms(node, 1, []).sort();
        return all.length === 1 ? all[0] : "(+ " + all.join(" ") + ")";
      case "*": return "(* " + factors(node, []).sort().join(" ") + ")";
      case "/": return "(/ " + shapeOf(node.a) + " " + shapeOf(node.b) + ")";
      case "^": return "(^ " + shapeOf(node.a) + " " + shapeOf(node.b) + ")";
      default: throw new Error("cannot tell what this is");
    }
  }
  // A tree written as LaTeX. inside: what it stands in, where that calls for brackets: a product "*", what divides
  // "/", the base of a power "^", what is taken away "-", what is added on "+".
  // Whether a factor is written next to the one before it with no sign between: one with a letter, π or a root in
  // it that does not begin with a number.
  function besideNode(node) {
    function numberFirst(part) {
      return part.t === "num" || part.t === "neg" || ((part.t === "*" || part.t === "/" || part.t === "^") && numberFirst(part.a));
    }
    function lettered(part) {
      return part.t === "sym" || part.t === "pi" || part.t === "sqrt" || (!!part.a && lettered(part.a)) || (!!part.b && typeof part.b === "object" && lettered(part.b));
    }
    return lettered(node) && !numberFirst(node);
  }
  function nodeTex(node, inside) {
    var text;
    function wrap(needs) { return needs ? "(" + text + ")" : text; }
    switch (node.t) {
      case "num":
        text = tex(node.v, node.decimal ? "decimal" : undefined);
        return wrap(node.v.n < 0n && !!inside);
      case "sym": return node.v;
      case "pi": return "\\pi";
      case "sqrt": return "\\sqrt" + (node.n ? "[" + node.n + "]" : "") + "{" + nodeTex(node.a) + "}";
      case "neg": text = "-" + nodeTex(node.a, "*"); return wrap(!!inside);
      case "+": text = nodeTex(node.a) + " + " + nodeTex(node.b, "+"); return wrap(!!inside && inside !== "+");
      case "-": text = nodeTex(node.a) + " - " + nodeTex(node.b, "-"); return wrap(!!inside && inside !== "+");
      case "*":
        // A letter or a bracket with a letter in it is written next to what multiplies it: 3(x + 2)^{2} and 2x, where
        // two numbers keep their sign, 3 \\times 4.
        // After \pi a letter needs a space, or the two read as one name: \pi x^{2}.
        var left = nodeTex(node.a, "*"), right = nodeTex(node.b, "*");
        text = left + (!besideNode(node.b) ? " \\times " : /\\[A-Za-z]+$/.test(left) && /^[A-Za-z]/.test(right) ? " " : "") + right;
        return wrap(inside === "/" || inside === "^");
      case "/": text = nodeTex(node.a, "*") + " \\div " + nodeTex(node.b, "/"); return wrap(inside === "/" || inside === "^");
      case "^": text = nodeTex(node.a, "^") + "^{" + nodeTex(node.b) + "}"; return wrap(inside === "^");
      default: throw new Error("cannot write this");
    }
  }

  // A number however it is written, exactly: 3/4, 0.75, 75%, \frac{3}{4}, 7.5 \times 10^{-1}. Null for anything else,
  // and for a sum or a product that only comes to a number: 1 + 2 is not the number 3 written down.
  function readValue(text) {
    var read;
    try { read = readNumber(text); } catch (error) { return null; }
    if (read) { return read.value; }
    try { var node = readMath(text); return node.t === "num" ? node.v : null; } catch (error) { return null; }
  }
  // The same, and a number with roots or π in it as well: 2\sqrt{3}, \frac{\pi}{2}, 1 + √5, \sqrt{2} + \sqrt[3]{5}.
  function readExact(text) {
    var value = readValue(text);
    if (value !== null) { return value; }
    try { value = constantOf(readMath(text)); } catch (error) { return null; }
    return value instanceof Surd || value instanceof Exact ? value : null;
  }

  // Text cut at its commas, leaving alone the commas inside brackets of any kind.
  // careful: 1,250 is one number, not two.
  function splitTop(text, careful) {
    var out = [], deep = 0, from = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if ("([{⟨⦃".indexOf(c) >= 0) { deep += 1; } else if (")]}⟩⦄".indexOf(c) >= 0) { deep -= 1; } else if (c === "," && deep === 0) {
        if (careful && /\d$/.test(text.slice(0, i)) && /^\d{3}(?!\d)/.test(text.slice(i + 1))) { continue; }
        out.push(text.slice(from, i).trim());
        from = i + 1;
      }
    }
    return out.concat([text.slice(from).trim()]);
  }
  // What stands between a pair of brackets that holds all of the text, or null when no such pair does.
  // pairs: the brackets that will do, each opener followed by its closer: "()" or "⟨⟩<>()".
  function unwrapped(text, pairs) {
    var s = plainMarks(text).trim();
    for (var p = 0; p < pairs.length; p += 2) {
      if (s.length < 2 || s[0] !== pairs[p] || s[s.length - 1] !== pairs[p + 1]) { continue; }
      // The first bracket has to close at the very end: (1, 2), (3, 4) is two things, not one.
      var deep = 0, closedEarly = false;
      for (var i = 0; i < s.length - 1; i++) {
        if (s[i] === pairs[p]) { deep += 1; } else if (s[i] === pairs[p + 1]) { deep -= 1; }
        if (deep === 0) { closedEarly = true; break; }
      }
      if (!closedEarly) { return s.slice(1, -1).trim(); }
    }
    return null;
  }
  // Two answers stated as one, with ± between their parts, are the two: 1 \pm 2i is 1 + 2i and 1 - 2i, and \pm 3
  // is 3 and -3.
  var EITHER = /\\pm(?![a-zA-Z])|±/g;
  function eitherSign(parts) {
    var out = [];
    parts.forEach(function (part) {
      var marks = part.match(EITHER);
      if (!marks || marks.length !== 1) { out.push(part); return; }
      out.push(part.replace(EITHER, "+").replace(/(^|[{(])\s*\+/, "$1"), part.replace(EITHER, "-"));
    });
    return out;
  }
  // Whether the things stated between commas are these items: each in its place, or in any order.
  function sameItems(inside, items, inOrder, form) {
    var cuts = [splitTop(inside, true), splitTop(inside, false)];
    return cuts.some(function (parts, n) {
      if (n === 1 && parts.length === cuts[0].length) { return false; }   // the same cut as before
      if (parts.length === 1 && parts[0] === "") { parts = []; }
      if (!inOrder && parts.length < items.length) { parts = eitherSign(parts); }
      if (parts.length !== items.length) { return false; }
      if (inOrder) { return parts.every(function (part, i) { return sameOne(part, items[i], form); }); }
      var left = items.slice();
      return parts.every(function (part) {
        for (var i = 0; i < left.length; i++) {
          if (sameOne(part, left[i], form)) { left.splice(i, 1); return true; }
        }
        return false;
      });
    });
  }

  /* ---------- answers with a structure ---------- */

  // An answer that is more than one number or one expression: a point, a set, an interval, an equation, a time of
  // day. A check builds one by name, Point(1, 2) or SetOf([1, 2, 3]). Each knows how it is written, and reads a
  // stated answer in any of the usual ways of writing it, so the pack states the answer the way the key should print
  // it and the check says whether it is the right one. math: whether it is typeset (show_as = "math") or is words.
  function Answer() {}
  // Each kind writes itself one of two ways: tex() where it is math, text() where it is words.
  Answer.prototype.tex = function () { return "\\text{" + escapeTex(this.text()) + "}"; };
  Answer.prototype.text = function () { return this.tex(); };
  Answer.prototype.toString = function () { return this.math ? this.tex() : this.text(); };
  function kind(Maker, math) {
    Maker.prototype = Object.create(Answer.prototype);
    Maker.prototype.constructor = Maker;
    Maker.prototype.math = math;
  }
  // What a helper was handed: one list, or the things themselves.
  function listOf(args) {
    var given = Array.prototype.slice.call(args);
    return given.length === 1 && Array.isArray(given[0]) ? Array.prototype.slice.call(given[0]) : given;
  }
  // One thing inside an answer, judged as an answer is: an exact number, words or math.
  function itemOf(value, what) {
    var judged = judge(value);
    if (judged.error) { throw new Error(what + ": " + judged.error.replace(/^The answer /, "")); }
    if (judged.value instanceof List) { throw new Error(what + " takes one thing in each place, not a list."); }
    return judged.value;
  }
  // A number where one is needed, exactly: a fraction, or a number with roots or π in it.
  function exactOf(value, what) {
    if (isNumber(value)) { return value; }
    if (typeof value === "string") {
      var read = readExact(value);
      if (read === null) { throw new Error(what + ' takes a number, and "' + value + '" is not one.'); }
      return read;
    }
    if (value instanceof Complex) { throw new Error(what + " takes a real number, and " + value + " is complex. Take a part of it: z.re(), z.im() or z.abs()."); }
    var judged = judge(value);
    if (judged.error || !isNumber(judged.value)) {
      throw new Error(what + " takes a number" + (judged.error ? ": " + judged.error.replace(/^The answer /, "") : "."));
    }
    return judged.value;
  }
  function fractionOf(value, what) {
    var exact = exactOf(value, what);
    if (!(exact instanceof F)) { throw new Error(what + " takes a whole number or a fraction, not " + exact + "."); }
    return exact;
  }
  function wholeOf(value, what) {
    var exact = fractionOf(value, what);
    if (exact.d !== 1n) { throw new Error(what + " takes a whole number, not " + exact + "."); }
    if (exact.n > 9007199254740991n || exact.n < -9007199254740991n) { throw new Error(what + ": " + exact + " is too large."); }
    return Number(exact.n);
  }
  // A number near enough for putting things in order, when two roots cannot be set side by side exactly.
  function approx(x) {
    if (x instanceof Exact) {
      // 25 digits are far more than a plain decimal holds, and a bottom is seldom that near zero. Large terms that
      // all but cancel leave fewer true digits than were taken, so more are taken until the two bounds are one decimal.
      for (var digits = 25; ; digits *= 2) {
        try {
          var bounds = boundsOf(x, digits), width = bounds[1] - bounds[0], size = bounds[1] < 0n ? -bounds[0] : bounds[1];
          if (width * 100000000000000000n <= size || digits >= 800) { return Number((bounds[0] + bounds[1]) / 2n + "e-" + digits); }
        } catch (error) {
          if (error.message !== TOO_CLOSE || digits >= 800) { throw error; }
        }
      }
    }
    if (x instanceof Surd) {
      var whole = x.a.toNumber(), part = x.b.toNumber() * (x.unit === "pi" ? Math.PI : Math.sqrt(Number(x.unit)));
      // Parts on the two sides of zero cancel, and a plain decimal keeps few true digits of what is left over, as of
      // 1,000,000√2 less 1,414,213. Then it is taken from bounds, like any other.
      return whole * part < 0 || !isFinite(whole + part) ? approx(wideOf(x)) : whole + part;
    }
    return x.toNumber();
  }
  function compared(a, b) {
    try { return a.cmp(b); } catch (error) { var gap = approx(a) - approx(b); return gap < 0 ? -1 : gap > 0 ? 1 : 0; }
  }
  function isNumber(x) { return x instanceof F || x instanceof Surd || x instanceof Exact; }

  // --- a point and a vector ---

  // Point(1, 2) is (1, 2) and Vector(4, 1) is ⟨4, 1⟩: numbers in order. A stated (0.5, 3), (1/2, 3) and
  // \left(\frac{1}{2}, 3\right) are all the point (1/2, 3), and (3, 1/2) is another point.
  function Tuple(items, vector) { this.items = items; this.vector = vector; }
  kind(Tuple, true);
  Tuple.prototype.tex = function () {
    var inside = this.items.map(function (item) { return tex(item); }).join(", ");
    if (this.vector) { return "\\langle " + inside + " \\rangle"; }
    // Brackets as tall as what is inside them, where a fraction is.
    return inside.indexOf("\\frac") < 0 ? "(" + inside + ")" : "\\left(" + inside + "\\right)";
  };
  Tuple.prototype.matches = function (text, form) {
    var inside = unwrapped(text, this.vector ? "⟨⟩<>()" : "()");
    return inside !== null && sameItems(inside, this.items, true, form);
  };
  ["x", "y", "z"].forEach(function (name, at) {
    Object.defineProperty(Tuple.prototype, name, { get: function () { return this.items[at]; } });
  });
  function tupleOf(args, vector, name) {
    var given = listOf(args);
    if (given.length < 2 || given.length > 4) { throw new Error(name + " takes two to four numbers, as " + name + "(3, 4)."); }
    return new Tuple(given.map(function (item) { return itemOf(item, name); }), vector);
  }
  function Point() { return tupleOf(arguments, false, "Point"); }
  function Vector() { return tupleOf(arguments, true, "Vector"); }
  function other(tuple, o, doing) {
    if (!(o instanceof Tuple) || o.items.length !== tuple.items.length) { throw new Error(doing + " takes another of the same kind and length."); }
    return o;
  }
  function eachWith(tuple, o, doing, work) {
    other(tuple, o, doing);
    return tuple.items.map(function (item, i) {
      if (!isNumber(item) || !isNumber(o.items[i])) { throw new Error(doing + " takes numbers."); }
      return work(item, o.items[i]);
    });
  }
  // How far one point is from another, exactly: 5, or 2√5.
  Tuple.prototype.distance = function (o) {
    var total = eachWith(this, o, "distance", function (a, b) { return a.sub(b).mul(a.sub(b)); }).reduce(function (a, b) { return a.add(b); });
    if (!(total instanceof F)) { throw new Error("distance takes whole numbers and fractions."); }
    return rootOf(total);
  };
  Tuple.prototype.midpoint = function (o) {
    return new Tuple(eachWith(this, o, "midpoint", function (a, b) { return a.add(b).div(2); }), false);
  };
  Tuple.prototype.slope = function (o) {
    var gaps = eachWith(this, o, "slope", function (a, b) { return b.sub(a); });
    if (gaps.length !== 2) { throw new Error("slope takes two points on a plane."); }
    if (compared(gaps[0], F(0)) === 0) { throw new Error("The line through these points goes straight up, so it has no slope."); }
    return gaps[1].div(gaps[0]);
  };
  Tuple.prototype.add = function (o) { return new Tuple(eachWith(this, o, "add", function (a, b) { return a.add(b); }), this.vector); };
  Tuple.prototype.sub = function (o) { return new Tuple(eachWith(this, o, "sub", function (a, b) { return a.sub(b); }), this.vector); };
  Tuple.prototype.times = function (by) {
    var size = exactOf(by, "times");
    return new Tuple(this.items.map(function (item) { return item.mul(size); }), this.vector);
  };
  Tuple.prototype.dot = function (o) {
    return eachWith(this, o, "dot", function (a, b) { return a.mul(b); }).reduce(function (a, b) { return a.add(b); });
  };
  Tuple.prototype.length = function () {
    var total = this.dot(this);
    if (!(total instanceof F)) { throw new Error("length takes whole numbers and fractions."); }
    return rootOf(total);
  };

  // --- a set ---

  // SetOf([1, 2, 3]) is {1, 2, 3}: things in no order, each once. A stated \{3, 1, 2\} is the same set. Its things
  // can be numbers, words, points and other sets, and a set of none is ∅.
  function keyOf(item) {
    if (typeof item === "string") { return "s:" + asRead(item); }
    return item instanceof F ? "n:" + item : "m:" + texKey(item.tex ? item.tex() : String(item));
  }
  function inOrder(items) {
    return items.slice().sort(function (a, b) {
      if (isNumber(a) && isNumber(b)) { return compared(a, b); }
      if (isNumber(a) !== isNumber(b)) { return isNumber(a) ? -1 : 1; }
      return keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0;
    });
  }
  function Sett(items) {
    var seen = {};
    this.items = inOrder(items.filter(function (item) {
      var key = keyOf(item);
      if (seen[key]) { return false; }
      seen[key] = true;
      return true;
    }));
  }
  kind(Sett, true);
  Sett.prototype.tex = function () {
    return this.items.length ? "\\{" + this.items.map(function (item) { return tex(item); }).join(", ") + "\\}" : "\\varnothing";
  };
  // In math a brace is written \{, since a bare one groups and does not print. In text it is written as it is.
  Sett.prototype.matches = function (text, form) {
    var s = plainMarks(text).trim(), braces = form === "math" ? "⦃⦄" : "⦃⦄{}";
    if (/^(?:∅|\\varnothing|\\emptyset)$/.test(s)) { return this.items.length === 0; }
    var inside = unwrapped(s, braces);
    return inside !== null && (inside === "" ? this.items.length === 0 : sameItems(inside, this.items, false, form));
  };
  function SetOf() {
    var given = arguments.length === 1 && arguments[0] instanceof Sett ? arguments[0].items : listOf(arguments);
    return new Sett(given.map(function (item) { return itemOf(item, "SetOf"); }));
  }
  function settOf(o) { return o instanceof Sett ? o : SetOf(o); }
  Object.defineProperty(Sett.prototype, "size", { get: function () { return this.items.length; } });
  Sett.prototype.list = function () { return this.items.slice(); };
  Sett.prototype.has = function (item) { var key = keyOf(itemOf(item, "has")); return this.items.some(function (mine) { return keyOf(mine) === key; }); };
  Sett.prototype.union = function (o) { return new Sett(this.items.concat(settOf(o).items)); };
  Sett.prototype.intersect = function (o) { o = settOf(o); return new Sett(this.items.filter(function (item) { return o.has(item); })); };
  Sett.prototype.minus = function (o) { o = settOf(o); return new Sett(this.items.filter(function (item) { return !o.has(item); })); };
  // Every set that can be made from its things, the set of none among them.
  Sett.prototype.subsets = function () {
    var items = this.items, out = [];
    if (items.length > 10) { throw new Error("subsets takes a set of ten things or fewer."); }
    for (var pick = 0; pick < (1 << items.length); pick++) {
      out.push(new Sett(items.filter(function (item, i) { return pick & (1 << i); })));
    }
    return new Sett(out);
  };

  // --- an interval, and what solves an inequality ---

  // Interval(3, 5, "[)") is the numbers from 3 up to but not 5. Its ends are closed "[" "]" or open "(" ")", and
  // Infinity stands for no end. Intervals join with .or() and meet with .and(), and .except(5) takes one number out.
  // P("x").sub(3).where(">=", 0) is where x − 3 is at least 0, worked out.
  // A stated answer in either way of writing is read as the same numbers: [3, 5) and 3 \le x < 5.
  // pieces: [{ low, high, lowIn, highIn }], apart and in order, with null for an end that is not there.
  // letter: the letter an inequality is written in, or null for interval notation.
  function Region(pieces, letter) { this.pieces = pieces; this.letter = letter || null; }
  kind(Region, true);
  function tidy(pieces) {
    var all = pieces.filter(function (p) {
      if (p.low === null || p.high === null) { return true; }
      var gap = compared(p.low, p.high);
      return gap < 0 || (gap === 0 && p.lowIn && p.highIn);
    }).sort(function (a, b) {
      if (a.low === null || b.low === null) { return a.low === b.low ? 0 : a.low === null ? -1 : 1; }
      return compared(a.low, b.low) || (a.lowIn === b.lowIn ? 0 : a.lowIn ? -1 : 1);
    });
    var out = [];
    all.forEach(function (p) {
      var last = out[out.length - 1], meets = false;
      if (last) {
        if (p.low === null || last.high === null) { meets = true; } else {
          var gap = compared(p.low, last.high);
          meets = gap < 0 || (gap === 0 && (p.lowIn || last.highIn));
        }
      }
      if (!meets) { out.push({ low: p.low, high: p.high, lowIn: p.low !== null && p.lowIn, highIn: p.high !== null && p.highIn }); return; }
      if (last.high === null) { return; }
      var further = p.high === null ? 1 : compared(p.high, last.high);
      if (further > 0 || (further === 0 && p.highIn)) { last.high = p.high; last.highIn = p.high !== null && p.highIn; }
    });
    return out;
  }
  function meetOf(a, b) {
    var out = {}, gap;
    if (a.low === null || b.low === null) { var from = a.low === null ? b : a; out.low = from.low; out.lowIn = from.lowIn; } else {
      gap = compared(a.low, b.low);
      out.low = gap >= 0 ? a.low : b.low;
      out.lowIn = gap > 0 ? a.lowIn : gap < 0 ? b.lowIn : a.lowIn && b.lowIn;
    }
    if (a.high === null || b.high === null) { var to = a.high === null ? b : a; out.high = to.high; out.highIn = to.highIn; } else {
      gap = compared(a.high, b.high);
      out.high = gap <= 0 ? a.high : b.high;
      out.highIn = gap < 0 ? a.highIn : gap > 0 ? b.highIn : a.highIn && b.highIn;
    }
    return out;
  }
  function Interval(low, high, ends) {
    var said = 'Interval takes its two ends and how each is closed: Interval(3, 5, "[)") is 3 ≤ x < 5, and Interval(3, Infinity, "[)") is x ≥ 3.';
    ends = ends === undefined ? "()" : String(ends);
    if (!/^[(\[][)\]]$/.test(ends) || low === Infinity || high === -Infinity) { throw new Error(said); }
    var a = low === -Infinity || low === null || low === undefined ? null : exactOf(low, "Interval");
    var b = high === Infinity || high === null || high === undefined ? null : exactOf(high, "Interval");
    if ((a === null && ends[0] === "[") || (b === null && ends[1] === "]")) { throw new Error("An interval is open at an end that is not a number: write ( or ) there."); }
    return new Region(tidy([{ low: a, high: b, lowIn: ends[0] === "[", highIn: ends[1] === "]" }]), null);
  }
  function regionOf(o, doing) {
    if (!(o instanceof Region)) { throw new Error(doing + " takes another interval."); }
    return o;
  }
  Region.prototype.or = function (o) { return new Region(tidy(this.pieces.concat(regionOf(o, "or").pieces)), this.letter || o.letter); };
  Region.prototype.and = function (o) {
    var out = [], theirs = regionOf(o, "and").pieces;
    this.pieces.forEach(function (a) { theirs.forEach(function (b) { out.push(meetOf(a, b)); }); });
    return new Region(tidy(out), this.letter || o.letter);
  };
  Region.prototype.except = function () {
    var out = this;
    listOf(arguments).forEach(function (x) {
      var at = exactOf(x, "except");
      out = out.and(new Region([{ low: null, high: at, lowIn: false, highIn: false }, { low: at, high: null, lowIn: false, highIn: false }], null));
    });
    return new Region(out.pieces, this.letter);
  };
  // Written with a letter, as an inequality: Interval(3, Infinity, "[)").of("x") is x ≥ 3.
  Region.prototype.of = function (letter) {
    if (typeof letter !== "string" || !LETTER.test(letter.trim())) { throw new Error('of takes one letter, as .of("x").'); }
    return new Region(this.pieces, letterName(letter));
  };
  Region.prototype.has = function (x) {
    var at = exactOf(x, "has");
    return this.pieces.some(function (p) {
      var low = p.low === null ? 1 : compared(at, p.low), high = p.high === null ? -1 : compared(at, p.high);
      return (low > 0 || (low === 0 && p.lowIn)) && (high < 0 || (high === 0 && p.highIn));
    });
  };
  function isPoint(p) { return p.low !== null && p.high !== null && compared(p.low, p.high) === 0; }
  Region.prototype.tex = function () {
    var letter = this.letter, pieces = this.pieces;
    if (!letter) {
      if (!pieces.length) { return "\\varnothing"; }
      return pieces.map(function (p) {
        if (isPoint(p)) { return "\\{" + tex(p.low) + "\\}"; }
        return (p.lowIn ? "[" : "(") + (p.low === null ? "-\\infty" : tex(p.low)) + ", " + (p.high === null ? "\\infty" : tex(p.high)) + (p.highIn ? "]" : ")");
      }).join(" \\cup ");
    }
    if (!pieces.length) { return "\\text{no solution}"; }
    if (pieces.length === 1 && pieces[0].low === null && pieces[0].high === null) { return "\\text{all real numbers}"; }
    // Every number but a few: x ≠ 2.
    var holes = pieces.length > 1 && pieces[0].low === null && pieces[pieces.length - 1].high === null && pieces.every(function (p, i) {
      return !p.lowIn && !p.highIn && (i === 0 || compared(p.low, pieces[i - 1].high) === 0);
    });
    if (holes) { return pieces.slice(1).map(function (p) { return letter + " \\ne " + tex(p.low); }).join(" \\text{ and } "); }
    return pieces.map(function (p) {
      if (isPoint(p)) { return letter + " = " + tex(p.low); }
      if (p.low === null) { return letter + (p.highIn ? " \\le " : " < ") + tex(p.high); }
      if (p.high === null) { return letter + (p.lowIn ? " \\ge " : " > ") + tex(p.low); }
      return tex(p.low) + (p.lowIn ? " \\le " : " < ") + letter + (p.highIn ? " \\le " : " < ") + tex(p.high);
    }).join(" \\text{ or } ");
  };
  function endOf(text, which) {
    var s = text.trim();
    if (/^[+]?∞$/.test(s)) { if (which !== "high") { throw new Error("∞ at the low end"); } return null; }
    if (/^-\s?∞$/.test(s)) { if (which !== "low") { throw new Error("-∞ at the high end"); } return null; }
    var value = readExact(s);
    if (value === null) { throw new Error("not a number"); }
    return value;
  }
  function readIntervals(s) {
    var pieces = [];
    s.split(/\s*∪\s*|\s+U\s+|\s+or\s+|\s+o\s+/).forEach(function (part) {
      var m = /^([(\[])([\s\S]+)([)\]])$/.exec(part.trim()), points = /^(?:⦃|\{)([\s\S]+)(?:⦄|\})$/.exec(part.trim());
      if (points) {
        splitTop(points[1], true).forEach(function (one) { var at = endOf(one); pieces.push({ low: at, high: at, lowIn: true, highIn: true }); });
        return;
      }
      if (!m) { throw new Error("not an interval"); }
      var ends = splitTop(m[2], true);
      if (ends.length !== 2) { ends = splitTop(m[2], false); }
      if (ends.length !== 2) { throw new Error("an interval has two ends"); }
      var low = endOf(ends[0], "low"), high = endOf(ends[1], "high");
      pieces.push({ low: low, high: high, lowIn: low !== null && m[1] === "[", highIn: high !== null && m[3] === "]" });
    });
    return { pieces: tidy(pieces), letter: null };
  }
  function readInequalities(s) {
    var letter = null, whole = { low: null, high: null, lowIn: false, highIn: false };
    function one(clause) {
      var cut = clause.split(/([<>≤≥≠=])/).map(function (part) { return part.trim(); });
      var names = cut.map(function (part, i) { return i % 2 === 0 && LETTER.test(part) ? letterName(part) : null; }), named = names.filter(function (name) { return name; });
      if (named.length !== 1 || (letter && letter !== named[0])) { throw new Error("one letter"); }
      letter = named[0];
      cut = cut.map(function (part, i) { return names[i] || part; });
      function side(at, sign, left) {
        // What "number sign letter" says of the letter is the sign turned round.
        var turned = { "<": ">", ">": "<", "≤": "≥", "≥": "≤", "=": "=", "≠": "≠" }, says = left ? turned[sign] : sign, value = endOf(at);
        if (value === null) { throw new Error("not a number"); }
        if (says === "<" || says === "≤") { return [{ low: null, high: value, lowIn: false, highIn: says === "≤" }]; }
        if (says === ">" || says === "≥") { return [{ low: value, high: null, lowIn: says === "≥", highIn: false }]; }
        if (says === "=") { return [{ low: value, high: value, lowIn: true, highIn: true }]; }
        return [{ low: null, high: value, lowIn: false, highIn: false }, { low: value, high: null, lowIn: false, highIn: false }];
      }
      if (cut.length === 3) { return cut[0] === letter ? side(cut[2], cut[1], false) : side(cut[0], cut[1], true); }
      if (cut.length === 5 && cut[2] === letter && /^[<≤]{2}$|^[>≥]{2}$/.test(cut[1] + cut[3])) {
        var both = [];
        side(cut[0], cut[1], true).forEach(function (a) { side(cut[4], cut[3], false).forEach(function (b) { both.push(meetOf(a, b)); }); });
        return both;
      }
      throw new Error("not an inequality");
    }
    var pieces = [];
    s.split(/\s+or\s+|\s+o\s+|\s*∪\s*|\s*;\s*/i).forEach(function (either) {
      var met = [whole];
      either.split(/\s+and\s+/i).forEach(function (clause) {
        var next = [];
        one(clause).forEach(function (a) { met.forEach(function (b) { next.push(meetOf(a, b)); }); });
        met = tidy(next);
      });
      pieces = pieces.concat(met);
    });
    return { pieces: tidy(pieces), letter: letter };
  }
  function readRegion(text) {
    var s = plainMarks(String(text).replace(/\\mathbb\s*\{R\}|ℝ/g, " all real numbers ")
      .replace(/\\(?:varnothing|emptyset)(?![A-Za-z])/g, "∅").replace(/\\cup(?![A-Za-z])/g, "∪")
      .replace(/\\(?:lor|vee)(?![A-Za-z])/g, " or ").replace(/\\(?:land|wedge)(?![A-Za-z])/g, " and ")).replace(/\s+/g, " ").trim();
    // Set-builder notation says the same thing inside braces: {x | x > 3}.
    var builder = new RegExp("^(?:⦃|\\{)\\s*" + LETTER_SHAPE + "\\s*(?:\\||:|\\\\mid(?![A-Za-z]))\\s*([\\s\\S]+?)\\s*(?:⦄|\\})$").exec(s);
    if (builder) { s = builder[1]; }
    var words = s.toLowerCase();
    if (/^(?:all real numbers|all reals|every real number|todos los números reales|todos los reales)$/.test(words)) {
      return { pieces: [{ low: null, high: null, lowIn: false, highIn: false }], letter: null };
    }
    if (/^(?:no solution|no solutions|none|∅|sin solución|ninguna|⦃ ?⦄|\{ ?\})$/.test(words)) { return { pieces: [], letter: null }; }
    try { return /[<>≤≥≠=]/.test(s) ? readInequalities(s) : readIntervals(s); } catch (error) { return null; }
  }
  Region.prototype.matches = function (text) {
    var read = readRegion(text), mine = this.pieces;
    if (!read || (this.letter && read.letter && this.letter !== read.letter) || read.pieces.length !== mine.length) { return false; }
    function sameEnd(a, b) { return a === null || b === null ? a === b : compared(a, b) === 0; }
    return read.pieces.every(function (p, i) {
      return sameEnd(p.low, mine[i].low) && sameEnd(p.high, mine[i].high) && p.lowIn === mine[i].lowIn && p.highIn === mine[i].highIn;
    });
  };
  // A fraction strictly between two numbers, or beyond the one that is there.
  function between(low, high) {
    if (low === null && high === null) { return F(0); }
    if (low === null) { return F(Math.floor(approx(high)) - 1); }
    if (high === null) { return F(Math.ceil(approx(low)) + 1); }
    if (low instanceof F && high instanceof F) { return low.add(high).div(2); }
    var middle = (approx(low) + approx(high)) / 2;
    for (var parts = 1; parts <= 1099511627776; parts *= 2) {
      var at = F(Math.round(middle * parts), parts);
      if (compared(at, low) > 0 && compared(at, high) < 0) { return at; }
    }
    throw new Error("Two of the roots are too close to tell apart.");
  }
  // Where a polynomial in one letter is below, above or equal to a number: P(1, 0, -4).where("<", 0) is -2 < x < 2.
  // The roots are found exactly, and one number between each pair says which side of zero the polynomial is on there.
  Poly.prototype.where = function (sign, value) {
    var wanted = { "<": [-1], "<=": [-1, 0], "≤": [-1, 0], ">": [1], ">=": [1, 0], "≥": [1, 0], "=": [0], "==": [0], "!=": [-1, 1], "≠": [-1, 1] }[sign];
    if (!wanted) { throw new Error('where takes a sign and a number: .where(">=", 0). The signs are < <= > >= = and !=.'); }
    var q = this.sub(value === undefined ? 0 : value instanceof Poly ? value : exactOf(value, "where")), letters = q.letters();
    var letter = letters[0] || this.letters()[0] || "x", everything = { low: null, high: null, lowIn: false, highIn: false };
    if (letters.length > 1) { throw new Error("where takes a polynomial in one letter, and this has " + letters.join(" and ") + "."); }
    if (!letters.length) { return new Region(wanted.indexOf(signOf(q.coef(0))) >= 0 ? [everything] : [], letter); }
    var roots = q.roots(), pieces = [];
    function signAt(x) { var v = q.at(x); return v instanceof F ? signOf(v) : v.sign(); }
    for (var i = 0; i <= roots.length; i++) {
      var low = i ? roots[i - 1] : null, high = i < roots.length ? roots[i] : null;
      if (wanted.indexOf(signAt(between(low, high))) >= 0) { pieces.push({ low: low, high: high, lowIn: false, highIn: false }); }
    }
    if (wanted.indexOf(0) >= 0) { roots.forEach(function (root) { pieces.push({ low: root, high: root, lowIn: true, highIn: true }); }); }
    return new Region(tidy(pieces), letter);
  };

  // --- an equation ---

  // Equation(P("y"), P("x").mul(4).sub(4)) is y = 4x − 4. A stated equation is the same one when it says the same
  // thing of its letters, however it is arranged: 4x − y = 4, y + 4 = 4x and 2y = 8x − 8 are all this line, and
  // (x − 2)^2 + y^2 = 9 is the circle x^2 − 4x + y^2 = 5. So the pack states the form the problem asks for, and the
  // check says whether it is the right equation. A side can be a number, a letter, a polynomial, a sum or a product
  // left as it is written, as in Equation(Product(6, "n"), 48), or a name such as "f(x)" or "a_n".
  function Equation(left, right) {
    if (!(this instanceof Equation)) { return new Equation(left, right); }
    if (left === undefined || right === undefined) { throw new Error('Equation takes its two sides: Equation(P("y"), P("x").mul(2).add(1)) is y = 2x + 1.'); }
    this.left = sideOf(left);
    this.right = sideOf(right);
    // What is left when one side is taken from the other, over one denominator: zero wherever the equation holds.
    this.gap = this.left.n.mul(this.right.d).sub(this.right.n.mul(this.left.d));
    this.names = this.gap.letters().filter(function (name) { return !LETTER.test(name) && !fnIs(name); });
  }
  kind(Equation, true);
  var CALLED = /^[A-Za-z](?:\^\{-1\}|'{1,3})?\(\s*[A-Za-z](?:\s*,\s*[A-Za-z])*\s*\)$/;   // f(x), g(x, y), f^{-1}(x), f'(x)
  // A name with a mark on it: y', \hat{y} for a fitted value, \bar{x}, and \frac{dy}{dx}.
  var MARKED = /^(?:[A-Za-z]'{1,3}|\\(?:hat|bar)\{[A-Za-z]\}|\\frac\{d[A-Za-z]\}\{d[A-Za-z]\}|\\frac\{d\^2[A-Za-z]\}\{d[A-Za-z]\^2\})$/;
  // Such a name in one spelling, however it is typed: ŷ is \hat{y}, y′ is y', and dy/dx is \frac{dy}{dx}.
  function nameMarks(text) {
    return String(text).replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").replace(/[′’]/g, "'").replace(/″/g, "''")
      .replace(/ŷ|y\u0302/g, "\\hat{y}").replace(/x\u0304/g, "\\bar{x}")
      .replace(/(^|[^A-Za-z\\{])d([A-Za-z])\s*\/\s*d([A-Za-z])(?![A-Za-z])/g, "$1\\frac{d$2}{d$3}");
  }
  function sideOf(x) {
    var poly;
    if (x instanceof Expr) { var ratio = ratioOf(x.node); return { n: ratio.n, d: ratio.d, tex: x.tex() }; }
    if (x instanceof Fn) { return x.whole instanceof Rational ? { n: x.whole.above, d: x.whole.below, tex: x.tex() } : { n: x.whole, d: polyOf(1), tex: x.tex() }; }
    if (x instanceof Rational) { return { n: x.above, d: x.below, tex: x.tex() }; }
    if (x instanceof Poly) { poly = x; } else if (typeof x === "string" && (CALLED.test(x.trim()) || MARKED.test(nameMarks(x).replace(/\s+/g, "")))) { poly = lettered(nameMarks(x).replace(/\s+/g, "")); } else if (typeof x === "string" && LETTER.test(x.trim())) { poly = P(x); } else { poly = polyOf(exactOf(x, "Equation")); }
    return { n: poly, d: polyOf(1), tex: poly.tex(), poly: poly };
  }
  // An equation's numbers are written as decimals with tex("decimal"), as a line of best fit is: y = 5.31x + 56.73.
  Equation.prototype.tex = function (form) {
    function side(one) { return form === "decimal" && one.poly ? one.poly.tex("decimal") : one.tex; }
    return side(this.left) + " = " + side(this.right);
  };
  function proportional(a, b) {
    var mine = Object.keys(a.terms).sort(), theirs = Object.keys(b.terms).sort();
    if (!mine.length || mine.length !== theirs.length || mine.join("|") !== theirs.join("|")) { return false; }
    var times = a.terms[mine[0]][0].div(b.terms[mine[0]][0]);
    return mine.every(function (key) { return a.terms[key][0].eq(b.terms[key][0].mul(times)); });
  }
  Equation.prototype.matches = function (text) {
    if (fnHas(this.gap)) { return fnEquationMatches(text, this); }
    var sides = plainMarks(this.names.length ? nameMarks(text) : text).split("=");
    if (sides.length !== 2) { return false; }
    try {
      var left = ratioOf(readMath(sides[0], this.names)), right = ratioOf(readMath(sides[1], this.names));
      return proportional(left.n.mul(right.d).sub(right.n.mul(left.d)), this.gap);
    } catch (error) { return false; }
  };
  // A line with whole numbers and its letters on the left: x + 2y = 6.
  Equation.prototype.standard = function () {
    var all = this.gap, terms = termsOf(all);
    if (all.degree() !== 1) { throw new Error("standard() is for a line: each letter to the first power."); }
    plainOnly(all, "write in whole numbers");
    var bottom = terms.reduce(function (least, term) { return least * term[0].d / gcd(least, term[0].d); }, 1n);
    var common = terms.reduce(function (g, term) { return gcd(g, term[0].n * (bottom / term[0].d)); }, 0n);
    var first = all.letters()[0], lead = terms.filter(function (term) { return term[1][first]; })[0][0];
    var scale = F(bottom, common).mul(lead.n < 0n ? -1 : 1), letters = [], number = F(0);
    terms.forEach(function (term) { if (Object.keys(term[1]).length) { letters.push([term[0].mul(scale), term[1]]); } else { number = term[0].mul(scale).neg(); } });
    return new Equation(polyFrom(letters), polyOf(number));
  };
  // The same equation with one letter alone on the left: Equation(...).solvedFor("y") is y = 4x − 4. Where letters
  // multiply it, they go under the other side: 1/f = 1/a + 1/b solved for f is f = ab/(a + b).
  // called: a name to write on the left in its place, as in .solvedFor("y", "f^{-1}(x)").
  Equation.prototype.solvedFor = function (letter, called) {
    var name = letterName(letter), mine = [], rest = [], other = fnSolvedFor(this, name, called);
    if (other) { return other; }
    termsOf(this.gap).forEach(function (term) {
      if (!term[1][name]) { rest.push(term); return; }
      var beside = {};
      Object.keys(term[1]).forEach(function (other) { if (other !== name) { beside[other] = term[1][other]; } });
      mine.push([term[0], beside, term[1][name]]);
    });
    if (!mine.length || mine.some(function (term) { return term[2] !== 1; })) {
      throw new Error("solvedFor takes a letter the equation has to the first power only" + (mine.length ? ", and this has " + powerTex(name, mine.reduce(function (most, term) { return Math.max(most, term[2]); }, 0)) + "." : ", and this has no " + name + "."));
    }
    return new Equation(called === undefined ? lettered(name) : called, polyFrom(rest).neg().div(polyFrom(mine)));
  };
  // Where two lines cross, as a point: its numbers in the order of the letters, x before y.
  Equation.prototype.meets = function (o) {
    if (!(o instanceof Equation)) { throw new Error("meets takes another equation."); }
    var letters = this.gap.letters().concat(o.gap.letters()).filter(function (name, i, all) { return all.indexOf(name) === i; }).sort();
    if (letters.length !== 2 || this.gap.degree() !== 1 || o.gap.degree() !== 1) { throw new Error("meets takes two lines in the same two letters."); }
    function row(gap) {
      var out = [F(0), F(0), F(0)];
      termsOf(gap).forEach(function (term) {
        var at = term[1][letters[0]] ? 0 : term[1][letters[1]] ? 1 : 2;
        out[at] = at === 2 ? term[0].neg() : term[0];
      });
      return out;
    }
    return new Tuple(solve([row(this.gap), row(o.gap)]), false);
  };
  // The line through two points, or through a point with a slope: y = 2x + 1, or x = 3 for one that goes straight up.
  function Line(a, b) {
    var said = "Line takes a point and then another point or a slope: Line(Point(0, 1), Point(2, 5)) or Line(Point(0, 1), 2).";
    if (!(a instanceof Tuple) || a.items.length !== 2 || b === undefined) { throw new Error(said); }
    var x = P("x"), y = P("y"), slope;
    if (b instanceof Tuple) {
      if (b.items.length !== 2) { throw new Error(said); }
      if (compared(exactOf(a.x, "Line"), exactOf(b.x, "Line")) === 0) { return new Equation(x, polyOf(exactOf(a.x, "Line"))); }
      slope = a.slope(b);
    } else {
      slope = exactOf(b, "Line");
    }
    // A slope or a point with a root or π in it gives a line with one: the tangent y = \frac{\sqrt{3}}{2}x + ....
    return new Equation(y, x.mul(slope).add(exactOf(a.y, "Line").sub(slope.mul(exactOf(a.x, "Line")))));
  }
  // The area inside the corners of a shape, taken in order round it, exactly.
  function area() {
    var corners = listOf(arguments), twice = F(0);
    if (corners.length < 3 || !corners.every(function (p) { return p instanceof Tuple && p.items.length === 2; })) {
      throw new Error("area takes three or more points on a plane, in order round the shape: area([Point(0, 0), Point(4, 0), Point(4, 3)]).");
    }
    corners.forEach(function (p, i) {
      var q = corners[(i + 1) % corners.length];
      twice = twice.add(p.x.mul(q.y).sub(q.x.mul(p.y)));
    });
    if (!(twice instanceof F)) { throw new Error("area takes whole numbers and fractions."); }
    return (twice.n < 0n ? twice.neg() : twice).div(2);
  }

  // --- numbers left as they are written ---

  // Sum(3000, 400, 20, 5), Product(2, Sum(8, 7)), Power(10, 3), Difference(12, 5) and Quotient(48, 6) are written
  // out and not worked out: 3000 + 400 + 20 + 5 is not 3425. A stated one is the same when it has the same parts
  // put together the same way, in any order where order does not matter: 2 × (8 + 7) is (8 + 7) × 2, and is not 30.
  // A part can be a letter, as in Product(6, "n").
  function Expr(node) { this.node = node; }
  kind(Expr, true);
  Expr.prototype.tex = function () { return nodeTex(this.node); };
  Expr.prototype.matches = function (text) {
    try { return shapeOf(readMath(text)) === shapeOf(this.node); } catch (error) { return false; }
  };
  // What it comes to when it is worked out.
  Expr.prototype.value = function () { return constantOf(this.node); };
  function nodeOf(x, what) {
    if (x instanceof Expr) { return x.node; }
    // A polynomial, or a number with a root or i in it, goes in as it is written: Product(P(1, 2), P(1, -2)) is
    // (x + 2)(x - 2), and Difference("x", root(2)) is x - √2.
    if ((x instanceof Poly && x.letters().length) || x instanceof Surd || x instanceof Exact || x instanceof Complex) { return readMath(tex(x)); }
    if (x instanceof Poly) { x = x.constant(); }
    if (typeof x === "string") {
      if (LETTER.test(x.trim())) { return { t: "sym", v: letterName(x) }; }
      var read;
      try { read = readMath(x); } catch (error) { read = null; }
      if (!read || read.t !== "num") { throw new Error(what + ' takes numbers, a letter such as "n", and other sums and products. "' + x + '" is none of these.'); }
      return read;
    }
    if (typeof x === "number" && isFinite(x) && !Number.isInteger(x)) { return { t: "num", v: written(x), decimal: true }; }
    return { t: "num", v: fractionOf(x, what) };
  }
  function joined(args, t, name) {
    var nodes = listOf(args).map(function (x) { return nodeOf(x, name); });
    if (nodes.length < 2) { throw new Error(name + " takes two things or more, as " + name + "(3, 4)."); }
    return new Expr(nodes.reduce(function (a, b) { return { t: t, a: a, b: b }; }));
  }
  function Sum() { return joined(arguments, "+", "Sum"); }
  function Product() { return joined(arguments, "*", "Product"); }
  function pairOf(a, b, t, name) {
    if (a === undefined || b === undefined) { throw new Error(name + " takes two things, as " + name + "(12, 5)."); }
    return new Expr({ t: t, a: nodeOf(a, name), b: nodeOf(b, name) });
  }
  function Difference(a, b) { return pairOf(a, b, "-", "Difference"); }
  function Quotient(a, b) { return pairOf(a, b, "/", "Quotient"); }
  function Power(a, b) { return pairOf(a, b, "^", "Power"); }
  function leafOf(n) { return { t: "num", v: F(n) }; }
  function chain(nodes, t) { return nodes.reduce(function (a, b) { return { t: t, a: a, b: b }; }); }
  // primes(360) is 2^3 × 3^2 × 5, its prime factors with their powers. .repeated() writes each factor out,
  // 2 × 2 × 2 × 3 × 3 × 5, and .list() gives them as plain numbers.
  function primes(n) {
    var value = fractionOf(n, "primes");
    if (value.d !== 1n || value.n < 2n || value.n > 1000000000000n) { throw new Error("primes takes a whole number from 2 to 1,000,000,000,000."); }
    var left = value.n, found = [];
    for (var p = 2n; p * p <= left; p += p === 2n ? 1n : 2n) {
      var count = 0;
      while (left % p === 0n) { left /= p; count += 1; }
      if (count) { found.push([p, count]); }
    }
    if (left > 1n) { found.push([left, 1]); }
    var out = new Expr(chain(found.map(function (one) { return one[1] === 1 ? leafOf(one[0]) : { t: "^", a: leafOf(one[0]), b: leafOf(one[1]) }; }), "*"));
    out.found = found;
    return out;
  }
  Expr.prototype.list = function () {
    if (!this.found) { throw new Error("list() is for what primes() gives."); }
    var out = [];
    this.found.forEach(function (one) { for (var i = 0; i < one[1]; i++) { out.push(Number(one[0])); } });
    return out;
  };
  Expr.prototype.repeated = function () { return new Expr(chain(this.list().map(leafOf), "*")); };
  // expanded(3425) is 3000 + 400 + 20 + 5, and expanded("3.45") is 3 + 0.4 + 0.05: what each digit stands for.
  // .places() writes each as its digit times its place: 3 × 1000 + 4 × 100 + 2 × 10 + 5 × 1.
  function expanded(x) {
    var text = (x instanceof F ? decimalText(x) : String(x)).trim().replace(/,/g, "");
    if (!/^\d+(\.\d+)?$/.test(text) || !/[1-9]/.test(text)) { throw new Error('expanded takes a number above 0 written in digits: expanded(3425) or expanded("3.45").'); }
    var whole = text.split(".")[0], after = text.split(".")[1] || "", parts = [];
    whole.split("").forEach(function (digit, i) { if (digit !== "0") { parts.push([F(digit), F(10n ** BigInt(whole.length - 1 - i))]); } });
    after.split("").forEach(function (digit, i) { if (digit !== "0") { parts.push([F(digit), F(1n, 10n ** BigInt(i + 1))]); } });
    function leaf(value) { return { t: "num", v: value, decimal: value.d !== 1n }; }
    var out = new Expr(chain(parts.map(function (part) { return leaf(part[0].mul(part[1])); }), "+"));
    out.parts = parts.map(function (part) { return { t: "*", a: leaf(part[0]), b: leaf(part[1]) }; });
    return out;
  }
  Expr.prototype.places = function () {
    if (!this.parts) { throw new Error("places() is for what expanded() gives."); }
    return new Expr(chain(this.parts, "+"));
  };

  // --- answers in a set order ---

  // Ordered([F(1, 4), "0.3", F(2, 5)]) is three answers whose order counts, as when numbers are put in order or a
  // table is read down. A plain list, [2, 3], matches in any order; this one matches in its own order only.
  function Row(items) { this.items = items; this.math = items.some(isMath); }
  kind(Row, false);
  Row.prototype.tex = function () { return this.items.map(function (item) { return tex(item); }).join(", "); };
  Row.prototype.text = function () { return this.items.map(function (item) { return show(item); }).join(", "); };
  Row.prototype.matches = function (text, form) { return sameItems(String(text).trim(), this.items, true, form); };
  function Ordered() {
    var given = listOf(arguments);
    if (!given.length) { throw new Error("Ordered takes the answers in their order: Ordered([1, 2, 3])."); }
    return new Row(given.map(function (item) { return itemOf(item, "Ordered"); }));
  }

  // --- amounts in units ---

  // The units a school problem measures in, each as so many of the smallest unit of its kind, with the names it
  // goes by in English and Spanish. A length in feet is not turned into metres: the two kinds are kept apart.
  var UNIT_TABLE = [
    ["length", 1, "in", "inch", "inches", "pulgada", "pulgadas", "pulg"], ["length", 12, "ft", "foot", "feet", "pie", "pies"],
    ["length", 36, "yd", "yard", "yards", "yarda", "yardas"], ["length", 63360, "mi", "mile", "miles", "milla", "millas"],
    ["metric length", 1, "mm", "millimeter", "millimeters", "millimetre", "millimetres", "milimetro", "milimetros"],
    ["metric length", 10, "cm", "centimeter", "centimeters", "centimetre", "centimetres", "centimetro", "centimetros"],
    ["metric length", 1000, "m", "meter", "meters", "metre", "metres", "metro", "metros"],
    ["metric length", 1000000, "km", "kilometer", "kilometers", "kilometre", "kilometres", "kilometro", "kilometros"],
    ["weight", 1, "oz", "ounce", "ounces", "onza", "onzas"], ["weight", 16, "lb", "lbs", "pound", "pounds", "libra", "libras"],
    ["weight", 32000, "T", "ton", "tons", "tonelada", "toneladas"],
    ["mass", 1, "mg", "milligram", "milligrams", "miligramo", "miligramos"], ["mass", 1000, "g", "gram", "grams", "gramo", "gramos"],
    ["mass", 1000000, "kg", "kilogram", "kilograms", "kilogramo", "kilogramos"],
    ["capacity", 1, "fl oz", "fluid ounce", "fluid ounces", "onza liquida", "onzas liquidas"], ["capacity", 8, "c", "cup", "cups", "taza", "tazas"],
    ["capacity", 16, "pt", "pint", "pints", "pinta", "pintas"], ["capacity", 32, "qt", "quart", "quarts", "cuarto", "cuartos"],
    ["capacity", 128, "gal", "gallon", "gallons", "galon", "galones"],
    ["metric capacity", 1, "mL", "milliliter", "milliliters", "millilitre", "millilitres", "mililitro", "mililitros"],
    ["metric capacity", 1000, "L", "liter", "liters", "litre", "litres", "litro", "litros"],
    ["time", 1, "s", "sec", "second", "seconds", "segundo", "segundos", "seg"], ["time", 60, "min", "minute", "minutes", "minuto", "minutos"],
    ["time", 3600, "h", "hr", "hrs", "hour", "hours", "hora", "horas"], ["time", 86400, "d", "day", "days", "dia", "dias"],
    ["time", 604800, "wk", "week", "weeks", "semana", "semanas"],
    ["months", 1, "mo", "month", "months", "mes", "meses"], ["months", 12, "yr", "year", "years", "ano", "anos"]
  ];
  var UNITS = {};
  UNIT_TABLE.forEach(function (row) {
    var unit = { family: row[0], size: F(row[1]), name: row[2] };
    row.slice(2).forEach(function (name) { UNITS[name.toLowerCase()] = unit; });
  });
  // A name without its accents or a full stop after it, in small letters: "Días" and "ft." are dias and ft.
  function bare(name) { return String(name).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\.$/, "").replace(/\s+/g, " "); }
  function unitOf(name, doing) {
    var unit = typeof name === "string" ? UNITS[bare(name)] : undefined;
    if (!unit) {
      throw new Error(doing + ' does not know the unit "' + name + '". It knows in, ft, yd and mi; mm, cm, m and km; oz, lb and T; mg, g and kg; ' +
        "fl oz, c, pt, qt and gal; mL and L; s, min, h, d and wk; mo and yr, and their full names in English and Spanish.");
    }
    return unit;
  }
  // Amount(5, "ft", 3, "in") is 5 feet 3 inches. .to("in") is how many inches that is, 63. .as("ft", "in") writes any
  // amount in those units, the largest first: Amount(95, "min").as("h", "min") is 1 h 35 min. Amounts of one kind add
  // and subtract. A stated 1 hour 35 minutes, 1 h 35 min and 1 hora y 35 minutos are all this amount, and 95 min,
  // which is as long but is not written in hours and minutes, is not.
  // parts: [{ value, unit, name, decimal }], the name being the one the check wrote.
  function Measure(parts) { this.parts = parts; this.family = parts[0].unit.family; }
  kind(Measure, false);
  function Amount() {
    var given = Array.prototype.slice.call(arguments), parts = [];
    if (!given.length || given.length % 2) { throw new Error('Amount takes a number and its unit, and then more of them: Amount(5, "ft", 3, "in").'); }
    for (var i = 0; i < given.length; i += 2) {
      var raw = given[i], decimal = (typeof raw === "number" && !Number.isInteger(raw)) || (typeof raw === "string" && raw.indexOf(".") >= 0);
      var value = typeof raw === "number" ? written(raw) : fractionOf(raw, "Amount");
      parts.push({ value: value, unit: unitOf(given[i + 1], "Amount"), name: String(given[i + 1]).trim(), decimal: decimal });
    }
    if (parts.some(function (part) { return part.unit.family !== parts[0].unit.family; })) {
      throw new Error("Amount takes units of one kind: " + parts.map(function (part) { return part.name; }).join(" and ") + " do not measure the same thing.");
    }
    return new Measure(parts);
  }
  Measure.prototype.total = function () {
    return this.parts.reduce(function (total, part) { return total.add(part.value.mul(part.unit.size)); }, F(0));
  };
  Measure.prototype.to = function (name) {
    var unit = unitOf(name, "to");
    if (unit.family !== this.family) { throw new Error("to: " + name + " does not measure " + this.family + "."); }
    return this.total().div(unit.size);
  };
  Measure.prototype.as = function () {
    var names = listOf(arguments), family = this.family, left = this.total(), below = left.n < 0n, parts = [];
    if (!names.length) { throw new Error('as takes the units to write it in, the largest first: .as("h", "min").'); }
    var units = names.map(function (name) { return unitOf(name, "as"); });
    units.forEach(function (unit, i) {
      if (unit.family !== family) { throw new Error("as: " + names[i] + " does not measure " + family + "."); }
      if (i && !unit.size.lt(units[i - 1].size)) { throw new Error("as takes its units from the largest to the smallest."); }
    });
    if (below) { left = left.neg(); }
    units.forEach(function (unit, i) {
      var count = left.div(unit.size);
      if (i < units.length - 1) { count = count.floor(); }
      left = left.sub(count.mul(unit.size));
      parts.push({ value: below ? count.neg() : count, unit: unit, name: String(names[i]).trim(), decimal: false });
    });
    return new Measure(parts);
  };
  function likeThis(self, total) {
    var whole = new Measure([{ value: total.div(self.parts[self.parts.length - 1].unit.size), unit: self.parts[self.parts.length - 1].unit, name: self.parts[self.parts.length - 1].name, decimal: false }]);
    return whole.as(self.parts.map(function (part) { return part.name; }));
  }
  function measureOf(o, self, doing) {
    if (!(o instanceof Measure) || o.family !== self.family) { throw new Error(doing + " takes another amount of the same kind."); }
    return o;
  }
  Measure.prototype.add = function (o) { return likeThis(this, this.total().add(measureOf(o, this, "add").total())); };
  Measure.prototype.sub = function (o) { return likeThis(this, this.total().sub(measureOf(o, this, "sub").total())); };
  Measure.prototype.times = function (by) { return likeThis(this, this.total().mul(fractionOf(by, "times"))); };
  Measure.prototype.cmp = function (o) { return this.total().cmp(measureOf(o, this, "cmp").total()); };
  function counted(parts) {
    var some = parts.filter(function (part) { return part.value.n !== 0n; });
    return some.length ? some : parts.slice(-1);
  }
  Measure.prototype.text = function () {
    return counted(this.parts).map(function (part) { return show(part.value, part.decimal ? "decimal" : undefined) + " " + part.name; }).join(" ");
  };
  function readAmount(text) {
    var rest = String(text).trim().replace(/[−–]/g, "-"), parts = [], m;
    while (rest.length) {
      m = /^(-?\d[\d,]*(?:\.\d+)?(?: \d+\/\d+)?|-?\d+\/\d+|-?\.\d+)\s*(fl\.? oz\.?|fluid ounces?|onzas? l[ií]quidas?|[A-Za-zÀ-ÿ]+\.?)\s*(?:[,;]|\band\b|\by\b)?\s*/i.exec(rest);
      var value = m && readValue(m[1]), unit = m && UNITS[bare(m[2].replace(/^fl\.? oz$/i, "fl oz"))];
      if (!m || value === null || !unit) { return null; }
      parts.push({ value: value, unit: unit });
      rest = rest.slice(m[0].length);
    }
    return parts.length ? parts : null;
  }
  Measure.prototype.matches = function (text) {
    var read = readAmount(text);
    if (!read) { return false; }
    var mine = counted(this.parts), theirs = counted(read);
    return mine.length === theirs.length && mine.every(function (part, i) { return part.unit === theirs[i].unit && part.value.eq(theirs[i].value); });
  };

  // --- a time of day ---

  // Time("11:35 a.m.") and Time(11, 35, "a.m.") are a time of day. .add(95) is 95 minutes later and .add(2, "h") two
  // hours later, .sub() goes back, and .until(other) is the minutes from one to the other. It writes itself
  // 1:10 p.m., and a stated 1:10 PM, 1:10 pm and 1:10 p. m. are the same time. With no a.m. or p.m. it is a time on
  // a clock face, 1:10, which comes round every twelve hours. Time("13:10") is a time on a 24-hour clock.
  // style: "12" with a.m. or p.m., "face" without, "24".
  function Clock(minutes, style) { this.minutes = minutes; this.style = style; }
  kind(Clock, false);
  function readClock(text, style) {
    var m = /^(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?$/i.exec(String(text).trim());
    if (!m || (m[2] === undefined && !m[3])) { return null; }
    var hour = Number(m[1]), minute = Number(m[2] || 0), half = m[3] ? m[3][0].toLowerCase() : null;
    if (minute > 59 || hour > 23) { return null; }
    if (half) { return hour < 1 || hour > 12 ? null : new Clock((hour % 12 + (half === "p" ? 12 : 0)) * 60 + minute, "12"); }
    if (style === "24" || hour === 0 || hour > 12 || /^0\d/.test(m[1])) { return new Clock(hour * 60 + minute, "24"); }
    return new Clock((hour % 12) * 60 + minute, "face");
  }
  function Time(first, second, third) {
    var said = 'Time takes a time as it is written, Time("11:35 a.m."), or its hour and minute, Time(11, 35, "a.m."). Leave a.m. and p.m. out for a time on a clock face.';
    if (first instanceof Clock) { return first; }
    var read = typeof first === "string" ? readClock(first, second === undefined ? undefined : String(second).replace(/\D/g, "")) :
      readClock(wholeOf(first, "Time") + ":" + String(wholeOf(second === undefined ? 0 : second, "Time")).padStart(2, "0") + (third === undefined ? "" : " " + third));
    if (!read) { throw new Error(said); }
    return read;
  }
  Object.defineProperty(Clock.prototype, "hour", { get: function () {
    var hour = Math.floor(this.minutes / 60);
    return this.style === "24" ? hour : hour % 12 === 0 ? 12 : hour % 12;
  } });
  Object.defineProperty(Clock.prototype, "minute", { get: function () { return this.minutes % 60; } });
  Object.defineProperty(Clock.prototype, "half", { get: function () { return this.style !== "12" ? null : this.minutes < 720 ? "a.m." : "p.m."; } });
  Clock.prototype.text = function () {
    return this.hour + ":" + String(this.minute).padStart(2, "0") + (this.half ? " " + this.half : "");
  };
  function minutesOf(amount, unit, doing) {
    var minutes = amount instanceof Measure ? amount.to("min") : fractionOf(amount, doing).mul(unit === undefined ? F(60) : unitOf(unit, doing).size).div(60);
    if (unit !== undefined && unitOf(unit, doing).family !== "time") { throw new Error(doing + ": " + unit + " does not measure time."); }
    if (minutes.d !== 1n) { throw new Error(doing + " takes a whole number of minutes."); }
    return Number(minutes.n);
  }
  function turned(clock, by) {
    var round = clock.style === "face" ? 720 : 1440;
    return new Clock((((clock.minutes + by) % round) + round) % round, clock.style);
  }
  Clock.prototype.add = function (amount, unit) { return turned(this, minutesOf(amount, unit, "add")); };
  Clock.prototype.sub = function (amount, unit) { return turned(this, -minutesOf(amount, unit, "sub")); };
  // The minutes from this time on to another, going forward.
  Clock.prototype.until = function (o) {
    o = Time(o);
    if ((this.style === "face") !== (o.style === "face")) { throw new Error("until: one of these times has a.m. or p.m. and the other has not."); }
    var round = this.style === "face" ? 720 : 1440;
    return (((o.minutes - this.minutes) % round) + round) % round;
  };
  Clock.prototype.matches = function (text) {
    var read = readClock(text);
    return !!read && (read.style === "face") === (this.style === "face") && read.minutes === this.minutes;
  };

  // --- a division with a remainder ---

  // divide(23, 3) is 7 R 2: how many whole times one number goes into another, and what is left over.
  // .quotient is the 7 and .remainder the 2. A stated 7 R2 and 7 r 2 are the same answer.
  function Division(quotient, remainder) { this.quotient = quotient; this.remainder = remainder; }
  kind(Division, false);
  function divide(a, b) {
    if (a === undefined || b === undefined) { throw new Error("divide takes a number and what to divide it by: divide(23, 3) is 7 R 2."); }
    var top = fractionOf(a, "divide"), bottom = fractionOf(b, "divide");
    if (top.d !== 1n || bottom.d !== 1n || bottom.n <= 0n) { throw new Error("divide takes whole numbers, and divides by one above 0. For a fraction, divide with F: F(23).div(3)."); }
    var quotient = top.div(bottom).floor();
    return new Division(plainOr(quotient), plainOr(top.sub(quotient.mul(bottom))));
  }
  Division.prototype.text = function () { return show(F(this.quotient)) + (F(this.remainder).n === 0n ? "" : " R " + show(F(this.remainder))); };
  Division.prototype.matches = function (text) {
    var m = /^(-?\d[\d,]*)\s*(?:(?:r|rem|remainder|resto|residuo)\s*\.?\s*(\d[\d,]*))?$/i.exec(String(text).trim().replace(/[−–]/g, "-"));
    return !!m && F(m[1].replace(/,/g, "")).eq(F(this.quotient)) && F((m[2] || "0").replace(/,/g, "")).eq(F(this.remainder));
  };

  // --- a ratio ---

  // Ratio(12, 20) is 12:20, and .simplest() is 3:5. A stated 3 : 5 and 3 to 5 are the same ratio, and 6:10 is not:
  // a ratio is matched part by part, so the check says whether the simplest one is asked for.
  function Parts(items) { this.items = items; }
  kind(Parts, false);
  function Ratio() {
    var given = listOf(arguments);
    if (given.length < 2) { throw new Error("Ratio takes two numbers or more: Ratio(12, 20)."); }
    var items = given.map(function (x) { return typeof x === "number" ? written(x) : fractionOf(x, "Ratio"); });
    if (items.some(function (x) { return x.n < 0n; }) || items.every(function (x) { return x.n === 0n; })) { throw new Error("Ratio takes numbers that are not below 0, and not all 0."); }
    return new Parts(items);
  }
  Parts.prototype.text = function () { return this.items.map(function (item) { return show(item); }).join(":"); };
  Parts.prototype.matches = function (text) {
    var s = String(text).trim(), parts = s.split(/\s*:\s*|\s+(?:to|a)\s+/i), items = this.items;
    var two = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
    if (parts.length === 1 && two && items.length === 2) { parts = [two[1], two[2]]; }
    return parts.length === items.length && parts.every(function (part, i) { var value = readValue(part); return value !== null && value.eq(items[i]); });
  };
  Parts.prototype.simplest = function () {
    var bottom = this.items.reduce(function (least, x) { return least * x.d / gcd(least, x.d); }, 1n);
    var whole = this.items.map(function (x) { return x.n * (bottom / x.d); }), common = whole.reduce(function (g, x) { return gcd(g, x); }, 0n);
    return new Parts(whole.map(function (x) { return F(x / common); }));
  };
  Parts.prototype.times = function (by) { var size = fractionOf(by, "times"); return new Parts(this.items.map(function (x) { return x.mul(size); })); };
  Parts.prototype.total = function () { return this.items.reduce(function (a, b) { return a.add(b); }); };
  // A whole shared out in this ratio: Ratio(3, 5).share(40) is 15 and 25.
  Parts.prototype.share = function (whole) {
    var all = this.total(), size = fractionOf(whole, "share");
    return this.items.map(function (x) { return size.mul(x).div(all); });
  };
  Parts.prototype.list = function () { return this.items.slice(); };

  // --- things sorted into groups ---

  // Groups({ primes: [2, 3, 5], composites: [4, 6] }) is things sorted under names, and Groups([[1, 4], [2, 5]]) is
  // things sorted into groups with no names. It writes itself primes: 2, 3, 5; composites: 4, 6. The stated groups
  // can come in any order, and so can the things in each.
  function Sorted(groups) { this.groups = groups; }   // [{ label, items }], the label null for a group with no name
  kind(Sorted, false);
  function Groups(given) {
    var said = "Groups takes the groups by name, Groups({ even: [2, 4], odd: [1, 3] }), or a list of groups, Groups([[2, 4], [1, 3]]).", groups;
    function items(list) {
      if (!Array.isArray(list)) { throw new Error(said); }
      return list.map(function (item) { return itemOf(item, "Groups"); });
    }
    if (Array.isArray(given)) { groups = given.map(function (list) { return { label: null, items: items(list) }; }); } else if (given && typeof given === "object") {
      groups = Object.keys(given).map(function (label) { return { label: label, items: items(given[label]) }; });
    }
    if (!groups || !groups.length) { throw new Error(said); }
    return new Sorted(groups);
  }
  Sorted.prototype.text = function () {
    return this.groups.map(function (group) {
      var inside = group.items.map(function (item) { return show(item); }).join(", ");
      return (group.label === null ? "" : group.label + ": ") + (inside || "none");
    }).join("; ");
  };
  function sameGroup(part, group, form) {
    var rest = part.trim().replace(/\s+/g, " ");
    if (group.label !== null) {
      var label = group.label.trim().replace(/\s+/g, " ");
      if (rest.slice(0, label.length).toLowerCase() !== label.toLowerCase()) { return false; }
      rest = rest.slice(label.length).replace(/^\s*[:=]?\s*/, "");
    }
    var inside = unwrapped(rest, "()[]⦃⦄{}");
    rest = inside === null ? plainMarks(rest).trim() : inside;
    if (/^(?:|none|ninguno|ninguna|nada|∅|-)$/i.test(rest)) { return group.items.length === 0; }
    return sameItems(rest, group.items, false, form);
  }
  Sorted.prototype.matches = function (text, form) {
    var parts = String(text).split(/\s*;\s*|\s*\n\s*/).filter(function (part) { return part.trim(); }), left = this.groups.slice();
    // Groups with no names can be stated in brackets with commas between: {1, 4}, {2, 5}.
    if (parts.length === 1 && left.length > 1 && left.every(function (group) { return group.label === null; })) { parts = splitTop(plainMarks(parts[0]), false); }
    return parts.length === left.length && parts.every(function (part) {
      for (var i = 0; i < left.length; i++) {
        if (sameGroup(part, left[i], form)) { left.splice(i, 1); return true; }
      }
      return false;
    });
  };

  // --- a matrix ---

  // Matrix([[2, 2], [3, 4]]) is a matrix, row by row. Matrices add, subtract and multiply, and .det(), .inverse()
  // and .transpose() are worked exactly. It writes itself as a bmatrix, and a stated matrix is the same one when
  // each number in it is, however it is written: -\frac{3}{2}, -3/2 or -1.5.
  function Grid(rows) { this.rows = rows; }
  kind(Grid, true);
  function Matrix(rows) {
    var said = "Matrix takes its rows, each a list of numbers of the same length: Matrix([[2, 2], [3, 4]]).";
    if (rows instanceof Grid) { return rows; }
    if (!Array.isArray(rows) || !rows.length || !rows.every(function (row) { return Array.isArray(row) && row.length && row.length === rows[0].length; })) { throw new Error(said); }
    return new Grid(rows.map(function (row) { return Array.prototype.map.call(row, function (x) { return typeof x === "number" ? written(x) : fractionOf(x, "Matrix"); }); }));
  }
  Grid.prototype.tex = function () {
    return "\\begin{bmatrix} " + this.rows.map(function (row) { return row.map(function (x) { return tex(x); }).join(" & "); }).join(" \\\\ ") + " \\end{bmatrix}";
  };
  Grid.prototype.matches = function (text, form) {
    var s = String(text).replace(/\\left\s*[\[(|]|\\right\s*[\])|]/g, "").trim(), cells = null;
    var m = /^\\begin\{([bpvBV]?matrix)\}([\s\S]*)\\end\{\1\}$/.exec(s);
    if (m) {
      cells = m[2].split("\\\\").map(function (row) { return row.trim(); }).filter(function (row, i, all) { return row || i < all.length - 1; })
        .map(function (row) { return row.split("&").map(function (cell) { return cell.trim(); }); });
    } else {
      var inside = unwrapped(s, "[]()");
      if (inside !== null) {
        cells = splitTop(inside, false).map(function (row) { var one = unwrapped(row, "[]()"); return one === null ? null : splitTop(one, true); });
        if (cells.indexOf(null) >= 0) { cells = null; }
      }
    }
    var rows = this.rows;
    return !!cells && cells.length === rows.length && cells.every(function (row, i) {
      return row.length === rows[i].length && row.every(function (cell, j) { return sameOne(cell, rows[i][j], form); });
    });
  };
  Grid.prototype.entry = function (row, column) {
    var found = (this.rows[row - 1] || [])[column - 1];
    if (!found) { throw new Error("entry takes a row and a column, counted from 1."); }
    return found;
  };
  function gridOf(o, doing) { if (!(o instanceof Grid)) { throw new Error(doing + " takes another matrix."); } return o; }
  function cellByCell(a, b, doing, work) {
    gridOf(b, doing);
    if (a.rows.length !== b.rows.length || a.rows[0].length !== b.rows[0].length) { throw new Error(doing + " takes two matrices of the same size."); }
    return new Grid(a.rows.map(function (row, i) { return row.map(function (x, j) { return work(x, b.rows[i][j]); }); }));
  }
  Grid.prototype.add = function (o) { return cellByCell(this, o, "add", function (x, y) { return x.add(y); }); };
  Grid.prototype.sub = function (o) { return cellByCell(this, o, "sub", function (x, y) { return x.sub(y); }); };
  Grid.prototype.mul = function (o) {
    var mine = this.rows;
    if (!(o instanceof Grid)) { var by = fractionOf(o, "mul"); return new Grid(mine.map(function (row) { return row.map(function (x) { return x.mul(by); }); })); }
    if (mine[0].length !== o.rows.length) { throw new Error("mul: a matrix with " + mine[0].length + " columns cannot multiply one with " + o.rows.length + " rows."); }
    return new Grid(mine.map(function (row) {
      return o.rows[0].map(function (nothing, j) { return row.reduce(function (total, x, k) { return total.add(x.mul(o.rows[k][j])); }, F(0)); });
    }));
  };
  Grid.prototype.transpose = function () {
    var mine = this.rows;
    return new Grid(mine[0].map(function (nothing, j) { return mine.map(function (row) { return row[j]; }); }));
  };
  // Rows worked down to ones on the diagonal, exactly. The result has what the last columns became, and what the
  // determinant of the square on the left is: zero when it cannot be done.
  function reduced(rows, size) {
    var grid = rows.map(function (row) { return row.slice(); }), det = F(1);
    for (var at = 0; at < size; at++) {
      var pivot = at;
      while (pivot < grid.length && grid[pivot][at].n === 0n) { pivot++; }
      if (pivot === grid.length) { return { det: F(0) }; }
      if (pivot !== at) { var moved = grid[pivot]; grid[pivot] = grid[at]; grid[at] = moved; det = det.neg(); }
      var lead = grid[at][at];
      det = det.mul(lead);
      grid[at] = grid[at].map(function (x) { return x.div(lead); });
      grid.forEach(function (row, i) {
        if (i === at || row[at].n === 0n) { return; }
        var times = row[at];
        grid[i] = row.map(function (x, j) { return x.sub(times.mul(grid[at][j])); });
      });
    }
    return { det: det, grid: grid };
  }
  function square(grid, doing) {
    if (grid.rows.length !== grid.rows[0].length) { throw new Error(doing + " takes a square matrix."); }
    return grid.rows.length;
  }
  Grid.prototype.det = function () { return reduced(this.rows, square(this, "det")).det; };
  Grid.prototype.inverse = function () {
    var size = square(this, "inverse");
    var out = reduced(this.rows.map(function (row, i) { return row.concat(row.map(function (nothing, j) { return F(i === j ? 1 : 0); })); }), size);
    if (out.det.n === 0n) { throw new Error("This matrix has no inverse: its determinant is 0."); }
    return new Grid(out.grid.map(function (row) { return row.slice(size); }));
  };
  // solve([[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]]) solves equations of the first degree: each row is the
  // numbers in front of the letters, and then what they come to. It gives the value of each letter, in order.
  function solve(rows) {
    var said = "solve takes one row for each equation: the numbers in front of its letters and then what they come to. solve([[1, 1, 10], [1, -1, 2]]) is x + y = 10 and x - y = 2.";
    if (!Array.isArray(rows) || !rows.length || !rows.every(function (row) { return Array.isArray(row) && row.length === rows.length + 1; })) { throw new Error(said); }
    var out = reduced(rows.map(function (row) { return Array.prototype.map.call(row, function (x) { return typeof x === "number" ? written(x) : fractionOf(x, "solve"); }); }), rows.length);
    if (out.det.n === 0n) { throw new Error("These equations have no single solution: they have none, or more than one."); }
    return out.grid.map(function (row) { return row[rows.length]; });
  }
  // corners([[1, 1, "<=", 10], [1, 2, "<=", 14], [1, 0, ">=", 0], [0, 1, ">=", 0]]) is the corners of the region where
  // every one of the inequalities holds, as points. Each row is the numbers in front of x and y, a sign, and a number.
  function corners(rows) {
    var said = 'corners takes one row for each inequality: the numbers in front of x and y, a sign and a number. [1, 2, "<=", 14] is x + 2y ≤ 14.';
    if (!Array.isArray(rows) || rows.length < 2) { throw new Error(said); }
    var all = rows.map(function (row) {
      if (!Array.isArray(row) || row.length !== 4 || ["<=", ">=", "<", ">", "=", "≤", "≥"].indexOf(row[2]) < 0) { throw new Error(said); }
      return { a: fractionOf(row[0], "corners"), b: fractionOf(row[1], "corners"), sign: row[2], c: fractionOf(row[3], "corners") };
    });
    function holds(one, x, y) {
      var gap = one.a.mul(x).add(one.b.mul(y)).cmp(one.c);
      return one.sign === "=" ? gap === 0 : one.sign[0] === "<" || one.sign === "≤" ? gap <= 0 : gap >= 0;
    }
    var found = [];
    all.forEach(function (one, i) {
      all.slice(i + 1).forEach(function (two) {
        var out = reduced([[one.a, one.b, one.c], [two.a, two.b, two.c]], 2);
        if (out.det.n === 0n) { return; }
        var x = out.grid[0][2], y = out.grid[1][2];
        if (all.every(function (each) { return holds(each, x, y); }) && !found.some(function (p) { return p.x.eq(x) && p.y.eq(y); })) { found.push(new Tuple([x, y], false)); }
      });
    });
    return found.sort(function (p, q) { return p.x.cmp(q.x) || p.y.cmp(q.y); });
  }
  // The thing in a list for which something is greatest, or least: greatest(points, function (p) { return p.x.mul(3).add(p.y.mul(4)); }).
  function pick(list, by, way, name) {
    if (!Array.isArray(list) || !list.length) { throw new Error(name + " takes a list with something in it."); }
    var best = null, most = null;
    Array.prototype.forEach.call(list, function (item) {
      var size = exactOf(typeof by === "function" ? by(item) : item, name);
      if (most === null || compared(size, most) * way > 0) { most = size; best = item; }
    });
    return best;
  }
  function greatest(list, by) { return pick(list, by, 1, "greatest"); }
  function least(list, by) { return pick(list, by, -1, "least"); }

  // --- a statement in logic ---

  // Logic("p -> q") is "if p then q". Its signs can be written many ways: ¬ ~ \lnot \neg not, ∧ \land \wedge and,
  // ∨ \lor \vee or, → \to \rightarrow ->, ↔ \leftrightarrow <->. .converse(), .inverse() and .contrapositive()
  // turn an if-then round, .not() denies it, and .table() is its truth table read down. A stated statement is the
  // same one when it is put together the same way: p ∧ q is q ∧ p, and p → q is not q → p.
  function Formula(tree) { this.tree = tree; }   // { op: "var", name }, { op: "not", a }, { op: "and" | "or" | "if" | "iff", a, b }
  kind(Formula, true);
  function logicMarks(text) {
    return String(text).replace(/\\(?:left|right)(?![A-Za-z])/g, "")
      .replace(/\\(?:leftrightarrow|Leftrightarrow|iff)(?![A-Za-z])|<->|<=>|⇔/g, "↔")
      .replace(/\\(?:to|rightarrow|Rightarrow|implies|longrightarrow)(?![A-Za-z])|->|=>|⇒/g, "→")
      .replace(/\\(?:lnot|neg|sim)(?![A-Za-z])|[~!]/g, "¬").replace(/\\(?:land|wedge)(?![A-Za-z])|&&?/g, "∧")
      .replace(/\\(?:lor|vee)(?![A-Za-z])|\|\|?/g, "∨")
      .replace(/\bnot\b/gi, "¬").replace(/\band\b/gi, "∧").replace(/\bor\b/gi, "∨").replace(/\biff\b/gi, "↔");
  }
  function readLogic(text) {
    var s = logicMarks(text).replace(/\s+/g, ""), at = 0;
    function not() {
      if (s[at] === "¬") { at++; return { op: "not", a: not() }; }
      if (s[at] === "(") { at++; var inside = iff(); if (s[at] !== ")") { throw new Error("a bracket is not closed"); } at++; return inside; }
      if (/[A-Za-z]/.test(s[at] || "")) { return { op: "var", name: s[at++] }; }
      throw new Error("cannot read this as logic");
    }
    function chain(next, mark, op) {
      return function () { var left = next(); while (s[at] === mark) { at++; left = { op: op, a: left, b: next() }; } return left; };
    }
    var and = chain(not, "∧", "and"), or = chain(and, "∨", "or");
    function then() { var left = or(); if (s[at] === "→") { at++; return { op: "if", a: left, b: then() }; } return left; }
    function iff() { var left = then(); while (s[at] === "↔") { at++; left = { op: "iff", a: left, b: then() }; } return left; }
    var tree = iff();
    if (at < s.length) { throw new Error("cannot read all of this as logic"); }
    return tree;
  }
  function Logic(given) {
    if (given instanceof Formula) { return given; }
    if (typeof given !== "string") { throw new Error('Logic takes a statement as it is written: Logic("p -> q").'); }
    try { return new Formula(readLogic(given)); } catch (error) { throw new Error('Logic("' + given + '"): ' + error.message + ". Write letters with not, and, or, -> and <-> between them."); }
  }
  var RANK = { "iff": 1, "if": 2, "or": 3, "and": 4, "not": 5, "var": 6 }, SIGN = { "and": "\\land", "or": "\\lor", "if": "\\to", "iff": "\\leftrightarrow" };
  function logicTex(node, above, right) {
    if (node.op === "var") { return node.name; }
    if (node.op === "not") { return "\\lnot " + logicTex(node.a, 5); }
    // A part gets brackets when what it stands in binds tighter, or as tightly but is another sign, and on the
    // side an if-then does not group from.
    var text = logicTex(node.a, RANK[node.op], false) + " " + SIGN[node.op] + " " + logicTex(node.b, RANK[node.op], true), mine = RANK[node.op];
    var bare = above === undefined || mine > above || (mine === above && (node.op === "and" || node.op === "or" || (node.op === "if" && right)));
    return bare ? text : "(" + text + ")";
  }
  function logicKey(node) {
    if (node.op === "var") { return node.name; }
    if (node.op === "not") { return "(¬" + logicKey(node.a) + ")"; }
    if (node.op === "if") { return "(→" + logicKey(node.a) + logicKey(node.b) + ")"; }
    var parts = [];
    (function gather(one) { if (one.op === node.op) { gather(one.a); gather(one.b); } else { parts.push(logicKey(one)); } })(node);
    return "(" + node.op + parts.sort().join("") + ")";
  }
  // logicTex puts brackets round a part of the same sign only where the grouping needs them, so and/or of three reads p ∧ q ∧ r.
  Formula.prototype.tex = function () { return logicTex(this.tree); };
  Formula.prototype.matches = function (text) {
    try { return logicKey(readLogic(text)) === logicKey(this.tree); } catch (error) { return false; }
  };
  function denied(node) { return { op: "not", a: node }; }
  function ifThen(formula, doing) {
    if (formula.tree.op !== "if") { throw new Error(doing + " is for an if-then statement, such as p -> q."); }
    return formula.tree;
  }
  Formula.prototype.converse = function () { var t = ifThen(this, "converse"); return new Formula({ op: "if", a: t.b, b: t.a }); };
  Formula.prototype.inverse = function () { var t = ifThen(this, "inverse"); return new Formula({ op: "if", a: denied(t.a), b: denied(t.b) }); };
  Formula.prototype.contrapositive = function () { var t = ifThen(this, "contrapositive"); return new Formula({ op: "if", a: denied(t.b), b: denied(t.a) }); };
  Formula.prototype.not = function () { return new Formula(denied(this.tree)); };
  ["and", "or", "implies", "iff"].forEach(function (name) {
    Formula.prototype[name] = function (o) { return new Formula({ op: name === "implies" ? "if" : name, a: this.tree, b: Logic(o).tree }); };
  });
  function logicLetters(node, out) {
    if (node.op === "var") { if (out.indexOf(node.name) < 0) { out.push(node.name); } } else { logicLetters(node.a, out); if (node.b) { logicLetters(node.b, out); } }
    return out;
  }
  function logicValue(node, values) {
    switch (node.op) {
      case "var":
        if (typeof values[node.name] !== "boolean") { throw new Error("No truth value was given for " + node.name + "."); }
        return values[node.name];
      case "not": return !logicValue(node.a, values);
      case "and": return logicValue(node.a, values) && logicValue(node.b, values);
      case "or": return logicValue(node.a, values) || logicValue(node.b, values);
      case "if": return !logicValue(node.a, values) || logicValue(node.b, values);
      default: return logicValue(node.a, values) === logicValue(node.b, values);
    }
  }
  Formula.prototype.letters = function () { return logicLetters(this.tree, []).sort(); };
  Formula.prototype.value = function (values) { return logicValue(this.tree, values || {}); };
  // Every row of a truth table over these letters, the first letter true first: TT, TF, FT, FF.
  function truthRows(letters) {
    var rows = [];
    if (letters.length > 6) { throw new Error("A truth table here takes six letters at most."); }
    for (var i = 0; i < (1 << letters.length); i++) {
      var values = {};
      letters.forEach(function (letter, at) { values[letter] = !(i & (1 << (letters.length - 1 - at))); });
      rows.push(values);
    }
    return rows;
  }
  Formula.prototype.table = function () {
    var tree = this.tree;
    return new Row(truthRows(this.letters()).map(function (values) { return logicValue(tree, values) ? "T" : "F"; }));
  };
  Formula.prototype.equivalent = function (o) {
    var mine = this.tree, theirs = Logic(o).tree;
    return truthRows(logicLetters(theirs, logicLetters(mine, [])).sort()).every(function (values) { return logicValue(mine, values) === logicValue(theirs, values); });
  };
  Formula.prototype.always = function () { var tree = this.tree; return truthRows(this.letters()).every(function (values) { return logicValue(tree, values); }); };

  /* ---------- standard methods a check can call ---------- */

  // A number a method takes, as a plain decimal: for the methods that work in decimals and are rounded afterwards.
  function numberOf(x, doing) {
    if (typeof x === "number") {
      if (isNaN(x)) { throw new Error(doing + " was handed something that is not a number."); }
      return x;
    }
    if (x instanceof Fn) { return x.toNumber(); }
    return approx(exactOf(x, doing));
  }
  // A whole number as a plain one where plain arithmetic keeps it exact, so that a check can go on with + and *.
  function plainOr(value) { return value.d === 1n && value.n <= 9007199254740991n && value.n >= -9007199254740991n ? Number(value.n) : value; }
  // A number a check hands over, exactly: 0.25 written there is one quarter, and "2 1/2" is five halves.
  function taken(x, doing) { return typeof x === "number" ? written(x) : fractionOf(x, doing); }

  // --- whole parts, rounding up and down, and what is left over ---

  // A decimal the computer worked out carries a small error: 0.7 / 0.1 comes to 6.999999999999999, and its whole
  // part would be 6. So one too near a whole number to call is refused, and so is one too near a half for rounding.
  function settled(x, doing, half) {
    if (typeof x !== "number" || !isFinite(x) || Number.isInteger(x)) { return; }
    var at = half ? x - 0.5 : x, near = Math.round(at);
    if (Math.abs(at - near) < 1e-9 * Math.max(1, Math.abs(near))) {
      throw new Error(doing + ": " + x + " is too near " + (half ? "the middle of " + near + " and " + (near + 1) : near) + " for a decimal the computer worked out to settle: " +
        (half ? '0.285 * 100 comes to 28.499999999999996. Round it exactly, with F: rounded(F("0.285").mul(100)).'
          : '0.7 / 0.1 comes to 6.999999999999999. Work it exactly, with F: F("0.7").div("0.1").'));
    }
  }
  F.prototype.floor = function () { var whole = this.n / this.d; return F(this.n < 0n && this.n % this.d !== 0n ? whole - 1n : whole); };
  F.prototype.ceil = function () { return this.neg().floor().neg(); };
  F.prototype.abs = function () { return this.n < 0n ? this.neg() : this; };
  // What is left over, never below zero for a divisor above zero: F(-17).mod(5) is 3.
  F.prototype.mod = function (by) {
    by = f(by);
    if (by.n === 0n) { throw new Error("divides by zero"); }
    return this.sub(by.mul(this.div(by).floor()));
  };
  F.prototype.tex = function (form) { return tex(this, form); };
  F.prototype.show = function (form) { return show(this, form); };
  // The multiple of a step just below a number with a root or π in it, found from the exact number.
  function stepBelow(value, step) {
    var count = floorDiv(stepsIn(value, step)[0], 1000000n);
    for (var tries = 0; tries < 6; tries++) {
      if (value.cmp(F(count).mul(step)) < 0) { count -= 1n; } else if (value.cmp(F(count + 1n).mul(step)) >= 0) { count += 1n; } else { return F(count); }
    }
    throw new Error("Could not round " + value + ".");
  }
  // How many whole steps there are in a value, going down or up.
  function wholeSteps(value, step, up, doing) {
    if (value instanceof Surd || value instanceof Exact) { var below = stepBelow(value, step); return up ? below.add(1) : below; }
    if (typeof value === "number" && !Number.isSafeInteger(value)) {
      if (!isFinite(value)) { throw new Error(nothingToRound(value)); }
      if (Number.isInteger(value)) { throw new Error(tooLarge(value)); }
      var count = held(value).div(step);
      settled(count.toNumber(), doing);
      return up ? count.ceil() : count.floor();
    }
    var exact = (typeof value === "string" ? fractionOf(value, doing) : f(value)).div(step);
    return up ? exact.ceil() : exact.floor();
  }
  // floor(F(7, 2)) is 3 and ceil(F(7, 2)) is 4: the whole number just below, and just above.
  function floor(x) { return plainOr(wholeSteps(x, F(1), false, "floor")); }
  function ceil(x) { return plainOr(wholeSteps(x, F(1), true, "ceil")); }
  // mod(-17, 5) is 3: what is left over when one number is divided by another, never below zero.
  function mod(a, b) {
    if (a === undefined || b === undefined) { throw new Error("mod takes a number and what to divide it by: mod(17, 5) is 2."); }
    var out = taken(a, "mod").mod(taken(b, "mod"));
    return typeof a === "number" && typeof b === "number" ? plainOr(out) : out;
  }
  // Math as a check has it, with floor, ceil, trunc and round refusing a decimal too near the line to call.
  var CheckMath = (function () {
    var out = {};
    Object.getOwnPropertyNames(Math).forEach(function (name) { out[name] = Math[name]; });
    ["floor", "ceil", "trunc", "round"].forEach(function (name) {
      out[name] = function (x) { settled(x, "Math." + name + "(" + x + ")", name === "round"); return Math[name](x); };
    });
    return Object.freeze(out);
  })();

  /* ---------- angles: exact sines, cosines and tangents, and every angle that has one ---------- */

  // An angle is a number, in radians: PI.div(6), or degrees(30), which is the same angle. inDegrees(PI.div(6)) is 30.
  // sin, cos and tan of an angle are exact wherever square roots can write them down: at every multiple of 3°
  // (π/60), and at an angle halved once or twice from one of those. sin(PI.div(3)) is √3/2, cos(degrees(15)) is
  // (√6 + √2)/4 and tan(PI.div(8)) is √2 − 1. sec, csc and cot are one over those. Any other angle is refused, and
  // is a decimal's work: rounded(Math.sin(x), 0.001).
  function fromDegrees(x) { return amountOf(x, "degrees").mul(PI).div(180); }
  function inDegrees(x) { return x instanceof Repeating ? x.inDegrees() : exactOf(x, "inDegrees").mul(180).div(PI); }
  // A number a check hands over, where a decimal written there is that decimal: degrees(22.5).
  function amountOf(x, what) { return typeof x === "number" && isFinite(x) ? written(x) : exactOf(x, what); }
  function floorOfFraction(x) { var q = x.n / x.d; return F(x.n < 0n && x.n % x.d !== 0n ? q - 1n : q); }
  // The largest whole number that is no more than a number of any kind.
  function floorOfReal(x) {
    if (x instanceof F) { return floorOfFraction(x); }
    var n = Math.floor(approx(x));
    while (F(n).cmp(x) > 0) { n -= 1; }
    while (F(n + 1).cmp(x) <= 0) { n += 1; }
    return F(n);
  }
  var SINES = null, TANGENTS = null, NOT_EXACT = "not exact", NO_VALUE = "no value";
  // The sines and tangents that are written the usual way, by their angle in degrees from 0° to 90°.
  function sineTable() {
    if (!SINES) {
      var r2 = rootOf(2), r3 = rootOf(3), r5 = rootOf(5), r6 = rootOf(6);
      SINES = {
        "0": F(0), "15": r6.sub(r2).div(4), "18": r5.sub(1).div(4), "45/2": rootOf(F(2).sub(r2)).div(2), "30": F(1, 2),
        "36": rootOf(F(10).sub(r5.mul(2))).div(4), "45": r2.div(2), "54": r5.add(1).div(4), "60": r3.div(2),
        "135/2": rootOf(F(2).add(r2)).div(2), "72": rootOf(F(10).add(r5.mul(2))).div(4), "75": r6.add(r2).div(4), "90": F(1)
      };
      TANGENTS = {
        "0": F(0), "15": F(2).sub(r3), "18": rootOf(F(25).sub(r5.mul(10))).div(5), "45/2": r2.sub(1), "30": r3.div(3),
        "36": rootOf(F(5).sub(r5.mul(2))), "45": F(1), "54": rootOf(F(25).add(r5.mul(10))).div(5), "60": r3,
        "135/2": r2.add(1), "72": rootOf(F(5).add(r5.mul(2))), "75": F(2).add(r3)
      };
    }
    return SINES;
  }
  // The sine of an angle given in degrees, a fraction. deep: how many times the angle was halved to get here.
  function sineOf(deg, deep) {
    var a = deg.sub(F(360).mul(floorOfFraction(deg.div(360))));   // from 0° up to 360°
    if (a.gt(180)) { return sineOf(a.sub(180), deep).neg(); }
    if (a.gt(90)) { a = F(180).sub(a); }
    // Each one worked out is kept beside the usual ones, so it is worked out once.
    var table = sineTable(), key = String(a);
    if (has(table, key)) { return table[key]; }
    if (a.d === 1n && a.n % 3n === 0n) {
      // A multiple of 3° is that many 18°s less that many 15°s, and sin(A − B) is sin A cos B − cos A sin B.
      var A = F(a.n / 3n * 18n), B = F(a.n / 3n * 15n);
      table[key] = sineOf(A, deep).mul(cosineOf(B, deep)).sub(cosineOf(A, deep).mul(sineOf(B, deep)));
      return table[key];
    }
    if (deep >= 2) { throw new Error(NOT_EXACT); }
    // Half of an angle: its sine squared is (1 − the cosine of the whole angle)/2, and from 0° to 90° a sine is
    // not below zero. The angle is one halved at most twice here, whichever way it was come to.
    var half = rootOf(F(1).sub(cosineOf(a.mul(2), deep + 1)).div(2));
    if (deep === 0) { table[key] = half; }
    return half;
  }
  function cosineOf(deg, deep) { return sineOf(deg.add(90), deep); }
  function tangentOf(deg) {
    var a = deg.sub(F(180).mul(floorOfFraction(deg.div(180))));   // from 0° up to 180°
    if (a.eq(90)) { throw new Error(NO_VALUE); }
    if (a.gt(90)) { return tangentOf(F(180).sub(a)).neg(); }
    sineTable();
    if (!has(TANGENTS, String(a))) { TANGENTS[String(a)] = sineOf(a, 0).div(cosineOf(a, 0)); }
    return TANGENTS[String(a)];
  }
  function oneOverOf(value) { if (isZero(value)) { throw new Error(NO_VALUE); } return F(1).div(value); }
  var TRIG = {
    sin: function (deg) { return sineOf(deg, 0); },
    cos: function (deg) { return cosineOf(deg, 0); },
    tan: tangentOf,
    sec: function (deg) { return oneOverOf(cosineOf(deg, 0)); },
    csc: function (deg) { return oneOverOf(sineOf(deg, 0)); },
    cot: function (deg) { return tangentOf(F(90).sub(deg)); }
  };
  var WORKED = {};
  function trig(name) {
    return function (angle) {
      var deg = amountOf(angle, name).mul(180).div(PI);
      if (!(deg instanceof F)) {
        throw new Error(name + " takes an angle in radians that is a fraction of π: " + name + "(PI.div(6)), or " + name + "(degrees(30)). For any other angle, work in decimals with Math and rounded().");
      }
      // An angle and the same angle a full turn on have one value, which is worked out once.
      var turned = deg.sub(F(360).mul(floorOfFraction(deg.div(360)))), key = name + " " + turned;
      try {
        if (!has(WORKED, key)) { WORKED[key] = TRIG[name](turned); }
        return WORKED[key];
      } catch (error) {
        if (error.message === NO_VALUE) { throw new Error(name + " has no value at " + deg + "°."); }
        throw new Error(name + " of " + deg + "° is not kept exact here. Exact values are for the multiples of 3° (π/60) and for those halved once or twice. For a decimal, use Math and rounded().");
      }
    };
  }
  var sin = trig("sin"), cos = trig("cos"), tan = trig("tan"), sec = trig("sec"), csc = trig("csc"), cot = trig("cot");

  // asin(F(1, 2)) is π/6: the angle from −π/2 to π/2 with that sine. acos gives the one from 0 to π and atan the one
  // between −π/2 and π/2. The angle is found near enough from a decimal, and is handed back only when its sine,
  // worked out exactly, is the number given. A number that is the sine of no angle kept exact here is refused.
  function inverse(name, of) {
    var whole = function (value) {
      var x = exactOf(value, name);
      if (name !== "atan" && (x.cmp(1) > 0 || x.cmp(-1) < 0)) { throw new Error(name + " takes a number from -1 to 1, and " + x + " is not one."); }
      var near = Math[name](approx(x)) * 180 / Math.PI, steps = Math.round(near / 0.75), found = false;
      if (Math.abs(near - steps * 0.75) < 0.0001) {
        try { found = of(F(steps * 3, 4)).eq(x); } catch (error) { found = false; }
      }
      if (!found) {
        throw new Error(name + "(" + x + ") is not an angle kept exact here: a multiple of 3° (π/60), or one of those halved once or twice. For a decimal, in radians: rounded(Math." + name + "(x), 0.001).");
      }
      return F(steps * 3, 4).mul(PI).div(180);
    };
    return whole;
  }
  var asin = inverse("asin", TRIG.sin), acos = inverse("acos", TRIG.cos), atan = inverse("atan", TRIG.tan);
  // asin.all(F(1, 2)) is every angle whose sine is 1/2: π/6 + 2πk and 5π/6 + 2πk. It takes one number or a list of
  // them, as the roots of a polynomial in sin x are, and a number that is the sine of no angle adds nothing.
  function everyAngle(name, families) {
    return function (values) {
      var list = values instanceof List ? values.items : Array.isArray(values) ? values : [values], out = [];
      list.forEach(function (value) {
        var x = exactOf(value, name + ".all");
        if (name !== "atan" && (x.cmp(1) > 0 || x.cmp(-1) < 0)) { return; }
        out = out.concat(families(x));
      });
      return repeatingOf(out, "", "k");
    };
  }
  var TURN = PI.mul(2);
  asin.all = everyAngle("asin", function (x) { var a = asin(x); return [{ base: a, period: TURN }, { base: PI.sub(a), period: TURN }]; });
  acos.all = everyAngle("acos", function (x) { var a = acos(x); return [{ base: a, period: TURN }, { base: a.neg(), period: TURN }]; });
  atan.all = everyAngle("atan", function (x) { return [{ base: atan(x), period: PI }]; });

  // Every(PI.div(6), PI.mul(2)) is π/6 + 2πk: a number and every whole number of steps from it, both ways.
  // Every(30, 360, "°") is 30° + 360°k. Several come together with .and(), and the whole is one set of numbers: it
  // is written with the fewest starts and the shortest step that say it, so π/2 + 2πk and 3π/2 + 2πk are π/2 + πk.
  // A stated answer is the same when it names the same set, in any order and with any letter: 2k\pi + \frac{\pi}{6},
  // x = \frac{5\pi}{6} + 2\pi n, \pm \frac{\pi}{3} + 2\pi k.
  // families: [{ base, period }], each base from 0 up to the period, in order. unit: "°" or "". named: the letter.
  function Repeating(families, unit, named) { this.families = families; this.unit = unit; this.named = named; }
  kind(Repeating, true);
  var STARTS_MOST = 360;
  function repeatingOf(families, unit, named) {
    if (!families.length) { return new Repeating([], unit, named); }
    var first = families[0].period, steps = [], shared = F(1);
    families.forEach(function (family) {
      if (isZero(family.period)) { throw new Error("Every takes a step that is not zero."); }
      var ratio = family.period.div(first);
      if (!(ratio instanceof F)) { throw new Error("These steps do not fit together: no step is a whole number of both " + first + " and " + family.period + "."); }
      steps.push(ratio.abs());
      // The least number that every step goes into: for fractions, the least for the tops over the greatest for the bottoms.
      shared = F(lcm(shared.n, ratio.abs().n), gcd(shared.d, ratio.abs().d));
    });
    var length = first.mul(shared), starts = [];
    if (signOfReal(length) < 0) { length = length.neg(); }
    function within(x) { return x.sub(length.mul(floorOfReal(x.div(length)))); }
    function held(x) { return starts.some(function (start) { return start.eq(x); }); }
    families.forEach(function (family, i) {
      var count = shared.div(steps[i]);
      if (count.n > BigInt(STARTS_MOST)) { throw new Error("These come to more than " + STARTS_MOST + " starts in one turn, which is more than is kept here."); }
      for (var j = 0; j < Number(count.n); j++) {
        var start = within(family.base.add(family.period.mul(j)));
        if (!held(start)) { starts.push(start); }
      }
    });
    if (starts.length > STARTS_MOST) { throw new Error("These come to more than " + STARTS_MOST + " starts in one turn, which is more than is kept here."); }
    // The shortest step that carries the whole set onto itself.
    var step = length;
    for (var parts = starts.length; parts > 1; parts--) {
      if (starts.length % parts) { continue; }
      var shorter = length.div(parts);
      if (starts.every(function (start) { return held(within(start.add(shorter))); })) { step = shorter; break; }
    }
    var kept = starts.filter(function (start) { return start.cmp(step) < 0; }).sort(compared);
    return new Repeating(kept.map(function (start) { return { base: start, period: step }; }), unit, named);
  }
  function Every(base, period, unit) {
    if (base === undefined || period === undefined || (unit !== undefined && unit !== "°")) {
      throw new Error('Every takes where to start and the step: Every(PI.div(6), PI.mul(2)) is π/6 + 2πk, and Every(30, 360, "°") is 30° + 360°k.');
    }
    return repeatingOf([{ base: amountOf(base, "Every"), period: amountOf(period, "Every") }], unit || "", "k");
  }
  function repeatingWith(o, doing) {
    if (!(o instanceof Repeating)) { throw new Error(doing + " takes another answer of this kind, as asin.all(F(1, 2)) or Every(0, PI) is."); }
    return o;
  }
  Repeating.prototype.and = function (o) {
    if (repeatingWith(o, "and").unit !== this.unit) { throw new Error("and takes two answers that are both in degrees or both in radians."); }
    return repeatingOf(this.families.concat(o.families), this.unit, this.named);
  };
  // Every number in it moved or scaled: asin.all(F(1, 2)).div(2) is every x with sin 2x = 1/2.
  function eachFamily(self, doing, base, period) {
    return function (by) {
      var c = amountOf(by, doing);
      if (period && isZero(c)) { throw new Error(doing + " takes a number that is not zero."); }
      return repeatingOf(self.families.map(function (family) {
        return { base: base(family.base, c), period: period ? period(family.period, c) : family.period };
      }), self.unit, self.named);
    };
  }
  Repeating.prototype.add = function (by) { return eachFamily(this, "add", function (x, c) { return x.add(c); })(by); };
  Repeating.prototype.sub = function (by) { return eachFamily(this, "sub", function (x, c) { return x.sub(c); })(by); };
  Repeating.prototype.mul = function (by) { var times = function (x, c) { return x.mul(c); }; return eachFamily(this, "mul", times, times)(by); };
  Repeating.prototype.div = function (by) { var over = function (x, c) { return x.div(c); }; return eachFamily(this, "div", over, over)(by); };
  Repeating.prototype.inDegrees = function () {
    if (this.unit) { return this; }
    var turned = function (x) { return x.mul(180).div(PI); };
    return repeatingOf(this.families.map(function (family) { return { base: turned(family.base), period: turned(family.period) }; }), "°", this.named);
  };
  // The letter it is written with: asin.all(F(1, 2)).letter("n") is π/6 + 2πn, 5π/6 + 2πn.
  Repeating.prototype.letter = function (name) {
    if (typeof name !== "string" || !/^[a-z]$/.test(name) || name === "i") { throw new Error('letter takes one small letter: letter("n").'); }
    return new Repeating(this.families, this.unit, name);
  };
  // The ones in a stretch, in order: asin.all(F(1, 2)).within(0, PI.mul(2)) is π/6 and 5π/6. The stretch takes in
  // its low end and not its high one, as 0 ≤ x < 2π does, unless it is told otherwise: within(0, PI.mul(2), "[]").
  Repeating.prototype.within = function (low, high, ends) {
    ends = ends === undefined ? "[)" : String(ends);
    if (low === undefined || high === undefined || !/^[(\[][)\]]$/.test(ends)) {
      throw new Error('within takes the two ends of a stretch, and how each is closed if not as 0 ≤ x < 2π is: within(0, PI.mul(2)), or within(0, PI.mul(2), "[]").');
    }
    var from = amountOf(low, "within"), to = amountOf(high, "within"), found = [];
    this.families.forEach(function (family) {
      var k = floorOfReal(from.sub(family.base).div(family.period));
      for (var at = family.base.add(family.period.mul(k)); ; at = at.add(family.period)) {
        var past = at.cmp(to), before = at.cmp(from);
        if (past > 0 || (past === 0 && ends[1] === ")")) { break; }
        if (before > 0 || (before === 0 && ends[0] === "[")) { found.push(at); }
        if (found.length > 1000) { throw new Error("within: more than 1,000 of these are in that stretch."); }
      }
    });
    return found.sort(compared);
  };
  Repeating.prototype.tex = function () {
    if (!this.families.length) { return "\\text{no solution}"; }
    var mark = this.unit ? "^\\circ" : "", named = this.named;
    return this.families.map(function (family) {
      var size = tex(family.period) + mark;
      var step = family.period instanceof F && family.period.eq(1) && !mark ? named : size + (/[a-z]$/.test(size) ? " " : "") + named;
      return isZero(family.base) ? step : tex(family.base) + mark + " + " + step;
    }).join(", ");
  };
  // A stated family is read as math with one letter in it, and is a start and a step when it rises by the same
  // amount for each one the letter goes up. The letter is a factor of one term, as i is in a complex number.
  var DEGREE_MARK = /\^\s*\{?\s*\\circ\s*\}?|°/g, LABEL = /^\s*(?:[a-zA-Z]|\\theta|θ)\s*=\s*/;
  var WHOLE_K = /(?:,|\\text\{[^{}]*\}|\\quad|\;|\\,|\s)*[a-z]\s*(?:\\in|∈)\s*(?:\\mathbb\s*\{\s*Z\s*\}|\\Z|ℤ)\s*$/;
  var ANY_WHOLE = /(?:,\s*)?\\text\s*\{[^{}]*(?:integer|whole number|entero)[^{}]*\}\s*[a-z]?\s*\.?\s*$/i;
  function lettersIn(node, found) {
    if (node.t === "sym") { found[node.v] = true; }
    if (node.a) { lettersIn(node.a, found); }
    if (node.b) { lettersIn(node.b, found); }
    return found;
  }
  function familyOf(part) {
    var tree = readMath(part.replace(LABEL, "")), names = Object.keys(lettersIn(tree, {}));
    if (names.length !== 1 || !letterInPlace(tree, names[0], true) || !sumWrittenOut(withoutLetter(tree))) { return null; }
    function at(n) {
      return constantOf((function put(node) {
        if (node.t === "sym") { return { t: "num", v: F(n) }; }
        if (node.t === "num" || node.t === "pi") { return node; }
        var out = { t: node.t, a: put(node.a) };
        if (node.b) { out.b = put(node.b); }
        if (node.n) { out.n = node.n; }
        return out;
      })(tree));
    }
    var base = at(0), period = at(1).sub(base);
    return isZero(period) || !at(2).sub(at(1)).eq(period) ? null : { base: base, period: period };
  }
  Repeating.prototype.matches = function (text) {
    var inside = String(text).trim().replace(WHOLE_K, "").replace(ANY_WHOLE, ""), self = this;
    // With no number in it, it is stated in words, as an interval with nothing in it is.
    if (!this.families.length) { return /^(?:no solution|no solutions|none|∅|\\varnothing|\\emptyset|sin solución|ninguna)$/i.test(plainMarks(inside).trim()); }
    // An answer in degrees says so, and one in radians does not.
    if (!!this.unit !== DEGREE_MARK.test(inside)) { DEGREE_MARK.lastIndex = 0; return false; }
    DEGREE_MARK.lastIndex = 0;
    inside = inside.replace(DEGREE_MARK, "");
    try {
      var families = eitherSign(splitTop(inside, false)).map(familyOf);
      if (!families.length || families.indexOf(null) >= 0) { return false; }
      var stated = repeatingOf(families, this.unit, this.named);
      return stated.families.length === this.families.length && stated.families.every(function (family, i) {
        return family.period.eq(self.families[i].period) && family.base.eq(self.families[i].base);
      });
    } catch (error) {
      return false;
    }
  };

  // --- counting ---

  function countOf(x, doing) {
    var n = wholeOf(x, doing);
    if (n < 0 || n > 5000) { throw new Error(doing + " takes a whole number from 0 to 5,000."); }
    return BigInt(n);
  }
  // factorial(5) is 120. arrange(5, 2) is 20, the ways to put 2 of 5 things in order, and choose(5, 2) is 10, the
  // ways to pick 2 of 5 when order does not count. Each is exact however large it is.
  function falling(n, r) { var out = 1n; for (var i = 0n; i < r; i++) { out *= n - i; } return out; }
  // With a letter for n they are polynomials: choose(P("n"), 2) is n(n − 1)/2, and arrange(P("n"), 2) is n(n − 1).
  function withLetter(n) { return n instanceof Poly && n.letters().length > 0; }
  function factorial(n) {
    if (withLetter(n)) { return new Factorial(n); }
    n = countOf(n instanceof Poly ? n.constant() : n, "factorial");
    return F(falling(n, n));
  }
  function arrange(n, r) {
    if (withLetter(n)) { return fallingOf(n, smallCount(r, "arrange")); }
    n = countOf(n, "arrange"); r = countOf(r, "arrange");
    if (r > n) { throw new Error("arrange(" + n + ", " + r + "): there are only " + n + " things to arrange."); }
    return F(falling(n, r));
  }
  function choose(n, r) {
    if (withLetter(n)) { var picked = smallCount(r, "choose"); return fallingOf(n, picked).div(F(falling(BigInt(picked), BigInt(picked)))); }
    n = countOf(n, "choose"); r = countOf(r, "choose");
    if (r > n) { throw new Error("choose(" + n + ", " + r + "): there are only " + n + " things to choose from."); }
    return F(falling(n, r), falling(r, r));
  }

  // --- statistics ---

  // Data([9, 72, 105, 64, 8]) is a set of numbers. Its measures are exact: .mean(), .median(), .mode(), .range(),
  // .min(), .max(), .q1(), .q3(), .iqr(), .five(), .mad(), .variance(kind), .sd(kind) and .outliers().
  // The quartiles are the medians of the lower and upper halves, the middle value left out of both when the count
  // is odd, which is how school texts and most calculators find them. .q1("inclusive") keeps it in both.
  // .line(ys) is the line of best fit through these as x and those as y, and .r(ys) how strongly they go together.
  function Numbers(values) { this.values = values; }
  function Data() {
    var given = listOf(arguments);
    if (!given.length) { throw new Error("Data takes a list of numbers: Data([9, 72, 105, 64, 8])."); }
    return new Numbers(given.map(function (x) { return taken(x, "Data"); }));
  }
  function byValue(a, b) { return a.cmp(b); }
  function middle(sorted) {
    var half = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[half] : sorted[half - 1].add(sorted[half]).div(2);
  }
  function added(values) { return values.reduce(function (a, b) { return a.add(b); }, F(0)); }
  Object.defineProperty(Numbers.prototype, "count", { get: function () { return this.values.length; } });
  Numbers.prototype.list = function () { return this.values.slice(); };
  Numbers.prototype.sorted = function () { return this.values.slice().sort(byValue); };
  Numbers.prototype.sum = function () { return added(this.values); };
  Numbers.prototype.mean = function () { return this.sum().div(this.count); };
  Numbers.prototype.median = function () { return middle(this.sorted()); };
  Numbers.prototype.min = function () { return this.sorted()[0]; };
  Numbers.prototype.max = function () { return this.sorted()[this.count - 1]; };
  Numbers.prototype.range = function () { return this.max().sub(this.min()); };
  // How often a value comes up.
  Numbers.prototype.frequency = function (value) { var one = taken(value, "frequency"); return this.values.filter(function (x) { return x.eq(one); }).length; };
  // The values that come up most often, from least to greatest. None when every value comes up as often as the rest.
  Numbers.prototype.mode = function () {
    var runs = [];
    this.sorted().forEach(function (x) {
      var last = runs[runs.length - 1];
      if (last && last.value.eq(x)) { last.times += 1; } else { runs.push({ value: x, times: 1 }); }
    });
    var most = Math.max.apply(null, runs.map(function (run) { return run.times; }));
    if (runs.length > 1 && runs.every(function (run) { return run.times === most; })) { return []; }
    return runs.filter(function (run) { return run.times === most; }).map(function (run) { return run.value; });
  };
  function halves(data, how) {
    if (how !== undefined && how !== "inclusive" && how !== "exclusive") { throw new Error('The quartiles are found "exclusive" (the middle value left out of both halves) or "inclusive".'); }
    var sorted = data.sorted(), size = sorted.length, half = Math.floor(size / 2), keep = how === "inclusive" && size % 2 ? 1 : 0;
    if (size < 2) { throw new Error("Quartiles take two numbers or more."); }
    return { low: sorted.slice(0, half + keep), high: sorted.slice(size - half - keep) };
  }
  Numbers.prototype.q1 = function (how) { return middle(halves(this, how).low); };
  Numbers.prototype.q3 = function (how) { return middle(halves(this, how).high); };
  Numbers.prototype.iqr = function (how) { return this.q3(how).sub(this.q1(how)); };
  // The five numbers of a box plot, in order: the least, the first quartile, the median, the third quartile, the greatest.
  Numbers.prototype.five = function (how) { return [this.min(), this.q1(how), this.median(), this.q3(how), this.max()]; };
  // The values more than one and a half times the interquartile range beyond a quartile.
  Numbers.prototype.outliers = function (how) {
    var reach = this.iqr(how).mul(F(3, 2)), low = this.q1(how).sub(reach), high = this.q3(how).add(reach);
    return this.sorted().filter(function (x) { return x.lt(low) || x.gt(high); });
  };
  // The mean distance of the values from their mean.
  Numbers.prototype.mad = function () {
    var mean = this.mean();
    return added(this.values.map(function (x) { return x.sub(mean).abs(); })).div(this.count);
  };
  function spread(data, kind, doing) {
    if (kind !== "sample" && kind !== "population") {
      throw new Error(doing + ' takes which one is meant: "sample" divides by one less than the count, and "population" by the count.');
    }
    if (kind === "sample" && data.count < 2) { throw new Error(doing + " of a sample takes two numbers or more."); }
    var mean = data.mean();
    return added(data.values.map(function (x) { return x.sub(mean).mul(x.sub(mean)); })).div(data.count - (kind === "sample" ? 1 : 0));
  }
  // A square root kept exact where it can be, and else as a decimal to round.
  function rootOr(value) { try { return rootOf(value); } catch (error) { return Math.sqrt(value.toNumber()); } }
  Numbers.prototype.variance = function (kind) { return spread(this, kind, "variance"); };
  Numbers.prototype.sd = function (kind) { return rootOr(spread(this, kind, "sd")); };
  function paired(data, ys, doing) {
    var other = ys instanceof Numbers ? ys : Data(ys);
    if (other.count !== data.count || data.count < 2) { throw new Error(doing + " takes as many y values as there are x values, two or more."); }
    var mx = data.mean(), my = other.mean(), sxx = F(0), syy = F(0), sxy = F(0);
    data.values.forEach(function (x, i) {
      var dx = x.sub(mx), dy = other.values[i].sub(my);
      sxx = sxx.add(dx.mul(dx)); syy = syy.add(dy.mul(dy)); sxy = sxy.add(dx.mul(dy));
    });
    if (sxx.n === 0n) { throw new Error(doing + ": the x values are all the same."); }
    return { mx: mx, my: my, sxx: sxx, syy: syy, sxy: sxy };
  }
  // The least-squares line: .slope and .intercept, exact, .at(x) for the value it predicts, .equation() for y = mx + b.
  Numbers.prototype.line = function (ys) {
    var sums = paired(this, ys, "line"), slope = sums.sxy.div(sums.sxx), intercept = sums.my.sub(slope.mul(sums.mx));
    return {
      slope: slope, intercept: intercept,
      at: function (x) { return slope.mul(taken(x, "at")).add(intercept); },
      equation: function (step) {
        var m = step === undefined ? slope : rounded(slope, step), b = step === undefined ? intercept : rounded(intercept, step);
        return new Equation(P("y"), P("x").mul(m).add(b));
      }
    };
  };
  Numbers.prototype.r = function (ys) {
    var sums = paired(this, ys, "r");
    if (sums.syy.n === 0n) { throw new Error("r: the y values are all the same."); }
    var under = rootOr(sums.sxx.mul(sums.syy));
    return typeof under === "number" ? sums.sxy.toNumber() / under : sums.sxy.div(under);
  };

  // --- areas under the curves of statistics ---

  // The area below z under the standard normal curve, to about fifteen places.
  function normalBelow(z) {
    if (z < -8.3) { return 0; }
    if (z > 8.3) { return 1; }
    var total = z, term = z;
    for (var k = 1; k < 400; k++) {
      term *= z * z / (2 * k + 1);
      total += term;
      if (Math.abs(term) < 1e-17 * Math.abs(total)) { break; }
    }
    return 0.5 + total * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  }
  var LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lnGamma(x) {
    if (x < 0.5) { return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x); }
    x -= 1;
    var total = LANCZOS[0], t = x + 7.5;
    for (var i = 1; i < 9; i++) { total += LANCZOS[i] / (x + i); }
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(total);
  }
  // The share of the gamma function of a that lies below x.
  function gammaBelow(a, x) {
    if (x <= 0) { return 0; }
    var front = Math.exp(-x + a * Math.log(x) - lnGamma(a)), i;
    if (x < a + 1) {
      var total = 1 / a, term = total;
      for (i = 1; i < 100000; i++) {
        term *= x / (a + i);
        total += term;
        if (Math.abs(term) < Math.abs(total) * 1e-17) { break; }
      }
      return total * front;
    }
    var tiny = 1e-300, b = x + 1 - a, c = 1 / tiny, d = 1 / b, h = d;
    for (i = 1; i < 100000; i++) {
      var an = -i * (i - a);
      b += 2;
      d = an * d + b; if (Math.abs(d) < tiny) { d = tiny; }
      c = b + an / c; if (Math.abs(c) < tiny) { c = tiny; }
      d = 1 / d;
      var change = d * c;
      h *= change;
      if (Math.abs(change - 1) < 1e-16) { break; }
    }
    return 1 - front * h;
  }
  function betaFraction(x, a, b) {
    var tiny = 1e-300, c = 1, d = 1 - (a + b) * x / (a + 1);
    if (Math.abs(d) < tiny) { d = tiny; }
    d = 1 / d;
    var h = d;
    for (var m = 1; m < 100000; m++) {
      var even = m * (b - m) * x / ((a - 1 + 2 * m) * (a + 2 * m));
      d = 1 + even * d; if (Math.abs(d) < tiny) { d = tiny; }
      c = 1 + even / c; if (Math.abs(c) < tiny) { c = tiny; }
      d = 1 / d;
      h *= d * c;
      var odd = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 1 + 2 * m));
      d = 1 + odd * d; if (Math.abs(d) < tiny) { d = tiny; }
      c = 1 + odd / c; if (Math.abs(c) < tiny) { c = tiny; }
      d = 1 / d;
      var change = d * c;
      h *= change;
      if (Math.abs(change - 1) < 1e-16) { break; }
    }
    return h;
  }
  // The share of the beta function of a and b that lies below x, for x from 0 to 1.
  function betaBelow(x, a, b) {
    if (x <= 0) { return 0; }
    if (x >= 1) { return 1; }
    var front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? front * betaFraction(x, a, b) / a : 1 - front * betaFraction(1 - x, b, a) / b;
  }
  // A curve whose area is 1. below(x) is the area to the left of x, a decimal to round. low and high: where to
  // look for a cutoff. even: whether the curve is the same on both sides of its middle.
  function Curve(below, low, high, middle) { this.area = below; this.low = low; this.high = high; this.middle = middle; }
  Curve.prototype.below = function (x) { return this.area(numberOf(x, "below")); };
  Curve.prototype.above = function (x) {
    var at = numberOf(x, "above");
    // On a curve that is the same on both sides, the area above is the area below the mirror point, which keeps a small tail exact.
    return this.middle === null ? 1 - this.area(at) : this.area(2 * this.middle - at);
  };
  Curve.prototype.between = function (a, b) {
    var low = numberOf(a, "between"), high = numberOf(b, "between");
    if (low > high) { throw new Error("between takes the lower number first."); }
    return this.area(high) - this.area(low);
  };
  Curve.prototype.outside = function (a, b) { return 1 - this.between(a, b); };
  // The area in both tails, beyond a value and beyond its mirror on the other side: the p-value of a two-sided test.
  Curve.prototype.beyond = function (x) {
    if (this.middle === null) { throw new Error("beyond is for a curve that is the same on both sides, as the normal and t curves are."); }
    return 2 * this.area(this.middle - Math.abs(numberOf(x, "beyond") - this.middle));
  };
  // The value with a given area below it: cutoff(0.9) is the 90th percentile.
  Curve.prototype.cutoff = function (area) {
    var p = numberOf(area, "cutoff"), low = this.low, high = this.high;
    if (!(p > 0 && p < 1)) { throw new Error("cutoff takes an area between 0 and 1: cutoff(0.9) is the value with 90% below it."); }
    while (this.area(high) < p) { high *= 2; }
    for (var i = 0; i < 200; i++) {
      var middle = (low + high) / 2;
      if (middle === low || middle === high) { break; }
      if (this.area(middle) < p) { low = middle; } else { high = middle; }
    }
    return (low + high) / 2;
  };
  // normal(70, 4) is the normal curve with mean 70 and standard deviation 4, and normal() the standard one.
  // normal(70, 4).below(75) is the area below 75, .above(75) the area above, .between(66, 74) the area between,
  // and .cutoff(0.9) the 90th percentile. Each is a decimal to round: rounded(normal().below(1.23), 0.0001).
  function normal(mean, sd) {
    var m = mean === undefined ? 0 : numberOf(mean, "normal"), s = sd === undefined ? 1 : numberOf(sd, "normal");
    if (!(s > 0)) { throw new Error("normal takes a mean and a standard deviation above 0: normal(70, 4)."); }
    return new Curve(function (x) { return normalBelow((x - m) / s); }, m - 40 * s, m + 40 * s, m);
  }
  function degrees(df, doing) {
    var d = numberOf(df, doing);
    if (!(d > 0)) { throw new Error(doing + " takes its degrees of freedom, above 0."); }
    return d;
  }
  // tDist(15) is the t curve with 15 degrees of freedom: tDist(15).beyond(2.1) is the two-sided p-value of t = 2.1.
  function tDist(df) {
    var d = degrees(df, "tDist");
    return new Curve(function (t) {
      var tail = 0.5 * betaBelow(d / (d + t * t), d / 2, 0.5);
      return t > 0 ? 1 - tail : tail;
    }, -1e6, 1e6, 0);
  }
  // chiSquare(3) is the chi-square curve with 3 degrees of freedom: chiSquare(3).above(7.2) is the p-value of 7.2.
  function chiSquare(df) {
    var d = degrees(df, "chiSquare");
    return new Curve(function (x) { return gammaBelow(d / 2, x / 2); }, 0, 2 * d + 10, null);
  }
  // fDist(3, 20) is the F curve with 3 and 20 degrees of freedom.
  function fDist(top, bottom) {
    var a = degrees(top, "fDist"), b = degrees(bottom, "fDist");
    return new Curve(function (x) { return x <= 0 ? 0 : betaBelow(a * x / (a * x + b), a / 2, b / 2); }, 0, 10, null);
  }
  // binomial(10, F(1, 4)) is ten tries that each succeed one time in four. .exactly(3), .atMost(3), .atLeast(3)
  // and .between(2, 5) are exact fractions, and so are .mean() and .variance().
  function binomial(tries, chance) {
    var n = wholeOf(tries, "binomial"), p = taken(chance, "binomial"), q = F(1).sub(p);
    if (n < 0 || n > 2000 || p.n < 0n || q.n < 0n) { throw new Error("binomial takes how many tries, up to 2,000, and the chance of each, from 0 to 1: binomial(10, F(1, 4))."); }
    function power(base, times) { return times === 0 ? F(1) : base.pow(times); }
    function exactly(k) {
      k = wholeOf(k, "binomial");
      return k < 0 || k > n ? F(0) : choose(n, k).mul(power(p, k)).mul(power(q, n - k));
    }
    function between(low, high) {
      var total = F(0);
      for (var k = Math.max(0, wholeOf(low, "binomial")); k <= Math.min(n, wholeOf(high, "binomial")); k++) { total = total.add(exactly(k)); }
      return total;
    }
    return {
      exactly: exactly, between: between,
      atMost: function (k) { return between(0, k); },
      atLeast: function (k) { return between(k, n); },
      mean: function () { return p.mul(n); },
      variance: function () { return p.mul(q).mul(n); },
      sd: function () { return rootOr(p.mul(q).mul(n)); }
    };
  }

  // --- zeros, areas and turning points found by trying numbers ---

  // What a check hands over as a function: its own function of x, or a polynomial in one letter.
  function curveOf(f, doing) {
    var g;
    if (f instanceof Poly) {
      var all = coefficients(f, doing, true).map(function (c) { return c.toNumber(); });
      g = function (x) { var y = 0; for (var i = all.length - 1; i >= 0; i--) { y = y * x + all[i]; } return y; };
    } else if (f instanceof Fn || f instanceof Rational) {
      g = fnCurve(f, doing);
    } else if (typeof f === "function") {
      g = function (x) { var y = f(x); return typeof y === "number" ? y : numberOf(y, doing); };
    } else {
      throw new Error(doing + " takes a function of x, as function (x) { return x * x - 2; }, or a polynomial, and then where to look.");
    }
    return function (x) {
      var y = g(x);
      if (!isFinite(y)) { throw new Error(doing + ": the function has no value at " + x + "."); }
      return y;
    };
  }
  function halved(g, low, high, atLow) {
    for (var i = 0; i < 200; i++) {
      var middle = (low + high) / 2;
      if (middle === low || middle === high) { break; }
      var at = g(middle);
      if (at === 0) { return middle; }
      if ((at < 0) === (atLow < 0)) { low = middle; } else { high = middle; }
    }
    return (low + high) / 2;
  }
  // zero(f, 0, 2) is where f is zero between 0 and 2, as a decimal to round. f has to be below zero at one end and
  // above it at the other.
  function zero(f, low, high) {
    var g = curveOf(f, "zero"), a = numberOf(low, "zero"), b = numberOf(high, "zero"), atA = g(a), atB = g(b);
    if (atA === 0) { return a; }
    if (atB === 0) { return b; }
    if ((atA < 0) === (atB < 0)) { throw new Error("zero: the function is " + (atA < 0 ? "below" : "above") + " zero at both " + a + " and " + b + ". Give two numbers with a zero between them, or use zeros."); }
    return halved(g, a, b, atA);
  }
  // zeros(f, -3, 3) is every place between -3 and 3 where f crosses zero, from least to greatest. A place where the
  // curve only touches zero and turns back is not found.
  function zeros(f, low, high) {
    var g = curveOf(f, "zeros"), a = numberOf(low, "zeros"), b = numberOf(high, "zeros"), found = [], steps = 2000;
    if (!(a < b)) { throw new Error("zeros takes where to look, the lower number first: zeros(f, -3, 3)."); }
    var x = a, y = g(a);
    for (var i = 1; i <= steps; i++) {
      var next = a + (b - a) * i / steps, atNext = g(next);
      if (y === 0) { found.push(x); } else if (atNext !== 0 && (y < 0) !== (atNext < 0)) { found.push(halved(g, x, next, y)); }
      x = next; y = atNext;
    }
    if (y === 0) { found.push(x); }
    return found;
  }
  // integral(f, 0, 1) is the area under f from 0 to 1, as a decimal to round. It splits each stretch until two
  // estimates of its area agree, which settles a smooth curve to ten places or so.
  function integral(f, low, high) {
    var g = curveOf(f, "integral"), a = numberOf(low, "integral"), b = numberOf(high, "integral"), count = 0, total = 0, panels = 16;
    function rule(a, atA, b, atB) { var m = (a + b) / 2, atM = g(m); return { m: m, atM: atM, area: (b - a) / 6 * (atA + 4 * atM + atB) }; }
    function refine(a, atA, b, atB, whole, within, depth) {
      var left = rule(a, atA, whole.m, whole.atM), right = rule(whole.m, whole.atM, b, atB), gap = left.area + right.area - whole.area;
      if (++count > 400000) { throw new Error("integral could not settle on a value: the function is too rough here."); }
      if (depth <= 0 || Math.abs(gap) <= 15 * within) { return left.area + right.area + gap / 15; }
      return refine(a, atA, whole.m, whole.atM, left, within / 2, depth - 1) + refine(whole.m, whole.atM, b, atB, right, within / 2, depth - 1);
    }
    for (var i = 0; i < panels; i++) {
      var from = a + (b - a) * i / panels, to = a + (b - a) * (i + 1) / panels, atFrom = g(from), atTo = g(to);
      total += refine(from, atFrom, to, atTo, rule(from, atFrom, to, atTo), 1e-12, 30);
    }
    return total;
  }
  function lowest(g, a, b, doing) {
    var steps = 400, best = a, least = g(a), ratio = (Math.sqrt(5) - 1) / 2;
    if (!(a < b)) { throw new Error(doing + " takes where to look, the lower number first."); }
    for (var i = 1; i <= steps; i++) { var x = a + (b - a) * i / steps, y = g(x); if (y < least) { least = y; best = x; } }
    var low = Math.max(a, best - (b - a) / steps), high = Math.min(b, best + (b - a) / steps);
    var c = high - ratio * (high - low), d = low + ratio * (high - low), atC = g(c), atD = g(d);
    for (var turn = 0; turn < 200 && high - low > 1e-13 * Math.max(1, Math.abs(low)); turn++) {
      if (atC < atD) { high = d; d = c; atD = atC; c = high - ratio * (high - low); atC = g(c); } else { low = c; c = d; atC = atD; d = low + ratio * (high - low); atD = g(d); }
    }
    var at = (low + high) / 2;
    return { at: at, value: g(at) };
  }
  // minimum(f, 0, 5) is the lowest point of f between 0 and 5: .at is where it is and .value how low. maximum is
  // the highest. Each is a decimal to round.
  function minimum(f, low, high) { return lowest(curveOf(f, "minimum"), numberOf(low, "minimum"), numberOf(high, "minimum"), "minimum"); }
  function maximum(f, low, high) {
    var g = curveOf(f, "maximum"), found = lowest(function (x) { return -g(x); }, numberOf(low, "maximum"), numberOf(high, "maximum"), "maximum");
    return { at: found.at, value: -found.value };
  }
  // derivative(f, 2) is the slope of f at 2, as a decimal to round.
  function derivative(f, at) {
    var g = curveOf(f, "derivative"), x = numberOf(at, "derivative"), h = 1e-3 * Math.max(1, Math.abs(x));
    function slope(h) { return (g(x + h) - g(x - h)) / (2 * h); }
    return (4 * slope(h / 2) - slope(h)) / 3;
  }
  // A polynomial's own derivative and antiderivative are exact: P(1, 0, -3).derivative() is 2x, and
  // P(3, 0, 0).integral(0, 2) is 8, the area under 3x² from 0 to 2.
  // With several letters, say which: .derivative("y") holds the others still. So the slope of a curve F(x, y) = 0
  // is F.derivative("x").neg().div(F.derivative("y")).
  function letterFor(p, letter, doing) {
    var letters = p.letters();
    if (letter !== undefined) { return letterName(letter); }
    if (letters.length > 1) { throw new Error("This has the letters " + letters.join(" and ") + ': say which one to ' + doing + ' in, as .derivative("' + letters[0] + '").'); }
    return letters[0] || "x";
  }
  Poly.prototype.derivative = function (letter) {
    var name = letterFor(this, letter, "take the derivative");
    return polyFrom(termsOf(this).filter(function (term) { return term[1][name]; }).map(function (term) {
      var powers = {};
      Object.keys(term[1]).forEach(function (other) { powers[other] = term[1][other]; });
      powers[name] -= 1;
      return [term[0].mul(term[1][name]), powers];
    }));
  };
  Poly.prototype.antiderivative = function (letter) {
    var name = letterFor(this, letter, "integrate");
    return polyFrom(termsOf(this).map(function (term) {
      var powers = {};
      Object.keys(term[1]).forEach(function (other) { powers[other] = term[1][other]; });
      powers[name] = (powers[name] || 0) + 1;
      return [term[0].div(powers[name]), powers];
    }));
  };
  // .integral(0, 2) is the area from 0 to 2, and .integral() with no ends is every antiderivative: x^3 + C.
  Poly.prototype.integral = function (low, high) {
    var whole = this.antiderivative();
    if (low === undefined && high === undefined) { return new Family(whole, whole.letters().indexOf("C") < 0 ? "C" : "K"); }
    if (low === undefined || high === undefined) { throw new Error("integral takes both ends, as .integral(0, 2), or none for every antiderivative."); }
    return whole.at(exactOf(high, "integral")).sub(whole.at(exactOf(low, "integral")));
  };

  // --- numbers in words, and Roman numerals ---

  var EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
    "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  var EN_GROUPS = ["", "thousand", "million", "billion", "trillion"];
  var EN_PLACES = ["", "tenth", "hundredth", "thousandth", "ten-thousandth", "hundred-thousandth", "millionth"];
  var EN_ORDINALS = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  var ES_ONES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce",
    "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro",
    "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
  var ES_TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
  var ES_HUNDREDS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
  var ES_ORDINALS = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo", "undécimo", "duodécimo",
    "decimotercero", "decimocuarto", "decimoquinto", "decimosexto", "decimoséptimo", "decimoctavo", "decimonoveno"];
  var ES_ORDINAL_TENS = ["", "", "vigésimo", "trigésimo", "cuadragésimo", "quincuagésimo", "sexagésimo", "septuagésimo", "octogésimo", "nonagésimo"];
  function enBelow1000(n) {
    var hundreds = Math.floor(n / 100), rest = n % 100, out = [];
    if (hundreds) { out.push(EN_ONES[hundreds] + " hundred"); }
    if (rest) { out.push(rest < 20 ? EN_ONES[rest] : EN_TENS[Math.floor(rest / 10)] + (rest % 10 ? "-" + EN_ONES[rest % 10] : "")); }
    return out.join(" ");
  }
  function enWhole(n) {
    if (n === 0n) { return "zero"; }
    var out = [];
    for (var group = 0; n > 0n; group++, n /= 1000n) {
      var part = Number(n % 1000n);
      if (part) { out.unshift(enBelow1000(part) + (group ? " " + EN_GROUPS[group] : "")); }
    }
    return out.join(" ");
  }
  function esBelow1000(n) {
    if (n === 100) { return "cien"; }
    var rest = n % 100, out = [];
    if (n >= 100) { out.push(ES_HUNDREDS[Math.floor(n / 100)]); }
    if (rest) { out.push(rest < 30 ? ES_ONES[rest] : ES_TENS[Math.floor(rest / 10)] + (rest % 10 ? " y " + ES_ONES[rest % 10] : "")); }
    return out.join(" ");
  }
  // Before mil and millones, uno is said un: veintiún mil, treinta y un millones.
  function esShort(words) { return words.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un"); }
  function esBelowMillion(n) {
    var thousands = Math.floor(n / 1000), rest = n % 1000, out = [];
    if (thousands) { out.push(thousands === 1 ? "mil" : esShort(esBelow1000(thousands)) + " mil"); }
    if (rest) { out.push(esBelow1000(rest)); }
    return out.join(" ");
  }
  function esWhole(n) {
    if (n === 0n) { return "cero"; }
    var millions = Number(n / 1000000n), rest = Number(n % 1000000n), out = [];
    if (millions) { out.push(millions === 1 ? "un millón" : esShort(esBelowMillion(millions)) + " millones"); }
    if (rest) { out.push(esBelowMillion(rest)); }
    return out.join(" ");
  }
  function languageOf(language, doing) {
    if (language === undefined) { return "en"; }
    if (language !== "en" && language !== "es") { throw new Error(doing + ' writes English, "en", and Spanish, "es".'); }
    return language;
  }
  // A number in words, which a stated answer matches whether or not it has its hyphens, its "and" or its accents.
  function Spoken(text) { this.words = text; }
  kind(Spoken, false);
  function spokenKey(text) { return bare(text).replace(/-/g, " ").replace(/\band\b/g, " ").replace(/\s+/g, " ").trim(); }
  Spoken.prototype.text = function () { return this.words; };
  Spoken.prototype.matches = function (text) { return spokenKey(text) === spokenKey(this.words); };
  // words(325) is three hundred twenty-five, and words(325, "es") is trescientos veinticinco. A decimal is read by
  // its place: words("3.45") is three and forty-five hundredths.
  function words(x, language) {
    language = languageOf(language, "words");
    var text = (typeof x === "number" || typeof x === "bigint" ? String(x) : x instanceof F ? decimalText(x) : String(x)).trim().replace(/,/g, "");
    var m = /^(\d+)(?:\.(\d+))?$/.exec(text), most = language === "en" ? 15 : 12;
    if (!m || m[1].length > most) { throw new Error('words takes a number from 0 written in digits, of up to ' + most + ' digits: words(325) or words("3.45").'); }
    var whole = BigInt(m[1]), after = (m[2] || "").replace(/0+$/, "") ? m[2] : "", out = language === "en" ? enWhole(whole) : esWhole(whole);
    if (after) {
      if (language !== "en") { throw new Error("words reads a decimal by its place in English only."); }
      if (after.length > 6) { throw new Error("words reads a decimal to its millionths place."); }
      var top = BigInt(after), part = enWhole(top) + " " + EN_PLACES[after.length] + (top === 1n ? "" : "s");
      out = whole === 0n ? part : out + " and " + part;
    }
    return new Spoken(out);
  }
  // ordinal(3) is third, and ordinal(3, "es") is tercero.
  function ordinal(x, language) {
    language = languageOf(language, "ordinal");
    var n = wholeOf(x, "ordinal");
    if (n < 1 || n > (language === "en" ? 999999 : 99)) { throw new Error("ordinal takes a whole number from 1 to " + (language === "en" ? "999,999" : "99 in Spanish") + "."); }
    if (language === "es") { return n < 20 ? ES_ORDINALS[n] : ES_ORDINAL_TENS[Math.floor(n / 10)] + (n % 10 ? " " + ES_ORDINALS[n % 10] : ""); }
    return enWhole(BigInt(n)).replace(/([a-z]+)$/, function (last) {
      return EN_ORDINALS[last] || (/y$/.test(last) ? last.slice(0, -1) + "ieth" : last + "th");
    });
  }
  // number("three hundred twenty-five") is 325: a whole number read from its words, in English or Spanish.
  function number(text) {
    var said = bare(text).replace(/-/g, " ").split(/\s+/).filter(function (word) { return word && word !== "and" && word !== "y"; });
    function tableOf(ones, tens, extra) {
      var table = {};
      ones.forEach(function (word, n) { table[bare(word)] = n; });
      tens.forEach(function (word, n) { if (word) { table[bare(word)] = n * 10; } });
      Object.keys(extra).forEach(function (word) { table[word] = extra[word]; });
      return table;
    }
    var en = tableOf(EN_ONES, EN_TENS, {}), es = tableOf(ES_ONES, ES_TENS, { un: 1, una: 1, veintiun: 21, cien: 100 });
    ES_HUNDREDS.forEach(function (word, n) { if (word) { es[word] = n * 100; } });
    function read(table, hundred, groups) {
      var total = 0, current = 0;
      for (var i = 0; i < said.length; i++) {
        var word = said[i];
        if (Object.prototype.hasOwnProperty.call(table, word)) { current += table[word]; } else if (word === hundred) { current = (current || 1) * 100; } else if (Object.prototype.hasOwnProperty.call(groups, word)) {
          // Spanish counts its millions in thousands: dos mil millones is two thousand million.
          if (groups[word] === 1000000 && hundred === null) { total = (total + current || 1) * 1000000; } else { total += (current || 1) * groups[word]; }
          current = 0;
        } else { return null; }
      }
      return total + current;
    }
    var found = said.length ? read(en, "hundred", { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 }) : null;
    if (found === null && said.length) { found = read(es, null, { mil: 1e3, millon: 1e6, millones: 1e6 }); }
    if (found === null) { throw new Error('number reads a whole number from its words, in English or Spanish: number("forty-six") is 46. It cannot read "' + text + '".'); }
    return found;
  }
  var ROMAN = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  // roman(44) is XLIV, and roman("XLIV") is 44.
  function roman(x) {
    function numeral(n) {
      var out = "";
      ROMAN.forEach(function (pair) { while (n >= pair[0]) { out += pair[1]; n -= pair[0]; } });
      return out;
    }
    if (typeof x === "string" && /^[IVXLCDM]+$/i.test(x.trim())) {
      var letters = x.trim().toUpperCase(), total = 0, rest = letters;
      ROMAN.forEach(function (pair) { while (rest.indexOf(pair[1]) === 0) { total += pair[0]; rest = rest.slice(pair[1].length); } });
      if (rest || numeral(total) !== letters) { throw new Error(x + " is not a Roman numeral written the usual way."); }
      return total;
    }
    var n = wholeOf(x, "roman");
    if (n < 1 || n > 3999) { throw new Error("roman takes a whole number from 1 to 3,999, or a Roman numeral in quotes."); }
    return numeral(n);
  }

  // --- a number written out inside an answer a check builds ---

  // show(F(1, 4), "decimal") is 0.25 and tex(F(1, 4)) is \frac{1}{4}: a number as the key prints it, for a check
  // that builds its answer from pieces. A decimal the computer worked out is rounded first.
  function forPrint(value, doing) {
    if (typeof value === "number" && !Number.isInteger(value)) {
      if (String(value).replace(/[-.]/g, "").replace(/e.*$/, "").length > 12) { throw new Error(doing + ": " + value + " is a decimal the computer worked out. Round it first: rounded(value, 0.01)."); }
      return written(value);
    }
    var judged = judge(value);
    if (judged.error) { throw new Error(doing + ": " + judged.error); }
    return judged.value;
  }
  function showFor(value, form) { return show(forPrint(value, "show"), form); }
  function texFor(value, form) { return tex(forPrint(value, "tex"), form); }

  // --- scientific notation ---

  // A number as a number from 1 up to 10 times a power of ten: scientific(160000000) has .mantissa 8/5 and .power 8.
  function sciParts(value) {
    if (value.n === 0n) { return { mantissa: F(0), power: 0 }; }
    var size = value.abs(), power = String(size.n).length - String(size.d).length, mantissa = size.div(F(10).pow(power));
    if (mantissa.lt(1)) { power -= 1; mantissa = mantissa.mul(10); }
    if (mantissa.ge(10)) { power += 1; mantissa = mantissa.div(10); }
    return { mantissa: value.n < 0n ? mantissa.neg() : mantissa, power: power };
  }
  function scientific(x) { return sciParts(taken(x, "scientific")); }
  // The digits of a number after its point, and where they start to repeat for good: 1/6 is 1 then 6 for ever.
  function digitsOf(value) {
    var size = value.abs(), left = size.n % size.d, digits = "", seen = {};
    while (left !== 0n && seen[left] === undefined) {
      if (digits.length >= 400) { throw new Error(value + " repeats after too many digits to print."); }
      seen[left] = digits.length;
      left *= 10n;
      digits += String(left / size.d);
      left %= size.d;
    }
    var from = left === 0n ? digits.length : seen[left];
    return { sign: value.n < 0n ? "-" : "", whole: String(size.n / size.d), once: digits.slice(0, from), again: digits.slice(from) };
  }

  /* ---------- the methods of discrete mathematics ---------- */

  // What a problem gives in a line of words and numbers, such as "AB 4" or "D 1 B C": its pieces.
  function piecesIn(line) { return String(line).trim().split(/[\s,;]+/).filter(function (piece) { return piece !== ""; }); }
  function partsOf(one) { return Array.isArray(one) ? Array.prototype.slice.call(one) : typeof one === "string" ? piecesIn(one) : null; }
  function looksNumber(piece) { return typeof piece !== "string" || /^[-−]?\.?\d/.test(piece); }

  // --- a network ---

  // Network(["AB 4", "BC 2", "AC 5"]) is places joined by roads. Each road is its two ends and then its length:
  // "AB 4", "A-B 4", "Ana Ben 4" or ["A", "B", 4], and a road with no number counts as 1. .tree() is the shortest
  // set of roads that still reaches every place, .shortest("A", "C") the shortest way between two places,
  // .colors() the fewest colours that give joined places different ones, .degree("A") the roads at a place and
  // .odd() the places where that number is odd.
  function Web(names, roads) { this.names = names; this.roads = roads; }
  function Network() {
    var given = listOf(arguments), names = [];
    var said = 'Network takes its roads, each as its two ends and then its length: Network(["AB 4", "BC 2", "AC 5"]). The ends are written "AB", "A-B" or as two words.';
    if (!given.length) { throw new Error(said); }
    var roads = given.map(function (one) {
      var parts = partsOf(one), size = F(1), ends;
      if (!parts || !parts.length) { throw new Error(said); }
      if (parts.length > 1 && looksNumber(parts[parts.length - 1])) { size = taken(parts.pop(), "Network"); }
      parts = parts.map(function (piece) { return String(piece).trim(); });
      if (parts.length === 1 && /[-–—]/.test(parts[0])) { ends = parts[0].split(/[-–—]/); }
      else if (parts.length === 1 && /^[A-Za-z]{2}$/.test(parts[0])) { ends = parts[0].split(""); }
      else { ends = parts; }
      if (ends.length !== 2 || !ends[0] || !ends[1] || ends[0] === ends[1]) { throw new Error(said); }
      ends.forEach(function (name) { if (names.indexOf(name) < 0) { names.push(name); } });
      return { a: ends[0], b: ends[1], size: size, name: parts.join(" ") };
    });
    return new Web(names, roads);
  }
  Web.prototype.placed = function (name) {
    name = String(name).trim();
    if (this.names.indexOf(name) < 0) { throw new Error('This network has no place named "' + name + '". Its places are ' + this.vertices().join(", ") + "."); }
    return name;
  };
  Web.prototype.vertices = function () { return this.names.slice().sort(); };
  Web.prototype.degree = function (name) {
    var at = this.placed(name);
    return this.roads.filter(function (road) { return road.a === at || road.b === at; }).length;
  };
  Web.prototype.odd = function () {
    var self = this;
    return this.vertices().filter(function (name) { return self.degree(name) % 2 === 1; });
  };
  Web.prototype.total = function () { return added(this.roads.map(function (road) { return road.size; })); };
  // The places a walk from one place can reach along some of the roads.
  function reached(roads, from) {
    var seen = {}, todo = [from];
    seen[from] = true;
    while (todo.length) {
      var at = todo.pop();
      roads.forEach(function (road) {
        var next = road.a === at ? road.b : road.b === at ? road.a : null;
        if (next !== null && !seen[next]) { seen[next] = true; todo.push(next); }
      });
    }
    return seen;
  }
  Web.prototype.connected = function () {
    var seen = reached(this.roads, this.names[0]);
    return this.names.every(function (name) { return seen[name]; });
  };
  // The longest road on the way from one place to another along a tree's roads.
  function longestOn(roads, from, to) {
    function walk(at, came, most) {
      if (at === to) { return most; }
      for (var i = 0; i < roads.length; i++) {
        var road = roads[i], next = road.a === at ? road.b : road.b === at ? road.a : null;
        if (next === null || road === came) { continue; }
        var found = walk(next, road, most === null || road.size.cmp(most) > 0 ? road.size : most);
        if (found !== null) { return found; }
      }
      return null;
    }
    return walk(from, null, null);
  }
  // tree() takes the shortest road that joins two places not yet joined, again and again, until every place is
  // reached. Its .weight is the length of those roads together, and its .roads their names.
  Web.prototype.tree = function () {
    var group = {}, kept = [], rest = [];
    this.names.forEach(function (name) { group[name] = name; });
    function head(name) { while (group[name] !== name) { name = group[name]; } return name; }
    this.roads.map(function (road, at) { return { road: road, at: at }; })
      .sort(function (p, q) { return p.road.size.cmp(q.road.size) || p.at - q.at; })
      .forEach(function (one) {
        var a = head(one.road.a), b = head(one.road.b);
        if (a === b) { rest.push(one.road); return; }
        group[a] = b;
        kept.push(one.road);
      });
    if (kept.length !== this.names.length - 1) { throw new Error("tree: this network is not all joined up, so no one tree reaches every place."); }
    // Another tree is as short when a road left out is as long as the longest road on the way between its ends.
    var only = rest.every(function (road) { return longestOn(kept, road.a, road.b).cmp(road.size) < 0; });
    var out = { weight: added(kept.map(function (road) { return road.size; })) };
    Object.defineProperty(out, "roads", { enumerable: true, get: function () {
      if (!only) { throw new Error("More than one tree is the shortest here, so a problem cannot ask which roads it has. Ask for its length: tree().weight."); }
      return kept.map(function (road) { return road.name; });
    } });
    return out;
  };
  // shortest("A", "E") is the shortest way from A to E: its .length, and its .path, the places it passes in order.
  Web.prototype.shortest = function (from, to) {
    var start = this.placed(from), end = this.placed(to), far = {}, ways = {}, back = {}, done = {}, names = this.names, roads = this.roads;
    if (roads.some(function (road) { return road.size.cmp(F(0)) <= 0; })) { throw new Error("shortest takes roads longer than 0."); }
    far[start] = F(0);
    ways[start] = 1;
    function nearest() {
      var at = null;
      names.forEach(function (name) { if (!done[name] && far[name] && (at === null || far[name].cmp(far[at]) < 0)) { at = name; } });
      return at;
    }
    for (var at = nearest(); at !== null && at !== end; at = nearest()) {
      done[at] = true;
      for (var i = 0; i < roads.length; i++) {
        var road = roads[i], next = road.a === at ? road.b : road.b === at ? road.a : null;
        if (next === null || done[next]) { continue; }
        var reach = far[at].add(road.size), gap = far[next] ? reach.cmp(far[next]) : -1;
        if (gap < 0) { far[next] = reach; ways[next] = ways[at]; back[next] = at; }
        else if (gap === 0) { ways[next] += ways[at]; }
      }
    }
    if (!far[end]) { throw new Error("shortest: no way leads from " + start + " to " + end + "."); }
    var path = [end];
    while (path[0] !== start) { path.unshift(back[path[0]]); }
    var out = { length: far[end] };
    Object.defineProperty(out, "path", { enumerable: true, get: function () {
      if (ways[end] > 1) { throw new Error("More than one way from " + start + " to " + end + " is the shortest, so a problem cannot ask which it is. Ask for its length: shortest(...).length."); }
      return path;
    } });
    return out;
  };
  // The fewest colours that give every two joined places different colours.
  Web.prototype.colors = function () {
    var names = this.names, near = {}, color = {};
    if (names.length > 16) { throw new Error("colors takes a network of at most 16 places."); }
    names.forEach(function (name) { near[name] = []; });
    this.roads.forEach(function (road) { near[road.a].push(road.b); near[road.b].push(road.a); });
    // Each place in turn takes a colour none of its neighbours has. A new colour is tried only once all the
    // colours in use have been, since any new one would do as well as any other.
    function fits(at, used, most) {
      if (at === names.length) { return true; }
      var name = names[at];
      for (var c = 1; c <= Math.min(used + 1, most); c++) {
        var free = near[name].every(function (other) { return color[other] !== c; });
        if (free) {
          color[name] = c;
          if (fits(at + 1, Math.max(used, c), most)) { return true; }
          color[name] = 0;
        }
      }
      return false;
    }
    for (var most = 1; most <= names.length; most++) {
      color = {};
      if (fits(0, 0, most)) { return most; }
    }
    return names.length;
  };

  // --- jobs that wait on other jobs ---

  // Schedule(["A 3", "B 2 A", "C 4 A", "D 1 B C"]) is jobs: each its name, the time it takes, and then the jobs that
  // must be done before it starts. .length() is the least time for them all, .critical() the jobs that set that
  // time, in order, .start("D") the soonest a job can start, .late("D") the latest it can and .slack("D") the wait
  // it can stand.
  function Plan(jobs, order, whole) { this.jobs = jobs; this.order = order; this.whole = whole; }
  function Schedule() {
    var given = listOf(arguments), jobs = {}, names = [], order = [], placed = {};
    var said = 'Schedule takes its jobs, each as its name, its time and the jobs done before it: Schedule(["A 3", "B 2 A", "C 4 A B"]).';
    if (!given.length) { throw new Error(said); }
    given.forEach(function (one) {
      var parts = partsOf(one);
      if (!parts || parts.length < 2 || !looksNumber(parts[1])) { throw new Error(said); }
      var name = String(parts[0]).trim();
      if (has(jobs, name)) { throw new Error("Schedule: the job " + name + " is given twice."); }
      jobs[name] = { name: name, time: taken(parts[1], "Schedule"), after: parts.slice(2).map(function (piece) { return String(piece).trim(); }) };
      if (jobs[name].time.cmp(F(0)) < 0) { throw new Error("Schedule: the job " + name + " takes less than no time."); }
      names.push(name);
    });
    names.forEach(function (name) {
      jobs[name].after.forEach(function (other) { if (!has(jobs, other)) { throw new Error("Schedule: the job " + name + " waits on " + other + ", which is not one of the jobs."); } });
    });
    function place(name, trail) {
      if (placed[name]) { return; }
      if (trail.indexOf(name) >= 0) { throw new Error("Schedule: these jobs wait on each other in a ring: " + trail.concat(name).join(", ") + "."); }
      jobs[name].after.forEach(function (other) { place(other, trail.concat(name)); });
      placed[name] = true;
      order.push(name);
    }
    names.forEach(function (name) { place(name, []); });
    var whole = F(0);
    order.forEach(function (name) {
      var job = jobs[name];
      job.start = job.after.reduce(function (most, other) { var end = jobs[other].start.add(jobs[other].time); return end.cmp(most) > 0 ? end : most; }, F(0));
      if (job.start.add(job.time).cmp(whole) > 0) { whole = job.start.add(job.time); }
    });
    order.slice().reverse().forEach(function (name) {
      var job = jobs[name], end = whole;
      order.forEach(function (other) { if (jobs[other].after.indexOf(name) >= 0 && jobs[other].late.cmp(end) < 0) { end = jobs[other].late; } });
      job.late = end.sub(job.time);
    });
    return new Plan(jobs, order, whole);
  }
  Plan.prototype.job = function (name) {
    name = String(name).trim();
    if (!has(this.jobs, name)) { throw new Error('This schedule has no job named "' + name + '".'); }
    return this.jobs[name];
  };
  Plan.prototype.length = function () { return this.whole; };
  Plan.prototype.start = function (name) { return this.job(name).start; };
  Plan.prototype.finish = function (name) { var job = this.job(name); return job.start.add(job.time); };
  Plan.prototype.late = function (name) { return this.job(name).late; };
  Plan.prototype.slack = function (name) { var job = this.job(name); return job.late.sub(job.start); };
  Plan.prototype.critical = function () {
    var jobs = this.jobs;
    var tight = this.order.filter(function (name) { return jobs[name].late.eq(jobs[name].start) && jobs[name].time.cmp(F(0)) > 0; })
      .sort(function (a, b) { return jobs[a].start.cmp(jobs[b].start); });
    var chain = tight.every(function (name, i) {
      return i === 0 ? jobs[name].start.eq(F(0)) : jobs[name].after.indexOf(tight[i - 1]) >= 0 && jobs[name].start.eq(jobs[tight[i - 1]].start.add(jobs[tight[i - 1]].time));
    });
    if (!chain) { throw new Error("More than one chain of jobs is the longest here, so a problem cannot ask which it is. Ask for the time: length()."); }
    return tight;
  };

  // --- packing bins ---

  // packed([7, 6, 5, 4, 4, 3, 2, 2], 10) puts each size, in the order given, into the first bin with room for it,
  // and opens a new bin when none has: the bins, each a list of what went in. "decreasing" takes the largest first.
  // "next" looks only at the last bin opened, "best" takes the bin it fills most nearly and "worst" the emptiest.
  function packed(sizes, room, how) {
    var said = 'packed takes the sizes, what one bin holds and how to pack: packed([7, 6, 5, 4], 10), or with "decreasing", "next", "best" or "worst", as in packed(sizes, 10, "best decreasing").';
    if (!Array.isArray(sizes) || !sizes.length || room === undefined) { throw new Error(said); }
    var hold = taken(room, "packed"), way = "first", down = false;
    String(how === undefined ? "" : how).toLowerCase().split(/[\s-]+/).forEach(function (word) {
      if (word === "decreasing") { down = true; }
      else if (["first", "next", "best", "worst"].indexOf(word) >= 0) { way = word; }
      else if (word !== "" && word !== "fit") { throw new Error(said); }
    });
    var all = Array.prototype.map.call(sizes, function (x) { return taken(x, "packed"); }), bins = [], left = [];
    all.forEach(function (x) { if (x.cmp(F(0)) <= 0 || x.cmp(hold) > 0) { throw new Error("packed: " + x + " does not go into a bin that holds " + hold + "."); } });
    if (down) { all = all.map(function (x, at) { return { x: x, at: at }; }).sort(function (p, q) { return q.x.cmp(p.x) || p.at - q.at; }).map(function (one) { return one.x; }); }
    all.forEach(function (x) {
      var at = -1;
      left.forEach(function (space, i) {
        if (space.cmp(x) < 0 || (way === "next" && i !== left.length - 1)) { return; }
        if (at < 0 || (way === "best" && space.cmp(left[at]) < 0) || (way === "worst" && space.cmp(left[at]) > 0)) { at = i; }
      });
      if (at < 0) { bins.push([]); left.push(hold); at = bins.length - 1; }
      bins[at].push(plainOr(x));
      left[at] = left[at].sub(x);
    });
    return bins;
  }

  // --- sharing seats ---

  // apportion([3200, 1800, 5000], 10, "hamilton") shares 10 seats among three states by their people: the seats of
  // each, in the order given. The methods are "hamilton", "jefferson", "adams", "webster" and "huntington-hill".
  function apportion(counts, seats, method) {
    var said = 'apportion takes the populations, the seats and the method: apportion([3200, 1800, 5000], 10, "hamilton"). The methods are hamilton, jefferson, adams, webster and huntington-hill.';
    var way = String(method === undefined ? "" : method).toLowerCase().replace(/[^a-z]/g, "");
    if (way === "huntingtonhill") { way = "hill"; }
    if (!Array.isArray(counts) || counts.length < 2 || ["hamilton", "jefferson", "adams", "webster", "hill"].indexOf(way) < 0) { throw new Error(said); }
    var people = Array.prototype.map.call(counts, function (x) { return taken(x, "apportion"); }), total = wholeOf(seats, "apportion");
    if (total < 1 || people.some(function (p) { return p.cmp(F(0)) <= 0; })) { throw new Error(said); }
    var tie = "apportion: two of these tie for the last seat, so the method does not say which gets it.";
    var got = people.map(function () { return 0; });
    if (way === "hamilton") {
      // Each takes the whole part of its fair share, and the seats left over go to the largest fractions left.
      var all = added(people), parts = people.map(function (p, i) {
        var share = p.mul(total).div(all), whole = share.floor();
        got[i] = Number(whole.n);
        return { at: i, rest: share.sub(whole) };
      });
      var spare = total - got.reduce(function (a, b) { return a + b; }, 0);
      parts.sort(function (a, b) { return b.rest.cmp(a.rest) || a.at - b.at; });
      if (spare > 0 && spare < parts.length && parts[spare - 1].rest.eq(parts[spare].rest)) { throw new Error(tie); }
      parts.slice(0, spare).forEach(function (part) { got[part.at] += 1; });
      return new Row(got.map(function (n) { return F(n); }));
    }
    if ((way === "adams" || way === "hill") && total < people.length) { throw new Error("apportion: this method gives each of them a seat first, and there are fewer seats than that."); }
    // The other methods come to this: each seat in turn goes where the people to a seat would be most. They differ
    // in how a seat is counted: the next whole seat, the one before, halfway between, or the mean of the two that
    // multiplies them. Null stands for a first seat that nothing outranks.
    function claim(i) {
      var n = got[i], p = people[i];
      if (way === "jefferson") { return p.div(n + 1); }
      if (way === "webster") { return p.div(2 * n + 1); }
      if (n === 0) { return null; }
      return way === "adams" ? p.div(n) : p.mul(p).div(n * (n + 1));
    }
    function over(a, b) { return a === null ? (b === null ? 0 : 1) : b === null ? -1 : a.cmp(b); }
    for (var seat = 0; seat < total; seat++) {
      var best = 0, tied = 1, top = claim(0);
      for (var i = 1; i < people.length; i++) {
        var mine = claim(i), gap = over(mine, top);
        if (gap > 0) { best = i; top = mine; tied = 1; } else if (gap === 0) { tied += 1; }
      }
      if (tied > total - seat) { throw new Error(tie); }
      got[best] += 1;
    }
    return new Row(got.map(function (n) { return F(n); }));
  }

  // --- a vote ---

  // Election(["12 ABC", "8 BCA", "5 CAB"]) is ballots: how many voters, and then the candidates in the order those
  // voters put them, as "ABC", "A > B > C" or "Ana, Ben, Cal". .plurality(), .borda(), .runoff(), .pairwise() and
  // .condorcet() each give the winner by that method, and refuse a tie. .first("A") is a candidate's first places,
  // .points("A") the Borda points, .prefer("A", "B") the voters who put A above B, and .majority() the votes that
  // are more than half.
  function Votes(names, ballots) { this.names = names; this.ballots = ballots; }
  function Election() {
    var given = listOf(arguments);
    var said = 'Election takes its ballots, each as how many voters and then their order: Election(["12 ABC", "8 BCA", "5 CAB"]). The order is written "ABC", "A > B > C" or "Ana, Ben, Cal", and every ballot puts all the candidates in order.';
    if (!given.length) { throw new Error(said); }
    var ballots = given.map(function (one) {
      var m = typeof one === "string" ? /^\s*(\d+)\s*[:]?\s+(.+?)\s*$/.exec(one) : null;
      if (Array.isArray(one) && one.length > 2) { m = [null, String(one[0]), Array.prototype.slice.call(one, 1).join(" > ")]; }
      if (!m) { throw new Error(said); }
      var order = /[>,]/.test(m[2]) ? m[2].split(/[>,]/) : /\s/.test(m[2]) ? m[2].split(/\s+/) : m[2].split("");
      order = order.map(function (name) { return name.trim(); }).filter(function (name) { return name !== ""; });
      var count = wholeOf(m[1], "Election");
      if (count < 1) { throw new Error(said); }
      return { count: count, order: order };
    });
    var names = ballots[0].order.slice().sort();
    ballots.forEach(function (ballot) {
      if (names.length < 2 || ballot.order.slice().sort().join("\n") !== names.join("\n") || names.some(function (name, i) { return name === names[i + 1]; })) { throw new Error(said); }
    });
    return new Votes(names, ballots);
  }
  Votes.prototype.named = function (name) {
    name = String(name).trim();
    if (this.names.indexOf(name) < 0) { throw new Error('This election has no candidate named "' + name + '". Its candidates are ' + this.names.join(", ") + "."); }
    return name;
  };
  Votes.prototype.total = function () { return this.ballots.reduce(function (all, ballot) { return all + ballot.count; }, 0); };
  Votes.prototype.majority = function () { return Math.floor(this.total() / 2) + 1; };
  Votes.prototype.first = function (name) {
    var who = this.named(name);
    return this.ballots.reduce(function (all, ballot) { return all + (ballot.order[0] === who ? ballot.count : 0); }, 0);
  };
  Votes.prototype.prefer = function (a, b) {
    var one = this.named(a), two = this.named(b);
    return this.ballots.reduce(function (all, ballot) { return all + (ballot.order.indexOf(one) < ballot.order.indexOf(two) ? ballot.count : 0); }, 0);
  };
  // Borda points: last place is worth 1 and each place above it one more, or points("A", 0) where last is worth none.
  Votes.prototype.points = function (name, last) {
    var who = this.named(name), size = this.names.length, low = last === undefined ? 1 : wholeOf(last, "points");
    return this.ballots.reduce(function (all, ballot) { return all + ballot.count * (size - 1 - ballot.order.indexOf(who) + low); }, 0);
  };
  // The one with the most, where one has: a tie is refused, since the method then names no winner.
  function leader(names, score, doing) {
    var most = Math.max.apply(null, names.map(score)), top = names.filter(function (name) { return score(name) === most; });
    if (top.length > 1) { throw new Error(doing + ": " + top.join(" and ") + " tie, so this method names no winner."); }
    return top[0];
  }
  Votes.prototype.plurality = function () { var self = this; return leader(this.names, function (name) { return self.first(name); }, "plurality"); };
  Votes.prototype.borda = function () { var self = this; return leader(this.names, function (name) { return self.points(name); }, "borda"); };
  // Whoever has the fewest first places is out, and those ballots go to their next choice, until one has a majority.
  Votes.prototype.runoff = function () {
    var left = this.names.slice(), ballots = this.ballots, total = this.total();
    function firsts(name) {
      return ballots.reduce(function (all, ballot) { return all + (ballot.order.filter(function (other) { return left.indexOf(other) >= 0; })[0] === name ? ballot.count : 0); }, 0);
    }
    while (left.length > 1) {
      var most = Math.max.apply(null, left.map(firsts)), least = Math.min.apply(null, left.map(firsts));
      if (most * 2 > total) { break; }
      var out = left.filter(function (name) { return firsts(name) === least; });
      // Several with no first places at all go out together, which changes nothing. Any other tie is refused.
      if (out.length === left.length || (out.length > 1 && least > 0)) { throw new Error("runoff: " + out.join(" and ") + " tie for the fewest first places, so this method does not say who is out."); }
      left = left.filter(function (name) { return out.indexOf(name) < 0; });
    }
    return leader(left, firsts, "runoff");
  };
  // Each pair is set one against one: a win is 1 point and a tie half a point each.
  Votes.prototype.pairwise = function () {
    var self = this;
    return leader(this.names, function (name) {
      return self.names.reduce(function (all, other) {
        if (other === name) { return all; }
        var mine = self.prefer(name, other), theirs = self.prefer(other, name);
        return all + (mine > theirs ? 2 : mine === theirs ? 1 : 0);
      }, 0);
    }, "pairwise");
  };
  Votes.prototype.condorcet = function () {
    var self = this, top = this.names.filter(function (name) {
      return self.names.every(function (other) { return other === name || self.prefer(name, other) > self.prefer(other, name); });
    });
    if (!top.length) { throw new Error("condorcet: no candidate beats each of the others one against one."); }
    return top[0];
  };

  // --- power in a weighted vote ---

  // power([4, 3, 2], 6, "banzhaf") is the share of power each voter has when the votes weigh 4, 3 and 2 and a motion
  // needs 6: the fractions, in the order given. "banzhaf" counts the winning groups a voter cannot leave without
  // the group losing, and "shapley" the orders of voting in which a voter is the one who tips it.
  function power(weights, quota, index) {
    var said = 'power takes the weights, the quota and the index: power([4, 3, 2], 6, "banzhaf") or power([4, 3, 2], 6, "shapley"), for at most 12 voters.';
    var way = String(index === undefined ? "" : index).toLowerCase().replace(/[^a-z]/g, "");
    way = way.indexOf("banzhaf") === 0 ? "banzhaf" : way.indexOf("shapley") === 0 ? "shapley" : null;
    if (!Array.isArray(weights) || !weights.length || weights.length > 12 || quota === undefined || way === null) { throw new Error(said); }
    var all = Array.prototype.map.call(weights, function (x) { return taken(x, "power"); }), need = taken(quota, "power"), size = all.length;
    var count = all.map(function () { return 0n; }), orders = [1n], i;
    for (i = 1; i <= size; i++) { orders.push(orders[i - 1] * BigInt(i)); }
    for (var group = 0; group < (1 << size); group++) {
      var weight = F(0), members = 0;
      for (i = 0; i < size; i++) { if (group >> i & 1) { weight = weight.add(all[i]); members += 1; } }
      var wins = weight.cmp(need) >= 0;
      for (i = 0; i < size; i++) {
        var inside = (group >> i & 1) === 1;
        if (way === "banzhaf" && wins && inside && weight.sub(all[i]).cmp(need) < 0) { count[i] += 1n; }
        if (way === "shapley" && !wins && !inside && weight.add(all[i]).cmp(need) >= 0) { count[i] += orders[members] * orders[size - members - 1]; }
      }
    }
    var whole = count.reduce(function (a, b) { return a + b; }, 0n);
    if (whole === 0n) { throw new Error("power: all of them together do not reach the quota."); }
    return new Row(count.map(function (c) { return F(c, whole); }));
  }

  /* ---------- reading a stated answer ---------- */

  // A number the way a person writes it: 3/4, 1 2/5, 0.75 or .75, 34,206 with its commas, −4 with a true minus sign,
  // $13.21 and 40%. Its form is read with it: the key prints an answer in the form the pack states it in, unless
  // the problem's show_as says another. Null for anything that is not a number: words, math, a list.
  var MIXED = /^(\d+) (\d+)\/(\d+)$/, FRACTION = /^(\d+)\/(\d+)$/;
  var DECIMAL = /^(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d+))?$/;   // a whole number or a decimal, with commas or without
  // 1.6 × 10^8, with the sign written ×, x, *, · or in LaTeX, and the power bare or in braces.
  var SCIENTIFIC = /^(\d+(?:\.\d+)?|\.\d+)\s*(?:×|x|X|\*|·|\\times|\\cdot)\s*10\s*\^\s*\{?\s*([-−+]?\d{1,4})\s*\}?$/;
  // 0.\overline{27}, 0.1\bar{6}, 0.(27), and the digits with a bar set over each.
  var REPEATING = /^(\d*)\.(\d*)(?:\\(?:overline|bar)\s*\{(\d+)\}|\((\d+)\)|((?:\d\u0305)+))$/;
  function readNumber(text) {
    text = String(text).trim();
    var m = /^([-−]?)(\$?)(.*?)(\s?\\?%)?$/.exec(text), body = m[3], marked = m[2] || m[4], part, value, form;
    // 7½ is 7 1/2, and 13 000 with a space where English puts a comma is 13,000.
    body = body.replace(/^(?:(\d+) ?)?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])$/, function (all, whole, half) { return (whole ? whole + " " : "") + HALVES[half]; });
    if (/^\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?:\.\d+)?$/.test(body)) { body = body.replace(/[ \u00a0\u2009\u202f]/g, ""); }
    if (m[2] && m[4]) { return null; }
    if (!m[2] && (part = MIXED.exec(body))) {
      if (/^0+$/.test(part[3])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1]).add(F(part[2], part[3])); form = "mixed";
    } else if (!m[2] && (part = FRACTION.exec(body))) {
      if (/^0+$/.test(part[2])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1], part[2]); form = "fraction";
    } else if (!marked && (part = SCIENTIFIC.exec(body))) {
      var front = part[1].split(".");
      value = F((front[0] || "0") + (front[1] || ""), 10n ** BigInt((front[1] || "").length)).mul(F(10).pow(Number(part[2].replace("−", "-"))));
      form = "scientific";
    } else if (!marked && (part = REPEATING.exec(body))) {
      var again = (part[3] || part[4] || part[5]).replace(/\u0305/g, ""), once = part[2];
      value = F(part[1] || "0").add(F(once || "0", 10n ** BigInt(once.length))).add(F(again, (10n ** BigInt(again.length) - 1n) * 10n ** BigInt(once.length)));
      form = "repeating";
    } else if ((part = DECIMAL.exec(body)) && (part[1] !== undefined || part[2] !== undefined)) {
      var after = part[2] || "";
      value = F((part[1] || "0").replace(/,/g, "") + after, 10n ** BigInt(after.length));
      form = after ? "decimal" : undefined;
    } else {
      return null;
    }
    if (m[2]) { form = "money"; }
    if (m[4]) { value = value.div(100); form = "percent"; }
    return { value: m[1] ? value.neg() : value, form: form };
  }
  function parseAnswer(text) {
    var read = readNumber(text);
    return read ? read.value : String(text).trim();
  }
  // The form the key prints a problem's answer in: what its show_as says, or else the form the pack states it in.
  // So 0.75 stays a decimal, 1 3/4 a mixed number, 40% a percent and $3.50 money.
  // A polynomial or an equation is written with decimals where the pack states its answer with them: what the check
  // gives for a stated 2.5x + 10 is said the same way.
  function decimalsFor(value, problem) {
    return (value instanceof Poly || value instanceof Equation) && /\d\.\d/.test(String(problem.answer)) ? "decimal" : undefined;
  }
  function formOf(problem) {
    var read, said = problem.show_as;
    try { read = (readNumber(problem.answer) || {}).form; } catch (error) { read = undefined; }
    if (said === undefined || said === null) { return read; }
    // A number stated in scientific notation or with a bar over its digits is math already, and keeps that form.
    return said === "math" && (read === "scientific" || read === "repeating") ? read : said;
  }
  // A problem's stated answer as the key prints it: its value and its form. An answer that is text is not read as a
  // number: a date written 6/12 is not one half.
  function statedOf(problem) {
    var form = formOf(problem);
    return { value: form === "text" ? String(problem.answer).trim() : parseAnswer(problem.answer), form: form };
  }

  /* ---------- how an answer is shown ---------- */

  function decimalText(value) {
    var places = 0;
    while ((10n ** BigInt(places)) % value.d !== 0n) {
      places += 1;
      if (places > 12) { throw new Error(value + ' has no exact decimal form. If its digits repeat, show it with show_as = "repeating".'); }
    }
    var top = value.n < 0n ? -value.n : value.n;
    var digits = String(top * 10n ** BigInt(places) / value.d).padStart(places + 1, "0");
    var text = places ? digits.slice(0, -places) + "." + digits.slice(-places) : digits;
    return (value.n < 0n ? "-" : "") + text;
  }
  function withCommas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  // Write a checked answer the way the key prints it. The key never prints a hand-typed answer.
  function show(value, form) {
    if (form !== undefined && form !== null && SHOW_AS.indexOf(form) < 0) {
      throw new Error("show_as is '" + form + "'. Use one of: " + SHOW_AS.join(", ") + ".");
    }
    if (typeof value === "string") { return value; }
    // A polynomial or an equation writes its numbers as decimals when asked to.
    if (form === "decimal" && (value instanceof Poly || value instanceof Equation)) { return value.tex("decimal"); }
    // Math writes itself one way only, as LaTeX, and so does a list of answers. An answer in words writes its words.
    if (isMath(value) || value instanceof List || value instanceof Answer) { return String(value); }
    var sign = value.n < 0n ? "-" : "", top = value.n < 0n ? -value.n : value.n, bottom = value.d;
    if (form === "decimal") { return decimalText(value); }
    if (form === "scientific") {
      var sci = sciParts(value);
      return decimalText(sci.mantissa) + " × 10^" + sci.power;
    }
    if (form === "repeating") {
      var digits = digitsOf(value);
      if (!digits.again) { return decimalText(value); }
      return digits.sign + digits.whole + "." + digits.once + digits.again.split("").join("\u0305") + "\u0305";
    }
    if (form === "percent") {
      // A percent that does not end as a decimal is written with a fraction: 33 1/3%.
      var hundredths = value.mul(100);
      try { return decimalText(hundredths) + "%"; } catch (error) { return show(hundredths, "mixed") + "%"; }
    }
    if (form === "money") {
      var cents = value.mul(100);
      if (!cents.isWhole()) { throw new Error(value + " dollars is not a whole number of cents."); }
      var c = cents.n < 0n ? -cents.n : cents.n;
      return sign + "$" + (c >= 1000000n ? withCommas(c / 100n) : c / 100n) + "." + String(c % 100n).padStart(2, "0");
    }
    if (bottom === 1n) { return top >= 10000n ? sign + withCommas(top) : String(value.n); }
    if (form === "integer") { throw new Error(value + " is not a whole number, so it cannot be shown as integer."); }
    if (form === "mixed" && top > bottom) { return sign + (top / bottom) + " " + (top % bottom) + "/" + bottom; }
    return sign + top + "/" + bottom;
  }

  function escapeTex(text) { return String(text).replace(/([\\{}$%&#_^~])/g, "\\$1"); }

  // The same value written as LaTeX, for the page and the animation.
  function tex(value, form) {
    // An answer the pack states as math is LaTeX already.
    if (typeof value === "string") { return form === "math" ? mathText(value) : "\\text{" + escapeTex(value) + "}"; }
    if (form === "decimal" && (value instanceof Poly || value instanceof Equation)) { return value.tex("decimal"); }
    if (isMath(value) || value instanceof List || value instanceof Answer) { return value.tex(); }
    if (form === "scientific") {
      var sci = sciParts(value);
      return decimalText(sci.mantissa) + " \\times 10^{" + sci.power + "}";
    }
    if (form === "repeating") {
      var digits = digitsOf(value);
      if (digits.again) { return digits.sign + digits.whole + "." + digits.once + "\\overline{" + digits.again + "}"; }
    }
    var shown = show(value, form);
    var m = /^(-?)(?:(\d+) )?(\d+)\/(\d+)(%?)$/.exec(shown);
    if (m) { return m[1] + (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}" + (m[5] ? "\\%" : ""); }
    return mathMarks(shown);
  }
  // An answer stated as math, as LaTeX takes it. Marks typed plainly are made LaTeX: ≥ and >= are \ge, × and * are
  // \times, 1/2 is stacked, a bare % is \%, and the words "or" and "and" between two inequalities are set as words.
  function mathText(text) {
    return String(text)
      .replace(/(^|[^\d\/.^√∛∜])(\d*)π\/(\d+)(?![\d\/])/g, "$1\\frac{$2\\pi}{$3}")
      .replace(/<->|<=>|↔|⇔/g, "\\leftrightarrow ").replace(/->|=>|→|⇒/g, "\\to ")
      .replace(/≥|>=/g, "\\ge ").replace(/≤|<=/g, "\\le ").replace(/≠|!=/g, "\\ne ")
      .replace(/−/g, "-").replace(/[×*]/g, "\\times ").replace(/÷/g, "\\div ").replace(/[·∙⋅]/g, "\\cdot ")
      .replace(/∞/g, "\\infty ").replace(/∪/g, "\\cup ").replace(/∩/g, "\\cap ").replace(/π/g, "\\pi ").replace(/∅/g, "\\varnothing ")
      .replace(/¬|~/g, "\\lnot ").replace(/∧/g, "\\land ").replace(/∨/g, "\\lor ").replace(/⟨/g, "\\langle ").replace(/⟩/g, "\\rangle ")
      .replace(/±\s*/g, "\\pm ").replace(/°\s*(?=[A-Za-z])/g, "^\\circ ").replace(/°/g, "^\\circ").replace(/∈\s*/g, "\\in ").replace(/ℤ/g, "\\mathbb{Z}")
      .replace(/([∛∜])\s*(\d+(?:\.\d+)?|[A-Za-z])/g, function (all, sign, under) { return "\\sqrt[" + (sign === "∛" ? 3 : 4) + "]{" + under + "}"; })
      .replace(/√\s*(\d+(?:\.\d+)?|[A-Za-z])/g, "\\sqrt{$1}").replace(/√/g, "\\surd ")
      .replace(/(^|[^\\])([%$])/g, "$1\\$2")
      // Words the pack has set as words already, \text{ or } as the engine writes it, are left as they are.
      .replace(/\\(?:text[a-z]*|mathrm|mbox)\{[^{}]*\}|(^|[^\\A-Za-z])(or|and)(?![A-Za-z])/g, function (all, before, word) { return word === undefined ? all : before + "\\text{ " + word + " }"; })
      .replace(/^(no solution|no solutions|all real numbers|sin solución|todos los números reales)$/i, "\\text{$1}")
      .replace(PLAIN_FRACTION, function (all, before, whole, top, bottom) { return before + (whole || "") + "\\frac{" + top + "}{" + bottom + "}"; });
  }
  // Math as plain words, for where it is not typeset: a line in a list of checks, or a page that is still loading.
  // 2\sqrt{3} is 2√3, \frac{1 + \sqrt{5}}{2} is (1 + √5)/2 and x \ge \frac{7}{2} is x ≥ 7/2.
  var PLAIN_SIGN = { ge: "≥", geq: "≥", le: "≤", leq: "≤", ne: "≠", neq: "≠", to: "→", rightarrow: "→", leftrightarrow: "↔", lnot: "¬", neg: "¬",
    land: "∧", wedge: "∧", lor: "∨", vee: "∨", cup: "∪", cap: "∩", infty: "∞", times: "×", cdot: "·", div: "÷", pi: "π", varnothing: "∅",
    emptyset: "∅", langle: "⟨", rangle: "⟩", pm: "±", mid: "|", approx: "≈", "in": "∈" };
  var PLAIN_ONE = new RegExp("^(?:\\d+(?:\\.\\d+)?|[A-Za-z]|\\\\pi|" + GREEK_ONE + ")$");
  function plainMath(source) {
    var out = String(source), before;
    out = out.replace(/\\begin\{[bpvBV]?matrix\}([\s\S]*?)\\end\{[bpvBV]?matrix\}/g, function (all, body) {
      return "[" + body.split("\\\\").map(function (row) { return "[" + row.split("&").map(function (cell) { return cell.trim(); }).join(", ") + "]"; }).join(", ") + "]";
    });
    out = out.replace(/\\(?:left|right)(?![A-Za-z])/g, "").replace(/\\text\{([^{}]*)\}/g, "$1")
      .replace(/\^\s*(?:\{\s*\\circ\s*\}|\\circ)(?: (?=[A-Za-z]))?/g, "°").replace(/\\mathbb\s*\{\s*Z\s*\}/g, "ℤ");
    do {   // from the inside out
      before = out;
      out = out.replace(/\\sqrt(?:\[(\d+)\])?\{([^{}]*)\}/g, function (all, index, inside) {
        var sign = !index || index === "2" ? "√" : index === "3" ? "∛" : index === "4" ? "∜" : "√[" + index + "]";
        return sign + (PLAIN_ONE.test(inside.trim()) ? inside.trim() : "(" + inside + ")");
      })
        .replace(/\\overline\{([^{}]*)\}/g, function (all, digits) { return digits.split("").join("\u0305") + "\u0305"; })
        .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, function (all, top, bottom, at, whole) {
          // What stands under the line is one thing: 1/(π + 1) and 5/(2π), not 1/π + 1 and 5/2π. And what comes
          // after the fraction is not under it: 5/2 i, not 5/2i.
          return (/ [+-] /.test(top) ? "(" + top + ")" : top) + "/" + (PLAIN_ONE.test(bottom.trim()) ? bottom.trim() : "(" + bottom + ")") +
            (/^[A-Za-z\\√]/.test(whole.slice(at + all.length)) ? " " : "");
        })
        .replace(/([\^_])\{([^{}]*)\}/g, "$1$2");
    } while (out !== before);
    return out.replace(/\\langle\s*/g, "⟨").replace(/\s*\\rangle/g, "⟩")
      .replace(/\\([A-Za-z]+)(\s?)/g, function (all, name, gap, at, whole) {
        // π and a Greek letter are their own marks, and the space that only ended the name is gone: \pi r^2 is
        // πr^2 and \Delta x is Δx.
        var greek = has(GREEK_DRAWN, name) ? GREEK_DRAWN[name] : name, mark = name === "pi" ? "π" : has(GREEK, greek) ? GREEK[greek] : null;
        if (mark) { return mark + (/^[A-Za-z]/.test(whole.slice(at + all.length)) ? "" : gap); }
        return has(PLAIN_SIGN, name) ? PLAIN_SIGN[name] + (name === "lnot" || name === "neg" ? "" : gap) : all;
      })
      .replace(/\\([{}%$])/g, "$1").replace(/\s+/g, " ").trim();
  }
  // A number's own marks as LaTeX takes them: \$ and \%, and a comma that leaves no gap after it.
  function mathMarks(text) { return String(text).replace(/\$/g, "\\$").replace(/%/g, "\\%").replace(/(\d),(?=\d{3})/g, "$1{,}"); }

  /* ---------- text with math in it ---------- */

  // Plain fractions such as 3/5 or 1 2/5 become LaTeX. Dates such as 3/14/2016 stay as they are. A slash after a
  // power or a root divides all of it, as the reader of math takes it: x^2/3 is x² over 3, and √3/2 is √3 over 2.
  var PLAIN_FRACTION = /(^|[^\d\/.^√∛∜])(?:(\d+) )?(\d+)\/(\d+)(?![\d\/])/g;
  // Among words, a fraction, or a root or π over a number: 3/5, 1 2/5, √3/2, 5√3/2 and 5π/6.
  var STACKED = /(^|[^\d\/.^√∛∜])(?:(\d*)([√∛∜])(\d+)|(\d*)(π)|(?:(\d+) )?(\d+))\/(\d+)(?![\d\/])/g;

  function splitPlain(text, out) {
    var last = 0, m;
    STACKED.lastIndex = 0;
    while ((m = STACKED.exec(text)) !== null) {
      var start = m.index + m[1].length;
      if (start > last) { out.push({ text: text.slice(last, start) }); }
      var top = m[3] ? m[2] + "\\sqrt" + (m[3] === "∛" ? "[3]" : m[3] === "∜" ? "[4]" : "") + "{" + m[4] + "}" : m[6] ? m[5] + "\\pi" : m[8];
      out.push({ tex: (m[7] || "") + "\\frac{" + top + "}{" + m[9] + "}" });
      last = STACKED.lastIndex;
    }
    if (last < text.length) { out.push({ text: text.slice(last) }); }
  }

  // Split text into plain parts and LaTeX parts. LaTeX is written between \( and \).
  // asWritten: a/b among the words is left as it is written, as in a problem about dates, where 6/12 is no fraction.
  function segments(text, asWritten) {
    var out = [], rest = String(text);
    function plain(words) { if (asWritten) { out.push({ text: words }); } else { splitPlain(words, out); } }
    while (rest.length) {
      var open = rest.indexOf("\\(");
      if (open < 0) { plain(rest); break; }
      var close = rest.indexOf("\\)", open + 2);
      if (close < 0) { plain(rest); break; }
      if (open > 0) { plain(rest.slice(0, open)); }
      out.push({ tex: rest.slice(open + 2, close).trim() });
      rest = rest.slice(close + 2);
    }
    return out;
  }

  /* ---------- text with a problem's own values in it ---------- */

  // {given.eggs} is a number the problem gives, from its given table. {kept.groups} is a value its check worked out
  // on the way and kept. Each is written where it stands: as text among words, as math inside \( \).
  var PLACE = /\{(given|kept)\.([a-z][a-z0-9_]*)\}/g;
  function has(table, name) { return !!table && Object.prototype.hasOwnProperty.call(table, name); }
  // A given as the pack wrote it: a fraction is stacked in math, and a decimal keeps its places.
  function givenPiece(raw, inMath) {
    // A list of values, such as a set of data, is written with commas between.
    if (Array.isArray(raw)) { return raw.map(function (one) { return givenPiece(one, inMath); }).join(", "); }
    if (typeof raw === "number") { return inMath ? tex(F(raw)) : show(F(raw)); }
    raw = String(raw).trim();
    // A number in scientific notation is typeset wherever it stands: its power is raised.
    var read = null;
    try { read = readNumber(raw); } catch (error) { read = null; }
    if (read && (read.form === "scientific" || read.form === "repeating")) { return inMath ? tex(read.value, read.form) : "\\(" + tex(read.value, read.form) + "\\)"; }
    // A whole number in quotes, as one too large to write bare has to be, prints the way a bare one does.
    if (/^-?(0|[1-9]\d*)$/.test(raw)) { return inMath ? tex(F(raw)) : show(F(raw)); }
    var value;
    try { value = parseAnswer(raw); } catch (error) { value = raw; }
    if (!(value instanceof F)) { return inMath ? "\\text{" + escapeTex(raw) + "}" : raw; }
    var m = /^(-?)(?:(\d+) )?(\d+)\/(\d+)$/.exec(raw);
    return inMath && m ? m[1] + (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}" : inMath ? mathMarks(raw) : raw;
  }
  // values: { given: the problem's given table, kept: what its check kept, by name }. A name with no value stays as
  // it is written; the checks report it.
  var SIGNS = ["times", "div", "cdot", "pm", "mp", "le", "ge", "leq", "geq", "lt", "gt", "ne", "neq", "approx", "to", "quad", "qquad", "ldots", "cdots"];
  // In math a value is one group where LaTeX reads the next group, as in \sqrt{kept.total}, x^{given.power},
  // \frac{given.top}{given.bottom} and \sqrt[3]{given.under}, where without its braces the root would take the
  // first digit alone. After a sign such as \times nothing is read, so it is no group there.
  function groupedAt(before) {
    var m = /(?:\\([A-Za-z]+)|[\^_}]|\\sqrt\s*\[[^\]]*\])\s*$/.exec(before);
    return !!m && SIGNS.indexOf(m[1]) < 0;
  }
  // Elsewhere in math a number or an expression is written so that what stands around it reads as its value does.
  //   In front of a letter, a bracket, a root or π it is the number that multiplies it, so 1 is left out and -1 is
  //   a minus: {given.a}x is x, and not 1x.
  //   A number below zero stands in brackets after a sign of operation and after what it multiplies:
  //   x + {given.c} is x + (-3), and not x + -3.
  //   Before a power, anything but a plain number or one letter stands in brackets: {given.b}^2 is (-3)^2 and not
  //   -3^2, which is -9. The mark of a limit from one side, x \to {given.at}^-, is no power.
  //   A number in scientific notation stands in brackets beside a sign of multiplying or dividing.
  //   A sum, as a value a check kept can be, stands in brackets wherever it is multiplied, divided or taken away:
  //   2{kept.sum} is 2(x + 1), and not 2x + 1. So does a fraction straight after a number, where it would read as
  //   a mixed number.
  var IN_FRONT_OF = new RegExp("^(?:[A-Za-z(]|\\\\(?:left\\s*\\(|sqrt(?![A-Za-z])|pi(?![A-Za-z]))|" + GREEK_ONE + ")");
  var TIMES_SIGN = "(?:[×÷·\\/*]|\\\\(?:times|cdot|div)(?![A-Za-z]))";
  var AFTER_TIMES = new RegExp(TIMES_SIGN + "\\s*$"), BEFORE_TIMES = new RegExp("^\\s*" + TIMES_SIGN);
  var TWO_GROUPS = /\\(?:[dtc]?frac|[dt]?binom|overset|underset|stackrel)\s*$/, PLACE_LAST = /\{(?:given|kept)\.[a-z][a-z0-9_]*\}\s*$/;
  function inFrontAt(before, after) { return IN_FRONT_OF.test(after) && !/[\d.]$/.test(before); }
  // Whether what is written before a place is a number, a letter or a closing bracket: what follows multiplies it.
  function afterAThing(before) {
    var m = /(?:[\d)]|(\\?)[A-Za-z]+)\s*$/.exec(before);
    return !!m && m[1] !== "\\";
  }
  function powerAt(after) { return /^\s*\^/.test(after) && !/^\s*\^\s*(?:[+\-−]|\{\s*[+\-−]\s*\})/.test(after); }
  // Whether math has a sign of adding or taking away outside every bracket: x + 1 has, and 2(x + 1) has not.
  function sumWritten(piece) {
    for (var i = 1, deep = 0; i < piece.length - 2; i++) {
      var c = piece.charAt(i);
      if ("{([".indexOf(c) >= 0) { deep += 1; } else if ("})]".indexOf(c) >= 0) { deep -= 1; }
      else if (deep === 0 && c === " " && "+-".indexOf(piece.charAt(i + 1)) >= 0 && piece.charAt(i + 2) === " ") { return true; }
    }
    return false;
  }
  // What stands before a place, for telling how the place is read. Another place straight before it stands as a
  // number there, unless the two are the two groups \frac reads.
  function beforePlace(before) {
    var last = PLACE_LAST.exec(before);
    return last && !TWO_GROUPS.test(before.slice(0, last.index)) ? before.slice(0, last.index) + "0" : before;
  }
  function inExpression(piece, before, after) {
    var below = piece.charAt(0) === "-", sum = sumWritten(piece), timesBefore = AFTER_TIMES.test(before), timesAfter = BEFORE_TIMES.test(after);
    var minusBefore = /(?:[\-−]|\\(?:pm|mp))\s*$/.test(before), thingBefore = afterAThing(before);
    var bracketed = (below && (timesBefore || minusBefore || /\+\s*$/.test(before) || thingBefore)) ||
      (sum && (timesBefore || timesAfter || minusBefore || thingBefore || IN_FRONT_OF.test(after) || /^\{(?:given|kept)\./.test(after))) ||
      (/^\\frac/.test(piece) && /\d\s*$/.test(before)) ||
      (piece.indexOf("\\times") >= 0 && (timesBefore || timesAfter)) ||
      (powerAt(after) && !/^(?:\d+(?:\{,\}\d+)*(?:\.\d+)?|[A-Za-z])$/.test(piece));
    if (bracketed) { return piece.indexOf("\\frac") >= 0 ? "\\left(" + piece + "\\right)" : "(" + piece + ")"; }
    if (/^-?1$/.test(piece) && inFrontAt(before, after)) { return below ? "-" : ""; }
    return piece;
  }
  function givenInMath(piece, raw, before, after) { return Array.isArray(raw) || /^\\text\{/.test(piece) ? piece : inExpression(piece, before, after); }
  // Each given or kept value of 0 that a problem's math writes in front of a letter or a bracket, where it prints a
  // term that is not there: 0x.
  function zerosInFront(problem, kept) {
    var out = [];
    WRITTEN.forEach(function (field) {
      var table = problem[field];
      if (!table || typeof table !== "object") { return; }
      Object.keys(table).forEach(function (language) {
        [].concat(table[language]).forEach(function (line) {
          String(line).replace(/\\\(([\s\S]*?)\\\)/g, function (all, math) {
            math.replace(PLACE, function (place, kind, name, at) {
              var zero = kind === "given" ? has(problem.given, name) && /^-?0+(?:\.0+)?$/.test(String(problem.given[name]).trim()) : !!kept && has(kept, name) && kept[name].text === "0";
              var before = beforePlace(math.slice(0, at)), written = kind + "." + name;
              if (zero && !groupedAt(before) && inFrontAt(before, math.slice(at + place.length)) && out.indexOf(written) < 0) { out.push(written); }
              return place;
            });
            return all;
          });
        });
      });
    });
    return out;
  }
  function fill(text, values) {
    values = values || {};
    var out = "", rest = String(text), inMath = false;
    function put(part) {
      return part.replace(PLACE, function (all, kind, name, at) {
        var before = beforePlace(part.slice(0, at)), after = part.slice(at + all.length);
        if (kind === "given") {
          if (!has(values.given, name)) { return all; }
          if (!inMath) { return givenPiece(values.given[name], false); }
          var piece = givenPiece(values.given[name], true);
          return groupedAt(before) ? "{" + piece + "}" : givenInMath(piece, values.given[name], before, after);
        }
        if (!has(values.kept, name)) { return all; }
        var value = values.kept[name];
        if (!inMath) { return value.math ? "\\(" + value.tex + "\\)" : value.text; }
        return groupedAt(before) ? "{" + value.tex + "}" : value.expression ? inExpression(value.tex, before, after) : value.tex;
      });
    }
    while (rest.length) {
      var mark = rest.indexOf(inMath ? "\\)" : "\\(");
      if (mark < 0) { out += put(rest); break; }
      out += put(rest.slice(0, mark)) + rest.slice(mark, mark + 2);
      rest = rest.slice(mark + 2);
      inMath = !inMath;
    }
    return out;
  }
  // A picture with a problem's own values written into its words: a side labelled "{given.long} cm" prints the number
  // the text prints, and the key's picture can show a value its check kept. A copy: the pack's picture is not changed.
  function fillFigure(figure, values) {
    values = values || {};
    function write(text) {
      return text.replace(PLACE, function (all, kind, name) {
        if (kind === "given") { return has(values.given, name) ? givenPiece(values.given[name], false) : all; }
        return has(values.kept, name) && !values.kept[name].math ? values.kept[name].text : all;
      });
    }
    function walk(value) {
      if (typeof value === "string") { return value.indexOf("{") < 0 ? value : write(value); }
      if (Array.isArray(value)) { return value.map(walk); }
      if (value && typeof value === "object") {
        var out = {};
        Object.keys(value).forEach(function (key) { out[key] = walk(value[key]); });
        return out;
      }
      return value;
    }
    return figure === undefined || figure === null ? null : walk(figure);
  }
  // Every {given.name} and {kept.name} a picture writes.
  function placesInPicture(figure) {
    var out = [];
    JSON.stringify(figure === undefined ? null : figure, function (key, value) {
      if (typeof value === "string") { value.replace(PLACE, function (all, kind, name) { out.push({ kind: kind, name: name }); return all; }); }
      return value;
    });
    return out;
  }
  // Every {given.name} and {kept.name} a problem writes, with the part of the problem it is in.
  var WRITTEN = ["text", "work", "hints", "solution", "steps", "key_steps", "look_for"];
  // A value a check kept is printed where a solution is worked, and not in what the student is asked.
  var KEPT_IN = ["hints", "solution", "steps", "key_steps"];
  function placesIn(problem) {
    var out = [];
    WRITTEN.forEach(function (field) {
      var table = problem[field];
      if (!table || typeof table !== "object") { return; }
      Object.keys(table).forEach(function (language) {
        [].concat(table[language]).forEach(function (line) {
          String(line).replace(PLACE, function (all, kind, name) { out.push({ field: field, kind: kind, name: name }); return all; });
        });
      });
    });
    return out;
  }

  /* ---------- facts a problem takes as known ---------- */

  // How many sides a shape has, the faces of a solid and what a coin is worth are not written in a problem. A check
  // looks them up here, so the kit checks them like the rest: sides("hexagon") is 6, solid("cube").faces is 6 and
  // coin("dime") is 10. A length or a time is turned into another by Amount: Amount(1, "week").to("days") is 7.
  var POLYGONS = [null, null, null, ["triangle", "triángulo"], ["quadrilateral", "cuadrilátero"], ["pentagon", "pentágono"], ["hexagon", "hexágono"],
    ["heptagon", "heptágono"], ["octagon", "octágono"], ["nonagon", "eneágono"], ["decagon", "decágono"], ["hendecagon", "endecágono"],
    ["dodecagon", "dodecágono"]];
  var SIDES = { square: 4, rectangle: 4, rhombus: 4, parallelogram: 4, trapezoid: 4, kite: 4, cuadrado: 4, "rectángulo": 4, rombo: 4,
    paralelogramo: 4, trapecio: 4, cometa: 4, "octógono": 8, "nonágono": 9, circle: 0, oval: 0, ellipse: 0, "círculo": 0, "óvalo": 0, elipse: 0 };
  POLYGONS.forEach(function (names, count) { (names || []).forEach(function (name) { SIDES[name] = count; }); });
  function nameOf(text, what) {
    if (typeof text !== "string" || !text.trim()) { throw new Error(what + ' takes a name in quotes, as ' + what + '("' + (what === "coin" ? "dime" : what === "solid" ? "cube" : "hexagon") + '").'); }
    return text.trim().toLowerCase().replace(/\s+/g, " ");
  }
  function lookedUp(table, text, what) {
    var name = nameOf(text, what), one = has(table, name) ? name : has(table, name.replace(/e?s$/, "")) ? name.replace(/e?s$/, "") : name.replace(/s$/, "");
    if (!has(table, one)) { throw new Error(what + " does not know " + JSON.stringify(text) + ". It knows: " + Object.keys(table).join(", ") + "."); }
    return table[one];
  }
  function sides(name) { return lookedUp(SIDES, name, "sides"); }
  // polygon(5) is "pentagon", and polygon(5, "es") is "pentágono".
  function polygon(count, language) {
    var names = POLYGONS[typeof count === "number" ? count : Number(fractionOf(count, "polygon").n)];
    if (!names) { throw new Error("polygon takes a number of sides from 3 to 12, and gives the name: polygon(5) is \"pentagon\"."); }
    if (language !== undefined && language !== "en" && language !== "es") { throw new Error('polygon gives a name in "en" or "es". In another language the check holds its own list of names.'); }
    return names[language === "es" ? 1 : 0];
  }
  // A solid with flat faces has faces, edges and vertices. One with a curved surface has flat faces and a curved
  // one, and books do not agree on its edges, so those are not given. .rolls says whether it has a curved surface
  // to roll on.
  var SOLIDS = {};
  function flatSolid(names, faces, edges, vertices) {
    names.forEach(function (name) { SOLIDS[name] = Object.freeze({ faces: faces, edges: edges, vertices: vertices, flat: faces, curved: 0, rolls: false }); });
  }
  function roundSolid(names, flat) {
    names.forEach(function (name) {
      var solid = { flat: flat, curved: 1, rolls: true };
      ["faces", "edges", "vertices"].forEach(function (part) {
        Object.defineProperty(solid, part, { get: function () {
          throw new Error("Books do not agree on the " + part + " of a " + names[0] + ". solid(\"" + names[0] + "\").flat is how many flat faces it has, " + flat + ", and .curved how many curved, 1.");
        } });
      });
      SOLIDS[name] = Object.freeze(solid);
    });
  }
  flatSolid(["cube", "cubo"], 6, 12, 8);
  flatSolid(["rectangular prism", "cuboid", "box", "prisma rectangular", "caja"], 6, 12, 8);
  flatSolid(["tetrahedron", "tetraedro"], 4, 6, 4);
  flatSolid(["octahedron", "octaedro"], 8, 12, 6);
  flatSolid(["dodecahedron", "dodecaedro"], 12, 30, 20);
  flatSolid(["icosahedron", "icosaedro"], 20, 30, 12);
  [[3, "triangular", "triangular"], [4, "square", "cuadrada"], [5, "pentagonal", "pentagonal"], [6, "hexagonal", "hexagonal"], [8, "octagonal", "octagonal"]].forEach(function (base) {
    var n = base[0];
    if (n !== 4) { flatSolid([base[1] + " prism", "prisma " + base[2]], n + 2, 3 * n, 2 * n); }
    flatSolid([base[1] + " pyramid", "pirámide " + base[2]].concat(n === 4 ? ["pirámide cuadrangular"] : []), n + 1, 2 * n, n + 1);
  });
  roundSolid(["cylinder", "cilindro"], 2);
  roundSolid(["cone", "cono"], 1);
  roundSolid(["sphere", "esfera", "ball"], 0);
  function solid(name) { return lookedUp(SOLIDS, name, "solid"); }
  // What a coin of the United States is worth, in cents.
  var COIN_CENTS = { penny: 1, nickel: 5, dime: 10, quarter: 25, "half dollar": 50, dollar: 100, "dollar coin": 100 };
  function coin(name) {
    var text = nameOf(name, "coin");
    return lookedUp(COIN_CENTS, text === "pennies" ? "penny" : text, "coin");
  }

  /* ---------- answer checks ---------- */

  function range(a, b, step) {
    if (b === undefined) { b = a; a = 0; }
    step = step || 1;
    var out = [];
    for (var i = a; step > 0 ? i < b : i > b; i += step) { out.push(i); }
    return out;
  }
  function sum(list) {
    var total = F(0);
    list.forEach(function (x) { total = total.add(x !== null && typeof x === "object" && typeof x.add === "function" ? x : F(x)); });
    return total instanceof F && total.isWhole() && list.every(function (x) { return typeof x === "number"; }) ? Number(total.n) : total;
  }

  // A number as a check writes it, exactly: 0.25 written there is one quarter. Only where what comes of it is proved
  // exactly afterwards, since a decimal the computer worked out is not the number it stands for.
  // A number too small or too large to be printed in full is read from its power of ten: 1e-7, 1e22.
  function written(x) {
    if (typeof x !== "number" || Number.isSafeInteger(x) || !isFinite(x)) { return f(x); }
    var m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
    var digits = BigInt(m[2] + (m[3] || "")), power = Number(m[4] || 0) - (m[3] || "").length;
    var value = power >= 0 ? F(digits * 10n ** BigInt(power)) : F(digits, 10n ** BigInt(-power));
    return m[1] ? value.neg() : value;
  }
  /* ---------- functions of a letter ---------- */

  // An expression that is more than one polynomial over another: sin x, e^{2x}, ln x, √(x − 4), |x + 2|, 5 · 2^{n − 1},
  // and numbers such as ln 3 and e − 1. It is held as a polynomial, or one over another, in its letters and in
  // "kernels": one name for each function of something, such as sin 3x. So the arithmetic of polynomials does the
  // work, like terms combine and common factors cancel. What ties kernels to one another is put in when each is
  // made (tan is sin over cos, e^{a + b} is e^a e^b, ln 18 is ln 2 + 2 ln 3, √(12x^3) is 2x√3√x) and after each step
  // (√x squared is x). Letters under a root or in a log are taken to be above zero.
  function Fn(whole) { this.whole = whole; }
  kind(Fn, true);
  var FN_KERNELS = {}, FN_BY_KEY = {};

  // --- decimals to 80 places, as whole numbers of 10^-80: enough to tell two expressions apart by their values ---
  var DEC = 10n ** 80n, DEC_PI = null, DEC_LN = {}, NO_DECIMAL = "no value there";
  function decOf(x) {
    if (x instanceof F) { return x.n * DEC / x.d; }
    var bounds = boundsOf(wideOf(x), 86);
    return (bounds[0] + bounds[1]) / 2000000n;
  }
  function decMul(a, b) { return a * b / DEC; }
  function decDiv(a, b) { if (b === 0n) { throw new Error(NO_DECIMAL); } return a * DEC / b; }
  function decRoot(a, n) {
    if (a < 0n) { if (n % 2 === 0) { throw new Error(NO_DECIMAL); } return -decRoot(-a, n); }
    return floorRoot(a * DEC ** BigInt(n - 1), BigInt(n));
  }
  function decPi() {
    if (!DEC_PI) { var bounds = piBounds(86); DEC_PI = (bounds[0] + bounds[1]) / 2000000n; }
    return DEC_PI;
  }
  // e^a is e^(a / 2^k) squared k times, with a / 2^k small enough for a short series. Twenty more places are worked
  // than are kept, since each squaring doubles what was cut off.
  function decExp(a) {
    if (a > 600n * DEC || a < -600n * DEC) { throw new Error(NO_DECIMAL); }
    var more = 10n ** 20n, unit = DEC * more, x = a * more, halvings = 0;
    while ((x < 0n ? -x : x) > unit / 64n) { x /= 2n; halvings += 1; }
    var term = unit, total = unit;
    for (var n = 1n; term !== 0n; n += 1n) { term = term * x / unit / n; total += term; }
    for (; halvings > 0; halvings -= 1) { total = total * total / unit; }
    return total / more;
  }
  // The log is found near enough as an ordinary decimal and then closed in on: each step triples the places.
  function decLn(a) {
    if (a <= 0n) { throw new Error(NO_DECIMAL); }
    var y = BigInt(Math.round((lnOf(a) - 80 * Math.LN10) * 1e15)) * DEC / 10n ** 15n;
    for (var i = 0; i < 4; i++) { var e = decExp(y); y += 2n * decDiv(a - e, a + e); }
    return y;
  }
  function decSinCos(a) {
    var pi = decPi(), turn = 2n * pi, r = a % turn;
    if (r > pi) { r -= turn; } else if (r < -pi) { r += turn; }
    var sin = 0n, cos = 0n, term = DEC;
    for (var n = 0n; term !== 0n; n += 1n) {
      if (n % 2n === 0n) { cos += n % 4n === 0n ? term : -term; } else { sin += n % 4n === 1n ? term : -term; }
      term = term * r / DEC / (n + 1n);
    }
    return [sin, cos];
  }
  function decAtan(a) {
    var below = a < 0n, turned = false, halvings = 0;
    if (below) { a = -a; }
    if (a > DEC) { a = decDiv(DEC, a); turned = true; }
    // The angle is halved until its tangent is small: atan x = 2 atan(x / (1 + √(1 + x²))).
    while (a > DEC / 8n) { a = decDiv(a, DEC + decRoot(DEC + decMul(a, a), 2)); halvings += 1; }
    var total = 0n, term = a, square = decMul(a, a);
    for (var k = 1n; term !== 0n; k += 2n) { total += (k % 4n === 1n ? term : -term) / k; term = decMul(term, square); }
    for (; halvings > 0; halvings -= 1) { total *= 2n; }
    if (turned) { total = decPi() / 2n - total; }
    return below ? -total : total;
  }
  function decPow(a, power) {
    var up = power < 0 ? -power : power, out = DEC, base = a;
    for (; up > 0; up = Math.floor(up / 2)) { if (up % 2) { out = decMul(out, base); } base = decMul(base, base); }
    return power < 0 ? decDiv(DEC, out) : out;
  }
  function decLnOf(prime) {
    if (!has(DEC_LN, prime)) { DEC_LN[prime] = decLn(BigInt(prime) * DEC); }
    return DEC_LN[prime];
  }

  // --- kernels ---

  // One spelling of a polynomial, or of one over another, to tell two kernels of the same thing as one.
  function fnKey(w) {
    w = fnW(w);
    function one(p) { return Object.keys(p.terms).sort().map(function (key) { return key + ":" + p.terms[key][0]; }).join(" + "); }
    return w instanceof Rational ? "(" + one(w.above) + ")/(" + one(w.below) + ")" : one(w);
  }
  // kind: sin, cos, asin, acos, atan, ln, exp (n: its base, "e" or a prime), root (n: which root), abs, or alt for
  // (−1)^n. arg: what it is of.
  // Its name comes from what it is and never from when it was made, so that an expression is held, ordered and
  // written the same way whatever was worked out before it.
  function fnHash(text) {
    var a = 0x811c9dc5, b = 0x9e3779b9;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
      b = ((b << 13) | (b >>> 19)) >>> 0;
    }
    return a.toString(36) + b.toString(36);
  }
  function fnKernel(kind, arg, n) {
    var key = kind + (n === undefined ? "" : " " + n) + " of " + fnKey(arg);
    if (!has(FN_BY_KEY, key)) {
      var name = "⟦" + fnHash(key) + "⟧";
      while (has(FN_KERNELS, name)) { name = name.slice(0, -1) + "+⟧"; }
      FN_BY_KEY[key] = name;
      FN_KERNELS[name] = { kind: kind, arg: arg, n: n };
    }
    return lettered(FN_BY_KEY[key]);
  }
  function fnIs(name) { return has(FN_KERNELS, name); }
  // The arithmetic of polynomials hands back a plain number when nothing else is left. Here that is a polynomial.
  function fnW(w) { return isNumber(w) ? polyOf(w) : w; }
  function fnHas(w) { return fnW(w).letters().some(fnIs); }
  // What something is held as inside: a polynomial or one over another.
  function fnWhole(x, what) {
    if (x instanceof Fn) { return x.whole; }
    if (x instanceof Poly || x instanceof Rational) { return x; }
    return polyOf(exactOf(x, what || "This"));
  }
  // What is handed back: a plain number, polynomial or fraction of them when no function is left in it.
  function fnOut(w) {
    w = fnReduce(fnW(w));
    if (fnHas(w)) { return new Fn(w); }
    return w instanceof Poly && !w.letters().length ? w.constant() : w;
  }
  function fnTerm(p) { var terms = termsOf(p); return terms.length === 1 ? terms[0] : null; }
  // Whether the term that stands last in a fixed order is below zero, to give a thing and its opposite one spelling.
  function fnBelowZero(w) {
    w = fnW(w);
    function lead(p) { var keys = Object.keys(p.terms).sort(); return keys.length ? signOfReal(p.terms[keys[keys.length - 1]][0]) : 0; }
    return (w instanceof Rational ? lead(w.above) * lead(w.below) : lead(w)) < 0;
  }
  // The fraction every term shares, above zero: 6x + 4 is 2(3x + 2), and x/2 + 1/3 is (1/6)(3x + 2).
  function fnContent(p) {
    var top = 0n, bottom = 1n, plain = true;
    termsOf(p).forEach(function (term) {
      if (!(term[0] instanceof F)) { plain = false; return; }
      top = gcd(top, absolute(term[0].n));
      bottom = lcm(bottom, term[0].d);
    });
    if (!plain || top === 0n) { return F(1); }
    var shared = 0n;
    termsOf(p).forEach(function (term) { shared = gcd(shared, absolute(term[0].n * (bottom / term[0].d))); });
    return F(shared, bottom);
  }
  function fnNoValue(error) {
    return /not a real number|divides by zero|is zero there|has no value|above 0/.test(error.message) ? new Error("This has no value there: " + error.message) : error;
  }

  // Each function of a whole, as a whole. A number goes in exactly where it has an exact value.
  var FN_EXACT = { sin: sin, cos: cos, asin: asin, acos: acos, atan: atan };
  function fnBuild(kind, w, n) {
    w = fnW(w);
    switch (kind) {
      case "sin": case "cos": case "asin": case "acos": case "atan": return fnAngle(kind, w);
      case "ln": return fnLnWhole(w);
      case "exp": return fnExpOf(n, w);
      case "root": return fnRootWhole(w, n);
      case "abs": return fnAbsWhole(w);
      default:
        // (−1)^n: what is even in the power changes nothing, so n − 1 and 3n + 1 are both n + 1, and that is −(−1)^n.
        if (!(w instanceof Poly) || !termsOf(w).every(function (term) { return term[0] instanceof F && term[0].d === 1n; })) { return fnKernel("alt", w); }
        var odd = termsOf(w).filter(function (term) { return term[0].n % 2n !== 0n; }), sign = 1;
        var left = polyFrom(odd.filter(function (term) { if (!Object.keys(term[1]).length) { sign = -1; return false; } return true; }).map(function (term) { return [F(1), term[1]]; }));
        return scaledBy(termsOf(left).length ? fnKernel("alt", left) : polyOf(1), F(sign));
    }
  }
  function fnAngle(kind, w) {
    w = fnW(w);
    if (!w.letters().length) {
      try { return polyOf(FN_EXACT[kind](w.constant())); } catch (error) {
        if (/has no value|takes a number from/.test(error.message)) { throw error; }
      }
    }
    if (kind === "acos") { return fnKernel(kind, w); }
    // sin(−u) is −sin u and cos(−u) is cos u, so each angle is kept one way round.
    var turned = fnBelowZero(w), made = fnKernel(kind, turned ? w.neg() : w);
    return turned && kind !== "cos" ? made.neg() : made;
  }
  function fnTrigWhole(name, w) {
    var one = polyOf(1);
    switch (name) {
      case "sin": case "cos": return fnAngle(name, w);
      case "tan": return fnAngle("sin", w).div(fnAngle("cos", w));
      case "sec": return one.div(fnAngle("cos", w));
      case "csc": return one.div(fnAngle("sin", w));
      default: return fnAngle("cos", w).div(fnAngle("sin", w));
    }
  }
  // The log of a number is written in the logs of its primes, so that ln 18 − ln 2 is seen to be 2 ln 3.
  function fnLnNumber(c) {
    if (signOfReal(c) <= 0) { throw new Error("The log of " + c + " is not a real number. A log takes a number above 0."); }
    if (!(c instanceof F)) {
      // A root of a fraction: some power of it is a fraction, and its log is that log divided.
      for (var k = 2; k <= 12; k++) {
        var up;
        try { up = c.pow(F(k)); } catch (error) { break; }
        if (up instanceof F) { return fnLnNumber(up).div(k); }
      }
      return fnKernel("ln", polyOf(c));
    }
    var out = polyOf(0), above, below;
    try { above = primesOf(c.n); below = primesOf(c.d); } catch (error) { return fnKernel("ln", polyOf(c)); }
    above.forEach(function (pair) { out = out.add(fnKernel("ln", polyOf(F(pair[0]))).mul(F(pair[1]))); });
    below.forEach(function (pair) { out = out.sub(fnKernel("ln", polyOf(F(pair[0]))).mul(F(pair[1]))); });
    return out;
  }
  function fnLnWhole(w) {
    w = fnW(w);
    if (w instanceof Rational) { return fnLnWhole(w.above).sub(fnLnWhole(w.below)); }
    var terms = termsOf(w);
    if (!terms.length) { throw new Error("The log of 0 is not a number. A log takes a number above 0."); }
    if (terms.length > 1) {
      var content = fnContent(w);
      return fnLnNumber(content).add(fnKernel("ln", scaledBy(w, F(1).div(content))));
    }
    if (signOfReal(terms[0][0]) < 0) {
      if (!Object.keys(terms[0][1]).length) { fnLnNumber(terms[0][0]); }
      return fnKernel("ln", w);
    }
    var out = fnLnNumber(terms[0][0]);
    Object.keys(terms[0][1]).forEach(function (name) {
      var k = FN_KERNELS[name], part;
      if (k && k.kind === "exp") {
        part = k.n === "e" ? k.arg : k.arg.mul(fnLnNumber(F(BigInt(k.n))));
      } else if (k && k.kind === "root") {
        part = fnLnWhole(k.arg).div(k.n);
      } else {
        part = fnKernel("ln", lettered(name));
      }
      out = out.add(part.mul(F(terms[0][1][name])));
    });
    return out;
  }
  // base^x, with base "e" or a prime: one kernel for each term of x, so that e^{x + 1} is e^x times e.
  function fnExpOf(base, x) {
    x = fnW(x);
    if (x instanceof Rational) { return fnExpTerm(base, x); }
    var out = polyOf(1);
    termsOf(x).forEach(function (term) { out = out.mul(fnExpTerm(base, polyFrom([term]))); });
    return out;
  }
  function fnExpTerm(base, x) {
    if (!x.letters().length && base !== "e" && x.constant() instanceof F) { return polyOf(F(BigInt(base)).pow(x.constant())); }
    // e to a log: e^{ln 5} is 5, e^{2 ln x} is x², and e^{x ln 2} is 2^x.
    var one = base === "e" && x instanceof Poly ? fnTerm(x) : null;
    var logs = one ? Object.keys(one[1]).filter(function (name) { return fnIs(name) && FN_KERNELS[name].kind === "ln" && one[1][name] === 1; }) : [];
    if (logs.length === 1) {
      var of = FN_KERNELS[logs[0]].arg, others = {};
      Object.keys(one[1]).forEach(function (name) { if (name !== logs[0]) { others[name] = one[1][name]; } });
      var rest = polyFrom([[one[0], others]]);
      if (!of.letters().length && of.constant() instanceof F && of.constant().d === 1n) { return fnExpOf(String(of.constant().n), rest); }
      if (!rest.letters().length && rest.constant() instanceof F && absolute(rest.constant().n) <= 20n && rest.constant().d <= 60n) { return fnW(fnPower(of, rest)); }
    }
    var turned = fnBelowZero(x), arg = turned ? x.neg() : x, times = 1;
    if (arg instanceof Poly) {
      // 3x in the power is the kernel of x, cubed.
      var content = fnContent(arg);
      if (content.d === 1n && content.n > 1n && content.n <= 20n) { times = Number(content.n); arg = scaledBy(arg, F(1, content.n)); }
    }
    var made = fnKernel("exp", arg, base).pow(times);
    return turned ? polyOf(1).div(made) : made;
  }
  // A root of a whole. What can come out from under it does: a number, a letter's power, a factor that repeats.
  function fnRootWhole(w, n) {
    w = fnW(w);
    if (w instanceof Rational) { return fnRootWhole(w.above, n).div(fnRootWhole(w.below, n)); }
    var one = fnTerm(w), out;
    if (!termsOf(w).length) { return polyOf(0); }
    if (one) {
      out = polyOf(rootOf(one[0], n));
      Object.keys(one[1]).forEach(function (name) { out = out.mul(fnLetterRoot(name, F(one[1][name], n))); });
      return out;
    }
    var content = fnContent(w), rest = scaledBy(w, F(1).div(content)), inside = polyOf(1);
    out = polyOf(rootOf(content, n));
    if (n % 2 && fnBelowZero(rest)) { rest = rest.neg(); out = out.neg(); }
    var parts = null;
    if (!fnHas(rest) && plainNumbers(rest)) { try { parts = rest.factored(); } catch (error) { parts = null; } }
    if (parts instanceof Factored && isNumber(parts.front) && parts.front instanceof F && parts.front.eq(1) && parts.factors.some(function (pair) { return pair[1] >= n; })) {
      parts.factors.forEach(function (pair) {
        out = out.mul(pair[0].pow(Math.floor(pair[1] / n)));
        inside = inside.mul(pair[0].pow(pair[1] % n));
      });
      return inside.letters().length ? out.mul(fnTerm(inside) ? fnRootWhole(inside, n) : fnKernel("root", inside, n)) : out;
    }
    // One factor to a power under the root is that power of the factor's root: the sixth root of (x^2 + 1)^2 is
    // the cube root of x^2 + 1.
    if (parts instanceof Factored && isNumber(parts.front) && parts.front instanceof F && parts.front.eq(1) && parts.factors.length === 1 && parts.factors[0][1] > 1) {
      var shared = Number(gcd(BigInt(parts.factors[0][1]), BigInt(n)));
      return out.mul(fnKernel("root", parts.factors[0][0], n / shared).pow(parts.factors[0][1] / shared));
    }
    return out.mul(fnKernel("root", rest, n));
  }
  // A letter to a fraction: x^{7/2} is x^3 times the kernel √x.
  function fnLetterRoot(name, q) {
    var k = FN_KERNELS[name];
    if (k && k.kind === "root") { return fnRootWhole(k.arg, k.n * Number(q.d)).pow(Number(q.n)); }
    if (k && k.kind === "exp") { return fnExpOf(k.n, k.arg.mul(q)); }
    var whole = q.n / q.d, left = q.n - whole * q.d, out = lettered(name).pow(Number(whole));
    return left ? out.mul(fnKernel("root", lettered(name), Number(q.d)).pow(Number(left))) : out;
  }
  function fnAbsWhole(w) {
    w = fnW(w);
    if (w instanceof Rational) { return fnAbsWhole(w.above).div(fnAbsWhole(w.below)); }
    var one = fnTerm(w);
    if (!termsOf(w).length) { return w; }
    if (one) {
      var out = polyOf(signOfReal(one[0]) < 0 ? one[0].neg() : one[0]);
      Object.keys(one[1]).forEach(function (name) {
        var k = FN_KERNELS[name], power = one[1][name];
        var above = !!k && (k.kind === "exp" || k.kind === "abs" || (k.kind === "root" && k.n % 2 === 0));
        out = out.mul(lettered(name).pow(above ? power : power - power % 2));
        if (!above && power % 2) { out = out.mul(fnKernel("abs", lettered(name))); }
      });
      return out;
    }
    var content = fnContent(w), rest = scaledBy(w, F(1).div(content));
    return polyOf(content).mul(fnKernel("abs", fnBelowZero(rest) ? rest.neg() : rest));
  }
  // One thing to the power of another.
  function fnPower(b, x) {
    var base = fnWhole(b, "pow"), power = fnWhole(x, "pow");
    if (!power.letters().length && power.constant() instanceof F) {
      var c = power.constant();
      if (absolute(c.n) > 20n || c.d > 60n) { throw new Error("A power here is a whole number from -20 to 20, or a fraction of small numbers such as F(3, 2)."); }
      return fnW((c.d === 1n ? base : fnRootWhole(base, Number(c.d))).pow(Number(c.n)));
    }
    if (!base.letters().length) {
      var number = base.constant(), out = polyOf(1);
      if (number instanceof F && number.n !== 0n) {
        primesOf(absolute(number.n)).forEach(function (pair) { out = out.mul(fnExpOf(String(pair[0]), power.mul(F(pair[1])))); });
        primesOf(number.d).forEach(function (pair) { out = out.div(fnExpOf(String(pair[0]), power.mul(F(pair[1])))); });
        return number.n < 0n ? out.mul(fnBuild("alt", power)) : out;
      }
    }
    return fnExpOf("e", power.mul(fnLnWhole(base)));
  }

  // --- what ties kernels together, put in after each step ---

  // √x squared is x, |x| squared is x², and (−1)^n squared is 1.
  function fnLower(p) {
    var changed = false, out = polyOf(0);
    termsOf(p).forEach(function (term) {
      var part = null, powers = {};
      Object.keys(term[1]).forEach(function (name) {
        var k = FN_KERNELS[name], power = term[1][name], period = !k ? 0 : k.kind === "root" ? k.n : k.kind === "abs" || k.kind === "alt" ? 2 : 0;
        if (!period || power < period) { powers[name] = power; return; }
        changed = true;
        powers[name] = power % period;
        var value = k.kind === "root" ? k.arg : k.kind === "abs" ? k.arg.mul(k.arg) : polyOf(1);
        part = (part || polyOf(1)).mul(value.pow(Math.floor(power / period)));
      });
      var rest = polyFrom([[term[0], powers]]);
      out = out.add(part ? part.mul(rest) : rest);
    });
    return changed ? out : p;
  }
  // sin² + cos² is 1. Each of the two is tried written in the other, and the shortest way of writing the whole
  // is kept: sin²x stays as it is, 1 − cos²x becomes sin²x, and (1 − cos²x)/sin x becomes sin x.
  function fnSwap(p, from, to) {
    var changed = false, out = polyOf(0), rest = polyOf(1).sub(lettered(to).pow(2));
    termsOf(p).forEach(function (term) {
      var power = term[1][from] || 0, powers = {};
      if (power < 2) { out = out.add(polyFrom([term])); return; }
      changed = true;
      Object.keys(term[1]).forEach(function (name) { powers[name] = name === from ? power % 2 : term[1][name]; });
      out = out.add(polyFrom([[term[0], powers]]).mul(rest.pow(Math.floor(power / 2))));
    });
    return changed ? out : p;
  }
  function fnSize(w) {
    function of(p) { return termsOf(p).reduce(function (total, term) { return total + 100 + degreeOf(term); }, 0); }
    return w instanceof Rational ? of(w.above) + of(w.below) + 50 : of(w);
  }
  function fnPythagoras(w) {
    w = fnW(w);
    var pairs = {};
    w.letters().forEach(function (name) {
      var k = FN_KERNELS[name];
      if (k && (k.kind === "sin" || k.kind === "cos")) { (pairs[fnKey(k.arg)] = pairs[fnKey(k.arg)] || {})[k.kind] = name; }
    });
    Object.keys(pairs).forEach(function (key) {
      var s = pairs[key].sin, c = pairs[key].cos, arg = FN_KERNELS[s || c].arg;
      function squared(p) { return termsOf(p).some(function (term) { return (term[1][s] || 0) >= 2 || (term[1][c] || 0) >= 2; }); }
      var above = w instanceof Rational ? w.above : w, below = w instanceof Rational ? w.below : null;
      if (!squared(above) && !(below && squared(below))) { return; }
      s = s || fnKernel("sin", arg).letters()[0];
      c = c || fnKernel("cos", arg).letters()[0];
      var best = w, least = fnSize(w);
      [above, fnSwap(above, s, c), fnSwap(above, c, s)].forEach(function (top, i) {
        (below ? [below, fnSwap(below, s, c), fnSwap(below, c, s)] : [null]).forEach(function (bottom, j) {
          if (!i && !j) { return; }
          var tried = fnW(bottom ? fnLowerAll(top.div(bottom)) : top), size = fnSize(tried);
          if (size < least) { best = tried; least = size; }
        });
      });
      w = best;
    });
    return w;
  }
  function fnLowerAll(w) {
    w = fnW(w);
    if (!(w instanceof Rational)) { return fnW(fnLower(w)); }
    var above = fnLower(w.above), below = fnLower(w.below);
    return above === w.above && below === w.below ? w : fnW(above.div(below));
  }
  // Roots of one thing in one term are one root: x^{2/3} over x^{1/6} is √x, and x over √x is √x.
  function fnRootPower(arg, q) {
    if (q.n < 0n) { return polyOf(1).div(fnRootPower(arg, q.neg())); }
    var whole = q.n / q.d, left = q.n - whole * q.d, out = arg.pow(Number(whole));
    return left ? out.mul(fnRootWhole(arg, Number(q.d)).pow(Number(left))) : out;
  }
  function fnRootsTogether(w) {
    w = fnW(w);
    var bottom = w instanceof Rational ? fnTerm(w.below) : null, above = w instanceof Rational ? w.above : w;
    if (w instanceof Rational && !bottom) { return w; }
    var down = bottom ? bottom[1] : {}, needed = false;
    function root(name) { return fnIs(name) && FN_KERNELS[name].kind === "root" ? FN_KERNELS[name] : null; }
    function letterOf(arg) { var one = arg instanceof Poly ? fnTerm(arg) : null, names = one ? Object.keys(one[1]) : []; return names.length === 1 && one[1][names[0]] === 1 && one[0] instanceof F && one[0].eq(1) ? names[0] : null; }
    var parts = termsOf(above).map(function (term) {
      var net = {}, up = {}, under = {};
      Object.keys(term[1]).forEach(function (name) { up[name] = term[1][name]; });
      Object.keys(down).forEach(function (name) { under[name] = down[name]; });
      [[up, 1], [under, -1]].forEach(function (side) {
        Object.keys(side[0]).forEach(function (name) {
          var k = root(name);
          if (!k) { return; }
          var key = fnKey(k.arg);
          if (net[key]) { needed = true; } else { net[key] = { arg: k.arg, q: F(0) }; }
          net[key].q = net[key].q.add(F(side[1] * side[0][name], k.n));
          delete side[0][name];
        });
      });
      // The letter itself on the other side of the fraction from its root joins it.
      Object.keys(net).forEach(function (key) {
        var letter = letterOf(net[key].arg);
        if (!letter) { return; }
        if ((net[key].q.n > 0n && under[letter]) || (net[key].q.n < 0n && up[letter])) {
          needed = true;
          net[key].q = net[key].q.add(F((up[letter] || 0) - (under[letter] || 0)));
          delete up[letter];
          delete under[letter];
        }
      });
      return { c: bottom ? term[0].div(bottom[0]) : term[0], up: up, under: under, net: net };
    });
    if (!needed) { return w; }
    var out = polyOf(0);
    parts.forEach(function (part) {
      var value = polyFrom([[part.c, part.up]]);
      Object.keys(part.net).forEach(function (key) { value = value.mul(fnRootPower(part.net[key].arg, part.net[key].q)); });
      if (Object.keys(part.under).length) { value = value.div(polyFrom([[F(1), part.under]])); }
      out = out.add(value);
    });
    // Kept only where it is shorter: over one root, a sum of terms comes back to where it started.
    out = fnLowerAll(fnW(out));
    var best = fnSize(out) < fnSize(w) ? out : w;
    if (!bottom || parts.length < 2) { return best; }
    // Lowest terms in powers that are fractions too. The power of a thing that every term above shares with the
    // bottom goes out of both: 2x√x + 3x∛x² + 6√x∛x² over 6x√x∛x² is 2∛x + 3√x + 6 over 6x.
    var things = {}, lowest = {};
    parts.forEach(function (part) { Object.keys(part.net).forEach(function (key) { things[key] = part.net[key].arg; }); });
    var keys = Object.keys(things);
    var counted = parts.map(function (part) {
      var up = {}, under = {}, q = {};
      Object.keys(part.up).forEach(function (name) { up[name] = part.up[name]; });
      Object.keys(part.under).forEach(function (name) { under[name] = part.under[name]; });
      keys.forEach(function (key) {
        var power = part.net[key] ? part.net[key].q : F(0), letter = letterOf(things[key]);
        // The letter itself is a power of it as well, wherever it stands.
        if (letter) { power = power.add(F((up[letter] || 0) - (under[letter] || 0))); delete up[letter]; delete under[letter]; }
        q[key] = power;
        if (!has(lowest, key) || power.sub(lowest[key]).n < 0n) { lowest[key] = power; }
      });
      return { c: part.c, up: up, under: under, q: q };
    });
    var top = polyOf(0), below = polyFrom([[F(1), counted[0].under]]);
    counted.forEach(function (part) {
      var value = polyFrom([[part.c, part.up]]);
      keys.forEach(function (key) { value = value.mul(fnRootPower(things[key], lowest[key].n < 0n ? part.q[key].sub(lowest[key]) : part.q[key])); });
      top = top.add(value);
    });
    keys.forEach(function (key) { if (lowest[key].n < 0n) { below = below.mul(fnRootPower(things[key], lowest[key].neg())); } });
    var lower = fnLowerAll(fnW(top.div(below)));
    return fnSize(lower) < fnSize(best) ? lower : best;
  }
  function fnReduce(w) {
    w = fnW(w);
    for (var round = 0; round < 8; round++) {
      var next = fnW(fnPythagoras(fnRootsTogether(fnLowerAll(w))));
      if (next === w || fnKey(next) === fnKey(w)) { return next; }
      w = next;
    }
    return w;
  }

  // --- its value as a decimal, where the letters are given decimals ---

  function fnDec(w, values) {
    w = fnW(w);
    if (w instanceof Rational) { return decDiv(fnDec(w.above, values), fnDec(w.below, values)); }
    var total = 0n;
    termsOf(w).forEach(function (term) {
      var part = decOf(term[0]);
      Object.keys(term[1]).forEach(function (name) { part = decMul(part, decPow(fnDecOf(name, values), term[1][name])); });
      total += part;
    });
    return total;
  }
  function fnDecOf(name, values) {
    if (has(values, name)) { return values[name]; }
    var k = FN_KERNELS[name], out;
    if (!k) { throw new Error(NO_DECIMAL); }
    var at = fnDec(k.arg, values);
    switch (k.kind) {
      case "sin": out = decSinCos(at)[0]; break;
      case "cos": out = decSinCos(at)[1]; break;
      case "asin": case "acos":
        if (at > DEC || at < -DEC) { throw new Error(NO_DECIMAL); }
        out = at === DEC || at === -DEC ? (at > 0n ? decPi() / 2n : -decPi() / 2n) : decAtan(decDiv(at, decRoot(DEC - decMul(at, at), 2)));
        if (k.kind === "acos") { out = decPi() / 2n - out; }
        break;
      case "atan": out = decAtan(at); break;
      case "ln": out = decLn(at); break;
      case "exp": out = decExp(k.n === "e" ? at : decMul(at, decLnOf(k.n))); break;
      case "root": out = decRoot(at, k.n); break;
      case "abs": out = at < 0n ? -at : at; break;
      default:
        if (at % DEC !== 0n) { throw new Error(NO_DECIMAL); }
        out = (at / DEC) % 2n === 0n ? DEC : -DEC;
    }
    values[name] = out;
    return out;
  }

  // --- a value put in for a letter, and the slope ---

  function fnPut(w, map) {
    w = fnW(w);
    if (w instanceof Rational) {
      var under = fnPut(w.below, map);
      if (fnIsZero(under)) { throw new Error("divides by zero"); }
      return fnW(fnPut(w.above, map).div(under));
    }
    var out = polyOf(0);
    termsOf(w).forEach(function (term) {
      var part = polyOf(term[0]);
      Object.keys(term[1]).forEach(function (name) { part = fnW(part.mul(fnW(fnPutLetter(name, map)).pow(term[1][name]))); });
      out = fnW(out.add(part));
    });
    return out;
  }
  function fnPutLetter(name, map) {
    if (has(map, name)) { return map[name]; }
    var k = FN_KERNELS[name];
    if (!k) { return lettered(name); }
    var arg = fnPut(k.arg, map);
    map[name] = fnKey(arg) === fnKey(k.arg) ? lettered(name) : fnReduce(fnW(fnBuild(k.kind, arg, k.n)));
    return map[name];
  }
  function fnPartial(p, name) {
    return polyFrom(termsOf(p).filter(function (term) { return term[1][name]; }).map(function (term) {
      var powers = {};
      Object.keys(term[1]).forEach(function (other) { powers[other] = term[1][other] - (other === name ? 1 : 0); });
      return [term[0].mul(F(term[1][name])), powers];
    }));
  }
  function fnSlope(w, letter) {
    w = fnW(w);
    if (w instanceof Rational) {
      return fnW(fnSlope(w.above, letter).mul(w.below).sub(w.above.mul(fnSlope(w.below, letter))).div(w.below.mul(w.below)));
    }
    var out = fnPartial(w, letter);
    w.letters().filter(fnIs).forEach(function (name) {
      var k = FN_KERNELS[name], inner = fnSlope(k.arg, letter), self = lettered(name), one = polyOf(1), slope;
      if (inner instanceof Poly && !termsOf(inner).length) { return; }
      // A slope is put together from wholes, any of which may have come down to a plain number.
      switch (k.kind) {
        case "sin": slope = fnKernel("cos", k.arg); break;
        case "cos": slope = fnKernel("sin", k.arg).neg(); break;
        case "ln": slope = one.div(k.arg); break;
        case "exp": slope = k.n === "e" ? self : self.mul(fnLnNumber(F(BigInt(k.n)))); break;
        case "root": slope = one.div(self.pow(k.n - 1).mul(F(k.n))); break;
        case "abs": slope = k.arg.div(self); break;
        case "asin": slope = one.div(fnRootWhole(one.sub(k.arg.mul(k.arg)), 2)); break;
        case "acos": slope = one.div(fnRootWhole(one.sub(k.arg.mul(k.arg)), 2)).neg(); break;
        case "atan": slope = one.div(one.add(k.arg.mul(k.arg))); break;
        default: throw new Error("(-1)^n has no slope: n counts whole numbers.");
      }
      out = fnW(fnW(out).add(fnW(fnW(fnPartial(w, name).mul(fnW(slope))).mul(inner))));
    });
    return fnW(out);
  }

  // --- how it is written ---

  function fnBracketed(text) { return /\\frac/.test(text) ? "\\left(" + text + "\\right)" : "(" + text + ")"; }
  // A function of something: \sin x, \sin 3x, \sin(x + 1), \sin\left(\frac{\pi x}{6}\right), \sin^{2} x, \ln|x|.
  // Inside a function or under a root, what is added comes before what is taken away: 1 − x^2, and not −x^2 + 1.
  function fnInsideTex(w) {
    var text = fnTex(w), level = 0, starts = [];
    if (text[0] !== "-") { return text; }
    for (var at = 1; at < text.length - 2; at++) {
      if (text[at] === "{" || text[at] === "(") { level += 1; } else if (text[at] === "}" || text[at] === ")") { level -= 1; }
      else if (!level && text[at] === " " && (text[at + 1] === "+" || text[at + 1] === "-") && text[at + 2] === " ") { starts.push(at); }
    }
    var first = starts.filter(function (place) { return text[place + 1] === "+"; })[0];
    if (first === undefined) { return text; }
    var next = starts.filter(function (place) { return place > first; })[0], end = next === undefined ? text.length : next;
    return text.slice(first + 3, end) + " - " + text.slice(1, first) + text.slice(end);
  }
  // The logs that are written with bars, in an antiderivative: ln|x| + C.
  var FN_BARS = null;
  function fnOfTex(word, arg, power, barred) {
    arg = fnW(arg);
    var text = fnInsideTex(arg), one = arg instanceof Poly ? fnTerm(arg) : null, names = one ? Object.keys(one[1]) : [];
    if (one && !names.length && fnAsDecimal(one[0])) { text = decimalText(one[0]); }
    // A fraction in front of the letter goes under the whole of it: \frac{\pi x}{6}, and not \frac{\pi}{6}x.
    var under = !one || !names.length ? 1n : one[0] instanceof F ? one[0].d : one[0] instanceof Surd && nothing(one[0].a) ? one[0].b.d : 1n;
    if (under !== 1n) { text = "\\frac{" + fnTex(scaledBy(arg, F(under))) + "}{" + under + "}"; }
    var bars = !!one && names.length === 1 && one[1][names[0]] === 1 && fnIs(names[0]) && FN_KERNELS[names[0]].kind === "abs" && one[0] instanceof F && one[0].eq(1);
    // A number of several parts stands in brackets: \ln(1 + \sqrt{2}), which is not \ln 1 + \sqrt{2}.
    var plain = !!one && !fnHas(arg) && !/\\frac|^-/.test(text) && !(names.length && /^\d*\.\d/.test(text)) && numberPieces(one[0]).length < 2;
    if (barred && !bars) { return word + (power > 1 ? "^{" + power + "}" : "") + (/\\frac/.test(text) ? "\\left|" + text + "\\right|" : "|" + text + "|"); }
    return word + (power > 1 ? "^{" + power + "}" : "") + (plain ? (/^\\/.test(text) ? "" : " ") + text : bars ? text : fnBracketed(text));
  }
  // Whether a fraction is one that is written as a decimal: 1.04 and 0.8, and not 1/2 or 3/4.
  function fnAsDecimal(value) {
    if (!(value instanceof F) || value.d <= 4n) { return false; }
    var twos = value.d, places = 0;
    while (twos % 2n === 0n) { twos /= 2n; }
    while (twos % 5n === 0n) { twos /= 5n; }
    if (twos !== 1n) { return false; }
    while ((10n ** BigInt(places)) % value.d !== 0n) { places += 1; }
    return places <= 4;
  }
  // A number that a power stands on: 2, 1.04, or a fraction in brackets.
  function fnBaseTex(value) {
    if (value.n < 0n) { return fnBracketed("-" + sizeTex(value)); }
    if (value.d === 1n) { return String(value.n); }
    return fnAsDecimal(value) ? decimalText(value) : "\\left(" + sizeTex(value) + "\\right)";
  }
  // What a number to a power is, as a fraction times a power of π: null where it is neither.
  function fnRootParts(c, n) {
    var up = c, tries = [0, 1, -1, 2, -2, 3, -3];
    try { for (var i = 1; i < n; i++) { up = up.mul(c); } } catch (error) { return null; }
    for (var at = 0; at < tries.length; at++) {
      var pi = F(1), left = null;
      for (var k = 0; k < Math.abs(tries[at]); k++) { pi = pi.mul(PI); }
      try { left = tries[at] > 0 ? up.div(pi) : up.mul(pi); } catch (error) { left = null; }
      if (left instanceof F) { return left.n > 0n ? { f: left, pi: tries[at] > 0 ? pi : F(1).div(pi), k: tries[at] } : null; }
    }
    return null;
  }
  // A number beside a root goes under it: 2√3 beside √x is 2√(3x), and 1/√π beside √A is √(A/π). What comes
  // back is the number left in front and the number that goes under.
  function fnUnderRoot(c, n) {
    var parts = fnRootParts(c, n), front = F(1), under = F(1);
    if (!parts) { return null; }
    try {
      primesOf(parts.f.n).forEach(function (pair) {
        var count = Number(pair[1]);
        front = front.mul(F(pair[0]).pow(F(Math.floor(count / n))));
        under = under.mul(F(pair[0]).pow(F(count % n)));
      });
      primesOf(parts.f.d).forEach(function (pair) {
        var count = Number(pair[1]), out = parts.k ? Math.floor(count / n) : Math.ceil(count / n);
        // With no π a number is not left under a root below: 1/√2 is √2/2.
        front = front.div(F(pair[0]).pow(F(out)));
        under = parts.k ? under.div(F(pair[0]).pow(F(count % n))) : under.mul(F(pair[0]).pow(F(out * n - count)));
      });
    } catch (error) {
      return null;
    }
    return { front: front, under: under.mul(parts.pi) };
  }
  // Several logs of plain numbers as one: [[1, 2], [2, 3]], which is ln 2 + 2 ln 3, is 1 times the log of 18, and
  // −(1/6) ln 2 stays as it is.
  function fnLogOne(logs) {
    var top = 0n, bottom = 1n, of = F(1);
    logs.forEach(function (pair) { bottom = lcm(bottom, pair[0].d); });
    logs.forEach(function (pair) { top = gcd(top, absolute(pair[0].n * (bottom / pair[0].d))); });
    var share = F(top, bottom);
    if (logs.every(function (pair) { return pair[0].n < 0n; })) { share = share.neg(); }
    logs.forEach(function (pair) { of = of.mul(pair[1].pow(pair[0].div(share))); });
    return { share: share, of: of };
  }
  function fnLogShort(of) { return of.n <= 1000n && of.d <= 1000n; }
  // The logs of plain numbers among the terms are written as one: ln 2 + 2 ln 3 is ln 18.
  function fnLogsTogether(terms) {
    var logs = [], rest = [];
    terms.forEach(function (term) {
      var names = Object.keys(term.up), k = names.length === 1 && term.up[names[0]] === 1 ? FN_KERNELS[names[0]] : null;
      var plain = !!k && k.kind === "ln" && !k.arg.letters().length && k.arg.constant() instanceof F && term.c instanceof F && !Object.keys(term.down).length && !term.piece;
      (plain ? logs : rest).push(plain ? [term.c, k.arg.constant()] : term);
    });
    if (!logs.length) { return terms; }
    var one = fnLogOne(logs);
    // Where one log would be of a number too long to read, each stays its own: (25/32) ln 5 − (23/16) ln 2.
    if (!fnLogShort(one.of)) { return terms; }
    return rest.concat([{ c: one.share, up: {}, down: {}, piece: fnOfTex("\\ln", polyOf(one.of), 1) }]);
  }
  // One term: its number, its letters, and its kernels. down: what it is divided by, when that is one term.
  function fnTermTex(term) {
    var c = term.c, minus = signOfReal(c) < 0, top = [], bottom = [];
    var exps = {}, angles = {}, rootsUp = {}, rootsDown = {}, lettersUp = [], lettersDown = [], laterUp = [], laterDown = [], signs = [];
    if (minus) { c = c.neg(); }
    function each(side, sign) {
      Object.keys(side).sort(byLetter).forEach(function (name) {
        var k = FN_KERNELS[name], power = side[name];
        if (!k) { (sign > 0 ? lettersUp : lettersDown).push(powerTex(name, power)); return; }
        switch (k.kind) {
          case "exp": exps[k.n] = (exps[k.n] || polyOf(0)).add(k.arg.mul(F(sign * power))); break;
          case "sin": case "cos":
            var key = fnKey(k.arg);
            angles[key] = angles[key] || { arg: k.arg, sin: 0, cos: 0 };
            angles[key][k.kind] += sign * power;
            break;
          case "root":
            var roots = sign > 0 ? rootsUp : rootsDown;
            (roots[k.n] = roots[k.n] || []).push([k.arg, power]);
            break;
          case "alt": signs.push({ key: fnKey(k.arg), text: "(-1)^{" + fnTex(k.arg) + "}" }); break;
          case "abs":
            var inside = fnInsideTex(k.arg);
            (sign > 0 ? laterUp : laterDown).push("0" + (/\\frac/.test(inside) ? "\\left|" + inside + "\\right|" : "|" + inside + "|") + (power > 1 ? "^{" + power + "}" : ""));
            break;
          case "ln": (sign > 0 ? laterUp : laterDown).push("1" + fnOfTex("\\ln", k.arg, power, !!FN_BARS && FN_BARS[name] === true)); break;
          default: (sign > 0 ? laterUp : laterDown).push("2" + fnOfTex("\\arc" + k.kind.slice(1), k.arg, power));
        }
      });
    }
    each(term.up, 1);
    each(term.down, -1);
    // Bars, then logs, then angles, each kind in the order of its writing: never in the order they were made.
    laterUp = laterUp.sort().map(function (text) { return text.slice(1); });
    laterDown = laterDown.sort().map(function (text) { return text.slice(1); });
    signs.sort(function (a, b) { return a.text < b.text ? -1 : a.text > b.text ? 1 : 0; });
    // A root beside the number joins the roots of the letters: 2√3 x√x is 2x√(3x).
    var indexes = Object.keys(rootsUp);
    if (!(c instanceof F) && indexes.length === 1) {
      var joined = fnUnderRoot(c, Number(indexes[0]));
      if (joined) { rootsUp[indexes[0]].push([polyOf(joined.under), 1]); c = joined.front; }
    }
    // A root above and the same root below are one root of a fraction: √(2E) over √m is √(2E/m).
    Object.keys(rootsDown).forEach(function (n) {
      if (!rootsUp[n]) { return; }
      var under = rootsDown[n].reduce(function (product, pair) { return fnMul(product, fnInt(pair[0], pair[1])); }, polyOf(1));
      rootsUp[n].push([fnDiv(polyOf(1), under), 1]);
      delete rootsDown[n];
    });
    var powers = [];
    // Powers of e are one power. Powers of numbers with the same thing in the power are one number to it:
    // 2^n · 13^n / 5^{2n} is 1.04^n.
    Object.keys(exps).forEach(function (base) {
      var power = exps[base];
      if (power instanceof Poly && !termsOf(power).length) { return; }
      if (base === "e") {
        // A log in the power is the base of a power: e^{n ln r} is r^n, and e^{t ln(r + 1)} is (r + 1)^t.
        var bases = {}, kept = polyOf(0);
        if (power instanceof Poly) {
          termsOf(power).forEach(function (term) {
            var logs = Object.keys(term[1]).filter(function (name) { return fnIs(name) && FN_KERNELS[name].kind === "ln"; }), rest = {};
            if (logs.length !== 1 || term[1][logs[0]] !== 1) { kept = kept.add(polyFrom([term])); return; }
            Object.keys(term[1]).forEach(function (name) { if (name !== logs[0]) { rest[name] = term[1][name]; } });
            bases[logs[0]] = (bases[logs[0]] || polyOf(0)).add(polyFrom([[term[0], rest]]));
          });
          Object.keys(bases).sort().forEach(function (name) {
            var of = FN_KERNELS[name].arg, one = of instanceof Poly ? fnTerm(of) : null, names = one ? Object.keys(one[1]) : [];
            var letter = !!one && names.length === 1 && one[1][names[0]] === 1 && !fnIs(names[0]) && one[0] instanceof F && one[0].eq(1);
            // The letter itself beside its power goes into the power: r^n over r is r^{n − 1}.
            if (letter) {
              [[term.up, lettersUp, 1], [term.down, lettersDown, -1]].forEach(function (side) {
                var times = side[0][names[0]] || 0, at = times ? side[1].indexOf(powerTex(names[0], times)) : -1;
                if (at >= 0) { side[1].splice(at, 1); bases[name] = bases[name].add(polyOf(side[2] * times)); }
              });
            }
            powers.push({ text: (letter ? powerTex(names[0], 1) : fnBracketed(fnTex(of))) + "^{" + fnTex(fnW(bases[name])) + "}", e: true });
          });
          power = fnW(kept);
          if (!termsOf(power).length) { return; }
        }
        powers.push({ text: power instanceof Poly && !power.letters().length && nothing(power.constant().sub(F(1))) ? "e" : "e^{" + fnTex(power) + "}", e: true });
        return;
      }
      var content = power instanceof Poly ? fnContent(power) : F(1), unit = power instanceof Poly ? scaledBy(power, F(1).div(content)) : power;
      if (fnBelowZero(unit)) { unit = unit.neg(); content = content.neg(); }
      var whole = content.d === 1n && absolute(content.n) <= 60n, key = whole ? fnKey(unit) : base + " alone";
      var group = powers.filter(function (one) { return one.key === key; })[0];
      if (!group) { group = { key: key, base: F(1), unit: whole ? unit : power }; powers.push(group); }
      group.base = group.base.mul(F(BigInt(base)).pow(whole ? content : F(1)));
    });
    powers.sort(function (a, b) { return (a.e ? 1 : 0) - (b.e ? 1 : 0); });
    // (−1)^n beside 2^n is (−2)^n.
    signs = signs.filter(function (sign) {
      var group = powers.filter(function (one) { return !one.e && one.key === sign.key; })[0];
      if (group) { group.base = group.base.neg(); }
      return !group;
    }).map(function (sign) { return sign.text; });
    // A fraction in front of the one power left is put into the power: (5/2) · 2^n is 5 · 2^{n − 1}.
    var numbered = powers.filter(function (one) { return !one.e; });
    // A whole number in front that is a power of the base goes into the power: 2 · 2^n is 2^{n + 1}.
    if (numbered.length === 1 && c instanceof F && c.d === 1n && c.n > 1n && numbered[0].base.d === 1n && numbered[0].base.n > 1n && numbered[0].unit instanceof Poly && !fnHas(numbered[0].unit)) {
      var left = c.n, times = 0;
      while (left % numbered[0].base.n === 0n) { left /= numbered[0].base.n; times += 1; }
      if (left === 1n) { c = F(1); numbered[0].unit = numbered[0].unit.add(polyOf(times)); }
    }
    if (numbered.length === 1 && c instanceof F && c.d !== 1n && numbered[0].unit instanceof Poly && !fnHas(numbered[0].unit)) {
      for (var back = 1; back <= 6; back++) {
        var moved = c.mul(numbered[0].base.pow(F(back)));
        if (moved.d === 1n) {
          c = moved;
          if (c.n < 0n) { c = c.neg(); minus = !minus; }
          numbered[0].unit = numbered[0].unit.sub(polyOf(back));
          break;
        }
      }
    }
    var powerTexts = powers.map(function (one) { return one.e ? one.text : fnBaseTex(one.base) + "^{" + fnTex(one.unit) + "}"; });
    // Under one root: what is one term each is multiplied out, x^2y, and a sum to a power keeps its brackets.
    function radicals(roots) {
      return Object.keys(roots).sort(function (a, b) { return a - b; }).map(function (n) {
        var plain = polyOf(1), raised = [];
        roots[n].forEach(function (pair) {
          if (pair[1] > 1 && !fnTerm(pair[0])) { raised.push("(" + fnTex(pair[0]) + ")^{" + pair[1] + "}"); } else { plain = fnMul(plain, fnInt(pair[0], pair[1])); }
        });
        var first = fnInsideTex(plain), lone = plain instanceof Poly && !plain.letters().length && nothing(plain.constant().sub(F(1)));
        if (raised.length && !lone && !fnTerm(plain)) { first = "(" + first + ")"; }
        return "\\sqrt" + (Number(n) === 2 ? "" : "[" + n + "]") + "{" + (raised.length && lone ? "" : first) + raised.sort().join("") + "}";
      });
    }
    var trig = [];
    Object.keys(angles).sort().forEach(function (key) {
      var a = angles[key].sin, b = angles[key].cos, tans = 0, cots = 0;
      if (a > 0 && b < 0) { tans = Math.min(a, -b); a -= tans; b += tans; }
      if (a < 0 && b > 0) { cots = Math.min(-a, b); a += cots; b -= cots; }
      [["\\sin", a], ["\\cos", b], ["\\sec", -b], ["\\csc", -a], ["\\tan", tans], ["\\cot", cots]].forEach(function (pair) {
        if (pair[1] > 0) { trig.push(fnOfTex(pair[0], angles[key].arg, pair[1])); }
      });
    });
    var below = lettersDown.concat(radicals(rootsDown), laterDown), front = "";
    var pieces = term.piece ? [term.piece] : lettersUp.concat(signs, powerTexts, radicals(rootsUp), laterUp, trig);
    if (c instanceof F) {
      if (below.length) {
        if (c.d !== 1n) { below.unshift(String(c.d)); }
        front = c.n === 1n && pieces.length ? "" : String(c.n);
      } else {
        front = c.eq(1) && pieces.length ? "" : sizeTex(c);
      }
    } else {
      // Over a bottom, what the number is divided by goes down with it: \sqrt{2} over 2\sqrt{x}.
      if (below.length) {
        var over = 1n;
        numberPieces(c).forEach(function (piece) { if (piece.size) { over = over * piece.size.d / gcd(over, piece.size.d); } });
        if (over > 1n) { c = c.mul(F(over)); below.unshift(String(over)); }
      }
      front = tex(c);
      // A number of several parts stands in brackets before what it multiplies: one fraction is its own bracket.
      var level = 0, apart = false;
      for (var at = 0; at < front.length; at++) {
        if (front[at] === "{" || front[at] === "(") { level += 1; } else if (front[at] === "}" || front[at] === ")") { level -= 1; }
        else if (!level && at && front[at] === " " && (front[at + 1] === "+" || front[at + 1] === "-")) { apart = true; }
      }
      if ((pieces.length || (minus && !below.length)) && apart) { front = "(" + front + ")"; }
    }
    function join(list) {
      return list.reduce(function (text, piece) {
        if (!text) { return piece; }
        // A whole number stands against a fraction in brackets: 27(2/3)^n.
        if (/^\d+$/.test(text) && /^\\left\(\\frac/.test(piece)) { return text + piece; }
        if (/^(?:\d|\(-1\)|\\left\(\\frac)/.test(piece)) { return text + " \\cdot " + piece; }
        // A function of a bare number is closed off before the next function: \ln(3)\sin x, which is not the
        // log of 3 sin x.
        var bare = /^([\s\S]*\\[A-Za-z]+(?:_\{[^{}]*\})?(?:\^\{[^{}]*\})?) ?([\d.]+)$/.exec(text) ||
          /^([\s\S]*\\(?:ln|log)(?:_\{[^{}]*\})?(?:\^\{[^{}]*\})?) ?((?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?)$/.exec(text);
        if (bare && /^\\(?!sqrt|left|frac)[A-Za-z]/.test(piece)) { return bare[1] + "(" + bare[2] + ")" + piece; }
        return text + (/\\[A-Za-z]+$/.test(text) && /^[A-Za-z]/.test(piece) ? " " : "") + piece;
      }, "");
    }
    var above = join((front ? [front] : []).concat(pieces));
    return { minus: minus, text: below.length ? "\\frac{" + (above || "1") + "}{" + join(below) + "}" : above, stacked: below.length > 0 };
  }
  function fnSumTex(terms) {
    if (!terms.length) { return "0"; }
    var made = fnLogsTogether(terms).map(function (term) {
      var one = fnTermTex(term), names = Object.keys(term.up).concat(Object.keys(term.down));
      one.constant = !names.length && !term.piece;
      one.degree = Object.keys(term.up).reduce(function (total, name) { return total + (fnIs(name) ? 0 : term.up[name]); }, 0);
      one.kernels = names.filter(fnIs).length + (term.piece ? 1 : 0);
      return one;
    });
    made.sort(function (a, b) {
      if (a.constant !== b.constant) { return a.constant ? 1 : -1; }
      if (a.degree !== b.degree) { return b.degree - a.degree; }
      if (a.kernels !== b.kernels) { return a.kernels - b.kernels; }
      return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
    });
    // What is taken away does not come first when something is added: 1 − ln x, and not −ln x + 1.
    if (made[0].minus) {
      var added = made.filter(function (one) { return !one.minus; })[0];
      if (added) { made.splice(made.indexOf(added), 1); made.unshift(added); }
    }
    return made.map(function (one, i) { return (i ? (one.minus ? " - " : " + ") : one.minus ? "-" : "") + one.text; }).join("");
  }
  function fnTermsOf(p, bottom) {
    var out = [];
    termsOf(p).forEach(function (term) {
      var c = bottom ? term[0].div(bottom[0]) : term[0], down = bottom ? bottom[1] : {};
      // A number of two parts standing alone is two terms: 8 − 16√2, and not one term to put a sign before.
      if (c instanceof Surd && !nothing(c.a) && !nothing(c.b) && !Object.keys(term[1]).length && !Object.keys(down).length) {
        out.push({ c: c.a, up: {}, down: {} }, { c: c.sub(c.a), up: {}, down: {} });
      } else {
        // What a term has above and below goes from both.
        var up = {}, under = {};
        Object.keys(term[1]).forEach(function (name) { var left = term[1][name] - (down[name] || 0); if (left > 0) { up[name] = left; } });
        Object.keys(down).forEach(function (name) { var left = down[name] - (term[1][name] || 0); if (left > 0) { under[name] = left; } });
        out.push({ c: c, up: up, down: under });
      }
    });
    return out;
  }
  // A log in another base: ln 5 over ln 3 is \log_{3} 5, and ln x over ln 10 is \log x. null where it is not one.
  function fnLogBase(w) {
    var under = [], numbers = [], others = [];
    function numberLog(term) {
      var names = Object.keys(term[1]), k = names.length === 1 && term[1][names[0]] === 1 ? FN_KERNELS[names[0]] : null;
      return !!k && k.kind === "ln" && !k.arg.letters().length && k.arg.constant() instanceof F && term[0] instanceof F ? k.arg.constant() : null;
    }
    if (!termsOf(w.below).every(function (term) { var of = numberLog(term); if (of) { under.push([term[0], of]); } return !!of; })) { return null; }
    var bottom = fnLogOne(under), base = bottom.of;
    if (base.d !== 1n || base.n < 2n) { return null; }
    var fits = termsOf(w.above).every(function (term) {
      var mine = Object.keys(term[1]).filter(function (name) { return fnIs(name) && FN_KERNELS[name].kind === "ln"; }), up = {}, of = numberLog(term);
      if (mine.length !== 1 || term[1][mine[0]] !== 1) { return false; }
      if (of) { numbers.push([term[0].div(bottom.share), of]); return true; }
      Object.keys(term[1]).forEach(function (name) { if (name !== mine[0]) { up[name] = term[1][name]; } });
      others.push({ c: term[0].div(bottom.share), up: up, down: {}, piece: null, of: FN_KERNELS[mine[0]].arg });
      return true;
    });
    if (!fits) { return null; }
    function word(b) { return b.n === 10n ? "\\log" : "\\log_{" + b.n + "}"; }
    var out = others.map(function (term) { return { c: term.c, up: term.up, down: {}, piece: fnOfTex(word(base), term.of, 1) }; });
    if (numbers.length) {
      var one = fnLogOne(numbers), share = one.share, times = null, power = F(1);
      // The log of a power of the base is a number: \log_{2} 8 is 3.
      for (var j = 0; j <= 40 && times === null; j++) {
        if (power.eq(one.of)) { times = j; } else if (F(1).div(power).eq(one.of)) { times = -j; }
        power = power.mul(base);
      }
      if (times !== null) {
        if (times) { out.push({ c: share.mul(F(times)), up: {}, down: {} }); }
      } else {
        // A share of a log is the log in a higher base: a third of \log_{2} 12 is \log_{8} 12.
        var raised = !others.length && share.n > 0n && share.d > 1n && share.d <= 12n ? base.pow(F(share.d)) : null;
        if (raised && raised.n <= 1000000n) { base = raised; share = F(share.n); }
        out.push({ c: share, up: {}, down: {}, piece: fnOfTex(word(base), polyOf(one.of), 1) });
      }
    }
    return fnSumTex(out);
  }
  function fnTex(w) {
    w = fnW(w);
    // With no function in it, it is written as any polynomial or fraction of them is.
    if (!fnHas(w)) { return w.tex(); }
    if (!(w instanceof Rational)) { return fnSumTex(fnTermsOf(w)); }
    var base = fnLogBase(w);
    if (base !== null) { return base; }
    // A bottom that is a number below zero turns its sign and the top's: ln 2 over ln 1.04, and not −ln 2 over ln(25/26).
    if (!Object.keys(fnLetters(w.below, {})).length) {
      var below = null;
      try { below = fnDec(w.below, {}); } catch (error) { below = null; }
      if (below !== null && below < 0n) { w = new Rational(fnW(w.above.neg()), fnW(w.below.neg())); }
    }
    var bottom = fnTerm(w.below);
    if (bottom) {
      // A bottom of one term goes into each term above where there is one term, or where fewer than half of them
      // are left as fractions: ln(x + 1) − ln x − 1/x, and (1 − ln x) over x^2 stays one fraction.
      var terms = fnTermsOf(w.above, bottom);
      if (terms.length === 1 || terms.filter(function (term) { return fnTermTex(term).stacked; }).length * 2 < terms.length) { return fnSumTex(terms); }
    }
    var top = fnTex(w.above);
    // Where every term above is taken away, the minus sign goes in front of the fraction.
    if (/^-/.test(top)) {
      var turned = fnTex(fnW(w.above.neg()));
      if (termsOf(w.above).length === 1) { return "-\\frac{" + top.slice(1) + "}{" + fnTex(w.below) + "}"; }
      if (!/^-/.test(turned) && fnInsideTex(w.above) === top) { return "-\\frac{" + turned + "}{" + fnTex(w.below) + "}"; }
    }
    return "\\frac{" + top + "}{" + fnTex(w.below) + "}";
  }

  // --- the same thing, told by value ---

  function fnLetters(w, found) {
    w.letters().forEach(function (name) { if (fnIs(name)) { fnLetters(FN_KERNELS[name].arg, found); } else { found[name] = true; } });
    return found;
  }
  function fnCounts(w) {
    return w.letters().some(function (name) { return fnIs(name) && (FN_KERNELS[name].kind === "alt" || fnCounts(FN_KERNELS[name].arg)); });
  }
  // Two of these are the same when nothing is left between them. Where the arithmetic does not show that, each is
  // worked out to 80 places with numbers put in for the letters, at eight places or more, and they have to agree
  // to 40 places at every one. A typed decimal for π or a root, or a different expression, does not.
  function fnSame(a, b) {
    var gap;
    a = fnW(a);
    b = fnW(b);
    try { gap = fnReduce(fnW(a.sub(b))); } catch (error) { return false; }
    if (gap instanceof Poly && !termsOf(gap).length) { return true; }
    if (!fnHas(a) && !fnHas(b)) { return false; }
    var letters = Object.keys(fnLetters(gap, {})).sort(), whole = fnCounts(a) || fnCounts(b), agreed = 0;
    for (var round = 0; round < 36 && agreed < 8; round++) {
      var values = {}, mine, theirs;
      letters.forEach(function (name, i) {
        var n = 3 + 7 * round + 5 * i * (round + 1), small = F(BigInt(1 + (n * 37) % 83), 100n);
        values[name] = whole ? BigInt(1 + round + 2 * i) * DEC : decOf(round % 3 === 0 ? F(BigInt(11 + (n * 37) % 83), BigInt(10 + (n % 7))) : round % 3 === 1 ? small : small.neg());
      });
      try {
        mine = fnDec(a, Object.assign({}, values));
        theirs = fnDec(b, Object.assign({}, values));
      } catch (error) {
        if (error.message === NO_DECIMAL || error.message === TOO_CLOSE) { continue; }
        throw error;
      }
      var size = absolute(mine) > absolute(theirs) ? absolute(mine) : absolute(theirs);
      if (absolute(mine - theirs) * 10n ** 40n > (size > DEC ? size : DEC)) { return false; }
      agreed += 1;
    }
    if (agreed < (letters.length ? 4 : 1)) { return false; }
    // Bars make a function of pieces, and two that agree on one piece may differ on the next: 4 − |x + 2| is
    // 2 − x only from −2 on. So the two are worked out on every piece as well, and have to agree on each.
    return whole || fnBarPlaces(a, b, letters).every(function (place) {
      var mine, theirs;
      try {
        mine = fnDec(a, Object.assign({}, place));
        theirs = fnDec(b, Object.assign({}, place));
      } catch (error) {
        if (error.message === NO_DECIMAL || error.message === TOO_CLOSE) { return true; }
        throw error;
      }
      var size = absolute(mine) > absolute(theirs) ? absolute(mine) : absolute(theirs);
      return absolute(mine - theirs) * 10n ** 40n <= (size > DEC ? size : DEC);
    });
  }
  // Places on every piece of a function with bars in it: for one letter, two on each side of every place where
  // what is in the bars comes to zero. That place is exact for a line, and found to an eighth between −40 and
  // 40 for anything else. For several letters, each letter above and below zero in every combination.
  function fnBarPlaces(a, b, letters) {
    var inside = [], seen = {}, places = [];
    function gather(w) {
      fnW(w).letters().forEach(function (name) {
        var k = FN_KERNELS[name];
        if (!k) { return; }
        if (k.kind === "abs" && !seen[name]) { seen[name] = true; inside.push(k.arg); }
        gather(k.arg);
      });
    }
    gather(a);
    gather(b);
    if (!inside.length || !letters.length) { return []; }
    if (letters.length > 1) {
      for (var pattern = 0; pattern < 16; pattern++) {
        var each = {};
        letters.forEach(function (name, i) {
          var size = decOf(F(BigInt(200 + 300 * ((pattern + i) % 4) + 37 * i), 100n));
          each[name] = (pattern >> (i % 4)) & 1 ? -size : size;
        });
        places.push(each);
      }
      return places;
    }
    var x = letters[0], cuts = [];
    inside.forEach(function (arg) {
      arg = fnW(arg);
      if (arg instanceof Poly && !fnHas(arg) && arg.letters().length === 1 && plainNumbers(arg) && arg.degree() === 1) { cuts.push(decOf(arg.coef(0).neg().div(arg.coef(1)))); return; }
      var before = 0;
      for (var i = -320; i <= 320; i++) {
        var values = {}, value;
        values[x] = BigInt(i) * DEC / 8n;
        try { value = fnDec(arg, values); } catch (error) { if (error.message === NO_DECIMAL || error.message === TOO_CLOSE) { before = 0; continue; } throw error; }
        var sign = value > 0n ? 1 : value < 0n ? -1 : 0;
        if (!sign) { cuts.push(values[x]); } else if (before && sign !== before) { cuts.push(BigInt(2 * i - 1) * DEC / 16n); }
        if (sign) { before = sign; }
      }
    });
    cuts.sort(function (p, q) { return p < q ? -1 : p > q ? 1 : 0; });
    cuts = cuts.filter(function (cut, i) { return !i || cut !== cuts[i - 1]; }).slice(0, 40);
    if (!cuts.length) { cuts = [0n]; }
    var step = DEC * 137n / 100n, list = [cuts[0] - step, cuts[0] - 6n * step, cuts[cuts.length - 1] + step, cuts[cuts.length - 1] + 6n * step];
    for (var at = 1; at < cuts.length; at++) { list.push(cuts[at - 1] + (cuts[at] - cuts[at - 1]) / 3n, cuts[at - 1] + 2n * (cuts[at] - cuts[at - 1]) / 3n); }
    return list.map(function (value) { var place = {}; place[x] = value; return place; });
  }

  // --- what a check does with one ---

  Fn.prototype.tex = function () { return fnTex(this.whole); };
  Fn.prototype.letters = function () { return Object.keys(fnLetters(this.whole, {})).sort(byLetter); };
  ["add", "sub", "mul", "div"].forEach(function (op) {
    Fn.prototype[op] = function (o) { return fnOut(fnW(this.whole)[op](fnWhole(o, op))); };
  });
  Fn.prototype.neg = function () { return fnOut(this.whole.neg()); };
  Fn.prototype.pow = function (power) { return fnOut(fnPower(this, power)); };
  Fn.prototype.eq = function (o) { try { return fnSame(this.whole, fnWhole(o)); } catch (error) { return false; } };
  Fn.prototype.top = function () { return fnOut(this.whole instanceof Rational ? this.whole.above : this.whole); };
  Fn.prototype.bottom = function () { return fnOut(this.whole instanceof Rational ? this.whole.below : polyOf(1)); };
  function fnValues(letters, values, doing) {
    var map = {};
    if (typeof values !== "object" || values === null || isNumber(values) || values instanceof Fn || values instanceof Poly || values instanceof Rational) {
      if (letters.length > 1) { throw new Error("This has the letters " + letters.join(" and ") + ": give each a value, as ." + doing + "({ " + letters[0] + ": 2, " + letters[1] + ": 5 })."); }
      if (letters.length) { map[letters[0]] = fnWhole(values, doing); }
      return map;
    }
    Object.keys(values).forEach(function (name) { backslashLost(name); map[letterName(name)] = fnWhole(values[name], doing); });
    return map;
  }
  // f.at(2), or f.at({ x: 2, y: 3 }): its value there, exact. A function of a number stays written where it has no
  // simpler exact value, so the area under cos x from 0 to 1 is sin 1.
  Fn.prototype.at = function (values) {
    try { return fnOut(fnPut(this.whole, fnValues(this.letters(), values, "at"))); } catch (error) { throw fnNoValue(error); }
  };
  function fnLetterFor(f, letter, doing) {
    var letters = f.letters();
    if (letter === undefined && letters.length > 1) { throw new Error("This has the letters " + letters.join(" and ") + ": say which one to " + doing + ' in, as "' + letters[0] + '".'); }
    return letter === undefined ? letters[0] || "x" : letterName(letter);
  }
  Fn.prototype.integral = function (low, high, letter) { return fnIntegral(this, low, high, letter); };
  Fn.prototype.derivative = function (letter) { return fnOut(fnSlope(this.whole, fnLetterFor(this, letter, "take the derivative"))); };
  // A number with a log, e or the sine of 1 in it, as a decimal.
  Fn.prototype.toNumber = function () {
    if (this.letters().length) { throw new Error("This has the letter " + this.letters()[0] + " in it, so it is not one number. Give the letter a value first, with .at()."); }
    return fnPlain(fnDec(this.whole, {}));
  };
  if (typeof Symbol !== "undefined" && Symbol.toPrimitive) { Fn.prototype[Symbol.toPrimitive] = lettersOnly; }

  // What a check calls. Each takes a number, as before, or an expression with a letter in it.
  function fnLettered(x) { return x instanceof Fn || x instanceof Rational || (x instanceof Poly && x.letters().length > 0); }
  function fnFacing(name, old) {
    var made = function (x) { return fnLettered(x) ? fnOut(fnTrigWhole(name, fnWhole(x, name))) : old(x); };
    Object.keys(old).forEach(function (key) { made[key] = old[key]; });
    return made;
  }
  function fnInverse(name, old) {
    var made = function (x) { return fnLettered(x) ? fnOut(fnAngle(name, fnWhole(x, name))) : old(x); };
    Object.keys(old).forEach(function (key) { made[key] = old[key]; });
    return made;
  }
  var fnSin = fnFacing("sin", sin), fnCos = fnFacing("cos", cos), fnTan = fnFacing("tan", tan), fnSec = fnFacing("sec", sec), fnCsc = fnFacing("csc", csc), fnCot = fnFacing("cot", cot);
  var fnAsin = fnInverse("asin", asin), fnAcos = fnInverse("acos", acos), fnAtan = fnInverse("atan", atan);
  // ln(3) is the number ln 3, kept exact, and ln(P("x")) is ln x. exp(x) is e^x, and E is the number e.
  function fnLn(x) { if (x === undefined) { throw new Error("ln takes a number above 0 or an expression: ln(3), ln(P(\"x\"))."); } return fnOut(fnLnWhole(fnWhole(x, "ln"))); }
  function fnExp(x) { if (x === undefined) { throw new Error("exp takes the power of e: exp(2) is e^2, and exp(P(\"x\")) is e^x."); } return fnOut(fnExpOf("e", fnWhole(x, "exp"))); }
  var E = new Fn(fnKernel("exp", polyOf(1), "e"));
  function fnAbs(x) { if (x === undefined) { throw new Error("abs takes a number or an expression: abs(-3) is 3, and abs(P(1, 2)) is |x + 2|."); } return fnOut(fnAbsWhole(fnWhole(x, "abs"))); }
  function fnRoot(x, index) {
    if (!fnLettered(x)) { return rootOf(x, index); }
    var n = index === undefined ? 2 : typeof index === "number" ? index : wholeOf(index, "root");
    if (!Number.isInteger(n) || n < 2 || n > 60) { throw new Error("root takes which root to take as a whole number from 2 to 60: root(P(\"x\"), 3) is the cube root of x."); }
    return fnOut(fnRootWhole(fnWhole(x, "root"), n));
  }
  // log(8, 2) is 3. A log that is no fraction is kept as it is: log(5, 3) is \log_{3} 5. log(P("x"), 2) is \log_{2} x.
  function fnLog(value, base) {
    // A decimal the computer worked out, such as Math.E or Math.exp(8), is refused here and at once: the search for a
    // fraction took seconds on one before it gave up. A decimal as it is typed, 0.125, is still read.
    function workedOut(x) { return typeof x === "number" && isFinite(x) && !Number.isInteger(x) && String(x).replace(/e.*$/, "").replace(/\D/g, "").replace(/^0+/, "").length > 12; }
    if (workedOut(value)) { fnWhole(value, "log"); }
    if (workedOut(base)) { fnWhole(base, "log"); }
    function typed(x) { return typeof x === "number" && isFinite(x) && !Number.isInteger(x) ? written(x) : x; }
    value = typed(value);
    base = typed(base);
    // Two fractions: the power itself where it is a fraction, as log(8, 2) is 3.
    function plain(x) { return x === undefined || typeof x === "number" || typeof x === "bigint" || typeof x === "string" || x instanceof F; }
    if (plain(value) && plain(base)) {
      try { return logOf(value, base); } catch (error) { if (!/is not a fraction/.test(error.message)) { throw error; } }
    }
    return fnOut(fnLnWhole(fnWhole(value, "log")).div(fnLnWhole(fnWhole(base, "log"))));
  }
  // pow(2, P("n")) is 2^n, pow(P("x"), F(1, 2)) is √x, and pow(E, x) is e^x.
  function fnPow(base, power) {
    if (base === undefined || power === undefined) { throw new Error("pow takes what is raised and then its power: pow(2, P(\"n\")) is 2^n."); }
    return fnOut(fnPower(base, power));
  }

  // --- a stated answer ---

  // What a tree read from text comes to, as a whole. e: the letter e is the number e.
  function fnOfNode(node, e) {
    function of(part) { return fnW(fnOfNode(part, e)); }
    switch (node.t) {
      case "num": return polyOf(node.v);
      case "sym": return node.v === "e" && e ? E.whole : lettered(node.v);
      case "pi": return polyOf(PI);
      case "sqrt": return fnRootWhole(of(node.a), node.n || 2);
      case "neg": return of(node.a).neg();
      case "+": return of(node.a).add(of(node.b));
      case "-": return of(node.a).sub(of(node.b));
      case "*": return of(node.a).mul(of(node.b));
      case "/": return of(node.a).div(of(node.b));
      case "^": return fnPower(of(node.a), of(node.b));
      case "abs": return fnAbsWhole(of(node.a));
      case "fn":
        if (node.f === "log") { return fnLnWhole(of(node.a)).div(fnLnWhole(node.base ? of(node.base) : polyOf(10))); }
        if (node.f === "ln") { return fnLnWhole(of(node.a)); }
        if (node.f === "exp") { return fnExpOf("e", of(node.a)); }
        return node.f.charAt(0) === "a" ? fnAngle(node.f, of(node.a)) : fnTrigWhole(node.f, of(node.a));
      default: throw new Error("cannot tell what this is");
    }
  }
  function fnTermCount(w) { w = fnW(w); return w instanceof Rational ? termsOf(w.above).length + termsOf(w.below).length : termsOf(w).length; }
  // Whether a fraction is not in lowest terms: something with a letter or a function in it goes out of both.
  function fnCancels(top, bottom) {
    if (!bottom.letters().length) { return false; }
    var value = fnW(top.div(bottom)), left = value instanceof Rational ? value.below : polyOf(1);
    return fnW(bottom.div(left)).letters().length > 0;
  }
  // A number that is one root with nothing brought out from under it: √3, and not 2√3.
  function fnBareRoot(c, n) {
    if (c instanceof F) { return c.eq(1); }
    var parts = fnRootParts(c, n);
    // A fraction stays under a root only with π in it, as in √(A/π).
    if (!parts || (!parts.k && parts.f.d !== 1n)) { return false; }
    try {
      return primesOf(parts.f.n).concat(primesOf(parts.f.d)).every(function (pair) { return Number(pair[1]) < n; });
    } catch (error) {
      return false;
    }
  }
  // Whether something is left to do in a stated answer: a number not worked out, like terms not combined, a
  // factor left under a root, a fraction not in lowest terms, a function of a number that has a plain value, or
  // two factors that cancel, as in sin x cot x.
  function fnLeftToDo(node, e) {
    function whole(part) { return fnReduce(fnW(fnOfNode(part, e))); }
    function number(part) {
      return part.t === "num" || part.t === "pi" || ((part.t === "sqrt" || part.t === "neg") && number(part.a)) ||
        (["+", "-", "*", "/", "^"].indexOf(part.t) >= 0 && number(part.a) && number(part.b));
    }
    function plain(w) { return w instanceof Poly && !w.letters().length && w.constant() instanceof F; }
    function listed(part, marks, out) {
      if (marks.indexOf(part.t) >= 0 && part.b) { listed(part.a, marks, out); listed(part.b, marks, out); } else if (part.t === "neg" && marks === "+-") { listed(part.a, marks, out); } else { out.push(part); }
      return out;
    }
    function sides(w) { return w instanceof Rational ? [w.above, w.below] : [w, polyOf(1)]; }
    // The log of a plain number, times a fraction, over what it is divided by: "" where it is not that.
    function numberLog(w) {
      var pair = sides(w);
      var fits = termsOf(pair[0]).length > 0 && termsOf(pair[0]).every(function (term) {
        var names = Object.keys(term[1]);
        return term[0] instanceof F && names.length === 1 && term[1][names[0]] === 1 && fnIs(names[0]) && FN_KERNELS[names[0]].kind === "ln" && !FN_KERNELS[names[0]].arg.letters().length;
      });
      return fits ? "over " + fnKey(pair[1]) : "";
    }
    // A product or a quotient that is one term, written with more sines, cosines and their kin than it needs:
    // csc x cos x is cot x, and sin x over cos x is tan x. The question restated is not its answer.
    function words(part) {
      if (!part || typeof part !== "object") { return 0; }
      var here = part.t === "fn" && ["sin", "cos", "tan", "sec", "csc", "cot"].indexOf(part.f) >= 0 ? 1 : 0;
      return here + words(part.a) + words(part.b) + words(part.base);
    }
    function wordy(part) {
      var stated = words(part);
      if (stated < 2) { return false; }
      var w = whole(part);
      if (!fnTerm(w instanceof Rational ? w.above : w) || (w instanceof Rational && !fnTerm(w.below))) { return false; }
      return stated > (fnTex(w).match(/\\(?:sin|cos|tan|sec|csc|cot)(?![A-Za-z])/g) || []).length;
    }
    function left(part) {
      var i, j;
      if (number(part)) { try { return !sumWrittenOut(part); } catch (error) { return true; } }
      switch (part.t) {
        case "sym": return false;
        case "neg": return left(part.a);
        case "sqrt":
          if (left(part.a)) { return true; }
          // Nothing comes out from under it: its root is one term with no number and no letter in front.
          // A fraction of letters may stand under one root, √(2E/m): one such term over another.
          var index = part.n || 2, rooted = fnW(fnRootWhole(whole(part.a), index));
          var made = fnTerm(rooted instanceof Rational ? rooted.above : rooted), under = rooted instanceof Rational ? fnTerm(rooted.below) : [F(1), {}];
          var bare = function (powers) {
            return Object.keys(powers).every(function (name) {
              var k = FN_KERNELS[name];
              return !!k && (k.kind === "exp" || (k.kind === "root" && k.n === index && powers[name] < index));
            });
          };
          var front = null;
          try { front = made && under ? made[0].div(under[0]) : null; } catch (error) { front = null; }
          return !(front && fnBareRoot(front, index) && bare(made[1]) && bare(under[1]));
        case "fn": case "abs":
          if (left(part.a) || (part.base && left(part.base))) { return true; }
          return !fnHas(whole(part));
        case "^":
          if (left(part.a) || left(part.b)) { return true; }
          if (part.b.t === "num" && part.b.v.eq(1)) { return true; }
          if (part.a.t === "sqrt" && part.b.t === "num" && part.b.v.d === 1n && part.b.v.n >= BigInt(part.a.n || 2)) { return true; }
          return part.a.t === "sym" && part.a.v === "e" && e && !fnHas(whole(part));
        case "+": case "-":
          var terms = listed(part, "+-", []);
          if (terms.some(left)) { return true; }
          var values = terms.map(whole), logs = {};
          for (i = 0; i < values.length; i++) {
            if (values[i] instanceof Poly && !termsOf(values[i]).length) { return true; }
            for (j = i + 1; j < values.length; j++) { if (plain(fnReduce(fnW(values[i].div(values[j]))))) { return true; } }
            var log = numberLog(values[i]);
            if (log) { (logs[log] = logs[log] || []).push(values[i]); }
          }
          // The logs of plain numbers go together, ln 2 + ln 3 is ln 6, unless the one log would be of a number too
          // long to read: the key keeps those apart as well.
          return Object.keys(logs).some(function (key) {
            if (logs[key].length < 2) { return false; }
            var pairs = [];
            logs[key].forEach(function (value) {
              termsOf(sides(value)[0]).forEach(function (term) { pairs.push([term[0], FN_KERNELS[Object.keys(term[1])[0]].arg.constant()]); });
            });
            return fnLogShort(fnLogOne(pairs).of);
          });
        case "*":
          var factors = listed(part, "*", []);
          if (factors.some(left)) { return true; }
          if (wordy(part)) { return true; }
          // A 1 that multiplies is left to drop: 1 · cos x.
          if (factors.some(function (factor) { return factor.t === "num" && factor.v.eq(1); })) { return true; }
          var made_ = factors.map(whole), keys = made_.map(fnKey), above = polyOf(1), below = polyOf(1);
          if (keys.some(function (key, at) { return keys.indexOf(key) !== at; })) { return true; }
          if (factors.filter(function (factor, at) { return number(factor) && plain(made_[at]); }).length > 1) { return true; }
          made_.forEach(function (one) { above = above.mul(sides(one)[0]); below = below.mul(sides(one)[1]); });
          return fnCancels(fnW(above), fnW(below));
        case "/":
          if (left(part.a) || left(part.b)) { return true; }
          if (wordy(part)) { return true; }
          var top = sides(whole(part.a)), bottom = sides(whole(part.b));
          // Lowest terms: the two share no number, and nothing with a letter or a function in it.
          // A π beside a number does not hide the number: 2V over 2πh shares the 2. And a π that every term above
          // and below has is shared too. What comes back: the number every term shares, and the fewest π's a term has.
          var shared = function (p) {
            var terms = termsOf(p), out = [], fewest = 9, times = [0, -1, 1, -2, 2];
            var tries = [F(1), PI, F(1).div(PI), PI.mul(PI), F(1).div(PI.mul(PI))];
            for (var at = 0; at < terms.length; at++) {
              var c = terms[at][0], found = null;
              for (var k = 0; k < tries.length && !found; k++) {
                try { var part = c.mul(tries[k]); if (part instanceof F) { found = part; fewest = Math.min(fewest, times[k]); } } catch (error) { found = null; }
              }
              if (!found) {
                // A root beside a number does not hide the number either: 2 over 2√(2x) shares the 2. Each part of
                // such a number counts by the fraction in front of it.
                var pieces = c instanceof F ? [] : numberPieces(c);
                if (!pieces.length || pieces.some(function (piece) { return !piece.size; })) { return null; }
                pieces.forEach(function (piece, nth) { var marked = { }; marked["⟦part " + at + " " + nth + "⟧"] = 1; out.push([piece.size, marked]); });
                fewest = Math.min(fewest, 0);
                continue;
              }
              out.push([found, terms[at][1]]);
            }
            return out.length ? { number: fnContent(polyFrom(out)), pi: fewest } : null;
          };
          if (fnKey(top[1]) === fnKey(bottom[1])) {
            var mine = shared(top[0]), theirs = shared(bottom[0]);
            if (mine && theirs && mine.number.d === 1n && theirs.number.d === 1n && gcd(mine.number.n, theirs.number.n) > 1n) { return true; }
            if (mine && theirs && mine.pi > 0 && theirs.pi > 0) { return true; }
          }
          // One log over another in base 10 is over the same thing above and below, which is no fault.
          if (fnKey(top[1]) === fnKey(bottom[1])) { return fnCancels(top[0], bottom[0]); }
          return fnCancels(fnW(top[0].mul(bottom[1])), fnW(top[1].mul(bottom[0])));
        default: return false;
      }
    }
    return left(node);
  }
  // A stated answer is the one a check worked out when the two have the same value, nothing is left to do in it,
  // and it has no more terms than the worked one: sin²x and not 1 − cos²x. names: letters with marks, as f(x).
  function fnStated(text, mine, names) {
    var tree = readMath(text, names), e = Object.keys(fnLetters(mine, {})).indexOf("e") < 0, raw = fnW(fnOfNode(tree, e));
    return { tree: tree, e: e, raw: raw, whole: fnReduce(raw) };
  }
  function fnMatches(text, mine) {
    try {
      var stated = fnStated(text, mine);
      return fnSame(stated.whole, mine) && !fnLeftToDo(stated.tree, stated.e) && fnTermCount(stated.raw) <= fnTermCount(mine);
    } catch (error) {
      return false;
    }
  }
  Fn.prototype.matches = function (text) { return fnMatches(text, this.whole); };

  // --- calculus: antiderivatives, areas and limits ---

  // Thrown inside when a way of working does not fit, so that the next way is tried.
  var FN_PAST = "past what is worked out here";
  function fnPast() { return new Error(FN_PAST); }
  function fnDepends(w, letter) {
    return fnW(w).letters().some(function (name) { return name === letter || (fnIs(name) && fnDepends(FN_KERNELS[name].arg, letter)); });
  }
  function fnAdd(a, b) { return fnW(fnW(a).add(fnW(b))); }
  function fnSub(a, b) { return fnW(fnW(a).sub(fnW(b))); }
  function fnMul(a, b) { return fnW(fnW(a).mul(fnW(b))); }
  function fnDiv(a, b) { return fnW(fnW(a).div(fnW(b))); }
  function fnInt(w, power) { return power === 0 ? polyOf(1) : power === 1 ? fnW(w) : fnW(fnW(w).pow(power)); }
  function fnIsZero(w) {
    w = fnReduce(fnW(w));
    if (w instanceof Poly && !termsOf(w).length) { return true; }
    if (!fnHas(w) || Object.keys(fnLetters(w, {})).length) { return false; }
    try { return absolute(fnDec(w, {})) < 10n ** 20n; } catch (error) { return false; }
  }
  // Whether a number written with logs, e or a sine is above or below zero.
  function fnSign(w) {
    w = fnW(w);
    if (Object.keys(fnLetters(w, {})).length) { throw fnPast(); }
    var value = fnDec(w, {});
    return value > 0n ? 1 : value < 0n ? -1 : 0;
  }

  // A product of powers over a product of powers, split into what has the letter in it and what does not.
  function fnShape(w, x) {
    w = fnW(w);
    var top = fnTerm(w instanceof Rational ? w.above : w), bottom = w instanceof Rational ? fnTerm(w.below) : [F(1), {}];
    if (!top || !bottom) { return null; }
    var shape = { front: polyOf(top[0].div(bottom[0])), power: 0, kernels: [] };
    [[top[1], 1], [bottom[1], -1]].forEach(function (side) {
      Object.keys(side[0]).forEach(function (name) {
        var power = side[1] * side[0][name], k = FN_KERNELS[name];
        if (name === x) { shape.power += power; return; }
        if (!k || !fnDepends(k.arg, x)) { shape.front = fnMul(shape.front, fnInt(lettered(name), power)); return; }
        shape.kernels.push({ name: name, kind: k.kind, arg: k.arg, n: k.n, power: power });
      });
    });
    return shape;
  }
  // The antiderivatives that are known by their shape: a power of x, with one function of ax + b, or two.
  function fnTable(shape, x, depth) {
    var X = lettered(x), m = shape.power, ks = shape.kernels, one = polyOf(1), a, v;
    // How fast what is inside grows, which has to be a number: the a of ax + b.
    function steady(w) {
      var slope = fnReduce(fnSlope(w, x));
      if (fnDepends(slope, x) || fnIsZero(slope)) { throw fnPast(); }
      return slope;
    }
    // By parts, with x^m the part that is differentiated: x^m v less the integral of m x^{m − 1} v.
    function parts(v) {
      if (m < 1) { throw fnPast(); }
      return fnSub(fnMul(fnInt(X, m), v), fnAnti(fnMul(fnMul(polyOf(m), fnInt(X, m - 1)), v), x, depth + 1));
    }
    function rateOf(list) {
      var rate = polyOf(0);
      list.forEach(function (k) { rate = fnAdd(rate, fnMul(fnMul(polyOf(k.power), steady(k.arg)), k.n === "e" ? one : fnLnNumber(F(BigInt(k.n))))); });
      if (fnIsZero(rate)) { throw fnPast(); }
      return rate;
    }
    function productOf(list) { return list.reduce(function (all, k) { return fnMul(all, fnInt(lettered(k.name), k.power)); }, one); }
    if (!ks.length) { return m === -1 ? fnLnWhole(X) : fnDiv(fnInt(X, m + 1), polyOf(m + 1)); }
    // Powers of e and of numbers: e^{2x}, 2^x, 1.04^t. Each is itself over its rate of growth.
    if (ks.every(function (k) { return k.kind === "exp"; })) {
      v = fnDiv(productOf(ks), rateOf(ks));
      return m === 0 ? v : parts(v);
    }
    if (ks.length === 1) {
      var k = ks[0], p = k.power, u = k.arg, K = lettered(k.name);
      switch (k.kind) {
        case "sin": case "cos":
          a = steady(u);
          var S = fnAngle("sin", u), C = fnAngle("cos", u);
          if (p === 1) { v = k.kind === "sin" ? fnDiv(C.neg(), a) : fnDiv(S, a); return m === 0 ? v : parts(v); }
          if (m !== 0) { throw fnPast(); }
          if (p === 2) { return fnDiv(k.kind === "sin" ? fnSub(u, fnMul(S, C)) : fnAdd(u, fnMul(S, C)), fnMul(polyOf(2), a)); }
          if (p === -2) { return k.kind === "cos" ? fnDiv(S, fnMul(C, a)) : fnDiv(C.neg(), fnMul(S, a)); }
          if (p === -1) { return fnDiv(fnLnWhole(k.kind === "cos" ? fnDiv(fnAdd(one, S), C) : fnDiv(S, fnAdd(one, C))), a); }
          throw fnPast();
        case "ln":
          if (p < 1) { throw fnPast(); }
          if (m === 0) {
            a = steady(u);
            return fnSub(fnMul(fnDiv(u, a), fnInt(K, p)), fnMul(polyOf(p), fnAnti(fnInt(K, p - 1), x, depth + 1)));
          }
          if (m === -1 || fnKey(u) !== fnKey(X)) { throw fnPast(); }
          v = fnDiv(fnInt(X, m + 1), polyOf(m + 1));
          return fnSub(fnMul(v, fnInt(K, p)), fnAnti(fnMul(fnMul(polyOf(p), fnInt(K, p - 1)), fnDiv(v, X)), x, depth + 1));
        case "root":
          var q = F(p, k.n);
          if (m === 0) {
            // One over the root of a² − b²x² is the angle whose sine is bx/a.
            if (k.n === 2 && p === -1 && u instanceof Poly && u.letters().length === 1 && u.degree() === 2 && plainNumbers(u) && u.coef(1).n === 0n && u.coef(0).n > 0n && u.coef(2).n < 0n) {
              var b = fnRootWhole(polyOf(u.coef(2).neg()), 2), over = fnRootWhole(polyOf(u.coef(0)), 2);
              return fnDiv(fnAngle("asin", fnDiv(fnMul(b, X), over)), b);
            }
            a = steady(u);
            return fnDiv(fnMul(u, fnInt(K, p)), fnMul(polyOf(q.add(F(1))), a));
          }
          if (fnKey(u) !== fnKey(X)) { throw fnPast(); }
          return fnDiv(fnMul(fnInt(X, m + 1), fnInt(K, p)), polyOf(q.add(F(m + 1))));
        case "abs":
          if (p !== 1 || m !== 0) { throw fnPast(); }
          a = steady(u);
          return fnDiv(fnMul(u, K), fnMul(polyOf(2), a));
        case "atan": case "asin": case "acos":
          if (p !== 1 || m !== 0) { throw fnPast(); }
          a = steady(u);
          var extra = k.kind === "atan" ? fnDiv(fnLnWhole(fnAdd(one, fnMul(u, u))), polyOf(2)).neg() : fnRootWhole(fnSub(one, fnMul(u, u)), 2);
          if (k.kind === "acos") { extra = extra.neg(); }
          return fnDiv(fnAdd(fnMul(u, K), extra), a);
        default: throw fnPast();
      }
    }
    var sine = ks.filter(function (k) { return k.kind === "sin"; })[0], cosine = ks.filter(function (k) { return k.kind === "cos"; })[0];
    if (ks.length === 2 && m === 0 && sine && cosine && fnKey(sine.arg) === fnKey(cosine.arg)) {
      a = steady(sine.arg);
      var s = lettered(sine.name), c = lettered(cosine.name);
      switch (sine.power + "," + cosine.power) {
        case "1,-2": return fnDiv(one, fnMul(c, a));                  // sec tan
        case "-2,1": return fnDiv(one, fnMul(s, a)).neg();            // csc cot
        case "1,-1": return fnDiv(fnLnWhole(c), a).neg();             // tan
        case "-1,1": return fnDiv(fnLnWhole(s), a);                   // cot
        case "2,-2": return fnSub(fnDiv(s, fnMul(c, a)), X);          // tan², which is sec² − 1
        case "-2,2": return fnSub(fnDiv(c, fnMul(s, a)).neg(), X);    // cot²
        default: throw fnPast();
      }
    }
    // A power of e times a sine or a cosine comes back to itself after two turns by parts.
    var turning = ks.filter(function (k) { return (k.kind === "sin" || k.kind === "cos") && k.power === 1; }), growing = ks.filter(function (k) { return k.kind === "exp"; });
    if (m === 0 && turning.length === 1 && growing.length === ks.length - 1) {
      var rate = rateOf(growing), turn = steady(turning[0].arg), all = productOf(growing), sinOf = fnAngle("sin", turning[0].arg), cosOf = fnAngle("cos", turning[0].arg);
      var inside = turning[0].kind === "sin" ? fnSub(fnMul(rate, sinOf), fnMul(turn, cosOf)) : fnAdd(fnMul(rate, cosOf), fnMul(turn, sinOf));
      return fnDiv(fnMul(all, inside), fnAdd(fnMul(rate, rate), fnMul(turn, turn)));
    }
    throw fnPast();
  }
  // One polynomial in x over another, with plain numbers below.
  function fnAntiRational(w, x, depth) {
    var X = lettered(x), top = w.above, bottom = w.below;
    if (fnHas(bottom) || bottom.letters().length !== 1 || !plainNumbers(bottom)) { throw fnPast(); }
    var degree = bottom.degree(), out = polyOf(0), byPower = {};
    // What multiplies each power of x above, which may have other letters in it.
    termsOf(top).forEach(function (term) {
      var power = term[1][x] || 0, rest = {};
      Object.keys(term[1]).forEach(function (name) { if (name !== x) { rest[name] = term[1][name]; } });
      byPower[power] = fnAdd(byPower[power] || polyOf(0), polyFrom([[term[0], rest]]));
    });
    var roots = null;
    try { roots = bottom.roots(); } catch (error) { roots = null; }
    var plain = !!roots && roots.length === degree && roots.every(function (root) { return root instanceof F || root instanceof Surd; }), distinct = plain ? roots.filter(function (root, i) { return !roots.some(function (other, j) { return j < i && other.eq(root); }); }) : [];
    function over(power) {
      var j = Number(power), upper = X.pow(j);
      if (j >= degree) {
        var division = divisionOf(upper, bottom, "divide");
        return fnAdd(fnAnti(polyOf(division.quotient), x, depth + 1), fnAnti(fnDiv(polyOf(division.remainder), bottom), x, depth + 1));
      }
      if (degree === 1) { return fnDiv(fnLnWhole(bottom), polyOf(bottom.coef(1))); }
      if (plain && distinct.length === degree) {
        // Partial fractions: over each x − r stands the top at r over the slope of the bottom at r.
        var slope = bottom.derivative();
        return distinct.reduce(function (sum, root) {
          return fnAdd(sum, fnMul(polyOf((j ? root.pow(j) : F(1)).div(slope.at(root))), fnLnWhole(X.sub(polyOf(root)))));
        }, polyOf(0));
      }
      if (plain && distinct.length === 1) {
        // One root, repeated: with t for x − r it is powers of t.
        var t = "⟦s" + depth + "⟧", shifted = {}, back = {};
        shifted[x] = lettered(t).add(polyOf(distinct[0]));
        back[t] = X.sub(polyOf(distinct[0]));
        return fnPut(fnAnti(fnPut(fnDiv(upper, bottom), shifted), t, depth + 1), back);
      }
      // Factors that do not repeat, each a line or a quadratic: partial fractions. What stands over each factor
      // is found from the equations its coefficients give.
      var parts = null;
      try { parts = bottom.factored(); } catch (error) { parts = null; }
      if (parts instanceof Factored && parts.factors.length > 1 && isNumber(parts.front) && parts.front instanceof F &&
          parts.factors.every(function (pair) { return pair[0] instanceof Poly && pair[0].degree() <= 2 && pair[0].letters().length === 1 && (pair[1] === 1 || pair[0].degree() === 1); })) {
        // Over each factor, and over each of its powers where it repeats, stands a number, or a line over a
        // quadratic: an unknown is [which factor, which of its powers, which power of x above].
        var unknowns = [], rows = [], total = polyOf(0);
        parts.factors.forEach(function (pair, i) {
          for (var times = 1; times <= pair[1]; times++) { for (var k = 0; k < pair[0].degree(); k++) { unknowns.push([i, times, k]); } }
        });
        var beside = unknowns.map(function (unknown) {
          return parts.factors.reduce(function (product, pair, i) { return polyOf(product.mul(fnInt(pair[0], i === unknown[0] ? pair[1] - unknown[1] : pair[1]))); }, fnInt(X, unknown[2]));
        });
        for (var p = 0; p < degree; p++) { rows.push(beside.map(function (one) { return one.coef(p); }).concat([p === j ? F(1) : F(0)])); }
        var found = solve(rows);
        parts.factors.forEach(function (pair, i) {
          for (var times = 1; times <= pair[1]; times++) {
            var top = polyOf(0);
            unknowns.forEach(function (unknown, at) { if (unknown[0] === i && unknown[1] === times) { top = fnAdd(top, fnMul(polyOf(found[at]), fnInt(X, unknown[2]))); } });
            if (!fnIsZero(top)) { total = fnAdd(total, fnAnti(fnDiv(top, fnMul(polyOf(parts.front), fnInt(pair[0], times))), x, depth + 1)); }
          }
        });
        return total;
      }
      if (degree === 2) {
        var a = bottom.coef(2), b = bottom.coef(1), c = bottom.coef(0), under = a.mul(c).mul(F(4)).sub(b.mul(b));
        if (under.n <= 0n) { throw fnPast(); }
        // No real root: the angle whose tangent is (2ax + b) over the root of 4ac − b².
        var size = fnRootWhole(polyOf(under), 2);
        var angle = fnDiv(fnMul(polyOf(2), fnAngle("atan", fnDiv(X.mul(a.mul(F(2))).add(polyOf(b)), size))), size);
        if (j === 0) { return angle; }
        return fnSub(fnDiv(fnLnWhole(bottom), polyOf(a.mul(F(2)))), fnMul(polyOf(b.div(a.mul(F(2)))), angle));
      }
      throw fnPast();
    }
    Object.keys(byPower).forEach(function (power) { out = fnAdd(out, fnMul(byPower[power], over(power))); });
    return out;
  }
  // Another letter put in for part of it: u for a function in it, or for what a function is of.
  function fnSubstituted(g, x, depth) {
    var t = "⟦t" + depth + "⟧", T = lettered(t), names = [], tried = {}, found = null;
    (function gather(w) {
      fnW(w).letters().forEach(function (name) {
        if (fnIs(name) && names.indexOf(name) < 0 && fnDepends(FN_KERNELS[name].arg, x)) { names.push(name); gather(FN_KERNELS[name].arg); }
      });
    })(g);
    function finish(inT, u) {
      if (fnDepends(inT, x)) { return false; }
      var back = {};
      back[t] = u;
      try { found = fnPut(fnAnti(inT, t, depth + 1), back); return true; } catch (error) { if (error.message !== FN_PAST) { throw error; } return false; }
    }
    function withKernel(name) {
      var k = FN_KERNELS[name], u = lettered(name), du = fnReduce(fnSlope(u, x)), map = {};
      if (fnIsZero(du)) { return false; }
      var h = fnReduce(fnDiv(g, du));
      if (k.kind === "sin" || k.kind === "cos") {
        // The other of the two, squared, is written in this one.
        var other = fnAngle(k.kind === "sin" ? "cos" : "sin", k.arg).letters()[0];
        h = h instanceof Rational ? fnDiv(fnSwap(h.above, other, name), fnSwap(h.below, other, name)) : fnSwap(h, other, name);
      }
      map[name] = T;
      return finish(fnReduce(fnPut(h, map)), u);
    }
    function withInside(u) {
      var du = fnReduce(fnSlope(u, x)), map = {};
      if (fnIsZero(du)) { return false; }
      var h = fnReduce(fnDiv(g, du));
      if (!fnDepends(du, x)) {
        // u = ax + b, so x is (u − b)/a everywhere.
        var none = {};
        none[x] = polyOf(0);
        map[x] = fnDiv(fnSub(T, fnPut(u, none)), du);
        return finish(fnReduce(fnPut(h, map)), u);
      }
      names.forEach(function (name) { if (fnKey(FN_KERNELS[name].arg) === fnKey(u)) { map[name] = fnW(fnBuild(FN_KERNELS[name].kind, T, FN_KERNELS[name].n)); } });
      var inT = fnReduce(fnPut(h, map)), power = null, added = polyOf(0);
      // What is left of x goes too where u is a power of x and a number: x^3 √(x^2 + 1) is x^2 √(x^2 + 1) times
      // x, and x^2 is u − 1.
      if (u instanceof Poly && termsOf(u).length <= 2) {
        termsOf(u).forEach(function (term) {
          var names = Object.keys(term[1]);
          if (names.length === 1 && names[0] === x && !power) { power = term; } else if (!fnDepends(polyFrom([term]), x)) { added = fnAdd(added, polyFrom([term])); } else { power = false; }
        });
      }
      var above = inT instanceof Rational ? inT.above : inT, under = inT instanceof Rational ? inT.below : null;
      if (fnDepends(inT, x) && power && (!under || !fnDepends(under, x)) && !termsOf(above).some(function (term) { return (term[1][x] || 0) % power[1][x]; }) &&
          !inT.letters().some(function (name) { return fnIs(name) && fnDepends(FN_KERNELS[name].arg, x); })) {
        var swapped = polyOf(0), stands = fnDiv(fnSub(T, added), polyOf(power[0]));
        termsOf(above).forEach(function (term) {
          var rest = {}, times = (term[1][x] || 0) / power[1][x];
          Object.keys(term[1]).forEach(function (name) { if (name !== x) { rest[name] = term[1][name]; } });
          swapped = fnAdd(swapped, fnMul(polyFrom([[term[0], rest]]), fnInt(stands, times)));
        });
        inT = under ? fnDiv(swapped, under) : swapped;
      }
      return finish(inT, u);
    }
    function once(key, run) { if (tried[key]) { return false; } tried[key] = true; return run(); }
    for (var i = 0; i < names.length && !found; i++) {
      var k = FN_KERNELS[names[i]];
      if (once("k " + names[i], function () { return withKernel(names[i]); })) { break; }
      if (k.kind === "sin" || k.kind === "cos") {
        var other = fnAngle(k.kind === "sin" ? "cos" : "sin", k.arg).letters()[0];
        if (once("k " + other, function () { return withKernel(other); })) { break; }
      }
      if (fnKey(k.arg) !== fnKey(lettered(x))) { once("u " + fnKey(k.arg), function () { return withInside(k.arg); }); }
    }
    if (!found && g instanceof Rational && !fnTerm(g.below)) {
      // The top is a number of times the slope of the bottom: that many logs of the bottom.
      var times = fnReduce(fnDiv(g.above, fnSlope(g.below, x)));
      if (!fnDepends(times, x)) { return fnMul(times, fnLnWhole(g.below)); }
      // Or the bottom is a power of something whose slope the top is.
      var parts = null;
      if (!fnHas(g.below) && plainNumbers(g.below)) { try { parts = g.below.factored(); } catch (error) { parts = null; } }
      if (parts instanceof Factored && parts.factors.length === 1 && parts.factors[0][1] > 1) {
        var base = parts.factors[0][0], power = parts.factors[0][1], front = fnDiv(g.below, base.pow(power));
        times = fnReduce(fnDiv(g.above, fnMul(front, fnSlope(base, x))));
        if (!fnDepends(times, x)) { return fnDiv(fnMul(times, fnInt(base, 1 - power)), polyOf(1 - power)); }
      }
    }
    if (!found) { throw fnPast(); }
    return found;
  }
  function fnAntiTerm(g, x, depth) {
    var shape = fnShape(g, x), ways = [];
    if (shape) { ways.push(function () { return fnMul(shape.front, fnTable(shape, x, depth)); }); }
    if (g instanceof Rational && !fnTerm(g.below) && !g.letters().some(function (name) { return fnIs(name) && fnDepends(FN_KERNELS[name].arg, x); })) {
      ways.push(function () { return fnAntiRational(g, x, depth); });
    }
    ways.push(function () { return fnSubstituted(g, x, depth); });
    for (var i = 0; i < ways.length; i++) {
      try { return ways[i](); } catch (error) { if (error.message !== FN_PAST) { throw error; } }
    }
    throw fnPast();
  }
  // One whole divided by another in one letter, with the other letters as numbers: the quotient, and what is left.
  function fnDividedIn(top, bottom, name) {
    function degree(p) { return termsOf(p).reduce(function (most, term) { return Math.max(most, term[1][name] || 0); }, 0); }
    function leading(p, d) {
      return polyFrom(termsOf(p).filter(function (term) { return (term[1][name] || 0) === d; }).map(function (term) {
        var rest = {};
        Object.keys(term[1]).forEach(function (other) { if (other !== name) { rest[other] = term[1][other]; } });
        return [term[0], rest];
      }));
    }
    var under = degree(bottom), front = leading(bottom, under), quotient = polyOf(0), rest = top;
    if (!under || degree(top) < under) { return null; }
    for (var turn = 0; turn < 12; turn++) {
      var above = rest instanceof Rational ? rest.above : rest, d = degree(above);
      if (d < under || !termsOf(above).length) { break; }
      var step = fnMul(fnDiv(leading(above, d), fnMul(front, rest instanceof Rational ? rest.below : polyOf(1))), fnInt(lettered(name), d - under));
      quotient = fnAdd(quotient, step);
      rest = fnW(fnSub(rest, fnMul(step, bottom)));
    }
    var left = rest instanceof Rational ? rest.above : rest;
    return degree(left) < under || !termsOf(left).length ? { quotient: quotient, rest: rest } : null;
  }
  function fnAnti(w, x, depth) {
    w = fnReduce(fnW(w));
    if (depth > 10) { throw fnPast(); }
    if (!fnDepends(w, x)) { return fnMul(w, lettered(x)); }
    var top = w instanceof Rational ? w.above : w, bottom = w instanceof Rational ? w.below : null, terms = termsOf(top);
    if (terms.length > 1) {
      // A sum over one bottom is taken apart again where a part of it cancels: 3/x + e^x/(e^x + 1) came in as one
      // fraction. The terms above go in groups, each group over the whole bottom: by the functions they hold, and
      // by the power of each letter the bottom has. Then term by term.
      var ways = [], seen = {}, below = bottom ? bottom.letters().filter(function (name) { return name === x || (fnIs(name) && fnDepends(FN_KERNELS[name].arg, x)); }) : [];
      var grouped = function (from, keyOf) {
        var groups = {}, order = [];
        from.forEach(function (term) {
          var key = keyOf(term);
          if (!groups[key]) { groups[key] = []; order.push(key); }
          groups[key].push(term);
        });
        if (order.length < 2) { return; }
        var parts = order.map(function (key) { return fnReduce(fnDiv(polyFrom(groups[key]), bottom)); }), name = parts.map(fnKey).sort().join(" & ");
        // Worth a try only where something cancelled.
        if (seen[name] || !parts.some(function (part) { return !(part instanceof Rational) || fnKey(part.below) !== fnKey(bottom); })) { return; }
        seen[name] = true;
        ways.push(parts);
      };
      var functionsOf = function (skip) {
        return function (term) {
          return Object.keys(term[1]).filter(function (name) { return skip.indexOf(name) < 0 && fnIs(name) && fnDepends(FN_KERNELS[name].arg, x); }).sort().map(function (name) { return name + "^" + term[1][name]; }).join("*");
        };
      };
      if (bottom) {
        grouped(terms, functionsOf(below));
        grouped(terms, functionsOf([]));
        (below.indexOf(x) < 0 ? below.concat([x]) : below).forEach(function (name) {
          var from = top, k = FN_KERNELS[name];
          // By the power of a sine, with the cosine of the same angle written in it. And the other way.
          if (k && (k.kind === "sin" || k.kind === "cos")) { from = fnW(fnSwap(top, fnAngle(k.kind === "sin" ? "cos" : "sin", k.arg).letters()[0], name)); }
          grouped(termsOf(from), function (term) { return String(term[1][name] || 0); });
        });
      }
      // Divided in one letter the bottom has, with the others as numbers: what x(e^x + 2) − e^x(x^2 + 2) over
      // (x^2 + 2)(e^x + 2) came from shows again, a fraction in x and one in e^x.
      if (bottom) {
        below.forEach(function (name) {
          var split = fnDividedIn(top, bottom, name);
          if (!split) { return; }
          var parts = [fnReduce(split.quotient), fnReduce(fnDiv(split.rest, bottom))], key = parts.map(fnKey).sort().join(" & ");
          if (seen[key] || !parts.some(function (part) { return !(part instanceof Rational) || fnKey(part.below) !== fnKey(bottom); })) { return; }
          seen[key] = true;
          ways.push(parts);
        });
      }
      ways.push(terms.map(function (term) { return bottom ? fnDiv(polyFrom([term]), bottom) : polyFrom([term]); }));
      for (var i = 0; i < ways.length; i++) {
        try {
          return ways[i].reduce(function (out, part) { return fnAdd(out, fnAnti(part, x, depth + 1)); }, polyOf(0));
        } catch (error) {
          if (error.message !== FN_PAST) { throw error; }
        }
      }
    }
    return fnAntiTerm(w, x, depth);
  }
  // An antiderivative, proved by taking its derivative: what comes back has to be what was integrated.
  function fnAntiOf(w, x) {
    var out;
    w = fnReduce(fnW(w));
    try {
      out = fnReduce(fnAnti(w, x, 0));
    } catch (error) {
      if (error.message !== FN_PAST) { throw error; }
      out = null;
    }
    // A number added to an antiderivative is dropped: it is in the + C.
    if (out instanceof Poly) { out = fnW(polyFrom(termsOf(out).filter(function (term) { return fnDepends(polyFrom([term]), x); }))); }
    if (!out || !fnSame(fnReduce(fnSlope(out, x)), w)) {
      throw new Error("The antiderivative of " + fnTex(w) + " is past what is worked out here. For an area, integral(f, low, high) works it in decimals to round.");
    }
    return out;
  }

  // How a whole behaves as its letter comes to a place: { value: what it comes to }, { far: 1 or -1 } where it
  // grows without end, or { swings: true } where it keeps turning between two heights. where: { far: 1 or -1 }, or
  // { at: a number, side: 1 from above or -1 from below }.
  function fnPlace(where, small) {
    return where.far ? BigInt(where.far * small) * DEC : decOf(where.at) + BigInt(where.side) * DEC / 10n ** BigInt(small);
  }
  // Its sign on the way there: worked at places nearer and nearer, which have to agree.
  function fnSignNear(w, x, where) {
    var seen = 0;
    (where.far ? [200, 350, 500] : [18, 22, 26]).forEach(function (small, i) {
      var values = {}, value;
      values[x] = fnPlace(where, small);
      try { value = fnDec(w, values); } catch (error) { if (error.message === NO_DECIMAL) { throw fnPast(); } throw error; }
      var sign = value > 0n ? 1 : value < 0n ? -1 : 0;
      if (!sign || (i && sign !== seen)) { throw fnPast(); }
      seen = sign;
    });
    return seen;
  }
  function fnLimName(name, x, where, depth) {
    if (name === x) { return where.far ? { far: where.far } : { value: polyOf(where.at) }; }
    var k = FN_KERNELS[name];
    if (!k || !fnDepends(k.arg, x)) { return { value: lettered(name) }; }
    var inner = fnLim(k.arg, x, where, depth), none = new Error("has no value on the way there");
    if (inner.swings) { throw fnPast(); }
    switch (k.kind) {
      case "sin": case "cos": return inner.far ? { swings: true } : { value: fnAngle(k.kind, inner.value) };
      case "atan": return inner.far ? { value: polyOf(inner.far > 0 ? PI.div(2) : PI.div(2).neg()) } : { value: fnAngle("atan", inner.value) };
      case "asin": case "acos":
        if (inner.far) { throw none; }
        return { value: fnAngle(k.kind, inner.value) };
      case "exp":
        if (inner.far) { return inner.far > 0 ? { far: 1 } : { value: polyOf(0) }; }
        return { value: fnExpOf(k.n, inner.value) };
      case "ln":
        if (inner.far) { if (inner.far < 0) { throw none; } return { far: 1 }; }
        if (fnIsZero(inner.value)) { if (fnSignNear(k.arg, x, where) < 0) { throw none; } return { far: -1 }; }
        return { value: fnLnWhole(inner.value) };
      case "root":
        if (inner.far) { if (inner.far < 0 && k.n % 2 === 0) { throw none; } return { far: inner.far }; }
        return { value: fnRootWhole(inner.value, k.n) };
      case "abs": return inner.far ? { far: 1 } : { value: fnAbsWhole(inner.value) };
      default: return inner.far ? { swings: true } : { value: fnW(fnBuild("alt", inner.value)) };
    }
  }
  // L'Hôpital's rule: where both come to zero, or both grow without end, the slopes are taken in their place.
  function fnHospital(top, bottom, x, where, depth) {
    return fnLim(fnDiv(fnSlope(top, x), fnSlope(bottom, x)), x, where, depth + 1);
  }
  function fnLimTerm(w, x, where, depth) {
    var term = fnTerm(w), value = polyOf(term[0]), sign = 1, swings = false, zeros = polyOf(1), fars = polyOf(1), logs = polyOf(1), anyZero = false, anyFar = false, anyLog = false;
    Object.keys(term[1]).forEach(function (name) {
      var one = fnLimName(name, x, where, depth), power = term[1][name], self = fnInt(lettered(name), power);
      if (one.swings) { swings = true; return; }
      if (one.far) {
        anyFar = true;
        if (one.far < 0 && power % 2) { sign = -sign; }
        if (fnIs(name) && FN_KERNELS[name].kind === "ln") { anyLog = true; logs = fnMul(logs, self); } else { fars = fnMul(fars, self); }
        return;
      }
      if (fnIsZero(one.value)) { anyZero = true; zeros = fnMul(zeros, self); return; }
      value = fnMul(value, fnInt(one.value, power));
    });
    if (swings) {
      // What stays between two heights, times what comes to zero, comes to zero.
      if (anyZero && !anyFar) { return { value: polyOf(0) }; }
      if (anyFar) { throw fnPast(); }
      return { swings: true };
    }
    if (!anyFar) { return { value: anyZero ? polyOf(0) : value }; }
    if (!anyZero) { return { far: sign * fnSign(value) }; }
    // Zero times something without end: one of the two goes below as one over it.
    var rest = anyLog ? fnHospital(fnMul(logs, fars), fnDiv(polyOf(1), zeros), x, where, depth) : fnHospital(zeros, fnDiv(polyOf(1), fars), x, where, depth);
    if (rest.value) { return { value: fnMul(value, rest.value) }; }
    if (rest.far) { return { far: rest.far * fnSign(value) }; }
    return rest;
  }
  // Far out, where the plain way does not settle it, 1/t goes in for x and t comes down to zero.
  function fnLimFull(w, x, where, depth) {
    try {
      return fnLim(w, x, where, depth);
    } catch (error) {
      if (error.message !== FN_PAST || !where.far) { throw error; }
    }
    var t = "⟦h" + depth + "⟧", map = {};
    map[x] = fnDiv(polyOf(where.far), lettered(t));
    return fnLim(fnReduce(fnPut(w, map)), t, { at: F(0), side: 1 }, depth + 1);
  }
  function fnLim(w, x, where, depth) {
    w = fnReduce(fnW(w));
    if (depth > 7) { throw fnPast(); }
    if (!fnDepends(w, x)) { return { value: w }; }
    // Several powers with the letter in them are one power of e: its power is settled first. So (1 + 1/x)^x,
    // which is e to the x ln(1 + 1/x), comes to e.
    var shape = fnShape(w, x), growing = shape ? shape.kernels.filter(function (k) { return k.kind === "exp"; }) : [];
    if (growing.length > 1) {
      var power = polyOf(0), beside = w;
      growing.forEach(function (k) {
        power = fnAdd(power, fnMul(fnMul(polyOf(k.power), k.arg), k.n === "e" ? polyOf(1) : fnLnNumber(F(BigInt(k.n)))));
        beside = fnDiv(beside, fnInt(lettered(k.name), k.power));
      });
      var grown = fnLimFull(power, x, where, depth + 1), other = fnLim(beside, x, where, depth + 1);
      if (grown.swings || other.swings) { throw fnPast(); }
      grown = grown.far ? (grown.far > 0 ? { far: 1 } : { value: polyOf(0) }) : { value: fnExpOf("e", grown.value) };
      if (grown.value && other.value) { return { value: fnMul(grown.value, other.value) }; }
      if (grown.far && other.value && !fnIsZero(other.value)) { return { far: fnSign(other.value) }; }
      if (grown.value && !fnIsZero(grown.value) && other.far) { return { far: other.far }; }
      if (grown.far && other.far) { return { far: other.far }; }
      throw fnPast();
    }
    if (w instanceof Rational) {
      var top = fnLim(w.above, x, where, depth), bottom = fnLim(w.below, x, where, depth);
      if (top.swings || bottom.swings) {
        if (top.swings && bottom.far) { return { value: polyOf(0) }; }
        if (top.swings && bottom.value && !fnIsZero(bottom.value)) { return { swings: true }; }
        throw fnPast();
      }
      var topZero = !!top.value && fnIsZero(top.value), bottomZero = !!bottom.value && fnIsZero(bottom.value);
      if (top.value && bottom.value && !bottomZero) { return { value: fnDiv(top.value, bottom.value) }; }
      if (top.value && bottom.far) { return { value: polyOf(0) }; }
      if (top.far && bottom.value && !bottomZero) { return { far: top.far * fnSign(bottom.value) }; }
      if ((topZero && bottomZero) || (top.far && bottom.far)) { return fnHospital(w.above, w.below, x, where, depth); }
      return { far: fnSignNear(w, x, where) };
    }
    var terms = termsOf(w);
    if (terms.length === 1) { return fnLimTerm(w, x, where, depth); }
    var each = terms.map(function (term) { return { w: polyFrom([term]), to: fnLimTerm(polyFrom([term]), x, where, depth) }; });
    var far = each.filter(function (one) { return one.to.far; }), swinging = each.filter(function (one) { return one.to.swings; });
    if (!far.length) {
      if (swinging.length) { return { swings: true }; }
      return { value: each.reduce(function (sum, one) { return fnAdd(sum, one.to.value); }, polyOf(0)) };
    }
    if (far.every(function (one) { return one.to.far === far[0].to.far; })) { return { far: far[0].to.far }; }
    // Logs that grow apart are one log: ln(x + 1) − ln x is the log of (x + 1)/x.
    function oneLog(one) {
      var term = fnTerm(one.w), names = Object.keys(term[1]);
      return names.length === 1 && term[1][names[0]] === 1 && fnIs(names[0]) && FN_KERNELS[names[0]].kind === "ln" && term[0] instanceof F && term[0].d === 1n && absolute(term[0].n) <= 12n;
    }
    if (far.every(oneLog) && !swinging.length) {
      var inside = polyOf(1), others = polyOf(0);
      each.forEach(function (one) {
        if (!one.to.far) { others = fnAdd(others, one.to.value); return; }
        var term = fnTerm(one.w);
        inside = fnMul(inside, fnInt(FN_KERNELS[Object.keys(term[1])[0]].arg, Number(term[0].n)));
      });
      var together = fnLim(inside, x, where, depth + 1);
      if (together.far > 0) { return { far: 1 }; }
      if (together.value) { return fnIsZero(together.value) ? { far: -1 } : { value: fnAdd(fnLnWhole(together.value), others) }; }
      throw fnPast();
    }
    // Some terms grow up and some down. The first is taken out in front, and what is left beside it is 1 and the
    // rest over the first.
    var rest = fnLim(fnDiv(fnSub(w, far[0].w), far[0].w), x, where, depth + 1);
    if (rest.far) { return { far: far[0].to.far * rest.far }; }
    if (rest.value) {
      var beside = fnSign(fnAdd(polyOf(1), rest.value));
      if (beside) { return { far: far[0].to.far * beside }; }
    }
    throw fnPast();
  }
  // |u| is u or −u on the way there, whichever its sign is.
  function fnBarsOff(w, x, where) {
    var map = {}, any = false;
    (function gather(part) {
      fnW(part).letters().forEach(function (name) {
        var k = FN_KERNELS[name];
        if (!k || has(map, name) || !fnDepends(k.arg, x)) { return; }
        gather(k.arg);
        if (k.kind !== "abs") { return; }
        try { map[name] = fnSignNear(k.arg, x, where) < 0 ? k.arg.neg() : k.arg; any = true; } catch (error) { if (error.message !== FN_PAST) { throw error; } }
      });
    })(w);
    return any ? fnReduce(fnPut(w, map)) : w;
  }
  function fnLimitOf(w, x, where) {
    w = fnBarsOff(fnReduce(fnW(w)), x, where);
    return fnLimFull(w, x, where, 0);
  }
  // limit(f, at, side) for a function: its value there where it has one, and what it comes to where it has none.
  function fnLimit(f, at, side, letter) {
    var w = fnReduce(fnWhole(f, "limit")), x = fnLetterFor(new Fn(w), letter, "take the limit"), found = [];
    function one(where) {
      try {
        return fnLimitOf(w, x, where);
      } catch (error) {
        if (error.message === FN_PAST) { throw new Error("This limit is past what is worked out here. Work it in decimals: put in numbers nearer and nearer, and round."); }
        throw error;
      }
    }
    function made(to) { return to.far ? new Unbounded(to.far) : to.swings ? new NoLimit() : fnOut(to.value); }
    if (at === Infinity || at === -Infinity) {
      if (side !== undefined) { throw new Error("Far out there is one side only: limit(f, Infinity)."); }
      return made(one({ far: at > 0 ? 1 : -1 }));
    }
    var place = exactOf(at, "limit"), map = {};
    map[x] = polyOf(place);
    if (side === undefined) {
      // Where it has a value and nothing under a fraction is zero, that value is the limit.
      try { return fnOut(fnPut(w, map)); } catch (error) { if (!/divides by zero|not a real number|above 0|has no value|not a number/.test(error.message)) { throw error; } }
    }
    (side === undefined ? [1, -1] : [side === "+" || side === "right" ? 1 : -1]).forEach(function (way) {
      try { found.push(one({ at: place, side: way })); } catch (error) { if (side !== undefined || !/has no value on the way there/.test(error.message)) { throw error; } }
    });
    if (!found.length) { throw new Error("This has no value on either side of " + place + ", so it has no limit there."); }
    if (found.length === 1) { return made(found[0]); }
    var right = found[0], left = found[1];
    if (right.swings || left.swings) { return new NoLimit(); }
    if (right.far || left.far) { return right.far === left.far ? new Unbounded(right.far) : new NoLimit(); }
    return fnSame(fnReduce(right.value), fnReduce(left.value)) ? fnOut(right.value) : new NoLimit();
  }
  // Whether the function breaks off between two ends: something under a fraction comes to zero, or a log or an
  // even root is handed something below zero. The area is not its antiderivative at the ends then.
  function fnBreaks(w, x, a, b) {
    var parts = [], steps = 240;
    if (a > b) { var kept = a; a = b; b = kept; }
    (function gather(part, under) {
      part = fnW(part);
      if (part instanceof Rational) {
        var bottom = fnTerm(part.below);
        if (bottom) { Object.keys(bottom[1]).forEach(function (name) { if (name === x || (fnIs(name) && fnDepends(FN_KERNELS[name].arg, x))) { parts.push({ w: lettered(name), inside: true }); } }); } else { parts.push({ w: part.below, inside: true }); }
      }
      part.letters().forEach(function (name) {
        var k = FN_KERNELS[name];
        if (!k || !fnDepends(k.arg, x)) { return; }
        if (k.kind === "ln" || (k.kind === "root" && k.n % 2 === 0)) { parts.push({ w: k.arg, inside: false }); }
        gather(k.arg);
      });
    })(w);
    var tiny = DEC / 10n ** 30n, edge = (b - a) / 10n ** 20n;
    function place(i) { return a + (b - a) * BigInt(i) / BigInt(steps); }
    return parts.some(function (part) {
      var before = 0, seen = [];
      function at(where) { var values = {}; values[x] = where; return absolute(fnDec(part.w, values)); }
      try {
        for (var i = 0; i <= steps; i++) {
          var values = {}, value;
          values[x] = place(i);
          value = fnDec(part.w, values);
          seen.push(absolute(value));
          var sign = value > tiny ? 1 : value < -tiny ? -1 : 0;
          // At an end itself the value may be zero where a root or a log starts: that is an end the limit takes.
          if ((!sign && i > 0 && i < steps) || (sign && before && sign !== before)) { return true; }
          if (sign) { before = sign; }
        }
        // A zero it only touches shows no change of sign: (x − 1)^2 has one, and the square of a cosine. Where the
        // values dip, the lowest place between is found, and it is a break if the value there is nothing.
        for (var j = 0; j <= steps; j++) {
          var left = j ? seen[j - 1] : null, right = j < steps ? seen[j + 1] : null;
          if ((left !== null && seen[j] > left) || (right !== null && seen[j] > right)) { continue; }
          var most = left !== null && (right === null || left > right) ? left : right;
          if (seen[j] * 2n >= most) { continue; }
          var low = place(Math.max(j - 1, 0)), high = place(Math.min(j + 1, steps));
          for (var turn = 0; turn < 130; turn++) {
            var third = (high - low) / 3n;
            if (at(low + third) <= at(high - third)) { high = high - third; } else { low = low + third; }
          }
          var lowest = (low + high) / 2n;
          if (at(lowest) < tiny && lowest - a > edge && b - lowest > edge) { return true; }
        }
      } catch (error) {
        if (error.message === NO_DECIMAL) { return true; }
        throw error;
      }
      return false;
    });
  }
  // Whether a whole is never below zero whatever its letters are: x^2 + 1, e^x + 3, |x| + 2.
  function fnNeverBelow(w) {
    w = fnW(w);
    // A quadratic with no real zero that opens upward: x^2 + 2x + 5.
    if (w instanceof Poly && !fnHas(w) && w.letters().length === 1 && plainNumbers(w) && w.degree() === 2 && w.coef(2) instanceof F && w.coef(1) instanceof F && w.coef(0) instanceof F &&
        w.coef(2).n > 0n && w.coef(1).mul(w.coef(1)).sub(w.coef(2).mul(w.coef(0)).mul(F(4))).n < 0n) { return true; }
    return w instanceof Poly && termsOf(w).every(function (term) {
      return !fnBelowZero(term[0]) && Object.keys(term[1]).every(function (name) {
        var k = FN_KERNELS[name];
        return term[1][name] % 2 === 0 || (!!k && (k.kind === "exp" || k.kind === "abs" || (k.kind === "root" && k.n % 2 === 0)));
      });
    });
  }
  // f.integral() is every antiderivative, and f.integral(low, high) the area, exact: e − 1, ln 3, 2 − √2.
  function fnIntegral(f, low, high, letter) {
    if (typeof low === "string" && high === undefined) { letter = low; low = undefined; }
    var w = fnReduce(fnWhole(f, "integral")), x = fnLetterFor(new Fn(w), letter, "integrate"), whole = fnAntiOf(w, x);
    if (low === undefined && high === undefined) {
      var taken = Object.keys(fnLetters(whole, {}));
      var family = new Family(fnOut(whole), taken.indexOf("C") < 0 ? "C" : "K", x), given = {}, bars = {};
      // A log that the integral brought in is written with bars, ln|x| + C, unless what it is of is never
      // below zero. A log the function had already keeps its own writing.
      (function logs(part) {
        fnW(part).letters().forEach(function (name) { if (fnIs(name)) { if (FN_KERNELS[name].kind === "ln") { given[name] = true; } logs(FN_KERNELS[name].arg); } });
      })(w);
      fnW(whole).letters().forEach(function (name) {
        if (fnIs(name) && FN_KERNELS[name].kind === "ln" && !given[name] && !fnNeverBelow(FN_KERNELS[name].arg)) { bars[name] = true; }
      });
      family.bars = bars;
      return family;
    }
    if (low === undefined || high === undefined) { throw new Error("integral takes both ends, as .integral(0, 2), or none for every antiderivative."); }
    function end(value, inward) {
      var far = value === Infinity ? 1 : value === -Infinity ? -1 : 0, to, map = {};
      if (!far) {
        map[x] = fnWhole(value, "integral");
        if (fnDepends(map[x], x)) { throw new Error("integral: an end cannot have " + x + " in it."); }
        try { return fnPut(whole, map); } catch (error) { if (!/divides by zero|not a real number|above 0|has no value|not a number/.test(error.message)) { throw error; } }
        if (map[x].letters().length) { throw new Error("The antiderivative has no value at that end."); }
      }
      try {
        to = fnLimitOf(whole, x, far ? { far: far } : { at: map[x].constant(), side: inward });
      } catch (error) {
        if (error.message !== FN_PAST) { throw error; }
        to = {};
      }
      if (!to.value) { throw new Error("This area has no value: " + (to.far ? "it grows without end, so the integral diverges." : "what the antiderivative comes to at that end is past what is worked out here.")); }
      return to.value;
    }
    var plain = [low, high].every(function (value) { return value !== Infinity && value !== -Infinity && !Object.keys(fnLetters(fnWhole(value, "integral"), {})).length; });
    if (plain && fnBreaks(w, x, fnDec(fnWhole(low, "integral"), {}), fnDec(fnWhole(high, "integral"), {}))) {
      throw new Error("Between " + fnTex(fnWhole(low, "integral")) + " and " + fnTex(fnWhole(high, "integral")) + " this function breaks off, so the area is not its antiderivative at the two ends. Split it where it breaks, or work in decimals.");
    }
    return fnOut(fnSub(end(high, -1), end(low, 1)));
  }

  // --- equations with a function in them, and families of antiderivatives ---

  function fnSideWhole(side) { return fnTerm(side.d) && !side.d.letters().length && nothing(side.d.constant().sub(F(1))) ? side.n : fnDiv(side.n, side.d); }
  // The name a side is, where it is one letter alone: the y of y = 3 sin x.
  function fnLoneLetter(side) {
    var one = side.poly ? fnTerm(side.poly) : null, names = one ? Object.keys(one[1]) : [];
    return one && names.length === 1 && one[1][names[0]] === 1 && one[0] instanceof F && one[0].eq(1) && !fnIs(names[0]) ? names[0] : null;
  }
  // A stated equation is the worked one when a letter stands alone on one side of both and the other sides are the
  // same answer, or when one is the other with both sides multiplied by a number.
  function fnEquationMatches(text, eq) {
    var sides = plainMarks(eq.names.length ? nameMarks(text) : text).split("=");
    if (sides.length !== 2) { return false; }
    try {
      var e = Object.keys(fnLetters(eq.gap, {})).indexOf("e") < 0;
      var trees = sides.map(function (side) { return readMath(side, eq.names); });
      var raw = trees.map(function (tree) { return fnW(fnOfNode(tree, e)); });
      if (trees.some(function (tree) { return fnLeftToDo(tree, e); })) { return false; }
      var name = fnLoneLetter(eq.left), other = eq.right;
      if (!name || fnDepends(fnSideWhole(other), name)) { name = fnLoneLetter(eq.right); other = eq.left; }
      if (name && !fnDepends(fnSideWhole(other), name)) {
        var at = trees[0].t === "sym" && trees[0].v === name ? 0 : trees[1].t === "sym" && trees[1].v === name ? 1 : -1;
        if (at < 0) { return false; }
        var mine = fnReduce(fnSideWhole(other));
        return fnSame(fnReduce(raw[1 - at]), mine) && fnTermCount(raw[1 - at]) <= fnTermCount(mine);
      }
      var gap = fnSub(raw[0], raw[1]);
      return [gap, gap instanceof Rational ? gap.above : gap].some(function (stated) {
        var ratio = fnReduce(fnDiv(stated, eq.gap));
        return ratio instanceof Poly && !ratio.letters().length && !fnIsZero(ratio);
      });
    } catch (error) {
      return false;
    }
  }
  // solvedFor where the letter is to a power, under a root, in a log or in a power: A = πr² for r is r = √(A/π),
  // and 3^x = 5 for x is x = \log_{3} 5. A letter under an even root or to an even power is taken above zero.
  // null where the equation is an ordinary one, which the plain way solves.
  function fnSolvedFor(eq, name, called) {
    var gap = eq.gap, left = called === undefined ? lettered(name) : called, powers = [];
    var inside = gap.letters().filter(function (other) { return fnIs(other) && fnDepends(FN_KERNELS[other].arg, name); });
    termsOf(gap).forEach(function (term) { var power = term[1][name] || 0; if (power && powers.indexOf(power) < 0) { powers.push(power); } });
    if (!fnHas(gap) && (!powers.length || (powers.length === 1 && powers[0] === 1))) { return null; }
    function solved(value) { return new Equation(left, fnOut(value)); }
    // The terms by the product of powers each has: for a·K + b, the K with a beside it and nothing with b beside it.
    function grouped(holds) {
      var groups = {}, order = [];
      termsOf(gap).forEach(function (term) {
        var beside = {}, part = {};
        Object.keys(term[1]).forEach(function (other) { (holds(other) ? part : beside)[other] = term[1][other]; });
        var spelled = Object.keys(part).sort().map(function (other) { return other + "^" + part[other]; }).join("*");
        if (!groups[spelled]) { groups[spelled] = { part: part, beside: polyOf(0), bare: !spelled }; order.push(spelled); }
        groups[spelled].beside = fnAdd(groups[spelled].beside, polyFrom([[term[0], beside]]));
      });
      return order.map(function (spelled) { return groups[spelled]; });
    }
    // One product with the letter in it, and what stands with no letter: [the product, a, b] for a·K + b.
    function split(holds) {
      var groups = grouped(holds), mine = groups.filter(function (group) { return !group.bare; }), rest = groups.filter(function (group) { return group.bare; })[0];
      return mine.length === 1 ? [mine[0].part, mine[0].beside, rest ? rest.beside : polyOf(0)] : null;
    }
    if (!inside.length) {
      if (powers.length !== 1) {
        throw new Error("solvedFor takes a letter the equation has to one power only, and this has " + powers.sort().map(function (power) { return powerTex(name, power); }).join(" and ") + ". Bring it to zero on one side and use roots().");
      }
      var pair = split(function (other) { return other === name; }), value = fnDiv(pair[2].neg(), pair[1]);
      return solved(powers[0] === 1 ? value : fnRootWhole(value, powers[0]));
    }
    if (powers.length) { throw new Error("solvedFor: " + name + " is both inside a function and outside it here, which is past what is worked out. Solve it in decimals with zero()."); }
    function holds(other) { return inside.indexOf(other) >= 0; }
    var all = grouped(holds);
    if (all.length === 2 && inside.every(function (other) { return FN_KERNELS[other].kind === "exp"; })) {
      // Powers with the letter in them: the log of each side. 1500 · 1.04^t = 3000 is t ln 1.04 = ln 2.
      var powerOf = function (group) {
        return Object.keys(group.part).reduce(function (power, other) {
          var one = FN_KERNELS[other];
          return fnAdd(power, fnMul(fnMul(polyOf(group.part[other]), one.arg), one.n === "e" ? polyOf(1) : fnLnNumber(F(BigInt(one.n)))));
        }, polyOf(0));
      };
      return new Equation(fnOut(fnSub(powerOf(all[0]), powerOf(all[1]))), fnOut(fnLnWhole(fnDiv(all[1].beside.neg(), all[0].beside)))).solvedFor(name, called);
    }
    var held = split(holds);
    if (!held) { throw new Error("solvedFor: " + name + " is in more than one place here, which is past what is worked out. Solve it in decimals with zero()."); }
    var part = held[0], names = Object.keys(part), is = fnDiv(held[2].neg(), held[1]), k = FN_KERNELS[names[0]];
    if (names.length !== 1) { throw new Error("solvedFor: " + name + " is inside more than one function here, which is past what is worked out. Solve it in decimals with zero()."); }
    if (part[names[0]] !== 1) { is = fnRootWhole(is, part[names[0]]); }
    if (k.kind === "root") { return new Equation(fnOut(k.arg), fnOut(fnInt(is, k.n))).solvedFor(name, called); }
    if (k.kind === "ln") { return new Equation(fnOut(k.arg), fnOut(fnExpOf("e", is))).solvedFor(name, called); }
    if (k.kind === "asin" || k.kind === "acos" || k.kind === "atan") {
      // arctan x = π/4 is x = 1: the tangent of the other side, where that is an angle the function can give.
      var word = { asin: "sin", acos: "cos", atan: "tan" }[k.kind], arc = { asin: "arcsin", acos: "arccos", atan: "arctan" }[k.kind], angle = fnOut(is), half = PI.div(2);
      if (!isNumber(angle)) { throw new Error("solvedFor undoes an " + arc + " only where the other side is a number. Take the " + { sin: "sine", cos: "cosine", tan: "tangent" }[word] + " of both sides in the check."); }
      var fits = k.kind === "acos" ? compared(angle, F(0)) >= 0 && compared(angle, PI) <= 0
        : k.kind === "asin" ? compared(angle, half.neg()) >= 0 && compared(angle, half) <= 0 : compared(angle, half.neg()) > 0 && compared(angle, half) < 0;
      if (!fits) { throw new Error("No " + name + " has an " + arc + " of " + tex(angle) + ": it is outside the angles an " + arc + " gives."); }
      return new Equation(fnOut(k.arg), fnOut(fnTrigWhole(word, is))).solvedFor(name, called);
    }
    throw new Error("solvedFor: " + name + " is inside " + (k.kind === "abs" ? "| |" : "a " + k.kind) + ", which has more than one answer. " +
      (k.kind === "abs" ? "Solve each of the two cases, and return the list." : "For every angle use asin.all, acos.all or atan.all."));
  }
  // The rule of terms that are each the one before times the same number, 5, 10, 20, 40, or times the same number
  // with the same number added, 1, 5, 17, 53. The ratio has to come out the same at least twice, as the differences of
  // a polynomial rule have to. Nothing where the terms show neither.
  function fnRuleOf(values, start) {
    function ratioOf(list) {
      if (list.length < 3 || list.some(function (value) { return value.n === 0n; })) { return null; }
      var ratio = list[1].div(list[0]);
      for (var k = 2; k < list.length; k++) { if (!list[k].div(list[k - 1]).eq(ratio)) { return null; } }
      return ratio.eq(1) ? null : ratio;
    }
    var steps = P("n").sub(start), ratio = ratioOf(values);
    if (ratio) { return fnPow(ratio, steps).mul(values[0]); }
    var gaps = values.slice(1).map(function (value, k) { return value.sub(values[k]); }), grows = ratioOf(gaps);
    if (!grows) { return null; }
    var front = gaps[0].div(grows.sub(1));
    return fnPow(grows, steps).mul(front).add(values[0].sub(front));
  }
  // Any two antiderivatives differ by a number, so a stated family is the worked one when it has one + C and its
  // slope is the same: \frac{1}{2}\sin^2 x + C for -\frac{1}{2}\cos^2 x + C.
  function fnFamilyMatches(text, family) {
    try {
      var mine = fnWhole(family.whole), stated = fnStated(text, mine), known = Object.keys(fnLetters(mine, {}));
      var extra = Object.keys(fnLetters(stated.raw, {})).filter(function (name) { return known.indexOf(name) < 0; });
      if (extra.length !== 1 || ["C", "c", "K", "k"].indexOf(extra[0]) < 0) { return false; }
      var rest = fnSub(stated.whole, lettered(extra[0]));
      if (fnDepends(rest, extra[0])) { return false; }
      var x = family.letter || known[0] || "x";
      return fnSame(fnReduce(fnSlope(rest, x)), fnReduce(fnSlope(mine, x))) && !fnLeftToDo(stated.tree, stated.e) && fnTermCount(stated.raw) <= fnTermCount(mine) + 2;
    } catch (error) {
      return false;
    }
  }

  // --- an answer that is itself an integral or a sum, not worked out ---

  function fnEnd(value, what) {
    if (value === Infinity || value === -Infinity) { return value; }
    return fnReduce(fnWhole(value, what));
  }
  function fnEndTex(value) { return value === Infinity ? "\\infty" : value === -Infinity ? "-\\infty" : fnTex(value); }
  // Two ranges the same length, and what to add to the letter of one to get the other: null where they differ.
  function fnShift(mine, theirs) {
    var far = [mine[0], mine[1], theirs[0], theirs[1]].map(function (end) { return end === Infinity ? 1 : end === -Infinity ? -1 : 0; });
    if (far[0] !== far[2] || far[1] !== far[3]) { return null; }
    if (far[0] && far[1]) { return polyOf(0); }
    var low = far[0] ? null : fnSub(theirs[0], mine[0]), high = far[1] ? null : fnSub(theirs[1], mine[1]);
    if (low && high && !fnSame(low, high)) { return null; }
    return low || high;
  }
  function fnBraced(text) { text = text.trim(); return text.charAt(0) === "{" && text.charAt(text.length - 1) === "}" ? text.slice(1, -1) : text; }
  // Integral(f, "x", 1, 3) is the integral of f from 1 to 3, left as it is written: \int_{1}^{3} x^2\,dx. It is what
  // "write this limit of sums as an integral" asks for. The letter it is stated in does not matter, and the range
  // may start somewhere else when what is integrated moves with it. .value() works it out.
  function Integral(f, letter, low, high) {
    if (!(this instanceof Integral)) { return new Integral(f, letter, low, high); }
    if (f === undefined || letter === undefined || low === undefined || high === undefined) { throw new Error('Integral takes what is integrated, its letter and the two ends: Integral(P("x").pow(2), "x", 1, 3).'); }
    this.letter = letterName(letter);
    this.whole = fnReduce(fnWhole(f, "Integral"));
    this.ends = [fnEnd(low, "Integral"), fnEnd(high, "Integral")];
  }
  kind(Integral, true);
  Integral.prototype.tex = function () {
    var inside = fnTex(this.whole), sum = termsOf(this.whole instanceof Rational ? polyOf(1) : this.whole).length > 1;
    return "\\int_{" + fnEndTex(this.ends[0]) + "}^{" + fnEndTex(this.ends[1]) + "} " + (sum ? "\\left(" + inside + "\\right)" : inside) + "\\,d" + this.letter;
  };
  Integral.prototype.value = function () { return fnIntegral(this.whole, this.ends[0] === Infinity || this.ends[0] === -Infinity ? this.ends[0] : fnOut(this.ends[0]), this.ends[1] === Infinity || this.ends[1] === -Infinity ? this.ends[1] : fnOut(this.ends[1]), this.letter); };
  function fnReadEnd(text) {
    var said = plainMarks(fnBraced(text)).replace(/\s+/g, "");
    if (said === "∞" || said === "+∞") { return Infinity; }
    if (said === "-∞") { return -Infinity; }
    return fnReduce(fnW(fnOfNode(readMath(fnBraced(text)), true)));
  }
  var FN_SMALL = "(\\{(?:[^{}]|\\{[^{}]*\\})*\\}|\\\\[A-Za-z]+|-?[^\\s{}\\\\^_])";
  Integral.prototype.matches = function (text) {
    try {
      var said = String(text).replace(/\\limits(?![A-Za-z])/g, "").replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").trim();
      var m = new RegExp("^(?:\\\\int|∫)\\s*_\\s*" + FN_SMALL + "\\s*\\^\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said), turned = false;
      if (!m) { m = new RegExp("^(?:\\\\int|∫)\\s*\\^\\s*" + FN_SMALL + "\\s*_\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said); turned = true; }
      if (!m) { return false; }
      var body = /^([\s\S]*?)(?:\\[,;:! ]|\s)*(?:\\mathrm\s*\{\s*d\s*\}|d)\s*(\\[A-Za-z]+|[A-Za-z])\s*$/.exec(m[3]);
      if (!body || !body[1].trim()) { return false; }
      var letter = letterName(body[2]), tree = readMath(body[1]), stated = fnReduce(fnW(fnOfNode(tree, letter !== "e")));
      var ends = [fnReadEnd(turned ? m[2] : m[1]), fnReadEnd(turned ? m[1] : m[2])], shift = fnShift(this.ends, ends), map = {};
      if (shift === null || fnLeftToDo(tree, letter !== "e")) { return false; }
      // The stated one in the worked one's letter, moved back by where its range starts.
      map[letter] = fnAdd(lettered(this.letter), shift);
      var moved = fnReduce(fnPut(stated, map));
      return fnKey(moved) === fnKey(this.whole) || fnSame(moved, this.whole);
    } catch (error) {
      return false;
    }
  };
  // Sigma(f, "i", 1, n) is f added up for i from 1 to n, left as it is written: \sum_{i=1}^{n} (2i - 1). The letter
  // it counts in does not matter, and it may start at another number when its terms move with it.
  // .value() works it out, as sigma does.
  function Sigma(f, letter, low, high) {
    if (!(this instanceof Sigma)) { return new Sigma(f, letter, low, high); }
    if (f === undefined || letter === undefined || low === undefined || high === undefined) { throw new Error('Sigma takes what is added, its counting letter and the two ends: Sigma(P("i").pow(2), "i", 1, P("n")).'); }
    this.letter = letterName(letter);
    this.whole = fnReduce(fnWhole(f, "Sigma"));
    this.ends = [fnEnd(low, "Sigma"), fnEnd(high, "Sigma")];
  }
  kind(Sigma, true);
  Sigma.prototype.tex = function () {
    var inside = fnTex(this.whole), sum = termsOf(this.whole instanceof Rational ? polyOf(1) : this.whole).length > 1 || /^-/.test(inside);
    return "\\sum_{" + this.letter + "=" + fnEndTex(this.ends[0]) + "}^{" + fnEndTex(this.ends[1]) + "} " + (sum ? "\\left(" + inside + "\\right)" : inside);
  };
  Sigma.prototype.value = function () {
    if (this.ends[0] === Infinity || this.ends[1] === Infinity || this.ends[0] === -Infinity || this.ends[1] === -Infinity) { throw new Error("A sum with no last term is not added up here."); }
    return sigma(fnOut(this.whole), this.letter, fnOut(this.ends[0]), fnOut(this.ends[1]));
  };
  // A sum of terms with a function in them. Terms that grow by one ratio have a closed form, a(r^n − 1)/(r − 1),
  // and with no last term a/(1 − r) where the ratio is between −1 and 1. Any other is added up term by term.
  function fnSigma(f, name, from, to) {
    var whole = fnReduce(fnWhole(f, "sigma")), low = fnEnd(from, "sigma"), high = fnEnd(to, "sigma");
    if (low === Infinity || low === -Infinity || high === -Infinity) { throw new Error("sigma starts at a number and goes up: sigma(f, \"k\", 0, Infinity)."); }
    function at(value) { var put = {}; put[name] = fnW(value); return fnReduce(fnPut(whole, put)); }
    var ratio = fnReduce(fnDiv(at(fnAdd(lettered(name), polyOf(1))), whole)), first = at(low);
    if (!fnDepends(ratio, name)) {
      var gap = fnSub(ratio, polyOf(1));
      if (high === Infinity) {
        var size = Object.keys(fnLetters(ratio, {})).length ? null : fnDec(ratio, {});
        if (size === null) { throw new Error("A sum with no last term needs a ratio that is a number."); }
        if (size >= DEC || size <= -DEC) { throw new Error("This sum has no value: its ratio is " + fnTex(ratio) + ", and the terms do not shrink."); }
        return fnOut(fnReduce(fnDiv(first, gap.neg())));
      }
      var count = fnAdd(fnSub(high, low), polyOf(1));
      if (fnIsZero(gap)) { return fnOut(fnReduce(fnMul(first, count))); }
      return fnOut(fnReduce(fnDiv(fnMul(first, fnSub(fnPower(ratio, count), polyOf(1))), gap)));
    }
    if (high === Infinity || fnHas(low) || fnHas(high) || low.letters().length || high.letters().length || !(low.constant() instanceof F) || !(high.constant() instanceof F) || low.constant().d !== 1n || high.constant().d !== 1n) {
      throw new Error("sigma adds up a polynomial, or terms that grow by one ratio as 3 times 2^k do. This is neither, so it is added up only between two whole numbers.");
    }
    var start = low.constant().n, end = high.constant().n, total = polyOf(0);
    if (end - start > 2000n) { throw new Error("sigma adds up at most 2000 terms one by one."); }
    for (var i = start; i <= end; i++) { total = fnAdd(total, at(polyOf(F(i)))); }
    return fnOut(fnReduce(total));
  }
  Sigma.prototype.matches = function (text) {
    try {
      var said = String(text).replace(/\\limits(?![A-Za-z])/g, "").replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").trim();
      var m = new RegExp("^(?:\\\\sum|∑|Σ)\\s*_\\s*\\{\\s*(\\\\[A-Za-z]+|[A-Za-z])\\s*=([^{}]*(?:\\{[^{}]*\\}[^{}]*)*)\\}\\s*\\^\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said);
      if (!m || !m[4].trim()) { return false; }
      var letter = letterName(m[1]), tree = readMath(m[4]), stated = fnReduce(fnW(fnOfNode(tree, letter !== "e")));
      // What is added up, where it is a sum itself, stands in brackets: without them only its first term is summed.
      var body = m[4].replace(/\\left\s*\(/g, "(").replace(/\\right\s*\)/g, ")").trim(), depth = 0, closes = -1;
      for (var at = 0; at < body.length && closes < 0; at++) {
        if (body[at] === "(") { depth += 1; } else if (body[at] === ")") { depth -= 1; if (!depth) { closes = at; } }
      }
      if ((tree.t === "+" || tree.t === "-") && !(body[0] === "(" && closes === body.length - 1)) { return false; }
      var ends = [fnReadEnd(m[2]), fnReadEnd(m[3])], shift = fnShift(this.ends, ends), map = {};
      if (shift === null || fnLeftToDo(tree, letter !== "e")) { return false; }
      map[letter] = fnAdd(lettered(this.letter), shift);
      var moved = fnReduce(fnPut(stated, map));
      return fnKey(moved) === fnKey(this.whole) || fnSame(moved, this.whole);
    } catch (error) {
      return false;
    }
  };

  // --- its value at a plain number, as a decimal, for zeros, turning points and areas worked in decimals ---

  function fnPlain(dec) {
    var below = dec < 0n, size = below ? -dec : dec, text = String(size / DEC) + "." + String(size % DEC + DEC).slice(1, 25);
    return (below ? -1 : 1) * Number(text);
  }
  function fnCurve(f, doing) {
    var w = fnReduce(fnWhole(f, doing)), letters = Object.keys(fnLetters(w, {}));
    if (letters.length > 1) { throw new Error(doing + " takes a function of one letter, and this has " + letters.join(" and ") + "."); }
    return function (x) {
      var values = {};
      if (letters.length) { values[letters[0]] = decOf(written(x)); }
      try { return fnPlain(fnDec(w, values)); } catch (error) { if (error.message === NO_DECIMAL) { return NaN; } throw error; }
    };
  }
  // A number written with a log, e or a sine as a fraction that is right to 80 places, for rounding.
  function fnFraction(f) {
    if (f.letters().length) { throw new Error("This has the letter " + f.letters()[0] + " in it, so it is not one number to round. Give the letter a value first, with .at()."); }
    return F(fnDec(f.whole, {}), DEC);
  }

  // A polynomial, or one over another, that meets one of these becomes one, and the work goes on here. A power
  // that is not a whole number, or has a letter in it, is worked here too: P("x").pow(F(1, 2)) is √x.
  [Poly, Rational].forEach(function (Maker) {
    ["add", "sub", "mul", "div"].forEach(function (op) {
      var plain = Maker.prototype[op];
      Maker.prototype[op] = function (o) { return o instanceof Fn ? new Fn(this)[op](o) : plain.call(this, o); };
    });
    var plainPow = Maker.prototype.pow;
    Maker.prototype.pow = function (power) { return typeof power === "number" && Number.isInteger(power) ? plainPow.call(this, power) : fnOut(fnPower(this, power)); };
  });
  // One polynomial over another has its antiderivative here: the area under 1/x from 1 to 3 is ln 3.
  Rational.prototype.integral = function (low, high, letter) { return fnIntegral(this, low, high, letter); };
  /* ---------- end of functions of a letter ---------- */

  // The natural log of a whole number above 0, however many digits it has.
  function lnOf(n) {
    var bits = n.toString(2).length;
    return bits <= 1000 ? Math.log(Number(n)) : Math.log(Number(n >> BigInt(bits - 64))) + (bits - 64) * Math.LN2;
  }
  // log(8, 2) is 3, the power of 2 that gives 8, and log(F(1, 9), 27) is -2/3. It is exact: the power is found
  // nearby as a decimal, and then base^top = value^bottom has to hold in whole numbers. A log that is not a
  // fraction is refused.
  function logOf(value, base) {
    if (value === undefined || base === undefined) {
      throw new Error("log takes a number and then its base: log(8, 2) is 3, and log(1000, 10) is 3.");
    }
    var v = written(value), b = written(base);
    if (v.n <= 0n) { throw new Error("The log of " + v + " is not a real number. A log takes a number above 0."); }
    if (b.n <= 0n || b.n === b.d) { throw new Error("A log cannot have the base " + b + ". A base is above 0 and is not 1."); }
    var near = (lnOf(v.n) - lnOf(v.d)) / (lnOf(b.n) - lnOf(b.d));
    for (var bottom = 1; bottom <= 60; bottom++) {
      var top = Math.round(near * bottom);
      if (Math.abs(top) > 2000 || Math.abs(near * bottom - top) > 1e-9 * Math.max(1, Math.abs(top))) { continue; }
      try { if (b.pow(top).eq(v.pow(bottom))) { return F(top, bottom); } } catch (error) { /* too large to prove, so not this one */ }
    }
    [value, base].forEach(function (x) { if (typeof x === "number" && Number.isInteger(x) && !Number.isSafeInteger(x)) { throw new Error(tooLarge(x)); } });
    throw new Error("log base " + b + " of " + v + " is not a fraction. For a decimal, round it: rounded(Math.log(" + v +
      ") / Math.log(" + b + "), 0.001).");
  }

  // A decimal the computer worked out, as the exact fraction it holds: its 0.1 is not quite one tenth.
  function held(x) {
    var places = 0, size = Math.abs(x);
    while (size !== Math.floor(size)) { size *= 2; places += 1; }
    return F(BigInt(size) * (x < 0 ? -1n : 1n), 2n ** BigInt(places));
  }
  // What to round to, exactly: 100, 0.01 as a check writes it, "0.01" or F(1, 4).
  function stepOf(to) {
    var step = to === undefined ? F(1) : written(to);
    if (step.n <= 0n) {
      throw new Error("rounded takes what to round to, above 0: rounded(x, 0.01) is to the nearest hundredth, and rounded(x, 100) to the nearest hundred.");
    }
    return step;
  }
  function plainly(value) { try { return decimalText(value); } catch (error) { return String(value); } }
  // How many steps there are in a number with roots or π in it, in millionths of a step, as the two whole numbers
  // it lies between. However small the step, that is near enough to start from. A root or π times a large number,
  // as √3 times 3,000,000,000, is not held to a step by the places the step alone asks for, and neither is a
  // number of very many terms: more places are taken until the two are within a tenth of a step.
  function stepsIn(value, step) {
    var digits = Math.max(6, String(step.d).length - String(step.n).length + 8), wide = wideOf(value);
    for (var tries = 0; ; tries++) {
      var unit = 10n ** BigInt(digits), bounds = boundsOf(wide, digits);
      var steps = [floorDiv(bounds[0] * step.d * 1000000n, unit * step.n), ceilDiv(bounds[1] * step.d * 1000000n, unit * step.n)];
      if (steps[1] - steps[0] <= 100000n || tries === 6) { return steps; }
      digits += 12 << tries;
    }
  }
  // A number with roots or π in it lies within half a step of one multiple only, and the exact number says which.
  function roundedSurd(value, step) {
    var near = stepsIn(value, step), count = floorDiv(near[0] + near[1] + 1000000n, 2000000n), half = step.div(2);
    for (var tries = 0; tries < 4; tries++) {
      var at = F(count).mul(step);
      if (value.cmp(at.sub(half)) < 0) { count -= 1n; } else if (value.cmp(at.add(half)) > 0) { count += 1n; } else { return at; }
    }
    throw new Error("Could not round " + value + ".");
  }
  // rounded(Math.log10(6), 0.001) is 0.778 and rounded(F(7, 2)) is 4: the multiple of what it rounds to that is
  // nearest the value, as an exact number, a half going away from zero. A fraction, a root and π round exactly.
  // A decimal the computer worked out carries a small error, so one too near a half to call is refused.
  // rounded(x, 1, "up") is the next whole number above, and rounded(x, 0.25, "down") the multiple of 0.25 below.
  // significant(0.0000000715112, 3) is 0.0000000715 and significant(299792458, 2) is 300000000: the value rounded to
  // that many figures, counted from its first that is not zero. The step is found from the size of the value, and
  // the rounding is rounded()'s, so it is exact and a half goes away from zero.
  function significant(value, figures, way) {
    if (typeof figures !== "number" || !Number.isInteger(figures) || figures < 1 || figures > 40) {
      throw new Error("significant takes how many figures to keep, a whole number from 1: significant(value, 3).");
    }
    if (value instanceof Fn) { value = fnFraction(value); }
    var power;
    if (typeof value === "number") {
      if (!isFinite(value)) { throw new Error(nothingToRound(value)); }
      if (value === 0) { return F(0); }
      var size = Math.abs(value);
      power = Math.floor(Math.log10(size));
      if (Math.pow(10, power) > size) { power -= 1; } else if (Math.pow(10, power + 1) <= size) { power += 1; }
    } else {
      var exact = exactOf(value, "significant");
      if (exact instanceof F && exact.n === 0n) { return F(0); }
      var positive = exact instanceof F ? exact.abs() : exact.sign() < 0 ? exact.neg() : exact;
      power = exact instanceof F ? String(positive.n).length - String(positive.d).length : Math.floor(Math.log10(positive.toNumber()));
      if (!isFinite(power)) { throw new Error("significant: " + value + " is too large or too small to count the figures of."); }
      while (positive.lt(F(10).pow(power))) { power -= 1; }
      while (!positive.lt(F(10).pow(power + 1))) { power += 1; }
    }
    return rounded(value, F(10).pow(power - figures + 1), way);
  }
  function rounded(value, to, way) {
    var step = stepOf(to);
    // A number with a log, e or a sine in it is rounded from its value to 80 places.
    if (value instanceof Fn) { value = fnFraction(value); }
    if (way !== undefined) {
      if (way !== "up" && way !== "down") { throw new Error('rounded takes which way to round as "up" or "down", or nothing for the nearest.'); }
      return wholeSteps(value, step, way === "up", "rounded").mul(step);
    }
    if (value instanceof Surd || value instanceof Exact) { return roundedSurd(value, step); }
    if (typeof value === "number" && !isFinite(value)) { throw new Error(nothingToRound(value)); }
    // A whole number past where plain arithmetic is exact is as much the computer's work as a decimal is.
    var worked = typeof value === "number" && !Number.isSafeInteger(value);
    var count = (worked ? held(value) : f(value)).div(step), size = count.n < 0n ? -count.n : count.n;
    var whole = size / count.d, twice = 2n * (size % count.d);
    if (worked && twice !== count.d) {
      var gap = F(twice > count.d ? twice - count.d : count.d - twice, 2n * count.d);
      if (gap.lt(F(whole + 1n, 1000000000n))) {
        if (Number.isInteger(value)) { throw new Error(tooLarge(value)); }
        var low = F(whole).mul(step), high = F(whole + 1n).mul(step);
        throw new Error(value + " is too near the middle of " + plainly(count.n < 0n ? high.neg() : low) + " and " +
          plainly(count.n < 0n ? low.neg() : high) + " for a decimal the computer worked out to settle. Work it exactly, with F.");
      }
    }
    if (twice >= count.d) { whole += 1n; }
    return F(count.n < 0n ? -whole : whole).mul(step);
  }

  // What a check can use, by name. F, range and sum; P, root and PI for answers with a letter, a root or π in them;
  // log for an exact logarithm and rounded for a decimal rounded as the problem asks;
  // figure, the picture its problem draws, and given, the numbers its problem gives, or null for none. So a problem
  // takes its answer from the numbers it shows, and the two cannot disagree.
  // keep("groups", 3) hands a value worked out on the way to the steps of the solution, which print it at
  // {kept.groups}. known(60) marks a number the problem does not state: a fact it takes as known.
  // record: where what was kept and what was marked as known is written down.
  var NAME = /^[a-z][a-z0-9_]*$/;
  function namesFor(figure, given, record) {
    return {
      F: F, range: range, sum: sum, P: P, root: fnRoot, PI: PI, I: I, Complex: complexOf, log: fnLog, rounded: rounded,
      // Functions of a letter, and numbers with a log or e in them.
      ln: fnLn, exp: fnExp, E: E, abs: fnAbs, pow: fnPow, Integral: Integral, Sigma: Sigma,
      // Angles: exact values, the angle back from one, and every angle that has one.
      sin: fnSin, cos: fnCos, tan: fnTan, sec: fnSec, csc: fnCsc, cot: fnCot, asin: fnAsin, acos: fnAcos, atan: fnAtan,
      degrees: fromDegrees, inDegrees: inDegrees, Every: Every,
      // Answers with a structure, each compared by what it is and not by how it is spelled.
      Point: Point, Vector: Vector, SetOf: SetOf, Interval: Interval, Equation: Equation, Line: Line, Ordered: Ordered,
      Sum: Sum, Product: Product, Difference: Difference, Quotient: Quotient, Power: Power, primes: primes, expanded: expanded,
      Time: Time, Amount: Amount, divide: divide, Ratio: Ratio, Groups: Groups, Matrix: Matrix, Logic: Logic,
      // Standard methods.
      Data: Data, factorial: factorial, choose: choose, arrange: arrange, binomial: binomial,
      normal: normal, tDist: tDist, chiSquare: chiSquare, fDist: fDist,
      floor: floor, ceil: ceil, mod: mod, Math: CheckMath, solve: solve, corners: corners, area: area, greatest: greatest, least: least,
      zero: zero, zeros: zeros, integral: integral, minimum: minimum, maximum: maximum, derivative: derivative,
      limit: limit, asymptotes: asymptotes, holes: holes, nthTerm: nthTerm, sigma: sigma,
      Network: Network, Schedule: Schedule, packed: packed, apportion: apportion, Election: Election, power: power,
      words: words, ordinal: ordinal, number: number, roman: roman, scientific: scientific, show: showFor, tex: texFor,
      // Facts a problem takes as known, which the kit owns, and rounding by figures.
      sides: sides, polygon: polygon, solid: solid, coin: coin, significant: significant,
      figure: figure === undefined ? null : figure, given: given === undefined || given === null ? null : Object.freeze(given),
      keep: function (name, value, form) {
        if (typeof name !== "string" || !NAME.test(name)) { throw new Error('keep takes a name in small letters and a value, as keep("groups", 3).'); }
        var judged = judge(value);
        if (judged.error) { throw new Error('keep("' + name + '", ...): ' + judged.error); }
        if (judged.value instanceof List) { throw new Error('keep("' + name + '", ...) takes one value, not a list.'); }
        var entry = { text: show(judged.value, form), tex: tex(judged.value, form), math: isMath(judged.value) };
        // One number or one expression is written into math as the expression around it is read.
        if (isNumber(judged.value) || judged.value instanceof Complex || judged.value instanceof Poly || judged.value instanceof Rational || judged.value instanceof Factored || judged.value instanceof Fn) { entry.expression = true; }
        if (has(record.kept, name) && record.kept[name].text !== entry.text) {
          throw new Error('keep("' + name + '", ...) is given two values, ' + record.kept[name].text + " and " + entry.text + ". Give each its own name.");
        }
        record.kept[name] = entry;
        return value;
      },
      known: function (value) { record.known.push(String(value)); return value; }
    };
  }

  // Run one check: JavaScript that works the answer out and returns it, with those names to use.
  // This guards against accidents. It is not a security wall.
  function runIn(code, names) {
    var keys = Object.keys(names), value;
    try {
      // The check is a function of its own inside the one that is handed the names. So a check may name something of
      // its own P or sum, with let or const, as it may where the command line and the interpreter run it.
      value = Function.apply(null, keys.concat('"use strict";\nreturn (function () {\n' + code + '\n})();'))
        .apply(null, keys.map(function (key) { return names[key]; }));
    } catch (error) {
      var said = (error && error.message) || String(error);
      // "\xi" and "\upsilon" with one backslash do not read as text at all.
      return { error: /escape sequence/i.test(said) ? said + '. A backslash in a check is written twice: P("\\\\xi").' : said };
    }
    return judge(value);
  }
  // The same, for a check run on its own: figure and given are what its problem has.
  function runCheck(code, figure, given) { return runIn(code, namesFor(figure, given, { kept: {}, known: [] })); }

  // What a check returned, judged as an answer: an exact number, text, math, or a list of them, and nothing else.
  function judge(value) {
    if (Array.isArray(value)) {
      if (!value.length) { return { error: 'The check returned an empty list. For no answer at all, return words, such as "no solution".' }; }
      var items = [];
      for (var i = 0; i < value.length; i++) {
        var one = judge(value[i]);
        if (one.error) { return one; }
        if (one.value instanceof List) { return { error: "A list of answers holds numbers, words or math, not other lists." }; }
        items.push(one.value);
      }
      return { value: items.length === 1 ? items[0] : new List(items) };
    }
    if (value === undefined) { return { error: "The check must end by returning its answer: return ...;" }; }
    if (typeof value === "boolean") { return { error: "The answer must be a number or text, not true or false." }; }
    if (typeof value === "number") {
      if (!Number.isInteger(value)) {
        return { error: "The answer " + value + " is not exact. Use F(top, bottom) for a fraction. For a decimal the problem asks to be rounded, round it: rounded(value, 0.01)." };
      }
      if (!Number.isSafeInteger(value)) { return { error: "The answer " + tooLarge(value) }; }
      return { value: F(value) };
    }
    if (typeof value === "bigint") { return { value: F(value) }; }
    if (value instanceof F) { return { value: value }; }
    if (typeof value === "string") { return { value: value }; }
    // A polynomial with no letter left in it is a plain number.
    if (value instanceof Poly) { return { value: value.letters().length ? value : value.coef(0) }; }
    if (value instanceof Surd || value instanceof Exact || value instanceof Complex || value instanceof Factored || value instanceof List || value instanceof Answer) { return { value: value }; }
    if (value instanceof Numbers) { return { error: "The check returned a set of data. Return one of its measures: data.median(), data.mean()." }; }
    if (value instanceof Curve) { return { error: "The check returned a curve. Return an area under it, rounded: rounded(curve.below(1.5), 0.0001)." }; }
    if (value instanceof Web) { return { error: "The check returned a network. Return something worked out from it: network.tree().weight, network.shortest(\"A\", \"E\").length." }; }
    if (value instanceof Plan) { return { error: "The check returned a schedule. Return something worked out from it: schedule.length(), Ordered(schedule.critical())." }; }
    if (value instanceof Votes) { return { error: "The check returned an election. Return its winner by a method: election.plurality(), election.borda()." }; }
    return { error: "The answer must be a number, text, math, or one of the kinds of answer a check can build, such as Point(1, 2)." };
  }

  // A check's code cut into its pieces: words, numbers, text in quotes and marks. Comments are left out.
  function piecesOf(code) {
    var out = [], i = 0, j, c;
    code = String(code);
    while (i < code.length) {
      c = code[i];
      if (c === "/" && code[i + 1] === "/") { while (i < code.length && code[i] !== "\n") { i++; } continue; }
      if (c === "/" && code[i + 1] === "*") { j = code.indexOf("*/", i + 2); i = j < 0 ? code.length : j + 2; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === "`") {
        // A template's words are text. What stands in ${ } is code like the rest, with its numbers and its work.
        var from = i + 1, filled = 0;
        j = from;
        while (j < code.length && code[j] !== "`") {
          if (code[j] === "\\") { j += 2; continue; }
          if (code[j] !== "$" || code[j + 1] !== "{") { j++; continue; }
          if (j > from) { out.push({ text: code.slice(from, j) }); }
          var deep = 1, end = j + 2;
          while (end < code.length && deep > 0) { deep += code[end] === "{" ? 1 : code[end] === "}" ? -1 : 0; end++; }
          out = out.concat(piecesOf(code.slice(j + 2, deep === 0 ? end - 1 : end)));
          filled += 1;
          j = from = end;
        }
        if (j > from || !filled) { out.push({ text: code.slice(from, j) }); }
        i = j + 1;
        continue;
      }
      if (c === '"' || c === "'") {
        j = i + 1;
        while (j < code.length && code[j] !== c) { j += code[j] === "\\" ? 2 : 1; }
        out.push({ text: code.slice(i + 1, j) });
        i = j + 1;
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        j = i;
        while (j < code.length && /[\w$]/.test(code[j])) { j++; }
        out.push({ word: code.slice(i, j) });
        i = j;
        continue;
      }
      if (/\d/.test(c)) {
        j = i;
        while (j < code.length && /\d/.test(code[j])) { j++; }
        if (code[j] === "." && /\d/.test(code[j + 1] || "")) { j++; while (j < code.length && /\d/.test(code[j])) { j++; } }
        // 1e-12 is one number, a power of ten, and not a 1 and a 12.
        var power = /^[eE][-+]?\d{1,3}(?![\w.])/.exec(code.slice(j, j + 6));
        if (power) { j += power[0].length; }
        out.push({ number: power ? unpowered(code.slice(i, j)) : code.slice(i, j) });
        i = code[j] === "n" ? j + 1 : j;   // 12n is a number too
        continue;
      }
      out.push({ mark: c });
      i++;
    }
    return out;
  }

  // 2.5e3 written out is 2500, and 1e-12 is 0.000000000001.
  function unpowered(token) {
    var cut = token.toLowerCase().split("e"), power = Number(cut[1]), digits = cut[0].split("."), whole = digits[0], after = digits[1] || "";
    if (power >= 0) {
      while (after.length < power) { after += "0"; }
      return whole + after.slice(0, power) + (after.length > power ? "." + after.slice(power) : "");
    }
    while (whole.length <= -power) { whole = "0" + whole; }
    return whole.slice(0, whole.length + power) + "." + whole.slice(whole.length + power) + after;
  }

  // A check has to work the answer out. One that only writes a number or a word down is refused, however it is
  // dressed: behind a comment, in brackets, or handed from one name to another.
  // Something is worked out when the code has an operation in it, reads a part of something (figure.objects), or
  // calls anything other than the names that only wrap what was written.
  var WRAPS = ["F", "P", "known", "Number", "String", "BigInt", "Point", "Vector", "SetOf", "Interval", "Equation", "Ordered", "Sum", "Product",
    "Difference", "Quotient", "Power", "Time", "Amount", "Ratio", "Groups", "Matrix", "Logic"];
  // Words of the language that a bracket can follow without anything being called: return (7); is still 7 written down.
  var NOT_CALLS = ["return", "if", "else", "while", "for", "do", "switch", "case", "typeof", "void", "in", "of", "throw", "var", "let", "const"];
  function onlyRestates(code) {
    var all = piecesOf(code);
    for (var i = 0; i < all.length; i++) {
      var piece = all[i], before = all[i - 1], after = all[i + 1];
      if (piece.word && after && after.mark === "(" && WRAPS.indexOf(piece.word) < 0 && NOT_CALLS.indexOf(piece.word) < 0) {
        // rounded(0.78) and rounded(0.78, 0.01) round nothing: the number was written rounded already.
        var first = (all[i + 2] || {}).mark === "-" ? i + 3 : i + 2, close = (all[first + 1] || {}).mark;
        if (piece.word === "rounded" && all[first] && (all[first].number !== undefined || all[first].text !== undefined) && (close === "," || close === ")")) { continue; }
        return false;
      }
      if (!piece.mark) { continue; }
      if ("+*/%<>!&|^~?.".indexOf(piece.mark) >= 0) { return false; }
      // A minus in front of a number is its sign. Between two things it is a subtraction.
      if (piece.mark === "-" && before && !(before.mark && "([,=:".indexOf(before.mark) >= 0) && before.word !== "return") { return false; }
      if (piece.mark === "[" && before && ((before.word && NOT_CALLS.indexOf(before.word) < 0) || before.mark === ")" || before.mark === "]")) { return false; }
    }
    return true;
  }
  function squash(code) { return String(code).replace(/\s+/g, ""); }

  /* ---------- the numbers a check uses, and the numbers its problem states ---------- */

  // A number as one plain spelling, so that 0.50, .5 and 0.5 are the same number.
  function plain(token) {
    var cut = String(token).split("."), whole = cut[0].replace(/^0+(?=\d)/, "") || "0", after = (cut[1] || "").replace(/0+$/, "");
    return after ? whole + "." + after : whole;
  }
  function noughts(count) { var out = ""; while (out.length < count) { out += "0"; } return out; }
  // A stated number, and what is given with it: the digits of 46 and what each stands for, 40 and 6; and for a
  // decimal such as 0.75, its 75.
  function state(set, token) {
    var cut = token.split("."), whole = cut[0], after = cut[1] || "", i;
    set[plain(token)] = true;
    if (after) { set[plain(whole)] = true; set[plain(after)] = true; set[plain(whole + after)] = true; }
    for (i = 0; i < whole.length; i++) { set[whole[i]] = true; set[plain(whole[i] + noughts(whole.length - 1 - i))] = true; }
    for (i = 0; i < after.length; i++) { set[after[i]] = true; }
  }
  // The numbers written in some text: 34,206 is one number, and .75 is 0.75.
  function numbersIn(text) {
    return (String(text).replace(/(\d),(?=\d{3}(?!\d))/g, "$1").match(/\d+(?:\.\d+)?|\.\d+/g) || [])
      .map(function (token) { return token[0] === "." ? "0" + token : token; });
  }
  function readsAsNumber(text) { try { return readNumber(text) !== null; } catch (error) { return false; } }
  // Numbers set in type the way a book sets them: x³ states a 3, 2½ is 2 1/2, and 12 500 with a thin space is 12500.
  var RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  var HALVES = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6",
    "⅚": "5/6", "⅐": "1/7", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8", "⅑": "1/9", "⅒": "1/10" };
  function setPlain(text) {
    return String(text)
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (run) { return "^" + run.split("").map(function (c) { return RAISED.indexOf(c); }).join("") + " "; })
      .replace(/(\d*)([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])/g, function (all, whole, part) { return (whole ? whole + " " : "") + HALVES[part] + " "; })
      .replace(/(\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, "$1");
  }
  function stateAll(set, text) {
    text = setPlain(text);
    numbersIn(text).forEach(function (token) { state(set, token); });
    // 12 500 with a plain space may be one number or two, so it states both.
    text.replace(/(^|[^\d.,])(\d{1,3}(?: \d{3})+)(?![\d])/g, function (all, lead, digits) { state(set, digits.replace(/ /g, "")); return all; });
    statePercents(set, text);
  }
  // A percent states its decimal, and what something grows or shrinks by at that rate: 4.5% states 0.045, 1.045 and
  // 0.955, so a check that multiplies by 1.045 is working from the problem's number.
  function statePercents(set, text) {
    String(text).replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d+(?:\.\d+)?|\.\d+)\s*(?:\\?%|percent\b|per cent\b|por ciento\b|por cento\b)/gi, function (all, digits) {
      try {
        var rate = F(digits[0] === "." ? "0" + digits : digits).div(100);
        [rate, F(1).add(rate), F(1).sub(rate)].forEach(function (x) { if (x.n > 0n) { set[plain(decimalText(x))] = true; } });
      } catch (error) { /* a rate with too many places to write out states only itself */ }
      return all;
    });
  }
  // Numbers written as words, in the two languages the kit ships: "Four of the ten strips" states 4 and 10.
  var SAID = {
    en: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
      thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
      fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, half: 2, halves: 2, twice: 2, double: 2,
      pair: 2, triple: 3, cube: 3, cubed: 3, cubic: 3, dozen: 12, first: 1, second: 2, third: 3, thirds: 3, fourth: 4, fourths: 4, quarter: 4, quarters: 4, fifth: 5,
      fifths: 5, sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10 },
    es: { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11,
      doce: 12, trece: 13, catorce: 14, quince: 15, "dieciséis": 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
      treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, mil: 1000,
      mitad: 2, medio: 2, media: 2, doble: 2, par: 2, triple: 3, cubo: 3, "cúbica": 3, "cúbico": 3, docena: 12, primero: 1, primer: 1, primera: 1, segundo: 2, segunda: 2,
      tercero: 3, tercer: 3, tercera: 3, tercio: 3, tercios: 3, cuarto: 4, cuartos: 4, quinto: 5, quintos: 5, sexto: 6, sextos: 6,
      "séptimo": 7, "séptimos": 7, octavo: 8, octavos: 8, noveno: 9, novenos: 9, "décimo": 10, "décimos": 10 }
  };
  // The name of a shape states the number in it: a pentagon has five angles and an octahedron eight faces. Each
  // row is the number, the names in English and the names in Spanish.
  [[3, "triangle triangles triangular", "triángulo triángulos triangular triangulares"],
    [4, "quadrilateral quadrilaterals tetrahedron tetrahedrons tetrahedra", "cuadrilátero cuadriláteros tetraedro tetraedros"],
    [5, "pentagon pentagons pentagonal", "pentágono pentágonos pentagonal pentagonales"],
    [6, "hexagon hexagons hexagonal", "hexágono hexágonos hexagonal hexagonales"],
    [7, "heptagon heptagons heptagonal", "heptágono heptágonos heptagonal heptagonales"],
    [8, "octagon octagons octagonal octahedron octahedrons octahedra", "octágono octágonos octógono octógonos octagonal octagonales octaedro octaedros"],
    [9, "nonagon nonagons", "nonágono nonágonos eneágono eneágonos"],
    [10, "decagon decagons", "decágono decágonos"],
    [11, "hendecagon hendecagons", "endecágono endecágonos"],
    [12, "dodecagon dodecagons dodecahedron dodecahedrons dodecahedra", "dodecágono dodecágonos dodecaedro dodecaedros"],
    [20, "icosahedron icosahedrons icosahedra", "icosaedro icosaedros"]].forEach(function (row) {
    row[1].split(" ").forEach(function (name) { SAID.en[name] = row[0]; });
    row[2].split(" ").forEach(function (name) { SAID.es[name] = row[0]; });
  });
  // Fraction words past tenths: twelfths, twentieths, hundredths; doceavos, veinteavos, centésimos.
  ["eleven", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"].forEach(function (word) {
    SAID.en[word + "th"] = SAID.en[word + "ths"] = SAID.en[word];
  });
  ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"].forEach(function (word) {
    SAID.en[word.slice(0, -1) + "ieth"] = SAID.en[word.slice(0, -1) + "ieths"] = SAID.en[word];
  });
  SAID.en.twelfth = SAID.en.twelfths = 12;
  SAID.en.hundredth = SAID.en.hundredths = 100;
  SAID.en.thousandth = SAID.en.thousandths = 1000;
  SAID.en.million = SAID.en.millionth = SAID.en.millionths = 1000000;
  [["onceavo", 11], ["doceavo", 12], ["treceavo", 13], ["catorceavo", 14], ["quinceavo", 15], ["dieciseisavo", 16], ["diecisieteavo", 17], ["dieciochoavo", 18],
    ["diecinueveavo", 19], ["veinteavo", 20], ["veintavo", 20], ["treintavo", 30], ["cuarentavo", 40], ["cincuentavo", 50], ["centésimo", 100], ["centésima", 100],
    ["milésimo", 1000], ["milésima", 1000], ["millonésimo", 1000000], ["millonésima", 1000000]].forEach(function (pair) {
    SAID.es[pair[0]] = SAID.es[pair[0] + "s"] = pair[1];
  });
  // Spanish says 16 to 29 in one word, and each hundred in one word.
  ["dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete",
    "veintiocho", "veintinueve"].forEach(function (word, i) { SAID.es[word] = 16 + i; });
  SAID.es.dieciseis = 16;
  SAID.es["veintiún"] = SAID.es.veintiuna = 21;
  ["doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"].forEach(function (word, i) {
    SAID.es[word] = SAID.es[word.replace(/os$/, "as")] = (i + 2) * 100;
  });
  SAID.es["millón"] = SAID.es.millones = 1000000;
  // The words that count, which can be said one after another to make one number, and the words that multiply.
  var COUNTING = { en: {}, es: {} }, TIMES = { en: { hundred: 100, thousand: 1000, million: 1000000 }, es: { mil: 1000, "millón": 1000000, millones: 1000000 } };
  ("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen " +
    "twenty thirty forty fifty sixty seventy eighty ninety").split(" ").forEach(function (word) { COUNTING.en[word] = SAID.en[word]; });
  ("un uno una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis dieciseis diecisiete dieciocho diecinueve veinte " +
    "veintiuno veintiún veintiuna veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve treinta cuarenta cincuenta sesenta " +
    "setenta ochenta noventa cien ciento doscientos doscientas trescientos trescientas cuatrocientos cuatrocientas quinientos quinientas seiscientos seiscientas " +
    "setecientos setecientas ochocientos ochocientas novecientos novecientas").split(" ").forEach(function (word) {
    if (has(SAID.es, word)) { COUNTING.es[word] = SAID.es[word]; }
  });
  // "one hundred twenty" is 120 and "dos mil quinientos" is 2500. A word that cannot go on with the number before
  // it starts another: "two three-digit numbers" is a 2 and a 3.
  function stateRuns(set, words, language) {
    var counting = COUNTING[language], times = TIMES[language], total = 0, now = 0, room = 1000, last = Infinity, parts = 0;
    function close() {
      if (parts > 1) { state(set, String(total + now)); }
      total = 0; now = 0; room = 1000; last = Infinity; parts = 0;
    }
    function take(word) {
      if (language === "en" && word === "hundred") {
        if (now > 9 || room === 100) { return false; }
        now = (now || 1) * 100; room = 100; return true;
      }
      if (has(times, word)) {
        if (times[word] >= last) { return false; }
        total += (now || 1) * times[word]; now = 0; room = 1000; last = times[word]; return true;
      }
      var value = counting[word];
      if (value >= room) { return false; }
      now += value;
      room = value >= 100 ? 100 : value >= 20 && value % 10 === 0 ? 10 : 1;
      return true;
    }
    words.forEach(function (word, i) {
      var counts = has(counting, word) || has(times, word) || (language === "en" && word === "hundred");
      if (!counts) {
        // "one hundred and twenty", "treinta y cinco": the word between goes with the number.
        var next = words[i + 1];
        if (parts && (word === "and" || word === "y") && (has(counting, next) || has(times, next))) { return; }
        close();
        return;
      }
      if (!take(word)) { close(); take(word); }
      parts += 1;
    });
    close();
  }
  function stateWords(set, text, language, own) {
    var said = SAID[language] || {}, words = String(text).toLowerCase().split(/[^\p{L}\p{M}]+/u);
    words.forEach(function (word, i) {
      if (!has(said, word)) { return; }
      state(set, String(said[word]));
      // "twenty-five" and "treinta y cinco": the tens and the ones together.
      var next = words[i + 1] === "y" ? words[i + 2] : words[i + 1];
      if (said[word] >= 20 && said[word] < 100 && has(said, next) && said[next] < 10) { state(set, String(said[word] + said[next])); }
    });
    if (COUNTING[language]) { stateRuns(set, words, language); }
    // A pack in another language gives its own number words, one word or several: "três" = 3, "vinte e cinco" = 25.
    var line = " " + words.join(" ") + " ";
    Object.keys(own || {}).forEach(function (phrase) {
      if (line.indexOf(" " + String(phrase).toLowerCase().split(/[^\p{L}\p{M}]+/u).join(" ").trim() + " ") >= 0) { state(set, String(own[phrase])); }
    });
  }
  // Every number a problem states: in its text, in a solution it shows on the sheet, in its picture and in its given.
  function statedIn(problem) {
    var set = {};
    ["text"].concat(problem.example ? [] : ["steps"]).forEach(function (field) {
      var table = problem[field];
      if (!table || typeof table !== "object") { return; }
      Object.keys(table).forEach(function (language) {
        [].concat(table[language]).forEach(function (line) { stateAll(set, line); stateWords(set, line, language, (problem.said || {})[language]); });
      });
    });
    if (problem.figure) { stateAll(set, JSON.stringify(problem.figure)); }
    Object.keys(problem.given || {}).forEach(function (name) { [].concat(problem.given[name]).forEach(function (one) { stateAll(set, one); }); });
    return set;
  }
  // The numbers a check writes that its problem does not state. 0, 1, 2 and the powers of ten, 1000 as much as 0.01,
  // belong to counting itself.
  // A place in a list, as in row[3], is not a number of the problem, and neither is one the check marks with known().
  var WRITTEN_NUMBER = /^-?(\d+|\d+\/\d+|\d+ \d+\/\d+|\d+\.\d+)$/;
  var LINED = ["Network", "Schedule", "Election"];
  function unstated(code, stated) {
    var all = piecesOf(code), out = [];
    var taken = {};
    function weigh(token) {
      var number = plain(token);
      if (!stated[number] && !taken[number] && !/^(0|1|2|10+|0\.0*1)$/.test(number) && out.indexOf(number) < 0) { out.push(number); }
    }
    // What is written inside the brackets of known( ) is marked as known, however deep: known(F(4, 3)).
    // And what is written inside the brackets of Network( ), Schedule( ) or Election( ) is lines of words and numbers.
    var marked = [], lined = [], deep = 0, until = [], lines = [];
    all.forEach(function (piece, i) {
      if (piece.mark === "(") {
        deep += 1;
        if ((all[i - 1] || {}).word === "known") { until.push(deep); }
        if (LINED.indexOf((all[i - 1] || {}).word) >= 0) { lines.push(deep); }
      }
      marked.push(until.length > 0);
      lined.push(lines.length > 0);
      if (piece.mark === ")") {
        if (until[until.length - 1] === deep) { until.pop(); }
        if (lines[lines.length - 1] === deep) { lines.pop(); }
        deep -= 1;
      }
    });
    // A fact marked as known once is known wherever the check writes it again: known(60), and a later 60.
    all.forEach(function (piece, i) {
      if (!marked[i]) { return; }
      if (piece.number !== undefined) { taken[plain(piece.number)] = true; }
      if (piece.text !== undefined) { numbersIn(piece.text).forEach(function (token) { taken[plain(token)] = true; }); }
    });
    // range(1, 7) is the numbers 1 to 6: it stops before its end. So the end is taken as stated where the number
    // before it is, and with a step below zero the number after it.
    var ends = {};
    all.forEach(function (piece, i) {
      if (piece.word !== "range" || (all[i + 1] || {}).mark !== "(") { return; }
      var inside = [[]], level = 0;
      for (var j = i + 1; j < all.length; j++) {
        var mark = all[j].mark;
        if (mark && "([{".indexOf(mark) >= 0) { level += 1; if (level === 1) { continue; } }
        if (mark && ")]}".indexOf(mark) >= 0) { level -= 1; if (level === 0) { break; } }
        if (mark === "," && level === 1) { inside.push([]); continue; }
        inside[inside.length - 1].push(j);
      }
      var end = inside.length > 1 ? inside[1] : inside[0], step = inside[2] || [];
      if (end.length === 1 && /^\d{1,15}$/.test(all[end[0]].number || "")) { ends[end[0]] = (all[step[0]] || {}).mark === "-" ? 1 : -1; }
    });
    all.forEach(function (piece, i) {
      var before = all[i - 1] || {}, after = all[i + 1] || {};
      // A time written in quotes states its hour and its minutes: "11:35 a.m.".
      var clock = piece.text !== undefined && readClock(piece.text) !== null;
      // And a number in a line a check hands to Network, Schedule or Election is one the check writes: "AB 4" writes 4.
      var among = lined[i] && piece.text !== undefined && !clock && !readsAsNumber(piece.text) ? piecesIn(piece.text).filter(function (word) { return WRITTEN_NUMBER.test(word); }) : [];
      if (among.length && !marked[i]) { among.forEach(function (word) { numbersIn(word).forEach(weigh); }); return; }
      if (piece.number === undefined && !(piece.text !== undefined && (readsAsNumber(piece.text) || clock))) { return; }
      if (marked[i]) { return; }
      if (piece.number !== undefined) {
        var opener = all[i - 2] || {};
        if (before.mark === "[" && after.mark === "]" && (opener.word || opener.mark === ")" || opener.mark === "]")) { return; }
        if (ends[i] && stated[String(Number(piece.number) + ends[i])]) { return; }
        weigh(piece.number);
        return;
      }
      numbersIn(piece.text).forEach(weigh);
    });
    return out;
  }

  // Where the key's picture differs from the worksheet's in one place, or has one thing more, that place: what the
  // worksheet has there (nothing, for one thing more) and what the key has. Null when they differ in any other way.
  function oneChange(sheet, key) {
    var found = [];
    function walk(a, b) {
      if (found.length > 1) { return; }
      if (Array.isArray(a) && Array.isArray(b) && b.length === a.length + 1) {
        var at = 0;
        while (at < a.length && JSON.stringify(a[at]) === JSON.stringify(b[at])) { at++; }
        if (JSON.stringify(a.slice(at)) === JSON.stringify(b.slice(at + 1))) { found.push({ from: undefined, to: b[at] }); } else { found.push({}, {}); }
      } else if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
        a.forEach(function (item, i) { walk(item, b[i]); });
      } else if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b) &&
          Object.keys(a).sort().join() === Object.keys(b).sort().join()) {
        Object.keys(a).forEach(function (name) { walk(a[name], b[name]); });
      } else if (JSON.stringify(a) !== JSON.stringify(b)) {
        found.push({ from: a, to: b });
      }
    }
    walk(sheet, key);
    return found.length === 1 ? found[0] : null;
  }
  // A number in a picture, exactly: 25, "3/4" or "0.25". Anything else, a label or a place measured for the drawing, is not one.
  function pictured(value) {
    if (typeof value === "number") { return Number.isInteger(value) ? F(value) : null; }
    if (typeof value !== "string" || !WRITTEN_NUMBER.test(value.trim())) { return null; }
    try { return f(value.trim()); } catch (error) { return null; }
  }
  // A number someone typed on the key's picture, where the worksheet's has another or none, was checked by nothing
  // unless it is the answer, the answer added to what was there, a number the problem states, or a value the check kept.
  function typedOnKey(problem, stated, kept) {
    if (!problem.figure || !problem.key_figure) { return ""; }
    var change = oneChange(problem.figure, problem.key_figure), drawn = change && pictured(change.to);
    if (!drawn) { return ""; }
    var was = pictured(change.from), answer = stated instanceof F ? stated : null;
    var isKept = Object.keys(kept || {}).some(function (name) {
      try { var value = parseAnswer(kept[name].text); return value instanceof F && value.eq(drawn); } catch (error) { return false; }
    });
    if ((answer && (answer.eq(drawn) || (was && was.add(answer).eq(drawn)))) || isKept || unstated(JSON.stringify(String(change.to)), statedIn(problem)).length === 0) { return ""; }
    return "key_figure has " + change.to + (change.from === undefined ? "" : " where the worksheet's picture has " + change.from) +
      ". It is not the answer, " + problem.answer + ", and the problem does not state it, so nothing checked it. To draw the answer " +
      'there, write "{}". For a number worked out on the way, keep it in the check: keep("name", value).';
  }

  /* ---------- whether a stated answer and a worked one are the same ---------- */

  // LaTeX with the differences that change nothing taken out: spaces, \dfrac for \frac, x^{2} for x^2.
  // And the signs that have two names: \geq is \ge, \rightarrow is \to, \cdot is \times.
  var SAME_SIGN = { geq: "ge", leq: "le", neq: "ne", rightarrow: "to", neg: "lnot", wedge: "land", vee: "lor", cdot: "times", emptyset: "varnothing", lbrace: "{", rbrace: "}" };
  function texKey(text) {
    return String(text).replace(/\\[dt]frac/g, "\\frac").replace(/\\left(?![A-Za-z])|\\right(?![A-Za-z])/g, "")
      .replace(/\\([A-Za-z]+)/g, function (all, name) { return has(SAME_SIGN, name) ? "\\" + SAME_SIGN[name] : all; })
      .replace(/([\^_])\{(.)\}/g, "$1$2").replace(/\s+/g, "");
  }
  // The same for math a person typed with plain marks in it: x >= 1/2 is x \ge \frac{1}{2}.
  function mathKey(text) { return texKey(mathText(text)); }
  // Factors can be written in any order: (x - 3)(x - 2) is (x - 2)(x - 3). What stands in front of the first bracket
  // stays in front, and the brackets after it, each with its power, are put in one order.
  function factorKey(text) {
    var key = texKey(text), open = key.indexOf("("), groups = [], deep = 0, from = open;
    if (open < 0) { return key; }
    for (var i = open; i < key.length; i++) {
      if (key[i] === "(") { if (deep === 0) { from = i; } deep += 1; continue; }
      if (key[i] !== ")") { if (deep === 0) { return key; } continue; }
      deep -= 1;
      if (deep === 0) {
        var power = /^\^(\d|\{\d+\})/.exec(key.slice(i + 1));
        i += power ? power[0].length : 0;
        groups.push(key.slice(from, i + 1));
      }
    }
    return deep === 0 ? key.slice(0, open) + groups.sort().join("") : key;
  }
  // A stated number with roots or π in it, read as a tree, is written out when nothing in it is left to do. It is
  // a sum of unlike terms. A term is a number, π or a power of π, and roots, each once: 3\pi\sqrt{34}. A fraction
  // has such sums above and below, in lowest terms, with no root of a number below: \frac{\sqrt{6} + \sqrt{2}}{4},
  // \frac{5}{\pi}. A root has nothing left to take out and is of the lowest kind that will do, so \sqrt{12},
  // \sqrt[3]{54}, \sqrt[4]{4} and \sqrt{3 + 2\sqrt{2}} are not written out. A whole number to a fraction power,
  // 5^{3/4}, stands for the root.
  function oneRoot(node, index) {
    var value = wideOf(constantOf(node)), terms = sumTerms(value.above);
    if (!isOne(value.below) || terms.length !== 1 || !terms[0][0].eq(1)) { return false; }
    // Nothing whole comes out of it, as π does from \sqrt{3\pi^2}.
    if (terms[0][1].some(function (x) { return x.power.ge(1) || x.power.le(-1); })) { return false; }
    return terms[0][1].reduce(function (all, x) { return lcm(all, x.power.d); }, 1n) === BigInt(index);
  }
  function fractionWrittenOut(node) {
    if (!sumWrittenOut(node.a) || !sumWrittenOut(node.b)) { return false; }
    var top = wideOf(constantOf(node.a)), bottom = wideOf(constantOf(node.b));
    if (!isOne(top.below) || !isOne(bottom.below)) { return false; }
    var all = sumTerms(top.above).concat(sumTerms(bottom.above)), shared = 0n, least = null, whole = true;
    all.forEach(function (term) {
      var pi = term[1].filter(function (x) { return x.base === "π"; })[0], power = pi ? pi.power : F(0);
      whole = whole && term[0].d === 1n;
      shared = gcd(shared, term[0].n);
      least = least === null || power.lt(least) ? power : least;
    });
    var rooted = sumTerms(bottom.above).some(function (term) { return term[1].some(function (x) { return x.base !== "π"; }); });
    // A whole π in every term above and below would cancel. Half a one, as in \frac{5\sqrt{2\pi}}{\pi}, is left.
    return whole && shared === 1n && least.lt(1) && !rooted;
  }
  function termWrittenOut(node) {
    var parts = [], numbers = 0, pis = 0, fractions = 0, kinds = {}, fine = true;
    (function factors(node) {
      if (node.t === "*") { factors(node.a); factors(node.b); } else if (node.t === "neg") { factors(node.a); } else { parts.push(node); }
    })(node);
    parts.forEach(function (part) {
      if (part.t === "num") {
        numbers += 1;
        fine = fine && !(parts.length > 1 && (part.v.eq(1) || part.v.eq(-1)));
      } else if (part.t === "pi" || (part.t === "^" && part.a.t === "pi" && wholeNode(part.b, 2n))) {
        pis += 1;
      } else if (part.t === "sqrt") {
        // Two roots of numbers of one kind are one root, √2 √3 being √6. Roots of sums stand side by side.
        var index = part.n || 2, ofSum = addedIn(part.a, []).length > 1;
        fine = fine && !(kinds[index] && !ofSum) && sumWrittenOut(part.a) && oneRoot(part, index);
        kinds[index] = kinds[index] || !ofSum;
      } else if (part.t === "^" && part.a.t === "sqrt" && wholeNode(part.b, 2n) && part.b.v.n < BigInt(part.a.n || 2)) {
        // A root of a sum to a power less than its own: the cube root of 3 + π, squared.
        fine = fine && addedIn(part.a.a, []).length > 1 && sumWrittenOut(part.a.a) && oneRoot(part.a, part.a.n || 2);
      } else if (part.t === "^" && wholeNode(part.a, 2n) && part.b.t === "num" && part.b.v.d !== 1n && !part.b.decimal) {
        fine = fine && !(constantOf(part) instanceof F);
      } else if (part.t === "/") {
        fractions += 1;
        fine = fine && fractionWrittenOut(part);
      } else if (part.t === "+" || part.t === "-") {
        fine = fine && sumWrittenOut(part);
      } else {
        fine = false;
      }
    });
    return fine && numbers <= 1 && pis <= 1 && fractions <= 1 && !(fractions && numbers);
  }
  function sumWrittenOut(node) {
    var terms = addedIn(node, []);
    if (!terms.every(termWrittenOut)) { return false; }
    if (terms.length === 1) { return true; }
    // Like terms are combined: no term is zero, and the terms stated hold between them just as many as the number
    // has, so nothing in one is left to go with something in another. A term with π under it is taken as it stands.
    var sizes = terms.map(function (term) { var value = wideOf(constantOf(term)); return isOne(value.below) ? sumTerms(value.above).length : null; });
    if (sizes.indexOf(0) >= 0) { return false; }
    if (sizes.indexOf(null) >= 0) { return true; }
    return sumTerms(wideOf(constantOf(node)).above).length === sizes.reduce(function (all, size) { return all + size; }, 0);
  }
  // A stated number is the one a check worked out when nothing is left between them, which is exact, and it is
  // written out. The terms may come in any order and a fraction may stand in front or over all: 16\pi + 64,
  // \frac{25}{4}\pi, \frac{\sqrt{5} - 1}{2}.
  function sameNumber(text, worked) {
    try {
      var tree = readMath(text), gap = wideOf(constantOf(tree)).sub(worked);
      return gap instanceof F && gap.n === 0n && sumWrittenOut(tree);
    } catch (error) {
      return false;
    }
  }
  // A stated complex number is the one a check worked out when nothing is left between them, and it is written
  // out: 3 + 2i, \frac{1}{2} + \frac{5}{2}i, \frac{-1 + i\sqrt{3}}{2}, 2i\sqrt{3}. i is a factor of a term, once, and
  // is not under a root, raised to a power or below a fraction. With that so, what is left to ask is what is asked
  // of a real number, with i taken as one more thing that is not a fraction: a root of π that nothing else uses
  // stands in for it, and the number is judged as that real number would be.
  function letterInPlace(node, name, may) {
    if (node.t === "sym") { return may && node.v === name; }
    if (node.t === "num" || node.t === "pi") { return true; }
    if (node.t === "neg") { return letterInPlace(node.a, name, may); }
    if (node.t === "+" || node.t === "-" || node.t === "*") { return letterInPlace(node.a, name, may) && letterInPlace(node.b, name, may); }
    if (node.t === "/") { return letterInPlace(node.a, name, may) && letterInPlace(node.b, name, false); }
    if (node.t === "sqrt") { return letterInPlace(node.a, name, false); }
    if (node.t === "^") { return letterInPlace(node.a, name, false) && letterInPlace(node.b, name, false); }
    return false;
  }
  function withoutLetter(node) {
    if (node.t === "sym") { return { t: "sqrt", n: 59, a: { t: "pi" } }; }
    if (node.t === "num" || node.t === "pi") { return node; }
    var out = { t: node.t, a: withoutLetter(node.a) };
    if (node.b) { out.b = withoutLetter(node.b); }
    if (node.n) { out.n = node.n; }
    return out;
  }
  function sameComplex(text, worked) {
    try {
      var tree = readMath(text);
      return isZero(constantOf(tree, true).sub(worked)) && letterInPlace(tree, "i", true) && sumWrittenOut(withoutLetter(tree));
    } catch (error) {
      return false;
    }
  }
  // form: the form the problem prints its answer in, which says how a brace or a word in it is to be read.
  function sameOne(text, worked, form) {
    // An answer with a structure reads the stated one in any of the usual ways of writing it.
    if (worked instanceof Answer) { return worked.matches(text, form); }
    // A number with roots or π in it is told by its value, and has to be written out.
    if (worked instanceof Surd || worked instanceof Exact) { return sameNumber(text, worked); }
    if (worked instanceof Complex) { return sameComplex(text, worked); }
    // Math is compared as it is written: the check writes it one way only, simplified, so that is the form the key prints.
    if (worked instanceof Factored) { return factorKey(text) === factorKey(worked.tex()) || factorKey(mathText(text)) === factorKey(worked.tex()) || sameFactored(text, worked); }
    // A polynomial is told by its value, and has to be written out: its terms in any order, like terms combined.
    if (worked instanceof Poly) { return texKey(text) === texKey(worked.tex()) || mathKey(text) === texKey(worked.tex()) || samePoly(text, worked); }
    if (isMath(worked)) { return texKey(text) === texKey(worked.tex()) || mathKey(text) === texKey(worked.tex()); }
    // What a check hands back as text is text, and is the same as the stated answer only when it reads the same. It
    // is never read as a number: a date written 6/12 is not the fraction 1/2, and is not the date 1/2 either.
    // Text that is math is the same however its signs are spelled and spaced: \geq for \ge, 2^{5} for 2^5.
    if (typeof worked === "string") { return asRead(text) === asRead(worked) || (form === "math" && mathKey(text) === mathKey(worked)); }
    // A number is the same number however it is written: 0.5, 1/2, 50% and \frac{1}{2}.
    var stated = readValue(text);
    return stated !== null && worked instanceof F && stated.eq(worked);
  }
  // Text with the differences that change nothing taken out: capitals, how much room the words and the signs have,
  // which minus sign was typed, and how a.m. and p.m. are dotted. So 300+20+5 is 300 + 20 + 5, 7,12,15 is 7, 12, 15,
  // 8 − 3 = 5 is 8 - 3 = 5 and 7:45 AM is 7:45 a.m. Words keep their spelling, and digits their places: 1 000 is
  // not 1000 here.
  function asRead(text) {
    return String(text).trim().toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/[\u00a0\u2009\u202f]/g, " ")
      .replace(/(\d)\s*([ap])\.?\s?m\b\.?/g, "$1 $2m").replace(/\s*([-+=,;:×÷*\/<>()])\s*/g, "$1").replace(/\s+/g, " ");
  }
  // text: the answer as the pack states it. A list of answers matches in any order.
  function same(text, worked, form) {
    text = String(text);
    if (!(worked instanceof List)) { return sameOne(text, worked, form); }
    return sameItems(text.trim(), worked.items, false, form);
  }

  function checkProblem(problem, run) {
    // An open problem asks for an explanation or a drawing. It states no answer, so there is nothing to work out.
    if (problem.open) { return { id: problem.id, ok: true, open: true, notes: [] }; }
    run = run || runIn;
    function copy(value) { return value === undefined || value === null ? null : JSON.parse(JSON.stringify(value)); }
    // Each run gets its own copy of the picture and of the given numbers, so no check can change what the sheet prints.
    function go(code) {
      var record = { kept: {}, known: [] };
      // The check reads the picture as the sheet prints it, with the given numbers written in.
      var result = run(code, namesFor(fillFigure(problem.figure, { given: problem.given }), copy(problem.given), record));
      return { error: result.error, value: result.value, kept: record.kept, known: record.known };
    }
    var notes = [], doubts = [], known = [], kept = null, stated;
    function note(text) { if (notes.indexOf(text) < 0) { notes.push(text); } }
    var form, printable = true;
    // A value in the form the problem prints its answer in, where it fits that form: 25.4, and not 127/5.
    function said(value) { try { return show(value, decimalsFor(value, problem) || form); } catch (error) { return String(value); } }
    try { form = formOf(problem); stated = statedOf(problem).value; } catch (error) { return { id: problem.id, ok: false, notes: [error.message] }; }
    try { show(stated, form); } catch (error) { printable = false; note(error.message); }
    // A percent is held as a fraction of the whole and money in dollars, so a bare number shown as either can print a
    // hundred times what its writer meant: 40 shown as a percent is 4000%. The pack says such an answer with its
    // sign, and then what it states is what the key prints.
    if (printable && stated instanceof F && (problem.show_as === "percent" || problem.show_as === "money") && readNumber(problem.answer).form !== problem.show_as) {
      note("The answer " + String(problem.answer).trim() + ' with show_as = "' + problem.show_as + '" prints as ' + show(stated, problem.show_as) +
        (problem.show_as === "percent"
          ? '. State a percent the way the key prints it, with its sign: answer = "' + show(stated, "percent") + '". A check returns a percent as a fraction of the whole: F(40, 100) for 40%.'
          : '. State money the way the key prints it, with its sign: answer = "' + show(stated, "money") + '". A check returns money in dollars: F(350, 100) for $3.50.'));
    }
    if (problem.level === "challenge" && !problem.cross_check) {
      note("A challenge problem needs a cross_check: a second, different way of working the answer out.");
    }
    if (problem.cross_check && squash(problem.cross_check) === squash(problem.check)) {
      note("cross_check repeats check. It has to reach the answer a different way.");
    }
    ["check", "cross_check", "trap"].forEach(function (name) {
      if (!problem[name]) { return; }
      // Where a page cannot run code itself, an interpreter runs the checks, and it loses a return or a break that
      // passes through a finally. So a check is written without one, and comes out the same in every place.
      if (piecesOf(problem[name]).some(function (piece) { return piece.word === "finally"; })) {
        note(name + " uses finally. The interpreter that runs checks where a page cannot run code itself loses a return or a break that " +
          "passes through one, so the page could work out another value. Write " + name + " without finally.");
      }
      // sort() with nothing in its brackets puts numbers in the order of their spelling: 105 before 64.
      piecesOf(problem[name]).forEach(function (piece, i, all) {
        if (piece.word === "sort" && (all[i - 1] || {}).mark === "." && (all[i + 1] || {}).mark === "(" && (all[i + 2] || {}).mark === ")") {
          note(name + " calls sort() with nothing in its brackets, which orders numbers as words: 105 comes before 64. Use Data(list).sorted(), " +
            "or say how to compare: list.sort(function (a, b) { return a - b; }).");
        }
      });
      // given.eggs has to be a number the problem gives.
      piecesOf(problem[name]).forEach(function (piece, i, all) {
        if (piece.word === "given" && (all[i + 1] || {}).mark === "." && (all[i + 2] || {}).word && !has(problem.given, all[i + 2].word)) {
          note(name + " reads given." + all[i + 2].word + ", and the problem's given has no " + all[i + 2].word + ".");
        }
      });
    });
    ["check", "cross_check"].forEach(function (name) {
      if (!problem[name]) { return; }
      if (onlyRestates(problem[name]) && !restated(problem, name)) {
        note(name + " only writes the answer down. It has to work the answer out from the numbers in the problem." +
          (piecesOf(problem[name]).some(function (piece) { return piece.word === "known"; })
            ? ' A fact the kit knows is looked up, and so is checked: sides("hexagon"), solid("cube").faces, coin("dime"), Amount(1, "week").to("days").' : ""));
        return;
      }
      var result = go(problem[name]);
      if (result.error) { note(name + " could not be used. " + result.error); return; }
      var worked = revive(result.value), built = worked instanceof Answer || (worked instanceof List && worked.items.some(function (item) { return item instanceof Answer; }));
      if (!same(problem.answer, worked, form)) {
        // Against text, the stated answer is quoted as the pack wrote it, since that is what was compared.
        // "x = 5" stated against a 5 worked out: the same value, and what the key would print is the 5 alone.
        var lettered = /^\s*(\\?[A-Za-z]+|[\u03b1-\u03c9])\s*=\s*(\S.*)$/.exec(String(problem.answer)), alike = false;
        try { alike = !!lettered && !built && typeof worked !== "string" && !(worked instanceof List) && same(lettered[2], worked, form); } catch (error) { alike = false; }
        note("The pack states " + (typeof worked === "string" || built ? String(problem.answer).trim() : said(stated)) + " but " + name + " gives " + said(worked).replace(/\.$/, "") + "." +
          (alike ? " The value is the same. For the key to print the letter with it, " + name + ' returns Equation(P("' + lettered[1].replace(/\\/g, "\\\\") + '"), value). ' +
            'For the number alone, state answer = "' + lettered[2].trim() + '".' : "") +
          (built && form === "math" && /(^|[^\\])\{[^{}]*,/.test(String(problem.answer)) ? " In math a brace that prints is written \\{ and \\}." : ""));
      } else if (built) {
        // The key prints such an answer as the pack states it. Stated in LaTeX, it has to be typeset to be read.
        if (problem.show_as !== "math" && problem.show_as !== "text" && /[\\^_]/.test(String(problem.answer))) {
          note("The answer " + String(problem.answer).trim() + ' is written in LaTeX. Add show_as = "math", so the key typesets it.');
        }
      } else if (isMath(worked) && problem.show_as !== "math") {
        note("The answer " + worked + ' is math, with a letter, a root or π in it. Add show_as = "math", so the key typesets it.');
      } else if (typeof worked === "string" && stated instanceof F && said(stated) !== String(problem.answer).trim() &&
          !(problem.show_as === "math" && mathKey(tex(stated, form)) === mathKey(String(problem.answer)))) {
        // Text that also reads as a number: the key prints a number from its value, so it would print another thing.
        // Not so where the pack states the number in math just as the key typesets it: 1.6 \times 10^{8}.
        note(name + ' returns the text "' + worked + '", and the key would print it as the number ' + said(stated) + '. If the answer is text, such as ' +
          'a date, add show_as = "text" and the key prints it as it is written. If it is a number, return it as one: F(3, 4), or rounded(value, 0.01) for a decimal.');
      }
      result.known.forEach(function (number) { if (known.indexOf(number) < 0) { known.push(number); } });
      if (name === "check") { kept = result.kept; return; }
      // A value both ways of working keep has to come out the same.
      Object.keys(result.kept).forEach(function (key) {
        if (kept && has(kept, key) && kept[key].text !== result.kept[key].text) {
          note("check keeps " + key + " = " + kept[key].text + " but cross_check keeps " + key + " = " + result.kept[key].text + ".");
        }
      });
    });
    // A 0 written as the number in front of a letter prints a term that is not there.
    zerosInFront(problem, kept).forEach(function (name) {
      note("{" + name + "} is written in front of a letter or a bracket, and it is 0, so it prints a term that is not there, such as 0x. " +
        "Leave that term out of what is written, or use another number.");
    });
    placesIn(problem).forEach(function (place) {
      var written = "{" + place.kind + "." + place.name + "}", where = "the problem's " + place.field;
      if (place.kind === "given") {
        if (!has(problem.given, place.name)) { note(written + " is written in " + where + ", and the problem's given has no " + place.name + "."); }
      } else if (KEPT_IN.indexOf(place.field) < 0) {
        note(written + " is written in " + where + ". A value a check kept goes in the steps of a solution or in a hint.");
      } else if (kept && !has(kept, place.name)) {
        note(written + " is written in " + where + ', and check keeps no value by that name. In check, write keep("' + place.name + '", value).');
      }
    });
    // A picture's labels can carry the same values: a given on the worksheet and on the key, a kept value on the key.
    ["figure", "key_figure"].forEach(function (field) {
      placesInPicture(problem[field]).forEach(function (place) {
        var written = "{" + place.kind + "." + place.name + "}", where = "the problem's " + field;
        if (place.kind === "given") {
          if (!has(problem.given, place.name)) { note(written + " is written in " + where + ", and the problem's given has no " + place.name + "."); }
        } else if (field === "figure") {
          note(written + " is written in " + where + ". A value a check kept is printed on the key: write it in key_figure.");
        } else if (kept && !has(kept, place.name)) {
          note(written + " is written in " + where + ', and check keeps no value by that name. In check, write keep("' + place.name + '", value).');
        } else if (kept && kept[place.name].math) {
          note(written + " is written in " + where + ", and " + kept[place.name].text + " is math. A picture's label prints a number or words: keep a number for it.");
        }
      });
    });
    // A number the check writes that the problem does not state may have been worked out in someone's head.
    // That is a doubt to look at, not a wrong answer, so it does not fail the problem.
    if (problem.check && problem.text && typeof problem.text === "object") {
      var odd = unstated(problem.check, statedIn(problem));
      if (odd.length) {
        doubts.push("check uses " + odd.join(", ") + ", which the problem does not state. If the problem's numbers lead to " +
          (odd.length > 1 ? "them, work them" : "it, work it") + " out from those in the check, and write a mixed number or a decimal " +
          'the way the problem does, as F("1 3/4"). A fact the problem takes as known, such as 60 minutes in an hour, is written known(60).');
      }
    }
    var typed = typedOnKey(problem, stated, kept);
    if (typed) { doubts.push(typed); }
    var out = { id: problem.id, ok: false, notes: notes, doubts: doubts, known: known, kept: kept || {} };
    if (problem.trap) { trapped(problem, go, out); }
    out.ok = notes.length === 0;
    return out;
  }

  // A value from an interpreter or a worker may have lost its F methods; make it an F again.
  function revive(value) {
    if (typeof value === "object" && value && has(value, "n") && !(value instanceof F)) { return F(BigInt(value.n), BigInt(value.d)); }
    return value;
  }

  // The trap works out the answer a student with the gap would give. It must differ from the right answer,
  // or the problem cannot show whether the gap has closed. The result carries it, shown, for the key.
  // A student with the gap may read the wrong number straight off the problem, as one who takes 25% for 25 goals
  // does. So a trap may hand back, as written, a number its problem states. Any other it has to work out.
  function readsOff(problem) {
    var stated = statedIn(problem);
    var wrote = piecesOf(problem.trap).filter(function (piece) { return piece.number !== undefined || piece.text !== undefined; });
    function isStated(piece) {
      return numbersIn(piece.number === undefined ? piece.text : piece.number).some(function (number) { return stated[plain(number)]; });
    }
    return wrote.every(function (piece) { return piece.number !== undefined || readsAsNumber(piece.text); }) &&
      wrote.some(isStated) && unstated(problem.trap, stated).length === 0;
  }
  // A problem that asks for its own number in another form has nothing to work out but the form, and the kit does
  // that: 5/8 as a decimal, 0.35 as a fraction, 6/8 in simplest form, 7/4 as a mixed number. Its check hands the
  // number back, as F(5, 8) or F("0.35"), and the answer is confirmed equal to it. That is not the answer written
  // down where the number is the only one the problem states, the check writes it as the problem does, and the
  // answer is written another way. With a second number in the problem there is something to choose or to work out.
  function restated(problem, name) {
    var all = piecesOf(problem[name]), token;
    var wrote = all.filter(function (piece) { return piece.number !== undefined || piece.text !== undefined; });
    if (wrote.length === 1) {
      token = String(wrote[0].number !== undefined ? wrote[0].number : wrote[0].text).trim();
    } else if (wrote.length === 2) {
      var at = all.indexOf(wrote[0]);
      var shape = [all[at - 2], all[at - 1], all[at + 1], all[at + 2], all[at + 3]].map(function (piece) { return piece ? piece.word || piece.mark || (piece.number !== undefined ? "n" : "") : ""; });
      if (shape.join(" ") !== "F ( , n )" || wrote[0].number === undefined) { return false; }
      token = wrote[0].number + "/" + wrote[1].number;
    }
    if (!token || !problem.text || typeof problem.text !== "object") { return false; }
    var body = token.replace(/^[-−]\s*/, ""), stated;
    try { stated = readNumber(problem.answer); } catch (error) { return false; }
    if (!stated || !readsAsNumber(body) || asRead(body) === asRead(String(problem.answer).replace(/^\s*[-−]\s*/, ""))) { return false; }
    var marked = body.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"), there = new RegExp("(^|[^\\d.,/])" + marked + "(?![\\d/]|[.,]\\d)", "g"), found = 0;
    var alone = Object.keys(problem.text).every(function (language) {
      return [].concat(problem.text[language]).every(function (line) {
        var rest = setPlain(line).replace(there, function (all, lead) { found += 1; return lead + " "; });
        return numbersIn(rest).length === 0;
      });
    });
    return alone && found > 0;
  }
  function trapped(problem, go, out) {
    if (onlyRestates(problem.trap) && !readsOff(problem)) {
      out.notes.push("trap only writes the wrong answer down. It has to work it out the way a student with the gap would.");
      return;
    }
    var result = go(problem.trap);
    if (result.error) { out.notes.push("trap could not be used. " + result.error); return; }
    var wrong = revive(result.value);
    if (same(problem.answer, wrong, formOf(problem))) {
      // A list matches in any order, so a trap that only puts it in another order is taken for the answer.
      var turned = wrong instanceof List && wrong.items.length > 1 && !sameItems(String(problem.answer).trim(), wrong.items, true, formOf(problem));
      out.notes.push(turned
        ? "The trap gives the same list as the answer in another order, " + wrong + ", and a list matches in any order. Where the order is the answer, " +
          "check and trap each return Ordered(list), which matches in its own order only."
        : "The trap gives the right answer, " + wrong + ", so this problem cannot show the gap. Change the numbers so the gap leads somewhere else.");
      return;
    }
    try { out.trap = show(wrong, decimalsFor(wrong, problem) || formOf(problem)); } catch (error) { out.trap = show(wrong); }
  }

  // Every problem, and the worked example at the top of the worksheet, which is checked like the rest.
  function checkPack(pack, run) {
    var all = (pack.problem || []).slice();
    if (pack.example) {
      var example = {};
      Object.keys(pack.example).forEach(function (key) { example[key] = pack.example[key]; });
      // Its steps are its solution, worked out, and not numbers the problem states.
      example.id = "example"; example.level = "practice"; example.example = true;
      all.unshift(example);
    }
    // Number words the pack gives for its own languages are read in every problem's text.
    if (pack.number_words && typeof pack.number_words === "object") {
      all = all.map(function (problem) {
        var with_ = {};
        Object.keys(problem).forEach(function (key) { with_[key] = problem[key]; });
        with_.said = pack.number_words;
        return with_;
      });
    }
    return all.map(function (problem) { return checkProblem(problem, run); });
  }

  return {
    LEVELS: LEVELS, SHOW_AS: SHOW_AS, WRITTEN: WRITTEN, KEPT_IN: KEPT_IN,
    CHECK_NAMES: Object.keys(namesFor(null, null, { kept: {}, known: [] })),
    F: F, P: P, root: rootOf, PI: PI, log: logOf, rounded: rounded, parseAnswer: parseAnswer, formOf: formOf, statedOf: statedOf, show: show, tex: tex,
    mathText: mathText, plainMath: plainMath, same: same, segments: segments, fill: fill, fillFigure: fillFigure, runCheck: runCheck, runIn: runIn, judge: judge, onlyRestates: onlyRestates,
    checkProblem: checkProblem, checkPack: checkPack, range: range, sum: sum
  };
});

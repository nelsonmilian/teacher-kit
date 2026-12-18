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
  // a word: Math.pow(3, 40) comes out 33 too small. So a plain number that large is never taken as exact.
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
      if (!(read instanceof F)) {
        throw new Error("Cannot make a number from " + top + "." + (/^\s*-?\d+,\d+\s*$/.test(top) ? ' A check writes a decimal with a point, whatever the pack\'s language: F("' + top.trim().replace(",", ".") + '").' : ""));
      }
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
  var ZERO_TO_ZERO = "0 to the power 0 has no value.";
  F.prototype.pow = function (power) {
    if (fnLettered(power)) { return fnPow(this, power); }
    var e = f(power), up = e.n < 0n ? -e.n : e.n, top = this.n, bottom = this.d;
    if (this.n === 0n && e.n <= 0n) { throw new Error(e.n === 0n ? ZERO_TO_ZERO : "divides by zero"); }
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
    // An expression as the problem prints it is read whole: P("3(2x - 4) + 5x") is 11x − 12. So a given can hold the
    // expression, the words print it and the check reads the same one: P(given.e).
    if (given.length === 1 && typeof first === "string" && LETTER_ANY.test(first) && /[\d+\-−*\/^()]/.test(writtenPowers(first))) {
      var read, excluded = [];
      try { read = ratioOf(readMath(writtenPowers(first)), excluded); } catch (error) {
        throw new Error('P("' + first + '") cannot be read as an expression: ' + error.message + '. Write it as the problem prints it, P("3(2x - 4) + 5x"), or build it: P("x").mul(2).sub(4).');
      }
      var made = quotientOf(read.n, read.d);
      if (excluded.some(function (denom) { return !(made instanceof Rational) || !dividedBy(made.below, denom); })) {
        throw new Error("Simplifying this denominator would lose an excluded value. Check the original domain with math before solving.");
      }
      return made instanceof Poly || made instanceof Rational ? made : polyOf(made);
    }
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
  // factored("gcf") takes out only what every term shares, 2(x^2 - 4). factored("common") takes a common
  // monomial factor, which need not be the greatest. factored("reals") goes on to factors with a
  // root in them, (x + √2)(x - √2), and factored("complex") to the letter less a number every time, (x + 2i)(x - 2i).
  function Factored(front, factors) { this.front = front; this.factors = factors; }   // factors: [[a polynomial, or { letter, root } for the letter less a number, its power]]
  Poly.prototype.factored = function (how) {
    if (how !== undefined && ["gcf", "common", "reals", "complex"].indexOf(how) < 0) {
      throw new Error('factored takes nothing, to factor completely over the whole numbers, or one of "gcf", "common", "reals" and "complex": p.factored("gcf").');
    }
    if (!termsOf(this).length) { throw new Error("Cannot factor 0."); }
    var letters = this.letters(), factors = [], shared = {};
    if (!letters.length) { return new Factored(this.constant(), []); }
    if (how === "reals" || how === "complex") {
      var wide = factoredWide(this, how === "complex");
      wide.mode = how;
      return wide;
    }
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
    if (how === "gcf" || how === "common") {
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
    var factored = new Factored(front, factors);
    if (how === "gcf" || how === "common") { factored.mode = how; }
    return factored;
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
    var leftFactor = shared(a), rightFactor = shared(b);
    var front = commonFactor(leftFactor, rightFactor), high = dividedBy(a, leftFactor), low = dividedBy(b, rightFactor);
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
      // A one-term remainder is its monomial times its entire coefficient.
      // Remove that coefficient directly. Forming its reciprocal can expand thousands of terms.
      var rest = termsOf(left);
      if (rest.length === 1) {
        var powers = {}, power = rest[0][1][letter];
        if (power) { powers[letter] = power; }
        low = polyFrom([[F(1), powers]]);
      } else { low = rest.length ? dividedBy(left, shared(left)) : left; }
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

  // --- the rule of a sequence ---


  // --- factorials with a letter in them ---

  // n(n − 1)(n − 2)…, so many factors, for a polynomial n.
  function fallingOf(n, count) {
    var out = polyOf(1);
    for (var i = 0; i < count; i++) { out = out.mul(n.sub(i)); }
    return out;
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
    try { tree = readMath(writtenPowers(text)); } catch (error) { return null; }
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
  function sameFactored(text, worked, allowRepeated) {
    var tree, sign = 1, top = null, under = null, numbers = 0, fine = true, seen = worked.factors.map(function () { return 0; }), stuff = [], rooted = false;
    if (!worked.factors.length) { return sameOne(text, worked.front); }
    try { tree = readMath(writtenPowers(text)); } catch (error) { return false; }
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
      // Keep powers collected in an authored key. A student may also
      // write the copies separately when asked for a complete product.
      if (!found || (!allowRepeated && power !== worked.factors[found.at][1])) { fine = false; return; }
      if (found.turned && power % 2) { sign = -sign; }
      seen[found.at] += power;
    })(inner);
    if (!fine || numbers > 1 || !seen.every(function (count, i) { return count === worked.factors[i][1]; })) { return false; }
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
      var worked = readAlgebra(this.whole.tex());
      if (worked) {
        var typed = readAlgebra(text);
        return !!typed && algebraFits(typed, worked);
      }
      var excluded = [], stated = ratioOf(readMath(text), excluded), mine = splitOf(this.whole);
      return !excluded.length && stated.n.mul(mine.below).eq(mine.above.mul(stated.d));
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
    var expected = readAlgebra(this.tex()), given = readAlgebra(form.tex());
    if (expected && given && !algebraFits(given, expected)) { throw new Error("The proposed expression changes the domain."); }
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
    var part = polynomialPrimitive(text, this.whole.letters(), true);
    return !!part && part.sub(this.whole).degree() === 0;
  };

  // Several answers at once. A check gives them as a list, [2, 3], and they are stated in that order: the key
  // prints what the pack states, so a list that matched in any order could print a wrong one. Where the order does
  // not count the list says so: the engine's own lists of solutions do (the roots of a polynomial), and a check
  // says it of any other with AnyOrder([2, 3]).
  function List(items, anyOrder) { this.items = items; this.anyOrder = !!anyOrder; }
  // Marks a list as one whose order does not count. The mark is on the list itself, so a list made from it with
  // map or filter is in the order it was made.
  function inAnyOrder(list) {
    if (Array.isArray(list) && !list.anyOrder) { Object.defineProperty(list, "anyOrder", { value: true }); }
    return list;
  }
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
      .replace(/(^|[^\\A-Za-z])abs(?=\s*\()/g, "$1\\abs")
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
        out.push({ num: F(m[1]).add(F(m[2], m[3])), mixed: true, own: gcd(BigInt(m[2]), BigInt(m[3])) !== 1n || BigInt(m[2]) >= BigInt(m[3]) });
        i += m[0].length;
        continue;
      }
      if ((m = /^(?:(\d{1,3}(?:,\d{3})+(?!\d)|\d+)(\.\d+)?|(\.\d+))/.exec(rest))) {
        var after = (m[2] || m[3] || ".").slice(1);
        var value = F((m[1] || "0").replace(/,/g, "") + after, 10n ** BigInt(after.length)), decimal = after.length > 0;
        i += m[0].length;
        // Group a literal fraction only where that preserves precedence.
        // x/2/3, √2/3 and x^-2/3 each divide what precedes the last slash.
        var previous = out.length - 1;
        while (previous >= 0 && ["+","-"].includes(out[previous].mark)) { previous--; }
        // In school notation an explicit ÷ can introduce a fraction, as in 2 ÷ 1/2.
        var divide = previous >= 0 && ["^","√","/","]"].includes(out[previous].mark);
        var under = divide ? null : /^\/(\d+)(?![\d.]|\s*\^)/.exec(s.slice(i));
        // own: a fraction that is not in lowest terms, 2/4 or 4/1, which is a way of writing a number and not a number.
        var own = false;
        if (under && !decimal && !/^0+$/.test(under[1])) {
          own = gcd(value.n, BigInt(under[1])) !== 1n || /^0*1$/.test(under[1]);
          value = value.div(F(under[1]));
          i += under[0].length;
        }
        var percent = /^\s?%/.exec(s.slice(i));
        if (percent) { value = value.div(100); i += percent[0].length; }
        out.push({ num: value, decimal: decimal, own: own });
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
  // A number keeps how it was written: with a point (decimal), as a mixed number (mixed), and with a fraction not in
  // lowest terms (own).
  function negated(node) {
    return node.t === "num" ? { t: "num", v: node.v.neg(), decimal: node.decimal, mixed: node.mixed, own: node.own } : { t: "neg", a: node };
  }
  var FN_WORDS = { sin: "sin", cos: "cos", tan: "tan", sec: "sec", csc: "csc", cot: "cot", arcsin: "asin", arccos: "acos", arctan: "atan", ln: "ln", log: "log", exp: "exp", abs: "abs" };
  function readMath(text, names, preserveDivision) {
    var all = mathTokens(text, names), at = 0, bars = 0;
    function peek() { return all[at] || {}; }
    function mark(c) { if (peek().mark === c) { at++; return true; } return false; }
    function need(c) { if (!mark(c)) { throw new Error("cannot read this as math: " + c + " is missing"); } }
    function group() { need("{"); var inside = sum(); need("}"); return inside; }
    function whole(node) { return node.t === "num" && node.v.d === 1n && !node.decimal; }
    function atom() {
      var token = peek(), inside;
      if (token.num !== undefined) { at++; return { t: "num", v: token.num, decimal: token.decimal, mixed: token.mixed, own: token.own }; }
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
        if (!preserveDivision && whole(top) && whole(bottom) && bottom.v.n !== 0n) {
          return { t: "num", v: top.v.div(bottom.v), stacked: true, own: gcd(top.v.n, bottom.v.n) !== 1n || absolute(bottom.v.n) === 1n };
        }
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
      var made = name === "abs" ? { t: "abs", a: of } : { t: "fn", f: name, a: of };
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
          left = { t: "num", v: left.v.n < 0n ? left.v.sub(right.v) : left.v.add(right.v), mixed: true, own: right.own };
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
  function ratioOf(node, excluded) {
    var a, b, one = polyOf(1);
    switch (node.t) {
      case "num": return { n: polyOf(node.v), d: one };
      case "sym": return { n: lettered(node.v), d: one };
      // π, and a root with no letter under it, are numbers beside the letters.
      case "pi": return { n: polyOf(PI), d: one };
      case "sqrt": return { n: polyOf(constantOf(node)), d: one };
      case "neg": a = ratioOf(node.a, excluded); return { n: a.n.neg(), d: a.d };
      case "+": a = ratioOf(node.a, excluded); b = ratioOf(node.b, excluded); return { n: a.n.mul(b.d).add(b.n.mul(a.d)), d: a.d.mul(b.d) };
      case "-": a = ratioOf(node.a, excluded); b = ratioOf(node.b, excluded); return { n: a.n.mul(b.d).sub(b.n.mul(a.d)), d: a.d.mul(b.d) };
      case "*": a = ratioOf(node.a, excluded); b = ratioOf(node.b, excluded); return { n: a.n.mul(b.n), d: a.d.mul(b.d) };
      case "/":
        a = ratioOf(node.a, excluded);
        b = ratioOf(node.b, excluded);
        if (!termsOf(b.n).length) { throw new Error("divides by zero"); }
        if (excluded && b.n.degree()) { excluded.push(b.n); }
        return { n: a.n.mul(b.d), d: a.d.mul(b.n) };
      case "^":
        var power = constantOf(node.b);
        if (!(power instanceof F) || power.d !== 1n || power.n > 20n || power.n < -20n) {
          // A number to such a power is a number still: 2^{1/2}.
          try { return { n: polyOf(constantOf(node)), d: one }; } catch (error) { throw new Error("a power that is not a small whole number"); }
        }
        a = ratioOf(node.a, excluded);
        var up = Number(power.n < 0n ? -power.n : power.n);
        if (power.n < 0n && !termsOf(a.n).length) { throw new Error("divides by zero"); }
        if (excluded && power.n < 0n && a.n.degree()) { excluded.push(a.n); }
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
  // A number that only math writes, \frac{3}{4}, 8\frac{2}{3} or -\left(\frac{1}{2}\right), and no plain writing does:
  // its value, the form it is written in, and whether a fraction in it is not in lowest terms (own). Null for a
  // number written plainly, 3/4, and for what is no number.
  function readCoded(text) {
    var node;
    try { if (readNumber(text)) { return null; } node = readMath(text); } catch (error) { return null; }
    if (node.t !== "num") { return null; }
    return { value: node.v, form: node.mixed ? "mixed" : node.decimal ? "decimal" : node.v.d === 1n ? undefined : "fraction", own: !!node.own };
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
  function unwrapped(text, pairs, keepMarks) {
    var s = (keepMarks ? text : plainMarks(text)).trim();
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
  // set: the order was set by name, with Ordered, so two stated as one with ± are not read as the two.
  function sameItems(inside, items, inOrder, form, set) {
    // A coordinate pair can be (1,250). In a solution set keep the
    // thousands separator, just as when a student types the answer.
    var cuts = [splitTop(inside, true)];
    if (inOrder) { cuts.push(splitTop(inside, false)); }
    return cuts.some(function (parts, n) {
      if (n === 1 && parts.length === cuts[0].length) { return false; }   // the same cut as before
      if (parts.length === 1 && parts[0] === "") { parts = []; }
      if (inOrder && !set && parts.length < items.length) {
        // Two stated as one with ± stand where the two are, and ± says nothing of which comes first.
        var at = 0;
        return parts.every(function (part) {
          var two = eitherSign([part]);
          if (two.length === 1) { at += 1; return at <= items.length && sameOne(part, items[at - 1], form); }
          at += 2;
          return at <= items.length && ((sameOne(two[0], items[at - 2], form) && sameOne(two[1], items[at - 1], form)) ||
            (sameOne(two[1], items[at - 2], form) && sameOne(two[0], items[at - 1], form)));
        }) && at === items.length;
      }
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
  Tuple.prototype.cross = function (o) {
    other(this, o, "cross");
    var a = this.items, b = o.items;
    if (!this.vector || !o.vector || a.length > 3 || !a.concat(b).every(isNumber)) {
      throw new Error("cross takes two vectors in two or three dimensions.");
    }
    function det(i, j) { return a[i].mul(b[j]).sub(a[j].mul(b[i])); }
    return a.length === 2 ? det(0, 1) : new Tuple([det(1, 2), det(2, 0), det(0, 1)], true);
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
    var given = arguments.length === 1 && (arguments[0] instanceof Sett || arguments[0] instanceof List) ? arguments[0].items : listOf(arguments);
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
      if ((low === null && m[1] === "[") || (high === null && m[3] === "]")) { throw new Error("infinity is an open endpoint"); }
      if (low !== null && high !== null && compared(low, high) > 0) { throw new Error("reversed interval"); }
      pieces.push({ low: low, high: high, lowIn: m[1] === "[", highIn: m[3] === "]" });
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
    var builder = new RegExp("^(?:⦃|\\{)\\s*(" + LETTER_SHAPE + ")\\s*(?:\\||:|\\\\mid(?![A-Za-z]))\\s*([\\s\\S]+?)\\s*(?:⦄|\\})$").exec(s);
    if (builder) {
      try {
        var predicate = readInequalities(builder[2]);
        return predicate.letter === letterName(builder[1]) ? predicate : null;
      } catch (error) { return null; }
    }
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
    if (letters.length > 1) {
      throw new Error("where takes a polynomial in one letter, and this has " + letters.join(" and ") + '. An inequality in several letters is left as it is written: Inequality(left, "<=", right).');
    }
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

  // --- an inequality as it is written ---


  // --- a rule in pieces ---

  // Piecewise([P("x").add(1), P("x").where("<", 2)], [5, P("x").where(">=", 2)]) is the function that is x + 1 below
  // 2 and 5 from 2 on. Each piece is a rule and where it holds: an inequality worked out with where, or an Interval.
  // A name can come first: Piecewise("f(x)", [...], [...]). A stated answer is the same function when each of its
  // pieces is one of these, in any order, written as cases, \begin{cases} x + 1 & x < 2 \\ 5 & x \ge 2 \end{cases},
  // or in a line, x + 1 if x < 2; 5 if x >= 2, with or without f(x) = before it. .at(3) is its value there.
  var PIECE_WORD = "(?:if|for|when|where|si|para|cuando)";
  function pieceRows(text) {
    var s = String(text).trim(), rows, cases = /\\begin\s*\{cases\}([\s\S]*?)\\end\s*\{cases\}/.exec(s);
    // A name before it, f(x) = or y =, says nothing more.
    function named(before) { return before === "" || /^[^=<>≤≥]*=$/.test(before); }
    if (cases) {
      if (s.slice(cases.index + cases[0].length).trim() || !named(s.slice(0, cases.index).trim())) { return []; }
      rows = cases[1].split(/\\\\/).map(function (row) { return row.trim(); }).filter(Boolean).map(function (row) {
        var cut = row.split("&");
        return cut.length === 2 ? [cut[0], plainMarks(cut[1])] : null;
      });
    } else {
      var lead = /^([^=<>≤≥;]*=)\s*(?=\S)/.exec(plainMarks(s)), body = plainMarks(s);
      // The first = belongs to a name only where a rule and its "if" still follow it.
      if (lead && new RegExp("\\s" + PIECE_WORD + "\\s|otherwise|elsewhere", "i").test(body.slice(lead[0].length).split(";")[0])) { body = body.slice(lead[0].length); }
      rows = body.split(/;|\n/).map(function (row) { return row.trim(); }).filter(Boolean).map(function (row) {
        var cut = new RegExp("^([\\s\\S]*?)(?:,\\s*|\\s+)(" + PIECE_WORD + "\\s+[\\s\\S]+|otherwise|elsewhere|else|en otro caso|de lo contrario)$", "i").exec(row) ||
          // With no word between them, a comma parts the rule from where it holds: 3x, 0 ≤ x ≤ 5.
          /^([^,]*),\s*([^,]*[<>≤≥][\s\S]*)$/.exec(row);
        return cut ? [cut[1], cut[2]] : null;
      });
    }
    if (rows.some(function (row) { return !row; })) { return []; }
    return rows.map(function (row) {
      return [row[0].replace(/,\s*$/, "").trim(), row[1].replace(new RegExp("^\\s*" + PIECE_WORD + "\\b", "i"), "").replace(/^[\s,]+|[\s,.]+$/g, "")];
    });
  }

  // --- numbers left as they are written ---

  // Sum(3000, 400, 20, 5), Product(2, Sum(8, 7)), Power(10, 3), Difference(12, 5) and Quotient(48, 6) are written
  // out and not worked out: 3000 + 400 + 20 + 5 is not 3425. A stated one is the same when it has the same parts
  // put together the same way, in any order where order does not matter: 2 × (8 + 7) is (8 + 7) × 2, and is not 30.
  // A part can be a letter, as in Product(6, "n").
  function Expr(node) { this.node = node; }
  kind(Expr, true);
  Expr.prototype.tex = function () { return nodeTex(this.node); };
  function writtenPowers(text) {
    return String(text).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, function (digits, i, value) {
      if (!i || /\s/.test(value[i-1]) || /\d/.test(value[i+digits.length] || "") ||
          !/^⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+$/.test(digits)) { return digits; }
      return "^{" + Array.from(digits, function (d) { return d === "⁻" ? "-" : "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(d); }).join("") + "}";
    });
  }
  function sameArithmetic(shape, text) {
    if (text.length > 2048 || /[\p{Sc}°%]/u.test(text)) { return false; }
    var written = writtenPowers(text);
    // A slash in a requested quotient keeps its two operands. In a fraction
    // used as a single operand the same slash can denote a numeric literal.
    return shapeOf(readMath(written)) === shape ||
      (/\/|\\[dt]?frac/.test(written) && shapeOf(readMath(written.replace(/\//g, "÷"), null, true)) === shape);
  }
  Expr.prototype.matches = function (text) {
    try { return sameArithmetic(shapeOf(this.node), text); } catch (error) { return false; }
  };
  // What it comes to when it is worked out.
  Expr.prototype.value = function () { return constantOf(this.node); };
  function leafOf(n) { return { t: "num", v: F(n) }; }
  function chain(nodes, t) { return nodes.reduce(function (a, b) { return { t: t, a: a, b: b }; }); }
  Expr.prototype.list = function () {
    if (!this.found) { throw new Error("list() is for what primes() gives."); }
    var out = [];
    this.found.forEach(function (one) { for (var i = 0; i < one[1]; i++) { out.push(Number(one[0])); } });
    return out;
  };
  Expr.prototype.repeated = function () { return new Expr(chain(this.list().map(leafOf), "*")); };
  Expr.prototype.places = function () {
    if (!this.parts) { throw new Error("places() is for what expanded() gives."); }
    return new Expr(chain(this.parts, "+"));
  };

  // --- answers in a set order ---

  // Ordered([F(1, 4), "0.3", F(2, 5)]) is three answers whose order counts, as when numbers are put in order or a
  // table is read down. A plain list a check builds is in its order as well; this says so on purpose, and a list
  // the kit made in no order, as roots() is, is put in one by it.
  function Row(items) { this.items = items; this.math = items.some(isMath); }
  kind(Row, false);
  Row.prototype.tex = function () { return this.items.map(function (item) { return tex(item); }).join(", "); };
  Row.prototype.text = function () { return this.items.map(function (item) { return show(item); }).join(", "); };
  Row.prototype.matches = function (text, form) { return sameItems(String(text).trim(), this.items, true, form, true); };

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
  // The same time on another clock: .as("24") is 7:15 p.m. as 19:15, and .as("12") is 19:15 as 7:15 p.m. A time on a
  // clock face says nothing of the half of the day, so it is on neither.
  Clock.prototype.as = function (style) {
    style = String(style).replace(/\D/g, "");
    if (style !== "24" && style !== "12") { throw new Error('as takes the clock to write the time on: .as("24") or .as("12").'); }
    if (this.style === "face") { throw new Error("as: " + this.text() + " has no a.m. or p.m., so it is not known which half of the day it is in. Write it with a.m. or p.m."); }
    return new Clock(this.minutes, style);
  };
  Clock.prototype.matches = function (text) {
    var read = readClock(text, this.style);
    return !!read && (read.style === "face") === (this.style === "face") && read.minutes === this.minutes;
  };

  // --- a division with a remainder ---


  // --- a fraction as it is written ---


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
  // Row reduction also works for rectangular matrices. A pivot in the
  // augmented column represents a contradiction such as 0 = 1.
  function matrixPivots(rows) {
    var a = rows.map(function (row) { return row.slice(); }), count = 0;
    if (a.length > 64 || a[0].length > 64) { throw new Error("Rank takes at most 64 rows and columns."); }
    for (var col = 0; col < a[0].length; col++) {
      var p = count;
      while (p < a.length && a[p][col].n === 0n) { p++; }
      if (p === a.length) { continue; }
      if (col === a[0].length - 1) { return { rank: count + 1, last: true }; }
      var pivot = a[p];
      a[p] = a[count];
      a[count++] = pivot;
      for (var i = count; i < a.length; i++) {
        var factor = a[i][col].div(pivot[col]);
        for (var j = col + 1; j < pivot.length; j++) { a[i][j] = a[i][j].sub(factor.mul(pivot[j])); }
      }
    }
    return { rank: count, last: false };
  }
  Grid.prototype.rank = function () { return matrixPivots(this.rows).rank; };
  Grid.prototype.solutionType = function () {
    if (this.rows[0].length < 2) { throw new Error("Use an augmented matrix with at least one variable."); }
    var p = matrixPivots(this.rows);
    return p.last ? "none" : p.rank === this.rows[0].length - 1 ? "one" : "infinitely many";
  };
  Grid.prototype.det = function () { return reduced(this.rows, square(this, "det")).det; };
  Grid.prototype.inverse = function () {
    var size = square(this, "inverse");
    var out = reduced(this.rows.map(function (row, i) { return row.concat(row.map(function (nothing, j) { return F(i === j ? 1 : 0); })); }), size);
    if (out.det.n === 0n) { throw new Error("This matrix has no inverse: its determinant is 0."); }
    return new Grid(out.grid.map(function (row) { return row.slice(size); }));
  };
  // solve([[1, 1, 1, 6], [2, -1, 1, 3], [1, 2, -1, 2]]) solves equations of the first degree: each row is the
  // numbers in front of the letters, and then what they come to. It gives the value of each letter, in order.
  // Isolate a square root or absolute value before squaring. Test the
  // required sign, or the original denominator, at every candidate.
  function solve(rows, left, right, value) {
    if (typeof rows === "string") {
      var fraction = rows === "ratio";
      if ((!fraction && rows !== "sqrt" && rows !== "abs") || arguments.length !== (fraction ? 4 : 3)) {
        throw new Error('Use solve("sqrt", radicand, right), solve("abs", inside, right), or solve("ratio", top, bottom, right).');
      }
      function polynomial(x) {
        if (x instanceof Poly) { return x; }
        return polyOf(fractionOf(x, "solve"));
      }
      var a = polynomial(left), b = polynomial(right);
      if (fraction && !termsOf(b).length) { throw new Error("The denominator cannot be zero."); }
      var gap = fraction ? a.sub(b.mul(polynomial(value))) : (rows === "abs" ? a.pow(2) : a).sub(b.pow(2));
      if (!termsOf(gap).length) { throw new Error("This equation does not give a finite list of candidates."); }
      if (gap.letters().length > 1) { throw new Error("Use a single variable in solve."); }
      var roots = gap.degree() ? gap.roots() : [];
      var solutions = roots.filter(function (x) {
        var sign = signAt(b.at(x));
        return fraction ? sign !== 0 : sign >= 0;
      });
      return solutions.length ? inAnyOrder(solutions) : SetOf([]);
    }
    var said = "solve takes one row for each equation: the numbers in front of its letters and then what they come to. solve([[1, 1, 10], [1, -1, 2]]) is x + y = 10 and x - y = 2.";
    if (!Array.isArray(rows) || !rows.length || !rows.every(function (row) { return Array.isArray(row) && row.length === rows.length + 1; })) { throw new Error(said); }
    var out = reduced(rows.map(function (row) { return Array.prototype.map.call(row, function (x) { return typeof x === "number" ? written(x) : fractionOf(x, "solve"); }); }), rows.length);
    if (out.det.n === 0n) { throw new Error("These equations have no single solution: they have none, or more than one."); }
    return out.grid.map(function (row) { return row[rows.length]; });
  }

  // --- a statement in logic ---

  // Logic("p -> q") is "if p then q". Its signs can be written many ways: ¬ ~ \lnot \neg not, ∧ \land \wedge and,
  // ∨ \lor \vee or, → \to \rightarrow ->, ↔ \leftrightarrow <->. .converse(), .inverse() and .contrapositive()
  // turn an if-then round, .not() denies it, and .table() is its truth table read down. A stated statement is the
  // same one when it is put together the same way: p ∧ q is q ∧ p, and p → q is not q → p. It also reads the
  // signs a circuit has gates for: ⊕ \oplus xor, ↑ nand and ↓ nor.
  function Formula(tree) { this.tree = tree; }   // { op: "var", name }, { op: "not", a }, { op: "and" | "or" | "xor" | "nand" | "nor" | "if" | "iff", a, b }
  kind(Formula, true);
  function logicMarks(text) {
    return String(text).replace(/\\(?:left|right)(?![A-Za-z])/g, "")
      .replace(/\\(?:leftrightarrow|Leftrightarrow|iff)(?![A-Za-z])|<->|<=>|⇔/g, "↔")
      .replace(/\\(?:to|rightarrow|Rightarrow|implies|longrightarrow)(?![A-Za-z])|->|=>|⇒/g, "→")
      .replace(/\\(?:lnot|neg|sim)(?![A-Za-z])|[~!]/g, "¬").replace(/\\(?:land|wedge)(?![A-Za-z])|&&?/g, "∧")
      .replace(/\\(?:lor|vee)(?![A-Za-z])|\|\|?/g, "∨")
      .replace(/\\oplus(?![A-Za-z])|\bxor\b|⊻/gi, "⊕").replace(/\\(?:uparrow|barwedge)(?![A-Za-z])|\bnand\b|⊼/gi, "↑")
      .replace(/\\downarrow(?![A-Za-z])|\bnor\b|⊽/gi, "↓")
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
    function chain(next, marks) {
      return function () { var left = next(); while (has(marks, s[at])) { var op = marks[s[at]]; at++; left = { op: op, a: left, b: next() }; } return left; };
    }
    // nand binds as and does, and xor and nor as or does. Each is read from the left.
    var and = chain(not, { "∧": "and", "↑": "nand" }), or = chain(and, { "∨": "or", "⊕": "xor", "↓": "nor" });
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
  var RANK = { "iff": 1, "if": 2, "or": 3, "xor": 3, "nor": 3, "and": 4, "nand": 4, "not": 5, "var": 6 };
  var SIGN = { "and": "\\land", "or": "\\lor", "if": "\\to", "iff": "\\leftrightarrow", "xor": "\\oplus", "nand": "\\uparrow", "nor": "\\downarrow" };
  // over: the sign the part stands under.
  function logicTex(node, above, right, over) {
    if (node.op === "var") { return node.name; }
    if (node.op === "not") { return "\\lnot " + logicTex(node.a, 5); }
    // A part gets brackets when what it stands in binds tighter, or as tightly but is another sign, and on the
    // side an if-then does not group from.
    var text = logicTex(node.a, RANK[node.op], false, node.op) + " " + SIGN[node.op] + " " + logicTex(node.b, RANK[node.op], true, node.op), mine = RANK[node.op];
    // and, or and xor group either way, so a run of one of them needs no brackets. Signs that bind alike do.
    var bare = above === undefined || mine > above || (mine === above && over === node.op && (node.op === "and" || node.op === "or" || node.op === "xor" || (node.op === "if" && right)));
    return bare ? text : "(" + text + ")";
  }
  function logicKey(node) {
    if (node.op === "var") { return node.name; }
    if (node.op === "not") { return "(¬" + logicKey(node.a) + ")"; }
    if (node.op === "if") { return "(→" + logicKey(node.a) + logicKey(node.b) + ")"; }
    // nand and nor take their two parts in either order, and do not regroup.
    if (node.op === "nand" || node.op === "nor") { return "(" + node.op + [logicKey(node.a), logicKey(node.b)].sort().join("") + ")"; }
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
  ["and", "or", "implies", "iff", "xor", "nand", "nor"].forEach(function (name) {
    Formula.prototype[name] = function (o) { return new Formula({ op: name === "implies" ? "if" : name, a: this.tree, b: Logic(o).tree }); };
  });
  function logicLetters(node, out) {
    if (node.op === "var") { if (out.indexOf(node.name) < 0) { out.push(node.name); } } else { logicLetters(node.a, out); if (node.b) { logicLetters(node.b, out); } }
    return out;
  }
  function logicValue(node, values) {
    switch (node.op) {
      case "var":
        // A circuit's inputs are 1 and 0.
        var given = values[node.name] === 1 ? true : values[node.name] === 0 ? false : values[node.name];
        if (typeof given !== "boolean") { throw new Error("No truth value was given for " + node.name + "."); }
        return given;
      case "not": return !logicValue(node.a, values);
      case "and": return logicValue(node.a, values) && logicValue(node.b, values);
      case "or": return logicValue(node.a, values) || logicValue(node.b, values);
      case "if": return !logicValue(node.a, values) || logicValue(node.b, values);
      case "xor": return logicValue(node.a, values) !== logicValue(node.b, values);
      case "nand": return !(logicValue(node.a, values) && logicValue(node.b, values));
      case "nor": return !(logicValue(node.a, values) || logicValue(node.b, values));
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
          : '0.7 / 0.1 comes to 6.999999999999999. Work it exactly, with F: F("0.7").div("0.1"). A power is found exactly with log: log(243, 3) is 5.'));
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
  // Math as a check has it, with floor, ceil, trunc and round refusing a decimal too near the line to call.
  /* ---------- Math that gives the same number on every device ---------- */

  // A device works out Math.sin, Math.log, Math.pow, Math.hypot and their like its own way, and two devices may
  // differ in the last digit: 100.99999999999999 on one, 101 on another. A check is handed this Math in their
  // place. Each function is worked out in whole-number arithmetic to 190 binary places and rounded to the nearest
  // number a computer holds, so it is the same wherever it runs. What a device already rounds correctly, the
  // square root and plain arithmetic, is the device's own. Math.random is not here: a check gives the same answer
  // every time it runs.
  var steadyMath = (function () {
    var W = 192n, WN = 192, ONE = 1n << W, view = new DataView(new ArrayBuffer(8));
    function bitsOf(n) { return n === 0n ? 0 : n.toString(2).length; }
    // An exact number of the computer's as m × 2^e, with m a whole number.
    function parts(x) {
      view.setFloat64(0, x);
      var high = view.getUint32(0), low = view.getUint32(4), power = (high >>> 20) & 0x7ff;
      var m = (BigInt(high & 0xfffff) << 32n) | BigInt(low);
      return power === 0 ? { neg: high >>> 31 === 1, m: m, e: -1074 } : { neg: high >>> 31 === 1, m: m | (1n << 52n), e: power - 1075 };
    }
    function pow2(e) {      // 2^e for e from -1074 to 1023, exactly
      if (e >= -1022) { view.setUint32(0, (e + 1023) << 20); view.setUint32(4, 0); return view.getFloat64(0); }
      var at = e + 1074;
      view.setUint32(0, at >= 32 ? 1 << (at - 32) : 0); view.setUint32(4, at < 32 ? (1 << at) >>> 0 : 0);
      return view.getFloat64(0);
    }
    // n × 2^e as the nearest number the computer holds, a tie going to the even one.
    function nearest(n, e) {
      if (n === 0n) { return 0; }
      var neg = n < 0n;
      if (neg) { n = -n; }
      var bits = bitsOf(n), top = bits - 1 + e;                    // the value is from 2^top up to 2^(top + 1)
      if (top > 1023) { return neg ? -Infinity : Infinity; }
      var keep = top >= -1022 ? 53 : 53 - (-1022 - top), drop = bits - keep;
      if (keep < 0) { return neg ? -0 : 0; }
      if (drop > 0) {
        var by = BigInt(drop), q = n >> by, rest = n & ((1n << by) - 1n), half = 1n << (by - 1n);
        if (rest > half || (rest === half && (q & 1n) === 1n)) { q += 1n; }
        n = q; e += drop;
      }
      var value = Number(n);                                       // 53 bits or fewer: exact
      while (e > 1023) { value *= pow2(1023); e -= 1023; }
      if (e < -1074) { value *= pow2(-1022); e += 1022; }          // value is at least 1 here, so nothing is lost
      value *= pow2(Math.max(e, -1074));
      return neg ? -value : value;
    }
    // x as a whole number of 2^-W, exact where x is not smaller than that.
    function fixed(x) {
      var p = parts(x), by = p.e + WN, n = by >= 0 ? p.m << BigInt(by) : p.m >> BigInt(-by);
      return p.neg ? -n : n;
    }
    function mul(a, b) { var p = a * b; return p < 0n ? -((-p) >> W) : p >> W; }      // toward zero, so a sum's terms reach it
    function div(a, b) { return (a << W) / b; }
    function floorDiv(a, b) { var q = a / b; return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q; }
    function isqrt(n) {
      if (n < 2n) { return n; }
      var x = 1n << BigInt((bitsOf(n) + 1) >> 1), y;
      for (;;) { y = (x + n / x) >> 1n; if (y >= x) { return x; } x = y; }
    }
    function rootOf(a) { return isqrt(a << W); }                     // of a fixed number
    // atanh(1/q) × 2^bits, for the constants.
    function atanhOf(q, bits) {
      var one = 1n << BigInt(bits), term = one / q, sum = term, square = q * q, k = 1n;
      while (term > 0n) { term /= square; k += 2n; sum += term / k; }
      return sum;
    }
    function atanOf(q, bits) {
      var one = 1n << BigInt(bits), term = one / q, sum = term, square = q * q, k = 1n, plus = false;
      while (term > 0n) { term /= square; k += 2n; sum += plus ? term / k : -(term / k); plus = !plus; }
      return sum;
    }
    var BIG = 1536, held = {};
    function ln2() { return held.ln2 || (held.ln2 = (2n * atanhOf(3n, WN + 64)) >> 64n); }
    function piBig() { return held.pi || (held.pi = (16n * atanOf(5n, BIG + 32) - 4n * atanOf(239n, BIG + 32)) >> 32n); }   // π × 2^BIG
    function pi() { return held.piW || (held.piW = piBig() >> BigInt(BIG - WN)); }
    function ln10() { return held.ln10 || (held.ln10 = lnOf(10n << W)); }
    // e^t for a fixed t: [m, k] with the value m × 2^(k - W) and m near one.
    function expOf(t) {
      var k = floorDiv(2n * t + ln2(), 2n * ln2()), r = t - k * ln2(), sum = ONE, term = ONE, n = 1n;
      while (term !== 0n) { term = mul(term, r) / n; sum += term; n += 1n; }
      return [sum, Number(k)];
    }
    // ln of a fixed number above zero.
    function lnOf(v) {
      var up = bitsOf(v) - 1 - WN, f = up >= 0 ? v >> BigInt(up) : v << BigInt(-up);      // v = f × 2^up, f from 1 to 2
      if (f > (held.root2 || (held.root2 = isqrt(2n << (2n * W))))) { f >>= 1n; up += 1; }       // above √2: halve
      var z = div(f - ONE, f + ONE), square = mul(z, z), term = z, sum = z, k = 1n;
      while (term !== 0n) { term = mul(term, square); k += 2n; sum += term / k; }
      return BigInt(up) * ln2() + 2n * sum;
    }
    // The sine and the cosine of a fixed t between -π/4 and π/4.
    function sinCos(t) {
      var square = mul(t, t), sin = t, cos = ONE, term = t, n = 1n;
      while (term !== 0n) {
        term = mul(term, t) / (n + 1n);                // t^(n+1)/(n+1)!
        if ((n & 3n) === 1n) { cos -= term; } else if ((n & 3n) === 3n) { cos += term; }
        else if ((n & 3n) === 2n) { sin -= term; } else { sin += term; }
        n += 1n;
      }
      return [sin, cos, square];
    }
    // x as a quarter turn and what is left: [q mod 4, t] with x = q × π/2 + t.
    function turned(x) {
      var p = parts(x), extra = Math.max(0, p.e + 53) + 64, by = BigInt(WN + extra + p.e);
      var n = by >= 0n ? p.m << by : p.m >> -by, half = piBig() >> BigInt(BIG - WN - extra + 1);        // π/2 at W + extra places
      var q = (2n * n + half) / (2n * half), t = (n - q * half) >> BigInt(extra);
      if (p.neg) { q = -q; t = -t; }
      return [Number(((q % 4n) + 4n) % 4n), t];
    }
    function atanFixed(t) {       // of a fixed t, any size
      if (t < 0n) { return -atanFixed(-t); }
      if (t > ONE) { return (pi() >> 1n) - atanFixed(div(ONE, t)); }
      var halvings = 0;
      while (t > (ONE >> 4n)) { t = div(t, ONE + rootOf(ONE + mul(t, t))); halvings += 1; }
      var square = mul(t, t), term = t, sum = t, k = 1n, plus = false;
      while (term !== 0n) { term = mul(term, square); k += 2n; sum += plus ? term / k : -(term / k); plus = !plus; }
      return sum << BigInt(halvings);
    }
    var TINY = pow2(-27), out = function (n) { return nearest(n, -WN); };
    function special(x) { return x !== x || x === Infinity || x === -Infinity; }
    function isOdd(y) { return Math.floor(y) === y && Math.abs(y) < 9007199254740992 && Math.abs(y) % 2 === 1; }
    var S = {
      E: Math.E, LN10: Math.LN10, LN2: Math.LN2, LOG10E: Math.LOG10E, LOG2E: Math.LOG2E, PI: Math.PI, SQRT1_2: Math.SQRT1_2, SQRT2: Math.SQRT2,
      abs: Math.abs, ceil: Math.ceil, floor: Math.floor, round: Math.round, trunc: Math.trunc, sign: Math.sign, sqrt: Math.sqrt,
      max: Math.max, min: Math.min, fround: Math.fround, imul: Math.imul, clz32: Math.clz32,
      exp: function (x) {
        x = Number(x);
        if (x !== x) { return NaN; }
        if (x > 710) { return Infinity; }
        if (x < -746) { return 0; }
        if (x === 0) { return 1; }
        var e = expOf(fixed(x));
        return nearest(e[0], e[1] - WN);
      },
      expm1: function (x) {
        x = Number(x);
        if (x !== x || x === Infinity) { return x; }
        if (x < -746) { return -1; }
        if (x > 710) { return Infinity; }
        if (Math.abs(x) < pow2(-54)) { return x; }
        var e = expOf(fixed(x));
        if (e[1] > WN) { return nearest(e[0], e[1] - WN); }
        return out((e[1] >= 0 ? e[0] << BigInt(e[1]) : e[0] >> BigInt(-e[1])) - ONE);
      },
      log: function (x) {
        x = Number(x);
        if (x !== x || x < 0) { return NaN; }
        if (x === 0) { return -Infinity; }
        if (x === Infinity) { return Infinity; }
        return out(lnOfNumber(x));
      },
      log1p: function (x) {
        x = Number(x);
        if (x !== x || x < -1) { return NaN; }
        if (x === -1) { return -Infinity; }
        if (x === Infinity) { return Infinity; }
        if (Math.abs(x) < pow2(-54)) { return x; }
        if (x > pow2(200)) { return out(lnOfNumber(x)); }
        return out(lnOf(ONE + fixed(x)));
      },
      log2: function (x) {
        x = Number(x);
        if (x !== x || x < 0) { return NaN; }
        if (x === 0) { return -Infinity; }
        if (x === Infinity) { return Infinity; }
        return out(div(lnOfNumber(x), ln2()));
      },
      log10: function (x) {
        x = Number(x);
        if (x !== x || x < 0) { return NaN; }
        if (x === 0) { return -Infinity; }
        if (x === Infinity) { return Infinity; }
        return out(div(lnOfNumber(x), ln10()));
      },
      sin: function (x) {
        x = Number(x);
        if (special(x)) { return NaN; }
        if (Math.abs(x) < TINY) { return x; }
        var at = turned(x), both = sinCos(at[1]);
        return out(at[0] === 0 ? both[0] : at[0] === 1 ? both[1] : at[0] === 2 ? -both[0] : -both[1]);
      },
      cos: function (x) {
        x = Number(x);
        if (special(x)) { return NaN; }
        if (Math.abs(x) < TINY) { return 1; }
        var at = turned(x), both = sinCos(at[1]);
        return out(at[0] === 0 ? both[1] : at[0] === 1 ? -both[0] : at[0] === 2 ? -both[1] : both[0]);
      },
      tan: function (x) {
        x = Number(x);
        if (special(x)) { return NaN; }
        if (Math.abs(x) < TINY) { return x; }
        var at = turned(x), both = sinCos(at[1]);
        return out(at[0] % 2 === 0 ? div(both[0], both[1]) : -div(both[1], both[0]));
      },
      atan: function (x) {
        x = Number(x);
        if (x !== x) { return NaN; }
        if (Math.abs(x) < TINY) { return x; }
        if (Math.abs(x) > pow2(200)) { return out(x > 0 ? pi() >> 1n : -(pi() >> 1n)); }
        return out(atanFixed(fixed(x)));
      },
      asin: function (x) {
        x = Number(x);
        if (x !== x || x > 1 || x < -1) { return NaN; }
        if (Math.abs(x) < TINY) { return x; }
        if (Math.abs(x) === 1) { return out(x > 0 ? pi() >> 1n : -(pi() >> 1n)); }
        var t = fixed(x);
        return out(atanFixed(div(t, rootOf(ONE - mul(t, t)))));
      },
      acos: function (x) {
        x = Number(x);
        if (x !== x || x > 1 || x < -1) { return NaN; }
        if (x === 1) { return 0; }
        if (x === -1) { return out(pi()); }
        var t = fixed(x);
        return out((pi() >> 1n) - atanFixed(div(t, rootOf(ONE - mul(t, t)))));
      },
      atan2: function (y, x) {
        y = Number(y); x = Number(x);
        if (x !== x || y !== y) { return NaN; }
        var down = y < 0 || (y === 0 && 1 / y < 0), left = x < 0 || (x === 0 && 1 / x < 0), turn;
        if (y === 0) { return left ? (down ? -S.PI : S.PI) : (down ? -0 : 0); }
        if (x === 0) { return down ? -S.PI / 2 : S.PI / 2; }
        if (Math.abs(y) === Infinity) {
          turn = Math.abs(x) === Infinity ? (left ? 3n * pi() >> 2n : pi() >> 2n) : pi() >> 1n;
          return out(down ? -turn : turn);
        }
        if (Math.abs(x) === Infinity) { return left ? (down ? -S.PI : S.PI) : (down ? -0 : 0); }
        // The ratio as a fixed number, from the two exact numbers.
        var a = parts(Math.abs(y)), b = parts(Math.abs(x)), by = a.e - b.e + WN, steep = by > 2 * WN, flat = by < -WN;
        var angle;
        // So flat that the angle is the ratio itself, to more places than are kept here.
        if (!left && Math.abs(y / x) < pow2(-100)) { return y / x; }
        if (steep) { angle = pi() >> 1n; }
        else if (flat) { angle = 0n; }
        else { angle = atanFixed(by >= 0 ? (a.m << BigInt(by)) / b.m : a.m / (b.m << BigInt(-by))); }
        if (left) { angle = pi() - angle; }
        return out(down ? -angle : angle);
      },
      sinh: function (x) {
        x = Number(x);
        if (x !== x || Math.abs(x) === Infinity) { return x; }
        if (Math.abs(x) < TINY) { return x; }
        if (Math.abs(x) > 711) { return x > 0 ? Infinity : -Infinity; }
        var both = bothExp(Math.abs(x)), value = nearest(both[0] - both[1], both[2] - 1 - WN);
        return x < 0 ? -value : value;
      },
      cosh: function (x) {
        x = Number(x);
        if (x !== x) { return NaN; }
        if (Math.abs(x) > 711) { return Infinity; }
        var both = bothExp(Math.abs(x));
        return nearest(both[0] + both[1], both[2] - 1 - WN);
      },
      tanh: function (x) {
        x = Number(x);
        if (x !== x) { return NaN; }
        if (Math.abs(x) < TINY) { return x; }
        if (Math.abs(x) > 40) { return x > 0 ? 1 : -1; }
        var both = bothExp(Math.abs(x)), value = out(div(both[0] - both[1], both[0] + both[1]));
        return x < 0 ? -value : value;
      },
      asinh: function (x) {
        x = Number(x);
        if (x !== x || Math.abs(x) === Infinity) { return x; }
        if (Math.abs(x) < TINY) { return x; }
        var size = Math.abs(x), value;
        if (size > pow2(100)) { value = out(lnOfNumber(size) + ln2()); }
        else { var t = fixed(size); value = out(lnOf(t + rootOf(mul(t, t) + ONE))); }
        return x < 0 ? -value : value;
      },
      acosh: function (x) {
        x = Number(x);
        if (x !== x || x < 1) { return NaN; }
        if (x === Infinity) { return Infinity; }
        if (x === 1) { return 0; }
        if (x > pow2(100)) { return out(lnOfNumber(x) + ln2()); }
        var t = fixed(x);
        return out(lnOf(t + rootOf(mul(t, t) - ONE)));
      },
      atanh: function (x) {
        x = Number(x);
        if (x !== x || x > 1 || x < -1) { return NaN; }
        if (Math.abs(x) === 1) { return x > 0 ? Infinity : -Infinity; }
        if (Math.abs(x) < TINY) { return x; }
        var t = fixed(x);
        return out(lnOf(div(ONE + t, ONE - t)) >> 1n);
      },
      cbrt: function (x) {
        x = Number(x);
        if (x !== x || x === 0 || Math.abs(x) === Infinity) { return x; }
        var e = expOf(lnOfNumber(Math.abs(x)) / 3n), value = nearest(e[0], e[1] - WN);
        return x < 0 ? -value : value;
      },
      hypot: function () {
        var list = Array.prototype.slice.call(arguments).map(Number), i;
        for (i = 0; i < list.length; i++) { if (Math.abs(list[i]) === Infinity) { return Infinity; } }
        for (i = 0; i < list.length; i++) { if (list[i] !== list[i]) { return NaN; } }
        list = list.filter(function (one) { return one !== 0; });
        if (!list.length) { return 0; }
        // Whole numbers whose squares add up below 2^53: the device's own arithmetic is exact there.
        var whole = 0;
        for (i = 0; i < list.length && whole >= 0; i++) { whole = Number.isInteger(list[i]) && Math.abs(list[i]) < 67108864 ? whole + list[i] * list[i] : -1; }
        if (whole >= 0 && whole < 9007199254740992) { return Math.sqrt(whole); }
        var held = list.map(parts), low = Math.min.apply(null, held.map(function (p) { return p.e; })), sum = 0n;
        held.forEach(function (p) { var m = p.m << BigInt(p.e - low); sum += m * m; });
        var wide = sum << 128n, r = isqrt(wide);
        return nearest(r * r === wide ? r << 1n : (r << 1n) | 1n, low - 65);
      },
      pow: function (x, y) {
        x = Number(x); y = Number(y);
        if (y !== y) { return NaN; }
        if (y === 0) { return 1; }
        if (x !== x) { return NaN; }
        var odd = isOdd(y), size = Math.abs(x), minus = (x < 0 || (x === 0 && 1 / x < 0)) && odd;
        if (size === Infinity) { return y > 0 ? (minus ? -Infinity : Infinity) : (minus ? -0 : 0); }
        if (size === 0) { return y > 0 ? (minus ? -0 : 0) : (minus ? -Infinity : Infinity); }
        if (Math.abs(y) === Infinity) { return size === 1 ? NaN : (size > 1) === (y > 0) ? Infinity : 0; }
        if (x < 0 && Math.floor(y) !== y) { return NaN; }
        var value;
        if (y === 1) { value = size; }
        else if (y === 2) { value = size * size; }
        else if (y === -1) { value = 1 / size; }
        else if (y === 0.5) { value = Math.sqrt(size); }
        else if (size === 1) { value = 1; }
        else {
          value = -1;
          // A whole number to a whole power, while the product stays exact.
          if (Number.isInteger(size) && Number.isInteger(y) && y > 0 && y <= 64) {
            value = 1;
            for (var i = 0; i < y && value >= 0; i++) { value = value * size < 9007199254740992 ? value * size : -1; }
          }
          // Any number to a whole power is an exact fraction: it is worked out whole and rounded once.
          if (value < 0 && Number.isInteger(y) && Math.abs(y) <= 1024) {
            var base = parts(size), up = base.e, times = Math.abs(y);
            while (base.m % 2n === 0n) { base.m >>= 1n; up += 1; }
            if (bitsOf(base.m) * times <= 16384) {
              var whole = base.m ** BigInt(times);
              if (y > 0) { value = nearest(whole, up * times); }
              else {
                var wide = bitsOf(whole) + 128, q = (1n << BigInt(wide)) / whole;
                value = nearest(q * whole === (1n << BigInt(wide)) ? q << 1n : (q << 1n) | 1n, -wide - 1 - up * times);
              }
            }
          }
          if (value < 0) {
            var p = parts(y), t = lnOfNumber(size) * p.m, by = p.e;
            t = by >= 0 ? t << BigInt(by) : t >> BigInt(-by);
            if (y < 0) { t = -t; }
            if (t > 800n * ONE) { value = Infinity; }
            else if (t < -800n * ONE) { value = 0; }
            else { var e = expOf(t); value = nearest(e[0], e[1] - WN); }
          }
        }
        return minus ? -value : value;
      },
      random: function () {
        throw new Error("Math.random gives another number every time, and a check gives the same answer every time it runs. For a simulation, random(seed) gives numbers that look random and are the same every time: var next = random(7); next() is from 0 up to 1.");
      }
    };
    // ln of one of the computer's numbers above zero, exactly placed whatever its size.
    function lnOfNumber(x) {
      var p = parts(x), bits = bitsOf(p.m), f = p.m << BigInt(WN - bits + 1);          // from 1 up to 2, as a fixed number
      return lnOf(f) + BigInt(p.e + bits - 1) * ln2();
    }
    // e^x and e^-x for x above zero, on one scale: [a, b, k] with e^x = a × 2^(k - W) and e^-x = b × 2^(k - W).
    function bothExp(x) {
      var t = fixed(x), up = expOf(t), down = expOf(-t), apart = up[1] - down[1];
      return [up[0], apart > 2 * WN ? 0n : down[0] >> BigInt(apart), up[1]];
    }
    return S;
  })();


  /* ---------- angles: exact sines, cosines and tangents, and every angle that has one ---------- */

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
      var near = steadyMath[name](approx(x)) * 180 / Math.PI, steps = Math.round(near / 0.75), found = false;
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
  // Where the whiskers of a box plot end when its outliers are marked apart: the least and the greatest of the
  // values that are not outliers, as [low, high].
  Numbers.prototype.whiskers = function (how) {
    var reach = this.iqr(how).mul(F(3, 2)), low = this.q1(how).sub(reach), high = this.q3(how).add(reach);
    var inside = this.sorted().filter(function (x) { return !x.lt(low) && !x.gt(high); });
    return [inside[0], inside[inside.length - 1]];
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

  // --- zeros, areas and turning points found by trying numbers ---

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


  // --- a number written out inside an answer a check builds ---


  // --- scientific notation ---

  // A number as a number from 1 up to 10 times a power of ten: scientific(160000000) has .mantissa 8/5 and .power 8.
  function sciParts(value) {
    if (value.n === 0n) { return { mantissa: F(0), power: 0 }; }
    var size = value.abs(), power = String(size.n).length - String(size.d).length, mantissa = size.div(F(10).pow(power));
    if (mantissa.lt(1)) { power -= 1; mantissa = mantissa.mul(10); }
    if (mantissa.ge(10)) { power += 1; mantissa = mantissa.div(10); }
    return { mantissa: value.n < 0n ? mantissa.neg() : mantissa, power: power };
  }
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

  // A chart of jobs against time, worked out: each job as { name, start, end, critical }, where the scale ends and
  // what each of its lines counts. Jobs given the way Schedule takes them start as soon as they can, and the ones
  // with no time to spare are critical. What cannot be set out is a note.
  function ganttOf(figure) {
    var out = { rows: [], notes: [], end: 0, step: 1 }, list = figure && figure.gantt;
    if (!Array.isArray(list) || !list.length) { return out; }
    try {
      if (list.every(function (one) { return typeof one === "string"; })) {
        var plan = Schedule(list);
        list.forEach(function (one) {
          var name = String(partsOf(one)[0]).trim();
          out.rows.push({ name: name, start: plan.start(name).toNumber(), end: plan.finish(name).toNumber(), critical: plan.slack(name).eq(F(0)) && plan.finish(name).cmp(plan.start(name)) > 0 });
        });
      } else {
        list.forEach(function (one) {
          if (!Array.isArray(one) || one.length !== 3) { throw new Error("a job is its name, when it starts and when it ends, as [\"A\", 0, 3] is."); }
          var start = parseAnswer(String(one[1])).toNumber(), end = parseAnswer(String(one[2])).toNumber();
          if (!(start >= 0 && end > start)) { throw new Error("the job " + (typeof one[0] === "string" ? one[0] : "") + " ends after it starts, and starts at 0 or later."); }
          out.rows.push({ name: one[0], start: start, end: end, critical: false });
        });
      }
    } catch (error) {
      out.rows = [];
      var why = String(error.message).replace(/^Schedule: /, "").replace(/^Schedule takes its jobs, /, "A chart takes its jobs, ").replace(/Schedule\(\[/, "gantt = [").replace(/\]\)\.$/, "].");
      out.notes.push("the jobs of the chart cannot be set out. " + why.charAt(0).toUpperCase() + why.slice(1));
      return out;
    }
    out.end = Math.max.apply(null, out.rows.map(function (job) { return job.end; }));
    // With no step given, the scale counts by 1, or by the first of 2, 5, 10, 20, 50 and so on that keeps it to 16 lines.
    var need = out.end / 16, power = Math.pow(10, Math.floor(Math.log(Math.max(need, 1)) / Math.LN10 + 1e-9));
    var fair = need <= 1 ? 1 : [1, 2, 5, 10].map(function (times) { return times * power; }).filter(function (size) { return size >= need - 1e-9; })[0];
    out.step = fair;
    if (figure.step !== undefined) {
      var asked = NaN;
      try { asked = parseAnswer(String(figure.step)).toNumber(); } catch (error) { asked = NaN; }
      if (asked > 0 && out.end / asked <= 24 + 1e-9) { out.step = asked; }
      else {
        out.notes.push("a scale of time from 0 to " + show(F(Math.round(out.end * 1000), 1000)) + " in steps of " + figure.step + " would have more than 24 lines. Use a larger step, such as step = " + fair +
          ", or leave step out.");
      }
    }
    return out;
  }

  // --- pictures of structure: a network, sets, a tree, a mapping, a machine, a circuit, bricks and tiles ---

  // The length a road is written with, or "" where it has none: "AB 4" has 4.
  function roadLength(one) {
    var parts = partsOf(one);
    return parts && parts.length > 1 && looksNumber(parts[parts.length - 1]) ? String(parts[parts.length - 1]).trim() : "";
  }
  function pairKey(a, b) { return a < b ? a + "\u0000" + b : b + "\u0000" + a; }
  function startUpper(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  // How far a point is from the stretch between two others.
  function farFrom(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy;
    var along = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0;
    return Math.sqrt(Math.pow(p[0] - a[0] - along * dx, 2) + Math.pow(p[1] - a[1] - along * dy, 2));
  }

  // A network set out to draw: its places, each with where it stands, and its roads, each with its length as it is
  // written and whether it is marked. Places stand where `places` says, or evenly round a circle from the top in
  // the order the roads name them. highlight = "tree" marks the shortest tree, highlight = ["AB", "BC"] the roads
  // named, and shortest = ["A", "E"] the shortest way between two places. With as = "jobs" the network is a
  // project: a box for each job, and an arrow to each job from the ones it waits on. What cannot be drawn is a note.
  function networkOf(figure) {
    var out = { places: [], roads: [], arrows: !!figure && figure.arrows === true, jobs: false, notes: [] }, list = figure && figure.network;
    if (!Array.isArray(list) || !list.length) { return out; }
    if (figure.as === "jobs") { return jobsNetwork(figure, out); }
    var web;
    try { web = Network(list); }
    catch (error) {
      out.notes.push("the roads of the network cannot be read. " + String(error.message).replace(/^Network takes/, "A network takes").replace(/Network\(\[/, "network = [").replace(/\]\)\./, "]."));
      return out;
    }
    var names = web.names, spot = {}, marked = {}, seen = {}, twice = null;
    if (names.length > 12) { out.notes.push("a network is drawn with at most 12 places, and this one has " + names.length + "."); return out; }
    web.roads.forEach(function (road) { var key = pairKey(road.a, road.b); if (seen[key] && !twice) { twice = road; } seen[key] = true; });
    if (twice) { out.notes.push("two roads join " + twice.a + " and " + twice.b + ", and the picture draws one road between two places."); return out; }
    if (figure.places !== undefined) {
      var given = figure.places, how = "places says where each place of the network stands, across and then up, as places = { A = [0, 0], B = [4, 0], C = [2, 3] }.";
      if (!given || typeof given !== "object" || Array.isArray(given)) { out.notes.push(how); return out; }
      var missing = names.filter(function (name) { return !has(given, name); }), extra = Object.keys(given).filter(function (name) { return names.indexOf(name) < 0; });
      if (missing.length) { out.notes.push(how + " It leaves out " + listed(missing) + "."); return out; }
      if (extra.length) { out.notes.push(how + " It places " + listed(extra) + ", which no road reaches."); return out; }
      var bad = names.filter(function (name) {
        var at = given[name], x = NaN, y = NaN;
        if (Array.isArray(at) && at.length === 2) { try { x = parseAnswer(String(at[0])).toNumber(); y = parseAnswer(String(at[1])).toNumber(); } catch (error) { x = NaN; } }
        spot[name] = [x, y];
        return !(isFinite(x) && isFinite(y));
      });
      if (bad.length) { out.notes.push(how + " " + listed(bad) + " " + (bad.length > 1 ? "are" : "is") + " not placed by two numbers."); return out; }
    } else {
      names.forEach(function (name, at) { var turn = 2 * Math.PI * at / names.length; spot[name] = [Math.sin(turn), Math.cos(turn)]; });
    }
    // The places are set in a square one unit across, so that the page draws them at the size it likes.
    var xs = names.map(function (name) { return spot[name][0]; }), ys = names.map(function (name) { return spot[name][1]; });
    var left = Math.min.apply(null, xs), low = Math.min.apply(null, ys), span = Math.max(Math.max.apply(null, xs) - left, Math.max.apply(null, ys) - low) || 1;
    names.forEach(function (name) { spot[name] = [(spot[name][0] - left) / span, (spot[name][1] - low) / span]; });
    for (var i = 0; i < names.length; i++) {
      for (var j = i + 1; j < names.length; j++) {
        if (farFrom(spot[names[i]], spot[names[j]], spot[names[j]]) < 0.07) {
          out.notes.push(names[i] + " and " + names[j] + " stand at one spot, or too near to tell apart. Move one of them.");
          return out;
        }
      }
    }
    var through = null;
    web.roads.forEach(function (road) {
      names.forEach(function (name) {
        if (!through && name !== road.a && name !== road.b && farFrom(spot[name], spot[road.a], spot[road.b]) < 0.045) { through = [road, name]; }
      });
    });
    if (through) {
      out.notes.push("the road from " + through[0].a + " to " + through[0].b + " runs through " + through[1] + ", so the picture would show two roads there. Move one of the places.");
      return out;
    }
    function mark(a, b, what) {
      if (!seen[pairKey(a, b)]) { out.notes.push(what + " names a road from " + a + " to " + b + ", and the network has none."); return; }
      marked[pairKey(a, b)] = true;
    }
    if (figure.highlight === "tree") {
      try {
        var kept = web.tree().roads;
        web.roads.forEach(function (road) { if (kept.indexOf(road.name) >= 0) { marked[pairKey(road.a, road.b)] = true; } });
      } catch (error) {
        out.notes.push('highlight = "tree" marks the roads of the shortest tree. ' + String(error.message).replace(/^tree: t/, "T")
          .replace(/, so a problem cannot ask which roads it has\. Ask for its length: tree\(\)\.weight\./, ', so the picture cannot say which it is. Name the roads of one: highlight = ["AB", "BC"].'));
      }
    }
    if (figure.shortest !== undefined) {
      var ends = figure.shortest;
      if (!Array.isArray(ends) || ends.length !== 2) { out.notes.push('shortest marks the shortest way between two places, as shortest = ["A", "E"].'); }
      else {
        try {
          var way = web.shortest(String(ends[0]), String(ends[1])).path;
          for (var k = 1; k < way.length; k++) { marked[pairKey(way[k - 1], way[k])] = true; }
        } catch (error) {
          out.notes.push("shortest marks the shortest way between two places. " + String(error.message).replace(/^shortest: n/, "N").replace(/^shortest takes/, "It takes")
            .replace(/, so a problem cannot ask which it is\. Ask for its length: shortest\(\.\.\.\)\.length\./, ', so the picture cannot say which it is. Name the roads of one: highlight = ["AB", "BC"].'));
        }
      }
    }
    if (Array.isArray(figure.highlight)) {
      figure.highlight.forEach(function (one) {
        var road = null;
        try { road = Network([String(one)]).roads[0]; } catch (error) { road = null; }
        if (!road) { out.notes.push('highlight lists the roads to mark, each by its two ends, as highlight = ["AB", "BC"], or is "tree" for the shortest tree.'); return; }
        mark(road.a, road.b, "highlight");
      });
    }
    out.places = names.map(function (name) { return { name: name, x: spot[name][0], y: spot[name][1] }; });
    out.roads = web.roads.map(function (road, at) {
      return { a: road.a, b: road.b, label: figure.weights === false ? "" : roadLength(list[at]), marked: !!marked[pairKey(road.a, road.b)], bend: 0 };
    });
    return out;
  }
  // A project as a network: each job in the column of the longest chain of jobs before it, with its time.
  function jobsNetwork(figure, out) {
    var plan, list = figure.network;
    try { plan = Schedule(list); }
    catch (error) {
      out.notes.push("the jobs of the network cannot be set out. " + startUpper(String(error.message).replace(/^Schedule: /, "").replace(/^Schedule takes its jobs, /, "A network of jobs takes them, ")
        .replace(/Schedule\(\[/, "network = [").replace(/\]\)\.$/, "].")));
      return out;
    }
    var names = list.map(function (one) { return String(partsOf(one)[0]).trim(); }), depth = {}, layers = [], spot = {};
    if (names.length > 12) { out.notes.push("a network of jobs is drawn with at most 12 jobs, and this one has " + names.length + "."); return out; }
    plan.order.forEach(function (name) {
      depth[name] = plan.jobs[name].after.reduce(function (deep, other) { return Math.max(deep, depth[other] + 1); }, 0);
    });
    names.forEach(function (name) { (layers[depth[name]] = layers[depth[name]] || []).push(name); });
    if (layers.length > 7) { out.notes.push("a network of jobs is drawn with at most 7 jobs in a chain, and this one has " + layers.length + "."); return out; }
    layers.forEach(function (layer, column) {
      layer.forEach(function (name, at) { spot[name] = [column, (layer.length - 1) / 2 - at]; });
    });
    function tight(name) { return plan.slack(name).eq(F(0)); }
    out.arrows = true;
    out.jobs = true;
    out.places = names.map(function (name) {
      return { name: name, x: spot[name][0], y: spot[name][1], time: show(plan.jobs[name].time), critical: figure.critical === true && tight(name) };
    });
    names.forEach(function (name) {
      plan.jobs[name].after.forEach(function (other) {
        // An arrow that would run through the box of a job between its ends is bent round it.
        var blocked = names.some(function (one) { return one !== name && one !== other && farFrom(spot[one], spot[other], spot[name]) < 0.35; });
        out.roads.push({ a: other, b: name, label: "", bend: blocked ? 1 : 0,
          marked: figure.critical === true && tight(name) && tight(other) && plan.finish(other).eq(plan.start(name)) });
      });
    });
    return out;
  }

  // The parts of a Venn diagram of two or three sets, by the sets each is in.
  var VENN_PARTS = { 2: ["A", "B", "AB"], 3: ["A", "B", "C", "AB", "AC", "BC", "ABC"] };
  // A Venn diagram: which of its parts are shaded, worked out from a statement about its sets where shade is one,
  // "A and not B". { count, parts, shaded: { A: true, ... , none: false }, notes }.
  function vennOf(figure) {
    var names = figure && Array.isArray(figure.venn) ? figure.venn : [], out = { count: names.length, parts: [], shaded: {}, notes: [] };
    if (names.length !== 2 && names.length !== 3) { return out; }
    var parts = VENN_PARTS[names.length], letters = ["A", "B", "C"].slice(0, names.length), every = parts.concat("none");
    out.parts = parts;
    var how = "The parts of this diagram are " + parts.join(", ") + " and none: " + (names.length === 2 ? "AB is in both sets" : "AB is in the first two sets only, ABC in all three") + ", and none is outside them all.";
    if (figure.inside !== undefined) {
      if (!figure.inside || typeof figure.inside !== "object" || Array.isArray(figure.inside)) { out.notes.push("inside says what each part of the diagram holds, as inside = { A = 15, AB = 7, B = 11, none = 7 }."); }
      else {
        var stray = Object.keys(figure.inside).filter(function (key) { return every.indexOf(key) < 0; });
        if (stray.length) { out.notes.push("inside names " + listed(stray) + ", which " + (stray.length > 1 ? "are" : "is") + " not a part of the diagram. " + how); }
      }
    }
    var shade = figure.shade;
    if (typeof shade === "string") {
      var tree = null;
      try { tree = readLogic(shade.replace(/\\cap(?![A-Za-z])|∩/g, "∧").replace(/\\cup(?![A-Za-z])|∪/g, "∨")); }
      catch (error) { out.notes.push('shade is a statement about the sets, as shade = "A and not B", or the parts to shade, as shade = ["A", "AB"]. ' + JSON.stringify(shade) + " cannot be read: " + error.message + "."); }
      if (tree) {
        var strange = logicLetters(tree, []).filter(function (letter) { return letters.indexOf(letter) < 0; });
        if (strange.length) { out.notes.push("shade speaks of " + listed(strange) + ", and the sets of this diagram are " + listed(letters) + ", in the order they are named."); }
        else {
          every.forEach(function (key) {
            var values = {};
            letters.forEach(function (letter) { values[letter] = key !== "none" && key.indexOf(letter) >= 0; });
            out.shaded[key] = logicValue(tree, values);
          });
        }
      }
    } else if (Array.isArray(shade)) {
      var wrong = shade.filter(function (key) { return every.indexOf(key) < 0; });
      if (wrong.length) { out.notes.push("shade names " + listed(wrong.map(String)) + ", which " + (wrong.length > 1 ? "are" : "is") + " not a part of the diagram. " + how); }
      else { shade.forEach(function (key) { out.shaded[key] = true; }); }
    }
    return out;
  }

  function branchesOf(list, doing) {
    var how = doing + ' takes the branches of a tree, each with where it leads, its chance and the branches after it: [{ to = "R", p = "3/5", then = [...] }, { to = "B", p = "2/5" }].';
    if (!Array.isArray(list) || !list.length) { throw new Error(how); }
    return list.map(function (one) {
      if (!one || typeof one !== "object" || Array.isArray(one) || one.to === undefined) { throw new Error(how); }
      return { to: typeof one.to === "object" && one.to !== null ? one.to : String(one.to), p: one.p === undefined ? "" : String(one.p).trim(), then: one.then === undefined ? [] : branchesOf(one.then, doing) };
    });
  }
  function branchName(to) { return typeof to === "string" ? to : String(to.en !== undefined ? to.en : to[Object.keys(to)[0]]); }
  // A tree set out to draw: every branch with the column it ends in, how far down it stands and the branch it
  // grows from. A node's branches have chances that add up to 1.
  function treeOf(figure) {
    var out = { nodes: [], leaves: 0, deep: 0, notes: [] }, list;
    try { list = branchesOf(figure && figure.tree, "tree"); }
    catch (error) { out.notes.push(String(error.message).replace(/^tree takes/, "tree is")); return out; }
    (function walk(branches, parent, depth, trail, chance) {
      var slots = [], known = [], open = false;
      branches.forEach(function (one) {
        var mine = null;
        if (chance !== null && one.p !== "" && one.p !== "?") { try { mine = chance.mul(fractionOf(one.p, "tree")); } catch (error) { mine = null; } }
        var at = out.nodes.length, node = { to: one.to, p: one.p, parent: parent, depth: depth, y: 0, end: !one.then.length, chance: mine };
        out.nodes.push(node);
        out.deep = Math.max(out.deep, depth);
        if (one.then.length) { node.y = walk(one.then, at, depth + 1, trail.concat(branchName(one.to)), mine); } else { node.y = out.leaves++; }
        slots.push(node.y);
        if (one.p === "" || one.p === "?") { open = true; } else { try { known.push(fractionOf(one.p, "tree")); } catch (error) { open = true; } }
      });
      var written = branches.filter(function (one) { return one.p !== ""; }).length;
      if (written && written < branches.length) {
        out.notes.push("the branches " + (trail.length ? "after " + trail.join(", ") : "at the start") + " have a chance on some and none on others. Write \"?\" on a branch whose chance is asked for.");
      } else if (!open && known.length && !added(known).eq(F(1))) {
        out.notes.push("the branches " + (trail.length ? "after " + trail.join(", ") : "at the start") + " have chances of " + listed(known.map(function (p) { return show(p); })) +
          ", which add up to " + show(added(known)) + " and not to 1.");
      }
      return (slots[0] + slots[slots.length - 1]) / 2;
    })(list, -1, 1, [], F(1));
    if (out.leaves > 16) { out.notes.push("a tree is drawn with at most 16 ends, and this one has " + out.leaves + "."); }
    if (out.deep > 4) { out.notes.push("a tree is drawn with at most 4 stages, and this one has " + out.deep + "."); }
    return out;
  }
  // A factor tree set out to draw: the number at the top, split in two again and again until every end is prime.
  // Each split takes out the smallest prime, unless split says how the top number is split first.
  function factorTreeOf(figure) {
    var out = { nodes: [], leaves: 0, deep: 0, notes: [] }, top = Number(figure && figure.factor_tree);
    if (!(Number.isInteger(top) && top >= 4 && top <= 100000)) { return out; }
    function least(n) { for (var p = 2; p * p <= n; p++) { if (n % p === 0) { return p; } } return n; }
    var first = null;
    if (figure.split !== undefined) {
      var pair = Array.isArray(figure.split) ? figure.split.map(Number) : [];
      if (pair.length !== 2 || !pair.every(function (one) { return Number.isInteger(one) && one > 1; }) || pair[0] * pair[1] !== top) {
        out.notes.push("split says how " + top + " is split first: two whole numbers above 1 whose product is " + top + ", as split = [" + least(top) + ", " + top / least(top) + "].");
      } else { first = pair; }
    }
    if (least(top) === top) { out.notes.push(top + " is prime, so a factor tree of it has nothing to split."); return out; }
    (function grow(value, parent, depth, pair) {
      var at = out.nodes.length, node = { value: value, parent: parent, depth: depth, x: 0, prime: least(value) === value };
      out.nodes.push(node);
      out.deep = Math.max(out.deep, depth);
      if (node.prime) { node.x = out.leaves++; return node.x; }
      var parts = pair || [least(value), value / least(value)];
      var a = grow(parts[0], at, depth + 1, null), b = grow(parts[1], at, depth + 1, null);
      node.x = (a + b) / 2;
      return node.x;
    })(top, -1, 0, first);
    if (out.leaves > 14 || out.deep > 9) { out.notes.push(top + " has " + out.leaves + " prime factors, and a factor tree is drawn with at most 14 ends."); }
    return out;
  }

  // Relation(pairs) is a set of pairs, each an input and its output: Relation([[1, 4], [2, 5], [1, 6]]).
  // .function() says whether every input has one output, .oneToOne() whether every output also has one input,
  // and .domain() and .range() list the inputs and the outputs, each once.
  function Pairs(list) { this.list = list; }
  function relationPairs(pairs, doing) {
    var how = doing + " takes pairs, each an input and its output: [[1, 4], [2, 5], [3, 6]].";
    if (!Array.isArray(pairs) || !pairs.length) { throw new Error(how); }
    return pairs.map(function (one) {
      if (!Array.isArray(one) || one.length !== 2 || one.some(function (side) { return side === null || typeof side === "object" || String(side).trim() === ""; })) { throw new Error(how); }
      return one.map(function (side) { return String(side).trim(); });
    });
  }
  // Two things written in a pair are the same thing where they are the same number: 0.5 and 1/2.
  function sameItem(a, b) {
    if (a === b) { return true; }
    try { return parseAnswer(a).eq(parseAnswer(b)); } catch (error) { return false; }
  }
  function onceEach(items) {
    var found = [];
    items.forEach(function (item) { if (!found.some(function (one) { return sameItem(one, item); })) { found.push(item); } });
    return found;
  }
  // List items go straight to sameOne, so keep exact integers as fractions too.
  function itemValue(text) { try { return parseAnswer(text); } catch (error) { return text; } }
  Pairs.prototype.inputs = function () { return onceEach(this.list.map(function (one) { return one[0]; })); };
  Pairs.prototype.outputs = function (input) {
    if (input === undefined) { return onceEach(this.list.map(function (one) { return one[1]; })); }
    return onceEach(this.list.filter(function (one) { return sameItem(one[0], String(input).trim()); }).map(function (one) { return one[1]; }));
  };
  Pairs.prototype.function = function () { var self = this; return this.inputs().every(function (input) { return self.outputs(input).length === 1; }); };
  Pairs.prototype.oneToOne = function () {
    var list = this.list;
    return this.function() && this.outputs().every(function (output) { return onceEach(list.filter(function (one) { return sameItem(one[1], output); }).map(function (one) { return one[0]; })).length === 1; });
  };
  Pairs.prototype.domain = function () { return new List(this.inputs().map(itemValue), true); };
  Pairs.prototype.range = function () { return new List(this.outputs().map(itemValue), true); };
  // A mapping diagram set out to draw: the inputs and the outputs, each once and in the order they are met, and
  // an arrow for each pair by where its ends stand.
  function mappingOf(figure) {
    var out = { left: [], right: [], arrows: [], notes: [] }, relation;
    try { relation = new Pairs(relationPairs(figure && figure.mapping, "mapping")); }
    catch (error) { out.notes.push(String(error.message).replace(/^mapping takes pairs/, "mapping is its pairs")); return out; }
    out.left = relation.inputs();
    out.right = relation.outputs();
    if (out.left.length > 8 || out.right.length > 8) { out.notes.push("a mapping diagram is drawn with at most 8 things on a side."); }
    relation.list.forEach(function (one) {
      var from = -1, to = -1;
      out.left.forEach(function (item, at) { if (from < 0 && sameItem(item, one[0])) { from = at; } });
      out.right.forEach(function (item, at) { if (to < 0 && sameItem(item, one[1])) { to = at; } });
      if (!out.arrows.some(function (arrow) { return arrow[0] === from && arrow[1] === to; })) { out.arrows.push([from, to]); }
    });
    return out;
  }

  // Machine(rules) is a function machine: what goes in passes through each rule in turn. A rule is a sign and a
  // number: "+ 2", "- 5", "× 3", "÷ 4", "^ 2". .out(4) is what comes out when 4 goes in, and .in(14) what went in
  // when 14 comes out. .out(P("x")) is the rule as an expression.
  function Rules(list) { this.list = list; }
  var RULE = /^\s*(\+|[-−–]|×|\*|·|x|÷|\/|:|\^)\s*(.+?)\s*$/;
  function ruleOf(text, doing) {
    var m = RULE.exec(String(text)), size = null;
    if (m) { try { size = fractionOf(m[2].replace(/[−–]/g, "-"), doing); } catch (error) { size = null; } }
    if (!size) { throw new Error(doing + ' takes rules, each a sign and a number: ["× 3", "+ 2"]. The signs are + - × ÷ and ^. ' + JSON.stringify(String(text)) + " is not one."); }
    var sign = m[1] === "+" ? "+" : /[-−–]/.test(m[1]) ? "-" : /[×*·x]/.test(m[1]) ? "*" : m[1] === "^" ? "^" : "/";
    if (sign === "/" && size.n === 0n) { throw new Error(doing + ": a rule cannot divide by 0."); }
    if (sign === "^" && (size.d !== 1n || size.n < 0n || size.n > 6n)) { throw new Error(doing + ": a rule raises to a whole power from 0 to 6."); }
    return { sign: sign, size: size };
  }
  Rules.prototype.out = function (input) {
    var value = input instanceof Poly ? input : taken(input, "out");
    this.list.forEach(function (rule) {
      value = rule.sign === "+" ? value.add(rule.size) : rule.sign === "-" ? value.sub(rule.size) : rule.sign === "*" ? value.mul(rule.size) :
        rule.sign === "/" ? value.div(rule.size) : value.pow(Number(rule.size.n));
    });
    return value;
  };
  Rules.prototype.in = function (output) {
    var value = taken(output, "in");
    this.list.slice().reverse().forEach(function (rule) {
      if (rule.sign === "^") { throw new Error("in: a rule that raises to a power cannot be run backwards to one number."); }
      if (rule.sign === "*" && rule.size.n === 0n) { throw new Error("in: a rule that multiplies by 0 cannot be run backwards."); }
      value = rule.sign === "+" ? value.sub(rule.size) : rule.sign === "-" ? value.add(rule.size) : rule.sign === "*" ? value.div(rule.size) : value.mul(rule.size);
    });
    return value;
  };
  // A function machine set out to draw. What it shows going in and coming out has to agree with its rules.
  function machineOf(figure) {
    var out = { rules: [], notes: [] }, list = figure && Array.isArray(figure.machine) ? figure.machine : [], known = true;
    out.rules = list.map(function (one) { return String(one); });
    var rules = list.map(function (one) {
      if (String(one).trim() === "?" || String(one).trim() === "") { known = false; return null; }
      try { return ruleOf(one, "machine"); } catch (error) { out.notes.push(String(error.message).replace(/^machine takes rules, each/, "a rule of the machine is")); known = false; return null; }
    });
    function number(side) { try { return side === undefined || side === "" || side === "?" ? null : parseAnswer(String(side)); } catch (error) { return null; } }
    var ins = Array.isArray(figure.in) ? figure.in : [figure.in], outs = Array.isArray(figure.out) ? figure.out : [figure.out];
    ins.forEach(function (one, at) {
      var goes = number(one), comes = number(outs[at]);
      if (!(known && goes instanceof F && comes instanceof F && rules.length)) { return; }
      var real;
      try { real = new Rules(rules).out(goes); } catch (error) { out.notes.push("the machine cannot take " + show(goes) + ": " + error.message + "."); return; }
      if (!real.eq(comes)) { out.notes.push("the machine shows " + show(goes) + " going in and " + show(comes) + " coming out, and its rules turn " + show(goes) + " into " + show(real) + "."); }
    });
    return out;
  }

  // A circuit set out to draw from a statement of logic: a gate for each sign, in the column after the gates it
  // takes its wires from, and an input for each letter where it stands in the statement.
  var GATES = { and: "and", or: "or", not: "not", xor: "xor", nand: "nand", nor: "nor", iff: "xnor" };
  function circuitOf(figure) {
    var out = { inputs: [], gates: [], deep: 0, notes: [] }, tree;
    if (!figure || typeof figure.circuit !== "string") { return out; }
    try { tree = readLogic(figure.circuit); }
    catch (error) { out.notes.push("the statement of the circuit cannot be read: " + error.message + '. Write letters with not, and, or, xor, nand and nor between them, as circuit = "(p and q) or not r".'); return out; }
    var values = figure.inputs && typeof figure.inputs === "object" && !Array.isArray(figure.inputs) ? figure.inputs : {}, letters = logicLetters(tree, []);
    Object.keys(values).forEach(function (name) {
      if (letters.indexOf(name) < 0) { out.notes.push("inputs gives a value for " + name + ", and the circuit has no input of that name. Its inputs are " + listed(letters.slice().sort()) + "."); }
      else if ([0, 1, true, false].indexOf(values[name]) < 0) { out.notes.push("inputs gives each input 0 or 1, as inputs = { p = 1, q = 0 }."); }
    });
    var refused = false;
    // Each part of the statement, as { from: "input" | "gate", at }, with how far down the page its wire leaves.
    (function build(node) {
      if (node.op === "var") {
        var value = has(values, node.name) && [0, 1, true, false].indexOf(values[node.name]) >= 0 ? (values[node.name] === 1 || values[node.name] === true ? 1 : 0) : null;
        out.inputs.push({ name: node.name, y: out.inputs.length, value: value });
        return { from: "input", at: out.inputs.length - 1, y: out.inputs.length - 1, column: 0 };
      }
      if (!has(GATES, node.op)) {
        if (!refused) { out.notes.push("a circuit has no gate for if-then. Write the statement with not, and, or, xor, nand and nor: p -> q is (not p) or q."); }
        refused = true;
      }
      var wires = [build(node.a)].concat(node.b ? [build(node.b)] : []);
      var column = 1 + Math.max.apply(null, wires.map(function (wire) { return wire.column; }));
      var y = wires.reduce(function (sum, wire) { return sum + wire.y; }, 0) / wires.length;
      out.gates.push({ kind: GATES[node.op] || "and", column: column, y: y, wires: wires.map(function (wire) { return { from: wire.from, at: wire.at }; }) });
      out.deep = Math.max(out.deep, column);
      return { from: "gate", at: out.gates.length - 1, y: y, column: column };
    })(tree);
    if (out.inputs.length > 8) { out.notes.push("a circuit is drawn with at most 8 inputs, and this statement has " + out.inputs.length + " letters in it."); }
    if (out.deep > 5) { out.notes.push("a circuit is drawn with at most 5 gates in a row, and this statement nests " + out.deep + " deep."); }
    if (!out.gates.length) { out.notes.push("a circuit has a gate in it: a letter alone is a wire."); }
    // An output of 0 or 1 written at the end is what the gates give for the inputs shown.
    var shown = typeof figure.out === "number" || typeof figure.out === "string" ? String(figure.out).trim() : "";
    if (!out.notes.length && (shown === "0" || shown === "1") && out.inputs.every(function (input) { return input.value !== null; })) {
      var real = logicValue(tree, values) ? "1" : "0";
      if (real !== shown) { out.notes.push("the circuit shows an output of " + shown + ", and with these inputs its gates give " + real + "."); }
    }
    return out;
  }

  // bricks(rows) fills in a number pyramid: rows from the top down, each brick the sum of the two under it, and
  // "" or "?" for a brick to find. It gives the rows complete, bricks([[""], ["", ""], [3, 5, 4]])[0][0] is 17,
  // and refuses bricks that do not settle the rest, or that no pyramid has.
  function bricksOf(rows, doing) {
    var how = doing + ' takes the rows of a number pyramid from the top down, one brick more in each, with "" for a brick to find: [[""], ["", ""], [3, 5, 4]].';
    if (!Array.isArray(rows) || rows.length < 2 || !rows.every(function (row, at) { return Array.isArray(row) && row.length === at + 1; })) { throw new Error(how); }
    var size = rows.length, grid = [];
    // Every brick is so many of each brick of the bottom row: the numbers of Pascal's triangle.
    rows.forEach(function (row, r) {
      row.forEach(function (brick, at) {
        if (brick === "" || brick === "?" || brick === null) { return; }
        var line = [], value;
        try { value = taken(typeof brick === "number" ? brick : String(brick), doing); } catch (error) { throw new Error(how); }
        for (var k = 0; k < size; k++) { line.push(k >= at && k - at <= size - 1 - r ? F(chooseWhole(size - 1 - r, k - at)) : F(0)); }
        grid.push({ line: line.concat(value), r: r, at: at });
      });
    });
    // Elimination, one unknown of the bottom row after another.
    var lines = grid.map(function (one) { return one.line.slice(); }), lead = [], row = 0;
    for (var col = 0; col < size && row < lines.length; col++) {
      var pivot = -1;
      for (var i = row; i < lines.length; i++) { if (lines[i][col].n !== 0n) { pivot = i; break; } }
      if (pivot < 0) { continue; }
      var swap = lines[row]; lines[row] = lines[pivot]; lines[pivot] = swap;
      var by = lines[row][col];
      lines[row] = lines[row].map(function (x) { return x.div(by); });
      for (var j = 0; j < lines.length; j++) {
        if (j !== row && lines[j][col].n !== 0n) {
          var times = lines[j][col];
          lines[j] = lines[j].map(function (x, k) { return x.sub(lines[row][k].mul(times)); });
        }
      }
      lead.push(col);
      row++;
    }
    var clash = lines.some(function (line) { return line.slice(0, size).every(function (x) { return x.n === 0n; }) && line[size].n !== 0n; });
    return { size: size, lines: lines, lead: lead, clash: clash, settled: lead.length === size };
  }
  function chooseWhole(n, r) { var out = 1; for (var i = 1; i <= r; i++) { out = out * (n - r + i) / i; } return Math.round(out); }
  function bricks(rows) {
    var found = bricksOf(rows, "bricks");
    if (found.clash) { throw new Error("bricks: no number pyramid has these bricks. Each brick is the sum of the two under it."); }
    if (!found.settled) { throw new Error("bricks: these bricks do not settle the others: more than one pyramid has them. Give one more brick."); }
    var size = found.size, bottom = [];
    found.lead.forEach(function (col, at) { bottom[col] = found.lines[at][size]; });
    var out = [bottom];
    for (var r = size - 2; r >= 0; r--) {
      var under = out[0];
      out.unshift(under.slice(1).map(function (x, at) { return under[at].add(x); }));
    }
    return out.map(function (line) { return line.map(plainOr); });
  }
  // The notes on a number pyramid as a picture: bricks that no pyramid has.
  function pyramidNotes(figure) {
    var rows = figure && figure.number_pyramid, found;
    try { found = bricksOf(rows, "number_pyramid"); } catch (error) { return [String(error.message).replace(/^number_pyramid takes the rows of a number pyramid/, "number_pyramid is the rows of a number pyramid")]; }
    if (!found.clash) {
      return figure.solved === true && !found.settled ? ["solved = true writes in every brick, and these bricks do not settle the others: more than one pyramid has them. Give one more brick."] : [];
    }
    // The brick to point at: one whose two bricks under it are written and add up to another number.
    var said = "no number pyramid has these bricks: each brick is the sum of the two under it.";
    rows.forEach(function (line, r) {
      line.forEach(function (brick, at) {
        if (r === rows.length - 1 || said.indexOf("and the two") >= 0) { return; }
        try {
          var top = parseAnswer(String(brick)), sum = parseAnswer(String(rows[r + 1][at])).add(parseAnswer(String(rows[r + 1][at + 1])));
          if (!top.eq(sum)) { said = "no number pyramid has these bricks: a brick of row " + (r + 1) + " is " + show(top) + ", and the two under it add up to " + show(sum) + "."; }
        } catch (error) { /* a blank brick, or one beside a blank */ }
      });
    });
    return [said];
  }


  // Algebra tiles set out to draw: for each expression how many x² tiles, x tiles and unit tiles it is, below 0
  // for tiles of the other colour. { groups: [{ square, long, unit, letter, text }], notes }.
  function algebraTilesOf(figure) {
    var out = { groups: [], notes: [] }, given = figure && figure.algebra_tiles, list = Array.isArray(given) ? given : [given], product = figure && figure.as === "product";
    list.forEach(function (one) {
      var text = String(one), poly, letter;
      try { poly = P(text); } catch (error) { out.notes.push("the tiles of " + JSON.stringify(text) + " cannot be set out: it is not an expression the kit reads."); return; }
      var letters = poly instanceof Poly ? poly.letters() : null, counts = null;
      if (letters && letters.length <= 1 && poly.degree() <= 2) { counts = [0, 1, 2].map(function (power) { return poly.coef(power); }); }
      if (!counts || counts.some(function (count) { return !(count instanceof F) || count.d !== 1n; })) {
        out.notes.push("algebra tiles show a whole number of squares, of strips and of units, as 2x^2 - 3x + 4 has: one letter, no power above its square, and no fractions. " + text + " is not such an expression.");
        return;
      }
      letter = letters[0] || "x";
      var group = { unit: Number(counts[0].n), long: Number(counts[1].n), square: Number(counts[2].n), letter: letter, text: text };
      var most = product ? [9, 4, 0] : [20, 10, 4];
      if (Math.abs(group.unit) > most[0] || Math.abs(group.long) > most[1] || Math.abs(group.square) > most[2]) {
        out.notes.push(product ? "the two sides of a product of tiles are each at most 4 of the letter and 9 units, with no square, and " + text + " is more." :
          "algebra tiles are drawn for at most 4 squares, 10 of the letter and 20 units, and " + text + " has more.");
        return;
      }
      out.groups.push(group);
    });
    if (product && !out.notes.length) {
      if (out.groups.length !== 2) { out.notes.push('a product of tiles takes its two sides, as algebra_tiles = ["x + 2", "x + 3"].'); }
      else if (out.groups[0].letter !== out.groups[1].letter && out.groups[0].long && out.groups[1].long) { out.notes.push("the two sides of a product of tiles are in one letter."); }
      else if (out.groups.some(function (group) { return !group.long && !group.unit; })) { out.notes.push("a side of a product of tiles is not 0."); }
    }
    return out;
  }

  // --- packing bins ---


  // --- sharing seats ---


  // --- a vote ---

  // Election(["12 ABC", "8 BCA", "5 CAB"]) is ballots: how many voters, and then the candidates in the order those
  // voters put them, as "ABC", "A > B > C" or "Ana, Ben, Cal". .plurality(), .borda(), .runoff(), .pairwise() and
  // .condorcet() each give the winner by that method, and refuse a tie. .first("A") is a candidate's first places,
  // .points("A") the Borda points, .prefer("A", "B") the voters who put A above B, and .majority() the votes that
  // are more than half.
  function Votes(names, ballots) { this.names = names; this.ballots = ballots; }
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
  // A sign of money: $, €, £, ¥, ₹, ¢ or any other, with the letters some put before a dollar sign (R$, MX$).
  var CURRENCY = "(?:[A-Z]{1,3}\\$|\\p{Sc})";
  var NUMBER_MARKS = new RegExp("^([-−]?)(?:(" + CURRENCY + ")(\\s?))?(.*?)(?:(\\s?)(\\\\?%|" + CURRENCY + ")|(°|\\^\\s*\\{?\\s*\\\\circ\\s*\\}?))?$", "u");
  // How the pack writes a number is read with it, and the key writes it back the same way: the places after its
  // point (4.0, 6.10%), commas at its thousands (4,206), the sign of its money and where it stands ($35, €2.50,
  // 2.50 €, 47¢), a degree sign (72°), and a fraction that is not in lowest terms (9/12, 2 6/10, 4/1).
  function readNumber(text) {
    text = String(text).trim();
    var m = NUMBER_MARKS.exec(text), body = m[4], percent = m[6] === "%" || m[6] === "\\%", money = m[2] || (m[6] && !percent ? m[6] : ""),
      degree = !!m[7], marked = money || percent, part, value, form, style = {};
    // 7½ is 7 1/2, and 13 000 with a space where English puts a comma is 13,000.
    body = body.replace(/^(?:(\d+) ?)?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])$/, function (all, whole, half) { return (whole ? whole + " " : "") + HALVES[half]; });
    var spaced = /^\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?:\.\d+)?$/.test(body);
    if (spaced) { body = body.replace(/[ \u00a0\u2009\u202f]/g, ""); }
    if (m[2] && (m[6] || degree)) { return null; }
    if (!money && (part = MIXED.exec(body))) {
      if (/^0+$/.test(part[3])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1]).add(F(part[2], part[3])); form = "mixed";
      if (gcd(BigInt(part[2]), BigInt(part[3])) !== 1n || BigInt(part[2]) >= BigInt(part[3])) { style.fraction = { whole: part[1], top: part[2], bottom: part[3] }; }
    } else if (!money && (part = FRACTION.exec(body))) {
      if (/^0+$/.test(part[2])) { throw new Error("The answer " + text + " divides by zero."); }
      value = F(part[1], part[2]); form = "fraction";
      if (gcd(BigInt(part[1]), BigInt(part[2])) !== 1n || /^0*1$/.test(part[2])) { style.fraction = { top: part[1], bottom: part[2] }; }
    } else if (!marked && !degree && (part = SCIENTIFIC.exec(body))) {
      if (body.includes("{") !== body.includes("}")) { return null; }
      var front = part[1].split(".");
      if (/^[1-9]$/.test(front[0])) { style.figures = 1 + (front[1] || "").length; }
      value = F((front[0] || "0") + (front[1] || ""), 10n ** BigInt((front[1] || "").length)).mul(F(10).pow(Number(part[2].replace("−", "-"))));
      form = "scientific";
    } else if (!marked && !degree && (part = REPEATING.exec(body))) {
      var again = (part[3] || part[4] || part[5]).replace(/\u0305/g, ""), once = part[2];
      value = F(part[1] || "0").add(F(once || "0", 10n ** BigInt(once.length))).add(F(again, (10n ** BigInt(again.length) - 1n) * 10n ** BigInt(once.length)));
      form = "repeating";
    } else if ((part = DECIMAL.exec(body)) && (part[1] !== undefined || part[2] !== undefined)) {
      var after = part[2] || "";
      value = F((part[1] || "0").replace(/,/g, "") + after, 10n ** BigInt(after.length));
      form = after ? "decimal" : undefined;
      if (after) { style.places = after.length; }
      if (/,/.test(part[1] || "") || spaced) { style.grouped = true; }
    } else {
      return null;
    }
    if (money) {
      form = "money";
      style.sign = money; style.places = style.places || 0;
      if (m[6]) { style.after = true; }
      if (m[3] || (m[6] && m[5])) { style.gap = true; }
    }
    if (percent) { value = value.div(100); form = "percent"; }
    if (degree) { style.degree = true; }
    // The places belong to the form they were written in: 0.25 shown as a percent is 25%, not 25.00%.
    if (style.places !== undefined) { style.form = form; }
    return { value: m[1] ? value.neg() : value, form: form, style: style };
  }
  // A stated list of numbers, each read with its own form and writing: "$1.25, $2.50", "1/2, 3/4", "25%, 50%",
  // "\frac{1}{2}, \frac{3}{4}". null for one number, and for a list with anything in it that is not a number.
  function readItems(text) {
    text = String(text).trim();
    try { if (readNumber(text)) { return null; } } catch (error) { return null; }
    var cuts = [splitTop(text, true), splitTop(text, false)], found = null;
    // A list is written with room after each comma. 7,5 with none may be one number as another country writes it.
    // Not so where a number in it is written in LaTeX, which no country writes with a comma: \frac{1}{2},\frac{3}{4}.
    var tight = /,(?=\S)/.test(text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1"));
    cuts.some(function (parts) {
      var reads, coded = false;
      if (parts.length < 2) { return false; }
      try {
        reads = parts.map(function (part) {
          var read = readNumber(part), math = read ? null : readCoded(part);
          if (math) { coded = true; }
          return math ? { value: math.value, form: math.form, style: {} } : read;
        });
      } catch (error) { return false; }
      if (reads.some(function (read) { return !read; }) || (tight && !coded)) { return false; }
      // In a list each number keeps the commas it was written with, and gets no others: they would read as more items.
      reads.forEach(function (read) { read.style.grouped = !!read.style.grouped; });
      found = reads;
      return true;
    });
    return found;
  }
  // One item of a stated list as the key prints it, in the form the problem asks for or else its own.
  function showItem(item, form, typeset) {
    var use = form === undefined || form === null || form === "math" ? item.form : form;
    try { return typeset ? tex(item.value, use, item.style) : show(item.value, use, item.style); } catch (error) { return typeset ? tex(item.value, item.form, item.style) : show(item.value, item.form, item.style); }
  }
  // The writing that goes with any value a problem prints beside its answer, such as what its trap gives: the same
  // sign of money, commas and degree sign. Not the fraction as written or the places after the point, which are the
  // answer's own: beside a stated 0.778, a check's 0.78 is 0.78. Money keeps its places: beside $35, $30.
  function styleOf(problem) {
    var read;
    try { read = readNumber(problem.answer); } catch (error) { read = null; }
    if (!read) { return {}; }
    var style = {};
    Object.keys(read.style).forEach(function (key) {
      if (key !== "fraction" && key !== "form" && (key !== "places" || read.form === "money")) { style[key] = read.style[key]; }
    });
    return style;
  }
  // Another value of a problem, such as what its trap gives, as the key prints it beside the answer: in the answer's
  // form and writing. Each item of a list is written like the item of the stated list in its place.
  function shownLike(problem, value) {
    var form = formOf(problem), items = form === "text" || form === "math" || !(value instanceof List) ? null : readItems(problem.answer);
    if (items) {
      return value.items.map(function (item, i) {
        var like = items[i] || items[0], style = {};
        Object.keys(like.style).forEach(function (key) {
          if (key !== "fraction" && key !== "form" && (key !== "places" || like.form === "money")) { style[key] = like.style[key]; }
        });
        if (!(item instanceof F)) { return String(item); }
        try { return show(item, form || like.form, style); } catch (error) { return show(item); }
      }).join(", ");
    }
    try { return show(value, decimalsFor(value, problem) || form, styleOf(problem)); } catch (error) { return show(value); }
  }
  function parseAnswer(text) {
    var read = readNumber(text);
    return read ? read.value : String(text).trim();
  }
  // The form the key prints a problem's answer in: what its show_as says, or else the form the pack states it in.
  // So 0.75 stays a decimal, 1 3/4 a mixed number, 40% a percent and $3.50 money, and 8\frac{2}{3} a mixed number.
  // A polynomial or an equation is written with decimals where the pack states its answer with them: what the check
  // gives for a stated 2.5x + 10 is said the same way.
  function decimalsFor(value, problem) {
    return (value instanceof Poly || value instanceof Equation) && /\d\.\d/.test(String(problem.answer)) ? "decimal" : undefined;
  }
  function formOf(problem) {
    var read, said = problem.show_as;
    try { read = (readNumber(problem.answer) || readCoded(problem.answer) || {}).form; } catch (error) { read = undefined; }
    if (said === undefined || said === null) { return read; }
    // A number stated in scientific notation or with a bar over its digits is math already, and keeps that form.
    return said === "math" && (read === "scientific" || read === "repeating") ? read : said;
  }

  /* ---------- how a language writes its numbers ---------- */

  // The kit writes 1,234.5. Where a language of the pack writes it another way, [numbers.<code>] says how: the mark
  // before the decimal places, the mark at the thousands, and its ten digits where they are not 0 to 9.
  // decimal = "," is 1.234,5 (the thousands then take a point unless thousands says " " or ""), and
  // digits = "٠١٢٣٤٥٦٧٨٩" is ١٢٣٤. null where the language writes numbers the kit's way.
  function marksOf(table) {
    if (!table || typeof table !== "object") { return null; }
    var decimal = has(table, "decimal") ? String(table.decimal) : ".";
    var thousands = has(table, "thousands") ? String(table.thousands) : decimal === "," ? "." : ",";
    var digits = has(table, "digits") && String(table.digits) !== "0123456789" ? Array.from(String(table.digits)) : null;
    if (digits && digits.length !== 10) { digits = null; }
    return decimal === "." && thousands === "," && !digits ? null : { decimal: decimal, thousands: thousands, digits: digits };
  }
  function marksIn(numbers, language) { return numbers && typeof numbers === "object" ? marksOf(numbers[language]) : null; }
  function escapeRe(text) { return String(text).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }
  var SPACES = "[ \u00a0\u2009\u202f]";
  // Numbers written a language's way, made the kit's way, wherever they stand in the text: 2,5 is 2.5 and 12.500 is
  // 12,500. Only a mark with a digit on each side of it is a mark of a number: the comma in "3, 5" and the point
  // that ends a sentence are left alone.
  function fromLocal(text, marks) {
    if (!marks) { return String(text); }
    var out = String(text);
    if (marks.digits) { marks.digits.forEach(function (digit, value) { out = out.split(digit).join(String(value)); }); }
    var decimal = marks.decimal === "." ? null : new RegExp("(\\d)" + escapeRe(marks.decimal) + "(?=\\d)", "g");
    var thousands = marks.thousands === "," || marks.thousands === "" ? null
      : new RegExp("(\\d)" + (/^\s$/.test(marks.thousands) ? SPACES : escapeRe(marks.thousands)) + "(?=\\d{3}(?!\\d))", "g");
    if (thousands) { out = out.replace(thousands, "$1\u0001"); }
    // A comma left where the language puts none is not one of a number: with a decimal comma, 2,500 is 2.5.
    if (decimal) { out = out.replace(decimal, "$1\u0002"); }
    return out.replace(/\u0001/g, ",").replace(/\u0002/g, ".");
  }
  // A number the kit wrote, written a language's way: 1,234.5 as 1.234,5 or ١٬٢٣٤٫٥. inTex: in LaTeX, where the
  // kit's comma is {,} and a comma that is the decimal mark takes braces too, so no gap follows it.
  function localMarks(text, marks, inTex) {
    if (!marks) { return String(text); }
    var gap = /^\s$/.test(marks.thousands);
    var thousands = inTex ? (gap ? "\\," : marks.thousands === "," ? "{,}" : marks.thousands) : gap ? "\u00a0" : marks.thousands;
    var decimal = inTex && marks.decimal === "," ? "{,}" : marks.decimal;
    var out = String(text);
    out = inTex ? out.replace(/\{,\}/g, "\u0001") : out.replace(/(\d),(?=\d{3}(?!\d))/g, "$1\u0001");
    out = out.replace(/(\d)\.(?=\d)/g, "$1\u0002").replace(/\u0001/g, thousands).replace(/\u0002/g, decimal);
    return marks.digits ? out.replace(/\d/g, function (digit) { return marks.digits[Number(digit)]; }) : out;
  }
  // A stated answer or a given written the pack's way, made the kit's way where it is a number or a list of numbers:
  // "7,5" is "7.5" and "2,5; 3,5" is "2.5, 3.5". Anything else is left as it is written.
  function toPlain(text, marks) {
    if (!marks || typeof text !== "string") { return text; }
    function number(part) {
      var plain = fromLocal(part.trim(), marks);
      // What is left of the language's own marks would be read the kit's way: with a decimal comma, 2.5 is not 2,5.
      try { return readNumber(plain) ? plain : null; } catch (error) { return null; }
    }
    // Normalize the members before the braces are removed for grading. In Spanish
    // {12.500} has one member worth twelve thousand five hundred.
    var body = /[{⦃]/.test(text) ? setContents(text) : text;
    var whole = number(body);
    if (whole === null) {
      var parts = body.indexOf(";") >= 0 ? body.split(";") : body.split(/,\s+/);
      if (parts.length < 2) { return text; }
      var plain = parts.map(number);
      if (plain.some(function (part) { return part === null; })) { return text; }
      whole = plain.join(", ");
    }
    return body === text ? whole : text.replace(body, function () { return whole; });
  }
  // A pack with what it states made the kit's way, once: each answer and each given is written the way the pack's
  // first language writes numbers, and is read so. Each problem carries how every language writes them, so its text
  // is read and its numbers are printed each language's way. The pack itself is not changed.
  var PLAIN_PACKS = typeof WeakMap === "function" ? new WeakMap() : null;
  function plainPack(pack) {
    if (!pack || typeof pack !== "object" || !pack.numbers || typeof pack.numbers !== "object" || !PLAIN_PACKS) { return pack; }
    if (PLAIN_PACKS.has(pack)) { return PLAIN_PACKS.get(pack); }
    var marks = marksIn(pack.numbers, (pack.langs && pack.langs[0]) || "en");
    // A word given in each language is not a number, and stays as it is.
    function given(value) { return Array.isArray(value) ? value.map(given) : value && typeof value === "object" ? value : toPlain(value, marks); }
    function one(problem) {
      if (!problem || typeof problem !== "object") { return problem; }
      var out = {};
      Object.keys(problem).forEach(function (key) { out[key] = problem[key]; });
      if (typeof out.answer === "string") { out.answer = toPlain(out.answer, marks); }
      // An answer given in each language is written each language's way.
      if (out.answer && typeof out.answer === "object" && !Array.isArray(out.answer)) {
        var said = {};
        Object.keys(out.answer).forEach(function (code) { said[code] = typeof out.answer[code] === "string" ? toPlain(out.answer[code], marksIn(pack.numbers, code)) : out.answer[code]; });
        out.answer = said;
      }
      // So are the answers it lists as wrong, how near an answer has to be, and the choices it gives.
      ["wrong", "within", "choices"].forEach(function (key) {
        if (Array.isArray(out[key])) { out[key] = out[key].map(function (value) { return typeof value === "string" ? toPlain(value, marks) : value; }); }
        else if (typeof out[key] === "string") { out[key] = toPlain(out[key], marks); }
      });
      if (Array.isArray(out.part)) { out.part = out.part.map(one); }
      if (out.given && typeof out.given === "object") {
        var table = {};
        Object.keys(out.given).forEach(function (name) { table[name] = given(out.given[name]); });
        out.given = table;
      }
      out.numbers = pack.numbers;
      return out;
    }
    var plain = {};
    Object.keys(pack).forEach(function (key) { plain[key] = pack[key]; });
    if (Array.isArray(pack.problem)) { plain.problem = pack.problem.map(one); }
    if (pack.example) { plain.example = Array.isArray(pack.example) ? pack.example.map(one) : one(pack.example); }
    PLAIN_PACKS.set(pack, plain); PLAIN_PACKS.set(plain, plain);
    return plain;
  }

  /* ---------- how an answer is shown ---------- */

  // A decimal ends only when what is under its line is made of twos and fives. How many places it then has: 3 for
  // 1/8. -1 for a decimal that never ends.
  function placesOf(value) {
    var rest = value.d, twos = 0, fives = 0;
    while (rest % 2n === 0n) { rest /= 2n; twos += 1; }
    while (rest % 5n === 0n) { rest /= 5n; fives += 1; }
    return rest === 1n ? Math.max(twos, fives) : -1;
  }
  var MOST_PLACES = 40;
  // least: the fewest places to write, so that 4 said to a tenth is 4.0. style: commas at the thousands.
  function decimalText(value, least, style) {
    var places = placesOf(value);
    if (places < 0) { throw new Error(value + ' has no exact decimal form. If its digits repeat, show it with show_as = "repeating".'); }
    if (places > MOST_PLACES) {
      throw new Error(value + " has " + places + ' places after its point, more than a key prints. Show it with show_as = "scientific".');
    }
    places = Math.max(places, least || 0);
    var top = value.n < 0n ? -value.n : value.n;
    var digits = String(top * 10n ** BigInt(places) / value.d).padStart(places + 1, "0");
    var whole = wholeText(places ? digits.slice(0, -places) : digits, style);
    return (value.n < 0n ? "-" : "") + (places ? whole + "." + digits.slice(-places) : whole);
  }
  function withCommas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  // The digits of a whole number with a comma at each three: from ten thousand up, and from one thousand where the
  // pack writes its own answer so (4,206). A year stays 2024. grouped false: as bare as the pack wrote it.
  function wholeText(digits, style) {
    digits = String(digits);
    if (!style) { return digits; }
    return style.grouped === true ? withCommas(digits) : style.grouped !== false && digits.length > 4 ? withCommas(digits) : digits;
  }

  // Write a checked answer the way the key prints it. The key never prints a hand-typed answer.
  // style: how the pack writes the number, as readNumber reads it: its places, its commas, the sign of its money, a
  // degree sign, a fraction as it is written.
  function show(value, form, style) {
    if (form !== undefined && form !== null && SHOW_AS.indexOf(form) < 0) {
      throw new Error("show_as is '" + form + "'. Use one of: " + SHOW_AS.join(", ") + ".");
    }
    if (typeof value === "string") { return value; }
    // A polynomial or an equation writes its numbers as decimals when asked to.
    if (form === "decimal" && (value instanceof Poly || value instanceof Equation)) { return value.tex("decimal"); }
    // Math writes itself one way only, as LaTeX, and so does a list of answers. An answer in words writes its words.
    if (isMath(value) || value instanceof List || value instanceof Answer) { return String(value); }
    style = style || {};
    return localMarks(shown(value, form, style) + (style.degree ? "°" : ""), style.marks);
  }
  // Whether a fraction the pack writes its own way is printed that way in this form: 2 6/10 is, where the form is
  // mixed or none is asked for, and is not where show_as asks for a fraction or a decimal.
  function ownForm(own, form) {
    return form === undefined || form === null || form === "math" || form === (own.whole !== undefined ? "mixed" : "fraction");
  }
  function shown(value, form, style) {
    var sign = value.n < 0n ? "-" : "", top = value.n < 0n ? -value.n : value.n, bottom = value.d;
    if (style.places !== undefined && style.form !== undefined && form !== style.form && form !== undefined && form !== null && form !== "math") {
      style = Object.assign({}, style, { places: undefined });
    }
    if (form === "decimal") { return decimalText(value, style.places, style); }
    if (form === "scientific") {
      var sci = sciParts(value);
      return decimalText(sci.mantissa, style.figures && style.figures-1) + " × 10^" + sci.power;
    }
    if (form === "repeating") {
      var digits = digitsOf(value);
      if (!digits.again) { return decimalText(value); }
      return digits.sign + digits.whole + "." + digits.once + digits.again.split("").join("\u0305") + "\u0305";
    }
    if (form === "percent") {
      // A percent that does not end as a decimal is written with a fraction: 33 1/3%.
      var hundredths = value.mul(100);
      if (placesOf(hundredths) < 0) { return shown(hundredths, "mixed", {}) + "%"; }
      return decimalText(hundredths, style.places, style) + "%";
    }
    if (form === "money") {
      // Money is written to the cent, and past it where it has to be: a price of $0.129 an ounce. Whole dollars the
      // pack states without cents print without them, $35. Cents written with their own sign take no places: 47¢.
      var mark = style.sign || "$", cents = mark === "¢";
      if (placesOf(value) < 0) {
        throw new Error(value + (cents ? " cents" : " dollars") + " does not end as a decimal, so it is not an amount of money. Round it in the check: rounded(value, 0.01).");
      }
      var least = cents ? style.places || 0 : style.places === 0 && value.isWhole() ? 0 : Math.max(2, style.places || 0);
      var amount = decimalText(value.abs(), least, { grouped: true }), gap = style.gap ? " " : "";
      return sign + (style.after ? amount + gap + mark : mark + gap + amount);
    }
    // A fraction the pack writes its own way is written back that way: 9/12, 4/1, 2 6/10.
    var own = style.fraction;
    if (own && ownForm(own, form) && F(own.whole || 0).add(F(own.top, own.bottom)).eq(value.abs())) {
      return sign + (own.whole !== undefined ? own.whole + " " : "") + own.top + "/" + own.bottom;
    }
    if (bottom === 1n) { return sign + wholeText(top, style) + (style.places && form !== "integer" ? "." + "0".repeat(style.places) : ""); }
    if (form === "integer") { throw new Error(value + " is not a whole number, so it cannot be shown as integer."); }
    // A number stated with places after its point keeps them where no other form is asked for.
    if (style.places && form !== "fraction" && form !== "mixed" && placesOf(value) >= 0) { return decimalText(value, style.places, style); }
    if (form === "mixed" && top > bottom) { return sign + (top / bottom) + " " + (top % bottom) + "/" + bottom; }
    return sign + top + "/" + bottom;
  }

  function escapeTex(text) { return String(text).replace(/([\\{}$%&#_^~])/g, "\\$1"); }

  // The same value written as LaTeX, for the page and the animation.
  function tex(value, form, style) {
    // An answer the pack states as math is LaTeX already.
    if (typeof value === "string") { return form === "math" ? mathText(value) : "\\text{" + escapeTex(value) + "}"; }
    if (form === "decimal" && (value instanceof Poly || value instanceof Equation)) { return value.tex("decimal"); }
    if (isMath(value) || value instanceof List || value instanceof Answer) { return value.tex(); }
    if (form === "scientific") {
      var sci = sciParts(value);
      return localMarks(decimalText(sci.mantissa, style && style.figures && style.figures-1) + " \\times 10^{" + sci.power + "}", style && style.marks, true);
    }
    if (form === "repeating") {
      var digits = digitsOf(value);
      if (digits.again) { return localMarks(digits.sign + digits.whole + "." + digits.once + "\\overline{" + digits.again + "}", style && style.marks, true); }
    }
    var marks = style && style.marks, bare = marks ? Object.assign({}, style, { marks: null }) : style;
    var written = show(value, form, bare);
    var m = /^(-?)(?:(\d+) )?(\d+)\/(\d+)(%|°)?$/.exec(written);
    if (m) { return localMarks(m[1] + (m[2] || "") + "\\frac{" + m[3] + "}{" + m[4] + "}" + (m[5] === "%" ? "\\%" : m[5] ? "^\\circ" : ""), marks, true); }
    return localMarks(mathMarks(written), marks, true);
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
          // after the fraction is not under it: 5/2 i, not 5/2i. Nor is a number before it part of what stands
          // above: 8\frac{2}{3} is 8 2/3, not 82/3.
          return (/\d$/.test(whole.slice(0, at)) ? " " : "") +
            (/ [+-] /.test(top) ? "(" + top + ")" : top) + "/" + (PLAIN_ONE.test(bottom.trim()) ? bottom.trim() : "(" + bottom + ")") +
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
  // Math in a label of a picture, where nothing typesets it, written with the signs themselves: x^{2} + 5x + 6 is
  // x² + 5x + 6, \sqrt{3}/2 is √3/2, \frac{1}{2} is 1/2, a_1 is a₁ and \pi r^2 is πr². A power or an index that has
  // no raised or lowered sign of its own keeps its ^ or _.
  var RAISED_SIGNS = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻",
    "=": "⁼", "(": "⁽", ")": "⁾", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ", i: "ⁱ", j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", n: "ⁿ", o: "ᵒ",
    p: "ᵖ", r: "ʳ", s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ", z: "ᶻ" };
  var LOWERED_SIGNS = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋",
    "=": "₌", "(": "₍", ")": "₎", a: "ₐ", e: "ₑ", h: "ₕ", i: "ᵢ", j: "ⱼ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ", o: "ₒ", p: "ₚ", r: "ᵣ", s: "ₛ", t: "ₜ",
    u: "ᵤ", v: "ᵥ", x: "ₓ" };
  function labelMath(text) {
    var out = String(text);
    if (!/\\[A-Za-z(]|[\^_]/.test(out)) { return out; }
    out = out.replace(/\\\(|\\\)/g, "").replace(/([\^_])(?:\{([^{}\\]*)\}|([A-Za-z0-9]))/g, function (all, mark, group, one) {
      var signs = mark === "^" ? RAISED_SIGNS : LOWERED_SIGNS, inside = (group === undefined ? one : group).replace(/\s+/g, "");
      if (!inside || inside.split("").some(function (c) { return !has(signs, c); })) { return all; }
      return inside.split("").map(function (c) { return signs[c]; }).join("");
    });
    return plainMath(out);
  }
  // A number's own marks as LaTeX takes them: \$ and \%, and a comma that leaves no gap after it.
  function mathMarks(text) {
    return String(text).replace(/\$/g, "\\$").replace(/%/g, "\\%").replace(/(\d),(?=\d{3})/g, "$1{,}").replace(/°/g, "^\\circ")
      .replace(/[^\S ]|(?!\$)\p{Sc}/gu, function (sign) { return /\s/.test(sign) ? " " : "\\text{" + sign + "}"; });
  }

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
  // marks: how the language it is printed in writes numbers, where that is not the kit's way.
  // A given written as text and printed inside math, where it is an expression with a letter in it or a statement of
  // logic: 3(2x - 4) + 5x, (p and q) -> p. It has a sign of operation, a power or a bracket, no word, and the kit
  // reads it. It is handed back as the math it prints as, with its brackets as they were typed, and null for
  // anything else: "Monday" is a word, and "5 m/s" a number with its unit.
  function givenMath(raw) {
    var text = String(raw).trim(), bare = text.replace(/\\[A-Za-z]+/g, " ");
    if (!/[A-Za-z]/.test(bare) || /[A-Za-z\u00c0-\u024f]{4,}/.test(bare) || /^[\d.,\/]+\s+[A-Za-z]{1,3}(\s*\/\s*[A-Za-z]{1,3})?$/.test(bare)) { return null; }
    try {
      if (readLogic(text).op !== "var") {
        return logicMarks(text).replace(/\s+/g, "").replace(/[∧∨→↔¬]/g, function (mark) {
          return { "∧": " \\land ", "∨": " \\lor ", "→": " \\to ", "↔": " \\leftrightarrow ", "¬": "\\lnot " }[mark];
        });
      }
    } catch (error) { /* not a statement of logic */ }
    if (!/[+\-−*\/^=()<>]|\\[A-Za-z]/.test(text)) { return null; }
    try { readMath(text); return mathText(text); } catch (error) { return null; }
  }
  function givenPiece(raw, inMath, marks) {
    if (marks) {
      // A list is then set off with semicolons, since the comma is taken: 2,5; 3,5.
      if (Array.isArray(raw)) { return raw.map(function (one) { return givenPiece(one, inMath, marks); }).join(marks.decimal === "," ? "; " : ", "); }
      var piece = givenPiece(raw, inMath), numeric = typeof raw === "number";
      if (!numeric) { try { numeric = !!readNumber(String(raw).trim()); } catch (error) { numeric = false; } }
      return numeric ? localMarks(piece, marks, inMath || /^\\\(/.test(piece)) : piece;
    }
    // A list of values, such as a set of data, is written with commas between.
    if (Array.isArray(raw)) { return raw.map(function (one) { return givenPiece(one, inMath); }).join(", "); }
    if (typeof raw === "number") { return inMath ? tex(F(raw)) : show(F(raw)); }
    raw = String(raw).trim();
    // A number in scientific notation is typeset wherever it stands: its power is raised.
    var read = null;
    try { read = readNumber(raw); } catch (error) { read = null; }
    if (read && (read.form === "scientific" || read.form === "repeating")) { return inMath ? tex(read.value, read.form, read.style) : "\\(" + tex(read.value, read.form, read.style) + "\\)"; }
    // A whole number in quotes, as one too large to write bare has to be, prints the way a bare one does.
    if (/^-?(0|[1-9]\d*)$/.test(raw)) { return inMath ? tex(F(raw)) : show(F(raw)); }
    var value;
    try { value = parseAnswer(raw); } catch (error) { value = raw; }
    // An expression or a statement of logic the problem gives is math where its text prints it as math: 3(2x - 4) + 5x.
    var set = inMath && !(value instanceof F) ? givenMath(raw) : null;
    if (set !== null) { return set; }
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
  // marks: how the language of the text writes numbers, where that is not the kit's way. A given and a kept value
  // that is one number are then written that way.
  function fill(text, values, marks) {
    values = values || {};
    var out = "", rest = String(text), inMath = false;
    function put(part) {
      return part.replace(PLACE, function (all, kind, name, at) {
        var before = beforePlace(part.slice(0, at)), after = part.slice(at + all.length);
        if (kind === "given") {
          if (!has(values.given, name)) { return all; }
          if (!inMath) { return givenPiece(values.given[name], false, marks); }
          var piece = givenPiece(values.given[name], true);
          var placed = groupedAt(before) ? "{" + piece + "}" : givenInMath(piece, values.given[name], before, after);
          return marks && !Array.isArray(values.given[name]) ? localMarks(placed, marks, true) : placed;
        }
        if (!has(values.kept, name)) { return all; }
        var value = values.kept[name], local = marks && value.number;
        if (!inMath) { return value.math ? "\\(" + value.tex + "\\)" : local ? localMarks(value.text, marks) : value.text; }
        var set = groupedAt(before) ? "{" + value.tex + "}" : value.expression ? inExpression(value.tex, before, after) : value.tex;
        return local ? localMarks(set, marks, true) : set;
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
  // marks: how the sheet writes numbers, for a label. A place that is the whole of a string is a number the picture
  // is drawn from, and stays as the kit reads it.
  function fillFigure(figure, values, marks) {
    values = values || {};
    function write(text) {
      var alone = /^\{(given|kept)\.[a-z][a-z0-9_]*\}$/.test(text.trim()), use = alone ? null : marks;
      return text.replace(PLACE, function (all, kind, name) {
        if (kind === "given") { return has(values.given, name) ? givenPiece(values.given[name], false, use) : all; }
        if (!has(values.kept, name) || values.kept[name].math) { return all; }
        return use && values.kept[name].number ? localMarks(values.kept[name].text, use) : values.kept[name].text;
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
  // Every {given.name} and {kept.name} a problem writes, with the part of the problem it is in.
  var WRITTEN = ["text", "work", "hints", "solution", "steps", "key_steps", "look_for"];
  // A value a check kept is printed where a solution is worked, and not in what the student is asked.
  var KEPT_IN = ["hints", "solution", "steps", "key_steps"];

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
  // Flat pieces to make shapes from. Pattern blocks have sides of 1, and 2 along the foot of the trapezoid. The seven
  // pieces of a tangram are measured by the side of its square, 1. Each is its corners in turn, anticlockwise from
  // its first, with its first side along the floor. A rectangle and a right triangle take their own size.
  var ROOT3 = Math.sqrt(3), ROOT2 = Math.SQRT2;
  var TILES = {
    triangle: [[0, 0], [1, 0], [0.5, ROOT3 / 2]], square: [[0, 0], [1, 0], [1, 1], [0, 1]],
    rhombus: [[0, 0], [1, 0], [1.5, ROOT3 / 2], [0.5, ROOT3 / 2]], "thin rhombus": [[0, 0], [1, 0], [1 + ROOT3 / 2, 0.5], [ROOT3 / 2, 0.5]],
    trapezoid: [[0, 0], [2, 0], [1.5, ROOT3 / 2], [0.5, ROOT3 / 2]],
    hexagon: [[0, 0], [1, 0], [1.5, ROOT3 / 2], [1, ROOT3], [0, ROOT3], [-0.5, ROOT3 / 2]],
    "small triangle": [[0, 0], [1, 0], [0, 1]], "medium triangle": [[0, 0], [ROOT2, 0], [0, ROOT2]], "large triangle": [[0, 0], [2, 0], [0, 2]],
    parallelogram: [[0, 0], [1, 0], [2, 1], [1, 1]]
  };
  var TILE_COLOURS = { triangle: "green", square: "orange", rhombus: "blue", "thin rhombus": "brown", trapezoid: "red", hexagon: "yellow",
    "small triangle": "pink", "medium triangle": "purple", "large triangle": "blue", parallelogram: "green", rectangle: "orange", "right triangle": "green" };
  // The tiles of a picture, each set where the picture says, and the outline of the shape they make together.
  // { tiles, outline, notes }: outline is the corners of the one shape, or null where the tiles make none.
  function tilesOf(figure) {
    var list = figure && Array.isArray(figure.tiles) ? figure.tiles : [], placed = [], notes = [], NEAR = 1e-6;
    function shapeOf(step, where) {
      if (step.tile === "rectangle" || step.tile === "right triangle") {
        var size = Array.isArray(step.size) && step.size.length === 2 ? step.size.map(function (side) { try { return plotNumber(side).at; } catch (error) { return NaN; } }) : [NaN, NaN];
        if (!(size[0] > 0 && size[1] > 0)) { notes.push(where + ": a " + step.tile + " takes its size, [across, up], as size = [2, 1]."); return null; }
        return step.tile === "rectangle" ? [[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]] : [[0, 0], [size[0], 0], [0, size[1]]];
      }
      if (!has(TILES, step.tile)) { notes.push(where + ": no tile is named " + JSON.stringify(step.tile) + ". The tiles are: " + Object.keys(TILES).join(", ") + ", rectangle and right triangle."); return null; }
      return TILES[step.tile];
    }
    list.forEach(function (step, i) {
      var where = "tile " + (i + 1) + " of the picture";
      placed.push(null);
      if (!step || typeof step !== "object" || typeof step.tile !== "string") { notes.push(where + ": a tile is a table that names it, as { tile = \"triangle\" } is."); return; }
      var base = shapeOf(step, where), corners, turn;
      if (!base) { return; }
      // Turned over, a tile is its mirror image: only the parallelogram and a right triangle are not their own.
      if (step.flip === true) { base = base.map(function (p) { return [-p[0], p[1]]; }).reverse(); base = base.slice(-1).concat(base.slice(0, -1)); }
      if (step.join !== undefined) {
        var join = Array.isArray(step.join) ? step.join : [], other = placed[join[0] - 1], mine = join[2] === undefined ? 1 : join[2];
        if (!other || join[0] - 1 >= i) { notes.push(where + ": join = [tile, its side, this tile's side] sets this tile against a side of one before it, as join = [1, 2] is against side 2 of the first. It names tile " + JSON.stringify(join[0]) + ", which is not set before this one."); return; }
        if (!(join[1] % 1 === 0 && join[1] >= 1 && join[1] <= other.corners.length)) { notes.push(where + ": tile " + join[0] + " has sides 1 to " + other.corners.length + ", counted anticlockwise from its first corner, and no side " + JSON.stringify(join[1]) + "."); return; }
        if (!(mine % 1 === 0 && mine >= 1 && mine <= base.length)) { notes.push(where + ": this tile has sides 1 to " + base.length + ", and no side " + JSON.stringify(mine) + "."); return; }
        var P = other.corners[join[1] - 1], Q = other.corners[join[1] % other.corners.length], A = base[mine - 1], B = base[mine % base.length];
        var long = Math.hypot(Q[0] - P[0], Q[1] - P[1]), slide = 0;
        if (step.slide !== undefined) { try { slide = plotNumber(step.slide).at; } catch (error) { notes.push(where + ": slide is how far along the side this tile starts, a number, and " + error.message + "."); return; } }
        // This tile's side runs back along the other's, so the two tiles lie on either side of it.
        var start = [Q[0] + (P[0] - Q[0]) / long * slide, Q[1] + (P[1] - Q[1]) / long * slide];
        turn = Math.atan2(P[1] - Q[1], P[0] - Q[0]) - Math.atan2(B[1] - A[1], B[0] - A[0]);
        corners = base.map(function (p) {
          var x = p[0] - A[0], y = p[1] - A[1];
          return [start[0] + x * Math.cos(turn) - y * Math.sin(turn), start[1] + x * Math.sin(turn) + y * Math.cos(turn)];
        });
      } else {
        var at = [0, 0];
        try {
          if (step.at !== undefined) { at = [plotNumber(step.at[0]).at, plotNumber(step.at[1]).at]; }
          turn = step.turn === undefined ? 0 : plotNumber(step.turn).at * Math.PI / 180;
        } catch (error) { notes.push(where + ": at is where its first corner goes, [across, up], and turn how far it is turned, in degrees anticlockwise."); return; }
        corners = base.map(function (p) { return [at[0] + p[0] * Math.cos(turn) - p[1] * Math.sin(turn), at[1] + p[0] * Math.sin(turn) + p[1] * Math.cos(turn)]; });
      }
      placed[i] = { tile: step.tile, corners: corners, colour: typeof step.colour === "string" ? step.colour : TILE_COLOURS[step.tile], number: i + 1 };
    });
    var tiles = placed.filter(Boolean);
    function areaOf(shape) {
      var sum = 0;
      shape.forEach(function (p, i) { var q = shape[(i + 1) % shape.length]; sum += p[0] * q[1] - q[0] * p[1]; });
      return sum / 2;
    }
    // What two tiles share: one cut down to the other, side by side. Every tile bulges nowhere inward.
    function shared(a, b) {
      var out = a.slice();
      b.forEach(function (p, i) {
        var q = b[(i + 1) % b.length], kept = [];
        function side(point) { return (q[0] - p[0]) * (point[1] - p[1]) - (q[1] - p[1]) * (point[0] - p[0]); }
        out.forEach(function (from, k) {
          var to = out[(k + 1) % out.length], one = side(from), two = side(to);
          if (one >= 0) { kept.push(from); }
          if ((one > 0 && two < 0) || (one < 0 && two > 0)) { var t = one / (one - two); kept.push([from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])]); }
        });
        out = kept;
      });
      return out.length > 2 ? Math.abs(areaOf(out)) : 0;
    }
    var over = false;
    tiles.forEach(function (a, i) {
      tiles.slice(i + 1).forEach(function (b) {
        if (shared(a.corners, b.corners) > 1e-4) { over = true; notes.push("tiles " + a.number + " and " + b.number + " of the picture lie one on the other. Tiles lie side by side."); }
      });
    });
    // The outline: every side of every tile, cut at each corner that lies along it. A piece of a side that two
    // tiles share is inside the shape. What is left runs round the outside.
    var spots = [], edges = {}, outline = null;
    function spot(p) {
      for (var k = 0; k < spots.length; k++) { if (Math.abs(spots[k][0] - p[0]) < 1e-5 && Math.abs(spots[k][1] - p[1]) < 1e-5) { return k; } }
      spots.push(p);
      return spots.length - 1;
    }
    tiles.forEach(function (tile) { tile.corners.forEach(spot); });
    tiles.forEach(function (tile) {
      tile.corners.forEach(function (p, i) {
        var q = tile.corners[(i + 1) % tile.corners.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), along = [];
        spots.forEach(function (s, k) {
          var t = ((s[0] - p[0]) * (q[0] - p[0]) + (s[1] - p[1]) * (q[1] - p[1])) / (long * long);
          var off = Math.abs((q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0])) / long;
          if (off < 1e-5 && t > -NEAR && t < 1 + NEAR) { along.push([t, k]); }
        });
        along.sort(function (one, two) { return one[0] - two[0]; });
        for (var k = 0; k + 1 < along.length; k++) {
          var from = along[k][1], to = along[k + 1][1];
          if (from === to) { continue; }
          if (edges[to + ">" + from]) { delete edges[to + ">" + from]; } else { edges[from + ">" + to] = [from, to]; }
        }
      });
    });
    var left = Object.keys(edges).map(function (key) { return edges[key]; }), next = {}, pinched = false;
    left.forEach(function (edge) { if (next[edge[0]] !== undefined) { pinched = true; } next[edge[0]] = edge[1]; });
    if (left.length && !pinched && !over) {
      var loop = [left[0][0]], here = next[left[0][0]];
      while (here !== undefined && here !== loop[0] && loop.length <= left.length) { loop.push(here); here = next[here]; }
      if (here === loop[0] && loop.length === left.length) {
        // Only where the outline turns is a corner of the shape.
        outline = loop.map(function (k) { return spots[k]; }).filter(function (p, i, all) {
          var a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length];
          return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-5;
        });
      }
    }
    if (tiles.length && !outline && !over && !(figure && figure.loose === true) && tiles.length === list.length) {
      notes.push("the tiles of the picture do not make one shape: they leave a gap, or some lie apart or meet only at a corner. Tiles that are meant to lie apart say so with loose = true.");
    }
    return { tiles: tiles, outline: outline, notes: notes };
  }
  // An area model: {area_model: [across, down]}. Each of the two is taken apart: a whole number and a decimal by
  // their places (23 is 20 and 3, 2.4 is 2 and 0.4), a mixed number into its whole and its fraction, an expression
  // into its terms ("x + 3"), or a list of parts as the pack gives them ([10, 10, 3]). Every pair of parts has its
  // product in a cell, worked out here, and the cells add up to the product of the two. Two fractions of at most 1
  // are a square cut both ways instead, and as = "lattice" is the lattice of digits of two whole numbers.
  // { across, down, cells, total, fractions, lattice, notes }: every label as it is written.
  function areaModelOf(figure) {
    var out = { across: [], down: [], cells: [], total: "", notes: [], fractions: null, lattice: null };
    var sides = figure && figure.area_model, decimal = false;
    function quoted(text) { return "\"" + String(text) + "\""; }
    if (!Array.isArray(sides) || sides.length !== 2) {
      out.notes.push('area_model takes the two things multiplied, [across, down], such as area_model = [23, 14] or ["x + 3", "x + 2"].');
      return out;
    }
    function part(item) {
      var text = String(item).trim().replace(/−/g, "-");
      if (/^-?\d+\.\d+$/.test(text)) { decimal = true; }
      if (/^-?(\d+|\d+\.\d+|\d+\/\d+|\d+ \d+\/\d+)$/.test(text)) { return { text: text, number: F(text) }; }
      if (/[()]/.test(text)) { throw new Error("a part of an area model is one term, such as 2x or -5, and " + quoted(text) + " has brackets in it"); }
      return { text: text, letters: P(text) };
    }
    function places(digits) {
      var found = digits.split("").map(function (digit, n) { return digit + new Array(digits.length - n).join("0"); });
      return found.filter(function (place) { return !/^0+$/.test(place); });
    }
    function apart(side) {
      if (Array.isArray(side)) {
        if (!side.length || side.length > 4) { throw new Error("a side of an area model has 1 to 4 parts"); }
        return side.map(part);
      }
      var text = String(side).trim().replace(/−/g, "-"), m, found;
      if (/^\d+$/.test(text)) { found = places(text); }
      else if ((m = /^(\d+)\.(\d+)$/.exec(text))) {
        decimal = true;
        found = places(m[1]).concat(m[2].split("").map(function (digit, n) { return digit === "0" ? "" : "0." + new Array(n + 1).join("0") + digit; }).filter(Boolean));
      } else if ((m = /^(\d+) (\d+\/\d+)$/.exec(text))) { found = places(m[1]).concat([m[2]]); }
      else if (/^\d+\/\d+$/.test(text)) { found = [text]; }
      else {
        // An expression, by its terms: 2x^2 - 5x + 3 is 2x^2, -5x and 3.
        if (/[()]/.test(text)) { throw new Error("the side " + quoted(text) + " has brackets in it. Give its parts as a list, such as [\"x\", 3]"); }
        found = (text.replace(/\s+/g, "").match(/[+-]?[^+-]+/g) || []).map(function (term) { return term.replace(/^\+/, ""); });
      }
      if (!found.length) { found = ["0"]; }
      if (found.length > 4) { throw new Error("a side of an area model has 1 to 4 parts, and " + quoted(text) + " has " + found.length); }
      return found.map(part);
    }
    function lettered(one) { return one.letters || P(String(one.number)); }
    function times(a, b) { return a.number && b.number ? { number: a.number.mul(b.number) } : { letters: lettered(a).mul(lettered(b)) }; }
    function ends(value) { var d = value.d; while (d % 2n === 0n) { d /= 2n; } while (d % 5n === 0n) { d /= 5n; } return d === 1n; }
    function written(value) { return value.letters ? String(value.letters) : decimal && ends(value.number) ? show(value.number, "decimal") : String(value.number); }
    var across, down;
    try { across = apart(sides[0]); down = apart(sides[1]); } catch (error) { out.notes.push("area_model: " + String(error.message).replace(/\.$/, "") + "."); return out; }
    var cells = down.map(function (b) { return across.map(function (a) { return times(a, b); }); }), flat = [].concat.apply([], cells);
    var total = flat.every(function (cell) { return cell.number; }) ? { number: flat.reduce(function (sum, cell) { return sum.add(cell.number); }, F(0)) } :
      { letters: flat.reduce(function (sum, cell) { return sum.add(lettered(cell)); }, P("0")) };
    out.across = across.map(function (one) { return one.text; });
    out.down = down.map(function (one) { return one.text; });
    out.cells = cells.map(function (row) { return row.map(written); });
    out.total = written(total);
    var whole = /^\d{1,4}$/, piece = /^(\d+)\/(\d+)$/, a = piece.exec(String(sides[0])), b = piece.exec(String(sides[1]));
    if (figure.as === "lattice") {
      if (!(whole.test(String(sides[0])) && whole.test(String(sides[1])))) {
        out.notes.push("area_model: a lattice multiplies two whole numbers of up to 4 digits, digit by digit, such as area_model = [23, 14], as = \"lattice\".");
        return out;
      }
      var top = String(sides[0]).split("").map(Number), side = String(sides[1]).split("").map(Number);
      var product = String(BigInt(String(sides[0])) * BigInt(String(sides[1])));
      while (product.length < top.length + side.length) { product = " " + product; }
      // Each cell is one digit times one digit, its tens over its ones. The product is read down the left side and
      // along the bottom.
      out.lattice = { across: top, down: side, cells: side.map(function (y) { return top.map(function (x) { return [Math.floor(x * y / 10), x * y % 10]; }); }),
        left: product.slice(0, side.length).split(""), bottom: product.slice(side.length).split("") };
    } else if (a && b && Number(a[2]) >= 1 && Number(b[2]) >= 1 && Number(a[1]) <= Number(a[2]) && Number(b[1]) <= Number(b[2])) {
      if (Number(a[2]) > 12 || Number(b[2]) > 12) { out.notes.push("area_model: a square cut for two fractions has at most 12 parts each way."); return out; }
      out.fractions = { across: [Number(a[1]), Number(a[2])], down: [Number(b[1]), Number(b[2])] };
    }
    return out;
  }


  /* ---------- facts the problem's own words name ---------- */


  /* ---------- the place a problem asks to round to ---------- */


  /* ---------- answer checks ---------- */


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
  // (√x squared is x). A letter stands for any real number, so the square root of x squared is |x|, unless the pack
  // says the letter is above zero: letters = { x = "positive" }. Then it is x, as a book that says "assume the letters
  // are positive" has it. FN_POSITIVE holds the letters said to be above zero while a problem is checked.
  function Fn(whole) { this.whole = whole; }
  kind(Fn, true);
  var FN_KERNELS = {}, FN_BY_KEY = {}, FN_POSITIVE = {};
  // letters = { x = "positive" } as the set of letters above zero, and the work done with them so.
  function positiveOf(letters) {
    var out = {};
    if (letters && typeof letters === "object") { Object.keys(letters).forEach(function (name) { if (letters[name] === "positive") { out[name] = true; } }); }
    return out;
  }
  function withLetters(letters, work) {
    var before = FN_POSITIVE;
    FN_POSITIVE = positiveOf(letters);
    try { return work(); } finally { FN_POSITIVE = before; }
  }
  // Whether a letter or a function of something is never below zero: a letter said to be above zero, e^u, |u| and
  // an even root.
  function fnNeverNegative(name) {
    var k = FN_KERNELS[name];
    return k ? k.kind === "exp" || k.kind === "abs" || (k.kind === "root" && k.n % 2 === 0) : has(FN_POSITIVE, name);
  }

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
  // The number above zero that every term has as a factor, of whatever kind: 2 in 2x + 4, π in πx + π, √2 in √2 x.
  // What is left has whole numbers with nothing in common.
  function fnScale(p) {
    var terms = termsOf(p);
    if (!terms.length || terms[0][0] instanceof F) { return fnContent(p); }
    var size = signOfReal(terms[0][0]) > 0 ? terms[0][0] : terms[0][0].neg(), ratios;
    try { ratios = terms.map(function (term) { return term[0].div(size); }); } catch (error) { return fnContent(p); }
    if (!ratios.every(function (ratio) { return ratio instanceof F; })) { return fnContent(p); }
    return size.mul(fnContent(polyFrom(terms.map(function (term, at) { return [ratios[at], term[1]]; }))));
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
      // π is positive. Split a single rational multiple of its power exactly.
      if (c instanceof Exact && isOne(c.below)) {
        var terms = sumTerms(c.above), factors = terms.length === 1 && terms[0][1];
        if (factors && factors.length === 1 && factors[0].base === "π") {
          return fnLnNumber(terms[0][0]).add(fnKernel("ln", polyOf(PI)).mul(factors[0].power));
        }
      }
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
  // A log is split where that keeps every place it has a value: ln(x^2) is 2 ln|x|, ln(x^3) is 3 ln x and ln(x^2 y) is
  // 2 ln|x| + ln y. ln(xy) and ln(A/P) stay one log, since both letters may be below zero, unless the pack says they
  // are above zero: then they are ln x + ln y and ln A − ln P.
  function fnLnWhole(w) {
    w = fnW(w);
    // The log of a number below zero is not real, however the number is written: \ln(\cos 2) has no value.
    if (fnHas(w) && !Object.keys(fnLetters(w, {})).length) {
      var sign = 1;
      try { sign = fnSign(w); } catch (error) { sign = 1; }
      if (sign < 0) { throw new Error("The log of " + fnTex(w) + " is not a real number. A log takes a number above 0."); }
    }
    if (w instanceof Rational) {
      if (fnNeverBelow(w.above) || fnNeverBelow(w.below)) { return fnLnWhole(w.above).sub(fnLnWhole(w.below)); }
      return fnKernel("ln", w);
    }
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
    var out = fnLnNumber(terms[0][0]), powers = terms[0][1];
    var odd = Object.keys(powers).filter(function (name) {
      var k = FN_KERNELS[name];
      return powers[name] % 2 !== 0 && !fnNeverNegative(name) && !(k && (k.kind === "exp" || k.kind === "root"));
    });
    if (odd.length > 1) {
      var together = polyOf(1);
      odd.forEach(function (name) { together = together.mul(lettered(name).pow(powers[name])); });
      out = out.add(fnKernel("ln", together));
    }
    Object.keys(powers).forEach(function (name) {
      if (odd.length > 1 && odd.indexOf(name) >= 0) { return; }
      var k = FN_KERNELS[name], part;
      if (k && k.kind === "exp") {
        part = k.n === "e" ? k.arg : k.arg.mul(fnLnNumber(F(BigInt(k.n))));
      } else if (k && k.kind === "root") {
        part = fnLnWhole(k.arg).div(k.n);
      } else if (powers[name] % 2 === 0 && !fnNeverNegative(name)) {
        part = fnKernel("ln", fnAbsWhole(lettered(name)));
      } else {
        part = fnKernel("ln", lettered(name));
      }
      out = out.add(part.mul(F(powers[name])));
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
    if (w instanceof Rational) {
      // An even root of a fraction is the root above over the root below where one of them is never below zero.
      // Elsewhere it is not: √(x/y) has a value where x and y are both below zero, and √x/√y has none.
      if (n % 2 || fnNeverBelow(w.below) || fnNeverBelow(w.above)) { return fnRootWhole(w.above, n).div(fnRootWhole(w.below, n)); }
      var top = fnTerm(w.above), bottom = fnTerm(w.below);
      if (top && bottom) {
        var powers = {};
        Object.keys(top[1]).forEach(function (name) { powers[name] = top[1][name]; });
        Object.keys(bottom[1]).forEach(function (name) { powers[name] = (powers[name] || 0) - bottom[1][name]; });
        return fnRootTogether(top[0], bottom[0], powers, n);
      }
      return fnKernel("root", w, n);
    }
    var one = fnTerm(w), out;
    if (!termsOf(w).length) { return polyOf(0); }
    if (one) {
      // Under an even root, letters whose signs are not known and that stand to odd powers go together, as does a
      // number below zero in front: what has to be at least zero is their product. √(xy) has a value at x = y = −1.
      var signed = Object.keys(one[1]).filter(function (name) { return one[1][name] % 2 !== 0 && !fnNeverNegative(name); });
      if (n % 2 === 0 && (signed.length > 1 || signOfReal(one[0]) < 0)) { return fnRootTogether(one[0], F(1), one[1], n); }
      out = polyOf(rootOf(one[0], n));
      Object.keys(one[1]).forEach(function (name) { out = out.mul(fnLetterRoot(name, F(one[1][name], n), n)); });
      return out;
    }
    var content = fnContent(w), rest = scaledBy(w, F(1).div(content)), inside = polyOf(1);
    out = polyOf(rootOf(content, n));
    if (n % 2 && fnBelowZero(rest)) { rest = rest.neg(); out = out.neg(); }
    var parts = null;
    if (!fnHas(rest) && plainNumbers(rest)) { try { parts = rest.factored(); } catch (error) { parts = null; } }
    // An odd root of a product is the product of the roots for every real number: the cube root of 2x(x + 2)^2 is
    // ∛2 · ∛x · (∛(x + 2))^2. So each factor has one root, however the product was written. An even root of a product
    // stays whole: √(x(x + 1)) has a value at x = −2, where √x does not.
    if (n % 2 && parts instanceof Factored && isNumber(parts.front) && parts.front instanceof F && parts.front.eq(1) && parts.factors.length > 1) {
      return parts.factors.reduce(function (product, pair) { return product.mul(fnRootWhole(pair[0].pow(pair[1]), n)); }, out);
    }
    if (parts instanceof Factored && isNumber(parts.front) && parts.front instanceof F && parts.front.eq(1) && parts.factors.some(function (pair) { return pair[1] >= n; })) {
      // Out of an even root a factor comes as |u|, the root of (x − 1)^2 being |x − 1|, unless it is never below zero,
      // or it is the one factor left under the root to an odd power: there the root has a value only where it is not.
      var oddLeft = parts.factors.filter(function (pair) { return (pair[1] % n) % 2 === 1; });
      parts.factors.forEach(function (pair) {
        var up = Math.floor(pair[1] / n), barred = n % 2 === 0 && up % 2 === 1 && !fnNeverBelow(pair[0]) && !(oddLeft.length === 1 && oddLeft[0] === pair);
        out = out.mul(fnW(barred ? fnAbsWhole(pair[0]) : pair[0]).pow(up));
        inside = inside.mul(pair[0].pow(pair[1] % n));
      });
      return inside.letters().length ? out.mul(fnTerm(inside) ? fnRootWhole(inside, n) : fnKernel("root", inside, n)) : out;
    }
    // One factor to a power under the root is that power of the factor's root: the sixth root of (x^2 + 1)^2 is
    // the cube root of x^2 + 1.
    if (parts instanceof Factored && isNumber(parts.front) && parts.front instanceof F && parts.front.eq(1) && parts.factors.length === 1 && parts.factors[0][1] > 1) {
      var shared = Number(gcd(BigInt(parts.factors[0][1]), BigInt(n))), base = parts.factors[0][0];
      // An even power under an even root is of |u|: the sixth root of (x − 1)^2 is the cube root of |x − 1|.
      if (n % 2 === 0 && parts.factors[0][1] % 2 === 0 && !fnNeverBelow(base)) { return out.mul(fnRootWhole(fnAbsWhole(base), n / shared).pow(parts.factors[0][1] / shared)); }
      return out.mul(fnKernel("root", base, n / shared).pow(parts.factors[0][1] / shared));
    }
    return out.mul(fnKernel("root", rest, n));
  }
  // An even root of c times letters to powers (below zero for a letter under the bar), kept as one root: what comes
  // out is a whole power of each letter, the size of it where its sign is not known, and the rest stays under the
  // one root. √(x^3 y) is |x|√(xy), √(-2x) is √(-2x) and √(2E/m) is √(2E/m).
  function fnRootTogether(top, bottom, powers, n) {
    var out = polyOf(1), above = polyOf(1), below = polyOf(1);
    if (!(top instanceof F) || !(bottom instanceof F)) {
      // A number with π or a root in it stays under the root as it is: √(V/(πh)).
      above = polyOf(top);
      below = polyOf(bottom);
    } else {
    var c = top.div(bottom), size = signOfReal(c) < 0 ? c.neg() : c;
    above = polyOf(signOfReal(c) < 0 ? -1 : 1);
    // The part of the number that comes out whole comes out: √(8xy) is 2√(2xy).
    var number = rootOf(size, n);
    if (number instanceof F) { out = polyOf(number); } else {
      var whole = F(1);
      [size.n, size.d].forEach(function (part, at) {
        primesOf(part).forEach(function (pair) {
          var up = F(pair[0]).pow(Number(pair[1] / BigInt(n)));
          whole = at ? whole.div(up) : whole.mul(up);
        });
      });
      out = polyOf(whole);
      var left = size.div(whole.pow(n));
      above = above.mul(polyOf(F(left.n))); below = below.mul(polyOf(F(left.d)));
    }
    }
    Object.keys(powers).forEach(function (name) {
      var p = powers[name];
      if (!p) { return; }
      var up = p < 0 ? -Math.floor(-p / n) : Math.floor(p / n), rest = p - up * n, letter = lettered(name);
      if (up) { out = out.mul(fnW(up % 2 && !fnNeverNegative(name) ? fnAbsWhole(letter) : letter).pow(up)); }
      if (rest > 0) { above = above.mul(letter.pow(rest)); } else if (rest < 0) { below = below.mul(letter.pow(-rest)); }
    });
    var inside = below.letters().length || !below.constant().eq(1) ? fnW(above.div(below)) : above;
    if (!Object.keys(fnLetters(inside, {})).length) {
      var value = fnW(inside).constant();
      if (signOfReal(value) < 0) { throw new Error("The square root of " + value + " is not a real number."); }
      return out.mul(polyOf(rootOf(value, n)));
    }
    return out.mul(fnKernel("root", inside, n));
  }
  // A letter to a fraction: x^{7/2} is x^3 times the kernel √x. Out of an even root (n) a letter to an even power is
  // of |x|: the square root of x^2 is |x|, the sixth root of x^2 the cube root of |x|, and the fourth root of x^2 the
  // square root of |x|. To an odd power it is above zero wherever the root has a value, and a root of it stays.
  function fnLetterRoot(name, q, n) {
    var k = FN_KERNELS[name];
    // The power the letter had under the root: q is that power over n, in lowest terms.
    if (n % 2 === 0 && (q.n * BigInt(n) / q.d) % 2n === 0n && !fnNeverNegative(name)) {
      var bar = fnAbsWhole(lettered(name)), whole = q.n / q.d, rest = q.n - whole * q.d, out = fnW(bar).pow(Number(whole));
      return rest ? out.mul(fnRootWhole(bar, Number(q.d)).pow(Number(rest))) : out;
    }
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
        var above = fnNeverNegative(name);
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
    // A log of several letters stands in brackets, \ln(xy), as a log of one stands bare, \ln x.
    if (word === "\\ln" && names.length > 1) { plain = false; }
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
    // A power of π that comes out whole stays in front: π√x, and not √(π²x).
    var pi = parts.pi;
    if (parts.k && parts.k % n === 0) {
      for (var out = 0; out < Math.abs(parts.k) / n; out++) { front = parts.k > 0 ? front.mul(PI) : front.div(PI); }
      pi = F(1);
    }
    if (pi instanceof F && nothing(under.sub(F(1)))) { return null; }
    return { front: front, under: under.mul(pi) };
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
    var exps = {}, angles = {}, rootsUp = {}, rootsDown = {}, lettersUp = [], lettersDown = [], barsUp = [], barsDown = [], laterUp = [], laterDown = [], signs = [];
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
            (sign > 0 ? barsUp : barsDown).push((/\\frac/.test(inside) ? "\\left|" + inside + "\\right|" : "|" + inside + "|") + (power > 1 ? "^{" + power + "}" : ""));
            break;
          case "ln": (sign > 0 ? laterUp : laterDown).push("1" + fnOfTex("\\ln", k.arg, power, !!FN_BARS && FN_BARS[name] === true)); break;
          default: (sign > 0 ? laterUp : laterDown).push("2" + fnOfTex("\\arc" + k.kind.slice(1), k.arg, power));
        }
      });
    }
    each(term.up, 1);
    each(term.down, -1);
    // Bars beside the letters, before a root: 3x^2|y|\sqrt{2x}. Then logs, then angles, each kind in the order of its
    // writing: never in the order they were made.
    barsUp.sort();
    barsDown.sort();
    laterUp = laterUp.sort().map(function (text) { return text.slice(1); });
    laterDown = laterDown.sort().map(function (text) { return text.slice(1); });
    signs.sort(function (a, b) { return a.text < b.text ? -1 : a.text > b.text ? 1 : 0; });
    // A root beside the number joins the roots of the letters: 2√3 x√x is 2x√(3x).
    var indexes = Object.keys(rootsUp);
    if (!(c instanceof F) && indexes.length === 1) {
      var joined = fnUnderRoot(c, Number(indexes[0]));
      if (joined) { rootsUp[indexes[0]].push([polyOf(joined.under), 1]); c = joined.front; }
    }
    // A root above and the same root below are one root of a fraction: √(2E) over √m is √(2E/m) where m is above
    // zero. An even root joins them only where each side is one root, as the printing of a product below keeps it, and
    // one side is never below zero: √x over √(x + 1) is not √(x/(x + 1)), which has a value at x = −2.
    function oneRoot(pairs) {
      var sums = pairs.filter(function (pair) { return !(pair[0] instanceof Poly) || !fnTerm(pair[0]); });
      return !sums.length || sums.length === 1 && sums[0][0] instanceof Poly && pairs.every(function (pair) { return pair === sums[0] || !pair[0].letters().length; });
    }
    Object.keys(rootsDown).forEach(function (n) {
      if (!rootsUp[n]) { return; }
      if (Number(n) % 2 === 0 && !(oneRoot(rootsUp[n]) && oneRoot(rootsDown[n]))) { return; }
      var signed = function (pairs) { return pairs.some(function (pair) { return !fnNeverBelow(pair[0]); }); };
      if (Number(n) % 2 === 0 && signed(rootsUp[n]) && signed(rootsDown[n])) { return; }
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
    // Under one root: what is one term each is multiplied out, x^2y, and a sum to a power keeps its brackets. An odd
    // root of a product is the product of the roots, so all go under one. An even root is not: √x √(x + 1) is not
    // √(x^2 + x), which has a value at x = −2. There each sum has its own root, and a number joins one: √(2x + 2).
    function radicals(roots) {
      var out = [];
      Object.keys(roots).sort(function (a, b) { return a - b; }).forEach(function (n) {
        var groups = [roots[n]];
        // A root above and below already joined into one root of a fraction stays one: √(x/(x + 1)).
        if (Number(n) % 2 === 0 && roots[n].every(function (pair) { return pair[0] instanceof Poly; })) {
          var terms = roots[n].filter(function (pair) { return fnTerm(pair[0]); }), sums = roots[n].filter(function (pair) { return !fnTerm(pair[0]); });
          var number = terms.every(function (pair) { return !(pair[0] instanceof Poly) || !pair[0].letters().length; });
          groups = sums.map(function (pair) { return [pair]; }).sort(function (a, b) { var p = fnTex(a[0][0]), q = fnTex(b[0][0]); return p < q ? -1 : p > q ? 1 : 0; });
          // Roots of terms join only where the one root reads back as them: √2 √x is √(2x), and √x √y is not √(xy),
          // which has a value at x = y = −1.
          var lettered = terms.filter(function (pair) { return pair[0] instanceof Poly && pair[0].letters().length; });
          if (lettered.length > 1) {
            var apart = polyOf(1), whole = polyOf(1);
            lettered.forEach(function (pair) { apart = apart.mul(fnKernel("root", pair[0], Number(n)).pow(pair[1])); whole = whole.mul(pair[0].pow(pair[1])); });
            if (fnKey(fnRootWhole(whole, Number(n))) !== fnKey(apart)) {
              var numbers = terms.filter(function (pair) { return lettered.indexOf(pair) < 0; });
              groups = lettered.map(function (pair, at) { return at ? [pair] : numbers.concat([pair]); }).concat(groups);
              number = null;
            }
          }
          if (number === null) { /* each root of letters is its own */ } else if (!groups.length) { groups = [terms]; } else if (number) { groups[0] = terms.concat(groups[0]); } else { groups.unshift(terms); }
        }
        groups.forEach(function (group) {
          var plain = polyOf(1), raised = [];
          group.forEach(function (pair) {
            if (pair[1] > 1 && !fnTerm(pair[0])) { raised.push("(" + fnTex(pair[0]) + ")^{" + pair[1] + "}"); } else { plain = fnMul(plain, fnInt(pair[0], pair[1])); }
          });
          var first = fnInsideTex(plain), lone = plain instanceof Poly && !plain.letters().length && nothing(plain.constant().sub(F(1)));
          if (raised.length && !lone && !fnTerm(plain)) { first = "(" + first + ")"; }
          out.push("\\sqrt" + (Number(n) === 2 ? "" : "[" + n + "]") + "{" + (raised.length && lone ? "" : first) + raised.sort().join("") + "}");
        });
      });
      return out;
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
    var below = lettersDown.concat(barsDown, radicals(rootsDown), laterDown), front = "";
    var pieces = term.piece ? [term.piece] : lettersUp.concat(barsUp, signs, powerTexts, radicals(rootsUp), laterUp, trig);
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
  // Exact changes of argument used only when comparing two answers. Leave
  // the teacher's chosen phase and frequency intact when printing the key.
  function fnAngleIdentity(k) {
    var w = k.arg, kind = k.kind, sign = 1;
    if (w instanceof Poly) {
      var c = w.constant();
      if (c instanceof Surd && c.unit === "pi" && !c.a.n) {
        var shift = c.b.mul(2);
        if (shift.d === 1n) {
          var n = Number((shift.n % 4n + 4n) % 4n);
          sign = (kind === "cos" ? [1,-1,-1,1] : [1,1,-1,-1])[n];
          if (n % 2) { kind = kind === "cos" ? "sin" : "cos"; }
          w = w.sub(c);
        }
      }
      var term = fnTerm(w);
      if (term && w.degree() === 1 && term[0] instanceof F && absolute(term[0].n) === 2n && term[0].d === 1n) {
        var half = w.div(2), cosine = fnAngle("cos",half);
        return kind === "sin" ? fnAngle("sin",half).mul(cosine).mul(2*sign) : cosine.pow(2).mul(2).sub(1).mul(sign);
      }
    }
    return fnAngle(kind,w).mul(sign);
  }
  // Use the numerator of a difference. Merge products of exponentials
  // with the same base before testing every remaining coefficient for zero.
  function fnIdentity(p, upToConstant) {
    if (p instanceof Rational) {
      if (p.below.degree()) { upToConstant = false; }
      p = p.above;
    }
    // Up to a constant, a log or a sine of a number is a number: ln|2x| and ln|x| differ by ln 2.
    function constant(w) { return !Object.keys(fnLetters(w, {})).length; }
    if (!termsOf(p).length || (upToConstant === true && constant(p))) { return true; }
    if (!fnHas(p) || termsOf(p).length > 128) { return false; }
    var out = polyOf(0), work = 0;
    function times(a,b) {
      work += fnTermCount(a) * fnTermCount(b);
      if (work > 4096) { throw new Error("Identity exceeds the work limit."); }
      return fnMul(a,b);
    }
    termsOf(p).forEach(function (term) {
      var powers = {}, exps = {}, rest = polyOf(term[0]);
      Object.keys(term[1]).forEach(function (name) {
        var k = FN_KERNELS[name], power = term[1][name];
        if (k && k.kind === "exp") {
          exps[k.n] = fnAdd(exps[k.n] || polyOf(0),fnMul(k.arg,polyOf(power)));
        } else if (k && (k.kind === "sin" || k.kind === "cos") && power <= 12) {
          var angle = fnAngleIdentity(k);
          for (var i = 0; i < power; i++) { rest = times(rest,angle); }
        } else { powers[name] = power; }
      });
      Object.keys(exps).forEach(function (base) { rest = times(rest,fnExpOf(base,exps[base])); });
      out = fnAdd(out,times(rest,polyFrom([[F(1),powers]])));
    });
    out = fnReduce(out);
    return out instanceof Poly && (!termsOf(out).length || (upToConstant === true && constant(out)));
  }
  function fnSame(a, b) {
    try { return fnIdentity(fnReduce(fnSub(a,b))); }
    catch (error) { return false; }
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
  var E = new Fn(fnKernel("exp", polyOf(1), "e"));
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
          // A size to an even power is the power with no bars: |x|² is x².
          if (part.a.t === "abs" && part.b.t === "num" && part.b.v.d === 1n && part.b.v.n >= 2n && part.b.v.n % 2n === 0n) { return true; }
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
    try { return fnIdentity(w); } catch (error) { return false; }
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
        return term[1][name] % 2 === 0 || fnNeverNegative(name) || (!!k && (k.kind === "exp" || k.kind === "abs" || (k.kind === "root" && k.n % 2 === 0)));
      });
    });
  }
  // f.integral() is every antiderivative, and f.integral(low, high) the area, exact: e − 1, ln 3, 2 − √2.
  function fnIntegral(f, low, high, letter) {
    if (typeof low === "string" && high === undefined) { letter = low; low = undefined; }
    var w = fnReduce(fnWhole(f, "integral")), x = fnLetterFor(new Fn(w), letter, "integrate"), whole = fnAntiOf(w, x), given = {}, bars = {};
    // A log that the integral brought in is written with bars, ln|x| + C, unless what it is of is never
    // below zero. A log the function had already keeps its own writing.
    (function logs(part) {
      fnW(part).letters().forEach(function (name) { if (fnIs(name)) { if (FN_KERNELS[name].kind === "ln") { given[name] = true; } logs(FN_KERNELS[name].arg); } });
    })(w);
    fnW(whole).letters().forEach(function (name) {
      if (fnIs(name) && FN_KERNELS[name].kind === "ln" && !given[name] && !fnNeverBelow(FN_KERNELS[name].arg)) { bars[name] = true; }
    });
    if (low === undefined && high === undefined) {
      var taken = Object.keys(fnLetters(whole, {}));
      var family = new Family(fnOut(whole), taken.indexOf("C") < 0 ? "C" : "K", x);
      family.bars = bars;
      return family;
    }
    if (low === undefined || high === undefined) { throw new Error("integral takes both ends, as .integral(0, 2), or none for every antiderivative."); }
    // The area takes the antiderivative with its bars: ln|x| is one wherever 1/x has a value, from -3 to -1 too, and
    // ln x is one only above 0. Where the function breaks between the ends, the area is refused below.
    whole = fnBarred(whole, bars);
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
    // The powers on the left: 1500 · 1.04^t = 3000 is t ln 1.04 = ln 2, and A = P e^{rt} is rt = ln(A/P).
    if (all.length === 2 && all[0].bare) { all = [all[1], all[0]]; }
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
    if (k.kind === "root") {
      if (k.n % 2 === 0 && isNumber(fnOut(is)) && compared(fnOut(is), F(0)) < 0) { throw new Error("solvedFor: an even root is never below zero, so this has no solution."); }
      return new Equation(fnOut(k.arg), fnOut(fnInt(is, k.n))).solvedFor(name, called);
    }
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
      return fnSame(fnReduce(fnSlope(rest, x)), fnReduce(fnSlope(mine, x))) && !fnLeftToDo(stated.tree, stated.e) && fnTermCount(stated.raw) <= fnTermCount(mine) + 2 &&
        !fnNarrower(rest, mine, family.bars, x);
    } catch (error) {
      return false;
    }
  }
  // An antiderivative with each log in bars that bars marks: ln x as ln|x|.
  function fnBarred(whole, bars) {
    var map = {}, any = false;
    Object.keys(bars || {}).forEach(function (name) { if (fnIs(name)) { map[name] = fnW(fnLnWhole(fnAbsWhole(FN_KERNELS[name].arg))); any = true; } });
    return any ? fnPut(whole, map) : whole;
  }
  // Whether a stated antiderivative has no value at a place where the worked one has: \ln x + C has none at -2,
  // where \ln|x| + C, every antiderivative of 1/x, has. Their slopes are the same wherever both have a value, so
  // only their values tell them apart. A letter said to be above zero is tried above zero only, and any other
  // letter of the problem is 2.
  var FN_TRIED = ["-7/2", "-2", "-1", "-1/2", "-1/3", "1/3", "1/2", "1", "2", "7/2"];
  function fnNarrower(stated, mine, bars, x) {
    var wide = fnBarred(mine, bars), others = {};
    [wide, stated].forEach(function (w) { Object.keys(fnLetters(fnW(w), {})).forEach(function (name) { if (name !== x) { others[name] = true; } }); });
    function valued(w, at) {
      var map = {};
      Object.keys(others).forEach(function (name) { map[name] = polyOf(F(2)); });
      map[x] = polyOf(F(at));
      try { fnPut(w, map); return true; } catch (error) { return /not a real number|divides by zero|is zero there|has no value|above 0/.test(error.message) ? false : null; }
    }
    return FN_TRIED.some(function (at) {
      if (has(FN_POSITIVE, x) && at.charAt(0) === "-") { return false; }
      return valued(wide, at) === true && valued(stated, at) === false;
    });
  }

  // --- an answer that is itself an integral or a sum, not worked out ---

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
  function fnReadEnd(text) {
    var said = plainMarks(fnBraced(text)).replace(/\s+/g, "");
    if (said === "∞" || said === "+∞") { return Infinity; }
    if (said === "-∞") { return -Infinity; }
    return fnReduce(fnW(fnOfNode(readMath(fnBraced(text)), true)));
  }
  var FN_SMALL = "(\\{(?:[^{}]|\\{[^{}]*\\})*\\}|\\\\[A-Za-z]+|-?[^\\s{}\\\\^_])";
  function readNotation(text, sigma, student) {
    var input = writtenPowers(text);
    if (input.length > 2048 || /[\p{Sc}°%]/u.test(input)) { return null; }
    function end(raw) {
      if (student && !/^[+−-]?(?:∞|\\infty)$/.test(fnBraced(raw)) && !algebraAnswer(fnBraced(raw), true)) {
        throw new Error("unreadable bound");
      }
      return fnReadEnd(raw);
    }
    if (!sigma) {
      var said = input.replace(/\\limits(?![A-Za-z])/g, "").replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").trim();
      var m = new RegExp("^(?:\\\\int|∫)\\s*_\\s*" + FN_SMALL + "\\s*\\^\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said), turned = false;
      if (!m) { m = new RegExp("^(?:\\\\int|∫)\\s*\\^\\s*" + FN_SMALL + "\\s*_\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said); turned = true; }
      if (!m) { return null; }
      var body = /^([\s\S]*?)(?:\\[,;:! ]|\s)*(?:\\mathrm\s*\{\s*d\s*\}|d)\s*(\\[A-Za-z]+|[A-Za-z])\s*$/.exec(m[3]);
      if (!body || !body[1].trim()) { return null; }
      var letter = letterName(body[2]), tree = readMath(body[1]);
      var ends = [end(turned ? m[2] : m[1]), end(turned ? m[1] : m[2])];
      var inside = body[1];
    } else {
      var said = input.replace(/\\limits(?![A-Za-z])/g, "").replace(/\\[dt]frac(?![A-Za-z])/g, "\\frac").trim();
      var m = new RegExp("^(?:\\\\sum|∑|Σ)\\s*_\\s*\\{\\s*(\\\\[A-Za-z]+|[A-Za-z])\\s*=([^{}]*(?:\\{[^{}]*\\}[^{}]*)*)\\}\\s*\\^\\s*" + FN_SMALL + "([\\s\\S]*)$").exec(said);
      if (!m || !m[4].trim()) { return null; }
      var letter = letterName(m[1]), tree = readMath(m[4]);
      // What is added up, where it is a sum itself, stands in brackets: without them only its first term is summed.
      var body = m[4].replace(/\\left\s*\(/g, "(").replace(/\\right\s*\)/g, ")").trim(), depth = 0, closes = -1;
      for (var at = 0; at < body.length && closes < 0; at++) {
        if (body[at] === "(") { depth += 1; } else if (body[at] === ")") { depth -= 1; if (!depth) { closes = at; } }
      }
      if ((tree.t === "+" || tree.t === "-") && !(body[0] === "(" && closes === body.length - 1)) { return null; }
      var ends = [end(m[2]), end(m[3])];
      inside = m[4];
    }
    if (student) {
      var expression = algebraAnswer(inside, true);
      if (!expression || expression.op || expression.holes.length) { return null; }
    }
    if (fnLeftToDo(tree, letter !== "e")) { return null; }
    return {letter:letter, whole:fnReduce(fnW(fnOfNode(tree, letter !== "e"))), ends:ends};
  }
  function sameNotation(key, typed, student) {
    if (!typed || !key || (key.letter !== typed.letter && has(fnLetters(typed.whole, {}), key.letter))) { return false; }
    var shift = fnShift(key.ends, typed.ends), map = {};
    if (shift === null) { return false; }
    map[typed.letter] = fnAdd(lettered(key.letter), shift);
    var moved = fnReduce(fnPut(typed.whole, map));
    if (fnKey(moved) === fnKey(key.whole)) { return true; }
    if (!student) { return fnSame(moved, key.whole); }
    var gap = fnReduce(fnSub(moved, key.whole));
    return gap instanceof Poly && !termsOf(gap).length;
  }

  // --- its value at a plain number, as a decimal, for zeros, turning points and areas worked in decimals ---

  function fnPlain(dec) {
    var below = dec < 0n, size = below ? -dec : dec, text = String(size / DEC) + "." + String(size % DEC + DEC).slice(1, 25);
    return (below ? -1 : 1) * Number(text);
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
    return bits <= 1000 ? steadyMath.log(Number(n)) : steadyMath.log(Number(n >> BigInt(bits - 64))) + (bits - 64) * Math.LN2;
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

  /* ---------- lists whose order does not count ---------- */

  // The solutions of an equation, the points found on a curve and the things in a set come in no order of their own,
  // so a stated answer lists them in any. A list a check builds itself is in the order it is built.
  function unordered(method) { return function () { return inAnyOrder(method.apply(this, arguments)); }; }
  [[Poly, ["roots", "complexRoots", "turningPoints", "maxima", "minima", "inflections"]], [Sett, ["list", "subsets"]], [Repeating, ["within"]],
    [Numbers, ["mode", "outliers"]]].forEach(function (pair) {
    pair[1].forEach(function (name) { pair[0].prototype[name] = unordered(pair[0].prototype[name]); });
  });

  /* ---------- answers that are a word: names from definitions, claims, patterns and moves ---------- */


  // ---- Shapes named from their corners ----
  // Shape([[0, 0], [5, 0], [8, 4], [3, 4]]) is the polygon through those corners in order, Shape("hexagon") the
  // regular one, and Shape(figure) the shape a picture draws. It works in exact numbers, so a square is a square and
  // not nearly one. .name is the most particular name of a quadrilateral (square, rectangle, rhombus, parallelogram,
  // trapezoid, kite or quadrilateral), "triangle" for a triangle and polygon(n) for the rest. A triangle has .bySides
  // (equilateral, isosceles or scalene) and .byAngles (acute, right or obtuse). .sides, .right, .acute, .obtuse and
  // .parallel count sides, angles of each kind and pairs of parallel sides; .regular and .convex say whether;
  // .symmetry is how many lines of symmetry it has and .turns the order of its turning symmetry, 1 where it has none.
  // .is("rhombus") says whether it is one: a square is a rectangle and a rhombus as well.
  var REGULAR_NAMES = { "equilateral triangle": 3, square: 4 };
  function regularCount(text) {
    var name = String(text).trim().toLowerCase().replace(/^an? /, "").replace(/^regular /, "");
    if (has(REGULAR_NAMES, name)) { return REGULAR_NAMES[name]; }
    for (var n = 3; n < POLYGONS.length; n++) { if (POLYGONS[n].indexOf(name) >= 0) { return n === 4 ? 0 : n; } }
    return 0;
  }
  function vectorOf(a, b) { return [b[0].sub(a[0]), b[1].sub(a[1])]; }
  function dotOf(u, v) { return u[0].mul(v[0]).add(u[1].mul(v[1])); }
  function crossOf(u, v) { return u[0].mul(v[1]).sub(u[1].mul(v[0])); }
  function sameCorner(a, b) { return a[0].eq(b[0]) && a[1].eq(b[1]); }
  function cornersOf(given) {
    var list = given && !Array.isArray(given) && typeof given === "object" && given.shape !== undefined ? given.shape : given;
    var said = 'Shape takes the corners of a polygon in order round it, as Shape([[0, 0], [4, 0], [4, 3]]), a regular one by name, as Shape("hexagon"), or a picture of a shape, Shape(figure).';
    if (typeof list === "string") {
      var count = regularCount(list);
      if (!count) { throw new Error('Shape("' + list + '") names no regular polygon. ' + said); }
      return count;
    }
    if (!Array.isArray(list) || list.length < 3 || list.length > 12) { throw new Error(said); }
    return list.map(function (corner) {
      var xy = corner instanceof Tuple ? corner.items : corner;
      if (!xy || xy.length !== 2) { throw new Error(said); }
      return [fractionOf(xy[0], "Shape"), fractionOf(xy[1], "Shape")];
    });
  }
  // Two sides cross where neither ends on the other: a shape whose sides cross is not one polygon.
  function sidesCross(p, q, r, s) {
    function side(a, b, c) { return signOf(crossOf(vectorOf(a, b), vectorOf(a, c))); }
    function within(a, b, c) { return c[0].cmp(a[0].lt(b[0]) ? a[0] : b[0]) >= 0 && c[0].cmp(a[0].lt(b[0]) ? b[0] : a[0]) <= 0 && c[1].cmp(a[1].lt(b[1]) ? a[1] : b[1]) >= 0 && c[1].cmp(a[1].lt(b[1]) ? b[1] : a[1]) <= 0; }
    var d1 = side(r, s, p), d2 = side(r, s, q), d3 = side(p, q, r), d4 = side(p, q, s);
    if (d1 * d2 < 0 && d3 * d4 < 0) { return true; }
    return (d1 === 0 && within(r, s, p)) || (d2 === 0 && within(r, s, q)) || (d3 === 0 && within(p, q, r)) || (d4 === 0 && within(p, q, s));
  }
  // The lines of symmetry of a polygon: each maps corner j to corner k - j, and is the line every such pair of
  // corners lies square across. A line is given by a point on it and its direction.
  function mirrorsOf(p) {
    var n = p.length, found = [];
    for (var k = 0; k < n; k++) {
      var i = 0;
      while (i < n && sameCorner(p[i], p[((k - i) % n + n) % n])) { i++; }
      if (i === n) { continue; }
      var a = p[i], b = p[((k - i) % n + n) % n], normal = vectorOf(a, b), middle = [a[0].add(b[0]).div(F(2)), a[1].add(b[1]).div(F(2))];
      var size = dotOf(normal, normal), ok = true;
      for (var j = 0; j < n && ok; j++) {
        var q = p[j], t = dotOf(vectorOf(middle, q), normal).mul(F(2)).div(size);
        ok = sameCorner([q[0].sub(t.mul(normal[0])), q[1].sub(t.mul(normal[1]))], p[((k - j) % n + n) % n]);
      }
      if (ok) { found.push({ at: middle, along: [normal[1].neg(), normal[0]] }); }
    }
    return found;
  }
  // How many turns about its middle bring the polygon onto itself, counting the whole turn.
  function turnOrder(p) {
    var n = p.length, middle = [F(0), F(0)], count = 1;
    p.forEach(function (c) { middle = [middle[0].add(c[0]), middle[1].add(c[1])]; });
    middle = [middle[0].div(F(n)), middle[1].div(F(n))];
    var u = p.map(function (c) { return vectorOf(middle, c); });
    for (var s = 1; s < n; s++) {
      var w = u.map(function (one, j) { return u[(j + s) % n]; }), size = dotOf(u[0], u[0]);
      if (size.n === 0n) { continue; }
      var a = dotOf(u[0], w[0]).div(size), b = crossOf(u[0], w[0]).div(size);
      if (!a.mul(a).add(b.mul(b)).eq(F(1))) { continue; }
      if (u.every(function (one, j) { return one[0].mul(a).sub(one[1].mul(b)).eq(w[j][0]) && one[0].mul(b).add(one[1].mul(a)).eq(w[j][1]); })) { count++; }
    }
    return count;
  }
  function shapeFromCorners(p) {
    var n = p.length, edges = [], i;
    for (i = 0; i < n; i++) {
      if (sameCorner(p[i], p[(i + 1) % n])) { throw new Error("Shape: two corners in a row are the same point, " + p[i][0] + ", " + p[i][1] + ". Give each corner once."); }
      edges.push(vectorOf(p[i], p[(i + 1) % n]));
    }
    var twice = F(0);
    for (i = 0; i < n; i++) { twice = twice.add(crossOf(p[i], p[(i + 1) % n])); }
    var way = signOf(twice);
    if (!way) { throw new Error("Shape: these corners enclose nothing."); }
    for (i = 0; i < n; i++) {
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) { continue; }
        if (sidesCross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) { throw new Error("Shape: two sides of this shape cross. Give the corners in order round the shape."); }
      }
    }
    var acute = 0, right = 0, obtuse = 0, reflex = 0, angles = [];
    for (i = 0; i < n; i++) {
      var before = edges[(i - 1 + n) % n], after = edges[i], turn = signOf(crossOf(before, after));
      if (turn === 0) { throw new Error("Shape: the corner at " + p[i][0] + ", " + p[i][1] + " lies on a straight line between its neighbours, so it is no corner. Leave it out."); }
      if (turn !== way) { reflex++; angles.push(null); continue; }
      var inside = dotOf(before, after).neg();   // the two sides as they leave the corner
      var kind = signOf(inside);
      if (kind > 0) { acute++; } else if (kind === 0) { right++; } else { obtuse++; }
      // How wide the angle is, as a number that ordersOf angles: its cosine squared, with its sign.
      angles.push(inside.mul(inside).mul(F(kind)).div(dotOf(before, before).mul(dotOf(after, after))));
    }
    var lengths = edges.map(function (e) { return dotOf(e, e); });
    var equal = lengths.every(function (one) { return one.eq(lengths[0]); });
    var regular = !reflex && equal && angles.every(function (one) { return one !== null && one.eq(angles[0]); });
    var parallel = 0;
    for (i = 0; i < n; i++) { for (var k = i + 1; k < n; k++) { if (crossOf(edges[i], edges[k]).n === 0n) { parallel++; } } }
    var mirrors = mirrorsOf(p);
    var o = { sides: n, corners: p, regular: regular, convex: !reflex, right: right, acute: acute, obtuse: obtuse, parallel: parallel,
      symmetry: mirrors.length, turns: turnOrder(p), equal: equal, lengths: lengths, edges: edges, mirrors: mirrors };
    return o;
  }
  // The classes a quadrilateral is in. A trapezoid has at least one pair of parallel sides by the inclusive
  // definition, and exactly one by the exclusive one: where the two give different answers, the check says which.
  function quadOf(o) {
    if (o.named) { return { pairs: 2, equal: true, right: 4, kite: true, legs: true }; }
    var e = o.edges, l = o.lengths, p02 = crossOf(e[0], e[2]).n === 0n, p13 = crossOf(e[1], e[3]).n === 0n;
    return { pairs: (p02 ? 1 : 0) + (p13 ? 1 : 0), equal: o.equal, right: o.right,
      kite: (l[0].eq(l[1]) && l[2].eq(l[3])) || (l[1].eq(l[2]) && l[3].eq(l[0])),
      legs: p02 && !p13 ? l[1].eq(l[3]) : p13 && !p02 ? l[0].eq(l[2]) : false };
  }
  function trapezoidWay(q, inclusive, exclusive, definition, name) {
    if (inclusive === exclusive) { return inclusive; }
    if (definition === "inclusive") { return inclusive; }
    if (definition === "exclusive") { return exclusive; }
    throw new Error("Whether a " + (q.right && q.pairs === 2 ? (q.equal ? "square" : "rectangle") : q.equal ? "rhombus" : "parallelogram") + " is a " + name +
      " depends on the definition: by the inclusive one, a trapezoid has at least one pair of parallel sides, and it is; by the exclusive one, exactly one, and it is not. " +
      'Say which your class uses, "inclusive" or "exclusive", after the name: .is("' + name + '", "inclusive"), or always("parallelogram", "trapezoid", "exclusive").');
  }
  var SHAPE_CLASSES = {
    polygon: function () { return true; },
    convex: function (o) { return o.convex; },
    concave: function (o) { return !o.convex; },
    regular: function (o) { return o.regular; },
    equilateral: function (o) { return o.sides === 3 && o.equal; },
    isosceles: function (o) { return o.sides === 3 && (o.named || o.lengths[0].eq(o.lengths[1]) || o.lengths[1].eq(o.lengths[2]) || o.lengths[2].eq(o.lengths[0])); },
    scalene: function (o) { return o.sides === 3 && !SHAPE_CLASSES.isosceles(o); },
    acute: function (o) { return o.sides === 3 && o.acute === 3; },
    right: function (o) { return o.sides === 3 && o.right === 1; },
    obtuse: function (o) { return o.sides === 3 && o.obtuse === 1; },
    parallelogram: function (o) { return o.sides === 4 && quadOf(o).pairs === 2; },
    rectangle: function (o) { var q = o.sides === 4 && quadOf(o); return !!q && q.pairs === 2 && q.right > 0; },
    rhombus: function (o) { return o.sides === 4 && o.equal; },
    square: function (o) { var q = o.sides === 4 && quadOf(o); return !!q && q.equal && q.right > 0; },
    kite: function (o) { return o.sides === 4 && quadOf(o).kite; },
    trapezoid: function (o, definition) {
      if (o.sides !== 4) { return false; }
      var q = quadOf(o);
      return trapezoidWay(q, q.pairs >= 1, q.pairs === 1, definition, "trapezoid");
    },
    "isosceles trapezoid": function (o, definition) {
      if (o.sides !== 4) { return false; }
      var q = quadOf(o);
      return trapezoidWay(q, (q.pairs === 1 && q.legs) || (q.pairs === 2 && q.right > 0), q.pairs === 1 && q.legs, definition, "isosceles trapezoid");
    },
    "right trapezoid": function (o, definition) {
      if (o.sides !== 4) { return false; }
      var q = quadOf(o);
      return trapezoidWay(q, q.pairs >= 1 && q.right > 0, q.pairs === 1 && q.right > 0, definition, "right trapezoid");
    }
  };
  for (var polygonSides = 3; polygonSides < 13; polygonSides++) {
    (function (count) { SHAPE_CLASSES[POLYGONS[count][0]] = function (o) { return o.sides === count; }; })(polygonSides);
  }
  SHAPE_CLASSES["regular polygon"] = SHAPE_CLASSES.regular;


  // A polynomial in one letter as its coefficients, from the plain number up; its value at x; what is left when
  // one is divided by another.
  function polyValue(list, x) { var out = F(0); for (var i = list.length - 1; i >= 0; i--) { out = out.mul(x).add(list[i]); } return out; }
  function leftOver(a, b) {
    a = a.slice();
    while (a.length >= b.length && a.length) {
      var times = a[a.length - 1].div(b[b.length - 1]), shift = a.length - b.length;
      for (var k = 0; k < b.length; k++) { a[shift + k] = a[shift + k].sub(times.mul(b[k])); }
      a.pop();
      while (a.length && a[a.length - 1].n === 0n) { a.pop(); }
    }
    return a;
  }
  // Sturm's row for a polynomial: how many times its signs change at a number. The roots between two numbers
  // that are not roots are the difference.
  function sturmRow(list) {
    var row = [list, list.slice(1).map(function (c, i) { return c.mul(F(i + 1)); })];
    while (row[row.length - 1].length > 1) {
      var rest = leftOver(row[row.length - 2], row[row.length - 1]);
      if (!rest.length) { break; }
      row.push(rest.map(function (c) { return c.neg(); }));
    }
    return row;
  }
  function changesAt(row, x) {
    var signs = row.map(function (one) { return signOf(polyValue(one, x)); }).filter(Boolean);
    return signs.reduce(function (count, sign, i) { return count + (i && sign !== signs[i - 1] ? 1 : 0); }, 0);
  }
  // Every root of a polynomial in one letter is nearer 0 than this.
  function rootBound(list) {
    var top = list[list.length - 1].abs(), most = F(0);
    list.slice(0, -1).forEach(function (c) { var q = c.abs().div(top); if (q.gt(most)) { most = q; } });
    return most.add(F(1));
  }

  // ---- Patterns that repeat ----
  // Pattern(["star", "heart", "heart", "star", "heart", "heart", "?"]) is a pattern that repeats: .unit is its part
  // that repeats, .period how many things that is, .missing what goes where "?" is (a list where there are
  // several), .next what comes after the last, and .at(9) what is ninth. For a pattern with one thing that breaks
  // it, .mistake is where that thing is, counting from 1, and .belongs what goes there. Pattern(figure) reads a
  // picture of a pattern.
  function patternKey(item) { return item === null ? null : typeof item === "number" ? "#" + item : String(item).trim().toLowerCase(); }
  function patternItems(given) {
    var list = given && !Array.isArray(given) && typeof given === "object" && given.pattern !== undefined ? given.pattern : given;
    if (!Array.isArray(list) || list.length < 2) { throw new Error('Pattern takes the things of a pattern in order, with "?" where one is missing: Pattern(["red", "blue", "red", "?"]), or a picture, Pattern(figure).'); }
    return list.map(function (item) { return item === "?" || item === "" ? null : typeof item === "number" ? item : item instanceof F ? Number(item.n) / Number(item.d) : String(item).trim(); });
  }
  // The shortest part that repeats, shown at least twice, with no two things in one place of it that differ.
  function periodOf(items) {
    for (var p = 1; p <= Math.floor(items.length / 2); p++) {
      var unit = [], ok = true;
      for (var i = 0; i < items.length && ok; i++) {
        if (items[i] === null) { continue; }
        var at = i % p;
        if (unit[at] === undefined) { unit[at] = items[i]; } else if (patternKey(unit[at]) !== patternKey(items[i])) { ok = false; }
      }
      if (ok && unit.length === p && Array.from(unit).every(function (one) { return one !== undefined; })) { return unit; }
    }
    return null;
  }
  // The one thing that breaks a pattern: the shortest part that repeats, once that one thing is put right.
  function breakOf(items) {
    for (var p = 1; p <= Math.floor(items.length / 2); p++) {
      var wrong = [], belongs = [], ok = true;
      for (var at = 0; at < p && ok; at++) {
        var group = [], counts = {};
        for (var i = at; i < items.length; i += p) { if (items[i] !== null) { group.push(i); counts[patternKey(items[i])] = (counts[patternKey(items[i])] || 0) + 1; } }
        var keys = Object.keys(counts);
        if (keys.length === 1) { continue; }
        // One thing differs from the rest, which agree and are at least two.
        var odd = keys.filter(function (key) { return counts[key] === 1; }), main = keys.filter(function (key) { return counts[key] >= 2; });
        if (keys.length !== 2 || odd.length !== 1 || main.length !== 1) { ok = false; continue; }
        group.forEach(function (i) { if (patternKey(items[i]) === odd[0]) { wrong.push(i); } else { belongs.push(items[i]); } });
      }
      if (ok && wrong.length === 1) { return { at: wrong[0], belongs: belongs[0], period: p }; }
    }
    return null;
  }


  // What a picture of a shape or a pattern needs worked out: the lines of symmetry and the place of a mistake.
  function shapeLines(figure) {
    var corners = cornersOf(figure);
    if (typeof corners === "number") { return null; }
    return mirrorsOf(shapeFromCorners(corners).corners).map(function (line) {
      return [[line.at[0].toNumber(), line.at[1].toNumber()], [line.along[0].toNumber(), line.along[1].toNumber()]];
    });
  }
  function patternMarks(figure) {
    var items = patternItems(figure), unit = periodOf(items), broken = unit ? null : breakOf(items);
    return { period: unit ? unit.length : null, mistake: broken ? broken.at : null };
  }

  /* ---------- a proof in two columns, read line by line ---------- */


  // The commands and environments MathJax 3.2.2 knows, as the page loads it (tex-svg-full with color): every name its
  // TeX parser handles, asked of MathJax in a browser, and \emph, \u and \v, which it reads inside \text{}. A command
  // outside these prints in red as it was typed.
  var TEX_COMMANDS = "AXC Aboxed And ArrowBetweenLines Arrowvert Axiom AxiomC BIC Bbb Bbbk Big Bigg Biggl Biggm Biggr Bigl Bigm Bigr BinaryInf BinaryInfC Box Bra Braket Bumpeq Cap Colonapprox Coloneq Coloneqq Colonsim Cup DeclareMathOperator DeclarePairedDelimiter DeclarePairedDelimiterX DeclarePairedDelimiterXPP DeclarePairedDelimiters DeclarePairedDelimitersX DeclarePairedDelimitersXPP Delta Diamond Doteq Downarrow Eqcolon Eqqcolon Finv Game Gamma Huge Im Join Ket Ketbra LARGE LL LaTeX Lambda Large LeftLabel Leftarrow Leftrightarrow Lleftarrow Longleftarrow Longleftrightarrow Longrightarrow Lsh MTFlushSpaceAbove MTFlushSpaceBelow MTThinColon MoveEqLeft Newextarrow Omega Phi Pi Pr Psi QuaternaryInf QuaternaryInfC QuinaryInf QuinaryInfC RL Re RightLabel Rightarrow Rrightarrow Rsh Rule S Set Sigma Space Subset Supset TIC TeX Theta Tiny TrinaryInf TrinaryInfC UIC UnaryInf UnaryInfC Uparrow Updelta Updownarrow Upgamma Uplambda Upomega Upphi Uppi Uppsi Upsigma Upsilon Uptheta Upupsilon Upxi Vdash Vert Vvdash Xi above abovewithdelims acute adjustlimits aleph alpha alwaysDashedLine alwaysNoLine alwaysRootAtBottom alwaysRootAtTop alwaysSingleLine alwaysSolidLine amalg angle approx approxeq arccos arcsin arctan arg array arrowvert ast asymp atop atopwithdelims backepsilon backprime backsim backsimeq backslash bar barwedge bbFont bbox bcancel because begin beta beth between bf big bigcap bigcirc bigcup bigg biggl biggm biggr bigl bigm bigodot bigoplus bigotimes bigr bigsqcup bigstar bigtimes bigtriangledown bigtriangleup biguplus bigvee bigwedge binom blacklozenge blacksquare blacktriangle blacktriangledown blacktriangleleft blacktriangleright bmod boldsymbol bot bowtie boxdot boxed boxminus boxplus boxtimes bra brace bracevert brack braket breve buildrel bullet bumpeq cal cancel cancelto cap cases cdot cdotp cdots ce cellcolor celsius centerOver centercolon centerdot centernot cfrac check checkmark chi choose circ circeq circlearrowleft circlearrowright circledR circledS circledast circledcirc circleddash clap class clubsuit colon colonapprox coloneq coloneqq colonsim color colorbox columncolor complement cong coprod cos cosh cot coth cr cramped crampedclap crampedllap crampedrlap crampedsubstack csc cssId cup curlyeqprec curlyeqsucc curlyvee curlywedge curvearrowleft curvearrowright dagger daleth dashedLine dashleftarrow dashrightarrow dashv dbinom dblcolon ddagger ddddot dddot ddot ddots def definecolor deg degree delta det dfrac diagdown diagup diamond diamondsuit digamma dim displaylines displaystyle div divideontimes divsymbol dot doteq doteqdot dotplus dots dotsb dotsc dotsi dotsm dotso doublebarwedge doublecap doublecup downarrow downdownarrows downharpoonleft downharpoonright ell emph empheqbigl empheqbiglVert empheqbiglangle empheqbiglbrace empheqbiglbrack empheqbiglceil empheqbiglfloor empheqbiglparen empheqbiglvert empheqbigr empheqbigrVert empheqbigrangle empheqbigrbrace empheqbigrbrack empheqbigrceil empheqbigrfloor empheqbigrparen empheqbigrvert empheql empheqlVert empheqlangle empheqlbrace empheqlbrack empheqlceil empheqlfloor empheqlparen empheqlvert empheqr empheqrVert empheqrangle empheqrbrace empheqrbrack empheqrceil empheqrfloor empheqrparen empheqrvert emptyset enclose end enspace epsilon eqalign eqalignno eqcirc eqcolon eqqcolon eqref eqsim eqslantgtr eqslantless equiv eta eth exists exp fCenter fallingdotseq fbox fcolorbox flat forall frac frak framebox frown gamma gcd ge genfrac geq geqq geqslant gets gg ggg gggtr gimel gnapprox gneq gneqq gnsim grave gt gtrapprox gtrdot gtreqless gtreqqless gtrless gtrsim gvertneqq hat hbar hbox hdashline heartsuit hfil hfill hfilll hline hom hookleftarrow hookrightarrow hphantom href hskip hslash hspace huge idotsint iff iiiint iiint iint imath impliedby implies in inf infty injlim int intercal intop iota it jmath kappa ker kern ket ketbra lVert label lambda land langle large lbrace lbrack lceil ldotp ldots le leadsto left leftarrow leftarrowtail leftharpoondown leftharpoonup leftleftarrows leftrightarrow leftrightarrows leftrightharpoons leftrightsquigarrow leftroot leftthreetimes leq leqalignno leqq leqslant lessapprox lessdot lesseqgtr lesseqqgtr lessgtr lesssim let lfloor lg lgroup lhd lim liminf limits limsup ll llap llcorner lll llless lmoustache ln lnapprox lneq lneqq lnot lnsim log longLeftrightharpoons longRightleftharpoons longleftarrow longleftrightarrow longleftrightarrows longmapsto longrightarrow longrightleftharpoons looparrowleft looparrowright lor lower lozenge lparen lrcorner lt ltimes lvert lvertneqq maltese mapsto mathbb mathbf mathbfcal mathbffrak mathbfit mathbfscr mathbfsf mathbfsfit mathbfsfup mathbfup mathbin mathcal mathchoice mathclap mathclose mathfrak mathinner mathit mathllap mathmakebox mathmbox mathnormal mathop mathopen mathord mathpunct mathrel mathring mathrlap mathrm mathscr mathsf mathsfit mathsfup mathstrut mathtip mathtoolsset mathtt mathup matrix max mbox measuredangle mho micro mid middle min minCDarrowheight minCDarrowwidth mit mkern mmlToken mod models moveleft moveright mp mskip mspace mu multimap nLeftarrow nLeftrightarrow nRightarrow nVDash nVdash nabla natural ncong ndownarrow ne nearrow neg negmedspace negthickspace negthinspace neq newcommand newenvironment newline newtagform nexists ngeq ngeqq ngeqslant ngtr ni nleftarrow nleftrightarrow nleq nleqq nleqslant nless nmid noLine nobreakspace nolimits nonscript nonumber normalsize not notChar notag notin nparallel nprec npreceq nrightarrow nshortmid nshortparallel nsim nsubseteq nsubseteqq nsucc nsucceq nsupseteq nsupseteqq ntriangleleft ntrianglelefteq ntriangleright ntrianglerighteq nu nuparrow nvDash nvdash nwarrow odot ohm oint oldstyle omega omicron ominus operatorname oplus ordinarycolon oslash otimes over overbrace overbracket overleftarrow overleftrightarrow overline overparen overrightarrow overset overunderset overwithdelims owns parallel partial perp perthousand phantom phi pi pitchfork pm pmatrix pmb pmod pod prec precapprox preccurlyeq preceq precnapprox precneqq precnsim precsim prescript prime prod projlim propto psi pu qquad quad rVert raise rangle rbrace rbrack rceil ref refeq renewcommand renewenvironment renewtagform require restriction rfloor rgroup rhd rho right rightarrow rightarrowtail rightharpoondown rightharpoonup rightleftarrows rightleftharpoons rightrightarrows rightsquigarrow rightthreetimes risingdotseq rlap rm rmoustache root rootAtBottom rootAtTop rowcolor rparen rtimes rule rvert scr scriptscriptstyle scriptsize scriptstyle searrow sec set setminus sf sharp shortmid shortparallel shortvdotswithin shoveleft shoveright sideset sigma sim simeq sin singleLine sinh skew small smallfrown smallint smallsetminus smallsmile smash smile solidLine space spadesuit sphericalangle splitdfrac splitfrac sqcap sqcup sqrt sqsubset sqsubseteq sqsupset sqsupseteq square stackbin stackrel star strut style subset subseteq subseteqq subsetneq subsetneqq substack succ succapprox succcurlyeq succeq succnapprox succneqq succnsim succsim sum sup supset supseteq supseteqq supsetneq supsetneqq surd swarrow symbb symbf symbfcal symbffrak symbfit symbfscr symbfsf symbfsfit symbfsfup symbfup symcal symfrak symit symnormal symrm symscr symsf symsfit symsfup symtt symup tag tan tanh tau tbinom text textacutedbl textasciiacute textasciibreve textasciicaron textasciicircum textasciidieresis textasciimacron textasciitilde textasteriskcentered textbackslash textbaht textbar textbardbl textbf textbigcircle textblank textborn textbraceleft textbraceright textbrokenbar textbullet textcelsius textcent textcentoldstyle textcircledP textclap textcolonmonetary textcolor textcompwordmark textcopyleft textcopyright textcurrency textdagger textdaggerdbl textdegree textdied textdiscount textdiv textdivorced textdollar textdollaroldstyle textdong textdownarrow texteightoldstyle textellipsis textemdash textendash textestimated texteuro textexclamdown textfiveoldstyle textflorin textfouroldstyle textfractionsolidus textgravedbl textgreater textguarani textinterrobang textinterrobangdown textit textlangle textlbrackdbl textleftarrow textless textlira textllap textlnot textlquill textmarried textmho textminus textmu textmusicalnote textnaira textnineoldstyle textnormal textnumero textohm textonehalf textoneoldstyle textonequarter textonesuperior textopenbullet textordfeminine textordmasculine textparagraph textperiodcentered textpertenthousand textperthousand textpeso textpm textquestiondown textquotedblleft textquotedblright textquoteleft textquoteright textrangle textrbrackdbl textrecipe textreferencemark textregistered textrightarrow textrlap textrm textrquill textsection textservicemark textsevenoldstyle textsf textsixoldstyle textsterling textstyle textsurd textthreeoldstyle textthreequarters textthreesuperior texttildelow texttimes texttip texttrademark texttt texttwooldstyle texttwosuperior textunderscore textup textuparrow textvisiblespace textwon textyen textzerooldstyle tfrac therefore theta thickapprox thicksim thinspace tilde times tiny to toggle top triangle triangledown triangleleft trianglelefteq triangleq triangleright trianglerighteq tripledash tt twoheadleftarrow twoheadrightarrow u ulcorner underbrace underbracket underleftarrow underleftrightarrow underline underparen underrightarrow underset unicode unlhd unrhd upalpha uparrow upbeta upchi updelta updownarrow upepsilon upeta upgamma upharpoonleft upharpoonright upiota upkappa uplambda uplus upmu upnu upomega upomicron upphi uppi uppsi uprho uproot upsigma upsilon uptau uptheta upuparrows upupsilon upvarepsilon upvarphi upvarpi upvarrho upvarsigma upvartheta upxi upzeta urcorner usetagform v vDash varDelta varGamma varLambda varOmega varPhi varPi varPsi varSigma varTheta varUpsilon varXi varepsilon varinjlim varkappa varliminf varlimsup varnothing varphi varpi varprojlim varpropto varrho varsigma varsubsetneq varsubsetneqq varsupsetneq varsupsetneqq vartheta vartriangle vartriangleleft vartriangleright vcenter vdash vdots vdotswithin vec vee veebar verb vert vphantom wedge widehat widetilde wp wr xLeftarrow xLeftrightarrow xLeftrightharpoons xRightarrow xRightleftharpoons xcancel xhookleftarrow xhookrightarrow xi xleftarrow xleftharpoondown xleftharpoonup xleftrightarrow xleftrightharpoons xlongequal xmapsto xmathstrut xrightarrow xrightharpoondown xrightharpoonup xrightleftharpoons xtofrom xtwoheadleftarrow xtwoheadrightarrow yen zeta";
  var TEX_ENVIRONMENTS = "Bmatrix Bmatrix* Bsmallmatrix Bsmallmatrix* CD Vmatrix Vmatrix* Vsmallmatrix Vsmallmatrix* align align* alignat alignat* aligned alignedat array bmatrix bmatrix* bsmallmatrix bsmallmatrix* cases cases* crampedsubarray dcases dcases* drcases drcases* empheq eqnarray eqnarray* equation equation* flalign flalign* gather gather* gathered lgathered matrix matrix* multline multline* multlined numcases pmatrix pmatrix* prooftree psmallmatrix psmallmatrix* rcases rcases* rgathered smallmatrix smallmatrix* split spreadlines subarray subnumcases vmatrix vmatrix* vsmallmatrix vsmallmatrix* xalignat xalignat* xxalignat";
  /* ---------- math typed on a page: equations of numbers, and LaTeX that will not typeset ---------- */

  // An equation whose sides are all numbers, as a step, a hint or a line of a lesson writes it once its {given},
  // {kept} and {} are filled in: 3 × 6 = 18, \(\frac{3}{6} + \frac{2}{6} = \frac{5}{6}\), 50% + 25% = 75%. The kit works
  // each side out exactly and says where two sides differ. Math between \( and \) is read whole; in plain words an
  // equation runs as far as its numbers and signs do, each way from an equals sign. A side with a letter or a word in
  // it is left alone, and so are: an equation that runs on into words (half of 10 = 5, 4 x 3 + 1 = 13), one whose
  // number is followed by a word that changes it (60 + 60 = 2 hours, 4 × 25 = 1 hundred), a ratio (2:3), a time
  // (1:30), a number that goes on (0.333...), an equation where no side works anything out (page 10 = 5), and words
  // in quotation marks, which are someone's: Sam wrote "3 × 6 = 15".
  var TYPED_SIGN = /.\s*[+\-−×·*÷\/^²³]|\\(?:times|cdot|div|[dt]?frac|sqrt|pi|ln|log_)|[π√∛∜(]/;
  var TYPED_ONWARD = /^(?:of|de|del|times|veces|por|by|over|sobre|minus|plus|menos|más|mas|than|que|x|entre|divided|dividido|multiplied|multiplicado|squared|cubed|al)$/i;
  // Words after a number that make it another number: a place, a part of a whole, a percent, and money.
  var TYPED_SCALED = /^(?:hundreds?|thousands?|millions?|billions?|dozens?|tens|ones|score|cien|cientos?|centenas?|mil|miles|millón|millon|millones|decenas?|docenas?|unidades|percent|per|por|halves|half|thirds?|quarters?|fourths?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?|twelfths?|hundredths?|thousandths?|medios?|tercios?|cuartos?|quintos?|sextos?|séptimos?|septimos?|octavos?|novenos?|décimos?|decimos?|centésimos?|centesimos?|milésimos?|milesimos?|cents?|dollars?|pennies|penny|nickels?|dimes?|centavos?|dólar|dolar|dólares|dolares|euros?|pounds?|pence|square|cubic|cuadrados?|cúbicos?|cubicos?)$/i;
  function typedScaled(word) {
    var w = String(word || "").replace(/[.,;:!?)]+$/, "");
    return !!w && (TYPED_SCALED.test(w) || has(UNITS, bare(w)));
  }
  // Someone's words, in quotation marks, are left as they are: a mistake shown on purpose.
  function unquoted(text) {
    return String(text).replace(/"[^"]*"|“[^”]*”|«[^»]*»|„[^“”]*[“”]|‘[^’]*’/g, " ");
  }
  // Unambiguous superscript squares and cubes: 3² -> 3^2, (1 + 2)² -> (1 + 2)^2, 2/3² -> 2/3^2.
  // Detached, chained (3²³) or exponent-stacked (2^3²) superscripts are left alone.
  function expandSuperscripts(s) {
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === "²" || ch === "³") {
        var prev = i > 0 ? s[i - 1] : "", next = i + 1 < s.length ? s[i + 1] : "";
        var baseOk = prev === ")" || prev === "}" || prev === "π";
        if (!baseOk && /\d/.test(prev)) {
          var j = i - 1;
          while (j > 0 && /[\d.]/.test(s[j - 1])) { j--; }
          while (j > 0 && /\s/.test(s[j - 1])) { j--; }
          var before = j > 0 ? s[j - 1] : "";
          if (before === "-" || before === "+") {
            var k = j - 1;
            while (k > 0 && /\s/.test(s[k - 1])) { k--; }
            before = k > 0 ? s[k - 1] : "";
          }
          baseOk = before !== "^";
        }
        var rest = s.slice(i + 1).replace(/^\s+/, "");
        var afterOk = !/^[²³^\d]/.test(next) && rest[0] !== "^";
        if (baseOk && afterOk) { out += "^" + (ch === "²" ? "2" : "3"); continue; }
      }
      out += ch;
    }
    return out;
  }
  function typedEval(side, inMath) {
    var s = String(side).trim();
    if (!/[\dπ]|\\pi\b/.test(s) || /\{\}|\{(?:given|kept)\.|\.\.\.|…|\\overline|\\[lcv]?dots|[:<>≤≥≈≠&]/.test(s)) { return null; }
    // A colour says nothing of the number it colours: \color{#2F8F46}{24} is 24.
    s = s.replace(/\\(?:color|textcolor)\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}/g, "").replace(/(\d)\\,(?=\d{3}(?!\d))/g, "$1").replace(/\\[,;:! ]|\\quad|\\qquad|\\left|\\right|\\[bB]igg?[lr]?|\\displaystyle/g, " ")
      .replace(/\^\s*\{?\s*\\circ\s*\}?|°|¢|\\%|%/g, function (mark) { return mark === "\\%" || mark === "%" ? "%" : " "; })
      .replace(/(\d+(?:\.\d+)?)\s*%/g, "($1/100)").replace(/\\?\$\s*(?=\d)/g, "").replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
      .replace(/÷|\\div(?![A-Za-z])/g, " ÷ ").replace(/×|·/g, "*").replace(/−/g, "-").replace(/\\[dt]frac/g, "\\frac");
    // A unit after a number, 12 \text{ cm}, is set aside: the sides were found to carry the same ones.
    if (inMath) { s = s.replace(/\\(?:text|mathrm|textrm|mbox)\s*\{[^{}]*\}(?:\s*(?:\^\s*(?:\{\s*[23]\s*\}|[23])|[²³]))?/g, " "); }
    s = expandSuperscripts(s);
    // 1 1/2 is one and a half, as 1\frac{1}{2} is, and two numbers with only a space between them are two readings of
    // one: left alone.
    s = s.replace(/(^|[^\d.)}])(\d+)\s*\\frac\s*\{(\d+)\}\s*\{(\d+)\}/g, "$1($2+$3/$4)").replace(/(^|[^\d.\/^])(\d+)\s+(\d+)\/(\d+)(?![\d.\/^])/g, "$1($2+$3/$4)");
    // Prefer ordinary precedence for a slash beside an exponent: 2/3^2 is 2 / (3^2) and 3^-2/2 is (3^-2) / 2, while (2/3)^2 stays (2/3)^2.
    s = s.replace(/(\d+)\/(\d+)(?=\s*\^)/g, "$1 / $2").replace(/(\^\s*[+-]?\s*\d+)\/(\d+)/g, "$1 / $2");
    if (/\d\s+\d/.test(s) || /\d\s*\\frac/.test(s)) { return null; }
    if (/[A-Za-zÀ-ɏ]/.test(s.replace(/÷|\\(?:frac|sqrt|times|cdot|pi|ln|log(?=_))(?![A-Za-z])/g, ""))) { return null; }
    var tree;
    try { tree = readMath(s); } catch (error) { return null; }
    try {
      // A change of base may reduce to a number, as ln(8)/ln(2) does.
      // Leave any remaining symbolic functions out of arithmetic comparisons.
      var value = /\\(?:ln|log_)/.test(s) ? fnOut(fnOfNode(tree, false)) : constantOf(tree);
      return isNumber(value) ? { value: value } : null;
    } catch (error) {
      if (error && error.message === ZERO_TO_ZERO) { return { undefined: ZERO_TO_ZERO.slice(0, -1) }; }
      return error && error.message === "divides by zero" ? { undefined: "divides by zero" } : null;
    }
  }
  // The units each side of an equation in math carries, \text{ cm} or \mathrm{kg}, each once, as one word.
  function texUnits(side) {
    var units = (String(side).match(/\\(?:text|mathrm|textrm|mbox)\s*\{[^{}]*\}/g) || []).map(function (one) { return bare(one.replace(/^[^{]*\{|\}$/g, "")); });
    return units.filter(function (one, at) { return one && units.indexOf(one) === at; }).sort().join(" ");
  }
  // Whether the sides of an equation with a unit on some of them are to be read as one amount: false where the word
  // scales its number (dozen, hundred) or where two sides are a unit's conversion apart (120 and 2 hours).
  function oneAmount(sides, word) {
    var power = 1, rest = [];
    word.split(" ").forEach(function (one) {
      if (/^(?:sq|square|cuadrad[oa]s?)$/.test(one)) { power = 2; } else if (/^(?:cu|cubic|cubic[oa]s?)$/.test(one)) { power = 3; } else if (one) { rest.push(one); }
    });
    var unit = UNITS[rest.join(" ")];
    if (!unit && rest.some(function (one) { return TYPED_SCALED.test(one); })) { return false; }
    var factors = [];
    if (unit) {
      Object.keys(UNITS).forEach(function (name) {
        var other = UNITS[name];
        if (other.family !== unit.family || other === unit) { return; }
        var factor = unit.size.div(other.size).pow(power);
        factors.push(factor, F(1).div(factor));
      });
    }
    var evals = sides.map(function (side) { return typedEval(side, true); });
    if (evals.some(function (one) { return one === null; })) { return false; }
    if (evals.some(function (one) { return !!one.undefined; })) { return true; }
    var values = evals.map(function (one) { return one.value; });
    for (var i = 0; i < values.length; i++) {
      for (var j = 0; j < values.length; j++) {
        if (i === j) { continue; }
        try {
          if (compared(values[j], F(0)) === 0) { continue; }
          var ratio = values[i].div(values[j]);
          if (factors.some(function (factor) { return compared(ratio, factor) === 0; })) { return false; }
        } catch (error) { return false; }
      }
    }
    return true;
  }
  function typedEquations(text, marks) {
    var found = [];
    var local = String(text).replace(/\{,\}/g, ",");
    if (marks) { local = fromLocal(local, marks); }
    segments(unquoted(local), true).forEach(function (part) {
      if ("tex" in part) {
        var s = part.tex, depth = 0, from = 0, sides = [];
        if (/\\(?:approx|neq|ne|le|ge|leq|geq|lt|gt|pm|mp|equiv|sim|simeq|cong|propto|stackrel|overset)(?![A-Za-z])|[<>≈≠≤≥]|\\begin/.test(s)) { return; }
        for (var i = 0; i < s.length; i++) {
          if (s[i] === "\\") { i++; continue; }
          if (s[i] === "{") { depth++; }
          if (s[i] === "}") { depth--; }
          if (s[i] === "=" && depth === 0) { sides.push(s.slice(from, i)); from = i + 1; }
        }
        if (!sides.length) { return; }
        sides.push(s.slice(from));
        // Sides with different units, 60 \text{ min} = 1 \text{ h}, are one amount written two ways.
        var units = sides.map(texUnits), counted = units.filter(Boolean);
        if (counted.length && (counted.length !== units.length || counted.some(function (one) { return one !== counted[0]; }))) {
          // A unit on one side only, 2 \times 15 = 30\text{ sq ft}, names what the number counts, and the sides are read.
          // Not where they are one amount in two units, 60 + 60 = 2\text{ h}, nor where the word scales the number.
          if (counted.length !== units.length && counted.every(function (one) { return one === counted[0]; }) && oneAmount(sides, counted[0])) {
            found.push({ sides: sides, math: true, written: part.tex });
            return;
          }
          if (units.some(function (one) { return one && one.split(" ").some(typedScaled); }) || counted.length !== units.length) { return; }
        }
        found.push({ sides: sides, math: true, written: part.tex });
        return;
      }
      part.text.split(/[;?!]|[.,](?=\s|$)|:(?=\s)/).forEach(function (piece) {
        var words = piece.split(/\s+/).filter(Boolean);
        var token = /^[0-9()+\-−*\/.·×÷^²³%$,=]+$/;
        var at = 0;
        while (at < words.length) {
          if (!token.test(words[at])) { at++; continue; }
          var start = at;
          while (at < words.length && token.test(words[at])) { at++; }
          var run = words.slice(start, at).join(" "), before = words[start - 1], after = words[at];
          if (run.indexOf("=") < 0) { continue; }
          var sides = run.split("=");
          // A run that starts or ends on a sign goes on past it: x + 3 = 7, or 3 + 4 = 7 + y.
          if (/^[+\-−*\/·×÷^]$/.test(words[start]) || /^[²³]/.test(words[start]) || /[+\-−*\/·×÷^]$/.test(run)) { continue; }
          // 1 and 1/2 is one number: an equation that starts on its fraction goes on from the 1.
          if (before && (TYPED_ONWARD.test(before) || (/^(?:and|y|e|et)$/i.test(before) && /^\d+$/.test(words[start - 2] || "") && /^\d+\/\d+$/.test(words[start])))) { continue; }
          if (after && (TYPED_ONWARD.test(after.replace(/[.,;:!?]+$/, "")) || typedScaled(after))) { continue; }
          if (sides.some(function (side) { return !side.trim(); }) || /[<>!]$/.test(sides[0])) { continue; }
          found.push({ sides: sides, math: false, written: run });
        }
      });
    });
    return found;
  }
  // Each equation of numbers in a text that does not hold, said as "5 + 5 + 5 = 16, where 5 + 5 + 5 is 15".
  // marks: how the text's language writes numbers, 2,5 for 2.5, where that is not the kit's way.
  function typedWrong(text, marks) {
    var wrong = [];
    typedEquations(text, marks).forEach(function (equation) {
      var sides = equation.sides.map(function (side) { return side.trim(); });
      if (!sides.some(function (side) { return TYPED_SIGN.test(side); })) { return; }
      var evals = sides.map(function (side) { return typedEval(side, equation.math); });
      var written = function (side) { return equation.math ? plainMath(side).trim() : side; };
      for (var i = 0; i + 1 < evals.length; i++) {
        if (evals[i] === null || evals[i + 1] === null) { continue; }
        if (evals[i].undefined || evals[i + 1].undefined) {
          var bad = [i, i + 1].filter(function (k) { return !!evals[k].undefined; });
          wrong.push(sides.map(written).join(" = ") + ", where " +
            bad.map(function (k) { return written(sides[k]) + " is undefined (" + evals[k].undefined + ")"; }).join(" and "));
          break;
        }
        var a = evals[i].value, b = evals[i + 1].value, same;
        try { same = compared(a, b) === 0; } catch (error) { same = true; }
        if (same) { continue; }
        // A side that is one number as it is written, 15, 5/12 or \frac{5}{12}, needs no saying what it is.
        var worked = [i, i + 1].filter(function (k) {
          return TYPED_SIGN.test(sides[k]) && !/^-?\d+(?:\.\d+)?(?:\/\d+)?$|^\\[dt]?frac\s*\{\d+\}\s*\{\d+\}$/.test(sides[k].replace(/\s+/g, ""));
        });
        var said = sides.map(written).join(" = ") + (worked.length ? ", where " + worked.map(function (k) { return written(sides[k]) + " is " + show(evals[k].value); }).join(" and ") :
          ", and " + written(sides[i]) + " is not " + written(sides[i + 1]));
        // A decimal that is the other side rounded: 1/3 = 0.33.
        var rounded = [i, i + 1].some(function (k) {
          var places = /^-?\d*\.(\d+)$/.exec(sides[k].replace(/\s+/g, ""));
          return places && Math.abs(a.toNumber() - b.toNumber()) <= 0.5 * Math.pow(10, -places[1].length) + 1e-12;
        });
        wrong.push(said + (rounded ? " (a rounded number is written with ≈)" : ""));
        break;
      }
    });
    return wrong;
  }

  // LaTeX a page cannot typeset as it was meant: \( with no \) to close it, a brace left open or closed twice, \left
  // with no \right, \begin with no \end, a bare % (which hides the rest of the math), & or # outside a table, two
  // exponents in a row, \frac without its two parts, and a command MathJax does not know, which it prints in red as
  // it was typed.
  var TEX_KNOWN = null;
  function texKnown() {
    if (!TEX_KNOWN) {
      TEX_KNOWN = { commands: {}, environments: {} };
      TEX_COMMANDS.split(" ").forEach(function (name) { TEX_KNOWN.commands[name] = true; });
      TEX_ENVIRONMENTS.split(" ").forEach(function (name) { TEX_KNOWN.environments[name] = true; });
    }
    return TEX_KNOWN;
  }
  // The end of one argument of a command that starts at i: a group in braces, a command, or one character.
  function texArgument(t, i) {
    while (i < t.length && /\s/.test(t[i])) { i++; }
    if (i >= t.length || t[i] === "}" || t[i] === "&" || t[i] === "^" || t[i] === "_") { return -1; }
    if (t[i] === "{") {
      for (var depth = 0, j = i; j < t.length; j++) {
        if (t[j] === "\\") { j++; continue; }
        if (t[j] === "{") { depth++; }
        if (t[j] === "}" && --depth === 0) { return j + 1; }
      }
      return -1;
    }
    if (t[i] === "\\") { var name = /^\\(?:[A-Za-z]+|.)/.exec(t.slice(i)); return i + (name ? name[0].length : 1); }
    return i + 1;
  }
  // defined: the commands a text makes for itself with \newcommand or \def.
  function texWrong(text, defined) {
    var s = String(text), wrong = [], opens = (s.match(/\\\(/g) || []).length, closes = (s.match(/\\\)/g) || []).length;
    if (opens > closes) { wrong.push("\\( with no \\) to close it"); }
    if (closes > opens) { wrong.push("\\) with no \\( before it"); }
    var known = texKnown();
    segments(s, true).forEach(function (part) {
      if (!("tex" in part)) { return; }
      var t = part.tex, depth = 0, shut = false, shown = "\\(" + t + "\\)", said = [];
      for (var i = 0; i < t.length; i++) {
        if (t[i] === "\\") { i++; continue; }
        if (t[i] === "{") { depth++; }
        if (t[i] === "}") { depth--; if (depth < 0) { shut = true; depth = 0; } }
      }
      if (depth > 0) { said.push("leaves a brace open"); }
      if (shut) { said.push("closes a brace it never opened"); }
      if (/(^|[^\\])%/.test(t)) { said.push("has a bare %, which hides the rest of the math: write \\%"); }
      // A colour is named with # in \color{#2F8F46}: that one is MathJax's.
      if (/(^|[^\\])#/.test(t.replace(/\\(?:color|textcolor|colorbox|fcolorbox|definecolor)\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}/g, " "))) { said.push("has a bare #, which math does not take: write \\#"); }
      var lefts = (t.match(/\\left(?![A-Za-z])/g) || []).length, rights = (t.match(/\\right(?![A-Za-z])/g) || []).length;
      if (lefts !== rights) { said.push("has " + lefts + " \\left and " + rights + " \\right, which go in pairs"); }
      var begins = (t.match(/\\begin\s*\{[^}]*\}/g) || []).map(function (one) { return one.replace(/\\begin\s*\{|\}/g, ""); });
      var ends = (t.match(/\\end\s*\{[^}]*\}/g) || []).map(function (one) { return one.replace(/\\end\s*\{|\}/g, ""); });
      if (begins.slice().sort().join() !== ends.slice().sort().join()) {
        said.push("has " + (begins.length ? "\\begin{" + begins.join("}, \\begin{") + "}" : "no \\begin") + " and " + (ends.length ? "\\end{" + ends.join("}, \\end{") + "}" : "no \\end") + ", which go in pairs");
      }
      begins.forEach(function (name) { if (!known.environments[name]) { said.push("has an environment MathJax does not know, " + name); } });
      if (!begins.length && /(^|[^\\])&/.test(t)) { said.push("has an & outside a table, which MathJax cannot place: write \\&"); }
      if (/\^\s*(?:\{[^{}]*\}|\\[A-Za-z]+|[^\s{\\])\s*\^/.test(t)) { said.push("writes two exponents in a row, which MathJax refuses: put one in braces, {x^2}^3"); }
      if (/_\s*(?:\{[^{}]*\}|\\[A-Za-z]+|[^\s{\\])\s*_/.test(t)) { said.push("writes two subscripts in a row, which MathJax refuses: put one in braces"); }
      if (/[\^_]\s*$/.test(t)) { said.push("ends on ^ or _ with nothing after it"); }
      t.replace(/\\(d|t)?frac(?![A-Za-z])/g, function (all, kind, at) {
        var one = texArgument(t, at + all.length), two = one < 0 ? -1 : texArgument(t, one);
        if (two < 0 && said.indexOf("has \\frac without its two parts, \\frac{top}{bottom}") < 0) { said.push("has \\frac without its two parts, \\frac{top}{bottom}"); }
        return all;
      });
      t.replace(/\\sqrt(?![A-Za-z])/g, function (all, at) {
        var rest = t.slice(at + all.length).replace(/^\s*\[[^\]]*\]/, "");
        if (texArgument(rest, 0) < 0 && said.indexOf("has \\sqrt with nothing under it") < 0) { said.push("has \\sqrt with nothing under it"); }
        return all;
      });
      var unknown = [];
      (t.match(/\\[A-Za-z]+/g) || []).forEach(function (command) {
        var name = command.slice(1);
        if (!known.commands[name] && !(defined && defined[name]) && unknown.indexOf(command) < 0) { unknown.push(command); }
      });
      if (unknown.length) { said.push("has " + (unknown.length > 1 ? "commands" : "a command") + " MathJax does not know, which a page prints in red as typed: " + unknown.join(", ")); }
      if (said.length) { wrong.push(shown + " " + said.join("; ")); }
    });
    return wrong;
  }
  // Commands a text defines for itself, with \newcommand, \renewcommand, \def or \DeclareMathOperator.
  function texDefined(texts) {
    var out = {};
    texts.forEach(function (text) {
      String(text).replace(/\\(?:newcommand|renewcommand|DeclareMathOperator)\s*\{?\s*\\([A-Za-z]+)|\\def\s*\\([A-Za-z]+)/g, function (all, one, two) { out[one || two] = true; return all; });
    });
    return out;
  }

  // Every line of words a problem prints, with where it is and in which language. Code (a check), the answer's
  // settings and the numbers a picture is drawn from are not words. A line is "shown" where it shows a mistake on
  // purpose: a known mistake, a choice to weigh, a wrong answer, the words and steps of a problem whose form is
  // "mistake", which a student corrects, and a pack's focus, which names the mistake it is about. An equation in such
  // a line that does not hold is meant.
  var NOT_WORDS = ["id", "level", "form", "open", "siblings", "check", "cross_check", "show_as", "unit", "varies", "within", "given", "numbers", "said", "young", "example", "of", "letter", "letters", "language", "proof_show"];
  var PLACE_NAMES = { text: "The words", hints: "Hint", solution: "The solution, step", steps: "The shown steps, line", key_steps: "key_steps, line", look_for: "look_for, line",
    work: "The work line", answer: "The answer", trap: "A known mistake", choices: "A choice", wrong: "A wrong answer", figure: "The worksheet's picture", key_figure: "key_figure",
    proof: "The proof, line", prove: "What the proof proves", method: "A method's steps", title: "The title", focus: "The focus", for_adult: "The line for the adult",
    goal: "The goal", need: "What to gather, line", how: "What to do, line", ask: "What to ask, line", watch: "What to watch for", easier: "How to make it easier",
    harder: "How to make it harder", note: "The note", pieces: "A piece" };
  function textsOf(problem, prefix, langs) {
    var out = [], codes = langs || Object.keys(problem && problem.text && typeof problem.text === "object" ? problem.text : {});
    var mistake = problem && problem.form === "mistake";
    function walk(value, place, language, at, shown) {
      if (typeof value === "string") {
        var name = PLACE_NAMES[place] || place, counted = /, (step|line)$|^Hint$|^A piece$/.test(name) && at !== null ? " " + (at + 1) : "";
        out.push({ where: (prefix || "") + (prefix ? name.charAt(0).toLowerCase() + name.slice(1) : name) + counted, place: place, language: language, text: value, shown: shown });
        return;
      }
      if (Array.isArray(value)) { value.forEach(function (item, i) { walk(item, place, language, i, shown); }); return; }
      if (!value || typeof value !== "object") { return; }
      Object.keys(value).forEach(function (key) {
        if (key === "gives") { return; }
        walk(value[key], place, codes.indexOf(key) >= 0 ? key : language, at, shown);
      });
    }
    Object.keys(problem || {}).forEach(function (key) {
      if (NOT_WORDS.indexOf(key) >= 0 || key === "part") { return; }
      walk(problem[key], key, null, null, ["trap", "choices", "wrong", "focus"].indexOf(key) >= 0 || (mistake && (key === "text" || key === "steps")));
    });
    (Array.isArray(problem && problem.part) ? problem.part : []).forEach(function (part, i) {
      textsOf(part || {}, "Part (" + PART_LETTERS.charAt(i) + "), ", codes).forEach(function (line) { line.part = i; out.push(line); });
    });
    return out;
  }
  function inWhich(line, lines) {
    return line.where + (line.language && lines.some(function (other) { return other.language && other.language !== line.language; }) ? " (" + line.language + ")" : "");
  }
  // The LaTeX of some lines of words, read for what will not typeset: notes, since a page prints them wrong. Each
  // comes back with the line it is about.
  function texNotes(lines) {
    var defined = texDefined(lines.map(function (line) { return line.text; })), out = [];
    lines.forEach(function (line) {
      texWrong(line.text, defined).forEach(function (said) {
        var note = inWhich(line, lines) + " has LaTeX a page cannot typeset: " + said + ".";
        if (!out.some(function (one) { return one.text === note; })) { out.push({ line: line, text: note }); }
      });
    });
    return out;
  }
  // What an open problem's key shows that nothing ties to its words: a number on the key's picture or in what to look
  // for that the problem does not state, its check did not keep, and no equation that holds on the same line works out.
  // A number written in math with a letter, \(\frac{4}{75}\pi h^3\), is part of an expression, and is left alone.
  var OPEN_TIES = "Write a number the words give as {given.name}, and one worked out as {kept.name}, kept by the problem's check. Where the problem has one answer, " +
    "give it answer and check, and where any of several answers is right, varies = true with a check that tests one.";

  // What the page draws and typesets, checked by the engine that draws it, for a pack whose answers another engine
  // checks (checker = "dsl"): LaTeX a page cannot typeset, a picture it cannot draw or that disagrees with itself, a
  // box plot that is not its data, and a graph the picture draws that is not the one the words print. Each holder
  // with something to say is one result: { id, notes, doubts }, merged into that engine's result of the same id.
  // A value another engine worked out, as this one holds it: a number, a point, a list or a polynomial. Anything else
  // comes back undefined.
  function fromEngine(value) {
    if (!value || typeof value !== "object") { return undefined; }
    var inner = value.value, items;
    switch (value.kind) {
      case "rational": return readValue(String(inner)) || undefined;
      case "point": return new Tuple([readValue(String(inner.x)), readValue(String(inner.y))]);
      case "tuple":
      case "list":
        items = (Array.isArray(inner) ? inner : []).map(fromEngine);
        if (items.some(function (item) { return item === undefined; })) { return undefined; }
        return value.kind === "tuple" ? new Tuple(items) : new List(items);
      case "poly":
        var sum = null;
        (inner && Array.isArray(inner.coeffs) ? inner.coeffs : []).forEach(function (c, i) {
          var term = P(inner["var"] || "x").pow(i).mul(readValue(String(c)));
          sum = sum ? sum.add(term) : term;
        });
        return sum || undefined;
      default: return undefined;
    }
  }
  // What a check kept, as another engine reports it, the way this one keeps it: { name: { text, math } }.
  function keptOfResult(result) { return result && result.kept && typeof result.kept === "object" ? result.kept : {}; }
  // The key's picture of one problem or part, set beside what its checks worked out and kept: a ray, a point or a line
  // the key draws against the answer, a number typed on it that nothing checked, and a graph the words do not print.
  function keyChecks(problem, result) {
    var notes = [], doubts = [];
    if (problem.proof) { return { notes: notes, doubts: doubts }; }
    var working = [problem.check, problem.cross_check].filter(Boolean);
    // What check worked out: where it is a number, a point, a list or a polynomial, the value itself; where it is
    // another thing, such as an inequality, the answer as the pack states it, which the key is read against.
    var answered = result ? fromEngine(result.worked) : undefined;
    if (answered === undefined && typeof problem.answer === "string") { answered = problem.answer; }
    if (!problem.key_figure || typeof problem.key_figure !== "object") {
      // No key picture: the worksheet's own ray, where the problem asks which inequality it shows, is still read.
      if (problem.check && !problem.open) { doubts = keyTies(problem, answered, working).doubts; }
      return { notes: notes, doubts: doubts };
    }
    var kept = keptOfResult(result);
    if (problem.open) {
      var typedOpen = typedOnKey(problem, [], kept);
      if (typedOpen) { doubts.push(typedOpen.split(". ")[0] + ". The problem does not state it, and nothing worked it out. " + OPEN_TIES); }
      keyGraphDoubts(problem, problem.key_figure, kept).forEach(function (doubt) { doubts.push(doubt); });
      return { notes: notes, doubts: doubts };
    }
    var keyed = keyTies(problem, answered, working), rest = problem;
    if (keyed.seen !== problem.key_figure) {
      rest = {};
      Object.keys(problem).forEach(function (key) { rest[key] = problem[key]; });
      rest.key_figure = keyed.seen;
    }
    var typed = typedOnKey(rest, [problem.answer], kept) || blanksInOrder(rest);
    if (typed) { doubts.push(typed); }
    if (problem.check) {
      keyed.notes.forEach(function (note) { notes.push(note); });
      keyed.doubts.concat(keyGraphDoubts(problem, rest.key_figure, kept)).forEach(function (doubt) { doubts.push(doubt); });
    }
    return { notes: notes, doubts: doubts };
  }

  // What the page draws and typesets, checked by the engine that draws it. results: what another engine worked out
  // for the same pack, with what each check kept, which the key's pictures are set beside.
  function drawnChecks(pack, results) {
    pack = plainPack(pack);
    var resultOf = {};
    (Array.isArray(results) ? results : []).forEach(function (result) { if (result && result.id !== undefined) { resultOf[result.id] = result; } });
    var out = [], langs = Array.isArray(pack.langs) && pack.langs.length ? pack.langs : ["en"];
    function put(id, notes, doubts) {
      if (!notes.length && !doubts.length) { return; }
      var same = out.filter(function (one) { return one.id === id; })[0];
      if (!same) { out.push({ id: id, notes: notes.slice(), doubts: doubts.slice() }); return; }
      notes.forEach(function (n) { if (same.notes.indexOf(n) < 0) { same.notes.push(n); } });
      doubts.forEach(function (d) { if (same.doubts.indexOf(d) < 0) { same.doubts.push(d); } });
    }
    examplesOf(pack).concat(pack.problem || []).forEach(function (problem) {
      if (!problem || typeof problem !== "object") { return; }
      var notes = texNotes(textsOf(problem)).map(function (one) { return one.text; }), doubts = [];
      var held = pictureNotes(problem);
      held.notes.forEach(function (n) { if (notes.indexOf(n) < 0) { notes.push(n); } });
      doubts = doubts.concat(held.doubts, boxPlotDoubts(problem));
      var working = [problem.check, problem.cross_check].filter(Boolean);
      var printed = printedIn(problem), figure = problem.figure && typeof problem.figure === "object" && has(problem.figure, "plane") ? problem.figure : null;
      if (figure && printed.graphs.length && !mentions(working, "figure")) {
        graphsApart(figure, printed.graphs, { given: problem.given }).forEach(function (drawn) {
          doubts.push("The picture draws y = " + drawn + ", and the problem prints " + plainMath(printed.graphs[0].written) +
            ". If the picture is that graph, draw the one the words print. If it is another, the check reads it: figure.");
        });
      }
      put(problem.id, notes, doubts);
      // The key's picture: the problem's own, beside its answer, or beside each part's, and the parts' together.
      var parts = !problem.open && Array.isArray(problem.part) && problem.part.length ? problem.part : null;
      if (!parts) {
        var keyed = keyChecks(inLanguage(problem, langs[0]), resultOf[problem.id]);
        put(problem.id, keyed.notes, keyed.doubts);
        return;
      }
      var all = {}, answers = [], first = null;
      parts.forEach(function (part, at) {
        var unit = partOf(problem, at), result = resultOf[unit.id];
        Object.keys(keptOfResult(result)).forEach(function (name) { all[name] = result.kept[name]; });
        answers.push(part && !part.open ? part.answer : undefined);
        if (first === null && result) { first = unit.id; }
        if (part && part.key_figure) {
          unit.key_figure = part.key_figure;
          var own = keyChecks(inLanguage(unit, langs[0]), result);
          put(unit.id, own.notes, own.doubts);
        }
      });
      var shared = {};
      Object.keys(problem).forEach(function (key) { if (key !== "part") { shared[key] = problem[key]; } });
      var typedWhole = typedOnKey(shared, answers, all);
      if (typedWhole) { put(first || problem.id, [], [typedWhole]); }
      keyGraphDoubts(shared, shared.key_figure, all).forEach(function (doubt) { put(first || problem.id, [], [doubt]); });
    });
    (Array.isArray(pack.material) ? pack.material : []).forEach(function (material, at) {
      var unread = [];
      (material && Array.isArray(material.pieces) ? material.pieces : []).forEach(function (piece) {
        plotNotes(piece, "A piece").forEach(function (note) { if (unread.indexOf(note) < 0) { unread.push(note); } });
      });
      put("material " + (at + 1), unread, []);
    });
    var head = {};
    ["title", "focus", "for_adult"].forEach(function (key) { if (pack[key] !== undefined) { head[key] = pack[key]; } });
    put("the pack", texNotes(textsOf(head, "", langs)).map(function (one) { return one.text; }), []);
    (Array.isArray(pack.activity) ? pack.activity : []).forEach(function (activity, at) { put("activity " + (at + 1), texNotes(textsOf(activity || {}, "", langs)).map(function (one) { return one.text; }), []); });
    (Array.isArray(pack.material) ? pack.material : []).forEach(function (material, at) { put("material " + (at + 1), texNotes(textsOf(material || {}, "", langs)).map(function (one) { return one.text; }), []); });
    if (Array.isArray(pack.lines)) {
      var planned = [];
      pack.lines.forEach(function (one) {
        if (!one || typeof one !== "object") { return; }
        textsOf({ text: one.text }, "", langs).forEach(function (line) { line.where = String(one.where || "A line"); planned.push(line); });
      });
      put("the lines", texNotes(planned).map(function (one) { return one.text; }), []);
    }
    return out;
  }
  // A result of another engine, with what the drawing engine says of the same holder added: a note makes it fail.
  function withDrawn(results, drawn) {
    drawn.forEach(function (said) {
      var same = results.filter(function (one) { return one.id === said.id; })[0];
      if (!same) { results.push({ id: said.id, ok: !said.notes.length, words: true, notes: said.notes, doubts: said.doubts }); return; }
      same.notes = (same.notes || []).concat(said.notes.filter(function (n) { return (same.notes || []).indexOf(n) < 0; }));
      same.doubts = (same.doubts || []).concat(said.doubts.filter(function (d) { return (same.doubts || []).indexOf(d) < 0; }));
      if (said.notes.length) { same.ok = false; }
    });
    return results;
  }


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
      return { value: items.length === 1 ? items[0] : new List(items, value.anyOrder === true) };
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
      // .5 is 0.5 where nothing stands before the point for it to be a part of.
      var last = out[out.length - 1];
      var pointed = c === "." && /\d/.test(code[i + 1] || "") &&
        (!last || (last.mark !== undefined && last.mark !== ")" && last.mark !== "]") || NOT_CALLS.indexOf(last.word) >= 0);
      if (/\d/.test(c) || pointed) {
        // 0x2A, 0b101010, 0o52 and an old 052 are all 42, and 1_000 is 1000: each is read as the number it is.
        var based = /^0(?:[xX][0-9a-fA-F_]+|[bB][01_]+|[oO][0-7_]+)/.exec(code.slice(i, i + 80));
        var old = based ? null : /^0[0-7_]+(?![\d._eE])/.exec(code.slice(i, i + 80));
        if (based || old) {
          var spelled = (based || old)[0], digits = spelled.replace(/_/g, "");
          out.push({ number: String(BigInt(old ? "0o" + digits.slice(1) : digits)), written: spelled });
          i += spelled.length + (code[i + spelled.length] === "n" ? 1 : 0);
          continue;
        }
        j = i;
        while (j < code.length && /[\d_]/.test(code[j])) { j++; }
        if (code[j] === "." && /\d/.test(code[j + 1] || "")) { j++; while (j < code.length && /[\d_]/.test(code[j])) { j++; } }
        // 1e-12 is one number, a power of ten, and not a 1 and a 12.
        var power = /^[eE][-+]?\d{1,3}(?![\w.])/.exec(code.slice(j, j + 6));
        if (power) { j += power[0].length; }
        var token = code.slice(i, j).replace(/_/g, "");
        if (token[0] === ".") { token = "0" + token; }
        out.push({ number: power ? unpowered(token) : token });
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

  // Words of the language that a bracket can follow without anything being called: return (7); is still 7 written down.
  var NOT_CALLS = ["return", "if", "else", "while", "for", "do", "switch", "case", "typeof", "void", "in", "of", "throw", "var", "let", "const"];

  /* ---------- the numbers a check uses, and the numbers its problem states ---------- */

  // A number as one plain spelling, so that 0.50, .5 and 0.5 are the same number.
  function plain(token) {
    var cut = String(token).split("."), whole = cut[0].replace(/^0+(?=\d)/, "") || "0", after = (cut[1] || "").replace(/0+$/, "");
    return after ? whole + "." + after : whole;
  }
  function noughts(count) { var out = ""; while (out.length < count) { out += "0"; } return out; }
  // A stated number, and what is given with it: for a decimal such as 0.75, its 75.
  // Its digits and what each stands for, 4 and 40, 6 and 6 for 46, are another matter. A check that takes the whole
  // number apart uses them all: 40 + 6, or 23 * 10 + 23 * 4 for 23 times 14. One digit on its own, the 6 of a stated
  // 60 or the 4 of 46, is a number someone worked out, so set.apart holds each number's digits for unstated() to
  // weigh against what the check writes. A number with one digit that is not 0 has nothing to take apart.
  function state(set, token) {
    var cut = token.split("."), whole = cut[0], after = cut[1] || "", i, digits = [];
    set[plain(token)] = true;
    if (after) { set[plain(whole)] = true; set[plain(after)] = true; set[plain(whole + after)] = true; }
    for (i = 0; i < whole.length; i++) { if (whole[i] !== "0") { digits.push([whole[i], plain(whole[i] + noughts(whole.length - 1 - i))]); } }
    for (i = 0; i < after.length; i++) { if (after[i] !== "0") { digits.push([after[i], "0." + noughts(i) + after[i]]); } }
    if (digits.length > 1 && set.apart) { set.apart.push(digits); }
  }
  // What a picture shows of numbers: its labels and its values. Where a thing is drawn in a scene, how large it is
  // and which way it is turned, and how far the axes of a plane run, are how the picture is laid out. They state
  // nothing, and on the key they claim nothing.
  var LAID_OUT = ["at", "size", "turn", "tall", "long", "rays", "as", "fill", "line", "polygon", "circle", "arc"];
  // A shape drawn off a grid is not to scale: its sides are as long as their labels say, and where its corners are
  // put says nothing. On a grid of unit squares the corners are read off, and they state what a student counts.
  function laidOut(holder, name, placed) {
    return (placed && LAID_OUT.indexOf(name) >= 0) || (has(holder, "scene") && (name === "room" || name === "grid")) ||
      (has(holder, "plane") && (name === "plane" || name === "step" || name === "scale")) || (has(holder, "shape") && !holder.grid && name === "shape") ||
      (has(holder, "polar") && (name === "polar" || name === "step" || name === "spokes" || name === "angles")) || (has(holder, "space") && (name === "space" || name === "step"));
  }
  // What a picture draws from an expression is not printed on it: the graph of x² − 4 shows no 4. So an expression
  // states nothing, and a check that is about the graph reads the picture: P(figure.curves[0].fn). The same goes
  // for how far a curve runs and for the rectangles and the slopes a plane is asked to draw.
  var EXPRESSED = { fn: ["fn", "from", "to"], poly: ["from", "to"], relation: ["relation"], t: ["x", "y", "t"], r: ["r", "theta"], where: ["where"], between: ["between", "from", "to"] };
  // A diagram built from its points prints its labels and nothing else: the measures its steps build with are
  // drawn, and no number of theirs is on the page.
  function geoWritten(steps) {
    var out = [];
    [].concat(steps).forEach(function (step) { if (step && typeof step === "object") { ["label", "text"].forEach(function (name) { if (has(step, name)) { out.push(step[name]); } }); } });
    return out;
  }
  function expressed(holder, name) {
    return Object.keys(EXPRESSED).some(function (kind) { return has(holder, kind) && EXPRESSED[kind].indexOf(name) >= 0; }) ||
      (has(holder, "plane") && (name === "rectangles" || name === "slope_field")) || (has(holder, "sign_chart") && name === "sign_chart");
  }
  function shownIn(figure) {
    var out = [];
    function walk(value, placed) {
      if (value === null || value === undefined || typeof value === "boolean") { return; }
      if (typeof value !== "object") { out.push(value); return; }
      if (Array.isArray(value)) { value.forEach(function (item) { walk(item, placed); }); return; }
      Object.keys(value).forEach(function (name) {
        if (name === "scene") { [].concat(value.scene).forEach(function (part) { walk(part, true); }); return; }
        if (name === "geometry") { geoWritten(value.geometry).forEach(function (label) { walk(label, placed); }); return; }
        if (!laidOut(value, name, placed) && !expressed(value, name)) { walk(value[name], placed); }
      });
    }
    walk(figure, false);
    return out;
  }
  // The numbers written in some text: 34,206 is one number, and .75 is 0.75.
  function numbersIn(text) {
    return (String(text).replace(/(\d),(?=\d{3}(?!\d))/g, "$1").match(/\d+(?:\.\d+)?|\.\d+/g) || [])
      .map(function (token) { return token[0] === "." ? "0" + token : token; });
  }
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
    Object.defineProperty(set, "apart", { value: [] });
    ["text"].concat(problem.example ? [] : ["steps"]).forEach(function (field) {
      var table = problem[field];
      if (!table || typeof table !== "object") { return; }
      Object.keys(table).forEach(function (language) {
        var marks = marksIn(problem.numbers, language);
        [].concat(table[language]).forEach(function (line) {
          // Read the language's way, 2,5 is 2.5, and read the kit's way as well, so a number typed either way counts.
          if (marks) { stateAll(set, fromLocal(line, marks)); }
          stateAll(set, line); stateWords(set, line, language, (problem.said || {})[language]);
        });
      });
    });
    if (problem.figure) {
      var shown = shownIn(problem.figure).map(String);
      shown.forEach(function (one) { stateAll(set, one); });
      Object.keys(problem.numbers || {}).forEach(function (language) {
        var marks = marksIn(problem.numbers, language);
        if (marks) { shown.forEach(function (one) { stateAll(set, fromLocal(one, marks)); }); }
      });
    }
    Object.keys(problem.given || {}).forEach(function (name) { [].concat(problem.given[name]).forEach(function (one) { stateAll(set, one); }); });
    // The choices a sheet prints under a problem are stated too: a check may work from them.
    var choices = problem.choices;
    (Array.isArray(choices) ? choices : choices && typeof choices === "object" ? [].concat.apply([], Object.keys(choices).map(function (code) { return choices[code]; })) : [])
      .forEach(function (choice) { stateAll(set, String(choice)); });
    return set;
  }
  // The numbers a check writes that its problem does not state. 0, 1, 2 and the powers of ten, 1000 as much as 0.01,
  // belong to counting itself.
  // A place in a list, as in row[3], is not a number of the problem, and neither is one the check marks with known().
  var WRITTEN_NUMBER = /^-?(\d+|\d+\/\d+|\d+ \d+\/\d+|\d+\.\d+)$/;

  // Every place the key's picture differs from the worksheet's, as { from, to }: what the worksheet has there
  // (undefined where the key adds a thing) and what the key has. How a picture is laid out and how its scale runs
  // are left aside: a key may draw a longer line or a taller graph and claim nothing by it.
  var SCALES = { line: ["line", "step", "labels"], bar_graph: ["step", "top", "from"], line_graph: ["step", "top", "from"], line_plot: ["scale", "step"], box_plot: ["scale", "step"], histogram: ["step", "top"], gantt: ["step"],
    number_chart: ["number_chart", "across"], ruler: ["ruler", "marks"], protractor: ["from"] };
  function scaled(holder, name) { return Object.keys(SCALES).some(function (kind) { return has(holder, kind) && SCALES[kind].indexOf(name) >= 0; }); }
  function changesIn(sheet, key) {
    var found = [];
    function added(value, placed) {
      if (value === null || value === undefined || typeof value === "boolean") { return; }
      if (typeof value !== "object") { found.push({ from: undefined, to: value }); return; }
      if (Array.isArray(value)) { value.forEach(function (item) { added(item, placed); }); return; }
      Object.keys(value).forEach(function (name) {
        if (name === "scene") { [].concat(value.scene).forEach(function (part) { added(part, true); }); return; }
        if (!laidOut(value, name, placed) && !scaled(value, name)) { added(value[name], placed); }
      });
    }
    function walk(a, b, placed) {
      if (JSON.stringify(a) === JSON.stringify(b)) { return; }
      if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length === b.length) { a.forEach(function (item, i) { walk(item, b[i], placed); }); return; }
        // Lists of different lengths: what both hold is set aside, what is left is paired in order, and the rest is new.
        var left = a.map(function (item) { return JSON.stringify(item); }), rest = [];
        b.forEach(function (item) {
          var at = left.indexOf(JSON.stringify(item));
          if (at >= 0) { left.splice(at, 1); } else { rest.push(item); }
        });
        rest.forEach(function (item, i) { if (i < left.length) { walk(JSON.parse(left[i]), item, placed); } else { added(item, placed); } });
        return;
      }
      if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
        Object.keys(b).forEach(function (name) {
          if (laidOut(b, name, placed) || scaled(b, name)) { return; }
          if (has(a, name)) { walk(a[name], b[name], placed || name === "scene"); } else { added(name === "scene" ? { scene: b[name] } : b[name], placed); }
        });
        return;
      }
      if (b !== null && typeof b === "object") { added(b, placed); return; }
      if (b !== null && b !== undefined && typeof b !== "boolean") { found.push({ from: a, to: b }); }
    }
    if (sheet === undefined || sheet === null) { added(key, false); } else { walk(sheet, key, false); }
    return found;
  }
  // A number in a picture, exactly: 25, "3/4" or "0.25". Anything else, a label or a place measured for the drawing, is not one.
  function pictured(value) {
    if (typeof value === "number") { return Number.isInteger(value) ? F(value) : null; }
    if (typeof value !== "string" || !WRITTEN_NUMBER.test(value.trim())) { return null; }
    try { return f(value.trim()); } catch (error) { return null; }
  }
  // The numbers a value on a picture writes, each as { text, value }: 81 in "81°", 13 in "13 cm", 4.5 in "$4.50",
  // and 1 3/4 whole. A place the page fills, {kept.half} or {}, is no number, and neither is the 2 of A2.
  function numbersOn(value) {
    if (typeof value === "number") { return isFinite(value) ? [{ text: String(value), value: F(String(value)) }] : []; }
    if (typeof value !== "string") { return []; }
    var out = [], text = value.replace(/\{[^{}]*\}/g, " ").replace(/[−–]/g, "-").replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
    text.replace(/(^|[^\w.])(-?\d+ \d+\/\d+|-?\d+\/\d+|-?\d+(?:\.\d+)?)(?![\w]*\})/g, function (all, lead, token) {
      try { out.push({ text: token, value: f(token.trim()) }); } catch (error) { /* not a number after all */ }
      return all;
    });
    return out;
  }
  // The numbers a pack states as answers: the answer, and each thing of an answer that lists several.
  function rightOnes(answers) {
    var values = [], texts = [];
    answers.forEach(function (answer) {
      if (typeof answer !== "string") { return; }
      [answer].concat(splitTop(answer.trim(), true) || []).forEach(function (one) {
        texts.push(asRead(one));
        var value = readValue(one);
        if (value instanceof F) { values.push(value); }
      });
    });
    return { values: values, texts: texts, said: answers.filter(function (answer) { return typeof answer === "string"; }).map(function (answer) { return answer.trim(); }) };
  }
  // A place the worksheet's picture leaves for the student to fill.
  function blank(value) { return value === null || (typeof value === "string" && /^\s*(\?+|_+|□|\.{3}|…)?\s*$/.test(value)); }
  // A number someone typed on the key's picture was checked by nothing unless the checks vouch for it. Where the
  // worksheet's picture leaves a blank, the key's number there is the answer, the answer added to what was there, a
  // value the check kept, or a number the problem gives. Where the key adds a thing or changes one, it may also be
  // any number the problem states. A number with its sign or its unit, 81° or 13 cm, is read like a bare one, and
  // every place the two pictures differ is read, however many there are.
  function typedOnKey(problem, answers, kept) {
    if (!problem.key_figure || typeof problem.key_figure !== "object") { return ""; }
    var right = rightOnes(answers), told = statedIn(problem), odd = [], strict = false;
    var vouched = right.values.slice();
    Object.keys(kept || {}).forEach(function (name) {
      try { var value = parseAnswer(kept[name].text); if (value instanceof F) { vouched.push(value); } } catch (error) { /* a kept word */ }
    });
    // The bricks of a number pyramid that the worksheet's own bricks settle: the kit works them out, and the key's
    // pyramid is held to them where it is read.
    if (problem.figure && typeof problem.figure === "object" && Array.isArray(problem.figure.number_pyramid)) {
      try { bricks(problem.figure.number_pyramid).forEach(function (row) { row.forEach(function (brick) { vouched.push(taken(brick, "bricks")); }); }); } catch (error) { /* bricks that settle nothing */ }
    }
    var given = [];
    Object.keys(problem.given || {}).forEach(function (name) {
      [].concat(problem.given[name]).forEach(function (one) { numbersOn(typeof one === "number" ? one : String(one)).forEach(function (number) { given.push(number.value); }); });
    });
    function among(list, value) { return list.some(function (one) { return one.eq(value); }); }
    // A stated number the key takes apart whole, 23 as 20 and 3 beside an area model, states its parts there.
    var changes = changesIn(problem.figure, problem.key_figure), wrote = {}, apart = {};
    changes.forEach(function (change) { numbersOn(change.to).forEach(function (number) { numbersIn(number.text).forEach(function (token) { wrote[plain(token)] = true; }); }); });
    (told.apart || []).forEach(function (digits) {
      if (digits.every(function (pair) { return wrote[pair[0]] || wrote[pair[1]]; })) { digits.forEach(function (pair) { apart[pair[0]] = apart[pair[1]] = true; }); }
    });
    changes.forEach(function (change) {
      // The answer as the pack states it, with its sign: 40% or 1:10, where the key's clock shows 1:10 p.m.
      var written = asRead(String(change.to));
      if (right.texts.some(function (text) { return text === written || text.indexOf(written + " ") === 0; })) { return; }
      var was = change.from === undefined || typeof change.from === "object" ? null : pictured(change.from), asked = blank(change.from);
      numbersOn(change.to).forEach(function (number) {
        if (among(vouched, number.value) || (was && right.values.some(function (answer) { return was.add(answer).eq(number.value); }))) { return; }
        if (asked ? among(given, number.value) : numbersIn(number.text).every(function (token) { return told[plain(token)] || apart[plain(token)] || /^(0|1|2|10+|0\.0*1)$/.test(plain(token)); })) { return; }
        strict = strict || asked;
        odd.push(String(change.to) + (change.from === undefined ? "" : typeof change.from === "string" && !change.from.trim() ? " where the worksheet's picture leaves a place empty" :
          " where the worksheet's picture has " + (typeof change.from === "object" ? JSON.stringify(change.from) : change.from)));
      });
    });
    odd = odd.filter(function (one, i) { return odd.indexOf(one) === i; });
    if (!odd.length) { return ""; }
    var answer = right.said.length > 1 ? "an answer, " + right.said.join("; ") : right.said.length ? "the answer, " + right.said[0] : "the answer";
    return "key_figure has " + odd.slice(0, 4).join(", and ") + (odd.length > 4 ? ", and " + (odd.length - 4) + " more" : "") + ". " +
      (odd.length > 1 ? "They are not " : "It is not ") + answer + (strict ? ", nor a value the check kept" : ", and the problem does not state " + (odd.length > 1 ? "them" : "it")) +
      ", so nothing checked " + (odd.length > 1 ? "them" : "it") + '. To draw the answer there, write "{}", and its sign or unit after it: "{}°". ' +
      'For a number worked out on the way, keep it in the check: keep("name", value).';
  }

  /* ---------- the words, the picture and the check, tied to one another ---------- */

  // A check proves that some code gives the stated answer. What follows asks whether that code, the words a student
  // reads and the picture beside them are about one problem: a number the problem gives and no check reads, a picture
  // no check looks at, a picture that shows the answer, two languages that state different numbers, a unit that is not
  // the one asked for, and a key's picture that draws another answer than the one the checks confirmed.

  function mentions(codes, name) {
    return codes.some(function (code) { return piecesOf(code).some(function (piece, i, all) { return piece.word === name && (all[i - 1] || {}).mark !== "."; }); });
  }
  function listed(items) { return items.length > 1 ? items.slice(0, -1).join(", ") + " and " + items[items.length - 1] : items.join(""); }


  // The unit of the answer, as one language prints it, and what it measures: { unit, power, word }, with power 2 for a
  // square unit and 3 for a cubic one. null for a word the kit does not hold as a unit, such as goals.
  function unitIn(problem, language) {
    var unit = problem.unit;
    if (unit && typeof unit === "object") { unit = unit[language]; }
    if (unit && typeof unit === "object") { unit = unit.other; }
    return typeof unit === "string" ? unit : "";
  }
  function measured(word) {
    var text = bare(word);
    var power = /²|\^\{?2\}?|\b(?:square|sq|cuadrad[oa]s?)\b/.test(text) ? 2 : /³|\^\{?3\}?|\b(?:cubic|cu|cubic[oa]s?)\b/.test(text) ? 3 : 1;
    var base = text.replace(/[²³]|\^\{?[23]\}?|\b(?:square|sq|cubic|cu|cuadrad[oa]s?|cubic[oa]s?)\b/g, " ").replace(/\s+/g, " ").trim();
    return has(UNITS, base) ? { unit: UNITS[base], power: power, word: String(word).trim() } : null;
  }


  // A ray or a stretch shaded on a number line, as the numbers it covers: [3, "right", "open"] is x > 3.
  function shadedPieces(shade) {
    if (!Array.isArray(shade) || !shade.length) { return null; }
    var pieces = [];
    var fine = shade.every(function (one) {
      if (!Array.isArray(one) || !one.length) { return false; }
      if (one.length === 1 && one[0] === "all") { pieces.push({ low: null, high: null, lowIn: false, highIn: false }); return true; }
      var from = pictured(one[0]), to;
      if (!from) { return false; }
      if (one[1] === "left" || one[1] === "right") {
        pieces.push(one[1] === "left" ? { low: null, high: from, lowIn: false, highIn: one[2] !== "open" } : { low: from, high: null, lowIn: one[2] !== "open", highIn: false });
        return true;
      }
      to = pictured(one[1]);
      if (!to) { return false; }
      pieces.push({ low: from, high: to, lowIn: one[2] !== "open", highIn: one[3] !== "open" });
      return true;
    });
    return fine ? tidy(pieces) : null;
  }
  function samePieces(a, b) {
    function sameEnd(x, y) { return x === null || y === null ? x === y : compared(x, y) === 0; }
    return a.length === b.length && a.every(function (p, i) { return sameEnd(p.low, b[i].low) && sameEnd(p.high, b[i].high) && p.lowIn === b[i].lowIn && p.highIn === b[i].highIn; });
  }
  function saidPieces(pieces, letter) {
    if (!pieces.length) { return "no number"; }
    return pieces.map(function (p) {
      if (p.low === null && p.high === null) { return "every number"; }
      if (p.low === null) { return letter + (p.highIn ? " ≤ " : " < ") + show(p.high); }
      if (p.high === null) { return letter + (p.lowIn ? " ≥ " : " > ") + show(p.low); }
      if (compared(p.low, p.high) === 0) { return letter + " = " + show(p.low); }
      return show(p.low) + (p.lowIn ? " ≤ " : " < ") + letter + (p.highIn ? " ≤ " : " < ") + show(p.high);
    }).join(" or ");
  }
  // A picture without one of its settings, or without one thing of a list it holds.
  function without(figure, name, item) {
    var out = {};
    Object.keys(figure || {}).forEach(function (key) { out[key] = figure[key]; });
    if (item === undefined) { delete out[name]; } else if (Array.isArray(out[name])) { out[name] = out[name].filter(function (one) { return JSON.stringify(one) !== JSON.stringify(item); }); }
    return out;
  }
  // What a list on the key has that the same list on the worksheet has not.
  function addedTo(sheet, key) {
    var had = (Array.isArray(sheet) ? sheet : []).map(function (item) { return JSON.stringify(item); });
    return (Array.isArray(key) ? key : []).filter(function (item) { return had.indexOf(JSON.stringify(item)) < 0; });
  }
  function onPlane(x, y) { return "(" + show(x) + ", " + show(y) + ")"; }
  // A curve a plane draws from its numbers, the constant first, as the polynomial in x it is.
  function drawnCurve(numbers) {
    try { return P.apply(null, numbers.slice().reverse().map(function (one) { return String(one); })); } catch (error) { return null; }
  }
  // The line through two points of a plane, as what is zero along it: a polynomial in x and y.
  function lineThrough(line) {
    var at = line.slice(0, 4).map(pictured);
    if (at.some(function (one) { return !one; })) { return null; }
    return { from: [at[0], at[1]], to: [at[2], at[3]] };
  }
  function liesOn(gap, x, y) {
    try { var value = gap.at({ x: x, y: y }); return value instanceof F ? value.eq(0) : value instanceof Poly ? !termsOf(value).length : false; } catch (error) { return false; }
  }
  // The points of an answer that is two or more points: a list a check hands back, in its order or in any, or a set.
  function severalPoints(answered) {
    var items = Array.isArray(answered) ? answered : answered instanceof Row || answered instanceof Sett || answered instanceof List ? answered.items : null;
    if (!items || items.length < 2 || !items.every(function (item) { return item instanceof Tuple && !item.vector && item.items.length === 2; })) { return null; }
    return items.map(function (item) { return item.items; });
  }
  // A list answer written into the blanks of the key's picture, one thing to a blank, is written in its order.
  // The same numbers in another order may be a table filled in the wrong way round, and nothing else would say so.
  function blanksInOrder(problem) {
    if (!problem.key_figure || typeof problem.key_figure !== "object" || typeof problem.answer !== "string" || !problem.figure || typeof problem.figure !== "object") { return ""; }
    var things = (splitTop(problem.answer.trim(), true) || []).map(function (one) { var value = readValue(one); return value instanceof F ? value : null; });
    if (things.length < 2 || things.some(function (one) { return !one; })) { return ""; }
    var filled = changesIn(problem.figure, problem.key_figure).filter(function (change) { return blank(change.from); }).map(function (change) { return pictured(change.to); });
    if (filled.length !== things.length || filled.some(function (one) { return !one; }) || filled.every(function (one, i) { return one.eq(things[i]); })) { return ""; }
    var said = function (one) { return show(one); }, sorted = function (list) { return list.map(said).sort().join(" "); };
    if (sorted(filled) !== sorted(things)) { return ""; }
    return "key_figure fills its blanks with " + filled.map(said).join(", ") + ", and the answer is " + things.map(said).join(", ") + ": the same numbers in another order. " +
      "If each blank takes one thing of the answer, write {answer.1}, {answer.2} and so on in those places, and the key cannot put them another way.";
  }
  // The key's picture shows the answer. Where the answer is an inequality, a point, a line or a curve, and the key
  // shades, plots or draws one, the two are compared: a ray the wrong way, a point somewhere else, a line through
  // other points. Where the answer is a number, the numbers on the key are weighed in typedOnKey.
  // Notes say that the key is wrong; doubts are about the worksheet's own picture.
  // seen: the key's picture without what was compared with the answer here, for typedOnKey to weigh the rest of.
  function keyTies(problem, answered, working) {
    var out = { notes: [], doubts: [], seen: problem.key_figure }, key = problem.key_figure, sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {};
    var region = answered instanceof Region ? answered : null, letter = (region && region.letter) || "x";
    if (!region && typeof problem.answer === "string") {
      // Every number and no number are regions too, in the letter x where the answer names none.
      try { var read = readRegion(problem.answer); if (read && typeof answered === "string") { region = read; letter = read.letter || "x"; } } catch (error) { region = null; }
    }
    if (region) {
      var drawn = key && typeof key === "object" && has(key, "line") ? shadedPieces(key.shade) : null;
      if (drawn) { out.seen = without(out.seen, "shade"); }
      if (drawn && !samePieces(drawn, region.pieces)) {
        out.notes.push("key_figure shades " + saidPieces(drawn, letter) + ", and the answer is " + saidPieces(region.pieces, letter) + ". The key's picture has to show the answer: " +
          'a ray is [where it starts, "left" or "right", "open" or "closed"], and a stretch is [from, to, "open" or "closed", "open" or "closed"].');
      }
      var asked = has(sheet, "line") ? shadedPieces(sheet.shade) : null;
      if (asked && !samePieces(asked, region.pieces) && !mentions(working, "figure")) {
        out.doubts.push("The worksheet's picture shades " + saidPieces(asked, letter) + ", and the answer is " + saidPieces(region.pieces, letter) +
          ". If the picture is the inequality the problem is about, the check reads it: figure.shade.");
      }
    }
    if (!key || typeof key !== "object" || !has(key, "plane")) { return out; }
    plotTies(problem, key, sheet, out);
    var points = addedTo(sheet.points, key.points), lines = addedTo(sheet.lines, key.lines), curves = addedTo(sheet.curves, key.curves);
    if (answered instanceof Tuple && !answered.vector && answered.items.length === 2) {
      var named = points.filter(function (point) { return Array.isArray(point) && typeof point[2] === "string" && point[2].indexOf("{}") >= 0; });
      (named.length ? named : points.length === 1 ? points : []).forEach(function (point) {
        var x = pictured(point[0]), y = pictured(point[1]);
        if (!x || !y) { return; }
        out.seen = without(out.seen, "points", point);
        var same = false;
        try { same = compared(x, answered.items[0]) === 0 && compared(y, answered.items[1]) === 0; } catch (error) { same = true; }
        if (!same) {
          out.notes.push("key_figure plots " + onPlane(x, y) + ", and the answer is " + plainMath(answered.tex()) + ". The key's picture has to show the answer: plot the point where the answer is.");
        }
      });
      // Lines the key draws to find a point, as the two lines of a system are, pass through it.
      lines.forEach(function (line) {
        var ends = lineThrough(line);
        if (!ends) { return; }
        out.seen = without(out.seen, "lines", line);
        var across;
        try {
          across = ends.to[0].sub(ends.from[0]).mul(f(answered.items[1]).sub(ends.from[1])).sub(ends.to[1].sub(ends.from[1]).mul(f(answered.items[0]).sub(ends.from[0])));
        } catch (error) { return; }
        if (!across.eq(0)) {
          out.notes.push("key_figure draws a line through " + onPlane(ends.from[0], ends.from[1]) + " and " + onPlane(ends.to[0], ends.to[1]) + ", which does not pass through the answer, " +
            plainMath(answered.tex()) + ".");
        }
      });
      return out;
    }
    // Several points, as the corners of a figure moved or turned are: the points the key plots, where it plots as
    // many as the answer has, are those, and so are the ends of the segments it joins them with.
    var corners = severalPoints(answered);
    if (corners) {
      var among = function (x, y) {
        return corners.some(function (corner) { try { return compared(x, corner[0]) === 0 && compared(y, corner[1]) === 0; } catch (error) { return true; } });
      };
      var listedCorners = corners.map(function (corner) { return onPlane(corner[0], corner[1]); }).join(", ");
      var plotted = points.filter(function (point) { return Array.isArray(point) && pictured(point[0]) && pictured(point[1]); });
      if (plotted.length === corners.length) {
        plotted.forEach(function (point) {
          out.seen = without(out.seen, "points", point);
          if (!among(pictured(point[0]), pictured(point[1]))) {
            out.notes.push("key_figure plots " + onPlane(pictured(point[0]), pictured(point[1])) + ", which is not one of the answer's points: " + listedCorners + ". The key's picture has to show the answer.");
          }
        });
      }
      var joined = addedTo(sheet.segments, key.segments).filter(lineThrough);
      if (joined.length === corners.length || joined.length === corners.length - 1) {
        var off = false;
        joined.forEach(function (segment) {
          var ends = lineThrough(segment);
          out.seen = without(out.seen, "segments", segment);
          [ends.from, ends.to].some(function (at) {
            if (off || among(at[0], at[1])) { return false; }
            off = true;
            out.notes.push("key_figure draws a segment to " + onPlane(at[0], at[1]) + ", which is not one of the answer's points: " + listedCorners + ". The key's picture has to show the answer.");
            return true;
          });
        });
      }
      return out;
    }
    // y = 2x + 1, or the polynomial alone: what is zero along the graph. Where the checks are the math engine's, the
    // answer is the equation the pack states, which the check confirmed.
    if (typeof answered === "string" && /^[^=<>≤≥]+=[^=<>≤≥]+$/.test(answered)) {
      try { var halves = answered.split("="); answered = new Equation(new Expr(readMath(halves[0])), new Expr(readMath(halves[1]))); } catch (error) { /* not one to draw */ }
    }
    var gap = null, said = "";
    if (answered instanceof Equation && !answered.names.length && answered.gap.letters().every(function (name) { return name === "x" || name === "y"; })) { gap = answered.gap; said = answered.tex(); }
    if (answered instanceof Poly && answered.letters().join("") === "x" && plainNumbers(answered)) { gap = P("y").sub(answered); said = "y = " + answered.tex(); }
    if (!gap) { return out; }
    if (lines.length === 1 && lineThrough(lines[0])) {
      var ends = lineThrough(lines[0]);
      out.seen = without(out.seen, "lines", lines[0]);
      [ends.from, ends.to].some(function (at) {
        if (liesOn(gap, at[0], at[1])) { return false; }
        out.notes.push("key_figure draws a line through " + onPlane(ends.from[0], ends.from[1]) + " and " + onPlane(ends.to[0], ends.to[1]) + ", and the answer is " + plainMath(said) +
          ", which does not pass through " + onPlane(at[0], at[1]) + ". The key's picture has to show the answer.");
        return true;
      });
    }
    if (curves.length === 1 && curves[0] && Array.isArray(curves[0].poly)) {
      var curve = drawnCurve(curves[0].poly);
      var zero = curve ? gap.at({ y: curve }) : null;
      if (curve) { out.seen = without(out.seen, "curves", curves[0]); }
      if (curve && !(zero instanceof F ? zero.eq(0) : zero instanceof Poly && !termsOf(zero).length)) {
        out.notes.push("key_figure draws the curve y = " + plainMath(curve.tex()) + ", and the answer is " + plainMath(said) + ". The key's picture has to show the answer.");
      }
    }
    return out;
  }
  // A box plot is the five numbers of its data. Where the problem gives the data as a list, the box plot it draws,
  // on the worksheet or on the key, is compared with them, the quartiles found either way a book finds them.
  function dataLists(problem) {
    var lists = [];
    Object.keys(problem.given || {}).forEach(function (name) {
      var list = problem.given[name];
      if (Array.isArray(list) && list.length >= 4 && list.every(function (one) { return pictured(one); })) { lists.push({ name: name, data: new Numbers(list.map(pictured)) }); }
    });
    return lists;
  }
  function boxPlotDoubts(problem) {
    var out = [], lists = dataLists(problem);
    if (!lists.length) { return out; }
    function shown(numbers) { return numbers.map(function (one) { return show(one); }).join(", "); }
    [["The worksheet's picture", problem.figure], ["key_figure", problem.key_figure]].forEach(function (pair) {
      var held = pair[1] && typeof pair[1] === "object" ? pair[1] : null, box = held ? held.box_plot : null;
      if (!Array.isArray(box)) { return; }
      // One box plot, or several on one scale, each with the outliers marked beyond its whiskers.
      var several = Array.isArray(box[0]), plots = several ? box : [box], beyond = held.outliers === undefined ? [] : several ? held.outliers : [held.outliers];
      plots.forEach(function (plot, n) {
        if (!Array.isArray(plot) || plot.length !== 5 || !plot.every(function (one) { return pictured(one); })) { return; }
        var five = plot.map(pictured), near = null;
        var marked = Array.isArray(beyond) && Array.isArray(beyond[n]) && beyond[n].every(function (one) { return pictured(one); }) ? beyond[n].map(pictured).sort(byValue) : [];
        // The list a plot most likely draws is the one in its place, where there is a list for each plot.
        var mine = lists.length === plots.length ? [lists[n]].concat(lists.filter(function (list, i) { return i !== n; })) : lists;
        var fits = mine.some(function (list) {
          return ["exclusive", "inclusive"].some(function (how) {
            var real = list.data.five(how), far = [];
            // With outliers marked, the whiskers end at the last values that are not outliers.
            if (marked.length) { far = list.data.outliers(how); var ends = list.data.whiskers(how); real = [ends[0], real[1], real[2], real[3], ends[1]]; }
            near = near || { name: list.name, five: real, far: far };
            return real.every(function (one, i) { return one.eq(five[i]); }) && far.length === marked.length && far.every(function (one, i) { return one.eq(marked[i]); });
          });
        });
        if (fits) { return; }
        out.push(pair[0] + " draws a box plot of " + shown(five) + (marked.length ? " with " + shown(marked) + " marked as outliers" : "") + ", and the five numbers of given." + near.name + " are " +
          shown(near.five) + (marked.length ? (near.far.length ? ", with " + shown(near.far) + " beyond them" : ", with no outliers") : "") + ". Draw the box plot the data gives: Data(given." + near.name + ")" +
          (marked.length ? ".whiskers(), .q1(), .median(), .q3() and .outliers() in the check find them." : ".five() in the check finds them."));
      });
    });
    return out;
  }

  // ---- What a picture draws from an expression ----
  // A picture can draw a graph from the function itself: fn = "2 sin(x)", a relation such as "x^2 + y^2 = 9", the
  // inequalities a region is shaded for, the slopes of a field. The expression is read the way an answer is read,
  // and then worked out as a device counts: a drawing is made to a part of a pixel, so nothing here has to be
  // exact, and no answer is ever taken from it. What a keyboard writes with a word is read as the sign paper has
  // for it: sqrt(x), cbrt(x), abs(x), pi, theta and ** are √, ∛, |x|, π, θ and ^.
  function plotText(text) {
    var s = String(text).replace(/\*\*/g, "^");
    [["sqrt\\s*\\(", "√("], ["cbrt\\s*\\(", "√[3]("], ["pi(?![A-Za-z])", "π"], ["theta(?![A-Za-z])", "θ"]].forEach(function (pair) {
      s = s.replace(new RegExp("(^|[^A-Za-z\\\\])" + pair[0], "g"), "$1" + pair[1]);
    });
    // abs(u) is the root of u squared, which reads the same however deep the bars would nest.
    var word = /(^|[^A-Za-z\\])abs\s*\(/;
    for (var m = word.exec(s); m; m = word.exec(s)) {
      var open = m.index + m[0].length - 1, depth = 0, close = -1;
      for (var i = open; i < s.length && close < 0; i++) {
        if (s[i] === "(") { depth++; } else if (s[i] === ")" && --depth === 0) { close = i; }
      }
      if (close < 0) { throw new Error("a bracket is not closed"); }
      s = s.slice(0, m.index + m[1].length) + "√((" + s.slice(open + 1, close) + ")^2)" + s.slice(close + 1);
    }
    return s;
  }
  var PLOT_FN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    sec: function (u) { return 1 / Math.cos(u); }, csc: function (u) { return 1 / Math.sin(u); }, cot: function (u) { return Math.cos(u) / Math.sin(u); },
    asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, exp: Math.exp
  };
  // The tree of an expression as a function of its letters' values, handed over in the order of letters.
  function plotNode(node, letters) {
    var a = node.a ? plotNode(node.a, letters) : null, b = node.b && node.b.t ? plotNode(node.b, letters) : null, n, at;
    switch (node.t) {
      case "num": n = approx(node.v); return function () { return n; };
      case "pi": return function () { return Math.PI; };
      case "sym":
        at = letters.indexOf(node.v);
        if (at >= 0) { return function (v) { return v[at]; }; }
        if (node.v === "e") { return function () { return Math.E; }; }
        throw new Error("it has the letter " + labelMath(node.v) + (letters.length ? ", and what is drawn here is written with " + listed(letters.map(labelMath), "and") + " alone" :
          ", and a number is wanted here") + ". Write the number the letter stands for.");
      case "neg": return function (v) { return -a(v); };
      case "abs": return function (v) { return Math.abs(a(v)); };
      case "+": return function (v) { return a(v) + b(v); };
      case "-": return function (v) { return a(v) - b(v); };
      case "*": return function (v) { return a(v) * b(v); };
      case "/": return function (v) { return a(v) / b(v); };
      case "sqrt":
        n = node.n || 2;
        // A root with an odd index has a value below zero too.
        return n === 2 ? function (v) { return Math.sqrt(a(v)); } :
          function (v) { var u = a(v); return u < 0 && n % 2 ? -Math.pow(-u, 1 / n) : Math.pow(u, 1 / n); };
      case "^":
        // And so has a power that is a fraction with an odd bottom: x^(1/3), x^(2/3).
        var power = node.b.t === "num" && node.b.v instanceof F ? node.b.v : null;
        var odd = !!power && power.d !== 1n && power.d % 2n === 1n, even = odd && power.n % 2n === 0n;
        return function (v) {
          var base = a(v), to = b(v);
          return base < 0 && odd ? (even ? 1 : -1) * Math.pow(-base, to) : Math.pow(base, to);
        };
      case "fn":
        if (node.f === "log") {
          var base = node.base ? plotNode(node.base, letters) : null;
          return function (v) { return Math.log(a(v)) / (base ? Math.log(base(v)) : Math.LN10); };
        }
        if (!has(PLOT_FN, node.f)) { throw new Error("it has " + node.f + ", which is not drawn here"); }
        var work = PLOT_FN[node.f];
        return function (v) { return work(a(v)); };
      default: throw new Error("it cannot be read as an expression to draw");
    }
  }
  // An expression in up to two letters, as at(first, second): the number it comes to, NaN where it has none.
  // lead: what may be written before it with an equals sign, as y = or f(x) = before a function of x.
  function plotOf(text, letters, lead) {
    var written = plotText(text), tree;
    if (lead) { written = written.replace(lead, ""); }
    if (!written.trim()) { throw new Error("it is empty"); }
    // A word the kit does not read is named whole, and not as the first of its letters.
    var strange = (written.replace(/\\[A-Za-z]+/g, " ").match(/[A-Za-z]{2,}/g) || []).filter(function (word) {
      return !/^(?:arcsin|arccos|arctan|sin|cos|tan|sec|csc|cot|ln|log|exp)+$/.test(word) && word.split("").some(function (c) { return c !== "e" && letters.indexOf(c) < 0; });
    })[0];
    if (strange && strange.length > 2) {
      throw new Error("it has " + strange + ", which is not drawn here. A function is written with sin, cos, tan, sec, csc, cot, arcsin, arccos, arctan, ln, log, exp, sqrt, cbrt and abs");
    }
    try { tree = readMath(written); } catch (error) { throw new Error("it cannot be read as math"); }
    var work = plotNode(tree, letters), v = [0, 0];
    return function (first, second) {
      v[0] = first; v[1] = second;
      var value = work(v);
      return typeof value === "number" ? value : NaN;
    };
  }
  var PLOT_LEAD = { x: /^\s*(?:y|[A-Za-z]\s*\(\s*x\s*\))\s*=/, t: /^\s*(?:[xy]|[xy]\s*\(\s*t\s*\))\s*=/, "\\theta": /^\s*r(?:\s*\(\s*θ\s*\))?\s*=/, slope: /^\s*(?:dy\s*\/\s*dx|y')\s*=/ };
  // An equation or an inequality in x and y, or a chain of them: "y <= 2x + 1", "x^2 + y^2 = 9", "0 <= x <= 6".
  // Each link comes back as its sign and gap(x, y): the left side less the right.
  // Several in one text, apart by a comma, a semicolon or "and", are each read: "y <= 2x + 1, y > -x".
  function plotSides(text) {
    var out = [];
    splitTop(plainMarks(plotText(text)).replace(/;|\s+and\s+/gi, ","), false).forEach(function (clause) {
      var parts = clause.split(/([<>≤≥=])/);
      if (parts.length < 3) { throw new Error("it has no =, <, >, ≤ or ≥"); }
      for (var i = 1; i < parts.length; i += 2) {
        (function (left, right, sign) {
          out.push({ sign: sign, gap: function (x, y) { return left(x, y) - right(x, y); } });
        })(plotOf(parts[i - 1], ["x", "y"]), plotOf(parts[i + 1], ["x", "y"]), parts[i]);
      }
    });
    return out;
  }
  // A number a picture is given: 3, "3/4", "1 1/2", "0.25", "π/2", "-2π", "√3". exact: the number itself, for
  // what is written along an axis. at: the same as a device counts, for where it is drawn.
  function plotNumber(value) {
    var exact;
    if (typeof value === "number") { exact = written(value); }
    else {
      try { exact = constantOf(readMath(plotText(value))); } catch (error) { throw new Error("it is not a number the kit can read: write 3, \"3/4\", \"0.25\", \"π/2\" or \"√3\""); }
    }
    var at = approx(exact);
    if (!isFinite(at)) { throw new Error("it is not a number"); }
    return { exact: exact, at: at, decimal: typeof value === "string" ? /\d\.\d/.test(value) : value % 1 !== 0, pi: exact instanceof Surd && exact.unit === "pi" };
  }
  // How such a number is written on a picture: 3/4 or 0.75 as the pack wrote its numbers, 3π/2, -√3/2.
  function plotLabel(exact, decimal) {
    return exact instanceof F ? show(exact, decimal ? "decimal" : "mixed") : labelMath(tex(exact));
  }
  // An angle: "150°", or radians as a number, "5π/6". at: in radians, as a device counts. turn: the part of a whole
  // turn it is, exact, where it is one.
  function plotAngle(value) {
    var text = String(value).trim(), inDeg = /°$/.test(text) || /\bdeg(?:rees)?$/.test(text);
    var number = plotNumber(inDeg ? text.replace(/\s*(?:°|deg(?:rees)?)$/, "") : typeof value === "number" ? value : text);
    var radians = inDeg ? number.exact.mul(PI).div(180) : number.exact;
    return { exact: radians, at: inDeg ? number.at * Math.PI / 180 : number.at, degrees: inDeg, label: inDeg ? plotLabel(number.exact, number.decimal) + "°" : plotLabel(number.exact, number.decimal) };
  }
  // The point of the unit circle at an angle: where it is, and its two numbers as they are written, exact where
  // roots write them (-√3/2 and 1/2 at 150°) and to three places where they do not.
  function plotUnit(value) {
    var angle = plotAngle(value), x = Math.cos(angle.at), y = Math.sin(angle.at), exact = true, across, up;
    function near(n) { var text = (Math.round(n * 1000) / 1000).toFixed(3).replace(/\.?0+$/, ""); return text === "-0" ? "0" : text; }
    try { across = labelMath(tex(cos(angle.exact))); up = labelMath(tex(sin(angle.exact))); }
    catch (error) { exact = false; across = near(x); up = near(y); }
    return { at: angle.at, x: x, y: y, cos: across, sin: up, exact: exact, label: angle.label, degrees: angle.degrees };
  }
  // The sign of an expression in one letter over each stretch that the numbers in at cut the number line into, and
  // what it is at each of those numbers: "0", "none" where it has no value, or "" for anything else. trouble says
  // where the sign changes inside a stretch: a number is then missing from the list. from, to: the ends of the
  // line where the chart is of a stretch of it, as a chart of sin x from 0 to 2π is. Without them the line runs on
  // both ways, and is looked along far past the numbers listed.
  function plotSigns(text, at, from, to) {
    var tree, written = plotText(text).replace(/^\s*[A-Za-z]'{0,2}\s*\(\s*[A-Za-z]\s*\)\s*=/, "");
    try { tree = readMath(written); } catch (error) { throw new Error("it cannot be read as math"); }
    var names = Object.keys(lettersIn(tree, {})).filter(function (name) { return name !== "e"; });
    if (names.length > 1) { throw new Error("it has the letters " + listed(names.map(labelMath), "and") + ", and a sign chart is of an expression in one letter"); }
    var work = plotOf(written, names.length ? [names[0]] : ["x"]);
    var marks = at.map(function (one) { return plotNumber(one); }).sort(function (p, q) { return p.at - q.at; });
    var ends = [from, to].map(function (end) { return end === undefined || end === null ? null : plotNumber(end); });
    var reach = marks.length > 1 ? Math.max(marks[marks.length - 1].at - marks[0].at, 1) : Math.max(Math.abs(marks.length ? marks[0].at : 0), 1), size = 0;
    var signs = [], trouble = null;
    function said(mark) { return plotLabel(mark.exact, mark.decimal); }
    for (var i = 0; i <= marks.length; i++) {
      var left = i ? marks[i - 1] : ends[0], right = i < marks.length ? marks[i] : ends[1], places = [], k;
      if (left && right) { for (k = 1; k < 48; k++) { places.push(left.at + (right.at - left.at) * k / 48); } }
      else {
        // A stretch that runs on for ever is looked along nearer and farther by turns: each place twice as far out.
        var start = left ? left.at : right ? right.at : 0, way = left ? 1 : -1;
        for (k = -8; k <= 12; k += 0.5) { places.push(start + way * reach * Math.pow(2, k)); }
        if (!left && !right) { for (k = -8; k <= 12; k += 0.5) { places.push(reach * Math.pow(2, k)); } places.push(0); }
        places.sort(function (p, q) { return p - q; });
      }
      var seen = "", turned = null;
      places.forEach(function (x) {
        var value = work(x);
        if (!isFinite(value) || value === 0) { return; }
        size = Math.max(size, Math.abs(value));
        var sign = value > 0 ? "+" : "-";
        if (seen && sign !== seen && turned === null) { turned = x; }
        seen = seen || sign;
      });
      if (turned !== null && !trouble) {
        trouble = "it changes sign near " + Math.round(turned * 100) / 100 + ", " + (left && right ? "between " + said(left) + " and " + said(right) : left ? "after " + said(left) : right ? "before " + said(right) : "along the line");
      }
      signs.push(seen);
    }
    return {
      letter: names[0] || "x", signs: signs, trouble: trouble, ends: ends.map(function (end) { return end ? { at: end.at, label: said(end) } : null; }),
      marks: marks.map(function (mark) {
        var value = work(mark.at);
        return { at: mark.at, label: plotLabel(mark.exact, mark.decimal), is: !isFinite(value) ? "none" : Math.abs(value) <= 1e-9 * Math.max(size, 1) ? "0" : "" };
      })
    };
  }

  // --- a diagram built from its points ---

  // {geometry: [step, ...]}: a diagram of points and of what is drawn through them. Each step makes points or draws
  // with points made before it, and the kit works out where everything goes: the pack gives measures, and no place
  // is worked out by hand. geometryOf reads the steps into places and parts to draw, with a note for each step that
  // cannot be: a triangle whose sides do not reach, two lines that never meet, a mark the drawing contradicts.
  //
  // A point is named by a letter, with primes or a digit after it if wanted: A, B′, P1. A capital is printed beside
  // its point. A small letter names a point to build with, which is not printed. Two points name a segment, a ray
  // or a line ("AB"), three an angle, an arc or a sector with its corner or its centre in the middle ("ABC"), and
  // three or more a polygon ("ABCD"). A circle is named by its centre, "circle O", or by a name of its own.
  //
  //   {point: "A", at: [0, 0]}                                  where it is put
  //   {point: "C", from: "A", toward: "B", turn: 40, far: 5}    5 from A, the way to B turned 40° anticlockwise.
  //                                                             The way is toward a point, along a line ("AB"),
  //                                                             square to one, or to the right; turn is added.
  //                                                             far is a number or two points it is as long as.
  //   {point: "M", mid: "AB"}   {point: "D", part: ["AB", "1/3"]}   {point: "F", foot: ["C", "AB"]}
  //   {point: "X", meet: ["AB", "CD"], which: 1}                where two lines, a line and a circle or two
  //                                                             circles meet: "AB", "circle O"
  //   {point: "P", on: "O", turn: 30}                           on a circle, that way from its centre
  //   {point: "T", tangent: ["P", "O"], which: 1}               where a tangent from P touches the circle
  //   {triangle: "ABC", sides: [3, 4, 5]}                       AB, BC and CA
  //   {triangle: "ABC", sides: [3, 4], angle: 90}               AB, AC and the angle at A
  //   {triangle: "ABC", side: 6, angles: [40, 75]}              AB and the angles at A and B
  //   {regular: "ABCDEF", side: 2}                              a regular polygon, by its side or its radius
  //   {polygon: "ABCD"}   {polygon: "ABCD", at: [[0, 0], [6, 0], [6, 4], [0, 4]]}
  //   {segment: "AB", label, as: "dashed", ticks: 1, arrows: 1}   {ray: "AB"}   {line: "AB", label}
  //   {circle: "O", radius: 5}   {circle: "O", through: "A"}    its centre is made at `at` when no step made it;
  //                                                             as: "hidden" for one to build with, not drawn
  //   {arc: "AOB"}   {arc: "A", through: "P", wide: 40}         part of a circle, or the mark a compass leaves
  //   {sector: "AOB", fill}   {angle: "ABC", label, arcs}   {right: "ABC"}   {dot: "A"}   {text: "12 cm", at: "M"}
  // A triangle, a polygon, a circle and a sector take fill, a colour or true, and less, what is cut out of them.
  var GEO_POINT = /[A-Za-z][′']*\d*/g, GEO_KINDS = ["point", "triangle", "regular", "polygon", "segment", "ray", "line", "circle", "arc", "sector", "angle", "right", "dot", "text"];
  function geoQuoted(value) { return "\"" + (typeof value === "string" ? value : JSON.stringify(value)) + "\""; }
  function geoNames(text, what, count) {
    var s = typeof text === "string" ? text.replace(/\s+/g, "") : "", names = s.match(GEO_POINT) || [];
    if (!s || names.join("") !== s || (count ? names.length !== count : names.length < 3)) {
      throw new Error(what + " is named by " + (count === 1 ? "one point, as \"A\"" : count === 2 ? "two points, as \"AB\"" :
        count === 3 ? "three points with its corner in the middle, as \"ABC\"" : "its corners in turn, as \"ABCD\"") + ", and this is " + geoQuoted(text));
    }
    return names.map(function (name) { return name.replace(/'/g, "′"); });
  }
  // A number of a label, where the label is a number with a unit or a degree sign after it and nothing else.
  function geoLabelled(label) {
    var texts = label && typeof label === "object" ? Object.keys(label).map(function (code) { return label[code]; }) : [label], found = null;
    texts.forEach(function (text) {
      var cut = /^\s*(\d[\d.,\/ ]*?|\.\d+)\s*(°|[A-Za-zµ.″′"']{0,6}[²³]?)\s*$/.exec(String(text === undefined || text === null ? "" : text));
      if (!cut || found !== null) { return; }
      try { found = { at: plotNumber(cut[1].replace(/,(?=\d{3})/g, "")).at, degrees: cut[2] === "°", bare: cut[2] === "" }; } catch (error) { found = null; }
    });
    return found;
  }
  function geometryOf(figure) {
    var steps = figure && Array.isArray(figure.geometry) ? figure.geometry : [];
    var points = {}, circles = {}, parts = [], notes = [], TURN = Math.PI / 180, TINY = 1e-9;
    // to_scale = false says the diagram is a sketch. Its labels and its marks are to be believed and what is drawn
    // is not, so nothing here holds one to the other.
    var sketch = !!figure && figure.to_scale === false;
    function number(value, what) {
      var n;
      try { n = plotNumber(value).at; } catch (error) { throw new Error(what + " is " + geoQuoted(value) + ", which is not a number the kit can read"); }
      return n;
    }
    function trimmed(n) { return String(Math.round(n * 100) / 100); }
    function apart(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
    function way(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]); }
    function toward(o, angle, far) { return [o[0] + far * Math.cos(angle), o[1] + far * Math.sin(angle)]; }
    function put(name, at) {
      if (has(points, name)) { throw new Error("the point " + name + " is made twice"); }
      if (!isFinite(at[0]) || !isFinite(at[1]) || Math.abs(at[0]) > 1e6 || Math.abs(at[1]) > 1e6) { throw new Error("the point " + name + " comes out too far away to draw"); }
      points[name] = at;
    }
    function at(name) {
      if (!has(points, name)) { throw new Error("it builds on the point " + name + ", which no step before it makes"); }
      return points[name];
    }
    function one(text, what) { return at(geoNames(text, what, 1)[0]); }
    function pair(text, what) {
      var two = geoNames(text, what, 2), a = at(two[0]), b = at(two[1]);
      if (apart(a, b) < TINY) { throw new Error(two.join("") + " is two points in one place, which name no line"); }
      return [a, b, two.join("")];
    }
    function place(value, what) {
      if (typeof value === "string") { return one(value, what); }
      if (!Array.isArray(value) || value.length !== 2) { throw new Error(what + " is a place, [across, up], such as [0, 0]"); }
      return [number(value[0], what), number(value[1], what)];
    }
    function ring(text) {
      var name = String(text).replace(/^\s*circle\s+/i, "").trim().replace(/'/g, "′");
      if (!has(circles, name)) { throw new Error("it builds on the circle " + name + ", which no step before it draws"); }
      return circles[name];
    }
    // A length: a number, or two points it is as long as, the way a compass carries a length.
    function long(value, what) {
      if (typeof value === "string" && /^\s*[A-Za-z]/.test(value)) {
        var named = value.replace(/\s+/g, ""), two = named.match(GEO_POINT) || [];
        if (two.length !== 2 || two.join("") !== named) { throw new Error(what + " is a length: a number, or two points it is as long as, such as \"AB\". This is " + geoQuoted(value)); }
        var l = pair(value, what);
        return apart(l[0], l[1]);
      }
      var n = number(value, what);
      if (!(n > 0)) { throw new Error(what + " is a length, a number above 0"); }
      return n;
    }
    function degrees(value, what) { return number(value, what) * TURN; }
    // The way a step points from a place: toward a point, along a line or square to it, turned by turn.
    function heading(step, from) {
      var base = 0, l;
      if (step.toward !== undefined) {
        var to = one(step.toward, "toward");
        if (apart(from, to) < TINY) { throw new Error("toward names the point it starts from"); }
        base = way(from, to);
      } else if (step.along !== undefined) { l = pair(step.along, "along"); base = way(l[0], l[1]); }
      else if (step.square !== undefined) { l = pair(step.square, "square"); base = way(l[0], l[1]) + Math.PI / 2; }
      return base + (step.turn === undefined ? 0 : degrees(step.turn, "turn"));
    }
    // Where two things meet, each a line through two points or a circle.
    function drawnBy(text) {
      if (typeof text === "string" && /^\s*circle\s+/i.test(text)) { return { circle: ring(text), name: "the circle " + text.replace(/^\s*circle\s+/i, "").trim() }; }
      var l = pair(text, "a line");
      return { line: l, name: l[2] };
    }
    function meeting(first, second, which) {
      var a = drawnBy(first), b = drawnBy(second), swap, p, q, c, dx, dy;
      if (which !== 1 && which !== 2) { throw new Error("which is 1 or 2: the first or the second of two places where they meet"); }
      if (a.line && b.line) {
        p = a.line; q = b.line;
        var d1 = [p[1][0] - p[0][0], p[1][1] - p[0][1]], d2 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], cross = d1[0] * d2[1] - d1[1] * d2[0];
        if (Math.abs(cross) < 1e-9 * apart(p[0], p[1]) * apart(q[0], q[1])) { throw new Error(a.name + " and " + b.name + " never meet: they are parallel"); }
        var t = ((q[0][0] - p[0][0]) * d2[1] - (q[0][1] - p[0][1]) * d2[0]) / cross;
        return [p[0][0] + t * d1[0], p[0][1] + t * d1[1]];
      }
      if (a.line || b.line) {
        swap = a.line ? a : b; c = (a.line ? b : a).circle; p = swap.line;
        var far = apart(p[0], p[1]); dx = (p[1][0] - p[0][0]) / far; dy = (p[1][1] - p[0][1]) / far;
        var along = (c.at[0] - p[0][0]) * dx + (c.at[1] - p[0][1]) * dy, off = Math.abs((c.at[0] - p[0][0]) * dy - (c.at[1] - p[0][1]) * dx);
        if (off > c.radius * (1 + 1e-9)) { throw new Error("the line " + swap.name + " does not reach " + (a.line ? b : a).name); }
        var half = Math.sqrt(Math.max(0, c.radius * c.radius - off * off)), reach = along + (which === 1 ? -half : half);
        return [p[0][0] + reach * dx, p[0][1] + reach * dy];
      }
      p = a.circle; q = b.circle;
      var gap = apart(p.at, q.at);
      if (gap < TINY || gap > (p.radius + q.radius) * (1 + 1e-9) || gap < Math.abs(p.radius - q.radius) * (1 - 1e-9)) { throw new Error(a.name + " and " + b.name + " do not cross"); }
      var reachTo = (p.radius * p.radius - q.radius * q.radius + gap * gap) / (2 * gap), up = Math.sqrt(Math.max(0, p.radius * p.radius - reachTo * reachTo));
      dx = (q.at[0] - p.at[0]) / gap; dy = (q.at[1] - p.at[1]) / gap;
      var side = which === 1 ? 1 : -1;
      return [p.at[0] + reachTo * dx - side * up * dy, p.at[1] + reachTo * dy + side * up * dx];
    }
    // What a shape is filled with and what is cut out of it.
    function region(text) {
      if (typeof text === "string" && /^\s*circle\s+/i.test(text)) { var c = ring(text); return { circle: [c.at[0], c.at[1], c.radius] }; }
      return { polygon: geoNames(text, "a shape to cut out", 0).map(at) };
    }
    function painted(step, part) {
      if (step.fill !== undefined && step.fill !== false) { part.fill = step.fill === true ? "tint" : String(step.fill); }
      if (step.less !== undefined) { part.less = [].concat(step.less).map(region); }
      if (step.as === "dashed") { part.dashed = true; }
      return part;
    }
    // The smaller turn from one way to another, or the larger with reflex: where it starts and how far it sweeps, anticlockwise.
    function swept(from, to, reflex) {
      var sweep = ((to - from) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      if ((sweep > Math.PI + 1e-9) !== (reflex === true)) { return { from: to, sweep: 2 * Math.PI - sweep }; }
      return { from: from, sweep: sweep };
    }
    function corner(text, what) {
      var three = geoNames(text, what, 3), a = at(three[0]), o = at(three[1]), b = at(three[2]);
      if (apart(o, a) < TINY || apart(o, b) < TINY) { throw new Error(three.join("") + " has a side with no length: two of its points are in one place"); }
      return { a: a, o: o, b: b, name: three.join("") };
    }
    var MAKES = {
      point: function (step) {
        var name = geoNames(step.point, "a point", 1)[0], l, p, c;
        if (step.at !== undefined) { return put(name, place(step.at, "at")); }
        if (step.mid !== undefined) { l = pair(step.mid, "mid"); return put(name, [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2]); }
        if (step.part !== undefined) {
          if (!Array.isArray(step.part) || step.part.length !== 2) { throw new Error("part is a line and how far along it, such as part = [\"AB\", \"1/3\"]"); }
          l = pair(step.part[0], "part"); var share = number(step.part[1], "part");
          return put(name, [l[0][0] + share * (l[1][0] - l[0][0]), l[0][1] + share * (l[1][1] - l[0][1])]);
        }
        if (step.foot !== undefined) {
          if (!Array.isArray(step.foot) || step.foot.length !== 2) { throw new Error("foot is a point and the line it drops to, such as foot = [\"C\", \"AB\"]"); }
          p = one(step.foot[0], "foot"); l = pair(step.foot[1], "foot");
          var far = apart(l[0], l[1]), t = ((p[0] - l[0][0]) * (l[1][0] - l[0][0]) + (p[1] - l[0][1]) * (l[1][1] - l[0][1])) / (far * far);
          return put(name, [l[0][0] + t * (l[1][0] - l[0][0]), l[0][1] + t * (l[1][1] - l[0][1])]);
        }
        if (step.meet !== undefined) {
          if (!Array.isArray(step.meet) || step.meet.length !== 2) { throw new Error("meet is the two things that meet there, such as meet = [\"AB\", \"CD\"] or meet = [\"AB\", \"circle O\"]"); }
          return put(name, meeting(step.meet[0], step.meet[1], step.which === undefined ? 1 : step.which));
        }
        if (step.on !== undefined) { c = ring(step.on); return put(name, toward(c.at, heading(step, c.at), c.radius)); }
        if (step.tangent !== undefined) {
          if (!Array.isArray(step.tangent) || step.tangent.length !== 2) { throw new Error("tangent is a point and the circle its tangent touches, such as tangent = [\"P\", \"O\"]"); }
          p = one(step.tangent[0], "tangent"); c = ring(step.tangent[1]);
          var out = apart(c.at, p);
          if (out < c.radius * (1 + 1e-9)) { throw new Error("no tangent runs to the circle from a point on it or inside it"); }
          return put(name, toward(c.at, way(c.at, p) + (step.which === 2 ? -1 : 1) * Math.acos(c.radius / out), c.radius));
        }
        if (step.from !== undefined) {
          p = one(step.from, "from");
          if (step.far === undefined) { throw new Error("a point set off from another says how far: far = 5, or far = \"AB\" for as far as from A to B"); }
          return put(name, toward(p, heading(step, p), long(step.far, "far")));
        }
        throw new Error("a point says where it is: at = [0, 0]; from another point, with far and the way; or mid, part, foot, meet, on or tangent");
      },
      triangle: function (step) {
        var names = geoNames(step.triangle, "a triangle", 3), A = step.at === undefined ? [0, 0] : place(step.at, "at");
        var turn = step.turn === undefined ? 0 : degrees(step.turn, "turn"), flip = step.flip === true ? -1 : 1, ab, ac, angle;
        if (Array.isArray(step.sides) && step.sides.length === 3 && step.angle === undefined) {
          ab = long(step.sides[0], "a side"); ac = long(step.sides[2], "a side");
          var bc = long(step.sides[1], "a side"), most = Math.max(ab, bc, ac);
          if (ab + bc + ac - most <= most * (1 + 1e-9)) { throw new Error("no triangle has sides " + step.sides.join(", ") + ": the two shorter together are no longer than the longest"); }
          angle = Math.acos((ab * ab + ac * ac - bc * bc) / (2 * ab * ac));
        } else if (Array.isArray(step.sides) && step.sides.length === 2 && step.angle !== undefined) {
          ab = long(step.sides[0], "a side"); ac = long(step.sides[1], "a side"); angle = degrees(step.angle, "angle");
          if (!(angle > 0 && angle < Math.PI)) { throw new Error("the angle of a triangle is above 0° and below 180°"); }
        } else if (step.side !== undefined && Array.isArray(step.angles) && step.angles.length === 2) {
          ab = long(step.side, "side"); angle = degrees(step.angles[0], "an angle");
          var other = degrees(step.angles[1], "an angle");
          if (!(angle > 0 && other > 0 && angle + other < Math.PI * (1 - 1e-9))) { throw new Error("no triangle has the angles " + step.angles.join("° and ") + "°: two angles of a triangle are each above 0° and add up to less than 180°"); }
          ac = ab * Math.sin(other) / Math.sin(Math.PI - angle - other);
        } else {
          throw new Error("a triangle ABC is given by its three sides, sides = [3, 4, 5] for AB, BC and CA; by two sides and the angle between them, " +
            "sides = [3, 4] with angle = 90 for AB, AC and the angle at A; or by a side and the angles at its ends, side = 6 with angles = [40, 75] for AB and the angles at A and B");
        }
        var B = toward(A, turn, ab), C = toward(A, turn + flip * angle, ac);
        put(names[0], A); put(names[1], B); put(names[2], C);
        parts.push(painted(step, { kind: "outline", corners: [A, B, C], names: names }));
      },
      regular: function (step) {
        var names = geoNames(step.regular, "a regular polygon", 0), n = names.length, centre = step.at === undefined ? [0, 0] : place(step.at, "at"), radius;
        if (n > 12) { throw new Error("a regular polygon has 3 to 12 corners"); }
        if (step.side !== undefined && step.radius === undefined) { radius = long(step.side, "side") / (2 * Math.sin(Math.PI / n)); }
        else if (step.radius !== undefined && step.side === undefined) { radius = long(step.radius, "radius"); }
        else { throw new Error("a regular polygon is given by its side or by its radius, how far its corners are from its middle: side = 2 or radius = 3"); }
        // Its first side lies level at the bottom, and the corners go round anticlockwise.
        var start = -Math.PI / 2 - Math.PI / n + (step.turn === undefined ? 0 : degrees(step.turn, "turn"));
        var corners = names.map(function (name, k) { var p = toward(centre, start + 2 * Math.PI * k / n, radius); put(name, p); return p; });
        parts.push(painted(step, { kind: "outline", corners: corners, names: names }));
      },
      polygon: function (step) {
        var names = geoNames(step.polygon, "a polygon", 0);
        if (names.length > 12) { throw new Error("a polygon has 3 to 12 corners"); }
        if (step.at !== undefined) {
          if (!Array.isArray(step.at) || step.at.length !== names.length) { throw new Error("at gives a place for each corner in turn, such as at = [[0, 0], [6, 0], [6, 4], [0, 4]] for \"ABCD\""); }
          names.forEach(function (name, k) { put(name, place(step.at[k], "at")); });
        }
        var corners = names.map(at), area = 0;
        corners.forEach(function (a, k) { var b = corners[(k + 1) % corners.length]; area += a[0] * b[1] - b[0] * a[1]; });
        if (Math.abs(area) < TINY) { throw new Error("the polygon " + names.join("") + " encloses nothing: its corners lie on one line"); }
        parts.push(painted(step, { kind: "outline", corners: corners, names: names }));
      },
      segment: function (step) {
        var l = pair(step.segment, "a segment"), part = { kind: "segment", a: l[0], b: l[1], name: l[2], label: step.label };
        if (step.as === "dashed") { part.dashed = true; }
        ["ticks", "arrows"].forEach(function (mark) {
          if (step[mark] === undefined) { return; }
          if ([1, 2, 3].indexOf(step[mark]) < 0) { throw new Error(mark + " is 1, 2 or 3: how many " + (mark === "ticks" ? "small strokes mark the segment as equal to another" : "arrowheads mark it as parallel to another")); }
          part[mark] = step[mark];
        });
        parts.push(part);
      },
      ray: function (step) { var l = pair(step.ray, "a ray"); parts.push({ kind: "ray", a: l[0], b: l[1], name: l[2], label: step.label, dashed: step.as === "dashed" }); },
      line: function (step) { var l = pair(step.line, "a line"); parts.push({ kind: "line", a: l[0], b: l[1], name: l[2], label: step.label, dashed: step.as === "dashed" }); },
      circle: function (step) {
        var name = geoNames(step.circle, "the centre of a circle", 1)[0], called = step.name === undefined ? name : String(step.name).trim().replace(/'/g, "′"), radius;
        if (!has(points, name)) { put(name, step.at === undefined ? [0, 0] : place(step.at, "at")); }
        else if (step.at !== undefined) { throw new Error("the point " + name + " is made already, so the circle takes no at"); }
        if (step.radius !== undefined && step.through === undefined) { radius = long(step.radius, "radius"); }
        else if (step.through !== undefined && step.radius === undefined) {
          radius = apart(points[name], one(step.through, "through"));
          if (radius < TINY) { throw new Error("a circle goes through a point that is not its centre"); }
        } else { throw new Error("a circle is given by its radius or by a point it goes through: radius = 5 or through = \"A\""); }
        if (!called || has(circles, called)) { throw new Error("two circles are both called " + called + ": give one a name of its own, such as name = \"inner\""); }
        circles[called] = { at: points[name], radius: radius };
        // A circle to build with, as a compass is set to a radius, is not drawn: as = "hidden".
        if (step.as !== "hidden") { parts.push(painted(step, { kind: "circle", at: points[name], radius: radius, centre: name })); }
      },
      arc: function (step) {
        var names = typeof step.arc === "string" ? step.arc.replace(/\s+/g, "").match(GEO_POINT) || [] : [], part;
        if (names.length === 1 && step.through !== undefined) {
          // The mark a compass leaves: a short arc about a point, through another.
          var o = one(step.arc, "an arc"), p = one(step.through, "through"), wide = step.wide === undefined ? 40 * TURN : degrees(step.wide, "wide");
          if (apart(o, p) < TINY) { throw new Error("an arc goes through a point that is not its centre"); }
          if (!(wide > 0 && wide <= 2 * Math.PI)) { throw new Error("wide is how many degrees the arc sweeps, above 0 and up to 360"); }
          part = { kind: "arc", at: o, radius: apart(o, p), from: way(o, p) - wide / 2, sweep: wide, compass: true };
        } else {
          var c = corner(step.arc, "an arc"), turn = swept(way(c.o, c.a), way(c.o, c.b), step.reflex);
          part = { kind: "arc", at: c.o, radius: apart(c.o, c.a), from: turn.from, sweep: turn.sweep, name: c.name };
        }
        if (step.as === "dashed") { part.dashed = true; }
        parts.push(part);
      },
      sector: function (step) {
        var c = corner(step.sector, "a sector"), turn = swept(way(c.o, c.a), way(c.o, c.b), step.reflex);
        parts.push(painted(step, { kind: "sector", at: c.o, radius: apart(c.o, c.a), from: turn.from, sweep: turn.sweep, name: c.name }));
      },
      angle: function (step) {
        var c = corner(step.angle, "an angle"), turn = swept(way(c.o, c.a), way(c.o, c.b), step.reflex), arcs = step.arcs === undefined ? 1 : step.arcs;
        if ([1, 2, 3].indexOf(arcs) < 0) { throw new Error("arcs is 1, 2 or 3: how many arcs mark the angle, the same number on angles that are equal"); }
        // An angle known by a number or a letter, name = "1", has it written in it: a name, not a size.
        parts.push({ kind: "angle", at: c.o, from: turn.from, sweep: turn.sweep, label: step.name !== undefined ? String(step.name) : step.label, named: step.name !== undefined, arcs: arcs, name: c.name });
      },
      right: function (step) {
        var c = corner(step.right, "a right angle"), turn = swept(way(c.o, c.a), way(c.o, c.b), false);
        if (!sketch && Math.abs(turn.sweep - Math.PI / 2) > 0.3 * TURN) { throw new Error("the angle " + c.name + " is drawn at " + trimmed(turn.sweep / TURN) + "°, so it does not take the mark of a right angle"); }
        parts.push({ kind: "right", at: c.o, from: turn.from, sweep: turn.sweep, name: c.name });
      },
      dot: function (step) {
        var names = typeof step.dot === "string" ? step.dot.replace(/\s+/g, "").match(GEO_POINT) || [] : [];
        if (!names.length || names.join("") !== String(step.dot).replace(/\s+/g, "")) { throw new Error("dot names the points to draw as dots, such as dot = \"A\" or dot = \"ABC\""); }
        names.forEach(function (name) { parts.push({ kind: "dot", at: at(name.replace(/'/g, "′")) }); });
      },
      text: function (step) {
        if (step.at === undefined) { throw new Error("text says where it goes: at = \"M\" for a point, or at = [3, 2]"); }
        parts.push({ kind: "text", at: place(step.at, "at"), label: step.text });
      }
    };
    steps.forEach(function (step, n) {
      // A triangle given by two sides takes the angle between them, which is a setting of it and no step of its own.
      var kinds = step && typeof step === "object" ? GEO_KINDS.filter(function (kind) { return has(step, kind) && !(kind === "angle" && has(step, "triangle")); }) : [];
      try {
        if (kinds.length !== 1) { throw new Error("it says what it is with one of: " + GEO_KINDS.join(", ")); }
        MAKES[kinds[0]](step);
      } catch (error) { notes.push("step " + (n + 1) + " of the diagram: " + error.message + "."); }
    });
    // What the marks say of the drawing has to be so. Segments with the same ticks are as long as each other, and
    // those with the same arrowheads are parallel.
    function grouped(mark) {
      var groups = {};
      parts.forEach(function (part) { if (part.kind === "segment" && part[mark]) { (groups[part[mark]] = groups[part[mark]] || []).push(part); } });
      return Object.keys(groups).map(function (count) { return groups[count]; });
    }
    (sketch ? [] : grouped("ticks")).forEach(function (group) {
      var first = group[0], long1 = apart(first.a, first.b);
      group.slice(1).some(function (other) {
        var long2 = apart(other.a, other.b);
        if (Math.abs(long1 - long2) <= 0.005 * Math.max(long1, long2)) { return false; }
        notes.push(first.name + " and " + other.name + " carry the same ticks, which say they are equal, and " + first.name + " is drawn " + trimmed(long1) + " long and " + other.name + " " + trimmed(long2) + ".");
        return true;
      });
    });
    (sketch ? [] : grouped("arrows")).forEach(function (group) {
      var first = group[0];
      group.slice(1).some(function (other) {
        var between = Math.abs(Math.sin(way(first.a, first.b) - way(other.a, other.b)));
        if (between <= Math.sin(0.3 * TURN)) { return false; }
        notes.push(first.name + " and " + other.name + " carry the same arrowheads, which say they are parallel, and they are drawn " + trimmed(Math.asin(between) / TURN) + "° apart.");
        return true;
      });
    });
    // A number written on the drawing is the number drawn. An angle labelled 110° is drawn at 110°, and lengths are
    // all to one scale: a side labelled 24 is 3 times as long as one labelled 8.
    if (!sketch) {
      var lengths = [];
      parts.forEach(function (part) {
        var said = part.label === undefined ? null : geoLabelled(part.label);
        if (!said) { return; }
        if (part.kind === "angle" && !part.named && (said.degrees || said.bare) && Math.abs(said.at - part.sweep / TURN) > 0.5) {
          notes.push("the angle " + part.name + " is labelled " + trimmed(said.at) + "° and drawn at " + trimmed(part.sweep / TURN) + "°. The kit draws what the steps build, so build the angle the label names, or say to_scale = false for a sketch.");
        }
        if (part.kind === "segment" && !said.degrees && said.at > 0) { lengths.push({ name: part.name, said: said.at, drawn: apart(part.a, part.b) }); }
      });
      lengths.slice(1).some(function (other) {
        var first = lengths[0], ratio = (other.said / first.said) / (other.drawn / first.drawn);
        if (Math.abs(ratio - 1) <= 0.01) { return false; }
        notes.push(first.name + " is labelled " + trimmed(first.said) + " and " + other.name + " " + trimmed(other.said) + ", and " + other.name + " is drawn " + trimmed(other.drawn / first.drawn) +
          " times as long as " + first.name + ", not " + trimmed(other.said / first.said) + " times. The kit draws what the steps build, so build the lengths the labels name, or say to_scale = false for a sketch.");
        return true;
      });
    }
    return { points: points, circles: circles, parts: parts, notes: notes };
  }

  // ---- What a picture draws from an expression has to be there to draw ----
  // Every expression of a picture is read here the way the page reads it to draw. One that cannot be read, or a
  // curve none of which lies on its plane, would be drawn as nothing at all: here it is a note, so a pack with one
  // is not handed out. who: the picture, as a note names it.
  function plotNotes(figure, who) {
    var notes = [];
    if (!figure || typeof figure !== "object") { return notes; }
    // A picture that holds others: the things to pick from, and the two rows to match.
    [].concat(Array.isArray(figure.pick) ? figure.pick : [], Array.isArray(figure.match) ? [].concat.apply([], figure.match.filter(Array.isArray)) : []).forEach(function (inner) {
      plotNotes(inner, who).forEach(function (note) { if (notes.indexOf(note) < 0) { notes.push(note); } });
    });
    // A diagram is built step by step, and a step that cannot be built is a note. So is a mark or a label the
    // drawing contradicts.
    if (Array.isArray(figure.geometry)) { geometryOf(figure).notes.forEach(function (note) { notes.push(who + ": " + note); }); }
    // A solid of slices stands on the region between two graphs, which have to be there to draw.
    if (figure.solid === "slices" && Array.isArray(figure.between)) {
      figure.between.forEach(function (one) {
        try { plotOf(String(one), ["x"], PLOT_LEAD.x); }
        catch (error) { notes.push(who + " draws a solid from " + JSON.stringify(String(one)) + ", and " + (/[.]$/.test(error.message) ? error.message : error.message + ".")); }
      });
    }
    // A chart of jobs is set out from the jobs, and jobs that cannot be set out are a note.
    if (Array.isArray(figure.gantt)) { ganttOf(figure).notes.forEach(function (note) { notes.push(who + ": " + note); }); }
    // A diagram of structure is set out from its roads, sets, branches, pairs, rules or bricks, and what cannot be
    // set out, or does not agree with itself, is a note.
    var structure = Array.isArray(figure.network) ? networkOf(figure).notes : Array.isArray(figure.venn) ? vennOf(figure).notes :
      Array.isArray(figure.tree) ? treeOf(figure).notes : figure.factor_tree !== undefined ? factorTreeOf(figure).notes :
      Array.isArray(figure.mapping) ? mappingOf(figure).notes : Array.isArray(figure.machine) ? machineOf(figure).notes :
      typeof figure.circuit === "string" ? circuitOf(figure).notes : Array.isArray(figure.number_pyramid) ? pyramidNotes(figure) :
      figure.algebra_tiles !== undefined ? algebraTilesOf(figure).notes : figure.area_model !== undefined ? areaModelOf(figure).notes : [];
    structure.forEach(function (note) { notes.push(who + ": " + note); });
    // Tiles are set side by side, and unless they are said to lie apart they make one shape with no gap in it.
    if (Array.isArray(figure.tiles)) { tilesOf(figure).notes.forEach(function (note) { notes.push(who + ": " + note); }); }
    // A ring on a pattern is where the kit finds it: a pattern ringed for its unit repeats, and one ringed for its
    // mistake has one thing that breaks it.
    if (Array.isArray(figure.pattern) && (figure.ring === "unit" || figure.ring === "mistake")) {
      var marks = patternMarks(figure);
      if (figure.ring === "unit" && !marks.period) { notes.push(who + " rings the part of the pattern that repeats, and this pattern does not repeat: a part that repeats shows at least twice."); }
      if (figure.ring === "mistake" && marks.mistake === null) { notes.push(who + " rings the thing that breaks the pattern, and " + (marks.period ? "this pattern repeats with nothing out of place." : "no one thing breaks it.")); }
    }
    // A shape whose lines of symmetry are drawn is a polygon the kit can work them out for.
    if (figure.shape !== undefined && figure.symmetry === true && typeof figure.shape !== "string") {
      try { shapeLines(figure); } catch (error) { notes.push(who + ": " + error.message); }
    }
    function quoted(text) { return "\"" + String(text) + "\""; }
    function ended(text) { return /[.]$/.test(text) ? text : text + "."; }
    function read(what, text, work) {
      try { return work(); }
      catch (error) { notes.push(who + " draws " + what + " from " + quoted(text) + ", and " + ended(error.message)); return null; }
    }
    function numberOf(name, value, left) {
      if (value === undefined || value === null) { return left; }
      try { return plotNumber(value).at; }
      catch (error) { notes.push(who + " has " + name + " = " + quoted(value) + ", and " + ended(error.message)); return null; }
    }
    var theta = "\\theta";
    function polarOf(curve) { return read("a polar curve", curve.r, function () { return plotOf(String(curve.r), [theta], PLOT_LEAD[theta]); }); }
    function turnOf(curve) {
      var turn = Array.isArray(curve.theta) ? curve.theta : [0, "2π"];
      return [numberOf("theta", turn[0], 0), numberOf("theta", turn[1], 2 * Math.PI)];
    }
    if (Array.isArray(figure.plane) && figure.plane.length === 2) {
      var ends;
      try { ends = figure.plane.map(function (span) { return [plotNumber(span[0]).at, plotNumber(span[1]).at]; }); } catch (error) { return notes; }
      var plane = "the plane, which runs from " + figure.plane[0][0] + " to " + figure.plane[0][1] + " across and from " + figure.plane[1][0] + " to " + figure.plane[1][1] + " up";
      var on = function (x, y) { return x >= ends[0][0] - 1e-9 && x <= ends[0][1] + 1e-9 && y >= ends[1][0] - 1e-9 && y <= ends[1][1] + 1e-9; };
      var some = function (at, from, to) {
        for (var k = 0; k <= 720; k++) { var p = at(from + (to - from) * k / 720); if (on(p[0], p[1])) { return true; } }
        return false;
      };
      var none = function (what, text) { notes.push(who + " draws " + what + " from " + quoted(text) + ", and none of it lies on " + plane + "."); };
      (Array.isArray(figure.curves) ? figure.curves : []).forEach(function (curve) {
        if (!curve || typeof curve !== "object") { return; }
        var from = numberOf("from", curve.from, ends[0][0]), to = numberOf("to", curve.to, ends[0][1]);
        if (curve.fn !== undefined) {
          var f = read("a curve", curve.fn, function () { return plotOf(String(curve.fn), ["x"], PLOT_LEAD.x); });
          var low = from === null ? null : Math.max(from, ends[0][0]), high = to === null ? null : Math.min(to, ends[0][1]);
          if (f && low !== null && high !== null && (low > high || !some(function (x) { return [x, f(x)]; }, low, high))) { none("a curve", curve.fn); }
        }
        if (curve.relation !== undefined) {
          var sides = read("a curve", curve.relation, function () { return plotSides(String(curve.relation)); });
          if (sides && (sides.length !== 1 || sides[0].sign !== "=")) {
            notes.push(who + " draws a curve from " + quoted(curve.relation) + ", and a relation is one equation in x and y, as x^2 + y^2 = 9 is. A region is shaded with shade, as { where = [\"y <= 2x + 1\"] } is.");
          } else if (sides && !plotCrossings(sides[0].gap, ends, 1).length) { none("a curve", curve.relation); }
        }
        if (curve.x !== undefined) {
          var xt = read("a path", curve.x, function () { return plotOf(String(curve.x), ["t"], /^\s*x(?:\s*\(\s*t\s*\))?\s*=/); });
          var yt = read("a path", curve.y, function () { return plotOf(String(curve.y), ["t"], /^\s*y(?:\s*\(\s*t\s*\))?\s*=/); });
          var span = Array.isArray(curve.t) ? [numberOf("t", curve.t[0], null), numberOf("t", curve.t[1], null)] : [null, null];
          if (xt && yt && span[0] !== null && span[1] !== null && !some(function (t) { return [xt(t), yt(t)]; }, span[0], span[1])) { none("a path", "x = " + curve.x + ", y = " + curve.y); }
        }
        if (curve.r !== undefined) {
          var rt = polarOf(curve), turn = turnOf(curve);
          if (rt && turn[0] !== null && turn[1] !== null && !some(function (angle) { var far = rt(angle); return [far * Math.cos(angle), far * Math.sin(angle)]; }, turn[0], turn[1])) { none("a polar curve", curve.r); }
        }
      });
      (Array.isArray(figure.shade) ? figure.shade : []).forEach(function (region) {
        if (!region || typeof region !== "object") { return; }
        if (Array.isArray(region.where)) {
          var holds = read("a shaded region", region.where.join(", "), function () { return plotHolds(region.where); });
          if (holds && !plotGrid(ends, 61, function (x, y) { return holds(x, y); })) {
            notes.push(who + " shades where " + listed(region.where.map(String), "and") + ", and that is nowhere on " + plane + ".");
          }
        }
        if (Array.isArray(region.between)) {
          region.between.forEach(function (one) { read("the edge of a shaded region", one, function () { return plotOf(String(one), ["x"], PLOT_LEAD.x); }); });
          numberOf("from", region.from, 0); numberOf("to", region.to, 0);
        }
      });
      if (figure.rectangles && typeof figure.rectangles === "object") {
        read("rectangles", figure.rectangles.fn, function () { return plotOf(String(figure.rectangles.fn), ["x"], PLOT_LEAD.x); });
      }
      // What is shaded turns about a line. A slice across that line, and a strip along it, stand where something
      // is shaded: one that stands clear of the region would be left out of the picture without a word.
      var about = /^\s*(?:([xy])-axis|([xy])\s*=\s*(.+?))\s*$/.exec(typeof figure.revolve === "string" ? figure.revolve : "");
      if (about && (figure.slice !== undefined || figure.shell !== undefined)) {
        var level = about[1] ? about[1] === "x" : about[2] === "y", shaded = [];
        (Array.isArray(figure.shade) ? figure.shade : []).forEach(function (region) {
          if (!region || typeof region !== "object") { return; }
          try {
            if (Array.isArray(region.where)) { shaded.push(plotHolds(region.where)); return; }
            if (!Array.isArray(region.between)) { return; }
            var one = plotOf(String(region.between[0]), ["x"], PLOT_LEAD.x), other = plotOf(String(region.between[1]), ["x"], PLOT_LEAD.x);
            var from = region.from === undefined ? ends[0][0] : Math.max(ends[0][0], plotNumber(region.from).at), to = region.to === undefined ? ends[0][1] : Math.min(ends[0][1], plotNumber(region.to).at);
            var closed = region.from === undefined && region.to === undefined ? plotClosed(one, other, ends[0][0], ends[0][1]) : null;
            if (closed) { from = closed[0]; to = closed[1]; }
            shaded.push(function (x, y) { var a = one(x), b = other(x); return x >= from - 1e-9 && x <= to + 1e-9 && y >= Math.min(a, b) - 1e-9 && y <= Math.max(a, b) + 1e-9; });
          } catch (error) { /* an edge that cannot be read is a note already */ }
        });
        ["slice", "shell"].forEach(function (name) {
          if (figure[name] === undefined || !shaded.length) { return; }
          var place = numberOf(name, figure[name], null), upright = (name === "slice") === level, found = false;
          if (place === null) { return; }
          for (var k = 0; k <= 480 && !found; k++) {
            var x = upright ? place : ends[0][0] + (ends[0][1] - ends[0][0]) * k / 480, y = upright ? ends[1][0] + (ends[1][1] - ends[1][0]) * k / 480 : place;
            found = shaded.some(function (holds) { try { return holds(x, y) === true; } catch (error) { return false; } });
          }
          if (!found) {
            notes.push(who + " has " + name + " = " + figure[name] + ", and nothing that is shaded lies there. " + (name === "slice"
              ? "A slice stands across the line the region turns about, at a place along it where the region is."
              : "A strip lies along the line the region turns about, as far from it as some of the region is."));
          }
        });
      }
      if (figure.slope_field !== undefined) {
        read("a slope field", figure.slope_field, function () { return plotOf(String(figure.slope_field), ["x", "y"], PLOT_LEAD.slope); });
      }
    }
    if (figure.polar !== undefined) {
      (Array.isArray(figure.curves) ? figure.curves : []).forEach(function (curve) {
        if (!curve || typeof curve !== "object" || curve.r === undefined) { return; }
        var rt = polarOf(curve), turn = turnOf(curve), far, shown = false;
        try { far = plotNumber(figure.polar).at; } catch (error) { return; }
        for (var k = 0; rt && turn[0] !== null && turn[1] !== null && k <= 720 && !shown; k++) { shown = Math.abs(rt(turn[0] + (turn[1] - turn[0]) * k / 720)) <= far + 1e-9; }
        if (rt && turn[0] !== null && turn[1] !== null && !shown) {
          notes.push(who + " draws a polar curve from " + quoted(curve.r) + ", and none of it lies on the grid, which reaches " + figure.polar + ".");
        }
      });
    }
    if (figure.sign_chart !== undefined) {
      var chart = read("a sign chart", figure.sign_chart, function () {
        return plotSigns(String(figure.sign_chart), [].concat(figure.at === undefined ? [] : figure.at), figure.from, figure.to);
      });
      if (chart && chart.trouble) {
        notes.push(who + " charts the sign of " + quoted(figure.sign_chart) + ", and " + chart.trouble + ". A sign chart is cut at every number where the expression is zero or has no value: list them all in at.");
      }
    }
    return notes;
  }
  // Whether every one of a list of inequalities holds at (x, y), as holds(x, y). Each may be a chain: 0 <= x <= 6.
  function plotHolds(list) {
    var all = [].concat.apply([], list.map(function (one) { return plotSides(String(one)); }));
    return function (x, y) {
      return all.every(function (link) {
        var gap = link.gap(x, y);
        return link.sign === "=" ? gap === 0 : link.sign === "<" ? gap < 0 : link.sign === ">" ? gap > 0 : link.sign === "≤" ? gap <= 0 : gap >= 0;
      });
    };
  }
  // The stretch two graphs close a region over: from the first place they cross between low and high to the
  // last, as [from, to]. Graphs that cross once or never close nothing in, and that is null.
  function plotClosed(above, below, low, high) {
    var crossed = [], before = null, last = null;
    for (var n = 0; n <= 240; n++) {
      var here = low + (high - low) * n / 240, gap = above(here) - below(here);
      if (!isFinite(gap)) { before = null; continue; }
      if (gap === 0) { crossed.push(here); before = null; continue; }
      if (before !== null && (before < 0) !== (gap < 0)) {
        var lo = last, hi = here, sign = before;
        for (var turn = 0; turn < 50; turn++) {
          var mid = (lo + hi) / 2, there = above(mid) - below(mid);
          if ((there < 0) === (sign < 0)) { lo = mid; } else { hi = mid; }
        }
        // Where one graph jumps past the other, as 1/x does past 0, the two do not meet.
        if (Math.abs(above(lo) - below(lo)) < 1e-6 * (1 + Math.abs(above(lo)))) { crossed.push(lo); }
      }
      before = gap; last = here;
    }
    return crossed.length > 1 ? [crossed[0], crossed[crossed.length - 1]] : null;
  }
  // Whether something is so at any of count by count places spread over a plane, none of them on a line of its grid.
  function plotGrid(ends, count, so) {
    for (var i = 0; i < count; i++) {
      for (var j = 0; j < count; j++) {
        if (so(ends[0][0] + (ends[0][1] - ends[0][0]) * (i + 0.4142) / count, ends[1][0] + (ends[1][1] - ends[1][0]) * (j + 0.3183) / count)) { return true; }
      }
    }
    return false;
  }
  // Where the curve gap(x, y) = 0 crosses lines drawn across and up a plane: enough places to know the curve by.
  // A change of sign across a place with no value, as 1/x has at 0, is not a crossing. most: stop at that many.
  function plotCrossings(gap, ends, most) {
    var found = [], lines = 23, steps = 120;
    for (var way = 0; way < 2 && !(most && found.length >= most); way++) {
      for (var n = 0; n < lines && !(most && found.length >= most); n++) {
        var fixed = ends[1 - way][0] + (ends[1 - way][1] - ends[1 - way][0]) * (n + 0.5) / lines;
        var at = function (s) { return way ? gap(fixed, s) : gap(s, fixed); };
        var before = null, was = NaN;
        for (var k = 0; k <= steps; k++) {
          var s = ends[way][0] + (ends[way][1] - ends[way][0]) * k / steps, value = at(s);
          if (value === 0) { found.push(way ? [fixed, s] : [s, fixed]); }
          else if (before !== null && isFinite(was) && isFinite(value) && was * value < 0) {
            var low = before, high = s, a = was, b = value;
            for (var turn = 0; turn < 48; turn++) {
              var mid = (low + high) / 2, m = at(mid);
              if (!isFinite(m)) { a = NaN; break; }
              if (m === 0) { low = high = mid; break; }
              if (a * m < 0) { high = mid; b = m; } else { low = mid; a = m; }
            }
            // The two sides of a crossing come together; the two sides of a break do not.
            if (isFinite(a) && Math.abs(at((low + high) / 2)) <= Math.max(Math.abs(was), Math.abs(value))) { found.push(way ? [fixed, (low + high) / 2] : [(low + high) / 2, fixed]); }
          }
          before = s; was = value;
          if (most && found.length >= most) { break; }
        }
      }
    }
    return found;
  }
  // Whether the curve gap(x, y) = 0 passes through a place: its sign changes a hair to either side, or it is zero there.
  function plotThrough(gap, place, ends) {
    var here = gap(place[0], place[1]);
    if (here === 0) { return true; }
    return [[1, 0], [0, 1], [1, 1], [1, -1]].some(function (way) {
      var dx = way[0] * (ends[0][1] - ends[0][0]) * 1e-5, dy = way[1] * (ends[1][1] - ends[1][0]) * 1e-5;
      var a = gap(place[0] - dx, place[1] - dy), b = gap(place[0] + dx, place[1] + dy);
      return isFinite(a) && isFinite(b) && (a * b <= 0) && Math.abs(here) <= Math.max(Math.abs(a), Math.abs(b));
    });
  }
  // What a stated answer says about x and y, as gap(x, y), zero where it holds: "y = 2x + 1", "f(x) = x^2 - 4",
  // "x^2 + y^2 = 25", or an expression in x alone, which is what y is. null where the answer is none of these.
  function plotStated(text) {
    var written = plainMarks(plotText(String(text)));
    try {
      if (PLOT_LEAD.x.test(written) || written.indexOf("=") < 0) {
        var rest = written.replace(PLOT_LEAD.x, ""), tree = readMath(rest);
        if (!PLOT_LEAD.x.test(written) && !has(lettersIn(tree, {}), "x")) { return null; }
        var f = plotOf(rest, ["x"]);
        return { fn: f, gap: function (x, y) { return y - f(x); } };
      }
      var sides = plotSides(written);
      return sides.length === 1 && sides[0].sign === "=" ? { gap: sides[0].gap } : null;
    } catch (error) { return null; }
  }
  // The graph the key draws from an expression is the answer's. Where the answer is a function, an equation in x
  // and y or an inequality, what the key adds to the plane is compared with it, place by place.
  // Returns the notes, and takes what it compared out of seen.
  function plotTies(problem, key, sheet, out) {
    var stated = typeof problem.answer === "string" ? problem.answer : null, ends;
    if (stated === null) { return; }
    try { ends = key.plane.map(function (span) { return [plotNumber(span[0]).at, plotNumber(span[1]).at]; }); } catch (error) { return; }
    var curves = addedTo(sheet.curves, key.curves).filter(function (curve) { return curve && typeof curve === "object" && (curve.fn !== undefined || curve.relation !== undefined); });
    var answer = plotStated(stated), show = " The key's picture has to show the answer: write \"{}\" for the expression and the key draws the answer itself.";
    if (answer && curves.length === 1) {
      var curve = curves[0], off = null, k;
      try {
        if (curve.fn !== undefined) {
          var f = plotOf(String(curve.fn), ["x"], PLOT_LEAD.x);
          for (k = 0; k < 48 && off === null; k++) {
            var x = ends[0][0] + (ends[0][1] - ends[0][0]) * (k + 0.4142) / 48, y = f(x);
            if (!isFinite(y)) { if (answer.fn && isFinite(answer.fn(x))) { off = [x, answer.fn(x)]; } continue; }
            var gap = answer.gap(x, y), size = Math.abs(answer.gap(x, y + 1)) + Math.abs(answer.gap(x, y - 1)) + 1;
            if (!(Math.abs(gap) <= 1e-6 * size)) { off = [x, y]; }
          }
        } else {
          var mine = plotSides(String(curve.relation))[0].gap, theirs = answer.gap;
          var drawn = plotCrossings(mine, ends), wanted = plotCrossings(theirs, ends);
          if (drawn.length && wanted.length) {
            drawn.some(function (place) { if (!plotThrough(theirs, place, ends)) { off = place; } return off; });
            wanted.some(function (place) { if (!off && !plotThrough(mine, place, ends)) { off = place; } return off; });
          }
        }
        out.seen = without(out.seen, "curves", curve);
      } catch (error) { off = null; }
      if (off) {
        out.notes.push("key_figure draws the curve " + (curve.fn !== undefined ? "y = " + curve.fn : curve.relation) + ", and the answer is " + stated + ": the two differ near (" +
          Math.round(off[0] * 100) / 100 + ", " + Math.round(off[1] * 100) / 100 + ")." + show);
      }
    }
    // A region the key shades is where the answer's inequalities hold.
    var regions = addedTo(sheet.shade, key.shade).filter(function (region) { return region && typeof region === "object" && Array.isArray(region.where); });
    if (regions.length === 1 && /[<>≤≥]/.test(plainMarks(stated))) {
      var apart = null;
      try {
        var shaded = plotHolds(regions[0].where), asked = plotHolds(stated.split(/\s*(?:,|;|\band\b)\s*/).filter(Boolean));
        plotGrid(ends, 37, function (px, py) { if (shaded(px, py) !== asked(px, py)) { apart = [px, py]; } return apart; });
        out.seen = without(out.seen, "shade", regions[0]);
      } catch (error) { apart = null; }
      if (apart) {
        out.notes.push("key_figure shades where " + listed(regions[0].where.map(String), "and") + ", and the answer is " + stated + ": the two differ at (" +
          Math.round(apart[0] * 100) / 100 + ", " + Math.round(apart[1] * 100) / 100 + ")." + show);
      }
    }
  }

  // The diagrams whose key is read with the answer written where "{}" stands, and that figure: a "{}" that no
  // answer fills is a place left open.
  var HOLDS_ANSWER = ["machine", "number_pyramid", "tree", "circuit"];
  function withAnswer(figure, answer) {
    return (function walk(value) {
      if (typeof value === "string") { return value.indexOf("{}") < 0 ? value : typeof answer === "string" ? value.split("{}").join(answer) : "?"; }
      if (Array.isArray(value)) { return value.map(walk); }
      if (value && typeof value === "object") {
        var out = {};
        Object.keys(value).forEach(function (key) { out[key] = walk(value[key]); });
        return out;
      }
      return value;
    })(figure);
  }

  // What a picture says has to hold together: the parts of a strip make its total, three sides make a triangle, a
  // right angle is marked where the sides meet at one, and an angle is labelled with the size it is drawn at.
  function pictureNotes(problem) {
    var notes = [], doubts = [];
    [["The worksheet's picture", problem.figure], ["key_figure", problem.key_figure]].forEach(function (pair) {
      var figure = pair[1] && typeof pair[1] === "object" ? fillFigure(pair[1], { given: problem.given }) : null;
      if (!figure) { return; }
      // On the key, a label of a diagram that holds the answer is read with the answer in it: the angle the key
      // labels with the answer is drawn at the answer.
      if (pair[0] === "key_figure" && Array.isArray(figure.geometry) && typeof problem.answer === "string") {
        figure = Object.assign({}, figure, { geometry: figure.geometry.map(function (step) {
          return step && typeof step.label === "string" && step.label.indexOf("{}") >= 0 ? Object.assign({}, step, { label: step.label.split("{}").join(problem.answer) }) : step;
        }) });
      }
      // So is a diagram of structure: the brick the key fills in is a brick of its pyramid, the number it writes by
      // a machine is what the rules give, and the chance it writes on a branch adds up with the others to 1.
      if (pair[0] === "key_figure" && HOLDS_ANSWER.some(function (kind) { return has(figure, kind); })) { figure = withAnswer(figure, problem.answer); }
      plotNotes(figure, pair[0]).forEach(function (note) { if (notes.indexOf(note) < 0) { notes.push(note); } });
      function one(text) { var found = typeof text === "string" || typeof text === "number" ? numbersOn(text) : []; return found.length === 1 && !/[?{]/.test(String(text)) ? found[0].value : null; }
      [].concat(Array.isArray(figure.strip) ? figure.strip : []).forEach(function (strip) {
        if (!strip || !Array.isArray(strip.parts)) { return; }
        var parts = strip.parts.map(function (part) { return Array.isArray(part) ? one(part[1]) : null; });
        var totals = strip.total && typeof strip.total === "object" ? Object.keys(strip.total).map(function (l) { return strip.total[l]; }) : [strip.total];
        if (parts.length < 2 || parts.some(function (part) { return !part; })) { return; }
        var sum = parts.reduce(function (a, b) { return a.add(b); }, F(0));
        totals.forEach(function (label) {
          var total = one(label);
          if (total && !total.eq(sum)) {
            var line = pair[0] + " has a strip whose parts are labelled " + listed(parts.map(function (part) { return show(part); })) + ", which make " + show(sum) + ", under a total of " + show(total) + ".";
            if (notes.indexOf(line) < 0) { notes.push(line); }
          }
        });
      });
      if (Array.isArray(figure.shape) && figure.shape.length === 3 && Array.isArray(figure.sides) && figure.sides.length === 3) {
        var sides = figure.sides.map(one);
        if (sides.every(function (side) { return side; })) {
          var order = sides.slice().sort(function (a, b) { return a.cmp(b); });
          if (!order[0].add(order[1]).gt(order[2])) {
            notes.push(pair[0] + " labels a triangle's sides " + listed(sides.map(function (side) { return show(side); })) + ", and no triangle has those: the two shorter sides together are longer than the third.");
          }
        }
      }
      var scene = Array.isArray(figure.scene) ? figure.scene.filter(function (part) { return part && typeof part === "object"; }) : [];
      var polygons = scene.filter(function (part) { return Array.isArray(part.polygon); }), sizes = [];
      scene.forEach(function (part) {
        if (!Array.isArray(part.arc) || part.arc.length !== 2 || !pictured(part.arc[0]) || !pictured(part.arc[1])) { return; }
        var size = pictured(part.arc[1]).sub(pictured(part.arc[0]));
        if (size.lt(0)) { size = size.neg(); }
        if (part.as !== "square") { sizes.push(size); return; }
        var at = Array.isArray(part.at) ? part.at.map(pictured) : [], square = size.eq(90);
        polygons.forEach(function (shape) {
          var corners = shape.polygon.map(function (corner) { return Array.isArray(corner) ? corner.map(pictured) : []; });
          corners.forEach(function (corner, i) {
            if (!at[0] || !at[1] || !corner[0] || !corner[1] || !corner[0].eq(at[0]) || !corner[1].eq(at[1])) { return; }
            var before = corners[(i + corners.length - 1) % corners.length], after = corners[(i + 1) % corners.length];
            if (!before[0] || !before[1] || !after[0] || !after[1]) { return; }
            square = before[0].sub(corner[0]).mul(after[0].sub(corner[0])).add(before[1].sub(corner[1]).mul(after[1].sub(corner[1]))).eq(0);
          });
        });
        if (!square) {
          notes.push(pair[0] + " marks a right angle at " + (at[0] && at[1] ? onPlane(at[0], at[1]) : "a corner") + ", and what is drawn there is not one. Mark a right angle where two sides meet at 90°.");
        }
      });
      if (sizes.length && !polygons.length) {
        scene.forEach(function (part) {
          var label = typeof part.label === "string" ? /^\s*(\d+(?:\.\d+)?)\s*°\s*$/.exec(part.label) : null;
          if (label && !sizes.some(function (size) { return size.eq(F(label[1])); })) {
            doubts.push(pair[0] + " labels an angle " + label[1] + "°, and the angle" + (sizes.length > 1 ? "s it draws are " : " it draws is ") +
              listed(sizes.map(function (size) { return show(size) + "°"; })) + ". An angle is drawn at the size its label says.");
          }
        });
      }
    });
    return { notes: notes, doubts: doubts };
  }

  // The expressions a problem prints in math, each as the polynomial it is; the ones it prints as a graph, y = ... or
  // f(x) = ...; and the statements of logic it prints.
  var GRAPHED = /^\s*(?:y|[A-Za-z]\s*\(\s*x\s*\))\s*$/;
  function printedIn(problem) {
    var out = { polys: [], graphs: [], logic: [] }, seen = {};
    function polyOfSide(side) {
      try {
        var ratio = ratioOf(readMath(side)), value = quotientOf(ratio.n, ratio.d);
        return value instanceof Poly && value.letters().length && plainNumbers(value) ? value : null;
      } catch (error) { return null; }
    }
    Object.keys(problem.text && typeof problem.text === "object" ? problem.text : {}).forEach(function (language) {
      [].concat(problem.text[language]).forEach(function (line) {
        fill(String(line), { given: problem.given }).replace(/\\\((.*?)\\\)/g, function (all, inner) {
          if (seen[inner]) { return all; }
          seen[inner] = true;
          try { var tree = readLogic(inner); if (tree.op !== "var") { out.logic.push({ tree: tree, written: inner.trim() }); return all; } } catch (error) { /* not a statement of logic */ }
          var sides = inner.split(/=|<|>|≤|≥|≠|\\(?:le|ge|lt|gt|leq|geq|neq?|to|rightarrow|approx)(?![a-zA-Z])|,(?=\s)|;/);
          sides.forEach(function (side) {
            var poly = side.trim() ? polyOfSide(side) : null;
            if (poly) { out.polys.push({ poly: poly, written: side.trim() }); }
          });
          var pair = inner.split("=");
          if (pair.length === 2) {
            [[pair[0], pair[1]], [pair[1], pair[0]]].forEach(function (two) {
              var poly = GRAPHED.test(two[0]) ? polyOfSide(two[1]) : null;
              if (poly && poly.letters().join("") === "x") { out.graphs.push({ poly: poly, written: inner.trim() }); }
            });
          }
          return all;
        });
      });
    });
    return out;
  }
  // The graphs a picture draws on a plane, its curves and its lines, that are none of the graphs given, each as what
  // y is: a curve from its numbers, a line through two points, and a curve drawn from its function, set beside the
  // graphs place by place. values are what the picture's {given.name} and {kept.name} stand for.
  function graphsApart(picture, graphs, values) {
    var out = [], drawn = [];
    (Array.isArray(picture.curves) ? picture.curves : []).forEach(function (curve) { if (curve && Array.isArray(curve.poly)) { var poly = drawnCurve(curve.poly); if (poly) { drawn.push(poly); } } });
    (Array.isArray(picture.lines) ? picture.lines : []).forEach(function (line) {
      var ends = Array.isArray(line) ? lineThrough(line) : null;
      if (!ends || ends.from[0].eq(ends.to[0])) { return; }
      var slope = ends.to[1].sub(ends.from[1]).div(ends.to[0].sub(ends.from[0]));
      drawn.push(P("x").mul(slope).add(ends.from[1].sub(slope.mul(ends.from[0]))));
    });
    drawn.forEach(function (poly) {
      if (graphs.some(function (other) { return other.poly.eq(poly); })) { return; }
      out.push(plainMath(polyOf(poly).tex()));
    });
    var filled;
    try { filled = Array.isArray(picture.curves) ? fillFigure(picture, values).curves : []; } catch (error) { filled = []; }
    (filled || []).forEach(function (curve) {
      if (!curve || typeof curve !== "object" || curve.fn === undefined) { return; }
      var f;
      try { f = plotOf(String(curve.fn), ["x"], PLOT_LEAD.x); } catch (error) { return; }
      var same = graphs.some(function (other) {
        for (var k = -12; k <= 12; k++) {
          var mine = f(k / 4 + 0.03), theirs;
          try { theirs = approx(other.poly.at({ x: F(k, 4).add(F(3, 100)) })); } catch (error) { return false; }
          if (isFinite(mine) !== isFinite(theirs) || (isFinite(mine) && Math.abs(mine - theirs) > 1e-9 * Math.max(1, Math.abs(theirs)))) { return false; }
        }
        return true;
      });
      if (!same) { out.push(String(curve.fn).replace(PLOT_LEAD.x, "").trim()); }
    });
    return out;
  }
  // A line or a curve the key adds on a plane, beyond what the worksheet draws and what was set beside the answer, is
  // one of the graphs the problem's words print: in its text, its solution, its key's steps or look_for. One that is
  // none of them is asked about: a key can draw another line than the one the problem is about. key is the key's
  // picture left to weigh, and kept what the check kept, which the words and the picture may write.
  function keyGraphDoubts(problem, key, kept) {
    if (!key || typeof key !== "object" || !has(key, "plane")) { return []; }
    var sheet = problem.figure && typeof problem.figure === "object" ? problem.figure : {}, added = {};
    ["lines", "curves"].forEach(function (name) {
      var before = (Array.isArray(sheet[name]) ? sheet[name] : []).map(function (one) { return JSON.stringify(one); });
      added[name] = (Array.isArray(key[name]) ? key[name] : []).filter(function (one) { return before.indexOf(JSON.stringify(one)) < 0; });
    });
    if (!added.lines.length && !added.curves.length) { return []; }
    var values = { given: problem.given, kept: kept || {} }, graphs = [];
    ["text", "solution", "key_steps", "look_for"].forEach(function (field) {
      var said = problem[field];
      if (!said || typeof said !== "object") { return; }
      var words = {};
      Object.keys(said).forEach(function (language) {
        words[language] = [].concat(said[language]).map(function (line) {
          try { return fill(String(line), { given: givenIn(problem.given, language), kept: values.kept }); } catch (error) { return String(line); }
        });
      });
      graphs = graphs.concat(printedIn({ text: words }).graphs);
    });
    if (!graphs.length) { return []; }
    return graphsApart({ plane: key.plane, lines: added.lines, curves: added.curves }, graphs, values).map(function (drawn) {
      return "The key draws y = " + drawn + ", and the problem's words print " + plainMath(graphs[0].written) + (graphs.length > 1 ? " and other graphs, none of them that one" : "") +
        ". If the key shows that graph, draw the one the words print. If it shows another, print it where the key's words say what it is, in the solution or in look_for: " +
        "\\(y = " + drawn + "\\).";
    });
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
  function mathKey(text) { return texKey(mathText(expandSuperscripts(String(text)))); }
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
      var tree = readMath(expandSuperscripts(String(text))), gap = wideOf(constantOf(tree)).sub(worked);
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
    if (typeof worked === "string") { return (asRead(text) === asRead(worked) && capitalsAgree(text, worked)) || (form === "math" && mathKey(text) === mathKey(worked)); }
    // A number is the same number however it is written: 0.5, 1/2, 50% and \frac{1}{2}.
    var stated = readValue(text);
    return stated !== null && worked instanceof F && stated.eq(worked);
  }
  // Capitals count where they are the meaning: in a name of one letter, side a and vertex A, and inside a word, mL
  // and ML. A whole word may be written small, with a capital first or all in capitals: Odd is odd and YES is yes.
  // So may the word a text of several words opens with, A triangle and a triangle, a.m. and p.m. after a time, and
  // the T and F of a truth table.
  function capitalsAgree(one, other) {
    function words(text) { return String(text).replace(/(\d)\s*([ap])\.?\s?m\b\.?/gi, "$1").match(/[\p{L}\p{M}]+/gu) || []; }
    function usual(word) { return word === word.toLowerCase() || word === word.toUpperCase() || word === word[0].toUpperCase() + word.slice(1).toLowerCase(); }
    var a = words(one), b = words(other);
    if (a.length !== b.length) { return true; }
    // A column of truth values is T and F, or V and F, in either case.
    if (a.length && a.every(function (word) { return /^[tfv]$/i.test(word); })) { return true; }
    return a.every(function (word, i) {
      if (word === b[i] || word.toLowerCase() !== b[i].toLowerCase()) { return true; }
      if (word.length === 1) { return i === 0 && a.length > 1 && /^[aeoy]$/i.test(word); }
      return usual(word) && usual(b[i]);
    });
  }
  // Text with the differences that change nothing taken out: capitals, how much room the words and the signs have,
  // which minus sign was typed, and how a.m. and p.m. are dotted. So 300+20+5 is 300 + 20 + 5, 7,12,15 is 7, 12, 15,
  // 8 − 3 = 5 is 8 - 3 = 5 and 7:45 AM is 7:45 a.m. Words keep their spelling, and digits their places: 1 000 is
  // not 1000 here.
  function asRead(text) {
    return String(text).trim().toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/[\u00a0\u2009\u202f]/g, " ")
      .replace(/(\d)\s*([ap])\.?\s?m\b\.?/g, "$1 $2m").replace(/\s*([-+=,;:×÷*\/<>()])\s*/g, "$1").replace(/\s+/g, " ");
  }

  /* ---------- more than one answer to a problem ---------- */

  var PART_LETTERS = "abcdefgh", CHOICE_LETTERS = "ABCDEFGH";
  function perLanguage(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
  // The mistakes a problem knows. trap as code is one. [[problem.trap]] tables are several: each has gives, the
  // code that works out what the mistake leads to, and mistake, words that say what the mistake is.
  function trapsOf(problem) {
    var trap = problem && problem.trap;
    if (typeof trap === "string") { return trap.trim() ? [{ code: trap, name: "trap", bare: true }] : []; }
    if (!Array.isArray(trap)) { return []; }
    return trap.map(function (one, i) {
      return { code: String((one && one.gives) || ""), name: trap.length > 1 ? "trap " + (i + 1) : "trap", mistake: one && one.mistake };
    });
  }
  // A problem as one language states it: its answer, and its choices where the pack gives them in each language.
  function inLanguage(problem, language) {
    if (!problem) { return problem; }
    var given = givenIn(problem.given, language);
    if (!perLanguage(problem.answer) && given === problem.given) { return problem; }
    var out = {};
    Object.keys(problem).forEach(function (key) { out[key] = problem[key]; });
    out.given = given;
    if (!perLanguage(problem.answer)) { return out; }
    var codes = Object.keys(problem.answer), code = has(problem.answer, language) ? language : codes[0];
    out.answer = String(problem.answer[code]);
    out.language = code;
    out.given = givenIn(problem.given, code);
    if (perLanguage(problem.choices)) { out.choices = problem.choices[has(problem.choices, code) ? code : Object.keys(problem.choices)[0]]; }
    return out;
  }
  // A word a problem gives in each language, start = { en = "Monday", es = "lunes" }, is the word in the language
  // asked for, and with none, or one the given does not have, the first. The given numbers are as they were.
  function givenIn(given, language) {
    if (!given || typeof given !== "object") { return given; }
    var out = given;
    Object.keys(given).forEach(function (name) {
      var value = given[name];
      if (!perLanguage(value)) { return; }
      if (out === given) { out = {}; Object.keys(given).forEach(function (key) { out[key] = given[key]; }); }
      out[name] = value[has(value, language) ? language : Object.keys(value)[0]];
    });
    return out;
  }
  // One part of a problem with parts, as a problem of its own: the words all the parts share and then its own, the
  // one picture and the given numbers, and its own answer and check. Its id is the problem's and its letter: p4.b.
  function partOf(problem, at) {
    var part = problem.part[at] || {}, out = {}, letter = PART_LETTERS.charAt(at);
    ["level", "form", "figure", "given", "numbers", "said", "young", "letters"].forEach(function (key) { if (problem[key] !== undefined) { out[key] = problem[key]; } });
    Object.keys(part).forEach(function (key) { out[key] = part[key]; });
    if (problem.letters && part.letters) { out.letters = lettersBoth(problem.letters, part.letters); }
    out.id = problem.id + "." + letter; out.of = problem.id; out.letter = letter;
    // What the other parts answer, each worked out by its own check: an open part's key may cite it.
    out.siblings = (problem.part || []).filter(function (other, i) { return i !== at && other && !other.open && other.answer !== undefined; })
      .map(function (other) { return other.answer; });
    var text = {};
    Object.keys(problem.text || {}).forEach(function (l) { text[l] = [].concat(problem.text[l], (part.text || {})[l] || []).join(" "); });
    out.text = text;
    return out;
  }
  // The worked examples of a pack, each as a problem: one [example], or [[example]] twice. An example that shows
  // two methods has its steps in them.
  function examplesOf(pack) {
    return [].concat(pack && pack.example ? pack.example : []).map(function (given, at) {
      var example = {};
      Object.keys(given).forEach(function (key) { example[key] = given[key]; });
      if (Array.isArray(given.method) && !given.steps) {
        var steps = {};
        given.method.forEach(function (method) {
          Object.keys((method && method.steps) || {}).forEach(function (l) { steps[l] = (steps[l] || []).concat(method.steps[l]); });
        });
        example.steps = steps;
      }
      // Its steps are its solution, worked out, and not numbers the problem states.
      example.id = at ? "example" + (at + 1) : "example"; example.level = "practice"; example.example = true;
      return example;
    });
  }
  // What a stated answer states, thing by thing, as the pack wrote each: 4, 4 is two things, and (2, 3) is one.
  function itemsStated(text) {
    text = String(text).trim();
    var parts = splitTop(text, true);
    return parts.length > 1 ? parts.map(function (part) { return part.trim(); }) : [text];
  }
  // The numbers a problem states as its answer, where every thing it states is a number.
  function statedNumbers(problem) {
    var items = readItems(problem.answer), one = null;
    if (items) { return items.map(function (item) { return item.value; }); }
    try { one = readNumber(problem.answer) || readCoded(problem.answer); } catch (error) { one = null; }
    return one && one.value instanceof F ? [one.value] : null;
  }
  // within = "5": the stated answer is about right, and an answer that near to it is taken. One number for every
  // number of a list, or one for each. What comes back is the least and the greatest answer taken, for each.
  function acceptedRange(problem) {
    if (!problem || problem.within === undefined || problem.within === null) { return null; }
    var how = 'within is how far from the stated answer an answer may be, a number above 0: within = "0.5", or one for each number of a list, within = ["0.5", "5"].';
    var near = [].concat(problem.within).map(function (one) {
      var value = typeof one === "number" || typeof one === "string" ? readValue(String(one)) : null;
      if (!(value instanceof F) || value.n <= 0n) { throw new Error(how); }
      return value;
    });
    var items = statedNumbers(problem);
    if (!items) { throw new Error("within goes with an answer that is a number or a list of numbers, and the answer is " + String(problem.answer).trim() + "."); }
    if (near.length !== 1 && near.length !== items.length) { throw new Error("within has " + near.length + " numbers and the answer has " + items.length + ". " + how); }
    return items.map(function (item, i) { var by = near[near.length === 1 ? 0 : i]; return { low: item.sub(by), high: item.add(by) }; });
  }
  // The choices a problem gives to choose from, as the pack wrote them.
  function choicesOf(problem) { return problem && Array.isArray(problem.choices) ? problem.choices.map(String) : []; }
  // Which choices an answer is: for each thing it states, the places of the choices that are it, from 0. A choice
  // is the answer when it is the same number, or reads the same as text.
  function chosenBy(problem, text) {
    var choices = choicesOf(problem), form = formOf(problem);
    text = String(text === undefined ? problem.answer : text).trim();
    function alike(choice, item) {
      if (form !== "text") {
        var one = readValue(choice), other = readValue(item);
        if (one !== null && other !== null) { return signsAgree(choice, item) && one.eq(other); }
      }
      if (asRead(choice) === asRead(item)) { return true; }
      try { return form !== "text" && mathKey(choice) === mathKey(item); } catch (error) { return false; }
    }
    var items = choices.some(function (choice) { return alike(choice, text); }) ? [text] : itemsStated(text);
    function places(fits) { return choices.map(function (choice, at) { return fits(choice) ? at : -1; }).filter(function (at) { return at >= 0; }); }
    return {
      items: items,
      // A choice written as the answer is written is that choice. Where none is, one of the same value is.
      found: items.map(function (item) {
        var written = places(function (choice) { return asRead(choice) === asRead(item); });
        return written.length ? written : places(function (choice) { return alike(choice, item); });
      })
    };
  }

  // Keep the original writing for the form check and the exact value for comparison.
  function writtenNumber(text) {
    if (/10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/.test(text)) { text = writtenPowers(text); }
    return readNumber(String(text).trim()
      .replace(/^([-−]?\d+)\s*\\[dt]?frac\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}$/, "$1 $2/$3")
      .replace(/^([-−]?)\\[dt]?frac\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}$/, "$1$2/$3")
      .replace(/^([-−]?\d+)\s*\/\s*(\d+)$/, "$1/$2"));
  }
  function signsAgree(choice, item) {
    var read = writtenNumber(choice), left = numberSign(read), right = numberSign(writtenNumber(item));
    return left ? left === right : !(right && read && read.form === "percent");
  }
  function numberSign(read) { return read && (read.style.sign || (read.style.degree ? "°" : "")); }
  function signOfUnit(unit) {
    var name = bare(unit);
    if (/^(?:¢|cents?|centavos?)$/.test(name)) { return "¢"; }
    if (/^(?:\$|dollars?|dolares?)$/.test(name)) { return "$"; }
    if (/^(?:°|degrees?|grados?)$/.test(name)) { return "°"; }
    return /^\p{Sc}$/u.test(name) ? name : "";
  }
  function requiredForm(response, read) {
    if (!response || response.kind === "list" || response.kind === "set") { return "right"; }
    if (!read || read.form !== response.kind) { return response.kind; }
    if (read.form === "scientific" && (!read.style.figures || (response.figures && response.figures !== read.style.figures))) { return "scientific"; }
    if (read.form === "mixed") {
      var part = read.style.fraction;
      if (read.value.d === 1n || absolute(read.value.n) <= read.value.d || (part && BigInt(part.top) >= BigInt(part.bottom))) { return "mixed"; }
    }
    if (read.form === "fraction") {
      var bottom = read.style.fraction ? BigInt(read.style.fraction.bottom) : read.value.d;
      if (response.denominator && BigInt(response.denominator) !== bottom) { return "denominator"; }
      if (response.simplified && bottom !== read.value.d) { return "simplify"; }
    }
    return "right";
  }
  function splitRelation(text) {
    var match = plainMarks(text).match(/^([^=<>≤≥]+)([=<>≤≥])([^=<>≤≥]+)$/);
    return match && [match[1].trim(), match[2], match[3].trim()];
  }
  function reverseOrder(sign) {
    return { "=": "=", "<": ">", ">": "<", "≤": "≥", "≥": "≤" }[sign];
  }
  function isolatedRelation(text, variable) {
    if (typeof text !== "string" || text.length > 512 || /[\p{Sc}%°]/u.test(text)) { return null; }
    var sides = splitRelation(text);
    if (!sides || (sides[0] !== variable && sides[2] !== variable)) { return null; }
    var swap = sides[2] === variable, number = writtenNumber(sides[swap ? 0 : 2]);
    if (!number || numberSign(number) || number.form === "percent") { return null; }
    return { sign: swap ? reverseOrder(sides[1]) : sides[1], value: number.value };
  }
  // The requested model keeps both given quantities. Comparing solution
  // sets alone would also accept the solved answer in the model box.
  function modelMatches(text, input, variable) {
    if (typeof text !== "string" || text.length > 512 || /[\p{Sc}°%]/u.test(text)) { return false; }
    try {
      var model = splitRelation(text), original = splitRelation(input.join(" "));
      if (!model || !original || isolatedRelation(text, variable)) { return false; }
      function side(expr, given) {
        var a = algebraAnswer(expr, true), b = algebraAnswer(given, true);
        return a && b && a.letters.size === b.letters.size && algebraFits(a, b);
      }
      return (model[1] === original[1] && side(model[0], original[0]) && side(model[2], original[2])) ||
        (model[1] === reverseOrder(original[1]) && side(model[0], original[2]) && side(model[2], original[0]));
    } catch (error) { return false; }
  }
  function readEndpoint(text) {
    if (typeof text !== "string" && typeof text !== "number") { return null; }
    try {
      var at = isolatedRelation("x=" + text, "x");
      return at && at.sign === "=" ? at.value : null;
    } catch (error) { return null; }
  }
  function rayMatches(shade, expected) {
    if (!expected || !Array.isArray(shade) || shade.length !== 3 || shade[1] !== expected[1] || shade[2] !== expected[2]) { return false; }
    try {
      var at = readEndpoint(shade[0]);
      return !!at && at.eq(F(expected[0]));
    } catch (error) { return false; }
  }
  function linearGrade(task, required, variable, options) {
    var result = options.result || {}, d = result.derivation;
    if (!result.ok || !d || d.variable !== variable || !d.steps.length ||
        plainMarks(task.statement).replace(/÷/g, "/").replace(/\s/g, "") !== plainMarks(d.input.join("")).replace(/\s/g, "")) {
      return "notYet";
    }
    var end = isolatedRelation(d.steps[d.steps.length-1].after.join(" "), variable);
    if (!end || end.sign !== required.sign || !end.value.eq(required.value)) { return "notYet"; }
    var model = options.model, shade = options.shade;
    if (options.numbers) {
      var marks = marksIn(options.numbers, options.language || "en");
      if (model) { model = toPlain(model, marks); }
      if (Array.isArray(shade)) { shade = [toPlain(String(shade[0]), marks), shade[1], shade[2]]; }
    }
    if ((task.prompt && task.prompt !== "symbols") && !modelMatches(model, d.input, variable)) { return "model"; }
    if (task.prompt === "tickets" && options.meaning !== "price") { return "meaning"; }
    if (task.prompt === "temperature" && options.meaning !== "rate") { return "meaning"; }
    if (task.graph && !rayMatches(shade, d.shade)) { return "graph"; }
    return "right";
  }

  // A repeated value must carry two different explicit units to count as two members.
  function duplicateMember(marks, mark) {
    return marks.length > 0 && (!mark || marks.includes("") || marks.includes(mark));
  }
  function setContents(text) {
    // plainMarks removes dollar signs as TeX delimiters. Here they identify the currency.
    var source = String(text).replace(/\\(?:left|right)(?=\\?[{}])/g, "").replace(/\\([{}])/g, "$1");
    var inner = unwrapped(source, "{}⦃⦄", true);
    return inner === null ? String(text) : inner;
  }
  function emptyAnswer(text) {
    return /^(?:\{\s*\}|∅|\\(?:emptyset|varnothing)(?:\{\})?|no solutions?|sin solución)$/i.test(String(text).trim());
  }
  // Index exact numeric answers once. A bare number can fill the remaining place after
  // matching the written units, so "47, $47" and "$47, 47" give the same result.
  function numericSetFits(expected, parts, implied, distinct) {
    var wants = expected.map(writtenNumber), got = parts.map(writtenNumber);
    if (!wants.every(Boolean) || !got.every(Boolean)) { return null; }
    var byValue = new Map();
    for (var i = 0; i < wants.length; i++) {
      var id = String(wants[i].value), bucket = byValue.get(id), mark = numberSign(wants[i]) || implied;
      if (!bucket) { bucket = { signs: [], bare: 0 }; byValue.set(id, bucket); }
      if (distinct && duplicateMember(bucket.signs, mark)) { return false; }
      bucket.signs.push(mark);
    }
    return got.every(function (item) {
      var bucket = byValue.get(String(item.value)), mark = numberSign(item);
      if (!bucket || bucket.signs.length <= bucket.bare) { return false; }
      if (!mark && item.form !== "percent") {
        bucket.bare++;
        return !distinct || bucket.bare === 1;
      }
      var at = bucket.signs.indexOf(mark || "");
      if (at < 0) { return false; }
      bucket.signs.splice(at, 1);
      return true;
    });
  }
  // A worksheet keeps the printed key after a check. Read a numeric key back
  // with the same rules as the author checker, so ∛2 and 2^(1/3) still agree.
  // Only closed, bounded expressions qualify. Leave variables, named units,
  // equations and requests about form to their own comparisons.
  // A number in bars whose sign is known, without its bars: |\cos 1| is \cos 1 and |\cos 2| is -\cos 2. The key
  // keeps the bars an area brought in, and a student may write the log without them.
  function fnSettled(w) {
    var map = {}, any = false;
    (function walk(part) {
      fnW(part).letters().forEach(function (name) {
        if (!fnIs(name) || has(map, name)) { return; }
        var k = FN_KERNELS[name];
        walk(k.arg);
        if (k.kind !== "abs" || Object.keys(fnLetters(fnW(k.arg), {})).length) { return; }
        var sign = 0;
        try { sign = fnSign(k.arg); } catch (error) { sign = 0; }
        if (sign) { map[name] = sign > 0 ? fnW(k.arg) : fnW(k.arg).neg(); any = true; }
      });
    })(w);
    return any ? fnPut(w, map) : w;
  }
  function samePrintedNumber(part, item, anyForm) {
    if (part.length > 512 || item.length > 512 || /[\p{Sc}°%]/u.test(part + item)) { return false; }
    var left = 96, maxInteger = (1n << 64n) - 1n;
    function numeric(node, scale) {
      if (--left < 0 || scale > 512) { return false; }
      if (node.t === "sym") { return node.v === "i" || node.v === "e"; }
      if (node.t === "num") { return node.v.d <= maxInteger && absolute(node.v.n) <= maxInteger; }
      if (node.t === "pi") { return true; }
      // A sine or a cosine of a number is a number too: ln|cos 2| is the area under tan x from 2 to 3.
      if (node.t === "fn" && !["ln", "log", "exp", "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan"].includes(node.f)) { return false; }
      if (node.t === "^" && (node.b.t !== "num" || absolute(node.b.v.n) > 64n || node.b.v.d > 60n)) { return false; }
      if (node.t === "^") { scale *= Math.max(1, Number(absolute(node.b.v.n))); }
      if (node.t === "sqrt") { scale *= node.n || 2; }
      return !!node.a && numeric(node.a,scale) && (!node.b || numeric(node.b,scale)) && (!node.base || numeric(node.base,scale));
    }
    try {
      var key = readMath(expandSuperscripts(item)), text = expandSuperscripts(part), entered = readMath(text);
      if (!numeric(key,1) || !numeric(entered,1)) { return false; }
      var value;
      try { value = constantOf(key, true); }
      catch (error) { value = fnOut(fnOfNode(key, true)); }
      if (/(?:ln|log)/.test(part + item)) {
        // Ratios of logs can reduce to a rational. Compare their exact
        // prime exponents, including when both logs have a common factor.
        return fnSame(fnSettled(fnOfNode(entered,true)), fnSettled(fnOfNode(key,true)));
      }
      if (anyForm && isNumber(value)) { return isNothing(constantOf(entered, true).sub(value)); }
      return (value instanceof Surd || value instanceof Exact || value instanceof Complex || value instanceof Fn) &&
        sameOne(text, value, "math");
    } catch (error) { return false; }
  }

  // Read an answer as an expression, retaining every divisor before cancellation.
  // This path is also used for a serialized Rust result, where only the key survives.
  // Keep the work bounded *before* expanding a product, including nested powers.
  function algebraAnswer(raw, allowConstant, subtree, functions) {
    if (raw.length > 512 || /[\p{Sc}°%]/u.test(raw) || /\\(?:text|mathrm|operatorname)/.test(raw)) { return null; }
    var text = writtenPowers(plainMarks(raw));
    var sides = text.split(/([=<>≤≥])/);
    if (sides.length > 3 || /[A-Za-z]{5,}(?![A-Za-z])/.test(text.replace(/\\[A-Za-z]+/g, ""))) { return null; }
    var op = sides[1], tree = subtree || readMath(sides[0]), letters = new Set(), holes = [], angle = null;
    if (op) {
      var other = readMath(sides[2]), reverse = op === ">" || op === "≥";
      tree = {t:"-", a:reverse ? other : tree, b:reverse ? tree : other};
      if (reverse) { op = op === ">" ? "<" : "≤"; }
    }
    var nodes = 0, work = 0, radicals = 0, calls = 0, guards = new Set(), nonnegArgs = [];
    function bound(p) {
      if (p.degree() > 32 || termsOf(p).length > 128) { throw new Error("answer is too large"); }
      return p;
    }
    function times(a, b) {
      work += termsOf(a).length * termsOf(b).length;
      if (work > 4096) { throw new Error("answer is too large"); }
      return bound(a.mul(b));
    }
    function power(base, n) {
      var out = polyOf(1);
      while (n-- > 0) { out = times(out, base); }
      return out;
    }
    function recordHolePoly(p, depth) {
      if (!termsOf(p).length) { throw new Error("undefined"); }
      if (!p.degree()) { return; }
      if (!functions || (depth || 0) > 6) { holes.push(p); return; }
      var terms = termsOf(p);
      // Strip common exp/root/abs kernels dividing every term of p.
      var common = Object.keys(terms[0][1]).filter(function (name) {
        var k = FN_KERNELS[name];
        return k && (k.kind === "exp" || k.kind === "root" || k.kind === "abs") &&
          terms.every(function (t) { return (t[1][name] || 0) > 0; });
      });
      var rest = p;
      if (common.length) {
        common.forEach(function (name) {
          var k = FN_KERNELS[name];
          if (k.kind === "root" || k.kind === "abs") {
            var inner = k.arg instanceof Rational ? k.arg.above : k.arg;
            recordHolePoly(inner, (depth || 0) + 1);
          }
        });
        rest = polyFrom(terms.map(function (t) {
          var powers = Object.assign({}, t[1]);
          common.forEach(function (name) { delete powers[name]; });
          return [t[0], powers];
        }));
      }
      if (!rest.degree()) { return; }
      if (termsOf(rest).length === 1) {
        Object.keys(termsOf(rest)[0][1]).forEach(function (name) {
          var k = FN_KERNELS[name];
          if (k && k.kind === "exp") { return; }
          if (k && (k.kind === "root" || k.kind === "abs")) {
            var inner = k.arg instanceof Rational ? k.arg.above : k.arg;
            recordHolePoly(inner, (depth || 0) + 1);
          } else if (!has(FN_POSITIVE, name)) { holes.push(lettered(name)); }
        });
        return;
      }
      holes.push(rest);
    }
    function forbid(p) { recordHolePoly(p, 0); }
    function whole(p, size) { return {n:p, d:polyOf(1), size:size || 1}; }
    function polyIsNonnegKernel(p) {
      var one = fnTerm(p);
      if (!one || !isOne(one[0])) { return false; }
      var ks = Object.keys(one[1]);
      if (ks.length !== 1 || one[1][ks[0]] !== 1) { return false; }
      var k = FN_KERNELS[ks[0]];
      return !!k && (k.kind === "abs" || k.kind === "exp" || (k.kind === "root" && k.n % 2 === 0));
    }
    function isNonnegPoly(p) {
      if (!(p instanceof Poly)) { return false; }
      if (polyIsNonnegKernel(p)) { return true; }
      if (definiteFactor(p)) { return true; }
      var one = fnTerm(p);
      if (one && signOfReal(one[0]) > 0) {
        return Object.keys(one[1]).every(function (name) {
          var k = FN_KERNELS[name];
          return one[1][name] % 2 === 0 || fnNeverNegative(name) || (k && (k.kind === "abs" || k.kind === "exp" || (k.kind === "root" && k.n % 2 === 0)));
        });
      }
      return false;
    }
    function addNonnegGuard(unit) {
      if (unit instanceof Poly && isNonnegPoly(unit)) { return; }
      var key = "nonneg " + fnKey(unit);
      if (!guards.has(key)) {
        guards.add(key);
        nonnegArgs.push(unit);
      }
    }
    function absOfPoly(p) {
      if (!termsOf(p).length) { return polyOf(0); }
      if (!p.letters().length) {
        var c0 = p.constant();
        return polyOf(signOfReal(c0) < 0 ? c0.neg() : c0);
      }
      if (polyIsNonnegKernel(p)) { return p; }
      var c = fnContent(p), rest = c.eq(1) ? p : scaledBy(p, F(1).div(c));
      if (fnBelowZero(rest)) { rest = rest.neg(); }
      var out = polyOf(c);
      var one = fnTerm(rest);
      if (one) {
        var absCoef = signOfReal(one[0]) < 0 ? one[0].neg() : one[0];
        out = out.mul(polyOf(absCoef));
        Object.keys(one[1]).forEach(function (name) {
          var k = FN_KERNELS[name], pw = one[1][name];
          var nonneg = fnNeverNegative(name);
          if (nonneg) { out = out.mul(lettered(name).pow(pw)); }
          else if (k && k.kind === "root" && k.n % 2 === 1 && k.arg instanceof Poly) {
            out = out.mul(fnKernel("root", absOfPoly(k.arg), k.n).pow(pw));
          } else {
            var ev = pw - (pw % 2);
            if (ev) { out = out.mul(lettered(name).pow(ev)); }
            if (pw % 2) { out = out.mul(fnKernel("abs", lettered(name))); }
          }
        });
        return out;
      }
      if (definiteFactor(rest)) { return out.mul(rest); }
      if (!fnHas(rest) && plainNumbers(rest) && rest.degree() <= 8) {
        var parts = null;
        try { parts = rest.factored(); } catch (error) { parts = null; }
        if (parts instanceof Factored && parts.front instanceof F) {
          out = out.mul(polyOf(parts.front.n < 0n ? parts.front.neg() : parts.front));
          parts.factors.forEach(function (pair) {
            var fac = fnBelowZero(pair[0]) ? pair[0].neg() : pair[0], pw = pair[1];
            if (definiteFactor(fac)) { out = out.mul(fac.pow(pw)); }
            else {
              var ev = pw - (pw % 2);
              if (ev) { out = out.mul(fac.pow(ev)); }
              if (pw % 2) { out = out.mul(fnKernel("abs", fac)); }
            }
          });
          return out;
        }
      }
      return out.mul(fnKernel("abs", rest));
    }
    // Extract pure power rest = base^k (k >= 2) WITHOUT splitting mixed-variable products like x^5 * y^2.
    function extractPurePower(p) {
      if (!(p instanceof Poly) || p.degree() < 2) { return null; }
      var one = fnTerm(p);
      if (one) {
        var g = 0n;
        Object.keys(one[1]).forEach(function (name) {
          var e = BigInt(one[1][name]);
          g = g === 0n ? e : gcd(g, e);
        });
        var k = Number(g);
        if (k < 2) { return null; }
        if (signOfReal(one[0]) < 0 && k % 2 === 0) { return null; }
        var bc = rootOf(one[0], k);
        if (!(bc instanceof F)) { return null; }
        var pows = {};
        Object.keys(one[1]).forEach(function (name) { pows[name] = one[1][name] / k; });
        return {base: polyFrom([[bc, pows]]), k: k};
      }
      if (!fnHas(p) && plainNumbers(p) && p.degree() <= 16) {
        var parts = null;
        try { parts = p.factored(); } catch (error) { parts = null; }
        if (parts instanceof Factored && parts.front instanceof F && parts.factors.length === 1 && parts.factors[0][1] >= 2) {
          var k2 = parts.factors[0][1], front = parts.front;
          if (front.n < 0n && k2 % 2 === 0) { return null; }
          var rf = null;
          try { rf = rootOf(front, k2); } catch (error) { rf = null; }
          if (rf instanceof F) {
            return {base: parts.factors[0][0].mul(polyOf(rf)), k: k2};
          }
        }
      }
      return null;
    }
    function rootOfArg(arg, n) {
      var even = n % 2 === 0;
      if (arg instanceof Poly && !arg.letters().length) {
        return {n: polyOf(rootOf(arg.constant(), n)), d: polyOf(1)};
      }
      if (arg instanceof Poly) {
        var oneK = fnTerm(arg);
        if (oneK && isOne(oneK[0])) {
          var ks = Object.keys(oneK[1]);
          if (ks.length === 1 && oneK[1][ks[0]] === 1 && FN_KERNELS[ks[0]] && FN_KERNELS[ks[0]].kind === "root") {
            var innerK = FN_KERNELS[ks[0]], prod = n * innerK.n;
            if (prod <= 60) {
              if (even && innerK.n % 2 === 1) { addNonnegGuard(innerK.arg); }
              return {n: fnKernel("root", innerK.arg, prod), d: polyOf(1)};
            }
          }
        }
        // A number every term has comes out, of whatever kind: √(2x) is √2 √x, and √(πx) is √π √x.
        var c = fnScale(arg), rest = arg, scaleRoot = polyOf(1);
        try {
          scaleRoot = polyOf(rootOf(c, n));
          rest = c instanceof F && c.eq(1) ? arg : scaledBy(arg, F(1).div(c));
        } catch (error) {
          c = fnContent(arg);
          scaleRoot = polyOf(rootOf(c, n));
          rest = c.eq(1) ? arg : scaledBy(arg, F(1).div(c));
        }
        if (!even && fnBelowZero(rest)) { rest = rest.neg(); scaleRoot = scaleRoot.neg(); }
        // Letters the pack says are above zero come out of the root as the kit's own roots take them out:
        // √(18x^5y^2) is 3x^2y√(2x).
        var declared = fnTerm(rest);
        if (even && declared && signOfReal(declared[0]) > 0 && Object.keys(declared[1]).length &&
            Object.keys(declared[1]).every(function (name) { return has(FN_POSITIVE, name); })) {
          return {n: scaleRoot.mul(fnRootWhole(rest, n)), d: polyOf(1)};
        }
        var pp = extractPurePower(rest);
        if (pp) {
          var g = Number(gcd(BigInt(n), BigInt(pp.k))), nr = n / g, kr = pp.k / g;
          var q = Math.floor(kr / nr), r = kr % nr;
          if (!even) {
            var outOdd = scaleRoot.mul(pp.base.pow(q));
            if (r) {
              var subOdd = rootOfArg(pp.base, nr);
              outOdd = outOdd.mul(subOdd.n.pow(r));
            }
            return {n: outOdd, d: polyOf(1)};
          }
          if (pp.k % 2 === 0) {
            var ab = absOfPoly(pp.base), outEv = scaleRoot.mul(ab.pow(q));
            if (r) { outEv = outEv.mul(fnKernel("root", ab, nr).pow(r)); }
            return {n: outEv, d: polyOf(1)};
          }
          addNonnegGuard(pp.base);
          var outMix = scaleRoot.mul(pp.base.pow(q));
          if (r) { outMix = outMix.mul(fnKernel("root", pp.base, nr).pow(r)); }
          return {n: outMix, d: polyOf(1)};
        }
        if (even) { addNonnegGuard(rest); }
        return {n: scaleRoot.mul(fnKernel("root", rest, n)), d: polyOf(1)};
      }
      // A number over letters is the root of the number over the root of the letters: √(2/x) is √2/√x, each with a
      // value where x is above zero. A number below zero under an even root goes to the bottom with its sign.
      if (arg instanceof Rational && arg.above instanceof Poly && !arg.above.letters().length && signOfReal(arg.above.constant())) {
        var top = arg.above.constant(), flip = even && signOfReal(top) < 0;
        try {
          var outTop = rootOf(flip ? top.neg() : top, n), low = rootOfArg(flip ? arg.below.neg() : arg.below, n);
          return {n: polyOf(outTop).mul(low.d), d: low.n};
        } catch (error) { /* left whole */ }
      }
      if (even) { addNonnegGuard(arg); }
      return {n: fnKernel("root", arg, n), d: polyOf(1)};
    }
    function rationalExp(node) {
      if (node.t === "num" && node.v instanceof F) { return node.v; }
      if (node.t === "neg") { var inner = rationalExp(node.a); return inner ? inner.neg() : null; }
      if (node.t === "/") {
        var top = rationalExp(node.a), bot = rationalExp(node.b);
        if (top && bot && bot.n !== 0n) { return top.div(bot); }
      }
      return null;
    }
    function floorBigInt(q) {
      var k = q.n / q.d, rem = q.n % q.d;
      if (rem < 0n) { k -= 1n; }
      return k;
    }
    // Extract a strictly positive constant scale (rational content and constant
    // exponential factors such as e) from a polynomial without splitting variables.
    function stripPositiveScale(p) {
      var terms = termsOf(p);
      if (!terms.length) { throw new Error("undefined"); }
      var c = fnScale(p), shift = fnLnNumber(c), rest = c instanceof F && c.eq(1) ? p : scaledBy(p, F(1).div(c));
      var expNames = Object.keys(terms[0][1]).filter(function (name) {
        var k = FN_KERNELS[name];
        return k && k.kind === "exp" && !k.arg.letters().length;
      });
      if (expNames.length) {
        var common = {};
        expNames.forEach(function (name) {
          var min = terms[0][1][name];
          for (var i = 1; i < terms.length; i++) {
            var count = terms[i][1][name] || 0;
            if (count < min) { min = count; }
          }
          if (min > 0) { common[name] = min; }
        });
        var stripped = Object.keys(common);
        if (stripped.length) {
          stripped.forEach(function (name) {
            var k = FN_KERNELS[name], times = F(common[name]);
            var logBase = k.n === "e" ? polyOf(1) : fnLnNumber(F(BigInt(k.n)));
            shift = shift.add(k.arg.mul(logBase).mul(times));
          });
          rest = polyFrom(termsOf(rest).map(function (term) {
            var powers = Object.assign({}, term[1]);
            stripped.forEach(function (name) {
              powers[name] -= common[name];
              if (!powers[name]) { delete powers[name]; }
            });
            return [term[0], powers];
          }));
        }
      }
      return {unit: rest, shift: shift};
    }
    // A call is a formal indeterminate in the rational calculation.
    // Keep its original argument domain even if the call later cancels.
    function call(op, a, index) {
      var arg = fnReduce(fnDiv(a.n,a.d)), value, bottom = polyOf(1);
      if (++calls > 16 || fnTermCount(arg) > 48) { throw new Error("too many functions"); }
      if (op === "ln") {
        var num = arg instanceof Rational ? arg.above : arg;
        var den = arg instanceof Rational ? arg.below : polyOf(1);
        var topPart = stripPositiveScale(num), botPart = stripPositiveScale(den);
        var unit = fnReduce(fnDiv(topPart.unit, botPart.unit));
        var shift = topPart.shift.sub(botPart.shift);
        if (unit instanceof Poly && !unit.letters().length) {
          return {n: shift.add(fnLnNumber(unit.constant())), d: polyOf(1), size: a.size + 1};
        }
        var uNum = unit instanceof Rational ? unit.above : unit;
        var uDen = unit instanceof Rational ? unit.below : polyOf(1);
        // A log of letters the pack says are above zero has a value everywhere, and is split: ln(x^2 y) is 2 ln x + ln y.
        var aboveZero = function (p) {
          var one = fnTerm(p);
          return !!one && signOfReal(one[0]) > 0 && Object.keys(one[1]).every(function (name) { return has(FN_POSITIVE, name); });
        };
        if (aboveZero(uNum) && aboveZero(uDen)) { return {n: shift.add(fnLnWhole(unit)), d: polyOf(1), size: a.size + 1}; }
        forbid(uNum);
        if (uDen.degree()) { forbid(uDen); }
        // The log split as the checker splits it, only where every point with a value keeps it: ln(x^2) is
        // 2 ln|x| and ln(1/|cos x|) is -ln|cos x|. Each log that comes out is above zero where it has a value.
        var split = fnW(fnLnWhole(unit)), logs = fnW(split).letters().filter(function (name) { return fnIs(name) && FN_KERNELS[name].kind === "ln"; });
        if (!logs.length) { guards.add("ln " + fnKey(unit)); }
        logs.forEach(function (name) { guards.add("ln " + fnKey(FN_KERNELS[name].arg)); });
        return {n: shift.add(split), d: polyOf(1), size: a.size + 1};
      }
      if (op === "abs") {
        if (arg instanceof Rational) {
          return {n: absOfPoly(arg.above), d: absOfPoly(arg.below), size: a.size + 1};
        }
        return {n: absOfPoly(arg), d: polyOf(1), size: a.size + 1};
      }
      if (op === "root") {
        var rOut = rootOfArg(arg, index || 2);
        return {n: rOut.n, d: rOut.d, size: a.size + 1};
      }
      if (op === "asin" || op === "acos") {
        guards.add(op + " " + fnKey(arg));
      }
      if (["sin","cos","tan","cot","sec","csc"].includes(op)) {
        var sine = fnAngle("sin",arg), cosine = fnAngle("cos",arg);
        value = op === "sec" || op === "csc" ? polyOf(1) : op === "sin" || op === "tan" ? sine : cosine;
        if (op === "tan" || op === "sec") { bottom = cosine; }
        if (op === "cot" || op === "csc") { bottom = sine; }
        forbid(bottom);
      } else if (op === "exp") { value = fnKernel("exp",arg,"e"); }
      else if (op === "asin" || op === "acos" || op === "atan") { value = fnKernel(op,arg); }
      else { throw new Error("unknown function"); }
      return {n:value, d:bottom, size:a.size+1};
    }
    function elementary(node) {
      if (node.t === "sqrt") { return call("root",read(node.a),node.n || 2); }
      if (node.t === "abs") { return call("abs",read(node.a)); }
      if (node.t === "fn") {
        if (node.f !== "log") { return call(node.f,read(node.a)); }
        var base = node.base || {t:"num",v:F(10)};
        if (base.t !== "num" || base.v.n <= 0n || base.v.eq(1)) { throw new Error("invalid log base"); }
        var log = call("ln",read(node.a));
        log.d = call("ln",read(base)).n;
        forbid(log.d);
        return log;
      }
      if (node.t !== "^") { return null; }
      if (node.a.t === "sym" && node.a.v === "e") { return call("exp",read(node.b)); }
      var q = rationalExp(node.b);
      if (q && q.d > 1n && q.d <= 60n && absolute(q.n) <= 20n) {
        var baseVal = read(node.a), rooted = call("root", baseVal, Number(q.d));
        var cnt = Number(absolute(q.n));
        if (q.n < 0n) { forbid(rooted.n); }
        return {
          n: power(q.n < 0n ? rooted.d : rooted.n, cnt),
          d: power(q.n < 0n ? rooted.n : rooted.d, cnt),
          size: Math.max(1, cnt * rooted.size)
        };
      }
      if (!q) {
        var baseVal = read(node.a), baseQ = null;
        if (!baseVal.n.degree() && !baseVal.d.degree()) {
          var bn = baseVal.n.constant(), bd = baseVal.d.constant();
          if (bn instanceof F && bd instanceof F && bd.n !== 0n) { baseQ = bn.div(bd); }
        }
        if (baseQ && baseQ.n !== 0n && absolute(baseQ.n) <= 1000000n && baseQ.d <= 1000000n) {
          var expVal = read(node.b);
          if (baseQ.n > 0n) {
            if (baseQ.eq(1)) { return whole(polyOf(1), baseVal.size + expVal.size + 1); }
            if (!expVal.d.degree()) {
              var expP = expVal.n.div(expVal.d.constant()), ec0 = expP.constant();
              if (termsOf(expP).length <= 8 && expP.degree() <= 4 &&
                  (!(ec0 instanceof F) || (absolute(ec0.n) <= 32n && ec0.d <= 12n))) {
                var built = fnPower(polyOf(baseQ), expP);
                if (built instanceof Rational) {
                  return {n: built.above, d: built.below, size: baseVal.size + expVal.size + 2};
                }
                return {n: fnW(built), d: polyOf(1), size: baseVal.size + expVal.size + 2};
              }
            }
          } else if (!expVal.d.degree()) {
            var normB = expVal.n.div(expVal.d.constant()), shiftFactor = F(1);
            var c0 = normB.constant();
            if (c0 instanceof F) {
              var k = floorBigInt(c0);
              if (k !== 0n && absolute(k) <= 32n) {
                shiftFactor = baseQ.pow(F(k));
                normB = normB.sub(polyOf(F(k)));
              }
            }
            var pKey = "power " + String(baseQ) + " " + fnKey(normB);
            guards.add(pKey);
            return {n: polyOf(shiftFactor).mul(fnKernel("power", normB, String(baseQ))), d: polyOf(1), size: baseVal.size + expVal.size + 2};
          }
        }
        if (!baseQ && (baseVal.n.degree() || baseVal.d.degree())) {
          var expVal = read(node.b);
          if (baseVal.size + expVal.size + 2 > 512) { throw new Error("answer is too large"); }
          var lnBase = call("ln", baseVal);
          return call("exp", {n: times(expVal.n, lnBase.n), d: times(expVal.d, lnBase.d), size: baseVal.size + expVal.size + 2});
        }
      }
      return null;
    }
    function read(node) {
      if (++nodes > 96) { throw new Error("too many terms"); }
      if (node.t === "sym") {
        if (functions && node.v === "e") { return whole(E.whole); }
        letters.add(node.v);
        return whole(lettered(node.v));
      }
      if (node.t === "num") { return whole(polyOf(node.v), String(node.v).length); }
      if (node.t === "pi") { return whole(polyOf(PI)); }
      if (node.t === "sqrt" && !node.n && node.a.t === "num" && ++radicals <= 4 &&
          node.a.v.d < 1000000n && absolute(node.a.v.n) < 1000000n) { return whole(polyOf(constantOf(node)), 8); }
      if (functions) {
        var result = elementary(node);
        if (result) { return result; }
      }
      if (node.t === "fn" && (node.f === "sin" || node.f === "cos")) {
        // One angle, reduced modulo sin² u + cos² u = 1. No numerical sampling.
        var twice = node.a.t === "*" && node.a.a.t === "num" && node.a.a.v.eq(2);
        var arg = twice ? node.a.b : node.a;
        if (arg.t !== "sym" || (angle && angle !== arg.v)) { throw new Error("unsupported angle"); }
        angle = arg.v;
        letters.add(angle);
        var sinU = lettered("@s"), cosU = lettered("@c");
        if (!twice) { return whole(node.f === "sin" ? sinU : cosU); }
        return whole(node.f === "sin" ? sinU.mul(cosU).mul(2) : cosU.pow(2).mul(2).sub(1));
      }
      if (!["neg", "+", "-", "*", "/", "^"].includes(node.t)) { throw new Error("unsupported expression"); }
      var a = read(node.a);
      if (node.t === "neg") { return {n:a.n.neg(), d:a.d, size:a.size}; }
      if (node.t === "^") {
        if (node.b.t !== "num" || node.b.v.d !== 1n || absolute(node.b.v.n) > 20n) { throw new Error("unsupported exponent"); }
        var exp = Number(node.b.v.n), count = Math.abs(exp);
        if (count * a.size > 512) { throw new Error("answer is too large"); }
        if (exp <= 0) { forbid(a.n); }
        return {n:power(exp < 0 ? a.d : a.n, count), d:power(exp < 0 ? a.n : a.d, count), size:Math.max(1,count * a.size)};
      }
      if (functions && (node.t === "+" || node.t === "-") &&
          ((node.a.t === "num" && node.a.v.n === 0n) || (node.b.t === "num" && node.b.v.n === 0n))) {
        throw new Error("redundant zero term");
      }
      var b = read(node.b), size = a.size + b.size;
      if (size > 512) { throw new Error("answer is too large"); }
      if (node.t === "/") { forbid(b.n); return {n:times(a.n,b.d), d:times(a.d,b.n), size:size}; }
      if (node.t === "*") { return {n:times(a.n,b.n), d:times(a.d,b.d), size:size}; }
      var left = times(a.n,b.d), right = times(b.n,a.d);
      return {n:bound(node.t === "+" ? left.add(right) : left.sub(right)), d:times(a.d,b.d), size:size};
    }
    var value = read(tree);
    if (!allowConstant && (!letters.size || (letters.size === 1 && letters.has("i")))) { return null; }
    return {text:text, op:op, n:value.n, d:value.d, holes:holes, letters:letters, angle:angle, guards:guards, nonnegArgs:nonnegArgs, functions:functions};
  }
  // A nonzero constant plus even powers of the same sign never vanishes.
  function definiteFactor(p) {
    var c = p.constant();
    return c instanceof F && c.n !== 0n && termsOf(p).every(function (t) {
      return t[0] instanceof F && (t[0].n > 0n) === (c.n > 0n) &&
        Object.keys(t[1]).every(function (letter) { return t[1][letter] % 2 === 0; });
    });
  }
  // If p divides a power of the product of the other divisors, every zero
  // of p is already excluded. Reduce after each multiplication, with a
  // separate work cap for student text. Failure to prove coverage is safe.
  function factorCovered(p, other) {
    function small(q) {
      return q.degree() <= 8 && q.letters().length <= 5 && termsOf(q).length <= 24 &&
        termsOf(q).every(function (t) { return t[0] instanceof F && String(t[0]).length <= 32; });
    }
    if (!small(p)) { return false; }
    var letters = p.letters(), lead = leadTerm(p, letters), rest = polyOf(1), work = 0;
    var possible = other.filter(function (q) {
      return small(q) && q.letters().some(function (v) { return letters.indexOf(v) !== -1; });
    });
    for (var k = 0; k < p.degree(); k++) {
      for (var j = 0; j < possible.length; j++) {
        var q = possible[j];
        work += termsOf(q).length * termsOf(rest).length;
        if (work > 2048 || rest.degree() + q.degree() > 32) { return false; }
        rest = rest.mul(q);
        while (termsOf(rest).length) {
          work += termsOf(rest).length + termsOf(p).length;
          if (work > 2048 || rest.degree() > 32) { return false; }
          var names = letters.concat(rest.letters().filter(function (v) { return letters.indexOf(v) === -1; }));
          var top = leadTerm(rest, names), powers = {};
          if (String(top[0]).length > 256) { return false; }
          for (var i = 0; i < names.length; i++) {
            var n = (top[1][names[i]] || 0) - (lead[1][names[i]] || 0);
            if (n < 0) { break; }
            if (n) { powers[names[i]] = n; }
          }
          if (i < names.length) { break; }
          rest = rest.sub(polyFrom([[top[0].div(lead[0]), powers]]).mul(p));
        }
        if (!termsOf(rest).length) { return true; }
      }
    }
    return false;
  }
  // Remove shared factors with multiplicity, then use Sturm's theorem on
  // univariate remainders. Never use sample points to infer equal domains.
  function holesIncluded(holes, other) {
    function small(p) {
      return p.degree() <= 8 && p.letters().length === 1 &&
        termsOf(p).every(function (term) { return term[0] instanceof F && String(term[0]).length <= 32; });
    }
    return holes.every(function (p) {
      if (other.some(function (q) { return proportional(p,q); })) { return true; }
      if (p.letters().some(function (name) { return name[0] === "@"; })) { return false; }
      if (definiteFactor(p)) { return true; }
      if (!small(p) || other.some(function (q) { return q.letters().length > 1; })) {
        if (factorCovered(p, other)) { return true; }
        if (!small(p)) { return false; }
      }
      for (var i = 0; i < other.length; i++) {
        var q = other[i];
        if (!small(q) || p.letters()[0] !== q.letters()[0]) { continue; }
        while (p.degree()) {
          var g = commonFactor(p,q);
          if (!g.degree()) { break; }
          p = dividedBy(p,g);
        }
        if (!p.degree()) { return true; }
      }
      var list = coefficients(p,"check a denominator"), row = sturmRow(list), beyond = rootBound(list);
      return changesAt(row,beyond.neg()) === changesAt(row,beyond);
    });
  }
  function algebraFits(a, b, upToConstant) {
    if ((a.functions || b.functions) && (a.guards.size !== b.guards.size ||
        Array.from(a.guards).some(function (guard) { return !b.guards.has(guard); }))) { return false; }
    if (a.op !== b.op || a.angle !== b.angle || Array.from(a.letters).some(function (v) { return !b.letters.has(v); }) ||
        !holesIncluded(a.holes,b.holes) || !holesIncluded(b.holes,a.holes)) { return false; }
    if (termsOf(a.n).length * termsOf(b.d).length + termsOf(a.d).length * termsOf(b.n).length > 4096) { return false; }
    // On this common domain, compare the ratio of the two differences.
    // An inequality only survives multiplication by a positive constant.
    // Never clear a variable denominator on just one side of an inequality.
    var left = a.n.mul(b.d), right = b.n.mul(a.d);
    if (a.op) {
      if (!termsOf(left).length) { return !termsOf(right).length && a.letters.size === b.letters.size; }
      if (a.op === "=" && proportional(a.n,b.n)) { return true; }
      if (!proportional(left,right)) { return false; }
      if (a.op === "=") { return true; }
      var k = Object.keys(left.terms)[0];
      return signOfReal(left.terms[k][0]) === signOfReal(right.terms[k][0]);
    }
    if (a.functions || b.functions) {
      // On the already-verified shared domain:
      // 1. Substitute |u| -> u (and |-u| -> u) whenever nonneg(u) is in the shared guards.
      // 2. Unify roots of the same radicand via a common root index L = lcm <= 12.
      function normalizeOnSharedDomain(p) {
        var nn = (a.nonnegArgs || []).concat(b.nonnegArgs || []);
        var subs = {};
        p.letters().forEach(function (name) {
          var k = FN_KERNELS[name];
          if (k && k.kind === "abs") {
            for (var i = 0; i < nn.length; i++) {
              if (fnSame(k.arg, nn[i])) { subs[name] = nn[i]; break; }
              if (fnSame(k.arg.neg(), nn[i])) { subs[name] = nn[i]; break; }
            }
          }
        });
        var groups = {};
        p.letters().forEach(function (name) {
          var k = FN_KERNELS[name];
          if (k && k.kind === "root") {
            var key = fnKey(k.arg);
            if (!groups[key]) { groups[key] = {arg: k.arg, list: []}; }
            groups[key].list.push({name: name, n: k.n});
          }
        });
        Object.keys(groups).forEach(function (key) {
          var g = groups[key];
          if (g.list.length > 1) {
            var L = 1n;
            g.list.forEach(function (item) { L = lcm(L, BigInt(item.n)); });
            if (L <= 12n) {
              var common = fnKernel("root", g.arg, Number(L));
              g.list.forEach(function (item) { subs[item.name] = common.pow(Number(L) / item.n); });
            }
          }
        });
        if (!Object.keys(subs).length) { return p; }
        var out = polyOf(0);
        termsOf(p).forEach(function (t) {
          var term = polyOf(t[0]);
          Object.keys(t[1]).forEach(function (name) {
            var base = has(subs, name) ? subs[name] : lettered(name);
            term = term.mul(base.pow(t[1][name]));
          });
          out = out.add(term);
        });
        return out;
      }
      if (upToConstant === true) {
        // A constant over a variable denominator need not be constant.
        return fnIdentity(fnReduce(fnDiv(normalizeOnSharedDomain(left.sub(right)),a.d.mul(b.d))),true);
      }
      return fnIdentity(fnReduce(normalizeOnSharedDomain(left.sub(right))));
    }
    var diff = left.sub(right);
    if (!a.angle || !termsOf(diff).length) { return !termsOf(diff).length; }
    var parts = partsIn(diff,"@s"), square = polyOf(1).sub(lettered("@c").pow(2));
    for (var i = parts.length - 1; i >= 2; i--) { parts[i-2] = parts[i-2].add(parts[i].mul(square)); }
    return !termsOf(parts[0]).length && (!parts[1] || !termsOf(parts[1]).length);
  }
  // In complex factorization tasks i is a constant. Expand the product
  // modulo i² + 1 and require its imaginary part to vanish exactly.
  function realProduct(key) {
    if (!key || key.op || key.angle || key.holes.length || key.d.degree()) { return null; }
    if (!key.letters.has("i")) { return key; }
    var row = partsIn(key.n,"i");
    for (var k = row.length - 1; k >= 2; k--) { row[k-2] = row[k-2].sub(row[k]); }
    if (row[1] && termsOf(row[1]).length) { return null; }
    var letters = new Set(key.letters);
    letters.delete("i");
    return Object.assign({},key,{letters:letters,n:row[0]});
  }
  function commonProductFits(text) {
    var tree;
    try { tree = readMath(writtenPowers(text)); } catch (error) { return false; }
    while (tree.t === "neg") { tree = tree.a; }
    var factors = [];
    (function split(node) {
      if (node.t === "*") { split(node.a); split(node.b); }
      else if (node.t === "neg") { split(node.a); }
      else { factors.push(node); }
    })(tree);
    if (factors.length < 2) { return false; }
    var sum = false, monomial = false;
    for (var i = 0; i < factors.length; i++) {
      var node = factors[i], parsed;
      try { parsed = algebraAnswer("", true, node); } catch (error) { return false; }
      if (!parsed || parsed.op || parsed.angle || parsed.holes.length || parsed.d.degree()) { return false; }
      var terms = termsOf(parsed.n);
      if (terms.length >= 2) { sum = true; continue; }
      if (terms.length !== 1) { return false; }
      var t = terms[0], coef = t[0];
      var lettered = Object.keys(t[1]).length > 0;
      var unit = coef instanceof F ? absolute(coef.n) === 1n && coef.d === 1n : false;
      if (lettered || !unit) { monomial = true; }
    }
    return sum && monomial;
  }
  function algebraForm(text, key, kind, mode, student) {
    if (!key || key.op || key.angle || key.holes.length || key.d.degree()) { return false; }
    if (kind === "expanded") { return samePoly(text, key.n.div(key.d.constant())); }
    // Before running the author's check the number system is unknown.
    // The computed factorization will subsequently enforce the chosen one.
    var modes = [mode];
    if (!student && !mode) {
      if (/√/.test(text)) { modes.push("reals"); }
      if (key.letters.has("i")) { modes.push("complex"); }
    }
    return modes.some(function (how) {
      try {
        var base = how === "complex" ? realProduct(key) : key;
        if (!base) { return false; }
        var poly = base.n.div(base.d.constant());
        if (poly.degree() > 16 || termsOf(poly).length > 64 || !termsOf(poly).every(function (t) {
          var c = t[0];
          return c instanceof F ? absolute(c.n) <= 1000000n && c.d <= 1000000n :
            (c instanceof Surd || c instanceof Exact) && c.tex().length <= 80;
        })) { return false; }
        if (how === "common") {
          if (!commonProductFits(text)) { return false; }
          var tree = readMath(writtenPowers(text));
          var stated = ratioOf(tree);
          return !stated.d.letters().length && !stated.d.degree() && stated.n.eq(poly.mul(stated.d));
        }
        return sameFactored(text, poly.factored(how), student);
      } catch (error) { return false; }
    });
  }
  // A function name or derivative is a label, never a product of
  // letters. In particular f⁻¹(x) is not x/f and dy/dx is not d*y/d*x.
  function equationLabel(s) {
    var name = nameMarks(writtenPowers(plainMarks(s))).replace(/\s+/g, "")
      .replace(/\^(?:-1|\(-1\))\(/, "^{-1}(");
    return CALLED.test(name) || MARKED.test(name) ? name : "";
  }
  // Compare principal roots through their radicands. The only denominator
  // we can bring inside an even root here is a positive constant.
  function principalFormula(s) {
    if (s.length > 512 || /[\p{Sc}°%]/u.test(s) || /\\(?:text|mathrm|operatorname)/.test(s)) { return null; }
    var tree = readMath(writtenPowers(plainMarks(s)).replace(/\bsqrt(?=\s*\()/g,"√"));
    function rootOf(node) {
      if (node.t === "sqrt") { return {degree:node.n || 2, arg:node.a}; }
      if (node.t !== "^") { return null; }
      var q = node.b;
      if (q.t === "/" && q.a.t === "num" && q.b.t === "num" && q.a.v.eq(1) && q.b.v.d === 1n) {
        q = {t:"num",v:q.a.v.div(q.b.v)};
      }
      if (q.t === "num" && q.v.n === 1n && q.v.d >= 2n && q.v.d <= 60n) {
        return {degree:Number(q.v.d),arg:node.a};
      }
      return null;
    }
    var division = tree.t === "/", product = tree.t === "*";
    var root = rootOf(division || product ? tree.a : tree), other = tree.b;
    if (product && !root) { root = rootOf(tree.b); other = tree.a; }
    if (!root) { return null; }
    var arg = root.arg;
    if (division || product) {
      var another = rootOf(other);
      if (another && another.degree !== root.degree) { return null; }
      var base = another ? another.arg : other, c = algebraAnswer("",true,base);
      if (c.letters.size || c.holes.length || signOfReal(c.n.constant()) * signOfReal(c.d.constant()) !== 1) { return null; }
      var power = another ? base : {t:"^",a:base,b:{t:"num",v:F(root.degree)}};
      arg = {t:tree.t,a:arg,b:power};
    }
    return {degree:root.degree, value:algebraAnswer("",true,arg)};
  }
  function elementaryFits(part, item, upToConstant) {
    if (item.length > 512 || part.length > 512 || /[=<>≤≥≠]/.test(item) ||
        !/(?:sin|cos|tan|sec|cot|csc|exp|ln|log|sqrt|cbrt|abs|lvert|√|∛|∜|e\s*\^|\||\^\s*[\({-]?\s*(?:-?\d+\s*[/.]|[^{}\s()]*[A-Za-z]))/.test(part + " " + item)) { return null; }
    function expression(s) {
      if (s.length > 512 || /[\p{Sc}°%]/u.test(s) || /\\(?:text|mathrm|operatorname)/.test(s)) { return null; }
      var text = writtenPowers(plainMarks(s)).replace(/(^|[^\\A-Za-z])sqrt(?=\s*\()/g,"$1√")
        .replace(/(^|[^\\A-Za-z])cbrt(?=\s*\()/g,"$1√[3]")
        .replace(/(^|[^\\A-Za-z])a(sin|cos|tan)(?=\s*\()/g,"$1arc$2");
      return algebraAnswer("",true,readMath(text),true);
    }
    // Bare principal roots use the same proof as r = sqrt(A/π).
    try {
      var root = principalFormula(item);
      if (upToConstant !== true && root && root.value.letters.size) {
        var given = principalFormula(part);
        if (given && root.degree === given.degree && algebraFits(given.value,root.value)) { return true; }
      }
    } catch (error) { /* Nested calls may still have a common domain. */ }
    var expected;
    try { expected = expression(item); } catch (error) { return null; }
    if (!expected || !expected.letters.size) { return null; }
    try {
      var entered = expression(part);
      return !!entered && algebraFits(entered,expected,upToConstant);
    } catch (error) { return false; }
  }

  function formulaFits(part, item) {
    if (item.length > 512 || part.length > 512 || !item.includes("=") || /[<>≤≥≠]/.test(item)) { return null; }
    var key = item.split("="), answer = part.split("=");
    if (key.length !== 2) { return null; }
    var label = equationLabel(key[0]);
    if (!label && equationLabel(key[1])) { key.reverse(); label = equationLabel(key[0]); }
    var plain = !label && LETTER.test(key[0].trim());
    if (!label && !plain) { return null; }
    var matches = function (s) { return label ? equationLabel(s) === label : s.trim() === key[0].trim(); };
    if (answer.length !== 2 || /[\p{Sc}°%]/u.test(part) || /\\(?:text|mathrm|operatorname)/.test(part)) {
      return label ? false : null;
    }
    if (matches(answer[1])) { answer.reverse(); }
    if (!matches(answer[0])) { return label ? false : null; }
    var a = answer[1], b = key[1], elementary = elementaryFits(a,b);
    if (elementary !== null) { return elementary; }
    if (label) {
      try {
        var want = algebraAnswer(b,true);
        if (want) {
          var got = algebraAnswer(a,true);
          return !!got && algebraFits(got,want);
        }
      } catch (error) { /* A radical or logarithm may still have a rule below. */ }
    }
    try {
      var expected = principalFormula(b);
      if (expected) {
        var actual = principalFormula(a);
        return !!actual && actual.degree === expected.degree && algebraFits(actual.value,expected.value);
      }
    } catch (error) { /* Fall through to exact keys for expressions outside this grammar. */ }
    if (/(?:log|ln|exp|e\^)/.test(a+b) && samePrintedNumber(a,b,false)) { return true; }
    return label ? sameOne(a,b,"math") : null;
  }

  function readAlgebra(text) {
    try { return algebraAnswer(text); } catch (error) { return null; }
  }

  // One adapter for live WebAssembly, build-time verification and the Node CLI.
  // pack: the pack the report is of, where the caller has it. What a trap gives is then written the way the stated
  // answer is, as it is where JavaScript works the checks out: 15% beside 75%, $1,262.00 beside $2.10, 110° beside 70°.
  function dslReportToResults(report, pack) {
    var schemaNotes = report.schema_errors || [];
    if (schemaNotes.length && !(report.results || []).length) {
      return [{ id: "pack", ok: false, notes: schemaNotes, doubts: [] }];
    }
    var stated = {};
    if (pack && typeof pack === "object") {
      try {
        var plain = plainPack(pack), first = Array.isArray(plain.langs) && plain.langs.length ? plain.langs[0] : "en";
        examplesOf(plain).concat(plain.problem || []).forEach(function (problem) {
          if (problem && typeof problem === "object" && problem.id !== undefined) { stated[problem.id] = inLanguage(problem, first); }
        });
      } catch (error) { stated = {}; }
    }
    function likeTheAnswer(problem, number, written) {
      if (!problem || number === null || number === undefined || problem.answer === undefined || typeof problem.answer === "object") { return written; }
      try {
        return shownLike(problem, Array.isArray(number) ? new List(number.map(function (one) { return F(one); }), false) : F(number));
      } catch (error) { return written; }
    }
    return (report.results || []).map(function (r, idx) {
      var kept = {};
      Object.keys(r.kept || {}).forEach(function (name) {
        var entry = r.kept[name];
        kept[name] = {
          text: entry.formatted,
          tex: entry.tex != null ? entry.tex : entry.formatted,
          math: Boolean(entry.math),
          number: Boolean(entry.number),
          expression: Boolean(entry.expression)
        };
      });
      var notes = (idx === 0 ? schemaNotes : []).concat(r.errors || []);
      var out = { id: r.id, ok: Boolean(r.ok && notes.length === 0), notes: notes, doubts: r.doubts || [], kept: kept };
      if (Array.isArray(r.traps) && r.traps.length) {
        var numbers = Array.isArray(r.trap_numbers) ? r.trap_numbers : [];
        out.traps = r.traps.map(function (written, at) { return likeTheAnswer(stated[r.id], numbers[at], written); });
      }
      if (Array.isArray(r.known) && r.known.length) { out.known = r.known; }
      // What the drawing engine needs to set the key's picture beside, and what the page groups and counts by.
      ["worked", "of", "open", "proof", "words", "derivation", "linear_reader"].forEach(function (field) { if (r[field] !== undefined) { out[field] = r[field]; } });
      // A part's id is its problem's and its letter, garden.a: the page labels it Problem 1a.
      if (typeof r.of === "string" && typeof r.id === "string" && r.id.indexOf(r.of + ".") === 0) { out.part = r.id.slice(r.of.length + 1); }
      var worked = r.worked || {}, value = worked.value;
      switch (worked.kind) {
        case "structured":
          if (value.form === "sequence") { out.anyOrder = !value.ordered; }
          else if (value.form === "primitive") {
            out.structure = "primitive";
            out.primitiveLetters = value.variable ? [value.variable] : [];
          }
          else if (value.form === "expression") {
            out.structure = "expression";
            out.expressionShape = shapeOf(readMath(value.notation.text));
          } else if (value.form === "notation") { out.structure = value.sigma ? "sigma" : "integral"; }
          else if (value.form === "divided") {
            out.structure = "divided";
            out.division = [value.quotient, value.remainder, value.by].map(function (p) {
              var variable = P(p.var);
              return p.coeffs.reduceRight(function (acc, q) { return acc.mul(variable).add(F(q)); }, P(0)).tex();
            });
          } else if (value.form === "equivalent") { out.anyForm = true; }
          else if (value.form !== "equation") { out.structure = value.form; }
          break;
        case "region": case "interval": out.region = true; break;
        case "set":
          out.anyOrder = true;
          if (Array.isArray(value) && value.length === 1) {
            var only = value[0] || {};
            if (only.kind === "point" && only.value) {
              out.coordinates = { vector: false, parts: [only.value.x, only.value.y] };
            } else if (only.kind === "structured" && only.value && only.value.form === "exact_point") {
              out.structure = "exact_point";
            }
          }
          break;
        case "formula": out.structure = "formula"; break;
        case "point": out.coordinates = { vector: false, parts: [value.x, value.y] }; break;
        case "vector": out.coordinates = { vector: true, parts: [value.dx, value.dy] }; break;
        case "coordinates": out.coordinates = value; break;
        case "matrix": out.matrix = value.data; break;
        case "factored":
          out.response = { kind: "factored" };
          if (value.mode) { out.factorMode = value.mode; }
          else if (value.only_common) { out.factorMode = "gcf"; }
          break;
        case "written":
          if (value.form === "time") {
            out.clock = {minutes:value.clock.minutes, style:{Face:"face",Day:"12",Military:"24"}[value.clock.style]};
          }
          if (value.form === "ratio") { out.ratio = value.parts; }
          if (value.form === "fraction" && value.whole === null) {
            out.response = { kind: "fraction", denominator: value.bottom };
          }
          break;
      }
      return out;
    });
  }

  // A free constant is a single additive letter distinct from the variables
  // of integration. Comparing nonconstant terms recognizes (x²+1)³+C and
  // x⁶+3x⁴+3x²+K. Keep a printed key free of redundant constant terms.
  function polynomialPrimitive(text, variables, printed) {
    var value = readAlgebra(text);
    if (!value || value.op || value.angle || value.holes.length || value.d.degree()) { return null; }
    var extra = Array.from(value.letters).filter(function (name) { return !variables.includes(name); });
    if (extra.length !== 1 || !/^[cCkK]$/.test(extra[0])) { return null; }
    var terms = addedWith(readMath(value.text), 1, []), free = 0;
    var valid = terms.every(function (term) {
      var names = Object.keys(lettersIn(term.node, {}));
      if (!names.includes(extra[0])) { return names.length || !printed; }
      return term.node.t === "sym" && term.sign === 1 && ++free === 1;
    });
    if (!valid || !free) { return null; }
    return value.n.div(value.d.constant()).sub(lettered(extra[0]));
  }

  // Keep the type of a checked answer across the worker or WASM boundary.
  // Match only within that type. In particular k may be renamed in a family
  // of solutions, but not in an arbitrary algebra problem.
  function structuredFits(kind, answer, text, form, result) {
    if (answer.length > 2048 || text.length > 2048) { return false; }
    if (kind === "expression") { return sameArithmetic(result.expressionShape, text); }
    if (kind === "vertex" || kind === "standard") {
      var expected = readAlgebra(answer), actual = readAlgebra(text);
      if (!expected || !actual || !algebraFits(actual,expected) || expected.d.degree()) { return false; }
      var poly = expected.n.div(expected.d.constant());
      return (kind === "standard" ? poly.standard() : poly.vertexForm()).matches(actual.text);
    }
    if (kind === "divided") {
      var portions = text.split(/\s+(?:\\text\s*\{\s*)?(?:R|remainder|residuo)\b\s*\}?\s*:?/);
      if (portions.length > 2 || !portions.every(function (s) { return algebraAnswer(s.replace(/,\s*$/,""),true); })) { return false; }
      var pieces = result.division.map(function (s) { return P(s); });
      return new Divided(pieces[0],pieces[1],pieces[2]).matches(writtenPowers(text));
    }
    if (kind === "integral" || kind === "sigma") {
      var sigma = kind === "sigma";
      return sameNotation(readNotation(answer, sigma, false), readNotation(text, sigma, true), true);
    }
    if (kind === "exact_point" || kind === "exact_vector") {
      var isVec = kind === "exact_vector";
      var normPi = function (s) { return String(s).replace(/(^|[^a-zA-Z\\])pi(?![a-zA-Z])/g, "$1π"); };
      var inner = unwrapped(normPi(answer), isVec ? "⟨⟩<>()" : "()");
      if (inner === null) { return false; }
      var rawItems = splitTop(inner, true);
      if (rawItems.length < 2) { rawItems = splitTop(inner, false); }
      return new Tuple(rawItems.map(function (x) { return constantOf(readMath(x)); }), isVec).matches(normPi(text), form);
    }
    if (kind === "formula") { return Logic(answer).matches(text); }
    if (kind === "periodic") {
      if (emptyAnswer(answer)) { return emptyAnswer(text); }
      // Terms in a periodic family are linear in the integer parameter.
      var inside = answer.trim().replace(WHOLE_K, "").replace(ANY_WHOLE, "");
      var unit = /°|\\circ/.test(inside) ? "°" : "";
      var families = eitherSign(splitTop(inside.replace(DEGREE_MARK, ""), false)).map(familyOf);
      if (!families.length || families.indexOf(null) >= 0 || /[\p{Sc}%]/u.test(text) ||
          /[\^⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(text.replace(DEGREE_MARK, ""))) { return false; }
      return repeatingOf(families, unit, "k").matches(text);
    }
    if (kind === "primitive") {
      var variables = result.primitiveLetters || [];
      var base = polynomialPrimitive(answer, variables, false);
      if (base) {
        var student = polynomialPrimitive(text, variables, false);
        return !!student && base.sub(student).degree() === 0;
      }
      function withoutConstant(s) {
        // Spaces in \sin x and \ln x separate the command from its argument.
        var clean = expandSuperscripts(s).replace(/[−–—]/g,"-").trim();
        var suffix = /^(.*?)\s*\+\s*([cCkK])$/.exec(clean);
        if (suffix && suffix[1] && !variables.includes(suffix[2])) { return suffix[1]; }
        var prefix = /^([cCkK])\s*([+-])\s*(.+)$/.exec(clean);
        if (prefix && !variables.includes(prefix[1])) { return (prefix[2] === "-" ? "-" : "") + prefix[3]; }
        return null;
      }
      var want = withoutConstant(answer), got = withoutConstant(text);
      if (want === null || got === null) { return false; }
      var family = elementaryFits(got,want,true);
      if (family !== null) { return family; }
      return gradeTyped({answer:want, show_as:"math"}, got, {result:{ok:true}}) === "right";
    }
    function matchRows(expected, entered, fits) {
      if (!expected.length || expected.length !== entered.length || expected.length > 64) { return false; }
      return entered.every(function (row) {
        var i = expected.findIndex(function (other) { return fits(other, row); });
        if (i < 0) { return false; }
        expected.splice(i,1);
        return true;
      });
    }
    if (kind === "pieces") {
      return matchRows(pieceRows(answer), pieceRows(text), function (expected, entered) {
        var region = readRegion(expected[1]);
        return region && !/[\p{Sc}°%]/u.test(entered[1]) &&
          new Region(region.pieces, region.letter).matches(entered[1]) &&
          gradeTyped({answer:expected[0], show_as:"math"}, entered[0], {result:{ok:true}}) === "right";
      });
    }
    if (kind === "groups") {
      function groups(s) {
        var parts = s.trim().split(/\s*;\s*|\s*\n\s*/);
        if (parts.length === 1 && /^[{([]/.test(parts[0])) { parts = splitTop(parts[0], false); }
        return parts.map(function (part) {
          var label = /^([^:=]+?)\s*[:=]\s*(.+)$/.exec(part.trim());
          return {name:label ? label[1].toLowerCase() : "", items:label ? label[2] : part.trim()};
        });
      }
      return matchRows(groups(answer), groups(text), function (expected, entered) {
        return expected.name === entered.name &&
          gradeTyped({answer:expected.items, show_as:form},entered.items,{result:{ok:true, anyOrder:true}}) === "right";
      });
    }
    return false;
  }

  // The verified result supplies ordering and any required denominator without rerunning the author's check.
  // A shared key uses the first language. Students type in the language they see.
  // A typed answer is read with the letters the pack and the problem say are above zero: options.letters is the pack's.
  // A call that says no letters keeps the ones in force: the grader asks itself about a row, a list or an answer
  // without its constant of integration, and those are read with the letters of the problem.
  function gradeTyped(problem, typed, options) {
    var outer = options && options.letters, inner = problem && problem.letters;
    if (outer === undefined && inner === undefined) { return gradeTypedIn(problem, typed, options); }
    return withLetters(lettersBoth(outer, inner), function () { return gradeTypedIn(problem, typed, options); });
  }
  function typedFits(problem, typed, options) {
    var grade = gradeTyped(problem, typed, options);
    return grade === null ? null : grade === "right";
  }
  function gradeTypedIn(problem, typed, options) {
    if (problem.open || problem.proof || problem.varies || problem.answer === undefined) { return null; }
    var text = String(typed === undefined || typed === null ? "" : typed).trim();
    if (!text || text.length > 4096) { return "notYet"; }
    options = options || {};
    var lang = options.language || problem.language || "en", source = problem.language || options.sourceLanguage || lang;
    var key = problem, result = options.result || {}, response = problem.response || result.response;
    try {
      if (options.numbers && problem.show_as !== "text") {
        key = plainPack({ langs: [source], numbers: options.numbers, problem: [problem] }).problem[0];
        text = toPlain(text, marksIn(options.numbers, lang));
      }
      // A number typed with the unit the page prints beside the box is that number: "25 cm" where centimeters are
      // asked for. Another unit, or square where plain is asked for, is left in and is not yet right.
      var asked = measured(unitIn(key, lang));
      var tail = asked && /^(.*[\d)}π])\s*(\p{L}[\p{L}\s.]*(?:\^\{?[23]\}?|[²³])?)$/u.exec(text);
      var typedUnit = tail && measured(tail[2]);
      if (typedUnit && typedUnit.unit === asked.unit && typedUnit.power === asked.power) { text = tail[1]; }
      if (response && response.kind === "isolated") {
        var required = isolatedRelation(key.answer, response.variable), submitted = isolatedRelation(text, response.variable);
        if (!required) { return "notYet"; }
        if (!submitted) {
          var equivalent = gradeTypedIn({answer:key.answer, show_as:"math"}, text, {result:{ok:true}});
          return equivalent === "right" ? "isolated" : "notYet";
        }
        if (submitted.sign !== required.sign || !submitted.value.eq(required.value)) { return "notYet"; }
        return key.math && key.math.operation === "isolate" ? linearGrade(key.math, required, response.variable, options) : "right";
      }
      var letters = choicesOf(key).length ? chosenLetters(key) : "";
      if (letters) {
        var sorted = function (s) { return s.toUpperCase().replace(/[\s,]+/g, "").split("").sort().join(""); };
        if (sorted(text) === sorted(letters)) { return "right"; }
      }
      var form = formOf(key), range = acceptedRange(key);
      var braced = setContents(key.answer) !== String(key.answer);
      if (result.ok && result.structure && !letters && !response && !range &&
          !(braced && (result.structure === "exact_point" || result.structure === "exact_vector"))) {
        return structuredFits(result.structure, key.answer, text, form, result) ? "right" : "notYet";
      }
      if (result.ok && (result.matrix || (result.coordinates && !braced)) && !letters && !response && !range) {
        if (/[\p{Sc}°%]/u.test(text)) { return "notYet"; }
        var shapeKey = result.matrix ? Matrix(result.matrix) :
          new Tuple(result.coordinates.parts.map(function (s) { return F(s); }), result.coordinates.vector);
        return shapeKey.matches(text, form) ? "right" : "notYet";
      }
      if (result.ok && result.clock && !letters && !response && !range) {
        return new Clock(result.clock.minutes,result.clock.style).matches(text) ? "right" : "notYet";
      }
      if (result.ok && result.ratio && !letters && !response && !range) {
        return Ratio(result.ratio).matches(text) ? "right" : "notYet";
      }
      if (result.ok && !range && !letters && !response && !choicesOf(key).length && text.length <= 512) {
        var limitKey = plainMarks(key.answer).trim();
        if (/^[+-]?\s*∞$/.test(limitKey)) {
          return !/[\p{Sc}°%]/u.test(text) && new Unbounded(limitKey[0] === "-" ? -1 : 1).matches(text) ? "right" : "notYet";
        }
        if (new NoLimit().matches(limitKey)) { return new NoLimit().matches(text) ? "right" : "notYet"; }
      }
      var distinct = !!(letters.includes(",") || (key.math && key.math.operation === "solve") || (result.worked && result.worked.kind === "set"));
      var unordered = !range && (response ? response.kind === "set" : distinct || (!letters && result.anyOrder));
      if (unordered && emptyAnswer(key.answer)) { return emptyAnswer(text) ? "right" : "notYet"; }
      // Compare regions before splitting lists. A union may be written as two
      // inequalities, and the order of its components is immaterial.
      if (form === "math" && !range && !letters && !choicesOf(key).length && !response &&
          text.length <= 512 && !/[\p{Sc}°%]/u.test(text) &&
          (result.region || /[<>≤≥≠∞∪\[\]]|\\(?:le|ge|lt|gt|cup|infty|ne)|\s(?:or|o)\s/.test(key.answer))) {
        var region = readRegion(key.answer);
        // Whole/empty intervals omit the variable. Preserve it from the checked
        // assignment so a predicate in a different variable cannot earn credit.
        if (region && result.derivation && key.math && key.math.operation === "isolate") {
          return new Region(region.pieces, result.derivation.variable).matches(text) ? "right" : "notYet";
        }
        if (region && new Region(region.pieces, region.letter).matches(text)) { return "right"; }
      }
      var expected = itemsStated(unordered ? setContents(key.answer) : key.answer);
      var parts = itemsStated(unordered ? setContents(text) : text);
      if (unordered) {
        expected = eitherSign(expected);
        parts = eitherSign(parts);
      }
      if (expected.length !== parts.length) { return "notYet"; }
      var implied = signOfUnit(unitIn(key, lang));
      if (unordered && form !== "text") {
        var fits = numericSetFits(expected, parts, implied, distinct || !!response);
        if (fits !== null) { return fits ? "right" : "notYet"; }
      }
      var shape = response && (response.kind === "expanded" || response.kind === "factored"), grade = "right";
      function matches(part, item, i) {
        if (key.math && key.math.operation === "power_roots" && result.ok && unordered) {
          // Every member is an exact real constant. Accept unsimplified radicals
          // as well as the printed form, including the names used by the DSL.
          var rootText = part.replace(/(^|[^\\A-Za-z])sqrt(?=\s*\()/g, "$1√")
            .replace(/(^|[^\\A-Za-z])cbrt(?=\s*\()/g, "$1∛")
            .replace(/(^|[^\\A-Za-z])root\(\s*([+-]?\d+)\s*,\s*([23])\s*\)/g, "$1√[$3]($2)");
          return samePrintedNumber(rootText, item, true);
        }
        if (form === "math" && !letters && plainMarks(item).includes("π")) {
          part = part.replace(/(^|[^a-zA-Z\\])pi(?![a-zA-Z])/g, "$1π");
        }
        var want = form !== "text" && writtenNumber(item);
        if (!want) {
          if (form === "math" && !range && !letters && !choicesOf(key).length) {
            var special = formulaFits(part,item);
            if (special === null && !shape) { special = elementaryFits(part,item); }
            if (special !== null) { return special; }
            var desired = readAlgebra(item);
            if (desired) {
              var actual = readAlgebra(part);
              if (shape && result.factorMode === "complex") {
                desired = realProduct(desired);
                actual = realProduct(actual);
              }
              if (!desired || !actual || !algebraFits(actual,desired)) { return false; }
              if (shape && !algebraForm(actual.text,desired,response.kind,result.factorMode,true)) { grade = response.kind; }
              return true;
            }
          }
          return sameOne(part, item, form) ||
            (result.ok && form === "math" && !range && !letters && samePrintedNumber(part, item, result.anyForm));
        }
        var got = writtenNumber(part), sign = numberSign(want) || implied;
        if (got && ((numberSign(got) && numberSign(got) !== sign) || (sign && got.form === "percent"))) { return false; }
        if (!got && /[\p{Sc}°]/u.test(part)) { return false; }
        var value = got ? got.value : readValue(part);
        if (value === null) { return false; }
        if (range) { return value.cmp(range[i].low) >= 0 && value.cmp(range[i].high) <= 0; }
        return value.eq(want.value);
      }
      var correct = parts.every(function (part, i) {
        if (!unordered) { return matches(part, expected[i], i); }
        var at = expected.findIndex(function (item) { return matches(part, item); });
        if (at < 0) { return false; }
        expected.splice(at, 1);
        return true;
      });
      if (!correct) { return "notYet"; }
      if (shape) { return grade; }
      return response ? requiredForm(response, writtenNumber(text)) : "right";
    } catch (error) { return "notYet"; }
  }
  function chosenLetters(problem, text) {
    var picked = chosenBy(problem, text);
    if (!picked.found.length || picked.found.some(function (found) { return found.length !== 1; })) { return ""; }
    return picked.found.map(function (found) { return CHOICE_LETTERS.charAt(found[0]); }).join(", ");
  }


  // The pack's letters, with a problem's own beside them: letters = { x = "positive" } in either.
  function lettersBoth(outer, inner) {
    var out = {};
    [outer, inner].forEach(function (one) { if (one && typeof one === "object") { Object.keys(one).forEach(function (name) { out[name] = one[name]; }); } });
    return out;
  }


  return {
    LEVELS: LEVELS, SHOW_AS: SHOW_AS, WRITTEN: WRITTEN, KEPT_IN: KEPT_IN,
    readEndpoint: readEndpoint,
    F: F, P: P, root: rootOf, PI: PI, rounded: rounded, parseAnswer: parseAnswer, formOf: formOf, show: show, tex: tex, readNumber: readNumber, readCoded: readCoded, readItems: readItems, showItem: showItem, styleOf: styleOf, plainPack: plainPack, marksIn: marksIn, localMarks: localMarks, labelMath: labelMath, fromLocal: fromLocal,
    mathText: mathText, plainMath: plainMath, segments: segments, fill: fill, fillFigure: fillFigure, judge: judge,
    geometry: geometryOf, tiles: tilesOf, gantt: ganttOf,
    diagram: { network: networkOf, venn: vennOf, tree: treeOf, factorTree: factorTreeOf, mapping: mappingOf, machine: machineOf,
      circuit: circuitOf, bricks: bricks, algebraTiles: algebraTilesOf, areaModel: areaModelOf, shapeLines: shapeLines, patternMarks: patternMarks },
    plot: { fn: plotOf, LEAD: PLOT_LEAD, notes: plotNotes, closed: plotClosed, sides: plotSides, number: plotNumber, label: plotLabel, angle: plotAngle, unit: plotUnit, signs: plotSigns },
    typedWrong: typedWrong, texWrong: texWrong, drawnChecks: drawnChecks, withDrawn: withDrawn, texDefined: texDefined, withLetters: withLetters,
    PART_LETTERS: PART_LETTERS, CHOICE_LETTERS: CHOICE_LETTERS, givenIn: givenIn, trapsOf: trapsOf, inLanguage: inLanguage, partOf: partOf, examplesOf: examplesOf,
    dslReportToResults: dslReportToResults, itemsStated: itemsStated, acceptedRange: acceptedRange, choicesOf: choicesOf, chosenLetters: chosenLetters, gradeTyped: gradeTyped, typedFits: typedFits
  };
});
